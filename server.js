/**
 * Smart Bus Express — Node.js Express server.
 * Replaces Apache/PHP/MySQL runtime while preserving the exact original frontend,
 * assets, GPS radar, JSON API contract, and admin panel UI.
 */
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  ApiError,
  adminCan,
  buildBootData,
  cancelTicket,
  clearAllTickets,
  createTicket,
  deleteTicket,
  escapeHtml,
  getOrCreateSession,
  getTicket,
  isSameOriginRequest,
  rescheduleTicket,
  resetSession,
  reviewTicket,
  safeJsonForScript,
  sbStr,
  searchTrips,
  takenSeats,
  toggleBoarding,
  verifyCsrfToken,
} from './lib/store.js';
import { getRadarData } from './lib/radar-data.js';
import adminRouter from './lib/admin-routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

function noCache(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function assetVersion(relPath) {
  try {
    return Math.floor(fs.statSync(path.join(__dirname, relPath)).mtimeMs / 1000);
  } catch {
    return 1;
  }
}

/* ----------------------------- Static assets ----------------------------- */
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/gps-radar/css', express.static(path.join(__dirname, 'gps-radar/css')));
app.use('/gps-radar/js', express.static(path.join(__dirname, 'gps-radar/js')));
app.use('/gps-radar/images', express.static(path.join(__dirname, 'gps-radar/images')));

/* ------------------------------- Main app -------------------------------- */
app.get(['/', '/index.php'], (req, res) => {
  noCache(res);
  const { owner, session } = getOrCreateSession(req, res);
  const boot = buildBootData(owner, session.csrf);
  const vStyle = assetVersion('assets/css/style.css');
  const vRadar = assetVersion('assets/css/radar.css');
  const vAmUi = assetVersion('assets/js/am-ui.js');
  const vApp = assetVersion('assets/js/app.js');

  res.type('html').send(`<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Smart Bus Express — Modern E-Ticketing &amp; Transit System</title>
  <meta name="description" content="Next-generation intercity smart bus booking system. Real-time seat selection and digital boarding passes." />

  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Noto+Sans+Ethiopic:wght@400;500;600;700;800&display=swap" rel="stylesheet" />

  <!-- Tailwind CSS -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
            display: ['"Outfit"', '"Plus Jakarta Sans"', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
          },
          colors: {
            brand: {
              50: '#fffbeb',
              100: '#fef3c7',
              200: '#fde68a',
              300: '#fcd34d',
              400: '#fbbf24',
              500: '#d97706',
              600: '#b45309',
              700: '#151b23',
              800: '#11161d',
              900: '#0d1117',
              950: '#0a0d12',
            },
            amber: {
              450: '#f59e0b',
              500: '#d97706',
              600: '#b45309',
            },
            navy: {
              850: '#12171f',
              900: '#0d1117',
              950: '#0a0d12',
            }
          },
          animation: {
            'fade-in': 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
            'slide-up': 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            'shake': 'shake 0.4s ease-in-out',
            'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
            'scanline': 'scanline 2s linear infinite',
            'float': 'float 4s ease-in-out infinite',
          },
          keyframes: {
            fadeIn: {
              '0%': { opacity: '0', transform: 'translateY(6px)' },
              '100%': { opacity: '1', transform: 'translateY(0)' },
            },
            slideUp: {
              '0%': { opacity: '0', transform: 'translateY(16px)' },
              '100%': { opacity: '1', transform: 'translateY(0)' },
            },
            shake: {
              '0%, 100%': { transform: 'translateX(0)' },
              '20%': { transform: 'translateX(-6px)' },
              '40%': { transform: 'translateX(6px)' },
              '60%': { transform: 'translateX(-4px)' },
              '80%': { transform: 'translateX(4px)' },
            },
            scanline: {
              '0%': { transform: 'translateY(-100%)' },
              '100%': { transform: 'translateY(400%)' },
            },
            float: {
              '0%, 100%': { transform: 'translateY(0)' },
              '50%': { transform: 'translateY(-6px)' },
            }
          }
        }
      }
    };
  </script>

  <!-- External Libraries -->
  <script src="https://unpkg.com/lucide@latest/dist/umd/lucide.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode/1.4.4/qrcode.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"></script>

  <link rel="stylesheet" href="assets/css/style.css?v=${vStyle}" />
  <link rel="stylesheet" href="assets/css/radar.css?v=${vRadar}" />
</head>

<body class="min-h-screen bg-[#F4F5F7] dark:bg-[#0A0D12] text-[#11161D] dark:text-[#F1F5F9] font-sans antialiased mesh-gradient selection:bg-[#F59E0B] selection:text-[#0A0D12] transition-colors duration-200">
  <div id="root" class="min-h-screen flex flex-col"></div>

<script>window.SB_BOOT = ${safeJsonForScript(boot)};</script>
<script src="assets/js/am-ui.js?v=${vAmUi}"></script>
<script src="assets/js/app.js?v=${vApp}"></script>
</body>
</html>`);
});

/* ------------------------------ Tickets API ------------------------------ */
app.all('/api/tickets.php', (req, res) => {
  noCache(res);
  try {
    if (req.method !== 'POST') {
      throw new ApiError('POST required.', 405);
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const action = String(req.query.action || '');
    const isReadOnlyAction = action === 'search_trips' || action === 'taken_seats' || action === 'verify';

    const { owner, session, sessionEvent } = getOrCreateSession(req, res);
    if (!isReadOnlyAction && sessionEvent === 'admin_expired') {
      return res.status(401).json({
        ok: false,
        sessionExpired: true,
        error: 'Session expired after 2 minutes 30 seconds of inactivity. Please start a new session.',
      });
    }

    if (!isReadOnlyAction) {
      const sent = String(req.headers['x-csrf-token'] || '');
      const sessionMatch =
        sent.length > 0 &&
        Boolean(session.csrf) &&
        sent.length === session.csrf.length &&
        crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(session.csrf));
      const signedOk = verifyCsrfToken(sent, 'app') && isSameOriginRequest(req);
      if (!sessionMatch && !signedOk) {
        throw new ApiError('Your session has expired. Please reload the page and try again.', 403);
      }
    }

    const code = sbStr(body.ticketId || '', 40).toUpperCase();
    const isAdmin = Boolean(session.admin);
    const canBoard = isAdmin && adminCan(session.admin.role, 'boarding');

    switch (action) {
      case 'ping':
        if (isAdmin) session.adminLastActivity = Date.now();
        return res.json({ ok: true });

      case 'logout_session':
        resetSession(req, res);
        return res.json({ ok: true, closed: true });

      case 'create': {
        const ticket = createTicket(body.ticket || null, owner);
        return res.json({ ok: true, ticket });
      }

      case 'reschedule': {
        const ticket = rescheduleTicket(code, body.newDate || '', owner);
        return res.json({ ok: true, ticket });
      }

      case 'cancel': {
        const ticket = cancelTicket(code, owner);
        return res.json({ ok: true, ticket });
      }

      case 'delete':
        deleteTicket(code, owner);
        return res.json({ ok: true });

      case 'clear_all':
        clearAllTickets(owner);
        return res.json({ ok: true });

      case 'review': {
        const out = reviewTicket(code, body.rating || 0, body.comment || '', body.tags || [], owner);
        return res.json({ ok: true, review: out.review, bus: out.bus });
      }

      case 'verify':
        return res.json({ ok: true, ticket: getTicket(code, isAdmin ? null : owner) });

      case 'toggle_boarding': {
        if (!canBoard) {
          throw new ApiError('Only authorized boarding staff can mark passengers as boarded.', 403);
        }
        const status = toggleBoarding(code, session.admin.username);
        return res.json({ ok: true, status, ticket: getTicket(code, null) });
      }

      case 'search_trips': {
        const trips = searchTrips(body.from || '', body.to || '', body.date || '');
        return res.json({ ok: true, trips, csrf: session.csrf });
      }

      case 'taken_seats': {
        const seats = takenSeats(
          body.busId || '',
          body.date || '',
          body.tripId !== undefined && body.tripId !== null ? Number(body.tripId) : null
        );
        return res.json({ ok: true, seats });
      }

      default:
        throw new ApiError('Unknown action.', 400);
    }
  } catch (e) {
    if (e instanceof ApiError) {
      return res.status(e.status).json({ ok: false, error: e.message });
    }
    return res.status(500).json({ ok: false, error: 'Server error.' });
  }
});

/* ------------------------------- GPS Radar ------------------------------- */
app.get('/gps-radar/api/telemetry.php', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getRadarData());
});

app.get(['/gps-radar', '/gps-radar/', '/gps-radar/index.php'], (req, res) => {
  if (req.originalUrl === '/gps-radar') {
    return res.redirect('/gps-radar/');
  }
  const radarData = getRadarData();
  const c = radarData.corridors[0];
  const pct = Math.round(c.defaultProgress * 100);
  const completedKm = Math.round(c.totalDistanceKm * c.defaultProgress);
  const remainingKm = Math.max(0, c.totalDistanceKm - completedKm);
  const loadPct = Math.round((c.seatsOccupied / c.capacity) * 100);
  const openSeats = Math.max(0, c.capacity - c.seatsOccupied);
  const clock = new Date().toISOString().slice(11, 19);

  const e = escapeHtml;
  res.type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Smart Bus Express — Live Intercity GPS Bus Radar</title>
    <meta name="description" content="Real-time satellite GPS tracking of Smart Bus Express coaches across Ethiopian national highways." />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="css/radar.css" />
  </head>
  <body>
    <main class="radar-page animate-card-enter">
      <section class="card radar-header-card" aria-label="Live Intercity GPS Bus Radar">
        <div class="radar-header-top">
          <div class="radar-brand">
            <div class="radar-icon-box" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19.07 4.93A10 10 0 0 0 6.99 3.34" />
                <path d="M4 6h.01" />
                <path d="M2.29 9.62A10 10 0 1 0 21.31 8.35" />
                <path d="M16.24 7.76A6 6 0 1 0 8.23 16.67" />
                <path d="M12 18h.01" />
                <path d="M17.99 11.66A6 6 0 0 1 15.77 16.67" />
                <circle cx="12" cy="12" r="2" />
                <path d="m13.41 10.59 5.66-5.66" />
              </svg>
            </div>
            <div class="radar-title-wrap">
              <div class="radar-title-row">
                <h1>Live Intercity GPS Bus Radar</h1>
                <span class="sep" aria-hidden="true">·</span>
                <span class="telemetry-text" id="telemetryStatus">Telemetry active · Live tracking</span>
                <span class="sep" aria-hidden="true">·</span>
                <span class="last-gps-header tabular-nums">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span id="lastGpsHeader">Last GPS: ${e(clock)} (just now)</span>
                </span>
              </div>
              <p class="radar-subtitle">Real-time satellite GPS tracking of Smart Bus Express coaches across Ethiopian national highways</p>
            </div>
          </div>
          <div class="audio-actions">
            <button type="button" id="paCallBtn" class="btn btn-amber">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /></svg>
              <span id="paCallLabel">PA Terminal Gate Call</span>
            </button>
            <button type="button" id="hornBtn" class="btn btn-secondary">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
              <span id="hornLabel">Bus Horn</span>
            </button>
          </div>
        </div>
        <div class="radar-header-bottom">
          <div class="corridor-list" id="corridorButtons">
            ${radarData.corridors
              .map(
                (cor, idx) => `<button type="button" class="corridor-btn${idx === 0 ? ' is-active' : ''}" data-corridor-id="${e(cor.id)}">${e(cor.busCode)} · ${e(cor.origin)} → ${e(cor.destination)}</button>`
              )
              .join('')}
          </div>
          <div class="playback-controls">
            <button type="button" id="playToggleBtn" class="btn btn-control is-playing">
              <svg id="playToggleIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
              <span id="playToggleLabel">Pause</span>
            </button>
            <button type="button" id="speedBtn" class="btn btn-control tabular-nums" aria-label="Toggle playback speed">1×</button>
            <button type="button" id="resetBtn" class="btn btn-control btn-icon" title="Reset to scheduled checkpoint" aria-label="Reset bus position">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
            </button>
          </div>
        </div>
      </section>
      <section class="metrics-grid" aria-label="Live coach telemetry metrics">
        <article class="card metric-card"><div class="metric-head"><p class="metric-label">Cruising speed</p></div><div><p class="metric-value text-emerald tabular-nums" id="metricSpeed">${c.cruisingSpeedKmh}</p><p class="metric-sub">km/h (Governed)</p></div></article>
        <article class="card metric-card"><div class="metric-head"><p class="metric-label">Route progress</p></div><div><p class="metric-value text-ink tabular-nums" id="metricProgress">${pct}%</p><div class="mini-progress"><div class="mini-progress-fill" id="metricProgressBar" style="width:${pct}%"></div></div><p class="metric-sub metric-sub-tight tabular-nums" id="metricProgressSub">${completedKm} / ${c.totalDistanceKm} km</p></div></article>
        <article class="card metric-card"><div class="metric-head"><p class="metric-label">Remaining distance</p></div><div><p class="metric-value text-danger tabular-nums" id="metricRemaining">${remainingKm}</p><p class="metric-sub tabular-nums" id="metricRemainingSub">km · ETA —</p></div></article>
        <article class="card metric-card"><div class="metric-head"><p class="metric-label">Cabin AC temp</p></div><div><p class="metric-value text-sky tabular-nums" id="metricTemp">${Number(c.cabinTempC).toFixed(1)}°C</p><p class="metric-sub">Dual Climate</p></div></article>
        <article class="card metric-card"><div class="metric-head"><p class="metric-label">Altitude elevation</p></div><div><p class="metric-value text-violet tabular-nums" id="metricAltitude">${c.elevationBaseM.toLocaleString('en-US')} m</p><p class="metric-sub">Highland Highway</p></div></article>
        <article class="card metric-card"><div class="metric-head"><p class="metric-label">Wi-Fi satellite</p></div><div><p class="metric-value text-emerald-bright tabular-nums" id="metricWifi">${c.wifiMbps} Mbps</p><p class="metric-sub">Starlink Onboard</p></div></article>
      </section>
      <div class="map-split">
        <section class="map-panel" id="mapSection" aria-label="Highway Route GPS Map">
          <div class="map-topbar">
            <div>
              <div class="map-title-row"><h2>Highway Route GPS Map</h2><span class="map-sep">·</span><span class="map-bus-code tabular-nums" id="mapBusCode">${e(c.busCode)} (${e(c.highwayShield)})</span></div>
              <p class="map-subtitle" id="mapSubtitle">${e(c.origin)} → ${e(c.destination)} · ${e(c.highwayLabel)}</p>
            </div>
            <div class="map-topbar-actions">
              <div class="bus-select-wrap">
                <select id="busSelector" class="bus-select" aria-label="Select active coach to track">
                  ${radarData.corridors.map((cor) => `<option value="${e(cor.id)}">${e(cor.busCode)}: ${e(cor.origin)} → ${e(cor.destination)}</option>`).join('')}
                </select>
              </div>
              <div class="live-pill tabular-nums"><span class="live-dot is-pulsing" id="liveDot"></span><span id="liveSpeedBadge">LIVE · ${c.cruisingSpeedKmh} KM/H</span></div>
            </div>
          </div>
          <div class="map-canvas-wrap">
            <div class="map-zoom-controls">
              <button type="button" id="fullscreenBtn" class="map-zoom-btn" title="Fullscreen map"><svg id="fullscreenIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></svg></button>
              <button type="button" id="zoomInBtn" class="map-zoom-btn" title="Zoom in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" /></svg></button>
              <button type="button" id="zoomOutBtn" class="map-zoom-btn" title="Zoom out"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="8" y1="11" x2="14" y2="11" /></svg></button>
              <button type="button" id="zoomResetBtn" class="map-zoom-btn map-zoom-btn-muted" title="Fit full network"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /></svg></button>
            </div>
            <div class="map-tooltip" id="mapTooltip" hidden><p class="map-tooltip-name" id="mapTooltipName"></p><p class="map-tooltip-meta tabular-nums" id="mapTooltipMeta"></p></div>
            <svg id="highwaySvg" viewBox="0 0 1040 660" role="img" aria-label="Highway Route GPS Map"></svg>
          </div>
          <div class="map-footer">
            <div class="scrubber-row">
              <span class="scrubber-label tabular-nums" id="scrubKm">${completedKm} km</span>
              <input type="range" id="progressScrubber" class="radar-scrubber" min="0" max="100" value="${pct}" aria-label="Route progress scrubber" />
              <span class="scrubber-label-strong tabular-nums" id="scrubPct">${pct}% of ${c.totalDistanceKm} km</span>
            </div>
            <div class="legend-row">
              <div class="legend-items">
                <span class="legend-item"><i class="dot dot-origin"></i>Active route / Origin</span>
                <span class="legend-item"><i class="dot dot-dest"></i>Destination</span>
                <span class="legend-item"><span class="legend-bus-avatar"><img src="../assets/img/smart_bus_emblem.jpg?v=3" alt="" /></span><strong id="legendCoach">Coach ${e(c.busCode)}</strong></span>
              </div>
              <div class="coords-group tabular-nums">
                <span class="updated-readout"><span id="lastGpsFooter">Updated ${e(clock)}</span></span>
                <span>·</span>
                <span class="sat-readout"><span id="liveSatellites">${c.satellites} sats</span></span>
                <span>·</span>
                <span id="liveCoords">8.5400°N, 39.2700°E</span>
              </div>
            </div>
          </div>
        </section>
        <aside class="card coach-card">
          <div class="coach-top">
            <div class="coach-head">
              <div class="coach-logo-box"><img src="../assets/img/smart_bus_emblem.jpg?v=3" alt="Smart Bus Express coach" /></div>
              <div class="coach-identity">
                <h3 id="coachTitle">Coach ${e(c.busCode)}</h3>
                <p id="coachModel" class="coach-model">${e(c.model)}</p>
                <p id="coachPlate" class="coach-plate tabular-nums">${e(c.plate)} · ${e(c.busClass)}</p>
              </div>
            </div>
            <div class="occupancy-block">
              <div class="occupancy-row"><span class="occupancy-label"><span>Passenger occupancy</span></span><strong id="coachPassengers" class="tabular-nums">${c.seatsOccupied} / ${c.capacity} (${loadPct}%)</strong></div>
              <div class="occupancy-bar"><div class="occupancy-fill" id="coachOccupancyBar" style="width:${loadPct}%"></div></div>
              <p class="occupancy-sub tabular-nums" id="coachOpenSeats">${openSeats} ${openSeats === 1 ? 'seat' : 'seats'} available for roadside pickup</p>
            </div>
            <dl class="coach-details">
              <div class="coach-detail-top"><dt>Assigned driver</dt><dd><span id="coachDriver" class="driver-name">${e(c.driver)}</span><span id="coachDriverExp" class="driver-exp">${e(c.driverExperience)}</span></dd></div>
              <div><dt>Departure gate</dt><dd id="coachGate" class="text-emerald tabular-nums">${e(c.gate)}</dd></div>
              <div><dt>Compass heading</dt><dd id="coachHeading" class="tabular-nums">S · 175°</dd></div>
              <div><dt>Next waypoint</dt><dd id="coachNextStop" class="tabular-nums">—</dd></div>
              <div><dt>Last GPS update</dt><dd id="lastGpsCard" class="mono tabular-nums">${e(clock)} (just now)</dd></div>
            </dl>
            <div class="health-section">
              <p class="health-title">Coach systems &amp; health</p>
              <div class="health-grid">
                <div class="health-tile"><p class="health-label">Fuel tank</p><p class="health-val tabular-nums" id="healthFuel">${c.fuelPercent}%</p></div>
                <div class="health-tile"><p class="health-label">Engine temp</p><p class="health-val tabular-nums" id="healthEngine">${c.engineTempC}°C</p></div>
                <div class="health-tile"><p class="health-label">Tire pressure</p><p class="health-val tabular-nums" id="healthTire">${c.tirePressurePsi} psi</p></div>
                <div class="health-tile"><p class="health-label">GPS lock</p><p class="health-val tabular-nums" id="healthGps">${c.satellites} sats</p></div>
              </div>
            </div>
          </div>
          <div class="coach-foot tabular-nums">
            <div><span>Departed</span><strong id="coachDeparted">${e(c.departureTime)}</strong></div>
            <div class="align-center"><span>Time left</span><strong id="coachEtaLeft" class="text-amber">—</strong></div>
            <div class="align-right"><span>Scheduled arrival</span><strong id="coachArrival" class="text-danger">${e(c.etaTime)}</strong></div>
          </div>
        </aside>
      </div>
      <section class="card waypoints-card" aria-label="Scheduled Corridor Waypoints">
        <div class="waypoints-head">
          <div>
            <h3>Scheduled Corridor Waypoints</h3>
            <p id="waypointsSubtitle">${e(c.busCode)} · ${e(c.origin)} → ${e(c.destination)} · Click any waypoint to jump the radar</p>
          </div>
          <span class="waypoints-count tabular-nums" id="waypointsCount">${c.stops.length} waypoints · ${c.totalDistanceKm} km total</span>
        </div>
        <div class="elevation-strip">
          <div class="elevation-head"><span class="elevation-title">Highway elevation profile</span><span class="elevation-meta tabular-nums" id="elevationMeta">Range —</span></div>
          <svg id="elevationSvg" viewBox="0 0 640 76" class="elevation-svg" aria-label="Corridor elevation profile"></svg>
        </div>
        <div class="table-scroll">
          <table class="waypoints-table">
            <thead><tr><th>Stop #</th><th>Waypoint city</th><th class="align-right">Distance</th><th class="align-right">Elevation</th><th class="align-right">Scheduled time</th><th class="align-right">Status</th></tr></thead>
            <tbody id="waypointsBody"></tbody>
          </table>
        </div>
      </section>
    </main>
    <script>window.SMART_BUS_RADAR_DATA = ${safeJsonForScript(radarData)};</script>
    <script src="js/radar.js"></script>
    <script>
      (function () {
        function sendHeight() {
          parent.postMessage({ type: 'sbRadarHeight', height: document.documentElement.scrollHeight }, '*');
        }
        window.addEventListener('load', sendHeight);
        window.addEventListener('resize', sendHeight);
        if (window.ResizeObserver) new ResizeObserver(sendHeight).observe(document.body);
        window.setInterval(sendHeight, 2000);
      })();
    </script>
  </body>
</html>`);
});

/* ------------------------------ Admin panel ------------------------------ */
app.use(
  '/admin',
  (req, res, next) => {
    if (req.originalUrl === '/admin') return res.redirect(302, '/admin/');
    next();
  },
  adminRouter
);

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Smart Bus Express running on http://0.0.0.0:${PORT}`);
});
