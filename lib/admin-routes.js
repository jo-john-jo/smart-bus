/**
 * Smart Bus Express — Admin panel Express router (Node.js port of admin/*.php).
 * Preserves the exact visual styling, navigation, role permissions, and CSRF flow.
 */
import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  ADMIN_ROLES,
  SB_SESSION_TIMEOUT,
  adminCan,
  adminRoleLabel,
  adminSetTicketStatus,
  confirmPayment,
  ensureTrips,
  escapeHtml,
  expireUnpaid,
  formatTicket,
  getOrCreateSession,
  getTripRow,
  isSameOriginRequest,
  resetSession,
  safeJsonForScript,
  signCsrfToken,
  state,
  timeAdd24,
  todayEat,
  addDays,
  toggleBoarding,
  verifyCsrfToken,
  voidPayment,
  ApiError,
} from './store.js';

const router = express.Router();

const STATUS_LABELS = {
  PENDING_PAYMENT: 'Pending payment',
  CONFIRMED: 'Confirmed',
  BOARDED: 'Boarded',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

const TICKET_BADGE = {
  PENDING_PAYMENT: 'bg-amber-100 text-amber-800',
  CONFIRMED: 'bg-[#151B23] text-white',
  BOARDED: 'bg-sky-100 text-sky-800',
  CANCELLED: 'bg-red-100 text-red-700',
  EXPIRED: 'bg-slate-200 text-slate-600',
};

const PAY_BADGE = {
  PENDING: 'bg-amber-100 text-amber-800',
  PAID: 'bg-[#151B23] text-white',
  REFUNDED: 'bg-sky-100 text-sky-800',
  VOID: 'bg-slate-200 text-slate-600',
};

function h(v) {
  return escapeHtml(v);
}

function fmtMoney(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function csrfField() {
  return `<input type="hidden" name="_csrf" value="${h(signCsrfToken('admin'))}">`;
}

function checkCsrf(req, res, session) {
  const sent = String(req.body?._csrf || '');
  if (!sent || !isSameOriginRequest(req)) {
    res.status(403).send('Security token expired. Go back, reload the page and try again.');
    return false;
  }
  const sessionMatch =
    Boolean(session.csrf) &&
    sent.length === session.csrf.length &&
    crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(session.csrf));
  const signedOk = verifyCsrfToken(sent, 'admin');
  if (!sessionMatch && !signedOk) {
    res.status(403).send('Security token expired. Go back, reload the page and try again.');
    return false;
  }
  return true;
}

function setFlash(session, type, msg) {
  session.flash = [type, msg];
}

function takeFlash(session) {
  const f = session.flash;
  session.flash = null;
  return f;
}

function refreshAdmin(session) {
  const u = session.admin;
  if (!u) return false;
  const fresh = state.adminUsers.find((x) => x.id === Number(u.id));
  if (!fresh || !fresh.is_active) return false;
  session.admin = {
    id: fresh.id,
    username: fresh.username,
    name: fresh.full_name,
    email: fresh.email || '',
    role: ADMIN_ROLES[fresh.role] ? fresh.role : 'ADMIN',
    must_change: session.adminOriginal ? 0 : Number(fresh.must_change_password),
  };
  return true;
}

function requireAdmin(req, res, perm = null) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  const { session, sessionEvent } = getOrCreateSession(req, res);
  if (sessionEvent === 'admin_expired' || sessionEvent === 'expired') {
    res.redirect('/admin/login.php?expired=1');
    return null;
  }
  if (!session.admin) {
    const isIndex = req.path === '/' || req.path === '/index.php';
    res.redirect('/admin/login.php' + (isIndex ? '' : '?blocked=1'));
    return null;
  }
  if (session.adminLastActivity > 0 && Date.now() - session.adminLastActivity > SB_SESSION_TIMEOUT * 1000) {
    session.admin = null;
    session.adminOriginal = null;
    session.adminLastActivity = 0;
    res.redirect('/admin/login.php?expired=1');
    return null;
  }
  session.adminLastActivity = Date.now();
  if (!refreshAdmin(session)) {
    session.admin = null;
    session.adminOriginal = null;
    res.redirect('/admin/login.php?disabled=1');
    return null;
  }
  if (perm && !adminCan(session.admin.role, perm)) {
    if (req.path === '/' || req.path === '/index.php') {
      res.status(403).send('Your role does not allow this page.');
      return null;
    }
    setFlash(session, 'err', `Your role (${adminRoleLabel(session.admin.role)}) does not allow this page.`);
    res.redirect('/admin/index.php');
    return null;
  }
  return session;
}

function navGroups() {
  return [
    {
      label: 'Overview',
      items: [
        ['index.php', 'Dashboard', 'layout-dashboard', 'dashboard', 'dashboard'],
        ['tickets.php', 'Tickets', 'ticket', 'tickets', 'tickets_view'],
        ['payments.php', 'Payments', 'credit-card', 'payments', 'payments_review'],
        ['boarding.php', 'Boarding check', 'user-check', 'boarding', 'boarding'],
      ],
    },
    {
      label: 'Fleet & network',
      items: [
        ['fleet.php', 'Bus availability', 'bus-front', 'fleet', 'fleet'],
        ['trips.php', 'Trips', 'calendar-clock', 'trips', 'trips'],
        ['crud.php?e=trip_schedules', 'Schedules', 'repeat', 'trip_schedules', 'trips'],
        ['crud.php?e=routes', 'Routes', 'route', 'routes', 'trips'],
        ['crud.php?e=buses', 'Buses', 'bus', 'buses', 'fleet'],
        ['crud.php?e=drivers', 'Drivers', 'users', 'drivers', 'fleet'],
        ['crud.php?e=cities', 'Cities', 'map-pin', 'cities', 'fleet'],
        ['crud.php?e=bus_classes', 'Bus classes', 'layers', 'bus_classes', 'fleet'],
      ],
    },
    {
      label: 'Sales & extras',
      items: [
        ['crud.php?e=promo_codes', 'Promo codes', 'tag', 'promo_codes', 'sales'],
        ['crud.php?e=travel_extras', 'Travel extras', 'gift', 'travel_extras', 'sales'],
        ['crud.php?e=payment_methods', 'Payment methods', 'credit-card', 'payment_methods', 'sales'],
      ],
    },
    {
      label: 'Staff',
      items: [['staff.php', 'Staff management', 'user-cog', 'staff', 'staff_manage']],
    },
    {
      label: 'Account',
      items: [['account.php', 'Account', 'key-round', 'account', 'account']],
    },
  ];
}

function renderAdminLayout(session, title, active, bodyHtml) {
  const user = session.admin;
  const role = user?.role || 'ADMIN';
  const flash = takeFlash(session);
  let links = '';
  for (const grp of navGroups()) {
    const visible = grp.items.filter((n) => n[4] === 'account' || adminCan(role, n[4]));
    if (!visible.length) continue;
    links += `<div class="sb-adm-group">${h(grp.label)}</div>`;
    for (const [href, label, ic, key] of visible) {
      const on = key === active;
      links += `<a href="${h(href)}" ${on ? 'aria-current="page" ' : ''}class="sb-adm-link${on ? ' is-on' : ''}"><i data-lucide="${h(ic)}" class="w-4 h-4"></i><span>${h(label)}</span></a>`;
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} — Smart Bus Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script>
<script>
  tailwind.config = {
    theme: {
      extend: {
        fontFamily: {
          sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
          display: ['"Outfit"', 'sans-serif'],
          mono: ['"JetBrains Mono"', 'monospace'],
        },
        colors: {
          brand: { 50: '#fffbeb', 100: '#fef3c7', 500: '#d97706', 600: '#b45309', 700: '#151b23', 800: '#11161d', 900: '#0d1117' }
        }
      }
    }
  };
</script>
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.js"></script>
<link rel="stylesheet" href="../assets/css/style.css">
</head>
<body class="min-h-screen bg-[#F4F5F7] font-sans text-[#11161D] antialiased">
<div class="max-w-[1440px] mx-auto p-4 lg:p-6 lg:flex lg:gap-6">
  <aside class="lg:w-64 shrink-0 lg:sticky lg:top-6 lg:self-start mb-4 lg:mb-0">
    <div class="glass-card p-4">
      <a href="../" class="flex items-center gap-3 px-2 pb-4 border-b border-slate-200 mb-3" title="Smart Bus home page">
        <img src="../assets/img/smart_bus_emblem.jpg?v=3" alt="Smart Bus Express" class="w-9 h-9 rounded-lg object-cover border border-slate-700 bg-[#0d1117]">
        <div><div class="font-display font-bold text-base text-[#11161D] leading-none">Smart Bus</div><div class="text-[11px] font-mono text-amber-600 mt-0.5">Operations</div></div>
      </a>
      <nav class="sb-adm-nav" aria-label="Admin sections">${links}</nav>
      <div class="hidden lg:block mt-4 pt-3 border-t border-slate-200 space-y-1">
        <a href="../" class="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"><i data-lucide="external-link" class="w-4 h-4"></i> View website</a>
        <a href="logout.php" class="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"><i data-lucide="log-out" class="w-4 h-4"></i> Log out</a>
      </div>
    </div>
  </aside>
  <main class="flex-1 min-w-0 space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200">
      <h1 class="sb-title text-2xl sm:text-3xl">${h(title)}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <span id="sb-admin-timer" class="sb-chip text-xs font-mono tabular-nums" title="Auto-logout after 2 minutes 30 seconds of inactivity">Session: ${SB_SESSION_TIMEOUT}s</span>
        <span class="sb-chip"><i data-lucide="user-round" class="w-3.5 h-3.5 text-slate-500"></i> ${h(user ? user.name || user.username : '')}</span>
        <span class="sb-chip text-xs" title="Staff role"><i data-lucide="shield" class="w-3.5 h-3.5 text-brand-700"></i> ${h(adminRoleLabel(role))}</span>
        <a href="logout.php" class="lg:hidden sb-round" title="Log out"><i data-lucide="log-out" class="w-4 h-4"></i></a>
      </div>
    </div>
    ${
      session.adminOriginal
        ? `<div class="rounded-3xl bg-sky-50 border border-sky-200 text-sky-900 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div class="text-sm font-bold flex items-center gap-2">
              <i data-lucide="user-round-cog" class="w-4 h-4"></i>
              <span>Quick login is on. You are signed in as <strong>${h(user.name || user.username)}</strong> (${h(adminRoleLabel(role))}). The Administrator session is kept.</span>
            </div>
            <form method="post" action="switch-back.php">${csrfField(session)}
              <button class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-xs font-extrabold shadow-sm whitespace-nowrap"><i data-lucide="undo-2" class="w-3.5 h-3.5"></i>Return to Administrator</button>
            </form>
          </div>`
        : ''
    }
    ${
      flash
        ? `<div class="rounded-3xl px-5 py-3 text-sm font-bold ${flash[0] === 'ok' ? 'bg-amber-50 text-amber-950 border border-amber-300' : 'bg-red-50 text-red-800 border border-red-200'}">${h(flash[1])}</div>`
        : ''
    }
    ${bodyHtml}
  </main>
</div>
<script>
if (window.lucide) lucide.createIcons();
(function () {
  var TIMEOUT = ${SB_SESSION_TIMEOUT};
  var WARN = 30;
  var lastActive = Date.now();
  var lastPing = Date.now();
  var csrf = ${safeJsonForScript(session.csrf)};
  var badge = document.getElementById('sb-admin-timer');
  function ping() {
    lastPing = Date.now();
    fetch('../api/tickets.php?action=ping', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: '{}'
    }).then(function (r) {
      if (r.status === 401 || r.status === 403) window.location.href = 'logout.php?expired=1';
    }).catch(function () {});
  }
  function touch() {
    var now = Date.now();
    lastActive = now;
    if (now - lastPing > 10000) ping();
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
    if (elapsed >= TIMEOUT) window.location.href = 'logout.php?expired=1';
  }, 1000);
})();
</script>
</body>
</html>`;
}

function renderLoginPage(session, error = '', notice = '', rememberedUser = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin login — Smart Bus</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    padding: 1.5rem;
    font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    color: #0f172a;
    background: #080b10;
    -webkit-font-smoothing: antialiased;
  }
  .al-shell {
    width: 100%; max-width: 960px; display: grid; grid-template-columns: 1fr;
    background: #111620; border: 1px solid #1e2736; border-radius: 20px; overflow: hidden;
    box-shadow: 0 32px 64px -24px rgba(0, 0, 0, 0.72);
  }
  @media (min-width: 820px) { .al-shell { grid-template-columns: 1.05fr 1fr; } }
  .al-media {
    position: relative; display: none; min-height: 520px; background: #080b10; overflow: hidden;
  }
  @media (min-width: 820px) { .al-media { display: flex; flex-direction: column; justify-content: flex-end; padding: 2.5rem; } }
  .al-media img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; }
  .al-media-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8,11,16,0.22) 0%, rgba(8,11,16,0.88) 100%); }
  .al-media-copy { position: relative; z-index: 2; color: #f8fafc; }
  .al-media-kicker { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: #f59e0b; margin: 0 0 0.65rem; }
  .al-media-copy h2 { font-family: 'Outfit', sans-serif; font-size: 1.85rem; line-height: 1.15; letter-spacing: -0.025em; margin: 0; }
  .al-media-copy p { font-size: 0.9rem; line-height: 1.55; color: #cbd5e1; margin: 0.65rem 0 0; }
  .al-card { padding: 2.5rem 2.25rem; background: #ffffff; color: #0f172a; display: flex; flex-direction: column; justify-content: center; }
  @media (min-width: 640px) { .al-card { padding: 3rem 3rem; } }
  .al-brand { display: inline-flex; align-items: center; gap: 0.7rem; margin-bottom: 1.75rem; }
  .al-logo { width: 2.75rem; height: 2.75rem; display: flex; align-items: center; justify-content: center; background: #0d1117; border: 1px solid #2b3544; border-radius: 0.7rem; overflow: hidden; box-shadow: 0 6px 14px -6px rgba(13,17,23,0.5); }
  .al-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .al-brand-text { font-family: 'Outfit', sans-serif; font-weight: 700; font-size: 1.05rem; color: #0f172a; line-height: 1.1; }
  .al-title { margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.75rem; font-weight: 700; letter-spacing: -0.025em; color: #0f172a; }
  .al-sub { margin: 0.35rem 0 0; font-size: 0.9rem; color: #526071; }
  .al-alert { margin-top: 1.1rem; padding: 0.75rem 0.95rem; border-radius: 0.6rem; font-size: 0.84rem; font-weight: 600; line-height: 1.45; }
  .al-alert-warn { background: #fef3c7; border: 1px solid #fcd34d; color: #78350f; }
  .al-alert-err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
  .al-form { margin-top: 1.75rem; }
  .al-field + .al-field { margin-top: 1.15rem; }
  .al-label { display: block; margin: 0 0 0.45rem; font-size: 0.82rem; font-weight: 600; color: #334155; }
  .al-input-wrap { position: relative; }
  .al-icon { position: absolute; left: 0.9rem; top: 50%; transform: translateY(-50%); width: 1.1rem; height: 1.1rem; color: #64748b; pointer-events: none; }
  .al-input { width: 100%; height: 2.9rem; padding: 0 0.95rem 0 2.65rem; font-family: inherit; font-size: 0.92rem; font-weight: 500; color: #0f172a; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 0.55rem; outline: none; transition: border-color 0.15s, box-shadow 0.15s, background 0.15s; }
  .al-input:focus { background: #fff; border-color: #d97706; box-shadow: 0 0 0 3px rgba(217,119,6,0.18); }
  .al-input.al-pw { padding-right: 2.8rem; }
  .al-eye { position: absolute; right: 0.45rem; top: 50%; transform: translateY(-50%); width: 2.1rem; height: 2.1rem; display: flex; align-items: center; justify-content: center; background: none; border: 0; border-radius: 0.45rem; color: #64748b; cursor: pointer; }
  .al-eye:hover { background: #eef2f6; color: #0f172a; }
  .al-eye svg { width: 1.1rem; height: 1.1rem; }
  .al-submit { width: 100%; margin-top: 1.4rem; height: 2.95rem; border: 0; border-radius: 0.55rem; cursor: pointer; font-family: inherit; font-size: 0.94rem; font-weight: 600; color: #fff; background: #151b23; transition: background 0.15s; }
  .al-submit:hover { background: #0d1117; }
  .al-hint { margin: 1rem 0 0; font-size: 0.8rem; font-family: 'JetBrains Mono', monospace; color: #64748b; text-align: center; }
  .al-back { display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem; margin-top: 1.25rem; font-size: 0.85rem; font-weight: 600; color: #b45309; text-decoration: none; }
  .al-back:hover { text-decoration: underline; }
  .al-back svg { width: 1rem; height: 1rem; }
</style>
</head>
<body>
  <div class="al-shell">
    <aside class="al-media" aria-hidden="true">
      <img src="../assets/img/coach_lineup_obsidian.jpg" alt="">
      <div class="al-media-scrim"></div>
      <div class="al-media-copy">
        <p class="al-media-kicker">Dispatch &amp; Fleet Operations</p>
        <h2>Smart Bus Express Control Center</h2>
        <p>Manage daily departures, passenger manifests, payment confirmations, and coach assignments across 14 Ethiopian cities.</p>
      </div>
    </aside>
    <main class="al-card">
      <div class="al-brand">
        <div class="al-logo"><img src="../assets/img/smart_bus_emblem.jpg?v=3" alt="Smart Bus Express"></div>
        <span class="al-brand-text">Smart Bus Express</span>
      </div>
      <h1 class="al-title">Sign in to Operations</h1>
      <p class="al-sub">Authorized staff portal for dispatch and ticketing.</p>
      ${notice ? `<div class="al-alert al-alert-warn" role="status">${h(notice)}</div>` : ''}
      ${error ? `<div class="al-alert al-alert-err" role="alert">${h(error)}</div>` : ''}
      <form method="post" action="login.php" class="al-form" autocomplete="on">
        ${csrfField(session)}
        <div class="al-field">
          <label class="al-label" for="u">Username</label>
          <div class="al-input-wrap">
            <svg class="al-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.4 3.6-6 8-6s8 2.6 8 6"/></svg>
            <input class="al-input" id="u" name="username" type="text" required autofocus placeholder="Enter your username" value="${h(rememberedUser)}">
          </div>
        </div>
        <div class="al-field">
          <label class="al-label" for="p">Password</label>
          <div class="al-input-wrap">
            <svg class="al-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none"/></svg>
            <input class="al-input al-pw" id="p" name="password" type="password" required placeholder="Enter your password">
            <button type="button" class="al-eye" id="pwToggle" aria-label="Show password">
              <svg class="eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>
              <svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" style="display:none"><path d="M3 3l18 18"/><path d="M10.6 5.6A10.9 10.9 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17.8 17.8 0 0 1-3.2 4.1"/></svg>
            </button>
          </div>
        </div>
        <button type="submit" class="al-submit">Sign in</button>
        <p class="al-hint">Demo: admin / admin123</p>
        <div style="text-align:center">
          <a class="al-back" href="../">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>
            <span>Back to booking site</span>
          </a>
        </div>
      </form>
    </main>
  </div>
  <script>
    (function(){
      var p=document.getElementById('p'), t=document.getElementById('pwToggle');
      var o=t.querySelector('.eye-open'), f=t.querySelector('.eye-off');
      t.addEventListener('click',function(){
        var show=p.type==='password';
        p.type=show?'text':'password';
        o.style.display=show?'none':'';
        f.style.display=show?'':'none';
      });
    })();
  </script>
</body>
</html>`;
}

/* ----------------------------- login & logout ----------------------------- */

router.get('/login.php', (req, res) => {
  const { session } = getOrCreateSession(req, res);
  if (session.admin) return res.redirect('/admin/index.php');
  let notice = '';
  let error = '';
  if (req.query.expired) notice = 'Your session expired after 2 minutes 30 seconds of inactivity. Please log in again.';
  else if (req.query.disabled) error = 'This staff account is deactivated. Ask the administrator to activate it again.';
  else if (req.query.blocked) error = 'Access blocked: please log in here.';
  res.send(renderLoginPage(session, error, notice));
});

router.post('/login.php', (req, res) => {
  const { session } = getOrCreateSession(req, res);
  if (!checkCsrf(req, res, session)) return;
  const u = String(req.body?.username || '').trim();
  const pw = String(req.body?.password || '');
  const found = state.adminUsers.find((x) => x.username === u);
  if (found && found.is_active && bcrypt.compareSync(pw, found.password_hash)) {
    found.last_login_at = new Date().toISOString();
    session.admin = {
      id: found.id,
      username: found.username,
      name: found.full_name,
      email: found.email || '',
      role: ADMIN_ROLES[found.role] ? found.role : 'ADMIN',
      must_change: 0,
    };
    session.adminOriginal = null;
    session.adminLastActivity = Date.now();
    session.lastActivity = Date.now();
    return res.redirect('/admin/index.php');
  }
  res.send(renderLoginPage(session, 'Wrong username or password.', '', u));
});

router.get('/logout.php', (req, res) => {
  resetSession(req, res);
  res.redirect('/admin/login.php' + (req.query.expired ? '?expired=1' : ''));
});

router.post('/switch-back.php', (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  if (session.adminOriginal) {
    session.admin = session.adminOriginal;
    session.adminOriginal = null;
    setFlash(session, 'ok', 'Returned to Administrator account.');
  }
  res.redirect('/admin/index.php');
});

/* ------------------------------- dashboard -------------------------------- */

router.get(['/', '/index.php'], (req, res) => {
  const session = requireAdmin(req, res, 'dashboard');
  if (!session) return;
  expireUnpaid();
  const today = todayEat();
  const tomorrow = addDays(today, 1);
  ensureTrips(today, tomorrow);
  const role = session.admin.role;
  const can = (p) => adminCan(role, p);

  const cards = [];
  if (can('tickets_view')) {
    const sold = state.tickets.filter((t) => t.status === 'CONFIRMED' || t.status === 'BOARDED');
    cards.push(['Tickets sold', sold.length, 'ticket', 'bg-[#151B23] text-amber-400']);
    cards.push(['Passengers', sold.reduce((s, t) => s + Number(t.seat_count), 0), 'users', 'bg-sky-100 text-sky-800']);
    cards.push([
      'Cancelled / expired',
      `${state.tickets.filter((t) => t.status === 'CANCELLED').length} / ${state.tickets.filter((t) => t.status === 'EXPIRED').length}`,
      'x-circle',
      'bg-red-100 text-red-700',
    ]);
  }
  if (can('payments_review')) {
    const pending = state.tickets.filter((t) => t.status === 'PENDING_PAYMENT').length;
    const rev = state.payments
      .filter((p) => p.status === 'PAID')
      .filter((p) => {
        const tk = state.tickets.find((t) => t.id === p.ticket_id);
        return tk && (tk.status === 'CONFIRMED' || tk.status === 'BOARDED');
      })
      .reduce((s, p) => s + Number(p.amount_etb), 0);
    cards.push(['Pending payments', pending, 'hourglass', 'bg-orange-100 text-orange-800']);
    cards.push(['Revenue (ETB)', fmtMoney(rev), 'banknote', 'bg-amber-100 text-amber-800']);
  }
  if (can('boarding')) {
    cards.push(['Boarded today', state.tickets.filter((t) => t.travel_date === today && t.status === 'BOARDED').length, 'user-check', 'bg-sky-100 text-sky-800']);
    cards.push(['Ready to board today', state.tickets.filter((t) => t.travel_date === today && t.status === 'CONFIRMED').length, 'clipboard-check', 'bg-amber-100 text-amber-900']);
  }
  if (can('fleet')) {
    const onTrips = new Set(state.trips.filter((t) => t.travel_date === today && t.status !== 'CANCELLED' && t.bus_id).map((t) => t.bus_id)).size;
    cards.push(['Buses on trips today', `${onTrips} / ${state.buses.filter((b) => b.is_active).length}`, 'bus', 'bg-violet-100 text-violet-800']);
    cards.push(['Buses under maintenance', state.buses.filter((b) => b.operational_status === 'MAINTENANCE').length, 'wrench', 'bg-red-100 text-red-700']);
  }
  if (can('trips')) {
    cards.push(['Trips today', state.trips.filter((t) => t.travel_date === today && t.status !== 'CANCELLED').length, 'calendar-check', 'bg-amber-100 text-amber-900']);
    cards.push(['Trips tomorrow', state.trips.filter((t) => t.travel_date === tomorrow && t.status !== 'CANCELLED').length, 'calendar-days', 'bg-sky-100 text-sky-800']);
  }
  if (can('sales')) {
    cards.push(['Active promo codes', state.promoCodes.filter((p) => p.is_active).length, 'tag', 'bg-amber-50 text-amber-800']);
    cards.push(['Travel extras on sale', state.travelExtras.filter((x) => x.is_active).length, 'gift', 'bg-slate-200 text-slate-800']);
  }

  const recentTickets = [...state.tickets]
    .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at))
    .slice(0, 8)
    .map(formatTicket);

  const todayTrips = state.trips
    .filter((t) => t.travel_date === today && t.status !== 'CANCELLED')
    .sort((a, b) => a.departure_time.localeCompare(b.departure_time))
    .slice(0, 8)
    .map((tr) => {
      const r = getTripRow(tr.id);
      const b = tr.bus_id ? state.buses.find((x) => x.id === tr.bus_id) : null;
      return { ...r, bus_number: b?.bus_number || 'Not assigned' };
    });

  const body = `
<div class="glass-card p-5 sm:p-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="sb-title text-xl">${h(adminRoleLabel(role))} overview</h2>
      <p class="text-sm sb-sub mt-1">${h(ADMIN_ROLES[role]?.desc || '')}</p>
    </div>
    <div class="flex flex-wrap gap-2">
      ${can('tickets_view') ? '<a href="tickets.php" class="px-4 py-2 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-xs font-extrabold">Open bookings</a>' : ''}
      ${can('payments_review') ? '<a href="payments.php" class="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-[#0D1117] text-xs font-extrabold shadow">Review payments</a>' : ''}
      ${can('boarding') ? '<a href="boarding.php" class="px-4 py-2 rounded-full bg-slate-800 text-white text-xs font-extrabold">Boarding check</a>' : ''}
      ${can('fleet') ? '<a href="fleet.php" class="px-4 py-2 rounded-full bg-slate-700 text-white text-xs font-extrabold">Bus availability</a>' : ''}
      ${can('trips') ? '<a href="trips.php" class="px-4 py-2 rounded-full bg-slate-600 text-white text-xs font-extrabold">Trips and schedules</a>' : ''}
    </div>
  </div>
</div>
<div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
  ${cards
    .map(
      (c) => `<div class="glass-card p-5 flex items-center gap-4">
      <span class="w-12 h-12 rounded-full flex items-center justify-center ${c[3]}"><i data-lucide="${h(c[2])}" class="w-5 h-5"></i></span>
      <div class="min-w-0"><div class="sb-title text-2xl truncate">${h(c[1])}</div><div class="text-xs sb-sub">${h(c[0])}</div></div>
    </div>`
    )
    .join('')}
</div>
${
  can('fleet')
    ? `<div class="glass-card p-5 sm:p-6 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div><h2 class="sb-title text-xl">Bus status</h2><p class="text-xs sb-sub">Current fleet state.</p></div>
          <a href="fleet.php" class="text-sm font-extrabold underline">Open bus availability</a>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          ${state.buses
            .slice(0, 8)
            .map((b) => {
              const drv = state.drivers.find((d) => d.id === b.driver_id);
              const maint = b.operational_status === 'MAINTENANCE';
              return `<div class="p-3.5 rounded-2xl bg-white/70 border border-slate-200">
                <div class="font-extrabold text-sm truncate">${h(b.bus_number)}</div>
                <div class="text-xs sb-sub truncate">${h(b.plate_number)} · ${h(drv?.full_name || '')}</div>
                <span class="inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${maint ? 'bg-red-100 text-red-700' : 'bg-[#151B23] text-white'}">${maint ? 'Maintenance' : 'Active'}</span>
              </div>`;
            })
            .join('')}
        </div>
      </div>`
    : ''
}
${
  can('trips')
    ? `<div class="glass-card overflow-hidden">
        <div class="flex items-center justify-between px-5 pt-5"><h2 class="sb-title text-xl">Today's trips</h2><a class="font-extrabold text-sm underline" href="trips.php">View all</a></div>
        <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
          <thead><tr class="text-left text-xs sb-sub border-b border-slate-200"><th class="px-5 py-2">Departs</th><th class="px-3 py-2">Route</th><th class="px-3 py-2">Bay</th><th class="px-3 py-2">Bus</th><th class="px-3 py-2">Status</th></tr></thead>
          <tbody>
          ${
            todayTrips.length
              ? todayTrips
                  .map(
                    (t) => `<tr class="border-b border-slate-100">
                  <td class="px-5 py-2.5 font-extrabold">${h(t.departure_time.slice(0, 5))}</td>
                  <td class="px-3 py-2.5 font-semibold">${h(t.from_city)} → ${h(t.to_city)}</td>
                  <td class="px-3 py-2.5 font-semibold">${h(t.bay || '—')}</td>
                  <td class="px-3 py-2.5 font-semibold">${h(t.bus_number)}</td>
                  <td class="px-3 py-2.5 font-semibold">${h(t.status)}</td></tr>`
                  )
                  .join('')
              : '<tr><td colspan="5" class="px-5 py-8 text-center sb-sub font-bold">No trips scheduled today.</td></tr>'
          }
          </tbody></table></div></div>`
    : ''
}
${
  can('tickets_view')
    ? `<div class="glass-card overflow-hidden">
        <div class="flex items-center justify-between px-5 pt-5"><h2 class="sb-title text-xl">Recent tickets</h2><a class="font-extrabold text-sm underline" href="tickets.php">View all</a></div>
        <div class="sb-tablewrap mt-3"><table class="w-full text-sm">
          <thead><tr class="text-left text-xs sb-sub border-b border-slate-200"><th class="px-5 py-2">Ticket</th><th class="px-3 py-2">Passenger</th><th class="px-3 py-2">Route</th><th class="px-3 py-2">Date</th><th class="px-3 py-2">Total</th><th class="px-3 py-2">Reference</th><th class="px-3 py-2">Status</th></tr></thead>
          <tbody>
          ${
            recentTickets.length
              ? recentTickets
                  .map(
                    (t) => `<tr class="border-b border-slate-100 hover:bg-white/60">
                  <td class="px-5 py-3 font-extrabold"><a class="underline" href="tickets.php?id=${encodeURIComponent(t.ticketId)}">${h(t.ticketId)}</a></td>
                  <td class="px-3 py-3 font-semibold">${h(t.passenger.fullName)}</td>
                  <td class="px-3 py-3 font-semibold whitespace-nowrap">${h(t.from)} → ${h(t.to)}</td>
                  <td class="px-3 py-3 font-semibold">${h(t.travelDate)}</td>
                  <td class="px-3 py-3 font-extrabold">${fmtMoney(t.totalPrice)}</td>
                  <td class="px-3 py-3 font-mono text-xs font-bold">${h(t.paymentReference || '—')}</td>
                  <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${TICKET_BADGE[t.status] || ''}">${h(STATUS_LABELS[t.status] || t.status)}</span></td></tr>`
                  )
                  .join('')
              : '<tr><td colspan="7" class="px-5 py-10 text-center sb-sub font-bold">No tickets yet — book one on the website.</td></tr>'
          }
          </tbody></table></div></div>`
    : ''
}`;

  res.send(renderAdminLayout(session, 'Dashboard', 'dashboard', body));
});

/* -------------------------------- tickets --------------------------------- */

router.get('/tickets.php', (req, res) => {
  const session = requireAdmin(req, res, 'tickets_view');
  if (!session) return;
  expireUnpaid();
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim();
  const list = [...state.tickets]
    .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at))
    .map(formatTicket)
    .filter((t) => (!statusFilter || t.status === statusFilter))
    .filter(
      (t) =>
        !q ||
        t.ticketId.toLowerCase().includes(q) ||
        t.passenger.fullName.toLowerCase().includes(q) ||
        t.passenger.phone.toLowerCase().includes(q)
    );

  const canManage = adminCan(session.admin.role, 'tickets_manage');
  const body = `
<div class="glass-card p-5">
  <form method="get" class="flex flex-wrap gap-3 items-center">
    <input name="q" value="${h(req.query.q || '')}" placeholder="Search ticket code, name, or phone..." class="px-4 py-2 rounded-full border border-slate-300 bg-white text-sm flex-1 min-w-[200px]">
    <select name="status" class="px-4 py-2 rounded-full border border-slate-300 bg-white text-sm">
      <option value="">All statuses</option>
      ${Object.entries(STATUS_LABELS)
        .map(([k, v]) => `<option value="${k}"${statusFilter === k ? ' selected' : ''}>${h(v)}</option>`)
        .join('')}
    </select>
    <button class="px-5 py-2 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-sm font-extrabold">Filter</button>
  </form>
</div>
<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-slate-200">
      <th class="px-5 py-3">Ticket</th><th class="px-3 py-3">Passenger</th><th class="px-3 py-3">Route</th><th class="px-3 py-3">Date</th><th class="px-3 py-3">Seats</th><th class="px-3 py-3">Total</th><th class="px-3 py-3">Status</th>${canManage ? '<th class="px-3 py-3">Action</th>' : ''}
    </tr></thead>
    <tbody>
    ${
      list.length
        ? list
            .map(
              (t) => `<tr class="border-b border-slate-100 hover:bg-white/60">
                <td class="px-5 py-3 font-extrabold font-mono text-xs">${h(t.ticketId)}</td>
                <td class="px-3 py-3"><div class="font-bold">${h(t.passenger.fullName)}</div><div class="text-xs sb-sub">${h(t.passenger.phone)}</div></td>
                <td class="px-3 py-3 font-semibold">${h(t.from)} → ${h(t.to)}</td>
                <td class="px-3 py-3">${h(t.travelDate)} · ${h(t.departureTime)}</td>
                <td class="px-3 py-3 font-mono text-xs">${h(t.seats.join(', '))}</td>
                <td class="px-3 py-3 font-extrabold">${fmtMoney(t.totalPrice)} ETB</td>
                <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${TICKET_BADGE[t.status] || ''}">${h(STATUS_LABELS[t.status] || t.status)}</span></td>
                ${
                  canManage
                    ? `<td class="px-3 py-3">
                        <form method="post" action="tickets.php" class="flex gap-1.5 items-center">
                          ${csrfField(session)}
                          <input type="hidden" name="code" value="${h(t.ticketId)}">
                          <select name="status" class="px-2 py-1 rounded-full border border-slate-300 bg-white text-xs">
                            <option value="PENDING_PAYMENT"${t.status === 'PENDING_PAYMENT' ? ' selected' : ''}>Pending</option>
                            <option value="CONFIRMED"${t.status === 'CONFIRMED' ? ' selected' : ''}>Confirmed</option>
                            <option value="BOARDED"${t.status === 'BOARDED' ? ' selected' : ''}>Boarded</option>
                            <option value="CANCELLED"${t.status === 'CANCELLED' ? ' selected' : ''}>Cancelled</option>
                          </select>
                          <button class="px-3 py-1 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-xs font-bold">Save</button>
                        </form>
                      </td>`
                    : ''
                }
              </tr>`
            )
            .join('')
        : '<tr><td colspan="8" class="px-5 py-10 text-center sb-sub font-bold">No matching tickets found.</td></tr>'
    }
    </tbody>
  </table></div>
</div>`;

  res.send(renderAdminLayout(session, 'Tickets', 'tickets', body));
});

router.post('/tickets.php', (req, res) => {
  const session = requireAdmin(req, res, 'tickets_manage');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  try {
    adminSetTicketStatus(String(req.body.code || '').toUpperCase(), String(req.body.status || ''), session.admin.username);
    setFlash(session, 'ok', 'Ticket status updated.');
  } catch (e) {
    setFlash(session, 'err', e.message);
  }
  res.redirect('/admin/tickets.php');
});

/* ------------------------------- payments --------------------------------- */

router.get('/payments.php', (req, res) => {
  const session = requireAdmin(req, res, 'payments_review');
  if (!session) return;
  expireUnpaid();
  const rows = [...state.payments]
    .sort((a, b) => (a.status === 'PENDING' ? -1 : 1) - (b.status === 'PENDING' ? -1 : 1) || b.id - a.id)
    .map((p) => {
      const tk = state.tickets.find((t) => t.id === p.ticket_id);
      const pm = state.paymentMethods.find((m) => m.code === p.method_code);
      return { p, tk, pm };
    })
    .filter((x) => x.tk);

  const body = `<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-slate-200">
      <th class="px-5 py-3">Ticket</th><th class="px-3 py-3">Passenger</th><th class="px-3 py-3">Method</th><th class="px-3 py-3">Reference</th><th class="px-3 py-3">Amount</th><th class="px-3 py-3">Status</th><th class="px-3 py-3">Action</th>
    </tr></thead>
    <tbody>
    ${
      rows.length
        ? rows
            .map(
              ({ p, tk, pm }) => `<tr class="border-b border-slate-100">
                <td class="px-5 py-3 font-mono text-xs font-extrabold">${h(tk.ticket_code)}</td>
                <td class="px-3 py-3 font-semibold">${h(tk.passenger_name)}</td>
                <td class="px-3 py-3">${h(pm?.name || p.method_code)}</td>
                <td class="px-3 py-3 font-mono text-xs">${h(p.reference || '—')}</td>
                <td class="px-3 py-3 font-extrabold">${fmtMoney(p.amount_etb)} ETB</td>
                <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${PAY_BADGE[p.status] || ''}">${h(p.status)}</span></td>
                <td class="px-3 py-3">
                  ${
                    p.status === 'PENDING' && tk.status === 'PENDING_PAYMENT'
                      ? `<div class="flex gap-1.5">
                          <form method="post" action="payments.php">${csrfField(session)}<input type="hidden" name="ticket_id" value="${tk.id}"><input type="hidden" name="op" value="confirm"><button class="px-3 py-1 rounded-full bg-amber-500 text-[#0D1117] text-xs font-bold">Confirm</button></form>
                          <form method="post" action="payments.php">${csrfField(session)}<input type="hidden" name="ticket_id" value="${tk.id}"><input type="hidden" name="op" value="void"><button class="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold">Reject</button></form>
                        </div>`
                      : '<span class="text-xs sb-sub">—</span>'
                  }
                </td>
              </tr>`
            )
            .join('')
        : '<tr><td colspan="7" class="px-5 py-10 text-center sb-sub font-bold">No payments recorded yet.</td></tr>'
    }
    </tbody>
  </table></div>
</div>`;
  res.send(renderAdminLayout(session, 'Payments', 'payments', body));
});

router.post('/payments.php', (req, res) => {
  const session = requireAdmin(req, res, 'payments_review');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  try {
    const id = Number(req.body.ticket_id);
    if (req.body.op === 'confirm') {
      confirmPayment(id, session.admin.username);
      setFlash(session, 'ok', 'Payment confirmed and ticket marked CONFIRMED.');
    } else if (req.body.op === 'void') {
      voidPayment(id, `Rejected by ${session.admin.username}`);
      setFlash(session, 'ok', 'Pending payment rejected and seats released.');
    }
  } catch (e) {
    setFlash(session, 'err', e.message);
  }
  res.redirect('/admin/payments.php');
});

/* ------------------------------- boarding --------------------------------- */

router.get('/boarding.php', (req, res) => {
  const session = requireAdmin(req, res, 'boarding');
  if (!session) return;
  expireUnpaid();
  const list = state.tickets
    .filter((t) => t.status === 'CONFIRMED' || t.status === 'BOARDED')
    .sort((a, b) => a.travel_date.localeCompare(b.travel_date) || a.departure_time.localeCompare(b.departure_time))
    .map(formatTicket);

  const body = `<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-slate-200">
      <th class="px-5 py-3">Ticket</th><th class="px-3 py-3">Passenger</th><th class="px-3 py-3">Route</th><th class="px-3 py-3">Departure</th><th class="px-3 py-3">Seats</th><th class="px-3 py-3">Status</th><th class="px-3 py-3">Gate action</th>
    </tr></thead>
    <tbody>
    ${
      list.length
        ? list
            .map(
              (t) => `<tr class="border-b border-slate-100">
                <td class="px-5 py-3 font-mono text-xs font-extrabold">${h(t.ticketId)}</td>
                <td class="px-3 py-3 font-semibold">${h(t.passenger.fullName)}</td>
                <td class="px-3 py-3">${h(t.from)} → ${h(t.to)}</td>
                <td class="px-3 py-3">${h(t.travelDate)} · ${h(t.departureTime)}</td>
                <td class="px-3 py-3 font-mono text-xs">${h(t.seats.join(', '))}</td>
                <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${TICKET_BADGE[t.status] || ''}">${h(STATUS_LABELS[t.status] || t.status)}</span></td>
                <td class="px-3 py-3">
                  <form method="post" action="boarding.php">${csrfField(session)}<input type="hidden" name="code" value="${h(t.ticketId)}">
                    <button class="px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white ${t.status === 'BOARDED' ? 'bg-amber-600' : 'bg-[#151B23] hover:bg-[#0D1117]'}">${t.status === 'BOARDED' ? 'Undo board' : 'Mark boarded'}</button>
                  </form>
                </td>
              </tr>`
            )
            .join('')
        : '<tr><td colspan="7" class="px-5 py-10 text-center sb-sub font-bold">No confirmed passengers ready for boarding.</td></tr>'
    }
    </tbody>
  </table></div>
</div>`;
  res.send(renderAdminLayout(session, 'Boarding check', 'boarding', body));
});

router.post('/boarding.php', (req, res) => {
  const session = requireAdmin(req, res, 'boarding');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  try {
    const next = toggleBoarding(String(req.body.code || '').toUpperCase(), session.admin.username);
    setFlash(session, 'ok', `Ticket marked as ${next}.`);
  } catch (e) {
    setFlash(session, 'err', e.message);
  }
  res.redirect('/admin/boarding.php');
});

/* --------------------------------- fleet ---------------------------------- */

router.get('/fleet.php', (req, res) => {
  const session = requireAdmin(req, res, 'fleet');
  if (!session) return;
  const body = `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
  ${state.buses
    .map((b) => {
      const drv = state.drivers.find((d) => d.id === b.driver_id);
      const maint = b.operational_status === 'MAINTENANCE';
      return `<div class="glass-card p-5 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="sb-title text-lg">${h(b.bus_number)}</h3>
            <p class="text-xs sb-sub">${h(b.model)} · ${h(b.plate_number)} · ${h(b.class_code)}</p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${maint ? 'bg-red-100 text-red-700' : 'bg-[#151B23] text-white'}">${maint ? 'Maintenance' : 'Active'}</span>
        </div>
        <div class="text-sm font-semibold">Driver: ${h(drv?.full_name || '—')} (${h(drv?.phone || '')})</div>
        <form method="post" action="fleet.php">
          ${csrfField(session)}
          <input type="hidden" name="bus_id" value="${h(b.id)}">
          <input type="hidden" name="status" value="${maint ? 'ACTIVE' : 'MAINTENANCE'}">
          <button class="w-full py-2 rounded-full text-xs font-extrabold text-white ${maint ? 'bg-[#151B23] hover:bg-[#0D1117]' : 'bg-amber-600'}">${maint ? 'Set Active' : 'Move to Maintenance'}</button>
        </form>
      </div>`;
    })
    .join('')}
</div>`;
  res.send(renderAdminLayout(session, 'Bus availability', 'fleet', body));
});

router.post('/fleet.php', (req, res) => {
  const session = requireAdmin(req, res, 'fleet');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  const bus = state.buses.find((b) => b.id === String(req.body.bus_id || ''));
  if (bus && (req.body.status === 'ACTIVE' || req.body.status === 'MAINTENANCE')) {
    bus.operational_status = req.body.status;
    setFlash(session, 'ok', `${bus.id} status updated to ${req.body.status}.`);
  }
  res.redirect('/admin/fleet.php');
});

/* --------------------------------- trips ---------------------------------- */

router.get('/trips.php', (req, res) => {
  const session = requireAdmin(req, res, 'trips');
  if (!session) return;
  const date = String(req.query.date || todayEat());
  ensureTrips(date, date);
  const trips = state.trips
    .filter((t) => t.travel_date === date)
    .sort((a, b) => a.departure_time.localeCompare(b.departure_time))
    .map((t) => getTripRow(t.id));

  const body = `
<div class="glass-card p-5">
  <form method="get" class="flex flex-wrap gap-3 items-center">
    <input type="date" name="date" value="${h(date)}" class="px-4 py-2 rounded-full border border-slate-300 bg-white text-sm">
    <button class="px-5 py-2 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-sm font-extrabold">Show trips</button>
  </form>
</div>
<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-slate-200">
      <th class="px-5 py-3">Departs</th><th class="px-3 py-3">Route</th><th class="px-3 py-3">Bay</th><th class="px-3 py-3">Bus</th><th class="px-3 py-3">Booked</th><th class="px-3 py-3">Status</th>
    </tr></thead>
    <tbody>
    ${trips
      .map(
        (t) => `<tr class="border-b border-slate-100">
          <td class="px-5 py-3 font-extrabold">${h(t.departure_time.slice(0, 5))}</td>
          <td class="px-3 py-3 font-semibold">${h(t.from_city)} → ${h(t.to_city)}</td>
          <td class="px-3 py-3">${h(t.bay || '—')}</td>
          <td class="px-3 py-3">
            <form method="post" action="trips.php" class="flex gap-1.5 items-center">
              ${csrfField(session)}
              <input type="hidden" name="trip_id" value="${t.id}">
              <input type="hidden" name="date" value="${h(date)}">
              <select name="bus_id" class="px-2 py-1 rounded-full border border-slate-300 bg-white text-xs">
                <option value="">Unassigned</option>
                ${state.buses.map((b) => `<option value="${h(b.id)}"${b.id === t.bus_id ? ' selected' : ''}>${h(b.id)} (${h(b.class_code)})</option>`).join('')}
              </select>
              <select name="status" class="px-2 py-1 rounded-full border border-slate-300 bg-white text-xs">
                ${['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'].map((s) => `<option value="${s}"${s === t.status ? ' selected' : ''}>${s}</option>`).join('')}
              </select>
              <button class="px-3 py-1 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-xs font-bold">Save</button>
            </form>
          </td>
          <td class="px-3 py-3">${t.booked_seats} / ${t.total_seats}</td>
          <td class="px-3 py-3 font-bold">${h(t.status)}</td>
        </tr>`
      )
      .join('')}
    </tbody>
  </table></div>
</div>`;
  res.send(renderAdminLayout(session, 'Trips', 'trips', body));
});

router.post('/trips.php', (req, res) => {
  const session = requireAdmin(req, res, 'trips');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  const trip = state.trips.find((t) => t.id === Number(req.body.trip_id));
  if (trip) {
    trip.bus_id = req.body.bus_id || null;
    if (['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'].includes(req.body.status)) {
      trip.status = req.body.status;
    }
    setFlash(session, 'ok', `Trip #${trip.id} updated.`);
  }
  res.redirect('/admin/trips.php?date=' + encodeURIComponent(String(req.body.date || todayEat())));
});

/* --------------------------------- staff ---------------------------------- */

router.get('/staff.php', (req, res) => {
  const session = requireAdmin(req, res, 'staff_manage');
  if (!session) return;
  const body = `<div class="glass-card overflow-hidden">
  <div class="sb-tablewrap"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-slate-200">
      <th class="px-5 py-3">Username</th><th class="px-3 py-3">Name</th><th class="px-3 py-3">Role</th><th class="px-3 py-3">Active</th><th class="px-3 py-3">Quick login</th>
    </tr></thead>
    <tbody>
    ${state.adminUsers
      .map(
        (u) => `<tr class="border-b border-slate-100">
          <td class="px-5 py-3 font-extrabold">${h(u.username)}</td>
          <td class="px-3 py-3">${h(u.full_name)}</td>
          <td class="px-3 py-3">${h(adminRoleLabel(u.role))}</td>
          <td class="px-3 py-3">${u.is_active ? 'Yes' : 'No'}</td>
          <td class="px-3 py-3">${
            u.id !== session.admin.id
              ? `<form method="post" action="staff.php">${csrfField(session)}<input type="hidden" name="switch_id" value="${u.id}"><button class="px-3 py-1 rounded-full bg-sky-600 text-white text-xs font-bold">Open as ${h(u.username)}</button></form>`
              : '<span class="text-xs sb-sub">Current</span>'
          }</td>
        </tr>`
      )
      .join('')}
    </tbody>
  </table></div>
</div>`;
  res.send(renderAdminLayout(session, 'Staff management', 'staff', body));
});

router.post('/staff.php', (req, res) => {
  const session = requireAdmin(req, res, 'staff_manage');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  const target = state.adminUsers.find((u) => u.id === Number(req.body.switch_id) && u.is_active);
  if (target) {
    if (!session.adminOriginal) session.adminOriginal = { ...session.admin };
    session.admin = {
      id: target.id,
      username: target.username,
      name: target.full_name,
      email: target.email || '',
      role: target.role,
      must_change: 0,
    };
    setFlash(session, 'ok', `Switched to ${target.full_name}.`);
  }
  res.redirect('/admin/index.php');
});

/* -------------------------------- account --------------------------------- */

router.get('/account.php', (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;
  const body = `<div class="glass-card p-6 max-w-lg space-y-4">
  <h2 class="sb-title text-xl">Change password</h2>
  <form method="post" action="account.php" class="space-y-3">
    ${csrfField(session)}
    <div><label class="text-xs font-bold block mb-1">Current password</label><input name="current" type="password" required class="w-full px-4 py-2 rounded-full border border-slate-300 bg-white"></div>
    <div><label class="text-xs font-bold block mb-1">New password</label><input name="next" type="password" minlength="6" required class="w-full px-4 py-2 rounded-full border border-slate-300 bg-white"></div>
    <button class="px-6 py-2.5 rounded-full bg-[#151B23] hover:bg-[#0D1117] text-white text-sm font-extrabold">Update password</button>
  </form>
</div>`;
  res.send(renderAdminLayout(session, 'Account', 'account', body));
});

router.post('/account.php', (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  const u = state.adminUsers.find((x) => x.id === session.admin.id);
  const cur = String(req.body.current || '');
  const next = String(req.body.next || '');
  if (!u || !bcrypt.compareSync(cur, u.password_hash)) {
    setFlash(session, 'err', 'Current password is incorrect.');
  } else if (next.length < 6) {
    setFlash(session, 'err', 'New password must be at least 6 characters.');
  } else {
    u.password_hash = bcrypt.hashSync(next, 10);
    u.must_change_password = 0;
    setFlash(session, 'ok', 'Password updated.');
  }
  res.redirect('/admin/account.php');
});

/* ---------------------------------- crud ---------------------------------- */

const CRUD_TITLES = {
  trip_schedules: ['Schedules', 'trips'],
  routes: ['Routes', 'trips'],
  buses: ['Buses', 'fleet'],
  drivers: ['Drivers', 'fleet'],
  cities: ['Cities', 'fleet'],
  bus_classes: ['Bus classes', 'fleet'],
  promo_codes: ['Promo codes', 'sales'],
  travel_extras: ['Travel extras', 'sales'],
  payment_methods: ['Payment methods', 'sales'],
};

router.get('/crud.php', (req, res) => {
  const e = String(req.query.e || 'buses');
  const meta = CRUD_TITLES[e] || ['Buses', 'fleet'];
  const session = requireAdmin(req, res, meta[1]);
  if (!session) return;

  let rows = [];
  if (e === 'buses') rows = state.buses;
  else if (e === 'drivers') rows = state.drivers;
  else if (e === 'cities') rows = state.cities;
  else if (e === 'bus_classes') rows = state.busClasses;
  else if (e === 'promo_codes') rows = state.promoCodes;
  else if (e === 'travel_extras') rows = state.travelExtras;
  else if (e === 'payment_methods') rows = state.paymentMethods;
  else if (e === 'routes') {
    rows = state.routes.map((r) => ({
      id: r.id,
      from: state.cities.find((c) => c.id === r.from_city_id)?.name,
      to: state.cities.find((c) => c.id === r.to_city_id)?.name,
      distance_km: r.distance_km,
      duration_hours: r.duration_hours,
      is_active: r.is_active,
    }));
  } else if (e === 'trip_schedules') {
    rows = state.tripSchedules.map((s) => {
      const r = state.routes.find((x) => x.id === s.route_id);
      return {
        id: s.id,
        route: `${state.cities.find((c) => c.id === r?.from_city_id)?.name || ''} → ${state.cities.find((c) => c.id === r?.to_city_id)?.name || ''}`,
        bus_id: s.bus_id || 'Unassigned',
        direction: s.direction,
        departure_time: s.departure_time,
        bay: s.bay,
      };
    });
  }

  const cols = rows.length ? Object.keys(rows[0]).filter((k) => k !== 'amenities' && k !== 'avatar_url' && k !== 'description' && k !== 'badge_color' && k !== 'accent') : [];
  const body = `<div class="glass-card overflow-hidden">
  <div class="px-5 pt-4 text-xs sb-sub">Showing ${rows.length} record(s) from the in-memory store.</div>
  <div class="sb-tablewrap mt-2"><table class="w-full text-sm">
    <thead><tr class="text-left text-xs sb-sub border-b border-slate-200">
      ${cols.map((c) => `<th class="px-4 py-3">${h(c.replace(/_/g, ' '))}</th>`).join('')}
    </tr></thead>
    <tbody>
    ${rows
      .map(
        (r) => `<tr class="border-b border-slate-100">${cols.map((c) => `<td class="px-4 py-2.5">${h(r[c] ?? '—')}</td>`).join('')}</tr>`
      )
      .join('')}
    </tbody>
  </table></div>
</div>`;
  res.send(renderAdminLayout(session, meta[0], e, body));
});

export default router;
