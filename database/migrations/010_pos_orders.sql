
USE restaurant_saas;

-- ==========================================
-- MIGRATION 010: POS ORDERS AND BILLING
-- Currency: INR
-- ==========================================

-- 1. ORDERS
CREATE TABLE orders (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    restaurant_id BIGINT UNSIGNED NOT NULL,
    branch_id BIGINT UNSIGNED NOT NULL,
    created_by_user_id BIGINT UNSIGNED NOT NULL,

    order_number VARCHAR(60) NOT NULL,
    invoice_number VARCHAR(60) NULL,

    order_type ENUM('DINE_IN', 'TAKEAWAY', 'DELIVERY')
        NOT NULL DEFAULT 'TAKEAWAY',

    order_status ENUM(
        'DRAFT',
        'PLACED',
        'PREPARING',
        'READY',
        'COMPLETED',
        'CANCELLED'
    ) NOT NULL DEFAULT 'PLACED',

    payment_status ENUM(
        'UNPAID',
        'PARTIAL',
        'PAID',
        'REFUNDED'
    ) NOT NULL DEFAULT 'UNPAID',

    -- Customer details saved as an order snapshot
    customer_name VARCHAR(150) NULL,
    customer_phone VARCHAR(30) NULL,
    delivery_address TEXT NULL,

    -- All amounts are stored in INR
    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    rounding_adjustment DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    grand_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,

    amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    balance_due DECIMAL(12,2) NOT NULL DEFAULT 0.00,

    notes TEXT NULL,

    placed_at DATETIME NULL,
    completed_at DATETIME NULL,
    cancelled_at DATETIME NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_order_number (
        restaurant_id, branch_id, order_number
    ),

    UNIQUE KEY uq_invoice_number (
        restaurant_id, branch_id, invoice_number
    ),

    UNIQUE KEY uq_restaurant_branch_order (
        restaurant_id, branch_id, id
    ),

    KEY idx_orders_status (
        restaurant_id, branch_id, order_status
    ),

    KEY idx_orders_created (
        restaurant_id, branch_id, created_at
    ),

    CONSTRAINT fk_orders_branch
        FOREIGN KEY (restaurant_id, branch_id)
        REFERENCES branches(restaurant_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_orders_created_by
        FOREIGN KEY (created_by_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- 2. ORDER ITEMS
CREATE TABLE order_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    restaurant_id BIGINT UNSIGNED NOT NULL,
    branch_id BIGINT UNSIGNED NOT NULL,
    order_id BIGINT UNSIGNED NOT NULL,
    menu_item_id BIGINT UNSIGNED NOT NULL,

    -- Snapshot: preserve the item details used for this bill
    item_name VARCHAR(150) NOT NULL,
    food_type ENUM('VEG', 'NON_VEG', 'EGG')
        NOT NULL DEFAULT 'VEG',

    quantity DECIMAL(10,3) NOT NULL DEFAULT 1.000,
    unit_price DECIMAL(12,2) NOT NULL,

    gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,

    discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    taxable_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    line_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,

    item_notes VARCHAR(500) NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    KEY idx_order_items_order (
        restaurant_id, branch_id, order_id
    ),

    KEY idx_order_items_menu (
        restaurant_id, menu_item_id
    ),

    CONSTRAINT fk_order_items_order
        FOREIGN KEY (restaurant_id, branch_id, order_id)
        REFERENCES orders(restaurant_id, branch_id, id)
        ON DELETE CASCADE,

    CONSTRAINT fk_order_items_menu
        FOREIGN KEY (restaurant_id, menu_item_id)
        REFERENCES menu_items(restaurant_id, id)
        ON DELETE RESTRICT

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- 3. ORDER PAYMENTS
CREATE TABLE order_payments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    restaurant_id BIGINT UNSIGNED NOT NULL,
    branch_id BIGINT UNSIGNED NOT NULL,
    order_id BIGINT UNSIGNED NOT NULL,

    payment_method ENUM(
        'CASH',
        'UPI',
        'CARD',
        'BANK_TRANSFER',
        'OTHER'
    ) NOT NULL,

    payment_status ENUM(
        'PENDING',
        'SUCCESS',
        'FAILED',
        'REFUNDED'
    ) NOT NULL DEFAULT 'SUCCESS',

    amount DECIMAL(12,2) NOT NULL,

    transaction_reference VARCHAR(150) NULL,
    payment_notes VARCHAR(500) NULL,

    received_by_user_id BIGINT UNSIGNED NOT NULL,

    paid_at DATETIME NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    KEY idx_order_payments_order (
        restaurant_id, branch_id, order_id
    ),

    CONSTRAINT fk_order_payments_order
        FOREIGN KEY (restaurant_id, branch_id, order_id)
        REFERENCES orders(restaurant_id, branch_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_order_payments_user
        FOREIGN KEY (received_by_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
