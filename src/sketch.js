/**
 * Hand-drawn graphite & colored-pencil drawing primitives for warm drawing paper.
 * Deterministic per (seed, boilFrame) so 60fps camera/ship motion pairs cleanly
 * with an ~8fps 3-frame animation line boil.
 */

export const INK = Object.freeze({
  paper: '#f8f6ef',
  paperWarm: '#f3efe4',
  paperEdge: '#ebe5d6',
  graphite: '#242629',
  graphiteSoft: '#4a4e55',
  guide: '#8c9097',
  faint: '#c8c5bc',
  red: '#cf4a3a',
  blue: '#2d689e',
  green: '#357a55',
  ochre: '#d49b35',
  violet: '#7a5a9e',
});

/** Fast deterministic hash returning [0, 1). */
export function hash(n) {
  let x = (Math.imul(n | 0, 1597334677) ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 3266489917) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function boilSeed(seed, boil = 0) {
  return ((seed | 0) * 31 + (boil | 0) * 997) | 0;
}

const jitter = (seed, boil, amp) => (hash(boilSeed(seed, boil)) - 0.5) * 2 * amp;

/** Creates a subtle 256x256 tileable drawing-paper tooth texture. */
export function createPaperPattern(ctx) {
  const doc = ctx?.canvas?.ownerDocument || globalThis.document;
  if (!doc) return null;
  const tile = doc.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  tctx.fillStyle = INK.paper;
  tctx.fillRect(0, 0, 256, 256);

  // Subtle organic paper fibers and tooth grain (never loud or noisy).
  for (let i = 0; i < 650; i++) {
    const x = hash(i * 7 + 1) * 256;
    const y = hash(i * 13 + 3) * 256;
    const r = 0.5 + hash(i * 19 + 5) * 1.1;
    tctx.fillStyle = i % 3 === 0 ? 'rgba(90, 78, 56, 0.032)' : 'rgba(130, 120, 102, 0.022)';
    tctx.fillRect(x, y, r, r);
  }
  tctx.lineWidth = 0.6;
  for (let i = 0; i < 55; i++) {
    const x = hash(i * 29 + 11) * 256;
    const y = hash(i * 37 + 17) * 256;
    const len = 4 + hash(i * 41 + 23) * 10;
    const a = hash(i * 43 + 29) * Math.PI * 2;
    tctx.strokeStyle = i % 2 === 0 ? 'rgba(110, 98, 76, 0.035)' : 'rgba(255, 255, 255, 0.25)';
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    tctx.stroke();
  }
  return ctx.createPattern(tile, 'repeat');
}

export function sketchLine(ctx, x1, y1, x2, y2, opts = {}) {
  const {
    color = INK.graphite,
    width = 1.4,
    roughness = 0.9,
    seed = 1,
    boil = 0,
    dash = null,
    passes = 1,
    alpha = 1,
  } = opts;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.min(roughness, len * 0.08);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);

  for (let p = 0; p < passes; p++) {
    const s = seed + p * 101;
    const j1 = jitter(s + 1, boil, amp * 0.45);
    const j2 = jitter(s + 2, boil, amp * 0.45);
    const bow = jitter(s + 3, boil, amp * 1.15);
    const mx = (x1 + x2) * 0.5 + nx * bow;
    const my = (y1 + y2) * 0.5 + ny * bow;
    ctx.globalAlpha = p === 0 ? alpha : alpha * 0.42;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * j1, y1 + ny * j1);
    ctx.quadraticCurveTo(mx, my, x2 + nx * j2, y2 + ny * j2);
    ctx.stroke();
  }
  ctx.restore();
}

export function sketchPolyline(ctx, points, opts = {}) {
  if (!points || points.length < 2) return;
  const {
    color = INK.graphite,
    width = 1.3,
    roughness = 0.7,
    seed = 7,
    boil = 0,
    dash = null,
    alpha = 1,
    close = false,
  } = opts;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const jx = jitter(seed + i * 3, boil, roughness * 0.5);
    const jy = jitter(seed + i * 3 + 1, boil, roughness * 0.5);
    if (i === 0) ctx.moveTo(pt.x + jx, pt.y + jy);
    else ctx.lineTo(pt.x + jx, pt.y + jy);
  }
  if (close) ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function sketchCircle(ctx, cx, cy, r, opts = {}) {
  if (r <= 0.2) return;
  const {
    color = INK.graphite,
    fill = null,
    width = 1.4,
    roughness = 0.9,
    seed = 11,
    boil = 0,
    dash = null,
    alpha = 1,
    passes = 1,
  } = opts;
  const segs = Math.max(12, Math.min(36, Math.round(r * 0.45)));
  const amp = Math.min(roughness, r * 0.08);

  const buildPath = (s) => {
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const idx = i % segs;
      const dr = jitter(s + idx * 5, boil, amp);
      const rr = r + dr;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.save();
  if (fill) {
    buildPath(seed);
    ctx.fillStyle = fill;
    ctx.globalAlpha = alpha;
    ctx.fill();
  }
  if (color && width > 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);
    for (let p = 0; p < passes; p++) {
      buildPath(seed + p * 79);
      ctx.globalAlpha = p === 0 ? alpha : alpha * 0.38;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function sketchPolygon(ctx, points, opts = {}) {
  if (!points || points.length < 3) return;
  const {
    color = INK.graphite,
    fill = null,
    width = 1.35,
    roughness = 0.8,
    seed = 19,
    boil = 0,
    alpha = 1,
    dash = null,
  } = opts;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const jx = jitter(seed + i * 7, boil, roughness * 0.5);
    const jy = jitter(seed + i * 7 + 1, boil, roughness * 0.5);
    if (i === 0) ctx.moveTo(pt.x + jx, pt.y + jy);
    else ctx.lineTo(pt.x + jx, pt.y + jy);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.globalAlpha = alpha;
    ctx.fill();
  }
  if (color && width > 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = alpha;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
  }
  ctx.restore();
}

/** Parallel diagonal pencil hatching inside a full circle or crescent shadow. */
export function sketchHatchCircle(ctx, cx, cy, r, opts = {}) {
  if (r <= 2) return;
  const {
    spacing = 6,
    angle = -Math.PI / 5,
    color = INK.graphiteSoft,
    width = 0.85,
    alpha = 0.34,
    crescent = true,
    seed = 23,
    boil = 0,
  } = opts;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0.5, r - 1), 0, Math.PI * 2);
  ctx.clip();

  if (crescent) {
    // Clip to lower-left shadow crescent by subtracting an offset lit circle.
    ctx.beginPath();
    ctx.rect(cx - r - 4, cy - r - 4, r * 2 + 8, r * 2 + 8);
    ctx.arc(cx + r * 0.42, cy - r * 0.32, r * 0.94, 0, Math.PI * 2, true);
    ctx.clip();
  }

  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
  const span = r * 1.2;
  let lineIdx = 0;
  for (let y = -span; y <= span; y += spacing) {
    const off = jitter(seed + lineIdx * 3, boil, 0.65);
    ctx.beginPath();
    ctx.moveTo(-span, y + off);
    ctx.lineTo(span, y - off * 0.5);
    ctx.stroke();
    lineIdx++;
  }
  ctx.restore();
}

export function sketchCrossStar(ctx, x, y, size = 3, variant = 0, seed = 31, boil = 0) {
  const s = size + jitter(seed, boil, 0.25);
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = variant === 2 ? INK.ochre : INK.guide;
  ctx.fillStyle = INK.guide;
  ctx.lineWidth = 0.95;
  ctx.lineCap = 'round';
  ctx.globalAlpha = variant === 3 ? 0.4 : 0.58;
  if (variant === 0) {
    ctx.beginPath();
    ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.stroke();
  } else if (variant === 1) {
    const d = s * 0.75;
    ctx.beginPath();
    ctx.moveTo(-d, -d); ctx.lineTo(d, d);
    ctx.moveTo(-d, d); ctx.lineTo(d, -d);
    ctx.stroke();
  } else if (variant === 2) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.3); ctx.lineTo(0, s * 1.3);
    ctx.moveTo(-s * 1.3, 0); ctx.lineTo(s * 1.3, 0);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.7, s * 0.35), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Minimalist stick-figure crew/astronaut on paper ('wave' or 'flag'). */
export function sketchStickFigure(ctx, x, y, scale = 1, pose = 'wave', boil = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK.graphite;
  ctx.lineWidth = 1.4 / Math.max(0.6, scale * 0.65);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Head (helmet)
  sketchCircle(ctx, 0, -14, 3.6, { color: INK.graphite, fill: INK.paper, width: 1.2, roughness: 0.35, seed: 51, boil });
  // Torso & legs (feet at y = 0)
  ctx.beginPath();
  ctx.moveTo(0, -10.5);
  ctx.lineTo(0, -4.5);
  ctx.moveTo(0, -4.5);
  ctx.lineTo(-3, 0);
  ctx.moveTo(0, -4.5);
  ctx.lineTo(3, 0);
  ctx.stroke();

  if (pose === 'wave') {
    const waveY = -12 - (boil === 1 ? 2.8 : boil === 2 ? 1.2 : 0);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(-4, -5.5);
    ctx.moveTo(0, -9);
    ctx.lineTo(4.5, waveY);
    ctx.stroke();
  } else {
    // Holding a little red-pencil flag planted beside the lander
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(-3.5, -5.5);
    ctx.moveTo(0, -9);
    ctx.lineTo(4.5, -8.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(5, -18);
    ctx.stroke();
    const flutter = boil === 1 ? 1.2 : boil === 2 ? -0.9 : 0;
    ctx.fillStyle = INK.red;
    ctx.strokeStyle = INK.red;
    ctx.beginPath();
    ctx.moveTo(5, -18);
    ctx.lineTo(13, -15.5 + flutter);
    ctx.lineTo(5, -12.5);
    ctx.closePath();
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a billowing hand-sketched parachute canopy ahead of the nosecone (+x).
 */
export function drawParachuteSketch(ctx, scale = 1, openedRatio = 1, boil = 0) {
  ctx.save();
  ctx.scale(scale, scale);
  const w = 13 * openedRatio;
  const dist = 26 + 8 * openedRatio;
  const sway = (boil - 1) * 0.8;

  // Shroud cords
  sketchLine(ctx, 13, 0, dist, -w * 0.85 + sway, { color: INK.guide, width: 0.9, seed: 121, boil, roughness: 0.3 });
  sketchLine(ctx, 13, 0, dist, sway, { color: INK.guide, width: 0.9, seed: 122, boil, roughness: 0.3 });
  sketchLine(ctx, 13, 0, dist, w * 0.85 + sway, { color: INK.guide, width: 0.9, seed: 123, boil, roughness: 0.3 });

  // Canopy arc
  ctx.fillStyle = 'rgba(207, 74, 58, 0.16)';
  ctx.strokeStyle = INK.red;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(dist, -w + sway);
  ctx.quadraticCurveTo(dist + 13 * openedRatio, sway, dist, w + sway);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws hand-sketched red & ochre reentry plasma arcs around the leading face.
 */
export function drawReentryGlow(ctx, scale = 1, heatFlux = 0.5, boil = 0) {
  const intensity = Math.min(1, heatFlux);
  if (intensity <= 0.08) return;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK.red;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.35 + intensity * 0.55;
  const jitter = (boil - 1) * 1.1;
  ctx.beginPath();
  ctx.arc(6 + jitter * 0.4, 0, 15, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.stroke();
  ctx.strokeStyle = INK.ochre;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(8 - jitter * 0.4, 0, 18, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the player's spacecraft in local coordinates (+x forward, -x aft).
 * Silhouette reflects equipped loadout (engine, tank, cargo, tool, booster).
 */
export function drawShipSketch(ctx, loadout = {}, opts = {}) {
  const {
    thrusting = false,
    appliedThrottle = 0,
    status = 'flying',
    separated = false,
    hasBooster = false,
    activeStage = 'upper',
    boosterFiring = false,
    miningActive = false,
    boil = 0,
    scale = 1,
  } = opts;

  const wide = loadout.cargo === 'large';
  const long = loadout.tank === 'extended';
  const upperTanks = Math.max(1, Math.min(3, Math.round(loadout.upperTanks || 1)));
  const lowerTanks = Math.max(1, Math.min(3, Math.round(loadout.lowerTanks || 1)));
  const hasLower = activeStage === 'lower' && loadout.lowerEngine && loadout.lowerEngine !== 'none';
  const engineType = hasLower ? loadout.lowerEngine : (loadout.engine || 'sparrow');
  const toolType = loadout.tool || 'drill';
  const crashed = status === 'crashed';
  const landed = status === 'landed' || status === 'docked';

  const upperSegLen = long ? 8.5 : 6.2;
  const upperTankLen = upperTanks * upperSegLen;
  const upperEngX = -5 - upperTankLen;
  const interstageLen = hasLower ? 4.5 : 0;
  const lowerSegLen = loadout.lowerTank === 'extended' ? 8.5 : 6.2;
  const lowerTankLen = hasLower ? lowerTanks * lowerSegLen : 0;
  const engX = hasLower ? (upperEngX - interstageLen - lowerTankLen) : upperEngX;
  const cargoW = wide ? 6.5 : 4.8;
  const stroke = crashed ? INK.red : INK.graphite;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawFlame = (baseX, cy, halfW, lenScale = 1) => {
    const power = Math.max(0.3, appliedThrottle || 0.85);
    const len = ((11 + power * 14) + (boil === 1 ? 3.5 : boil === 2 ? -2 : 0)) * lenScale;
    ctx.save();
    ctx.fillStyle = 'rgba(207, 74, 58, 0.22)';
    ctx.strokeStyle = INK.red;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(baseX, cy - halfW);
    ctx.lineTo(baseX - len * 0.55, cy - halfW * 1.55 + (boil - 1) * 0.6);
    ctx.lineTo(baseX - len, cy + (boil - 1) * 1.0);
    ctx.lineTo(baseX - len * 0.55, cy + halfW * 1.55 + (boil - 1) * 0.6);
    ctx.lineTo(baseX, cy + halfW);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = INK.ochre;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(baseX, cy - halfW * 0.5);
    ctx.lineTo(baseX - len * 0.55, cy);
    ctx.lineTo(baseX, cy + halfW * 0.5);
    ctx.stroke();
    ctx.restore();
  };

  // Animated pencil exhaust flame (-x direction)
  if (thrusting && !crashed) {
    drawFlame(engX - 4, 0, 3.2, 1);
    if (hasBooster && boosterFiring) {
      drawFlame(engX - 2.5, -6.1, 1.8, 0.68);
      drawFlame(engX - 2.5, 6.1, 1.8, 0.68);
    }
  }

  // Deployed landing legs when landed/docked
  if (landed && !crashed) {
    const legRoot = engX + 3.5;
    sketchLine(ctx, legRoot, -4.5, legRoot - 6.5, -10.5, { color: INK.graphiteSoft, width: 1.25, seed: 81, boil, roughness: 0.4 });
    sketchLine(ctx, legRoot, 4.5, legRoot - 6.5, 10.5, { color: INK.graphiteSoft, width: 1.25, seed: 82, boil, roughness: 0.4 });
    sketchLine(ctx, legRoot - 6.5, -12, legRoot - 6.5, -9, { color: INK.graphiteSoft, width: 1.25, seed: 83, boil, roughness: 0.2 });
    sketchLine(ctx, legRoot - 6.5, 9, legRoot - 6.5, 12, { color: INK.graphiteSoft, width: 1.25, seed: 84, boil, roughness: 0.2 });
  }

  // Active engine section (aft of active tank)
  if (engineType === 'atlas') {
    sketchPolygon(ctx, [
      { x: engX, y: -4.2 }, { x: engX - 5.2, y: -6.5 },
      { x: engX - 5.2, y: 6.5 }, { x: engX, y: 4.2 },
    ], { color: stroke, fill: INK.paper, width: 1.35, seed: 91, boil, roughness: 0.45 });
    if (!separated && !hasBooster) {
      sketchPolygon(ctx, [
        { x: engX + 3, y: -4.5 }, { x: engX - 4, y: -8.5 },
        { x: engX - 4, y: -5.2 }, { x: engX + 3, y: -4.5 },
      ], { color: stroke, fill: INK.paperWarm, width: 1.15, seed: 92, boil, roughness: 0.4 });
      sketchPolygon(ctx, [
        { x: engX + 3, y: 4.5 }, { x: engX - 4, y: 8.5 },
        { x: engX - 4, y: 5.2 }, { x: engX + 3, y: 4.5 },
      ], { color: stroke, fill: INK.paperWarm, width: 1.15, seed: 93, boil, roughness: 0.4 });
    }
  } else if (engineType === 'ion') {
    sketchPolygon(ctx, [
      { x: engX, y: -4 }, { x: engX - 4, y: -4.6 },
      { x: engX - 4, y: 4.6 }, { x: engX, y: 4 },
    ], { color: stroke, fill: INK.paper, width: 1.35, seed: 94, boil, roughness: 0.4 });
    sketchLine(ctx, engX - 4.8, -3.8, engX - 4.8, 3.8, { color: INK.blue, width: 1.5, seed: 95, boil, roughness: 0.3 });
  } else {
    sketchPolygon(ctx, [
      { x: engX, y: -3.2 }, { x: engX - 4.8, y: -5.4 },
      { x: engX - 4.8, y: 5.4 }, { x: engX, y: 3.2 },
    ], { color: stroke, fill: INK.paper, width: 1.35, seed: 96, boil, roughness: 0.4 });
  }

  // Lower stage tanks & interstage shroud (when activeStage === 'lower')
  if (hasLower) {
    const lowerStartX = upperEngX - interstageLen;
    sketchPolygon(ctx, [
      { x: upperEngX, y: -4.4 }, { x: lowerStartX, y: -4.4 },
      { x: lowerStartX, y: 4.4 }, { x: upperEngX, y: 4.4 },
    ], { color: stroke, fill: INK.paperWarm, width: 1.2, seed: 112, boil, roughness: 0.35 });
    sketchPolygon(ctx, [
      { x: lowerStartX, y: -4.2 }, { x: engX, y: -4.2 },
      { x: engX, y: 4.2 }, { x: lowerStartX, y: 4.2 },
    ], { color: stroke, fill: INK.paper, width: 1.35, seed: 113, boil, roughness: 0.45 });
    for (let i = 1; i < lowerTanks; i++) {
      const sx = lowerStartX - i * lowerSegLen;
      sketchLine(ctx, sx, -4.1, sx, 4.1, { color: stroke, width: 1.1, seed: 120 + i, boil, roughness: 0.25 });
    }
    sketchLine(ctx, lowerStartX - lowerTankLen * 0.5, -4, lowerStartX - lowerTankLen * 0.5, 4, { color: INK.ochre, width: 1.3, seed: 114, boil, roughness: 0.3 });
  }

  // Upper fuel tank stack
  sketchPolygon(ctx, [
    { x: -5, y: -4.2 }, { x: upperEngX, y: -4.2 },
    { x: upperEngX, y: 4.2 }, { x: -5, y: 4.2 },
  ], { color: stroke, fill: INK.paper, width: 1.35, seed: 97, boil, roughness: 0.45 });
  for (let i = 1; i < upperTanks; i++) {
    const sx = -5 - i * upperSegLen;
    sketchLine(ctx, sx, -4.1, sx, 4.1, { color: stroke, width: 1.1, seed: 130 + i, boil, roughness: 0.25 });
  }
  sketchLine(ctx, -5 - upperTankLen * 0.45, -4, -5 - upperTankLen * 0.45, 4, { color: INK.ochre, width: 1.4, seed: 98, boil, roughness: 0.3 });

  // Side booster pods when attached
  if (hasBooster) {
    const bLen = loadout.booster === 'b08' ? 12 : 8.5;
    const bFront = Math.min(-5, engX + bLen);
    sketchPolygon(ctx, [
      { x: bFront, y: -4.5 }, { x: engX, y: -4.5 },
      { x: engX - 1.5, y: -7.4 }, { x: bFront - 2, y: -6.8 },
    ], { color: stroke, fill: INK.paperWarm, width: 1.15, seed: 108, boil, roughness: 0.35 });
    sketchPolygon(ctx, [
      { x: bFront, y: 4.5 }, { x: engX, y: 4.5 },
      { x: engX - 1.5, y: 7.4 }, { x: bFront - 2, y: 6.8 },
    ], { color: stroke, fill: INK.paperWarm, width: 1.15, seed: 109, boil, roughness: 0.35 });
  }

  // Cargo bay
  sketchPolygon(ctx, [
    { x: 4, y: -cargoW }, { x: -5, y: -cargoW },
    { x: -5, y: cargoW }, { x: 4, y: cargoW },
  ], { color: stroke, fill: INK.paperWarm, width: 1.35, seed: 99, boil, roughness: 0.45 });
  sketchLine(ctx, 2, -cargoW + 1.5, -3, cargoW - 1.5, { color: INK.guide, width: 0.85, seed: 100, boil, roughness: 0.3 });

  // Internal extraction bay hatch (stowed inside cargo bay; only extends during active mining)
  sketchPolygon(ctx, [
    { x: 1.8, y: -2.2 }, { x: -2.8, y: -2.2 },
    { x: -2.8, y: 2.2 }, { x: 1.8, y: 2.2 },
  ], { color: stroke, fill: INK.paper, width: 1.0, seed: 101, boil, roughness: 0.25 });
  if (toolType === 'laser') {
    sketchCircle(ctx, -0.5, 0, 1.2, { color: INK.blue, fill: 'rgba(45, 104, 158, 0.35)', width: 1, seed: 102, boil });
    if (miningActive) {
      sketchLine(ctx, -0.5, 2.2, -0.5, cargoW + 8, { color: INK.blue, width: 1.4, seed: 115, boil });
    }
  } else {
    sketchLine(ctx, -0.5, -1.3, -0.5, 1.3, { color: stroke, width: 1.1, seed: 103, boil });
    if (miningActive) {
      sketchPolygon(ctx, [
        { x: 1, y: cargoW }, { x: -2, y: cargoW }, { x: -0.5, y: cargoW + 5 },
      ], { color: stroke, fill: INK.paper, width: 1.05, seed: 116, boil });
    }
  }

  // Command capsule nosecone (+x)
  sketchPolygon(ctx, [
    { x: 14, y: 0 }, { x: 4, y: -4.8 }, { x: 4, y: 4.8 },
  ], { color: stroke, fill: INK.paper, width: 1.45, seed: 104, boil, roughness: 0.45 });
  sketchCircle(ctx, 7.2, 0, 1.8, {
    color: stroke,
    fill: crashed ? 'rgba(207, 74, 58, 0.25)' : 'rgba(45, 104, 158, 0.22)',
    width: 1,
    roughness: 0.25,
    seed: 105,
    boil,
  });

  if (crashed) {
    sketchLine(ctx, -6, -6, 6, 6, { color: INK.red, width: 1.8, seed: 106, boil });
    sketchLine(ctx, -6, 6, 6, -6, { color: INK.red, width: 1.8, seed: 107, boil });
  }
  ctx.restore();
}
