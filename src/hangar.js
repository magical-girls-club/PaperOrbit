import './hangar.css';
import { MODULES, PHYSICS, RESEARCH } from './game.js';

const SLOTS = {
  engine: { name: '推进系统', en: 'PROPULSION', number: '04', icon: 'engine' },
  tank: { name: '燃料舱', en: 'PROPELLANT', number: '03', icon: 'tank' },
  cargo: { name: '货舱', en: 'PAYLOAD', number: '02', icon: 'cargo' },
  tool: { name: '采集装置', en: 'EXTRACTION', number: '01', icon: 'tool' },
};

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const number = value => Math.round(Number(value) || 0).toLocaleString('zh-CN');

const glyphs = {
  engine: '<path d="M9 4h6v7l4 8H5l4-8ZM8 21h8M12 4V1"/>',
  tank: '<rect x="6" y="3" width="12" height="18" rx="4"/><path d="M6 8h12M6 16h12M10 3v18"/>',
  cargo: '<path d="M4 6h16v14H4zM4 10h16M9 6V3h6v3M9 14h6M12 11v7"/>',
  tool: '<path d="m14 3 6 6-5 5-6-6 5-5ZM9 8l-6 6 7 7 6-6M5 16l5-5M8 19l5-5"/>',
};
const icon = (slot, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[slot]}</svg>`;
const partFor = (game, slot) => MODULES[slot].find(item => item.id === game.state.loadout[slot]) || MODULES[slot][0];
const partMetric = item => item.thrust
  ? `${number(item.thrust)} kN · Isp ${item.ispVac}s`
  : item.fuel
    ? `${item.fuel} t 推进剂`
    : item.capacity
      ? `${item.capacity} 单位容量`
      : `${item.yield} 单位 / 次`;

function computePreviewStats(loadout, slot, candidateId, hasStaging = false) {
  const next = { ...loadout, [slot]: candidateId };
  const parts = Object.entries(next).map(([s, id]) => MODULES[s].find(m => m.id === id) || MODULES[s][0]);
  const dryMass = PHYSICS.podDryMass + parts.reduce((sum, m) => sum + m.mass, 0) + (hasStaging ? PHYSICS.boosterDryMass : 0);
  const fuel = parts[1].fuel + (hasStaging ? PHYSICS.boosterFuel : 0);
  const mass = dryMass + fuel;
  const thrust = parts[0].thrust + (hasStaging ? PHYSICS.boosterThrustVac : 0);
  const thrustSL = parts[0].thrustSL + (hasStaging ? PHYSICS.boosterThrustSL : 0);
  const capacity = parts[2].capacity;
  const deltaV = parts[0].ispVac * PHYSICS.g0 * Math.log(mass / dryMass);
  const twr = thrustSL / (mass * PHYSICS.g0);
  return { mass, thrust, thrustSL, twr, fuel, capacity, deltaV };
}

function formatDelta(diff, unit = '', decimals = 0) {
  if (Math.abs(diff) < (decimals ? 0.05 : 0.5)) return '';
  const sign = diff > 0 ? '+' : '';
  const val = decimals ? diff.toFixed(decimals) : Math.round(diff).toLocaleString('zh-CN');
  return `${sign}${val}${unit ? ' ' + unit : ''}`;
}

function renderSlotShape(slot, id, dims) {
  const { cargoX, cargoW, tankBottom, engineTop, toolX } = dims;
  if (slot === 'engine') {
    if (id === 'atlas') {
      return `<path class="hg-part-fill" d="M222 ${engineTop}h56l13 49h-82z"/><path d="M230 ${engineTop + 5}l-8 39m48-39 8 39M210 ${engineTop + 40}h80"/><path class="hg-part-fill" d="m209 ${engineTop + 19}-20 25v12h20m82-37 20 25v12h-20"/>`;
    }
    if (id === 'ion') {
      return `<path class="hg-part-fill" d="M224 ${engineTop}h52v35h-52z"/><ellipse class="hg-ion" cx="250" cy="${engineTop + 35}" rx="26" ry="8"/><path d="M230 ${engineTop + 8}h40m-40 7h40m-40 7h40"/>`;
    }
    return `<path class="hg-part-fill" d="M233 ${engineTop}h34l14 43h-62z"/><path d="M227 ${engineTop + 15}h46m-50 16h54"/><path d="M241 ${engineTop}v-9h18v9"/>`;
  }
  if (slot === 'tank') {
    const long = id === 'extended';
    const tb = long ? 329 : 307;
    return `<path class="hg-part-fill" d="M219 222h62v${tb - 222}h-62z"/><path d="M219 233h62M219 ${tb - 11}h62M231 234v${tb - 247}m38-${tb - 247}v${tb - 247}"/><path class="hg-tank-band" d="M219 ${long ? 264 : 256}h62v13h-62z"/><text class="hg-part-code" x="250" y="${long ? 294 : 286}" text-anchor="middle">${long ? 'T–180' : 'T–100'}</text>`;
  }
  if (slot === 'cargo') {
    const wide = id === 'large';
    const cx = wide ? 202 : 216;
    const cw = wide ? 96 : 68;
    return `<path class="hg-part-fill" d="M${cx} 145h${cw}v66h-${cw}z"/><path d="M${cx} 153h${cw}M${cx} 203h${cw}M${cx + 13} 153v50M${cx + cw - 13} 153v50"/><path d="M240 169h20v20h-20zM250 172v14m-7-7h14"/>${wide ? '<path d="M207 158h5v40h-5m76-40h10v40h-10"/>' : ''}`;
  }
  if (slot === 'tool') {
    if (id === 'laser') {
      return `<path class="hg-part-fill" d="M${toolX} 144h30v18h-${30}zM${toolX + 30} 148h20v10h-20z"/><path class="hg-ion" d="M${toolX + 50} 146v14m5-11v8"/><circle cx="${toolX + 18}" cy="153" r="5"/>`;
    }
    return `<path class="hg-part-fill" d="M${toolX} 143h24v20h-24z"/><path d="m${toolX + 24} 144 27 9-27 10m2-18 7 15m0-13 7 11m-29-15v20"/>`;
  }
  return '';
}

/** A schematic, not a physics model: every supported module changes its silhouette. */
export function renderCraftSVG(loadout, activeSlot = 'engine', previewPart = null) {
  const wide = loadout.cargo === 'large';
  const long = loadout.tank === 'extended';
  const cargoX = wide ? 202 : 216;
  const cargoW = wide ? 96 : 68;
  const tankBottom = long ? 329 : 307;
  const engineTop = tankBottom + 9;
  const toolX = cargoX + cargoW - 2;
  const dims = { cargoX, cargoW, tankBottom, engineTop, toolX };

  const selected = slot => (activeSlot === slot ? ' is-active' : '');
  const hitboxes = {
    engine: [187, engineTop - 10, 126, 70],
    tank: [219, 222, 62, tankBottom - 222],
    cargo: [cargoX, 145, cargoW, 66],
    tool: [toolX - 2, 140, 62, 27],
  };

  const group = (slot, body) => `<g class="hg-craft-part${selected(slot)}" data-hg-slot="${slot}" role="button" tabindex="0" aria-label="选择${SLOTS[slot].name}" aria-pressed="${activeSlot === slot}"><title>${SLOTS[slot].name}</title><rect class="hg-part-hit" x="${hitboxes[slot][0]}" y="${hitboxes[slot][1]}" width="${hitboxes[slot][2]}" height="${hitboxes[slot][3]}"/>${body}</g>`;

  const engine = renderSlotShape('engine', loadout.engine, dims);
  const tank = renderSlotShape('tank', loadout.tank, dims);
  const cargo = renderSlotShape('cargo', loadout.cargo, dims);
  const tool = renderSlotShape('tool', loadout.tool, dims);

  const showPreview = previewPart && previewPart.id && previewPart.id !== loadout[activeSlot];
  const previewMarkup = showPreview
    ? `<g class="hg-part-preview" aria-hidden="true">${renderSlotShape(activeSlot, previewPart.id, dims)}</g>`
    : '';

  return `<svg class="hg-craft-svg" viewBox="0 0 500 450" aria-label="航天器装配图：${escape(Object.entries(loadout).map(([slot, id]) => MODULES[slot]?.find(m => m.id === id)?.name || id).join('，'))}">
    <defs>
      <pattern id="hgGrid" width="25" height="25" patternUnits="userSpaceOnUse">
        <path d="M25 0H0v25" fill="none" stroke="currentColor" stroke-width="0.5"/>
      </pattern>
    </defs>
    <rect class="hg-svg-grid" width="500" height="450" fill="url(#hgGrid)"/>
    <path class="hg-centerline" d="M250 30v392M80 404h340"/>
    <g class="hg-dimension">
      <path d="M167 90h-14v302h14m-21-302h14m-14 302h14"/>
      <text x="141" y="252" transform="rotate(-90 141 252)">PAPER ORBIT / MK. I</text>
      <path d="M210 65h80m-80-5v10m80-10v10"/>
      <text x="250" y="54" text-anchor="middle">总装草图 · MK.I</text>
    </g>
    <g class="hg-capsule">
      <path class="hg-part-fill" d="M217 136v-21l17-25h32l17 25v21z"/>
      <path d="M234 90h32m-49 31h66M250 76v14"/>
      <path class="hg-window" d="m239 101-8 14h38l-8-14z"/>
      <path d="M211 136h78v9h-78z"/>
    </g>
    ${group('cargo', cargo)}
    <g class="hg-connector"><path d="M215 212h70v9h-70zM222 215h56"/></g>
    ${group('tank', tank)}
    <g class="hg-connector"><path d="M216 ${tankBottom + 1}h68v8h-68z"/></g>
    ${group('engine', engine)}
    ${group('tool', tool)}
    ${previewMarkup}
    <g class="hg-callout">
      <path d="M282 115h52l20-17h69M${toolX + 14} 143v-14h${Math.max(16, 355 - (toolX + 14))}l12-6h56M${cargoX + cargoW - 3} 185h${Math.max(20, 352 - (cargoX + cargoW))}l15 11h50M289 267h48l20-20h66M292 ${engineTop + 24}h40l20 17h71"/>
      <text x="423" y="91" text-anchor="end">指令舱 / CORE</text>
      <text x="423" y="118" text-anchor="end">01 / 采集</text>
      <text x="423" y="189" text-anchor="end">02 / 货舱</text>
      <text x="423" y="240" text-anchor="end">03 / 燃料</text>
      <text x="423" y="${engineTop + 57}" text-anchor="end">04 / 推进</text>
      <circle cx="${toolX + 14}" cy="143" r="2"/>
      <circle cx="${cargoX + cargoW - 3}" cy="185" r="2"/>
      <circle cx="289" cy="267" r="2"/>
    </g>
    <path class="hg-platform" d="M196 406h108m-95-10h82v10h-82m-9 0-10 14m110-14 10 14"/>
  </svg>`;
}

/**
 * Mount a self-contained drafting-sheet assembly workspace.
 */
export function mountHangar(container, { game, onEquip, onLaunch, onResearch, onClose, onResult, uiState = {} }) {
  if (!container || !game) throw new TypeError('mountHangar requires a host element and game');
  uiState.slot ||= 'engine';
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
    const selected = MODULES[slot].find(item => item.id === uiState.selected[slot]) || partFor(game, slot);
    const equipped = state.loadout[slot] === selected.id;
    const locked = selected.requires && !state.research.includes(selected.requires);
    const owned = state.ownedModules.includes(selected.id);
    const flight = state.phase === 'flight';
    const insufficient = !owned && state.credits < selected.cost;
    const tech = RESEARCH.find(item => item.id === selected.requires);

    const preview = !equipped ? computePreviewStats(state.loadout, slot, selected.id, state.research.includes('staging')) : null;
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
          <div class="hg-catalog-subtitle"><span>${SLOTS[slot].name}</span><small>${String(MODULES[slot].length).padStart(2, '0')} 个部件</small></div>
          <div class="hg-parts-list" id="hg-parts-list" data-hg-list-slot="${slot}" role="tabpanel" aria-labelledby="hg-tab-${slot}">
            ${MODULES[slot].map(item => {
              const isEquipped = state.loadout[slot] === item.id;
              const isLocked = item.requires && !state.research.includes(item.requires);
              const isOwned = state.ownedModules.includes(item.id);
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
            <div><span class="hg-kicker">SKETCH MK. I</span><h3>草图一号 <span>工程草图</span></h3></div>
            <span class="hg-view-tag">蓝线 = 预览轮廓</span>
          </div>
          <div class="hg-blueprint">${renderCraftSVG(state.loadout, slot, equipped ? null : selected)}</div>
          <div class="hg-stage-bottom"><span><i></i> ${flight ? '在轨航天器 · 装配已锁定' : '4 / 4 模块已连接'}</span><span>点击船体部件切换分类</span></div>
          <div class="hg-assembly-strip">
            ${['tool', 'cargo', 'tank', 'engine'].map(key => `<button class="${slot === key ? 'is-active' : ''}" data-hg-slot="${key}" aria-label="选择${SLOTS[key].name}"><small>${SLOTS[key].number}</small>${icon(key, 16)}<span>${escape(partFor(game, key).name.split(' / ')[0])}</span></button>`).join('')}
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
            <div><dt>${slot === 'engine' ? '真空 / 海平面推力' : slot === 'tank' ? '推进剂质量' : slot === 'cargo' ? '储存容量' : '采集效率'}</dt><dd>${slot === 'engine' ? `${number(selected.thrust)} / ${number(selected.thrustSL)}` : slot === 'tank' ? selected.fuel : slot === 'cargo' ? selected.capacity : selected.yield}<small> ${slot === 'engine' ? 'kN' : slot === 'tank' ? 't' : slot === 'tool' ? '单位 / 次' : '单位'}</small></dd></div>
            ${slot === 'engine' ? `<div><dt>真空 / 海平面比冲</dt><dd>${selected.ispVac} / ${selected.ispSL} <small>s</small></dd></div>` : ''}
            <div><dt>采购费用</dt><dd>${owned ? '已拥有' : `${number(selected.cost)} CR`}</dd></div>
          </dl>
          ${[dMass && `质量 ${dMass}`, dThrust && `推力 ${dThrust}`, dDv && `Δv ${dDv}`, dCap && `货舱 ${dCap}`].filter(Boolean).length ? `<div class="hg-preview-deltas"><span>装配后变化：</span>${[dMass && `质量 ${dMass}`, dThrust && `推力 ${dThrust}`, dDv && `Δv ${dDv}`, dCap && `货舱 ${dCap}`].filter(Boolean).map(t => `<em class="hg-delta">${t}</em>`).join('')}</div>` : ''}
          ${locked ? `<div class="hg-requirement">◇ 需要研发「${escape(tech?.name || selected.requires)}」${onResearch ? '<button data-hg-action="research">前往研发 ↗</button>' : ''}</div>` : ''}
          <button class="hg-equip" data-hg-action="equip" data-hg-equip="${slot}:${selected.id}" ${equipped || locked || insufficient || flight ? 'disabled' : ''}>${equipped ? '✓ 已装配' : flight ? '航行中不可更换' : locked ? '科技尚未解锁' : insufficient ? '资金不足' : owned ? '装配此部件 →' : `购买并装配 · ${number(selected.cost)} CR`}</button>
          <p class="hg-equip-hint">${equipped ? '当前部件已连接至航天器' : locked ? '完成研发后即可购买与装配' : '仅点击装配时扣款，浏览部件不收费。'}</p>
          <div class="hg-flight-check">
            <span class="hg-kicker">PRE-FLIGHT CHECK</span>
            <p><i>·</i> 推进系统已连接</p>
            <p><i>·</i> 燃料与采集装置就绪</p>
            <p><i>${flight ? '—' : '·'}</i> ${flight ? '航天器在轨，回收后可修改' : '可执行轨道采矿任务'}</p>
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
    container.querySelector('.hg-parts-list').scrollLeft = uiState.scroll[slot] || 0;
  }

  function command(fn) {
    const list = container.querySelector('.hg-parts-list');
    if (list) uiState.scroll[list.dataset.hgListSlot] = list.scrollLeft;
    const result = fn?.();
    if (result?.message) onResult?.(result);
    if (container.isConnected) {
      render();
      container.querySelector(`[data-hg-part="${uiState.selected[uiState.slot] || game.state.loadout[uiState.slot]}"]`)?.focus({ preventScroll: true });
    }
    return result;
  }

  function click(event) {
    const button = event.target.closest('[data-hg-tab], [data-hg-part], [data-hg-slot], [data-hg-action]');
    if (!button || !container.contains(button)) return;
    event.stopPropagation();
    if (button.disabled) return;
    if (button.dataset.hgTab) return selectSlot(button.dataset.hgTab);
    if (button.dataset.hgSlot) return selectSlot(button.dataset.hgSlot);
    if (button.dataset.hgPart) {
      uiState.selected[uiState.slot] = button.dataset.hgPart;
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
      selectSlot(event.key === 'Home' ? keys[0] : event.key === 'End' ? keys.at(-1) : keys[(index + (event.key === 'ArrowRight' ? 1 : 3)) % 4]);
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
