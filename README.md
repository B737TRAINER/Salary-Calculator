# AIX/AI Salary Calculator

Monthly salary calculator for Air India Express (AIX) and Air India (AI) pilots, with a tab per rank (Senior Commander and First Officer so far). Works online and offline, and can be saved to a phone's home screen.

Enter block hours (decimal or hh:mm), SOD hours, domestic layovers, training hours and trainer allowance. Flying pay uses the slab rates effective 1 October 2026: ₹7,800 (0–40, guaranteed), ₹8,200 (40–70), ₹8,300 (70–80), ₹8,875 (80–90), ₹9,230 (90+).

**Import from CAE roster:** copy the Schedule Summary in Crew Access and tap Paste roster, or download your Schedule Summary PDF or calendar (.ics) file from Crew Access, or an AirRoster roster PDF, choose it in the app and set the dates. Rules: flights (including OB) and simulator duties count towards block hours; deadhead (DHP) counts towards SOD hours; any flight with training planned on it (whatever role it shows) and instructor simulator duties also count towards the ₹1,950/hr training allowance; hotels away from base count as layovers. Each item can be ticked or unticked before applying. The file is read on the phone only.

**Calendar link:** if a roster system gives a calendar subscription link, it can be saved in the app (on the device only). Update from calendar then fetches the latest roster in one tap, if the roster system allows other websites to read the link.

**Calendar relay:** roster sites don't let other websites read their calendar links, so the app reads them through a relay (`relay/worker.js`, a free Cloudflare Worker) whose address is built into the app. The relay only accepts requests from this app's website, only fetches known calendar hosts, and stores nothing.

Results are estimates. Tax is a flat percentage you can change.

---
Created by Capt Sanjay Singh Dudi. © 2026 Capt Sanjay Singh Dudi. Free to share with colleagues; please keep this credit.
