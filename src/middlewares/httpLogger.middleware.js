import logger from '../config/logger.config.js';

// Recursos conocidos de la API
const knownResources = [
    '/api/users',
    '/api/products',
    '/api/orders',
    '/api/deliveries',
    '/api/mocks',
    '/api/logger',
    '/api/health',
    '/api/docs'
];

// Registrar solicitudes HTTP sin exponer datos sensibles
export const httpLogger = (req, res, next) => {
    const startTime = process.hrtime.bigint();

    const resource = knownResources.find((path) =>
        req.path === path ||
        req.path.startsWith(`${path}/`)
    ) || 'recurso-no-identificado';

    res.once('finish', () => {
        const elapsedTime =
            Number(process.hrtime.bigint() - startTime) / 1e6;

        const routePath =
            typeof req.route?.path === 'string'
                ? req.route.path
                : 'ruta-no-identificada';

        logger.http(
            `${req.method} | ${resource} | ${routePath} | HTTP ${res.statusCode} | ${elapsedTime.toFixed(2)} ms`
        );
    });

    next();
};