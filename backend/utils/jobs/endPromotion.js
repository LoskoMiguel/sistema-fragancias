import prisma from '../../db/db.js';

export default function (agenda) {
  agenda.define('end-promotion', async (job) => {
    const { productId } = job.attrs.data;
    if (!productId) return;

    try {
      await prisma.product.update({
        where: { id: Number(productId) },
        data: {
          is_promotion: false,
          // price_promotion: null,
          // percentage_promotion: null,
          // description_promotion: null,
          // start_date: null,
          // end_date: null,
          status: 'finalizada',
        },
      });
      console.log(`Promoción finalizada para el producto ${productId}`);
    } catch (error) {
      console.error(`Error finalizando promoción para ${productId}:`, error);
    }
  });
}
