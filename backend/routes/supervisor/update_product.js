import express from 'express';
import multer from 'multer';
import prisma from '../../db/db.js';
import { cloudinary } from '../../db/cloudinary.js';
import { authenticateToken as verificarToken } from '../auth.js';
import { toSerializable } from '../../utils/serialize.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const stripDiacritics = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const FAMILY_ALIASES = new Map([
  ['citricos', 'Cítricos'],
  ['citrico', 'Cítricos'],
  ['florales', 'Florales'],
  ['floral', 'Florales'],
  ['orientales', 'Orientales'],
  ['oriental', 'Orientales'],
  ['amaderados', 'Amaderados'],
  ['amaderado', 'Amaderados'],
  ['frescos', 'Frescos'],
  ['fresco', 'Frescos'],
  ['aromaticos', 'Aromáticos'],
  ['aromatico', 'Aromáticos'],
  ['gourmand', 'Gourmand'],
  ['especiados', 'Especiados'],
  ['especiado', 'Especiados'],
]);

const GENDER_ALIASES = new Map([
  ['hombre', 'hombre'],
  ['masculino', 'hombre'],
  ['caballero', 'hombre'],
  ['men', 'hombre'],
  ['male', 'hombre'],
  ['mujer', 'mujer'],
  ['femenino', 'mujer'],
  ['dama', 'mujer'],
  ['women', 'mujer'],
  ['female', 'mujer'],
  ['unisex', 'unisex'],
  ['todos', 'unisex'],
]);

function normalizeGenderInput(value) {
  if (!value) return null;
  const key = stripDiacritics(value);
  return GENDER_ALIASES.get(key) || null;
}

function parseFamiliesInput(input) {
  if (input === undefined || input === null) return [];

  if (Array.isArray(input)) return input;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return [];

    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {}

    return trimmed
      .split(',')
      .map((i) => i.trim())
      .filter(Boolean);
  }

  return [input];
}

function normalizeFamiliesInput(...inputs) {
  const validFamilies = [];
  const invalidFamilies = new Set();
  const seen = new Set();

  inputs
    .flatMap((input) => parseFamiliesInput(input))
    .forEach((item) => {
      const key = stripDiacritics(item);
      const canonical = FAMILY_ALIASES.get(key);

      if (canonical) {
        if (!seen.has(canonical)) {
          seen.add(canonical);
          validFamilies.push(canonical);
        }
      } else {
        const cleaned = String(item).trim();
        if (cleaned) invalidFamilies.add(cleaned);
      }
    });

  return {
    families: validFamilies,
    invalid: Array.from(invalidFamilies),
  };
}

router.put(
  '/update_product/:id',
  verificarToken,
  upload.single('image'),
  async (req, res) => {
    const role = req.user.role ?? req.user.rol;
    if (role !== 'admin' && role !== 'supervisor') {
      return res.status(403).json({ error: 'Acceso denegado' });
    }

    const { id } = req.params;
    const { name, description, price, familias, familia, family, genero, gender } = req.body;
    const file = req.file;

    try {
      const currentProduct = await prisma.product.findUnique({
        where: { id: Number(id) },
      });

      if (!currentProduct) {
        return res.status(404).json({ error: 'Producto no encontrado' });
      }

      let imageUrl = currentProduct.image_url;

      if (file) {
        if (imageUrl) {
          try {
            const urlParts = imageUrl.split('/');
            const fileWithExt = urlParts[urlParts.length - 1];
            const folder = urlParts[urlParts.length - 2];
            const publicId = `${folder}/${fileWithExt.split('.')[0]}`;
            await cloudinary.uploader.destroy(publicId);
          } catch (err) {
            console.warn('No se pudo eliminar imagen anterior:', err.message);
          }
        }

        const uploadResult = await new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            { folder: 'products' },
            (error, result) => {
              if (error) reject(error);
              else resolve(result);
            }
          );
          stream.end(file.buffer);
        });

        imageUrl = uploadResult.secure_url;
      }

      const dataToUpdate = {};

      if (name) dataToUpdate.name = name;
      if (description) dataToUpdate.description = description;
      if (file) dataToUpdate.image_url = imageUrl;

      if (price !== undefined) {
        const numericPrice = Number(price);
        if (isNaN(numericPrice) || numericPrice <= 0) {
          return res.status(400).json({ error: 'El precio debe ser un número positivo' });
        }
        dataToUpdate.price = numericPrice;
      }

      const familyInputsProvided = [familias, familia, family].some((v) => v !== undefined);
      if (familyInputsProvided) {
        const { families, invalid } = normalizeFamiliesInput(familias, familia, family);
        if (invalid.length > 0) {
          return res.status(400).json({
            error: `Las siguientes familias no son válidas: ${invalid.join(', ')}`,
          });
        }
        dataToUpdate.familias = families;
      }

      const genderInputRaw = genero ?? gender;
      if (genderInputRaw !== undefined) {
        const normalizedGender = normalizeGenderInput(genderInputRaw);
        if (!normalizedGender) {
          return res.status(400).json({ error: 'El género proporcionado no es válido' });
        }
        dataToUpdate.genero = normalizedGender;
      }

      if (Object.keys(dataToUpdate).length === 0) {
        return res.status(400).json({ error: 'No hay campos para actualizar' });
      }

      const updatedProduct = await prisma.product.update({
        where: { id: Number(id) },
        data: dataToUpdate,
      });

      res.json(toSerializable({
        message: 'Producto actualizado correctamente',
        product: updatedProduct,
      }));
    } catch (err) {
      console.error('Error al actualizar producto:', err);
      res.status(500).json({ error: 'Error al actualizar el producto' });
    }
  }
);

export default router
