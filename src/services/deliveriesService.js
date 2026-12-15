import mongoose from 'mongoose';

import {
    DOCUMENT_TYPES,
    DELIVERY_STATUS,
    DELIVERY_PRIORITY,
    DELIVERY_STATUS_TRANSITIONS,
    DELIVERY_ORDER_STATUS_MAP,
    ORDER_STATUS,
    USER_ROLES
} from '../constants/index.js';

import deliveryRepository from '../repositories/delivery.repository.js';
import orderRepository from '../repositories/order.repository.js';
import userRepository from '../repositories/user.repository.js';
import filesService from './filesService.js';

import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';
import logger from '../config/logger.config.js';
import { getPagination, buildPagination } from '../utils/pagination.js';

class DeliveriesService {

        // Validar identificadores
    validateId(id) {

        if (!mongoose.isObjectIdOrHexString(id)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_ID
            );
        }
    }

    // Validar conductor
    async validateDriver(driverId) {

        if (!mongoose.isObjectIdOrHexString(driverId)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DRIVER
            );
        }

        const driverExists =
            await userRepository.existsByIdAndRole(
                driverId,
                USER_ROLES.DRIVER
            );

        if (!driverExists) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DRIVER
            );
        }
    }

    // Validar prioridad
    validatePriority(priority) {

        if (!Object.values(DELIVERY_PRIORITY).includes(priority)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_DATA,
                'La prioridad del envio no es valida'
            );
        }
    }

    // Validar campos permitidos
    validateDeliveryData(data, allowedFields) {

        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_DATA
            );
        }

        const invalidFields = Object.keys(data).filter(
            (field) => !allowedFields.includes(field)
        );

        if (invalidFields.length > 0) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_DATA,
                {
                    invalidFields
                }
            );
        }
    }

    async create(deliveryData) {

        this.validateDeliveryData(
            deliveryData,
            ['order', 'priority']
        );

        const {
            order: orderId,
            priority = DELIVERY_PRIORITY.NORMAL
        } = deliveryData;

        this.validateId(orderId);
        this.validatePriority(priority);

        const order = await orderRepository.findRawById(orderId);

        if (!order) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        const existingDelivery =
            await deliveryRepository.findByOrder(orderId);

        if (order.delivery || existingDelivery) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_ALREADY_EXISTS
            );
        }

        if (order.status !== ORDER_STATUS.CREATED) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_AVAILABLE
            );
        }

        const deliveryId = new mongoose.Types.ObjectId();

        const linkedOrder = await orderRepository.attachDelivery(
            orderId,
            deliveryId
        );

        if (!linkedOrder) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        try {

            await deliveryRepository.create({
                _id: deliveryId,
                order: orderId,
                priority,
                status: DELIVERY_STATUS.PENDING,
                trackingHistory: [
                    {
                        status: DELIVERY_STATUS.PENDING,
                        timestamp: new Date(),
                        description: 'Envio creado'
                    }
                ]
            });

        } catch (error) {

            try {

                const persistedDelivery =
                    await deliveryRepository.findById(deliveryId);

                if (!persistedDelivery) {

                    const detachedOrder =
                        await orderRepository.detachDelivery(
                            orderId,
                            deliveryId
                        );

                    if (!detachedOrder) {
                        logger.error(
                            `No se pudo desvincular el pedido ${orderId}`
                        );
                    }
                }

            } catch (rollbackError) {

                logger.error(
                    `Error al compensar la creacion del envio ${deliveryId}: ${rollbackError.message}`
                );
            }

            if (error.code === 11000 && error.keyPattern?.order) {
                throw CustomError.create(
                    ERROR_CODES.DELIVERY_ALREADY_EXISTS
                );
            }

            throw error;
        }

        return await this.findById(deliveryId);
    }

        // Actualizar datos generales del envio
    async update(id, deliveryData) {

        this.validateId(id);

        this.validateDeliveryData(
            deliveryData,
            ['priority']
        );

        if (Object.keys(deliveryData).length === 0) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_DATA
            );
        }

        const delivery = await this.findById(id);

        // No modificar envios entregados
        if (delivery.status === DELIVERY_STATUS.DELIVERED) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        }

        const updatedData = {};

        if (deliveryData.priority !== undefined) {

            this.validatePriority(deliveryData.priority);

            updatedData.priority = deliveryData.priority;
        }

        // Actualizacion condicionada al estado actual
        const updatedDelivery = await deliveryRepository.update(
            id,
            updatedData,
            {
                status: delivery.status
            }
        );

        if (!updatedDelivery) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        return updatedDelivery;
    }

    // Asignar conductor a un envio
    async assignDriver(id, driverId) {

        this.validateId(id);

        await this.validateDriver(driverId);

        const delivery = await this.findById(id);

        // Solo se pueden asignar envios pendientes
        if (delivery.status !== DELIVERY_STATUS.PENDING) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        }

        const orderId = delivery.order?._id;

        if (!orderId) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        const assignedAt = new Date();

        // Sincronizar primero el estado del pedido
        const updatedOrder =
            await orderRepository.syncDeliveryStatus(
                orderId,
                id,
                ORDER_STATUS.CREATED,
                ORDER_STATUS.ASSIGNED
            );

        if (!updatedOrder) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        try {

            const updatedDelivery =
                await deliveryRepository.updateStatus(
                    id,
                    DELIVERY_STATUS.PENDING,
                    {
                        driver: driverId,
                        status: DELIVERY_STATUS.ASSIGNED,
                        assignedAt
                    },
                    {
                        status: DELIVERY_STATUS.ASSIGNED,
                        timestamp: assignedAt,
                        description: 'Conductor asignado'
                    },
                    {
                        driver: null
                    }
                );

            if (!updatedDelivery) {
                throw CustomError.create(
                    ERROR_CODES.DELIVERY_STATE_CONFLICT
                );
            }

            return updatedDelivery;

        } catch (error) {

            // Compensar el cambio si el envio sigue pendiente
            try {

                const currentDelivery =
                    await deliveryRepository.findById(id);

                if (
                    currentDelivery &&
                    currentDelivery.status === DELIVERY_STATUS.PENDING
                ) {

                    const restoredOrder =
                        await orderRepository.syncDeliveryStatus(
                            orderId,
                            id,
                            ORDER_STATUS.ASSIGNED,
                            ORDER_STATUS.CREATED
                        );

                    if (!restoredOrder) {
                        logger.error(
                            `No se pudo restaurar el estado del pedido ${orderId}`
                        );
                    }
                }

            } catch (rollbackError) {

                logger.error(
                    `Error al compensar la asignacion del envio ${id}: ${rollbackError.message}`
                );
            }

            throw error;
        }
    }

    // Actualizar estado del envio
    async updateStatus(id, status) {

        this.validateId(id);

        // Validar estado solicitado
        if (!Object.values(DELIVERY_STATUS).includes(status)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_STATUS
            );
        }

        const delivery = await this.findById(id);

        const currentStatus = delivery.status;

        // Verificar transicion permitida
        const allowedTransitions =
            DELIVERY_STATUS_TRANSITIONS[currentStatus] || [];

        if (!allowedTransitions.includes(status)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        }

        // La asignacion debe realizarse mediante assignDriver
        if (status === DELIVERY_STATUS.ASSIGNED) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_TRANSITION
            );
        }

        // Verificar conductor asignado
        if (!delivery.driver?._id) {
            throw CustomError.create(
                ERROR_CODES.DRIVER_REQUIRED
            );
        }

        await this.validateDriver(delivery.driver._id);

        const orderId = delivery.order?._id;

        if (!orderId) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        const currentOrderStatus =
            DELIVERY_ORDER_STATUS_MAP[currentStatus];

        const newOrderStatus =
            DELIVERY_ORDER_STATUS_MAP[status];

        const timestamp = new Date();

        const updatedData = {
            status
        };

        let description = '';

        if (status === DELIVERY_STATUS.IN_TRANSIT) {
            description = 'Envio en camino';
        }

        if (status === DELIVERY_STATUS.DELIVERED) {

            updatedData.deliveredAt = timestamp;

            description = 'Envio entregado';
        }

        // Sincronizar estado del pedido
        const updatedOrder =
            await orderRepository.syncDeliveryStatus(
                orderId,
                id,
                currentOrderStatus,
                newOrderStatus
            );

        if (!updatedOrder) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        try {

            // Actualizar envio y registrar evento
            const updatedDelivery =
                await deliveryRepository.updateStatus(
                    id,
                    currentStatus,
                    updatedData,
                    {
                        status,
                        timestamp,
                        description
                    },
                    {
                        driver: delivery.driver._id
                    }
                );

            if (!updatedDelivery) {
                throw CustomError.create(
                    ERROR_CODES.DELIVERY_STATE_CONFLICT
                );
            }

            return updatedDelivery;

        } catch (error) {

            // Compensar cambio de estado ante errores
            try {

                const currentDelivery =
                    await deliveryRepository.findById(id);

                if (
                    currentDelivery &&
                    currentDelivery.status === currentStatus
                ) {

                    const restoredOrder =
                        await orderRepository.syncDeliveryStatus(
                            orderId,
                            id,
                            newOrderStatus,
                            currentOrderStatus
                        );

                    if (!restoredOrder) {
                        logger.error(
                            `No se pudo restaurar el estado del pedido ${orderId}`
                        );
                    }
                }

            } catch (rollbackError) {

                logger.error(
                    `Error al compensar el estado del envio ${id}: ${rollbackError.message}`
                );
            }

            throw error;
        }
    }

    // Eliminar un envio pendiente
    async delete(id) {

        this.validateId(id);

        const delivery = await this.findById(id);

        if (
            delivery.status !== DELIVERY_STATUS.PENDING ||
            delivery.driver ||
            delivery.proof
        ) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_DELETE_FORBIDDEN
            );
        }

        const orderId = delivery.order?._id;

        if (!orderId) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        const order = await orderRepository.findRawById(orderId);

        if (!order) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        if (
            String(order.delivery) !== String(delivery._id) ||
            order.status !== ORDER_STATUS.CREATED
        ) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        // Desvincular el envio del pedido
        const detachedOrder =
            await orderRepository.detachDelivery(
                orderId,
                id
            );

        if (!detachedOrder) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        try {

            const deletedDelivery =
                await deliveryRepository.delete(id);

            if (!deletedDelivery) {
                throw CustomError.create(
                    ERROR_CODES.DELIVERY_STATE_CONFLICT
                );
            }

            return deletedDelivery;

        } catch (error) {

            // Restaurar la relacion si el envio sigue existiendo
            try {

                const currentDelivery =
                    await deliveryRepository.findById(id);

                if (currentDelivery) {

                    const restoredOrder =
                        await orderRepository.attachDelivery(
                            orderId,
                            id
                        );

                    if (!restoredOrder) {
                        logger.error(
                            `No se pudo restaurar la relacion del pedido ${orderId}`
                        );
                    }
                }

            } catch (rollbackError) {

                logger.error(
                    `Error al compensar la eliminacion del envio ${id}: ${rollbackError.message}`
                );
            }

            throw error;
        }
    }
    // Consultar seguimiento mediante codigo de tracking
    async findByTrackingCode(trackingCode) {

        if (
            typeof trackingCode !== 'string' ||
            !trackingCode.trim()
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_DATA
            );
        }

        const normalizedCode =
            trackingCode.trim().toUpperCase();

        // Validar formato del codigo de seguimiento
        const trackingPattern =
            /^SN-[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;

        if (!trackingPattern.test(normalizedCode)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DELIVERY_DATA,
                'El formato del codigo de seguimiento no es valido'
            );
        }

        const delivery =
            await deliveryRepository.findByTrackingCode(
                normalizedCode
            );

        if (!delivery) {
            throw CustomError.create(
                ERROR_CODES.TRACKING_NOT_FOUND
            );
        }

        // Devolver solamente informacion de seguimiento
        return {
            trackingCode: delivery.trackingCode,
            status: delivery.status,
            trackingHistory: delivery.trackingHistory || [],
            createdAt: delivery.createdAt,
            assignedAt: delivery.assignedAt,
            deliveredAt: delivery.deliveredAt,
            updatedAt: delivery.updatedAt
        };
    }

    async findAll(query = {}) {

        const { page, limit, skip } = getPagination(query);

        const filter = {};

        if (query.status !== undefined) {
            if (!Object.values(DELIVERY_STATUS).includes(query.status)) {
                throw CustomError.create(
                    ERROR_CODES.INVALID_DATA
                );
            }

            filter.status = query.status;
        }

        const { deliveries, total } =
            await deliveryRepository.findAll({
                skip,
                limit,
                filter
            });

        return {
            deliveries,
            pagination: buildPagination(total, page, limit)
        };
    }

    async findById(id) {

        if (!mongoose.isObjectIdOrHexString(id)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_ID
            );
        }

        const delivery = await deliveryRepository.findById(id);

        if (!delivery) {
            throw CustomError.create(
                ERROR_CODES.DELIVERY_NOT_FOUND
            );
        }

        return delivery;
    }

    // Cargar comprobante de entrega - Modulo 7
    async uploadProof(id, file) {

        if (!mongoose.isObjectIdOrHexString(id)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_ID
            );
        }

        if (!file) {
            throw CustomError.create(
                ERROR_CODES.FILE_REQUIRED
            );
        }

        const delivery = await this.findById(id);

        if (delivery.proof) {
            throw CustomError.create(
                ERROR_CODES.PROOF_ALREADY_EXISTS
            );
        }

        const metadata = await filesService.saveFile(
            file,
            DOCUMENT_TYPES.DELIVERY_PROOF
        );

        let updatedDelivery;

        try {

            updatedDelivery = await deliveryRepository.addProof(
                id,
                metadata
            );

            if (!updatedDelivery) {

                const currentDelivery =
                    await deliveryRepository.findById(id);

                if (!currentDelivery) {
                    throw CustomError.create(
                        ERROR_CODES.DELIVERY_NOT_FOUND
                    );
                }

                throw CustomError.create(
                    ERROR_CODES.PROOF_ALREADY_EXISTS
                );
            }

        } catch (error) {

            await filesService.deleteFile(metadata.path);

            logger.error(
                `Error al asociar comprobante a la entrega ${id}: ${error.message}`
            );

            throw error;
        }

        logger.info(
            `Comprobante ${metadata.fileName} asociado correctamente a la entrega ${id}`
        );

        return updatedDelivery;
    }
}

export default new DeliveriesService();