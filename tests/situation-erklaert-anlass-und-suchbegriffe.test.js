'use strict';
/* SIT2b — eine Situation erklärt ihre Anlass-Kachel selbst, im Template; ihre Suchwörter stehen seit 05.12.2026 im Textsatz ihrer Sprache. Der Kern hält nur den
   Mechanismus (`anlaesseAlle`, `_anlassAusSituation`) und die Kacheln, die zu keiner Situation gehören.
   (1) Feldverlust-Beweis: die Kachel-Liste des Standard-Produkts ist nach dem Umzug dieselbe wie vorher
       (tests/fixtures/anlaesse-vor-umzug-2026-09-19.json): Reihenfolge, Klasse, Symbol, Ziel, versteckt, Wortlaut.
   (2) Das nackte Gerüst führt keine Kachel und keinen Suchbegriff einer Situation.
   (3) Was im Template steht, wirkt: eine andere Position, eine neue Kachel; Suchwörter kommen aus dem Textsatz, nicht aus dem Template.
   (4) Ein ungültiger `anlass`-Eintrag ergibt keine Kachel; ein Modul der Datei kann keine Kachel mitbringen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
/* Gesamtsicht der Alltagswörter für diese Probe (19.10.2026): der Kern liest je Kennung über _sucheAlltag; die Liste der Kennungen
   kommt aus dem Sprachmodul des Produkts (_sprachBasis). Keine Lesehilfe im Kern, die nur Proben erreichen (A253). */
const alltagGesamt = (V) => {
  const raus = {};
  for (const k of Object.keys(V._sprachBasis())) {
    if (!k.startsWith('suche:alltag.')) continue;
    const w = V._sucheAlltag(k.slice('suche:alltag.'.length));
    if (w) raus[k.slice('suche:alltag.'.length)] = w;
  }
  return raus;
};

// Texte sachlich (28.11.2026): der eingefrorene Stand wird nur über die deklarierten Paare gehoben (tests/helfer/texte-sachlich-heben.js).
const GRUND = require('./helfer/texte-sachlich-heben.js').hebeTief(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'anlaesse-vor-umzug-2026-09-19.json'), 'utf8')).kacheln, 'de');
const ZEHN = ['geburt', 'volljaehrig', 'hauskauf', 'notar', 'arzt', 'einfach-so', 'krankenhaus', 'pflegeheim', 'erbfall', 'todesfall-uebernahme'];
const flach = (a) => ({ id: a.id, klasse: a.klasse, icon: a.icon, ziel: JSON.parse(JSON.stringify(a.ziel)), versteckt: a.versteckt === true, label: a.label });
const bloecke = () => [{ id: 'b', titel: 'B', eintraege: [{ quelle: 'identity', feld: 'givenName' }] }];
const modul = (situationen) => [{ modulTyp: 'situation', herkunft: 'vivodepot', moduleVersion: 1, situationen }];
function blank(situationen) {
  const { V } = ladeKern({ blank: true });
  // Das Template steht hier für Inhalt, den ein Produkt ab Werk trägt: seit dem Befund MITSCHRIFT-AB-WERK-NACH-POSITION (05.10.2026)
  // gilt eine Mitschrift nur nach Inhalt als ab Werk — die Probe merkt ihre Module darum ausdrücklich als festgestellt.
  V._situationModulAbWerkSeed({ abWerkMitschrift: { situationen: modul(situationen).map((m) => V._alsAbWerkFestgestellt(m)) } });
  return V;
}

test('[Feldverlust] die Kachel-Liste des Standard-Produkts ist nach dem Umzug ins Template unverändert', () => {
  const { V } = ladeKern();
  assert.deepEqual(V.anlaesseAlle().map(flach), GRUND);
});

test('[Feldverlust · Rot-Beweis] der Vergleich sieht eine vertauschte Reihenfolge und eine fehlende Kachel', () => {
  const { V } = ladeKern();
  const ist = V.anlaesseAlle().map(flach);
  const vertauscht = ist.slice(); vertauscht.splice(0, 2, ist[1], ist[0]);
  assert.notDeepEqual(vertauscht, GRUND);
  assert.notDeepEqual(ist.slice(1), GRUND);
});

test('[Gerüst] das nackte Gerüst führt keine Kachel und keinen Suchbegriff einer Situation', () => {
  const { V } = ladeKern({ blank: true });
  assert.deepEqual(V.anlaesseAlle().map((a) => a.id).filter((id) => ZEHN.includes(id)), []);
  assert.equal(V.situationenAlle().length, 0);
  assert.deepEqual(V._sucheKatalogAufbauen().filter((e) => e.quelle === 'situation'), []);
});

test('[Template → Kern] Position und Klasse der Situation wirken; eine neue Situation bringt ihre Kachel mit', () => {
  const V = blank({
    'test-eins': { icon: 'star', modus: 'eigen', titel: 'Eins', bloecke: bloecke(), anlass: { klasse: 2, icon: 'star', ziel: { sbl: 'test-eins' }, position: 0 } },
    'test-zwei': { icon: 'star', modus: 'eigen', titel: 'Zwei', bloecke: bloecke(), anlass: { klasse: 1, icon: 'star', ziel: { sbl: 'test-zwei' }, position: 1, versteckt: true } },
  });
  const kacheln = V.anlaesseAlle();
  assert.deepEqual(kacheln.slice(0, 2).map((a) => a.id), ['test-eins', 'test-zwei']);
  assert.equal(kacheln[0].klasse, 2);
  assert.equal(kacheln[1].versteckt, true);
  assert.ok(V._sucheKatalogAufbauen().some((e) => e.quelle === 'situation' && e.label === 'Eins'), 'die Situation ist ein Suchziel');
});

/* Suchwörter aus dem Sprachmodul (05.12.2026, Launch-Liste Z. 906): die Suchwörter einer Situation stehen im Textsatz ihrer Sprache
   (suche:alltag.<id>), nicht mehr im Template. Ein Template, das noch `suchbegriffe` trägt, wirkt nicht mehr (Rot-Beweis: am Kanon
   69ad42809 fand „Urkunde“ die Situation über das Template). */
test('[Template → Kern] ein Template mit suchbegriffe bringt keine Suchwörter mehr mit', () => {
  const V = blank({ 'test-notar': { icon: 'scale', modus: 'eigen', titel: 'Notar neu', bloecke: bloecke(), suchbegriffe: ['Urkunde'] } });
  const e = V._sucheKatalogAufbauen().find((x) => x.quelle === 'situation' && x.label === 'Notar neu');
  assert.deepEqual(Array.from(e.alltag), []);
});

test('[Sprachmodul → Kern] die Suchwörter der Situationen kommen aus dem Textsatz, nicht aus dem Template', () => {
  const P = ladeKern().V;
  const notar = P._sucheKatalogAufbauen().find((x) => x.quelle === 'situation' && /Notar/.test(x.label));
  assert.deepEqual(Array.from(notar.alltag), ['Testament']);
  const ids = alltagGesamt(P);
  for (const id of ['notar', 'arzt', 'erbfall']) assert.ok(ids[id] && ids[id].length, id + ' trägt Suchwörter im Textsatz');
  for (const s of P.situationenAlle()) assert.equal(s.suchbegriffe, undefined, s.id + ' trägt keine suchbegriffe im Template');
});

test('[Gegenprobe] ungültiger anlass-Eintrag: keine Kachel — und die Situation selbst bleibt', () => {
  const schlecht = [
    { klasse: 9, icon: 'star', ziel: { sbl: 'x' } }, { klasse: 1, icon: 'star' }, { klasse: 1, ziel: { sbl: 'x' } },
    { klasse: 1, icon: 'star', ziel: {} }, { klasse: 1, icon: '<b>', ziel: { sbl: '<img src=x>' } }, 'kachel',
  ];
  schlecht.forEach((a, i) => {
    const V = blank({ ['test-x' + i]: { icon: 'star', modus: 'eigen', titel: 'X', bloecke: bloecke(), anlass: a } });
    assert.ok(V._sucheKatalogAufbauen().some((e) => e.quelle === 'situation' && e.label === 'X'), 'Situation ' + i + ' bleibt');
    assert.ok(!V.anlaesseAlle().some((k) => k.id === 'test-x' + i), 'keine Kachel für ' + JSON.stringify(a));
  });
});

test('[Vertrauen] ein Situations-Modul der Datei bringt keine Kachel mit — der Prüfer lässt anlass und suchbegriffe weg', () => {
  const { V } = ladeKern({ blank: true });
  const r = V.situationsModulPruefen({ modulTyp: 'situation', moduleVersion: 1, herkunft: 'fremd', sprache: 'de', situationen: {
    'fremd-blatt': { titel: 'Fremd', bloecke: bloecke(), anlass: { klasse: 1, icon: 'star', ziel: { sbl: 'x' }, position: 0 }, suchbegriffe: ['Wort'] } } });
  assert.equal(r.gueltig, true);
  assert.equal(r.situationen[0].anlass, undefined);
  assert.equal(r.situationen[0].suchbegriffe, undefined);
});
