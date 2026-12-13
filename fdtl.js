// CrewVault — FDTL: block time flown in the last 7, 14, 28, 90 and 365 days against the flight time limits.
// Worked out on the phone from the roster saved here (srcdr-hist). Positioning (DH) sectors are not flight time.
// A guide only: the operator's own FDTL records are what count.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const HIST_KEY = "srcdr-hist";
const LIMITS = [[7, 35], [14, 65], [28, 100], [90, 300], [365, 1000]]; // days, hours
const hm = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const day = d => d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
// The saved roster, plus logbook sectors the roster doesn't already have (same route within three hours).
const items = () => {
  let a = []; try { a = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  const lb = window.CVLog ? window.CVLog.flights() : [];
  const dup = l => a.some(e => e.kind === "flight" && e.route === l.route && Math.abs(new Date(e.start || e.date) - new Date(l.start)) < 3 * 36e5);
  // On dates a logbook covers, the logbook is the record: roster flights there count only if the logbook has them too.
  const utcDay = e => { try { return new Date(e.start || e.date).toISOString().slice(0, 10); } catch(x){ return ""; } };
  const inLog = e => window.CVLog && e.kind === "flight" && window.CVLog.covered(utcDay(e));
  const logHas = e => lb.some(l => l.route === e.route && Math.abs(new Date(e.start || e.date) - new Date(l.start)) < 3 * 36e5);
  return a.filter(e => !inLog(e) || logHas(e)).concat(lb.filter(l => !dup(l)));
};
const when = e => new Date(e.start || e.date);
const counts = e => e.kind === "flight" && !/^DH/i.test(e.role || "") && (e.mins || 0) > 0;

function render(){
  const box = $("ftl-list"); if (!box) return;
  const now = new Date(), all = items(), fl = all.filter(counts).filter(e => when(e) <= now);
  const first = all.length ? new Date(Math.min(...all.map(e => +when(e)))) : null;
  box.innerHTML = LIMITS.map(([d, h]) => {
    const from = new Date(now); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (d - 1)); // today and the d − 1 days before it
    const used = fl.filter(e => when(e) >= from).reduce((a, e) => a + e.mins, 0), lim = h * 60;
    const pct = Math.round(used / lim * 100), left = lim - used;
    const lvl = pct >= 100 ? "over" : pct >= 85 ? "near" : "ok";
    const short = first && first > from; // the saved roster and logbook don't reach back to the start of this window
    return `<div class="ftl-row ftl-${lvl}">
      <div class="ftl-top"><b>${d} days</b><span class="num">${hm(used)} <small>/ ${h}:00</small></span></div>
      <div class="ftl-bar" role="progressbar" aria-label="${d} days: ${pct}% of ${h} hours" aria-valuenow="${Math.min(pct, 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(pct, 100)}%"></i></div>
      <div class="ftl-sub"><span>${pct}% used</span><span>${left >= 0 ? hm(left) + " left" : hm(-left) + " over the limit"}</span></div>
      ${short ? `<small class="ftl-note">Your saved flying starts on ${day(first)}, so flying before that isn't counted.</small>` : ""}
    </div>`;
  }).join("");
  $("ftl-empty").hidden = fl.length > 0;
}
function start(){
  addEventListener("hashchange", () => { if (location.hash === "#fdtl") render(); });
  addEventListener("storage", e => { if (e.key === HIST_KEY || e.key === "cv-logbook") render(); });
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__fdtl = {render, LIMITS};
})();
