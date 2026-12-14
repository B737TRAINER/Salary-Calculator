// CrewVault Test's new address is crewvault.pages.dev. A website's data stays with its address, so pilots who use the
// old address (b737trainer.github.io) get a card that carries everything across: rosters, logbook, contract,
// history, settings, calendar link and crew code.
// - Android and browsers: the data goes in the part of the link after "#", which browsers never send to any
//   server; the new address reads it on the phone, saves it, and removes it from the link.
// - iPhone home-screen icon: each icon keeps its own storage, so the data is copied, Safari opens the new address
//   to add its icon, and the new icon's "Restore my data" pastes it (the same steps as the earlier icon update).
(() => {
"use strict";
const NEW = window.__cvMoveTo || "https://crewvault.pages.dev/crewvault-test/";
const OLD = window.__cvMoveFrom || "b737trainer.github.io";
const MINE = k => /^(aix-|srcdr|cvt?-|sr-)/.test(k) && !/^(aix-mv-|cv-move|cv-page-reload-|cv-test-noreport)/.test(k);
const $ = id => document.getElementById(id);
const raw = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const setRaw = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
const keys = () => { const a = []; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (MINE(k)) a.push(k); } } catch(e){} return a; };
const hasData = () => keys().some(k => !/^(aix-(theme|festive)|cv-last-ver)$/.test(k));
const had = hasData(); // checked as this file loads, before the app saves its first settings
const pack = () => { const o = {}; keys().forEach(k => o[k] = raw(k)); return "CREWVAULT1:" + btoa(unescape(encodeURIComponent(JSON.stringify(o)))); };
const unpack = t => { const m = String(t || "").replace(/\s+/g, "").match(/CREWVAULT1:([A-Za-z0-9+/=_-]+)/); if (!m) return null;
  try { const o = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))); return o && typeof o === "object" ? o : null; } catch(e){ return null; } };
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const alone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const toast = t => { if (window.toast) window.toast(t); };

function card(title, text, buttons){
  let c = $("mv2-card");
  if (!c){ c = document.createElement("div"); c.id = "mv2-card"; c.className = "card mv-card"; c.setAttribute("role", "status");
    const home = $("v-home"), at = $("mv-card") || (home && home.querySelector(".card")); if (!home) return;
    if (at && at.parentNode) at.parentNode.insertBefore(c, at); else home.prepend(c); }
  c.innerHTML = `<img src="cv-icon-180.png" width="52" height="52" alt=""><div><b></b><p></p><div class="mv-btns"></div></div>`;
  c.querySelector("b").textContent = title; c.querySelector("p").textContent = text;
  const box = c.querySelector(".mv-btns");
  buttons.forEach(([label, fn, plain]) => { const b = document.createElement("button"); b.type = "button"; b.className = plain ? "pill" : "btn-tinted";
    b.textContent = label; b.addEventListener("click", fn); box.appendChild(b); });
  if (location.hostname === OLD){ // the old address closes: say when, on every card there
    const l = document.createElement("p"); l.className = "mv2-link"; l.innerHTML = "New link: <a></a>";
    const href = l.querySelector("a"); href.href = NEW; href.target = "_blank"; href.rel = "noopener"; href.textContent = NEW.replace(/^https?:\/\//, "").replace(/\/$/, "");
    href.addEventListener("click", e => { if (ios && alone){ e.preventDefault(); location.href = "x-safari-" + NEW; } });
    c.querySelector("div").insertBefore(l, box);
    const n = document.createElement("p"); n.className = "mv2-end"; n.textContent = endNote(); c.querySelector("div").insertBefore(n, box); }
  c.hidden = false; return c;
}
const END = new Date(window.__cvMoveEnd || "2026-12-21T00:00:00+05:30"); // 7 days after the move notice went out
function endNote(){
  const days = Math.ceil((END - Date.now()) / 864e5), on = END.toLocaleDateString("en-GB", {day: "numeric", month: "short", timeZone: "Asia/Kolkata"});
  return days > 1 ? `This old test link will stop working in ${days} days (on ${on}). Move your data before then.`
    : days === 1 ? `This old test link will stop working tomorrow (${on}). Move your data now.`
    : "This old test link is closing. Move your data now.";
}
const close = () => { const c = $("mv2-card"); if (c) c.remove(); };

// ---------- The old address ----------
function oldSide(){
  const name = NEW.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const open = url => { if (ios && alone) location.href = "x-safari-" + url; else { const w = window.open(url, "_blank"); if (!w) location.href = url; } };
  const move = async () => {
    const data = pack(); setRaw("cv-move-sent", "1");
    try { await navigator.clipboard.writeText(data); } catch(e){}
    if (ios && alone){ open(NEW + "?add=1"); later(); return; } // the new icon's Restore my data pastes it
    open(NEW + "?moved=1#" + data.replace(/\+/g, "-").replace(/\//g, "_")); later();
  };
  const later = () => card("Your data is on its way", ios && alone
      ? `Safari is opening the new link: tap Share, then Add to Home Screen. Open the new CrewVault Test icon and tap Restore my data. Then delete this old icon.`
      : `Open the new link and add it to your home screen from there. Then delete this old icon. Your data here stays as it is.`,
    [["Open " + name, () => open(NEW)], ["Move again", move, true]]);
  if (!had){ card("CrewVault Test has moved", `Open the new link and add it to your home screen.`, [["Open " + name, () => open(NEW)]]); return; }
  if (raw("cv-move-sent")){ later(); return; }
  card("CrewVault Test has moved", `Move my data takes your rosters, logbook, contract, history and settings across. Nothing is uploaded: it goes from this phone to this phone.`,
    [["Move my data", move]]);
}

// ---------- The new address: data arriving in the link ----------
function bring(o, ks){ keys().forEach(k => { try { localStorage.removeItem(k); } catch(e){} }); ks.forEach(k => setRaw(k, o[k])); setRaw("cv-move-in", "1"); }

// Restore my data, on the Home card: the data copied by Move my data on the old CrewVault Test, pasted here.
function restore(c){
  const use = t => { const o = unpack(t); if (!o){ toast("That isn't CrewVault data. On the old CrewVault Test, tap Move my data (or Move again), then come back."); return; }
    const ks = Object.keys(o).filter(k => MINE(k) && typeof o[k] === "string");
    if (!ks.length){ toast("The copied data is empty."); return; }
    if (hasData() && !confirm("Replace the data here with the data from the old CrewVault Test?")) return;
    bring(o, ks); toast("Data restored. Restarting…"); setTimeout(() => location.reload(), 700); };
  return async () => {
    try { const t = await navigator.clipboard.readText(); if (/CREWVAULT1:/.test(t)) return use(t); } catch(e){}
    let box = c.querySelector(".mv2-paste");
    if (!box){ box = document.createElement("div"); box.className = "mv2-paste";
      box.innerHTML = '<textarea rows="3" placeholder="Touch and hold here, then tap Paste"></textarea><button type="button" class="btn-tinted">Load data</button>';
      c.querySelector(".mv-btns").before(box);
      const ta = box.querySelector("textarea");
      box.querySelector("button").addEventListener("click", () => use(ta.value));
      ta.addEventListener("input", () => { if (/CREWVAULT1:[A-Za-z0-9+/=_-]{20,}/.test(ta.value)) use(ta.value); }); }
    box.querySelector("textarea").focus(); toast("Touch and hold the box, tap Paste, then Load data.");
  };
}

// Runs as soon as this file loads (before the rest of the app), so the app starts with the moved data.
function arrive(){
  const h = location.hash.slice(1);
  if (/^CREWVAULT1:/.test(h)){
    const o = unpack(h.replace(/-/g, "+").replace(/_/g, "/"));
    history.replaceState(null, "", location.pathname + location.search.replace(/([?&])moved=1&?/, "$1").replace(/[?&]$/, "")); // the data leaves the link at once
    if (!o){ toast("The moved data couldn't be read. On the old address, tap Move my data again."); return; }
    const ks = Object.keys(o).filter(k => MINE(k) && typeof o[k] === "string");
    if (!ks.length){ toast("No data came across. On the old address, tap Move my data again."); return; }
    if (hasData() && !confirm("Replace the data at this address with the data from the old address?")) return;
    bring(o, ks); location.reload(); return true;
  }
}
function newSide(){
  const st = raw("cv-move-in");
  if (st === "1"){ // the data has just arrived
    let ask = null; window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); ask = e; });
    const add = () => { if (ask){ ask.prompt(); ask = null; return; }
      toast(ios ? "Tap Share, then Add to Home Screen." : "Open the browser menu (⋮), then Install app or Add to Home screen."); };
    const done = () => { setRaw("cv-move-in", "2"); close(); };
    if (alone){ card("All set", "Your data has moved to CrewVault Test's new address. You can delete the old CrewVault Test icon now.", [["OK", done, true]]); return; }
    card("Your data has moved", ios
        ? "Add CrewVault Test to your home screen from here: tap Share, then Add to Home Screen. Then delete the old CrewVault Test icon."
        : "Add CrewVault Test to your home screen from here, then delete the old CrewVault Test icon.",
      [["Add to home screen", add], ["Done", done, true]]);
    return;
  }
  if (st) return; // moved, or not needed
  if (ios && !alone && /[?&]add=1/.test(location.search)) return; // Safari, adding the new icon: that card shows instead
  const c = card("CrewVault Test has moved here", "Used CrewVault Test at its old address? On the old CrewVault Test, tap Move my data. Then come back here and tap Restore my data: your rosters, logbook, contract, calendar link and settings come across.", []);
  if (!c) return;
  // A first-open question covers this card: offer the restore inside it too (the answers come with the data).
  const al = $("al-dlg"), go = restore(c);
  if (al && !al.querySelector(".mv2-al")){ const b = document.createElement("button"); b.type = "button"; b.className = "mv2-al";
    b.textContent = "Restore my data from the old CrewVault Test";
    b.addEventListener("click", () => { window.__cvRestoring = true; al.close(); go(); });
    (al.querySelector(".al-btns") || al).appendChild(b); }
  const box = c.querySelector(".mv-btns");
  [["Restore my data", go], ["Not needed", () => { setRaw("cv-move-in", "3"); close(); }, true]].forEach(([label, fn, plain]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = plain ? "pill" : "btn-tinted"; b.textContent = label; b.addEventListener("click", fn); box.appendChild(b); });
}

const isOld = location.hostname === OLD;
if (!isOld && arrive()) return;
const start = () => { if (isOld){ const m = $("mv-card"); if (m) m.remove(); oldSide(); } else { if (!(ios && !alone && /[?&]add=1/.test(location.search))){ const m = $("mv-card"); if (m) m.remove(); } newSide(); } }; // one card at a time
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
