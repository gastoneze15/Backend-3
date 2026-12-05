export const USER_ROLES = Object.freeze({
    ADMIN: "admin",
    CUSTOMER: "customer",
    DRIVER: "driver",
    STORE: "store",
});

export const ORDER_STATUS = Object.freeze({
    CREATED: "created",
    ASSIGNED: "assigned",
    PICKED_UP: "picked_up",
    IN_TRANSIT: "in_transit",
    DELIVERED: "delivered",
    CANCELLED: "cancelled",
});

export const DELIVERY_STATUS = Object.freeze({
    PENDING: "pending",
    ASSIGNED: "assigned",
    IN_TRANSIT: "in_transit",
    DELIVERED: "delivered",
});

export const DELIVERY_PRIORITY = Object.freeze({
    LOW: "low",
    NORMAL: "normal",
    HIGH: "high",
});

export const DOCUMENT_TYPES = Object.freeze({
    USER_DOCUMENT: "user_document",
    DRIVER_LICENSE: "driver_license",
    DELIVERY_PROOF: "delivery_proof",
});


export const PRODUCT_STATUS = Object.freeze({
    AVAILABLE: 'available',
    OUT_OF_STOCK: 'out_of_stock'
});

export const PAGINATION = Object.freeze({
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 10,
    MAX_LIMIT: 100
});