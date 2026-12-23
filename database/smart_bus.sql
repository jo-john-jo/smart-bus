-- =============================================================================
--  SMART BUS EXPRESS — E-TICKETING DATABASE
--  Engine : MySQL / MariaDB (XAMPP)         Charset : utf8mb4
--  Import : phpMyAdmin > Import, or run http://localhost/smart-bus/install.php
--  Safe to run more than once (uses IF NOT EXISTS / INSERT IGNORE).
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `smart_bus`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE `smart_bus`;

-- -----------------------------------------------------------------------------
--  1. REFERENCE DATA (what the app shows in dropdowns, fleet, prices, etc.)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `cities` (
  `id`                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`                  VARCHAR(80)  NOT NULL,
  `distance_from_addis_km` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `weather_temp`          VARCHAR(12)  NOT NULL DEFAULT '',
  `weather_condition`     VARCHAR(60)  NOT NULL DEFAULT '',
  `weather_icon`          VARCHAR(30)  NOT NULL DEFAULT 'sun',
  `sort_order`            SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `is_active`             TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cities_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bus_classes` (
  `code`         VARCHAR(30)  NOT NULL,
  `type_name`    VARCHAR(80)  NOT NULL,
  `price_etb`    INT UNSIGNED NOT NULL,
  `tagline`      VARCHAR(160) NOT NULL,
  `description`  TEXT         NOT NULL,
  `badge_color`  VARCHAR(255) NOT NULL DEFAULT '',
  `speed_factor` DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  `sort_order`   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bus_class_amenities` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `class_code` VARCHAR(30)  NOT NULL,
  `amenity`    VARCHAR(120) NOT NULL,
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_class_amenity` (`class_code`, `amenity`),
  CONSTRAINT `fk_amenity_class` FOREIGN KEY (`class_code`)
    REFERENCES `bus_classes` (`code`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `drivers` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `full_name`       VARCHAR(120) NOT NULL,
  `phone`           VARCHAR(30)  NOT NULL,
  `avatar_url`      VARCHAR(500) NOT NULL DEFAULT '',
  `rating`          DECIMAL(4,2) NOT NULL DEFAULT 5.00,
  `trips_completed` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_drivers_phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `buses` (
  `id`                  VARCHAR(20)  NOT NULL,
  `bus_number`          VARCHAR(120) NOT NULL,
  `model`               VARCHAR(120) NOT NULL,
  `plate_number`        VARCHAR(30)  NOT NULL,
  `driver_id`           INT UNSIGNED NOT NULL,
  `class_code`          VARCHAR(30)  NOT NULL,
  `departure_time`      TIME         NOT NULL,
  `base_duration_hours` DECIMAL(4,2) NOT NULL,
  `total_seats`         TINYINT UNSIGNED NOT NULL DEFAULT 24,
  `has_wifi`            TINYINT(1) NOT NULL DEFAULT 0,
  `has_ac`              TINYINT(1) NOT NULL DEFAULT 0,
  `has_power_outlets`   TINYINT(1) NOT NULL DEFAULT 0,
  `has_refreshments`    TINYINT(1) NOT NULL DEFAULT 0,
  `has_restroom`        TINYINT(1) NOT NULL DEFAULT 0,
  `is_active`           TINYINT(1) NOT NULL DEFAULT 1,
  `operational_status`  ENUM('ACTIVE','MAINTENANCE') NOT NULL DEFAULT 'ACTIVE',
  `sort_order`          SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_buses_number` (`bus_number`),
  UNIQUE KEY `uq_buses_plate` (`plate_number`),
  KEY `idx_buses_driver` (`driver_id`),
  KEY `idx_buses_class` (`class_code`),
  CONSTRAINT `fk_bus_driver` FOREIGN KEY (`driver_id`)
    REFERENCES `drivers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bus_class` FOREIGN KEY (`class_code`)
    REFERENCES `bus_classes` (`code`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Routes and trip schedules: one shared record for the departure board and bookings.
CREATE TABLE IF NOT EXISTS `routes` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `from_city_id`  INT UNSIGNED NOT NULL,
  `to_city_id`    INT UNSIGNED NOT NULL,
  `distance_km`   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `duration_hours` DECIMAL(4,2) NOT NULL DEFAULT 6,
  `is_active`     TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_route_cities` (`from_city_id`, `to_city_id`),
  KEY `idx_route_to` (`to_city_id`),
  CONSTRAINT `fk_route_from` FOREIGN KEY (`from_city_id`) REFERENCES `cities` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_route_to` FOREIGN KEY (`to_city_id`) REFERENCES `cities` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `trip_schedules` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `route_id`       INT UNSIGNED NOT NULL,
  `bus_id`         VARCHAR(20) NULL DEFAULT NULL,
  `direction`      ENUM('outbound','return') NOT NULL DEFAULT 'outbound',
  `departure_time` TIME NOT NULL,
  `bay`            VARCHAR(20) NOT NULL DEFAULT '',
  `is_active`      TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_schedule` (`route_id`, `bus_id`, `direction`, `departure_time`),
  KEY `idx_sched_bus` (`bus_id`),
  CONSTRAINT `fk_schedule_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_schedule_bus` FOREIGN KEY (`bus_id`) REFERENCES `buses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `trips` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `schedule_id`    INT UNSIGNED NULL DEFAULT NULL,
  `route_id`       INT UNSIGNED NOT NULL,
  `bus_id`         VARCHAR(20) NULL DEFAULT NULL,
  `direction`      ENUM('outbound','return') NOT NULL DEFAULT 'outbound',
  `travel_date`    DATE NOT NULL,
  `departure_time` TIME NOT NULL,
  `arrival_time`   TIME NOT NULL,
  `bay`            VARCHAR(20) NOT NULL DEFAULT '',
  `status`         ENUM('SCHEDULED','BOARDING','DEPARTED','ARRIVED','CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  `created_at`     DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_trip_schedule_date` (`schedule_id`, `travel_date`),
  KEY `idx_trips_date` (`travel_date`, `status`),
  KEY `idx_trips_bus_date` (`bus_id`, `travel_date`),
  KEY `idx_trips_route` (`route_id`),
  CONSTRAINT `fk_trip_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_trip_bus` FOREIGN KEY (`bus_id`) REFERENCES `buses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `travel_extras` (
  `code`        VARCHAR(30)  NOT NULL,
  `name`        VARCHAR(120) NOT NULL,
  `price_etb`   INT UNSIGNED NOT NULL,
  `icon`        VARCHAR(40)  NOT NULL DEFAULT '',
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `sort_order`  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `is_active`   TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `promo_codes` (
  `code`             VARCHAR(30)  NOT NULL,
  `discount_percent` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `flat_discount_etb` INT UNSIGNED NOT NULL DEFAULT 0,
  `label`            VARCHAR(120) NOT NULL,
  `is_active`        TINYINT(1)   NOT NULL DEFAULT 1,
  `expires_at`       DATE         NULL DEFAULT NULL,
  `max_uses`         INT UNSIGNED NULL DEFAULT NULL,
  `times_used`       INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_methods` (
  `code`            VARCHAR(30)  NOT NULL,
  `name`            VARCHAR(80)  NOT NULL,
  `full_name`       VARCHAR(160) NOT NULL,
  `description`     VARCHAR(255) NOT NULL DEFAULT '',
  `icon`            VARCHAR(40)  NOT NULL DEFAULT '',
  `accent`          VARCHAR(120) NOT NULL DEFAULT '',
  `badge_color`     VARCHAR(255) NOT NULL DEFAULT '',
  `account_label`   VARCHAR(120) NOT NULL DEFAULT '',
  `default_account` VARCHAR(60)  NOT NULL DEFAULT '',
  `sort_order`      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `is_active`       TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The old static `departures` demo table is obsolete. The departures board now
-- reads the shared `trips` table, so the table is dropped by includes/upgrades.php.

CREATE TABLE IF NOT EXISTS `settings` (
  `setting_key`   VARCHAR(60)  NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
--  2. BOOKINGS (everything the passengers create)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `tickets` (
  `id`                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_code`         VARCHAR(40)  NOT NULL,
  `owner_token`         CHAR(32)     NOT NULL COMMENT 'anonymous browser id (cookie) that owns the ticket',
  `bus_id`              VARCHAR(20)  NOT NULL,
  `bus_class_code`      VARCHAR(30)  NOT NULL,
  `from_city_id`        INT UNSIGNED NOT NULL,
  `to_city_id`          INT UNSIGNED NOT NULL,
  `trip_type`           ENUM('one-way','round-trip') NOT NULL DEFAULT 'one-way',
  `travel_date`         DATE         NOT NULL,
  `return_date`         DATE         NULL DEFAULT NULL,
  `departure_time`      VARCHAR(10)  NOT NULL,
  `arrival_time`        VARCHAR(10)  NOT NULL,
  `duration_hours`      DECIMAL(4,2) NOT NULL DEFAULT 0,
  `distance_km`         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `passenger_name`      VARCHAR(120) NOT NULL,
  `passenger_phone`     VARCHAR(40)  NOT NULL,
  `passenger_email`     VARCHAR(150) NOT NULL DEFAULT '',
  `emergency_contact`   VARCHAR(80)  NOT NULL DEFAULT '',
  `gender`              VARCHAR(20)  NOT NULL DEFAULT 'Unspecified',
  `meal_preference`     VARCHAR(120) NOT NULL DEFAULT '',
  `assistance`          VARCHAR(120) NOT NULL DEFAULT 'None',
  `seat_count`          TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `unit_price`          INT UNSIGNED NOT NULL DEFAULT 0,
  `base_fare`           INT UNSIGNED NOT NULL DEFAULT 0,
  `extras_total`        INT UNSIGNED NOT NULL DEFAULT 0,
  `subtotal`            INT UNSIGNED NOT NULL DEFAULT 0,
  `discount_amount`     INT UNSIGNED NOT NULL DEFAULT 0,
  `total_price`         INT UNSIGNED NOT NULL DEFAULT 0,
  `promo_code`          VARCHAR(30)  NULL DEFAULT NULL,
  `payment_method_code` VARCHAR(30)  NOT NULL,
  `payment_account`     VARCHAR(60)  NOT NULL DEFAULT '',
  `status`              ENUM('PENDING_PAYMENT','CONFIRMED','BOARDED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
  `trip_id`             BIGINT UNSIGNED NULL DEFAULT NULL,
  `return_trip_id`      BIGINT UNSIGNED NULL DEFAULT NULL,
  `expires_at`          DATETIME     NULL DEFAULT NULL COMMENT 'unpaid bookings expire at this time (UTC)',
  `issued_at`           DATETIME     NOT NULL,
  `boarded_at`          DATETIME     NULL DEFAULT NULL,
  `cancelled_at`        DATETIME     NULL DEFAULT NULL,
  `updated_at`          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tickets_code` (`ticket_code`),
  KEY `idx_tickets_owner` (`owner_token`, `issued_at`),
  KEY `idx_tickets_travel` (`travel_date`, `status`),
  KEY `idx_tickets_bus_date` (`bus_id`, `travel_date`),
  KEY `idx_tickets_from` (`from_city_id`),
  KEY `idx_tickets_to` (`to_city_id`),
  KEY `idx_tickets_class` (`bus_class_code`),
  KEY `idx_tickets_promo` (`promo_code`),
  KEY `idx_tickets_payment` (`payment_method_code`),
  KEY `idx_tickets_trip` (`trip_id`),
  KEY `idx_tickets_expires` (`status`, `expires_at`),
  CONSTRAINT `fk_ticket_bus`   FOREIGN KEY (`bus_id`)   REFERENCES `buses` (`id`)  ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_class` FOREIGN KEY (`bus_class_code`) REFERENCES `bus_classes` (`code`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_from`  FOREIGN KEY (`from_city_id`) REFERENCES `cities` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_to`    FOREIGN KEY (`to_city_id`)   REFERENCES `cities` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_promo` FOREIGN KEY (`promo_code`)   REFERENCES `promo_codes` (`code`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ticket_payment` FOREIGN KEY (`payment_method_code`) REFERENCES `payment_methods` (`code`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per booked seat.  `is_active` = 1 while the ticket is valid and NULL
-- once cancelled, so the UNIQUE key below makes double-booking impossible while
-- still freeing the seat again after a cancellation.
CREATE TABLE IF NOT EXISTS `ticket_seats` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_id`   BIGINT UNSIGNED NOT NULL,
  `trip_id`     BIGINT UNSIGNED NULL DEFAULT NULL,
  `bus_id`      VARCHAR(20)  NOT NULL,
  `travel_date` DATE         NOT NULL,
  `seat_number` TINYINT UNSIGNED NOT NULL,
  `is_active`   TINYINT(1)   NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_seat_trip_date` (`trip_id`, `travel_date`, `seat_number`, `is_active`),
  KEY `idx_seats_ticket` (`ticket_id`),
  KEY `idx_seats_trip` (`trip_id`),
  KEY `idx_seats_bus_date` (`bus_id`, `travel_date`),
  CONSTRAINT `fk_seat_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_seat_bus`    FOREIGN KEY (`bus_id`)    REFERENCES `buses` (`id`)   ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ticket_addons` (
  `ticket_id`  BIGINT UNSIGNED NOT NULL,
  `extra_code` VARCHAR(30)     NOT NULL,
  `unit_price` INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (`ticket_id`, `extra_code`),
  KEY `idx_addons_extra` (`extra_code`),
  CONSTRAINT `fk_addon_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_addon_extra`  FOREIGN KEY (`extra_code`) REFERENCES `travel_extras` (`code`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payments` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_id`     BIGINT UNSIGNED NOT NULL,
  `method_code`   VARCHAR(30)  NOT NULL,
  `account`       VARCHAR(60)  NOT NULL DEFAULT '',
  `amount_etb`    INT UNSIGNED NOT NULL,
  `status`        ENUM('PENDING','PAID','REFUNDED','VOID') NOT NULL DEFAULT 'PENDING',
  `reference`     VARCHAR(60)  NULL DEFAULT NULL,
  `refund_etb`    INT UNSIGNED NOT NULL DEFAULT 0,
  `paid_at`       DATETIME     NULL DEFAULT NULL,
  `refunded_at`   DATETIME     NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payment_ticket` (`ticket_id`),
  KEY `idx_payment_method` (`method_code`),
  CONSTRAINT `fk_payment_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_payment_method` FOREIGN KEY (`method_code`) REFERENCES `payment_methods` (`code`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reviews` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_id`   BIGINT UNSIGNED NOT NULL,
  `bus_id`      VARCHAR(20)  NOT NULL,
  `rating`      TINYINT UNSIGNED NOT NULL,
  `comment`     TEXT         NULL,
  `tags`        TEXT         NULL COMMENT 'JSON array of selected tags',
  `reviewed_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_review_ticket` (`ticket_id`),
  KEY `idx_review_bus` (`bus_id`),
  CONSTRAINT `chk_review_rating` CHECK (`rating` BETWEEN 1 AND 5),
  CONSTRAINT `fk_review_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_review_bus`    FOREIGN KEY (`bus_id`)    REFERENCES `buses` (`id`)   ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit trail: created / rescheduled / boarded / cancelled / reviewed
CREATE TABLE IF NOT EXISTS `ticket_events` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_id`  BIGINT UNSIGNED NOT NULL,
  `event_type` VARCHAR(20)  NOT NULL,
  `details`    VARCHAR(255) NOT NULL DEFAULT '',
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_events_ticket` (`ticket_id`, `created_at`),
  CONSTRAINT `fk_event_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
--  2b. ADMIN ACCOUNTS (admin panel login — the default account is created by
--      install.php / the first visit to admin/login.php: admin / admin123)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id`                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`             VARCHAR(40)  NOT NULL,
  `password_hash`        VARCHAR(255) NOT NULL,
  `full_name`            VARCHAR(100) NOT NULL DEFAULT '',
  `email`                VARCHAR(150) NOT NULL DEFAULT '',
  `role`                 ENUM('ADMIN','BOOKING_STAFF','PAYMENT_STAFF','BOARDING_STAFF','BOARDING_OFFICER','FLEET_MANAGER','SCHEDULE_COORDINATOR') NOT NULL DEFAULT 'ADMIN',
  `is_active`            TINYINT(1)   NOT NULL DEFAULT 1,
  `must_change_password` TINYINT(1)   NOT NULL DEFAULT 0,
  `last_login_at`        DATETIME     NULL DEFAULT NULL,
  `created_at`           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_login_throttle` (
  `ip`           VARCHAR(45)  NOT NULL,
  `fails`        INT UNSIGNED NOT NULL DEFAULT 0,
  `locked_until` DATETIME     NULL DEFAULT NULL,
  `last_at`      DATETIME     NULL DEFAULT NULL,
  PRIMARY KEY (`ip`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
--  3. HANDY REPORT VIEWS (open them in phpMyAdmin)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE VIEW `v_ticket_report` AS
SELECT t.`ticket_code`, t.`status`, t.`passenger_name`, t.`passenger_phone`,
       fc.`name` AS `from_city`, tc.`name` AS `to_city`, t.`travel_date`,
       b.`bus_number`, d.`full_name` AS `driver_name`, t.`bus_class_code`,
       t.`seat_count`, t.`total_price`, t.`payment_method_code`,
       p.`reference` AS `payment_reference`, p.`status` AS `payment_status`,
       t.`trip_id`, t.`expires_at`, t.`issued_at`, r.`rating`
FROM `tickets` t
JOIN `buses`   b  ON b.`id`  = t.`bus_id`
JOIN `drivers` d  ON d.`id`  = b.`driver_id`
JOIN `cities`  fc ON fc.`id` = t.`from_city_id`
JOIN `cities`  tc ON tc.`id` = t.`to_city_id`
LEFT JOIN `payments` p ON p.`ticket_id` = t.`id`
LEFT JOIN `reviews` r ON r.`ticket_id` = t.`id`;

-- Revenue counts only confirmed payments (status PAID). Unpaid bookings are not revenue.
CREATE OR REPLACE VIEW `v_daily_revenue` AS
SELECT DATE(p.`paid_at`) AS `day`, COUNT(*) AS `tickets`,
       SUM(t.`seat_count`) AS `passengers`, SUM(p.`amount_etb`) AS `revenue_etb`
FROM `payments` p
JOIN `tickets` t ON t.`id` = p.`ticket_id`
WHERE p.`status` = 'PAID' AND t.`status` IN ('CONFIRMED','BOARDED') AND p.`paid_at` IS NOT NULL
GROUP BY DATE(p.`paid_at`);

CREATE OR REPLACE VIEW `v_route_popularity` AS
SELECT fc.`name` AS `from_city`, tc.`name` AS `to_city`,
       COUNT(*) AS `tickets`, SUM(t.`seat_count`) AS `passengers`,
       SUM(p.`amount_etb`) AS `revenue_etb`
FROM `tickets` t
JOIN `payments` p ON p.`ticket_id` = t.`id` AND p.`status` = 'PAID'
JOIN `cities` fc ON fc.`id` = t.`from_city_id`
JOIN `cities` tc ON tc.`id` = t.`to_city_id`
WHERE t.`status` IN ('CONFIRMED','BOARDED')
GROUP BY fc.`name`, tc.`name`;

-- -----------------------------------------------------------------------------
--  4. SEED DATA (copied from the original HTML project)
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `cities` (`name`, `distance_from_addis_km`, `weather_temp`, `weather_condition`, `weather_icon`, `sort_order`) VALUES
  ('Addis Ababa', 0, '21°C', 'Mild & Sunny', 'sun', 1),
  ('Bahir Dar', 565, '26°C', 'Lakeside Breeze', 'cloud-sun', 2),
  ('Hawassa', 275, '25°C', 'Pleasant & Warm', 'sun', 3),
  ('Adama', 99, '28°C', 'Sunny & Clear', 'sun', 4),
  ('Dire Dawa', 445, '32°C', 'Warm & Dry', 'sun-medium', 5),
  ('Jimma', 346, '24°C', 'Lush & Gentle', 'cloud-rain', 6),
  ('Mekelle', 783, '22°C', 'Clear Sky', 'sun', 7),
  ('Gondar', 738, '23°C', 'Comfortable', 'cloud-sun', 8),
  ('Arba Minch', 505, '27°C', 'Tropical Warmth', 'sun', 9),
  ('Bishoftu', 47, '23°C', 'Lakeside Calm', 'cloud-sun', 10),
  ('Dessie', 401, '19°C', 'Cool Mountain Air', 'wind', 11),
  ('Harar', 510, '27°C', 'Historic Sunshine', 'sun', 12),
  ('Jigjiga', 620, '30°C', 'Warm Breeze', 'sun', 13),
  ('Shashemene', 250, '24°C', 'Pleasant', 'cloud-sun', 14);

INSERT IGNORE INTO `bus_classes` (`code`, `type_name`, `price_etb`, `tagline`, `description`, `badge_color`, `speed_factor`, `sort_order`) VALUES
  ('Economy', 'Economy Express', 2000, 'Reliable, affordable intercity travel', 'Modern standard travel coach with cushioned seating, overhead storage, and 20kg luggage allowance.', 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800', 1.05, 1),
  ('Standard', 'Standard Comfort', 3000, 'Enhanced comfort with climate control & USB', 'Equipped with dual-zone climate AC, individual USB charging points, onboard stereo music, and 30kg luggage.', 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800', 1, 2),
  ('Luxury', 'Luxury Panoramic Coach', 4500, 'Premium journey with high-speed Wi-Fi', 'Ultra-quiet coach with 5G Wi-Fi, personal infotainment touchscreens, complimentary mineral water & coffee, plus extra legroom.', 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800', 0.92, 3),
  ('VIP Premium', 'VIP Royal Presidential', 6500, 'First-class luxury with sleeper-style seats', 'The pinnacle of luxury coach travel. Italian leather 160° lie-flat recliner, personal attendant, hot meal service, and priority lane.', 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800', 0.88, 4),
  ('Fastest', 'Fastest Express Bullet', 8000, 'Non-stop express highway coach — shortest transit time', 'Direct non-stop express routing with priority terminal dispatch, high-speed Starlink Wi-Fi, ergonomic recliners, and complimentary refreshments.', 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800', 0.72, 5);

INSERT IGNORE INTO `bus_class_amenities` (`class_code`, `amenity`, `sort_order`) VALUES
  ('Economy', 'Standard Reclining Seat', 1),
  ('Economy', '20kg Free Luggage', 2),
  ('Economy', 'Speed-Governed Safety', 3),
  ('Economy', 'Filtered Ventilation', 4),
  ('Standard', 'Dual Climate AC', 1),
  ('Standard', 'USB-A & C Ports', 2),
  ('Standard', '30kg Luggage Allowance', 3),
  ('Standard', 'Comfort Headrests', 4),
  ('Luxury', 'Starlink Onboard Wi-Fi', 1),
  ('Luxury', 'Complimentary Drinks & Snacks', 2),
  ('Luxury', 'Extra 7-inch Legroom', 3),
  ('Luxury', 'Individual Reading Light', 4),
  ('VIP Premium', '160° Italian Leather Recliner', 1),
  ('VIP Premium', 'Fresh Hot Meal & Beverage', 2),
  ('VIP Premium', 'Priority Boarding & VIP Lounge', 3),
  ('VIP Premium', 'Noise-Cancelling Headsets', 4),
  ('VIP Premium', 'Dedicated Attendant', 5),
  ('Fastest', 'Non-Stop Express Highway Route', 1),
  ('Fastest', 'Priority Fast-Track Boarding', 2),
  ('Fastest', 'Starlink 5G Onboard Wi-Fi', 3),
  ('Fastest', 'Complimentary Refreshments', 4),
  ('Fastest', 'High-Speed Safety Telemetry', 5);

INSERT IGNORE INTO `drivers` (`full_name`, `phone`, `avatar_url`, `rating`, `trips_completed`) VALUES
  ('Ermiyas Getaneh', '+251 91 122 3344', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=160&auto=format&fit=crop&q=80', 4.9, 482),
  ('Abrham Getnet', '+251 91 233 4455', 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=160&auto=format&fit=crop&q=80', 4.85, 620),
  ('Yohannes Brhan', '+251 91 344 5566', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&auto=format&fit=crop&q=80', 4.96, 790),
  ('Bemnet Getaye', '+251 91 455 6677', 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=160&auto=format&fit=crop&q=80', 5, 915),
  ('Mekdes Hailu', '+251 91 566 7788', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=160&auto=format&fit=crop&q=80', 4.95, 710);

INSERT IGNORE INTO `drivers` (`full_name`, `phone`, `avatar_url`, `rating`, `trips_completed`) VALUES
  ('Tesfaye Alemu', '+251 91 677 8899', 'https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=160&auto=format&fit=crop&q=80', 4.88, 390),
  ('Selam Bekele', '+251 91 788 9900', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=160&auto=format&fit=crop&q=80', 4.91, 355),
  ('Dawit Haile', '+251 91 899 0011', 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=160&auto=format&fit=crop&q=80', 4.87, 520),
  ('Hana Teshome', '+251 92 100 2233', 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=160&auto=format&fit=crop&q=80', 4.94, 460),
  ('Kalkidan Assefa', '+251 92 211 3344', 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=160&auto=format&fit=crop&q=80', 4.9, 310),
  ('Samuel Girma', '+251 92 322 4455', 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=160&auto=format&fit=crop&q=80', 4.86, 430),
  ('Rahel Mekonnen', '+251 92 433 5566', 'https://images.unsplash.com/photo-1552058544-f2b08422138a?w=160&auto=format&fit=crop&q=80', 4.93, 275),
  ('Fikadu Bekele', '+251 92 544 6677', 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=160&auto=format&fit=crop&q=80', 4.89, 505),
  ('Meseret Tadesse', '+251 92 655 7788', 'https://images.unsplash.com/photo-1554151228-14d9def656e4?w=160&auto=format&fit=crop&q=80', 4.92, 340),
  ('Bereket Wolde', '+251 92 766 8899', 'https://images.unsplash.com/photo-1502685104226-ee32379fefbe?w=160&auto=format&fit=crop&q=80', 4.85, 295);

INSERT IGNORE INTO `buses` (`id`,`bus_number`,`model`,`plate_number`,`driver_id`,`class_code`,`departure_time`,`base_duration_hours`,`total_seats`,`has_wifi`,`has_ac`,`has_power_outlets`,`has_refreshments`,`has_restroom`,`is_active`,`sort_order`) VALUES
  ('BUS-101', 'BUS-101 (EthioExpress One)', 'Scania Marcopolo G8', 'AA-3-B-12345', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 122 3344'), 'Economy', '06:00:00', 8, 24, 0, 1, 1, 0, 0, 1, 1),
  ('BUS-102', 'BUS-102 (Abay Blue Star)', 'Volvo 9700 Grand Cruiser', 'AA-3-B-67890', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 233 4455'), 'Standard', '07:30:00', 7.5, 24, 1, 1, 1, 1, 0, 1, 2),
  ('BUS-103', 'BUS-103 (Rift Valley Royal Sovereign)', 'Mercedes-Benz Tourismo L', 'OR-2-A-45210', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 344 5566'), 'Luxury', '09:00:00', 7, 24, 1, 1, 1, 1, 1, 1, 3),
  ('BUS-104', 'BUS-104 (Selam Imperial Executive VIP)', 'Setra S 531 DT Prestige', 'SNNP-3-C-33021', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 455 6677'), 'VIP Premium', '10:30:00', 6.5, 24, 1, 1, 1, 1, 1, 1, 4),
  ('BUS-105', 'BUS-105 (Ethio Bullet Fastest)', 'Volvo 9900 Express', 'AA-3-B-90501', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 566 7788'), 'Fastest', '05:30:00', 5.5, 24, 1, 1, 1, 1, 1, 1, 5);

INSERT IGNORE INTO `buses` (`id`,`bus_number`,`model`,`plate_number`,`driver_id`,`class_code`,`departure_time`,`base_duration_hours`,`total_seats`,`has_wifi`,`has_ac`,`has_power_outlets`,`has_refreshments`,`has_restroom`,`is_active`,`sort_order`) VALUES
  ('BUS-106', 'BUS-106 (Blue Nile Star)', 'Scania Marcopolo G8', 'AA-3-B-10601', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 677 8899'), 'Economy', '06:15:00', 8, 24, 0, 1, 1, 0, 0, 1, 6),
  ('BUS-107', 'BUS-107 (Lake Tana Express)', 'Volvo 9700 Grand Cruiser', 'AA-3-B-10702', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 788 9900'), 'Standard', '07:45:00', 7.5, 24, 1, 1, 1, 1, 0, 1, 7),
  ('BUS-108', 'BUS-108 (Rift Valley Royal II)', 'Mercedes-Benz Tourismo L', 'OR-2-A-10803', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 91 899 0011'), 'Luxury', '09:15:00', 7, 24, 1, 1, 1, 1, 1, 1, 8),
  ('BUS-109', 'BUS-109 (Selam Imperial II)', 'Setra S 531 DT Prestige', 'SNNP-3-C-10904', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 100 2233'), 'VIP Premium', '10:45:00', 6.5, 24, 1, 1, 1, 1, 1, 1, 9),
  ('BUS-110', 'BUS-110 (Ethio Bullet II)', 'Volvo 9900 Express', 'AA-3-B-11005', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 211 3344'), 'Fastest', '05:45:00', 5.5, 24, 1, 1, 1, 1, 1, 1, 10),
  ('BUS-111', 'BUS-111 (Gojam Star)', 'Scania Marcopolo G8', 'AA-3-B-11106', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 322 4455'), 'Economy', '06:30:00', 8, 24, 0, 1, 1, 0, 0, 1, 11),
  ('BUS-112', 'BUS-112 (Sidama Breeze)', 'Volvo 9700 Grand Cruiser', 'AA-3-B-11207', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 433 5566'), 'Standard', '08:00:00', 7.5, 24, 1, 1, 1, 1, 0, 1, 12),
  ('BUS-113', 'BUS-113 (Gibe Royal)', 'Mercedes-Benz Tourismo L', 'OR-2-A-11308', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 544 6677'), 'Luxury', '09:30:00', 7, 24, 1, 1, 1, 1, 1, 1, 13),
  ('BUS-114', 'BUS-114 (Hawassa VIP)', 'Setra S 531 DT Prestige', 'SNNP-3-C-11409', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 655 7788'), 'VIP Premium', '11:00:00', 6.5, 24, 1, 1, 1, 1, 1, 1, 14),
  ('BUS-115', 'BUS-115 (Dire Dawa Express)', 'Volvo 9900 Express', 'AA-3-B-11510', (SELECT `id` FROM `drivers` WHERE `phone` = '+251 92 766 8899'), 'Fastest', '05:15:00', 5.5, 24, 1, 1, 1, 1, 1, 1, 15);

INSERT IGNORE INTO `travel_extras` (`code`, `name`, `price_etb`, `icon`, `description`, `sort_order`) VALUES
  ('luggage', 'Extra Baggage Allowance (+10kg)', 300, 'baggage-claim', 'Upgrade luggage capacity from 20kg to 30kg with priority tag.', 1),
  ('insurance', 'Comprehensive Trip Protection', 250, 'shield-check', '100% full cancellation refund, accident medical cover & lost luggage guarantee.', 2),
  ('priority', 'Priority Boarding & Lounge Access', 180, 'zap', 'Skip the bus terminal queues and enjoy pre-departure tea/coffee lounge.', 3),
  ('snack', 'Gourmet Snack & Beverage Box', 150, 'coffee', 'Fresh sandwich, roasted Ethiopian highland coffee or bottled fruit juice.', 4);

INSERT IGNORE INTO `promo_codes` (`code`, `discount_percent`, `flat_discount_etb`, `label`) VALUES
  ('SMART15', 15, 0, '15% Off Total'),
  ('ETHIO2026', 20, 0, '20% Holiday Special'),
  ('FIRST500', 0, 500, '500 ETB Welcome Discount'),
  ('STUDENT10', 10, 0, '10% Student & Youth Discount');

INSERT IGNORE INTO `payment_methods` (`code`, `name`, `full_name`, `description`, `icon`, `accent`, `badge_color`, `account_label`, `default_account`, `sort_order`) VALUES
  ('Telebirr', 'Telebirr', 'Ethio Telecom Mobile Wallet', 'Instant mobile payment via Telebirr app or *127# USSD.', 'smartphone', 'from-[#00A651] to-[#008744]', 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800', 'Telebirr Merchant Code / Shortcode', '990088', 1),
  ('CBE', 'CBE Birr', 'Commercial Bank of Ethiopia', 'Pay via CBE Birr mobile app or internet banking account.', 'landmark', 'from-[#5A2D82] to-[#431B68]', 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800', 'CBE Corporate Account Number', '1000456789012', 2),
  ('Awash', 'Awash Birr Pro', 'Awash International Bank', 'Quick check-out using Awash Birr mobile banking wallet.', 'wallet', 'from-[#0284c7] to-[#0369a1]', 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800', 'Awash Merchant Number', '77221144', 3),
  ('Abyssinia', 'Amole (BoA)', 'Bank of Abyssinia', 'Convenient debit or mobile payment through Amole digital.', 'credit-card', 'from-[#f59e0b] to-[#d97706]', 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800', 'Amole Pay ID', 'BOA-SMARTBUS-01', 4),
  ('Card', 'Visa / Mastercard', 'International & Local Debit/Credit Cards', 'Encrypted 256-bit card transaction with instant confirmation.', 'credit-card', 'from-[#3b82f6] to-[#1d4ed8]', 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800', 'Card Gateway Terminal', 'TERMINAL-ETH-ONLINE-88', 5);

INSERT IGNORE INTO `settings` (`setting_key`, `setting_value`) VALUES
  ('reserved_seats', ''),
  ('app_name', 'Smart Bus Express'),
  ('payment_hold_minutes', '30'),
  ('cancellation_refund_percent', '90'),
  ('schema_version', '4');

-- Routes: both directions between Addis Ababa and every other city.
INSERT IGNORE INTO `routes` (`from_city_id`, `to_city_id`, `distance_km`, `duration_hours`)
SELECT a.`id`, b.`id`, b.`distance_from_addis_km`, GREATEST(1, ROUND(b.`distance_from_addis_km` / 70, 1))
FROM `cities` a JOIN `cities` b ON a.`name` = 'Addis Ababa' AND b.`name` <> 'Addis Ababa';
INSERT IGNORE INTO `routes` (`from_city_id`, `to_city_id`, `distance_km`, `duration_hours`)
SELECT b.`id`, a.`id`, b.`distance_from_addis_km`, GREATEST(1, ROUND(b.`distance_from_addis_km` / 70, 1))
FROM `cities` a JOIN `cities` b ON a.`name` = 'Addis Ababa' AND b.`name` <> 'Addis Ababa';

-- Outbound schedules for the main assigned coaches (one per bus).
INSERT IGNORE INTO `trip_schedules` (`route_id`, `bus_id`, `direction`, `departure_time`, `bay`)
SELECT r.`id`, b.`id`, 'outbound', b.`departure_time`, CONCAT('Bay ', ((b.`sort_order` - 1) % 5) + 1)
FROM `buses` b
JOIN (SELECT 'BUS-101' AS bus_id, 'Bahir Dar' AS city UNION ALL SELECT 'BUS-102', 'Hawassa' UNION ALL
      SELECT 'BUS-103', 'Bahir Dar' UNION ALL SELECT 'BUS-104', 'Dire Dawa' UNION ALL
      SELECT 'BUS-105', 'Jimma' UNION ALL SELECT 'BUS-106', 'Adama' UNION ALL
      SELECT 'BUS-107', 'Gondar' UNION ALL SELECT 'BUS-108', 'Mekelle' UNION ALL
      SELECT 'BUS-109', 'Hawassa' UNION ALL SELECT 'BUS-110', 'Adama') m ON m.`bus_id` = b.`id`
JOIN `cities` c ON c.`name` = m.`city`
JOIN `cities` a ON a.`name` = 'Addis Ababa'
JOIN `routes` r ON r.`from_city_id` = a.`id` AND r.`to_city_id` = c.`id`;

-- Return schedules (separate inbound direction) for the same coaches.
INSERT IGNORE INTO `trip_schedules` (`route_id`, `bus_id`, `direction`, `departure_time`, `bay`)
SELECT r.`id`, m.`bus_id`, 'return', m.`dep_time`, m.`bay`
FROM (SELECT 'BUS-101' AS bus_id, 'Bahir Dar' AS city, '15:00:00' AS dep_time, 'Bay 1' AS bay UNION ALL
      SELECT 'BUS-102', 'Hawassa', '11:30:00', 'Bay 2' UNION ALL
      SELECT 'BUS-103', 'Bahir Dar', '17:30:00', 'Bay 3' UNION ALL
      SELECT 'BUS-104', 'Dire Dawa', '17:30:00', 'Bay 4' UNION ALL
      SELECT 'BUS-105', 'Jimma', '20:30:00', 'Bay 1' UNION ALL
      SELECT 'BUS-106', 'Adama', '17:30:00', 'Bay 5' UNION ALL
      SELECT 'BUS-107', 'Gondar', '23:00:00', 'Bay 2' UNION ALL
      SELECT 'BUS-108', 'Mekelle', '23:30:00', 'Bay 3' UNION ALL
      SELECT 'BUS-109', 'Hawassa', '15:30:00', 'Bay 2' UNION ALL
      SELECT 'BUS-110', 'Adama', '17:00:00', 'Bay 5') m
JOIN `cities` c ON c.`name` = m.`city`
JOIN `cities` a ON a.`name` = 'Addis Ababa'
JOIN `routes` r ON r.`from_city_id` = c.`id` AND r.`to_city_id` = a.`id`;

-- Extra scheduled trips that still need a bus (outbound and return).
INSERT IGNORE INTO `trip_schedules` (`route_id`, `bus_id`, `direction`, `departure_time`, `bay`)
SELECT r.`id`, NULL, 'outbound', s.`t`, 'Bay 4'
FROM (SELECT 'Arba Minch' AS city, '08:30:00' AS t UNION ALL SELECT 'Bishoftu', '07:00:00' UNION ALL
      SELECT 'Dessie', '09:30:00' UNION ALL SELECT 'Harar', '10:00:00' UNION ALL
      SELECT 'Jigjiga', '11:00:00' UNION ALL SELECT 'Shashemene', '08:00:00') s
JOIN `cities` c ON c.`name` = s.`city`
JOIN `cities` a ON a.`name` = 'Addis Ababa'
JOIN `routes` r ON r.`from_city_id` = a.`id` AND r.`to_city_id` = c.`id`;
INSERT IGNORE INTO `trip_schedules` (`route_id`, `bus_id`, `direction`, `departure_time`, `bay`)
SELECT r.`id`, NULL, 'return', s.`t`, 'Bay 4'
FROM (SELECT 'Arba Minch' AS city, '14:00:00' AS t UNION ALL SELECT 'Bishoftu', '09:00:00' UNION ALL
      SELECT 'Dessie', '13:00:00' UNION ALL SELECT 'Harar', '14:00:00' UNION ALL
      SELECT 'Jigjiga', '15:00:00' UNION ALL SELECT 'Shashemene', '10:00:00') s
JOIN `cities` c ON c.`name` = s.`city`
JOIN `cities` a ON a.`name` = 'Addis Ababa'
JOIN `routes` r ON r.`from_city_id` = c.`id` AND r.`to_city_id` = a.`id`;
