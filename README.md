# Fristenlotse v4.0 für iOS & iPadOS

**Fristenlotse** ist deine 100 % offline arbeitende Vertrags-, Abo-, Probeabo- und Kündigungsfristen-App für iPhone und iPad – ohne Konto, ohne Cloud, ohne Werbung und ohne Tracking.

## Funktionsumfang (identisch zu Android v4.0)

- **Dashboard im Tactile-3D-Look:** Monats- und Jahresfixkosten, Budget-Fortschritt, fällige Fristen (≤ 30 Tage), Sparpotenzial, bereits realisierte Ersparnis, Suche, 6 Sortiermodi, Status-/Kategorie-/Tag-Filter und angepinnte Verträge.
- **48 deutsche Anbieter-Vorlagen:** Telekom, Vodafone, o2, 1&1, Allianz, HUK-COBURG, Vattenfall, EnBW, Netflix, Spotify, McFIT, FitX, Microsoft 365, ChatGPT u. v. m.
- **Dokumentscanner & Offline-OCR:** VisionKit-Dokumentscanner und Apple Vision Texterkennung (Deutsch/Englisch) direkt auf dem Gerät mit Vertrauensbewertung pro Feld.
- **Präzise Fristberechnung:** Mindestlaufzeit, Kündigungsfrist (Tage/Wochen/Monate), Bezugspunkte (Laufzeitende, Monatsende, Quartalsende, Jahresende, jederzeit), automatische Verlängerung (unbestimmte Zeit nach deutschem Verbraucherrecht, feste Verlängerung, endet automatisch) sowie Probeabos.
- **Fristenkalender & .ics-Export:** Monatskalender mit farbcodierten Fristen und RFC-5545-.ics-Export inkl. 14-Tage- und 3-Tage-Erinnerungen.
- **Kündigungsbrief-Generator (4 Gründe):** Ordentliche Kündigung, Sonderkündigung wegen Preiserhöhung, 14-Tage-Widerruf und Probeabo-Beendigung – als kopierbarer Text, E-Mail-Vorlage oder fertiges A4-PDF.
- **Analyse & Spar-Assistent:** Vertrags-Gesundheits-Score (0–100) mit Tipps & 5 Meilensteinen, automatische Duplikat-/Preiserhöhungs-/Kosten-pro-Nutzung-/Unzufriedenheits-Erkennung, Was-wäre-wenn-Sparrechner, 12-Monats-Kostenprognose, Kategorie- & Zahlungsarten-Auswertung.
- **Dokumenten-Tresor, Preishistorie, Checkliste & Verlauf:** Belege lokal ablegen, Kündigungs-Checkliste abhaken, Preisänderungen dokumentieren, Wiedervorlage (Snooze), Papierkorb mit Rückgängig.
- **Sicherheit & Backups:** App-Sperre per PIN + Face ID / Touch ID, Sichtschutz im App-Umschalter, wöchentliches lokales Auto-Backup, verschlüsseltes Backup (.flenc, AES-256-GCM + PBKDF2-HMAC-SHA256, kompatibel mit Fristenlotse Android), CSV-Import/-Export und PDF-Vertragsübersicht.
- **Design & Barrierefreiheit:** Hell/Dunkel/System, 5 Farbwelten (Ozean-Saphir, Smaragd-Tresor, Amethyst-Nacht, Bernstein-Kupfer, Korallen-Rubin), 3D-Tiefe umschaltbar, Hoher Kontrast (WCAG AA+) und Reduzierte Bewegung.

## Plattformbedingte Unterschiede zu Android

- **Home-Screen-Widgets:** In v4.0 für iOS noch nicht enthalten (erfordern eine separate WidgetKit-Extension).
- **Share-Extension-Import:** Dokumente werden direkt in der App per VisionKit-Scanner, Fotomediathek oder Datei-Import eingelesen.
- **Material You (Dynamische Systemfarben):** Auf iOS durch die 5 kuratierten 3D-Farbwelten ersetzt.

## Schnellstart (Entwicklung & Tests)

```bash
npm ci
npm test
npm run build
npx cap sync ios
```

Weitere Details zum Xcode-Build, GitHub Actions Simulator-Test und App-Store-Release stehen in [BUILD_ANLEITUNG.md](BUILD_ANLEITUNG.md).

## Rechtlicher Hinweis & Lizenz

Fristberechnungen und Kündigungsvorlagen basieren auf Nutzereingaben und ersetzen keine Rechtsberatung.

© 2026 Andrej Uvalic. Alle Rechte vorbehalten. Siehe [LICENSE](LICENSE) und [THIRD_PARTY.md](THIRD_PARTY.md).
