'use strict';
/* Der Kern trägt keine Inhalte und setzt kein Format zusammen (U2-ADR-530 Nr. 8, berichtigt am 09.12.2026). Die Ausgabe der Messwerte
   entsteht aus der Vorlage eines Format-Moduls mit Teil `ausgabe` (ab Werk tools/fhir-messwerte-ausgabe-modul.json, HL7 FHIR R4):
   Aufbau, Feldnamen, feste Werte und die Angaben je Code stehen dort. Das System der Einheiten steht am Modul der Messreihe
   (Format-Modul ab Werk für Apple Health, `einheitSystem`). Der Kern legt die Angaben des Registers neutral bereit und füllt die Vorlage.
   [Messwerte·Kern ohne Inhalte]  Motor, Einlass und Ausgabe tragen keine URL oder URN, keinen Wert und keinen Feldnamen des Formats und
                                  keinen Code; der übrige Kern (ohne CODE-LISTEN) nennt kein UCUM, kein Profil und keine Kategorie
   [Messwerte·Anderes Format]     ein zweites Ausgabe-Modul (anderer Aufbau, anderer MIME-Typ) ergibt ohne Eingriff in den Kern seine Form
   [Messwerte·Andocken]           andere Codes, andere Kategorie, anderes Profil, anderes System der Einheiten kommen ohne Eingriff an
   [Messwerte·Ohne Angabe]        ein Code ohne Eintrag in `jeCode` geht ohne Kategorie; ein Modul ohne `einheitSystem` ohne System
   [Messwerte·Ohne Modul]         ohne Ausgabe-Modul gibt es diese Ausgabe nicht (kein Rückfall im Kern)
   [Messwerte·Vorlage·Einlass]    eine Vorlage mit fremdem Steuerschlüssel, fehlendem Teil, freiem Ausdruck im Pfad oder Tiefe wird verworfen
   [Messwerte·Vorlage·Grenzen]    Bedingungen Krypto 09.12.2026: ein Teil, der sich selbst enthält (auch über Umwege), wird verworfen;
                                  über der Knotengrenze entsteht keine Datei; __proto__/constructor/prototype als Schlüssel oder @als
                                  werden verworfen; MIME und Endung nur aus der Liste der Datenformate (kein html, svg, js)
   [Messwerte·Modul-Region]       die Region der Format-Module ab Werk ist byte-gleich aus den Modul-Quellen erzeugt
   [Messwerte·Altbestand System]  ein Messwert ohne einheitSystem bekommt das System aus dem Modul seines Codes
   Rot-Beweise je Probe. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const REPO = path.join(__dirname, '..');
const MODUL = JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(REPO, path.join(REPO, 'tools', 'geraete-apple-health-modul.json')), 'utf8')); // zuschnitt-privat: öffentlich das erfundene Gegenstück
const AUSGABE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'fhir-messwerte-ausgabe-modul.json'), 'utf8'));

// Der Quelltext einer Funktion der obersten Ebene, bis zur schließenden Klammer am Zeilenanfang.
function funktion(src, name) {
  const a = src.indexOf('\nfunction ' + name + '(');
  assert.ok(a >= 0, 'Funktion steht im Kern: ' + name);
  const b = src.indexOf('\n}\n', a);
  return src.slice(a, b + 2);
}
const ohneKommentare = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const literale = (t) => (t.match(/'(?:[^'\\\n]|\\.)*'/g) || []).map((x) => x.slice(1, -1));
const ohneCodeListen = (src) => src.replace(/CODE-LISTEN \(Paket 3\)[\s\S]*?CODE-LISTEN:END \*\//, '');
// Was das Ausgabe-Modul an Inhalt trägt: jeder feste Text (ohne Platzhalter) und jeder Feldname, der kein Steuerschlüssel ist.
function modulInhalte(knoten, aus) {
  if (typeof knoten === 'string') { if (!/\{\{/.test(knoten) && knoten.length > 2) aus.add(knoten); return aus; }
  if (Array.isArray(knoten)) { knoten.forEach((x) => modulInhalte(x, aus)); return aus; }
  // Die Werte der Steuerschlüssel (`@je`, `@als` …) sind Namen des neutralen Kontexts, also Sache des Kerns.
  if (knoten && typeof knoten === 'object') for (const k of Object.keys(knoten)) { if (k.charAt(0) !== '@') { aus.add(k); modulInhalte(knoten[k], aus); } }
  return aus;
}
// Die Namen der Vorlage (Teile, Steuerung, neutrale Angaben) sind Sache des Kerns, keine Inhalte des Formats.
// `birthDate` ist zugleich die Kennung des Felds im Bereich der Identität (der Kern filtert die Freigabe danach).
const NEUTRAL = new Set(['register', 'messwerte', 'birthDate', 'vorlage', 'teile', 'jeCode', 'angaben', 'code', 'system', 'name', 'text', 'type', 'status', 'value', 'unit']
  .concat(Object.keys(AUSGABE.ausgabe.teile)));
const FORMAT = [...modulInhalte(AUSGABE.ausgabe, new Set())].filter((w) => !NEUTRAL.has(w));
const CODES = MODUL.messreihe.map((r) => r.code.code);
function inhalte(text) {
  const roh = ohneKommentare(text);
  const lit = literale(roh).filter((l) => /:\/\/|^urn:/.test(l) || FORMAT.includes(l) || CODES.includes(l) || l === MODUL.einheitSystem);
  const namen = FORMAT.filter((w) => /^[A-Za-z]+$/.test(w) && new RegExp('\\b' + w + '\\b').test(roh.replace(/'(?:[^'\\\n]|\\.)*'/g, "''")));
  return [...new Set(lit.concat(namen))];
}
const STELLEN = ['messwerteAusgabe', 'ausgabeKanal', '_vorlageWert', '_vorlageDa', '_vorlageFuellen', '_vorlageObjekt', '_vorlageFormPruefen',
  '_formatAusgabeModulPruefen', '_messreiheRegelPruefen', '_formatMessreiheModulPruefen', 'messreiheTageswerte', '_messwertBereinigt', '_messwertSystemUri'];

test('[Messwerte·Kern ohne Inhalte] Motor, Einlass und Ausgabe tragen keinen Feldnamen, keinen Wert und keinen Code des Formats', () => {
  const html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  for (const w of ['resourceType', 'Observation', 'Provenance', 'valueQuantity', 'fullUrl', 'collection', 'final']) assert.ok(FORMAT.includes(w), 'Vorbedingung: das Modul trägt ' + w);
  for (const n of STELLEN) assert.deepEqual(inhalte(funktion(html, n)), [], 'keine Inhalte in ' + n);
  const rest = ohneCodeListen(html);
  for (const w of ['unitsofmeasure', 'StructureDefinition/vitalsigns', 'observation-category', 'vital-signs', 'user-friendly-name']) assert.ok(!rest.includes(w), 'nicht im Kern: ' + w);
  for (const c of ['8867-4', '2708-6', '85354-9']) assert.ok(!rest.includes("'" + c + "'") && !rest.includes('"' + c + '"'), 'kein Vitalwert-Code im Kern: ' + c);
  assert.ok(!/TERMINOLOGY,\s*'fhirMesswerte'/.test(html), 'keine festen Angaben des Formats über die Code-Listen');
  // Rot-Beweis: der Stand bis zum 09.12.2026 (der Kern setzte die Observation selbst zusammen).
  const alt = "\nfunction messwerteAusgabe(opt) {\n  const o = { resourceType: 'Observation', status: 'final' };\n  o.subject = { reference: 'urn:uuid:' + uuidV4() };\n}\n";
  assert.deepEqual(inhalte(alt).sort(), ['Observation', 'final', 'reference', 'resourceType', 'subject', 'urn:uuid:'].sort(), 'der alte Stand fiele auf');
});

async function depotMit(V, modul, weitere) {
  await V.depotAnlegen('Messwerte-Andocken-2026!');
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Erika', familyName: 'Muster', birthDate: '1970-01-01' });
  d.formatModule = [modul].concat(weitere || []);
  V.setData(d);
  const { zip } = G.appleExportZip({ tage: 2, seed: 3 });
  const r = await V.messreiheLesen(V.messreiheKanaele()[0], new Uint8Array(zip), { importiert: '2026-12-09T08:00:00Z', datei: { name: 'export.zip' } });
  assert.equal(r.grund, null);
  V.messwerteAufnehmen(r.eintraege);
}
const obs = (b) => b.entry.map((e) => e.resource).filter((x) => x.resourceType === 'Observation');
const menge = (x) => x.valueQuantity || x.component[0].valueQuantity;

// Ein erfundenes zweites Ausgabe-Format: eine flache Liste, anderer MIME-Typ. Nichts davon steht im Kern.
const ANDERES = {
  modulTyp: 'format', format: 'beispiel-messliste', moduleVersion: 1, richtung: 'export', label: 'Beispiel: Messliste', sprache: 'de',
  mime: 'application/x-beispiel+json', endung: 'json',
  ausgabe: { register: 'messwerte',
    vorlage: { art: 'messliste', erstellt: '{{jetzt}}', fuer: '{{person.anzeige}}', zeilen: [{ '@je': 'werte', '@als': 'w', '@teil': 'zeile' }] },
    teile: { zeile: { kennung: '{{w.code.system}}#{{w.code.code}}', betrag: { '@mit': 'w.menge', '@als': 'q', wert: '{{q.wert}}', masz: '{{q.einheit}}' },
      teile: [{ '@je': 'w.komponenten', '@als': 'k', c: '{{k.code.code}}', wert: '{{k.menge.wert}}' }], quelle: '{{w.geraet.name}}', gruppe: '{{w.angaben.gruppe}}' } },
    jeCode: [{ code: { system: 'http://loinc.org', code: '8867-4' }, angaben: { gruppe: 'puls' } }] },
};

test('[Messwerte·Anderes Format] ein zweites Ausgabe-Modul ergibt ohne Eingriff in den Kern seine eigene Form', async () => {
  const { V } = ladeKern();
  await depotMit(V, MODUL, [ANDERES]);
  const b = V.messwerteAusgabe({ jetzt: new Date('2026-12-09T09:00:00Z') });
  assert.equal(b.art, 'messliste');
  assert.equal(b.erstellt, '2026-12-09T09:00:00.000Z');
  assert.equal(b.fuer, 'Erika Muster');
  const liste = V.messwerteListe();
  assert.equal(b.zeilen.length, liste.length);
  b.zeilen.forEach((z, i) => {
    const m = liste[i];
    assert.equal(z.kennung, m.code.system + '#' + m.code.code);
    if (Array.isArray(m.komponenten)) { assert.equal(z.betrag, undefined); assert.equal(z.teile.length, m.komponenten.length); }
    else { assert.deepEqual(z.betrag, { wert: m.wert, masz: m.einheit }); assert.equal(z.teile, undefined, 'eine leere Liste entfällt'); }
    assert.equal(z.gruppe, m.code.code === '8867-4' ? 'puls' : undefined);
    assert.ok(!('resourceType' in z));
  });
  const def = V.EXPORT_FORMAT_BY_ID['fhir-messwerte'];
  assert.equal(def.mime, 'application/x-beispiel+json', 'MIME aus dem Modul');
  // Rot-Beweis: ohne das zweite Modul kommt wieder FHIR, aus dem Modul ab Werk.
  const W = ladeKern().V;
  await depotMit(W, MODUL);
  assert.equal(W.messwerteAusgabe({}).resourceType, 'Bundle');
  assert.equal(W.EXPORT_FORMAT_BY_ID['fhir-messwerte'].mime, AUSGABE.mime);
});

test('[Messwerte·Andocken] andere Codes, Kategorie, Profil und System der Einheiten kommen ohne Eingriff in den Kern an', async () => {
  const { V } = ladeKern();
  const modul = JSON.parse(JSON.stringify(MODUL));
  modul.einheitSystem = 'urn:beispiel:einheiten';
  modul.messreihe = modul.messreihe.map((r) => Object.assign({}, r, { code: { system: 'urn:beispiel:codes', code: r.code.code } }));
  const ausgabe = JSON.parse(JSON.stringify(AUSGABE));
  ausgabe.format = 'beispiel-fhir-andocken';
  ausgabe.ausgabe.jeCode = modul.messreihe.map((r) => ({ code: r.code, angaben: { kategorie: { system: 'urn:beispiel:kategorie', code: 'k-' + r.code.code }, profil: 'urn:beispiel:profil' } }));
  await depotMit(V, modul, [ausgabe]);
  const o = obs(V.messwerteAusgabe({}));
  assert.ok(o.length > 0);
  for (const x of o) {
    assert.deepEqual(x.category, [{ coding: [{ system: 'urn:beispiel:kategorie', code: 'k-' + x.code.coding[0].code }] }]);
    assert.deepEqual(x.meta.profile, ['urn:beispiel:profil']);
    assert.equal(menge(x).system, 'urn:beispiel:einheiten');
    assert.equal(menge(x).code, menge(x).unit);
  }
  // Rot-Beweis: mit den Angaben ab Werk (andere Codes) trägt keine dieser Observations eine Kategorie.
  const W = ladeKern().V;
  await depotMit(W, modul);
  assert.ok(obs(W.messwerteAusgabe({})).every((x) => !x.category));
});

test('[Messwerte·Ohne Angabe] ohne Eintrag in jeCode keine Kategorie, ohne einheitSystem im Modul kein System', async () => {
  const { V } = ladeKern();
  const modul = JSON.parse(JSON.stringify(MODUL));
  delete modul.einheitSystem;
  await depotMit(V, modul);
  const MIT = AUSGABE.ausgabe.jeCode.map((e) => e.code.code);
  const o = obs(V.messwerteAusgabe({}));
  assert.ok(o.length > 0);
  for (const x of o) {
    assert.equal(menge(x).system, undefined, 'ohne System im Modul steht keines');
    assert.equal(menge(x).code, undefined);
    assert.ok(typeof menge(x).unit === 'string' && menge(x).unit);
    assert.equal(!!x.category, MIT.includes(x.code.coding[0].code), 'Kategorie genau dann, wenn das Modul sie nennt: ' + x.code.coding[0].code);
  }
  assert.ok(o.some((x) => !MIT.includes(x.code.coding[0].code)) && o.some((x) => MIT.includes(x.code.coding[0].code)), 'Vorbedingung: beide Fälle kommen vor');
});

test('[Messwerte·Ohne Modul] ohne Ausgabe-Modul gibt es diese Ausgabe nicht', () => {
  // Seit 19.12.2026 (Kern raus, Klasse 5) trägt das nackte Gerüst kein Fachformat, auch den Eintrag fhir-messwerte nicht: geprüft wird
  // darum das Produkt mit seinen Formaten, aber ohne die Format-Module ab Werk (AB_WERK_FORMATMODUL_QUELLEN, das Ausgabe-Modul).
  const { V } = ladeKern({ ohneFormatModule: true });
  assert.equal(V.ausgabeKanal('messwerte'), null);
  assert.equal(V.messwerteAusgabe({}), null);
  assert.equal(V.EXPORT_FORMAT_BY_ID['fhir-messwerte'].toastLeerFn(), true, 'der Weg zeigt „keine Daten“ statt einer Datei');
  // Rot-Beweis: im Produkt ab Werk steht der Kanal.
  assert.ok(ladeKern().V.ausgabeKanal('messwerte'));
});

test('[Messwerte·Vorlage·Einlass] fremde Steuerschlüssel, fehlende Teile, freie Pfade und zu tiefe Vorlagen werden verworfen', () => {
  const { V } = ladeKern();
  const mit = (f) => { const m = JSON.parse(JSON.stringify(AUSGABE)); f(m.ausgabe); return V.formatModulPruefen(m); };
  assert.equal(V.formatModulPruefen(AUSGABE).gueltig, true, 'das Modul ab Werk ist gültig');
  assert.equal(mit((a) => { a.vorlage.x = { '@eval': 'w' }; }).grund, 'ausgabe-vorlage');
  assert.equal(mit((a) => { a.vorlage.x = { '@teil': 'gibtsnicht' }; }).grund, 'ausgabe-vorlage');
  assert.equal(mit((a) => { a.vorlage.x = '{{person.id; alert(1)}}'; }).grund, 'ausgabe-vorlage');
  assert.equal(mit((a) => { a.vorlage.x = { '@je': 'werte' }; }).grund, 'ausgabe-vorlage', '@je ohne @als');
  assert.equal(mit((a) => { a.register = 'sektoren'; }).grund, 'ausgabe-form');
  assert.equal(mit((a) => { a.teile.tief = { a: { b: { c: { d: { e: {} } } } } }; }).grund, 'kein-code-erlaubt');
  const m = JSON.parse(JSON.stringify(AUSGABE)); m.richtung = 'import';
  assert.equal(V.formatModulPruefen(m).grund, 'ausgabe-form');
  // Ein Ausgabe-Modul wird kein Bereichskanal.
  assert.equal(V.formatModulZuExportKanal(AUSGABE), null);
});

// Ein Kern mit einer geänderten Stelle, als Produkt gebacken (für die Rot-Beweise).
function kernMit(alt, neu) {
  const html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.equal(html.split(alt).length, 2, 'die Stelle steht genau einmal im Kern: ' + alt.slice(0, 60));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messwerte-grenzen-'));
  try {
    fs.writeFileSync(path.join(dir, 'vivodepot.html'), html.replace(alt, neu));
    return ladeKern({ htmlPfad: path.join(dir, 'vivodepot.html'), backen: true }).V;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const mitAusgabe = (f) => { const m = JSON.parse(JSON.stringify(AUSGABE)); f(m); return m; };

test('[Messwerte·Vorlage·Grenzen·Zyklus] ein Teil, der sich selbst enthält, auch über Umwege, wird verworfen', () => {
  const { V } = ladeKern();
  const selbst = mitAusgabe((m) => { m.ausgabe.teile.a = { x: [{ '@teil': 'a' }, { '@teil': 'a' }] }; });
  const umweg = mitAusgabe((m) => { m.ausgabe.teile.a = { x: { '@teil': 'b' } }; m.ausgabe.teile.b = { y: { '@wenn': 'jetzt', '@teil': 'c', '@sonst': 'a' } }; m.ausgabe.teile.c = { z: 1 }; });
  assert.equal(V.formatModulPruefen(selbst).grund, 'ausgabe-vorlage');
  assert.equal(V.formatModulPruefen(umweg).grund, 'ausgabe-vorlage');
  // Rot-Beweis: ohne die Zyklusprüfung ginge das Modul durch.
  const W = kernMit("  if (_vorlageTeileZyklisch(teile)) return nein('ausgabe-vorlage');\n", '');
  assert.equal(W.formatModulPruefen(selbst).gueltig, true);
});

test('[Messwerte·Vorlage·Grenzen·Knoten] über der Grenze der Ausgabeknoten entsteht keine Datei', async () => {
  const GRENZE = 'const _VORLAGE_AUSGABE_HOECHSTENS = 64 * 2 * 1000 * 1000;';
  const V = kernMit(GRENZE, 'const _VORLAGE_AUSGABE_HOECHSTENS = 200;');
  await depotMit(V, MODUL);
  assert.throws(() => V.messwerteAusgabe({}), /ausgabe-zu-gross/);
  // Rot-Beweis: ohne die Meldung entstünde eine halbe Datei.
  const W = kernMit("  if (zaehler.n > zaehler.grenze) throw new Error('ausgabe-zu-gross');\n", '');
  const html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.ok(html.includes(GRENZE));
  await depotMit(W, MODUL);
  assert.equal(typeof W.messwerteAusgabe({}), 'object', 'Vorbedingung: der Kern ohne Meldung schreibt');
});

test('[Messwerte·Vorlage·Grenzen·Schlüssel] __proto__, constructor und prototype als Schlüssel oder @als werden verworfen', () => {
  const { V } = ladeKern();
  const proto = JSON.parse(JSON.stringify(AUSGABE).replace('"resourceType":"Bundle"', '"__proto__":{"x":1},"resourceType":"Bundle"'));
  assert.equal(V.formatModulPruefen(proto).gueltig, false);
  const ctor = mitAusgabe((m) => { m.ausgabe.jeCode[0].angaben.constructor = 'x'; });
  assert.equal(V.formatModulPruefen(ctor).gueltig, false);
  const als = mitAusgabe((m) => { m.ausgabe.vorlage.entry[1]['@als'] = 'constructor'; });
  assert.equal(V.formatModulPruefen(als).grund, 'ausgabe-vorlage');
  // Rot-Beweis: ohne die Liste der verbotenen Namen ginge @als 'constructor' durch.
  const W = kernMit(" || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(knoten[s]) >= 0)) return false;", ')) return false;');
  assert.equal(W.formatModulPruefen(als).gueltig, true);
});

test('[Messwerte·Vorlage·Grenzen·Datenformat] MIME und Endung nur aus der Liste der Datenformate', () => {
  const { V } = ladeKern();
  const mit = (mime, endung) => V.formatModulPruefen(mitAusgabe((m) => { m.mime = mime; m.endung = endung; }));
  for (const [mime, endung] of [['text/html', 'json'], ['image/svg+xml', 'json'], ['application/javascript', 'json'], ['application/json', 'html'],
    ['application/json', 'svg'], ['application/json', 'js'], ['application/json', 'mjs'], ['application/xhtml+xml', 'json'], ['application/json', 'htm']]) {
    assert.equal(mit(mime, endung).grund, 'ausgabe-form', mime + ' .' + endung);
  }
  for (const [mime, endung] of [['application/fhir+json', 'json'], ['application/json', 'json'], ['application/xml', 'xml'], ['text/csv', 'csv']]) {
    assert.equal(mit(mime, endung).gueltig, true, mime + ' .' + endung);
  }
  // Rot-Beweis: mit einem freien Muster ginge text/html durch.
  const W = kernMit("  if (typeof modul.mime !== 'string' || _OUTPUT_MIME_BARRED.test(modul.mime)\n    || !_outputAllowed('outputKinds',", "  if (false && !_outputAllowed('outputKinds',");
  assert.equal(W.formatModulPruefen(mitAusgabe((m) => { m.mime = 'text/html'; })).gueltig, true);
});

/* [Messwerte·Modul-Region] (09.12.2026, Bedingung zum Schnitt Nr. 9 in tests/andock-code.test.js): die Region AB_WERK_FORMATMODUL_QUELLEN
   des gebackenen Produkts ist byte-gleich aus den Modul-Quelldateien erzeugt — so schreibt tools/lib/produkt-text-erzeugen.js sie
   (`const <Kennung> = <JSON>;`). Nur dann ist der Schnitt kein Versteck: was dort steht, steht in den Dateien unter tools/. */
test('[Messwerte·Modul-Region] die Region der Format-Module ab Werk ist byte-gleich aus den Modul-Quellen erzeugt', () => {
  const soll = (module) => '\nconst AB_WERK_FORMATMODUL_QUELLEN = ' + JSON.stringify(module) + ';\n';
  const region = (src) => /\/\* AB_WERK_FORMATMODUL_QUELLEN:BEGIN \*\/([\s\S]*?)\/\* AB_WERK_FORMATMODUL_QUELLEN:END \*\//.exec(src);
  // Jedes Rezept im Baum (im öffentlichen Zuschnitt nur die dort baubaren) schaltet dieselben Module ein (U2-ADR-530 Nr. 10).
  const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
  assert.ok(PRODUKTE.length > 0);
  for (const p of PRODUKTE) {
    const r = region(ladeKern({ produkt: p.slug }).src);
    assert.ok(r, 'die Region steht im gebackenen Produkt ' + p.slug);
    assert.equal(r[1], soll([MODUL, AUSGABE]), 'byte-gleich aus den Quellen: ' + p.slug);
  }
  const m = region(ladeKern().src);
  // Rot-Beweis: ein Byte mehr in der Region (etwa ein Code, der nicht in der Quelle steht) fiele auf.
  const fremd = JSON.parse(JSON.stringify(MODUL)); fremd.messreihe[0].code.code += 'x';
  assert.notEqual(m[1], soll([fremd, AUSGABE]));
  // Außerhalb der Region: im Gerüst (ohne Module) steht kein Code des Moduls.
  const geruest = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.ok(/AB_WERK_FORMATMODUL_QUELLEN:BEGIN \*\/\nconst AB_WERK_FORMATMODUL_QUELLEN = Object\.freeze\(\[\]\);\n\/\* AB_WERK_FORMATMODUL_QUELLEN:END/.test(geruest),
    'das Gerüst trägt die Region leer');
});

/* [Messwerte·Altbestand System] (09.12.2026, Bedingung Krypto zu 79ff38541c6f): ein Messwert, der vor dem Wagen ohne einheitSystem
   eingelesen wurde, verliert in der Ausgabe das System der Einheit nicht — es kommt aus dem Modul, dessen Regel Code und Einheit trägt.
   Rot-Beweis: die Ausgabe ohne diesen Rückgriff (nur m.einheitSystem) ließe das System weg. */
test('[Messwerte·Altbestand System] ein Messwert ohne einheitSystem bekommt das System aus dem Modul seines Codes', async () => {
  const { V } = ladeKern();
  await depotMit(V, MODUL);
  const d = V.getData();
  for (const m of d.messwerte) delete m.einheitSystem;   // so liegen Werte im Depot, die vor dem Wagen eingelesen wurden
  V.setData(d);
  assert.ok(V.messwerteListe().every((m) => m.einheitSystem === undefined), 'Vorbedingung: kein Messwert trägt das System');
  const o = obs(V.messwerteAusgabe({}));
  assert.ok(o.length > 0);
  for (const x of o) {
    assert.equal(menge(x).system, MODUL.einheitSystem, 'System aus dem Modul: ' + x.code.coding[0].code);
    assert.equal(menge(x).code, menge(x).unit);
  }
  // Rot-Beweis: der Stand ohne Rückgriff.
  const html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const alt = "system: m.einheitSystem || systemJe.get(sk(m.code) + '\\u0001' + m.einheit) || undefined });";
  assert.equal(html.split(alt).length, 2, 'die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messwerte-altbestand-'));
  try {
    fs.writeFileSync(path.join(dir, 'vivodepot.html'), html.replace(alt, 'system: m.einheitSystem });'));
    const W = ladeKern({ htmlPfad: path.join(dir, 'vivodepot.html'), backen: true }).V;
    await depotMit(W, MODUL);
    const d2 = W.getData(); for (const m of d2.messwerte) delete m.einheitSystem; W.setData(d2);
    assert.ok(obs(W.messwerteAusgabe({})).every((x) => menge(x).system === undefined), 'ohne Rückgriff fiele das System weg');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
