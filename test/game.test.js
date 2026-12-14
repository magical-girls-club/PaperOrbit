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
  game.state.credits = 1200;
  assert.equal(game.research('staging').ok, true);
  assert.equal(game.equip('booster', 'b04').ok, true);
  game.launch();
  const withBoosterMass = game.getStats().mass;
  advance(game, 6, { thrust: 1 });
  assert.equal(game.separate().ok, true);
  assert.ok(game.getStats().mass < withBoosterMass);
  assert.equal(game.state.debris.length, 2);
  const d0 = { ...game.state.debris[0] };
  advance(game, 1);
  assert.notEqual(game.state.debris[0]?.y, d0.y);
});

test('multi-stage rocket supports stacked tanks, lower stage engine, and sequential separation', () => {
  const game = createGame({ storage: null });
  game.state.science = 100;
  game.state.credits = 2000;
  assert.equal(game.research('propulsion').ok, true);
  assert.equal(game.research('staging').ok, true);
  assert.equal(game.setTankStack('upper', 2).ok, true);
  assert.equal(game.equip('lowerEngine', 'atlas').ok, true);
  assert.equal(game.equip('lowerTank', 'extended').ok, true);
  assert.equal(game.setTankStack('lower', 2).ok, true);
  assert.equal(game.equip('booster', 'b08').ok, true);

  const stats = game.getStats();
  assert.equal(stats.upperTanks, 2);
  assert.equal(stats.lowerTanks, 2);
  assert.equal(stats.hasLowerStage, true);
  assert.equal(stats.boostersAttached, true);
  assert.equal(stats.stageMaxFuel.upper, 20);
  assert.equal(stats.stageMaxFuel.lower, 36);
  assert.equal(stats.stageMaxFuel.booster, 8);
  assert.ok(stats.deltaV > 4000, `expected high multi-stage dv, got ${stats.deltaV}`);

  game.launch();
  assert.equal(game.state.flight.activeStage, 'lower');
  assert.equal(game.state.flight.boostersAttached, true);
  advance(game, 4, { thrust: 1 });
  assert.ok(game.state.ship.stageFuel.booster < 8);
  assert.ok(game.state.ship.stageFuel.lower < 36);
  assert.equal(game.state.ship.stageFuel.upper, 20);

  // First separation drops boosters (2 debris)
  assert.equal(game.separate().ok, true);
  assert.equal(game.state.flight.boostersAttached, false);
  assert.equal(game.state.flight.activeStage, 'lower');
  assert.equal(game.state.debris.length, 2);

  // Second separation drops lower stage (1 more debris) and activates upper stage
  assert.equal(game.separate().ok, true);
  assert.equal(game.state.flight.activeStage, 'upper');
  assert.equal(game.state.debris.length, 3);
  assert.equal(game.state.ship.fuel, 20);
});

test('save/load reconciles cargo capacity and preserves mission stats', () => {
  const save = storage();
  const game = createGame({ storage: save });
  game.state.science = 50;
  game.state.credits = 1000;
  assert.equal(game.research('logistics').ok, true);
  assert.equal(game.equip('cargo', 'large').ok, true);
  assert.equal(game.state.ship.capacity, 65);
  game.state.stats.maxAltitude = 1500;
  assert.equal(game.saveSlot('slot1').ok, true);

  // Simulate a stale capacity mismatch in saved slot and reload
  const raw = JSON.parse(save.getItem('paper-orbit-slots-v4'));
  raw.slot1.state.ship.capacity = 30;
  save.setItem('paper-orbit-slots-v4', JSON.stringify(raw));

  assert.equal(game.loadSlot('slot1').ok, true);
  assert.equal(game.state.ship.capacity, 65);
  assert.equal(game.state.stats.maxAltitude, 1500);
});

test('multi-slot save/load isolation, delete, and JSON export/import round-trip', () => {
  const save = storage();
  const game = createGame({ storage: save });
  game.launch();
  advance(game, 12, { thrust: 1 });
  const savedY = game.state.ship.y;
  const savedFuel = game.state.ship.fuel;
  assert.equal(game.saveSlot('slot1').ok, true);

  const slots = game.listSaves();
  assert.equal(slots.find(s => s.id === 'slot1').empty, false);
  assert.equal(slots.find(s => s.id === 'slot2').empty, true);

  // Mutate / crash live game after saving
  Object.assign(game.state.ship, { status: 'crashed', fuel: 0, y: -60006 });
  assert.equal(game.loadSlot('slot1').ok, true);
  assert.equal(game.state.ship.status, 'flying');
  assert.ok(Math.abs(game.state.ship.y - savedY) < 1e-6);
  assert.ok(Math.abs(game.state.ship.fuel - savedFuel) < 1e-6);

  const exported = game.exportSave();
  assert.equal(game.importSave('{bad json').ok, false);
  assert.equal(game.state.ship.status, 'flying'); // untouched on invalid import

  game.terminateMission();
  assert.equal(game.state.phase, 'hangar');
  assert.equal(game.importSave(exported).ok, true);
  assert.equal(game.state.phase, 'flight');
  assert.ok(Math.abs(game.state.ship.y - savedY) < 1e-6);

  assert.equal(game.deleteSlot('slot1').ok, true);
  assert.equal(game.listSaves().find(s => s.id === 'slot1').empty, true);
});
