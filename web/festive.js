// CrewVault festive theme (Christmas and New Year): snowfall, a string of lights on the home card, a greeting,
// and an aircraft in a Santa hat that banks across the home card in 3D.
// On by itself from 1 December to 2 January; Settings → Festive theme sets Automatic, On or Off.
// Purely decorative and drawn on the phone: it never changes figures, and it stops when Reduce Motion is on.
(() => {
"use strict";
const KEY = "aix-festive";
const H = document.documentElement;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pref = () => { try { return localStorage.getItem(KEY) || "auto"; } catch(e){ return "auto"; } };
const inSeason = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 2);
const active = () => pref() === "on" || (pref() === "auto" && inSeason());
const dark = () => H.dataset.theme === "dark" || (H.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
const homeShown = () => { const v = document.getElementById("v-home"); return !!v && v.getClientRects().length > 0 && !document.hidden; };

// ---------- pictures (drawn for CrewVault) ----------
const PLANE = `<svg viewBox="0 0 120 80" aria-hidden="true">
  <defs><linearGradient id="fx-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd8e6"/></linearGradient>
  <linearGradient id="fx-wing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fb3cf"/><stop offset="1" stop-color="#6d84a6"/></linearGradient></defs>
  <path d="M30 47 L60 70 L70 70 L52 46 Z" fill="url(#fx-wing)"/>
  <path d="M10 40 C10 33 18 30 28 30 L92 30 C104 30 114 35 116 40 C114 45 104 50 92 50 L28 50 C18 50 10 47 10 40 Z" fill="url(#fx-body)" stroke="#8ea2bf" stroke-width="1"/>
  <path d="M14 31 L6 12 L16 12 L30 31 Z" fill="#c62828"/>
  <path d="M34 34 L62 12 L72 12 L56 35 Z" fill="url(#fx-wing)"/>
  <g fill="#3b5b85">${[40,48,56,64,72,80].map(x => `<rect x="${x}" y="36" width="4.5" height="4" rx="1.5"/>`).join("")}</g>
  <path d="M100 34.5 C104 34.5 109 36.5 111 39 L100 39 Z" fill="#2c4a73"/>
  <path d="M84 30.5 C86 21 96 15 104 19 C102 22 99 27 99 31 Z" fill="#d32f2f"/>
  <path d="M82 31 C88 28.5 96 28.5 102 31.5" stroke="#ffffff" stroke-width="4" stroke-linecap="round" fill="none"/>
  <circle cx="105" cy="18.5" r="3.6" fill="#ffffff"/>
  <path d="M12 42 C5 42 0 41 -6 41" stroke="rgba(255,255,255,.7)" stroke-width="2" stroke-linecap="round"/>
</svg>`;
const HOLLY = `<svg class="fx-holly" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 13 C9 7 4 7 2 9 C4 10 4 13 3 15 C6 14 9 15 12 13 Z" fill="#2e7d32"/><path d="M12 13 C15 7 20 7 22 9 C20 10 20 13 21 15 C18 14 15 15 12 13 Z" fill="#388e3c"/><circle cx="10.5" cy="14" r="2.2" fill="#d32f2f"/><circle cx="13.6" cy="14.6" r="2.2" fill="#c62828"/><circle cx="12" cy="12" r="2.2" fill="#e53935"/></svg>`;
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 6.2 6.7.5-5.1 4.4 1.6 6.6L12 16.2 6.2 19.7l1.6-6.6L2.7 8.7l6.7-.5z" fill="#f4b400"/></svg>`;
const greeting = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 24 && d.getDate() <= 26) ? "Merry Christmas" :
  ((d.getMonth() === 11 && d.getDate() === 31) || d.getMonth() === 0) ? "Happy New Year " + (d.getMonth() === 0 ? d.getFullYear() : d.getFullYear() + 1) : "Season's greetings";

// ---------- snowfall ----------
let snow = null;
function startSnow(){
  if (snow || reduced()) return;
  const c = document.createElement("canvas"); c.className = "fx-snow"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c);
  const g = c.getContext("2d"); let w = 0, h = 0, dpr = 1, flakes = [], raf = 0, last = 0, col = "";
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight; c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(60, Math.round(w / 11)); while (flakes.length < n) flakes.push(flake(true)); flakes.length = n; };
  const flake = (any) => ({x: Math.random() * (w || 400), y: any ? Math.random() * (h || 800) : -6, r: 0.8 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.6, p: Math.random() * 6.28, a: 0.35 + Math.random() * 0.55});
  const tick = t => { raf = requestAnimationFrame(tick); const dt = Math.min(50, t - (last || t)); last = t;
    if (document.hidden) return;
    if (!col || (t | 0) % 1000 < 20) col = dark() ? "255,255,255" : "140,180,235";
    g.clearRect(0, 0, w, h);
    for (const f of flakes){ f.p += dt * 0.0012; f.y += f.v * dt * 0.06; f.x += Math.sin(f.p) * 0.25;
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
      <div class="fx-stage"><div class="fx-plane">${PLANE}</div></div>`;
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
let flyT = 0, sparkT = 0;
function fly(){
  if (!active() || reduced() || !homeShown()) return;
  const card = [...document.querySelectorAll("#v-home .hero-card")].find(c => c.getClientRects().length && c.offsetParent);
  const p = card && card.querySelector(".fx-plane"); if (!p) return; const stage = p.parentNode;
  p.style.setProperty("--fx-w", stage.clientWidth + "px");
  p.classList.remove("go"); void p.offsetWidth; p.classList.add("go");
  clearInterval(sparkT); const t0 = Date.now();
  sparkT = setInterval(() => { if (Date.now() - t0 > 7000){ clearInterval(sparkT); return; }
    const r = p.getBoundingClientRect(), cr = stage.getBoundingClientRect(); if (!r.width) return;
    const s = document.createElement("i"); s.className = "fx-spark"; s.style.left = (r.left - cr.left + 8) + "px"; s.style.top = (r.top - cr.top + r.height * .55) + "px";
    p.parentNode.appendChild(s); setTimeout(() => s.remove(), 1500); }, 110);
}
const tilt = () => { for (const c of document.querySelectorAll(".fx-tilt")){ const r = c.getBoundingClientRect();
  const k = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)); c.style.setProperty("--fx-rx", (k * 5).toFixed(2) + "deg"); } };

// ---------- on and off ----------
let on = false;
function apply(){
  const want = active();
  if (want && !on){ on = true; H.classList.add("festive"); decorate(); startSnow(); addEventListener("scroll", tilt, {passive: true});
    setTimeout(fly, 1200); clearInterval(flyT); flyT = setInterval(fly, 28000); }
  else if (!want && on){ on = false; H.classList.remove("festive"); undecorate(); if (snow) snow.stop(); removeEventListener("scroll", tilt); clearInterval(flyT); clearInterval(sparkT); }
  const seg = document.getElementById("fx-seg");
  if (seg) for (const b of seg.querySelectorAll("button")) b.setAttribute("aria-checked", String(b.dataset.fx === pref()));
}
function settings(){
  const th = document.getElementById("theme"); if (!th || document.getElementById("fx-seg")) return;
  th.insertAdjacentHTML("afterend", `<h2 class="group-h fx-set">Festive theme</h2>
    <div class="seg wide" role="radiogroup" aria-label="Festive theme" id="fx-seg">
      <button type="button" role="radio" data-fx="auto">Automatic</button><button type="button" role="radio" data-fx="on">On</button><button type="button" role="radio" data-fx="off">Off</button></div>
    <p class="foot">Snow, lights and a Christmas aircraft on the home page. Automatic shows them from 1 December to 2 January.</p>`);
  document.getElementById("fx-seg").addEventListener("click", e => { const b = e.target.closest("button[data-fx]"); if (!b) return;
    try { b.dataset.fx === "auto" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, b.dataset.fx); } catch(x){}
    apply(); if (on) setTimeout(fly, 300); });
}
function start(){
  settings(); apply();
  addEventListener("hashchange", () => setTimeout(() => { if (on && homeShown()) fly(); }, 400));
  document.addEventListener("visibilitychange", () => { if (on && !document.hidden) setTimeout(fly, 600); });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", () => { if (!on) return; if (reduced()){ if (snow) snow.stop(); } else startSnow(); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__festive = {apply, fly};
})();
