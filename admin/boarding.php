<?php
/**
 * Admin: boarding check.
 * Boarding staff look up a ticket and mark the passenger as boarded or undo it.
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('boarding');
$pdo = db();
$today = sb_today_eat();
sb_expire_unpaid();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    if (!sb_admin_can('boarding')) {
        http_response_code(403);
        exit('Your role does not allow boarding actions.');
    }
    $op = isset($_POST['_op']) ? (string)$_POST['_op'] : '';
    $code = strtoupper(sb_str(isset($_POST['ticket_code']) ? $_POST['ticket_code'] : '', 40));
    $q = isset($_POST['q']) ? trim((string)$_POST['q']) : '';
    $back = 'boarding.php' . ($q !== '' ? '?q=' . urlencode($q) : '');
    try {
        if ($op === 'toggle' && $code !== '') {
            $new = sb_toggle_boarding($code);
            sb_flash('ok', $new === 'BOARDED' ? "Ticket $code marked as boarded." : "Boarding undone for ticket $code.");
        }
        sb_redirect($back);
    } catch (Throwable $e) {
        sb_flash('err', $e instanceof ApiError ? $e->getMessage() : 'Action failed.');
        sb_redirect($back);
    }
}

$q = isset($_GET['q']) ? trim((string)$_GET['q']) : '';
if ($q !== '') {
    $st = $pdo->prepare("SELECT t.ticket_code, t.status, t.passenger_name, t.passenger_phone, t.travel_date, t.departure_time,
                                t.seat_count, t.bus_class_code, fc.name AS from_city, tc.name AS to_city,
                                b.bus_number, b.plate_number, t.boarded_at, t.expires_at
                         FROM tickets t
                         JOIN buses b ON b.id = t.bus_id
                         JOIN cities fc ON fc.id = t.from_city_id
                         JOIN cities tc ON tc.id = t.to_city_id
                         LEFT JOIN payments p ON p.ticket_id = t.id
                         WHERE t.ticket_code LIKE ? OR t.passenger_name LIKE ? OR t.passenger_phone LIKE ? OR p.reference LIKE ?
                         ORDER BY t.travel_date DESC, t.issued_at DESC LIMIT 50");
    $like = '%' . $q . '%';
    $st->execute([$like, $like, $like, $like]);
    $tickets = $st->fetchAll();
} else {
    $st = $pdo->prepare("SELECT t.ticket_code, t.status, t.passenger_name, t.passenger_phone, t.travel_date, t.departure_time,
                                t.seat_count, t.bus_class_code, fc.name AS from_city, tc.name AS to_city,
                                b.bus_number, b.plate_number, t.boarded_at, t.expires_at
                         FROM tickets t
                         JOIN buses b ON b.id = t.bus_id
                         JOIN cities fc ON fc.id = t.from_city_id
                         JOIN cities tc ON tc.id = t.to_city_id
                         WHERE t.travel_date = ? AND t.status IN ('CONFIRMED','BOARDED')
                         ORDER BY t.departure_time, t.ticket_code LIMIT 200");
    $st->execute([$today]);
    $tickets = $st->fetchAll();
}

$st = $pdo->prepare("SELECT
    SUM(status = 'CONFIRMED') AS confirmed,
    SUM(status = 'BOARDED') AS boarded
    FROM tickets WHERE travel_date = ? AND status IN ('CONFIRMED','BOARDED')");
$st->execute([$today]);
$counts = $st->fetch() ?: ['confirmed' => 0, 'boarded' => 0];

sb_admin_start('Boarding check', 'boarding');
$badge = ['PENDING_PAYMENT' => 'bg-amber-100 text-amber-800', 'CONFIRMED' => 'bg-emerald-100 text-emerald-800', 'BOARDED' => 'bg-sky-100 text-sky-800', 'CANCELLED' => 'bg-red-100 text-red-700', 'EXPIRED' => 'bg-slate-200 text-slate-600'];
$statusLabels = ['PENDING_PAYMENT' => 'Pending payment', 'CONFIRMED' => 'Confirmed', 'BOARDED' => 'Boarded', 'CANCELLED' => 'Cancelled', 'EXPIRED' => 'Expired'];
$inp = 'px-4 py-2.5 rounded-full bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
?>
<div class="grid grid-cols-2 gap-4 max-w-2xl">
  <div class="glass-card p-5"><div class="sb-title text-2xl"><?= (int)$counts['confirmed'] ?></div><div class="text-xs sb-sub">Confirmed tickets today — not boarded yet</div></div>
  <div class="glass-card p-5"><div class="sb-title text-2xl"><?= (int)$counts['boarded'] ?></div><div class="text-xs sb-sub">Passengers boarded today</div></div>
</div>

<form method="get" class="glass-card p-4 sm:p-5 flex flex-wrap items-center gap-3">
  <label class="sr-only" for="board-q">Search ticket</label>
  <input id="board-q" type="search" name="q" value="<?= sb_h($q) ?>" placeholder="Ticket code, reference number, passenger name or phone…" class="<?= $inp ?> flex-1 min-w-[220px]">
  <button class="px-6 py-2.5 rounded-full bg-emerald-900 text-white text-sm font-extrabold">Check ticket</button>
  <a href="boarding.php" class="px-4 py-2.5 rounded-full bg-white/80 text-sm font-extrabold">Today's list</a>
</form>

<div class="glass-card overflow-hidden">
  <div class="px-5 pt-5"><h2 class="sb-title text-xl"><?= $q !== '' ? 'Search results' : "Today's passengers ($today)" ?></h2>
    <p class="text-xs sb-sub">Only authorized boarding staff can mark a passenger as boarded. Customers cannot change this status.</p></div>
  <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
      <th class="px-5 py-3">Ticket</th><th class="px-3 py-3">Passenger</th><th class="px-3 py-3">Trip</th><th class="px-3 py-3">Seats</th><th class="px-3 py-3">Status</th><th class="px-3 py-3 text-right">Boarding</th>
    </tr></thead>
    <tbody>
    <?php foreach ($tickets as $t): $canToggle = in_array($t['status'], ['CONFIRMED', 'BOARDED'], true); ?>
      <tr class="border-b border-emerald-900/5 hover:bg-white/60 align-top">
        <td class="px-5 py-3 font-extrabold whitespace-nowrap"><?= sb_h($t['ticket_code']) ?><div class="text-xs sb-sub font-semibold"><?= sb_h(preg_replace('/\s*\(.*/', '', $t['bus_number'])) ?> · <?= sb_h($t['plate_number']) ?></div></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($t['passenger_name']) ?><div class="text-xs sb-sub"><?= sb_h($t['passenger_phone']) ?></div></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($t['from_city']) ?> → <?= sb_h($t['to_city']) ?><div class="text-xs sb-sub"><?= sb_h($t['travel_date']) ?> · <?= sb_h($t['departure_time']) ?> · <?= sb_h($t['bus_class_code']) ?></div></td>
        <td class="px-3 py-3 font-extrabold"><?= (int)$t['seat_count'] ?></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $badge[$t['status']] ?>"><?= sb_h($statusLabels[$t['status']]) ?></span>
          <?php if ($t['boarded_at']): ?><div class="text-xs sb-sub mt-1"><?= sb_h(gmdate('H:i', strtotime($t['boarded_at'] . ' UTC'))) ?> UTC</div><?php endif; ?>
        </td>
        <td class="px-3 py-3 text-right whitespace-nowrap">
          <?php if ($canToggle): ?>
            <form method="post" class="inline">
              <?= sb_csrf_field() ?><input type="hidden" name="_op" value="toggle"><input type="hidden" name="ticket_code" value="<?= sb_h($t['ticket_code']) ?>"><input type="hidden" name="q" value="<?= sb_h($q) ?>">
              <button class="px-5 py-2.5 rounded-full text-sm font-extrabold <?= $t['status'] === 'BOARDED' ? 'bg-slate-100 text-slate-700' : 'bg-sky-600 text-white hover:bg-sky-700' ?>">
                <?= $t['status'] === 'BOARDED' ? 'Undo boarding' : 'Mark boarded' ?>
              </button>
            </form>
          <?php else: ?>
            <span class="text-xs sb-sub font-bold">Not boardable</span>
          <?php endif; ?>
        </td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$tickets): ?><tr><td colspan="6" class="px-5 py-10 text-center sb-sub font-bold"><?= $q !== '' ? 'No ticket matches this search.' : 'No confirmed tickets for today yet.' ?></td></tr><?php endif; ?>
    </tbody>
  </table></div>
</div>
<?php sb_admin_end();
