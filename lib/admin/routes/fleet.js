/**
 * Smart Bus Express — Fleet Availability & Daily Trips routes.
 * Balanced light workspace with dark title bars, colored KPIs, and crisp coach cards.
 */
import express from 'express';
import {
  addDays,
  ensureTrips,
  getTripRow,
  state,
  todayEat,
} from '../../store.js';
import {
  TRIP_STATUSES,
  TRIP_STATUS_LABELS,
  checkCsrf,
  csrfField,
  fmtTimeShort,
  h,
  renderEmptyState,
  requireAdmin,
  setFlash,
  statusTag,
} from '../helpers.js';
import { renderAdminLayout } from '../layout.js';

const router = express.Router();

/* ---------------------------- Bus Availability ---------------------------- */

router.get('/fleet.php', (req, res) => {
  const session = requireAdmin(req, res, 'fleet');
  if (!session) return;

  const statusFilter = String(req.query.status || '').trim().toUpperCase();
  const q = String(req.query.q || '').trim().toLowerCase();

  const allBuses = state.buses;
  const activeCount = allBuses.filter((b) => b.operational_status === 'ACTIVE').length;
  const maintCount = allBuses.filter((b) => b.operational_status === 'MAINTENANCE').length;

  const buses = allBuses
    .filter((b) => !statusFilter || b.operational_status === statusFilter)
    .filter((b) => {
      if (!q) return true;
      const drv = state.drivers.find((d) => d.id === b.driver_id);
      return (
        b.id.toLowerCase().includes(q) ||
        b.bus_number.toLowerCase().includes(q) ||
        b.plate_number.toLowerCase().includes(q) ||
        b.class_code.toLowerCase().includes(q) ||
        b.model.toLowerCase().includes(q) ||
        (drv?.full_name || '').toLowerCase().includes(q)
      );
    });

  const body = `
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="adm-kpi adm-kpi-indigo">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Total fleet</div>
            <div class="font-display font-bold text-2xl text-slate-900 tabular-nums mt-1">${allBuses.length}</div>
          </div>
          <span class="adm-icon-box adm-icon-indigo"><i data-lucide="bus-front" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-indigo-700 font-medium mt-2">${state.busClasses.length} coach classes</div>
      </div>
      <div class="adm-kpi adm-kpi-sky">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Active &amp; ready</div>
            <div class="font-display font-bold text-2xl text-sky-700 tabular-nums mt-1">${activeCount}</div>
          </div>
          <span class="adm-icon-box adm-icon-sky"><i data-lucide="check-circle-2" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-slate-500 mt-2">Available for daily dispatch</div>
      </div>
      <div class="adm-kpi adm-kpi-red">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-semibold text-slate-500">Under maintenance</div>
            <div class="font-display font-bold text-2xl ${maintCount > 0 ? 'text-red-700' : 'text-slate-900'} tabular-nums mt-1">${maintCount}</div>
          </div>
          <span class="adm-icon-box adm-icon-red"><i data-lucide="wrench" class="w-4 h-4"></i></span>
        </div>
        <div class="text-xs text-slate-500 mt-2">Held from passenger booking</div>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="adm-seg">
        <a href="fleet.php${q ? `?q=${encodeURIComponent(q)}` : ''}" class="${!statusFilter ? 'is-on' : ''}">All <span class="font-mono text-[11px] opacity-75 tabular-nums">${allBuses.length}</span></a>
        <a href="fleet.php?status=ACTIVE${q ? `&q=${encodeURIComponent(q)}` : ''}" class="${statusFilter === 'ACTIVE' ? 'is-on' : ''}">Active <span class="font-mono text-[11px] opacity-75 tabular-nums">${activeCount}</span></a>
        <a href="fleet.php?status=MAINTENANCE${q ? `&q=${encodeURIComponent(q)}` : ''}" class="${statusFilter === 'MAINTENANCE' ? 'is-on' : ''}">Maintenance <span class="font-mono text-[11px] opacity-75 tabular-nums">${maintCount}</span></a>
      </div>

      <form method="get" action="fleet.php" class="flex items-center gap-2 flex-1 sm:flex-initial min-w-[240px]">
        ${statusFilter ? `<input type="hidden" name="status" value="${h(statusFilter)}">` : ''}
        <input name="q" value="${h(req.query.q || '')}" placeholder="Search coach, plate, driver..." class="adm-input flex-1">
        <button class="adm-btn adm-btn-secondary">Filter</button>
      </form>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      ${
        buses.length
          ? buses
              .map((b) => {
                const drv = state.drivers.find((d) => d.id === b.driver_id);
                const maint = b.operational_status === 'MAINTENANCE';
                return `<div class="adm-kpi ${maint ? 'adm-kpi-red' : 'adm-kpi-sky'} flex flex-col justify-between gap-4">
                  <div class="space-y-3">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <h3 class="font-display font-bold text-base text-slate-900 truncate">${h(b.id)}</h3>
                        <p class="text-xs text-slate-500 truncate">${h(b.bus_number.replace(/^BUS-\d+\s*/, '').replace(/[()]/g, '') || b.model)}</p>
                      </div>
                      ${statusTag(b.operational_status)}
                    </div>

                    <div class="grid grid-cols-2 gap-y-2.5 gap-x-3 pt-3 border-t border-slate-100 text-xs">
                      <div>
                        <div class="text-slate-400">Plate</div>
                        <div class="font-mono font-semibold text-amber-700 mt-0.5">${h(b.plate_number)}</div>
                      </div>
                      <div>
                        <div class="text-slate-400">Class · Seats</div>
                        <div class="font-semibold text-sky-700 mt-0.5">${h(b.class_code)} · ${h(b.total_seats)}</div>
                      </div>
                      <div class="col-span-2">
                        <div class="text-slate-400">Assigned Driver</div>
                        <div class="font-medium text-slate-800 mt-0.5">${h(drv?.full_name || 'Unassigned')}${drv?.phone ? ` <span class="text-slate-500 font-mono">· ${h(drv.phone)}</span>` : ''}</div>
                      </div>
                    </div>
                  </div>

                  <form method="post" action="fleet.php">
                    ${csrfField()}
                    <input type="hidden" name="bus_id" value="${h(b.id)}">
                    <input type="hidden" name="status" value="${maint ? 'ACTIVE' : 'MAINTENANCE'}">
                    <button class="adm-btn w-full ${maint ? 'adm-btn-amber' : 'adm-btn-danger'}">${maint ? 'Return to Active Service' : 'Move to Maintenance'}</button>
                  </form>
                </div>`;
              })
              .join('')
          : `<div class="col-span-full adm-card">${renderEmptyState('bus-front', 'No coaches match', 'Try clearing your search or switching status filters.')}</div>`
      }
    </div>
  `;

  res.send(
    renderAdminLayout(session, 'Bus Availability', 'fleet', body, {
      breadcrumb: 'Fleet & Network',
      subtitle: 'Toggle coach service status to immediately control availability on the booking site.',
      headerAction: '<a href="crud.php?e=buses" class="adm-btn adm-btn-sky">Edit Fleet Specs</a>',
    })
  );
});

router.post('/fleet.php', (req, res) => {
  const session = requireAdmin(req, res, 'fleet');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  const bus = state.buses.find((b) => b.id === String(req.body.bus_id || ''));
  if (bus && (req.body.status === 'ACTIVE' || req.body.status === 'MAINTENANCE')) {
    bus.operational_status = req.body.status;
    setFlash(session, 'ok', `${bus.id} moved to ${req.body.status === 'ACTIVE' ? 'Active service' : 'Maintenance'}.`);
  }
  res.redirect('/admin/fleet.php');
});

/* ------------------------------- Daily Trips ------------------------------ */

router.get('/trips.php', (req, res) => {
  const session = requireAdmin(req, res, 'trips');
  if (!session) return;

  const today = todayEat();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : today;
  const q = String(req.query.q || '').trim().toLowerCase();
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);

  ensureTrips(date, date);
  const allTrips = state.trips
    .filter((t) => t.travel_date === date)
    .sort((a, b) => a.departure_time.localeCompare(b.departure_time))
    .map((t) => getTripRow(t.id));

  const trips = allTrips.filter(
    (t) =>
      !q ||
      t.from_city.toLowerCase().includes(q) ||
      t.to_city.toLowerCase().includes(q) ||
      (t.bus_id || '').toLowerCase().includes(q) ||
      (t.bay || '').toLowerCase().includes(q)
  );

  const body = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="adm-seg">
          <a href="trips.php?date=${h(yesterday)}" class="${date === yesterday ? 'is-on' : ''}">Yesterday</a>
          <a href="trips.php?date=${h(today)}" class="${date === today ? 'is-on' : ''}">Today</a>
          <a href="trips.php?date=${h(tomorrow)}" class="${date === tomorrow ? 'is-on' : ''}">Tomorrow</a>
        </div>
        <form method="get" action="trips.php" class="inline-flex items-center gap-2">
          <input type="date" name="date" value="${h(date)}" class="adm-input !w-auto font-mono text-xs">
          <input name="q" value="${h(req.query.q || '')}" placeholder="Filter city or bus..." class="adm-input !w-44">
          <button class="adm-btn adm-btn-secondary">Go</button>
        </form>
      </div>
      <div class="text-xs font-semibold text-sky-700 font-mono tabular-nums">${trips.length} trip(s) on ${h(date)}</div>
    </div>

    <details class="adm-card adm-disclosure overflow-hidden">
      <summary class="px-5 py-3.5 flex items-center justify-between gap-3 font-semibold text-sm text-slate-900 hover:bg-slate-50 transition">
        <span class="flex items-center gap-2.5"><span class="adm-icon-box adm-icon-amber !w-7 !h-7 !rounded-lg"><i data-lucide="plus" class="w-4 h-4"></i></span> Add Custom Trip for ${h(date)}</span>
        <span class="text-xs text-amber-700 font-semibold">Click to expand</span>
      </summary>
      <form method="post" action="trips.php" class="px-5 pb-5 pt-4 border-t border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        ${csrfField()}
        <input type="hidden" name="op" value="create">
        <input type="hidden" name="date" value="${h(date)}">
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Route</label>
          <select name="route_id" required class="adm-select">
            ${state.routes
              .map((r) => {
                const fc = state.cities.find((c) => c.id === r.from_city_id)?.name || '?';
                const tc = state.cities.find((c) => c.id === r.to_city_id)?.name || '?';
                return `<option value="${r.id}">${h(fc)} → ${h(tc)}</option>`;
              })
              .join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Coach</label>
          <select name="bus_id" class="adm-select">
            <option value="">Unassigned</option>
            ${state.buses.map((b) => `<option value="${h(b.id)}">${h(b.id)} · ${h(b.class_code)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Departure Time</label>
          <input type="time" name="departure_time" value="08:00" required class="adm-input font-mono">
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 mb-1">Gate / Bay</label>
          <input type="text" name="bay" value="Gate 1" class="adm-input" maxlength="30">
        </div>
        <button class="adm-btn adm-btn-amber w-full">Create Trip</button>
      </form>
    </details>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center justify-between">
        <h2 class="font-display font-bold text-sm text-white flex items-center gap-2"><i data-lucide="calendar-clock" class="w-4 h-4 text-amber-300"></i> Daily Dispatch Schedule</h2>
        <span class="text-xs font-mono text-amber-300 tabular-nums">${h(date)}</span>
      </div>
      ${
        trips.length
          ? `<div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>Departs</th>
                    <th>Route</th>
                    <th>Bay</th>
                    <th class="text-right">Booked</th>
                    <th>Current Status</th>
                    <th class="text-right">Assign Coach &amp; Update Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${trips
                    .map(
                      (t) => `<tr>
                        <td class="font-mono text-xs font-bold text-amber-700 tabular-nums whitespace-nowrap">${h(fmtTimeShort(t.departure_time))}</td>
                        <td class="font-semibold text-slate-900 whitespace-nowrap">${h(t.from_city)} <span class="text-amber-600">→</span> ${h(t.to_city)}</td>
                        <td class="text-xs font-medium text-sky-700 whitespace-nowrap">${h(t.bay || '—')}</td>
                        <td class="text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">${t.booked_seats} / ${t.total_seats}</td>
                        <td>${statusTag(t.status)}</td>
                        <td class="text-right whitespace-nowrap">
                          <form method="post" action="trips.php" class="inline-flex items-center gap-1.5">
                            ${csrfField()}
                            <input type="hidden" name="trip_id" value="${t.id}">
                            <input type="hidden" name="date" value="${h(date)}">
                            <select name="bus_id" class="adm-select !w-auto !min-h-[30px] !py-0.5 !px-2 text-xs">
                              <option value="">Unassigned</option>
                              ${state.buses.map((b) => `<option value="${h(b.id)}"${b.id === t.bus_id ? ' selected' : ''}>${h(b.id)} (${h(b.class_code)})</option>`).join('')}
                            </select>
                            <select name="status" class="adm-select !w-auto !min-h-[30px] !py-0.5 !px-2 text-xs">
                              ${TRIP_STATUSES.map((s) => `<option value="${s}"${s === t.status ? ' selected' : ''}>${h(TRIP_STATUS_LABELS[s])}</option>`).join('')}
                            </select>
                            <button class="adm-btn adm-btn-primary adm-btn-sm">Save</button>
                          </form>
                        </td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : renderEmptyState('calendar-clock', 'No trips scheduled', `There are no departures matching your filter on ${date}.`)
      }
    </section>
  `;

  res.send(
    renderAdminLayout(session, 'Daily Trips', 'trips', body, {
      breadcrumb: 'Fleet & Network',
      subtitle: 'Dispatch departures, assign coaches, and update boarding statuses by date.',
    })
  );
});

router.post('/trips.php', (req, res) => {
  const session = requireAdmin(req, res, 'trips');
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.date || '')) ? String(req.body.date) : todayEat();
  if (req.body.op === 'create') {
    const routeId = Number(req.body.route_id);
    const route = state.routes.find((r) => r.id === routeId);
    if (!route) {
      setFlash(session, 'err', 'Selected route does not exist.');
      return res.redirect(`/admin/trips.php?date=${encodeURIComponent(date)}`);
    }
    const rawTime = String(req.body.departure_time || '08:00').slice(0, 5);
    const busId = String(req.body.bus_id || '').trim() || null;
    const bay = String(req.body.bay || 'Gate 1').trim().slice(0, 30);
    state.trips.push({
      id: state.nextIds.trip++,
      route_id: route.id,
      bus_id: busId,
      travel_date: date,
      departure_time: `${rawTime}:00`,
      bay,
      status: 'SCHEDULED',
    });
    setFlash(session, 'ok', `Added new trip on ${date} at ${rawTime}.`);
    return res.redirect(`/admin/trips.php?date=${encodeURIComponent(date)}`);
  }

  const trip = state.trips.find((t) => t.id === Number(req.body.trip_id));
  if (trip) {
    trip.bus_id = req.body.bus_id || null;
    if (TRIP_STATUSES.includes(req.body.status)) {
      trip.status = req.body.status;
    }
    setFlash(session, 'ok', `Trip #${trip.id} updated.`);
  }
  res.redirect(`/admin/trips.php?date=${encodeURIComponent(date)}`);
});

export default router;
