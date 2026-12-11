// CrewVault Test (Android only): a roster shared to the app from another app, or opened with it.
// Text is read like Paste roster; a calendar file or PDF like Choose file. Nothing leaves the phone.
(() => {
"use strict";
const $ = id => document.getElementById(id);
function openSheet(){ const imp = $("imp"); if (imp && imp.hidden){ const b = document.querySelector("[data-open-import]"); if (b) b.click(); } }
function toFile(d){
  const bin = atob(d.b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  let name = d.name || "roster", mime = d.mime || "";
  const head = String.fromCharCode.apply(null, bytes.subarray(0, 64));
  // Some apps share a calendar or PDF with no clear type: tell them apart by their first bytes.
  if (/^%PDF/.test(head)){ mime = "application/pdf"; if (!/\.pdf$/i.test(name)) name += ".pdf"; }
  else if (/BEGIN:VCALENDAR/.test(head)){ mime = "text/calendar"; if (!/\.ics$/i.test(name)) name += ".ics"; }
  return new File([bytes], name, {type: mime});
}
window.__cvShare = d => {
  openSheet();
  setTimeout(() => {
    if (d.error){ $("rmsg").textContent = "That file is too big to read. Share the Schedule Summary PDF or calendar (.ics) file."; return; }
    if (typeof d.text === "string"){ window.__roster.loadText(d.text); return; }
    const f = toFile(d);
    if (f.type !== "application/pdf" && f.type !== "text/calendar" && !/\.(pdf|ics)$/i.test(f.name)){
      // Not a PDF or calendar: try it as text (a roster copied into a .txt file).
      f.text().then(t => window.__roster.loadText(t)); return; }
    const dt = new DataTransfer(); dt.items.add(f);
    const input = $("rf"); input.files = dt.files; input.dispatchEvent(new Event("change", {bubbles: true}));
  }, 350);
};
})();
