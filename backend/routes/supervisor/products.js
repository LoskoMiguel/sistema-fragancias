import express from 'express';
import multer from 'multer';
import { cloudinary } from '../../db/cloudinary.js';
import prisma from '../../db/db.js';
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
  ['hombres', 'hombre'],
  ['masculino', 'hombre'],
  ['caballero', 'hombre'],
  ['men', 'hombre'],
  ['male', 'hombre'],
  ['mujer', 'mujer'],
  ['mujeres', 'mujer'],
  ['femenino', 'mujer'],
  ['dama', 'mujer'],
  ['women', 'mujer'],
  ['female', 'mujer'],
  ['femenina', 'mujer'],
  ['unisex', 'unisex'],
  ['todos', 'unisex'],
]);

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
      .map((item) => item.trim())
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

function normalizeGenderInput(value) {
  if (!value) return null;
  const key = stripDiacritics(value);
  return GENDER_ALIASES.get(key) || null;
}

router.post(
  '/add_product',
  verificarToken,
  upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'file', maxCount: 1 },
  ]),
  async (req, res) => {
    const role = req.user.role ?? req.user.rol;
    if (role !== 'admin' && role !== 'supervisor') {
      return res.status(403).json({ error: 'Acceso denegado' });
    }

    try {
      const { name, description, price, familias, familia, family, genero, gender } = req.body;
      const files = req.files ?? {};
      const file = (files.image && files.image[0]) || (files.file && files.file[0]);

      if (!name || !file || !price) {
        return res.status(400).json({ error: 'Faltan campos requeridos' });
      }

      const numericPrice = Number(price);
      if (isNaN(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ error: 'El precio debe ser un número positivo' });
      }

      const { families, invalid } = normalizeFamiliesInput(familias, familia, family);
      if (invalid.length > 0) {
        return res
          .status(400)
          .json({ error: `Las siguientes familias no son válidas: ${invalid.join(', ')}` });
      }

      if (!families.length) {
        return res.status(400).json({ error: 'Debes proporcionar al menos una familia válida' });
      }

      const genderInput = normalizeGenderInput(genero ?? gender);
      if (!genderInput) {
        return res.status(400).json({ error: 'El género proporcionado no es válido' });
      }

      const existingProduct = await prisma.product.findFirst({
        where: { name },
      });

      if (existingProduct) {
        return res.status(400).json({ error: 'El producto ya existe' });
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

      const imageUrl = uploadResult.secure_url;

      const product = await prisma.product.create({
        data: {
          name,
          description,
          image_url: imageUrl,
          price: numericPrice,
          familias: families,
          genero: genderInput,
        },
      });

      res.json(toSerializable({
        message: 'Producto agregado correctamente',
        product,
      }));
    } catch (err) {
      console.error('Error al agregar producto:', err);
      res.status(500).json({ error: 'Error al agregar el producto' });
    }
  }
);

export default router;
