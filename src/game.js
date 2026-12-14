/**
 * Orbital Scavenger — deterministic compact Newtonian flight simulation.
 *
 * SCALE AND MODEL
 * Metres, seconds, tonnes, kN; +x right, +y down, angle 0 right/-PI/2 up.
 * Home is fixed at (0,0), μ=70000 m³/s², radius160m. Moon radius55m,
 * μ=1800, circles home at1100m using an analytic Kepler ephemeris. The ship
 * feels both inverse-square fields (restricted model: no primary recoil).
 * Velocity-Verlet uses <=1/120s substeps. There is no drag, velocity cap,
 * boundary force, or automatic rescue. Asteroids are static, non-colliding
 * resource sites; separated boosters remain deliberately frozen.
 * Tank mass includes a fixed propellant budget; mass does not decrease while
 * burning. Fuel is abstract units, spent at2.4/s at full throttle. Thrust/mass
 * gives m/s² directly (kN/t). Cargo adds .05t per unit. Separation is an
 * explicitly simplified20% performance bonus, not another controllable ship.
 *
 * API AND STATE
 * const game=createGame({storage,seed}); game.state is a live read-only-by-
 * convention snapshot. tick(dt,{thrust:0..1,turn:-1..1,brake,mine}) advances
 * up to1 simulation second per call; longer suspended-tab catch-up is dropped.
 * setThrottle(0..1) persists manual throttle; explicit tick thrust overrides it
 * for that tick only. Omit thrust to use the setting. ship.appliedThrottle is
 * actual fuel-limited output. turn applies finite reaction-wheel torque;
 * angularVelocity (rad/s) coasts with SAS off. setSAS(boolean) enables finite-
 * torque rate damping on release, not heading hold. Ideal electrically powered
 * wheels use no propellant. Approximate disc inertia depends on craft mass.
 * There is no angular drag or rate cap. Manual turn/thrust/brake cancels return.
 * Return guidance and brake share the same torque limits and CLEAR manual
 * throttle for safety: release/cancel does not revive a previous engine burn.
 * world.time is the persistent system clock, flight.time resets each launch.
 * world.bodies: {id,name,x,y,vx,vy,radius,mu,resource,samplesRemaining,...}.
 * ship.status: docked|flying|landed|crashed; ship.landedBodyId identifies a
 * contacted surface. phase remains hangar|flight, including landed/crashed.
 * Launch inserts at(0,-190), velocity(0,-10). Outward thrust lifts off from a
 * landed surface. Touchdown requires relative speed<=12m/s at radius+6m;
 * faster contact sets hull0/crashed and destroys cargo. collect()/E samples
 * asteroids in radius+100m reach, or the contacted surface while landed.
 * recover() requires home distance<=270m and speed<=12m/s; it settles cargo.
 * returnHome() is finite-thrust, finite-fuel guidance, with no obstacle
 * avoidance or guaranteed return. cancelReturn() restores manual controls.
 * brake is a rate-limited retrograde pointing assist plus real engine thrust;
 * with no fuel it cannot slow the ship. rescue() is the only teleport: an
 * explicit player assistance action returning to hangar and forfeiting cargo.
 *
 * getTelemetry()/flight.telemetry: {bodyId,bodyName,altitude,speed,radialSpeed,
 * tangentialSpeed,circularSpeed,escapeSpeed,specificEnergy,eccentricity,
 * periapsis,apoapsis,period,orbitType}. Reference is the strongest local gravity
 * source, or landed body. Peri/apoapsis are surface ALTITUDES (can be negative),
 * unbound apoapsis/period are null. Elements are instantaneous osculating
 * two-body estimates, not promises under the other body's perturbation.
 * orbitType: surface|suborbital|elliptic|escape|crashed.
 * predictTrajectory({duration=180,step=1.5}) returns{x,y,time} coast-only points
 * including an approximate contact endpoint. flight.trajectory caches this
 * every.5s. The forecast uses the same gravity/integrator at1/12s steps and
 * moving moon ephemeris. It does not include thrust or autopilot intentions.
 * getStats() keeps module/cargo fields and adds nominal constant-mass deltaV.
 * Commands return{ok,message}; subscribe(fn) emits discrete events only.
 * save()/reset(), equip(), launch(), research(), claimMission(), separate(),
 * getNearestAsteroid(), sampleSurface(), rescue() are public commands.
 * Version3 persists flight controls; valid Version2 migrates to throttle/rate0,
 * SAS enabled. Storage key stays stable. Older/malformed saves start fresh.
 * Launch/recovery/rescue clear throttle and angular rate.
 */

export const MODULES = {
  engine: [
    { id: 'sparrow', name: 'SPARROW / 麻雀', description: '轻巧可靠的起步引擎', mass: 12, thrust: 920, cost: 0 },
    { id: 'ion', name: 'ION-Ⅱ / 离子', description: '高效推进，更远的探索半径', mass: 9, thrust: 1260, cost: 280, requires: 'propulsion' },
    { id: 'atlas', name: 'ATLAS / 擎天', description: '高推力重型引擎', mass: 20, thrust: 1700, cost: 560, requires: 'propulsion' },
  ],
  tank: [
    { id: 'standard', name: 'T-100 / 标准燃料舱', description: '基础航行燃料', mass: 10, fuel: 100, cost: 0 },
    { id: 'extended', name: 'T-180 / 扩展燃料舱', description: '提升续航能力', mass: 17, fuel: 180, cost: 210, requires: 'propulsion' },
  ],
  cargo: [
    { id: 'small', name: 'C-30 / 轻型货舱', description: '30 单位矿物容量', mass: 8, capacity: 30, cost: 0 },
    { id: 'large', name: 'C-65 / 扩展货舱', description: '65 单位矿物容量', mass: 18, capacity: 65, cost: 240, requires: 'logistics' },
  ],
  tool: [
    { id: 'drill', name: 'D-01 / 采矿钻头', description: '每次采集 8 单位矿物', mass: 6, yield: 8, cost: 0 },
    { id: 'laser', name: 'L-02 / 激光采集器', description: '每次采集 15 单位矿物', mass: 8, yield: 15, cost: 320, requires: 'mining' },
  ],
};
export const RESEARCH = [
  { id: 'mining', name: '激光采矿', description: '解锁 L-02 激光采集器', cost: 15 },
  { id: 'propulsion', name: '高效推进', description: '解锁离子引擎、重型引擎与扩展燃料舱', cost: 20 },
  { id: 'logistics', name: '轨道物流', description: '解锁 65 单位扩展货舱', cost: 20 },
  { id: 'staging', name: '级间分离', description: '解锁助推级分离；分离级冻结于分离位置', cost: 30 },
];
export const MISSIONS = [
  { id: 'first-flight', name: '迈向星海', description: '完成首次发射', target: 1, metric: 'launches', credits: 100, science: 5 },
  { id: 'first-ore', name: '第一桶矿', description: '回收 8 单位矿物', target: 8, metric: 'recovered', credits: 180, science: 20 },
  { id: 'explorer', name: '深空探路者', description: '抵达距基地 1,000 米的位置', target: 1000, metric: 'maxDistance', credits: 220, science: 15 },
  { id: 'moon-landing', name: '宁静着陆', description: '在卫星低速着陆一次', target: 1, metric: 'moonLandings', credits: 350, science: 25 },
  { id: 'surface-sample', name: '地表地质学', description: '在行星或卫星采集 8 单位地表样本', target: 8, metric: 'surfaceSamples', credits: 180, science: 15 },
  { id: 'miner', name: '轨道矿工', description: '累计回收 40 单位矿物', target: 40, metric: 'recovered', credits: 300, science: 25 },
];
export const PHYSICS = Object.freeze({ step: 1 / 120, shipRadius: 6, landingSpeed: 12, recoverySpeed: 12, fuelRate: 2.4,
  attitudeTorque: 4665.6, guidanceTurnRate: 2.4 }); // kN·m; starter α=4.8 rad/s²
const SAVE_KEY = 'orbital-scavenger-save-v1';
const RESOURCE_VALUES = { iron: 8, ice: 10, crystal: 18 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a, b = { x: 0, y: 0 }) => Math.hypot(a.x - b.x, a.y - b.y);
const wrapAngle = value => Math.atan2(Math.sin(value), Math.cos(value));
const initialControls = () => ({ throttle: 0, appliedThrottle: 0, angularVelocity: 0, sas: true });
const controlValue = (value, min, max) => Number.isFinite(Number(value)) ? clamp(Number(value), min, max) : 0;

/** Analytic circular ephemeris: fixed primary, restricted three-body model. */
export function bodiesAtTime(bodies, time) {
  const primary = bodies.find(body => body.id === 'home');
  return bodies.map(body => {
    if (!body.orbitRadius || !primary) return { ...body };
    const rate = Math.sqrt(primary.mu / body.orbitRadius ** 3);
    const angle = body.orbitPhase + time * rate;
    return { ...body, x: primary.x + Math.cos(angle) * body.orbitRadius,
      y: primary.y + Math.sin(angle) * body.orbitRadius,
      vx: -Math.sin(angle) * body.orbitRadius * rate,
      vy: Math.cos(angle) * body.orbitRadius * rate };
  });
}

/** Exact inverse-square exterior gravity; μ m³/s², acceleration m/s². */
export function computeGravity(point, bodies) {
  let x = 0, y = 0;
  for (const body of bodies) {
    const dx = body.x - point.x, dy = body.y - point.y;
    // Interior contact is resolved separately. Avoid NaN at an invalid center.
    const r = Math.max(1, Math.hypot(dx, dy));
    x += body.mu * dx / r ** 3; y += body.mu * dy / r ** 3;
  }
  return { x, y };
}

/** Velocity-Verlet (kick/drift/kick), shared with the coast forecast. */
export function integrateCoast(ship, dt, bodies, futureBodies = bodies, force = { x: 0, y: 0 }) {
  const before = computeGravity(ship, bodies);
  ship.x += ship.vx * dt + .5 * (before.x + force.x) * dt * dt;
  ship.y += ship.vy * dt + .5 * (before.y + force.y) * dt * dt;
  const after = computeGravity(ship, futureBodies);
  ship.vx += .5 * (before.x + after.x + 2 * force.x) * dt;
  ship.vy += .5 * (before.y + after.y + 2 * force.y) * dt;
  return ship;
}

/** Osculating two-body elements; prediction also includes the other body.
 * Peri/apoapsis are altitude above the selected body's surface, in metres. */
export function orbitalTelemetry(ship, bodies) {
  const landed = bodies.find(body => body.id === ship.landedBodyId);
  const body = landed || bodies.reduce((best, candidate) => {
    const influence = candidate.mu / Math.max(1, distance(ship, candidate)) ** 2;
    return !best || influence > best.influence ? { body: candidate, influence } : best;
  }, null)?.body;
  if (!body) return null;
  const x = ship.x - body.x, y = ship.y - body.y;
  const vx = ship.vx - body.vx, vy = ship.vy - body.vy;
  const r = Math.max(.001, Math.hypot(x, y));
  const speed = Math.hypot(vx, vy), radialSpeed = (x * vx + y * vy) / r;
  const angularMomentum = x * vy - y * vx;
  const specificEnergy = speed * speed / 2 - body.mu / r;
  const eccentricity = Math.hypot(vy * angularMomentum / body.mu - x / r, -vx * angularMomentum / body.mu - y / r);
  const periapsisRadius = angularMomentum ** 2 / (body.mu * (1 + eccentricity));
  const semiMajor = specificEnergy < 0 ? -body.mu / (2 * specificEnergy) : null;
  const apoapsis = semiMajor === null ? null : semiMajor * (1 + eccentricity) - body.radius;
  const periapsis = periapsisRadius - body.radius;
  let orbitType = specificEnergy >= 0 ? 'escape' : periapsis < PHYSICS.shipRadius ? 'suborbital' : 'elliptic';
  if (ship.status === 'landed' || ship.status === 'docked') orbitType = 'surface';
  if (ship.status === 'crashed') orbitType = 'crashed';
  return { bodyId: body.id, bodyName: body.name, altitude: r - body.radius, speed, radialSpeed,
    tangentialSpeed: angularMomentum / r, circularSpeed: Math.sqrt(body.mu / r),
    escapeSpeed: Math.sqrt(2 * body.mu / r), specificEnergy, eccentricity, periapsis, apoapsis,
    period: semiMajor === null ? null : 2 * Math.PI * Math.sqrt(semiMajor ** 3 / body.mu), orbitType };
}

function initialState(seed) {
  let rng = seed >>> 0;
  const random = () => { rng = (1664525 * rng + 1013904223) >>> 0; return rng / 4294967296; };
  const asteroids = [{ id: 'a0', x: 0, y: -470, radius: 36, resource: 'iron', remaining: 80, rotation: .3 }];
  for (let i = 1; i < 26; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 550 + random() * 1250;
    asteroids.push({ id: `a${i}`, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
      radius: 20 + random() * 28, resource: ['iron', 'iron', 'ice', 'crystal'][Math.floor(random() * 4)],
      remaining: 35 + Math.floor(random() * 65), rotation: random() * Math.PI * 2 });
  }
  return {
    version: 3, seed, phase: 'hangar', credits: 480, science: 0,
    inventory: { iron: 0, ice: 0, crystal: 0 },
    loadout: { engine: 'sparrow', tank: 'standard', cargo: 'small', tool: 'drill' },
    ownedModules: ['sparrow', 'standard', 'small', 'drill'],
    research: [], claimedMissions: [],
    stats: { launches: 0, recovered: 0, maxDistance: 0, flights: 0, landings: 0, moonLandings: 0, surfaceSamples: 0, rescues: 0 },
    world: { home: { x: 0, y: 0 }, time: 0, units: { distance: 'm', time: 's', mass: 't', thrust: 'kN' },
      recoveryRadius: 270, miningReach: 100, boundary: 2600,
      bodies: [
        { id: 'home', name: '母星 · 赫利俄斯', x: 0, y: 0, vx: 0, vy: 0, radius: 160, mu: 70000, resource: 'iron', samplesRemaining: 80 },
        { id: 'moon', name: '卫星 · 塞勒涅', x: 1100, y: 0, vx: 0, vy: Math.sqrt(70000 / 1100), radius: 55, mu: 1800, resource: 'crystal', samplesRemaining: 120, orbitRadius: 1100, orbitPhase: -.55 },
      ] },
    ship: { x: 0, y: -190, vx: 0, vy: 0, angle: -Math.PI / 2, ...initialControls(), fuel: 100, maxFuel: 100,
      cargo: { iron: 0, ice: 0, crystal: 0 }, capacity: 30, hull: 100, thrusting: false, status: 'docked', landedBodyId: null },
    flight: { time: 0, distance: 190, mined: 0, returning: false, separated: false, miningCooldown: 0, telemetry: null, trajectory: [], autopilot: null },
    asteroids, debris: [], log: [], lastMessage: '装配你的飞船，开启第一次轨道采矿。',
  };
}

function isValidSave(saved) {
  const finite = (object, keys) => object && keys.every(key => Number.isFinite(object[key]));
  const resources = object => finite(object, ['iron', 'ice', 'crystal']) && Object.values(object).every(value => value >= 0);
  if (![2, 3].includes(saved?.version) || !['hangar', 'flight'].includes(saved.phase) ||
      !finite(saved, ['credits', 'science']) || !finite(saved.ship, ['x', 'y', 'vx', 'vy', 'angle', 'fuel', 'maxFuel', 'hull', 'capacity']) ||
      !finite(saved.world, ['time', 'recoveryRadius', 'miningReach']) ||
      !finite(saved.flight, ['time', 'distance', 'mined', 'miningCooldown']) ||
      !finite(saved.stats, ['launches', 'recovered', 'maxDistance', 'flights', 'landings', 'moonLandings', 'surfaceSamples', 'rescues']) ||
      !resources(saved.ship.cargo) || !resources(saved.inventory) ||
      !['docked', 'flying', 'landed', 'crashed'].includes(saved.ship.status) ||
      saved.ship.fuel < 0 || saved.ship.maxFuel <= 0 || saved.ship.fuel > saved.ship.maxFuel || saved.ship.capacity <= 0 ||
      !Array.isArray(saved.world.bodies) || saved.world.bodies.length !== 2 ||
      !Array.isArray(saved.asteroids) || !Array.isArray(saved.debris) || !Array.isArray(saved.log) ||
      !saved.loadout || !Object.entries(MODULES).every(([slot, list]) => list.some(module => module.id === saved.loadout[slot])) ||
      !Array.isArray(saved.research) || !Array.isArray(saved.claimedMissions) || !Array.isArray(saved.ownedModules)) return false;
  if (!['home', 'moon'].every(id => saved.world.bodies.some(body => body.id === id))) return false;
  if (!saved.world.bodies.every(body => finite(body, ['x', 'y', 'vx', 'vy', 'radius', 'mu', 'samplesRemaining']) &&
      body.radius > 0 && body.mu > 0 && body.samplesRemaining >= 0 && RESOURCE_VALUES[body.resource] &&
      (body.id !== 'moon' || (finite(body, ['orbitRadius', 'orbitPhase']) && body.orbitRadius > 0)))) return false;
  if (!saved.asteroids.every(rock => finite(rock, ['x', 'y', 'radius', 'remaining']) && rock.radius > 0 && RESOURCE_VALUES[rock.resource])) return false;
  if (['landed', 'crashed'].includes(saved.ship.status) &&
      (!['home', 'moon'].includes(saved.ship.landedBodyId) || !Number.isFinite(saved.flight.landingAngle))) return false;
  if (saved.version === 3 && (!finite(saved.ship, ['throttle', 'appliedThrottle', 'angularVelocity']) ||
      saved.ship.throttle < 0 || saved.ship.throttle > 1 || saved.ship.appliedThrottle < 0 || saved.ship.appliedThrottle > 1 ||
      typeof saved.ship.sas !== 'boolean')) return false;
  return true;
}

export function createGame(options = {}) {
  let storage = options.storage;
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  const seed = Number.isFinite(options.seed) ? options.seed : 742019;
  let state = initialState(seed);
  try {
    const saved = JSON.parse(storage?.getItem(SAVE_KEY) || 'null');
    if (isValidSave(saved)) {
      if (saved.version === 2) { Object.assign(saved.ship, initialControls()); saved.ship.thrusting = false; saved.version = 3; }
      state = saved;
    }
  } catch { /* Storage may be disabled or contain an interrupted write. */ }
  const listeners = new Set();
  function save() {
    try { storage?.setItem(SAVE_KEY, JSON.stringify(state)); return { ok: true, message: '航行记录已保存' }; }
    catch { return { ok: false, message: '浏览器存储不可用，当前进度仍保留在本次会话中' }; }
  }
  function result(ok, message, persist = true) {
    state.lastMessage = message;
    state.log.unshift({ message, ok, time: state.flight.time });
    state.log.length = Math.min(state.log.length, 30);
    if (persist) save();
    listeners.forEach(fn => fn(state, { ok, message }));
    return { ok, message };
  }
  const cargoCount = () => Object.values(state.ship.cargo).reduce((a, b) => a + b, 0);
  function getStats() {
    const parts = Object.entries(state.loadout).map(([slot, id]) => MODULES[slot].find(m => m.id === id));
    const dryMass = parts.reduce((sum, m) => sum + m.mass, 18);
    const mass = dryMass + cargoCount() * .05;
    const momentOfInertia = mass * PHYSICS.shipRadius ** 2 / 2;
    return { mass, dryMass, thrust: parts[0].thrust, fuel: parts[1].fuel, capacity: parts[2].capacity,
      yield: parts[3].yield, deltaV: parts[0].thrust / mass * (state.phase === 'hangar' ? parts[1].fuel : state.ship.fuel) / PHYSICS.fuelRate, cargoUsed: cargoCount(),
      speed: Math.hypot(state.ship.vx, state.ship.vy), acceleration: parts[0].thrust / mass,
      momentOfInertia, angularAcceleration: PHYSICS.attitudeTorque / momentOfInertia,
      angularMomentum: momentOfInertia * state.ship.angularVelocity };
  }
  function equip(slot, id) {
    if (state.phase !== 'hangar') return result(false, '请先返回基地，再调整装配');
    const item = MODULES[slot]?.find(m => m.id === id);
    if (!item) return result(false, '未找到该模块');
    if (item.requires && !state.research.includes(item.requires)) return result(false, '请先在研发中心解锁对应技术');
    if (!state.ownedModules.includes(id)) {
      if (state.credits < item.cost) return result(false, '信用点不足');
      state.credits -= item.cost; state.ownedModules.push(id);
    }
    state.loadout[slot] = id;
    const stats = getStats();
    Object.assign(state.ship, { fuel: stats.fuel, maxFuel: stats.fuel, capacity: stats.capacity });
    return result(true, `已装配 ${item.name}`);
  }
  function launch() {
    if (state.phase !== 'hangar') return result(false, '飞船已在航行中');
    const stats = getStats();
    state.phase = 'flight'; state.stats.launches++;
    state.ship = { x: 0, y: -190, vx: 0, vy: -10, angle: -Math.PI / 2, ...initialControls(), fuel: stats.fuel,
      maxFuel: stats.fuel, cargo: { iron: 0, ice: 0, crystal: 0 }, capacity: stats.capacity, hull: 100, thrusting: false, status: 'flying', landedBodyId: null };
    state.flight = { time: 0, distance: 190, mined: 0, returning: false, separated: false, miningCooldown: 0, telemetry: null, trajectory: [], autopilot: null };
    refreshFlight(true);
    return result(true, '发射成功！W / ↑ 瞬时推进，油门可持续点火；A D 施加转向力矩，SAS 松手减旋；空格逆推，E 采集');
  }
  function getNearestAsteroid() {
    let nearest = null;
    for (const rock of state.asteroids) {
      if (rock.remaining <= 0) continue;
      const d = distance(state.ship, rock);
      if (!nearest || d < nearest.distance) nearest = { ...rock, distance: d, inRange: d <= rock.radius + state.world.miningReach };
    }
    return nearest;
  }
  function collect() {
    if (state.phase !== 'flight') return result(false, '先发射飞船，再接近小行星采矿');
    if (state.ship.status === 'crashed') return result(false, '飞船已坠毁，请请求救援');
    if (state.ship.status === 'landed') return sampleSurface();
    if (cargoCount() >= state.ship.capacity) return result(false, '货舱已满，请返回基地回收');
    const target = getNearestAsteroid();
    if (!target?.inRange) return result(false, '距离矿石太远，继续靠近目标后按 E');
    if (state.flight.miningCooldown > 0) return { ok: false, message: '采集器冷却中' };
    const rock = state.asteroids.find(a => a.id === target.id);
    const amount = Math.min(getStats().yield, rock.remaining, state.ship.capacity - cargoCount());
    rock.remaining -= amount; state.ship.cargo[rock.resource] += amount;
    state.flight.mined += amount; state.flight.miningCooldown = .7;
    return result(true, `采集成功 +${amount} ${ { iron: '铁矿', ice: '冰晶', crystal: '稀有晶体' }[rock.resource]} · 货舱 ${cargoCount()}/${state.ship.capacity}`);
  }
  function recover() {
    if (state.phase !== 'flight') return result(false, '飞船已停靠基地');
    if (state.ship.status === 'crashed') return result(false, '坠毁的飞船无法正常回收，请请求救援');
    if (Math.hypot(state.ship.vx, state.ship.vy) > PHYSICS.recoverySpeed) return result(false, '速度过快：请逆推制动至 12 m/s 以下再回收');
    if (distance(state.ship) > state.world.recoveryRadius) return result(false, '距离基地太远：进入 270 米回收区后再回收');
    let income = 0; const count = cargoCount();
    for (const [type, amount] of Object.entries(state.ship.cargo)) {
      state.inventory[type] += amount; income += amount * RESOURCE_VALUES[type];
    }
    state.credits += income; state.science += Math.floor(count / 2);
    state.stats.recovered += count; state.stats.flights++;
    state.phase = 'hangar'; state.flight.returning = false; state.flight.autopilot = null;
    state.ship.status = 'docked'; state.ship.landedBodyId = null;
    state.ship.vx = state.ship.vy = 0; state.ship.thrusting = false;
    Object.assign(state.ship, { throttle: 0, appliedThrottle: 0, angularVelocity: 0 });
    state.ship.cargo = { iron: 0, ice: 0, crystal: 0 };
    return result(true, `回收成功！${count} 单位矿物 · +${income} 信用点 · +${Math.floor(count / 2)} 科研点`);
  }
  function research(id) {
    const tech = RESEARCH.find(r => r.id === id);
    if (!tech) return result(false, '未找到该研发项目');
    if (state.research.includes(id)) return result(false, '该技术已研发完成');
    if (state.science < tech.cost) return result(false, `科研点不足，需要 ${tech.cost} 点`);
    state.science -= tech.cost; state.research.push(id);
    return result(true, `研发完成：${tech.name}`);
  }
  function claimMission(id) {
    const mission = MISSIONS.find(m => m.id === id);
    if (!mission) return result(false, '未找到该任务');
    if (state.claimedMissions.includes(id)) return result(false, '任务奖励已领取');
    if (state.stats[mission.metric] < mission.target) return result(false, '任务目标尚未完成');
    state.claimedMissions.push(id); state.credits += mission.credits; state.science += mission.science;
    return result(true, `任务完成：${mission.name} · +${mission.credits} 信用点 · +${mission.science} 科研点`);
  }
  function returnHome() {
    if (state.phase !== 'flight') return result(false, '飞船已停靠基地');
    if (state.ship.status === 'crashed') return result(false, '飞船已坠毁，请请求救援');
    if (state.ship.fuel <= 0) return result(false, '燃料耗尽，返航导航无法推进；可继续滑行或主动请求救援');
    state.ship.throttle = 0;
    state.flight.returning = true; state.flight.autopilot = 'navigating';
    return result(true, '返航导航已接管：使用真实推力与燃料，安全进入回收区后自动回收；不保证绕开天体');
  }
  function manualControl() { state.flight.returning = false; state.flight.autopilot = null; }
  function setThrottle(value, { silent = false } = {}) {
    if (state.phase !== 'flight' || state.ship.status === 'crashed') return result(false, '需要可操纵的在航飞船才能调整油门');
    if (!Number.isFinite(value)) return result(false, '油门需要 0 到 1 之间的数值');
    manualControl();
    state.ship.throttle = clamp(value, 0, 1);
    const message = '手动油门 ' + Math.round(state.ship.throttle * 100) + '%';
    return silent ? { ok: true, message } : result(true, message);
  }
  function setSAS(enabled) {
    if (typeof enabled !== 'boolean') return result(false, 'SAS 设置需要布尔值');
    state.ship.sas = enabled;
    return result(true, enabled ? 'SAS 已开启：松开转向后施加有限力矩减旋' : 'SAS 已关闭：松开转向后保持旋转惯性');
  }
  function separate() {
    if (state.phase !== 'flight') return result(false, '发射后才能执行分离');
    if (state.ship.status === 'crashed') return result(false, '飞船已坠毁，无法分离');
    if (!state.research.includes('staging')) return result(false, '请先研发「级间分离」');
    if (state.flight.separated) return result(false, '本次航行已完成分离');
    state.flight.separated = true;
    state.debris.push({ x: state.ship.x, y: state.ship.y, angle: state.ship.angle, frozen: true });
    return result(true, '助推级已分离，推进效率提升 20%；分离级已冻结');
  }
  let forecastClock = 0;
  function getTelemetry() { return orbitalTelemetry(state.ship, state.world.bodies); }
  function predictTrajectory({ duration = 180, step = 1.5 } = {}) {
    if (state.ship.status !== 'flying') return [];
    const ship = { ...state.ship };
    const points = [{ x: ship.x, y: ship.y, time: 0 }];
    duration = clamp(Number(duration) || 180, .1, 1200);
    step = clamp(Number(step) || 1.5, .1, 10);
    let time = 0, nextPoint = step;
    while (time < duration) {
      const h = Math.min(1 / 12, duration - time);
      const bodies = bodiesAtTime(state.world.bodies, state.world.time + time);
      const futureBodies = bodiesAtTime(state.world.bodies, state.world.time + time + h);
      integrateCoast(ship, h, bodies, futureBodies);
      time += h;
      const hit = futureBodies.some(body => distance(ship, body) <= body.radius + PHYSICS.shipRadius);
      if (time + 1e-8 >= nextPoint || hit || time + 1e-8 >= duration) {
        points.push({ x: ship.x, y: ship.y, time }); nextPoint += step;
      }
      if (hit) break;
    }
    return points;
  }
  function refreshFlight(forecast = false) {
    state.flight.distance = distance(state.ship);
    state.flight.telemetry = getTelemetry();
    if (forecast) state.flight.trajectory = predictTrajectory();
  }
  function sampleSurface() {
    if (state.phase !== 'flight' || state.ship.status !== 'landed') return result(false, '需要先在天体表面安全着陆');
    const body = state.world.bodies.find(b => b.id === state.ship.landedBodyId);
    if (state.flight.miningCooldown > 0) return { ok: false, message: '采集器冷却中' };
    const amount = Math.min(getStats().yield, body.samplesRemaining, state.ship.capacity - cargoCount());
    if (amount <= 0) return result(false, '货舱已满或此处样本已采尽');
    body.samplesRemaining -= amount; state.ship.cargo[body.resource] += amount;
    state.flight.mined += amount; state.stats.surfaceSamples += amount; state.flight.miningCooldown = .7;
    return result(true, `地表采样成功：${body.name} +${amount} 单位${body.resource === 'crystal' ? '稀有晶体' : '铁矿'}，推进可再次起飞`);
  }
  function rescue() {
    if (state.phase !== 'flight') return result(false, '飞船已在基地，无需救援');
    state.stats.rescues++;
    state.phase = 'hangar'; state.flight.returning = false; state.flight.autopilot = null;
    Object.assign(state.ship, { x: 0, y: -190, vx: 0, vy: 0, hull: 100, status: 'docked', landedBodyId: null,
      ...initialControls(), thrusting: false, cargo: { iron: 0, ice: 0, crystal: 0 } });
    refreshFlight(true);
    return result(true, '救援辅助已执行：人员返回基地，本次货物全部丢弃；此操作不是正常轨道飞行');
  }
  // A finite wheel torque changes angular momentum; no orientation teleport.
  function rotate(dt, turn = 0, targetAngle = null) {
    const ship = state.ship, maximum = getStats().angularAcceleration;
    let acceleration = turn * maximum;
    if (targetAngle !== null) {
      const desiredRate = clamp(wrapAngle(targetAngle - ship.angle) * 4, -PHYSICS.guidanceTurnRate, PHYSICS.guidanceTurnRate);
      acceleration = clamp((desiredRate - ship.angularVelocity) / dt, -maximum, maximum);
    } else if (turn === 0 && ship.sas) {
      acceleration = clamp(-ship.angularVelocity / dt, -maximum, maximum);
    }
    const previous = ship.angularVelocity;
    ship.angularVelocity += acceleration * dt;
    ship.angle = wrapAngle(ship.angle + (previous + ship.angularVelocity) * .5 * dt);
  }
  function navigationControl(dt) {
    const ship = state.ship, stats = getStats();
    const r = Math.max(1, distance(ship));
    const target = { x: ship.x / r * 215, y: ship.y / r * 215 };
    const dx = target.x - ship.x, dy = target.y - ship.y;
    const gap = Math.hypot(dx, dy);
    const speed = Math.min(45, Math.sqrt(2 * stats.acceleration * .45 * gap), gap * .65);
    const g = computeGravity(ship, state.world.bodies);
    const ax = (dx / Math.max(1, gap) * speed - ship.vx) / 1.1 - g.x;
    const ay = (dy / Math.max(1, gap) * speed - ship.vy) / 1.1 - g.y;
    const desiredAngle = Math.atan2(ay, ax);
    rotate(dt, 0, desiredAngle);
    const alignment = Math.cos(wrapAngle(desiredAngle - ship.angle));
    return alignment > .95 ? clamp(Math.hypot(ax, ay) / (stats.acceleration * (state.flight.separated ? 1.2 : 1)), 0, 1) : 0;
  }
  function collide() {
    const ship = state.ship;
    for (const body of state.world.bodies) {
      const r = distance(ship, body), surface = body.radius + PHYSICS.shipRadius;
      if (r > surface) continue;
      const nx = (ship.x - body.x) / Math.max(r, .001), ny = (ship.y - body.y) / Math.max(r, .001);
      const relativeSpeed = Math.hypot(ship.vx - body.vx, ship.vy - body.vy);
      ship.x = body.x + nx * surface; ship.y = body.y + ny * surface;
      ship.vx = body.vx; ship.vy = body.vy; ship.thrusting = false;
      ship.angularVelocity = 0; ship.throttle = 0; ship.appliedThrottle = 0;
      state.flight.returning = false; state.flight.autopilot = null;
      if (relativeSpeed <= PHYSICS.landingSpeed) {
        ship.status = 'landed'; ship.landedBodyId = body.id;
        state.flight.landingAngle = Math.atan2(ny, nx);
        ship.angle = state.flight.landingAngle;
        state.stats.landings++; if (body.id === 'moon') state.stats.moonLandings++;
        result(true, `已在${body.name}安全着陆（${relativeSpeed.toFixed(1)} m/s）；按 E 地表采样，朝外推进可起飞`);
      } else {
        ship.status = 'crashed'; ship.hull = 0; ship.landedBodyId = body.id;
        state.flight.landingAngle = Math.atan2(ny, nx);
        ship.cargo = { iron: 0, ice: 0, crystal: 0 };
        result(false, `撞击${body.name}：${relativeSpeed.toFixed(1)} m/s 超过 12 m/s 安全着陆速度；货物损失，请主动请求救援`);
      }
      return true;
    }
    return false;
  }
  function tick(dt, input = {}) {
    if (state.phase !== 'flight' || !Number.isFinite(dt) || dt <= 0) return;
    // Bound suspended-tab catch-up, not velocity. Substeps prevent tunnelling and
    // keep coast trajectories stable at any normal browser frame rate.
    dt = Math.min(dt, 1);
    const ship = state.ship, flight = state.flight;
    const turn = controlValue(input.turn, -1, 1);
    const momentaryThrust = Object.hasOwn(input, 'thrust') ? controlValue(input.thrust, 0, 1) : null;
    if (ship.status !== 'crashed' && (turn !== 0 || momentaryThrust > 0 || input.brake)) manualControl();
    if (input.brake) ship.throttle = 0;
    const steps = Math.ceil(dt / PHYSICS.step), h = dt / steps;
    for (let i = 0; i < steps && state.phase === 'flight'; i++) {
      flight.time += h; flight.miningCooldown = Math.max(0, flight.miningCooldown - h);
      if (ship.status === 'crashed') { advanceWorld(h); attachToSurface(); continue; }
      let thrust = 0;
      if (flight.returning && ship.fuel <= 0) {
        flight.returning = false; flight.autopilot = 'fuel-exhausted';
        result(false, '返航燃料耗尽，已转入无动力滑行；没有自动传送，可主动请求救援');
      }
      if (flight.returning) thrust = navigationControl(h);
      else if (input.brake) {
        const refId = orbitalTelemetry(ship, state.world.bodies)?.bodyId;
        const refBody = state.world.bodies.find(b => b.id === refId) || { vx: 0, vy: 0 };
        const rvx = ship.vx - refBody.vx, rvy = ship.vy - refBody.vy;
        const relSpeed = Math.hypot(rvx, rvy);
        if (relSpeed > .1) {
          // Pilot assistance points retrograde relative to reference body; deceleration uses engine force.
          const desiredAngle = Math.atan2(-rvy, -rvx);
          rotate(h, 0, desiredAngle);
          const alignment = Math.cos(wrapAngle(desiredAngle - ship.angle));
          thrust = alignment > .95 ? Math.min(1, relSpeed / (getStats().acceleration * .3)) : 0;
        } else {
          rotate(h, turn);
          thrust = 0;
        }
      } else {
        rotate(h, turn);
        thrust = momentaryThrust ?? ship.throttle;
      }
      thrust = Math.min(thrust, ship.fuel / (PHYSICS.fuelRate * h));
      const acceleration = getStats().acceleration * (flight.separated ? 1.2 : 1) * thrust;
      ship.thrusting = thrust > 0;
      ship.appliedThrottle = thrust;
      ship.fuel = Math.max(0, ship.fuel - thrust * PHYSICS.fuelRate * h);
      if (ship.status === 'landed') {
        const body = state.world.bodies.find(b => b.id === ship.landedBodyId);
        const outward = Math.cos(ship.angle - flight.landingAngle) * acceleration;
        const localGravity = body.mu / (body.radius + PHYSICS.shipRadius) ** 2;
        if (outward > localGravity) {
          ship.status = 'flying'; ship.landedBodyId = null;
          ship.x += Math.cos(flight.landingAngle) * .01; ship.y += Math.sin(flight.landingAngle) * .01;
        } else { advanceWorld(h); attachToSurface(); continue; }
      }
      const force = { x: Math.cos(ship.angle) * acceleration, y: Math.sin(ship.angle) * acceleration };
      const oldBodies = state.world.bodies;
      const futureBodies = bodiesAtTime(oldBodies, state.world.time + h);
      integrateCoast(ship, h, oldBodies, futureBodies, force);
      advanceWorld(h);
      collide();
      flight.distance = distance(ship); state.stats.maxDistance = Math.max(state.stats.maxDistance, flight.distance);
      if (flight.returning && flight.distance <= state.world.recoveryRadius && Math.hypot(ship.vx, ship.vy) <= PHYSICS.recoverySpeed) recover();
    }
    if (state.phase === 'flight' && ship.status !== 'crashed' && input.mine && flight.miningCooldown <= 0 && cargoCount() < ship.capacity) {
      if (ship.status === 'landed' || getNearestAsteroid()?.inRange) collect();
    }
    forecastClock += dt;
    refreshFlight(forecastClock >= .5 || ship.status !== 'flying');
    if (forecastClock >= .5) forecastClock = 0;
  }
  function advanceWorld(dt) {
    state.world.time += dt;
    state.world.bodies = bodiesAtTime(state.world.bodies, state.world.time);
  }
  function attachToSurface() {
    const body = state.world.bodies.find(b => b.id === state.ship.landedBodyId);
    if (!body) return;
    Object.assign(state.ship, { x: body.x + Math.cos(state.flight.landingAngle) * (body.radius + PHYSICS.shipRadius),
      y: body.y + Math.sin(state.flight.landingAngle) * (body.radius + PHYSICS.shipRadius), vx: body.vx, vy: body.vy });
  }
  state.world.bodies = bodiesAtTime(state.world.bodies, state.world.time);
  refreshFlight(true);

  return {
    get state() { return state; }, getStats, equip, launch, collect, recover, research, claimMission,
    getNearestAsteroid, returnHome, separate, tick, save, getTelemetry, predictTrajectory, sampleSurface, rescue, setThrottle, setSAS,
    cancelReturn() { manualControl(); return result(true, '已切换为手动驾驶'); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset() { state = initialState(seed); state.world.bodies = bodiesAtTime(state.world.bodies, 0); refreshFlight(true); return result(true, '已开始新的探索记录'); },
  };
}
