import { addMonths, checklist, make, noon, readPayload, today } from "./fristen.js";

const KEY = "fristenlotse.state.v5", OLD = "fristenlotse_db_v4";
export const defaultSettings = () => ({ onboardingDone: false, theme: "pflaume", darkMode: false, highContrast: false, reducedMotion: false, pinHash: null, biometricsEnabled: false, remind: false, remindMinute: 540, budgetCents: 0, senderName: "", senderStreet: "", senderCity: "", senderEmail: "" });
export const emptyState = () => ({ settings: defaultSettings(), contracts: [] });
export function loadState() {
  try { const p = JSON.parse(localStorage.getItem(KEY)); if (p) return { ...emptyState(), ...p, settings: { ...defaultSettings(), ...p.settings } }; } catch {}
  try { const p = JSON.parse(localStorage.getItem(OLD)); if (p?.contracts?.length) return { settings: { ...defaultSettings(), onboardingDone: true }, contracts: readPayload(p).contracts }; } catch {}
  return emptyState();
}
export const saveState = (s) => localStorage.setItem(KEY, JSON.stringify(s));
export const savedRaw = () => localStorage.getItem(KEY);
export const clearState = () => { localStorage.removeItem(KEY); localStorage.removeItem(OLD); };

/** Beispiel mit erfundenen Anbietern: eine nahe Frist, ein Probeabo, eine offene Kündigung und der übliche Rest. */
export function exampleState(settings) {
  const s = emptyState(), T = today(); s.settings = { ...settings, onboardingDone: true, budgetCents: 28000, senderName: settings.senderName || "Mara Beispiel", senderStreet: settings.senderStreet || "Lindenweg 4", senderCity: settings.senderCity || "50667 Köln" };
  /** Beginn, damit die Kündigung in genau so vielen Tagen da sein muss (ein Monat Frist, m Monate Laufzeit). */
  const due = (days, m) => addMonths(addMonths(T + days, 1) + 1, -m), add = (providerName, contractTitle, category, euro, startDateEpochDay, o = {}) => make(s, { providerName, contractTitle, category, amountCents: Math.round(euro * 100), startDateEpochDay, createdAtMillis: noon(Math.min(startDateEpochDay, T - 30)), updatedAtMillis: noon(T - 5), paymentMethod: "SEPA_LASTSCHRIFT", ...o });
  add("Nordfunk", "Allnet 20 GB", "MOBILFUNK", 29.99, due(9, 24), { minimumTermMonths: 24, customerNumber: "NF-204 118", cancellationEmail: "service@nordfunk.example", cancellationAddress: "Hafenstraße 12\n20457 Hamburg" });
  add("Hörzeit", "Hörbuch-Abo", "STREAMING", 9.95, T - 25, { minimumTermMonths: 0, noticePeriodUnit: "DAYS", noticeAnchor: "ANYTIME", isTrial: true, trialEndDateEpochDay: T + 5, reminderProfile: "TRIAL", paymentMethod: "PAYPAL" });
  add("Studio Kraftwerk", "Mitgliedschaft", "FITNESS", 34.9, due(68, 12), { monthlyUsageCount: 2, customerNumber: "M 7731", priceHistory: [{ dateEpochDay: due(68, 12), amountCents: 2990, note: "" }, { dateEpochDay: T - 20, amountCents: 3490, note: "" }] });
  add("Rheinschutz", "Kfz-Versicherung", "VERSICHERUNG", 486, addMonths(T, -40), { billingCycle: "YEARLY", noticeAnchor: "END_OF_YEAR", renewalMode: "FIXED_EXTENSION", customerNumber: "RS 55-2198", isPinned: true });
  add("Rheinschutz", "Haftpflicht", "VERSICHERUNG", 62.4, addMonths(T, -28), { billingCycle: "YEARLY", noticePeriodValue: 3, renewalMode: "FIXED_EXTENSION", customerNumber: "RS 55-2199" });
  add("Glasnetz", "Internet 100", "INTERNET", 39.95, addMonths(T, -31), { minimumTermMonths: 24, customerNumber: "GN 88031" });
  add("Stadtwerke", "Strom Natur", "STROM_GAS", 78, due(131, 12), { customerNumber: "SW 40-771" });
  add("Filmbox", "Abo mit zwei Geräten", "STREAMING", 13.99, addMonths(T, -19), { minimumTermMonths: 0, noticePeriodUnit: "DAYS", noticeAnchor: "ANYTIME", paymentMethod: "KREDITKARTE", monthlyUsageCount: 14 });
  add("Tagesblatt", "Digital-Abo", "ZEITUNG_MAGAZIN", 19.9, addMonths(T, -14), { cancellationStatus: "CANCELLED", cancelledAtEpochDay: T + 21, checklist: checklist(["chk_cust", "chk_send"]), auditLog: [{ timestampMillis: noon(T - 16), action: "Verschickt", detail: "Normale Kündigung" }] });
  add("Kochkiste", "Kochbox für zwei", "SONSTIGES", 54.9, addMonths(T, -9), { cancellationStatus: "CONFIRMED", cancelledAtEpochDay: T - 34, checklist: checklist(["chk_cust", "chk_send", "chk_conf", "chk_sepa", "chk_ret"]), auditLog: [{ timestampMillis: noon(T - 62), action: "Verschickt", detail: "Normale Kündigung" }, { timestampMillis: noon(T - 57), action: "Bestätigt", detail: "" }] });
  return s;
}
