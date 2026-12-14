/**
 * Full-viewport 60fps white-paper pencil-animation stage for Paper Orbit.
 * Supports true planetary scale (60 km Home, 12 km atmosphere, 420 km Moon),
 * logarithmic multi-order-of-magnitude zoom, zero-lag focus anchoring,
 * Pe/Ap markers, reentry plasma & parachute.
 */
import {
  INK, hash, createPaperPattern, sketchLine, sketchPolyline, sketchCircle,
  sketchPolygon, sketchHatchCircle, sketchCrossStar, sketchStickFigure,
  drawShipSketch, drawParachuteSketch, drawReentryGlow,
} from './sketch.js';

const FONT_MONO = "'IBM Plex Mono', 'SFMono-Regular', ui-monospace, Consolas, monospace";
const FONT_HAND = "'LXGW WenKai', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const MIN_SCALE = 0.00018;
const MAX_SCALE = 4.0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function generateStars(count = 130) {
  return Array.from({ length: count }, (_, i) => ({
    nx: hash(i * 11 + 3),
    ny: hash(i * 17 + 7),
    size: 2.2 + hash(i * 23 + 11) * 2.5,
    variant: i % 13 === 0 ? 2 : i % 5 === 0 ? 1 : i % 3 === 0 ? 3 : 0,
    seed: i * 31 + 19,
  }));
}

function formatDist(metres) {
  const abs = Math.abs(metres);
  if (abs >= 1000) return `${(metres / 1000).toFixed(abs >= 10000 ? 0 : 1)} km`;
  return `${Math.round(metres)} m`;
}

export function createStage(canvas, { onSelectTarget, onFocusChange } = {}) {
  const ctx = canvas.getContext('2d');
  const paperPattern = createPaperPattern(ctx);
  const stars = generateStars(120);
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  let width = 1280;
  let height = 720;
  let dpr = 1;

  // Camera state
  let focus = 'ship'; // 'ship' | 'home' | 'moon' | 'system'
  let autoZoom = true;
  let targetScale = 1.85;
  let camScale = 1.85;
  let camX = 0;
  let camY = -60020;
  let panX = 0;
  let panY = 0;
  let transX = 0;
  let transY = 0;
  let initialized = false;

  const trail = [];
  let trailBodyId = null;
  const particles = [];
  const popups = [];
  let hoveredRockId = null;
  let lastWorldShip = null;
  let exhaustClock = 0;
  let lastState = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(320, rect.width || canvas.clientWidth || 1280);
    height = Math.max(240, rect.height || canvas.clientHeight || 720);
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);
  resize();

  const toScreen = (wx, wy) => ({
    x: width * 0.5 + (wx - camX) * camScale,
    y: height * 0.5 + (wy - camY) * camScale,
  });
  const toWorld = (sx, sy) => ({
    x: camX + (sx - width * 0.5) / camScale,
    y: camY + (sy - height * 0.5) / camScale,
  });

  function anchorPos(state, f = focus) {
    const bodies = state?.world?.bodies || [];
    const home = bodies.find(b => b.id === 'home') || { x: 0, y: 0, radius: 60000 };
    const moon = bodies.find(b => b.id === 'moon') || { x: 420000, y: 0, radius: 16000 };
    const ship = state?.ship;

    if (f === 'home') return { x: home.x, y: home.y };
    if (f === 'moon') return { x: moon.x, y: moon.y };
    if (f === 'system') return { x: home.x, y: home.y };
    if (ship) {
      return {
        x: ship.x,
        y: ship.y + (state.phase === 'hangar' ? -14 : 0),
      };
    }
    return { x: 0, y: -(home.radius + 20) };
  }

  function computeAutoScale(state) {
    if (state.phase === 'hangar') {
      return width < 700 ? 1.45 : 1.85;
    }
    const alt = Math.max(0, state.flight?.telemetry?.altitude ?? 0);
    const adaptive = clamp(190 / (alt + 125), 0.0009, 1.75);
    return clamp(adaptive * (width < 700 ? 0.78 : 1), MIN_SCALE, MAX_SCALE);
  }

  function computePresetScale(state, f) {
    const bodies = state?.world?.bodies || [];
    const moon = bodies.find(b => b.id === 'moon');
    const asteroids = state?.asteroids || [];

    if (f === 'system') {
      const maxOrbit = Math.max(
        580000,
        (moon?.orbitRadius || 420000) + (moon?.radius || 16000),
        ...asteroids.map(r => (r.orbitRadius || 0) + (r.radius || 0))
      );
      const availW = Math.max(240, width - (width < 700 ? 40 : 240));
      const availH = Math.max(220, height - (width < 700 ? 290 : 170));
      return clamp(Math.min(availW / (maxOrbit * 2.15), availH / (maxOrbit * 2.15)), MIN_SCALE, MAX_SCALE);
    }
    if (f === 'home') {
      return clamp(Math.min(width, height) / 230000, MIN_SCALE, MAX_SCALE);
    }
    if (f === 'moon') {
      return clamp(Math.min(width, height) / 180000, MIN_SCALE, MAX_SCALE);
    }
    return computeAutoScale(state);
  }

  function setFocus(nextFocus, { fit = true } = {}) {
    const valid = ['ship', 'home', 'moon', 'system'].includes(nextFocus) ? nextFocus : 'ship';
    const prevX = camX;
    const prevY = camY;
    focus = valid;
    panX = 0;
    panY = 0;
    if (lastState) {
      const nextAnchor = anchorPos(lastState, valid);
      transX = prevX - nextAnchor.x;
      transY = prevY - nextAnchor.y;
    }
    if (fit) {
      autoZoom = valid === 'ship';
      if (lastState) {
        targetScale = computePresetScale(lastState, valid);
      }
    }
    onFocusChange?.(focus);
  }

  function zoomBy(factor, centerScreen = null) {
    autoZoom = false;
    const prevTarget = targetScale;
    targetScale = clamp(targetScale * factor, MIN_SCALE, MAX_SCALE);
    if (centerScreen && (panX !== 0 || panY !== 0)) {
      const ratio = 1 - prevTarget / targetScale;
      const wx = (centerScreen.x - width * 0.5) / camScale;
      const wy = (centerScreen.y - height * 0.5) / camScale;
      panX += wx * ratio;
      panY += wy * ratio;
    }
  }

  function resetView() {
    setFocus('ship', { fit: true });
  }

  function spawnExhaust(ship, refBody = { vx: 0, vy: 0 }) {
    const backX = ship.x - Math.cos(ship.angle) * 10;
    const backY = ship.y - Math.sin(ship.angle) * 10;
    const spread = (Math.random() - 0.5) * 0.45;
    const speed = 18 + Math.random() * 14;
    particles.push({
      kind: 'smoke',
      x: backX + (Math.random() - 0.5) * 3,
      y: backY + (Math.random() - 0.5) * 3,
      vx: -Math.cos(ship.angle + spread) * speed + (refBody.vx || 0) + (ship.vx - (refBody.vx || 0)) * 0.35,
      vy: -Math.sin(ship.angle + spread) * speed + (refBody.vy || 0) + (ship.vy - (refBody.vy || 0)) * 0.35,
      r: 2.8 + Math.random() * 2.5,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.4,
      seed: Math.floor(Math.random() * 1000),
    });
  }

  function triggerLaunch() {
    const yPad = -(lastState?.world?.bodies?.[0]?.radius || 60000);
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI + Math.random() * Math.PI;
      const spd = 10 + Math.random() * 24;
      particles.push({
        kind: 'smoke',
        x: (Math.random() - 0.5) * 14,
        y: yPad - 4 + (Math.random() - 0.5) * 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.45,
        r: 4 + Math.random() * 5,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.6,
        seed: i * 17 + 5,
      });
    }
  }

  function triggerMine(wx, wy, label) {
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * 26;
      particles.push({
        kind: 'spark',
        x: wx,
        y: wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.3,
        seed: i * 29 + 3,
      });
    }
    if (label) {
      popups.push({ x: wx, y: wy - 16 / Math.max(0.002, camScale), text: label, color: INK.green, life: 0, maxLife: 1.6 });
    }
  }

  function triggerCrash(wx, wy) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 18 + Math.random() * 34;
      particles.push({
        kind: i % 2 === 0 ? 'spark' : 'smoke',
        x: wx,
        y: wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 4 + Math.random() * 5,
        life: 0,
        maxLife: 1.3 + Math.random() * 0.5,
        seed: i * 43 + 7,
      });
    }
    popups.push({ x: wx, y: wy - 20 / Math.max(0.002, camScale), text: '失事!', color: INK.red, life: 0, maxLife: 2.2 });
  }

  function clearTrail() {
    trail.length = 0;
    lastWorldShip = null;
  }

  let dragging = false;
  let dragStart = null;
  let dragMoved = false;

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = clamp(Math.exp(-e.deltaY * 0.0018), 0.75, 1.35);
    zoomBy(factor, { x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragMoved = false;
    dragStart = { x: e.clientX, y: e.clientY, panX, panY };
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragging && dragStart) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 5) dragMoved = true;
      if (dragMoved) {
        panX = dragStart.panX - dx / camScale;
        panY = dragStart.panY - dy / camScale;
      }
      return;
    }

    if (lastState?.asteroids) {
      const w = toWorld(sx, sy);
      const hitRadius = Math.max(18 / camScale, 200);
      let found = null;
      for (const rock of lastState.asteroids) {
        if (rock.remaining <= 0) continue;
        if (Math.hypot(rock.x - w.x, rock.y - w.y) <= rock.radius + hitRadius) {
          found = rock.id;
          break;
        }
      }
      hoveredRockId = found;
      canvas.style.cursor = found ? 'pointer' : dragging ? 'grabbing' : 'grab';
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    const wasClick = !dragMoved;
    dragging = false;
    dragStart = null;
    if (wasClick && e.target === canvas && lastState?.asteroids && onSelectTarget) {
      const rect = canvas.getBoundingClientRect();
      const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
      const hitRadius = Math.max(18 / camScale, 200);
      for (const rock of lastState.asteroids) {
        if (rock.remaining <= 0) continue;
        if (Math.hypot(rock.x - w.x, rock.y - w.y) <= rock.radius + hitRadius) {
          onSelectTarget(rock.id);
          break;
        }
      }
    }
  });

  canvas.addEventListener('dblclick', (e) => {
    if (!lastState?.world?.bodies) return;
    const rect = canvas.getBoundingClientRect();
    const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    for (const body of lastState.world.bodies) {
      const hitR = Math.max(body.radius, 24 / camScale);
      if (Math.hypot(body.x - w.x, body.y - w.y) <= hitR) {
        setFocus(body.id, { fit: true });
        break;
      }
    }
  });

  function drawSmartLabel(bx, by, r, title, subtitle, seed, boil) {
    if (r > 1200) return;
    const flipLeft = bx + r + 150 > width;
    const rawLx = flipLeft ? bx - r - 20 : bx + r + 24;
    if (flipLeft && rawLx < 95) {
      const ly = Math.min(height - 96, by + r + 24);
      sketchLine(ctx, bx, by + r + 4, bx, ly - 10, { color: INK.guide, width: 0.9, roughness: 0.4, seed, boil });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = INK.graphite;
      ctx.font = `600 11px ${FONT_HAND}`;
      ctx.fillText(title, bx, ly);
      ctx.fillStyle = INK.guide;
      ctx.font = `9.5px ${FONT_MONO}`;
      ctx.fillText(subtitle, bx, ly + 13);
      ctx.restore();
      return;
    }
    const lx = flipLeft ? rawLx : Math.min(width - 130, rawLx);
    const ly = Math.max(78, Math.min(height - 90, by - r * 0.55));
    const anchorX = flipLeft ? bx - r * 0.72 : bx + r * 0.72;
    const anchorY = by - r * 0.72;
    const kneeX = flipLeft ? lx + 12 : lx - 12;

    sketchPolyline(ctx, [
      { x: anchorX, y: anchorY },
      { x: kneeX, y: ly },
      { x: flipLeft ? lx - 96 : lx + 96, y: ly },
    ], { color: INK.guide, width: 0.9, roughness: 0.5, seed, boil });

    ctx.save();
    ctx.textAlign = flipLeft ? 'right' : 'left';
    ctx.fillStyle = INK.graphite;
    ctx.font = `600 12px ${FONT_HAND}`;
    ctx.fillText(title, lx, ly - 6);
    ctx.fillStyle = INK.guide;
    ctx.font = `10px ${FONT_MONO}`;
    ctx.fillText(subtitle, lx, ly + 14);
    ctx.restore();
  }

  function drawApsisMarker(pt, label, color, boil, refBody = null) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
    const wx = refBody && Number.isFinite(pt.relX) ? refBody.x + pt.relX : pt.x;
    const wy = refBody && Number.isFinite(pt.relY) ? refBody.y + pt.relY : pt.y;
    const sp = toScreen(wx, wy);
    if (sp.x < -30 || sp.x > width + 30 || sp.y < -30 || sp.y > height + 30) return;
    sketchPolygon(ctx, [
      { x: sp.x, y: sp.y - 5 },
      { x: sp.x + 5, y: sp.y },
      { x: sp.x, y: sp.y + 5 },
      { x: sp.x - 5, y: sp.y },
    ], { color, fill: INK.paper, width: 1.3, roughness: 0.3, seed: 333, boil });
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${label} ${formatDist(pt.alt)}`, sp.x + 8, sp.y + 3);
    ctx.restore();
  }

  function render(state, nowMs = performance.now(), dt = 1 / 60) {
    lastState = state;
    const boil = reducedMotion ? 0 : Math.floor(nowMs / 125) % 3;

    const anchor = anchorPos(state, focus);
    if (!initialized) {
      targetScale = computeAutoScale(state);
      camScale = targetScale;
      camX = anchor.x;
      camY = anchor.y;
      initialized = true;
    } else {
      if (autoZoom && focus === 'ship') {
        targetScale = computeAutoScale(state);
      }
      const blend = 1 - Math.exp(-10 * dt);
      camScale = Math.exp(Math.log(camScale) + (Math.log(targetScale) - Math.log(camScale)) * blend);
      const decay = Math.exp(-9 * dt);
      transX *= decay;
      transY *= decay;
      camX = anchor.x + panX + transX;
      camY = anchor.y + panY + transY;
    }

    const bodies = state.world?.bodies || [];
    const home = bodies.find(b => b.id === 'home');
    const moon = bodies.find(b => b.id === 'moon');
    const activeRefBody = bodies.find(b => b.id === state.flight?.telemetry?.bodyId) || home || { id: 'home', x: 0, y: 0, vx: 0, vy: 0 };

    const ship = state.ship;
    if (state.phase === 'flight' && ship) {
      if (trailBodyId !== activeRefBody.id) {
        trail.length = 0;
        lastWorldShip = null;
        trailBodyId = activeRefBody.id;
      }
      if (ship.thrusting && ship.status !== 'crashed') {
        exhaustClock += dt;
        if (exhaustClock >= 0.045) {
          exhaustClock = 0;
          spawnExhaust(ship, activeRefBody);
        }
      }
      const rx = ship.x - activeRefBody.x;
      const ry = ship.y - activeRefBody.y;
      const minGap = Math.max(8, 10 / camScale);
      if (!lastWorldShip || Math.hypot(rx - lastWorldShip.rx, ry - lastWorldShip.ry) >= minGap) {
        trail.push({ rx, ry });
        if (trail.length > 100) trail.shift();
        lastWorldShip = { rx, ry };
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.life += dt;
      pop.y -= (dt * 16) / Math.max(0.002, camScale);
      if (pop.life >= pop.maxLife) popups.splice(i, 1);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Warm drawing-paper background
    ctx.fillStyle = paperPattern || INK.paper;
    ctx.fillRect(0, 0, width, height);

    const atmoRatio = state.flight?.aero?.pressureRatio ?? (state.phase === 'hangar' ? 1 : 0);
    if (atmoRatio > 0.01 && camScale > 0.015) {
      ctx.fillStyle = `rgba(45, 104, 158, ${(0.055 * atmoRatio).toFixed(4)})`;
      ctx.fillRect(0, 0, width, height);
    }

    const grad = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.35,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, 'rgba(248, 246, 239, 0)');
    grad.addColorStop(1, 'rgba(218, 210, 192, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 2. Parallaxed background pencil stars
    const starAlpha = 1 - Math.min(0.65, atmoRatio * 0.65);
    ctx.save();
    ctx.globalAlpha = starAlpha;
    for (const st of stars) {
      const px = ((st.nx * width - camX * 0.0005) % width + width) % width;
      const py = ((st.ny * height - camY * 0.0005) % height + height) % height;
      sketchCrossStar(ctx, px, py, st.size, st.variant, st.seed, boil);
    }
    ctx.restore();

    // 3. Moon orbit ring, SOI & outer asteroid belt boundary in system view
    if (home && moon) {
      const hPos = toScreen(home.x, home.y);
      const orbitR = Math.hypot(moon.x - home.x, moon.y - home.y) * camScale;
      if (orbitR > 10 && orbitR < Math.max(width, height) * 6) {
        sketchCircle(ctx, hPos.x, hPos.y, orbitR, {
          color: INK.faint, width: 1, dash: [4, 7], roughness: 0.7, seed: 3, boil, alpha: 0.8,
        });
      }
      if (camScale < 0.0025) {
        const beltR = 566000 * camScale;
        if (beltR > 20 && beltR < Math.max(width, height) * 3) {
          sketchCircle(ctx, hPos.x, hPos.y, beltR, {
            color: INK.faint, width: 0.9, dash: [2, 8], roughness: 0.6, seed: 6, boil, alpha: 0.55,
          });
        }
      }
      const mPos = toScreen(moon.x, moon.y);
      const soiR = (moon.soiRadius || 71000) * camScale;
      if (soiR > 14 && soiR < Math.max(width, height) * 2) {
        sketchCircle(ctx, mPos.x, mPos.y, soiR, {
          color: INK.blue, width: 0.9, dash: [3, 6], roughness: 0.5, seed: 5, boil, alpha: 0.35,
        });
      }
    }

    // 4. Co-moving flight trail
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const a = toScreen(activeRefBody.x + trail[i - 1].rx, activeRefBody.y + trail[i - 1].ry);
        const b = toScreen(activeRefBody.x + trail[i].rx, activeRefBody.y + trail[i].ry);
        const alpha = (i / trail.length) * 0.42;
        sketchLine(ctx, a.x, a.y, b.x, b.y, {
          color: INK.graphiteSoft, width: 1.2, roughness: 0.35, seed: i * 5, boil, alpha,
        });
      }
    }

    // 5. Co-moving coast trajectory prediction (red-pencil dashed + Pe/Ap + impact X)
    const trajectory = state.flight?.trajectory || [];
    const trajRef = bodies.find(b => b.id === (state.flight?.trajectoryBodyId || state.flight?.telemetry?.bodyId)) || home;
    if (state.phase === 'flight' && trajectory.length > 1) {
      const pts = trajectory.map(p => (
        trajRef && Number.isFinite(p.relX)
          ? toScreen(trajRef.x + p.relX, trajRef.y + p.relY)
          : toScreen(p.x, p.y)
      ));
      sketchPolyline(ctx, pts, {
        color: INK.red, width: 1.35, dash: [6, 6], roughness: 0.4, seed: 77, boil, alpha: 0.78,
      });
      const markers = state.flight?.apsisMarkers || {};
      if (markers.impact) {
        const ix = trajRef && Number.isFinite(markers.impact.relX) ? trajRef.x + markers.impact.relX : markers.impact.x;
        const iy = trajRef && Number.isFinite(markers.impact.relY) ? trajRef.y + markers.impact.relY : markers.impact.y;
        const ep = toScreen(ix, iy);
        sketchLine(ctx, ep.x - 5, ep.y - 5, ep.x + 5, ep.y + 5, { color: INK.red, width: 1.8, seed: 78, boil });
        sketchLine(ctx, ep.x - 5, ep.y + 5, ep.x + 5, ep.y - 5, { color: INK.red, width: 1.8, seed: 79, boil });
      }
      if (state.flight?.telemetry?.orbitType === 'elliptic') {
        drawApsisMarker(markers.pe, 'Pe', INK.blue, boil, trajRef);
        drawApsisMarker(markers.ap, 'Ap', INK.blue, boil, trajRef);
      }
    }

    // 6. Target asteroid orbit & asteroids
    const target = state.target;
    if (home && target?.orbitRadius && camScale < 0.03) {
      const hp = toScreen(home.x, home.y);
      const tr = target.orbitRadius * camScale;
      if (tr > 10 && tr < Math.max(width, height) * 4) {
        sketchCircle(ctx, hp.x, hp.y, tr, {
          color: INK.green, width: 0.85, dash: [2, 6], roughness: 0.4, seed: 61, boil, alpha: 0.35,
        });
      }
    }

    for (let i = 0; i < (state.asteroids || []).length; i++) {
      const rock = state.asteroids[i];
      const rp = toScreen(rock.x, rock.y);
      const rr = Math.max(3, rock.radius * camScale);
      if (rp.x + rr < -40 || rp.x - rr > width + 40 || rp.y + rr < -40 || rp.y - rr > height + 40) continue;

      const isTarget = target && target.id === rock.id;
      const isHover = hoveredRockId === rock.id;
      const depleted = rock.remaining <= 0;
      const accent = rock.resource === 'ice' ? INK.blue : rock.resource === 'crystal' ? INK.violet : INK.graphiteSoft;
      const fill = rock.resource === 'ice'
        ? 'rgba(45, 104, 158, 0.08)'
        : rock.resource === 'crystal'
          ? 'rgba(122, 90, 158, 0.09)'
          : 'rgba(74, 78, 85, 0.06)';

      const poly = Array.from({ length: 7 }, (_, k) => {
        const a = (k * Math.PI * 2) / 7 + (rock.rotation || 0);
        const rad = rr * [0.88, 1, 0.79, 0.97, 0.86, 1, 0.8][k];
        return { x: rp.x + Math.cos(a) * rad, y: rp.y + Math.sin(a) * rad };
      });
      sketchPolygon(ctx, poly, {
        color: isTarget ? INK.red : accent,
        fill,
        width: isTarget ? 1.8 : 1.25,
        roughness: 0.75,
        seed: i * 13 + 5,
        boil,
        alpha: depleted ? 0.25 : 0.92,
      });

      if (isTarget || isHover) {
        sketchCircle(ctx, rp.x, rp.y, rr + 9, {
          color: isTarget ? INK.red : INK.blue,
          width: 1.1,
          dash: [4, 4],
          roughness: 0.6,
          seed: i * 29,
          boil,
          alpha: 0.8,
        });
      }
    }

    // 7. Guide line to target asteroid
    if (state.phase === 'flight' && ship && target && ship.status !== 'crashed') {
      const sp = toScreen(ship.x, ship.y);
      const tp = toScreen(target.x, target.y);
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
      const inRange = dist <= (target.radius || 260) + (state.world?.miningReach || 2000);
      sketchLine(ctx, sp.x, sp.y, tp.x, tp.y, {
        color: inRange ? INK.green : INK.blue,
        width: 1,
        dash: [3, 6],
        roughness: 0.4,
        seed: 55,
        boil,
        alpha: 0.45,
      });
      if (inRange) {
        const reachR = ((target.radius || 260) + (state.world?.miningReach || 2000)) * camScale;
        if (reachR > 6 && reachR < Math.max(width, height) * 2) {
          sketchCircle(ctx, tp.x, tp.y, reachR, {
            color: INK.green, width: 1.1, dash: [5, 5], roughness: 0.7, seed: 56, boil, alpha: 0.55,
          });
        }
      }
    }

    // 8. Bodies (Home & Moon) + Atmosphere halo + Launchpad gantry
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      const bp = toScreen(body.x, body.y);
      const br = Math.max(4, body.radius * camScale);
      const isHome = body.id === 'home';

      if (isHome && body.atmoHeight) {
        const atmoR = (body.radius + body.atmoHeight) * camScale;
        if (atmoR > br + 2 && atmoR < Math.max(width, height) * 8) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, atmoR, 0, Math.PI * 2);
          ctx.strokeStyle = INK.blue;
          ctx.lineWidth = 1;
          ctx.setLineDash([5, 6]);
          ctx.globalAlpha = 0.42;
          ctx.stroke();
          ctx.fillStyle = 'rgba(45, 104, 158, 0.045)';
          ctx.fill();
          ctx.restore();
        }
      }

      if (br > 1400) {
        const camDist = Math.hypot(camX - body.x, camY - body.y);
        if (camDist - body.radius < (Math.max(width, height) * 0.9) / camScale + 200) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, br, 0, Math.PI * 2);
          ctx.fillStyle = INK.paperWarm;
          ctx.fill();
          ctx.strokeStyle = INK.graphite;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();

          // Surface landmarks so horizontal speed has clear visual parallax
          const angleCenter = Math.atan2(camY - body.y, camX - body.x);
          const span = Math.min(Math.PI * 0.35, (Math.max(width, height) * 0.72) / br);
          const pitchM = Math.max(55, Math.round(90 / camScale / 15) * 15);
          const dTheta = pitchM / body.radius;
          const i0 = Math.floor((angleCenter - span) / dTheta);
          const i1 = Math.ceil((angleCenter + span) / dTheta);
          for (let idx = i0; idx <= i1; idx++) {
            const theta = idx * dTheta;
            if (isHome) {
              const padArc = Math.abs(Math.atan2(Math.sin(theta + Math.PI / 2), Math.cos(theta + Math.PI / 2))) * body.radius;
              if (padArc < 48) continue;
            }
            const h = hash(idx * 37 + (isHome ? 1 : 2));
            if (h < 0.32) continue;
            const nx = Math.cos(theta);
            const ny = Math.sin(theta);
            const tx = -ny;
            const ty = nx;
            const sx = bp.x + nx * br;
            const sy = bp.y + ny * br;
            if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;
            if (!isHome) {
              // Lunar boulders & small crater rims
              const sz = 4 + h * 7;
              sketchPolygon(ctx, [
                { x: sx - tx * sz, y: sy - ty * sz },
                { x: sx - tx * sz * 0.4 + nx * sz * 0.55, y: sy - ty * sz * 0.4 + ny * sz * 0.55 },
                { x: sx + tx * sz * 0.5 + nx * sz * 0.4, y: sy + ty * sz * 0.5 + ny * sz * 0.4 },
                { x: sx + tx * sz, y: sy + ty * sz },
              ], { color: INK.guide, fill: INK.paper, width: 1, roughness: 0.4, seed: idx + 900, boil });
            } else {
              // Home terrain tufts & pebbles
              const sz = 3 + h * 4;
              sketchLine(ctx, sx, sy, sx + nx * sz - tx * sz * 0.5, sy + ny * sz - ty * sz * 0.5, { color: INK.guide, width: 1, seed: idx + 800, boil });
              sketchLine(ctx, sx, sy, sx + nx * sz * 1.1 + tx * sz * 0.4, sy + ny * sz * 1.1 + ty * sz * 0.4, { color: INK.guide, width: 1, seed: idx + 801, boil });
            }
          }
        }
      } else {
        sketchCircle(ctx, bp.x, bp.y, br, {
          color: INK.graphite,
          fill: INK.paper,
          width: 1.75,
          roughness: Math.min(1.0, br * 0.12),
          seed: isHome ? 201 : 202,
          boil,
          passes: 2,
        });
        if (br > 8) {
          sketchHatchCircle(ctx, bp.x, bp.y, br, {
            spacing: Math.max(4.5, Math.min(9, br * 0.085)),
            color: INK.graphiteSoft,
            alpha: 0.28,
            crescent: true,
            seed: isHome ? 211 : 212,
            boil,
          });
        }
        if (br > 18) {
          if (isHome) {
            sketchPolygon(ctx, [
              { x: bp.x - br * 0.28, y: bp.y - br * 0.18 },
              { x: bp.x + br * 0.05, y: bp.y - br * 0.34 },
              { x: bp.x + br * 0.35, y: bp.y - br * 0.08 },
              { x: bp.x + br * 0.12, y: bp.y + br * 0.22 },
              { x: bp.x - br * 0.22, y: bp.y + br * 0.14 },
            ], { color: INK.guide, width: 0.95, roughness: 0.8, seed: 220, boil, alpha: 0.55 });
          } else {
            sketchCircle(ctx, bp.x + br * 0.25, bp.y - br * 0.28, br * 0.22, { color: INK.guide, width: 0.95, seed: 221, boil, alpha: 0.65 });
            sketchCircle(ctx, bp.x - br * 0.26, bp.y + br * 0.2, br * 0.14, { color: INK.guide, width: 0.9, seed: 222, boil, alpha: 0.65 });
          }
        }
      }

      if (isHome && camScale > 0.15) {
        const pad = toScreen(0, -body.radius);
        if (pad.x > -100 && pad.x < width + 100 && pad.y > -100 && pad.y < height + 160) {
          const gScale = Math.max(0.45, Math.min(1.2, camScale * 0.58));
          const gx = pad.x - 22 * gScale;
          const gy = pad.y;
          const gh = 54 * gScale;
          sketchLine(ctx, pad.x - 28 * gScale, gy, pad.x + 34 * gScale, gy, { color: INK.graphite, width: 2, seed: 227, boil });
          sketchLine(ctx, gx - 6 * gScale, gy, gx - 4 * gScale, gy - gh, { color: INK.graphiteSoft, width: 1.25, seed: 230, boil });
          sketchLine(ctx, gx + 5 * gScale, gy, gx + 3 * gScale, gy - gh, { color: INK.graphiteSoft, width: 1.25, seed: 231, boil });
          sketchLine(ctx, gx - 5 * gScale, gy - gh * 0.65, gx + 14 * gScale, gy - gh * 0.65, { color: INK.guide, width: 1, seed: 232, boil });
          sketchLine(ctx, gx - 4 * gScale, gy - gh, gx + 10 * gScale, gy - gh, { color: INK.graphiteSoft, width: 1.15, seed: 233, boil });
          sketchStickFigure(ctx, pad.x + 26 * gScale, pad.y + 1, gScale * 0.9, 'wave', boil);
        }
      }

      drawSmartLabel(
        bp.x,
        bp.y,
        br,
        body.name || (isHome ? '母星' : '卫星'),
        `${isHome ? 'HOME' : 'MOON'} · R ${formatDist(body.radius)}`,
        isHome ? 241 : 242,
        boil
      );
    }

    // 9. Dynamic separated booster debris
    for (let i = 0; i < (state.debris || []).length; i++) {
      const piece = state.debris[i];
      const dp = toScreen(piece.x, piece.y);
      if (dp.x < -30 || dp.x > width + 30 || dp.y < -30 || dp.y > height + 30) continue;
      ctx.save();
      ctx.translate(dp.x, dp.y);
      ctx.rotate(piece.angle || 0);
      sketchPolygon(ctx, [
        { x: -7, y: -3.5 }, { x: 4, y: -3.5 }, { x: 4, y: 3.5 }, { x: -7, y: 3.5 },
      ], { color: INK.guide, fill: INK.paper, width: 1.2, seed: 300 + i, boil });
      ctx.restore();
    }

    // 10. Doodle particles (suppress tiny exhaust smoke in planetary/system view)
    for (const p of particles) {
      if (p.kind === 'smoke' && camScale <= 0.03) continue;
      const sp = toScreen(p.x, p.y);
      const ratio = 1 - p.life / p.maxLife;
      if (p.kind === 'smoke') {
        sketchCircle(ctx, sp.x, sp.y, p.r * (1 + p.life * 1.4), {
          color: INK.guide, width: 1, roughness: 0.7, seed: p.seed, boil, alpha: ratio * 0.55,
        });
      } else {
        sketchLine(ctx, sp.x, sp.y, sp.x - p.vx * 0.08, sp.y - p.vy * 0.08, {
          color: INK.ochre, width: 1.5, seed: p.seed, boil, alpha: ratio * 0.9,
        });
      }
    }

    // 11. Ship + Locator Ring + Parachute + Reentry Glow + Landed Astronaut Flag
    if (ship) {
      const sp = toScreen(ship.x, ship.y);
      const shipScale = Math.max(0.75, Math.min(1.5, 0.75 + camScale * 0.35));
      const hasBooster = Boolean(state.loadout?.booster && state.loadout.booster !== 'none')
        && (state.phase === 'hangar' || Boolean(state.flight?.boostersAttached));
      const activeStage = state.phase === 'hangar'
        ? (state.loadout?.lowerEngine && state.loadout.lowerEngine !== 'none' ? 'lower' : 'upper')
        : (state.flight?.activeStage || 'upper');
      const boosterFiring = hasBooster && (state.phase === 'hangar' || (ship.stageFuel?.booster ?? 0) > 1e-6);
      const miningActive = (state.flight?.miningCooldown || 0) > 0.35;

      if (camScale < 0.02) {
        sketchCircle(ctx, sp.x, sp.y, 14, {
          color: INK.red, width: 1.15, dash: [4, 4], roughness: 0.4, seed: 501, boil, alpha: 0.85,
        });
      }

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(ship.angle || 0);
      if (ship.chuteDeployed && state.flight?.aero?.chuteFactor > 0) {
        drawParachuteSketch(ctx, shipScale, state.flight.aero.chuteFactor > 0.5 ? 1 : 0.48, boil);
      }
      if ((state.flight?.aero?.heatFlux || 0) > 0.12 && ship.status === 'flying') {
        drawReentryGlow(ctx, shipScale, state.flight.aero.heatFlux, boil);
      }
      drawShipSketch(ctx, state.loadout, {
        thrusting: ship.thrusting,
        appliedThrottle: ship.appliedThrottle,
        status: ship.status,
        separated: state.flight?.separated,
        hasBooster,
        activeStage,
        boosterFiring,
        miningActive,
        boil,
        scale: shipScale,
      });
      ctx.restore();

      if (state.phase === 'flight' && ship.status === 'landed' && ship.landedBodyId && camScale > 0.08) {
        const upAngle = state.flight?.landingAngle ?? -Math.PI / 2;
        const tangentX = -Math.sin(upAngle);
        const tangentY = Math.cos(upAngle);
        const body = bodies.find(b => b.id === ship.landedBodyId);
        if (body) {
          const fx = body.x + Math.cos(upAngle) * body.radius + tangentX * 14;
          const fy = body.y + Math.sin(upAngle) * body.radius + tangentY * 14;
          const fp = toScreen(fx, fy);
          ctx.save();
          ctx.translate(fp.x, fp.y);
          ctx.rotate(upAngle + Math.PI / 2);
          sketchStickFigure(ctx, 0, 0, Math.max(0.65, shipScale * 0.72), 'flag', boil);
          ctx.restore();
        }
      }

      if (state.phase === 'flight' || camScale < 0.8) {
        ctx.save();
        ctx.fillStyle = ship.status === 'crashed' ? INK.red : INK.graphiteSoft;
        ctx.font = `600 10px ${FONT_MONO}`;
        ctx.textAlign = 'left';
        ctx.fillText('草图一号', sp.x + 20, sp.y - 16);
        ctx.restore();
      }
    }

    // 12. Floating handwritten popups
    for (const pop of popups) {
      const pp = toScreen(pop.x, pop.y);
      const alpha = Math.min(1, (1 - pop.life / pop.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color || INK.graphite;
      ctx.font = `700 14px ${FONT_HAND}`;
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pp.x, pp.y);
      ctx.restore();
    }

    // 13. Bottom-center accurate scale bar
    const targetPixels = 110;
    const rawMetres = targetPixels / Math.max(0.0001, camScale);
    const pow = 10 ** Math.floor(Math.log10(rawMetres));
    const scaleMetres = ([5, 2, 1].find(n => n * pow <= rawMetres) || 1) * pow;
    const barW = scaleMetres * camScale;
    const barX = width * 0.5 - barW * 0.5;
    const barY = height - (width < 700 ? 235 : 24);
    if (barY > 100 && Number.isFinite(barW) && barW > 12) {
      sketchPolyline(ctx, [
        { x: barX, y: barY - 4 },
        { x: barX, y: barY },
        { x: barX + barW, y: barY },
        { x: barX + barW, y: barY - 4 },
      ], { color: INK.guide, width: 1, roughness: 0.35, seed: 400, boil, alpha: 0.78 });
      ctx.save();
      ctx.fillStyle = INK.guide;
      ctx.font = `10px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(formatDist(scaleMetres), width * 0.5, barY + 13);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    render,
    triggerLaunch,
    triggerMine,
    triggerCrash,
    clearTrail,
    setFocus,
    getFocus: () => focus,
    getScale: () => camScale,
    getMode: () => (focus === 'system' ? 'overview' : 'auto'),
    setMode(next) {
      setFocus(next === 'overview' ? 'system' : 'ship', { fit: true });
    },
    zoomBy,
    resetView,
    destroy() {
      ro?.disconnect();
    },
  };
}
