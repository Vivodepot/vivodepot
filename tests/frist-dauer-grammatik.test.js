'use strict';
/* Nachtrag 13.12.2026 zu U2-ADR-307/309 — Fristdauer als geschlossene Grammatik, Apostroph als Tausendertrenner,
   Prüfblatt-Termine über die Rechtsraum-Überlagerung.

   Vorher kannte der Kern fünf feste Dauern (P3WERKTAGE, P3W, P6W, P1M, P2M) mit deutschen Normen als Kommentar.
   Ein Rechtsraum-Modul mit einer anderen Dauer (z. B. drei Monate, zwei Tage) wurde abgewiesen. Jetzt gilt
   P<n>D | P<n>W | P<n>M | P<n>WERKTAGE mit n von 1 bis 99; die Norm steht im Template (`quelle`), nicht im Kern.

     1  die fünf bisherigen Dauern rechnen dieselben Daten wie vorher (DE unverändert)
     2  P3M und P2D werden angenommen und gerechnet; was nicht in die Grammatik passt, wird benannt und abgewiesen
     3  ein Rechtsraum-Modul mit P3M kommt über den Einlass
     4  das Apostroph ist ein erlaubter Tausendertrenner (CLDR de_CH, fr_CH, it_CH) und gruppiert Zahlen
     5  der Prüfblatt-Terminweg (prueftermineFristen) liest die Überlagerung vor der Feldregel, wie der Feldhinweis

   Rot-Beweis: vor dem Wagen fehlt _fristDauerRechner (1, 2), weist der Einlass P3M ab (3), verwirft der
   Textsatz-Prüfer das Apostroph (4) und rechnet das Prüfblatt mit der Feldregel (5). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

function frisch() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  return V;
}

test('[Frist-Grammatik·Bestand] die fünf bisherigen Dauern rechnen dieselben Daten wie vorher', () => {
  const V = frisch();
  assert.equal(typeof V._fristDauerRechner, 'function', '_fristDauerRechner fehlt');
  const ab = '2026-01-30';   // ein Freitag, Monatsende
  const erwartet = {
    P3WERKTAGE: '2026-02-04',   // Mo, Di, Mi
    P3W: '2026-02-20',
    P6W: '2026-03-13',
    P1M: '2026-02-28',          // Monatsende statt Überlauf in den März
    P2M: '2026-03-30',
  };
  for (const [dauer, datum] of Object.entries(erwartet)) {
    assert.equal(V._fristDauerRechner(dauer)(ab), datum, dauer);
    assert.ok(V.feldFristRegelPruefen({ dauer, quelle: 'x' }).regel, dauer + ' angenommen');
  }
});

test('[Frist-Grammatik·Werktage] welche Wochentage nicht zählen, sagt das Rechtsraum-Modul; ohne die Angabe gibt es kein Datum', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { testProduktText } = require('./produkt-test-backen.js');
  const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
  const text = testProduktText(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), { slug: PRODUKTE[0].slug });
  const mit = (aendern) => {
    const neu = text.replace(/(\nconst AB_WERK_RECHTSRAUM_PRODUKT = )(.*)(;\n)/, (z, a, liste, b) => {
      const module = JSON.parse(liste);
      module.forEach((m) => aendern(m.regeln));
      return a + JSON.stringify(module).replace(/</g, '\\u003c') + b;
    });
    assert.notEqual(neu, text, 'Vorbedingung: das Modul ist geändert');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frist-werktage-'));
    try {
      fs.writeFileSync(path.join(dir, 'vivodepot.html'), neu);
      return ladeKern({ htmlPfad: path.join(dir, 'vivodepot.html') }).V._fristDauerRechner('P3WERKTAGE')('2026-01-30');   // ein Freitag
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  assert.equal(mit((r) => { r.arbeitsfreieWochentage = [7]; }), '2026-02-03', 'nur der Sonntag frei: Sa, Mo, Di');
  assert.equal(mit((r) => { r.arbeitsfreieWochentage = [5, 6]; }), '2026-02-03', 'Freitag und Samstag frei: So, Mo, Di');
  assert.equal(mit((r) => { delete r.arbeitsfreieWochentage; }), null);
  assert.equal(mit((r) => { r.arbeitsfreieWochentage = [1, 2, 3, 4, 5, 6, 7]; }), null, 'eine Woche ohne Werktag weist das Modul ab');
});

test('[Frist-Grammatik·Monatsende] fehlt der Tag im Zielmonat, gilt das Monatsende; sonst derselbe Tag', () => {
  const V = frisch();
  assert.equal(V._fristDauerRechner('P1M')('2026-01-31'), '2026-02-28');
  assert.equal(V._fristDauerRechner('P1M')('2028-01-31'), '2028-02-29');   // Schaltjahr
  assert.equal(V._fristDauerRechner('P1M')('2026-03-31'), '2026-04-30');
  assert.equal(V._fristDauerRechner('P12M')('2028-02-29'), '2029-02-28');
  assert.equal(V._fristDauerRechner('P1Y')('2028-02-29'), '2029-02-28');
  // Gegenbeispiel: der Tag gibt es im Zielmonat, also bleibt er
  assert.equal(V._fristDauerRechner('P1M')('2026-01-15'), '2026-02-15');
  assert.equal(V._fristDauerRechner('P1M')('2026-01-28'), '2026-02-28');
});

test('[Frist-Grammatik·Monatsende·Rot-Beweis] die alte Rechnung (setUTCMonth) läuft in den März über', () => {
  const alt = (roh, m) => { const d = new Date(roh + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + m); return d.toISOString().slice(0, 10); };
  assert.equal(alt('2026-01-31', 1), '2026-03-03');
  assert.notEqual(alt('2026-01-31', 1), frisch()._fristDauerRechner('P1M')('2026-01-31'));
});

test('[Frist-Grammatik·Neu] P3M und P2D werden angenommen; Dauern außerhalb der Grammatik werden benannt', () => {
  const V = frisch();
  assert.equal(V._fristDauerRechner('P3M')('2026-01-15'), '2026-04-15');
  assert.equal(V._fristDauerRechner('P2D')('2026-12-31'), '2027-01-02');
  assert.equal(V._fristDauerRechner('P99WERKTAGE')('2026-01-30') > '2026-06-01', true);
  for (const falsch of ['P7Q', 'P0D', 'P100D', 'p3m', 'P3J', 'P03M', 'P3 M', '', null, 3]) {
    assert.equal(V._fristDauerRechner(falsch), null, String(falsch));
    const r = V.feldFristRegelPruefen({ dauer: falsch, quelle: 'x' });
    assert.equal(r.regel, null, String(falsch));
    assert.notEqual(r.verworfen, null, 'benannt: ' + String(falsch));
  }
});

test('[Frist-Grammatik·Einlass] ein Rechtsraum-Modul mit P3M kommt über den Einlass', async () => {
  const V = frisch();
  const modul = {
    modulTyp: 'rechtsraum', sprache: 'de', rechtsraum: 'FR', moduleVersion: 1,
    typen: { 'enduring-power-of-attorney': { katalogVersion: 1, wortlaut: null } },
    felder: { 'erbe.ausschlagungsfrist': { fristRegel: { dauer: 'P3M', quelle: 'PRÜF-FIXTURE, keine Rechtsaussage' } } },
  };
  const r = await einlassenSigniert(V, JSON.stringify(modul));
  assert.equal(r.angenommen, true, JSON.stringify(r));
});

test('[Frist-Grammatik·Apostroph] das Apostroph ist ein erlaubter Tausendertrenner und gruppiert', () => {
  const V = frisch();
  const verworfene = [];
  const regeln = V._textsatzRegelnPruefen({ tausendertrenner: "'", dezimaltrenner: '.' }, verworfene);
  assert.deepEqual(verworfene, []);
  assert.equal(regeln.tausendertrenner, "'");
  assert.equal(V.zahlAnzeigen(1234567.5, { regeln, stellen: 2 }), "1'234'567.50");
});

function terminFeld(V) {
  for (const s of V.SEKTOREN) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) {
    if (f.fristRegel && V.feldHatMarke(s.id, f.id, 'frist')) return { sektor: s.id, feld: f };
  }
  return null;
}

test('[Frist-Grammatik·Prüfblatt] der Terminweg liest die Überlagerung vor der Feldregel', () => {
  const V = frisch();
  const t = terminFeld(V);
  assert.ok(t, 'kein Feld mit Frist-Marke und Fristregel im Kern');
  const d = V.getData();
  d.sektoren = d.sektoren || {};
  d.sektoren[t.sektor] = { [t.feld.id]: '2026-08-03' };
  if (t.feld.fristRegel.abFeld) d.sektoren[t.sektor][t.feld.fristRegel.abFeld] = '2026-08-03';
  const jetzt = new Date('2026-08-04T12:00:00Z');
  const termine = () => JSON.stringify(V.prueftermineFristen(jetzt));
  V.rechtsraumFristUeberlagerungSetzen(null);
  const ohne = termine();
  assert.notEqual(V.prueftermineFristen(jetzt).length, 0, 'ohne Überlagerung steht der Termin im Prüfblatt');
  const dauer = t.feld.fristRegel.dauer === 'P2D' ? 'P5D' : 'P2D';
  V.rechtsraumFristUeberlagerungSetzen({ felder: { [t.sektor + '.' + t.feld.id]: { fristRegel: { dauer, quelle: 'x' } } } });
  const mit = termine();
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.notEqual(mit, ohne, 'die Überlagerung ändert den Termin');
  assert.equal(termine(), ohne, 'ohne Überlagerung wieder der Stand der Feldregel');
});
