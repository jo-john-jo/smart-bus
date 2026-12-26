/**
 * Smart Bus Express — Admin Dashboard overview route.
 * Balanced light workspace: dark Obsidian hero welcome strip, colorful top-accent KPI cards,
 * dark branded section title bars with amber underline, and crisp readable white tables.
 */
import express from 'express';
import {
  ADMIN_ROLES,
  addDays,
  adminCan,
  adminRoleLabel,
  ensureTrips,
  formatTicket,
  getTripRow,
  state,
  todayEat,
} from '../../store.js';
import {
  fmtMoney,
  fmtTimeShort,
  h,
  renderEmptyState,
  requireAdmin,
  statusTag,
} from '../helpers.js';
import { renderAdminLayout } from '../layout.js';

const router = express.Router();

const CLASS_BAR_COLORS = [
  'bg-gradient-to-r from-amber-500 to-amber-400',
  'bg-gradient-to-r from-sky-600 to-sky-400',
  'bg-gradient-to-r from-indigo-600 to-indigo-400',
  'bg-gradient-to-r from-orange-600 to-amber-400',
  'bg-gradient-to-r from-slate-700 to-slate-500',
];

const CLASS_DOT_COLORS = [
  'bg-amber-500',
  'bg-sky-500',
  'bg-indigo-500',
  'bg-orange-500',
  'bg-slate-600',
];

router.get(['/', '/index.php'], (req, res) => {
  const session = requireAdmin(req, res, 'dashboard');
  if (!session) return;

  const today = todayEat();
  const tomorrow = addDays(today, 1);
  ensureTrips(today, tomorrow);
  const role = session.admin.role;
  const can = (p) => adminCan(role, p);

  const soldTickets = state.tickets.filter((t) => t.status === 'CONFIRMED' || t.status === 'BOARDED');
  const pendingCount = state.tickets.filter((t) => t.status === 'PENDING_PAYMENT').length;
  const totalRevenue = state.payments
    .filter((p) => p.status === 'PAID')
    .filter((p) => {
      const tk = state.tickets.find((t) => t.id === p.ticket_id);
      return tk && (tk.status === 'CONFIRMED' || tk.status === 'BOARDED');
    })
    .reduce((s, p) => s + Number(p.amount_etb || 0), 0);

  const activeBuses = state.buses.filter((b) => b.is_active && b.operational_status === 'ACTIVE').length;
  const maintBuses = state.buses.filter((b) => b.operational_status === 'MAINTENANCE').length;
  const totalPassengers = soldTickets.reduce((s, t) => s + Number(t.seat_count || 0), 0);
  const todayTripRows = state.trips
    .filter((t) => t.travel_date === today && t.status !== 'CANCELLED')
    .sort((a, b) => a.departure_time.localeCompare(b.departure_time));
  const boardedToday = state.tickets.filter((t) => t.travel_date === today && t.status === 'BOARDED').length;
  const readyToday = state.tickets.filter((t) => t.travel_date === today && t.status === 'CONFIRMED').length;

  const kpis = [];
  if (can('payments_review')) {
    kpis.push({
      label: 'Confirmed revenue',
      value: `${fmtMoney(totalRevenue)} ETB`,
      meta: `${soldTickets.length} paid booking(s)`,
      href: 'payments.php',
      tone: 'amber',
      icon: 'banknote',
      metaTone: 'text-amber-700 font-semibold',
    });
  }
  if (can('tickets_view')) {
    kpis.push({
      label: 'Passengers booked',
      value: fmtMoney(totalPassengers),
      meta: pendingCount > 0 ? `${pendingCount} awaiting payment` : 'All bookings settled',
      href: 'tickets.php',
      tone: 'sky',
      icon: 'users',
      metaTone: pendingCount > 0 ? 'text-amber-700 font-semibold' : 'text-sky-700 font-medium',
    });
  }
  if (can('boarding')) {
    kpis.push({
      label: 'Boarding today',
      value: `${boardedToday} / ${boardedToday + readyToday}`,
      meta: `${readyToday} remaining at gate`,
      href: 'boarding.php',
      tone: 'indigo',
      icon: 'scan-line',
      metaTone: 'text-indigo-700 font-medium',
    });
  }
  if (can('fleet')) {
    kpis.push({
      label: 'Fleet ready',
      value: `${activeBuses} / ${state.buses.length}`,
      meta: maintBuses > 0 ? `${maintBuses} in maintenance` : 'All coaches operational',
      href: 'fleet.php',
      tone: maintBuses > 0 ? 'red' : 'copper',
      icon: 'bus-front',
      metaTone: maintBuses > 0 ? 'text-red-700 font-semibold' : 'text-orange-700 font-medium',
    });
  } else if (can('trips')) {
    kpis.push({
      label: 'Trips today',
      value: String(todayTripRows.length),
      meta: `${state.trips.filter((t) => t.travel_date === tomorrow && t.status !== 'CANCELLED').length} scheduled tomorrow`,
      href: 'trips.php',
      tone: 'copper',
      icon: 'calendar-clock',
      metaTone: 'text-orange-700 font-medium',
    });
  }

  const classRevenue = state.busClasses.map((cls, idx) => {
    const rev = soldTickets
      .filter((t) => t.class_code === cls.code)
      .reduce((s, t) => s + Number(t.total_price_etb || 0), 0);
    const count = soldTickets.filter((t) => t.class_code === cls.code).length;
    return {
      name: cls.code,
      rev,
      count,
      barCls: CLASS_BAR_COLORS[idx % CLASS_BAR_COLORS.length],
      dotCls: CLASS_DOT_COLORS[idx % CLASS_DOT_COLORS.length],
    };
  });
  const maxRev = Math.max(1, ...classRevenue.map((c) => c.rev));

  const recentTickets = [...state.tickets]
    .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at))
    .slice(0, 7)
    .map(formatTicket);

  const upcomingTrips = todayTripRows.slice(0, 7).map((tr) => {
    const r = getTripRow(tr.id);
    const b = tr.bus_id ? state.buses.find((x) => x.id === tr.bus_id) : null;
    return { ...r, bus_number: b?.id || 'Unassigned', bus_name: b?.bus_number || '' };
  });

  const headerAction = can('payments_review')
    ? `<a href="payments.php" class="adm-btn adm-btn-amber">Review Payments${pendingCount > 0 ? ` (${pendingCount})` : ''}</a>`
    : can('tickets_view')
      ? `<a href="tickets.php" class="adm-btn adm-btn-primary">Open Tickets</a>`
      : can('boarding')
        ? `<a href="boarding.php" class="adm-btn adm-btn-primary">Boarding Check</a>`
        : '';

  const body = `
    <!-- Branded Title Hero Strip -->
    <section class="adm-hero p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div class="min-w-0">
        <div class="text-xs font-bold uppercase tracking-wider text-amber-400">Live Operations Overview</div>
        <h2 class="font-display font-bold text-xl sm:text-2xl text-white mt-1 tracking-tight">
          Welcome back, ${h(session.admin.name || session.admin.username)}
        </h2>
        <p class="text-sm text-slate-300 mt-1">
          ${h(today)} · <span class="text-sky-300 font-semibold">${todayTripRows.length} active departures</span> ·
          <span class="text-amber-300 font-semibold">${pendingCount} pending payment${pendingCount === 1 ? '' : 's'}</span>
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        ${can('tickets_view') ? `<a href="tickets.php" class="adm-btn adm-btn-sm bg-white/10 border border-white/20 text-white hover:bg-white/20"><i data-lucide="ticket" class="w-3.5 h-3.5 text-sky-300"></i> Tickets</a>` : ''}
        ${can('trips') ? `<a href="trips.php" class="adm-btn adm-btn-sm bg-white/10 border border-white/20 text-white hover:bg-white/20"><i data-lucide="calendar-clock" class="w-3.5 h-3.5 text-amber-300"></i> Daily Trips</a>` : ''}
        ${can('boarding') ? `<a href="boarding.php" class="adm-btn adm-btn-sm bg-white/10 border border-white/20 text-white hover:bg-white/20"><i data-lucide="scan-line" class="w-3.5 h-3.5 text-indigo-300"></i> Boarding</a>` : ''}
        ${can('fleet') ? `<a href="fleet.php" class="adm-btn adm-btn-amber adm-btn-sm"><i data-lucide="bus-front" class="w-3.5 h-3.5"></i> Fleet</a>` : ''}
      </div>
    </section>

    <!-- Light KPI Cards with Bold Color Accents -->
    <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Key metrics">
      ${kpis
        .slice(0, 4)
        .map(
          (k) => `
          <a href="${h(k.href)}" class="adm-kpi adm-kpi-${k.tone}">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="text-xs font-semibold text-slate-500">${h(k.label)}</div>
                <div class="mt-2 font-display font-bold text-2xl text-slate-900 tabular-nums tracking-tight">${h(k.value)}</div>
              </div>
              <span class="adm-icon-box adm-icon-${k.tone}"><i data-lucide="${h(k.icon)}" class="w-4 h-4"></i></span>
            </div>
            <div class="mt-3 text-xs ${k.metaTone}">${h(k.meta)}</div>
          </a>`
        )
        .join('')}
    </section>

    <!-- Primary Operational Row -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
      ${
        can('tickets_view')
          ? `<section class="adm-card overflow-hidden ${can('payments_review') ? 'xl:col-span-2' : 'xl:col-span-3'}">
              <div class="adm-card-head-dark px-5 py-3.5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <span class="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0"><i data-lucide="ticket" class="w-4 h-4"></i></span>
                  <div>
                    <h2 class="font-display font-bold text-base text-white">Recent Tickets</h2>
                    <p class="text-xs text-slate-300">Latest passenger bookings across all corridors.</p>
                  </div>
                </div>
                <a href="tickets.php" class="text-xs font-semibold text-amber-400 hover:text-amber-300 hover:underline whitespace-nowrap">View all</a>
              </div>
              ${
                recentTickets.length
                  ? `<div class="adm-table-wrap">
                      <table class="adm-table">
                        <thead>
                          <tr>
                            <th>Ticket</th>
                            <th>Passenger</th>
                            <th>Route</th>
                            <th class="text-right">Total</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${recentTickets
                            .map(
                              (t) => `<tr>
                                <td class="font-mono text-xs whitespace-nowrap">
                                  <a href="tickets.php?id=${encodeURIComponent(t.ticketId)}" class="adm-row-link">${h(t.ticketId)}</a>
                                </td>
                                <td>
                                  <div class="font-semibold text-slate-900 whitespace-nowrap">${h(t.passenger.fullName)}</div>
                                  <div class="text-xs text-slate-500 font-mono tabular-nums">${h(t.travelDate)}</div>
                                </td>
                                <td class="text-slate-700 whitespace-nowrap">${h(t.from)} <span class="text-amber-600 font-bold">→</span> ${h(t.to)}</td>
                                <td class="text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">${fmtMoney(t.totalPrice)} ETB</td>
                                <td>${statusTag(t.status)}</td>
                              </tr>`
                            )
                            .join('')}
                        </tbody>
                      </table>
                    </div>`
                  : renderEmptyState('ticket', 'No bookings yet', 'New tickets placed on the booking site will appear here immediately.', '<a href="../" class="adm-btn adm-btn-secondary adm-btn-sm">Open booking site</a>')
              }
            </section>`
          : ''
      }

      ${
        can('payments_review')
          ? `<section class="adm-card overflow-hidden">
              <div class="adm-card-head-dark px-5 py-3.5 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0"><i data-lucide="bar-chart-3" class="w-4 h-4"></i></span>
                  <h2 class="font-display font-bold text-base text-white">Revenue by Class</h2>
                </div>
                <span class="text-xs text-amber-300 font-mono tabular-nums">${soldTickets.length} sold</span>
              </div>
              <div class="p-5 space-y-3.5">
                ${classRevenue
                  .map((c) => {
                    const pct = totalRevenue > 0 ? Math.round((c.rev / maxRev) * 100) : 0;
                    return `<div>
                      <div class="flex items-center justify-between text-xs mb-1.5">
                        <span class="inline-flex items-center gap-2 font-semibold text-slate-700">
                          <span class="w-2.5 h-2.5 rounded-full ${c.dotCls}"></span>
                          ${h(c.name)} <span class="text-slate-400 font-normal">· ${c.count}</span>
                        </span>
                        <span class="font-mono font-semibold text-slate-900 tabular-nums">${fmtMoney(c.rev)} ETB</span>
                      </div>
                      <div class="h-2.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                        <div class="h-full rounded-full ${c.rev > 0 ? c.barCls : 'bg-slate-200'}" style="width:${c.rev > 0 ? Math.max(6, pct) : 0}%"></div>
                      </div>
                    </div>`;
                  })
                  .join('')}
                <div class="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span class="text-slate-500">Pending payment queue</span>
                  <a href="payments.php?status=PENDING" class="font-semibold text-amber-700 hover:underline tabular-nums">${pendingCount} pending</a>
                </div>
              </div>
            </section>`
          : ''
      }
    </div>

    <!-- Today's Trips & Quick Fleet Snapshot -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
      ${
        can('trips')
          ? `<section class="adm-card overflow-hidden ${can('fleet') ? 'xl:col-span-2' : 'xl:col-span-3'}">
              <div class="adm-card-head-dark px-5 py-3.5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <span class="w-8 h-8 rounded-lg bg-orange-500/20 border border-orange-400/35 text-orange-300 flex items-center justify-center shrink-0"><i data-lucide="calendar-clock" class="w-4 h-4"></i></span>
                  <div>
                    <h2 class="font-display font-bold text-base text-white">Today's Departures</h2>
                    <p class="text-xs text-slate-300 font-mono tabular-nums">${h(today)} · ${todayTripRows.length} scheduled</p>
                  </div>
                </div>
                <a href="trips.php" class="text-xs font-semibold text-amber-400 hover:text-amber-300 hover:underline whitespace-nowrap">Manage trips</a>
              </div>
              ${
                upcomingTrips.length
                  ? `<div class="adm-table-wrap">
                      <table class="adm-table">
                        <thead>
                          <tr>
                            <th>Departs</th>
                            <th>Route</th>
                            <th>Bay</th>
                            <th>Coach</th>
                            <th class="text-right">Booked</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${upcomingTrips
                            .map(
                              (t) => `<tr>
                                <td class="font-mono text-xs font-bold text-amber-700 tabular-nums">${h(fmtTimeShort(t.departure_time))}</td>
                                <td class="font-semibold text-slate-900 whitespace-nowrap">${h(t.from_city)} <span class="text-amber-600">→</span> ${h(t.to_city)}</td>
                                <td class="text-sky-700 font-medium text-xs whitespace-nowrap">${h(t.bay || '—')}</td>
                                <td class="font-mono text-xs text-slate-700 whitespace-nowrap">${h(t.bus_number)}</td>
                                <td class="text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">${t.booked_seats} / ${t.total_seats}</td>
                                <td>${statusTag(t.status)}</td>
                              </tr>`
                            )
                            .join('')}
                        </tbody>
                      </table>
                    </div>`
                  : renderEmptyState('calendar-clock', 'No departures today', 'Add a trip from the Daily Trips page to populate today’s schedule.', '<a href="trips.php" class="adm-btn adm-btn-secondary adm-btn-sm">Go to Daily Trips</a>')
              }
            </section>`
          : ''
      }

      ${
        can('fleet')
          ? `<section class="adm-card overflow-hidden">
              <div class="adm-card-head-dark px-5 py-3.5 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/35 text-indigo-300 flex items-center justify-center shrink-0"><i data-lucide="bus-front" class="w-4 h-4"></i></span>
                  <h2 class="font-display font-bold text-base text-white">Fleet Snapshot</h2>
                </div>
                <a href="fleet.php" class="text-xs font-semibold text-amber-400 hover:text-amber-300 hover:underline whitespace-nowrap">Manage</a>
              </div>
              <div class="divide-y divide-slate-100">
                ${state.buses
                  .slice(0, 7)
                  .map((b) => {
                    const drv = state.drivers.find((d) => d.id === b.driver_id);
                    return `<div class="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition">
                      <div class="min-w-0">
                        <div class="text-sm font-semibold text-slate-900 truncate">${h(b.id)} <span class="font-medium text-sky-700">· ${h(b.class_code)}</span></div>
                        <div class="text-xs text-slate-500 truncate">${h(b.plate_number)} · ${h(drv?.full_name || 'Unassigned')}</div>
                      </div>
                      ${statusTag(b.operational_status)}
                    </div>`;
                  })
                  .join('')}
              </div>
            </section>`
          : ''
      }
    </div>
  `;

  res.send(
    renderAdminLayout(session, 'Dashboard', 'dashboard', body, {
      breadcrumb: adminRoleLabel(role),
      subtitle: ADMIN_ROLES[role]?.desc || '',
      headerAction,
    })
  );
});

export default router;
