import express from 'express';
import prisma from '../../db/db.js';
import { cloudinary } from '../../db/cloudinary.js';
import { authenticateToken as verificarToken } from '../auth.js';

const router = express.Router();

router.delete('/delete_product/:id', verificarToken, async (req, res) => {
  const role = req.user.role ?? req.user.rol;
  if (role !== 'admin' && role !== 'supervisor') {
    return res.status(403).json({ error: 'Acceso denegado' });
  }

  const { id } = req.params;

  try {
    const product = await prisma.product.findUnique({
      where: { id: Number(id) },
      select: { image_url: true },
    });

    if (!product) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const imageUrl = product.image_url;

    if (imageUrl) {
      try {
        const urlParts = imageUrl.split('/');
        const fileWithExt = urlParts[urlParts.length - 1];
        const folder = urlParts[urlParts.length - 2];
        const publicId = `${folder}/${fileWithExt.split('.')[0]}`;

        await cloudinary.uploader.destroy(publicId);
      } catch (err) {
        console.warn('No se pudo eliminar la imagen en Cloudinary:', err.message);
      }
    }

    await prisma.product.delete({
      where: { id: Number(id) },
    });

    res.json({ message: 'Producto eliminado correctamente' });
  } catch (err) {
    console.error('Error al eliminar producto:', err);
    res.status(500).json({ error: 'Error al eliminar el producto' });
  }
});

export default router;