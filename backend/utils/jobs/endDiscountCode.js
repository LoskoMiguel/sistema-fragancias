import prisma from '../../db/db.js';

export default function(agenda) {
    agenda.define('endDiscountCode', async (job) => {
        const { id_discount_code } = job.attrs.data;

        try {
            await prisma.DiscountCode.update({
                where: { id: BigInt(id_discount_code) },
                data: { is_active: false }
            });
            console.log(`Discount code ${id_discount_code} deactivated.`);
        } catch (error) {
            console.error(`Error deactivating discount code ${id_discount_code}:`, error);
        }
    });
}