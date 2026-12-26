// Fristenlotse iOS: Oberfläche und Ablauf (Vanilla JS).
import { unzipSync, zipSync } from "fflate";
import { ANCHORS, CATEGORIES, CHECKLIST, CYCLES, ICONS, PAYMENTS, PROFILES, PROVIDERS, REASONS, RENEWALS, STATES, UNITS } from "./data.js";
import { DEFAULTS, FOLDER, alerts, before, calendar, cents, clock, confirm, count, date, dayOf, dayOfMonth, dayShort, decrypt, encrypt, endFor, eur, euro, events, explain, fileName, firstOf, fix, foundIn, fromBase64, fromIso, hashPin, inDays, isGone, isKept, isSealed, iso, letter, live, log, make, monthName, monthOf, monthYear, monthly, noon, payload, payments, perUse, plan, readContract, readPayload, readTable, reasonFor, revive, rise, rule, send as sendOff, sentDay, setPrice, short, span, subject, table, title, toBase64, today, totals, upcoming, urgency, verifyPin, waiting, weekday, yearly } from "./fristen.js";
import { letterPdf, listPdf } from "./pdf.js";
import { clearState, exampleState, loadState, saveState, savedRaw } from "./store.js";
import { icon, notify, theme } from "./kit.js";

const VERSION = "2.0.0";
const WEB = "https://andiisharp.github.io/Fristenlotse-iOS/";
const Cap = window.Capacitor?.Plugins || {};
const Native = Cap.FristenNative;

let state = loadState();
let tab = 0, page = "", more = 6;
let locked = Boolean(state.settings.pinHash);
let biometry = "", documents = false, setup = false;

// ---------- Helfer ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ico = (n) => (ICONS[n] ? '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + "</svg>" : icon(n));
const val = (id) => (document.getElementById(id)?.value ?? "").trim();
const T = () => today();
const toast = (msg, undo) => notify(msg, undo);
function haptic(style = "LIGHT") { try { Cap.Haptics?.impact({ style }); } catch {} }
/** Speichert, meldet und zeichnet neu. Mit undoable lässt sich der Schritt auf den zuletzt gespeicherten Stand zurücknehmen. */
function changed(msg, undoable = false) {
  const before = undoable ? savedRaw() : null;
  saveState(state); if (undoable) haptic();
  if (msg) toast(msg, before ? () => { state = JSON.parse(before); changed("Rückgängig gemacht."); } : undefined);
  render(); remind();
}
/** Name, Akzent hell, Akzent dunkel, Grund hell, Grund dunkel, Karte dunkel. */
const THEMES = { pflaume: ["Pflaume", "#74309a", "#d3a6f2", "#f4f1f6", "#110e14", "#1d1922"], blau: ["Blau", "#1b5fa8", "#8bbef5", "#eef1f6", "#0d1117", "#181d25"], gruen: ["Grün", "#1f7048", "#86d6ac", "#eef3ef", "#0c110e", "#17201b"], rost: ["Rost", "#a5401a", "#ffae8c", "#f6f1ee", "#130f0d", "#211a17"], graphit: ["Graphit", "#3f444c", "#c4cad3", "#eff0f2", "#0f1012", "#1b1d20"] };
function applyTheme() { const s = state.settings, w = THEMES[s.theme] || THEMES.pflaume, dark = Boolean(s.darkMode); theme({ accent: w[dark ? 2 : 1], accent2: "#d9480f", lightBg: w[3], darkBg: w[4], darkCard: w[5], dark, highContrast: s.highContrast, reducedMotion: s.reducedMotion }); }

const btn = (act, label, cls = "", extra = "") => '<button class="btn ' + cls + '" data-act="' + act + '" ' + extra + ">" + label + "</button>";
const add = (act, label) => btn(act, icon("plus") + label, "btn-primary btn-block add");
const card = (title, body, cls = "") => '<section class="card ' + cls + '">' + (title ? "<h3>" + esc(title) + "</h3>" : "") + body + "</section>";
const empty = (text) => '<p class="empty">' + esc(text) + "</p>";
const lib = (title, note, body, open = false) => '<details class="lib"' + (open ? " open" : "") + "><summary><b>" + esc(title) + "</b>" + (note ? '<br><span class="small">' + esc(note) + "</span>" : "") + "</summary>" + body + "</details>";
const res = (label, v, cls = "") => '<div class="row res"><span>' + esc(label) + '</span><b class="num ' + cls + '">' + esc(v) + "</b></div>";
const bar = (pct, cls = "", color = "") => '<div class="bar-track"><div class="bar-fill ' + cls + '" style="width:' + Math.max(0, Math.min(100, pct)) + "%" + (color ? ";background:" + color : "") + '"></div></div>';
function field(id, label, value = "", type = "text", extra = "") {
  if (type === "textarea") return '<label class="fld">' + esc(label) + '<textarea id="' + id + '" rows="3" ' + extra + ">" + esc(value) + "</textarea></label>";
  if (type === "number") { type = "text"; extra = 'inputmode="decimal" ' + extra; }
  return '<label class="fld">' + esc(label) + '<input id="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + extra + " /></label>";
}
const options = (list, current) => list.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(v) === String(current) ? " selected" : "") + ">" + esc(l) + "</option>").join("");
const select = (id, label, map, current, extra = "") => '<label class="fld">' + esc(label) + '<select id="' + id + '" ' + extra + ">" + options(Array.isArray(map) ? map : Object.entries(map), current) + "</select></label>";
const sw = (id, label, on, note = "", set = true) => '<label class="switch-row"><span>' + esc(label) + (note ? '<br><span class="small">' + esc(note) + "</span>" : "") + '</span><input type="checkbox" ' + (set ? 'data-set="' : 'id="') + id + '"' + (on ? " checked" : "") + " /></label>";
const grid = (x) => '<div class="field-grid">' + x + "</div>";
const line = (act, title, note, right = "", left = "", cls = "") => '<button class="list-item ' + cls + '" data-act="' + act + '">' + left + '<div class="mid"><b>' + esc(title) + "</b>" + (note ? '<div class="small">' + note + "</div>" : "") + "</div>" + right + "</button>";
const fileBtn = (id, label, accept, cls = "") => '<label class="btn ' + cls + '">' + label + '<input id="' + id + '" type="file" accept="' + accept + '" hidden /></label>';

function openModal(html) { document.getElementById("toast-root").innerHTML = ""; const r = document.getElementById("modal-root"); r.innerHTML = '<div class="modal-backdrop"><div class="modal-sheet" role="dialog" aria-modal="true">' + html + "</div></div>"; r.firstChild.onclick = (e) => { if (e.target === r.firstChild) closeModal(); }; }
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
function form(title, html, save, extra = "", label = "Speichern") {
  openModal("<h3>" + esc(title) + "</h3>" + html + '<div class="row foot">' + btn("close", "Abbrechen") + extra + '<button class="btn btn-primary" id="fsave">' + label + "</button></div>");
  document.getElementById("fsave").onclick = () => { if (save() !== false) closeModal(); };
}
const need = (msg) => { toast(msg); return false; };
const drop = (id, what) => btn("del:" + id, icon("trash"), "btn-danger", 'aria-label="' + what + ' löschen"');

async function shareFile(filename, content, title) {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  if (Cap.Filesystem && Cap.Share) {
    try { const r = await Cap.Filesystem.writeFile({ path: filename, data: toBase64(bytes), directory: "CACHE" }); await Cap.Share.share({ title, url: r.uri }); }
    catch (e) { if (!/cancel/i.test(String(e?.message))) toast("Teilen hat nicht geklappt. Bitte versuche es noch einmal."); }
    return;
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes])); a.download = filename; a.click(); toast(filename + " gespeichert");
}


// ---------- Dokumente (liegen als Dateien im App-Ordner) ----------
const memory = {};
async function storeDoc(b64, name) { const path = FOLDER + (name || Date.now() + "-" + Math.random().toString(36).slice(2, 6) + ".jpg"); if (Cap.Filesystem) await Cap.Filesystem.writeFile({ path, data: b64, directory: "DATA", recursive: true }); else memory[path] = b64; return path; }
async function readDoc(path) { try { return Cap.Filesystem ? (await Cap.Filesystem.readFile({ path, directory: "DATA" })).data : memory[path] || ""; } catch { return ""; } }
function shrink(file) { return new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { const k = Math.min(1, 2000 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.82).split(",")[1]); }; i.onerror = no; i.src = u; }); }
const isPdf = (a) => a.mimeType === "application/pdf";
async function takeFile(file) { const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name), b64 = pdf ? toBase64(new Uint8Array(await file.arrayBuffer())) : await shrink(file); return { b64, a: { path: await storeDoc(b64, Date.now() + (pdf ? ".pdf" : ".jpg")), label: pdf ? file.name.replace(/\.pdf$/i, "").slice(0, 40) : "Foto", mimeType: pdf ? "application/pdf" : "image/jpeg", addedAtMillis: Date.now() } }; }
async function showDocs() { for (const e of document.querySelectorAll("[data-doc]")) { const b = await readDoc(e.dataset.doc); if (e.isConnected) e.innerHTML = b ? '<img src="data:image/jpeg;base64,' + b + '" alt="" />' : ico("paper"); } }

// ---------- Daten ----------
const byId = (id) => state.contracts.find((x) => x.id === Number(id));
const names = (map) => Object.entries(map).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]);
const mark = (c) => '<span class="mark">' + ico(CATEGORIES[c.category][1]) + "</span>";
const whole = (id, max) => { const s = val(id); return /^\d{1,3}$/.test(s) && Number(s) <= max ? Number(s) : s ? NaN : 0; };
const sender = () => state.settings;
const per = (c) => eur(c.amountCents) + " " + CYCLES[c.billingCycle][2];

// ---------- Erinnerungen ----------
async function remind(ask = false) {
  const LN = Cap.LocalNotifications;
  if (!LN) return !ask;
  try {
    const old = ((await LN.getPending()).notifications || []).map((n) => ({ id: n.id })), s = state.settings;
    if (old.length) await LN.cancel({ notifications: old });
    if (!s.onboardingDone || !s.remind) return true;
    const perm = ask ? await LN.requestPermissions() : await LN.checkPermissions();
    if (perm.display !== "granted") return false;
    const list = [];
    for (const x of alerts(state, T())) { const at = new Date(noon(x.day)); at.setHours(0, s.remindMinute, 0, 0); if (at.getTime() < Date.now() + 20000) continue; list.push({ id: 9200 + list.length, title: x.title, body: x.body, schedule: { at, allowWhileIdle: true } }); if (list.length === 60) break; }
    if (list.length) await LN.schedule({ notifications: list });
    return true;
  } catch { return false; }
}

// ---------- Kalenderblatt ----------
/** Das oberste Blatt eines Abreißkalenders. Entscheidest du dich, reißt es ab und das nächste liegt oben. */
const leaf = (day, big, note, cls = "") => '<div class="pad"><i></i><i></i><div class="leaf ' + cls + '"><header><b>' + monthName(day) + "</b><span>" + iso(day).slice(0, 4) + '</span></header><div class="leaf-body"><div class="daynum">' + dayOfMonth(day) + '</div><div class="leaf-text"><span>' + weekday(day) + "</span><b>" + big + "</b><small>" + note + "</small></div></div></div></div>";
const mini = (day, cls = "") => '<span class="mini ' + cls + '"><small>' + monthName(day).slice(0, 3) + "</small><b>" + dayOfMonth(day) + "</b></span>";
function tear(then) { const l = document.querySelector("#content .leaf"); if (!l || state.settings.reducedMotion || matchMedia("(prefers-reduced-motion: reduce)").matches) return then(); l.classList.add("tear"); setTimeout(then, 420); }

// ---------- Fristen ----------
const decide = (x) => '<div class="quick">' + btn("cancel:" + x.c.id, ico("letter") + "Kündigen", "btn-primary") + btn("keep:" + x.c.id, icon("check") + "Behalten") + "</div>";
function renderDue() {
  const now = T(), up = upcoming(state, now), open = up.filter((x) => !x.kept), first = open[0], soon = open.slice(1).filter((x) => x.days <= 30), rest = up.filter((x) => x !== first && !soon.includes(x)), late = waiting(state, now).filter((x) => x.days >= 14), up2 = live(state).filter((c) => !isGone(c)).map((c) => [c, rise(c)]).filter(([c, r]) => r && now - r.day <= 60 && !isKept(c, now)), any = live(state).filter((c) => plan(c, now).kind === "open");
  if (!live(state).length) return leaf(now, "Noch kein Vertrag", "Trage deine Verträge ein, dann steht hier die nächste Frist.") + add("add", "Vertrag eintragen");
  return '<div class="wide">' + (first ? '<div class="tap" data-act="open:' + first.c.id + '">' + leaf(first.p.day, esc(first.c.providerName), (first.p.kind === "trial" ? "Das Probeabo endet " : "Kündigen bis hier, ") + inDays(first.days), "is-" + urgency(first.days)) + "</div>" + (first.days <= 60 ? '<div class="lead">' + decide(first) + "</div>" : "") : leaf(now, "Keine Frist in Sicht", any.length ? count(any.length, "Vertrag ist", "Verträge sind") + " jederzeit kündbar." : "Alles entschieden.")) + "</div>"
    + (soon.length ? card("Auch bald", soon.map((x) => '<div class="case"><button class="row top" data-act="open:' + x.c.id + '">' + mini(x.p.day, "is-" + urgency(x.days)) + '<span class="mid"><b>' + esc(x.c.providerName) + "</b><small>" + (x.p.kind === "trial" ? "Probeabo endet " : "Kündigen ") + inDays(x.days) + ", " + per(x.c) + "</small></span></button>" + decide(x) + "</div>").join("")) : "")
    + (late.length ? card("Bestätigung fehlt", late.map((x) => '<div class="case"><b>' + esc(x.c.providerName) + '</b><p class="small">Vor ' + x.days + ' Tagen verschickt. Frag nach, bevor die Frist abläuft.</p><div class="quick">' + btn("confirm:" + x.c.id, "Ist da", "btn-primary") + btn("ask:" + x.c.id, "Nachfragen") + "</div></div>").join(""), "alarm") : "")
    + up2.map(([c, r]) => card("", '<div class="row top">' + mark(c) + '<div class="mid"><b>' + esc(c.providerName) + " ist " + fix(r.pct, 0) + ' % teurer</b><p class="small">' + eur(r.from) + " auf " + eur(r.to) + ". Bei einer Preiserhöhung darfst du oft vorzeitig kündigen.</p></div></div>" + btn("cancel:" + c.id, "Wegen Preiserhöhung kündigen", "btn-block"))).join("")
    + (rest.length ? card("Danach", rest.slice(0, more).map((x) => line("open:" + x.c.id, x.c.providerName, (x.kept ? "Behalten, nächste Frist " : x.p.kind === "trial" ? "Probeabo endet " : "Kündigen ") + inDays(x.days), "", mini(x.p.day))).join("") + (rest.length > more ? btn("more", "Mehr zeigen", "btn-block") : "")) : "")
    + (any.length ? card("Jederzeit kündbar", '<p class="muted">' + any.slice(0, 5).map((c) => esc(c.providerName)).join(", ") + (any.length > 5 ? " und " + (any.length - 5) + " weitere" : "") + "</p><p>Zusammen " + eur(Math.round(any.reduce((a, c) => a + monthly(c), 0))) + " im Monat.</p>" + btn("filter:open", "Ansehen", "btn-block")) : "");
}

// ---------- Verträge ----------
const FILTERS = [["all", "Alle"], ["due", "Mit Frist"], ["open", "Jederzeit"], ["gone", "Gekündigt"]];
let filter = "all", query = "", order = "due";
function contractList() {
  const now = T(), q = query.toLowerCase().split(/\s+/).filter(Boolean), l = live(state).map((c) => ({ c, p: plan(c, now) })).filter(({ c, p }) => (filter === "all" || (filter === "due" ? p.day != null : filter === "open" ? p.kind === "open" : isGone(c) || p.kind === "over")) && q.every((w) => [c.providerName, c.contractTitle, CATEGORIES[c.category][0], c.customerNumber, c.notes, ...c.tags].join(" ").toLowerCase().includes(w)));
  const rank = ({ c, p }) => (p.day != null ? p.day : p.kind === "open" ? 1e7 : 2e7 + p.end); l.sort((a, b) => Number(b.c.isPinned) - Number(a.c.isPinned) || (order === "cost" ? monthly(b.c) - monthly(a.c) : order === "name" ? a.c.providerName.localeCompare(b.c.providerName, "de") : rank(a) - rank(b)) || a.c.id - b.c.id);
  return l.map(({ c, p }) => '<button class="card contract' + (isGone(c) || p.kind === "over" ? " off" : "") + '" data-act="open:' + c.id + '">' + mark(c) + '<span class="mid"><b>' + esc(c.providerName) + (c.isPinned ? icon("star") : "") + "</b><small>" + esc(title(c)) + '</small><em class="' + (p.day != null && !isKept(c, now) ? "is-" + urgency(p.days) : "") + '">' + short(p) + '</em></span><span class="price num">' + eur(Math.round(monthly(c))) + "<small>im Monat</small></span></button>").join("") || card("", empty(live(state).length ? "Hier passt kein Vertrag." : "Trage deinen ersten Vertrag ein."), "wide");
}
const renderList = () => add("add", "Vertrag eintragen") + (live(state).length > 3 ? '<div class="wide"><input id="q" type="search" placeholder="Suchen" aria-label="Verträge suchen" value="' + esc(query) + '" autocomplete="off" /></div>' : "") + '<div class="chip-row">' + FILTERS.map(([k, n]) => '<button class="chip' + (filter === k ? " active" : "") + '" data-act="filter:' + k + '" aria-pressed="' + (filter === k) + '">' + n + "</button>").join("") + '</div><div class="wide sort"><select id="order" aria-label="Sortierung">' + options([["due", "Nächste Frist zuerst"], ["cost", "Teuerste zuerst"], ["name", "Nach Name"]], order) + '</select></div><div id="list" class="wide cards">' + contractList() + "</div>";
function renderContract(c) {
  const now = T(), p = plan(c, now), k = isKept(c, now), r = rise(c), use = perUse(c), h = [...c.priceHistory].sort((a, b) => a.dateEpochDay - b.dateEpochDay), max = Math.max(1, ...h.map((x) => x.amountCents));
  return '<section class="card wide"><div class="row top">' + mark(c) + '<div class="mid"><div class="result num">' + eur(c.amountCents) + '</div><div class="small">' + CYCLES[c.billingCycle][2] + (c.billingCycle === "YEARLY" ? "" : ", " + eur(yearly(c)) + " im Jahr") + '</div></div><button class="pin' + (c.isPinned ? " on" : "") + '" data-act="pin:' + c.id + '" aria-label="Oben anheften" aria-pressed="' + c.isPinned + '">' + icon("star") + "</button></div></section>"
    + (p.day != null ? '<div class="wide">' + leaf(p.day, p.kind === "trial" ? "Probeabo endet" : "Kündigen bis hier", inDays(p.days), "is-" + (k ? "far" : urgency(p.days))) + "</div>" : "")
    + card(p.day != null ? "" : short(p), '<p class="tight">' + esc(explain(c, p)) + "</p>" + (k ? '<p class="small">Du behältst ihn bis zur nächsten Frist. ' + '<button class="link" data-act="unkeep:' + c.id + '">Ändern</button></p>' : "") + (isGone(c) ? "" : '<div class="quick gap2">' + btn("cancel:" + c.id, ico("letter") + "Kündigen", "btn-primary") + (p.day != null && !k ? btn("keep:" + c.id, icon("check") + "Behalten") : btn("edit:" + c.id, icon("edit") + "Ändern")) + "</div>") + '<div class="row-wrap gap2">' + (isGone(c) || (p.day != null && !k) ? btn("edit:" + c.id, icon("edit") + "Ändern", "btn-sm") : "") + (p.day != null ? btn("ics:" + c.id, icon("calendar") + "In den Kalender", "btn-sm") : "") + (isGone(c) ? btn("revive:" + c.id, "Läuft doch weiter", "btn-sm") : "") + "</div>", "wide")
    + (isGone(c) || c.checklist.length ? card("Kündigung", steps(c) + c.checklist.map((x) => '<label class="tick"><input type="checkbox" data-check="' + c.id + ":" + x.id + '"' + (x.done ? " checked" : "") + " /><span>" + esc(CHECKLIST.find((y) => y[0] === x.id)?.[1] || x.label) + "</span></label>").join("") + (c.cancellationStatus === "CANCELLED" ? '<div class="quick gap2">' + btn("confirm:" + c.id, "Bestätigung ist da", "btn-primary") + btn("ask:" + c.id, "Nachfragen") + "</div>" : "")) : "")
    + (h.length > 1 ? card("Preis", '<div class="prices">' + h.slice(-6).map((x) => '<div><b class="num">' + eur(x.amountCents) + '</b><i style="height:' + Math.round((70 * x.amountCents) / max) + 'px"></i><small>' + dayShort(x.dateEpochDay) + iso(x.dateEpochDay).slice(2, 4) + "</small></div>").join("") + "</div>" + (r ? '<p class="small">' + fix(r.pct, 0) + " % mehr als davor.</p>" : "")) : "")
    + card("Vertrag", [["Bereich", CATEGORIES[c.category][0]], ["Beginn", date(c.startDateEpochDay)], ["Mindestlaufzeit", c.minimumTermMonths ? count(c.minimumTermMonths, "Monat", "Monate") : "keine"], ["Frist", rule(c)], ["Danach", c.renewalMode === "FIXED_EXTENSION" ? "je " + count(Math.max(1, c.renewalMonths), "Monat", "Monate") + " mehr" : c.renewalMode === "NONE" ? "endet von selbst" : "monatlich kündbar"], ["Kundennummer", c.customerNumber], ["Bezahlt mit", c.paymentMethod === "NONE" ? "" : PAYMENTS[c.paymentMethod]], ["Konto", c.accountHint], ["Je Nutzung", use ? eur(use) : ""], ["Erinnerung", PROFILES[c.reminderProfile][0]], ["Stichworte", c.tags.join(", ")]].filter(([, v]) => v).map(([a, b]) => res(a, b)).join("") + (c.notes ? '<p class="small notes">' + esc(c.notes) + "</p>" : ""))
    + card("Unterlagen", (c.attachments.length ? '<div class="docs">' + c.attachments.map((a, i) => '<button data-act="doc:' + c.id + ":" + i + '">' + (isPdf(a) ? "<span>" + ico("paper") + "</span>" : '<span data-doc="' + esc(a.path) + '"></span>') + "<small>" + esc(a.label) + "</small></button>").join("") + "</div>" : '<p class="muted">Vertrag, Kündigung oder Bestätigung als Foto oder PDF ablegen.</p>') + fileBtn("docfile", icon("plus") + "Hinzufügen", "image/*,application/pdf", "btn-block"));
}
const steps = (c) => { const n = { ACTIVE: 0, PREPARED: 1, CANCELLED: 2, CONFIRMED: 3 }[c.cancellationStatus]; return '<div class="steps" role="img" aria-label="' + STATES[c.cancellationStatus] + '">' + ["Geschrieben", "Verschickt", "Bestätigt"].map((s, i) => '<span class="' + (i < n ? "on" : "") + '"><i>' + (i < n ? icon("check") : i + 1) + "</i>" + s + "</span>").join("") + "</div>"; };

// ---------- Eintragen ----------
const addSheet = () => openModal("<h3>Vertrag eintragen</h3>" + line("scan", "Vertrag fotografieren", "Die App liest Anbieter, Preis und Frist", "", '<span class="mark">' + ico("scan") + "</span>") + line("providers", "Anbieter aussuchen", "Übliche Fristen sind schon eingetragen", "", '<span class="mark">' + icon("search") + "</span>") + line("blank", "Selbst eintragen", "", "", '<span class="mark">' + icon("edit") + "</span>") + "<p>" + btn("close", "Abbrechen", "btn-block") + "</p>");
const provList = (q) => PROVIDERS.map((p, i) => [p, i]).filter(([p]) => (p[0] + " " + p[1] + " " + CATEGORIES[p[2]][0]).toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a[0][0].localeCompare(b[0][0], "de")).map(([p, i]) => line("prov:" + i, p[0], esc(p[1]), "", '<span class="mark">' + ico(CATEGORIES[p[2]][1]) + "</span>")).join("") || '<p class="muted">Nicht dabei? ' + '<button class="link" data-act="blank">Selbst eintragen</button></p>';
function providerSheet() { openModal('<h3>Anbieter</h3><input id="pq" type="search" placeholder="Suchen" aria-label="Anbieter suchen" autocomplete="off" /><div id="provs">' + provList("") + "</div><p>" + btn("close", "Abbrechen", "btn-block") + "</p>"); }
const fromProvider = (i) => { const p = PROVIDERS[i]; return { providerName: p[0], contractTitle: p[1], category: p[2], billingCycle: p[3], minimumTermMonths: p[4], noticePeriodValue: p[5], noticePeriodUnit: p[6], noticeAnchor: p[7], renewalMode: p[8], renewalMonths: p[9], hint: "Laufzeit und Frist sind übliche Werte. Es zählt, was in deinem Vertrag steht." }; };
let pending = [];
/** Vertrag anlegen oder ändern. Unten steht sofort, welche Frist sich aus den Angaben ergibt. */
function contractForm(c, pre = {}) {
  const x = { ...DEFAULTS, startDateEpochDay: T(), ...c, ...pre }; pending = pre.attachments || [];
  form(c ? c.providerName : "Neuer Vertrag", (pre.hint ? '<p class="small">' + esc(pre.hint) + "</p>" : "") + '<div id="cform">' + field("cn", "Anbieter", x.providerName, "text", 'autocomplete="off"') + grid(field("ct", "Vertrag oder Tarif", x.contractTitle, "text", 'autocomplete="off"') + select("cc", "Bereich", names(CATEGORIES), x.category)) + grid(field("ca", "Betrag (€)", x.amountCents ? fix(x.amountCents / 100, 2) : "", "number") + select("cz", "Zahlweise", names(CYCLES), x.billingCycle)) + field("ck", "Kundennummer", x.customerNumber, "text", 'autocapitalize="characters" autocomplete="off"')
    + sw("cp", "Es ist ein Probeabo", x.isTrial, "", false) + '<div id="trial"' + (x.isTrial ? "" : " hidden") + ">" + field("cq", "Probeabo endet am", iso(x.trialEndDateEpochDay ?? T() + 14), "date") + "</div>"
    + grid(field("cs", "Beginn", iso(x.startDateEpochDay), "date") + field("cm", "Mindestlaufzeit (Monate)", x.minimumTermMonths, "text", 'inputmode="numeric"')) + grid(field("cv", "Kündigungsfrist", x.noticePeriodValue, "text", 'inputmode="numeric"') + select("cu", "Einheit", names(UNITS), x.noticePeriodUnit)) + select("cb", "Kündbar", names(ANCHORS), x.noticeAnchor) + select("cr", "Wenn du nichts tust", names(RENEWALS), x.renewalMode) + '<div id="again"' + (x.renewalMode === "FIXED_EXTENSION" ? "" : " hidden") + ">" + field("cw", "Verlängert sich um (Monate)", Math.max(1, x.renewalMonths), "text", 'inputmode="numeric"') + '</div><p class="preview" id="preview" aria-live="polite"></p>'
    + lib("Mehr angeben", "Kontakt, Erinnerung, Zahlung, Notiz", grid(field("ce", "E-Mail zum Kündigen", x.cancellationEmail, "email", 'autocomplete="off" autocapitalize="none"') + field("cx", "Webseite zum Kündigen", x.cancellationUrl, "url", 'autocomplete="off" autocapitalize="none"')) + field("cd", "Postanschrift", x.cancellationAddress, "textarea") + select("cl", "Erinnern", names(PROFILES), x.reminderProfile) + grid(select("cy", "Bezahlt mit", PAYMENTS, x.paymentMethod) + field("ch", "Konto oder Karte", x.accountHint, "text", 'maxlength="24"')) + grid(field("cg", "Nutzung im Monat", x.monthlyUsageCount || "", "text", 'inputmode="numeric" placeholder="z. B. 4"') + field("cj", "Stichworte", x.tags.join(", "))) + field("co", "Notiz", x.notes, "textarea")) + "</div>", () => {
    const y = contractValues(); if (!y.providerName) return need("Trage den Anbieter ein."); if (Number.isNaN(y.amountCents)) return need("Prüfe den Betrag."); if (y.startDateEpochDay == null) return need("Wähle den Beginn."); if (y.isTrial && y.trialEndDateEpochDay == null) return need("Wähle, wann das Probeabo endet."); if (Number.isNaN(y.minimumTermMonths)) return need("Die Laufzeit geht von 0 bis 240 Monaten."); if (Number.isNaN(y.noticePeriodValue)) return need("Prüfe die Kündigungsfrist."); if (Number.isNaN(y.renewalMonths)) return need("Prüfe die Verlängerung."); if (Number.isNaN(y.monthlyUsageCount)) return need("Prüfe die Nutzung im Monat."); if (y.cancellationUrl && !/^https?:\/\/\S+\.\S+/.test(y.cancellationUrl)) return need("Prüfe die Webseite.");
    if (c) { const { amountCents, ...o } = y; if (["startDateEpochDay", "minimumTermMonths", "noticePeriodValue", "noticePeriodUnit", "noticeAnchor", "renewalMode", "renewalMonths", "trialEndDateEpochDay"].some((k) => c[k] !== o[k])) c.snoozeUntilEpochDay = null; Object.assign(c, o); setPrice(c, amountCents, T()); log(c, "Geändert"); changed("Gespeichert.", true); } else { const n = make(state, { ...y, attachments: pending, ocrRawText: pre.ocrRawText || "" }); log(n, "Eingetragen"); const p = plan(n, T()); changed(p.day != null ? "Gespeichert. Kündigen bis " + date(p.day) + "." : "Gespeichert.", true); }
  }, c ? drop(c.id, "Vertrag") : ""); preview();
}
const link = (s) => (s && !/^https?:\/\//i.test(s) ? "https://" + s : s);
function contractValues() {
  const on = document.getElementById("cp").checked, a = cents(val("ca")), renewalMode = val("cr"), n = whole("cw", 120);
  return { providerName: val("cn"), contractTitle: val("ct"), category: val("cc"), amountCents: a ?? 0, billingCycle: val("cz"), customerNumber: val("ck"), isTrial: on, trialEndDateEpochDay: on ? fromIso(val("cq")) : null, startDateEpochDay: fromIso(val("cs")), minimumTermMonths: whole("cm", 240), noticePeriodValue: whole("cv", 365), noticePeriodUnit: val("cu"), noticeAnchor: val("cb"), renewalMode, renewalMonths: renewalMode === "FIXED_EXTENSION" ? Math.max(1, n) : 1, cancellationEmail: val("ce"), cancellationUrl: link(val("cx")), cancellationAddress: val("cd"), reminderProfile: val("cl"), paymentMethod: val("cy"), accountHint: val("ch"), monthlyUsageCount: whole("cg", 500), tags: [...new Set(val("cj").split(",").map((x) => x.trim()).filter(Boolean))], notes: val("co") };
}
function preview() { const e = document.getElementById("preview"); if (!e) return; const y = contractValues(); document.getElementById("trial").hidden = !y.isTrial; document.getElementById("again").hidden = y.renewalMode !== "FIXED_EXTENSION"; const bad = y.startDateEpochDay == null || (y.isTrial && y.trialEndDateEpochDay == null) || [y.minimumTermMonths, y.noticePeriodValue, y.renewalMonths].some(Number.isNaN); if (bad) { e.textContent = ""; return; } const p = plan({ ...DEFAULTS, ...y, amountCents: y.amountCents || 0 }, T()); e.innerHTML = "<b>" + short(p) + "</b>" + (p.day != null ? ", " + inDays(p.days) : "") + (p.kind === "trial" ? "" : "<br><small>" + esc(explain({ ...DEFAULTS, ...y }, p)) + "</small>"); }
/** Fotografiert den Vertrag oder nimmt Bilder aus der Mediathek und liest die Angaben. */
async function scan() {
  closeModal(); if (documents) { try { const { pages } = await Native.scanDocument(); if (pages?.length) return readPages(pages); } catch (e) { if (/cancel/i.test(String(e?.message))) return; toast("Die Kamera steht gerade nicht bereit."); } return; }
  const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.multiple = true; i.style.display = "none"; document.body.append(i); i.onchange = async () => { const l = [...i.files].slice(0, 12); i.remove(); try { if (l.length) readPages(await Promise.all(l.map(shrink))); } catch { toast("Das Bild lässt sich nicht öffnen."); } }; i.click();
}
async function readPages(pages) { toast("Wird gelesen …"); const text = [], a = []; for (const [i, b] of pages.entries()) { try { text.push((await Native?.recognize?.({ data: b }))?.text || ""); } catch {} try { a.push({ path: await storeDoc(b), label: pages.length > 1 ? "Seite " + (i + 1) : "Vertrag", mimeType: "image/jpeg", addedAtMillis: Date.now() }); } catch {} } takeText(text.join("\n"), a); }
function takeText(text, attachments = []) { const x = readContract(text), l = foundIn(x), cat = CATEGORIES[x.category]; contractForm(null, { ...(cat && !("minimumTermMonths" in x) ? { minimumTermMonths: cat[2] } : {}), ...(cat && !("noticePeriodValue" in x) ? { noticePeriodValue: cat[3] } : {}), ...x, attachments, ocrRawText: text, hint: l.length ? "Erkannt: " + l.join(", ") + ". Bitte vergleiche alles mit dem Vertrag." : "Auf dem Bild war nichts lesbar. Trage die Angaben selbst ein, das Foto ist abgelegt." }); }

// ---------- Kündigen ----------
let writing = null;
function cancelSheet(c, reason = reasonFor(c, T())) {
  const s = sender(), old = c.startDateEpochDay < T() - 14; writing = { c, reason };
  openModal("<h3>" + esc(c.providerName) + " kündigen</h3>" + select("lr", "Grund", REASONS, reason) + '<p class="small">' + (reason === "WITHDRAWAL_14_DAYS" ? "Widerrufen kannst du meist nur in den ersten 14 Tagen nach Abschluss." + (old ? " Dein Vertrag begann am " + date(c.startDateEpochDay) + "." : "") : reason === "PRICE_INCREASE" ? "Ob du wegen einer Preiserhöhung kündigen darfst, steht in der Mitteilung des Anbieters." : "Der Vertrag endet dann zum " + date(endFor(c, reason, T())) + ".") + "</p>" + lib("Dein Name und deine Anschrift", s.senderName ? esc(s.senderName) : "Gehören auf jedes Schreiben", senderFields(), !s.senderName) + '<label class="fld">Text<textarea id="lt" rows="11">' + esc(letter(c, s.senderName, reason, T())) + '</textarea></label><div class="quick">' + btn("mail", ico("letter") + "E-Mail") + btn("pdf", ico("paper") + "PDF") + "</div>" + (c.cancellationUrl ? '<p><a class="btn btn-block" href="' + esc(c.cancellationUrl) + '" target="_blank">Beim Anbieter online kündigen</a></p>' : '<p class="small">Viele Anbieter haben auf ihrer Webseite einen Knopf „Verträge hier kündigen“.</p>') + '<div class="row foot">' + btn("close", "Schließen") + btn("sent", "Ist verschickt", "btn-primary grow") + "</div>");
}
const senderFields = () => { const s = sender(); return field("sn", "Name", s.senderName, "text", 'autocomplete="name"') + field("ss", "Straße und Hausnummer", s.senderStreet, "text", 'autocomplete="street-address"') + field("so", "Postleitzahl und Ort", s.senderCity, "text", 'autocomplete="off"') + field("se", "E-Mail", s.senderEmail, "email", 'autocomplete="email" autocapitalize="none"'); };
function keepSender() { Object.assign(state.settings, { senderName: val("sn"), senderStreet: val("ss"), senderCity: val("so"), senderEmail: val("se") }); saveState(state); }
const written = () => { const { c } = writing; if (c.cancellationStatus === "ACTIVE") { c.cancellationStatus = "PREPARED"; log(c, "Geschrieben"); saveState(state); } };
function confirmForm(c) { form("Bestätigung", field("bd", "Der Vertrag endet am", iso(c.cancelledAtEpochDay ?? T()), "date") + '<p class="small">Steht auf der Bestätigung ein anderer Tag, trage ihn hier ein.</p>' + fileBtn("bf", icon("camera") + "Bestätigung ablegen", "image/*,application/pdf", "btn-block") + '<p class="small" id="bs"></p>', () => { const d = fromIso(val("bd")); if (d == null) return need("Wähle den letzten Tag."); if (pending.length) c.attachments = [...c.attachments, ...pending]; confirm(c, d); changed(c.providerName + " ist erledigt.", true); }); pending = []; }
function renderCancel() {
  const l = live(state), now = T(), prep = l.filter((c) => c.cancellationStatus === "PREPARED"), wait = waiting(state, now), done = l.filter((c) => c.cancellationStatus === "CONFIRMED").sort((a, b) => b.cancelledAtEpochDay - a.cancelledAtEpochDay), t = totals(state, now);
  const box = (c, note, extra = "") => '<section class="card"><button class="row top" data-act="open:' + c.id + '">' + mark(c) + '<span class="mid"><b>' + esc(c.providerName) + "</b><small>" + note + "</small></span></button>" + steps(c) + extra + "</section>";
  return add("pickCancel", "Vertrag kündigen") + (t.saved ? '<section class="card wide saved"><div class="result num">' + eur(t.saved) + '</div><p class="muted">im Jahr weniger durch deine Kündigungen</p></section>' : "")
    + (prep.length ? '<h3 class="wide month">Noch verschicken</h3>' + prep.map((c) => box(c, short(plan(c, now)), '<div class="quick">' + btn("cancel:" + c.id, "Weiter", "btn-primary") + btn("unprep:" + c.id, "Verwerfen") + "</div>")).join("") : "")
    + (wait.length ? '<h3 class="wide month">Warten auf Bestätigung</h3>' + wait.map((x) => box(x.c, (x.days ? "Vor " + count(x.days, "Tag", "Tagen") : "Heute") + " verschickt, endet am " + date(x.c.cancelledAtEpochDay), '<div class="quick">' + btn("confirm:" + x.c.id, "Ist da", "btn-primary") + btn("ask:" + x.c.id, "Nachfragen") + "</div>")).join("") : "")
    + (done.length ? '<h3 class="wide month">Erledigt</h3>' + done.map((c) => box(c, (c.cancelledAtEpochDay >= now ? "Endet am " : "Beendet am ") + date(c.cancelledAtEpochDay) + ", " + per(c))).join("") : "") + (prep.length + wait.length + done.length ? "" : card("", empty("Hier siehst du, welche Kündigung verschickt ist und wo noch die Bestätigung fehlt."), "wide"));
}

// ---------- Kosten ----------
function renderCosts() {
  const now = T(), t = totals(state, now), pay = payments(state, now), max = Math.max(1, ...pay.map((x) => x.cents)), top = Math.max(1, t.by[0]?.[1] || 0), b = state.settings.budgetCents, use = live(state).filter((c) => !isGone(c) && perUse(c)).sort((a, z) => perUse(z) - perUse(a)), big = pay.reduce((a, x) => (x.cents > a.cents ? x : a), pay[0]);
  if (!live(state).some((c) => c.amountCents)) return card("", empty("Trage Beträge bei deinen Verträgen ein, dann siehst du hier deine festen Kosten."), "wide");
  return '<section class="card wide"><p class="muted">Feste Kosten im Monat</p><div class="result num">' + eur(t.month) + "</div><p>" + eur(t.year) + " im Jahr, " + count(t.n, "Vertrag", "Verträge") + "</p>" + (b ? bar((100 * t.month) / b, t.month > b ? "bad" : "") + '<p class="small">' + (t.month > b ? eur(t.month - b) + " über deiner Grenze von " : "Noch " + eur(b - t.month) + " bis zu deiner Grenze von ") + euro(b) + ".</p>" : "") + (t.later < t.month ? '<p class="small">Nach deinen Kündigungen sind es ' + eur(t.later) + ".</p>" : "") + btn("budget", b ? "Grenze ändern" : "Grenze festlegen", "btn-sm") + "</section>"
    + card("Abbuchungen je Monat", '<div class="cols" role="img" aria-label="Abbuchungen der nächsten zwölf Monate, höchstens ' + eur(max) + '">' + pay.map((x) => "<div><em>" + (x === big ? euro(x.cents) : "") + '</em><span><i style="height:' + ((100 * x.cents) / max).toFixed(1) + '%"></i></span><small>' + monthName(firstOf(x.n)).slice(0, 1) + "</small></div>").join("") + '</div><p class="small">Am meisten geht im ' + monthName(firstOf(big.n)) + " ab. Grundlage sind Beginn und Zahlweise.</p>", "wide")
    + card("Wofür", t.by.map(([k, v]) => '<div class="cat"><div class="row"><span>' + CATEGORIES[k][0] + '</span><b class="num">' + eur(Math.round(v / 12)) + "</b></div>" + bar((100 * v) / top) + "</div>").join(""))
    + (use.length ? card("Je Nutzung", use.map((c) => line("open:" + c.id, c.providerName, c.monthlyUsageCount + "-mal im Monat", '<b class="num">' + eur(perUse(c)) + "</b>")).join("") + '<p class="small">Selten genutzt heißt teuer. Die Zahl stellst du beim Vertrag ein.</p>') : "");
}

// ---------- Mehr ----------
const PAGES = [["calendar", "sheet", "Kalender", "Alle Fristen und Vertragsenden"], ["sender", "person", "Absender", "Name und Anschrift für Schreiben"], ["data", "share", "Daten sichern", "Sicherung, Tabelle und Übersicht"], ["trash", "trash", "Papierkorb", "Gelöschte Verträge"], ["settings", "gear", "Einstellungen", "Farben, Erinnerung, Sperre, Datenschutz"]];
const renderMore = () => (page ? MORE[page]() : '<div class="menu wide">' + PAGES.map(([id, ic, t, n]) => '<button data-act="page:' + id + '">' + ico(ic) + "<span><b>" + t + "</b><small>" + n + "</small></span></button>").join("") + "</div>");
let month = 0;
const KIND = { date: "Kündigen", trial: "Probeabo endet", end: "Vertrag endet" };
const MORE = {
  calendar: () => { const now = T(), n = monthOf(now) + month, a = firstOf(n), z = firstOf(n + 1) - 1, l = events(state, now, a, z), days = new Set(l.map((e) => e.day)), lead = (new Date(a * 864e5).getUTCDay() + 6) % 7; return '<section class="card wide"><div class="row"><button class="step" data-act="month:-1" aria-label="Voriger Monat"' + (month < 1 ? " disabled" : "") + ">‹</button><b>" + monthYear(a) + '</b><button class="step" data-act="month:1" aria-label="Nächster Monat">›</button></div><div class="month-grid" aria-hidden="true">' + ["M", "D", "M", "D", "F", "S", "S"].map((x) => "<small>" + x + "</small>").join("") + "<span></span>".repeat(lead) + Array.from({ length: z - a + 1 }, (_, i) => '<span class="' + (a + i === now ? "today " : "") + (days.has(a + i) ? "has" : "") + '">' + (i + 1) + "</span>").join("") + "</div></section>" + card("", l.map((e) => line("open:" + e.c.id, e.c.providerName, KIND[e.kind], "", mini(e.day, e.kind === "end" ? "" : "is-" + urgency(e.day - now)))).join("") || empty("In diesem Monat steht nichts an."), "wide") + (upcoming(state, now).length ? btn("icsAll", icon("calendar") + "Alle Fristen in den Kalender", "btn-block add") : ""); },
  sender: () => card("", '<p class="muted">Steht auf deinen Kündigungen und bleibt auf diesem Gerät.</p>' + senderFields() + btn("senderSave", "Speichern", "btn-primary btn-block"), "wide"),
  data: () => card("Verschlüsselte Sicherung", '<p class="muted">Mit allen Unterlagen. Ohne Passwort lässt sich die Datei nicht öffnen.</p>' + field("bkpw", "Passwort (mindestens 6 Zeichen)", "", "password", 'autocomplete="off"') + '<div class="row-wrap">' + btn("backup", "Sichern", "btn-primary") + fileBtn("bkimp", "Wiederherstellen", ".flenc,application/octet-stream") + "</div>") + card("Offene Sicherung (JSON)", '<p class="muted">Alle Einträge in lesbarer Form, ohne Unterlagen. Passt auch zur Android-App.</p><div class="row-wrap">' + btn("json", "Exportieren") + fileBtn("jsonimp", "Einlesen", ".json,application/json") + "</div>") + card("Tabelle (CSV)", '<p class="muted">Für Excel oder Numbers. Beim Einlesen kommen die Verträge dazu.</p><div class="row-wrap">' + btn("csv", "Exportieren") + fileBtn("csvimp", "Einlesen", ".csv,text/csv,text/plain") + "</div>") + card("Übersicht (PDF)", '<p class="muted">Alle Verträge auf einen Blick, zum Beispiel für den Ordner oder Angehörige.</p>' + btn("list", "Erstellen")),
  trash: () => { const l = state.contracts.filter((c) => c.deletedAtMillis != null).sort((a, b) => b.deletedAtMillis - a.deletedAtMillis); return card("", l.map((c) => '<div class="list-item"><div class="mid"><b>' + esc(c.providerName) + '</b><div class="small">' + esc(title(c)) + ", gelöscht am " + dayShort(dayOf(c.deletedAtMillis)) + '</div></div><div class="row-wrap">' + btn("restore:" + c.id, "Zurückholen", "btn-sm") + btn("purge:" + c.id, icon("trash"), "btn-sm btn-danger", 'aria-label="Endgültig löschen"') + "</div></div>").join("") || empty("Der Papierkorb ist leer."), "wide"); },
  settings: () => { const s = state.settings; return card("Aussehen", '<div class="swatches">' + Object.entries(THEMES).map(([k, w]) => '<button class="swatch' + (s.theme === k ? " on" : "") + '" data-act="theme:' + k + '" style="background:' + w[s.darkMode ? 2 : 1] + '" aria-label="' + w[0] + '" aria-pressed="' + (s.theme === k) + '"></button>').join("") + "</div>" + sw("darkMode", "Dunkel", s.darkMode) + sw("highContrast", "Hoher Kontrast", s.highContrast) + sw("reducedMotion", "Weniger Bewegung", s.reducedMotion))
    + card("Erinnerung", sw("remind", "Vor jeder Frist", s.remind, "Auch wenn eine Bestätigung fehlt") + (s.remind ? field("rat", "Uhrzeit", clock(s.remindMinute), "time") + '<p class="small">Wie viele Tage vorher, stellst du bei jedem Vertrag ein.</p>' : ""))
    + card("App-Sperre", s.pinHash ? (biometry ? sw("biometricsEnabled", biometry + " verwenden", s.biometricsEnabled) : "") + btn("lockOff", "Sperre ausschalten", "btn-block") : field("newpin", "PIN mit 4 bis 8 Ziffern", "", "password", 'inputmode="numeric" maxlength="8" autocomplete="off"') + btn("lockOn", "Sperre einschalten", "btn-block"))
    + card("Datenschutz und Hilfe", '<p class="muted">Fristenlotse erhebt keine Daten. Alles bleibt auf diesem Gerät.</p><div class="row-wrap"><a class="btn" href="' + WEB + 'privacy.html" target="_blank">Datenschutzerklärung</a><a class="btn" href="' + WEB + 'support.html" target="_blank">Hilfe und Kontakt</a></div><p class="small">Fristenlotse ' + VERSION + ". Alle Fristen werden aus deinen Angaben berechnet. Es gilt, was in deinem Vertrag steht. Die App ersetzt keine Rechtsberatung.</p>")
    + card("Alles löschen", '<p class="muted">Setzt die App auf den Anfang zurück.</p>' + btn("reset", "Alle Daten zurücksetzen", "btn-danger btn-block")); },
};

async function importText(read) {
  try {
    const { p, files } = await read(), n = p.contracts.length;
    openModal("<h3>Sicherung einlesen?</h3><p>Sie enthält " + count(n, "Vertrag", "Verträge") + (files?.length ? " und " + count(files.length, "Dokument", "Dokumente") : "") + '. Alle Verträge auf diesem Gerät werden ersetzt.</p><div class="row">' + btn("close", "Abbrechen") + '<button class="btn btn-primary" id="impok">Ersetzen</button></div>');
    document.getElementById("impok").onclick = async () => { closeModal(); try { for (const [name, b] of files || []) await storeDoc(toBase64(b), name); } catch { return toast("Die Dokumente ließen sich nicht speichern."); } state.contracts = p.contracts; for (const [k, v] of Object.entries(p.sender)) if (v) state.settings[k] = v; state.settings.onboardingDone = true; setup = false; changed("Sicherung eingelesen.", true); };
  } catch (e) { toast(/Fristenlotse/.test(e?.message || "") ? e.message : "Die Datei lässt sich nicht lesen. Stimmt das Passwort?"); }
}
/** Sicherung mit Unterlagen als verschlüsseltes Archiv. Auch die Fassung der ersten Android-App lässt sich öffnen. */
async function sealAll(pw) { const files = { "backup.json": new TextEncoder().encode(JSON.stringify(payload(state))) }; for (const c of state.contracts) for (const a of c.attachments) { const b = await readDoc(a.path); if (b) files["docs/" + fileName(a.path)] = fromBase64(b); } return encrypt(zipSync(files, { level: 6 }), pw); }
async function openAll(bytes, pw) { const z = unzipSync(await decrypt(bytes, pw)), j = z["backup.json"] || z["contracts.json"]; return { p: readPayload(JSON.parse(new TextDecoder().decode(j))), files: Object.entries(z).filter(([n, b]) => /^(docs|documents)\/[^/]+$/.test(n) && b.length).map(([n, b]) => [fileName(n), b]) }; }
async function resetAll() {
  try { const p = await Cap.LocalNotifications?.getPending(); if (p?.notifications?.length) await Cap.LocalNotifications.cancel({ notifications: p.notifications.map((n) => ({ id: n.id })) }); } catch {}
  try { await Native?.setPrivacy?.({ on: false }); } catch {}
  try { await Cap.Filesystem?.rmdir({ path: "dokumente", directory: "DATA", recursive: true }); } catch {}
  clearState(); location.reload();
}

// ---------- Aktionen ----------
async function send(title, text) { if (Cap.Share) { try { await Cap.Share.share({ title, text }); } catch {} } else shareFile(title.replace(/\s/g, "-") + ".txt", text, title); }
const mailto = (to, sub, body) => { const a = document.createElement("a"); a.href = "mailto:" + encodeURIComponent(to || "").replace("%40", "@") + "?subject=" + encodeURIComponent(sub) + "&body=" + encodeURIComponent(body); a.click(); };
const safe = (s) => s.replace(/[^\wäöüÄÖÜß-]+/g, "-").replace(/^-|-$/g, "");
const A = {
  close: closeModal, page: (p) => { tab = 4; page = p; more = 6; month = 0; render(); }, back: () => { page = ""; render(); }, more: () => { more += 20; render(); },
  open: (id) => { tab = 1; page = id; closeModal(); render(); }, filter: (k) => { filter = k; if (tab !== 1) query = ""; tab = 1; page = ""; render(); },
  add: addSheet, scan, providers: providerSheet, blank: () => contractForm(null), prov: (i) => contractForm(null, fromProvider(i)), edit: (id) => contractForm(byId(id)), pin: (id) => { const c = byId(id); c.isPinned = !c.isPinned; haptic(); changed(); },
  keep: (id) => { const c = byId(id), p = plan(c, T()); tear(() => { c.snoozeUntilEpochDay = p.day; log(c, "Behalten"); const next = upcoming(state, T()).find((x) => x.c === c)?.p.day; changed(next != null ? "Behalten. Nächste Frist: " + date(next) + "." : c.providerName + " bleibt.", true); }); }, unkeep: (id) => { byId(id).snoozeUntilEpochDay = null; changed(); },
  cancel: (id) => { closeModal(); cancelSheet(byId(id)); }, pickCancel: () => { const l = live(state).filter((c) => !isGone(c) && plan(c, T()).kind !== "over").sort((a, b) => a.providerName.localeCompare(b.providerName, "de")); if (!l.length) return addSheet(); openModal("<h3>Welchen Vertrag?</h3>" + l.map((c) => line("cancel:" + c.id, c.providerName, esc(title(c)) + ", " + short(plan(c, T())), "", mark(c))).join("") + "<p>" + btn("close", "Abbrechen", "btn-block") + "</p>"); },
  mail: () => { keepSender(); written(); const { c, reason } = writing, s = sender(); mailto(c.cancellationEmail, subject(c, reason), val("lt") + [s.senderStreet, s.senderCity].filter(Boolean).map((x) => "\n" + x).join("")); }, pdf: async () => { keepSender(); if (!sender().senderName) return toast("Trage zuerst deinen Namen ein."); written(); const { c, reason } = writing; await shareFile("Kuendigung-" + safe(c.providerName) + ".pdf", letterPdf(c, sender(), reason, val("lt"), T()), "Kündigung " + c.providerName); },
  sent: () => { const { c, reason } = writing; keepSender(); closeModal(); sendOff(c, reason, T()); if (tab !== 1) { tab = 2; page = ""; } haptic("MEDIUM"); changed("Verschickt. Jetzt fehlt noch die Bestätigung.", true); }, unprep: (id) => { revive(byId(id)); changed("Verworfen.", true); }, revive: (id) => { revive(byId(id)); changed("Der Vertrag läuft weiter.", true); }, confirm: (id) => confirmForm(byId(id)),
  ask: (id) => { const c = byId(id), d = sentDay(c), s = sender(); send("Nachfrage zur Kündigung", ["Sehr geehrte Damen und Herren,", "ich habe meinen Vertrag " + (c.contractTitle ? "„" + c.contractTitle + "“ " : "") + (c.customerNumber ? "(Kundennummer " + c.customerNumber + ") " : "") + (d ? "am " + date(d) + " " : "") + "zum " + date(c.cancelledAtEpochDay) + " gekündigt. Eine Bestätigung habe ich noch nicht bekommen. Bitte schicken Sie mir die Bestätigung mit dem Vertragsende.", "Mit freundlichen Grüßen", s.senderName].filter(Boolean).join("\n\n")); },
  doc: async (id, i) => { const c = byId(id), a = c.attachments[Number(i)], b = await readDoc(a.path); if (!b) return openModal("<h3>" + esc(a.label) + "</h3><p>Diese Datei liegt nicht auf diesem Gerät. Unterlagen sind nur in der verschlüsselten Sicherung enthalten.</p><div class=\"row\">" + btn("undoc:" + id + ":" + i, "Eintrag entfernen", "btn-danger") + btn("close", "Schließen") + "</div>"); if (isPdf(a)) return openModal("<h3>" + esc(a.label) + '</h3><p class="muted">PDF vom ' + date(dayOf(a.addedAtMillis)) + '</p><div class="row">' + btn("undoc:" + id + ":" + i, icon("trash"), "btn-danger", 'aria-label="Dokument löschen"') + btn("docShare:" + id + ":" + i, "Öffnen", "btn-primary grow") + "</div>"); openModal('<img class="bigdoc" src="data:image/jpeg;base64,' + b + '" alt="' + esc(a.label) + '" /><div class="row foot">' + btn("undoc:" + id + ":" + i, icon("trash"), "btn-danger", 'aria-label="Dokument löschen"') + btn("docShare:" + id + ":" + i, "Teilen") + btn("close", "Schließen", "btn-primary") + "</div>"); },
  docShare: async (id, i) => { const a = byId(id).attachments[Number(i)]; await shareFile(safe(a.label || "Dokument") + (isPdf(a) ? ".pdf" : ".jpg"), fromBase64(await readDoc(a.path)), a.label); }, undoc: (id, i) => { const c = byId(id); c.attachments = c.attachments.filter((_, k) => k !== Number(i)); closeModal(); changed("Dokument entfernt.", true); },
  del: (id) => { byId(id).deletedAtMillis = Date.now(); if (tab === 1) page = ""; closeModal(); changed("Gelöscht. Liegt im Papierkorb.", true); }, restore: (id) => { byId(id).deletedAtMillis = null; changed("Zurückgeholt.", true); }, purge: (id) => { state.contracts = state.contracts.filter((c) => c.id !== Number(id)); changed("Endgültig gelöscht.", true); },
  ics: (id) => { const c = byId(id), k = isKept(c, T()) ? c.snoozeUntilEpochDay + 1 : T(); shareFile("Frist-" + safe(c.providerName) + ".ics", calendar([{ c, p: plan(c, k) }], T()), "Frist " + c.providerName); }, icsAll: () => shareFile("Fristen.ics", calendar(upcoming(state, T()), T()), "Fristen"), month: (n) => { month = Math.max(0, month + Number(n)); render(); },
  budget: () => form("Grenze im Monat", field("gb", "Höchstens (€)", state.settings.budgetCents ? fix(state.settings.budgetCents / 100, 0) : "", "number", 'placeholder="keine"'), () => { const x = cents(val("gb")); if (Number.isNaN(x)) return need("Prüfe den Betrag."); state.settings.budgetCents = x || 0; changed("Gespeichert.", true); }), senderSave: () => { keepSender(); haptic(); changed("Gespeichert."); },
  csv: () => shareFile("Fristenlotse-Vertraege.csv", "\uFEFF" + table(state, T()), "Verträge"), json: () => shareFile("Fristenlotse-Daten.json", JSON.stringify(payload(state), null, 2), "Fristenlotse-Daten"), list: () => (live(state).length ? shareFile("Meine-Vertraege.pdf", listPdf(state, T()), "Meine Verträge") : toast("Trage zuerst einen Vertrag ein.")),
  backup: async () => { const pw = val("bkpw"); if (pw.length < 6) return toast("Das Passwort braucht mindestens 6 Zeichen."); let b; try { b = await sealAll(pw); } catch { return toast("Die Sicherung hat nicht geklappt."); } await shareFile("Fristenlotse-Sicherung.flenc", b, "Fristenlotse-Sicherung"); },
  setup: () => { setup = true; haptic(); render(); }, unsetup: () => { setup = false; render(); }, choose: (i) => { const n = Number(i); chosen.has(n) ? chosen.delete(n) : chosen.add(n); haptic(); const t = document.querySelector(".onboarding")?.scrollTop; render(); document.querySelector(".onboarding").scrollTop = t; },
  begin: () => { state.settings.onboardingDone = true; setup = false; tab = 0; haptic("MEDIUM"); const now = T(); for (const i of [...chosen]) { const { hint, ...x } = fromProvider(i); make(state, { ...x, startDateEpochDay: now }); } if (chosen.size) { tab = 1; } changed(chosen.size ? "Trage jetzt Beginn und Betrag nach." : ""); },
  example: () => { state = exampleState(state.settings); tab = 0; changed("Beispiel angelegt. Unter „Einstellungen“ kannst du alles zurücksetzen."); },
  theme: (k) => { state.settings.theme = k; changed(); },
  lockOn: () => { const pin = val("newpin"); if (!/^\d{4,8}$/.test(pin)) return toast("Die PIN braucht 4 bis 8 Ziffern."); state.settings.pinHash = hashPin(pin); try { Native?.setPrivacy?.({ on: true }); } catch {} changed("App-Sperre ist an."); },
  lockOff: () => { Object.assign(state.settings, { pinHash: null, biometricsEnabled: false }); try { Native?.setPrivacy?.({ on: false }); } catch {} changed("App-Sperre ist aus."); },
  reset: () => openModal('<h3>Alle Daten zurücksetzen?</h3><p>Verträge, Unterlagen und Einstellungen auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen. Sichere deine Daten vorher unter „Daten sichern“.</p><div class="row">' + btn("close", "Abbrechen") + btn("resetNow", "Alles löschen", "btn-danger") + "</div>"), resetNow: resetAll,
};

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab],[data-act]");
  if (!t) return;
  if (t.dataset.tab) { tab = Number(t.dataset.tab); page = ""; more = 6; query = ""; haptic(); return render(); }
  const [n, ...a] = t.dataset.act.split(":"); A[n]?.(...a);
});
document.addEventListener("change", async (e) => {
  const t = e.target, d = t.dataset;
  if (d.set) { state.settings[d.set] = t.checked; if (d.set === "remind" && t.checked) { saveState(state); if (!(await remind(true))) { state.settings.remind = false; toast("Erlaube Mitteilungen in den iOS-Einstellungen."); } } changed(); }
  else if (d.check) { const [id, k] = d.check.split(":"), c = byId(id); c.checklist = c.checklist.map((x) => (x.id === k ? { ...x, done: t.checked } : x)); haptic(); saveState(state); }
  else if (t.id === "rat") { const [h, mi] = t.value.split(":").map(Number); state.settings.remindMinute = Number.isFinite(h * 60 + mi) ? h * 60 + mi : 540; changed(); }
  else if (t.id === "order") { order = t.value; document.getElementById("list").innerHTML = contractList(); }
  else if (t.id === "lr") { keepSender(); cancelSheet(writing.c, t.value); }
  else if (t.id === "docfile" && t.files[0]) { const f = t.files[0], c = byId(page); t.value = ""; try { const { a } = await takeFile(f); c.attachments = [...c.attachments, a]; log(c, "Dokument abgelegt"); changed("Abgelegt.", true); } catch { toast("Die Datei lässt sich nicht öffnen."); } }
  else if (t.id === "bf" && t.files[0]) { const f = t.files[0]; t.value = ""; try { const { a } = await takeFile(f); pending = [{ ...a, label: "Bestätigung" }]; document.getElementById("bs").textContent = "Wird mit abgelegt."; } catch { toast("Die Datei lässt sich nicht öffnen."); } }
  else if (t.id === "jsonimp" && t.files[0]) { const f = t.files[0]; t.value = ""; importText(async () => { const b = new Uint8Array(await f.arrayBuffer()); if (isSealed(b)) throw new Error("Diese Fristenlotse-Sicherung ist verschlüsselt. Öffne sie oben mit dem Passwort."); return { p: readPayload(JSON.parse(new TextDecoder().decode(b))) }; }); }
  else if (t.id === "bkimp" && t.files[0]) { const f = t.files[0], pw = val("bkpw"); t.value = ""; if (!pw) return toast("Gib zuerst das Passwort der Sicherung ein."); importText(async () => openAll(new Uint8Array(await f.arrayBuffer()), pw)); }
  else if (t.id === "csvimp" && t.files[0]) { const f = t.files[0]; t.value = ""; const l = readTable(await f.text(), T()); if (!l.length) return toast("In der Tabelle fehlt eine Spalte „Anbieter“."); for (const x of l) make(state, x); changed(count(l.length, "Vertrag", "Verträge") + " eingelesen.", true); }
  if (t.closest("#cform")) { if (t.id === "cc" && writingNew()) { const c = CATEGORIES[t.value]; document.getElementById("cm").value = c[2]; document.getElementById("cv").value = c[3]; document.getElementById("cu").value = "MONTHS"; document.getElementById("cb").value = c[2] ? "END_OF_TERM" : t.value === "MIETE" ? "END_OF_MONTH" : "ANYTIME"; document.getElementById("cr").value = t.value === "VERSICHERUNG" ? "FIXED_EXTENSION" : "INDEFINITE_MONTHLY"; if (t.value === "VERSICHERUNG") document.getElementById("cw").value = 12; } preview(); }
});
/** Neues, leeres Formular: Der Bereich darf Laufzeit und Frist vorschlagen. */
const writingNew = () => document.querySelector(".modal-sheet h3")?.textContent === "Neuer Vertrag" && !document.querySelector(".modal-sheet > p.small");
document.addEventListener("input", (e) => { const t = e.target; if (t.id === "q") { query = t.value; document.getElementById("list").innerHTML = contractList(); } else if (t.id === "pq") document.getElementById("provs").innerHTML = provList(t.value); else if (t.id === "sn" && writing && document.getElementById("lt")) { const b = document.getElementById("lt"), l = b.value.split("\n\n"); if (l.length > 2) { l[l.length - 1] = t.value || "[Dein Name]"; b.value = l.join("\n\n"); } } else if (t.closest("#cform")) preview(); });

// ---------- Rahmen ----------
const chosen = new Set();
const START = ["Telekom", "Vodafone", "o2", "Netflix", "Spotify", "Amazon Prime", "Stadtwerke", "HUK-COBURG", "Allianz", "McFIT", "Deutschlandticket", "Wohnung"];
function renderOnboarding(app) {
  if (!setup) app.innerHTML = '<div class="onboarding"><div class="intro">' + leaf(T() + 9, "Handyvertrag", "Kündigen bis hier, in 9 Tagen", "is-soon") + '<h1>Keine Frist mehr verpassen</h1><p class="muted">Trage deine Verträge ein. Du siehst, bis wann du kündigen musst, und verschickst die Kündigung gleich von hier. Ohne Konto, ohne Werbung, auch ohne Internet.</p></div>' + btn("setup", "Los geht’s", "btn-primary btn-block big") + btn("example", "Mit Beispieldaten ansehen", "btn-block plain") + "</div>";
  else app.innerHTML = '<div class="onboarding"><h1>Was davon hast du?</h1><p class="muted">Tippe an, was passt. Beginn und Betrag trägst du danach ein.</p><div class="kinds">' + START.map((n) => PROVIDERS.findIndex((p) => p[0] === n)).map((i) => { const p = PROVIDERS[i], on = chosen.has(i); return '<button class="kind' + (on ? " on" : "") + '" data-act="choose:' + i + '" aria-pressed="' + on + '">' + ico(CATEGORIES[p[2]][1]) + (p[2] === "MIETE" ? "Mietwohnung" : p[0]) + "</button>"; }).join("") + '</div><div class="row">' + btn("unsetup", "Zurück") + btn("begin", chosen.size ? "Fertig" : "Ohne Auswahl weiter", "btn-primary grow") + "</div></div>";
}
function renderLock(app) {
  app.innerHTML = '<div class="lock-screen">' + icon("lock") + '<h2>Fristenlotse ist gesperrt</h2><input id="pin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" aria-label="PIN" style="max-width:220px;text-align:center;font-size:22px;letter-spacing:6px" /><p class="danger" id="pinerr"></p><div class="row-wrap" style="justify-content:center"><button class="btn btn-primary" id="unlock">Entsperren</button>' + (biometry && state.settings.biometricsEnabled ? '<button class="btn" id="bio">' + esc(biometry) + "</button>" : "") + "</div></div>";
  const open = () => { if (verifyPin(val("pin"), state.settings.pinHash)) { locked = false; render(); } else document.getElementById("pinerr").textContent = "Die PIN stimmt nicht."; };
  document.getElementById("unlock").onclick = open; document.getElementById("pin").onkeydown = (e) => { if (e.key === "Enter") open(); };
  const b = document.getElementById("bio"); if (b) b.onclick = biometric;
}
async function biometric() { try { if ((await Native?.authenticate?.({ reason: "Fristenlotse entsperren" }))?.ok) { locked = false; render(); } } catch {} }

const view = { at: "", top: 0 };
let shown = -1;
function render() {
  const app = document.getElementById("app"); view.top = document.getElementById("content")?.scrollTop ?? 0; applyTheme();
  if (locked) { closeModal(); return renderLock(app); }
  if (!state.settings.onboardingDone) return renderOnboarding(app);
  const c = tab === 1 && page ? byId(page) : null; if (tab === 1 && page && (!c || c.deletedAtMillis != null)) page = "";
  const tabs = [["sheet", "Fristen"], ["list", "Verträge"], ["letter", "Kündigen"], ["coins", "Kosten"], ["more", "Mehr"]], name = c && page ? c.providerName : tab === 4 && page ? PAGES.find((x) => x[0] === page)[2] : tabs[tab][1], near = upcoming(state, T()).filter((x) => !x.kept && x.days <= 7).length;
  app.innerHTML = '<header class="topbar">' + ((tab === 4 || tab === 1) && page ? '<button class="back" data-act="back" aria-label="Zurück">‹</button>' : "") + "<h1>" + esc(name) + '</h1></header><main class="content scroll" id="content">' + (c && page ? renderContract(c) : [renderDue, renderList, renderCancel, renderCosts, renderMore][tab]()) + '</main><nav class="tabbar" aria-label="Bereiche">' + tabs.map((x, i) => '<button class="tab' + (i === tab ? " active" : "") + '" data-tab="' + i + '"' + (i === tab ? ' aria-current="page"' : "") + ">" + ico(x[0]) + (i === 0 && near ? '<span class="pill">' + near + "</span>" : "") + x[1] + "</button>").join("") + "</nav>";
  const m = document.getElementById("content"), at = tab + page; if (at === view.at) m.scrollTop = view.top; view.at = at; shown = T(); if (c) showDocs();
}
render(); remind();
(async () => { try { const f = await Native?.features?.(); biometry = f?.biometry || ""; documents = Boolean(f?.documents); } catch {} try { await Native?.setPrivacy?.({ on: Boolean(state.settings.pinHash) }); } catch {} if (biometry && !document.querySelector(".modal-sheet") && !setup && (locked || page === "settings")) render(); if (locked && biometry && state.settings.biometricsEnabled) biometric(); })();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { if (state.settings.pinHash) { locked = true; render(); } } else if (shown !== T() && !document.querySelector(".modal-sheet") && !locked && !setup) { render(); remind(); } });
// Zugriff für die automatischen Aufnahmen (ci/demo.js); im Store-Build ist __demo nie gesetzt.
if (window.__demo) window.__gp = { exampleState, payload, readPayload, sealAll, openAll, readContract, takeText, storeDoc, readDoc, today: T, iso, A, get state() { return state; }, set state(v) { state = v; saveState(state); render(); }, go(t, k) { tab = t; page = typeof k === "string" ? k : ""; more = 6; month = 0; filter = "all"; query = ""; closeModal(); render(); } };
