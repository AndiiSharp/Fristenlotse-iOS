#!/bin/bash
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT/ios/App"
OUT="$ROOT/out"; rm -rf "$OUT"; mkdir -p "$OUT"
pick() { xcrun simctl list devices available -j | KIND="$1" python3 -c "
import json,sys,re,os
d=json.load(sys.stdin)['devices']; kind=os.environ['KIND']
pref={'iPhone':['iPhone 17 Pro Max','iPhone 16 Pro Max','iPhone 17 Pro','iPhone 16 Pro','iPhone 16'],'iPad':['iPad Pro 13-inch (M5)','iPad Pro 13-inch (M4)','iPad Air 13-inch (M3)','iPad (A16)']}[kind]
ver=lambda k:[int(x) for x in re.findall(r'\d+',k.split('SimRuntime.')[1])]
for k in sorted([k for k in d if re.search(r'SimRuntime\.iOS-\d+-\d+$',k)],key=ver,reverse=True):
    for p in pref+[kind]:
        for x in d[k]:
            if x['name']==p or (p==kind and x['name'].startswith(kind)):
                print(x['udid']); print(x['name'],k,file=sys.stderr); sys.exit()"; }
PHONE=$(pick iPhone); PAD=$(pick iPad)
(xcrun simctl boot "$PHONE" || true; xcrun simctl boot "$PAD" || true) 2>/dev/null &
xcodebuild -project App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath build/sim \
  CODE_SIGNING_ALLOWED=NO build > "$OUT/build.log" 2>&1 || {
    grep -E "error:" "$OUT/build.log" | sort -u | head -40
    tail -n 30 "$OUT/build.log"
    exit 1
  }
grep -E "App/App/.*warning:" "$OUT/build.log" | sort -u | head -20 || true
APP="$(pwd)/build/sim/Build/Products/Debug-iphonesimulator/App.app"
BID=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist")
echo "App: $BID"
for U in "$PHONE" "$PAD"; do
  xcrun simctl bootstatus "$U" -b > /dev/null
  xcrun simctl status_bar "$U" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true
  xcrun simctl install "$U" "$APP"
  xcrun simctl launch "$U" "$BID" > /dev/null
done
sleep 16
FAIL=0
for P in "iPhone:$PHONE" "iPad:$PAD"; do
  U="${P#*:}"; K="${P%%:*}"
  xcrun simctl io "$U" screenshot "$OUT/$K-onboarding.png" > /dev/null 2>&1 || true
  xcrun simctl spawn "$U" launchctl list | grep "$BID" > /dev/null && echo "OK: laeuft auf $K" || { echo "FEHLER: $K abgestuerzt"; FAIL=1; }
  xcrun simctl terminate "$U" "$BID" || true
done
[ $FAIL = 0 ] || exit 1
cp "$APP/public/index.html" "$OUT/index.orig"
inject() {
  cp "$OUT/index.orig" "$APP/public/index.html"
  { echo "window.DEMO={mode:'$1',screen:'$2'};"; cat "$ROOT/ci/demo.js"; } > "$APP/public/demo.js"
  perl -0pi -e 's#<head>#<head><script src="demo.js"></script>#' "$APP/public/index.html"
  xcrun simctl install "$3" "$APP"
}
inject selftest dashboard "$PHONE"
xcrun simctl launch --terminate-running-process "$PHONE" "$BID" > /dev/null
DATA=$(xcrun simctl get_app_container "$PHONE" "$BID" data)
for i in $(seq 1 90); do
  [ -f "$DATA/Documents/selftest.json" ] && break
  sleep 2
done
xcrun simctl io "$PHONE" screenshot "$OUT/iPhone-dashboard.png" > /dev/null 2>&1 || true
[ -f "$DATA/Documents/selftest.json" ] || { echo "FEHLER: kein Selbsttest-Ergebnis"; exit 1; }
cp "$DATA/Documents/selftest.json" "$OUT/"
cat "$OUT/selftest.json"; echo
python3 -c "import json,sys; r=json.load(open('$OUT/selftest.json')); sys.exit(0 if r.get('ok') else 1)" || { echo "FEHLER: Selbsttest fehlgeschlagen"; exit 1; }
xcrun simctl terminate "$PHONE" "$BID" || true
for SCR in calendar statistics detail settings; do
  inject tour "$SCR" "$PHONE"
  xcrun simctl launch --terminate-running-process "$PHONE" "$BID" > /dev/null
  sleep 6
  xcrun simctl io "$PHONE" screenshot "$OUT/iPhone-$SCR.png" > /dev/null 2>&1 || true
  xcrun simctl terminate "$PHONE" "$BID" || true
done
for SCR in dashboard statistics; do
  inject tour "$SCR" "$PAD"
  xcrun simctl launch --terminate-running-process "$PAD" "$BID" > /dev/null
  sleep 6
  xcrun simctl io "$PAD" screenshot "$OUT/iPad-$SCR.png" > /dev/null 2>&1 || true
  xcrun simctl terminate "$PAD" "$BID" || true
done
rm -f "$OUT/index.orig"
ls -lh "$OUT"
