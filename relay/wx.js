// Weather for a sector (part of the roster-relay Worker): METAR and TAF from aviationweather.gov (NOAA, free and public).
// GET /wx?ids=VIDP,VERC,…  (up to 30 ICAO codes) → {at, metar: [{id, raw}], taf: [{id, raw}]}
// Only the app's own websites may ask. Answers are kept in the Worker's cache for 5 minutes, so the same airports
// asked by many pilots are fetched from aviationweather.gov once. Nothing about the pilot is sent or kept.
const AWC = "https://aviationweather.gov/api/data/";
const okIds = s => [...new Set(String(s || "").toUpperCase().split(",").map(x => x.trim()).filter(x => /^[A-Z][A-Z0-9]{3}$/.test(x)))].slice(0, 30).sort();

async function grab(kind, ids) {
  const r = await fetch(`${AWC}${kind}?ids=${ids.join(",")}&format=json${kind === "metar" ? "&hours=3" : ""}`, { headers: { "User-Agent": "CrewVault-relay", "Accept": "application/json" } });
  if (r.status === 204) return [];
  if (!r.ok) throw new Error("awc " + r.status);
  const t = await r.text(); if (!t.trim()) return [];
  const list = JSON.parse(t), out = [], seen = new Set();
  // Several reports per airport come back in no particular order: take the newest of each.
  const time = x => kind === "metar" ? +x.obsTime || Date.parse(x.reportTime) / 1000 || 0 : Date.parse(x.issueTime) || +x.issueTime || 0;
  const sorted = (Array.isArray(list) ? list : []).slice().sort((a, b) => time(b) - time(a));
  for (const x of sorted) {
    const id = String(x.icaoId || x.stationId || x.station_id || "").toUpperCase();
    const raw = String(kind === "metar" ? x.rawOb || x.raw_text || x.rawText || "" : x.rawTAF || x.raw_text || x.rawText || "").replace(/\s+/g, " ").trim();
    if (!id || !raw || seen.has(id)) continue;
    seen.add(id); out.push({ id, raw });
  }
  return out;
}

export async function wx(req, ctx, cors) {
  const json = (v, status = 200, age = 0) => new Response(JSON.stringify(v), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": age ? "public, max-age=" + age : "no-store" } });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const ids = okIds(new URL(req.url).searchParams.get("ids"));
  if (!ids.length) return json({ error: "No airports" }, 400);
  const key = new Request("https://relay.internal/wx/" + ids.join(","));
  const cache = typeof caches !== "undefined" && caches.default;
  if (cache) { const hit = await cache.match(key); if (hit) return json(await hit.json(), 200, 300); }
  let metar, taf;
  try { [metar, taf] = await Promise.all([grab("metar", ids), grab("taf", ids)]); }
  catch (e) { return json({ error: "Weather couldn't be loaded from aviationweather.gov. Try again in a minute." }, 502); }
  const body = { at: Date.now(), metar, taf };
  if (cache) { const job = cache.put(key, new Response(JSON.stringify(body), { headers: { "Cache-Control": "max-age=300" } })); if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
  return json(body, 200, 300);
}
