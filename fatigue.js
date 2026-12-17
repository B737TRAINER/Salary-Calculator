// CrewVault — Fatigue: CrewVault's own guide from the roster saved on this phone (not a medical tool, not the
// operator's fatigue risk system). For each duty: a fatigue level with its reasons, a sleep plan before it, and the
// hours awake at the last landing. Uses the duties worked out by fdtl.js. Everything stays on this phone.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const H = 36e5, MIN = 6e4, KEY = "cv-fatigue";
const pad = n => String(n).padStart(2, "0");
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const hm = m => { m = Math.max(0, Math.round(m)); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
const hrs = m => { const h = Math.round(m / 30) / 2; return `${h % 1 ? h.toFixed(1) : h} h`; };
const dd = d => d.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"});
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const at = (d, h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
const round5 = d => new Date(Math.round(d / (5 * MIN)) * 5 * MIN);

// Your times: travel to the airport, getting ready, usual bedtime and wake-up.
const DEF = {drive: 45, ready: 45, bed: "23:00", wake: "07:00"};
function prefs(){
  let p = {}; try { p = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch(e){}
  const n = (v, d) => v !== "" && v != null && Number.isFinite(+v) ? Math.max(0, Math.min(240, Math.round(+v))) : d;
  const t = (v, d) => /^\d{1,2}:\d{2}$/.test(v || "") ? v : d;
  return {drive: n(p.drive, DEF.drive), ready: n(p.ready, DEF.ready), bed: t(p.bed, DEF.bed), wake: t(p.wake, DEF.wake),
    remind: p.remind === true || p.remind === "1", family: !(p.family === false || p.family === "0")};
}
const hmOf = s => s.split(":").map(Number);

// ---- 1. Fatigue level for one duty (0 to 10), the same score as the monthly statement ----
function score(d, restBefore){
  const r = [], rh = d.start.getHours() + d.start.getMinutes() / 60;
  let p = 0;
  if (rh < 6 && rh >= 2){ p += rh < 5 ? 3 : 2; r.push("early"); }
  const w0 = at(d.start, 2), w1 = new Date(+w0 + 4 * H), w2 = new Date(+w0 + 24 * H), w3 = new Date(+w2 + 4 * H);
  const ov = (x, y) => Math.max(0, Math.min(+d.end, +y) - Math.max(+d.start, +x));
  if (ov(w0, w1) + ov(w2, w3) >= 30 * MIN){ p += 2; r.push("wocl"); }
  if (d.end.getDate() !== d.start.getDate() || d.end.getHours() >= 23){ p += 1; r.push("late"); }
  if (d.len > 600){ p += 2; r.push("long"); } else if (d.len > 480){ p += 1; r.push("long"); }
  if (d.sectors >= 6){ p += 2; r.push("sectors"); } else if (d.sectors >= 4){ p += 1; r.push("sectors"); }
  if (restBefore != null){ if (restBefore.short){ p += 3; r.push("rest"); } else if (restBefore.mins < 12 * 60){ p += 1; r.push("rest"); } }
  return {p: Math.min(10, p), r};
}
const LEVEL = p => p >= 7 ? {k: "high", t: "High"} : p >= 4 ? {k: "mod", t: "Moderate"} : {k: "low", t: "Low"};
function reasons(d, f){
  const r = d.restBefore, out = [];
  if (f.r.includes("early")) out.push(`report ${clock(d.start)}`);
  if (f.r.includes("wocl")) out.push("flying 02:00-06:00");
  if (f.r.includes("late")) out.push(`ends ${clock(d.end)}`);
  if (f.r.includes("long")) out.push(`${hm(d.len)} duty`);
  if (f.r.includes("sectors")) out.push(`${d.sectors} sectors`);
  if (f.r.includes("rest") && r) out.push(`rest ${hm(r.mins)}`);
  return out;
}

// ---- 2. Sleep plan before a duty, and recovery after one that ends in the night ----
// Wake-up = report - travel - getting ready. The main sleep aims at 8 hours ending then, starting no earlier than
// you can be home and settled after the duty before. A nap is suggested before early and night duties.
function plan(d, prevEnd, prevWake){
  const P = prefs(), out = {}, wake = round5(new Date(+d.start - (P.drive + P.ready) * MIN));
  out.wake = wake; out.leave = round5(new Date(+d.start - P.drive * MIN));
  const settled = prevEnd ? new Date(+prevEnd + (P.drive + 30) * MIN) : null; // home and wound down
  const [bh, bm] = hmOf(P.bed), [wh, wm] = hmOf(P.wake), wakeH = wake.getHours() + wake.getMinutes() / 60;
  const usualWake = wh + wm / 60;
  if (wakeH >= 2 && wakeH < usualWake + 3){ // morning duty: the main sleep is the night before
    let s = new Date(+wake - 8 * H);
    if (settled && s < settled) s = round5(settled);
    out.sleep = {from: s, to: wake, mins: (wake - s) / MIN};
    const usualBed = at(new Date(+wake - 12 * H), bh, bm); if (usualBed > wake) usualBed.setDate(usualBed.getDate() - 1);
    if (s < usualBed - 30 * MIN){ // earlier than usual
      const nd = new Date(+s - 8 * H), n0 = at(nd, 13, 30);
      if (!settled || n0 > settled) out.nap = {from: n0, to: new Date(+n0 + 40 * MIN), why: "if you can't fall asleep that early"};
    }
  } else { // afternoon, evening or night duty: a normal night, then a longer nap before going
    let w0 = at(wake, wh, wm); if (w0 > wake) w0.setDate(w0.getDate() - 1);
    let s = at(new Date(+w0 - 12 * H), bh, bm); if (s > w0) s.setDate(s.getDate() - 1);
    if (settled && s < settled) s = round5(settled);
    if (w0 > s) out.sleep = {from: s, to: w0, mins: (w0 - s) / MIN, usual: true};
    out.dayWake = w0;
    const evening = wakeH >= 14 || d.night; // the duty runs into the evening or night
    if (evening){
      const end = new Date(+wake - 60 * MIN), start = new Date(Math.max(+end - 90 * MIN, +at(end, 13, 30)));
      if (end - start >= 30 * MIN && start > w0) out.nap = {from: round5(start), to: round5(end), why: "before a long evening or night duty"};
    }
  }
  // Recovery after a duty that ends between 00:00 and 08:00
  const eh = d.end.getHours();
  if (eh < 8 && d.end - d.start > 2 * H){
    const home = round5(new Date(+d.end + (P.drive + 30) * MIN));
    out.after = {from: home, to: new Date(+home + 4 * H), bed: at(home, bh, bm)};
  }
  // ---- 3. Hours awake at the last landing ----
  const lastLanding = d.fdpEnd || d.end;
  // With no sleep possible since the duty before, you have been up since you woke for that one.
  const woke = out.sleep && !out.sleep.usual ? wake : !out.sleep && prevWake ? prevWake : out.dayWake || wake;
  out.awake = (lastLanding - woke) / MIN;
  if (out.nap && out.nap.from > woke && out.nap.to < lastLanding) out.sinceNap = (lastLanding - out.nap.to) / MIN;
  out.lastLanding = lastLanding; out.woke = woke;
  // What counts for alertness: time since waking, or since the nap plus 2 hours when there is one
  out.eff = out.sinceNap != null ? Math.min(out.awake, out.sinceNap + 2 * 60) : out.awake;
  // ---- Light: when bright light helps and when darkness does ----
  const L = [];
  if (out.sleep && !out.sleep.usual) L.push("Dim the lights an hour before lights out, then bright light as soon as you get up");
  if (out.nap) L.push("Keep the room dark and cool for the nap");
  if (d.nightCore || d.night) L.push("Bright cockpit lighting between 02:00 and 06:00 helps, where it's practical");
  if (out.after) L.push("Sunglasses on the way home and a fully dark room, then daylight once you're up");
  out.light = L;
  return out;
}

const dayN = d => Math.round(+at(d, 12) / 864e5);
const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");
// All duties with their level and plan.
function all(){
  let saved = []; try { saved = window.__roster && window.__roster.saved ? window.__roster.saved() : []; } catch(e){}
  if (!window.__fdtl) return [];
  const E = window.__fdtl.engine(saved), D = E.D;
  D.forEach((d, i) => { d.fat = score(d, d.restBefore); d.lvl = LEVEL(d.fat.p); d.plan = plan(d, i ? D[i - 1].end : null, i ? D[i - 1].plan.woke : null); d.why = reasons(d, d.fat);
    // A long time awake at the last landing (counting any nap) raises the level
    const aw = d.plan.eff;
    if (aw > 16 * 60){ d.fat = {p: Math.min(10, d.fat.p + (aw > 18 * 60 ? 3 : 2)), r: d.fat.r.concat("awake")}; d.lvl = LEVEL(d.fat.p); d.why.push(`about ${hrs(d.plan.awake)} awake at landing`); }
    // Runs across days: early starts in a row, night duties in a row, a late finish followed by an early start
    const pr = i ? D[i - 1] : null, rh = d.start.getHours() + d.start.getMinutes() / 60, early = d.flying && rh >= 2 && rh < 6;
    const nextDay = pr && dayN(d.start) - dayN(pr.start) <= 1;
    d.earlyRun = early ? (nextDay && pr.earlyRun ? pr.earlyRun + 1 : 1) : 0;
    d.nightRun = d.flying && d.nightCore ? (pr && pr.nightRun && d.start - pr.end < 36 * H ? pr.nightRun + 1 : 1) : 0;
    const peh = pr ? pr.end.getHours() : 12, lateEnd = pr && (peh >= 22 || peh < 4);
    d.runs = [];
    if (d.earlyRun >= 3) d.runs.push(`${ord(d.earlyRun)} early start in a row`);
    if (d.nightRun >= 2) d.runs.push(`${ord(d.nightRun)} duty in a row over 02:00-05:00`);
    if (lateEnd && d.flying && rh < 7 && d.start - pr.end < 18 * H) d.runs.push(`early start after a ${clock(pr.end)} finish`);
    if (d.runs.length){ d.fat = {p: Math.min(10, d.fat.p + d.runs.length), r: d.fat.r.concat("run")}; d.lvl = LEVEL(d.fat.p); d.why.push(...d.runs); }
  });
  return D;
}
const chip = d => `<span class="fat-chip fat-${d.lvl.k}">${d.lvl.t}</span>`;
function planHTML(d){
  const p = d.plan, rows = [];
  const row = (t, v, n) => `<div class="fat-row"><span>${t}</span><b>${v}</b></div>${n ? `<small class="fat-n">${n}</small>` : ""}`;
  const nap = p.nap ? row("Nap", `${clock(p.nap.from)}–${clock(p.nap.to)}`, p.nap.why) : "";
  if (nap && p.sleep && p.nap.from < p.sleep.from) rows.push(nap); // the nap comes first in time
  if (p.sleep) rows.push(row(p.sleep.usual ? "Night before" : "Sleep", `${clock(p.sleep.from)}–${clock(p.sleep.to)}`, p.sleep.usual ? `${hrs(p.sleep.mins)}, your usual night` : p.sleep.mins < 7 * 60 ? `Only ${hrs(p.sleep.mins)} possible after the duty before` : `${hrs(p.sleep.mins)}: lights out by ${clock(p.sleep.from)}`));

  if (nap && !(p.sleep && p.nap.from < p.sleep.from)) rows.push(nap);
  rows.push(row(p.sleep && !p.sleep.usual ? "Wake up" : "Start getting ready", clock(p.wake), `leave ${clock(p.leave)} for report ${clock(d.start)}`));
  const aw = p.awake, ef = p.eff, lvl = ef > 18 * 60 ? "high" : ef > 16 * 60 || aw > 16 * 60 ? "mod" : "low";
  rows.push(row("Awake at last landing", `<span class="fat-chip fat-${lvl}">about ${hrs(aw)}</span>`, `landing ${clock(p.lastLanding)}${p.sinceNap != null ? `; ${hrs(p.sinceNap)} after the nap` : ""}${ef > 16 * 60 ? ". Over 16 hours awake: alertness drops fast" : aw > 16 * 60 && p.sinceNap != null ? ". The nap matters on this one" : ""}`));
  if (p.after) rows.push(row("After the duty", `sleep ${clock(p.after.from)}–${clock(p.after.to)}`, `then stay up and go to bed near ${clock(p.after.bed)} to get back to normal`));
  if (p.light && p.light.length) rows.push(`<div class="fat-row"><span>Light</span><b></b></div><small class="fat-n">${esc(p.light.join(". "))}.</small>`);
  return rows.join("");
}
// The block on a flight's card: the duty it belongs to.
function cardHTML(e){
  const t = +new Date(e.start || e.date), d = all().find(x => x.items.some(i => +i.start === t));
  if (!d) return "";
  // Folded: a "Fatigue  Low/Moderate/High" row next to Training; tap it for the sleep plan.
  return `<details class="fat-fold"><summary class="fd-row fat-sum"><span>Fatigue</span><b>${chip(d)}<span class="chev" aria-hidden="true"></span></b></summary><div class="fat-card">
    ${d.why.length ? `<small class="fat-n">${esc(d.why.join(", "))}</small>` : `<small class="fat-n">No early start, night flying, long day or short rest.</small>`}
    ${planHTML(d)}<small class="fat-n fat-guide">CrewVault's own guide, not a medical tool. Your times are on the FDTL page.</small></div></details>`;
}

// The Fatigue section on the FDTL tab: the next duty's plan, the coming duties and your times.
// ---- 9. Reminders: wind down, nap, get up. Android schedules them on the phone; iPhone shows them on Home ----
function reminders(D){
  const now = Date.now(), out = [];
  for (const d of D){
    if (+d.start < now || +d.start - now > 14 * 864e5) continue;
    const p = d.plan, rep = `report ${clock(d.start)} ${dd(d.start)}`;
    if (p.sleep && !p.sleep.usual) out.push({at: new Date(+p.sleep.from - 30 * MIN), title: "Time to wind down", body: `Lights out by ${clock(p.sleep.from)} for ${rep}.`});
    if (p.nap) out.push({at: new Date(+p.nap.from - 10 * MIN), title: "Nap time", body: `Nap ${clock(p.nap.from)}–${clock(p.nap.to)} before ${rep}.`});
    out.push({at: p.wake, title: p.sleep && !p.sleep.usual ? "Time to get up" : "Time to get ready", body: `Leave by ${clock(p.leave)} for ${rep}.`});
  }
  return out.filter(r => +r.at > now).sort((a, b) => a.at - b.at);
}
const LN = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
let schedSig = "";
async function schedule(D){
  const ln = LN(); if (!ln) return;
  const list = prefs().remind ? reminders(D).slice(0, 40) : [], sig = JSON.stringify(list.map(r => [+r.at, r.body]));
  if (sig === schedSig) return; schedSig = sig;
  try {
    const pend = await ln.getPending(), old = (pend.notifications || []).filter(n => n.id >= 7000 && n.id < 8000).map(n => ({id: n.id}));
    if (old.length) await ln.cancel({notifications: old});
    if (list.length) await ln.schedule({notifications: list.map((r, i) => ({id: 7000 + i, title: r.title, body: r.body, schedule: {at: r.at, allowWhileIdle: true}}))});
  } catch(e){ schedSig = ""; }
}
// The card on Home: what to do before the next duty, shown from the day before.
function home(D){
  const box = $("h-fat"); if (!box) return;
  const now = Date.now(), d = D.find(x => +x.end >= now && +x.start - now < 36 * H);
  if (!d){ box.hidden = true; box.innerHTML = ""; return; }
  const p = d.plan, when = t => { const a = dayN(t) - dayN(new Date()); return a === 0 ? "today" : a === 1 ? "tomorrow" : dd(t); };
  let t1;
  if (+d.start <= now) t1 = `On duty: ${d.label}`;
  else if (p.sleep && !p.sleep.usual && +p.sleep.from > now) t1 = `Lights out by ${clock(p.sleep.from)} ${when(p.sleep.from)}`;
  else if (p.nap && +p.nap.to > now) t1 = `Nap ${clock(p.nap.from)}–${clock(p.nap.to)} ${when(p.nap.from)}`;
  else t1 = `${p.sleep && !p.sleep.usual ? "Wake up" : "Get ready"} at ${clock(p.wake)} ${when(p.wake)}`;
  const t2 = +d.start <= now ? `Ends ${clock(d.end)}${p.after ? `, then sleep ${clock(p.after.from)}–${clock(p.after.to)}` : ""}` : `Report ${clock(d.start)} ${when(d.start)} · ${d.label}`;
  box.innerHTML = `<div class="list"><a class="row link" href="#fdtl"><svg aria-hidden="true"><use href="#i-moon"/></svg><span class="row-main"><span>${esc(t1)}</span><small>${esc(t2)}</small></span>${chip(d)}<span class="chev" aria-hidden="true"></span></a></div>`;
  box.hidden = false;
}
// ---- 11. Rest times for Family View: sleep before an early duty, the nap, sleep after a night duty ----
function restBlocks(){
  if (!prefs().family) return [];
  const now = Date.now(), out = [];
  const add = (a, b, name) => { if (a && b && b > a) out.push({kind: "rest", name, start: a.toISOString(), arr: b.toISOString(), date: a.toISOString()}); };
  for (const d of all()){
    if (+d.end < now - 864e5 || +d.start - now > 14 * 864e5) continue;
    const p = d.plan;
    if (p.sleep && !p.sleep.usual) add(p.sleep.from, p.sleep.to, "Sleeping before an early duty");
    if (p.nap) add(p.nap.from, p.nap.to, "Resting before the duty");
    if (p.after) add(p.after.from, p.after.to, "Sleeping after a night duty");
  }
  return out;
}
// ---- 14. The month at a glance on the Roster tab: each day coloured by its highest fatigue level ----
function month(m){
  const box = $("rv-fat"); if (!box) return;
  const D = m ? all().filter(d => d.start.getFullYear() === m.getFullYear() && d.start.getMonth() === m.getMonth() && d.flying) : [];
  if (!D.length){ box.hidden = true; box.innerHTML = ""; return; }
  const rank = {low: 1, mod: 2, high: 3}, day = new Map(), n = {low: 0, mod: 0, high: 0};
  for (const d of D){ const k = d.start.getDate(), o = day.get(k); n[d.lvl.k]++; if (!o || rank[d.lvl.k] > rank[o.k]) day.set(k, d.lvl); }
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), lead = (new Date(m.getFullYear(), m.getMonth(), 1).getDay() + 6) % 7, today = new Date();
  let g = ["M", "T", "W", "T", "F", "S", "S"].map(x => `<span class="fc-h">${x}</span>`).join("") + "<span></span>".repeat(lead);
  for (let i = 1; i <= days; i++){
    const l = day.get(i), isT = today.getFullYear() === m.getFullYear() && today.getMonth() === m.getMonth() && today.getDate() === i;
    g += `<span class="fc-d${l ? " fat-" + l.k : ""}${isT ? " fc-today" : ""}"${l ? ` title="${l.t}"` : ""}>${i}</span>`;
  }
  const sum = [["high", "High"], ["mod", "Moderate"], ["low", "Low"]].filter(([k]) => n[k]).map(([k, t]) => `<span><i class="fc-dot fat-${k}"></i>${n[k]} ${t}</span>`).join("");
  box.innerHTML = `<div class="fc-top"><b>Fatigue this month</b><a href="#fdtl">Sleep plans</a></div><div class="fc-grid">${g}</div><div class="fc-sum">${sum}</div>`;
  box.hidden = false;
}

function render(){
  const D = all();
  schedule(D); home(D);
  const box = $("fat-next"); if (!box) return;
  const now = new Date(), up = D.filter(d => d.end >= now && d.start < new Date(+now + 14 * 864e5));
  const nx = up[0];
  box.innerHTML = nx ? `<div class="fat-head"><b>${esc(dd(nx.start))} · ${esc(nx.positioning ? "Positioning " + nx.label : nx.label)}</b>${chip(nx)}</div>
    ${nx.why.length ? `<small class="fat-n">${esc(nx.why.join(", "))}</small>` : ""}${planHTML(nx)}` : `<p class="foot">No duties in the next 14 days on your saved roster.</p>`;
  $("fat-list").innerHTML = up.slice(1).map(d => `<div class="fat-li"><span>${esc(dd(d.start))} · ${esc(d.label)}<small>report ${clock(d.start)}${d.plan.sleep && !d.plan.sleep.usual ? ` · sleep by ${clock(d.plan.sleep.from)}` : ""}${d.plan.nap ? ` · nap ${clock(d.plan.nap.from)}–${clock(d.plan.nap.to)}` : ""}${d.plan.eff > 16 * 60 ? ` · ${hrs(d.plan.awake)} awake` : ""}</small></span>${chip(d)}</div>`).join("") || `<p class="foot">No more duties in the next 14 days.</p>`;
  const P = prefs(), f = (k, label, v, type) => `<div class="ftl-kv"><label for="fat-${k}">${label}</label><span class="ftl-in"><input id="fat-${k}" data-k="${k}" type="${type}" ${type === "number" ? 'inputmode="numeric" min="0" max="240"' : ""} value="${v}">${type === "number" ? " min" : ""}</span></div>`;
  $("fat-prefs").innerHTML = f("drive", "Travel to the airport", P.drive, "number") + f("ready", "Getting ready", P.ready, "number") + f("bed", "Usual bedtime", P.bed, "time") + f("wake", "Usual wake-up", P.wake, "time") +
    `<small class="ftl-why">Used for the sleep plan and hours awake. Saved on this phone.</small>` +
    `<div class="ftl-kv fat-tog"><label for="fat-remind">Reminders</label><input id="fat-remind" data-k="remind" type="checkbox" class="sw"${P.remind ? " checked" : ""}></div>` +
    `<small class="ftl-why" id="fat-rmsg">${LN() ? "Wind down, nap and get-up reminders on this phone, from your sleep plan. Keep your own alarm set too." : "Wind down, nap and get-up reminders. On iPhone they show on Home when you open CrewVault: a web app can't send them while it's closed."}</small>` +
    `<div class="ftl-kv fat-tog"><label for="fat-family">Show rest times to family</label><input id="fat-family" data-k="family" type="checkbox" class="sw"${P.family ? " checked" : ""}></div>` +
    `<small class="ftl-why">Family View shows when you're sleeping before an early duty, napping before a night duty or sleeping after one, so they know not to call. Only the times, nothing else.</small>`;
}
function save(ev){
  const i = ev.target; if (!i.dataset || !i.dataset.k) return;
  let p = {}; try { p = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch(e){}
  p[i.dataset.k] = i.type === "checkbox" ? i.checked : i.value; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch(e){}
  if (i.dataset.k === "remind" && i.checked && LN()){ // ask Android for permission to show notifications
    LN().requestPermissions().then(r => { if (r && r.display !== "granted"){ p.remind = false; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch(e){} render();
      const m = $("fat-rmsg"); if (m) m.textContent = "Notifications are off for CrewVault. Turn them on in the phone's Settings, Apps, CrewVault, then try again."; } }).catch(() => {});
  }
  const keep = document.activeElement && document.activeElement.id; render(); if (keep && $(keep) && keep !== i.id) $(keep).focus();
}
function start(){
  const pf = $("fat-prefs"); if (pf) pf.addEventListener("change", save);
  addEventListener("hashchange", () => { if (location.hash === "#fdtl" || location.hash === "#home" || !location.hash) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__fatigue = {score, LEVEL, plan, all, cardHTML, chip, render, prefs, reminders, restBlocks, month};
})();
