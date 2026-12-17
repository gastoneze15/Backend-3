
import { expect } from 'chai';
import request from 'supertest';

import app from '../src/app.js';
import swaggerSpec from '../src/config/swagger.config.js';

// Resolver referencias a esquemas centralizados de OpenAPI
function resolveSchema(schema) {

    expect(schema).to.be.an('object');

    if (!schema.$ref) {
        return schema;
    }

    const reference = schema.$ref;

    expect(reference)
        .to.be.a('string')
        .and.to.match(/^#\/components\/schemas\//);

    const schemaName = reference.split('/').pop();

    expect(
        swaggerSpec.components.schemas,
        `No existe el esquema referenciado: ${schemaName}`
    ).to.have.property(schemaName);

    return swaggerSpec.components.schemas[schemaName];
}

describe('ShipNow API - Swagger', function () {

    describe('GET /api/docs', function () {

        it('Debe permitir acceder a Swagger UI', async function () {

            const response = await request(app)
                .get('/api/docs/')
                .redirects(0);

            expect(response.status).to.equal(200);

            expect(response.headers['content-type'])
                .to.include('text/html');

            expect(response.text).to.include('Swagger UI');

        });

    });

    describe('Configuración OpenAPI', function () {

        it('Debe tener una especificación OpenAPI válida', function () {

            expect(swaggerSpec).to.be.an('object');
            expect(swaggerSpec.openapi).to.match(/^3\./);
            expect(swaggerSpec.info).to.be.an('object');
            expect(swaggerSpec.info.title).to.be.a('string');
            expect(swaggerSpec.info.version).to.be.a('string');
            expect(swaggerSpec.paths).to.be.an('object');

        });

        it('Debe documentar los endpoints principales', function () {

            const requiredPaths = [
                '/api/users',
                '/api/orders',
                '/api/orders/{id}',
                '/api/deliveries',
                '/api/deliveries/{id}',
                '/api/mocks/users',
                '/api/mocks/drivers',
                '/api/mocks/generate',
                '/api/logger/test',
                '/api/users/{id}/documents',
                '/api/deliveries/{id}/proof'
            ];

            for (const path of requiredPaths) {

                expect(
                    swaggerSpec.paths,
                    `Falta documentar: ${path}`
                ).to.have.property(path);

            }

        });

        it('Debe documentar POST /api/orders', function () {

            const endpoint = swaggerSpec.paths['/api/orders'];

            expect(endpoint).to.have.property('post');

            expect(endpoint.post.requestBody.required)
                .to.equal(true);

            expect(endpoint.post.responses)
                .to.have.property('201');

            expect(endpoint.post.responses)
                .to.have.property('400');

        });

        it('Debe documentar PATCH /api/orders/{id}/status', function () {

            const endpoint =
                swaggerSpec.paths['/api/orders/{id}/status'];

            expect(endpoint).to.be.an('object');
            expect(endpoint).to.have.property('patch');

            const patch = endpoint.patch;

            expect(patch.parameters).to.be.an('array');

            expect(patch.requestBody.required)
                .to.equal(true);

            expect(patch.responses).to.have.property('200');
            expect(patch.responses).to.have.property('400');
            expect(patch.responses).to.have.property('404');

        });

        it('Debe documentar los estados permitidos', function () {

            const patch =
                swaggerSpec.paths['/api/orders/{id}/status'].patch;

            const schema = resolveSchema(
                patch.requestBody.content['application/json'].schema
            );

            const statusSchema = schema.properties.status;

            expect(statusSchema.enum).to.have.members([
                'created',
                'assigned',
                'picked_up',
                'in_transit',
                'delivered',
                'cancelled'
            ]);

        });

    });

    describe('Documentación de Multer', function () {

        it('Debe documentar POST /api/users/{id}/documents', function () {

            const endpoint =
                swaggerSpec.paths['/api/users/{id}/documents'];

            expect(endpoint).to.be.an('object');
            expect(endpoint).to.have.property('post');

            const post = endpoint.post;

            expect(post.requestBody.required)
                .to.equal(true);

            expect(post.requestBody.content)
                .to.have.property('multipart/form-data');

            const schema = resolveSchema(
                post.requestBody.content['multipart/form-data'].schema
            );

            expect(schema.type).to.equal('object');

            expect(schema.required)
                .to.include.members([
                    'file',
                    'documentType'
                ]);

            expect(schema.properties.file.type)
                .to.equal('string');

            expect(schema.properties.file.format)
                .to.equal('binary');

        });

        it('Debe documentar los tipos de documentos permitidos', function () {

            const post =
                swaggerSpec.paths['/api/users/{id}/documents'].post;

            const schema = resolveSchema(
                post.requestBody.content['multipart/form-data'].schema
            );

            const documentTypeSchema =
                schema.properties.documentType;

            expect(documentTypeSchema.type)
                .to.equal('string');

            expect(documentTypeSchema.enum)
                .to.have.members([
                    'user_document',
                    'driver_license'
                ]);

        });

        it('Debe documentar las respuestas de carga de documentos', function () {

            const post =
                swaggerSpec.paths['/api/users/{id}/documents'].post;

            const expectedResponses = [
                '201',
                '400',
                '404',
                '413',
                '415',
                '500'
            ];

            for (const status of expectedResponses) {

                expect(
                    post.responses,
                    `Falta documentar la respuesta ${status}`
                ).to.have.property(status);

            }

        });

        it('Debe documentar POST /api/deliveries/{id}/proof', function () {

            const endpoint =
                swaggerSpec.paths['/api/deliveries/{id}/proof'];

            expect(endpoint).to.be.an('object');
            expect(endpoint).to.have.property('post');

            const post = endpoint.post;

            expect(post.requestBody.required)
                .to.equal(true);

            expect(post.requestBody.content)
                .to.have.property('multipart/form-data');

            const schema = resolveSchema(
                post.requestBody.content['multipart/form-data'].schema
            );

            expect(schema.type).to.equal('object');

            expect(schema.required)
                .to.include('file');

            expect(schema.properties.file.type)
                .to.equal('string');

            expect(schema.properties.file.format)
                .to.equal('binary');

        });

        it('Debe documentar las respuestas de carga de comprobantes', function () {

            const post =
                swaggerSpec.paths['/api/deliveries/{id}/proof'].post;

            const expectedResponses = [
                '201',
                '400',
                '404',
                '409',
                '413',
                '415',
                '500'
            ];

            for (const status of expectedResponses) {

                expect(
                    post.responses,
                    `Falta documentar la respuesta ${status}`
                ).to.have.property(status);

            }

        });

        it('Debe documentar el esquema de metadatos de archivos', function () {

            expect(swaggerSpec.components)
                .to.be.an('object');

            expect(swaggerSpec.components.schemas)
                .to.have.property('FileMetadata');

            const schema =
                swaggerSpec.components.schemas.FileMetadata;

            expect(schema.type).to.equal('object');

            const expectedProperties = [
                'originalName',
                'fileName',
                'path',
                'mimeType',
                'size',
                'documentType',
                'uploadedAt'
            ];

            for (const property of expectedProperties) {

                expect(
                    schema.properties,
                    `Falta documentar el metadato ${property}`
                ).to.have.property(property);

            }

            expect(schema.required)
                .to.include.members(expectedProperties);

            expect(schema.properties.originalName.type)
                .to.equal('string');

            expect(schema.properties.fileName.type)
                .to.equal('string');

            expect(schema.properties.path.type)
                .to.equal('string');

            expect(schema.properties.mimeType.type)
                .to.equal('string');

            expect(schema.properties.mimeType.enum)
                .to.have.members([
                    'application/pdf',
                    'image/jpeg',
                    'image/png'
                ]);

            expect(schema.properties.size.type)
                .to.equal('integer');

            expect(schema.properties.size.minimum)
                .to.equal(1);

            expect(schema.properties.size.maximum)
                .to.equal(5242880);

            expect(schema.properties.documentType.type)
                .to.equal('string');

            expect(schema.properties.documentType.enum)
                .to.have.members([
                    'user_document',
                    'driver_license',
                    'delivery_proof'
                ]);

            expect(schema.properties.uploadedAt.type)
                .to.equal('string');

            expect(schema.properties.uploadedAt.format)
                .to.equal('date-time');

        });

    });

// ======================================================
// CONTRATOS OPENAPI - PROYECTO FINAL
// ======================================================

describe('ShipNow API - Contratos OpenAPI finales', function () {

    const paths = swaggerSpec.paths;
    const schemas = swaggerSpec.components.schemas;

    const methods = [
        'get',
        'post',
        'put',
        'patch',
        'delete'
    ];

    const expectedRoutes = {
        '/api/health': ['get'],

        '/api/users': ['get', 'post'],
        '/api/users/{id}': ['get', 'put', 'delete'],
        '/api/users/{id}/documents': ['post'],

        '/api/products': ['get', 'post'],
        '/api/products/{id}': ['get', 'put', 'delete'],
        '/api/products/{id}/shipping-cost': ['get'],

        '/api/orders': ['get', 'post'],
        '/api/orders/{id}': ['get'],
        '/api/orders/{id}/status': ['patch'],

        '/api/deliveries': ['get', 'post'],
        '/api/deliveries/{id}': ['get', 'put', 'delete'],
        '/api/deliveries/{id}/driver': ['patch'],
        '/api/deliveries/{id}/status': ['patch'],
        '/api/deliveries/{id}/proof': ['post'],
        '/api/deliveries/tracking/{code}': ['get'],

        '/api/mocks/users': ['get'],
        '/api/mocks/drivers': ['get'],
        '/api/mocks/generate': ['post'],

        '/api/logger/test': ['get']
    };

    function getOperation(path, method) {
        expect(paths, `Ruta faltante: ${path}`)
            .to.have.property(path);

        expect(paths[path], `Metodo faltante: ${method} ${path}`)
            .to.have.property(method);

        return paths[path][method];
    }

    function assertResponses(path, method, statuses) {
        const operation = getOperation(path, method);

        for (const status of statuses) {
            expect(
                operation.responses,
                `Falta HTTP ${status} en ${method} ${path}`
            ).to.have.property(String(status));
        }
    }

    function assertErrorResponse(path, method, status) {
        const operation = getOperation(path, method);

        const response =
            operation.responses[String(status)];

        expect(
            response,
            `Falta HTTP ${status} en ${method} ${path}`
        ).to.be.an('object');

        const schema =
            response.content['application/json'].schema;

        expect(schema.$ref)
            .to.equal('#/components/schemas/ErrorResponse');
    }

    describe('Cobertura completa de la API', function () {

        // Test 13
        it('Debe documentar las 20 rutas de negocio y diagnostico', function () {
            expect(Object.keys(paths))
                .to.have.members(Object.keys(expectedRoutes));

            expect(Object.keys(paths))
                .to.have.lengthOf(20);
        });

        // Test 14
        it('Debe documentar exactamente las 30 operaciones', function () {
            let total = 0;

            for (const [path, expectedMethods] of Object.entries(expectedRoutes)) {
                const actualMethods = Object.keys(paths[path])
                    .filter(method => methods.includes(method));

                expect(actualMethods, path)
                    .to.have.members(expectedMethods);

                total += actualMethods.length;
            }

            expect(total).to.equal(30);
        });

        // Test 15
        it('Todas las operaciones deben tener respuestas documentadas', function () {
            for (const [path, expectedMethods] of Object.entries(expectedRoutes)) {
                for (const method of expectedMethods) {
                    const operation = getOperation(path, method);

                    expect(operation.summary)
                        .to.be.a('string')
                        .and.not.be.empty;

                    expect(operation.responses)
                        .to.be.an('object');

                    const statuses = Object.keys(operation.responses);

                    expect(
                        statuses.some(status => /^2\d\d$/.test(status)),
                        `Falta respuesta exitosa: ${method} ${path}`
                    ).to.equal(true);
                }
            }
        });
    });

    describe('Esquemas y referencias centralizadas', function () {

        // Test 16
        it('Debe contener los 23 esquemas centralizados', function () {
            expect(Object.keys(schemas))
                .to.have.members([
                    'FileMetadata',
                    'User',
                    'CreateUser',
                    'UpdateUser',
                    'UploadUserDocument',
                    'UploadDeliveryProof',
                    'SuccessResponse',
                    'ErrorResponse',
                    'OrderItem',
                    'Order',
                    'Delivery',
                    'Pagination',
                    'HealthResponse',
                    'Product',
                    'CreateProduct',
                    'UpdateProduct',
                    'ShippingCost',
                    'TrackingEvent',
                    'TrackingResponse',
                    'CreateDelivery',
                    'UpdateDelivery',
                    'AssignDriver',
                    'UpdateDeliveryStatus'
                ]);
        });

        // Test 17
        it('Todas las referencias locales deben apuntar a componentes existentes', function () {
            let references = 0;

            function walk(value) {
                if (!value || typeof value !== 'object') {
                    return;
                }

                if (typeof value.$ref === 'string') {
                    const reference = value.$ref;

                    expect(reference)
                        .to.match(/^#\//);

                    const segments = reference
                        .slice(2)
                        .split('/')
                        .map(segment =>
                            segment
                                .replace(/~1/g, '/')
                                .replace(/~0/g, '~')
                        );

                    let target = swaggerSpec;

                    for (const segment of segments) {
                        expect(
                            target,
                            `Referencia invalida: ${reference}`
                        ).to.be.an('object');

                        expect(
                            target,
                            `Referencia inexistente: ${reference}`
                        ).to.have.property(segment);

                        target = target[segment];
                    }

                    references++;
                }

                for (const child of Object.values(value)) {
                    walk(child);
                }
            }

            walk(swaggerSpec);

            expect(references).to.be.greaterThan(0);
        });

        // Test 18
        it('Debe documentar los 40 codigos de error del proyecto', function () {
            const schema = schemas.ErrorResponse;

            expect(schema.required)
                .to.include.members([
                    'status',
                    'code',
                    'message'
                ]);

            expect(schema.properties.status.enum)
                .to.deep.equal(['error']);

            expect(schema.properties.code.enum)
                .to.have.members([
                    'USER_NOT_FOUND',
                    'USER_ALREADY_EXISTS',
                    'INVALID_USER_DATA',
                    'ADMIN_CREATION_FORBIDDEN',
                    'PRODUCT_NOT_FOUND',
                    'PRODUCT_ALREADY_EXISTS',
                    'INVALID_PRODUCT_DATA',
                    'INVALID_PRODUCT_PRICE',
                    'ORDER_NOT_FOUND',
                    'DELIVERY_NOT_FOUND',
                    'INVALID_ORDER_STATUS',
                    'INVALID_MOCK_QUANTITY',
                    'MOCKS_NOT_ALLOWED',
                    'LOGGER_NOT_ALLOWED',
                    'FILE_REQUIRED',
                    'INVALID_FILE_TYPE',
                    'FILE_TOO_LARGE',
                    'INVALID_FILE_FIELD',
                    'INVALID_DOCUMENT_TYPE',
                    'FILE_UPLOAD_ERROR',
                    'INVALID_MULTIPART_DATA',
                    'PROOF_ALREADY_EXISTS',
                    'INVALID_ID',
                    'INVALID_DATA',
                    'DUPLICATE_RECORD',
                    'DATABASE_ERROR',
                    'ROUTE_NOT_FOUND',
                    'INTERNAL_ERROR',
                    'PAYLOAD_TOO_LARGE',
                    'UPLOAD_BUSY',
                    'INVALID_DELIVERY_DATA',
                    'INVALID_DELIVERY_STATUS',
                    'INVALID_DELIVERY_TRANSITION',
                    'DELIVERY_ALREADY_EXISTS',
                    'INVALID_DRIVER',
                    'DRIVER_REQUIRED',
                    'TRACKING_NOT_FOUND',
                    'DELIVERY_DELETE_FORBIDDEN',
                    'ORDER_NOT_AVAILABLE',
                    'DELIVERY_STATE_CONFLICT'
                ]);
        });
    });

    describe('Contratos de respuestas HTTP', function () {

        // Test 19
        it('Debe documentar HTTP 400 en las operaciones con validaciones', function () {
            const operations = [
                ['/api/users', 'get'],
                ['/api/users', 'post'],
                ['/api/users/{id}', 'get'],
                ['/api/users/{id}', 'put'],
                ['/api/users/{id}', 'delete'],
                ['/api/products', 'get'],
                ['/api/products', 'post'],
                ['/api/products/{id}', 'get'],
                ['/api/products/{id}', 'put'],
                ['/api/products/{id}', 'delete'],
                ['/api/orders', 'get'],
                ['/api/orders', 'post'],
                ['/api/orders/{id}', 'get'],
                ['/api/orders/{id}/status', 'patch'],
                ['/api/deliveries', 'get'],
                ['/api/deliveries', 'post'],
                ['/api/deliveries/{id}', 'get'],
                ['/api/deliveries/{id}', 'put'],
                ['/api/deliveries/{id}', 'delete'],
                ['/api/deliveries/{id}/driver', 'patch'],
                ['/api/deliveries/{id}/status', 'patch']
            ];

            for (const [path, method] of operations) {
                assertErrorResponse(path, method, 400);
            }
        });

        // Test 20
        it('Debe documentar HTTP 404 en las operaciones sobre recursos existentes', function () {
            const operations = [
                ['/api/users/{id}', 'get'],
                ['/api/users/{id}', 'put'],
                ['/api/users/{id}', 'delete'],
                ['/api/products/{id}', 'get'],
                ['/api/products/{id}', 'put'],
                ['/api/products/{id}', 'delete'],
                ['/api/products/{id}/shipping-cost', 'get'],
                ['/api/orders/{id}', 'get'],
                ['/api/orders/{id}/status', 'patch'],
                ['/api/deliveries/{id}', 'get'],
                ['/api/deliveries/{id}', 'put'],
                ['/api/deliveries/{id}', 'delete'],
                ['/api/deliveries/{id}/driver', 'patch'],
                ['/api/deliveries/{id}/status', 'patch'],
                ['/api/deliveries/tracking/{code}', 'get']
            ];

            for (const [path, method] of operations) {
                assertErrorResponse(path, method, 404);
            }
        });

        // Test 21
        it('Debe documentar HTTP 403 en endpoints internos', function () {
            const operations = [
                ['/api/mocks/users', 'get'],
                ['/api/mocks/drivers', 'get'],
                ['/api/mocks/generate', 'post'],
                ['/api/logger/test', 'get']
            ];

            for (const [path, method] of operations) {
                assertErrorResponse(path, method, 403);
            }
        });

        // Test 22
        it('Debe documentar HTTP 409 para duplicados y conflictos logisticos', function () {
            const operations = [
                ['/api/users', 'post'],
                ['/api/users/{id}', 'put'],
                ['/api/products', 'post'],
                ['/api/products/{id}', 'put'],
                ['/api/orders/{id}/status', 'patch'],
                ['/api/deliveries', 'post'],
                ['/api/deliveries/{id}', 'put'],
                ['/api/deliveries/{id}', 'delete'],
                ['/api/deliveries/{id}/driver', 'patch'],
                ['/api/deliveries/{id}/status', 'patch'],
                ['/api/deliveries/{id}/proof', 'post']
            ];

            for (const [path, method] of operations) {
                assertErrorResponse(path, method, 409);
            }
        });

        // Test 23
        it('Debe documentar HTTP 413 en operaciones con cuerpo de solicitud', function () {
            const operations = [
                ['/api/users', 'post'],
                ['/api/users/{id}', 'put'],
                ['/api/products', 'post'],
                ['/api/products/{id}', 'put'],
                ['/api/orders', 'post'],
                ['/api/orders/{id}/status', 'patch'],
                ['/api/deliveries', 'post'],
                ['/api/deliveries/{id}', 'put'],
                ['/api/deliveries/{id}/driver', 'patch'],
                ['/api/deliveries/{id}/status', 'patch'],
                ['/api/mocks/generate', 'post']
            ];

            for (const [path, method] of operations) {
                assertErrorResponse(path, method, 413);
            }
        });
    });

    describe('Contratos de usuarios y productos', function () {

        // Test 24
        it('No debe exponer contrasenas en User ni permitir crear administradores', function () {
            expect(schemas.User.properties)
                .not.to.have.property('password');

            for (const name of ['CreateUser', 'UpdateUser']) {
                const schema = schemas[name];

                expect(schema.properties.password.writeOnly)
                    .to.equal(true);

                expect(schema.properties.role.enum)
                    .to.have.members([
                        'customer',
                        'driver',
                        'store'
                    ]);
            }
        });

        // Test 25
        it('Debe documentar las restricciones de productos y el costo de envio', function () {
            const create = schemas.CreateProduct;

            expect(create.required)
                .to.include.members([
                    'title',
                    'code',
                    'price'
                ]);

            expect(create.properties.price.minimum)
                .to.equal(0);

            expect(create.properties.stock.minimum)
                .to.equal(0);

            expect(create.properties.stock.type)
                .to.equal('integer');

            expect(schemas.Product.properties.status.enum)
                .to.have.members([
                    'available',
                    'out_of_stock'
                ]);

            expect(schemas.ShippingCost.properties)
                .to.have.property('shippingCost');

            assertResponses(
                '/api/products/{id}/shipping-cost',
                'get',
                [200, 400, 404, 500]
            );
        });
    });

    describe('Contratos logisticos y tracking', function () {

        // Test 26
        it('Debe reutilizar OrderItem y validar cantidades positivas', function () {
            const create = getOperation('/api/orders', 'post');

            const schema = resolveSchema(
                create.requestBody.content['application/json'].schema
            );

            expect(schema.properties.items.minItems)
                .to.equal(1);

            expect(schema.properties.items.items.$ref)
                .to.equal('#/components/schemas/OrderItem');

            expect(schemas.OrderItem.properties.quantity.minimum)
                .to.equal(1);

            expect(schemas.OrderItem.properties.quantity.type)
                .to.equal('integer');

            expect(schemas.OrderItem.properties.price.minimum)
                .to.equal(0);
        });

        // Test 27
        it('Debe documentar los esquemas de operaciones logisticas', function () {
            const operations = [
                ['/api/deliveries', 'post', 'CreateDelivery'],
                ['/api/deliveries/{id}', 'put', 'UpdateDelivery'],
                ['/api/deliveries/{id}/driver', 'patch', 'AssignDriver'],
                ['/api/deliveries/{id}/status', 'patch', 'UpdateDeliveryStatus']
            ];

            for (const [path, method, schemaName] of operations) {
                const operation = getOperation(path, method);

                expect(operation.requestBody.required)
                    .to.equal(true);

                expect(
                    operation.requestBody
                        .content['application/json'].schema.$ref
                ).to.equal(`#/components/schemas/${schemaName}`);
            }

            expect(schemas.UpdateDeliveryStatus.properties.status.enum)
                .to.have.members([
                    'in_transit',
                    'delivered'
                ]);
        });

        // Test 28
        it('Debe documentar tracking e historial sin datos personales', function () {
            const delivery = schemas.Delivery.properties;

            const orderDelivery =
                schemas.Order.properties.delivery.properties;

            for (const properties of [delivery, orderDelivery]) {
                expect(properties.trackingCode.readOnly)
                    .to.equal(true);

                expect(properties.trackingHistory.readOnly)
                    .to.equal(true);

                expect(properties.trackingHistory.items.$ref)
                    .to.equal('#/components/schemas/TrackingEvent');
            }

            const tracking = schemas.TrackingResponse.properties;

            expect(tracking).to.have.property('trackingCode');
            expect(tracking).to.have.property('trackingHistory');

            expect(tracking).not.to.have.property('customer');
            expect(tracking).not.to.have.property('driver');
            expect(tracking).not.to.have.property('order');

            expect(schemas.TrackingEvent.properties.status.enum)
                .to.have.members([
                    'pending',
                    'assigned',
                    'in_transit',
                    'delivered'
                ]);

            assertResponses(
                '/api/deliveries/tracking/{code}',
                'get',
                [200, 400, 404, 500]
            );
        });
    });

    describe('Contratos de Multer y Health Check', function () {

        // Test 29
        it('Debe documentar limites, formatos y saturacion de cargas', function () {
            const uploadPaths = [
                '/api/users/{id}/documents',
                '/api/deliveries/{id}/proof'
            ];

            for (const path of uploadPaths) {
                assertResponses(
                    path,
                    'post',
                    [201, 400, 404, 413, 415, 500, 503]
                );

                for (const status of [400, 404, 413, 415, 503]) {
                    assertErrorResponse(path, 'post', status);
                }
            }

            expect(schemas.FileMetadata.properties.size.maximum)
                .to.equal(5 * 1024 * 1024);
        });

        // Test 30
        it('Debe documentar Health Check con HTTP 200, 503 y sin cache', function () {
            const health = getOperation('/api/health', 'get');

            for (const status of ['200', '503']) {
                const response = health.responses[status];

                expect(response).to.be.an('object');

                expect(response.content['application/json'].schema.$ref)
                    .to.equal('#/components/schemas/HealthResponse');

                expect(response.headers['Cache-Control'].schema.example)
                    .to.equal('no-store');
            }

            expect(schemas.HealthResponse.required)
                .to.include.members([
                    'status',
                    'environment',
                    'uptime',
                    'timestamp',
                    'database'
                ]);

            expect(schemas.HealthResponse.properties.status.enum)
                .to.have.members([
                    'ok',
                    'unavailable'
                ]);

            expect(schemas.HealthResponse.properties.database.enum)
                .to.have.members([
                    'connected',
                    'disconnected',
                    'connecting',
                    'disconnecting',
                    'unknown'
                ]);
        });
    });
});

});
