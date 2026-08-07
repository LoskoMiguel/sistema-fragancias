// const cors = require('cors');
// const pool = require('../../db/db');
// const { authenticateToken: verificarToken } = require('../auth');
// const express = require('express');
// const app = express();

// app.use(cors());
// app.use(express.json());

// app.put('/updateOrder/:id', verificarToken, async (req, res) => {
//     const role = req.user.role ?? req.user.rol;
//     const supervisorId = req.user.id;
//     // const orderId = Number(req.params.id);

//     if (!Number.isInteger(orderId) || orderId <= 0) {
//         return res.status(400).json({ error: 'ID de orden inválido' });
//     }

//     const { email_client, products } = req.body;

//     if (!products || !Array.isArray(products) || products.length === 0) {
//         return res.status(400).json({ error: 'El formato de productos es incorrecto' });
//     }

//     const productQuantities = new Map();
//     for (const product of products) {
//         const productId = Number(product?.id);
//         const quantity = Number(product?.cantidad ?? product?.quantity ?? product?.qty ?? 1);

//         if (!Number.isInteger(productId) || productId <= 0) {
//             return res.status(400).json({ error: `Formato de producto inválido: ${product?.id}` });
//         }
//         if (!Number.isInteger(quantity) || quantity <= 0) {
//             return res.status(400).json({ error: `Cantidad inválida para el producto: ${productId}` });
//         }

//         const currentQuantity = productQuantities.get(productId) ?? 0;
//         productQuantities.set(productId, currentQuantity + quantity);
//     }

//     const productIds = Array.from(productQuantities.keys());

//     try {
//         const baseOrderResult = await pool.query(
//             'SELECT id, id_client, id_seller, id_product, quantity, date_sale FROM sales WHERE id = $1',
//             [orderId]
//         );

//         if (baseOrderResult.rows.length === 0) {
//             return res.status(404).json({ error: 'Orden no encontrada' });
//         }

//         const baseOrder = baseOrderResult.rows[0];

//         if (role === 'supervisor' && baseOrder.id_seller && baseOrder.id_seller !== supervisorId) {
//             return res.status(403).json({ error: 'No puedes actualizar órdenes de otro supervisor' });
//         }

//         let targetClientId = baseOrder.id_client;

//         if (email_client) {
//             const clientResult = await pool.query('SELECT id FROM users WHERE email = $1', [email_client]);
//             if (clientResult.rows.length === 0) {
//                 return res.status(404).json({ error: 'Cliente no encontrado' });
//             }
//             targetClientId = clientResult.rows[0].id;
//         }

//         const orderGroupResult = await pool.query(
//             'SELECT id, id_product, quantity FROM sales WHERE id_client = $1 AND date_sale = $2',
//             [baseOrder.id_client, baseOrder.date_sale]
//         );

//         const existingRowsByProduct = new Map();
//         for (const row of orderGroupResult.rows) {
//             existingRowsByProduct.set(Number(row.id_product), row);
//         }

//         const productRows = await pool.query(
//             'SELECT id, price FROM products WHERE id = ANY($1::int[])',
//             [productIds]
//         );

//         if (productRows.rows.length !== productIds.length) {
//             const foundIds = new Set(productRows.rows.map(row => Number(row.id)));
//             const missingId = productIds.find(id => !foundIds.has(id));
//             return res.status(404).json({ error: `Producto no encontrado: ${missingId}` });
//         }

//         const priceMap = new Map(
//             productRows.rows.map(row => [Number(row.id), Number(row.price) || 0])
//         );

//         const client = await pool.connect();

//         try {
//             await client.query('BEGIN');

//             const { rows: [{ colombia_now }] } = await client.query(
//                 "SELECT (NOW() AT TIME ZONE 'America/Bogota')::timestamp AS colombia_now"
//             );

//             const updatedOrders = [];

//             for (const [productId, quantity] of productQuantities.entries()) {
//                 const price = priceMap.get(productId);
//                 const lineTotal = price * quantity;
//                 const existingRow = existingRowsByProduct.get(productId);

//                 if (existingRow) {
//                     const updateResult = await client.query(
//                         `UPDATE sales
//                          SET quantity = $1,
//                              total_price = $2,
//                              id_client = $3,
//                              id_seller = $4,
//                              date_sale = $5
//                          WHERE id = $6
//                          RETURNING *`,
//                         [quantity, lineTotal, targetClientId, supervisorId, colombia_now, existingRow.id]
//                     );
//                     updatedOrders.push(updateResult.rows[0]);
//                     existingRowsByProduct.delete(productId);
//                 } else {
//                     const insertResult = await client.query(
//                         `INSERT INTO sales (id_client, id_seller, id_product, quantity, total_price, date_sale)
//                          VALUES ($1, $2, $3, $4, $5, $6)
//                          RETURNING *`,
//                         [targetClientId, supervisorId, productId, quantity, lineTotal, colombia_now]
//                     );
//                     updatedOrders.push(insertResult.rows[0]);
//                 }
//             }

//             for (const leftoverRow of existingRowsByProduct.values()) {
//                 await client.query('DELETE FROM sales WHERE id = $1', [leftoverRow.id]);
//             }

//             await client.query('COMMIT');

//             res.json({ message: 'Orden actualizada', order: updatedOrders });
//         } catch (txError) {
//             await client.query('ROLLBACK');
//             throw txError;
//         } finally {
//             client.release();
//         }
//     } catch (error) {
//         console.error('Error al actualizar la orden:', error);
//         res.status(500).json({ error: 'Error al actualizar la orden' });
//     }
// });

// module.exports = app;
