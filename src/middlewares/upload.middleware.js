import multer from 'multer';

import {
    upload,
    validateFileContent,
    MAX_CONCURRENT_UPLOADS
} from '../config/multer.config.js';

import CustomError from '../errors/CustomError.js';
import { ERROR_CODES } from '../errors/errorDictionary.js';
import logger from '../config/logger.config.js';

const singleFileUpload = upload.single('file');

let activeUploads = 0;

export const uploadSingleFile = (req, res, next) => {

    if (!req.is('multipart/form-data')) {
        return next(
            CustomError.create(
                ERROR_CODES.INVALID_MULTIPART_DATA
            )
        );
    }

    if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
        return next(
            CustomError.create(
                ERROR_CODES.UPLOAD_BUSY
            )
        );
    }

    activeUploads++;

    let released = false;

    const releaseUpload = () => {

        if (released) {
            return;
        }

        released = true;

        delete req.file;
        delete req.releaseUpload;

        activeUploads--;
    };

    const failUpload = (error) => {

        releaseUpload();

        if (!res.destroyed) {
            return next(error);
        }
    };

    req.releaseUpload = releaseUpload;

    singleFileUpload(req, res, (error) => {

        if (res.destroyed) {
            return releaseUpload();
        }

        if (error) {

            if (error instanceof CustomError) {
                return failUpload(error);
            }

            if (error instanceof multer.MulterError) {

                switch (error.code) {

                    case 'LIMIT_FILE_SIZE':
                        return failUpload(
                            CustomError.create(
                                ERROR_CODES.FILE_TOO_LARGE
                            )
                        );

                    case 'LIMIT_UNEXPECTED_FILE':
                    case 'LIMIT_FILE_COUNT':
                        return failUpload(
                            CustomError.create(
                                ERROR_CODES.INVALID_FILE_FIELD
                            )
                        );

                    default:
                        return failUpload(
                            CustomError.create(
                                ERROR_CODES.INVALID_MULTIPART_DATA
                            )
                        );
                }
            }

            logger.warning(
                'Error al procesar la carga del archivo'
            );

            return failUpload(
                CustomError.create(
                    ERROR_CODES.INVALID_MULTIPART_DATA
                )
            );
        }

        if (!req.file || req.file.size === 0) {
            return failUpload(
                CustomError.create(
                    ERROR_CODES.FILE_REQUIRED
                )
            );
        }

        try {

            validateFileContent(req.file);

        } catch (validationError) {

            return failUpload(validationError);
        }

        return next();
    });
};