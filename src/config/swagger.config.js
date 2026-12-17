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

            description: `
## Proyecto Final - Programación Backend III

ShipNow es una API REST orientada a la gestión de pedidos,
productos y operaciones logísticas.

La aplicación implementa una arquitectura por capas,
separando rutas, controladores, servicios, repositorios
y modelos de datos.

### Funcionalidades principales

- Gestión de usuarios y roles.
- Protección de contraseñas mediante bcrypt.
- Gestión de productos, stock y costos de envío.
- Gestión de pedidos y sus estados.
- Creación, actualización y eliminación de envíos.
- Asignación de conductores.
- Seguimiento mediante códigos de tracking únicos.
- Historial de estados de los envíos.
- Sincronización de estados entre pedidos y envíos.
- Generación de datos de prueba consistentes mediante mocks.
- Paginación y filtros en los listados.

### Gestión de archivos

La API utiliza Multer para cargar documentos de usuarios,
licencias de conducir y comprobantes de entrega.

- Formatos permitidos: PDF, JPEG y PNG.
- Tamaño máximo por archivo: 5 MiB.
- Validación de extensión, tipo MIME y firma binaria.
- Nombres de archivos únicos mediante UUID.
- Límite de 10 cargas simultáneas por proceso.
- Almacenamiento físico y registro de metadatos en MongoDB.

### Manejo de errores y logging

- Manejo centralizado de errores mediante CustomError.
- Respuestas de error con códigos y mensajes consistentes.
- Logging mediante Winston.
- Archivos combined.log y error.log.
- Rotación y retención limitada de archivos de log.
- Registro de solicitudes HTTP según el nivel configurado.
- Protección de información sensible en los registros.

### Entornos y disponibilidad

La aplicación admite los entornos development, test
y production.

Los endpoints de mocks y diagnóstico de logging
están restringidos en producción.

El endpoint GET /api/health informa la disponibilidad
según el estado de conexión de Mongoose:

- HTTP 200: base de datos conectada.
- HTTP 503: base de datos no disponible.

Las solicitudes JSON y URL-encoded tienen un límite
de 100 KB.

La disponibilidad de Swagger se controla mediante
la variable SWAGGER_ENABLED.

### Docker y persistencia

La aplicación puede ejecutarse mediante Docker Compose,
utilizando una imagen multietapa de Node.js 22,
un usuario no root y MongoDB 8.

La infraestructura incluye:

- Health Checks para la API y MongoDB.
- Arranque condicionado a la disponibilidad de MongoDB.
- Red dedicada para los servicios.
- Volúmenes persistentes para datos, documentos y logs.
- Recuperación de la conexión con MongoDB tras una caída.

### Testing

El proyecto incluye pruebas automatizadas mediante
Mocha, Chai y Supertest.

Las pruebas utilizan una base de datos independiente
del entorno de desarrollo.

### Alcance académico

La API está diseñada para una demostración académica local.
No implementa autenticación ni autorización de acceso
a los endpoints de negocio y no debe exponerse públicamente
sin incorporar las medidas de seguridad correspondientes.
            `.trim()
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
                description: 'Disponibilidad de la API y conexión con MongoDB'
            },
            {
                name: 'Users',
                description: 'Gestión de usuarios, roles, documentos y licencias'
            },
            {
                name: 'Products',
                description: 'Gestión de productos, stock, paginación y costos de envío'
            },
            {
                name: 'Orders',
                description: 'Gestión de pedidos, estados, paginación y filtros'
            },
            {
                name: 'Deliveries',
                description: 'Gestión de envíos, conductores, tracking y comprobantes'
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