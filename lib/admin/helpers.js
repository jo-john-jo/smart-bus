/**
 * Smart Bus Express — Admin shared helpers, auth guards, CSRF, and formatting.
 */
import crypto from 'node:crypto';
import {
  ADMIN_ROLES,
  ADMIN_SESSION_TIMEOUT,
  adminCan,
  adminRoleLabel,
  escapeHtml,
  getOrCreateSession,
  isSameOriginRequest,
  signCsrfToken,
  state,
  verifyCsrfToken,
} from '../store.js';

export const STATUS_LABELS = {
  PENDING_PAYMENT: 'Pending payment',
  CONFIRMED: 'Confirmed',
  BOARDED: 'Boarded',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

export const TRIP_STATUSES = ['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'];

export const TRIP_STATUS_LABELS = {
  SCHEDULED: 'Scheduled',
  BOARDING: 'Boarding',
  DEPARTED: 'Departed',
  ARRIVED: 'Arrived',
  CANCELLED: 'Cancelled',
};

export function h(v) {
  return escapeHtml(v);
}

export function fmtMoney(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export function fmtTimeShort(t) {
  return String(t || '').slice(0, 5) || '—';
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toISOString().replace('T', ' ').slice(0, 16);
}

export function initials(name) {
  return String(name || 'SB')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('') || 'SB';
}

/**
 * Semantic status tag renderer for dark Obsidian surfaces
 * (Amber / Sky / Indigo / Copper / Slate / Crimson — zero green).
 */
export function statusTag(status) {
  const s = String(status || '').toUpperCase();
  const map = {
    PENDING_PAYMENT: { label: 'Pending payment', cls: 'adm-tag adm-tag-amber' },
    PENDING: { label: 'Pending', cls: 'adm-tag adm-tag-amber' },
    CONFIRMED: { label: 'Confirmed', cls: 'adm-tag adm-tag-sky' },
    PAID: { label: 'Paid', cls: 'adm-tag adm-tag-sky' },
    ACTIVE: { label: 'Active', cls: 'adm-tag adm-tag-sky' },
    BOARDED: { label: 'Boarded', cls: 'adm-tag adm-tag-amber-solid' },
    BOARDING: { label: 'Boarding', cls: 'adm-tag adm-tag-copper' },
    SCHEDULED: { label: 'Scheduled', cls: 'adm-tag adm-tag-indigo' },
    DEPARTED: { label: 'Departed', cls: 'adm-tag adm-tag-copper' },
    ARRIVED: { label: 'Arrived', cls: 'adm-tag adm-tag-sky' },
    REFUNDED: { label: 'Refunded', cls: 'adm-tag adm-tag-indigo' },
    CANCELLED: { label: 'Cancelled', cls: 'adm-tag adm-tag-red' },
    MAINTENANCE: { label: 'Maintenance', cls: 'adm-tag adm-tag-red' },
    EXPIRED: { label: 'Expired', cls: 'adm-tag adm-tag-slate' },
    VOID: { label: 'Void', cls: 'adm-tag adm-tag-slate' },
    INACTIVE: { label: 'Inactive', cls: 'adm-tag adm-tag-slate' },
  };
  const info = map[s] || { label: status || '—', cls: 'adm-tag adm-tag-slate' };
  return `<span class="${info.cls}">${h(info.label)}</span>`;
}

export function csrfField() {
  return `<input type="hidden" name="_csrf" value="${h(signCsrfToken('admin'))}">`;
}

export function checkCsrf(req, res, session) {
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

export function setFlash(session, type, msg) {
  session.flash = [type, msg];
}

export function takeFlash(session) {
  const f = session.flash;
  session.flash = null;
  return f;
}

export function refreshAdmin(session) {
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

export function requireAdmin(req, res, perm = null) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  const { session, sessionEvent } = getOrCreateSession(req, res);
  if (sessionEvent === 'admin_expired') {
    res.redirect('/admin/login.php?expired=1');
    return null;
  }
  if (!session.admin) {
    const isIndex = req.path === '/' || req.path === '/index.php';
    res.redirect('/admin/login.php' + (isIndex ? '' : '?blocked=1'));
    return null;
  }
  if (session.adminLastActivity > 0 && Date.now() - session.adminLastActivity > ADMIN_SESSION_TIMEOUT * 1000) {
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

export function navGroups() {
  return [
    {
      label: 'Overview',
      items: [
        ['index.php', 'Dashboard', 'layout-dashboard', 'dashboard', 'dashboard'],
        ['tickets.php', 'Tickets', 'ticket', 'tickets', 'tickets_view'],
        ['payments.php', 'Payments', 'credit-card', 'payments', 'payments_review'],
        ['boarding.php', 'Boarding Check', 'scan-line', 'boarding', 'boarding'],
      ],
    },
    {
      label: 'Fleet & Network',
      items: [
        ['fleet.php', 'Bus Availability', 'bus-front', 'fleet', 'fleet'],
        ['trips.php', 'Daily Trips', 'calendar-clock', 'trips', 'trips'],
        ['crud.php?e=trip_schedules', 'Schedules', 'repeat', 'trip_schedules', 'trips'],
        ['crud.php?e=routes', 'Routes', 'route', 'routes', 'trips'],
        ['crud.php?e=buses', 'Buses', 'bus', 'buses', 'fleet'],
        ['crud.php?e=drivers', 'Drivers', 'users', 'drivers', 'fleet'],
        ['crud.php?e=cities', 'Cities', 'map-pin', 'cities', 'fleet'],
        ['crud.php?e=bus_classes', 'Bus Classes', 'layers', 'bus_classes', 'fleet'],
      ],
    },
    {
      label: 'Sales & Catalog',
      items: [
        ['crud.php?e=promo_codes', 'Promo Codes', 'tag', 'promo_codes', 'sales'],
        ['crud.php?e=travel_extras', 'Travel Extras', 'gift', 'travel_extras', 'sales'],
        ['crud.php?e=payment_methods', 'Payment Methods', 'wallet', 'payment_methods', 'sales'],
      ],
    },
    {
      label: 'System',
      items: [
        ['staff.php', 'Staff Management', 'user-cog', 'staff', 'staff_manage'],
        ['account.php', 'Account', 'key-round', 'account', 'account'],
      ],
    },
  ];
}

export function renderEmptyState(iconName, title, subtitle, actionHtml = '') {
  return `
    <div class="px-6 py-14 text-center">
      <div class="w-12 h-12 mx-auto rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-3.5">
        <i data-lucide="${h(iconName)}" class="w-5 h-5"></i>
      </div>
      <div class="text-sm font-semibold text-slate-900">${h(title)}</div>
      <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">${h(subtitle)}</p>
      ${actionHtml ? `<div class="mt-4">${actionHtml}</div>` : ''}
    </div>`;
}
