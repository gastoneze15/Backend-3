import express from 'express';
import cors from 'cors';

import { config } from './config/env.config.js';

import usersRouter from './routes/users.js';
import productsRouter from './routes/products.js';
import mocksRouter from './routes/mocks.router.js';
import loggerRouter from './routes/logger.router.js';
import ordersRouter from './routes/orders.router.js';
import deliveriesRouter from './routes/deliveries.router.js';

import swaggerUi from 'swagger-ui-express';
import swaggerSpec from './config/swagger.config.js';

import CustomError from './errors/CustomError.js';
import { ERROR_CODES } from './errors/errorDictionary.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { httpLogger } from './middlewares/httpLogger.middleware.js';
const app = express();

// Configuración general
app.disable('x-powered-by');
app.use(httpLogger);
app.use(cors());

app.use(express.json({
    limit: '100kb'
}));

app.use(express.urlencoded({
    extended: true,
    limit: '100kb'
}));

// Rutas principales
app.use('/api/users', usersRouter);
app.use('/api/products', productsRouter);
app.use('/api/mocks', mocksRouter);
app.use('/api/logger', loggerRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/deliveries', deliveriesRouter);

// Swagger configurable según el entorno
if (config.swaggerEnabled) {
    app.use(
        '/api/docs',
        swaggerUi.serve,
        swaggerUi.setup(swaggerSpec)
    );
}

// Health Check - Modulo 8
app.get('/api/health', (req, res) => {
    return res.status(200).json({
        status: 'ok',
        environment: config.nodeEnv,
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString()
    });
});

// Rutas inexistentes
app.use((req, res, next) => {
    next(CustomError.create(ERROR_CODES.ROUTE_NOT_FOUND));
});

// Middleware global de errores
app.use(errorHandler);

export default app;