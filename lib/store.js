/**
 * Smart Bus Express — In-memory data store & business logic.
 * Direct Node.js port of includes/bootstrap.php, includes/tickets.php,
 * includes/upgrades.php, and includes/admin.php.
 *
 * NOTE: Data is stored in memory (MySQL is not available in this runtime).
 */
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const SB_SESSION_TIMEOUT = 150; // 2 minutes 30 seconds inactivity timeout

export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const ADMIN_ROLES = {
  ADMIN: {
    label: 'Administrator',
    desc: 'Full access to the system.',
    perms: ['*'],
  },
  BOOKING_STAFF: {
    label: 'Booking staff',
    desc: 'Create, view, edit and cancel bookings.',
    perms: ['dashboard', 'tickets_view', 'tickets_manage'],
  },
  PAYMENT_STAFF: {
    label: 'Payment staff',
    desc: 'Review payment references and confirm payments.',
    perms: ['dashboard', 'tickets_view', 'payments_review'],
  },
  BOARDING_STAFF: {
    label: 'Boarding staff',
    desc: 'Verify tickets and mark passengers as boarded.',
    perms: ['dashboard', 'boarding'],
  },
  BOARDING_OFFICER: {
    label: 'Boarding officer',
    desc: "Check passengers at the gate and view today's bookings.",
    perms: ['dashboard', 'tickets_view', 'boarding'],
  },
  FLEET_MANAGER: {
    label: 'Fleet manager',
    desc: 'Manage buses, drivers, availability and maintenance.',
    perms: ['dashboard', 'fleet'],
  },
  SCHEDULE_COORDINATOR: {
    label: 'Schedule coordinator',
    desc: 'Plan routes, schedules and daily trips.',
    perms: ['dashboard', 'trips', 'fleet'],
  },
};

export function adminCan(role, perm) {
  const def = ADMIN_ROLES[role];
  if (!def) return false;
  if (role === 'ADMIN') return true;
  return def.perms.includes(perm);
}

export function adminRoleLabel(role) {
  return ADMIN_ROLES[role]?.label || 'Guest';
}

/* ---------------------------------------------------------------------------
 * Validation & formatting helpers (mirroring includes/tickets.php)
 * ------------------------------------------------------------------------- */

export function sbStr(v, max) {
  const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  return s.length > max ? s.slice(0, max) : s;
}

export function validName(v, min = 2) {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  if (s.length < min || s.length > 120) return false;
  return /^[\p{L}][\p{L}\p{M} ,'.\-]*$/u.test(s);
}

export function validPhone(v) {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  if (!s || s.length > 40 || !/^\+?[0-9 ()\-]+$/.test(s)) return false;
  const digits = s.replace(/\D+/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function validEmail(v) {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  return s.length > 0 && s.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function validPlainText(v, max = 255) {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  if (s.length > max) return false;
  return /^[\p{L}\p{N}\p{M} .,'&()/:;+\-%!?"\r\n]*$/u.test(s);
}

export function validDate(v) {
  if (typeof v !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function todayEat() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function nowEatMinutes() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return h * 60 + m;
}

export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function addHours12(time24, hours = 0) {
  const [hStr, mStr] = String(time24).split(':');
  const start = Number(hStr || 0) * 60 + Number(mStr || 0);
  const total = Math.round(start + hours * 60);
  const n = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(n / 60);
  const m = n % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function timeAdd24(time, hours) {
  const [hStr, mStr] = String(time).split(':');
  const start = Number(hStr || 0) * 60 + Number(mStr || 0);
  const total = Math.round(start + hours * 60);
  const n = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`;
}

function parseMinutes(timeStr) {
  const [h, m] = String(timeStr).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function routeDistance(fromName, fromKm, toName, toKm) {
  if (fromName === toName) return 0;
  if (fromName === 'Addis Ababa') return Number(toKm);
  if (toName === 'Addis Ababa') return Number(fromKm);
  return Math.round((Number(fromKm) + Number(toKm)) * 0.85);
}

function isoNow() {
  return new Date().toISOString();
}

/* ---------------------------------------------------------------------------
 * In-memory database state (seeded from original Smart Bus Express schema)
 * ------------------------------------------------------------------------- */

const STATUS_COLORS = {
  SCHEDULED: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  BOARDING: 'bg-amber-500 text-slate-950 animate-pulse',
  DEPARTED: 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
  ARRIVED: 'bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300',
  CANCELLED: 'bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300',
};

export const state = {
  settings: {
    payment_hold_minutes: '30',
    cancellation_refund_percent: '90',
    reserved_seats: '2,7,14',
  },
  cities: [
    { id: 1, name: 'Addis Ababa', distance_from_addis_km: 0, weather_temp: '21°C', weather_condition: 'Partly Cloudy', weather_icon: 'cloud-sun', sort_order: 1, is_active: 1 },
    { id: 2, name: 'Bahir Dar', distance_from_addis_km: 492, weather_temp: '25°C', weather_condition: 'Sunny & Breezy', weather_icon: 'sun', sort_order: 2, is_active: 1 },
    { id: 3, name: 'Hawassa', distance_from_addis_km: 275, weather_temp: '26°C', weather_condition: 'Warm & Clear', weather_icon: 'sun-medium', sort_order: 3, is_active: 1 },
    { id: 4, name: 'Dire Dawa', distance_from_addis_km: 445, weather_temp: '32°C', weather_condition: 'Hot & Sunny', weather_icon: 'sun', sort_order: 4, is_active: 1 },
    { id: 5, name: 'Adama', distance_from_addis_km: 99, weather_temp: '27°C', weather_condition: 'Clear Skies', weather_icon: 'sun', sort_order: 5, is_active: 1 },
    { id: 6, name: 'Gondar', distance_from_addis_km: 727, weather_temp: '23°C', weather_condition: 'Mild & Sunny', weather_icon: 'cloud-sun', sort_order: 6, is_active: 1 },
    { id: 7, name: 'Mekelle', distance_from_addis_km: 783, weather_temp: '24°C', weather_condition: 'Clear & Dry', weather_icon: 'sun', sort_order: 7, is_active: 1 },
    { id: 8, name: 'Jimma', distance_from_addis_km: 346, weather_temp: '22°C', weather_condition: 'Light Showers', weather_icon: 'cloud-rain', sort_order: 8, is_active: 1 },
    { id: 9, name: 'Bishoftu', distance_from_addis_km: 47, weather_temp: '24°C', weather_condition: 'Pleasant', weather_icon: 'cloud-sun', sort_order: 9, is_active: 1 },
    { id: 10, name: 'Shashemene', distance_from_addis_km: 251, weather_temp: '25°C', weather_condition: 'Partly Cloudy', weather_icon: 'cloud-sun', sort_order: 10, is_active: 1 },
    { id: 11, name: 'Arba Minch', distance_from_addis_km: 505, weather_temp: '28°C', weather_condition: 'Sunny & Warm', weather_icon: 'sun', sort_order: 11, is_active: 1 },
    { id: 12, name: 'Dessie', distance_from_addis_km: 401, weather_temp: '19°C', weather_condition: 'Cool Highland', weather_icon: 'cloud', sort_order: 12, is_active: 1 },
    { id: 13, name: 'Harar', distance_from_addis_km: 525, weather_temp: '27°C', weather_condition: 'Warm Breeze', weather_icon: 'wind', sort_order: 13, is_active: 1 },
    { id: 14, name: 'Jigjiga', distance_from_addis_km: 628, weather_temp: '30°C', weather_condition: 'Sunny & Dry', weather_icon: 'sun', sort_order: 14, is_active: 1 },
  ],
  busClasses: [
    {
      code: 'Economy',
      type_name: 'Economy Express',
      price_etb: 2000,
      tagline: 'Smart value intercity travel',
      description: 'Reliable, comfortable express seating with air conditioning and generous overhead luggage space.',
      badge_color: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700',
      speed_factor: 1.0,
      sort_order: 1,
      amenities: ['Air Conditioning', 'Ergonomic Seats', 'Overhead Luggage', 'USB Charging'],
    },
    {
      code: 'Standard',
      type_name: 'Standard Coach',
      price_etb: 3000,
      tagline: 'Extra legroom & onboard Wi-Fi',
      description: 'Modern touring coaches with reclining seats, complimentary Wi-Fi and bottled water.',
      badge_color: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
      speed_factor: 1.05,
      sort_order: 2,
      amenities: ['Air Conditioning', 'Free Wi-Fi', 'Reclining Seats', 'Power Outlets', 'Bottled Water'],
    },
    {
      code: 'Luxury',
      type_name: 'Luxury Liner',
      price_etb: 4500,
      tagline: 'First-class comfort on every highway',
      description: 'Spacious wide-body coaches featuring plush seating, refreshments, onboard restroom and entertainment.',
      badge_color: 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200',
      speed_factor: 1.1,
      sort_order: 3,
      amenities: ['Starlink Wi-Fi', 'Dual Climate AC', 'Snacks & Drinks', 'Onboard Restroom', 'Power Outlets', 'Extra Legroom'],
    },
    {
      code: 'VIP Premium',
      type_name: 'VIP Premium Lounge',
      price_etb: 6500,
      tagline: 'Executive suite seating & concierge',
      description: 'Flagship executive coaches with leather recliners, hot meal service, priority boarding and Starlink internet.',
      badge_color: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700',
      speed_factor: 1.15,
      sort_order: 4,
      amenities: ['Starlink Wi-Fi', 'Executive Leather Seats', 'Hot Meal & Coffee', 'Onboard Restroom', 'Priority Boarding', '240V Outlets'],
    },
    {
      code: 'Fastest',
      type_name: 'Fastest Non-Stop',
      price_etb: 8000,
      tagline: 'Express direct corridor with minimal stops',
      description: 'Our quickest point-to-point coaches with priority highway dispatch, VIP lounge access and express baggage.',
      badge_color: 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
      speed_factor: 1.25,
      sort_order: 5,
      amenities: ['Express Non-Stop', 'Starlink Wi-Fi', 'VIP Lounge Access', 'Meals & Drinks', 'Priority Boarding', 'Onboard Restroom'],
    },
  ],
  drivers: [
    { id: 1, full_name: 'Dawit Haile', phone: '+251 91 122 3344', avatar_url: 'assets/img/driver_portrait_lead.jpg', rating: 4.9, trips_completed: 612 },
    { id: 2, full_name: 'Getachew Lemma', phone: '+251 91 233 4455', avatar_url: '', rating: 4.85, trips_completed: 540 },
    { id: 3, full_name: 'Tesfaye Bekele', phone: '+251 91 344 5566', avatar_url: '', rating: 4.92, trips_completed: 728 },
    { id: 4, full_name: 'Mulugeta Assefa', phone: '+251 91 455 6677', avatar_url: '', rating: 4.88, trips_completed: 485 },
    { id: 5, full_name: 'Birhanu Worku', phone: '+251 91 566 7788', avatar_url: '', rating: 4.8, trips_completed: 410 },
    { id: 6, full_name: 'Samuel Tadesse', phone: '+251 91 677 8899', avatar_url: '', rating: 4.91, trips_completed: 520 },
    { id: 7, full_name: 'Selamawit Girma', phone: '+251 91 788 9900', avatar_url: '', rating: 4.95, trips_completed: 615 },
    { id: 8, full_name: 'Hanna Mekonnen', phone: '+251 91 899 0011', avatar_url: '', rating: 4.87, trips_completed: 390 },
    { id: 9, full_name: 'Yonas Kebede', phone: '+251 92 100 2233', avatar_url: '', rating: 4.83, trips_completed: 445 },
    { id: 10, full_name: 'Abebe Alemu', phone: '+251 92 211 3344', avatar_url: '', rating: 4.89, trips_completed: 590 },
  ],
  buses: [
    { id: 'BUS-101', bus_number: 'BUS-101 (EthioExpress One)', model: 'Yutong ZK6122H9', plate_number: 'ET-3-A48201', driver_id: 1, class_code: 'Economy', departure_time: '06:00:00', base_duration_hours: 7.0, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 0, has_restroom: 0, operational_status: 'ACTIVE', is_active: 1, sort_order: 1 },
    { id: 'BUS-102', bus_number: 'BUS-102 (Rift Valley Star)', model: 'Yutong ZK6122H9', plate_number: 'ET-3-A48219', driver_id: 2, class_code: 'Standard', departure_time: '06:30:00', base_duration_hours: 4.0, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 0, operational_status: 'ACTIVE', is_active: 1, sort_order: 2 },
    { id: 'BUS-103', bus_number: 'BUS-103 (Blue Nile Liner)', model: 'Higer KLQ6129Q', plate_number: 'ET-3-A48224', driver_id: 3, class_code: 'Luxury', departure_time: '07:00:00', base_duration_hours: 7.0, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 1, operational_status: 'ACTIVE', is_active: 1, sort_order: 3 },
    { id: 'BUS-104', bus_number: 'BUS-104 (Eastern Royal)', model: 'King Long XMQ6127', plate_number: 'ET-3-B19051', driver_id: 4, class_code: 'VIP Premium', departure_time: '06:15:00', base_duration_hours: 6.5, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 1, operational_status: 'ACTIVE', is_active: 1, sort_order: 4 },
    { id: 'BUS-105', bus_number: 'BUS-105 (Abyssinia Bullet)', model: 'Scania Touring HD', plate_number: 'ET-3-B19044', driver_id: 5, class_code: 'Fastest', departure_time: '08:00:00', base_duration_hours: 5.0, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 1, operational_status: 'ACTIVE', is_active: 1, sort_order: 5 },
    { id: 'BUS-106', bus_number: 'BUS-106 (Modjo Express)', model: 'Yutong ZK6122H9', plate_number: 'ET-3-C22106', driver_id: 6, class_code: 'Economy', departure_time: '09:00:00', base_duration_hours: 1.5, total_seats: 24, has_wifi: 0, has_ac: 1, has_power_outlets: 1, has_refreshments: 0, has_restroom: 0, operational_status: 'ACTIVE', is_active: 1, sort_order: 6 },
    { id: 'BUS-107', bus_number: 'BUS-107 (Simien Voyager)', model: 'Higer KLQ6129Q', plate_number: 'ET-3-C22107', driver_id: 7, class_code: 'Luxury', departure_time: '05:30:00', base_duration_hours: 10.5, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 1, operational_status: 'ACTIVE', is_active: 1, sort_order: 7 },
    { id: 'BUS-108', bus_number: 'BUS-108 (Tigray Express)', model: 'Scania Touring HD', plate_number: 'ET-3-C22108', driver_id: 8, class_code: 'VIP Premium', departure_time: '05:45:00', base_duration_hours: 11.0, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 1, operational_status: 'ACTIVE', is_active: 1, sort_order: 8 },
    { id: 'BUS-109', bus_number: 'BUS-109 (Lakefront Shuttle)', model: 'King Long XMQ6127', plate_number: 'ET-3-C22109', driver_id: 9, class_code: 'Standard', departure_time: '10:30:00', base_duration_hours: 4.0, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 0, has_restroom: 0, operational_status: 'ACTIVE', is_active: 1, sort_order: 9 },
    { id: 'BUS-110', bus_number: 'BUS-110 (Sheger Rapid)', model: 'Yutong ZK6122H9', plate_number: 'ET-3-C22110', driver_id: 10, class_code: 'Fastest', departure_time: '14:00:00', base_duration_hours: 1.5, total_seats: 24, has_wifi: 1, has_ac: 1, has_power_outlets: 1, has_refreshments: 1, has_restroom: 0, operational_status: 'ACTIVE', is_active: 1, sort_order: 10 },
  ],
  travelExtras: [
    { code: 'luggage', name: 'Extra Luggage (25kg)', price_etb: 250, icon: 'briefcase', description: 'Additional checked baggage allowance under the coach.', sort_order: 1, is_active: 1 },
    { code: 'insurance', name: 'Trip Protection', price_etb: 180, icon: 'shield-check', description: 'Full medical & cancellation coverage for your journey.', sort_order: 2, is_active: 1 },
    { code: 'priority', name: 'Priority Boarding', price_etb: 150, icon: 'zap', description: 'Skip the queue and board first with lounge access.', sort_order: 3, is_active: 1 },
    { code: 'snack', name: 'Meal & Coffee Box', price_etb: 220, icon: 'coffee', description: 'Fresh Ethiopian coffee, pastry and bottled water.', sort_order: 4, is_active: 1 },
  ],
  promoCodes: [
    { code: 'SMART10', label: '10% off your booking', discount_percent: 10, flat_discount_etb: 0, expires_at: null, max_uses: null, times_used: 0, is_active: 1 },
    { code: 'ETHIO200', label: '200 ETB flat discount', discount_percent: 0, flat_discount_etb: 200, expires_at: null, max_uses: null, times_used: 0, is_active: 1 },
    { code: 'VIP15', label: '15% VIP launch offer', discount_percent: 15, flat_discount_etb: 0, expires_at: null, max_uses: 500, times_used: 0, is_active: 1 },
  ],
  paymentMethods: [
    { code: 'telebirr', name: 'Telebirr', full_name: 'Ethio Telecom Telebirr', description: 'Instant mobile money checkout via USSD or app.', icon: 'smartphone', accent: 'from-sky-500 to-blue-600', badge_color: 'bg-sky-50 text-sky-700 border-sky-200', account_label: 'Telebirr Merchant ID', default_account: '251911000888', sort_order: 1, is_active: 1 },
    { code: 'cbe', name: 'CBE Birr', full_name: 'Commercial Bank of Ethiopia', description: 'Pay directly using your CBE Birr wallet or account.', icon: 'landmark', accent: 'from-purple-600 to-violet-700', badge_color: 'bg-purple-50 text-purple-700 border-purple-200', account_label: 'CBE Account Number', default_account: '1000123456789', sort_order: 2, is_active: 1 },
    { code: 'chapa', name: 'Chapa', full_name: 'Chapa Payment Gateway', description: 'Cards, wallets and local Ethiopian bank transfers.', icon: 'credit-card', accent: 'from-amber-500 to-amber-700', badge_color: 'bg-amber-50 text-amber-800 border-amber-200', account_label: 'Chapa Reference Email', default_account: 'pay@smartbus.et', sort_order: 3, is_active: 1 },
    { code: 'amole', name: 'Amole', full_name: 'Dashen Bank Amole', description: 'Fast digital wallet payment via Amole.', icon: 'wallet', accent: 'from-amber-500 to-orange-600', badge_color: 'bg-amber-50 text-amber-800 border-amber-200', account_label: 'Amole Wallet Phone', default_account: '0911223344', sort_order: 4, is_active: 1 },
  ],
  routes: [],
  tripSchedules: [],
  trips: [],
  tickets: [],
  ticketSeats: [],
  ticketAddons: [],
  payments: [],
  reviews: [],
  ticketEvents: [],
  adminUsers: [
    {
      id: 1,
      username: 'admin',
      password_hash: bcrypt.hashSync('admin123', 10),
      full_name: 'Administrator',
      email: 'admin@smartbus.et',
      role: 'ADMIN',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
    },
    {
      id: 2,
      username: 'booking',
      password_hash: bcrypt.hashSync('staff123', 10),
      full_name: 'Booking Officer',
      email: 'booking@smartbus.et',
      role: 'BOOKING_STAFF',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
    },
    {
      id: 3,
      username: 'payments',
      password_hash: bcrypt.hashSync('staff123', 10),
      full_name: 'Finance Verifier',
      email: 'payments@smartbus.et',
      role: 'PAYMENT_STAFF',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
    },
    {
      id: 4,
      username: 'boarding',
      password_hash: bcrypt.hashSync('staff123', 10),
      full_name: 'Gate Inspector',
      email: 'boarding@smartbus.et',
      role: 'BOARDING_OFFICER',
      is_active: 1,
      must_change_password: 0,
      last_login_at: null,
    },
  ],
  sessions: new Map(),
  nextIds: {
    city: 15,
    driver: 11,
    route: 1,
    schedule: 1,
    trip: 1,
    ticket: 1,
    payment: 1,
    review: 1,
    event: 1,
    admin: 5,
  },
};

function seedRoutesAndSchedules() {
  const addis = state.cities.find((c) => c.name === 'Addis Ababa');
  if (!addis) return;

  for (const city of state.cities) {
    if (city.id === addis.id) continue;
    const dur = Math.max(1, Math.round((city.distance_from_addis_km / 70) * 10) / 10);
    state.routes.push({
      id: state.nextIds.route++,
      from_city_id: addis.id,
      to_city_id: city.id,
      distance_km: city.distance_from_addis_km,
      duration_hours: dur,
      is_active: 1,
    });
    state.routes.push({
      id: state.nextIds.route++,
      from_city_id: city.id,
      to_city_id: addis.id,
      distance_km: city.distance_from_addis_km,
      duration_hours: dur,
      is_active: 1,
    });
  }

  const cityByName = (n) => state.cities.find((c) => c.name === n);
  const routeId = (fromName, toName) => {
    const f = cityByName(fromName);
    const t = cityByName(toName);
    if (!f || !t) return null;
    return state.routes.find((r) => r.from_city_id === f.id && r.to_city_id === t.id)?.id || null;
  };

  const outbound = [
    ['BUS-101', 'Bahir Dar', '06:00:00', 'Bay 1'],
    ['BUS-102', 'Hawassa', '06:30:00', 'Bay 2'],
    ['BUS-103', 'Bahir Dar', '07:00:00', 'Bay 3'],
    ['BUS-104', 'Dire Dawa', '06:15:00', 'Bay 4'],
    ['BUS-105', 'Jimma', '08:00:00', 'Bay 1'],
    ['BUS-106', 'Adama', '09:00:00', 'Bay 5'],
    ['BUS-107', 'Gondar', '05:30:00', 'Bay 2'],
    ['BUS-108', 'Mekelle', '05:45:00', 'Bay 3'],
    ['BUS-109', 'Hawassa', '10:30:00', 'Bay 2'],
    ['BUS-110', 'Adama', '14:00:00', 'Bay 5'],
    ['BUS-101', 'Arba Minch', '08:30:00', 'Bay 4'],
    ['BUS-102', 'Bishoftu', '07:00:00', 'Bay 4'],
    ['BUS-103', 'Dessie', '09:30:00', 'Bay 4'],
    ['BUS-104', 'Harar', '10:00:00', 'Bay 4'],
    ['BUS-105', 'Jigjiga', '11:00:00', 'Bay 4'],
    ['BUS-106', 'Shashemene', '08:00:00', 'Bay 4'],
    // Add an evening departure on Bahir Dar so "today" always has an upcoming departure option
    ['BUS-103', 'Bahir Dar', '22:00:00', 'Bay 1'],
  ];

  for (const [busId, dest, dep, bay] of outbound) {
    const rid = routeId('Addis Ababa', dest);
    if (!rid) continue;
    state.tripSchedules.push({
      id: state.nextIds.schedule++,
      route_id: rid,
      bus_id: busId,
      direction: 'outbound',
      departure_time: dep,
      bay,
      is_active: 1,
    });
  }

  const ret = [
    ['BUS-101', 'Bahir Dar', '15:00:00', 'Bay 1'],
    ['BUS-102', 'Hawassa', '11:30:00', 'Bay 2'],
    ['BUS-103', 'Bahir Dar', '17:30:00', 'Bay 3'],
    ['BUS-104', 'Dire Dawa', '17:30:00', 'Bay 4'],
    ['BUS-105', 'Jimma', '20:30:00', 'Bay 1'],
    ['BUS-106', 'Adama', '17:30:00', 'Bay 5'],
    ['BUS-107', 'Gondar', '23:00:00', 'Bay 2'],
    ['BUS-108', 'Mekelle', '23:30:00', 'Bay 3'],
    ['BUS-109', 'Hawassa', '15:30:00', 'Bay 2'],
    ['BUS-110', 'Adama', '17:00:00', 'Bay 5'],
    ['BUS-101', 'Arba Minch', '14:00:00', 'Bay 4'],
    ['BUS-102', 'Bishoftu', '09:00:00', 'Bay 4'],
    ['BUS-103', 'Dessie', '13:00:00', 'Bay 4'],
    ['BUS-104', 'Harar', '14:00:00', 'Bay 4'],
    ['BUS-105', 'Jigjiga', '15:00:00', 'Bay 4'],
    ['BUS-106', 'Shashemene', '10:00:00', 'Bay 4'],
  ];

  for (const [busId, origin, dep, bay] of ret) {
    const rid = routeId(origin, 'Addis Ababa');
    if (!rid) continue;
    state.tripSchedules.push({
      id: state.nextIds.schedule++,
      route_id: rid,
      bus_id: busId,
      direction: 'return',
      departure_time: dep,
      bay,
      is_active: 1,
    });
  }
}

seedRoutesAndSchedules();

/* ---------------------------------------------------------------------------
 * Core domain functions
 * ------------------------------------------------------------------------- */

export function getSetting(key, def = '') {
  return state.settings[key] !== undefined ? state.settings[key] : def;
}

export function getReservedSeats() {
  return String(getSetting('reserved_seats', ''))
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
}

export function holdMinutes() {
  const m = Number(getSetting('payment_hold_minutes', '30'));
  return m >= 5 && m <= 1440 ? m : 30;
}

export function refundPercent() {
  const p = Number(getSetting('cancellation_refund_percent', '90'));
  return p >= 0 && p <= 100 ? p : 90;
}

export function logEvent(ticketId, type, details = '') {
  state.ticketEvents.push({
    id: state.nextIds.event++,
    ticket_id: Number(ticketId),
    event_type: type,
    details: sbStr(details, 255),
    created_at: isoNow(),
  });
}

export function expireUnpaid() {
  const now = Date.now();
  for (const t of state.tickets) {
    if (t.status === 'PENDING_PAYMENT' && t.expires_at && Date.parse(t.expires_at) < now) {
      for (const s of state.ticketSeats) {
        if (s.ticket_id === t.id) s.is_active = null;
      }
      t.status = 'EXPIRED';
      t.cancelled_at = isoNow();
      for (const p of state.payments) {
        if (p.ticket_id === t.id && p.status === 'PENDING') p.status = 'VOID';
      }
      logEvent(t.id, 'EXPIRED', `Unpaid booking expired after ${holdMinutes()} minutes; seats released`);
    }
  }
}

export function ensureTrips(fromDate, toDate) {
  if (!validDate(fromDate) || !validDate(toDate) || toDate < fromDate) return;
  let cur = fromDate;
  while (cur <= toDate) {
    for (const s of state.tripSchedules) {
      if (!s.is_active) continue;
      const route = state.routes.find((r) => r.id === s.route_id && r.is_active);
      if (!route) continue;
      const exists = state.trips.some((t) => t.schedule_id === s.id && t.travel_date === cur);
      if (exists) continue;
      state.trips.push({
        id: state.nextIds.trip++,
        schedule_id: s.id,
        route_id: s.route_id,
        bus_id: s.bus_id,
        direction: s.direction,
        travel_date: cur,
        departure_time: s.departure_time,
        arrival_time: timeAdd24(s.departure_time, route.duration_hours),
        bay: s.bay,
        status: 'SCHEDULED',
        created_at: isoNow(),
      });
    }
    cur = addDays(cur, 1);
  }
}

ensureTrips(todayEat(), addDays(todayEat(), 14));

function countBookedSeats(tripId, travelDate) {
  return state.ticketSeats.filter(
    (s) => s.trip_id === tripId && s.travel_date === travelDate && s.is_active === 1
  ).length;
}

export function tripRemaining(totalSeats, bookedSeats) {
  const total = Number(totalSeats);
  const reservedCount = getReservedSeats().filter((n) => n >= 1 && n <= total).length;
  return Math.max(0, total - Number(bookedSeats) - reservedCount);
}

function ensureRouteAndSchedule(fromName, toName) {
  const fc = state.cities.find((c) => c.name === fromName && c.is_active);
  const tc = state.cities.find((c) => c.name === toName && c.is_active);
  if (!fc || !tc || fc.id === tc.id) return null;
  let route = state.routes.find((r) => r.from_city_id === fc.id && r.to_city_id === tc.id);
  if (!route) {
    const dist = Math.max(
      60,
      Math.round(Math.abs(Number(fc.distance_from_addis_km) - Number(tc.distance_from_addis_km)) + 120)
    );
    const dur = Math.max(1.2, Math.round((dist / 70) * 10) / 10);
    route = {
      id: state.nextIds.route++,
      from_city_id: fc.id,
      to_city_id: tc.id,
      distance_km: dist,
      duration_hours: dur,
      is_active: 1,
    };
    state.routes.push(route);
  }
  const hasSchedule = state.tripSchedules.some((s) => s.route_id === route.id && s.is_active);
  if (!hasSchedule) {
    const activeSlots = [
      ['BUS-101', '07:00:00', 'Bay 1'],
      ['BUS-103', '13:00:00', 'Bay 3'],
      ['BUS-104', '20:30:00', 'Bay 4'],
    ];
    for (const [busId, dep, bay] of activeSlots) {
      state.tripSchedules.push({
        id: state.nextIds.schedule++,
        route_id: route.id,
        bus_id: busId,
        direction: 'outbound',
        departure_time: dep,
        bay,
        is_active: 1,
      });
    }
  }
  return route;
}

export function searchTrips(from, to, date) {
  const f = sbStr(from, 80);
  const t = sbStr(to, 80);
  if (!f || !t || f === t) return [];
  if (!validDate(date)) throw new ApiError('Please choose a valid travel date.', 422);
  expireUnpaid();
  ensureRouteAndSchedule(f, t);
  ensureTrips(date, date);

  const today = todayEat();
  const nowMin = nowEatMinutes();

  const matches = state.trips
    .filter((tr) => tr.travel_date === date && (tr.status === 'SCHEDULED' || tr.status === 'BOARDING'))
    .map((tr) => {
      const route = state.routes.find((r) => r.id === tr.route_id);
      if (!route) return null;
      const fc = state.cities.find((c) => c.id === route.from_city_id);
      const tc = state.cities.find((c) => c.id === route.to_city_id);
      if (!fc || !tc || fc.name !== f || tc.name !== t) return null;
      const bus = tr.bus_id ? state.buses.find((b) => b.id === tr.bus_id) : null;
      const driver = bus ? state.drivers.find((d) => d.id === bus.driver_id) : null;
      const cls = bus ? state.busClasses.find((c) => c.code === bus.class_code) : null;
      const busUsable = Boolean(bus && bus.is_active && bus.operational_status === 'ACTIVE' && bus.total_seats > 0);
      const total = busUsable ? bus.total_seats : 0;
      const booked = busUsable ? countBookedSeats(tr.id, tr.travel_date) : 0;
      const remaining = busUsable ? tripRemaining(total, booked) : 0;
      const past = date < today || (date === today && parseMinutes(tr.departure_time) <= nowMin);
      return {
        id: tr.id,
        travelDate: tr.travel_date,
        direction: tr.direction,
        from: fc.name,
        to: tc.name,
        departureTime: addHours12(tr.departure_time, 0),
        departure24: tr.departure_time.slice(0, 5),
        arrivalTime: addHours12(tr.arrival_time, 0),
        bay: tr.bay,
        status: tr.status,
        durationHours: Number(route.duration_hours),
        busId: busUsable ? bus.id : null,
        busNumber: busUsable ? bus.bus_number : '',
        model: busUsable ? bus.model : '',
        plateNumber: busUsable ? bus.plate_number : '',
        classCode: busUsable ? bus.class_code : null,
        className: busUsable && cls ? cls.type_name : busUsable ? bus.class_code : 'Bus not assigned',
        price: busUsable && cls ? Number(cls.price_etb) : 0,
        totalSeats: total,
        bookedSeats: booked,
        remainingSeats: remaining,
        driverName: busUsable && driver ? driver.full_name : '',
        driverAvatar: busUsable && driver ? driver.avatar_url : '',
        rating: busUsable && driver ? Number(driver.rating) : 0,
        tripsCompleted: busUsable && driver ? Number(driver.trips_completed) : 0,
        bookable: !past,
        past,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.departure24.localeCompare(b.departure24) || a.id - b.id);

  return matches;
}

export function getTripRow(tripId) {
  const tr = state.trips.find((x) => x.id === Number(tripId));
  if (!tr) return null;
  const route = state.routes.find((r) => r.id === tr.route_id);
  const fc = route ? state.cities.find((c) => c.id === route.from_city_id) : null;
  const tc = route ? state.cities.find((c) => c.id === route.to_city_id) : null;
  const bus = tr.bus_id ? state.buses.find((b) => b.id === tr.bus_id) : null;
  return {
    ...tr,
    duration_hours: route ? route.duration_hours : 6,
    from_city_id: route?.from_city_id,
    to_city_id: route?.to_city_id,
    from_city: fc?.name || '',
    to_city: tc?.name || '',
    class_code: bus?.class_code || null,
    total_seats: bus?.total_seats || 0,
    bus_active: bus?.is_active || 0,
    operational_status: bus?.operational_status || 'MAINTENANCE',
    booked_seats: countBookedSeats(tr.id, tr.travel_date),
  };
}

function findReturnTrip(fromName, toName, date, classCode, seatsNeeded) {
  if (!validDate(date)) return null;
  ensureTrips(date, date);
  const candidates = state.trips
    .filter((tr) => tr.travel_date === date && (tr.status === 'SCHEDULED' || tr.status === 'BOARDING'))
    .map((tr) => getTripRow(tr.id))
    .filter(
      (r) =>
        r &&
        r.from_city === fromName &&
        r.to_city === toName &&
        r.bus_id &&
        r.bus_active &&
        r.operational_status === 'ACTIVE'
    )
    .sort((a, b) => {
      const am = a.class_code === classCode ? 0 : 1;
      const bm = b.class_code === classCode ? 0 : 1;
      if (am !== bm) return am - bm;
      return a.departure_time.localeCompare(b.departure_time) || a.id - b.id;
    });
  for (const r of candidates) {
    if (tripRemaining(r.total_seats, r.booked_seats) >= seatsNeeded) return r;
  }
  return null;
}

export function takenSeats(busId, date, tripId = null) {
  if (!validDate(date)) throw new ApiError('Invalid date.', 422);
  expireUnpaid();
  const tid = tripId !== null && Number(tripId) > 0 ? Number(tripId) : null;
  const rows = state.ticketSeats
    .filter((s) => {
      if (s.is_active !== 1 || s.travel_date !== date) return false;
      if (tid) return s.trip_id === tid;
      return s.trip_id === null && s.bus_id === sbStr(busId, 20);
    })
    .map((s) => Number(s.seat_number))
    .sort((a, b) => a - b);
  return [...new Set(rows)];
}

export function formatTicket(t) {
  const bus = state.buses.find((b) => b.id === t.bus_id);
  const driver = bus ? state.drivers.find((d) => d.id === bus.driver_id) : null;
  const fc = state.cities.find((c) => c.id === t.from_city_id);
  const tc = state.cities.find((c) => c.id === t.to_city_id);
  const payment = state.payments.find((p) => p.ticket_id === t.id);
  const review = state.reviews.find((r) => r.ticket_id === t.id);
  const seats = [
    ...new Set(
      state.ticketSeats
        .filter((s) => s.ticket_id === t.id)
        .map((s) => Number(s.seat_number))
    ),
  ].sort((a, b) => a - b);

  const addOns = {};
  for (const ex of state.travelExtras) {
    addOns[ex.code] = state.ticketAddons.some((a) => a.ticket_id === t.id && a.extra_code === ex.code);
  }

  const expiresInSeconds =
    t.status === 'PENDING_PAYMENT' && t.expires_at
      ? Math.max(0, Math.floor((Date.parse(t.expires_at) - Date.now()) / 1000))
      : null;

  const out = {
    ticketId: t.ticket_code,
    passenger: {
      fullName: t.passenger_name,
      phone: t.passenger_phone,
      email: t.passenger_email,
      emergencyContact: t.emergency_contact,
      gender: t.gender,
      meal: t.meal_preference,
      assistance: t.assistance,
    },
    busId: t.bus_id,
    busNumber: bus?.bus_number || '',
    plateNumber: bus?.plate_number || '',
    driverName: driver?.full_name || '',
    from: fc?.name || '',
    to: tc?.name || '',
    busClass: t.bus_class_code,
    tripType: t.trip_type,
    seats,
    totalPrice: Number(t.total_price),
    breakdown: {
      unitPrice: Number(t.unit_price),
      seatCount: Number(t.seat_count),
      isRoundTrip: t.trip_type === 'round-trip',
      baseFare: Number(t.base_fare),
      extrasTotal: Number(t.extras_total),
      subtotal: Number(t.subtotal),
      discountAmount: Number(t.discount_amount),
      netTotal: Number(t.total_price),
    },
    addOns,
    promoCode: t.promo_code,
    travelDate: t.travel_date,
    returnDate: t.return_date,
    departureTime: t.departure_time,
    arrivalTime: t.arrival_time,
    durationHours: Number(t.duration_hours),
    distanceKm: Number(t.distance_km),
    paymentMethod: t.payment_method_code,
    paymentAccount: t.payment_account,
    paymentReference: payment?.reference || null,
    paymentStatus: payment?.status || null,
    tripId: t.trip_id,
    returnTripId: t.return_trip_id,
    expiresAt: t.expires_at,
    expiresInSeconds,
    bookingRef: t.ticket_code,
    issuedAt: t.issued_at,
    status: t.status,
  };

  if (review) {
    out.review = {
      rating: Number(review.rating),
      comment: String(review.comment || ''),
      tags: Array.isArray(review.tags) ? review.tags : [],
      reviewedAt: review.reviewed_at,
    };
  }
  return out;
}

export function getTicket(code, owner = null) {
  const t = state.tickets.find(
    (x) => x.ticket_code === code && (owner === null || x.owner_token === owner)
  );
  return t ? formatTicket(t) : null;
}

function ownedTicket(code, owner) {
  const t = state.tickets.find((x) => x.ticket_code === code && x.owner_token === owner);
  if (!t) throw new ApiError('Ticket not found.', 404);
  return t;
}

export function calcPrice(unit, seatCount, isRound, extraPrices, promo) {
  const mult = isRound ? 1.9 : 1.0;
  const base = unit * seatCount * mult;
  let extrasTotal = 0;
  for (const p of Object.values(extraPrices)) {
    extrasTotal += p * seatCount;
  }
  const subtotal = base + extrasTotal;
  let discount = 0;
  if (promo) {
    if (Number(promo.discount_percent) > 0) {
      discount += (subtotal * Number(promo.discount_percent)) / 100;
    }
    if (Number(promo.flat_discount_etb) > 0) {
      discount += Number(promo.flat_discount_etb);
    }
  }
  return {
    baseFare: Math.round(base),
    extrasTotal: Math.round(extrasTotal),
    subtotal: Math.round(subtotal),
    discountAmount: Math.round(discount),
    netTotal: Math.max(0, Math.round(subtotal - discount)),
  };
}

export function createTicket(d, owner) {
  if (!d || typeof d !== 'object') throw new ApiError('Invalid ticket data.', 422);

  const p = d.passenger && typeof d.passenger === 'object' ? d.passenger : {};
  const name = sbStr(p.fullName || '', 120);
  if (!name) throw new ApiError('Please enter passenger full name.', 422);
  if (!validName(name)) {
    throw new ApiError('Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).', 422);
  }
  const phone = sbStr(p.phone || '', 40);
  if (!phone) throw new ApiError('Please enter a valid passenger phone number for travel SMS.', 422);
  if (!validPhone(phone)) {
    throw new ApiError('Phone number must have 7 to 15 digits, for example 0911 22 33 44.', 422);
  }
  const email = sbStr(p.email || '', 150);
  if (email && !validEmail(email)) {
    throw new ApiError('Please enter a valid email address, for example name@example.com.', 422);
  }
  const emergency = sbStr(p.emergencyContact || '', 40);
  if (emergency && !validPhone(emergency)) {
    throw new ApiError('Emergency contact must be a valid phone number with 7 to 15 digits.', 422);
  }
  const gender = sbStr(p.gender || '', 20) || 'Unspecified';
  if (!['Unspecified', 'Female', 'Male'].includes(gender)) {
    throw new ApiError('Please choose a valid gender option.', 422);
  }
  const meal = sbStr(p.meal || '', 120);
  if (meal && !validPlainText(meal, 120)) throw new ApiError('Meal preference has invalid characters.', 422);
  const assist = sbStr(p.assistance || '', 120) || 'None';
  if (!validPlainText(assist, 120)) throw new ApiError('Assistance option has invalid characters.', 422);

  expireUnpaid();

  const tripIdIn = Number(d.tripId || 0);
  let trip = null;
  let bus = null;

  if (tripIdIn > 0) {
    trip = getTripRow(tripIdIn);
    if (!trip) throw new ApiError('The selected trip is no longer available. Please choose another departure.', 409);
    if (trip.status !== 'SCHEDULED' && trip.status !== 'BOARDING') {
      throw new ApiError('The selected trip is not open for booking.', 409);
    }
    const wantBus = sbStr(d.busId || '', 20);
    const wantClass = sbStr(d.busClass || '', 30);
    if (wantBus) {
      bus = state.buses.find((b) => b.id === wantBus && b.is_active && b.operational_status === 'ACTIVE') || null;
    }
    if (!bus && wantClass) {
      bus =
        state.buses
          .filter((b) => b.class_code === wantClass && b.is_active && b.operational_status === 'ACTIVE')
          .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))[0] || null;
    }
    if (!bus && trip.bus_id) {
      bus = state.buses.find((b) => b.id === trip.bus_id && b.is_active && b.operational_status === 'ACTIVE') || null;
    }
    if (!bus) throw new ApiError('This trip has no bus available. Please choose another departure.', 409);
  } else {
    bus = state.buses.find((b) => b.id === sbStr(d.busId || '', 20) && b.is_active) || null;
    if (!bus) throw new ApiError('Selected bus is not available.', 422);
  }

  const busDepTime = trip ? trip.departure_time : bus.departure_time;
  const busDuration = trip ? Number(trip.duration_hours) : Number(bus.base_duration_hours);
  const cls = state.busClasses.find((c) => c.code === bus.class_code);
  const unitPrice = Number(cls?.price_etb || 0);

  const from = state.cities.find((c) => c.name === sbStr(d.from || '', 80) && c.is_active);
  const to = state.cities.find((c) => c.name === sbStr(d.to || '', 80) && c.is_active);
  if (!from || !to) throw new ApiError('Please choose valid departure and destination cities.', 422);
  if (from.id === to.id) throw new ApiError('Departure city and destination city must be different.', 422);

  const tripType = d.tripType === 'round-trip' ? 'round-trip' : 'one-way';
  const travelDate = d.travelDate || '';
  if (!validDate(travelDate)) throw new ApiError('Please choose a valid travel date.', 422);
  if (trip) {
    if (trip.from_city !== from.name || trip.to_city !== to.name) {
      throw new ApiError('The selected trip does not match this route. Please search again.', 422);
    }
    if (trip.travel_date !== travelDate) {
      throw new ApiError('The selected trip is for a different date. Please search again.', 422);
    }
  }
  const today = todayEat();
  if (travelDate < today) throw new ApiError('Travel date cannot be in the past.', 422);
  if (travelDate === today && parseMinutes(busDepTime) <= nowEatMinutes()) {
    throw new ApiError('This departure has already left today. Please choose another bus or date.', 422);
  }

  let returnDate = null;
  if (tripType === 'round-trip') {
    const retIn = d.returnDate || '';
    if (!validDate(retIn) || retIn < travelDate) {
      throw new ApiError('Return date must be on or after the travel date.', 422);
    }
    returnDate = retIn;
  }

  const seatsIn = Array.isArray(d.seats) ? d.seats : [];
  const seatSet = new Set();
  for (const s of seatsIn) {
    const n = Number(s);
    if (!Number.isInteger(n) || n < 1 || n > bus.total_seats) {
      throw new ApiError('Invalid seat number.', 422);
    }
    seatSet.add(n);
  }
  const seats = [...seatSet].sort((a, b) => a - b);
  if (seats.length === 0) {
    throw new ApiError('Please select at least one coach seat from the seating chart (Step 3).', 422);
  }
  const reserved = getReservedSeats();
  for (const n of seats) {
    if (reserved.includes(n)) {
      throw new ApiError(`Seat ${n} is already booked. Please choose a different seat.`, 409);
    }
  }

  let returnTrip = null;
  if (trip) {
    const rem = tripRemaining(bus.total_seats, trip.booked_seats);
    if (seats.length > rem) {
      throw new ApiError(`Only ${rem} seat(s) are left on this trip. Please choose another departure.`, 409);
    }
    const taken = takenSeats(bus.id, travelDate, trip.id);
    for (const n of seats) {
      if (taken.includes(n)) {
        throw new ApiError(`Seat ${n} is already booked on this trip. Please choose a different seat.`, 409);
      }
    }
    if (tripType === 'round-trip' && returnDate) {
      returnTrip = findReturnTrip(from.name, to.name, returnDate, bus.class_code, seats.length);
      if (returnTrip) {
        const takenR = takenSeats(returnTrip.bus_id, returnDate, returnTrip.id);
        for (const n of seats) {
          if (takenR.includes(n)) {
            throw new ApiError(`Seat ${n} is already booked on the return trip (${returnDate}). Please choose a different seat.`, 409);
          }
        }
      }
    }
  } else {
    const legs = [...new Set([travelDate, returnDate].filter(Boolean))];
    for (const legDate of legs) {
      const taken = takenSeats(bus.id, legDate, null);
      for (const n of seats) {
        if (taken.includes(n)) {
          throw new ApiError(`Seat ${n} is already booked on ${legDate}. Please choose a different seat.`, 409);
        }
      }
    }
  }

  const addIn = d.addOns && typeof d.addOns === 'object' ? d.addOns : {};
  const selectedExtras = {};
  for (const ex of state.travelExtras) {
    if (ex.is_active && addIn[ex.code]) selectedExtras[ex.code] = Number(ex.price_etb);
  }

  const promoCode = sbStr(d.promoCode || '', 30).toUpperCase();
  if (promoCode && !/^[A-Z0-9\-]{2,30}$/.test(promoCode)) {
    throw new ApiError('Promo code may only contain letters and numbers.', 422);
  }
  let promo = null;
  if (promoCode) {
    promo = state.promoCodes.find((x) => x.code === promoCode && x.is_active) || null;
    if (promo && promo.expires_at && promo.expires_at < today) promo = null;
    if (promo && promo.max_uses !== null && promo.times_used >= promo.max_uses) promo = null;
    if (!promo) {
      throw new ApiError(`Promo code ${promoCode} is not valid any more. Please re-apply your promo code.`, 422);
    }
  }

  const pm = state.paymentMethods.find((x) => x.code === sbStr(d.paymentMethod || '', 30) && x.is_active);
  if (!pm) throw new ApiError('Please select an authorized payment method.', 422);

  let account = sbStr(d.paymentAccount || '', 60) || pm.default_account;
  if (!/^[A-Za-z0-9 .\-]{2,60}$/.test(account)) {
    throw new ApiError('Payment account may only contain letters, numbers, spaces, dots and dashes.', 422);
  }

  const reference = sbStr(d.paymentReference || '', 60);
  if (reference && !/^[A-Za-z0-9 .\-]{2,60}$/.test(reference)) {
    throw new ApiError('Payment reference may only contain letters, numbers, spaces, dots and dashes.', 422);
  }

  let code = sbStr(d.ticketId || '', 40).toUpperCase();
  if (!/^ETH-BUS-[A-Z0-9]{3,16}-[0-9]{3}$/.test(code) || state.tickets.some((x) => x.ticket_code === code)) {
    code = `ETH-BUS-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 1000)}`;
  }

  const bd = calcPrice(unitPrice, seats.length, tripType === 'round-trip', selectedExtras, promo);
  const distance = routeDistance(from.name, from.distance_from_addis_km, to.name, to.distance_from_addis_km);
  const depTime = addHours12(busDepTime, 0);
  const arrTime = addHours12(busDepTime, busDuration);
  const now = isoNow();
  const expiresAt = new Date(Date.now() + holdMinutes() * 60 * 1000).toISOString();

  const ticket = {
    id: state.nextIds.ticket++,
    ticket_code: code,
    owner_token: owner,
    bus_id: bus.id,
    bus_class_code: bus.class_code,
    from_city_id: from.id,
    to_city_id: to.id,
    trip_type: tripType,
    travel_date: travelDate,
    return_date: returnDate,
    departure_time: depTime,
    arrival_time: arrTime,
    duration_hours: busDuration,
    distance_km: distance,
    passenger_name: name,
    passenger_phone: phone,
    passenger_email: email,
    emergency_contact: emergency,
    gender,
    meal_preference: meal,
    assistance: assist,
    seat_count: seats.length,
    unit_price: unitPrice,
    base_fare: bd.baseFare,
    extras_total: bd.extrasTotal,
    subtotal: bd.subtotal,
    discount_amount: bd.discountAmount,
    total_price: bd.netTotal,
    promo_code: promo ? promo.code : null,
    payment_method_code: pm.code,
    payment_account: account,
    status: 'PENDING_PAYMENT',
    issued_at: now,
    boarded_at: null,
    cancelled_at: null,
    trip_id: trip ? trip.id : null,
    return_trip_id: returnTrip ? returnTrip.id : null,
    expires_at: expiresAt,
  };
  state.tickets.push(ticket);

  const legs = [];
  if (trip) {
    legs.push({ tripId: trip.id, date: travelDate, bus: bus.id });
    if (returnDate && (returnTrip || returnDate !== travelDate)) {
      legs.push({
        tripId: returnTrip ? returnTrip.id : null,
        date: returnDate,
        bus: returnTrip ? returnTrip.bus_id : bus.id,
      });
    }
  } else {
    for (const legDate of [...new Set([travelDate, returnDate].filter(Boolean))]) {
      legs.push({ tripId: null, date: legDate, bus: bus.id });
    }
  }
  for (const leg of legs) {
    for (const n of seats) {
      state.ticketSeats.push({
        ticket_id: ticket.id,
        trip_id: leg.tripId,
        bus_id: leg.bus,
        travel_date: leg.date,
        seat_number: n,
        is_active: 1,
      });
    }
  }

  for (const [extraCode, price] of Object.entries(selectedExtras)) {
    state.ticketAddons.push({ ticket_id: ticket.id, extra_code: extraCode, unit_price: price });
  }

  state.payments.push({
    id: state.nextIds.payment++,
    ticket_id: ticket.id,
    method_code: pm.code,
    account,
    amount_etb: bd.netTotal,
    status: 'PENDING',
    paid_at: null,
    refund_etb: 0,
    refunded_at: null,
    reference: reference || null,
  });

  if (promo) promo.times_used += 1;

  logEvent(
    ticket.id,
    'CREATED',
    `Seats ${seats.join(',')} pending payment via ${pm.code}${trip ? ` (trip #${trip.id})` : ''}`
  );

  return formatTicket(ticket);
}

export function rescheduleTicket(code, newDate, owner) {
  if (!validDate(newDate)) throw new ApiError('Please choose a valid travel date.', 422);
  const today = todayEat();
  if (newDate < today) throw new ApiError('Travel date cannot be in the past.', 422);
  expireUnpaid();
  const t = ownedTicket(code, owner);
  if (t.status === 'CANCELLED') throw new ApiError('A cancelled ticket cannot be rescheduled.', 409);
  if (t.status === 'EXPIRED') throw new ApiError('An expired booking cannot be rescheduled. Please create a new booking.', 409);
  if (t.status === 'BOARDED') throw new ApiError('A boarded ticket cannot be rescheduled.', 409);

  const oldDate = t.travel_date;
  if (t.trip_id) {
    ensureTrips(newDate, newDate);
    const candidates = state.trips
      .filter((tr) => tr.travel_date === newDate && (tr.status === 'SCHEDULED' || tr.status === 'BOARDING'))
      .map((tr) => getTripRow(tr.id))
      .filter(
        (r) =>
          r &&
          r.from_city_id === t.from_city_id &&
          r.to_city_id === t.to_city_id &&
          r.bus_id &&
          r.bus_active &&
          r.operational_status === 'ACTIVE' &&
          tripRemaining(r.total_seats, r.booked_seats) >= t.seat_count
      )
      .sort((a, b) => {
        const am = a.class_code === t.bus_class_code ? 0 : 1;
        const bm = b.class_code === t.bus_class_code ? 0 : 1;
        if (am !== bm) return am - bm;
        return a.departure_time.localeCompare(b.departure_time) || a.id - b.id;
      });
    const found = candidates[0];
    if (!found) throw new ApiError('No seats are available on that date. Please choose another date.', 409);
    if (newDate === today && parseMinutes(found.departure_time) <= nowEatMinutes()) {
      throw new ApiError('This departure has already left today. Please choose another date.', 422);
    }
    for (const s of state.ticketSeats) {
      if (s.ticket_id === t.id && s.travel_date === oldDate) {
        s.trip_id = found.id;
        s.bus_id = found.bus_id;
        s.travel_date = newDate;
      }
    }
    t.trip_id = found.id;
    t.bus_id = found.bus_id;
    t.departure_time = addHours12(found.departure_time, 0);
    t.arrival_time = addHours12(found.arrival_time, 0);
    t.duration_hours = Number(found.duration_hours);
  } else {
    for (const s of state.ticketSeats) {
      if (s.ticket_id === t.id && s.travel_date === oldDate) {
        s.travel_date = newDate;
      }
    }
  }
  t.travel_date = newDate;
  if (t.trip_type === 'round-trip' && t.return_date && newDate > t.return_date) {
    t.return_date = addDays(newDate, 1);
  }
  logEvent(t.id, 'RESCHEDULED', `${oldDate} -> ${newDate}`);
  return formatTicket(t);
}

export function cancelTicket(code, owner) {
  expireUnpaid();
  const t = ownedTicket(code, owner);
  if (t.status === 'CANCELLED') throw new ApiError('This ticket is already cancelled.', 409);
  if (t.status === 'EXPIRED') throw new ApiError('This unpaid booking has already expired. Its seats were released.', 409);
  if (t.status === 'BOARDED') throw new ApiError('A boarded ticket cannot be cancelled online. Please contact the station.', 409);

  const payment = state.payments.find((p) => p.ticket_id === t.id);
  const paid = payment?.status === 'PAID';
  const pct = refundPercent();
  const refund = paid ? Math.round((t.total_price * pct) / 100) : 0;
  const now = isoNow();

  for (const s of state.ticketSeats) {
    if (s.ticket_id === t.id) s.is_active = null;
  }
  t.status = 'CANCELLED';
  t.cancelled_at = now;
  t.expires_at = null;
  if (payment) {
    if (paid) {
      payment.status = 'REFUNDED';
      payment.refund_etb = refund;
      payment.refunded_at = now;
      logEvent(t.id, 'CANCELLED', `Refund ${refund} ETB (${pct}%)`);
    } else {
      payment.status = 'VOID';
      payment.refund_etb = 0;
      payment.refunded_at = now;
      logEvent(t.id, 'CANCELLED', 'Cancelled before payment; no refund needed');
    }
  }
  return formatTicket(t);
}

function purgeTicket(id) {
  state.ticketSeats = state.ticketSeats.filter((x) => x.ticket_id !== id);
  state.ticketAddons = state.ticketAddons.filter((x) => x.ticket_id !== id);
  state.payments = state.payments.filter((x) => x.ticket_id !== id);
  state.reviews = state.reviews.filter((x) => x.ticket_id !== id);
  state.ticketEvents = state.ticketEvents.filter((x) => x.ticket_id !== id);
  state.tickets = state.tickets.filter((x) => x.id !== id);
}

export function deleteTicket(code, owner) {
  const t = ownedTicket(code, owner);
  if (t.status !== 'CANCELLED' && t.status !== 'EXPIRED') {
    throw new ApiError('Please cancel this ticket first before deleting it from your history.', 409);
  }
  purgeTicket(t.id);
}

export function clearAllTickets(owner) {
  const active = state.tickets.some(
    (t) =>
      t.owner_token === owner &&
      ['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED'].includes(t.status)
  );
  if (active) throw new ApiError('Cancel active tickets first before clearing your history.', 409);
  const ids = state.tickets.filter((t) => t.owner_token === owner).map((t) => t.id);
  for (const id of ids) purgeTicket(id);
}

export function reviewTicket(code, rating, comment, tags, owner) {
  const rVal = Number(rating);
  if (!Number.isInteger(rVal) || rVal < 1 || rVal > 5) {
    throw new ApiError('Rating must be between 1 and 5.', 422);
  }
  const t = ownedTicket(code, owner);
  if (t.status === 'CANCELLED' || t.status === 'EXPIRED') {
    throw new ApiError('A cancelled or expired trip cannot be reviewed.', 409);
  }
  const cmt = sbStr(comment || '', 1000);
  if (cmt && !validPlainText(cmt, 1000)) {
    throw new ApiError('Review text contains invalid characters.', 422);
  }
  const cleanTags = [];
  if (Array.isArray(tags)) {
    for (const raw of tags) {
      const tg = sbStr(raw, 60);
      if (tg && validPlainText(tg, 60) && cleanTags.length < 12) cleanTags.push(tg);
    }
  }
  const now = isoNow();
  const existing = state.reviews.find((r) => r.ticket_id === t.id);
  if (existing) {
    existing.rating = rVal;
    existing.comment = cmt;
    existing.tags = cleanTags;
    existing.reviewed_at = now;
  } else {
    state.reviews.push({
      id: state.nextIds.review++,
      ticket_id: t.id,
      bus_id: t.bus_id,
      rating: rVal,
      comment: cmt,
      tags: cleanTags,
      reviewed_at: now,
    });
    const bus = state.buses.find((b) => b.id === t.bus_id);
    const drv = bus ? state.drivers.find((d) => d.id === bus.driver_id) : null;
    if (drv) {
      const weight = Math.max(1, Number(drv.trips_completed));
      drv.rating = Math.round(((Number(drv.rating) * weight + rVal) / (weight + 1)) * 100) / 100;
    }
  }
  logEvent(t.id, 'REVIEWED', `${rVal}/5`);
  const bus = state.buses.find((b) => b.id === t.bus_id);
  const drv = bus ? state.drivers.find((d) => d.id === bus.driver_id) : null;
  const formatted = formatTicket(t);
  return {
    review: formatted.review || null,
    bus: {
      id: t.bus_id,
      rating: drv ? Number(drv.rating) : null,
      tripsCompleted: drv ? Number(drv.trips_completed) : null,
    },
  };
}

export function toggleBoarding(code, actor = 'staff') {
  expireUnpaid();
  const t = state.tickets.find((x) => x.ticket_code === code);
  if (!t) throw new ApiError('Ticket not found.', 404);
  if (t.status === 'CANCELLED') throw new ApiError('A cancelled ticket cannot be boarded.', 409);
  if (t.status === 'EXPIRED') throw new ApiError('An expired booking cannot be boarded.', 409);
  if (t.status === 'PENDING_PAYMENT') {
    throw new ApiError('This ticket is awaiting payment confirmation and cannot be boarded yet.', 409);
  }
  const next = t.status === 'BOARDED' ? 'CONFIRMED' : 'BOARDED';
  t.status = next;
  t.boarded_at = next === 'BOARDED' ? isoNow() : null;
  logEvent(t.id, next === 'BOARDED' ? 'BOARDED' : 'UNBOARDED', `By ${actor}`);
  return next;
}

export function confirmPayment(ticketId, actor = 'staff') {
  expireUnpaid();
  const t = state.tickets.find((x) => x.id === Number(ticketId));
  if (!t) throw new ApiError('Ticket not found.', 404);
  if (t.status === 'EXPIRED') throw new ApiError('This booking has expired. The seats were released.', 409);
  if (t.status === 'CANCELLED') throw new ApiError('This booking is cancelled.', 409);
  if (t.status !== 'PENDING_PAYMENT') return false;
  const now = isoNow();
  const p = state.payments.find((x) => x.ticket_id === t.id && x.status === 'PENDING');
  if (p) {
    p.status = 'PAID';
    p.paid_at = now;
  }
  t.status = 'CONFIRMED';
  t.boarded_at = null;
  t.expires_at = null;
  logEvent(t.id, 'PAID', `Payment confirmed by ${actor}`);
  return true;
}

export function voidPayment(ticketId, reason = 'Payment reference rejected') {
  const t = state.tickets.find((x) => x.id === Number(ticketId));
  if (!t) throw new ApiError('Ticket not found.', 404);
  if (t.status !== 'PENDING_PAYMENT') throw new ApiError('Only unpaid bookings can be rejected.', 409);
  const now = isoNow();
  for (const s of state.ticketSeats) {
    if (s.ticket_id === t.id) s.is_active = null;
  }
  t.status = 'CANCELLED';
  t.cancelled_at = now;
  t.expires_at = null;
  const p = state.payments.find((x) => x.ticket_id === t.id);
  if (p) {
    p.status = 'VOID';
    p.refund_etb = 0;
    p.refunded_at = now;
  }
  logEvent(t.id, 'CANCELLED', reason);
  return true;
}

export function adminSetTicketStatus(code, newStatus, actor = 'administrator') {
  if (!['PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED'].includes(newStatus)) {
    throw new ApiError('Invalid status.', 422);
  }
  const t = state.tickets.find((x) => x.ticket_code === code);
  if (!t) throw new ApiError('Ticket not found.', 404);
  if (t.status === newStatus) return false;
  const now = isoNow();
  const p = state.payments.find((x) => x.ticket_id === t.id);
  if (newStatus === 'CANCELLED') {
    for (const s of state.ticketSeats) if (s.ticket_id === t.id) s.is_active = null;
    t.status = 'CANCELLED';
    t.cancelled_at = now;
    t.expires_at = null;
    if (p) {
      if (p.status === 'PAID') {
        const refund = Math.round((t.total_price * refundPercent()) / 100);
        p.status = 'REFUNDED';
        p.refund_etb = refund;
        p.refunded_at = now;
        logEvent(t.id, 'CANCELLED', `Refund ${refund} ETB (${refundPercent()}%) by ${actor}`);
      } else {
        p.status = 'VOID';
        p.refund_etb = 0;
        p.refunded_at = now;
        logEvent(t.id, 'CANCELLED', `Cancelled by ${actor}`);
      }
    }
  } else {
    for (const s of state.ticketSeats) if (s.ticket_id === t.id) s.is_active = 1;
    if (newStatus === 'PENDING_PAYMENT') {
      if (p) {
        p.status = 'PENDING';
        p.paid_at = null;
        p.refund_etb = 0;
        p.refunded_at = null;
      }
      t.status = 'PENDING_PAYMENT';
      t.cancelled_at = null;
      t.boarded_at = null;
      t.expires_at = new Date(Date.now() + holdMinutes() * 60 * 1000).toISOString();
    } else {
      if (p) {
        p.status = 'PAID';
        if (!p.paid_at) p.paid_at = now;
        p.refund_etb = 0;
        p.refunded_at = null;
      }
      t.status = newStatus;
      t.cancelled_at = null;
      t.boarded_at = newStatus === 'BOARDED' ? now : null;
      t.expires_at = null;
    }
    logEvent(t.id, newStatus, `Status set by ${actor}`);
  }
  return true;
}

export function buildBootData(owner, csrf) {
  expireUnpaid();
  const today = todayEat();
  ensureTrips(today, addDays(today, 14));

  let defaultDate = today;
  const activeCities = state.cities
    .filter((c) => c.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  if (activeCities.length >= 2) {
    const nowMin = nowEatMinutes();
    const todayBookableCount = state.trips.filter((tr) => {
      if (tr.travel_date !== today || (tr.status !== 'SCHEDULED' && tr.status !== 'BOARDING')) return false;
      const route = state.routes.find((r) => r.id === tr.route_id);
      return (
        route &&
        route.from_city_id === activeCities[0].id &&
        route.to_city_id === activeCities[1].id &&
        parseMinutes(tr.departure_time) > nowMin
      );
    }).length;
    if (todayBookableCount < 3) defaultDate = addDays(today, 1);
  }

  const cities = [];
  const cityDistance = {};
  const cityWeather = {};
  for (const c of activeCities) {
    cities.push(c.name);
    cityDistance[c.name] = Number(c.distance_from_addis_km);
    cityWeather[c.name] = {
      temp: c.weather_temp,
      condition: c.weather_condition,
      icon: c.weather_icon,
    };
  }

  const busClasses = {};
  for (const bc of [...state.busClasses].sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code))) {
    busClasses[bc.code] = {
      type: bc.type_name,
      code: bc.code,
      price: Number(bc.price_etb),
      tagline: bc.tagline,
      description: bc.description,
      badgeColor: bc.badge_color,
      amenities: bc.amenities || [],
      speedFactor: Number(bc.speed_factor),
    };
  }

  const fleet = state.buses
    .filter((b) => b.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((b) => {
      const drv = state.drivers.find((d) => d.id === b.driver_id);
      return {
        id: b.id,
        busNumber: b.bus_number,
        model: b.model,
        plateNumber: b.plate_number,
        driverName: drv?.full_name || '',
        driverPhone: drv?.phone || '',
        driverAvatar: drv?.avatar_url || '',
        rating: Number(drv?.rating || 5),
        tripsCompleted: Number(drv?.trips_completed || 0),
        totalSeats: Number(b.total_seats),
        quality: b.class_code,
        departureTime: addHours12(b.departure_time, 0),
        baseDurationHours: Number(b.base_duration_hours),
        wifi: Boolean(b.has_wifi),
        airConditioning: Boolean(b.has_ac),
        powerOutlets: Boolean(b.has_power_outlets),
        refreshments: Boolean(b.has_refreshments),
        restroom: Boolean(b.has_restroom),
        operationalStatus: b.operational_status,
      };
    });

  const travelExtras = {};
  for (const ex of state.travelExtras
    .filter((x) => x.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code))) {
    travelExtras[ex.code] = {
      id: ex.code,
      name: ex.name,
      price: Number(ex.price_etb),
      icon: ex.icon,
      description: ex.description,
    };
  }

  const promoCodes = {};
  for (const pr of [...state.promoCodes].sort((a, b) => a.code.localeCompare(b.code))) {
    if (!pr.is_active) continue;
    if (pr.expires_at && pr.expires_at < today) continue;
    if (pr.max_uses !== null && pr.times_used >= pr.max_uses) continue;
    promoCodes[pr.code] = {
      discountPercent: Number(pr.discount_percent),
      flatDiscount: Number(pr.flat_discount_etb),
      label: pr.label,
    };
  }

  const paymentMethods = {};
  for (const pm of state.paymentMethods
    .filter((x) => x.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code))) {
    paymentMethods[pm.code] = {
      id: pm.code,
      name: pm.name,
      fullName: pm.full_name,
      description: pm.description,
      icon: pm.icon,
      accent: pm.accent,
      badgeColor: pm.badge_color,
      accountLabel: pm.account_label,
      defaultAccount: pm.default_account,
    };
  }

  const departures = state.trips
    .filter((tr) => tr.travel_date === today && tr.status !== 'CANCELLED')
    .map((tr) => {
      const route = state.routes.find((r) => r.id === tr.route_id);
      const fc = route ? state.cities.find((c) => c.id === route.from_city_id) : null;
      const tc = route ? state.cities.find((c) => c.id === route.to_city_id) : null;
      const bus = tr.bus_id ? state.buses.find((b) => b.id === tr.bus_id) : null;
      return {
        tripId: tr.id,
        time: addHours12(tr.departure_time, 0),
        time24: tr.departure_time.slice(0, 5),
        from: fc?.name || '',
        to: tc?.name || '',
        destination: tc?.name || '',
        bus: bus ? bus.bus_number : 'Bus not assigned',
        plate: bus ? bus.plate_number : '—',
        bay: tr.bay || '—',
        direction: tr.direction,
        status: tr.status,
        statusColor: STATUS_COLORS[tr.status] || STATUS_COLORS.SCHEDULED,
      };
    })
    .sort((a, b) => a.time24.localeCompare(b.time24) || a.tripId - b.tripId);

  const tickets = state.tickets
    .filter((t) => t.owner_token === owner)
    .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at) || b.id - a.id)
    .map(formatTicket);

  return {
    today,
    defaultDate,
    policy: {
      holdMinutes: holdMinutes(),
      refundPercent: refundPercent(),
    },
    cities,
    cityDistance,
    cityWeather,
    busClasses,
    fleet,
    reservedSeats: getReservedSeats(),
    travelExtras,
    promoCodes,
    paymentMethods,
    departures,
    tickets,
    csrf,
    sessionTimeout: SB_SESSION_TIMEOUT,
  };
}

/* ---------------------------------------------------------------------------
 * Session & CSRF helpers (in-memory, CHIPS Partitioned cookie + HMAC CSRF)
 * ------------------------------------------------------------------------- */

const SB_HMAC_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const CSRF_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function isHttpsReq(req) {
  return Boolean(req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
}

function setPartitionedCookie(res, name, value, { maxAgeMs, httpOnly = true, isSecure = false } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/'];
  if (typeof maxAgeMs === 'number') {
    parts.push(`Max-Age=${Math.floor(maxAgeMs / 1000)}`);
  }
  if (httpOnly) parts.push('HttpOnly');
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function signCsrfToken(scope = 'app') {
  const ts = Date.now().toString(36);
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${scope}.${ts}.${nonce}`;
  const sig = crypto.createHmac('sha256', SB_HMAC_SECRET).update(payload).digest('hex').slice(0, 32);
  return `${payload}.${sig}`;
}

export function verifyCsrfToken(token, scope = 'app') {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [tokScope, ts, nonce, sig] = parts;
  if (tokScope !== scope || !ts || !nonce || !sig) return false;
  const parsedTs = parseInt(ts, 36);
  if (!Number.isFinite(parsedTs)) return false;
  const age = Date.now() - parsedTs;
  if (age < -60_000 || age > CSRF_TTL_MS) return false;
  const expected = crypto.createHmac('sha256', SB_HMAC_SECRET).update(`${tokScope}.${ts}.${nonce}`).digest('hex').slice(0, 32);
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

export function isSameOriginRequest(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const reqHost = String(req.headers.host || '').trim().toLowerCase();
    return originHost === fwdHost || originHost === reqHost;
  } catch {
    return false;
  }
}

export const ADMIN_SESSION_TIMEOUT = 1800; // 30 minutes for staff portal

export function getOrCreateSession(req, res) {
  const isSecure = isHttpsReq(req);
  let owner = req.cookies?.sb_owner || '';
  if (!/^[a-f0-9]{32}$/.test(owner)) {
    owner = crypto.randomBytes(16).toString('hex');
    setPartitionedCookie(res, 'sb_owner', owner, {
      maxAgeMs: 1000 * 60 * 60 * 24 * 365 * 2,
      httpOnly: true,
      isSecure,
    });
  }

  let sid = req.cookies?.sb_sid || '';
  let session = sid ? state.sessions.get(sid) : null;
  let sessionEvent = '';

  const now = Date.now();
  if (!session) {
    sid = crypto.randomBytes(16).toString('hex');
    session = {
      id: sid,
      csrf: signCsrfToken('app'),
      lastActivity: now,
      admin: null,
      adminOriginal: null,
      adminLastActivity: 0,
      flash: null,
    };
    state.sessions.set(sid, session);
    setPartitionedCookie(res, 'sb_sid', sid, {
      httpOnly: true,
      isSecure,
    });
  } else {
    const activeLimit = session.admin ? ADMIN_SESSION_TIMEOUT : SB_SESSION_TIMEOUT;
    if (now - session.lastActivity > activeLimit * 1000) {
      sessionEvent = session.admin ? 'admin_expired' : 'expired';
      session.csrf = signCsrfToken('app');
      session.admin = null;
      session.adminOriginal = null;
      session.adminLastActivity = 0;
    }
    session.lastActivity = now;
  }

  return { owner, session, sessionEvent };
}

export function resetSession(req, res) {
  const sid = req.cookies?.sb_sid || '';
  if (sid) state.sessions.delete(sid);
  const newSid = crypto.randomBytes(16).toString('hex');
  const session = {
    id: newSid,
    csrf: signCsrfToken('app'),
    lastActivity: Date.now(),
    admin: null,
    adminOriginal: null,
    adminLastActivity: 0,
    flash: null,
  };
  state.sessions.set(newSid, session);
  const isSecure = isHttpsReq(req);
  setPartitionedCookie(res, 'sb_sid', newSid, {
    httpOnly: true,
    isSecure,
  });
  return session;
}

export function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForScript(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/&/g, '\\u0026')
    .replace(/'/g, '\\u0027');
}
