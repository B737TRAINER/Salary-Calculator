// CrewVault accounts (sign in with a 6-digit code sent to any email address), backup and sync, and family view.
//
// POST /acct/start   {email}               sends a 6-digit code to that address (valid 10 minutes, 5 tries)
// POST /acct/verify  {email, code, device} checks the code; creates the account on first sign-in; returns a session token
// GET  /acct/me                            the account: email, when the backup was last saved, family members
// GET  /acct/data    PUT /acct/data        the backup: one JSON document, encrypted before it is stored
// PUT  /acct/roster  {name, roster}        the roster family and friends see (the pilots' names, never SAP IDs)
// POST /acct/family  {label}               a share code for one family member (at most 10)
// DELETE /acct/family/<id>                 stops sharing with that family member at once
// POST /acct/signout                       ends this phone's session; POST /acct/delete removes the account and all its data
// GET  /family/view  (X-Family-Code)       a family member's read-only view of the roster
// Friends (both people have accounts; each sees the other's roster from the start of this month; at most 50 friends):
// PUT  /acct/profile {name, airline, role, searchable}   how other pilots see you, and whether they can find you by name
// GET  /acct/search?q=…                     pilots who chose to be findable, by name
// GET  /acct/person/<id>                    one pilot's public profile (name, airline, role, friends) and whether you're friends
// GET  /acct/friends                        friends, requests sent and received, and your friend code
// POST /acct/friends/add {id | code}        sends a friend request (or accepts theirs, if they already asked you)
// POST /acct/friends/accept {id}  POST /acct/friends/decline {id}  DELETE /acct/friends/<id> (unfriend or cancel)
// POST /acct/friends/newcode                a new friend code (the old one stops working)
// GET  /acct/friends/rosters                every friend's roster, from the start of this month
// Phone number (optional, with consent; shown only to pilots rostered on the same flight who shared theirs too):
// GET  /acct/phone/config                   which ways of checking the number are switched on, and the consent wording
// POST /acct/phone/wa-start {phone, name, consent, v}   sends a 6-digit code on WhatsApp
// POST /acct/phone/wa-verify {phone, code, name, consent, v}
// POST /acct/phone/firebase {idToken, name, consent, v} the number checked by Firebase SMS on the phone
// GET  /acct/consents                      your own consent record
// DELETE /acct/phone                        withdraws consent and removes the number (the record of both is kept, encrypted)
// GET  /acct/crewphones                     numbers of pilots on my flights (2 days back to 32 ahead)
// eGCA ID (optional, with consent), for the eGCA e-Logbook's other-pilot field:
// GET  /acct/egca/config                    the consent wording
// PUT  /acct/egca {id, flights, search, name, consent, v}   saves it; flights: pilots on the same flight get it;
//                                           search: signed-in pilots who shared theirs can find it by name
// DELETE /acct/egca                         withdraws consent and removes it (the record of both is kept, encrypted)
// GET  /acct/crewegca                       eGCA IDs of pilots on my flights (183 days back to 2 ahead) who chose flights
// GET  /acct/egca/search?q=…                eGCA IDs of pilots who chose search, by name (only if you shared yours)
//
// Settings (Cloudflare: Workers > roster-relay > Settings > Variables and Secrets):
//   RESEND_API_KEY  secret: sends the code emails (resend.com)
//   MAIL_FROM       text, for example: CrewVault <login@crewvault.in>
//   ACCOUNT_SECRET  secret: any long random text; the encryption keys and session signatures come from it
//   Phone codes by SMS (Firebase): FIREBASE_PROJECT_ID, FIREBASE_API_KEY (text; the web app's public config), FIREBASE_APP_ID
//   Phone codes on WhatsApp: WA_TOKEN (secret), WA_PHONE_ID (text), WA_TEMPLATE (text, default crewvault_code)
//
// Nothing here is readable without ACCOUNT_SECRET: backups and family rosters are stored encrypted (AES-GCM),
// with a key of their own for each account. Email addresses are kept only to send the codes.

const MAX_FAMILY = 10, MAX_FRIENDS = 50, MAX_SESSIONS = 10, MAX_DATA = 1_500_000, MAX_ROSTER = 400_000;
const CODE_MINUTES = 10, CODE_TRIES = 5;
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const tb64 = b => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const FAM_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I
const famCode = () => [...rand(8)].map(x => FAM_ABC[x % 32]).join("");
const normFam = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const normEmail = s => String(s || "").trim().toLowerCase();
const okEmail = e => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e);
const okPhone = p => /^\+[1-9]\d{7,14}$/.test(p);
const normPhone = s => { const d = String(s || "").replace(/[^\d+]/g, ""); return d.startsWith("+") ? "+" + d.slice(1).replace(/\+/g, "") : /^[6-9]\d{9}$/.test(d) ? "+91" + d : "+" + d; };
// The consent a pilot ticks before adding a phone number. A new wording gets a new number; the record keeps the exact text agreed to.
const CONSENT = { v: 1, text: "I agree that CrewVault keeps my verified phone number and shows it only to pilots rostered on the same flight as me, so we can contact each other about that flight. A record of this consent is kept with my name, email address and phone number. I can withdraw it any time in Settings, which removes my number." };
// The consent a pilot ticks before sharing their eGCA ID. The record keeps the exact text agreed to.
const EGCA_CONSENT = { v: 1, text: "I agree that CrewVault keeps my eGCA ID and shares it, as I choose, with pilots rostered on the same flight as me and, if I turn it on, with signed-in CrewVault pilots who search for me by name and have shared their own eGCA ID, so they can fill it in their eGCA e-Logbook. A record of this consent is kept with my name, email address and eGCA ID. I can change or withdraw it any time in Settings, which removes my eGCA ID." };
const okEgca = s => /^[A-Z]{4,6}\d{8,12}$/.test(s);
// Pilots are matched by name: "LAST, FIRST" in a roster and "Capt First Last" in CrewVault are the same person.
const TITLES = new Set(["CAPT", "CAPTAIN", "CPT", "FO", "SFO", "FIRST", "OFFICER", "MR", "MRS", "MS", "DR", "CP", "PIC"]);
const nameToks = n => [...new Set(String(n || "").toUpperCase().replace(/[^A-Z]+/g, " ").split(" ").filter(w => w.length > 1 && !TITLES.has(w)))];
function sameName(a, b) {
  const x = nameToks(a), y = nameToks(b); if (!x.length || !y.length) return false;
  const shared = x.filter(w => y.includes(w)).length;
  return shared >= 2 || (shared === 1 && x.length === 1 && y.length === 1);
}
// One key per flight: day (India time), flight number and departure airport, so two pilots on the same flight get the same key.
const flightKey = e => { const t = Date.parse(e.start || e.date); const no = String(e.name || "").toUpperCase().replace(/\s+/g, ""), dep = String(e.route || "").toUpperCase().split(/[^A-Z]+/)[0] || "";
  return t && /\d/.test(no) && dep ? sha("fx|" + istDay(t) + "|" + no + "|" + dep) : null; };

// Encryption key for one account, worked out from ACCOUNT_SECRET (HKDF), so no key is ever stored.
async function keyFor(env, acct, use) {
  const base = await crypto.subtle.importKey("raw", enc.encode(env.ACCOUNT_SECRET), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("crewvault-v1"), info: enc.encode(use + ":" + acct) },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(env, acct, use, text) {
  const iv = rand(12), ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(env, acct, use), enc.encode(text));
  return { iv: tb64(iv), ct: tb64(new Uint8Array(ct)) };
}
async function open(env, acct, use, box) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(box.iv) }, await keyFor(env, acct, use), ub64(box.ct));
  return dec.decode(pt);
}

const gate = env => env.ACCOUNTS.get(env.ACCOUNTS.idFromName("gate"));
const vault = (env, acct) => env.VAULTS.get(env.VAULTS.idFromName("acct:" + acct));
const call = async (stub, path, body) => {
  const r = await stub.fetch("https://do" + path, { method: "POST", body: JSON.stringify(body || {}) });
  return { status: r.status, json: await r.json() };
};

// Called by worker.js for /acct/* and /family/view. `cors` already holds the allowed origin.
export async function accounts(req, env, path, cors) {
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (!env.ACCOUNTS || !env.VAULTS || !env.ACCOUNT_SECRET) return json({ error: "Accounts aren't switched on yet." }, 503);
  const ip = await sha("ip|" + (req.headers.get("CF-Connecting-IP") || "?"));
  let body = {};
  if (req.method === "POST" || req.method === "PUT") {
    const t = await req.text();
    if (t.length > MAX_DATA + 10_000) return json({ error: "That's too much data." }, 413);
    try { body = t ? JSON.parse(t) : {}; } catch { return json({ error: "Bad request" }, 400); }
  }

  if (path === "/family/view" && req.method === "GET") {
    const code = normFam(req.headers.get("X-Family-Code"));
    if (code.length !== 8) return json({ error: "Enter the 8-character code." }, 400);
    const r = await call(gate(env), "/family-find", { ip, code: await sha("fam|" + code) });
    if (r.status !== 200) return json(r.json, r.status);
    const v = await call(vault(env, r.json.acct), "/get", { what: "roster" });
    if (!v.json.box) return json({ name: r.json.name || "", label: r.json.label, updatedAt: 0, roster: [] });
    const doc = readRoster(await open(env, r.json.acct, "roster", v.json.box));
    return json({ name: v.json.name || "", label: r.json.label, updatedAt: v.json.updatedAt, roster: doc.list, changes: doc.changes });
  }

  if (path === "/acct/start" && req.method === "POST") {
    const email = normEmail(body.email);
    if (!okEmail(email)) return json({ error: "That email address doesn't look right." }, 400);
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({ error: "Sign-in emails aren't set up yet." }, 503);
    const code = String(100000 + (new Uint32Array(rand(4).buffer)[0] % 900000));
    const r = await call(gate(env), "/code-new", { ip, em: await sha("em|" + email), codeHash: await sha("code|" + email + "|" + code) });
    if (r.status !== 200) return json(r.json, r.status);
    const sent = await sendCode(env, email, code);
    if (!sent) return json({ error: "The email couldn't be sent. Try again in a minute." }, 502);
    return json({ ok: true, minutes: CODE_MINUTES });
  }

  if (path === "/acct/verify" && req.method === "POST") {
    const email = normEmail(body.email), code = String(body.code || "").replace(/\D/g, "");
    if (!okEmail(email) || code.length !== 6) return json({ error: "Enter the 6-digit code from the email." }, 400);
    const token = b64u(rand(32));
    const r = await call(gate(env), "/code-check", { ip, email, em: await sha("em|" + email), codeHash: await sha("code|" + email + "|" + code),
      tok: await sha("tok|" + token), device: String(body.device || "").slice(0, 60), newAcct: b64u(rand(12)) });
    if (r.status !== 200) return json(r.json, r.status);
    return json({ token, email, created: r.json.created, isNew: r.json.isNew });
  }

  // Everything below needs a signed-in phone.
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in." }, 401);
  const who = await call(gate(env), "/whoami", { tok: await sha("tok|" + token) });
  if (who.status !== 200) return json({ error: "You've been signed out. Please sign in again." }, 401);
  const { acct, email } = who.json, v = vault(env, acct);

  if (path === "/acct/me" && req.method === "GET") {
    const meta = await call(v, "/meta");
    return json({ email, created: who.json.created, family: who.json.family, sessions: who.json.sessions, data: meta.json.data, roster: meta.json.roster,
      profile: who.json.profile, friends: who.json.friends, requests: who.json.requests, phone: who.json.phone, name: who.json.name, egca: who.json.egca });
  }
  if (path === "/acct/data" && req.method === "GET") {
    const r = await call(v, "/get", { what: "data" });
    if (!r.json.box) return json({ updatedAt: 0, data: null });
    return json({ updatedAt: r.json.updatedAt, device: r.json.device || "", data: JSON.parse(await open(env, acct, "data", r.json.box)) });
  }
  if (path === "/acct/data" && req.method === "PUT") {
    const text = JSON.stringify(body.data || {});
    if (text.length > MAX_DATA) return json({ error: "The backup is too big." }, 413);
    const r = await call(v, "/put", { what: "data", base: +body.base || 0, force: !!body.force, device: String(body.device || "").slice(0, 60),
      box: await seal(env, acct, "data", text), size: text.length });
    return json(r.json, r.status);
  }
  if (path === "/acct/roster" && req.method === "PUT") {
    const roster = Array.isArray(body.roster) ? body.roster.slice(0, 1500).map(cleanDuty).filter(Boolean) : [];
    const old = await call(v, "/get", { what: "roster" });
    const prev = old.json.box ? readRoster(await open(env, acct, "roster", old.json.box)) : null;
    const diff = prev ? changesOf(prev.list, roster) : [];
    const changes = diff.length ? { at: Date.now(), items: diff } : prev ? prev.changes : null;
    const text = JSON.stringify({ v: 2, list: roster, changes });
    if (text.length > MAX_ROSTER) return json({ error: "The roster is too big." }, 413);
    const r = await call(v, "/put", { what: "roster", force: true, name: String(body.name || "").slice(0, 40), box: await seal(env, acct, "roster", text), size: text.length });
    if (r.status === 200 && who.json.phone) await call(gate(env), "/fx-set", { acct, keys: await flightKeys(roster) });
    if (r.status === 200 && who.json.egca && who.json.egca.flights) await call(gate(env), "/gx-set", { acct, keys: await flightKeys(roster, 183) });
    return json(r.json, r.status);
  }
  if (path === "/acct/family" && req.method === "POST") {
    const code = famCode();
    const r = await call(gate(env), "/family-add", { acct, label: String(body.label || "Family").slice(0, 30), code: await sha("fam|" + normFam(code)) });
    if (r.status !== 200) return json(r.json, r.status);
    return json({ ...r.json, code: code.slice(0, 4) + "-" + code.slice(4) });
  }
  const del = path.match(/^\/acct\/family\/([A-Za-z0-9_-]{4,20})$/);
  if (del && req.method === "DELETE") return json((await call(gate(env), "/family-del", { acct, id: del[1] })).json);
  if (path === "/acct/signout" && req.method === "POST") {
    await call(gate(env), "/signout", { acct, tok: await sha("tok|" + token), all: !!body.all });
    return json({ ok: true });
  }
  if (path === "/acct/delete" && req.method === "POST") {
    await call(v, "/wipe");
    await call(gate(env), "/delete", { acct });
    return json({ ok: true });
  }
  // ---------- Phone number (optional): verified by SMS (Firebase) or WhatsApp, shown only to pilots on the same flight ----------
  if (path === "/acct/phone/config" && req.method === "GET") {
    const fb = env.FIREBASE_PROJECT_ID && env.FIREBASE_API_KEY ? { apiKey: env.FIREBASE_API_KEY, authDomain: env.FIREBASE_AUTH_DOMAIN || env.FIREBASE_PROJECT_ID + ".firebaseapp.com", projectId: env.FIREBASE_PROJECT_ID, appId: env.FIREBASE_APP_ID || "" } : null;
    return json({ sms: !!fb, whatsapp: !!(env.WA_TOKEN && env.WA_PHONE_ID), firebase: fb, consent: CONSENT });
  }
  const phoneBody = () => {
    const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (nameToks(name).length < 1 || name.length < 2) return { error: "Enter your name as it is on the roster." };
    if (body.consent !== true || +body.v !== CONSENT.v) return { error: "Tick the box to agree before adding your number." };
    return { name };
  };
  const phoneDone = async (phone, via, name) => {
    const r = await call(gate(env), "/phone-set", { acct, phone: { num: phone, via, at: Date.now(), v: CONSENT.v }, name, ph: await sha("ph|" + phone) });
    if (r.status !== 200) return json(r.json, r.status);
    await call(v, "/log", { box: await seal(env, acct, "consent", JSON.stringify({ action: "given", at: Date.now(), v: CONSENT.v, text: CONSENT.text, name, email, phone, via })) });
    const old = await call(v, "/get", { what: "roster" }); // flights already shared count straight away
    if (old.json.box) await call(gate(env), "/fx-set", { acct, keys: await flightKeys(readRoster(await open(env, acct, "roster", old.json.box)).list) });
    return json({ ok: true, phone: { num: phone, via, at: Date.now(), v: CONSENT.v }, name });
  };
  if (path === "/acct/phone/wa-start" && req.method === "POST") {
    const ok = phoneBody(); if (ok.error) return json(ok, 400);
    const phone = normPhone(body.phone); if (!okPhone(phone)) return json({ error: "Enter your mobile number with its country code, for example +91 98765 43210." }, 400);
    if (!env.WA_TOKEN || !env.WA_PHONE_ID) return json({ error: "WhatsApp codes aren't set up yet." }, 503);
    const code = String(100000 + (new Uint32Array(rand(4).buffer)[0] % 900000));
    const r = await call(gate(env), "/phone-code-new", { acct, ip, ph: await sha("ph|" + phone), phone, h: await sha("pcode|" + acct + "|" + phone + "|" + code) });
    if (r.status !== 200) return json(r.json, r.status);
    if (!(await sendWhatsApp(env, phone, code))) return json({ error: "The WhatsApp message couldn't be sent. Check the number has WhatsApp, or use SMS." }, 502);
    return json({ ok: true, minutes: CODE_MINUTES });
  }
  if (path === "/acct/phone/wa-verify" && req.method === "POST") {
    const ok = phoneBody(); if (ok.error) return json(ok, 400);
    const phone = normPhone(body.phone), code = String(body.code || "").replace(/\D/g, "");
    if (!okPhone(phone) || code.length !== 6) return json({ error: "Enter the 6-digit code from WhatsApp." }, 400);
    const r = await call(gate(env), "/phone-code-check", { acct, ip, h: await sha("pcode|" + acct + "|" + phone + "|" + code) });
    if (r.status !== 200) return json(r.json, r.status);
    return phoneDone(phone, "whatsapp", ok.name);
  }
  if (path === "/acct/phone/firebase" && req.method === "POST") {
    const ok = phoneBody(); if (ok.error) return json(ok, 400);
    if (!env.FIREBASE_PROJECT_ID) return json({ error: "SMS codes aren't set up yet." }, 503);
    const t = await firebasePhone(env, String(body.idToken || ""));
    if (!t) return json({ error: "The SMS check didn't go through. Try again." }, 401);
    return phoneDone(t, "sms", ok.name);
  }
  if (path === "/acct/phone" && req.method === "DELETE") {
    const r = await call(gate(env), "/phone-del", { acct });
    if (r.json.phone) await call(v, "/log", { box: await seal(env, acct, "consent", JSON.stringify({ action: "withdrawn", at: Date.now(), v: r.json.phone.v, name: r.json.name || "", email, phone: r.json.phone.num })) });
    return json({ ok: true });
  }
  if (path === "/acct/consents" && req.method === "GET") { // your own consent record: what you agreed to, and when
    const l = (await call(v, "/logs")).json.list;
    return json({ records: await Promise.all(l.map(async x => JSON.parse(await open(env, acct, "consent", x.box)))) });
  }
  // The pilots on my flights who shared their number: they must have the same flight in their own roster,
  // and be listed by name on that flight in mine. Only pilots who shared their own number can see others'.
  if (path === "/acct/crewphones" && req.method === "GET") {
    if (!who.json.phone) return json({ error: "Add your own phone number to see the numbers of pilots on your flights." }, 403);
    const old = await call(v, "/get", { what: "roster" }); if (!old.json.box) return json({ pilots: [] });
    const from = Date.now() - 2 * 864e5, to = Date.now() + 32 * 864e5, items = [];
    for (const e of readRoster(await open(env, acct, "roster", old.json.box)).list) {
      const t = Date.parse(e.start || e.date); if (e.kind !== "flight" || !(t >= from && t <= to) || !(e.pilots || []).length) continue;
      const key = await flightKey(e); if (key) items.push({ key, flight: e.name, day: istDay(t), crew: e.pilots.map(p => p.name) });
    }
    const r = await call(gate(env), "/fx-find", { acct, items: items.slice(0, 120).map(i => ({ key: i.key, crew: i.crew })) });
    if (r.status !== 200) return json(r.json, r.status);
    return json({ pilots: r.json.found.map(f => ({ flight: items[f.i].flight, day: items[f.i].day, crewName: f.crewName, name: f.name, phone: f.phone })) });
  }

  // ---------- eGCA ID (optional, with consent) ----------
  if (path === "/acct/egca/config" && req.method === "GET") return json({ consent: EGCA_CONSENT });
  if (path === "/acct/egca" && req.method === "PUT") {
    const id = String(body.id || "").replace(/\s+/g, "").toUpperCase(), name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!okEgca(id)) return json({ error: "An eGCA ID looks like IPLTM2020012345: letters, then numbers." }, 400);
    if (name.length < 3) return json({ error: "Enter your name as it shows on the roster." }, 400);
    if (body.consent !== true || +body.v !== EGCA_CONSENT.v) return json({ error: "Tick the consent to share your eGCA ID." }, 400);
    const flights = body.flights !== false, search = !!body.search;
    if (!flights && !search) return json({ error: "Choose who can see your eGCA ID, or remove it." }, 400);
    const egca = { id, flights, search, at: Date.now(), v: EGCA_CONSENT.v };
    const r = await call(gate(env), "/egca-set", { acct, egca, name }); if (r.status !== 200) return json(r.json, r.status);
    await call(v, "/log", { box: await seal(env, acct, "consent", JSON.stringify({ action: "egca-given", at: Date.now(), v: EGCA_CONSENT.v, text: EGCA_CONSENT.text, name, email, egca: id, flights, search })) });
    const old = await call(v, "/get", { what: "roster" });
    await call(gate(env), "/gx-set", { acct, keys: flights && old.json.box ? await flightKeys(readRoster(await open(env, acct, "roster", old.json.box)).list, 183) : [] });
    return json({ ok: true, egca, name });
  }
  if (path === "/acct/egca" && req.method === "DELETE") {
    const r = await call(gate(env), "/egca-del", { acct });
    if (r.json.egca) await call(v, "/log", { box: await seal(env, acct, "consent", JSON.stringify({ action: "egca-withdrawn", at: Date.now(), v: r.json.egca.v, name: r.json.name || "", email, egca: r.json.egca.id })) });
    return json({ ok: true });
  }
  // eGCA IDs of the pilots on my flights: same matching as phone numbers (the flight in both rosters, the name on it in mine),
  // over the last 6 months. Only pilots who shared their own eGCA ID can see others'.
  if (path === "/acct/crewegca" && req.method === "GET") {
    if (!who.json.egca) return json({ error: "Share your own eGCA ID to see the eGCA IDs of pilots on your flights." }, 403);
    const old = await call(v, "/get", { what: "roster" }); if (!old.json.box) return json({ pilots: [] });
    const from = Date.now() - 183 * 864e5, to = Date.now() + 2 * 864e5, items = [];
    for (const e of readRoster(await open(env, acct, "roster", old.json.box)).list) {
      const t = Date.parse(e.start || e.date); if (e.kind !== "flight" || !(t >= from && t <= to) || !(e.pilots || []).length) continue;
      const key = await flightKey(e); if (key) items.push({ key, flight: e.name, day: istDay(t), crew: e.pilots.map(p => p.name) });
    }
    const r = await call(gate(env), "/gx-find", { acct, items: items.slice(-600).map(i => ({ key: i.key, crew: i.crew })) });
    if (r.status !== 200) return json(r.json, r.status);
    const it = items.slice(-600);
    return json({ pilots: r.json.found.map(f => ({ flight: it[f.i].flight, day: it[f.i].day, crewName: f.crewName, name: f.name, egca: f.egca })) });
  }
  if (path === "/acct/egca/search" && req.method === "GET") {
    if (!who.json.egca) return json({ error: "Share your own eGCA ID to search for other pilots' eGCA IDs." }, 403);
    const q = String(new URL(req.url).searchParams.get("q") || "").slice(0, 60);
    const r = await call(gate(env), "/egca-search", { acct, q }); return json(r.json, r.status);
  }

  // ---------- Friends ----------
  const G = (p, b) => call(gate(env), p, { acct, ...b });
  if (path === "/acct/profile" && req.method === "PUT") {
    const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (name.length < 2) return json({ error: "Enter your name as other pilots know you." }, 400);
    const r = await G("/profile", { profile: { name, airline: String(body.airline || "").slice(0, 30), role: String(body.role || "").slice(0, 30), searchable: body.searchable !== false } });
    return json(r.json, r.status);
  }
  if (path === "/acct/search" && req.method === "GET") {
    const q = new URL(req.url).searchParams.get("q") || "";
    const r = await G("/search", { q }); return json(r.json, r.status);
  }
  const person = path.match(/^\/acct\/person\/([A-Za-z0-9_-]{6,20})$/);
  if (person && req.method === "GET") { const r = await G("/person", { pid: person[1] }); return json(r.json, r.status); }
  if (path === "/acct/friends" && req.method === "GET") { const r = await G("/friends"); return json(r.json, r.status); }
  if (path === "/acct/friends/add" && req.method === "POST") {
    const code = normFam(body.code);
    const r = await G("/friend-add", { pid: body.id ? String(body.id) : "", code: code ? await sha("inv|" + code) : "" });
    return json(r.json, r.status);
  }
  if ((path === "/acct/friends/accept" || path === "/acct/friends/decline") && req.method === "POST") {
    const r = await G(path === "/acct/friends/accept" ? "/friend-accept" : "/friend-decline", { pid: String(body.id || "") }); return json(r.json, r.status);
  }
  const unf = path.match(/^\/acct\/friends\/([A-Za-z0-9_-]{6,20})$/);
  if (unf && req.method === "DELETE") { const r = await G("/friend-remove", { pid: unf[1] }); return json(r.json, r.status); }
  if (path === "/acct/friends/newcode" && req.method === "POST") {
    const code = famCode(); const r = await G("/invite-new", { code, h: await sha("inv|" + code) }); return json(r.json, r.status);
  }
  if (path === "/acct/friends/rosters" && req.method === "GET") {
    const r = await G("/friends-accts"); if (r.status !== 200) return json(r.json, r.status);
    const from = monthStart();
    const out = await Promise.all(r.json.friends.map(async f => {
      try {
        const x = await call(vault(env, f.acct), "/get", { what: "roster" });
        if (!x.json.box) return { id: f.id, name: f.name, airline: f.airline, role: f.role, updatedAt: 0, roster: [], changes: null };
        const doc = readRoster(await open(env, f.acct, "roster", x.json.box));
        return { id: f.id, name: f.name, airline: f.airline, role: f.role, updatedAt: x.json.updatedAt,
          roster: doc.list.filter(e => e.kind !== "rest" && (Date.parse(e.start || e.date) || 0) >= from), changes: doc.changes }; // rest times are for family only
      } catch { return { id: f.id, name: f.name, airline: f.airline, role: f.role, updatedAt: 0, roster: [], changes: null }; }
    }));
    return json({ friends: out });
  }
  return json({ error: "Not found" }, 404);
}

// India time: the start of this month (rosters are shared from then on), and the day a duty falls on.
const IST = 330 * 60e3;
const monthStart = () => { const d = new Date(Date.now() + IST); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST; };
const istDay = t => new Date(t + IST).toISOString().slice(0, 10);
// Older rosters were stored as a plain list; newer ones also carry the latest changes.
const readRoster = t => { const x = JSON.parse(t); return Array.isArray(x) ? { list: x, changes: null } : { list: x.list || [], changes: x.changes || null }; };
// What changed from today on, day by day, for the "Roster updated" note.
function changesOf(prev, next) {
  const today = istDay(Date.now()), by = list => { const m = new Map(); for (const e of list) { const t = Date.parse(e.start || e.date); if (!t || e.kind === "rest") continue; // rest times are not roster changes
    const d = istDay(t); if (d < today) continue; if (!m.has(d)) m.set(d, []); m.get(d).push(e.kind === "flight" ? `${e.name} ${String(e.route || "").replace(/[–-]/g, "→")}` : e.kind === "hotel" || e.kind === "stay" ? `Layover ${e.stn || ""}`.trim() : String(e.name || e.kind).replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ")); } return m; };
  const a = by(prev), b = by(next), days = [...new Set([...a.keys(), ...b.keys()])].sort(), out = [];
  for (const d of days) { const x = (a.get(d) || []).join(", "), y = (b.get(d) || []).join(", "); if (x !== y) out.push({ day: d, was: x, now: y }); }
  return out.slice(0, 15);
}

// Only what family and friends need to see: the duty, its times and places, and the pilots' names. No SAP IDs, no pay.
function cleanDuty(e) {
  if (!e || typeof e !== "object") return null;
  const s = (v, n) => v == null ? "" : String(v).slice(0, n), t = v => v && !isNaN(Date.parse(v)) ? new Date(v).toISOString() : "";
  const kind = ["flight", "off", "ground", "hotel", "stay", "rest"].includes(e.kind) ? e.kind : "other";
  return { kind, name: s(e.name, 40), route: s(e.route, 20), stn: s(e.stn, 6), date: t(e.date), start: t(e.start), arr: t(e.arr), dep: t(e.dep),
    role: kind === "flight" && /^DH/i.test(e.role || "") ? "DH" : "", ac: s(e.ac, 12), reg: s(e.reg, 8), intl: !!e.intl, nights: +e.nights || 0,
    // The pilots on the flight, by name and seat only: never SAP IDs (and cabin crew are not kept by the app at all).
    pilots: e.crew && Array.isArray(e.crew.cockpit) ? e.crew.cockpit.slice(0, 5).map(c => ({ pos: s(c && c.pos, 8), name: s(c && c.name, 60) })).filter(c => c.name) : [] };
}

async function flightKeys(list, days = 3) {
  const from = Date.now() - days * 864e5, keys = new Set();
  for (const e of list) { const t = Date.parse(e.start || e.date); if (e.kind === "flight" && t >= from) { const k = await flightKey(e); if (k) keys.add(k); } }
  return [...keys].slice(0, days > 3 ? 900 : 200);
}
// WhatsApp Cloud API: an approved "authentication" template with the code in the text and on its copy-code button.
async function sendWhatsApp(env, phone, code) {
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${env.WA_PHONE_ID}/messages`, { method: "POST", headers: { "Authorization": "Bearer " + env.WA_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: phone.slice(1), type: "template", template: { name: env.WA_TEMPLATE || "crewvault_code", language: { code: env.WA_LANG || "en" },
        components: [{ type: "body", parameters: [{ type: "text", text: code }] }, { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }] } }) });
    return r.ok;
  } catch { return false; }
}
// Firebase sends the SMS and checks the code on the phone; it then gives a signed token naming the verified number.
// Its signature is checked against Google's published keys, for this Firebase project only, and must be fresh.
let fbKeys = null;
const b64uDec = s => ub64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
async function firebasePhone(env, tok) {
  try {
    const [h, p, sig] = tok.split("."); if (!sig) return null;
    const head = JSON.parse(dec.decode(b64uDec(h))), pay = JSON.parse(dec.decode(b64uDec(p))), now = Date.now() / 1000, proj = env.FIREBASE_PROJECT_ID;
    if (head.alg !== "RS256" || pay.aud !== proj || pay.iss !== "https://securetoken.google.com/" + proj || !pay.sub || pay.exp < now || pay.iat > now + 60 || now - (pay.auth_time || 0) > 600) return null;
    if (!fbKeys || fbKeys.exp < Date.now() || !fbKeys.keys.some(k => k.kid === head.kid)) {
      const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
      fbKeys = { keys: (await r.json()).keys || [], exp: Date.now() + 3600e3 };
    }
    const jwk = fbKeys.keys.find(k => k.kid === head.kid); if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const good = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64uDec(sig), enc.encode(h + "." + p));
    return good && okPhone(pay.phone_number || "") ? pay.phone_number : null;
  } catch { return null; }
}

async function sendCode(env, email, code) {
  const text = `Your CrewVault sign-in code is ${code}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email: nobody can sign in without the code.`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:420px;margin:auto;padding:24px;color:#14213d">
<p style="font-size:15px;margin:0 0 16px">Your CrewVault sign-in code:</p>
<p style="font-size:34px;font-weight:700;letter-spacing:8px;margin:0 0 16px;color:#0f1f44">${code}</p>
<p style="font-size:13px;color:#555;margin:0">It works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email: nobody can sign in without the code.</p></div>`;
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { "Authorization": "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [email], subject: `${code} is your CrewVault code`, text, html }) });
    return r.ok;
  } catch { return false; }
}

// One place for sign-in codes, sessions and family codes (keys are hashes; the email address is kept to show it back).
export class AccountGate {
  constructor(state) { this.st = state.storage; }
  async fetch(req) {
    const p = new URL(req.url).pathname, b = await req.json(), now = Date.now();
    const out = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
    const hour = Math.floor(now / 3600e3);
    const bump = async (k, max) => { const n = (await this.st.get(k)) || 0; if (n >= max) return false; await this.st.put(k, n + 1); return true; };
    if (Math.random() < 0.02) await this.tidy(hour);

    if (p === "/code-new") {
      if (!(await bump(`r:ip:${b.ip}:${hour}`, 20)) || !(await bump(`r:em:${b.em}:${hour}`, 5)))
        return out({ error: "Too many codes asked for. Try again in an hour." }, 429);
      await this.st.put("c:" + b.em, { h: b.codeHash, exp: now + CODE_MINUTES * 60e3, tries: 0 });
      return out({ ok: true });
    }
    if (p === "/code-check") {
      if (((await this.st.get(`r:bad:${b.ip}:${hour}`)) || 0) >= 30) return out({ error: "Too many wrong codes. Try again in an hour." }, 429);
      const c = await this.st.get("c:" + b.em);
      if (!c || c.exp < now) return out({ error: "That code has expired. Ask for a new one." }, 401);
      if (c.h !== b.codeHash) {
        c.tries++; await bump(`r:bad:${b.ip}:${hour}`, 1e9);
        if (c.tries >= CODE_TRIES) { await this.st.delete("c:" + b.em); return out({ error: "Too many wrong codes. Ask for a new one." }, 401); }
        await this.st.put("c:" + b.em, c);
        return out({ error: `That code isn't right. ${CODE_TRIES - c.tries} tries left.` }, 401);
      }
      await this.st.delete("c:" + b.em);
      let e = await this.st.get("e:" + b.em), isNew = false;
      if (!e) { e = { acct: b.newAcct }; isNew = true; await this.st.put("e:" + b.em, e); }
      const a = (await this.st.get("a:" + e.acct)) || { email: b.email, em: b.em, created: now, sessions: [], family: [] };
      a.sessions.push({ tok: b.tok, device: b.device, at: now });
      while (a.sessions.length > MAX_SESSIONS) await this.st.delete("s:" + a.sessions.shift().tok);
      await this.st.put("a:" + e.acct, a);
      await this.st.put("s:" + b.tok, { acct: e.acct, at: now });
      return out({ created: a.created, isNew });
    }
    if (p === "/whoami") {
      const s = await this.st.get("s:" + b.tok); if (!s) return out({ error: "signed out" }, 401);
      const a = await this.st.get("a:" + s.acct); if (!a) return out({ error: "signed out" }, 401);
      return out({ acct: s.acct, email: a.email, created: a.created, sessions: a.sessions.map(x => ({ device: x.device, at: x.at })),
        family: a.family.map(f => ({ id: f.id, label: f.label, created: f.created, seen: f.seen || 0 })),
        profile: a.profile || null, friends: (a.friends || []).length, requests: (a.reqIn || []).length,
        phone: a.phone || null, name: a.name || "", egca: a.egca || null });
    }
    if (p === "/family-add") {
      const a = await this.st.get("a:" + b.acct);
      if (a.family.length >= MAX_FAMILY) return out({ error: `You can share with up to ${MAX_FAMILY} family members. Remove one first.` }, 409);
      const id = b64u(rand(6)), f = { id, label: b.label, code: b.code, created: now };
      a.family.push(f); await this.st.put("a:" + b.acct, a);
      await this.st.put("f:" + b.code, { acct: b.acct, id });
      return out({ id, label: f.label, created: now });
    }
    if (p === "/family-del") {
      const a = await this.st.get("a:" + b.acct), f = a.family.find(x => x.id === b.id);
      if (f) { await this.st.delete("f:" + f.code); a.family = a.family.filter(x => x.id !== b.id); await this.st.put("a:" + b.acct, a); }
      return out({ ok: true });
    }
    if (p === "/family-find") {
      if (((await this.st.get(`r:fam:${b.ip}:${hour}`)) || 0) >= 20) return out({ error: "Too many wrong codes. Try again in an hour." }, 429);
      const f = await this.st.get("f:" + b.code);
      if (!f) { await bump(`r:fam:${b.ip}:${hour}`, 1e9); return out({ error: "That code isn't right, or sharing was stopped." }, 404); }
      const a = await this.st.get("a:" + f.acct), m = a && a.family.find(x => x.id === f.id);
      if (!m) return out({ error: "That code isn't right, or sharing was stopped." }, 404);
      if (now - (m.seen || 0) > 600e3) { m.seen = now; await this.st.put("a:" + f.acct, a); }
      return out({ acct: f.acct, label: m.label });
    }
    if (p === "/signout") {
      const a = await this.st.get("a:" + b.acct);
      const gone = b.all ? a.sessions : a.sessions.filter(x => x.tok === b.tok);
      for (const x of gone) await this.st.delete("s:" + x.tok);
      a.sessions = a.sessions.filter(x => !gone.includes(x)); await this.st.put("a:" + b.acct, a);
      return out({ ok: true });
    }
    if (p === "/delete") {
      const a = await this.st.get("a:" + b.acct);
      if (a) {
        for (const x of a.sessions) await this.st.delete("s:" + x.tok);
        for (const f of a.family) await this.st.delete("f:" + f.code);
        for (const other of [...(a.friends || []).map(x => x.acct), ...(a.reqIn || []).map(x => x.acct), ...(a.reqOut || []).map(x => x.acct)]) {
          const o = await this.st.get("a:" + other); if (!o) continue;
          for (const k of ["friends", "reqIn", "reqOut"]) o[k] = (o[k] || []).filter(x => x.acct !== b.acct);
          await this.st.put("a:" + other, o);
        }
        if (a.pid) await this.st.delete("p:" + a.pid);
        if (a.phone) { await this.fxSet(b.acct, a, []); await this.st.delete("ph:" + a.phoneH); }
        if (a.egca) { await this.gxSet(b.acct, a, []); await this.gdirSet(b.acct, null); }
        await this.st.delete("pc:" + b.acct);
        if (a.inviteH) await this.st.delete("i:" + a.inviteH);
        await this.dirSet(a.pid, null);
        await this.st.delete("e:" + a.em); await this.st.delete("a:" + b.acct);
      }
      return out({ ok: true });
    }
    // ---------- Phone numbers ----------
    if (p === "/phone-code-new") {
      if (!(await bump(`r:pip:${b.ip}:${hour}`, 10)) || !(await bump(`r:pa:${b.acct}:${hour}`, 5)) || !(await bump(`r:pn:${b.ph}:${hour}`, 3)))
        return out({ error: "Too many codes asked for. Try again in an hour." }, 429);
      const other = await this.st.get("ph:" + b.ph); if (other && other !== b.acct) return out({ error: "This number is already on another CrewVault account." }, 409);
      await this.st.put("pc:" + b.acct, { h: b.h, exp: now + CODE_MINUTES * 60e3, tries: 0 });
      return out({ ok: true });
    }
    if (p === "/phone-code-check") {
      if (((await this.st.get(`r:bad:${b.ip}:${hour}`)) || 0) >= 30) return out({ error: "Too many wrong codes. Try again in an hour." }, 429);
      const c = await this.st.get("pc:" + b.acct);
      if (!c || c.exp < now) return out({ error: "That code has expired. Ask for a new one." }, 401);
      if (c.h !== b.h) {
        c.tries++; await bump(`r:bad:${b.ip}:${hour}`, 1e9);
        if (c.tries >= CODE_TRIES) { await this.st.delete("pc:" + b.acct); return out({ error: "Too many wrong codes. Ask for a new one." }, 401); }
        await this.st.put("pc:" + b.acct, c); return out({ error: `That code isn't right. ${CODE_TRIES - c.tries} tries left.` }, 401);
      }
      await this.st.delete("pc:" + b.acct); return out({ ok: true });
    }
    if (p === "/phone-set") {
      const a = await this.st.get("a:" + b.acct); if (!a) return out({ error: "signed out" }, 401);
      const other = await this.st.get("ph:" + b.ph); if (other && other !== b.acct) return out({ error: "This number is already on another CrewVault account." }, 409);
      if (a.phoneH && a.phoneH !== b.ph) await this.st.delete("ph:" + a.phoneH);
      a.phone = b.phone; a.phoneH = b.ph; a.name = b.name; await this.st.put("a:" + b.acct, a); await this.st.put("ph:" + b.ph, b.acct);
      return out({ ok: true });
    }
    if (p === "/phone-del") {
      const a = await this.st.get("a:" + b.acct); if (!a || !a.phone) return out({ ok: true });
      const was = { phone: a.phone, name: a.name };
      await this.fxSet(b.acct, a, []); await this.st.delete("ph:" + a.phoneH);
      delete a.phone; delete a.phoneH; await this.st.put("a:" + b.acct, a);
      return out({ ok: true, ...was });
    }
    if (p === "/fx-set") {
      const a = await this.st.get("a:" + b.acct); if (!a || !a.phone) return out({ ok: true });
      await this.fxSet(b.acct, a, b.keys || []); await this.st.put("a:" + b.acct, a); return out({ ok: true });
    }
    if (p === "/fx-find") {
      if (!(await bump(`r:fx:${b.acct}:${hour}`, 120))) return out({ error: "Too many lookups. Try again in an hour." }, 429);
      const found = [];
      for (let i = 0; i < (b.items || []).length; i++) {
        const it = b.items[i];
        for (const other of (await this.st.get("fx:" + it.key)) || []) {
          if (other === b.acct) continue;
          const o = await this.st.get("a:" + other); if (!o || !o.phone) continue;
          const c = (it.crew || []).find(n => sameName(o.name, n));
          if (c) found.push({ i, crewName: c, name: o.name, phone: o.phone.num });
        }
      }
      return out({ found });
    }

    // ---------- eGCA IDs ----------
    if (p === "/egca-set") {
      const a = await this.st.get("a:" + b.acct); if (!a) return out({ error: "signed out" }, 401);
      a.egca = b.egca; if (!a.name) a.name = b.name; a.egcaName = b.name; await this.st.put("a:" + b.acct, a);
      await this.gdirSet(b.acct, b.egca.search ? { name: b.name, airline: a.profile ? a.profile.airline : "", id: b.egca.id } : null);
      return out({ ok: true });
    }
    if (p === "/egca-del") {
      const a = await this.st.get("a:" + b.acct); if (!a || !a.egca) return out({ ok: true });
      const was = { egca: a.egca, name: a.egcaName || a.name };
      await this.gxSet(b.acct, a, []); await this.gdirSet(b.acct, null);
      delete a.egca; delete a.egcaName; await this.st.put("a:" + b.acct, a);
      return out({ ok: true, ...was });
    }
    if (p === "/gx-set") {
      const a = await this.st.get("a:" + b.acct); if (!a) return out({ ok: true });
      await this.gxSet(b.acct, a, a.egca && a.egca.flights ? b.keys || [] : []); await this.st.put("a:" + b.acct, a); return out({ ok: true });
    }
    if (p === "/gx-find") {
      if (!(await bump(`r:gx:${b.acct}:${hour}`, 60))) return out({ error: "Too many lookups. Try again in an hour." }, 429);
      const found = [], seen = new Map();
      for (let i = 0; i < (b.items || []).length; i++) {
        const it = b.items[i];
        for (const other of (await this.st.get("gx:" + it.key)) || []) {
          if (other === b.acct) continue;
          if (!seen.has(other)) seen.set(other, await this.st.get("a:" + other));
          const o = seen.get(other); if (!o || !o.egca || !o.egca.flights) continue;
          const nm = o.egcaName || o.name, c = (it.crew || []).find(n => sameName(nm, n));
          if (c) found.push({ i, crewName: c, name: nm, egca: o.egca.id });
        }
      }
      return out({ found });
    }
    if (p === "/egca-search") {
      if (!(await bump(`r:gs:${b.acct}:${hour}`, 60))) return out({ error: "Too many searches. Try again in an hour." }, 429);
      const words = String(b.q || "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
      if (!words.length || words.join("").length < 3) return out({ results: [] });
      const dir = (await this.st.get("gdir")) || [];
      const hits = dir.filter(x => x.acct !== b.acct && words.every(w => x.name.toLowerCase().split(/[^a-z]+/).some(n => n.startsWith(w)))).slice(0, 10);
      return out({ results: hits.map(x => ({ name: x.name, airline: x.airline || "", egca: x.id })) });
    }

    // ---------- Friends ----------
    if (p.startsWith("/profile") || p.startsWith("/search") || p.startsWith("/person") || p.startsWith("/friend") || p.startsWith("/invite")) {
      const me = await this.prep(b.acct); if (!me) return out({ error: "signed out" }, 401);
      const pub = x => ({ id: x.pid, name: x.profile ? x.profile.name : "", airline: x.profile ? x.profile.airline : "", role: x.profile ? x.profile.role : "" });
      const status = other => (me.friends || []).some(x => x.acct === other) ? "friend" : (me.reqOut || []).some(x => x.acct === other) ? "sent" : (me.reqIn || []).some(x => x.acct === other) ? "received" : "none";
      const byPid = async pid => { const id = await this.st.get("p:" + pid); return id ? { acct: id, a: await this.prep(id) } : null; };
      const saveMe = () => this.st.put("a:" + b.acct, me);

      if (p === "/profile") {
        me.profile = b.profile; await saveMe();
        await this.dirSet(me.pid, b.profile.searchable ? { pid: me.pid, ...pub(me) } : null);
        return out({ ok: true, profile: me.profile });
      }
      if (p === "/search") {
        const hour = Math.floor(now / 3600e3);
        if (!(await bump(`r:srch:${b.acct}:${hour}`, 200))) return out({ error: "Too many searches. Try again in an hour." }, 429);
        const words = String(b.q || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        if (!words.length || words.join("").length < 2) return out({ results: [] });
        const dir = (await this.st.get("dir")) || [];
        const hits = dir.filter(x => x.pid !== me.pid && words.every(w => x.name.toLowerCase().split(/[^a-z0-9]+/).some(n => n.startsWith(w)))).slice(0, 25);
        const res = [];
        for (const h of hits) { const id = await this.st.get("p:" + h.pid); res.push({ ...h, status: id ? status(id) : "none" }); }
        return out({ results: res });
      }
      if (p === "/person") {
        const x = await byPid(b.pid); if (!x || !x.a) return out({ error: "That pilot isn't on CrewVault any more." }, 404);
        const st = status(x.acct);
        if (!x.a.profile || (!x.a.profile.searchable && st === "none")) return out({ error: "That pilot isn't on CrewVault any more." }, 404);
        return out({ ...pub(x.a), friends: (x.a.friends || []).length, status: st });
      }
      if (p === "/friends") {
        const list = async arr => { const o = []; for (const f of arr || []) { const a = await this.st.get("a:" + f.acct); if (a) o.push({ ...pub(a), at: f.at }); } return o; };
        return out({ code: me.invite, profile: me.profile || null, friends: await list(me.friends), incoming: await list(me.reqIn), outgoing: await list(me.reqOut), max: MAX_FRIENDS });
      }
      if (p === "/friends-accts") {
        const o = []; for (const f of me.friends || []) { const a = await this.st.get("a:" + f.acct); if (a) o.push({ acct: f.acct, ...pub(a) }); }
        return out({ friends: o });
      }
      if (p === "/invite-new") {
        if (me.inviteH) await this.st.delete("i:" + me.inviteH);
        me.invite = b.code.slice(0, 4) + "-" + b.code.slice(4); me.inviteH = b.h;
        await this.st.put("i:" + b.h, b.acct); await saveMe();
        return out({ code: me.invite });
      }
      // add / accept / decline / remove
      let other = null;
      if (p === "/friend-add" && b.code) { const id = await this.st.get("i:" + b.code); if (id) other = { acct: id, a: await this.prep(id) }; }
      else if (b.pid) other = await byPid(b.pid);
      if (!other || !other.a) return out({ error: p === "/friend-add" && b.code ? "That friend code isn't right. Check it and try again." : "That pilot isn't on CrewVault any more." }, 404);
      if (other.acct === b.acct) return out({ error: "That's your own code." }, 400);
      const o = other.a, saveO = () => this.st.put("a:" + other.acct, o);
      const drop = (x, k, id) => { x[k] = (x[k] || []).filter(y => y.acct !== id); };
      const befriend = async () => {
        if ((me.friends || []).length >= MAX_FRIENDS) return out({ error: `You already have ${MAX_FRIENDS} friends. Remove one first.` }, 409);
        if ((o.friends || []).length >= MAX_FRIENDS) return out({ error: "Your friend already has the most friends allowed." }, 409);
        drop(me, "reqIn", other.acct); drop(me, "reqOut", other.acct); drop(o, "reqIn", b.acct); drop(o, "reqOut", b.acct);
        if (!me.friends.some(x => x.acct === other.acct)) me.friends.push({ acct: other.acct, at: now });
        if (!o.friends.some(x => x.acct === b.acct)) o.friends.push({ acct: b.acct, at: now });
        await saveMe(); await saveO(); return out({ ok: true, status: "friend", friend: pub(o) });
      };
      if (p === "/friend-add") {
        const st = status(other.acct);
        if (st === "friend") return out({ ok: true, status: "friend", friend: pub(o) });
        if (st === "received" || b.code) return befriend(); // they asked you already, or you have their code: friends straight away
        if ((me.reqOut || []).length >= 100) return out({ error: "Too many requests waiting. Cancel some first." }, 409);
        me.reqOut.push({ acct: other.acct, at: now }); o.reqIn.push({ acct: b.acct, at: now });
        await saveMe(); await saveO(); return out({ ok: true, status: "sent", friend: pub(o) });
      }
      if (p === "/friend-accept") { if (status(other.acct) !== "received") return out({ error: "There's no request from that pilot." }, 404); return befriend(); }
      if (p === "/friend-decline" || p === "/friend-remove") {
        for (const k of ["friends", "reqIn", "reqOut"]) { drop(me, k, other.acct); drop(o, k, b.acct); }
        await saveMe(); await saveO(); return out({ ok: true, status: "none" });
      }
    }
    return out({ error: "Not found" }, 404);
  }
  // An account's friend fields, its public id and its friend code, made the first time they are needed.
  async prep(acct) {
    const a = await this.st.get("a:" + acct); if (!a) return null;
    let changed = false;
    for (const k of ["friends", "reqIn", "reqOut"]) if (!Array.isArray(a[k])) { a[k] = []; changed = true; }
    if (!a.pid) { a.pid = b64u(rand(9)); await this.st.put("p:" + a.pid, acct); changed = true; }
    if (!a.invite) { const c = famCode(); a.invite = c.slice(0, 4) + "-" + c.slice(4); a.inviteH = await sha("inv|" + c); await this.st.put("i:" + a.inviteH, acct); changed = true; }
    if (changed) await this.st.put("a:" + acct, a);
    return a;
  }
  // The list of pilots who can be found by name (only those who chose to be).
  async dirSet(pid, entry) {
    if (!pid) return;
    const dir = ((await this.st.get("dir")) || []).filter(x => x.pid !== pid);
    if (entry) dir.push(entry);
    await this.st.put("dir", dir);
  }
  // The flight index: "fx:<flight key>" lists the accounts with that flight who shared their number.
  async fxSet(acct, a, keys) {
    const old = new Set(a.fx || []), now = new Set(keys);
    for (const k of old) if (!now.has(k)) { const l = ((await this.st.get("fx:" + k)) || []).filter(x => x !== acct); if (l.length) await this.st.put("fx:" + k, l); else await this.st.delete("fx:" + k); }
    for (const k of now) if (!old.has(k)) { const l = (await this.st.get("fx:" + k)) || []; if (!l.includes(acct)) { l.push(acct); await this.st.put("fx:" + k, l); } }
    a.fx = [...now];
  }
  // The eGCA flight index: "gx:<flight key>" lists the accounts with that flight who chose to share their eGCA ID on their flights.
  async gxSet(acct, a, keys) {
    const old = new Set(a.gx || []), now = new Set(keys);
    for (const k of old) if (!now.has(k)) { const l = ((await this.st.get("gx:" + k)) || []).filter(x => x !== acct); if (l.length) await this.st.put("gx:" + k, l); else await this.st.delete("gx:" + k); }
    for (const k of now) if (!old.has(k)) { const l = (await this.st.get("gx:" + k)) || []; if (!l.includes(acct)) { l.push(acct); await this.st.put("gx:" + k, l); } }
    a.gx = [...now];
  }
  // The eGCA IDs that can be found by name (only of pilots who chose that).
  async gdirSet(acct, entry) {
    const dir = ((await this.st.get("gdir")) || []).filter(x => x.acct !== acct);
    if (entry) dir.push({ acct, ...entry });
    await this.st.put("gdir", dir);
  }
  async tidy(hour) { // old rate counters and expired codes
    const old = [...(await this.st.list({ prefix: "r:", limit: 1000 })).keys()].filter(k => +k.split(":").pop() < hour);
    for (let i = 0; i < old.length; i += 128) await this.st.delete(old.slice(i, i + 128));
    const codes = [...(await this.st.list({ prefix: "c:", limit: 1000 }))].filter(([, v]) => v.exp < Date.now()).map(([k]) => k);
    for (let i = 0; i < codes.length; i += 128) await this.st.delete(codes.slice(i, i + 128));
  }
}

// One per account: its encrypted backup and its encrypted family roster.
export class AccountVault {
  constructor(state) { this.st = state.storage; }
  async fetch(req) {
    const p = new URL(req.url).pathname, b = await req.json(), now = Date.now();
    const out = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
    if (p === "/meta") {
      const d = await this.st.get("data"), r = await this.st.get("roster");
      return out({ data: d ? { updatedAt: d.updatedAt, device: d.device, size: d.size } : null, roster: r ? { updatedAt: r.updatedAt, size: r.size } : null });
    }
    if (p === "/get") { const x = await this.st.get(b.what === "roster" ? "roster" : "data"); return out(x || {}); }
    if (p === "/put") {
      const k = b.what === "roster" ? "roster" : "data", cur = await this.st.get(k);
      // Two phones changed the backup: the second one is told, and the app asks which copy to keep.
      if (k === "data" && cur && !b.force && b.base !== cur.updatedAt) return out({ conflict: true, updatedAt: cur.updatedAt, device: cur.device || "" }, 409);
      const updatedAt = Math.max(now, cur ? cur.updatedAt + 1 : 0);
      await this.st.put(k, { box: b.box, updatedAt, device: b.device || "", name: b.name || "", size: b.size });
      return out({ ok: true, updatedAt });
    }
    if (p === "/log") { const l = (await this.st.get("consents")) || []; l.push({ at: now, box: b.box }); await this.st.put("consents", l); return out({ ok: true }); }
    if (p === "/logs") return out({ list: (await this.st.get("consents")) || [] });
    if (p === "/wipe") { await this.st.deleteAll(); return out({ ok: true }); }
    return out({ error: "Not found" }, 404);
  }
}
