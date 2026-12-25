(function () {
  'use strict';

  const DATA = window.SMART_BUS_RADAR_DATA;
  if (!DATA || !Array.isArray(DATA.corridors) || DATA.corridors.length === 0) {
    return;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAP_WIDTH = 1040;
  const MAP_HEIGHT = 660;
  const LON_MIN = 34.4;
  const LON_MAX = 45.2;
  const LAT_MIN = 4.2;
  const LAT_MAX = 14.95;
  const LOGO_SRC = '../assets/img/smart_bus_emblem.jpg?v=3';

  let selectedCorridor = DATA.corridors[0];
  const fleetProgress = {};
  DATA.corridors.forEach((c) => {
    fleetProgress[c.id] = c.defaultProgress;
  });

  let isPlaying = true;
  let simSpeed = 1;
  let zoomLevel = 1;
  let isFullscreen = false;
  let viewBox = { minX: 0, minY: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
  let lastBusPoint = { x: 455, y: 380 };
  let rafId = 0;
  let lastTs = 0;
  let pingAccumulator = 0;
  let lastUpdatedAt = new Date();
  let activePathEl = null;
  let flowPathEl = null;
  let audioCtx = null;

  const mapSection = document.getElementById('mapSection');
  const svg = document.getElementById('highwaySvg');
  const elevSvg = document.getElementById('elevationSvg');
  const scrubber = document.getElementById('progressScrubber');
  const waypointsBody = document.getElementById('waypointsBody');
  const corridorButtonsWrap = document.getElementById('corridorButtons');
  const busSelector = document.getElementById('busSelector');
  const playToggleBtn = document.getElementById('playToggleBtn');
  const playToggleLabel = document.getElementById('playToggleLabel');
  const playToggleIcon = document.getElementById('playToggleIcon');
  const speedBtn = document.getElementById('speedBtn');
  const resetBtn = document.getElementById('resetBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const fullscreenIcon = document.getElementById('fullscreenIcon');
  const zoomInBtn = document.getElementById('zoomInBtn');
  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomResetBtn = document.getElementById('zoomResetBtn');
  const paCallBtn = document.getElementById('paCallBtn');
  const paCallLabel = document.getElementById('paCallLabel');
  const hornBtn = document.getElementById('hornBtn');
  const hornLabel = document.getElementById('hornLabel');
  const mapTooltip = document.getElementById('mapTooltip');
  const mapTooltipName = document.getElementById('mapTooltipName');
  const mapTooltipMeta = document.getElementById('mapTooltipMeta');

  function formatClock(date) {
    return date.toLocaleTimeString('en-GB', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function updateClockLabels() {
    const secs = Math.max(0, Math.floor((Date.now() - lastUpdatedAt.getTime()) / 1000));
    const age = secs <= 1 ? 'just now' : secs + 's ago';
    const clock = formatClock(lastUpdatedAt);
    const h = document.getElementById('lastGpsHeader');
    if (h) h.textContent = 'Last GPS: ' + clock + ' (' + age + ')';
    const f = document.getElementById('lastGpsFooter');
    if (f) f.textContent = 'Updated ' + clock;
    const card = document.getElementById('lastGpsCard');
    if (card) card.textContent = clock + ' (' + age + ')';
  }

  function touchPing() {
    lastUpdatedAt = new Date();
    updateClockLabels();
  }

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => node.setAttribute(k, String(attrs[k])));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function project(lon, lat) {
    const padX = 64;
    const padY = 44;
    const usableW = MAP_WIDTH - padX * 2;
    const usableH = MAP_HEIGHT - padY * 2;
    return {
      x: padX + ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * usableW,
      y: padY + ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * usableH,
    };
  }

  function buildSmoothPath(points) {
    if (!points || points.length < 2) return '';
    const pts = points.map((p) => project(p.lon, p.lat));
    let d = 'M ' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      d += ' Q ' + pts[i].x.toFixed(2) + ' ' + pts[i].y.toFixed(2) + ' ' + mx.toFixed(2) + ' ' + my.toFixed(2);
    }
    const last = pts[pts.length - 1];
    return d + ' L ' + last.x.toFixed(2) + ' ' + last.y.toFixed(2);
  }

  function buildSmoothClosedPath(points) {
    if (!points || points.length < 3) return '';
    const pts = points.map((p) => project(p.lon, p.lat));
    const len = pts.length;
    const startMidX = (pts[len - 1].x + pts[0].x) / 2;
    const startMidY = (pts[len - 1].y + pts[0].y) / 2;
    let d = 'M ' + startMidX.toFixed(1) + ' ' + startMidY.toFixed(1);
    for (let i = 0; i < len; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % len];
      const mx = (curr.x + next.x) / 2;
      const my = (curr.y + next.y) / 2;
      d += ' Q ' + curr.x.toFixed(1) + ' ' + curr.y.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1);
    }
    return d + ' Z';
  }

  function interpolateGeo(points, t) {
    const c = Math.max(0, Math.min(1, t));
    if (points.length <= 1) return points[0];
    const segs = [];
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const len = Math.hypot(points[i + 1].lon - points[i].lon, points[i + 1].lat - points[i].lat);
      segs.push(len);
      total += len;
    }
    let target = c * total;
    for (let i = 0; i < segs.length; i++) {
      if (target <= segs[i] || i === segs.length - 1) {
        const lt = segs[i] > 0 ? target / segs[i] : 0;
        return {
          lon: points[i].lon + (points[i + 1].lon - points[i].lon) * lt,
          lat: points[i].lat + (points[i + 1].lat - points[i].lat) * lt,
        };
      }
      target -= segs[i];
    }
    return points[points.length - 1];
  }

  function interpolateElevation(stops, km) {
    if (!stops || stops.length === 0) return 1800;
    if (stops.length === 1 || km <= stops[0].kmFromOrigin) return stops[0].elevationM;
    const last = stops[stops.length - 1];
    if (km >= last.kmFromOrigin) return last.elevationM;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (km >= a.kmFromOrigin && km <= b.kmFromOrigin) {
        const span = Math.max(1, b.kmFromOrigin - a.kmFromOrigin);
        const t = (km - a.kmFromOrigin) / span;
        return Math.round(a.elevationM + (b.elevationM - a.elevationM) * t);
      }
    }
    return last.elevationM;
  }

  // Deterministic collision-free city label placement (no overlapping city names)
  function resolveCityLabels(cities, activeNames, originName, destName) {
    const estimateBox = (text, lx, ly, anchor, fontSize) => {
      const w = text.length * fontSize * 0.62 + 8;
      const h = fontSize + 5;
      const x1 = anchor === 'end' ? lx - w : anchor === 'middle' ? lx - w / 2 : lx;
      return { x1, y1: ly - h + 3, x2: x1 + w, y2: ly + 4 };
    };
    const overlaps = (a, b) => !(a.x2 + 4 < b.x1 || a.x1 - 4 > b.x2 || a.y2 + 3 < b.y1 || a.y1 - 3 > b.y2);

    const sorted = cities.slice().sort((a, b) => {
      const pa = a.name === originName || a.name === destName ? 3 : activeNames.has(a.name) ? 2 : a.primary ? 1 : 0;
      const pb = b.name === originName || b.name === destName ? 3 : activeNames.has(b.name) ? 2 : b.primary ? 1 : 0;
      return pb - pa;
    });

    const candidates = [
      { dx: 0, dy: 0, anchor: 'middle' },
      { dx: 18, dy: 4, anchor: 'start' },
      { dx: -18, dy: 4, anchor: 'end' },
      { dx: 0, dy: -18, anchor: 'middle' },
      { dx: 0, dy: 28, anchor: 'middle' },
      { dx: 22, dy: -16, anchor: 'start' },
      { dx: -22, dy: -16, anchor: 'end' },
      { dx: 22, dy: 24, anchor: 'start' },
      { dx: -22, dy: 24, anchor: 'end' },
      { dx: 28, dy: -26, anchor: 'start' },
      { dx: -28, dy: 34, anchor: 'end' },
    ];

    const placed = [];
    const map = {};

    sorted.forEach((city) => {
      const p = project(city.lon, city.lat);
      const isHub = city.name === originName || city.name === destName;
      const fontSize = isHub ? 14.5 : activeNames.has(city.name) ? 12.5 : city.primary ? 12.5 : 11.5;
      let chosen = { px: p.x, py: p.y, lx: p.x + city.dx, ly: p.y + city.dy, anchor: city.anchor, leader: Boolean(city.leader) };

      for (let i = 0; i < candidates.length; i++) {
        const dx = i === 0 ? city.dx : candidates[i].dx;
        const dy = i === 0 ? city.dy : candidates[i].dy;
        const anchor = i === 0 ? city.anchor : candidates[i].anchor;
        const lx = p.x + dx;
        const ly = p.y + dy;
        const box = estimateBox(city.name, lx, ly, anchor, fontSize);
        const inBounds = box.x1 >= 18 && box.x2 <= MAP_WIDTH - 18 && box.y1 >= 18 && box.y2 <= MAP_HEIGHT - 22;
        const hits = placed.some((b) => overlaps(box, b));
        if (inBounds && !hits) {
          chosen = { px: p.x, py: p.y, lx, ly, anchor, leader: Boolean(city.leader) || Math.hypot(dx, dy) > 22 };
          placed.push(box);
          break;
        }
        if (i === candidates.length - 1) placed.push(box);
      }

      map[city.name] = chosen;
    });

    return map;
  }

  function applyViewBox() {
    if (zoomLevel <= 1) {
      viewBox = { minX: 0, minY: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
    } else {
      const origin = selectedCorridor.stops[0];
      const dest = selectedCorridor.stops[selectedCorridor.stops.length - 1];
      const op = project(origin.lon, origin.lat);
      const dp = project(dest.lon, dest.lat);
      const w = MAP_WIDTH / zoomLevel;
      const h = MAP_HEIGHT / zoomLevel;
      const focusX = (op.x + dp.x + lastBusPoint.x) / 3;
      const focusY = (op.y + dp.y + lastBusPoint.y) / 3;
      viewBox = {
        minX: Math.max(0, Math.min(MAP_WIDTH - w, focusX - w / 2)),
        minY: Math.max(0, Math.min(MAP_HEIGHT - h, focusY - h / 2)),
        w,
        h,
      };
    }
    svg.setAttribute(
      'viewBox',
      viewBox.minX.toFixed(1) + ' ' + viewBox.minY.toFixed(1) + ' ' + viewBox.w.toFixed(1) + ' ' + viewBox.h.toFixed(1),
    );
  }

  function showTooltip(name, elevationM, x, y, routeHint) {
    if (!mapTooltip) return;
    mapTooltipName.textContent = name;
    mapTooltipMeta.textContent =
      'Elevation ' + Number(elevationM).toLocaleString('en-US') + ' m' + (routeHint ? ' · ' + routeHint : '');
    const leftPct = Math.min(82, Math.max(14, ((x - viewBox.minX) / viewBox.w) * 100));
    const topPct = Math.max(8, ((y - viewBox.minY) / viewBox.h) * 100 - 11);
    mapTooltip.style.left = leftPct + '%';
    mapTooltip.style.top = topPct + '%';
    mapTooltip.hidden = false;
  }

  function hideTooltip() {
    if (mapTooltip) mapTooltip.hidden = true;
  }

  function updateFullscreenIcon() {
    while (fullscreenIcon.firstChild) fullscreenIcon.removeChild(fullscreenIcon.firstChild);
    if (isFullscreen) {
      el('polyline', { points: '4 14 10 14 10 20' }, fullscreenIcon);
      el('polyline', { points: '20 10 14 10 14 4' }, fullscreenIcon);
      el('line', { x1: 14, y1: 10, x2: 21, y2: 3 }, fullscreenIcon);
      el('line', { x1: 3, y1: 21, x2: 10, y2: 14 }, fullscreenIcon);
    } else {
      el('polyline', { points: '15 3 21 3 21 9' }, fullscreenIcon);
      el('polyline', { points: '9 21 3 21 3 15' }, fullscreenIcon);
      el('line', { x1: 21, y1: 3, x2: 14, y2: 10 }, fullscreenIcon);
      el('line', { x1: 3, y1: 21, x2: 10, y2: 14 }, fullscreenIcon);
    }
    fullscreenBtn.setAttribute('aria-label', isFullscreen ? 'Exit fullscreen map' : 'Open map fullscreen');
    fullscreenBtn.setAttribute('title', isFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen map');
    mapSection.classList.toggle('is-fullscreen', isFullscreen);
  }

  function getAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playHorn() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [
      { start: 0, dur: 0.2 },
      { start: 0.28, dur: 0.34 },
    ].forEach((b) => {
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, now + b.start);
      gain.gain.setValueAtTime(0.0001, now + b.start);
      gain.gain.linearRampToValueAtTime(0.11, now + b.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + b.start + b.dur);
      [185, 233].forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + b.start);
        osc.connect(filter);
        osc.start(now + b.start);
        osc.stop(now + b.start + b.dur + 0.02);
      });
      filter.connect(gain);
      gain.connect(ctx.destination);
    });
  }

  function playPaCall(corridor, onDone) {
    const ctx = getAudioCtx();
    if (ctx) {
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const t = now + idx * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          'Attention Smart Bus Express passengers. Coach ' +
            corridor.busCode +
            ' from ' +
            corridor.origin +
            ' to ' +
            corridor.destination +
            ' is now boarding at ' +
            corridor.gate +
            '.',
        );
        utter.rate = 0.96;
        utter.onend = onDone;
        utter.onerror = onDone;
        window.setTimeout(() => window.speechSynthesis.speak(utter), 420);
        return;
      } catch (err) {
        // fallback below
      }
    }
    window.setTimeout(onDone, 1400);
  }

  function renderMap() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    hideTooltip();

    const defs = el('defs', null, svg);

    const minor = el('pattern', { id: 'gridMinor', width: 52, height: 52, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M 52 0 L 0 0 0 52', fill: 'none', stroke: '#0F1F33', 'stroke-width': 0.8 }, minor);

    const major = el('pattern', { id: 'gridMajor', width: 208, height: 208, patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { width: 208, height: 208, fill: 'url(#gridMinor)' }, major);
    el('path', { d: 'M 208 0 L 0 0 0 208', fill: 'none', stroke: '#172D47', 'stroke-width': 1.2 }, major);

    const landGrad = el('linearGradient', { id: 'ethiopiaFill', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#12273E' }, landGrad);
    el('stop', { offset: '55%', 'stop-color': '#0C1B2D' }, landGrad);
    el('stop', { offset: '100%', 'stop-color': '#091524' }, landGrad);

    const highlandWash = el('radialGradient', { id: 'highlandWash', cx: '43%', cy: '44%', r: '38%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#334155', 'stop-opacity': 0.28 }, highlandWash);
    el('stop', { offset: '100%', 'stop-color': '#0C1B2D', 'stop-opacity': 0 }, highlandWash);

    const hubGlow = el('radialGradient', { id: 'hubGlow', cx: '50%', cy: '50%', r: '50%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#F59E0B', 'stop-opacity': 0.34 }, hubGlow);
    el('stop', { offset: '100%', 'stop-color': '#F59E0B', 'stop-opacity': 0 }, hubGlow);

    const destGlow = el('radialGradient', { id: 'destGlow', cx: '50%', cy: '50%', r: '50%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#EF4444', 'stop-opacity': 0.36 }, destGlow);
    el('stop', { offset: '100%', 'stop-color': '#EF4444', 'stop-opacity': 0 }, destGlow);

    const busHalo = el('radialGradient', { id: 'busHalo', cx: '50%', cy: '50%', r: '50%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#F59E0B', 'stop-opacity': 0.58 }, busHalo);
    el('stop', { offset: '65%', 'stop-color': '#F59E0B', 'stop-opacity': 0.18 }, busHalo);
    el('stop', { offset: '100%', 'stop-color': '#F59E0B', 'stop-opacity': 0 }, busHalo);

    const glow = el('filter', { id: 'routeGlow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    el('feGaussianBlur', { stdDeviation: 5.5, result: 'blur' }, glow);
    const merge = el('feMerge', null, glow);
    el('feMergeNode', { in: 'blur' }, merge);
    el('feMergeNode', { in: 'SourceGraphic' }, merge);

    const clip = el('clipPath', { id: 'busLogoClip' }, defs);
    el('circle', { cx: 0, cy: 0, r: 19 }, clip);

    el('rect', { width: MAP_WIDTH, height: MAP_HEIGHT, fill: 'url(#gridMajor)' }, svg);

    const ethD = buildSmoothClosedPath(DATA.landmass);
    el('path', { d: ethD, fill: 'url(#ethiopiaFill)', stroke: '#284768', 'stroke-width': 1.75, 'stroke-linejoin': 'round' }, svg);
    el('path', { d: ethD, fill: 'url(#highlandWash)' }, svg);

    if (Array.isArray(DATA.highlandContours)) {
      DATA.highlandContours.forEach((ring, idx) => {
        const attrs = {
          d: buildSmoothClosedPath(ring),
          fill: idx === 1 ? '#142B40' : 'none',
          'fill-opacity': idx === 1 ? 0.36 : 0,
          stroke: '#1D3A54',
          'stroke-width': 1,
        };
        if (idx === 0) attrs['stroke-dasharray'] = '4 6';
        el('path', attrs, svg);
      });
    }

    if (Array.isArray(DATA.riftValleyAxis)) {
      el('path', { d: buildSmoothPath(DATA.riftValleyAxis), fill: 'none', stroke: '#1E3D58', 'stroke-width': 1.2, 'stroke-dasharray': '2 7', opacity: 0.7 }, svg);
    }

    DATA.lakes.forEach((pts) => {
      el('path', { d: buildSmoothClosedPath(pts), fill: '#0D3956', stroke: '#1E6690', 'stroke-width': 1, 'stroke-linejoin': 'round' }, svg);
    });

    [14, 12, 10, 8, 6].forEach((lat) => {
      const p = project(LON_MIN, lat);
      const t = el('text', { x: 12, y: p.y + 4, fill: '#4A6582', 'font-size': 10, 'font-family': 'ui-monospace, monospace' }, svg);
      t.textContent = lat + '°N';
    });
    [36, 38, 40, 42, 44].forEach((lon) => {
      const p = project(lon, LAT_MIN);
      const t = el('text', { x: p.x, y: MAP_HEIGHT - 10, 'text-anchor': 'middle', fill: '#4A6582', 'font-size': 10, 'font-family': 'ui-monospace, monospace' }, svg);
      t.textContent = lon + '°E';
    });

    // Secondary national highways
    DATA.secondaryPaths.forEach((seg) => {
      el('path', {
        d: buildSmoothPath(seg.points),
        fill: 'none',
        stroke: '#24425E',
        'stroke-width': 2.1,
        'stroke-dasharray': '4 6',
        'stroke-linecap': 'round',
      }, svg);
    });

    // Inactive corridors
    DATA.corridors
      .filter((c) => c.id !== selectedCorridor.id)
      .forEach((c) => {
        const g = el('g', { class: 'clickable', opacity: 0.75 }, svg);
        const d = buildSmoothPath(c.pathPoints);
        el('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 18 }, g);
        el('path', { d, fill: 'none', stroke: '#1E293B', 'stroke-width': 3.6, 'stroke-linecap': 'round' }, g);
        el('path', { d, fill: 'none', stroke: '#475569', 'stroke-width': 1.35, 'stroke-dasharray': '6 6', 'stroke-linecap': 'round' }, g);
        g.addEventListener('click', () => selectCorridor(c.id));
      });

    // Active highway highlighted in Signal Amber
    const activeD = buildSmoothPath(selectedCorridor.pathPoints);
    el('path', { d: activeD, fill: 'none', stroke: '#F59E0B', 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0.22, filter: 'url(#routeGlow)' }, svg);
    el('path', { d: activeD, fill: 'none', stroke: '#11161D', 'stroke-width': 10.5, 'stroke-linecap': 'round' }, svg);
    activePathEl = el('path', { d: activeD, fill: 'none', stroke: '#B45309', 'stroke-width': 5.2, 'stroke-linecap': 'round' }, svg);
    flowPathEl = el('path', { d: activeD, fill: 'none', stroke: '#FDE68A', 'stroke-width': 1.5, 'stroke-dasharray': '6 8', 'stroke-linecap': 'round', opacity: isPlaying ? 0.92 : 0.5 }, svg);
    el('path', { id: 'completedTrail', d: activeD, fill: 'none', stroke: '#F59E0B', 'stroke-width': 6.2, 'stroke-linecap': 'round' }, svg);

    // Highway shield
    const shieldIdx = Math.max(1, Math.floor((selectedCorridor.pathPoints.length - 1) * 0.56));
    const sp = project(selectedCorridor.pathPoints[shieldIdx].lon, selectedCorridor.pathPoints[shieldIdx].lat);
    const sg = el('g', { transform: 'translate(' + (sp.x - 28) + ',' + (sp.y - 16) + ')' }, svg);
    el('rect', { x: -16, y: -11, width: 32, height: 22, rx: 6, fill: '#151B23', stroke: '#F59E0B', 'stroke-width': 1.4 }, sg);
    const st = el('text', { x: 0, y: 3.8, 'text-anchor': 'middle', fill: '#FEF3C7', 'font-size': 10.5, 'font-weight': 700 }, sg);
    st.textContent = selectedCorridor.highwayShield;

    // Secondary fleet coach markers
    DATA.corridors
      .filter((c) => c.id !== selectedCorridor.id)
      .forEach((c) => {
        const g = el('g', { class: 'clickable', 'data-sec-bus': c.id, opacity: 0.85 }, svg);
        el('circle', { r: 11, fill: '#11161D', stroke: '#F59E0B', 'stroke-width': 1.6, 'stroke-opacity': 0.7 }, g);
        el('circle', { r: 3.6, fill: '#FBBF24' }, g);
        g.addEventListener('click', () => selectCorridor(c.id));
        g.addEventListener('mouseenter', () => {
          const geo = interpolateGeo(c.pathPoints, fleetProgress[c.id]);
          const pt = project(geo.lon, geo.lat);
          showTooltip(c.busCode + ' (' + c.origin + ' → ' + c.destination + ')', c.elevationBaseM, pt.x, pt.y, 'Click to track');
        });
        g.addEventListener('mouseleave', hideTooltip);
      });

    // Resolve collision-free positions for all 14 cities
    const activeNames = new Set(selectedCorridor.stops.map((s) => s.name));
    const origin = selectedCorridor.stops[0];
    const dest = selectedCorridor.stops[selectedCorridor.stops.length - 1];
    const labels = resolveCityLabels(DATA.cities, activeNames, origin.name, dest.name);

    // Background cities
    DATA.cities
      .filter((c) => !activeNames.has(c.name))
      .forEach((city) => {
        const pos = labels[city.name];
        const linked = DATA.corridors.find((cor) => cor.destination === city.name || cor.origin === city.name);
        const g = el('g', linked ? { class: 'clickable' } : null, svg);
        if (pos.leader) {
          el('line', { x1: pos.px, y1: pos.py, x2: pos.lx + (pos.anchor === 'end' ? 4 : pos.anchor === 'start' ? -4 : 0), y2: pos.ly - 4, stroke: '#3A5873', 'stroke-width': 1, opacity: 0.7 }, g);
        }
        el('circle', { cx: pos.px, cy: pos.py, r: 13, fill: 'transparent' }, g);
        el('circle', {
          cx: pos.px,
          cy: pos.py,
          r: city.primary ? 5.6 : 4.2,
          fill: '#0A1728',
          stroke: city.primary ? '#FBBF24' : '#4B6580',
          'stroke-width': city.primary ? 2 : 1.6,
        }, g);
        const label = el('text', {
          x: pos.lx,
          y: pos.ly,
          'text-anchor': pos.anchor,
          fill: city.primary ? '#D6E4EF' : '#9EB4C8',
          'font-size': city.primary ? 12.5 : 11.5,
          'font-weight': city.primary ? 600 : 500,
          stroke: '#06101C',
          'stroke-width': 4.8,
          'paint-order': 'stroke',
        }, g);
        label.textContent = city.name;
        g.addEventListener('mouseenter', () => showTooltip(city.name, city.elevationM, pos.px, pos.py, linked ? 'Track ' + linked.busCode : ''));
        g.addEventListener('mouseleave', hideTooltip);
        if (linked) g.addEventListener('click', () => selectCorridor(linked.id));
      });

    // Active intermediate stops
    selectedCorridor.stops
      .filter((s) => !s.isHub)
      .forEach((stop) => {
        const pos = labels[stop.name] || { px: project(stop.lon, stop.lat).x, py: project(stop.lon, stop.lat).y, lx: project(stop.lon, stop.lat).x + 14, ly: project(stop.lon, stop.lat).y + 4, anchor: 'start', leader: false };
        const g = el('g', { class: 'clickable' }, svg);
        if (pos.leader) {
          el('line', { x1: pos.px, y1: pos.py, x2: pos.lx + (pos.anchor === 'end' ? 4 : pos.anchor === 'start' ? -4 : 0), y2: pos.ly - 4, stroke: '#F59E0B', 'stroke-width': 1, opacity: 0.55 }, g);
        }
        el('circle', { cx: pos.px, cy: pos.py, r: 13, fill: 'transparent' }, g);
        el('circle', { cx: pos.px, cy: pos.py, r: 6, fill: '#0D1117', stroke: '#FBBF24', 'stroke-width': 2.2, 'data-stop-km': stop.kmFromOrigin }, g);
        const label = el('text', {
          x: pos.lx,
          y: pos.ly,
          'text-anchor': pos.anchor,
          fill: '#E2E8F0',
          'font-size': 12.5,
          'font-weight': 600,
          stroke: '#06101C',
          'stroke-width': 5,
          'paint-order': 'stroke',
        }, g);
        label.textContent = stop.name;
        g.addEventListener('mouseenter', () => showTooltip(stop.name, stop.elevationM, pos.px, pos.py, stop.kmFromOrigin + ' km · ' + stop.etaLabel));
        g.addEventListener('mouseleave', hideTooltip);
        g.addEventListener('click', () => {
          fleetProgress[selectedCorridor.id] = Math.max(0, Math.min(1, stop.kmFromOrigin / selectedCorridor.totalDistanceKm));
          touchPing();
          updateLiveUI();
        });
      });

    // Origin Hub (Signal Amber)
    const oPos = labels[origin.name];
    const og = el('g', { class: 'clickable' }, svg);
    if (oPos.leader) {
      el('line', { x1: oPos.px, y1: oPos.py, x2: oPos.lx + (oPos.anchor === 'end' ? 4 : -4), y2: oPos.ly - 4, stroke: '#F59E0B', 'stroke-width': 1.2, opacity: 0.7 }, og);
    }
    el('circle', { cx: oPos.px, cy: oPos.py, r: 32, fill: 'url(#hubGlow)' }, og);
    el('circle', { cx: oPos.px, cy: oPos.py, r: 9.5, fill: '#F59E0B', stroke: '#FFFFFF', 'stroke-width': 3 }, og);
    const ot = el('text', { x: oPos.lx, y: oPos.ly, 'text-anchor': oPos.anchor, fill: '#FFFFFF', 'font-size': 14.5, 'font-weight': 700, stroke: '#06101C', 'stroke-width': 5.4, 'paint-order': 'stroke' }, og);
    ot.textContent = origin.name;
    og.addEventListener('mouseenter', () => showTooltip(origin.name, origin.elevationM, oPos.px, oPos.py, 'Departure · ' + selectedCorridor.departureTime));
    og.addEventListener('mouseleave', hideTooltip);
    og.addEventListener('click', () => {
      fleetProgress[selectedCorridor.id] = 0;
      touchPing();
      updateLiveUI();
    });

    // Destination Hub (Vivid Red)
    const dPos = labels[dest.name];
    const dg = el('g', { class: 'clickable' }, svg);
    if (dPos.leader) {
      el('line', { x1: dPos.px, y1: dPos.py, x2: dPos.lx + (dPos.anchor === 'end' ? 4 : dPos.anchor === 'start' ? -4 : 0), y2: dPos.ly - 4, stroke: '#EF4444', 'stroke-width': 1.2, opacity: 0.75 }, dg);
    }
    el('circle', { cx: dPos.px, cy: dPos.py, r: 30, fill: 'url(#destGlow)' }, dg);
    el('circle', { cx: dPos.px, cy: dPos.py, r: 10, fill: '#EF4444', stroke: '#FFFFFF', 'stroke-width': 3 }, dg);
    const dt = el('text', { x: dPos.lx, y: dPos.ly, 'text-anchor': dPos.anchor, fill: '#FEE2E2', 'font-size': 14.5, 'font-weight': 700, stroke: '#06101C', 'stroke-width': 5.4, 'paint-order': 'stroke' }, dg);
    dt.textContent = dest.name;
    dg.addEventListener('mouseenter', () => showTooltip(dest.name, dest.elevationM, dPos.px, dPos.py, 'Destination · ETA ' + selectedCorridor.etaTime));
    dg.addEventListener('mouseleave', hideTooltip);
    dg.addEventListener('click', () => {
      fleetProgress[selectedCorridor.id] = 1;
      touchPing();
      updateLiveUI();
    });

    // Active Moving Bus Coach Marker
    const busGroup = el('g', { id: 'busBeacon' }, svg);
    el('circle', { cx: 0, cy: 0, r: 46, fill: 'url(#busHalo)' }, busGroup);
    const pulseRing = el('circle', { id: 'busPulseRing', cx: 0, cy: 0, r: 27, fill: 'none', stroke: '#F59E0B', 'stroke-width': 1.6, opacity: 0.5 }, busGroup);
    if (isPlaying) {
      el('animate', { attributeName: 'r', from: 22, to: 48, dur: '2.1s', repeatCount: 'indefinite' }, pulseRing);
      el('animate', { attributeName: 'opacity', from: 0.7, to: 0, dur: '2.1s', repeatCount: 'indefinite' }, pulseRing);
    }
    const pointer = el('g', { id: 'busPointer' }, busGroup);
    el('path', { d: 'M 29 0 L 18.5 -7 L 20.5 0 L 18.5 7 Z', fill: '#FBBF24' }, pointer);
    el('circle', { cx: 0, cy: 0, r: 21.5, fill: '#0D1117', stroke: '#F59E0B', 'stroke-width': 2.8 }, busGroup);
    const img = el('image', { x: -19, y: -19, width: 38, height: 38, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#busLogoClip)' }, busGroup);
    img.setAttribute('href', LOGO_SRC);
    const tag = el('g', { id: 'busTag', transform: 'translate(28,-4)' }, busGroup);
    el('rect', { x: 0, y: -12, width: 76, height: 22, rx: 6, fill: '#11161D', stroke: '#F59E0B', 'stroke-width': 1.3 }, tag);
    const tagText = el('text', { x: 38, y: 3, 'text-anchor': 'middle', fill: '#FEF3C7', 'font-size': 11, 'font-weight': 700, 'font-family': 'ui-monospace, monospace' }, tag);
    tagText.textContent = selectedCorridor.busCode;

    // Scale Bar (bottom-left)
    const sb = el('g', { transform: 'translate(28,' + (MAP_HEIGHT - 36) + ')' }, svg);
    el('line', { x1: 0, y1: 0, x2: 104, y2: 0, stroke: '#64748B', 'stroke-width': 1.8 }, sb);
    el('line', { x1: 0, y1: -4, x2: 0, y2: 4, stroke: '#94A3B8', 'stroke-width': 1.5 }, sb);
    el('line', { x1: 52, y1: -3, x2: 52, y2: 3, stroke: '#64748B', 'stroke-width': 1.2 }, sb);
    el('line', { x1: 104, y1: -4, x2: 104, y2: 4, stroke: '#94A3B8', 'stroke-width': 1.5 }, sb);
    const t0 = el('text', { x: 0, y: -8, fill: '#64748B', 'font-size': 9.5, 'font-family': 'ui-monospace, monospace' }, sb);
    t0.textContent = '0';
    const t1 = el('text', { x: 52, y: -8, 'text-anchor': 'middle', fill: '#64748B', 'font-size': 9.5, 'font-family': 'ui-monospace, monospace' }, sb);
    t1.textContent = '150';
    const t2 = el('text', { x: 104, y: -8, 'text-anchor': 'middle', fill: '#94A3B8', 'font-size': 9.5, 'font-family': 'ui-monospace, monospace' }, sb);
    t2.textContent = '300 km';

    // Compass Rose (top-right)
    const cg = el('g', { transform: 'translate(' + (MAP_WIDTH - 44) + ',44)' }, svg);
    el('circle', { r: 19, fill: '#11161D', stroke: '#2B3544', 'stroke-width': 1.1 }, cg);
    el('path', { d: 'M 0 -12 L 4 0 L 0 -2 L -4 0 Z', fill: '#FBBF24' }, cg);
    el('path', { d: 'M 0 12 L 3.5 0 L 0 2 L -3.5 0 Z', fill: '#475D73' }, cg);
    const nt = el('text', { y: -15, 'text-anchor': 'middle', fill: '#94A3B8', 'font-size': 8.5, 'font-weight': 700 }, cg);
    nt.textContent = 'N';

    updateLiveUI();
  }

  function renderElevationProfile(currentElevM, progress) {
    if (!elevSvg) return;
    while (elevSvg.firstChild) elevSvg.removeChild(elevSvg.firstChild);

    const w = 640;
    const h = 76;
    const padX = 10;
    const padTop = 10;
    const padBot = 14;
    const stops = selectedCorridor.stops;
    const elevs = stops.map((s) => s.elevationM);
    const rawMin = Math.min.apply(null, elevs);
    const rawMax = Math.max.apply(null, elevs);
    const minE = rawMin - 180;
    const maxE = rawMax + 160;
    const range = Math.max(100, maxE - minE);

    const pts = stops.map((s) => ({
      x: padX + (s.kmFromOrigin / Math.max(1, selectedCorridor.totalDistanceKm)) * (w - padX * 2),
      y: padTop + ((maxE - s.elevationM) / range) * (h - padTop - padBot),
    }));

    const lineD = pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
    const areaD = lineD + ' L ' + pts[pts.length - 1].x.toFixed(1) + ' ' + (h - padBot) + ' L ' + pts[0].x.toFixed(1) + ' ' + (h - padBot) + ' Z';
    const currX = padX + progress * (w - padX * 2);
    const currY = padTop + ((maxE - currentElevM) / range) * (h - padTop - padBot);

    const defs = el('defs', null, elevSvg);
    const grad = el('linearGradient', { id: 'elevGrad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#7C3AED', 'stop-opacity': 0.22 }, grad);
    el('stop', { offset: '100%', 'stop-color': '#7C3AED', 'stop-opacity': 0.02 }, grad);

    el('path', { d: areaD, fill: 'url(#elevGrad)' }, elevSvg);
    el('path', { d: lineD, fill: 'none', stroke: '#7C3AED', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, elevSvg);
    pts.forEach((p) => {
      el('circle', { cx: p.x, cy: p.y, r: 3.2, fill: '#FFFFFF', stroke: '#7C3AED', 'stroke-width': 1.8 }, elevSvg);
    });
    el('line', { x1: currX, y1: 4, x2: currX, y2: h - padBot, stroke: '#D97706', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }, elevSvg);
    el('circle', { cx: currX, cy: currY, r: 4.5, fill: '#F59E0B', stroke: '#FFFFFF', 'stroke-width': 2 }, elevSvg);

    const elevMeta = document.getElementById('elevationMeta');
    if (elevMeta) {
      elevMeta.textContent =
        'Range ' + rawMin.toLocaleString('en-US') + ' m – ' + rawMax.toLocaleString('en-US') + ' m · Current ' + currentElevM.toLocaleString('en-US') + ' m';
    }
  }

  function updateLiveUI() {
    const progress = fleetProgress[selectedCorridor.id];
    const pct = Math.round(progress * 100);
    const completedKm = Math.round(selectedCorridor.totalDistanceKm * progress);
    const remainingKm = Math.max(0, selectedCorridor.totalDistanceKm - completedKm);
    const speed = isPlaying
      ? Math.max(52, Math.round(selectedCorridor.cruisingSpeedKmh + Math.sin(progress * Math.PI * 10) * 3))
      : selectedCorridor.cruisingSpeedKmh;
    const elev = interpolateElevation(selectedCorridor.stops, completedKm);
    const temp = isPlaying
      ? (selectedCorridor.cabinTempC + Math.sin(progress * Math.PI * 4) * 0.2).toFixed(1)
      : selectedCorridor.cabinTempC.toFixed(1);

    const loadPct = Math.round((selectedCorridor.seatsOccupied / selectedCorridor.capacity) * 100);
    const openSeats = Math.max(0, selectedCorridor.capacity - selectedCorridor.seatsOccupied);

    const etaMin = Math.max(1, Math.round((remainingKm / Math.max(40, speed)) * 60));
    const etaStr =
      Math.floor(etaMin / 60) > 0
        ? Math.floor(etaMin / 60) + 'h ' + String(etaMin % 60).padStart(2, '0') + 'm'
        : etaMin + ' min';

    const nextStop =
      selectedCorridor.stops.find((s) => s.kmFromOrigin > completedKm) ||
      selectedCorridor.stops[selectedCorridor.stops.length - 1];
    const distNext = Math.max(0, nextStop.kmFromOrigin - completedKm);

    let angle = 110;
    if (activePathEl) {
      const len = activePathEl.getTotalLength();
      const d = Math.max(0, Math.min(len, len * progress));
      const pt = activePathEl.getPointAtLength(d);
      const ahead = activePathEl.getPointAtLength(Math.min(len, d + 2.5));
      const behind = activePathEl.getPointAtLength(Math.max(0, d - 2.5));
      angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
      lastBusPoint = { x: pt.x, y: pt.y };

      const trail = document.getElementById('completedTrail');
      if (trail) trail.setAttribute('stroke-dasharray', Math.max(0, len * progress) + ' ' + len);
      const beacon = document.getElementById('busBeacon');
      if (beacon) beacon.setAttribute('transform', 'translate(' + pt.x + ',' + pt.y + ')');
      const pointer = document.getElementById('busPointer');
      if (pointer) pointer.setAttribute('transform', 'rotate(' + angle + ')');
      const busTag = document.getElementById('busTag');
      if (busTag) busTag.setAttribute('transform', 'translate(' + (pt.x > MAP_WIDTH - 140 ? -104 : 28) + ',-4)');
    }

    // Update positions of secondary moving fleet coaches
    svg.querySelectorAll('g[data-sec-bus]').forEach((node) => {
      const cid = node.getAttribute('data-sec-bus');
      const cor = DATA.corridors.find((c) => c.id === cid);
      if (!cor) return;
      const geo = interpolateGeo(cor.pathPoints, fleetProgress[cid]);
      const pt = project(geo.lon, geo.lat);
      node.setAttribute('transform', 'translate(' + pt.x + ',' + pt.y + ')');
    });

    if (flowPathEl) {
      flowPathEl.setAttribute('opacity', isPlaying ? 0.92 : 0.5);
      flowPathEl.classList.toggle('animate-route-flow', isPlaying);
    }

    applyViewBox();

    svg.querySelectorAll('circle[data-stop-km]').forEach((node) => {
      const km = Number(node.getAttribute('data-stop-km'));
      const passed = completedKm >= km;
      node.setAttribute('fill', passed ? '#F59E0B' : '#0D1117');
      node.setAttribute('stroke', passed ? '#FEF3C7' : '#FBBF24');
    });

    const deg = (angle + 90 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const heading = dirs[Math.round(deg / 45) % 8] + ' · ' + Math.round(deg) + '°';
    const geo = interpolateGeo(selectedCorridor.pathPoints, progress);

    document.getElementById('metricSpeed').textContent = String(speed);
    document.getElementById('metricProgress').textContent = pct + '%';
    document.getElementById('metricProgressBar').style.width = pct + '%';
    document.getElementById('metricProgressSub').textContent = completedKm + ' / ' + selectedCorridor.totalDistanceKm + ' km';
    document.getElementById('metricRemaining').textContent = String(remainingKm);
    document.getElementById('metricRemainingSub').textContent = 'km · ETA ' + etaStr;
    document.getElementById('metricTemp').textContent = temp + '°C';
    document.getElementById('metricAltitude').textContent = elev.toLocaleString('en-US') + ' m';
    document.getElementById('metricWifi').textContent = selectedCorridor.wifiMbps + ' Mbps';

    document.getElementById('mapBusCode').textContent = selectedCorridor.busCode + ' (' + selectedCorridor.highwayShield + ')';
    document.getElementById('mapSubtitle').textContent = selectedCorridor.origin + ' → ' + selectedCorridor.destination + ' · ' + selectedCorridor.highwayLabel;
    document.getElementById('liveSpeedBadge').textContent = (isPlaying ? 'LIVE' : 'PAUSED') + ' · ' + speed + ' KM/H';
    document.getElementById('telemetryStatus').textContent = isPlaying ? 'Telemetry active · Live tracking' : 'Telemetry paused';
    document.getElementById('liveDot').classList.toggle('is-pulsing', isPlaying);

    if (busSelector && busSelector.value !== selectedCorridor.id) {
      busSelector.value = selectedCorridor.id;
    }

    scrubber.value = String(pct);
    scrubber.style.background = 'linear-gradient(to right, #f59e0b ' + pct + '%, #1e2736 ' + pct + '%)';
    document.getElementById('scrubKm').textContent = completedKm + ' km';
    document.getElementById('scrubPct').textContent = pct + '% of ' + selectedCorridor.totalDistanceKm + ' km';
    document.getElementById('legendCoach').textContent = 'Coach ' + selectedCorridor.busCode;
    document.getElementById('liveSatellites').textContent = selectedCorridor.satellites + ' sats';
    document.getElementById('liveCoords').textContent = geo.lat.toFixed(4) + '°N, ' + geo.lon.toFixed(4) + '°E';

    document.getElementById('coachTitle').textContent = 'Coach ' + selectedCorridor.busCode;
    document.getElementById('coachModel').textContent = selectedCorridor.model;
    document.getElementById('coachPlate').textContent = selectedCorridor.plate + ' · ' + selectedCorridor.busClass;
    document.getElementById('coachPassengers').textContent = selectedCorridor.seatsOccupied + ' / ' + selectedCorridor.capacity + ' (' + loadPct + '%)';
    document.getElementById('coachOccupancyBar').style.width = loadPct + '%';
    document.getElementById('coachOpenSeats').textContent = openSeats + (openSeats === 1 ? ' seat' : ' seats') + ' available for roadside pickup';
    document.getElementById('coachDriver').textContent = selectedCorridor.driver;
    document.getElementById('coachDriverExp').textContent = selectedCorridor.driverExperience;
    document.getElementById('coachGate').textContent = selectedCorridor.gate;
    document.getElementById('coachHeading').textContent = heading;
    document.getElementById('coachNextStop').textContent = nextStop.name + ' · ' + distNext + ' km';
    document.getElementById('coachEtaLeft').textContent = etaStr;
    document.getElementById('healthFuel').textContent = selectedCorridor.fuelPercent + '%';
    document.getElementById('healthEngine').textContent = selectedCorridor.engineTempC + '°C';
    document.getElementById('healthTire').textContent = selectedCorridor.tirePressurePsi + ' psi';
    document.getElementById('healthGps').textContent = selectedCorridor.satellites + ' sats';
    document.getElementById('coachDeparted').textContent = selectedCorridor.departureTime;
    document.getElementById('coachArrival').textContent = selectedCorridor.etaTime;

    document.getElementById('waypointsSubtitle').textContent =
      selectedCorridor.busCode + ' · ' + selectedCorridor.origin + ' → ' + selectedCorridor.destination + ' · Click any waypoint to jump the radar';
    document.getElementById('waypointsCount').textContent =
      selectedCorridor.stops.length + ' waypoints · ' + selectedCorridor.totalDistanceKm + ' km total';

    renderElevationProfile(elev, progress);
    renderWaypointsTable(completedKm, nextStop);
    updateClockLabels();
  }

  function renderWaypointsTable(completedKm, nextStop) {
    while (waypointsBody.firstChild) waypointsBody.removeChild(waypointsBody.firstChild);
    selectedCorridor.stops.forEach((stop, idx) => {
      const isOrigin = idx === 0;
      const isDest = idx === selectedCorridor.stops.length - 1;
      const passed = completedKm >= stop.kmFromOrigin;
      const isNext = stop.id === nextStop.id && !passed;
      const status = isOrigin ? 'Departed' : passed ? (isDest ? 'Arrived' : 'Passed') : isNext ? 'Next stop' : isDest ? 'Destination' : 'En route';
      const statusClass = isDest ? 'text-danger' : passed || isOrigin ? 'text-emerald' : isNext ? 'text-amber' : '';

      const tr = document.createElement('tr');
      if (isNext) tr.className = 'is-next';

      const tdStop = document.createElement('td');
      tdStop.className = 'mono';
      tdStop.textContent = '0' + (idx + 1);
      tr.appendChild(tdStop);

      const tdCity = document.createElement('td');
      tdCity.style.fontWeight = '600';
      const cityWrap = document.createElement('span');
      cityWrap.className = 'city-cell';
      const dot = document.createElement('span');
      dot.className = 'wp-dot ' + (isDest ? (passed ? 'wp-dot-dest-passed' : 'wp-dot-dest') : passed || isOrigin ? 'wp-dot-passed' : isNext ? 'wp-dot-next' : '');
      dot.setAttribute('aria-hidden', 'true');
      const cityText = document.createElement('span');
      cityText.textContent = stop.name;
      cityWrap.appendChild(dot);
      cityWrap.appendChild(cityText);
      tdCity.appendChild(cityWrap);
      tr.appendChild(tdCity);

      const tdDist = document.createElement('td');
      tdDist.className = 'align-right tabular-nums';
      tdDist.textContent = stop.kmFromOrigin + ' km';
      tr.appendChild(tdDist);

      const tdElev = document.createElement('td');
      tdElev.className = 'align-right tabular-nums';
      tdElev.textContent = stop.elevationM.toLocaleString('en-US') + ' m';
      tr.appendChild(tdElev);

      const tdTime = document.createElement('td');
      tdTime.className = 'align-right tabular-nums';
      tdTime.style.fontWeight = '600';
      tdTime.textContent = stop.etaLabel;
      tr.appendChild(tdTime);

      const tdStatus = document.createElement('td');
      tdStatus.className = 'align-right ' + statusClass;
      tdStatus.style.fontWeight = '600';
      tdStatus.textContent = status;
      tr.appendChild(tdStatus);

      tr.addEventListener('click', () => {
        fleetProgress[selectedCorridor.id] = Math.max(0, Math.min(1, stop.kmFromOrigin / selectedCorridor.totalDistanceKm));
        touchPing();
        updateLiveUI();
      });
      waypointsBody.appendChild(tr);
    });
  }

  function updatePlayButtonIcon() {
    while (playToggleIcon.firstChild) playToggleIcon.removeChild(playToggleIcon.firstChild);
    if (isPlaying) {
      el('rect', { x: 6, y: 4, width: 4, height: 16, rx: 1 }, playToggleIcon);
      el('rect', { x: 14, y: 4, width: 4, height: 16, rx: 1 }, playToggleIcon);
    } else {
      el('polygon', { points: '6 3 20 12 6 21 6 3' }, playToggleIcon);
    }
    playToggleBtn.classList.toggle('is-playing', isPlaying);
    playToggleLabel.textContent = isPlaying ? 'Pause' : 'Simulate';
  }

  function selectCorridor(id) {
    const next = DATA.corridors.find((c) => c.id === id);
    if (!next) return;
    selectedCorridor = next;
    corridorButtonsWrap.querySelectorAll('.corridor-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-corridor-id') === id);
    });
    if (busSelector) busSelector.value = id;
    touchPing();
    renderMap();
  }

  function tick(now) {
    if (!isPlaying) return;
    const dt = Math.min(0.1, (now - lastTs) / 1000);
    lastTs = now;
    pingAccumulator += dt;

    DATA.corridors.forEach((c) => {
      const baseDurationSec = Math.max(48, c.totalDistanceKm * 0.24);
      const delta = (dt / baseDurationSec) * simSpeed;
      fleetProgress[c.id] = fleetProgress[c.id] + delta >= 1 ? 0.03 : fleetProgress[c.id] + delta;
    });

    if (pingAccumulator >= 1.5) {
      pingAccumulator = 0;
      lastUpdatedAt = new Date();
    }

    updateLiveUI();
    rafId = requestAnimationFrame(tick);
  }

  // Bind UI events
  corridorButtonsWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('.corridor-btn');
    if (!btn) return;
    selectCorridor(btn.getAttribute('data-corridor-id'));
  });

  if (busSelector) {
    busSelector.addEventListener('change', (e) => {
      selectCorridor(e.target.value);
    });
  }

  scrubber.addEventListener('input', (e) => {
    fleetProgress[selectedCorridor.id] = Number(e.target.value) / 100;
    touchPing();
    updateLiveUI();
  });

  playToggleBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    updatePlayButtonIcon();
    if (isPlaying) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(rafId);
    }
    renderMap();
  });

  speedBtn.addEventListener('click', () => {
    simSpeed = simSpeed === 1 ? 2 : 1;
    speedBtn.textContent = simSpeed + '×';
  });

  resetBtn.addEventListener('click', () => {
    fleetProgress[selectedCorridor.id] = selectedCorridor.defaultProgress;
    touchPing();
    updateLiveUI();
  });

  fullscreenBtn.addEventListener('click', () => {
    isFullscreen = !isFullscreen;
    updateFullscreenIcon();
    if (isFullscreen) {
      if (mapSection.requestFullscreen) {
        mapSection.requestFullscreen().catch(() => {});
      }
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isFullscreen) {
      isFullscreen = false;
      updateFullscreenIcon();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isFullscreen) {
      isFullscreen = false;
      updateFullscreenIcon();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  });

  zoomInBtn.addEventListener('click', () => {
    zoomLevel = Math.min(2.6, Number((zoomLevel + 0.35).toFixed(2)));
    applyViewBox();
  });

  zoomOutBtn.addEventListener('click', () => {
    zoomLevel = Math.max(1, Number((zoomLevel - 0.35).toFixed(2)));
    applyViewBox();
  });

  zoomResetBtn.addEventListener('click', () => {
    zoomLevel = 1;
    applyViewBox();
  });

  let paCallPlaying = false;
  paCallBtn.setAttribute('aria-pressed', 'false');
  paCallBtn.addEventListener('click', () => {
    if (paCallPlaying || (window.speechSynthesis && window.speechSynthesis.speaking)) {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      paCallPlaying = false;
      paCallBtn.classList.remove('is-active');
      paCallBtn.setAttribute('aria-pressed', 'false');
      paCallLabel.textContent = 'PA Terminal Gate Call';
      return;
    }
    paCallPlaying = true;
    paCallBtn.classList.add('is-active');
    paCallBtn.setAttribute('aria-pressed', 'true');
    paCallLabel.textContent = 'Stop Gate Announcement';
    playPaCall(selectedCorridor, () => {
      paCallPlaying = false;
      paCallBtn.classList.remove('is-active');
      paCallBtn.setAttribute('aria-pressed', 'false');
      paCallLabel.textContent = 'PA Terminal Gate Call';
    });
  });

  hornBtn.addEventListener('click', () => {
    hornBtn.classList.add('is-active');
    hornLabel.textContent = 'Horn sounded';
    playHorn();
    window.setTimeout(() => {
      hornBtn.classList.remove('is-active');
      hornLabel.textContent = 'Bus Horn';
    }, 680);
  });

  window.setInterval(updateClockLabels, 1000);

  // Initial render + automatic live bus motion
  renderMap();
  lastTs = performance.now();
  rafId = requestAnimationFrame(tick);
})();
