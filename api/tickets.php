<?php
/**
 * JSON API used by assets/js/app.js  (POST only)
 *   POST api/tickets.php?action=create|reschedule|cancel|delete|clear_all|review|
 *                               verify|toggle_boarding|taken_seats|search_trips|ping|logout_session
 */
require_once __DIR__ . '/../includes/admin.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        throw new ApiError('POST required.', 405);
    }

    if (!empty($_SERVER['HTTP_SEC_FETCH_SITE']) && $_SERVER['HTTP_SEC_FETCH_SITE'] === 'cross-site') {
        throw new ApiError('Cross-site requests are blocked.', 403);
    }

    $evt = isset($GLOBALS['sb_session_event']) ? $GLOBALS['sb_session_event'] : '';
    if ($evt === 'expired' || $evt === 'admin_expired') {
        sb_json_out([
            'ok' => false,
            'sessionExpired' => true,
            'error' => 'Session expired after 2 minutes 30 seconds of inactivity. Please start a new session.',
        ], 401);
    }
    if ($evt === 'blocked') {
        sb_json_out([
            'ok' => false,
            'blocked' => true,
            'error' => 'Security check failed: this session does not match your browser.',
        ], 403);
    }

    // CSRF protection (token is printed into index.php and sent as a header)
    $sent = isset($_SERVER['HTTP_X_CSRF_TOKEN']) ? (string)$_SERVER['HTTP_X_CSRF_TOKEN'] : '';
    if ($sent === '' || empty($_SESSION['sb_csrf']) || !hash_equals($_SESSION['sb_csrf'], $sent)) {
        throw new ApiError('Your session has expired. Please reload the page and try again.', 403);
    }

    $raw = file_get_contents('php://input');
    $in = $raw !== '' ? json_decode($raw, true) : [];
    if (!is_array($in)) {
        throw new ApiError('Invalid request body.', 400);
    }

    sb_schema_upgrade();
    $owner   = sb_owner_token();
    $isAdmin = !empty($_SESSION['sb_admin']);
    if ($isAdmin && !sb_admin_refresh_session()) {
        unset($_SESSION['sb_admin'], $_SESSION['sb_admin_last_activity']);
        $isAdmin = false;
    }
    $canBoard = $isAdmin && sb_admin_can('boarding');
    $action  = isset($_GET['action']) ? (string)$_GET['action'] : '';
    $code    = strtoupper(sb_str(isset($in['ticketId']) ? $in['ticketId'] : '', 40));

    switch ($action) {
        case 'ping':
            if ($isAdmin) {
                $_SESSION['sb_admin_last_activity'] = time();
            }
            sb_json_out(['ok' => true]);

        case 'logout_session':
            sb_reset_session('closed');
            sb_json_out(['ok' => true, 'closed' => true]);

        case 'create':
            $ticket = sb_create_ticket(isset($in['ticket']) ? $in['ticket'] : null, $owner);
            sb_json_out(['ok' => true, 'ticket' => $ticket]);

        case 'reschedule':
            $ticket = sb_reschedule($code, isset($in['newDate']) ? $in['newDate'] : '', $owner);
            sb_json_out(['ok' => true, 'ticket' => $ticket]);

        case 'cancel':
            $ticket = sb_cancel($code, $owner);
            sb_json_out(['ok' => true, 'ticket' => $ticket]);

        case 'delete':
            sb_delete($code, $owner);
            sb_json_out(['ok' => true]);

        case 'clear_all':
            sb_clear_all($owner);
            sb_json_out(['ok' => true]);

        case 'review':
            $res = sb_review(
                $code,
                isset($in['rating']) ? $in['rating'] : 0,
                isset($in['comment']) ? $in['comment'] : '',
                isset($in['tags']) ? $in['tags'] : [],
                $owner
            );
            sb_json_out(['ok' => true, 'review' => $res['review'], 'bus' => $res['bus']]);

        case 'verify':
            sb_json_out(['ok' => true, 'ticket' => sb_get_ticket($code, $isAdmin ? null : $owner)]);

        case 'toggle_boarding':
            // Only authorized boarding staff (or an administrator) may change boarding status.
            if (!$canBoard) {
                throw new ApiError('Only authorized boarding staff can mark passengers as boarded.', 403);
            }
            $status = sb_toggle_boarding($code);
            sb_json_out(['ok' => true, 'status' => $status, 'ticket' => sb_get_ticket($code, null)]);

        case 'search_trips':
            $trips = sb_search_trips(
                isset($in['from']) ? $in['from'] : '',
                isset($in['to']) ? $in['to'] : '',
                isset($in['date']) ? $in['date'] : ''
            );
            sb_json_out(['ok' => true, 'trips' => $trips]);

        case 'taken_seats':
            $seats = sb_taken_seats(
                isset($in['busId']) ? $in['busId'] : '',
                isset($in['date']) ? $in['date'] : '',
                isset($in['tripId']) ? (int)$in['tripId'] : null
            );
            sb_json_out(['ok' => true, 'seats' => $seats]);

        default:
            throw new ApiError('Unknown action.', 400);
    }
} catch (ApiError $e) {
    sb_json_out(['ok' => false, 'error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    $cfg = sb_config();
    $msg = 'Server error. Please check that MySQL is running and the database is installed (install.php).';
    if (!empty($cfg['debug'])) {
        $msg .= ' [' . $e->getMessage() . ']';
    }
    sb_json_out(['ok' => false, 'error' => $msg], 500);
}
