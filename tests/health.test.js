
import { expect } from 'chai';
import request from 'supertest';
import mongoose from 'mongoose';

import app from '../src/app.js';
import logger from '../src/config/logger.config.js';

describe('ShipNow API - Health Check', function () {

    let originalDescriptor;

    beforeEach(function () {

        originalDescriptor = Object.getOwnPropertyDescriptor(
            mongoose.connection,
            'readyState'
        );
    });

    afterEach(function () {

        if (originalDescriptor) {

            Object.defineProperty(
                mongoose.connection,
                'readyState',
                originalDescriptor
            );

        } else {

            delete mongoose.connection.readyState;
        }
    });

    function simulateDatabaseState(state) {

        Object.defineProperty(
            mongoose.connection,
            'readyState',
            {
                configurable: true,
                get: () => state
            }
        );
    }

    const scenarios = [
        {
            state: 1,
            database: 'connected',
            statusCode: 200,
            status: 'ok'
        },
        {
            state: 0,
            database: 'disconnected',
            statusCode: 503,
            status: 'unavailable'
        },
        {
            state: 2,
            database: 'connecting',
            statusCode: 503,
            status: 'unavailable'
        },
        {
            state: 3,
            database: 'disconnecting',
            statusCode: 503,
            status: 'unavailable'
        },
        {
            state: 99,
            database: 'unknown',
            statusCode: 503,
            status: 'unavailable'
        }
    ];

    for (const scenario of scenarios) {

        it(`Debe responder HTTP ${scenario.statusCode} cuando MongoDB esta ${scenario.database}`, async function () {

            simulateDatabaseState(scenario.state);

            const response = await request(app)
                .get('/api/health');

            expect(response.status)
                .to.equal(scenario.statusCode);

            expect(response.body.status)
                .to.equal(scenario.status);

            expect(response.body.database)
                .to.equal(scenario.database);

            expect(response.body.environment)
                .to.equal('test');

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
    }

    it('Debe registrar HTTP 200 cuando MongoDB esta conectado', async function () {

        simulateDatabaseState(1);

        const messages = [];
        const originalHttp = logger.http;

        logger.http = (message) => {
            messages.push(String(message));
            return logger;
        };

        try {

            await request(app)
                .get('/api/health')
                .expect(200);

            expect(messages).to.have.lengthOf(1);

            expect(messages[0]).to.include('GET');
            expect(messages[0]).to.include('/api/health');
            expect(messages[0]).to.include('HTTP 200');

        } finally {

            logger.http = originalHttp;
        }
    });
});
