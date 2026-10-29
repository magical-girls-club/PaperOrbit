/** Two-dimensional analogue of a KSP navball. Angles are relative to local up.
 * The body's velocity is removed before displaying the prograde marker.
 * Screen symbols are intentionally enlarged and do not represent vessel scale.
 */
export function renderFlightInstruments(container,state){
 const ship=state.ship,t=state.flight.telemetry;
 if(!container||!t)return;
 const body=state.world.bodies.find(b=>b.id===t.bodyId);
 if(!body)return;
 const up=Math.atan2(ship.y-body.y,ship.x-body.x);
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const degrees=a=>a*180/Math.PI;
 const pitch=degrees(wrap(ship.angle-up));
 const vx=ship.vx-body.vx,vy=ship.vy-body.vy;
 const prograde=degrees(wrap(Math.atan2(vy,vx)-up));
 const marker=(angle,type)=>{const r=angle*Math.PI/180,x=72+Math.sin(r)*49,y=72-Math.cos(r)*49;return `<g transform="translate(${x} ${y})" stroke="${type==='pro'?'#aac9b9':'#e7ae88'}" fill="none"><circle r="5"/><path d="M-9 0h4M5 0h4M0-9v4M0 5v4"/>${type==='retro'?'<path d="M-3-3l6 6M-3 3l6-6"/>':''}</g>`};
 container.innerHTML=`<svg viewBox="0 0 144 144" role="img" aria-label="二维姿态仪，船头相对当地天顶 ${Math.round(pitch)} 度"><defs><clipPath id="navclip"><circle cx="72" cy="72" r="61"/></clipPath></defs><circle cx="72" cy="72" r="67" fill="#101b23" stroke="#4b656b"/><g clip-path="url(#navclip)" transform="rotate(${-pitch} 72 72)"><path d="M10 72a62 62 0 0 1 124 0Z" fill="#1a3541"/><path d="M10 72a62 62 0 0 0 124 0Z" fill="#3b352d"/><path d="M10 72h124M35 45h74M35 99h74M52 24h40M52 120h40" fill="none" stroke="#8ba3a2" stroke-width=".65"/><text x="72" y="37" text-anchor="middle" fill="#acbdb8" font-size="8">UP</text><text x="72" y="113" text-anchor="middle" fill="#acbdb8" font-size="8">DOWN</text></g>${t.speed>.2?marker(prograde-pitch,'pro')+marker(prograde-pitch+180,'retro'):''}<path d="M50 72h13l9 5 9-5h13M72 64v7" fill="none" stroke="#edb08a" stroke-width="2"/><path d="M72 3v7M72 134v7M3 72h7M134 72h7" stroke="#b6c8c0"/></svg>`;
}
export function flightDeck(state){return `<section class="flight-deck" aria-label="手动飞行控制台"><div class="attitude-dial" data-instruments></div><div class="manual-settings"><div class="flight-heading"><span>MANUAL FLIGHT / 手动飞行</span><b data-live="guidance">手动</b></div><label class="throttle-label">持续油门 <output data-live="throttle-command">${Math.round((state.ship.throttle||0)*100)}%</output><input data-throttle type="range" min="0" max="100" step="1" value="${Math.round((state.ship.throttle||0)*100)}" aria-label="持续油门"/></label><div class="manual-buttons"><button class="btn small" data-action="cut-throttle">X 切断油门</button><button class="btn small" data-action="sas" aria-pressed="${state.ship.sas!==false}">SAS 开</button></div><div class="attitude-readouts"><span>实际推力 <b data-live="actual-throttle">0%</b></span><span>角速度 <b data-live="attitude-rate">0 °/s</b></span></div><p>W 临时满推力 · A/D 力矩转向 · Z 满油门 / X 切断<br>T 切换 SAS 角速度阻尼 · 空格逆推 · Shift/Ctrl 调整油门</p></div></section>`}
