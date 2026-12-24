// Fristenlotse v4.0 – Datenmodelle & Enums (1:1 Portierung der Android-Version)

export const ContractCategory = {
  MOBILFUNK: { name: "MOBILFUNK", displayName: "Mobilfunk", color: "#0B6E7A", defaultTermMonths: 24, defaultNoticeMonths: 1, icon: "phone" },
  INTERNET: { name: "INTERNET", displayName: "Internet & Festnetz", color: "#1D6FD8", defaultTermMonths: 24, defaultNoticeMonths: 1, icon: "wifi" },
  STROM_GAS: { name: "STROM_GAS", displayName: "Strom & Gas", color: "#E07A16", defaultTermMonths: 12, defaultNoticeMonths: 1, icon: "bolt" },
  VERSICHERUNG: { name: "VERSICHERUNG", displayName: "Versicherung", color: "#4348B5", defaultTermMonths: 12, defaultNoticeMonths: 3, icon: "shield" },
  FITNESS: { name: "FITNESS", displayName: "Fitness & Verein", color: "#D84315", defaultTermMonths: 12, defaultNoticeMonths: 1, icon: "fitness" },
  STREAMING: { name: "STREAMING", displayName: "Streaming & Medien", color: "#8E24AA", defaultTermMonths: 0, defaultNoticeMonths: 1, icon: "movie" },
  MIETE: { name: "MIETE", displayName: "Miete & Wohnen", color: "#00796B", defaultTermMonths: 0, defaultNoticeMonths: 3, icon: "home" },
  ZEITUNG_MAGAZIN: { name: "ZEITUNG_MAGAZIN", displayName: "Zeitung & Magazin", color: "#C2185B", defaultTermMonths: 12, defaultNoticeMonths: 1, icon: "news" },
  SOFTWARE: { name: "SOFTWARE", displayName: "Software & Cloud", color: "#455A64", defaultTermMonths: 12, defaultNoticeMonths: 1, icon: "laptop" },
  SONSTIGES: { name: "SONSTIGES", displayName: "Sonstiges", color: "#546E7A", defaultTermMonths: 12, defaultNoticeMonths: 1, icon: "doc" },
};

export const BillingCycle = {
  MONTHLY: { name: "MONTHLY", displayName: "Monatlich", shortLabel: "Monat" },
  QUARTERLY: { name: "QUARTERLY", displayName: "Vierteljährlich", shortLabel: "Quartal" },
  SEMI_ANNUAL: { name: "SEMI_ANNUAL", displayName: "Halbjährlich", shortLabel: "Halbjahr" },
  YEARLY: { name: "YEARLY", displayName: "Jährlich", shortLabel: "Jahr" },
};

export const NoticePeriodUnit = {
  DAYS: { name: "DAYS", displayName: "Tage", singularName: "Tag" },
  WEEKS: { name: "WEEKS", displayName: "Wochen", singularName: "Woche" },
  MONTHS: { name: "MONTHS", displayName: "Monate", singularName: "Monat" },
};

export function formatNoticeUnit(unitName, value) {
  const u = NoticePeriodUnit[unitName] || NoticePeriodUnit.MONTHS;
  return value === 1 ? `1 ${u.singularName}` : `${value} ${u.displayName}`;
}

export const NoticeAnchor = {
  END_OF_TERM: { name: "END_OF_TERM", displayName: "zum Laufzeitende" },
  END_OF_MONTH: { name: "END_OF_MONTH", displayName: "zum Monatsende" },
  END_OF_QUARTER: { name: "END_OF_QUARTER", displayName: "zum Quartalsende" },
  END_OF_YEAR: { name: "END_OF_YEAR", displayName: "zum Jahresende" },
  ANYTIME: { name: "ANYTIME", displayName: "jederzeit mit Frist" },
};

export const RenewalMode = {
  INDEFINITE_MONTHLY: { name: "INDEFINITE_MONTHLY", displayName: "Unbestimmte Zeit (1 Monat Frist)" },
  FIXED_EXTENSION: { name: "FIXED_EXTENSION", displayName: "Feste Verlängerung" },
  NONE: { name: "NONE", displayName: "Endet automatisch" },
};

export const ContractUrgency = {
  RELAXED: { name: "RELAXED", displayName: "Entspannt", color: "#15803D" },
  SOON: { name: "SOON", displayName: "Bald fällig", color: "#D97706" },
  URGENT: { name: "URGENT", displayName: "Dringend", color: "#D03030" },
  CANCELLED: { name: "CANCELLED", displayName: "Gekündigt", color: "#64748B" },
};

export const CancellationStatus = {
  ACTIVE: { name: "ACTIVE", displayName: "Aktiv", shortLabel: "Aktiv", isEffectivelyCancelled: false },
  PREPARED: { name: "PREPARED", displayName: "Kündigung vorbereitet", shortLabel: "Vorbereitet", isEffectivelyCancelled: false },
  CANCELLED: { name: "CANCELLED", displayName: "Gekündigt (warte auf Bestätigung)", shortLabel: "Gekündigt", isEffectivelyCancelled: true },
  CONFIRMED: { name: "CONFIRMED", displayName: "Kündigung bestätigt", shortLabel: "Bestätigt", isEffectivelyCancelled: true },
};

export const ReminderProfile = {
  STANDARD: { name: "STANDARD", displayName: "Standard", description: "30, 14 und 3 Tage vorher", defaultDays: [30, 14, 3] },
  CRITICAL: { name: "CRITICAL", displayName: "Wichtig / Früh", description: "60, 30, 14, 7, 3 und 1 Tag vorher", defaultDays: [60, 30, 14, 7, 3, 1] },
  TRIAL: { name: "TRIAL", displayName: "Probeabo", description: "7, 3, 1 und 0 Tage vorher", defaultDays: [7, 3, 1, 0] },
  MINIMAL: { name: "MINIMAL", displayName: "Kompakt", description: "7 und 1 Tag vorher", defaultDays: [7, 1] },
  MUTED: { name: "MUTED", displayName: "Stumm", description: "Keine Erinnerung für diesen Vertrag", defaultDays: [] },
};

export const SortOption = {
  URGENCY: { name: "URGENCY", label: "Nächste Frist" },
  COST_DESC: { name: "COST_DESC", label: "Kosten (hoch → niedrig)" },
  COST_ASC: { name: "COST_ASC", label: "Kosten (niedrig → hoch)" },
  PROVIDER_AZ: { name: "PROVIDER_AZ", label: "Anbieter (A–Z)" },
  RATING_ASC: { name: "RATING_ASC", label: "Zufriedenheit (niedrig → hoch)" },
  NEWEST: { name: "NEWEST", label: "Zuletzt bearbeitet" },
};

export const PaymentMethod = {
  NONE: { name: "NONE", displayName: "Nicht angegeben", shortLabel: "Offen", color: "#607D8B" },
  SEPA_LASTSCHRIFT: { name: "SEPA_LASTSCHRIFT", displayName: "SEPA-Lastschrift", shortLabel: "SEPA", color: "#0B6E7A" },
  PAYPAL: { name: "PAYPAL", displayName: "PayPal", shortLabel: "PayPal", color: "#1D6FD8" },
  KREDITKARTE: { name: "KREDITKARTE", displayName: "Kredit- / Debitkarte", shortLabel: "Karte", color: "#7C3AED" },
  UEBERWEISUNG: { name: "UEBERWEISUNG", displayName: "Dauerauftrag / Überweisung", shortLabel: "Überweisung", color: "#15803D" },
  APPLE_GOOGLE_PAY: { name: "APPLE_GOOGLE_PAY", displayName: "Apple / Google Pay", shortLabel: "Wallet", color: "#334155" },
  KLARNA: { name: "KLARNA", displayName: "Klarna / Rechnung", shortLabel: "Rechnung", color: "#D97706" },
  SONSTIGES: { name: "SONSTIGES", displayName: "Sonstige Zahlungsart", shortLabel: "Sonstiges", color: "#546E7A" },
};

export const CancellationReason = {
  ORDINARY: { name: "ORDINARY", displayName: "Ordentliche Kündigung", shortLabel: "Ordentlich" },
  PRICE_INCREASE: { name: "PRICE_INCREASE", displayName: "Sonderkündigung (Preiserhöhung)", shortLabel: "Preiserhöhung" },
  WITHDRAWAL_14_DAYS: { name: "WITHDRAWAL_14_DAYS", displayName: "Widerruf (14 Tage)", shortLabel: "Widerruf" },
  TRIAL_END: { name: "TRIAL_END", displayName: "Probeabo beenden", shortLabel: "Probeabo" },
};

export const ThemeMode = {
  SYSTEM: { name: "SYSTEM", label: "System" },
  LIGHT: { name: "LIGHT", label: "Hell" },
  DARK: { name: "DARK", label: "Dunkel" },
};

export const AccentPalette = {
  OCEAN_3D: { name: "OCEAN_3D", label: "Ozean-Saphir", deep: "#0D1E3A", mid: "#0B5D6B", bright: "#14B8A6", glow: "#38BDF8" },
  EMERALD_LUX: { name: "EMERALD_LUX", label: "Smaragd-Tresor", deep: "#062C22", mid: "#0F6B4A", bright: "#10B981", glow: "#6EE7B7" },
  ROYAL_VIOLET: { name: "ROYAL_VIOLET", label: "Amethyst-Nacht", deep: "#1E1145", mid: "#5B21B6", bright: "#8B5CF6", glow: "#C4B5FD" },
  AMBER_GOLD: { name: "AMBER_GOLD", label: "Bernstein-Kupfer", deep: "#3B1A06", mid: "#B45309", bright: "#F59E0B", glow: "#FDE68A" },
  CRIMSON_CORAL: { name: "CRIMSON_CORAL", label: "Korallen-Rubin", deep: "#3D0C1D", mid: "#BE123C", bright: "#F43F5E", glow: "#FDA4AF" },
};

export const OcrConfidence = {
  HIGH: { name: "HIGH", label: "Sicher erkannt" },
  MEDIUM: { name: "MEDIUM", label: "Bitte prüfen" },
  LOW: { name: "LOW", label: "Unsicher" },
  NONE: { name: "NONE", label: "Nicht erkannt" },
};

export function defaultCancellationChecklist() {
  return [
    { id: "chk_cust", label: "Kunden- & Vertragsnummer geprüft", done: false },
    { id: "chk_send", label: "Kündigung per PDF oder E-Mail versendet", done: false },
    { id: "chk_conf", label: "Kündigungsbestätigung erhalten & abgelegt", done: false },
    { id: "chk_sepa", label: "Letzte Abbuchung / SEPA-Mandat kontrolliert", done: false },
    { id: "chk_ret", label: "Hardware, Router oder SIM-Karte geklärt", done: false },
  ];
}

export function defaultSettings() {
  return {
    onboardingCompleted: false,
    notificationsEnabled: true,
    reminderDays: [30, 14, 3],
    defaultReminderProfile: "STANDARD",
    themeMode: "SYSTEM",
    highContrast: false,
    reducedMotion: false,
    appLockEnabled: false,
    biometricEnabled: true,
    pinHash: "",
    senderProfile: { name: "", street: "", city: "", email: "" },
    monthlyBudgetCents: 0,
    autoLockTimeoutMinutes: 0,
    autoBackupEnabled: true,
    lastAutoBackupMillis: 0,
    accentPalette: "OCEAN_3D",
    depth3DEnabled: true,
    privacyScreenEnabled: true,
  };
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function createContract(overrides = {}) {
  const now = Date.now();
  const status = CancellationStatus[overrides.cancellationStatus]
    ? overrides.cancellationStatus
    : overrides.isCancelled
      ? "CANCELLED"
      : "ACTIVE";
  return {
    id: overrides.id ?? 0,
    providerName: "",
    contractTitle: "",
    category: "SONSTIGES",
    amountCents: 0,
    billingCycle: "MONTHLY",
    startDate: todayIso(),
    minimumTermMonths: 12,
    noticePeriodValue: 1,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_TERM",
    renewalMode: "INDEFINITE_MONTHLY",
    renewalMonths: 12,
    customerNumber: "",
    cancellationEmail: "",
    cancellationUrl: "",
    cancellationAddress: "",
    notes: "",
    documentImagePath: null,
    ocrRawText: "",
    isCancelled: false,
    cancelledAt: null,
    isSavingsCandidate: false,
    createdAtMillis: now,
    updatedAtMillis: now,
    cancellationStatus: status,
    isTrial: false,
    trialEndDate: null,
    reminderProfile: "STANDARD",
    attachments: [],
    priceHistory: [],
    deletedAtMillis: null,
    tags: [],
    monthlyUsageCount: 0,
    snoozeUntil: null,
    auditLog: [],
    isPinned: false,
    paymentMethod: "NONE",
    accountHint: "",
    satisfactionRating: 0,
    checklist: [],
    ...overrides,
  };
}

export function isEffectiveCancelled(c) {
  return Boolean(c.isCancelled || CancellationStatus[c.cancellationStatus]?.isEffectivelyCancelled);
}

export function isInTrash(c) {
  return c.deletedAtMillis != null;
}

export function displayTitle(c) {
  return (c.contractTitle || "").trim() || (ContractCategory[c.category]?.displayName ?? "Sonstiges");
}

export function allDocumentPaths(c) {
  const fromAtt = (c.attachments || []).map((a) => a.path).filter(Boolean);
  if (c.documentImagePath && !fromAtt.includes(c.documentImagePath)) {
    return [c.documentImagePath, ...fromAtt];
  }
  return fromAtt;
}

export function latestPriceIncreasePercent(c) {
  const sorted = [...(c.priceHistory || [])].sort((a, b) => a.dateEpochDay - b.dateEpochDay);
  if (sorted.length < 2) return null;
  const prev = sorted[sorted.length - 2].amountCents;
  const curr = sorted[sorted.length - 1].amountCents;
  if (prev <= 0 || curr <= prev) return null;
  return Math.max(1, Math.trunc(((curr - prev) / prev) * 100));
}

export function hasPriceIncrease(c) {
  return latestPriceIncreasePercent(c) != null;
}

export function checklistProgress(c) {
  const list = c.checklist || [];
  if (!list.length) return 0;
  return list.filter((i) => i.done).length / list.length;
}
