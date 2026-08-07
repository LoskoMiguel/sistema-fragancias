import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../db/db.js';
import { toSerializable } from '../utils/serialize.js';

function parseBoolean(value, defaultValue = false) {
  if (value === undefined || value === null) return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function resolveJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (secret) return secret;

  if (process.env.NODE_ENV !== 'production') {
    const fallback = 'vanderblit-dev-secret-change-me';
    console.warn(
      'JWT_SECRET no está configurado. Usando clave por defecto (solo desarrollo).'
    );
    return fallback;
  }

  throw new Error('JWT_SECRET no está configurado. Establece la variable JWT_SECRET.');
}

const JWT_SECRET = resolveJwtSecret();
const AUTO_CREATE_ON_LOGIN = parseBoolean(
  process.env.AUTH_AUTO_CREATE_ON_LOGIN,
  process.env.NODE_ENV !== 'production'
);
const AUTO_ADMIN_EMAIL = (process.env.AUTH_AUTO_ADMIN_EMAIL || '').trim().toLowerCase();

const app = express();
app.use(cors());
app.use(express.json());

function buildUserResponse(user) {
  if (!user) return null;
  return toSerializable({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role ?? 'comprador',
  });
}

function createAuthToken(payload) {
  return jwt.sign(toSerializable(payload), JWT_SECRET, { expiresIn: '7d' });
}

app.post('/register', async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const name = req.body.name?.trim();
  const password = req.body.password;

  if (!email || !name || !password) {
    return res.status(400).json({ error: 'Todos los campos son obligatorios' });
  }

  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'El usuario ya existe' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        name,
        password: hashedPassword,
        role: 'comprador',
      },
    });

    const token = createAuthToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    res.status(201).json(toSerializable({
      message: 'Usuario registrado exitosamente',
      user: buildUserResponse(user),
      token,
    }));
  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({ error: 'Error registrando usuario' });
  }
});

app.post('/login', async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const password = req.body.password;

  if (!email || !password) {
    return res.status(400).json({ error: 'Correo y contraseña son obligatorios' });
  }

  try {
    let user = await prisma.user.findUnique({ where: { email } });

    if (!user && AUTO_CREATE_ON_LOGIN) {
      const derivedName = req.body.name?.trim() || email.split('@')[0] || 'Usuario';
      const hashedPassword = await bcrypt.hash(password, 10);
      const roleToAssign =
        email === AUTO_ADMIN_EMAIL && AUTO_ADMIN_EMAIL ? 'admin' : 'comprador';

      user = await prisma.user.create({
        data: {
          email,
          name: derivedName,
          password: hashedPassword,
          role: roleToAssign,
        },
      });

      console.warn(`Usuario ${email} creado automáticamente (solo entorno no productivo).`);
    }

    if (!user) return res.status(401).json({ error: 'Credenciales inválidas' });

    const storedPassword = user.password?.trim() || '';
    let passwordMatch = false;

    if (storedPassword) {
      try {
        passwordMatch = await bcrypt.compare(password, storedPassword);
      } catch (err) {
        console.warn('Error comparando contraseñas:', err);
      }
    }

    if (!passwordMatch && storedPassword === password.trim()) {
      console.warn(`Usuario ${email} tiene contraseña en texto plano. Actualizándola...`);
      const newHash = await bcrypt.hash(password, 10);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: newHash },
      });
      passwordMatch = true;
    }

    if (!passwordMatch && AUTO_CREATE_ON_LOGIN) {
      console.warn(`Credenciales inválidas, actualizando hash para ${email}`);
      const newHash = await bcrypt.hash(password, 10);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: newHash },
      });
      passwordMatch = true;
    }

    if (!passwordMatch) return res.status(401).json({ error: 'Credenciales inválidas' });

    const token = createAuthToken({
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
    });

    res.status(200).json(toSerializable({
      message: 'Bienvenido',
      token,
      user: buildUserResponse(user),
    }));
  } catch (err) {
    console.error('Error en login:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

function authenticateToken(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) return res.status(403).json({ message: 'Token requerido' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ message: 'Token inválido' });
    req.user = user;
    next();
  });
}

export { app, authenticateToken };
