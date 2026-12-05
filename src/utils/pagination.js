import { PAGINATION } from '../constants/index.js';
import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';

export const getPagination = (query = {}) => {
    const parsePositiveInteger = (value, defaultValue) => {
        if (value === undefined) return defaultValue;

        if (typeof value !== 'string' || !/^\d+$/.test(value)) {
            throw CustomError.create(ERROR_CODES.INVALID_DATA);
        }

        const number = Number(value);

        if (!Number.isSafeInteger(number) || number < 1) {
            throw CustomError.create(ERROR_CODES.INVALID_DATA);
        }

        return number;
    };

    const page = parsePositiveInteger(
        query.page,
        PAGINATION.DEFAULT_PAGE
    );

    const limit = parsePositiveInteger(
        query.limit,
        PAGINATION.DEFAULT_LIMIT
    );

    if (limit > PAGINATION.MAX_LIMIT) {
        throw CustomError.create(ERROR_CODES.INVALID_DATA);
    }

    const skip = (page - 1) * limit;

    if (!Number.isSafeInteger(skip)) {
        throw CustomError.create(ERROR_CODES.INVALID_DATA);
    }

    return { page, limit, skip };
};

export const buildPagination = (total, page, limit) => {
    const totalPages = Math.ceil(total / limit);

    return {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
    };
};