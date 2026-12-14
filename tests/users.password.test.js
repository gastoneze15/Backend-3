import { expect } from 'chai';
import request from 'supertest';
import bcrypt from 'bcryptjs';

import app from '../src/app.js';
import User from '../src/models/user.model.js';
import { USER_ROLES } from '../src/constants/index.js';
import { ERROR_CODES } from '../src/errors/errorDictionary.js';

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from './helpers/testDb.js';

describe('ShipNow API - Password Security', function () {

    const originalPassword = 'Test123456';

    const buildUser = (overrides = {}) => ({
        firstName: 'Usuario',
        lastName: 'Password Test',
        email: 'password.testing@shipnow.com',
        password: originalPassword,
        role: USER_ROLES.CUSTOMER,
        ...overrides
    });

    const createUser = async function () {
        const response = await request(app)
            .post('/api/users')
            .send(buildUser());

        expect(response.status).to.equal(201);

        return response.body.payload;
    };

    const getStoredUser = async function (id) {
        const user = await User.findById(id)
            .select('+password')
            .lean();

        expect(user).not.to.equal(null);

        return user;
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

    describe('Hashing de contraseñas', function () {

        it('Debe almacenar la contraseña mediante bcrypt', async function () {

            const user = await createUser();

            const storedUser = await getStoredUser(user._id);

            expect(storedUser.password).to.be.a('string');

            expect(storedUser.password)
                .not.to.equal(originalPassword);

            expect(
                await bcrypt.compare(
                    originalPassword,
                    storedUser.password
                )
            ).to.equal(true);

            expect(
                bcrypt.getRounds(storedUser.password)
            ).to.equal(10);

            expect(user)
                .not.to.have.property('password');
        });

        it('Debe actualizar la contraseña mediante un nuevo hash', async function () {

            const user = await createUser();

            const previousUser = await getStoredUser(user._id);

            const newPassword = 'NuevaPassword2026';

            const response = await request(app)
                .put(`/api/users/${user._id}`)
                .send({
                    password: newPassword
                });

            expect(response.status).to.equal(200);

            expect(response.body.payload)
                .not.to.have.property('password');

            const updatedUser = await getStoredUser(user._id);

            expect(updatedUser.password)
                .not.to.equal(newPassword);

            expect(updatedUser.password)
                .not.to.equal(previousUser.password);

            expect(
                await bcrypt.compare(
                    newPassword,
                    updatedUser.password
                )
            ).to.equal(true);

            expect(
                await bcrypt.compare(
                    originalPassword,
                    updatedUser.password
                )
            ).to.equal(false);
        });

        it('Debe conservar el hash al actualizar otros datos', async function () {

            const user = await createUser();

            const previousUser = await getStoredUser(user._id);

            const response = await request(app)
                .put(`/api/users/${user._id}`)
                .send({
                    lastName: 'Actualizado'
                });

            expect(response.status).to.equal(200);

            const updatedUser = await getStoredUser(user._id);

            expect(updatedUser.lastName)
                .to.equal('Actualizado');

            expect(updatedUser.password)
                .to.equal(previousUser.password);
        });

        it('Debe generar hashes diferentes para contraseñas iguales', async function () {

            const firstUser = await createUser();

            const response = await request(app)
                .post('/api/users')
                .send(buildUser({
                    email: 'second.password@shipnow.com'
                }));

            expect(response.status).to.equal(201);

            const secondUser = response.body.payload;

            const firstStoredUser =
                await getStoredUser(firstUser._id);

            const secondStoredUser =
                await getStoredUser(secondUser._id);

            expect(firstStoredUser.password)
                .not.to.equal(secondStoredUser.password);

            expect(
                await bcrypt.compare(
                    originalPassword,
                    firstStoredUser.password
                )
            ).to.equal(true);

            expect(
                await bcrypt.compare(
                    originalPassword,
                    secondStoredUser.password
                )
            ).to.equal(true);
        });
    });

    describe('Validación de contraseñas', function () {

        const invalidPasswords = [
            { label: 'vacía', value: '' },
            { label: 'solo espacios', value: '   ' },
            { label: 'numérica', value: 123456 },
            { label: 'nula', value: null },
            { label: 'mayor a 72 bytes', value: 'a'.repeat(73) },
            { label: 'multibyte mayor a 72 bytes', value: 'á'.repeat(37) }
        ];

        for (const { label, value } of invalidPasswords) {

            it(`Debe rechazar una contraseña ${label} al crear`, async function () {

                const response = await request(app)
                    .post('/api/users')
                    .send(buildUser({
                        password: value
                    }));

                expect(response.status).to.equal(400);

                expect(response.body.status)
                    .to.equal('error');

                expect(response.body.code)
                    .to.equal(ERROR_CODES.INVALID_USER_DATA);

                expect(await User.countDocuments())
                    .to.equal(0);
            });

            it(`Debe rechazar una contraseña ${label} al actualizar`, async function () {

                const user = await createUser();

                const previousUser =
                    await getStoredUser(user._id);

                const response = await request(app)
                    .put(`/api/users/${user._id}`)
                    .send({
                        password: value
                    });

                expect(response.status).to.equal(400);

                expect(response.body.status)
                    .to.equal('error');

                expect(response.body.code)
                    .to.equal(ERROR_CODES.INVALID_USER_DATA);

                const storedUser =
                    await getStoredUser(user._id);

                expect(storedUser.password)
                    .to.equal(previousUser.password);
            });
        }

        it('Debe rechazar la creación sin contraseña', async function () {

            const user = buildUser();

            delete user.password;

            const response = await request(app)
                .post('/api/users')
                .send(user);

            expect(response.status).to.equal(400);

            expect(response.body.code)
                .to.equal(ERROR_CODES.INVALID_USER_DATA);

            expect(await User.countDocuments())
                .to.equal(0);
        });

        it('Debe aceptar una contraseña de exactamente 72 bytes', async function () {

            const password = 'a'.repeat(72);

            const response = await request(app)
                .post('/api/users')
                .send(buildUser({
                    password
                }));

            expect(response.status).to.equal(201);

            const storedUser = await getStoredUser(
                response.body.payload._id
            );

            expect(
                await bcrypt.compare(
                    password,
                    storedUser.password
                )
            ).to.equal(true);
        });
    });
});