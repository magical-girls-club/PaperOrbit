/**
 * Dependency-free, true-position orbital chart.
 *
 * renderOrbitalMap(container, { ...game.state, target?, showLabels?, scanning?,
 *   mining?, reducedMotion? }, document?) -> SVGSVGElement
 *
 * World coordinates are metres, +y down; ship.angle is radians, zero right.
 * world.bodies and asteroids supply x/y/radius; flight.trajectory supplies
 * coast-only {x,y,time} samples. One uniform projection is used for every body,
 * resource site and trajectory point. Only ship/selection glyphs are screen-size
 * symbols (explicitly not to scale). No invented transfer paths or ship motion.
 * The camera fits home, moon, ship and selected resource site; long escape
 * predictions are clipped rather than shrinking those objects to invisibility.
 * Targets retain data-target="planet|moon|belt" for delegated handlers.
 */
const C = { cream: '#242629', coral: '#cf4a3a', muted: '#7a7e85', navy: '#f8f6ef' };
const finite = Number.isFinite;
const point = p => p && finite(p.x) && finite(p.y);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = n => Number(n.toFixed(3));
let chartId = 0;

function projection(bodies, ship, target) {
  const objects = [...bodies, ship, target].filter(point);
  if (!objects.length) objects.push({ x: 0, y: 0, radius: 160 });
  const radius = p => Math.max(0, finite(p.radius) ? p.radius : 0);
  let left = Math.min(...objects.map(p => p.x - radius(p)));
  let right = Math.max(...objects.map(p => p.x + radius(p)));
  let top = Math.min(...objects.map(p => p.y - radius(p)));
  let bottom = Math.max(...objects.map(p => p.y + radius(p)));
  const width = Math.max(500, right - left), height = Math.max(500, bottom - top);
  const scale = Math.min(720 / width, 500 / height);
  const cx = (left + right) / 2, cy = (top + bottom) / 2;
  return { scale, x: x => f(485 + (x - cx) * scale), y: y => f(365 + (y - cy) * scale) };
}

function rockMarkup(rock, camera, selected) {
  const x = camera.x(rock.x), y = camera.y(rock.y);
  const radius = Math.max(0, rock.radius || 0) * camera.scale;
  if (x + radius < 0 || x - radius > 1000 || y + radius < 0 || y - radius > 760) return '';
  const color = selected ? C.coral : rock.resource === 'ice' ? '#a9c9cc' : rock.resource === 'crystal' ? '#c4b6d4' : '#89938f';
  const points = Array.from({ length: 7 }, (_, i) => {
    const a = i * Math.PI * 2 / 7 + (rock.rotation || 0);
    const r = radius * [.88, 1, .79, .97, .86, 1, .8][i];
    return `${f(Math.cos(a) * r)},${f(Math.sin(a) * r)}`;
  }).join(' ');
  return `<g data-target="belt" data-object="${esc(rock.id)}" transform="translate(${x} ${y})" opacity="${rock.remaining === 0 ? '.22' : selected ? '1' : '.65'}">
    <title>${esc(rock.resource || 'Resource site')} · ${esc(rock.remaining ?? '—')} remaining</title>
    <circle r="${Math.max(radius + 8, 14)}" fill="transparent"/>
    <polygon points="${points}" fill="${C.navy}" stroke="${color}" stroke-width="${selected ? 1.4 : .8}"/>
    <path d="M${f(-radius * .6)} ${f(-radius * .5)}L0 0L${f(radius * .7)} ${f(radius * .45)}M0 0L${f(radius * .6)} ${f(-radius * .6)}" fill="none" stroke="${color}" stroke-width=".6"/>
    ${selected ? `<circle class="target-ring" r="${f(radius + 9)}" fill="none" stroke="${C.coral}" stroke-width=".8" stroke-dasharray="3 5"/>` : ''}
  </g>`;
}

export function renderOrbitalMap(container, state = {}, doc = container?.ownerDocument ?? globalThis.document) {
  if (!container || !doc) throw new TypeError('renderOrbitalMap requires a container and document');
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1000 760');
  svg.setAttribute('class', 'orbital-map');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '实时轨道航图：母星、月球、飞船与资源目标按实际位置及天体半径绘制；虚线为无推力预测轨迹，飞船符号不按比例。');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.style.cssText = 'display:block;width:100%;height:100%;overflow:hidden';
  const id = `orbital-${++chartId}`;
  const bodies = (state.world?.bodies || []).filter(point);
  // A missing snapshot is an empty chart, never a fictitious moving spacecraft.
  const ship = point(state.ship) ? state.ship : null;
  const target = point(state.target) ? state.target : null;
  const camera = projection(bodies, ship, target);
  svg.setAttribute('data-metres-per-unit', String(1 / camera.scale));
  const { x, y, scale } = camera;
  const labels = state.showLabels !== false;
  const home = bodies.find(body => body.id === 'home');
  const moon = bodies.find(body => body.id === 'moon');
  const trajectory = (state.flight?.trajectory || []).filter(point);
  const path = trajectory.map((p, i) => `${i ? 'L' : 'M'}${x(p.x)} ${y(p.y)}`).join(' ');
  const stars = Array.from({ length: 115 }, (_, i) => `<circle cx="${20 + ((i * 173 + i * i * 7) % 960)}" cy="${22 + ((i * 107 + i * i * 3) % 714)}" r="${i % 11 === 0 ? 1.45 : .72}" opacity="${.17 + (i % 4) * .08}"/>`).join('');
  const bodyMarkup = bodies.map(body => {
    const bx = x(body.x), by = y(body.y), r = Math.max(0, body.radius || 0) * scale;
    const isHome = body.id === 'home';
    const labelX = Math.max(32, Math.min(795, bx + r + 24));
    const labelY = Math.max(82, Math.min(615, by + (isHome ? r * .75 : -r * .75)));
    return `<g data-target="${isHome ? 'planet' : 'moon'}" data-body="${esc(body.id)}">
      <title>${esc(body.name || body.id)} · R ${esc(body.radius)} m</title>
      <circle class="target-ring" cx="${bx}" cy="${by}" r="${f(r + 11)}" fill="none" stroke="${C.muted}" stroke-width=".65" stroke-dasharray="${isHome ? '1 0' : '3 5'}" opacity=".5"/>
      <circle cx="${bx}" cy="${by}" r="${f(r)}" fill="${C.navy}" stroke="${C.cream}" stroke-width="1.4"/>
      <svg x="${f(bx - r)}" y="${f(by - r)}" width="${f(r * 2)}" height="${f(r * 2)}" viewBox="-100 -100 200 200" overflow="hidden" aria-hidden="true">
        <g clip-path="url(#${id}-disc)">
          <path d="M0-100C-65-85-66-39-44-7S-10 65-37 103H-105V-105Z" fill="url(#${id}-hatch)"/>
          ${isHome ? `<g fill="none" stroke="${C.cream}" stroke-width=".85" opacity=".8">
            <path d="M-24-98l-13 23 10 18-12 12-20-3-12 17 13 21 23 5 6 19 26 11 3 27 18 7 9 33 22 4 14-19-8-20 18-18-7-20 15-9-5-24-23-9-9-25-23-6-4-22-23-8z"/>
            <path d="M-91 23l24-8 13 14-8 18 10 17-8 21M35-98l-7 18 17 12 16-4 7 17 24 3M66 70l-12 14 4 18M9-30l13 5 4 18-14 13-20-9-9-15 8-12z"/>
            <ellipse rx="54" ry="100" opacity=".18"/><path d="M-100 0H100" opacity=".18"/>
          </g>` : `<g fill="none" stroke="${C.cream}" stroke-width="1.3" opacity=".6"><circle cx="25" cy="-32" r="24"/><circle cx="-28" cy="26" r="14"/><circle cx="42" cy="50" r="8"/><path d="M10 65l-25 7-25-8M-8-77l-14 21"/></g>`}
        </g>
      </svg>
      <path d="M${f(bx - r - 17)} ${by}h8M${f(bx + r + 9)} ${by}h8M${bx} ${f(by - r - 17)}v8M${bx} ${f(by + r + 9)}v8" stroke="${C.cream}" stroke-width=".75" opacity=".65"/>
      ${labels ? `<path d="M${f(bx + r * .7)} ${f(by + (isHome ? r : -r) * .7)}L${labelX - 9} ${labelY + 4}H${labelX + 120}" fill="none" stroke="${C.muted}" stroke-width=".7"/><text x="${labelX}" y="${labelY - 5}" class="chart-label">${esc(body.name || (isHome ? 'ASTERION' : 'SELENE'))}</text><text x="${labelX}" y="${labelY + 19}" class="chart-note">${isHome ? 'HOME / 母星' : 'MOON / 月球'} · R ${Math.round(body.radius)} m</text>` : ''}
    </g>`;
  }).join('');
  const rocks = (state.asteroids || []).filter(point);
  const targetInRocks = target && rocks.some(rock => rock.id === target.id);
  const resources = rocks.map(rock => rockMarkup(rock, camera, !!target && rock.id === target.id)).join('') + (target && !targetInRocks ? rockMarkup(target, camera, true) : '');
  const sx = ship ? x(ship.x) : 0, sy = ship ? y(ship.y) : 0;
  const shipAngle = finite(ship?.angle) ? ship.angle * 180 / Math.PI + 90 : 0;
  const shipLabelLeft = sx > 730;
  const shipLabelX = shipLabelLeft ? sx - 184 : sx + 43;
  const shipLabelY = Math.max(76, Math.min(622, sy - 38));
  const shipMarkup = ship ? `<g data-object="ship" data-world-x="${ship.x}" data-world-y="${ship.y}">
    <title>拾荒者 01 · ${esc(ship.status || state.phase || '')} · (${Math.round(ship.x)}, ${Math.round(ship.y)}) m</title>
    ${state.scanning ? `<circle cx="${sx}" cy="${sy}" r="72" fill="none" stroke="${C.coral}" stroke-width=".7" stroke-dasharray="2 5" opacity=".4"/>` : ''}
    <g transform="translate(${sx} ${sy})">
      <circle r="25" fill="none" stroke="${C.coral}" stroke-width=".65" opacity=".35"/>
      <path d="M-31-10V-18H-23M23-18H31V-10M31 10V18H23M-23 18H-31V10" fill="none" stroke="${C.coral}" stroke-width=".8"/>
      <g transform="rotate(${f(shipAngle)})">
        ${ship.thrusting ? `<path d="M-3 11L0 23L3 11" fill="none" stroke="${C.coral}" stroke-width="1.4"/>` : ''}
        <path d="M0-16L5-3L12 8L4 6L4 11H-4V6L-12 8L-5-3Z" fill="${C.navy}" stroke="${ship.status === 'crashed' ? C.coral : C.cream}" stroke-width="1.25" stroke-linejoin="round"/>
        <path d="M0-9V6M-4 5H4" stroke="${C.cream}" stroke-width=".65"/><path d="M-2-5L0-10L2-5Z" fill="${C.coral}"/>
      </g>
    </g>
    ${labels ? `<path d="M${sx + (shipLabelLeft ? -25 : 25)} ${sy - 13}L${shipLabelX + (shipLabelLeft ? 143 : -8)} ${shipLabelY + 6}H${shipLabelX + (shipLabelLeft ? 0 : 135)}" fill="none" stroke="${C.coral}" stroke-width=".7"/><text x="${shipLabelX}" y="${shipLabelY}" class="chart-label" fill="${C.coral}" style="fill:${C.coral}">SCAVENGER 01</text><text x="${shipLabelX}" y="${shipLabelY + 22}" class="chart-note">${esc(({ docked: 'DOCKED / 已停靠', landed: 'LANDED / 已着陆', crashed: 'CRASHED / 已坠毁', flying: 'IN FLIGHT / 航行中' })[ship.status] || 'YOUR VESSEL / 飞船')}</text>` : ''}
  </g>` : '';
  const distance = 140 / scale;
  const power = 10 ** Math.floor(Math.log10(distance));
  const scaleMetres = [5, 2, 1].find(n => n * power <= distance) * power;
  const barWidth = f(scaleMetres * scale);
  const last = trajectory.at(-1);
  const endpoint = last && x(last.x) > 25 && x(last.x) < 975 && y(last.y) > 70 && y(last.y) < 650;
  svg.innerHTML = `
    <defs>
      <pattern id="${id}-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)"><path d="M0 0V7" stroke="${C.cream}" stroke-opacity=".35" stroke-width="1"/></pattern>
      <clipPath id="${id}-disc"><circle r="100"/></clipPath>
      <clipPath id="${id}-view"><rect x="20" y="64" width="960" height="586"/></clipPath>
    </defs>
    <style>
      .orbital-map text{font-family:'IBM Plex Mono','SFMono-Regular',Consolas,monospace}
      .orbital-map .chart-label{font-size:11px;letter-spacing:1.7px;fill:${C.cream}}
      .orbital-map .chart-note{font-size:9px;letter-spacing:1px;fill:${C.muted}}
      .orbital-map [data-target]{cursor:pointer}
      .orbital-map [data-target]:hover .target-ring{stroke:${C.coral};opacity:1}
    </style>
    <g fill="${C.cream}" aria-hidden="true">${stars}</g>
    <g class="chart-note"><text x="36" y="39">LOCAL SYSTEM / 实时位置</text><text x="710" y="39">${state.flight?.telemetry ? esc(String(state.flight.telemetry.orbitType).toUpperCase()) : 'AWAITING TELEMETRY'}</text></g>
    <g clip-path="url(#${id}-view)">
      ${home && moon ? `<circle data-orbit="moon" cx="${x(home.x)}" cy="${y(home.y)}" r="${f(Math.hypot(moon.x - home.x, moon.y - home.y) * scale)}" fill="none" stroke="${C.muted}" stroke-width=".7" stroke-dasharray="2 7" opacity=".35"/>` : ''}
      ${path ? `<path data-trajectory="coast" d="${path}" fill="none" stroke="${C.coral}" stroke-width="1.25" stroke-dasharray="5 5" opacity=".8"/>` : ''}
      ${endpoint ? `<circle cx="${x(last.x)}" cy="${y(last.y)}" r="3" fill="${C.navy}" stroke="${C.coral}" stroke-width="1"/>` : ''}
      ${resources}${bodyMarkup}
      ${(state.debris || []).filter(point).map(piece => `<g transform="translate(${x(piece.x)} ${y(piece.y)}) rotate(${f((piece.angle || 0) * 180 / Math.PI)})" stroke="${C.muted}" fill="${C.navy}"><rect x="-5" y="-3" width="10" height="6"/><path d="M-8-5L8 5"/></g>`).join('')}
      ${state.mining && ship && target ? `<path d="M${sx} ${sy}L${x(target.x)} ${y(target.y)}" stroke="${C.coral}" stroke-width="1.2" stroke-dasharray="3 3"/>` : ''}
      ${shipMarkup}
    </g>
    ${target && labels ? `<g class="chart-note"><text x="36" y="651" style="fill:${C.coral}">TARGET / ${esc(target.resource || target.id || 'RESOURCE').toUpperCase()} · ${ship ? Math.round(Math.hypot(target.x - ship.x, target.y - ship.y)) : '—'} m</text></g>` : ''}
    <g stroke="${C.muted}" stroke-width=".8" fill="none"><path d="M58 692v7h${barWidth}v-7M58 696h${barWidth}"/><path d="M911 678v28h28M911 678l-3 6m3-6l3 6M939 706l-6-3m6 3l-6 3"/></g>
    <g class="chart-note"><text x="58" y="719">${scaleMetres >= 1000 ? `${f(scaleMetres / 1000)} km` : `${f(scaleMetres)} m`} / 实际比例</text><text x="895" y="732">X → / Y ↓</text></g>
    <g stroke="${C.coral}" stroke-width="1" stroke-dasharray="5 5"><path d="M352 690h36"/></g>
    <g class="chart-note"><text x="400" y="694">COAST PREDICTION / 无推力预测</text><text x="352" y="716">BODY RADII TO SCALE · VESSEL SYMBOL ENLARGED</text></g>
    ${!bodies.length && !ship ? `<text x="360" y="365" class="chart-label">WAITING FOR FLIGHT DATA</text>` : ''}
  `;
  container.replaceChildren(svg);
  return svg;
}

export const renderScene = renderOrbitalMap;
export default renderOrbitalMap;
