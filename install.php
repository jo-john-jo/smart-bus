<?php
/**
 * One-click database installer for XAMPP.
 * Open  http://localhost/smart-bus/install.php  once, then you can delete this file.
 *
 * Access: while no admin account exists the page stays open, because a first
 * setup must work without a login. After that, only a logged-in admin can open it.
 */
require_once __DIR__ . '/includes/admin.php';

/**
 * The first setup must stay open: without a database there is no admin account
 * and nobody can log in. After that, only a logged-in admin may open this file.
 */
function sb_install_needs_setup()
{
    try {
        return (int)db()->query('SELECT COUNT(*) FROM admin_users')->fetchColumn() === 0;
    } catch (Throwable $e) {
        return true;   // database or table missing -> first install
    }
}

if (!sb_install_needs_setup() && !sb_admin_user()) {
    header('Location: admin/login.php?blocked=1');
    exit;
}

$cfg = sb_config();
$log = [];
$ok = false;
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    try {
        // connect WITHOUT a database first (it may not exist yet)
        $pdo = new PDO(
            'mysql:host=' . $cfg['db_host'] . ';port=' . (int)$cfg['db_port'] . ';charset=utf8mb4',
            $cfg['db_user'],
            $cfg['db_pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
        );

        $sql = file_get_contents(__DIR__ . '/database/smart_bus.sql');
        // the SQL file creates the database called `smart_bus`; follow config if it differs
        if ($cfg['db_name'] !== 'smart_bus') {
            $sql = str_replace('`smart_bus`', '`' . str_replace('`', '', $cfg['db_name']) . '`', $sql);
        }
        // drop comment lines, then split into single statements
        $sql = preg_replace('/^\s*--.*$/m', '', $sql);
        $statements = preg_split('/;\s*[\r\n]+/', $sql);
        $count = 0;
        foreach ($statements as $stmt) {
            $stmt = trim($stmt);
            if ($stmt === '') {
                continue;
            }
            $pdo->exec($stmt);
            $count++;
        }
        $log[] = "Executed $count SQL statements.";

        $pdo->exec('USE `' . str_replace('`', '', $cfg['db_name']) . '`');

        // Apply idempotent updates for existing databases (driver names, cleared reserved seats)
        $driverUpdates = [
            ['+251 91 122 3344', 'Captain Abebe Kebede', 'Ermiyas Getaneh'],
            ['+251 91 233 4455', 'Captain Selamawit Tadesse', 'Abrham Getnet'],
            ['+251 91 344 5566', 'Captain Yonas Mulugeta', 'Yohannes Brhan'],
            ['+251 91 455 6677', 'Captain Hana Girma', 'Bemnet Getaye'],
        ];
        $updDrv = $pdo->prepare('UPDATE drivers SET full_name = ? WHERE phone = ? AND full_name = ?');
        foreach ($driverUpdates as [$ph, $oldName, $newName]) {
            $updDrv->execute([$newName, $ph, $oldName]);
        }
        $pdo->prepare("UPDATE settings SET setting_value = '' WHERE setting_key = 'reserved_seats' AND setting_value = '3,7,12,15,19,22'")->execute();

        // Fleet expansion: one certified driver for each of the 15 buses.
        $extraDrivers = [
            ['Tesfaye Alemu', '+251 91 677 8899', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80', 4.88, 390],
            ['Selam Bekele', '+251 91 788 9900', 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80', 4.91, 355],
            ['Dawit Haile', '+251 91 899 0011', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80', 4.87, 520],
            ['Hana Teshome', '+251 92 100 2233', 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80', 4.94, 460],
            ['Kalkidan Assefa', '+251 92 211 3344', 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=120&auto=format&fit=crop&q=80', 4.9, 310],
            ['Samuel Girma', '+251 92 322 4455', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80', 4.86, 430],
            ['Rahel Mekonnen', '+251 92 433 5566', 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80', 4.93, 275],
            ['Fikadu Bekele', '+251 92 544 6677', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80', 4.89, 505],
            ['Meseret Tadesse', '+251 92 655 7788', 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80', 4.92, 340],
            ['Bereket Wolde', '+251 92 766 8899', 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=120&auto=format&fit=crop&q=80', 4.85, 295],
        ];
        $insDrv = $pdo->prepare('INSERT IGNORE INTO drivers (full_name, phone, avatar_url, rating, trips_completed) VALUES (?, ?, ?, ?, ?)');
        foreach ($extraDrivers as $d) {
            $insDrv->execute($d);
        }
        $busDrivers = [
            'BUS-106' => '+251 91 677 8899', 'BUS-107' => '+251 91 788 9900',
            'BUS-108' => '+251 91 899 0011', 'BUS-109' => '+251 92 100 2233',
            'BUS-110' => '+251 92 211 3344', 'BUS-111' => '+251 92 322 4455',
            'BUS-112' => '+251 92 433 5566', 'BUS-113' => '+251 92 544 6677',
            'BUS-114' => '+251 92 655 7788', 'BUS-115' => '+251 92 766 8899',
        ];
        $updBusDrv = $pdo->prepare('UPDATE buses SET driver_id = (SELECT id FROM drivers WHERE phone = ?) WHERE id = ?');
        foreach ($busDrivers as $busId => $phone) {
            $updBusDrv->execute([$phone, $busId]);
        }
        // Force a password change for the default admin account if it still uses the default password.
        try {
            $st = $pdo->prepare('SELECT id, password_hash FROM admin_users WHERE username = ?');
            $st->execute(['admin']);
            $u = $st->fetch();
            if ($u && password_verify('admin123', $u['password_hash'])) {
                $pdo->prepare('UPDATE admin_users SET must_change_password = 1 WHERE id = ?')->execute([(int)$u['id']]);
            }
        } catch (Throwable $e) {}

        // Idempotent upgrades for existing databases
        try { $pdo->exec("ALTER TABLE tickets MODIFY status ENUM('PENDING_PAYMENT','CONFIRMED','BOARDED','CANCELLED') NOT NULL DEFAULT 'PENDING_PAYMENT'"); } catch (Throwable $e) {}
        try { $pdo->exec("ALTER TABLE payments MODIFY status ENUM('PENDING','PAID','REFUNDED') NOT NULL DEFAULT 'PENDING'"); } catch (Throwable $e) {}
        try { $pdo->exec("ALTER TABLE payments ADD COLUMN reference VARCHAR(60) NULL DEFAULT NULL"); } catch (Throwable $e) {}
        try { $pdo->exec("ALTER TABLE payments MODIFY paid_at DATETIME NULL DEFAULT NULL"); } catch (Throwable $e) {}
        try { $pdo->exec("CREATE TABLE IF NOT EXISTS admin_login_throttle (ip VARCHAR(45) NOT NULL PRIMARY KEY, fails INT UNSIGNED NOT NULL DEFAULT 0, locked_until DATETIME NULL DEFAULT NULL, last_at DATETIME NULL DEFAULT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"); } catch (Throwable $e) {}

        // Bring existing installations up to the current schema (routes, trips, staff roles, revenue views).
        sb_schema_upgrade(true);
        try {
            $today = sb_today_eat();
            sb_ensure_trips($today, (new DateTimeImmutable($today))->modify('+14 days')->format('Y-m-d'));
        } catch (Throwable $e) {}

        foreach (['cities', 'bus_classes', 'buses', 'drivers', 'travel_extras', 'promo_codes', 'payment_methods', 'routes', 'trip_schedules', 'trips', 'tickets', 'ticket_seats', 'payments', 'reviews', 'ticket_events', 'admin_users'] as $t) {
            $n = $pdo->query("SELECT COUNT(*) FROM `$t`")->fetchColumn();
            $log[] = sprintf('Table %-16s : %d row(s)', $t, $n);
        }
        if (sb_admin_ensure_default()) {
            $log[] = 'Admin account created -> username: admin   password: admin123   (change it in admin/account.php)';
        } else {
            $log[] = 'Admin account already exists.';
        }
        $ok = true;
    } catch (Throwable $e) {
        $error = $e->getMessage();
    }
}
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Smart Bus — Database Installer</title>
<style>
  body{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f1f5f9;color:#0f172a;margin:0;padding:40px 16px}
  .card{max-width:640px;margin:auto;background:#fff;border-radius:20px;padding:32px;box-shadow:0 10px 40px rgba(15,23,42,.1)}
  h1{margin:0 0 6px;font-size:22px} p{color:#475569;line-height:1.55}
  button,a.btn{display:inline-block;background:#059669;color:#fff;border:0;border-radius:12px;padding:12px 22px;font-weight:700;font-size:15px;cursor:pointer;text-decoration:none}
  pre{background:#0f172a;color:#a7f3d0;padding:14px;border-radius:12px;overflow:auto;font-size:13px}
  .err{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:12px 14px;border-radius:12px;margin:14px 0;word-break:break-word}
  code{background:#f1f5f9;padding:2px 6px;border-radius:6px}
</style>
</head>
<body>
<div class="card">
  <h1>🚌 Smart Bus Express — Database Installer</h1>
  <p>Creates the database <code><?= htmlspecialchars($cfg['db_name']) ?></code> with all tables, views and starter data on
     MySQL <code><?= htmlspecialchars($cfg['db_host']) ?>:<?= (int)$cfg['db_port'] ?></code> (user <code><?= htmlspecialchars($cfg['db_user']) ?></code>).
     It is safe to run again — existing tickets are never deleted.</p>

  <?php if ($error): ?>
    <div class="err"><strong>Install failed:</strong> <?= htmlspecialchars($error) ?><br><br>
      Make sure <strong>MySQL</strong> is started in the XAMPP Control Panel and the user/password in
      <code>includes/config.php</code> are correct.</div>
  <?php endif; ?>

  <?php if ($ok): ?>
    <p><strong>✅ Database installed successfully.</strong></p>
    <pre><?= htmlspecialchars(implode("\n", $log)) ?></pre>
    <p>You can now open the website. For safety, delete <code>install.php</code> when you are finished.</p>
    <a class="btn" href="index.php">Open Smart Bus →</a>
    <a class="btn" style="background:#0f2a1a" href="admin/">Open Admin Panel →</a>
  <?php else: ?>
    <form method="post"><?= sb_csrf_field() ?><button type="submit">Install / Update Database</button></form>
  <?php endif; ?>
</div>
</body>
</html>
