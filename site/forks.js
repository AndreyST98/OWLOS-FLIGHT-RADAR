/* FORKS: the repository's forks on a scope of their own, from forks.json (.github/forks.mjs writes it when the site is
 * published, so a visitor's browser asks GitHub nothing). home in the middle is this repository; each fork a blip:
 *   its bearing  the day it was forked, clockwise from the top, the circle the time from the first fork to the list's day
 *   its range    how far behind us it is, in commits: up to date by the middle, far behind at the edge
 *   its blip     bright, with a trail of its own commits behind it, when it has work of its own; a dim point when not
 *   its ring     a pull request to us: green merged, amber open, grey closed
 * picked (the pointer, a finger or the list), the panel says who, when, how far, its own commits and its pull requests.
 * names only, never an address: forks.mjs keeps none */

const NS = 'http://www.w3.org/2000/svg';
const SIZE = 520;
const MID = SIZE / 2;
const INNER = 34;                                       // up to date
const OUTER = 210;
const SWEEP_S = 6;
const NEAR_PX = 14;
const COLOUR = { own: '#7dffa8', idle: '#4fc8ff', merged: '#7dffa8', open: '#ffb848', closed: '#8aa3bd' };
const DAY = 86400;

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const date = (s) => (s ? new Date(s * 1000).toISOString().slice(0, 10) : '');
const el = (name, attrs, parent) => {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) {
    e.setAttribute(k, attrs[k]);
  }
  parent.appendChild(e);
  return e;
};

export function startForks(box, panel, data) {
  const forks = (data && data.forks) || [];
  if (!forks.length) {
    return null;
  }
  const t0 = Math.min(...forks.map((f) => f.created));
  const t1 = Math.max(data.at || 0, ...forks.map((f) => f.created)) + DAY;
  const maxBehind = Math.max(10, ...forks.map((f) => f.behind));
  const range = (behind) => INNER + ((OUTER - INNER) * Math.log1p(behind)) / Math.log1p(maxBehind);
  const bearing = (t) => ((-90 + ((t - t0) / (t1 - t0)) * 330) * Math.PI) / 180;   // a gap at the top before the first
  const at = (r, a) => [MID + r * Math.cos(a), MID + r * Math.sin(a)];
  const own = (f) => f.ahead > 0;
  const prState = (f) => (f.prs.some((p) => p.state === 'merged') ? 'merged' : f.prs.some((p) => p.state === 'open') ? 'open' : f.prs.length ? 'closed' : '');

  const scope = document.createElement('div');
  scope.className = 'histscope forkscope';
  box.appendChild(scope);
  const svg = el('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-label': `${forks.length} forks of ${data.repo}` }, scope);
  const defs = el('defs', {}, svg);
  const glow = el('filter', { id: 'fglow', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: SIZE, height: SIZE }, defs);
  el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 3.2, result: 'wide' }, glow);
  const merge = el('feMerge', {}, glow);
  el('feMergeNode', { in: 'wide' }, merge);
  el('feMergeNode', { in: 'SourceGraphic' }, merge);
  const face = el('radialGradient', { id: 'fface' }, defs);
  el('stop', { offset: '0', 'stop-color': '#0f3561', 'stop-opacity': '.7' }, face);
  el('stop', { offset: '.65', 'stop-color': '#08203f', 'stop-opacity': '.45' }, face);
  el('stop', { offset: '1', 'stop-color': '#03081a', 'stop-opacity': '0' }, face);
  el('circle', { cx: MID, cy: MID, r: OUTER + 26, fill: 'url(#fface)' }, svg);
  for (let d = 0; d < 360; d += 5) {
    const a = (d * Math.PI) / 180;
    const [x1, y1] = at(OUTER + 30, a);
    const [x2, y2] = at(OUTER + (d % 30 ? 34 : 38), a);
    el('line', { x1, y1, x2, y2, class: d % 30 ? 'tick' : 'tick big' }, svg);
  }
  // the range rings: up to date, and the round numbers of commits behind between it and the furthest
  for (const behind of [0, 10, 50, 200, 1000, 5000].filter((b) => b === 0 || b <= maxBehind)) {
    const r = range(behind);
    el('circle', { cx: MID, cy: MID, r, class: behind ? 'ring' : 'ring home' }, svg);
    const t = el('text', { x: MID + 4, y: MID - r - 3, class: 'num' }, svg);
    t.textContent = behind ? `${behind} behind` : 'up to date';
  }
  // the months round the edge: where each one starts
  const month = new Date(t0 * 1000);
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  for (let m = new Date(month); m.getTime() / 1000 < t1; m.setUTCMonth(m.getUTCMonth() + 1)) {
    const s = m.getTime() / 1000;
    const a = bearing(Math.max(s, t0));
    const [lx, ly] = at(OUTER + 50, a);
    const t = el('text', { x: lx, y: ly, class: 'inch', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, svg);
    t.textContent = m.toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase();
    const [x1, y1] = at(OUTER + 24, a);
    const [x2, y2] = at(OUTER + 40, a);
    el('line', { x1, y1, x2, y2, class: 'tick big' }, svg);
  }
  // home: this repository
  el('circle', { cx: MID, cy: MID, r: 7, class: 'home' }, svg);
  const lit = el('g', { filter: 'url(#fglow)' }, svg);

  const blips = forks.map((f) => {
    const a = bearing(f.created);
    const r = range(f.behind);
    const [x, y] = at(r, a);
    const mine = own(f);
    const colour = mine ? COLOUR.own : COLOUR.idle;
    const g = el('g', { class: mine ? 'fork own' : 'fork' }, lit);
    // its own commits: a trail behind the blip, along its range ring, back towards the day it was forked
    if (mine) {
      const n = Math.min(f.commits.length || f.ahead, 24);
      for (let k = 1; k <= n; k++) {
        const [tx, ty] = at(r, a - (k * 2.6 * Math.PI) / 180);
        el('circle', { cx: tx, cy: ty, r: Math.max(0.8, 2.4 - k * 0.09), fill: colour, opacity: (0.75 - k * 0.025).toFixed(2), class: 'trail' }, g);
      }
    }
    const pr = prState(f);
    if (pr) {
      el('circle', { cx: x, cy: y, r: mine ? 10 : 7.5, fill: 'none', stroke: COLOUR[pr], 'stroke-width': 1.6, class: `pr ${pr}` }, g);
    }
    const dot = el('circle', { cx: x, cy: y, r: mine ? 5.2 : 2.8, fill: colour, class: 'blip' }, g);
    const deg = ((a * 180) / Math.PI + 90 + 360) % 360;
    dot.style.animationDelay = `${((deg / 360) * SWEEP_S).toFixed(3)}s`;
    let label = null;
    if (mine || pr) {
      label = el('text', { x: x + (Math.cos(a) >= 0 ? 12 : -12), y: y - 9, class: 'flabel', 'text-anchor': Math.cos(a) >= 0 ? 'start' : 'end' }, svg);
      label.textContent = mine ? `${f.owner} +${f.ahead}` : f.owner;
    }
    return { f, a, r, x, y, g, label };
  });
  const beam = document.createElement('div');
  beam.className = 'histbeam';
  const pad = OUTER + 6;
  Object.assign(beam.style, { left: `${((MID - pad) / SIZE) * 100}%`, top: `${((MID - pad) / SIZE) * 100}%`,
    width: `${((2 * pad) / SIZE) * 100}%`, height: `${((2 * pad) / SIZE) * 100}%` });
  scope.appendChild(beam);
  scope.style.setProperty('--sweep', `${SWEEP_S}s`);
  const tip = document.createElement('div');
  tip.className = 'growtip';
  tip.hidden = true;
  box.appendChild(tip);

  /* the panel: the forks in numbers and those with something to show, or one fork picked */
  let picked = null;
  const withWork = forks.filter(own);
  const prs = forks.flatMap((f) => f.prs);
  const lively = forks.filter((f) => own(f) || f.prs.length).sort((a, b) => b.pushed - a.pushed);
  function overview() {
    picked = null;
    for (const b of blips) {
      b.g.classList.remove('picked');
    }
    panel.innerHTML =
      `<div class="histver"><b>${forks.length}</b><span>forks</span></div>` +
      `<p class="histhead">Who took the radar to make it their own, and how far each one has come since.</p>` +
      `<div class="histnums"><span><b>${withWork.length}</b> with work of their own</span>` +
      `<span><b>${prs.length}</b> pull ${prs.length === 1 ? 'request' : 'requests'}</span>` +
      `<span><b>${prs.filter((p) => p.state === 'merged').length}</b> merged</span></div>` +
      `<ul class="forklist">${lively.map((f) => `<li><button data-fork="${forks.indexOf(f)}"><i class="${own(f) ? 'own' : ''}"></i>${esc(f.owner)}` +
        `<small>${own(f) ? `+${f.ahead} ` : ''}${f.behind} behind${f.prs.length ? `, PR ${f.prs.map((p) => `#${p.n} ${p.state}`).join(', ')}` : ''}</small></button></li>`).join('')}</ul>` +
      `<p class="histnote">The rest are as they were forked. A blip's bearing is the day it was forked, its distance how many ` +
      `commits it is behind us. The list as GitHub gave it on ${esc(date(data.at))}.</p>`;
  }
  function detail(i) {
    const f = forks[i];
    picked = i;
    for (const b of blips) {
      b.g.classList.toggle('picked', b.f === f);
    }
    const url = `https://github.com/${encodeURIComponent(f.owner)}/${encodeURIComponent(f.name)}`;
    panel.innerHTML =
      `<div class="histver"><b class="forkname">${esc(f.owner)}</b></div>` +
      `<p class="histhead"><a href="${url}" rel="noopener">${esc(f.owner)}/${esc(f.name)}</a></p>` +
      `<div class="histnums"><span><b>${own(f) ? '+' + f.ahead : '0'}</b> its own</span><span><b>${f.behind}</b> behind</span>` +
      `<span><b>${f.stars}</b> ${f.stars === 1 ? 'star' : 'stars'}</span></div>` +
      `<p class="histnote">Forked ${esc(date(f.created))}, last pushed to ${esc(date(Math.max(f.pushed, f.created)))}.${f.compared ? '' : ' GitHub could not compare it with us.'}</p>` +
      (f.prs.length ? `<ul class="forkprs">${f.prs.map((p) => `<li class="${p.state}"><a href="https://github.com/${esc(data.repo)}/pull/${p.n}" rel="noopener">#${p.n}</a> ` +
        `<em>${p.state}</em> ${esc(p.title)}</li>`).join('')}</ul>` : '') +
      (f.commits.length ? `<details open><summary>Its own commits: ${f.ahead}</summary><ul>${f.commits.slice().reverse()
        .map((c) => `<li><small>${esc(date(c.t))}</small> ${esc(c.s)}</li>`).join('')}</ul></details>` : '') +
      '<button class="histall" data-forks>ALL THE FORKS</button>';
  }
  panel.addEventListener('click', (ev) => {
    if (!active) {
      return;
    }
    const b = ev.target.closest('button[data-fork]');
    if (b) {
      detail(Number(b.dataset.fork));
    } else if (ev.target.closest('button[data-forks]')) {
      overview();
    }
  });

  function nearest(ev) {
    const p = svg.createSVGPoint();
    p.x = ev.clientX;
    p.y = ev.clientY;
    const q = p.matrixTransform(svg.getScreenCTM().inverse());
    let best = null;
    let bd = NEAR_PX;
    for (const b of blips) {
      const d = Math.hypot(q.x - b.x, q.y - b.y);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
  svg.addEventListener('pointermove', (ev) => {
    const b = nearest(ev);
    svg.style.cursor = b ? 'pointer' : 'crosshair';
    if (!b) {
      tip.hidden = true;
      return;
    }
    const f = b.f;
    tip.innerHTML = `<b>${esc(f.owner)}</b> forked ${esc(date(f.created))}, ${own(f) ? `+${f.ahead} of its own, ` : ''}${f.behind} behind`;
    const r = box.getBoundingClientRect();
    tip.style.left = `${Math.min(ev.clientX - r.left + 12, r.width - 240)}px`;
    tip.style.top = `${ev.clientY - r.top + 14}px`;
    tip.hidden = false;
  });
  svg.addEventListener('pointerleave', () => {
    tip.hidden = true;
  });
  svg.addEventListener('click', (ev) => {
    const b = nearest(ev);
    if (b) {
      detail(forks.indexOf(b.f));
    } else if (picked !== null) {
      overview();
    }
  });

  /* the panel is the forks' while their tab is up (open, close); the beam turns only while the scope is seen */
  let active = false;
  return {
    open() {
      active = true;
      if (picked === null) {
        overview();
      } else {
        detail(picked);
      }
    },
    close() {
      active = false;
      tip.hidden = true;
    },
    setSweep(on) {
      scope.classList.toggle('sweep', on && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    },
  };
}
