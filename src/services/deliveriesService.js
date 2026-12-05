import mongoose from 'mongoose';

import {
    DOCUMENT_TYPES,
    DELIVERY_STATUS
} from '../constants/index.js';

import deliveryRepository from '../repositories/delivery.repository.js';
import filesService from './filesService.js';

import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';
import logger from '../config/logger.config.js';
import { getPagination, buildPagination } from '../utils/pagination.js';

class DeliveriesService {

    // Listado paginado y filtrado - Modulo 8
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