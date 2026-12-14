// Automatic error reports for CrewVault.
// When something goes wrong (a crash, or a roster the app can't read), a short report is sent
// to the app's relay, which files it for the developer. A report never holds roster text,
// names, hotels, pay figures or calendar links: roster lines are sent as their layout only
// (letters become A, digits 9), so a line's format can be fixed without seeing its contents.
// Reports are always on (the Settings switch was removed). Only test copies set cv-test-noreport to stay quiet.
(() => {
"use strict";
// Whether this is a first visit (nothing saved yet), checked before the app saves anything.
try { let n = 0; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (/^(aix-|srcdr)/.test(k) && !/^aix-(theme|mv-|airline|noreport)/.test(k)) n++; } window.__freshInstall = n === 0; } catch(e){ window.__freshInstall = false; }
const URL_ = "https://roster-relay.sanjay7dudi.workers.dev/report";
const OFF_KEY = "cv-test-noreport";
try { localStorage.removeItem("aix-noreport"); } catch(e){} // the old Settings switch: reports are on for everyone now
const MAX = 5; // reports a session
const sent = new Set();
let count = 0;

const enabled = () => { try { return localStorage.getItem(OFF_KEY) !== "1"; } catch(e){ return true; } };
// Remove anything that could be personal: emails, links, long numbers, quoted text.
const scrub = s => String(s == null ? "" : s)
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
  .replace(/\b(?:https?|webcals?):\/\/(?!b737trainer\.github\.io|crewvault\.pages\.dev)[^\s)"']+/gi, "[link]")
  .replace(/\d{6,}/g, "[number]")
  .replace(/"[^"]{40,}"/g, '"[text]"')
  .slice(0, 600);
// The shape of a roster line: "1046 02:19 04:27 DEL - IXR OB" → "9999 99:99 99:99 AAA - AAA AA"
const shape = s => String(s || "").replace(/[A-Za-z]/g, "A").replace(/\d/g, "9").replace(/[ \t]+/g, " ").slice(0, 200);
const ver = () => { const v = window.APP_VERSION_NUM; return v ? String(v) : "?"; };
function device(){
  const u = navigator.userAgent || "";
  const os = /iPhone|iPad|iPod/.test(u) ? "iOS " + ((u.match(/OS (\d+[_\d]*)/) || [])[1] || "").replace(/_/g, ".")
    : /Android/.test(u) ? "Android " + ((u.match(/Android ([\d.]+)/) || [])[1] || "")
    : /Mac OS X/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "Other";
  const br = /CriOS|Chrome\//.test(u) && !/Edg/.test(u) ? "Chrome" : /Edg/.test(u) ? "Edge" : /FxiOS|Firefox/.test(u) ? "Firefox" : /Safari/.test(u) ? "Safari" : "Other";
  const app = matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "home screen app" : "browser";
  return `${os.trim()} · ${br} · ${app}`;
}
// Only the file name and line of each step, so the code location is known.
const frames = st => String(st || "").split("\n").map(l => (l.match(/([\w-]+\.js):(\d+)(?::(\d+))?/) || [])[0]).filter(Boolean).slice(0, 6).join(" ← ");

function report(kind, message, extra){
  try {
    if (!enabled() || count >= MAX || !navigator.onLine) return;
    const msg = scrub(message);
    const sig = kind + "|" + msg.replace(/\d+/g, "9").slice(0, 120);
    if (sent.has(sig)) return; sent.add(sig); count++;
    const body = JSON.stringify(Object.assign({kind, msg, ver: ver(), device: device(), page: (location.hash || "#home").slice(0, 20)},
      extra || {}));
    fetch(URL_, {method: "POST", body, keepalive: true, mode: "cors", headers: {"Content-Type": "text/plain"}}).catch(() => {});
  } catch(e){}
}
window.addEventListener("error", e => {
  if (!e || !e.message) return; // a file that failed to load: not a code error
  // Safari shows errors from browser extensions (ad blockers, password managers) as a bare "Script error."
  // with no file or line. They never come from the app's own files, so they are not reported.
  if (/^Script error\.?$/i.test(e.message) && !e.filename && !e.lineno) return;
  if (e.filename && !/b737trainer\.github\.io|crewvault\.pages\.dev|localhost|127\.0\.0\.1/.test(e.filename)) return; // browser extensions
  report("crash", e.message, {where: frames(e.error && e.error.stack) || `${(e.filename || "").split("/").pop()}:${e.lineno}`});
});
window.addEventListener("unhandledrejection", e => {
  const r = e && e.reason; report("crash", (r && r.message) || String(r), {where: frames(r && r.stack)});
});
window.AppReport = {
  // Roster problems: counts and the layout of unread lines only.
  roster(problem, info){
    info = info || {};
    report("roster", problem, {source: scrub(info.source || ""), unread: (info.unread || []).slice(0, 6).map(shape), items: info.items | 0});
  },
  error(kind, err){ report(kind, (err && err.message) || String(err), {where: frames(err && err.stack)}); },
  enabled,
  _shape: shape, _scrub: scrub
};
})();
