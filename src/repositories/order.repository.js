import Order from '../models/order.model.js';
import { PAGINATION } from '../constants/index.js';

class OrderRepository {

    // Listado paginado y filtrado - Modulo 8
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

    async findById(id) {
        return await Order.findById(id)
            .populate('customer', 'firstName lastName email')
            .populate('delivery')
            .lean();
    }

    async create(orderData) {
        const order = await Order.create(orderData);

        return await this.findById(order._id);
    }

    async updateStatus(id, status) {
        const order = await Order.findByIdAndUpdate(
            id,
            { status },
            {
                new: true,
                runValidators: true
            }
        );

        if (!order) {
            return null;
        }

        return await this.findById(order._id);
    }

}

export default new OrderRepository();