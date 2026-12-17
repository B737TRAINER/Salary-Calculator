// CrewVault — Home: "FDTL for the next flight duty" (that duty's limits and the 7 and 28 days including it).
// Reads the roster saved on this phone through fdtl.js; nothing is sent anywhere.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const H = 36e5, MIN = 6e4;
const pad = n => String(n).padStart(2, "0");
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const hm = m => { m = Math.max(0, Math.round(m)); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const when = t => { const a = Math.round((day0(t) - day0(new Date())) / 864e5); return a === 0 ? "today" : a === 1 ? "tomorrow" : a === -1 ? "yesterday" : t.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"}); };
const at = t => `${when(t)}, ${clock(t)}`;
const left = m => m >= 48 * 60 ? `${Math.floor(m / 60)} h` : m >= 60 ? `${Math.floor(m / 60)} h ${pad(Math.round(m % 60))} min` : `${Math.max(0, Math.round(m))} min`;
const get = k => { try { return localStorage.getItem(k) || ""; } catch(e){ return ""; } };
const ICON = {
  home: '<path d="M4 11.5 12 5l8 6.5V20h-5v-5h-6v5H4z"/>',
  hotel: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/>',
  fly: '<path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0v5l-8 5v2l8-2.5v5.5l-2 1.5V21l3.5-1 3.5 1v-1.5l-2-1.5V13z"/>',
  sby: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
  duty: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.6 2.6M9.5 2.5h5"/>'
};
const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
const dest = d => { const fl = d.items.filter(e => e.kind === "flight"); return fl.length ? String(fl[fl.length - 1].route || "").split("–").pop() : ""; };
const nameOf = d => d.positioning ? "Positioning " + d.label : d.flying ? d.label : d.label;

function engine(){
  if (!window.__fdtl || !window.__roster || !window.__roster.saved) return null;
  let saved = []; try { saved = window.__roster.saved(); } catch(e){}
  if (!saved.length) return null;
  return {E: window.__fdtl.engine(saved), saved};
}


// ---- FDTL for the next flight duty ----
function ftlCard(X){
  const box = $("h-ftl"); if (!box) return;
  if (!X){ box.hidden = true; return; }
  const {E, saved} = X, now = new Date(), d = E.D.find(x => x.flying && x.end >= now);
  if (!d || d.start - now > 14 * 864e5){ box.hidden = true; return; }
  const L = window.__fdtl.LIMITS3, fl = saved.filter(e => e.kind === "flight" && !/^DH/i.test(e.role || "") && (e.mins || 0) > 0 && e.start)
    .map(e => Object.assign({}, e, {mins: e.mins}));
  const ft = days => window.__fdtl.flightIn(fl, d.end, days), du = days => window.__fdtl.dutyIn(E, d.end, days);
  const row = (label, used, max, note, bad) => {
    const pct = Math.round(used / max * 100), lvl = pct > 100 ? "over" : pct >= 85 ? "near" : "ok";
    return `<div class="hf-row hf-${lvl}"><div class="hf-top"><span>${label}</span><span class="num"><b>${hm(used)}</b> of ${hm(max)}</span></div>
      <div class="hf-bar"><i style="width:${Math.min(100, pct)}%"></i></div>${note ? `<small${bad ? ' class="bad"' : ""}>${note}</small>` : ""}</div>`;
  };
  const [w7, w28] = [L.find(x => x[0] === 7), L.find(x => x[0] === 28)];
  box.innerHTML = `<a class="hf-head" href="#fdtl"><span><b>FDTL for the next flight duty</b><small>${esc(when(d.start).replace(/^./, c => c.toUpperCase()))} · ${esc(d.label)} · report ${clock(d.start)}</small></span><span class="chev" aria-hidden="true"></span></a>
    ${row("Flight duty period (FDP)", d.fdp, d.maxFdp)}
    ${row("Flight time", d.ft, d.maxFt, `${d.landings} landing${d.landings === 1 ? "" : "s"} of ${d.maxL}${d.landings > d.maxL ? ": over the limit" : ""}`, d.landings > d.maxL)}
    ${row("Flight time, 7 days", ft(7), w7[1] * 60)}
    ${row("Flight time, 28 days", ft(28), w28[1] * 60)}
    ${row("Duty period, 7 days", du(7), w7[2] * 60)}
    <small class="hf-foot">Counting this duty, from your saved roster.</small>`;
  box.hidden = false;
}

function render(){ ftlCard(engine()); }
function start(){

  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return; // iPhone test only for now: not in the Android app yet
  render();
  setInterval(() => { if (!document.hidden) render(); }, 60e3);
  addEventListener("hashchange", () => { if (location.hash === "#home" || !location.hash) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  addEventListener("storage", render);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__now = {render};
})();
