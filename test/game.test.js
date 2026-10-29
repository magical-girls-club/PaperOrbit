import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';

function storage(){let data={};return {getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=v}}}
function advance(game, seconds, input={}){for(let i=0;i<Math.ceil(seconds*10);i++)game.tick(.1,input)}
test('launch, approach, collect, return, claim and research',()=>{
 const save=storage(), game=createGame({storage:save});
 assert.equal(game.launch().ok,true);
 assert.equal(game.collect().ok,false);
 advance(game,4,{thrust:1});
 assert.equal(game.getNearestAsteroid().inRange,true);
 assert.equal(game.collect().ok,true);
 assert.equal(game.getStats().cargoUsed,8);
 assert.equal(game.returnHome().ok,true);
 advance(game,30);
 assert.equal(game.state.phase,'hangar');
 assert.equal(game.state.stats.recovered,8);
 assert.equal(game.claimMission('first-flight').ok,true);
 assert.equal(game.claimMission('first-ore').ok,true);
 assert.equal(game.research('mining').ok,true);
 assert.equal(game.equip('tool','laser').ok,true);
 const restored=createGame({storage:save});
 assert.equal(restored.state.loadout.tool,'laser');
 assert.equal(restored.state.stats.recovered,8);
});
test('controls, range guards and frozen separation',()=>{
 const game=createGame({storage:null});
 assert.equal(game.equip('engine','ion').ok,false);
 game.launch(); let angle=game.state.ship.angle;
 advance(game, .5, {turn:1}); assert.notEqual(game.state.ship.angle,angle);
 assert.equal(game.recover().ok,true); // launch point is within the recovery zone
 assert.equal(game.claimMission('first-flight').ok,true);
 // Earn enough science through an actual mining trip to unlock staging.
 game.launch();advance(game,4,{thrust:1});assert.equal(game.collect().ok,true);game.returnHome();advance(game,30);
 game.claimMission('first-ore');
 // 5 + 20 + 4 recovery science is 29; another mining trip supplies the rest.
 game.launch();advance(game,4,{thrust:1});game.collect();game.returnHome();advance(game,30);
 assert.equal(game.research('staging').ok,true);
 game.launch();assert.equal(game.separate().ok,true);
 const debris=JSON.stringify(game.state.debris);advance(game,4,{thrust:1});assert.equal(JSON.stringify(game.state.debris),debris);
});
