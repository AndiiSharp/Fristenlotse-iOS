// Fristenlotse: feste Listen, Vorlagen und Symbole. Die Android-App nutzt dieselben Schlüssel.

/** Bereich: Name, Symbol, übliche Mindestlaufzeit und Frist in Monaten, Frist nach der Mindestlaufzeit gesetzlich höchstens ein Monat. */
export const CATEGORIES = {
  MOBILFUNK: ["Handy", "phone", 24, 1, true],
  INTERNET: ["Internet", "router", 24, 1, true],
  STROM_GAS: ["Strom und Gas", "bolt", 12, 1, true],
  VERSICHERUNG: ["Versicherung", "shield", 12, 3, false],
  FITNESS: ["Sport und Verein", "dumbbell", 12, 1, true],
  STREAMING: ["Streaming", "screen", 0, 1, true],
  MIETE: ["Miete", "home", 0, 3, false],
  ZEITUNG_MAGAZIN: ["Zeitung", "paper", 12, 1, true],
  SOFTWARE: ["Software", "cloud", 12, 1, true],
  SONSTIGES: ["Sonstiges", "box", 12, 1, false],
};
/** Zahlweise: Name, Monate je Zahlung, Zusatz hinter dem Betrag. */
export const CYCLES = { MONTHLY: ["Monatlich", 1, "im Monat"], QUARTERLY: ["Vierteljährlich", 3, "im Vierteljahr"], SEMI_ANNUAL: ["Halbjährlich", 6, "im Halbjahr"], YEARLY: ["Jährlich", 12, "im Jahr"] };
export const UNITS = { DAYS: ["Tage", "Tag"], WEEKS: ["Wochen", "Woche"], MONTHS: ["Monate", "Monat"] };
export const ANCHORS = { END_OF_TERM: "zum Ende der Laufzeit", END_OF_MONTH: "zum Monatsende", END_OF_QUARTER: "zum Quartalsende", END_OF_YEAR: "zum Jahresende", ANYTIME: "zu jedem Tag" };
export const RENEWALS = { INDEFINITE_MONTHLY: "läuft weiter, dann jederzeit kündbar", FIXED_EXTENSION: "verlängert sich fest", NONE: "endet von selbst" };
export const STATES = { ACTIVE: "Läuft", PREPARED: "Vorbereitet", CANCELLED: "Verschickt", CONFIRMED: "Bestätigt" };
/** Erinnerung: Name, Tage vorher. */
export const PROFILES = { STANDARD: ["30, 14 und 3 Tage vorher", [30, 14, 3]], CRITICAL: ["Oft, ab 60 Tage vorher", [60, 30, 14, 7, 3, 1]], TRIAL: ["7, 3 und 1 Tag vorher und am letzten Tag", [7, 3, 1, 0]], MINIMAL: ["7 und 1 Tag vorher", [7, 1]], MUTED: ["Gar nicht", []] };
export const PAYMENTS = { NONE: "Nicht angegeben", SEPA_LASTSCHRIFT: "Lastschrift", PAYPAL: "PayPal", KREDITKARTE: "Karte", UEBERWEISUNG: "Überweisung", APPLE_GOOGLE_PAY: "Apple Pay oder Google Pay", KLARNA: "Rechnung", SONSTIGES: "Anders" };
export const REASONS = { ORDINARY: "Normale Kündigung", PRICE_INCREASE: "Wegen Preiserhöhung", WITHDRAWAL_14_DAYS: "Widerruf (14 Tage)", TRIAL_END: "Probeabo beenden" };
export const CHECKLIST = [["chk_cust", "Kundennummer geprüft"], ["chk_send", "Kündigung verschickt"], ["chk_conf", "Bestätigung abgelegt"], ["chk_sepa", "Letzte Abbuchung geprüft"], ["chk_ret", "Geräte und Karten zurückgegeben"]];

const M = "MONTHLY", Y = "YEARLY", W = "INDEFINITE_MONTHLY", V = "FIXED_EXTENSION", T = "END_OF_TERM", E = "END_OF_MONTH", J = "ANYTIME";
/** Vorlagen: Anbieter, Tarif, Bereich, Zahlweise, Laufzeit, Frist, Einheit, Bezug, Verlängerung, Monate, Erkennungswörter. Alles nur Vorschläge, es zählt der eigene Vertrag. */
export const PROVIDERS = [
  ["Telekom", "Mobilfunk", "MOBILFUNK", M, 24, 1, "MONTHS", T, W, 1, ["telekom", "magenta"]], ["Vodafone", "Mobilfunk", "MOBILFUNK", M, 24, 1, "MONTHS", T, W, 1, ["vodafone"]], ["o2", "Mobilfunk", "MOBILFUNK", M, 24, 1, "MONTHS", T, W, 1, ["o2", "telefónica", "telefonica"]], ["1&1", "Mobilfunk", "MOBILFUNK", M, 24, 1, "MONTHS", T, W, 1, ["1&1", "1und1"]], ["congstar", "Mobilfunk", "MOBILFUNK", M, 1, 2, "WEEKS", E, W, 1, ["congstar"]], ["freenet", "Mobilfunk", "MOBILFUNK", M, 24, 1, "MONTHS", T, W, 1, ["freenet", "mobilcom"]], ["fraenk", "Mobilfunk", "MOBILFUNK", M, 1, 14, "DAYS", E, W, 1, ["fraenk"]],
  ["Telekom", "Internet", "INTERNET", M, 24, 1, "MONTHS", T, W, 1, []], ["Vodafone", "Internet", "INTERNET", M, 24, 1, "MONTHS", T, W, 1, []], ["1&1", "Internet", "INTERNET", M, 24, 1, "MONTHS", T, W, 1, []], ["PŸUR", "Internet", "INTERNET", M, 24, 1, "MONTHS", T, W, 1, ["pyur", "pÿur"]],
  ["Vattenfall", "Strom", "STROM_GAS", M, 12, 1, "MONTHS", T, W, 1, ["vattenfall"]], ["E.ON", "Strom", "STROM_GAS", M, 12, 1, "MONTHS", T, W, 1, ["e.on", "eon energie"]], ["EnBW", "Strom", "STROM_GAS", M, 12, 1, "MONTHS", T, W, 1, ["enbw"]], ["Yello", "Strom", "STROM_GAS", M, 12, 1, "MONTHS", T, W, 1, ["yello"]], ["Stadtwerke", "Strom oder Gas", "STROM_GAS", M, 12, 1, "MONTHS", T, W, 1, ["stadtwerke"]],
  ["HUK-COBURG", "Kfz-Versicherung", "VERSICHERUNG", Y, 12, 1, "MONTHS", "END_OF_YEAR", V, 12, ["huk-coburg", "huk24", "huk coburg"]], ["Allianz", "Haftpflicht", "VERSICHERUNG", Y, 12, 3, "MONTHS", T, V, 12, ["allianz"]], ["ERGO", "Rechtsschutz", "VERSICHERUNG", Y, 12, 3, "MONTHS", T, V, 12, ["ergo"]], ["AXA", "Hausrat", "VERSICHERUNG", Y, 12, 3, "MONTHS", T, V, 12, ["axa"]], ["Debeka", "Versicherung", "VERSICHERUNG", Y, 12, 3, "MONTHS", T, V, 12, ["debeka"]], ["ADAC", "Mitgliedschaft", "VERSICHERUNG", Y, 12, 3, "MONTHS", T, V, 12, ["adac"]],
  ["McFIT", "Mitgliedschaft", "FITNESS", M, 12, 1, "MONTHS", T, W, 1, ["mcfit"]], ["FitX", "Mitgliedschaft", "FITNESS", M, 12, 1, "MONTHS", T, W, 1, ["fitx"]], ["clever fit", "Mitgliedschaft", "FITNESS", M, 12, 1, "MONTHS", T, W, 1, ["clever fit"]], ["JOHN REED", "Mitgliedschaft", "FITNESS", M, 12, 1, "MONTHS", T, W, 1, ["john reed"]], ["Urban Sports Club", "Mitgliedschaft", "FITNESS", M, 1, 1, "MONTHS", E, W, 1, ["urban sports"]], ["Sportverein", "Mitgliedschaft", "FITNESS", Y, 12, 3, "MONTHS", "END_OF_YEAR", V, 12, ["sportverein"]],
  ["Netflix", "Abo", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["netflix"]], ["Spotify", "Premium", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["spotify"]], ["Disney+", "Abo", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["disney+", "disney plus"]], ["Amazon Prime", "Jahresabo", "STREAMING", Y, 12, 1, "DAYS", T, V, 12, ["amazon prime", "prime video"]], ["DAZN", "Jahresabo", "STREAMING", M, 12, 1, "MONTHS", T, W, 1, ["dazn"]], ["Sky", "Abo", "STREAMING", M, 12, 1, "MONTHS", T, W, 1, ["sky deutschland"]], ["WOW", "Abo", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["wow tv"]], ["Audible", "Abo", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["audible"]], ["YouTube Premium", "Abo", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["youtube premium"]], ["BookBeat", "Abo", "STREAMING", M, 0, 1, "DAYS", J, W, 1, ["bookbeat"]],
  ["Wohnung", "Mietvertrag", "MIETE", M, 0, 3, "MONTHS", E, W, 1, []], ["Garage", "Mietvertrag", "MIETE", M, 0, 3, "MONTHS", E, W, 1, []],
  ["DIE ZEIT", "Abo", "ZEITUNG_MAGAZIN", M, 12, 1, "MONTHS", T, W, 1, ["die zeit", "zeit online"]], ["DER SPIEGEL", "Abo", "ZEITUNG_MAGAZIN", M, 1, 14, "DAYS", E, W, 1, ["der spiegel", "spiegel+"]], ["Tageszeitung", "Abo", "ZEITUNG_MAGAZIN", M, 12, 1, "MONTHS", T, W, 1, []],
  ["Adobe", "Creative Cloud", "SOFTWARE", M, 12, 14, "DAYS", T, V, 12, ["adobe"]], ["Microsoft 365", "Jahresabo", "SOFTWARE", Y, 12, 1, "DAYS", T, V, 12, ["microsoft 365", "office 365"]], ["iCloud+", "Speicher", "SOFTWARE", M, 0, 1, "DAYS", J, W, 1, ["icloud"]], ["Google One", "Speicher", "SOFTWARE", M, 0, 1, "DAYS", J, W, 1, ["google one"]], ["ChatGPT", "Abo", "SOFTWARE", M, 0, 1, "DAYS", J, W, 1, ["chatgpt"]], ["STRATO", "Webseite", "SOFTWARE", M, 12, 1, "MONTHS", T, W, 1, ["strato"]], ["IONOS", "Webseite", "SOFTWARE", M, 12, 1, "MONTHS", T, W, 1, ["ionos"]],
  ["Deutschlandticket", "Abo", "SONSTIGES", M, 1, 21, "DAYS", E, W, 1, ["deutschlandticket", "deutschland-ticket"]], ["BahnCard", "Jahreskarte", "SONSTIGES", Y, 12, 6, "WEEKS", T, V, 12, ["bahncard"]], ["HelloFresh", "Kochbox", "SONSTIGES", M, 0, 5, "DAYS", J, W, 1, ["hellofresh"]],
];

/** Linienzeichnungen in einem Feld von 24 mal 24. */
export const ICONS = {
  phone: '<rect x="7" y="3.500" width="10" height="17" rx="2.200"/><path d="M11 17.500h2"/>',
  router: '<rect x="3.500" y="13" width="17" height="6.500" rx="1.500"/><path d="M7 16.300h.1M10 16.300h.1M17 13V9M8.500 7.200a7 7 0 0 1 7-3.200M10.500 9.500a4 4 0 0 1 4-1.800"/>',
  shield: '<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM9 12l2.200 2.200L15.200 10"/>',
  dumbbell: '<path d="M8 12h8M5.500 8v8M8 6.500v11M16 6.500v11M18.500 8v8M3.500 10.500v3M20.500 10.500v3"/>',
  screen: '<rect x="3.500" y="5" width="17" height="11.500" rx="1.800"/><path d="M8.500 20h7M10.300 8.500v4.500l4-2.200z"/>',
  paper: '<path d="M4 5h12.500v14.500H6A2 2 0 0 1 4 17.500zM16.500 9H20v8.500a2 2 0 0 1-2 2h-2M7 8.500h6.500M7 12h6.500M7 15.500h4"/>',
  cloud: '<path d="M7 18.500a4 4 0 0 1-.5-8 5.500 5.500 0 0 1 10.600 1.200A3.500 3.500 0 0 1 17 18.500z"/>',
  sheet: '<path d="M4.500 6h15v14.500h-15zM4.500 10h15M8.500 3.500v4M15.500 3.500v4M10 13.500h3.200L11 18"/>',
  letter: '<rect x="3.500" y="5.500" width="17" height="13" rx="1.500"/><path d="M4 7l8 6.500L20 7"/>',
  person: '<circle cx="12" cy="8" r="3.700"/><path d="M5 20c.5-4 3.300-6 7-6s6.500 2 7 6"/>',
  scan: '<path d="M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M8 9h8M8 12h8M8 15h5"/>',
};
