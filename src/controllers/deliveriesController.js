import deliveriesService from '../services/deliveriesService.js';

class DeliveriesController {

    // Listado paginado y filtrado
    async findAll(req, res, next) {
        try {

            const { deliveries, pagination } =
                await deliveriesService.findAll(req.query);

            return res.status(200).json({
                status: 'success',
                payload: deliveries,
                pagination
            });

        } catch (error) {
            next(error);
        }
    }

    // Buscar envio por ID
    async findById(req, res, next) {
        try {

            const delivery =
                await deliveriesService.findById(req.params.id);

            return res.status(200).json({
                status: 'success',
                payload: delivery
            });

        } catch (error) {
            next(error);
        }
    }

    // Crear envio
    async create(req, res, next) {
        try {

            const delivery =
                await deliveriesService.create(req.body);

            return res.status(201).json({
                status: 'success',
                message: 'Envio creado correctamente',
                payload: delivery
            });

        } catch (error) {
            next(error);
        }
    }

    // Actualizar datos del envio
    async update(req, res, next) {
        try {

            const delivery = await deliveriesService.update(
                req.params.id,
                req.body
            );

            return res.status(200).json({
                status: 'success',
                message: 'Envio actualizado correctamente',
                payload: delivery
            });

        } catch (error) {
            next(error);
        }
    }

    // Asignar conductor
    async assignDriver(req, res, next) {
        try {

            const delivery = await deliveriesService.assignDriver(
                req.params.id,
                req.body?.driver
            );

            return res.status(200).json({
                status: 'success',
                message: 'Conductor asignado correctamente',
                payload: delivery
            });

        } catch (error) {
            next(error);
        }
    }

    // Actualizar estado del envio
    async updateStatus(req, res, next) {
        try {

            const delivery = await deliveriesService.updateStatus(
                req.params.id,
                req.body?.status
            );

            return res.status(200).json({
                status: 'success',
                message: 'Estado del envio actualizado correctamente',
                payload: delivery
            });

        } catch (error) {
            next(error);
        }
    }

    // Eliminar envio
    async delete(req, res, next) {
        try {

            await deliveriesService.delete(req.params.id);

            return res.status(200).json({
                status: 'success',
                message: 'Envio eliminado correctamente'
            });

        } catch (error) {
            next(error);
        }
    }

    // Consultar seguimiento
    async findByTrackingCode(req, res, next) {
        try {

            const tracking =
                await deliveriesService.findByTrackingCode(
                    req.params.code
                );

            return res.status(200).json({
                status: 'success',
                payload: tracking
            });

        } catch (error) {
            next(error);
        }
    }

    async uploadProof(req, res, next) {
        try {

            const updatedDelivery = await deliveriesService.uploadProof(
                req.params.id,
                req.file
            );

            if (res.destroyed) {
                return;
            }

            return res.status(201).json({
                status: 'success',
                message: 'Comprobante de entrega cargado correctamente',
                payload: updatedDelivery
            });

        } catch (error) {

            if (!res.destroyed) {
                next(error);
            }

        } finally {

            req.releaseUpload?.();
        }
    }
}

export default new DeliveriesController();