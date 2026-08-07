import express from 'express';
import prisma from '../db/db.js';
import { toSerializable } from '../utils/serialize.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        skip,
        take: limit,
        orderBy: { id: 'desc' },
      }),
      prisma.product.count(),
    ]);

    res.status(200).json({
      data: toSerializable(products),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error('Error obteniendo productos:', err);
    res.status(500).json({ error: 'Error al obtener los productos' });
  }
});

export default router;
