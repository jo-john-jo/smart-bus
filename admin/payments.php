<?php
/**
 * Admin: payment references.
 * Payment staff review the reference the customer entered and confirm or reject the payment.
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('payments_review');
$pdo = db();
sb_expire_unpaid();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    if (!sb_admin_can('payments_review')) {
        http_response_code(403);
        exit('Your role does not allow payment review.');
    }
    $op = isset($_POST['_op']) ? (string)$_POST['_op'] : '';
    $ticketId = isset($_POST['ticket_id']) ? (int)$_POST['ticket_id'] : 0;
    $backRaw = isset($_POST['back']) ? (string)$_POST['back'] : '';
    $back = 'payments.php' . ($backRaw !== '' && preg_match('/^[A-Za-z0-9_=&%.,+\-]+$/', $backRaw) ? '?' . $backRaw : '');
    try {
        if ($op === 'confirm') {
            $done = sb_confirm_payment($ticketId);
            sb_flash('ok', $done ? 'Payment confirmed and ticket marked as CONFIRMED.' : 'This booking was not waiting for payment.');
        } elseif ($op === 'reject') {
            sb_void_payment($ticketId, 'Payment reference rejected by ' . sb_admin_user()['username']);
            sb_flash('ok', 'Payment rejected. The unpaid booking was cancelled and its seats were released.');
        }
        sb_redirect($back);
    } catch (Throwable $e) {
        sb_flash('err', $e instanceof ApiError ? $e->getMessage() : 'Action failed.');
        sb_redirect($back);
    }
}

$status = isset($_GET['status']) ? (string)$_GET['status'] : 'PENDING';
$q = isset($_GET['q']) ? trim((string)$_GET['q']) : '';
$where = [];
$params = [];
if (in_array($status, ['PENDING', 'PAID', 'REFUNDED', 'VOID'], true)) {
    $where[] = 'p.status = ?';
    $params[] = $status;
}
if ($q !== '') {
    $where[] = '(t.ticket_code LIKE ? OR t.passenger_name LIKE ? OR t.passenger_phone LIKE ? OR p.reference LIKE ? OR p.account LIKE ? OR CAST(p.id AS CHAR) LIKE ?)';
    for ($i = 0; $i < 6; $i++) {
        $params[] = '%' . $q . '%';
    }
}
$sql = "SELECT p.id, p.status AS pay_status, p.amount_etb, p.refund_etb, p.reference, p.account, p.method_code,
               p.paid_at, p.refunded_at, t.id AS ticket_id, t.ticket_code, t.status AS ticket_status,
               t.passenger_name, t.passenger_phone, t.travel_date, t.departure_time, t.expires_at,
               fc.name AS from_city, tc.name AS to_city, m.name AS method_name
        FROM payments p
        JOIN tickets t ON t.id = p.ticket_id
        JOIN cities fc ON fc.id = t.from_city_id
        JOIN cities tc ON tc.id = t.to_city_id
        JOIN payment_methods m ON m.code = p.method_code
        " . ($where ? 'WHERE ' . implode(' AND ', $where) : '') . "
        ORDER BY (p.status = 'PENDING') DESC, p.id DESC LIMIT 300";
$st = $pdo->prepare($sql);
$st->execute($params);
$rows = $st->fetchAll();

$pendingCount = (int)$pdo->query("SELECT COUNT(*) FROM payments WHERE status = 'PENDING'")->fetchColumn();
$paidTotal = (int)$pdo->query("SELECT COALESCE(SUM(amount_etb),0) FROM payments WHERE status = 'PAID'")->fetchColumn();

sb_admin_start('Payments', 'payments');
$payBadge = ['PENDING' => 'bg-amber-100 text-amber-800', 'PAID' => 'bg-emerald-100 text-emerald-800', 'REFUNDED' => 'bg-sky-100 text-sky-800', 'VOID' => 'bg-slate-200 text-slate-600'];
$tkBadge = ['PENDING_PAYMENT' => 'bg-amber-100 text-amber-800', 'CONFIRMED' => 'bg-emerald-100 text-emerald-800', 'BOARDED' => 'bg-sky-100 text-sky-800', 'CANCELLED' => 'bg-red-100 text-red-700', 'EXPIRED' => 'bg-slate-200 text-slate-600'];
$inp = 'px-4 py-2.5 rounded-full bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
$back = http_build_query(['status' => $status, 'q' => $q]);
?>
<div class="grid grid-cols-2 gap-4 max-w-2xl">
  <div class="glass-card p-5"><div class="sb-title text-2xl"><?= $pendingCount ?></div><div class="text-xs sb-sub">Payments waiting for review</div></div>
  <div class="glass-card p-5"><div class="sb-title text-2xl"><?= sb_h(number_format($paidTotal)) ?> ETB</div><div class="text-xs sb-sub">Confirmed payments (all time)</div></div>
</div>

<form method="get" class="glass-card p-4 sm:p-5 flex flex-wrap items-center gap-3">
  <input type="search" name="q" value="<?= sb_h($q) ?>" placeholder="Search ticket number, reference number, reference ID, passenger name or phone…" class="<?= $inp ?> flex-1 min-w-[220px]">
  <select name="status" class="<?= $inp ?>" onchange="this.form.submit()">
    <option value="">All payment statuses</option>
    <?php foreach (['PENDING' => 'Pending review', 'PAID' => 'Paid (confirmed)', 'REFUNDED' => 'Refunded', 'VOID' => 'Void (unpaid cancelled/expired)'] as $k => $lbl): ?>
      <option value="<?= sb_h($k) ?>" <?= $status === $k ? 'selected' : '' ?>><?= sb_h($lbl) ?></option>
    <?php endforeach; ?>
  </select>
  <button class="px-6 py-2.5 rounded-full bg-emerald-900 text-white text-sm font-extrabold">Filter</button>
</form>

<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
      <th class="px-5 py-3">Ticket</th><th class="px-3 py-3">Passenger</th><th class="px-3 py-3">Method / account</th><th class="px-3 py-3">Reference</th><th class="px-3 py-3">Reference ID</th><th class="px-3 py-3">Amount</th><th class="px-3 py-3">Payment</th><th class="px-3 py-3">Booking</th><th class="px-3 py-3 text-right">Review</th>
    </tr></thead>
    <tbody>
    <?php foreach ($rows as $r): $canReview = $r['pay_status'] === 'PENDING' && $r['ticket_status'] === 'PENDING_PAYMENT'; ?>
      <tr class="border-b border-emerald-900/5 hover:bg-white/60 align-top">
        <td class="px-5 py-3 font-extrabold whitespace-nowrap"><a class="underline" href="tickets.php?id=<?= urlencode($r['ticket_code']) ?>"><?= sb_h($r['ticket_code']) ?></a><div class="text-xs sb-sub font-semibold"><?= sb_h($r['from_city']) ?> → <?= sb_h($r['to_city']) ?></div></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($r['passenger_name']) ?><div class="text-xs sb-sub"><?= sb_h($r['passenger_phone']) ?></div></td>
        <td class="px-3 py-3 font-semibold"><?= sb_h($r['method_name']) ?><div class="text-xs sb-sub font-mono"><?= sb_h($r['account']) ?></div></td>
        <td class="px-3 py-3 font-mono font-extrabold text-base"><?= $r['reference'] ? sb_h($r['reference']) : '<span class="text-red-600 text-xs">not given</span>' ?></td>
        <td class="px-3 py-3 font-mono font-bold">PV-<?= (int)$r['id'] ?></td>
        <td class="px-3 py-3 font-extrabold whitespace-nowrap"><?= sb_h(number_format((int)$r['amount_etb'])) ?> ETB<?= (int)$r['refund_etb'] > 0 ? '<div class="text-xs sb-sub">refund ' . sb_h(number_format((int)$r['refund_etb'])) . '</div>' : '' ?></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $payBadge[$r['pay_status']] ?>"><?= sb_h($r['pay_status']) ?></span></td>
        <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= $tkBadge[$r['ticket_status']] ?>"><?= sb_h($r['ticket_status']) ?></span>
          <?php if ($r['ticket_status'] === 'PENDING_PAYMENT' && !empty($r['expires_at'])): ?><div class="text-xs sb-sub mt-1">expires <?= sb_h(gmdate('H:i', strtotime($r['expires_at'] . ' UTC'))) ?> UTC</div><?php endif; ?>
        </td>
        <td class="px-3 py-3 text-right whitespace-nowrap">
          <?php if ($canReview): ?>
            <form method="post" class="inline">
              <?= sb_csrf_field() ?><input type="hidden" name="_op" value="confirm"><input type="hidden" name="ticket_id" value="<?= (int)$r['ticket_id'] ?>"><input type="hidden" name="back" value="<?= sb_h($back) ?>">
              <button class="px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-700">Confirm payment</button>
            </form>
            <form method="post" class="inline" onsubmit="return confirm('Reject this payment and cancel the unpaid booking?')">
              <?= sb_csrf_field() ?><input type="hidden" name="_op" value="reject"><input type="hidden" name="ticket_id" value="<?= (int)$r['ticket_id'] ?>"><input type="hidden" name="back" value="<?= sb_h($back) ?>">
              <button class="px-4 py-2 rounded-full bg-red-50 text-red-600 text-xs font-extrabold hover:bg-red-100">Reject</button>
            </form>
          <?php else: ?>
            <span class="text-xs sb-sub font-bold">No action needed</span>
          <?php endif; ?>
        </td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$rows): ?><tr><td colspan="9" class="px-5 py-10 text-center sb-sub font-bold">No payments match this filter.</td></tr><?php endif; ?>
    </tbody>
  </table></div>
  <div class="px-5 py-3 text-xs sb-sub font-bold"><?= count($rows) ?> payment(s) shown</div>
</div>
<?php sb_admin_end();
