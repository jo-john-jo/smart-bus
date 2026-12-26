/**
 * Smart Bus Express — Balanced Light Workspace Admin Shell.
 * Crisp cool-slate canvas (#EEF2F6) + clean white cards (#FFFFFF) paired with an Obsidian Charcoal
 * sidebar, rich dark title/logo accents, and vibrant Amber / Sky / Indigo / Copper / Crimson highlights.
 * Zero dark-mode takeover, zero washed-out all-white look, zero green.
 */
import {
  ADMIN_SESSION_TIMEOUT,
  adminCan,
  adminRoleLabel,
  safeJsonForScript,
  state,
} from '../store.js';
import { csrfField, h, initials, navGroups, takeFlash } from './helpers.js';

function getNavBadge(key) {
  if (key === 'payments') {
    const pending = state.tickets.filter((t) => t.status === 'PENDING_PAYMENT').length;
    return pending > 0 ? { text: String(pending), cls: 'bg-amber-500 text-[#0D1117]' } : null;
  }
  if (key === 'fleet') {
    const maint = state.buses.filter((b) => b.operational_status === 'MAINTENANCE').length;
    return maint > 0 ? { text: `${maint}!`, cls: 'bg-red-500 text-white' } : null;
  }
  return null;
}

export function renderAdminLayout(session, title, active, bodyHtml, options = {}) {
  const user = session.admin;
  const role = user?.role || 'ADMIN';
  const flash = takeFlash(session);
  const breadcrumb = options.breadcrumb || 'Admin';
  const headerAction = options.headerAction || '';
  const subtitle = options.subtitle || '';

  let navHtml = '';
  for (const grp of navGroups()) {
    const visible = grp.items.filter((n) => n[4] === 'account' || adminCan(role, n[4]));
    if (!visible.length) continue;
    navHtml += `<div class="adm-nav-group">${h(grp.label)}</div>`;
    for (const [href, label, ic, key] of visible) {
      const on = key === active;
      const badge = getNavBadge(key);
      navHtml += `
        <a href="${h(href)}" ${on ? 'aria-current="page"' : ''} class="adm-nav-link${on ? ' is-active' : ''}">
          <span class="adm-nav-icon"><i data-lucide="${h(ic)}" class="w-4 h-4 shrink-0"></i></span>
          <span class="truncate flex-1">${h(label)}</span>
          ${badge ? `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums ${badge.cls}">${h(badge.text)}</span>` : ''}
        </a>`;
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0D1117">
<title>${h(title)} — Smart Bus Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script>
<script>
  tailwind.config = {
    theme: {
      extend: {
        fontFamily: {
          sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
          display: ['"Outfit"', '"Plus Jakarta Sans"', 'sans-serif'],
          mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        },
        colors: {
          obsidian: { DEFAULT: '#151B23', deep: '#0D1117', surface: '#1E2633', hover: '#242F40', border: '#2D3A4E' },
          amber: { 50: '#fffbeb', 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e', 900: '#78350f', 950: '#451a03' }
        }
      }
    }
  };
</script>
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.js"></script>
<style>
  :root {
    --adm-canvas: #EEF2F7;
    --adm-surface: #FFFFFF;
    --adm-border: #DCE3ED;
    --adm-border-soft: #E8EDF4;
    --adm-ink: #0F172A;
    --adm-muted: #526074;
    --adm-sidebar: #0F151E;
    --adm-sidebar-border: #1E2837;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    background-color: var(--adm-canvas);
    color: var(--adm-ink);
  }
  body {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
    background-image:
      radial-gradient(760px 300px at 95% -4%, rgba(245, 158, 11, 0.09), transparent 65%),
      radial-gradient(640px 260px at 18% -4%, rgba(14, 165, 233, 0.07), transparent 65%);
    background-attachment: fixed;
  }
  .font-display { font-family: 'Outfit', 'Plus Jakarta Sans', sans-serif; }
  .font-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .tabular-nums { font-variant-numeric: tabular-nums; }

  /* Workspace Shell */
  .adm-shell { display: flex; min-height: 100vh; }
  .adm-sidebar {
    width: 260px; flex-shrink: 0;
    background: linear-gradient(180deg, #131A24 0%, #0C1118 100%);
    color: #CBD5E1;
    border-right: 1px solid var(--adm-sidebar-border);
    display: flex; flex-direction: column;
    position: fixed; inset: 0 auto 0 0; z-index: 40;
    transform: translateX(-100%);
    transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
  }
  .adm-sidebar.is-open { transform: translateX(0); }
  @media (min-width: 1024px) {
    .adm-sidebar { position: sticky; top: 0; height: 100vh; transform: none; }
  }
  .adm-scrim {
    position: fixed; inset: 0; z-index: 35; background: rgba(10, 14, 22, 0.55);
    backdrop-filter: blur(2px);
    opacity: 0; pointer-events: none; transition: opacity 160ms ease;
  }
  .adm-scrim.is-open { opacity: 1; pointer-events: auto; }
  @media (min-width: 1024px) { .adm-scrim { display: none; } }

  .adm-nav-scroll { flex: 1; overflow-y: auto; padding: 12px 12px 16px; }
  .adm-nav-scroll::-webkit-scrollbar { width: 4px; }
  .adm-nav-scroll::-webkit-scrollbar-thumb { background: #2A3649; border-radius: 99px; }

  .adm-nav-group {
    font-size: 10.5px; font-weight: 700; color: #64748B;
    text-transform: uppercase; letter-spacing: 0.08em;
    padding: 16px 12px 6px;
  }
  .adm-nav-group:first-child { padding-top: 8px; }
  .adm-nav-link {
    display: flex; align-items: center; gap: 10px;
    padding: 8.5px 11px; margin-bottom: 3px; border-radius: 9px;
    font-size: 13.5px; font-weight: 500; color: #9FB0C4; text-decoration: none;
    border: 1px solid transparent;
    transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
    white-space: nowrap;
  }
  .adm-nav-icon {
    width: 26px; height: 26px; border-radius: 7px;
    display: inline-flex; align-items: center; justify-content: center;
    background: rgba(148, 163, 184, 0.08); color: #8FA0B5;
    transition: background-color 140ms ease, color 140ms ease;
    flex-shrink: 0;
  }
  .adm-nav-link:hover { background: rgba(255, 255, 255, 0.06); color: #F8FAFC; }
  .adm-nav-link:hover .adm-nav-icon { background: rgba(255, 255, 255, 0.12); color: #FFFFFF; }
  .adm-nav-link.is-active {
    background: linear-gradient(90deg, rgba(245, 158, 11, 0.20) 0%, rgba(245, 158, 11, 0.08) 100%);
    border-color: rgba(245, 158, 11, 0.35);
    color: #FCD34D; font-weight: 600;
  }
  .adm-nav-link.is-active .adm-nav-icon {
    background: #F59E0B; color: #0F151E;
  }

  .adm-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .adm-topbar {
    position: sticky; top: 0; z-index: 20; height: 66px;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--adm-border);
    box-shadow: 0 1px 0 rgba(15, 23, 42, 0.02), 0 6px 20px -16px rgba(15, 23, 42, 0.18);
    padding: 0 16px; display: flex; align-items: center; justify-content: space-between; gap: 16px;
  }
  .adm-topbar::before {
    content: ""; position: absolute; inset: 0 0 auto 0; height: 3px;
    background: linear-gradient(90deg, #0F151E 0%, #F59E0B 48%, #0EA5E9 100%);
  }
  @media (min-width: 640px) { .adm-topbar { padding: 0 28px; } }

  .adm-content { width: 100%; max-width: 1340px; margin: 0 auto; padding: 24px 16px 44px; flex: 1; }
  @media (min-width: 640px) { .adm-content { padding: 26px 28px 52px; } }

  /* Crisp Light Cards */
  .adm-card {
    background: var(--adm-surface);
    border: 1px solid var(--adm-border);
    border-radius: 13px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03), 0 10px 24px -18px rgba(15, 23, 42, 0.18);
  }
  .adm-card-amber {
    background: linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 65%);
    border: 1px solid #FCD34D;
    border-radius: 13px;
    box-shadow: 0 4px 14px -8px rgba(217, 119, 6, 0.25);
  }
  /* Rich Dark Branded Title / Hero Banner (only accent banner — rest stays bright & clean) */
  .adm-hero {
    background:
      radial-gradient(560px 240px at 96% 15%, rgba(245, 158, 11, 0.26), transparent 65%),
      radial-gradient(420px 200px at 12% 100%, rgba(14, 165, 233, 0.20), transparent 62%),
      linear-gradient(135deg, #162030 0%, #0F151E 100%);
    border: 1px solid #243247;
    border-radius: 14px;
    box-shadow: 0 14px 32px -18px rgba(15, 23, 42, 0.45);
    color: #FFFFFF;
  }

  /* Light KPI Cards with Bold Colored Top Accent & Icon Tile */
  .adm-kpi {
    position: relative; overflow: hidden; display: block; text-decoration: none;
    background: #FFFFFF;
    border: 1px solid var(--adm-border); border-radius: 13px; padding: 18px 20px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
    transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
  }
  .adm-kpi::before {
    content: ""; position: absolute; inset: 0 0 auto 0; height: 3.5px;
  }
  .adm-kpi:hover {
    transform: translateY(-2px);
    box-shadow: 0 12px 24px -14px rgba(15, 23, 42, 0.2);
  }
  .adm-kpi-amber::before { background: linear-gradient(90deg, #D97706, #FBBF24); }
  .adm-kpi-amber:hover { border-color: #F59E0B; }
  .adm-kpi-sky::before { background: linear-gradient(90deg, #0284C7, #38BDF8); }
  .adm-kpi-sky:hover { border-color: #0EA5E9; }
  .adm-kpi-indigo::before { background: linear-gradient(90deg, #4F46E5, #818CF8); }
  .adm-kpi-indigo:hover { border-color: #6366F1; }
  .adm-kpi-copper::before { background: linear-gradient(90deg, #EA580C, #FB923C); }
  .adm-kpi-copper:hover { border-color: #F97316; }
  .adm-kpi-red::before { background: linear-gradient(90deg, #DC2626, #F87171); }
  .adm-kpi-red:hover { border-color: #EF4444; }

  .adm-icon-box {
    width: 38px; height: 38px; border-radius: 10px;
    display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border: 1px solid transparent;
  }
  .adm-icon-amber { background: #FEF3C7; border-color: #FDE68A; color: #B45309; }
  .adm-icon-sky { background: #E0F2FE; border-color: #BAE6FD; color: #0369A1; }
  .adm-icon-indigo { background: #E0E7FF; border-color: #C7D2FE; color: #4338CA; }
  .adm-icon-copper { background: #FFEDD5; border-color: #FED7AA; color: #C2410C; }
  .adm-icon-red { background: #FEE2E2; border-color: #FECACA; color: #B91C1C; }

  /* Colored Status Tags for Light Surfaces (zero green) */
  .adm-tag {
    display: inline-flex; align-items: center;
    padding: 3px 9px; border-radius: 6px; border: 1px solid transparent;
    font-size: 11px; font-weight: 600; white-space: nowrap; letter-spacing: 0.01em;
  }
  .adm-tag-amber { background: #FEF3C7; border-color: #FCD34D; color: #92400E; }
  .adm-tag-amber-solid { background: #D97706; border-color: #D97706; color: #FFFFFF; }
  .adm-tag-sky { background: #E0F2FE; border-color: #7DD3FC; color: #075985; }
  .adm-tag-indigo { background: #E0E7FF; border-color: #A5B4FC; color: #3730A3; }
  .adm-tag-copper { background: #FFEDD5; border-color: #FDBA74; color: #9A3412; }
  .adm-tag-red { background: #FEE2E2; border-color: #FCA5A5; color: #991B1B; }
  .adm-tag-slate { background: #F1F5F9; border-color: #CBD5E1; color: #475569; }

  /* Clean Light Tables with Tinted Headers */
  .adm-table-wrap { width: 100%; overflow-x: auto; }
  .adm-table { width: 100%; border-collapse: collapse; font-size: 13.5px; text-align: left; }
  .adm-table thead tr { border-bottom: 1px solid var(--adm-border); background: #F1F5F9; }
  .adm-table th {
    padding: 11px 16px; font-size: 11px; font-weight: 700; color: #475569;
    text-transform: uppercase; letter-spacing: 0.06em;
    white-space: nowrap;
  }
  .adm-table td {
    padding: 13px 16px; border-bottom: 1px solid var(--adm-border-soft); vertical-align: middle; color: #1E293B;
  }
  .adm-table tbody tr:last-child td { border-bottom: 0; }
  .adm-table tbody tr:hover td { background: #F8FAFC; }

  /* Crisp Light Form Controls */
  .adm-input, .adm-select, .adm-textarea {
    width: 100%; min-height: 38px; padding: 7px 12px;
    background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 8px;
    font-size: 13.5px; color: #0F172A; font-family: inherit;
    transition: border-color 140ms ease, box-shadow 140ms ease;
    outline: none;
  }
  .adm-input::placeholder, .adm-textarea::placeholder { color: #94A3B8; }
  .adm-input:focus, .adm-select:focus, .adm-textarea:focus {
    border-color: #D97706; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.18);
  }
  .adm-input[readonly] { background: #F1F5F9; color: #64748B; cursor: not-allowed; }

  /* Rich Accent Buttons */
  .adm-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    height: 38px; padding: 0 16px; border-radius: 8px; border: 1px solid transparent;
    font-size: 13px; font-weight: 600; white-space: nowrap; cursor: pointer;
    text-decoration: none; transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 100ms ease;
  }
  .adm-btn:active { transform: translateY(1px); }
  .adm-btn-sm { height: 32px; padding: 0 12px; font-size: 12.5px; }
  .adm-btn-primary { background: #0F151E; color: #FFFFFF; border-color: #0F151E; }
  .adm-btn-primary:hover { background: #1E293B; border-color: #1E293B; }
  .adm-btn-amber { background: #F59E0B; color: #0F151E; border-color: #F59E0B; font-weight: 700; }
  .adm-btn-amber:hover { background: #D97706; color: #FFFFFF; border-color: #D97706; }
  .adm-btn-secondary { background: #FFFFFF; border-color: #CBD5E1; color: #1E293B; }
  .adm-btn-secondary:hover { background: #F1F5F9; border-color: #94A3B8; color: #0F172A; }
  .adm-btn-sky { background: #E0F2FE; border-color: #7DD3FC; color: #0369A1; }
  .adm-btn-sky:hover { background: #0284C7; border-color: #0284C7; color: #FFFFFF; }
  .adm-btn-danger { background: #FFFFFF; border-color: #FECACA; color: #B91C1C; }
  .adm-btn-danger:hover { background: #FEE2E2; border-color: #F87171; }
  .adm-btn-danger-solid { background: #DC2626; color: #FFFFFF; border-color: #DC2626; }
  .adm-btn-danger-solid:hover { background: #B91C1C; }

  /* Colored Segmented Filter Tabs */
  .adm-seg {
    display: inline-flex; flex-wrap: wrap; gap: 3px; padding: 4px;
    background: #E2E8F0; border-radius: 10px;
  }
  .adm-seg a {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 5.5px 12px; border-radius: 7px; font-size: 12.5px; font-weight: 500;
    color: #334155; text-decoration: none; white-space: nowrap;
    transition: background-color 140ms ease, color 140ms ease;
  }
  .adm-seg a:hover { color: #0F172A; background: rgba(255, 255, 255, 0.55); }
  .adm-seg a.is-on {
    background: #0F151E; color: #FCD34D; font-weight: 600;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.18);
  }

  /* Flash & Quick Login Banners */
  .adm-banner-amber {
    background: #FFFBEB; border: 1px solid #FCD34D; color: #78350F; border-radius: 12px;
  }
  .adm-banner-red {
    background: #FEF2F2; border: 1px solid #FCA5A5; color: #991B1B; border-radius: 12px;
  }
  .adm-banner-sky {
    background: #F0F9FF; border: 1px solid #7DD3FC; color: #0C4A6E; border-radius: 12px;
  }

  .adm-row-link { color: #B45309; font-weight: 600; text-decoration: none; }
  .adm-row-link:hover { color: #92400E; text-decoration: underline; text-underline-offset: 2px; }

  details.adm-disclosure > summary { list-style: none; cursor: pointer; }
  details.adm-disclosure > summary::-webkit-details-marker { display: none; }

  /* Dark-title accent band for card headers */
  .adm-card-head-dark {
    background: linear-gradient(90deg, #131B27 0%, #1B2738 100%);
    color: #FFFFFF;
    border-bottom: 2px solid #F59E0B;
  }

  @media (prefers-reduced-motion: reduce) {
    .adm-sidebar, .adm-scrim, .adm-kpi { transition: none; }
  }
</style>
</head>
<body>
<div class="adm-shell">
  <div id="admScrim" class="adm-scrim" onclick="toggleAdmDrawer(false)"></div>

  <aside id="admSidebar" class="adm-sidebar" aria-label="Admin navigation">
    <div class="h-[66px] px-4 flex items-center justify-between border-b border-[#1E2837] shrink-0">
      <a href="index.php" class="flex items-center gap-3 no-underline min-w-0">
        <img src="../assets/img/smart_bus_emblem.jpg?v=3" alt="Smart Bus Express" class="w-9 h-9 rounded-lg object-cover border border-amber-400/50 shrink-0">
        <div class="min-w-0">
          <div class="font-display font-bold text-[15px] text-white tracking-tight whitespace-nowrap truncate">Smart Bus</div>
          <div class="text-[10.5px] font-semibold text-amber-400 tracking-wide whitespace-nowrap">Control Center</div>
        </div>
      </a>
      <button type="button" onclick="toggleAdmDrawer(false)" class="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1E2631]" aria-label="Close navigation">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <nav class="adm-nav-scroll" aria-label="Admin sections">${navHtml}</nav>

    <div class="p-3 border-t border-[#1E2837] space-y-2.5 shrink-0 bg-[#0B0F15]">
      <div class="flex items-center gap-2.5 px-2 py-1.5">
        <div class="w-9 h-9 rounded-lg bg-amber-500 text-[#0F151E] font-display font-bold text-xs flex items-center justify-center shrink-0">${h(initials(user?.name || user?.username))}</div>
        <div class="min-w-0 flex-1">
          <div class="text-[13px] font-semibold text-white truncate">${h(user?.name || user?.username)}</div>
          <div class="text-[11px] text-sky-300 truncate">${h(adminRoleLabel(role))}</div>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-1.5">
        <a href="../" class="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-slate-200 bg-[#17202D] border border-[#263244] hover:bg-[#202C3D] hover:text-white transition whitespace-nowrap no-underline">
          <i data-lucide="external-link" class="w-3.5 h-3.5 text-sky-400"></i> Site
        </a>
        <a href="logout.php" class="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-red-300 bg-[#17202D] border border-red-500/30 hover:bg-red-500/15 hover:text-red-200 transition whitespace-nowrap no-underline">
          <i data-lucide="log-out" class="w-3.5 h-3.5"></i> Sign out
        </a>
      </div>
    </div>
  </aside>

  <div class="adm-main">
    <header class="adm-topbar">
      <div class="flex items-center gap-3 min-w-0">
        <button type="button" onclick="toggleAdmDrawer(true)" class="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100" aria-label="Open navigation">
          <i data-lucide="menu" class="w-5 h-5"></i>
        </button>
        <div class="flex items-center gap-2 text-sm min-w-0 truncate">
          <span class="hidden sm:inline text-slate-500 font-medium whitespace-nowrap">${h(breadcrumb)}</span>
          <span class="hidden sm:inline text-amber-500 font-bold" aria-hidden="true">/</span>
          <h1 class="font-display font-bold text-slate-900 text-base sm:text-lg tracking-tight truncate">${h(title)}</h1>
        </div>
      </div>

      <div class="flex items-center gap-3 shrink-0">
        <span id="sb-admin-timer" class="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap" title="Auto-logout on inactivity">
          <i data-lucide="clock" class="w-3.5 h-3.5 text-amber-600"></i>
          <span>Session ${Math.floor(ADMIN_SESSION_TIMEOUT / 60)}:00</span>
        </span>
        ${headerAction}
      </div>
    </header>

    <main class="adm-content space-y-6">
      ${subtitle ? `<p class="text-sm text-slate-600 -mt-2.5">${h(subtitle)}</p>` : ''}

      ${
        session.adminOriginal
          ? `<div class="adm-banner-amber px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div class="text-sm">
                Viewing as <strong>${h(user.name || user.username)}</strong> (${h(adminRoleLabel(role))}) via quick login. Your administrator session is preserved.
              </div>
              <form method="post" action="switch-back.php">${csrfField()}
                <button class="adm-btn adm-btn-sm adm-btn-primary">Return to Administrator</button>
              </form>
            </div>`
          : ''
      }

      ${
        flash
          ? `<div role="${flash[0] === 'ok' ? 'status' : 'alert'}" class="${flash[0] === 'ok' ? 'adm-banner-sky' : 'adm-banner-red'} px-4 py-3 flex items-center justify-between gap-3 text-sm font-medium">
              <span>${h(flash[1])}</span>
              <button type="button" onclick="this.parentElement.remove()" class="opacity-70 hover:opacity-100 text-xs font-semibold whitespace-nowrap bg-transparent border-0 cursor-pointer">Dismiss</button>
            </div>`
          : ''
      }

      ${bodyHtml}
    </main>
  </div>
</div>

<script>
if (window.lucide) lucide.createIcons();
function toggleAdmDrawer(open) {
  var sb = document.getElementById('admSidebar');
  var sc = document.getElementById('admScrim');
  if (!sb || !sc) return;
  sb.classList.toggle('is-open', open);
  sc.classList.toggle('is-open', open);
}
(function () {
  var TIMEOUT = ${ADMIN_SESSION_TIMEOUT};
  var WARN = 120;
  var lastActive = Date.now();
  var lastPing = Date.now();
  var csrf = ${safeJsonForScript(session.csrf)};
  var badge = document.getElementById('sb-admin-timer');
  function fmt(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function ping() {
    lastPing = Date.now();
    fetch('../api/tickets.php?action=ping', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: '{}'
    }).then(function (r) {
      if (r.status === 401) window.location.href = 'logout.php?expired=1';
    }).catch(function () {});
  }
  function touch() {
    var now = Date.now();
    lastActive = now;
    if (now - lastPing > 30000) ping();
  }
  ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, touch, { passive: true });
  });
  setInterval(function () {
    var elapsed = Math.floor((Date.now() - lastActive) / 1000);
    var left = Math.max(0, TIMEOUT - elapsed);
    if (badge) {
      var span = badge.querySelector('span');
      if (span) span.textContent = 'Session ' + fmt(left);
      else badge.textContent = 'Session ' + fmt(left);
      if (left <= WARN) {
        badge.style.color = '#B91C1C';
        badge.style.background = '#FEF2F2';
        badge.style.borderColor = '#FCA5A5';
      }
    }
    if (elapsed >= TIMEOUT) window.location.href = 'logout.php?expired=1';
  }, 1000);
})();
</script>
</body>
</html>`;
}

export function renderLoginPage(error = '', notice = '', rememberedUser = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0F151E">
<title>Sign in — Smart Bus Admin</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    padding: 1.5rem; font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    background:
      radial-gradient(880px 420px at 88% 12%, rgba(245, 158, 11, 0.16), transparent 60%),
      radial-gradient(760px 400px at 12% 88%, rgba(14, 165, 233, 0.14), transparent 60%),
      #E8EEF5;
    color: #0F172A; -webkit-font-smoothing: antialiased;
  }
  .al-shell {
    width: 100%; max-width: 960px; display: grid; grid-template-columns: 1fr;
    background: #FFFFFF; border: 1px solid #D5DEEA; border-radius: 16px; overflow: hidden;
    box-shadow: 0 28px 60px -24px rgba(15, 23, 42, 0.32);
  }
  @media (min-width: 820px) { .al-shell { grid-template-columns: 1.05fr 1fr; } }
  .al-media {
    position: relative; display: none; min-height: 520px; background: #0D1117; overflow: hidden;
  }
  @media (min-width: 820px) { .al-media { display: flex; flex-direction: column; justify-content: flex-end; padding: 2.5rem; } }
  .al-media img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; }
  .al-media-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(13,17,23,0.18) 0%, rgba(13,17,23,0.92) 100%); }
  .al-media-copy { position: relative; z-index: 2; color: #F8FAFC; }
  .al-media-kicker { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #FBBF24; margin: 0 0 0.55rem; }
  .al-media-copy h2 { font-family: 'Outfit', sans-serif; font-size: 1.85rem; line-height: 1.15; letter-spacing: -0.025em; margin: 0; }
  .al-media-copy p { font-size: 0.9rem; line-height: 1.55; color: #CBD5E1; margin: 0.65rem 0 0; }
  .al-card { padding: 2.5rem 2.25rem; background: #FFFFFF; color: #0F172A; display: flex; flex-direction: column; justify-content: center; border-top: 4px solid #F59E0B; }
  @media (min-width: 640px) { .al-card { padding: 3rem; } }
  .al-brand { display: inline-flex; align-items: center; gap: 0.75rem; margin-bottom: 1.85rem; }
  .al-logo { width: 2.75rem; height: 2.75rem; border-radius: 0.65rem; background: #0D1117; border: 2px solid #F59E0B; overflow: hidden; flex-shrink: 0; }
  .al-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .al-brand-text { font-family: 'Outfit', sans-serif; font-weight: 700; font-size: 1.05rem; color: #0F172A; }
  .al-brand-sub { font-size: 0.72rem; font-weight: 700; color: #D97706; letter-spacing: 0.04em; text-transform: uppercase; }
  .al-title { margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.7rem; font-weight: 700; letter-spacing: -0.025em; color: #0F172A; }
  .al-sub { margin: 0.35rem 0 0; font-size: 0.9rem; color: #526074; }
  .al-alert { margin-top: 1.1rem; padding: 0.75rem 0.95rem; border-radius: 8px; font-size: 0.84rem; font-weight: 500; line-height: 1.45; }
  .al-alert-warn { background: #FFFBEB; border: 1px solid #FCD34D; color: #78350F; }
  .al-alert-err { background: #FEF2F2; border: 1px solid #FCA5A5; color: #991B1B; }
  .al-form { margin-top: 1.75rem; }
  .al-field + .al-field { margin-top: 1.1rem; }
  .al-label { display: block; margin: 0 0 0.4rem; font-size: 0.82rem; font-weight: 600; color: #334155; }
  .al-input-wrap { position: relative; }
  .al-icon { position: absolute; left: 0.85rem; top: 50%; transform: translateY(-50%); width: 1.05rem; height: 1.05rem; color: #64748B; pointer-events: none; }
  .al-input { width: 100%; height: 2.9rem; padding: 0 0.9rem 0 2.5rem; font-family: inherit; font-size: 0.92rem; color: #0F172A; background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; outline: none; transition: border-color 140ms, box-shadow 140ms, background 140ms; }
  .al-input:focus { background: #FFFFFF; border-color: #D97706; box-shadow: 0 0 0 3px rgba(245,158,11,0.2); }
  .al-input.al-pw { padding-right: 2.8rem; }
  .al-eye { position: absolute; right: 0.4rem; top: 50%; transform: translateY(-50%); width: 2.1rem; height: 2.1rem; display: flex; align-items: center; justify-content: center; background: none; border: 0; border-radius: 6px; color: #64748B; cursor: pointer; }
  .al-eye:hover { background: #EEF2F6; color: #0F172A; }
  .al-eye svg { width: 1.05rem; height: 1.05rem; }
  .al-submit { width: 100%; margin-top: 1.4rem; height: 2.95rem; border: 0; border-radius: 8px; cursor: pointer; font-family: inherit; font-size: 0.92rem; font-weight: 700; color: #FFFFFF; background: linear-gradient(90deg, #0F151E 0%, #1E2A3C 100%); transition: filter 140ms; }
  .al-submit:hover { filter: brightness(1.15); }
  .al-hint { margin: 1rem 0 0; font-size: 0.78rem; font-family: 'JetBrains Mono', monospace; color: #64748B; text-align: center; }
  .al-back { display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem; margin-top: 1.25rem; font-size: 0.85rem; font-weight: 600; color: #0284C7; text-decoration: none; }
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
        <div>
          <div class="al-brand-text">Smart Bus Express</div>
          <div class="al-brand-sub">Admin Portal</div>
        </div>
      </div>
      <h1 class="al-title">Sign in to Operations</h1>
      <p class="al-sub">Authorized staff portal for dispatch, finance, and gate control.</p>
      ${notice ? `<div class="al-alert al-alert-warn" role="status">${h(notice)}</div>` : ''}
      ${error ? `<div class="al-alert al-alert-err" role="alert">${h(error)}</div>` : ''}
      <form method="post" action="login.php" class="al-form" autocomplete="on">
        ${csrfField()}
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
