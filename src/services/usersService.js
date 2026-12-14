import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import {
    USER_ROLES,
    DOCUMENT_TYPES
} from '../constants/index.js';

import userRepository from '../repositories/user.repository.js';
import filesService from './filesService.js';
import { getPagination, buildPagination } from '../utils/pagination.js';
import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';
import logger from '../config/logger.config.js';

const BCRYPT_ROUNDS = 10;

class UsersService {

    validateId(id) {
        if (!mongoose.isObjectIdOrHexString(id)) {
            throw CustomError.create(ERROR_CODES.INVALID_ID);
        }
    }

    validateUserData(user) {
        if (
            !user ||
            typeof user !== 'object' ||
            Array.isArray(user)
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_USER_DATA
            );
        }

        const allowedFields = [
            'firstName',
            'lastName',
            'email',
            'password',
            'role'
        ];

        const invalidFields = Object.keys(user).some(
            field => !allowedFields.includes(field)
        );

        if (invalidFields) {
            throw CustomError.create(
                ERROR_CODES.INVALID_USER_DATA
            );
        }

        if (
            user.password !== undefined &&
            (
                typeof user.password !== 'string' ||
                user.password.trim().length === 0 ||
                Buffer.byteLength(user.password, 'utf8') > 72
            )
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_USER_DATA
            );
        }
    }

    // Hashing seguro de contraseñas
    async hashPassword(password) {
        return bcrypt.hash(password, BCRYPT_ROUNDS);
    }

    // Listado paginado y filtrado de usuarios
    async findAll(query = {}) {
        const { page, limit, skip } = getPagination(query);

        const filter = {};

        if (query.role !== undefined) {
            if (!Object.values(USER_ROLES).includes(query.role)) {
                throw CustomError.create(ERROR_CODES.INVALID_DATA);
            }

            filter.role = query.role;
        }

        const { users, total } = await userRepository.findAll({
            skip,
            limit,
            filter
        });

        return {
            users,
            pagination: buildPagination(total, page, limit)
        };
    }

    async findById(id) {
        this.validateId(id);

        const user = await userRepository.findById(id);

        if (!user) {
            throw CustomError.create(
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        return user;
    }

    async create(user) {
        this.validateUserData(user);

        if (
            !user.email ||
            typeof user.email !== 'string' ||
            !user.password
        ) {
            throw CustomError.create(
                ERROR_CODES.INVALID_USER_DATA
            );
        }

        if (user.role === USER_ROLES.ADMIN) {
            throw CustomError.create(
                ERROR_CODES.ADMIN_CREATION_FORBIDDEN
            );
        }

        const existingUser =
            await userRepository.findByEmail(user.email);

        if (existingUser) {
            throw CustomError.create(
                ERROR_CODES.USER_ALREADY_EXISTS
            );
        }

        const newUser = {
            ...user,
            password: await this.hashPassword(user.password)
        };

        return await userRepository.create(newUser);
    }

    async update(id, user) {
        this.validateId(id);
        this.validateUserData(user);

        if (user.role === USER_ROLES.ADMIN) {
            throw CustomError.create(
                ERROR_CODES.ADMIN_CREATION_FORBIDDEN
            );
        }

        const dataToUpdate = { ...user };

        if (dataToUpdate.password !== undefined) {
            dataToUpdate.password = await this.hashPassword(
                dataToUpdate.password
            );
        }

        const updatedUser =
            await userRepository.update(id, dataToUpdate);

        if (!updatedUser) {
            throw CustomError.create(
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        return updatedUser;
    }

    async delete(id) {
        this.validateId(id);

        const deletedUser =
            await userRepository.delete(id);

        if (!deletedUser) {
            throw CustomError.create(
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        return deletedUser;
    }

    async uploadDocument(id, file, documentType) {
        this.validateId(id);

        if (!file) {
            throw CustomError.create(
                ERROR_CODES.FILE_REQUIRED
            );
        }

        const allowedDocumentTypes = [
            DOCUMENT_TYPES.USER_DOCUMENT,
            DOCUMENT_TYPES.DRIVER_LICENSE
        ];

        if (!allowedDocumentTypes.includes(documentType)) {
            throw CustomError.create(
                ERROR_CODES.INVALID_DOCUMENT_TYPE
            );
        }

        const user = await userRepository.findById(id);

        if (!user) {
            throw CustomError.create(
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        const metadata = await filesService.saveFile(
            file,
            documentType
        );

        let updatedUser;

        try {
            updatedUser = await userRepository.addDocument(
                id,
                metadata
            );

            if (!updatedUser) {
                throw CustomError.create(
                    ERROR_CODES.USER_NOT_FOUND
                );
            }

        } catch (error) {

            await filesService.deleteFile(metadata.path);

            logger.error(
                `Error al asociar documento al usuario ${id}: ${error.message}`
            );

            throw error;
        }

        logger.info(
            `Documento ${metadata.fileName} asociado correctamente al usuario ${id}`
        );

        return updatedUser;
    }
}

export default new UsersService();