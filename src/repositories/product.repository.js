import Product from '../models/product.model.js';
import { PAGINATION } from '../constants/index.js';

class ProductRepository {

    async findAll({
        skip = 0,
        limit = PAGINATION.DEFAULT_LIMIT,
        filter = {}
    } = {}) {

        const [products, total] = await Promise.all([

            Product.find(filter)
                .sort({ _id: 1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Product.countDocuments(filter)
        ]);

        return {
            products,
            total
        };
    }

    async findById(id) {
        return Product.findById(id);
    }

    async findByCode(code) {
        return Product.findOne({ code });
    }

    async create(product) {
        return Product.create(product);
    }

    async update(id, updatedProduct) {
        return Product.findByIdAndUpdate(
            id,
            updatedProduct,
            {
                returnDocument: 'after',
                runValidators: true
            }
        );
    }

    async delete(id) {
        return Product.findByIdAndDelete(id);
    }
}

export default new ProductRepository();