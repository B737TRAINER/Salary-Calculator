// CrewVault festive theme (Christmas and New Year): snowfall, a string of lights on the home card, a greeting,
// and an aircraft in a Santa hat that banks across the home card in 3D.
// On by itself from 1 December to 2 January, off the rest of the year: there is no setting for it.
// Purely decorative and drawn on the phone: it never changes figures. With Reduce Motion on it moves gently: slower snow and a level glide.
(() => {
"use strict";
const KEY = "aix-festive";
const H = document.documentElement;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
try { localStorage.removeItem(KEY); } catch(e){} // the old On / Off choice is gone: the theme follows the season
const inSeason = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 2);
const active = () => inSeason();
const dark = () => H.dataset.theme === "dark" || (H.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
const homeShown = () => { const v = document.getElementById("v-home"); return !!v && v.getClientRects().length > 0 && !document.hidden; };

// ---------- pictures (drawn for CrewVault) ----------
let planeN = 0;
const PLANE = () => { const u = "fx" + (++planeN); return `<svg viewBox="110 54 224 208" aria-hidden="true">
  <defs><linearGradient id="${u}g" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0b452"/><stop offset=".45" stop-color="#b98a4a"/><stop offset="1" stop-color="#1f2d4f"/></linearGradient>
  <linearGradient id="${u}t" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#e3a64a"/><stop offset="1" stop-color="#e3a64a" stop-opacity="0"/></linearGradient></defs>
  <path d="M118 160 C84 163 30 180 -60 214" fill="none" stroke="url(#${u}t)" stroke-width="5" stroke-linecap="round"/>
  <g transform="rotate(90 212 160)" fill="url(#${u}g)">
    <path d="M226 140 L306 198 L304 208 L226 180 Z"/><path d="M198 140 L110 196 L112 206 L198 180 Z"/>
    <path d="M220 222 L240 245 L238 250 L216 238 Z"/><path d="M204 222 L166 244 L168 249 L208 238 Z"/>
    <path d="M212 68 C222 72 226 95 226 120 L226 190 L218 250 L212 258 L206 250 L198 190 L198 120 C198 95 202 72 212 68 Z"/>
    <path d="M199 86 C200 68 206 54 214 46 C222 42 232 45 236 51 C228 51 223 57 225 86 Z" fill="#d32f2f"/>
    <ellipse cx="212" cy="87" rx="15.5" ry="5.5" fill="#ffffff" stroke="#c9ced6" stroke-width="1.5"/><circle cx="237.5" cy="51" r="5.5" fill="#ffffff" stroke="#c9ced6" stroke-width="1.5"/>
  </g>
</svg>`; };
const HOLLY = `<svg class="fx-holly fx-tree" viewBox="0 0 24 28" aria-hidden="true"><rect x="10.6" y="22" width="2.8" height="4.5" rx=".6" fill="#8d5a33"/>` +
  `<path d="M12 4 L17.5 11 H15 L19.5 16.5 H16.8 L21.5 22.5 H2.5 L7.2 16.5 H4.5 L9 11 H6.5 Z" fill="#2e7d32"/>` +
  `<path d="M12 4 L17.5 11 H15 L19.5 16.5 H16.8 L21.5 22.5 H12 Z" fill="#1b5e20" opacity=".35"/>` +
  `<path d="M7.6 14.6 Q12 16.4 16.3 13.6 M6 20.4 Q12 22.2 18.4 19.2" fill="none" stroke="#fbc02d" stroke-width=".8" stroke-linecap="round"/>` +
  `<g class="fx-orn"><circle cx="9.4" cy="12.6" r="1.1" fill="#e53935"/><circle cx="14.8" cy="15.8" r="1.1" fill="#1e88e5"/><circle cx="8.6" cy="18.6" r="1.1" fill="#fbc02d"/><circle cx="15.6" cy="20.8" r="1.1" fill="#e53935"/><circle cx="12.2" cy="17.4" r="1" fill="#ff7043"/></g>` +
  `<path class="fx-tstar" d="M12 .6 L13 3 L15.5 3.1 L13.5 4.6 L14.2 7 L12 5.6 L9.8 7 L10.5 4.6 L8.5 3.1 L11 3 Z" fill="#ffca28"/></svg>`;
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 6.2 6.7.5-5.1 4.4 1.6 6.6L12 16.2 6.2 19.7l1.6-6.6L2.7 8.7l6.7-.5z" fill="#f4b400"/></svg>`;
const greeting = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 24 && d.getDate() <= 26) ? "Merry Christmas" :
  ((d.getMonth() === 11 && d.getDate() === 31) || d.getMonth() === 0) ? "Happy New Year " + (d.getMonth() === 0 ? d.getFullYear() : d.getFullYear() + 1) : "Season's greetings";

// ---------- snowfall ----------
let snow = null;
function startSnow(){
  if (snow) return; // with Reduce Motion: fewer flakes, falling slowly
  const c = document.createElement("canvas"); c.className = "fx-snow"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c);
  const g = c.getContext("2d"); let w = 0, h = 0, dpr = 1, flakes = [], raf = 0, last = 0, col = "";
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight; c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(reduced() ? 28 : 60, Math.round(w / (reduced() ? 18 : 11))); while (flakes.length < n) flakes.push(flake(true)); flakes.length = n; };
  const flake = (any) => ({x: Math.random() * (w || 400), y: any ? Math.random() * (h || 800) : -6, r: 0.8 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.6, p: Math.random() * 6.28, a: 0.35 + Math.random() * 0.55});
  const tick = t => { raf = requestAnimationFrame(tick); const dt = Math.min(50, t - (last || t)); last = t;
    if (document.hidden) return;
    if (!col || (t | 0) % 1000 < 20) col = dark() ? "255,255,255" : "140,180,235";
    g.clearRect(0, 0, w, h);
    const sp = reduced() ? 0.03 : 0.06;
    for (const f of flakes){ f.p += dt * 0.0012; f.y += f.v * dt * sp; f.x += Math.sin(f.p) * (reduced() ? 0.12 : 0.25);
      if (f.y > h + 6) Object.assign(f, flake(false));
      g.beginPath(); g.fillStyle = `rgba(${col},${f.a})`; g.arc(f.x, f.y, f.r, 0, 6.283); g.fill(); } };
  size(); addEventListener("resize", size); raf = requestAnimationFrame(tick);
  snow = {stop(){ cancelAnimationFrame(raf); removeEventListener("resize", size); c.remove(); snow = null; }};
}

// ---------- lights, greeting, holly ----------
function lightsSVG(){
  const n = 14, pts = []; let d = "M0 6";
  for (let i = 0; i <= n; i++){ const x = i * 100 / n; d += ` Q${x - 50 / n} ${i % 2 ? 2 : 14} ${x} 6`; if (i && i < n) pts.push(x); }
  const cols = ["#e53935", "#fbc02d", "#43a047", "#1e88e5", "#ff7043"];
  return `<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path class="wire" d="${d}" vector-effect="non-scaling-stroke"/>` +
    pts.map((x, i) => `<g class="fx-bulb" style="color:${cols[i % cols.length]}"><rect x="${x - .5}" y="7" width="1" height="2.2" fill="#556b55"/><ellipse cx="${x}" cy="12.5" rx="1.25" ry="3.2" fill="currentColor"/></g>`).join("") + `</svg>`;
}
function decorate(){
  for (const card of document.querySelectorAll("#v-home .hero-card")){
    if (card.querySelector(".fx-lights")) continue;
    const sky = document.createElement("div"); sky.className = "fx-sky fx-el";
    sky.innerHTML = `<div class="fx-lights">${lightsSVG()}</div>
      <svg class="fx-hills" viewBox="0 0 400 26" preserveAspectRatio="none" aria-hidden="true"><path d="M0 26 L0 14 Q60 2 120 13 T240 12 T400 10 L400 26 Z"/><path d="M0 26 L0 20 Q80 9 170 19 T330 17 T400 18 L400 26 Z"/></svg>
      <div class="fx-stage"><div class="fx-plane">${PLANE()}</div></div>`;
    card.prepend(sky);
    card.classList.add("fx-tilt");
  }
  const tag = document.querySelector("#v-home .tagline");
  if (tag && !document.querySelector(".fx-greet")){ const g = document.createElement("div"); g.className = "fx-greet fx-el"; g.innerHTML = STAR + `<span>${greeting()} from CrewVault</span>`; tag.after(g); }
  const h1 = document.getElementById("t-home");
  if (h1 && !h1.querySelector(".fx-holly")) h1.insertAdjacentHTML("beforeend", HOLLY);
}
function undecorate(){
  document.querySelectorAll(".fx-el,.fx-holly").forEach(e => e.remove());
  document.querySelectorAll(".fx-tilt").forEach(e => { e.classList.remove("fx-tilt"); e.style.removeProperty("--fx-rx"); });
}

// ---------- the flying aircraft ----------
// Flies continuously, left to right, then straight round again. Moved frame by frame here (not a CSS animation), so it
// behaves the same on every phone. With Reduce Motion on it glides slowly and level instead.
const LAP = 7000;            // milliseconds for one crossing
let raf = 0, lapStart = 0, lastSpark = 0;
function stageNow(){
  const card = [...document.querySelectorAll("#v-home .hero-card")].find(c => c.getClientRects().length && c.offsetParent);
  const p = card && card.querySelector(".fx-plane"); return p ? {p, stage: p.parentNode} : null;
}
function frame(t){
  raf = requestAnimationFrame(frame);
  if (!on || !homeShown()) return;
  const n = stageNow(); if (!n) return; const {p, stage} = n, W = stage.clientWidth, Hh = stage.clientHeight || 74;
  const calm = reduced(); // Reduce Motion: a slower, level glide with no rolling or sparkles
  if (!lapStart) lapStart = t;
  const k = ((t - lapStart) % (calm ? LAP * 2 : LAP)) / (calm ? LAP * 2 : LAP);                       // 0 → 1 across the card
  const pw = p.offsetWidth || 52, x = -pw - 20 + (W + pw + 40) * k;
  const y = Hh * 0.14 + Math.sin(k * Math.PI * 2) * Hh * 0.1;   // a gentle rise and fall
  const bank = calm ? 0 : Math.cos(k * Math.PI * 2) * 22;                  // rolls into each turn
  const pitch = -12 - Math.cos(k * Math.PI * 2) * 4;            // nose up a little, as if climbing
  const sc = 0.9 + Math.sin(k * Math.PI) * 0.14;                 // a little closer in the middle
  p.style.opacity = String(Math.min(1, k * 12, (1 - k) * 12));
  p.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) perspective(320px) rotateZ(${pitch.toFixed(1)}deg) rotateX(${bank.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
  if (!calm && t - lastSpark > 110 && k > 0.03 && k < 0.97){ lastSpark = t;
    const sp = document.createElement("i"); sp.className = "fx-spark"; sp.style.left = (x + 6) + "px"; sp.style.top = (y + pw * 0.48) + "px";
    stage.appendChild(sp); setTimeout(() => sp.remove(), 1500); }
}
function fly(){ if (!raf){ lapStart = 0; raf = requestAnimationFrame(frame); } }
function land(){ cancelAnimationFrame(raf); raf = 0; document.querySelectorAll(".fx-spark").forEach(e => e.remove()); }
const tilt = () => { for (const c of document.querySelectorAll(".fx-tilt")){ const r = c.getBoundingClientRect();
  const k = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)); c.style.setProperty("--fx-rx", (k * 5).toFixed(2) + "deg"); } };

// ---------- on and off ----------
let on = false;
function apply(){
  const want = active();
  if (want && !on){ on = true; H.classList.add("festive"); decorate(); startSnow(); addEventListener("scroll", tilt, {passive: true});
    fly(); }
  else if (!want && on){ on = false; H.classList.remove("festive"); undecorate(); if (snow) snow.stop(); removeEventListener("scroll", tilt); land(); }
}
function start(){
  apply();
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", () => { if (!on) return; if (snow) snow.stop(); startSnow(); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__festive = {apply, fly};
})();
