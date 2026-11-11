
-- ==========================================
-- MIGRATION 004: MENU MANAGEMENT
-- Currency: Indian Rupees (INR)
-- ==========================================

-- 1. MENU CATEGORIES
CREATE TABLE menu_categories (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id BIGINT UNSIGNED NOT NULL,

    category_name VARCHAR(100) NOT NULL,
    description TEXT NULL,

    display_order INT NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY unique_restaurant_category_name
        (restaurant_id, category_name),

    UNIQUE KEY unique_restaurant_category_id
        (restaurant_id, id),

    CONSTRAINT fk_menu_categories_restaurant
        FOREIGN KEY (restaurant_id)
        REFERENCES restaurants(id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- 2. MENU ITEMS
CREATE TABLE menu_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id BIGINT UNSIGNED NOT NULL,
    category_id BIGINT UNSIGNED NULL,

    item_name VARCHAR(150) NOT NULL,
    item_code VARCHAR(50) NULL,
    description TEXT NULL,
    image_path VARCHAR(500) NULL,

    food_type ENUM('VEG', 'NON_VEG', 'EGG')
        NOT NULL DEFAULT 'VEG',

    -- Price stored directly in Indian Rupees
    price DECIMAL(12,2) NOT NULL DEFAULT 0.00,

    -- GST percentage (example: 5.00 means 5%)
    gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,

    preparation_time_minutes INT UNSIGNED NULL,

    is_available TINYINT(1) NOT NULL DEFAULT 1,
    is_active TINYINT(1) NOT NULL DEFAULT 1,

    display_order INT NOT NULL DEFAULT 0,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY unique_restaurant_item_code
        (restaurant_id, item_code),

    UNIQUE KEY unique_restaurant_menu_item
        (restaurant_id, id),

    KEY idx_menu_items_category
        (restaurant_id, category_id),

    CONSTRAINT fk_menu_items_restaurant
        FOREIGN KEY (restaurant_id)
        REFERENCES restaurants(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_menu_items_category
        FOREIGN KEY (restaurant_id, category_id)
        REFERENCES menu_categories(restaurant_id, id)
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- 3. BRANCH-SPECIFIC MENU SETTINGS
CREATE TABLE branch_menu_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id BIGINT UNSIGNED NOT NULL,
    branch_id BIGINT UNSIGNED NOT NULL,
    menu_item_id BIGINT UNSIGNED NOT NULL,

    -- NULL means use the restaurant's default menu price
    custom_price DECIMAL(12,2) NULL,

    is_available TINYINT(1) NOT NULL DEFAULT 1,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY unique_branch_menu_item
        (branch_id, menu_item_id),

    CONSTRAINT fk_branch_menu_branch
        FOREIGN KEY (restaurant_id, branch_id)
        REFERENCES branches(restaurant_id, id)
        ON DELETE CASCADE,

    CONSTRAINT fk_branch_menu_item
        FOREIGN KEY (restaurant_id, menu_item_id)
        REFERENCES menu_items(restaurant_id, id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
