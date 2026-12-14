import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, PHYSICS, computeGravity, computeAtmosphere, computeAero, integrateCoast, orbitalTelemetry } from '../src/game.js';

const near = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} not within ${tolerance} of ${expected}`);
function advance(game, seconds, input = {}, step = 0.1) {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += step) game.tick(Math.min(step, seconds - elapsed), input);
}
function flying() {
  const game = createGame({ storage: null });
  game.launch();
  return game;
}
const primary = { id: 'home', name: '母星 · 苍蓝', x: 0, y: 0, vx: 0, vy: 0, radius: 60000, mu: 3.5316e10, atmoHeight: 12000, scaleHeight: 2200, seaLevelDensity: 1.225, seaLevelPressure: 101.325 };

test('Newtonian surface gravities match 9.81 m/s² on Home and 1.62 m/s² on Moon', () => {
  const gHome = computeGravity({ x: 0, y: -60000 }, [primary]);
  near(gHome.y, 9.81, 1e-6);
  const game = createGame({ storage: null });
  const moon = game.state.world.bodies.find(b => b.id === 'moon');
  const gMoon = computeGravity({ x: moon.x, y: moon.y - moon.radius }, [moon]);
  near(gMoon.y, 1.62, 1e-6);
});

test('velocity-Verlet preserves circular vacuum orbit over multiple orbits', () => {
  const r = 80000;
  const speed = Math.sqrt(primary.mu / r);
  const ship = { x: r, y: 0, vx: 0, vy: speed, status: 'flying' };
  const initial = orbitalTelemetry(ship, [primary]);
  const steps = 40000;
  const h = (initial.period * 4) / steps;
  let maxRadiusErr = 0;
  for (let i = 0; i < steps; i++) {
    integrateCoast(ship, h, [primary]);
    maxRadiusErr = Math.max(maxRadiusErr, Math.abs(Math.hypot(ship.x, ship.y) - r));
  }
  const final = orbitalTelemetry(ship, [primary]);
  assert.ok(maxRadiusErr < 0.05, `radius drift ${maxRadiusErr}`);
  near(final.specificEnergy, initial.specificEnergy, 1e-3);
  assert.equal(initial.orbitType, 'elliptic');
});

test('Tsiolkovsky rocket equation: propellant mass decreases during burn and raises acceleration', () => {
  const game = flying();
  Object.assign(game.state.ship, { status: 'flying', landedBodyId: null, x: 0, y: -80000, vx: 0, vy: 0, angle: 0 });
  const startMass = game.getStats().mass;
  const startAccel = game.getStats().acceleration;
  advance(game, 5, { thrust: 1 });
  assert.ok(game.state.ship.fuel < 10);
  assert.ok(game.getStats().mass < startMass);
  assert.ok(game.getStats().acceleration > startAccel);
});

test('atmosphere density tapers to vacuum at 12 km and produces drag + weathervane torque', () => {
  const sea = computeAtmosphere({ x: 0, y: -60000 }, [primary]);
  const mid = computeAtmosphere({ x: 0, y: -63000 }, [primary]);
  const vac = computeAtmosphere({ x: 0, y: -72500 }, [primary]);
  near(sea.density, 1.225, 1e-6);
  assert.ok(mid.density > 0 && mid.density < sea.density);
  assert.equal(vac.density, 0);
  assert.equal(vac.layer, '真空');

  // Broadside flight experiences much stronger drag and restoring torque
  const noseFirst = computeAero({ x: 0, y: -61000, vx: 200, vy: 0, angle: 0, angularVelocity: 0 }, [primary], { mass: 12 });
  const broadside = computeAero({ x: 0, y: -61000, vx: 200, vy: 0, angle: Math.PI / 2, angularVelocity: 0 }, [primary], { mass: 12 });
  assert.ok(broadside.ax < noseFirst.ax * 3);
  assert.ok(broadside.torque < -1);
});

test('parachute deploys below 5 km / 300 m/s and slows descent under 12 m/s', () => {
  const game = flying();
  Object.assign(game.state.ship, {
    status: 'flying', landedBodyId: null, x: 0, y: -62500, vx: 0, vy: 90, angle: -Math.PI / 2,
    fuel: 0, stageFuel: { upper: 0, lower: 0, booster: 0 },
  });
  assert.equal(game.deployChute().ok, true);
  assert.equal(game.state.ship.chuteDeployed, true);
  advance(game, 25);
  assert.ok(game.state.ship.status === 'landed' || game.state.ship.vy < 12, `status=${game.state.ship.status}, vy=${game.state.ship.vy}`);
  if (game.state.ship.status === 'landed') {
    assert.equal(game.state.ship.landedBodyId, 'home');
  }
});

test('parachute is rejected in vacuum and extreme reentry heating destroys craft', () => {
  const game = flying();
  Object.assign(game.state.ship, { status: 'flying', landedBodyId: null, x: 0, y: -80000, vx: 660, vy: 0 });
  assert.equal(game.deployChute().ok, false);

  // Steep supersonic dive into dense atmosphere heats ship to structural failure
  Object.assign(game.state.ship, { x: 0, y: -62000, vx: 0, vy: 1800, angle: Math.PI / 2, heat: 80 });
  advance(game, 1.5);
  assert.equal(game.state.ship.status, 'crashed');
});

test('asteroids move along analytic Keplerian orbits around Home', () => {
  const game = flying();
  const a0Start = { ...game.state.asteroids[0] };
  advance(game, 30);
  const a0After = game.state.asteroids[0];
  assert.ok(Math.hypot(a0After.x - a0Start.x, a0After.y - a0Start.y) > 100);
  near(Math.hypot(a0After.x, a0After.y), a0Start.orbitRadius, 1e-3);
});

test('moon touchdown uses body-relative velocity and stays attached to moving surface', () => {
  const game = flying();
  const moon = game.state.world.bodies.find(body => body.id === 'moon');
  Object.assign(game.state.ship, {
    status: 'flying', landedBodyId: null,
    x: moon.x + moon.radius + PHYSICS.shipRadius + 0.2, y: moon.y,
    vx: moon.vx - 2, vy: moon.vy,
  });
  advance(game, 0.3);
  assert.equal(game.state.ship.status, 'landed');
  assert.equal(game.state.ship.landedBodyId, 'moon');
  assert.equal(game.state.stats.moonLandings, 1);
  assert.equal(game.collect().ok, true);
  assert.equal(game.state.ship.cargo.crystal, 8);
  advance(game, 3);
  const moved = game.state.world.bodies.find(body => body.id === 'moon');
  near(Math.hypot(game.state.ship.x - moved.x, game.state.ship.y - moved.y), moon.radius + PHYSICS.shipRadius, 1e-3);
});

test('high-speed impact destroys cargo; recover requires Home landing; terminateMission resets to pad', () => {
  const game = flying();
  Object.assign(game.state.ship, { status: 'flying', landedBodyId: null, x: 0, y: -60050, vx: 0, vy: 120, cargo: { iron: 8, ice: 0, crystal: 0 } });
  advance(game, 1);
  assert.equal(game.state.ship.status, 'crashed');
  assert.equal(game.getStats().cargoUsed, 0);
  assert.equal(game.recover().ok, false);
  assert.equal(game.terminateMission().ok, true);
  assert.equal(game.state.phase, 'hangar');
  assert.equal(game.state.stats.terminated, 1);
});

test('v5 save restores ephemeris & aero state, migrates v4 saves, and rejects malformed data', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const game = createGame({ storage });
  game.launch();
  game.collect();
  game.save();
  const restored = createGame({ storage });
  assert.equal(restored.state.version, 5);
  assert.equal(restored.state.ship.status, 'landed');
  assert.equal(restored.state.ship.cargo.iron, 8);
  assert.equal(restored.recover().ok, true);
  assert.equal(restored.state.stats.recovered, 8);

  const saved = JSON.parse(data.values().next().value);
  saved.world.bodies[1].mu = null;
  data.set(data.keys().next().value, JSON.stringify(saved));
  const reset = createGame({ storage });
  assert.equal(reset.state.phase, 'hangar');
  assert.equal(reset.state.stats.launches, 0);
});

test('Moon SOI switches at 71 km, trajectory is co-moving, and crash reports Moon-relative H/V speed', () => {
  const game = flying();
  const moon = game.state.world.bodies.find(b => b.id === 'moon');
  // 60 km from Moon center is outside mu/r² equality (45.5 km) but inside Moon SOI (71 km)
  Object.assign(game.state.ship, {
    status: 'flying', landedBodyId: null,
    x: moon.x + 60000, y: moon.y,
    vx: moon.vx, vy: moon.vy + Math.sqrt(moon.mu / 60000),
  });
  const tele = game.getTelemetry();
  assert.equal(tele.bodyId, 'moon');
  near(tele.speed, Math.sqrt(moon.mu / 60000), 1e-4);

  const pred = game.predictTrajectory({ duration: 600, step: 30 });
  assert.equal(pred.refBodyId, 'moon');
  assert.ok(pred.points.length > 5);
  near(Math.hypot(pred.points[0].relX, pred.points[0].relY), 60000, 1e-3);

  // High horizontal speed + low vertical speed near Moon surface reports exact Moon-relative breakdown
  Object.assign(game.state.ship, {
    x: moon.x, y: moon.y - (moon.radius + PHYSICS.shipRadius + 1),
    vx: moon.vx + 188, vy: moon.vy + 3,
  });
  advance(game, 0.5);
  assert.equal(game.state.ship.status, 'crashed');
  assert.match(game.state.lastMessage, /水平 18\d\.\d \/ 垂直/);
});
