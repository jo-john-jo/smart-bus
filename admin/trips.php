<?php
/**
 * Admin: dated trip records shared by the departures board and bookings.
 * Assign buses, change trip status and generate trips from the schedules.
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('trips');
$pdo = db();
$today = sb_today_eat();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    if (!sb_admin_can('trips')) {
        http_response_code(403);
        exit('Your role does not allow trip changes.');
    }
    $op = isset($_POST['_op']) ? (string)$_POST['_op'] : '';
    $tripId = isset($_POST['trip_id']) ? (int)$_POST['trip_id'] : 0;
    try {
        if ($op === 'generate') {
            sb_ensure_trips($today, (new DateTimeImmutable($today))->modify('+14 days')->format('Y-m-d'));
            sb_flash('ok', 'Trips are ready for the next 15 days.');
            sb_redirect('trips.php');
        }
        if ($op === 'assign_bus') {
            $busId = sb_str(isset($_POST['bus_id']) ? $_POST['bus_id'] : '', 20);
            $st = $pdo->prepare('SELECT id, travel_date FROM trips WHERE id = ?');
            $st->execute([$tripId]);
            $trip = $st->fetch();
            if (!$trip) {
                throw new ApiError('Trip not found.', 404);
            }
            if ($busId === '') {
                $pdo->prepare('UPDATE trips SET bus_id = NULL WHERE id = ?')->execute([$tripId]);
                sb_flash('ok', 'Bus removed from trip #' . $tripId . '.');
            } else {
                $bs = $pdo->prepare("SELECT id, bus_number FROM buses WHERE id = ? AND is_active = 1 AND operational_status = 'ACTIVE'");
                $bs->execute([$busId]);
                $bus = $bs->fetch();
                if (!$bus) {
                    throw new ApiError('Please choose an active bus that is not under maintenance.', 422);
                }
                $pdo->prepare('UPDATE trips SET bus_id = ? WHERE id = ?')->execute([$bus['id'], $tripId]);
                sb_flash('ok', 'Bus ' . $bus['bus_number'] . ' assigned to trip #' . $tripId . '.');
            }
            sb_redirect('trips.php?date=' . urlencode($trip['travel_date']));
        }
        if ($op === 'status') {
            $new = isset($_POST['status']) ? (string)$_POST['status'] : '';
            if (!in_array($new, ['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'], true)) {
                throw new ApiError('Invalid trip status.', 422);
            }
            $pdo->prepare('UPDATE trips SET status = ? WHERE id = ?')->execute([$new, $tripId]);
            sb_flash('ok', 'Trip #' . $tripId . ' set to ' . $new . '.');
            sb_redirect('trips.php' . (isset($_POST['back_date']) && sb_valid_date($_POST['back_date']) ? '?date=' . urlencode($_POST['back_date']) : ''));
        }
    } catch (Throwable $e) {
        sb_flash('err', $e instanceof ApiError ? $e->getMessage() : 'Action failed.');
        sb_redirect('trips.php');
    }
}

$date = isset($_GET['date']) && sb_valid_date($_GET['date']) ? $_GET['date'] : $today;
$status = isset($_GET['status']) ? (string)$_GET['status'] : '';
$q = isset($_GET['q']) ? trim((string)$_GET['q']) : '';
sb_ensure_trips($date, $date);
sb_expire_unpaid();

$where = ['t.travel_date = ?'];
$params = [$date];
if (in_array($status, ['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'], true)) {
    $where[] = 't.status = ?';
    $params[] = $status;
}
if ($q !== '') {
    $where[] = '(fc.name LIKE ? OR tc.name LIKE ? OR b.bus_number LIKE ? OR b.plate_number LIKE ?)';
    for ($i = 0; $i < 4; $i++) {
        $params[] = '%' . $q . '%';
    }
}
$sql = "SELECT t.id, t.direction, t.status, t.bay, t.bus_id,
               TIME_FORMAT(t.departure_time, '%H:%i') AS dep, TIME_FORMAT(t.arrival_time, '%H:%i') AS arr,
               fc.name AS from_city, tc.name AS to_city,
               b.bus_number, b.plate_number, b.class_code, b.total_seats,
               d.full_name AS driver_name,
               (SELECT COUNT(*) FROM ticket_seats ts WHERE ts.trip_id = t.id AND ts.travel_date = t.travel_date AND ts.is_active = 1) AS booked
        FROM trips t
        JOIN routes r ON r.id = t.route_id
        JOIN cities fc ON fc.id = r.from_city_id
        JOIN cities tc ON tc.id = r.to_city_id
        LEFT JOIN buses b ON b.id = t.bus_id
        LEFT JOIN drivers d ON d.id = b.driver_id
        WHERE " . implode(' AND ', $where) . "
        ORDER BY t.departure_time, t.id";
$st = $pdo->prepare($sql);
$st->execute($params);
$trips = $st->fetchAll();

$allBuses = $pdo->query("SELECT b.id, b.bus_number, b.operational_status,
                                (SELECT CONCAT(TIME_FORMAT(t2.departure_time, '%H:%i'), ' ', fc2.name, ' → ', tc2.name)
                                 FROM trips t2 JOIN routes r2 ON r2.id = t2.route_id
                                 JOIN cities fc2 ON fc2.id = r2.from_city_id JOIN cities tc2 ON tc2.id = r2.to_city_id
                                 WHERE t2.bus_id = b.id AND t2.travel_date = CURDATE() AND t2.status <> 'CANCELLED'
                                 ORDER BY t2.departure_time LIMIT 1) AS trip_today
                         FROM buses b WHERE b.is_active = 1 ORDER BY b.sort_order, b.id")->fetchAll();
$stBus = $pdo->prepare("SELECT t2.bus_id, CONCAT(TIME_FORMAT(t2.departure_time, '%H:%i'), ' ', fc2.name, ' → ', tc2.name) AS trip_info
                        FROM trips t2 JOIN routes r2 ON r2.id = t2.route_id
                        JOIN cities fc2 ON fc2.id = r2.from_city_id JOIN cities tc2 ON tc2.id = r2.to_city_id
                        WHERE t2.travel_date = ? AND t2.status <> 'CANCELLED' AND t2.bus_id IS NOT NULL ORDER BY t2.departure_time");
$stBus->execute([$date]);
$busBusy = [];
foreach ($stBus->fetchAll() as $row) {
    $busBusy[$row['bus_id']] = $row['trip_info'];
}

sb_admin_start('Trips', 'trips');
$statusLabels = ['SCHEDULED' => 'Scheduled', 'BOARDING' => 'Boarding', 'DEPARTED' => 'Departed', 'ARRIVED' => 'Arrived', 'CANCELLED' => 'Cancelled'];
$badge = ['SCHEDULED' => 'bg-slate-100 text-slate-700', 'BOARDING' => 'bg-emerald-100 text-emerald-800', 'DEPARTED' => 'bg-sky-100 text-sky-800', 'ARRIVED' => 'bg-teal-100 text-teal-800', 'CANCELLED' => 'bg-red-100 text-red-700'];
$inp = 'px-4 py-2.5 rounded-full bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
?>
<form method="get" class="glass-card p-4 sm:p-5 flex flex-wrap items-end gap-3">
  <div><label class="block text-xs font-extrabold pl-2 mb-1" for="trip-date">Date</label><input id="trip-date" type="date" name="date" value="<?= sb_h($date) ?>" class="<?= $inp ?>"></div>
  <div><label class="block text-xs font-extrabold pl-2 mb-1" for="trip-status">Status</label>
    <select id="trip-status" name="status" class="<?= $inp ?>">
      <option value="">All statuses</option>
      <?php foreach ($statusLabels as $k => $lbl): ?><option value="<?= sb_h($k) ?>" <?= $status === $k ? 'selected' : '' ?>><?= sb_h($lbl) ?></option><?php endforeach; ?>
    </select></div>
  <div class="flex-1 min-w-[180px]"><label class="block text-xs font-extrabold pl-2 mb-1" for="trip-q">Route or bus</label><input id="trip-q" type="search" name="q" value="<?= sb_h($q) ?>" placeholder="e.g. Hawassa or BUS-102" class="<?= $inp ?> w-full"></div>
  <button class="px-6 py-2.5 rounded-full bg-emerald-900 text-white text-sm font-extrabold">Filter</button>
  <a href="trips.php" class="px-4 py-2.5 rounded-full bg-white/80 text-sm font-extrabold">Today</a>
</form>

<form method="post" class="glass-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
  <?= sb_csrf_field() ?>
  <div><h2 class="sb-title text-lg">Shared trip records</h2><p class="text-xs sb-sub">The departures board and the booking page read these same trips.</p></div>
  <div class="flex items-center gap-2">
    <input type="hidden" name="_op" value="generate">
    <button class="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white text-sm font-extrabold shadow-lg">Generate trips (15 days)</button>
    <a href="crud.php?e=trip_schedules" class="px-5 py-2.5 rounded-full bg-white/80 text-sm font-extrabold">Schedules</a>
  </div>
</form>

<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
      <th class="px-5 py-3">Departs</th><th class="px-3 py-3">Route</th><th class="px-3 py-3">Dir</th><th class="px-3 py-3">Bus</th><th class="px-3 py-3">Seats</th><th class="px-3 py-3">Status</th><th class="px-3 py-3 text-right">Actions</th>
    </tr></thead>
    <tbody>
    <?php foreach ($trips as $t): $remaining = $t['bus_id'] ? max(0, (int)$t['total_seats'] - (int)$t['booked']) : 0; ?>
      <tr class="border-b border-emerald-900/5 hover:bg-white/60 align-top">
        <td class="px-5 py-3 font-mono font-extrabold whitespace-nowrap"><?= sb_h($t['dep']) ?><div class="text-xs sb-sub">arr <?= sb_h($t['arr']) ?></div></td>
        <td class="px-3 py-3 font-bold"><?= sb_h($t['from_city']) ?> → <?= sb_h($t['to_city']) ?><div class="text-xs sb-sub"><?= sb_h($t['bay'] ?: '—') ?> · Trip #<?= (int)$t['id'] ?></div></td>
        <td class="px-3 py-3 font-semibold text-xs"><?= sb_h(ucfirst($t['direction'])) ?></td>
        <td class="px-3 py-3">
          <form method="post" class="flex items-center gap-1.5">
            <?= sb_csrf_field() ?><input type="hidden" name="_op" value="assign_bus"><input type="hidden" name="trip_id" value="<?= (int)$t['id'] ?>">
            <select name="bus_id" class="px-2.5 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold max-w-[180px]">
              <option value="">— no bus —</option>
              <?php foreach ($allBuses as $b):
                  $disabled = $b['operational_status'] === 'MAINTENANCE';
                  $busy = isset($busBusy[$b['id']]) && $b['id'] !== $t['bus_id'];
              ?>
                <option value="<?= sb_h($b['id']) ?>" <?= $t['bus_id'] === $b['id'] ? 'selected' : '' ?> <?= $disabled ? 'disabled' : '' ?>>
                  <?= sb_h($b['bus_number']) ?><?= $disabled ? ' (maintenance)' : '' ?><?= $busy ? ' — busy ' . sb_h($busBusy[$b['id']]) : '' ?>
                </option>
              <?php endforeach; ?>
            </select>
            <button class="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold">Assign</button>
          </form>
          <?php if (!$t['bus_id']): ?><div class="text-xs text-orange-700 font-bold mt-1">No bus assigned</div><?php endif; ?>
        </td>
        <td class="px-3 py-3 font-semibold whitespace-nowrap"><?= $t['bus_id'] ? ((int)$t['booked'] . ' / ' . (int)$t['total_seats'] . ' booked') : '—' ?><div class="text-xs sb-sub"><?= $t['bus_id'] ? ($remaining . ' free') : 'not bookable' ?></div></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $badge[$t['status']] ?>"><?= sb_h($statusLabels[$t['status']]) ?></span></td>
        <td class="px-3 py-3 text-right">
          <form method="post" class="inline-flex items-center gap-1.5">
            <?= sb_csrf_field() ?><input type="hidden" name="_op" value="status"><input type="hidden" name="trip_id" value="<?= (int)$t['id'] ?>"><input type="hidden" name="back_date" value="<?= sb_h($date) ?>">
            <select name="status" class="px-2.5 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold">
              <?php foreach ($statusLabels as $k => $lbl): ?><option value="<?= sb_h($k) ?>" <?= $t['status'] === $k ? 'selected' : '' ?>><?= sb_h($lbl) ?></option><?php endforeach; ?>
            </select>
            <button class="px-3 py-1.5 rounded-full bg-emerald-900 text-white text-xs font-extrabold">Set</button>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$trips): ?><tr><td colspan="7" class="px-5 py-10 text-center sb-sub font-bold">No trips for this filter. Use “Generate trips” to create them from the schedules.</td></tr><?php endif; ?>
    </tbody>
  </table></div>
  <div class="px-5 py-3 text-xs sb-sub font-bold"><?= count($trips) ?> trip(s) on <?= sb_h($date) ?></div>
</div>
<?php sb_admin_end();
