import Order from '../models/order.model.js';

import {
    PAGINATION,
    ORDER_STATUS
} from '../constants/index.js';

class OrderRepository {

    // Listado paginado y filtrado
    async findAll({
        skip = 0,
        limit = PAGINATION.DEFAULT_LIMIT,
        filter = {}
    } = {}) {

        const [orders, total] = await Promise.all([
            Order.find(filter)
                .sort({ _id: 1 })
                .skip(skip)
                .limit(limit)
                .populate('customer', 'firstName lastName email')
                .populate('delivery')
                .lean(),

            Order.countDocuments(filter)
        ]);

        return {
            orders,
            total
        };
    }

    // Buscar pedido por ID
    async findById(id) {

        return await Order.findById(id)
            .populate('customer', 'firstName lastName email')
            .populate('delivery')
            .lean();
    }

    // Buscar pedido sin relaciones populadas
    async findRawById(id) {

        return await Order.findById(id).lean();
    }

    // Crear pedido
    async create(orderData) {

        const order = await Order.create(orderData);

        return await this.findById(order._id);
    }

    // Actualizar estado del pedido
    async updateStatus(id, status, conditions = {}) {

        const order = await Order.findOneAndUpdate(
            {
                ...conditions,
                _id: id
            },
            {
                $set: {
                    status
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        );

        if (!order) {
            return null;
        }

        return await this.findById(order._id);
    }

    // Asociar un envio a un pedido disponible
    async attachDelivery(orderId, deliveryId) {

        return await Order.findOneAndUpdate(
            {
                _id: orderId,
                delivery: null,
                status: ORDER_STATUS.CREATED
            },
            {
                $set: {
                    delivery: deliveryId
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        ).lean();
    }

    // Desvincular un envio de su pedido
    async detachDelivery(orderId, deliveryId) {

        return await Order.findOneAndUpdate(
            {
                _id: orderId,
                delivery: deliveryId,
                status: ORDER_STATUS.CREATED
            },
            {
                $set: {
                    delivery: null
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        ).lean();
    }

    // Sincronizar el estado del pedido con su envio
    async syncDeliveryStatus(
        orderId,
        deliveryId,
        currentStatus,
        newStatus
    ) {

        return await Order.findOneAndUpdate(
            {
                _id: orderId,
                delivery: deliveryId,
                status: currentStatus
            },
            {
                $set: {
                    status: newStatus
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        ).lean();
    }
}

export default new OrderRepository();