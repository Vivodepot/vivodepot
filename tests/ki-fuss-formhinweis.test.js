'use strict';
/* Befund KI-FUSS-ANLAGE-TESTAMENT (HOCH, 07.11.2026): Der gedruckte Fuß der KI-Verfügung sagte in privat-de „Gedacht als Anlage zu
   einem Testament nach deutschem Recht.“ (Rechtsraum-Satz des Typs, tools/rechtsraum-de-modul.json). Das gedruckte Blatt reist ohne
   den Hinweis der Oberfläche (toolbarHinweis, nur am Bildschirm). Wer es nur beilegt, dessen Festlegungen gelten nicht: Ein
   Testament muss eigenhändig geschrieben und unterschrieben sein oder notariell beurkundet werden (§ 2247, § 2231 BGB). Das zeigt
   sich erst, wenn es nicht mehr zu korrigieren ist.

   Gehalten wird:
     (a) Klasse über die Rechtsraum-Module: Kein Hinweissatz (anlegen, fuss; Modul und Typ; jede Sprache) nennt das Blatt eine
         Anlage oder Beilage zum Testament, ohne im selben Satz den Formhinweis zu tragen.
     (b) Der gedruckte Fuß der KI-Verfügung in privat-de trägt den Formhinweis aus dem freigegebenen Kanon-Wortlaut (63e1cb9ae,
         strings:kiToolbarHinweis): ein bloß beigelegtes Blatt wird nicht Teil des Testaments.
     (c) Rot-Beweis: Der frühere Satz wird von (a) gefunden. Ein Satz mit Formhinweis wird nicht gefunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const ANLAGE = /Anlage zu (?:einem|Ihrem|ihrem) Testament|(?:beilegen|Beilage) zu(?:m| Ihrem) Testament|annex to (?:a|your) will|attach(?:ed|ment)? to (?:a|your) will/i;
const FORMHINWEIS = /nicht Teil (?:Ihres|des) Testaments|does not become part of (?:your|the) will/i;

function saetze(modul) {
  const out = [];
  const lesen = (hinweise, wo) => {
    if (!hinweise || typeof hinweise !== 'object') return;
    for (const [sp, h] of Object.entries(hinweise)) {
      if (!h || typeof h !== 'object') continue;
      for (const k of ['anlegen', 'fuss']) if (typeof h[k] === 'string') out.push({ wo: wo + '.' + sp + '.' + k, text: h[k] });
    }
  };
  lesen(modul.hinweise, 'hinweise');
  for (const [typ, t] of Object.entries(modul.typen || {})) lesen(t && t.hinweise, 'typen.' + typ + '.hinweise');
  return out;
}
function ohneFormhinweis(liste) {
  return liste.filter((s) => ANLAGE.test(s.text) && !FORMHINWEIS.test(s.text));
}

const MODULE = fs.readdirSync(path.join(REPO, 'tools')).filter((f) => /^rechtsraum-.*-modul\.json$/.test(f));

test('[KI-Fuß·Klasse] kein Hinweissatz eines Rechtsraum-Moduls nennt das Blatt eine Anlage zum Testament ohne Formhinweis', () => {
  assert.ok(MODULE.length >= 1, 'Vorbedingung: mindestens ein Rechtsraum-Modul');
  for (const f of MODULE) {
    const modul = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', f), 'utf8'));
    assert.deepEqual(ohneFormhinweis(saetze(modul)).map((s) => s.wo), [], f);
  }
});

test('[KI-Fuß·privat-de] der gedruckte Fuß der KI-Verfügung trägt den Formhinweis', () => {
  const { V } = ladeKern({ produkt: 'privat-de' });
  const reg = V.VORSORGE_MODULE.find((m) => m && m.instrumentTyp === 'ki-verfuegung');
  assert.ok(reg, 'Vorbedingung: KI-Modul');
  const fuss = V._dokFussSegmente(reg.dokAusgabe, reg).join(' | ');
  assert.match(fuss, FORMHINWEIS, fuss);
  assert.doesNotMatch(fuss.replace(FORMHINWEIS, ''), /Anlage zu einem Testament/, fuss);
});

test('[KI-Fuß·Rot-Beweis] der frühere Satz fällt, ein Satz mit Formhinweis nicht', () => {
  const frueher = { typen: { 'ki-verfuegung': { hinweise: {
    de: { fuss: 'Gedacht als Anlage zu einem Testament nach deutschem Recht.' },
    en: { fuss: 'Intended as an annex to a will under German law.', vorschlag: true },
  } } } };
  assert.deepEqual(ohneFormhinweis(saetze(frueher)).map((s) => s.wo),
    ['typen.ki-verfuegung.hinweise.de.fuss', 'typen.ki-verfuegung.hinweise.en.fuss']);
  const mit = { hinweise: { de: { fuss: 'Als Anlage zu einem Testament gedacht; ein bloß beigelegtes Blatt wird nicht Teil Ihres Testaments.' } } };
  assert.deepEqual(ohneFormhinweis(saetze(mit)), []);
});

// (d) Im erzeugten PDF (jsPDF-Stub wie tests/s9-dokument-datei.test.js): Der Fuß der KI-Verfügung steht im PDF und trägt den
//     Formhinweis; der frühere Satz „Anlage zu einem Testament“ steht nirgends im PDF. Rot gegen den früheren Fuß.
function stubPdf() {
  const texte = [];
  let seiten = 1;
  return {
    internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 }, getNumberOfPages: () => seiten },
    setFont() {}, setFontSize() {}, setPage() {}, setTextColor() {}, setDrawColor() {}, setLineWidth() {}, line() {},
    splitTextToSize: (s) => String(s == null ? '' : s).split('\n'),
    addPage() { seiten += 1; },
    text(t) { (Array.isArray(t) ? t : [t]).forEach((x) => texte.push(String(x))); },
    _joined: () => texte.join('\n'),
  };
}

test('[KI-Fuß·PDF] das erzeugte PDF der KI-Verfügung trägt im Fuß den Formhinweis, nicht „Anlage zu einem Testament“', async () => {
  const { V } = ladeKern({ produkt: 'privat-de', Blob });
  await V.depotAnlegen('KI-Fuss-Test-2026!');
  V.akteurSelbstErklaeren('Testerin');
  const d = V.getData();
  d.sektoren.identity = { givenName: 'Elisabeth', familyName: 'Beispiel', birthDate: '1958-03-14' };
  d.sektoren.advanceCare = { provisionInstruments: [{ id: 'ki-1', instrument: 'ki-verfuegung' }] };
  V.setData(d);
  const doc = stubPdf();
  V.zeichneDokumentPdf(doc, 'ki-verfuegung', 'ki-1');
  const t = doc._joined().replace(/\s+/g, ' ');
  assert.doesNotMatch(t, /Anlage zu einem Testament/, 'der frühere Satz steht nicht im PDF');
  const reg = V.VORSORGE_MODUL_BY_ID['ki-verfuegung'];
  const fuss = V._dokFussSegmente(reg.dokAusgabe, reg).filter((s) => FORMHINWEIS.test(s));
  assert.ok(fuss.length, 'Vorbedingung: ein Fuß-Segment trägt den Formhinweis');
  for (const s of fuss) assert.ok(t.includes(s.replace(/\s+/g, ' ')), 'Fuß-Segment steht im PDF: ' + s);
});
