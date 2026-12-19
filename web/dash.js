// CrewVault 2.0 home (test app): navy greeting header and a flying-hours trend card.
// Reads only the roster already saved on this phone (srcdr-hist). Nothing is changed or sent.
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const two = n => String(n).padStart(2, "0"), hm = m => `${Math.floor(m / 60)}:${two(Math.round(m % 60))}`;
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
let range = 6, sel = null;
function roster(){ try { const a = JSON.parse(localStorage.getItem("srcdr-hist") || "[]"); return Array.isArray(a) ? a : []; } catch(e){ return []; } }
function greet(h){ return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Good night"; }
const weekOf = e => { try { return window.__glance && window.__glance.week ? window.__glance.week(e) : 0; } catch(x){ return 0; } };
const endAt = e => e.arr ? new Date(e.arr) : e.start && e.mins ? new Date(+new Date(e.start) + e.mins * 6e4) : new Date(e.start || e.date);
// Hours by month and by kind: flights (operating), simulator, deadhead. Each split into done and still to come.
const isDH = e => e.kind === "flight" && /^DH/i.test(e.role || "");
const dhMins = e => isDH(e) ? (e.mins || (e.start && e.arr ? Math.round((new Date(e.arr) - new Date(e.start)) / 6e4) : 0)) : 0;
const KINDS = [["fl", "Flights"], ["sim", "Simulator"], ["dh", "Deadhead"]];
let hide = (() => { try { return new Set(JSON.parse(localStorage.getItem("cv-trend-hide") || "[]")); } catch(e){ return new Set(); } })();
const on = k => !hide.has(k);
function months(n){
  const now = new Date(), out = [];
  for (let i = n - 1; i >= 0; i--){ const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({y: d.getFullYear(), m: d.getMonth(), done: {fl: 0, sim: 0, dh: 0}, todo: {fl: 0, sim: 0, dh: 0}, sectors: 0, dhSectors: 0}); }
  const idx = new Map(out.map((o, i) => [o.y * 12 + o.m, i]));
  for (const e of saved()){
    const k = isDH(e) ? "dh" : e.kind === "flight" ? "fl" : "sim";
    const v = k === "dh" ? dhMins(e) : weekOf(e); if (!v) continue;
    const s = new Date(e.start || e.date), i = idx.get(s.getFullYear() * 12 + s.getMonth()); if (i == null) continue;
    const o = out[i]; (endAt(e) <= now ? o.done : o.todo)[k] += v;
    if (k === "fl") o.sectors++; else if (k === "dh") o.dhSectors++;
  }
  for (const o of out){ const sum = t => KINDS.reduce((x, [k]) => x + (on(k) ? t[k] : 0), 0);
    o.flown = sum(o.done); o.plan = sum(o.todo); o.all = {fl: o.done.fl + o.todo.fl, sim: o.done.sim + o.todo.sim, dh: o.done.dh + o.todo.dh}; }
  return out;
}
const WINGS = `<svg viewBox="0 0 48 20" aria-hidden="true" class="cv2-wings"><defs><linearGradient id="cv2g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E9D3A3"/><stop offset="1" stop-color="#B8925A"/></linearGradient></defs><path fill="url(#cv2g)" d="M24 6.5c1.6 0 2.8 1 2.8 2.4S25.6 11.4 24 11.4s-2.8-1.1-2.8-2.5S22.4 6.5 24 6.5zM20 8.2C14 6.6 7 5.4 1 5.6c3.4 1.6 7.4 3 11.8 4.1-3.2.2-6.2.1-8.8-.3 3.4 1.7 8.3 2.9 13.4 3.1 1.6.1 2.8-.3 3.4-1.1-.6-1-.9-2.1-.8-3.2zm8 0c6-1.6 13-2.8 19-2.6-3.4 1.6-7.4 3-11.8 4.1 3.2.2 6.2.1 8.8-.3-3.4 1.7-8.3 2.9-13.4 3.1-1.6.1-2.8-.3-3.4-1.1.6-1 .9-2.1.8-3.2z"/></svg>`;
// Initials in the round badge: the pilot's own choice (up to 4 letters) or the first letter of up to three names
const ownInit = () => (localStorage.getItem("cv-initials") || "").replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase();
const initials = n => ownInit() || n.replace(/^(Capt\.?|Captain|F\/?O|SFO|First Officer|Mr\.?|Ms\.?|Mrs\.?)\s+/i, "").split(/\s+/).filter(w => /^[A-Za-z]/.test(w)).slice(0, 3).map(w => w[0].toUpperCase()).join("") || "CV";
// The pilot's own name: the one saved in this app (family, swap or Settings), else the CrewVault account name. No made-up default.
const myName = () => { let n = ""; try { n = (localStorage.getItem("cv-name") || "").trim(); if (!n){ const s = JSON.parse(localStorage.getItem("cv-acct") || "{}"); n = String((s && s.pname) || "").trim(); } } catch(e){} return n; };
function top(){
  const v = $("v-home"); if (!v) return;
  v.classList.add("cv2");
  let t = v.querySelector(".cv2-top");
  if (!t){ t = document.createElement("div"); t.className = "cv2-top"; v.prepend(t); }
  const now = new Date(), name = myName();
  t.innerHTML = `<div class="cv2-bar"><img src="cv-logo.png" alt="" class="cv2-logo"><b>CrewVault</b><span class="sp"></span><a href="#settings" aria-label="Settings"><svg aria-hidden="true"><use href="#i-gear"/></svg></a></div>
   <div class="cv2-who"><div><div class="cv2-hi">${greet(now.getHours())}${name ? "," : ""}</div>${name ? `<div class="cv2-name">${esc(name)}</div>` : `<a class="cv2-name cv2-addname" href="#settings">Add your name</a>`}</div><a class="cv2-av" href="#settings" aria-label="Profile and settings">${esc(initials(name))}</a></div>`;
}
// ---------- Next duty, in the style of a boarding pass ----------
const AC = c => ({"7M8":"B737 MAX","7MO":"B737 MAX","B38M":"B737 MAX","738":"B737-800","73H":"B737-800","B738":"B737-800","32N":"A320neo","A20N":"A320neo","32Q":"A321neo","A21N":"A321neo"})[String(c || "").toUpperCase()] || (c || "");
const tm = d => `${two(d.getHours())}:${two(d.getMinutes())}`;
const dayWord = d => { const a = new Date(); a.setHours(0,0,0,0); const b = new Date(d); b.setHours(0,0,0,0); const n = Math.round((b - a) / 864e5);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : d.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"}); };
function saved(){ try { return (window.__roster && window.__roster.saved && window.__roster.saved()) || []; } catch(e){ return []; } }
function dutyList(){ try { return window.__fdtl ? window.__fdtl.duties(saved()) : []; } catch(e){ return []; } }
function nextDutyCard(){
  const box = $("h-glance"); if (!box) return;
  let c = $("cv2-next"); if (!c){ c = document.createElement("div"); c.id = "cv2-next"; } const tp = document.querySelector("#v-home .cv2-top"); if (tp && tp.nextElementSibling !== c) tp.after(c);
  const now = new Date(), d = dutyList().find(x => x.end > now);
  if (!d){ c.innerHTML = ""; c.hidden = true; return; } c.hidden = false;
  const fl = d.items.filter(e => e.kind === "flight"), f = fl.find(e => !/^DH/.test(e.role || "")) || fl[0];
  const on = d.start <= now, pill = on ? "On duty" : dayWord(d.start);
  if (!f){ // simulator or ground training
    const g = d.items[0];
    c.innerHTML = `<button type="button" class="card cv2-nd" data-cv2nd="0"><div class="nd-h"><span class="nd-k"><svg><use href="#i-fdtl"/></svg>Next duty</span><span class="nd-p">${esc(pill)}</span></div>
      <div class="nd-g"><div><div class="nd-no">${esc(d.label)}</div><div class="nd-sub">${esc(g.stn || "")} · Training</div></div>
      <div class="nd-t"><small>Starts</small><b>${tm(d.start)}</b><small>Ends</small><b>${tm(d.end)}</b></div></div></button>`;
    c.firstChild.onclick = () => window.__roster && window.__roster.flightDetail && window.__roster.flightDetail(g); return;
  }
  const st = d.label.split("–"), A = st[0], B = st[st.length - 1];
  const sub = [AC(f.ac), f.reg].filter(Boolean).join(" · ") || (fl.length > 1 ? `${fl.length} sectors` : "");
  const left = on ? `` : (() => { const m = Math.round((d.start - now) / 6e4), h = Math.floor(m / 60); return h >= 48 ? "" : h ? `in ${h}h ${two(m % 60)}m` : `in ${m}m`; })();
  c.innerHTML = `<button type="button" class="card cv2-nd"><div class="nd-h"><span class="nd-k"><svg><use href="#i-fly"/></svg>Next duty</span><span class="nd-p">${esc(pill)}</span></div>
    <div class="nd-g"><div><div class="nd-no">${esc(f.name)}</div><div class="nd-rt">${esc(A)} <span aria-label="to">⟶</span> ${esc(B)}${st.length > 2 ? ` <small>via ${esc(st.slice(1, -1).join(", "))}</small>` : ""}</div><div class="nd-sub">${esc(sub)}</div></div>
    <div class="nd-t"><small>Report</small><b>${tm(d.start)}</b><small>Dep</small><b>${tm(new Date(f.start))}</b></div></div>
    <div class="nd-arc" aria-hidden="true"><svg viewBox="0 0 300 46" preserveAspectRatio="none"><path d="M6 40 Q150 -8 294 40" fill="none" stroke="var(--gold)" stroke-width="1.6" stroke-dasharray="3 4"/><circle cx="6" cy="40" r="3.5" fill="var(--gold)"/><circle cx="294" cy="40" r="3.5" fill="var(--gold)"/></svg><svg class="nd-pl"><use href="#i-fly"/></svg></div>
    <div class="nd-ends"><b>${esc(A)}</b><span>${esc(left)}</span><b>${esc(B)}</b></div></button>`;
  c.firstChild.onclick = () => window.__roster && window.__roster.flightDetail && window.__roster.flightDetail(f);
}
// ---------- Duty hours for a month, the way Crew Access totals them ----------
// Flight duties: report before the first departure (60 min, or the airline's time) to 15 min after the last arrival.
// Simulator and ground training: report 1 hour before the simulator, 30 min after it ends (from FDTL's duties()).
// Standby: the whole standby period, unless it overlaps a duty (then the duty already counts that time).
function dutyMonth(y, m){
  const inM = d => d.getFullYear() === y && d.getMonth() === m;
  const ds = dutyList().filter(d => inM(d.start));
  const duty = ds.reduce((t, d) => t + Math.max(0, d.len || 0), 0);
  // Standby: the same counted time as FDTL (the full standby by default, less any part a duty already covers)
  let S = []; try { S = window.__fdtl.engine(saved()).S; } catch(e){}
  const sb = S.filter(x => inM(x.s)), stand = sb.reduce((t, x) => t + x.duty, 0);
  return {flightSim: duty, standby: stand, total: duty + stand, duties: ds.length, standbys: sb.length};
}
window.__cvDuty = dutyMonth;
const tt = () => { const T = window.__fdtl && window.__fdtl.times ? window.__fdtl.times() : null; if (!T) return "";
  return `Flights: report ${T.dom} min before departure${T.big != null ? ` (${T.big} min for international flights from the big airports)` : T.intl !== T.dom ? ` (international ${T.intl} min)` : ""}, off ${T.post} min after landing${T.postIntl !== T.post ? ` (international ${T.postIntl} min)` : ""}. Simulator: report ${T.simRep} min before, off ${T.simPost} min after. Standby: ${T.sby === 100 ? "the full time" : T.sby + "% of the time"}. A report or release time on your roster is used when it has one. Change these in FDTL.`; };
// Tap Duty hours: every duty of the month with its report and off times, to check against Crew Access
function dutySheet(){
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), inM = d => d.getFullYear() === y && d.getMonth() === m;
  const ds = dutyList().filter(d => inM(d.start)), r = dutyMonth(y, m);
  let S = []; try { S = window.__fdtl.engine(saved()).S; } catch(e){}
  const sb = S.filter(x => inM(x.s));
  const dt = d => `${d.getDate()} ${MON[d.getMonth()]}`, rows = [
    ...ds.map(d => ({at: d.start, h: `${dt(d.start)} · ${esc(d.label)}`, s: `${d.sim && !d.sectors ? "Report 1 h before the simulator" : "Report"} ${tm(d.start)} · off ${tm(d.end)}${d.end.getDate() !== d.start.getDate() ? " next day" : ""}`, v: d.len})),
    ...sb.map(x => ({at: x.s, h: `${dt(x.s)} · Standby${x.apt ? " (airport)" : ""}`, s: `${tm(x.s)} to ${tm(x.end)}${x.called ? " · called out: the duty counts the overlap" : ""}`, v: x.duty}))
  ].sort((a, b) => a.at - b.at);
  let dlg = $("cv2-dd"); if (!dlg){ dlg = document.createElement("dialog"); dlg.id = "cv2-dd"; dlg.className = "cv2-dd"; document.body.append(dlg);
    dlg.addEventListener("click", e => { if (e.target === dlg || e.target.closest("[data-x]")) dlg.close(); }); }
  dlg.innerHTML = `<div class="dd-h"><div><small>${MON[m]} ${y}</small><h2>Duty hours ${hm(r.total)}</h2></div><button type="button" class="pill" data-x>Done</button></div>
   <p class="foot" style="margin:0 0 10px">${esc(tt())}</p>
   <div class="list">${rows.map(x => `<div class="row"><span class="row-main"><span>${x.h}</span><small>${esc(x.s)}</small></span><b class="num">${hm(x.v)}</b></div>`).join("") || '<div class="row">No duties this month.</div>'}</div>
   <p class="foot" style="margin:10px 0 0">Flights and simulator ${hm(r.flightSim)} · standby ${hm(r.standby)}. Times are on this phone's clock.</p>`;
  dlg.showModal();
}
document.addEventListener("click", e => { if (e.target.closest("#cv2-duty")) dutySheet(); });
// ---------- Three tiles: flying hours, duty hours, earnings ----------
function tiles(){
  const box = $("h-glance"); if (!box) return;
  let c = $("cv2-tiles"); if (!c){ c = document.createElement("div"); c.id = "cv2-tiles"; c.className = "cv2-tiles"; } const nx = $("cv2-next"); if (nx && nx.nextElementSibling !== c) nx.after(c);
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), inM = d => d.getFullYear() === y && d.getMonth() === m;
  const ds = dutyList().filter(d => inM(d.start));
  const fly = saved().filter(e => inM(new Date(e.start || e.date))).reduce((t, e) => t + weekOf(e), 0), duty = dutyMonth(y, m).total;
  const con = document.body.classList.contains("con"), net = ($(con ? "ch-net" : "h-net") || {}).textContent || "";
  const mon = now.toLocaleDateString("en-GB", {month: "short"});
  c.innerHTML = `<a class="cv2-tile" href="#roster"><svg><use href="#i-fly"/></svg><small>Total hours</small><b class="num">${hm(fly)}</b><i>${mon} roster</i></a>
   <button type="button" class="cv2-tile" id="cv2-duty"><svg><use href="#i-fdtl"/></svg><small>Duty hours</small><b class="num">${hm(duty)}</b><i>${mon} · incl. standby</i></button>
   <a class="cv2-tile" href="#calc"><svg><use href="#i-calc"/></svg><small>Earnings</small><b class="num">${esc(net.replace(/\s/g, "") || "—")}</b><i>Est. take-home</i></a>`;
}
function trend(){
  const v = $("v-home"); if (!v) return;
  let c = $("cv2-trend");
  const ms = months(range), any = ms.some(o => KINDS.some(([k]) => o.all[k]));
  if (!any){ if (c) c.hidden = true; return; }
  if (!c){ c = document.createElement("div"); c.id = "cv2-trend"; c.className = "card cv2-trend"; const t = $("cv2-tiles"); t ? t.after(c) : v.append(c); }
  c.hidden = false;
  const cur = ms[ms.length - 1]; if (sel == null || sel >= ms.length) sel = ms.length - 1;
  const s = ms[sel], tot = o => o.flown + o.plan, max = Math.max(60, ...ms.map(tot));
  const prev = ms[sel - 1], diff = prev && tot(prev) ? Math.round((tot(s) - tot(prev)) / tot(prev) * 100) : null;
  // Average of the months before this one that have hours (the current month is still running)
  const past = ms.filter(o => o !== cur && tot(o) > 0), avg = past.length ? past.reduce((x, o) => x + tot(o), 0) / past.length : 0;
  const what = KINDS.filter(([k]) => on(k)).map(([k, n]) => k === "dh" ? "deadhead (SOD)" : n.toLowerCase());
  // Original colours: navy for this month's hours done, striped for still to come, beige for earlier months;
  // deadhead (SOD) in light royal blue on top of the hours done.
  const bar = (o, i) => {
    const h = m => `height:${m / max * 100}%`;
    const dh = on("dh") ? o.done.dh : 0, main = o.flown - dh;
    const fut = o.plan ? `<i class="r" style="${h(o.plan)}"></i>` : "";
    return `<button type="button" class="cv2-b${o === cur ? " now" : ""}${i === sel ? " sel" : ""}" data-i="${i}" aria-label="${MON[o.m]} ${o.y}: ${hm(tot(o))}">${fut}${dh ? `<i class="dh" style="${h(dh)}"></i>` : ""}${main > 0 || !(fut || dh) ? `<i class="f" style="${h(Math.max(0, main))}"></i>` : ""}<span>${range === 12 ? MON[o.m][0] : MON[o.m]}</span></button>`; };
  const cell = (k, n) => `<button type="button" class="cv2-k${on(k) ? "" : " off"}" data-k="${k}" aria-pressed="${on(k)}"><i class="k-${k}"></i><span>${n}</span><b class="num">${hm(s.all[k])}</b></button>`;
  c.innerHTML = `<div class="cv2-th"><div><div class="k">Total hours · ${MON[s.m]} ${s.y}</div><div class="v num">${hm(tot(s))}</div>
    <div class="d">${s.sectors} sector${s.sectors === 1 ? "" : "s"}${s.dhSectors ? ` + ${s.dhSectors} deadhead` : ""}${s.plan ? ` · ${hm(s.flown)} done · ${hm(s.plan)} to come` : ""}${diff != null ? ` · ${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff)}% vs ${MON[prev.m]}` : ""}</div></div>
    <div class="cv2-seg" role="group" aria-label="Period"><button type="button" data-r="3" aria-pressed="${range === 3}">3M</button><button type="button" data-r="6" aria-pressed="${range === 6}">6M</button><button type="button" data-r="12" aria-pressed="${range === 12}">1Y</button></div></div>
   <div class="cv2-chart" role="img" aria-label="${esc(ms.map(o => `${MON[o.m]} ${hm(tot(o))}`).join(", "))}">${avg ? `<div class="cv2-avg" style="bottom:${(22 + avg / max * 110).toFixed(1)}px"><span>avg ${hm(avg)}</span></div>` : ""}${ms.map(bar).join("")}</div>
   <div class="cv2-kinds" role="group" aria-label="Show or hide">${KINDS.map(([k, n]) => cell(k, n)).join("")}</div>
   <div class="cv2-key"><span><i></i>Flown</span><span><i class="r"></i>Rostered</span><span><i class="p"></i>Earlier months</span><span><i class="dh"></i>Deadhead (SOD)</span></div>
   <p class="foot cv2-tip">Tap a month for its hours · tap a type to leave it out</p>
   <div class="cv2-ta"><a href="#roster" id="cv2-open">Open ${MON[s.m]} in Roster</a></div>
   <p class="foot" style="margin:8px 0 0">Total hours from your saved roster: ${esc(what.join(", ") || "nothing selected")}. Briefings left out.</p>${recency()}`;
}

// ---------- Recency, to today, from the logbook and the flights already flown on the roster ----------
// Take-offs and landings are counted as sectors operated (deadhead, SOD and observer sectors left out).
function recency(){
  if (localStorage.getItem("cvt-crew") === "cabin" || !window.CVLog || !CVLog.sectors) return "";
  let fl = []; try { fl = CVLog.sectors(); } catch(e){ return ""; }
  const now = Date.now(), DAY = 864e5, at = f => { const [h, m] = String(f.s || "00:00").split(":"); return Date.UTC(+f.d.slice(0, 4), +f.d.slice(5, 7) - 1, +f.d.slice(8, 10), +h || 0, +m || 0); };
  const done = fl.map(f => ({f, t: at(f)})).filter(x => x.t <= now).sort((a, b) => b.t - a.t);
  if (!done.length) return "";
  const inD = n => done.filter(x => x.t >= now - n * DAY), d30 = inD(30), d90 = inD(90);
  const dd = t => new Date(t).toLocaleDateString("en-GB", {day: "numeric", month: "short"});
  const till = (n, k) => done.length >= k ? done[k - 1].t + n * DAY : 0; // the day the k-th latest sector drops out
    // Trainer recency only for pilots who chose a trainer role: TRI, TRE, LTC or DE
  const L = k => localStorage.getItem(k) || "", al = L("aix-airline") || "aix";
  const trainer = al === "ai" || al === "aix" ? L("aix-sc-sub") === "trainer" && /^(sc|cdr)$/.test(L("aix-rank") || "sc")
    : L("cvt-crew") !== "cabin" && /^(de|tri|tre|ltc)$/.test(L("cvt-con-rank"));
  const pic90 = d90.reduce((t, x) => t + (x.f.pic || 0), 0), blk90 = d90.reduce((t, x) => t + (x.f.m || 0), 0);
  // Take-offs and landings: the T/O and LDG ticks on your sectors; with no ticks in the 90 days, every sector operated
  const T0 = CVLog.tol ? CVLog.tol() : {}, T = {}; // a landing count saved for eGCA counts as a landing tick
  for (const x of done){ const k = CVLog.sKey(x.f), o = Object.assign({}, T0[k]); if ((x.f.ld || 0) + (x.f.ln || 0) > 0) o.ld = 1; if (Object.keys(o).length) T[k] = o; }
  const ticked = d90.some(x => T[CVLog.sKey(x.f)]);
  const nTO = ticked ? d90.filter(x => (T[CVLog.sKey(x.f)] || {}).to).length : d90.length, nLD = ticked ? d90.filter(x => (T[CVLog.sKey(x.f)] || {}).ld).length : d90.length;
  const lastK = (w, k) => { const l = done.filter(x => !ticked || (T[CVLog.sKey(x.f)] || {})[w]); return l.length >= k ? l[k - 1].t + 90 * DAY : 0; };
  const uTL = Math.min(lastK("to", 3) || Infinity, lastK("ld", 3) || Infinity), okTL = nTO >= 3 && nLD >= 3;
  const row = (label, v, need, ok) => `<div class="cv2-rr ${ok ? "ok" : "bad"}"><i></i><span>${label}</span><b class="num">${v}<small> / ${need}</small></b></div>`;
  const grp = (title, rows, until, cls = "") => `<div class="cv2-rg ${cls}"><div class="cv2-rgt">${title}</div>${rows.join("")}<em>${until}</em></div>`;
  const u30 = till(30, 1), u90 = till(90, 3), u90f = till(90, 1), short = n => `${n} more needed`;
  const g = [grp("30 days", [row("Flights", d30.length, 1, d30.length >= 1)], d30.length ? `Current till ${dd(u30)}` : short(1)),
    grp("90 days", [row("Take-offs", nTO, 3, nTO >= 3), row("Landings", nLD, 3, nLD >= 3), row("Flights", d90.length, 1, d90.length >= 1)],
      okTL && isFinite(uTL) ? `Current till ${dd(uTL)}` : short(Math.max(3 - nTO, 3 - nLD)))];
  if (trainer) g.push(grp("Trainers · 90 days", [row("PIC hours", hm(pic90), "10:00", pic90 >= 600)], pic90 >= 600 ? "Trainer recency met" : `${hm(600 - pic90)} more needed`, "wide"));
  return `<div class="cv2-rch"><b>Recency</b><small>to today</small></div><div class="cv2-rcs${trainer ? " trn" : ""}">${g.join("")}</div>
   <p class="foot cv2-rcf">From your logbook and flights flown on your roster. ${ticked ? "Take-offs and landings from your T/O and LDG ticks in Logbook." : `Take-offs and landings count every sector operated: tick <a href="#logbook">T/O and LDG</a> on your sectors in Logbook to count them exactly.`} Your logbook and company records are what count.</p>`;
}

// ---------- Flight tab: the next operating flight ----------
function nextFlight(){
  const box = $("fl-next"); if (!box) return;
  const now = Date.now();
  const fl = roster().filter(e => e.kind === "flight" && e.start && !/^DH/.test(e.role || "") && +new Date(e.arr || e.start) > now).sort((a, b) => new Date(a.start) - new Date(b.start));
  const e = fl[0];
  if (!e){ box.innerHTML = `<div class="card fl-card"><div class="k">Next flight</div><p class="foot" style="margin:6px 0 0">No upcoming flight in your saved roster. Import your roster to see it here.</p></div>`; return; }
  const s = new Date(e.start), a = e.arr ? new Date(e.arr) : null, st = String(e.route || "").split(/[–-]/);
  const t = d => d.toLocaleTimeString("en-GB", {hour: "2-digit", minute: "2-digit"});
  const air = s <= now;
  box.innerHTML = `<div class="card fl-card"><div class="fl-top"><span class="k">${air ? "In the air" : "Next flight"} · ${esc(s.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"}))}</span>${e.reg ? `<span class="fl-reg">${esc(e.reg)}</span>` : ""}</div>
   <div class="fl-no">${esc(e.name)}</div>
   <div class="fl-route"><div><b>${esc(st[0] || "")}</b><small>${t(s)}</small></div><div class="fl-line" aria-hidden="true"><svg><use href="#i-fly"/></svg></div><div class="r"><b>${esc(st[st.length - 1] || "")}</b><small>${a ? t(a) : ""}</small></div></div>
   <p class="foot" style="margin:2px 0 14px">Local times on this phone · block ${hm(e.mins || 0)}</p>
   <div class="fl-acts"><button type="button" class="btn-tinted" id="fl-wx">Weather</button><button type="button" class="btn-tinted" id="fl-tr">Track flight</button></div></div>`;
  $("fl-wx").onclick = () => window.__cvWx && window.__cvWx.open(e);
  // Flightradar24 by the aircraft's registration; without one, the flight's card asks for it
  $("fl-tr").onclick = () => { const R = window.__roster, t = R && R.fr24 ? R.fr24(e) : null;
    if (t && t.reg) window.open(t.url, "_blank", "noopener"); else if (R && R.flightDetail) R.flightDetail(e); };
}
// ---------- Vault: records kept alongside the documents ----------
function vault(){
  const v = $("v-docs"); if (!v || $("vt-rec")) return;
  v.insertAdjacentHTML("beforeend", `<div id="vt-rec"><h2 class="group-h">Records</h2><div class="list">
   <a class="row link" href="#logbook"><svg aria-hidden="true"><use href="#i-logbook"/></svg><span class="row-main"><span>Logbook</span><small>Flights, hours and the PDF logbook</small></span><span class="chev" aria-hidden="true"></span></a>
   <button type="button" class="row link" id="vt-stmt"><svg aria-hidden="true"><use href="#i-hist"/></svg><span class="row-main"><span>Monthly statement</span><small>Flights, pay, FDTL and layovers as a PDF</small></span><span class="chev" aria-hidden="true"></span></button>
  </div></div>`);
  $("vt-stmt").onclick = () => { const b = $("rv-stmt"); if (b) b.click(); };
}
document.addEventListener("click", e => {
  const r = e.target.closest(".cv2-seg button"); if (r){ range = +r.dataset.r; sel = null; trend(); return; }
  const b = e.target.closest(".cv2-b"); if (b && b.closest("#cv2-trend")){ sel = +b.dataset.i; trend(); return; }
  const k = e.target.closest(".cv2-k"); if (k){ const x = k.dataset.k; hide.has(x) ? hide.delete(x) : hide.add(x);
    if (hide.size === KINDS.length) hide.delete(x); try { localStorage.setItem("cv-trend-hide", JSON.stringify([...hide])); } catch(err){} trend(); return; }
  const o = e.target.closest("#cv2-open"); if (o){ const m = months(range)[sel == null ? range - 1 : sel]; if (m && window.__roster && window.__roster.goMonth){ e.preventDefault(); window.__roster.goMonth(new Date(m.y, m.m, 1)); } return; }
});
// Roster tab: the month calendar, for the month the Roster page shows
function rosterCal(){
  const v = $("v-roster"), nav = v && v.querySelector(".rv-nav"); if (!nav || !window.__glance || !window.__glance.cal) return;
  let c = $("cv2-rcal"); if (!c){ c = document.createElement("div"); c.id = "cv2-rcal"; nav.after(c); }
  const mon = (window.__roster && window.__roster.month && window.__roster.month()) || new Date();
  c.innerHTML = window.__glance.cal(new Date(mon.getFullYear(), mon.getMonth(), 1));
}

// ---------- Salary: Monthly and Yearly earnings, from the months saved to History ----------
let ePer = "m";
const inr = v => "₹" + Math.round(v).toLocaleString("en-IN");
const fyOf = m => { const [y, mo] = m.split("-").map(Number); return mo >= 4 ? y : y - 1; };
function earnings(){
  const v = $("v-calc"), seg = v && v.querySelector(".sal-tabs"); if (!seg) return;
  let c = $("cv2-earn"); if (!c){ c = document.createElement("div"); c.id = "cv2-earn"; c.className = "card cv2-earn"; seg.after(c); }
  let hist = []; try { hist = JSON.parse(localStorage.getItem("aix-history") || "[]"); } catch(e){} if (!Array.isArray(hist)) hist = [];
  hist = hist.filter(h => h && h.m && h.net > 0).sort((a, b) => a.m.localeCompare(b.m));
  const con = document.body.classList.contains("con"), estTxt = (($(con ? "ch-net" : "h-net") || {}).textContent || "").trim();
  const now = new Date(), curM = `${now.getFullYear()}-${two(now.getMonth() + 1)}`, est = +estTxt.replace(/[^\d]/g, "") || 0;
  let bars = [], big, label, cmp = "", note;
  if (ePer === "m"){
    const ms = []; for (let i = 5; i >= 0; i--){ const d = new Date(now.getFullYear(), now.getMonth() - i, 1); ms.push(`${d.getFullYear()}-${two(d.getMonth() + 1)}`); }
    bars = ms.map(m => { const h = hist.find(x => x.m === m); return {k: MON[+m.slice(5) - 1], v: h ? h.net : m === curM ? est : 0, now: m === curM, est: !h && m === curM}; });
    const cur = hist.find(h => h.m === curM);
    big = cur ? cur.net : est; label = `${MON[now.getMonth()]} ${now.getFullYear()} · ${cur ? "saved in History" : "estimated take-home"}`;
    const prev = hist.filter(h => h.m < curM).pop();
    if (prev && big){ const p = Math.round((big - prev.net) / prev.net * 100); cmp = `${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}% vs ${MON[+prev.m.slice(5) - 1]} ${prev.m.slice(0, 4)}`; }
    note = hist.length ? "Earlier months come from History. Add a month there from the Breakdown page." : "Only this month's estimate so far. Add months to History (Breakdown › Add to History) to see the trend.";
  } else {
    const fys = [...new Set(hist.map(h => fyOf(h.m)))].sort(), cy = fyOf(curM);
    if (!fys.includes(cy)) fys.push(cy);
    const sum = y => hist.filter(h => fyOf(h.m) === y).reduce((t, h) => t + h.net, 0), cnt = y => hist.filter(h => fyOf(h.m) === y).length;
    bars = fys.slice(-5).map(y => ({k: `FY${String(y + 1).slice(2)}`, v: sum(y), now: y === cy}));
    big = sum(cy); label = `FY ${cy}–${String(cy + 1).slice(2)} so far · ${cnt(cy)} of 12 months saved`;
    const py = fys.filter(y => y < cy).pop();
    if (py != null && sum(py) && cnt(py) === cnt(cy)){ const p = Math.round((big - sum(py)) / sum(py) * 100); cmp = `${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}% vs FY ${py}–${String(py + 1).slice(2)}`; }
    note = "Totals of the take-home saved in History, April to March. Months not saved aren't counted.";
  }
  const max = Math.max(1, ...bars.map(b => b.v));
  c.innerHTML = `<div class="cv2-th"><div><div class="k">Earnings</div></div><div class="cv2-seg" role="group" aria-label="Period"><button type="button" data-ep="m" aria-pressed="${ePer === "m"}">Monthly</button><button type="button" data-ep="y" aria-pressed="${ePer === "y"}">Yearly</button></div></div>
   <div class="ea-big num">${big ? inr(big) : "—"}</div><div class="ea-l">${esc(label)}</div>${cmp ? `<div class="ea-c">${esc(cmp)}</div>` : ""}
   <div class="cv2-chart ea-chart" role="img" aria-label="${esc(bars.map(b => `${b.k} ${b.v ? inr(b.v) : "not saved"}`).join(", "))}">${bars.map(b =>
     `<div class="cv2-b${b.now ? " now" : ""}" title="${esc(b.k + " " + (b.v ? inr(b.v) : "not saved"))}">${b.est ? `<i class="r" style="height:${b.v / max * 100}%"></i>` : `<i class="f${b.v ? "" : " z"}" style="height:${Math.max(2, b.v / max * 100)}%"></i>`}<span>${esc(b.k)}</span></div>`).join("")}</div>
   <p class="foot" style="margin:8px 0 0">${esc(note)}</p>`;
}
document.addEventListener("click", e => { const b = e.target.closest("[data-ep]"); if (b){ ePer = b.dataset.ep; earnings(); } });

// ---------- Settings, in grouped rows with icons ----------
const SI = {
  acct: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c.9-3.6 3.8-5.6 7.2-5.6s6.3 2 7.2 5.6"/>',
  look: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  air: '<path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0v5l-8 5v2l8-2.5v5.5l-2 1.5V21l3.5-1 3.5 1v-1.5l-2-1.5V13z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M9.5 14.5l2 2 3.5-3.5"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
  data: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.2A3.4 3.4 0 0 0 7 18.5z"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.9-1.1 1.7v.5M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
  shield: '<path d="M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  other: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>'
};
const sic = k => `<span class="st-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${SI[k] || SI.other}</g></svg></span>`;
function settingsUI(){
  const v = $("v-settings"); if (!v) return;
  v.classList.add("cv2s");
  const pick = el => { const t = (el.textContent || "").toLowerCase(), id = el.id || (el.closest("details") || {}).id || "";
    return /acct/.test(id) || /account/.test(t) ? "acct" : /airline|rank/.test(t) ? "air" : /calendar/.test(t) ? "cal" : /phone/.test(t) ? "phone"
      : /data on this|device/.test(t) ? "data" : /faq|help/.test(t) ? "help" : /privacy|security|lock/.test(t) ? "shield" : /build|version|update/.test(t) ? "info" : "other"; };
  for (const sm of v.querySelectorAll(":scope > details.pf-box > summary")) if (!sm.querySelector(".st-ic")) sm.insertAdjacentHTML("afterbegin", sic(pick(sm)));
  for (const r of v.querySelectorAll(":scope > .list > .row")) if (!r.querySelector(".st-ic") && !/^(ver-check|ver-go)$/.test(r.id)) r.insertAdjacentHTML("afterbegin", sic(pick(r)));
  // Profile card at the top: who and what you fly; tapping it opens Airline, rank and base
  let pc = $("st-prof"); const head = v.querySelector(":scope > .lt-head");
  if (!pc && head){ pc = document.createElement("button"); pc.type = "button"; pc.id = "st-prof"; pc.className = "card st-prof"; head.after(pc);
    pc.onclick = () => { const d = [...v.querySelectorAll(":scope > details.pf-box")].find(x => /airline/i.test(x.textContent)); if (d){ d.open = true; d.scrollIntoView({behavior: "smooth", block: "start"}); } }; }
  if (pc){ const name = myName();
    pc.innerHTML = `<span class="cv2-av st-av">${esc(initials(name))}</span><span class="st-pm"><b>${esc(name || "Your name")}</b><small>${esc(($("pf-now") || {}).textContent || "")}</small></span><span class="chev" aria-hidden="true"></span>`; }
  // Initials shown on Home, up to 4 letters
  if (pc && !$("st-init")){ pc.insertAdjacentHTML("afterend", `<div class="list fields st-init"><div class="field"><label for="st-name">Your name</label><div class="ctl"><input id="st-name" maxlength="40" autocomplete="name" placeholder="As crew will see it"></div></div><div class="field"><label for="st-init">Initials on Home</label><div class="ctl"><input id="st-init" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="${esc(initials(myName()))}"></div></div></div><p class="foot">Up to 4 letters. Leave it empty to use the first letter of each name.</p>`);
    const nm = $("st-name"); nm.value = myName();
    nm.addEventListener("change", () => { const v = nm.value.replace(/\s+/g, " ").trim().slice(0, 40); nm.value = v;
      try { v ? localStorage.setItem("cv-name", v) : localStorage.removeItem("cv-name"); } catch(e){}
      const av = pc.querySelector(".st-av"); if (av) av.textContent = initials(v); const b = pc.querySelector(".st-pm b"); if (b) b.textContent = v || "Your name"; top(); });
    const inp = $("st-init"); inp.value = ownInit();
    inp.addEventListener("input", () => { const v = inp.value.replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase(); if (inp.value !== v) inp.value = v;
      try { v ? localStorage.setItem("cv-initials", v) : localStorage.removeItem("cv-initials"); } catch(e){}
      const n = myName(); const av = pc.querySelector(".st-av"); if (av) av.textContent = initials(n); top(); }); }
  // Section titles
  const acct = $("set-acct"); if (acct && !$("st-h-acct")) acct.insertAdjacentHTML("beforebegin", '<h2 class="group-h" id="st-h-acct">Account</h2>');
  const air = [...v.querySelectorAll(":scope > details.pf-box")].find(x => /airline/i.test(x.querySelector("summary").textContent));
  if (air && !$("st-h-pay")) air.insertAdjacentHTML("beforebegin", '<h2 class="group-h" id="st-h-pay">Roster and pay</h2>');
  const data = $("set-data"), disc = v.querySelector(":scope > .pf-disc");
  if (data && !$("st-h-data")){ data.insertAdjacentHTML("beforebegin", '<h2 class="group-h" id="st-h-data">Data and privacy</h2>'); if (disc) data.after(disc); }
  // Appearance: the segmented control inside a card, with its icon
  const th = $("theme"); if (th && !th.closest(".st-look")){ const w = document.createElement("div"); w.className = "card st-look"; th.before(w);
    w.innerHTML = `<div class="st-lh">${sic("look")}<span class="st-pm"><b>Appearance</b><small>Light, dark, or the same as your phone</small></span></div>`; w.append(th);
    const h = w.previousElementSibling; if (h && h.matches("h2.group-h")) h.textContent = "Preferences"; }
}
// Home: History as the last shortcut, after Flight & Leave Swap
function histShortcut(){ const g = document.querySelector(".shortcuts"); if (!g || $("sc-hist")) return;
  g.insertAdjacentHTML("beforeend", `<a class="shortcut" id="sc-hist" href="#history"><svg aria-hidden="true"><use href="#i-hist"/></svg><span>History</span></a>`); }
function run(){ histShortcut(); try { top(); nextDutyCard(); tiles(); trend(); rosterCal(); earnings(); } catch(e){ console.log(e); } try { settingsUI(); } catch(e){} try { nextFlight(); vault(); } catch(e){} }
addEventListener("hashchange", () => { const h = location.hash; if (!h || h === "#home") run(); if (h === "#flight") nextFlight(); if (h === "#roster") setTimeout(rosterCal, 60); if (h === "#calc") setTimeout(earnings, 60); if (h === "#settings") setTimeout(settingsUI, 80); });
document.addEventListener("click", e => { if (e.target.closest("#rv-prev, #rv-next")) setTimeout(rosterCal, 60); });
addEventListener("storage", run);
document.readyState === "loading" ? addEventListener("DOMContentLoaded", run) : run();
setTimeout(run, 400);
})();
