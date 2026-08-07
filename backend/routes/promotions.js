import express from 'express';
import prisma from '../db/db.js';
import { toSerializable } from '../utils/serialize.js';

const router = express.Router();

function parsePromotionMetadata(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // fall through
      }
    }
    return { description: trimmed };
  }
  if (typeof raw === 'object') return raw;
  return {};
}

function normaliseIsoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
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
    description: metadata.description || '',
    startsAt: normaliseIsoDate(product.start_date),
    expiresAt: normaliseIsoDate(product.end_date),
    isExpired,
    isActive: product.is_promotion && !isExpired,
  };
}

router.get('/', async (_req, res) => {
  try {
    // Only fetch ACTIVE promotions for the public store
    const promotions = await prisma.product.findMany({
      where: {
        is_promotion: true,
        status: 'activa'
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
    console.error('Error al obtener las promociones públicas:', error);
    res.status(500).json({ message: 'Error interno del servidor.' });
  }
});

export default router;
