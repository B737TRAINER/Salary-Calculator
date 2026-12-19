#!/bin/sh
# Collects the CrewVault website into _site: the app's files, plus the CrewVault Test web copy
# (from the android-test branch) under crewvault-test/. Used by GitHub Pages (.github/workflows/deploy.yml)
# and by Cloudflare Pages (crewvault.pages.dev: build command "sh tools/build-site.sh", output directory "_site").
# Cloudflare only rebuilds when main changes: after a new test build lands on android-test, push main (or retry
# the latest deployment in Cloudflare) so crewvault.pages.dev/crewvault-test picks it up.
set -e
rm -rf _site && mkdir -p _site
cp -R index.html report.js roster.js glance.js profile.js fixedblock.js engine.js app.js app.css festive.js festive.css \
  routes.js routes.css cv2.css dash.js vaultkb.js vaultai.js brief.js briefparse.js cv-logo.png routes-data.js fdtl.js fatigue.js now.js flightcalc.js logbook.js docs.js account.js friends.js swap.js weather.js notam.js statement.js stmt-icon.png family.html faq.html faq family.webmanifest contract.js annexure.js welcome.js move.js crewconnect.js cvsync.js sw.js \
  manifest.webmanifest manifest-move.webmanifest cv-icon-*.png lib _site/
REPO=$(git remote get-url origin 2>/dev/null || echo https://github.com/B737TRAINER/Salary-Calculator.git)
if git fetch -q --depth 1 "$REPO" android-test 2>/dev/null; then
  mkdir -p _site/crewvault-test
  git archive FETCH_HEAD web | tar -x -C _site/crewvault-test --strip-components=1 || rm -rf _site/crewvault-test
  # The Android test app: crewvault.pages.dev/CrewVault-Test.apk (downloaded, never cached by the app's service worker)
  git archive FETCH_HEAD CrewVault-Test.apk | tar -x -C _site || true
  printf '/CrewVault-Test.apk\n  Content-Type: application/vnd.android.package-archive\n  Content-Disposition: attachment; filename="CrewVault-Test.apk"\n  Cache-Control: no-cache\n/crewvault-test/build.json\n  Access-Control-Allow-Origin: *\n  Cache-Control: no-cache\n' > _site/_headers
fi
echo "Site collected: $(find _site -type f | wc -l) files"
