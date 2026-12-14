import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';

function storage() {
  const data = {};
  return { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
}
function advance(game, seconds, input = {}) {
  for (let i = 0; i < Math.ceil(seconds * 10); i++) game.tick(0.1, input);
}

test('launchpad liftoff, climb past 1 km, landing, recovery, claim, research and equip', () => {
  const save = storage();
  const game = createGame({ storage: save });
  assert.ok(game.getStats().twr > 1.2);
  assert.equal(game.launch().ok, true);
  assert.equal(game.state.ship.status, 'landed');

  // Burn upward to climb past 1,000 m
  advance(game, 22, { thrust: 1 });
  assert.equal(game.state.ship.status, 'flying');
  assert.ok(game.state.stats.maxAltitude >= 1000);

  // Deploy chute below 5 km and coast down to safe landing
  Object.assign(game.state.ship, { x: 0, y: -60180, vx: 0, vy: 80, fuel: 0 });
  assert.equal(game.deployChute().ok, true);
  advance(game, 40);
  assert.equal(game.state.ship.status, 'landed');
  assert.equal(game.collect().ok, true);
  assert.equal(game.getStats().cargoUsed, 8);
  assert.equal(game.recover().ok, true);
  assert.equal(game.state.phase, 'hangar');
  assert.equal(game.state.stats.recovered, 8);

  assert.equal(game.claimMission('first-flight').ok, true);
  assert.equal(game.claimMission('first-ore').ok, true);
  assert.equal(game.research('mining').ok, true);
  assert.equal(game.equip('tool', 'laser').ok, true);

  const restored = createGame({ storage: save });
  assert.equal(restored.state.loadout.tool, 'laser');
  assert.equal(restored.state.stats.recovered, 8);
});

test('staging separation sheds booster mass and spawns dynamic ballistic debris', () => {
  const game = createGame({ storage: null });
  game.state.science = 50;
  assert.equal(game.research('staging').ok, true);
  game.launch();
  const withBoosterMass = game.getStats().mass;
  advance(game, 6, { thrust: 1 });
  assert.equal(game.separate().ok, true);
  assert.ok(game.getStats().mass < withBoosterMass);
  assert.equal(game.state.debris.length, 1);
  const d0 = { ...game.state.debris[0] };
  advance(game, 1);
  assert.notEqual(game.state.debris[0]?.y, d0.y);
});
