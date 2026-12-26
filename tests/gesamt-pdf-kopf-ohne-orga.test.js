'use strict';
/* Oben die Person, unten die Orga-Angaben (Produktentscheidung 13.11.2026). Jedes Gesamt-PDF (drawFlowSheet: Gesamt-PDF,
   Patientenkurzakte, Anlass-PDF) trägt unter dem Titel keinen Vermerk mehr: weder „Erstellt mit …“ noch die Fassung noch den
   Hinweis zur Vollständigkeit. Diese Angaben stehen im Fuß jeder Seite, die Fassung dort genau einmal.
   Belegt: [Kopf·Orga] (Seite 1 oberhalb des ersten Abschnitts), [Fuß·Fassung] (einmal im Fuß), [Fuß·Hinweis] (Vollständigkeit im
   Fuß), [Kopf·Orga·Rot-Beweis] (der frühere Kopf-Vermerk wird erkannt). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

// jsPDF-Stub: sammelt jeden text()-Aufruf mit seiner Seite, in der Reihenfolge des Zeichnens.
function fakeDoc() {
  let seiten = 1, aktuelle = 1;
  const texte = [];
  return {
    internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 }, getNumberOfPages: () => seiten },
    setFont() {}, setFontSize() {}, setTextColor() {}, setDrawColor() {}, setLineWidth() {}, line() {},
    splitTextToSize: (s) => [String(s == null ? '' : s)],
    addPage() { seiten += 1; aktuelle = seiten; },
    setPage(p) { aktuelle = p; },
    text(t) { (Array.isArray(t) ? t : [t]).forEach((x) => texte.push({ seite: aktuelle, text: String(x) })); },
    _texte: () => texte,
  };
}
async function depot() {
  const { V } = ladeKern();
  await V.depotAnlegen('kopf-ohne-orga-2026');
  V.akteurSelbstErklaeren('Maria Mustermann');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  return V;
}
// Die Texte von Seite 1 vor dem ersten Abschnitt (erste Bereichsüberschrift des Modells).
function vorErstemAbschnitt(doc, modell) {
  const erster = modell.bereiche.find((b) => !b.leer && b.titel);
  const t = doc._texte();
  const i = t.findIndex((x) => x.text === erster.titel);
  assert.ok(i > 0, 'Positivkontrolle: der erste Abschnitt steht im PDF');
  return t.slice(0, i).map((x) => x.text);
}
const orgaFunde = (V, texte) => {
  const erstellt = V.STRINGS.ausgabeErstelltMit ? String(V.STRINGS.ausgabeErstelltMit).split('{')[0].trim() : 'Erstellt mit';
  const fassung = String(V.STRINGS.pdfHerkunftVersion || '').split('{')[0].trim();
  return texte.filter((x) => (erstellt && x.includes(erstellt)) || (fassung && x.includes(fassung)));
};

test('[Kopf·Orga] Seite 1 trägt oberhalb des ersten Abschnitts keinen Orga-Vermerk', async () => {
  const V = await depot();
  const modell = V.vollDepotModell({ sensibel: true });
  const doc = fakeDoc();
  V.drawFlowSheet(doc, 'depot', modell, Object.assign(V.vollDepotPdfMeta(), { zurueckgehaltenAnzahl: 2 }));
  const oben = vorErstemAbschnitt(doc, modell);
  assert.deepEqual(orgaFunde(V, oben), [], 'oben: ' + oben.join(' | '));
  assert.ok(!oben.some((x) => x.includes(String(V.STRINGS.pdfHerkunftTeilauszugMehrere).split('{')[0].trim())), 'kein Hinweis zur Vollständigkeit oben');
});

test('[Fuß·Fassung] die Fassung steht im Fuß, genau einmal je Seite', async () => {
  const V = await depot();
  const doc = fakeDoc();
  V.drawFlowSheet(doc, 'depot', V.vollDepotModell({ sensibel: true }), V.vollDepotPdfMeta());
  const fassung = String(V.STRINGS.pdfHerkunftVersion).replace('{version}', V.BUILD_VERSION);
  const seiten = doc.internal.getNumberOfPages();
  for (let p = 1; p <= seiten; p++) {
    const n = doc._texte().filter((x) => x.seite === p && x.text.includes(fassung)).length;
    assert.equal(n, 1, 'Seite ' + p + ': Fassung ' + n + '-mal');
  }
});

test('[Fuß·Hinweis] der Hinweis zur Vollständigkeit steht im Fuß', async () => {
  const V = await depot();
  const doc = fakeDoc();
  V.drawFlowSheet(doc, 'depot', V.vollDepotModell({ sensibel: true }), Object.assign(V.vollDepotPdfMeta(), { zurueckgehaltenAnzahl: 0 }));
  const fuss = V.pdfFussText(Object.assign(V.vollDepotPdfMeta(), { hinweise: [V.STRINGS.pdfHerkunftVollstaendig] }));
  assert.ok(fuss.includes(V.STRINGS.pdfHerkunftVollstaendig), fuss);
  assert.ok(doc._texte().some((x) => x.text.includes(V.STRINGS.pdfHerkunftVollstaendig)), 'der Hinweis ist gezeichnet');
});

test('[Kopf·Orga·Rot-Beweis] der frühere Kopf-Vermerk unter dem Titel wird erkannt', async () => {
  const V = await depot();
  const frueher = ['Gesamt-PDF', 'Maria Mustermann', V.STRINGS.ausgabeErstelltMit.replace('{urheberin}', 'Vivodepot') + ' · '
    + String(V.STRINGS.pdfHerkunftVersion).replace('{version}', 'v1.0')];
  assert.equal(orgaFunde(V, frueher).length, 1);
  assert.deepEqual(orgaFunde(V, ['Gesamt-PDF', 'Maria Mustermann']), []);
});
