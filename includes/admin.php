<?php
/**
 * Admin panel core: login/session, CSRF, flash messages and the shared page layout.
 */
require_once __DIR__ . '/tickets.php';

function sb_h($v)
{
    return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');
}

/* ---------------------------- authentication ---------------------------- */

function sb_admin_ensure_default()
{
    sb_schema_upgrade();
    $n = (int)db()->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
    if ($n === 0) {
        db()->prepare("INSERT INTO admin_users (username, password_hash, full_name, role, must_change_password) VALUES (?, ?, ?, 'ADMIN', 1)")
            ->execute(['admin', password_hash('admin123', PASSWORD_DEFAULT), 'Administrator']);
        return true;
    }
    return false;
}

function sb_admin_user()
{
    return isset($_SESSION['sb_admin']) ? $_SESSION['sb_admin'] : null;
}

/** Role definitions and what each role is allowed to do. */
function sb_admin_roles()
{
    return [
        'ADMIN' => [
            'label' => 'Administrator',
            'desc'  => 'Full access to the system.',
            'perms' => ['*'],
        ],
        'BOOKING_STAFF' => [
            'label' => 'Booking staff',
            'desc'  => 'Create, view, edit and cancel bookings.',
            'perms' => ['dashboard', 'tickets_view', 'tickets_manage'],
        ],
        'PAYMENT_STAFF' => [
            'label' => 'Payment staff',
            'desc'  => 'Review payment references and confirm payments.',
            'perms' => ['dashboard', 'tickets_view', 'payments_review'],
        ],
        'BOARDING_STAFF' => [
            'label' => 'Boarding staff',
            'desc'  => 'Verify tickets and mark passengers as boarded.',
            'perms' => ['dashboard', 'boarding'],
        ],
        'BOARDING_OFFICER' => [
            'label' => 'Boarding officer',
            'desc'  => 'Check passengers at the gate and view today\'s bookings.',
            'perms' => ['dashboard', 'tickets_view', 'boarding'],
        ],
        'FLEET_MANAGER' => [
            'label' => 'Fleet manager',
            'desc'  => 'Manage buses, drivers, availability and maintenance.',
            'perms' => ['dashboard', 'fleet'],
        ],
        'SCHEDULE_COORDINATOR' => [
            'label' => 'Schedule coordinator',
            'desc'  => 'Plan routes, schedules and daily trips.',
            'perms' => ['dashboard', 'trips', 'fleet'],
        ],
    ];
}

/** Human-readable names for every permission key. */
function sb_admin_perm_labels()
{
    return [
        'dashboard'       => 'Open dashboard',
        'tickets_view'    => 'View bookings',
        'tickets_manage'  => 'Create, edit and cancel bookings',
        'payments_review' => 'Review payment references and confirm payments',
        'boarding'        => 'Verify tickets and mark passengers as boarded',
        'fleet'           => 'Manage buses and availability',
        'trips'           => 'Manage trips, routes and schedules',
        'sales'           => 'Manage promo codes, extras and payment methods',
        'staff_manage'    => 'Manage staff accounts',
    ];
}

/** Permissions granted by a role, as readable labels. */
function sb_admin_role_perms($role)
{
    $roles = sb_admin_roles();
    if (!isset($roles[$role])) {
        return [];
    }
    if (in_array('*', $roles[$role]['perms'], true)) {
        return ['Full access to the system'];
    }
    $labels = sb_admin_perm_labels();
    $out = [];
    foreach ($roles[$role]['perms'] as $p) {
        $out[] = isset($labels[$p]) ? $labels[$p] : $p;
    }
    return $out;
}

function sb_admin_role()
{
    $u = sb_admin_user();
    if (!$u) {
        return '';
    }
    $role = !empty($u['role']) ? (string)$u['role'] : 'ADMIN';
    $roles = sb_admin_roles();
    return isset($roles[$role]) ? $role : 'ADMIN';
}

function sb_admin_role_label($role)
{
    $roles = sb_admin_roles();
    return isset($roles[$role]) ? $roles[$role]['label'] : 'Guest';
}

function sb_admin_can($perm)
{
    $role = sb_admin_role();
    $roles = sb_admin_roles();
    if (!isset($roles[$role])) {
        return false;
    }
    if ($role === 'ADMIN') {
        return true;
    }
    return in_array($perm, $roles[$role]['perms'], true);
}

/** Reload the logged-in account from the database. Returns false when it is gone or deactivated. */
function sb_admin_refresh_session()
{
    $user = sb_admin_user();
    if (!$user) {
        return false;
    }
    try {
        $st = db()->prepare('SELECT username, full_name, email, role, is_active, must_change_password FROM admin_users WHERE id = ?');
        $st->execute([(int)(isset($user['id']) ? $user['id'] : 0)]);
        $fresh = $st->fetch();
    } catch (Throwable $e) {
        $fresh = null;
    }
    if (!$fresh || (int)$fresh['is_active'] !== 1) {
        return false;
    }
    $_SESSION['sb_admin'] = [
        'id'          => (int)$user['id'],
        'username'    => $fresh['username'],
        'name'        => $fresh['full_name'],
        'email'       => isset($fresh['email']) ? $fresh['email'] : '',
        'role'        => $fresh['role'] ?: 'ADMIN',
        // A quick staff login must not force the Administrator to change the staff password.
        'must_change' => empty($_SESSION['sb_admin_original']) ? (int)$fresh['must_change_password'] : 0,
    ];
    return true;
}

function sb_admin_require($perm = null)
{
    sb_no_cache_headers();
    $evt = isset($GLOBALS['sb_session_event']) ? $GLOBALS['sb_session_event'] : '';
    if ($evt === 'admin_expired' || $evt === 'expired') {
        header('Location: login.php?expired=1');
        exit;
    }
    if ($evt === 'blocked') {
        header('Location: login.php?blocked=1');
        exit;
    }
    $user = sb_admin_user();
    if (!$user) {
        $hasDirectQuery = !empty($_SERVER['QUERY_STRING']) || basename($_SERVER['SCRIPT_NAME']) !== 'index.php';
        header('Location: login.php' . ($hasDirectQuery ? '?blocked=1' : ''));
        exit;
    }
    $last = isset($_SESSION['sb_admin_last_activity']) ? (int)$_SESSION['sb_admin_last_activity'] : 0;
    if ($last > 0 && (time() - $last) > SB_SESSION_TIMEOUT) {
        unset($_SESSION['sb_admin'], $_SESSION['sb_admin_last_activity']);
        sb_reset_session('admin_expired');
        header('Location: login.php?expired=1');
        exit;
    }
    $_SESSION['sb_admin_last_activity'] = time();

    // Re-check the account on every request. Role and active state can change in Staff Management.
    if (!sb_admin_refresh_session()) {
        unset($_SESSION['sb_admin'], $_SESSION['sb_admin_last_activity']);
        sb_reset_session('blocked');
        header('Location: login.php?disabled=1');
        exit;
    }
    $user = sb_admin_user();

    // Force a password change before the admin panel can be used.
    if (!empty($user['must_change']) && basename($_SERVER['SCRIPT_NAME']) !== 'account.php' && basename($_SERVER['SCRIPT_NAME']) !== 'logout.php') {
        header('Location: account.php');
        exit;
    }

    // Role permission check.
    if ($perm !== null && !sb_admin_can($perm)) {
        if (basename($_SERVER['SCRIPT_NAME']) === 'index.php') {
            http_response_code(403);
            exit('Your role does not allow this page.');
        }
        sb_flash('err', 'Your role (' . sb_admin_role_label(sb_admin_role()) . ') does not allow this page.');
        header('Location: index.php');
        exit;
    }
}

function sb_admin_login($username, $password)
{
    sb_schema_upgrade();
    $now = time();
    db()->exec('CREATE TABLE IF NOT EXISTS admin_login_throttle (
        ip VARCHAR(45) NOT NULL PRIMARY KEY,
        fails INT UNSIGNED NOT NULL DEFAULT 0,
        locked_until DATETIME NULL DEFAULT NULL,
        last_at DATETIME NULL DEFAULT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0.0.0.0';
    $ip = substr($ip, 0, 45);

    $st = db()->prepare('SELECT fails, locked_until FROM admin_login_throttle WHERE ip = ?');
    $st->execute([$ip]);
    $thr = $st->fetch();
    if ($thr && $thr['locked_until'] !== null && strtotime($thr['locked_until']) > $now) {
        return 'Too many attempts. Please wait ' . (strtotime($thr['locked_until']) - $now) . ' seconds.';
    }

    $st = db()->prepare('SELECT id, username, password_hash, full_name, email, role, is_active, must_change_password FROM admin_users WHERE username = ?');
    $st->execute([trim($username)]);
    $u = $st->fetch();
    if ($u && (int)$u['is_active'] === 1 && password_verify($password, $u['password_hash'])) {
        session_regenerate_id(true);
        db()->prepare('DELETE FROM admin_login_throttle WHERE ip = ?')->execute([$ip]);
        $_SESSION['sb_admin'] = [
            'id' => (int)$u['id'], 'username' => $u['username'], 'name' => $u['full_name'],
            'email' => isset($u['email']) ? $u['email'] : '',
            'role' => $u['role'] ?: 'ADMIN',
            'must_change' => (int)$u['must_change_password'],
        ];
        $_SESSION['sb_admin_last_activity'] = time();
        $_SESSION['sb_last_activity'] = time();
        db()->prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?')->execute([gmdate('Y-m-d H:i:s'), (int)$u['id']]);
        return true;
    }
    usleep(350000);

    $fails = $thr ? (int)$thr['fails'] + 1 : 1;
    $lockedUntil = null;
    if ($fails >= 5) {
        $lockedUntil = date('Y-m-d H:i:s', $now + 60);
        $fails = 0;
    }
    if ($thr) {
        db()->prepare('UPDATE admin_login_throttle SET fails = ?, locked_until = ?, last_at = ? WHERE ip = ?')
            ->execute([$fails, $lockedUntil, date('Y-m-d H:i:s', $now), $ip]);
    } else {
        db()->prepare('INSERT INTO admin_login_throttle (ip, fails, locked_until, last_at) VALUES (?, ?, ?, ?)')
            ->execute([$ip, $fails, $lockedUntil, date('Y-m-d H:i:s', $now)]);
    }
    return 'Wrong username or password.';
}

/* ------------------------------ CSRF + flash ----------------------------- */

function sb_csrf_field()
{
    return '<input type="hidden" name="_csrf" value="' . sb_h(sb_csrf_token()) . '">';
}

function sb_check_csrf()
{
    $sent = isset($_POST['_csrf']) ? (string)$_POST['_csrf'] : '';
    if ($sent === '' || empty($_SESSION['sb_csrf']) || !hash_equals($_SESSION['sb_csrf'], $sent)) {
        http_response_code(403);
        exit('Security token expired. Go back, reload the page and try again.');
    }
}

function sb_flash($type, $msg)
{
    $_SESSION['sb_flash'] = [$type, $msg];
}

function sb_take_flash()
{
    if (empty($_SESSION['sb_flash'])) {
        return null;
    }
    $f = $_SESSION['sb_flash'];
    unset($_SESSION['sb_flash']);
    return $f;
}

function sb_redirect($url)
{
    header('Location: ' . $url);
    exit;
}

/* ------------------------------- page layout ------------------------------ */

function sb_admin_nav()
{
    return [
        'Overview' => [
            ['index.php', 'Dashboard', 'layout-dashboard', 'dashboard', 'dashboard'],
            ['tickets.php', 'Tickets', 'ticket', 'tickets', 'tickets_view'],
            ['payments.php', 'Payments', 'credit-card', 'payments', 'payments_review'],
            ['boarding.php', 'Boarding check', 'user-check', 'boarding', 'boarding'],
        ],
        'Fleet & network' => [
            ['fleet.php', 'Bus availability', 'bus-front', 'fleet', 'fleet'],
            ['trips.php', 'Trips', 'calendar-clock', 'trips', 'trips'],
            ['crud.php?e=trip_schedules', 'Schedules', 'repeat', 'trip_schedules', 'trips'],
            ['crud.php?e=routes', 'Routes', 'route', 'routes', 'trips'],
            ['crud.php?e=buses', 'Buses', 'bus', 'buses', 'fleet'],
            ['crud.php?e=drivers', 'Drivers', 'users', 'drivers', 'fleet'],
            ['crud.php?e=cities', 'Cities', 'map-pin', 'cities', 'fleet'],
            ['crud.php?e=bus_classes', 'Bus classes', 'layers', 'bus_classes', 'fleet'],
        ],
        'Sales & extras' => [
            ['crud.php?e=promo_codes', 'Promo codes', 'tag', 'promo_codes', 'sales'],
            ['crud.php?e=travel_extras', 'Travel extras', 'gift', 'travel_extras', 'sales'],
            ['crud.php?e=payment_methods', 'Payment methods', 'credit-card', 'payment_methods', 'sales'],
        ],
        'Staff' => [
            ['staff.php', 'Staff management', 'user-cog', 'staff', 'staff_manage'],
        ],
        'Account' => [
            ['account.php', 'Account', 'key-round', 'account', 'account'],
        ],
    ];
}

function sb_admin_start($title, $active)
{
    $user = sb_admin_user();
    $flash = sb_take_flash();
    $links = '';
    foreach (sb_admin_nav() as $group => $items) {
        $visible = [];
        foreach ($items as $n) {
            $perm = isset($n[4]) ? $n[4] : 'dashboard';
            if ($perm === 'account' || sb_admin_can($perm)) {
                $visible[] = $n;
            }
        }
        if (!$visible) {
            continue;
        }
        $links .= '<div class="sb-adm-group">' . sb_h($group) . '</div>';
        foreach ($visible as $n) {
            $on = $n[3] === $active;
            $links .= '<a href="' . sb_h($n[0]) . '" ' . ($on ? 'aria-current="page" ' : '')
                . 'class="sb-adm-link' . ($on ? ' is-on' : '') . '">'
                . '<i data-lucide="' . $n[2] . '" class="w-4 h-4"></i><span>' . sb_h($n[1]) . '</span></a>';
        }
    }
    ?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= sb_h($title) ?> — Smart Bus Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Urbanist:wght@500;600;700;800&family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script>
<script>tailwind.config = { theme: { extend: { fontFamily: { sans: ['Urbanist', 'system-ui', 'sans-serif'] } } } };</script>
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.js"></script>
<link rel="stylesheet" href="../assets/css/style.css?v=<?= filemtime(__DIR__ . '/../assets/css/style.css') ?>">
</head>
<body class="min-h-screen mesh-gradient font-sans text-emerald-950 antialiased">
<div class="max-w-[1500px] mx-auto p-4 lg:p-6 lg:flex lg:gap-6">

  <aside class="lg:w-64 shrink-0 lg:sticky lg:top-6 lg:self-start mb-4 lg:mb-0">
    <div class="glass-card p-4">
      <a href="../" class="flex items-center gap-3 px-2 pb-4" title="Smart Bus home page">
        <img src="../assets/img/admin-logo.png" alt="Smart Bus Express logo" class="w-11 h-11 rounded-xl bg-white object-contain p-1 shadow-sm">
        <div><div class="sb-title text-lg leading-none">Smart Bus</div><div class="text-xs sb-sub">Admin Panel</div></div>
      </a>
      <nav class="sb-adm-nav" aria-label="Admin sections"><?= $links ?></nav>
      <div class="hidden lg:block mt-4 pt-4 border-t border-emerald-900/10 space-y-1.5">
        <a href="../" class="flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-bold text-emerald-950 hover:bg-white/80"><i data-lucide="external-link" class="w-4 h-4"></i> View website</a>
        <a href="logout.php" class="flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-bold text-red-600 hover:bg-white/80"><i data-lucide="log-out" class="w-4 h-4"></i> Log out</a>
      </div>
    </div>
  </aside>

  <main class="flex-1 min-w-0 space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="sb-title text-3xl sm:text-4xl"><?= sb_h($title) ?></h1>
      <div class="flex items-center gap-2">
        <a href="../" title="Smart Bus home page" aria-label="Smart Bus home page"><img src="../assets/img/admin-logo.png" alt="Smart Bus Express logo" class="w-10 h-10 rounded-xl bg-white object-contain p-1 shadow-sm"></a>
        <span id="sb-admin-timer" class="sb-chip text-xs font-mono" title="Auto-logout after 2 minutes 30 seconds of inactivity">Session: 150s</span>
        <span class="sb-chip"><i data-lucide="user-round" class="w-4 h-4"></i> <?= sb_h($user ? ($user['name'] ?: $user['username']) : '') ?></span>
        <span class="sb-chip text-xs" title="Staff role"><i data-lucide="shield" class="w-4 h-4"></i> <?= sb_h(sb_admin_role_label(sb_admin_role())) ?></span>
        <a href="logout.php" class="lg:hidden sb-round" title="Log out"><i data-lucide="log-out" class="w-5 h-5"></i></a>
      </div>
    </div>
    <?php if ($user && !empty($_SESSION['sb_admin_original'])): ?>
      <div class="rounded-3xl bg-sky-50 border border-sky-200 text-sky-900 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="text-sm font-bold flex items-center gap-2">
          <i data-lucide="user-round-cog" class="w-4 h-4"></i>
          <span>Quick login is on. You are signed in as <strong><?= sb_h($user['name'] ?: $user['username']) ?></strong> (<?= sb_h(sb_admin_role_label(sb_admin_role())) ?>). The Administrator session is kept.</span>
        </div>
        <form method="post" action="switch-back.php">
          <?= sb_csrf_field() ?>
          <button class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-sm whitespace-nowrap"><i data-lucide="undo-2" class="w-3.5 h-3.5"></i>Return to Administrator</button>
        </form>
      </div>
    <?php endif; ?>
    <?php if ($user && !empty($user['must_change'])): ?>
      <div class="rounded-3xl bg-amber-50 border border-amber-200 text-amber-900 px-5 py-3 text-sm font-semibold">
        You are using the default password. <a class="underline font-extrabold" href="account.php">Change it now</a>.
      </div>
    <?php endif; ?>
    <?php if ($flash): ?>
      <div class="rounded-3xl px-5 py-3 text-sm font-bold <?= $flash[0] === 'ok' ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-red-50 text-red-800 border border-red-200' ?>">
        <?= sb_h($flash[1]) ?>
      </div>
    <?php endif; ?>
<?php
}

function sb_admin_end()
{
    ?>
  </main>
</div>
<div id="sb-admin-warn" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md" role="alertdialog" aria-modal="true" aria-labelledby="sb-admin-warn-title">
  <div class="glass-card max-w-sm w-full rounded-3xl p-6 text-center space-y-4 bg-white/95 dark:bg-slate-900/95">
    <div class="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto"><i data-lucide="clock" class="w-7 h-7"></i></div>
    <h3 id="sb-admin-warn-title" class="sb-title text-xl">Your session will expire soon</h3>
    <p class="text-sm text-slate-600">Your session will expire in <span id="sb-admin-warn-sec" class="font-mono font-extrabold text-red-600">30</span> seconds.</p>
    <button type="button" id="sb-admin-stay" class="w-full py-3 px-5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white font-extrabold shadow-lg">Keep me logged in</button>
    <p class="text-xs sb-sub">Any click or key press also keeps your session active.</p>
  </div>
</div>
<script>
if (window.lucide) lucide.createIcons();
(function () {
  var TIMEOUT = <?= (int)SB_SESSION_TIMEOUT ?>;
  var WARN = 30;
  var lastActive = Date.now();
  var lastPing = Date.now();
  var csrf = <?= json_encode(sb_csrf_token()) ?>;
  var badge = document.getElementById('sb-admin-timer');
  var warnBox = document.getElementById('sb-admin-warn');
  var warnSec = document.getElementById('sb-admin-warn-sec');
  var stayBtn = document.getElementById('sb-admin-stay');
  var warning = false;

  function hideWarning() {
    warning = false;
    if (warnBox) { warnBox.classList.add('hidden'); warnBox.classList.remove('flex'); }
  }

  function ping() {
    lastPing = Date.now();
    return fetch('../api/tickets.php?action=ping', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: '{}'
    }).then(function (r) {
      if (r.status === 401 || r.status === 403) {
        window.location.href = 'logout.php?expired=1';
      }
    }).catch(function () {});
  }

  function touch() {
    if (warning) hideWarning();
    var now = Date.now();
    lastActive = now;
    if (now - lastPing > 10000) ping();
  }

  if (stayBtn) {
    stayBtn.addEventListener('click', function () {
      lastActive = Date.now();
      hideWarning();
      ping();
    });
  }

  ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, touch, { passive: true });
  });

  setInterval(function () {
    var elapsed = Math.floor((Date.now() - lastActive) / 1000);
    var left = Math.max(0, TIMEOUT - elapsed);
    if (badge) {
      badge.textContent = 'Session: ' + left + 's';
      badge.className = 'sb-chip text-xs font-mono' + (left <= WARN ? ' !bg-red-100 !text-red-700' : '');
    }
    if (left <= WARN && left > 0) {
      if (!warning) {
        warning = true;
        if (warnBox) { warnBox.classList.remove('hidden'); warnBox.classList.add('flex'); }
        if (window.lucide) lucide.createIcons();
      }
      if (warnSec) warnSec.textContent = String(left);
    } else if (left > WARN && warning) {
      hideWarning();
    }
    if (elapsed >= TIMEOUT) {
      window.location.href = 'logout.php?expired=1';
    }
  }, 1000);
})();
</script>
</body>
</html>
<?php
}
