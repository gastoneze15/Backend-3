import { Router } from 'express';

import { config } from '../config/env.config.js';
import mocksController from '../controllers/mocksController.js';
import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';

const router = Router();

// Restringir todos los mocks en producción - Modulo 8
router.use((req, res, next) => {

    const allowedEnvironments = [
        'development',
        'test'
    ];

    if (!allowedEnvironments.includes(config.nodeEnv)) {
        return next(
            CustomError.create(ERROR_CODES.MOCKS_NOT_ALLOWED)
        );
    }

    next();
});

// Obtener usuarios ficticios
router.get('/users', (req, res, next) => {
    return mocksController.getUsers(req, res, next);
});

// Obtener repartidores ficticios
router.get('/drivers', (req, res, next) => {
    return mocksController.getDrivers(req, res, next);
});

// Generar datos ficticios
router.post('/generate', (req, res, next) => {
    return mocksController.generateData(req, res, next);
});

export default router;