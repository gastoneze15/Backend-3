import swaggerJSDoc from 'swagger-jsdoc';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const swaggerOptions = {
    failOnErrors: true,
    definition: {
        openapi: '3.0.3',
        info: {
            title: 'ShipNow API',
            version: '1.0.0',
            description:
                'API desarrollada para Programación Backend III. ' +
                'ShipNow es un sistema de gestión de pedidos y entregas ' +
                'implementado mediante una arquitectura por capas. ' +
                'Incluye gestión de usuarios, pedidos y entregas, ' +
                'generación de datos de prueba mediante mocks, ' +
                'manejo centralizado de errores, logging con Winston, ' +
                'testing funcional automatizado con Mocha, Chai y Supertest, ' +
                'y gestión de archivos mediante Multer. ' +
                'Permite cargar documentos de usuarios, licencias de conducir ' +
                'y comprobantes de entrega mediante solicitudes multipart/form-data. ' +
                'Los archivos se almacenan físicamente en carpetas organizadas ' +
                'y sus metadatos se registran en MongoDB. ' +
                'Se aplican validaciones de formato, tamaño, tipo de documento ' +
                'y existencia de las entidades asociadas. ' +
                'Los listados de usuarios, pedidos y entregas incluyen ' +
                'paginación, límites de resultados y filtros. ' +
                'La API cuenta con configuración diferenciada para los entornos ' +
                'development, test y production, validación de variables de entorno, ' +
                'límites de solicitudes y un endpoint de Health Check. ' +
                'Los endpoints de mocks y diagnóstico de logging están ' +
                'restringidos en producción. ' +
                'La disponibilidad de Swagger se configura mediante SWAGGER_ENABLED. ' +
                'La aplicación puede ejecutarse mediante Docker, utilizando ' +
                'variables de entorno externas y volúmenes persistentes.'
        },
        servers: [
            {
                url: '/',
                description: 'Servidor actual de ShipNow API'
            }
        ],
        tags: [
            {
                name: 'Health',
                description: 'Estado operativo de la API'
            },
            {
                name: 'Users',
                description: 'Gestión de usuarios, paginación, documentos y licencias de conducir'
            },
            {
                name: 'Orders',
                description: 'Gestión de pedidos, paginación y filtros por estado'
            },
            {
                name: 'Deliveries',
                description: 'Gestión de entregas, paginación y carga de comprobantes'
            },
            {
                name: 'Mocks',
                description: 'Generación de datos de prueba en desarrollo y testing'
            },
            {
                name: 'Logger',
                description: 'Diagnóstico del sistema de logging en desarrollo y testing'
            }
        ]
    },
    apis: [
        path.join(__dirname, '../docs/*.yaml').replace(/\\/g, '/')
    ]
};

const swaggerSpec = swaggerJSDoc(swaggerOptions);

export default swaggerSpec;