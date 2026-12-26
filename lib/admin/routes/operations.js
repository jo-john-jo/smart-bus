/**
 * Smart Bus Express — Operations routes: Tickets, Payments, and Boarding Check.
 * Balanced light workspace with dark branded title bars and vibrant Amber / Sky / Indigo / Crimson accents.
 */
import express from 'express';
import {
  adminCan,
  adminSetTicketStatus,
  confirmPayment,
  expireUnpaid,
  formatTicket,
  state,
  todayEat,
  toggleBoarding,
  voidPayment,
} from '../../store.js';
import {
  STATUS_LABELS,
  checkCsrf,
  csrfField,
  fmtDateTime,
  fmtMoney,
  h,
  renderEmptyState,
  requireAdmin,
  setFlash,
  statusTag,
} from '../helpers.js';
import { renderAdminLayout } from '../layout.js';

const router = express.Router();

/* -------------------------------- Tickets -------------------------------- */

router.get('/tickets.php', (req, res) => {
  const session = requireAdmin(req, res, 'tickets_view');
  if (!session) return;
  expireUnpaid();

  const detailId = String(req.query.id || '').trim().toUpperCase();
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();

  const allTickets = [...state.tickets]
    .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at))
    .map(formatTicket);

  const selected = detailId ? allTickets.find((t) => t.ticketId.toUpperCase() === detailId) || null : null;

  const list = allTickets
    .filter((t) => !statusFilter || t.status === statusFilter)
    .filter(
      (t) =>
        !q ||
        t.ticketId.toLowerCase().includes(q) ||
        t.passenger.fullName.toLowerCase().includes(q) ||
        t.passenger.phone.toLowerCase().includes(q) ||
        (t.paymentReference || '').toLowerCase().includes(q) ||
        t.from.toLowerCase().includes(q) ||
        t.to.toLowerCase().includes(q)
    );

  const canManage = adminCan(session.admin.role, 'tickets_manage');
  const canPay = adminCan(session.admin.role, 'payments_review');

  const counts = {
    '': allTickets.length,
    PENDING_PAYMENT: allTickets.filter((t) => t.status === 'PENDING_PAYMENT').length,
    CONFIRMED: allTickets.filter((t) => t.status === 'CONFIRMED').length,
    BOARDED: allTickets.filter((t) => t.status === 'BOARDED').length,
    CANCELLED: allTickets.filter((t) => t.status === 'CANCELLED').length,
    EXPIRED: allTickets.filter((t) => t.status === 'EXPIRED').length,
  };

  const tabItems = [
    ['', 'All'],
    ['PENDING_PAYMENT', 'Pending'],
    ['CONFIRMED', 'Confirmed'],
    ['BOARDED', 'Boarded'],
    ['CANCELLED', 'Cancelled'],
    ['EXPIRED', 'Expired'],
  ];

  const detailCard = selected
    ? `<section class="adm-card-amber p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h2 class="font-mono font-bold text-lg text-slate-900">${h(selected.ticketId)}</h2>
              ${statusTag(selected.status)}
            </div>
            <p class="text-xs text-slate-600 mt-1">Issued ${h(fmtDateTime(selected.issuedAt))} · Payment ref: <span class="font-mono font-semibold text-slate-900">${h(selected.paymentReference || 'None')}</span></p>
          </div>
          <a href="tickets.php${statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ''}" class="adm-btn adm-btn-secondary adm-btn-sm">Close detail</a>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-amber-200 text-sm">
          <div>
            <div class="text-xs text-slate-500">Passenger</div>
            <div class="font-semibold text-slate-900 mt-0.5">${h(selected.passenger.fullName)}</div>
            <div class="text-xs text-sky-700 font-mono tabular-nums">${h(selected.passenger.phone)}</div>
          </div>
          <div>
            <div class="text-xs text-slate-500">Corridor &amp; Departure</div>
            <div class="font-semibold text-slate-900 mt-0.5">${h(selected.from)} → ${h(selected.to)}</div>
            <div class="text-xs text-slate-600 font-mono tabular-nums">${h(selected.travelDate)} · ${h(selected.departureTime)}</div>
          </div>
          <div>
            <div class="text-xs text-slate-500">Coach &amp; Seats</div>
            <div class="font-semibold text-slate-900 mt-0.5">${h(selected.busClass)} · ${h(selected.busNumber || selected.busId || '—')}</div>
            <div class="text-xs text-indigo-700 font-mono tabular-nums">Seats: ${h(selected.seats.join(', '))}</div>
          </div>
          <div>
            <div class="text-xs text-slate-500">Total Paid / Due</div>
            <div class="font-display font-bold text-lg text-amber-700 tabular-nums mt-0.5">${fmtMoney(selected.totalPrice)} ETB</div>
            <div class="text-xs text-slate-600">${h(state.paymentMethods.find((m) => m.code === selected.paymentMethod)?.name || selected.paymentMethod || 'Online')}</div>
          </div>
        </div>

        ${
          canManage || (canPay && selected.status === 'PENDING_PAYMENT')
            ? `<div class="pt-3 border-t border-amber-200 flex flex-wrap items-center gap-3">
                ${
                  canPay && selected.status === 'PENDING_PAYMENT'
                    ? `<form method="post" action="payments.php" class="inline">
                        ${csrfField()}
                        <input type="hidden" name="ticket_id" value="${h(state.tickets.find((x) => x.ticket_code === selected.ticketId)?.id || '')}">
                        <input type="hidden" name="op" value="confirm">
                        <input type="hidden" name="return_to" value="/admin/tickets.php?id=${encodeURIComponent(selected.ticketId)}">
                        <button class="adm-btn adm-btn-amber adm-btn-sm">Confirm Payment</button>
                      </form>`
                    : ''
                }
                ${
                  canManage
                    ? `<form method="post" action="tickets.php" class="flex flex-wrap items-center gap-2">
                        ${csrfField()}
                        <input type="hidden" name="code" value="${h(selected.ticketId)}">
                        <input type="hidden" name="return_to" value="/admin/tickets.php?id=${encodeURIComponent(selected.ticketId)}">
                        <select name="status" class="adm-select !w-auto !min-h-[32px] !py-1 text-xs">
                          ${Object.entries(STATUS_LABELS)
                            .filter(([k]) => k !== 'EXPIRED')
                            .map(([k, v]) => `<option value="${k}"${selected.status === k ? ' selected' : ''}>${h(v)}</option>`)
                            .join('')}
                        </select>
                        <button class="adm-btn adm-btn-primary adm-btn-sm">Update Status</button>
                      </form>`
                    : ''
                }
              </div>`
            : ''
        }
      </section>`
    : detailId
      ? `<div class="adm-banner-red px-4 py-3 text-sm">Ticket <strong class="font-mono">${h(detailId)}</strong> was not found.</div>`
      : '';

  const body = `
    ${detailCard}

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="adm-kpi adm-kpi-sky">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Total tickets</div>
            <div class="font-display font-bold text-2xl text-slate-900 tabular-nums mt-1">${counts['']}</div>
          </div>
          <span class="adm-icon-box adm-icon-sky"><i data-lucide="ticket" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-sky-700 font-medium mt-2">${counts.CONFIRMED} confirmed · ${counts.BOARDED} boarded</div>
      </div>
      <div class="adm-kpi adm-kpi-amber">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Awaiting payment</div>
            <div class="font-display font-bold text-2xl text-amber-700 tabular-nums mt-1">${counts.PENDING_PAYMENT}</div>
          </div>
          <span class="adm-icon-box adm-icon-amber"><i data-lucide="clock" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-slate-500 mt-2">Held pending verification</div>
      </div>
      <div class="adm-kpi adm-kpi-red">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Cancelled / Expired</div>
            <div class="font-display font-bold text-2xl text-slate-900 tabular-nums mt-1">${counts.CANCELLED + counts.EXPIRED}</div>
          </div>
          <span class="adm-icon-box adm-icon-red"><i data-lucide="x-circle" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-slate-500 mt-2">${counts.CANCELLED} cancelled · ${counts.EXPIRED} expired</div>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="adm-seg" role="tablist" aria-label="Filter tickets by status">
        ${tabItems
          .map(
            ([k, label]) =>
              `<a href="tickets.php${k || q ? `?${new URLSearchParams({ ...(k ? { status: k } : {}), ...(q ? { q } : {}) }).toString()}` : ''}" class="${statusFilter === k ? 'is-on' : ''}">${h(label)} <span class="font-mono text-[11px] opacity-75 tabular-nums">${counts[k]}</span></a>`
          )
          .join('')}
      </div>

      <form method="get" action="tickets.php" class="flex items-center gap-2 flex-1 sm:flex-initial min-w-[260px]">
        ${statusFilter ? `<input type="hidden" name="status" value="${h(statusFilter)}">` : ''}
        <input name="q" value="${h(req.query.q || '')}" placeholder="Search ticket, name, phone, route..." class="adm-input flex-1">
        <button class="adm-btn adm-btn-secondary">Search</button>
        ${q || statusFilter ? `<a href="tickets.php" class="adm-btn adm-btn-secondary" title="Clear filters">Reset</a>` : ''}
      </form>
    </div>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center justify-between">
        <h2 class="font-display font-bold text-sm text-white flex items-center gap-2"><i data-lucide="ticket" class="w-4 h-4 text-sky-300"></i> Ticket Bookings</h2>
        <span class="text-xs font-mono text-amber-300 tabular-nums">${list.length} showing</span>
      </div>
      ${
        list.length
          ? `<div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Passenger</th>
                    <th>Route</th>
                    <th>Departure</th>
                    <th class="text-right">Total</th>
                    <th>Status</th>
                    ${canManage ? '<th class="text-right">Manage</th>' : ''}
                  </tr>
                </thead>
                <tbody>
                  ${list
                    .map(
                      (t) => `<tr class="${selected && selected.ticketId === t.ticketId ? 'bg-amber-50' : ''}">
                        <td class="font-mono text-xs whitespace-nowrap">
                          <a href="tickets.php?id=${encodeURIComponent(t.ticketId)}${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}" class="adm-row-link">${h(t.ticketId)}</a>
                        </td>
                        <td>
                          <div class="font-semibold text-slate-900 whitespace-nowrap">${h(t.passenger.fullName)}</div>
                          <div class="text-xs text-sky-700 font-mono tabular-nums">${h(t.passenger.phone)}</div>
                        </td>
                        <td class="whitespace-nowrap">
                          <div class="text-slate-800">${h(t.from)} <span class="text-amber-600 font-bold">→</span> ${h(t.to)}</div>
                          <div class="text-xs text-indigo-700 font-mono tabular-nums">Seats ${h(t.seats.join(', '))}</div>
                        </td>
                        <td class="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">${h(t.travelDate)}<br><span class="text-amber-700 font-semibold">${h(t.departureTime)}</span></td>
                        <td class="text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">${fmtMoney(t.totalPrice)} ETB</td>
                        <td>${statusTag(t.status)}</td>
                        ${
                          canManage
                            ? `<td class="text-right whitespace-nowrap">
                                <form method="post" action="tickets.php" class="inline-flex items-center gap-1.5">
                                  ${csrfField()}
                                  <input type="hidden" name="code" value="${h(t.ticketId)}">
                                  <select name="status" class="adm-select !w-auto !min-h-[30px] !py-0.5 !px-2 text-xs">
                                    <option value="PENDING_PAYMENT"${t.status === 'PENDING_PAYMENT' ? ' selected' : ''}>Pending</option>
                                    <option value="CONFIRMED"${t.status === 'CONFIRMED' ? ' selected' : ''}>Confirmed</option>
                                    <option value="BOARDED"${t.status === 'BOARDED' ? ' selected' : ''}>Boarded</option>
                                    <option value="CANCELLED"${t.status === 'CANCELLED' ? ' selected' : ''}>Cancelled</option>
                                  </select>
                                  <button class="adm-btn adm-btn-primary adm-btn-sm">Save</button>
                                </form>
                              </td>`
                            : ''
                        }
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : renderEmptyState('ticket', 'No matching tickets', q || statusFilter ? 'Try clearing your search term or selecting another status tab.' : 'Passenger bookings made on the website will appear here.', q || statusFilter ? '<a href="tickets.php" class="adm-btn adm-btn-secondary adm-btn-sm">Clear filters</a>' : '')
      }
    </section>
  `;

  res.send(
    renderAdminLayout(session, 'Tickets', 'tickets', body, {
      breadcrumb: 'Operations',
      subtitle: 'Search bookings, inspect ticket details, and update reservation statuses.',
    })
  );
});

router.post('/tickets.php', (req, res) => {
  const session = requireAdmin(req, res, 'tickets_manage');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  const code = String(req.body.code || '').toUpperCase();
  try {
    adminSetTicketStatus(code, String(req.body.status || ''), session.admin.username);
    setFlash(session, 'ok', `Ticket ${code} status updated.`);
  } catch (e) {
    setFlash(session, 'err', e.message);
  }
  const ret = String(req.body.return_to || '');
  res.redirect(ret.startsWith('/admin/') ? ret : '/admin/tickets.php');
});

/* ------------------------------- Payments -------------------------------- */

router.get('/payments.php', (req, res) => {
  const session = requireAdmin(req, res, 'payments_review');
  if (!session) return;
  expireUnpaid();

  const statusFilter = String(req.query.status || '').trim().toUpperCase();
  const q = String(req.query.q || '').trim().toLowerCase();

  const priority = { PENDING: 0, PAID: 1, REFUNDED: 2, VOID: 3 };
  const allRows = [...state.payments]
    .sort((a, b) => (priority[a.status] ?? 9) - (priority[b.status] ?? 9) || b.id - a.id)
    .map((p) => {
      const tk = state.tickets.find((t) => t.id === p.ticket_id);
      const pm = state.paymentMethods.find((m) => m.code === p.method_code);
      return { p, tk, pm };
    })
    .filter((x) => x.tk);

  const counts = {
    '': allRows.length,
    PENDING: allRows.filter((x) => x.p.status === 'PENDING').length,
    PAID: allRows.filter((x) => x.p.status === 'PAID').length,
    REFUNDED: allRows.filter((x) => x.p.status === 'REFUNDED').length,
    VOID: allRows.filter((x) => x.p.status === 'VOID').length,
  };

  const rows = allRows
    .filter((x) => !statusFilter || x.p.status === statusFilter)
    .filter(
      (x) =>
        !q ||
        x.tk.ticket_code.toLowerCase().includes(q) ||
        x.tk.passenger_name.toLowerCase().includes(q) ||
        (x.p.reference || '').toLowerCase().includes(q) ||
        (x.pm?.name || x.p.method_code).toLowerCase().includes(q)
    );

  const totalPendingAmt = allRows
    .filter((x) => x.p.status === 'PENDING')
    .reduce((s, x) => s + Number(x.p.amount_etb || 0), 0);
  const totalPaidAmt = allRows
    .filter((x) => x.p.status === 'PAID')
    .reduce((s, x) => s + Number(x.p.amount_etb || 0), 0);

  const body = `
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="adm-kpi adm-kpi-amber">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Pending verification</div>
            <div class="font-display font-bold text-2xl text-amber-700 tabular-nums mt-1">${fmtMoney(totalPendingAmt)} ETB</div>
          </div>
          <span class="adm-icon-box adm-icon-amber"><i data-lucide="hourglass" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-amber-700 font-medium mt-2 tabular-nums">${counts.PENDING} transaction(s)</div>
      </div>
      <div class="adm-kpi adm-kpi-sky">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Confirmed revenue</div>
            <div class="font-display font-bold text-2xl text-slate-900 tabular-nums mt-1">${fmtMoney(totalPaidAmt)} ETB</div>
          </div>
          <span class="adm-icon-box adm-icon-sky"><i data-lucide="badge-check" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-sky-700 font-medium mt-2 tabular-nums">${counts.PAID} verified payment(s)</div>
      </div>
      <div class="adm-kpi adm-kpi-red">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Voided / Refunded</div>
            <div class="font-display font-bold text-2xl text-slate-900 tabular-nums mt-1">${counts.VOID + counts.REFUNDED}</div>
          </div>
          <span class="adm-icon-box adm-icon-red"><i data-lucide="rotate-ccw" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-slate-500 mt-2 tabular-nums">${counts.VOID} void · ${counts.REFUNDED} refunded</div>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="adm-seg">
        ${[
          ['', 'All'],
          ['PENDING', 'Pending'],
          ['PAID', 'Paid'],
          ['REFUNDED', 'Refunded'],
          ['VOID', 'Void'],
        ]
          .map(
            ([k, label]) =>
              `<a href="payments.php${k || q ? `?${new URLSearchParams({ ...(k ? { status: k } : {}), ...(q ? { q } : {}) }).toString()}` : ''}" class="${statusFilter === k ? 'is-on' : ''}">${h(label)} <span class="font-mono text-[11px] opacity-75 tabular-nums">${counts[k]}</span></a>`
          )
          .join('')}
      </div>

      <form method="get" action="payments.php" class="flex items-center gap-2 flex-1 sm:flex-initial min-w-[240px]">
        ${statusFilter ? `<input type="hidden" name="status" value="${h(statusFilter)}">` : ''}
        <input name="q" value="${h(req.query.q || '')}" placeholder="Search reference, ticket, name..." class="adm-input flex-1">
        <button class="adm-btn adm-btn-secondary">Search</button>
      </form>
    </div>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center justify-between">
        <h2 class="font-display font-bold text-sm text-white flex items-center gap-2"><i data-lucide="credit-card" class="w-4 h-4 text-amber-300"></i> Payment Ledger</h2>
        <span class="text-xs font-mono text-amber-300 tabular-nums">${rows.length} record(s)</span>
      </div>
      ${
        rows.length
          ? `<div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Passenger</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th class="text-right">Amount</th>
                    <th>Status</th>
                    <th class="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows
                    .map(
                      ({ p, tk, pm }) => `<tr>
                        <td class="font-mono text-xs whitespace-nowrap">
                          <a href="tickets.php?id=${encodeURIComponent(tk.ticket_code)}" class="adm-row-link">${h(tk.ticket_code)}</a>
                        </td>
                        <td class="font-semibold text-slate-900 whitespace-nowrap">${h(tk.passenger_name)}</td>
                        <td class="text-sky-700 font-medium whitespace-nowrap">${h(pm?.name || p.method_code)}</td>
                        <td class="font-mono text-xs text-slate-700 whitespace-nowrap">${h(p.reference || '—')}</td>
                        <td class="text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">${fmtMoney(p.amount_etb)} ETB</td>
                        <td>${statusTag(p.status)}</td>
                        <td class="text-right whitespace-nowrap">
                          ${
                            p.status === 'PENDING' && tk.status === 'PENDING_PAYMENT'
                              ? `<div class="inline-flex items-center gap-1.5">
                                  <form method="post" action="payments.php">
                                    ${csrfField()}
                                    <input type="hidden" name="ticket_id" value="${tk.id}">
                                    <input type="hidden" name="op" value="confirm">
                                    <button class="adm-btn adm-btn-amber adm-btn-sm">Confirm</button>
                                  </form>
                                  <form method="post" action="payments.php">
                                    ${csrfField()}
                                    <input type="hidden" name="ticket_id" value="${tk.id}">
                                    <input type="hidden" name="op" value="void">
                                    <button class="adm-btn adm-btn-danger adm-btn-sm">Reject</button>
                                  </form>
                                </div>`
                              : `<span class="text-xs text-slate-400">Reviewed</span>`
                          }
                        </td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : renderEmptyState('credit-card', 'No payments found', 'Transactions will show up here as passengers submit payment references.')
      }
    </section>
  `;

  res.send(
    renderAdminLayout(session, 'Payments', 'payments', body, {
      breadcrumb: 'Operations',
      subtitle: 'Verify mobile money and bank transfer references to release boarding passes.',
    })
  );
});

router.post('/payments.php', (req, res) => {
  const session = requireAdmin(req, res, 'payments_review');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  try {
    const id = Number(req.body.ticket_id);
    if (req.body.op === 'confirm') {
      confirmPayment(id, session.admin.username);
      setFlash(session, 'ok', 'Payment confirmed and ticket marked Confirmed.');
    } else if (req.body.op === 'void') {
      voidPayment(id, `Rejected by ${session.admin.username}`);
      setFlash(session, 'ok', 'Pending payment rejected and seats released.');
    }
  } catch (e) {
    setFlash(session, 'err', e.message);
  }
  const ret = String(req.body.return_to || '');
  res.redirect(ret.startsWith('/admin/') ? ret : '/admin/payments.php');
});

/* ------------------------------- Boarding -------------------------------- */

router.get('/boarding.php', (req, res) => {
  const session = requireAdmin(req, res, 'boarding');
  if (!session) return;
  expireUnpaid();

  const today = todayEat();
  const scope = String(req.query.scope || 'all');
  const q = String(req.query.q || '').trim().toLowerCase();

  const baseList = state.tickets
    .filter((t) => t.status === 'CONFIRMED' || t.status === 'BOARDED')
    .sort((a, b) => a.travel_date.localeCompare(b.travel_date) || a.departure_time.localeCompare(b.departure_time))
    .map(formatTicket);

  const scopedList = scope === 'today' ? baseList.filter((t) => t.travelDate === today) : baseList;
  const list = scopedList.filter(
    (t) =>
      !q ||
      t.ticketId.toLowerCase().includes(q) ||
      t.passenger.fullName.toLowerCase().includes(q) ||
      t.passenger.phone.toLowerCase().includes(q) ||
      t.seats.join(',').toLowerCase().includes(q) ||
      t.from.toLowerCase().includes(q) ||
      t.to.toLowerCase().includes(q)
  );

  const boardedCount = scopedList.filter((t) => t.status === 'BOARDED').length;
  const readyCount = scopedList.filter((t) => t.status === 'CONFIRMED').length;
  const pct = scopedList.length ? Math.round((boardedCount / scopedList.length) * 100) : 0;

  const body = `
    <div class="adm-hero p-5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div class="flex items-center gap-3">
          <span class="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0"><i data-lucide="scan-line" class="w-4 h-4"></i></span>
          <div>
            <div class="font-display font-bold text-white">Gate Check-In Progress</div>
            <div class="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
              <span class="text-amber-300 font-semibold">${boardedCount} boarded</span> · <span class="text-sky-300">${readyCount} waiting</span>
            </div>
          </div>
        </div>
        <span class="font-display font-bold text-xl text-amber-300 tabular-nums">${pct}%</span>
      </div>
      <div class="h-3 rounded-full bg-white/10 overflow-hidden">
        <div class="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-400 transition-all" style="width:${pct}%"></div>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="adm-seg">
        <a href="boarding.php?scope=all${q ? `&q=${encodeURIComponent(q)}` : ''}" class="${scope !== 'today' ? 'is-on' : ''}">All departures <span class="font-mono text-[11px] opacity-75 tabular-nums">${baseList.length}</span></a>
        <a href="boarding.php?scope=today${q ? `&q=${encodeURIComponent(q)}` : ''}" class="${scope === 'today' ? 'is-on' : ''}">Today (${h(today)})</a>
      </div>

      <form method="get" action="boarding.php" class="flex items-center gap-2 flex-1 sm:flex-initial min-w-[260px]">
        <input type="hidden" name="scope" value="${h(scope)}">
        <input name="q" value="${h(req.query.q || '')}" placeholder="Ticket code, name, seat, or phone..." class="adm-input flex-1">
        <button class="adm-btn adm-btn-secondary">Find</button>
      </form>
    </div>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center justify-between">
        <h2 class="font-display font-bold text-sm text-white flex items-center gap-2"><i data-lucide="users" class="w-4 h-4 text-indigo-300"></i> Gate Manifest</h2>
        <span class="text-xs font-mono text-amber-300 tabular-nums">${list.length} passenger(s)</span>
      </div>
      ${
        list.length
          ? `<div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Passenger</th>
                    <th>Route</th>
                    <th>Departure</th>
                    <th>Seats</th>
                    <th>Status</th>
                    <th class="text-right">Gate Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${list
                    .map(
                      (t) => `<tr>
                        <td class="font-mono text-xs whitespace-nowrap">
                          <a href="tickets.php?id=${encodeURIComponent(t.ticketId)}" class="adm-row-link">${h(t.ticketId)}</a>
                        </td>
                        <td>
                          <div class="font-semibold text-slate-900 whitespace-nowrap">${h(t.passenger.fullName)}</div>
                          <div class="text-xs text-sky-700 font-mono tabular-nums">${h(t.passenger.phone)}</div>
                        </td>
                        <td class="whitespace-nowrap text-slate-700">${h(t.from)} <span class="text-amber-600 font-bold">→</span> ${h(t.to)}</td>
                        <td class="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">${h(t.travelDate)} · <span class="text-amber-700 font-semibold">${h(t.departureTime)}</span></td>
                        <td class="font-mono text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">${h(t.seats.join(', '))}</td>
                        <td>${statusTag(t.status)}</td>
                        <td class="text-right whitespace-nowrap">
                          <form method="post" action="boarding.php">
                            ${csrfField()}
                            <input type="hidden" name="code" value="${h(t.ticketId)}">
                            <input type="hidden" name="scope" value="${h(scope)}">
                            <button class="adm-btn adm-btn-sm ${t.status === 'BOARDED' ? 'adm-btn-secondary' : 'adm-btn-amber'}">${t.status === 'BOARDED' ? 'Undo Board' : 'Mark Boarded'}</button>
                          </form>
                        </td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : renderEmptyState('scan-line', 'No passengers ready for boarding', scope === 'today' ? 'Switch to All departures to view upcoming confirmed tickets.' : 'Confirmed bookings will appear here for gate check-in.')
      }
    </section>
  `;

  res.send(
    renderAdminLayout(session, 'Boarding Check', 'boarding', body, {
      breadcrumb: 'Operations',
      subtitle: 'Verify passengers at the gate and track live boarding completion.',
    })
  );
});

router.post('/boarding.php', (req, res) => {
  const session = requireAdmin(req, res, 'boarding');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  try {
    const next = toggleBoarding(String(req.body.code || '').toUpperCase(), session.admin.username);
    setFlash(session, 'ok', `Passenger marked as ${STATUS_LABELS[next] || next}.`);
  } catch (e) {
    setFlash(session, 'err', e.message);
  }
  const scope = req.body.scope === 'today' ? '?scope=today' : '';
  res.redirect(`/admin/boarding.php${scope}`);
});

export default router;
