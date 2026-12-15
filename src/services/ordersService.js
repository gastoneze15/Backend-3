import mongoose from 'mongoose';

import orderRepository from '../repositories/order.repository.js';
import deliveryRepository from '../repositories/delivery.repository.js';
import userRepository from '../repositories/user.repository.js';

import {
    ORDER_STATUS,
    USER_ROLES
} from '../constants/index.js';

import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';
import { getPagination, buildPagination } from '../utils/pagination.js';

class OrdersService {

    // Validar identificador
    validateId(id) {

        if (!mongoose.isObjectIdOrHexString(id)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_ID
            );
        }
    }

    // Listado paginado y filtrado
    async findAll(query = {}) {

        const { page, limit, skip } = getPagination(query);

        const filter = {};

        if (query.status !== undefined) {

            if (!Object.values(ORDER_STATUS).includes(query.status)) {
                throw CustomError.create(
                    ERROR_CODES.INVALID_ORDER_STATUS
                );
            }

            filter.status = query.status;
        }

        const { orders, total } = await orderRepository.findAll({
            skip,
            limit,
            filter
        });

        return {
            orders,
            pagination: buildPagination(total, page, limit)
        };
    }

    // Buscar pedido por ID
    async findById(id) {

        this.validateId(id);

        const order = await orderRepository.findById(id);

        if (!order) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        return order;
    }

    // Crear pedido
    async create(orderData) {

        if (
            !orderData ||
            typeof orderData !== 'object' ||
            Array.isArray(orderData) ||
            !mongoose.isObjectIdOrHexString(orderData.customer) ||
            !Array.isArray(orderData.items) ||
            orderData.items.length === 0 ||
            typeof orderData.deliveryAddress !== 'string' ||
            !orderData.deliveryAddress.trim()
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DATA
            );
        }

        for (const item of orderData.items) {

            if (
                !item ||
                typeof item.name !== 'string' ||
                !item.name.trim() ||
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                typeof item.price !== 'number' ||
                !Number.isFinite(item.price) ||
                item.price < 0
            ) {
                throw CustomError.create(
                    ERROR_CODES.INVALID_DATA
                );
            }
        }

        // Validar cliente mediante el repositorio
        const customerExists =
            await userRepository.existsByIdAndRole(
                orderData.customer,
                USER_ROLES.CUSTOMER
            );

        if (!customerExists) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DATA,
                'El cliente no existe o no tiene el rol correspondiente'
            );
        }

        // Normalizar los items del pedido
        const items = orderData.items.map((item) => ({
            name: item.name.trim(),
            quantity: item.quantity,
            price: item.price
        }));

        // Calcular importe total
        const total = items.reduce(
            (sum, item) => sum + item.quantity * item.price,
            0
        );

        if (!Number.isFinite(total)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DATA,
                'El importe total del pedido no es valido'
            );
        }

        return await orderRepository.create({
            customer: orderData.customer,
            items,
            deliveryAddress: orderData.deliveryAddress.trim(),
            total
        });
    }

    // Actualizar estado del pedido
    async updateStatus(id, status) {

        this.validateId(id);

        if (
            typeof status !== 'string' ||
            !Object.values(ORDER_STATUS).includes(status)
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_ORDER_STATUS
            );
        }

        const order = await orderRepository.findRawById(id);

        if (!order) {
            throw CustomError.create(
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

const existingDelivery =
    await deliveryRepository.findByOrder(id);

if (order.delivery || existingDelivery) {

    throw CustomError.create(
        ERROR_CODES.DELIVERY_STATE_CONFLICT,
        'El estado debe actualizarse desde el envio asociado'
    );
}

        const updatedOrder = await orderRepository.updateStatus(
            id,
            status,
            {
                delivery: null,
                status: order.status
            }
        );

        if (!updatedOrder) {

            const currentOrder =
                await orderRepository.findRawById(id);

            if (!currentOrder) {
                throw CustomError.create(
                    ERROR_CODES.ORDER_NOT_FOUND
                );
            }

            throw CustomError.create(
                ERROR_CODES.DELIVERY_STATE_CONFLICT
            );
        }

        return updatedOrder;
    }
}

export default new OrdersService();