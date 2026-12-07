// Regression test: the engine must give the same pay as the published version.
// Run: node tests/engine.test.js
const E = require("../engine.js"), G = require("./golden.json");
let bad = 0;
for (const c of G.cases){ const r = E.compute(c.k, c.v);
  for (const f of ["gross","taxA","net"]) if (Math.abs(r[f] - c[f]) > 1e-6){ bad++; console.log("MISMATCH", c.k, JSON.stringify(c.v), f, r[f], c[f]); } }
for (const k in G.matrix) if (JSON.stringify(E.matrix(k)) !== JSON.stringify(G.matrix[k])){ bad++; console.log("MATRIX MISMATCH", k); }
const d = {sc:26881, sfo:10884, fo:8313}; for (const k in d) if (+E.defaults(k).ded !== d[k]){ bad++; console.log("DEFAULT PF+GRATUITY", k); }
// The app's version number and the offline cache version must match, or the update banner misreports.
{ const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const a = (fs.readFileSync(path.join(root, "app.js"), "utf8").match(/const APP_VERSION = (\d+)/) || [])[1];
  const w = (fs.readFileSync(path.join(root, "sw.js"), "utf8").match(/salary-sr-cmdr-v(\d+)/) || [])[1];
  if (!a || a !== w){ bad++; console.log("VERSION MISMATCH app.js", a, "sw.js", w); } }
for (const f of ["sw.js", "app.js", "roster.js", "engine.js", "fixedblock.js"]){ // every script must at least parse
  try { new Function(require("fs").readFileSync(require("path").join(__dirname, "..", f), "utf8")); } catch(e){ bad++; console.log("SYNTAX", f, e.message); } }
console.log(`${G.cases.length} cases: ${bad ? bad + " failed" : "all match"}`); process.exit(bad ? 1 : 0);
