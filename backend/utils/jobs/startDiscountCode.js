import prisma from '../../db/db.js';

export default function(agenda) {
    agenda.define('startDiscountCode', async (job) => {
        const { id_discount_code } = job.attrs.data;
        
        try {
            await prisma.DiscountCode.update({
                where: { id: BigInt(id_discount_code) },
                data: { is_active: true }
            });
            console.log(`Discount code ${id_discount_code} activated.`);
        } catch (error) {
            console.error(`Error activating discount code ${id_discount_code}:`, error);
        }
    });
}