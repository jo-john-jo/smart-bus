<?php
require_once __DIR__ . '/../includes/admin.php';

$error = '';
$notice = '';
sb_no_cache_headers();
if (!empty($_GET['expired'])) {
    $notice = 'Your session expired after 2 minutes 30 seconds of inactivity. Please log in again.';
} elseif (!empty($_GET['disabled'])) {
    $error = 'This staff account is deactivated. Ask the administrator to activate it again.';
} elseif (!empty($_GET['blocked'])) {
    $error = 'Access blocked: copied admin URLs cannot be opened on another browser or without an active session. Please log in here.';
}
try {
    if (sb_admin_ensure_default()) {
        $notice = 'First run: a default account was created — username "admin", password "admin123". Change it after logging in.';
    }
} catch (Throwable $e) {
    $error = 'The admin tables are missing. Open install.php once to update the database, then reload this page.';
}

if (sb_admin_user()) {
    sb_redirect('index.php');
}

$rememberedUser = '';
if (!$error && $_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    $u = isset($_POST['username']) ? trim((string)$_POST['username']) : '';
    $rememberedUser = $u;
    $pw = isset($_POST['password']) ? (string)$_POST['password'] : '';
    if (!preg_match('/^[A-Za-z0-9._\-]{3,50}$/', $u)) {
        $error = 'Username may only contain letters, numbers, dots, dashes and underscores (3 to 50 characters).';
    } elseif (strlen($pw) < 6 || strlen($pw) > 72) {
        $error = 'Password must have 6 to 72 characters.';
    } else {
        $res = sb_admin_login($u, $pw);
        if ($res === true) {
            if (!empty($_SESSION['sb_admin']['must_change'])) {
                sb_redirect('account.php');
            } else {
                sb_redirect('index.php');
            }
        }
        $error = $res;
    }
}
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin login — Smart Bus</title>
<link href="https://fonts.googleapis.com/css2?family=Urbanist:wght@500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/css/style.css?v=<?= filemtime(__DIR__ . '/../assets/css/style.css') ?>">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    padding: 1.25rem;
    font-family: 'Urbanist', system-ui, -apple-system, sans-serif;
    color: #0f2a1a;
    background-color: #dcf7e3;
    background-image:
      radial-gradient(900px 600px at 85% 0%, rgba(255,255,255,.65) 0%, transparent 60%),
      radial-gradient(700px 520px at 0% 100%, rgba(198,240,210,.55) 0%, transparent 62%),
      linear-gradient(165deg, #dcf8e4 0%, #e4f9e9 55%, #d7f4e0 100%);
    background-attachment: fixed;
    -webkit-font-smoothing: antialiased;
  }
  .al-card {
    width: 100%; max-width: 34rem; background: #fff; border-radius: 1.9rem;
    padding: 2.6rem 3rem 2.9rem;
    box-shadow: 0 18px 44px rgba(20,83,45,.10), 0 2px 6px rgba(20,83,45,.04);
  }
  .al-head { text-align: center; }
  .al-logo {
    width: 6rem; height: 6rem; margin: 0 auto; display: flex; align-items: center; justify-content: center;
    background: #fff; border: 1px solid #e6f0ea; border-radius: 1.35rem;
    box-shadow: 0 10px 22px rgba(20,83,45,.08);
  }
  .al-logo img { width: 4.25rem; height: auto; display: block; }
  .al-title {
    margin: 1.35rem 0 .35rem; font-size: 2rem; font-weight: 800; letter-spacing: -0.02em;
    line-height: 1.2; color: #0d2318;
  }
  .al-sub { margin: 0; font-size: 1.02rem; font-weight: 500; color: #5f7468; }
  .al-alert {
    margin-top: 1.1rem; padding: .8rem 1rem; border-radius: .9rem; font-size: .86rem;
    font-weight: 600; line-height: 1.45;
  }
  .al-alert-warn { background: #fffbeb; border: 1px solid #fde68a; color: #78350f; }
  .al-alert-err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
  .al-form { margin-top: 2.35rem; }
  .al-field + .al-field { margin-top: 1.85rem; }
  .al-label {
    display: block; margin: 0 0 .65rem; padding: 0 .15rem;
    font-size: .95rem; font-weight: 700; color: #14291e;
  }
  .al-input-wrap { position: relative; }
  .al-icon {
    position: absolute; left: 1.35rem; top: 50%; transform: translateY(-50%);
    width: 1.3rem; height: 1.3rem; color: #5f7468; pointer-events: none;
  }
  .al-input {
    width: 100%; height: 3.55rem; padding: 0 1.25rem 0 3.5rem;
    font-family: inherit; font-size: 1rem; font-weight: 500; color: #0f2a1a;
    background: #f7faf8; border: 1px solid #dce9e1; border-radius: 999px;
    outline: none; transition: border-color .15s, box-shadow .15s, background .15s;
  }
  .al-input::placeholder { color: #7c9085; font-weight: 500; }
  .al-input:focus { background: #fff; border-color: #12a150; box-shadow: 0 0 0 4px rgba(18,161,80,.13); }
  .al-input[type="password"], .al-input.al-pw { padding-right: 3.4rem; }
  .al-eye {
    position: absolute; right: .85rem; top: 50%; transform: translateY(-50%);
    width: 2.3rem; height: 2.3rem; display: flex; align-items: center; justify-content: center;
    background: none; border: 0; border-radius: 999px; color: #5f7468; cursor: pointer;
  }
  .al-eye:hover { background: #eaf3ee; color: #0f2a1a; }
  .al-eye svg { width: 1.3rem; height: 1.3rem; }
  .al-row {
    display: flex; align-items: center; justify-content: space-between; gap: 1rem;
    margin-top: 2rem;
  }
  .al-check { display: inline-flex; align-items: center; gap: .65rem; cursor: pointer; font-size: .95rem; font-weight: 500; color: #14291e; }
  .al-check input {
    appearance: none; -webkit-appearance: none; margin: 0; width: 1.4rem; height: 1.4rem; flex: none;
    background: #f7faf8; border: 1px solid #d3e2d9; border-radius: .45rem; cursor: pointer;
    transition: background .15s, border-color .15s;
  }
  .al-check input:checked {
    background: #079147 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5'/%3E%3C/svg%3E") center/72% no-repeat;
    border-color: #079147;
  }
  .al-check input:focus-visible { outline: 3px solid rgba(18,161,80,.35); outline-offset: 2px; }
  .al-forgot { font-size: .95rem; font-weight: 700; color: #078c43; text-decoration: none; }
  .al-forgot:hover { text-decoration: underline; }
  .al-help { display: none; margin: .65rem 0 0; font-size: .82rem; color: #5f7468; }
  .al-help.is-open { display: block; }
  .al-submit {
    width: 100%; margin-top: 1.9rem; height: 3.55rem; border: 0; border-radius: 999px; cursor: pointer;
    font-family: inherit; font-size: 1.12rem; font-weight: 800; letter-spacing: .01em; color: #fff;
    background: linear-gradient(90deg, #109c4e 0%, #078a41 100%);
    box-shadow: 0 12px 24px rgba(6,145,70,.26);
    transition: transform .12s, box-shadow .12s, filter .12s;
  }
  .al-submit:hover { filter: brightness(1.04); box-shadow: 0 14px 28px rgba(6,145,70,.30); }
  .al-submit:active { transform: translateY(1px); }
  .al-submit:focus-visible { outline: 3px solid rgba(18,161,80,.4); outline-offset: 3px; }
  .al-back {
    display: flex; align-items: center; justify-content: center; gap: .5rem;
    margin-top: 2.35rem; font-size: .95rem; font-weight: 600; color: #16271d; text-decoration: none;
  }
  .al-back svg { width: 1.05rem; height: 1.05rem; }
  .al-back:hover { text-decoration: underline; }
  @media (max-width: 480px) {
    body { padding: .75rem; }
    .al-card { padding: 1.8rem 1.4rem 1.7rem; border-radius: 1.6rem; }
    .al-form { margin-top: 1.7rem; }
    .al-field + .al-field { margin-top: 1.4rem; }
    .al-row { margin-top: 1.5rem; }
    .al-submit { margin-top: 1.5rem; }
    .al-back { margin-top: 1.7rem; }
    .al-logo { width: 5.25rem; height: 5.25rem; border-radius: 1.2rem; }
    .al-logo img { width: 3.7rem; }
    .al-title { font-size: 1.75rem; }
    .al-input, .al-submit { height: 3.25rem; }
  }
</style>
</head>
<body>
  <main class="al-card">
    <div class="al-head">
      <div class="al-logo">
        <img src="../assets/img/admin-logo.png" alt="Smart Bus Express">
      </div>
      <h1 class="al-title">Admin login</h1>
      <p class="al-sub">Smart Bus Express — management panel</p>
    </div>
    <?php if ($notice): ?><div class="al-alert al-alert-warn" role="status"><?= sb_h($notice) ?></div><?php endif; ?>
    <?php if ($error): ?><div class="al-alert al-alert-err" role="alert"><?= sb_h($error) ?></div><?php endif; ?>
    <form method="post" class="al-form" autocomplete="on">
      <?= sb_csrf_field() ?>
      <div class="al-field">
        <label class="al-label" for="u">Username</label>
        <div class="al-input-wrap">
          <svg class="al-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.4 3.6-6 8-6s8 2.6 8 6"/></svg>
          <input class="al-input" id="u" name="username" type="text" required autofocus autocomplete="username" minlength="3" maxlength="50" pattern="[A-Za-z0-9._\-]{3,50}" title="Letters, numbers, dots, dashes and underscores only (3 to 50 characters)" placeholder="Enter your username" value="<?= sb_h($rememberedUser) ?>">
        </div>
      </div>
      <div class="al-field">
        <label class="al-label" for="p">Password</label>
        <div class="al-input-wrap">
          <svg class="al-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10.5" width="16" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none"/></svg>
          <input class="al-input al-pw" id="p" name="password" type="password" required minlength="6" maxlength="72" autocomplete="current-password" placeholder="Enter your password">
          <button type="button" class="al-eye" id="pwToggle" aria-label="Show password" aria-pressed="false" title="Show password">
            <svg class="eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>
            <svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:none"><path d="M3 3l18 18"/><path d="M10.6 5.6A10.9 10.9 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17.8 17.8 0 0 1-3.2 4.1"/><path d="M6.4 7.4A17.4 17.4 0 0 0 2 12s3.6 6.5 10 6.5c1.5 0 2.9-.3 4.1-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>
          </button>
        </div>
      </div>
      <div class="al-row">
        <label class="al-check" for="remember">
          <input type="checkbox" id="remember" name="remember" value="1">
          <span>Keep me signed in</span>
        </label>
        <a class="al-forgot" href="#forgot" id="forgotLink">Forgot password?</a>
      </div>
      <p class="al-help" id="forgotHelp">Contact the system administrator to reset your password.</p>
      <button type="submit" class="al-submit">Log in</button>
      <a class="al-back" href="../">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>
        <span>Back to website</span>
      </a>
    </form>
  </main>
  <script>
    (function () {
      var p = document.getElementById('p'), t = document.getElementById('pwToggle');
      var open = t.querySelector('.eye-open'), off = t.querySelector('.eye-off');
      t.addEventListener('click', function () {
        var show = p.type === 'password';
        p.type = show ? 'text' : 'password';
        open.style.display = show ? 'none' : '';
        off.style.display = show ? '' : 'none';
        t.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        t.setAttribute('aria-pressed', show ? 'true' : 'false');
        t.title = show ? 'Hide password' : 'Show password';
        p.focus();
      });
      document.getElementById('forgotLink').addEventListener('click', function (e) {
        e.preventDefault();
        document.getElementById('forgotHelp').classList.toggle('is-open');
      });
      var u = document.getElementById('u'), r = document.getElementById('remember');
      try {
        var saved = localStorage.getItem('sb_admin_remember');
        if (saved) { if (!u.value) { u.value = saved; } r.checked = true; }
      } catch (e) {}
      u.form.addEventListener('submit', function () {
        try {
          if (r.checked && u.value) { localStorage.setItem('sb_admin_remember', u.value); }
          else { localStorage.removeItem('sb_admin_remember'); }
        } catch (e) {}
      });
    })();
  </script>
</body>
</html>
