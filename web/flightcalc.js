// CrewVault — distance, fuel and CO2, and the Calculators page (fuel and hours).
// Distance: great circle between the two airports (airport positions from routes-data.js).
// Fuel and CO2: an estimate from block time and a typical burn for the aircraft type (CO2 = 3.16 x fuel),
// which the pilot can change. Not flight planning: the OFP and the airline's fuel policy are what count.
// Everything is worked out on this phone.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2, "0");
const num = (n, d = 0) => Number(n).toLocaleString("en-IN", {maximumFractionDigits: d, minimumFractionDigits: d});
const tonnes = kg => kg >= 10000 ? `${num(kg / 1000, kg >= 100000 ? 0 : 1)} t` : `${num(Math.round(kg / 10) * 10)} kg`;
const KEY = "cv-fuel";
const FULL = !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); // the live copy sets this to false
const CO2 = 3.16, NM_KM = 1.852, EARTH_NM = 21600;

// ---- Airports and distance ----
let APT = null;
function apt(code){
  if (!APT){ APT = {}; for (const p of ((window.__cvMap && window.__cvMap.airports) || "").split(";")){ const m = /^([A-Z]{3})(-?[\d.]+),(-?[\d.]+)$/.exec(p); if (m) APT[m[1]] = [+m[2], +m[3]]; } }
  return APT[String(code || "").toUpperCase()];
}
function nm(a, b){
  const A = apt(a), B = apt(b); if (!A || !B) return null;
  const r = Math.PI / 180, dl = (B[0] - A[0]) * r, dn = (B[1] - A[1]) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(A[0] * r) * Math.cos(B[0] * r) * Math.sin(dn / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(h)) * 3440.065;
}
const ends = route => { const c = String(route || "").split(/[–-]/).map(s => s.trim()).filter(Boolean); return c.length >= 2 ? [c[0], c[c.length - 1]] : null; };

// ---- Fuel: a typical burn per block hour (kg), by type; the pilot can set their own ----
const TYPES = [
  [/737-?8\b|7M8|7MO|B38M|MAX/i, "B737-8", 2100], [/737-?800|738|73H|B738/i, "B737-800", 2450], [/737-?700|73G|B737\b/i, "B737-700", 2300],
  [/A?320\s?neo|32N|A20N/i, "A320neo", 2100], [/A?321\s?neo|32Q|A21N/i, "A321neo", 2450], [/A?319|A319/i, "A319", 2250], [/A?321/i, "A321", 2750], [/A?320/i, "A320", 2450],
  [/787-?9|789/i, "B787-9", 5600], [/787-?8|788/i, "B787-8", 5000], [/777-?300|77W/i, "B777-300ER", 7500], [/777-?200|77L/i, "B777-200LR", 7000],
  [/A?350-?1000|351|A35K/i, "A350-1000", 6600], [/A?350|359/i, "A350-900", 5800], [/ATR|AT7|72/i, "ATR 72", 700], [/Q400|DH8|DHC/i, "Q400", 1000]
];
function prefs(){ let p = {}; try { p = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch(e){} return p; }
function typeOf(ac){
  const t = TYPES.find(([re]) => re.test(String(ac || "")));
  const P = prefs(), name = t ? t[1] : "B737-8";
  const own = +((P.burn || {})[name]);
  return {name, burn: own > 0 ? own : t ? t[2] : 2100, own: own > 0, guessed: !t};
}
const ops = e => e.kind === "flight" && !/^DH/i.test(e.role || "") && (e.mins || 0) > 0;
// One sector: distance, and the estimated fuel and CO2 (taxi included in block time)
function sector(e){
  const ab = ends(e.route), d = ab ? nm(ab[0], ab[1]) : null, T = typeOf(e.ac);
  const fuel = (e.mins || 0) / 60 * T.burn;
  return {nm: d, km: d == null ? null : d * NM_KM, fuel, co2: fuel * CO2, type: T};
}
function sum(list){
  const out = {n: 0, nm: 0, fuel: 0, co2: 0, missing: 0, types: new Set()};
  for (const e of list){ const s = sector(e); out.n++; out.fuel += s.fuel; out.co2 += s.co2; out.types.add(s.type.name); if (s.nm == null) out.missing++; else out.nm += s.nm; }
  out.km = out.nm * NM_KM; return out;
}
const distText = S => `${num(Math.round(S.nm))} NM · ${num(Math.round(S.km))} km`;
const earth = S => { const x = S.nm / EARTH_NM; return x >= 0.95 ? `${num(x, x >= 10 ? 0 : 1)} times round the Earth` : x >= 0.1 ? `${Math.round(x * 100)}% of the way round the Earth` : ""; };

// ---- On a flight's card ----
function cardHTML(e){
  if (!e || e.kind !== "flight") return "";
  const s = sector(e), dh = /^DH/i.test(e.role || "");
  if (s.nm == null && dh) return "";
  const rows = [];
  if (s.nm != null) rows.push(`<div class="fd-row"><span>Distance</span><b>${num(Math.round(s.nm))} NM · ${num(Math.round(s.km))} km</b></div>`);
  if (FULL && !dh && e.mins) rows.push(`<div class="fd-row"><span>Fuel, estimated</span><b>about ${tonnes(s.fuel)}</b></div><div class="fd-row"><span>CO₂, estimated</span><b>about ${tonnes(s.co2)}</b></div>`);
  if (!rows.length) return "";
  return rows.join("") + (FULL && !dh && e.mins ? `<small class="fd-note fc-note">${esc(s.type.name)} at ${num(s.type.burn)} kg per block hour${s.type.own ? " (your figure)" : ""}. An estimate, not the OFP.</small>` : "");
}

// ---- Roster tab: the month ----
function month(m){
  const box = $("rv-dist"); if (!box) return;
  let saved = []; try { saved = window.__roster && window.__roster.saved ? window.__roster.saved() : []; } catch(e){}
  const L = m ? saved.filter(e => ops(e) && e.start && new Date(e.start).getFullYear() === m.getFullYear() && new Date(e.start).getMonth() === m.getMonth()) : [];
  if (!L.length){ box.hidden = true; box.innerHTML = ""; return; }
  const S = sum(L), Y = saved.filter(e => ops(e) && e.start && new Date(e.start).getFullYear() === m.getFullYear() && new Date(e.start) <= new Date(m.getFullYear(), m.getMonth() + 1, 0, 23, 59)), SY = sum(Y);
  box.innerHTML = `<div class="dc-top"><b>Distance, fuel and CO₂</b></div>
    <div class="dc-big"><b class="num">${num(Math.round(S.nm))}</b><span>NM</span><b class="num">${num(Math.round(S.km))}</b><span>km</span></div>
    ${earth(S) ? `<p class="dc-sub">${earth(S)}</p>` : ""}
    <div class="dc-kv"><span>Fuel, estimated</span><b>about ${tonnes(S.fuel)}</b></div>
    <div class="dc-kv"><span>CO₂, estimated</span><b>about ${tonnes(S.co2)}</b></div>
    ${Y.length > L.length ? `<div class="dc-kv"><span>${m.getFullYear()} so far</span><b>${num(Math.round(SY.nm))} NM · about ${tonnes(SY.co2)} CO₂</b></div>` : ""}
    <small class="dc-note">${S.n} sector${S.n === 1 ? "" : "s"} you operated, deadhead not counted${S.missing ? `; ${S.missing} without a known airport left out of the distance` : ""}. Fuel from block time at a typical burn for the ${[...S.types].join(", ")}: an estimate. Change it on the Calculators page.</small>`;
  box.hidden = false;
}

// ---- Logbook: all time ----
function logbook(){
  const box = $("lb-dist"); if (!box) return;
  let d = null; try { d = JSON.parse(localStorage.getItem("cv-logbook") || "null"); } catch(e){}
  const F = (d && d.flights || []).filter(f => f.f && f.to && f.m).map(f => ({kind: "flight", route: `${f.f}–${f.to}`, mins: f.m, ac: f.t || ""}));
  if (!F.length){ box.hidden = true; return; }
  const S = sum(F);
  box.innerHTML = `<div class="dc-top"><b>Distance in this logbook</b></div>
    <div class="dc-big"><b class="num">${num(Math.round(S.nm))}</b><span>NM</span><b class="num">${num(Math.round(S.km))}</b><span>km</span></div>
    ${earth(S) ? `<p class="dc-sub">${earth(S)}${S.nm > 415000 ? ", or to the Moon and back" : S.nm > 207600 ? ", or as far as the Moon" : S.nm > 103800 ? ", or half way to the Moon" : ""}</p>` : ""}
    <div class="dc-kv"><span>Fuel, estimated</span><b>about ${tonnes(S.fuel)}</b></div><div class="dc-kv"><span>CO₂, estimated</span><b>about ${tonnes(S.co2)}</b></div>
    <small class="dc-note">${num(S.n)} sectors${S.missing ? `; ${S.missing} without a known airport left out of the distance` : ""}. Fuel and CO₂ are estimates from block time.</small>`;
  box.hidden = false;
}

// ---- Calculators page ----
const H2M = s => { s = String(s || "").trim(); if (!s) return null; let m = /^(-?)(\d{1,5})[:.h ](\d{1,2})m?$/.exec(s.replace(/\s+/g, " "));
  if (m && !/\./.test(s)) return (m[1] ? -1 : 1) * (+m[2] * 60 + +m[3]);
  m = /^(-?)(\d{3,4})$/.exec(s); if (m && s.length >= 3) { const v = s.replace("-", "").padStart(4, "0"); return (m[1] ? -1 : 1) * (+v.slice(0, 2) * 60 + +v.slice(2)); }
  if (/^-?\d+(\.\d+)?$/.test(s)) return null; return null; };
const fmtHM = m => { const s = m < 0 ? "-" : ""; m = Math.abs(Math.round(m)); return `${s}${Math.floor(m / 60)}:${pad(m % 60)}`; };
function sumTimes(expr){
  // "2:35 + 1:50 - 0:20" (also 0235, 2h35); returns minutes or null
  const parts = String(expr || "").replace(/[−–]/g, "-").match(/[+-]?\s*[^+-]+/g); if (!parts) return null;
  let t = 0;
  for (let p of parts){ p = p.replace(/\s+/g, ""); const neg = p.startsWith("-"); p = p.replace(/^[+-]/, ""); if (!p) continue;
    let m = H2M(p); if (m == null && /^\d+(\.\d+)?$/.test(p)) m = Math.round(+p * 60); if (m == null) return null; t += neg ? -m : m; }
  return t;
}
const OFFS = [["UTC", 0], ["India (IST)", 330], ["Gulf: Dubai, Muscat (+4)", 240], ["Saudi, Qatar, Kuwait, Bahrain (+3)", 180], ["Nepal (+5:45)", 345], ["Bangladesh (+6)", 360], ["Thailand (+7)", 420], ["Singapore, Malaysia (+8)", 480], ["Sri Lanka (+5:30)", 330], ["Maldives (+5)", 300]];
function calcHTML(){
  const P = prefs(), T = typeOf(P.type || "B737-8");
  const opt = (sel) => OFFS.map(([n, o], i) => `<option value="${o}"${i === sel ? " selected" : ""}>${esc(n)}</option>`).join("");
  const f = (id, label, ph, unit, v = "") => `<div class="field"><label for="${id}">${label}</label><div class="ctl"><input id="${id}" inputmode="decimal" autocomplete="off" placeholder="${ph}" value="${esc(v)}">${unit ? `<span class="unit">${unit}</span>` : ""}</div></div>`;
  return `
  <h2 class="group-h">Hours</h2>
  <div class="card tc-card">
   <h3 class="tc-h">Add and take away times</h3>
   <div class="list fields">${f("tc-sum", "Times", "2:35 + 1:50 - 0:20", "")}</div>
   <div class="tc-out" id="tc-sum-o"></div>
   <h3 class="tc-h">Time between</h3>
   <div class="list fields">${f("tc-a", "From", "21:40", "")}${f("tc-b", "To", "01:15", "")}</div>
   <div class="tc-out" id="tc-ab-o"></div>
   <h3 class="tc-h">Decimal hours and hours:minutes</h3>
   <div class="list fields">${f("tc-dec", "Hours", "2.75 or 2:45", "")}</div>
   <div class="tc-out" id="tc-dec-o"></div>
   <h3 class="tc-h">Time zones</h3>
   <div class="list fields">${f("tc-tz", "Time", "14:30", "")}
    <div class="field"><label for="tc-tz1">From</label><div class="ctl"><select id="tc-tz1">${opt(0)}</select></div></div>
    <div class="field"><label for="tc-tz2">To</label><div class="ctl"><select id="tc-tz2">${opt(1)}</select></div></div></div>
   <div class="tc-out" id="tc-tz-o"></div>
  </div>
  <h2 class="group-h">Fuel</h2>
  <div class="card tc-card">
   <h3 class="tc-h">Block fuel</h3>
   <div class="list fields">${f("fc-trip", "Trip", "4800", "kg")}${f("fc-cont", "Contingency", "5", "% of trip", P.cont ?? "5")}${f("fc-alt", "Alternate", "1600", "kg")}${f("fc-res", "Final reserve", "1100", "kg", P.res ?? "")}${f("fc-ext", "Extra", "0", "kg")}${f("fc-taxi", "Taxi", "200", "kg", P.taxi ?? "200")}</div>
   <div class="tc-out" id="fc-out"></div>
   <h3 class="tc-h">Uplift</h3>
   <div class="list fields">${f("fc-need", "Block fuel needed", "from above", "kg")}${f("fc-fob", "Fuel on board now", "2300", "kg")}${f("fc-dens", "Density", "0.80", "kg/L", P.dens ?? "0.80")}</div>
   <div class="tc-out" id="fc-up"></div>
   <h3 class="tc-h">Convert</h3>
   <div class="list fields">${f("fc-q", "Amount", "1000", "")}
    <div class="field"><label for="fc-qu">Unit</label><div class="ctl"><select id="fc-qu"><option value="kg">kg</option><option value="lb">lb</option><option value="l">litres</option><option value="usg">US gallons</option></select></div></div></div>
   <div class="tc-out" id="fc-cv"></div>
   <p class="foot tc-foot">Quick arithmetic only, using the density above for litres and gallons. Use your OFP and your airline's fuel policy for the real figures.</p>
  </div>
  <h2 class="group-h">Fuel and CO₂ estimates</h2>
  <div class="card tc-card">
   <div class="list fields"><div class="field"><label for="fc-type">Aircraft</label><div class="ctl"><select id="fc-type">${[...new Set(TYPES.map(t => t[1]))].map(n => `<option${n === T.name ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>
   ${f("fc-burn", "Burn per block hour", String(T.burn), "kg", T.own ? String(T.burn) : "")}</div>
   <p class="foot tc-foot">Used for the fuel and CO₂ estimates on your flights, the Roster tab and the Logbook. Typical figure: ${num(TYPES.find(t => t[1] === T.name)[2])} kg. Leave it empty to use that. CO₂ is 3.16 kg for each kg of jet fuel.</p>
  </div>`;
}
const val = id => { const e = $(id); return e ? e.value.trim() : ""; };
const n = id => { const v = parseFloat(val(id).replace(/,/g, "")); return Number.isFinite(v) ? v : null; };
function calc(){
  const out = (id, h) => { const e = $(id); if (e) e.innerHTML = h; };
  // Hours
  const s = sumTimes(val("tc-sum")); out("tc-sum-o", val("tc-sum") ? (s == null ? `<span class="tc-bad">Write times like 2:35 + 1:50</span>` : `<b>${fmtHM(s)}</b><span>${num(s / 60, 2)} hours</span>`) : "");
  const a = H2M(val("tc-a")), b = H2M(val("tc-b"));
  if (a != null && b != null){ let d = b - a; const next = d < 0; if (next) d += 1440; out("tc-ab-o", `<b>${fmtHM(d)}</b><span>${num(d / 60, 2)} hours${next ? ", past midnight" : ""}</span>`); } else out("tc-ab-o", "");
  const dv = val("tc-dec");
  if (dv){ const hm = H2M(dv); if (hm != null && /[:h]/.test(dv)) out("tc-dec-o", `<b>${num(hm / 60, 2)}</b><span>decimal hours</span>`);
    else if (/^\d+(\.\d+)?$/.test(dv)) out("tc-dec-o", `<b>${fmtHM(+dv * 60)}</b><span>hours:minutes</span>`); else out("tc-dec-o", `<span class="tc-bad">Write 2.75 or 2:45</span>`); } else out("tc-dec-o", "");
  const tz = H2M(val("tc-tz"));
  if (tz != null){ const o1 = +val("tc-tz1"), o2 = +val("tc-tz2"); let m = tz - o1 + o2, day = ""; if (m < 0){ m += 1440; day = ", the day before"; } else if (m >= 1440){ m -= 1440; day = ", the next day"; }
    out("tc-tz-o", `<b>${fmtHM(m)}</b><span>${esc($("tc-tz2").selectedOptions[0].textContent)}${day}</span>`); } else out("tc-tz-o", "");
  // Block fuel
  const trip = n("fc-trip");
  if (trip != null){
    const cont = trip * (n("fc-cont") ?? 0) / 100, alt = n("fc-alt") || 0, res = n("fc-res") || 0, ext = n("fc-ext") || 0, taxi = n("fc-taxi") || 0;
    const tof = trip + cont + alt + res + ext, blk = tof + taxi;
    out("fc-out", `<div class="tc-kv"><span>Contingency</span><b>${num(Math.round(cont))} kg</b></div><div class="tc-kv"><span>Take-off fuel</span><b>${num(Math.round(tof))} kg</b></div><div class="tc-kv tc-tot"><span>Block fuel</span><b>${num(Math.round(blk))} kg</b></div>`);
    const need = $("fc-need"); if (need && (!need.value || need.dataset.auto === "1")){ need.value = String(Math.round(blk)); need.dataset.auto = "1"; }
  } else out("fc-out", "");
  const need = n("fc-need"), fob = n("fc-fob"), dens = n("fc-dens") || 0.8;
  if (need != null && fob != null){ const up = need - fob;
    out("fc-up", up <= 0 ? `<div class="tc-kv"><span>Uplift</span><b>none: ${num(Math.round(-up))} kg more than needed</b></div>` :
      `<div class="tc-kv tc-tot"><span>Uplift</span><b>${num(Math.round(up))} kg</b></div><div class="tc-kv"><span>In litres</span><b>${num(Math.round(up / dens))} L</b></div><div class="tc-kv"><span>In US gallons</span><b>${num(Math.round(up / dens / 3.78541))} USG</b></div><div class="tc-kv"><span>In pounds</span><b>${num(Math.round(up * 2.20462))} lb</b></div>`);
  } else out("fc-up", "");
  const q = n("fc-q"), u = val("fc-qu");
  if (q != null){ const kg = u === "kg" ? q : u === "lb" ? q / 2.20462 : u === "l" ? q * dens : q * 3.78541 * dens;
    out("fc-cv", [["kg", kg], ["lb", kg * 2.20462], ["litres", kg / dens], ["US gallons", kg / dens / 3.78541]].filter(([k]) => !(k === "kg" && u === "kg") && !(k === "lb" && u === "lb") && !(k === "litres" && u === "l") && !(k === "US gallons" && u === "usg"))
      .map(([k, v]) => `<div class="tc-kv"><span>${k}</span><b>${num(Math.round(v))}</b></div>`).join(""));
  } else out("fc-cv", "");
}
function saveFuelPrefs(ev){
  const P = prefs(), id = ev.target.id;
  if (id === "fc-need") ev.target.dataset.auto = "0";
  if (["fc-cont", "fc-res", "fc-taxi", "fc-dens"].includes(id)) P[id.slice(3)] = ev.target.value.trim();
  if (id === "fc-type"){ P.type = ev.target.value; const T = typeOf(P.type); $("fc-burn").value = T.own ? String(T.burn) : ""; $("fc-burn").placeholder = String(T.burn); }
  if (id === "fc-burn"){ const t = val("fc-type"); P.burn = P.burn || {}; const v = parseFloat(ev.target.value); if (v > 0) P.burn[t] = Math.round(v); else delete P.burn[t]; }
  try { localStorage.setItem(KEY, JSON.stringify(P)); } catch(e){}
  if (id === "fc-type" || id === "fc-burn"){ month(window.__roster && window.__roster.month ? window.__roster.month() : null); logbook(); }
}
function renderTools(){
  const box = $("tools-body"); if (!box || box.dataset.ready) return;
  box.innerHTML = calcHTML(); box.dataset.ready = "1";
  box.addEventListener("input", ev => { if (ev.target.id === "fc-need") ev.target.dataset.auto = "0"; calc(); });
  box.addEventListener("change", ev => { saveFuelPrefs(ev); calc(); });
  calc();
}
function start(){
  renderTools(); logbook();
  addEventListener("hashchange", () => { if (location.hash === "#logbook") logbook(); if (location.hash === "#tools") renderTools(); });
  addEventListener("storage", e => { if (e.key === "cv-logbook") logbook(); });
}
// Only the iPhone test copy has fuel, CO2 and the month and logbook totals for now (FULL); everywhere else the flight card shows just the Distance row.
if (FULL){ if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start(); }
window.__fcalc = FULL ? {nm, sector, sum, cardHTML, month, logbook, sumTimes, typeOf} : {nm, sector, cardHTML, month: () => {}, logbook: () => {}};
})();
