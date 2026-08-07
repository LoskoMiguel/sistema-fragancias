require('dotenv').config();

const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const morgan = require('morgan');
const agenda = require('./utils/jobs/agenda.js').default;

const app = express();

function resolveRouter(moduleExport, label) {
    const handler = moduleExport?.default || moduleExport;
    if (typeof handler !== 'function') {
        if (label) {
            console.warn(`Omitiendo ${label}: el módulo no exporta un handler de Express válido.`);
        }
        return null;
    }
    return handler;
}

const authModule = require('./routes/auth');
const authapp = resolveRouter(authModule?.app, 'routes/auth');
const asignSupervisorApp = resolveRouter(require('./routes/admin/asignSupervisor'), 'routes/admin/asignSupervisor');
const asignAdminApp = resolveRouter(require('./routes/admin/asignAdmin'), 'routes/admin/asignAdmin');
const addproductApp = resolveRouter(require('./routes/supervisor/products'), 'routes/supervisor/products');
const updateproductApp = resolveRouter(require('./routes/supervisor/update_product'), 'routes/supervisor/update_product');
const deleteproductApp = resolveRouter(require('./routes/supervisor/delete_product'), 'routes/supervisor/delete_product');
const getproductsApp = resolveRouter(require('./routes/show_products'), 'routes/show_products');
const update_orderApp = resolveRouter(require('./routes/supervisor/update_order'), 'routes/supervisor/update_order');
const delete_orderApp = resolveRouter(require('./routes/supervisor/delete_order'), 'routes/supervisor/delete_order');
const get_orderApp = resolveRouter(require('./routes/supervisor/get_order'), 'routes/supervisor/get_order');
const get_orders_sellerApp = resolveRouter(require('./routes/supervisor/get_orders_seller'), 'routes/supervisor/get_orders_seller');
const get_order_selfApp = resolveRouter(require('./routes/get_order_self'), 'routes/get_order_self');
const getUsersApp = resolveRouter(require('./routes/admin/get_users'), 'routes/admin/get_users');
const dashboardApp = resolveRouter(require('./routes/dashboard'), 'routes/dashboard');
const promotionsApp = resolveRouter(require('./routes/supervisor/promotions'), 'routes/supervisor/promotions');
const publicPromotionsApp = resolveRouter(require('./routes/promotions'), 'routes/promotions');
const discountCodesApp = resolveRouter(require('./routes/supervisor/discount_codes'), 'routes/supervisor/discount_codes');

const registerStartDiscountCodeJob = require('./utils/jobs/startDiscountCode.js').default;
const registerEndDiscountCodeJob = require('./utils/jobs/endDiscountCode.js').default;
const registerStartPromotionJob = require('./utils/jobs/startPromotion.js').default;
const registerEndPromotionJob = require('./utils/jobs/endPromotion.js').default;

registerStartDiscountCodeJob(agenda);
registerEndDiscountCodeJob(agenda);
registerStartPromotionJob(agenda);
registerEndPromotionJob(agenda);

(async function() {
    await agenda.start();
    console.log("Agenda started and processing jobs.");
})();

if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}

const allowedOrigins = process.env.CORS_ORIGIN
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const corsOptions = {};
if (allowedOrigins?.length) {
    corsOptions.origin = allowedOrigins;
}

app.use(cors(corsOptions));
app.use(helmet({
    crossOriginResourcePolicy: false,
}));
app.use(compression());
if (process.env.NODE_ENV !== 'test') {
    const logFormat = process.env.LOG_FORMAT || (process.env.NODE_ENV === 'production' ? 'combined' : 'dev');
    app.use(morgan(logFormat));
}

app.use(express.urlencoded({ extended: true }));

app.use(express.json());

app.get('/', (_req, res) => {
    res.json({
        status: 'ok',
        message: 'API de Vanderblit operativa',
        routes: {
            productos: '/products',
            dashboard: '/dashboard',
            salud: '/health',
        },
    });
});

if (authapp) app.use(authapp);
if (asignSupervisorApp) app.use('/admin', asignSupervisorApp);
if (addproductApp) app.use('/supervisor', addproductApp);
if (asignAdminApp) app.use('/admin', asignAdminApp);
if (updateproductApp) app.use('/supervisor', updateproductApp);
if (deleteproductApp) app.use('/supervisor', deleteproductApp);
if (getproductsApp) app.use('/products', getproductsApp);
if (update_orderApp) app.use('/supervisor', update_orderApp);
if (delete_orderApp) app.use('/supervisor', delete_orderApp);
if (get_orderApp) app.use('/supervisor', get_orderApp);
if (get_orders_sellerApp) app.use('/supervisor', get_orders_sellerApp);
if (get_order_selfApp) app.use('/supervisor', get_order_selfApp);
if (getUsersApp) app.use('/admin', getUsersApp);
if (dashboardApp) app.use('/dashboard', dashboardApp);
if (promotionsApp) app.use('/supervisor/promotions', promotionsApp);
if (publicPromotionsApp) app.use('/promotions', publicPromotionsApp);
if (discountCodesApp) app.use('/supervisor/discount_codes', discountCodesApp);

app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
});

app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.BIND_ADDRESS || '0.0.0.0';

app.listen(PORT, HOST, () => {
    console.log(`Server is running on port ${PORT}`);
});
