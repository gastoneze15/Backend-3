# ShipNow API

**Proyecto final de Programación Backend III | Coderhouse**

API REST para la gestión de usuarios, productos, pedidos y entregas, desarrollada con Node.js, Express y MongoDB. Integra arquitectura por capas, seguimiento logístico, generación de datos de prueba, manejo centralizado de errores, documentación interactiva, almacenamiento de archivos y ejecución reproducible con Docker Compose.

| Indicador | Resultado al 17/12/2026 |
|---|---:|
| Versión | 1.0.0 |
| Pruebas automatizadas aprobadas | 301 |
| Operaciones documentadas | 30 |
| Rutas OpenAPI | 20 |
| Esquemas reutilizables | 23 |
| Códigos de error | 40 |
| Servicios Docker saludables | 2 |

> Proyecto académico para demostración local. No incorpora autenticación ni autorización y no debe exponerse públicamente sin controles adicionales.

## Índice

- [Tecnologías](#tecnologías)
- [Arquitectura](#arquitectura)
- [Instalación local](#instalación-local)
- [Docker Compose](#docker-compose)
- [Endpoints](#endpoints)
- [Flujo logístico](#flujo-logístico)
- [Paginación y filtros](#paginación-y-filtros)
- [Mocks](#mocks)
- [Manejo de errores](#manejo-de-errores)
- [Logging](#logging)
- [Carga de archivos](#carga-de-archivos)
- [Swagger](#swagger)
- [Testing](#testing)
- [Health Check](#health-check)
- [Seguridad y limitaciones](#seguridad-y-limitaciones)
- [Evolución académica](#evolución-académica)

## Tecnologías

| Tecnología | Versión declarada o entorno |
|---|---|
| Node.js | 22 |
| JavaScript | ES Modules |
| Express | ^4.21.2 |
| MongoDB | 8.0 en Docker |
| Mongoose | 9.13.5 |
| dotenv / CORS | ^18.0.4 / ^2.8.5 |
| Faker / bcryptjs | ^10.6.0 / ^3.0.3 |
| Winston / Multer | ^3.19.0 / ^2.5.0 |
| swagger-jsdoc / swagger-ui-express | ^6.3.0 / ^5.0.1 |
| OpenAPI | 3.0.3 |
| Mocha / Chai / Supertest | ^12.0.3 / ^6.3.0 / ^7.3.2 |
| cross-env / Nodemon | ^7.0.3 / ^3.1.9 |
| Docker / Compose | Contenedores y persistencia |

Las versiones con `^` son rangos de `package.json`; `package-lock.json` fija las dependencias instaladas mediante `npm ci`.

## Arquitectura

```mermaid
flowchart LR
    A[Cliente HTTP] --> B[Router]
    B --> C[Controller]
    C --> D[Service]
    D --> E[Repository]
    E --> F[Model / Mongoose]
    F --> G[(MongoDB)]
    C --> H[Middleware de errores]
    D --> I[Almacenamiento de archivos]
    H --> J[Winston]
```

- **Router:** define endpoints y middlewares.
- **Controller:** recibe solicitudes, delega al servicio y responde; deriva errores mediante `next(error)`.
- **Service:** concentra validaciones, reglas de negocio y coordinación entre entidades.
- **Repository:** encapsula las consultas y actualizaciones de MongoDB.
- **Model:** define esquemas, referencias, restricciones e índices.
- **Middlewares:** gestionan errores, registros HTTP y cargas de archivos.

`src/app.js` configura Express; `src/server.js` inicia el servidor y la conexión a MongoDB. Esta separación permite probar la aplicación con Supertest sin iniciar un servidor de producción.

### Estructura

```text
.
├── .dockerignore
├── .env.example
├── .env.test.example
├── .gitignore
├── Dockerfile
├── compose.yaml
├── package.json
├── package-lock.json
├── README.md
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/          # Entorno, logger, Multer y Swagger
│   ├── constants/       # Roles, estados, prioridades y límites
│   ├── controllers/     # Controladores HTTP
│   ├── docs/            # Ocho archivos YAML de OpenAPI
│   ├── errors/          # CustomError y diccionario
│   ├── middlewares/     # Errores, HTTP logger y uploads
│   ├── models/          # Usuarios, productos, pedidos, entregas y metadatos
│   ├── repositories/    # Acceso a datos
│   ├── routes/          # Rutas por recurso
│   ├── services/        # Lógica de negocio y archivos
│   └── utils/           # Mocks y paginación
└── tests/
    ├── helpers/testDb.js
    └── *.test.js        # 15 archivos de pruebas
```

## Instalación local

Requisitos: Node.js 22, npm, Git y MongoDB local en funcionamiento. Los comandos se presentan para Git Bash o una terminal compatible con Bash.

```bash
git clone https://github.com/gastoneze15/Backend-3.git
cd Backend-3
npm ci --include=dev
cp .env.example .env
```

Configurar `.env`:

```dotenv
PORT=8080
MONGODB_URI=mongodb://127.0.0.1:27017/shipnow_final
NODE_ENV=development
LOG_LEVEL=debug
SWAGGER_ENABLED=true
```

| Variable | Comportamiento |
|---|---|
| PORT | Obligatoria, entero entre 1 y 65535 |
| MONGODB_URI | Obligatoria, URI de MongoDB |
| NODE_ENV | development, test o production |
| LOG_LEVEL | Opcional; debug en desarrollo, info en test y producción por defecto |
| SWAGGER_ENABLED | Opcional; true por defecto salvo en producción |

La configuración se valida al inicio en `src/config/env.config.js`. No versionar `.env` ni `.env.test`.

```bash
npm start
# Alternativa con recarga automática:
npm run dev
```

API: http://localhost:8080 · [Swagger UI](http://localhost:8080/api/docs/)

## Docker Compose

Requisitos: Docker Desktop o Docker Engine con Compose. Detener previamente cualquier servidor local que ocupe el puerto 8080. No es necesario instalar Node.js ni MongoDB en el host para esta modalidad.

```bash
docker compose up -d --build
docker compose ps
curl -i http://localhost:8080/api/health
```

Esperar a que ambos servicios aparezcan como `healthy`. La API escucha en `127.0.0.1:8080`; MongoDB no publica su puerto al host. Compose configura `NODE_ENV=production`, `LOG_LEVEL=info`, `SWAGGER_ENABLED=true` para la demostración local y la URI `mongodb://mongo:27017/shipnow_final`.

El Dockerfile utiliza Node.js 22 sobre Debian slim, construcción multi-stage, `npm ci --omit=dev`, usuario no privilegiado `node`, health check y arranque directo mediante `node src/server.js`. Compose espera el health check de MongoDB antes de iniciar la API.

| Volumen lógico | Ruta | Finalidad |
|---|---|---|
| mongo-data | /data/db | Datos de MongoDB |
| api-uploads | /app/uploads | Archivos persistentes |
| api-logs | /app/logs | Logs |

Los servicios comparten una red bridge dedicada. Los volúmenes conservan datos al recrear contenedores.

```bash
docker compose logs --tail=50 api
docker compose up -d --build api
# Detener y retirar contenedores sin borrar volúmenes:
docker compose down
```

No utilizar `docker compose down -v` si se desea conservar la información. La instancia MongoDB de demostración no tiene autenticación. El estado `unhealthy` por sí solo no reinicia un contenedor.

## Endpoints

Base: `/api`. Los identificadores `:id` son ObjectId de MongoDB. Los códigos indicados son los de éxito.

| Método | Ruta | Función | HTTP |
|---|---|---|---:|
| GET | /api/health | Disponibilidad | 200 |
| GET | /api/users | Listar usuarios | 200 |
| POST | /api/users | Crear usuario | 201 |
| GET | /api/users/:id | Consultar usuario | 200 |
| PUT | /api/users/:id | Actualizar usuario | 200 |
| DELETE | /api/users/:id | Eliminar usuario | 200 |
| POST | /api/users/:id/documents | Cargar documento | 201 |
| GET | /api/products | Listar productos | 200 |
| POST | /api/products | Crear producto | 201 |
| GET | /api/products/:id | Consultar producto | 200 |
| PUT | /api/products/:id | Actualizar producto | 200 |
| DELETE | /api/products/:id | Eliminar producto | 200 |
| GET | /api/products/:id/shipping-cost | Calcular envío | 200 |
| GET | /api/orders | Listar pedidos | 200 |
| POST | /api/orders | Crear pedido | 201 |
| GET | /api/orders/:id | Consultar pedido | 200 |
| PATCH | /api/orders/:id/status | Cambiar estado sin entrega asociada | 200 |
| GET | /api/deliveries | Listar entregas | 200 |
| POST | /api/deliveries | Crear entrega | 201 |
| GET | /api/deliveries/:id | Consultar entrega | 200 |
| PUT | /api/deliveries/:id | Actualizar prioridad | 200 |
| PATCH | /api/deliveries/:id/driver | Asignar conductor | 200 |
| PATCH | /api/deliveries/:id/status | Avanzar estado | 200 |
| DELETE | /api/deliveries/:id | Eliminar entrega pendiente elegible | 200 |
| GET | /api/deliveries/tracking/:code | Consultar seguimiento | 200 |
| POST | /api/deliveries/:id/proof | Cargar comprobante | 201 |
| GET | /api/mocks/users | Generar clientes en memoria | 200 |
| GET | /api/mocks/drivers | Generar conductores en memoria | 200 |
| POST | /api/mocks/generate | Persistir datos relacionados | 201 |
| GET | /api/logger/test | Probar niveles de logging | 200 |

### Usuarios

Roles: `admin`, `customer`, `driver`, `store`. Las operaciones de creación y actualización no permiten asignar `admin`. Las contraseñas nuevas se procesan con bcrypt (10 rondas), con límite de 72 bytes UTF-8; no se devuelven en las respuestas. Los registros históricos anteriores al hashing no se migran automáticamente.

Ejemplo ilustrativo de `POST /api/users`:

```json
{
  "firstName": "Cliente",
  "lastName": "Demo",
  "email": "cliente.demo@example.com",
  "password": "Demo-local-123",
  "role": "customer"
}
```

Usar otro correo y rol `driver` para crear un conductor. Los correos deben ser únicos. El array de documentos se administra mediante el endpoint multipart correspondiente.

### Productos

Ejemplo de `POST /api/products`:

```json
{
  "title": "Producto demo",
  "code": "DEMO-001",
  "price": 15000,
  "stock": 10,
  "category": "general"
}
```

Título, código y precio son obligatorios. El código es único; el precio debe ser finito y no negativo, y el stock un entero seguro no negativo. Estados: `available`, `out_of_stock`. El estado se ajusta según el stock en creación y al modificar existencias. El listado predeterminado muestra productos disponibles con stock; `all=true` incluye todos. El cálculo de envío de productos devuelve 10 fuera de producción y `50 + precio × 0.01` en producción (200 para el ejemplo). Es una regla de demostración, no una cotización logística real.

## Flujo logístico

```mermaid
erDiagram
    USER ||--o{ ORDER : cliente
    ORDER ||--o| DELIVERY : entrega
    USER o|--o{ DELIVERY : conductor
    ORDER ||--|{ ORDER_ITEM : contiene
```

Los ítems del pedido contienen nombre, cantidad y precio; no implican una reserva automática de stock del catálogo.

1. Crear un usuario `customer` y otro `driver`.
2. Crear un pedido con el ID real del cliente.
3. Crear una entrega asociada al pedido en estado `created`.
4. Asignar un conductor mediante el endpoint de asignación.
5. Avanzar la entrega a `in_transit` y después a `delivered`.
6. Consultar tracking y asociar el comprobante mediante multipart.

Los ejemplos siguientes son cuerpos JSON para Swagger o Postman. Sustituir los marcadores de ID por los valores reales obtenidos en los pasos anteriores.

**POST /api/orders**

```json
{
  "customer": "ID_CLIENTE",
  "items": [{ "name": "Producto demo", "quantity": 2, "price": 1500 }],
  "deliveryAddress": "Dirección de demostración"
}
```

El cliente debe existir y tener rol `customer`. Los ítems no pueden estar vacíos; las cantidades son enteros positivos seguros y los precios finitos no negativos. El total se calcula automáticamente (3000 en el ejemplo).

**POST /api/deliveries**

```json
{ "order": "ID_PEDIDO", "priority": "normal" }
```

Prioridades: `low`, `normal`, `high`. Se impide asociar más de una entrega al mismo pedido.

**PATCH /api/deliveries/:id/driver**

```json
{ "driver": "ID_CONDUCTOR" }
```

**PATCH /api/deliveries/:id/status**

```json
{ "status": "in_transit" }
```

Luego enviar `{ "status": "delivered" }`.

| Estado de entrega | Estado sincronizado del pedido | Acción siguiente |
|---|---|---|
| pending | created | Asignar conductor |
| assigned | assigned | Iniciar traslado |
| in_transit | in_transit | Confirmar entrega |
| delivered | delivered | Estado final |

No se permiten retrocesos. La asignación se realiza por su endpoint específico. La actualización directa del estado del pedido se bloquea si existe una entrega asociada. Los estados generales del pedido son `created`, `assigned`, `picked_up`, `in_transit`, `delivered`, `cancelled`.

Las entregas pendientes sin conductor ni comprobante pueden eliminarse si mantienen una relación coherente con el pedido. La coordinación utiliza actualizaciones condicionales y compensaciones ante fallos; no equivale a una transacción entre colecciones.

### Tracking

Cada entrega nueva obtiene un código único `SN-` seguido de un UUID y un historial de estados con fecha y descripción. La consulta por código devuelve estado, historial y fechas relevantes sin incluir los datos personales del cliente o conductor ni el pedido completo.

## Paginación y filtros

Los cuatro listados principales admiten `page` (1 por defecto) y `limit` (10 por defecto, máximo 100). Los valores deben ser enteros positivos seguros. Se utiliza orden estable por `_id`, consultas de lectura `lean()`, `skip`, `limit` y recuento según el filtro.

| Recurso | Filtro |
|---|---|
| Usuarios | role |
| Productos | all=true o all=false |
| Pedidos | status |
| Entregas | status |

```bash
curl 'http://localhost:8080/api/users?page=1&limit=2&role=customer'
curl 'http://localhost:8080/api/products?page=1&limit=5&all=true'
curl 'http://localhost:8080/api/orders?page=1&limit=5&status=created'
curl 'http://localhost:8080/api/deliveries?page=1&limit=5&status=pending'
```

Ejemplo ilustrativo sin coincidencias:

```json
{
  "status": "success",
  "payload": [],
  "pagination": {
    "total": 0,
    "page": 1,
    "limit": 10,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

## Mocks

Disponible únicamente en desarrollo y testing. Los GET generan datos en memoria sin exponer contraseñas. El POST persiste clientes, conductores, pedidos y entregas relacionados, con contraseñas hasheadas y estados logísticos coherentes. Por defecto genera 5 clientes, 3 conductores, 5 pedidos y 5 entregas.

```bash
curl 'http://localhost:8080/api/mocks/users?quantity=2'
curl 'http://localhost:8080/api/mocks/drivers?quantity=2'
curl -X POST http://localhost:8080/api/mocks/generate \
  -H 'Content-Type: application/json' \
  -d '{"customers":2,"drivers":1}'
```

El POST del ejemplo crea dos clientes, un conductor, dos pedidos y dos entregas. Las cantidades admitidas son enteros de 1 a 100. Cada ejecución crea registros nuevos. Ante fallos se intenta limpiar los registros creados; no existe garantía de rollback atómico.

## Manejo de errores

`src/errors/CustomError.js`, `src/errors/errorDictionary.js` y `src/middlewares/errorHandler.js` centralizan los errores del dominio y de infraestructura. Formato ilustrativo:

```json
{
  "status": "error",
  "code": "USER_NOT_FOUND",
  "message": "Usuario no encontrado"
}
```

El campo `details` es opcional. No se devuelve el stack interno. Se manejan errores de validación, identificadores inválidos, duplicados, JSON malformado y límites de solicitudes.

| Código | HTTP |
|---|---:|
| `INVALID_USER_DATA` | 400 |
| `ADMIN_CREATION_FORBIDDEN` | 400 |
| `INVALID_PRODUCT_DATA` | 400 |
| `INVALID_PRODUCT_PRICE` | 400 |
| `INVALID_ORDER_STATUS` | 400 |
| `INVALID_MOCK_QUANTITY` | 400 |
| `FILE_REQUIRED` | 400 |
| `INVALID_FILE_FIELD` | 400 |
| `INVALID_DOCUMENT_TYPE` | 400 |
| `INVALID_MULTIPART_DATA` | 400 |
| `INVALID_ID` | 400 |
| `INVALID_DATA` | 400 |
| `INVALID_DELIVERY_DATA` | 400 |
| `INVALID_DELIVERY_STATUS` | 400 |
| `INVALID_DRIVER` | 400 |
| `DRIVER_REQUIRED` | 400 |
| `MOCKS_NOT_ALLOWED` | 403 |
| `LOGGER_NOT_ALLOWED` | 403 |
| `USER_NOT_FOUND` | 404 |
| `PRODUCT_NOT_FOUND` | 404 |
| `ORDER_NOT_FOUND` | 404 |
| `DELIVERY_NOT_FOUND` | 404 |
| `ROUTE_NOT_FOUND` | 404 |
| `TRACKING_NOT_FOUND` | 404 |
| `USER_ALREADY_EXISTS` | 409 |
| `PRODUCT_ALREADY_EXISTS` | 409 |
| `PROOF_ALREADY_EXISTS` | 409 |
| `DUPLICATE_RECORD` | 409 |
| `INVALID_DELIVERY_TRANSITION` | 409 |
| `DELIVERY_ALREADY_EXISTS` | 409 |
| `DELIVERY_DELETE_FORBIDDEN` | 409 |
| `ORDER_NOT_AVAILABLE` | 409 |
| `DELIVERY_STATE_CONFLICT` | 409 |
| `FILE_TOO_LARGE` | 413 |
| `PAYLOAD_TOO_LARGE` | 413 |
| `INVALID_FILE_TYPE` | 415 |
| `FILE_UPLOAD_ERROR` | 500 |
| `DATABASE_ERROR` | 500 |
| `INTERNAL_ERROR` | 500 |
| `UPLOAD_BUSY` | 503 |

## Logging

Winston se configura en `src/config/logger.config.js`. Los niveles personalizados, de mayor a menor severidad, son `fatal`, `error`, `warning`, `info`, `http`, `debug`.

| Destino | Comportamiento |
|---|---|
| error.log | Solo fatal y error |
| combined.log | Niveles según LOG_LEVEL |
| Consola | Solo en desarrollo |

Los transportes de archivo rotan por tamaño (10 MiB, máximo 5 archivos por transporte), no por fecha. Se utiliza `logs/` o `logs-test/` según el entorno. Los registros HTTP incluyen método, ruta y duración, evitando cuerpos, parámetros de consulta y credenciales. Los errores inesperados se registran sin exponer el stack al cliente.

```bash
# Solo desarrollo o testing:
curl http://localhost:8080/api/logger/test
# Inspección local:
ls -la logs
# Inspección en Docker:
docker compose exec -T api ls -la logs
```

El endpoint de diagnóstico genera intencionalmente mensajes de los seis niveles; en producción devuelve 403.

## Carga de archivos

Multer recibe un archivo por solicitud mediante `multipart/form-data`. Se admiten PDF, JPEG y PNG, con comprobación de extensión, MIME declarado y firma binaria inicial. Tamaño máximo: 5 MiB (5.242.880 bytes). Los nombres se generan con UUID y se utiliza escritura exclusiva para evitar sobrescrituras.

| Endpoint | Campos | Destino relativo |
|---|---|---|
| POST /api/users/:id/documents | file, documentType=user_document | documents/ |
| POST /api/users/:id/documents | file, documentType=driver_license | licenses/ |
| POST /api/deliveries/:id/proof | file | delivery-proofs/ |

```bash
curl -X POST http://localhost:8080/api/users/ID_USUARIO/documents \
  -F 'file=@documento.png' -F 'documentType=user_document'
curl -X POST http://localhost:8080/api/deliveries/ID_ENTREGA/proof \
  -F 'file=@comprobante.pdf'
```

Sustituir los IDs y archivos por valores existentes. En Postman usar Body → form-data, con `file` de tipo File; no establecer manualmente el boundary.

MongoDB conserva metadatos (`originalName`, `fileName`, `path`, `mimeType`, `size`, `documentType`, `uploadedAt`), no los bytes. Los archivos se guardan en `uploads/` o `uploads-test/`. El comprobante es único por entrega; ante un fallo de asociación se intenta eliminar el archivo recién escrito.

El límite compartido de 10 cargas concurrentes por proceso protege el almacenamiento temporal en memoria. Una solicitud adicional recibe HTTP 503 `UPLOAD_BUSY`. Los slots se liberan al finalizar o ante los escenarios de error y aborto contemplados. El límite nominal de datos de archivo es 50 MiB, no una garantía de consumo máximo de RAM.

## Swagger

[http://localhost:8080/api/docs/](http://localhost:8080/api/docs/)

La configuración reside en `src/config/swagger.config.js`, con OpenAPI 3.0.3, servidor relativo `/` y `failOnErrors`. La documentación se organiza en `src/docs/`: `health.yaml`, `users.yaml`, `products.yaml`, `orders.yaml`, `deliveries.yaml`, `mocks.yaml`, `logger.yaml` y `schemas.yaml`.

Las siete categorías abarcan 20 rutas y 30 operaciones. Los 23 esquemas reutilizables son:

| Grupo | Esquemas |
|---|---|
| Usuarios | User, CreateUser, UpdateUser |
| Productos | Product, CreateProduct, UpdateProduct, ShippingCost |
| Pedidos | Order, OrderItem |
| Entregas | Delivery, CreateDelivery, UpdateDelivery, AssignDriver, UpdateDeliveryStatus |
| Seguimiento | TrackingEvent, TrackingResponse |
| Archivos | FileMetadata, UploadUserDocument, UploadDeliveryProof |
| Comunes | SuccessResponse, ErrorResponse, Pagination, HealthResponse |

Swagger UI permite ejecutar solicitudes con **Try it out**. Los 30 tests específicos verifican la estructura de la especificación, referencias locales, operaciones, esquemas y respuestas documentadas. Se comprobó HTTP 200 de Swagger UI y los recuentos de la especificación dentro del contenedor. Esto no sustituye una validación exhaustiva de todos los contratos HTTP.

## Testing

Requiere MongoDB local y dependencias de desarrollo. No ejecutar sobre una base con información importante.

```bash
cp .env.test.example .env.test
```

```dotenv
NODE_ENV=test
PORT=8081
MONGODB_URI=mongodb://127.0.0.1:27017/shipnow_test
LOG_LEVEL=info
SWAGGER_ENABLED=true
```

```bash
npm test
```

El script usa cross-env y Mocha con timeout de 10 segundos por prueba. El helper `tests/helpers/testDb.js` comprueba el entorno, el nombre de la base y la conexión local antes de limpiar colecciones. La base `shipnow_test` y los archivos `uploads-test/` son descartables.

| Archivo | Cobertura principal |
|---|---|
| users.test.js | CRUD y validaciones |
| users.password.test.js | Hashing y protección de contraseñas |
| products.test.js | CRUD, stock, precio y envío |
| orders.test.js | Pedidos y estados |
| deliveries.test.js | Consultas y errores |
| deliveries.crud.test.js | Ciclo logístico, conflictos y compensación |
| mocks.test.js | Generación y relaciones |
| errors.test.js | Formato uniforme y errores HTTP |
| logger.test.js | Diagnóstico de logging |
| httpLogger.test.js | Registro HTTP y protección de datos |
| pagination.test.js | Filtros y límites |
| uploads.test.js | Archivos, validaciones y limpieza |
| uploadConcurrency.test.js | Concurrencia y liberación de slots |
| health.test.js | Disponibilidad y estados de conexión |
| swagger.test.js | Documentación OpenAPI |

Resultado confirmado el 17/12/2026: **301 passing**, incluidos 30 tests de Swagger. El total incluye casos generados dinámicamente; contar apariciones de `it()` no reproduce necesariamente el total de Mocha.

### Auditoría de dependencias

```bash
npm audit
npm audit --omit=dev
```

Durante el proyecto se corrigieron vulnerabilidades conocidas mediante actualizaciones y overrides (`glob` 14.0.6 y `minimatch` 11.0.10), sin utilizar `npm audit fix --force`. La última auditoría confirmada durante la implementación registró cero vulnerabilidades conocidas. Repetirla antes de entregar; no constituye una auditoría integral de seguridad de la aplicación ni de las imágenes Docker.

## Health Check

```bash
curl -i http://localhost:8080/api/health
```

Ejemplo de respuesta HTTP 200:

```json
{
  "status": "ok",
  "environment": "production",
  "uptime": 71,
  "timestamp": "2026-12-17T18:16:28.728Z",
  "database": "connected"
}
```

El endpoint utiliza `mongoose.connection.readyState`. Si la conexión no está disponible responde HTTP 503 con `status: unavailable` y el estado correspondiente de la base. Los estados posibles son `connected`, `disconnected`, `connecting`, `disconnecting` y `unknown`. Incluye `Cache-Control: no-store`. El uptime se expresa en segundos. No ejecuta un ping activo por solicitud ni expone credenciales.

Se verificó en Docker la secuencia 200 → 503 → 200 al detener y recuperar MongoDB, sin reiniciar la API. También se verificó persistencia de documentos, metadatos y logs tras recrear contenedores.

## Seguridad y limitaciones

| Recurso | development / test | production |
|---|---|---|
| Rutas de negocio y health | Habilitados | Habilitados |
| Mocks | Habilitados | 403 MOCKS_NOT_ALLOWED |
| Logger de diagnóstico | Habilitado | 403 LOGGER_NOT_ALLOWED |
| Swagger UI | Activo por defecto | Desactivado por defecto; habilitado explícitamente en Compose |

Controles implementados: hashing de contraseñas nuevas, validación de IDs y datos, exclusión de contraseñas en respuestas, límites de paginación, JSON y formularios URL-encoded de hasta 100 KiB, límites multipart y concurrencia, errores uniformes, logs acotados y ejecución Docker como usuario no privilegiado.

Antes de una exposición pública se requieren autenticación, autorización por recurso, TLS, CORS restrictivo, rate limiting, autenticación de MongoDB, gestión de secretos, copias de seguridad y políticas de conservación de archivos.

Limitaciones conocidas:

- Las compensaciones entre colecciones o entre MongoDB y el sistema de archivos no son transacciones atómicas; pueden fallar ante errores ambiguos o caídas.
- Las actualizaciones condicionales reducen conflictos, pero no eliminan todas las carreras entre operaciones. El borrado o cambio de rol de usuarios puede dejar referencias inconsistentes.
- No hay migración automática de contraseñas históricas ni de registros logísticos antiguos.
- La firma inicial de archivos no equivale a validación completa ni análisis antivirus; la protección de rutas de eliminación no cubre todos los escenarios con enlaces simbólicos.
- No existe limpieza automática de archivos huérfanos al eliminar entidades ni cuotas globales de disco.
- La paginación por desplazamiento puede resultar costosa en páginas profundas; no hay paginación por cursor.
- No se ha realizado una prueba exhaustiva de carga ni una auditoría integral de seguridad.

No versionar `.env`, `.env.test`, `node_modules/`, `logs/`, `logs-test/`, `uploads/`, `uploads-test/`, `coverage/` ni archivos temporales. Los archivos `.env.example` y `.env.test.example` sí forman parte del repositorio.

## Evolución académica

| Módulo | Aporte |
|---|---|
| 1 | Arquitectura por capas, usuarios y productos |
| 2 | Mocks relacionados y persistencia |
| 3 | CustomError y middleware global |
| 4 | Logging con Winston |
| 5 | Swagger y OpenAPI |
| 6 | Testing automatizado |
| 7 | Multer y metadatos de archivos |
| 8 | Paginación, entornos y Docker |
| Proyecto final | Hashing, productos, ciclo logístico, tracking, logs, concurrencia, disponibilidad, Compose y documentación integral |

La suite evolucionó de 116 pruebas al finalizar el módulo 8 a 301 pruebas aprobadas en la versión final validada hasta el 17/12/2026. La auditoría final confirmó 30 operaciones documentadas, 301 pruebas aprobadas en dos ejecuciones consecutivas, cero vulnerabilidades detectadas por npm audit y el funcionamiento de la API y MongoDB mediante Docker Compose.

## Autor

**Gastón Brecciaroli**
Programación Backend III - Coderhouse
[Repositorio ShipNow API](https://github.com/gastoneze15/Backend-3)
