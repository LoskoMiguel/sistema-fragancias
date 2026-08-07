const express = require('express');
const prisma = require('../../db/db');
const { authenticateToken: verificarToken } = require('../auth');
const { toSerializable } = require('../../utils/serialize.js');

const router = express.Router();

function parseRoles(paramValue) {
  if (!paramValue) return null;
  return paramValue
    .split(',')
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
}

router.get('/users', verificarToken, async (req, res) => {
  const requesterRole = req.user.role ?? req.user.rol;

  if (requesterRole !== 'admin' && requesterRole !== 'supervisor') {
    return res.status(403).json({ error: 'Acceso denegado' });
  }

  const rolesFilter = parseRoles(req.query.roles);
  const excludeRolesFilter = parseRoles(req.query.excludeRoles);
  const includeCurrent = req.query.includeCurrent === 'true';
  const currentEmail =
    typeof req.user.email === 'string' ? req.user.email.trim().toLowerCase() : '';

  const where = {};
  const notFilters = [];

  if (rolesFilter && rolesFilter.length > 0) {
    where.role = { in: rolesFilter };
  } else if (excludeRolesFilter && excludeRolesFilter.length > 0) {
    where.role = { notIn: excludeRolesFilter };
  }

  if (!includeCurrent && currentEmail) {
    notFilters.push({
      email: { equals: currentEmail, mode: 'insensitive' },
    });
  }

  if (notFilters.length > 0) {
    where.NOT = notFilters;
  }

  try {
    const users = await prisma.user.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        created_at: true,
      },
    });

    const response = users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.created_at ? user.created_at.toISOString() : null,
    }));

    res.json(toSerializable(response));
  } catch (error) {
    console.error('Error obteniendo usuarios:', error);
    res.status(500).json({ error: 'Error al obtener los usuarios' });
  }
});

module.exports = router;
module.exports.default = router;
