
import { expect } from 'chai';
import request from 'supertest';

import app from '../src/app.js';
import logger from '../src/config/logger.config.js';

describe('HTTP Logger Middleware', () => {
    let messages;
    let originalHttp;

    beforeEach(() => {
        messages = [];
        originalHttp = logger.http;

        logger.http = (message) => {
            messages.push(String(message));
            return logger;
        };
    });

    afterEach(() => {
        logger.http = originalHttp;
    });

    it('Debe registrar una solicitud con error de validacion', async () => {
        await request(app)
            .get('/api/users?page=0')
            .expect(400);

        expect(messages).to.have.lengthOf(1);

        expect(messages[0]).to.include('GET');
        expect(messages[0]).to.include('/api/users');
        expect(messages[0]).to.include('HTTP 400');
    });

    it('Debe registrar un servicio no disponible', async () => {
        await request(app)
            .get('/api/health')
            .expect(503);

        expect(messages).to.have.lengthOf(1);

        expect(messages[0]).to.include('GET');
        expect(messages[0]).to.include('/api/health');
        expect(messages[0]).to.include('HTTP 503');
    });

    it('Debe registrar el tiempo de respuesta', async () => {
        await request(app)
            .get('/api/health')
            .expect(503);

        expect(messages[0]).to.match(/\d+\.\d{2} ms$/);
    });

    it('No debe registrar parametros de consulta', async () => {
        await request(app)
            .get('/api/health?token=SECRETO_TEST_123')
            .expect(503);

        expect(messages[0]).not.to.include('SECRETO_TEST_123');
        expect(messages[0]).not.to.include('token=');
    });

    it('No debe registrar rutas desconocidas completas', async () => {
        await request(app)
            .get('/ruta-privada-SECRETO_TEST_456')
            .expect(404);

        expect(messages[0]).to.include('HTTP 404');

        expect(messages[0]).to.include(
            'recurso-no-identificado'
        );

        expect(messages[0]).not.to.include('SECRETO_TEST_456');
    });

    it('No debe registrar identificadores de la URL', async () => {
        const privateId = 'IDENTIFICADOR_PRIVADO_TEST';

        await request(app)
            .get(`/api/users/${privateId}`)
            .expect(400);

        expect(messages[0]).to.include('/api/users');
        expect(messages[0]).to.include('/:id');
        expect(messages[0]).to.include('HTTP 400');
        expect(messages[0]).not.to.include(privateId);
    });

    it('No debe registrar el contenido del cuerpo JSON', async () => {
        await request(app)
            .post('/api/users')
            .set('Content-Type', 'application/json')
            .send('{"password":"CLAVE_PRIVADA_TEST",}')
            .expect(400);

        expect(messages[0]).to.include('POST');
        expect(messages[0]).to.include('HTTP 400');
        expect(messages[0]).not.to.include('CLAVE_PRIVADA_TEST');
        expect(messages[0]).not.to.include('password');
    });
});
