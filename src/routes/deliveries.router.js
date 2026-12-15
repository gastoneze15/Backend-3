import { Router } from 'express';
import deliveriesController from '../controllers/deliveriesController.js';
import { uploadSingleFile } from '../middlewares/upload.middleware.js';

const router = Router();

// Listar envios
router.get('/', (req, res, next) => {
    deliveriesController.findAll(req, res, next);
});

// Consultar seguimiento
router.get('/tracking/:code', (req, res, next) => {
    deliveriesController.findByTrackingCode(req, res, next);
});

// Buscar envio por ID
router.get('/:id', (req, res, next) => {
    deliveriesController.findById(req, res, next);
});

// Crear envio
router.post('/', (req, res, next) => {
    deliveriesController.create(req, res, next);
});

// Actualizar envio
router.put('/:id', (req, res, next) => {
    deliveriesController.update(req, res, next);
});

// Asignar conductor
router.patch('/:id/driver', (req, res, next) => {
    deliveriesController.assignDriver(req, res, next);
});

// Actualizar estado
router.patch('/:id/status', (req, res, next) => {
    deliveriesController.updateStatus(req, res, next);
});

// Eliminar envio
router.delete('/:id', (req, res, next) => {
    deliveriesController.delete(req, res, next);
});

// Cargar comprobante de entrega - Modulo 7
router.post(
    '/:id/proof',
    uploadSingleFile,
    (req, res, next) => {
        deliveriesController.uploadProof(req, res, next);
    }
);

export default router;