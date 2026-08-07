import express from 'express';
import prisma from '../../db/db.js';
import { authenticateToken as verificarToken } from '../auth.js';
import { toSerializable } from '../../utils/serialize.js';
import agenda from '../../utils/jobs/agenda.js';

const router = express.Router();

const MANAGER_ROLES = new Set(['admin', 'supervisor']);

class PromotionValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PromotionValidationError';
  }
}

function getUserRole(req) {
  if (!req?.user) return null;
  const role = req.user.role ?? req.user.rol;
  return typeof role === 'string' ? role.toLowerCase() : null;
}

function assertManagerAccess(req, res) {
  const role = getUserRole(req);
  if (!MANAGER_ROLES.has(role)) {
    res.status(403).json({ message: 'Acceso denegado' });
    return false;
  }
  return true;
}

function parsePromotionMetadata(raw) {
  if (!raw) {
    return {};
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return {};
    }

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // fall through to treat as plain description
      }
    }

    return { description: trimmed };
  }

  if (typeof raw === 'object') {
    return raw;
  }

  return {};
}

function normaliseIsoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

function toSafeInteger(value, fieldName) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    throw new PromotionValidationError(`El campo ${fieldName} debe ser numérico.`);
  }
  return Math.round(numericValue);
}

function toBigIntOrNull(value) {
  if (value === undefined || value === null) return null;
  const safe = toSafeInteger(value, 'precio en oferta');
  if (safe <= 0) {
    throw new PromotionValidationError('El precio en oferta debe ser mayor a cero.');
  }
  return BigInt(safe);
}

function computePromotionPricing(basePriceRaw, { finalPrice, discountPercent }) {
  const basePrice = toSafeInteger(basePriceRaw, 'precio base');
  if (basePrice <= 0) {
    throw new PromotionValidationError('El precio base del producto no es válido.');
  }

  const hasFinalPrice = finalPrice !== undefined && finalPrice !== null && finalPrice !== '';
  const hasDiscountPercent = discountPercent !== undefined && discountPercent !== null && discountPercent !== '';

  if (!hasFinalPrice && !hasDiscountPercent) {
    throw new PromotionValidationError('Debes proporcionar un precio en oferta o un porcentaje de descuento.');
  }

  let promoPrice = hasFinalPrice ? toSafeInteger(finalPrice, 'precio en oferta') : null;
  let percentage = hasDiscountPercent ? Number(discountPercent) : null;

  if (promoPrice !== null) {
    if (promoPrice <= 0) {
      throw new PromotionValidationError('El precio en oferta debe ser mayor a cero.');
    }
    if (promoPrice >= basePrice) {
      throw new PromotionValidationError('El precio en oferta debe ser menor que el precio original.');
    }
  }

  if (percentage !== null) {
    if (!Number.isFinite(percentage)) {
      throw new PromotionValidationError('El porcentaje de descuento debe ser numérico.');
    }
    if (percentage <= 0 || percentage >= 100) {
      throw new PromotionValidationError('El porcentaje de descuento debe estar entre 1 y 99.');
    }
    percentage = Math.round(percentage);
    if (promoPrice === null) {
      promoPrice = Math.max(1, Math.round(basePrice * (1 - percentage / 100)));
    }
  } else if (promoPrice !== null) {
    percentage = Math.max(1, Math.round((1 - promoPrice / basePrice) * 100));
  }

  return {
    basePrice,
    promotionPrice: promoPrice,
    promotionPercent: percentage,
  };
}

function serializePromotion(product) {
  const metadata = parsePromotionMetadata(product.description_promotion);

  const promotionPrice =
    product.price_promotion !== null && product.price_promotion !== undefined
      ? Number(product.price_promotion)
      : null;

  const basePrice = Number(product.price);
  const storedPercent =
    product.percentage_promotion !== null && product.percentage_promotion !== undefined
      ? Number(product.percentage_promotion)
      : null;

  const discountPercent =
    storedPercent !== null
      ? storedPercent
      : promotionPrice !== null && Number.isFinite(basePrice) && basePrice > 0
      ? Math.max(1, Math.round((1 - promotionPrice / basePrice) * 100))
      : null;

  const expiresAt = normaliseIsoDate(product.end_date);
  const now = Date.now();
  const isExpired = expiresAt ? new Date(expiresAt).getTime() < now : false;

  return {
    productId: product.id,
    productName: product.name,
    imageUrl: product.image_url,
    familias: product.familias ?? [],
    genero: product.genero ?? null,
    basePrice,
    promotionPrice,
    discountPercent,
    badgeText: metadata.badgeText || 'En Oferta',
    badgeColor: metadata.badgeColor || 'gold',
    badgeColor: metadata.badgeColor || 'gold',
    description: metadata.description || '',
    startsAt: normaliseIsoDate(product.start_date),
    expiresAt: normaliseIsoDate(product.end_date),
    isExpired,
    isActive: product.is_promotion && !isExpired,
    metadata: {
      createdAt: metadata.createdAt ? normaliseIsoDate(metadata.createdAt) : null,
      updatedAt: metadata.updatedAt ? normaliseIsoDate(metadata.updatedAt) : null,
    },
  };
}

router.get('/', async (_req, res) => {
  try {
    // Include 'finalizada' promotions in the list so they can be filtered
    const promotions = await prisma.product.findMany({
      where: {
        OR: [
          { is_promotion: true },
          { status: 'finalizada' }
        ]
      },
      orderBy: { id: 'desc' },
    });

    const serialized = promotions.map((product) => serializePromotion(product));

    res.json(
      toSerializable({
        promotions: serialized,
      }),
    );
  } catch (error) {
    console.error('Error al obtener las promociones:', error);
    res.status(500).json({ message: 'Error interno del servidor.' });
  }
});

router.post('/', verificarToken, async (req, res) => {
  if (!assertManagerAccess(req, res)) {
    return;
  }

  try {
    const {
      productId,
      finalPrice,
      discountPercent,
      description,
      badgeText,
      badgeColor,
      expiresAt,
    } = req.body;

    if (!productId) {
      return res.status(400).json({ message: 'Debes proporcionar el identificador del producto.' });
    }

    const product = await prisma.product.findUnique({
      where: { id: Number(productId) },
    });

    if (!product) {
      return res.status(404).json({ message: 'Producto no encontrado.' });
    }

    // Allow overwriting if status is 'finalizada' or is_promotion is false
    if (product.is_promotion && product.status !== 'finalizada') {
      return res.status(400).json({ message: 'El producto ya está en promoción.' });
    }

    const { promotionPrice, promotionPercent } = computePromotionPricing(product.price, {
      finalPrice,
      discountPercent,
    });

    const nowIso = new Date().toISOString();
    const startsAtIso = normaliseIsoDate(req.body.startsAt);
    const expiresAtIso = normaliseIsoDate(expiresAt);

    const shouldStartImmediately = !startsAtIso || new Date(startsAtIso) <= new Date();
    const status = shouldStartImmediately ? 'activa' : 'programada';

    const metadata = {
      description: description || '',
      badgeText: badgeText || 'En Oferta',
      badgeColor: badgeColor || 'gold',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const updatedProduct = await prisma.product.update({
      where: { id: product.id },
      data: {
        is_promotion: true, // Always true for active or scheduled
        status: status,
        price_promotion: toBigIntOrNull(promotionPrice),
        percentage_promotion: promotionPercent,
        description_promotion: JSON.stringify(metadata),
        start_date: startsAtIso ? new Date(startsAtIso) : null,
        end_date: expiresAtIso ? new Date(expiresAtIso) : null,
      },
    });

    // Cancel existing jobs for this product
    await agenda.cancel({ 'data.productId': Number(productId), name: { $in: ['start-promotion', 'end-promotion'] } });

    // Schedule start if in future
    if (!shouldStartImmediately && startsAtIso) {
      await agenda.schedule(new Date(startsAtIso), 'start-promotion', { productId: Number(productId) });
    }

    // Schedule end if provided
    if (expiresAtIso) {
      await agenda.schedule(new Date(expiresAtIso), 'end-promotion', { productId: Number(productId) });
    }

    return res.status(201).json(
      toSerializable({
        message: 'Promoción creada exitosamente.',
        promotion: serializePromotion(updatedProduct),
      }),
    );
  } catch (error) {
    console.error('Error al crear la promoción:', error);
    const status = error instanceof PromotionValidationError ? 400 : 500;
    const message = error?.message ?? 'Error interno del servidor.';
    return res.status(status).json({ message });
  }
});

router.put('/:productId', verificarToken, async (req, res) => {
  if (!assertManagerAccess(req, res)) {
    return;
  }

  const { productId } = req.params;

  if (!productId) {
    return res.status(400).json({ message: 'Debes proporcionar el identificador del producto.' });
  }

  try {
    const {
      finalPrice,
      discountPercent,
      description,
      badgeText,
      badgeColor,
      expiresAt,
    } = req.body;

    const product = await prisma.product.findUnique({
      where: { id: Number(productId) },
    });

    if (!product) {
      return res.status(404).json({ message: 'Producto no encontrado.' });
    }

    if (!product.is_promotion && product.status !== 'finalizada') {
      return res.status(400).json({ message: 'El producto no tiene una promoción activa.' });
    }

    const currentPromoPrice =
      product.price_promotion !== null && product.price_promotion !== undefined
        ? Number(product.price_promotion)
        : null;
    const currentPromoPercent =
      product.percentage_promotion !== null && product.percentage_promotion !== undefined
        ? Number(product.percentage_promotion)
        : null;

    const hasNewPrice = finalPrice !== undefined && finalPrice !== null && finalPrice !== '';
    const hasNewPercent =
      discountPercent !== undefined && discountPercent !== null && discountPercent !== '';

    if (!hasNewPrice && !hasNewPercent && currentPromoPrice === null && currentPromoPercent === null) {
      return res.status(400).json({
        message: 'Debes proporcionar un precio o porcentaje de descuento para actualizar la promoción.',
      });
    }

    const pricing = computePromotionPricing(product.price, {
      finalPrice: hasNewPrice ? finalPrice : currentPromoPrice,
      discountPercent: hasNewPercent ? discountPercent : currentPromoPercent,
    });

    const startsAtIso = req.body.startsAt !== undefined ? normaliseIsoDate(req.body.startsAt) : normaliseIsoDate(product.start_date);
    const expiresAtIso = expiresAt !== undefined ? normaliseIsoDate(expiresAt) : normaliseIsoDate(product.end_date);
    
    const shouldStartImmediately = !startsAtIso || new Date(startsAtIso) <= new Date();
    
    // Determine status
    let newStatus = product.status;
    let newIsPromotion = product.is_promotion;

    if (shouldStartImmediately) {
        const isExpired = expiresAtIso ? new Date(expiresAtIso) <= new Date() : false;
        if (isExpired) {
            newStatus = 'finalizada';
            newIsPromotion = false;
        } else {
            newStatus = 'activa';
            newIsPromotion = true;
        }
    } else {
        newStatus = 'programada';
        newIsPromotion = true;
    }

    const metadata = parsePromotionMetadata(product.description_promotion);
    const updatedMetadata = {
      ...metadata,
      description: description !== undefined ? description : metadata.description || '',
      badgeText: badgeText !== undefined ? badgeText : metadata.badgeText || 'En Oferta',
      badgeColor: badgeColor !== undefined ? badgeColor : metadata.badgeColor || 'gold',
      createdAt: metadata.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updatedProduct = await prisma.product.update({
      where: { id: Number(productId) },
      data: {
        is_promotion: newIsPromotion,
        status: newStatus,
        price_promotion: toBigIntOrNull(pricing.promotionPrice),
        percentage_promotion: pricing.promotionPercent,
        description_promotion: JSON.stringify(updatedMetadata),
        start_date: startsAtIso ? new Date(startsAtIso) : null,
        end_date: expiresAtIso ? new Date(expiresAtIso) : null,
      },
    });

    // Cancel existing jobs for this product
    await agenda.cancel({ 'data.productId': Number(productId), name: { $in: ['start-promotion', 'end-promotion'] } });

    // Schedule start if in future
    if (!shouldStartImmediately && startsAtIso) {
      await agenda.schedule(new Date(startsAtIso), 'start-promotion', { productId: Number(productId) });
    }

    // Schedule end if provided
    if (expiresAtIso) {
      await agenda.schedule(new Date(expiresAtIso), 'end-promotion', { productId: Number(productId) });
    }

    return res.json(
      toSerializable({
        message: 'Promoción actualizada exitosamente.',
        promotion: serializePromotion(updatedProduct),
      }),
    );
  } catch (error) {
    console.error('Error al actualizar la promoción:', error);
    const status = error instanceof PromotionValidationError ? 400 : 500;
    return res.status(status).json({ message: error.message || 'Error interno del servidor.' });
  }
});

router.delete('/:productId', verificarToken, async (req, res) => {
  if (!assertManagerAccess(req, res)) {
    return;
  }

  const { productId } = req.params;

  if (!productId) {
    return res.status(400).json({ message: 'Debes proporcionar el identificador del producto.' });
  }

  try {
    const product = await prisma.product.findUnique({
      where: { id: Number(productId) },
    });

    if (!product) {
      return res.status(404).json({ message: 'Producto no encontrado.' });
    }

    if (!product.is_promotion && product.status !== 'finalizada') {
      return res.status(400).json({ message: 'El producto no tiene una promoción activa.' });
    }

    // Cancel existing jobs for this product
    await agenda.cancel({ 'data.productId': Number(productId), name: { $in: ['start-promotion', 'end-promotion'] } });

    const updatedProduct = await prisma.product.update({
      where: { id: Number(productId) },
      data: {
        is_promotion: false,
        status: 'finalizada',
        // Keep historical data as requested
        // price_promotion: null,
        // percentage_promotion: null,
        // description_promotion: null,
        // start_date: null,
        // end_date: null,
      },
    });

    return res.json(
      toSerializable({
        message: 'Promoción finalizada exitosamente.',
        promotion: serializePromotion(updatedProduct),
      }),
    );
  } catch (error) {
    console.error('Error al eliminar la promoción:', error);
    return res.status(500).json({ message: 'Error interno del servidor.' });
  }
});

export default router;
