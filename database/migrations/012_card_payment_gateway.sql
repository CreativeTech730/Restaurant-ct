
USE restaurant_saas;

-- Add payment gateway information.
-- Never store card numbers, CVV or PIN.

ALTER TABLE order_payments
    ADD COLUMN payment_provider VARCHAR(30) NULL
        AFTER paid_at,

    ADD COLUMN provider_order_id VARCHAR(100) NULL
        AFTER payment_provider,

    ADD COLUMN provider_payment_id VARCHAR(100) NULL
        AFTER provider_order_id,

    ADD COLUMN provider_signature VARCHAR(255) NULL
        AFTER provider_payment_id,

    ADD UNIQUE KEY uq_order_payments_provider_order (
        restaurant_id,
        payment_provider,
        provider_order_id
    ),

    ADD UNIQUE KEY uq_order_payments_provider_payment (
        restaurant_id,
        payment_provider,
        provider_payment_id
    );
