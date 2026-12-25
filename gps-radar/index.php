<?php
declare(strict_types=1);

require_once __DIR__ . '/api/telemetry.php';

$radarData = getRadarData();
$initialCorridor = $radarData['corridors'][0];
$initialPct = (int) round($initialCorridor['defaultProgress'] * 100);
$initialCompletedKm = (int) round($initialCorridor['totalDistanceKm'] * $initialCorridor['defaultProgress']);
$initialRemainingKm = max(0, $initialCorridor['totalDistanceKm'] - $initialCompletedKm);
$initialLoadPct = (int) round(($initialCorridor['seatsOccupied'] / $initialCorridor['capacity']) * 100);
$initialOpenSeats = max(0, $initialCorridor['capacity'] - $initialCorridor['seatsOccupied']);
$initialClock = date('H:i:s');

function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
}
?>
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Smart Bus Express — Live Intercity GPS Bus Radar</title>
    <meta name="description" content="Real-time satellite GPS tracking of Smart Bus Express coaches across Ethiopian national highways." />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
      rel="stylesheet"
    />
    <link rel="stylesheet" href="css/radar.css" />
  </head>
  <body>
    <main class="radar-page animate-card-enter">
      <!-- Live Intercity GPS Bus Radar Header -->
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
                  <span id="lastGpsHeader">Last GPS: <?= e($initialClock) ?> (just now)</span>
                </span>
              </div>
              <p class="radar-subtitle">
                Real-time satellite GPS tracking of Smart Bus Express coaches across Ethiopian national highways
              </p>
            </div>
          </div>

          <div class="audio-actions">
            <button type="button" id="paCallBtn" class="btn btn-amber">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
              <span id="paCallLabel">PA Terminal Gate Call</span>
            </button>

            <button type="button" id="hornBtn" class="btn btn-secondary">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              <span id="hornLabel">Bus Horn</span>
            </button>
          </div>
        </div>

        <div class="radar-header-bottom">
          <div class="corridor-list" id="corridorButtons">
            <?php foreach ($radarData['corridors'] as $index => $corridor): ?>
              <button
                type="button"
                class="corridor-btn<?= $index === 0 ? ' is-active' : '' ?>"
                data-corridor-id="<?= e($corridor['id']) ?>"
              >
                <?= e($corridor['busCode']) ?> · <?= e($corridor['origin']) ?> → <?= e($corridor['destination']) ?>
              </button>
            <?php endforeach; ?>
          </div>

          <div class="playback-controls">
            <button type="button" id="playToggleBtn" class="btn btn-control is-playing">
              <svg id="playToggleIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
              <span id="playToggleLabel">Pause</span>
            </button>
            <button type="button" id="speedBtn" class="btn btn-control tabular-nums" aria-label="Toggle playback speed">
              1×
            </button>
            <button type="button" id="resetBtn" class="btn btn-control btn-icon" title="Reset to scheduled checkpoint" aria-label="Reset bus position">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </section>

      <!-- 6 Live Telemetry KPI Cards -->
      <section class="metrics-grid" aria-label="Live coach telemetry metrics">
        <article class="card metric-card">
          <div class="metric-head">
            <p class="metric-label">Cruising speed</p>
            <svg class="metric-icon text-emerald" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m12 14 4-4" />
              <path d="M3.34 19a10 10 0 1 1 17.32 0" />
            </svg>
          </div>
          <div>
            <p class="metric-value text-emerald tabular-nums" id="metricSpeed"><?= (int) $initialCorridor['cruisingSpeedKmh'] ?></p>
            <p class="metric-sub">km/h (Governed)</p>
          </div>
        </article>

        <article class="card metric-card">
          <div class="metric-head">
            <p class="metric-label">Route progress</p>
            <svg class="metric-icon text-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="6" cy="19" r="3" />
              <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
              <circle cx="18" cy="5" r="3" />
            </svg>
          </div>
          <div>
            <p class="metric-value text-ink tabular-nums" id="metricProgress"><?= $initialPct ?>%</p>
            <div class="mini-progress" aria-hidden="true">
              <div class="mini-progress-fill" id="metricProgressBar" style="width: <?= $initialPct ?>%"></div>
            </div>
            <p class="metric-sub metric-sub-tight tabular-nums" id="metricProgressSub"><?= $initialCompletedKm ?> / <?= (int) $initialCorridor['totalDistanceKm'] ?> km</p>
          </div>
        </article>

        <article class="card metric-card">
          <div class="metric-head">
            <p class="metric-label">Remaining distance</p>
            <svg class="metric-icon text-danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </div>
          <div>
            <p class="metric-value text-danger tabular-nums" id="metricRemaining"><?= $initialRemainingKm ?></p>
            <p class="metric-sub tabular-nums" id="metricRemainingSub">km · ETA —</p>
          </div>
        </article>

        <article class="card metric-card">
          <div class="metric-head">
            <p class="metric-label">Cabin AC temp</p>
            <svg class="metric-icon text-sky" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" />
            </svg>
          </div>
          <div>
            <p class="metric-value text-sky tabular-nums" id="metricTemp"><?= number_format((float) $initialCorridor['cabinTempC'], 1) ?>°C</p>
            <p class="metric-sub">Dual Climate</p>
          </div>
        </article>

        <article class="card metric-card">
          <div class="metric-head">
            <p class="metric-label">Altitude elevation</p>
            <svg class="metric-icon text-violet" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
            </svg>
          </div>
          <div>
            <p class="metric-value text-violet tabular-nums" id="metricAltitude"><?= number_format((int) $initialCorridor['elevationBaseM']) ?> m</p>
            <p class="metric-sub">Highland Highway</p>
          </div>
        </article>

        <article class="card metric-card">
          <div class="metric-head">
            <p class="metric-label">Wi-Fi satellite</p>
            <svg class="metric-icon text-emerald-bright" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h.01" />
              <path d="M2 8.82a15 15 0 0 1 20 0" />
              <path d="M5 12.859a10 10 0 0 1 14 0" />
              <path d="M8.5 16.429a5 5 0 0 1 7 0" />
            </svg>
          </div>
          <div>
            <p class="metric-value text-emerald-bright tabular-nums" id="metricWifi"><?= (int) $initialCorridor['wifiMbps'] ?> Mbps</p>
            <p class="metric-sub">Starlink Onboard</p>
          </div>
        </article>
      </section>

      <!-- Dark Navy Map + Coach Information Split -->
      <div class="map-split">
        <section class="map-panel" id="mapSection" aria-label="Highway Route GPS Map">
          <div class="map-topbar">
            <div>
              <div class="map-title-row">
                <h2>Highway Route GPS Map</h2>
                <span class="map-sep" aria-hidden="true">·</span>
                <span class="map-bus-code tabular-nums" id="mapBusCode"><?= e($initialCorridor['busCode']) ?> (<?= e($initialCorridor['highwayShield']) ?>)</span>
              </div>
              <p class="map-subtitle" id="mapSubtitle">
                <?= e($initialCorridor['origin']) ?> → <?= e($initialCorridor['destination']) ?> · <?= e($initialCorridor['highwayLabel']) ?>
              </p>
            </div>

            <div class="map-topbar-actions">
              <div class="bus-select-wrap">
                <svg class="bus-select-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M4 6 2 7" />
                  <path d="M10 6h4" />
                  <path d="m22 7-2-1" />
                  <rect width="16" height="16" x="4" y="3" rx="2" />
                  <path d="M4 11h16" />
                  <path d="M8 15h.01" />
                  <path d="M16 15h.01" />
                  <path d="M6 19v2" />
                  <path d="M18 21v-2" />
                </svg>
                <select id="busSelector" class="bus-select" aria-label="Select active coach to track">
                  <?php foreach ($radarData['corridors'] as $corridor): ?>
                    <option value="<?= e($corridor['id']) ?>">
                      <?= e($corridor['busCode']) ?>: <?= e($corridor['origin']) ?> → <?= e($corridor['destination']) ?>
                    </option>
                  <?php endforeach; ?>
                </select>
              </div>

              <div class="live-pill tabular-nums">
                <span class="live-dot is-pulsing" id="liveDot" aria-hidden="true"></span>
                <span id="liveSpeedBadge">LIVE · <?= (int) $initialCorridor['cruisingSpeedKmh'] ?> KM/H</span>
              </div>
            </div>
          </div>

          <div class="map-canvas-wrap">
            <!-- Map Fullscreen + Zoom Controls -->
            <div class="map-zoom-controls">
              <button type="button" id="fullscreenBtn" class="map-zoom-btn" title="Fullscreen map" aria-label="Open map fullscreen">
                <svg id="fullscreenIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </button>
              <button type="button" id="zoomInBtn" class="map-zoom-btn" title="Zoom in" aria-label="Zoom in map">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="11" y1="8" x2="11" y2="14" />
                  <line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              </button>
              <button type="button" id="zoomOutBtn" class="map-zoom-btn" title="Zoom out" aria-label="Zoom out map">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              </button>
              <button type="button" id="zoomResetBtn" class="map-zoom-btn map-zoom-btn-muted" title="Fit full network" aria-label="Reset map view">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                  <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                  <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                  <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                </svg>
              </button>
            </div>

            <!-- Interactive City Hover Tooltip -->
            <div class="map-tooltip" id="mapTooltip" hidden>
              <p class="map-tooltip-name" id="mapTooltipName"></p>
              <p class="map-tooltip-meta tabular-nums" id="mapTooltipMeta"></p>
            </div>

            <svg
              id="highwaySvg"
              viewBox="0 0 1040 660"
              role="img"
              aria-label="Highway Route GPS Map across Ethiopia's 14 Smart Bus Express cities"
            ></svg>
          </div>

          <div class="map-footer">
            <div class="scrubber-row">
              <span class="scrubber-label tabular-nums" id="scrubKm"><?= $initialCompletedKm ?> km</span>
              <input
                type="range"
                id="progressScrubber"
                class="radar-scrubber"
                min="0"
                max="100"
                value="<?= $initialPct ?>"
                aria-label="Route progress scrubber"
              />
              <span class="scrubber-label-strong tabular-nums" id="scrubPct"><?= $initialPct ?>% of <?= (int) $initialCorridor['totalDistanceKm'] ?> km</span>
            </div>

            <div class="legend-row">
              <div class="legend-items">
                <span class="legend-item"><i class="dot dot-origin"></i>Active route / Origin</span>
                <span class="legend-item"><i class="dot dot-dest"></i>Destination</span>
                <span class="legend-item">
                  <span class="legend-bus-avatar">
                    <img src="images/smart_bus_logo.jpg" alt="" />
                  </span>
                  <strong id="legendCoach">Coach <?= e($initialCorridor['busCode']) ?></strong>
                </span>
              </div>
              <div class="coords-group tabular-nums">
                <span class="updated-readout">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span id="lastGpsFooter">Updated <?= e($initialClock) ?></span>
                </span>
                <span aria-hidden="true">·</span>
                <span class="sat-readout">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M13 7 9 3 5 7l4 4" />
                    <path d="m17 11 4 4-4 4-4-4" />
                    <path d="m8 12 4 4 6-6-4-4Z" />
                    <path d="m16 8 3-3" />
                    <path d="M9 21a6 6 0 0 0-6-6" />
                  </svg>
                  <span id="liveSatellites"><?= (int) $initialCorridor['satellites'] ?> sats</span>
                </span>
                <span aria-hidden="true">·</span>
                <span id="liveCoords">8.5400°N, 39.2700°E</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Coach Information & Vehicle Diagnostics Panel -->
        <aside class="card coach-card">
          <div class="coach-top">
            <div class="coach-head">
              <div class="coach-logo-box">
                <img src="images/smart_bus_logo.jpg" alt="Smart Bus Express coach" />
              </div>
              <div class="coach-identity">
                <h3 id="coachTitle">Coach <?= e($initialCorridor['busCode']) ?></h3>
                <p id="coachModel" class="coach-model"><?= e($initialCorridor['model']) ?></p>
                <p id="coachPlate" class="coach-plate tabular-nums"><?= e($initialCorridor['plate']) ?> · <?= e($initialCorridor['busClass']) ?></p>
              </div>
            </div>

            <div class="occupancy-block">
              <div class="occupancy-row">
                <span class="occupancy-label">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span>Passenger occupancy</span>
                </span>
                <strong id="coachPassengers" class="tabular-nums"><?= (int) $initialCorridor['seatsOccupied'] ?> / <?= (int) $initialCorridor['capacity'] ?> (<?= $initialLoadPct ?>%)</strong>
              </div>
              <div class="occupancy-bar" aria-hidden="true">
                <div class="occupancy-fill" id="coachOccupancyBar" style="width: <?= $initialLoadPct ?>%"></div>
              </div>
              <p class="occupancy-sub tabular-nums" id="coachOpenSeats"><?= $initialOpenSeats ?> <?= $initialOpenSeats === 1 ? 'seat' : 'seats' ?> available for roadside pickup</p>
            </div>

            <dl class="coach-details">
              <div class="coach-detail-top">
                <dt>Assigned driver</dt>
                <dd>
                  <span id="coachDriver" class="driver-name"><?= e($initialCorridor['driver']) ?></span>
                  <span id="coachDriverExp" class="driver-exp"><?= e($initialCorridor['driverExperience']) ?></span>
                </dd>
              </div>
              <div>
                <dt>Departure gate</dt>
                <dd id="coachGate" class="text-emerald tabular-nums"><?= e($initialCorridor['gate']) ?></dd>
              </div>
              <div>
                <dt class="dt-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
                  </svg>
                  <span>Compass heading</span>
                </dt>
                <dd id="coachHeading" class="tabular-nums">S · 175°</dd>
              </div>
              <div>
                <dt class="dt-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="3 11 22 2 13 21 11 13 3 11" />
                  </svg>
                  <span>Next waypoint</span>
                </dt>
                <dd id="coachNextStop" class="tabular-nums">—</dd>
              </div>
              <div>
                <dt class="dt-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>Last GPS update</span>
                </dt>
                <dd id="lastGpsCard" class="mono tabular-nums"><?= e($initialClock) ?> (just now)</dd>
              </div>
            </dl>

            <div class="health-section">
              <p class="health-title">Coach systems &amp; health</p>
              <div class="health-grid">
                <div class="health-tile">
                  <p class="health-label">
                    <svg class="text-emerald" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <line x1="3" y1="22" x2="15" y2="22" />
                      <line x1="4" y1="9" x2="14" y2="9" />
                      <path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18" />
                      <path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5" />
                    </svg>
                    <span>Fuel tank</span>
                  </p>
                  <p class="health-val tabular-nums" id="healthFuel"><?= (int) $initialCorridor['fuelPercent'] ?>%</p>
                </div>

                <div class="health-tile">
                  <p class="health-label">
                    <svg class="text-sky" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" />
                    </svg>
                    <span>Engine temp</span>
                  </p>
                  <p class="health-val tabular-nums" id="healthEngine"><?= (int) $initialCorridor['engineTempC'] ?>°C</p>
                </div>

                <div class="health-tile">
                  <p class="health-label">
                    <svg class="text-amber" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="m12 14 4-4" />
                      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
                    </svg>
                    <span>Tire pressure</span>
                  </p>
                  <p class="health-val tabular-nums" id="healthTire"><?= (int) $initialCorridor['tirePressurePsi'] ?> psi</p>
                </div>

                <div class="health-tile">
                  <p class="health-label">
                    <svg class="text-violet" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M13 7 9 3 5 7l4 4" />
                      <path d="m17 11 4 4-4 4-4-4" />
                      <path d="m8 12 4 4 6-6-4-4Z" />
                      <path d="m16 8 3-3" />
                      <path d="M9 21a6 6 0 0 0-6-6" />
                    </svg>
                    <span>GPS lock</span>
                  </p>
                  <p class="health-val tabular-nums" id="healthGps"><?= (int) $initialCorridor['satellites'] ?> sats</p>
                </div>
              </div>
            </div>
          </div>

          <div class="coach-foot tabular-nums">
            <div>
              <span>Departed</span>
              <strong id="coachDeparted"><?= e($initialCorridor['departureTime']) ?></strong>
            </div>
            <div class="align-center">
              <span>Time left</span>
              <strong id="coachEtaLeft" class="text-amber">—</strong>
            </div>
            <div class="align-right">
              <span>Scheduled arrival</span>
              <strong id="coachArrival" class="text-danger"><?= e($initialCorridor['etaTime']) ?></strong>
            </div>
          </div>
        </aside>
      </div>

      <!-- Scheduled Corridor Waypoints + Live Elevation Profile -->
      <section class="card waypoints-card" aria-label="Scheduled Corridor Waypoints">
        <div class="waypoints-head">
          <div>
            <h3>Scheduled Corridor Waypoints</h3>
            <p id="waypointsSubtitle">
              <?= e($initialCorridor['busCode']) ?> · <?= e($initialCorridor['origin']) ?> → <?= e($initialCorridor['destination']) ?> · Click any waypoint to jump the radar
            </p>
          </div>
          <span class="waypoints-count tabular-nums" id="waypointsCount">
            <?= count($initialCorridor['stops']) ?> waypoints · <?= (int) $initialCorridor['totalDistanceKm'] ?> km total
          </span>
        </div>

        <div class="elevation-strip">
          <div class="elevation-head">
            <span class="elevation-title">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
              </svg>
              <span>Highway elevation profile</span>
            </span>
            <span class="elevation-meta tabular-nums" id="elevationMeta">Range —</span>
          </div>
          <svg id="elevationSvg" viewBox="0 0 640 76" class="elevation-svg" aria-label="Corridor elevation profile"></svg>
        </div>

        <div class="table-scroll">
          <table class="waypoints-table">
            <thead>
              <tr>
                <th>Stop #</th>
                <th>Waypoint city</th>
                <th class="align-right">Distance</th>
                <th class="align-right">Elevation</th>
                <th class="align-right">Scheduled time</th>
                <th class="align-right">Status</th>
              </tr>
            </thead>
            <tbody id="waypointsBody"></tbody>
          </table>
        </div>
      </section>
    </main>

    <!-- Initial PHP data hydrated safely for instant zero-latency load (also available at api/telemetry.php) -->
    <script>
      window.SMART_BUS_RADAR_DATA = <?= json_encode($radarData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?>;
    </script>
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
</html>
