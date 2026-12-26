<?php
/**
 * Smart Bus Express — InfinityFree MySQL PDO Configuration
 * Matches your InfinityFree MySQL Databases panel:
 *   Database : if0_43706067_smartbus
 *   Username : if0_43706067
 *   Host     : sql304.infinityfree.com
 *
 * Replace YOUR_VPANEL_PASSWORD below (or set the DB_PASS environment variable)
 * before uploading to htdocs/includes/config.php in InfinityFree Online File Manager.
 */

define('DB_HOST', getenv('DB_HOST') ?: 'sql304.infinityfree.com');
define('DB_PORT', getenv('DB_PORT') ?: '3306');
define('DB_NAME', getenv('DB_NAME') ?: 'if0_43706067_smartbus');
define('DB_USER', getenv('DB_USER') ?: 'if0_43706067');
define('DB_PASS', getenv('DB_PASS') ?: 'YOUR_VPANEL_PASSWORD');

function sb_get_pdo(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        DB_HOST,
        DB_PORT,
        DB_NAME
    );

    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);

    return $pdo;
}
