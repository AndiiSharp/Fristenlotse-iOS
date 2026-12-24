// Fristenlotse v4.0 – Offline-Speicher, Native Bridge, Backup, Teilen & Lokale Benachrichtigungen
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { StatusBar, Style } from "@capacitor/status-bar";
import { zipSync, unzipSync } from "fflate";
import {
  ReminderProfile,
  createContract,
  defaultCancellationChecklist,
  defaultSettings,
  isEffectiveCancelled,
  isInTrash,
  todayIso,
} from "./models.js";
import {
  BackupCodec,
  DeadlineCalculator,
  EncryptedBackupCrypto,
  minusDays,
  plusDays,
  toEpochDay,
} from "./domain.js";

export const FristenNative = registerPlugin("FristenNative");
export const isNative = Capacitor.isNativePlatform();

const DB_KEY = "fristenlotse_db_v4";
const DB_FILE = "fristenlotse-db.json";
const DOCS_DIR = "fristenlotse-docs";
const AUTOBACKUP_DIR = "fristenlotse-autobackups";

export function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const Store = {
  db: {
    version: 4,
    nextId: 1,
    contracts: [],
    settings: defaultSettings(),
    autoBackups: [],
  },
  nativeFeatures: { documents: false, biometry: "" },

  async init() {
    let loaded = null;
    if (isNative) {
      try {
        const res = await Filesystem.readFile({ path: DB_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
        loaded = JSON.parse(res.data);
      } catch {}
    }
    if (!loaded) {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch {}
    }
    if (loaded) {
      this.db.nextId = loaded.nextId || 1;
      this.db.contracts = Array.isArray(loaded.contracts) ? loaded.contracts : [];
      this.db.settings = { ...defaultSettings(), ...(loaded.settings || {}) };
      this.db.autoBackups = Array.isArray(loaded.autoBackups) ? loaded.autoBackups : [];
    }
    if (isNative) {
      try {
        this.nativeFeatures = await FristenNative.features();
      } catch {}
      try {
        await FristenNative.setPrivacy({ on: Boolean(this.db.settings.appLockEnabled && this.db.settings.privacyScreenEnabled) });
      } catch {}
    }
    await this.maybeRunAutoBackup();
    return this.db;
  },

  async save() {
    const raw = JSON.stringify(this.db);
    try { localStorage.setItem(DB_KEY, raw); } catch {}
    if (isNative) {
      try {
        await Filesystem.writeFile({ path: DB_FILE, data: raw, directory: Directory.Data, encoding: Encoding.UTF8 });
      } catch {}
    }
  },

  nextContractId() {
    const maxExisting = this.db.contracts.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
    this.db.nextId = Math.max(this.db.nextId, maxExisting + 1);
    return this.db.nextId++;
  },

  async haptic(style = "light") {
    if (!isNative) return;
    try {
      await Haptics.impact({ style: style === "medium" ? ImpactStyle.Medium : ImpactStyle.Light });
    } catch {}
  },

  async updateStatusBar(isDark) {
    if (!isNative) return;
    try {
      await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    } catch {}
  },

  async setPrivacyScreen(on) {
    if (!isNative) return;
    try {
      await FristenNative.setPrivacy({ on: Boolean(on) });
    } catch {}
  },

  async authenticateBiometric(reason = "Fristenlotse entsperren") {
    if (!isNative) return false;
    try {
      const res = await FristenNative.authenticate({ reason });
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async scanDocumentNative() {
    if (!isNative) throw new Error("unavailable");
    return FristenNative.scanDocument();
  },

  async recognizeImageNative(base64Jpeg) {
    if (!isNative) throw new Error("unavailable");
    return FristenNative.recognize({ data: base64Jpeg });
  },

  // Attachments stored locally in Directory.Data/fristenlotse-docs (or localStorage fallback in browser)
  async saveAttachment(base64Data, ext = "jpg") {
    const fileName = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    if (isNative) {
      await Filesystem.mkdir({ path: DOCS_DIR, directory: Directory.Data, recursive: true }).catch(() => {});
      await Filesystem.writeFile({ path: `${DOCS_DIR}/${fileName}`, data: base64Data, directory: Directory.Data });
    } else {
      try { localStorage.setItem(`fl_doc_${fileName}`, base64Data); } catch {}
    }
    return fileName;
  },

  async readAttachment(fileName) {
    if (!fileName) return null;
    if (isNative) {
      try {
        const res = await Filesystem.readFile({ path: `${DOCS_DIR}/${fileName}`, directory: Directory.Data });
        return res.data;
      } catch {
        return null;
      }
    }
    return localStorage.getItem(`fl_doc_${fileName}`);
  },

  async attachmentDataUrl(fileName, mimeType = "image/jpeg") {
    const b64 = await this.readAttachment(fileName);
    return b64 ? `data:${mimeType};base64,${b64}` : null;
  },

  // Export & Share file (PDF, CSV, ICS, .flenc, .zip)
  async exportAndShareFile(fileName, bytesOrText, mimeType = "application/octet-stream", title = "Fristenlotse Export") {
    const bytes = typeof bytesOrText === "string" ? new TextEncoder().encode(bytesOrText) : bytesOrText;
    if (isNative) {
      const b64 = bytesToBase64(bytes);
      const written = await Filesystem.writeFile({
        path: `exports/${fileName}`,
        data: b64,
        directory: Directory.Cache,
        recursive: true,
      });
      await Share.share({ title, url: written.uri, dialogTitle: title });
      return true;
    } else {
      const blob = new Blob([bytes], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    }
  },

  // Encrypted .flenc backup (ZIP of backup.json + docs -> AES-256-GCM FLENC3)
  async buildEncryptedBackupBytes(password) {
    const jsonStr = BackupCodec.encodeBackupJson(this.db.contracts);
    const files = { "backup.json": new TextEncoder().encode(jsonStr) };
    const seen = new Set();
    for (const c of this.db.contracts) {
      if (isInTrash(c)) continue;
      const paths = [c.documentImagePath, ...(c.attachments || []).map((a) => a.path)].filter(Boolean);
      for (const p of paths) {
        if (seen.has(p)) continue;
        seen.add(p);
        const b64 = await this.readAttachment(p);
        if (b64) files[`docs/${p}`] = base64ToBytes(b64);
      }
    }
    const zipBytes = zipSync(files, { level: 6 });
    if (isNative) {
      const sealed = await FristenNative.seal({ password, data: bytesToBase64(zipBytes) });
      return base64ToBytes(sealed.data);
    }
    return EncryptedBackupCrypto.encrypt(zipBytes, password);
  },

  async restoreEncryptedBackupBytes(encryptedBytes, password) {
    let zipBytes;
    if (isNative) {
      const opened = await FristenNative.open({ password, data: bytesToBase64(encryptedBytes) });
      zipBytes = base64ToBytes(opened.data);
    } else {
      zipBytes = await EncryptedBackupCrypto.decrypt(encryptedBytes, password);
    }
    const unzipped = unzipSync(zipBytes);
    const jsonBytes = unzipped["backup.json"];
    if (!jsonBytes) throw new Error("backup.json fehlt im Archiv.");
    const resolvedDocPaths = {};
    for (const [entryName, data] of Object.entries(unzipped)) {
      if (entryName.startsWith("docs/") && data.length > 0) {
        const origName = entryName.slice(5);
        const ext = origName.split(".").pop() || "jpg";
        resolvedDocPaths[origName] = await this.saveAttachment(bytesToBase64(data), ext);
      }
    }
    const jsonStr = new TextDecoder().decode(jsonBytes);
    const imported = BackupCodec.decodeBackupJson(jsonStr, resolvedDocPaths);
    for (const c of imported) {
      c.id = this.nextContractId();
      this.db.contracts.push(c);
    }
    await this.save();
    return imported.length;
  },

  // Weekly Auto-Backup (max 5 kept locally)
  async maybeRunAutoBackup(force = false) {
    if (!this.db.settings.autoBackupEnabled && !force) return;
    if (this.db.contracts.length === 0 && !force) return;
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    if (!force && now - (this.db.settings.lastAutoBackupMillis || 0) < weekMs) return;

    const jsonStr = BackupCodec.encodeBackupJson(this.db.contracts, now);
    const fileName = `autobackup_${todayIso()}_${now}.json`;
    if (isNative) {
      try {
        await Filesystem.mkdir({ path: AUTOBACKUP_DIR, directory: Directory.Data, recursive: true }).catch(() => {});
        await Filesystem.writeFile({ path: `${AUTOBACKUP_DIR}/${fileName}`, data: jsonStr, directory: Directory.Data, encoding: Encoding.UTF8 });
      } catch {}
    } else {
      try { localStorage.setItem(`fl_ab_${fileName}`, jsonStr); } catch {}
    }
    this.db.autoBackups = [
      { fileName, lastModifiedMillis: now, sizeBytes: jsonStr.length },
      ...(this.db.autoBackups || []),
    ].slice(0, 5);
    this.db.settings.lastAutoBackupMillis = now;
    await this.save();
  },

  // Schedule local notifications for all active contracts
  async rescheduleNotifications() {
    if (!isNative) return;
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      }
      if (!this.db.settings.notificationsEnabled) return;
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== "granted") {
        const req = await LocalNotifications.requestPermissions();
        if (req.display !== "granted") return;
      }
      const today = todayIso();
      const toSchedule = [];
      let nid = 1000;
      for (const c of this.db.contracts) {
        if (isInTrash(c) || isEffectiveCancelled(c)) continue;
        if (c.snoozeUntil && c.snoozeUntil >= today) continue;
        const prof = ReminderProfile[c.reminderProfile] || ReminderProfile.STANDARD;
        const daysList = prof.defaultDays.length ? prof.defaultDays : (c.reminderProfile === "MUTED" ? [] : this.db.settings.reminderDays);
        const dl = DeadlineCalculator.calculate(c, today);
        for (const dBefore of daysList) {
          const triggerIso = minusDays(dl.nextCancellationDeadline, dBefore);
          if (triggerIso < today) continue;
          const [y, m, d] = triggerIso.split("-").map(Number);
          const at = new Date(y, m - 1, d, 9, 0, 0);
          if (at.getTime() <= Date.now()) continue;
          toSchedule.push({
            id: nid++,
            title: `Fristenlotse: ${c.providerName}`,
            body: dBefore === 0
              ? `Heute endet die Kündigungsfrist für ${c.providerName}!`
              : `Noch ${dBefore} Tag${dBefore === 1 ? "" : "e"} bis zur Kündigungsfrist (${DeadlineCalculator.formatDate(dl.nextCancellationDeadline)}).`,
            schedule: { at },
            extra: { contractId: c.id },
          });
          if (toSchedule.length >= 60) break; // iOS 64 local notification limit
        }
        if (toSchedule.length >= 60) break;
      }
      if (toSchedule.length) {
        await LocalNotifications.schedule({ notifications: toSchedule });
      }
    } catch {}
  },

  seedDemoContracts() {
    const t = todayIso();
    const demo = [
      createContract({
        id: this.nextContractId(),
        providerName: "Telekom Deutschland",
        contractTitle: "MagentaMobil M 5G",
        category: "MOBILFUNK",
        amountCents: 4995,
        billingCycle: "MONTHLY",
        startDate: minusDays(t, 700),
        minimumTermMonths: 24,
        noticePeriodValue: 1,
        noticePeriodUnit: "MONTHS",
        noticeAnchor: "END_OF_TERM",
        renewalMode: "INDEFINITE_MONTHLY",
        customerNumber: "KD-84920144",
        cancellationEmail: "kundenservice@telekom.de",
        paymentMethod: "SEPA_LASTSCHRIFT",
        accountHint: "DE89 ···· 4821",
        satisfactionRating: 4,
        isPinned: true,
        tags: ["Mobilfunk", "Privat"],
        checklist: defaultCancellationChecklist(),
        auditLog: [{ timestampMillis: Date.now(), action: "Erstellt", detail: "Demo-Vertrag" }],
      }),
      createContract({
        id: this.nextContractId(),
        providerName: "Audible",
        contractTitle: "Hörbuch-Probeabo",
        category: "STREAMING",
        amountCents: 995,
        billingCycle: "MONTHLY",
        startDate: minusDays(t, 25),
        minimumTermMonths: 0,
        isTrial: true,
        trialEndDate: plusDays(t, 5),
        reminderProfile: "TRIAL",
        paymentMethod: "PAYPAL",
        satisfactionRating: 3,
        tags: ["Probeabo", "Medien"],
      }),
      createContract({
        id: this.nextContractId(),
        providerName: "HUK-COBURG",
        contractTitle: "Kfz-Vollkasko",
        category: "VERSICHERUNG",
        amountCents: 54000,
        billingCycle: "YEARLY",
        startDate: "2025-01-01",
        minimumTermMonths: 12,
        noticePeriodValue: 1,
        noticePeriodUnit: "MONTHS",
        noticeAnchor: "END_OF_YEAR",
        renewalMode: "FIXED_EXTENSION",
        renewalMonths: 12,
        customerNumber: "POL-552198",
        cancellationEmail: "info@huk-coburg.de",
        paymentMethod: "SEPA_LASTSCHRIFT",
        satisfactionRating: 5,
        tags: ["Auto", "Wichtig"],
      }),
      createContract({
        id: this.nextContractId(),
        providerName: "McFIT",
        contractTitle: "Classic Mitgliedschaft",
        category: "FITNESS",
        amountCents: 2990,
        billingCycle: "MONTHLY",
        startDate: minusDays(t, 310),
        minimumTermMonths: 12,
        noticePeriodValue: 1,
        noticePeriodUnit: "MONTHS",
        noticeAnchor: "END_OF_TERM",
        monthlyUsageCount: 2,
        isSavingsCandidate: true,
        paymentMethod: "SEPA_LASTSCHRIFT",
        satisfactionRating: 2,
        tags: ["Fitness", "Prüfen"],
        priceHistory: [
          { dateEpochDay: toEpochDay(minusDays(t, 310)), amountCents: 2490, note: "Vertragsstart" },
          { dateEpochDay: toEpochDay(minusDays(t, 45)), amountCents: 2990, note: "Preisanpassung" },
        ],
      }),
      createContract({
        id: this.nextContractId(),
        providerName: "Netflix",
        contractTitle: "Standard-Abo",
        category: "STREAMING",
        amountCents: 1399,
        billingCycle: "MONTHLY",
        startDate: minusDays(t, 400),
        minimumTermMonths: 0,
        noticePeriodValue: 0,
        noticePeriodUnit: "DAYS",
        noticeAnchor: "ANYTIME",
        paymentMethod: "KREDITKARTE",
        satisfactionRating: 4,
        monthlyUsageCount: 12,
        tags: ["Streaming"],
      }),
      createContract({
        id: this.nextContractId(),
        providerName: "Vattenfall",
        contractTitle: "Natur12 Strom",
        category: "STROM_GAS",
        amountCents: 9800,
        billingCycle: "MONTHLY",
        startDate: minusDays(t, 330),
        minimumTermMonths: 12,
        noticePeriodValue: 1,
        noticePeriodUnit: "MONTHS",
        noticeAnchor: "END_OF_TERM",
        paymentMethod: "SEPA_LASTSCHRIFT",
        satisfactionRating: 4,
        tags: ["Haushalt", "Energie"],
      }),
      createContract({
        id: this.nextContractId(),
        providerName: "DER SPIEGEL",
        contractTitle: "SPIEGEL+ Digital",
        category: "ZEITUNG_MAGAZIN",
        amountCents: 1999,
        billingCycle: "MONTHLY",
        startDate: minusDays(t, 200),
        isCancelled: true,
        cancellationStatus: "CONFIRMED",
        cancelledAt: minusDays(t, 10),
        paymentMethod: "PAYPAL",
        tags: ["Medien"],
      }),
    ];
    this.db.contracts.push(...demo);
    return demo.length;
  },
};
