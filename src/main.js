import './style.css';
import { createGame, RESEARCH, MISSIONS } from './game.js';
import { createStage } from './stage.js';
import { renderFlightInstruments, flightDeck } from './instruments.js';
import { mountHangar } from './hangar.js';

const game = createGame();
const root = document.querySelector('#app');

const hangarUIState = {};
let hangarMount = null;
let stage = null;
let modal = null;
let toastTimer = null;
let warp = 1;
let paused = false;
let selectedTargetId = null;

const heldKeys = new Set();
const pointerHeld = { thrust: false, turn: 0, brake: false };

const icons = {
  rocket: '<path d="M14 4c3-2 5-2 6-2 0 2 0 5-2 8l-7 7-4-4 7-9Z"/><path d="m7 13-3 1-2 4 5-1m4 0-1 5 4-2 1-3M14 8h.01"/>',
  mission: '<path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5"/>',
  research: '<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>',
  save: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m12 2 1 2.5 2 .5 2.4-1 2.1 2.1-1 2.4.5 2L22 12l-3 1-.5 2 1 2.4-2.1 2.1-2.4-1-2 .5-1 3-1-3-2-.5-2.4 1-2.1-2.1 1-2.4-.5-2L2 12l3-1 .5-2-1-2.4L6.6 4.5l2.4 1 2-.5L12 2Z"/>',
};

const icon = (name, size = 15) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Math.round(Number(n) || 0).toLocaleString('zh-CN');
const progress = f => Math.max(0, Math.min(100, Number(f) || 0));
const orbitLabel = type => ({
  surface: '地表', suborbital: '亚轨道', elliptic: '椭圆轨道', escape: '逃逸轨道', crashed: '失事',
})[type] || '待命';

function formatDist(metres) {
  if (metres == null || !Number.isFinite(metres)) return '—';
  const abs = Math.abs(metres);
  if (abs >= 1000) return `${(metres / 1000).toFixed(abs >= 10000 ? 1 : 2)} km`;
  return `${Math.round(metres)} m`;
}

function notify(message) {
  if (!message) return;
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3400);
}

function activeMission(s) {
  return MISSIONS.find(m => !s.claimedMissions.includes(m.id)) || MISSIONS.at(-1);
}

function claimableCount(s) {
  return MISSIONS.filter(m => !s.claimedMissions.includes(m.id) && (s.stats[m.metric] || 0) >= m.target).length;
}

function resolvedTarget(s) {
  if (selectedTargetId) {
    const picked = s.asteroids.find(a => a.id === selectedTargetId && a.remaining > 0);
    if (picked) {
      const d = Math.hypot(picked.x - s.ship.x, picked.y - s.ship.y);
      return { ...picked, distance: d, inRange: d <= picked.radius + s.world.miningReach };
    }
    selectedTargetId = null;
  }
  return game.getNearestAsteroid();
}

function act(fn, { rebuild = true } = {}) {
  try {
    const r = fn();
    if (r?.message) notify(r.message);
    if (rebuild) renderShell();
    else updateHUD();
    return r;
  } catch (e) {
    console.error(e);
    notify('操作未完成，请重试。');
    return null;
  }
}

function renderShell() {
  hangarMount?.destroy();
  hangarMount = null;

  const s = game.state;
  const ship = s.ship;
  const stats = game.getStats();
  const flying = s.phase === 'flight';
  const tele = s.flight?.telemetry || {};
  const shipStatus = ({ flying: '飞行中', landed: '已着陆', crashed: '失事', docked: '发射台待命' })[ship.status] || '飞行中';
  const fuelPct = ship.maxFuel ? (ship.fuel / ship.maxFuel) * 100 : 100;
  const cargo = stats.cargoUsed || 0;
  const capacity = ship.capacity || stats.capacity || 1;
  const mission = activeMission(s);
  const mVal = s.stats[mission.metric] || 0;
  const mDone = s.claimedMissions.includes(mission.id);
  const mReady = !mDone && mVal >= mission.target;
  const badge = claimableCount(s);

  if (!root.querySelector('#paper-stage')) {
    root.innerHTML = `<div class="game-shell ${flying ? 'is-flight' : 'is-hangar'}">
      <canvas id="paper-stage" class="paper-canvas" aria-label="纸上星航白纸探索舞台"></canvas>
      <div class="hud-layer" data-hud></div>
      <div data-modal-root></div>
    </div>`;
    const canvas = root.querySelector('#paper-stage');
    stage = createStage(canvas, {
      onSelectTarget(id) {
        selectedTargetId = selectedTargetId === id ? null : id;
        const rock = game.state.asteroids.find(a => a.id === selectedTargetId);
        if (rock) notify(`已锁定目标：${({ iron: '铁矿', ice: '冰晶', crystal: '稀有晶体' })[rock.resource] || '小行星'}`);
      },
      onFocusChange(f) {
        root.querySelectorAll('[data-focus]').forEach(btn => {
          btn.setAttribute('aria-pressed', String(btn.dataset.focus === f));
        });
      },
    });
  } else {
    const shell = root.querySelector('.game-shell');
    shell.className = `game-shell ${flying ? 'is-flight' : 'is-hangar'}`;
  }

  const hud = root.querySelector('[data-hud]');
  hud.innerHTML = `
    <div class="hud-row">
      <header class="hud-topbar">
        <div class="brand-mark">
          <h1>纸上星航</h1>
          <small>PAPER ORBIT</small>
        </div>
        <div class="hud-divider"></div>
        <div class="economy-pills">
          <span class="econ-pill cr" data-live="credits">◈ ${num(s.credits)} CR</span>
          <span class="econ-pill sp" data-live="science">◇ ${num(s.science)} SP</span>
        </div>
        <nav class="nav-tools" aria-label="功能菜单">
          <button class="icon-btn" data-modal="hangar" aria-label="航天器组装">${icon('rocket')}<span class="btn-label">组装</span></button>
          <button class="icon-btn" data-modal="missions" aria-label="任务合约">${icon('mission')}<span class="btn-label">合约</span><span class="badge" data-live="mission-badge" ${badge ? '' : 'hidden'}>${badge || ''}</span></button>
          <button class="icon-btn" data-modal="research" aria-label="科技研发">${icon('research')}<span class="btn-label">研发</span></button>
          <button class="icon-btn" data-modal="saves" aria-label="存档管理">${icon('save')}<span class="btn-label">存档</span></button>
          <button class="icon-btn" data-modal="help" aria-label="操作指南">${icon('help')}</button>
          <button class="icon-btn" data-modal="settings" aria-label="设置">${icon('settings')}</button>
        </nav>
      </header>

      <div class="hud-right-col">
        ${!flying ? `
          <aside class="sticky-note" aria-label="当前合约便签">
            <div class="note-kicker">
              <span>CONTRACT NOTE</span>
              <span class="tag">${mDone ? '已完成' : mReady ? '可领取' : '进行中'}</span>
            </div>
            <h2>${esc(mission.name)}</h2>
            <p>${esc(mission.description)}（${num(Math.min(mVal, mission.target))} / ${num(mission.target)}）</p>
            <div class="note-footer">
              <span>◈ ${mission.credits} CR · ◇ ${mission.science} SP</span>
              ${mReady
                ? `<button class="sketch-btn small green" data-claim="${mission.id}">领取奖励</button>`
                : `<button class="text-link" data-modal="missions">查看合约 ↗</button>`}
            </div>
          </aside>
        ` : ''}

        <section class="paper-card vessel-panel" aria-label="航天器状态">
          <div class="vessel-head">
            <strong>草图一号</strong>
            <span class="status-pill ${ship.status === 'crashed' ? 'crashed' : ''}" data-live="status">● ${shipStatus}</span>
          </div>
          <div class="metric">
            <div class="metric-row"><span>推进剂</span><strong data-live="fuel">${(flying ? ship.fuel : stats.fuel).toFixed(1)} / ${(flying ? ship.maxFuel : stats.fuel).toFixed(1)} t</strong></div>
            <div class="sketch-bar fuel"><i data-live="fuelbar" style="width:${progress(flying ? fuelPct : 100)}%"></i></div>
          </div>
          <div class="metric">
            <div class="metric-row"><span>货舱容量</span><strong data-live="cargo">${num(cargo)} / ${num(capacity)}</strong></div>
            <div class="sketch-bar"><i data-live="cargobar" style="width:${progress((cargo / capacity) * 100)}%"></i></div>
          </div>
          ${flying ? `
            <div class="mini-stats">
              <div><small>参考天体 / 高度</small><strong data-live="altitude">${esc(tele.bodyName || '母星')} · ${formatDist(tele.altitude)}</strong></div>
              <div><small>相对速度（水平 / 垂直）</small><strong data-live="velocity">${num(tele.speed)} m/s (${num(Math.abs(tele.tangentialSpeed))} / ${num(tele.radialSpeed)})</strong></div>
              <div><small>近拱点 / 远拱点</small><strong data-live="apsides">${formatDist(tele.periapsis)} / ${formatDist(tele.apoapsis)}</strong></div>
              <div><small>轨道状态</small><strong data-live="orbit">${orbitLabel(tele.orbitType)}</strong></div>
            </div>
            <div class="aero-line" data-live="aero">对流层 · 动压 0.0 kPa</div>
            <div class="action-stack">
              <button class="sketch-btn primary wide" data-action="collect">${ship.status === 'landed' ? '◇ 采集地表样本' : '◇ 采集样本'}</button>
              <button class="sketch-btn wide" data-action="chute">${ship.chuteDeployed ? '☂ 降落伞已展开' : '☂ 部署降落伞'}</button>
              <button class="sketch-btn wide" data-action="recover">↓ 回收航天器</button>
              <button class="sketch-btn wide" data-action="separate" ${(s.flight.boostersAttached && s.loadout.booster !== 'none') || (s.flight.activeStage === 'lower' && s.loadout.lowerEngine !== 'none') ? '' : 'hidden'}>${s.flight.boostersAttached && s.loadout.booster !== 'none' ? '◇ 分离助推器' : '◇ 级间分离 · 启用上面级'}</button>
              <button class="text-link" data-action="terminate">${ship.status === 'crashed' ? '确认失事 · 返回发射台' : '✕ 终止任务'}</button>
            </div>
          ` : `
            <div class="mini-stats">
              <div><small>起飞质量 / 推重比</small><strong data-live="hangar-summary">${stats.mass.toFixed(1)} t · ${stats.twr.toFixed(2)}</strong></div>
              <div><small>真空 Δv</small><strong data-live="hangar-dv">${num(stats.deltaV)} m/s</strong></div>
            </div>
            <div class="action-stack">
              <button class="sketch-btn primary wide" data-action="launch">↗ 发射航天器</button>
              <button class="sketch-btn wide" data-modal="hangar">✎ 前往组装机库</button>
            </div>
          `}
        </section>
      </div>
    </div>

    <div class="pause-banner ${flying && paused ? '' : 'is-hidden'}" data-live="pause-banner" role="status">
      <span>⏸ 仿真已暂停</span>
      <button class="sketch-btn small primary" data-action="pause">▶ 继续</button>
      <button class="sketch-btn small" data-modal="saves">存档管理</button>
    </div>

    <div class="hud-row bottom">
      ${flying ? `
        <section class="paper-card flight-panel" aria-label="飞行控制面板">
          ${flightDeck(s)}
          <div class="controlbar">
            <button class="sketch-btn small" data-hold="left" aria-label="左转">左</button>
            <button class="sketch-btn small" data-hold="thrust" aria-label="推进">推</button>
            <button class="sketch-btn small" data-hold="right" aria-label="右转">右</button>
            <button class="sketch-btn small" data-hold="brake" aria-label="逆推制动">刹</button>
            <div class="warp-group" aria-label="暂停与时间倍率">
              <button class="sketch-btn small pause-btn" data-action="pause" aria-label="暂停或继续" aria-pressed="${paused}" title="暂停/继续 (Esc)">${paused ? '▶' : '⏸'}</button>
              <button class="sketch-btn small" data-action="warp-down" aria-label="降低时间倍率" title="减速 (,)" ${warp <= 1 ? 'disabled' : ''}>‹</button>
              <button class="sketch-btn small warp-readout" data-action="warp-reset" data-live="warp" title="重置为 1× (/)">×${warp}</button>
              <button class="sketch-btn small" data-action="warp-up" aria-label="提高时间倍率" title="加速 (.)">›</button>
            </div>
            <span class="hint" data-live="hint">最近矿石 ${formatDist(resolvedTarget(s)?.distance)}</span>
          </div>
        </section>
      ` : `
        <div class="mobile-hangar-bar">
          <button class="sketch-btn" data-modal="hangar">✎ 组装飞船</button>
          <button class="sketch-btn primary" data-action="launch">↗ 发射航天器</button>
        </div>
      `}

      <div class="camera-controls" aria-label="镜头与视角">
        <button class="sketch-btn small" data-focus="ship" aria-pressed="${(stage?.getFocus() || 'ship') === 'ship'}">飞船</button>
        <button class="sketch-btn small" data-focus="home" aria-pressed="${stage?.getFocus() === 'home'}">母星</button>
        <button class="sketch-btn small" data-focus="moon" aria-pressed="${stage?.getFocus() === 'moon'}">卫星</button>
        <button class="sketch-btn small" data-focus="system" aria-pressed="${stage?.getFocus() === 'system'}">星系</button>
        <button class="sketch-btn small" data-action="zoom-in" title="放大 (+)">+</button>
        <button class="sketch-btn small" data-action="zoom-out" title="缩小 (-)">−</button>
        <button class="sketch-btn small" data-action="refresh" title="重置镜头">⟲</button>
      </div>
    </div>
  `;

  if (flying) updateHUD(true);
  renderModal();
}

function updateHUD(forceDial = false) {
  const s = game.state;
  const ship = s.ship;
  const stats = game.getStats();
  const rock = resolvedTarget(s);
  const tele = s.flight.telemetry || {};
  const aero = s.flight.aero || {};

  const set = (id, text) => {
    const el = root.querySelector(`[data-live="${id}"]`);
    if (el && el.textContent !== text) el.textContent = text;
  };

  set('credits', `◈ ${num(s.credits)} CR`);
  set('science', `◇ ${num(s.science)} SP`);
  set('status', '● ' + ({ flying: '飞行中', landed: '已着陆', crashed: '失事', docked: '待命' }[ship.status] || '飞行中'));

  const statusPill = root.querySelector('[data-live="status"]');
  if (statusPill) statusPill.classList.toggle('crashed', ship.status === 'crashed');

  const collectButton = root.querySelector('[data-action="collect"]');
  if (collectButton) collectButton.textContent = ship.status === 'landed' ? '◇ 采集地表样本' : '◇ 采集样本';

  const chuteButton = root.querySelector('[data-action="chute"]');
  if (chuteButton) chuteButton.textContent = ship.chuteDeployed ? '☂ 降落伞已展开' : '☂ 部署降落伞';

  const termButton = root.querySelector('[data-action="terminate"]');
  if (termButton) termButton.textContent = ship.status === 'crashed' ? '确认失事 · 返回发射台' : '✕ 终止任务';

  const sepButton = root.querySelector('[data-action="separate"]');
  if (sepButton) {
    const canDropBooster = Boolean(s.flight.boostersAttached && s.loadout.booster !== 'none');
    const canDropLower = Boolean(s.flight.activeStage === 'lower' && s.loadout.lowerEngine !== 'none');
    sepButton.hidden = !(canDropBooster || canDropLower);
    sepButton.textContent = canDropBooster ? '◇ 分离助推器' : '◇ 级间分离 · 启用上面级';
  }

  const missionBadge = root.querySelector('[data-live="mission-badge"]');
  if (missionBadge) {
    const claimable = claimableCount(s);
    missionBadge.hidden = claimable === 0;
    missionBadge.textContent = claimable ? String(claimable) : '';
  }

  set('hangar-summary', `${stats.mass.toFixed(1)} t · ${stats.twr.toFixed(2)}`);
  set('hangar-dv', `${num(stats.deltaV)} m/s`);

  set('altitude', `${tele.bodyName || '母星'} · ${formatDist(tele.altitude)}`);
  set('velocity', `${num(tele.speed)} m/s (${num(Math.abs(tele.tangentialSpeed))} / ${num(tele.radialSpeed)})`);
  const velEl = root.querySelector('[data-live="velocity"]');
  if (velEl) {
    const lowAlt = ship.status === 'flying' && Number.isFinite(tele.altitude) && tele.altitude < 3000;
    velEl.classList.toggle('vel-safe', lowAlt && tele.speed <= 12);
    velEl.classList.toggle('vel-fast', lowAlt && tele.speed > 12);
  }
  set('apsides', `${formatDist(tele.periapsis)} / ${formatDist(tele.apoapsis)}`);
  set('orbit', orbitLabel(tele.orbitType));
  const stageParts = [];
  if (stats.boostersAttached && stats.stageFuel?.booster > 0.05) stageParts.push(`助推 ${stats.stageFuel.booster.toFixed(1)}t`);
  if (stats.hasLowerStage) stageParts.push(`一级 ${stats.stageFuel.lower.toFixed(1)}t`);
  const stageSuffix = stageParts.length ? ` (${stageParts.join(' · ')})` : '';
  set('fuel', `${ship.fuel.toFixed(1)} / ${ship.maxFuel.toFixed(1)} t${stageSuffix}`);
  set('cargo', `${num(stats.cargoUsed)} / ${num(ship.capacity)}`);
  set('hint', `最近矿石 ${formatDist(rock?.distance)}`);

  const aeroEl = root.querySelector('[data-live="aero"]');
  if (aeroEl) {
    const qKpa = ((aero.dynamicPressure || 0) / 1000).toFixed(1);
    const heat = Math.round(ship.heat || 0);
    aeroEl.textContent = aero.density > 0
      ? `${aero.layer} · 动压 ${qKpa} kPa · M ${(aero.mach || 0).toFixed(1)}${heat > 5 ? ` · 热负荷 ${heat}%` : ''}`
      : `真空环境${heat > 5 ? ` · 冷却中 ${heat}%` : ''}`;
    aeroEl.classList.toggle('hot', heat >= 45);
  }

  const fuelbar = root.querySelector('[data-live="fuelbar"]');
  const cargobar = root.querySelector('[data-live="cargobar"]');
  if (fuelbar) fuelbar.style.width = progress((ship.fuel / ship.maxFuel) * 100) + '%';
  if (cargobar) cargobar.style.width = progress((stats.cargoUsed / ship.capacity) * 100) + '%';

  set('throttle-command', `${num((ship.throttle || 0) * 100)}%`);
  set('actual-throttle', `${num((ship.appliedThrottle || 0) * 100)}%`);
  set('attitude-rate', `${((ship.angularVelocity || 0) * 180 / Math.PI).toFixed(1)} °/s`);
  const sasModeNames = { off: '手动', damp: 'SAS 阻尼', prograde: '顺行锁定', retrograde: '逆行锁定' };
  const activeBrake = pointerHeld.brake || heldKeys.has(' ') || heldKeys.has('s') || heldKeys.has('arrowdown');
  set('guidance', activeBrake ? '逆推制动' : (sasModeNames[ship.sasMode] || '手动'));

  root.querySelectorAll('[data-throttle]').forEach(input => {
    if (document.activeElement !== input) input.value = Math.round((ship.throttle || 0) * 100);
  });
  root.querySelectorAll('[data-action="sas"]').forEach(button => {
    button.textContent = `SAS ${ship.sas ? '开' : '关'}`;
    button.setAttribute('aria-pressed', String(!!ship.sas));
  });
  root.querySelectorAll('[data-sas-mode]').forEach(button => {
    button.setAttribute('aria-pressed', String(ship.sasMode === button.dataset.sasMode));
  });

  const ladder = warpLadder();
  const maxWarp = ladder.at(-1);
  set('warp', `×${warp}`);
  const downBtn = root.querySelector('[data-action="warp-down"]');
  const upBtn = root.querySelector('[data-action="warp-up"]');
  if (downBtn) downBtn.disabled = warp <= 1;
  if (upBtn) upBtn.disabled = warp >= maxWarp;

  if (forceDial || s.phase === 'flight') {
    renderFlightInstruments(root.querySelector('[data-instruments]'), s);
  }
}

function renderModal() {
  const modalRoot = root.querySelector('[data-modal-root]');
  if (!modalRoot) return;
  hangarMount?.destroy();
  hangarMount = null;
  modalRoot.replaceChildren();

  if (!modal) return;

  const s = game.state;
  if (modal === 'hangar') {
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    const host = document.createElement('section');
    host.className = 'hangar-modal';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-label', '航天器组装机库');
    overlay.append(host);
    modalRoot.append(overlay);
    hangarMount = mountHangar(host, {
      game,
      uiState: hangarUIState,
      onEquip: (slot, id) => {
        const res = game.equip(slot, id);
        if (res?.message) notify(res.message);
        updateHUD();
        return res;
      },
      onResult: res => {
        if (res?.message) notify(res.message);
        updateHUD();
      },
      onLaunch: () => {
        warp = 1;
        modal = null;
        stage?.clearTrail();
        stage?.triggerLaunch();
        act(() => game.launch());
      },
      onResearch: () => {
        modal = 'research';
        renderModal();
      },
      onClose: () => {
        modal = null;
        renderShell();
      },
    });
    return;
  }

  let title = '';
  let body = '';
  let foot = '';

  if (modal === 'missions') {
    title = '任务合约';
    body = `<p>完成飞行与科研目标后领取合约报酬，逐步迈向卫星与深空矿带。</p>
      <div class="cards">${MISSIONS.map(m => {
        const value = s.stats[m.metric] || 0;
        const claimed = s.claimedMissions.includes(m.id);
        const ready = value >= m.target;
        return `<div class="itemcard ${claimed ? 'selected' : ''}">
          <div class="note-kicker"><span>CONTRACT / ${esc(m.id)}</span></div>
          <h3>${esc(m.name)}</h3>
          <p>${esc(m.description)}<br>进度 ${num(Math.min(value, m.target))} / ${num(m.target)}</p>
          <div class="itembottom">
            <span>◈ ${m.credits} CR &nbsp; ◇ ${m.science} SP</span>
            <button class="sketch-btn small" data-claim="${m.id}" ${!ready || claimed ? 'disabled' : ''}>${claimed ? '已领取' : ready ? '领取奖励' : '进行中'}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
  } else if (modal === 'research') {
    title = '科技研发中心';
    body = `<p>利用回收样本与合约报酬积累的科研点解锁先进推进与结构技术。当前科研点：<b>${num(s.science)} SP</b></p>
      <div class="cards">${RESEARCH.map(r => {
        const done = s.research.includes(r.id);
        return `<div class="itemcard ${done ? 'selected' : ''}">
          <div class="note-kicker"><span>RESEARCH / ${esc(r.id)}</span></div>
          <h3>${esc(r.name)}</h3>
          <p>${esc(r.description)}</p>
          <div class="itembottom">
            <span>◇ ${r.cost} SP</span>
            <button class="sketch-btn small" data-research="${r.id}" ${done || s.science < r.cost ? 'disabled' : ''}>${done ? '已解锁' : '研发'}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
  } else if (modal === 'help') {
    title = '飞行指南';
    body = `<p>欢迎加入「纸上星航」。母星半径 60 km（9.81 m/s²），被 12 km 稠密大气层包裹；卫星 · 静海在 420 km 轨道运行。</p>
      <div class="info-list">
        <div class="info-line"><b>01 / 发射升空</b><span>确认起飞推重比 TWR > 1.0，在发射台推满油门（<span class="kbd">W</span> / <span class="kbd">Z</span> 或滑杆）离地起飞。</span></div>
        <div class="info-line"><b>02 / 重力转弯</b><span>穿过稠密大气时保持小迎角逐渐向右倾转，降低气动阻力并积累切向轨道速度。</span></div>
        <div class="info-line"><b>03 / 姿态与制动</b><span><span class="kbd">A</span>/<span class="kbd">D</span> 施加反作用轮力矩，<span class="kbd">T</span> 切换 SAS，点击「顺行/逆行」自动对齐速度矢量；<span class="kbd">空格</span> 自动逆推制动。</span></div>
        <div class="info-line"><b>04 / 再入与开伞</b><span>高速再入会产生气动加热；高度降至 5,000 m 以下且空速低于 300 m/s 时按 <span class="kbd">P</span> 展开降落伞平稳着陆后回收。</span></div>
        <div class="info-line"><b>05 / 视角与时间</b><span>滚轮或 <span class="kbd">+</span>/<span class="kbd">-</span> 无缝缩放至整个星系，点击「飞船/母星/卫星/星系」或按 <span class="kbd">M</span> 切换聚焦；<span class="kbd">,</span>/<span class="kbd">.</span>/<span class="kbd">/</span> 平滑调节时间倍率。</span></div>
        <div class="info-line"><b>06 / 暂停与存档</b><span>飞行中按 <span class="kbd">Esc</span> 或 <span class="kbd">⏸</span> 暂停/继续仿真（暂停时可自由缩放观察星图）；按 <span class="kbd">F5</span> 快速存档、<span class="kbd">F9</span> 快速读档，或在「存档」管理多个槽位并导入/导出 JSON。</span></div>
      </div>`;
  } else if (modal === 'saves') {
    title = '存档管理';
    const slots = game.listSaves();
    const fmtTime = ts => (ts ? new Date(ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '空槽位');
    const summaryText = sum => {
      if (!sum) return '尚无保存记录';
      if (sum.phase === 'hangar') return `整备发射台 · ◈ ${num(sum.credits)} CR · ◇ ${num(sum.science)} SP`;
      const st = ({ flying: '在轨飞行', landed: '表面着陆', crashed: '失事' })[sum.status] || '飞行中';
      return `${st} · ${sum.bodyName} · ${formatDist(sum.altitude)} · ◈ ${num(sum.credits)} CR`;
    };
    body = `<p>支持快速存档（<span class="kbd">F5</span> 保存 / <span class="kbd">F9</span> 读取）、多槽位切换与本地 JSON 备份导入。</p>
      <div class="save-toolbar">
        <button class="sketch-btn small primary" data-save-slot="quick">✎ 快速保存 (F5)</button>
        <button class="sketch-btn small" data-load-slot="quick" ${slots[0]?.empty ? 'disabled' : ''}>↻ 快速读取 (F9)</button>
        <button class="sketch-btn small" data-action="export-save">↓ 导出 JSON</button>
        <button class="sketch-btn small" data-action="import-save">↑ 导入 JSON</button>
        <input type="file" accept=".json,application/json" data-import-file hidden/>
      </div>
      <div class="save-slots">${slots.map(slot => `
        <div class="save-slot-card ${slot.empty ? 'is-empty' : ''}">
          <div class="save-slot-head">
            <strong>${esc(slot.name)}</strong>
            <time>${esc(fmtTime(slot.savedAt))}</time>
          </div>
          <div class="save-slot-summary">${esc(summaryText(slot.summary))}</div>
          <div class="save-slot-actions">
            <button class="sketch-btn small" data-save-slot="${slot.id}">保存</button>
            <button class="sketch-btn small" data-load-slot="${slot.id}" ${slot.empty ? 'disabled' : ''}>读取</button>
            <button class="sketch-btn small" data-delete-slot="${slot.id}" ${slot.empty ? 'disabled' : ''}>删除</button>
          </div>
        </div>
      `).join('')}</div>`;
  } else if (modal === 'settings') {
    title = '设置与航行日志';
    const logs = (s.log || []).slice(0, 10);
    body = `<p>航行进度自动保存在当前浏览器中。清除存档将重置资金、科技、任务与飞行日志。</p>
      <div class="info-line"><b>当前存档</b><span>发射 ${s.stats.launches} 次 / 回收 ${s.stats.recovered} 单位矿物</span></div>
      <div class="log-list" aria-label="最近航行日志">${logs.length ? logs.map(l => `<div class="logline"><time>${num(l.time)}s</time><span>${esc(l.message)}</span></div>`).join('') : '<div class="logline"><time>0s</time><span>等待首次发射记录。</span></div>'}</div>`;
    foot = '<span>此操作不可撤销</span><button class="sketch-btn" data-action="reset">重新开始</button>';
  }

  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-label="${title}">
    <header class="modalhead">
      <div><div class="eyebrow">PAPER ORBIT</div><h2>${title}</h2></div>
      <button class="close" data-close aria-label="关闭">×</button>
    </header>
    <div class="modalbody">${body}</div>
    ${foot ? `<footer class="modalfoot">${foot}</footer>` : ''}
  </section>`;
  modalRoot.append(overlay);
}

function setPaused(next, { silent = false } = {}) {
  paused = Boolean(next);
  const btn = root.querySelector('[data-action="pause"]');
  if (btn) {
    btn.textContent = paused ? '▶' : '⏸';
    btn.setAttribute('aria-pressed', String(paused));
  }
  const banner = root.querySelector('[data-live="pause-banner"]');
  if (banner) {
    banner.classList.toggle('is-hidden', !(game.state.phase === 'flight' && paused && !modal));
  }
  if (!silent) notify(paused ? '仿真已暂停（可自由缩放查看星图）' : '已恢复飞行仿真');
}

function applyLoadedState(res) {
  if (res?.message) notify(res.message);
  if (!res?.ok) return;
  warp = 1;
  modal = null;
  selectedTargetId = null;
  wasFlight = game.state.phase === 'flight';
  previousStatus = game.state.ship.status;
  previousRefBodyId = game.state.flight?.telemetry?.bodyId || 'home';
  wasInAtmo = (game.state.flight?.aero?.density || 0) > 0;
  wasNearMoon = game.state.flight?.telemetry?.bodyId === 'moon';
  stage?.clearTrail();
  stage?.resetView();
  paused = game.state.phase === 'flight';
  renderShell();
}

function clearHolds() {
  heldKeys.clear();
  pointerHeld.thrust = false;
  pointerHeld.brake = false;
  pointerHeld.turn = 0;
}

const ATMO_WARPS = [1, 2, 3, 4, 5];
const VAC_WARPS = [1, 2, 3, 5, 10, 20, 50, 100, 250, 500];

function warpLadder() {
  const inAtmo = (game.state.flight?.aero?.density || 0) > 0;
  return inAtmo ? ATMO_WARPS : VAC_WARPS;
}

function setWarp(next) {
  const ladder = warpLadder();
  const clamped = ladder.includes(next) ? next : (ladder.find(v => v >= next) || ladder.at(-1));
  warp = clamped;
  const el = root.querySelector('[data-live="warp"]');
  if (el) el.textContent = `×${warp}`;
  const downBtn = root.querySelector('[data-action="warp-down"]');
  const upBtn = root.querySelector('[data-action="warp-up"]');
  if (downBtn) downBtn.disabled = warp <= 1;
  if (upBtn) upBtn.disabled = warp >= ladder.at(-1);
}

function stepWarp(delta) {
  const ladder = warpLadder();
  let idx = ladder.indexOf(warp);
  if (idx === -1) {
    idx = ladder.findIndex(v => v >= warp);
    if (idx === -1) idx = ladder.length - 1;
  }
  const nextIdx = Math.max(0, Math.min(ladder.length - 1, idx + delta));
  setWarp(ladder[nextIdx]);
}

root.addEventListener('click', e => {
  const target = e.target.closest('button');
  if (!target) {
    if (e.target.classList.contains('overlay')) {
      modal = null;
      renderShell();
    }
    return;
  }
  if (target.dataset.close !== undefined) {
    modal = null;
    renderShell();
    return;
  }
  if (target.dataset.modal) {
    clearHolds();
    modal = target.dataset.modal === 'dashboard' ? null : target.dataset.modal;
    renderModal();
    return;
  }
  if (target.dataset.claim) {
    act(() => game.claimMission(target.dataset.claim));
    return;
  }
  if (target.dataset.research) {
    act(() => game.research(target.dataset.research));
    return;
  }
  if (target.dataset.sasMode) {
    const next = game.state.ship.sasMode === target.dataset.sasMode ? 'damp' : target.dataset.sasMode;
    act(() => game.setSASMode(next), { rebuild: false });
    return;
  }
  if (target.dataset.focus) {
    stage?.setFocus(target.dataset.focus, { fit: true });
    return;
  }
  if (target.dataset.saveSlot) {
    const res = game.saveSlot(target.dataset.saveSlot);
    if (res?.message) notify(res.message);
    if (modal === 'saves') renderModal();
    return;
  }
  if (target.dataset.loadSlot) {
    applyLoadedState(game.loadSlot(target.dataset.loadSlot));
    return;
  }
  if (target.dataset.deleteSlot) {
    const res = game.deleteSlot(target.dataset.deleteSlot);
    if (res?.message) notify(res.message);
    if (modal === 'saves') renderModal();
    return;
  }
  switch (target.dataset.action) {
    case 'launch':
      warp = 1;
      paused = false;
      modal = null;
      stage?.clearTrail();
      stage?.triggerLaunch();
      act(() => game.launch());
      break;
    case 'pause':
      setPaused(!paused);
      break;
    case 'export-save': {
      const blob = new Blob([game.exportSave()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `paper-orbit-save-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('已导出 JSON 存档文件');
      break;
    }
    case 'import-save':
      root.querySelector('[data-import-file]')?.click();
      break;
    case 'collect': {
      const rock = resolvedTarget(game.state);
      const res = act(() => game.collect(), { rebuild: false });
      if (res?.ok) {
        const msg = res.message.match(/\+\d+\s*[^\s，,]+/)?.[0] || '+样本';
        const wx = game.state.ship.status === 'landed' ? game.state.ship.x : (rock?.x ?? game.state.ship.x);
        const wy = game.state.ship.status === 'landed' ? game.state.ship.y : (rock?.y ?? game.state.ship.y);
        stage?.triggerMine(wx, wy, msg);
      }
      break;
    }
    case 'chute':
      act(() => game.deployChute(), { rebuild: false });
      break;
    case 'recover':
      act(() => game.recover());
      break;
    case 'terminate':
      if (game.state.ship.status === 'crashed' || confirm('终止任务将报废当前在轨飞船并丢失未回收货物，确定返回发射台吗？')) {
        warp = 1;
        paused = false;
        stage?.clearTrail();
        act(() => game.terminateMission());
      }
      break;
    case 'separate':
      act(() => game.separate(), { rebuild: false });
      break;
    case 'reset':
      if (confirm('确定清除当前进度并重新开始吗？')) {
        modal = null;
        selectedTargetId = null;
        warp = 1;
        stage?.clearTrail();
        act(() => game.reset());
      }
      break;
    case 'warp-up':
      stepWarp(1);
      break;
    case 'warp-down':
      stepWarp(-1);
      break;
    case 'warp-reset':
      setWarp(1);
      break;
    case 'cut-throttle':
      act(() => game.setThrottle(0), { rebuild: false });
      break;
    case 'sas':
      act(() => game.setSAS(!game.state.ship.sas), { rebuild: false });
      break;
    case 'zoom-in':
      stage?.zoomBy(1.35);
      break;
    case 'zoom-out':
      stage?.zoomBy(1 / 1.35);
      break;
    case 'refresh':
      stage?.resetView();
      break;
  }
});

root.addEventListener('input', e => {
  if (e.target.matches('[data-throttle]')) {
    game.setThrottle(Number(e.target.value) / 100, { silent: true });
    updateHUD();
  }
});

root.addEventListener('change', e => {
  if (e.target.matches('[data-throttle]')) {
    game.save();
  }
  if (e.target.matches('[data-import-file]')) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then(text => applyLoadedState(game.importSave(text)));
  }
});

function setHold(name, on) {
  if (name === 'thrust') pointerHeld.thrust = on;
  if (name === 'brake') pointerHeld.brake = on;
  if (name === 'left') pointerHeld.turn = on ? -1 : 0;
  if (name === 'right') pointerHeld.turn = on ? 1 : 0;
}

root.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-hold]');
  if (b) {
    e.preventDefault();
    setHold(b.dataset.hold, true);
  }
});

window.addEventListener('pointerup', () => {
  pointerHeld.thrust = false;
  pointerHeld.brake = false;
  pointerHeld.turn = 0;
});
window.addEventListener('pointercancel', () => {
  pointerHeld.thrust = false;
  pointerHeld.brake = false;
  pointerHeld.turn = 0;
});
window.addEventListener('blur', clearHolds);

window.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.key === 'F5') {
    e.preventDefault();
    const res = game.saveSlot('quick');
    if (res?.message) notify(res.message);
    if (modal === 'saves') renderModal();
    return;
  }
  if (e.key === 'F9') {
    e.preventDefault();
    applyLoadedState(game.loadSlot('quick'));
    return;
  }
  if (e.key === 'Escape') {
    if (modal) {
      modal = null;
      renderShell();
    } else if (game.state.phase === 'flight') {
      setPaused(!paused);
    }
    return;
  }
  if (modal || game.state.phase !== 'flight' || e.target.matches('input,textarea,select')) return;

  const key = e.key.toLowerCase();
  if (['w', 'arrowup', 'a', 'arrowleft', 'd', 'arrowright', 's', 'arrowdown', ' ', 'e', 'p', 'shift', 'control', 'z', 'x', 't', '.', ',', '/', 'm', '=', '+', '-'].includes(key)) {
    e.preventDefault();
  }
  heldKeys.add(key);

  if (key === '.') stepWarp(1);
  if (key === ',') stepWarp(-1);
  if (key === '/') setWarp(1);
  if (key === '=' || key === '+') stage?.zoomBy(1.35);
  if (key === '-') stage?.zoomBy(1 / 1.35);
  if (key === 'm') stage?.setFocus(stage.getFocus() === 'system' ? 'ship' : 'system', { fit: true });

  if (key === 'e') {
    const rock = resolvedTarget(game.state);
    const res = act(() => game.collect(), { rebuild: false });
    if (res?.ok) {
      const msg = res.message.match(/\+\d+\s*[^\s，,]+/)?.[0] || '+样本';
      const wx = game.state.ship.status === 'landed' ? game.state.ship.x : (rock?.x ?? game.state.ship.x);
      const wy = game.state.ship.status === 'landed' ? game.state.ship.y : (rock?.y ?? game.state.ship.y);
      stage?.triggerMine(wx, wy, msg);
    }
  }
  if (key === 'p') act(() => game.deployChute(), { rebuild: false });
  if (key === 'z') {
    const res = game.setThrottle(1, { silent: true });
    game.save();
    if (res?.message) notify(res.message);
    updateHUD();
  }
  if (key === 'x') {
    const res = game.setThrottle(0, { silent: true });
    game.save();
    if (res?.message) notify(res.message);
    updateHUD();
  }
  if (key === 't') act(() => game.setSAS(!game.state.ship.sas), { rebuild: false });
  if (key === 'shift') {
    const res = game.setThrottle(Math.min(1, (game.state.ship.throttle || 0) + 0.1), { silent: true });
    game.save();
    if (res?.message) notify(res.message);
    updateHUD();
  }
  if (key === 'control') {
    const res = game.setThrottle(Math.max(0, (game.state.ship.throttle || 0) - 0.1), { silent: true });
    game.save();
    if (res?.message) notify(res.message);
    updateHUD();
  }
});

window.addEventListener('keyup', e => {
  heldKeys.delete(e.key.toLowerCase());
});

let previous = performance.now();
let wasFlight = game.state.phase === 'flight';
let previousStatus = game.state.ship.status;
let previousRefBodyId = game.state.flight?.telemetry?.bodyId || 'home';
let wasInAtmo = true;
let wasNearMoon = false;
let lastHudSync = 0;
let lastSave = previous;

function currentInput() {
  const left = heldKeys.has('a') || heldKeys.has('arrowleft') || pointerHeld.turn < 0;
  const right = heldKeys.has('d') || heldKeys.has('arrowright') || pointerHeld.turn > 0;
  const turn = (right ? 1 : 0) - (left ? 1 : 0);
  const thrust = heldKeys.has('w') || heldKeys.has('arrowup') || pointerHeld.thrust;
  const brake = heldKeys.has('s') || heldKeys.has('arrowdown') || heldKeys.has(' ') || pointerHeld.brake;
  return { turn, brake, ...(thrust ? { thrust: 1 } : {}) };
}

function frame(now) {
  const dt = Math.min((now - previous) / 1000, 0.1);
  previous = now;

  if (!modal && !paused) {
    // Safety-clamp high warp in atmosphere or lunar approach
    const teleNow = game.state.flight?.telemetry;
    const refId = teleNow?.bodyId || 'home';
    const inAtmo = (game.state.flight?.aero?.density || 0) > 0;
    const nearMoon = refId === 'moon' && (teleNow?.altitude ?? Infinity) < 15000;
    if (inAtmo && warp > 5) {
      setWarp(5);
    }
    if (!wasInAtmo && inAtmo && warp > 5) {
      setWarp(1);
      notify('进入大气层，时间倍率已自动降至 1×');
    }
    if (previousRefBodyId !== 'moon' && refId === 'moon' && warp > 10) {
      setWarp(1);
      notify('进入卫星引力范围，时间倍率已自动降至 1×');
    } else if (!wasNearMoon && nearMoon && warp > 5) {
      setWarp(1);
      notify('接近卫星表面，时间倍率已自动降至 1×');
    }
    wasInAtmo = inAtmo;
    wasNearMoon = nearMoon;
    previousRefBodyId = refId;

    game.tick(dt * warp, currentInput());
  }

  const s = game.state;
  const flying = s.phase === 'flight';

  if (wasFlight && !flying) {
    notify(s.lastMessage);
    setWarp(1);
    stage?.clearTrail();
    renderShell();
  } else if (flying && s.ship.status !== previousStatus) {
    if (s.ship.status === 'crashed') stage?.triggerCrash(s.ship.x, s.ship.y);
    if (['landed', 'crashed'].includes(s.ship.status)) {
      setWarp(1);
      notify(s.lastMessage);
    }
    updateHUD(true);
  } else if (flying && !modal && now - lastHudSync > 50) {
    updateHUD(true);
    lastHudSync = now;
  }

  previousStatus = s.ship.status;
  wasFlight = flying;

  if (flying && now - lastSave > 5000) {
    game.save();
    lastSave = now;
  }

  stage?.render({ ...s, target: flying ? resolvedTarget(s) : null }, now, dt);
  requestAnimationFrame(frame);
}

renderShell();
requestAnimationFrame(frame);
