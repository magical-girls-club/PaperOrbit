/**
 * Two-dimensional hand-drawn pencil analogue of a KSP navball.
 * Angles are relative to local up; body velocity is removed before displaying
 * prograde and retrograde markers.
 */

export function renderFlightInstruments(container, state) {
  const ship = state.ship;
  const t = state.flight?.telemetry;
  if (!container || !t) return;
  const body = state.world.bodies.find(b => b.id === t.bodyId);
  if (!body) return;

  const up = Math.atan2(ship.y - body.y, ship.x - body.x);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const degrees = a => (a * 180) / Math.PI;
  const pitch = degrees(wrap(ship.angle - up));
  const vx = ship.vx - body.vx;
  const vy = ship.vy - body.vy;
  const prograde = degrees(wrap(Math.atan2(vy, vx) - up));

  const marker = (angle, type) => {
    const rad = (angle * Math.PI) / 180;
    const x = (72 + Math.sin(rad) * 48).toFixed(2);
    const y = (72 - Math.cos(rad) * 48).toFixed(2);
    const color = type === 'pro' ? '#357a55' : '#cf4a3a';
    return `<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="1.5" stroke-linecap="round" fill="#f8f6ef">
      <circle r="5.2"/>
      <path d="M-9 0h3.5M5.5 0h3.5M0-9v3.5M0 5.5v3.5" fill="none"/>
      ${type === 'retro' ? '<path d="M-3-3l6 6M-3 3l6-6" fill="none"/>' : ''}
    </g>`;
  };

  container.innerHTML = `<svg viewBox="0 0 144 144" role="img" aria-label="二维姿态仪，船头相对当地天顶 ${Math.round(pitch)} 度">
    <defs>
      <clipPath id="navclip"><circle cx="72" cy="72" r="59"/></clipPath>
      <pattern id="navhatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <path d="M0 0V6" stroke="#4a4e55" stroke-opacity="0.28" stroke-width="1"/>
      </pattern>
    </defs>
    <circle cx="72" cy="72" r="66" fill="#f8f6ef" stroke="#242629" stroke-width="1.5" stroke-dasharray="140 3 90 2"/>
    <circle cx="72" cy="72" r="61" fill="none" stroke="#8c9097" stroke-width="0.75"/>
    <g clip-path="url(#navclip)" transform="rotate(${(-pitch).toFixed(2)} 72 72)">
      <path d="M10 72a62 62 0 0 1 124 0Z" fill="#2d689e" fill-opacity="0.11"/>
      <path d="M10 72a62 62 0 0 0 124 0Z" fill="url(#navhatch)"/>
      <path d="M10 72h124M35 46h74M35 98h74M52 25h40M52 119h40" fill="none" stroke="#4a4e55" stroke-width="0.85" stroke-linecap="round"/>
      <text x="72" y="39" text-anchor="middle" fill="#2d689e" font-size="8.5" font-weight="600" font-family="monospace">UP</text>
      <text x="72" y="113" text-anchor="middle" fill="#4a4e55" font-size="8.5" font-weight="600" font-family="monospace">DOWN</text>
    </g>
    ${t.speed > 0.2 ? marker(prograde - pitch, 'pro') + marker(prograde - pitch + 180, 'retro') : ''}
    <path d="M49 72h14l9 5.5 9-5.5h14M72 63v8" fill="none" stroke="#cf4a3a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M72 3v7M72 134v7M3 72h7M134 72h7" stroke="#242629" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`;
}

export function flightDeck(state) {
  const pct = Math.round((state.ship.throttle || 0) * 100);
  const sasOn = state.ship.sas !== false;
  const mode = state.ship.sasMode || (sasOn ? 'damp' : 'off');
  return `<section class="flight-deck" aria-label="手动飞行控制台">
    <div class="attitude-dial" data-instruments></div>
    <div class="manual-settings">
      <div class="flight-heading">
        <span>姿态罗盘 / 推力</span>
        <b data-live="guidance">手动</b>
      </div>
      <label class="throttle-label">
        <span>持续油门</span>
        <output data-live="throttle-command">${pct}%</output>
        <input data-throttle type="range" min="0" max="100" step="1" value="${pct}" aria-label="持续油门"/>
      </label>
      <div class="manual-buttons">
        <button class="sketch-btn small" data-action="cut-throttle">X 切断</button>
        <button class="sketch-btn small" data-action="sas" aria-pressed="${sasOn}">${sasOn ? 'SAS 开' : 'SAS 关'}</button>
        <button class="sketch-btn small" data-sas-mode="prograde" aria-pressed="${mode === 'prograde'}">顺行</button>
        <button class="sketch-btn small" data-sas-mode="retrograde" aria-pressed="${mode === 'retrograde'}">逆行</button>
      </div>
      <div class="attitude-readouts">
        <span>实际 <b data-live="actual-throttle">0%</b></span>
        <span>角速度 <b data-live="attitude-rate">0.0 °/s</b></span>
      </div>
    </div>
  </section>`;
}
