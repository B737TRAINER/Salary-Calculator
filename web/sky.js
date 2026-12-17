// CrewVault — the sky behind the Home "Next duty" card: the colours of the time of day (night, dawn, morning, day,
// evening, dusk) where you are now, with the sun, the moon (and its phase) and the bright planets in their real
// places, and one line about them ("Half moon in the southwest · Saturn high up").
// Positions are worked out on the phone from low-precision orbital elements (good to about a degree);
// the place is the airport you last landed at in the saved roster, or your base. Nothing is sent anywhere.
(() => {
"use strict";
const R = Math.PI / 180, sin = x => Math.sin(x * R), cos = x => Math.cos(x * R), atan2 = (y, x) => Math.atan2(y, x) / R;
const rev = x => ((x % 360) + 360) % 360;
const pad = n => String(n).padStart(2, "0"), clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// ---- Where: the last airport landed at (from the saved roster), else the base ----
let APT = null;
function airport(code){
  if (!APT){ APT = {}; const s = (window.__cvMap && window.__cvMap.airports) || ""; for (const p of s.split(";")){ const m = /^([A-Z]{3})(-?[\d.]+),(-?[\d.]+)$/.exec(p); if (m) APT[m[1]] = [+m[2], +m[3]]; } }
  return APT[code];
}
function where(now){
  let saved = []; try { saved = window.__roster && window.__roster.saved ? window.__roster.saved() : []; } catch(e){}
  const fl = saved.filter(e => e.kind === "flight" && e.start && new Date(e.arr || e.start) <= now).sort((a, b) => new Date(a.start) - new Date(b.start));
  let base = ""; try { base = (localStorage.getItem("cv-base") || "").toUpperCase(); } catch(e){}
  const last = fl.length ? String(fl[fl.length - 1].route || "").split(/[–-]/).pop() : "";
  for (const c of [last, base, "DEL"]) if (c && airport(c)) return {code: c, lat: airport(c)[0], lon: airport(c)[1]};
  return {code: "DEL", lat: 28.56, lon: 77.1};
}

// ---- Astronomy (after Paul Schlyter's "How to compute planetary positions") ----
const dayNo = t => t / 864e5 + 2440587.5 - 2451543.5;
function kepler(M, e){ let E = M + e / R * sin(M) * (1 + e * cos(M)); for (let i = 0; i < 4; i++) E = E - (E - e / R * sin(E) - M) / (1 - e * cos(E)); return E; }
function sun(d){
  const w = 282.9404 + 4.70935e-5 * d, e = 0.016709 - 1.151e-9 * d, M = rev(356.0470 + 0.9856002585 * d);
  const E = kepler(M, e), xv = cos(E) - e, yv = Math.sqrt(1 - e * e) * sin(E), v = atan2(yv, xv), r = Math.hypot(xv, yv), lon = rev(v + w);
  return {lon, r, x: r * cos(lon), y: r * sin(lon), M, L: rev(M + w)};
}
function orbit(d, el){
  const [N, i, w, a, e, M] = el.map(f => typeof f === "function" ? f(d) : f), Mr = rev(M);
  const E = kepler(Mr, e), xv = a * (cos(E) - e), yv = a * Math.sqrt(1 - e * e) * sin(E), v = atan2(yv, xv), r = Math.hypot(xv, yv);
  return {x: r * (cos(N) * cos(v + w) - sin(N) * sin(v + w) * cos(i)), y: r * (sin(N) * cos(v + w) + cos(N) * sin(v + w) * cos(i)), z: r * sin(v + w) * sin(i), M: Mr, N, w};
}
const PLANETS = {
  Venus: [d => 76.6799 + 2.46590e-5 * d, d => 3.3946 + 2.75e-8 * d, d => 54.8910 + 1.38374e-5 * d, 0.723330, d => 0.006773 - 1.302e-9 * d, d => 48.0052 + 1.6021302244 * d],
  Mars: [d => 49.5574 + 2.11081e-5 * d, d => 1.8497 - 1.78e-8 * d, d => 286.5016 + 2.92961e-5 * d, 1.523688, d => 0.093405 + 2.516e-9 * d, d => 18.6021 + 0.5240207766 * d],
  Jupiter: [d => 100.4542 + 2.76854e-5 * d, d => 1.3030 - 1.557e-7 * d, d => 273.8777 + 1.64505e-5 * d, 5.20256, d => 0.048498 + 4.469e-9 * d, d => 19.8950 + 0.0830853001 * d],
  Saturn: [d => 113.6634 + 2.38980e-5 * d, d => 2.4886 - 1.081e-7 * d, d => 339.3939 + 2.97661e-5 * d, 9.55475, d => 0.055546 - 9.499e-9 * d, d => 316.9670 + 0.0334442282 * d]
};
function moon(d, S){
  const o = orbit(d, [d => 125.1228 - 0.0529538083 * d, 5.1454, d => 318.0634 + 0.1643573223 * d, 60.2666, 0.0549, d => 115.3654 + 13.0649929509 * d]);
  let lon = atan2(o.y, o.x), lat = atan2(o.z, Math.hypot(o.x, o.y));
  const Ms = S.M, Mm = o.M, Lm = rev(o.N + o.w + Mm), D = rev(Lm - S.L), F = rev(Lm - o.N);
  lon += -1.274 * sin(Mm - 2 * D) + 0.658 * sin(2 * D) - 0.186 * sin(Ms) - 0.059 * sin(2 * Mm - 2 * D) - 0.057 * sin(Mm - 2 * D + Ms)
    + 0.053 * sin(Mm + 2 * D) + 0.046 * sin(2 * D - Ms) + 0.041 * sin(Mm - Ms) - 0.035 * sin(D) - 0.031 * sin(Mm + Ms);
  lat += -0.173 * sin(F - 2 * D) - 0.055 * sin(Mm - F - 2 * D) - 0.046 * sin(Mm + F - 2 * D) + 0.033 * sin(F + 2 * D) + 0.017 * sin(2 * Mm + F);
  return {lon: rev(lon), lat};
}
// Ecliptic longitude and latitude to the sky as seen from a place: altitude and azimuth (degrees, azimuth from north)
function altaz(lon, lat, d, t, P, S, par){
  const ecl = 23.4393 - 3.563e-7 * d;
  const x = cos(lon) * cos(lat), y = sin(lon) * cos(lat), z = sin(lat);
  const ye = y * cos(ecl) - z * sin(ecl), ze = y * sin(ecl) + z * cos(ecl);
  const ra = atan2(ye, x), dec = atan2(ze, Math.hypot(x, ye));
  const ut = (t / 36e5) % 24, lst = (S.L + 180) / 15 + ut + P.lon / 15, ha = rev(lst * 15 - ra);
  const X = cos(ha) * cos(dec), Y = sin(ha) * cos(dec), Z = sin(dec);
  const xh = X * sin(P.lat) - Z * cos(P.lat), zh = X * cos(P.lat) + Z * sin(P.lat);
  let alt = Math.asin(Math.max(-1, Math.min(1, zh))) / R;
  if (par) alt -= par * cos(alt); // the moon is close: seen from the ground it sits about 1 degree lower
  return {alt, az: rev(atan2(Y, xh) + 180)};
}
function sky(t, P){
  const d = dayNo(t), S = sun(d), s = altaz(S.lon, 0, d, t, P, S);
  const M = moon(d, S), m = altaz(M.lon, M.lat, d, t, P, S, 0.95);
  const el = rev(M.lon - S.lon), lit = (1 - cos(el)) / 2;
  const planets = Object.entries(PLANETS).map(([name, e]) => {
    const o = orbit(d, e), gx = o.x + S.x, gy = o.y + S.y, gz = o.z;
    return Object.assign({name}, altaz(atan2(gy, gx), atan2(gz, Math.hypot(gx, gy)), d, t, P, S));
  });
  return {sun: s, moon: Object.assign(m, {lit, waxing: el < 180}), planets};
}
const sunAlt = (t, P) => { const d = dayNo(t), S = sun(d); return altaz(S.lon, 0, d, t, P, S).alt; };
// The next sunrise and sunset within a day (sun's upper edge on the horizon)
function riseSet(t, P){
  let prev = sunAlt(t, P), rise = null, set = null;
  for (let k = 1; k <= 24 * 12 && !(rise && set); k++){
    const u = t + k * 5 * 6e4, a = sunAlt(u, P);
    if (prev < -0.833 && a >= -0.833 && !rise) rise = new Date(u); if (prev >= -0.833 && a < -0.833 && !set) set = new Date(u);
    prev = a;
  }
  return {rise, set};
}

// ---- Words ----
const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const dir = az => COMPASS[Math.round(az / 45) % 8];
const pos = b => b.alt > 60 ? "high up" : `${b.alt < 18 ? "low in the " : "in the "}${dir(b.az)}`;
const phaseName = m => m.lit < .04 ? "New moon" : m.lit > .96 ? "Full moon" : m.lit > .4 && m.lit < .6 ? "Half moon" : m.lit < .4 ? "Crescent moon" : "Gibbous moon";
function phaseOf(sunAltNow, morning){
  if (sunAltNow < -12) return "night";
  if (sunAltNow < 0) return morning ? "dawn" : "dusk";
  if (sunAltNow < 10) return morning ? "morning" : "evening";
  return "day";
}
function words(X, rs, phase){
  const out = [], dark = X.sun.alt < -6;
  if (phase === "day" || phase === "morning") out.push(X.sun.alt > 60 ? "Sun high up" : `Sun ${pos(X.sun)}`);
  if ((phase === "day" || phase === "morning" || phase === "evening") && rs.set && rs.set - Date.now() < 12 * 36e5) out.push(`sunset ${clock(rs.set)}`);
  if (phase === "dusk") out.push("twilight in the west");
  if (phase === "dawn") out.push(`sunrise ${clock(rs.rise)}`);
  const things = [];
  if (X.moon.alt > 0 && X.moon.lit > .04) things.push({n: phaseName(X.moon).toLowerCase(), p: pos(X.moon)});
  else if (dark && X.moon.lit <= .04) out.push("no moon tonight");
  X.planets.filter(p => p.alt > 8 && (X.sun.alt < -6 || (p.name === "Venus" && X.sun.alt < -2)))
    .sort((a, b) => ["Venus", "Jupiter", "Mars", "Saturn"].indexOf(a.name) - ["Venus", "Jupiter", "Mars", "Saturn"].indexOf(b.name)).slice(0, 2)
    .forEach(p => things.push({n: p.name, p: pos(p)}));
  // Things in the same part of the sky go together: "half moon and Saturn in the southwest"
  const by = new Map(); for (const t of things){ if (!by.has(t.p)) by.set(t.p, []); by.get(t.p).push(t.n); }
  for (const [p, ns] of by) out.push(`${ns.join(" and ")} ${p}`);
  if (!out.length && phase === "night" && rs.rise) out.push(`sunrise ${clock(rs.rise)}`);
  const s = out.slice(0, 3).join(" · ");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

// ---- Drawing: the sky as a scene behind the card ----
const W = 360, Hh = 104, HZ = 92; // the sky strip: size and horizon line
const X0 = az => 16 + (W - 32) * (rev(az) / 360); // north at both edges, east a quarter in, south in the middle, west three quarters
const Y0 = alt => HZ - Math.max(0, alt) / 90 * (HZ - 12);
function moonPath(cx, cy, r, lit, waxing){
  // The lit part: an outer half circle on the sun's side, closed by an ellipse whose width follows the phase
  const k = (lit * 2 - 1) * r, sweepOuter = waxing ? 1 : 0, sweepInner = lit > .5 ? (waxing ? 1 : 0) : (waxing ? 0 : 1);
  return `M${cx},${cy - r} A${r},${r} 0 0 ${sweepOuter} ${cx},${cy + r} A${Math.abs(k).toFixed(2)},${r} 0 0 ${sweepInner} ${cx},${cy - r}Z`;
}
function stars(seed, n, op, h0){
  let h = seed, s = ""; const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++){ const x = rnd() * W, y = rnd() * (h0 - 10), r = rnd() < .12 ? 1.3 : .7; s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" opacity="${(op * (.35 + rnd() * .65)).toFixed(2)}"/>`; }
  return `<g fill="#fff">${s}</g>`;
}
function scene(t, P){
  const X = sky(t, P), now = new Date(t);
  const morning = sunAlt(t + 30 * 6e4, P) > X.sun.alt, phase = phaseOf(X.sun.alt, morning), rs = riseSet(t, P);
  const starOp = phase === "night" ? 1 : phase === "dawn" || phase === "dusk" ? Math.max(0, Math.min(1, (-X.sun.alt - 2) / 10)) : 0;
  // Today's path of the sun, as a dotted arc (only the part above the horizon)
  let path = "", pen = false;
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  for (let k = 0; k <= 24 * 4; k++){
    const u = day0 + k * 15 * 6e4, d = dayNo(u), S = sun(d), a = altaz(S.lon, 0, d, u, P, S);
    if (a.alt > -1){ path += `${pen ? "L" : "M"}${X0(a.az).toFixed(1)},${Y0(a.alt).toFixed(1)}`; pen = true; } else pen = false;
  }
  let bodies = "";
  if (X.sun.alt > -1){
    const x = X0(X.sun.az), y = Y0(X.sun.alt);
    bodies += `<circle cx="${x}" cy="${y}" r="26" fill="url(#sk-glow)"/><circle cx="${x}" cy="${y}" r="7" fill="#fff6d6"/>`;
  }
  if (X.moon.alt > -1){
    const x = X0(X.moon.az), y = Y0(X.moon.alt), r = 6.5;
    bodies += `<circle cx="${x}" cy="${y}" r="13" fill="#fff" opacity=".10"/><circle cx="${x}" cy="${y}" r="${r}" fill="#0b1430" opacity=".35"/>` +
      (X.moon.lit > .02 ? `<path d="${moonPath(x, y, r, X.moon.lit, X.moon.waxing)}" fill="#f4efe0"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#f4efe0" stroke-opacity=".4"/>`);
  }
  for (const p of X.planets) if (p.alt > 3 && X.sun.alt < -4){
    const x = X0(p.az), y = Y0(p.alt);
    const nearMoon = X.moon.alt > -1 && Math.hypot(X0(X.moon.az) - x, Y0(X.moon.alt) - y) < 26, right = x < W - 40;
    bodies += `<circle cx="${x}" cy="${y}" r="2" fill="#fff"/><text x="${right ? x + 5 : x - 5}" y="${nearMoon ? y + 17 : y + 3}" text-anchor="${right ? "start" : "end"}" font-size="8" fill="#fff" opacity=".8">${p.name}</text>`;
  }
  const bg = starOp > 0 ? `<svg class="sk-scene" viewBox="0 0 ${W} 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${stars(Math.floor(t / 864e5) % 9973 + 7, 70, starOp * .8, 220)}</svg>` : "";
  const svg = `<svg class="sk-strip" viewBox="0 0 ${W} ${Hh}" aria-hidden="true">
    <defs><linearGradient id="sk-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><radialGradient id="sk-glow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".9"/><stop offset=".35" stop-color="#ffd28a" stop-opacity=".35"/><stop offset="1" stop-color="#ffd28a" stop-opacity="0"/></radialGradient></defs>
    <path d="${path}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1" stroke-dasharray="1.5 4" stroke-linecap="round"/>
    ${bodies}
    <path d="M0,${HZ} Q${W * .25},${HZ - 5} ${W * .5},${HZ - 1} T${W},${HZ - 3} V${Hh} H0Z" fill="url(#sk-ground)"/>
    <g font-size="7" fill="#fff" opacity=".55" text-anchor="middle"><text x="${X0(90)}" y="${Hh - 2}">E</text><text x="${X0(180)}" y="${Hh - 2}">S</text><text x="${X0(270)}" y="${Hh - 2}">W</text></g>
  </svg>`;
  return {svg, bg, phase, line: words(X, rs, phase), X};
}

// ---- Put it on the Home "Next duty" card ----
let busy = false;
function paint(){
  const card = document.querySelector("#h-glance .nd-card"); if (!card || busy) return;
  busy = true;
  try {
    const t = Date.now(), P = where(new Date(t)), S = scene(t, P);
    card.classList.remove("sk-night", "sk-dawn", "sk-morning", "sk-day", "sk-evening", "sk-dusk");
    card.classList.add("nd-sky", "sk-" + S.phase);
    let bg = card.querySelector(".sk-bg"); if (!bg){ bg = document.createElement("div"); bg.className = "sk-bg"; card.prepend(bg); }
    bg.innerHTML = S.bg;
    let st = card.querySelector(".sk-sky"); if (!st){ st = document.createElement("div"); st.className = "sk-sky"; card.appendChild(st); }
    st.innerHTML = S.svg;
    let ln = card.querySelector(".sk-line"); if (!ln){ ln = document.createElement("p"); ln.className = "sk-line"; card.appendChild(ln); }
    ln.textContent = S.line ? `${S.line} · over ${P.code}` : `Sky over ${P.code}`;
  } catch(e){} finally { busy = false; }
}
function start(){
  const box = document.getElementById("h-glance"); if (!box) return;
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return; // iPhone test only for now: not in the Android app yet
  new MutationObserver(() => { if (!busy) requestAnimationFrame(paint); }).observe(box, {childList: true});
  paint();
  setInterval(() => { if (!document.hidden) paint(); }, 5 * 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__sky = {sky, scene, riseSet, where, paint};
})();
