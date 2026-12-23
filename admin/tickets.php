<?php
/**
 * Admin: manage every booking.
 *   tickets.php            list + search + filter
 *   tickets.php?id=CODE    detail page (edit passenger, change status, delete)
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('tickets_view');
$pdo = db();
sb_expire_unpaid();
$statusLabels = ['PENDING_PAYMENT' => 'Pending payment', 'CONFIRMED' => 'Confirmed', 'BOARDED' => 'Boarded', 'CANCELLED' => 'Cancelled', 'EXPIRED' => 'Expired'];
$badge = ['PENDING_PAYMENT' => 'bg-amber-100 text-amber-800', 'CONFIRMED' => 'bg-emerald-100 text-emerald-800', 'BOARDED' => 'bg-sky-100 text-sky-800', 'CANCELLED' => 'bg-red-100 text-red-700', 'EXPIRED' => 'bg-slate-200 text-slate-600'];
$code = isset($_GET['id']) ? strtoupper(trim((string)$_GET['id'])) : '';

/* ------------------------------ POST actions ------------------------------ */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    $op   = isset($_POST['_op']) ? (string)$_POST['_op'] : '';
    $tc   = strtoupper(trim(isset($_POST['_code']) ? (string)$_POST['_code'] : ''));
    $st   = $pdo->prepare('SELECT id, status, owner_token FROM tickets WHERE ticket_code = ?');
    $st->execute([$tc]);
    $row  = $st->fetch();
    if (!$row) { sb_flash('err', 'Ticket not found.'); sb_redirect('tickets.php'); }
    $back = 'tickets.php?id=' . urlencode($tc);

    try {
        if (in_array($op, ['delete', 'details'], true) && !sb_admin_can('tickets_manage')) {
            throw new ApiError('Your role cannot edit or delete bookings.', 403);
        }
        if ($op === 'delete') {
            $pdo->prepare('DELETE FROM tickets WHERE id = ?')->execute([(int)$row['id']]);
            sb_flash('ok', "Ticket $tc deleted and its seats were released.");
            sb_redirect('tickets.php');
        }
        if ($op === 'details') {
            $name  = sb_str(isset($_POST['passenger_name']) ? $_POST['passenger_name'] : '', 120);
            $phone = sb_str(isset($_POST['passenger_phone']) ? $_POST['passenger_phone'] : '', 40);
            $mail  = sb_str(isset($_POST['passenger_email']) ? $_POST['passenger_email'] : '', 150);
            $emg   = sb_str(isset($_POST['emergency_contact']) ? $_POST['emergency_contact'] : '', 40);
            $gnd   = sb_str(isset($_POST['gender']) ? $_POST['gender'] : '', 20) ?: 'Unspecified';
            $meal  = sb_str(isset($_POST['meal_preference']) ? $_POST['meal_preference'] : '', 120);
            $asst  = sb_str(isset($_POST['assistance']) ? $_POST['assistance'] : '', 120) ?: 'None';
            if ($name === '' || $phone === '') { sb_flash('err', 'Passenger name and phone are required.'); sb_redirect($back); }
            if (!sb_valid_name($name)) { sb_flash('err', 'Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).'); sb_redirect($back); }
            if (!sb_valid_phone($phone)) { sb_flash('err', 'Phone number must have 7 to 15 digits, for example 0911 22 33 44.'); sb_redirect($back); }
            if ($mail !== '' && !sb_valid_email($mail)) { sb_flash('err', 'Please enter a valid email address.'); sb_redirect($back); }
            if ($emg !== '' && !sb_valid_phone($emg)) { sb_flash('err', 'Emergency contact must be a valid phone number.'); sb_redirect($back); }
            if (!in_array($gnd, ['Unspecified', 'Female', 'Male'], true)) { sb_flash('err', 'Please choose a valid gender.'); sb_redirect($back); }
            if ($meal !== '' && !sb_valid_plain_text($meal, 120)) { sb_flash('err', 'Meal preference has invalid characters.'); sb_redirect($back); }
            if (!sb_valid_plain_text($asst, 120)) { sb_flash('err', 'Assistance field has invalid characters.'); sb_redirect($back); }
            $pdo->prepare('UPDATE tickets SET passenger_name = ?, passenger_phone = ?, passenger_email = ?, emergency_contact = ?, gender = ?, meal_preference = ?, assistance = ? WHERE id = ?')
                ->execute([$name, $phone, $mail, $emg, $gnd, $meal, $asst, (int)$row['id']]);
            sb_log_event($row['id'], 'EDITED', 'Passenger details edited by ' . sb_admin_user()['username']);
            sb_flash('ok', 'Passenger details saved.');
            sb_redirect($back);
        }
        if ($op === 'status') {
            $new = isset($_POST['status']) ? (string)$_POST['status'] : '';
            if (!in_array($new, ['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED'], true)) { sb_flash('err', 'Invalid status.'); sb_redirect($back); }
            // Administrators have full access: any status, including re-activating a cancelled ticket.
            if (sb_admin_role() === 'ADMIN') {
                sb_admin_set_ticket_status($tc, $new, sb_admin_user()['username']);
                sb_flash('ok', 'Status changed to ' . $statusLabels[$new] . '.');
                sb_redirect($back);
            }
            $isBoardingChange = ($new === 'BOARDED' || ($row['status'] === 'BOARDED' && $new === 'CONFIRMED'));
            $isPaymentConfirm = ($new === 'CONFIRMED' && $row['status'] === 'PENDING_PAYMENT');
            if ($isBoardingChange && !sb_admin_can('boarding')) {
                throw new ApiError('Only boarding staff can change boarding status.', 403);
            }
            if ($isPaymentConfirm && !sb_admin_can('payments_review')) {
                throw new ApiError('Only payment staff can confirm payments.', 403);
            }
            if (!$isBoardingChange && !$isPaymentConfirm && !sb_admin_can('tickets_manage')) {
                throw new ApiError('Your role cannot change booking status.', 403);
            }
            if (in_array($row['status'], ['CANCELLED', 'EXPIRED'], true) && $new !== $row['status']) {
                sb_flash('err', 'A cancelled or expired ticket cannot be re-activated (its seats may already be sold). Create a new booking instead.');
                sb_redirect($back);
            }
            if ($new === 'CANCELLED' && $row['status'] !== 'CANCELLED') {
                sb_cancel($tc, $row['owner_token']);                       // frees seats; refund only when the payment was confirmed
                sb_flash('ok', 'Ticket cancelled. Seats are released. Paid fares get the 90 % refund; unpaid bookings need no refund.');
            } elseif ($new === 'CONFIRMED' && $row['status'] === 'PENDING_PAYMENT') {
                sb_confirm_payment((int)$row['id']);
                sb_flash('ok', 'Payment confirmed and ticket confirmed.');
            } elseif ($new !== $row['status']) {
                $pdo->prepare('UPDATE tickets SET status = ?, boarded_at = ? WHERE id = ?')
                    ->execute([$new, $new === 'BOARDED' ? gmdate('Y-m-d H:i:s') : null, (int)$row['id']]);
                sb_log_event($row['id'], $new, 'Status set by ' . sb_admin_user()['username']);
                sb_flash('ok', "Status changed to $new.");
            }
            sb_redirect($back);
        }
    } catch (Throwable $e) {
        $msg = $e instanceof ApiError ? $e->getMessage() : 'Action failed. Please try again.';
        sb_flash('err', $msg . (!empty(sb_config()['debug']) ? ' [' . $e->getMessage() . ']' : ''));
        sb_redirect($back);
    }
    sb_redirect('tickets.php');
}

/* ------------------------------ detail page ------------------------------ */
if ($code !== '') {
    $t = sb_get_ticket($code);
    if (!$t) { sb_flash('err', 'Ticket not found.'); sb_redirect('tickets.php'); }
    $pay = $pdo->prepare('SELECT status, amount_etb, refund_etb, paid_at, refunded_at, reference FROM payments WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_code = ?)');
    $pay->execute([$code]);
    $pay = $pay->fetch();
    $ev = $pdo->prepare('SELECT event_type, details, created_at FROM ticket_events WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_code = ?) ORDER BY id DESC');
    $ev->execute([$code]);
    $events = $ev->fetchAll();
    $p = $t['passenger'];
    $inp = 'w-full px-4 py-2.5 rounded-2xl bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
    $canManage = sb_admin_can('tickets_manage');
    if (sb_admin_role() === 'ADMIN') {
        // Full access: the administrator can set any status at any time.
        $allowedStatuses = ['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED'];
        $canChangeStatus = true;
    } else {
        $allowedStatuses = [];
        foreach (['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED'] as $s) {
            $allowed = false;
            if ($s === $t['status']) {
                $allowed = true;
            } elseif (in_array($t['status'], ['CANCELLED', 'EXPIRED'], true)) {
                $allowed = false;
            } elseif ($s === 'CANCELLED') {
                $allowed = $canManage;
            } elseif ($s === 'CONFIRMED' && $t['status'] === 'PENDING_PAYMENT') {
                $allowed = sb_admin_can('payments_review');
            } elseif ($s === 'BOARDED' || ($t['status'] === 'BOARDED' && $s === 'CONFIRMED')) {
                $allowed = sb_admin_can('boarding');
            } else {
                $allowed = $canManage;
            }
            if ($allowed) {
                $allowedStatuses[] = $s;
            }
        }
        $canChangeStatus = $t['status'] !== 'EXPIRED' && count($allowedStatuses) > 1;
    }

    sb_admin_start('Ticket ' . $code, 'tickets');
    ?>
    <a href="tickets.php" class="inline-flex items-center gap-2 font-extrabold text-sm underline">← All tickets</a>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <div class="glass-card p-6 space-y-4">
        <div class="flex items-center justify-between"><h2 class="sb-title text-xl">Trip</h2>
          <span class="px-3 py-1 rounded-full text-xs font-extrabold <?= $badge[$t['status']] ?>"><?= sb_h($statusLabels[$t['status']]) ?></span></div>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <?php foreach ([
              'Route' => $t['from'] . ' → ' . $t['to'], 'Trip type' => $t['tripType'],
              'Travel date' => $t['travelDate'], 'Return date' => $t['returnDate'] ?: '—',
              'Departure' => $t['departureTime'], 'Arrival' => $t['arrivalTime'],
              'Bus' => $t['busNumber'], 'Plate' => $t['plateNumber'], 'Driver' => $t['driverName'], 'Class' => $t['busClass'],
              'Seats' => implode(', ', $t['seats']), 'Distance' => $t['distanceKm'] . ' km',
              'Payment' => $t['paymentMethod'] . ' · ' . $t['paymentAccount'], 'Promo' => $t['promoCode'] ?: '—',
              'Total' => number_format($t['totalPrice']) . ' ETB', 'Discount' => number_format($t['breakdown']['discountAmount']) . ' ETB',
              'Booking reference' => $t['ticketId'], 'Trip record' => $t['tripId'] ? ('#' . $t['tripId']) : '—',
              'Unpaid expires (UTC)' => $t['expiresAt'] ? gmdate('Y-m-d H:i', strtotime($t['expiresAt'])) : '—',
              'Issued (UTC)' => $t['issuedAt'],
              'Review' => isset($t['review']) ? $t['review']['rating'] . '/5 — ' . $t['review']['comment'] : '—',
          ] as $k => $v): ?>
            <div><dt class="text-xs sb-sub font-bold"><?= sb_h($k) ?></dt><dd class="font-extrabold break-words"><?= sb_h($v) ?></dd></div>
          <?php endforeach; ?>
        </dl>
        <?php if ($pay): ?>
          <div class="p-4 rounded-2xl bg-white/70 border border-emerald-900/10 text-sm font-bold space-y-1">
            <div>Payment: <?= sb_h($pay['status']) ?> · <?= sb_h(number_format((int)$pay['amount_etb'])) ?> ETB<?= $pay['status'] === 'REFUNDED' ? ' — refunded ' . sb_h(number_format((int)$pay['refund_etb'])) . ' ETB' : '' ?></div>
            <div>Payment reference: <span class="font-mono text-base"><?= $pay['reference'] ? sb_h($pay['reference']) : 'not given' ?></span></div>
            <?php if ($t['status'] === 'PENDING_PAYMENT' && !empty($t['expiresAt'])): ?><div class="text-amber-700">Unpaid booking expires at <?= sb_h(gmdate('Y-m-d H:i', strtotime($t['expiresAt']))) ?> UTC</div><?php endif; ?>
          </div>
        <?php endif; ?>
      </div>

      <div class="space-y-5">
        <?php if ($canManage): ?>
        <form method="post" class="glass-card p-6 space-y-3">
          <?= sb_csrf_field() ?><input type="hidden" name="_op" value="details"><input type="hidden" name="_code" value="<?= sb_h($code) ?>">
          <h2 class="sb-title text-xl">Edit passenger</h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="text-xs font-extrabold pl-1">Full name *</label><input name="passenger_name" required maxlength="120" pattern="[A-Za-z '.-]{2,120}" title="Letters, spaces, apostrophes, hyphens and dots only" value="<?= sb_h($p['fullName']) ?>" class="<?= $inp ?>"></div>
            <div><label class="text-xs font-extrabold pl-1">Phone *</label><input name="passenger_phone" type="tel" required maxlength="40" pattern="\+?[0-9 ()\-]{7,40}" title="7 to 15 digits. Spaces, +, - and brackets are allowed" value="<?= sb_h($p['phone']) ?>" class="<?= $inp ?>"></div>
            <div><label class="text-xs font-extrabold pl-1">Email</label><input name="passenger_email" type="email" maxlength="150" value="<?= sb_h($p['email']) ?>" class="<?= $inp ?>"></div>
            <div><label class="text-xs font-extrabold pl-1">Emergency contact</label><input name="emergency_contact" type="tel" maxlength="40" pattern="\+?[0-9 ()\-]{7,40}" title="7 to 15 digits. Spaces, +, - and brackets are allowed" value="<?= sb_h($p['emergencyContact']) ?>" class="<?= $inp ?>"></div>
            <div><label class="text-xs font-extrabold pl-1">Gender</label><select name="gender" class="<?= $inp ?>">
              <?php foreach (['Unspecified', 'Female', 'Male'] as $g): ?><option <?= $p['gender'] === $g ? 'selected' : '' ?>><?= $g ?></option><?php endforeach; ?></select></div>
            <div><label class="text-xs font-extrabold pl-1">Meal</label><input name="meal_preference" maxlength="120" value="<?= sb_h($p['meal']) ?>" class="<?= $inp ?>"></div>
            <div class="sm:col-span-2"><label class="text-xs font-extrabold pl-1">Assistance</label><input name="assistance" maxlength="120" value="<?= sb_h($p['assistance']) ?>" class="<?= $inp ?>"></div>
          </div>
          <button class="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white font-extrabold shadow-lg">Save passenger</button>
        </form>
        <?php endif; ?>

        <?php if ($canChangeStatus): ?>
        <form method="post" class="glass-card p-6 space-y-3">
          <?= sb_csrf_field() ?><input type="hidden" name="_op" value="status"><input type="hidden" name="_code" value="<?= sb_h($code) ?>">
          <h2 class="sb-title text-xl">Change status</h2>
          <div class="flex flex-wrap items-center gap-3">
            <select name="status" class="<?= $inp ?> max-w-[240px]">
                            <?php foreach ($allowedStatuses as $s): ?><option value="<?= sb_h($s) ?>" <?= $s === $t['status'] ? 'selected' : '' ?>><?= sb_h($statusLabels[$s]) ?></option><?php endforeach; ?></select>
            <button class="px-6 py-2.5 rounded-full bg-emerald-900 text-white font-extrabold">Update</button>
          </div>
          <p class="text-xs sb-sub font-bold">Cancelling releases the seats. Confirmed payments get a 90 % refund. A cancelled ticket can be re-activated when its seats are still free. Unpaid bookings expire after 30 minutes.</p>
        </form>
        <?php elseif ($t['status'] === 'EXPIRED'): ?>
          <div class="glass-card p-6"><h2 class="sb-title text-xl">Status</h2><p class="text-sm sb-sub font-bold mt-1">This unpaid booking expired. Its seats were released automatically. Create a new booking for the customer.</p></div>
        <?php else: ?>
          <div class="glass-card p-6"><h2 class="sb-title text-xl">Status</h2><p class="text-sm sb-sub font-bold mt-1">Your role (<?= sb_h(sb_admin_role_label(sb_admin_role())) ?>) can view this ticket but cannot change its status.</p></div>
        <?php endif; ?>

        <?php if ($canManage): ?>
        <form method="post" onsubmit="return confirm('Delete this ticket permanently?')" class="glass-card p-6 flex items-center justify-between gap-3">
          <?= sb_csrf_field() ?><input type="hidden" name="_op" value="delete"><input type="hidden" name="_code" value="<?= sb_h($code) ?>">
          <div><h2 class="sb-title text-xl">Delete ticket</h2><p class="text-xs sb-sub font-bold">Removes the booking, payment, review and history.</p></div>
          <button class="px-6 py-2.5 rounded-full bg-red-50 text-red-600 font-extrabold hover:bg-red-100">Delete</button>
        </form>
        <?php endif; ?>
      </div>
    </div>

    <div class="glass-card p-6">
      <h2 class="sb-title text-xl mb-3">History</h2>
      <ul class="space-y-2 text-sm">
        <?php foreach ($events as $e): ?>
          <li class="flex flex-wrap items-center gap-3"><span class="sb-chip"><?= sb_h($e['event_type']) ?></span><span class="font-semibold"><?= sb_h($e['details']) ?></span><span class="sb-sub text-xs font-bold ml-auto"><?= sb_h($e['created_at']) ?> UTC</span></li>
        <?php endforeach; ?>
      </ul>
    </div>
    <?php
    sb_admin_end();
    exit;
}

/* ---------------------------------- list ---------------------------------- */
$q      = isset($_GET['q']) ? trim((string)$_GET['q']) : '';
$status = isset($_GET['status']) ? (string)$_GET['status'] : '';
$date   = isset($_GET['date']) && sb_valid_date($_GET['date']) ? (string)$_GET['date'] : '';
$where = []; $params = [];
if ($q !== '') {
    $where[] = '(ticket_code LIKE ? OR passenger_name LIKE ? OR passenger_phone LIKE ? OR payment_reference LIKE ? OR from_city LIKE ? OR to_city LIKE ? OR bus_number LIKE ? OR driver_name LIKE ? OR status LIKE ? OR travel_date LIKE ? OR bus_class_code LIKE ? OR payment_method_code LIKE ?)';
    for ($i = 0; $i < 12; $i++) { $params[] = '%' . $q . '%'; }
}
if (in_array($status, ['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED', 'EXPIRED'], true)) { $where[] = 'status = ?'; $params[] = $status; }
if ($date !== '') { $where[] = 'travel_date = ?'; $params[] = $date; }
$sql = 'SELECT ticket_code, status, passenger_name, passenger_phone, from_city, to_city, travel_date, bus_number, seat_count, total_price, issued_at, payment_reference, payment_status FROM v_ticket_report'
     . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY issued_at DESC LIMIT 300';
$st = $pdo->prepare($sql);
$st->execute($params);
$rows = $st->fetchAll();

sb_admin_start('Tickets', 'tickets');
$inp = 'px-4 py-2.5 rounded-full bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
?>
<form method="get" class="glass-card p-4 sm:p-5 flex flex-wrap items-center gap-3" id="ticket-filter-form">
  <input type="search" name="q" value="<?= sb_h($q) ?>" placeholder="Search ticket number, reference number, passenger name, phone, city, bus or driver…" class="<?= $inp ?> flex-1 min-w-[220px]">
  <select name="status" class="<?= $inp ?>" onchange="this.form.submit()"><option value="">All statuses</option>
    <?php foreach ($statusLabels as $s => $lbl): ?><option value="<?= sb_h($s) ?>" <?= $status === $s ? 'selected' : '' ?>><?= sb_h($lbl) ?></option><?php endforeach; ?></select>
  <input type="date" name="date" value="<?= sb_h($date) ?>" class="<?= $inp ?>" title="Travel date" onchange="this.form.submit()">
  <button class="px-6 py-2.5 rounded-full bg-emerald-900 text-white text-sm font-extrabold">Filter</button>
  <a href="tickets.php" class="px-4 py-2.5 rounded-full bg-white/80 text-sm font-extrabold">Reset</a>
  <?php if (sb_admin_can('tickets_manage')): ?><a href="../" target="_blank" rel="noopener" class="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white text-sm font-extrabold">New booking on website →</a><?php endif; ?>
</form>
<div class="glass-card overflow-hidden">
  <div class="overflow-x-auto"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
      <th class="px-5 py-3">Ticket</th><th class="px-3 py-3">Passenger</th><th class="px-3 py-3">Route</th><th class="px-3 py-3">Travel</th>
      <th class="px-3 py-3">Bus</th><th class="px-3 py-3">Seats</th><th class="px-3 py-3">Total</th><th class="px-3 py-3">Status</th><th class="px-3 py-3 text-right sticky right-0 bg-[#f1fcef]">Actions</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $r): ?>
      <tr class="border-b border-emerald-900/5 hover:bg-white/60">
        <td class="px-5 py-3 font-extrabold whitespace-nowrap"><?= sb_h($r['ticket_code']) ?><div class="text-xs sb-sub font-mono">Ref: <?= $r['payment_reference'] ? sb_h($r['payment_reference']) : 'not given' ?></div></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($r['passenger_name']) ?><div class="text-xs sb-sub"><?= sb_h($r['passenger_phone']) ?></div></td>
        <td class="px-3 py-3 font-semibold whitespace-nowrap"><?= sb_h($r['from_city']) ?> → <?= sb_h($r['to_city']) ?></td>
        <td class="px-3 py-3 font-semibold whitespace-nowrap"><?= sb_h($r['travel_date']) ?></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h(preg_replace('/\s*\(.*/', '', $r['bus_number'])) ?></td>
        <td class="px-3 py-3 font-semibold"><?= (int)$r['seat_count'] ?></td>
        <td class="px-3 py-3 font-extrabold whitespace-nowrap"><?= sb_h(number_format((int)$r['total_price'])) ?></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $badge[$r['status']] ?>"><?= sb_h($statusLabels[$r['status']]) ?></span></td>
        <td class="px-3 py-3 text-right whitespace-nowrap sticky right-0 bg-[#f1fcef]">
          <a href="tickets.php?id=<?= urlencode($r['ticket_code']) ?>" class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white shadow-sm font-extrabold text-xs hover:bg-emerald-50"><i data-lucide="eye" class="w-3.5 h-3.5"></i> Open</a>
          <?php if (sb_admin_can('tickets_manage')): ?>
          <form method="post" class="inline" onsubmit="return confirm('Delete this ticket permanently?')">
            <?= sb_csrf_field() ?><input type="hidden" name="_op" value="delete"><input type="hidden" name="_code" value="<?= sb_h($r['ticket_code']) ?>">
            <button class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-red-50 text-red-600 font-extrabold text-xs hover:bg-red-100"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Delete</button>
          </form>
          <?php endif; ?>
        </td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$rows): ?><tr><td colspan="9" class="px-5 py-10 text-center sb-sub font-bold">No tickets match.</td></tr><?php endif; ?>
    </tbody></table></div>
  <div class="px-5 py-3 text-xs sb-sub font-bold"><?= count($rows) ?> ticket(s) shown (newest first, max 300)</div>
</div>
<?php sb_admin_end();
