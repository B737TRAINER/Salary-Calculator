// CrewVault — NOTAMs for a sector, from the flight's details on the Roster.
// From the FAA NOTAM API through CrewVault's relay (cached 15 minutes). Departure, destination and one alternate
// (the nearest big airport to the destination unless you pick another). Only NOTAMs in force around your times are
// shown, the important ones first, each with a one-line summary above the NOTAM itself. For awareness only.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const RELAY = "https://roster-relay.sanjay7dudi.workers.dev/notam";
const ALT_KEY = "cv-notam-alt"; // {"DEL-DXB": "SHJ"}: the alternate you picked for a route
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const two = n => String(n).padStart(2, "0");
const z = t => { const d = new Date(t); return `${two(d.getUTCHours())}${two(d.getUTCMinutes())}Z`; };
const zd = t => { const d = new Date(t); return `${d.getUTCDate()} ${d.toLocaleString("en-GB", {month: "short", timeZone: "UTC"})} ${z(t)}`; };
const H = 36e5;

// ---------- What a NOTAM is about: the ICAO Q-code (subject: letters 2-3, condition: letters 4-5) ----------
const SUBJ = {MR: "Runway", MX: "Taxiway", MA: "Movement area", MN: "Apron", MP: "Aircraft stands", MD: "Declared distances", MS: "Stopway", MT: "Threshold",
  MB: "Bearing strength", MK: "Parking area", MW: "Runway strength", FA: "Aerodrome", FU: "Fuel", FF: "Fire and rescue", FH: "Helicopter landing area",
  IC: "ILS", ID: "ILS DME", IG: "Glide path", IL: "Localizer", IM: "Middle marker", IO: "Outer marker", IS: "ILS Cat I", IT: "ILS Cat II", IU: "ILS Cat III",
  IW: "MLS", IX: "Outer locator", IY: "Middle locator", NA: "All radio navaids", NB: "NDB", ND: "DME", NV: "VOR", NN: "TACAN", NT: "VORTAC", NL: "Locator", NM: "VOR/DME",
  GA: "GNSS approaches", GW: "GNSS", LA: "Approach lighting", LB: "Aerodrome beacon", LC: "Runway centre line lights", LD: "Landing direction indicator",
  LE: "Runway edge lights", LF: "Sequenced flashing lights", LH: "High intensity runway lights", LI: "Runway end identifier lights", LJ: "Runway alignment lights",
  LK: "Cat II approach lights", LL: "Low intensity runway lights", LM: "Medium intensity runway lights", LP: "PAPI", LR: "Landing area lighting", LS: "Stopway lights",
  LT: "Threshold lights", LV: "VASIS", LX: "Taxiway centre line lights", LY: "Taxiway edge lights", LZ: "Touchdown zone lights",
  PA: "STAR", PD: "SID", PI: "Instrument approach", PU: "Missed approach", PH: "Holding", PF: "Flow control", PM: "Operating minima", PO: "Obstacle clearance altitude",
  PT: "Transition altitude", PK: "VFR approach", SA: "ATIS", ST: "Tower", SP: "Approach control", SE: "Flight information service", SF: "Aerodrome flight information",
  SC: "Area control", SV: "VOLMET", CA: "Air/ground radio", CS: "SSR", CR: "Surveillance radar", CE: "En route radar", CP: "PAR", CL: "SELCAL",
  OB: "Obstacle", OL: "Obstacle lights", WB: "Aerobatics", WE: "Exercises", WM: "Missile, gun or rocket firing", WU: "Unmanned aircraft", WP: "Parachuting", WL: "Laser",
  RA: "Airspace reservation", RD: "Danger area", RP: "Prohibited area", RR: "Restricted area", RT: "Temporary restricted area", AC: "Control zone", AT: "Terminal area"};
const COND = {LC: "closed", AS: "unserviceable", AU: "not available", AW: "withdrawn", AH: "hours changed", AK: "back to normal", AL: "operating with limits",
  AO: "operational", CH: "changed", CS: "installed", CM: "displaced", CN: "cancelled", LT: "limited", LP: "prohibited", LI: "closed to IFR", LV: "closed to VFR",
  LN: "closed at night", LH: "not for heavier aircraft", LW: "will take place", LX: "caution advised", LS: "may be interrupted", LR: "restricted",
  LL: "usable length reduced", CE: "erected", CL: "lights out", CT: "on test, do not use", HW: "work in progress", HX: "birds", HV: "work completed", CC: "completed", CD: "deactivated", CA: "activated", LB: "reserved for based aircraft"};
const ILS = /^(IC|ID|IG|IL|IS|IT|IU|IW)$/, NAV = /^(NA|NB|ND|NV|NN|NT|NL|NM|GA|GW)$/;

// red: could stop or change the flight; amber: worth reading; grey: folded away
function level(x){
  const q = /^Q[A-Z]{4}$/.test(x.q) ? x.q : "", s = q.slice(1, 3), c = q.slice(3, 5), t = x.txt.toUpperCase();
  if (/^(AK|AO|HV|CC)$/.test(c)) return 2;
  if (s === "MR" || s === "MD" || s === "FU" || ILS.test(s)) return 0;
  if (s === "FA" && /^(LC|AH|LT|LN|LI)$/.test(c)) return 0;
  if (NAV.test(s) && /^(AS|AU|AW|LC)$/.test(c)) return 0;
  if (/\bRWY\b[^.]*\b(CLSD|CLOSED)\b|\bAD\s+CLSD\b|\bILS\b[^.]*\b(U\/S|UNSERVICEABLE|NOT AVBL)\b|\b(TORA|TODA|ASDA|LDA)\b|\bFUEL\b[^.]*\b(NOT AVBL|UNAVBL|NIL)\b/.test(t)) return 0;
  if (s[0] === "O" || s[0] === "W" || s[0] === "R") return 2; // obstacles, warnings, airspace: folded away
  if (/^(MX|MA|MN|MP|MT|MS|FF|PA|PD|PI|PU|PH|PM|PF|SA|ST|SP)$/.test(s) || s[0] === "L" || NAV.test(s) || /^(HW|HX)$/.test(c)) return 1;
  if (/\bBIRD|\bWIP\b|\bTWY\b[^.]*\bCLSD\b|\bSID\b|\bSTAR\b|\bLGT\b|\bPAPI\b/.test(t)) return 1;
  return 2;
}
// "Runway 10/28 closed" from the Q-code, with the runway, taxiway or navaid named in the text
function summary(x){
  const q = /^Q[A-Z]{4}$/.test(x.q) ? x.q : "", s = SUBJ[q.slice(1, 3)], c = COND[q.slice(3, 5)], t = x.txt.toUpperCase();
  const rwy = (t.match(/\bRWY\s?(\d{2}[LRC]?(?:\/\d{2}[LRC]?)?)/) || [])[1], twy = (t.match(/\bTWY\s?([A-Z]{1,2}\d{0,2}(?:\s?(?:,|AND)\s?[A-Z]{1,2}\d{0,2})*)/) || [])[1];
  let what = s || "";
  if (rwy && /^(Runway|ILS|ILS DME|Glide path|Localizer|ILS Cat I|ILS Cat II|ILS Cat III|Threshold|Declared distances|Instrument approach|Runway edge lights|Runway centre line lights|Approach lighting|PAPI|Touchdown zone lights)/.test(what)) what += " " + rwy;
  else if (twy && what === "Taxiway") what += " " + twy.replace(/\s+/g, " ");
  if (!what){ // no Q-code: the start of the text
    const f = x.txt.replace(/\s+/g, " ").trim(); return f.length > 70 ? f.slice(0, 68).replace(/\s\S*$/, "") + "…" : f; }
  return c ? `${what} ${c}` : what;
}
// In force at any time between a and b (a permanent NOTAM or one with no start counts as in force)
const inForce = (x, a, b) => (x.from == null || x.from <= b) && (x.to == null || x.to >= a);
const until = x => x.to == null ? "Permanent" : `Until ${zd(x.to)}${x.est ? " (estimated)" : ""}`;
const since = x => x.from && x.from > Date.now() ? `From ${zd(x.from)} · ` : "";

// ---------- Airports and the alternate ----------
const W = () => window.__cvWx || {};
function altFor(D, A){
  const w = W(); if (!w.pick) return {list: [], alt: null};
  const list = w.pick(D, A).alts.map(o => o.a).filter(a => a.icao).slice(0, 4);
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(ALT_KEY) || "{}"); } catch(e){}
  const k = `${D.iata}-${A.iata}`, s = saved[k] && w.AP[saved[k]];
  if (s && s.icao && !list.includes(s)) list.push(s);
  return {list, alt: s && s.icao ? s : list[0] || null};
}
function saveAlt(D, A, a){
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(ALT_KEY) || "{}"); } catch(e){}
  saved[`${D.iata}-${A.iata}`] = a.iata; try { localStorage.setItem(ALT_KEY, JSON.stringify(saved)); } catch(e){}
}

// ---------- The sheet ----------
let sheet = null, scrim = null, cur = null;
function build(){
  if (sheet) return;
  scrim = document.createElement("div"); scrim.className = "scrim"; scrim.hidden = true; scrim.addEventListener("click", close);
  sheet = document.createElement("section"); sheet.className = "sheet wx-sheet nt-sheet"; sheet.hidden = true;
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "nt-t");
  sheet.innerHTML = `<div class="sheet-head"><div class="grabber" aria-hidden="true"></div><button type="button" class="pill" id="nt-r">Refresh</button><h2 id="nt-t">NOTAMs</h2><button type="button" class="pill" id="nt-x">Done</button></div><div class="sheet-body" id="nt-body"></div>`;
  document.body.append(scrim, sheet);
  $("nt-x").addEventListener("click", close); $("nt-r").addEventListener("click", () => load(true));
  sheet.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  sheet.addEventListener("click", e => {
    const b = e.target.closest("[data-alt]"); if (!b || !cur) return;
    const a = W().AP[b.dataset.alt]; if (!a) return;
    cur.alt = a; saveAlt(cur.D, cur.A, a); load(false);
  });
  sheet.addEventListener("submit", e => { e.preventDefault(); if (!cur) return;
    const i = $("nt-add-in"), v = i.value.trim().toUpperCase(), w = W(), a = w.AP[v] || Object.values(w.AP || {}).find(x => x.icao === v);
    if (!a || !a.icao){ $("nt-add-m").textContent = "That airport isn't in CrewVault's list. Try its 3-letter or 4-letter code."; return; }
    if (!cur.alts.includes(a)) cur.alts.push(a); cur.alt = a; saveAlt(cur.D, cur.A, a); i.value = ""; load(false); });
}
function close(){ if (!sheet || sheet.hidden) return; sheet.classList.remove("on"); scrim.classList.remove("on"); setTimeout(() => { sheet.hidden = true; scrim.hidden = true; }, 420); document.body.style.overflow = ""; }
function open(e){
  const w = W(), st = String(e.route || "").split(/[–-]/), D = w.AP && w.AP[st[0]], A = w.AP && w.AP[st[st.length - 1]];
  build();
  if (!D || !A || !D.icao || !A.icao){ cur = null; $("nt-t").textContent = "NOTAMs"; $("nt-body").innerHTML = `<p class="wx-msg">NOTAMs aren't available for ${esc(e.route || "this duty")}: CrewVault doesn't know one of these airports yet.</p>`; }
  else {
    const dep = e.start ? +new Date(e.start) : Date.now(), arr = e.arr ? +new Date(e.arr) : dep + (e.mins || 120) * 6e4, al = altFor(D, A);
    cur = {e, D, A, dep, arr, alts: al.list, alt: al.alt, data: {}, at: 0, err: "", miss: []};
    $("nt-t").textContent = "NOTAMs";
  }
  scrim.hidden = false; sheet.hidden = false; requestAnimationFrame(() => { scrim.classList.add("on"); sheet.classList.add("on"); });
  document.body.style.overflow = "hidden"; if (cur) load(false);
}
async function load(force){
  if (!cur) return;
  const ids = [cur.D.icao, cur.A.icao, cur.alt && cur.alt.icao].filter(Boolean), need = force ? ids : ids.filter(id => !cur.data[id]);
  if (!need.length){ render(false); return; }
  render(true);
  try {
    const r = await fetch(RELAY + "?ids=" + need.join(",") + (force ? "&t=" + Date.now() : ""), {cache: force ? "no-store" : "default"});
    const j = await r.json().catch(() => ({}));
    if (!r.ok){ const er = new Error(j.error || "NOTAMs couldn't be loaded. Try again in a minute."); er.soon = j.setup === false; throw er; }
    Object.assign(cur.data, j.ap || {}); cur.at = j.at || Date.now(); cur.miss = j.miss || []; cur.err = ""; cur.soon = false;
  } catch(err){ cur.err = err.message === "Failed to fetch" ? "No internet connection. Try again when you're online." : err.message; cur.soon = !!err.soon; }
  render(false);
}
function item(x){
  const lv = level(x), dot = ["nt-r", "nt-a", "nt-g"][lv];
  return `<details class="nt-it ${dot}"${lv === 0 ? " open" : ""}><summary><span class="nt-dot" aria-hidden="true"></span><span class="nt-s"><b>${esc(summary(x))}</b><small>${esc(since(x) + until(x))}${x.sched ? " · " + esc(x.sched) : ""}</small></span></summary>
    <pre class="nt-txt">${esc(x.txt)}</pre><p class="nt-meta">${esc(x.n || "")}${x.q ? " · " + esc(x.q) : ""}${x.lo || x.hi ? ` · ${esc(x.lo || "000")}–${esc(x.hi || "999")}` : ""}</p></details>`;
}
function airport(role, a, from, to, note, extra){
  const list = cur.data[a.icao];
  const head = `<h3 class="wx-sec">${esc(role)}</h3><div class="nt-ap"><div class="nt-h"><b>${esc(a.iata)}</b><span>${esc(a.icao)} · ${esc(note)}</span></div>${extra || ""}`;
  if (!list) return head + `<p class="wx-msg">${cur.miss.includes(a.icao) ? "Couldn't load this airport's NOTAMs. Tap Refresh to try again." : "Loading…"}</p></div>`;
  const L = list.filter(x => inForce(x, from, to)).map(x => ({x, lv: level(x)}));
  const red = L.filter(o => o.lv === 0), amb = L.filter(o => o.lv === 1), grey = L.filter(o => o.lv === 2);
  const count = `<p class="nt-count">${red.length ? `<span class="nt-pill nt-pr">${red.length} important</span>` : `<span class="nt-pill nt-pg">Nothing important</span>`}${amb.length ? `<span class="nt-pill nt-pa">${amb.length} to read</span>` : ""}<span class="nt-of">${L.length} in force of ${list.length}</span></p>`;
  return head + count + red.map(o => item(o.x)).join("") + amb.map(o => item(o.x)).join("")
    + (grey.length ? `<details class="nt-more"><summary>${grey.length} more: obstacles, airspace and other notices</summary>${grey.map(o => item(o.x)).join("")}</details>` : "") + `</div>`;
}
function render(loading){
  const c = cur, b = $("nt-body"); if (!c) return;
  if (c.soon){ b.innerHTML = `<div class="nt-soon"><b>Coming soon</b><p>NOTAMs for your departure, destination and alternate are being set up. Until then, check your airline's briefing package.</p></div>`; return; }
  const chips = c.alts.length ? `<div class="nt-alts" role="group" aria-label="Choose the alternate">${c.alts.map(a => `<button type="button" class="nt-chip${a === c.alt ? " on" : ""}" data-alt="${esc(a.iata)}" aria-pressed="${a === c.alt}">${esc(a.iata)}</button>`).join("")}</div>
    <form class="wx-add nt-add"><div><input id="nt-add-in" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Another alternate, e.g. SHJ" aria-label="Another alternate"><button type="submit" class="btn-tinted">Use</button></div><p class="wx-note" id="nt-add-m"></p></form>` : "";
  b.innerHTML = `<div class="wx-top"><div><b>${esc(c.e.name || "")} ${esc(c.D.iata)} → ${esc(c.A.iata)}</b><span>Departure ${zd(c.dep)} · landing ${zd(c.arr)}</span></div></div>
    ${c.err ? `<p class="wx-err">${esc(c.err)}</p>` : ""}${loading && c.at ? `<p class="wx-msg">Refreshing…</p>` : ""}
    <p class="wx-note nt-intro">Only NOTAMs in force around your times. Red could stop or change the flight, amber is worth reading, the rest are folded away.</p>
    ${airport("Departure", c.D, c.dep - H, c.dep + H, `ETD ${z(c.dep)} ±1 h`)}
    ${airport("Destination", c.A, c.arr - H, c.arr + H, `ETA ${z(c.arr)} ±1 h`)}
    ${c.alt ? airport("Alternate", c.alt, c.arr, c.arr + 2 * H, `ETA ${z(c.arr)} to +2 h`, chips) : ""}
    <p class="wx-foot">For awareness only: always check your airline's briefing package. NOTAMs from the FAA NOTAM System${c.at ? `, fetched ${z(c.at)}` : ""}. Times are UTC. The summaries are CrewVault's own reading of each NOTAM's code; the NOTAM text is what counts.</p>`;
}
window.__cvNotam = {open, level, summary, inForce};
})();
