import Delivery from '../models/delivery.model.js';
import { PAGINATION } from '../constants/index.js';

class DeliveryRepository {

    // Listado paginado y filtrado - Modulo 8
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

    async findById(id) {
        return await Delivery.findById(id)
            .populate('order')
            .populate('driver', 'firstName lastName email')
            .lean();
    }

    // Asociar comprobante de entrega - Modulo 7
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
                new: true,
                runValidators: true
            }
        )
            .populate('order')
            .populate('driver', 'firstName lastName email')
            .lean();
    }
}

export default new DeliveryRepository();