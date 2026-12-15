import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

import {
    DELIVERY_STATUS,
    DELIVERY_PRIORITY
} from '../constants/index.js';

import fileMetadataSchema from './fileMetadata.schema.js';

const trackingEventSchema = new mongoose.Schema({

    status: {
        type: String,
        enum: Object.values(DELIVERY_STATUS),
        required: true
    },

    timestamp: {
        type: Date,
        default: Date.now,
        required: true
    },

    description: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ''
    }

}, {
    _id: false
});

const deliverySchema = new mongoose.Schema({

    order: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
        required: [true, 'El pedido es obligatorio'],
        unique: true
    },

    driver: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },

    trackingCode: {
        type: String,
        unique: true,
        sparse: true,
        immutable: true,
        default: () => `SN-${randomUUID().toUpperCase()}`
    },

    status: {
        type: String,
        enum: Object.values(DELIVERY_STATUS),
        default: DELIVERY_STATUS.PENDING
    },

    priority: {
        type: String,
        enum: Object.values(DELIVERY_PRIORITY),
        default: DELIVERY_PRIORITY.NORMAL
    },

    assignedAt: {
        type: Date,
        default: null
    },

    deliveredAt: {
        type: Date,
        default: null
    },

    trackingHistory: {
        type: [trackingEventSchema],
        default: []
    },

    proof: {
        type: fileMetadataSchema,
        default: null
    }

}, {
    timestamps: true
});

const Delivery = mongoose.model('Delivery', deliverySchema);

export default Delivery;