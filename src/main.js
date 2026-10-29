import './style.css';
import { renderFlightInstruments, flightDeck } from './instruments.js';
import { mountHangar } from './hangar.js';
import { createGame, RESEARCH, MISSIONS } from './game.js';
import { renderOrbitalMap } from './visual.js';

const game = createGame();
const root = document.querySelector('#app');
const hangarUIState = {};
let hangarMount = null;
let modal = null, toastTimer, lastRender = 0, warp = 1;
const held = { thrust:false, turn:0, brake:false, mine:false };
const icons = {
  logo:'<path d="M4 19 12 4l8 15-8-4-8 4Z"/><path d="M12 4v11"/>',
  dashboard:'<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  rocket:'<path d="M14 4c3-2 5-2 6-2 0 2 0 5-2 8l-7 7-4-4 7-9Z"/><path d="m7 13-3 1-2 4 5-1m4 0-1 5 4-2 1-3M14 8h.01"/>',
  mission:'<path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5"/>',
  research:'<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m12 2 1 2.5 2 .5 2.4-1 2.1 2.1-1 2.4.5 2L22 12l-3 1-.5 2 1 2.4-2.1 2.1-2.4-1-2 .5-1 3-1-3-2-.5-2.4 1-2.1-2.1 1-2.4-.5-2L2 12l3-1 .5-2-1-2.4L6.6 4.5l2.4 1 2-.5L12 2Z"/>'
};
function icon(name, size=20){ return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`; }
function esc(x){return String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function num(n){return Math.round(Number(n)||0).toLocaleString('zh-CN')}
function notify(message){ if(!message)return; document.querySelector('.toast')?.remove(); const el=document.createElement('div');el.className='toast';el.setAttribute('role','status');el.textContent=message;document.body.append(el);clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.remove(),3500); }
function act(fn){try{const r=fn(); if(r?.message)notify(r.message); render();}catch(e){console.error(e);notify('操作未完成，请重试。')}}
function navButton(key,label,ic){return `<button class="navbtn ${key==='dashboard'&&!modal?'active':''}" data-modal="${key}" title="${label}" aria-label="${label}">${icon(ic)}</button>`}
function progress(f){return Math.max(0,Math.min(100,Number(f)||0))}
function orbitLabel(type){return ({surface:'地表',suborbital:'亚轨道',elliptic:'椭圆轨道',escape:'逃逸轨道',crashed:'失事'})[type]||'等待遥测'}
const mobileControls="<div class=\"mobile-flight-dock\" aria-label=\"移动端飞行控制\"><div class=\"mobile-telemetry\" data-live=\"mobile-telemetry\">遥测连接中</div><button class=\"btn small\" data-hold=\"left\" aria-label=\"左转\">左</button><button class=\"btn small\" data-hold=\"thrust\" aria-label=\"推进\">推</button><button class=\"btn small\" data-hold=\"right\" aria-label=\"右转\">右</button><button class=\"btn small\" data-hold=\"brake\" aria-label=\"逆推制动\">刹</button><button class=\"btn small\" data-action=\"collect\">采集</button><button class=\"btn small\" data-action=\"return\">返航</button></div>";
function render(){
 hangarMount?.destroy(); hangarMount=null;
 const s=game.state, ship=s.ship||{}, stats=game.getStats(), flying=s.phase==='flight';
 const tele=s.flight?.telemetry || {}; const shipStatus=({flying:'飞行中',landed:'已着陆',crashed:'失事',docked:'已停靠'})[ship.status]||'飞行中';
 const fuel=ship.maxFuel ? ship.fuel/ship.maxFuel*100 : 100;
 const cargo=stats.cargoUsed||0;
 const capacity=ship.capacity||stats.capacity||1;
 const logs=(s.log||[]).slice(0,2);
 const mission=MISSIONS.find(m=>m.id==='first-ore')||{};
 const done=(s.stats.recovered||0)>=mission.target;
 const hasCargo=cargo>0 || Object.values(s.inventory||{}).some(n=>n>0);
 root.innerHTML=`<div class="app ${flying?'is-flying':''}"><aside class="rail"><div class="logo">${icon('logo',22)}</div><nav class="railnav" aria-label="主导航">${navButton('dashboard','任务控制','dashboard')}${navButton('hangar','航天器组装','rocket')}${navButton('missions','任务合约','mission')}${navButton('research','科技研发','research')}<span class="mobile-nav-extra">${navButton('help','操作指南','help')}${navButton('settings','设置','settings')}</span></nav><div class="railbottom">${navButton('help','操作指南','help')}${navButton('settings','设置','settings')}</div></aside><main class="main"><header class="topbar"><div class="brand"><strong>远航工业</strong><div class="divider"></div><span>ORBITAL SCAVENGER / 航天运营中心</span></div><div class="topstats"><div class="topstat"><span class="symbol">◈</span><small>资金</small><b>${num(s.credits)}</b> CR</div><div class="topstat"><span class="symbol">◇</span><small>科研点</small><b>${num(s.science)}</b> SP</div><div class="profile">远</div></div></header><div class="content"><div class="pagehead"><div><div class="eyebrow">FLIGHT OPERATIONS / 01</div><h1>任务控制中心</h1><p>每一次远航，都从这里开始。</p></div><div class="headright">航天中心 / 远航工业<br><b>系统运行正常 &nbsp; ●</b></div></div><div class="dashboard"><div class="leftcol"><section class="panel"><div class="panelhead"><div class="paneltitle"><span class="idx">01</span> 当前合约</div><span class="panelmore">CONTRACT</span></div><div class="missionbody"><span class="tag">${done?'已完成':'进行中'}</span><h3>${esc(mission.name||mission.title||'第一次接触')}</h3><p>${esc(mission.description||'出发探索近地小行星，带回第一份珍贵的星际样本。')}</p><div class="rule"></div><div class="sectionlabel">MISSION OBJECTIVES</div><div class="objective"><span class="check ${flying||hasCargo||done?'done':''}">${flying||hasCargo||done?'':''}</span><span>组装并发射航天器</span></div><div class="objective"><span class="check ${hasCargo||done?'done':''}">${hasCargo||done?'':''}</span><span>采集矿物或地表样本</span></div><div class="objective"><span class="check ${done?'done':''}">${done?'':''}</span><span>返回母星并完成回收</span></div><div class="reward"><div><div class="sectionlabel">CONTRACT REWARD</div><strong>◈ ${num(mission.credits||0)} CR</strong></div><button class="textbutton" data-modal="missions">查看合约 ↗</button></div></div></section><section class="panel guidebox"><div class="guideicon">◇</div><h4>宇宙，近在咫尺</h4><p>从机库组装你的第一艘飞船。前往小行星采集资源，再安全返回母星换取收益。</p><button class="textbutton" style="margin-top:15px" data-modal="help">阅读飞行指南 →</button></section></div><section class="panel map-panel"><div class="panelhead maphead"><div class="paneltitle"><span class="idx">02</span> 星系航图 <span class="panelmore" style="margin-left:8px">SYSTEM MAP</span></div><div class="live">实时追踪</div></div><div class="map-wrap" id="orbital-map"></div><div class="map-overlay"><div class="sectionlabel">CURRENT LOCATION</div><strong data-live="location">${flying?(ship.status==='landed'?'已着陆':ship.status==='crashed'?'飞船失事':'深空航行中')+' · 最近矿石 '+num(game.getNearestAsteroid()?.distance)+' m':'母星 · 航天中心'}</strong></div><div class="map-controls"><button class="square" data-modal="help" title="航图说明">?</button><button class="square" data-action="refresh" title="重置视图">+</button></div></section><div class="rightcol"><section class="panel"><div class="panelhead"><div class="paneltitle"><span class="idx">03</span> 航天器状态</div><span class="panelmore">VESSEL</span></div><div class="shipbody"><div class="shipname"><div class="shipicon">${icon('rocket',25)}</div><div><h3>拾荒者 01</h3><span>SCAVENGER MK. I</span></div></div><div class="statusline"><span>任务状态</span><span class="statuspill" data-live="status">● ${flying?shipStatus:'发射准备就绪'}</span></div><div class="metric"><div class="metricrow"><span>推进剂</span><strong data-live="fuel">${num(flying?ship.fuel:stats.fuel)} / ${num(flying?ship.maxFuel:stats.fuel)}</strong></div><div class="bar orange"><i data-live="fuelbar" style="width:${progress(flying?fuel:100)}%"></i></div></div><div class="metric"><div class="metricrow"><span>货舱容量</span><strong data-live="cargo">${num(cargo)} / ${num(capacity)}</strong></div><div class="bar"><i data-live="cargobar" style="width:${progress(cargo/capacity*100)}%"></i></div></div><div class="data-grid"><div><small>距离母星</small><strong data-live="distance">${num(s.flight?.distance||0)} <span class="muted">m</span></strong></div><div><small>航行时间</small><strong data-live="time">${num(s.flight?.time||0)} <span class="muted">s</span></strong></div><div><small>飞船质量</small><strong>${Number(stats.mass||0).toFixed(1)} <span class="muted">t</span></strong></div><div><small>引擎推力</small><strong>${num(stats.thrust)} <span class="muted">kN</span></strong></div></div><div class="shipactions">${flying?'<button class="btn primary wide" data-action="collect">◇ &nbsp; '+(ship.status==='landed'?'采集地表样本':'采集样本')+'</button><button class="btn wide" data-action="return">→ &nbsp; '+(s.flight.returning?'取消返航':'自动返航')+'</button><button class="btn wide" data-action="recover">↓ &nbsp; 回收航天器</button><button class="textbutton" data-action="rescue">紧急救援（放弃货物）</button>' + (s.research.includes('staging') ? '<button class="btn wide" data-action="separate">◇ &nbsp; 分离助推级</button>' : '') + '':'<button class="btn primary wide" data-action="launch">↗ &nbsp; 发射航天器</button><button class="btn wide" data-modal="hangar">→ &nbsp; 前往组装机库</button>'}</div></div></section><section class="panel"><div class="panelhead"><div class="paneltitle"><span class="idx">04</span> 地面控制</div><span class="panelmore">CREW</span></div><div class="crewbox"><div class="crewrow"><div class="avatar">航</div><div><strong>飞行控制中心</strong><small>MISSION CONTROL</small></div><span class="green-dot"></span></div><p class="muted" style="font-size:10px;line-height:1.7;margin:14px 0 0">${flying?'保持通讯畅通。记得为返航保留燃料。':'所有系统已就绪。准备开启新的旅程。'}</p></div></section></div></div><div class="bottom-grid"><section class="panel bottom-panel"><div class="panelhead"><div class="paneltitle"><span class="idx">05</span> ${flying?'飞行控制':'任务流程'}</div><span class="panelmore">${flying?'FLIGHT CONTROLS':'MISSION SEQUENCE'}</span></div><div class="bottom-content">${flying?`${flightDeck(s)}<div class="controlbar"><button class="btn small" data-hold="left">左转</button><button class="btn small" data-hold="thrust">推进</button><button class="btn small" data-hold="right">右转</button><button class="btn small" data-hold="brake">逆推</button><button class="btn small" data-action="warp" title="切换时间倍率">时间 ×${warp}</button><span class="hint" data-live="hint">最近矿石 ${num(game.getNearestAsteroid()?.distance)} m · 按住操作</span></div><div class="orbit-telemetry" aria-label="轨道遥测"><div><small>参考天体 / 高度</small><b data-live="altitude">${esc(tele.bodyName||'母星')} · ${num(tele.altitude)} m</b></div><div><small>相对速度 / 径向速度</small><b data-live="velocity">${num(tele.speed)} / ${num(tele.radialSpeed)} m/s</b></div><div><small>近拱点 / 远拱点</small><b data-live="apsides">${num(tele.periapsis)} / ${tele.apoapsis == null?'—':num(tele.apoapsis)} m</b></div><div><small>轨道状态</small><b data-live="orbit">${orbitLabel(tele.orbitType)}</b></div></div>`:`<div class="flightsteps"><div class="step active"><b>01</b>组装</div><div class="step"><b>02</b>发射</div><div class="step"><b>03</b>采集</div><div class="step"><b>04</b>回收</div></div><p class="muted" style="font-size:10px;margin:17px 0 0">准备好了吗？检查飞船配置，开始你的第一项任务。</p>`}</div></section><section class="panel bottom-panel"><div class="panelhead"><div class="paneltitle"><span class="idx">06</span> 任务日志</div><span class="panelmore">ACTIVITY LOG</span></div><div class="bottom-content">${logs.length?logs.map((l,i)=>`<div class="logline"><time>${i===0?'LATEST':'EARLIER'}</time><span>${esc(typeof l==='string'?l:l.message||l.text||'系统状态更新')}</span></div>`).join(''):'<div class="logline"><time>00:00</time><span>航天中心已上线，等待任务指令。</span></div><div class="logline"><time>SYS</time><span>欢迎来到远航工业。</span></div>'}</div></section></div><div class="footer"><span>ORBITAL SCAVENGER &nbsp; / &nbsp; BUILD 0.1</span><span>● ALL SYSTEMS OPERATIONAL</span></div></div></main>${flying?mobileControls:''}</div>`;
 renderOrbitalMap(document.querySelector('#orbital-map'), {...s, target:flying?game.getNearestAsteroid():null});
 if(flying && !modal) updateFlight();
 if(modal) renderModal();
}
function updateFlight(){
 const s=game.state, ship=s.ship, stats=game.getStats(), rock=game.getNearestAsteroid();
 const set=(id,text)=>{const el=root.querySelector('[data-live="'+id+'"]');if(el)el.textContent=text};
 const tele=s.flight.telemetry||{};
 set('location', (ship.status==='landed'?'已着陆':ship.status==='crashed'?'飞船失事':'深空航行中')+' · 最近矿石 '+num(rock?.distance)+' m');
 set('status','● '+(({flying:'飞行中',landed:'已着陆',crashed:'失事'})[ship.status]||'飞行中'));
 const collectButton=root.querySelector('[data-action=collect]');if(collectButton)collectButton.textContent=ship.status==='landed'?'◇ 采集地表样本':'◇ 采集样本';
 set('altitude',(tele.bodyName||'母星')+' · '+num(tele.altitude)+' m');
 set('mobile-telemetry','高度 '+num(tele.altitude)+' m · 速度 '+num(tele.speed)+' m/s · 矿石 '+num(rock?.distance)+' m');
 set('velocity',num(tele.speed)+' / '+num(tele.radialSpeed)+' m/s');
 set('apsides',num(tele.periapsis)+' / '+(tele.apoapsis == null?'—':num(tele.apoapsis))+' m');
 set('orbit',orbitLabel(tele.orbitType));
 set('fuel',num(ship.fuel)+' / '+num(ship.maxFuel));
 set('cargo',num(stats.cargoUsed)+' / '+num(ship.capacity));
 set('distance',num(s.flight.distance)+' m');set('time',num(s.flight.time)+' s');
 set('hint','最近矿石 '+num(rock?.distance)+' m · 按住操作');
 const fuelbar=root.querySelector('[data-live="fuelbar"]'), cargobar=root.querySelector('[data-live="cargobar"]');
 if(fuelbar)fuelbar.style.width=progress(ship.fuel/ship.maxFuel*100)+'%';
 if(cargobar)cargobar.style.width=progress(stats.cargoUsed/ship.capacity*100)+'%';
 const map=root.querySelector('#orbital-map');
 if(map)renderOrbitalMap(map,{...s,target:rock});
 renderFlightInstruments(root.querySelector('[data-instruments]'),s);
 set('throttle-command',num((ship.throttle||0)*100)+'%');
 set('actual-throttle',num((ship.appliedThrottle||0)*100)+'%');
 set('attitude-rate',((ship.angularVelocity||0)*180/Math.PI).toFixed(1)+' °/s');
 set('guidance',s.flight.returning?'返航辅助':held.brake?'逆推辅助':'手动');
 root.querySelectorAll('[data-throttle]').forEach(input=>{if(document.activeElement!==input)input.value=Math.round((ship.throttle||0)*100)});
 root.querySelectorAll('[data-action=sas]').forEach(button=>{button.textContent='SAS '+(ship.sas?'开':'关');button.setAttribute('aria-pressed',String(!!ship.sas))});
}
function renderModal(){
 const s=game.state, stats=game.getStats();
 let title='', body='', foot='';
 if(modal==='hangar'){
  const overlay=document.createElement('div');overlay.className='overlay';
  const host=document.createElement('section');host.className='hangar-modal';
  host.setAttribute('role','dialog');host.setAttribute('aria-modal','true');host.setAttribute('aria-label','航天器组装机库');
  overlay.append(host);root.append(overlay);
  hangarMount=mountHangar(host,{game,uiState:hangarUIState,
   onEquip:(slot,id)=>act(()=>game.equip(slot,id)),
   onLaunch:()=>{warp=1;modal=null;act(()=>game.launch())},
   onResearch:()=>{modal='research';render()},onClose:()=>{modal=null;render()}});
  return;
 } else if(modal==='missions'){

  title='任务合约';body=`<p>完成目标后领取合约奖励。每一份样本都让公司离更远的星空更近一步。</p><div class="cards">${MISSIONS.map(m=>{let value=s.stats[m.metric]||0,claimed=s.claimedMissions.includes(m.id),ready=value>=m.target;return `<div class="itemcard"><div class="sectionlabel">CONTRACT / ${esc(m.id)}</div><h3 style="margin-top:12px">${esc(m.name)}</h3><p>${esc(m.description)}<br>进度 ${num(Math.min(value,m.target))} / ${num(m.target)}</p><div class="itembottom"><span>◈ ${m.credits} CR &nbsp; ◇ ${m.science} SP</span><button class="btn small" data-claim="${m.id}" ${!ready||claimed?'disabled':''}>${claimed?'已领取':ready?'领取奖励':'进行中'}</button></div></div>`}).join('')}</div>`;
 } else if(modal==='research'){
  title='科技研发中心';body=`<p>用回收样本和完成合约获得的科研点解锁新能力。当前科研点：<b>${num(s.science)} SP</b></p><div class="cards">${RESEARCH.map(r=>{let done=s.research.includes(r.id);return `<div class="itemcard ${done?'selected':''}"><div class="sectionlabel">RESEARCH / ${esc(r.id)}</div><h3 style="margin-top:12px">${esc(r.name)}</h3><p>${esc(r.description)}</p><div class="itembottom"><span>◇ ${r.cost} SP</span><button class="btn small" data-research="${r.id}" ${done||s.science<r.cost?'disabled':''}>${done?'已解锁':'研发'}</button></div></div>`}).join('')}</div><p style="margin-top:20px">级间分离在本演示中会冻结分离级的位置并提高主船推力；暂不支持切换控制或单独回收分离级。</p>`;
 } else if(modal==='help'){
  title='飞行指南';body=`<p>欢迎加入远航工业。先从近地矿石开始，熟悉飞行与回收的完整循环。</p><div class="info-list"><div class="info-line"><b>01 / 组装与发射</b><span>机库中选择模块，点击「发射航天器」。</span></div><div class="info-line"><b>02 / 接近目标</b><span>按住 <span class="kbd">W</span> 或 <span class="kbd">↑</span> 临时满推力；持续油门通过滑杆或 Z / X 设定；<span class="kbd">A</span> / <span class="kbd">D</span> 施加转向力矩（松开后仍可能旋转），<span class="kbd">T</span> 切换 SAS 角速度阻尼，<span class="kbd">空格</span> 逆推并切断持续油门。最近的矿石就在正前方。</span></div><div class="info-line"><b>03 / 采集样本</b><span>接近矿石至采集范围后按 <span class="kbd">E</span> 或点击「采集样本」，可重复采集直至货舱装满。</span></div><div class="info-line"><b>04 / 回收与盈利</b><span>点击「自动返航」启用消耗燃料的辅助导航；也可以手动驶入母星 270 米范围并将速度降至 12 m/s 以下回收。别忘了领取合约奖励。</span></div><div class="info-line"><b>05 / 持续探索</b><span>使用科研点研发模块，前往机库更换装备。</span></div></div><p style="margin-top:20px">飞船受母星和卫星引力作用，航图珊瑚色虚线为无推力预测轨迹。保持切向速度可进入轨道；降落时需将相对天体的总速度降至 12 m/s 以下。着陆后按 E 可采集地表样本，向外推力可再次起飞。制动也消耗燃料。菜单打开期间飞行暂停。紧急救援将放弃货物。</p>`;
 } else if(modal==='settings'){
  title='设置与存档';body=`<p>进度会自动保存在当前浏览器中。清除存档将重置资金、科技、任务和航行记录。</p><div class="info-line"><b>当前存档</b><span>发射 ${s.stats.launches} 次 / 回收 ${s.stats.recovered} 单位矿物</span></div>`;foot='<span>此操作不可撤销</span><button class="btn" data-action="reset">重新开始</button>';
 }
 const overlay=document.createElement('div');overlay.className='overlay';overlay.innerHTML=`<section class="modal" role="dialog" aria-modal="true" aria-label="${title}"><header class="modalhead"><div><div class="eyebrow" style="margin-bottom:6px">ORBITAL SCAVENGER</div><h2>${title}</h2></div><button class="close" data-close aria-label="关闭">×</button></header><div class="modalbody">${body}</div>${foot?`<footer class="modalfoot">${foot}</footer>`:''}</section>`;root.append(overlay);
}
root.addEventListener('click',e=>{
 const target=e.target.closest('button');
 if(!target){if(e.target.classList.contains('overlay')){modal=null;render()}return;}
 if(target.dataset.close!==undefined){modal=null;render();return;}
 if(target.dataset.modal){held.thrust=false;held.brake=false;held.turn=0;modal=target.dataset.modal==='dashboard'?null:target.dataset.modal;render();return;}
 if(target.dataset.equip){const [slot,id]=target.dataset.equip.split(':');act(()=>game.equip(slot,id));return;}
 if(target.dataset.claim){act(()=>game.claimMission(target.dataset.claim));return;}
 if(target.dataset.research){act(()=>game.research(target.dataset.research));return;}
 switch(target.dataset.action){
  case 'launch': warp=1;modal=null;act(()=>game.launch());break;
  case 'collect':act(()=>game.collect());break;
  case 'return':act(()=>game.state.flight.returning?game.cancelReturn():game.returnHome());break;
  case 'recover':act(()=>game.recover());break;
  case 'rescue':if(confirm('紧急救援会放弃本次全部货物，确定继续吗？'))act(()=>game.rescue());break;
  case 'separate':act(()=>game.separate());break;
  case 'reset':if(confirm('确定清除当前进度并重新开始吗？')){modal=null;act(()=>game.reset())}break;
  case 'warp':warp=warp===1?2:warp===2?5:1;target.textContent='时间 ×'+warp;break;
  case 'cut-throttle':act(()=>game.setThrottle(0));break;
  case 'sas':act(()=>game.setSAS(!game.state.ship.sas));break;
  case 'refresh':render();break;
 }
});
root.addEventListener('input',e=>{if(e.target.matches('[data-throttle]')){game.setThrottle(Number(e.target.value)/100);updateFlight()}});
function setHold(name,on){if(name==='thrust')held.thrust=on;if(name==='brake')held.brake=on;if(name==='left')held.turn=on?-1:0;if(name==='right')held.turn=on?1:0;}
root.addEventListener('pointerdown',e=>{let b=e.target.closest('[data-hold]');if(b){e.preventDefault();setHold(b.dataset.hold,true)}});
window.addEventListener('pointerup',()=>{held.thrust=false;held.brake=false;held.turn=0});
window.addEventListener('blur',()=>{held.thrust=false;held.brake=false;held.turn=0});
window.addEventListener('keydown',e=>{if(e.repeat)return; if(e.key==='Escape'&&modal){modal=null;render();return}if(modal||game.state.phase!=='flight'||e.target.matches('input,textarea,select'))return;let key=e.key.toLowerCase();if(['w','arrowup','a','arrowleft','d','arrowright','s','arrowdown',' ','e','shift','control','z','x','t'].includes(key))e.preventDefault();if(key==='w'||key==='arrowup')held.thrust=true;if(key==='a'||key==='arrowleft')held.turn=-1;if(key==='d'||key==='arrowright')held.turn=1;if(key==='s'||key==='arrowdown'||key===' ')held.brake=true;if(key==='e')act(()=>game.collect());if(key==='z')act(()=>game.setThrottle(1));if(key==='x')act(()=>game.setThrottle(0));if(key==='t')act(()=>game.setSAS(!game.state.ship.sas));if(key==='shift')act(()=>game.setThrottle(Math.min(1,(game.state.ship.throttle||0)+.1)));if(key==='control')act(()=>game.setThrottle(Math.max(0,(game.state.ship.throttle||0)-.1)));});
window.addEventListener('keyup',e=>{let key=e.key.toLowerCase();if(key==='w'||key==='arrowup')held.thrust=false;if(key==='a'||key==='arrowleft'||key==='d'||key==='arrowright')held.turn=0;if(key==='s'||key==='arrowdown'||key===' ')held.brake=false;});
let previous=performance.now(), wasFlight=game.state.phase==='flight', previousStatus=game.state.ship.status, lastSave=previous;
function frame(now){let dt=Math.min((now-previous)/1000,.1);previous=now;if(!modal)game.tick(dt*warp,{turn:held.turn,brake:held.brake,mine:held.mine,...(held.thrust?{thrust:1}:{})});let flying=game.state.phase==='flight';if(wasFlight&&!flying){notify(game.state.lastMessage);warp=1;render()}else if(flying&&game.state.ship.status!==previousStatus&&['landed','crashed'].includes(game.state.ship.status)){notify(game.state.lastMessage);render()}else if(flying&&!modal&&now-lastRender>250){updateFlight();lastRender=now}previousStatus=game.state.ship.status;wasFlight=flying;if(flying&&now-lastSave>5000){game.save();lastSave=now}requestAnimationFrame(frame)}
render();requestAnimationFrame(frame);
