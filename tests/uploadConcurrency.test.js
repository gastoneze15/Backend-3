import { expect } from 'chai';
import request from 'supertest';
import http from 'node:http';

import app from '../src/app.js';
import usersService from '../src/services/usersService.js';
import deliveriesService from '../src/services/deliveriesService.js';

import {
    MAX_CONCURRENT_UPLOADS
} from '../src/config/multer.config.js';

const validId = '507f1f77bcf86cd799439011';

const validPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=',
    'base64'
);

const documentPath = `/api/users/${validId}/documents`;
const proofPath = `/api/deliveries/${validId}/proof`;

const waitFor = async (condition, timeout = 3000) => {

    const start = Date.now();

    while (!condition()) {

        if (Date.now() - start >= timeout) {
            throw new Error(
                'Tiempo de espera agotado'
            );
        }

        await new Promise(resolve => setTimeout(resolve, 20));
    }
};

describe('ShipNow API - Concurrencia de uploads', function () {

    this.timeout(15000);

    let originalUploadDocument;
    let originalUploadProof;
    let pendingUploads;
    let runningRequests;
    let server;

    beforeEach(async function () {

        pendingUploads = [];
        runningRequests = [];

        originalUploadDocument =
            usersService.uploadDocument;

        originalUploadProof =
            deliveriesService.uploadProof;

        const simulatedUpload = () => {

            return new Promise((resolve, reject) => {

                pendingUploads.push({
                    resolve,
                    reject
                });
            });
        };

        usersService.uploadDocument = simulatedUpload;
        deliveriesService.uploadProof = simulatedUpload;

        server = http.createServer(app);

        await new Promise(resolve => {
            server.listen(0, '127.0.0.1', resolve);
        });
    });

    afterEach(async function () {

        try {

            for (const upload of pendingUploads) {
                upload.resolve({ _id: validId });
            }

            await Promise.allSettled(runningRequests);

        } finally {

            usersService.uploadDocument =
                originalUploadDocument;

            deliveriesService.uploadProof =
                originalUploadProof;

            await new Promise(resolve => {
                server.close(resolve);
                server.closeAllConnections();
            });
        }
    });

    function startUpload(type = 'document') {

        const endpoint =
            type === 'proof' ? proofPath : documentPath;

        let uploadRequest = request(server)
            .post(endpoint);

        if (type === 'document') {
            uploadRequest = uploadRequest.field(
                'documentType',
                'user_document'
            );
        }

        uploadRequest = uploadRequest.attach(
            'file',
            validPng,
            {
                filename: 'archivo.png',
                contentType: 'image/png'
            }
        );

        const promise = uploadRequest
            .timeout({ deadline: 10000 })
            .then(response => response);

        // Evitar rechazos sin manejar durante el test
        promise.catch(() => {});

        runningRequests.push(promise);

        return promise;
    }

    async function fillCapacity() {

        for (let i = 0; i < MAX_CONCURRENT_UPLOADS; i++) {

            startUpload(
                i % 2 === 0 ? 'document' : 'proof'
            );
        }

        await waitFor(
            () => pendingUploads.length === MAX_CONCURRENT_UPLOADS
        );
    }

    it('Debe admitir el máximo de cargas simultáneas', async function () {

        await fillCapacity();

        expect(pendingUploads.length)
            .to.equal(MAX_CONCURRENT_UPLOADS);

        for (const upload of pendingUploads) {
            upload.resolve({ _id: validId });
        }

        const responses = await Promise.all(
            runningRequests
        );

        for (const response of responses) {
            expect(response.status).to.equal(201);
        }
    });

    it('Debe rechazar cargas adicionales con HTTP 503', async function () {

        await fillCapacity();

        const response = await startUpload();

        expect(response.status).to.equal(503);

        expect(response.body.status)
            .to.equal('error');

        expect(response.body.code)
            .to.equal('UPLOAD_BUSY');

        expect(pendingUploads.length)
            .to.equal(MAX_CONCURRENT_UPLOADS);
    });

    it('Debe compartir el límite entre documentos y comprobantes', async function () {

        await fillCapacity();

        const documentResponse = await startUpload(
            'document'
        );

        const proofResponse = await startUpload(
            'proof'
        );

        expect(documentResponse.status)
            .to.equal(503);

        expect(proofResponse.status)
            .to.equal(503);

        expect(documentResponse.body.code)
            .to.equal('UPLOAD_BUSY');

        expect(proofResponse.body.code)
            .to.equal('UPLOAD_BUSY');
    });

    it('Debe recuperar capacidad después de finalizar una carga', async function () {

        await fillCapacity();

        const completedRequest = Promise.race(
            runningRequests
        );

        pendingUploads[0].resolve({
            _id: validId
        });

        const completedResponse =
            await completedRequest;

        expect(completedResponse.status)
            .to.equal(201);

        const newRequest = startUpload();

        await waitFor(
            () => pendingUploads.length === MAX_CONCURRENT_UPLOADS + 1
        );

        pendingUploads[MAX_CONCURRENT_UPLOADS]
            .resolve({ _id: validId });

        const response = await newRequest;

        expect(response.status).to.equal(201);
    });

    it('Debe recuperar capacidad después de un error del servicio', async function () {

        await fillCapacity();

        const failedRequest = Promise.race(
            runningRequests
        );

        pendingUploads[0].reject(
            new Error('Error simulado del servicio')
        );

        const failedResponse = await failedRequest;

        expect(failedResponse.status)
            .to.equal(500);

        const newRequest = startUpload();

        await waitFor(
            () => pendingUploads.length === MAX_CONCURRENT_UPLOADS + 1
        );

        pendingUploads[MAX_CONCURRENT_UPLOADS]
            .resolve({ _id: validId });

        const response = await newRequest;

        expect(response.status).to.equal(201);
    });

    it('Debe liberar capacidad después de archivos inválidos', async function () {

        for (let i = 0; i < MAX_CONCURRENT_UPLOADS + 2; i++) {

            const response = await request(server)
                .post(documentPath)
                .field('documentType', 'user_document')
                .attach('file', Buffer.from('PNG falso'), {
                    filename: 'falso.png',
                    contentType: 'image/png'
                });

            expect(response.status).to.equal(415);

            expect(response.body.code)
                .to.equal('INVALID_FILE_TYPE');
        }

        await fillCapacity();

        expect(pendingUploads.length)
            .to.equal(MAX_CONCURRENT_UPLOADS);
    });
    it('Debe recuperar capacidad después de interrumpir la recepción', async function () {

        const boundary = 'shipnow-test-boundary';

        const client = http.request({
            hostname: '127.0.0.1',
            port: server.address().port,
            path: documentPath,
            method: 'POST',
            headers: {
                'Content-Type':
                    `multipart/form-data; boundary=${boundary}`,
                'Content-Length': 100000
            }
        });

        client.on('error', () => {});

        try {

            client.write(
                `--${boundary}\r\n` +
                'Content-Disposition: form-data; ' +
                'name="file"; filename="archivo.png"\r\n' +
                'Content-Type: image/png\r\n\r\n'
            );

            client.write(validPng);

            await new Promise(resolve =>
                setTimeout(resolve, 100)
            );

            for (let i = 0; i < MAX_CONCURRENT_UPLOADS - 1; i++) {
                startUpload();
            }

            await waitFor(
                () => pendingUploads.length ===
                    MAX_CONCURRENT_UPLOADS - 1
            );

            const busyResponse = await startUpload();

            expect(busyResponse.status).to.equal(503);
            expect(busyResponse.body.code)
                .to.equal('UPLOAD_BUSY');

            client.destroy();

            let recovered = false;
            const deadline = Date.now() + 3000;

            while (!recovered && Date.now() < deadline) {

                const previousCount = pendingUploads.length;
                const attempt = startUpload();

                const result = await Promise.race([
                    attempt,
                    waitFor(
                        () => pendingUploads.length > previousCount,
                        1000
                    ).then(() => null).catch(() => null)
                ]);

                if (pendingUploads.length > previousCount) {

                    pendingUploads[previousCount]
                        .resolve({ _id: validId });

                    const response = await attempt;

                    expect(response.status).to.equal(201);

                    recovered = true;

                } else {

                    expect(result?.status).to.equal(503);

                    await new Promise(resolve =>
                        setTimeout(resolve, 50)
                    );
                }
            }

            expect(recovered).to.equal(true);

        } finally {

            client.destroy();
        }
    });

    it('Debe conservar capacidad mientras procesa un archivo de un cliente desconectado', async function () {

        const boundary = 'shipnow-complete-boundary';

        const body = Buffer.concat([
            Buffer.from(
                `--${boundary}\r\n` +
                'Content-Disposition: form-data; ' +
                'name="documentType"\r\n\r\n' +
                'user_document\r\n' +
                `--${boundary}\r\n` +
                'Content-Disposition: form-data; ' +
                'name="file"; filename="archivo.png"\r\n' +
                'Content-Type: image/png\r\n\r\n'
            ),
            validPng,
            Buffer.from(`\r\n--${boundary}--\r\n`)
        ]);

        const client = http.request({
            hostname: '127.0.0.1',
            port: server.address().port,
            path: documentPath,
            method: 'POST',
            headers: {
                'Content-Type':
                    `multipart/form-data; boundary=${boundary}`,
                'Content-Length': body.length
            }
        });

        client.on('error', () => {});

        try {

            client.end(body);

            await waitFor(
                () => pendingUploads.length === 1
            );

            for (let i = 0; i < MAX_CONCURRENT_UPLOADS - 1; i++) {
                startUpload();
            }

            await waitFor(
                () => pendingUploads.length ===
                    MAX_CONCURRENT_UPLOADS
            );

            client.destroy();

            await new Promise(resolve =>
                setTimeout(resolve, 100)
            );

            const busyResponse = await startUpload();

            expect(busyResponse.status).to.equal(503);

            expect(busyResponse.body.code)
                .to.equal('UPLOAD_BUSY');

            pendingUploads[0].resolve({
                _id: validId
            });

            await new Promise(resolve =>
                setImmediate(resolve)
            );

            const newRequest = startUpload();

            await waitFor(
                () => pendingUploads.length ===
                    MAX_CONCURRENT_UPLOADS + 1
            );

            pendingUploads[MAX_CONCURRENT_UPLOADS]
                .resolve({ _id: validId });

            const response = await newRequest;

            expect(response.status).to.equal(201);

        } finally {

            client.destroy();
        }
    });

});