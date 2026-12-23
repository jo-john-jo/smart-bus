<?php
/**
 * Admin: Bus availability dashboard.
 * Shows how many buses are on trips, available for assignment or in maintenance,
 * the trips for today and tomorrow, free seats per route and trips without a bus.
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('fleet');
$pdo = db();
$today = sb_today_eat();
$tomorrow = (new DateTimeImmutable($today))->modify('+1 day')->format('Y-m-d');

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    if (!sb_admin_can('fleet')) {
        http_response_code(403);
        exit('Your role does not allow fleet changes.');
    }
    $op = isset($_POST['_op']) ? (string)$_POST['_op'] : '';
    try {
        if ($op === 'assign_bus') {
            $tripId = isset($_POST['trip_id']) ? (int)$_POST['trip_id'] : 0;
            $busId = sb_str(isset($_POST['bus_id']) ? $_POST['bus_id'] : '', 20);
            $st = $pdo->prepare('SELECT id FROM trips WHERE id = ?');
            $st->execute([$tripId]);
            if (!$st->fetchColumn()) {
                throw new ApiError('Trip not found.', 404);
            }
            $bs = $pdo->prepare("SELECT id, bus_number FROM buses WHERE id = ? AND is_active = 1 AND operational_status = 'ACTIVE'");
            $bs->execute([$busId]);
            $bus = $bs->fetch();
            if (!$bus) {
                throw new ApiError('Please choose an active bus that is not under maintenance.', 422);
            }
            $pdo->prepare('UPDATE trips SET bus_id = ? WHERE id = ?')->execute([$bus['id'], $tripId]);
            sb_flash('ok', 'Bus ' . $bus['bus_number'] . ' assigned to trip #' . $tripId . '.');
            sb_redirect('fleet.php');
        }
        if ($op === 'toggle_maintenance') {
            $busId = sb_str(isset($_POST['bus_id']) ? $_POST['bus_id'] : '', 20);
            $st = $pdo->prepare('SELECT operational_status FROM buses WHERE id = ?');
            $st->execute([$busId]);
            $cur = $st->fetchColumn();
            if ($cur === false) {
                throw new ApiError('Bus not found.', 404);
            }
            $new = $cur === 'MAINTENANCE' ? 'ACTIVE' : 'MAINTENANCE';
            $pdo->prepare('UPDATE buses SET operational_status = ? WHERE id = ?')->execute([$new, $busId]);
            sb_flash('ok', 'Bus ' . $busId . ' is now ' . ($new === 'MAINTENANCE' ? 'under maintenance' : 'active') . '.');
            sb_redirect('fleet.php');
        }
    } catch (Throwable $e) {
        sb_flash('err', $e instanceof ApiError ? $e->getMessage() : 'Action failed.');
        sb_redirect('fleet.php');
    }
}

$one = function ($sql, $params = []) use ($pdo) {
    $st = $pdo->prepare($sql);
    $st->execute($params);
    return $st->fetchColumn();
};

$totalBuses = (int)$one('SELECT COUNT(*) FROM buses');
$maintenance = (int)$one("SELECT COUNT(*) FROM buses WHERE operational_status = 'MAINTENANCE'");
$onTrips = (int)$one("SELECT COUNT(DISTINCT bus_id) FROM trips WHERE bus_id IS NOT NULL AND travel_date = ? AND status <> 'CANCELLED'", [$today]);
$available = (int)$one("SELECT COUNT(*) FROM buses b WHERE b.is_active = 1 AND b.operational_status = 'ACTIVE'
    AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.bus_id = b.id AND t.travel_date = ? AND t.status <> 'CANCELLED')", [$today]);
$tripsToday = (int)$one("SELECT COUNT(*) FROM trips WHERE travel_date = ? AND status <> 'CANCELLED'", [$today]);
$tripsTomorrow = (int)$one("SELECT COUNT(*) FROM trips WHERE travel_date = ? AND status <> 'CANCELLED'", [$tomorrow]);
$noBus = (int)$one("SELECT COUNT(*) FROM trips WHERE travel_date IN (?, ?) AND bus_id IS NULL AND status <> 'CANCELLED'", [$today, $tomorrow]);

// Free seats per route (today).
$routeSql = "SELECT CONCAT(fc.name, ' → ', tc.name) AS route,
                    COUNT(*) AS trips,
                    COUNT(t.bus_id) AS buses,
                    COALESCE(SUM(b.total_seats), 0) AS total_seats,
                    COALESCE(SUM((SELECT COUNT(*) FROM ticket_seats ts WHERE ts.trip_id = t.id AND ts.travel_date = t.travel_date AND ts.is_active = 1)), 0) AS booked
             FROM trips t
             JOIN routes r ON r.id = t.route_id
             JOIN cities fc ON fc.id = r.from_city_id
             JOIN cities tc ON tc.id = r.to_city_id
             LEFT JOIN buses b ON b.id = t.bus_id
             WHERE t.travel_date = ? AND t.status <> 'CANCELLED'
             GROUP BY r.id, fc.name, tc.name
             ORDER BY route";
$st = $pdo->prepare($routeSql);
$st->execute([$today]);
$routes = $st->fetchAll();
$freeToday = 0;
foreach ($routes as $r) {
    $freeToday += max(0, (int)$r['total_seats'] - (int)$r['booked']);
}

// Trips with no assigned bus (today + tomorrow).
$st = $pdo->prepare("SELECT t.id, t.travel_date, TIME_FORMAT(t.departure_time, '%H:%i') AS dep, t.direction, t.bay,
                            fc.name AS from_city, tc.name AS to_city
                     FROM trips t
                     JOIN routes r ON r.id = t.route_id
                     JOIN cities fc ON fc.id = r.from_city_id
                     JOIN cities tc ON tc.id = r.to_city_id
                     WHERE t.travel_date IN (?, ?) AND t.bus_id IS NULL AND t.status <> 'CANCELLED'
                     ORDER BY t.travel_date, t.departure_time");
$st->execute([$today, $tomorrow]);
$noBusTrips = $st->fetchAll();

$freeBuses = $pdo->query("SELECT b.id, b.bus_number, b.plate_number, b.class_code, b.operational_status, b.is_active,
                                 d.full_name AS driver
                          FROM buses b JOIN drivers d ON d.id = b.driver_id
                          WHERE b.is_active = 1 AND b.operational_status = 'ACTIVE'
                            AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.bus_id = b.id AND t.travel_date = CURDATE() AND t.status <> 'CANCELLED')
                          ORDER BY b.sort_order, b.id")->fetchAll();
if (!$freeBuses) {
    // CURDATE() is the server timezone; fall back to the EAT date.
    $st = $pdo->prepare("SELECT b.id, b.bus_number, b.plate_number, b.class_code, b.operational_status, b.is_active, d.full_name AS driver
                         FROM buses b JOIN drivers d ON d.id = b.driver_id
                         WHERE b.is_active = 1 AND b.operational_status = 'ACTIVE'
                           AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.bus_id = b.id AND t.travel_date = ? AND t.status <> 'CANCELLED')
                         ORDER BY b.sort_order, b.id");
    $st->execute([$today]);
    $freeBuses = $st->fetchAll();
}

$st = $pdo->prepare("SELECT b.id, b.bus_number, b.plate_number, b.class_code, b.operational_status, b.is_active,
                            d.full_name AS driver,
                            (SELECT CONCAT(TIME_FORMAT(t.departure_time, '%H:%i'), ' ', fc.name, ' → ', tc.name)
                             FROM trips t JOIN routes r ON r.id = t.route_id
                             JOIN cities fc ON fc.id = r.from_city_id JOIN cities tc ON tc.id = r.to_city_id
                             WHERE t.bus_id = b.id AND t.travel_date = ? AND t.status <> 'CANCELLED'
                             ORDER BY t.departure_time LIMIT 1) AS trip_today
                     FROM buses b JOIN drivers d ON d.id = b.driver_id
                     ORDER BY b.sort_order, b.id");
$st->execute([$today]);
$fleet = $st->fetchAll();

sb_admin_start('Bus availability', 'fleet');
$cards = [
    ['Total buses', $totalBuses, 'bus', 'bg-violet-100 text-violet-800'],
    ['Buses on trips today', $onTrips, 'route', 'bg-emerald-100 text-emerald-800'],
    ['Available for assignment', $available, 'circle-check', 'bg-sky-100 text-sky-800'],
    ['Under maintenance', $maintenance, 'wrench', 'bg-red-100 text-red-700'],
    ['Trips today', $tripsToday, 'calendar-check', 'bg-amber-100 text-amber-800'],
    ['Trips tomorrow', $tripsTomorrow, 'calendar-days', 'bg-teal-100 text-teal-800'],
    ['Available seats today', $freeToday, 'armchair', 'bg-lime-100 text-lime-800'],
    ['Trips with no assigned bus', $noBus, 'triangle-alert', 'bg-orange-100 text-orange-800'],
];
?>
<div class="grid grid-cols-2 xl:grid-cols-4 gap-4">
  <?php foreach ($cards as $c): ?>
    <div class="glass-card p-5 flex items-center gap-4">
      <span class="w-12 h-12 rounded-full flex items-center justify-center <?= $c[3] ?>"><i data-lucide="<?= sb_h($c[2]) ?>" class="w-5 h-5"></i></span>
      <div class="min-w-0"><div class="sb-title text-2xl truncate"><?= sb_h($c[1]) ?></div><div class="text-xs sb-sub"><?= sb_h($c[0]) ?></div></div>
    </div>
  <?php endforeach; ?>
</div>

<div class="space-y-5">
  <div class="glass-card p-5 sm:p-6">
    <h2 class="sb-title text-xl mb-1">Available seats per route — today</h2>
    <p class="text-xs sb-sub mb-4">Free seats on trips scheduled for <?= sb_h($today) ?>.</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      <?php foreach ($routes as $r): $free = max(0, (int)$r['total_seats'] - (int)$r['booked']); ?>
        <div class="p-3.5 rounded-2xl bg-white/75 border border-emerald-900/10">
          <div class="flex items-start justify-between gap-2">
            <span class="font-extrabold text-sm"><?= sb_h($r['route']) ?></span>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold shrink-0 <?= $free > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600' ?>"><?= $free ?> free</span>
          </div>
          <div class="mt-2 grid grid-cols-3 gap-1 text-center text-[11px] font-bold text-emerald-950">
            <div class="rounded-xl bg-white/80 py-1.5"><span class="block text-base"><?= (int)$r['trips'] ?></span><span class="sb-sub">Trips</span></div>
            <div class="rounded-xl bg-white/80 py-1.5"><span class="block text-base"><?= (int)$r['total_seats'] ?></span><span class="sb-sub">Seats</span></div>
            <div class="rounded-xl bg-white/80 py-1.5"><span class="block text-base"><?= (int)$r['booked'] ?></span><span class="sb-sub">Booked</span></div>
          </div>
        </div>
      <?php endforeach; ?>
      <?php if (!$routes): ?><p class="sb-sub font-bold py-6 sm:col-span-2 xl:col-span-3">No trips scheduled today.</p><?php endif; ?>
    </div>
  </div>

  <div class="glass-card p-5 sm:p-6">
    <h2 class="sb-title text-xl mb-1">Trips with no assigned bus</h2>
    <p class="text-xs sb-sub mb-4">Today and tomorrow. Assign an active bus to open the trip for booking.</p>
    <?php if (!$noBusTrips): ?><p class="sb-sub font-bold py-6">Every trip has a bus.</p><?php else: ?>
      <div class="sb-tablewrap">
      <table class="w-full text-sm">
        <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
          <th class="px-3 py-2">Date</th><th class="px-3 py-2">Departs</th><th class="px-3 py-2">Route</th><th class="px-3 py-2">Assign bus</th>
        </tr></thead>
        <tbody>
        <?php foreach ($noBusTrips as $t): ?>
          <tr class="border-b border-emerald-900/5">
            <td class="px-3 py-2.5 font-semibold whitespace-nowrap"><?= sb_h($t['travel_date'] === $today ? 'Today' : 'Tomorrow') ?></td>
            <td class="px-3 py-2.5 font-extrabold whitespace-nowrap"><?= sb_h($t['dep']) ?></td>
            <td class="px-3 py-2.5 font-semibold"><?= sb_h($t['from_city']) ?> → <?= sb_h($t['to_city']) ?><div class="text-xs sb-sub"><?= sb_h(ucfirst($t['direction'])) ?> · <?= sb_h($t['bay'] ?: '—') ?></div></td>
            <td class="px-3 py-2.5">
              <form method="post" class="flex items-center gap-2">
                <?= sb_csrf_field() ?>
                <input type="hidden" name="_op" value="assign_bus">
                <input type="hidden" name="trip_id" value="<?= (int)$t['id'] ?>">
                <select name="bus_id" required class="px-3 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold">
                  <option value="">— choose bus —</option>
                  <?php foreach ($freeBuses as $fb): ?>
                    <option value="<?= sb_h($fb['id']) ?>"><?= sb_h($fb['bus_number']) ?></option>
                  <?php endforeach; ?>
                </select>
                <button class="px-4 py-1.5 rounded-full bg-emerald-900 text-white text-xs font-extrabold">Assign</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
      </div>
    <?php endif; ?>
  </div>
</div>

<div class="glass-card overflow-hidden">
  <div class="px-5 pt-5"><h2 class="sb-title text-xl">Bus status</h2><p class="text-xs sb-sub">Mark a bus under maintenance to stop new trip assignments.</p></div>
  <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
      <th class="px-5 py-2">Bus</th><th class="px-3 py-2">Plate</th><th class="px-3 py-2">Class</th><th class="px-3 py-2">Driver</th><th class="px-3 py-2">Trip today</th><th class="px-3 py-2">Status</th><th class="px-3 py-2 text-right">Action</th>
    </tr></thead>
    <tbody>
    <?php foreach ($fleet as $b): $maint = $b['operational_status'] === 'MAINTENANCE'; ?>
      <tr class="border-b border-emerald-900/5">
        <td class="px-5 py-3 font-extrabold"><?= sb_h($b['bus_number']) ?></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($b['plate_number']) ?></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($b['class_code']) ?></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($b['driver']) ?></td>
        <td class="px-3 py-3 font-semibold"><?= $b['trip_today'] ? sb_h($b['trip_today']) : '—' ?></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $maint ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800' ?>"><?= $maint ? 'Maintenance' : 'Active' ?></span></td>
        <td class="px-3 py-3 text-right">
          <form method="post" class="inline">
            <?= sb_csrf_field() ?><input type="hidden" name="_op" value="toggle_maintenance"><input type="hidden" name="bus_id" value="<?= sb_h($b['id']) ?>">
            <button class="px-4 py-1.5 rounded-full text-xs font-extrabold <?= $maint ? 'bg-emerald-100 text-emerald-900' : 'bg-red-50 text-red-600' ?>"><?= $maint ? 'Mark active' : 'Mark maintenance' ?></button>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
</div>
<?php sb_admin_end();
