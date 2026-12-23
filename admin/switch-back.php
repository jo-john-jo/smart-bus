<?php
/**
 * Admin: return from a quick staff login to the Administrator account.
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: index.php');
    exit;
}
sb_check_csrf();

if (empty($_SESSION['sb_admin_original'])) {
    sb_flash('err', 'You are not signed in as a staff member.');
    sb_redirect('index.php');
}

$orig = $_SESSION['sb_admin_original'];
unset($_SESSION['sb_admin_original']);
session_regenerate_id(true);
$_SESSION['sb_admin'] = $orig;
$_SESSION['sb_admin_last_activity'] = time();

sb_flash('ok', 'You are back in the Administrator account.');
sb_redirect($orig['role'] === 'ADMIN' ? 'staff.php' : 'index.php');
