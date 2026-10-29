import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, PHYSICS, computeGravity, integrateCoast, orbitalTelemetry } from '../src/game.js';

const near = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} not within ${tolerance} of ${expected}`);
function advance(game, seconds, input = {}, step = .1) {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += step) game.tick(Math.min(step, seconds - elapsed), input);
}
function flying() { const game = createGame({ storage: null }); game.launch(); return game; }
const primary = { id: 'home', name: 'test', x: 0, y: 0, vx: 0, vy: 0, radius: 160, mu: 70000 };

test('Newtonian acceleration has inverse-square strength and additive sources', () => {
  const a = computeGravity({ x: 200, y: 0 }, [primary]);
  const b = computeGravity({ x: 400, y: 0 }, [primary]);
  near(a.x / b.x, 4); near(a.y, 0);
  const sum = computeGravity({ x: 200, y: 0 }, [primary, { ...primary, y: 200 }]);
  assert.ok(sum.x < a.x); assert.ok(sum.y > 0);
});

test('velocity-Verlet preserves a circular coast over ten orbits', () => {
  const r = 400, speed = Math.sqrt(primary.mu / r);
  const ship = { x: r, y: 0, vx: 0, vy: speed, status: 'flying' };
  const initial = orbitalTelemetry(ship, [primary]);
  const steps = 100000, h = initial.period * 10 / steps;
  let largestRadiusError = 0;
  for (let i = 0; i < steps; i++) {
    integrateCoast(ship, h, [primary]);
    largestRadiusError = Math.max(largestRadiusError, Math.abs(Math.hypot(ship.x, ship.y) - r));
  }
  const final = orbitalTelemetry(ship, [primary]);
  assert.ok(largestRadiusError < .001);
  near(final.specificEnergy, initial.specificEnergy, 1e-7);
  near(ship.x * ship.vy - ship.y * ship.vx, r * speed, 1e-7);
  near(ship.x, r, .001); near(ship.y, 0, .01);
  near(initial.periapsis, 240); near(initial.apoapsis, 240);
  assert.equal(initial.orbitType, 'elliptic');
});

test('telemetry distinguishes surface-intersecting and escaping trajectories', () => {
  const low = orbitalTelemetry({ x: 200, y: 0, vx: 0, vy: 2, status: 'flying' }, [primary]);
  assert.equal(low.orbitType, 'suborbital'); assert.ok(low.periapsis < 0);
  const escape = orbitalTelemetry({ x: 400, y: 0, vx: 100, vy: 0, status: 'flying' }, [primary]);
  assert.equal(escape.orbitType, 'escape'); assert.equal(escape.apoapsis, null); assert.equal(escape.period, null);
});

test('same powered flight at 10Hz and 60Hz; fuel is finite and no drag/speed cap', () => {
  const a = flying(), b = flying();
  advance(a, 2, { thrust: 1, turn: .2 }); advance(b, 2, { thrust: 1, turn: .2 }, 1 / 60);
  for (const key of ['x', 'y', 'vx', 'vy', 'fuel', 'angle']) near(a.state.ship[key], b.state.ship[key], 1e-7);
  near(a.state.ship.fuel, 100 - PHYSICS.fuelRate * 2);
  Object.assign(a.state.ship, { x: 4000, y: 0, vx: 300, vy: 0, fuel: .1, angle: 0 });
  advance(a, 1, { thrust: 1 }); near(a.state.ship.fuel, 0); assert.ok(a.state.ship.vx > 300);
  const coast = flying(), brake = flying();
  for (const game of [coast, brake]) Object.assign(game.state.ship, { x: 4000, y: 0, vx: 300, vy: 0, fuel: 0 });
  advance(coast, 1); advance(brake, 1, { thrust: 1, brake: true });
  for (const key of ['x', 'y', 'vx', 'vy']) near(coast.state.ship[key], brake.state.ship[key]);
  assert.equal(brake.state.phase, 'flight'); assert.equal(brake.state.flight.returning, false);
  assert.equal(brake.returnHome().ok, false); assert.equal(brake.state.stats.rescues, 0);
});

test('home low-speed touchdown, sampling capacity/cooldown, and thrust liftoff', () => {
  const game = flying();
  Object.assign(game.state.ship, { x: 0, y: -167, vx: 0, vy: 2 });
  advance(game, .5);
  assert.equal(game.state.ship.status, 'landed'); assert.equal(game.state.ship.landedBodyId, 'home');
  near(Math.hypot(game.state.ship.x, game.state.ship.y), 166);
  assert.equal(game.getTelemetry().orbitType, 'surface');
  assert.equal(game.collect().ok, true); assert.equal(game.collect().ok, false);
  assert.equal(game.state.stats.surfaceSamples, 8); assert.equal(game.state.ship.cargo.iron, 8);
  for (let i = 0; i < 4; i++) { advance(game, .8); game.sampleSurface(); }
  assert.equal(game.getStats().cargoUsed, 30); assert.equal(game.sampleSurface().ok, false);
  advance(game, 1, { thrust: 1 });
  assert.equal(game.state.ship.status, 'flying'); assert.equal(game.state.ship.landedBodyId, null);
  assert.ok(game.state.ship.y < -166);
});

test('moon touchdown uses body-relative velocity and stays attached to moving surface', () => {
  const game = flying(); const moon = game.state.world.bodies.find(body => body.id === 'moon');
  Object.assign(game.state.ship, { x: moon.x + 61.2, y: moon.y, vx: moon.vx - 2, vy: moon.vy });
  advance(game, .3);
  assert.equal(game.state.ship.status, 'landed'); assert.equal(game.state.ship.landedBodyId, 'moon');
  assert.equal(game.state.stats.moonLandings, 1); assert.equal(game.collect().ok, true);
  assert.equal(game.state.ship.cargo.crystal, 8);
  advance(game, 3);
  const moved = game.state.world.bodies.find(body => body.id === 'moon');
  near(Math.hypot(game.state.ship.x - moved.x, game.state.ship.y - moved.y), 61);
  near(game.state.ship.vx, moved.vx); near(game.state.ship.vy, moved.vy);
  assert.ok(Math.abs(moved.y - moon.y) > 1);
});

test('high-speed impact destroys cargo; only explicit rescue restores hangar', () => {
  const game = flying();
  Object.assign(game.state.ship, { x: 0, y: -170, vx: 0, vy: 100, cargo: { iron: 8, ice: 0, crystal: 0 } });
  advance(game, .2);
  assert.equal(game.state.ship.status, 'crashed'); assert.equal(game.state.ship.hull, 0);
  assert.equal(game.getStats().cargoUsed, 0); assert.equal(game.state.phase, 'flight');
  assert.equal(game.recover().ok, false); assert.equal(game.collect().ok, false);
  advance(game, 2, { thrust: 1 }); assert.equal(game.state.ship.status, 'crashed');
  assert.equal(game.rescue().ok, true); assert.equal(game.state.phase, 'hangar');
  assert.equal(game.state.stats.recovered, 0); assert.equal(game.state.stats.rescues, 1);
});

test('gravity forecast matches actual unpowered flight and stops at a surface', () => {
  const game = flying(); Object.assign(game.state.ship, { x: 400, y: 0, vx: 0, vy: Math.sqrt(70000 / 400) });
  const forecast = game.predictTrajectory({ duration: 10, step: 1 });
  advance(game, 10);
  const end = forecast.at(-1);
  near(end.time, 10, 1e-6); near(game.state.ship.x, end.x, .001); near(game.state.ship.y, end.y, .001);
  Object.assign(game.state.ship, { x: 0, y: -180, vx: 0, vy: 20 });
  const impact = game.predictTrajectory({ duration: 20 });
  assert.ok(impact.at(-1).time < 1); assert.ok(Math.hypot(impact.at(-1).x, impact.at(-1).y) <= 166);
});

test('return autopilot consumes fuel; exhaustion leaves observable coast, never teleports', () => {
  const game = flying(); Object.assign(game.state.ship, { x: 3000, y: 0, vx: 80, vy: 0, fuel: .01, angle: Math.PI });
  assert.equal(game.returnHome().ok, true); advance(game, 1);
  assert.equal(game.state.ship.fuel, 0); assert.equal(game.state.phase, 'flight');
  assert.equal(game.state.flight.returning, false); assert.equal(game.state.flight.autopilot, 'fuel-exhausted');
  assert.ok(game.state.ship.x > 3000); assert.equal(game.state.stats.rescues, 0);
});

test('flight/surface saves restore ephemeris and reject incomplete physics data', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const game = createGame({ storage }); game.launch();
  Object.assign(game.state.ship, { x: 0, y: -167, vx: 0, vy: 2 });
  advance(game, .5); game.collect(); game.save();
  const restored = createGame({ storage });
  assert.equal(restored.state.ship.status, 'landed'); assert.equal(restored.state.ship.cargo.iron, 8);
  assert.equal(restored.state.stats.surfaceSamples, 8);
  near(restored.state.world.time, game.state.world.time);
  near(restored.state.world.bodies[1].x, game.state.world.bodies[1].x);
  assert.equal(restored.recover().ok, true); assert.equal(restored.state.stats.recovered, 8);
  const saved = JSON.parse(data.values().next().value); saved.world.bodies[1].mu = null;
  data.set(data.keys().next().value, JSON.stringify(saved));
  const reset = createGame({ storage });
  assert.equal(reset.state.phase, 'hangar'); assert.equal(reset.state.stats.launches, 0);
  assert.equal(reset.state.world.bodies[1].mu, 1800);
});

test('hangar delta-v reflects refilled launch tank; flight delta-v uses remaining fuel', () => {
  const game = createGame({ storage: null });
  const launchDeltaV = game.getStats().deltaV;
  game.launch(); advance(game, 4, { thrust: 1 });
  assert.ok(game.getStats().deltaV < launchDeltaV);
  game.collect(); game.returnHome(); advance(game, 30);
  assert.equal(game.state.phase, 'hangar'); assert.ok(game.state.ship.fuel < 100);
  near(game.getStats().deltaV, launchDeltaV);
  game.launch(); near(game.getStats().deltaV, launchDeltaV);
});
