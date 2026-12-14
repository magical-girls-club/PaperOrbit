/**
 * Full-viewport 60fps white-paper pencil-animation stage.
 * Renders the unified world across hangar dock, launch, orbital flight,
 * landing, mining, and crash states with an ~8fps 3-frame line boil.
 */
import {
  INK, hash, createPaperPattern, sketchLine, sketchPolyline, sketchCircle,
  sketchPolygon, sketchHatchCircle, sketchCrossStar, sketchStickFigure, drawShipSketch,
} from './sketch.js';

const FONT_MONO = "'IBM Plex Mono', 'SFMono-Regular', ui-monospace, Consolas, monospace";
const FONT_HAND = "'LXGW WenKai', 'PingFang SC', 'Microsoft YaHei', sans-serif";

function generateStars(count = 130) {
  return Array.from({ length: count }, (_, i) => ({
    nx: hash(i * 11 + 3),
    ny: hash(i * 17 + 7),
    size: 2.2 + hash(i * 23 + 11) * 2.5,
    variant: i % 13 === 0 ? 2 : i % 5 === 0 ? 1 : i % 3 === 0 ? 3 : 0,
    seed: i * 31 + 19,
  }));
}

export function createStage(canvas, { onSelectTarget } = {}) {
  const ctx = canvas.getContext('2d');
  const paperPattern = createPaperPattern(ctx);
  const stars = generateStars(120);
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  let width = 1280;
  let height = 720;
  let dpr = 1;

  // Camera state
  let mode = 'auto'; // 'auto' | 'overview'
  let camX = 0;
  let camY = -250;
  let camScale = 0.85;
  let userZoom = 1;
  let panX = 0;
  let panY = 0;
  let initialized = false;

  // Transient animation state
  const trail = [];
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

  function computeDesiredCamera(state) {
    const bodies = state.world?.bodies || [];
    const ship = state.ship;
    const target = state.target;

    if (mode === 'overview') {
      const pts = [...bodies, ship, target].filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y));
      if (!pts.length) return { x: 0, y: 0, scale: 0.4 };
      const rad = p => Math.max(0, Number.isFinite(p.radius) ? p.radius : 0);
      const left = Math.min(...pts.map(p => p.x - rad(p)));
      const right = Math.max(...pts.map(p => p.x + rad(p)));
      const top = Math.min(...pts.map(p => p.y - rad(p)));
      const bottom = Math.max(...pts.map(p => p.y + rad(p)));
      const availW = Math.max(240, width - (width < 700 ? 60 : 280));
      const availH = Math.max(200, height - (width < 700 ? 270 : 190));
      const spanW = Math.max(480, right - left);
      const spanH = Math.max(480, bottom - top);
      const scale = Math.min(availW / spanW, availH / spanH) * userZoom;
      return { x: (left + right) * 0.5 + panX, y: (top + bottom) * 0.5 + panY, scale };
    }

    if (state.phase === 'hangar') {
      const baseScale = Math.min(width / 760, height / 620) * 1.15;
      return {
        x: panX,
        y: (width < 700 ? -215 : -245) + panY,
        scale: Math.max(0.42, Math.min(1.35, baseScale)) * userZoom,
      };
    }

    // Active flight: follow ship smoothly
    const baseScale = width < 700 ? 0.54 : 0.72;
    const offsetY = width < 700 ? 55 : 15;
    return {
      x: (ship?.x || 0) + panX,
      y: (ship?.y || 0) + offsetY + panY,
      scale: Math.max(0.16, Math.min(2.4, baseScale * userZoom)),
    };
  }

  function spawnExhaust(ship) {
    const backX = ship.x - Math.cos(ship.angle) * 12;
    const backY = ship.y - Math.sin(ship.angle) * 12;
    const spread = (Math.random() - 0.5) * 0.45;
    const speed = 18 + Math.random() * 14;
    particles.push({
      kind: 'smoke',
      x: backX + (Math.random() - 0.5) * 3,
      y: backY + (Math.random() - 0.5) * 3,
      vx: -Math.cos(ship.angle + spread) * speed + ship.vx * 0.35,
      vy: -Math.sin(ship.angle + spread) * speed + ship.vy * 0.35,
      r: 2.5 + Math.random() * 2.5,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.4,
      seed: Math.floor(Math.random() * 1000),
    });
  }

  function triggerLaunch() {
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI + Math.random() * Math.PI;
      const spd = 12 + Math.random() * 26;
      particles.push({
        kind: 'smoke',
        x: (Math.random() - 0.5) * 16,
        y: -172 + (Math.random() - 0.5) * 6,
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
      const spd = 14 + Math.random() * 24;
      particles.push({
        kind: 'spark',
        x: wx,
        y: wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.3,
        seed: i * 29 + 3,
      });
    }
    if (label) {
      popups.push({ x: wx, y: wy - 14, text: label, color: INK.green, life: 0, maxLife: 1.6 });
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
    popups.push({ x: wx, y: wy - 20, text: '坠毁!', color: INK.red, life: 0, maxLife: 2.2 });
  }

  function clearTrail() {
    trail.length = 0;
    lastWorldShip = null;
  }

  // Pointer interaction: zoom, pan, asteroid hover/select
  let dragging = false;
  let dragStart = null;
  let dragMoved = false;

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    userZoom = Math.max(0.28, Math.min(4, userZoom * factor));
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
      const hitRadius = Math.max(18 / camScale, 20);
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
      const hitRadius = Math.max(18 / camScale, 20);
      for (const rock of lastState.asteroids) {
        if (rock.remaining <= 0) continue;
        if (Math.hypot(rock.x - w.x, rock.y - w.y) <= rock.radius + hitRadius) {
          onSelectTarget(rock.id);
          break;
        }
      }
    }
  });

  function drawSmartLabel(bx, by, r, title, subtitle, seed, boil) {
    const flipLeft = bx + r + 150 > width;
    const rawLx = flipLeft ? bx - r - 20 : bx + r + 24;
    if (flipLeft && rawLx < 95) {
      // Narrow viewport: place label neatly below the body disc.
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

  function render(state, nowMs = performance.now(), dt = 1 / 60) {
    lastState = state;
    const boil = reducedMotion ? 0 : Math.floor(nowMs / 125) % 3;

    // Update camera smoothly
    const desired = computeDesiredCamera(state);
    if (!initialized) {
      camX = desired.x; camY = desired.y; camScale = desired.scale;
      initialized = true;
    } else {
      const k = Math.min(1, dt * 7);
      camX += (desired.x - camX) * k;
      camY += (desired.y - camY) * k;
      camScale += (desired.scale - camScale) * k;
    }

    // Update exhaust & trail
    const ship = state.ship;
    if (state.phase === 'flight' && ship) {
      if (ship.thrusting && ship.status !== 'crashed') {
        exhaustClock += dt;
        if (exhaustClock >= 0.045) {
          exhaustClock = 0;
          spawnExhaust(ship);
        }
      }
      if (!lastWorldShip || Math.hypot(ship.x - lastWorldShip.x, ship.y - lastWorldShip.y) >= 8) {
        trail.push({ x: ship.x, y: ship.y });
        if (trail.length > 90) trail.shift();
        lastWorldShip = { x: ship.x, y: ship.y };
      }
    }

    // Advance particles & popups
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
      pop.y -= dt * 16;
      if (pop.life >= pop.maxLife) popups.splice(i, 1);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Warm drawing-paper background
    ctx.fillStyle = paperPattern || INK.paper;
    ctx.fillRect(0, 0, width, height);

    // Subtle paper edge vignette
    const grad = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.35,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, 'rgba(248, 246, 239, 0)');
    grad.addColorStop(1, 'rgba(218, 210, 192, 0.24)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 2. Parallaxed background pencil stars
    for (const st of stars) {
      const px = ((st.nx * width - camX * 0.04) % width + width) % width;
      const py = ((st.ny * height - camY * 0.04) % height + height) % height;
      sketchCrossStar(ctx, px, py, st.size, st.variant, st.seed, boil);
    }

    const bodies = state.world?.bodies || [];
    const home = bodies.find(b => b.id === 'home');
    const moon = bodies.find(b => b.id === 'moon');

    // 3. Moon orbit ring & Home recovery zone
    if (home && moon) {
      const hPos = toScreen(home.x, home.y);
      const orbitR = Math.hypot(moon.x - home.x, moon.y - home.y) * camScale;
      if (orbitR > 10 && orbitR < Math.max(width, height) * 4) {
        sketchCircle(ctx, hPos.x, hPos.y, orbitR, {
          color: INK.faint, width: 1, dash: [4, 7], roughness: 0.7, seed: 3, boil, alpha: 0.75,
        });
      }
      if (state.phase === 'flight' && (state.flight?.returning || state.flight?.distance < 450)) {
        const recR = (state.world?.recoveryRadius || 270) * camScale;
        sketchCircle(ctx, hPos.x, hPos.y, recR, {
          color: INK.blue, width: 1.1, dash: [6, 5], roughness: 0.8, seed: 4, boil, alpha: 0.45,
        });
      }
    }

    // 4. Flight trail (actual past path)
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const a = toScreen(trail[i - 1].x, trail[i - 1].y);
        const b = toScreen(trail[i].x, trail[i].y);
        const alpha = (i / trail.length) * 0.42;
        sketchLine(ctx, a.x, a.y, b.x, b.y, {
          color: INK.graphiteSoft, width: 1.2, roughness: 0.35, seed: i * 5, boil, alpha,
        });
      }
    }

    // 5. Coast trajectory prediction (red-pencil dashed + impact X)
    const trajectory = state.flight?.trajectory || [];
    if (state.phase === 'flight' && trajectory.length > 1) {
      const pts = trajectory.map(p => toScreen(p.x, p.y));
      sketchPolyline(ctx, pts, {
        color: INK.red, width: 1.35, dash: [6, 6], roughness: 0.45, seed: 77, boil, alpha: 0.78,
      });
      const last = trajectory.at(-1);
      const hitsBody = bodies.some(b => Math.hypot(last.x - b.x, last.y - b.y) <= b.radius + 9);
      if (hitsBody) {
        const ep = pts.at(-1);
        sketchLine(ctx, ep.x - 5, ep.y - 5, ep.x + 5, ep.y + 5, { color: INK.red, width: 1.8, seed: 78, boil });
        sketchLine(ctx, ep.x - 5, ep.y + 5, ep.x + 5, ep.y - 5, { color: INK.red, width: 1.8, seed: 79, boil });
      }
    }

    // 6. Asteroids
    const target = state.target;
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
        ? 'rgba(45, 104, 158, 0.07)'
        : rock.resource === 'crystal'
          ? 'rgba(122, 90, 158, 0.08)'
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

      // Small inner sketch crack lines
      if (rr > 9 && !depleted) {
        sketchLine(ctx, rp.x - rr * 0.35, rp.y - rr * 0.25, rp.x + rr * 0.2, rp.y + rr * 0.15, {
          color: accent, width: 0.85, roughness: 0.4, seed: i * 19 + 2, boil, alpha: 0.5,
        });
      }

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

    // 7. Guide line to selected/nearest asteroid & mining reach ring
    if (state.phase === 'flight' && ship && target && ship.status !== 'crashed') {
      const sp = toScreen(ship.x, ship.y);
      const tp = toScreen(target.x, target.y);
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
      const inRange = dist <= (target.radius || 30) + (state.world?.miningReach || 100);
      sketchLine(ctx, sp.x, sp.y, tp.x, tp.y, {
        color: inRange ? INK.green : INK.blue,
        width: 1,
        dash: [3, 6],
        roughness: 0.4,
        seed: 55,
        boil,
        alpha: 0.52,
      });
      if (inRange) {
        const reachR = ((target.radius || 30) + (state.world?.miningReach || 100)) * camScale;
        sketchCircle(ctx, tp.x, tp.y, reachR, {
          color: INK.green, width: 1.1, dash: [5, 5], roughness: 0.7, seed: 56, boil, alpha: 0.55,
        });
      }
    }

    // 8. Bodies (Home & Moon) + Launchpad gantry & ground crew
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      const bp = toScreen(body.x, body.y);
      const br = Math.max(4, body.radius * camScale);
      const isHome = body.id === 'home';

      sketchCircle(ctx, bp.x, bp.y, br, {
        color: INK.graphite,
        fill: INK.paper,
        width: 1.75,
        roughness: 1.1,
        seed: isHome ? 201 : 202,
        boil,
        passes: 2,
      });

      sketchHatchCircle(ctx, bp.x, bp.y, br, {
        spacing: Math.max(4.5, Math.min(9, br * 0.085)),
        color: INK.graphiteSoft,
        alpha: 0.28,
        crescent: true,
        seed: isHome ? 211 : 212,
        boil,
      });

      // Inner surface doodles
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

      // Home launchpad gantry tower, pedestal & waving ground crew at top of Home
      if (isHome && br > 36) {
        const pad = toScreen(0, -body.radius);
        const gantryScale = Math.max(0.55, Math.min(1.15, camScale));
        const gx = pad.x - 18 * gantryScale;
        const gy = pad.y;
        const gh = 48 * gantryScale;
        // Launchpad pedestal connecting surface up to docked ship aft base
        if (state.phase === 'hangar') {
          const shipBase = toScreen(0, -172);
          sketchLine(ctx, pad.x - 10 * gantryScale, pad.y, pad.x - 6 * gantryScale, shipBase.y, { color: INK.graphiteSoft, width: 1.25, seed: 228, boil });
          sketchLine(ctx, pad.x + 10 * gantryScale, pad.y, pad.x + 6 * gantryScale, shipBase.y, { color: INK.graphiteSoft, width: 1.25, seed: 229, boil });
          sketchLine(ctx, pad.x - 8 * gantryScale, shipBase.y, pad.x + 8 * gantryScale, shipBase.y, { color: INK.graphite, width: 1.4, seed: 227, boil });
        }
        // Gantry frame
        sketchLine(ctx, gx - 5 * gantryScale, gy, gx - 3 * gantryScale, gy - gh, { color: INK.graphiteSoft, width: 1.2, seed: 230, boil });
        sketchLine(ctx, gx + 4 * gantryScale, gy, gx + 2 * gantryScale, gy - gh, { color: INK.graphiteSoft, width: 1.2, seed: 231, boil });
        sketchLine(ctx, gx - 4 * gantryScale, gy - gh * 0.65, gx + 10 * gantryScale, gy - gh * 0.65, { color: INK.guide, width: 1, seed: 232, boil });
        sketchLine(ctx, gx - 3 * gantryScale, gy - gh, gx + 6 * gantryScale, gy - gh, { color: INK.graphiteSoft, width: 1.1, seed: 233, boil });
        // Waving stick-figure ground crew when docked or near pad
        if (state.phase === 'hangar' || camScale > 0.45) {
          sketchStickFigure(ctx, pad.x + 22 * gantryScale, pad.y + 1, gantryScale * 0.9, 'wave', boil);
        }
      }

      drawSmartLabel(
        bp.x,
        bp.y,
        br,
        body.name || (isHome ? '母星' : '卫星'),
        `${isHome ? 'HOME' : 'MOON'} · R ${Math.round(body.radius)} m`,
        isHome ? 241 : 242,
        boil
      );
    }

    // 9. Frozen separated booster debris
    for (let i = 0; i < (state.debris || []).length; i++) {
      const piece = state.debris[i];
      const dp = toScreen(piece.x, piece.y);
      ctx.save();
      ctx.translate(dp.x, dp.y);
      ctx.rotate(piece.angle || 0);
      sketchPolygon(ctx, [
        { x: -7, y: -4 }, { x: 4, y: -4 }, { x: 4, y: 4 }, { x: -7, y: 4 },
      ], { color: INK.guide, fill: INK.paper, width: 1.2, seed: 300 + i, boil });
      ctx.restore();
    }

    // 10. Doodle particles (exhaust smoke, launch clouds, mining sparks)
    for (const p of particles) {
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

    // 11. Ship + landed astronaut flag
    if (ship) {
      const sp = toScreen(ship.x, ship.y);
      const shipScale = Math.max(0.95, Math.min(1.5, 0.72 + camScale * 0.55));
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(ship.angle || 0);
      drawShipSketch(ctx, state.loadout, {
        thrusting: ship.thrusting,
        appliedThrottle: ship.appliedThrottle,
        status: ship.status,
        separated: state.flight?.separated,
        boil,
        scale: shipScale,
      });
      ctx.restore();

      // Stick-figure astronaut planting flag when landed
      if (ship.status === 'landed' && ship.landedBodyId) {
        const upAngle = state.flight?.landingAngle ?? -Math.PI / 2;
        const tangentX = -Math.sin(upAngle);
        const tangentY = Math.cos(upAngle);
        const body = bodies.find(b => b.id === ship.landedBodyId);
        if (body) {
          const fx = body.x + Math.cos(upAngle) * body.radius + tangentX * 16;
          const fy = body.y + Math.sin(upAngle) * body.radius + tangentY * 16;
          const fp = toScreen(fx, fy);
          ctx.save();
          ctx.translate(fp.x, fp.y);
          ctx.rotate(upAngle + Math.PI / 2);
          sketchStickFigure(ctx, 0, 0, Math.max(0.7, shipScale * 0.75), 'flag', boil);
          ctx.restore();
        }
      }

      // Subtle ship label
      if (state.phase === 'flight' || camScale < 0.7) {
        ctx.save();
        ctx.fillStyle = ship.status === 'crashed' ? INK.red : INK.graphiteSoft;
        ctx.font = `600 10px ${FONT_MONO}`;
        ctx.textAlign = 'left';
        ctx.fillText('SCAVENGER 01', sp.x + 22, sp.y - 16);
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

    // 13. Bottom-center subtle pencil scale bar
    const targetPixels = 110;
    const rawMetres = targetPixels / Math.max(0.05, camScale);
    const pow = 10 ** Math.floor(Math.log10(rawMetres));
    const scaleMetres = ([5, 2, 1].find(n => n * pow <= rawMetres) || 1) * pow;
    const barW = scaleMetres * camScale;
    const barX = width * 0.5 - barW * 0.5;
    const barY = height - (width < 700 ? 208 : 24);
    if (barY > 100) {
      sketchPolyline(ctx, [
        { x: barX, y: barY - 4 },
        { x: barX, y: barY },
        { x: barX + barW, y: barY },
        { x: barX + barW, y: barY - 4 },
      ], { color: INK.guide, width: 1, roughness: 0.35, seed: 400, boil, alpha: 0.75 });
      ctx.save();
      ctx.fillStyle = INK.guide;
      ctx.font = `10px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(scaleMetres >= 1000 ? `${(scaleMetres / 1000).toFixed(1)} km` : `${scaleMetres} m`, width * 0.5, barY + 13);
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
    getMode: () => mode,
    setMode(next) {
      mode = next === 'overview' ? 'overview' : 'auto';
      panX = 0; panY = 0; userZoom = 1;
    },
    zoomBy(factor) {
      userZoom = Math.max(0.28, Math.min(4, userZoom * factor));
    },
    resetView() {
      panX = 0; panY = 0; userZoom = 1;
    },
    destroy() {
      ro?.disconnect();
    },
  };
}
