<?php
/**
 * Definition of every table that the generic admin CRUD pages can manage.
 * Table / column names come ONLY from this file (never from user input).
 */
function sb_admin_entities()
{
    static $E = null;
    if ($E !== null) {
        return $E;
    }
    $f = function ($name, $label, $type, $x = []) {
        return array_merge(['name' => $name, 'label' => $label, 'type' => $type], $x);
    };
    $driverOpts = "SELECT id AS v, CONCAT(full_name, ' (', phone, ')') AS l FROM drivers ORDER BY full_name";
    $classOpts  = 'SELECT code AS v, code AS l FROM bus_classes ORDER BY sort_order';

    $E = [

        'buses' => [
            'title' => 'Buses', 'singular' => 'Bus', 'table' => 'buses', 'pk' => 'id', 'pk_auto' => false,
            'list_sql' => "SELECT b.id AS __pk, b.id, b.bus_number, b.model, b.plate_number, d.full_name AS driver,
                                  b.class_code, TIME_FORMAT(b.departure_time, '%H:%i') AS departure, b.total_seats, b.operational_status, b.is_active
                           FROM buses b JOIN drivers d ON d.id = b.driver_id",
            'search' => ['b.id', 'b.bus_number', 'b.model', 'b.plate_number', 'd.full_name'],
            'order' => 'b.sort_order, b.id',
            'list_cols' => ['id' => 'ID', 'bus_number' => 'Bus', 'model' => 'Model', 'plate_number' => 'Plate', 'driver' => 'Driver',
                            'class_code' => 'Class', 'departure' => 'Departs', 'total_seats' => 'Seats', 'operational_status' => 'Status', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('id', 'Bus ID', 'text', ['required' => true, 'max' => 20, 'pk' => true, 'help' => 'Short unique code, e.g. BUS-105']),
                $f('bus_number', 'Bus name', 'text', ['required' => true, 'max' => 120, 'rule' => 'plain', 'help' => 'Shown to passengers, e.g. BUS-105 (Blue Nile Star)']),
                $f('model', 'Model', 'text', ['required' => true, 'max' => 120, 'rule' => 'plain']),
                $f('plate_number', 'Plate number', 'text', ['required' => true, 'max' => 30, 'rule' => 'plain']),
                $f('driver_id', 'Driver', 'select', ['required' => true, 'options_sql' => $driverOpts]),
                $f('class_code', 'Bus class', 'select', ['required' => true, 'options_sql' => $classOpts]),
                $f('departure_time', 'Departure time', 'time', ['required' => true]),
                $f('base_duration_hours', 'Trip duration (hours)', 'decimal', ['required' => true, 'min' => 0.5, 'max' => 48]),
                $f('total_seats', 'Total seats', 'number', ['required' => true, 'min' => 1, 'max' => 24, 'default' => 24, 'help' => 'The seat map shows 24 seats']),
                $f('has_wifi', 'Wi-Fi', 'bool'),
                $f('has_ac', 'Air conditioning', 'bool'),
                $f('has_power_outlets', 'Power outlets', 'bool'),
                $f('has_refreshments', 'Refreshments', 'bool'),
                $f('has_restroom', 'Restroom', 'bool'),
                $f('operational_status', 'Operational status', 'select', ['required' => true, 'options' => ['ACTIVE' => 'Active (available for trips)', 'MAINTENANCE' => 'Under maintenance'], 'default' => 'ACTIVE']),
                $f('is_active', 'Active (visible to passengers)', 'bool', ['default' => 1]),
                $f('sort_order', 'Sort order', 'number', ['min' => 0, 'max' => 9999, 'default' => 10]),
            ],
        ],

        'drivers' => [
            'title' => 'Drivers', 'singular' => 'Driver', 'table' => 'drivers', 'pk' => 'id', 'pk_auto' => true,
            'list_sql' => 'SELECT d.id AS __pk, d.id, d.full_name, d.phone, d.rating, d.trips_completed,
                                  (SELECT COUNT(*) FROM buses b WHERE b.driver_id = d.id) AS buses
                           FROM drivers d',
            'search' => ['d.full_name', 'd.phone'],
            'order' => 'd.full_name',
            'list_cols' => ['id' => 'ID', 'full_name' => 'Name', 'phone' => 'Phone', 'rating' => 'Rating', 'trips_completed' => 'Trips', 'buses' => 'Buses'],
            'list_fmt' => [],
            'fields' => [
                $f('full_name', 'Full name', 'text', ['required' => true, 'max' => 120, 'rule' => 'name']),
                $f('phone', 'Phone', 'text', ['required' => true, 'max' => 30, 'rule' => 'phone', 'help' => 'Must be unique. 7 to 15 digits']),
                $f('avatar_url', 'Photo URL', 'url', ['max' => 500, 'nullable' => false]),
                $f('rating', 'Rating (0 – 5)', 'decimal', ['required' => true, 'min' => 0, 'max' => 5, 'default' => 5]),
                $f('trips_completed', 'Trips completed', 'number', ['required' => true, 'min' => 0, 'max' => 10000000, 'default' => 0]),
            ],
        ],

        'cities' => [
            'title' => 'Cities', 'singular' => 'City', 'table' => 'cities', 'pk' => 'id', 'pk_auto' => true,
            'list_sql' => 'SELECT c.id AS __pk, c.id, c.name, c.distance_from_addis_km, c.weather_temp, c.weather_condition, c.sort_order, c.is_active FROM cities c',
            'search' => ['c.name', 'c.weather_condition'],
            'order' => 'c.sort_order, c.name',
            'list_cols' => ['id' => 'ID', 'name' => 'City', 'distance_from_addis_km' => 'Km from Addis', 'weather_temp' => 'Temp', 'weather_condition' => 'Weather', 'sort_order' => 'Order', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('name', 'City name', 'text', ['required' => true, 'max' => 80, 'rule' => 'name', 'help' => 'Must be unique']),
                $f('distance_from_addis_km', 'Distance from Addis Ababa (km)', 'number', ['required' => true, 'min' => 0, 'max' => 5000]),
                $f('weather_temp', 'Temperature', 'text', ['max' => 12, 'help' => 'e.g. 24°C']),
                $f('weather_condition', 'Weather description', 'text', ['max' => 60]),
                $f('weather_icon', 'Weather icon', 'select', ['options' => ['sun' => 'sun', 'cloud-sun' => 'cloud-sun', 'sun-medium' => 'sun-medium', 'cloud-rain' => 'cloud-rain', 'wind' => 'wind', 'cloud' => 'cloud'], 'default' => 'sun']),
                $f('sort_order', 'Sort order', 'number', ['min' => 0, 'max' => 9999, 'default' => 100]),
                $f('is_active', 'Active (shown in dropdowns)', 'bool', ['default' => 1]),
            ],
        ],

        'bus_classes' => [
            'title' => 'Bus classes', 'singular' => 'Bus class', 'table' => 'bus_classes', 'pk' => 'code', 'pk_auto' => false,
            'list_sql' => 'SELECT c.code AS __pk, c.code, c.type_name, c.price_etb, c.speed_factor, c.sort_order FROM bus_classes c',
            'search' => ['c.code', 'c.type_name'],
            'order' => 'c.sort_order, c.code',
            'list_cols' => ['code' => 'Code', 'type_name' => 'Name', 'price_etb' => 'Price (ETB)', 'speed_factor' => 'Speed factor', 'sort_order' => 'Order'],
            'list_fmt' => ['price_etb' => 'money'],
            'fields' => [
                $f('code', 'Class code', 'text', ['required' => true, 'max' => 30, 'pk' => true, 'help' => 'e.g. Economy, Luxury']),
                $f('type_name', 'Display name', 'text', ['required' => true, 'max' => 80, 'rule' => 'plain']),
                $f('price_etb', 'Price per seat (ETB)', 'number', ['required' => true, 'min' => 0, 'max' => 1000000]),
                $f('tagline', 'Tagline', 'text', ['required' => true, 'max' => 160, 'rule' => 'plain']),
                $f('description', 'Description', 'textarea', ['required' => true, 'max' => 2000, 'rule' => 'plain']),
                $f('badge_color', 'Badge CSS classes', 'text', ['max' => 255, 'help' => 'Tailwind classes used for the coloured badge']),
                $f('speed_factor', 'Speed factor', 'decimal', ['required' => true, 'min' => 0.1, 'max' => 3, 'default' => 1]),
                $f('sort_order', 'Sort order', 'number', ['min' => 0, 'max' => 9999, 'default' => 10]),
                $f('amenities', 'Amenities (one per line)', 'textarea', [
                    'virtual' => true,
                    'load' => function ($pk) {
                        $st = db()->prepare('SELECT amenity FROM bus_class_amenities WHERE class_code = ? ORDER BY sort_order, id');
                        $st->execute([$pk]);
                        return implode("\n", $st->fetchAll(PDO::FETCH_COLUMN));
                    },
                    'save' => function ($pk, $value) {
                        $pdo = db();
                        $pdo->prepare('DELETE FROM bus_class_amenities WHERE class_code = ?')->execute([$pk]);
                        $ins = $pdo->prepare('INSERT IGNORE INTO bus_class_amenities (class_code, amenity, sort_order) VALUES (?, ?, ?)');
                        $i = 0;
                        foreach (preg_split('/\r\n|\r|\n/', (string)$value) as $line) {
                            $line = trim($line);
                            if ($line !== '') {
                                $ins->execute([$pk, mb_substr($line, 0, 120), ++$i]);
                            }
                        }
                    },
                ]),
            ],
        ],

        'promo_codes' => [
            'title' => 'Promo codes', 'singular' => 'Promo code', 'table' => 'promo_codes', 'pk' => 'code', 'pk_auto' => false,
            'list_sql' => 'SELECT p.code AS __pk, p.code, p.label, p.discount_percent, p.flat_discount_etb, p.expires_at, p.times_used, p.max_uses, p.is_active FROM promo_codes p',
            'search' => ['p.code', 'p.label'],
            'order' => 'p.code',
            'list_cols' => ['code' => 'Code', 'label' => 'Label', 'discount_percent' => '% off', 'flat_discount_etb' => 'Flat off (ETB)', 'expires_at' => 'Expires', 'times_used' => 'Used', 'max_uses' => 'Max uses', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('code', 'Promo code', 'text', ['required' => true, 'max' => 30, 'pk' => true, 'upper' => true, 'rule' => 'code', 'help' => 'Letters and numbers, e.g. SUMMER20']),
                $f('label', 'Label shown to passengers', 'text', ['required' => true, 'max' => 120, 'rule' => 'plain']),
                $f('discount_percent', 'Percent discount', 'number', ['required' => true, 'min' => 0, 'max' => 100, 'default' => 0]),
                $f('flat_discount_etb', 'Flat discount (ETB)', 'number', ['required' => true, 'min' => 0, 'max' => 1000000, 'default' => 0]),
                $f('expires_at', 'Expiry date (optional)', 'date', ['nullable' => true]),
                $f('max_uses', 'Maximum uses (optional)', 'number', ['nullable' => true, 'min' => 1, 'max' => 100000000]),
                $f('times_used', 'Times used', 'number', ['required' => true, 'min' => 0, 'max' => 100000000, 'default' => 0]),
                $f('is_active', 'Active', 'bool', ['default' => 1]),
            ],
        ],

        'travel_extras' => [
            'title' => 'Travel extras', 'singular' => 'Travel extra', 'table' => 'travel_extras', 'pk' => 'code', 'pk_auto' => false,
            'list_sql' => 'SELECT x.code AS __pk, x.code, x.name, x.price_etb, x.sort_order, x.is_active FROM travel_extras x',
            'search' => ['x.code', 'x.name'],
            'order' => 'x.sort_order, x.code',
            'list_cols' => ['code' => 'Code', 'name' => 'Name', 'price_etb' => 'Price (ETB)', 'sort_order' => 'Order', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('code', 'Code', 'text', ['required' => true, 'max' => 30, 'pk' => true, 'rule' => 'code', 'help' => 'The four built-in codes (luggage, insurance, priority, snack) are used by the booking page']),
                $f('name', 'Name', 'text', ['required' => true, 'max' => 120, 'rule' => 'plain']),
                $f('price_etb', 'Price per seat (ETB)', 'number', ['required' => true, 'min' => 0, 'max' => 1000000]),
                $f('icon', 'Icon name', 'text', ['max' => 40, 'rule' => 'icon', 'help' => 'Any Lucide icon, e.g. coffee']),
                $f('description', 'Description', 'text', ['max' => 255, 'rule' => 'plain']),
                $f('sort_order', 'Sort order', 'number', ['min' => 0, 'max' => 9999, 'default' => 10]),
                $f('is_active', 'Active', 'bool', ['default' => 1]),
            ],
        ],

        'payment_methods' => [
            'title' => 'Payment methods', 'singular' => 'Payment method', 'table' => 'payment_methods', 'pk' => 'code', 'pk_auto' => false,
            'list_sql' => 'SELECT m.code AS __pk, m.code, m.name, m.full_name, m.default_account, m.sort_order, m.is_active FROM payment_methods m',
            'search' => ['m.code', 'm.name', 'm.full_name'],
            'order' => 'm.sort_order, m.code',
            'list_cols' => ['code' => 'Code', 'name' => 'Name', 'full_name' => 'Provider', 'default_account' => 'Account', 'sort_order' => 'Order', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('code', 'Code', 'text', ['required' => true, 'max' => 30, 'pk' => true]),
                $f('name', 'Name', 'text', ['required' => true, 'max' => 80, 'rule' => 'plain']),
                $f('full_name', 'Provider full name', 'text', ['required' => true, 'max' => 160, 'rule' => 'plain']),
                $f('description', 'Description', 'text', ['max' => 255, 'rule' => 'plain']),
                $f('icon', 'Icon name', 'text', ['max' => 40, 'rule' => 'icon']),
                $f('accent', 'Accent gradient classes', 'text', ['max' => 120]),
                $f('badge_color', 'Badge CSS classes', 'text', ['max' => 255]),
                $f('account_label', 'Account label', 'text', ['max' => 120, 'rule' => 'plain']),
                $f('default_account', 'Merchant account / code', 'text', ['max' => 60, 'rule' => 'plain']),
                $f('sort_order', 'Sort order', 'number', ['min' => 0, 'max' => 9999, 'default' => 10]),
                $f('is_active', 'Active', 'bool', ['default' => 1]),
            ],
        ],

        'routes' => [
            'title' => 'Routes', 'singular' => 'Route', 'table' => 'routes', 'pk' => 'id', 'pk_auto' => true,
            'list_sql' => "SELECT r.id AS __pk, r.id, CONCAT(fc.name, ' → ', tc.name) AS route, r.distance_km, r.duration_hours, r.is_active
                           FROM routes r JOIN cities fc ON fc.id = r.from_city_id JOIN cities tc ON tc.id = r.to_city_id",
            'search' => ['fc.name', 'tc.name'],
            'order' => 'fc.name, tc.name',
            'list_cols' => ['id' => 'ID', 'route' => 'Route', 'distance_km' => 'Distance (km)', 'duration_hours' => 'Duration (h)', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('from_city_id', 'From city', 'select', ['required' => true, 'options_sql' => 'SELECT id AS v, name AS l FROM cities WHERE is_active = 1 ORDER BY sort_order, name']),
                $f('to_city_id', 'To city', 'select', ['required' => true, 'options_sql' => 'SELECT id AS v, name AS l FROM cities WHERE is_active = 1 ORDER BY sort_order, name']),
                $f('distance_km', 'Distance (km)', 'number', ['required' => true, 'min' => 0, 'max' => 5000]),
                $f('duration_hours', 'Duration (hours)', 'decimal', ['required' => true, 'min' => 0.5, 'max' => 48, 'default' => 6]),
                $f('is_active', 'Active', 'bool', ['default' => 1]),
            ],
        ],

        'trip_schedules' => [
            'title' => 'Trip schedules', 'singular' => 'Schedule', 'table' => 'trip_schedules', 'pk' => 'id', 'pk_auto' => true,
            'list_sql' => "SELECT s.id AS __pk, s.id, CONCAT(fc.name, ' → ', tc.name) AS route, COALESCE(b.bus_number, '— Unassigned —') AS bus,
                                  s.direction, TIME_FORMAT(s.departure_time, '%H:%i') AS departure, s.bay, s.is_active
                           FROM trip_schedules s
                           JOIN routes r ON r.id = s.route_id
                           JOIN cities fc ON fc.id = r.from_city_id
                           JOIN cities tc ON tc.id = r.to_city_id
                           LEFT JOIN buses b ON b.id = s.bus_id",
            'search' => ['fc.name', 'tc.name', 'b.bus_number', 's.direction'],
            'order' => 'fc.name, tc.name, s.departure_time',
            'list_cols' => ['id' => 'ID', 'route' => 'Route', 'direction' => 'Direction', 'bus' => 'Bus', 'departure' => 'Departs', 'bay' => 'Bay', 'is_active' => 'Active'],
            'list_fmt' => ['is_active' => 'bool'],
            'fields' => [
                $f('route_id', 'Route', 'select', ['required' => true, 'options_sql' => "SELECT r.id AS v, CONCAT(fc.name, ' → ', tc.name) AS l FROM routes r JOIN cities fc ON fc.id = r.from_city_id JOIN cities tc ON tc.id = r.to_city_id ORDER BY fc.name, tc.name"]),
                $f('direction', 'Direction', 'select', ['required' => true, 'options' => ['outbound' => 'Outbound', 'return' => 'Return'], 'default' => 'outbound']),
                $f('bus_id', 'Assigned bus', 'select', ['nullable' => true, 'options_sql' => 'SELECT id AS v, bus_number AS l FROM buses WHERE is_active = 1 ORDER BY sort_order, id', 'help' => 'Leave empty to create a trip that still needs a bus.']),
                $f('departure_time', 'Departure time', 'time', ['required' => true]),
                $f('bay', 'Gate bay', 'text', ['max' => 20, 'rule' => 'plain', 'help' => 'e.g. Bay 3']),
                $f('is_active', 'Active (creates daily trips)', 'bool', ['default' => 1]),
            ],
        ],
    ];
    return $E;
}
