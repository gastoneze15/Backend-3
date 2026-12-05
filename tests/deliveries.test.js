import { expect } from 'chai';
import request from 'supertest';
import { randomUUID } from 'node:crypto';

import app from '../src/app.js';
import Delivery from '../src/models/delivery.model.js';

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from './helpers/testDb.js';

describe('ShipNow API - Deliveries', function () {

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

    // Helper para crear entregas independientes
    async function createDelivery(status = 'pending') {

        const userResponse = await request(app)
            .post('/api/users')
            .send({
                firstName: 'Cliente',
                lastName: 'Delivery Test',
                email: `delivery-${randomUUID()}@shipnow.com`,
                password: '123456',
                role: 'customer'
            });

        expect(userResponse.status).to.equal(201);

        const orderResponse = await request(app)
            .post('/api/orders')
            .send({
                customer: userResponse.body.payload._id,
                items: [
                    {
                        name: 'Producto de prueba',
                        quantity: 1,
                        price: 2500
                    }
                ],
                deliveryAddress: 'Av. Santa Fe 1234'
            });

        expect(orderResponse.status).to.equal(201);

        return await Delivery.create({
            order: orderResponse.body.payload._id,
            status,
            priority: 'normal'
        });
    }

    describe('GET /api/deliveries', function () {

        it('Debe obtener correctamente la lista de entregas con datos', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .get('/api/deliveries');

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            expect(response.body.payload)
                .to.be.an('array')
                .with.lengthOf(1);

            const result = response.body.payload[0];

            expect(result._id)
                .to.equal(delivery._id.toString());

            expect(result.status).to.equal('pending');
            expect(result.priority).to.equal('normal');

            expect(result.order).to.be.an('object');
            expect(result.order._id)
                .to.equal(delivery.order.toString());

            expect(result.order.items)
                .to.be.an('array')
                .that.is.not.empty;

            expect(result.driver).to.equal(null);

            expect(response.body.pagination)
                .to.deep.equal({
                    total: 1,
                    page: 1,
                    limit: 10,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPrevPage: false
                });
        });

        // Modulo 8 - Paginación

        it('Debe devolver una lista vacía con paginación válida', async function () {

            const response = await request(app)
                .get('/api/deliveries');

            expect(response.status).to.equal(200);
            expect(response.body.payload).to.deep.equal([]);

            expect(response.body.pagination)
                .to.deep.equal({
                    total: 0,
                    page: 1,
                    limit: 10,
                    totalPages: 0,
                    hasNextPage: false,
                    hasPrevPage: false
                });
        });

        it('Debe paginar entregas sin repetir registros', async function () {

            await createDelivery();
            await createDelivery();
            await createDelivery();

            const firstPage = await request(app)
                .get('/api/deliveries?page=1&limit=2');

            const secondPage = await request(app)
                .get('/api/deliveries?page=2&limit=2');

            expect(firstPage.status).to.equal(200);
            expect(secondPage.status).to.equal(200);

            expect(firstPage.body.payload)
                .to.have.lengthOf(2);

            expect(secondPage.body.payload)
                .to.have.lengthOf(1);

            expect(firstPage.body.pagination)
                .to.deep.equal({
                    total: 3,
                    page: 1,
                    limit: 2,
                    totalPages: 2,
                    hasNextPage: true,
                    hasPrevPage: false
                });

            expect(secondPage.body.pagination)
                .to.deep.equal({
                    total: 3,
                    page: 2,
                    limit: 2,
                    totalPages: 2,
                    hasNextPage: false,
                    hasPrevPage: true
                });

            const firstPageIds =
                firstPage.body.payload.map(
                    delivery => delivery._id
                );

            expect(firstPageIds).not.to.include(
                secondPage.body.payload[0]._id
            );
        });

        it('Debe filtrar entregas por estado', async function () {

            await createDelivery('pending');

            const assignedDelivery =
                await createDelivery('assigned');

            const response = await request(app)
                .get('/api/deliveries?status=assigned&limit=2');

            expect(response.status).to.equal(200);

            expect(response.body.payload)
                .to.have.lengthOf(1);

            expect(response.body.payload[0].status)
                .to.equal('assigned');

            expect(response.body.payload[0]._id)
                .to.equal(assignedDelivery._id.toString());

            expect(response.body.pagination.total)
                .to.equal(1);
        });

        it('Debe rechazar un estado inválido', async function () {

            const response = await request(app)
                .get('/api/deliveries?status=inventado');

            expect(response.status).to.equal(400);
            expect(response.body.status).to.equal('error');
            expect(response.body.code).to.equal('INVALID_DATA');
        });

        it('Debe rechazar un límite superior a 100', async function () {

            const response = await request(app)
                .get('/api/deliveries?limit=101');

            expect(response.status).to.equal(400);
            expect(response.body.status).to.equal('error');
            expect(response.body.code).to.equal('INVALID_DATA');
        });

        it('Debe rechazar una página inválida', async function () {

            const response = await request(app)
                .get('/api/deliveries?page=0');

            expect(response.status).to.equal(400);
            expect(response.body.status).to.equal('error');
            expect(response.body.code).to.equal('INVALID_DATA');
        });
    });

    describe('GET /api/deliveries/:id', function () {

        it('Debe obtener una entrega existente por su ID', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .get(`/api/deliveries/${delivery._id}`);

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            expect(response.body.payload)
                .to.be.an('object');

            expect(response.body.payload._id)
                .to.equal(delivery._id.toString());

            expect(response.body.payload.status)
                .to.equal('pending');

            expect(response.body.payload.priority)
                .to.equal('normal');
        });

        it('Debe devolver 400 si el ID es inválido', async function () {

            const response = await request(app)
                .get('/api/deliveries/id-invalido');

            expect(response.status).to.equal(400);
            expect(response.body.status).to.equal('error');
            expect(response.body.code).to.equal('INVALID_ID');
            expect(response.body.message).to.be.a('string');
        });

        it('Debe devolver 404 si la entrega no existe', async function () {

            const nonexistentId =
                '507f1f77bcf86cd799439011';

            const response = await request(app)
                .get(`/api/deliveries/${nonexistentId}`);

            expect(response.status).to.equal(404);
            expect(response.body.status).to.equal('error');

            expect(response.body.code)
                .to.equal('DELIVERY_NOT_FOUND');

            expect(response.body.message).to.be.a('string');
        });
    });
});