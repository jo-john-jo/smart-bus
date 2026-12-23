<?php
require_once __DIR__ . '/../includes/bootstrap.php';
unset($_SESSION['sb_admin'], $_SESSION['sb_admin_original'], $_SESSION['sb_admin_last_activity']);
session_regenerate_id(true);
$q = !empty($_GET['expired']) ? '?expired=1' : '';
header('Location: login.php' . $q);
exit;
