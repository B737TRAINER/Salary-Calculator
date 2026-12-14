// CrewVault's new address is crewvault.pages.dev. A website's data stays with its address, so pilots who use the
// old address (b737trainer.github.io) get a card that carries everything across: rosters, logbook, contract,
// history, settings, calendar link and crew code.
// - Android and browsers: the data goes in the part of the link after "#", which browsers never send to any
//   server; the new address reads it on the phone, saves it, and removes it from the link.
// - iPhone home-screen icon: each icon keeps its own storage, so the data is copied, Safari opens the new address
//   to add its icon, and the new icon's "Restore my data" pastes it (the same steps as the earlier icon update).
(() => {
"use strict";
const NEW = window.__cvMoveTo || "https://crewvault.pages.dev/";
const OLD = window.__cvMoveFrom || "b737trainer.github.io";
const MINE = k => /^(aix-|srcdr|cv-|sr-)/.test(k) && !/^(aix-mv-|cv-move|cv-page-reload-)/.test(k);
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
  c.hidden = false; return c;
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
      ? `Safari is opening ${name}: tap Share, then Add to Home Screen. Open the new CrewVault icon and tap Restore my data. Then delete this old icon.`
      : `Open CrewVault at ${name} and add it to your home screen from there. Then delete this old icon. Your data here stays as it is.`,
    [["Open " + name, () => open(NEW)], ["Move again", move, true]]);
  if (!had){ card("CrewVault has moved", `CrewVault now lives at ${name}. Open it there and add it to your home screen.`, [["Open " + name, () => open(NEW)]]); return; }
  if (raw("cv-move-sent")){ later(); return; }
  card("CrewVault has moved", `CrewVault now lives at ${name}. Move my data takes your rosters, logbook, contract, history and settings across. Nothing is uploaded: it goes from this phone to this phone.`,
    [["Move my data", move]]);
}

// ---------- The new address: data arriving in the link ----------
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
    keys().forEach(k => { try { localStorage.removeItem(k); } catch(e){} });
    ks.forEach(k => setRaw(k, o[k])); setRaw("cv-move-in", "1");
    location.reload(); return true;
  }
}
function newSide(){
  if (raw("cv-move-in") === "1"){
    let ask = null; window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); ask = e; });
    const add = () => { if (ask){ ask.prompt(); ask = null; return; }
      toast(ios ? "Tap Share, then Add to Home Screen." : "Open the browser menu (⋮), then Install app or Add to Home screen."); };
    const done = () => { setRaw("cv-move-in", "2"); close(); };
    if (alone){ card("All set", "Your data has moved to CrewVault's new address. You can delete the old CrewVault icon now.", [["OK", done, true]]); return; }
    card("Your data has moved", ios
        ? "Add CrewVault to your home screen from here: tap Share, then Add to Home Screen. Then delete the old CrewVault icon."
        : "Add CrewVault to your home screen from here, then delete the old CrewVault icon.",
      [["Add to home screen", add], ["Done", done, true]]);
  }
}

const isOld = location.hostname === OLD;
if (!isOld && arrive()) return;
const start = () => { if (isOld){ const m = $("mv-card"); if (m) m.remove(); oldSide(); } else newSide(); }; // one card at a time
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
