// Routes map on the Roster page: the month's (or year's) sectors drawn as curved flight paths between airports,
// thicker where flown more often, with the base and night stops marked. Tap a route or an airport for its numbers.
// Drawn on the phone from the roster saved here, with built-in map data (routes-data.js): no map service, nothing sent.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const HIST_KEY = "srcdr-hist";
const M = window.__cvMap; if (!M) return;
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const hm = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- built-in map data ----------
const AP = {}; for (const a of M.airports.split(";")){ const m = a.match(/^([A-Z0-9]{3})(-?[\d.]+),(-?[\d.]+)$/); if (m) AP[m[1]] = [+m[3], +m[2]]; } // code → [lon, lat]
let LAND = null;
const land = () => LAND || (LAND = M.land.split("|").map(p => { let x = 0, y = 0; return p.split(" ").map(t => { const [a, b] = t.split(",").map(v => parseInt(v.replace("m", "-"), 16)); x += a; y += b; return [x / 10, y / 10]; }); }));

// ---------- the roster's flights ----------
function items(){ let a = []; try { a = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){} return a; }
const when = e => new Date(e.start || e.date);
function periodOf(mon, year){
  const [Y, Mo] = mon; return items().filter(e => { const d = when(e); return d.getFullYear() === Y && (year || d.getMonth() === Mo); });
}
function stats(list){
  const fl = list.filter(e => e.kind === "flight" && /^[A-Z0-9]{3}[–-][A-Z0-9]{3}$/.test(e.route || "")).sort((a, b) => when(a) - when(b));
  const routes = new Map(), ports = new Map(), nights = new Map();
  const port = c => ports.get(c) || (ports.set(c, {c, n: 0, dep: 0}), ports.get(c));
  fl.forEach((e, i) => {
    const [a, b] = e.route.split(/[–-]/), k = [a, b].sort().join("–"), dh = /^DH/.test(e.role || "");
    const r = routes.get(k) || (routes.set(k, {k, a: [a, b].sort()[0], b: [a, b].sort()[1], n: 0, mins: 0, dh: 0}), routes.get(k));
    r.n++; r.mins += e.mins || 0; if (dh) r.dh++;
    port(a).n++; port(a).dep++; port(b).n++;
    const nx = fl[i + 1]; // a night stop: the next sector leaves from here more than 8 hours later
    if (nx && nx.route.split(/[–-]/)[0] === b){ const gap = when(nx) - new Date(e.arr || (+when(e) + (e.mins || 0) * 60000)); if (gap > 8 * 3600e3) nights.set(b, (nights.get(b) || 0) + 1); }
  });
  const base = [...ports.values()].sort((x, y) => y.dep - x.dep)[0];
  if (base) nights.delete(base.c);
  return {fl, routes: [...routes.values()].sort((x, y) => y.n - x.n), ports: [...ports.values()], nights, base: base && base.c};
}

// ---------- drawing ----------
function svgFor(s){
  const used = s.ports.map(p => p.c).filter(c => AP[c]); if (!used.length) return null;
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90; for (const c of used){ const [lo, la] = AP[c]; x0 = Math.min(x0, lo); x1 = Math.max(x1, lo); y0 = Math.min(y0, la); y1 = Math.max(y1, la); }
  const latC = (y0 + y1) / 2, k = Math.cos(latC * Math.PI / 180);
  // fit the routes with a margin, at least about 10 degrees across, in a 4:3 frame
  let w = Math.max(10, (x1 - x0) * k * 1.3 + 3), h = Math.max(7, (y1 - y0) * 1.3 + 3);
  if (w / h > 4 / 3) h = w * 3 / 4; else w = h * 4 / 3;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const P = (lo, la) => [((lo - cx) * k + w / 2) * 10, (h / 2 - (la - cy)) * 10];
  const W = w * 10, H = h * 10;
  const pad = 4, lx0 = cx - w / 2 / k - pad, lx1 = cx + w / 2 / k + pad, ly0 = cy - h / 2 - pad, ly1 = cy + h / 2 + pad;
  let landD = "";
  for (const poly of land()){
    let inside = false; for (const [lo, la] of poly) if (lo > lx0 && lo < lx1 && la > ly0 && la < ly1){ inside = true; break; }
    if (!inside) continue;
    landD += "M" + poly.map(([lo, la]) => P(lo, la).map(v => v.toFixed(1)).join(" ")).join("L") + "Z";
  }
  const maxN = s.routes.length ? s.routes[0].n : 1;
  const arcs = s.routes.filter(r => AP[r.a] && AP[r.b]).map((r, i) => {
    const [ax, ay] = P(...AP[r.a]), [bx, by] = P(...AP[r.b]), dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let nx = -dy, ny = dx; if (ny > 0){ nx = -nx; ny = -ny; }   // bend every route upwards, like a flight path
    const mx = (ax + bx) / 2 + nx * 0.18, my = (ay + by) / 2 + ny * 0.18;
    const d = `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
    const sw = (1.6 + 3.2 * Math.sqrt(r.n / maxN)) * W / 360;
    return `<g class="rt-route" data-r="${esc(r.k)}"><path class="rt-hit" d="${d}" stroke-width="${(sw * 5).toFixed(1)}"/>` +
      `<path class="rt-arc${r.dh === r.n ? " dh" : ""}" d="${d}" stroke-width="${sw.toFixed(1)}" style="--len:${Math.ceil(len * 1.2)};animation-delay:${Math.min(i, 12) * 70}ms"/></g>`;
  }).join("");
  const r0 = W / 90, fs = W / 26, placed = [];
  // labels: try right-up, right-down, left-up, left-down, and keep the first spot that doesn't overlap another label
  const spot = (x, y, c) => { const tw = fs * 0.62 * c.length, th = fs * 0.9;
    const opts = [[r0 * 1.8, -r0 * 1.2, "start"], [r0 * 1.8, r0 * 1.2 + th, "start"], [-r0 * 1.8, -r0 * 1.2, "end"], [-r0 * 1.8, r0 * 1.2 + th, "end"], [r0 * 1.8, -r0 * 1.2 - th, "start"]];
    for (const [dx, dy, an] of opts){ const bx = an === "start" ? x + dx : x + dx - tw, by = y + dy - th;
      if (!placed.some(b => bx < b[0] + b[2] && bx + tw > b[0] && by < b[1] + b[3] && by + th > b[1])){ placed.push([bx, by, tw, th]); return [x + dx, y + dy, an]; } }
    return [x + opts[0][0], y + opts[0][1], "start"]; };
  const order = used.slice().sort((a, b) => (b === s.base) - (a === s.base) || (s.ports.find(p => p.c === b).n - s.ports.find(p => p.c === a).n));
  const dots = order.map(c => {
    const [x, y] = P(...AP[c]), base = c === s.base, night = s.nights.has(c), [tx, ty, an] = spot(x, y, c);
    const mark = base ? `<circle class="rt-pulse" cx="${x}" cy="${y}" r="${r0 * 1.6}"/><circle class="rt-base" cx="${x}" cy="${y}" r="${r0 * 1.25}"/>`
      : night ? `<rect class="rt-night" x="${x - r0}" y="${y - r0}" width="${r0 * 2}" height="${r0 * 2}" transform="rotate(45 ${x} ${y})"/>`
      : `<circle class="rt-port" cx="${x}" cy="${y}" r="${r0}"/>`;
    return `<g class="rt-ap" data-a="${c}">${mark}<circle class="rt-hit2" cx="${x}" cy="${y}" r="${r0 * 4}"/><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${an}" font-size="${fs.toFixed(1)}"${base ? ' class="b"' : ""}>${c}</text></g>`;
  }).join("");
  return `<svg class="rt-map${reduced() ? "" : " anim"}" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" role="img" aria-label="Map of ${s.routes.length} routes"><rect class="rt-sea" width="100%" height="100%"/><path class="rt-land" d="${landD}"/>${arcs}${dots}</svg>`;
}

// ---------- the card ----------
let mode = "month", lastKey = "";
function monthShown(){
  const t = ($("rv-mon") && $("rv-mon").textContent) || ""; const d = new Date("1 " + t);
  return isNaN(d) ? null : [d.getFullYear(), d.getMonth()];
}
function info(s, html){ const el = $("rt-info"); if (el) el.innerHTML = html; }
function render(force){
  const sum = $("rv-sum"); if (!sum) return;
  let card = $("rt-card");
  const mon = monthShown(), key = JSON.stringify([mon, mode, (localStorage.getItem(HIST_KEY) || "").length]);
  if (!force && key === lastKey && card) return; lastKey = key;
  const s = mon ? stats(periodOf(mon, mode === "year")) : null;
  const show = s && s.routes.length && !$("rv-list").hidden;
  if (!show){ if (card) card.hidden = true; return; }
  if (!card){ card = document.createElement("div"); card.id = "rt-card"; card.className = "card rt-card"; sum.after(card); }
  card.hidden = false;
  const label = mode === "year" ? String(mon[0]) : $("rv-mon").textContent;
  const sectors = s.fl.length, mins = s.fl.reduce((t, e) => t + (e.mins || 0), 0);
  card.innerHTML = `<div class="rt-head"><b>Routes</b><div class="seg rt-seg" role="radiogroup" aria-label="Routes period">
      <button type="button" role="radio" data-m="month" aria-checked="${mode === "month"}">Month</button><button type="button" role="radio" data-m="year" aria-checked="${mode === "year"}">Year</button></div></div>
    ${svgFor(s) || '<p class="foot">These airports aren\'t on the map yet.</p>'}
    <p class="rt-info foot" id="rt-info" aria-live="polite"></p>
    <div class="rt-chips">${s.routes.slice(0, 6).map(r => `<button type="button" class="rt-chip" data-r="${esc(r.k)}">${esc(r.a)}–${esc(r.b)} <small>×${r.n}</small></button>`).join("")}</div>
    <p class="foot rt-legend"><span class="lg-b"></span>Base ${esc(s.base || "")} &nbsp; <span class="lg-n"></span>Night stop &nbsp; <span class="lg-p"></span>Airport</p>`;
  const tot = `${label}: ${s.ports.length} airports · ${s.routes.length} routes · ${sectors} sectors · ${hm(mins)} block` + (s.nights.size ? ` · ${[...s.nights.values()].reduce((a, b) => a + b, 0)} night stops` : "");
  info(s, esc(tot));
  const pick = k => { const r = s.routes.find(x => x.k === k); if (!r) return;
    card.querySelectorAll(".rt-route").forEach(g => g.classList.toggle("on", g.dataset.r === k)); card.classList.add("picking");
    info(s, `<b>${esc(r.a)} ⇄ ${esc(r.b)}</b> · ${r.n} ${r.n === 1 ? "sector" : "sectors"} · ${hm(r.mins)} block${r.dh ? ` · ${r.dh} deadhead` : ""}`); };
  card.onclick = e => {
    const seg = e.target.closest("[data-m]"); if (seg){ mode = seg.dataset.m; render(true); return; }
    const rt = e.target.closest("[data-r]"); if (rt){ pick(rt.dataset.r); return; }
    const ap = e.target.closest("[data-a]"); if (ap){ const c = ap.dataset.a, p = s.ports.find(x => x.c === c), n = s.nights.get(c) || 0;
      card.querySelectorAll(".rt-route").forEach(g => g.classList.toggle("on", g.dataset.r.split("–").includes(c))); card.classList.add("picking");
      info(s, `<b>${esc(c)}</b>${c === s.base ? " (base)" : ""} · ${p.n} ${p.n === 1 ? "sector" : "sectors"} in or out${n ? ` · ${n} night ${n === 1 ? "stop" : "stops"}` : ""}`); return; }
    card.classList.remove("picking"); card.querySelectorAll(".rt-route.on").forEach(g => g.classList.remove("on")); info(s, esc(tot));
  };
}
function start(){
  const list = $("rv-list"); if (!list) return;
  new MutationObserver(() => render(false)).observe(list, {childList: true});
  new MutationObserver(() => render(false)).observe($("rv-mon"), {childList: true, characterData: true, subtree: true});
  render(true);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__routes = {render, stats, periodOf};
})();
