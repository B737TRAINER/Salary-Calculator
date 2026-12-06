// Calendar relay for Salary Calculator Sr Cmdr (Cloudflare Worker).
// It fetches your roster calendar link and passes it straight back to the app.
// Nothing is stored or logged. Only the app's website may use it, and only
// calendar hosts in HOSTS can be fetched, so it can't be used as an open proxy.
const APP = "https://b737trainer.github.io";
const HOSTS = [/(^|\.)icloud\.com$/i, /^calendar\.google\.com$/i, /(^|\.)cae\.com$/i, /(^|\.)airroster\.com$/i];

export default {
  async fetch(req) {
    const cors = { "Access-Control-Allow-Origin": APP, "Vary": "Origin", "Cache-Control": "no-store" };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET" } });
    if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: cors });
    const origin = req.headers.get("Origin");
    if (origin && origin !== APP) return new Response("Forbidden", { status: 403 });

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
