const express = require('express');
const cors = require('cors');
const prisma = require('../../db/db');
const { authenticateToken: verificarToken } = require('../auth');
const { asignarRole } = require('./role');
const { toSerializable } = require('../../utils/serialize.js');

const app = express();

app.use(cors());
app.use(express.json());

function buildSafeUserPayload(user) {
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.created_at ?? null,
  };
}

app.put('/asignSupervisor', verificarToken, async (req, res) => {
  const rawEmail = req.body.email;
  const requesterRole = req.user.role ?? req.user.rol;

  if (requesterRole !== 'admin') {
    return res.status(403).json({ error: 'Acceso denegado' });
  }

  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!email) {
    return res.status(400).json({ error: 'El email es obligatorio' });
  }

  const requesterEmail =
    typeof req.user.email === 'string' ? req.user.email.trim().toLowerCase() : '';

  if (email === requesterEmail) {
    return res
      .status(400)
      .json({ error: 'No puedes asignarte a ti mismo el rol de supervisor' });
  }

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, email: true, name: true, created_at: true },
    });

    if (!existingUser) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    if (existingUser.role === 'supervisor') {
      return res.status(400).json({ error: 'El usuario ya es supervisor' });
    }

    if (existingUser.role === 'admin') {
      return res
        .status(400)
        .json({ error: 'No se puede asignar el rol de supervisor a un administrador' });
    }

    const updatedUser = await asignarRole(email, 'supervisor');

    res.json(
      toSerializable({
        message: 'Usuario actualizado a supervisor',
        usuario: buildSafeUserPayload(updatedUser),
      })
    );
  } catch (error) {
    if (error?.message === 'Usuario no encontrado') {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    console.error('Error al actualizar el usuario a supervisor:', error);
    res.status(500).json({ error: 'Error al actualizar el usuario' });
  }
});

module.exports = app;
module.exports.default = app;
