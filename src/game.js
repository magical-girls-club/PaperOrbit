/**
 * 纸上星航 / Paper Orbit — Newtonian orbital, aerodynamic, and rocket-equation flight simulation.
 *
 * UNITS & COORDINATES
 * Metres (m), seconds (s), metric tonnes (t), kilonewtons (kN), kilopascals (kPa).
 * +x right, +y down, angle 0 right / -PI/2 up.
 * Home ("母星 · 苍蓝") at (0,0), R = 60,000 m, mu = 3.5316e10 m³/s² (g0 = 9.81 m/s²),
 * atmosphere height 12,000 m (scale height 2,200 m, sea-level density 1.225 kg/m³).
 * Moon ("卫星 · 静海") R = 16,000 m, mu = 4.1472e8 m³/s² (g = 1.62 m/s²),
 * circular orbit at 420,000 m. Asteroids follow analytic circular Keplerian orbits.
 */

export const MODULES = {
  engine: [
    { id: 'sparrow', name: 'SPARROW / 麻雀液氧煤油引擎', description: '可靠的双组元起步引擎，海平面与真空推重比均衡', mass: 1.8, thrust: 280, thrustSL: 235, ispVac: 315, ispSL: 265, cost: 0 },
    { id: 'ion', name: 'CRYO-II / 蓝雀氢氧引擎', description: '高比冲深空引擎，真空效率出众，适合轨道转移与登月', mass: 1.6, thrust: 250, thrustSL: 195, ispVac: 410, ispSL: 310, cost: 280, requires: 'propulsion' },
    { id: 'atlas', name: 'ATLAS / 擎天重型引擎', description: '大推力一级主引擎，轻松托举重型货舱冲出大气层', mass: 3.2, thrust: 460, thrustSL: 410, ispVac: 330, ispSL: 280, cost: 560, requires: 'propulsion' },
  ],
  tank: [
    { id: 'standard', name: 'T-10 / 标准推进剂舱', description: '10 吨液氧推进剂储罐', mass: 1.2, fuel: 10, cost: 0 },
    { id: 'extended', name: 'T-18 / 扩展推进剂舱', description: '18 吨加长推进剂储罐，显著拓展 Δv 航程', mass: 2.0, fuel: 18, cost: 210, requires: 'propulsion' },
  ],
  cargo: [
    { id: 'small', name: 'C-30 / 轻型货舱', description: '30 单位矿物货舱', mass: 0.8, capacity: 30, cost: 0 },
    { id: 'large', name: 'C-65 / 扩展货舱', description: '65 单位重型货舱', mass: 1.8, capacity: 65, cost: 240, requires: 'logistics' },
  ],
  tool: [
    { id: 'drill', name: 'D-01 / 岩芯钻头', description: '内置于货舱内的采样钻头，每次采集 8 单位矿物', mass: 0.5, yield: 8, cost: 0 },
    { id: 'laser', name: 'L-02 / 激光烧蚀采集器', description: '内置高能烧蚀激光头，每次采集 15 单位矿物', mass: 0.8, yield: 15, cost: 320, requires: 'mining' },
  ],
  booster: [
    { id: 'none', name: '无侧挂助推器', description: '单芯级轻量构型，无侧挂助推', mass: 0, fuel: 0, thrust: 0, thrustSL: 0, ispVac: 260, ispSL: 230, cost: 0 },
    { id: 'b04', name: 'B-04 / 双联固液助推器', description: '一对侧挂助推器（共 4 吨推进剂），显著提升起飞推力', mass: 1.4, fuel: 4, thrust: 115, thrustSL: 98, ispVac: 265, ispSL: 235, cost: 180, requires: 'staging' },
    { id: 'b08', name: 'B-08 / 重型侧挂助推器', description: '一对重型助推器（共 8 吨推进剂），助力重载荷冲出大气层', mass: 2.4, fuel: 8, thrust: 210, thrustSL: 185, ispVac: 275, ispSL: 245, cost: 340, requires: 'staging' },
  ],
};

export const RESEARCH = [
  { id: 'mining', name: '激光烧蚀采矿', description: '解锁 L-02 激光烧蚀采集器', cost: 15 },
  { id: 'propulsion', name: '低温高效推进', description: '解锁蓝雀氢氧引擎、擎天重型引擎与 T-18 扩展推进剂舱', cost: 20 },
  { id: 'logistics', name: '重型轨道物流', description: '解锁 65 单位 C-65 扩展货舱', cost: 20 },
  { id: 'staging', name: '多级火箭与助推', description: '解锁一级核心引擎/叠层燃料舱与侧挂助推器，飞行中支持逐级分离', cost: 30 },
];

export const MISSIONS = [
  { id: 'first-flight', name: '离地升空', description: '飞船脱离发射台并爬升至 1,000 米高空', target: 1000, metric: 'maxAltitude', credits: 100, science: 8 },
  { id: 'karman-line', name: '冲出大气层', description: '突破 12,000 米卡门线进入太空真空', target: 12000, metric: 'maxAltitude', credits: 160, science: 14 },
  { id: 'first-orbit', name: '初入轨道', description: '在母星大气层外建立近拱点 ≥ 12 km 的闭合椭圆轨道', target: 1, metric: 'orbitsAchieved', credits: 240, science: 20 },
  { id: 'first-ore', name: '星际采样', description: '采集矿物并返回母星回收 8 单位样本', target: 8, metric: 'recovered', credits: 220, science: 20 },
  { id: 'moon-landing', name: '静海着陆', description: '在卫星 · 静海表面实现低速软着陆', target: 1, metric: 'moonLandings', credits: 420, science: 30 },
  { id: 'miner', name: '深空采矿家', description: '累计回收 40 单位星际矿物', target: 40, metric: 'recovered', credits: 380, science: 28 },
];

export const PHYSICS = Object.freeze({
  g0: 9.81,
  step: 1 / 60,
  coastStep: 0.25,
  shipRadius: 6,
  landingSpeed: 12,
  chuteMaxSpeed: 300,
  chuteMaxAlt: 5000,
  attitudeTorque: 480,
  guidanceTurnRate: 2.2,
  podDryMass: 2.5,
  interstageMass: 0.6,
  cargoUnitMass: 0.08,
  boosterDryMass: 2.2,
  boosterFuel: 4.0,
  boosterThrustVac: 110,
  boosterThrustSL: 95,
  crossSectionArea: 4.9,
});

const SAVE_KEY = 'paper-orbit-save-v4';
const SLOTS_KEY = 'paper-orbit-slots-v4';
const SLOT_META = Object.freeze([
  { id: 'quick', name: '快速存档' },
  { id: 'slot1', name: '存档位 01' },
  { id: 'slot2', name: '存档位 02' },
  { id: 'slot3', name: '存档位 03' },
]);
const RESOURCE_VALUES = { iron: 10, ice: 14, crystal: 24 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a, b = { x: 0, y: 0 }) => Math.hypot(a.x - b.x, a.y - b.y);
const wrapAngle = value => Math.atan2(Math.sin(value), Math.cos(value));
const initialControls = () => ({
  throttle: 0,
  appliedThrottle: 0,
  angularVelocity: 0,
  sas: true,
  sasMode: 'damp',
  heat: 0,
  chuteDeployed: false,
});
const controlValue = (value, min, max) => (Number.isFinite(Number(value)) ? clamp(Number(value), min, max) : 0);

/** Analytic circular ephemeris for orbiting bodies. */
export function bodiesAtTime(bodies, time) {
  const primary = bodies.find(body => body.id === 'home');
  return bodies.map(body => {
    if (!body.orbitRadius || !primary) return { ...body };
    const rate = Math.sqrt(primary.mu / body.orbitRadius ** 3);
    const angle = body.orbitPhase + time * rate;
    return {
      ...body,
      x: primary.x + Math.cos(angle) * body.orbitRadius,
      y: primary.y + Math.sin(angle) * body.orbitRadius,
      vx: -Math.sin(angle) * body.orbitRadius * rate,
      vy: Math.cos(angle) * body.orbitRadius * rate,
    };
  });
}

/** Analytic circular Keplerian ephemeris for asteroids around Home. */
export function asteroidsAtTime(asteroids, primary, time) {
  if (!primary) return asteroids.map(rock => ({ ...rock }));
  return asteroids.map(rock => {
    if (!rock.orbitRadius) return { ...rock };
    const rate = Math.sqrt(primary.mu / rock.orbitRadius ** 3);
    const angle = (rock.orbitPhase || 0) + time * rate;
    return {
      ...rock,
      x: primary.x + Math.cos(angle) * rock.orbitRadius,
      y: primary.y + Math.sin(angle) * rock.orbitRadius,
      vx: -Math.sin(angle) * rock.orbitRadius * rate,
      vy: Math.cos(angle) * rock.orbitRadius * rate,
    };
  });
}

/** Exact inverse-square exterior gravity; μ m³/s², acceleration m/s². */
export function computeGravity(point, bodies) {
  let x = 0;
  let y = 0;
  for (const body of bodies) {
    const dx = body.x - point.x;
    const dy = body.y - point.y;
    const r = Math.max(1, Math.hypot(dx, dy));
    x += (body.mu * dx) / r ** 3;
    y += (body.mu * dy) / r ** 3;
  }
  return { x, y };
}

/** Exponential atmosphere model for bodies with atmoHeight > 0. */
export function computeAtmosphere(point, bodies) {
  for (const body of bodies) {
    if (!body.atmoHeight || !body.scaleHeight) continue;
    const altitude = distance(point, body) - body.radius;
    if (altitude >= body.atmoHeight) continue;
    const clampedAlt = Math.max(0, altitude);
    const fade = clamp(1 - clampedAlt / body.atmoHeight, 0, 1) ** 0.35;
    const expFactor = Math.exp(-clampedAlt / body.scaleHeight) * fade;
    const density = (body.seaLevelDensity || 1.225) * expFactor;
    const pressure = (body.seaLevelPressure || 101.325) * expFactor;
    const pressureRatio = clamp(expFactor, 0, 1);
    const layer = clampedAlt < 4000 ? '对流层' : clampedAlt < 8500 ? '平流层' : '高层大气';
    return {
      bodyId: body.id,
      altitude: clampedAlt,
      density,
      pressure,
      pressureRatio,
      speedOfSound: 340 - 45 * clamp(clampedAlt / 8000, 0, 1),
      layer,
    };
  }
  return {
    bodyId: null,
    altitude: Infinity,
    density: 0,
    pressure: 0,
    pressureRatio: 0,
    speedOfSound: 340,
    layer: '真空',
  };
}

/**
 * Aerodynamic drag, body lift, weathervane restoring torque, parachute drag, and heating flux.
 */
export function computeAero(ship, bodies, { mass = 10, chuteDeployed = false, angle = ship.angle, angularVelocity = ship.angularVelocity || 0 } = {}) {
  const atmo = computeAtmosphere(ship, bodies);
  if (atmo.density <= 0) {
    return {
      ax: 0, ay: 0, torque: 0, dynamicPressure: 0, mach: 0, aoa: 0, heatFlux: 0,
      density: 0, pressureRatio: 0, layer: '真空', chuteFactor: 0,
    };
  }
  const body = bodies.find(b => b.id === atmo.bodyId) || { vx: 0, vy: 0 };
  const rvx = ship.vx - body.vx;
  const rvy = ship.vy - body.vy;
  const airSpeed = Math.hypot(rvx, rvy);
  const dynamicPressure = 0.5 * atmo.density * airSpeed * airSpeed; // Pa
  const mach = airSpeed / atmo.speedOfSound;

  if (airSpeed < 0.05) {
    return {
      ax: 0, ay: 0, torque: 0, dynamicPressure: 0, mach: 0, aoa: 0, heatFlux: 0,
      density: atmo.density, pressureRatio: atmo.pressureRatio, layer: atmo.layer, chuteFactor: 0,
    };
  }

  const velAngle = Math.atan2(rvy, rvx);
  const aoa = wrapAngle(angle - velAngle);
  const sinAoa = Math.sin(aoa);
  const transonicBump = 0.28 * Math.exp(-(((mach - 1.05) / 0.28) ** 2));
  const cd = 0.26 + 1.55 * sinAoa * sinAoa + transonicBump;

  let dragForce = dynamicPressure * PHYSICS.crossSectionArea * cd; // N
  let chuteFactor = 0;
  if (chuteDeployed && atmo.altitude <= PHYSICS.chuteMaxAlt) {
    chuteFactor = atmo.altitude <= 3000 ? 1 : 0.22;
    const chuteCdA = atmo.altitude <= 3000 ? 3200 : 480;
    dragForce += dynamicPressure * chuteCdA;
  }

  const liftForce = dynamicPressure * PHYSICS.crossSectionArea * 0.16 * Math.sin(2 * aoa);
  const ux = rvx / airSpeed;
  const uy = rvy / airSpeed;
  const lx = -uy;
  const ly = ux;

  const massKg = Math.max(500, mass * 1000);
  const ax = (-dragForce * ux + liftForce * lx) / massKg;
  const ay = (-dragForce * uy + liftForce * ly) / massKg;

  // Weathervane stability torque (kN·m) opposing angle of attack + aero pitch damping
  const aeroStiffness = Math.min(350, dynamicPressure * 0.0045 + (chuteFactor > 0 ? dynamicPressure * 0.06 : 0));
  const targetAeroAngle = chuteFactor > 0 ? wrapAngle(velAngle + Math.PI) : velAngle;
  const restoringErr = wrapAngle(targetAeroAngle - angle);
  const torque = Math.sin(restoringErr) * aeroStiffness - angularVelocity * Math.min(90, dynamicPressure * 0.002);

  // Convective reentry heating intensity
  const heatFlux = (Math.sqrt(atmo.density) * airSpeed ** 3) / 1.8e8;

  return {
    ax, ay, torque,
    dynamicPressure,
    mach,
    aoa,
    heatFlux,
    density: atmo.density,
    pressureRatio: atmo.pressureRatio,
    layer: atmo.layer,
    chuteFactor,
  };
}

/** Velocity-Verlet (kick/drift/kick) with external gravity + non-gravity acceleration. */
export function integrateCoast(ship, dt, bodies, futureBodies = bodies, force = { x: 0, y: 0 }) {
  const before = computeGravity(ship, bodies);
  ship.x += ship.vx * dt + 0.5 * (before.x + force.x) * dt * dt;
  ship.y += ship.vy * dt + 0.5 * (before.y + force.y) * dt * dt;
  const after = computeGravity(ship, futureBodies);
  ship.vx += 0.5 * (before.x + after.x + 2 * force.x) * dt;
  ship.vy += 0.5 * (before.y + after.y + 2 * force.y) * dt;
  return ship;
}

/** Osculating two-body orbital telemetry; peri/apoapsis are surface ALTITUDES in metres. */
export function orbitalTelemetry(ship, bodies) {
  const landed = bodies.find(body => body.id === ship.landedBodyId);
  let body = landed;
  if (!body) {
    body = bodies.find(candidate => {
      if (candidate.id === 'home') return false;
      const soi = candidate.soiRadius ?? (candidate.id === 'moon' ? 71000 : 0);
      return soi > 0 && distance(ship, candidate) <= soi;
    }) || bodies.find(b => b.id === 'home') || bodies[0];
  }
  if (!body) return null;

  const x = ship.x - body.x;
  const y = ship.y - body.y;
  const vx = ship.vx - body.vx;
  const vy = ship.vy - body.vy;
  const r = Math.max(0.001, Math.hypot(x, y));
  const speed = Math.hypot(vx, vy);
  const radialSpeed = (x * vx + y * vy) / r;
  const angularMomentum = x * vy - y * vx;
  const specificEnergy = (speed * speed) / 2 - body.mu / r;
  const eccentricity = Math.hypot(
    (vy * angularMomentum) / body.mu - x / r,
    (-vx * angularMomentum) / body.mu - y / r
  );
  const periapsisRadius = angularMomentum ** 2 / (body.mu * (1 + eccentricity));
  const semiMajor = specificEnergy < 0 ? -body.mu / (2 * specificEnergy) : null;
  const apoapsis = semiMajor === null ? null : semiMajor * (1 + eccentricity) - body.radius;
  const periapsis = periapsisRadius - body.radius;

  let orbitType = specificEnergy >= 0 ? 'escape' : periapsis < PHYSICS.shipRadius ? 'suborbital' : 'elliptic';
  if (ship.status === 'landed' || ship.status === 'docked') orbitType = 'surface';
  if (ship.status === 'crashed') orbitType = 'crashed';

  return {
    bodyId: body.id,
    bodyName: body.name,
    altitude: r - body.radius,
    speed,
    radialSpeed,
    tangentialSpeed: angularMomentum / r,
    circularSpeed: Math.sqrt(body.mu / r),
    escapeSpeed: Math.sqrt((2 * body.mu) / r),
    specificEnergy,
    eccentricity,
    periapsis,
    apoapsis,
    period: semiMajor === null ? null : 2 * Math.PI * Math.sqrt(semiMajor ** 3 / body.mu),
    orbitType,
  };
}

function initialState(seed) {
  let rng = seed >>> 0;
  const random = () => {
    rng = (1664525 * rng + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const home = {
    id: 'home', name: '母星 · 苍蓝', x: 0, y: 0, vx: 0, vy: 0,
    radius: 60000, mu: 3.5316e10,
    atmoHeight: 12000, scaleHeight: 2200, seaLevelDensity: 1.225, seaLevelPressure: 101.325,
    resource: 'iron', samplesRemaining: 120,
  };
  const moon = {
    id: 'moon', name: '卫星 · 静海', x: 420000, y: 0, vx: 0, vy: Math.sqrt(3.5316e10 / 420000),
    radius: 16000, mu: 4.1472e8, atmoHeight: 0, soiRadius: 71000,
    resource: 'crystal', samplesRemaining: 160, orbitRadius: 420000, orbitPhase: -0.55,
  };
  const asteroids = [{
    id: 'a0', orbitRadius: 80000, orbitPhase: -Math.PI / 2 + 0.04,
    x: 0, y: -80000, vx: 0, vy: 0, radius: 260, resource: 'iron', remaining: 80, rotation: 0.3,
  }];
  for (let i = 1; i < 26; i++) {
    const orbitPhase = random() * Math.PI * 2;
    const orbitRadius = 86000 + random() * 480000;
    asteroids.push({
      id: `a${i}`,
      orbitRadius,
      orbitPhase,
      x: Math.cos(orbitPhase) * orbitRadius,
      y: Math.sin(orbitPhase) * orbitRadius,
      vx: 0,
      vy: 0,
      radius: 140 + random() * 180,
      resource: ['iron', 'iron', 'ice', 'crystal'][Math.floor(random() * 4)],
      remaining: 40 + Math.floor(random() * 60),
      rotation: random() * Math.PI * 2,
    });
  }

  return {
    version: 5,
    seed,
    phase: 'hangar',
    credits: 480,
    science: 0,
    inventory: { iron: 0, ice: 0, crystal: 0 },
    loadout: {
      engine: 'sparrow',
      tank: 'standard',
      upperTanks: 1,
      lowerEngine: 'none',
      lowerTank: 'standard',
      lowerTanks: 1,
      booster: 'none',
      cargo: 'small',
      tool: 'drill',
    },
    ownedModules: ['sparrow', 'standard', 'small', 'drill', 'none'],
    research: [],
    claimedMissions: [],
    stats: {
      launches: 0, recovered: 0, maxDistance: 0, maxAltitude: 0, orbitsAchieved: 0,
      flights: 0, landings: 0, moonLandings: 0, surfaceSamples: 0, terminated: 0,
    },
    world: {
      home: { x: 0, y: 0 },
      time: 0,
      units: { distance: 'm', time: 's', mass: 't', thrust: 'kN' },
      miningReach: 2000,
      bodies: bodiesAtTime([home, moon], 0),
    },
    ship: {
      x: 0, y: -(home.radius + PHYSICS.shipRadius), vx: 0, vy: 0, angle: -Math.PI / 2,
      ...initialControls(),
      fuel: 10, maxFuel: 10,
      stageFuel: { upper: 10, lower: 0, booster: 0 },
      stageMaxFuel: { upper: 10, lower: 0, booster: 0 },
      cargo: { iron: 0, ice: 0, crystal: 0 }, capacity: 30, hull: 100,
      thrusting: false, status: 'docked', landedBodyId: 'home',
    },
    flight: {
      time: 0, distance: home.radius + PHYSICS.shipRadius, mined: 0, separated: false,
      activeStage: 'upper', boostersAttached: false,
      miningCooldown: 0, landingAngle: -Math.PI / 2, telemetry: null, aero: null,
      trajectory: [], apsisMarkers: { pe: null, ap: null, impact: null },
    },
    asteroids: asteroidsAtTime(asteroids, home, 0),
    debris: [],
    log: [],
    lastMessage: '检查火箭配置，准备在母星发射台点火升空。',
  };
}

function isValidSave(saved) {
  const finite = (object, keys) => object && keys.every(key => Number.isFinite(object[key]));
  const resources = object => finite(object, ['iron', 'ice', 'crystal']) && Object.values(object).every(value => value >= 0);
  if (![4, 5].includes(saved?.version) || !['hangar', 'flight'].includes(saved.phase)) return false;
  if (!finite(saved, ['credits', 'science'])) return false;
  if (!finite(saved.ship, ['x', 'y', 'vx', 'vy', 'angle', 'fuel', 'maxFuel', 'hull', 'capacity', 'throttle', 'appliedThrottle', 'angularVelocity', 'heat'])) return false;
  if (typeof saved.ship.sas !== 'boolean' || typeof saved.ship.chuteDeployed !== 'boolean') return false;
  if (!['off', 'damp', 'prograde', 'retrograde'].includes(saved.ship.sasMode)) return false;
  if (!finite(saved.world, ['time', 'miningReach'])) return false;
  if (!finite(saved.flight, ['time', 'distance', 'mined', 'miningCooldown'])) return false;
  if (!finite(saved.stats, ['launches', 'recovered', 'maxDistance', 'maxAltitude', 'orbitsAchieved', 'flights', 'landings', 'moonLandings', 'surfaceSamples', 'terminated'])) return false;
  if (!resources(saved.ship.cargo) || !resources(saved.inventory)) return false;
  if (!['docked', 'flying', 'landed', 'crashed'].includes(saved.ship.status)) return false;
  if (saved.ship.fuel < 0 || saved.ship.maxFuel <= 0 || saved.ship.fuel > saved.ship.maxFuel + 1e-6 || saved.ship.capacity <= 0) return false;
  if (!Array.isArray(saved.world.bodies) || saved.world.bodies.length !== 2) return false;
  if (!Array.isArray(saved.asteroids) || !Array.isArray(saved.debris) || !Array.isArray(saved.log)) return false;
  if (!saved.loadout) return false;
  const baseSlotsValid = ['engine', 'tank', 'cargo', 'tool'].every(slot => MODULES[slot].some(m => m.id === saved.loadout[slot]));
  if (!baseSlotsValid) return false;
  if (saved.version === 5) {
    const l = saved.loadout;
    if (!Number.isFinite(l.upperTanks) || l.upperTanks < 1 || l.upperTanks > 3) return false;
    if (!Number.isFinite(l.lowerTanks) || l.lowerTanks < 1 || l.lowerTanks > 3) return false;
    if (l.lowerEngine !== 'none' && !MODULES.engine.some(m => m.id === l.lowerEngine)) return false;
    if (!MODULES.tank.some(m => m.id === l.lowerTank)) return false;
    if (!MODULES.booster.some(m => m.id === l.booster)) return false;
  }
  if (!Array.isArray(saved.research) || !Array.isArray(saved.claimedMissions) || !Array.isArray(saved.ownedModules)) return false;
  if (!['home', 'moon'].every(id => saved.world.bodies.some(b => b.id === id))) return false;
  if (!saved.world.bodies.every(b => finite(b, ['x', 'y', 'vx', 'vy', 'radius', 'mu', 'samplesRemaining']) && b.radius > 0 && b.mu > 0)) return false;
  if (!saved.asteroids.every(r => finite(r, ['x', 'y', 'radius', 'remaining', 'orbitRadius', 'orbitPhase']) && r.radius > 0)) return false;
  if (['landed', 'crashed'].includes(saved.ship.status) && (!['home', 'moon'].includes(saved.ship.landedBodyId) || !Number.isFinite(saved.flight.landingAngle))) return false;
  return true;
}

function migrateSave(saved) {
  const s = JSON.parse(JSON.stringify(saved));
  const wasV4 = s.version === 4;
  s.version = 5;
  s.loadout = {
    engine: s.loadout.engine || 'sparrow',
    tank: s.loadout.tank || 'standard',
    upperTanks: clamp(Math.round(s.loadout.upperTanks || 1), 1, 3),
    lowerEngine: s.loadout.lowerEngine || 'none',
    lowerTank: s.loadout.lowerTank || 'standard',
    lowerTanks: clamp(Math.round(s.loadout.lowerTanks || 1), 1, 3),
    booster: s.loadout.booster || 'none',
    cargo: s.loadout.cargo || 'small',
    tool: s.loadout.tool || 'drill',
  };
  if (!s.ownedModules.includes('none')) s.ownedModules.push('none');
  const upperTankMod = MODULES.tank.find(m => m.id === s.loadout.tank) || MODULES.tank[0];
  const lowerTankMod = MODULES.tank.find(m => m.id === s.loadout.lowerTank) || MODULES.tank[0];
  const hasLower = s.loadout.lowerEngine !== 'none';
  const upperMax = upperTankMod.fuel * s.loadout.upperTanks;
  const lowerMax = hasLower ? lowerTankMod.fuel * s.loadout.lowerTanks : 0;

  if (wasV4 && s.phase === 'flight' && s.research.includes('staging') && !s.flight.separated && s.loadout.booster === 'none') {
    s.loadout.booster = 'b04';
    if (!s.ownedModules.includes('b04')) s.ownedModules.push('b04');
  }
  const boosterMod = MODULES.booster.find(m => m.id === s.loadout.booster) || MODULES.booster[0];
  const boosterMax = boosterMod.fuel;

  if (!s.flight.activeStage) {
    s.flight.activeStage = hasLower && !s.flight.separated ? 'lower' : 'upper';
  }
  if (typeof s.flight.boostersAttached !== 'boolean') {
    s.flight.boostersAttached = boosterMod.id !== 'none' && !(wasV4 && s.flight.separated);
  }

  if (!s.ship.stageMaxFuel || !s.ship.stageFuel) {
    const totalFuel = clamp(Number(s.ship.fuel) || 0, 0, upperMax + lowerMax + boosterMax);
    const activeBoosterMax = s.flight.boostersAttached ? boosterMax : 0;
    const boosterFuel = Math.min(activeBoosterMax, Math.max(0, totalFuel - upperMax));
    const upperFuel = Math.min(upperMax, totalFuel - boosterFuel);
    s.ship.stageMaxFuel = { upper: upperMax, lower: lowerMax, booster: activeBoosterMax };
    s.ship.stageFuel = { upper: upperFuel, lower: 0, booster: boosterFuel };
  }
  return s;
}

export function createGame(options = {}) {
  let storage = options.storage;
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { storage = null; }
  }
  const seed = Number.isFinite(options.seed) ? options.seed : 742019;
  let state = initialState(seed);
  try {
    const saved = JSON.parse(storage?.getItem(SAVE_KEY) || 'null');
    if (isValidSave(saved)) state = migrateSave(saved);
  } catch { /* ignore invalid storage */ }

  const listeners = new Set();

  function save() {
    try {
      storage?.setItem(SAVE_KEY, JSON.stringify(state));
      return { ok: true, message: '航行记录已保存' };
    } catch {
      return { ok: false, message: '浏览器存储不可用，当前进度仍保留在本次会话中' };
    }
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
  const clampTanks = value => clamp(Math.round(Number(value) || 1), 1, 3);
  const getLoadoutModules = () => {
    const l = state.loadout;
    const upperEngine = MODULES.engine.find(m => m.id === l.engine) || MODULES.engine[0];
    const upperTank = MODULES.tank.find(m => m.id === l.tank) || MODULES.tank[0];
    const upperTanks = clampTanks(l.upperTanks);
    const lowerEngine = l.lowerEngine && l.lowerEngine !== 'none'
      ? MODULES.engine.find(m => m.id === l.lowerEngine) || null
      : null;
    const lowerTank = MODULES.tank.find(m => m.id === l.lowerTank) || MODULES.tank[0];
    const lowerTanks = clampTanks(l.lowerTanks);
    const booster = MODULES.booster.find(m => m.id === l.booster) || MODULES.booster[0];
    const cargo = MODULES.cargo.find(m => m.id === l.cargo) || MODULES.cargo[0];
    const tool = MODULES.tool.find(m => m.id === l.tool) || MODULES.tool[0];
    return { upperEngine, upperTank, upperTanks, lowerEngine, lowerTank, lowerTanks, booster, cargo, tool };
  };

  function getStats() {
    const m = getLoadoutModules();
    const inHangar = state.phase === 'hangar';
    const hasLowerStage = Boolean(m.lowerEngine) && (inHangar || state.flight.activeStage === 'lower');
    const boosterActive = m.booster.id !== 'none' && (inHangar || Boolean(state.flight.boostersAttached));

    const upperMaxFuel = m.upperTank.fuel * m.upperTanks;
    const lowerMaxFuel = m.lowerEngine ? m.lowerTank.fuel * m.lowerTanks : 0;
    const boosterMaxFuel = m.booster.id !== 'none' ? m.booster.fuel : 0;

    const sf = state.ship.stageFuel || { upper: upperMaxFuel, lower: lowerMaxFuel, booster: boosterMaxFuel };
    const upperFuel = inHangar ? upperMaxFuel : clamp(sf.upper ?? 0, 0, upperMaxFuel);
    const lowerFuel = !hasLowerStage ? 0 : (inHangar ? lowerMaxFuel : clamp(sf.lower ?? 0, 0, lowerMaxFuel));
    const boosterFuel = !boosterActive ? 0 : (inHangar ? boosterMaxFuel : clamp(sf.booster ?? 0, 0, boosterMaxFuel));

    const upperDry = PHYSICS.podDryMass
      + m.upperEngine.mass
      + m.upperTank.mass * m.upperTanks
      + m.cargo.mass
      + m.tool.mass
      + cargoCount() * PHYSICS.cargoUnitMass;
    const lowerDry = hasLowerStage ? (PHYSICS.interstageMass + m.lowerEngine.mass + m.lowerTank.mass * m.lowerTanks) : 0;
    const boosterDry = boosterActive ? m.booster.mass : 0;
    const dryMass = upperDry + lowerDry + boosterDry;
    const fuelCapacity = upperMaxFuel + (hasLowerStage ? lowerMaxFuel : 0) + (boosterActive ? boosterMaxFuel : 0);
    const propellantMass = upperFuel + lowerFuel + boosterFuel;
    const mass = dryMass + propellantMass;

    const activeCore = hasLowerStage ? m.lowerEngine : m.upperEngine;
    const boosterFiring = boosterActive && (inHangar || boosterFuel > 1e-6);
    const thrustVac = activeCore.thrust + (boosterFiring ? m.booster.thrust : 0);
    const thrustSL = activeCore.thrustSL + (boosterFiring ? m.booster.thrustSL : 0);
    const momentOfInertia = (mass * PHYSICS.shipRadius ** 2) / 2;

    // Sequential multi-stage Tsiolkovsky Δv in vacuum
    let deltaV = 0;
    let curDry = dryMass;
    let remUpper = upperFuel;
    let remLower = lowerFuel;
    let remBoost = boosterFuel;

    if (boosterActive && remBoost > 1e-6) {
      const m0 = curDry + remUpper + remLower + remBoost;
      const coreFuelAvail = hasLowerStage ? remLower : remUpper;
      const mDotCore = activeCore.thrust / (activeCore.ispVac * PHYSICS.g0);
      const mDotBoost = m.booster.thrust / (m.booster.ispVac * PHYSICS.g0);
      const tBoost = mDotBoost > 0 ? remBoost / mDotBoost : 0;
      const coreUsed = Math.min(coreFuelAvail, mDotCore * tBoost);
      const boostUsed = mDotCore > 0 && coreFuelAvail < mDotCore * tBoost
        ? mDotBoost * (coreFuelAvail / mDotCore)
        : remBoost;
      const ispCombined = (activeCore.thrust + m.booster.thrust) / ((mDotCore + mDotBoost) * PHYSICS.g0);
      const prop1 = boostUsed + coreUsed;
      if (prop1 > 1e-6 && m0 > m0 - prop1) {
        deltaV += ispCombined * PHYSICS.g0 * Math.log(m0 / (m0 - prop1));
      }
      remBoost = Math.max(0, remBoost - boostUsed);
      if (hasLowerStage) remLower = Math.max(0, remLower - coreUsed);
      else remUpper = Math.max(0, remUpper - coreUsed);
      if (remBoost <= 1e-5) curDry -= boosterDry;
    }

    if (hasLowerStage) {
      if (remLower > 1e-6) {
        const mStart = curDry + remUpper + remLower + remBoost;
        const mEnd = mStart - remLower;
        if (mStart > mEnd) deltaV += m.lowerEngine.ispVac * PHYSICS.g0 * Math.log(mStart / mEnd);
        remLower = 0;
      }
      curDry -= lowerDry;
    }

    if (remUpper > 1e-6) {
      const mStart = curDry + remUpper + remBoost;
      const mEnd = curDry + remBoost;
      if (mStart > mEnd) deltaV += m.upperEngine.ispVac * PHYSICS.g0 * Math.log(mStart / mEnd);
    }

    return {
      mass,
      dryMass,
      thrust: thrustVac,
      thrustSL,
      ispVac: activeCore.ispVac,
      ispSL: activeCore.ispSL,
      twr: thrustSL / (mass * PHYSICS.g0),
      fuel: propellantMass,
      maxFuel: fuelCapacity,
      capacity: m.cargo.capacity,
      yield: m.tool.yield,
      deltaV,
      cargoUsed: cargoCount(),
      speed: orbitalTelemetry(state.ship, state.world.bodies)?.speed ?? Math.hypot(state.ship.vx, state.ship.vy),
      acceleration: thrustVac / mass,
      momentOfInertia,
      angularAcceleration: PHYSICS.attitudeTorque / momentOfInertia,
      angularMomentum: momentOfInertia * state.ship.angularVelocity,
      hasBooster: boosterActive,
      hasLowerStage,
      activeStage: inHangar ? (m.lowerEngine ? 'lower' : 'upper') : state.flight.activeStage,
      boostersAttached: boosterActive,
      upperTanks: m.upperTanks,
      lowerTanks: m.lowerTanks,
      stageFuel: { upper: upperFuel, lower: lowerFuel, booster: boosterFuel },
      stageMaxFuel: { upper: upperMaxFuel, lower: lowerMaxFuel, booster: boosterMaxFuel },
    };
  }

  function reconcileShipSpecs() {
    const m = getLoadoutModules();
    state.ship.capacity = m.cargo.capacity;
    if (!state.ship.stageMaxFuel) state.ship.stageMaxFuel = { upper: 0, lower: 0, booster: 0 };
    if (!state.ship.stageFuel) state.ship.stageFuel = { upper: 0, lower: 0, booster: 0 };
    const upperMax = m.upperTank.fuel * m.upperTanks;
    const lowerMax = m.lowerEngine ? m.lowerTank.fuel * m.lowerTanks : 0;
    const boosterMax = m.booster.id !== 'none' ? m.booster.fuel : 0;

    if (state.phase === 'hangar') {
      state.flight.activeStage = m.lowerEngine ? 'lower' : 'upper';
      state.flight.boostersAttached = m.booster.id !== 'none';
      state.ship.stageMaxFuel = { upper: upperMax, lower: lowerMax, booster: boosterMax };
      state.ship.stageFuel = { upper: upperMax, lower: lowerMax, booster: boosterMax };
    } else {
      const hasLower = Boolean(m.lowerEngine) && state.flight.activeStage === 'lower';
      const hasBoost = m.booster.id !== 'none' && Boolean(state.flight.boostersAttached);
      state.ship.stageMaxFuel = {
        upper: upperMax,
        lower: hasLower ? lowerMax : 0,
        booster: hasBoost ? boosterMax : 0,
      };
      state.ship.stageFuel = {
        upper: clamp(state.ship.stageFuel.upper ?? 0, 0, upperMax),
        lower: hasLower ? clamp(state.ship.stageFuel.lower ?? 0, 0, lowerMax) : 0,
        booster: hasBoost ? clamp(state.ship.stageFuel.booster ?? 0, 0, boosterMax) : 0,
      };
    }

    const stats = getStats();
    state.ship.maxFuel = Math.max(0.1, stats.maxFuel);
    state.ship.fuel = clamp(stats.fuel, 0, state.ship.maxFuel);
    return stats;
  }

  function equip(slot, id) {
    if (state.phase !== 'hangar') return result(false, '请先返回基地，再调整装配');
    if (slot === 'lowerEngine') {
      if (id !== 'none' && !state.research.includes('staging')) {
        return result(false, '请先在研发中心解锁「多级火箭与助推」');
      }
      if (id === 'none') {
        state.loadout.lowerEngine = 'none';
        reconcileShipSpecs();
        return result(true, '已卸除一级芯级引擎，恢复单级构型');
      }
      const item = MODULES.engine.find(m => m.id === id);
      if (!item) return result(false, '未找到该引擎');
      if (item.requires && !state.research.includes(item.requires)) return result(false, '请先在研发中心解锁对应技术');
      if (!state.ownedModules.includes(id)) {
        if (state.credits < item.cost) return result(false, '信用点不足');
        state.credits -= item.cost;
        state.ownedModules.push(id);
      }
      state.loadout.lowerEngine = id;
      reconcileShipSpecs();
      return result(true, `一级引擎已装配 ${item.name}`);
    }

    if (slot === 'lowerTank') {
      if (!state.research.includes('staging')) return result(false, '请先在研发中心解锁「多级火箭与助推」');
      const item = MODULES.tank.find(m => m.id === id);
      if (!item) return result(false, '未找到该推进剂舱');
      if (item.requires && !state.research.includes(item.requires)) return result(false, '请先在研发中心解锁对应技术');
      if (!state.ownedModules.includes(id)) {
        if (state.credits < item.cost) return result(false, '信用点不足');
        state.credits -= item.cost;
        state.ownedModules.push(id);
      }
      state.loadout.lowerTank = id;
      reconcileShipSpecs();
      return result(true, `一级储罐已装配 ${item.name}`);
    }

    const item = MODULES[slot]?.find(m => m.id === id);
    if (!item) return result(false, '未找到该模块');
    if (item.requires && !state.research.includes(item.requires)) return result(false, '请先在研发中心解锁对应技术');
    if (!state.ownedModules.includes(id)) {
      if (state.credits < item.cost) return result(false, '信用点不足');
      state.credits -= item.cost;
      state.ownedModules.push(id);
    }
    state.loadout[slot] = id;
    reconcileShipSpecs();
    return result(true, `已装配 ${item.name}`);
  }

  function setTankStack(stageKey, count) {
    if (state.phase !== 'hangar') return result(false, '请先返回基地，再调整叠层节数');
    if (stageKey === 'lower' && !state.research.includes('staging')) {
      return result(false, '请先在研发中心解锁「多级火箭与助推」');
    }
    const next = clampTanks(count);
    if (stageKey === 'lower') {
      state.loadout.lowerTanks = next;
      reconcileShipSpecs();
      return result(true, `一级推进剂舱已调整为 ${next} 节叠放`);
    }
    state.loadout.upperTanks = next;
    reconcileShipSpecs();
    return result(true, `上面级推进剂舱已调整为 ${next} 节叠放`);
  }

  function launch() {
    if (state.phase !== 'hangar') return result(false, '飞船已在航行中');
    state.phase = 'flight';
    const m = getLoadoutModules();
    state.flight.separated = false;
    state.flight.activeStage = m.lowerEngine ? 'lower' : 'upper';
    state.flight.boostersAttached = m.booster.id !== 'none';
    const stats = getStats();
    const home = state.world.bodies.find(b => b.id === 'home');
    state.stats.launches++;
    state.ship = {
      x: 0,
      y: -(home.radius + PHYSICS.shipRadius),
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      ...initialControls(),
      fuel: stats.fuel,
      maxFuel: Math.max(0.1, stats.maxFuel),
      stageFuel: { ...stats.stageFuel },
      stageMaxFuel: { ...stats.stageMaxFuel },
      cargo: { iron: 0, ice: 0, crystal: 0 },
      capacity: stats.capacity,
      hull: 100,
      thrusting: false,
      status: 'landed',
      landedBodyId: 'home',
    };
    state.flight = {
      time: 0,
      distance: home.radius + PHYSICS.shipRadius,
      mined: 0,
      separated: false,
      activeStage: m.lowerEngine ? 'lower' : 'upper',
      boostersAttached: m.booster.id !== 'none',
      miningCooldown: 0,
      landingAngle: -Math.PI / 2,
      telemetry: null,
      aero: null,
      trajectory: [],
      apsisMarkers: { pe: null, ap: null, impact: null },
    };
    reconcileShipSpecs();
    refreshFlight(true);
    return result(true, '飞船已在发射台就绪：推满油门即可离地升空（W / ↑ 或油门滑杆）');
  }

  function getNearestAsteroid() {
    let nearest = null;
    for (const rock of state.asteroids) {
      if (rock.remaining <= 0) continue;
      const d = distance(state.ship, rock);
      if (!nearest || d < nearest.distance) {
        nearest = { ...rock, distance: d, inRange: d <= rock.radius + state.world.miningReach };
      }
    }
    return nearest;
  }

  function collect() {
    if (state.phase !== 'flight') return result(false, '请先发射飞船');
    if (state.ship.status === 'crashed') return result(false, '飞船已失事，请终止本次任务');
    if (state.ship.status === 'landed') return sampleSurface();
    if (cargoCount() >= state.ship.capacity) return result(false, '货舱已满，请返回母星着陆回收');
    const target = getNearestAsteroid();
    if (!target?.inRange) return result(false, '距离小行星太远，请靠近至采集圈内后按 E');
    if (state.flight.miningCooldown > 0) return { ok: false, message: '采集器冷却中' };
    const rock = state.asteroids.find(a => a.id === target.id);
    const amount = Math.min(getStats().yield, rock.remaining, state.ship.capacity - cargoCount());
    rock.remaining -= amount;
    state.ship.cargo[rock.resource] += amount;
    state.flight.mined += amount;
    state.flight.miningCooldown = 0.7;
    const label = { iron: '铁矿', ice: '冰晶', crystal: '稀有晶体' }[rock.resource];
    return result(true, `采集成功 +${amount} ${label} · 货舱 ${cargoCount()}/${state.ship.capacity}`);
  }

  function sampleSurface() {
    if (state.phase !== 'flight' || state.ship.status !== 'landed') return result(false, '需要先在天体表面安全着陆');
    const body = state.world.bodies.find(b => b.id === state.ship.landedBodyId);
    if (state.flight.miningCooldown > 0) return { ok: false, message: '采集器冷却中' };
    const amount = Math.min(getStats().yield, body.samplesRemaining, state.ship.capacity - cargoCount());
    if (amount <= 0) return result(false, '货舱已满或此处样本已采尽');
    body.samplesRemaining -= amount;
    state.ship.cargo[body.resource] += amount;
    state.flight.mined += amount;
    state.stats.surfaceSamples += amount;
    state.flight.miningCooldown = 0.7;
    return result(true, `地表采样成功：${body.name} +${amount} ${body.resource === 'crystal' ? '稀有晶体' : '铁矿'}`);
  }

  function recover() {
    if (state.phase !== 'flight') return result(false, '飞船已停靠基地');
    if (state.ship.status === 'crashed') return result(false, '坠毁的飞船无法回收，请终止任务');
    if (state.ship.status !== 'landed' || state.ship.landedBodyId !== 'home') {
      return result(false, '需要在母星表面安全着陆后才可回收航天器');
    }
    let income = 0;
    const count = cargoCount();
    for (const [type, amount] of Object.entries(state.ship.cargo)) {
      state.inventory[type] += amount;
      income += amount * RESOURCE_VALUES[type];
    }
    state.credits += income;
    state.science += Math.floor(count / 2);
    state.stats.recovered += count;
    state.stats.flights++;
    resetShipToPad();
    return result(true, `回收成功！${count} 单位矿物 · +${income} 信用点 · +${Math.floor(count / 2)} 科研点`);
  }

  function resetShipToPad() {
    const home = state.world.bodies.find(b => b.id === 'home');
    const m = getLoadoutModules();
    state.phase = 'hangar';
    state.flight.separated = false;
    state.flight.activeStage = m.lowerEngine ? 'lower' : 'upper';
    state.flight.boostersAttached = m.booster.id !== 'none';
    const stats = getStats();
    Object.assign(state.ship, {
      x: 0,
      y: -(home.radius + PHYSICS.shipRadius),
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      ...initialControls(),
      fuel: stats.fuel,
      maxFuel: Math.max(0.1, stats.maxFuel),
      stageFuel: { ...stats.stageFuel },
      stageMaxFuel: { ...stats.stageMaxFuel },
      capacity: stats.capacity,
      hull: 100,
      thrusting: false,
      status: 'docked',
      landedBodyId: 'home',
      cargo: { iron: 0, ice: 0, crystal: 0 },
    });
    reconcileShipSpecs();
  refreshFlight(true);
  }

  function terminateMission() {
    if (state.phase !== 'flight') return result(false, '飞船已在发射准备台');
    state.stats.terminated++;
    resetShipToPad();
    return result(true, '任务已终止，本次未回收货物已损失，可重新组装并发射新飞船');
  }

  function research(id) {
    const tech = RESEARCH.find(r => r.id === id);
    if (!tech) return result(false, '未找到该研发项目');
    if (state.research.includes(id)) return result(false, '该技术已研发完成');
    if (state.science < tech.cost) return result(false, `科研点不足，需要 ${tech.cost} 点`);
    state.science -= tech.cost;
    state.research.push(id);
    return result(true, `研发完成：${tech.name}`);
  }

  function claimMission(id) {
    const mission = MISSIONS.find(m => m.id === id);
    if (!mission) return result(false, '未找到该任务');
    if (state.claimedMissions.includes(id)) return result(false, '任务奖励已领取');
    if (state.stats[mission.metric] < mission.target) return result(false, '任务目标尚未完成');
    state.claimedMissions.push(id);
    state.credits += mission.credits;
    state.science += mission.science;
    return result(true, `合约完成：${mission.name} · +${mission.credits} 信用点 · +${mission.science} 科研点`);
  }

  function setThrottle(value, { silent = false } = {}) {
    if (state.phase !== 'flight' || state.ship.status === 'crashed') return result(false, '需要可操纵的在航飞船才能调整油门');
    if (!Number.isFinite(value)) return result(false, '油门需要 0 到 1 之间的数值');
    state.ship.throttle = clamp(value, 0, 1);
    const message = '手动油门 ' + Math.round(state.ship.throttle * 100) + '%';
    return silent ? { ok: true, message } : result(true, message);
  }

  function setSAS(enabled) {
    if (typeof enabled !== 'boolean') return result(false, 'SAS 设置需要布尔值');
    state.ship.sas = enabled;
    if (!enabled) state.ship.sasMode = 'off';
    else if (state.ship.sasMode === 'off') state.ship.sasMode = 'damp';
    return result(true, enabled ? 'SAS 稳定已开启' : 'SAS 已关闭：保持自由角动量旋转');
  }

  function setSASMode(mode) {
    if (!['off', 'damp', 'prograde', 'retrograde'].includes(mode)) return result(false, '无效的 SAS 模式');
    state.ship.sasMode = mode;
    state.ship.sas = mode !== 'off';
    const names = { off: 'SAS 关闭', damp: 'SAS 姿态阻尼', prograde: 'SAS 顺行锁定', retrograde: 'SAS 逆行锁定' };
    return result(true, names[mode]);
  }

  function deployChute() {
    if (state.phase !== 'flight' || state.ship.status !== 'flying') return result(false, '仅在飞行中可展开降落伞');
    if (state.ship.chuteDeployed) return result(true, '降落伞已处于展开状态');
    const atmo = computeAtmosphere(state.ship, state.world.bodies);
    if (atmo.density <= 0) return result(false, '当前处于真空环境，无法使用降落伞');
    const body = state.world.bodies.find(b => b.id === atmo.bodyId);
    const airSpeed = Math.hypot(state.ship.vx - body.vx, state.ship.vy - body.vy);
    if (atmo.altitude > PHYSICS.chuteMaxAlt) return result(false, `高度过高：需降至 ${PHYSICS.chuteMaxAlt} m 以下再开伞`);
    if (airSpeed > PHYSICS.chuteMaxSpeed) return result(false, `空速过快（${Math.round(airSpeed)} m/s）：需减速至 ${PHYSICS.chuteMaxSpeed} m/s 以下再开伞`);
    state.ship.chuteDeployed = true;
    return result(true, atmo.altitude > 3000 ? '减速引导伞已展开！将在 3,000 m 以下完全打开主伞' : '主降落伞已完全展开！');
  }

  function separate() {
    if (state.phase !== 'flight') return result(false, '发射后才能执行级间分离');
    if (state.ship.status === 'crashed') return result(false, '飞船已失事，无法分离');
    const m = getLoadoutModules();
    const canDropBooster = state.flight.boostersAttached && m.booster.id !== 'none';
    const canDropLower = state.flight.activeStage === 'lower' && Boolean(m.lowerEngine);

    if (canDropBooster) {
      state.flight.boostersAttached = false;
      state.ship.stageFuel.booster = 0;
      if (!canDropLower) state.flight.separated = true;
      reconcileShipSpecs();

      const nx = -Math.sin(state.ship.angle);
      const ny = Math.cos(state.ship.angle);
      const backX = -Math.cos(state.ship.angle) * 4;
      const backY = -Math.sin(state.ship.angle) * 4;
      for (const side of [-1, 1]) {
        state.debris.push({
          x: state.ship.x + nx * side * 6 + backX,
          y: state.ship.y + ny * side * 6 + backY,
          vx: state.ship.vx + nx * side * 3.2 + backX * 0.8,
          vy: state.ship.vy + ny * side * 3.2 + backY * 0.8,
          angle: state.ship.angle,
          angularVelocity: side * 0.6,
          kind: 'booster',
        });
      }
      return result(true, '侧挂助推器已分离！船体减重，残骸沿弹道自由下落');
    }

    if (canDropLower) {
      state.flight.activeStage = 'upper';
      state.flight.separated = true;
      state.ship.stageFuel.lower = 0;
      reconcileShipSpecs();

      const backX = -Math.cos(state.ship.angle) * 6;
      const backY = -Math.sin(state.ship.angle) * 6;
      state.debris.push({
        x: state.ship.x + backX,
        y: state.ship.y + backY,
        vx: state.ship.vx + backX * 1.2,
        vy: state.ship.vy + backY * 1.2,
        angle: state.ship.angle,
        angularVelocity: 0.4,
        kind: 'stage',
      });
      return result(true, '一级箭体已分离！上面级引擎就绪');
    }

    return result(false, '当前没有可分离的助推器或下面级');
  }

  let forecastClock = 0;

  function getTelemetry() {
    return orbitalTelemetry(state.ship, state.world.bodies);
  }

  function predictTrajectory({ duration, step } = {}) {
    if (state.ship.status !== 'flying') {
      return { refBodyId: null, points: [], pePoint: null, apPoint: null, impactPoint: null };
    }
    const tele = getTelemetry();
    const refBodyId = tele?.bodyId || 'home';
    const startRef = state.world.bodies.find(b => b.id === refBodyId) || state.world.bodies[0];
    const autoDuration = duration
      ? clamp(Number(duration), 1, 12000)
      : tele?.orbitType === 'elliptic' && tele.period
        ? clamp(tele.period * 1.05, 120, 9000)
        : tele?.orbitType === 'escape'
          ? 2400
          : 900;
    const sampleStep = step ? clamp(Number(step), 0.2, 60) : autoDuration / 110;
    const ship = { ...state.ship };
    const stats = getStats();
    const points = [{ x: ship.x, y: ship.y, relX: ship.x - startRef.x, relY: ship.y - startRef.y, time: 0 }];

    let time = 0;
    let nextPoint = sampleStep;
    let impactPoint = null;
    let pePoint = null;
    let apPoint = null;
    let minR = Infinity;
    let maxR = -Infinity;

    while (time < autoDuration) {
      const bodies = bodiesAtTime(state.world.bodies, state.world.time + time);
      const inAtmo = bodies.some(b => b.atmoHeight && distance(ship, b) - b.radius < b.atmoHeight);
      const h = Math.min(inAtmo ? 0.5 : 3.0, autoDuration - time);
      const futureBodies = bodiesAtTime(state.world.bodies, state.world.time + time + h);
      const aero = inAtmo ? computeAero(ship, bodies, { mass: stats.mass, chuteDeployed: ship.chuteDeployed }) : { ax: 0, ay: 0 };
      integrateCoast(ship, h, bodies, futureBodies, { x: aero.ax, y: aero.ay });
      time += h;

      const refBody = futureBodies.find(b => b.id === refBodyId) || futureBodies[0];
      const relX = ship.x - refBody.x;
      const relY = ship.y - refBody.y;
      const r = Math.hypot(relX, relY);
      if (r < minR) { minR = r; pePoint = { x: ship.x, y: ship.y, relX, relY, alt: r - refBody.radius }; }
      if (r > maxR) { maxR = r; apPoint = { x: ship.x, y: ship.y, relX, relY, alt: r - refBody.radius }; }

      const hit = futureBodies.some(body => distance(ship, body) <= body.radius + PHYSICS.shipRadius);
      if (time + 1e-8 >= nextPoint || hit || time + 1e-8 >= autoDuration) {
        points.push({ x: ship.x, y: ship.y, relX, relY, time });
        nextPoint += sampleStep;
      }
      if (hit) {
        impactPoint = { x: ship.x, y: ship.y, relX, relY, time };
        break;
      }
    }
    return { refBodyId, points, pePoint, apPoint, impactPoint };
  }

  function refreshFlight(forecast = false) {
    state.flight.distance = distance(state.ship);
    const tele = getTelemetry();
    state.flight.telemetry = tele;
    const stats = getStats();
    state.flight.aero = computeAero(state.ship, state.world.bodies, {
      mass: stats.mass,
      chuteDeployed: state.ship.chuteDeployed,
    });
    if (tele && state.phase === 'flight' && state.ship.status === 'flying') {
      if (tele.bodyId === 'home') {
        state.stats.maxAltitude = Math.max(state.stats.maxAltitude, Math.max(0, tele.altitude));
        if (tele.orbitType === 'elliptic' && tele.periapsis >= 12000) {
          state.stats.orbitsAchieved = Math.max(state.stats.orbitsAchieved, 1);
        }
      }
    }
    if (forecast) {
      const pred = predictTrajectory();
      state.flight.trajectoryBodyId = pred.refBodyId;
      state.flight.trajectory = pred.points;
      state.flight.apsisMarkers = {
        pe: pred.pePoint,
        ap: pred.apPoint,
        impact: pred.impactPoint,
      };
    }
  }

  function rotate(dt, turn = 0, targetAngle = null, aeroTorque = 0) {
    const ship = state.ship;
    const stats = getStats();
    const maximum = stats.angularAcceleration;
    let wheelAccel = turn * maximum;

    if (targetAngle !== null) {
      const desiredRate = clamp(wrapAngle(targetAngle - ship.angle) * 4, -PHYSICS.guidanceTurnRate, PHYSICS.guidanceTurnRate);
      wheelAccel = clamp((desiredRate - ship.angularVelocity) / dt, -maximum, maximum);
    } else if (turn === 0 && ship.sas && ship.sasMode !== 'off') {
      if (ship.sasMode === 'prograde' || ship.sasMode === 'retrograde') {
        const tele = getTelemetry();
        const refBody = state.world.bodies.find(b => b.id === tele?.bodyId) || state.world.bodies[0];
        const rvx = ship.vx - refBody.vx;
        const rvy = ship.vy - refBody.vy;
        if (Math.hypot(rvx, rvy) > 0.5) {
          const desired = ship.sasMode === 'prograde' ? Math.atan2(rvy, rvx) : Math.atan2(-rvy, -rvx);
          const desiredRate = clamp(wrapAngle(desired - ship.angle) * 4, -PHYSICS.guidanceTurnRate, PHYSICS.guidanceTurnRate);
          wheelAccel = clamp((desiredRate - ship.angularVelocity) / dt, -maximum, maximum);
        } else {
          wheelAccel = clamp(-ship.angularVelocity / dt, -maximum, maximum);
        }
      } else {
        wheelAccel = clamp(-ship.angularVelocity / dt, -maximum, maximum);
      }
    }

    const aeroAccel = aeroTorque / stats.momentOfInertia;
    const totalAccel = wheelAccel + aeroAccel;
    const previous = ship.angularVelocity;
    ship.angularVelocity += totalAccel * dt;
    ship.angle = wrapAngle(ship.angle + (previous + ship.angularVelocity) * 0.5 * dt);
  }

  function collide() {
    const ship = state.ship;
    for (const body of state.world.bodies) {
      const r = distance(ship, body);
      const surface = body.radius + PHYSICS.shipRadius;
      if (r > surface) continue;

      const nx = (ship.x - body.x) / Math.max(r, 0.001);
      const ny = (ship.y - body.y) / Math.max(r, 0.001);
      const rvx = ship.vx - body.vx;
      const rvy = ship.vy - body.vy;
      const relativeSpeed = Math.hypot(rvx, rvy);
      const verticalSpeed = rvx * nx + rvy * ny;
      const horizontalSpeed = Math.abs(rvx * -ny + rvy * nx);

      ship.x = body.x + nx * surface;
      ship.y = body.y + ny * surface;
      ship.vx = body.vx;
      ship.vy = body.vy;
      ship.thrusting = false;
      ship.appliedThrottle = 0;
      ship.throttle = 0;
      ship.angularVelocity = 0;
      ship.chuteDeployed = false;

      if (relativeSpeed <= PHYSICS.landingSpeed) {
        ship.status = 'landed';
        ship.landedBodyId = body.id;
        state.flight.landingAngle = Math.atan2(ny, nx);
        ship.angle = state.flight.landingAngle;
        state.stats.landings++;
        if (body.id === 'moon') state.stats.moonLandings++;
        result(true, `已在${body.name}安全着陆（相对速度 ${relativeSpeed.toFixed(1)} m/s）；按 E 地表采样，${body.id === 'home' ? '可回收航天器或推进再次起飞' : '朝外推进可再次起飞'}`);
      } else {
        ship.status = 'crashed';
        ship.hull = 0;
        ship.landedBodyId = body.id;
        state.flight.landingAngle = Math.atan2(ny, nx);
        ship.cargo = { iron: 0, ice: 0, crystal: 0 };
        result(false, `撞击${body.name}：相对速度 ${relativeSpeed.toFixed(1)} m/s（水平 ${horizontalSpeed.toFixed(1)} / 垂直 ${verticalSpeed.toFixed(1)} m/s），超过 ${PHYSICS.landingSpeed} m/s 安全着陆速度，飞船失事`);
      }
      return true;
    }
    return false;
  }

  function advanceWorld(dt) {
    state.world.time += dt;
    state.world.bodies = bodiesAtTime(state.world.bodies, state.world.time);
    const home = state.world.bodies.find(b => b.id === 'home');
    state.asteroids = asteroidsAtTime(state.asteroids, home, state.world.time);
  }

  function advanceDebris(dt, oldBodies, futureBodies) {
    for (let i = state.debris.length - 1; i >= 0; i--) {
      const piece = state.debris[i];
      if (!Number.isFinite(piece.vx) || !Number.isFinite(piece.vy)) continue;
      const aero = computeAero(piece, oldBodies, { mass: PHYSICS.boosterDryMass, angle: piece.angle, angularVelocity: piece.angularVelocity || 0 });
      integrateCoast(piece, dt, oldBodies, futureBodies, { x: aero.ax, y: aero.ay });
      piece.angle = wrapAngle((piece.angle || 0) + (piece.angularVelocity || 0) * dt);
      if (futureBodies.some(b => distance(piece, b) <= b.radius + 3)) {
        state.debris.splice(i, 1);
      }
    }
  }

  function attachToSurface() {
    const body = state.world.bodies.find(b => b.id === state.ship.landedBodyId);
    if (!body) return;
    Object.assign(state.ship, {
      x: body.x + Math.cos(state.flight.landingAngle) * (body.radius + PHYSICS.shipRadius),
      y: body.y + Math.sin(state.flight.landingAngle) * (body.radius + PHYSICS.shipRadius),
      vx: body.vx,
      vy: body.vy,
    });
  }

  function tick(dt, input = {}) {
    if (state.phase !== 'flight' || !Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 10);
    const ship = state.ship;
    const flight = state.flight;
    const turn = controlValue(input.turn, -1, 1);
    const momentaryThrust = Object.hasOwn(input, 'thrust') ? controlValue(input.thrust, 0, 1) : null;
    if (input.brake) ship.throttle = 0;

    const atmoStart = computeAtmosphere(ship, state.world.bodies);
    const nearSurface = state.world.bodies.some(b => distance(ship, b) - b.radius < 5000);
    const isCoastOnly = ship.status === 'flying'
      && atmoStart.density === 0
      && !nearSurface
      && turn === 0
      && (momentaryThrust ?? ship.throttle) === 0
      && !input.brake
      && (!ship.sas || ship.sasMode === 'off' || (ship.sasMode === 'damp' && Math.abs(ship.angularVelocity) < 1e-4));

    const maxStep = isCoastOnly ? PHYSICS.coastStep : PHYSICS.step;
    const steps = Math.max(1, Math.ceil(dt / maxStep));
    const h = dt / steps;

    for (let i = 0; i < steps && state.phase === 'flight'; i++) {
      flight.time += h;
      flight.miningCooldown = Math.max(0, flight.miningCooldown - h);

      if (ship.status === 'crashed') {
        advanceWorld(h);
        attachToSurface();
        continue;
      }

      const stats = getStats();
      const m = getLoadoutModules();
      const atmo = computeAtmosphere(ship, state.world.bodies);
      const vacRatio = 1 - atmo.pressureRatio;
      const coreStageKey = (state.flight.activeStage === 'lower' && m.lowerEngine) ? 'lower' : 'upper';
      const coreEngine = coreStageKey === 'lower' ? m.lowerEngine : m.upperEngine;
      const coreHasFuel = (ship.stageFuel?.[coreStageKey] ?? 0) > 1e-6;
      const coreThrust = coreHasFuel
        ? (coreEngine.thrustSL + (coreEngine.thrust - coreEngine.thrustSL) * vacRatio)
        : 0;
      const coreIsp = coreEngine.ispSL + (coreEngine.ispVac - coreEngine.ispSL) * vacRatio;
      const coreFuelRate = coreThrust > 0 ? coreThrust / (coreIsp * PHYSICS.g0) : 0;

      const boosterFiring = Boolean(state.flight.boostersAttached) && m.booster.id !== 'none' && (ship.stageFuel?.booster ?? 0) > 1e-6;
      const boostThrust = boosterFiring
        ? (m.booster.thrustSL + (m.booster.thrust - m.booster.thrustSL) * vacRatio)
        : 0;
      const boostIsp = m.booster.ispSL + (m.booster.ispVac - m.booster.ispSL) * vacRatio;
      const boostFuelRate = boostThrust > 0 ? boostThrust / (boostIsp * PHYSICS.g0) : 0;

      const maxThrust = coreThrust + boostThrust;
      const maxFuelRate = coreFuelRate + boostFuelRate;

      const aero = ship.status === 'flying'
        ? computeAero(ship, state.world.bodies, { mass: stats.mass, chuteDeployed: ship.chuteDeployed })
        : { ax: 0, ay: 0, torque: 0, heatFlux: 0 };

      let thrust = 0;
      if (input.brake) {
        const refId = orbitalTelemetry(ship, state.world.bodies)?.bodyId;
        const refBody = state.world.bodies.find(b => b.id === refId) || { vx: 0, vy: 0 };
        const rvx = ship.vx - refBody.vx;
        const rvy = ship.vy - refBody.vy;
        const relSpeed = Math.hypot(rvx, rvy);
        if (relSpeed > 0.1) {
          const desiredAngle = Math.atan2(-rvy, -rvx);
          rotate(h, 0, desiredAngle, aero.torque);
          const alignment = Math.cos(wrapAngle(desiredAngle - ship.angle));
          thrust = alignment > 0.95 ? Math.min(1, relSpeed / ((maxThrust / stats.mass) * 0.3)) : 0;
        } else {
          rotate(h, turn, null, aero.torque);
          thrust = 0;
        }
      } else {
        if (ship.status === 'landed') {
          ship.angularVelocity = 0;
        } else {
          rotate(h, turn, null, aero.torque);
        }
        thrust = momentaryThrust ?? ship.throttle;
      }

      if (coreFuelRate > 0) {
        thrust = Math.min(thrust, ship.stageFuel[coreStageKey] / (coreFuelRate * h));
      } else if (boostFuelRate > 0) {
        thrust = Math.min(thrust, ship.stageFuel.booster / (boostFuelRate * h));
      } else {
        thrust = 0;
      }

      const acceleration = (maxThrust / stats.mass) * thrust;
      ship.thrusting = thrust > 0;
      ship.appliedThrottle = thrust;
      if (coreFuelRate > 0) {
        ship.stageFuel[coreStageKey] = Math.max(0, ship.stageFuel[coreStageKey] - thrust * coreFuelRate * h);
      }
      if (boostFuelRate > 0) {
        ship.stageFuel.booster = Math.max(0, ship.stageFuel.booster - thrust * boostFuelRate * h);
      }
      ship.fuel = ship.stageFuel.upper
        + (state.flight.activeStage === 'lower' && m.lowerEngine ? ship.stageFuel.lower : 0)
        + (state.flight.boostersAttached ? ship.stageFuel.booster : 0);

      if (ship.status === 'landed') {
        const body = state.world.bodies.find(b => b.id === ship.landedBodyId);
        const outward = Math.cos(ship.angle - flight.landingAngle) * acceleration;
        const localGravity = body.mu / (body.radius + PHYSICS.shipRadius) ** 2;
        if (outward > localGravity) {
          ship.status = 'flying';
          ship.landedBodyId = null;
          ship.chuteDeployed = false;
          ship.x += Math.cos(flight.landingAngle) * 0.05;
          ship.y += Math.sin(flight.landingAngle) * 0.05;
        } else {
          const oldBodies = state.world.bodies;
          advanceWorld(h);
          advanceDebris(h, oldBodies, state.world.bodies);
          attachToSurface();
          continue;
        }
      }

      // Thermal accumulation & radiative cooling
      const netHeat = aero.heatFlux * 16 - 3.5;
      ship.heat = clamp(ship.heat + netHeat * h, 0, 100);
      if (ship.heat >= 100) {
        ship.status = 'crashed';
        ship.hull = 0;
        ship.thrusting = false;
        ship.appliedThrottle = 0;
        ship.throttle = 0;
        ship.chuteDeployed = false;
        ship.cargo = { iron: 0, ice: 0, crystal: 0 };
        result(false, '再入气动热过载，船体结构解体失事');
        continue;
      }

      const force = {
        x: Math.cos(ship.angle) * acceleration + aero.ax,
        y: Math.sin(ship.angle) * acceleration + aero.ay,
      };
      const oldBodies = state.world.bodies;
      const futureBodies = bodiesAtTime(oldBodies, state.world.time + h);
      integrateCoast(ship, h, oldBodies, futureBodies, force);
      advanceWorld(h);
      advanceDebris(h, oldBodies, state.world.bodies);
      collide();
      flight.distance = distance(ship);
      state.stats.maxDistance = Math.max(state.stats.maxDistance, flight.distance);
    }

    if (state.phase === 'flight' && ship.status !== 'crashed' && input.mine && flight.miningCooldown <= 0 && cargoCount() < ship.capacity) {
      if (ship.status === 'landed' || getNearestAsteroid()?.inRange) collect();
    }

    forecastClock += dt;
    refreshFlight(forecastClock >= 0.45 || ship.status !== 'flying');
    if (forecastClock >= 0.45) forecastClock = 0;
  }

  reconcileShipSpecs();
  refreshFlight(true);

  let memSlots = {};
  function readSlotsMap() {
    if (!storage) return { ...memSlots };
    try {
      const parsed = JSON.parse(storage.getItem(SLOTS_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  function writeSlotsMap(map) {
    memSlots = map;
    if (!storage) return true;
    try {
      storage.setItem(SLOTS_KEY, JSON.stringify(map));
      return true;
    } catch {
      return false;
    }
  }
  function buildSummary(s) {
    const tele = s.flight?.telemetry || {};
    return {
      phase: s.phase,
      status: s.ship?.status || 'docked',
      bodyName: tele.bodyName || '母星 · 苍蓝',
      altitude: Math.max(0, Math.round(tele.altitude || 0)),
      credits: s.credits,
      science: s.science,
      launches: s.stats?.launches || 0,
      recovered: s.stats?.recovered || 0,
    };
  }
  function listSaves() {
    const map = readSlotsMap();
    return SLOT_META.map(meta => {
      const entry = map[meta.id];
      const valid = !!(entry?.state && isValidSave(entry.state));
      return {
        id: meta.id,
        name: meta.name,
        empty: !valid,
        label: valid ? (entry.label || '') : '',
        savedAt: valid ? entry.savedAt : null,
        summary: valid ? (entry.summary || buildSummary(entry.state)) : null,
      };
    });
  }
  function saveSlot(slotId = 'quick', label = '') {
    const meta = SLOT_META.find(m => m.id === slotId);
    if (!meta) return { ok: false, message: '未找到该存档槽位' };
    refreshFlight(false);
    const map = readSlotsMap();
    const cloned = JSON.parse(JSON.stringify(state));
    map[slotId] = {
      id: slotId,
      label: String(label || '').trim(),
      savedAt: Date.now(),
      summary: buildSummary(cloned),
      state: cloned,
    };
    const written = writeSlotsMap(map);
    save();
    if (!written) return { ok: false, message: '浏览器存储空间不足，存档失败' };
    const message = `已保存至「${meta.name}」`;
    listeners.forEach(fn => fn(state, { ok: true, message }));
    return { ok: true, message };
  }
  function loadSlot(slotId = 'quick') {
    const meta = SLOT_META.find(m => m.id === slotId);
    if (!meta) return { ok: false, message: '未找到该存档槽位' };
    const map = readSlotsMap();
    const entry = map[slotId];
    if (!entry?.state || !isValidSave(entry.state)) {
      return { ok: false, message: `「${meta.name}」没有有效存档` };
    }
    state = migrateSave(entry.state);
    reconcileShipSpecs();
    refreshFlight(true);
    save();
    const message = `已读取「${meta.name}」`;
    listeners.forEach(fn => fn(state, { ok: true, message }));
    return { ok: true, message };
  }
  function deleteSlot(slotId) {
    const meta = SLOT_META.find(m => m.id === slotId);
    if (!meta) return { ok: false, message: '未找到该存档槽位' };
    const map = readSlotsMap();
    delete map[slotId];
    writeSlotsMap(map);
    const message = `已删除「${meta.name}」`;
    listeners.forEach(fn => fn(state, { ok: true, message }));
    return { ok: true, message };
  }
  function exportSave() {
    return JSON.stringify({
      format: 'paper-orbit-save',
      version: 5,
      exportedAt: Date.now(),
      state: JSON.parse(JSON.stringify(state)),
    }, null, 2);
  }
  function importSave(jsonText) {
    try {
      const parsed = JSON.parse(String(jsonText || ''));
      const candidate = parsed?.state ?? parsed;
      if (!isValidSave(candidate)) {
        return { ok: false, message: '存档文件格式无效，导入失败' };
      }
      state = migrateSave(candidate);
      reconcileShipSpecs();
      refreshFlight(true);
      save();
      const message = '存档导入成功';
      listeners.forEach(fn => fn(state, { ok: true, message }));
      return { ok: true, message };
    } catch {
      return { ok: false, message: '存档文件解析失败，导入失败' };
    }
  }

  return {
    get state() { return state; },
    getStats,
    equip,
    setTankStack,
    launch,
    collect,
    recover,
    research,
    claimMission,
    getNearestAsteroid,
    separate,
    tick,
    save,
    listSaves,
    saveSlot,
    loadSlot,
    deleteSlot,
    exportSave,
    importSave,
    getTelemetry,
    predictTrajectory,
    sampleSurface,
    deployChute,
    terminateMission,
    setThrottle,
    setSAS,
    setSASMode,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset() {
      state = initialState(seed);
      reconcileShipSpecs();
  refreshFlight(true);
      return result(true, '已开始新的星航记录');
    },
  };
}
