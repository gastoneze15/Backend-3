import { expect } from 'chai';
import request from 'supertest';
import bcrypt from 'bcryptjs';

import app from '../src/app.js';

import User from '../src/models/user.model.js';
import Order from '../src/models/order.model.js';
import Delivery from '../src/models/delivery.model.js';

import mocksRepository from '../src/repositories/mocks.repository.js';

import {
    USER_ROLES,
    ORDER_STATUS,
    DELIVERY_STATUS,
    DELIVERY_PRIORITY
} from '../src/constants/index.js';

import { ERROR_CODES } from '../src/errors/errorDictionary.js';

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from './helpers/testDb.js';

describe('ShipNow API - Mocks', function () {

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

    // Helpers

    async function generateMocks(customers = 2, drivers = 2) {

        const response = await request(app)
            .post('/api/mocks/generate')
            .send({
                customers,
                drivers
            });

        expect(response.status).to.equal(201);
        expect(response.body.status).to.equal('success');

        return response.body.payload;
    }

    async function expectEmptyDatabase() {

        expect(await User.countDocuments()).to.equal(0);
        expect(await Order.countDocuments()).to.equal(0);
        expect(await Delivery.countDocuments()).to.equal(0);
    }

    function expectError(response, status, code) {

        expect(response.status).to.equal(status);
        expect(response.body.status).to.equal('error');
        expect(response.body.code).to.equal(code);
        expect(response.body.message).to.be.a('string');
    }

    // Generacion de usuarios

    describe('GET /api/mocks/users', function () {

        it('Debe generar usuarios ficticios correctamente', async function () {

            const response = await request(app)
                .get('/api/mocks/users?quantity=5');

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            expect(response.body.payload)
                .to.be.an('array')
                .with.lengthOf(5);

            for (const user of response.body.payload) {

                expect(user).to.have.property('firstName');
                expect(user).to.have.property('lastName');
                expect(user).to.have.property('email');

                expect(user.role)
                    .to.equal(USER_ROLES.CUSTOMER);

                expect(user)
                    .not.to.have.property('password');
            }

            await expectEmptyDatabase();
        });

        it('Debe rechazar una cantidad invalida de usuarios', async function () {

            const response = await request(app)
                .get('/api/mocks/users?quantity=-5');

            expectError(
                response,
                400,
                ERROR_CODES.INVALID_MOCK_QUANTITY
            );
        });
    });

    // Generacion de conductores

    describe('GET /api/mocks/drivers', function () {

        it('Debe generar repartidores ficticios correctamente', async function () {

            const response = await request(app)
                .get('/api/mocks/drivers?quantity=3');

            expect(response.status).to.equal(200);
            expect(response.body.status).to.equal('success');

            expect(response.body.payload)
                .to.be.an('array')
                .with.lengthOf(3);

            for (const driver of response.body.payload) {

                expect(driver).to.have.property('firstName');
                expect(driver).to.have.property('lastName');
                expect(driver).to.have.property('email');

                expect(driver.role)
                    .to.equal(USER_ROLES.DRIVER);

                expect(driver)
                    .not.to.have.property('password');
            }

            await expectEmptyDatabase();
        });

        it('Debe rechazar una cantidad invalida de repartidores', async function () {

            const response = await request(app)
                .get('/api/mocks/drivers?quantity=101');

            expectError(
                response,
                400,
                ERROR_CODES.INVALID_MOCK_QUANTITY
            );
        });
    });

    // Persistencia de mocks

    describe('POST /api/mocks/generate', function () {

        it('Debe generar y guardar datos ficticios en MongoDB', async function () {

            const result = await generateMocks(2, 2);

            expect(result).to.deep.equal({
                customers: 2,
                drivers: 2,
                orders: 2,
                deliveries: 2
            });

            expect(await User.countDocuments())
                .to.equal(4);

            expect(await Order.countDocuments())
                .to.equal(2);

            expect(await Delivery.countDocuments())
                .to.equal(2);

            const orders = await Order.find().lean();

            for (const order of orders) {

                expect(order.delivery)
                    .not.to.equal(null);
            }
        });

        it('Debe rechazar una cantidad invalida al generar mocks', async function () {

            const response = await request(app)
                .post('/api/mocks/generate')
                .send({
                    customers: -1,
                    drivers: 2
                });

            expectError(
                response,
                400,
                ERROR_CODES.INVALID_MOCK_QUANTITY
            );

            await expectEmptyDatabase();
        });

        it('Debe mantener la relacion bidireccional entre pedidos y envios', async function () {

            await generateMocks(3, 2);

            const orders = await Order.find().lean();

            expect(orders).to.have.lengthOf(3);

            for (const order of orders) {

                const delivery =
                    await Delivery.findById(
                        order.delivery
                    ).lean();

                expect(delivery).not.to.equal(null);

                expect(String(delivery.order))
                    .to.equal(String(order._id));

                expect(String(order.delivery))
                    .to.equal(String(delivery._id));
            }
        });

        it('Debe sincronizar los estados de pedidos y envios', async function () {

            await generateMocks(3, 2);

            const orders = await Order.find().lean();

            for (const order of orders) {

                const delivery =
                    await Delivery.findById(
                        order.delivery
                    ).lean();

                expect(order.status)
                    .to.equal(ORDER_STATUS.ASSIGNED);

                expect(delivery.status)
                    .to.equal(DELIVERY_STATUS.ASSIGNED);

                expect(delivery.priority)
                    .to.equal(DELIVERY_PRIORITY.NORMAL);
            }
        });

        it('Debe vincular clientes y conductores con sus roles correctos', async function () {

            await generateMocks(3, 2);

            const orders = await Order.find().lean();

            for (const order of orders) {

                const customer =
                    await User.findById(
                        order.customer
                    ).lean();

                const delivery =
                    await Delivery.findById(
                        order.delivery
                    ).lean();

                const driver =
                    await User.findById(
                        delivery.driver
                    ).lean();

                expect(customer).not.to.equal(null);
                expect(driver).not.to.equal(null);

                expect(customer.role)
                    .to.equal(USER_ROLES.CUSTOMER);

                expect(driver.role)
                    .to.equal(USER_ROLES.DRIVER);
            }
        });

        it('Debe generar codigos de tracking unicos', async function () {

            await generateMocks(4, 2);

            const deliveries =
                await Delivery.find().lean();

            expect(deliveries).to.have.lengthOf(4);

            const trackingCodes = deliveries.map(
                delivery => delivery.trackingCode
            );

            expect(new Set(trackingCodes).size)
                .to.equal(4);

            for (const code of trackingCodes) {

                expect(code).to.match(
                    /^SN-[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/
                );
            }
        });

        it('Debe generar un historial de tracking coherente', async function () {

            await generateMocks(2, 1);

            const deliveries =
                await Delivery.find().lean();

            for (const delivery of deliveries) {

                expect(delivery.trackingHistory)
                    .to.have.lengthOf(2);

                expect(delivery.trackingHistory[0].status)
                    .to.equal(DELIVERY_STATUS.PENDING);

                expect(delivery.trackingHistory[1].status)
                    .to.equal(DELIVERY_STATUS.ASSIGNED);

                expect(delivery.trackingHistory[0].description)
                    .to.equal('Envio creado');

                expect(delivery.trackingHistory[1].description)
                    .to.equal('Conductor asignado');

                expect(delivery.assignedAt)
                    .to.be.instanceOf(Date);

                expect(delivery.deliveredAt)
                    .to.equal(null);

                expect(delivery.proof)
                    .to.equal(null);

                expect(
                    delivery.trackingHistory[1]
                        .timestamp.getTime()
                ).to.equal(
                    delivery.assignedAt.getTime()
                );
            }
        });

        it('Debe permitir consultar el tracking de un envio generado por mocks', async function () {

            await generateMocks(1, 1);

            const delivery =
                await Delivery.findOne().lean();

            const response = await request(app)
                .get(
                    `/api/deliveries/tracking/${delivery.trackingCode}`
                );

            expect(response.status).to.equal(200);

            expect(response.body.payload.status)
                .to.equal(DELIVERY_STATUS.ASSIGNED);

            expect(response.body.payload.trackingHistory)
                .to.have.lengthOf(2);
        });

        it('Debe permitir iniciar el traslado de un envio generado por mocks', async function () {

            await generateMocks(1, 1);

            const delivery =
                await Delivery.findOne().lean();

            const response = await request(app)
                .patch(`/api/deliveries/${delivery._id}/status`)
                .send({
                    status: DELIVERY_STATUS.IN_TRANSIT
                });

            expect(response.status).to.equal(200);

            expect(response.body.payload.status)
                .to.equal(DELIVERY_STATUS.IN_TRANSIT);

            expect(response.body.payload.trackingHistory)
                .to.have.lengthOf(3);

            const order =
                await Order.findById(
                    delivery.order
                ).lean();

            expect(order.status)
                .to.equal(ORDER_STATUS.IN_TRANSIT);
        });

        it('Debe almacenar las contrasenas de mocks mediante bcrypt', async function () {

            await generateMocks(2, 2);

            const users = await User.find()
                .select('+password')
                .lean();

            expect(users).to.have.lengthOf(4);

            for (const user of users) {

                expect(user.password)
                    .to.match(
                        /^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/
                    );

                expect(bcrypt.getRounds(user.password))
                    .to.equal(10);
            }

            const passwords = users.map(
                user => user.password
            );

            expect(new Set(passwords).size)
                .to.equal(4);
        });

        it('Debe distribuir conductores entre multiples envios', async function () {

            await generateMocks(5, 2);

            const deliveries =
                await Delivery.find().lean();

            const assignments = {};

            for (const delivery of deliveries) {

                const driverId =
                    String(delivery.driver);

                assignments[driverId] =
                    (assignments[driverId] || 0) + 1;
            }

            expect(Object.keys(assignments))
                .to.have.lengthOf(2);

            expect(
                Object.values(assignments)
                    .sort((a, b) => a - b)
            ).to.deep.equal([2, 3]);
        });

        // Validaciones adicionales

        const invalidQuantities = [
            { label: 'nula', value: null },
            { label: 'array', value: [2] },
            { label: 'objeto', value: {} },
            { label: 'booleana', value: true },
            { label: 'decimal', value: 1.5 },
            { label: 'cero', value: 0 },
            { label: 'superior a 100', value: 101 },
            { label: 'cadena vacia', value: '' }
        ];

        for (const invalid of invalidQuantities) {

            it(`Debe rechazar una cantidad de clientes ${invalid.label}`, async function () {

                const response = await request(app)
                    .post('/api/mocks/generate')
                    .send({
                        customers: invalid.value,
                        drivers: 2
                    });

                expectError(
                    response,
                    400,
                    ERROR_CODES.INVALID_MOCK_QUANTITY
                );

                await expectEmptyDatabase();
            });
        }

        it('Debe rechazar una cantidad nula de conductores', async function () {

            const response = await request(app)
                .post('/api/mocks/generate')
                .send({
                    customers: 2,
                    drivers: null
                });

            expectError(
                response,
                400,
                ERROR_CODES.INVALID_MOCK_QUANTITY
            );

            await expectEmptyDatabase();
        });

        it('Debe utilizar las cantidades predeterminadas', async function () {

            const response = await request(app)
                .post('/api/mocks/generate')
                .send({});

            expect(response.status).to.equal(201);

            expect(response.body.payload)
                .to.deep.equal({
                    customers: 5,
                    drivers: 3,
                    orders: 5,
                    deliveries: 5
                });
        });

        it('Debe aceptar cantidades numericas expresadas como cadenas', async function () {

            const result = await generateMocks('2', '1');

            expect(result).to.deep.equal({
                customers: 2,
                drivers: 1,
                orders: 2,
                deliveries: 2
            });
        });

        // Compensacion ante fallos

        it('Debe eliminar los registros generados si falla la vinculacion', async function () {

            const originalLink =
                mocksRepository.linkOrderToDelivery;

            let attempts = 0;

            try {

                mocksRepository.linkOrderToDelivery =
                    async function (...args) {

                        attempts++;

                        if (attempts === 2) {

                            throw new Error(
                                'Fallo simulado de vinculacion'
                            );
                        }

                        return await originalLink.apply(
                            this,
                            args
                        );
                    };

                const response = await request(app)
                    .post('/api/mocks/generate')
                    .send({
                        customers: 2,
                        drivers: 1
                    });

                expectError(
                    response,
                    500,
                    ERROR_CODES.DATABASE_ERROR
                );

            } finally {

                mocksRepository.linkOrderToDelivery =
                    originalLink;
            }

            expect(attempts).to.equal(2);

            await expectEmptyDatabase();
        });
    });
});