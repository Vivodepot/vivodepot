'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Test — Papier-Notfallkarte (Teil 4, Schnitt 4.2)
   ────────────────────────────────────────────────────────────────────────
   PDF-Karte über die T3-Export-Schicht (jsPDF) mit Kern-Akut-Daten + QR. Gleiche
   Allowlist wie Cache/QR. Datenebene rein/testbar; das Zeichnen ist headless
   abgesichert (kein Wurf ohne jsPDF), genau wie der Situationsblatt-PDF-Pfad.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'pw';
async function frischMitDepot() {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}

// Minimaler jsPDF-Doppelgänger, der die Zeichen-Aufrufe protokolliert.
// N2 Zug 3 („Drei Verdrahtungen", 08.08.2026): drawCardSheet bricht jetzt um
// (wie drawFlowSheet) — addPage/getNumberOfPages/setPage nachgezogen, sonst simuliert der
// Doppelgänger eine jsPDF-Fassung, die es nicht gibt.
function fakeDoc() {
  const calls = [];
  let seiten = 1;
  return {
    calls,
    internal: { pageSize: { getWidth: () => 105, getHeight: () => 148 }, getNumberOfPages: () => seiten },
    setFont() {}, setFontSize() {}, setTextColor() {}, setDrawColor() {}, setLineWidth() {},
    line() {}, splitTextToSize: (t) => [String(t)],
    text(t) { calls.push('TXT:' + String(t)); },
    addImage() { calls.push('IMG'); },
    addPage() { seiten += 1; calls.push('PAGE:' + seiten); },
    setPage() {},
  };
}

test('1) cardMeta: Name + Datum', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  const meta = V.cardMeta();
  assert.equal(meta.name, 'Maria Mustermann');
  assert.match(meta.datum, /^\d{2}\.\d{2}\.\d{4}$/);
});

// U2-ADR-277: cardMeta() komponierte bis dahin fest [givenName, familyName, secondLastName] — die einzige
// Namens-Kompositionsstelle, die U2-ADR-256 nicht erfasst hatte. Diese Probe prüft die WIRKUNG (die Karte achtet
// identity.displayFamilyNameFirst), nicht den Quelltext der Zeile — ein künftiger Umbau, der die Einstellung wieder
// ignoriert, macht sie rot. Rot-Beweis: die Gegenprobe darunter mit derselben Karte ohne das Feld.
test('[U2-ADR-277] cardMeta achtet displayFamilyNameFirst — dieselbe Einstellung, die überall sonst gilt', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('identity', 'givenName', 'Wei');
  V.sektorFeldSetzen('identity', 'familyName', 'Zhang');
  V.sektorFeldSetzen('identity', 'displayFamilyNameFirst', true);
  assert.equal(V.cardMeta().name, 'Zhang Wei',
    'mit gesetztem Flag muss der Nachname zuerst stehen — wie an jeder anderen Namensstelle');
});

test('[U2-ADR-277·Gegenprobe] ohne displayFamilyNameFirst bleibt die Karte bytegleich zur alten Formel', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'García');
  V.sektorFeldSetzen('identity', 'secondLastName', 'López');
  assert.equal(V.cardMeta().name, 'Maria García López',
    'bestehende Depots ohne das Feld dürfen sich nicht bewegen — dieselbe Auflage wie bei U2-ADR-256 selbst');
});

test('2) drawCardSheet schreibt die Akut-Zeilen ins Dokument', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const doc = fakeDoc();
  V.drawCardSheet(doc, V.cardModel(), V.cardMeta(), null);
  const txt = doc.calls.join('|');
  assert.ok(txt.includes(V.STRINGS.notfallKarteBand), 'Titel im Band (Zielbild S6: keine Versalien)');
  assert.ok(txt.includes('Maria'), 'Wert');
  assert.ok(txt.includes('A+'), 'Blutgruppe');
});

test('3) QR wird eingebettet, wenn eine DataURL übergeben wird', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const ohne = fakeDoc();
  V.drawCardSheet(ohne, V.cardModel(), V.cardMeta(), null);
  assert.ok(!ohne.calls.includes('IMG'), 'ohne DataURL kein Bild');
  const mit = fakeDoc();
  V.drawCardSheet(mit, V.cardModel(), V.cardMeta(), 'data:image/png;base64,AAAA');
  assert.ok(mit.calls.includes('IMG'), 'mit DataURL ein QR-Bild');
});

test('4) flowCardPdf wirft nicht — ohne Daten Hinweis, ohne jsPDF Hinweis', async () => {
  const { V } = await frischMitDepot();
  assert.doesNotThrow(() => V.flowCardPdf());        // leer → Toast
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  assert.doesNotThrow(() => V.flowCardPdf());        // Daten, aber keine jsPDF im Harness → Toast
});

test('5) Karte nutzt dieselbe Akut-Allowlist wie Cache/QR (gemeinsame Quelle)', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  // Die Karte zeichnet exakt cardModel — keine eigene Feldliste.
  const doc = fakeDoc();
  V.drawCardSheet(doc, V.cardModel(), V.cardMeta(), null);
  const modell = V.cardModel();
  for (const z of modell) assert.ok(doc.calls.join('|').includes(z.wert), 'Allowlist-Wert auf der Karte: ' + z.wert);
});

test('6) read-only: Kartenbau verändert die Laufzeitdaten nicht', async () => {
  const { V } = await frischMitDepot();
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const vorher = JSON.stringify(V.getData());
  V.cardMeta(); V.flowCardPdf();
  assert.equal(JSON.stringify(V.getData()), vorher);
});

// A sheet that keeps every text and area with page and place, with real line breaks. What is drawn after the last hairline of a page is its footer.
function paperDoc() {
  const W = 105, H = 148, drawn = [];
  let pages = 1, page = 1, size = 10;
  const wide = (s) => String(s).length * size * 0.5 * 25.4 / 72;
  const lines = (s, w) => String(s == null ? '' : s).split('\n').flatMap((para) => para.split(' ').reduce((out, word) => {
    const last = out[out.length - 1];
    if (last !== undefined && wide(last + ' ' + word) <= w) out[out.length - 1] = last + ' ' + word; else out.push(word);
    return out;
  }, []));
  const add = (kind, y, more) => drawn.push(Object.assign({ kind, page, y }, more));
  const doc = {
    internal: { scaleFactor: 72 / 25.4, pageSize: { getWidth: () => W, getHeight: () => H }, getNumberOfPages: () => pages },
    setFont() {}, setFontSize(n) { size = n; }, setTextColor() {}, setDrawColor() {}, setLineWidth() {}, setFillColor() {}, getFontSize: () => size,
    getTextWidth: wide, splitTextToSize: lines, addPage() { pages += 1; page = pages; }, setPage(p) { page = p; },
    addImage: (d, f, x, y, w, h) => add('image', y + h), rect: (x, y, w, h) => add('band', y + h), line: (x, y) => add('line', y),
    roundedRect: (x, y, w, h) => add('area', y + h, { top: y }),
    text(t, x, y, o) { if (!(o && o.renderingMode === 'invisible')) for (const s of [].concat(t)) add('text', y, { text: String(s).replace(/\u00a0/g, ' ') }); },
  };
  return { doc, H, content() {
    return Array.from({ length: pages }, (_, i) => {
      const all = drawn.filter((d) => d.page === i + 1), foot = all.map((d) => d.kind).lastIndexOf('line');
      return { edge: all[foot].y, content: all.slice(0, foot), footer: all.slice(foot) };
    });
  } };
}
const CONTACTS_LABEL = 'Notfallkontakte';
const people = (n, address) => Array.from({ length: n }, (_, i) => Object.assign({ name: 'Vorname Nachname' + (100 + i), tel: '030 ' + (4711000 + i) },
  address ? { adresse: 'Lange Straße ' + (500 + i) + ', Hinterhaus, 12345 Musterstadt am See, Klingel ' + (700 + i) } : {}));
const CONTACT_CASES = [1, 13, 21, 30].flatMap((n) => [[n + ' contacts', people(n, false)], [n + ' contacts with address', people(n, true)]])
  .concat([['one contact, very long address', [{ name: 'Vorname Nachname', tel: '030 4711', adresse: Array.from({ length: 400 }, (_, i) => 'Weg' + (1000 + i)).join(' ') }]]])
  .flatMap(([name, list]) => [[name, list, null], [name + ', QR', list, 'data:image/png;base64,AAAA']]);
// What is wrong with the card for these contacts, as a list; empty: nothing.
function contactFaults(V, list, qr) {
  const paper = paperDoc(), faults = [];
  V.drawCardSheet(paper.doc, [{ sektor: 'contacts', feld: 'emergencyContacts', label: CONTACTS_LABEL, wert: list.map((k) => k.name).join('; '), kontakte: list }],
    { name: 'Maria Mustermann', datum: '23.12.2026' }, qr);
  const pages = paper.content(), texts = pages.flatMap((p) => p.content.filter((d) => d.kind === 'text').map((d) => d.text)), all = texts.join(' ');
  for (const k of list) for (const part of [k.name, k.tel, k.adresse]) {
    if (part && all.split(part).length !== 2) faults.push('not exactly once: ' + part.slice(0, 40));
  }
  let areas = 0;
  pages.forEach((p, i) => {
    for (const d of p.content) if (d.y > p.edge) faults.push('page ' + (i + 1) + ', below the footer line: ' + d.kind + ' ' + (d.text || ''));
    for (const d of p.footer) if (d.y > paper.H) faults.push('page ' + (i + 1) + ', off the page: ' + d.kind);
    p.content.forEach((d, at) => {
      if (d.kind !== 'area') return;
      areas += 1;
      const before = p.content[at - 1];
      if (!before || before.text !== CONTACTS_LABEL || before.y > d.y) faults.push('page ' + (i + 1) + ', part without its label');
    });
  });
  const labels = texts.filter((t) => t === CONTACTS_LABEL).length;
  if (labels !== Math.max(1, areas)) faults.push('labels: ' + labels + ', parts: ' + areas);
  return { faults, areas, pages: pages.length };
}

test('7) many contacts: each name, number and address once, nothing below the footer, each part under its label', () => {
  const { V } = ladeKern();
  for (const [name, list, qr] of CONTACT_CASES) assert.deepEqual(contactFaults(V, list, qr).faults, [], name);
  assert.ok(contactFaults(V, people(30, true), null).areas > 1, 'the long list is drawn in parts');
});

test('7·red proof) without the parts a list higher than the page runs below the footer', () => {
  const { gefuelltLesen } = require('../tools/lib/ab-werk-listen.js');
  const text = gefuelltLesen(path.join(__dirname, '..', 'vivodepot.html')), rule = 'if (height + LABEL > bottom - top) {';
  assert.equal(text.split(rule).length, 2, 'the rule stands in the core exactly once');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'card-contacts-'));
  try {
    fs.writeFileSync(path.join(folder, 'vivodepot.html'), text.replace(rule, 'if (false) {'));
    const { V } = ladeKern({ htmlPfad: path.join(folder, 'vivodepot.html'), backen: true });
    const red = CONTACT_CASES.filter(([, list, qr]) => contactFaults(V, list, qr).faults.some((f) => f.includes('below the footer line'))).map(([name]) => name);
    const high = CONTACT_CASES.filter(([, list]) => list.length >= 21 || (list[0].adresse && list.length >= 13) || (list[0].adresse || '').length > 1000).map(([name]) => name);
    assert.deepEqual(red, high);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

// The page flowCardPdf asks the PDF library for.
async function cardPage(opts) {
  const asked = [];
  const { V } = ladeKern(Object.assign({ jspdf: { jsPDF: function (o) { asked.push(o); throw new Error('page recorded'); } } }, opts));
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  try { V.flowCardPdf({ trotzdem: true, zweck: 'aufbewahren' }); } catch (e) { if (e.message !== 'page recorded') throw e; }
  return asked;
}
test('8) without an appearance the card keeps its format; with one the appearance decides', async () => {
  const { gefuelltLesen } = require('../tools/lib/ab-werk-listen.js');
  const own = JSON.parse(fs.readFileSync(require('../tools/lib/vier-produkte.js').ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8')), card = { unit: 'mm', format: 'a6' };
  assert.deepEqual(await cardPage(), [card]);
  assert.deepEqual(await cardPage({ ohneErscheinungsbild: true }), [card]);
  own.pdf.blatt.notfallkarte.format = 'a5';
  assert.deepEqual(await cardPage({ erscheinungsbildModul: own }), [{ unit: 'mm', format: 'a5' }]);
  // Red proof: without the format of the module the PDF library would take its own.
  const text = gefuelltLesen(path.join(__dirname, '..', 'vivodepot.html')), rule = ", 'mm', null, _CARD_SHEET.format)";
  assert.equal(text.split(rule).length, 2);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'card-format-'));
  try {
    fs.writeFileSync(path.join(folder, 'vivodepot.html'), text.replace(rule, ", 'mm')"));
    assert.deepEqual(await cardPage({ ohneErscheinungsbild: true, htmlPfad: path.join(folder, 'vivodepot.html'), backen: true }), [{ unit: 'mm' }]);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
