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
let selectedTargetId = null;

const heldKeys = new Set();
const pointerHeld = { thrust: false, turn: 0, brake: false };

const icons = {
  rocket: '<path d="M14 4c3-2 5-2 6-2 0 2 0 5-2 8l-7 7-4-4 7-9Z"/><path d="m7 13-3 1-2 4 5-1m4 0-1 5 4-2 1-3M14 8h.01"/>',
  mission: '<path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5"/>',
  research: '<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>',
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

function notify(message) {
  if (!message) return;
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3200);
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
      <canvas id="paper-stage" class="paper-canvas" aria-label="白纸手绘深空探索舞台"></canvas>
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
          <h1>远航工业</h1>
          <small>ORBITAL SCAVENGER</small>
        </div>
        <div class="hud-divider"></div>
        <div class="economy-pills">
          <span class="econ-pill cr" data-live="credits">◈ ${num(s.credits)} CR</span>
          <span class="econ-pill sp" data-live="science">◇ ${num(s.science)} SP</span>
        </div>
        <nav class="nav-tools" aria-label="功能菜单">
          <button class="icon-btn" data-modal="hangar" aria-label="航天器组装">${icon('rocket')}<span class="btn-label">组装</span></button>
          <button class="icon-btn" data-modal="missions" aria-label="任务合约">${icon('mission')}<span class="btn-label">合约</span>${badge ? `<span class="badge">${badge}</span>` : ''}</button>
          <button class="icon-btn" data-modal="research" aria-label="科技研发">${icon('research')}<span class="btn-label">研发</span></button>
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
            <strong>拾荒者 01</strong>
            <span class="status-pill ${ship.status === 'crashed' ? 'crashed' : ''}" data-live="status">● ${shipStatus}</span>
          </div>
          <div class="metric">
            <div class="metric-row"><span>推进剂</span><strong data-live="fuel">${num(flying ? ship.fuel : stats.fuel)} / ${num(flying ? ship.maxFuel : stats.fuel)}</strong></div>
            <div class="sketch-bar fuel"><i data-live="fuelbar" style="width:${progress(flying ? fuelPct : 100)}%"></i></div>
          </div>
          <div class="metric">
            <div class="metric-row"><span>货舱容量</span><strong data-live="cargo">${num(cargo)} / ${num(capacity)}</strong></div>
            <div class="sketch-bar"><i data-live="cargobar" style="width:${progress((cargo / capacity) * 100)}%"></i></div>
          </div>
          ${flying ? `
            <div class="mini-stats">
              <div><small>参考天体 / 高度</small><strong data-live="altitude">${esc(tele.bodyName || '母星')} · ${num(tele.altitude)} m</strong></div>
              <div><small>速度 / 径向</small><strong data-live="velocity">${num(tele.speed)} / ${num(tele.radialSpeed)} m/s</strong></div>
              <div><small>近拱点 / 远拱点</small><strong data-live="apsides">${num(tele.periapsis)} / ${tele.apoapsis == null ? '—' : num(tele.apoapsis)} m</strong></div>
              <div><small>轨道状态</small><strong data-live="orbit">${orbitLabel(tele.orbitType)}</strong></div>
            </div>
            <div class="action-stack">
              <button class="sketch-btn primary wide" data-action="collect">${ship.status === 'landed' ? '◇ 采集地表样本' : '◇ 采集样本'}</button>
              <button class="sketch-btn wide" data-action="return">${s.flight.returning ? '取消返航' : '→ 自动返航'}</button>
              <button class="sketch-btn wide" data-action="recover">↓ 回收航天器</button>
              ${s.research.includes('staging') ? '<button class="sketch-btn wide" data-action="separate">◇ 分离助推级</button>' : ''}
              <button class="text-link" data-action="rescue">紧急救援（放弃货物）</button>
            </div>
          ` : `
            <div class="mini-stats">
              <div><small>飞船质量</small><strong>${Number(stats.mass || 0).toFixed(1)} t</strong></div>
              <div><small>引擎推力</small><strong>${num(stats.thrust)} kN</strong></div>
            </div>
            <div class="action-stack">
              <button class="sketch-btn primary wide" data-action="launch">↗ 发射航天器</button>
              <button class="sketch-btn wide" data-modal="hangar">✎ 前往组装机库</button>
            </div>
          `}
        </section>
      </div>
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
            <button class="sketch-btn small" data-action="warp" title="切换时间倍率">时间 ×${warp}</button>
            <span class="hint" data-live="hint">最近矿石 ${num(resolvedTarget(s)?.distance)} m</span>
          </div>
        </section>
      ` : `
        <div class="mobile-hangar-bar">
          <button class="sketch-btn" data-modal="hangar">✎ 组装飞船</button>
          <button class="sketch-btn primary" data-action="launch">↗ 发射航天器</button>
        </div>
      `}

      <div class="camera-controls" aria-label="镜头控制">
        <button class="sketch-btn small" data-action="view-mode">${stage?.getMode() === 'overview' ? '跟随飞船' : '星系全景'}</button>
        <button class="sketch-btn small" data-action="zoom-in" title="放大">+</button>
        <button class="sketch-btn small" data-action="zoom-out" title="缩小">−</button>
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
  const returnButton = root.querySelector('[data-action="return"]');
  if (returnButton) returnButton.textContent = s.flight.returning ? '取消返航' : '→ 自动返航';

  set('altitude', `${tele.bodyName || '母星'} · ${num(tele.altitude)} m`);
  set('velocity', `${num(tele.speed)} / ${num(tele.radialSpeed)} m/s`);
  set('apsides', `${num(tele.periapsis)} / ${tele.apoapsis == null ? '—' : num(tele.apoapsis)} m`);
  set('orbit', orbitLabel(tele.orbitType));
  set('fuel', `${num(ship.fuel)} / ${num(ship.maxFuel)}`);
  set('cargo', `${num(stats.cargoUsed)} / ${num(ship.capacity)}`);
  set('hint', `最近矿石 ${num(rock?.distance)} m`);

  const fuelbar = root.querySelector('[data-live="fuelbar"]');
  const cargobar = root.querySelector('[data-live="cargobar"]');
  if (fuelbar) fuelbar.style.width = progress((ship.fuel / ship.maxFuel) * 100) + '%';
  if (cargobar) cargobar.style.width = progress((stats.cargoUsed / ship.capacity) * 100) + '%';

  set('throttle-command', `${num((ship.throttle || 0) * 100)}%`);
  set('actual-throttle', `${num((ship.appliedThrottle || 0) * 100)}%`);
  set('attitude-rate', `${((ship.angularVelocity || 0) * 180 / Math.PI).toFixed(1)} °/s`);
  set('guidance', s.flight.returning ? '返航辅助' : (pointerHeld.brake || heldKeys.has(' ') || heldKeys.has('s') || heldKeys.has('arrowdown')) ? '逆推辅助' : '手动');

  root.querySelectorAll('[data-throttle]').forEach(input => {
    if (document.activeElement !== input) input.value = Math.round((ship.throttle || 0) * 100);
  });
  root.querySelectorAll('[data-action="sas"]').forEach(button => {
    button.textContent = `SAS ${ship.sas ? '开' : '关'}`;
    button.setAttribute('aria-pressed', String(!!ship.sas));
  });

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
    body = `<p>完成目标后领取合约奖励。每一份样本都让公司离更远的星空更近一步。</p>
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
    body = `<p>用回收样本和完成合约获得的科研点解锁新能力。当前科研点：<b>${num(s.science)} SP</b></p>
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
      }).join('')}</div>
      <p style="margin-top:16px">级间分离在本演示中会冻结分离级的位置并提高主船推力；暂不支持切换控制或单独回收分离级。</p>`;
  } else if (modal === 'help') {
    title = '飞行指南';
    body = `<p>欢迎来到远航工业。整个宇宙都在这张铅画纸上——先从近地矿石开始，熟悉轨道飞行与回收的完整循环。</p>
      <div class="info-list">
        <div class="info-line"><b>01 / 组装与发射</b><span>在机库选择模块并预览轮廓，点击「发射航天器」点火升空。</span></div>
        <div class="info-line"><b>02 / 推力与姿态</b><span>按住 <span class="kbd">W</span> / <span class="kbd">↑</span> 临时满推力；滑杆或 <span class="kbd">Z</span>/<span class="kbd">X</span> 设置持续油门；<span class="kbd">A</span>/<span class="kbd">D</span> 施加转向力矩，<span class="kbd">T</span> 切换 SAS 阻尼，<span class="kbd">空格</span> 相对参考天体逆推制动。</span></div>
        <div class="info-line"><b>03 / 采集与着陆</b><span>点击小行星可锁定目标，进入采集圈按 <span class="kbd">E</span> 采样；在母星或卫星表面以不超过 12 m/s 触地可安全着陆并采集地表样本。</span></div>
        <div class="info-line"><b>04 / 回收与镜头</b><span>滚轮缩放、拖拽平移纸面；进入母星 270 m 回收区且速度 ≤ 12 m/s 可回收结算。</span></div>
      </div>`;
  } else if (modal === 'settings') {
    title = '设置与航行日志';
    const logs = (s.log || []).slice(0, 10);
    body = `<p>进度自动保存在当前浏览器中。清除存档将重置资金、科技、任务和航行记录。</p>
      <div class="info-line"><b>当前存档</b><span>发射 ${s.stats.launches} 次 / 回收 ${s.stats.recovered} 单位矿物</span></div>
      <div class="log-list" aria-label="最近航行日志">${logs.length ? logs.map(l => `<div class="logline"><time>${num(l.time)}s</time><span>${esc(l.message)}</span></div>`).join('') : '<div class="logline"><time>0s</time><span>等待首次发射记录。</span></div>'}</div>`;
    foot = '<span>此操作不可撤销</span><button class="sketch-btn" data-action="reset">重新开始</button>';
  }

  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-label="${title}">
    <header class="modalhead">
      <div><div class="eyebrow">ORBITAL SCAVENGER</div><h2>${title}</h2></div>
      <button class="close" data-close aria-label="关闭">×</button>
    </header>
    <div class="modalbody">${body}</div>
    ${foot ? `<footer class="modalfoot">${foot}</footer>` : ''}
  </section>`;
  modalRoot.append(overlay);
}

function clearHolds() {
  heldKeys.clear();
  pointerHeld.thrust = false;
  pointerHeld.brake = false;
  pointerHeld.turn = 0;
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
  switch (target.dataset.action) {
    case 'launch':
      warp = 1;
      modal = null;
      stage?.clearTrail();
      stage?.triggerLaunch();
      act(() => game.launch());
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
    case 'return':
      act(() => (game.state.flight.returning ? game.cancelReturn() : game.returnHome()), { rebuild: false });
      break;
    case 'recover':
      act(() => game.recover());
      break;
    case 'rescue':
      if (confirm('紧急救援会放弃本次全部货物，确定继续吗？')) act(() => game.rescue());
      break;
    case 'separate':
      act(() => game.separate(), { rebuild: false });
      break;
    case 'reset':
      if (confirm('确定清除当前进度并重新开始吗？')) {
        modal = null;
        selectedTargetId = null;
        stage?.clearTrail();
        act(() => game.reset());
      }
      break;
    case 'warp':
      warp = warp === 1 ? 2 : warp === 2 ? 5 : 1;
      target.textContent = '时间 ×' + warp;
      break;
    case 'cut-throttle':
      act(() => game.setThrottle(0), { rebuild: false });
      break;
    case 'sas':
      act(() => game.setSAS(!game.state.ship.sas), { rebuild: false });
      break;
    case 'view-mode':
      if (stage) {
        stage.setMode(stage.getMode() === 'overview' ? 'auto' : 'overview');
        target.textContent = stage.getMode() === 'overview' ? '跟随飞船' : '星系全景';
      }
      break;
    case 'zoom-in':
      stage?.zoomBy(1.25);
      break;
    case 'zoom-out':
      stage?.zoomBy(0.8);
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
  if (e.key === 'Escape' && modal) {
    modal = null;
    renderShell();
    return;
  }
  if (modal || game.state.phase !== 'flight' || e.target.matches('input,textarea,select')) return;

  const key = e.key.toLowerCase();
  if (['w', 'arrowup', 'a', 'arrowleft', 'd', 'arrowright', 's', 'arrowdown', ' ', 'e', 'shift', 'control', 'z', 'x', 't'].includes(key)) {
    e.preventDefault();
  }
  heldKeys.add(key);

  if (key === 'e') {
    const rock = resolvedTarget(game.state);
    const res = act(() => game.collect(), { rebuild: false });
    if (res?.ok) {
      const msg = res.message.match(/\+\d+\s*\S+/)?.[0] || '+样本';
      const wx = game.state.ship.status === 'landed' ? game.state.ship.x : (rock?.x ?? game.state.ship.x);
      const wy = game.state.ship.status === 'landed' ? game.state.ship.y : (rock?.y ?? game.state.ship.y);
      stage?.triggerMine(wx, wy, msg);
    }
  }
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

  if (!modal) {
    game.tick(dt * warp, currentInput());
  }

  const s = game.state;
  const flying = s.phase === 'flight';

  if (wasFlight && !flying) {
    notify(s.lastMessage);
    warp = 1;
    stage?.clearTrail();
    renderShell();
  } else if (flying && s.ship.status !== previousStatus) {
    if (s.ship.status === 'crashed') stage?.triggerCrash(s.ship.x, s.ship.y);
    if (['landed', 'crashed'].includes(s.ship.status)) notify(s.lastMessage);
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
