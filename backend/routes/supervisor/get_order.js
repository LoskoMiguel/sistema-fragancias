// const express = require('express');
// const pool = require('../../db/db');
// const { authenticateToken: verificarToken } = require('../auth');

// const router = express.Router();

// router.get('/getAllOrders', verificarToken, async (req, res) => {
//     const role = req.user.role ?? req.user.rol;

//     if (role !== 'admin' && role !== 'supervisor') {
//         return res.status(403).json({ error: 'Acceso denegado' });
//     }

//     try {
//         const result = await pool.query('SELECT * FROM sales ORDER BY id DESC');
//         res.json(result.rows);
//     } catch (err) {
//         console.error('Error obteniendo órdenes:', err);
//         res.status(500).json({ error: 'Error al obtener las órdenes' });
//     }
// });

// module.exports = router;
