// const express = require('express');
// const pool = require('../../db/db');
// const { authenticateToken: verificarToken } = require('../auth');

// const router = express.Router();

// router.get('/getOrdersSupervisor', verificarToken, async (req, res) => {
//     const id_supervisor = req.user.id;

//     try {
//         const result = await pool.query(
//             'SELECT * FROM sales WHERE id_seller = $1 ORDER BY id DESC',
//             [id_supervisor]
//         );

//         res.json(result.rows);
//     } catch (err) {
//         console.error('Error obteniendo órdenes:', err);
//         res.status(500).json({ error: 'Error al obtener las órdenes' });
//     }
// });

// module.exports = router;
