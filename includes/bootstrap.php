<?php
/**
 * Core helpers: config, PDO connection, session (2:30 idle timeout + browser binding),
 * anonymous owner cookie, CSRF.
 */
require_once __DIR__ . '/compat.php';
date_default_timezone_set('UTC');   // all DATETIME values are stored in UTC

define('SB_SESSION_TIMEOUT', 150);  // 2 minutes 30 seconds inactivity timeout

function sb_no_cache_headers()
{
    if (!headers_sent()) {
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('Expires: 0');
    }
}

function sb_client_ua_hash()
{
    return hash('sha256', isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '');
}

/** True when the request came over HTTPS (directly or behind a trusted proxy). */
function sb_is_https()
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower(trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_PROTO'])[0])) === 'https') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    return false;
}

function sb_ensure_bind_cookie()
{
    $bind = isset($_COOKIE['sb_bind']) ? (string)$_COOKIE['sb_bind'] : '';
    if (!preg_match('/^[a-f0-9]{32}$/', $bind)) {
        $bind = bin2hex(random_bytes(16));
        if (!headers_sent()) {
            setcookie('sb_bind', $bind, [
                'expires'  => 0,
                'path'     => '/',
                'secure'   => sb_is_https(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
        $_COOKIE['sb_bind'] = $bind;
    }
    return $bind;
}

function sb_reset_session($reason = '')
{
    $GLOBALS['sb_session_event'] = $reason;
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        if (!headers_sent()) {
            setcookie(session_name(), '', [
                'expires'  => time() - 42000,
                'path'     => $params['path'],
                'domain'   => $params['domain'],
                'secure'   => sb_is_https() || !empty($params['secure']),
                'httponly' => $params['httponly'],
                'samesite' => isset($params['samesite']) ? $params['samesite'] : 'Lax',
            ]);
        }
    }
    session_destroy();
    session_start();
    session_regenerate_id(true);
    $bind = sb_ensure_bind_cookie();
    $_SESSION['sb_ua'] = sb_client_ua_hash();
    $_SESSION['sb_bind_hash'] = hash('sha256', $bind);
    $_SESSION['sb_last_activity'] = time();
}

if (session_status() !== PHP_SESSION_ACTIVE) {
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_trans_sid', '0');
    ini_set('session.gc_maxlifetime', (string)SB_SESSION_TIMEOUT);
    session_set_cookie_params(['path' => '/', 'secure' => sb_is_https(), 'httponly' => true, 'samesite' => 'Lax']);
    $bindCookie = sb_ensure_bind_cookie();
    session_start();

    $now = time();
    $uaHash = sb_client_ua_hash();
    $bindHash = hash('sha256', $bindCookie);

    if (!isset($_SESSION['sb_ua'])) {
        $_SESSION['sb_ua'] = $uaHash;
        $_SESSION['sb_bind_hash'] = $bindHash;
        $_SESSION['sb_last_activity'] = $now;
    } else {
        $uaMismatch = !hash_equals((string)$_SESSION['sb_ua'], $uaHash);
        $bindMismatch = !isset($_SESSION['sb_bind_hash']) || !hash_equals((string)$_SESSION['sb_bind_hash'], $bindHash);
        if ($uaMismatch || $bindMismatch) {
            sb_reset_session('blocked');
        } elseif (($now - (int)(isset($_SESSION['sb_last_activity']) ? $_SESSION['sb_last_activity'] : 0)) > SB_SESSION_TIMEOUT) {
            $wasAdmin = !empty($_SESSION['sb_admin']);
            sb_reset_session($wasAdmin ? 'admin_expired' : 'expired');
        } else {
            $_SESSION['sb_last_activity'] = $now;
        }
    }
}

// Send HSTS when the site runs on HTTPS, and optionally redirect HTTP to HTTPS.
if (PHP_SAPI !== 'cli' && sb_is_https() && !headers_sent()) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}
if (PHP_SAPI !== 'cli' && !headers_sent()) {
    $sbCfg = sb_config();
    if (!empty($sbCfg['force_https']) && !sb_is_https() && isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $sbHost = isset($_SERVER['HTTP_HOST']) ? (string)$_SERVER['HTTP_HOST'] : '';
        $sbUri = isset($_SERVER['REQUEST_URI']) ? (string)$_SERVER['REQUEST_URI'] : '/';
        if ($sbHost !== '') {
            header('Location: https://' . $sbHost . $sbUri, true, 301);
            exit;
        }
    }
}

class ApiError extends Exception
{
    public $status;
    public function __construct($message, $status = 400)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function sb_config()
{
    static $cfg = null;
    if ($cfg === null) {
        $cfg = require __DIR__ . '/config.php';
    }
    return $cfg;
}

function db()
{
    static $pdo = null;
    if ($pdo === null) {
        $c = sb_config();
        $dsn = 'mysql:host=' . $c['db_host'] . ';port=' . (int)$c['db_port'] . ';dbname=' . $c['db_name'] . ';charset=utf8mb4';
        $pdo = new PDO($dsn, $c['db_user'], $c['db_pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        $pdo->exec("SET time_zone = '+00:00'");
    }
    return $pdo;
}

/** Anonymous per-browser id (replaces the old per-browser localStorage). */
function sb_owner_token()
{
    $tok = isset($_COOKIE['sb_owner']) ? (string)$_COOKIE['sb_owner'] : '';
    if (!preg_match('/^[a-f0-9]{32}$/', $tok)) {
        $tok = bin2hex(random_bytes(16));
        if (!headers_sent()) {
            setcookie('sb_owner', $tok, [
                'expires'  => time() + 60 * 60 * 24 * 365 * 2,
                'path'     => '/',
                'secure'   => sb_is_https(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
        $_COOKIE['sb_owner'] = $tok;
    }
    return $tok;
}

function sb_csrf_token()
{
    if (empty($_SESSION['sb_csrf'])) {
        $_SESSION['sb_csrf'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['sb_csrf'];
}

function sb_json_out($data, $status = 200)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    sb_no_cache_headers();
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
