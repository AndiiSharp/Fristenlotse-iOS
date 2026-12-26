// Fristenlotse: Fristen, Kosten, Schreiben, Texterkennung, Sicherung (ohne Oberfläche).
import { ANCHORS, CATEGORIES, CHECKLIST, CYCLES, PAYMENTS, PROFILES, PROVIDERS, REASONS, RENEWALS, STATES, UNITS } from "./data.js";

// ---------- Datum ----------
const DAY = 86400000;
export const today = (n = new Date()) => Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY);
const utc = (d) => new Date(d * DAY);
export const iso = (d) => utc(d).toISOString().slice(0, 10);
export function fromIso(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); if (!m) return null; const d = Date.UTC(+m[1], m[2] - 1, +m[3]) / DAY; return iso(d) === s ? d : null; }
const f = (d, o) => utc(d).toLocaleDateString("de-DE", { ...o, timeZone: "UTC" });
export const date = (d) => f(d, { day: "2-digit", month: "2-digit", year: "numeric" });
export const dayShort = (d) => utc(d).getUTCDate() + "." + (utc(d).getUTCMonth() + 1) + ".";
export const dayOfMonth = (d) => utc(d).getUTCDate();
export const weekday = (d) => f(d, { weekday: "long" });
export const monthName = (d) => f(d, { month: "long" });
export const monthYear = (d) => f(d, { month: "long", year: "numeric" });
export const monthOf = (d) => utc(d).getUTCFullYear() * 12 + utc(d).getUTCMonth();
export const firstOf = (n) => Date.UTC(Math.floor(n / 12), n % 12, 1) / DAY;
export const clock = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
/** Gleicher Tag, n Monate später. Den 31. gibt es nicht überall, dann zählt der letzte Tag. */
export function addMonths(d, n) { const x = utc(d), y = x.getUTCFullYear(), m = x.getUTCMonth() + n; return Date.UTC(y, m, Math.min(x.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY; }
const monthEnd = (d) => firstOf(monthOf(d) + 1) - 1;
export const dayOf = (ms) => today(new Date(ms));
export const noon = (d) => { const x = utc(d); return new Date(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), 12).getTime(); };

// ---------- Zahlen und Texte ----------
export const fix = (x, n) => (Math.round(x * 10 ** n) / 10 ** n).toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n });
export const eur = (cents) => fix(cents / 100, 2) + " €";
export const euro = (cents) => fix(cents / 100, 0) + " €";
export const count = (n, one, many) => n + " " + (n === 1 ? one : many);
/** Euro aus einem Feld in Cent: 1.234,56 und 1234.56 und 12 sind erlaubt. Leer = null, unlesbar = NaN. */
export function cents(v) { let s = String(v ?? "").replace(/[\s€]/g, ""); if (!s) return null; if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); const n = Number(s); return n >= 0 && n < 1e7 ? Math.round(n * 100) : NaN; }
export const inDays = (n) => (n < 0 ? (n === -1 ? "seit gestern vorbei" : "seit " + -n + " Tagen vorbei") : n === 0 ? "heute" : n === 1 ? "morgen" : n <= 60 ? "in " + n + " Tagen" : "in " + Math.round(n / 30.4) + " Monaten");
export const span = (n, unit) => n + " " + UNITS[unit][n === 1 ? 1 : 0];

// ---------- Datenmodell (gleiche Felder wie die Android-App) ----------
export const DEFAULTS = { providerName: "", contractTitle: "", category: "SONSTIGES", amountCents: 0, billingCycle: "MONTHLY", startDateEpochDay: 0, minimumTermMonths: 12, noticePeriodValue: 1, noticePeriodUnit: "MONTHS", noticeAnchor: "END_OF_TERM", renewalMode: "INDEFINITE_MONTHLY", renewalMonths: 12, customerNumber: "", cancellationEmail: "", cancellationUrl: "", cancellationAddress: "", notes: "", ocrRawText: "", cancelledAtEpochDay: null, cancellationStatus: "ACTIVE", isTrial: false, trialEndDateEpochDay: null, reminderProfile: "STANDARD", attachments: [], priceHistory: [], tags: [], monthlyUsageCount: 0, snoozeUntilEpochDay: null, auditLog: [], isPinned: false, paymentMethod: "NONE", accountHint: "", satisfactionRating: 0, checklist: [], createdAtMillis: 0, updatedAtMillis: 0, deletedAtMillis: null };
export function make(state, values) { const id = state.contracts.reduce((a, x) => Math.max(a, x.id), 0) + 1, now = Date.now(), x = { ...structuredClone(DEFAULTS), id, createdAtMillis: now, updatedAtMillis: now, ...values }; state.contracts.push(x); return x; }
export const isGone = (c) => c.cancellationStatus === "CANCELLED" || c.cancellationStatus === "CONFIRMED";
export const live = (state) => state.contracts.filter((c) => c.deletedAtMillis == null);
export const title = (c) => c.contractTitle || CATEGORIES[c.category][0];
export function log(c, action, detail = "") { c.auditLog = [...c.auditLog, { timestampMillis: Date.now(), action, detail }].slice(-50); c.updatedAtMillis = Date.now(); }

// ---------- Fristen ----------
/** Letzter Tag, an dem die Kündigung da sein muss. Endet der Vertrag am Monatsletzten, zählt auch vorher der Monatsletzte. */
export function before(end, n, unit) { if (n <= 0) return end; if (unit !== "MONTHS") return end - n * (unit === "WEEKS" ? 7 : 1); const t = addMonths(end, -n); return end === monthEnd(end) ? monthEnd(t) : t; }
const after = (d, n, unit) => (n <= 0 ? d : unit === "MONTHS" ? addMonths(d, n) : d + n * (unit === "WEEKS" ? 7 : 1));
function align(end, anchor) { if (anchor === "END_OF_MONTH") return monthEnd(end); if (anchor === "END_OF_QUARTER") { const n = monthOf(end); return firstOf(n - (n % 3) + 3) - 1; } if (anchor === "END_OF_YEAR") return firstOf(Math.floor(monthOf(end) / 12) * 12 + 12) - 1; return end; }
/**
 * Was gilt heute für den Vertrag?
 * date = Kündigung muss bis day da sein, sonst läuft er weiter; trial = Probeabo endet am day; open = jederzeit kündbar, frühestens zum end;
 * ends = läuft von selbst aus; over = ausgelaufen; done = gekündigt. missed = der letzte verpasste Termin, falls der Vertrag deshalb noch läuft.
 */
export function plan(c, now) {
  const out = (kind, day, end, o = {}) => ({ kind, day, end, days: day == null ? null : day - now, missed: null, by: null, ...o });
  if (isGone(c)) return out("done", null, c.cancelledAtEpochDay ?? now);
  const trial = c.isTrial && c.trialEndDateEpochDay != null; if (trial && now <= c.trialEndDateEpochDay) return out("trial", c.trialEndDateEpochDay, c.trialEndDateEpochDay);
  const start = trial ? c.trialEndDateEpochDay + 1 : c.startDateEpochDay, term = Math.max(0, c.minimumTermMonths), a = c.noticeAnchor; let n = Math.max(0, c.noticePeriodValue), u = c.noticePeriodUnit;
  if (c.renewalMode === "NONE" && term) { const end = addMonths(start, term) - 1; return out(now <= end ? "ends" : "over", null, end); }
  const fixed = c.renewalMode === "FIXED_EXTENSION", hard = a === "END_OF_QUARTER" || a === "END_OF_YEAR";
  if (fixed || hard) {
    const step = fixed ? Math.max(1, c.renewalMonths) : a === "END_OF_QUARTER" ? 3 : 12, base = term ? addMonths(start, term) : fixed ? addMonths(start, step) : start + 1; let missed = null;
    for (let k = 0; k < 3000; k++) { const end = align(addMonths(base, k * step) - 1, a), day = before(end, n, u); if (day >= now) return out("date", day, end, { missed }); missed = end >= now ? day : null; }
  }
  const first = term ? align(addMonths(start, term) - 1, a) : null, last = first == null ? null : before(first, n, u); if (last != null && now <= last) return out("date", last, first);
  if (term && CATEGORIES[c.category][4] && ((u === "MONTHS" && n > 1) || (u === "WEEKS" && n > 4) || (u === "DAYS" && n > 31))) { n = 1; u = "MONTHS"; }
  const end = Math.max(first ?? 0, align(after(now, n, u), a)); return out("open", null, end, { missed: first != null && first >= now ? last : null, by: a === "END_OF_MONTH" ? before(end, n, u) : null });
}
export const isKept = (c, now) => c.snoozeUntilEpochDay != null && c.snoozeUntilEpochDay >= now;
/** now = sofort handeln, soon = diesen Monat, far = später. */
export const urgency = (days) => (days <= 7 ? "now" : days <= 30 ? "soon" : "far");
/** Alle Verträge mit festem Termin, der nächste zuerst. Behaltene zeigen schon den Termin danach. */
export const upcoming = (state, now) => live(state).map((c) => { const k = isKept(c, now); return { c, kept: k, p: plan(c, k ? c.snoozeUntilEpochDay + 1 : now) }; }).filter((x) => x.p.day != null).map((x) => ({ ...x, days: x.p.day - now })).sort((a, b) => a.days - b.days || a.c.id - b.c.id);
export const sentDay = (c) => { const x = c.auditLog.filter((l) => l.action === "Verschickt").at(-1); return x ? dayOf(x.timestampMillis) : null; };
/** Verschickt, aber nach zwei Wochen noch keine Bestätigung. */
export const waiting = (state, now) => live(state).filter((c) => c.cancellationStatus === "CANCELLED").map((c) => ({ c, days: now - (sentDay(c) ?? dayOf(c.updatedAtMillis)) })).sort((a, b) => b.days - a.days);
export function rule(c) {
  if (c.noticeAnchor === "ANYTIME" && (c.noticePeriodValue <= 0 || (c.noticePeriodValue === 1 && c.noticePeriodUnit === "DAYS"))) return "Jederzeit kündbar";
  return (c.noticePeriodValue > 0 ? span(c.noticePeriodValue, c.noticePeriodUnit) + " " : "") + ANCHORS[c.noticeAnchor];
}
/** Ein Satz, der den Stand erklärt. */
export function explain(c, p) {
  switch (p.kind) {
    case "date": return (p.missed != null ? "Die letzte Frist war am " + date(p.missed) + ". " : "") + "Kommt keine Kündigung an, läuft der Vertrag nach dem " + date(p.end) + (c.renewalMode === "FIXED_EXTENSION" ? " noch einmal " + count(Math.max(1, c.renewalMonths), "Monat", "Monate") : "") + " weiter.";
    case "trial": return "Danach kostet es " + eur(c.amountCents) + " " + CYCLES[c.billingCycle][2] + ". Kündige am besten einen Tag früher.";
    case "open": return (p.missed != null ? "Die Mindestlaufzeit endet am " + date(p.end) + "." : p.by != null ? "Kündigst du bis " + date(p.by) + ", endet er am " + date(p.end) + "." : "Kündigst du heute, endet er am " + date(p.end) + ".") + (c.category === "MIETE" ? " Bei Wohnungen reicht es oft noch bis zum dritten Werktag des Monats." : "");
    case "ends": return "Er läuft am " + date(p.end) + " von selbst aus.";
    case "over": return "Er ist am " + date(p.end) + " ausgelaufen.";
    default: return "Gekündigt zum " + date(p.end) + ".";
  }
}
export function short(p) { return p.kind === "date" || p.kind === "trial" ? (p.kind === "trial" ? "Probeabo bis " : "Kündigen bis ") + date(p.day) : p.kind === "open" ? "Jederzeit kündbar" : p.kind === "ends" ? "Endet am " + date(p.end) : p.kind === "over" ? "Ausgelaufen" : "Endet am " + date(p.end); }

// ---------- Kosten ----------
export const monthly = (c) => c.amountCents / CYCLES[c.billingCycle][1];
export const yearly = (c) => Math.round(monthly(c) * 12);
/** Kostet der Vertrag heute etwas? Gekündigte zählen bis zum letzten Tag mit. */
export const costs = (c, now) => { const p = plan(c, now); return p.kind !== "over" && p.kind !== "trial" && !(p.kind === "done" && p.end < now) && c.startDateEpochDay <= now; };
export function totals(state, now) {
  const l = live(state).filter((c) => costs(c, now)), by = {}; for (const c of l) by[c.category] = (by[c.category] || 0) + yearly(c); const month = l.reduce((a, c) => a + monthly(c), 0), leaving = l.filter(isGone);
  return { n: l.length, month: Math.round(month), year: l.reduce((a, c) => a + yearly(c), 0), later: Math.round(month - leaving.reduce((a, c) => a + monthly(c), 0)), by: Object.entries(by).sort((a, b) => b[1] - a[1]), saved: live(state).filter((c) => isGone(c) && plan(c, now).end > now - 365).reduce((a, c) => a + yearly(c), 0) };
}
/** Abbuchungen je Monat ab dem laufenden Monat, nach Vertragsbeginn und Zahlweise. */
export function payments(state, now, months = 12) {
  const n0 = monthOf(now), out = Array.from({ length: months }, (_, i) => ({ n: n0 + i, cents: 0, list: [] }));
  for (const c of live(state)) {
    const p = plan(c, now), trial = c.isTrial && c.trialEndDateEpochDay != null, start = trial ? c.trialEndDateEpochDay + 1 : c.startDateEpochDay, step = CYCLES[c.billingCycle][1], stop = ["done", "ends", "over"].includes(p.kind) ? p.end : Infinity; if (!c.amountCents) continue;
    for (let k = Math.max(0, Math.floor((n0 - monthOf(start)) / step)); ; k++) { const d = addMonths(start, k * step), i = monthOf(d) - n0; if (i >= months || d > stop) break; if (i >= 0) { out[i].cents += c.amountCents; out[i].list.push(c.id); } }
  }
  return out;
}
/** Letzte Preisänderung nach oben. */
export function rise(c) { const l = [...c.priceHistory].sort((a, b) => a.dateEpochDay - b.dateEpochDay), a = l.at(-2), b = l.at(-1); return a && a.amountCents > 0 && b.amountCents > a.amountCents ? { pct: (b.amountCents / a.amountCents - 1) * 100, day: b.dateEpochDay, from: a.amountCents, to: b.amountCents } : null; }
/** Neuer Betrag: Der alte Preis bleibt im Verlauf, auch wenn vorher keiner geführt wurde. */
export function setPrice(c, amount, day) { if (amount === c.amountCents) return; if (!c.priceHistory.length && c.amountCents > 0) c.priceHistory = [{ dateEpochDay: Math.min(c.startDateEpochDay, day - 1), amountCents: c.amountCents, note: "" }]; if (c.amountCents > 0) c.priceHistory = [...c.priceHistory.filter((x) => x.dateEpochDay !== day), { dateEpochDay: day, amountCents: amount, note: "" }]; c.amountCents = amount; }
export const perUse = (c) => (c.monthlyUsageCount > 0 && c.amountCents ? Math.round(monthly(c) / c.monthlyUsageCount) : null);

// ---------- Kündigen ----------
export const checklist = (done = []) => CHECKLIST.map(([id, label]) => ({ id, label, done: done.includes(id) }));
/** Zu welchem Tag endet der Vertrag bei diesem Grund? */
export const endFor = (c, reason, now) => (reason === "WITHDRAWAL_14_DAYS" ? now : plan({ ...c, cancellationStatus: "ACTIVE" }, now).end);
export const reasonFor = (c, now) => { const p = plan(c, now), r = rise(c); return p.kind === "trial" ? "TRIAL_END" : r && now - r.day <= 60 ? "PRICE_INCREASE" : "ORDINARY"; };
const label = (c) => (c.contractTitle ? "„" + c.contractTitle + "“" : "bei " + c.providerName) + (c.customerNumber ? " (Kundennummer " + c.customerNumber + ")" : "");
export const subject = (c, reason) => ({ ORDINARY: "Kündigung", PRICE_INCREASE: "Kündigung wegen Preiserhöhung", WITHDRAWAL_14_DAYS: "Widerruf", TRIAL_END: "Kündigung des Probeabos" })[reason] + (c.contractTitle ? " " + c.contractTitle : "") + (c.customerNumber ? ", Kundennummer " + c.customerNumber : "");
/** Der Brieftext ohne Kopf. Er bleibt vor dem Verschicken änderbar. */
export function letter(c, name, reason, now) {
  const end = date(endFor(c, reason, now)), mandate = ["NONE", "SEPA_LASTSCHRIFT"].includes(c.paymentMethod) ? " Eine erteilte Einzugsermächtigung widerrufe ich zum selben Tag." : "";
  const text = {
    ORDINARY: ["hiermit kündige ich den Vertrag " + label(c) + " fristgerecht zum " + end + ", hilfsweise zum nächstmöglichen Zeitpunkt.", "Bitte bestätigen Sie mir die Kündigung und das Vertragsende schriftlich." + mandate],
    PRICE_INCREASE: ["wegen der angekündigten Preiserhöhung kündige ich den Vertrag " + label(c) + " außerordentlich zu dem Tag, an dem der neue Preis gelten soll. Hilfsweise kündige ich ordentlich zum nächstmöglichen Zeitpunkt.", "Bitte bestätigen Sie mir die Kündigung und das Vertragsende schriftlich." + mandate],
    WITHDRAWAL_14_DAYS: ["hiermit widerrufe ich meine Vertragserklärung zum Vertrag " + label(c) + " vom " + date(c.startDateEpochDay) + ".", "Bitte bestätigen Sie mir den Eingang des Widerrufs und erstatten Sie bereits gezahlte Beträge."],
    TRIAL_END: ["hiermit kündige ich das Probeabo " + label(c) + " zum Ende der Probezeit am " + end + ". Eine Verlängerung wünsche ich nicht.", "Bitte bestätigen Sie mir das Vertragsende schriftlich."],
  }[reason];
  return ["Sehr geehrte Damen und Herren,", ...text, "Mit freundlichen Grüßen", name || "[Dein Name]"].join("\n\n");
}
export function send(c, reason, now) { c.cancelledAtEpochDay = endFor(c, reason, now); c.cancellationStatus = "CANCELLED"; c.snoozeUntilEpochDay = null; c.checklist = c.checklist.length ? c.checklist.map((x) => (x.id === "chk_send" ? { ...x, done: true } : x)) : checklist(["chk_send"]); log(c, "Verschickt", REASONS[reason]); }
export function confirm(c, end) { c.cancellationStatus = "CONFIRMED"; c.cancelledAtEpochDay = end; c.checklist = (c.checklist.length ? c.checklist : checklist(["chk_send"])).map((x) => (x.id === "chk_conf" ? { ...x, done: true } : x)); log(c, "Bestätigt"); }
export function revive(c) { c.cancellationStatus = "ACTIVE"; c.cancelledAtEpochDay = null; c.checklist = []; log(c, "Läuft weiter"); }

// ---------- Erinnerungen und Kalender ----------
/** Geplante Mitteilungen ab morgen: feste Termine nach Wunsch und fehlende Bestätigungen. */
export function alerts(state, now) {
  const out = []; for (const x of upcoming(state, now)) for (const n of PROFILES[x.c.reminderProfile][1]) if (x.p.day - n >= now) out.push({ day: x.p.day - n, title: x.c.providerName, body: x.p.kind === "trial" ? (n ? "Das Probeabo endet " + inDays(n) + ", danach kostet es Geld." : "Heute endet das Probeabo.") : n ? "Kündigen bis " + date(x.p.day) + ", das ist " + inDays(n) + "." : "Heute ist der letzte Tag zum Kündigen." });
  for (const x of waiting(state, now)) if (x.days < 14 && x.c.reminderProfile !== "MUTED") out.push({ day: now + 14 - x.days, title: x.c.providerName, body: "Ist die Kündigungsbestätigung schon da?" });
  return out.sort((a, b) => a.day - b.day);
}
/** Termine eines Monats: Fristen, Probeabos und Vertragsenden. */
export function events(state, now, from, to) {
  const out = []; for (const c of live(state)) { let at = now; for (let i = 0; i < 40; i++) { const p = plan(c, at); if (p.day == null) { if (["done", "ends", "over"].includes(p.kind)) out.push({ day: p.end, c, kind: "end" }); break; } out.push({ day: p.day, c, kind: p.kind }); if (p.day > to || p.kind === "trial") break; at = p.day + 1; } }
  return out.filter((e) => e.day >= from && e.day <= to).sort((a, b) => a.day - b.day || a.c.id - b.c.id);
}
const ical = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (l) => { const out = []; let s = l; while (s.length > 70) { out.push(s.slice(0, 70)); s = " " + s.slice(70); } return [...out, s].join("\r\n"); };
export function calendar(list, now) {
  const d = (n) => iso(n).replace(/-/g, ""), at = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Fristenlotse//2.0//DE", "CALSCALE:GREGORIAN", ...list.flatMap(({ c, p }) => ["BEGIN:VEVENT", "UID:fristenlotse-" + c.id + "-" + d(p.day) + "@andiisharp.github.io", "DTSTAMP:" + at, "DTSTART;VALUE=DATE:" + d(p.day), "DTEND;VALUE=DATE:" + d(p.day + 1), "SUMMARY:" + ical((p.kind === "trial" ? "Probeabo endet: " : "Kündigen bis heute: ") + c.providerName), "DESCRIPTION:" + ical([title(c), explain(c, p), c.customerNumber ? "Kundennummer: " + c.customerNumber : ""].filter(Boolean).join("\n")), ...[14, 3].flatMap((n) => ["BEGIN:VALARM", "TRIGGER:-P" + n + "D", "ACTION:DISPLAY", "DESCRIPTION:" + ical(c.providerName + ": noch " + n + " Tage"), "END:VALARM"]), "END:VEVENT"]), "END:VCALENDAR", ""].map(fold).join("\r\n");
}

// ---------- Texterkennung ----------
const NUMBER = { ein: 1, eine: 1, einem: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, sechs: 6, zwölf: 12 }, MONTHS = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"], L = "a-zäöüß";
const small = (s) => NUMBER[s] ?? (/^\d+$/.test(s) ? Number(s) : null);
const has = (t, w) => { for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (!/[a-zäöüß0-9]/.test(t[i - 1] || " ") && !/[a-zäöüß0-9]/.test(t[i + w.length] || " ")) return true; return false; };
export function germanDate(s) { const m = /^(\d{1,2})\.\s*(?:(\d{1,2})\.|([a-zäöü]+)\.?)\s*(\d{4}|\d{2})$/.exec(String(s || "").trim().toLowerCase().replace("maerz", "märz")); if (!m) return null; const mo = m[2] ? Number(m[2]) : MONTHS.indexOf(m[3].slice(0, 3)) + 1, y = Number(m[4]) + (m[4].length === 2 ? 2000 : 0); return mo ? fromIso(y + "-" + String(mo).padStart(2, "0") + "-" + m[1].padStart(2, "0")) : null; }
const WORDS = [["MIETE", ["mietvertrag", "kaltmiete", "warmmiete", "vermieter"]], ["VERSICHERUNG", ["versicherung", "versicherungsschein", "police", "haftpflicht", "hausrat"]], ["STROM_GAS", ["strom", "erdgas", "gas", "kwh", "stromtarif", "netzbetreiber"]], ["INTERNET", ["dsl", "glasfaser", "festnetz", "internetanschluss", "router"]], ["MOBILFUNK", ["mobilfunk", "handyvertrag", "sim-karte", "datenvolumen", "rufnummer"]], ["FITNESS", ["fitness", "fitnessstudio", "studio", "training", "sportverein"]], ["ZEITUNG_MAGAZIN", ["zeitung", "zeitschrift", "magazin"]], ["STREAMING", ["streaming", "serien", "hörbücher"]], ["SOFTWARE", ["software", "cloud", "lizenz", "hosting", "domain"]]];
/** Liest Vertragsdaten aus erkanntem Text. Was nicht gefunden wurde, fehlt im Ergebnis. */
export function readContract(raw) {
  const text = String(raw || "").replace(/\r\n/g, "\n").trim(), t = text.toLowerCase().replace(/kuendig/g, "kündig").replace(/verlaenger/g, "verlänger").replace(/jaehrlich/g, "jährlich"), out = {}; if (!t) return out;
  const known = PROVIDERS.find((p) => p[10].some((w) => has(t, w)));
  if (known) { out.providerName = known[0]; out.category = known[2]; if (known[2] === "MOBILFUNK" && ["dsl", "glasfaser", "festnetz", "internetanschluss"].some((w) => has(t, w))) out.category = "INTERNET"; }
  else { const line = text.split("\n").map((x) => x.trim()).find((x) => x.length >= 3 && x.length <= 45 && /[a-zäöü]{3}/i.test(x) && !/^(rechnung|vertrag|kundennummer|datum|sehr geehrte|seite|mitgliedsvertrag|herr|frau)/i.test(x)); if (line) out.providerName = line; const w = WORDS.find(([, l]) => l.some((x) => has(t, x))); if (w) out.category = w[0]; }
  const D = "(\\d{1,2}\\.\\s*(?:\\d{1,2}\\.|[a-zäöü]+\\.?)\\s*(?:\\d{4}|\\d{2}(?!\\d)))", start = new RegExp("(?:vertragsbeginn|laufzeitbeginn|mietbeginn|versicherungsbeginn|beginn|laufzeit ab|startdatum|gültig ab|ab dem)\\s*(?:ist\\s*)?[:\\-]?\\s*(?:der\\s+|am\\s+)?" + D).exec(t), s = start && germanDate(start[1]); if (s != null) out.startDateEpochDay = s;
  if (/(?:keine|ohne) mindest|täglich kündbar|jederzeit kündbar/.test(t)) out.minimumTermMonths = 0;
  else { const m = /(?:mindest(?:vertrags)?laufzeit|erstlaufzeit|vertragslaufzeit|vertragsdauer|laufzeit)[^\d\n]{0,25}?(\d{1,2}|ein|einem|zwei)\s*(monat|jahr)/.exec(t) || /(?:^|\D)(12|24|36)\s*(monate)(?![a-z])/.exec(t); if (m) out.minimumTermMonths = small(m[1]) * (m[2] === "jahr" ? 12 : 1); }
  const anchor = /quartal(?:sende)?/.test(t) && /zum (?:ende des )?quartal/.test(t) ? "END_OF_QUARTER" : /jahresende|zum 31\.\s?12|ende des (?:kalender|versicherungs)jahres/.test(t) ? "END_OF_YEAR" : /monatsende|ende (?:des|eines|jedes) (?:kalender)?monats/.test(t) ? "END_OF_MONTH" : null, U = "(tag|woche|monat)", N = "(\\d{1,2}|einem|einen|einer|ein|eine|zwei|drei|vier|sechs)";
  const n = new RegExp("(?:kündigungsfrist|mit (?:einer )?frist|frist)[^\\d\\n]{0,24}?" + N + "\\s*" + U).exec(t) || new RegExp(N + "\\s*" + U + "(?:e|en|n)?\\s+(?:vor|zum)\\s+(?:ablauf|ende|laufzeitende|vertragsende|monatsende|quartalsende|jahresende)").exec(t);
  if (/täglich kündbar|jederzeit kündbar/.test(t) && !n) Object.assign(out, { noticePeriodValue: 1, noticePeriodUnit: "DAYS", noticeAnchor: "ANYTIME" });
  else if (n) Object.assign(out, { noticePeriodValue: small(n[1]), noticePeriodUnit: { tag: "DAYS", woche: "WEEKS", monat: "MONTHS" }[n[2]], noticeAnchor: anchor || "END_OF_TERM" });
  else if (/monatlich kündbar/.test(t)) Object.assign(out, { noticePeriodValue: 1, noticePeriodUnit: "MONTHS", noticeAnchor: "END_OF_MONTH" });
  const r = /verlänger[a-z]*[^\d\n.]{0,50}?(\d{1,2}|ein|einen|eines|zwei)\s*(?:weiteres\s+|weitere\s+|weiteren\s+)?(monat|jahr)/.exec(t);
  if (/unbestimmte zeit|unbefristet/.test(t)) out.renewalMode = "INDEFINITE_MONTHLY"; else if (/endet automatisch|ohne dass es einer kündigung|keine (?:automatische )?verlängerung/.test(t)) out.renewalMode = "NONE"; else if (r) Object.assign(out, { renewalMode: "FIXED_EXTENSION", renewalMonths: Math.max(1, (small(r[1]) || 1) * (r[2] === "jahr" ? 12 : 1)) });
  const A = "(\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d{1,5}[.,]\\d{2})", amount = new RegExp("(?:monatspreis|grundpreis|monatsbeitrag|jahresbeitrag|beitrag|gesamtbetrag|monatlich|jährlich|abschlag|kaltmiete|warmmiete|preis|betrag)[^\\d\\n]{0,20}?" + A).exec(t) || new RegExp(A + "\\s*(?:€|eur)").exec(t) || new RegExp("(?:€|eur)\\s*" + A).exec(t);
  if (amount) { const near = t.slice(Math.max(0, amount.index - 5), amount.index + amount[0].length + 30), c = (x) => (/viertelj|quartal/.test(x) ? "QUARTERLY" : /halbj/.test(x) ? "SEMI_ANNUAL" : /jährlich|pro jahr|im jahr|\/\s?jahr|jahresbeitrag/.test(x) ? "YEARLY" : /monat|mtl/.test(x) ? "MONTHLY" : null); const v = cents(amount[1]); if (v > 0) Object.assign(out, { amountCents: v, billingCycle: c(near) || c(t) || "MONTHLY" }); }
  const number = /(?:kundennummer|kunden-nr\.?|kd\.?-?nr\.?|vertragsnummer|vertrags-nr\.?|policennummer|versicherungsnummer|mitgliedsnummer)\s*[:#\-]?\s*([a-z0-9][a-z0-9\-/]{3,24})/i.exec(text), mail = /[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i.exec(text); if (number && /\d/.test(number[1])) out.customerNumber = number[1]; if (mail) out.cancellationEmail = mail[0];
  return out;
}
const FOUND = { providerName: "Anbieter", amountCents: "Betrag", startDateEpochDay: "Beginn", minimumTermMonths: "Laufzeit", noticePeriodValue: "Frist", customerNumber: "Kundennummer" };
export const foundIn = (x) => Object.entries(FOUND).filter(([k]) => k in x).map(([, v]) => v);

// ---------- Tabelle ----------
const cell = (x) => { let s = String(x ?? "").replace(/\r?\n/g, " "); if (/^[=+\-@]/.test(s) && !/^-?[\d.,]+$/.test(s)) s = "'" + s; return /[";]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const HEAD = ["Anbieter", "Vertrag", "Bereich", "Betrag in Euro", "Zahlweise", "Im Jahr in Euro", "Beginn", "Laufzeit in Monaten", "Frist", "Einheit", "Bezug", "Verlängerung", "Kündigen bis", "Vertragsende", "Stand", "Kundennummer", "E-Mail", "Notiz"];
export const table = (state, now) => [HEAD, ...live(state).map((c) => { const p = plan(c, now); return [c.providerName, c.contractTitle, CATEGORIES[c.category][0], fix(c.amountCents / 100, 2), CYCLES[c.billingCycle][0], fix(yearly(c) / 100, 2), date(c.startDateEpochDay), c.minimumTermMonths, c.noticePeriodValue, UNITS[c.noticePeriodUnit][0], ANCHORS[c.noticeAnchor], RENEWALS[c.renewalMode], p.day == null ? "" : date(p.day), date(p.end), STATES[c.cancellationStatus], c.customerNumber, c.cancellationEmail, c.notes]; })].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
function row(line, sep) { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const x = line[i]; if (q) { if (x === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += x; } else if (x === '"') q = true; else if (x === sep) { out.push(cur); cur = ""; } else cur += x; } return [...out, cur].map((x) => x.trim()); }
/** Liest Verträge aus einer Tabelle, auch aus fremden: Es zählen die Spaltennamen. */
export function readTable(text, now) {
  const l = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((x) => x.trim()); if (l.length < 2) return []; const sep = (l[0].match(/;/g) || []).length >= (l[0].match(/,/g) || []).length ? ";" : ",", h = row(l[0], sep).map((x) => x.toLowerCase()), at = (...n) => { for (const w of n) { const i = h.findIndex((x) => x.startsWith(w)); if (i >= 0) return i; } return -1; }, key = (map, v, def) => Object.entries(map).find(([k, x]) => k.toLowerCase() === v.toLowerCase() || (Array.isArray(x) ? x[0] : x).toLowerCase() === v.toLowerCase())?.[0] || def;
  const col = { p: at("anbieter", "provider", "name"), t: at("vertragstitel", "vertrag", "tarif", "titel"), c: at("bereich", "kategorie"), a: at("betrag", "preis", "kosten"), z: at("zahlweise", "abrechnung"), s: at("beginn", "start"), m: at("laufzeit"), n: at("frist"), u: at("einheit"), b: at("bezug"), v: at("verlängerung"), k: at("kundennummer"), e: at("e-mail", "kündigungs-e-mail"), o: at("notiz") }; if (col.p < 0) return [];
  return l.slice(1).map((x) => { const r = row(x, sep), g = (k) => (col[k] < 0 ? "" : r[col[k]] || ""), a = cents(g("a")), num = (k, def) => (/^\d{1,3}$/.test(g(k)) ? Number(g(k)) : def); return !g("p") ? null : { providerName: g("p"), contractTitle: g("t"), category: key(CATEGORIES, g("c"), "SONSTIGES"), amountCents: a > 0 ? a : 0, billingCycle: key(CYCLES, g("z"), "MONTHLY"), startDateEpochDay: germanDate(g("s")) ?? fromIso(g("s")) ?? now, minimumTermMonths: num("m", 12), noticePeriodValue: num("n", 1), noticePeriodUnit: key(UNITS, g("u"), "MONTHS"), noticeAnchor: key(ANCHORS, g("b"), "END_OF_TERM"), renewalMode: key(RENEWALS, g("v"), "INDEFINITE_MONTHLY"), customerNumber: g("k"), cancellationEmail: g("e"), notes: g("o") }; }).filter(Boolean);
}

// ---------- Sicherung ----------
export const FOLDER = "dokumente/";
export const fileName = (p) => String(p || "").split(/[/\\]/).pop();
export const payload = (state) => { const s = state.settings; return { formatVersion: 5, app: "Fristenlotse", exportedAtMillis: Date.now(), contracts: state.contracts, sender: { name: s.senderName, street: s.senderStreet, city: s.senderCity, email: s.senderEmail } }; };
const WRONG = "Das ist keine Fristenlotse-Sicherung.", LISTS = { attachments: (x) => x && (x.path || x.fileName) && { path: FOLDER + fileName(x.path || x.fileName), label: String(x.label || "Dokument"), mimeType: String(x.mimeType || "image/jpeg"), addedAtMillis: Number(x.addedAtMillis) || 0 }, priceHistory: (x) => x && Number.isFinite(x.dateEpochDay) && Number.isFinite(x.amountCents) && { dateEpochDay: x.dateEpochDay, amountCents: x.amountCents, note: String(x.note || "") }, tags: (x) => typeof x === "string" && x, auditLog: (x) => x && Number.isFinite(x.timestampMillis) && { timestampMillis: x.timestampMillis, action: String(x.action || ""), detail: String(x.detail || "") }, checklist: (x) => x && x.id && { id: String(x.id), label: String(x.label || ""), done: Boolean(x.done) } };
const ENUMS = { category: CATEGORIES, billingCycle: CYCLES, noticePeriodUnit: UNITS, noticeAnchor: ANCHORS, renewalMode: RENEWALS, cancellationStatus: STATES, reminderProfile: PROFILES, paymentMethod: PAYMENTS };
/** Prüft eine Sicherung (auch aus den ersten Fassungen) und füllt fehlende oder unbrauchbare Felder mit Vorgaben. */
export function readPayload(p) {
  if (!p || !Array.isArray(p.contracts) || (p.app && p.app !== "Fristenlotse") || (p.contracts.length && !("providerName" in (p.contracts[0] || {})))) throw new Error(WRONG); const ids = new Set(); let next = p.contracts.reduce((a, x) => Math.max(a, Number.isInteger(x?.id) ? x.id : 0), 0) + 1;
  const contracts = p.contracts.filter((x) => x && typeof x.providerName === "string").map((x) => {
    const y = { id: Number.isInteger(x.id) && x.id > 0 && !ids.has(x.id) ? x.id : next++ }; ids.add(y.id);
    for (const [k, def] of Object.entries(DEFAULTS)) { let g = x[k]; if (g === undefined && k.endsWith("EpochDay") && typeof x[{ startDateEpochDay: "startDate", cancelledAtEpochDay: "cancelledAt", trialEndDateEpochDay: "trialEndDate", snoozeUntilEpochDay: "snoozeUntil" }[k]] === "string") g = fromIso(x[{ startDateEpochDay: "startDate", cancelledAtEpochDay: "cancelledAt", trialEndDateEpochDay: "trialEndDate", snoozeUntilEpochDay: "snoozeUntil" }[k]]); y[k] = ENUMS[k] ? (Object.hasOwn(ENUMS[k], g) ? g : def) : LISTS[k] ? (Array.isArray(g) ? g.map(LISTS[k]).filter(Boolean) : []) : def === null ? (Number.isFinite(g) ? g : null) : typeof g === typeof def && (typeof g !== "number" || Number.isFinite(g)) ? g : def; }
    if (x.isCancelled && y.cancellationStatus === "ACTIVE") y.cancellationStatus = "CANCELLED"; const doc = x.documentFileName || x.documentImagePath; if (doc && !y.attachments.some((a) => fileName(a.path) === fileName(doc))) y.attachments.unshift(LISTS.attachments({ path: doc })); if (!y.startDateEpochDay) y.startDateEpochDay = dayOf(y.createdAtMillis || Date.now()); y.minimumTermMonths = Math.min(240, Math.max(0, y.minimumTermMonths)); y.renewalMonths = Math.min(120, Math.max(0, y.renewalMonths)); return y;
  });
  const s = p.sender || {}, z = (v) => (typeof v === "string" ? v : ""); return { contracts, sender: { senderName: z(s.name), senderStreet: z(s.street), senderCity: z(s.city), senderEmail: z(s.email) } };
}
const C = globalThis.crypto, MAGIC = [70, 76, 69, 78, 67, 51];
export const toBase64 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function key(pw, salt) { return C.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, await C.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
/** Verschlüsselte Datei: Kennung, 16 Byte Salz, 12 Byte Startwert, Inhalt. Gleiches Format wie in den ersten Fassungen. */
export async function encrypt(bytes, pw) { const salt = C.getRandomValues(new Uint8Array(16)), iv = C.getRandomValues(new Uint8Array(12)); return new Uint8Array([...MAGIC, ...salt, ...iv, ...new Uint8Array(await C.subtle.encrypt({ name: "AES-GCM", iv }, await key(pw, salt), bytes))]); }
export const isSealed = (b) => b.length > 50 && MAGIC.every((x, i) => b[i] === x);
export async function decrypt(b, pw) { if (!isSealed(b)) throw new Error(WRONG); return new Uint8Array(await C.subtle.decrypt({ name: "AES-GCM", iv: b.slice(22, 34) }, await key(pw, b.slice(6, 22)), b.slice(34))); }
export function hashPin(pin) { let h = 2166136261; const s = "FL-PIN-v2:" + String(pin || ""); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, "0"); }
export const verifyPin = (pin, hash) => Boolean(pin && hash && hashPin(pin) === hash);
