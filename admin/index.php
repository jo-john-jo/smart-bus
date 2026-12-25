<?php
/**
 * Admin: role-based dashboard.
 * Every staff member sees only the overview cards, charts and sections that
 * match the permissions of the assigned role.
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('dashboard');
$pdo = db();
sb_expire_unpaid();
$today = sb_today_eat();
$tomorrow = (new DateTimeImmutable($today))->modify('+1 day')->format('Y-m-d');
$role = sb_admin_role();
$can = 'sb_admin_can';

$one = function ($sql, $params = []) use ($pdo) {
    $st = $pdo->prepare($sql);
    $st->execute($params);
    return $st->fetchColumn();
};

/* ------------------------------- overview cards ------------------------------- */
$cards = [];
if (sb_admin_can('tickets_view')) {
    $cards[] = ['Tickets sold', (int)$one("SELECT COUNT(*) FROM tickets WHERE status IN ('CONFIRMED','BOARDED')"), 'ticket', 'bg-[#1fe35f]/20 text-emerald-800'];
    $cards[] = ['Passengers', (int)$one("SELECT COALESCE(SUM(seat_count),0) FROM tickets WHERE status IN ('CONFIRMED','BOARDED')"), 'users', 'bg-sky-100 text-sky-800'];
    $cards[] = ['Cancelled / expired', (int)$one("SELECT COUNT(*) FROM tickets WHERE status = 'CANCELLED'") . ' / ' . (int)$one("SELECT COUNT(*) FROM tickets WHERE status = 'EXPIRED'"), 'x-circle', 'bg-red-100 text-red-700'];
}
if (sb_admin_can('payments_review')) {
    $cards[] = ['Pending payments', (int)$one("SELECT COUNT(*) FROM tickets WHERE status = 'PENDING_PAYMENT'"), 'hourglass', 'bg-orange-100 text-orange-800'];
    $cards[] = ['Revenue (ETB)', number_format((int)$one("SELECT COALESCE(SUM(p.amount_etb),0) FROM payments p JOIN tickets t ON t.id = p.ticket_id WHERE p.status = 'PAID' AND t.status IN ('CONFIRMED','BOARDED')")), 'banknote', 'bg-amber-100 text-amber-800'];
}
if (sb_admin_can('boarding')) {
    $cards[] = ['Boarded today', (int)$one("SELECT COUNT(*) FROM tickets WHERE travel_date = ? AND status = 'BOARDED'", [$today]), 'user-check', 'bg-sky-100 text-sky-800'];
    $cards[] = ['Ready to board today', (int)$one("SELECT COUNT(*) FROM tickets WHERE travel_date = ? AND status = 'CONFIRMED'", [$today]), 'clipboard-check', 'bg-emerald-100 text-emerald-800'];
}
if (sb_admin_can('fleet')) {
    $cards[] = ['Buses on trips today', (int)$one("SELECT COUNT(DISTINCT bus_id) FROM trips WHERE bus_id IS NOT NULL AND travel_date = ? AND status <> 'CANCELLED'", [$today]) . ' / ' . (int)$one('SELECT COUNT(*) FROM buses WHERE is_active = 1'), 'bus', 'bg-violet-100 text-violet-800'];
    $cards[] = ['Buses under maintenance', (int)$one("SELECT COUNT(*) FROM buses WHERE operational_status = 'MAINTENANCE'"), 'wrench', 'bg-red-100 text-red-700'];
}
if (sb_admin_can('trips')) {
    $cards[] = ['Trips today', (int)$one("SELECT COUNT(*) FROM trips WHERE travel_date = ? AND status <> 'CANCELLED'", [$today]), 'calendar-check', 'bg-teal-100 text-teal-800'];
    $cards[] = ['Trips tomorrow', (int)$one("SELECT COUNT(*) FROM trips WHERE travel_date = ? AND status <> 'CANCELLED'", [$tomorrow]), 'calendar-days', 'bg-cyan-100 text-cyan-800'];
}
if (sb_admin_can('sales')) {
    $cards[] = ['Active promo codes', (int)$one('SELECT COUNT(*) FROM promo_codes WHERE is_active = 1'), 'tag', 'bg-pink-100 text-pink-800'];
    $cards[] = ['Travel extras on sale', (int)$one('SELECT COUNT(*) FROM travel_extras WHERE is_active = 1'), 'gift', 'bg-lime-100 text-lime-800'];
}

/* --------------------------------- revenue chart --------------------------------- */
$chartDays = [];
$totalRev = 0;
$maxRev = 1;
if (sb_admin_can('tickets_view') || sb_admin_can('payments_review')) {
    $revByDay = [];
    foreach ($pdo->query('SELECT day, revenue_etb FROM ' . sb_view('v_daily_revenue') . ' ORDER BY day DESC LIMIT 7')->fetchAll() as $d) {
        $revByDay[$d['day']] = (int)$d['revenue_etb'];
    }
    for ($i = 6; $i >= 0; $i--) {
        $key = gmdate('Y-m-d', strtotime("-$i day"));
        $rev = isset($revByDay[$key]) ? $revByDay[$key] : 0;
        $totalRev += $rev;
        $maxRev = max($maxRev, $rev);
        $chartDays[] = ['day' => $key, 'revenue' => $rev];
    }
}

/* ----------------------------------- sections ----------------------------------- */
$routesPop = [];
if (sb_admin_can('fleet') || sb_admin_can('trips')) {
    $routesPop = $pdo->query('SELECT from_city, to_city, tickets, revenue_etb FROM ' . sb_view('v_route_popularity') . ' ORDER BY tickets DESC, revenue_etb DESC LIMIT 5')->fetchAll();
}
$recent = [];
if (sb_admin_can('tickets_view')) {
    $recent = $pdo->query('SELECT ticket_code, status, passenger_name, from_city, to_city, travel_date, total_price, payment_reference FROM ' . sb_view('v_ticket_report') . ' ORDER BY issued_at DESC LIMIT 8')->fetchAll();
}
$recentPayments = [];
if (sb_admin_can('payments_review')) {
    $recentPayments = $pdo->query("SELECT p.status, p.amount_etb, p.reference, t.ticket_code, t.status AS ticket_status,
                                          t.passenger_name, m.name AS method_name
                                   FROM payments p JOIN tickets t ON t.id = p.ticket_id
                                   JOIN payment_methods m ON m.code = p.method_code
                                   ORDER BY (p.status = 'PENDING') DESC, p.id DESC LIMIT 8")->fetchAll();
}
$todayTrips = [];
if (sb_admin_can('trips')) {
    $st = $pdo->prepare("SELECT TIME_FORMAT(t.departure_time, '%H:%i') AS dep, fc.name AS from_city, tc.name AS to_city,
                                t.bay, t.status, b.bus_number
                         FROM trips t
                         JOIN routes r ON r.id = t.route_id
                         JOIN cities fc ON fc.id = r.from_city_id
                         JOIN cities tc ON tc.id = r.to_city_id
                         LEFT JOIN buses b ON b.id = t.bus_id
                         WHERE t.travel_date = ? AND t.status <> 'CANCELLED'
                         ORDER BY t.departure_time LIMIT 8");
    $st->execute([$today]);
    $todayTrips = $st->fetchAll();
}
$boardingWaiting = [];
if (sb_admin_can('boarding')) {
    $st = $pdo->prepare("SELECT t.ticket_code, t.passenger_name, t.seat_count, fc.name AS from_city, tc.name AS to_city,
                                t.departure_time, t.status
                         FROM tickets t JOIN cities fc ON fc.id = t.from_city_id JOIN cities tc ON tc.id = t.to_city_id
                         WHERE t.travel_date = ? AND t.status IN ('CONFIRMED','BOARDED')
                         ORDER BY t.departure_time, t.ticket_code LIMIT 8");
    $st->execute([$today]);
    $boardingWaiting = $st->fetchAll();
}
$fleetSnapshot = [];
if (sb_admin_can('fleet')) {
    $fleetSnapshot = $pdo->query("SELECT b.id, b.bus_number, b.plate_number, b.operational_status, d.full_name AS driver
                                  FROM buses b JOIN drivers d ON d.id = b.driver_id
                                  ORDER BY b.sort_order, b.id LIMIT 8")->fetchAll();
}
$salesInfo = [];
if (sb_admin_can('sales')) {
    $salesInfo = $pdo->query('SELECT code, label, discount_percent, flat_discount_etb, is_active, times_used FROM promo_codes ORDER BY is_active DESC, code LIMIT 8')->fetchAll();
}

sb_admin_start('Dashboard', 'dashboard');
$statusLabels = ['PENDING_PAYMENT' => 'Pending payment', 'CONFIRMED' => 'Confirmed', 'BOARDED' => 'Boarded', 'CANCELLED' => 'Cancelled', 'EXPIRED' => 'Expired'];
$badge = [
    'PENDING_PAYMENT' => 'bg-amber-100 text-amber-800',
    'CONFIRMED' => 'bg-emerald-100 text-emerald-800',
    'BOARDED' => 'bg-sky-100 text-sky-800',
    'CANCELLED' => 'bg-red-100 text-red-700',
    'EXPIRED' => 'bg-slate-200 text-slate-600',
];
$payBadge = ['PENDING' => 'bg-amber-100 text-amber-800', 'PAID' => 'bg-emerald-100 text-emerald-800', 'REFUNDED' => 'bg-sky-100 text-sky-800', 'VOID' => 'bg-slate-200 text-slate-600'];
?>
<div class="glass-card p-5 sm:p-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="sb-title text-xl"><?= sb_h(sb_admin_role_label($role)) ?> overview</h2>
      <p class="text-sm sb-sub mt-1"><?= sb_h(sb_admin_roles()[$role]['desc']) ?></p>
    </div>
    <div class="flex flex-wrap gap-2">
      <?php if (sb_admin_can('tickets_view')): ?><a href="tickets.php" class="px-4 py-2 rounded-full bg-emerald-900 text-white text-xs font-extrabold">Open bookings</a><?php endif; ?>
      <?php if (sb_admin_can('payments_review')): ?><a href="payments.php" class="px-4 py-2 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white text-xs font-extrabold shadow">Review payments</a><?php endif; ?>
      <?php if (sb_admin_can('boarding')): ?><a href="boarding.php" class="px-4 py-2 rounded-full bg-sky-600 text-white text-xs font-extrabold">Boarding check</a><?php endif; ?>
      <?php if (sb_admin_can('fleet')): ?><a href="fleet.php" class="px-4 py-2 rounded-full bg-violet-700 text-white text-xs font-extrabold">Bus availability</a><?php endif; ?>
      <?php if (sb_admin_can('trips')): ?><a href="trips.php" class="px-4 py-2 rounded-full bg-teal-700 text-white text-xs font-extrabold">Trips and schedules</a><?php endif; ?>
      <?php if (sb_admin_can('sales')): ?><a href="crud.php?e=promo_codes" class="px-4 py-2 rounded-full bg-pink-600 text-white text-xs font-extrabold">Promo codes</a><?php endif; ?>
    </div>
  </div>
</div>

<?php if ($cards): ?>
<div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
  <?php foreach ($cards as $c): ?>
    <div class="glass-card p-5 flex items-center gap-4">
      <span class="w-12 h-12 rounded-full flex items-center justify-center <?= $c[3] ?>"><i data-lucide="<?= sb_h($c[2]) ?>" class="w-5 h-5"></i></span>
      <div class="min-w-0"><div class="sb-title text-2xl truncate"><?= sb_h($c[1]) ?></div><div class="text-xs sb-sub"><?= sb_h($c[0]) ?></div></div>
    </div>
  <?php endforeach; ?>
</div>
<?php endif; ?>

<div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
  <?php if ($chartDays): ?>
  <div class="glass-card p-5 sm:p-6">
    <div class="sb-rev-head">
      <h2 class="sb-title text-xl">Revenue — last 7 days</h2>
      <span class="sb-rev-note">Confirmed payments only, in ETB</span>
    </div>
    <p class="text-xs sb-sub mb-3">Unpaid and pending bookings are not counted. Only payments confirmed by staff count as revenue.</p>
    <?php if ($totalRev === 0): ?>
      <p class="sb-sub font-bold py-6">No confirmed payments in the last 7 days.</p>
    <?php else: ?>
      <div class="sb-rev-chart">
        <div class="sb-rev-grid">
          <span><?= sb_h(number_format($maxRev)) ?></span>
          <span><?= sb_h(number_format((int)round($maxRev / 2))) ?></span>
          <span>0 ETB</span>
        </div>
        <?php foreach ($chartDays as $d): $h = $d['revenue'] > 0 ? max(4, (int)round(($d['revenue'] / $maxRev) * 100)) : 0; ?>
          <div class="sb-rev-col" title="<?= sb_h($d['day']) ?>: <?= sb_h(number_format($d['revenue'])) ?> ETB">
            <span class="sb-rev-val"><?= $d['revenue'] > 0 ? sb_h(number_format($d['revenue'])) : '0' ?></span>
            <div class="sb-rev-track">
              <div class="sb-rev-bar<?= $d['revenue'] > 0 ? '' : ' is-zero' ?>" style="height:<?= $h ?>%"></div>
            </div>
            <span class="sb-rev-day"><?= sb_h(date('M j', strtotime($d['day']))) ?></span>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>
  <?php endif; ?>

  <?php if ($routesPop || sb_admin_can('fleet')): ?>
  <div class="glass-card p-5 sm:p-6">
    <h2 class="sb-title text-xl mb-4">Popular routes</h2>
    <?php if (!$routesPop): ?><p class="sb-sub font-bold py-6">No confirmed bookings yet.</p><?php endif; ?>
    <ul class="space-y-3">
      <?php foreach ($routesPop as $r): ?>
        <li class="flex items-center justify-between gap-3 font-bold">
          <span><?= sb_h($r['from_city']) ?> → <?= sb_h($r['to_city']) ?></span>
          <span class="sb-chip"><?= (int)$r['tickets'] ?> tickets · <?= sb_h(number_format((int)$r['revenue_etb'])) ?> ETB</span>
        </li>
      <?php endforeach; ?>
    </ul>
  </div>
  <?php endif; ?>
</div>

<?php if (sb_admin_can('fleet')): ?>
<div class="glass-card p-5 sm:p-6 space-y-3">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div><h2 class="sb-title text-xl">Bus status</h2><p class="text-xs sb-sub">Current fleet state.</p></div>
    <a href="fleet.php" class="text-sm font-extrabold underline">Open bus availability</a>
  </div>
  <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
    <?php foreach ($fleetSnapshot as $b): $maint = $b['operational_status'] === 'MAINTENANCE'; ?>
      <div class="p-3.5 rounded-2xl bg-white/70 border border-emerald-900/10">
        <div class="font-extrabold text-sm truncate"><?= sb_h($b['bus_number']) ?></div>
        <div class="text-xs sb-sub truncate"><?= sb_h($b['plate_number']) ?> · <?= sb_h($b['driver']) ?></div>
        <span class="inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold <?= $maint ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800' ?>"><?= $maint ? 'Maintenance' : 'Active' ?></span>
      </div>
    <?php endforeach; ?>
  </div>
</div>
<?php endif; ?>

<?php if (sb_admin_can('trips')): ?>
<div class="glass-card overflow-hidden">
  <div class="flex items-center justify-between px-5 pt-5"><h2 class="sb-title text-xl">Today's trips</h2><a class="font-extrabold text-sm underline" href="trips.php">View all</a></div>
  <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10"><th class="px-5 py-2">Departs</th><th class="px-3 py-2">Route</th><th class="px-3 py-2">Bay</th><th class="px-3 py-2">Bus</th><th class="px-3 py-2">Status</th></tr></thead>
    <tbody>
    <?php foreach ($todayTrips as $t): ?>
      <tr class="border-b border-emerald-900/5"><td class="px-5 py-2.5 font-extrabold"><?= sb_h($t['dep']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($t['from_city']) ?> → <?= sb_h($t['to_city']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($t['bay'] ?: '—') ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= $t['bus_number'] ? sb_h($t['bus_number']) : 'Not assigned' ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($t['status']) ?></td></tr>
    <?php endforeach; ?>
    <?php if (!$todayTrips): ?><tr><td colspan="5" class="px-5 py-8 text-center sb-sub font-bold">No trips scheduled today.</td></tr><?php endif; ?>
    </tbody></table></div>
</div>
<?php endif; ?>

<?php if (sb_admin_can('boarding')): ?>
<div class="glass-card overflow-hidden">
  <div class="flex items-center justify-between px-5 pt-5"><h2 class="sb-title text-xl">Boarding checks today</h2><a class="font-extrabold text-sm underline" href="boarding.php">Open boarding check</a></div>
  <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10"><th class="px-5 py-2">Ticket</th><th class="px-3 py-2">Passenger</th><th class="px-3 py-2">Route</th><th class="px-3 py-2">Seats</th><th class="px-3 py-2">Status</th></tr></thead>
    <tbody>
    <?php foreach ($boardingWaiting as $b): ?>
      <tr class="border-b border-emerald-900/5"><td class="px-5 py-2.5 font-extrabold"><?= sb_h($b['ticket_code']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($b['passenger_name']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($b['from_city']) ?> → <?= sb_h($b['to_city']) ?> · <?= sb_h($b['departure_time']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= (int)$b['seat_count'] ?></td>
        <td class="px-3 py-2.5"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $badge[$b['status']] ?>"><?= sb_h($statusLabels[$b['status']]) ?></span></td></tr>
    <?php endforeach; ?>
    <?php if (!$boardingWaiting): ?><tr><td colspan="5" class="px-5 py-8 text-center sb-sub font-bold">No passengers for today.</td></tr><?php endif; ?>
    </tbody></table></div>
</div>
<?php endif; ?>

<?php if (sb_admin_can('payments_review')): ?>
<div class="glass-card overflow-hidden">
  <div class="flex items-center justify-between px-5 pt-5"><h2 class="sb-title text-xl">Recent payments</h2><a class="font-extrabold text-sm underline" href="payments.php">Review payments</a></div>
  <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10"><th class="px-5 py-2">Ticket</th><th class="px-3 py-2">Passenger</th><th class="px-3 py-2">Method</th><th class="px-3 py-2">Reference</th><th class="px-3 py-2">Amount</th><th class="px-3 py-2">Payment</th></tr></thead>
    <tbody>
    <?php foreach ($recentPayments as $p): ?>
      <tr class="border-b border-emerald-900/5"><td class="px-5 py-2.5 font-extrabold"><?= sb_h($p['ticket_code']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($p['passenger_name']) ?></td>
        <td class="px-3 py-2.5 font-semibold"><?= sb_h($p['method_name']) ?></td>
        <td class="px-3 py-2.5 font-mono text-xs font-bold"><?= $p['reference'] ? sb_h($p['reference']) : '—' ?></td>
        <td class="px-3 py-2.5 font-extrabold whitespace-nowrap"><?= sb_h(number_format((int)$p['amount_etb'])) ?> ETB</td>
        <td class="px-3 py-2.5"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $payBadge[$p['status']] ?>"><?= sb_h($p['status']) ?></span></td></tr>
    <?php endforeach; ?>
    <?php if (!$recentPayments): ?><tr><td colspan="6" class="px-5 py-8 text-center sb-sub font-bold">No payments yet.</td></tr><?php endif; ?>
    </tbody></table></div>
</div>
<?php endif; ?>

<?php if (sb_admin_can('sales')): ?>
<div class="glass-card p-5 sm:p-6">
  <div class="flex flex-wrap items-center justify-between gap-3 mb-3"><h2 class="sb-title text-xl">Promo codes</h2><a class="font-extrabold text-sm underline" href="crud.php?e=promo_codes">Manage</a></div>
  <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
    <?php foreach ($salesInfo as $p): ?>
      <div class="p-3.5 rounded-2xl bg-white/70 border border-emerald-900/10">
        <div class="font-extrabold text-sm"><?= sb_h($p['code']) ?></div>
        <div class="text-xs sb-sub"><?= sb_h($p['label']) ?></div>
        <div class="text-xs font-bold mt-1"><?= (int)$p['discount_percent'] > 0 ? (int)$p['discount_percent'] . '% off' : sb_h(number_format((int)$p['flat_discount_etb'])) . ' ETB off' ?> · used <?= (int)$p['times_used'] ?>×</div>
      </div>
    <?php endforeach; ?>
  </div>
</div>
<?php endif; ?>

<?php if (sb_admin_can('tickets_view')): ?>
<div class="glass-card overflow-hidden">
  <div class="flex items-center justify-between px-5 pt-5"><h2 class="sb-title text-xl">Recent tickets</h2><a class="font-extrabold text-sm underline" href="tickets.php">View all</a></div>
  <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10"><th class="px-5 py-2">Ticket</th><th class="px-3 py-2">Passenger</th><th class="px-3 py-2">Route</th><th class="px-3 py-2">Date</th><th class="px-3 py-2">Total</th><th class="px-3 py-2">Reference</th><th class="px-3 py-2">Status</th></tr></thead>
    <tbody>
    <?php foreach ($recent as $t): ?>
      <tr class="border-b border-emerald-900/5 hover:bg-white/60">
        <td class="px-5 py-3 font-extrabold"><a class="underline" href="tickets.php?id=<?= urlencode($t['ticket_code']) ?>"><?= sb_h($t['ticket_code']) ?></a></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($t['passenger_name']) ?></td>
        <td class="px-3 py-3 font-semibold whitespace-nowrap"><?= sb_h($t['from_city']) ?> → <?= sb_h($t['to_city']) ?></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($t['travel_date']) ?></td>
        <td class="px-3 py-3 font-extrabold"><?= sb_h(number_format((int)$t['total_price'])) ?></td>
        <td class="px-3 py-3 font-mono text-xs font-bold"><?= $t['payment_reference'] ? sb_h($t['payment_reference']) : '—' ?></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $badge[$t['status']] ?>"><?= sb_h($statusLabels[$t['status']]) ?></span></td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$recent): ?><tr><td colspan="7" class="px-5 py-10 text-center sb-sub font-bold">No tickets yet — book one on the website.</td></tr><?php endif; ?>
    </tbody></table></div>
</div>
<?php endif; ?>
<?php sb_admin_end();
