import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, PHYSICS } from '../src/game.js';

const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
const wrapped = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
function advance(game, seconds, input = {}, step = .1) {
  for (let t = 0; t < seconds - 1e-9; t += step) game.tick(Math.min(step, seconds - t), input);
}
function flying() {
  const game = createGame({ storage: null }); game.launch();
  // Stay clear of surfaces so attitude tests don't accidentally test landing.
  Object.assign(game.state.ship, { x: 4000, y: 0, vx: 0, vy: 0, angle: 0 });
  return game;
}
function memoryStorage() {
  let data;
  return { getItem: () => data, setItem: (_key, value) => { data = value; },
    get json() { return JSON.parse(data); }, set json(value) { data = JSON.stringify(value); } };
}

test('persistent fractional throttle burns until cut; explicit legacy thrust overrides for one tick', () => {
  const game = flying();
  assert.equal(game.setThrottle(.25).ok, true);
  advance(game, 2);
  near(game.state.ship.fuel, 100 - .25 * PHYSICS.fuelRate * 2);
  near(game.state.ship.appliedThrottle, .25);
  assert.equal(game.state.ship.thrusting, true);
  assert.ok(game.state.ship.vx > 0);
  game.tick(.1, { thrust: 1 });
  near(game.state.ship.throttle, .25); near(game.state.ship.appliedThrottle, 1);
  const fuel = game.state.ship.fuel;
  game.tick(.1, { thrust: 0 }); near(game.state.ship.fuel, fuel);
  game.tick(.1); near(game.state.ship.fuel, fuel - .25 * PHYSICS.fuelRate * .1);
  game.setThrottle(0); game.tick(.1);
  assert.equal(game.state.ship.appliedThrottle, 0); assert.equal(game.state.ship.thrusting, false);
});

test('finite wheel torque integrates attitude and conserves angular momentum with SAS off', () => {
  const game = flying(); game.setSAS(false);
  const alpha = game.getStats().angularAcceleration;
  advance(game, .5, { turn: 1 });
  near(game.state.ship.angularVelocity, alpha * .5);
  near(game.state.ship.angle, .5 * alpha * .5 ** 2);
  const omega = game.state.ship.angularVelocity, angle = game.state.ship.angle;
  const momentum = game.getStats().angularMomentum;
  advance(game, 1);
  near(game.state.ship.angularVelocity, omega);
  near(game.state.ship.angle, wrapped(angle + omega));
  near(game.getStats().angularMomentum, momentum); near(game.state.ship.fuel, 100);
  advance(game, .5, { turn: -1 }); near(game.state.ship.angularVelocity, 0);
  advance(game, 1, { turn: 1 });
  near(game.state.ship.angularVelocity, alpha);
  assert.ok(game.state.ship.angularVelocity > PHYSICS.guidanceTurnRate); // no manual rate cap
});

test('SAS applies bounded counter torque without snapping angle or velocity and holds no heading', () => {
  const game = flying(); game.setSAS(false);
  advance(game, .5, { turn: 1 });
  const initialAngle = game.state.ship.angle, initialRate = game.state.ship.angularVelocity;
  game.setSAS(true);
  near(game.state.ship.angularVelocity, initialRate); near(game.state.ship.angle, initialAngle);
  game.tick(.1);
  near(game.state.ship.angularVelocity, initialRate - game.getStats().angularAcceleration * .1);
  assert.ok(game.state.ship.angle > initialAngle);
  advance(game, .8);
  near(game.state.ship.angularVelocity, 0);
  const stoppedAngle = game.state.ship.angle;
  advance(game, 1); near(game.state.ship.angle, stoppedAngle);
  assert.ok(stoppedAngle > initialAngle); near(game.state.ship.fuel, 100);
});

test('larger mass has greater rotational inertia under the same wheel torque', () => {
  const light = flying(), heavy = flying();
  heavy.state.ship.cargo.iron = 30;
  assert.ok(heavy.getStats().momentOfInertia > light.getStats().momentOfInertia);
  for (const game of [light, heavy]) { game.setSAS(false); advance(game, .5, { turn: 1 }); }
  assert.ok(heavy.state.ship.angularVelocity < light.state.ship.angularVelocity);
  near(light.getStats().angularMomentum, PHYSICS.attitudeTorque * .5);
  near(heavy.getStats().angularMomentum, PHYSICS.attitudeTorque * .5);
});

test('throttle and torque produce equivalent motion at 10Hz and 60Hz', () => {
  const a = flying(), b = flying();
  for (const game of [a, b]) { game.setThrottle(.4); game.setSAS(false); }
  advance(a, 2, { turn: .2 }); advance(b, 2, { turn: .2 }, 1 / 60);
  for (const key of ['x', 'y', 'vx', 'vy', 'fuel', 'angle', 'angularVelocity']) near(a.state.ship[key], b.state.ship[key]);
  for (const game of [a, b]) game.setSAS(true);
  advance(a, 1); advance(b, 1, {}, 1 / 60);
  for (const key of ['x', 'y', 'vx', 'vy', 'fuel', 'angle', 'angularVelocity']) near(a.state.ship[key], b.state.ship[key]);
});

test('a nearly empty tank supplies only its remaining impulse; wheels still work without fuel', () => {
  const burn = flying(), coast = flying();
  for (const game of [burn, coast]) game.state.ship.fuel = .01;
  burn.setThrottle(1);
  const expectedImpulse = burn.getStats().acceleration * .01 / PHYSICS.fuelRate;
  advance(burn, 1); advance(coast, 1);
  near(burn.state.ship.fuel, 0); near(burn.state.ship.appliedThrottle, 0);
  near(burn.state.ship.vx - coast.state.ship.vx, expectedImpulse, 1e-6);
  const fuelEmpty = flying(), unpowered = flying();
  for (const game of [fuelEmpty, unpowered]) game.state.ship.fuel = 0;
  fuelEmpty.setThrottle(1); fuelEmpty.setSAS(false);
  advance(fuelEmpty, 1, { turn: 1 }); advance(unpowered, 1);
  assert.ok(fuelEmpty.state.ship.angularVelocity > 0);
  for (const key of ['x', 'y', 'vx', 'vy']) near(fuelEmpty.state.ship[key], unpowered.state.ship[key]);
});

test('brake and return clear stale throttle, and manual controls safely cancel guidance', () => {
  const game = flying(); game.setThrottle(.75);
  game.tick(.1, { brake: true });
  near(game.state.ship.throttle, 0); game.tick(.1); near(game.state.ship.appliedThrottle, 0);
  game.setThrottle(.75); assert.equal(game.returnHome().ok, true);
  near(game.state.ship.throttle, 0); game.cancelReturn(); game.tick(.1);
  near(game.state.ship.appliedThrottle, 0);
  game.returnHome(); game.setThrottle(.2); assert.equal(game.state.flight.returning, false);
  game.returnHome(); game.tick(.1, { turn: 1 }); assert.equal(game.state.flight.returning, false);
  // Retrograde pointing and auto guidance must obey the wheel's torque limit.
  for (const brake of [true, false]) {
    Object.assign(game.state.ship, { angle: 0, angularVelocity: 0, vx: 100, vy: 0 });
    if (!brake) game.returnHome();
    game.tick(PHYSICS.step, { brake });
    assert.ok(Math.abs(game.state.ship.angularVelocity) <= game.getStats().angularAcceleration * PHYSICS.step + 1e-8);
  }
});

test('commands reject malformed controls and clamp finite normalized throttle', () => {
  const game = flying();
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, '0.5']) assert.equal(game.setThrottle(bad).ok, false);
  game.setThrottle(5); near(game.state.ship.throttle, 1);
  game.setThrottle(-5); near(game.state.ship.throttle, 0);
  assert.equal(game.setSAS('false').ok, false); assert.equal(game.state.ship.sas, true);
  game.tick(.1, { thrust: Infinity, turn: NaN });
  near(game.state.ship.appliedThrottle, 0); near(game.state.ship.angularVelocity, 0);
  assert.ok(Number.isFinite(game.state.ship.x));
});

test('v3 controls round-trip and v2 migration preserves flight/economy with a safely cut throttle', () => {
  const storage = memoryStorage(), game = createGame({ storage }); game.launch();
  game.setThrottle(.3); game.setSAS(false); game.tick(.1, { turn: 1 }); game.save();
  const restored = createGame({ storage });
  assert.equal(restored.state.version, 3); near(restored.state.ship.throttle, .3);
  assert.equal(restored.state.ship.sas, false); near(restored.state.ship.angularVelocity, game.state.ship.angularVelocity);
  near(restored.state.ship.appliedThrottle, .3);
  const legacy = storage.json; legacy.version = 2;
  for (const key of ['throttle', 'appliedThrottle', 'angularVelocity', 'sas']) delete legacy.ship[key];
  storage.json = legacy;
  const migrated = createGame({ storage });
  assert.equal(migrated.state.version, 3); assert.equal(migrated.state.phase, 'flight');
  assert.equal(migrated.state.stats.launches, 1); near(migrated.state.ship.x, game.state.ship.x);
  near(migrated.state.ship.fuel, game.state.ship.fuel); near(migrated.state.world.time, game.state.world.time);
  near(migrated.state.ship.throttle, 0); near(migrated.state.ship.angularVelocity, 0); assert.equal(migrated.state.ship.sas, true);
  migrated.save(); assert.equal(storage.json.version, 3);
  const valid = storage.json;
  for (const corrupt of [{ throttle: 2 }, { angularVelocity: null }, { sas: 'true' }, { appliedThrottle: -1 }]) {
    storage.json = { ...valid, ship: { ...valid.ship, ...corrupt } };
    const reset = createGame({ storage });
    assert.equal(reset.state.phase, 'hangar'); assert.equal(reset.state.stats.launches, 0);
  }
});

test('recovery, rescue, relaunch and touchdown clear engine settings and angular rate', () => {
  const game = createGame({ storage: null }); game.launch();
  game.setThrottle(.8); game.tick(.01, { turn: 1 }); assert.equal(game.recover().ok, true);
  for (const key of ['throttle', 'appliedThrottle', 'angularVelocity']) near(game.state.ship[key], 0);
  game.launch(); game.setThrottle(.8); game.tick(.01, { turn: 1 }); game.rescue();
  for (const key of ['throttle', 'appliedThrottle', 'angularVelocity']) near(game.state.ship[key], 0);
  game.launch(); near(game.state.ship.throttle, 0); near(game.state.ship.angularVelocity, 0);
  Object.assign(game.state.ship, { x: 0, y: -167, vx: 0, vy: 10, throttle: .05, angularVelocity: .1 });
  advance(game, .2);
  assert.equal(game.state.ship.status, 'landed');
  for (const key of ['throttle', 'appliedThrottle', 'angularVelocity']) near(game.state.ship[key], 0);
});

test('retrograde brake uses reference-body relative velocity near moving moon', () => {
  const game = createGame({ storage: null }); game.launch();
  const moon = game.state.world.bodies.find(b => b.id === 'moon');
  Object.assign(game.state.ship, { x: moon.x + 80, y: moon.y, vx: moon.vx + 15, vy: moon.vy, angle: Math.PI });
  const initialRel = Math.hypot(game.state.ship.vx - moon.vx, game.state.ship.vy - moon.vy);
  advance(game, .8, { brake: true });
  const currentMoon = game.state.world.bodies.find(b => b.id === 'moon');
  const finalRel = Math.hypot(game.state.ship.vx - currentMoon.vx, game.state.ship.vy - currentMoon.vy);
  assert.ok(finalRel < initialRel - 5, `expected Moon-relative speed to drop: ${initialRel} -> ${finalRel}`);
});

test('silent setThrottle updates throttle and cancels return without flooding log', () => {
  const game = flying();
  game.returnHome();
  const logCountBefore = game.state.log.length;
  const res = game.setThrottle(.55, { silent: true });
  assert.equal(res.ok, true);
  near(game.state.ship.throttle, .55);
  assert.equal(game.state.flight.returning, false);
  assert.equal(game.state.log.length, logCountBefore);
});
