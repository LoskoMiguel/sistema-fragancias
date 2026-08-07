import express from 'express';
import prisma from '../db/db.js';
import { authenticateToken as verificarToken } from './auth.js';

const router = express.Router();

router.get('/getOrdersSelf', verificarToken, async (req, res) => {
  const id = req.user.id;

  try {
    const sales = await prisma.sale.findMany({
      where: { id_client: BigInt(id) },
      orderBy: { id: 'desc' },
      include: {
        details: {
          include: { product: true },
        },
      },
    });

    if (sales.length === 0) {
      return res
        .status(404)
        .json({ error: 'No se encontraron órdenes para este usuario' });
    }

    res.status(200).json(sales);
  } catch (err) {
    console.error('Error obteniendo órdenes:', err);
    res.status(500).json({ error: 'Error al obtener las órdenes' });
  }
});

export default router;