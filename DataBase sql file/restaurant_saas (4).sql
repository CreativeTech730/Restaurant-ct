-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Nov 17, 2026 at 12:05 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `restaurant_saas`
--

-- --------------------------------------------------------

--
-- Table structure for table `auth_sessions`
--

CREATE TABLE `auth_sessions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `refresh_token_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `revoked_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `branches`
--

CREATE TABLE `branches` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_code` varchar(40) NOT NULL,
  `branch_name` varchar(150) NOT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `postal_code` varchar(20) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `gstin` varchar(15) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `branches`
--

INSERT INTO `branches` (`id`, `restaurant_id`, `branch_code`, `branch_name`, `address`, `city`, `state`, `postal_code`, `phone`, `gstin`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'BR001', 'Hosur Main Branch', 'Hosur', 'Hosur', 'Tamil Nadu', '635109', '9876543210', NULL, 1, '2026-11-11 09:49:38', '2026-11-11 09:49:38');

-- --------------------------------------------------------

--
-- Table structure for table `branch_inventory`
--

CREATE TABLE `branch_inventory` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `inventory_item_id` bigint(20) UNSIGNED NOT NULL,
  `current_quantity` decimal(12,3) NOT NULL DEFAULT 0.000,
  `reorder_level` decimal(12,3) NOT NULL DEFAULT 0.000,
  `maximum_stock` decimal(12,3) DEFAULT NULL,
  `average_cost` decimal(12,2) NOT NULL DEFAULT 0.00,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `branch_inventory`
--

INSERT INTO `branch_inventory` (`id`, `restaurant_id`, `branch_id`, `inventory_item_id`, `current_quantity`, `reorder_level`, `maximum_stock`, `average_cost`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 58.000, 10.000, NULL, 55.86, 1, '2026-11-12 06:31:18', '2026-11-12 08:53:14'),
(3, 1, 1, 2, 32.000, 0.000, NULL, 5.00, 1, '2026-11-12 07:21:09', '2026-11-12 09:09:21');

-- --------------------------------------------------------

--
-- Table structure for table `branch_menu_items`
--

CREATE TABLE `branch_menu_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `menu_item_id` bigint(20) UNSIGNED NOT NULL,
  `custom_price` decimal(12,2) DEFAULT NULL,
  `is_available` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `branch_settings`
--

CREATE TABLE `branch_settings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `invoice_prefix` varchar(20) NOT NULL DEFAULT 'INV',
  `receipt_footer` text DEFAULT NULL,
  `opening_time` time DEFAULT NULL,
  `closing_time` time DEFAULT NULL,
  `allow_negative_stock` tinyint(1) NOT NULL DEFAULT 0,
  `is_online_order_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `branch_settings`
--

INSERT INTO `branch_settings` (`id`, `restaurant_id`, `branch_id`, `invoice_prefix`, `receipt_footer`, `opening_time`, `closing_time`, `allow_negative_stock`, `is_online_order_enabled`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'INV', NULL, '09:00:00', '23:00:00', 0, 1, '2026-11-13 11:13:42', '2026-11-13 11:13:42');

-- --------------------------------------------------------

--
-- Table structure for table `customers`
--

CREATE TABLE `customers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_type` enum('INDIVIDUAL','BUSINESS') NOT NULL DEFAULT 'INDIVIDUAL',
  `customer_name` varchar(150) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `gst_number` varchar(20) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `postal_code` varchar(20) DEFAULT NULL,
  `opening_balance` decimal(12,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ;

--
-- Dumping data for table `customers`
--

INSERT INTO `customers` (`id`, `restaurant_id`, `customer_type`, `customer_name`, `phone`, `email`, `gst_number`, `address`, `city`, `state`, `postal_code`, `opening_balance`, `notes`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'INDIVIDUAL', 'Arun Kumar', '9876543211', 'arun@example.com', NULL, 'Hosur Main Road', 'Hosur', 'Tamil Nadu', '635109', 0.00, 'Updated customer details', 1, '2026-11-12 09:44:33', '2026-11-12 09:45:50'),
(3, 1, 'INDIVIDUAL', 'Kumar', '1726384748', 'kumar@gmail.com', NULL, 'Kumar Nagar', 'Hosur', 'Tamil Nadu', '635109', 0.00, NULL, 1, '2026-11-13 11:18:04', '2026-11-13 11:18:04');

-- --------------------------------------------------------

--
-- Table structure for table `dining_tables`
--

CREATE TABLE `dining_tables` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `table_number` varchar(30) NOT NULL,
  `capacity` int(10) UNSIGNED NOT NULL DEFAULT 4,
  `section_name` varchar(100) DEFAULT NULL,
  `status` enum('AVAILABLE','OCCUPIED','RESERVED','CLEANING') NOT NULL DEFAULT 'AVAILABLE',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `dining_tables`
--

INSERT INTO `dining_tables` (`id`, `restaurant_id`, `branch_id`, `table_number`, `capacity`, `section_name`, `status`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'T1', 4, 'Indoor', 'AVAILABLE', 1, '2026-11-12 05:26:03', '2026-11-13 09:06:25'),
(2, 1, 1, 'T2', 4, 'indoor', 'AVAILABLE', 1, '2026-11-12 05:55:50', '2026-11-12 05:58:19'),
(3, 1, 1, 'T3', 4, 'AC Hall', 'AVAILABLE', 1, '2026-11-13 10:02:17', '2026-11-13 10:02:17'),
(4, 1, 1, 'T4', 4, 'Outdoor', 'AVAILABLE', 1, '2026-11-13 10:02:30', '2026-11-13 10:02:30'),
(5, 1, 1, 'T5', 4, 'Indoor', 'AVAILABLE', 1, '2026-11-13 10:03:02', '2026-11-13 10:03:02'),
(6, 1, 1, 'T6', 4, 'AC Hall', 'AVAILABLE', 1, '2026-11-13 10:03:20', '2026-11-13 10:03:20');

-- --------------------------------------------------------

--
-- Table structure for table `email_verification_tokens`
--

CREATE TABLE `email_verification_tokens` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `token_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `inventory_categories`
--

CREATE TABLE `inventory_categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `category_name` varchar(120) NOT NULL,
  `description` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `inventory_categories`
--

INSERT INTO `inventory_categories` (`id`, `restaurant_id`, `category_name`, `description`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Groceries', 'Rice, wheat, flour and other grocery materials', 1, '2026-11-12 06:20:46', '2026-11-12 06:20:46');

-- --------------------------------------------------------

--
-- Table structure for table `inventory_items`
--

CREATE TABLE `inventory_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `item_name` varchar(150) NOT NULL,
  `item_code` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `unit` varchar(30) NOT NULL,
  `minimum_stock` decimal(12,3) NOT NULL DEFAULT 0.000,
  `purchase_price` decimal(12,2) NOT NULL DEFAULT 0.00,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `inventory_items`
--

INSERT INTO `inventory_items` (`id`, `restaurant_id`, `category_id`, `item_name`, `item_code`, `description`, `unit`, `minimum_stock`, `purchase_price`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'Rice', 'RAW001', 'Raw rice for restaurant cooking', 'kg', 10.000, 60.00, 1, '2026-11-12 06:26:21', '2026-11-12 08:53:14'),
(2, 1, 1, 'Egg', 'EG001', NULL, 'kg', 10.000, 5.00, 1, '2026-11-12 07:20:35', '2026-11-12 09:09:21');

-- --------------------------------------------------------

--
-- Table structure for table `menu_categories`
--

CREATE TABLE `menu_categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `category_name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `display_order` int(11) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `menu_categories`
--

INSERT INTO `menu_categories` (`id`, `restaurant_id`, `category_name`, `description`, `display_order`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Starters', 'Starter food items', 1, 1, '2026-11-11 10:53:08', '2026-11-11 10:53:08'),
(2, 1, 'Veg-Rice', 'Veg Rices', 2, 1, '2026-11-13 08:55:03', '2026-11-13 11:20:25'),
(3, 1, 'Non-Veg Rice', 'Non Veg Rices', 3, 1, '2026-11-13 08:56:12', '2026-11-13 11:20:36');

-- --------------------------------------------------------

--
-- Table structure for table `menu_items`
--

CREATE TABLE `menu_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `item_name` varchar(150) NOT NULL,
  `item_code` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `image_path` varchar(500) DEFAULT NULL,
  `food_type` enum('VEG','NON_VEG','EGG') NOT NULL DEFAULT 'VEG',
  `price` decimal(12,2) NOT NULL DEFAULT 0.00,
  `gst_rate` decimal(5,2) NOT NULL DEFAULT 0.00,
  `preparation_time_minutes` int(10) UNSIGNED DEFAULT NULL,
  `is_available` tinyint(1) NOT NULL DEFAULT 1,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `display_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `menu_items`
--

INSERT INTO `menu_items` (`id`, `restaurant_id`, `category_id`, `item_name`, `item_code`, `description`, `image_path`, `food_type`, `price`, `gst_rate`, `preparation_time_minutes`, `is_available`, `is_active`, `display_order`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'Paneer Tikka', NULL, 'Grilled paneer with spices', '/uploads/menu-items/8c35cfee-e3b2-42cb-8f48-c10f4c3452f3.jpeg', 'VEG', 180.00, 5.00, NULL, 1, 1, 0, '2026-11-11 11:11:16', '2026-11-13 10:57:48'),
(2, 1, 2, 'Tomato Rice', NULL, NULL, '/uploads/menu-items/f6a92908-31fe-4f60-83a5-abd1bb7c709e.jpeg', 'VEG', 190.00, 5.00, NULL, 1, 1, 0, '2026-11-13 08:55:54', '2026-11-13 10:58:22'),
(3, 1, 3, 'Chicken Rice', NULL, NULL, '/uploads/menu-items/7851abd5-73cd-4709-9bfe-ff599dd20b5e.jpeg', 'NON_VEG', 200.00, 5.00, NULL, 1, 1, 0, '2026-11-13 08:56:39', '2026-11-13 10:57:12'),
(4, 1, 1, 'Chicken 65 250g', NULL, NULL, '/uploads/menu-items/622366ba-7ea9-4778-a358-2f0cd80f7586.jpeg', 'NON_VEG', 250.00, 5.00, NULL, 1, 1, 0, '2026-11-13 10:04:43', '2026-11-13 10:55:23'),
(5, 1, 1, 'Chicken Lolipop 4ps', NULL, NULL, '/uploads/menu-items/8ae482f6-d8d7-474e-9c5f-49ef18695785.jpeg', 'NON_VEG', 160.00, 5.00, NULL, 1, 1, 0, '2026-11-13 10:05:25', '2026-11-13 10:56:41');

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

CREATE TABLE `orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `table_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_by_user_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED DEFAULT NULL,
  `order_number` varchar(60) NOT NULL,
  `invoice_number` varchar(60) DEFAULT NULL,
  `order_type` enum('DINE_IN','TAKEAWAY','DELIVERY') NOT NULL DEFAULT 'TAKEAWAY',
  `order_status` enum('DRAFT','PLACED','PREPARING','READY','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PLACED',
  `payment_status` enum('UNPAID','PARTIAL','PAID','REFUNDED') NOT NULL DEFAULT 'UNPAID',
  `customer_name` varchar(150) DEFAULT NULL,
  `customer_phone` varchar(30) DEFAULT NULL,
  `delivery_address` text DEFAULT NULL,
  `subtotal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `rounding_adjustment` decimal(12,2) NOT NULL DEFAULT 0.00,
  `grand_total` decimal(12,2) NOT NULL DEFAULT 0.00,
  `amount_paid` decimal(12,2) NOT NULL DEFAULT 0.00,
  `balance_due` decimal(12,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `placed_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`id`, `restaurant_id`, `branch_id`, `table_id`, `created_by_user_id`, `customer_id`, `order_number`, `invoice_number`, `order_type`, `order_status`, `payment_status`, `customer_name`, `customer_phone`, `delivery_address`, `subtotal`, `discount_amount`, `tax_amount`, `rounding_adjustment`, `grand_total`, `amount_paid`, `balance_due`, `notes`, `placed_at`, `completed_at`, `cancelled_at`, `created_at`, `updated_at`) VALUES
(1, 1, 1, NULL, 1, NULL, 'ORD-20261111-70B39258', NULL, 'TAKEAWAY', 'READY', 'PAID', NULL, NULL, NULL, 360.00, 0.00, 18.00, 0.00, 378.00, 378.00, 0.00, NULL, '2026-11-11 17:26:29', NULL, NULL, '2026-11-11 11:56:29', '2026-11-12 04:47:12'),
(2, 1, 1, NULL, 1, NULL, 'ORD-20261111-13E6552B', NULL, 'TAKEAWAY', 'READY', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-11 17:37:25', NULL, NULL, '2026-11-11 12:07:25', '2026-11-12 04:47:32'),
(3, 1, 1, NULL, 1, NULL, 'ORD-20261111-3EEB22BC', NULL, 'DELIVERY', 'READY', 'PAID', 'KARTHIK.S', NULL, 'Gandhi Nagar', 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-11 17:38:12', NULL, NULL, '2026-11-11 12:08:12', '2026-11-12 04:57:43'),
(4, 1, 1, 1, 1, NULL, 'ORD-20261112-EBB89B6A', NULL, 'DINE_IN', 'COMPLETED', 'PAID', 'Ashok', NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-12 11:20:22', '2026-11-12 11:21:58', NULL, '2026-11-12 05:50:22', '2026-11-12 05:51:58'),
(5, 1, 1, 2, 1, NULL, 'ORD-20261112-2AFD035D', NULL, 'DINE_IN', 'PLACED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-12 11:27:19', NULL, NULL, '2026-11-12 05:57:19', '2026-11-12 05:57:19'),
(6, 1, 1, 1, 1, NULL, 'ORD-20261112-22D96E4C', NULL, 'DINE_IN', 'READY', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-12 11:47:17', NULL, NULL, '2026-11-12 06:17:17', '2026-11-12 06:18:39'),
(7, 1, 1, NULL, 1, NULL, 'ORD-20261113-9CE31F22', NULL, 'TAKEAWAY', 'PLACED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:07:52', NULL, NULL, '2026-11-13 06:37:52', '2026-11-13 06:37:52'),
(8, 1, 1, NULL, 1, NULL, 'ORD-20261113-C95A9144', NULL, 'TAKEAWAY', 'PLACED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:08:44', NULL, NULL, '2026-11-13 06:38:44', '2026-11-13 06:38:44'),
(9, 1, 1, NULL, 1, NULL, 'ORD-20261113-FFF77A84', NULL, 'TAKEAWAY', 'PLACED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:09:01', NULL, NULL, '2026-11-13 06:39:01', '2026-11-13 06:39:01'),
(10, 1, 1, NULL, 1, NULL, 'ORD-20261113-30978471', NULL, 'TAKEAWAY', 'PLACED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:09:48', NULL, NULL, '2026-11-13 06:39:48', '2026-11-13 06:39:48'),
(11, 1, 1, NULL, 1, NULL, 'ORD-20261113-95D71034', NULL, 'TAKEAWAY', 'COMPLETED', 'PAID', NULL, NULL, NULL, 360.00, 0.00, 18.00, 0.00, 378.00, 378.00, 0.00, NULL, '2026-11-13 12:12:30', '2026-11-13 12:13:53', NULL, '2026-11-13 06:42:30', '2026-11-13 06:43:53'),
(12, 1, 1, NULL, 1, NULL, 'ORD-20261113-8DF897BA', NULL, 'TAKEAWAY', 'PLACED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:18:06', NULL, NULL, '2026-11-13 06:48:06', '2026-11-13 06:48:06'),
(13, 1, 1, NULL, 1, NULL, 'ORD-20261113-CF66C336', NULL, 'TAKEAWAY', 'PLACED', 'PARTIAL', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 12.00, 177.00, NULL, '2026-11-13 12:18:20', NULL, NULL, '2026-11-13 06:48:20', '2026-11-13 06:48:20'),
(14, 1, 1, NULL, 1, NULL, 'ORD-20261113-1CBDA38B', NULL, 'TAKEAWAY', 'CANCELLED', 'PARTIAL', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 12.00, 177.00, NULL, '2026-11-13 12:19:11', NULL, '2026-11-13 12:25:35', '2026-11-13 06:49:11', '2026-11-13 06:55:35'),
(15, 1, 1, NULL, 1, NULL, 'ORD-20261113-C634745E', NULL, 'TAKEAWAY', 'READY', 'PAID', NULL, NULL, NULL, 360.00, 0.00, 18.00, 0.00, 378.00, 378.00, 0.00, NULL, '2026-11-13 12:30:23', NULL, NULL, '2026-11-13 07:00:23', '2026-11-17 10:48:32'),
(16, 1, 1, NULL, 1, NULL, 'ORD-20261113-3D2B17E9', NULL, 'TAKEAWAY', 'READY', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:50:43', NULL, NULL, '2026-11-13 07:20:43', '2026-11-17 10:48:31'),
(17, 1, 1, NULL, 1, NULL, 'ORD-20261113-CD685296', NULL, 'TAKEAWAY', 'READY', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 12:51:57', NULL, NULL, '2026-11-13 07:21:57', '2026-11-13 08:57:17'),
(18, 1, 1, NULL, 1, NULL, 'ORD-20261113-0ECCF3FB', NULL, 'TAKEAWAY', 'COMPLETED', 'PAID', NULL, NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-13 14:22:30', '2026-11-13 14:23:13', NULL, '2026-11-13 08:52:30', '2026-11-13 08:53:13'),
(19, 1, 1, NULL, 1, NULL, 'ORD-20261113-AB43B7E5', NULL, 'TAKEAWAY', 'COMPLETED', 'PAID', 'Surya', NULL, NULL, 570.00, 0.00, 28.50, 0.00, 598.50, 598.50, 0.00, NULL, '2026-11-13 14:31:17', '2026-11-13 14:32:10', NULL, '2026-11-13 09:01:17', '2026-11-13 09:02:10'),
(20, 1, 1, NULL, 1, NULL, 'ORD-20261113-2265CC8F', NULL, 'TAKEAWAY', 'PLACED', 'PAID', NULL, NULL, NULL, 190.00, 0.00, 9.50, 0.00, 199.50, 199.50, 0.00, NULL, '2026-11-13 15:27:09', NULL, NULL, '2026-11-13 09:57:09', '2026-11-13 09:57:09'),
(21, 1, 1, NULL, 1, NULL, 'ORD-20261117-4E6ED85E', NULL, 'TAKEAWAY', 'PLACED', 'PAID', 'Rahman', NULL, NULL, 160.00, 0.00, 8.00, 0.00, 168.00, 168.00, 0.00, NULL, '2026-11-17 12:22:36', NULL, NULL, '2026-11-17 06:52:36', '2026-11-17 06:52:36'),
(22, 1, 1, NULL, 1, NULL, 'ORD-20261117-CB00C4EF', NULL, 'TAKEAWAY', 'PLACED', 'PARTIAL', 'Gopal', NULL, NULL, 200.00, 0.00, 10.00, 0.00, 210.00, 200.00, 10.00, NULL, '2026-11-17 13:00:35', NULL, NULL, '2026-11-17 07:30:35', '2026-11-17 07:30:35'),
(23, 1, 1, NULL, 1, NULL, 'ORD-20261117-D42DD51C', NULL, 'TAKEAWAY', 'PLACED', 'PAID', 'SK', NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-17 14:25:23', '2026-11-17 14:25:28', NULL, '2026-11-17 08:55:23', '2026-11-17 08:55:28'),
(24, 1, 1, NULL, 1, NULL, 'ORD-20261117-8004C99C', NULL, 'TAKEAWAY', 'PLACED', 'PAID', 'AK', NULL, NULL, 180.00, 0.00, 9.00, 0.00, 189.00, 189.00, 0.00, NULL, '2026-11-17 14:25:53', NULL, NULL, '2026-11-17 08:55:53', '2026-11-17 08:55:53'),
(25, 1, 1, NULL, 1, NULL, 'ORD-20261117-AD69C10C', NULL, 'TAKEAWAY', 'PLACED', 'UNPAID', 'PK', NULL, NULL, 250.00, 0.00, 12.50, 0.00, 262.50, 0.00, 262.50, NULL, '2026-11-17 14:26:03', NULL, NULL, '2026-11-17 08:56:03', '2026-11-17 08:56:03'),
(26, 1, 1, NULL, 1, NULL, 'ORD-20261117-A8BFCED5', NULL, 'TAKEAWAY', 'CANCELLED', 'PARTIAL', 'PKS', NULL, NULL, 160.00, 0.00, 8.00, 0.00, 168.00, 100.00, 68.00, NULL, '2026-11-17 14:26:49', NULL, '2026-11-17 14:27:01', '2026-11-17 08:56:49', '2026-11-17 08:57:01'),
(27, 1, 1, NULL, 1, NULL, 'ORD-20261117-33D8D3E5', NULL, 'TAKEAWAY', 'PLACED', 'UNPAID', NULL, NULL, NULL, 200.00, 0.00, 10.00, 0.00, 210.00, 0.00, 210.00, NULL, '2026-11-17 14:36:58', NULL, NULL, '2026-11-17 09:06:58', '2026-11-17 09:06:58'),
(28, 1, 1, NULL, 1, NULL, 'ORD-20261117-65E2156E', NULL, 'TAKEAWAY', 'PLACED', 'PARTIAL', NULL, NULL, NULL, 160.00, 0.00, 8.00, 0.00, 168.00, 100.00, 68.00, NULL, '2026-11-17 14:41:57', NULL, NULL, '2026-11-17 09:11:57', '2026-11-17 09:11:57'),
(29, 1, 1, NULL, 1, NULL, 'ORD-20261117-68F99B55', NULL, 'TAKEAWAY', 'PREPARING', 'UNPAID', NULL, NULL, NULL, 340.00, 0.00, 17.00, 0.00, 357.00, 0.00, 357.00, NULL, '2026-11-17 15:45:55', NULL, NULL, '2026-11-17 10:15:55', '2026-11-17 10:48:34'),
(30, 1, 1, NULL, 1, NULL, 'ORD-20261117-F3C06FBC', NULL, 'TAKEAWAY', 'READY', 'UNPAID', NULL, NULL, NULL, 540.00, 0.00, 27.00, 0.00, 567.00, 0.00, 567.00, NULL, '2026-11-17 15:49:41', NULL, NULL, '2026-11-17 10:19:41', '2026-11-17 10:48:26');

-- --------------------------------------------------------

--
-- Table structure for table `order_items`
--

CREATE TABLE `order_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `menu_item_id` bigint(20) UNSIGNED NOT NULL,
  `item_name` varchar(150) NOT NULL,
  `food_type` enum('VEG','NON_VEG','EGG') NOT NULL DEFAULT 'VEG',
  `quantity` decimal(10,3) NOT NULL DEFAULT 1.000,
  `unit_price` decimal(12,2) NOT NULL,
  `gst_rate` decimal(5,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `taxable_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(12,2) NOT NULL DEFAULT 0.00,
  `item_notes` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `order_items`
--

INSERT INTO `order_items` (`id`, `restaurant_id`, `branch_id`, `order_id`, `menu_item_id`, `item_name`, `food_type`, `quantity`, `unit_price`, `gst_rate`, `discount_amount`, `taxable_amount`, `tax_amount`, `line_total`, `item_notes`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 1, 'Paneer Tikka', 'VEG', 2.000, 180.00, 5.00, 0.00, 360.00, 18.00, 378.00, NULL, '2026-11-11 11:56:29', '2026-11-11 11:56:29'),
(2, 1, 1, 2, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-11 12:07:25', '2026-11-11 12:07:25'),
(3, 1, 1, 3, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-11 12:08:12', '2026-11-11 12:08:12'),
(4, 1, 1, 4, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-12 05:50:22', '2026-11-12 05:50:22'),
(5, 1, 1, 5, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-12 05:57:19', '2026-11-12 05:57:19'),
(6, 1, 1, 6, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-12 06:17:17', '2026-11-12 06:17:17'),
(7, 1, 1, 7, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:37:52', '2026-11-13 06:37:52'),
(8, 1, 1, 8, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:38:44', '2026-11-13 06:38:44'),
(9, 1, 1, 9, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:39:01', '2026-11-13 06:39:01'),
(10, 1, 1, 10, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:39:48', '2026-11-13 06:39:48'),
(11, 1, 1, 11, 1, 'Paneer Tikka', 'VEG', 2.000, 180.00, 5.00, 0.00, 360.00, 18.00, 378.00, NULL, '2026-11-13 06:42:30', '2026-11-13 06:42:30'),
(12, 1, 1, 12, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:48:06', '2026-11-13 06:48:06'),
(13, 1, 1, 13, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:48:21', '2026-11-13 06:48:21'),
(14, 1, 1, 14, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 06:49:11', '2026-11-13 06:49:11'),
(15, 1, 1, 15, 1, 'Paneer Tikka', 'VEG', 2.000, 180.00, 5.00, 0.00, 360.00, 18.00, 378.00, NULL, '2026-11-13 07:00:23', '2026-11-13 07:00:23'),
(16, 1, 1, 16, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 07:20:43', '2026-11-13 07:20:43'),
(17, 1, 1, 17, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 07:21:57', '2026-11-13 07:21:57'),
(18, 1, 1, 18, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 08:52:30', '2026-11-13 08:52:30'),
(19, 1, 1, 19, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-13 09:01:17', '2026-11-13 09:01:17'),
(20, 1, 1, 19, 2, 'Tomato Rice', 'VEG', 1.000, 190.00, 5.00, 0.00, 190.00, 9.50, 199.50, NULL, '2026-11-13 09:01:17', '2026-11-13 09:01:17'),
(21, 1, 1, 19, 3, 'Chicken Rice', 'VEG', 1.000, 200.00, 5.00, 0.00, 200.00, 10.00, 210.00, NULL, '2026-11-13 09:01:17', '2026-11-13 09:01:17'),
(22, 1, 1, 20, 2, 'Tomato Rice', 'VEG', 1.000, 190.00, 5.00, 0.00, 190.00, 9.50, 199.50, NULL, '2026-11-13 09:57:09', '2026-11-13 09:57:09'),
(23, 1, 1, 21, 5, 'Chicken Lolipop 4ps', 'NON_VEG', 1.000, 160.00, 5.00, 0.00, 160.00, 8.00, 168.00, NULL, '2026-11-17 06:52:36', '2026-11-17 06:52:36'),
(24, 1, 1, 22, 3, 'Chicken Rice', 'NON_VEG', 1.000, 200.00, 5.00, 0.00, 200.00, 10.00, 210.00, NULL, '2026-11-17 07:30:35', '2026-11-17 07:30:35'),
(25, 1, 1, 23, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-17 08:55:23', '2026-11-17 08:55:23'),
(26, 1, 1, 24, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-17 08:55:53', '2026-11-17 08:55:53'),
(27, 1, 1, 25, 4, 'Chicken 65 250g', 'NON_VEG', 1.000, 250.00, 5.00, 0.00, 250.00, 12.50, 262.50, NULL, '2026-11-17 08:56:03', '2026-11-17 08:56:03'),
(28, 1, 1, 26, 5, 'Chicken Lolipop 4ps', 'NON_VEG', 1.000, 160.00, 5.00, 0.00, 160.00, 8.00, 168.00, NULL, '2026-11-17 08:56:49', '2026-11-17 08:56:49'),
(29, 1, 1, 27, 3, 'Chicken Rice', 'NON_VEG', 1.000, 200.00, 5.00, 0.00, 200.00, 10.00, 210.00, NULL, '2026-11-17 09:06:58', '2026-11-17 09:06:58'),
(30, 1, 1, 28, 5, 'Chicken Lolipop 4ps', 'NON_VEG', 1.000, 160.00, 5.00, 0.00, 160.00, 8.00, 168.00, NULL, '2026-11-17 09:11:57', '2026-11-17 09:11:57'),
(31, 1, 1, 29, 5, 'Chicken Lolipop 4ps', 'NON_VEG', 1.000, 160.00, 5.00, 0.00, 160.00, 8.00, 168.00, NULL, '2026-11-17 10:15:55', '2026-11-17 10:15:55'),
(32, 1, 1, 29, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-17 10:15:55', '2026-11-17 10:15:55'),
(33, 1, 1, 30, 1, 'Paneer Tikka', 'VEG', 1.000, 180.00, 5.00, 0.00, 180.00, 9.00, 189.00, NULL, '2026-11-17 10:19:41', '2026-11-17 10:19:41'),
(34, 1, 1, 30, 5, 'Chicken Lolipop 4ps', 'NON_VEG', 1.000, 160.00, 5.00, 0.00, 160.00, 8.00, 168.00, NULL, '2026-11-17 10:19:41', '2026-11-17 10:19:41'),
(35, 1, 1, 30, 3, 'Chicken Rice', 'NON_VEG', 1.000, 200.00, 5.00, 0.00, 200.00, 10.00, 210.00, NULL, '2026-11-17 10:19:41', '2026-11-17 10:19:41');

-- --------------------------------------------------------

--
-- Table structure for table `order_payments`
--

CREATE TABLE `order_payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `payment_method` enum('CASH','UPI','CARD','BANK_TRANSFER','OTHER') NOT NULL,
  `payment_status` enum('PENDING','SUCCESS','FAILED','REFUNDED') NOT NULL DEFAULT 'SUCCESS',
  `amount` decimal(12,2) NOT NULL,
  `transaction_reference` varchar(150) DEFAULT NULL,
  `payment_notes` varchar(500) DEFAULT NULL,
  `received_by_user_id` bigint(20) UNSIGNED NOT NULL,
  `paid_at` datetime DEFAULT NULL,
  `payment_provider` varchar(30) DEFAULT NULL,
  `provider_order_id` varchar(100) DEFAULT NULL,
  `provider_payment_id` varchar(100) DEFAULT NULL,
  `provider_signature` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `gateway_provider` varchar(30) DEFAULT NULL,
  `gateway_order_id` varchar(100) DEFAULT NULL,
  `gateway_payment_id` varchar(100) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `order_payments`
--

INSERT INTO `order_payments` (`id`, `restaurant_id`, `branch_id`, `order_id`, `payment_method`, `payment_status`, `amount`, `transaction_reference`, `payment_notes`, `received_by_user_id`, `paid_at`, `payment_provider`, `provider_order_id`, `provider_payment_id`, `provider_signature`, `created_at`, `updated_at`, `gateway_provider`, `gateway_order_id`, `gateway_payment_id`) VALUES
(1, 1, 1, 1, 'CASH', 'SUCCESS', 378.00, NULL, NULL, 1, '2026-11-11 17:26:29', NULL, NULL, NULL, NULL, '2026-11-11 11:56:29', '2026-11-11 11:56:29', NULL, NULL, NULL),
(2, 1, 1, 2, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-11 17:37:25', NULL, NULL, NULL, NULL, '2026-11-11 12:07:25', '2026-11-11 12:07:25', NULL, NULL, NULL),
(3, 1, 1, 3, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-11 17:38:12', NULL, NULL, NULL, NULL, '2026-11-11 12:08:12', '2026-11-11 12:08:12', NULL, NULL, NULL),
(4, 1, 1, 4, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-12 11:20:22', NULL, NULL, NULL, NULL, '2026-11-12 05:50:22', '2026-11-12 05:50:22', NULL, NULL, NULL),
(5, 1, 1, 5, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-12 11:27:19', NULL, NULL, NULL, NULL, '2026-11-12 05:57:19', '2026-11-12 05:57:19', NULL, NULL, NULL),
(6, 1, 1, 6, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-12 11:47:17', NULL, NULL, NULL, NULL, '2026-11-12 06:17:17', '2026-11-12 06:17:17', NULL, NULL, NULL),
(7, 1, 1, 7, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:07:52', NULL, NULL, NULL, NULL, '2026-11-13 06:37:52', '2026-11-13 06:37:52', NULL, NULL, NULL),
(8, 1, 1, 8, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:08:44', NULL, NULL, NULL, NULL, '2026-11-13 06:38:44', '2026-11-13 06:38:44', NULL, NULL, NULL),
(9, 1, 1, 9, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:09:01', NULL, NULL, NULL, NULL, '2026-11-13 06:39:01', '2026-11-13 06:39:01', NULL, NULL, NULL),
(10, 1, 1, 10, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:09:48', NULL, NULL, NULL, NULL, '2026-11-13 06:39:48', '2026-11-13 06:39:48', NULL, NULL, NULL),
(11, 1, 1, 11, 'CASH', 'SUCCESS', 378.00, NULL, NULL, 1, '2026-11-13 12:12:30', NULL, NULL, NULL, NULL, '2026-11-13 06:42:30', '2026-11-13 06:42:30', NULL, NULL, NULL),
(12, 1, 1, 12, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:18:06', NULL, NULL, NULL, NULL, '2026-11-13 06:48:06', '2026-11-13 06:48:06', NULL, NULL, NULL),
(13, 1, 1, 13, 'CASH', 'SUCCESS', 12.00, NULL, NULL, 1, '2026-11-13 12:18:21', NULL, NULL, NULL, NULL, '2026-11-13 06:48:21', '2026-11-13 06:48:21', NULL, NULL, NULL),
(14, 1, 1, 14, 'CASH', 'SUCCESS', 12.00, NULL, NULL, 1, '2026-11-13 12:19:11', NULL, NULL, NULL, NULL, '2026-11-13 06:49:11', '2026-11-13 06:49:11', NULL, NULL, NULL),
(15, 1, 1, 15, 'UPI', 'SUCCESS', 378.00, NULL, NULL, 1, '2026-11-13 12:30:23', NULL, NULL, NULL, NULL, '2026-11-13 07:00:23', '2026-11-13 07:00:23', NULL, NULL, NULL),
(16, 1, 1, 16, 'UPI', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:50:43', NULL, NULL, NULL, NULL, '2026-11-13 07:20:43', '2026-11-13 07:20:43', NULL, NULL, NULL),
(17, 1, 1, 17, 'UPI', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 12:51:57', NULL, NULL, NULL, NULL, '2026-11-13 07:21:57', '2026-11-13 07:21:57', NULL, NULL, NULL),
(18, 1, 1, 18, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-13 14:22:30', NULL, NULL, NULL, NULL, '2026-11-13 08:52:30', '2026-11-13 08:52:30', NULL, NULL, NULL),
(19, 1, 1, 19, 'CASH', 'SUCCESS', 598.50, NULL, NULL, 1, '2026-11-13 14:31:17', NULL, NULL, NULL, NULL, '2026-11-13 09:01:17', '2026-11-13 09:01:17', NULL, NULL, NULL),
(20, 1, 1, 20, 'CASH', 'SUCCESS', 199.50, NULL, NULL, 1, '2026-11-13 15:27:09', NULL, NULL, NULL, NULL, '2026-11-13 09:57:09', '2026-11-13 09:57:09', NULL, NULL, NULL),
(21, 1, 1, 21, 'UPI', 'SUCCESS', 168.00, NULL, NULL, 1, '2026-11-17 12:22:36', NULL, NULL, NULL, NULL, '2026-11-17 06:52:36', '2026-11-17 06:52:36', NULL, NULL, NULL),
(22, 1, 1, 22, 'UPI', 'SUCCESS', 200.00, NULL, NULL, 1, '2026-11-17 13:00:35', NULL, NULL, NULL, NULL, '2026-11-17 07:30:35', '2026-11-17 07:30:35', NULL, NULL, NULL),
(23, 1, 1, 23, 'CARD', 'SUCCESS', 189.00, 'ca630805-5eb7-46cb-ac9d-5100c40d4950', 'Development simulator: simulated card approval', 1, '2026-11-17 14:25:28', 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_ca630805-5eb7-46cb-ac9d-5100c40d4950', 'DEV_PAYMENT_ca630805-5eb7-46cb-ac9d-5100c40d4950', NULL, '2026-11-17 08:55:28', '2026-11-17 08:55:28', NULL, NULL, NULL),
(24, 1, 1, 24, 'CASH', 'SUCCESS', 189.00, NULL, NULL, 1, '2026-11-17 14:25:53', NULL, NULL, NULL, NULL, '2026-11-17 08:55:53', '2026-11-17 08:55:53', NULL, NULL, NULL),
(25, 1, 1, 25, 'CARD', 'FAILED', 262.50, '23715f50-25a7-43db-a720-051ae20ead91', 'Development simulator: simulated card decline', 1, NULL, 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_23715f50-25a7-43db-a720-051ae20ead91', 'DEV_PAYMENT_23715f50-25a7-43db-a720-051ae20ead91', NULL, '2026-11-17 08:56:05', '2026-11-17 08:56:05', NULL, NULL, NULL),
(26, 1, 1, 25, 'CARD', 'FAILED', 262.50, '0887db5e-2eb8-4643-a1f1-79c8fd1c8433', 'Development simulator: simulated card decline', 1, NULL, 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_0887db5e-2eb8-4643-a1f1-79c8fd1c8433', 'DEV_PAYMENT_0887db5e-2eb8-4643-a1f1-79c8fd1c8433', NULL, '2026-11-17 08:56:11', '2026-11-17 08:56:11', NULL, NULL, NULL),
(27, 1, 1, 25, 'CARD', 'FAILED', 262.50, '9d2fbc47-dbbd-4d1a-ac49-8323903f7fc1', 'Development simulator: simulated card decline', 1, NULL, 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_9d2fbc47-dbbd-4d1a-ac49-8323903f7fc1', 'DEV_PAYMENT_9d2fbc47-dbbd-4d1a-ac49-8323903f7fc1', NULL, '2026-11-17 08:56:12', '2026-11-17 08:56:12', NULL, NULL, NULL),
(28, 1, 1, 25, 'CARD', 'FAILED', 262.50, 'be0076c4-6488-45f3-b41f-7bf40a5ab65c', 'Development simulator: simulated card decline', 1, NULL, 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_be0076c4-6488-45f3-b41f-7bf40a5ab65c', 'DEV_PAYMENT_be0076c4-6488-45f3-b41f-7bf40a5ab65c', NULL, '2026-11-17 08:56:12', '2026-11-17 08:56:12', NULL, NULL, NULL),
(29, 1, 1, 25, 'CARD', 'FAILED', 262.50, '692b2760-1b11-41eb-b98d-6be078967baf', 'Development simulator: simulated card decline', 1, NULL, 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_692b2760-1b11-41eb-b98d-6be078967baf', 'DEV_PAYMENT_692b2760-1b11-41eb-b98d-6be078967baf', NULL, '2026-11-17 08:56:12', '2026-11-17 08:56:12', NULL, NULL, NULL),
(30, 1, 1, 25, 'CARD', 'FAILED', 262.50, '2f0d1303-0fe7-4f5b-834d-ff088f374903', 'Development simulator: simulated card decline', 1, NULL, 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_2f0d1303-0fe7-4f5b-834d-ff088f374903', 'DEV_PAYMENT_2f0d1303-0fe7-4f5b-834d-ff088f374903', NULL, '2026-11-17 08:56:12', '2026-11-17 08:56:12', NULL, NULL, NULL),
(31, 1, 1, 26, 'CARD', 'SUCCESS', 100.00, 'd82e63d3-6c8e-4e14-9c7f-e576a3d6f6e3', 'Development simulator: simulated card approval', 1, '2026-11-17 14:26:51', 'DEVELOPMENT_SIMULATOR', 'DEV_ORDER_d82e63d3-6c8e-4e14-9c7f-e576a3d6f6e3', 'DEV_PAYMENT_d82e63d3-6c8e-4e14-9c7f-e576a3d6f6e3', NULL, '2026-11-17 08:56:51', '2026-11-17 08:56:51', NULL, NULL, NULL),
(32, 1, 1, 28, 'UPI', 'SUCCESS', 100.00, NULL, NULL, 1, '2026-11-17 14:41:57', NULL, NULL, NULL, NULL, '2026-11-17 09:11:57', '2026-11-17 09:11:57', NULL, NULL, NULL),
(33, 1, 1, 29, 'UPI', 'PENDING', 300.00, NULL, NULL, 1, NULL, 'MANUAL_UPI', NULL, NULL, NULL, '2026-11-17 10:15:55', '2026-11-17 10:15:55', NULL, NULL, NULL),
(34, 1, 1, 30, 'UPI', 'PENDING', 567.00, NULL, NULL, 1, NULL, 'MANUAL_UPI', NULL, NULL, NULL, '2026-11-17 10:19:41', '2026-11-17 10:19:41', NULL, NULL, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `password_reset_tokens`
--

CREATE TABLE `password_reset_tokens` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `token_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `platform_admins`
--

CREATE TABLE `platform_admins` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `role` enum('super_admin','support_admin','billing_admin') NOT NULL DEFAULT 'support_admin',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchases`
--

CREATE TABLE `purchases` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_number` varchar(50) NOT NULL,
  `supplier_invoice_number` varchar(100) DEFAULT NULL,
  `purchase_date` date NOT NULL,
  `status` enum('DRAFT','RECEIVED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  `payment_status` enum('UNPAID','PARTIAL','PAID') NOT NULL DEFAULT 'UNPAID',
  `subtotal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `grand_total` decimal(12,2) NOT NULL DEFAULT 0.00,
  `amount_paid` decimal(12,2) NOT NULL DEFAULT 0.00,
  `balance_due` decimal(12,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `created_by_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `received_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `purchases`
--

INSERT INTO `purchases` (`id`, `restaurant_id`, `branch_id`, `supplier_id`, `purchase_number`, `supplier_invoice_number`, `purchase_date`, `status`, `payment_status`, `subtotal`, `discount_amount`, `tax_amount`, `grand_total`, `amount_paid`, `balance_due`, `notes`, `created_by_user_id`, `received_at`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 'PUR-20261112-A1A4EB0E', 'ABC-INV-001', '2026-11-12', 'RECEIVED', 'PAID', 600.00, 0.00, 30.00, 630.00, 630.00, 0.00, 'Test purchase', 1, '2026-11-12 14:23:14', '2026-11-12 08:52:05', '2026-11-12 08:56:39'),
(2, 1, 1, 1, 'PUR-20261112-EBF399F9', 'INV-002', '2026-11-12', 'RECEIVED', 'PAID', 50.00, 0.00, 0.00, 50.00, 50.00, 0.00, NULL, 1, '2026-11-12 14:39:21', '2026-11-12 09:09:09', '2026-11-12 09:09:42');

-- --------------------------------------------------------

--
-- Table structure for table `purchase_items`
--

CREATE TABLE `purchase_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_id` bigint(20) UNSIGNED NOT NULL,
  `inventory_item_id` bigint(20) UNSIGNED NOT NULL,
  `item_name` varchar(150) NOT NULL,
  `quantity` decimal(12,3) NOT NULL,
  `unit` varchar(30) NOT NULL,
  `unit_cost` decimal(12,2) NOT NULL DEFAULT 0.00,
  `gst_rate` decimal(5,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `taxable_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(12,2) NOT NULL DEFAULT 0.00,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `purchase_items`
--

INSERT INTO `purchase_items` (`id`, `restaurant_id`, `branch_id`, `purchase_id`, `inventory_item_id`, `item_name`, `quantity`, `unit`, `unit_cost`, `gst_rate`, `discount_amount`, `taxable_amount`, `tax_amount`, `line_total`, `created_at`) VALUES
(1, 1, 1, 1, 1, 'Rice', 10.000, 'kg', 60.00, 5.00, 0.00, 600.00, 30.00, 630.00, '2026-11-12 08:52:05'),
(2, 1, 1, 2, 2, 'Egg', 10.000, 'kg', 5.00, 0.00, 0.00, 50.00, 0.00, 50.00, '2026-11-12 09:09:09');

-- --------------------------------------------------------

--
-- Table structure for table `purchase_payments`
--

CREATE TABLE `purchase_payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_id` bigint(20) UNSIGNED NOT NULL,
  `payment_method` enum('CASH','UPI','CARD','BANK_TRANSFER','CHEQUE','OTHER') NOT NULL DEFAULT 'CASH',
  `amount` decimal(12,2) NOT NULL,
  `payment_date` datetime NOT NULL DEFAULT current_timestamp(),
  `transaction_reference` varchar(150) DEFAULT NULL,
  `payment_notes` text DEFAULT NULL,
  `received_by_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `purchase_payments`
--

INSERT INTO `purchase_payments` (`id`, `restaurant_id`, `branch_id`, `purchase_id`, `payment_method`, `amount`, `payment_date`, `transaction_reference`, `payment_notes`, `received_by_user_id`, `created_at`) VALUES
(1, 1, 1, 1, 'CASH', 300.00, '2026-11-12 00:00:00', 'CASH-001', 'Partial purchase payment', 1, '2026-11-12 08:55:18'),
(2, 1, 1, 1, 'UPI', 330.00, '2026-11-12 00:00:00', 'UPI-001', 'Final purchase payment', 1, '2026-11-12 08:56:39'),
(3, 1, 1, 2, 'CASH', 50.00, '2026-11-12 14:39:42', NULL, NULL, 1, '2026-11-12 09:09:42');

-- --------------------------------------------------------

--
-- Table structure for table `recipe_items`
--

CREATE TABLE `recipe_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `menu_item_id` bigint(20) UNSIGNED NOT NULL,
  `inventory_item_id` bigint(20) UNSIGNED NOT NULL,
  `quantity_required` decimal(12,3) NOT NULL,
  `unit` varchar(30) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `restaurants`
--

CREATE TABLE `restaurants` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `legal_name` varchar(190) NOT NULL,
  `display_name` varchar(150) NOT NULL,
  `slug` varchar(190) NOT NULL,
  `email` varchar(190) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `gstin` varchar(15) DEFAULT NULL,
  `address_line1` varchar(255) DEFAULT NULL,
  `address_line2` varchar(255) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `postal_code` varchar(20) DEFAULT NULL,
  `website` varchar(255) DEFAULT NULL,
  `logo_path` varchar(255) DEFAULT NULL,
  `country_code` char(2) NOT NULL DEFAULT 'IN',
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `timezone` varchar(60) NOT NULL DEFAULT 'Asia/Kolkata',
  `locale` varchar(20) NOT NULL DEFAULT 'en-IN',
  `status` enum('trial','active','suspended','cancelled') NOT NULL DEFAULT 'trial',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `bank_account_holder` varchar(150) DEFAULT NULL,
  `bank_name` varchar(150) DEFAULT NULL,
  `bank_account_number` varchar(50) DEFAULT NULL,
  `bank_ifsc_code` varchar(20) DEFAULT NULL,
  `bank_branch_name` varchar(150) DEFAULT NULL,
  `upi_id` varchar(150) DEFAULT NULL,
  `upi_payee_name` varchar(150) DEFAULT NULL,
  `upi_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `show_bank_details_on_invoice` tinyint(1) NOT NULL DEFAULT 1,
  `show_upi_qr_on_invoice` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `restaurants`
--

INSERT INTO `restaurants` (`id`, `legal_name`, `display_name`, `slug`, `email`, `phone`, `gstin`, `address_line1`, `address_line2`, `city`, `state`, `postal_code`, `website`, `logo_path`, `country_code`, `currency_code`, `timezone`, `locale`, `status`, `created_at`, `updated_at`, `bank_account_holder`, `bank_name`, `bank_account_number`, `bank_ifsc_code`, `bank_branch_name`, `upi_id`, `upi_payee_name`, `upi_enabled`, `show_bank_details_on_invoice`, `show_upi_qr_on_invoice`) VALUES
(1, 'Demo Restaurant', 'SK', 'demo-restaurant-4479a4', 'owner@testrestaurant.com', '9876543210', '29ABCDE1234F1Z5', 'Gandhi Nagar', NULL, 'Krishnagiri', 'Tamil Nadu', '635002', NULL, '/uploads/restaurant-logos/a0d0e085-b083-4de1-9a43-6b9e95f14a9e.jpeg', 'In', 'INR', 'Asia/Kolkata', 'en-IN', 'trial', '2026-11-11 07:32:22', '2026-11-13 07:19:52', 'Karthik S Owner', 'Indian Bank', '123987456', 'IDIB000B009', 'Gandhi Road', 'restaurantsk@ibi', 'KarthiOwner', 1, 1, 1),
(2, 'A2B', 'A2B', 'a2b-ec02c1', 'rahul@gmail.com', '1234567890', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'IN', 'INR', 'Asia/Kolkata', 'en-IN', 'trial', '2026-11-11 07:47:40', '2026-11-11 07:47:40', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, 1, 1);

-- --------------------------------------------------------

--
-- Table structure for table `restaurant_memberships`
--

CREATE TABLE `restaurant_memberships` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `role` enum('owner','admin','manager','cashier','kitchen','staff') NOT NULL DEFAULT 'staff',
  `status` enum('active','invited','suspended') NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `restaurant_memberships`
--

INSERT INTO `restaurant_memberships` (`id`, `restaurant_id`, `user_id`, `branch_id`, `role`, `status`, `created_at`, `updated_at`) VALUES
(1, 1, 1, NULL, 'owner', 'active', '2026-11-11 07:32:22', '2026-11-11 07:32:22'),
(2, 2, 2, NULL, 'owner', 'active', '2026-11-11 07:47:40', '2026-11-11 07:47:40'),
(3, 1, 3, 1, 'staff', 'active', '2026-11-12 10:19:07', '2026-11-12 10:21:10');

-- --------------------------------------------------------

--
-- Table structure for table `stock_transactions`
--

CREATE TABLE `stock_transactions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `inventory_item_id` bigint(20) UNSIGNED NOT NULL,
  `transaction_type` enum('PURCHASE','USAGE','WASTAGE','ADJUSTMENT_IN','ADJUSTMENT_OUT','RETURN') NOT NULL,
  `quantity` decimal(12,3) NOT NULL,
  `quantity_before` decimal(12,3) NOT NULL,
  `quantity_after` decimal(12,3) NOT NULL,
  `unit_cost` decimal(12,2) NOT NULL DEFAULT 0.00,
  `reference_type` varchar(50) DEFAULT NULL,
  `reference_id` bigint(20) UNSIGNED DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_by_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `stock_transactions`
--

INSERT INTO `stock_transactions` (`id`, `restaurant_id`, `branch_id`, `inventory_item_id`, `transaction_type`, `quantity`, `quantity_before`, `quantity_after`, `unit_cost`, `reference_type`, `reference_id`, `notes`, `created_by_user_id`, `created_at`) VALUES
(1, 1, 1, 1, 'PURCHASE', 50.000, 0.000, 50.000, 55.00, NULL, NULL, 'Opening rice stock - Hosur Main Branch', 1, '2026-11-12 06:31:18'),
(2, 1, 1, 1, 'WASTAGE', 2.000, 50.000, 48.000, 55.00, NULL, NULL, '2 kg rice damaged during storage', 1, '2026-11-12 06:43:05'),
(3, 1, 1, 2, 'PURCHASE', 12.000, 0.000, 12.000, 5.00, NULL, NULL, NULL, 1, '2026-11-12 07:21:09'),
(4, 1, 1, 2, 'ADJUSTMENT_IN', 10.000, 12.000, 22.000, 50.00, NULL, NULL, NULL, 1, '2026-11-12 07:21:50'),
(5, 1, 1, 1, 'PURCHASE', 10.000, 48.000, 58.000, 60.00, 'PURCHASE', 1, 'Purchase received: PUR-20261112-A1A4EB0E', 1, '2026-11-12 08:53:14'),
(6, 1, 1, 2, 'PURCHASE', 10.000, 22.000, 32.000, 5.00, 'PURCHASE', 2, 'Purchase received: PUR-20261112-EBF399F9', 1, '2026-11-12 09:09:21');

-- --------------------------------------------------------

--
-- Table structure for table `suppliers`
--

CREATE TABLE `suppliers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `restaurant_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_name` varchar(150) NOT NULL,
  `contact_person` varchar(150) DEFAULT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `gst_number` varchar(20) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `postal_code` varchar(15) DEFAULT NULL,
  `opening_balance` decimal(12,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `suppliers`
--

INSERT INTO `suppliers` (`id`, `restaurant_id`, `supplier_name`, `contact_person`, `phone`, `email`, `gst_number`, `address`, `city`, `state`, `postal_code`, `opening_balance`, `notes`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'ABC Food Suppliers', 'Ramesh', '9876543210', 'abcfood@example.com', '33ABCDE1234F1Z5', 'Hosur Main Road', 'Hosur', 'Tamil Nadu', '635109', 0.00, 'Test supplier', 1, '2026-11-12 08:32:26', '2026-11-12 08:32:26');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(150) NOT NULL,
  `email` varchar(190) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `name`, `email`, `phone`, `password_hash`, `email_verified_at`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'Test Owner', 'owner@testrestaurant.com', '9876543210', '$2b$12$h0X7f3Pt2Q9Z6ODtGbUeue.d.rdcxjUyEyUoBavgJbBIflU3pTcQG', NULL, 1, '2026-11-11 07:32:22', '2026-11-11 07:32:22'),
(2, 'Rahul', 'rahul@gmail.com', '1234567890', '$2b$12$h619so43xFFyHIEIOajLg.fD.XpJbsmE.2pFeCubgrtwZ8sGyk2Pq', NULL, 1, '2026-11-11 07:47:40', '2026-11-11 07:47:40'),
(3, 'Test Cashier Updated', 'cashier@testrestaurant.com', '9876543213', '$2b$12$J14ly00FGpSUZAlBX3M29uz6Aye.kBW0i/gO7YltsX/9FkWiNPxOW', NULL, 1, '2026-11-12 10:19:07', '2026-11-12 10:20:20');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `auth_sessions`
--
ALTER TABLE `auth_sessions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `refresh_token_hash` (`refresh_token_hash`),
  ADD KEY `idx_session_user` (`user_id`);

--
-- Indexes for table `branches`
--
ALTER TABLE `branches`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_branch_code` (`restaurant_id`,`branch_code`),
  ADD UNIQUE KEY `uq_restaurant_branch` (`restaurant_id`,`id`);

--
-- Indexes for table `branch_inventory`
--
ALTER TABLE `branch_inventory`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_branch_inventory_item` (`restaurant_id`,`branch_id`,`inventory_item_id`),
  ADD KEY `idx_branch_inventory_stock` (`restaurant_id`,`branch_id`,`current_quantity`),
  ADD KEY `fk_branch_inventory_item` (`restaurant_id`,`inventory_item_id`);

--
-- Indexes for table `branch_menu_items`
--
ALTER TABLE `branch_menu_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_branch_menu_item` (`branch_id`,`menu_item_id`),
  ADD KEY `fk_branch_menu_branch` (`restaurant_id`,`branch_id`),
  ADD KEY `fk_branch_menu_item` (`restaurant_id`,`menu_item_id`);

--
-- Indexes for table `branch_settings`
--
ALTER TABLE `branch_settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_branch_settings` (`branch_id`),
  ADD KEY `fk_branch_settings_branch` (`restaurant_id`,`branch_id`);

--
-- Indexes for table `customers`
--
ALTER TABLE `customers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_customers_restaurant_id` (`restaurant_id`,`id`),
  ADD KEY `idx_customers_restaurant_name` (`restaurant_id`,`customer_name`),
  ADD KEY `idx_customers_restaurant_phone` (`restaurant_id`,`phone`),
  ADD KEY `idx_customers_restaurant_email` (`restaurant_id`,`email`);

--
-- Indexes for table `dining_tables`
--
ALTER TABLE `dining_tables`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_dining_table_number` (`branch_id`,`table_number`),
  ADD UNIQUE KEY `uq_dining_table_tenant` (`restaurant_id`,`branch_id`,`id`);

--
-- Indexes for table `email_verification_tokens`
--
ALTER TABLE `email_verification_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token_hash` (`token_hash`),
  ADD KEY `fk_verification_user` (`user_id`);

--
-- Indexes for table `inventory_categories`
--
ALTER TABLE `inventory_categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_inventory_category_tenant` (`restaurant_id`,`id`),
  ADD UNIQUE KEY `uq_inventory_category_name` (`restaurant_id`,`category_name`);

--
-- Indexes for table `inventory_items`
--
ALTER TABLE `inventory_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_inventory_item_tenant` (`restaurant_id`,`id`),
  ADD UNIQUE KEY `uq_inventory_item_code` (`restaurant_id`,`item_code`),
  ADD KEY `idx_inventory_item_category` (`restaurant_id`,`category_id`);

--
-- Indexes for table `menu_categories`
--
ALTER TABLE `menu_categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_restaurant_category_name` (`restaurant_id`,`category_name`),
  ADD UNIQUE KEY `unique_restaurant_category_id` (`restaurant_id`,`id`);

--
-- Indexes for table `menu_items`
--
ALTER TABLE `menu_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_restaurant_menu_item` (`restaurant_id`,`id`),
  ADD UNIQUE KEY `unique_restaurant_item_code` (`restaurant_id`,`item_code`),
  ADD KEY `idx_menu_items_category` (`restaurant_id`,`category_id`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_order_number` (`restaurant_id`,`branch_id`,`order_number`),
  ADD UNIQUE KEY `uq_restaurant_branch_order` (`restaurant_id`,`branch_id`,`id`),
  ADD UNIQUE KEY `uq_invoice_number` (`restaurant_id`,`branch_id`,`invoice_number`),
  ADD KEY `idx_orders_status` (`restaurant_id`,`branch_id`,`order_status`),
  ADD KEY `idx_orders_created` (`restaurant_id`,`branch_id`,`created_at`),
  ADD KEY `fk_orders_created_by` (`created_by_user_id`),
  ADD KEY `idx_orders_table` (`restaurant_id`,`branch_id`,`table_id`),
  ADD KEY `idx_orders_restaurant_customer` (`restaurant_id`,`customer_id`);

--
-- Indexes for table `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_order_items_order` (`restaurant_id`,`branch_id`,`order_id`),
  ADD KEY `idx_order_items_menu` (`restaurant_id`,`menu_item_id`);

--
-- Indexes for table `order_payments`
--
ALTER TABLE `order_payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_gateway_order_id` (`gateway_order_id`),
  ADD UNIQUE KEY `uq_gateway_payment_id` (`gateway_payment_id`),
  ADD UNIQUE KEY `uq_order_payments_provider_order` (`restaurant_id`,`payment_provider`,`provider_order_id`),
  ADD UNIQUE KEY `uq_order_payments_provider_payment` (`restaurant_id`,`payment_provider`,`provider_payment_id`),
  ADD KEY `idx_order_payments_order` (`restaurant_id`,`branch_id`,`order_id`),
  ADD KEY `fk_order_payments_user` (`received_by_user_id`);

--
-- Indexes for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token_hash` (`token_hash`),
  ADD KEY `fk_password_reset_user` (`user_id`);

--
-- Indexes for table `platform_admins`
--
ALTER TABLE `platform_admins`
  ADD PRIMARY KEY (`user_id`);

--
-- Indexes for table `purchases`
--
ALTER TABLE `purchases`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_purchase_number` (`restaurant_id`,`branch_id`,`purchase_number`),
  ADD UNIQUE KEY `uq_purchase_restaurant_branch_id` (`restaurant_id`,`branch_id`,`id`),
  ADD KEY `idx_purchase_supplier` (`restaurant_id`,`supplier_id`),
  ADD KEY `idx_purchase_date` (`restaurant_id`,`branch_id`,`purchase_date`),
  ADD KEY `idx_purchase_status` (`restaurant_id`,`branch_id`,`status`),
  ADD KEY `fk_purchase_user` (`created_by_user_id`);

--
-- Indexes for table `purchase_items`
--
ALTER TABLE `purchase_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_purchase_items_purchase` (`restaurant_id`,`branch_id`,`purchase_id`),
  ADD KEY `idx_purchase_items_inventory` (`restaurant_id`,`inventory_item_id`);

--
-- Indexes for table `purchase_payments`
--
ALTER TABLE `purchase_payments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_purchase_payment_header` (`restaurant_id`,`branch_id`,`purchase_id`),
  ADD KEY `fk_purchase_payment_user` (`received_by_user_id`);

--
-- Indexes for table `recipe_items`
--
ALTER TABLE `recipe_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_recipe_menu_inventory` (`restaurant_id`,`menu_item_id`,`inventory_item_id`),
  ADD KEY `fk_recipe_inventory_item` (`restaurant_id`,`inventory_item_id`);

--
-- Indexes for table `restaurants`
--
ALTER TABLE `restaurants`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `slug` (`slug`);

--
-- Indexes for table `restaurant_memberships`
--
ALTER TABLE `restaurant_memberships`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_restaurant_user` (`restaurant_id`,`user_id`),
  ADD KEY `fk_membership_user` (`user_id`),
  ADD KEY `fk_membership_branch` (`restaurant_id`,`branch_id`);

--
-- Indexes for table `stock_transactions`
--
ALTER TABLE `stock_transactions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_stock_transaction_history` (`restaurant_id`,`branch_id`,`inventory_item_id`,`created_at`),
  ADD KEY `fk_stock_transaction_user` (`created_by_user_id`);

--
-- Indexes for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_supplier_restaurant_id` (`restaurant_id`,`id`),
  ADD KEY `idx_supplier_restaurant` (`restaurant_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `auth_sessions`
--
ALTER TABLE `auth_sessions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `branches`
--
ALTER TABLE `branches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `branch_inventory`
--
ALTER TABLE `branch_inventory`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `branch_menu_items`
--
ALTER TABLE `branch_menu_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `branch_settings`
--
ALTER TABLE `branch_settings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `customers`
--
ALTER TABLE `customers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `dining_tables`
--
ALTER TABLE `dining_tables`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `email_verification_tokens`
--
ALTER TABLE `email_verification_tokens`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `inventory_categories`
--
ALTER TABLE `inventory_categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `inventory_items`
--
ALTER TABLE `inventory_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `menu_categories`
--
ALTER TABLE `menu_categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `menu_items`
--
ALTER TABLE `menu_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=31;

--
-- AUTO_INCREMENT for table `order_items`
--
ALTER TABLE `order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=36;

--
-- AUTO_INCREMENT for table `order_payments`
--
ALTER TABLE `order_payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=35;

--
-- AUTO_INCREMENT for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchases`
--
ALTER TABLE `purchases`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `purchase_items`
--
ALTER TABLE `purchase_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `purchase_payments`
--
ALTER TABLE `purchase_payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `recipe_items`
--
ALTER TABLE `recipe_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `restaurants`
--
ALTER TABLE `restaurants`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `restaurant_memberships`
--
ALTER TABLE `restaurant_memberships`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `stock_transactions`
--
ALTER TABLE `stock_transactions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `suppliers`
--
ALTER TABLE `suppliers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `auth_sessions`
--
ALTER TABLE `auth_sessions`
  ADD CONSTRAINT `fk_session_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `branches`
--
ALTER TABLE `branches`
  ADD CONSTRAINT `fk_branch_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`);

--
-- Constraints for table `branch_inventory`
--
ALTER TABLE `branch_inventory`
  ADD CONSTRAINT `fk_branch_inventory_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_branch_inventory_item` FOREIGN KEY (`restaurant_id`,`inventory_item_id`) REFERENCES `inventory_items` (`restaurant_id`, `id`) ON UPDATE CASCADE;

--
-- Constraints for table `branch_menu_items`
--
ALTER TABLE `branch_menu_items`
  ADD CONSTRAINT `fk_branch_menu_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_branch_menu_item` FOREIGN KEY (`restaurant_id`,`menu_item_id`) REFERENCES `menu_items` (`restaurant_id`, `id`) ON DELETE CASCADE;

--
-- Constraints for table `branch_settings`
--
ALTER TABLE `branch_settings`
  ADD CONSTRAINT `fk_branch_settings_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`) ON DELETE CASCADE;

--
-- Constraints for table `customers`
--
ALTER TABLE `customers`
  ADD CONSTRAINT `fk_customers_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON UPDATE CASCADE;

--
-- Constraints for table `dining_tables`
--
ALTER TABLE `dining_tables`
  ADD CONSTRAINT `fk_dining_tables_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `email_verification_tokens`
--
ALTER TABLE `email_verification_tokens`
  ADD CONSTRAINT `fk_verification_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `inventory_categories`
--
ALTER TABLE `inventory_categories`
  ADD CONSTRAINT `fk_inventory_categories_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `inventory_items`
--
ALTER TABLE `inventory_items`
  ADD CONSTRAINT `fk_inventory_items_category` FOREIGN KEY (`restaurant_id`,`category_id`) REFERENCES `inventory_categories` (`restaurant_id`, `id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_inventory_items_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `menu_categories`
--
ALTER TABLE `menu_categories`
  ADD CONSTRAINT `fk_menu_categories_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `menu_items`
--
ALTER TABLE `menu_items`
  ADD CONSTRAINT `fk_menu_items_category` FOREIGN KEY (`restaurant_id`,`category_id`) REFERENCES `menu_categories` (`restaurant_id`, `id`),
  ADD CONSTRAINT `fk_menu_items_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `fk_orders_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`),
  ADD CONSTRAINT `fk_orders_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_orders_customer` FOREIGN KEY (`restaurant_id`,`customer_id`) REFERENCES `customers` (`restaurant_id`, `id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_orders_dining_table` FOREIGN KEY (`restaurant_id`,`branch_id`,`table_id`) REFERENCES `dining_tables` (`restaurant_id`, `branch_id`, `id`) ON UPDATE CASCADE;

--
-- Constraints for table `order_items`
--
ALTER TABLE `order_items`
  ADD CONSTRAINT `fk_order_items_menu` FOREIGN KEY (`restaurant_id`,`menu_item_id`) REFERENCES `menu_items` (`restaurant_id`, `id`),
  ADD CONSTRAINT `fk_order_items_order` FOREIGN KEY (`restaurant_id`,`branch_id`,`order_id`) REFERENCES `orders` (`restaurant_id`, `branch_id`, `id`) ON DELETE CASCADE;

--
-- Constraints for table `order_payments`
--
ALTER TABLE `order_payments`
  ADD CONSTRAINT `fk_order_payments_order` FOREIGN KEY (`restaurant_id`,`branch_id`,`order_id`) REFERENCES `orders` (`restaurant_id`, `branch_id`, `id`),
  ADD CONSTRAINT `fk_order_payments_user` FOREIGN KEY (`received_by_user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD CONSTRAINT `fk_password_reset_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `platform_admins`
--
ALTER TABLE `platform_admins`
  ADD CONSTRAINT `fk_platform_admin_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `purchases`
--
ALTER TABLE `purchases`
  ADD CONSTRAINT `fk_purchase_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`),
  ADD CONSTRAINT `fk_purchase_supplier` FOREIGN KEY (`restaurant_id`,`supplier_id`) REFERENCES `suppliers` (`restaurant_id`, `id`),
  ADD CONSTRAINT `fk_purchase_user` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `purchase_items`
--
ALTER TABLE `purchase_items`
  ADD CONSTRAINT `fk_purchase_item_header` FOREIGN KEY (`restaurant_id`,`branch_id`,`purchase_id`) REFERENCES `purchases` (`restaurant_id`, `branch_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_purchase_item_inventory` FOREIGN KEY (`restaurant_id`,`inventory_item_id`) REFERENCES `inventory_items` (`restaurant_id`, `id`);

--
-- Constraints for table `purchase_payments`
--
ALTER TABLE `purchase_payments`
  ADD CONSTRAINT `fk_purchase_payment_header` FOREIGN KEY (`restaurant_id`,`branch_id`,`purchase_id`) REFERENCES `purchases` (`restaurant_id`, `branch_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_purchase_payment_user` FOREIGN KEY (`received_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `recipe_items`
--
ALTER TABLE `recipe_items`
  ADD CONSTRAINT `fk_recipe_inventory_item` FOREIGN KEY (`restaurant_id`,`inventory_item_id`) REFERENCES `inventory_items` (`restaurant_id`, `id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_recipe_menu_item` FOREIGN KEY (`restaurant_id`,`menu_item_id`) REFERENCES `menu_items` (`restaurant_id`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `restaurant_memberships`
--
ALTER TABLE `restaurant_memberships`
  ADD CONSTRAINT `fk_membership_branch` FOREIGN KEY (`restaurant_id`,`branch_id`) REFERENCES `branches` (`restaurant_id`, `id`),
  ADD CONSTRAINT `fk_membership_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`),
  ADD CONSTRAINT `fk_membership_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `stock_transactions`
--
ALTER TABLE `stock_transactions`
  ADD CONSTRAINT `fk_stock_transaction_branch_inventory` FOREIGN KEY (`restaurant_id`,`branch_id`,`inventory_item_id`) REFERENCES `branch_inventory` (`restaurant_id`, `branch_id`, `inventory_item_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_stock_transaction_user` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD CONSTRAINT `fk_supplier_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
