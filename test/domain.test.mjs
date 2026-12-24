import test from "node:test";
import assert from "node:assert/strict";
import {
  CancellationStatus,
  ContractCategory,
  PaymentMethod,
  createContract,
  defaultCancellationChecklist,
  latestPriceIncreasePercent,
} from "../src-web/models.js";
import {
  BackupCodec,
  CancellationLetterGenerator,
  ContractHealthAnalyzer,
  CostCalculator,
  CsvExporter,
  DeadlineCalculator,
  EncryptedBackupCrypto,
  GermanContractOcrParser,
  IcsCalendarExporter,
  PinHasher,
  SavingsAdvisor,
  toEpochDay,
} from "../src-web/domain.js";
import { PROVIDER_TEMPLATES, searchProviderTemplates } from "../src-web/templates.js";

// ==================== DeadlineCalculator (9 tests) ====================

test("standard24MonthContract_oneMonthNoticeToEndOfTerm", () => {
  const c = createContract({
    providerName: "Telekom",
    startDate: "2024-03-15",
    minimumTermMonths: 24,
    noticePeriodValue: 1,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_TERM",
    renewalMode: "INDEFINITE_MONTHLY",
  });
  const res = DeadlineCalculator.calculate(c, "2025-06-01");
  assert.equal(res.effectiveEndDate, "2026-03-15");
  assert.equal(res.nextCancellationDeadline, "2026-02-15");
  assert.equal(res.urgency, "RELAXED");
  assert.equal(res.missedCurrentPeriod, false);
});

test("endOfMonthClamping_nonLeapYearAndLeapYear", () => {
  assert.equal(DeadlineCalculator.subtractPeriod("2025-03-31", 1, "MONTHS"), "2025-02-28");
  assert.equal(DeadlineCalculator.subtractPeriod("2024-03-31", 1, "MONTHS"), "2024-02-29");
});

test("leapYearStartDate_24MonthsClampsToFeb28", () => {
  const c = createContract({
    providerName: "Fitness",
    startDate: "2024-02-29",
    minimumTermMonths: 24,
    noticePeriodValue: 1,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_TERM",
  });
  const res = DeadlineCalculator.calculate(c, "2025-01-10");
  assert.equal(res.effectiveEndDate, "2026-02-28");
  assert.equal(res.nextCancellationDeadline, "2026-01-31");
});

test("quarterEnd_threeMonthsNotice", () => {
  const c = createContract({
    providerName: "Allianz",
    startDate: "2024-01-01",
    minimumTermMonths: 12,
    noticePeriodValue: 3,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_QUARTER",
    renewalMode: "FIXED_EXTENSION",
    renewalMonths: 12,
  });
  const res = DeadlineCalculator.calculate(c, "2024-05-01");
  assert.equal(res.effectiveEndDate, "2024-12-31");
  assert.equal(res.nextCancellationDeadline, "2024-09-30");
});

test("yearEnd_kfzInsuranceNovember30Deadline", () => {
  const c = createContract({
    providerName: "HUK-COBURG",
    startDate: "2025-01-01",
    minimumTermMonths: 12,
    noticePeriodValue: 1,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_YEAR",
    renewalMode: "FIXED_EXTENSION",
    renewalMonths: 12,
  });
  const res = DeadlineCalculator.calculate(c, "2025-11-25");
  assert.equal(res.effectiveEndDate, "2025-12-31");
  assert.equal(res.nextCancellationDeadline, "2025-11-30");
  assert.equal(res.daysUntilDeadline, 5);
  assert.equal(res.urgency, "URGENT");
});

test("missedDeadline_fixedExtensionRollsToNextYearAndFlagsMissed", () => {
  const c = createContract({
    providerName: "Versicherung",
    startDate: "2025-01-01",
    minimumTermMonths: 12,
    noticePeriodValue: 1,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_YEAR",
    renewalMode: "FIXED_EXTENSION",
    renewalMonths: 12,
  });
  const res = DeadlineCalculator.calculate(c, "2025-12-05");
  assert.equal(res.missedCurrentPeriod, true);
  assert.equal(res.effectiveEndDate, "2026-12-31");
  assert.equal(res.nextCancellationDeadline, "2026-11-30");
  assert.equal(res.urgency, "URGENT");
});

test("missedDeadline_indefiniteMonthlyRollsToNextMonthEnd", () => {
  const c = createContract({
    providerName: "Telekom",
    startDate: "2023-01-15",
    minimumTermMonths: 24,
    noticePeriodValue: 1,
    noticePeriodUnit: "MONTHS",
    noticeAnchor: "END_OF_TERM",
    renewalMode: "INDEFINITE_MONTHLY",
  });
  const res = DeadlineCalculator.calculate(c, "2025-02-10");
  assert.equal(res.effectiveEndDate, "2025-03-31");
  assert.equal(res.nextCancellationDeadline, "2025-02-28");
});

test("anytimeDailyCancellable_returnsToday", () => {
  const c = createContract({
    providerName: "Netflix",
    startDate: "2024-01-01",
    minimumTermMonths: 0,
    noticePeriodValue: 0,
    noticePeriodUnit: "DAYS",
    noticeAnchor: "ANYTIME",
  });
  const res = DeadlineCalculator.calculate(c, "2025-05-10");
  assert.equal(res.nextCancellationDeadline, "2025-05-10");
  assert.equal(res.urgency, "RELAXED");
});

test("cancelledContract_returnsCancelledUrgency", () => {
  const c = createContract({
    providerName: "Spotify",
    isCancelled: true,
    cancellationStatus: "CANCELLED",
    cancelledAt: "2025-06-30",
  });
  const res = DeadlineCalculator.calculate(c, "2025-05-01");
  assert.equal(res.urgency, "CANCELLED");
  assert.equal(res.effectiveEndDate, "2025-06-30");
});

// ==================== CostCalculator (3 tests) ====================

test("normalizesAllBillingCyclesAccurately", () => {
  assert.equal(CostCalculator.monthlyCents(1999, "MONTHLY"), 1999);
  assert.equal(CostCalculator.yearlyCents(1999, "MONTHLY"), 23988);
  assert.equal(CostCalculator.monthlyCents(3000, "QUARTERLY"), 1000);
  assert.equal(CostCalculator.yearlyCents(3000, "QUARTERLY"), 12000);
  assert.equal(CostCalculator.monthlyCents(6000, "SEMI_ANNUAL"), 1000);
  assert.equal(CostCalculator.yearlyCents(6000, "SEMI_ANNUAL"), 12000);
  assert.equal(CostCalculator.monthlyCents(12000, "YEARLY"), 1000);
  assert.equal(CostCalculator.yearlyCents(12000, "YEARLY"), 12000);
});

test("summarizesPortfolioExcludingCancelledAndCalculatingSavings", () => {
  const list = [
    createContract({ id: 1, providerName: "A", category: "MOBILFUNK", amountCents: 3000, billingCycle: "MONTHLY", isSavingsCandidate: true }),
    createContract({ id: 2, providerName: "B", category: "STREAMING", amountCents: 12000, billingCycle: "YEARLY" }),
    createContract({ id: 3, providerName: "C", category: "FITNESS", amountCents: 5000, billingCycle: "MONTHLY", isCancelled: true, cancellationStatus: "CANCELLED" }),
  ];
  const s = CostCalculator.summarize(list, "2025-05-01");
  assert.equal(s.activeCount, 2);
  assert.equal(s.cancelledCount, 1);
  assert.equal(s.totalYearlyCents, 48000);
  assert.equal(s.totalMonthlyCents, 4000);
  assert.equal(s.savingsYearlyCents, 36000);
  assert.equal(s.categoryBreakdown.length, 2);
});

test("parsesGermanAndStandardEuroFormats", () => {
  assert.equal(CostCalculator.parseEuroToCents("39,95 €"), 3995);
  assert.equal(CostCalculator.parseEuroToCents("1.234,56 EUR"), 123456);
  assert.equal(CostCalculator.parseEuroToCents("19.99"), 1999);
  assert.equal(CostCalculator.parseEuroToCents("invalid"), null);
});

// ==================== GermanContractOcrParser (4 tests) ====================

test("parsesTelekomMobileContractCompletely", () => {
  const text = `Telekom Deutschland GmbH
Vertragsbestätigung MagentaMobil M
Kundennummer: KD-987654321
Vertragsbeginn: 01.04.2025
Mindestlaufzeit: 24 Monate
Kündigungsfrist: 1 Monat zum Laufzeitende
Verlängerung: auf unbestimmte Zeit
Monatspreis: 49,95 €
E-Mail: kundenservice@telekom.de`;
  const p = GermanContractOcrParser.parse(text);
  assert.equal(p.providerName, "Telekom Deutschland");
  assert.equal(p.category, "MOBILFUNK");
  assert.equal(p.customerNumber, "KD-987654321");
  assert.equal(p.startDate, "2025-04-01");
  assert.equal(p.minimumTermMonths, 24);
  assert.equal(p.noticePeriodValue, 1);
  assert.equal(p.noticePeriodUnit, "MONTHS");
  assert.equal(p.noticeAnchor, "END_OF_TERM");
  assert.equal(p.renewalMode, "INDEFINITE_MONTHLY");
  assert.equal(p.amountCents, 4995);
  assert.equal(p.cancellationEmail, "kundenservice@telekom.de");
  assert.equal(p.overallConfidence, "HIGH");
});

test("parsesInsuranceWithGermanMonthNameAndQuarterNotice", () => {
  const text = `Allianz Versicherungs-AG
Vertragsbeginn: 1. Januar 2025
Vertragslaufzeit: 1 Jahr
Kündigungsfrist: 3 Monate zum Quartalsende
Jahresbeitrag: 480,00 EUR`;
  const p = GermanContractOcrParser.parse(text);
  assert.equal(p.providerName, "Allianz");
  assert.equal(p.category, "VERSICHERUNG");
  assert.equal(p.startDate, "2025-01-01");
  assert.equal(p.minimumTermMonths, 12);
  assert.equal(p.noticePeriodValue, 3);
  assert.equal(p.noticeAnchor, "END_OF_QUARTER");
  assert.equal(p.amountCents, 48000);
  assert.equal(p.billingCycle, "YEARLY");
});

test("parsesDailyCancellableStreamingSubscription", () => {
  const text = `Netflix International B.V.
Standard-Abo täglich kündbar, keine Mindestlaufzeit
13,99 € pro Monat`;
  const p = GermanContractOcrParser.parse(text);
  assert.equal(p.providerName, "Netflix");
  assert.equal(p.category, "STREAMING");
  assert.equal(p.minimumTermMonths, 0);
  assert.equal(p.noticeAnchor, "ANYTIME");
  assert.equal(p.amountCents, 1399);
});

test("infersInternetCategoryForVodafoneFiber", () => {
  const p = GermanContractOcrParser.parse("Vodafone Glasfaser 500 Festnetz Anschluss 44,99 € monatlich");
  assert.equal(p.providerName, "Vodafone");
  assert.equal(p.category, "INTERNET");
});

// ==================== CancellationLetter & ICS (2 tests) ====================

test("generatesFormalGermanCancellationLetterWithAllFields", () => {
  const c = createContract({
    providerName: "Telekom Deutschland",
    contractTitle: "MagentaMobil M",
    customerNumber: "KD-123456",
    cancellationEmail: "service@telekom.de",
    startDate: "2024-01-01",
    minimumTermMonths: 24,
  });
  const sender = { name: "Max Mustermann", street: "Musterstraße 1", city: "10115 Berlin", email: "max@example.de" };
  const letter = CancellationLetterGenerator.generatePlainText(c, sender, "2025-06-01", "ORDINARY");
  assert.ok(letter.includes("Max Mustermann"));
  assert.ok(letter.includes("Telekom Deutschland"));
  assert.ok(letter.includes("KD-123456"));
  assert.ok(letter.includes("SEPA-Lastschriftmandat"));
  assert.ok(letter.includes("01.01.2026"));
});

test("generatesValidRfc5545IcsWithReminders", () => {
  const c = createContract({ id: 7, providerName: "Vodafone", startDate: "2024-03-01", minimumTermMonths: 24 });
  const ics = IcsCalendarExporter.generateIcsContent(c, "2025-06-01");
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("BEGIN:VEVENT"));
  assert.ok(ics.includes("TRIGGER:-P14D"));
  assert.ok(ics.includes("TRIGGER:-P3D"));
  assert.ok(ics.includes("END:VCALENDAR"));
});

// ==================== BackupManager (1 test) ====================

test("backupJsonRoundtripPreservesAllFieldsAndDocPaths", () => {
  const orig = createContract({
    providerName: "McFIT",
    contractTitle: "Classic",
    category: "FITNESS",
    amountCents: 2490,
    startDate: "2024-05-01",
    documentImagePath: "/docs/mcfit_scan.jpg",
    attachments: [{ path: "/docs/mcfit_add.jpg", label: "Anhang", mimeType: "image/jpeg", addedAtMillis: 1000 }],
  });
  const json = BackupCodec.encodeBackupJson([orig], 1700000000000);
  const decoded = BackupCodec.decodeBackupJson(json, {
    "mcfit_scan.jpg": "/restored/mcfit_scan.jpg",
    "mcfit_add.jpg": "/restored/mcfit_add.jpg",
  });
  assert.equal(decoded.length, 1);
  assert.equal(decoded[0].providerName, "McFIT");
  assert.equal(decoded[0].documentImagePath, "/restored/mcfit_scan.jpg");
  assert.equal(decoded[0].attachments[0].path, "/restored/mcfit_add.jpg");
});

// ==================== V2 Features (8 tests) ====================

test("trialSubscriptionPrioritizesTrialEndDate", () => {
  const c = createContract({
    providerName: "Audible",
    isTrial: true,
    trialEndDate: "2025-06-05",
    startDate: "2025-05-05",
    minimumTermMonths: 12,
  });
  const dl = DeadlineCalculator.calculate(c, "2025-06-01");
  assert.equal(dl.nextCancellationDeadline, "2025-06-05");
  assert.equal(dl.daysUntilDeadline, 4);
  assert.equal(dl.urgency, "URGENT");
});

test("calendarEventsIncludeTrialsAndExcludeTrash", () => {
  const list = [
    createContract({ id: 1, providerName: "TrialApp", isTrial: true, trialEndDate: "2025-06-10", startDate: "2025-05-10" }),
    createContract({ id: 2, providerName: "Trashed", deletedAtMillis: 123456 }),
  ];
  const ev = DeadlineCalculator.buildCalendarEvents(list, "2025-06-01");
  assert.equal(ev.some((e) => e.type === "TRIAL_END" && e.contract.providerName === "TrialApp"), true);
  assert.equal(ev.some((e) => e.contract.providerName === "Trashed"), false);
});

test("priceHistoryDetectsPriceIncreasePercent", () => {
  const c = createContract({
    providerName: "Netflix",
    priceHistory: [
      { dateEpochDay: toEpochDay("2024-01-01"), amountCents: 1299, note: "Start" },
      { dateEpochDay: toEpochDay("2025-01-01"), amountCents: 1599, note: "Anpassung" },
    ],
  });
  assert.equal(latestPriceIncreasePercent(c), 23);
});

test("realizedSavingsAnd12MonthProjectionWorkCorrectly", () => {
  const list = [
    createContract({ id: 1, providerName: "A", amountCents: 1000, billingCycle: "MONTHLY", startDate: "2024-01-01" }),
    createContract({ id: 2, providerName: "B", amountCents: 12000, billingCycle: "YEARLY", startDate: "2024-03-01" }),
    createContract({ id: 3, providerName: "C", amountCents: 2000, billingCycle: "MONTHLY", isCancelled: true, cancellationStatus: "CONFIRMED" }),
  ];
  assert.equal(CostCalculator.realizedYearlySavingsCents(list), 24000);
  const proj = CostCalculator.monthlyProjection12Months(list, { year: 2025, month: 1 });
  assert.equal(proj.length, 12);
  assert.equal(proj[0].amountCents, 1000);
  assert.equal(proj[2].amountCents, 13000);
});

test("csvExporterProducesValidUtf8BomGermanCsv", () => {
  const csv = CsvExporter.exportContracts([
    createContract({ providerName: "Telekom", amountCents: 3995, startDate: "2025-01-01", tags: ["Privat", "Wichtig"] }),
  ], "2025-06-01");
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("Anbieter;Vertragstitel;Kategorie"));
  assert.ok(csv.includes("39,95"));
});

test("ocrParserProvidesPerFieldConfidenceScores", () => {
  const p = GermanContractOcrParser.parse("Spotify 10,99 € monatlich");
  assert.equal(p.fieldConfidences.Anbieter, "HIGH");
  assert.equal(p.fieldConfidences.Betrag, "HIGH");
  assert.equal(p.fieldConfidences.Kundennummer, "NONE");
});

test("backupRoundtripPreservesV2Fields", () => {
  const c = createContract({
    providerName: "Prime",
    isTrial: true,
    trialEndDate: "2025-07-01",
    reminderProfile: "TRIAL",
    cancellationStatus: "PREPARED",
    priceHistory: [{ dateEpochDay: toEpochDay("2025-01-01"), amountCents: 899, note: "Start" }],
  });
  const dec = BackupCodec.decodeBackupJson(BackupCodec.encodeBackupJson([c]));
  assert.equal(dec[0].isTrial, true);
  assert.equal(dec[0].trialEndDate, "2025-07-01");
  assert.equal(dec[0].reminderProfile, "TRIAL");
  assert.equal(dec[0].cancellationStatus, "PREPARED");
  assert.equal(dec[0].priceHistory.length, 1);
});

test("pinHasherVerifiesCorrectAndRejectsWrongPin", async () => {
  const h = await PinHasher.hash("2580");
  assert.equal(h.length, 64);
  assert.equal(await PinHasher.verify("2580", h), true);
  assert.equal(await PinHasher.verify("1234", h), false);
});

// ==================== V3 Features (7 tests) ====================

test("providerTemplatesContainGermanProvidersAndSearchWorks", () => {
  assert.ok(PROVIDER_TEMPLATES.length >= 48);
  assert.ok(searchProviderTemplates("telekom").length >= 1);
  assert.ok(searchProviderTemplates("fitness").length >= 2);
});

test("costPerUseCalculatesCorrectly", () => {
  const c = createContract({ amountCents: 4000, billingCycle: "MONTHLY", monthlyUsageCount: 2 });
  assert.equal(CostCalculator.costPerUseCents(c), 2000);
});

test("savingsAdvisorDetectsBudgetDuplicatesTrialsPriceHikesAndCostPerUse", () => {
  const list = [
    createContract({ id: 1, providerName: "McFIT", category: "FITNESS", amountCents: 3000, billingCycle: "MONTHLY", monthlyUsageCount: 2 }),
    createContract({ id: 2, providerName: "McFIT", category: "FITNESS", amountCents: 2500, billingCycle: "MONTHLY" }),
    createContract({ id: 3, providerName: "Audible", category: "STREAMING", amountCents: 995, isTrial: true, trialEndDate: "2025-06-10" }),
    createContract({
      id: 4, providerName: "Netflix", category: "STREAMING", amountCents: 1599,
      priceHistory: [
        { dateEpochDay: toEpochDay("2024-01-01"), amountCents: 1299, note: "" },
        { dateEpochDay: toEpochDay("2025-01-01"), amountCents: 1599, note: "" },
      ],
    }),
  ];
  const sug = SavingsAdvisor.analyze(list, 5000, "2025-06-01");
  const types = new Set(sug.map((s) => s.type));
  assert.ok(types.has("BUDGET_EXCEEDED"));
  assert.ok(types.has("TRIAL_EXPIRING"));
  assert.ok(types.has("PRICE_INCREASE"));
  assert.ok(types.has("HIGH_COST_PER_USE"));
  assert.ok(types.has("DUPLICATE_DETECTED"));
  assert.ok(SavingsAdvisor.totalPotentialYearlySavingsCents(sug) > 0);
});

test("renewalLogicAdvancesContractToNextPeriod", () => {
  const c = createContract({
    providerName: "Allianz",
    startDate: "2024-01-01",
    minimumTermMonths: 12,
    renewalMode: "FIXED_EXTENSION",
    renewalMonths: 12,
    noticeAnchor: "END_OF_YEAR",
  });
  const renewed = DeadlineCalculator.advanceToNextPeriod(c, "2024-06-01");
  assert.equal(renewed.startDate, "2024-12-31");
  assert.equal(renewed.minimumTermMonths, 12);
  assert.equal(renewed.auditLog.length, 1);
});

test("csvExportAndImportRoundtripPreservesV3Fields", () => {
  const orig = createContract({
    providerName: "Spotify",
    contractTitle: "Duo",
    category: "STREAMING",
    amountCents: 1499,
    startDate: "2025-02-01",
    tags: ["Musik", "Haushalt"],
    monthlyUsageCount: 25,
    notes: "Familienkonto",
  });
  const csv = CsvExporter.exportContracts([orig], "2025-06-01");
  const imp = CsvExporter.importContracts(csv);
  assert.equal(imp.skippedRows, 0);
  assert.equal(imp.contracts.length, 1);
  assert.equal(imp.contracts[0].providerName, "Spotify");
  assert.equal(imp.contracts[0].amountCents, 1499);
  assert.deepEqual(imp.contracts[0].tags, ["Musik", "Haushalt"]);
  assert.equal(imp.contracts[0].monthlyUsageCount, 25);
});

test("encryptedBackupCryptoRoundtripAndWrongPasswordFails", async () => {
  const plain = new TextEncoder().encode("Fristenlotse Geheimdaten äöüß");
  const enc = await EncryptedBackupCrypto.encrypt(plain, "geheim-2026");
  assert.equal(new TextDecoder().decode(enc.slice(0, 6)), "FLENC3");
  const dec = await EncryptedBackupCrypto.decrypt(enc, "geheim-2026");
  assert.equal(new TextDecoder().decode(dec), "Fristenlotse Geheimdaten äöüß");
  await assert.rejects(() => EncryptedBackupCrypto.decrypt(enc, "falsch"));
});

test("backupJsonV3RoundtripPreservesTagsUsageSnoozeAndAuditLog", () => {
  const c = createContract({
    providerName: "FitX",
    tags: ["Sport", "Privat"],
    monthlyUsageCount: 8,
    snoozeUntil: "2025-07-15",
    auditLog: [{ timestampMillis: 1700000000000, action: "Erstellt", detail: "Scan" }],
  });
  const dec = BackupCodec.decodeBackupJson(BackupCodec.encodeBackupJson([c]));
  assert.deepEqual(dec[0].tags, ["Sport", "Privat"]);
  assert.equal(dec[0].monthlyUsageCount, 8);
  assert.equal(dec[0].snoozeUntil, "2025-07-15");
  assert.equal(dec[0].auditLog.length, 1);
});

// ==================== V4 Features (8 tests) ====================

test("healthAnalyzer_computesScoreTipsAndMilestones", () => {
  const list = [
    createContract({ id: 1, providerName: "A", amountCents: 3000, startDate: "2025-05-01", isTrial: true, trialEndDate: "2025-06-03", satisfactionRating: 1 }),
    createContract({ id: 2, providerName: "B", amountCents: 3000, isCancelled: true, cancellationStatus: "CONFIRMED" }),
  ];
  const report = ContractHealthAnalyzer.analyze(list, 2000, false, false, "2025-06-01");
  assert.ok(report.score >= 10 && report.score < 100);
  assert.ok(report.tips.length >= 2);
  assert.equal(report.milestones.find((m) => m.id === "m_first_cancel").unlocked, true);
  assert.equal(report.milestones.find((m) => m.id === "m_300").unlocked, true);
});

test("whatIfSimulator_calculatesMonthlyYearlyAndThreeYearSavings", () => {
  const list = [
    createContract({ id: 1, providerName: "A", amountCents: 2000, billingCycle: "MONTHLY" }),
    createContract({ id: 2, providerName: "B", amountCents: 1500, billingCycle: "MONTHLY" }),
  ];
  const sim = ContractHealthAnalyzer.simulateSavings(list, new Set([1]));
  assert.equal(sim.excludedCount, 1);
  assert.equal(sim.currentMonthlyCents, 3500);
  assert.equal(sim.newMonthlyCents, 1500);
  assert.equal(sim.monthlySavingsCents, 2000);
  assert.equal(sim.yearlySavingsCents, 24000);
  assert.equal(sim.threeYearSavingsCents, 72000);
});

test("paymentMethodBreakdown_groupsCorrectly", () => {
  const list = [
    createContract({ id: 1, providerName: "A", amountCents: 2000, paymentMethod: "SEPA_LASTSCHRIFT" }),
    createContract({ id: 2, providerName: "B", amountCents: 1000, paymentMethod: "PAYPAL" }),
    createContract({ id: 3, providerName: "C", amountCents: 1000, paymentMethod: "SEPA_LASTSCHRIFT" }),
  ];
  const bd = ContractHealthAnalyzer.paymentMethodBreakdown(list);
  assert.equal(bd[0].method, "SEPA_LASTSCHRIFT");
  assert.equal(bd[0].count, 2);
  assert.equal(bd[0].monthlyCents, 3000);
});

test("projection12Months_excludesFutureStartingContractsBeforeStart", () => {
  const c = createContract({ id: 1, providerName: "Future", amountCents: 2500, billingCycle: "MONTHLY", startDate: "2025-04-01" });
  const proj = CostCalculator.monthlyProjection12Months([c], { year: 2025, month: 1 });
  assert.equal(proj[0].amountCents, 0);
  assert.equal(proj[2].amountCents, 0);
  assert.equal(proj[3].amountCents, 2500);
});

test("savingsAdvisor_flagsLowSatisfactionContracts", () => {
  const c = createContract({ id: 9, providerName: "Schlecht", amountCents: 1999, satisfactionRating: 1 });
  const sug = SavingsAdvisor.analyze([c], 0, "2025-06-01");
  assert.ok(sug.some((s) => s.type === "LOW_SATISFACTION" && s.contractId === 9));
});

test("cancellationLetter_supportsAllFourReasons", () => {
  const c = createContract({ providerName: "Anbieter", startDate: "2024-01-01" });
  assert.ok(CancellationLetterGenerator.generatePlainText(c, {}, "2025-06-01", "ORDINARY").includes("Ordentliche Kündigung"));
  assert.ok(CancellationLetterGenerator.generatePlainText(c, {}, "2025-06-01", "PRICE_INCREASE").includes("Sonderkündigung wegen Preiserhöhung"));
  assert.ok(CancellationLetterGenerator.generatePlainText(c, {}, "2025-06-01", "WITHDRAWAL_14_DAYS").includes("Widerruf meines Vertrages"));
  assert.ok(CancellationLetterGenerator.generatePlainText(c, {}, "2025-06-01", "TRIAL_END").includes("Kündigung meines Probeabos"));
});

test("providerTemplates_hasAtLeast48UniqueGermanTemplates", () => {
  assert.ok(PROVIDER_TEMPLATES.length >= 48);
  const ids = new Set(PROVIDER_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, PROVIDER_TEMPLATES.length);
});

test("backupAndEntity_roundTripV4Fields", () => {
  const c = createContract({
    providerName: "Telekom",
    isPinned: true,
    paymentMethod: "SEPA_LASTSCHRIFT",
    accountHint: "DE89...1234",
    satisfactionRating: 4,
    checklist: defaultCancellationChecklist().map((x, i) => (i === 0 ? { ...x, done: true } : x)),
  });
  const dec = BackupCodec.decodeBackupJson(BackupCodec.encodeBackupJson([c]));
  assert.equal(dec[0].isPinned, true);
  assert.equal(dec[0].paymentMethod, "SEPA_LASTSCHRIFT");
  assert.equal(dec[0].accountHint, "DE89...1234");
  assert.equal(dec[0].satisfactionRating, 4);
  assert.equal(dec[0].checklist[0].done, true);
  assert.equal(dec[0].checklist.length, 5);
});

import { buildCancellationLetterPdf, buildPortfolioOverviewPdf } from "../src-web/pdf.js";

test("pdfGenerator_producesValidCancellationLetterPdf", () => {
  const c = createContract({ providerName: "Telekom Deutschland", contractTitle: "MagentaMobil M", customerNumber: "KD-123456", startDate: "2024-01-01" });
  const text = CancellationLetterGenerator.generatePlainText(c, { name: "Max Mustermann", street: "Hauptstraße 1", city: "10115 Berlin" }, "2025-06-01", "ORDINARY");
  const pdf = buildCancellationLetterPdf(text);
  const head = new TextDecoder().decode(pdf.slice(0, 8));
  const tail = new TextDecoder().decode(pdf.slice(-10));
  assert.ok(head.startsWith("%PDF-1.4"));
  assert.ok(tail.includes("%%EOF"));
  assert.ok(pdf.length > 500);
});

test("pdfGenerator_producesValidPortfolioOverviewPdf", () => {
  const list = [
    createContract({ id: 1, providerName: "Vodafone", contractTitle: "CableMax", category: "INTERNET", amountCents: 4499, startDate: "2024-05-01" }),
    createContract({ id: 2, providerName: "Allianz", contractTitle: "Haftpflicht", category: "VERSICHERUNG", amountCents: 8900, billingCycle: "YEARLY", startDate: "2024-01-01" }),
  ];
  const pdf = buildPortfolioOverviewPdf(list, "2025-06-01");
  const head = new TextDecoder().decode(pdf.slice(0, 8));
  const tail = new TextDecoder().decode(pdf.slice(-10));
  assert.ok(head.startsWith("%PDF-1.4"));
  assert.ok(tail.includes("%%EOF"));
  assert.ok(pdf.length > 800);
});
