<?php
/**
 * Idempotent database upgrades.
 * Runs once per database (tracked by settings.schema_version) so an existing
 * installation gets the new tables, columns and views without a reinstall.
 */

function sb_schema_upgrade($force = false)
{
    static $running = false;
    if ($running) {
        return;
    }
    $running = true;
    try {
        $pdo = db();

        // Nothing to upgrade until the base tables exist.
        $pdo->query('SELECT COUNT(*) FROM cities')->fetchColumn();

        if (!$force) {
            try {
                $st = $pdo->prepare("SELECT setting_value FROM settings WHERE setting_key = 'schema_version'");
                $st->execute();
                if ((string)$st->fetchColumn() === '4') {
                    $running = false;
                    return;
                }
            } catch (Throwable $e) {
                // settings table missing -> continue with the upgrade
            }
        }

        $alters = [
            "ALTER TABLE buses ADD COLUMN operational_status ENUM('ACTIVE','MAINTENANCE') NOT NULL DEFAULT 'ACTIVE'",
            "ALTER TABLE tickets ADD COLUMN trip_id BIGINT UNSIGNED NULL DEFAULT NULL",
            "ALTER TABLE tickets ADD COLUMN return_trip_id BIGINT UNSIGNED NULL DEFAULT NULL",
            "ALTER TABLE tickets ADD COLUMN expires_at DATETIME NULL DEFAULT NULL",
            "ALTER TABLE ticket_seats ADD COLUMN trip_id BIGINT UNSIGNED NULL DEFAULT NULL",
            "ALTER TABLE admin_users ADD COLUMN role ENUM('ADMIN','BOOKING_STAFF','PAYMENT_STAFF','BOARDING_STAFF') NOT NULL DEFAULT 'ADMIN'",
            "ALTER TABLE admin_users MODIFY role ENUM('ADMIN','BOOKING_STAFF','PAYMENT_STAFF','BOARDING_STAFF','BOARDING_OFFICER','FLEET_MANAGER','SCHEDULE_COORDINATOR') NOT NULL DEFAULT 'ADMIN'",
            "ALTER TABLE admin_users ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1",
            "ALTER TABLE admin_users ADD COLUMN email VARCHAR(150) NOT NULL DEFAULT ''",
            "ALTER TABLE payments MODIFY status ENUM('PENDING','PAID','REFUNDED','VOID') NOT NULL DEFAULT 'PENDING'",
            "ALTER TABLE payments MODIFY paid_at DATETIME NULL DEFAULT NULL",
            "ALTER TABLE tickets MODIFY status ENUM('PENDING_PAYMENT','CONFIRMED','BOARDED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT'",
        ];
        foreach ($alters as $sql) {
            try {
                $pdo->exec($sql);
            } catch (Throwable $e) {
                // column or change already exists
            }
        }

        $indexes = [
            'ALTER TABLE tickets ADD INDEX idx_tickets_trip (trip_id)',
            'ALTER TABLE tickets ADD INDEX idx_tickets_expires (status, expires_at)',
            'ALTER TABLE admin_users ADD INDEX idx_admin_role (role)',
            'ALTER TABLE ticket_seats ADD INDEX idx_seats_trip (trip_id)',
            'ALTER TABLE ticket_seats ADD INDEX idx_seats_bus_date (bus_id, travel_date)',
        ];
        foreach ($indexes as $sql) {
            try {
                $pdo->exec($sql);
            } catch (Throwable $e) {
                // index already exists
            }
        }
        // Seats are now unique per trip + date (old bookings without a trip fall back to code checks).
        try {
            $pdo->exec('ALTER TABLE ticket_seats DROP INDEX uq_seat_per_trip');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE ticket_seats ADD UNIQUE KEY uq_seat_trip_date (trip_id, travel_date, seat_number, is_active)');
        } catch (Throwable $e) {
        }

        $pdo->exec("CREATE TABLE IF NOT EXISTS `routes` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `trip_schedules` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `trips` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        // Settings
        $pdo->exec("INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
            ('payment_hold_minutes', '30'),
            ('cancellation_refund_percent', '90')");

        // Routes in both directions between Addis Ababa and every other city.
        $pdo->exec("INSERT IGNORE INTO routes (from_city_id, to_city_id, distance_km, duration_hours)
            SELECT a.id, b.id, b.distance_from_addis_km, GREATEST(1, ROUND(b.distance_from_addis_km / 70, 1))
            FROM cities a JOIN cities b ON a.name = 'Addis Ababa' AND b.name <> 'Addis Ababa'");
        $pdo->exec("INSERT IGNORE INTO routes (from_city_id, to_city_id, distance_km, duration_hours)
            SELECT b.id, a.id, b.distance_from_addis_km, GREATEST(1, ROUND(b.distance_from_addis_km / 70, 1))
            FROM cities a JOIN cities b ON a.name = 'Addis Ababa' AND b.name <> 'Addis Ababa'");

        // Seed trip schedules once (only when the table is empty).
        $schedCount = (int)$pdo->query('SELECT COUNT(*) FROM trip_schedules')->fetchColumn();
        if ($schedCount === 0) {
            $pdo->exec("INSERT IGNORE INTO trip_schedules (route_id, bus_id, direction, departure_time, bay)
                SELECT r.id, b.id, 'outbound', b.departure_time, CONCAT('Bay ', ((b.sort_order - 1) % 5) + 1)
                FROM buses b
                JOIN (SELECT 'BUS-101' AS bus_id, 'Bahir Dar' AS city UNION ALL SELECT 'BUS-102', 'Hawassa' UNION ALL
                      SELECT 'BUS-103', 'Bahir Dar' UNION ALL SELECT 'BUS-104', 'Dire Dawa' UNION ALL
                      SELECT 'BUS-105', 'Jimma' UNION ALL SELECT 'BUS-106', 'Adama' UNION ALL
                      SELECT 'BUS-107', 'Gondar' UNION ALL SELECT 'BUS-108', 'Mekelle' UNION ALL
                      SELECT 'BUS-109', 'Hawassa' UNION ALL SELECT 'BUS-110', 'Adama') m ON m.bus_id = b.id
                JOIN cities c ON c.name = m.city
                JOIN cities a ON a.name = 'Addis Ababa'
                JOIN routes r ON r.from_city_id = a.id AND r.to_city_id = c.id");
            $pdo->exec("INSERT IGNORE INTO trip_schedules (route_id, bus_id, direction, departure_time, bay)
                SELECT r.id, m.bus_id, 'return', m.dep_time, m.bay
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
                JOIN cities c ON c.name = m.city
                JOIN cities a ON a.name = 'Addis Ababa'
                JOIN routes r ON r.from_city_id = c.id AND r.to_city_id = a.id");
            $pdo->exec("INSERT IGNORE INTO trip_schedules (route_id, bus_id, direction, departure_time, bay)
                SELECT r.id, NULL, 'outbound', s.t, 'Bay 4'
                FROM (SELECT 'Arba Minch' AS city, '08:30:00' AS t UNION ALL SELECT 'Bishoftu', '07:00:00' UNION ALL
                      SELECT 'Dessie', '09:30:00' UNION ALL SELECT 'Harar', '10:00:00' UNION ALL
                      SELECT 'Jigjiga', '11:00:00' UNION ALL SELECT 'Shashemene', '08:00:00') s
                JOIN cities c ON c.name = s.city
                JOIN cities a ON a.name = 'Addis Ababa'
                JOIN routes r ON r.from_city_id = a.id AND r.to_city_id = c.id");
            $pdo->exec("INSERT IGNORE INTO trip_schedules (route_id, bus_id, direction, departure_time, bay)
                SELECT r.id, NULL, 'return', s.t, 'Bay 4'
                FROM (SELECT 'Arba Minch' AS city, '14:00:00' AS t UNION ALL SELECT 'Bishoftu', '09:00:00' UNION ALL
                      SELECT 'Dessie', '13:00:00' UNION ALL SELECT 'Harar', '14:00:00' UNION ALL
                      SELECT 'Jigjiga', '15:00:00' UNION ALL SELECT 'Shashemene', '10:00:00') s
                JOIN cities c ON c.name = s.city
                JOIN cities a ON a.name = 'Addis Ababa'
                JOIN routes r ON r.from_city_id = c.id AND r.to_city_id = a.id");
        }

        // Views: reports and revenue from confirmed payments only.
        $pdo->exec("CREATE OR REPLACE VIEW `v_ticket_report` AS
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
            LEFT JOIN `reviews` r ON r.`ticket_id` = t.`id`");

        $pdo->exec("CREATE OR REPLACE VIEW `v_daily_revenue` AS
            SELECT DATE(p.`paid_at`) AS `day`, COUNT(*) AS `tickets`,
                   SUM(t.`seat_count`) AS `passengers`, SUM(p.`amount_etb`) AS `revenue_etb`
            FROM `payments` p
            JOIN `tickets` t ON t.`id` = p.`ticket_id`
            WHERE p.`status` = 'PAID' AND t.`status` IN ('CONFIRMED','BOARDED') AND p.`paid_at` IS NOT NULL
            GROUP BY DATE(p.`paid_at`)");

        $pdo->exec("CREATE OR REPLACE VIEW `v_route_popularity` AS
            SELECT fc.`name` AS `from_city`, tc.`name` AS `to_city`,
                   COUNT(*) AS `tickets`, SUM(t.`seat_count`) AS `passengers`,
                   SUM(p.`amount_etb`) AS `revenue_etb`
            FROM `tickets` t
            JOIN `payments` p ON p.`ticket_id` = t.`id` AND p.`status` = 'PAID'
            JOIN `cities` fc ON fc.`id` = t.`from_city_id`
            JOIN `cities` tc ON tc.`id` = t.`to_city_id`
            WHERE t.`status` IN ('CONFIRMED','BOARDED')
            GROUP BY fc.`name`, tc.`name`");

        // Fares: start at 2,000 ETB and scale with the class quality.
        $pdo->exec("UPDATE bus_classes SET price_etb = CASE code
            WHEN 'Economy' THEN 2000
            WHEN 'Standard' THEN 3000
            WHEN 'Luxury' THEN 4500
            WHEN 'VIP Premium' THEN 6500
            WHEN 'Fastest' THEN 8000
            ELSE price_etb END");

        // One distinct driver photo per driver.
        $driverPhotos = [
            '+251 91 122 3344' => 'photo-1507003211169-0a1dd7228f2d',
            '+251 91 233 4455' => 'photo-1506794778202-cad84cf45f1d',
            '+251 91 344 5566' => 'photo-1500648767791-00dcc994a43e',
            '+251 91 455 6677' => 'photo-1519085360753-af0119f7cbe7',
            '+251 91 566 7788' => 'photo-1534528741775-53994a69daeb',
            '+251 91 677 8899' => 'photo-1507591064344-4c6ce005b128',
            '+251 91 788 9900' => 'photo-1544005313-94ddf0286df2',
            '+251 91 899 0011' => 'photo-1517841905240-472988babdf9',
            '+251 92 100 2233' => 'photo-1524504388940-b1c1722653e1',
            '+251 92 211 3344' => 'photo-1539571696357-5a69c17a67c6',
            '+251 92 322 4455' => 'photo-1527980965255-d3b416303d12',
            '+251 92 433 5566' => 'photo-1552058544-f2b08422138a',
            '+251 92 544 6677' => 'photo-1560250097-0b93528c311a',
            '+251 92 655 7788' => 'photo-1554151228-14d9def656e4',
            '+251 92 766 8899' => 'photo-1502685104226-ee32379fefbe',
        ];
        $photoStmt = $pdo->prepare('UPDATE drivers SET avatar_url = ? WHERE phone = ?');
        foreach ($driverPhotos as $phone => $photo) {
            $photoStmt->execute(['https://images.unsplash.com/' . $photo . '?w=160&auto=format&fit=crop&q=80', $phone]);
        }

        // Obsolete demo table: the departures board now reads the shared trips table.
        try {
            $pdo->exec('DROP TABLE IF EXISTS departures');
        } catch (Throwable $e) {
        }

        $pdo->exec("INSERT INTO settings (setting_key, setting_value) VALUES ('schema_version', '4')
            ON DUPLICATE KEY UPDATE setting_value = '4'");
    } catch (Throwable $e) {
        // Database not installed yet or not reachable: ignore, index.php shows the setup page.
    }
    $running = false;
}
