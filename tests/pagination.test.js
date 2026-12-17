import { expect } from 'chai';
import request from 'supertest';
import { randomUUID } from 'node:crypto';

import app from '../src/app.js';

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from './helpers/testDb.js';

describe('ShipNow API - Performance y paginación', function () {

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

    async function createUser(role = 'customer') {

        const response = await request(app)
            .post('/api/users')
            .send({
                firstName: 'Usuario',
                lastName: 'Pagination Test',
                email: `${randomUUID()}@shipnow.com`,
                password: 'Test123456',
                role
            });

        expect(response.status).to.equal(201);

        return response.body.payload;
    }

    async function createOrder(customerId) {

        const response = await request(app)
            .post('/api/orders')
            .send({
                customer: customerId,
                items: [
                    {
                        name: 'Producto Test',
                        quantity: 1,
                        price: 1500
                    }
                ],
                deliveryAddress: 'Av. Rivadavia 1234'
            });

        expect(response.status).to.equal(201);

        return response.body.payload;
    }

    describe('Paginación de usuarios', function () {

        it('Debe aplicar el límite predeterminado de 10 usuarios', async function () {

            for (let i = 0; i < 12; i++) {
                await createUser();
            }

            const response = await request(app)
                .get('/api/users');

            expect(response.status).to.equal(200);

            expect(response.body.payload)
                .to.have.lengthOf(10);

            expect(response.body.pagination)
                .to.deep.equal({
                    total: 12,
                    page: 1,
                    limit: 10,
                    totalPages: 2,
                    hasNextPage: true,
                    hasPrevPage: false
                });
        });

        it('Debe obtener la segunda página sin repetir usuarios', async function () {

            await createUser();
            await createUser();
            await createUser();

            const firstPage = await request(app)
                .get('/api/users?page=1&limit=2');

            const secondPage = await request(app)
                .get('/api/users?page=2&limit=2');

            expect(firstPage.status).to.equal(200);
            expect(secondPage.status).to.equal(200);

            expect(firstPage.body.payload)
                .to.have.lengthOf(2);

            expect(secondPage.body.payload)
                .to.have.lengthOf(1);

            const firstIds = firstPage.body.payload.map(
                user => user._id
            );

            expect(firstIds).not.to.include(
                secondPage.body.payload[0]._id
            );

            expect(secondPage.body.pagination.hasPrevPage)
                .to.equal(true);

            expect(secondPage.body.pagination.hasNextPage)
                .to.equal(false);
        });

        it('Debe filtrar usuarios por rol', async function () {

            await createUser('customer');
            await createUser('driver');

            const response = await request(app)
                .get('/api/users?role=driver');

            expect(response.status).to.equal(200);

            expect(response.body.payload)
                .to.have.lengthOf(1);

            expect(response.body.payload[0].role)
                .to.equal('driver');

            expect(response.body.pagination.total)
                .to.equal(1);
        });

        it('Debe rechazar un filtro de rol inválido', async function () {

            const response = await request(app)
                .get('/api/users?role=inventado');

            expect(response.status).to.equal(400);
            expect(response.body.code).to.equal('INVALID_DATA');
        });
    });

    describe('Paginación de pedidos', function () {

        it('Debe paginar pedidos correctamente', async function () {

            const customer = await createUser();

            await createOrder(customer._id);
            await createOrder(customer._id);
            await createOrder(customer._id);

            const firstPage = await request(app)
                .get('/api/orders?page=1&limit=2');

            const secondPage = await request(app)
                .get('/api/orders?page=2&limit=2');

            expect(firstPage.status).to.equal(200);
            expect(secondPage.status).to.equal(200);

            expect(firstPage.body.payload)
                .to.have.lengthOf(2);

            expect(secondPage.body.payload)
                .to.have.lengthOf(1);

            expect(firstPage.body.pagination.total)
                .to.equal(3);

            expect(secondPage.body.pagination.totalPages)
                .to.equal(2);

            const firstIds = firstPage.body.payload.map(
                order => order._id
            );

            expect(firstIds).not.to.include(
                secondPage.body.payload[0]._id
            );
        });

        it('Debe filtrar pedidos por estado', async function () {

            const customer = await createUser();

            await createOrder(customer._id);

            const order = await createOrder(customer._id);

            const updateResponse = await request(app)
                .patch(`/api/orders/${order._id}/status`)
                .send({
                    status: 'cancelled'
                });

            expect(updateResponse.status).to.equal(200);

            const response = await request(app)
                .get('/api/orders?status=cancelled');

            expect(response.status).to.equal(200);

            expect(response.body.payload)
                .to.have.lengthOf(1);

            expect(response.body.payload[0].status)
                .to.equal('cancelled');

            expect(response.body.pagination.total)
                .to.equal(1);
        });

        it('Debe rechazar un estado de pedido inválido', async function () {

            const response = await request(app)
                .get('/api/orders?status=inventado');

            expect(response.status).to.equal(400);

            expect(response.body.code)
                .to.equal('INVALID_ORDER_STATUS');
        });
    });

    describe('Validación de parámetros de paginación', function () {

        const endpoints = [
            '/api/users',
            '/api/orders',
            '/api/deliveries'
        ];

        const invalidQueries = [
            'page=0',
            'page=-1',
            'page=1.5',
            'page=abc',
            'limit=0',
            'limit=101',
            'limit=abc',
            'limit=2.5'
        ];

        for (const endpoint of endpoints) {

            for (const query of invalidQueries) {

                it(`Debe rechazar ${endpoint}?${query}`, async function () {

                    const response = await request(app)
                        .get(`${endpoint}?${query}`);

                    expect(response.status).to.equal(400);

                    expect(response.body.status)
                        .to.equal('error');

                    expect(response.body.code)
                        .to.equal('INVALID_DATA');
                });
            }
        }
    });

    describe('Límites del cuerpo de las solicitudes', function () {

        it('Debe devolver 413 cuando el JSON supera los 100 KB', async function () {

            const response = await request(app)
                .post('/api/users')
                .send({
                    firstName: 'A'.repeat(110 * 1024),
                    lastName: 'Test',
                    email: 'payload@shipnow.com',
                    password: 'Test123456'
                });

            expect(response.status).to.equal(413);
            expect(response.body.status).to.equal('error');

            expect(response.body.code)
                .to.equal('PAYLOAD_TOO_LARGE');

            expect(response.body.message)
                .to.be.a('string');
        });
    });

     describe('Health Check', function () {

        it('Debe devolver el estado de la API sin datos sensibles', async function () {

            const response = await request(app)
                .get('/api/health');

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('ok');
            expect(response.body.environment).to.equal('test');
            expect(response.body.database).to.equal('connected');

            expect(response.headers['cache-control'])
                .to.equal('no-store');

            expect(response.body.uptime)
                .to.be.a('number')
                .that.is.at.least(0);

            expect(response.body.timestamp)
                .to.be.a('string');

            expect(Number.isNaN(
                Date.parse(response.body.timestamp)
            )).to.equal(false);

            expect(response.body).to.have.all.keys(
                'status',
                'environment',
                'uptime',
                'timestamp',
                'database'
            );
        });
    });
});