import dotenv from 'dotenv';

const isTest = process.env.NODE_ENV === 'test';

dotenv.config({
    path: isTest ? '.env.test' : '.env',
    override: isTest
});

// Variables obligatorias
const requiredEnv = [
    'PORT',
    'MONGODB_URI',
    'NODE_ENV'
];

requiredEnv.forEach((envVar) => {
    if (!process.env[envVar]?.trim()) {
        throw new Error(
            `Falta configurar la variable: ${envVar}`
        );
    }
});

// Validar entorno
const allowedEnvironments = [
    'development',
    'test',
    'production'
];

const nodeEnv = process.env.NODE_ENV;

if (!allowedEnvironments.includes(nodeEnv)) {
    throw new Error('NODE_ENV no es válido');
}

// Validar puerto
const port = Number(process.env.PORT);

if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
) {
    throw new Error('PORT debe ser un puerto válido');
}

// Validar URI de MongoDB
const mongoUri = process.env.MONGODB_URI;

if (!/^mongodb(\+srv)?:\/\/\S+$/.test(mongoUri)) {
    throw new Error('MONGODB_URI no es válida');
}

// Protección para el entorno de testing
if (nodeEnv === 'test') {
    const databaseUrl = new URL(mongoUri);
    const databaseName = databaseUrl.pathname.replace(/^\//, '');

    if (databaseName !== 'shipnow_test') {
        throw new Error(
            'SEGURIDAD: Los tests solo pueden utilizar la base shipnow_test'
        );
    }
}

// Configuración del nivel de logging
const allowedLogLevels = [
    'fatal',
    'error',
    'warning',
    'info',
    'http',
    'debug'
];

const defaultLogLevel =
    nodeEnv === 'development' ? 'debug' : 'info';

const logLevel =
    process.env.LOG_LEVEL ?? defaultLogLevel;

if (!allowedLogLevels.includes(logLevel)) {
    throw new Error('LOG_LEVEL no es válido');
}

// Configuración de Swagger
const swaggerValue =
    process.env.SWAGGER_ENABLED ??
    (nodeEnv === 'production' ? 'false' : 'true');

if (!['true', 'false'].includes(swaggerValue)) {
    throw new Error(
        'SWAGGER_ENABLED debe ser true o false'
    );
}

export const config = Object.freeze({
    port,
    mongoUri,
    nodeEnv,
    logLevel,
    swaggerEnabled: swaggerValue === 'true'
});