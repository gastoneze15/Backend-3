
import usersService from '../services/usersService.js';

class UsersController {

async findAll(req, res, next) {
    try {
        const { users, pagination } = await usersService.findAll(req.query);

        return res.status(200).json({
            status: 'success',
            payload: users,
            pagination
        });
    } catch (error) {
        next(error);
    }
}

    async findById(req, res, next) {
        try {
            const user = await usersService.findById(req.params.id);

            return res.status(200).json({
                status: 'success',
                payload: user
            });
        } catch (error) {
            next(error);
        }
    }

    async create(req, res, next) {
        try {
            const user = await usersService.create(req.body);

            return res.status(201).json({
                status: 'success',
                payload: user
            });
        } catch (error) {
            next(error);
        }
    }

    async update(req, res, next) {
        try {
            const updatedUser = await usersService.update(
                req.params.id,
                req.body
            );

            return res.status(200).json({
                status: 'success',
                payload: updatedUser
            });
        } catch (error) {
            next(error);
        }
    }

    async delete(req, res, next) {
        try {
            const deletedUser = await usersService.delete(req.params.id);

            return res.status(200).json({
                status: 'success',
                payload: deletedUser
            });
        } catch (error) {
            next(error);
        }
    }

    async uploadDocument(req, res, next) {
        try {

            const updatedUser = await usersService.uploadDocument(
                req.params.id,
                req.file,
                req.body.documentType
            );

            if (res.destroyed) {
                return;
            }

            return res.status(201).json({
                status: 'success',
                message: 'Documento cargado correctamente',
                payload: updatedUser
            });

        } catch (error) {

            if (!res.destroyed) {
                next(error);
            }

        } finally {

            req.releaseUpload?.();
        }
    }
}

export default new UsersController();
