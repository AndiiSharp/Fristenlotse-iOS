// Fristenlotse v4.0 – Vollständige iOS-Benutzeroberfläche (100 % offline)
import {
  AccentPalette,
  BillingCycle,
  CancellationReason,
  CancellationStatus,
  ContractCategory,
  ContractUrgency,
  NoticeAnchor,
  NoticePeriodUnit,
  OcrConfidence,
  PaymentMethod,
  ReminderProfile,
  RenewalMode,
  SortOption,
  ThemeMode,
  allDocumentPaths,
  checklistProgress,
  createContract,
  defaultCancellationChecklist,
  displayTitle,
  isEffectiveCancelled,
  isInTrash,
  latestPriceIncreasePercent,
  todayIso,
} from "./models.js";
import {
  CancellationLetterGenerator,
  ContractHealthAnalyzer,
  CostCalculator,
  CsvExporter,
  DeadlineCalculator,
  GermanContractOcrParser,
  IcsCalendarExporter,
  PinHasher,
  SavingsAdvisor,
  daysInMonth,
  formatGermanDate,
  makeIso,
  parseIsoDate,
  plusDays,
  toEpochDay,
} from "./domain.js";
import { PROVIDER_TEMPLATES, searchProviderTemplates } from "./templates.js";
import { buildCancellationLetterPdf, buildPortfolioOverviewPdf } from "./pdf.js";
import { Store, bytesToBase64, isNative } from "./store.js";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const MONTHS_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];
const MONTHS_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

const ICONS = {
  contracts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16M7 16V9M12 16V5M17 16v-4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  vault: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
};

const CAT_EMOJI = {
  MOBILFUNK: "📱", INTERNET: "🌐", STROM_GAS: "⚡", VERSICHERUNG: "🛡️",
  FITNESS: "🏋️", STREAMING: "🎬", MIETE: "🏠", ZEITUNG_MAGAZIN: "📰",
  SOFTWARE: "💻", SONSTIGES: "📄",
};

const state = {
  route: "dashboard", // dashboard | calendar | statistics | settings | detail | edit | vault | trash
  detailId: null,
  editId: null,
  editDraft: null,
  ocrConfidences: {},
  locked: false,
  pinInput: "",
  pinError: "",
  onboardingStep: 0,
  // Dashboard filters
  search: "",
  statusFilter: "ALL", // ALL | URGENT | SOON | TRIAL | CANCELLED
  categoryFilter: "ALL",
  tagFilter: "ALL",
  sortBy: "URGENCY",
  // Calendar
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth() + 1,
  calSelectedIso: todayIso(),
  // What-If simulator
  whatIfExcluded: new Set(),
  // Modals
  modal: null, // null | { type, ... }
  lastTrashedId: null,
  lastBackgroundAt: 0,
};

let toastTimer = null;
function showToast(msg, actionLabel = null, onAction = null) {
  const el = $("#toast");
  if (!el) return;
  el.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button type="button" id="toastAct">${esc(actionLabel)}</button>` : ""}`;
  el.classList.add("show");
  if (actionLabel && onAction) {
    $("#toastAct", el)?.addEventListener("click", () => {
      el.classList.remove("show");
      onAction();
    });
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3600);
}

function applyTheme() {
  const s = Store.db.settings;
  const sysDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = s.themeMode === "DARK" || (s.themeMode === "SYSTEM" && sysDark);
  document.body.dataset.theme = dark ? "DARK" : "LIGHT";
  document.body.dataset.palette = AccentPalette[s.accentPalette] ? s.accentPalette : "OCEAN_3D";
  document.body.dataset.hc = s.highContrast ? "1" : "0";
  document.body.dataset.rm = s.reducedMotion ? "1" : "0";
  document.body.dataset["3d"] = s.depth3DEnabled ? "1" : "0";
  Store.updateStatusBar(dark);
}

function getContract(id) {
  return Store.db.contracts.find((c) => Number(c.id) === Number(id)) || null;
}

function countdownText(dl, c) {
  if (isEffectiveCancelled(c)) return `Beendet: ${formatGermanDate(dl.effectiveEndDate)}`;
  if (dl.missedCurrentPeriod) return `Frist verpasst · Nächste: ${formatGermanDate(dl.nextCancellationDeadline)}`;
  if (dl.daysUntilDeadline < 0) return `Überfällig (${Math.abs(dl.daysUntilDeadline)} T.)`;
  if (dl.daysUntilDeadline === 0) return c.noticeAnchor === "ANYTIME" ? "Jederzeit kündbar" : "Heute fällig!";
  if (dl.daysUntilDeadline === 1) return "Noch 1 Tag";
  return `Noch ${dl.daysUntilDeadline} Tage (${formatGermanDate(dl.nextCancellationDeadline)})`;
}

// ==================== Navigation ====================

function go(route, opts = {}) {
  state.route = route;
  if (opts.detailId !== undefined) state.detailId = opts.detailId;
  if (opts.editId !== undefined) state.editId = opts.editId;
  if (opts.editDraft !== undefined) state.editDraft = opts.editDraft;
  if (opts.ocrConfidences !== undefined) state.ocrConfidences = opts.ocrConfidences;
  state.modal = null;
  render();
}

function openNewContract(prefill = null, confidences = {}) {
  const base = createContract({
    reminderProfile: Store.db.settings.defaultReminderProfile || "STANDARD",
    ...(prefill || {}),
  });
  go("edit", { editId: null, editDraft: base, ocrConfidences: confidences });
}

function openEditContract(id) {
  const c = getContract(id);
  if (!c) return;
  go("edit", { editId: c.id, editDraft: structuredClone(c), ocrConfidences: {} });
}

// ==================== Renderers ====================

function renderOnboarding() {
  const slides = [
    {
      emoji: "🛡️",
      title: "Willkommen bei Fristenlotse",
      text: "Behalte alle Verträge, Abos, Probeabos und Kündigungsfristen im Blick – 100 % offline, ohne Konto, ohne Cloud und ohne Tracking.",
    },
    {
      emoji: "📷",
      title: "Scannen, erkennen & erinnern",
      text: "Scanne Vertragsdokumente direkt auf dem Gerät per Apple Vision OCR, nutze 48+ deutsche Anbieter-Vorlagen und lass dich rechtzeitig erinnern.",
    },
    {
      emoji: "💶",
      title: "Kündigen & bares Geld sparen",
      text: "Erstelle formelle deutsche Kündigungsbriefe als PDF, prüfe deinen Vertrags-Gesundheits-Score und teste Sparziele im Was-wäre-wenn-Rechner.",
    },
  ];
  const s = slides[state.onboardingStep] || slides[0];
  return `
    <div class="center-screen">
      <div style="font-size:64px;margin-bottom:14px">${s.emoji}</div>
      <h1 style="margin:0 0 10px;font-size:26px;font-weight:800">${esc(s.title)}</h1>
      <p style="max-width:360px;opacity:0.9;margin:0 0 26px;font-size:15px">${esc(s.text)}</p>
      <div style="display:flex;gap:8px;margin-bottom:26px">
        ${slides.map((_, i) => `<div style="width:${i === state.onboardingStep ? 24 : 8}px;height:8px;border-radius:99px;background:${i === state.onboardingStep ? "#fff" : "rgba(255,255,255,0.35)"}"></div>`).join("")}
      </div>
      <div style="width:100%;max-width:320px;display:flex;flex-direction:column;gap:10px">
        ${state.onboardingStep < 2
          ? `<button class="btn btn-block" id="obNext" style="background:#fff;color:#0D1E3A">Weiter</button>`
          : `
            <button class="btn btn-block" id="obStartDemo" style="background:#fff;color:#0D1E3A">Mit Beispielverträgen starten</button>
            <button class="btn btn-block" id="obStartBlank" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.3)">Leer starten</button>
          `}
      </div>
    </div>
  `;
}

function renderAppLock() {
  const bio = Store.db.settings.biometricEnabled && Store.nativeFeatures.biometry;
  return `
    <div class="center-screen">
      <div style="font-size:48px;margin-bottom:8px">🔒</div>
      <h1 style="margin:0 0 6px;font-size:24px;font-weight:800">Fristenlotse gesperrt</h1>
      <p style="margin:0;opacity:0.85;font-size:14px">Bitte PIN eingeben${bio ? ` oder ${esc(Store.nativeFeatures.biometry)} nutzen` : ""}</p>
      <div class="pin-dots">
        ${[0,1,2,3,4,5].map((i) => `<div class="pin-dot ${i < state.pinInput.length ? "filled" : ""}"></div>`).join("")}
      </div>
      ${state.pinError ? `<div style="color:#FDA4AF;font-weight:700;font-size:13px;margin-bottom:8px">${esc(state.pinError)}</div>` : ""}
      <div class="numpad">
        ${["1","2","3","4","5","6","7","8","9", bio ? "BIO" : "", "0", "DEL"].map((k) =>
          k ? `<button class="numkey" data-pin="${k}">${k === "DEL" ? "⌫" : k === "BIO" ? "🔐" : k}</button>` : `<div></div>`
        ).join("")}
      </div>
      <button class="btn" id="pinUnlockBtn" style="margin-top:16px;background:#fff;color:#0D1E3A;min-width:180px">Entsperren</button>
    </div>
  `;
}

function renderDashboard() {
  const today = todayIso();
  const visible = Store.db.contracts.filter((c) => !isInTrash(c));
  const trashCount = Store.db.contracts.filter((c) => isInTrash(c)).length;
  const summary = CostCalculator.summarize(visible, today);
  const realized = CostCalculator.realizedYearlySavingsCents(visible);
  const budget = Store.db.settings.monthlyBudgetCents || 0;
  const budgetPct = budget > 0 ? Math.min(100, Math.round((summary.totalMonthlyCents / budget) * 100)) : 0;

  const allTags = [...new Set(visible.flatMap((c) => c.tags || []))].sort((a, b) => a.localeCompare(b, "de"));

  // Filter & sort
  const q = state.search.trim().toLowerCase();
  const enriched = visible.map((c) => ({ c, dl: DeadlineCalculator.calculate(c, today) }));
  const filtered = enriched.filter(({ c, dl }) => {
    if (q) {
      const hay = [c.providerName, c.contractTitle, c.customerNumber, c.notes, ...(c.tags || [])].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (state.statusFilter === "URGENT" && dl.urgency !== "URGENT") return false;
    if (state.statusFilter === "SOON" && dl.urgency !== "SOON") return false;
    if (state.statusFilter === "TRIAL" && !c.isTrial) return false;
    if (state.statusFilter === "CANCELLED" && !isEffectiveCancelled(c)) return false;
    if (state.categoryFilter !== "ALL" && c.category !== state.categoryFilter) return false;
    if (state.tagFilter !== "ALL" && !(c.tags || []).includes(state.tagFilter)) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (Boolean(a.c.isPinned) !== Boolean(b.c.isPinned)) return a.c.isPinned ? -1 : 1;
    switch (state.sortBy) {
      case "COST_DESC": return CostCalculator.monthlyEquivalentCents(b.c) - CostCalculator.monthlyEquivalentCents(a.c);
      case "COST_ASC": return CostCalculator.monthlyEquivalentCents(a.c) - CostCalculator.monthlyEquivalentCents(b.c);
      case "PROVIDER_AZ": return a.c.providerName.localeCompare(b.c.providerName, "de");
      case "RATING_ASC": return (a.c.satisfactionRating || 99) - (b.c.satisfactionRating || 99);
      case "NEWEST": return (b.c.updatedAtMillis || 0) - (a.c.updatedAtMillis || 0);
      default: {
        const ac = isEffectiveCancelled(a.c) ? 1 : 0;
        const bc = isEffectiveCancelled(b.c) ? 1 : 0;
        if (ac !== bc) return ac - bc;
        return a.dl.daysUntilDeadline - b.dl.daysUntilDeadline;
      }
    }
  });

  return `
    <div class="topbar">
      <h1>Fristenlotse</h1>
      <div class="topbar-actions">
        <button class="btn-icon" id="btnVault" title="Dokumenten-Tresor">${ICONS.vault}</button>
        <button class="btn-icon" id="btnTrash" title="Papierkorb (${trashCount})">${ICONS.trash}</button>
      </div>
    </div>
    <div class="scroll"><div class="container">
      <div class="hero-3d">
        <div class="hero-label">Aktive Fixkosten / Monat</div>
        <div class="hero-amount">${CostCalculator.formatEuro(summary.totalMonthlyCents)}</div>
        <div class="hero-sub">${CostCalculator.formatEuro(summary.totalYearlyCents)} pro Jahr · ${summary.activeCount} aktiv${summary.cancelledCount ? ` · ${summary.cancelledCount} gekündigt` : ""}</div>
        ${budget > 0 ? `
          <div style="margin-top:10px">
            <div style="display:flex;justify-content:space-between;font-size:11.5px;opacity:0.9;margin-bottom:4px">
              <span>Monatsbudget (${CostCalculator.formatEuro(budget)})</span>
              <span>${budgetPct} %${summary.totalMonthlyCents > budget ? " ⚠️" : ""}</span>
            </div>
            <div style="height:6px;border-radius:99px;background:rgba(255,255,255,0.22);overflow:hidden">
              <div style="height:100%;width:${budgetPct}%;background:${summary.totalMonthlyCents > budget ? "#FDA4AF" : "#6EE7B7"};border-radius:99px"></div>
            </div>
          </div>
        ` : ""}
        <div class="hero-kpis">
          <div class="hero-kpi"><div class="k">Fällig ≤30 T.</div><div class="v">${summary.dueWithin30DaysCount}</div></div>
          <div class="hero-kpi"><div class="k">Sparpotenzial</div><div class="v">${CostCalculator.formatEuro(summary.savingsYearlyCents)}</div></div>
          <div class="hero-kpi"><div class="k">Schon gespart</div><div class="v">${CostCalculator.formatEuro(realized)}</div></div>
        </div>
      </div>

      <div class="search-row">
        <input class="input" id="searchInput" type="search" placeholder="Anbieter, Tarif, Tag, Kunden-Nr. suchen…" value="${esc(state.search)}" />
        <select class="input" id="sortSelect" style="width:auto;max-width:155px">
          ${Object.values(SortOption).map((o) => `<option value="${o.name}" ${state.sortBy === o.name ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
        </select>
      </div>

      <div class="chips">
        ${[
          ["ALL", `Alle (${visible.length})`],
          ["URGENT", "🔴 Dringend"],
          ["SOON", "🟠 Bald fällig"],
          ["TRIAL", "🟣 Probeabos"],
          ["CANCELLED", "⚪ Gekündigt"],
        ].map(([k, lbl]) => `<button class="chip ${state.statusFilter === k ? "active" : ""}" data-sfilter="${k}">${lbl}</button>`).join("")}
      </div>

      <div class="chips">
        <button class="chip ${state.categoryFilter === "ALL" ? "active" : ""}" data-cfilter="ALL">Alle Kategorien</button>
        ${Object.values(ContractCategory).map((cat) =>
          `<button class="chip ${state.categoryFilter === cat.name ? "active" : ""}" data-cfilter="${cat.name}">${CAT_EMOJI[cat.name]} ${esc(cat.displayName)}</button>`
        ).join("")}
      </div>

      ${allTags.length ? `
        <div class="chips">
          <button class="chip ${state.tagFilter === "ALL" ? "active" : ""}" data-tfilter="ALL">Alle Tags</button>
          ${allTags.map((t) => `<button class="chip ${state.tagFilter === t ? "active" : ""}" data-tfilter="${esc(t)}">#${esc(t)}</button>`).join("")}
        </div>
      ` : ""}

      ${filtered.length === 0 ? `
        <div class="card empty">
          <div style="font-size:38px;margin-bottom:8px">🧭</div>
          <div style="font-weight:800;font-size:16px;color:var(--text)">Keine Verträge gefunden</div>
          <p style="margin:6px 0 14px">Tippe auf +, um einen Vertrag zu scannen oder aus 48+ deutschen Vorlagen auszuwählen.</p>
          <button class="btn btn-primary" id="btnEmptyAdd">+ Vertrag hinzufügen</button>
        </div>
      ` : `
        <div class="cards-grid">
          ${filtered.map(({ c, dl }) => {
            const cat = ContractCategory[c.category] || ContractCategory.SONSTIGES;
            const cyc = BillingCycle[c.billingCycle] || BillingCycle.MONTHLY;
            const pctInc = latestPriceIncreasePercent(c);
            const cpu = CostCalculator.costPerUseCents(c);
            return `
              <div class="card contract-card" data-open-id="${c.id}">
                <div class="contract-top">
                  <div style="display:flex;gap:11px;min-width:0">
                    <div class="cat-dot" style="background:${cat.color}">${CAT_EMOJI[c.category] || "📄"}</div>
                    <div style="min-width:0">
                      <div class="contract-title">${c.isPinned ? "📌 " : ""}${esc(c.providerName)}</div>
                      <div class="contract-sub">${esc(displayTitle(c))}${c.paymentMethod && c.paymentMethod !== "NONE" ? ` · ${esc(PaymentMethod[c.paymentMethod]?.shortLabel || "")}` : ""}</div>
                    </div>
                  </div>
                  <div class="contract-price">
                    <div class="amt">${CostCalculator.formatEuro(c.amountCents)}</div>
                    <div class="cyc">pro ${esc(cyc.shortLabel)}</div>
                  </div>
                </div>
                <div class="contract-meta">
                  <span class="badge badge-${dl.urgency}">${esc(countdownText(dl, c))}</span>
                  ${c.isTrial ? '<span class="badge badge-TRIAL">Probeabo</span>' : ""}
                  ${pctInc ? `<span class="badge badge-PRICE">+${pctInc} % Preis</span>` : ""}
                  ${cpu ? `<span>${CostCalculator.formatEuro(cpu)}/Nutzung</span>` : ""}
                  ${c.satisfactionRating > 0 ? `<span>${"★".repeat(c.satisfactionRating)}</span>` : ""}
                </div>
                <div class="progress-bar"><div class="progress-fill" style="width:${Math.round(dl.progressFraction * 100)}%;background:${ContractUrgency[dl.urgency]?.color || "var(--primary)"}"></div></div>
              </div>
            `;
          }).join("")}
        </div>
      `}
    </div></div>
    <button class="fab" id="fabAdd" aria-label="Neuer Vertrag">+</button>
  `;
}

function renderCalendar() {
  const today = todayIso();
  const events = DeadlineCalculator.buildCalendarEvents(Store.db.contracts, today);
  const byDate = new Map();
  for (const e of events) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }

  const y = state.calYear, m = state.calMonth;
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const totalDays = daysInMonth(y, m);
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push("<div></div>");
  for (let d = 1; d <= totalDays; d++) {
    const iso = makeIso(y, m, d);
    const evs = byDate.get(iso) || [];
    const cls = ["cal-cell", iso === today ? "today" : "", iso === state.calSelectedIso ? "selected" : ""].join(" ");
    const dots = evs.slice(0, 3).map((e) => {
      const col = e.type === "TRIAL_END" ? "#7C3AED" : e.type === "CONTRACT_END" ? "#64748B" : (ContractUrgency[e.deadlineResult.urgency]?.color || "#0B5D6B");
      return `<span class="cal-dot" style="background:${iso === state.calSelectedIso ? "#fff" : col}"></span>`;
    }).join("");
    cells.push(`<div class="${cls}" data-cal-day="${iso}"><span>${d}</span>${dots ? `<div class="cal-dots">${dots}</div>` : ""}</div>`);
  }

  const selectedEvs = byDate.get(state.calSelectedIso) || [];
  const upcoming = events.filter((e) => e.date >= today).slice(0, 12);

  return `
    <div class="topbar">
      <h1>Fristenkalender</h1>
      <div class="topbar-actions">
        <button class="btn btn-sm" id="calTodayBtn">Heute</button>
      </div>
    </div>
    <div class="scroll"><div class="container">
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
          <button class="btn-icon" id="calPrev">‹</button>
          <div style="font-weight:800;font-size:16px">${MONTHS_DE[m - 1]} ${y}</div>
          <button class="btn-icon" id="calNext">›</button>
        </div>
        <div class="cal-grid">
          ${["Mo","Di","Mi","Do","Fr","Sa","So"].map((w) => `<div class="cal-head">${w}</div>`).join("")}
          ${cells.join("")}
        </div>
      </div>

      <div class="section-title">Termine am ${formatGermanDate(state.calSelectedIso)}</div>
      ${selectedEvs.length === 0
        ? '<div class="card" style="color:var(--text-muted);font-size:13.5px">Keine Fristen an diesem Tag.</div>'
        : selectedEvs.map((e) => `
          <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer" data-open-id="${e.contract.id}">
            <div>
              <div style="font-weight:800">${esc(e.contract.providerName)}</div>
              <div style="font-size:12.5px;color:var(--text-muted)">${esc(e.label)} · ${esc(displayTitle(e.contract))}</div>
            </div>
            <button class="btn btn-sm" data-ics-id="${e.contract.id}">.ics</button>
          </div>
        `).join("")}

      <div class="section-title">Nächste anstehende Termine</div>
      ${upcoming.length === 0
        ? '<div class="card empty">Keine anstehenden Termine.</div>'
        : upcoming.map((e) => `
          <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer" data-open-id="${e.contract.id}">
            <div>
              <div style="font-weight:800">${formatGermanDate(e.date)} · ${esc(e.contract.providerName)}</div>
              <div style="font-size:12.5px;color:var(--text-muted)">${esc(e.label)} · ${CostCalculator.formatEuro(e.contract.amountCents)}</div>
            </div>
            <span class="badge badge-${e.deadlineResult.urgency}">${esc(ContractUrgency[e.deadlineResult.urgency]?.displayName || "")}</span>
          </div>
        `).join("")}
    </div></div>
  `;
}

function renderStatistics() {
  const today = todayIso();
  const visible = Store.db.contracts.filter((c) => !isInTrash(c));
  const active = visible.filter((c) => !isEffectiveCancelled(c));
  const s = Store.db.settings;
  const summary = CostCalculator.summarize(visible, today);
  const health = ContractHealthAnalyzer.analyze(visible, s.monthlyBudgetCents, s.appLockEnabled, s.autoBackupEnabled, today);
  const suggestions = SavingsAdvisor.analyze(visible, s.monthlyBudgetCents, today);
  const totalSavings = SavingsAdvisor.totalPotentialYearlySavingsCents(suggestions);
  const sim = ContractHealthAnalyzer.simulateSavings(visible, state.whatIfExcluded);
  const projection = CostCalculator.monthlyProjection12Months(visible);
  const maxProj = Math.max(1, ...projection.map((p) => p.amountCents));
  const payBreakdown = ContractHealthAnalyzer.paymentMethodBreakdown(visible);

  return `
    <div class="topbar">
      <h1>Analyse & Sparen</h1>
      <div class="topbar-actions">
        <button class="btn btn-sm" id="btnExportPdf">PDF</button>
        <button class="btn btn-sm" id="btnExportCsv">CSV</button>
      </div>
    </div>
    <div class="scroll"><div class="container">
      <div class="card">
        <div class="score-row">
          <div class="score-ring" style="--pct:${health.score}"><span>${health.score}</span></div>
          <div>
            <div style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase">Vertrags-Gesundheit</div>
            <div style="font-size:20px;font-weight:800">${esc(health.gradeLabel)}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">${health.tips.length ? `${health.tips.length} Optimierungshinweis(e)` : "Alles optimal im Griff!"}</div>
          </div>
        </div>
        ${health.tips.map((t) => `
          <div class="row">
            <div><div class="row-title">${esc(t.title)}</div><div class="row-sub">${esc(t.subtitle)}</div></div>
            <span class="badge badge-SOON">-${t.pointsImpact} Pkt</span>
          </div>
        `).join("")}
      </div>

      <div class="section-title">Spar-Assistent (${CostCalculator.formatEuro(totalSavings)}/Jahr möglich)</div>
      ${suggestions.length === 0
        ? '<div class="card" style="color:var(--text-muted);font-size:13.5px">Aktuell keine Spar-Warnungen erkannt.</div>'
        : suggestions.map((sg) => `
          <div class="card" ${sg.contractId ? `style="cursor:pointer" data-open-id="${sg.contractId}"` : ""}>
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
              <div style="font-weight:800">${esc(sg.title)}</div>
              <span class="badge badge-RELAXED">${CostCalculator.formatEuro(sg.potentialYearlySavingsCents)}/J</span>
            </div>
            <div style="font-size:13px;color:var(--text-muted);margin-top:4px">${esc(sg.description)}</div>
          </div>
        `).join("")}

      <div class="section-title">Was-wäre-wenn Spar-Rechner</div>
      <div class="card">
        <div class="grid-3" style="margin-bottom:12px;text-align:center">
          <div style="background:var(--surface-low);padding:10px;border-radius:12px"><div style="font-size:11px;color:var(--text-muted)">Monatlich</div><div style="font-weight:800;color:var(--relaxed)">${CostCalculator.formatEuro(sim.monthlySavingsCents)}</div></div>
          <div style="background:var(--surface-low);padding:10px;border-radius:12px"><div style="font-size:11px;color:var(--text-muted)">1 Jahr</div><div style="font-weight:800;color:var(--relaxed)">${CostCalculator.formatEuro(sim.yearlySavingsCents)}</div></div>
          <div style="background:var(--surface-low);padding:10px;border-radius:12px"><div style="font-size:11px;color:var(--text-muted)">3 Jahre</div><div style="font-weight:800;color:var(--relaxed)">${CostCalculator.formatEuro(sim.threeYearSavingsCents)}</div></div>
        </div>
        <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:8px">Wähle Verträge ab, um dein neues Monatslimit (${CostCalculator.formatEuro(sim.newMonthlyCents)}) zu simulieren:</div>
        <div class="chips" style="flex-wrap:wrap;overflow:visible">
          ${active.map((c) => `
            <button class="chip ${state.whatIfExcluded.has(c.id) ? "active" : ""}" data-whatif="${c.id}">
              ${state.whatIfExcluded.has(c.id) ? "✓ " : ""}${esc(c.providerName)} (${CostCalculator.formatEuro(CostCalculator.monthlyEquivalentCents(c))})
            </button>
          `).join("")}
        </div>
      </div>

      <div class="section-title">12-Monats-Kostenprognose</div>
      <div class="card">
        <div class="bar-chart">
          ${projection.map((p) => {
            const h = Math.max(4, Math.round((p.amountCents / maxProj) * 100));
            return `<div class="bar-col" title="${MONTHS_SHORT[p.month - 1]} ${p.year}: ${CostCalculator.formatEuro(p.amountCents)}">
              <div class="bar-fill" style="height:${h}%"></div>
              <div class="bar-lbl">${MONTHS_SHORT[p.month - 1]}</div>
            </div>`;
          }).join("")}
        </div>
      </div>

      <div class="section-title">Kosten nach Kategorie</div>
      <div class="card">
        ${summary.categoryBreakdown.length === 0 ? '<div style="color:var(--text-muted)">Keine aktiven Verträge.</div>' : summary.categoryBreakdown.map((b) => {
          const cat = ContractCategory[b.category] || ContractCategory.SONSTIGES;
          return `
            <div style="margin-bottom:10px">
              <div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:700;margin-bottom:4px">
                <span>${CAT_EMOJI[b.category]} ${esc(cat.displayName)} (${b.contractCount})</span>
                <span>${CostCalculator.formatEuro(b.monthlyCents)}/Mtl.</span>
              </div>
              <div class="progress-bar"><div class="progress-fill" style="width:${Math.round(b.share * 100)}%;background:${cat.color}"></div></div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="section-title">Kosten nach Zahlungsart</div>
      <div class="card">
        ${payBreakdown.length === 0 ? '<div style="color:var(--text-muted)">Keine aktiven Verträge.</div>' : payBreakdown.map((p) => {
          const pm = PaymentMethod[p.method] || PaymentMethod.NONE;
          return `
            <div class="row">
              <div><div class="row-title">${esc(pm.displayName)}</div><div class="row-sub">${p.count} Vertrag/Verträge · ${Math.round(p.share * 100)} %</div></div>
              <div style="font-weight:800">${CostCalculator.formatEuro(p.monthlyCents)}/Mtl.</div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="section-title">Spar-Meilensteine</div>
      <div class="card">
        ${health.milestones.map((m) => `
          <div style="margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:700">
              <span>${m.unlocked ? "🏆 " : "🎯 "}${esc(m.title)}</span>
              <span>${Math.round(m.progress * 100)} %</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px">${esc(m.subtitle)}</div>
            <div class="progress-bar"><div class="progress-fill" style="width:${Math.round(m.progress * 100)}%;background:${m.unlocked ? "var(--relaxed)" : "var(--primary)"}"></div></div>
          </div>
        `).join("")}
      </div>
    </div></div>
  `;
}

function renderDetail() {
  const c = getContract(state.detailId);
  if (!c) { go("dashboard"); return ""; }
  const today = todayIso();
  const dl = DeadlineCalculator.calculate(c, today);
  const cat = ContractCategory[c.category] || ContractCategory.SONSTIGES;
  const cyc = BillingCycle[c.billingCycle] || BillingCycle.MONTHLY;
  const checklist = c.checklist?.length ? c.checklist : defaultCancellationChecklist();
  const chkPct = Math.round(checklistProgress({ checklist }) * 100);
  const docs = allDocumentPaths(c);

  return `
    <div class="topbar">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="btn-icon" id="btnBack">${ICONS.back}</button>
        <h1>Vertragsdetails</h1>
      </div>
      <div class="topbar-actions">
        <button class="btn-icon" id="btnPinToggle" title="Anpinnen">${c.isPinned ? "📌" : "📍"}</button>
        <button class="btn btn-sm btn-primary" id="btnEditDetail">Bearbeiten</button>
      </div>
    </div>
    <div class="scroll no-nav"><div class="container">
      <div class="hero-3d">
        <div class="hero-label">${CAT_EMOJI[c.category]} ${esc(cat.displayName)} · ${esc(CancellationStatus[c.cancellationStatus]?.shortLabel || "Aktiv")}</div>
        <div class="hero-amount" style="font-size:25px">${esc(c.providerName)}</div>
        <div class="hero-sub">${esc(displayTitle(c))} · ${CostCalculator.formatEuro(c.amountCents)} / ${esc(cyc.shortLabel)} (${CostCalculator.formatEuro(CostCalculator.yearlyEquivalentCents(c))}/Jahr)</div>
        <div class="hero-kpis">
          <div class="hero-kpi"><div class="k">Nächste Frist</div><div class="v">${isEffectiveCancelled(c) ? "-" : formatGermanDate(dl.nextCancellationDeadline)}</div></div>
          <div class="hero-kpi"><div class="k">Vertragsende</div><div class="v">${formatGermanDate(dl.effectiveEndDate)}</div></div>
          <div class="hero-kpi"><div class="k">Status</div><div class="v">${esc(ContractUrgency[dl.urgency]?.displayName || "")}</div></div>
        </div>
      </div>

      <div class="card">
        <div class="field" style="margin-bottom:8px">
          <label>Kündigungsstatus</label>
          <select class="input" id="detailStatusSel">
            ${Object.values(CancellationStatus).map((st) => `<option value="${st.name}" ${c.cancellationStatus === st.name ? "selected" : ""}>${esc(st.displayName)}</option>`).join("")}
          </select>
        </div>
        <div class="grid-2" style="margin-top:10px">
          <button class="btn btn-primary" id="btnOpenLetter">✉️ Kündigungsbrief</button>
          <button class="btn" id="btnExportIcs">📅 Kalender (.ics)</button>
          <button class="btn" id="btnSnooze">⏰ Wiedervorlage</button>
          <button class="btn" id="btnRenew">🔄 Verlängern</button>
          <button class="btn" id="btnDuplicate">📋 Duplizieren</button>
          <button class="btn btn-danger" id="btnMoveTrash">🗑️ Papierkorb</button>
        </div>
      </div>

      <div class="card">
        <div class="row"><div class="row-title">Kündigungsregel</div><div class="row-sub">${esc(DeadlineCalculator.noticeSummary(c))}</div></div>
        <div class="row"><div class="row-title">Startdatum</div><div class="row-sub">${formatGermanDate(c.startDate)} (${c.minimumTermMonths} Mon. Laufzeit)</div></div>
        <div class="row"><div class="row-title">Verlängerung</div><div class="row-sub">${esc(RenewalMode[c.renewalMode]?.displayName || "")}</div></div>
        ${c.customerNumber ? `<div class="row"><div class="row-title">Kunden-/Vertrags-Nr.</div><div class="row-sub">${esc(c.customerNumber)}</div></div>` : ""}
        ${c.paymentMethod !== "NONE" ? `<div class="row"><div class="row-title">Zahlungsart</div><div class="row-sub">${esc(PaymentMethod[c.paymentMethod]?.displayName || "")}${c.accountHint ? ` (${esc(c.accountHint)})` : ""}</div></div>` : ""}
        ${c.cancellationEmail ? `<div class="row"><div class="row-title">Kündigungs-E-Mail</div><div class="row-sub">${esc(c.cancellationEmail)}</div></div>` : ""}
        ${c.snoozeUntil ? `<div class="row"><div class="row-title">Wiedervorlage bis</div><div class="row-sub">${formatGermanDate(c.snoozeUntil)}</div></div>` : ""}
        ${c.notes ? `<div class="row"><div><div class="row-title">Notizen</div><div class="row-sub">${esc(c.notes)}</div></div></div>` : ""}
      </div>

      <div class="section-title">Kündigungs-Checkliste (${chkPct} %)</div>
      <div class="card">
        <div class="progress-bar" style="margin-bottom:10px"><div class="progress-fill" style="width:${chkPct}%"></div></div>
        ${checklist.map((item) => `
          <label class="row" style="cursor:pointer;justify-content:flex-start;gap:10px">
            <input type="checkbox" data-chk="${esc(item.id)}" ${item.done ? "checked" : ""} style="width:18px;height:18px;accent-color:var(--primary)" />
            <span style="${item.done ? "text-decoration:line-through;opacity:0.65" : ""}">${esc(item.label)}</span>
          </label>
        `).join("")}
      </div>

      <div class="section-title">Preishistorie</div>
      <div class="card">
        ${(c.priceHistory || []).length === 0
          ? '<div style="color:var(--text-muted);font-size:13px;margin-bottom:8px">Noch keine Preisänderungen dokumentiert.</div>'
          : [...c.priceHistory].sort((a, b) => b.dateEpochDay - a.dateEpochDay).map((p) => `
            <div class="row">
              <div><div class="row-title">${CostCalculator.formatEuro(p.amountCents)}</div><div class="row-sub">${esc(p.note || "Preisstand")}</div></div>
              <div class="row-sub">${formatGermanDate(new Date(p.dateEpochDay * 86400000).toISOString().slice(0, 10))}</div>
            </div>
          `).join("")}
        <button class="btn btn-sm" id="btnAddPrice" style="margin-top:6px">+ Preisänderung erfassen</button>
      </div>

      <div class="section-title">Dokumente & Scans (${docs.length})</div>
      <div class="card">
        ${docs.length === 0 ? '<div style="color:var(--text-muted);font-size:13px;margin-bottom:8px">Keine Belege angehängt.</div>' : docs.map((p) => `
          <div class="row">
            <div class="row-title">📎 ${esc(p)}</div>
            <button class="btn btn-sm" data-view-doc="${esc(p)}">Ansehen</button>
          </div>
        `).join("")}
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn btn-sm" id="btnDetailScanDoc">📷 Scannen</button>
          <label class="btn btn-sm" style="cursor:pointer">🖼️ Foto anhängen<input type="file" accept="image/*" id="detailFileInput" hidden /></label>
        </div>
      </div>

      ${(c.auditLog || []).length ? `
        <div class="section-title">Verlauf</div>
        <div class="card">
          ${[...c.auditLog].reverse().slice(0, 10).map((a) => `
            <div class="row">
              <div><div class="row-title">${esc(a.action)}</div><div class="row-sub">${esc(a.detail)}</div></div>
              <div class="row-sub">${new Date(a.timestampMillis).toLocaleDateString("de-DE")}</div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div></div>
  `;
}

function renderEdit() {
  const d = state.editDraft || createContract();
  const isEdit = state.editId != null;
  const dupes = d.providerName.trim().length >= 3
    ? SavingsAdvisor.findPotentialDuplicatesFor(d, Store.db.contracts)
    : [];
  const confBadge = (field) => {
    const cf = state.ocrConfidences[field];
    if (!cf || cf === "NONE") return "";
    return `<span class="badge badge-${cf === "HIGH" ? "RELAXED" : "SOON"}" style="margin-left:6px">${esc(OcrConfidence[cf]?.label || "")}</span>`;
  };

  return `
    <div class="topbar">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="btn-icon" id="btnBackEdit">${ICONS.back}</button>
        <h1>${isEdit ? "Vertrag bearbeiten" : "Neuer Vertrag"}</h1>
      </div>
      <button class="btn btn-sm btn-primary" id="btnSaveContract">Speichern</button>
    </div>
    <div class="scroll no-nav"><div class="container">
      <div class="card" style="display:flex;flex-wrap:wrap;gap:8px">
        <button class="btn btn-sm btn-primary" id="btnPickTemplate">⚡ 48+ Anbieter-Vorlagen</button>
        <button class="btn btn-sm" id="btnScanOcr">📷 Dokument scannen (OCR)</button>
        <label class="btn btn-sm" style="cursor:pointer">🖼️ Foto-OCR<input type="file" accept="image/*" id="editPhotoOcr" hidden /></label>
        <button class="btn btn-sm" id="btnPasteOcr">📝 Text analysieren</button>
      </div>

      ${dupes.length ? `
        <div class="card" style="border-color:var(--soon);background:rgba(217,119,6,0.08)">
          <div style="font-weight:800;color:var(--soon)">⚠️ Mögliches Duplikat erkannt</div>
          <div style="font-size:13px">Ein ähnlicher Vertrag bei <strong>${esc(dupes[0].providerName)}</strong> existiert bereits.</div>
        </div>
      ` : ""}

      <form id="contractForm" class="card">
        <div class="field"><label>Anbieter *${confBadge("Anbieter")}</label><input class="input" name="providerName" required value="${esc(d.providerName)}" placeholder="z. B. Telekom, Netflix, Allianz" /></div>
        <div class="field"><label>Tarif / Vertragstitel</label><input class="input" name="contractTitle" value="${esc(d.contractTitle)}" placeholder="z. B. MagentaMobil M" /></div>
        <div class="grid-2">
          <div class="field"><label>Kategorie</label><select class="input" name="category">${Object.values(ContractCategory).map((x) => `<option value="${x.name}" ${d.category === x.name ? "selected" : ""}>${esc(x.displayName)}</option>`).join("")}</select></div>
          <div class="field"><label>Betrag (€)${confBadge("Betrag")}</label><input class="input" name="amountEuro" inputmode="decimal" value="${d.amountCents ? CostCalculator.formatEuroNumber(d.amountCents) : ""}" placeholder="29,95" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Abrechnung</label><select class="input" name="billingCycle">${Object.values(BillingCycle).map((x) => `<option value="${x.name}" ${d.billingCycle === x.name ? "selected" : ""}>${esc(x.displayName)}</option>`).join("")}</select></div>
          <div class="field"><label>Startdatum${confBadge("Startdatum")}</label><input class="input" type="date" name="startDate" value="${esc(d.startDate)}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Mindestlaufzeit (Monate)${confBadge("Laufzeit")}</label><input class="input" type="number" min="0" max="120" name="minimumTermMonths" value="${d.minimumTermMonths}" /></div>
          <div class="field"><label>Kündigungsfrist (Zahl)${confBadge("Kündigungsfrist")}</label><input class="input" type="number" min="0" max="365" name="noticePeriodValue" value="${d.noticePeriodValue}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Frist-Einheit</label><select class="input" name="noticePeriodUnit">${Object.values(NoticePeriodUnit).map((x) => `<option value="${x.name}" ${d.noticePeriodUnit === x.name ? "selected" : ""}>${esc(x.displayName)}</option>`).join("")}</select></div>
          <div class="field"><label>Frist-Bezugspunkt</label><select class="input" name="noticeAnchor">${Object.values(NoticeAnchor).map((x) => `<option value="${x.name}" ${d.noticeAnchor === x.name ? "selected" : ""}>${esc(x.displayName)}</option>`).join("")}</select></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Verlängerung</label><select class="input" name="renewalMode">${Object.values(RenewalMode).map((x) => `<option value="${x.name}" ${d.renewalMode === x.name ? "selected" : ""}>${esc(x.displayName)}</option>`).join("")}</select></div>
          <div class="field"><label>Verlängerung (Monate)</label><input class="input" type="number" min="1" max="60" name="renewalMonths" value="${d.renewalMonths}" /></div>
        </div>

        <div class="row" style="margin:6px 0">
          <div><div class="row-title">Probeabo / Testphase</div><div class="row-sub">Erinnert vor Ablauf der Testphase</div></div>
          <button type="button" class="switch ${d.isTrial ? "on" : ""}" id="swTrial"></button>
        </div>
        ${d.isTrial ? `<div class="field"><label>Probeabo endet am</label><input class="input" type="date" name="trialEndDate" value="${esc(d.trialEndDate || plusDays(todayIso(), 14))}" /></div>` : ""}

        <div class="grid-2">
          <div class="field"><label>Erinnerungsprofil</label><select class="input" name="reminderProfile">${Object.values(ReminderProfile).map((x) => `<option value="${x.name}" ${d.reminderProfile === x.name ? "selected" : ""}>${esc(x.displayName)} (${esc(x.description)})</option>`).join("")}</select></div>
          <div class="field"><label>Zahlungsart</label><select class="input" name="paymentMethod">${Object.values(PaymentMethod).map((x) => `<option value="${x.name}" ${d.paymentMethod === x.name ? "selected" : ""}>${esc(x.displayName)}</option>`).join("")}</select></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Kontohinweis (z. B. IBAN-Ende)</label><input class="input" name="accountHint" value="${esc(d.accountHint)}" placeholder="DE89 ···· 1234" /></div>
          <div class="field"><label>Nutzungen / Monat</label><input class="input" type="number" min="0" max="500" name="monthlyUsageCount" value="${d.monthlyUsageCount}" /></div>
        </div>

        <div class="field">
          <label>Zufriedenheit (1–5 Sterne)</label>
          <div class="stars">
            ${[1,2,3,4,5].map((n) => `<button type="button" class="star-btn ${n <= (d.satisfactionRating || 0) ? "on" : ""}" data-star="${n}">★</button>`).join("")}
          </div>
        </div>

        <div class="grid-2">
          <div class="field"><label>Kunden-/Vertragsnummer${confBadge("Kundennummer")}</label><input class="input" name="customerNumber" value="${esc(d.customerNumber)}" /></div>
          <div class="field"><label>Kündigungs-E-Mail${confBadge("E-Mail")}</label><input class="input" type="email" name="cancellationEmail" value="${esc(d.cancellationEmail)}" /></div>
        </div>
        <div class="field"><label>Kündigungs-URL</label><input class="input" type="url" name="cancellationUrl" value="${esc(d.cancellationUrl)}" placeholder="https://…" /></div>
        <div class="field"><label>Postadresse (für Kündigungsbrief)</label><textarea class="input" name="cancellationAddress" style="min-height:60px">${esc(d.cancellationAddress)}</textarea></div>
        <div class="field"><label>Tags (kommagetrennt)</label><input class="input" name="tags" value="${esc((d.tags || []).join(", "))}" placeholder="Privat, Haushalt, Wichtig" /></div>
        <div class="field"><label>Notizen</label><textarea class="input" name="notes">${esc(d.notes)}</textarea></div>

        <div class="row">
          <div><div class="row-title">Als Sparpotenzial markieren</div></div>
          <button type="button" class="switch ${d.isSavingsCandidate ? "on" : ""}" id="swSavings"></button>
        </div>
        <div class="row">
          <div><div class="row-title">Oben anpinnen</div></div>
          <button type="button" class="switch ${d.isPinned ? "on" : ""}" id="swPinned"></button>
        </div>
      </form>
    </div></div>
  `;
}

function renderVault() {
  const docs = [];
  for (const c of Store.db.contracts.filter((x) => !isInTrash(x))) {
    for (const p of allDocumentPaths(c)) docs.push({ path: p, contract: c });
  }
  return `
    <div class="topbar">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="btn-icon" id="btnBack">${ICONS.back}</button>
        <h1>Dokumenten-Tresor (${docs.length})</h1>
      </div>
    </div>
    <div class="scroll no-nav"><div class="container">
      ${docs.length === 0 ? '<div class="card empty">Noch keine Vertragsscans oder Belege gespeichert.<br/>Öffne einen Vertrag, um Dokumente hinzuzufügen.</div>' : docs.map((d) => `
        <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <div style="font-weight:800">${esc(d.contract.providerName)}</div>
            <div style="font-size:12px;color:var(--text-muted)">📎 ${esc(d.path)}</div>
          </div>
          <button class="btn btn-sm" data-view-doc="${esc(d.path)}">Öffnen</button>
        </div>
      `).join("")}
    </div></div>
  `;
}

function renderTrash() {
  const trashed = Store.db.contracts.filter((c) => isInTrash(c));
  return `
    <div class="topbar">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="btn-icon" id="btnBack">${ICONS.back}</button>
        <h1>Papierkorb (${trashed.length})</h1>
      </div>
      ${trashed.length ? '<button class="btn btn-sm btn-danger" id="btnEmptyTrash">Leeren</button>' : ""}
    </div>
    <div class="scroll no-nav"><div class="container">
      ${trashed.length === 0 ? '<div class="card empty">Der Papierkorb ist leer.</div>' : trashed.map((c) => `
        <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <div style="font-weight:800">${esc(c.providerName)}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">${esc(displayTitle(c))} · ${CostCalculator.formatEuro(c.amountCents)}</div>
          </div>
          <div style="display:flex;gap:6px">
            <button class="btn btn-sm btn-primary" data-restore="${c.id}">Wiederherstellen</button>
            <button class="btn btn-sm btn-danger" data-perm-del="${c.id}">✕</button>
          </div>
        </div>
      `).join("")}
    </div></div>
  `;
}

function renderSettings() {
  const s = Store.db.settings;
  return `
    <div class="topbar"><h1>Einstellungen</h1></div>
    <div class="scroll"><div class="container">
      <div class="section-title">Design & 3D-Look</div>
      <div class="card">
        <div class="row">
          <div class="row-title">Erscheinungsbild</div>
          <select class="input" id="setTheme" style="width:auto">
            ${Object.values(ThemeMode).map((t) => `<option value="${t.name}" ${s.themeMode === t.name ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
          </select>
        </div>
        <div style="padding:10px 0;border-bottom:1px solid var(--border)">
          <div class="row-title">Farbwelt (5 Paletten)</div>
          <div class="swatches">
            ${Object.values(AccentPalette).map((p) => `
              <button class="swatch ${s.accentPalette === p.name ? "active" : ""}" data-palette="${p.name}">
                <span class="swatch-dot" style="background:linear-gradient(135deg,${p.mid},${p.bright})"></span>${esc(p.label)}
              </button>
            `).join("")}
          </div>
        </div>
        <div class="row"><div><div class="row-title">3D-Tiefe & Plastizität</div><div class="row-sub">Lichtkanten und weiche Tiefenschatten</div></div><button class="switch ${s.depth3DEnabled ? "on" : ""}" id="sw3D"></button></div>
        <div class="row"><div><div class="row-title">Hoher Kontrast</div><div class="row-sub">Verstärkte Rahmen & Kontraste (WCAG AA+)</div></div><button class="switch ${s.highContrast ? "on" : ""}" id="swHC"></button></div>
        <div class="row"><div><div class="row-title">Reduzierte Bewegung</div></div><button class="switch ${s.reducedMotion ? "on" : ""}" id="swRM"></button></div>
      </div>

      <div class="section-title">Sicherheit & Datenschutz</div>
      <div class="card">
        <div class="row">
          <div><div class="row-title">App-Sperre (PIN)</div><div class="row-sub">${s.appLockEnabled ? "Aktiv – schützt deine Verträge" : "Deaktiviert"}</div></div>
          <button class="btn btn-sm" id="btnPinSetup">${s.appLockEnabled ? "Verwalten" : "Einrichten"}</button>
        </div>
        ${Store.nativeFeatures.biometry ? `
          <div class="row"><div><div class="row-title">${esc(Store.nativeFeatures.biometry)}</div><div class="row-sub">Schnelles Entsperren per Biometrie</div></div><button class="switch ${s.biometricEnabled ? "on" : ""}" id="swBio"></button></div>
        ` : ""}
        <div class="row"><div><div class="row-title">Sichtschutz im App-Umschalter</div><div class="row-sub">Verdeckt Vertragsdaten im Hintergrund</div></div><button class="switch ${s.privacyScreenEnabled ? "on" : ""}" id="swPrivacy"></button></div>
      </div>

      <div class="section-title">Budget & Erinnerungen</div>
      <div class="card">
        <div class="field">
          <label>Monatliches Fixkosten-Budget (€, 0 = aus)</label>
          <div style="display:flex;gap:8px">
            <input class="input" id="setBudget" inputmode="decimal" value="${s.monthlyBudgetCents ? CostCalculator.formatEuroNumber(s.monthlyBudgetCents) : ""}" placeholder="z. B. 250,00" />
            <button class="btn btn-primary btn-sm" id="btnSaveBudget">Speichern</button>
          </div>
        </div>
        <div class="row"><div><div class="row-title">Lokale Frist-Erinnerungen</div><div class="row-sub">Benachrichtigungen direkt auf dem iPhone/iPad</div></div><button class="switch ${s.notificationsEnabled ? "on" : ""}" id="swNotif"></button></div>
        <div class="row">
          <div class="row-title">Standard-Erinnerungsprofil</div>
          <select class="input" id="setDefProf" style="width:auto">
            ${Object.values(ReminderProfile).map((p) => `<option value="${p.name}" ${s.defaultReminderProfile === p.name ? "selected" : ""}>${esc(p.displayName)}</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="section-title">Absender für Kündigungsbriefe</div>
      <div class="card">
        <div class="field"><label>Vor- & Nachname</label><input class="input" id="spName" value="${esc(s.senderProfile.name)}" /></div>
        <div class="field"><label>Straße & Hausnummer</label><input class="input" id="spStreet" value="${esc(s.senderProfile.street)}" /></div>
        <div class="grid-2">
          <div class="field"><label>PLZ & Ort</label><input class="input" id="spCity" value="${esc(s.senderProfile.city)}" /></div>
          <div class="field"><label>E-Mail</label><input class="input" id="spEmail" type="email" value="${esc(s.senderProfile.email)}" /></div>
        </div>
        <button class="btn btn-primary btn-sm" id="btnSaveSender">Absender speichern</button>
      </div>

      <div class="section-title">Backup, Import & Export</div>
      <div class="card">
        <div class="row"><div><div class="row-title">Wöchentliches Auto-Backup</div><div class="row-sub">${Store.db.autoBackups.length} lokale Sicherung(en) vorhanden</div></div><button class="switch ${s.autoBackupEnabled ? "on" : ""}" id="swAutoBk"></button></div>
        <div class="grid-2" style="margin-top:10px">
          <button class="btn btn-sm btn-primary" id="btnEncExport">🔐 .flenc Backup exportieren</button>
          <label class="btn btn-sm" style="cursor:pointer">🔓 .flenc importieren<input type="file" accept=".flenc,application/octet-stream" id="flencImportInput" hidden /></label>
          <button class="btn btn-sm" id="btnSetCsvExport">📊 CSV exportieren</button>
          <label class="btn btn-sm" style="cursor:pointer">📥 CSV importieren<input type="file" accept=".csv,text/csv" id="csvImportInput" hidden /></label>
          <button class="btn btn-sm" id="btnSetPdfExport">📄 PDF-Übersicht</button>
          <button class="btn btn-sm" id="btnLoadDemo">✨ Beispieldaten laden</button>
        </div>
      </div>

      <div class="card" style="font-size:12.5px;color:var(--text-muted)">
        <div style="font-weight:800;color:var(--text);margin-bottom:4px">Fristenlotse v4.0.0 für iOS & iPadOS</div>
        <div>100 % offline · Kein Konto · Keine Werbung · Kein Tracking.</div>
        <div style="margin-top:4px">Rechtlicher Hinweis: Fristberechnungen und Kündigungsvorlagen basieren auf deinen Eingaben und ersetzen keine Rechtsberatung.</div>
        <div style="margin-top:6px">© 2026 Andrej Uvalic. Alle Rechte vorbehalten.</div>
      </div>
    </div></div>
  `;
}

function renderModal() {
  if (!state.modal) return "";
  const m = state.modal;

  if (m.type === "templates") {
    const list = searchProviderTemplates(m.query || "");
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>Deutsche Anbieter-Vorlagen (${PROVIDER_TEMPLATES.length})</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <input class="input" id="tplSearch" placeholder="Anbieter oder Kategorie suchen…" value="${esc(m.query || "")}" style="margin-bottom:10px" />
        <div style="max-height:58vh;overflow-y:auto">
          ${list.map((t) => `
            <div class="row" style="cursor:pointer" data-apply-tpl="${esc(t.id)}">
              <div>
                <div class="row-title">${CAT_EMOJI[t.category] || "📄"} ${esc(t.providerName)}</div>
                <div class="row-sub">${esc(t.defaultTitle)} · ${CostCalculator.formatEuro(t.defaultAmountCents)}</div>
              </div>
              <span class="btn btn-sm">Übernehmen</span>
            </div>
          `).join("")}
        </div>
      </div></div>
    `;
  }

  if (m.type === "letter") {
    const c = getContract(m.contractId);
    const reason = m.reason || "ORDINARY";
    const text = CancellationLetterGenerator.generatePlainText(c, Store.db.settings.senderProfile, todayIso(), reason);
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>Kündigungsbrief</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <div class="chips">
          ${Object.values(CancellationReason).map((r) => `<button class="chip ${reason === r.name ? "active" : ""}" data-letter-reason="${r.name}">${esc(r.shortLabel)}</button>`).join("")}
        </div>
        <pre class="letter-pre">${esc(text)}</pre>
        <div class="grid-2" style="margin-top:12px">
          <button class="btn btn-primary" id="btnLetterPdf">📄 Als PDF teilen</button>
          <button class="btn" id="btnLetterCopy">📋 Text kopieren</button>
          ${c.cancellationEmail ? `<a class="btn" style="text-decoration:none" href="mailto:${encodeURIComponent(c.cancellationEmail)}?subject=${encodeURIComponent("Kündigung " + c.providerName)}&body=${encodeURIComponent(text)}">✉️ Per E-Mail öffnen</a>` : ""}
        </div>
      </div></div>
    `;
  }

  if (m.type === "snooze") {
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>Wiedervorlage (Snooze)</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <p style="font-size:13.5px;color:var(--text-muted);margin-top:0">Erinnerungen für diesen Vertrag vorübergehend pausieren:</p>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn" data-snooze-days="7">In 7 Tagen erinnern</button>
          <button class="btn" data-snooze-days="14">In 14 Tagen erinnern</button>
          <button class="btn" data-snooze-days="30">In 30 Tagen erinnern</button>
          <button class="btn" data-snooze-days="0">Wiedervorlage aufheben</button>
        </div>
      </div></div>
    `;
  }

  if (m.type === "addPrice") {
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>Preisänderung erfassen</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <div class="field"><label>Neuer Betrag (€)</label><input class="input" id="npAmount" inputmode="decimal" placeholder="z. B. 34,90" /></div>
        <div class="field"><label>Datum</label><input class="input" id="npDate" type="date" value="${todayIso()}" /></div>
        <div class="field"><label>Notiz</label><input class="input" id="npNote" placeholder="z. B. Preiserhöhung ab nächstem Monat" /></div>
        <button class="btn btn-primary btn-block" id="btnConfirmPrice">Speichern</button>
      </div></div>
    `;
  }

  if (m.type === "pasteOcr") {
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>Vertragstext lokal analysieren</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <textarea class="input" id="pasteOcrText" style="min-height:140px" placeholder="Vertragstext oder E-Mail hier einfügen…"></textarea>
        <button class="btn btn-primary btn-block" id="btnRunPasteOcr" style="margin-top:10px">Felder erkennen</button>
      </div></div>
    `;
  }

  if (m.type === "pinSetup") {
    const active = Store.db.settings.appLockEnabled;
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>App-Sperre (PIN)</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <div class="field"><label>Neue PIN (4–6 Ziffern)</label><input class="input" id="newPinInput" type="password" inputmode="numeric" maxlength="6" placeholder="z. B. 2580" /></div>
        <button class="btn btn-primary btn-block" id="btnSavePin">PIN speichern & aktivieren</button>
        ${active ? '<button class="btn btn-danger btn-block" id="btnDisablePin" style="margin-top:8px">App-Sperre deaktivieren</button>' : ""}
      </div></div>
    `;
  }

  if (m.type === "docView") {
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>Dokument</h2><button class="btn-icon" id="modalClose">✕</button></div>
        ${m.url ? `<img src="${m.url}" alt="Vertragsdokument" style="width:100%;border-radius:12px" />` : '<div class="empty">Dokument konnte nicht geladen werden.</div>'}
      </div></div>
    `;
  }

  if (m.type === "passwordPrompt") {
    return `
      <div class="overlay" id="modalBg"><div class="sheet">
        <div class="sheet-head"><h2>${esc(m.title)}</h2><button class="btn-icon" id="modalClose">✕</button></div>
        <div class="field"><label>Passwort (mind. 4 Zeichen)</label><input class="input" id="pwPromptInput" type="password" placeholder="Passwort eingeben…" /></div>
        <button class="btn btn-primary btn-block" id="btnConfirmPw">Weiter</button>
      </div></div>
    `;
  }

  return "";
}

function renderBottomNav() {
  if (!["dashboard", "calendar", "statistics", "settings"].includes(state.route)) return "";
  const tabs = [
    ["dashboard", "Verträge", ICONS.contracts],
    ["calendar", "Kalender", ICONS.calendar],
    ["statistics", "Analyse", ICONS.stats],
    ["settings", "Einstellungen", ICONS.settings],
  ];
  return `
    <nav class="bottom-nav">
      ${tabs.map(([r, lbl, ic]) => `
        <button class="nav-btn ${state.route === r ? "active" : ""}" data-nav="${r}">${ic}<span>${lbl}</span></button>
      `).join("")}
    </nav>
  `;
}

// ==================== Main Render & Event Wiring ====================

function render() {
  applyTheme();
  const root = $("#app");
  if (!Store.db.settings.onboardingCompleted) {
    root.innerHTML = renderOnboarding();
    wireOnboarding();
    return;
  }
  if (state.locked && Store.db.settings.appLockEnabled) {
    root.innerHTML = renderAppLock();
    wireAppLock();
    return;
  }

  let body = "";
  if (state.route === "dashboard") body = renderDashboard();
  else if (state.route === "calendar") body = renderCalendar();
  else if (state.route === "statistics") body = renderStatistics();
  else if (state.route === "settings") body = renderSettings();
  else if (state.route === "detail") body = renderDetail();
  else if (state.route === "edit") body = renderEdit();
  else if (state.route === "vault") body = renderVault();
  else if (state.route === "trash") body = renderTrash();

  root.innerHTML = body + renderBottomNav() + renderModal();
  wireEvents();
}

function wireOnboarding() {
  $("#obNext")?.addEventListener("click", () => { state.onboardingStep++; render(); });
  $("#obStartDemo")?.addEventListener("click", async () => {
    if (Store.db.contracts.length === 0) Store.seedDemoContracts();
    Store.db.settings.onboardingCompleted = true;
    await Store.save();
    await Store.rescheduleNotifications();
    render();
  });
  $("#obStartBlank")?.addEventListener("click", async () => {
    Store.db.settings.onboardingCompleted = true;
    await Store.save();
    render();
  });
}

function wireAppLock() {
  const tryUnlock = async () => {
    const ok = await PinHasher.verify(state.pinInput, Store.db.settings.pinHash);
    if (ok) {
      state.locked = false;
      state.pinInput = "";
      state.pinError = "";
      render();
    } else {
      state.pinError = "Falsche PIN";
      state.pinInput = "";
      render();
    }
  };
  document.querySelectorAll("[data-pin]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const k = btn.dataset.pin;
      if (k === "DEL") { state.pinInput = state.pinInput.slice(0, -1); render(); }
      else if (k === "BIO") {
        if (await Store.authenticateBiometric()) { state.locked = false; state.pinInput = ""; render(); }
      } else if (state.pinInput.length < 6) {
        state.pinInput += k;
        render();
      }
    });
  });
  $("#pinUnlockBtn")?.addEventListener("click", tryUnlock);
}

function collectEditForm() {
  const f = $("#contractForm");
  if (!f) return state.editDraft;
  const fd = new FormData(f);
  const d = { ...state.editDraft };
  d.providerName = String(fd.get("providerName") || "").trim();
  d.contractTitle = String(fd.get("contractTitle") || "").trim();
  d.category = String(fd.get("category") || "SONSTIGES");
  d.amountCents = CostCalculator.parseEuroToCents(fd.get("amountEuro")) ?? 0;
  d.billingCycle = String(fd.get("billingCycle") || "MONTHLY");
  d.startDate = String(fd.get("startDate") || todayIso());
  d.minimumTermMonths = Math.max(0, parseInt(String(fd.get("minimumTermMonths") || "0"), 10) || 0);
  d.noticePeriodValue = Math.max(0, parseInt(String(fd.get("noticePeriodValue") || "0"), 10) || 0);
  d.noticePeriodUnit = String(fd.get("noticePeriodUnit") || "MONTHS");
  d.noticeAnchor = String(fd.get("noticeAnchor") || "END_OF_TERM");
  d.renewalMode = String(fd.get("renewalMode") || "INDEFINITE_MONTHLY");
  d.renewalMonths = Math.max(1, parseInt(String(fd.get("renewalMonths") || "12"), 10) || 12);
  if (d.isTrial) d.trialEndDate = String(fd.get("trialEndDate") || plusDays(todayIso(), 14));
  else d.trialEndDate = null;
  d.reminderProfile = String(fd.get("reminderProfile") || "STANDARD");
  d.paymentMethod = String(fd.get("paymentMethod") || "NONE");
  d.accountHint = String(fd.get("accountHint") || "").trim();
  d.monthlyUsageCount = Math.max(0, parseInt(String(fd.get("monthlyUsageCount") || "0"), 10) || 0);
  d.customerNumber = String(fd.get("customerNumber") || "").trim();
  d.cancellationEmail = String(fd.get("cancellationEmail") || "").trim();
  d.cancellationUrl = String(fd.get("cancellationUrl") || "").trim();
  d.cancellationAddress = String(fd.get("cancellationAddress") || "").trim();
  d.tags = String(fd.get("tags") || "").split(",").map((x) => x.trim()).filter(Boolean);
  d.notes = String(fd.get("notes") || "").trim();
  return d;
}

function applyOcrTextToEdit(rawText, attachmentPath = null) {
  const parsed = GermanContractOcrParser.parse(rawText);
  const d = collectEditForm();
  if (parsed.providerName) d.providerName = parsed.providerName;
  if (parsed.category) d.category = parsed.category;
  if (parsed.amountCents != null) d.amountCents = parsed.amountCents;
  if (parsed.billingCycle) d.billingCycle = parsed.billingCycle;
  if (parsed.startDate) d.startDate = parsed.startDate;
  if (parsed.minimumTermMonths != null) d.minimumTermMonths = parsed.minimumTermMonths;
  if (parsed.noticePeriodValue != null) d.noticePeriodValue = parsed.noticePeriodValue;
  if (parsed.noticePeriodUnit) d.noticePeriodUnit = parsed.noticePeriodUnit;
  if (parsed.noticeAnchor) d.noticeAnchor = parsed.noticeAnchor;
  if (parsed.renewalMode) d.renewalMode = parsed.renewalMode;
  if (parsed.renewalMonths != null) d.renewalMonths = parsed.renewalMonths;
  if (parsed.customerNumber) d.customerNumber = parsed.customerNumber;
  if (parsed.cancellationEmail) d.cancellationEmail = parsed.cancellationEmail;
  if (parsed.cancellationUrl) d.cancellationUrl = parsed.cancellationUrl;
  d.ocrRawText = rawText;
  if (attachmentPath) {
    d.documentImagePath = d.documentImagePath || attachmentPath;
    d.attachments = [...(d.attachments || []), { path: attachmentPath, label: "Scan", mimeType: "image/jpeg", addedAtMillis: Date.now() }];
  }
  state.editDraft = d;
  state.ocrConfidences = parsed.fieldConfidences;
  state.modal = null;
  showToast(`OCR abgeschlossen (${OcrConfidence[parsed.overallConfidence]?.label || ""})`);
  render();
}

function wireEvents() {
  // Bottom nav
  document.querySelectorAll("[data-nav]").forEach((b) =>
    b.addEventListener("click", () => { Store.haptic(); go(b.dataset.nav); })
  );
  // Open contract
  document.querySelectorAll("[data-open-id]").forEach((el) =>
    el.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      go("detail", { detailId: Number(el.dataset.openId) });
    })
  );
  // Back buttons
  $("#btnBack")?.addEventListener("click", () => go("dashboard"));
  $("#btnBackEdit")?.addEventListener("click", () => state.editId ? go("detail", { detailId: state.editId }) : go("dashboard"));

  // Dashboard
  $("#btnVault")?.addEventListener("click", () => go("vault"));
  $("#btnTrash")?.addEventListener("click", () => go("trash"));
  $("#fabAdd")?.addEventListener("click", () => openNewContract());
  $("#btnEmptyAdd")?.addEventListener("click", () => openNewContract());
  $("#searchInput")?.addEventListener("input", (e) => { state.search = e.target.value; render(); const inp = $("#searchInput"); inp?.focus(); inp?.setSelectionRange(inp.value.length, inp.value.length); });
  $("#sortSelect")?.addEventListener("change", (e) => { state.sortBy = e.target.value; render(); });
  document.querySelectorAll("[data-sfilter]").forEach((b) => b.addEventListener("click", () => { state.statusFilter = b.dataset.sfilter; render(); }));
  document.querySelectorAll("[data-cfilter]").forEach((b) => b.addEventListener("click", () => { state.categoryFilter = b.dataset.cfilter; render(); }));
  document.querySelectorAll("[data-tfilter]").forEach((b) => b.addEventListener("click", () => { state.tagFilter = b.dataset.tfilter; render(); }));

  // Calendar
  $("#calPrev")?.addEventListener("click", () => { state.calMonth--; if (state.calMonth < 1) { state.calMonth = 12; state.calYear--; } render(); });
  $("#calNext")?.addEventListener("click", () => { state.calMonth++; if (state.calMonth > 12) { state.calMonth = 1; state.calYear++; } render(); });
  $("#calTodayBtn")?.addEventListener("click", () => { const p = parseIsoDate(todayIso()); state.calYear = p.y; state.calMonth = p.m; state.calSelectedIso = todayIso(); render(); });
  document.querySelectorAll("[data-cal-day]").forEach((el) => el.addEventListener("click", () => { state.calSelectedIso = el.dataset.calDay; render(); }));
  document.querySelectorAll("[data-ics-id]").forEach((b) => b.addEventListener("click", async (e) => {
    e.stopPropagation();
    const c = getContract(b.dataset.icsId);
    if (!c) return;
    await Store.exportAndShareFile(`Frist_${c.providerName.replace(/[^a-zA-Z0-9]/g, "_")}.ics`, IcsCalendarExporter.generateIcsContent(c), "text/calendar", "Fristenlotse Kalendertermin");
  }));

  // Statistics
  document.querySelectorAll("[data-whatif]").forEach((b) => b.addEventListener("click", () => {
    const id = Number(b.dataset.whatif);
    if (state.whatIfExcluded.has(id)) state.whatIfExcluded.delete(id); else state.whatIfExcluded.add(id);
    render();
  }));
  const doExportPdf = async () => {
    const bytes = buildPortfolioOverviewPdf(Store.db.contracts, todayIso());
    await Store.exportAndShareFile(`Fristenlotse_Uebersicht_${todayIso()}.pdf`, bytes, "application/pdf", "Fristenlotse Vertragsübersicht");
    showToast("PDF-Übersicht erstellt");
  };
  const doExportCsv = async () => {
    const csv = CsvExporter.exportContracts(Store.db.contracts, todayIso());
    await Store.exportAndShareFile(`Fristenlotse_Export_${todayIso()}.csv`, csv, "text/csv;charset=utf-8", "Fristenlotse CSV-Export");
    showToast("CSV-Export erstellt");
  };
  $("#btnExportPdf")?.addEventListener("click", doExportPdf);
  $("#btnExportCsv")?.addEventListener("click", doExportCsv);
  $("#btnSetPdfExport")?.addEventListener("click", doExportPdf);
  $("#btnSetCsvExport")?.addEventListener("click", doExportCsv);

  // Detail
  $("#btnEditDetail")?.addEventListener("click", () => openEditContract(state.detailId));
  $("#btnPinToggle")?.addEventListener("click", async () => {
    const c = getContract(state.detailId); if (!c) return;
    c.isPinned = !c.isPinned; c.updatedAtMillis = Date.now();
    await Store.save(); render();
  });
  $("#detailStatusSel")?.addEventListener("change", async (e) => {
    const c = getContract(state.detailId); if (!c) return;
    c.cancellationStatus = e.target.value;
    c.isCancelled = CancellationStatus[c.cancellationStatus]?.isEffectivelyCancelled || false;
    if (c.isCancelled && !c.cancelledAt) c.cancelledAt = todayIso();
    c.auditLog = [...(c.auditLog || []), { timestampMillis: Date.now(), action: "Status geändert", detail: CancellationStatus[c.cancellationStatus]?.displayName || "" }];
    c.updatedAtMillis = Date.now();
    await Store.save(); await Store.rescheduleNotifications(); render();
  });
  $("#btnOpenLetter")?.addEventListener("click", () => { state.modal = { type: "letter", contractId: state.detailId, reason: "ORDINARY" }; render(); });
  $("#btnExportIcs")?.addEventListener("click", async () => {
    const c = getContract(state.detailId); if (!c) return;
    await Store.exportAndShareFile(`Frist_${c.providerName.replace(/[^a-zA-Z0-9]/g, "_")}.ics`, IcsCalendarExporter.generateIcsContent(c), "text/calendar", "Fristenlotse Kalendertermin");
    showToast("Kalendertermin (.ics) exportiert");
  });
  $("#btnSnooze")?.addEventListener("click", () => { state.modal = { type: "snooze", contractId: state.detailId }; render(); });
  $("#btnRenew")?.addEventListener("click", async () => {
    const c = getContract(state.detailId); if (!c) return;
    const updated = DeadlineCalculator.advanceToNextPeriod(c, todayIso());
    Object.assign(c, updated);
    await Store.save(); await Store.rescheduleNotifications();
    showToast("Vertrag in die nächste Laufzeit verlängert");
    render();
  });
  $("#btnDuplicate")?.addEventListener("click", async () => {
    const c = getContract(state.detailId); if (!c) return;
    const copy = structuredClone(c);
    copy.id = Store.nextContractId();
    copy.providerName = `${c.providerName} (Kopie)`;
    copy.createdAtMillis = Date.now(); copy.updatedAtMillis = Date.now();
    Store.db.contracts.push(copy);
    await Store.save();
    showToast("Vertrag dupliziert");
    go("detail", { detailId: copy.id });
  });
  $("#btnMoveTrash")?.addEventListener("click", async () => {
    const c = getContract(state.detailId); if (!c) return;
    c.deletedAtMillis = Date.now();
    state.lastTrashedId = c.id;
    await Store.save(); await Store.rescheduleNotifications();
    go("dashboard");
    showToast(`${c.providerName} in den Papierkorb verschoben`, "Rückgängig", async () => {
      const target = getContract(state.lastTrashedId);
      if (target) { target.deletedAtMillis = null; await Store.save(); await Store.rescheduleNotifications(); render(); }
    });
  });
  document.querySelectorAll("[data-chk]").forEach((cb) => cb.addEventListener("change", async () => {
    const c = getContract(state.detailId); if (!c) return;
    if (!c.checklist || !c.checklist.length) c.checklist = defaultCancellationChecklist();
    const item = c.checklist.find((x) => x.id === cb.dataset.chk);
    if (item) item.done = cb.checked;
    c.updatedAtMillis = Date.now();
    await Store.save(); render();
  }));
  $("#btnAddPrice")?.addEventListener("click", () => { state.modal = { type: "addPrice", contractId: state.detailId }; render(); });
  $("#btnDetailScanDoc")?.addEventListener("click", async () => {
    try {
      const res = await Store.scanDocumentNative();
      const c = getContract(state.detailId);
      if (c && res?.pages?.length) {
        for (const p of res.pages) {
          const fn = await Store.saveAttachment(p, "jpg");
          c.attachments = [...(c.attachments || []), { path: fn, label: "Scan", mimeType: "image/jpeg", addedAtMillis: Date.now() }];
        }
        await Store.save(); showToast(`${res.pages.length} Seite(n) gespeichert`); render();
      }
    } catch { showToast("Dokumentscanner auf diesem Gerät nicht verfügbar"); }
  });
  $("#detailFileInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0]; const c = getContract(state.detailId);
    if (!file || !c) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const fn = await Store.saveAttachment(bytesToBase64(buf), file.name.split(".").pop() || "jpg");
    c.attachments = [...(c.attachments || []), { path: fn, label: file.name, mimeType: file.type || "image/jpeg", addedAtMillis: Date.now() }];
    await Store.save(); showToast("Dokument angehängt"); render();
  });
  document.querySelectorAll("[data-view-doc]").forEach((b) => b.addEventListener("click", async () => {
    const url = await Store.attachmentDataUrl(b.dataset.viewDoc);
    state.modal = { type: "docView", url }; render();
  }));

  // Edit
  $("#btnPickTemplate")?.addEventListener("click", () => { state.editDraft = collectEditForm(); state.modal = { type: "templates", query: "" }; render(); });
  $("#btnPasteOcr")?.addEventListener("click", () => { state.editDraft = collectEditForm(); state.modal = { type: "pasteOcr" }; render(); });
  $("#btnScanOcr")?.addEventListener("click", async () => {
    try {
      const scan = await Store.scanDocumentNative();
      if (!scan?.pages?.length) return;
      const fn = await Store.saveAttachment(scan.pages[0], "jpg");
      const ocr = await Store.recognizeImageNative(scan.pages[0]);
      applyOcrTextToEdit(ocr?.text || "", fn);
    } catch { showToast("Scanner/OCR auf diesem Gerät nicht verfügbar – nutze Foto oder Text"); }
  });
  $("#editPhotoOcr")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const b64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
    const fn = await Store.saveAttachment(b64, "jpg");
    if (isNative) {
      try { const ocr = await Store.recognizeImageNative(b64); applyOcrTextToEdit(ocr?.text || "", fn); return; } catch {}
    }
    const d = collectEditForm();
    d.documentImagePath = d.documentImagePath || fn;
    d.attachments = [...(d.attachments || []), { path: fn, label: file.name, mimeType: file.type || "image/jpeg", addedAtMillis: Date.now() }];
    state.editDraft = d;
    showToast("Foto angehängt"); render();
  });
  $("#swTrial")?.addEventListener("click", () => { state.editDraft = collectEditForm(); state.editDraft.isTrial = !state.editDraft.isTrial; render(); });
  $("#swSavings")?.addEventListener("click", () => { state.editDraft = collectEditForm(); state.editDraft.isSavingsCandidate = !state.editDraft.isSavingsCandidate; render(); });
  $("#swPinned")?.addEventListener("click", () => { state.editDraft = collectEditForm(); state.editDraft.isPinned = !state.editDraft.isPinned; render(); });
  document.querySelectorAll("[data-star]").forEach((b) => b.addEventListener("click", () => {
    state.editDraft = collectEditForm();
    const n = Number(b.dataset.star);
    state.editDraft.satisfactionRating = state.editDraft.satisfactionRating === n ? 0 : n;
    render();
  }));
  $("#btnSaveContract")?.addEventListener("click", async () => {
    const d = collectEditForm();
    if (!d.providerName) { showToast("Bitte einen Anbieter angeben"); return; }
    d.updatedAtMillis = Date.now();
    if (state.editId != null) {
      const existing = getContract(state.editId);
      if (existing) {
        d.auditLog = [...(existing.auditLog || []), { timestampMillis: Date.now(), action: "Bearbeitet", detail: d.providerName }];
        Object.assign(existing, d);
      }
      await Store.save(); await Store.rescheduleNotifications();
      showToast("Vertrag aktualisiert");
      go("detail", { detailId: state.editId });
    } else {
      d.id = Store.nextContractId();
      d.createdAtMillis = Date.now();
      d.checklist = defaultCancellationChecklist();
      d.auditLog = [{ timestampMillis: Date.now(), action: "Erstellt", detail: d.providerName }];
      if (d.amountCents > 0) d.priceHistory = [{ dateEpochDay: toEpochDay(d.startDate), amountCents: d.amountCents, note: "Vertragsstart" }];
      Store.db.contracts.push(d);
      await Store.save(); await Store.rescheduleNotifications();
      showToast("Vertrag gespeichert");
      go("detail", { detailId: d.id });
    }
  });

  // Trash
  document.querySelectorAll("[data-restore]").forEach((b) => b.addEventListener("click", async () => {
    const c = getContract(b.dataset.restore); if (!c) return;
    c.deletedAtMillis = null; await Store.save(); await Store.rescheduleNotifications(); showToast("Wiederhergestellt"); render();
  }));
  document.querySelectorAll("[data-perm-del]").forEach((b) => b.addEventListener("click", async () => {
    Store.db.contracts = Store.db.contracts.filter((c) => c.id !== Number(b.dataset.permDel));
    await Store.save(); showToast("Endgültig gelöscht"); render();
  }));
  $("#btnEmptyTrash")?.addEventListener("click", async () => {
    Store.db.contracts = Store.db.contracts.filter((c) => !isInTrash(c));
    await Store.save(); showToast("Papierkorb geleert"); render();
  });

  // Settings
  const s = Store.db.settings;
  $("#setTheme")?.addEventListener("change", async (e) => { s.themeMode = e.target.value; await Store.save(); render(); });
  document.querySelectorAll("[data-palette]").forEach((b) => b.addEventListener("click", async () => { s.accentPalette = b.dataset.palette; await Store.save(); render(); }));
  $("#sw3D")?.addEventListener("click", async () => { s.depth3DEnabled = !s.depth3DEnabled; await Store.save(); render(); });
  $("#swHC")?.addEventListener("click", async () => { s.highContrast = !s.highContrast; await Store.save(); render(); });
  $("#swRM")?.addEventListener("click", async () => { s.reducedMotion = !s.reducedMotion; await Store.save(); render(); });
  $("#swBio")?.addEventListener("click", async () => { s.biometricEnabled = !s.biometricEnabled; await Store.save(); render(); });
  $("#swPrivacy")?.addEventListener("click", async () => { s.privacyScreenEnabled = !s.privacyScreenEnabled; await Store.setPrivacyScreen(s.appLockEnabled && s.privacyScreenEnabled); await Store.save(); render(); });
  $("#swNotif")?.addEventListener("click", async () => { s.notificationsEnabled = !s.notificationsEnabled; await Store.save(); await Store.rescheduleNotifications(); render(); });
  $("#swAutoBk")?.addEventListener("click", async () => { s.autoBackupEnabled = !s.autoBackupEnabled; await Store.save(); render(); });
  $("#setDefProf")?.addEventListener("change", async (e) => { s.defaultReminderProfile = e.target.value; await Store.save(); render(); });
  $("#btnPinSetup")?.addEventListener("click", () => { state.modal = { type: "pinSetup" }; render(); });
  $("#btnSaveBudget")?.addEventListener("click", async () => {
    const val = $("#setBudget")?.value || "";
    s.monthlyBudgetCents = val.trim() ? (CostCalculator.parseEuroToCents(val) ?? 0) : 0;
    await Store.save(); showToast("Monatsbudget gespeichert"); render();
  });
  $("#btnSaveSender")?.addEventListener("click", async () => {
    s.senderProfile = {
      name: ($("#spName")?.value || "").trim(),
      street: ($("#spStreet")?.value || "").trim(),
      city: ($("#spCity")?.value || "").trim(),
      email: ($("#spEmail")?.value || "").trim(),
    };
    await Store.save(); showToast("Absenderprofil gespeichert");
  });
  $("#btnLoadDemo")?.addEventListener("click", async () => {
    const n = Store.seedDemoContracts();
    await Store.save(); await Store.rescheduleNotifications();
    showToast(`${n} Beispielverträge hinzugefügt`); go("dashboard");
  });
  $("#btnEncExport")?.addEventListener("click", () => {
    state.modal = {
      type: "passwordPrompt",
      title: "Verschlüsseltes Backup (.flenc)",
      onConfirm: async (pw) => {
        const bytes = await Store.buildEncryptedBackupBytes(pw);
        await Store.exportAndShareFile(`Fristenlotse_Backup_${todayIso()}.flenc`, bytes, "application/octet-stream", "Fristenlotse Backup");
        showToast("Verschlüsseltes Backup erstellt");
      },
    };
    render();
  });
  $("#flencImportInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    state.modal = {
      type: "passwordPrompt",
      title: "Backup entschlüsseln (.flenc)",
      onConfirm: async (pw) => {
        const count = await Store.restoreEncryptedBackupBytes(bytes, pw);
        await Store.rescheduleNotifications();
        showToast(`${count} Verträge wiederhergestellt`);
        go("dashboard");
      },
    };
    render();
  });
  $("#csvImportInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const text = await file.text();
    const res = CsvExporter.importContracts(text);
    for (const c of res.contracts) { c.id = Store.nextContractId(); Store.db.contracts.push(c); }
    await Store.save(); await Store.rescheduleNotifications();
    showToast(`${res.contracts.length} Verträge importiert`);
    go("dashboard");
  });

  // Modals
  $("#modalClose")?.addEventListener("click", () => { state.modal = null; render(); });
  $("#modalBg")?.addEventListener("click", (e) => { if (e.target.id === "modalBg") { state.modal = null; render(); } });
  $("#tplSearch")?.addEventListener("input", (e) => { state.modal.query = e.target.value; render(); const inp = $("#tplSearch"); inp?.focus(); inp?.setSelectionRange(inp.value.length, inp.value.length); });
  document.querySelectorAll("[data-apply-tpl]").forEach((el) => el.addEventListener("click", () => {
    const t = PROVIDER_TEMPLATES.find((x) => x.id === el.dataset.applyTpl); if (!t) return;
    state.editDraft = {
      ...state.editDraft,
      providerName: t.providerName,
      contractTitle: t.defaultTitle,
      category: t.category,
      amountCents: t.defaultAmountCents,
      billingCycle: t.defaultBillingCycle,
      minimumTermMonths: t.defaultMinTermMonths,
      noticePeriodValue: t.defaultNoticeValue,
      noticePeriodUnit: t.defaultNoticeUnit,
      noticeAnchor: t.defaultNoticeAnchor,
      renewalMode: t.defaultRenewalMode,
      renewalMonths: t.defaultRenewalMonths,
      cancellationEmail: t.cancellationEmail,
      cancellationUrl: t.cancellationUrl,
      tags: [...t.defaultTags],
    };
    state.modal = null; showToast(`Vorlage „${t.providerName}“ übernommen`); render();
  }));
  document.querySelectorAll("[data-letter-reason]").forEach((b) => b.addEventListener("click", () => { state.modal.reason = b.dataset.letterReason; render(); }));
  $("#btnLetterPdf")?.addEventListener("click", async () => {
    const c = getContract(state.modal.contractId);
    const txt = CancellationLetterGenerator.generatePlainText(c, Store.db.settings.senderProfile, todayIso(), state.modal.reason);
    const pdf = buildCancellationLetterPdf(txt);
    await Store.exportAndShareFile(`Kuendigung_${c.providerName.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`, pdf, "application/pdf", "Kündigungsschreiben");
    showToast("Kündigungs-PDF erstellt");
  });
  $("#btnLetterCopy")?.addEventListener("click", async () => {
    const c = getContract(state.modal.contractId);
    const txt = CancellationLetterGenerator.generatePlainText(c, Store.db.settings.senderProfile, todayIso(), state.modal.reason);
    try { await navigator.clipboard.writeText(txt); showToast("Kündigungstext kopiert"); } catch { showToast("Kopieren fehlgeschlagen"); }
  });
  document.querySelectorAll("[data-snooze-days]").forEach((b) => b.addEventListener("click", async () => {
    const c = getContract(state.modal.contractId); if (!c) return;
    const days = Number(b.dataset.snoozeDays);
    c.snoozeUntil = days > 0 ? plusDays(todayIso(), days) : null;
    await Store.save(); await Store.rescheduleNotifications();
    state.modal = null; showToast(days > 0 ? `Wiedervorlage in ${days} Tagen` : "Wiedervorlage aufgehoben"); render();
  }));
  $("#btnConfirmPrice")?.addEventListener("click", async () => {
    const c = getContract(state.modal.contractId); if (!c) return;
    const cents = CostCalculator.parseEuroToCents($("#npAmount")?.value);
    if (cents == null) { showToast("Ungültiger Betrag"); return; }
    const dt = $("#npDate")?.value || todayIso();
    const note = ($("#npNote")?.value || "").trim();
    c.priceHistory = [...(c.priceHistory || []), { dateEpochDay: toEpochDay(dt), amountCents: cents, note }];
    c.amountCents = cents;
    c.auditLog = [...(c.auditLog || []), { timestampMillis: Date.now(), action: "Preis geändert", detail: CostCalculator.formatEuro(cents) }];
    await Store.save(); state.modal = null; showToast("Preisänderung gespeichert"); render();
  });
  $("#btnRunPasteOcr")?.addEventListener("click", () => {
    const txt = $("#pasteOcrText")?.value || "";
    if (!txt.trim()) { showToast("Bitte Text einfügen"); return; }
    applyOcrTextToEdit(txt);
  });
  $("#btnSavePin")?.addEventListener("click", async () => {
    const pin = ($("#newPinInput")?.value || "").trim();
    if (!/^\d{4,6}$/.test(pin)) { showToast("PIN muss 4–6 Ziffern haben"); return; }
    s.pinHash = await PinHasher.hash(pin);
    s.appLockEnabled = true;
    await Store.setPrivacyScreen(s.privacyScreenEnabled);
    await Store.save(); state.modal = null; showToast("App-Sperre aktiviert"); render();
  });
  $("#btnDisablePin")?.addEventListener("click", async () => {
    s.appLockEnabled = false; s.pinHash = "";
    await Store.setPrivacyScreen(false);
    await Store.save(); state.modal = null; showToast("App-Sperre deaktiviert"); render();
  });
  $("#btnConfirmPw")?.addEventListener("click", async () => {
    const pw = $("#pwPromptInput")?.value || "";
    if (pw.length < 4) { showToast("Mindestens 4 Zeichen"); return; }
    const cb = state.modal?.onConfirm;
    state.modal = null; render();
    try { if (cb) await cb(pw); } catch { showToast("Falsches Passwort oder ungültige Datei"); }
  });
}

// ==================== Bootstrap ====================

async function boot() {
  await Store.init();
  if (Store.db.settings.appLockEnabled && Store.db.settings.pinHash) {
    state.locked = true;
  }
  window.FL = {
    Store,
    state,
    go,
    render,
    applyOcrTextToEdit,
    openNewContract,
    buildPortfolioOverviewPdf,
    buildCancellationLetterPdf,
  };
  render();
}

boot();
