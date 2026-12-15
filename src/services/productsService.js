import mongoose from 'mongoose';

import productRepository from '../repositories/product.repository.js';
import { PRODUCT_STATUS } from '../constants/index.js';
import { config } from '../config/env.config.js';
import { getPagination, buildPagination } from '../utils/pagination.js';
import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';

class ProductsService {

    validateId(id) {
        if (!mongoose.isObjectIdOrHexString(id)) {
            throw CustomError.create(ERROR_CODES.INVALID_ID);
        }
    }

    validateProductData(productData, isCreation = false) {

        if (
            !productData ||
            typeof productData !== 'object' ||
            Array.isArray(productData)
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        }

        const allowedFields = [
            'title',
            'description',
            'code',
            'price',
            'stock',
            'category',
            'status'
        ];

        const invalidFields = Object.keys(productData).some(
            field => !allowedFields.includes(field)
        );

        if (invalidFields) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        }

        if (
            isCreation &&
            (
                productData.title === undefined ||
                productData.code === undefined ||
                productData.price === undefined
            )
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        }

        const requiredStringFields = [
            'title',
            'code',
            'category'
        ];

        for (const field of requiredStringFields) {
            if (
                productData[field] !== undefined &&
                (
                    typeof productData[field] !== 'string' ||
                    productData[field].trim().length === 0
                )
            ) {
                throw CustomError.create(
                    ERROR_CODES.INVALID_PRODUCT_DATA
                );
            }
        }

        if (
            productData.description !== undefined &&
            typeof productData.description !== 'string'
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        }

        if (
            productData.price !== undefined &&
            (
                typeof productData.price !== 'number' ||
                !Number.isFinite(productData.price) ||
                productData.price < 0
            )
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_PRICE
            );
        }

        if (
            productData.stock !== undefined &&
            (
                typeof productData.stock !== 'number' ||
                !Number.isSafeInteger(productData.stock) ||
                productData.stock < 0
            )
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA,
                'El stock debe ser un número entero mayor o igual a cero'
            );
        }

        if (productData.status !== undefined) {
            this.normalizeStatus(productData.status);
        }
    }

    normalizeStatus(status) {

        if (typeof status !== 'string') {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        }

        const normalizedStatus = status.trim().toLowerCase();

        if (
            !Object.values(PRODUCT_STATUS).includes(
                normalizedStatus
            )
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_PRODUCT_DATA
            );
        }

        return normalizedStatus;
    }

    getStatusByStock(stock) {
        return stock > 0
            ? PRODUCT_STATUS.AVAILABLE
            : PRODUCT_STATUS.OUT_OF_STOCK;
    }

        async findAll(query = {}) {

        const { page, limit, skip } = getPagination(query);

        const filter = {};

        if (
            query.all !== undefined &&
            !['true', 'false'].includes(query.all)
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DATA
            );
        }

        const includeAll = query.all === 'true';

        if (!includeAll) {
            filter.stock = { $gt: 0 };
            filter.status = PRODUCT_STATUS.AVAILABLE;
        }

        const { products, total } =
            await productRepository.findAll({
                skip,
                limit,
                filter
            });

        return {
            products,
            pagination: buildPagination(
                total,
                page,
                limit
            )
        };
    }

    async findById(id) {

        this.validateId(id);

        const product = await productRepository.findById(id);

        if (!product) {
            throw CustomError.create(
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        }

        return product;
    }

    async create(productData) {

        this.validateProductData(productData, true);

        const code = productData.code.trim();

        const existingProduct =
            await productRepository.findByCode(code);

        if (existingProduct) {
            throw CustomError.create(
                ERROR_CODES.PRODUCT_ALREADY_EXISTS
            );
        }

        const stock = productData.stock ?? 0;

        const newProduct = {
            ...productData,
            code,
            stock,
            status: this.getStatusByStock(stock)
        };

        return await productRepository.create(newProduct);
    }

    async update(id, productData) {

        this.validateId(id);
        this.validateProductData(productData);

        const existingProduct = await this.findById(id);

        const dataToUpdate = {
            ...productData
        };

        if (dataToUpdate.code !== undefined) {

            dataToUpdate.code = dataToUpdate.code.trim();

            const duplicateProduct =
                await productRepository.findByCode(
                    dataToUpdate.code
                );

            if (
                duplicateProduct &&
                String(duplicateProduct._id) !== String(id)
            ) {
                throw CustomError.create(
                    ERROR_CODES.PRODUCT_ALREADY_EXISTS
                );
            }
        }

        if (dataToUpdate.stock !== undefined) {

            dataToUpdate.status = this.getStatusByStock(
                dataToUpdate.stock
            );

        } else if (dataToUpdate.status !== undefined) {

            const normalizedStatus = this.normalizeStatus(
                dataToUpdate.status
            );

            if (
                normalizedStatus === PRODUCT_STATUS.AVAILABLE &&
                existingProduct.stock <= 0
            ) {
                throw CustomError.create(
                    ERROR_CODES.INVALID_PRODUCT_DATA,
                    'No se puede habilitar un producto sin stock'
                );
            }

            dataToUpdate.status = normalizedStatus;
        }

        const updatedProduct = await productRepository.update(
            id,
            dataToUpdate
        );

        if (!updatedProduct) {
            throw CustomError.create(
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        }

        return updatedProduct;
    }

    async delete(id) {

        this.validateId(id);

        const deletedProduct =
            await productRepository.delete(id);

        if (!deletedProduct) {
            throw CustomError.create(
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        }

        return deletedProduct;
    }

    async getShippingCost(id) {

        const product = await this.findById(id);

        const isProduction =
            config.nodeEnv === 'production';

        const shippingCost = isProduction
            ? 50 + product.price * 0.01
            : 10;

        return {
            product: product._id,
            declaredValue: product.price,
            shippingCost
        };
    }
}

export default new ProductsService();