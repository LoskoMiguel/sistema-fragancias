// const express = require('express');
// const pool = require('../../db/db');
// const { authenticateToken: verificarToken } = require('../auth');

// const router = express.Router();

// router.delete('/deleteOrder/:id', verificarToken, async (req, res) => {
//     const role = req.user.role ?? req.user.rol;
//     const orderId = Number(req.params.id);

//     if (!Number.isInteger(orderId) || orderId <= 0) {
//         return res.status(400).json({ error: 'ID de orden inválido' });
//     }

//     try {
//         const { rows } = await pool.query(
//             'SELECT id_client, id_seller, date_sale FROM sales WHERE id = $1',
//             [orderId]
//         );

//         if (rows.length === 0) {
//             return res.status(404).json({ error: 'Orden no encontrada' });
//         }

//         const { id_client, id_seller, date_sale } = rows[0];

//         if (role === 'supervisor' && id_seller && id_seller !== req.user.id) {
//             return res.status(403).json({ error: 'No puedes eliminar órdenes de otro supervisor' });
//         }

//         await pool.query(
//             'DELETE FROM sales WHERE id_client = $1 AND date_sale = $2',
//             [id_client, date_sale]
//         );

//         res.json({ message: 'Orden eliminada correctamente' });
//     } catch (err) {
//         console.error('Error al eliminar orden:', err);
//         res.status(500).json({ error: 'Error al eliminar la orden' });
//     }
// });

// module.exports = router;
