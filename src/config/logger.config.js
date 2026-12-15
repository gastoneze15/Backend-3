import winston from 'winston';
import { config } from './env.config.js';

// Aislar los registros del entorno de testing
const logDirectory =
    config.nodeEnv === 'test' ? 'logs-test' : 'logs';

// Niveles personalizados de ShipNow
const levels = {
    fatal: 0,
    error: 1,
    warning: 2,
    info: 3,
    http: 4,
    debug: 5
};

// Formato centralizado de los registros
const logFormat = winston.format.combine(

    winston.format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss'
    }),

    winston.format.errors({
        stack: false
    }),

    winston.format.printf(
        ({ timestamp, level, message }) => {

            // Evitar saltos de linea dentro de un registro
            const safeMessage = String(message)
                .replace(/[\r\n]/g, ' ');

            return `${timestamp} [${level}] ${safeMessage}`;
        }
    )
);

// Filtro exclusivo para errores graves
const errorsOnly = winston.format((info) => {

    return ['fatal', 'error'].includes(info.level)
        ? info
        : false;
});

// Transportes disponibles en todos los ambientes
const transports = [

    // Registro exclusivo de errores
    new winston.transports.File({
        dirname: logDirectory,
        filename: 'error.log',
        level: 'error',

        format: errorsOnly(),

        maxsize: 10 * 1024 * 1024,
        maxFiles: 5,
        tailable: true
    }),

    // Registro general de actividad
    new winston.transports.File({
        dirname: logDirectory,
        filename: 'combined.log',
        level: config.logLevel,

        maxsize: 10 * 1024 * 1024,
        maxFiles: 5,
        tailable: true
    })
];

// Habilitar consola solamente en desarrollo
if (config.nodeEnv === 'development') {

    transports.push(
        new winston.transports.Console({
            level: config.logLevel
        })
    );
}

// Instancia centralizada del logger
const logger = winston.createLogger({
    levels,
    level: config.logLevel,
    format: logFormat,
    transports
});

export default logger;