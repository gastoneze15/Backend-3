import Delivery from '../models/delivery.model.js';
import {
    PAGINATION,
    DELIVERY_STATUS
} from '../constants/index.js';

class DeliveryRepository {

    // Listado paginado y filtrado
    async findAll({
        skip = 0,
        limit = PAGINATION.DEFAULT_LIMIT,
        filter = {}
    } = {}) {

        const [deliveries, total] = await Promise.all([
            Delivery.find(filter)
                .sort({ _id: 1 })
                .skip(skip)
                .limit(limit)
                .populate('order')
                .populate('driver', 'firstName lastName email')
                .lean(),

            Delivery.countDocuments(filter)
        ]);

        return {
            deliveries,
            total
        };
    }

    // Buscar envio por ID
    async findById(id) {

        return await Delivery.findById(id)
            .populate('order')
            .populate('driver', 'firstName lastName email')
            .lean();
    }

    // Buscar envio asociado a un pedido
    async findByOrder(orderId) {

        return await Delivery.findOne({
            order: orderId
        }).lean();
    }

    // Buscar envio por codigo de seguimiento
    async findByTrackingCode(trackingCode) {

        return await Delivery.findOne({
            trackingCode
        })
            .select(
                'trackingCode status trackingHistory ' +
                'createdAt assignedAt deliveredAt updatedAt'
            )
            .lean();
    }

    // Crear envio
    async create(deliveryData) {

        return await Delivery.create(deliveryData);
    }

    // Actualizar datos del envio
    async update(id, updatedData, conditions = {}) {

        return await Delivery.findOneAndUpdate(
            {
                ...conditions,
                _id: id
            },
            {
                $set: updatedData
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        )
            .populate('order')
            .populate('driver', 'firstName lastName email')
            .lean();
    }

    // Actualizar estado y registrar evento de tracking
    async updateStatus(
        id,
        currentStatus,
        updatedData,
        trackingEvent,
        conditions = {}
    ) {

        return await Delivery.findOneAndUpdate(
            {
                ...conditions,
                _id: id,
                status: currentStatus
            },
            {
                $set: updatedData,
                $push: {
                    trackingHistory: trackingEvent
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        )
            .populate('order')
            .populate('driver', 'firstName lastName email')
            .lean();
    }

    async delete(id) {

        return await Delivery.findOneAndDelete({
            _id: id,
            status: DELIVERY_STATUS.PENDING,
            driver: null,
            proof: null
        }).lean();
    }

    // Asociar comprobante de entrega
    async addProof(id, proofMetadata) {

        return await Delivery.findOneAndUpdate(
            {
                _id: id,
                proof: null
            },
            {
                $set: {
                    proof: proofMetadata
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        )
            .populate('order')
            .populate('driver', 'firstName lastName email')
            .lean();
    }
}

export default new DeliveryRepository();