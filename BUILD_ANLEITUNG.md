# Build- & Release-Anleitung (Fristenlotse iOS v4.0)

## 1. Voraussetzungen (Mac oder GitHub Actions)

- **Node.js 22+**
- **Xcode 26+** (mit iOS Simulator Runtime)
- **Kein CocoaPods nötig:** Die iOS-Abhängigkeiten laufen sauber über Swift Package Manager (`ios/App/CapApp-SPM`).

## 2. Web-Bundle & Unit-Tests bauen

```bash
npm ci
npm test
npm run build
npx cap sync ios
```

## 3. Lokal auf dem Mac im Simulator oder auf iPhone/iPad testen

```bash
open ios/App/App.xcodeproj
```

1. In Xcode das Schema **App** auswählen.
2. Für den Simulator einfach **⌘R** drücken.
3. Für ein echtes Gerät unter **Signing & Capabilities** das eigene Apple Developer Team (z. B. `LQKSXQ4KHR`) und Bundle ID `de.fristenlotse.ios` auswählen.

## 4. Kostenloser Simulator-Build über GitHub Actions

Da das Repository öffentlich ist, stehen kostenlose macOS-Runner zur Verfügung:
- Bei jedem Push auf `main` startet der Workflow **iOS Build** (`.github/workflows/ios-build.yml`).
- Er führt `npm test`, `npm run build`, `xcodebuild` für den iOS Simulator, den Start auf iPhone & iPad, den nativen Selbsttest (Vision OCR, FLENC3-Verschlüsselung, Attachments, PDF) sowie Screenshots aus und lädt diese als Artifact `simulator` hoch.
- Der Store-Upload (`upload: true`) ist standardmäßig **deaktiviert** und wird nur manuell über *Actions → iOS Build → Run workflow* ausgelöst.

## 5. App Store / TestFlight Release

Für den manuellen Upload über GitHub Actions oder `ci/release.sh` werden folgende Repository-Secrets benötigt (niemals ins Repo committen!):
- `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (App Store Connect API Key)
- `DIST_P12_B64`, `DIST_P12_PASS` (Apple Distribution Zertifikat als Base64)
- `PROFILE_B64`, `PROFILE_UUID` (App Store Provisioning Profile für `de.fristenlotse.ios`)
