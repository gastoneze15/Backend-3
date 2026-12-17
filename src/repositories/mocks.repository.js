import User from '../models/user.model.js';
import Order from '../models/order.model.js';
import Delivery from '../models/delivery.model.js';

import {
    ORDER_STATUS,
    DELIVERY_ORDER_STATUS_MAP
} from '../constants/index.js';

class MocksRepository {

    async createUsers(users, created = []) {

        for (const user of users) {

            const savedUser = await User.create(user);

            created.push(savedUser);
        }

        return created;
    }

    async createOrders(orders, created = []) {

        for (const order of orders) {

            const savedOrder = await Order.create(order);

            created.push(savedOrder);
        }

        return created;
    }

    async createDeliveries(deliveries, created = []) {

        for (const delivery of deliveries) {

            const savedDelivery =
                await Delivery.create(delivery);

            created.push(savedDelivery);
        }

        return created;
    }

    async linkOrderToDelivery(orderId, delivery) {

        const orderStatus =
            DELIVERY_ORDER_STATUS_MAP[delivery.status];

        if (!orderStatus) {
            throw new Error(
                'Estado de envio incompatible con el pedido'
            );
        }

        return await Order.findOneAndUpdate(
            {
                _id: orderId,
                delivery: null,
                status: ORDER_STATUS.CREATED
            },
            {
                $set: {
                    delivery: delivery._id,
                    status: orderStatus
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        ).lean();
    }

    async deleteUsersByIds(ids) {

        return await User.deleteMany({
            _id: { $in: ids }
        });
    }

    async deleteOrdersByIds(ids) {

        return await Order.deleteMany({
            _id: { $in: ids }
        });
    }

    async deleteDeliveriesByIds(ids) {

        return await Delivery.deleteMany({
            _id: { $in: ids }
        });
    }
}

export default new MocksRepository();