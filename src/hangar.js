import './hangar.css';
import { MODULES, PHYSICS, RESEARCH } from './game.js';

const SLOTS = {
  engine: { name: '推进系统', en: 'PROPULSION', number: '04', icon: 'engine' },
  tank: { name: '燃料舱', en: 'PROPELLANT', number: '03', icon: 'tank' },
  cargo: { name: '货舱', en: 'PAYLOAD', number: '02', icon: 'cargo' },
  tool: { name: '采集装置', en: 'EXTRACTION', number: '01', icon: 'tool' },
  staging: { name: '多级助推', en: 'STAGING & BOOST', number: '05', icon: 'staging' },
};

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const number = value => Math.round(Number(value) || 0).toLocaleString('zh-CN');
const clampTanks = value => Math.max(1, Math.min(3, Math.round(Number(value) || 1)));

const glyphs = {
  engine: '<path d="M9 4h6v7l4 8H5l4-8ZM8 21h8M12 4V1"/>',
  tank: '<rect x="6" y="3" width="12" height="18" rx="4"/><path d="M6 8h12M6 16h12M10 3v18"/>',
  cargo: '<path d="M4 6h16v14H4zM4 10h16M9 6V3h6v3M9 14h6M12 11v7"/>',
  tool: '<path d="m14 3 6 6-5 5-6-6 5-5ZM9 8l-6 6 7 7 6-6M5 16l5-5M8 19l5-5"/>',
  staging: '<path d="M9 3h6v8H9zM5 12h3v8H5zM16 12h3v8h-3zM9 14h6v7H9zM12 11v3"/>',
};
const icon = (slot, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[slot] || glyphs.staging}</svg>`;
const partFor = (game, slot) => {
  if (slot === 'lowerEngine') {
    return game.state.loadout.lowerEngine === 'none'
      ? { id: 'none', name: 'NONE / 无一级芯级引擎', description: '单级入轨构型，不加装下级芯级引擎', mass: 0, thrust: 0, thrustSL: 0, ispVac: 0, ispSL: 0, cost: 0 }
      : MODULES.engine.find(item => item.id === game.state.loadout.lowerEngine) || MODULES.engine[0];
  }
  const modKey = slot === 'lowerTank' ? 'tank' : slot;
  return MODULES[modKey].find(item => item.id === game.state.loadout[slot]) || MODULES[modKey][0];
};
const partMetric = item => item.id === 'none'
  ? '无额外质量与推进剂'
  : item.thrust
    ? `${number(item.thrust)} kN · Isp ${item.ispVac}s${item.fuel ? ` · ${item.fuel}t` : ''}`
    : item.fuel
      ? `${item.fuel} t 推进剂`
      : item.capacity
        ? `${item.capacity} 单位容量`
        : `${item.yield} 单位 / 次`;

function computePreviewStats(loadout, slot, candidateId) {
  const next = { ...loadout, [slot]: candidateId };
  const upperEngine = MODULES.engine.find(m => m.id === next.engine) || MODULES.engine[0];
  const upperTank = MODULES.tank.find(m => m.id === next.tank) || MODULES.tank[0];
  const upperTanks = clampTanks(next.upperTanks);
  const lowerEngine = next.lowerEngine && next.lowerEngine !== 'none'
    ? MODULES.engine.find(m => m.id === next.lowerEngine) || null
    : null;
  const lowerTank = MODULES.tank.find(m => m.id === next.lowerTank) || MODULES.tank[0];
  const lowerTanks = clampTanks(next.lowerTanks);
  const booster = MODULES.booster.find(m => m.id === next.booster) || MODULES.booster[0];
  const cargo = MODULES.cargo.find(m => m.id === next.cargo) || MODULES.cargo[0];
  const tool = MODULES.tool.find(m => m.id === next.tool) || MODULES.tool[0];

  const hasLower = Boolean(lowerEngine);
  const hasBooster = booster.id !== 'none';
  const upperFuel = upperTank.fuel * upperTanks;
  const lowerFuel = hasLower ? lowerTank.fuel * lowerTanks : 0;
  const boosterFuel = hasBooster ? booster.fuel : 0;

  const upperDry = PHYSICS.podDryMass + upperEngine.mass + upperTank.mass * upperTanks + cargo.mass + tool.mass;
  const lowerDry = hasLower ? (PHYSICS.interstageMass + lowerEngine.mass + lowerTank.mass * lowerTanks) : 0;
  const boosterDry = hasBooster ? booster.mass : 0;
  const dryMass = upperDry + lowerDry + boosterDry;
  const fuel = upperFuel + lowerFuel + boosterFuel;
  const mass = dryMass + fuel;

  const activeCore = hasLower ? lowerEngine : upperEngine;
  const thrust = activeCore.thrust + (hasBooster ? booster.thrust : 0);
  const thrustSL = activeCore.thrustSL + (hasBooster ? booster.thrustSL : 0);
  const capacity = cargo.capacity;
  const twr = thrustSL / (mass * PHYSICS.g0);

  let deltaV = 0;
  let curDry = dryMass;
  let remUpper = upperFuel;
  let remLower = lowerFuel;
  let remBoost = boosterFuel;
  if (hasBooster && remBoost > 0) {
    const m0 = curDry + remUpper + remLower + remBoost;
    const coreAvail = hasLower ? remLower : remUpper;
    const mDotCore = activeCore.thrust / (activeCore.ispVac * PHYSICS.g0);
    const mDotBoost = booster.thrust / (booster.ispVac * PHYSICS.g0);
    const tBoost = remBoost / mDotBoost;
    const coreUsed = Math.min(coreAvail, mDotCore * tBoost);
    const boostUsed = coreAvail < mDotCore * tBoost ? mDotBoost * (coreAvail / mDotCore) : remBoost;
    const ispCombined = (activeCore.thrust + booster.thrust) / ((mDotCore + mDotBoost) * PHYSICS.g0);
    const prop1 = boostUsed + coreUsed;
    deltaV += ispCombined * PHYSICS.g0 * Math.log(m0 / (m0 - prop1));
    remBoost = Math.max(0, remBoost - boostUsed);
    if (hasLower) remLower = Math.max(0, remLower - coreUsed);
    else remUpper = Math.max(0, remUpper - coreUsed);
    if (remBoost <= 1e-5) curDry -= boosterDry;
  }
  if (hasLower) {
    if (remLower > 0) {
      const mStart = curDry + remUpper + remLower + remBoost;
      deltaV += lowerEngine.ispVac * PHYSICS.g0 * Math.log(mStart / (mStart - remLower));
    }
    curDry -= lowerDry;
  }
  if (remUpper > 0) {
    const mStart = curDry + remUpper + remBoost;
    deltaV += upperEngine.ispVac * PHYSICS.g0 * Math.log(mStart / (curDry + remBoost));
  }
  return { mass, thrust, thrustSL, twr, fuel, capacity, deltaV };
}

function formatDelta(diff, unit = '', decimals = 0) {
  if (Math.abs(diff) < (decimals ? 0.05 : 0.5)) return '';
  const sign = diff > 0 ? '+' : '';
  const val = decimals ? diff.toFixed(decimals) : Math.round(diff).toLocaleString('zh-CN');
  return `${sign}${val}${unit ? ' ' + unit : ''}`;
}

function renderEngineShape(id, engineTop) {
  if (id === 'atlas') {
    return `<path class="hg-part-fill" d="M222 ${engineTop}h56l13 49h-82z"/><path d="M230 ${engineTop + 5}l-8 39m48-39 8 39M210 ${engineTop + 40}h80"/><path class="hg-part-fill" d="m209 ${engineTop + 19}-20 25v12h20m82-37 20 25v12h-20"/>`;
  }
  if (id === 'ion') {
    return `<path class="hg-part-fill" d="M224 ${engineTop}h52v35h-52z"/><ellipse class="hg-ion" cx="250" cy="${engineTop + 35}" rx="26" ry="8"/><path d="M230 ${engineTop + 8}h40m-40 7h40m-40 7h40"/>`;
  }
  return `<path class="hg-part-fill" d="M233 ${engineTop}h34l14 43h-62z"/><path d="M227 ${engineTop + 15}h46m-50 16h54"/><path d="M241 ${engineTop}v-9h18v9"/>`;
}

function renderTankStackShape(id, count, topY) {
  const long = id === 'extended';
  const segH = long ? 70 : 52;
  const gap = 3;
  let svg = '';
  for (let i = 0; i < count; i++) {
    const y = topY + i * (segH + gap);
    const tb = y + segH;
    svg += `<path class="hg-part-fill" d="M219 ${y}h62v${segH}h-62z"/><path d="M219 ${y + 9}h62M219 ${tb - 9}h62M231 ${y + 10}v${segH - 20}m38-${segH - 20}v${segH - 20}"/><path class="hg-tank-band" d="M219 ${y + Math.round(segH * 0.44)}h62v11h-62z"/><text class="hg-part-code" x="250" y="${y + Math.round(segH * 0.72)}" text-anchor="middle">${long ? 'T–180' : 'T–100'}</text>`;
    if (i < count - 1) {
      svg += `<path d="M217 ${tb}h66v${gap}h-66z"/>`;
    }
  }
  return { svg, bottomY: topY + count * segH + (count - 1) * gap };
}

function renderBoosterShape(id, bottomY) {
  if (!id || id === 'none') return '';
  const h = id === 'b08' ? 124 : 88;
  const topY = bottomY - h;
  const body = (x, dir) => {
    const strutX1 = dir < 0 ? x + 22 : x;
    const strutX2 = dir < 0 ? 219 : 281;
    return `<path class="hg-part-fill" d="M${x} ${topY + 18} L${x + 11} ${topY} L${x + 22} ${topY + 18} V${bottomY} H${x} Z"/>
      <path d="M${x} ${topY + 18}h22M${x} ${bottomY - 12}h22M${x + 4} ${bottomY}l-3 12h20l-3-12"/>
      <path d="M${strutX1} ${topY + 26}H${strutX2}M${strutX1} ${bottomY - 16}H${strutX2}"/>
      <text class="hg-part-code" x="${x + 11}" y="${topY + Math.round(h * 0.56)}" text-anchor="middle">${id === 'b08' ? 'B8' : 'B4'}</text>`;
  };
  return body(185, -1) + body(293, 1);
}

function renderSlotShape(slot, id, dims) {
  const { cargoX, cargoW, upperTankTop, upperTanks, upperEngineTop, lowerTankTop, lowerTanks, lowerEngineTop, boosterBottomY } = dims;
  if (slot === 'engine') return renderEngineShape(id, upperEngineTop);
  if (slot === 'lowerEngine') return id === 'none' ? '' : renderEngineShape(id, lowerEngineTop);
  if (slot === 'tank') return renderTankStackShape(id, upperTanks, upperTankTop).svg;
  if (slot === 'lowerTank') return renderTankStackShape(id, lowerTanks, lowerTankTop).svg;
  if (slot === 'booster') return renderBoosterShape(id, boosterBottomY);
  if (slot === 'cargo') {
    const wide = id === 'large';
    const cx = wide ? 202 : 216;
    const cw = wide ? 96 : 68;
    return `<path class="hg-part-fill" d="M${cx} 145h${cw}v66h-${cw}z"/><path d="M${cx} 153h${cw}M${cx} 203h${cw}M${cx + 13} 153v50M${cx + cw - 13} 153v50"/>
      <rect class="hg-bay-window" x="233" y="159" width="34" height="38" rx="2"/>
      ${wide ? '<path d="M207 158h5v40h-5m76-40h10v40h-10"/>' : ''}`;
  }
  if (slot === 'tool') {
    if (id === 'laser') {
      return `<rect class="hg-part-fill" x="239" y="164" width="22" height="14" rx="2"/>
        <path class="hg-ion" d="M244 178v11m12-11v11M250 178v14"/>
        <circle cx="250" cy="171" r="4"/>`;
    }
    return `<rect class="hg-part-fill" x="242" y="163" width="16" height="11" rx="1"/>
      <path d="M245 174h10l-5 19-5-19m2 5h6m-5 5h4"/>`;
  }
  return '';
}

/** Schematic blueprint of the assembled multi-stage rocket. */
export function renderCraftSVG(loadout, activeSlot = 'engine', previewPart = null, previewSlot = null) {
  const wide = loadout.cargo === 'large';
  const cargoX = wide ? 202 : 216;
  const cargoW = wide ? 96 : 68;
  const upperTanks = clampTanks(loadout.upperTanks);
  const lowerTanks = clampTanks(loadout.lowerTanks);
  const effectivePreviewSlot = previewSlot || activeSlot;
  const previewingLower = effectivePreviewSlot === 'lowerEngine' && previewPart && previewPart.id && previewPart.id !== 'none';
  const hasLower = Boolean(loadout.lowerEngine && loadout.lowerEngine !== 'none');
  const showLowerLayout = hasLower || previewingLower;

  const upperTankTop = 222;
  const upperTankRendered = renderTankStackShape(loadout.tank, upperTanks, upperTankTop);
  const upperTankBottom = upperTankRendered.bottomY;
  const upperEngineTop = upperTankBottom + 9;

  const lowerTankTop = upperEngineTop + 48;
  const lowerTankRendered = showLowerLayout ? renderTankStackShape(loadout.lowerTank || 'standard', lowerTanks, lowerTankTop) : { svg: '', bottomY: upperEngineTop + 46 };
  const lowerTankBottom = lowerTankRendered.bottomY;
  const lowerEngineTop = lowerTankBottom + 9;

  const coreBottom = showLowerLayout ? lowerEngineTop + 50 : upperEngineTop + 50;
  const boosterBottomY = hasLower ? lowerTankBottom : upperTankBottom;
  const platY = Math.max(406, coreBottom + 18);
  const viewH = platY + 44;

  const dims = {
    cargoX,
    cargoW,
    upperTankTop,
    upperTanks,
    upperTankBottom,
    upperEngineTop,
    lowerTankTop,
    lowerTanks,
    lowerTankBottom,
    lowerEngineTop,
    boosterBottomY,
  };

  const selected = slot => (activeSlot === slot ? ' is-active' : '');
  const hitboxes = {
    engine: [187, upperEngineTop - 10, 126, 62],
    tank: [219, upperTankTop, 62, upperTankBottom - upperTankTop],
    cargo: [cargoX, 145, cargoW, 66],
    tool: [232, 158, 36, 40],
    staging: [180, hasLower ? upperEngineTop + 36 : upperTankTop + 8, 140, Math.max(80, coreBottom - (hasLower ? upperEngineTop + 36 : upperTankTop + 8))],
  };

  const group = (slot, body) => `<g class="hg-craft-part${selected(slot)}" data-hg-slot="${slot}" role="button" tabindex="0" aria-label="选择${SLOTS[slot].name}" aria-pressed="${activeSlot === slot}"><title>${SLOTS[slot].name}</title><rect class="hg-part-hit" x="${hitboxes[slot][0]}" y="${hitboxes[slot][1]}" width="${hitboxes[slot][2]}" height="${hitboxes[slot][3]}"/>${body}</g>`;

  const engine = renderSlotShape('engine', loadout.engine, dims);
  const tank = upperTankRendered.svg;
  const cargo = renderSlotShape('cargo', loadout.cargo, dims);
  const tool = renderSlotShape('tool', loadout.tool, dims);
  const lowerStageMarkup = hasLower
    ? `<g class="hg-interstage"><path d="M216 ${upperTankBottom + 1}h68v${lowerTankTop - upperTankBottom - 1}h-68z" stroke-dasharray="4 3"/></g>
       ${lowerTankRendered.svg}
       <g class="hg-connector"><path d="M216 ${lowerTankBottom + 1}h68v8h-68z"/></g>
       ${renderSlotShape('lowerEngine', loadout.lowerEngine, dims)}`
    : '';
  const boosterMarkup = renderSlotShape('booster', loadout.booster, dims);

  const showPreview = previewPart && previewPart.id && previewPart.id !== loadout[effectivePreviewSlot];
  const previewBody = !showPreview
    ? ''
    : (previewingLower && !hasLower)
      ? `<g class="hg-interstage"><path d="M216 ${upperTankBottom + 1}h68v${lowerTankTop - upperTankBottom - 1}h-68z"/></g>
         ${lowerTankRendered.svg}
         ${renderSlotShape('lowerEngine', previewPart.id, dims)}`
      : renderSlotShape(effectivePreviewSlot, previewPart.id, dims);
  const previewMarkup = showPreview
    ? `<g class="hg-part-preview" aria-hidden="true">${previewBody}</g>`
    : '';

  return `<svg class="hg-craft-svg" viewBox="0 0 500 ${viewH}" aria-label="航天器装配图：${escape(Object.entries(loadout).map(([slot, id]) => MODULES[slot]?.find(m => m.id === id)?.name || id).join('，'))}">
    <defs>
      <pattern id="hgGrid" width="25" height="25" patternUnits="userSpaceOnUse">
        <path d="M25 0H0v25" fill="none" stroke="currentColor" stroke-width="0.5"/>
      </pattern>
    </defs>
    <rect class="hg-svg-grid" width="500" height="${viewH}" fill="url(#hgGrid)"/>
    <path class="hg-centerline" d="M250 30v${platY - 38}M80 ${platY - 2}h340"/>
    <g class="hg-dimension">
      <path d="M167 90h-14v${platY - 104}h14m-21-${platY - 104}h14m-14 ${platY - 104}h14"/>
      <text x="141" y="${Math.round((90 + platY) / 2)}" transform="rotate(-90 141 ${Math.round((90 + platY) / 2)})">PAPER ORBIT / MK. II</text>
      <path d="M210 65h80m-80-5v10m80-10v10"/>
      <text x="250" y="54" text-anchor="middle">多级总装草图 · MK.II</text>
    </g>
    <g class="hg-capsule">
      <path class="hg-part-fill" d="M217 136v-21l17-25h32l17 25v21z"/>
      <path d="M234 90h32m-49 31h66M250 76v14"/>
      <path class="hg-window" d="m239 101-8 14h38l-8-14z"/>
      <path d="M211 136h78v9h-78z"/>
    </g>
    ${group('cargo', cargo)}
    ${group('tool', tool)}
    <g class="hg-connector"><path d="M215 212h70v9h-70zM222 215h56"/></g>
    ${group('tank', tank)}
    <g class="hg-connector"><path d="M216 ${upperTankBottom + 1}h68v8h-68z"/></g>
    ${group('engine', engine)}
    ${(hasLower || (loadout.booster && loadout.booster !== 'none')) ? group('staging', lowerStageMarkup + boosterMarkup) : ''}
    ${previewMarkup}
    <g class="hg-callout">
      <path d="M282 115h52l20-17h69M262 173h78l16-24h67M${cargoX + cargoW - 3} 192h${Math.max(20, 352 - (cargoX + cargoW))}l15 11h50M289 258h48l20-14h66M292 ${upperEngineTop + 24}h40l20 17h71"/>
      <text x="423" y="91" text-anchor="end">指令舱 / CORE</text>
      <text x="423" y="143" text-anchor="end">01 / 内置采集</text>
      <text x="423" y="198" text-anchor="end">02 / 货舱</text>
      <text x="423" y="238" text-anchor="end">03 / 燃料 ×${upperTanks}</text>
      <text x="423" y="${upperEngineTop + 57}" text-anchor="end">04 / 上面级推进</text>
      <circle cx="262" cy="173" r="2"/>
      <circle cx="${cargoX + cargoW - 3}" cy="192" r="2"/>
      <circle cx="289" cy="258" r="2"/>
    </g>
    <path class="hg-platform" d="M196 ${platY}h108m-95-10h82v10h-82m-9 0-10 14m110-14 10 14"/>
  </svg>`;
}

/**
 * Mount a self-contained drafting-sheet assembly workspace.
 */
export function mountHangar(container, { game, onEquip, onLaunch, onResearch, onClose, onResult, uiState = {} }) {
  if (!container || !game) throw new TypeError('mountHangar requires a host element and game');
  uiState.slot ||= 'engine';
  uiState.stagingSub ||= 'booster';
  uiState.selected ||= {};
  uiState.scroll ||= {};
  let destroyed = false;

  const selectSlot = slot => {
    if (!SLOTS[slot]) return;
    uiState.slot = slot;
    render();
    container.querySelector(`[data-hg-tab="${slot}"]`)?.focus({ preventScroll: true });
  };

  function render() {
    if (destroyed) return;
    const oldList = container.querySelector('.hg-parts-list');
    if (oldList) uiState.scroll[oldList.dataset.hgListSlot] = oldList.scrollLeft;

    const state = game.state;
    const stats = game.getStats();
    const slot = uiState.slot;
    const activeSubSlot = slot === 'staging' ? uiState.stagingSub : slot;
    const stagingUnlocked = state.research.includes('staging');
    const noneEngineOpt = { id: 'none', name: 'NONE / 无一级芯级引擎', description: '单级入轨构型，不加装下级芯级引擎', mass: 0, thrust: 0, thrustSL: 0, ispVac: 0, ispSL: 0, cost: 0 };
    const catalogItems = activeSubSlot === 'lowerEngine'
      ? [noneEngineOpt, ...MODULES.engine]
      : activeSubSlot === 'lowerTank'
        ? MODULES.tank
        : MODULES[activeSubSlot];
    const selected = catalogItems.find(item => item.id === uiState.selected[activeSubSlot]) || partFor(game, activeSubSlot);
    const equipped = state.loadout[activeSubSlot] === selected.id;
    const needsStaging = (activeSubSlot === 'lowerEngine' && selected.id !== 'none') || activeSubSlot === 'lowerTank';
    const locked = (selected.requires && !state.research.includes(selected.requires))
      || (needsStaging && !stagingUnlocked);
    const lockTechId = (needsStaging && !stagingUnlocked) ? 'staging' : selected.requires;
    const owned = selected.id === 'none' || state.ownedModules.includes(selected.id);
    const flight = state.phase === 'flight';
    const insufficient = !owned && state.credits < selected.cost;
    const tech = RESEARCH.find(item => item.id === lockTechId);
    const upperTanks = clampTanks(state.loadout.upperTanks);
    const lowerTanks = clampTanks(state.loadout.lowerTanks);

    const preview = !equipped ? computePreviewStats(state.loadout, activeSubSlot, selected.id) : null;
    const dMass = preview ? formatDelta(preview.mass - stats.mass, 't', 1) : '';
    const dThrust = preview ? formatDelta(preview.thrust - stats.thrust, 'kN') : '';
    const dDv = preview ? formatDelta(preview.deltaV - stats.deltaV, 'm/s') : '';
    const dCap = preview ? formatDelta(preview.capacity - stats.capacity, '单位') : '';

    container.innerHTML = `<div class="hg-workspace">
      <header class="hg-header">
        <div>
          <span class="hg-kicker">PAPER ORBIT / VAB</span>
          <h2>航天器组装草图 <span>VAB</span></h2>
        </div>
        <div class="hg-header-right">
          <span class="hg-credit">◈ ${number(state.credits)} <small>CR</small></span>
          <span class="hg-credit hg-science">◇ ${number(state.science)} <small>SP</small></span>
          <button class="hg-close" data-hg-action="close" aria-label="关闭组装机库">×</button>
        </div>
      </header>
      <div class="hg-body">
        <aside class="hg-catalog">
          <div class="hg-section-heading"><b>部件目录</b><span>PARTS CATALOG</span></div>
          <div class="hg-tabs" role="tablist" aria-label="部件分类">
            ${Object.entries(SLOTS).map(([key, meta]) => `<button role="tab" id="hg-tab-${key}" aria-selected="${slot === key}" aria-controls="hg-parts-list" tabindex="${slot === key ? 0 : -1}" class="hg-tab ${slot === key ? 'is-active' : ''}" data-hg-tab="${key}" title="${meta.name}">${icon(key, 20)}<span>${meta.name}</span></button>`).join('')}
          </div>
          <div class="hg-catalog-subtitle"><span>${SLOTS[slot].name}</span><small>${String(catalogItems.length).padStart(2, '0')} 个部件</small></div>
          ${slot === 'staging' ? `<div class="hg-subtabs" role="group" aria-label="多级与助推子类">
            <button class="hg-subtab ${uiState.stagingSub === 'booster' ? 'is-active' : ''}" data-hg-subtab="booster">侧挂助推</button>
            <button class="hg-subtab ${uiState.stagingSub === 'lowerEngine' ? 'is-active' : ''}" data-hg-subtab="lowerEngine">一级引擎</button>
            <button class="hg-subtab ${uiState.stagingSub === 'lowerTank' ? 'is-active' : ''}" data-hg-subtab="lowerTank">一级储罐</button>
          </div>` : ''}
          ${slot === 'tank' ? `<div class="hg-stack-control">
            <span>上面级叠放节数</span>
            <div class="hg-stepper">
              <button data-hg-stack="upper:-1" aria-label="减少上面级储罐节数" ${upperTanks <= 1 || flight ? 'disabled' : ''}>−</button>
              <strong>${upperTanks} 节</strong>
              <button data-hg-stack="upper:1" aria-label="增加上面级储罐节数" ${upperTanks >= 3 || flight ? 'disabled' : ''}>+</button>
            </div>
          </div>` : ''}
          ${slot === 'staging' && activeSubSlot === 'lowerTank' ? `<div class="hg-stack-control">
            <span>一级储罐叠放节数</span>
            <div class="hg-stepper">
              <button data-hg-stack="lower:-1" aria-label="减少一级储罐节数" ${lowerTanks <= 1 || flight || !stagingUnlocked ? 'disabled' : ''}>−</button>
              <strong>${lowerTanks} 节</strong>
              <button data-hg-stack="lower:1" aria-label="增加一级储罐节数" ${lowerTanks >= 3 || flight || !stagingUnlocked ? 'disabled' : ''}>+</button>
            </div>
          </div>` : ''}
          <div class="hg-parts-list" id="hg-parts-list" data-hg-list-slot="${activeSubSlot}" role="tabpanel" aria-labelledby="hg-tab-${slot}">
            ${catalogItems.map(item => {
              const isEquipped = state.loadout[activeSubSlot] === item.id;
              const isLocked = (item.requires && !state.research.includes(item.requires))
                || (((activeSubSlot === 'lowerEngine' && item.id !== 'none') || activeSubSlot === 'lowerTank') && !stagingUnlocked);
              const isOwned = item.id === 'none' || state.ownedModules.includes(item.id);
              return `<button class="hg-part-card ${selected.id === item.id ? 'is-selected' : ''} ${isLocked ? 'is-locked' : ''}" data-hg-part="${item.id}" aria-pressed="${selected.id === item.id}">
                <span class="hg-part-thumb">${icon(slot, 26)}<i>${isLocked ? '◇' : isEquipped ? '✓' : '+'}</i></span>
                <span class="hg-part-copy">
                  <strong>${escape(item.name.split(' / ')[0])}</strong>
                  <span>${escape(item.name.split(' / ')[1] || item.name)}</span>
                  <small>${partMetric(item)}</small>
                </span>
                <span class="hg-part-price">${isEquipped ? '已装配' : isLocked ? '待研发' : isOwned ? '已拥有' : `${number(item.cost)} CR`}</span>
              </button>`;
            }).join('')}
          </div>
          <div class="hg-catalog-note"><span>✎</span><p>点击部件可在草图上虚线预览。<br>仅点击「装配」才扣款并更改飞船。</p></div>
        </aside>
        <section class="hg-stage" aria-label="航天器装配工作区">
          <div class="hg-stage-top">
            <div><span class="hg-kicker">SKETCH MK. II</span><h3>草图二号 <span>多级工程草图</span></h3></div>
            <span class="hg-view-tag">蓝线 = 预览轮廓</span>
          </div>
          <div class="hg-blueprint">${renderCraftSVG(state.loadout, slot, equipped ? null : selected, activeSubSlot)}</div>
          <div class="hg-stage-bottom"><span><i></i> ${flight ? '在轨航天器 · 装配已锁定' : `上面级 ×${upperTanks}节${state.loadout.lowerEngine !== 'none' ? ` + 一级 ×${lowerTanks}节` : ''}${state.loadout.booster !== 'none' ? ' + 侧挂助推' : ''}`}</span><span>点击船体部件切换分类</span></div>
          <div class="hg-assembly-strip">
            ${['tool', 'cargo', 'tank', 'engine', 'staging'].map(key => `<button class="${slot === key ? 'is-active' : ''}" data-hg-slot="${key}" aria-label="选择${SLOTS[key].name}"><small>${SLOTS[key].number}</small>${icon(key, 16)}<span>${escape(key === 'staging' ? (state.loadout.lowerEngine !== 'none' ? '双级构型' : state.loadout.booster !== 'none' ? '侧挂助推' : '单级构型') : partFor(game, key).name.split(' / ')[0])}</span></button>`).join('')}
          </div>
        </section>
        <aside class="hg-inspector">
          <div class="hg-section-heading"><b>部件检查器</b><span>INSPECTOR</span></div>
          <div class="hg-detail-icon">${icon(slot, 40)}<span>${SLOTS[slot].en}</span></div>
          <div class="hg-detail-title">
            <span class="hg-kicker">${equipped ? 'CURRENTLY INSTALLED' : 'PART SPECIFICATION'}</span>
            <h3>${escape(selected.name.split(' / ')[0])}</h3>
            <span>${escape(selected.name.split(' / ')[1] || '')}</span>
          </div>
          <p class="hg-description">${escape(selected.description)}</p>
          <dl class="hg-part-stats">
            <div><dt>部件质量</dt><dd>${selected.mass} <small>t</small></dd></div>
            ${selected.id !== 'none' ? `<div><dt>${selected.thrust ? '真空 / 海平面推力' : selected.fuel ? '推进剂质量' : selected.capacity ? '储存容量' : '采集效率'}</dt><dd>${selected.thrust ? `${number(selected.thrust)} / ${number(selected.thrustSL)}` : selected.fuel ? selected.fuel : selected.capacity ? selected.capacity : selected.yield}<small> ${selected.thrust ? 'kN' : selected.fuel ? 't' : activeSubSlot === 'tool' ? '单位 / 次' : '单位'}</small></dd></div>` : ''}
            ${selected.ispVac ? `<div><dt>真空 / 海平面比冲</dt><dd>${selected.ispVac} / ${selected.ispSL} <small>s</small></dd></div>` : ''}
            <div><dt>采购费用</dt><dd>${owned ? '已拥有' : `${number(selected.cost)} CR`}</dd></div>
          </dl>
          ${[dMass && `质量 ${dMass}`, dThrust && `推力 ${dThrust}`, dDv && `Δv ${dDv}`, dCap && `货舱 ${dCap}`].filter(Boolean).length ? `<div class="hg-preview-deltas"><span>装配后变化：</span>${[dMass && `质量 ${dMass}`, dThrust && `推力 ${dThrust}`, dDv && `Δv ${dDv}`, dCap && `货舱 ${dCap}`].filter(Boolean).map(t => `<em class="hg-delta">${t}</em>`).join('')}</div>` : ''}
          ${locked ? `<div class="hg-requirement">◇ 需要研发「${escape(tech?.name || lockTechId)}」${onResearch ? '<button data-hg-action="research">前往研发 ↗</button>' : ''}</div>` : ''}
          <button class="hg-equip" data-hg-action="equip" data-hg-equip="${activeSubSlot}:${selected.id}" ${equipped || locked || insufficient || flight ? 'disabled' : ''}>${equipped ? '✓ 已装配' : flight ? '航行中不可更换' : locked ? '科技尚未解锁' : insufficient ? '资金不足' : owned ? '装配此部件 →' : `购买并装配 · ${number(selected.cost)} CR`}</button>
          <p class="hg-equip-hint">${equipped ? '当前部件已连接至航天器' : locked ? '完成研发后即可购买与装配' : '仅点击装配时扣款，浏览部件不收费。'}</p>
          <div class="hg-flight-check">
            <span class="hg-kicker">PRE-FLIGHT CHECK</span>
            <p><i>·</i> 推进系统与内置采集就绪</p>
            <p><i>·</i> 上面级 ${upperTanks} 节${state.loadout.lowerEngine !== 'none' ? ` · 一级 ${lowerTanks} 节` : ''}${state.loadout.booster !== 'none' ? ' · 侧挂助推' : ''}</p>
            <p><i>${flight ? '—' : '·'}</i> ${flight ? '航天器在轨，回收后可修改' : '可执行轨道与多级任务'}</p>
          </div>
        </aside>
      </div>
      <footer class="hg-footer">
        <div class="hg-vessel-stats" aria-label="航天器总参数">
          <div><span>起飞质量</span><strong>${stats.mass.toFixed(1)} <small>t</small></strong></div>
          <div><span>起飞推重比</span><strong>${stats.twr.toFixed(2)} <small>TWR</small></strong></div>
          <div><span>真空 Δv</span><strong>${number(stats.deltaV)} <small>m/s</small></strong></div>
          <div><span>货舱容量</span><strong>${stats.capacity} <small>单位</small></strong></div>
        </div>
        <button class="hg-launch" data-hg-action="launch" ${flight ? 'disabled' : ''}>
          <span>↗</span>
          <b>${flight ? '航天器航行中' : '发射航天器'}<small>${flight ? 'VESSEL IN FLIGHT' : 'READY FOR LAUNCH'}</small></b>
          <span>→</span>
        </button>
      </footer>
    </div>`;
    container.querySelector('.hg-parts-list').scrollLeft = uiState.scroll[activeSubSlot] || 0;
  }

  function command(fn) {
    const list = container.querySelector('.hg-parts-list');
    if (list) uiState.scroll[list.dataset.hgListSlot] = list.scrollLeft;
    const result = fn?.();
    if (result?.message) onResult?.(result);
    if (container.isConnected) {
      render();
      const activeSubSlot = uiState.slot === 'staging' ? uiState.stagingSub : uiState.slot;
      container.querySelector(`[data-hg-part="${uiState.selected[activeSubSlot] || game.state.loadout[activeSubSlot]}"]`)?.focus({ preventScroll: true });
    }
    return result;
  }

  function click(event) {
    const button = event.target.closest('[data-hg-tab], [data-hg-subtab], [data-hg-stack], [data-hg-part], [data-hg-slot], [data-hg-action]');
    if (!button || !container.contains(button)) return;
    event.stopPropagation();
    if (button.disabled) return;
    if (button.dataset.hgTab) return selectSlot(button.dataset.hgTab);
    if (button.dataset.hgSlot) return selectSlot(button.dataset.hgSlot);
    if (button.dataset.hgSubtab) {
      uiState.stagingSub = button.dataset.hgSubtab;
      render();
      return;
    }
    if (button.dataset.hgStack) {
      const [stageKey, delta] = button.dataset.hgStack.split(':');
      const cur = stageKey === 'lower' ? clampTanks(game.state.loadout.lowerTanks) : clampTanks(game.state.loadout.upperTanks);
      command(() => game.setTankStack(stageKey, cur + Number(delta)));
      return;
    }
    if (button.dataset.hgPart) {
      const activeSubSlot = uiState.slot === 'staging' ? uiState.stagingSub : uiState.slot;
      uiState.selected[activeSubSlot] = button.dataset.hgPart;
      render();
      container.querySelector(`[data-hg-part="${button.dataset.hgPart}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (button.dataset.hgAction === 'equip') {
      const [slot, id] = button.dataset.hgEquip.split(':');
      command(() => (onEquip ? onEquip(slot, id) : game.equip(slot, id)));
    }
    if (button.dataset.hgAction === 'launch') command(() => (onLaunch ? onLaunch() : game.launch()));
    if (button.dataset.hgAction === 'research') onResearch?.();
    if (button.dataset.hgAction === 'close') onClose?.();
  }

  function keydown(event) {
    if (event.key === 'Tab') {
      const focusable = [...container.querySelectorAll('button:not(:disabled), [tabindex="0"]')].filter(el => el.getClientRects().length);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (first && event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (last && !event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }
    const tab = event.target.closest('[data-hg-tab]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault(); event.stopPropagation();
      const keys = Object.keys(SLOTS);
      const index = keys.indexOf(uiState.slot);
      selectSlot(event.key === 'Home' ? keys[0] : event.key === 'End' ? keys.at(-1) : keys[(index + (event.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length]);
    }
    if (event.target.matches('g[data-hg-slot]') && ['Enter', ' '].includes(event.key)) {
      event.preventDefault(); event.stopPropagation(); selectSlot(event.target.dataset.hgSlot);
    }
  }

  container.addEventListener('click', click);
  container.addEventListener('keydown', keydown);
  render();
  container.querySelector(`[data-hg-tab="${uiState.slot}"]`)?.focus({ preventScroll: true });

  return {
    update: render,
    destroy() {
      destroyed = true;
      container.removeEventListener('click', click);
      container.removeEventListener('keydown', keydown);
      container.replaceChildren();
    },
  };
}
