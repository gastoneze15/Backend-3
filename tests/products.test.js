import { expect } from 'chai';
import request from 'supertest';

import app from '../src/app.js';
import Product from '../src/models/product.model.js';

import { PRODUCT_STATUS } from '../src/constants/index.js';
import { ERROR_CODES } from '../src/errors/errorDictionary.js';

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from './helpers/testDb.js';

describe('ShipNow API - Products', function () {

    const buildProduct = (overrides = {}) => ({
        title: 'Producto de prueba',
        description: 'Producto para testing',
        code: 'TEST-001',
        price: 1000,
        stock: 10,
        category: 'general',
        ...overrides
    });

    const createProduct = async (overrides = {}) => {

        const response = await request(app)
            .post('/api/products')
            .send(buildProduct(overrides));

        expect(response.status).to.equal(201);

        return response.body.payload;
    };

    before(async function () {
        await connectTestDB();
    });

    beforeEach(async function () {
        await clearTestDB();
    });

    afterEach(async function () {
        await clearTestDB();
    });

    after(async function () {
        await disconnectTestDB();
    });

    describe('POST /api/products', function () {

        it('Debe crear un producto correctamente', async function () {

            const product = await createProduct();

            expect(product.title).to.equal('Producto de prueba');
            expect(product.price).to.equal(1000);
            expect(product.stock).to.equal(10);
            expect(product.status).to.equal(
                PRODUCT_STATUS.AVAILABLE
            );
        });

        it('Debe crear un producto sin stock como no disponible', async function () {

            const product = await createProduct({
                stock: 0
            });

            expect(product.status).to.equal(
                PRODUCT_STATUS.OUT_OF_STOCK
            );
        });

        it('Debe rechazar códigos duplicados', async function () {

            await createProduct();

            const response = await request(app)
                .post('/api/products')
                .send(buildProduct());

            expect(response.status).to.equal(409);
            expect(response.body.code).to.equal(
                ERROR_CODES.PRODUCT_ALREADY_EXISTS
            );
        });

        const invalidProducts = [
            {
                label: 'título vacío',
                data: { title: '' },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            },
            {
                label: 'código vacío',
                data: { code: '   ' },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            },
            {
                label: 'precio negativo',
                data: { price: -100 },
                code: ERROR_CODES.INVALID_PRODUCT_PRICE
            },
            {
                label: 'precio de tipo string',
                data: { price: '1000' },
                code: ERROR_CODES.INVALID_PRODUCT_PRICE
            },
            {
                label: 'stock negativo',
                data: { stock: -1 },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            },
            {
                label: 'stock decimal',
                data: { stock: 1.5 },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            },
            {
                label: 'stock nulo',
                data: { stock: null },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            },
            {
                label: 'estado inválido',
                data: { status: 'invalid' },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            },
            {
                label: 'campo no permitido',
                data: { internalField: true },
                code: ERROR_CODES.INVALID_PRODUCT_DATA
            }
        ];

        for (const invalidProduct of invalidProducts) {

            it(`Debe rechazar ${invalidProduct.label}`, async function () {

                const response = await request(app)
                    .post('/api/products')
                    .send(buildProduct(invalidProduct.data));

                expect(response.status).to.equal(400);
                expect(response.body.status).to.equal('error');
                expect(response.body.code).to.equal(
                    invalidProduct.code
                );

                expect(
                    await Product.countDocuments()
                ).to.equal(0);
            });
        }
    });

    describe('GET /api/products', function () {

        it('Debe devolver un listado vacío con paginación', async function () {

            const response = await request(app)
                .get('/api/products');

            expect(response.status).to.equal(200);
            expect(response.body.payload).to.deep.equal([]);

            expect(response.body.pagination).to.deep.equal({
                total: 0,
                page: 1,
                limit: 10,
                totalPages: 0,
                hasNextPage: false,
                hasPrevPage: false
            });
        });

        it('Debe listar solamente productos disponibles', async function () {

            await createProduct({
                code: 'AVAILABLE-001'
            });

            await createProduct({
                code: 'UNAVAILABLE-001',
                stock: 0
            });

            const response = await request(app)
                .get('/api/products');

            expect(response.status).to.equal(200);
            expect(response.body.payload).to.have.lengthOf(1);
            expect(response.body.pagination.total).to.equal(1);

            expect(response.body.payload[0].code).to.equal(
                'AVAILABLE-001'
            );
        });

        it('Debe incluir productos sin stock con all=true', async function () {

            await createProduct({
                code: 'AVAILABLE-001'
            });

            await createProduct({
                code: 'UNAVAILABLE-001',
                stock: 0
            });

            const response = await request(app)
                .get('/api/products?all=true');

            expect(response.status).to.equal(200);
            expect(response.body.payload).to.have.lengthOf(2);
            expect(response.body.pagination.total).to.equal(2);
        });

        it('Debe paginar productos sin repetir registros', async function () {

            for (let index = 1; index <= 5; index++) {

                await createProduct({
                    code: `PAGE-${index}`
                });
            }

            const firstPage = await request(app)
                .get('/api/products?page=1&limit=2');

            const secondPage = await request(app)
                .get('/api/products?page=2&limit=2');

            expect(firstPage.status).to.equal(200);
            expect(secondPage.status).to.equal(200);

            expect(firstPage.body.payload).to.have.lengthOf(2);
            expect(secondPage.body.payload).to.have.lengthOf(2);

            expect(secondPage.body.pagination).to.deep.equal({
                total: 5,
                page: 2,
                limit: 2,
                totalPages: 3,
                hasNextPage: true,
                hasPrevPage: true
            });

            const firstPageIds = firstPage.body.payload.map(
                product => product._id
            );

            const secondPageIds = secondPage.body.payload.map(
                product => product._id
            );

            expect(
                firstPageIds.some(
                    id => secondPageIds.includes(id)
                )
            ).to.equal(false);
        });

        it('Debe respetar el límite predeterminado', async function () {

            for (let index = 1; index <= 12; index++) {

                await createProduct({
                    code: `LIMIT-${index}`
                });
            }

            const response = await request(app)
                .get('/api/products');

            expect(response.status).to.equal(200);
            expect(response.body.payload).to.have.lengthOf(10);
            expect(response.body.pagination.total).to.equal(12);
            expect(response.body.pagination.totalPages).to.equal(2);
        });

        const invalidQueries = [
            'page=0',
            'page=-1',
            'page=abc',
            'page=1.5',
            'limit=0',
            'limit=-1',
            'limit=101',
            'limit=abc',
            'all=invalid'
        ];

        for (const query of invalidQueries) {

            it(`Debe rechazar el parámetro ${query}`, async function () {

                const response = await request(app)
                    .get(`/api/products?${query}`);

                expect(response.status).to.equal(400);
                expect(response.body.code).to.equal(
                    ERROR_CODES.INVALID_DATA
                );
            });
        }
    });

    describe('GET /api/products/:id', function () {

        it('Debe obtener un producto por ID', async function () {

            const product = await createProduct();

            const response = await request(app)
                .get(`/api/products/${product._id}`);

            expect(response.status).to.equal(200);
            expect(response.body.payload._id).to.equal(product._id);
        });

        it('Debe rechazar un ID inválido', async function () {

            const response = await request(app)
                .get('/api/products/invalid-id');

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal(
                ERROR_CODES.INVALID_ID
            );
        });

        it('Debe devolver 404 si el producto no existe', async function () {

            const response = await request(app)
                .get('/api/products/507f1f77bcf86cd799439011');

            expect(response.status).to.equal(404);
            expect(response.body.code).to.equal(
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        });
    });

    describe('PUT /api/products/:id', function () {

        it('Debe actualizar un producto correctamente', async function () {

            const product = await createProduct();

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({
                    title: 'Producto actualizado',
                    price: 1500
                });

            expect(response.status).to.equal(200);
            expect(response.body.payload.title).to.equal(
                'Producto actualizado'
            );
            expect(response.body.payload.price).to.equal(1500);
        });

        it('Debe actualizar el estado cuando el stock llega a cero', async function () {

            const product = await createProduct();

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({ stock: 0 });

            expect(response.status).to.equal(200);
            expect(response.body.payload.status).to.equal(
                PRODUCT_STATUS.OUT_OF_STOCK
            );
        });

        it('Debe habilitar el producto cuando recupera stock', async function () {

            const product = await createProduct({
                stock: 0
            });

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({ stock: 5 });

            expect(response.status).to.equal(200);
            expect(response.body.payload.status).to.equal(
                PRODUCT_STATUS.AVAILABLE
            );
        });

        it('Debe impedir habilitar un producto sin stock', async function () {

            const product = await createProduct({
                stock: 0
            });

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({
                    status: PRODUCT_STATUS.AVAILABLE
                });

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        });

        it('Debe normalizar estados escritos en mayúsculas', async function () {

            const product = await createProduct();

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({
                    status: PRODUCT_STATUS.OUT_OF_STOCK.toUpperCase()
                });

            expect(response.status).to.equal(200);
            expect(response.body.payload.status).to.equal(
                PRODUCT_STATUS.OUT_OF_STOCK
            );
        });

        it('Debe rechazar códigos duplicados al actualizar', async function () {

            await createProduct({
                code: 'PRODUCT-001'
            });

            const secondProduct = await createProduct({
                code: 'PRODUCT-002'
            });

            const response = await request(app)
                .put(`/api/products/${secondProduct._id}`)
                .send({
                    code: 'PRODUCT-001'
                });

            expect(response.status).to.equal(409);
            expect(response.body.code).to.equal(
                ERROR_CODES.PRODUCT_ALREADY_EXISTS
            );
        });

        it('Debe rechazar modificaciones de campos internos', async function () {

            const product = await createProduct();

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({
                    createdAt: '2020-01-01'
                });

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        });

        it('Debe conservar los datos ante una actualización inválida', async function () {

            const product = await createProduct();

            const response = await request(app)
                .put(`/api/products/${product._id}`)
                .send({ price: -500 });

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal(
                ERROR_CODES.INVALID_PRODUCT_PRICE
            );

            const storedProduct = await Product.findById(
                product._id
            );

            expect(storedProduct.price).to.equal(1000);
        });
    });

    describe('DELETE /api/products/:id', function () {

        it('Debe eliminar un producto correctamente', async function () {

            const product = await createProduct();

            const response = await request(app)
                .delete(`/api/products/${product._id}`);

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            const storedProduct = await Product.findById(
                product._id
            );

            expect(storedProduct).to.equal(null);
        });

        it('Debe devolver 404 al eliminar un producto inexistente', async function () {

            const response = await request(app)
                .delete('/api/products/507f1f77bcf86cd799439011');

            expect(response.status).to.equal(404);
            expect(response.body.code).to.equal(
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        });

        it('Debe rechazar un ID inválido al eliminar', async function () {

            const response = await request(app)
                .delete('/api/products/invalid-id');

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal(
                ERROR_CODES.INVALID_ID
            );
        });
    });

    describe('GET /api/products/:id/shipping-cost', function () {

        it('Debe calcular el costo de envío en ambiente test', async function () {

            const product = await createProduct({
                price: 1000
            });

            const response = await request(app)
                .get(`/api/products/${product._id}/shipping-cost`);

            expect(response.status).to.equal(200);

            expect(response.body.payload).to.deep.equal({
                product: product._id,
                declaredValue: 1000,
                shippingCost: 10
            });
        });

        it('Debe devolver 404 si el producto no existe', async function () {

            const response = await request(app)
                .get('/api/products/507f1f77bcf86cd799439011/shipping-cost');

            expect(response.status).to.equal(404);
            expect(response.body.code).to.equal(
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        });

        it('Debe rechazar un ID inválido', async function () {

            const response = await request(app)
                .get('/api/products/invalid-id/shipping-cost');

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal(
                ERROR_CODES.INVALID_ID
            );
        });
    });
});