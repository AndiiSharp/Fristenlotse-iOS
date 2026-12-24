// Fristenlotse v4.0 – Komplette Domänenlogik (1:1 Portierung aus Kotlin)
import {
  BillingCycle,
  CancellationReason,
  CancellationStatus,
  ContractCategory,
  NoticeAnchor,
  NoticePeriodUnit,
  OcrConfidence,
  PaymentMethod,
  ReminderProfile,
  RenewalMode,
  allDocumentPaths,
  createContract,
  formatNoticeUnit,
  hasPriceIncrease,
  isEffectiveCancelled,
  isInTrash,
  latestPriceIncreasePercent,
  todayIso,
} from "./models.js";

// ==================== Pure LocalDate Utilities (YYYY-MM-DD, UTC-safe) ====================

export function parseIsoDate(iso) {
  if (!iso || typeof iso !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12) return null;
  const maxD = daysInMonth(y, mo);
  if (d < 1 || d > maxD) return null;
  return { y, m: mo, d };
}

export function makeIso(y, m, d) {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y, m) {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

export function toEpochDay(iso) {
  const p = parseIsoDate(iso);
  if (!p) return 0;
  return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 86400000);
}

export function fromEpochDay(epochDay) {
  const dt = new Date(epochDay * 86400000);
  return makeIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function daysBetween(isoA, isoB) {
  return toEpochDay(isoB) - toEpochDay(isoA);
}

export function compareIso(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function plusDays(iso, days) {
  return fromEpochDay(toEpochDay(iso) + days);
}

export function minusDays(iso, days) {
  return fromEpochDay(toEpochDay(iso) - days);
}

export function plusMonths(iso, months) {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const totalMonths = p.y * 12 + (p.m - 1) + months;
  const ny = Math.floor(totalMonths / 12);
  const nm = ((totalMonths % 12) + 12) % 12 + 1;
  const nd = Math.min(p.d, daysInMonth(ny, nm));
  return makeIso(ny, nm, nd);
}

export function minusMonths(iso, months) {
  return plusMonths(iso, -months);
}

export function endOfMonthIso(iso) {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  return makeIso(p.y, p.m, daysInMonth(p.y, p.m));
}

export function endOfQuarterIso(iso) {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const qm = p.m <= 3 ? 3 : p.m <= 6 ? 6 : p.m <= 9 ? 9 : 12;
  return makeIso(p.y, qm, daysInMonth(p.y, qm));
}

export function formatGermanDate(iso) {
  const p = parseIsoDate(iso);
  if (!p) return String(iso || "-");
  return `${String(p.d).padStart(2, "0")}.${String(p.m).padStart(2, "0")}.${String(p.y).padStart(4, "0")}`;
}

// ==================== DeadlineCalculator ====================

export const DeadlineCalculator = {
  formatDate: formatGermanDate,

  subtractPeriod(iso, value, unit) {
    if (value <= 0) return iso;
    if (unit === "DAYS") return minusDays(iso, value);
    if (unit === "WEEKS") return minusDays(iso, value * 7);
    const p = parseIsoDate(iso);
    const target = minusMonths(iso, value);
    if (p && p.d === daysInMonth(p.y, p.m)) {
      return endOfMonthIso(target);
    }
    return target;
  },

  addPeriod(iso, value, unit) {
    if (value <= 0) return iso;
    if (unit === "DAYS") return plusDays(iso, value);
    if (unit === "WEEKS") return plusDays(iso, value * 7);
    return plusMonths(iso, value);
  },

  alignEndDate(iso, anchor) {
    const p = parseIsoDate(iso);
    if (!p) return iso;
    switch (anchor) {
      case "END_OF_MONTH": return endOfMonthIso(iso);
      case "END_OF_QUARTER": return endOfQuarterIso(iso);
      case "END_OF_YEAR": return makeIso(p.y, 12, 31);
      default: return iso;
    }
  },

  nextAnchorDateFrom(earliestEnd, anchor) {
    return this.alignEndDate(earliestEnd, anchor);
  },

  stepAnchorForward(currentAnchorEnd, anchor) {
    const p = parseIsoDate(currentAnchorEnd);
    if (!p) return currentAnchorEnd;
    switch (anchor) {
      case "END_OF_MONTH": return endOfMonthIso(plusMonths(makeIso(p.y, p.m, 1), 1));
      case "END_OF_QUARTER": return endOfQuarterIso(plusDays(currentAnchorEnd, 1));
      case "END_OF_YEAR": return makeIso(p.y + 1, 12, 31);
      default: return plusMonths(currentAnchorEnd, 1);
    }
  },

  buildResult(periodStart, deadline, effectiveEnd, today, missedCurrentPeriod) {
    const daysLeft = daysBetween(today, deadline);
    const totalSpan = Math.max(1, daysBetween(periodStart, deadline));
    const elapsed = Math.min(totalSpan, Math.max(0, daysBetween(periodStart, today)));
    const progressFraction = Math.min(1, Math.max(0, elapsed / totalSpan));

    let urgency;
    if (daysLeft < 0) urgency = "URGENT";
    else if (missedCurrentPeriod && daysLeft <= 30) urgency = "URGENT";
    else if (daysLeft <= 7) urgency = "URGENT";
    else if (daysLeft <= 30) urgency = "SOON";
    else if (missedCurrentPeriod) urgency = "URGENT";
    else urgency = "RELAXED";

    return {
      nextCancellationDeadline: deadline,
      effectiveEndDate: effectiveEnd,
      periodStartDate: periodStart,
      daysUntilDeadline: daysLeft,
      urgency,
      missedCurrentPeriod,
      progressFraction,
    };
  },

  calculate(contract, today = todayIso()) {
    if (isEffectiveCancelled(contract)) {
      const endDate = contract.cancelledAt || today;
      return {
        nextCancellationDeadline: endDate,
        effectiveEndDate: endDate,
        periodStartDate: contract.startDate,
        daysUntilDeadline: 0,
        urgency: "CANCELLED",
        missedCurrentPeriod: false,
        progressFraction: 1,
      };
    }

    if (contract.isTrial && contract.trialEndDate) {
      const trialEnd = contract.trialEndDate;
      return this.buildResult(
        contract.startDate,
        trialEnd,
        trialEnd,
        today,
        compareIso(trialEnd, today) < 0
      );
    }

    const noticeVal = Math.max(0, contract.noticePeriodValue || 0);
    const minTerm = Math.max(0, contract.minimumTermMonths || 0);
    const unit = contract.noticePeriodUnit || "MONTHS";
    const anchor = contract.noticeAnchor || "END_OF_TERM";
    const renewalMode = contract.renewalMode || "INDEFINITE_MONTHLY";

    if (anchor === "ANYTIME") {
      const minTermEnd = minTerm > 0 ? plusMonths(contract.startDate, minTerm) : contract.startDate;
      if (minTerm === 0 || compareIso(today, minTermEnd) >= 0) {
        const effectiveEnd = this.addPeriod(today, noticeVal, unit);
        return {
          nextCancellationDeadline: today,
          effectiveEndDate: effectiveEnd,
          periodStartDate: contract.startDate,
          daysUntilDeadline: 0,
          urgency: "RELAXED",
          missedCurrentPeriod: false,
          progressFraction: 0.2,
        };
      }
      const deadline = this.subtractPeriod(minTermEnd, noticeVal, unit);
      return this.buildResult(
        contract.startDate,
        deadline,
        minTermEnd,
        today,
        compareIso(deadline, today) < 0
      );
    }

    let periodStart = contract.startDate;
    let candidateEnd;
    if (minTerm > 0) {
      const rawEnd = plusMonths(contract.startDate, minTerm);
      const startParts = parseIsoDate(contract.startDate);
      const adjusted = anchor !== "END_OF_TERM" && startParts && startParts.d === 1
        ? minusDays(rawEnd, 1)
        : rawEnd;
      candidateEnd = this.alignEndDate(adjusted, anchor);
    } else {
      candidateEnd = this.nextAnchorDateFrom(this.addPeriod(today, noticeVal, unit), anchor);
    }

    let deadline = this.subtractPeriod(candidateEnd, noticeVal, unit);
    let missedCurrentPeriod = false;

    if (compareIso(deadline, today) < 0) {
      if (renewalMode === "NONE") {
        missedCurrentPeriod = true;
      } else if (renewalMode === "FIXED_EXTENSION") {
        const stepMonths = Math.max(1, contract.renewalMonths || 1);
        let guard = 0;
        while (compareIso(deadline, today) < 0 && guard < 200) {
          if (compareIso(today, candidateEnd) <= 0) missedCurrentPeriod = true;
          periodStart = candidateEnd;
          candidateEnd = this.alignEndDate(plusMonths(candidateEnd, stepMonths), anchor);
          deadline = this.subtractPeriod(candidateEnd, noticeVal, unit);
          guard++;
        }
      } else {
        // INDEFINITE_MONTHLY
        const effectiveNoticeVal = unit === "MONTHS" && noticeVal > 1 ? 1 : noticeVal;
        const postTermAnchor = anchor === "END_OF_TERM" ? "END_OF_MONTH" : anchor;
        if (compareIso(today, candidateEnd) <= 0 && minTerm > 0) missedCurrentPeriod = true;
        periodStart = compareIso(today, candidateEnd) > 0 ? candidateEnd : contract.startDate;
        candidateEnd = this.nextAnchorDateFrom(this.addPeriod(today, effectiveNoticeVal, unit), postTermAnchor);
        deadline = this.subtractPeriod(candidateEnd, effectiveNoticeVal, unit);
        let guard = 0;
        while (compareIso(deadline, today) < 0 && guard < 60) {
          candidateEnd = this.stepAnchorForward(candidateEnd, postTermAnchor);
          deadline = this.subtractPeriod(candidateEnd, effectiveNoticeVal, unit);
          guard++;
        }
      }
    }

    return this.buildResult(periodStart, deadline, candidateEnd, today, missedCurrentPeriod);
  },

  noticeSummary(contract) {
    if (contract.isTrial && contract.trialEndDate) {
      return `Probeabo bis ${formatGermanDate(contract.trialEndDate)}`;
    }
    if (contract.noticeAnchor === "ANYTIME" && (contract.noticePeriodValue || 0) <= 0) {
      return "Täglich kündbar";
    }
    const anchorLabel = NoticeAnchor[contract.noticeAnchor]?.displayName || "zum Laufzeitende";
    return `${formatNoticeUnit(contract.noticePeriodUnit, Math.max(0, contract.noticePeriodValue || 0))} ${anchorLabel}`;
  },

  buildCalendarEvents(contracts, today = todayIso()) {
    const events = [];
    for (const contract of contracts) {
      if (isInTrash(contract)) continue;
      const dl = this.calculate(contract, today);
      if (isEffectiveCancelled(contract)) {
        if (contract.cancelledAt) {
          events.push({ date: contract.cancelledAt, contract, deadlineResult: dl, type: "CONTRACT_END", label: "Vertragsende" });
        }
        continue;
      }
      const isTrial = Boolean(contract.isTrial && contract.trialEndDate);
      events.push({
        date: dl.nextCancellationDeadline,
        contract,
        deadlineResult: dl,
        type: isTrial ? "TRIAL_END" : "DEADLINE",
        label: isTrial ? "Probeabo endet" : "Kündigungsfrist",
      });
      if (dl.effectiveEndDate !== dl.nextCancellationDeadline && compareIso(dl.effectiveEndDate, today) >= 0) {
        events.push({
          date: dl.effectiveEndDate,
          contract,
          deadlineResult: dl,
          type: "CONTRACT_END",
          label: "Vertragsende",
        });
      }
    }
    return events.sort((a, b) => compareIso(a.date, b.date) || a.contract.providerName.localeCompare(b.contract.providerName, "de"));
  },

  advanceToNextPeriod(contract, today = todayIso()) {
    const dl = this.calculate(contract, today);
    const nextStart = dl.effectiveEndDate;
    const nextTerm = contract.renewalMode === "FIXED_EXTENSION"
      ? Math.max(1, contract.renewalMonths || 12)
      : contract.renewalMode === "INDEFINITE_MONTHLY"
        ? 1
        : contract.minimumTermMonths;
    return {
      ...contract,
      startDate: nextStart,
      minimumTermMonths: nextTerm,
      isTrial: false,
      trialEndDate: null,
      cancellationStatus: "ACTIVE",
      isCancelled: false,
      cancelledAt: null,
      snoozeUntil: null,
      updatedAtMillis: Date.now(),
      auditLog: [
        ...(contract.auditLog || []),
        { timestampMillis: Date.now(), action: "Verlängert", detail: `Neue Laufzeit ab ${formatGermanDate(nextStart)}` },
      ],
    };
  },
};

// ==================== CostCalculator ====================

export const CostCalculator = {
  monthlyCents(amountCents, cycle) {
    if (!amountCents || amountCents <= 0) return 0;
    switch (cycle) {
      case "MONTHLY": return amountCents;
      case "QUARTERLY": return Math.round(amountCents / 3);
      case "SEMI_ANNUAL": return Math.round(amountCents / 6);
      case "YEARLY": return Math.round(amountCents / 12);
      default: return amountCents;
    }
  },

  yearlyCents(amountCents, cycle) {
    if (!amountCents || amountCents <= 0) return 0;
    switch (cycle) {
      case "MONTHLY": return amountCents * 12;
      case "QUARTERLY": return amountCents * 4;
      case "SEMI_ANNUAL": return amountCents * 2;
      case "YEARLY": return amountCents;
      default: return amountCents * 12;
    }
  },

  monthlyEquivalentCents(contract) {
    return this.monthlyCents(contract.amountCents, contract.billingCycle);
  },

  yearlyEquivalentCents(contract) {
    return this.yearlyCents(contract.amountCents, contract.billingCycle);
  },

  costPerUseCents(contract) {
    if (!contract.monthlyUsageCount || contract.monthlyUsageCount <= 0) return null;
    const monthly = this.monthlyEquivalentCents(contract);
    if (monthly <= 0) return null;
    return Math.trunc(monthly / contract.monthlyUsageCount);
  },

  formatEuro(cents) {
    const neg = cents < 0;
    const abs = Math.abs(Math.round(cents || 0));
    const euros = Math.floor(abs / 100);
    const rem = String(abs % 100).padStart(2, "0");
    const intStr = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${neg ? "-" : ""}${intStr},${rem} €`;
  },

  formatEuroNumber(cents) {
    const abs = Math.abs(Math.round(cents || 0));
    const euros = Math.floor(abs / 100);
    const rem = String(abs % 100).padStart(2, "0");
    return `${cents < 0 ? "-" : ""}${euros},${rem}`;
  },

  parseEuroToCents(input) {
    if (input == null) return null;
    const cleaned = String(input).replace(/€/g, "").replace(/EUR/gi, "").replace(/\s+/g, "").trim();
    if (!cleaned) return null;
    let normalized;
    if (cleaned.includes(",") && cleaned.includes(".")) {
      normalized = cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
    } else if (cleaned.includes(",")) {
      normalized = cleaned.replace(",", ".");
    } else {
      normalized = cleaned;
    }
    if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
    const val = Number(normalized);
    if (!Number.isFinite(val) || val < 0 || val > 1000000) return null;
    return Math.round(val * 100);
  },

  summarize(contracts, today = todayIso()) {
    const visible = contracts.filter((c) => !isInTrash(c));
    const active = visible.filter((c) => !isEffectiveCancelled(c));
    const cancelledCount = visible.length - active.length;

    let totalYearlyCents = 0;
    let savingsYearlyCents = 0;
    let dueWithin30DaysCount = 0;
    const byCat = new Map();

    for (const c of active) {
      const y = this.yearlyEquivalentCents(c);
      totalYearlyCents += y;
      if (c.isSavingsCandidate) savingsYearlyCents += y;
      const dl = DeadlineCalculator.calculate(c, today);
      if (dl.daysUntilDeadline >= 0 && dl.daysUntilDeadline <= 30) dueWithin30DaysCount++;
      if (!byCat.has(c.category)) byCat.set(c.category, []);
      byCat.get(c.category).push(c);
    }

    const totalMonthlyCents = Math.round(totalYearlyCents / 12);
    const savingsMonthlyCents = Math.round(savingsYearlyCents / 12);
    const categoryBreakdown = [...byCat.entries()]
      .map(([category, list]) => {
        const yearlyCents = list.reduce((s, c) => s + this.yearlyEquivalentCents(c), 0);
        const monthlyCents = Math.round(yearlyCents / 12);
        return {
          category,
          contractCount: list.length,
          monthlyCents,
          yearlyCents,
          share: totalYearlyCents > 0 ? yearlyCents / totalYearlyCents : 0,
        };
      })
      .sort((a, b) => b.yearlyCents - a.yearlyCents);

    return {
      activeCount: active.length,
      cancelledCount,
      totalMonthlyCents,
      totalYearlyCents,
      savingsMonthlyCents,
      savingsYearlyCents,
      dueWithin30DaysCount,
      categoryBreakdown,
    };
  },

  realizedYearlySavingsCents(contracts) {
    return contracts
      .filter((c) => isEffectiveCancelled(c) && !isInTrash(c))
      .reduce((s, c) => s + this.yearlyEquivalentCents(c), 0);
  },

  priceIncreaseContracts(contracts) {
    return contracts.filter((c) => !isEffectiveCancelled(c) && !isInTrash(c) && hasPriceIncrease(c));
  },

  monthlyProjection12Months(contracts, startYm = null) {
    const nowP = parseIsoDate(todayIso());
    const baseY = startYm ? startYm.year : nowP.y;
    const baseM = startYm ? startYm.month : nowP.m;
    const active = contracts.filter((c) => !isEffectiveCancelled(c) && !isInTrash(c));
    const out = [];
    for (let offset = 0; offset < 12; offset++) {
      const totalM = baseY * 12 + (baseM - 1) + offset;
      const year = Math.floor(totalM / 12);
      const month = (totalM % 12) + 1;
      const monthEnd = makeIso(year, month, daysInMonth(year, month));
      let total = 0;
      for (const c of active) {
        if (compareIso(c.startDate, monthEnd) > 0) continue;
        const sp = parseIsoDate(c.startDate);
        const sm = sp ? sp.m : 1;
        if (c.billingCycle === "MONTHLY") total += c.amountCents;
        else if (c.billingCycle === "QUARTERLY" && (((month - sm) % 3) + 3) % 3 === 0) total += c.amountCents;
        else if (c.billingCycle === "SEMI_ANNUAL" && (((month - sm) % 6) + 6) % 6 === 0) total += c.amountCents;
        else if (c.billingCycle === "YEARLY" && month === sm) total += c.amountCents;
      }
      out.push({ year, month, ym: `${year}-${String(month).padStart(2, "0")}`, amountCents: total });
    }
    return out;
  },
};

// ==================== SavingsAdvisor ====================

function normalizeName(raw) {
  return (raw || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
}

function duplicateReason(a, b) {
  const na = normalizeName(a.providerName);
  const nb = normalizeName(b.providerName);
  if (na.length >= 3 && na === nb) {
    if (a.category === b.category) {
      return `Gleicher Anbieter (${a.providerName}) in derselben Kategorie`;
    }
    if (a.amountCents > 0 && a.amountCents === b.amountCents && a.billingCycle === b.billingCycle) {
      return `Gleicher Anbieter und identischer Betrag (${CostCalculator.formatEuro(a.amountCents)})`;
    }
  }
  if (
    a.customerNumber &&
    b.customerNumber &&
    a.customerNumber.trim().length >= 4 &&
    a.customerNumber.trim().toLowerCase() === b.customerNumber.trim().toLowerCase()
  ) {
    return `Identische Kundennummer (${a.customerNumber})`;
  }
  return null;
}

export const SavingsAdvisor = {
  findDuplicates(contracts) {
    const active = contracts.filter((c) => !isInTrash(c) && !isEffectiveCancelled(c));
    const res = [];
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const reason = duplicateReason(active[i], active[j]);
        if (reason) res.push({ contractA: active[i], contractB: active[j], reason });
      }
    }
    return res;
  },

  findPotentialDuplicatesFor(candidate, existing) {
    return existing.filter(
      (c) => !isInTrash(c) && c.id !== candidate.id && duplicateReason(candidate, c) !== null
    );
  },

  analyze(contracts, monthlyBudgetCents = 0, today = todayIso()) {
    const active = contracts.filter((c) => !isInTrash(c) && !isEffectiveCancelled(c));
    const suggestions = [];

    if (monthlyBudgetCents > 0) {
      const totalMonthly = active.reduce((s, c) => s + CostCalculator.monthlyEquivalentCents(c), 0);
      if (totalMonthly > monthlyBudgetCents) {
        const diffMonthly = totalMonthly - monthlyBudgetCents;
        suggestions.push({
          id: "budget_over",
          type: "BUDGET_EXCEEDED",
          label: "Fixkosten-Budget überschritten",
          title: `Monatsbudget um ${CostCalculator.formatEuro(diffMonthly)} überschritten`,
          description: `Deine aktiven Fixkosten liegen bei ${CostCalculator.formatEuro(totalMonthly)}/Monat (Limit: ${CostCalculator.formatEuro(monthlyBudgetCents)}).`,
          potentialYearlySavingsCents: diffMonthly * 12,
          contractId: null,
        });
      }
    }

    for (const c of active) {
      if (c.isTrial && c.trialEndDate) {
        const yearly = CostCalculator.yearlyEquivalentCents(c);
        const days = daysBetween(today, c.trialEndDate);
        if (days >= -2 && days <= 30) {
          suggestions.push({
            id: `trial_${c.id}`,
            type: "TRIAL_EXPIRING",
            label: "Probeabo läuft ab",
            title: `${c.providerName}: Probeabo endet ${days <= 0 ? "heute" : `in ${days} Tagen`}`,
            description: `Bei rechtzeitiger Kündigung sparst du ${CostCalculator.formatEuro(yearly)}/Jahr.`,
            potentialYearlySavingsCents: yearly,
            contractId: c.id,
          });
        }
      }
    }

    for (const c of active) {
      const pct = latestPriceIncreasePercent(c);
      if (pct != null) {
        const sorted = [...c.priceHistory].sort((a, b) => a.dateEpochDay - b.dateEpochDay);
        const diffCents = Math.max(0, sorted[sorted.length - 1].amountCents - sorted[sorted.length - 2].amountCents);
        const diffYearly = CostCalculator.yearlyCents(diffCents, c.billingCycle);
        suggestions.push({
          id: `price_${c.id}`,
          type: "PRICE_INCREASE",
          label: "Preiserhöhung erkannt",
          title: `${c.providerName}: Preis um +${pct} % gestiegen`,
          description: `Prüfe Sonderkündigungsrecht oder günstigeren Tarif (Mehrkosten ca. ${CostCalculator.formatEuro(diffYearly)}/Jahr).`,
          potentialYearlySavingsCents: Math.max(diffYearly, Math.trunc(CostCalculator.yearlyEquivalentCents(c) / 5)),
          contractId: c.id,
        });
      }
    }

    const cpuCats = new Set(["FITNESS", "STREAMING", "SOFTWARE", "ZEITUNG_MAGAZIN"]);
    for (const c of active) {
      const cpu = CostCalculator.costPerUseCents(c);
      if (cpu != null && cpu >= 1000 && cpuCats.has(c.category)) {
        const yearly = CostCalculator.yearlyEquivalentCents(c);
        suggestions.push({
          id: `cpu_${c.id}`,
          type: "HIGH_COST_PER_USE",
          label: "Wenig genutzt",
          title: `${c.providerName}: ${CostCalculator.formatEuro(cpu)} pro Nutzung`,
          description: `Bei nur ${c.monthlyUsageCount}× Nutzung/Monat lohnt sich ein günstigerer Tarif oder eine Pause.`,
          potentialYearlySavingsCents: yearly,
          contractId: c.id,
        });
      }
    }

    for (const c of active) {
      if (c.satisfactionRating >= 1 && c.satisfactionRating <= 2 && c.amountCents > 0) {
        const yearly = CostCalculator.yearlyEquivalentCents(c);
        suggestions.push({
          id: `rating_${c.id}`,
          type: "LOW_SATISFACTION",
          label: "Niedrige Zufriedenheit",
          title: `${c.providerName}: Nur ${c.satisfactionRating}/5 Sterne bewertet`,
          description: `Du bist unzufrieden mit diesem Vertrag – bei Wechsel oder Kündigung sparst du ${CostCalculator.formatEuro(yearly)}/Jahr.`,
          potentialYearlySavingsCents: yearly,
          contractId: c.id,
        });
      }
    }

    for (const d of this.findDuplicates(active)) {
      const cheaper = Math.min(
        CostCalculator.yearlyEquivalentCents(d.contractA),
        CostCalculator.yearlyEquivalentCents(d.contractB)
      );
      suggestions.push({
        id: `dup_${d.contractA.id}_${d.contractB.id}`,
        type: "DUPLICATE_DETECTED",
        label: "Mögliches Duplikat",
        title: `Mögliches Duplikat: ${d.contractA.providerName}`,
        description: `${d.reason}. Prüfe, ob beide Verträge wirklich benötigt werden.`,
        potentialYearlySavingsCents: cheaper,
        contractId: d.contractB.id,
      });
    }

    const listedIds = new Set(suggestions.map((s) => s.contractId).filter((id) => id != null));
    for (const c of active) {
      if (c.isSavingsCandidate && !listedIds.has(c.id)) {
        const yearly = CostCalculator.yearlyEquivalentCents(c);
        suggestions.push({
          id: `cand_${c.id}`,
          type: "SAVINGS_CANDIDATE",
          label: "Als Sparpotenzial markiert",
          title: `Sparpotenzial: ${c.providerName}`,
          description: `Als Wechsel- oder Kündigungskandidat vorgemerkt (${CostCalculator.formatEuro(yearly)}/Jahr).`,
          potentialYearlySavingsCents: yearly,
          contractId: c.id,
        });
      }
    }

    return suggestions.sort((a, b) => b.potentialYearlySavingsCents - a.potentialYearlySavingsCents);
  },

  totalPotentialYearlySavingsCents(suggestions) {
    const byContract = new Map();
    let globalMax = 0;
    for (const s of suggestions) {
      if (s.contractId != null) {
        byContract.set(s.contractId, Math.max(byContract.get(s.contractId) || 0, s.potentialYearlySavingsCents));
      } else {
        globalMax = Math.max(globalMax, s.potentialYearlySavingsCents);
      }
    }
    let contractSum = 0;
    for (const v of byContract.values()) contractSum += v;
    return contractSum > 0 ? contractSum : globalMax;
  },
};

// ==================== ContractHealthAnalyzer ====================

export const ContractHealthAnalyzer = {
  analyze(contracts, monthlyBudgetCents = 0, appLockEnabled = false, autoBackupEnabled = true, today = todayIso()) {
    const visible = contracts.filter((c) => !isInTrash(c));
    const active = visible.filter((c) => !isEffectiveCancelled(c));
    const cancelled = visible.filter((c) => isEffectiveCancelled(c));

    let score = 100;
    const tips = [];

    const urgentOpen = active.filter((c) => {
      const dl = DeadlineCalculator.calculate(c, today);
      return dl.urgency === "URGENT" && c.cancellationStatus === "ACTIVE";
    }).length;
    if (urgentOpen > 0) {
      const penalty = Math.min(30, urgentOpen * 12);
      score -= penalty;
      tips.push({
        id: "urgent_open",
        title: `${urgentOpen} dringende Frist${urgentOpen === 1 ? "" : "en"} offen`,
        subtitle: "Prüfe kurzfristige Stichtage oder setze eine Wiedervorlage.",
        pointsImpact: penalty,
      });
    }

    const summary = CostCalculator.summarize(visible, today);
    if (monthlyBudgetCents > 0 && summary.totalMonthlyCents > monthlyBudgetCents) {
      const overPct = Math.trunc(((summary.totalMonthlyCents - monthlyBudgetCents) / monthlyBudgetCents) * 100);
      const penalty = overPct > 20 ? 15 : 8;
      score -= penalty;
      tips.push({
        id: "budget_over",
        title: `Fixkosten-Budget um ${overPct} % überschritten`,
        subtitle: "Nutze den Was-wäre-wenn-Rechner in der Analyse, um Sparziele zu testen.",
        pointsImpact: penalty,
      });
    } else if (monthlyBudgetCents === 0 && active.length > 0) {
      score -= 5;
      tips.push({
        id: "no_budget",
        title: "Noch kein Monatsbudget gesetzt",
        subtitle: "Ein Fixkosten-Limit hilft dir, Kostenanstiege sofort zu erkennen.",
        pointsImpact: 5,
      });
    }

    const unhappyExpensive = active.filter(
      (c) => c.satisfactionRating >= 1 && c.satisfactionRating <= 2 && CostCalculator.monthlyEquivalentCents(c) >= 1000
    ).length;
    if (unhappyExpensive > 0) {
      const penalty = Math.min(20, unhappyExpensive * 8);
      score -= penalty;
      tips.push({
        id: "low_rating",
        title: `${unhappyExpensive} unzufrieden bewertete Verträge`,
        subtitle: "Du hast aktive Verträge mit 1–2 Sternen bewertet – lohnt sich ein Wechsel?",
        pointsImpact: penalty,
      });
    }

    const dupCount = SavingsAdvisor.findDuplicates(active).length;
    if (dupCount > 0) {
      const penalty = Math.min(16, dupCount * 8);
      score -= penalty;
      tips.push({
        id: "duplicates",
        title: `${dupCount} mögliche Duplikate erkannt`,
        subtitle: "Prüfe, ob ein Anbieter versehentlich doppelt läuft.",
        pointsImpact: penalty,
      });
    }

    const missingPayment = active.filter((c) => !c.paymentMethod || c.paymentMethod === "NONE").length;
    if (active.length >= 3 && missingPayment > Math.floor(active.length / 2)) {
      score -= 5;
      tips.push({
        id: "payment_methods",
        title: "Zahlungsarten ergänzen",
        subtitle: "Trage SEPA, PayPal oder Karte ein, um Abbuchungen besser im Blick zu haben.",
        pointsImpact: 5,
      });
    }

    if (!autoBackupEnabled) {
      score -= 6;
      tips.push({
        id: "backup_off",
        title: "Auto-Backup deaktiviert",
        subtitle: "Aktiviere wöchentliche lokale Backups in den Einstellungen.",
        pointsImpact: 6,
      });
    }

    if (!appLockEnabled && active.length >= 3) {
      score -= 4;
      tips.push({
        id: "lock_off",
        title: "App-Sperre nicht aktiv",
        subtitle: "Schütze Kundennummern und Vertragsscans per PIN & Biometrie.",
        pointsImpact: 4,
      });
    }

    const finalScore = Math.min(100, Math.max(10, score));
    const gradeLabel =
      finalScore >= 90 ? "Ausgezeichnet" :
      finalScore >= 75 ? "Sehr gut" :
      finalScore >= 60 ? "Gut" :
      finalScore >= 40 ? "Ausbaufähig" : "Handlungsbedarf";

    const realizedYearly = CostCalculator.realizedYearlySavingsCents(visible);
    const docsCount = visible.reduce((s, c) => s + allDocumentPaths(c).length, 0);

    const milestones = [
      { id: "m_first_cancel", title: "Erster Vertrag gezähmt", subtitle: "Mindestens 1 Vertrag erfolgreich gekündigt", unlocked: cancelled.length > 0, progress: cancelled.length > 0 ? 1 : 0 },
      { id: "m_100", title: "Sparfuchs (100 €/Jahr)", subtitle: `${CostCalculator.formatEuro(realizedYearly)} / 100,00 € gespart`, unlocked: realizedYearly >= 10000, progress: Math.min(1, realizedYearly / 10000) },
      { id: "m_300", title: "Kosten-Jäger (300 €/Jahr)", subtitle: `${CostCalculator.formatEuro(realizedYearly)} / 300,00 € gespart`, unlocked: realizedYearly >= 30000, progress: Math.min(1, realizedYearly / 30000) },
      { id: "m_600", title: "Finanz-Lotse (600 €/Jahr)", subtitle: `${CostCalculator.formatEuro(realizedYearly)} / 600,00 € gespart`, unlocked: realizedYearly >= 60000, progress: Math.min(1, realizedYearly / 60000) },
      { id: "m_vault", title: "Dokumenten-Tresor", subtitle: `${docsCount} Beleg(e) offline gesichert`, unlocked: docsCount >= 3, progress: Math.min(1, docsCount / 3) },
    ];

    return {
      score: finalScore,
      gradeLabel,
      tips: tips.sort((a, b) => b.pointsImpact - a.pointsImpact),
      milestones,
    };
  },

  paymentMethodBreakdown(contracts) {
    const active = contracts.filter((c) => !isEffectiveCancelled(c) && !isInTrash(c));
    const totalYearly = Math.max(1, active.reduce((s, c) => s + CostCalculator.yearlyEquivalentCents(c), 0));
    const byMethod = new Map();
    for (const c of active) {
      const m = c.paymentMethod || "NONE";
      if (!byMethod.has(m)) byMethod.set(m, []);
      byMethod.get(m).push(c);
    }
    return [...byMethod.entries()]
      .map(([method, list]) => {
        const yearlyCents = list.reduce((s, c) => s + CostCalculator.yearlyEquivalentCents(c), 0);
        const monthlyCents = list.reduce((s, c) => s + CostCalculator.monthlyEquivalentCents(c), 0);
        return {
          method,
          monthlyCents,
          yearlyCents,
          count: list.length,
          share: Math.min(1, Math.max(0, yearlyCents / totalYearly)),
        };
      })
      .sort((a, b) => b.yearlyCents - a.yearlyCents);
  },

  simulateSavings(contracts, excludedIds) {
    const excl = excludedIds instanceof Set ? excludedIds : new Set(excludedIds || []);
    const active = contracts.filter((c) => !isEffectiveCancelled(c) && !isInTrash(c));
    const currentMonthlyCents = active.reduce((s, c) => s + CostCalculator.monthlyEquivalentCents(c), 0);
    const excluded = active.filter((c) => excl.has(c.id));
    const monthlySavingsCents = excluded.reduce((s, c) => s + CostCalculator.monthlyEquivalentCents(c), 0);
    const yearlySavingsCents = excluded.reduce((s, c) => s + CostCalculator.yearlyEquivalentCents(c), 0);
    return {
      excludedCount: excluded.length,
      currentMonthlyCents,
      newMonthlyCents: Math.max(0, currentMonthlyCents - monthlySavingsCents),
      monthlySavingsCents,
      yearlySavingsCents,
      threeYearSavingsCents: yearlySavingsCents * 3,
    };
  },
};

// ==================== GermanContractOcrParser ====================

const KNOWN_OCR_PROVIDERS = [
  { keywords: ["telekom", "t-mobile", "magenta"], displayName: "Telekom Deutschland", category: "MOBILFUNK" },
  { keywords: ["vodafone"], displayName: "Vodafone", category: "MOBILFUNK" },
  { keywords: ["o2", "telefónica", "telefonica"], displayName: "o2 / Telefónica", category: "MOBILFUNK" },
  { keywords: ["1&1", "1und1"], displayName: "1&1", category: "INTERNET" },
  { keywords: ["congstar"], displayName: "congstar", category: "MOBILFUNK" },
  { keywords: ["klarmobil"], displayName: "klarmobil", category: "MOBILFUNK" },
  { keywords: ["freenet", "mobilcom"], displayName: "freenet", category: "MOBILFUNK" },
  { keywords: ["pyur", "pÿur"], displayName: "PŸUR", category: "INTERNET" },
  { keywords: ["e.on", "eon energie"], displayName: "E.ON Energie", category: "STROM_GAS" },
  { keywords: ["vattenfall"], displayName: "Vattenfall", category: "STROM_GAS" },
  { keywords: ["enbw"], displayName: "EnBW", category: "STROM_GAS" },
  { keywords: ["stadtwerke"], displayName: "Stadtwerke", category: "STROM_GAS" },
  { keywords: ["yello"], displayName: "Yello Strom", category: "STROM_GAS" },
  { keywords: ["allianz"], displayName: "Allianz", category: "VERSICHERUNG" },
  { keywords: ["huk-coburg", "huk24", "huk coburg"], displayName: "HUK-COBURG", category: "VERSICHERUNG" },
  { keywords: ["axa"], displayName: "AXA Versicherung", category: "VERSICHERUNG" },
  { keywords: ["ergo"], displayName: "ERGO Versicherung", category: "VERSICHERUNG" },
  { keywords: ["debeka"], displayName: "Debeka", category: "VERSICHERUNG" },
  { keywords: ["adac"], displayName: "ADAC", category: "VERSICHERUNG" },
  { keywords: ["mcfit"], displayName: "McFIT", category: "FITNESS" },
  { keywords: ["fitx"], displayName: "FitX", category: "FITNESS" },
  { keywords: ["clever fit"], displayName: "clever fit", category: "FITNESS" },
  { keywords: ["john reed"], displayName: "JOHN REED", category: "FITNESS" },
  { keywords: ["urban sports"], displayName: "Urban Sports Club", category: "FITNESS" },
  { keywords: ["netflix"], displayName: "Netflix", category: "STREAMING" },
  { keywords: ["spotify"], displayName: "Spotify", category: "STREAMING" },
  { keywords: ["disney+", "disney plus"], displayName: "Disney+", category: "STREAMING" },
  { keywords: ["amazon prime", "prime video"], displayName: "Amazon Prime", category: "STREAMING" },
  { keywords: ["dazn"], displayName: "DAZN", category: "STREAMING" },
  { keywords: ["sky deutschland", "wow tv"], displayName: "Sky", category: "STREAMING" },
  { keywords: ["adobe"], displayName: "Adobe Creative Cloud", category: "SOFTWARE" },
  { keywords: ["microsoft 365", "office 365"], displayName: "Microsoft 365", category: "SOFTWARE" },
  { keywords: ["strato"], displayName: "STRATO", category: "SOFTWARE" },
  { keywords: ["ionos"], displayName: "IONOS", category: "SOFTWARE" },
  { keywords: ["der spiegel", "spiegel+"], displayName: "DER SPIEGEL", category: "ZEITUNG_MAGAZIN" },
  { keywords: ["die zeit", "zeit online"], displayName: "DIE ZEIT", category: "ZEITUNG_MAGAZIN" },
  { keywords: ["deutsche bahn", "bahncard"], displayName: "Deutsche Bahn", category: "SONSTIGES" },
];

const GERMAN_MONTHS = {
  januar: 1, jan: 1, februar: 2, feb: 2, märz: 3, maerz: 3, mär: 3, april: 4, apr: 4,
  mai: 5, juni: 6, jun: 6, juli: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12,
};

function parseGermanSmallNumber(token) {
  const t = (token || "").toLowerCase();
  if (["ein", "eine", "einem", "einen"].includes(t)) return 1;
  if (t === "zwei") return 2;
  if (t === "drei") return 3;
  const n = parseInt(t, 10);
  return Number.isNaN(n) ? null : n;
}

export const GermanContractOcrParser = {
  parseGermanDate(raw) {
    const clean = (raw || "").trim().replace(/\s+/g, " ");
    const numM = /^([0-3]?\d)\.([01]?\d)\.(20\d{2}|19\d{2}|\d{2})$/.exec(clean);
    if (numM) {
      const d = parseInt(numM[1], 10);
      const mo = parseInt(numM[2], 10);
      let y = parseInt(numM[3], 10);
      if (y < 100) y += 2000;
      const iso = makeIso(y, mo, d);
      return parseIsoDate(iso) ? iso : null;
    }
    const textM = /^([0-3]?\d)\.\s*([a-zA-ZäöüÄÖÜ]+)\.?\s*(20\d{2}|19\d{2})$/.exec(clean);
    if (textM) {
      const d = parseInt(textM[1], 10);
      const mo = GERMAN_MONTHS[textM[2].toLowerCase()];
      const y = parseInt(textM[3], 10);
      if (!mo) return null;
      const iso = makeIso(y, mo, d);
      return parseIsoDate(iso) ? iso : null;
    }
    return null;
  },

  parse(rawText) {
    const text = (rawText || "").replace(/\r\n/g, "\n").trim();
    if (!text) {
      return {
        providerName: null, contractTitle: null, category: null, amountCents: null, billingCycle: null,
        startDate: null, minimumTermMonths: null, noticePeriodValue: null, noticePeriodUnit: null,
        noticeAnchor: null, renewalMode: null, renewalMonths: null, customerNumber: null,
        cancellationEmail: null, cancellationUrl: null, rawText: rawText || "",
        fieldConfidences: {}, overallConfidence: "NONE",
      };
    }
    const lower = text.toLowerCase();

    const matchedProvider = KNOWN_OCR_PROVIDERS.find((p) => p.keywords.some((k) => lower.includes(k))) || null;
    const providerName = matchedProvider
      ? matchedProvider.displayName
      : text.split("\n").map((l) => l.trim()).find((l) => {
          if (l.length < 3 || l.length > 55) return false;
          const lo = l.toLowerCase();
          return !lo.startsWith("rechnung") && !lo.startsWith("vertrag") && !lo.startsWith("kundennummer") && !lo.startsWith("datum") && /[a-zA-ZäöüÄÖÜ]/.test(l);
        }) || null;

    let category;
    if (matchedProvider) {
      if (matchedProvider.category === "MOBILFUNK" && ["dsl", "glasfaser", "festnetz", "kabel-internet"].some((k) => lower.includes(k))) {
        category = "INTERNET";
      } else {
        category = matchedProvider.category;
      }
    } else if (["mobilfunk", "handyvertrag", "sim-karte", "datenvolumen", "5g"].some((k) => lower.includes(k))) category = "MOBILFUNK";
    else if (["dsl", "glasfaser", "festnetz", "router", "internetanschluss"].some((k) => lower.includes(k))) category = "INTERNET";
    else if (["strom", "gas", "kwh", "kilowattstunde", "zählerstand", "abschlag"].some((k) => lower.includes(k))) category = "STROM_GAS";
    else if (["versicherung", "police", "versicherungsschein", "haftpflicht", "kfz", "hausrat"].some((k) => lower.includes(k))) category = "VERSICHERUNG";
    else if (["fitness", "studio", "mitgliedschaft", "training", "sportverein"].some((k) => lower.includes(k))) category = "FITNESS";
    else if (["streaming", "abonnement", "abo", "prime", "musik"].some((k) => lower.includes(k))) category = "STREAMING";
    else if (["mietvertrag", "kaltmiete", "warmmiete", "vermieter", "wohnung"].some((k) => lower.includes(k))) category = "MIETE";
    else if (["zeitung", "zeitschrift", "magazin", "ausgabe"].some((k) => lower.includes(k))) category = "ZEITUNG_MAGAZIN";
    else if (["software", "cloud", "lizenz", "hosting", "domain"].some((k) => lower.includes(k))) category = "SOFTWARE";
    else category = "SONSTIGES";

    // Start date
    let startDate = null;
    const labeledDate = /(?:vertragsbeginn|beginn|laufzeit\s*ab|startdatum|vertragsdatum|ab\s+dem)\s*[:\-]?\s*([0-3]?\d\.\s*(?:[01]?\d\.|[a-zäöü]+\s+)\s*(?:20\d{2}|19\d{2}|\d{2}))/i.exec(text);
    if (labeledDate) startDate = this.parseGermanDate(labeledDate[1]);
    if (!startDate) {
      const numDate = /\b([0-3]?\d)\.([01]?\d)\.(20\d{2}|19\d{2})\b/.exec(text);
      if (numDate) {
        const iso = makeIso(Number(numDate[3]), Number(numDate[2]), Number(numDate[1]));
        if (parseIsoDate(iso)) startDate = iso;
      }
    }

    // Min term
    let minimumTermMonths = null;
    if (lower.includes("keine mindestlaufzeit") || lower.includes("ohne mindestlaufzeit") || lower.includes("täglich kündbar") || lower.includes("taeglich kuendbar")) {
      minimumTermMonths = 0;
    } else {
      const lm = /(?:mindest(?:vertrags)?laufzeit|erstlaufzeit|vertragslaufzeit|laufzeit)\s*[:\-]?\s*(\d{1,2})\s*monat/.exec(lower);
      const ly = /(?:mindest(?:vertrags)?laufzeit|erstlaufzeit|vertragslaufzeit|laufzeit)\s*[:\-]?\s*(\d{1,2})\s*jahr/.exec(lower);
      const st = /\b(12|24|36)\s*monate\b/.exec(lower);
      if (lm) minimumTermMonths = parseInt(lm[1], 10);
      else if (ly) minimumTermMonths = parseInt(ly[1], 10) * 12;
      else if (st) minimumTermMonths = parseInt(st[1], 10);
    }

    // Notice period
    let noticePeriodValue = null, noticePeriodUnit = null, noticeAnchor = null;
    if (lower.includes("täglich kündbar") || lower.includes("taeglich kuendbar") || lower.includes("jederzeit kündbar")) {
      noticePeriodValue = 0;
      noticePeriodUnit = "DAYS";
      noticeAnchor = "ANYTIME";
    } else {
      if (lower.includes("quartalsende") || lower.includes("zum quartal")) noticeAnchor = "END_OF_QUARTER";
      else if (lower.includes("jahresende") || lower.includes("zum 31.12")) noticeAnchor = "END_OF_YEAR";
      else if (lower.includes("monatsende") || lower.includes("zum ende des monats")) noticeAnchor = "END_OF_MONTH";
      else if (lower.includes("laufzeitende") || lower.includes("vertragsende") || lower.includes("ablauf der laufzeit")) noticeAnchor = "END_OF_TERM";

      const nm =
        /(?:kündigungsfrist|kuendigungsfrist|frist(?:\s+von)?)\s*[:\-]?\s*(?:beträgt\s+)?(\d{1,2}|einem|einen|ein|zwei|drei)\s*(tag|tage|tagen|woche|wochen|monat|monate|monaten)/.exec(lower) ||
        /(\d{1,2})\s*(tag|tage|tagen|woche|wochen|monat|monate|monaten)\s+(?:vor|zum)\s+(?:laufzeitende|vertragsende|monatsende|quartalsende|jahresende)/.exec(lower);
      if (nm) {
        noticePeriodValue = parseGermanSmallNumber(nm[1]);
        noticePeriodUnit = nm[2].startsWith("tag") ? "DAYS" : nm[2].startsWith("woche") ? "WEEKS" : "MONTHS";
        noticeAnchor = noticeAnchor || "END_OF_TERM";
      } else if (lower.includes("monatlich kündbar")) {
        noticePeriodValue = 1;
        noticePeriodUnit = "MONTHS";
        noticeAnchor = noticeAnchor || "END_OF_MONTH";
      }
    }

    // Renewal
    let renewalMode = null, renewalMonths = null;
    if (lower.includes("unbestimmte zeit") || lower.includes("unbefristet")) {
      renewalMode = "INDEFINITE_MONTHLY";
      renewalMonths = 1;
    } else if (lower.includes("endet automatisch") || lower.includes("keine automatische verlängerung")) {
      renewalMode = "NONE";
      renewalMonths = 0;
    } else {
      const rm = /(?:verlängert|verlaengert|verlängerung)\s*(?:sich\s+)?(?:automatisch\s+)?(?:um\s+)?(?:jeweils\s+)?(\d{1,2})\s*monat/.exec(lower);
      const ry = /(?:verlängert|verlaengert|verlängerung)\s*(?:sich\s+)?(?:automatisch\s+)?(?:um\s+)?(?:jeweils\s+)?(\d|ein|1)\s*jahr/.exec(lower);
      if (rm && parseInt(rm[1], 10) > 0) {
        renewalMode = "FIXED_EXTENSION";
        renewalMonths = parseInt(rm[1], 10);
      } else if (ry) {
        renewalMode = "FIXED_EXTENSION";
        renewalMonths = (parseGermanSmallNumber(ry[1]) || 1) * 12;
      }
    }

    // Amount & billing cycle
    let billingCycle = null;
    if (["jährlich", "jaehrlich", "pro jahr", "/jahr", "jahresbeitrag"].some((k) => lower.includes(k))) billingCycle = "YEARLY";
    else if (["halbjährlich", "halbjaehrlich", "pro halbjahr"].some((k) => lower.includes(k))) billingCycle = "SEMI_ANNUAL";
    else if (["vierteljährlich", "vierteljaehrlich", "pro quartal", "quartalsweise"].some((k) => lower.includes(k))) billingCycle = "QUARTERLY";
    else if (["monatlich", "pro monat", "/monat", "/mtl", "mtl.", "monatspreis", "grundpreis"].some((k) => lower.includes(k))) billingCycle = "MONTHLY";

    let amountCents = null;
    const la = /(?:monatspreis|grundpreis|beitrag|gesamtbetrag|monatlich|jährlich|abschlag|preis|betrag)\s*[:\-]?\s*(?:€|eur)?\s*(\d{1,4}[.,]\d{2})\s*(?:€|eur)?/i.exec(text);
    if (la) {
      amountCents = CostCalculator.parseEuroToCents(la[1]);
      if (amountCents != null) billingCycle = billingCycle || "MONTHLY";
    }
    if (amountCents == null) {
      const ea = /(\d{1,4}[.,]\d{2})\s*(?:€|EUR)/.exec(text) || /(?:€|EUR)\s*(\d{1,4}[.,]\d{2})/.exec(text);
      if (ea) {
        amountCents = CostCalculator.parseEuroToCents(ea[1]);
        if (amountCents != null) billingCycle = billingCycle || "MONTHLY";
      }
    }

    const custM = /(?:kundennummer|kunden-nr\.?|kd\.?-?nr\.?|vertragsnummer|vertrags-nr\.?|policennummer|mitgliedsnummer)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-/]{3,24})/i.exec(text);
    const customerNumber = custM ? custM[1].trim() : null;
    const emailM = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/.exec(text);
    const cancellationEmail = emailM ? emailM[0].trim() : null;
    const urlM = /https?:\/\/[a-zA-Z0-9._~:/?#\[\]@!$&'()*+,;=%\-]+/.exec(text);
    const cancellationUrl = urlM ? urlM[0].replace(/[.,;)]+$/, "") : null;

    const fieldConfidences = {
      Anbieter: matchedProvider ? "HIGH" : providerName ? "MEDIUM" : "NONE",
      Betrag: amountCents != null ? "HIGH" : "NONE",
      Startdatum: startDate != null ? "HIGH" : "NONE",
      Laufzeit: minimumTermMonths != null ? "HIGH" : "NONE",
      "Kündigungsfrist": noticePeriodValue != null && noticePeriodUnit != null ? "HIGH" : noticeAnchor != null ? "MEDIUM" : "NONE",
      Kundennummer: customerNumber != null ? "HIGH" : "NONE",
      "E-Mail": cancellationEmail != null ? "HIGH" : "NONE",
    };

    const vals = Object.values(fieldConfidences);
    const highCount = vals.filter((v) => v === "HIGH").length;
    const medCount = vals.filter((v) => v === "MEDIUM").length;
    const overallConfidence =
      highCount >= 4 ? "HIGH" :
      highCount + medCount >= 2 ? "MEDIUM" :
      highCount + medCount >= 1 ? "LOW" : "NONE";

    return {
      providerName,
      contractTitle: null,
      category,
      amountCents,
      billingCycle,
      startDate,
      minimumTermMonths,
      noticePeriodValue,
      noticePeriodUnit,
      noticeAnchor,
      renewalMode,
      renewalMonths,
      customerNumber,
      cancellationEmail,
      cancellationUrl,
      rawText,
      fieldConfidences,
      overallConfidence,
    };
  },
};

// ==================== CancellationLetterGenerator ====================

export const CancellationLetterGenerator = {
  generatePlainText(contract, sender = {}, today = todayIso(), reason = "ORDINARY") {
    const dl = DeadlineCalculator.calculate(contract, today);
    const lines = [];

    if (sender.name && sender.name.trim()) {
      lines.push(sender.name.trim());
      if (sender.street && sender.street.trim()) lines.push(sender.street.trim());
      if (sender.city && sender.city.trim()) lines.push(sender.city.trim());
      if (sender.email && sender.email.trim()) lines.push(`E-Mail: ${sender.email.trim()}`);
      lines.push("");
    }

    lines.push("An:");
    lines.push((contract.providerName || "").trim());
    if (contract.cancellationAddress && contract.cancellationAddress.trim()) {
      lines.push(contract.cancellationAddress.trim());
    } else if (contract.cancellationEmail && contract.cancellationEmail.trim()) {
      lines.push(`E-Mail: ${contract.cancellationEmail.trim()}`);
    }
    lines.push("");
    lines.push(`Datum: ${formatGermanDate(today)}`);
    lines.push("");

    const subjectPrefix =
      reason === "PRICE_INCREASE" ? "Sonderkündigung wegen Preiserhöhung" :
      reason === "WITHDRAWAL_14_DAYS" ? "Widerruf meines Vertrages" :
      reason === "TRIAL_END" ? "Kündigung meines Probeabos" :
      "Ordentliche Kündigung meines Vertrages";

    let subject = subjectPrefix;
    if (contract.contractTitle && contract.contractTitle.trim()) {
      subject += ` (${contract.contractTitle.trim()})`;
    }
    if (contract.customerNumber && contract.customerNumber.trim()) {
      subject += ` – Kunden-/Vertragsnummer: ${contract.customerNumber.trim()}`;
    }
    lines.push(`Betreff: ${subject}`);
    lines.push("");
    lines.push("Sehr geehrte Damen und Herren,");
    lines.push("");

    let opening = "hiermit kündige ich meinen bestehenden Vertrag";
    if (contract.contractTitle && contract.contractTitle.trim()) {
      opening += ` „${contract.contractTitle.trim()}“`;
    }
    if (contract.customerNumber && contract.customerNumber.trim()) {
      opening += ` (Kunden-/Vertragsnummer: ${contract.customerNumber.trim()})`;
    }

    if (reason === "PRICE_INCREASE") {
      lines.push(opening + " außerordentlich im Rahmen meines Sonderkündigungsrechts aufgrund der angekündigten Preiserhöhung zum Zeitpunkt des Wirksamwerdens der Preisanpassung.");
      lines.push("");
      lines.push(`Hilfsweise kündige ich den Vertrag ordentlich zum nächstmöglichen Zeitpunkt (${formatGermanDate(dl.effectiveEndDate)}).`);
    } else if (reason === "WITHDRAWAL_14_DAYS") {
      lines.push(opening + " fristgerecht innerhalb der gesetzlichen Widerrufsfrist. Hiermit erkläre ich den Widerruf meiner Vertragserklärung.");
      lines.push("");
      lines.push("Bitte erstatten Sie gegebenenfalls bereits eingezogene Beträge zurück und bestätigen Sie den Eingang dieses Widerrufs.");
    } else if (reason === "TRIAL_END") {
      lines.push(opening + " fristgerecht zum Ablauf der Testphase / des Probeabos, sodass keine kostenpflichtige Verlängerung erfolgt.");
      lines.push("");
      lines.push(`Nach meinen Unterlagen endet das Probeabo am ${formatGermanDate(dl.effectiveEndDate)}.`);
    } else {
      lines.push(opening + " ordentlich und fristgerecht zum nächstmöglichen Zeitpunkt.");
      lines.push("");
      lines.push(`Nach meinen Unterlagen endet der Vertrag regulär zum ${formatGermanDate(dl.effectiveEndDate)}.`);
    }

    lines.push("");
    lines.push("Bitte senden Sie mir zeitnah eine schriftliche Kündigungsbestätigung unter Angabe des konkreten Beendigungsdatums zu.");
    lines.push("Zudem widerrufe ich ein eventuell erteiltes SEPA-Lastschriftmandat mit Wirkung zum Vertragsende.");
    lines.push("");
    lines.push("Mit freundlichen Grüßen");
    lines.push("");
    lines.push(sender.name && sender.name.trim() ? sender.name.trim() : "[Ihr Name]");

    return lines.join("\n");
  },
};

// ==================== IcsCalendarExporter ====================

function escapeIcs(raw) {
  return String(raw || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function icsDate(iso) {
  return String(iso || "").replace(/-/g, "");
}

export const IcsCalendarExporter = {
  generateIcsContent(contract, today = todayIso()) {
    const dl = DeadlineCalculator.calculate(contract, today);
    const dtStart = icsDate(dl.nextCancellationDeadline);
    const dtEnd = icsDate(plusDays(dl.nextCancellationDeadline, 1));
    const dtStamp = `${icsDate(today)}T090000Z`;
    const uid = `fristenlotse-${contract.id || 0}-${dtStart}@fristenlotse.local`;
    const summary = escapeIcs(`Kündigungsfrist: ${contract.providerName}`);
    const descParts = [
      `Vertrag: ${contract.contractTitle || contract.providerName}`,
      `Kündigungsfrist bis: ${formatGermanDate(dl.nextCancellationDeadline)}`,
      `Vertragsende: ${formatGermanDate(dl.effectiveEndDate)}`,
      contract.customerNumber ? `Kundennummer: ${contract.customerNumber}` : null,
      contract.cancellationEmail ? `E-Mail: ${contract.cancellationEmail}` : null,
    ].filter(Boolean);
    const description = escapeIcs(descParts.join("\n"));

    return [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Fristenlotse//Vertrags-Waechter v4.0//DE",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      "BEGIN:VALARM",
      "TRIGGER:-P14D",
      "ACTION:DISPLAY",
      `DESCRIPTION:Noch 14 Tage bis zur Kündigungsfrist bei ${escapeIcs(contract.providerName)}`,
      "END:VALARM",
      "BEGIN:VALARM",
      "TRIGGER:-P3D",
      "ACTION:DISPLAY",
      `DESCRIPTION:Noch 3 Tage bis zur Kündigungsfrist bei ${escapeIcs(contract.providerName)}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
  },
};

// ==================== CsvExporter ====================

const UTF8_BOM = "\uFEFF";

function escapeCsv(val) {
  const cleaned = String(val ?? "").replace(/\r\n|\n|\r/g, " ");
  if (cleaned.includes(";") || cleaned.includes('"') || cleaned.includes(",")) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

function parseCsvLine(line, delimiter) {
  const res = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      res.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res;
}

export const CsvExporter = {
  exportContracts(contracts, today = todayIso()) {
    const header = [
      "Anbieter", "Vertragstitel", "Kategorie", "Betrag (EUR)", "Abrechnung",
      "Monatlich (EUR)", "Jährlich (EUR)", "Startdatum", "Nächste Frist",
      "Vertragsende", "Status", "Probeabo", "Erinnerungsprofil",
      "Kundennummer", "Kündigungs-E-Mail", "Tags", "Nutzungen/Monat", "Notizen",
    ];
    const rows = [header.map(escapeCsv).join(";")];
    for (const c of contracts.filter((x) => !isInTrash(x))) {
      const dl = DeadlineCalculator.calculate(c, today);
      const row = [
        c.providerName,
        c.contractTitle || "",
        ContractCategory[c.category]?.displayName || "Sonstiges",
        CostCalculator.formatEuroNumber(c.amountCents),
        BillingCycle[c.billingCycle]?.displayName || "Monatlich",
        CostCalculator.formatEuroNumber(CostCalculator.monthlyEquivalentCents(c)),
        CostCalculator.formatEuroNumber(CostCalculator.yearlyEquivalentCents(c)),
        formatGermanDate(c.startDate),
        isEffectiveCancelled(c) ? "-" : formatGermanDate(dl.nextCancellationDeadline),
        formatGermanDate(dl.effectiveEndDate),
        CancellationStatus[c.cancellationStatus]?.displayName || "Aktiv",
        c.isTrial ? "Ja" : "Nein",
        ReminderProfile[c.reminderProfile]?.displayName || "Standard",
        c.customerNumber || "",
        c.cancellationEmail || "",
        (c.tags || []).join(", "),
        String(c.monthlyUsageCount || 0),
        c.notes || "",
      ];
      rows.push(row.map(escapeCsv).join(";"));
    }
    return UTF8_BOM + rows.join("\n") + "\n";
  },

  importContracts(csvText) {
    const cleaned = String(csvText || "").replace(/^\uFEFF/, "").trim();
    if (!cleaned) return { contracts: [], skippedRows: 0 };
    const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return { contracts: [], skippedRows: 0 };

    const headerLine = lines[0];
    const semiCount = (headerLine.match(/;/g) || []).length;
    const commaCount = (headerLine.match(/,/g) || []).length;
    const delimiter = semiCount >= commaCount ? ";" : ",";
    const headers = parseCsvLine(headerLine, delimiter).map((h) => h.trim().toLowerCase());

    const idx = (...names) => {
      for (const n of names) {
        const i = headers.findIndex((h) => h.includes(n));
        if (i >= 0) return i;
      }
      return -1;
    };

    const iProvider = idx("anbieter", "provider", "name");
    const iTitle = idx("vertragstitel", "titel", "tarif", "title");
    const iCategory = idx("kategorie", "category");
    const iAmount = idx("betrag", "preis", "amount", "kosten");
    const iCycle = idx("abrechnung", "zyklus", "cycle");
    const iStart = idx("startdatum", "beginn", "start");
    const iStatus = idx("status");
    const iTrial = idx("probeabo", "trial");
    const iProfile = idx("erinnerungsprofil", "profil");
    const iCust = idx("kundennummer", "customer");
    const iEmail = idx("e-mail", "email", "mail");
    const iTags = idx("tags", "schlagwort");
    const iUsage = idx("nutzung", "usage");
    const iNotes = idx("notiz", "note");

    const imported = [];
    let skippedRows = 0;

    for (let r = 1; r < lines.length; r++) {
      const cols = parseCsvLine(lines[r], delimiter);
      const get = (i) => (i >= 0 && i < cols.length ? cols[i].trim() : "");
      const provider = get(iProvider);
      if (!provider) { skippedRows++; continue; }

      const catRaw = get(iCategory).toLowerCase();
      const catEntry = Object.values(ContractCategory).find(
        (c) => c.displayName.toLowerCase() === catRaw || c.name.toLowerCase() === catRaw
      );
      const cycRaw = get(iCycle).toLowerCase();
      const cycEntry = Object.values(BillingCycle).find(
        (c) => c.displayName.toLowerCase() === cycRaw || c.name.toLowerCase() === cycRaw
      );
      const stRaw = get(iStatus).toLowerCase();
      const stEntry = Object.values(CancellationStatus).find(
        (s) => s.displayName.toLowerCase() === stRaw || s.shortLabel.toLowerCase() === stRaw || s.name.toLowerCase() === stRaw
      );
      const profRaw = get(iProfile).toLowerCase();
      const profEntry = Object.values(ReminderProfile).find(
        (p) => p.displayName.toLowerCase() === profRaw || p.name.toLowerCase() === profRaw
      );
      const startRaw = get(iStart);
      const startDate = GermanContractOcrParser.parseGermanDate(startRaw) || (parseIsoDate(startRaw) ? startRaw : todayIso());
      const amountCents = CostCalculator.parseEuroToCents(get(iAmount)) ?? 0;
      const trialRaw = get(iTrial).toLowerCase();
      const isTrial = trialRaw === "ja" || trialRaw === "true" || trialRaw === "1";
      const tags = get(iTags).split(",").map((t) => t.trim()).filter(Boolean);
      const monthlyUsageCount = Math.max(0, parseInt(get(iUsage), 10) || 0);
      const status = stEntry ? stEntry.name : "ACTIVE";

      imported.push(createContract({
        providerName: provider,
        contractTitle: get(iTitle),
        category: catEntry ? catEntry.name : "SONSTIGES",
        amountCents,
        billingCycle: cycEntry ? cycEntry.name : "MONTHLY",
        startDate,
        cancellationStatus: status,
        isCancelled: CancellationStatus[status].isEffectivelyCancelled,
        isTrial,
        reminderProfile: profEntry ? profEntry.name : "STANDARD",
        customerNumber: get(iCust),
        cancellationEmail: get(iEmail),
        tags,
        monthlyUsageCount,
        notes: get(iNotes),
      }));
    }

    return { contracts: imported, skippedRows };
  },
};

// ==================== PinHasher & BackupCodec (FLENC3 AES-256-GCM) ====================

const PIN_SALT = "fristenlotse-v2-local-pin-salt";
const FLENC_MAGIC = new Uint8Array([70, 76, 69, 78, 67, 51]); // "FLENC3"

export const PinHasher = {
  async hash(pin) {
    const data = new TextEncoder().encode(`${PIN_SALT}:${pin}`);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  },

  async verify(pin, expectedHash) {
    if (!expectedHash) return false;
    return (await this.hash(pin)) === expectedHash;
  },
};

export const EncryptedBackupCrypto = {
  async encrypt(plainBytes, password) {
    if (!password || password.length < 4) throw new Error("Passwort muss mindestens 4 Zeichen lang sein.");
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const keyMat = await globalThis.crypto.subtle.importKey(
      "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]
    );
    const key = await globalThis.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    const ct = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plainBytes));
    const out = new Uint8Array(FLENC_MAGIC.length + salt.length + iv.length + ct.length);
    out.set(FLENC_MAGIC, 0);
    out.set(salt, 6);
    out.set(iv, 22);
    out.set(ct, 34);
    return out;
  },

  async decrypt(encryptedBytes, password) {
    const minSize = 6 + 16 + 12 + 16;
    if (!encryptedBytes || encryptedBytes.length < minSize) throw new Error("Ungültige verschlüsselte Backup-Datei.");
    for (let i = 0; i < 6; i++) {
      if (encryptedBytes[i] !== FLENC_MAGIC[i]) throw new Error("Unbekanntes Dateiformat (erwartet Fristenlotse .flenc).");
    }
    const salt = encryptedBytes.slice(6, 22);
    const iv = encryptedBytes.slice(22, 34);
    const ct = encryptedBytes.slice(34);
    const keyMat = await globalThis.crypto.subtle.importKey(
      "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]
    );
    const key = await globalThis.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const plain = await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    return new Uint8Array(plain);
  },
};

function baseName(p) {
  if (!p) return null;
  const parts = String(p).split(/[\\/]/);
  return parts[parts.length - 1] || null;
}

export const BackupCodec = {
  encodeBackupJson(contracts, nowMillis = Date.now()) {
    const active = contracts.filter((c) => !isInTrash(c));
    const payload = {
      version: 4,
      exportedAtMillis: nowMillis,
      contracts: active.map((c) => ({
        providerName: c.providerName,
        contractTitle: c.contractTitle || "",
        category: c.category || "SONSTIGES",
        amountCents: c.amountCents || 0,
        billingCycle: c.billingCycle || "MONTHLY",
        startDateEpochDay: toEpochDay(c.startDate),
        minimumTermMonths: c.minimumTermMonths ?? 12,
        noticePeriodValue: c.noticePeriodValue ?? 1,
        noticePeriodUnit: c.noticePeriodUnit || "MONTHS",
        noticeAnchor: c.noticeAnchor || "END_OF_TERM",
        renewalMode: c.renewalMode || "INDEFINITE_MONTHLY",
        renewalMonths: c.renewalMonths ?? 12,
        customerNumber: c.customerNumber || "",
        cancellationEmail: c.cancellationEmail || "",
        cancellationUrl: c.cancellationUrl || "",
        cancellationAddress: c.cancellationAddress || "",
        notes: c.notes || "",
        documentFileName: baseName(c.documentImagePath),
        ocrRawText: c.ocrRawText || "",
        isCancelled: isEffectiveCancelled(c),
        cancelledAtEpochDay: c.cancelledAt ? toEpochDay(c.cancelledAt) : null,
        isSavingsCandidate: Boolean(c.isSavingsCandidate),
        cancellationStatus: c.cancellationStatus || "ACTIVE",
        isTrial: Boolean(c.isTrial),
        trialEndDateEpochDay: c.trialEndDate ? toEpochDay(c.trialEndDate) : null,
        reminderProfile: c.reminderProfile || "STANDARD",
        attachments: (c.attachments || []).map((a) => ({
          fileName: baseName(a.path),
          label: a.label || "Dokument",
          mimeType: a.mimeType || "image/jpeg",
          addedAtMillis: a.addedAtMillis || 0,
        })),
        priceHistory: c.priceHistory || [],
        tags: c.tags || [],
        monthlyUsageCount: c.monthlyUsageCount || 0,
        snoozeUntilEpochDay: c.snoozeUntil ? toEpochDay(c.snoozeUntil) : null,
        auditLog: c.auditLog || [],
        isPinned: Boolean(c.isPinned),
        paymentMethod: c.paymentMethod || "NONE",
        accountHint: c.accountHint || "",
        satisfactionRating: c.satisfactionRating || 0,
        checklist: c.checklist || [],
      })),
    };
    return JSON.stringify(payload, null, 2);
  },

  decodeBackupJson(rawJson, resolvedDocPaths = {}) {
    const payload = JSON.parse(rawJson);
    const list = Array.isArray(payload.contracts) ? payload.contracts : [];
    return list.map((dto) => {
      const status = CancellationStatus[dto.cancellationStatus]
        ? dto.cancellationStatus
        : dto.isCancelled
          ? "CANCELLED"
          : "ACTIVE";
      const resolvedAttachments = (dto.attachments || [])
        .map((a) => {
          const p = resolvedDocPaths[a.fileName];
          if (!p) return null;
          return { path: p, label: a.label || "Dokument", mimeType: a.mimeType || "image/jpeg", addedAtMillis: a.addedAtMillis || 0 };
        })
        .filter(Boolean);
      return createContract({
        providerName: dto.providerName || "",
        contractTitle: dto.contractTitle || "",
        category: ContractCategory[dto.category] ? dto.category : "SONSTIGES",
        amountCents: dto.amountCents || 0,
        billingCycle: BillingCycle[dto.billingCycle] ? dto.billingCycle : "MONTHLY",
        startDate: dto.startDateEpochDay != null ? fromEpochDay(dto.startDateEpochDay) : todayIso(),
        minimumTermMonths: dto.minimumTermMonths ?? 12,
        noticePeriodValue: dto.noticePeriodValue ?? 1,
        noticePeriodUnit: NoticePeriodUnit[dto.noticePeriodUnit] ? dto.noticePeriodUnit : "MONTHS",
        noticeAnchor: NoticeAnchor[dto.noticeAnchor] ? dto.noticeAnchor : "END_OF_TERM",
        renewalMode: RenewalMode[dto.renewalMode] ? dto.renewalMode : "INDEFINITE_MONTHLY",
        renewalMonths: dto.renewalMonths ?? 12,
        customerNumber: dto.customerNumber || "",
        cancellationEmail: dto.cancellationEmail || "",
        cancellationUrl: dto.cancellationUrl || "",
        cancellationAddress: dto.cancellationAddress || "",
        notes: dto.notes || "",
        documentImagePath: dto.documentFileName ? resolvedDocPaths[dto.documentFileName] || null : null,
        ocrRawText: dto.ocrRawText || "",
        isCancelled: CancellationStatus[status].isEffectivelyCancelled,
        cancelledAt: dto.cancelledAtEpochDay != null ? fromEpochDay(dto.cancelledAtEpochDay) : null,
        isSavingsCandidate: Boolean(dto.isSavingsCandidate),
        cancellationStatus: status,
        isTrial: Boolean(dto.isTrial),
        trialEndDate: dto.trialEndDateEpochDay != null ? fromEpochDay(dto.trialEndDateEpochDay) : null,
        reminderProfile: ReminderProfile[dto.reminderProfile] ? dto.reminderProfile : "STANDARD",
        attachments: resolvedAttachments,
        priceHistory: dto.priceHistory || [],
        tags: dto.tags || [],
        monthlyUsageCount: dto.monthlyUsageCount || 0,
        snoozeUntil: dto.snoozeUntilEpochDay != null ? fromEpochDay(dto.snoozeUntilEpochDay) : null,
        auditLog: dto.auditLog || [],
        isPinned: Boolean(dto.isPinned),
        paymentMethod: PaymentMethod[dto.paymentMethod] ? dto.paymentMethod : "NONE",
        accountHint: dto.accountHint || "",
        satisfactionRating: dto.satisfactionRating || 0,
        checklist: dto.checklist || [],
      });
    });
  },
};
