import prisma from '../../db/db.js';

export default function (agenda) {
  agenda.define('start-promotion', async (job) => {
    const { productId } = job.attrs.data;
    if (!productId) return;

    try {
      await prisma.product.update({
        where: { id: Number(productId) },
        data: { 
          is_promotion: true,
          status: 'activa'
        },
      });
      console.log(`Promoción iniciada para el producto ${productId}`);
    } catch (error) {
      console.error(`Error iniciando promoción para ${productId}:`, error);
    }
  });
}
