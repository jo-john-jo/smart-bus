/**
 * Smart Bus Express — Staff Management & Account routes.
 * Balanced light workspace with dark branded section headers and colorful role accents.
 */
import express from 'express';
import bcrypt from 'bcryptjs';
import { ADMIN_ROLES, adminRoleLabel, state } from '../../store.js';
import {
  checkCsrf,
  csrfField,
  fmtDateTime,
  h,
  initials,
  requireAdmin,
  setFlash,
  statusTag,
} from '../helpers.js';
import { renderAdminLayout } from '../layout.js';

const router = express.Router();

const ROLE_COLORS = ['amber', 'sky', 'indigo', 'copper', 'sky', 'indigo'];

/* ---------------------------- Staff Management ---------------------------- */

router.get('/staff.php', (req, res) => {
  const session = requireAdmin(req, res, 'staff_manage');
  if (!session) return;

  const roleEntries = Object.entries(ADMIN_ROLES);

  const body = `
    <details class="adm-card adm-disclosure overflow-hidden">
      <summary class="px-5 py-3.5 flex items-center justify-between gap-3 font-semibold text-sm text-slate-900 hover:bg-slate-50 transition">
        <span class="flex items-center gap-2.5"><span class="adm-icon-box adm-icon-amber !w-7 !h-7 !rounded-lg"><i data-lucide="user-plus" class="w-4 h-4"></i></span> Add Staff Account</span>
        <span class="text-xs text-amber-700 font-semibold">Click to expand</span>
      </summary>
      <form method="post" action="staff.php" class="px-5 pb-5 pt-4 border-t border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        ${csrfField()}
        <input type="hidden" name="op" value="create">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Username</label>
          <input name="username" required minlength="3" maxlength="32" pattern="[a-zA-Z0-9._-]+" placeholder="e.g. dawit.gate" class="adm-input font-mono">
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
          <input name="full_name" required maxlength="80" placeholder="Dawit Haile" class="adm-input">
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Email</label>
          <input name="email" type="email" maxlength="120" placeholder="dawit@smartbus.et" class="adm-input">
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Role</label>
          <select name="role" class="adm-select">
            ${roleEntries.map(([k, v]) => `<option value="${h(k)}">${h(v.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Temporary Password</label>
          <input name="password" type="password" required minlength="6" placeholder="Min 6 characters" class="adm-input">
        </div>
        <button class="adm-btn adm-btn-amber w-full">Create Account</button>
      </form>
    </details>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center justify-between">
        <h2 class="font-display font-bold text-sm text-white flex items-center gap-2"><i data-lucide="user-cog" class="w-4 h-4 text-sky-300"></i> Team Directory</h2>
        <span class="text-xs font-mono text-amber-300 tabular-nums">${state.adminUsers.length} account(s)</span>
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Staff Member</th>
              <th>Role</th>
              <th>Last Login</th>
              <th>Status</th>
              <th class="text-right">Manage</th>
            </tr>
          </thead>
          <tbody>
            ${state.adminUsers
              .map((u, idx) => {
                const isSelf = u.id === session.admin.id;
                const tone = ROLE_COLORS[idx % ROLE_COLORS.length];
                return `<tr>
                  <td>
                    <div class="flex items-center gap-3">
                      <div class="adm-icon-box adm-icon-${tone} !w-9 !h-9 font-display font-bold text-xs">${h(initials(u.full_name || u.username))}</div>
                      <div>
                        <div class="font-semibold text-slate-900">${h(u.full_name)} ${isSelf ? '<span class="text-xs font-semibold text-amber-700">(you)</span>' : ''}</div>
                        <div class="text-xs text-slate-500 font-mono">${h(u.username)}${u.email ? ` · ${h(u.email)}` : ''}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <form method="post" action="staff.php" class="inline-flex items-center gap-1.5">
                      ${csrfField()}
                      <input type="hidden" name="op" value="role">
                      <input type="hidden" name="user_id" value="${u.id}">
                      <select name="role" class="adm-select !w-auto !min-h-[30px] !py-0.5 !px-2 text-xs">
                        ${roleEntries.map(([k, v]) => `<option value="${h(k)}"${u.role === k ? ' selected' : ''}>${h(v.label)}</option>`).join('')}
                      </select>
                      <button class="adm-btn adm-btn-secondary adm-btn-sm">Set</button>
                    </form>
                  </td>
                  <td class="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">${h(fmtDateTime(u.last_login_at))}</td>
                  <td>${statusTag(u.is_active ? 'ACTIVE' : 'INACTIVE')}</td>
                  <td class="text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1.5">
                      ${
                        !isSelf && u.is_active
                          ? `<form method="post" action="staff.php">
                              ${csrfField()}
                              <input type="hidden" name="op" value="switch">
                              <input type="hidden" name="switch_id" value="${u.id}">
                              <button class="adm-btn adm-btn-sky adm-btn-sm">Open as</button>
                            </form>`
                          : ''
                      }
                      ${
                        !isSelf
                          ? `<form method="post" action="staff.php">
                              ${csrfField()}
                              <input type="hidden" name="op" value="toggle">
                              <input type="hidden" name="user_id" value="${u.id}">
                              <button class="adm-btn ${u.is_active ? 'adm-btn-danger' : 'adm-btn-secondary'} adm-btn-sm">${u.is_active ? 'Deactivate' : 'Activate'}</button>
                            </form>`
                          : '<span class="text-xs font-medium text-amber-700 px-2">Active session</span>'
                      }
                    </div>
                  </td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center gap-2">
        <i data-lucide="shield-check" class="w-4 h-4 text-indigo-300"></i>
        <h2 class="font-display font-bold text-sm text-white">Role Permissions Reference</h2>
      </div>
      <div class="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        ${roleEntries
          .map(
            ([k, v], i) => `<div class="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div class="font-bold ${i === 0 ? 'text-amber-700' : i % 2 === 0 ? 'text-indigo-700' : 'text-sky-700'}">${h(v.label)}</div>
              <p class="text-slate-600 mt-1.5 leading-relaxed">${h(v.desc)}</p>
            </div>`
          )
          .join('')}
      </div>
    </section>
  `;

  res.send(
    renderAdminLayout(session, 'Staff Management', 'staff', body, {
      breadcrumb: 'System',
      subtitle: 'Create staff accounts, assign operational roles, or preview the dashboard as any team member.',
    })
  );
});

router.post('/staff.php', (req, res) => {
  const session = requireAdmin(req, res, 'staff_manage');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;

  const op = String(req.body.op || 'switch');
  if (op === 'create') {
    const username = String(req.body.username || '').trim().toLowerCase();
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim();
    const role = ADMIN_ROLES[req.body.role] ? req.body.role : 'BOOKING_STAFF';
    const password = String(req.body.password || '');
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      setFlash(session, 'err', 'Username must be 3–32 letters, numbers, dots, underscores, or hyphens.');
    } else if (state.adminUsers.some((u) => u.username.toLowerCase() === username)) {
      setFlash(session, 'err', `Username "${username}" already exists.`);
    } else if (password.length < 6) {
      setFlash(session, 'err', 'Password must be at least 6 characters.');
    } else {
      state.adminUsers.push({
        id: state.nextIds.admin++,
        username,
        password_hash: bcrypt.hashSync(password, 10),
        full_name: fullName || username,
        email,
        role,
        is_active: 1,
        must_change_password: 0,
        last_login_at: null,
      });
      setFlash(session, 'ok', `Created staff account "${username}".`);
    }
    return res.redirect('/admin/staff.php');
  }

  if (op === 'role') {
    const u = state.adminUsers.find((x) => x.id === Number(req.body.user_id));
    if (u && ADMIN_ROLES[req.body.role]) {
      u.role = req.body.role;
      setFlash(session, 'ok', `Updated ${u.username}'s role to ${adminRoleLabel(u.role)}.`);
    }
    return res.redirect('/admin/staff.php');
  }

  if (op === 'toggle') {
    const id = Number(req.body.user_id);
    if (id === session.admin.id) {
      setFlash(session, 'err', 'You cannot deactivate your own active account.');
    } else {
      const u = state.adminUsers.find((x) => x.id === id);
      if (u) {
        u.is_active = u.is_active ? 0 : 1;
        setFlash(session, 'ok', `${u.username} is now ${u.is_active ? 'active' : 'deactivated'}.`);
      }
    }
    return res.redirect('/admin/staff.php');
  }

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
    setFlash(session, 'ok', `Viewing portal as ${target.full_name}.`);
    return res.redirect('/admin/index.php');
  }
  res.redirect('/admin/staff.php');
});

/* -------------------------------- Account --------------------------------- */

router.get('/account.php', (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;
  const user = state.adminUsers.find((x) => x.id === session.admin.id) || session.admin;

  const body = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <section class="adm-kpi adm-kpi-sky p-6 space-y-5">
        <div class="flex items-center gap-3.5">
          <div class="adm-icon-box adm-icon-amber !w-12 !h-12 !rounded-xl font-display font-bold text-base">${h(initials(user.full_name || user.name || user.username))}</div>
          <div>
            <h2 class="font-display font-bold text-lg text-slate-900">${h(user.full_name || user.name)}</h2>
            <p class="text-xs text-sky-700 font-semibold font-mono">${h(user.username)} · ${h(adminRoleLabel(user.role))}</p>
          </div>
        </div>
        <form method="post" action="account.php" class="space-y-4 pt-4 border-t border-slate-200">
          ${csrfField()}
          <input type="hidden" name="op" value="profile">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
            <input name="full_name" required maxlength="80" value="${h(user.full_name || user.name || '')}" class="adm-input">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
            <input name="email" type="email" maxlength="120" value="${h(user.email || '')}" class="adm-input">
          </div>
          <button class="adm-btn adm-btn-sky">Save Profile</button>
        </form>
      </section>

      <section class="adm-kpi adm-kpi-amber p-6 space-y-4">
        <div class="flex items-center gap-3">
          <span class="adm-icon-box adm-icon-amber !w-10 !h-10 !rounded-xl"><i data-lucide="key-round" class="w-4 h-4"></i></span>
          <div>
            <h2 class="font-display font-bold text-lg text-slate-900">Change Password</h2>
            <p class="text-xs text-slate-500">Use at least 6 characters for your account password.</p>
          </div>
        </div>
        <form method="post" action="account.php" class="space-y-4 pt-2">
          ${csrfField()}
          <input type="hidden" name="op" value="password">
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Current Password</label>
            <input name="current" type="password" required class="adm-input">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">New Password</label>
            <input name="next" type="password" minlength="6" required class="adm-input">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Confirm New Password</label>
            <input name="confirm" type="password" minlength="6" required class="adm-input">
          </div>
          <button class="adm-btn adm-btn-primary">Update Password</button>
        </form>
      </section>
    </div>
  `;

  res.send(
    renderAdminLayout(session, 'Account', 'account', body, {
      breadcrumb: 'System',
      subtitle: 'Manage your profile details and sign-in credentials.',
    })
  );
});

router.post('/account.php', (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;

  const u = state.adminUsers.find((x) => x.id === session.admin.id);
  if (!u) {
    setFlash(session, 'err', 'Account record not found.');
    return res.redirect('/admin/account.php');
  }

  if (req.body.op === 'profile') {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim();
    if (fullName.length < 2) {
      setFlash(session, 'err', 'Please enter a valid full name.');
    } else {
      u.full_name = fullName;
      u.email = email;
      session.admin.name = fullName;
      session.admin.email = email;
      setFlash(session, 'ok', 'Profile updated.');
    }
    return res.redirect('/admin/account.php');
  }

  const cur = String(req.body.current || '');
  const next = String(req.body.next || '');
  const confirm = String(req.body.confirm || '');
  if (!bcrypt.compareSync(cur, u.password_hash)) {
    setFlash(session, 'err', 'Current password is incorrect.');
  } else if (next.length < 6) {
    setFlash(session, 'err', 'New password must be at least 6 characters.');
  } else if (confirm && next !== confirm) {
    setFlash(session, 'err', 'New passwords do not match.');
  } else {
    u.password_hash = bcrypt.hashSync(next, 10);
    u.must_change_password = 0;
    setFlash(session, 'ok', 'Password updated successfully.');
  }
  res.redirect('/admin/account.php');
});

export default router;
