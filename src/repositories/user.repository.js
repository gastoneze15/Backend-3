import User from '../models/user.model.js';
import { PAGINATION } from '../constants/index.js';

class UsersRepository {

// Listado paginado y filtrado de usuarios - Modulo 8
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

    async findById(id) {
        return User.findById(id);
    }

    async findByEmail(email) {
        return User.findOne({ email });
    }

    async create(user) {
        return User.create(user);
    }

    async update(id, updatedUser) {
        return User.findByIdAndUpdate(
            id,
            updatedUser,
            {
                new: true,
                runValidators: true
            }
        );
    }

    async delete(id) {
        return User.findByIdAndDelete(id);
    }

    // Asociar documentos al usuario - Modulo 7
    async addDocument(id, documentMetadata) {
        return User.findByIdAndUpdate(
            id,
            {
                $push: {
                    documents: documentMetadata
                }
            },
            {
                new: true,
                runValidators: true
            }
        ).select('-password');
    }
}

export default new UsersRepository();