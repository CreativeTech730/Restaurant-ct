
-- Migration 011: Dining Tables
-- Creates branch-specific restaurant dining tables.

CREATE TABLE dining_tables (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    restaurant_id BIGINT(20) UNSIGNED NOT NULL,
    branch_id BIGINT(20) UNSIGNED NOT NULL,
    table_number VARCHAR(30) NOT NULL,
    capacity INT UNSIGNED NOT NULL DEFAULT 4,
    section_name VARCHAR(100) DEFAULT NULL,
    status ENUM(
        'AVAILABLE',
        'OCCUPIED',
        'RESERVED',
        'CLEANING'
    ) NOT NULL DEFAULT 'AVAILABLE',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_dining_table_number (
        branch_id,
        table_number
    ),

    UNIQUE KEY uq_dining_table_tenant (
        restaurant_id,
        branch_id,
        id
    ),

    CONSTRAINT fk_dining_tables_branch
        FOREIGN KEY (restaurant_id, branch_id)
        REFERENCES branches (restaurant_id, id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_unicode_ci;


-- Connect dining tables with POS orders.
-- NULL means an order is not associated with a dining table.

ALTER TABLE orders
    ADD COLUMN table_id BIGINT(20) UNSIGNED NULL AFTER branch_id,

    ADD INDEX idx_orders_table (
        restaurant_id,
        branch_id,
        table_id
    ),

    ADD CONSTRAINT fk_orders_dining_table
        FOREIGN KEY (restaurant_id, branch_id, table_id)
        REFERENCES dining_tables (restaurant_id, branch_id, id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
