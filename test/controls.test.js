import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, PHYSICS } from '../src/game.js';

const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
function advance(game, seconds, input = {}, step = 0.1) {
  for (let t = 0; t < seconds - 1e-9; t += step) game.tick(Math.min(step, seconds - t), input);
}
function vacuumFlying() {
  const game = createGame({ storage: null });
  game.launch();
  Object.assign(game.state.ship, { status: 'flying', landedBodyId: null, x: 0, y: -90000, vx: 0, vy: 0, angle: 0 });
  return game;
}

test('persistent fractional throttle burns propellant mass; explicit thrust overrides for one tick', () => {
  const game = vacuumFlying();
  assert.equal(game.setThrottle(0.25).ok, true);
  advance(game, 2);
  assert.ok(game.state.ship.fuel < 10);
  near(game.state.ship.appliedThrottle, 0.25);
  assert.equal(game.state.ship.thrusting, true);
  assert.ok(game.state.ship.vx > 0);
  game.tick(0.1, { thrust: 1 });
  near(game.state.ship.throttle, 0.25);
  near(game.state.ship.appliedThrottle, 1);
  const fuel = game.state.ship.fuel;
  game.tick(0.1, { thrust: 0 });
  near(game.state.ship.fuel, fuel);
  game.setThrottle(0);
  game.tick(0.1);
  assert.equal(game.state.ship.appliedThrottle, 0);
  assert.equal(game.state.ship.thrusting, false);
});

test('finite wheel torque integrates attitude and conserves angular momentum in vacuum with SAS off', () => {
  const game = vacuumFlying();
  game.setSAS(false);
  const alpha = game.getStats().angularAcceleration;
  advance(game, 0.5, { turn: 1 });
  near(game.state.ship.angularVelocity, alpha * 0.5);
  const omega = game.state.ship.angularVelocity;
  const momentum = game.getStats().angularMomentum;
  advance(game, 1);
  near(game.state.ship.angularVelocity, omega);
  near(game.getStats().angularMomentum, momentum);
  near(game.state.ship.fuel, 10);
});

test('SAS damp, prograde, and retrograde modes track target attitude with finite torque', () => {
  const game = vacuumFlying();
  game.setSAS(false);
  advance(game, 0.5, { turn: 1 });
  const initialRate = game.state.ship.angularVelocity;
  game.setSAS(true);
  advance(game, 0.8);
  near(game.state.ship.angularVelocity, 0, 1e-4);
  assert.ok(initialRate > 0);

  Object.assign(game.state.ship, { vx: 0, vy: 200, angle: 0, angularVelocity: 0 });
  assert.equal(game.setSASMode('prograde').ok, true);
  advance(game, 4.5);
  near(game.state.ship.angle, Math.PI / 2, 0.08);

  assert.equal(game.setSASMode('retrograde').ok, true);
  advance(game, 7.0);
  near(game.state.ship.angle, -Math.PI / 2, 0.08);
});

test('retrograde brake uses reference-body relative velocity near moving moon', () => {
  const game = createGame({ storage: null });
  game.launch();
  const moon = game.state.world.bodies.find(b => b.id === 'moon');
  Object.assign(game.state.ship, {
    status: 'flying', landedBodyId: null,
    x: moon.x + 25000, y: moon.y,
    vx: moon.vx + 20, vy: moon.vy,
    angle: Math.PI,
  });
  const initialRel = Math.hypot(game.state.ship.vx - moon.vx, game.state.ship.vy - moon.vy);
  advance(game, 1.0, { brake: true });
  const currentMoon = game.state.world.bodies.find(b => b.id === 'moon');
  const finalRel = Math.hypot(game.state.ship.vx - currentMoon.vx, game.state.ship.vy - currentMoon.vy);
  assert.ok(finalRel < initialRel - 5, `expected Moon-relative speed drop: ${initialRel} -> ${finalRel}`);
});

test('silent setThrottle updates throttle without flooding log', () => {
  const game = vacuumFlying();
  const logCountBefore = game.state.log.length;
  const res = game.setThrottle(0.55, { silent: true });
  assert.equal(res.ok, true);
  near(game.state.ship.throttle, 0.55);
  assert.equal(game.state.log.length, logCountBefore);
});

test('commands reject malformed controls and clamp normalized throttle', () => {
  const game = vacuumFlying();
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, '0.5']) {
    assert.equal(game.setThrottle(bad).ok, false);
  }
  game.setThrottle(5);
  near(game.state.ship.throttle, 1);
  game.setThrottle(-5);
  near(game.state.ship.throttle, 0);
  assert.equal(game.setSAS('false').ok, false);
  assert.equal(game.setSASMode('invalid').ok, false);
});
