// Fristenlotse v4.0 – Reiner Offline-PDF-Generator (A4, WinAnsiEncoding mit Umlauten & €)
import { BillingCycle, CancellationStatus, ContractCategory, isEffectiveCancelled, isInTrash } from "./models.js";
import { CostCalculator, DeadlineCalculator, formatGermanDate } from "./domain.js";

// WinAnsiEncoding map for common German & typography chars above 0x7F
const WINANSI_MAP = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
};

function encodeWinAnsiPdfString(str) {
  let out = "(";
  for (let i = 0; i < str.length; i++) {
    const cp = str.charCodeAt(i);
    let b;
    if (cp >= 0x20 && cp <= 0x7e) b = cp;
    else if (cp >= 0xa0 && cp <= 0xff) b = cp;
    else if (WINANSI_MAP[cp]) b = WINANSI_MAP[cp];
    else b = 0x20;
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      out += "\\" + String.fromCharCode(b);
    } else if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    } else {
      out += "\\" + b.toString(8).padStart(3, "0");
    }
  }
  return out + ")";
}

function wrapLine(text, maxChars) {
  if (!text) return [""];
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function assemblePdf(pagesCommands) {
  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };

  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const pageIds = [];
  const pagesPlaceholderIdx = objects.length;
  objects.push(""); // placeholder for /Pages
  const pagesId = pagesPlaceholderIdx + 1;

  for (const cmds of pagesCommands) {
    const stream = cmds.join("\n");
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesPlaceholderIdx] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return bytes;
}

export function buildCancellationLetterPdf(letterText) {
  const pages = [];
  let cmds = [];
  let y = 785;

  const pushHeader = () => {
    cmds = [
      "0.043 0.365 0.420 rg",
      "50 806 495 3 re f",
      "0 0 0 rg",
    ];
    y = 782;
  };
  pushHeader();

  for (const rawLine of String(letterText || "").split("\n")) {
    const isSubject = rawLine.startsWith("Betreff:");
    const wrapped = wrapLine(rawLine, isSubject ? 74 : 84);
    for (const line of wrapped) {
      if (y < 60) {
        pages.push(cmds);
        pushHeader();
      }
      if (line) {
        const font = isSubject ? "/F2" : "/F1";
        const size = isSubject ? 11.5 : 10.5;
        cmds.push(`BT ${font} ${size} Tf 50 ${y} Td ${encodeWinAnsiPdfString(line)} Tj ET`);
      }
      y -= isSubject ? 17 : 15;
    }
  }
  cmds.push("0.45 0.48 0.50 rg");
  cmds.push(`BT /F1 8 Tf 50 32 Td ${encodeWinAnsiPdfString("Erstellt mit Fristenlotse (100 % offline) – Hinweis: Ersetzt keine Rechtsberatung.")} Tj ET`);
  pages.push(cmds);
  return assemblePdf(pages);
}

export function buildPortfolioOverviewPdf(contracts, today) {
  const visible = contracts.filter((c) => !isInTrash(c));
  const summary = CostCalculator.summarize(visible, today);
  const pages = [];
  let cmds = [];
  let y = 770;

  const startPage = (pageNum) => {
    cmds = [
      "0.051 0.118 0.227 rg",
      "0 786 595 56 re f",
      "1 1 1 rg",
      `BT /F2 16 Tf 42 810 Td ${encodeWinAnsiPdfString("Fristenlotse – Vertragsübersicht")} Tj ET`,
      `BT /F1 9.5 Tf 42 795 Td ${encodeWinAnsiPdfString(`Stand: ${formatGermanDate(today)}  |  Seite ${pageNum}  |  100 % Offline-Export`)} Tj ET`,
      "0 0 0 rg",
    ];
    y = 758;
  };

  let pageNum = 1;
  startPage(pageNum);

  // KPI summary block
  cmds.push("0.94 0.96 0.97 rg 42 706 511 46 re f 0 0 0 rg");
  cmds.push(`BT /F2 10.5 Tf 54 734 Td ${encodeWinAnsiPdfString(`Aktive Verträge: ${summary.activeCount}   |   Gekündigt: ${summary.cancelledCount}   |   Fällig ≤30 Tage: ${summary.dueWithin30DaysCount}`)} Tj ET`);
  cmds.push(`BT /F1 10 Tf 54 716 Td ${encodeWinAnsiPdfString(`Monatlich: ${CostCalculator.formatEuro(summary.totalMonthlyCents)}   |   Jährlich: ${CostCalculator.formatEuro(summary.totalYearlyCents)}   |   Sparpotenzial: ${CostCalculator.formatEuro(summary.savingsYearlyCents)}/Jahr`)} Tj ET`);
  y = 684;

  // Table header
  const drawTableHeader = () => {
    cmds.push("0.043 0.365 0.420 rg 42 " + (y - 4) + " 511 18 re f 1 1 1 rg");
    cmds.push(`BT /F2 9 Tf 48 ${y + 2} Td ${encodeWinAnsiPdfString("Anbieter / Tarif")} Tj ET`);
    cmds.push(`BT /F2 9 Tf 230 ${y + 2} Td ${encodeWinAnsiPdfString("Kategorie")} Tj ET`);
    cmds.push(`BT /F2 9 Tf 335 ${y + 2} Td ${encodeWinAnsiPdfString("Kosten/Mtl.")} Tj ET`);
    cmds.push(`BT /F2 9 Tf 415 ${y + 2} Td ${encodeWinAnsiPdfString("Nächste Frist")} Tj ET`);
    cmds.push(`BT /F2 9 Tf 490 ${y + 2} Td ${encodeWinAnsiPdfString("Status")} Tj ET`);
    cmds.push("0 0 0 rg");
    y -= 20;
  };
  drawTableHeader();

  for (const c of visible) {
    if (y < 62) {
      pages.push(cmds);
      pageNum++;
      startPage(pageNum);
      drawTableHeader();
    }
    const dl = DeadlineCalculator.calculate(c, today);
    const title = (c.providerName + (c.contractTitle ? " – " + c.contractTitle : "")).slice(0, 34);
    const cat = (ContractCategory[c.category]?.displayName || "Sonstiges").slice(0, 18);
    const cost = CostCalculator.formatEuro(CostCalculator.monthlyEquivalentCents(c));
    const frist = isEffectiveCancelled(c) ? "-" : formatGermanDate(dl.nextCancellationDeadline);
    const st = CancellationStatus[c.cancellationStatus]?.shortLabel || "Aktiv";

    cmds.push(`BT /F1 8.8 Tf 48 ${y} Td ${encodeWinAnsiPdfString(title)} Tj ET`);
    cmds.push(`BT /F1 8.5 Tf 230 ${y} Td ${encodeWinAnsiPdfString(cat)} Tj ET`);
    cmds.push(`BT /F1 8.5 Tf 335 ${y} Td ${encodeWinAnsiPdfString(cost)} Tj ET`);
    cmds.push(`BT /F1 8.5 Tf 415 ${y} Td ${encodeWinAnsiPdfString(frist)} Tj ET`);
    cmds.push(`BT /F1 8.5 Tf 490 ${y} Td ${encodeWinAnsiPdfString(st)} Tj ET`);
    cmds.push(`0.86 0.89 0.90 RG 0.5 w 42 ${y - 5} m 553 ${y - 5} l S 0 0 0 RG`);
    y -= 18;
  }

  cmds.push("0.45 0.48 0.50 rg");
  cmds.push(`BT /F1 8 Tf 42 30 Td ${encodeWinAnsiPdfString("© 2026 Andrej Uvalic – Fristenlotse v4.0 (100 % offline). Fristangaben ohne Rechtsberatung.")} Tj ET`);
  pages.push(cmds);
  return assemblePdf(pages);
}
