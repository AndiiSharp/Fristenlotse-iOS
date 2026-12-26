// Fristenlotse: Kündigungsschreiben und Übersicht als PDF (A4, ohne Abhängigkeiten).
import { CATEGORIES } from "./data.js";
import { date, eur, live, monthly, plan, short, subject, title, totals } from "./fristen.js";

const EXTRA = { 0x20ac: 0x80, 0x201a: 0x82, 0x201e: 0x84, 0x2026: 0x85, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97 };
function str(s) { let o = "("; for (const c of String(s)) { const p = c.codePointAt(0), b = (p >= 0x20 && p <= 0x7e) || (p >= 0xa0 && p <= 0xff) ? p : EXTRA[p] || 0x20; o += b === 0x28 || b === 0x29 || b === 0x5c ? "\\" + String.fromCharCode(b) : b <= 0x7e ? String.fromCharCode(b) : "\\" + b.toString(8).padStart(3, "0"); } return o + ")"; }
/** Zeichenbreiten von Helvetica in Tausendsteln (32 bis 126), Umlaute wie ihr Grundbuchstabe. */
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
export const width = (s, size) => [...String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")].reduce((a, c) => a + (W[c.charCodeAt(0) - 32] ?? 556), 0) * size / 1000;
function wrap(text, size, max) { const out = []; for (const line of String(text).split("\n")) { let cur = ""; for (const w of line.split(/\s+/)) { const n = cur ? cur + " " + w : w; if (cur && width(n, size) > max) { out.push(cur); cur = w; } else cur = n; } out.push(cur); } return out; }
const put = (x, y, s, size = 11, bold = false) => `BT /F${bold ? 2 : 1} ${size} Tf ${x} ${y} Td ${str(s)} Tj ET`;

function build(pages) {
  const obj = [], add = (b) => obj.push(b), F = "<< /Type /Font /Subtype /Type1 /Encoding /WinAnsiEncoding /BaseFont /Helvetica"; add(F + " >>"); add(F + "-Bold >>"); add(""); const kids = [];
  for (const c of pages) { const s = c.join("\n"); add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`); add(`<< /Type /Page /Parent 3 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 1 0 R /F2 2 0 R >> >> /Contents ${obj.length} 0 R >>`); kids.push(obj.length + " 0 R"); }
  obj[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`; add("<< /Type /Catalog /Pages 3 0 R >>");
  let p = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const at = []; obj.forEach((o, i) => { at.push(p.length); p += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = p.length; p += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${obj.length + 1} /Root ${obj.length} 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Uint8Array.from(p, (c) => c.charCodeAt(0) & 255);
}

/** Brief nach üblichem Aufbau: Absender, Empfänger, Datum, Betreff, Text, Platz für die Unterschrift. */
export function letterPdf(c, s, reason, body, now) {
  const pages = []; let l = [], y = 780; const line = (t, o = {}) => { for (const x of wrap(t, o.size || 11, 460)) { if (y < 70) { pages.push(l); l = []; y = 780; } if (x) l.push(put(o.right ? 535 - width(x, o.size || 11) : 71, y, x, o.size || 11, o.bold)); y -= 15.5; } };
  for (const x of [s.senderName, s.senderStreet, s.senderCity, s.senderEmail]) if (x) line(x); y -= 26; line(c.providerName); if (c.cancellationAddress) line(c.cancellationAddress); else if (c.cancellationEmail) line(c.cancellationEmail); y -= 26; line(date(now), { right: true }); y -= 14; line(subject(c, reason), { bold: true }); y -= 14;
  const parts = body.split(/\n{2,}/); parts.forEach((x, i) => { if (i === parts.length - 1 && parts.length > 2) y -= 34; line(x); y -= 8; }); pages.push(l); return build(pages);
}

/** Alle Verträge als Liste, zum Beispiel für den Ordner oder Angehörige. */
export function listPdf(state, now) {
  const list = live(state), t = totals(state, now), pages = []; let l, y; const head = () => { l = [put(50, 790, "Meine Verträge", 18, true), put(50, 772, `Stand ${date(now)}, ${eur(t.month)} im Monat, ${eur(t.year)} im Jahr`, 10)]; y = 738; for (const [x, s] of [[50, "Anbieter und Vertrag"], [250, "Bereich"], [335, "Im Monat"], [405, "Frist"]]) l.push(put(x, y, s, 9.5, true)); y -= 8; l.push(`0.6 w 50 ${y} m 545 ${y} l S`); y -= 16; }; head();
  const cut = (s, size, max) => { while (width(s, size) > max) s = s.slice(0, -2) + "…"; return s; };
  for (const c of list) { if (y < 60) { pages.push(l); head(); } l.push(put(50, y, cut(c.providerName + (c.contractTitle ? ", " + title(c) : ""), 9.5, 190), 9.5), put(250, y, cut(CATEGORIES[c.category][0], 9.5, 80), 9.5), put(335, y, eur(Math.round(monthly(c))), 9.5), put(405, y, cut(short(plan(c, now)), 9.5, 140), 9.5)); if (c.customerNumber) { y -= 12; l.push(put(50, y, "Kundennummer " + c.customerNumber, 8.5)); } y -= 18; }
  pages.push(l); return build(pages);
}
