/**
 * Smart Bus Express — Full interactive Catalog CRUD routes.
 * Balanced light workspace with dark branded section headers and crisp color accents.
 */
import express from 'express';
import { state } from '../../store.js';
import {
  checkCsrf,
  csrfField,
  fmtMoney,
  fmtTimeShort,
  h,
  renderEmptyState,
  requireAdmin,
  setFlash,
  statusTag,
} from '../helpers.js';
import { renderAdminLayout } from '../layout.js';

const router = express.Router();

function cityOptions() {
  return state.cities.map((c) => [String(c.id), c.name]);
}
function classOptions() {
  return state.busClasses.map((c) => [c.code, `${c.code} (${fmtMoney(c.price_etb)} ETB)`]);
}
function driverOptions() {
  return [['', 'Unassigned'], ...state.drivers.map((d) => [String(d.id), d.full_name])];
}
function busOptions() {
  return [['', 'Unassigned'], ...state.buses.map((b) => [b.id, `${b.id} (${b.class_code})`])];
}
function routeOptions() {
  return state.routes.map((r) => {
    const fc = state.cities.find((c) => c.id === r.from_city_id)?.name || '?';
    const tc = state.cities.find((c) => c.id === r.to_city_id)?.name || '?';
    return [String(r.id), `${fc} → ${tc}`];
  });
}

const ENTITIES = {
  buses: {
    title: 'Buses',
    perm: 'fleet',
    group: 'Fleet & Network',
    subtitle: 'Manage fleet vehicles, license plates, seat counts, and assigned drivers.',
    pk: 'id',
    rows: () => state.buses,
    toggleKey: 'is_active',
    fields: [
      { key: 'id', label: 'Bus ID', type: 'text', required: true, pk: true, placeholder: 'BUS-111' },
      { key: 'bus_number', label: 'Display Name', type: 'text', required: true, placeholder: 'BUS-111 (Express One)' },
      { key: 'model', label: 'Model', type: 'text', required: true, placeholder: 'Yutong ZK6122H9' },
      { key: 'plate_number', label: 'Plate Number', type: 'text', required: true, placeholder: 'ET-3-C99111' },
      { key: 'class_code', label: 'Coach Class', type: 'select', options: classOptions, required: true },
      { key: 'driver_id', label: 'Driver', type: 'select', options: driverOptions, cast: (v) => (v ? Number(v) : null) },
      { key: 'total_seats', label: 'Total Seats', type: 'number', default: 24, required: true, cast: (v) => Math.max(8, Math.min(80, Number(v) || 24)) },
      { key: 'departure_time', label: 'Default Departure', type: 'time', default: '07:00', cast: (v) => `${String(v || '07:00').slice(0, 5)}:00` },
    ],
    columns: [
      { label: 'Coach', render: (r) => `<div class="font-mono font-bold text-slate-900 text-xs">${h(r.id)}</div><div class="text-xs text-slate-500">${h(r.model)}</div>` },
      { label: 'Plate', render: (r) => `<span class="font-mono text-xs font-medium text-amber-700">${h(r.plate_number)}</span>` },
      { label: 'Class', render: (r) => `<span class="text-sky-700 font-semibold">${h(r.class_code)}</span>` },
      { label: 'Driver', render: (r) => h(state.drivers.find((d) => d.id === r.driver_id)?.full_name || 'Unassigned') },
      { label: 'Seats', align: 'right', render: (r) => `<span class="font-mono text-xs font-semibold text-slate-900 tabular-nums">${h(r.total_seats)}</span>` },
      { label: 'Service', render: (r) => statusTag(r.is_active ? r.operational_status : 'INACTIVE') },
    ],
    defaults: () => ({ has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 0, has_restroom: 0, operational_status: 'ACTIVE', is_active: 1, base_duration_hours: 5, sort_order: state.buses.length + 1 }),
  },
  drivers: {
    title: 'Drivers',
    perm: 'fleet',
    group: 'Fleet & Network',
    subtitle: 'Add and update coach operators, phone numbers, and ratings.',
    pk: 'id',
    autoId: 'driver',
    rows: () => state.drivers,
    fields: [
      { key: 'full_name', label: 'Full Name', type: 'text', required: true, placeholder: 'Abebe Kebede' },
      { key: 'phone', label: 'Phone Number', type: 'text', required: true, placeholder: '+251 91 000 0000' },
      { key: 'rating', label: 'Rating (1–5)', type: 'number', step: '0.05', default: 4.8, cast: (v) => Math.max(1, Math.min(5, Number(v) || 4.8)) },
      { key: 'trips_completed', label: 'Trips Completed', type: 'number', default: 0, cast: (v) => Math.max(0, Number(v) || 0) },
    ],
    columns: [
      { label: 'Driver', render: (r) => `<div class="font-semibold text-slate-900">${h(r.full_name)}</div>` },
      { label: 'Phone', render: (r) => `<span class="font-mono text-xs font-medium text-sky-700">${h(r.phone)}</span>` },
      { label: 'Rating', align: 'right', render: (r) => `<span class="font-mono text-xs font-bold text-amber-700 tabular-nums">${Number(r.rating || 0).toFixed(2)}</span>` },
      { label: 'Completed Trips', align: 'right', render: (r) => `<span class="font-mono text-xs text-slate-700 tabular-nums">${fmtMoney(r.trips_completed)}</span>` },
    ],
    defaults: () => ({ avatar_url: '' }),
  },
  cities: {
    title: 'Cities',
    perm: 'fleet',
    group: 'Fleet & Network',
    subtitle: 'Maintain destination cities, distances from Addis Ababa, and weather display.',
    pk: 'id',
    autoId: 'city',
    toggleKey: 'is_active',
    rows: () => state.cities,
    fields: [
      { key: 'name', label: 'City Name', type: 'text', required: true, placeholder: 'Axum' },
      { key: 'distance_from_addis_km', label: 'Distance from Addis (km)', type: 'number', required: true, default: 250, cast: (v) => Math.max(0, Number(v) || 0) },
      { key: 'weather_temp', label: 'Weather Temp', type: 'text', default: '24°C', placeholder: '24°C' },
      { key: 'weather_condition', label: 'Weather Note', type: 'text', default: 'Partly Cloudy', placeholder: 'Sunny & Clear' },
    ],
    columns: [
      { label: 'City', render: (r) => `<div class="font-semibold text-slate-900">${h(r.name)}</div>` },
      { label: 'Distance from Addis', align: 'right', render: (r) => `<span class="font-mono text-xs font-semibold text-amber-700 tabular-nums">${fmtMoney(r.distance_from_addis_km)} km</span>` },
      { label: 'Weather', render: (r) => `<span class="text-xs font-medium text-sky-700">${h(r.weather_temp)} · ${h(r.weather_condition)}</span>` },
      { label: 'Status', render: (r) => statusTag(r.is_active ? 'ACTIVE' : 'INACTIVE') },
    ],
    defaults: () => ({ weather_icon: 'sun', sort_order: state.cities.length + 1, is_active: 1 }),
  },
  bus_classes: {
    title: 'Bus Classes',
    perm: 'fleet',
    group: 'Fleet & Network',
    subtitle: 'Configure service tiers, ticket pricing, speed factor, and taglines.',
    pk: 'code',
    rows: () => state.busClasses,
    fields: [
      { key: 'code', label: 'Class Code', type: 'text', required: true, pk: true, placeholder: 'Executive' },
      { key: 'type_name', label: 'Display Name', type: 'text', required: true, placeholder: 'Executive Suite' },
      { key: 'price_etb', label: 'Base Price (ETB)', type: 'number', required: true, cast: (v) => Math.max(100, Number(v) || 2000) },
      { key: 'speed_factor', label: 'Speed Factor', type: 'number', step: '0.05', default: 1.0, cast: (v) => Math.max(0.8, Math.min(1.6, Number(v) || 1.0)) },
      { key: 'tagline', label: 'Tagline', type: 'text', placeholder: 'Short one-line summary' },
    ],
    columns: [
      { label: 'Class', render: (r) => `<div class="font-bold text-slate-900">${h(r.code)}</div><div class="text-xs font-medium text-indigo-700">${h(r.type_name)}</div>` },
      { label: 'Tagline', render: (r) => `<span class="text-xs text-slate-600">${h(r.tagline || '—')}</span>` },
      { label: 'Price', align: 'right', render: (r) => `<span class="font-mono text-xs font-bold text-amber-700 tabular-nums">${fmtMoney(r.price_etb)} ETB</span>` },
      { label: 'Speed', align: 'right', render: (r) => `<span class="font-mono text-xs font-medium text-sky-700 tabular-nums">${Number(r.speed_factor || 1).toFixed(2)}×</span>` },
    ],
    defaults: () => ({ description: '', badge_color: 'bg-slate-100 text-slate-800 border-slate-300', sort_order: state.busClasses.length + 1, amenities: ['Air Conditioning', 'Reclining Seats'] }),
  },
  routes: {
    title: 'Routes',
    perm: 'trips',
    group: 'Fleet & Network',
    subtitle: 'Manage intercity corridors, highway distances, and expected travel durations.',
    pk: 'id',
    autoId: 'route',
    toggleKey: 'is_active',
    rows: () => state.routes,
    fields: [
      { key: 'from_city_id', label: 'Origin City', type: 'select', options: cityOptions, required: true, cast: Number },
      { key: 'to_city_id', label: 'Destination City', type: 'select', options: cityOptions, required: true, cast: Number },
      { key: 'distance_km', label: 'Distance (km)', type: 'number', required: true, cast: (v) => Math.max(1, Number(v) || 100) },
      { key: 'duration_hours', label: 'Est. Hours', type: 'number', step: '0.5', required: true, cast: (v) => Math.max(0.5, Number(v) || 2) },
    ],
    columns: [
      {
        label: 'Corridor',
        render: (r) => {
          const fc = state.cities.find((c) => c.id === r.from_city_id)?.name || '—';
          const tc = state.cities.find((c) => c.id === r.to_city_id)?.name || '—';
          return `<span class="font-semibold text-slate-900">${h(fc)} <span class="text-amber-600 font-bold">→</span> ${h(tc)}</span>`;
        },
      },
      { label: 'Distance', align: 'right', render: (r) => `<span class="font-mono text-xs font-medium text-sky-700 tabular-nums">${fmtMoney(r.distance_km)} km</span>` },
      { label: 'Duration', align: 'right', render: (r) => `<span class="font-mono text-xs text-slate-700 tabular-nums">${h(r.duration_hours)} hrs</span>` },
      { label: 'Status', render: (r) => statusTag(r.is_active ? 'ACTIVE' : 'INACTIVE') },
    ],
    defaults: () => ({ is_active: 1 }),
  },
  trip_schedules: {
    title: 'Schedules',
    perm: 'trips',
    group: 'Fleet & Network',
    subtitle: 'Recurring daily timetable templates used to auto-generate trips.',
    pk: 'id',
    autoId: 'schedule',
    toggleKey: 'is_active',
    rows: () => state.tripSchedules,
    fields: [
      { key: 'route_id', label: 'Route', type: 'select', options: routeOptions, required: true, cast: Number },
      { key: 'bus_id', label: 'Coach', type: 'select', options: busOptions, cast: (v) => v || null },
      { key: 'departure_time', label: 'Departure Time', type: 'time', required: true, default: '06:30', cast: (v) => `${String(v || '06:30').slice(0, 5)}:00` },
      { key: 'bay', label: 'Bay / Gate', type: 'text', default: 'Gate 1' },
      { key: 'direction', label: 'Direction', type: 'select', options: () => [['OUTBOUND', 'Outbound'], ['RETURN', 'Return']], default: 'OUTBOUND' },
    ],
    columns: [
      { label: 'Time', render: (r) => `<span class="font-mono text-xs font-bold text-amber-700 tabular-nums">${h(fmtTimeShort(r.departure_time))}</span>` },
      {
        label: 'Route',
        render: (r) => {
          const rt = state.routes.find((x) => x.id === r.route_id);
          const fc = state.cities.find((c) => c.id === rt?.from_city_id)?.name || '—';
          const tc = state.cities.find((c) => c.id === rt?.to_city_id)?.name || '—';
          return `<span class="font-semibold text-slate-900">${h(fc)} <span class="text-amber-600">→</span> ${h(tc)}</span>`;
        },
      },
      { label: 'Coach', render: (r) => `<span class="font-mono text-xs font-medium text-sky-700">${h(r.bus_id || 'Unassigned')}</span>` },
      { label: 'Bay', render: (r) => `<span class="text-xs text-slate-600">${h(r.bay || '—')}</span>` },
      { label: 'Direction', render: (r) => `<span class="text-xs font-medium text-indigo-700">${h(r.direction)}</span>` },
      { label: 'Status', render: (r) => statusTag(r.is_active ? 'ACTIVE' : 'INACTIVE') },
    ],
    defaults: () => ({ is_active: 1 }),
  },
  promo_codes: {
    title: 'Promo Codes',
    perm: 'sales',
    group: 'Sales & Catalog',
    subtitle: 'Create percentage or flat ETB discount codes for online bookings.',
    pk: 'code',
    toggleKey: 'is_active',
    rows: () => state.promoCodes,
    fields: [
      { key: 'code', label: 'Promo Code', type: 'text', required: true, pk: true, placeholder: 'HOLIDAY15', cast: (v) => String(v || '').trim().toUpperCase() },
      { key: 'label', label: 'Description', type: 'text', required: true, placeholder: '15% holiday discount' },
      { key: 'discount_percent', label: 'Percent Off (%)', type: 'number', default: 0, cast: (v) => Math.max(0, Math.min(90, Number(v) || 0)) },
      { key: 'flat_discount_etb', label: 'Flat Off (ETB)', type: 'number', default: 0, cast: (v) => Math.max(0, Number(v) || 0) },
      { key: 'max_uses', label: 'Max Uses (blank = unlimited)', type: 'number', cast: (v) => (v === '' || v == null ? null : Math.max(1, Number(v))) },
    ],
    columns: [
      { label: 'Code', render: (r) => `<span class="font-mono font-bold text-xs text-amber-700">${h(r.code)}</span>` },
      { label: 'Description', render: (r) => `<span class="text-slate-800">${h(r.label)}</span>` },
      { label: 'Discount', align: 'right', render: (r) => `<span class="font-mono text-xs font-bold text-sky-700 tabular-nums">${r.discount_percent ? `${r.discount_percent}%` : `${fmtMoney(r.flat_discount_etb)} ETB`}</span>` },
      { label: 'Used', align: 'right', render: (r) => `<span class="font-mono text-xs text-slate-600 tabular-nums">${r.times_used || 0}${r.max_uses ? ` / ${r.max_uses}` : ''}</span>` },
      { label: 'Status', render: (r) => statusTag(r.is_active ? 'ACTIVE' : 'INACTIVE') },
    ],
    defaults: () => ({ expires_at: null, times_used: 0, is_active: 1 }),
  },
  travel_extras: {
    title: 'Travel Extras',
    perm: 'sales',
    group: 'Sales & Catalog',
    subtitle: 'Manage optional add-ons like extra luggage, trip protection, and meals.',
    pk: 'code',
    toggleKey: 'is_active',
    rows: () => state.travelExtras,
    fields: [
      { key: 'code', label: 'Item Code', type: 'text', required: true, pk: true, placeholder: 'blanket' },
      { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Comfort Travel Kit' },
      { key: 'price_etb', label: 'Price (ETB)', type: 'number', required: true, cast: (v) => Math.max(0, Number(v) || 0) },
      { key: 'description', label: 'Description', type: 'text', placeholder: 'Short description shown at checkout' },
    ],
    columns: [
      { label: 'Extra', render: (r) => `<div class="font-semibold text-slate-900">${h(r.name)}</div><div class="text-xs text-slate-500">${h(r.description || '—')}</div>` },
      { label: 'Code', render: (r) => `<span class="font-mono text-xs font-medium text-indigo-700">${h(r.code)}</span>` },
      { label: 'Price', align: 'right', render: (r) => `<span class="font-mono text-xs font-bold text-amber-700 tabular-nums">${fmtMoney(r.price_etb)} ETB</span>` },
      { label: 'Status', render: (r) => statusTag(r.is_active ? 'ACTIVE' : 'INACTIVE') },
    ],
    defaults: () => ({ icon: 'package', sort_order: state.travelExtras.length + 1, is_active: 1 }),
  },
  payment_methods: {
    title: 'Payment Methods',
    perm: 'sales',
    group: 'Sales & Catalog',
    subtitle: 'Configure accepted wallets, merchant IDs, and bank account details.',
    pk: 'code',
    toggleKey: 'is_active',
    rows: () => state.paymentMethods,
    fields: [
      { key: 'code', label: 'Method Code', type: 'text', required: true, pk: true, placeholder: 'awash' },
      { key: 'name', label: 'Short Name', type: 'text', required: true, placeholder: 'Awash Birr' },
      { key: 'full_name', label: 'Full Provider Name', type: 'text', required: true, placeholder: 'Awash Bank' },
      { key: 'account_label', label: 'Account Label', type: 'text', placeholder: 'Merchant Number' },
      { key: 'default_account', label: 'Account / Phone', type: 'text', placeholder: '0911000000' },
    ],
    columns: [
      { label: 'Provider', render: (r) => `<div class="font-semibold text-slate-900">${h(r.name)}</div><div class="text-xs text-slate-500">${h(r.full_name)}</div>` },
      { label: 'Account Details', render: (r) => `<div class="text-xs text-slate-500">${h(r.account_label || 'Account')}</div><div class="font-mono text-xs font-medium text-sky-700">${h(r.default_account || '—')}</div>` },
      { label: 'Status', render: (r) => statusTag(r.is_active ? 'ACTIVE' : 'INACTIVE') },
    ],
    defaults: () => ({ description: '', icon: 'credit-card', accent: 'from-amber-500 to-amber-700', badge_color: 'bg-amber-50 text-amber-800 border-amber-200', sort_order: state.paymentMethods.length + 1, is_active: 1 }),
  },
};

function renderFieldInput(f, val, isEdit) {
  const raw = val !== undefined && val !== null ? (f.type === 'time' ? fmtTimeShort(val) : val) : f.default ?? '';
  const disabled = isEdit && f.pk ? ' readonly' : '';
  if (f.type === 'select') {
    const opts = f.options();
    return `<div>
      <label class="block text-xs font-semibold text-slate-600 mb-1">${h(f.label)}</label>
      <select name="${h(f.key)}" class="adm-select"${f.required ? ' required' : ''}>
        ${opts.map(([ov, ol]) => `<option value="${h(ov)}"${String(ov) === String(raw) ? ' selected' : ''}>${h(ol)}</option>`).join('')}
      </select>
    </div>`;
  }
  return `<div>
    <label class="block text-xs font-semibold text-slate-600 mb-1">${h(f.label)}</label>
    <input type="${h(f.type || 'text')}" name="${h(f.key)}" value="${h(raw)}" placeholder="${h(f.placeholder || '')}"${f.step ? ` step="${h(f.step)}"` : ''}${f.required ? ' required' : ''}${disabled} class="adm-input${f.type === 'number' || f.type === 'time' ? ' font-mono' : ''}">
  </div>`;
}

router.get('/crud.php', (req, res) => {
  const eKey = String(req.query.e || 'buses');
  const spec = ENTITIES[eKey] || ENTITIES.buses;
  const actualKey = ENTITIES[eKey] ? eKey : 'buses';
  const session = requireAdmin(req, res, spec.perm);
  if (!session) return;

  const q = String(req.query.q || '').trim().toLowerCase();
  const editId = req.query.edit !== undefined ? String(req.query.edit) : '';
  const allRows = spec.rows();
  const rows = q
    ? allRows.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
    : allRows;
  const editing = editId ? allRows.find((r) => String(r[spec.pk]) === editId) || null : null;

  const singularLabel = (title) => {
    if (title === 'Cities') return 'City';
    if (title === 'Buses') return 'Bus';
    if (title === 'Bus Classes') return 'Bus Class';
    return title.replace(/s$/, '');
  };
  const singular = singularLabel(spec.title);

  const editFormHtml = editing
    ? `<section class="adm-card-amber p-5 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-display font-bold text-base text-slate-900">Edit ${h(singular)}: <span class="font-mono text-amber-700">${h(editing[spec.pk])}</span></h2>
          <a href="crud.php?e=${encodeURIComponent(actualKey)}" class="adm-btn adm-btn-secondary adm-btn-sm">Cancel</a>
        </div>
        <form method="post" action="crud.php?e=${encodeURIComponent(actualKey)}" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
          ${csrfField()}
          <input type="hidden" name="op" value="update">
          <input type="hidden" name="pk_val" value="${h(editing[spec.pk])}">
          ${spec.fields.map((f) => renderFieldInput(f, editing[f.key], true)).join('')}
          <div class="flex gap-2">
            <button class="adm-btn adm-btn-primary flex-1">Save Changes</button>
          </div>
        </form>
      </section>`
    : '';

  const body = `
    ${editFormHtml}

    <div class="flex flex-wrap items-center justify-between gap-3">
      <form method="get" action="crud.php" class="flex items-center gap-2 flex-1 sm:flex-initial min-w-[260px]">
        <input type="hidden" name="e" value="${h(actualKey)}">
        <input name="q" value="${h(req.query.q || '')}" placeholder="Search ${h(spec.title.toLowerCase())}..." class="adm-input flex-1">
        <button class="adm-btn adm-btn-secondary">Search</button>
        ${q ? `<a href="crud.php?e=${encodeURIComponent(actualKey)}" class="adm-btn adm-btn-secondary">Clear</a>` : ''}
      </form>
      <div class="text-xs font-semibold text-sky-700 font-mono tabular-nums">${rows.length} of ${allRows.length} record(s)</div>
    </div>

    <details class="adm-card adm-disclosure overflow-hidden">
      <summary class="px-5 py-3.5 flex items-center justify-between gap-3 font-semibold text-sm text-slate-900 hover:bg-slate-50 transition">
        <span class="flex items-center gap-2.5"><span class="adm-icon-box adm-icon-amber !w-7 !h-7 !rounded-lg"><i data-lucide="plus" class="w-4 h-4"></i></span> Add New ${h(singular)}</span>
        <span class="text-xs text-amber-700 font-semibold">Click to expand</span>
      </summary>
      <form method="post" action="crud.php?e=${encodeURIComponent(actualKey)}" class="px-5 pb-5 pt-4 border-t border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        ${csrfField()}
        <input type="hidden" name="op" value="create">
        ${spec.fields.map((f) => renderFieldInput(f, undefined, false)).join('')}
        <div><button class="adm-btn adm-btn-amber w-full">Create Record</button></div>
      </form>
    </details>

    <section class="adm-card overflow-hidden">
      <div class="adm-card-head-dark px-5 py-3 flex items-center justify-between">
        <h2 class="font-display font-bold text-sm text-white flex items-center gap-2"><i data-lucide="database" class="w-4 h-4 text-amber-300"></i> ${h(spec.title)}</h2>
        <span class="text-xs font-mono text-amber-300 tabular-nums">${rows.length} item(s)</span>
      </div>
      ${
        rows.length
          ? `<div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    ${spec.columns.map((c) => `<th${c.align === 'right' ? ' class="text-right"' : ''}>${h(c.label)}</th>`).join('')}
                    <th class="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows
                    .map((r) => {
                      const idVal = r[spec.pk];
                      const activeFlag = spec.toggleKey ? Boolean(r[spec.toggleKey]) : true;
                      return `<tr class="${editing && String(editing[spec.pk]) === String(idVal) ? 'bg-amber-50' : ''}">
                        ${spec.columns.map((c) => `<td${c.align === 'right' ? ' class="text-right"' : ''}>${c.render(r)}</td>`).join('')}
                        <td class="text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1.5">
                            <a href="crud.php?e=${encodeURIComponent(actualKey)}&edit=${encodeURIComponent(idVal)}" class="adm-btn adm-btn-sky adm-btn-sm">Edit</a>
                            ${
                              spec.toggleKey
                                ? `<form method="post" action="crud.php?e=${encodeURIComponent(actualKey)}">
                                    ${csrfField()}
                                    <input type="hidden" name="op" value="toggle">
                                    <input type="hidden" name="pk_val" value="${h(idVal)}">
                                    <button class="adm-btn adm-btn-secondary adm-btn-sm">${activeFlag ? 'Disable' : 'Enable'}</button>
                                  </form>`
                                : ''
                            }
                            <details class="adm-disclosure inline-flex items-center gap-1.5">
                              <summary class="adm-btn adm-btn-danger adm-btn-sm">Delete</summary>
                              <form method="post" action="crud.php?e=${encodeURIComponent(actualKey)}" class="inline">
                                ${csrfField()}
                                <input type="hidden" name="op" value="delete">
                                <input type="hidden" name="pk_val" value="${h(idVal)}">
                                <button class="adm-btn adm-btn-danger-solid adm-btn-sm">Confirm</button>
                              </form>
                              <button type="button" onclick="this.closest('details').open=false" class="adm-btn adm-btn-secondary adm-btn-sm">Cancel</button>
                            </details>
                          </div>
                        </td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
          : renderEmptyState('database', `No ${spec.title.toLowerCase()} found`, q ? 'Try a different search keyword.' : 'Use the Add New panel above to create your first record.')
      }
    </section>
  `;

  res.send(
    renderAdminLayout(session, spec.title, actualKey, body, {
      breadcrumb: spec.group,
      subtitle: spec.subtitle,
    })
  );
});

router.post('/crud.php', (req, res) => {
  const eKey = String(req.query.e || 'buses');
  const spec = ENTITIES[eKey];
  if (!spec) return res.redirect('/admin/index.php');
  const session = requireAdmin(req, res, spec.perm);
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;

  const op = String(req.body.op || '');
  const list = spec.rows();
  const pkVal = String(req.body.pk_val || '');
  const redir = `/admin/crud.php?e=${encodeURIComponent(eKey)}`;

  if (op === 'create') {
    const obj = spec.defaults ? spec.defaults() : {};
    if (spec.autoId) {
      obj[spec.pk] = state.nextIds[spec.autoId]++;
    }
    for (const f of spec.fields) {
      const raw = req.body[f.key];
      obj[f.key] = f.cast ? f.cast(raw) : String(raw ?? '').trim();
    }
    if (spec.pk && list.some((r) => String(r[spec.pk]).toLowerCase() === String(obj[spec.pk]).toLowerCase())) {
      setFlash(session, 'err', `A record with ${spec.pk} "${obj[spec.pk]}" already exists.`);
      return res.redirect(redir);
    }
    list.push(obj);
    setFlash(session, 'ok', `Created ${spec.title === 'Cities' ? 'city' : spec.title.replace(/s$/, '').toLowerCase()} "${obj[spec.pk]}".`);
  } else if (op === 'update') {
    const target = list.find((r) => String(r[spec.pk]) === pkVal);
    if (!target) {
      setFlash(session, 'err', 'Record not found.');
      return res.redirect(redir);
    }
    for (const f of spec.fields) {
      if (f.pk) continue;
      const raw = req.body[f.key];
      target[f.key] = f.cast ? f.cast(raw) : String(raw ?? '').trim();
    }
    setFlash(session, 'ok', `Updated record "${pkVal}".`);
  } else if (op === 'toggle' && spec.toggleKey) {
    const target = list.find((r) => String(r[spec.pk]) === pkVal);
    if (target) {
      target[spec.toggleKey] = target[spec.toggleKey] ? 0 : 1;
      setFlash(session, 'ok', `${pkVal} is now ${target[spec.toggleKey] ? 'active' : 'disabled'}.`);
    }
  } else if (op === 'delete') {
    const idx = list.findIndex((r) => String(r[spec.pk]) === pkVal);
    if (idx !== -1) {
      list.splice(idx, 1);
      setFlash(session, 'ok', `Deleted record "${pkVal}".`);
    }
  }

  res.redirect(redir);
});

export default router;
