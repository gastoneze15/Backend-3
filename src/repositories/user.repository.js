import User from '../models/user.model.js';
import { PAGINATION } from '../constants/index.js';

class UsersRepository {

    // Listado paginado y filtrado de usuarios
    async findAll({
        skip = 0,
        limit = PAGINATION.DEFAULT_LIMIT,
        filter = {}
    } = {}) {

        const [users, total] = await Promise.all([
            User.find(filter)
                .select('-password')
                .sort({ _id: 1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            User.countDocuments(filter)
        ]);

        return {
            users,
            total
        };
    }

    // Buscar usuario por ID
    async findById(id) {
        return User.findById(id);
    }

    // Buscar usuario por email
    async findByEmail(email) {
        return User.findOne({ email });
    }

    // Verificar existencia de un usuario
    async existsById(id) {

        const user = await User.exists({
            _id: id
        });

        return Boolean(user);
    }

    // Verificar existencia de un usuario con un rol especifico
    async existsByIdAndRole(id, role) {

        const user = await User.exists({
            _id: id,
            role
        });

        return Boolean(user);
    }

    // Crear usuario
    async create(user) {
        return User.create(user);
    }

    // Actualizar usuario
    async update(id, updatedUser) {
        return User.findByIdAndUpdate(
            id,
            updatedUser,
            {
                returnDocument: 'after',
                runValidators: true
            }
        );
    }

    // Eliminar usuario
    async delete(id) {
        return User.findByIdAndDelete(id);
    }

    // Asociar documentos al usuario
    async addDocument(id, documentMetadata) {
        return User.findByIdAndUpdate(
            id,
            {
                $push: {
                    documents: documentMetadata
                }
            },
            {
                returnDocument: 'after',
                runValidators: true
            }
        ).select('-password');
    }
}

export default new UsersRepository();