import express from 'express';
import prisma from '../db/db.js';
import { authenticateToken as verificarToken } from './auth.js';
import { toSerializable } from '../utils/serialize.js';

const router = express.Router();

router.get('/overview', verificarToken, async (req, res) => {
  const requesterRole = req.user.role ?? req.user.rol;

  if (requesterRole !== 'admin' && requesterRole !== 'supervisor') {
    return res.status(403).json({ error: 'Acceso denegado' });
  }

  try {
    const [
      totalSalesAgg,
      totalOrders,
      totalCustomers,
      totalProducts,
      sales,
      customers,
      staff,
      products,
    ] = await Promise.all([
      prisma.productDetail.aggregate({
        _sum: { price_total: true },
      }),
      prisma.sale.count(),
      prisma.user.count({
        where: { role: { notIn: ['admin', 'supervisor'] } },
      }),
      prisma.product.count(),
      prisma.sale.findMany({
        orderBy: { id: 'desc' },
        take: 100,
        include: {
          client: {
            select: { id: true, name: true, email: true },
          },
          details: {
            include: {
              product: {
                select: { id: true, name: true, price: true },
              },
            },
          },
        },
      }),
      prisma.user.findMany({
        where: { role: { notIn: ['admin', 'supervisor'] } },
        take: 200,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        include: {
          sales_as_client: {
            include: {
              details: {
                select: { price_total: true },
              },
            },
          },
        },
      }),
      prisma.user.findMany({
        where: { role: { in: ['admin', 'supervisor'] } },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        take: 100,
      }),
      prisma.product.findMany({
        include: { details: true },
      }),
    ]);

    const totals = {
      sales: Number(totalSalesAgg._sum.price_total) || 0,
      orders: totalOrders || 0,
      customers: totalCustomers || 0,
      products: totalProducts || 0,
    };

    const orders = sales.map((sale) => {
      const items = sale.details.map((d) => {
        const unitPrice = Number(d.price_und ?? d.product?.price ?? 0);
        const quantity = Number(d.quantity);

        return {
          productId: d.product?.id,
          productName: d.product?.name,
          quantity,
          unitPrice,
          lineTotal: Number(d.price_total ?? quantity * unitPrice),
        };
      });

      return {
        id: sale.id,
        customerId: sale.id_client,
        customerName: sale.client?.name || 'Cliente',
        customerEmail: sale.client?.email || '',
        items,
        itemsCount: items.length,
        totalItems: items.reduce((acc, i) => acc + i.quantity, 0),
        total: items.reduce((acc, i) => acc + i.lineTotal, 0),
        status: sale.status ?? 'procesando',
        date: sale.date_sale?.toISOString() ?? null,
      };
    });

    const customersData = customers.map((u) => {
      const allDetails = u.sales_as_client.flatMap((s) => s.details);
      const totalSpent = allDetails.reduce(
        (acc, d) => acc + Number(d.price_total ?? 0),
        0
      );

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.created_at?.toISOString() ?? null,
        ordersCount: u.sales_as_client.length,
        totalSpent,
      };
    });

    const now = new Date();
    const customersMetrics = {
      active: customersData.length,
      newThisMonth: customersData.filter((c) => {
        if (!c.createdAt) return false;
        const date = new Date(c.createdAt);
        return (
          date.getMonth() === now.getMonth() &&
          date.getFullYear() === now.getFullYear()
        );
      }).length,
      returning: customersData.filter((c) => c.ordersCount > 0).length,
    };

    const productsAnalytics = products.map((p) => {
      const unitsSold = p.details.reduce(
        (acc, d) => acc + Number(d.quantity),
        0
      );

      const revenue = p.details.reduce(
        (acc, d) => acc + Number(d.price_total ?? 0),
        0
      );

      return {
        id: p.id,
        name: p.name,
        price: Number(p.price) || 0,
        imageUrl: p.image_url,
        unitsSold,
        revenue,
      };
    });

    const topSelling = [...productsAnalytics]
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 5);

    const topRevenue = [...productsAnalytics]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    res.status(200).json(
      toSerializable({
        totals,
        orders: {
          list: orders,
          recent: orders.slice(0, 5),
        },
        products: {
          analytics: productsAnalytics,
          topSelling,
          topRevenue,
        },
        customers: {
          list: customersData,
          metrics: customersMetrics,
        },
        staff,
      })
    );
  } catch (error) {
    console.error('Error obteniendo datos del dashboard:', error);
    res.status(500).json({ error: 'Error al obtener los datos del dashboard' });
  }
});

export default router;
