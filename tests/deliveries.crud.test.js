import { expect } from 'chai';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';

import app from '../src/app.js';

import Delivery from '../src/models/delivery.model.js';
import Order from '../src/models/order.model.js';

import {
    USER_ROLES,
    ORDER_STATUS,
    DELIVERY_STATUS,
    DELIVERY_PRIORITY
} from '../src/constants/index.js';

import { ERROR_CODES } from '../src/errors/errorDictionary.js';
import deliveryRepository from '../src/repositories/delivery.repository.js';
import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from './helpers/testDb.js';

describe('ShipNow API - Deliveries CRUD', function () {

    before(async function () {
        await connectTestDB();
        await Delivery.init();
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

    // Helpers de testing

    async function createUser(role = USER_ROLES.CUSTOMER) {

        const response = await request(app)
            .post('/api/users')
            .send({
                firstName: 'Usuario',
                lastName: 'CRUD Test',
                email: `crud-${randomUUID()}@shipnow.com`,
                password: 'Test123456',
                role
            });

        expect(response.status).to.equal(201);

        return response.body.payload;
    }

    async function createOrder() {

        const customer = await createUser();

        const response = await request(app)
            .post('/api/orders')
            .send({
                customer: customer._id,
                items: [
                    {
                        name: 'Producto de prueba',
                        quantity: 2,
                        price: 1500
                    }
                ],
                deliveryAddress: 'Av. Santa Fe 1234'
            });

        expect(response.status).to.equal(201);

        return response.body.payload;
    }

    async function createDelivery(
        priority = DELIVERY_PRIORITY.NORMAL
    ) {

        const order = await createOrder();

        const response = await request(app)
            .post('/api/deliveries')
            .send({
                order: order._id,
                priority
            });

        expect(response.status).to.equal(201);

        return response.body.payload;
    }

    async function expectError(response, status, code) {

        expect(response.status).to.equal(status);
        expect(response.body.status).to.equal('error');
        expect(response.body.code).to.equal(code);
        expect(response.body.message).to.be.a('string');
    }

    // Creacion de envios

    describe('POST /api/deliveries', function () {

        it('Debe crear un envio correctamente', async function () {

            const order = await createOrder();

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: order._id
                });

            expect(response.status).to.equal(201);
            expect(response.body.status).to.equal('success');

            const delivery = response.body.payload;

            expect(delivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(delivery.priority)
                .to.equal(DELIVERY_PRIORITY.NORMAL);

            expect(delivery.driver).to.equal(null);
            expect(delivery.assignedAt).to.equal(null);
            expect(delivery.deliveredAt).to.equal(null);

            expect(delivery.order._id)
                .to.equal(order._id);

            expect(delivery.trackingCode)
                .to.match(
                    /^SN-[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/
                );

            expect(delivery.trackingHistory)
                .to.have.lengthOf(1);

            expect(delivery.trackingHistory[0].status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(delivery.trackingHistory[0].description)
                .to.equal('Envio creado');

            expect(delivery.trackingHistory[0].timestamp)
                .to.be.a('string');

            // Verificar persistencia real

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery).not.to.equal(null);

            expect(storedDelivery.trackingCode)
                .to.equal(delivery.trackingCode);

            // Verificar relacion bidireccional

            const storedOrder =
                await Order.findById(order._id).lean();

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);
        });

        it('Debe crear un envio con prioridad alta', async function () {

            const delivery = await createDelivery(
                DELIVERY_PRIORITY.HIGH
            );

            expect(delivery.priority)
                .to.equal(DELIVERY_PRIORITY.HIGH);

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.priority)
                .to.equal(DELIVERY_PRIORITY.HIGH);
        });

        it('Debe generar codigos de tracking diferentes', async function () {

            const firstDelivery = await createDelivery();
            const secondDelivery = await createDelivery();

            expect(firstDelivery.trackingCode)
                .not.to.equal(secondDelivery.trackingCode);

            expect(await Delivery.countDocuments())
                .to.equal(2);
        });

        it('Debe rechazar un pedido inexistente', async function () {

            const nonexistentId =
                new mongoose.Types.ObjectId().toString();

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: nonexistentId
                });

            await expectError(
                response,
                404,
                ERROR_CODES.ORDER_NOT_FOUND
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);
        });

        it('Debe rechazar un ID de pedido invalido', async function () {

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: 'id-invalido'
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_ID
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);
        });

        it('Debe rechazar una prioridad invalida', async function () {

            const order = await createOrder();

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: order._id,
                    priority: 'inventada'
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_DATA
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);

            const storedOrder =
                await Order.findById(order._id).lean();

            expect(storedOrder.delivery).to.equal(null);
        });

        it('Debe impedir envios duplicados para un pedido', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: delivery.order._id
                });

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_ALREADY_EXISTS
            );

            expect(await Delivery.countDocuments())
                .to.equal(1);

            const storedOrder =
                await Order.findById(
                    delivery.order._id
                ).lean();

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);
        });

        it('Debe rechazar pedidos cancelados', async function () {

            const order = await createOrder();

            const cancelledOrder = await request(app)
                .patch(`/api/orders/${order._id}/status`)
                .send({
                    status: ORDER_STATUS.CANCELLED
                });

            expect(cancelledOrder.status).to.equal(200);

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: order._id
                });

            await expectError(
                response,
                409,
                ERROR_CODES.ORDER_NOT_AVAILABLE
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);
        });

        it('Debe rechazar campos internos no permitidos', async function () {

            const order = await createOrder();

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: order._id,
                    status: DELIVERY_STATUS.DELIVERED
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_DATA
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);
        });

        it('Debe rechazar la creacion sin pedido', async function () {

            const response = await request(app)
                .post('/api/deliveries')
                .send({});

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_ID
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);
        });
    });
    // Actualizacion de envios

    describe('PUT /api/deliveries/:id', function () {

        it('Debe actualizar correctamente la prioridad', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .put(`/api/deliveries/${delivery._id}`)
                .send({
                    priority: DELIVERY_PRIORITY.HIGH
                });

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            expect(response.body.payload.priority)
                .to.equal(DELIVERY_PRIORITY.HIGH);

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.priority)
                .to.equal(DELIVERY_PRIORITY.HIGH);

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(storedDelivery.trackingCode)
                .to.equal(delivery.trackingCode);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(1);
        });

        it('Debe rechazar una prioridad invalida', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .put(`/api/deliveries/${delivery._id}`)
                .send({
                    priority: 'urgente-inventada'
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_DATA
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.priority)
                .to.equal(DELIVERY_PRIORITY.NORMAL);
        });

        it('Debe rechazar una actualizacion vacia', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .put(`/api/deliveries/${delivery._id}`)
                .send({});

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_DATA
            );
        });

        it('Debe proteger los campos internos del envio', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .put(`/api/deliveries/${delivery._id}`)
                .send({
                    priority: DELIVERY_PRIORITY.HIGH,
                    status: DELIVERY_STATUS.DELIVERED,
                    trackingCode: 'CODIGO-MODIFICADO'
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_DATA
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(storedDelivery.priority)
                .to.equal(DELIVERY_PRIORITY.NORMAL);

            expect(storedDelivery.trackingCode)
                .to.equal(delivery.trackingCode);
        });

        it('Debe rechazar un ID de envio invalido', async function () {

            const response = await request(app)
                .put('/api/deliveries/id-invalido')
                .send({
                    priority: DELIVERY_PRIORITY.HIGH
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_ID
            );
        });

        it('Debe devolver 404 si el envio no existe', async function () {

            const nonexistentId =
                new mongoose.Types.ObjectId().toString();

            const response = await request(app)
                .put(`/api/deliveries/${nonexistentId}`)
                .send({
                    priority: DELIVERY_PRIORITY.HIGH
                });

            await expectError(
                response,
                404,
                ERROR_CODES.DELIVERY_NOT_FOUND
            );
        });
    });
    // Asignacion de conductores

    describe('PATCH /api/deliveries/:id/driver', function () {

        it('Debe asignar correctamente un conductor', async function () {

            const delivery = await createDelivery();

            const driver = await createUser(
                USER_ROLES.DRIVER
            );

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: driver._id
                });

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            const updatedDelivery = response.body.payload;

            expect(updatedDelivery.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            expect(updatedDelivery.driver._id)
                .to.equal(driver._id);

            expect(updatedDelivery.assignedAt)
                .to.be.a('string');

            expect(updatedDelivery.deliveredAt)
                .to.equal(null);

            expect(updatedDelivery.trackingHistory)
                .to.have.lengthOf(2);

            expect(updatedDelivery.trackingHistory[1].status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            expect(updatedDelivery.trackingHistory[1].description)
                .to.equal('Conductor asignado');

            // Verificar persistencia del envio

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(String(storedDelivery.driver))
                .to.equal(driver._id);

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            expect(storedDelivery.assignedAt)
                .to.be.instanceOf(Date);

            // Verificar sincronizacion del pedido

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.ASSIGNED);

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);
        });

        it('Debe rechazar un conductor inexistente', async function () {

            const delivery = await createDelivery();

            const nonexistentId =
                new mongoose.Types.ObjectId().toString();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: nonexistentId
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DRIVER
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.driver).to.equal(null);

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);
        });

        it('Debe rechazar un ID de conductor invalido', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: 'id-invalido'
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DRIVER
            );
        });

        it('Debe impedir asignar un cliente como conductor', async function () {

            const delivery = await createDelivery();

            const customer = await createUser(
                USER_ROLES.CUSTOMER
            );

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: customer._id
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DRIVER
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.driver).to.equal(null);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(1);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);
        });

        it('Debe impedir asignar una tienda como conductor', async function () {

            const delivery = await createDelivery();

            const store = await createUser(
                USER_ROLES.STORE
            );

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: store._id
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DRIVER
            );
        });

        it('Debe impedir reasignar un envio ya asignado', async function () {

            const delivery = await createDelivery();

            const firstDriver = await createUser(
                USER_ROLES.DRIVER
            );

            const secondDriver = await createUser(
                USER_ROLES.DRIVER
            );

            const firstResponse = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: firstDriver._id
                });

            expect(firstResponse.status).to.equal(200);

            const secondResponse = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: secondDriver._id
                });

            await expectError(
                secondResponse,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(String(storedDelivery.driver))
                .to.equal(firstDriver._id);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(2);
        });

        it('Debe rechazar un ID de envio invalido', async function () {

            const driver = await createUser(
                USER_ROLES.DRIVER
            );

            const response = await request(app)
                .patch('/api/deliveries/id-invalido/driver')
                .send({
                    driver: driver._id
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_ID
            );
        });

        it('Debe devolver 404 si el envio no existe', async function () {

            const driver = await createUser(
                USER_ROLES.DRIVER
            );

            const nonexistentId =
                new mongoose.Types.ObjectId().toString();

            const response = await request(app)
                .patch(`/api/deliveries/${nonexistentId}/driver`)
                .send({
                    driver: driver._id
                });

            await expectError(
                response,
                404,
                ERROR_CODES.DELIVERY_NOT_FOUND
            );
        });

        it('Debe rechazar una asignacion sin conductor', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({});

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DRIVER
            );
        });
    });
    // Helpers para el ciclo logistico

    async function createAssignedDelivery() {

        const delivery = await createDelivery();

        const driver = await createUser(
            USER_ROLES.DRIVER
        );

        const response = await request(app)
            .patch(`/api/deliveries/${delivery._id}/driver`)
            .send({
                driver: driver._id
            });

        expect(response.status).to.equal(200);

        return response.body.payload;
    }

    async function createInTransitDelivery() {

        const delivery = await createAssignedDelivery();

        const response = await request(app)
            .patch(`/api/deliveries/${delivery._id}/status`)
            .send({
                status: DELIVERY_STATUS.IN_TRANSIT
            });

        expect(response.status).to.equal(200);

        return response.body.payload;
    }

    async function createDeliveredDelivery() {

        const delivery = await createInTransitDelivery();

        const response = await request(app)
            .patch(`/api/deliveries/${delivery._id}/status`)
            .send({
                status: DELIVERY_STATUS.DELIVERED
            });

        expect(response.status).to.equal(200);

        return response.body.payload;
    }

    // Transiciones de estado

    describe('PATCH /api/deliveries/:id/status', function () {

        it('Debe iniciar correctamente el traslado', async function () {

            const delivery = await createAssignedDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.IN_TRANSIT
                });

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            const updatedDelivery = response.body.payload;

            expect(updatedDelivery.status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);

            expect(updatedDelivery.driver._id)
                .to.equal(delivery.driver._id);

            expect(updatedDelivery.trackingHistory)
                .to.have.lengthOf(3);

            expect(updatedDelivery.trackingHistory[2].status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);

            expect(updatedDelivery.trackingHistory[2].description)
                .to.equal('Envio en camino');

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.IN_TRANSIT);
        });

        it('Debe confirmar correctamente la entrega', async function () {

            const delivery = await createInTransitDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.DELIVERED
                });

            expect(response.status).to.equal(200);

            const updatedDelivery = response.body.payload;

            expect(updatedDelivery.status)
                .to.equal(DELIVERY_STATUS.DELIVERED);

            expect(updatedDelivery.deliveredAt)
                .to.be.a('string');

            expect(updatedDelivery.trackingHistory)
                .to.have.lengthOf(4);

            expect(updatedDelivery.trackingHistory[3].description)
                .to.equal('Envio entregado');

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.deliveredAt)
                .to.be.instanceOf(Date);

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.DELIVERED);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.DELIVERED);
        });

        it('Debe conservar el historial completo del envio', async function () {

            const delivery = await createDeliveredDelivery();

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            const statuses = storedDelivery.trackingHistory.map(
                event => event.status
            );

            expect(statuses).to.deep.equal([
                DELIVERY_STATUS.PENDING,
                DELIVERY_STATUS.ASSIGNED,
                DELIVERY_STATUS.IN_TRANSIT,
                DELIVERY_STATUS.DELIVERED
            ]);

            const timestamps = storedDelivery.trackingHistory.map(
                event => event.timestamp.getTime()
            );

            expect(timestamps).to.deep.equal(
                [...timestamps].sort((a, b) => a - b)
            );

            expect(storedDelivery.deliveredAt.getTime())
                .to.be.at.least(
                    storedDelivery.assignedAt.getTime()
                );
        });

        it('Debe impedir pasar de pendiente a entregado', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.DELIVERED
                });

            await expectError(
                response,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(1);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);
        });

        it('Debe impedir pasar de asignado a entregado', async function () {

            const delivery = await createAssignedDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.DELIVERED
                });

            await expectError(
                response,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        });

        it('Debe impedir retroceder el estado del envio', async function () {

            const delivery = await createInTransitDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.PENDING
                });

            await expectError(
                response,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        });

        it('Debe impedir asignar un envio sin utilizar la ruta de conductor', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.ASSIGNED
                });

            await expectError(
                response,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        });

        it('Debe impedir modificar el estado de un envio entregado', async function () {

            const delivery = await createDeliveredDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.IN_TRANSIT
                });

            await expectError(
                response,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.DELIVERED);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(4);
        });

        it('Debe rechazar un estado inexistente', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: 'estado-inventado'
                });

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_STATUS
            );
        });

        it('Debe rechazar una solicitud sin estado', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({});

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_STATUS
            );
        });

        it('Debe impedir modificar la prioridad de un envio entregado', async function () {

            const delivery = await createDeliveredDelivery();

            const response = await request(app)
                .put(`/api/deliveries/${delivery._id}`)
                .send({
                    priority: DELIVERY_PRIORITY.HIGH
                });

            await expectError(
                response,
                409,
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.priority)
                .to.equal(DELIVERY_PRIORITY.NORMAL);
        });

        it('Debe impedir modificar directamente un pedido vinculado', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .patch(`/api/orders/${delivery.order._id}/status`)
                .send({
                    status: ORDER_STATUS.DELIVERED
                });

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);
        });
    });
    // Eliminacion de envios

    describe('DELETE /api/deliveries/:id', function () {

        it('Debe eliminar correctamente un envio pendiente', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery).to.equal(null);

            // Verificar que el pedido se conserva

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder).not.to.equal(null);

            expect(storedOrder.delivery).to.equal(null);

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);
        });

        it('Debe permitir crear otro envio para un pedido desvinculado', async function () {

            const delivery = await createDelivery();

            const deleteResponse = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            expect(deleteResponse.status).to.equal(200);

            const response = await request(app)
                .post('/api/deliveries')
                .send({
                    order: delivery.order._id
                });

            expect(response.status).to.equal(201);

            const newDelivery = response.body.payload;

            expect(newDelivery._id)
                .not.to.equal(delivery._id);

            expect(newDelivery.trackingCode)
                .not.to.equal(delivery.trackingCode);

            expect(await Delivery.countDocuments())
                .to.equal(1);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(String(storedOrder.delivery))
                .to.equal(newDelivery._id);
        });

        it('Debe impedir eliminar un envio asignado', async function () {

            const delivery = await createAssignedDelivery();

            const response = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_DELETE_FORBIDDEN
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery).not.to.equal(null);

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.ASSIGNED);
        });

        it('Debe impedir eliminar un envio en camino', async function () {

            const delivery = await createInTransitDelivery();

            const response = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_DELETE_FORBIDDEN
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);
        });

        it('Debe impedir eliminar un envio entregado', async function () {

            const delivery = await createDeliveredDelivery();

            const response = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_DELETE_FORBIDDEN
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.DELIVERED);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(4);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.DELIVERED);
        });

        it('Debe rechazar un ID de envio invalido', async function () {

            const response = await request(app)
                .delete('/api/deliveries/id-invalido');

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_ID
            );
        });

        it('Debe devolver 404 si el envio no existe', async function () {

            const nonexistentId =
                new mongoose.Types.ObjectId().toString();

            const response = await request(app)
                .delete(`/api/deliveries/${nonexistentId}`);

            await expectError(
                response,
                404,
                ERROR_CODES.DELIVERY_NOT_FOUND
            );
        });

        it('Debe devolver 404 al intentar eliminar dos veces el mismo envio', async function () {

            const delivery = await createDelivery();

            const firstResponse = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            expect(firstResponse.status).to.equal(200);

            const secondResponse = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            await expectError(
                secondResponse,
                404,
                ERROR_CODES.DELIVERY_NOT_FOUND
            );

            expect(await Delivery.countDocuments())
                .to.equal(0);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder).not.to.equal(null);
            expect(storedOrder.delivery).to.equal(null);
        });
    });
    // Seguimiento de envios

    describe('GET /api/deliveries/tracking/:code', function () {

        it('Debe consultar correctamente un envio pendiente', async function () {

            const delivery = await createDelivery();

            const response = await request(app)
                .get(`/api/deliveries/tracking/${delivery.trackingCode}`);

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            const tracking = response.body.payload;

            expect(tracking.trackingCode)
                .to.equal(delivery.trackingCode);

            expect(tracking.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(tracking.trackingHistory)
                .to.have.lengthOf(1);

            expect(tracking.trackingHistory[0].description)
                .to.equal('Envio creado');

            expect(tracking.assignedAt).to.equal(null);
            expect(tracking.deliveredAt).to.equal(null);
        });

        it('Debe devolver el historial completo de un envio entregado', async function () {

            const delivery = await createDeliveredDelivery();

            const response = await request(app)
                .get(`/api/deliveries/tracking/${delivery.trackingCode}`);

            expect(response.status).to.equal(200);

            const tracking = response.body.payload;

            expect(tracking.status)
                .to.equal(DELIVERY_STATUS.DELIVERED);

            expect(tracking.trackingHistory)
                .to.have.lengthOf(4);

            const statuses = tracking.trackingHistory.map(
                event => event.status
            );

            expect(statuses).to.deep.equal([
                DELIVERY_STATUS.PENDING,
                DELIVERY_STATUS.ASSIGNED,
                DELIVERY_STATUS.IN_TRANSIT,
                DELIVERY_STATUS.DELIVERED
            ]);

            expect(tracking.assignedAt)
                .to.be.a('string');

            expect(tracking.deliveredAt)
                .to.be.a('string');
        });

        it('Debe aceptar codigos de tracking en minusculas', async function () {

            const delivery = await createDelivery();

            const lowercaseCode =
                delivery.trackingCode.toLowerCase();

            const response = await request(app)
                .get(`/api/deliveries/tracking/${lowercaseCode}`);

            expect(response.status).to.equal(200);

            expect(response.body.payload.trackingCode)
                .to.equal(delivery.trackingCode);
        });

        it('Debe proteger los datos internos y personales', async function () {

            const delivery = await createAssignedDelivery();

            const response = await request(app)
                .get(`/api/deliveries/tracking/${delivery.trackingCode}`);

            expect(response.status).to.equal(200);

            const tracking = response.body.payload;

            expect(tracking).to.have.all.keys([
                'trackingCode',
                'status',
                'trackingHistory',
                'createdAt',
                'assignedAt',
                'deliveredAt',
                'updatedAt'
            ]);

            for (const event of tracking.trackingHistory) {

                expect(event).to.have.all.keys([
                    'status',
                    'timestamp',
                    'description'
                ]);
            }

            expect(tracking).not.to.have.property('_id');
            expect(tracking).not.to.have.property('order');
            expect(tracking).not.to.have.property('driver');
            expect(tracking).not.to.have.property('proof');
            expect(tracking).not.to.have.property('customer');
            expect(tracking).not.to.have.property('deliveryAddress');
        });

        it('Debe rechazar un formato de tracking invalido', async function () {

            const response = await request(app)
                .get('/api/deliveries/tracking/CODIGO-INVALIDO');

            await expectError(
                response,
                400,
                ERROR_CODES.INVALID_DELIVERY_DATA
            );
        });

        it('Debe devolver 404 si el codigo de tracking no existe', async function () {

            const nonexistentCode =
                `SN-${randomUUID().toUpperCase()}`;

            const response = await request(app)
                .get(`/api/deliveries/tracking/${nonexistentCode}`);

            await expectError(
                response,
                404,
                ERROR_CODES.TRACKING_NOT_FOUND
            );
        });

        it('Debe impedir consultar el tracking de un envio eliminado', async function () {

            const delivery = await createDelivery();

            const deleteResponse = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            expect(deleteResponse.status).to.equal(200);

            const response = await request(app)
                .get(`/api/deliveries/tracking/${delivery.trackingCode}`);

            await expectError(
                response,
                404,
                ERROR_CODES.TRACKING_NOT_FOUND
            );
        });

        it('Debe reflejar los cambios de estado en cada consulta', async function () {

            const delivery = await createDelivery();

            const driver = await createUser(
                USER_ROLES.DRIVER
            );

            const trackingUrl =
                `/api/deliveries/tracking/${delivery.trackingCode}`;

            const pendingResponse = await request(app)
                .get(trackingUrl);

            expect(pendingResponse.status).to.equal(200);

            expect(pendingResponse.body.payload.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            const assignResponse = await request(app)
                .patch(`/api/deliveries/${delivery._id}/driver`)
                .send({
                    driver: driver._id
                });

            expect(assignResponse.status).to.equal(200);

            const assignedResponse = await request(app)
                .get(trackingUrl);

            expect(assignedResponse.status).to.equal(200);

            expect(assignedResponse.body.payload.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            const transitResponse = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.IN_TRANSIT
                });

            expect(transitResponse.status).to.equal(200);

            const trackingResponse = await request(app)
                .get(trackingUrl);

            expect(trackingResponse.status).to.equal(200);

            expect(trackingResponse.body.payload.status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);

            expect(trackingResponse.body.payload.trackingHistory)
                .to.have.lengthOf(3);

            expect(trackingResponse.body.payload.trackingCode)
                .to.equal(delivery.trackingCode);
        });
    });
    // Concurrencia y compensacion

    describe('Consistencia entre pedidos y envios', function () {

        it('Debe impedir la creacion simultanea de envios duplicados', async function () {

            const order = await createOrder();

            const responses = await Promise.all([
                request(app)
                    .post('/api/deliveries')
                    .send({ order: order._id }),

                request(app)
                    .post('/api/deliveries')
                    .send({ order: order._id })
            ]);

            const statuses = responses.map(
                response => response.status
            ).sort((a, b) => a - b);

            expect(statuses).to.deep.equal([201, 409]);

            const deliveries = await Delivery.find({
                order: order._id
            }).lean();

            expect(deliveries).to.have.lengthOf(1);

            const storedOrder =
                await Order.findById(order._id).lean();

            expect(String(storedOrder.delivery))
                .to.equal(String(deliveries[0]._id));
        });

        it('Debe impedir asignaciones simultaneas de conductores', async function () {

            const delivery = await createDelivery();

            const firstDriver = await createUser(
                USER_ROLES.DRIVER
            );

            const secondDriver = await createUser(
                USER_ROLES.DRIVER
            );

            const responses = await Promise.all([
                request(app)
                    .patch(`/api/deliveries/${delivery._id}/driver`)
                    .send({ driver: firstDriver._id }),

                request(app)
                    .patch(`/api/deliveries/${delivery._id}/driver`)
                    .send({ driver: secondDriver._id })
            ]);

            const statuses = responses.map(
                response => response.status
            ).sort((a, b) => a - b);

            expect(statuses).to.deep.equal([200, 409]);

            const successfulResponse = responses.find(
                response => response.status === 200
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(String(storedDelivery.driver))
                .to.equal(
                    successfulResponse.body.payload.driver._id
                );

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(2);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.ASSIGNED);
        });

        it('Debe impedir transiciones simultaneas duplicadas', async function () {

            const delivery = await createAssignedDelivery();

            const responses = await Promise.all([
                request(app)
                    .patch(`/api/deliveries/${delivery._id}/status`)
                    .send({
                        status: DELIVERY_STATUS.IN_TRANSIT
                    }),

                request(app)
                    .patch(`/api/deliveries/${delivery._id}/status`)
                    .send({
                        status: DELIVERY_STATUS.IN_TRANSIT
                    })
            ]);

            const statuses = responses.map(
                response => response.status
            ).sort((a, b) => a - b);

            expect(statuses).to.deep.equal([200, 409]);

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(3);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.IN_TRANSIT);
        });

        it('Debe liberar el pedido si falla la creacion del envio', async function () {

            const order = await createOrder();

            const originalCreate =
                deliveryRepository.create;

            try {

                deliveryRepository.create = async function () {
                    throw new Error('Fallo simulado de creacion');
                };

                const response = await request(app)
                    .post('/api/deliveries')
                    .send({
                        order: order._id
                    });

                await expectError(
                    response,
                    500,
                    ERROR_CODES.INTERNAL_ERROR
                );

            } finally {

                deliveryRepository.create = originalCreate;
            }

            const storedOrder =
                await Order.findById(order._id).lean();

            expect(storedOrder.delivery).to.equal(null);

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);

            expect(await Delivery.countDocuments())
                .to.equal(0);

            // Comprobar que el pedido vuelve a estar disponible

            const retryResponse = await request(app)
                .post('/api/deliveries')
                .send({
                    order: order._id
                });

            expect(retryResponse.status).to.equal(201);
        });

        it('Debe restaurar el pedido si falla la asignacion', async function () {

            const delivery = await createDelivery();

            const driver = await createUser(
                USER_ROLES.DRIVER
            );

            const originalUpdateStatus =
                deliveryRepository.updateStatus;

            try {

                deliveryRepository.updateStatus =
                    async function () {
                        throw new Error(
                            'Fallo simulado de asignacion'
                        );
                    };

                const response = await request(app)
                    .patch(`/api/deliveries/${delivery._id}/driver`)
                    .send({
                        driver: driver._id
                    });

                await expectError(
                    response,
                    500,
                    ERROR_CODES.INTERNAL_ERROR
                );

            } finally {

                deliveryRepository.updateStatus =
                    originalUpdateStatus;
            }

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);

            expect(storedDelivery.driver).to.equal(null);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(1);
        });

        it('Debe restaurar el pedido si falla una transicion', async function () {

            const delivery = await createAssignedDelivery();

            const originalUpdateStatus =
                deliveryRepository.updateStatus;

            try {

                deliveryRepository.updateStatus =
                    async function () {
                        throw new Error(
                            'Fallo simulado de transicion'
                        );
                    };

                const response = await request(app)
                    .patch(`/api/deliveries/${delivery._id}/status`)
                    .send({
                        status: DELIVERY_STATUS.IN_TRANSIT
                    });

                await expectError(
                    response,
                    500,
                    ERROR_CODES.INTERNAL_ERROR
                );

            } finally {

                deliveryRepository.updateStatus =
                    originalUpdateStatus;
            }

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.ASSIGNED);

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            expect(storedDelivery.trackingHistory)
                .to.have.lengthOf(2);
        });

        it('Debe restaurar la relacion si falla la eliminacion', async function () {

            const delivery = await createDelivery();

            const originalDelete =
                deliveryRepository.delete;

            try {

                deliveryRepository.delete = async function () {
                    throw new Error(
                        'Fallo simulado de eliminacion'
                    );
                };

                const response = await request(app)
                    .delete(`/api/deliveries/${delivery._id}`);

                await expectError(
                    response,
                    500,
                    ERROR_CODES.INTERNAL_ERROR
                );

            } finally {

                deliveryRepository.delete = originalDelete;
            }

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery).not.to.equal(null);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);
        });
    });
    // Consistencia e integridad de relaciones

    describe('Consistencia e integridad de envios', function () {

        it('Debe bloquear cambios en pedidos desvinculados con envio existente', async function () {

            const delivery = await createDelivery();
            const orderId = delivery.order._id;

            // Simular una relacion incompleta

            await Order.updateOne(
                { _id: orderId },
                { $set: { delivery: null } }
            );

            const response = await request(app)
                .patch(`/api/orders/${orderId}/status`)
                .send({
                    status: ORDER_STATUS.CANCELLED
                });

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );

            const storedOrder =
                await Order.findById(orderId).lean();

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);

            expect(storedDelivery.status)
                .to.equal(DELIVERY_STATUS.PENDING);
        });

        it('Debe bloquear cambios en pedidos durante la eliminacion de un envio', async function () {

            const delivery = await createDelivery();
            const orderId = delivery.order._id;

            const originalDelete =
                deliveryRepository.delete;

            let concurrentResponse;
            let detachedOrder;

            try {

                deliveryRepository.delete =
                    async function (id) {

                        detachedOrder =
                            await Order.findById(orderId).lean();

                        concurrentResponse = await request(app)
                            .patch(`/api/orders/${orderId}/status`)
                            .send({
                                status: ORDER_STATUS.CANCELLED
                            });

                        return await originalDelete.call(this, id);
                    };

                const response = await request(app)
                    .delete(`/api/deliveries/${delivery._id}`);

                expect(response.status).to.equal(200);

            } finally {

                deliveryRepository.delete = originalDelete;
            }

            expect(detachedOrder.delivery).to.equal(null);

            await expectError(
                concurrentResponse,
                409,
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );

            const storedOrder =
                await Order.findById(orderId).lean();

            expect(storedOrder.delivery).to.equal(null);

            expect(storedOrder.status)
                .to.equal(ORDER_STATUS.CREATED);

            expect(await Delivery.findById(delivery._id))
                .to.equal(null);
        });

        it('Debe impedir eliminar un envio pendiente con comprobante', async function () {

            const delivery = await createDelivery();

            // Simular un comprobante previamente registrado

            await Delivery.updateOne(
                { _id: delivery._id },
                {
                    $set: {
                        proof: {
                            originalName: 'comprobante.pdf',
                            fileName: 'comprobante-test.pdf',
                            path: 'delivery-proofs/comprobante-test.pdf',
                            mimeType: 'application/pdf',
                            size: 1024,
                            documentType: 'delivery_proof',
                            uploadedAt: new Date()
                        }
                    }
                }
            );

            const response = await request(app)
                .delete(`/api/deliveries/${delivery._id}`);

            await expectError(
                response,
                409,
                ERROR_CODES.DELIVERY_DELETE_FORBIDDEN
            );

            const storedDelivery =
                await Delivery.findById(delivery._id).lean();

            expect(storedDelivery).not.to.equal(null);
            expect(storedDelivery.proof).not.to.equal(null);

            const storedOrder =
                await Order.findById(delivery.order._id).lean();

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);
        });

        it('Debe impedir pedidos duplicados mediante el indice unico de MongoDB', async function () {

            const delivery = await createDelivery();
            const orderId = delivery.order._id;

            const indexes =
                await Delivery.collection.indexes();

            const orderIndex = indexes.find(
                index => index.key.order === 1
            );

            expect(orderIndex).not.to.equal(undefined);
            expect(orderIndex.unique).to.equal(true);

            let duplicateError;

            try {

                await Delivery.create({
                    order: orderId,
                    status: DELIVERY_STATUS.PENDING,
                    priority: DELIVERY_PRIORITY.NORMAL
                });

            } catch (error) {

                duplicateError = error;
            }

            expect(duplicateError).to.be.instanceOf(Error);
            expect(duplicateError.code).to.equal(11000);

            const total = await Delivery.countDocuments({
                order: orderId
            });

            expect(total).to.equal(1);

            const storedOrder =
                await Order.findById(orderId).lean();

            expect(String(storedOrder.delivery))
                .to.equal(delivery._id);
        });
    });
});