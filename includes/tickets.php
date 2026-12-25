<?php
/**
 * Smart Bus Express — business logic (tickets, seats, payments, reviews).
 * Every database call uses PDO prepared statements.
 */
require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/upgrades.php';

/* ---------------------------------------------------------------------------
 * Small helpers
 * ------------------------------------------------------------------------- */

function sb_str($v, $max)
{
    $s = is_string($v) ? trim($v) : (is_numeric($v) ? (string)$v : '');
    if (mb_strlen($s) > $max) {
        $s = mb_substr($s, 0, $max);
    }
    return $s;
}

/** Full name: letters in any language, spaces, apostrophe, hyphen and dot only. */
function sb_valid_name($v, $min = 2)
{
    if (!is_string($v)) {
        return false;
    }
    $v = trim($v);
    $len = mb_strlen($v);
    if ($len < $min || $len > 120) {
        return false;
    }
    return (bool)preg_match("/^[\p{L}][\p{L}\p{M} ,'.\-]*$/u", $v);
}

/** Phone: digits, spaces, +, -, brackets; 7 to 15 digits. */
function sb_valid_phone($v)
{
    if (!is_string($v)) {
        return false;
    }
    $v = trim($v);
    if ($v === '' || strlen($v) > 40 || !preg_match('/^\+?[0-9 ()\-]+$/', $v)) {
        return false;
    }
    $digits = preg_replace('/\D+/', '', $v);
    return strlen($digits) >= 7 && strlen($digits) <= 15;
}

function sb_valid_email($v)
{
    if (!is_string($v)) {
        return false;
    }
    $v = trim($v);
    return $v !== '' && strlen($v) <= 150 && filter_var($v, FILTER_VALIDATE_EMAIL) !== false;
}

/** Free text for names of things, meals, comments: letters, digits and common punctuation. */
function sb_valid_plain_text($v, $max = 255)
{
    if (!is_string($v)) {
        return false;
    }
    $v = trim($v);
    if (mb_strlen($v) > $max) {
        return false;
    }
    return (bool)preg_match("/^[\p{L}\p{N}\p{M} .,'&()\/:;+\-%!?\"\r\n]*$/u", $v);
}

function sb_valid_date($v)
{
    if (!is_string($v) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) {
        return false;
    }
    return checkdate((int)$m[2], (int)$m[3], (int)$m[1]);
}

function sb_today_eat()
{
    return (new DateTimeImmutable('now', new DateTimeZone('Africa/Addis_Ababa')))->format('Y-m-d');
}

function sb_is_duplicate($e)
{
    return $e instanceof PDOException && isset($e->errorInfo[1]) && (int)$e->errorInfo[1] === 1062;
}

function sb_iso($dt)
{
    if (!$dt) {
        return null;
    }
    $d = new DateTime($dt, new DateTimeZone('UTC'));
    return $d->format('Y-m-d\TH:i:s.v\Z');
}

/** "06:00:00" + hours  ->  "07:30 AM"  (same maths as the original JavaScript) */
function sb_add_hours($time24, $hours)
{
    $p = explode(':', $time24);
    $start = ((int)$p[0]) * 60 + (int)$p[1];
    $total = (int)round($start + $hours * 60);
    $n = (($total % 1440) + 1440) % 1440;
    $h = intdiv($n, 60);
    $m = $n % 60;
    $period = $h >= 12 ? 'PM' : 'AM';
    $h12 = $h % 12;
    if ($h12 === 0) {
        $h12 = 12;
    }
    return sprintf('%02d:%02d %s', $h12, $m, $period);
}

function sb_route_distance($fromName, $fromKm, $toName, $toKm)
{
    if ($fromName === $toName) {
        return 0;
    }
    if ($fromName === 'Addis Ababa') {
        return (int)$toKm;
    }
    if ($toName === 'Addis Ababa') {
        return (int)$fromKm;
    }
    return (int)round(((int)$fromKm + (int)$toKm) * 0.85);
}

function sb_setting($key, $default = '')
{
    $st = db()->prepare('SELECT setting_value FROM settings WHERE setting_key = ?');
    $st->execute([$key]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}

function sb_reserved_seats()
{
    $raw = (string)sb_setting('reserved_seats', '');
    $out = [];
    foreach (explode(',', $raw) as $s) {
        $n = (int)trim($s);
        if ($n > 0) {
            $out[] = $n;
        }
    }
    return $out;
}

function sb_log_event($ticketId, $type, $details = '')
{
    $st = db()->prepare('INSERT INTO ticket_events (ticket_id, event_type, details, created_at) VALUES (?, ?, ?, ?)');
    $st->execute([(int)$ticketId, $type, sb_str($details, 255), gmdate('Y-m-d H:i:s')]);
}

/** Minutes an unpaid booking keeps its seats before it expires. */
function sb_hold_minutes()
{
    $m = (int)sb_setting('payment_hold_minutes', '30');
    return ($m >= 5 && $m <= 1440) ? $m : 30;
}

/** Percent of the fare returned when a paid ticket is cancelled before travel. */
function sb_refund_percent()
{
    $p = (int)sb_setting('cancellation_refund_percent', '90');
    return ($p >= 0 && $p <= 100) ? $p : 90;
}

/** "06:30" + 8.5 hours -> "15:00:00" (wraps around midnight). */
function sb_time_add($time, $hours)
{
    $p = explode(':', $time);
    $start = ((int)$p[0]) * 60 + (int)(isset($p[1]) ? $p[1] : 0);
    $total = (int)round($start + $hours * 60);
    $n = (($total % 1440) + 1440) % 1440;
    return sprintf('%02d:%02d:00', intdiv($n, 60), $n % 60);
}

/** Release seats of unpaid bookings whose hold time has passed. */
function sb_expire_unpaid()
{
    $pdo = db();
    $now = gmdate('Y-m-d H:i:s');
    try {
        $st = $pdo->prepare("SELECT id FROM tickets WHERE status = 'PENDING_PAYMENT' AND expires_at IS NOT NULL AND expires_at < ?");
        $st->execute([$now]);
        $ids = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    } catch (Throwable $e) {
        return;
    }
    foreach ($ids as $id) {
        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE ticket_seats SET is_active = NULL WHERE ticket_id = ?')->execute([$id]);
            $pdo->prepare("UPDATE tickets SET status = 'EXPIRED', cancelled_at = ? WHERE id = ? AND status = 'PENDING_PAYMENT'")
                ->execute([$now, $id]);
            $pdo->prepare("UPDATE payments SET status = 'VOID' WHERE ticket_id = ? AND status = 'PENDING'")->execute([$id]);
            sb_log_event($id, 'EXPIRED', 'Unpaid booking expired after ' . sb_hold_minutes() . ' minutes; seats released');
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
        }
    }
}

/* ---------------------------------------------------------------------------
 * Trips: the one shared record used by the departures board and bookings
 * ------------------------------------------------------------------------- */

/** Create the dated trip rows for every active schedule between two dates (idempotent). */
function sb_ensure_trips($fromDate, $toDate)
{
    if (!sb_valid_date($fromDate) || !sb_valid_date($toDate) || $toDate < $fromDate) {
        return;
    }
    $pdo = db();
    $scheds = $pdo->query("SELECT s.id, s.route_id, s.bus_id, s.direction, s.departure_time, s.bay, r.duration_hours
                           FROM trip_schedules s JOIN routes r ON r.id = s.route_id
                           WHERE s.is_active = 1 AND r.is_active = 1")->fetchAll();
    if (!$scheds) {
        return;
    }
    $st = $pdo->prepare('SELECT COUNT(*) FROM trips WHERE schedule_id = ? AND travel_date = ?');
    $ins = $pdo->prepare('INSERT IGNORE INTO trips (schedule_id, route_id, bus_id, direction, travel_date, departure_time, arrival_time, bay, status, created_at)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $now = gmdate('Y-m-d H:i:s');
    $cur = new DateTimeImmutable($fromDate);
    $end = new DateTimeImmutable($toDate);
    while ($cur <= $end) {
        $date = $cur->format('Y-m-d');
        foreach ($scheds as $s) {
            $st->execute([(int)$s['id'], $date]);
            if ((int)$st->fetchColumn() > 0) {
                continue;
            }
            $arrival = sb_time_add((string)$s['departure_time'], (float)$s['duration_hours']);
            $ins->execute([(int)$s['id'], (int)$s['route_id'], $s['bus_id'], $s['direction'], $date,
                           $s['departure_time'], $arrival, $s['bay'], 'SCHEDULED', $now]);
        }
        $cur = $cur->modify('+1 day');
    }
}

/** Remaining bookable seats on one trip (total seats minus active seats minus reserved seat numbers). */
function sb_trip_remaining($totalSeats, $bookedSeats)
{
    $total = (int)$totalSeats;
    $reserved = sb_reserved_seats();
    $reservedCount = 0;
    foreach ($reserved as $n) {
        if ($n >= 1 && $n <= $total) {
            $reservedCount++;
        }
    }
    return max(0, $total - (int)$bookedSeats - $reservedCount);
}

/** Search scheduled trips for a route and date. Returns the list shown in the booking page. */
function sb_search_trips($from, $to, $date)
{
    $from = sb_str($from, 80);
    $to = sb_str($to, 80);
    if ($from === '' || $to === '' || $from === $to) {
        return [];
    }
    if (!sb_valid_date($date)) {
        throw new ApiError('Please choose a valid travel date.', 422);
    }
    sb_expire_unpaid();
    sb_ensure_trips($date, $date);
    $pdo = db();
    $sql = "SELECT t.id, t.travel_date, t.direction, t.departure_time, t.arrival_time, t.bay, t.status,
                   r.duration_hours, fc.name AS from_city, tc.name AS to_city,
                   b.id AS bus_id, b.bus_number, b.model, b.plate_number, b.class_code, b.total_seats,
                   b.is_active AS bus_active, b.operational_status AS bus_status,
                   d.full_name AS driver_name, d.avatar_url AS driver_avatar, d.rating AS driver_rating, d.trips_completed,
                   bc.type_name AS class_name, bc.price_etb,
                   (SELECT COUNT(*) FROM ticket_seats ts WHERE ts.trip_id = t.id AND ts.travel_date = t.travel_date AND ts.is_active = 1) AS booked_seats
            FROM trips t
            JOIN routes r ON r.id = t.route_id
            JOIN cities fc ON fc.id = r.from_city_id
            JOIN cities tc ON tc.id = r.to_city_id
            LEFT JOIN buses b ON b.id = t.bus_id
            LEFT JOIN drivers d ON d.id = b.driver_id
            LEFT JOIN bus_classes bc ON bc.code = b.class_code
            WHERE fc.name = ? AND tc.name = ? AND t.travel_date = ? AND t.status IN ('SCHEDULED','BOARDING')
            ORDER BY t.departure_time, t.id";
    $st = $pdo->prepare($sql);
    $st->execute([$from, $to, $date]);
    $rows = $st->fetchAll();
    $nowEat = new DateTimeImmutable('now', new DateTimeZone('Africa/Addis_Ababa'));
    $out = [];
    foreach ($rows as $r) {
        $dep = new DateTimeImmutable($r['travel_date'] . ' ' . $r['departure_time'], new DateTimeZone('Africa/Addis_Ababa'));
        $past = $dep <= $nowEat;
        $hasBus = !empty($r['bus_id']) && (int)$r['total_seats'] > 0;
        $busUsable = $hasBus && (int)$r['bus_active'] === 1 && $r['bus_status'] === 'ACTIVE';
        $total = $busUsable ? (int)$r['total_seats'] : 0;
        $booked = $busUsable ? (int)$r['booked_seats'] : 0;
        $remaining = $busUsable ? sb_trip_remaining($total, $booked) : 0;
        $out[] = [
            'id'            => (int)$r['id'],
            'travelDate'    => $r['travel_date'],
            'direction'     => $r['direction'],
            'from'          => $r['from_city'],
            'to'            => $r['to_city'],
            'departureTime' => sb_add_hours($r['departure_time'], 0),
            'departure24'   => substr($r['departure_time'], 0, 5),
            'arrivalTime'   => sb_add_hours($r['arrival_time'], 0),
            'bay'           => $r['bay'],
            'status'        => $r['status'],
            'durationHours' => (float)$r['duration_hours'],
            'busId'         => $busUsable ? $r['bus_id'] : null,
            'busNumber'     => $busUsable ? $r['bus_number'] : '',
            'model'         => $busUsable ? $r['model'] : '',
            'plateNumber'   => $busUsable ? $r['plate_number'] : '',
            'classCode'     => $busUsable ? $r['class_code'] : null,
            'className'     => $busUsable && $r['class_name'] ? $r['class_name'] : ($busUsable ? $r['class_code'] : 'Bus not assigned'),
            'price'         => $busUsable ? (int)$r['price_etb'] : 0,
            'totalSeats'    => $total,
            'bookedSeats'   => $booked,
            'remainingSeats'=> $remaining,
            'driverName'    => $busUsable ? $r['driver_name'] : '',
            'driverAvatar'  => $busUsable ? $r['driver_avatar'] : '',
            'rating'        => $busUsable ? (float)$r['driver_rating'] : 0,
            'tripsCompleted'=> $busUsable ? (int)$r['trips_completed'] : 0,
            'bookable'      => !$past,
            'past'          => $past,
        ];
    }
    return $out;
}

/** One trip with its route and bus data, or null. */
function sb_get_trip($tripId)
{
    $st = db()->prepare("SELECT t.id, t.travel_date, t.direction, t.departure_time, t.arrival_time, t.bay, t.status,
                                t.bus_id, t.route_id, r.duration_hours, r.from_city_id, r.to_city_id,
                                fc.name AS from_city, tc.name AS to_city,
                                b.class_code, b.total_seats, b.is_active AS bus_active, b.operational_status,
                                (SELECT COUNT(*) FROM ticket_seats ts WHERE ts.trip_id = t.id AND ts.travel_date = t.travel_date AND ts.is_active = 1) AS booked_seats
                         FROM trips t
                         JOIN routes r ON r.id = t.route_id
                         JOIN cities fc ON fc.id = r.from_city_id
                         JOIN cities tc ON tc.id = r.to_city_id
                         LEFT JOIN buses b ON b.id = t.bus_id
                         WHERE t.id = ?");
    $st->execute([(int)$tripId]);
    return $st->fetch() ?: null;
}

/** Find a return trip on the given date with free seats, preferring the same bus class. */
function sb_find_return_trip($from, $to, $date, $classCode, $seatsNeeded)
{
    if (!sb_valid_date($date)) {
        return null;
    }
    sb_ensure_trips($date, $date);
    $st = db()->prepare("SELECT t.id, t.travel_date, t.bus_id, b.class_code, b.total_seats,
                                (SELECT COUNT(*) FROM ticket_seats ts WHERE ts.trip_id = t.id AND ts.travel_date = t.travel_date AND ts.is_active = 1) AS booked_seats
                         FROM trips t
                         JOIN routes r ON r.id = t.route_id
                         JOIN cities fc ON fc.id = r.from_city_id
                         JOIN cities tc ON tc.id = r.to_city_id
                         JOIN buses b ON b.id = t.bus_id
                         WHERE fc.name = ? AND tc.name = ? AND t.travel_date = ?
                           AND t.status IN ('SCHEDULED','BOARDING') AND b.is_active = 1 AND b.operational_status = 'ACTIVE'
                         ORDER BY (b.class_code = ?) DESC, t.departure_time, t.id");
    $st->execute([$from, $to, $date, $classCode]);
    foreach ($st->fetchAll() as $r) {
        if (sb_trip_remaining($r['total_seats'], $r['booked_seats']) >= $seatsNeeded) {
            return $r;
        }
    }
    return null;
}

/* ---------------------------------------------------------------------------
 * Boot data (reference tables turned into the JS constants the UI expects)
 * ------------------------------------------------------------------------- */

function sb_boot_data($owner)
{
    sb_schema_upgrade();
    sb_expire_unpaid();
    $pdo = db();
    $todayEat = sb_today_eat();
    sb_ensure_trips($todayEat, (new DateTimeImmutable($todayEat))->modify('+14 days')->format('Y-m-d'));

    // Open the booking page on today when the default route still has a departure, else tomorrow.
    $defaultDate = $todayEat;
    $nowEat = new DateTimeImmutable('now', new DateTimeZone('Africa/Addis_Ababa'));
    $pair = $pdo->query('SELECT name FROM cities WHERE is_active = 1 ORDER BY sort_order, id LIMIT 2')->fetchAll(PDO::FETCH_COLUMN);
    if (count($pair) === 2) {
        $stToday = $pdo->prepare("SELECT COUNT(*)
                                  FROM trips t
                                  JOIN routes r ON r.id = t.route_id
                                  JOIN cities fc ON fc.id = r.from_city_id
                                  JOIN cities tc ON tc.id = r.to_city_id
                                  WHERE fc.name = ? AND tc.name = ? AND t.travel_date = ?
                                    AND t.status IN ('SCHEDULED','BOARDING') AND t.departure_time > ?");
        $stToday->execute([$pair[0], $pair[1], $todayEat, $nowEat->format('H:i:s')]);
        if ((int)$stToday->fetchColumn() === 0) {
            $defaultDate = (new DateTimeImmutable($todayEat))->modify('+1 day')->format('Y-m-d');
        }
    }

    $cities = [];
    $cityDistance = [];
    $cityWeather = [];
    foreach ($pdo->query('SELECT name, distance_from_addis_km, weather_temp, weather_condition, weather_icon FROM cities WHERE is_active = 1 ORDER BY sort_order, id') as $r) {
        $cities[] = $r['name'];
        $cityDistance[$r['name']] = (int)$r['distance_from_addis_km'];
        $cityWeather[$r['name']] = [
            'temp'      => $r['weather_temp'],
            'condition' => $r['weather_condition'],
            'icon'      => $r['weather_icon'],
        ];
    }

    $amen = [];
    foreach ($pdo->query('SELECT class_code, amenity FROM bus_class_amenities ORDER BY sort_order, id') as $r) {
        $amen[$r['class_code']][] = $r['amenity'];
    }
    $busClasses = [];
    foreach ($pdo->query('SELECT * FROM bus_classes ORDER BY sort_order, code') as $r) {
        $busClasses[$r['code']] = [
            'type'        => $r['type_name'],
            'code'        => $r['code'],
            'price'       => (int)$r['price_etb'],
            'tagline'     => $r['tagline'],
            'description' => $r['description'],
            'badgeColor'  => $r['badge_color'],
            'amenities'   => isset($amen[$r['code']]) ? $amen[$r['code']] : [],
            'speedFactor' => (float)$r['speed_factor'],
        ];
    }

    $fleet = [];
    $sqlFleet = 'SELECT b.id, b.bus_number, b.model, b.plate_number, b.class_code, b.departure_time,
                        b.base_duration_hours, b.total_seats, b.has_wifi, b.has_ac, b.has_power_outlets,
                        b.has_refreshments, b.has_restroom, b.operational_status,
                        d.full_name, d.phone, d.avatar_url, d.rating, d.trips_completed
                 FROM buses b JOIN drivers d ON d.id = b.driver_id
                 WHERE b.is_active = 1 ORDER BY b.sort_order, b.id';
    foreach ($pdo->query($sqlFleet) as $r) {
        $fleet[] = [
            'id'                => $r['id'],
            'busNumber'         => $r['bus_number'],
            'model'             => $r['model'],
            'plateNumber'       => $r['plate_number'],
            'driverName'        => $r['full_name'],
            'driverPhone'       => $r['phone'],
            'driverAvatar'      => $r['avatar_url'],
            'rating'            => (float)$r['rating'],
            'tripsCompleted'    => (int)$r['trips_completed'],
            'totalSeats'        => (int)$r['total_seats'],
            'quality'           => $r['class_code'],
            'departureTime'     => sb_add_hours($r['departure_time'], 0),
            'baseDurationHours' => (float)$r['base_duration_hours'],
            'wifi'              => (bool)$r['has_wifi'],
            'airConditioning'   => (bool)$r['has_ac'],
            'powerOutlets'      => (bool)$r['has_power_outlets'],
            'refreshments'      => (bool)$r['has_refreshments'],
            'restroom'          => (bool)$r['has_restroom'],
            'operationalStatus' => $r['operational_status'],
        ];
    }

    $extras = [];
    foreach ($pdo->query('SELECT * FROM travel_extras WHERE is_active = 1 ORDER BY sort_order, code') as $r) {
        $extras[$r['code']] = [
            'id'          => $r['code'],
            'name'        => $r['name'],
            'price'       => (int)$r['price_etb'],
            'icon'        => $r['icon'],
            'description' => $r['description'],
        ];
    }

    $promos = [];
    $today = gmdate('Y-m-d');
    foreach ($pdo->query('SELECT * FROM promo_codes WHERE is_active = 1 ORDER BY code') as $r) {
        if ($r['expires_at'] !== null && $r['expires_at'] < $today) {
            continue;
        }
        if ($r['max_uses'] !== null && (int)$r['times_used'] >= (int)$r['max_uses']) {
            continue;
        }
        $promos[$r['code']] = [
            'discountPercent' => (int)$r['discount_percent'],
            'flatDiscount'    => (int)$r['flat_discount_etb'],
            'label'           => $r['label'],
        ];
    }

    $payments = [];
    foreach ($pdo->query('SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY sort_order, code') as $r) {
        $payments[$r['code']] = [
            'id'             => $r['code'],
            'name'           => $r['name'],
            'fullName'       => $r['full_name'],
            'description'    => $r['description'],
            'icon'           => $r['icon'],
            'accent'         => $r['accent'],
            'badgeColor'     => $r['badge_color'],
            'accountLabel'   => $r['account_label'],
            'defaultAccount' => $r['default_account'],
        ];
    }

    // Departures board = today's trips (same records that customers book).
    $statusColors = [
        'SCHEDULED' => 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
        'BOARDING'  => 'bg-emerald-500 text-white animate-pulse',
        'DEPARTED'  => 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
        'ARRIVED'   => 'bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300',
        'CANCELLED' => 'bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300',
    ];
    $departures = [];
    $depSql = "SELECT t.id, t.departure_time, t.direction, t.status, t.bay,
                      fc.name AS from_city, tc.name AS to_city,
                      b.bus_number, b.plate_number
               FROM trips t
               JOIN routes r ON r.id = t.route_id
               JOIN cities fc ON fc.id = r.from_city_id
               JOIN cities tc ON tc.id = r.to_city_id
               LEFT JOIN buses b ON b.id = t.bus_id
               WHERE t.travel_date = ? AND t.status <> 'CANCELLED'
               ORDER BY t.departure_time, t.id";
    $depSt = $pdo->prepare($depSql);
    $depSt->execute([$todayEat]);
    foreach ($depSt->fetchAll() as $r) {
        $departures[] = [
            'tripId'      => (int)$r['id'],
            'time'        => sb_add_hours($r['departure_time'], 0),
            'time24'      => substr($r['departure_time'], 0, 5),
            'from'        => $r['from_city'],
            'to'          => $r['to_city'],
            'destination' => $r['to_city'],
            'bus'         => $r['bus_number'] ? $r['bus_number'] : 'Bus not assigned',
            'plate'       => $r['plate_number'] ? $r['plate_number'] : '—',
            'bay'         => $r['bay'] !== '' ? $r['bay'] : '—',
            'direction'   => $r['direction'],
            'status'      => $r['status'],
            'statusColor' => isset($statusColors[$r['status']]) ? $statusColors[$r['status']] : $statusColors['SCHEDULED'],
        ];
    }

    return [
        'today'          => $todayEat,
        'defaultDate'    => $defaultDate,
        'policy'         => [
            'holdMinutes'   => sb_hold_minutes(),
            'refundPercent' => sb_refund_percent(),
        ],
        'cities'         => $cities,
        'cityDistance'   => (object)$cityDistance,
        'cityWeather'    => (object)$cityWeather,
        'busClasses'     => (object)$busClasses,
        'fleet'          => $fleet,
        'reservedSeats'  => sb_reserved_seats(),
        'travelExtras'   => (object)$extras,
        'promoCodes'     => (object)$promos,
        'paymentMethods' => (object)$payments,
        'departures'     => $departures,
        'tickets'        => sb_load_tickets('WHERE t.owner_token = ?', [$owner]),
        'csrf'           => sb_csrf_token(),
        'sessionTimeout' => SB_SESSION_TIMEOUT,
    ];
}

/* ---------------------------------------------------------------------------
 * Reading tickets (returned in exactly the shape the front-end expects)
 * ------------------------------------------------------------------------- */

function sb_ticket_select_sql()
{
    return 'SELECT t.id, t.ticket_code, t.bus_id, t.bus_class_code, t.trip_type, t.travel_date, t.return_date,
                   t.trip_id, t.return_trip_id, t.expires_at,
                   t.departure_time, t.arrival_time, t.duration_hours, t.distance_km,
                   t.passenger_name, t.passenger_phone, t.passenger_email, t.emergency_contact,
                   t.gender, t.meal_preference, t.assistance,
                   t.seat_count, t.unit_price, t.base_fare, t.extras_total, t.subtotal,
                   t.discount_amount, t.total_price, t.promo_code,
                   t.payment_method_code, t.payment_account, t.status, t.issued_at,
                   p.reference AS payment_reference, p.status AS payment_status,
                   b.bus_number, b.plate_number, d.full_name AS driver_name,
                   fc.name AS from_city, tc.name AS to_city
            FROM tickets t
            JOIN buses   b  ON b.id  = t.bus_id
            JOIN drivers d  ON d.id  = b.driver_id
            JOIN cities  fc ON fc.id = t.from_city_id
            JOIN cities  tc ON tc.id = t.to_city_id
            LEFT JOIN payments p ON p.ticket_id = t.id';
}

function sb_load_tickets($whereSql, $params, $order = 'ORDER BY t.issued_at DESC, t.id DESC')
{
    $pdo = db();
    $st = $pdo->prepare(sb_ticket_select_sql() . ' ' . $whereSql . ' ' . $order);
    $st->execute($params);
    $rows = $st->fetchAll();
    if (!$rows) {
        return [];
    }

    $ids = array_map('intval', array_column($rows, 'id'));
    $in = implode(',', $ids);               // integers only -> safe

    $seats = [];
    foreach ($pdo->query("SELECT ticket_id, seat_number FROM ticket_seats WHERE ticket_id IN ($in) ORDER BY seat_number") as $r) {
        $seats[(int)$r['ticket_id']][] = (int)$r['seat_number'];
    }
    $addons = [];
    foreach ($pdo->query("SELECT ticket_id, extra_code FROM ticket_addons WHERE ticket_id IN ($in)") as $r) {
        $addons[(int)$r['ticket_id']][$r['extra_code']] = true;
    }
    $reviews = [];
    foreach ($pdo->query("SELECT ticket_id, rating, comment, tags, reviewed_at FROM reviews WHERE ticket_id IN ($in)") as $r) {
        $tags = json_decode((string)$r['tags'], true);
        $reviews[(int)$r['ticket_id']] = [
            'rating'     => (int)$r['rating'],
            'comment'    => (string)$r['comment'],
            'tags'       => is_array($tags) ? array_values($tags) : [],
            'reviewedAt' => sb_iso($r['reviewed_at']),
        ];
    }
    $extraCodes = $pdo->query('SELECT code FROM travel_extras ORDER BY sort_order, code')->fetchAll(PDO::FETCH_COLUMN);

    $out = [];
    foreach ($rows as $r) {
        $id = (int)$r['id'];
        $flags = [];
        foreach ($extraCodes as $code) {
            $flags[$code] = !empty($addons[$id][$code]);
        }
        $ticket = [
            'ticketId'      => $r['ticket_code'],
            'passenger'     => [
                'fullName'         => $r['passenger_name'],
                'phone'            => $r['passenger_phone'],
                'email'            => $r['passenger_email'],
                'emergencyContact' => $r['emergency_contact'],
                'gender'           => $r['gender'],
                'meal'             => $r['meal_preference'],
                'assistance'       => $r['assistance'],
            ],
            'busId'         => $r['bus_id'],
            'busNumber'     => $r['bus_number'],
            'plateNumber'   => $r['plate_number'],
            'driverName'    => $r['driver_name'],
            'from'          => $r['from_city'],
            'to'            => $r['to_city'],
            'busClass'      => $r['bus_class_code'],
            'tripType'      => $r['trip_type'],
            'seats'         => isset($seats[$id]) ? $seats[$id] : [],
            'totalPrice'    => (int)$r['total_price'],
            'breakdown'     => [
                'unitPrice'      => (int)$r['unit_price'],
                'seatCount'      => (int)$r['seat_count'],
                'isRoundTrip'    => $r['trip_type'] === 'round-trip',
                'baseFare'       => (int)$r['base_fare'],
                'extrasTotal'    => (int)$r['extras_total'],
                'subtotal'       => (int)$r['subtotal'],
                'discountAmount' => (int)$r['discount_amount'],
                'netTotal'       => (int)$r['total_price'],
            ],
            'addOns'        => (object)$flags,
            'promoCode'     => $r['promo_code'],
            'travelDate'    => $r['travel_date'],
            'returnDate'    => $r['return_date'],
            'departureTime' => $r['departure_time'],
            'arrivalTime'   => $r['arrival_time'],
            'durationHours' => (float)$r['duration_hours'],
            'distanceKm'    => (int)$r['distance_km'],
            'paymentMethod' => $r['payment_method_code'],
            'paymentAccount' => $r['payment_account'],
            'paymentReference' => $r['payment_reference'],
            'paymentStatus' => $r['payment_status'],
            'tripId'        => $r['trip_id'] !== null ? (int)$r['trip_id'] : null,
            'returnTripId'  => $r['return_trip_id'] !== null ? (int)$r['return_trip_id'] : null,
            'expiresAt'     => sb_iso($r['expires_at']),
            'expiresInSeconds' => ($r['status'] === 'PENDING_PAYMENT' && !empty($r['expires_at']))
                ? max(0, strtotime($r['expires_at'] . ' UTC') - time()) : null,
            'bookingRef'    => $r['ticket_code'],
            'issuedAt'      => sb_iso($r['issued_at']),
            'status'        => $r['status'],
        ];
        if (isset($reviews[$id])) {
            $ticket['review'] = $reviews[$id];
        }
        $out[] = $ticket;
    }
    return $out;
}

/** Find one ticket by its public code (optionally limited to one owner). */
function sb_get_ticket($code, $owner = null)
{
    if ($owner === null) {
        $list = sb_load_tickets('WHERE t.ticket_code = ?', [$code]);
    } else {
        $list = sb_load_tickets('WHERE t.ticket_code = ? AND t.owner_token = ?', [$code, $owner]);
    }
    return $list ? $list[0] : null;
}

function sb_owned_row($code, $owner)
{
    $st = db()->prepare('SELECT t.id, t.status, t.bus_id, t.bus_class_code, t.trip_type, t.travel_date, t.return_date,
                                t.total_price, t.payment_method_code, t.trip_id, t.return_trip_id, t.seat_count,
                                t.from_city_id, t.to_city_id, fc.name AS from_city, tc.name AS to_city
                         FROM tickets t
                         JOIN cities fc ON fc.id = t.from_city_id
                         JOIN cities tc ON tc.id = t.to_city_id
                         WHERE t.ticket_code = ? AND t.owner_token = ?');
    $st->execute([$code, $owner]);
    $row = $st->fetch();
    if (!$row) {
        throw new ApiError('Ticket not found.', 404);
    }
    return $row;
}

/* ---------------------------------------------------------------------------
 * Seats
 * ------------------------------------------------------------------------- */

function sb_taken_seats($busId, $date, $tripId = null)
{
    if (!sb_valid_date($date)) {
        throw new ApiError('Invalid date.', 422);
    }
    sb_expire_unpaid();
    if ($tripId !== null && (int)$tripId > 0) {
        $st = db()->prepare('SELECT seat_number FROM ticket_seats WHERE trip_id = ? AND travel_date = ? AND is_active = 1 ORDER BY seat_number');
        $st->execute([(int)$tripId, $date]);
        return array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    }
    $st = db()->prepare('SELECT seat_number FROM ticket_seats WHERE trip_id IS NULL AND bus_id = ? AND travel_date = ? AND is_active = 1 ORDER BY seat_number');
    $st->execute([sb_str($busId, 20), $date]);
    return array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
}

/* ---------------------------------------------------------------------------
 * Creating a ticket (called after the payment is authorised in the UI)
 * ------------------------------------------------------------------------- */

function sb_price($unit, $seatCount, $isRound, $extraPrices, $promo)
{
    $mult = $isRound ? 1.9 : 1.0;          // 10% off the return leg
    $base = $unit * $seatCount * $mult;
    $extrasTotal = 0;
    foreach ($extraPrices as $p) {
        $extrasTotal += $p * $seatCount;
    }
    $subtotal = $base + $extrasTotal;
    $discount = 0;
    if ($promo) {
        if ((int)$promo['discount_percent'] > 0) {
            $discount += ($subtotal * (int)$promo['discount_percent']) / 100;
        }
        if ((int)$promo['flat_discount_etb'] > 0) {
            $discount += (int)$promo['flat_discount_etb'];
        }
    }
    return [
        'baseFare'       => (int)round($base),
        'extrasTotal'    => (int)round($extrasTotal),
        'subtotal'       => (int)round($subtotal),
        'discountAmount' => (int)round($discount),
        'netTotal'       => max(0, (int)round($subtotal - $discount)),
    ];
}

function sb_create_ticket($d, $owner)
{
    if (!is_array($d)) {
        throw new ApiError('Invalid ticket data.', 422);
    }
    $pdo = db();

    // ---- passenger -------------------------------------------------------
    $p = (isset($d['passenger']) && is_array($d['passenger'])) ? $d['passenger'] : [];
    $name = sb_str(isset($p['fullName']) ? $p['fullName'] : '', 120);
    if ($name === '') {
        throw new ApiError('Please enter passenger full name.', 422);
    }
    if (!sb_valid_name($name)) {
        throw new ApiError("Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).", 422);
    }
    $phone = sb_str(isset($p['phone']) ? $p['phone'] : '', 40);
    if ($phone === '') {
        throw new ApiError('Please enter a valid passenger phone number for travel SMS.', 422);
    }
    if (!sb_valid_phone($phone)) {
        throw new ApiError('Phone number must have 7 to 15 digits, for example 0911 22 33 44.', 422);
    }
    $email = sb_str(isset($p['email']) ? $p['email'] : '', 150);
    if ($email !== '' && !sb_valid_email($email)) {
        throw new ApiError('Please enter a valid email address, for example name@example.com.', 422);
    }
    $emergency = sb_str(isset($p['emergencyContact']) ? $p['emergencyContact'] : '', 40);
    if ($emergency !== '' && !sb_valid_phone($emergency)) {
        throw new ApiError('Emergency contact must be a valid phone number with 7 to 15 digits.', 422);
    }
    $gender = sb_str(isset($p['gender']) ? $p['gender'] : '', 20);
    if ($gender === '') {
        $gender = 'Unspecified';
    }
    if (!in_array($gender, ['Unspecified', 'Female', 'Male'], true)) {
        throw new ApiError('Please choose a valid gender option.', 422);
    }
    $meal = sb_str(isset($p['meal']) ? $p['meal'] : '', 120);
    if ($meal !== '' && !sb_valid_plain_text($meal, 120)) {
        throw new ApiError('Meal preference has invalid characters.', 422);
    }
    $assist = sb_str(isset($p['assistance']) ? $p['assistance'] : '', 120);
    if ($assist === '') {
        $assist = 'None';
    }
    if (!sb_valid_plain_text($assist, 120)) {
        throw new ApiError('Assistance option has invalid characters.', 422);
    }

    // ---- trip / bus / class ---------------------------------------------
    $tripIdIn = isset($d['tripId']) ? (int)$d['tripId'] : 0;
    $trip = null;
    if ($tripIdIn > 0) {
        sb_expire_unpaid();
        $trip = sb_get_trip($tripIdIn);
        if (!$trip) {
            throw new ApiError('The selected trip is no longer available. Please choose another departure.', 409);
        }
        if (!in_array($trip['status'], ['SCHEDULED', 'BOARDING'], true)) {
            throw new ApiError('The selected trip is not open for booking.', 409);
        }
        // The customer picks the bus tier. Use the chosen active bus first, then
        // any active bus of the chosen class, then the bus set on the trip.
        $wantBus = sb_str(isset($d['busId']) ? $d['busId'] : '', 20);
        $wantClass = sb_str(isset($d['busClass']) ? $d['busClass'] : '', 30);
        $bus = null;
        if ($wantBus !== '') {
            $st = $pdo->prepare("SELECT b.id, b.class_code, b.departure_time, b.base_duration_hours, b.total_seats
                                 FROM buses b WHERE b.id = ? AND b.is_active = 1 AND b.operational_status = 'ACTIVE'");
            $st->execute([$wantBus]);
            $bus = $st->fetch() ?: null;
        }
        if (!$bus && $wantClass !== '') {
            $st = $pdo->prepare("SELECT b.id, b.class_code, b.departure_time, b.base_duration_hours, b.total_seats
                                 FROM buses b WHERE b.class_code = ? AND b.is_active = 1 AND b.operational_status = 'ACTIVE'
                                 ORDER BY b.sort_order, b.id LIMIT 1");
            $st->execute([$wantClass]);
            $bus = $st->fetch() ?: null;
        }
        if (!$bus && !empty($trip['bus_id']) && !empty($trip['bus_active']) && $trip['operational_status'] === 'ACTIVE') {
            $st = $pdo->prepare("SELECT b.id, b.class_code, b.departure_time, b.base_duration_hours, b.total_seats
                                 FROM buses b WHERE b.id = ? AND b.is_active = 1 AND b.operational_status = 'ACTIVE'");
            $st->execute([$trip['bus_id']]);
            $bus = $st->fetch() ?: null;
        }
        if (!$bus) {
            throw new ApiError('This trip has no bus available. Please choose another departure.', 409);
        }
        // The trip record is the source of truth for the departure time and duration.
        $bus['departure_time'] = $trip['departure_time'];
        $bus['base_duration_hours'] = $trip['duration_hours'];
    } else {
        $st = $pdo->prepare('SELECT b.id, b.class_code, b.departure_time, b.base_duration_hours, b.total_seats
                             FROM buses b WHERE b.id = ? AND b.is_active = 1');
        $st->execute([sb_str(isset($d['busId']) ? $d['busId'] : '', 20)]);
        $bus = $st->fetch();
        if (!$bus) {
            throw new ApiError('Selected bus is not available.', 422);
        }
    }
    $st = $pdo->prepare('SELECT price_etb FROM bus_classes WHERE code = ?');
    $st->execute([$bus['class_code']]);
    $unitPrice = (int)$st->fetchColumn();

    // ---- route -----------------------------------------------------------
    $cityStmt = $pdo->prepare('SELECT id, name, distance_from_addis_km FROM cities WHERE name = ? AND is_active = 1');
    $cityStmt->execute([sb_str(isset($d['from']) ? $d['from'] : '', 80)]);
    $from = $cityStmt->fetch();
    $cityStmt->execute([sb_str(isset($d['to']) ? $d['to'] : '', 80)]);
    $to = $cityStmt->fetch();
    if (!$from || !$to) {
        throw new ApiError('Please choose valid departure and destination cities.', 422);
    }
    if ((int)$from['id'] === (int)$to['id']) {
        throw new ApiError('Departure city and destination city must be different.', 422);
    }

    $tripType = (isset($d['tripType']) && $d['tripType'] === 'round-trip') ? 'round-trip' : 'one-way';
    $travelDate = isset($d['travelDate']) ? $d['travelDate'] : '';
    if (!sb_valid_date($travelDate)) {
        throw new ApiError('Please choose a valid travel date.', 422);
    }
    if ($trip) {
        if ($trip['from_city'] !== $from['name'] || $trip['to_city'] !== $to['name']) {
            throw new ApiError('The selected trip does not match this route. Please search again.', 422);
        }
        if ($trip['travel_date'] !== $travelDate) {
            throw new ApiError('The selected trip is for a different date. Please search again.', 422);
        }
    }
    if ($travelDate < sb_today_eat()) {
        throw new ApiError('Travel date cannot be in the past.', 422);
    }
    if ($travelDate === sb_today_eat()) {
        $dep = new DateTimeImmutable('today ' . $bus['departure_time'], new DateTimeZone('Africa/Addis_Ababa'));
        if ($dep <= new DateTimeImmutable('now', new DateTimeZone('Africa/Addis_Ababa'))) {
            throw new ApiError('This departure has already left today. Please choose another bus or date.', 422);
        }
    }
    $returnDate = null;
    if ($tripType === 'round-trip') {
        $retIn = isset($d['returnDate']) ? $d['returnDate'] : '';
        if (!sb_valid_date($retIn) || $retIn < $travelDate) {
            throw new ApiError('Return date must be on or after the travel date.', 422);
        }
        $returnDate = $retIn;
    }

    // ---- seats -----------------------------------------------------------
    $seatsIn = (isset($d['seats']) && is_array($d['seats'])) ? $d['seats'] : [];
    $seats = [];
    foreach ($seatsIn as $s) {
        $n = (int)$s;
        if ($n < 1 || $n > (int)$bus['total_seats']) {
            throw new ApiError('Invalid seat number.', 422);
        }
        $seats[$n] = $n;
    }
    $seats = array_values($seats);
    sort($seats);
    if (count($seats) === 0) {
        throw new ApiError('Please select at least one coach seat from the seating chart (Step 3).', 422);
    }
    $reserved = sb_reserved_seats();
    foreach ($seats as $n) {
        if (in_array($n, $reserved, true)) {
            throw new ApiError("Seat $n is already booked. Please choose a different seat.", 409);
        }
    }

    // Round trips reserve the chosen seats on both legs, so a seat taken on
    // either trip blocks the booking.
    $returnTrip = null;
    if ($trip) {
        $remaining = sb_trip_remaining($bus['total_seats'], $trip['booked_seats']);
        if (count($seats) > $remaining) {
            throw new ApiError('Only ' . $remaining . ' seat(s) are left on this trip. Please choose another departure.', 409);
        }
        $taken = sb_taken_seats($bus['id'], $travelDate, $trip['id']);
        foreach ($seats as $n) {
            if (in_array($n, $taken, true)) {
                throw new ApiError("Seat $n is already booked on this trip. Please choose a different seat.", 409);
            }
        }
        if ($tripType === 'round-trip' && $returnDate) {
            $returnTrip = sb_find_return_trip($from['name'], $to['name'], $returnDate, $bus['class_code'], count($seats));
            if ($returnTrip) {
                $takenR = sb_taken_seats($returnTrip['bus_id'], $returnDate, $returnTrip['id']);
                foreach ($seats as $n) {
                    if (in_array($n, $takenR, true)) {
                        throw new ApiError("Seat $n is already booked on the return trip ($returnDate). Please choose a different seat.", 409);
                    }
                }
            }
        }
    } else {
        $legs = array_values(array_unique(array_filter([$travelDate, $returnDate])));
        foreach ($legs as $legDate) {
            $taken = sb_taken_seats($bus['id'], $legDate);
            foreach ($seats as $n) {
                if (in_array($n, $taken, true)) {
                    throw new ApiError("Seat $n is already booked on $legDate. Please choose a different seat.", 409);
                }
            }
        }
    }

    // ---- extras, promo, payment -----------------------------------------
    $extraPrices = $pdo->query('SELECT code, price_etb FROM travel_extras WHERE is_active = 1')->fetchAll(PDO::FETCH_KEY_PAIR);
    $addIn = (isset($d['addOns']) && is_array($d['addOns'])) ? $d['addOns'] : [];
    $selected = [];
    foreach ($extraPrices as $code => $price) {
        if (!empty($addIn[$code])) {
            $selected[$code] = (int)$price;
        }
    }

    $promo = null;
    $promoCode = strtoupper(sb_str(isset($d['promoCode']) ? $d['promoCode'] : '', 30));
    if ($promoCode !== '' && !preg_match('/^[A-Z0-9-]{2,30}$/', $promoCode)) {
        throw new ApiError('Promo code may only contain letters and numbers.', 422);
    }

    $st = $pdo->prepare('SELECT code, default_account FROM payment_methods WHERE code = ? AND is_active = 1');
    $st->execute([sb_str(isset($d['paymentMethod']) ? $d['paymentMethod'] : '', 30)]);
    $pm = $st->fetch();
    if (!$pm) {
        throw new ApiError('Please select an authorized payment method.', 422);
    }
    $account = sb_str(isset($d['paymentAccount']) ? $d['paymentAccount'] : '', 60);
    if ($account === '') {
        $account = $pm['default_account'];
    }
    if (!preg_match('/^[A-Za-z0-9 .\-]{2,60}$/', $account)) {
        throw new ApiError('Payment account may only contain letters, numbers, spaces, dots and dashes.', 422);
    }

    // ---- unique public ticket code --------------------------------------
    $code = strtoupper(sb_str(isset($d['ticketId']) ? $d['ticketId'] : '', 40));
    if (!preg_match('/^ETH-BUS-[A-Z0-9]{3,16}-[0-9]{3}$/', $code)) {
        $code = '';
    }
    if ($code !== '') {
        $st = $pdo->prepare('SELECT COUNT(*) FROM tickets WHERE ticket_code = ?');
        $st->execute([$code]);
        if ((int)$st->fetchColumn() > 0) {
            $code = '';
        }
    }
    if ($code === '') {
        $code = 'ETH-BUS-' . strtoupper(base_convert(sprintf('%.0f', microtime(true) * 1000), 10, 36)) . '-' . random_int(100, 999);
    }

    $distance = sb_route_distance($from['name'], $from['distance_from_addis_km'], $to['name'], $to['distance_from_addis_km']);
    $depTime = sb_add_hours($bus['departure_time'], 0);
    $arrTime = sb_add_hours($bus['departure_time'], (float)$bus['base_duration_hours']);
    $now = gmdate('Y-m-d H:i:s');

    // ---- save everything in one transaction ------------------------------
    $ticketId = 0;
    $pdo->beginTransaction();
    try {
        if ($promoCode !== '') {
            $st = $pdo->prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1 FOR UPDATE');
            $st->execute([$promoCode]);
            $promo = $st->fetch();
            if ($promo && $promo['expires_at'] !== null && $promo['expires_at'] < sb_today_eat()) {
                $promo = false;
            }
            if ($promo && $promo['max_uses'] !== null && (int)$promo['times_used'] >= (int)$promo['max_uses']) {
                $promo = false;
            }
            if (!$promo) {
                throw new ApiError("Promo code $promoCode is not valid any more. Please re-apply your promo code.", 422);
            }
        }

        $bd = sb_price($unitPrice, count($seats), $tripType === 'round-trip', $selected, $promo);

        $cols = [
            'ticket_code' => $code, 'owner_token' => $owner, 'bus_id' => $bus['id'],
            'bus_class_code' => $bus['class_code'], 'from_city_id' => (int)$from['id'], 'to_city_id' => (int)$to['id'],
            'trip_type' => $tripType, 'travel_date' => $travelDate, 'return_date' => $returnDate,
            'departure_time' => $depTime, 'arrival_time' => $arrTime,
            'duration_hours' => (float)$bus['base_duration_hours'], 'distance_km' => $distance,
            'passenger_name' => $name, 'passenger_phone' => $phone, 'passenger_email' => $email,
            'emergency_contact' => $emergency, 'gender' => $gender, 'meal_preference' => $meal, 'assistance' => $assist,
            'seat_count' => count($seats), 'unit_price' => $unitPrice, 'base_fare' => $bd['baseFare'],
            'extras_total' => $bd['extrasTotal'], 'subtotal' => $bd['subtotal'],
            'discount_amount' => $bd['discountAmount'], 'total_price' => $bd['netTotal'],
            'promo_code' => $promo ? $promo['code'] : null,
            'payment_method_code' => $pm['code'], 'payment_account' => $account,
            'status' => 'PENDING_PAYMENT', 'issued_at' => $now,
            'trip_id' => $trip ? (int)$trip['id'] : null,
            'return_trip_id' => $returnTrip ? (int)$returnTrip['id'] : null,
            'expires_at' => gmdate('Y-m-d H:i:s', time() + sb_hold_minutes() * 60),
        ];
        $sql = 'INSERT INTO tickets (' . implode(', ', array_keys($cols)) . ') VALUES ('
             . implode(', ', array_fill(0, count($cols), '?')) . ')';
        $pdo->prepare($sql)->execute(array_values($cols));
        $ticketId = (int)$pdo->lastInsertId();

        $insSeat = $pdo->prepare('INSERT INTO ticket_seats (ticket_id, trip_id, bus_id, travel_date, seat_number, is_active) VALUES (?, ?, ?, ?, ?, 1)');
        $legs = [];
        if ($trip) {
            $legs[] = ['tripId' => (int)$trip['id'], 'date' => $travelDate, 'bus' => $bus['id']];
            if ($returnDate && ($returnTrip || $returnDate !== $travelDate)) {
                $legs[] = [
                    'tripId' => $returnTrip ? (int)$returnTrip['id'] : null,
                    'date'   => $returnDate,
                    'bus'    => $returnTrip ? $returnTrip['bus_id'] : $bus['id'],
                ];
            }
        } else {
            foreach (array_values(array_unique(array_filter([$travelDate, $returnDate]))) as $legDate) {
                $legs[] = ['tripId' => null, 'date' => $legDate, 'bus' => $bus['id']];
            }
        }
        foreach ($legs as $leg) {
            foreach ($seats as $n) {
                try {
                    $insSeat->execute([$ticketId, $leg['tripId'], $leg['bus'], $leg['date'], $n]);
                } catch (PDOException $e) {
                    if (sb_is_duplicate($e)) {
                        throw new ApiError("Seat $n was just booked by another passenger on {$leg['date']}. Please choose a different seat.", 409);
                    }
                    throw $e;
                }
            }
        }

        $insAddon = $pdo->prepare('INSERT INTO ticket_addons (ticket_id, extra_code, unit_price) VALUES (?, ?, ?)');
        foreach ($selected as $extraCode => $price) {
            $insAddon->execute([$ticketId, $extraCode, $price]);
        }

        $reference = sb_str(isset($d['paymentReference']) ? $d['paymentReference'] : '', 60);
        if ($reference !== '' && !preg_match('/^[A-Za-z0-9 .\-]{2,60}$/', $reference)) {
            throw new ApiError('Payment reference may only contain letters, numbers, spaces, dots and dashes.', 422);
        }
        $pdo->prepare('INSERT INTO payments (ticket_id, method_code, account, amount_etb, status, paid_at, reference) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$ticketId, $pm['code'], $account, $bd['netTotal'], 'PENDING', null, $reference !== '' ? $reference : null]);

        if ($promo) {
            $updPromo = $pdo->prepare('UPDATE promo_codes SET times_used = times_used + 1 WHERE code = ? AND (max_uses IS NULL OR times_used < max_uses)');
            $updPromo->execute([$promo['code']]);
            if ($updPromo->rowCount() === 0) {
                throw new ApiError("Promo code {$promo['code']} has reached its maximum usage limit.", 422);
            }
        }
        sb_log_event($ticketId, 'CREATED', 'Seats ' . implode(',', $seats) . ' pending payment via ' . $pm['code']
            . ($trip ? ' (trip #' . (int)$trip['id'] . ')' : ''));
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($ticketId) {
            sb_purge_ticket($ticketId);
        }
        throw $e;
    }

    return sb_get_ticket($code, $owner);
}

/* ---------------------------------------------------------------------------
 * Changing tickets
 * ------------------------------------------------------------------------- */

function sb_reschedule($code, $newDate, $owner)
{
    if (!sb_valid_date($newDate)) {
        throw new ApiError('Please choose a valid travel date.', 422);
    }
    if ($newDate < sb_today_eat()) {
        throw new ApiError('Travel date cannot be in the past.', 422);
    }
    sb_expire_unpaid();
    $row = sb_owned_row($code, $owner);
    if ($row['status'] === 'CANCELLED') {
        throw new ApiError('A cancelled ticket cannot be rescheduled.', 409);
    }
    if ($row['status'] === 'EXPIRED') {
        throw new ApiError('An expired booking cannot be rescheduled. Please create a new booking.', 409);
    }
    if ($row['status'] === 'BOARDED') {
        throw new ApiError('A boarded ticket cannot be rescheduled.', 409);
    }

    $pdo = db();
    $newTripId = $row['trip_id'];
    $newReturnTripId = $row['return_trip_id'];
    $newBusId = $row['bus_id'];
    $newDepTime = null;
    $newArrTime = null;
    $newDuration = null;

    if ($row['trip_id']) {
        sb_ensure_trips($newDate, $newDate);
        $st = $pdo->prepare("SELECT t.id, t.bus_id, t.departure_time, t.arrival_time, r.duration_hours, b.class_code, b.total_seats,
                                    (SELECT COUNT(*) FROM ticket_seats ts WHERE ts.trip_id = t.id AND ts.travel_date = t.travel_date AND ts.is_active = 1) AS booked_seats
                             FROM trips t
                             JOIN routes r ON r.id = t.route_id
                             JOIN buses b ON b.id = t.bus_id
                             WHERE r.from_city_id = ? AND r.to_city_id = ? AND t.travel_date = ?
                               AND t.status IN ('SCHEDULED','BOARDING') AND b.is_active = 1 AND b.operational_status = 'ACTIVE'
                             ORDER BY (b.class_code = ?) DESC, t.departure_time, t.id");
        $st->execute([(int)$row['from_city_id'], (int)$row['to_city_id'], $newDate, $row['bus_class_code']]);
        $found = null;
        foreach ($st->fetchAll() as $tr) {
            if (sb_trip_remaining($tr['total_seats'], $tr['booked_seats']) >= (int)$row['seat_count']) {
                $found = $tr;
                break;
            }
        }
        if (!$found) {
            throw new ApiError('No seats are available on that date. Please choose another date.', 409);
        }
        if ($newDate === sb_today_eat()) {
            $dep = new DateTimeImmutable('today ' . $found['departure_time'], new DateTimeZone('Africa/Addis_Ababa'));
            if ($dep <= new DateTimeImmutable('now', new DateTimeZone('Africa/Addis_Ababa'))) {
                throw new ApiError('This departure has already left today. Please choose another date.', 422);
            }
        }
        $newTripId = (int)$found['id'];
        $newBusId = $found['bus_id'];
        $newDepTime = sb_add_hours($found['departure_time'], 0);
        $newArrTime = sb_add_hours($found['arrival_time'], 0);
        $newDuration = (float)$found['duration_hours'];
    } elseif ($newDate === sb_today_eat()) {
        $st = $pdo->prepare('SELECT departure_time FROM buses WHERE id = ?');
        $st->execute([$row['bus_id']]);
        $depTime = $st->fetchColumn();
        if ($depTime) {
            $dep = new DateTimeImmutable('today ' . $depTime, new DateTimeZone('Africa/Addis_Ababa'));
            if ($dep <= new DateTimeImmutable('now', new DateTimeZone('Africa/Addis_Ababa'))) {
                throw new ApiError('This departure has already left today. Please choose another date.', 422);
            }
        }
    }

    $newReturn = $row['return_date'];
    if ($row['trip_type'] === 'round-trip' && $row['return_date']) {
        if ($newDate > $row['return_date']) {
            $dOld = new DateTimeImmutable($row['travel_date']);
            $dRet = new DateTimeImmutable($row['return_date']);
            $diff = $dOld->diff($dRet);
            $newReturn = (new DateTimeImmutable($newDate))->add($diff)->format('Y-m-d');
        }
        if ($row['return_trip_id']) {
            sb_ensure_trips($newReturn, $newReturn);
            $rt = sb_find_return_trip($row['to_city'], $row['from_city'], $newReturn, $row['bus_class_code'], (int)$row['seat_count']);
            $newReturnTripId = $rt ? (int)$rt['id'] : $row['return_trip_id'];
        }
    }

    $pdo->beginTransaction();
    try {
        try {
            $pdo->prepare('UPDATE ticket_seats SET trip_id = ?, bus_id = ?, travel_date = ? WHERE ticket_id = ? AND travel_date = ?')
                ->execute([$newTripId, $newBusId, $newDate, (int)$row['id'], $row['travel_date']]);
            if ($row['trip_type'] === 'round-trip' && $row['return_date'] && $newReturn !== $row['return_date']) {
                $pdo->prepare('UPDATE ticket_seats SET trip_id = ?, travel_date = ? WHERE ticket_id = ? AND travel_date = ?')
                    ->execute([$newReturnTripId, $newReturn, (int)$row['id'], $row['return_date']]);
            }
        } catch (PDOException $e) {
            if (sb_is_duplicate($e)) {
                throw new ApiError('One of your seats is already booked on that date. Please choose another date.', 409);
            }
            throw $e;
        }
        $sql = 'UPDATE tickets SET trip_id = ?, return_trip_id = ?, bus_id = ?, travel_date = ?, return_date = ?';
        $params = [$newTripId, $newReturnTripId, $newBusId, $newDate, $newReturn];
        if ($newDepTime !== null) {
            $sql .= ', departure_time = ?, arrival_time = ?, duration_hours = ?';
            $params[] = $newDepTime;
            $params[] = $newArrTime;
            $params[] = $newDuration;
        }
        $sql .= ' WHERE id = ?';
        $params[] = (int)$row['id'];
        $pdo->prepare($sql)->execute($params);
        sb_log_event($row['id'], 'RESCHEDULED', $row['travel_date'] . ' -> ' . $newDate);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $undo = $pdo->prepare('UPDATE ticket_seats SET trip_id = ?, bus_id = ?, travel_date = ? WHERE ticket_id = ? AND travel_date = ?');
        if ($newDate !== $row['travel_date']) {
            $undo->execute([$row['trip_id'], $row['bus_id'], $row['travel_date'], (int)$row['id'], $newDate]);
        }
        throw $e;
    }
    return sb_get_ticket($code, $owner);
}

function sb_cancel($code, $owner)
{
    sb_expire_unpaid();
    $row = sb_owned_row($code, $owner);
    if ($row['status'] === 'CANCELLED') {
        throw new ApiError('This ticket is already cancelled.', 409);
    }
    if ($row['status'] === 'EXPIRED') {
        throw new ApiError('This unpaid booking has already expired. Its seats were released.', 409);
    }
    if ($row['status'] === 'BOARDED') {
        throw new ApiError('A boarded ticket cannot be cancelled online. Please contact the station.', 409);
    }
    $pdo = db();
    $st = $pdo->prepare('SELECT status FROM payments WHERE ticket_id = ?');
    $st->execute([(int)$row['id']]);
    $payStatus = (string)$st->fetchColumn();
    $paid = $payStatus === 'PAID';
    $refund = $paid ? (int)round(((int)$row['total_price']) * sb_refund_percent() / 100) : 0;
    $now = gmdate('Y-m-d H:i:s');
    $pdo->beginTransaction();
    try {
        $pdo->prepare('UPDATE ticket_seats SET is_active = NULL WHERE ticket_id = ?')->execute([(int)$row['id']]);
        $pdo->prepare("UPDATE tickets SET status = 'CANCELLED', cancelled_at = ?, expires_at = NULL WHERE id = ?")
            ->execute([$now, (int)$row['id']]);
        if ($paid) {
            $pdo->prepare("UPDATE payments SET status = 'REFUNDED', refund_etb = ?, refunded_at = ? WHERE ticket_id = ?")
                ->execute([$refund, $now, (int)$row['id']]);
            sb_log_event($row['id'], 'CANCELLED', 'Refund ' . $refund . ' ETB (' . sb_refund_percent() . '%)');
        } else {
            $pdo->prepare("UPDATE payments SET status = 'VOID', refund_etb = 0, refunded_at = ? WHERE ticket_id = ? AND status = 'PENDING'")
                ->execute([$now, (int)$row['id']]);
            sb_log_event($row['id'], 'CANCELLED', 'Cancelled before payment; no refund needed');
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    return sb_get_ticket($code, $owner);
}

/**
 * Administrator: set any ticket status at any time.
 * Re-activates released seats, keeps the payment record in step and logs the change.
 * A seat conflict stops the change, so a sold seat is never double-booked.
 */
function sb_admin_set_ticket_status($code, $new, $actor = 'administrator')
{
    if (!in_array($new, ['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED'], true)) {
        throw new ApiError('Invalid status.', 422);
    }
    $pdo = db();
    $st = $pdo->prepare('SELECT id, status, total_price FROM tickets WHERE ticket_code = ?');
    $st->execute([$code]);
    $row = $st->fetch();
    if (!$row) {
        throw new ApiError('Ticket not found.', 404);
    }
    if ($row['status'] === $new) {
        return false;
    }
    $id = (int)$row['id'];
    $now = gmdate('Y-m-d H:i:s');
    $pdo->beginTransaction();
    try {
        if ($new === 'CANCELLED') {
            $pdo->prepare('UPDATE ticket_seats SET is_active = NULL WHERE ticket_id = ?')->execute([$id]);
            $pdo->prepare("UPDATE tickets SET status = 'CANCELLED', cancelled_at = ?, expires_at = NULL WHERE id = ?")
                ->execute([$now, $id]);
            $ps = $pdo->prepare('SELECT status FROM payments WHERE ticket_id = ?');
            $ps->execute([$id]);
            $payStatus = (string)$ps->fetchColumn();
            if ($payStatus === 'PAID') {
                $refund = (int)round(((int)$row['total_price']) * sb_refund_percent() / 100);
                $pdo->prepare("UPDATE payments SET status = 'REFUNDED', refund_etb = ?, refunded_at = ? WHERE ticket_id = ?")
                    ->execute([$refund, $now, $id]);
                sb_log_event($id, 'CANCELLED', 'Refund ' . $refund . ' ETB (' . sb_refund_percent() . '%) by ' . $actor);
            } else {
                $pdo->prepare("UPDATE payments SET status = 'VOID', refund_etb = 0, refunded_at = ? WHERE ticket_id = ? AND status = 'PENDING'")
                    ->execute([$now, $id]);
                sb_log_event($id, 'CANCELLED', 'Cancelled by ' . $actor);
            }
        } else {
            // Re-activate seats that a cancellation or expiry released.
            $pdo->prepare('UPDATE ticket_seats SET is_active = 1 WHERE ticket_id = ?')->execute([$id]);
            if ($new === 'PENDING_PAYMENT') {
                $pdo->prepare("UPDATE payments SET status = 'PENDING', paid_at = NULL, refund_etb = 0, refunded_at = NULL WHERE ticket_id = ?")
                    ->execute([$id]);
                $pdo->prepare('UPDATE tickets SET status = ?, cancelled_at = NULL, boarded_at = NULL, expires_at = ? WHERE id = ?')
                    ->execute([$new, gmdate('Y-m-d H:i:s', time() + sb_hold_minutes() * 60), $id]);
            } else {
                $pdo->prepare("UPDATE payments SET status = 'PAID', paid_at = COALESCE(paid_at, ?), refund_etb = 0, refunded_at = NULL WHERE ticket_id = ?")
                    ->execute([$now, $id]);
                $pdo->prepare('UPDATE tickets SET status = ?, cancelled_at = NULL, boarded_at = ?, expires_at = NULL WHERE id = ?')
                    ->execute([$new, $new === 'BOARDED' ? $now : null, $id]);
            }
            sb_log_event($id, $new, 'Status set by ' . $actor);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if (sb_is_duplicate($e)) {
            throw new ApiError('Cannot re-activate: one of this ticket\'s seats is already sold on that trip.', 409);
        }
        throw $e;
    }
    return true;
}

function sb_delete($code, $owner)
{
    $row = sb_owned_row($code, $owner);
    if (!in_array($row['status'], ['CANCELLED', 'EXPIRED'], true)) {
        throw new ApiError('Please cancel this ticket first before deleting it from your history.', 409);
    }
    sb_purge_ticket($row['id']);
}

function sb_clear_all($owner)
{
    $pdo = db();
    $st = $pdo->prepare("SELECT COUNT(*) FROM tickets WHERE owner_token = ? AND status IN ('PENDING_PAYMENT','CONFIRMED','BOARDED')");
    $st->execute([$owner]);
    if ((int)$st->fetchColumn() > 0) {
        throw new ApiError('Cancel active tickets first before clearing your history.', 409);
    }
    $st = $pdo->prepare('SELECT id FROM tickets WHERE owner_token = ?');
    $st->execute([$owner]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $id) {
        sb_purge_ticket($id);
    }
}

function sb_review($code, $rating, $comment, $tags, $owner)
{
    $rating = (int)$rating;
    if ($rating < 1 || $rating > 5) {
        throw new ApiError('Rating must be between 1 and 5.', 422);
    }
    $row = sb_owned_row($code, $owner);
    if (in_array($row['status'], ['CANCELLED', 'EXPIRED'], true)) {
        throw new ApiError('A cancelled or expired trip cannot be reviewed.', 409);
    }
    $comment = sb_str($comment, 1000);
    if ($comment !== '' && !sb_valid_plain_text($comment, 1000)) {
        throw new ApiError('Review text contains invalid characters.', 422);
    }
    $cleanTags = [];
    if (is_array($tags)) {
        foreach ($tags as $t) {
            $t = sb_str($t, 60);
            if ($t !== '' && sb_valid_plain_text($t, 60) && count($cleanTags) < 12) {
                $cleanTags[] = $t;
            }
        }
    }
    $now = gmdate('Y-m-d H:i:s');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT id FROM reviews WHERE ticket_id = ?');
        $st->execute([(int)$row['id']]);
        $existing = $st->fetchColumn();

        if ($existing) {
            $pdo->prepare('UPDATE reviews SET rating = ?, comment = ?, tags = ?, reviewed_at = ? WHERE id = ?')
                ->execute([$rating, $comment, json_encode($cleanTags, JSON_UNESCAPED_UNICODE), $now, (int)$existing]);
        } else {
            $pdo->prepare('INSERT INTO reviews (ticket_id, bus_id, rating, comment, tags, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([(int)$row['id'], $row['bus_id'], $rating, $comment, json_encode($cleanTags, JSON_UNESCAPED_UNICODE), $now]);

            // a brand-new review updates the driver's rating without altering trip counts
            $st = $pdo->prepare('SELECT d.id, d.rating, d.trips_completed
                                 FROM buses b JOIN drivers d ON d.id = b.driver_id
                                 WHERE b.id = ? FOR UPDATE');
            $st->execute([$row['bus_id']]);
            $drv = $st->fetch();
            if ($drv) {
                $weight = max(1, (int)$drv['trips_completed']);
                $newRating = round(((float)$drv['rating'] * $weight + $rating) / ($weight + 1), 2);
                $pdo->prepare('UPDATE drivers SET rating = ? WHERE id = ?')
                    ->execute([$newRating, (int)$drv['id']]);
            }
        }
        sb_log_event($row['id'], 'REVIEWED', $rating . '/5');
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    $st = $pdo->prepare('SELECT d.rating, d.trips_completed FROM buses b JOIN drivers d ON d.id = b.driver_id WHERE b.id = ?');
    $st->execute([$row['bus_id']]);
    $d = $st->fetch();

    $ticket = sb_get_ticket($code, $owner);
    return [
        'review' => isset($ticket['review']) ? $ticket['review'] : null,
        'bus'    => [
            'id'             => $row['bus_id'],
            'rating'         => $d ? (float)$d['rating'] : null,
            'tripsCompleted' => $d ? (int)$d['trips_completed'] : null,
        ],
    ];
}

/* ---------------------------------------------------------------------------
 * Conductor inspector (works on any ticket code)
 * ------------------------------------------------------------------------- */

/** Staff-only: toggle a ticket between CONFIRMED and BOARDED. Caller must check staff permission. */
function sb_toggle_boarding($code)
{
    sb_expire_unpaid();
    $st = db()->prepare('SELECT id, status FROM tickets WHERE ticket_code = ?');
    $st->execute([$code]);
    $row = $st->fetch();
    if (!$row) {
        throw new ApiError('Ticket not found.', 404);
    }
    if ($row['status'] === 'CANCELLED') {
        throw new ApiError('A cancelled ticket cannot be boarded.', 409);
    }
    if ($row['status'] === 'EXPIRED') {
        throw new ApiError('An expired booking cannot be boarded.', 409);
    }
    if ($row['status'] === 'PENDING_PAYMENT') {
        throw new ApiError('This ticket is awaiting payment confirmation and cannot be boarded yet.', 409);
    }
    $new = $row['status'] === 'BOARDED' ? 'CONFIRMED' : 'BOARDED';
    $boardedAt = $new === 'BOARDED' ? gmdate('Y-m-d H:i:s') : null;
    db()->prepare('UPDATE tickets SET status = ?, boarded_at = ? WHERE id = ?')->execute([$new, $boardedAt, (int)$row['id']]);
    sb_log_event($row['id'], $new === 'BOARDED' ? 'BOARDED' : 'UNBOARDED', 'By ' . (function_exists('sb_admin_user') && sb_admin_user() ? sb_admin_user()['username'] : 'staff'));
    return $new;
}

/** Staff: confirm a pending payment (payment staff or administrator). */
function sb_confirm_payment($ticketId)
{
    sb_expire_unpaid();
    $pdo = db();
    $st = $pdo->prepare('SELECT id, ticket_code, status FROM tickets WHERE id = ?');
    $st->execute([(int)$ticketId]);
    $row = $st->fetch();
    if (!$row) {
        throw new ApiError('Ticket not found.', 404);
    }
    if ($row['status'] === 'EXPIRED') {
        throw new ApiError('This booking has expired. The seats were released.', 409);
    }
    if ($row['status'] === 'CANCELLED') {
        throw new ApiError('This booking is cancelled.', 409);
    }
    if ($row['status'] !== 'PENDING_PAYMENT') {
        return false;
    }
    $now = gmdate('Y-m-d H:i:s');
    $pdo->beginTransaction();
    try {
        $pdo->prepare("UPDATE payments SET status = 'PAID', paid_at = ? WHERE ticket_id = ? AND status = 'PENDING'")
            ->execute([$now, (int)$row['id']]);
        $pdo->prepare("UPDATE tickets SET status = 'CONFIRMED', boarded_at = NULL, expires_at = NULL WHERE id = ?")
            ->execute([(int)$row['id']]);
        sb_log_event($row['id'], 'PAID', 'Payment confirmed');
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    return true;
}

/** Staff: reject a pending payment and cancel the unpaid booking. */
function sb_void_payment($ticketId, $reason = 'Payment reference rejected')
{
    $pdo = db();
    $st = $pdo->prepare('SELECT id, status FROM tickets WHERE id = ?');
    $st->execute([(int)$ticketId]);
    $row = $st->fetch();
    if (!$row) {
        throw new ApiError('Ticket not found.', 404);
    }
    if ($row['status'] !== 'PENDING_PAYMENT') {
        throw new ApiError('Only unpaid bookings can be rejected.', 409);
    }
    $now = gmdate('Y-m-d H:i:s');
    $pdo->beginTransaction();
    try {
        $pdo->prepare('UPDATE ticket_seats SET is_active = NULL WHERE ticket_id = ?')->execute([(int)$row['id']]);
        $pdo->prepare("UPDATE tickets SET status = 'CANCELLED', cancelled_at = ?, expires_at = NULL WHERE id = ?")
            ->execute([$now, (int)$row['id']]);
        $pdo->prepare("UPDATE payments SET status = 'VOID', refund_etb = 0, refunded_at = ? WHERE ticket_id = ?")
            ->execute([$now, (int)$row['id']]);
        sb_log_event($row['id'], 'CANCELLED', $reason);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    return true;
}
