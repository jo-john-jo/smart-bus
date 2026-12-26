-- ============================================================
-- Smart Bus Express — InfinityFree MySQL Export
-- Target Database : if0_43706067_smartbus
-- MySQL Host      : sql304.infinityfree.com
-- MySQL User      : if0_43706067
-- Import Note     : Select "if0_43706067_smartbus" in phpMyAdmin
--                   first, then import this file. (No CREATE
--                   DATABASE or USE statements are included so
--                   InfinityFree phpMyAdmin will not error.)
-- ============================================================

SET NAMES utf8mb4;
SET TIME_ZONE = '+03:00';
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `ticket_events`;
DROP TABLE IF EXISTS `reviews`;
DROP TABLE IF EXISTS `payments`;
DROP TABLE IF EXISTS `ticket_addons`;
DROP TABLE IF EXISTS `ticket_seats`;
DROP TABLE IF EXISTS `tickets`;
DROP TABLE IF EXISTS `trips`;
DROP TABLE IF EXISTS `trip_schedules`;
DROP TABLE IF EXISTS `routes`;
DROP TABLE IF EXISTS `buses`;
DROP TABLE IF EXISTS `drivers`;
DROP TABLE IF EXISTS `bus_classes`;
DROP TABLE IF EXISTS `cities`;
DROP TABLE IF EXISTS `travel_extras`;
DROP TABLE IF EXISTS `promo_codes`;
DROP TABLE IF EXISTS `payment_methods`;
DROP TABLE IF EXISTS `admin_users`;
DROP TABLE IF EXISTS `settings`;

CREATE TABLE `settings` (
  `setting_key` VARCHAR(80) NOT NULL,
  `setting_value` TEXT NULL,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `cities` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `distance_from_addis_km` INT NOT NULL DEFAULT 0,
  `weather_temp` VARCHAR(20) NULL,
  `weather_condition` VARCHAR(80) NULL,
  `weather_icon` VARCHAR(40) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cities_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `bus_classes` (
  `code` VARCHAR(40) NOT NULL,
  `type_name` VARCHAR(100) NOT NULL,
  `price_etb` DECIMAL(10,2) NOT NULL,
  `tagline` VARCHAR(255) NULL,
  `description` TEXT NULL,
  `badge_color` VARCHAR(160) NULL,
  `speed_factor` DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  `sort_order` INT NOT NULL DEFAULT 0,
  `amenities` JSON NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `drivers` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(40) NOT NULL,
  `avatar_url` VARCHAR(255) NULL,
  `rating` DECIMAL(3,2) NOT NULL DEFAULT 4.80,
  `trips_completed` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `buses` (
  `id` VARCHAR(40) NOT NULL,
  `bus_number` VARCHAR(120) NOT NULL,
  `model` VARCHAR(120) NOT NULL,
  `plate_number` VARCHAR(40) NOT NULL,
  `driver_id` INT NULL,
  `class_code` VARCHAR(40) NOT NULL,
  `departure_time` TIME NOT NULL DEFAULT '07:00:00',
  `base_duration_hours` DECIMAL(5,2) NOT NULL DEFAULT 5.00,
  `total_seats` INT NOT NULL DEFAULT 24,
  `has_wifi` TINYINT(1) NOT NULL DEFAULT 1,
  `has_ac` TINYINT(1) NOT NULL DEFAULT 1,
  `has_power_outlets` TINYINT(1) NOT NULL DEFAULT 1,
  `has_refreshments` TINYINT(1) NOT NULL DEFAULT 0,
  `has_restroom` TINYINT(1) NOT NULL DEFAULT 0,
  `operational_status` ENUM('ACTIVE','MAINTENANCE') NOT NULL DEFAULT 'ACTIVE',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_buses_driver` (`driver_id`),
  KEY `idx_buses_class` (`class_code`),
  CONSTRAINT `fk_buses_driver` FOREIGN KEY (`driver_id`) REFERENCES `drivers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_buses_class` FOREIGN KEY (`class_code`) REFERENCES `bus_classes` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `travel_extras` (
  `code` VARCHAR(40) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `price_etb` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `icon` VARCHAR(40) NULL,
  `description` VARCHAR(255) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `promo_codes` (
  `code` VARCHAR(40) NOT NULL,
  `label` VARCHAR(160) NOT NULL,
  `discount_percent` INT NOT NULL DEFAULT 0,
  `flat_discount_etb` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `expires_at` DATETIME NULL,
  `max_uses` INT NULL,
  `times_used` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payment_methods` (
  `code` VARCHAR(40) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `full_name` VARCHAR(160) NOT NULL,
  `description` VARCHAR(255) NULL,
  `icon` VARCHAR(40) NULL,
  `accent` VARCHAR(120) NULL,
  `badge_color` VARCHAR(160) NULL,
  `account_label` VARCHAR(80) NULL,
  `default_account` VARCHAR(120) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `routes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `from_city_id` INT NOT NULL,
  `to_city_id` INT NOT NULL,
  `distance_km` INT NOT NULL,
  `duration_hours` DECIMAL(5,2) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_routes_from` (`from_city_id`),
  KEY `idx_routes_to` (`to_city_id`),
  CONSTRAINT `fk_routes_from` FOREIGN KEY (`from_city_id`) REFERENCES `cities` (`id`),
  CONSTRAINT `fk_routes_to` FOREIGN KEY (`to_city_id`) REFERENCES `cities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `trip_schedules` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `route_id` INT NOT NULL,
  `bus_id` VARCHAR(40) NULL,
  `direction` ENUM('OUTBOUND','RETURN') NOT NULL DEFAULT 'OUTBOUND',
  `departure_time` TIME NOT NULL,
  `bay` VARCHAR(40) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_sched_route` (`route_id`),
  KEY `idx_sched_bus` (`bus_id`),
  CONSTRAINT `fk_sched_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sched_bus` FOREIGN KEY (`bus_id`) REFERENCES `buses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `trips` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `schedule_id` INT NULL,
  `route_id` INT NOT NULL,
  `bus_id` VARCHAR(40) NULL,
  `direction` ENUM('OUTBOUND','RETURN') NOT NULL DEFAULT 'OUTBOUND',
  `travel_date` DATE NOT NULL,
  `departure_time` TIME NOT NULL,
  `arrival_time` TIME NULL,
  `bay` VARCHAR(40) NULL,
  `status` ENUM('SCHEDULED','BOARDING','DEPARTED','ARRIVED','CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_trips_date` (`travel_date`),
  KEY `idx_trips_route` (`route_id`),
  KEY `idx_trips_bus` (`bus_id`),
  CONSTRAINT `fk_trips_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`),
  CONSTRAINT `fk_trips_bus` FOREIGN KEY (`bus_id`) REFERENCES `buses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `admin_users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(160) NULL,
  `role` VARCHAR(40) NOT NULL DEFAULT 'ADMIN',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `last_login_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `tickets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_code` VARCHAR(40) NOT NULL,
  `owner_token` VARCHAR(120) NULL,
  `passenger_name` VARCHAR(140) NOT NULL,
  `passenger_phone` VARCHAR(40) NOT NULL,
  `passenger_email` VARCHAR(160) NULL,
  `emergency_contact` VARCHAR(80) NULL,
  `gender` VARCHAR(20) NULL,
  `meal_preference` VARCHAR(40) NULL,
  `assistance` VARCHAR(120) NULL,
  `bus_id` VARCHAR(40) NULL,
  `from_city_id` INT NOT NULL,
  `to_city_id` INT NOT NULL,
  `bus_class_code` VARCHAR(40) NOT NULL,
  `trip_type` ENUM('one-way','round-trip') NOT NULL DEFAULT 'one-way',
  `seat_count` INT NOT NULL DEFAULT 1,
  `unit_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `base_fare` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `extras_total` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `subtotal` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `total_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `promo_code` VARCHAR(40) NULL,
  `travel_date` DATE NOT NULL,
  `return_date` DATE NULL,
  `departure_time` TIME NOT NULL,
  `arrival_time` TIME NULL,
  `duration_hours` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `distance_km` INT NOT NULL DEFAULT 0,
  `payment_method_code` VARCHAR(40) NULL,
  `payment_account` VARCHAR(120) NULL,
  `trip_id` INT NULL,
  `return_trip_id` INT NULL,
  `status` ENUM('PENDING_PAYMENT','CONFIRMED','BOARDED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
  `expires_at` DATETIME NULL,
  `issued_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tickets_code` (`ticket_code`),
  KEY `idx_tickets_date` (`travel_date`),
  KEY `idx_tickets_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `ticket_seats` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `trip_id` INT NULL,
  `seat_number` INT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_tseats_ticket` (`ticket_id`),
  CONSTRAINT `fk_tseats_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `ticket_addons` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `extra_code` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_taddons_ticket` (`ticket_id`),
  CONSTRAINT `fk_taddons_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `method_code` VARCHAR(40) NOT NULL,
  `reference` VARCHAR(120) NULL,
  `amount_etb` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('PENDING','PAID','REFUNDED','VOID') NOT NULL DEFAULT 'PENDING',
  `paid_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_payments_ticket` (`ticket_id`),
  CONSTRAINT `fk_payments_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `reviews` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `rating` TINYINT NOT NULL,
  `comment` TEXT NULL,
  `tags` JSON NULL,
  `reviewed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reviews_ticket` (`ticket_id`),
  CONSTRAINT `fk_reviews_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `ticket_events` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `event_type` VARCHAR(60) NOT NULL,
  `actor` VARCHAR(80) NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tevents_ticket` (`ticket_id`),
  CONSTRAINT `fk_tevents_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------- Seed Data ----------------

INSERT INTO `settings` (`setting_key`, `setting_value`) VALUES
  ('payment_hold_minutes', '30'),
  ('cancellation_refund_percent', '90'),
  ('reserved_seats', '2,7,14');


INSERT INTO `cities` (`id`, `name`, `distance_from_addis_km`, `weather_temp`, `weather_condition`, `weather_icon`, `sort_order`, `is_active`) VALUES
  (1, 'Addis Ababa', 0, '21°C', 'Partly Cloudy', 'cloud-sun', 1, 1),
  (2, 'Bahir Dar', 492, '25°C', 'Sunny & Breezy', 'sun', 2, 1),
  (3, 'Hawassa', 275, '26°C', 'Warm & Clear', 'sun-medium', 3, 1),
  (4, 'Dire Dawa', 445, '32°C', 'Hot & Sunny', 'sun', 4, 1),
  (5, 'Adama', 99, '27°C', 'Clear Skies', 'sun', 5, 1),
  (6, 'Gondar', 727, '23°C', 'Mild & Sunny', 'cloud-sun', 6, 1),
  (7, 'Mekelle', 783, '24°C', 'Clear & Dry', 'sun', 7, 1),
  (8, 'Jimma', 346, '22°C', 'Light Showers', 'cloud-rain', 8, 1),
  (9, 'Bishoftu', 47, '24°C', 'Pleasant', 'cloud-sun', 9, 1),
  (10, 'Shashemene', 251, '25°C', 'Partly Cloudy', 'cloud-sun', 10, 1),
  (11, 'Arba Minch', 505, '28°C', 'Sunny & Warm', 'sun', 11, 1),
  (12, 'Dessie', 401, '19°C', 'Cool Highland', 'cloud', 12, 1),
  (13, 'Harar', 525, '27°C', 'Warm Breeze', 'wind', 13, 1),
  (14, 'Jigjiga', 628, '30°C', 'Sunny & Dry', 'sun', 14, 1);


INSERT INTO `bus_classes` (`code`, `type_name`, `price_etb`, `tagline`, `description`, `badge_color`, `speed_factor`, `sort_order`, `amenities`) VALUES
  ('Economy', 'Economy Express', 2000, 'Smart value intercity travel', 'Reliable, comfortable express seating with air conditioning and generous overhead luggage space.', 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700', 1, 1, '["Air Conditioning","Ergonomic Seats","Overhead Luggage","USB Charging"]'),
  ('Standard', 'Standard Coach', 3000, 'Extra legroom & onboard Wi-Fi', 'Modern touring coaches with reclining seats, complimentary Wi-Fi and bottled water.', 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800', 1.05, 2, '["Air Conditioning","Free Wi-Fi","Reclining Seats","Power Outlets","Bottled Water"]'),
  ('Luxury', 'Luxury Liner', 4500, 'First-class comfort on every highway', 'Spacious wide-body coaches featuring plush seating, refreshments, onboard restroom and entertainment.', 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200', 1.1, 3, '["Starlink Wi-Fi","Dual Climate AC","Snacks & Drinks","Onboard Restroom","Power Outlets","Extra Legroom"]'),
  ('VIP Premium', 'VIP Premium Lounge', 6500, 'Executive suite seating & concierge', 'Flagship executive coaches with leather recliners, hot meal service, priority boarding and Starlink internet.', 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700', 1.15, 4, '["Starlink Wi-Fi","Executive Leather Seats","Hot Meal & Coffee","Onboard Restroom","Priority Boarding","240V Outlets"]'),
  ('Fastest', 'Fastest Non-Stop', 8000, 'Express direct corridor with minimal stops', 'Our quickest point-to-point coaches with priority highway dispatch, VIP lounge access and express baggage.', 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800', 1.25, 5, '["Express Non-Stop","Starlink Wi-Fi","VIP Lounge Access","Meals & Drinks","Priority Boarding","Onboard Restroom"]');


INSERT INTO `drivers` (`id`, `full_name`, `phone`, `avatar_url`, `rating`, `trips_completed`) VALUES
  (1, 'Dawit Haile', '+251 91 122 3344', 'assets/img/driver_portrait_lead.jpg', 4.9, 612),
  (2, 'Getachew Lemma', '+251 91 233 4455', '', 4.85, 540),
  (3, 'Tesfaye Bekele', '+251 91 344 5566', '', 4.92, 728),
  (4, 'Mulugeta Assefa', '+251 91 455 6677', '', 4.88, 485),
  (5, 'Birhanu Worku', '+251 91 566 7788', '', 4.8, 410),
  (6, 'Samuel Tadesse', '+251 91 677 8899', '', 4.91, 520),
  (7, 'Selamawit Girma', '+251 91 788 9900', '', 4.95, 615),
  (8, 'Hanna Mekonnen', '+251 91 899 0011', '', 4.87, 390),
  (9, 'Yonas Kebede', '+251 92 100 2233', '', 4.83, 445),
  (10, 'Abebe Alemu', '+251 92 211 3344', '', 4.89, 590);


INSERT INTO `buses` (`id`, `bus_number`, `model`, `plate_number`, `driver_id`, `class_code`, `departure_time`, `base_duration_hours`, `total_seats`, `has_wifi`, `has_ac`, `has_power_outlets`, `has_refreshments`, `has_restroom`, `operational_status`, `is_active`, `sort_order`) VALUES
  ('BUS-101', 'BUS-101 (EthioExpress One)', 'Yutong ZK6122H9', 'ET-3-A48201', 1, 'Economy', '06:00:00', 7, 24, 1, 1, 1, 0, 0, 'ACTIVE', 1, 1),
  ('BUS-102', 'BUS-102 (Rift Valley Star)', 'Yutong ZK6122H9', 'ET-3-A48219', 2, 'Standard', '06:30:00', 4, 24, 1, 1, 1, 1, 0, 'ACTIVE', 1, 2),
  ('BUS-103', 'BUS-103 (Blue Nile Liner)', 'Higer KLQ6129Q', 'ET-3-A48224', 3, 'Luxury', '07:00:00', 7, 24, 1, 1, 1, 1, 1, 'ACTIVE', 1, 3),
  ('BUS-104', 'BUS-104 (Eastern Royal)', 'King Long XMQ6127', 'ET-3-B19051', 4, 'VIP Premium', '06:15:00', 6.5, 24, 1, 1, 1, 1, 1, 'ACTIVE', 1, 4),
  ('BUS-105', 'BUS-105 (Abyssinia Bullet)', 'Scania Touring HD', 'ET-3-B19044', 5, 'Fastest', '08:00:00', 5, 24, 1, 1, 1, 1, 1, 'ACTIVE', 1, 5),
  ('BUS-106', 'BUS-106 (Modjo Express)', 'Yutong ZK6122H9', 'ET-3-C22106', 6, 'Economy', '09:00:00', 1.5, 24, 0, 1, 1, 0, 0, 'ACTIVE', 1, 6),
  ('BUS-107', 'BUS-107 (Simien Voyager)', 'Higer KLQ6129Q', 'ET-3-C22107', 7, 'Luxury', '05:30:00', 10.5, 24, 1, 1, 1, 1, 1, 'ACTIVE', 1, 7),
  ('BUS-108', 'BUS-108 (Tigray Express)', 'Scania Touring HD', 'ET-3-C22108', 8, 'VIP Premium', '05:45:00', 11, 24, 1, 1, 1, 1, 1, 'ACTIVE', 1, 8),
  ('BUS-109', 'BUS-109 (Lakefront Shuttle)', 'King Long XMQ6127', 'ET-3-C22109', 9, 'Standard', '10:30:00', 4, 24, 1, 1, 1, 0, 0, 'ACTIVE', 1, 9),
  ('BUS-110', 'BUS-110 (Sheger Rapid)', 'Yutong ZK6122H9', 'ET-3-C22110', 10, 'Fastest', '14:00:00', 1.5, 24, 1, 1, 1, 1, 0, 'ACTIVE', 1, 10);


INSERT INTO `travel_extras` (`code`, `name`, `price_etb`, `icon`, `description`, `sort_order`, `is_active`) VALUES
  ('luggage', 'Extra Luggage (25kg)', 250, 'briefcase', 'Additional checked baggage allowance under the coach.', 1, 1),
  ('insurance', 'Trip Protection', 180, 'shield-check', 'Full medical & cancellation coverage for your journey.', 2, 1),
  ('priority', 'Priority Boarding', 150, 'zap', 'Skip the queue and board first with lounge access.', 3, 1),
  ('snack', 'Meal & Coffee Box', 220, 'coffee', 'Fresh Ethiopian coffee, pastry and bottled water.', 4, 1);


INSERT INTO `promo_codes` (`code`, `label`, `discount_percent`, `flat_discount_etb`, `expires_at`, `max_uses`, `times_used`, `is_active`) VALUES
  ('SMART10', '10% off your booking', 10, 0, NULL, NULL, 0, 1),
  ('ETHIO200', '200 ETB flat discount', 0, 200, NULL, NULL, 0, 1),
  ('VIP15', '15% VIP launch offer', 15, 0, NULL, 500, 0, 1);


INSERT INTO `payment_methods` (`code`, `name`, `full_name`, `description`, `icon`, `accent`, `badge_color`, `account_label`, `default_account`, `sort_order`, `is_active`) VALUES
  ('telebirr', 'Telebirr', 'Ethio Telecom Telebirr', 'Instant mobile money checkout via USSD or app.', 'smartphone', 'from-sky-500 to-blue-600', 'bg-sky-50 text-sky-700 border-sky-200', 'Telebirr Merchant ID', '251911000888', 1, 1),
  ('cbe', 'CBE Birr', 'Commercial Bank of Ethiopia', 'Pay directly using your CBE Birr wallet or account.', 'landmark', 'from-purple-600 to-violet-700', 'bg-purple-50 text-purple-700 border-purple-200', 'CBE Account Number', '1000123456789', 2, 1),
  ('chapa', 'Chapa', 'Chapa Payment Gateway', 'Cards, wallets and local Ethiopian bank transfers.', 'credit-card', 'from-amber-500 to-amber-700', 'bg-amber-50 text-amber-800 border-amber-200', 'Chapa Reference Email', 'pay@smartbus.et', 3, 1),
  ('amole', 'Amole', 'Dashen Bank Amole', 'Fast digital wallet payment via Amole.', 'wallet', 'from-amber-500 to-orange-600', 'bg-amber-50 text-amber-800 border-amber-200', 'Amole Wallet Phone', '0911223344', 4, 1);


INSERT INTO `routes` (`id`, `from_city_id`, `to_city_id`, `distance_km`, `duration_hours`, `is_active`) VALUES
  (1, 1, 2, 492, 7, 1),
  (2, 2, 1, 492, 7, 1),
  (3, 1, 3, 275, 3.9, 1),
  (4, 3, 1, 275, 3.9, 1),
  (5, 1, 4, 445, 6.4, 1),
  (6, 4, 1, 445, 6.4, 1),
  (7, 1, 5, 99, 1.4, 1),
  (8, 5, 1, 99, 1.4, 1),
  (9, 1, 6, 727, 10.4, 1),
  (10, 6, 1, 727, 10.4, 1),
  (11, 1, 7, 783, 11.2, 1),
  (12, 7, 1, 783, 11.2, 1),
  (13, 1, 8, 346, 4.9, 1),
  (14, 8, 1, 346, 4.9, 1),
  (15, 1, 9, 47, 1, 1),
  (16, 9, 1, 47, 1, 1),
  (17, 1, 10, 251, 3.6, 1),
  (18, 10, 1, 251, 3.6, 1),
  (19, 1, 11, 505, 7.2, 1),
  (20, 11, 1, 505, 7.2, 1),
  (21, 1, 12, 401, 5.7, 1),
  (22, 12, 1, 401, 5.7, 1),
  (23, 1, 13, 525, 7.5, 1),
  (24, 13, 1, 525, 7.5, 1),
  (25, 1, 14, 628, 9, 1),
  (26, 14, 1, 628, 9, 1);


INSERT INTO `trip_schedules` (`id`, `route_id`, `bus_id`, `direction`, `departure_time`, `bay`, `is_active`) VALUES
  (1, 1, 'BUS-101', 'outbound', '06:00:00', 'Bay 1', 1),
  (2, 3, 'BUS-102', 'outbound', '06:30:00', 'Bay 2', 1),
  (3, 1, 'BUS-103', 'outbound', '07:00:00', 'Bay 3', 1),
  (4, 5, 'BUS-104', 'outbound', '06:15:00', 'Bay 4', 1),
  (5, 13, 'BUS-105', 'outbound', '08:00:00', 'Bay 1', 1),
  (6, 7, 'BUS-106', 'outbound', '09:00:00', 'Bay 5', 1),
  (7, 9, 'BUS-107', 'outbound', '05:30:00', 'Bay 2', 1),
  (8, 11, 'BUS-108', 'outbound', '05:45:00', 'Bay 3', 1),
  (9, 3, 'BUS-109', 'outbound', '10:30:00', 'Bay 2', 1),
  (10, 7, 'BUS-110', 'outbound', '14:00:00', 'Bay 5', 1),
  (11, 19, 'BUS-101', 'outbound', '08:30:00', 'Bay 4', 1),
  (12, 15, 'BUS-102', 'outbound', '07:00:00', 'Bay 4', 1),
  (13, 21, 'BUS-103', 'outbound', '09:30:00', 'Bay 4', 1),
  (14, 23, 'BUS-104', 'outbound', '10:00:00', 'Bay 4', 1),
  (15, 25, 'BUS-105', 'outbound', '11:00:00', 'Bay 4', 1),
  (16, 17, 'BUS-106', 'outbound', '08:00:00', 'Bay 4', 1),
  (17, 1, 'BUS-103', 'outbound', '22:00:00', 'Bay 1', 1),
  (18, 2, 'BUS-101', 'return', '15:00:00', 'Bay 1', 1),
  (19, 4, 'BUS-102', 'return', '11:30:00', 'Bay 2', 1),
  (20, 2, 'BUS-103', 'return', '17:30:00', 'Bay 3', 1),
  (21, 6, 'BUS-104', 'return', '17:30:00', 'Bay 4', 1),
  (22, 14, 'BUS-105', 'return', '20:30:00', 'Bay 1', 1),
  (23, 8, 'BUS-106', 'return', '17:30:00', 'Bay 5', 1),
  (24, 10, 'BUS-107', 'return', '23:00:00', 'Bay 2', 1),
  (25, 12, 'BUS-108', 'return', '23:30:00', 'Bay 3', 1),
  (26, 4, 'BUS-109', 'return', '15:30:00', 'Bay 2', 1),
  (27, 8, 'BUS-110', 'return', '17:00:00', 'Bay 5', 1),
  (28, 20, 'BUS-101', 'return', '14:00:00', 'Bay 4', 1),
  (29, 16, 'BUS-102', 'return', '09:00:00', 'Bay 4', 1),
  (30, 22, 'BUS-103', 'return', '13:00:00', 'Bay 4', 1),
  (31, 24, 'BUS-104', 'return', '14:00:00', 'Bay 4', 1),
  (32, 26, 'BUS-105', 'return', '15:00:00', 'Bay 4', 1),
  (33, 18, 'BUS-106', 'return', '10:00:00', 'Bay 4', 1);


INSERT INTO `admin_users` (`id`, `username`, `password_hash`, `full_name`, `email`, `role`, `is_active`, `must_change_password`, `last_login_at`) VALUES
  (1, 'admin', '$2a$10$He.afgc4o.kOY0VK0mz1BukS/Cu9X0XwuF6IiUAgQH5wfsRg4Vjf6', 'Administrator', 'admin@smartbus.et', 'ADMIN', 1, 0, NULL),
  (2, 'booking', '$2a$10$IKXKWFlKsdxufg9x4LBZ9eVPbBvRULZo31hPEPeBFZjjIiFtY5GlG', 'Booking Officer', 'booking@smartbus.et', 'BOOKING_STAFF', 1, 0, NULL),
  (3, 'payments', '$2a$10$QV5z3Ad0XqTQM7Ntx3ZbgeYnPMXV2VOjdQxDiMoXMfxTHcCRROLWe', 'Finance Verifier', 'payments@smartbus.et', 'PAYMENT_STAFF', 1, 0, NULL),
  (4, 'boarding', '$2a$10$SM11S5vUtMve9ryihwwpZ.wfJsR1RGAkcHAMgNY6fxSSbelSWRBze', 'Gate Inspector', 'boarding@smartbus.et', 'BOARDING_OFFICER', 1, 0, NULL);



SET FOREIGN_KEY_CHECKS = 1;
