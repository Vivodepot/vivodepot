'use strict';
/* Befund RR-FRIST-KERNSTART (19.12.2026, HOCH): trägt ein Ab-Werk-Rechtsraum-Modul an einem Feld eine `fristRegel`, startet
   der Kern nicht. Die Saat (`_rechtsraumAbWerkListenSeed`, beim Laden ausgewertet) prüft das Modul, die Prüfung liest die
   Dauer-Grammatik — und die stand als `const` weiter unten im selben Skript (TDZ: ReferenceError beim Laden).

     1  der Kern startet mit einer Frist am Feld eines Ab-Werk-Rechtsraum-Moduls, und die Frist gilt (P36M)
     2  dasselbe Feld mit einer Dauer in Jahren (P3Y): angenommen, gerechnet wie 36 Monate
     3  Jahre rechnen auf das Monatsende, wenn der Tag im Zieljahr fehlt (29.02. + 1 Jahr → 28.02.)
     4  Klassen-Fall: ein Modul, das an Feldern jede Dauer-Einheit der Grammatik und jede erlaubte Angabe der
        `fristRegel` (abFeld, beide Kennungsformen) trägt, dazu einen Gültigkeits-Vorschlag — der Kern startet,
        jede Regel gilt
     5  Schema und Kern kennen dieselben Einheiten

   Das Modul entsteht in der Probe (aus dem gebackenen Standardprodukt, Region AB_WERK_RECHTSRAUM_PRODUKT), keine
   Moduldatei im Repo wird geändert. Rot-Beweis: vor dem Fix werfen 1, 2 und 4 beim Laden ReferenceError
   (FELD_FRIST_DAUER_FORM), mit der Grammatik ohne Y sind 2 und 3 rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, _standardProduktBaken } = require('./load-kern.js');

const REGION = /(\/\* AB_WERK_RECHTSRAUM_PRODUKT:BEGIN \*\/\n)const AB_WERK_RECHTSRAUM_PRODUKT = (.*);\n(\/\* AB_WERK_RECHTSRAUM_PRODUKT:END \*\/)/;
const KENNUNG = 'finance.debtorRegisterOrderDate';
const HEUTE = new Date('2026-12-19T12:00:00Z');

/* Das Standardprodukt, mit `aendern(module)` an den Ab-Werk-Rechtsraum-Modulen; geladen genau als dieser Text. */
function kernMitRechtsraum(aendern) {
  // KERN_HTML_PATH: der Rot-Beweis gegen eine ältere Fassung des Kerns (wie bei ladeKern).
  const roh = fs.readFileSync(process.env.KERN_HTML_PATH || path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const gebacken = _standardProduktBaken(roh);
  const m = REGION.exec(gebacken);
  assert.ok(m, 'Region AB_WERK_RECHTSRAUM_PRODUKT nicht gefunden — die Probe misst nichts');
  const module = JSON.parse(m[2]);
  assert.ok(Array.isArray(module) && module.length > 0, 'das Standardprodukt trägt kein Rechtsraum-Modul');
  aendern(module);
  const text = gebacken.replace(REGION, (_, a, __, e) => a + 'const AB_WERK_RECHTSRAUM_PRODUKT = ' + JSON.stringify(module) + ';\n' + e);
  const verz = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-frist-kernstart-'));
  const datei = path.join(verz, 'kern.html');
  fs.writeFileSync(datei, text);
  try {
    const { V } = ladeKern({ htmlPfad: datei, backen: false });   // der Text ist oben schon gebacken
    V.setData(V.leeresDepot());
    return { V, modul: module[0] };
  } finally {
    fs.rmSync(verz, { recursive: true, force: true });
  }
}

function fristSetzen(module, kennung, regel) {
  const m = module[0];
  m.felder = m.felder || {};
  m.felder[kennung] = Object.assign({}, m.felder[kennung] || {}, { fristRegel: regel });
}

function rechtsraumSetzen(V, modul) {
  V.getData().rechtsraum = modul.rechtsraum;
}

test('[RR-FRIST-KERNSTART·1] der Kern startet mit einer Frist am Feld eines Ab-Werk-Rechtsraum-Moduls, die Frist gilt', () => {
  const { V, modul } = kernMitRechtsraum((module) => fristSetzen(module, KENNUNG, { dauer: 'P36M', quelle: 'Fundstelle der Probe' }));
  rechtsraumSetzen(V, modul);
  const regel = V._rechtsraumFristRegel(KENNUNG);
  assert.ok(regel, 'die Frist des Ab-Werk-Moduls gilt nicht');
  assert.equal(regel.dauer, 'P36M');
  const hinweis = V._fristHinweisFuerFeld({ id: 'debtorRegisterOrderDate' }, null, { debtorRegisterOrderDate: '2026-03-15' }, HEUTE, KENNUNG);
  assert.ok(hinweis.includes('2029-03-15'), 'Fälligkeit nicht 36 Monate nach dem Datum: ' + hinweis);
});

test('[RR-FRIST-KERNSTART·2] P3Y am selben Feld: angenommen, gerechnet wie 36 Monate', () => {
  const { V, modul } = kernMitRechtsraum((module) => fristSetzen(module, KENNUNG, { dauer: 'P3Y', quelle: 'Fundstelle der Probe' }));
  rechtsraumSetzen(V, modul);
  assert.equal(V.validateRechtsraumModul(modul), '', 'das Modul mit P3Y wird abgewiesen');
  const regel = V._rechtsraumFristRegel(KENNUNG);
  assert.ok(regel && regel.dauer === 'P3Y', 'die Frist P3Y gilt nicht');
  assert.equal(V._fristDauerRechner('P3Y')('2026-03-15'), V._fristDauerRechner('P36M')('2026-03-15'));
  const hinweis = V._fristHinweisFuerFeld({ id: 'debtorRegisterOrderDate' }, null, { debtorRegisterOrderDate: '2026-03-15' }, HEUTE, KENNUNG);
  assert.ok(hinweis.includes('2029-03-15'), 'Fälligkeit nicht drei Jahre nach dem Datum: ' + hinweis);
});

test('[RR-FRIST-KERNSTART·3] Jahre: fehlt der Tag im Zieljahr, gilt das Monatsende', () => {
  const { V } = ladeKern();
  const r = V._fristDauerRechner;
  assert.equal(typeof r('P1Y'), 'function', 'P1Y wird nicht angenommen');
  assert.equal(r('P1Y')('2028-02-29'), '2029-02-28');
  assert.equal(r('P4Y')('2028-02-29'), '2032-02-29');
  assert.equal(r('P99Y')('2026-12-31'), '2125-12-31');
  for (const falsch of ['P0Y', 'P100Y', 'P3y', 'P3J', 'P03Y']) assert.equal(r(falsch), null, falsch);
});

test('[RR-FRIST-KERNSTART·4] Klassen-Fall: jede Einheit, jede Angabe, beide Kennungsformen — der Kern startet', () => {
  const regeln = {
    'finance.debtorRegisterOrderDate': { dauer: 'P3Y', quelle: 'q' },
    'socialInsurance.terminationDate': { dauer: 'P3W', quelle: 'q' },
    'probe.tage': { dauer: 'P2D', quelle: 'q' },
    'probe.monate': { dauer: 'P6M', quelle: 'q', abFeld: 'beginn' },
    'probe.werktage': { dauer: 'P3WERKTAGE', quelle: 'q' },
    'situation:probe.jahre': { dauer: 'P99Y', quelle: 'q', abFeld: 'beginn' },
  };
  const { V, modul } = kernMitRechtsraum((module) => {
    for (const [k, r] of Object.entries(regeln)) fristSetzen(module, k, r);
    module[0].felder['probe.gueltig'] = { gueltigkeitVorschlag: { ausFeld: 'ausgestellt', monate: 120, quelle: 'q' } };
  });
  rechtsraumSetzen(V, modul);
  assert.equal(V.validateRechtsraumModul(modul), '', 'das Klassen-Modul wird abgewiesen');
  for (const [k, r] of Object.entries(regeln)) {
    const regel = V._rechtsraumFristRegel(k);
    assert.ok(regel && regel.dauer === r.dauer, 'Frist gilt nicht: ' + k);
    assert.ok(V._fristDauerRechner(r.dauer)('2026-01-30'), 'Dauer rechnet nicht: ' + r.dauer);
  }
});

test('[RR-FRIST-KERNSTART·5] Schema und Kern kennen dieselben Einheiten', () => {
  const { V } = ladeKern();
  const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'rechtsraum-modul', 'rechtsraum-modul-schema.json'), 'utf8'));
  let muster = null;
  (function suche(o) {
    if (!o || typeof o !== 'object' || muster) return;
    if (o.fristRegel && o.fristRegel.properties && o.fristRegel.properties.dauer) { muster = o.fristRegel.properties.dauer.pattern; return; }
    for (const v of Object.values(o)) suche(v);
  })(schema);
  assert.ok(muster, 'Schema ohne Dauer-Muster');
  assert.equal(muster, V.FELD_FRIST_DAUER_FORM.source, 'Schema und Kern weichen in der Dauer-Grammatik ab');
});

/* Schema-Fassung 14 (20.12.2026) ist additiv: Module, die gegen Fassung 13 entstanden sind, laden weiter. Geprüft über den Weg
   der Anwendung an den Ab-Werk-Modulen (in jeder Fassung dabei) und daran, dass jede Dauer der alten Grammatik auch die neue ist. */
test('[RR-FRIST-KERNSTART·6] bestehende Rechtsraum-Module laden weiter, jede alte Dauer bleibt gültig', () => {
  let alle = null;
  const { V } = kernMitRechtsraum((module) => { alle = module; });
  for (const modul of alle) assert.equal(V.validateRechtsraumModul(modul), '', modul.rechtsraum + ' wird abgewiesen');
  for (const alt of ['P1D', 'P3W', 'P36M', 'P2WERKTAGE']) assert.match(alt, V.FELD_FRIST_DAUER_FORM, alt);
});
