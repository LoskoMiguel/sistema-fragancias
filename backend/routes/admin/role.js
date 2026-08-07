const prisma = require('../../db/db');

async function asignarRole(rawEmail, role) {
  const email =
    typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : null;

  if (!email) {
    throw new Error('Email inválido');
  }

  try {
    const updatedUser = await prisma.user.update({
      where: { email },
      data: { role },
    });

    return updatedUser;
  } catch (error) {
    if (error?.code === 'P2025') {
      throw new Error('Usuario no encontrado');
    }
    throw error;
  }
}

module.exports = { asignarRole };
module.exports.default = asignarRole;
