<?php
/** Shared-hosting helpers: no SQL views, no foreign keys, maybe no transactions. */

/** Returns an inline subquery that replaces the former SQL view. */
function sb_view($name)
{
    $views = [
        'v_ticket_report' => "SELECT t.`ticket_code`, t.`status`, t.`passenger_name`, t.`passenger_phone`,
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
            LEFT JOIN `reviews` r ON r.`ticket_id` = t.`id`",
        'v_daily_revenue' => "SELECT DATE(p.`paid_at`) AS `day`, COUNT(*) AS `tickets`,
                   SUM(t.`seat_count`) AS `passengers`, SUM(p.`amount_etb`) AS `revenue_etb`
            FROM `payments` p
            JOIN `tickets` t ON t.`id` = p.`ticket_id`
            WHERE p.`status` = 'PAID' AND t.`status` IN ('CONFIRMED','BOARDED') AND p.`paid_at` IS NOT NULL
            GROUP BY DATE(p.`paid_at`)",
        'v_route_popularity' => "SELECT fc.`name` AS `from_city`, tc.`name` AS `to_city`,
                   COUNT(*) AS `tickets`, SUM(t.`seat_count`) AS `passengers`,
                   SUM(p.`amount_etb`) AS `revenue_etb`
            FROM `tickets` t
            JOIN `payments` p ON p.`ticket_id` = t.`id` AND p.`status` = 'PAID'
            JOIN `cities` fc ON fc.`id` = t.`from_city_id`
            JOIN `cities` tc ON tc.`id` = t.`to_city_id`
            WHERE t.`status` IN ('CONFIRMED','BOARDED')
            GROUP BY fc.`name`, tc.`name`",
    ];
    return '(' . $views[$name] . ') AS ' . $name;
}

/** Delete a ticket with all its child rows, so its seats are freed. */
function sb_purge_ticket($id)
{
    $pdo = db();
    foreach (['ticket_seats', 'ticket_addons', 'payments', 'reviews', 'ticket_events'] as $t) {
        $pdo->prepare("DELETE FROM $t WHERE ticket_id = ?")->execute([(int)$id]);
    }
    $pdo->prepare('DELETE FROM tickets WHERE id = ?')->execute([(int)$id]);
}

/** True when another record still points at this one (replaces ON DELETE RESTRICT). */
function sb_in_use($table, $id)
{
    $refs = [
        'buses'           => ['tickets.bus_id', 'ticket_seats.bus_id', 'reviews.bus_id', 'trips.bus_id', 'trip_schedules.bus_id'],
        'drivers'         => ['buses.driver_id'],
        'cities'          => ['tickets.from_city_id', 'tickets.to_city_id', 'routes.from_city_id', 'routes.to_city_id'],
        'bus_classes'     => ['buses.class_code', 'tickets.bus_class_code'],
        'promo_codes'     => ['tickets.promo_code'],
        'travel_extras'   => ['ticket_addons.extra_code'],
        'payment_methods' => ['tickets.payment_method_code', 'payments.method_code'],
        'routes'          => ['trip_schedules.route_id', 'trips.route_id'],
        'trip_schedules'  => ['trips.schedule_id'],
    ];
    foreach (isset($refs[$table]) ? $refs[$table] : [] as $ref) {
        list($t, $c) = explode('.', $ref);
        $st = db()->prepare("SELECT 1 FROM $t WHERE $c = ? LIMIT 1");
        $st->execute([$id]);
        if ($st->fetchColumn()) {
            return true;
        }
    }
    return false;
}
