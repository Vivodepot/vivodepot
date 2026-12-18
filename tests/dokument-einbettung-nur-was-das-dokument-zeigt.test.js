'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   Befund PV-PDF-EINBETTUNG-GANZER-SEKTOR (HOCH, 30.11.2026, Klasse Daten in fremder Hand).
   ───────────────────────────────────────────────────────────────────────────────────────────────────
   Das PDF der Patientenverfügung bettete den ganzen Bereich Vorsorge ein, auch Vollmachten, KI-Verfügung und Betreuungsverfügung
   mit Personen. Eine Patientenverfügung geht an Ärztinnen, Klinik und Gericht; was dort ankommt, lässt sich nicht zurückholen.
   Die Probe liest die Einbettung aus dem echten PDF (_dokumentPdfMitPruefung, derselbe Weg wie „Als Datei sichern“ und „In die
   Mappe“) und prüft für JEDES Dokumentmodul mit Generator (die Klasse, nicht nur die Verfügung):
     (1) ein Wert, den das Dokument nicht zeigt, steht nicht in der Einbettung (Marke in einem fremden Feld des Bereichs und in
         jeder Zeile der Instrumentliste);
     (2) aus der Einbettung allein entsteht dasselbe Dokument wie aus den vollen Daten (nichts Gezeigtes fehlt).
   ROT-BEWEIS, EINGEBAUT: In einer Kopie des Kerns bettet das PDF wieder datenLesen ganz ein; dann steht die Marke darin.
   Die Angaben sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');
const { PV_MATRIX } = require('./pv-golden-matrix.js');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const MARKE = 'NICHT-IM-DOKUMENT-7f3a';
/* Die Stelle, an der die Einbettung auf das Gezeigte begrenzt wird; der Rot-Beweis setzt dort datenLesen ganz ein. Mehrere Fassungen
   des Kerns (vor und nach der Hülle des Datensatzes): genau eine steht im Kern. */
const STELLEN = [
  ['pdfDatenfassungEinbetten(doc, _dokumentDatenfassung(reg.generator, zeilenId), _dokumentDateiname(modulId, \'json\'));',
    'pdfDatenfassungEinbetten(doc, reg.generator.datenLesen(zeilenId), _dokumentDateiname(modulId, \'json\'));'],
  ['_dokumentDatenfassung(r.generator, zeilenId)', 'r.generator.datenLesen(zeilenId)'],
];
/* Gebaute Produkte, damit die Logikmodule des Rezepts (Erbschein, Zugang, Pro-Auszüge) als Saat dastehen. Im öffentlichen Zuschnitt
   fehlt Pro; dann läuft die Probe nur mit privat-de. */
function baubar(slug) { return PRODUKTE.some((p) => p.slug === slug); }   // öffentlicher Weg: ohne Pro läuft die Probe mit privat-de
const PRODUKTE_PROBE = ['privat-de', 'pro-de'].filter((s) => baubar(s));
const FIXTURE = path.join(__dirname, 'fixtures', 'vorfuehrung-zugang-zum-recht', 'demo-de.vivodepot');
const FIXTURE_PW = 'zugang-zum-recht-vorfuehrung-2026';   // steht im README der Fixture
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-dok-einbettung-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
let _nr = 0;
function produktKern(slug, kernQuelle) {
  const p = PRODUKTE.find((x) => x.slug === slug);
  const r = konfektionieren({ ziel: path.join(TMP, slug + '-' + (++_nr)), slug, modulauswahl: [], kernQuelle,
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModulDateien: modulDateienFuer(p) });
  return path.join(r.ordner, 'vivodepot.html');
}
const umschlagAusFixture = () => { const roh = fs.readFileSync(FIXTURE, 'utf8'); return JSON.parse(roh.slice(roh.indexOf('{'))); };

/* Der volle PV-Fall der Golden-Matrix, dazu je Instrument eine Zeile (Vollmacht, Betreuung, KI) mit Marke und ein fremdes Feld
   im Bereich mit Marke. Die Vollmacht-Zeile trägt eine Person; ihre Angabe zeigt die Verfügung unter Ziffer 2.7. */
function depot() {
  const voll = JSON.parse(JSON.stringify(PV_MATRIX.find((f) => f.name === 'voll').data));
  const ac = voll.sektoren.advanceCare;
  ac.probeFremdesFeld = MARKE;
  ac.contentOfTheAdvanceDirective = 'ja';
  ac.provisionInstruments = [
    { id: 'z-vm', instrument: 'enduring-power-of-attorney', art: 'vorsorge', authorizedPersons: [{ ref: 'p1' }], probeFremd: MARKE },
    { id: 'z-bv', instrument: 'custodianship-declaration', proposedPerson: { ref: 'p1' }, probeFremd: MARKE },
    { id: 'z-ki', instrument: 'ki-verfuegung', probeFremd: MARKE },
  ];
  // Die Person trägt Angaben, die kein Dokument zeigt: sie dürfen nie in einer Einbettung stehen.
  voll.menschen = (voll.menschen || []).map((m) => (m.id === 'p1' ? Object.assign({}, m, { probeFremd: MARKE, notiz: MARKE, birthDate: '1950-02-01', yearOfBirthIfTheExactDayIs: '1950' }) : m));
  return voll;
}
/* Jede Person in der Einbettung: ihre gezeigten Angaben neben dem ref, mindestens der Name, wenn das Depot ihn kennt. */
function personenIn(x, out) {
  if (Array.isArray(x)) x.forEach((e) => personenIn(e, out));
  else if (x && typeof x === 'object') { if (typeof x.ref === 'string') out.push(x); Object.values(x).forEach((e) => personenIn(e, out)); }
  return out;
}

/* Die Daten aus der Einbettung: in der Hülle des Datensatzes unter `dokument.daten`, sonst die Einbettung selbst. */
const datenAus = (text) => { const j = JSON.parse(text); return (j && j.dokument && j.dokument.daten) || j; };

/* Alle Dokumentmodule aus der Registry (moduleMitGenerator: die Vorsorge-Dokumente und jedes Logikmodul mit Dokumentausgabe, z. B.
   Erbschein, Pro-Auszüge, Berufsmodule), keine feste Liste. Modulart = Motor des Moduls (pv, ki, vm, bv) oder „logik“.
   → [{ id, art, eingebettet, voll, abschnitteVoll, ausEinbettung, abschnitte }] */
async function messen(htmlPfad) {
  const { V } = ladeMitAusgabe({ htmlPfad });
  // Die Demo-Datei trägt Angaben für die Logikmodule; dazu der Vorsorge-Fall mit Marken.
  await V.depotLaden(umschlagAusFixture(), FIXTURE_PW);
  const d = V.getData();
  const pv = depot();
  d.sektoren = Object.assign({}, d.sektoren, { advanceCare: pv.sektoren.advanceCare });
  d.menschen = (Array.isArray(d.menschen) ? d.menschen : []).filter((m) => !(pv.menschen || []).some((x) => x.id === m.id)).concat(pv.menschen || []);
  // Listenzeilen für jede Listen-Quelle der Module (listenfeldAlle und listenfeldAlleVerbunden), die die Demo-Datei noch nicht füllt:
  // je Liste eine Zeile mit genau den gezeigten Unterfeldern und eine, die das Dokument nicht zeigt; beide tragen ein Feld mit Marke.
  // Die Listen und Unterfelder kommen aus dem datenSchema der Module (18.12.2026; vorher standen zwei Listen eines Pro-Auszugs hier).
  const zeilenErwartet = listenZeilenSetzen(V, d);
  V.setData(d);
  const out = [];
  for (const m of V.moduleMitGenerator()) {
    const reg = V._modulOderVorlage(m.id);
    if (!reg || !reg.generator || typeof reg.generator.datenLesen !== 'function') continue;
    const zeilenId = m.mehrfach ? 'z-vm' : undefined;
    const r = V._dokumentPdfMitPruefung(m.id, zeilenId);
    let eingebettet = null;
    try { eingebettet = datenfassungAusPdfLesen(Buffer.from(r.doc.output('arraybuffer'))); } catch (_) { eingebettet = null; }
    const abschnitteVoll = JSON.stringify(V.modulDokumentAbschnitte(reg.generator, zeilenId));
    const ausEinbettung = eingebettet == null ? null
      : JSON.stringify(V.modulDokumentAbschnitte(Object.assign({}, reg.generator, { datenLesen: () => datenAus(eingebettet) }), zeilenId));
    out.push({ id: m.id, art: reg.generator.motor || 'logik', eingebettet, voll: JSON.stringify(reg.generator.datenLesen(zeilenId) || {}),
      abschnitteVoll, ausEinbettung, abschnitte: JSON.stringify(reg.generator.abschnitte || []),
      zeilenErwartet: zeilenErwartet[m.id] || {} });
  }
  return out;
}
/* Die gezeigte Zeile je Listen-Quelle: jedes genannte Unterfeld trägt einen erfundenen Wert. → { modulId: { schluessel: [zeile] } } */
function listenZeilenSetzen(V, d) {
  const erwartet = {};
  const vorher = (sektor, feld) => d.sektoren[sektor] && d.sektoren[sektor][feld] !== undefined;
  const frei = new Set();   // die Listen, die die Demo-Datei nicht füllt
  const quellen = [];
  for (const m of V.moduleMitGenerator()) {
    const reg = V._modulOderVorlage(m.id);
    const schema = (reg && reg.generator && reg.generator.datenSchema) || {};
    for (const [schluessel, q] of Object.entries(schema)) {
      if (!q || !/^listenfeldAlle(Verbunden)?$/.test(q.typ) || typeof q.sektor !== 'string' || typeof q.feld !== 'string') continue;
      const unter = q.typ === 'listenfeldAlle' ? [q.unterfeld] : (q.unterfelder || []);
      if (!unter.length || unter.some((u) => typeof u !== 'string')) continue;
      if (!vorher(q.sektor, q.feld)) frei.add(q.sektor + '.' + q.feld);
      quellen.push({ modul: m.id, schluessel, q, unter });
    }
  }
  // Je freie Liste genau eine gezeigte Zeile mit allen Unterfeldern, die eine Quelle nennt, und eine Zeile ohne sie.
  const wert = (q, u) => 'Probe ' + q.feld + ' ' + u;
  const unterJeListe = new Map();
  for (const { q, unter } of quellen) {
    const k = q.sektor + '.' + q.feld;
    if (frei.has(k)) unterJeListe.set(k, new Set([...(unterJeListe.get(k) || []), ...unter]));
  }
  for (const { modul, schluessel, q, unter } of quellen) {
    const k = q.sektor + '.' + q.feld;
    if (!frei.has(k)) continue;
    const sek = d.sektoren[q.sektor] = Object.assign({}, d.sektoren[q.sektor]);
    if (sek[q.feld] === undefined) {
      sek[q.feld] = [Object.assign({ id: 'z-gezeigt' }, Object.fromEntries([...unterJeListe.get(k)].map((u) => [u, wert(q, u)])), { probeFremd: MARKE }),
        { id: 'z-nicht-gezeigt', probeFremd: MARKE }];
    }
    (erwartet[modul] = erwartet[modul] || {})[schluessel] = [Object.fromEntries(unter.map((u) => [u, wert(q, u)]))];
  }
  return erwartet;
}
/* Unabhängig von der Sammlung im Kern: jeder eingebettete Schlüssel steht als Feldname in den Abschnitten des Moduls. */
const fremdeSchluessel = (f, daten) => Object.keys(daten || {}).filter((k) => k !== '_zeilen' && !f.abschnitte.includes('"' + k + '"'));
async function alleProdukte(kernQuelle) {
  const funde = [];
  for (const produkt of PRODUKTE_PROBE) {
    for (const f of await messen(produktKern(produkt, kernQuelle))) funde.push(Object.assign({ produkt }, f));
  }
  return funde;
}
/* Der Kerntext, an dem die Begrenzung herausgenommen ist (datenLesen ganz). */
function kernOhneBegrenzung() {
  const treffer = STELLEN.filter(([a]) => KERN.split(a).length === 2);
  assert.equal(treffer.length, 1, 'genau eine Fassung der Begrenzung steht im Kern');
  return KERN.replace(treffer[0][0], treffer[0][1]);
}

test('[Dokument·Einbettung] jedes Dokumentmodul der Registry bettet nur ein, was es zeigt, und daraus entsteht dasselbe Dokument', async () => {
  const funde = await alleProdukte();
  const arten = new Set(funde.map((f) => f.art));
  for (const a of ['pv', 'ki', 'vm', 'bv', 'logik']) assert.ok(arten.has(a), 'Vorbedingung: Modulart ' + a + ' ist dabei: ' + [...arten].join(', '));
  for (const f of funde) {
    const wo = f.produkt + ' ' + f.id + ' (' + f.art + ')';
    assert.ok(f.eingebettet, wo + ': das PDF trägt eine Einbettung');
    assert.ok(!f.eingebettet.includes(MARKE), wo + ': ein nicht gezeigter Wert steht in der Einbettung');
    assert.equal(f.ausEinbettung, f.abschnitteVoll, wo + ': aus der Einbettung entsteht nicht dasselbe Dokument');
    assert.deepEqual(fremdeSchluessel(f, datenAus(f.eingebettet)), [], wo + ': ein eingebetteter Schlüssel kommt in den Abschnitten nicht vor');
  }
  for (const f of funde) {
    const daten = datenAus(f.eingebettet);
    for (const p of personenIn(daten, [])) {
      if (p.ref === 'p1') assert.equal(p.name, 'Dr. Referenz', f.produkt + ' ' + f.id + ': die gezeigte Person trägt ihren Namen neben dem ref');
      assert.ok(!(p.birthDate && p.yearOfBirthIfTheExactDayIs), f.id + ': das Dokument zeigt das Geburtsdatum oder das Jahr, nie beide');
    }
    // _zeilen: nur Schlüssel, die die Einbettung als Text trägt, je Zeile ein Objekt.
    for (const [k, z] of Object.entries(daten._zeilen || {})) {
      assert.ok(k in daten, f.id + ': _zeilen.' + k + ' ohne gezeigten Text');
      assert.ok(Array.isArray(z) && z.length > 0 && z.every((r) => r && typeof r === 'object' && !Array.isArray(r)), f.id + ': _zeilen.' + k);
    }
  }
  const mitZeilen = funde.filter((f) => datenAus(f.eingebettet)._zeilen);
  // Jede gesetzte Liste, die das Dokument als Zeilen einbettet, trägt genau die gezeigte Zeile mit genau ihren Unterfeldern.
  let verglichen = 0;
  for (const f of funde) {
    const z = (f.eingebettet && datenAus(f.eingebettet)._zeilen) || {};
    for (const [schluessel, unter] of Object.entries(f.zeilenErwartet)) {   // unter: die erwarteten Zeilen
      if (!(schluessel in z)) continue;
      const diag = ' · eingebettet: ' + f.eingebettet.slice(0, 600) + ' · datenLesen: ' + f.voll.slice(0, 600);
      assert.deepEqual(z[schluessel], unter,
        f.produkt + ' ' + f.id + ': die Zeile ' + schluessel + ' mit genau ihren Unterfeldern' + diag);
      verglichen += 1;
    }
  }
  if (funde.some((f) => Object.keys(f.zeilenErwartet).length)) assert.ok(verglichen > 0, 'Vorbedingung: mindestens eine gesetzte Liste steht als Zeilen in einer Einbettung');
  assert.ok(mitZeilen.length > 0, 'Vorbedingung: ein Logikmodul mit listenfeldAlle(Verbunden) zeigt Zeilen: ' + funde.filter((f) => f.art === 'logik').map((f) => f.id).join(', '));
  const pv = datenAus(funde.find((f) => f.produkt === 'privat-de' && f.id === 'patientenverfuegung').eingebettet);
  assert.equal(pv.lifeSustainingMeasures, 'unterlassen', 'die Festlegungen der Verfügung stehen darin');
  assert.deepEqual((pv.provisionInstruments || []).map((z) => z.instrument).sort(), ['custodianship-declaration', 'enduring-power-of-attorney'],
    'aus der Instrumentliste nur die Zeilen, auf die Ziffer 2.7 verweist, keine KI-Verfügung');
});

/* Rot-Beweis je Modulart: in der Kopie ohne Begrenzung fällt jedes Modul auf, dessen datenLesen mehr trägt, als es zeigt (Marke oder
   ein Schlüssel außerhalb der Abschnitte). Eine Modulart, deren datenLesen schon heute nur Gezeigtes liefert, kann nicht rot werden;
   sie steht in der Ausgabe als „schon eng“, damit das sichtbar ist, nicht still. Verlangt wird: pv, ki und vm werden rot. */
test('[Dokument·Einbettung·Rot-Beweis] ohne die Begrenzung fällt jede Modulart auf, deren Daten mehr tragen als das Dokument', async () => {
  {
    const funde = await alleProdukte(kernOhneBegrenzung());
    const rot = new Map();
    for (const f of funde) {
      const breit = f.eingebettet && (f.eingebettet.includes(MARKE) || fremdeSchluessel(f, datenAus(f.eingebettet)).length > 0);
      const vollBreit = f.voll.includes(MARKE) || fremdeSchluessel(f, JSON.parse(f.voll)).length > 0;
      if (vollBreit) assert.ok(breit, f.produkt + ' ' + f.id + ': datenLesen trägt mehr als das Dokument, die Probe sähe es aber nicht');
      if (breit) rot.set(f.art, (rot.get(f.art) || []).concat(f.id));
    }
    for (const a of ['pv', 'ki', 'vm']) assert.ok(rot.has(a), 'Rot-Beweis für Modulart ' + a);
    assert.ok(funde.some((f) => f.eingebettet && personenIn(datenAus(f.eingebettet), []).some((p) => p.ref === 'p1' && !p.name)),
      'Rot-Beweis Personen: ohne die Begrenzung steht der ref ohne Namen');
    const eng = [...new Set(funde.map((f) => f.art))].filter((a) => !rot.has(a));
    console.log('[Rot-Beweis je Modulart] rot: ' + [...rot].map(([a, ids]) => a + ' (' + [...new Set(ids)].join(', ') + ')').join('; ')
      + (eng.length ? ' · schon eng: ' + eng.join(', ') : ''));
  }
});

/* Rot-Beweis Personen: trägt die Einbettung die ganze Person statt der gezeigten Angaben, steht die Marke darin. */
const PERSON_STELLE = ['  const raus = { ref: e.ref };\n  if (typeof e.override',
  '  const raus = Object.assign({}, ((data && data.menschen) || []).find((m) => m && m.id === e.ref) || {}, { ref: e.ref });\n  if (typeof e.override'];
test('[Dokument·Einbettung·Personen·Rot-Beweis] mit der ganzen Person statt der gezeigten Angaben steht die Marke in der Einbettung', async () => {
  assert.equal(KERN.split(PERSON_STELLE[0]).length, 2, 'die Stelle steht genau einmal im Kern');
  const funde = await alleProdukte(KERN.replace(PERSON_STELLE[0], PERSON_STELLE[1]));
  assert.ok(funde.some((f) => f.eingebettet && f.eingebettet.includes(MARKE)), 'ohne die Begrenzung je Person fiele es auf');
});

/* Rot-Beweis Zeilenauswahl: ohne den Filter auf gezeigte Zeilen trägt _zeilen auch die Zeile ohne gezeigte Unterfelder. */
const ZEILEN_STELLEN = [
  ['  return liste.filter((r) => _zeileVerbinden(def, r, () => false)).map((r) => {', '  return liste.map((r) => {'],
  ['return liste.filter((r) => r && da(r, def.unterfeld)).map(', 'return liste.filter((r) => r).map('],
];
test('[Dokument·Einbettung·Zeilen·Rot-Beweis] ohne die Auswahl der gezeigten Zeilen stehen nicht gezeigte Zeilen in _zeilen', async () => {
  if (!PRODUKTE_PROBE.includes('pro-de')) return;   // im öffentlichen Zuschnitt ohne Pro gibt es keinen Bank-Auszug
  let kern = KERN;
  for (const [a, b] of ZEILEN_STELLEN) { assert.equal(kern.split(a).length, 2, 'die Stelle steht genau einmal im Kern: ' + a); kern = kern.replace(a, b); }
  const bank = (await alleProdukte(kern)).find((f) => f.id === 'pro-auszug-bank');
  const z = datenAus(bank.eingebettet)._zeilen || {};
  assert.equal((z.kredit || []).length, 2, 'ohne Auswahl fiele die Kredit-Zeile ohne Angaben auf');
  assert.equal((z.buergschaft || []).length, 2, 'ohne Auswahl fiele die Bürgschaft ohne Angabe auf');
});

/* Die Einbettung eines Dokuments ist der Datensatz in der Hülle des Anlasses (ein Leser für Anlass, Zusammenstellung und Dokument):
   format, dazu `dokument` mit Modul, Zeile und den Daten, die das Dokument zeigt. */
test('[Dokument·Einbettung·Hülle] die Einbettung trägt die Hülle mit Modul, Zeile und den gezeigten Daten', async () => {
  const funde = await alleProdukte();
  const vm = JSON.parse(funde.find((x) => x.produkt === 'privat-de' && x.id === 'vorsorgevollmacht').eingebettet);
  assert.equal(vm.format, 'vivodepot-anlass');
  assert.equal(vm.dokument.art, 'dokument');
  assert.equal(vm.dokument.modulId, 'vorsorgevollmacht');
  assert.equal(vm.dokument.zeilenId, 'z-vm');
  // Die Verfügung zeigt unter Ziffer 2.7 die Person der Vollmacht: sie steht mit Namen neben dem ref.
  const pv = JSON.parse(funde.find((x) => x.produkt === 'privat-de' && x.id === 'patientenverfuegung').eingebettet);
  assert.equal(pv.dokument.modulId, 'patientenverfuegung');
  const personen = personenIn(pv.dokument.daten, []);
  assert.ok(personen.length && personen.every((p) => p.ref !== 'p1' || p.name === 'Dr. Referenz'), 'jeder Verweis trägt den Namen: ' + JSON.stringify(personen));
});
