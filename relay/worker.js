// Calendar relay and error reports for Salary Calculator (Cloudflare Worker).
// GET  /?url=…  fetches your roster calendar link and passes it straight back to the app.
//               Nothing is stored or logged. Only calendar hosts in HOSTS can be fetched,
//               so it can't be used as an open proxy.
// POST /report  takes an automatic error report from the app and files it as a GitHub issue
//               in REPORT_REPO (a repeat of the same error is added to its issue as a comment).
//               Needs the Worker secret GH_TOKEN: a GitHub token allowed to write issues there.
//               Without it, reports are accepted and dropped.
// Only the app's website may use either.
const APP = "https://b737trainer.github.io";
const HOSTS = [/(^|\.)icloud\.com$/i, /^calendar\.google\.com$/i, /(^|\.)cae\.com$/i, /(^|\.)airroster\.com$/i];

const REPORT_REPO_DEFAULT = "B737TRAINER/Salary-Calculator-Reports"; // private

export default {
  async fetch(req, env = {}, ctx) {
    const cors = { "Access-Control-Allow-Origin": APP, "Vary": "Origin", "Cache-Control": "no-store" };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" } });
    const origin = req.headers.get("Origin");
    if (origin && origin !== APP) return new Response("Forbidden", { status: 403 });
    if (req.method === "POST" && new URL(req.url).pathname === "/report") {
      if (origin !== APP) return new Response("Forbidden", { status: 403 });
      const job = fileReport(req, env).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return new Response(null, { status: 204, headers: cors });
    }
    if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: cors });

    let target;
    try {
      const raw = new URL(req.url).searchParams.get("url") || "";
      target = new URL(raw.replace(/^webcals?:\/\//i, "https://"));
    } catch { return new Response("Bad link", { status: 400, headers: cors }); }
    if (target.protocol !== "https:" || !HOSTS.some(h => h.test(target.hostname)))
      return new Response("This calendar host isn't allowed", { status: 403, headers: cors });

    let r;
    try { r = await fetch(target.toString(), { headers: { "Accept": "text/calendar" }, redirect: "follow" }); }
    catch { return new Response("Couldn't reach the calendar", { status: 502, headers: cors }); }
    const body = await r.text();
    if (!r.ok || !body.includes("BEGIN:VCALENDAR")) return new Response("That link didn't return a calendar", { status: 502, headers: cors });
    return new Response(body, { headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8" } });
  }
};

// ---------- Error reports ----------
// Remove anything that could be personal, whatever the app sent.
const scrub = (v, n = 300) => String(v == null ? "" : v)
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
  .replace(/\b(?:https?|webcals?):\/\/(?!b737trainer\.github\.io)[^\s)"'`]+/gi, "[link]")
  .replace(/\d{6,}/g, "[number]")
  .replace(/[`<>]/g, "'")
  .slice(0, n);
// Roster lines arrive as their layout only (letters A, digits 9); anything else is dropped.
const shapeOnly = v => typeof v === "string" && /^[A9\s:.,\-–\/|()+*#'&]*$/.test(v) ? v.slice(0, 200) : null;

async function fileReport(req, env) {
  const text = await req.text();
  if (text.length > 6000) return;
  let r; try { r = JSON.parse(text); } catch { return; }
  if (!r || typeof r !== "object") return;
  const kind = ["crash", "roster", "calendar"].includes(r.kind) ? r.kind : "other";
  const msg = scrub(r.msg, 300) || "(no message)";
  const rep = {
    kind, msg, where: scrub(r.where, 300), ver: scrub(r.ver, 10), device: scrub(r.device, 80), page: scrub(r.page, 20),
    source: scrub(r.source, 40), items: Number.isFinite(+r.items) ? +r.items : 0,
    unread: Array.isArray(r.unread) ? r.unread.map(shapeOnly).filter(Boolean).slice(0, 6) : []
  };
  // One error type is filed at most once an hour, and each sender at most 20 times an hour.
  const sig = await hash(kind + "|" + msg.replace(/\d+/g, "9") + "|" + rep.where.split(" ")[0]);
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  if (await seen("sig/" + sig, 3600, 1) || await seen("ip/" + await hash(ip), 3600, 20)) return;
  if (!env.GH_TOKEN) return;
  const repo = env.REPORT_REPO || REPORT_REPO_DEFAULT;
  const gh = (path, method = "GET", body) => fetch("https://api.github.com/repos/" + repo + path, { method,
    headers: { "Authorization": "Bearer " + env.GH_TOKEN, "Accept": "application/vnd.github+json", "User-Agent": "salary-calculator-relay", "X-GitHub-Api-Version": "2022-11-28", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const when = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
  const details = [
    `**When:** ${when}`, `**App version:** ${rep.ver}`, `**Device:** ${rep.device}`, `**Screen:** ${rep.page}`,
    rep.where && `**Where in the code:** \`${rep.where}\``,
    rep.source && `**Roster source:** ${rep.source}`, rep.items ? `**Items read:** ${rep.items}` : "",
    rep.unread.length && "**Layout of the lines that couldn't be read** (letters shown as A, digits as 9):\n```\n" + rep.unread.join("\n") + "\n```"
  ].filter(Boolean).join("\n");
  const list = await gh("/issues?state=open&labels=auto-report&per_page=100");
  const open = list.ok ? (await list.json()).find(i => i.title.includes("[" + sig + "]")) : null;
  if (open) { await gh(`/issues/${open.number}/comments`, "POST", { body: "Happened again.\n\n" + details }); return; }
  const label = { crash: "App error", roster: "Roster problem", calendar: "Calendar link problem", other: "Problem" }[kind];
  await gh("/issues", "POST", { title: `${label}: ${msg.slice(0, 90)} [${sig}]`, labels: ["auto-report"],
    body: `Automatic report from the Salary Calculator app.\n\n**Message:** ${msg}\n${details}\n\n_Sent automatically. It holds no roster text, names, pay or calendar links._` });
}
async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 4).map(b => b.toString(16).padStart(2, "0")).join("");
}
// Counts recent uses with the Worker's cache; true once `max` is reached within `secs`.
async function seen(key, secs, max) {
  if (typeof caches === "undefined" || !caches.default) return false;
  const k = new Request("https://relay.internal/" + key);
  const hit = await caches.default.match(k), n = hit ? +(await hit.text()) || 0 : 0;
  if (n >= max) return true;
  await caches.default.put(k, new Response(String(n + 1), { headers: { "Cache-Control": "max-age=" + secs } }));
  return false;
}
