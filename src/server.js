import { config } from './config/env.config.js';

import mongoose from 'mongoose';
import logger from './config/logger.config.js';
import app from './app.js';

// Finalizar el proceso ante un error critico
const shutdownWithError = (message) => {
    process.exitCode = 1;

    // Limite de espera para evitar un cierre bloqueado
    const shutdownTimeout = setTimeout(() => {
        process.exit(1);
    }, 5000);

    // Esperar a que Winston finalice sus registros
    logger.once('finish', () => {
        clearTimeout(shutdownTimeout);
        process.exit(1);
    });

    logger.fatal(message);
    logger.end();
};

// Iniciar conexion con MongoDB
mongoose.connect(config.mongoUri)
    .then(() => {
        logger.info(
            'Conexión a MongoDB establecida correctamente'
        );

        app.listen(config.port, () => {
            logger.info(
                `Servidor ShipNow escuchando en el puerto ${config.port}`
            );
        });
    })
    .catch(() => {
        shutdownWithError(
            'Error crítico al conectar con MongoDB'
        );
    });