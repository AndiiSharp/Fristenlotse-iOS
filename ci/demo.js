// Fristenlotse v4.0 - Simulator-Selbsttest & Screenshot-Tour
(function () {
  const D = window.DEMO || { mode: "selftest" };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function makeContractImageBase64() {
    const c = document.createElement("canvas"); c.width = 960; c.height = 680;
    const g = c.getContext("2d"); g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#111111";
    const lines = ["Telekom Deutschland GmbH", "Vertragsbestaetigung MagentaMobil M", "Kundennummer: KD-987654321", "Vertragsbeginn: 01.04.2025", "Mindestlaufzeit: 24 Monate", "Kuendigungsfrist: 1 Monat zum Laufzeitende", "Monatspreis: 49,95 EUR", "E-Mail: kundenservice@telekom.de"];
    lines.forEach((line, i) => { g.font = i === 0 ? "bold 38px Helvetica, sans-serif" : "28px Helvetica, sans-serif"; g.fillText(line, 56, 86 + i * 68); });
    return c.toDataURL("image/jpeg", 0.92).split(",")[1];
  }
  async function writeResult(name, obj) {
    const fs = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (fs) await fs.writeFile({ path: name, data: JSON.stringify(obj, null, 2), directory: "DOCUMENTS", encoding: "utf8" });
  }
  async function run() {
    for (let i = 0; i < 80 && !window.FL; i++) await wait(150);
    const FL = window.FL; if (!FL) return;
    const S = FL.Store;
    if (S.db.contracts.length === 0) S.seedDemoContracts();
    S.db.settings.onboardingCompleted = true;
    S.db.settings.monthlyBudgetCents = 25000;
    await S.save();
    FL.go("dashboard");
    await wait(500);
    if (D.mode === "tour") {
      const screen = D.screen || "dashboard";
      if (screen === "detail") FL.go("detail", { detailId: S.db.contracts[0].id });
      else FL.go(screen);
      await wait(700);
      await writeResult("tour_" + screen + ".done", { ok: true, screen });
      return;
    }
    const res = { ok: false, ocr: false, crypto: false, wrongPw: false, attachment: false, pdf: false, demoCount: S.db.contracts.length };
    try {
      const FN = window.Capacitor.Plugins.FristenNative;
      const jpg = makeContractImageBase64();
      const ocr = await FN.recognize({ data: jpg });
      res.ocrText = (ocr && ocr.text) || "";
      res.ocr = /Telekom/i.test(res.ocrText) && /49[.,]95/.test(res.ocrText);
      const plainB64 = btoa("Fristenlotse-iOS-Selftest");
      const sealed = await FN.seal({ password: "test-password-2026", data: plainB64 });
      const rawPrefix = atob(sealed.data).slice(0, 6);
      const opened = await FN.open({ password: "test-password-2026", data: sealed.data });
      res.crypto = rawPrefix === "FLENC3" && opened.data === plainB64;
      res.wrongPw = await FN.open({ password: "falsch", data: sealed.data }).then(() => false, () => true);
      const fn = await S.saveAttachment(jpg, "jpg");
      const back = await S.readAttachment(fn);
      res.attachment = Boolean(back && back.length === jpg.length);
      const pdfBytes = FL.buildPortfolioOverviewPdf(S.db.contracts, "2026-12-24");
      res.pdf = Boolean(pdfBytes && pdfBytes.length > 800 && pdfBytes[0] === 0x25 && pdfBytes[1] === 0x50);
      res.ok = Boolean(res.ocr && res.crypto && res.wrongPw && res.attachment && res.pdf && res.demoCount >= 6);
    } catch (err) {
      res.error = String(err && err.message ? err.message : err);
    }
    await writeResult("selftest.json", res);
  }
  window.addEventListener("DOMContentLoaded", () => { setTimeout(run, 400); });
})();
