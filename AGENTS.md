# VanderBilt — AGENTS.md

## Qué es este proyecto

**VanderBilt (Fragancias Vanderbilt)** es un e-commerce de fragancias premium dirigido al mercado colombiano: vende lociones/perfumes clasificados por **familia olfativa** (Cítricos, Florales, Orientales, Amaderados, Frescos, Aromáticos, Gourmand, Especiados) y **género** (Hombre / Mujer / Unisex). Toda la interfaz, los comentarios y los mensajes de error están en español, con formato de moneda COP (`es-CO`) y manejo de fechas en zona horaria de Colombia (UTC-05:00).

Funcionalidad principal:
- **Tienda pública**: catálogo con paginación, filtros por categoría, ordenamiento, búsqueda, favoritos (wishlist), carrito y ofertas (promociones activas).
- **Panel de administrador** (`dashboard.html`): métricas globales, gestión de usuarios/clientes, asignación de roles, gestión de productos, promociones y códigos de descuento.
- **Panel de supervisor** (`dashboard_supervisor.html`): gestión de inventario (crear/editar/eliminar productos con subida de imagen) y, en el dashboard ampliado, promociones y códigos de descuento.
- **Promociones y códigos de descuento programados**: se activan/desactivan automáticamente por fecha mediante jobs programados (Agenda).

## Arquitectura y layout

La raíz **no** es un repo git; son dos mitades independientes:

- `backend/` — API REST en Node/Express 5 (repo git propio, vive dentro de `backend/`).
- `frontend/` — sitio estático plano: sin `package.json`, sin build step, sin git. Páginas en `frontend/app/*.html`, assets compartidos en `frontend/js` y `frontend/css`, imágenes en `frontend/Vanderbilt/images`.

**Convención obligatoria**: todo el copy, los comentarios y los mensajes de error son en español. Mantén esa convención.

## Stack de tecnologías

### Backend
- **Node.js ≥ 20.19** + **Express 5** (REST API).
- **Prisma 6** ORM + **PostgreSQL** (`prisma/schema.prisma`). El paquete `pg` está en dependencias pero es herencia del enfoque antiguo con SQL crudo (rutas comentadas en `routes/supervisor/*`); el acceso real va por Prisma.
- **Agenda 5** para jobs programados (ver *Jobs*), respaldado por **MongoDB** vía `MONGO_URL`.
- **JWT** (`jsonwebtoken`) para autenticación y **bcrypt** para hash de contraseñas.
- **Cloudinary** para almacenamiento de imágenes de producto, con `multer` (subida a memoria) + `multer-storage-cloudinary`.
- Middleware de seguridad/HTTP: `helmet`, `cors`, `compression`, `morgan`.
- En `package.json` también están `dotenv` y `express-validator` / `@supabase/supabase-js`, pero **estos dos últimos no se usan** en el código.

### Frontend
- HTML/CSS/JS vanilla: **sin framework, sin build step, sin package.json**.
- Fonts: Montserrat + Playfair Display (Google Fonts).
- Estado de cliente en `localStorage`: `user`, `authToken`, `cart`, `wishlist`, `orders`. Nota: algunos flujos (pedidos) son solo locales y no persisten vía API.
- Hojas de estilo por sección: `styles.css` (tienda), `auth.css`, `cart.css`, `orders.css`, `dashboard.css`, `legal.css`.

## Roles y dominio

Tres roles de usuario (`User.role`): `comprador` (cliente), `supervisor` (gestiona catálogo/promos/códigos) y `admin` (asigna roles y ve todo).

Modelo de datos (Prisma, mapeado a tablas sin prefijo en Postgres):
- **User** — cliente/vendedor; `Sales` lo relacionan como `id_client` y como `id_seller`.
- **Product** — nombre, descripción, `image_url`, `price`, `familias[]` (String[]), `genero`, campos de promoción (`is_promotion`, `price_promotion`, `percentage_promotion`, `description_promotion` JSON, `start_date`, `end_date`, `status`).
- **Sale** — pedido con `id_client`, `id_seller`, `status` y `details` (líneas).
- **ProductDetail** — línea de pedido: `id_product`, `quantity`, `price_und`, `price_total`.
- **DiscountCode** — código con `percentage`, `start_date`, `end_date`, `is_active`.

## Backend

### Comandos
- `npm run dev` (nodemon, auto-reload) / `npm start`. `postinstall` ejecuta `prisma generate` automáticamente. **No hay tests** (`npm test` es un stub), no hay lint ni typecheck — la verificación es arrancando el servidor.
- Usa **npm**, no pnpm: `pnpm-lock.yaml` está sin trackear/es obsoleto; `package-lock.json` y el `Dockerfile` (`npm ci`) son la fuente de verdad.

### Sistema de módulos (importante)
- `package.json` **no** tiene `"type": "module"`. `index.js` y `routes/admin/*.js` usan CommonJS (`require`/`module.exports`); las rutas más nuevas `routes/*.js` y `utils/jobs/*.js` usan ESM (`import`/`export`). Esto funciona solo en **Node ≥ 20.19** (`require(esm)`).
- **Rutas nuevas**: usa ESM, importa prisma como `import prisma from '../db/db.js'`, y enlázalas en `index.js` con `require()` a través de `resolveRouter()`.

### Cliente de Prisma
- Es un singleton (`db/db.js`, patrón de caché en `global`) exportado directamente como instancia. **No copies** el import de `routes/admin/*.js` (`const { prisma } = require('../../db/db')`) — eso desestructura una propiedad inexistente y da `undefined`. `src/lib/prisma.js` es un duplicado sin uso; todas las rutas usan `db/db.js`.

### BigInt y serialización
- Los campos de dinero son `BigInt` en `prisma/schema.prisma` (`price`, `price_und`, `price_total`, ...). BigInt rompe `res.json`, así que **toda** respuesta de Prisma debe pasar por `toSerializable` (`utils/serialize.js`), que además convierte Dates a ISO strings.

### Jobs programados (Agenda)
- Promociones y códigos de descuento se encienden/apagan con jobs de Agenda (`utils/jobs/*.js`): `startPromotion`, `endPromotion`, `startDiscountCode`, `endDiscountCode`. Respaldados por `MONGO_URL`, se procesan cada minuto y se registran al arrancar en `index.js`. Los jobs también se (re)programan/cancelan al crear, actualizar o borrar promociones y códigos.

### Variables de entorno (ver `backend/.env`)
`DATABASE_URL`, `MONGO_URL`, `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`, `JWT_SECRET`, `CORS_ORIGIN` (separada por comas), `PORT`, `BIND_ADDRESS`, `NODE_ENV`.

- `JWT_SECRET` cae a un secreto hardcodeado de dev salvo que `NODE_ENV=production` (ahí lanza error). `AUTH_AUTO_CREATE_ON_LOGIN` por defecto es `true` fuera de producción: cualquier email/password auto-crea un usuario en `/login`, y el de `AUTH_AUTO_ADMIN_EMAIL` recibe rol `admin`. No te sorprendas por usuarios auto-creados en dev.

### API (montaje en `index.js`)
- `/register`, `/login` (`routes/auth.js`) — también exporta `authenticateToken` (middleware JWT).
- `/products` (`routes/show_products.js`) — catálogo paginado público (`?page=&limit=`).
- `/supervisor/*` — CRUD de productos (`add_product`, `update_product/:id`, `delete_product/:id`), pedidos (`update_order`, `delete_order`, `get_order`, `get_order_self`, `get_orders_seller`), `promotions`, `discount_codes`.
- `/admin/*` — `asignAdmin`, `asignSupervisor`, `get_users`.
- `/dashboard/overview` — métricas para el panel admin/supervisor (`routes/dashboard.js`).
- `/promotions` — listado público de promociones activas.
- `/health` — health check; `/` devuelve estado y rutas principales.

### Despliegue
- Render (plan free) vía `render.yaml` + `Dockerfile` (node:20-slim, `npm ci --omit=dev`), health check en `/health`.

## Frontend

- No hay build step; se sirve como estático. La URL base de la API por defecto es `http://127.0.0.1:3000` y se puede sobreescribir por página con `window.__API_BASE_URL__` (definido en `js/script.js`, `js/auth.js`, `js/dashboard.js`, `js/dashboard_supervisor.js`). Ponla a una URL de backend local al probar contra `npm run dev`.
- `js/script.js` — lógica de la tienda (productos, ofertas, carrito, wishlist, modales, header).
- `js/auth.js` — login/registro y utilidades de sesión.
- `js/dashboard.js` — panel de administrador (métricas, usuarios, productos, promociones, códigos de descuento).
- `js/dashboard_supervisor.js` — panel de supervisor (inventario).
- `js/orders.js` — listado de "Mis pedidos" (localStorage).
- Normalización compartida de dominio: familias olfativas y género se normalizan con mapas de alias (sin tildes/minúsculas) tanto en `script.js` como en `routes/supervisor/products.js`.
