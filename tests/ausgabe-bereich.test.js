'use strict';
/* Register `bereich` des Motors der Ausgabe-Vorlagen (15.12.2026): ein Bereich des Templates als neutraler Kontext, die Form steht nur im
   Format-Modul. Prüfmodul: tests/fixtures/ausgabe-bereich-pruefmodul.json (ein Testmodul, kein Produktinhalt). Das Urteil des
   HL7-Validators über dasselbe Erzeugnis fällt in tests/konformitaet/externe-validatoren.mjs (Fall „ausgabe-bereich-gesundheit“).
   [Ausgabe·Bereich·Kern ohne Inhalte]  der Kern-Weg nennt keinen Ressourcen- oder Elementnamen und keinen Bereich
   [Ausgabe·Bereich·Freigabe]           sensible Angaben nur mit Freigabe; `nurKennungen` lässt nur Freigegebenes hinein
   [Ausgabe·Bereich·Listen]             Listen, Chips und Teile ergeben wiederholte Elemente; je Eintrag eine eigene Kennung
   [Ausgabe·Tabelle]                    Abbildung über eine Tabelle des Moduls; ohne Eintrag entfällt das Element; Grenzen beim Einlass
   [Ausgabe·Kennungen]                  je genanntem Namen eine eigene uuid; ungültige Namen werden verworfen
   [Ausgabe·Beschriftung]               `|beschriftung` setzt den Anzeigetext statt des Optionswerts, auch je Listenzeile
   [Ausgabe·Leer]                       `|leer` lässt einen fehlenden Wert mitten im Text leer, statt das Element zu verwerfen
   [Ausgabe·Tabelle·Grenze]             jeder Knoten eines kopierten Tabelleneintrags zählt auf die Grenze der Ausgabe (Bedingung Krypto)
   [Ausgabe·Nichts·Keine Datei]         gibt der Bereich nichts her, entsteht keine Datei „null“, und die Person erfährt den Grund
   [Ausgabe·Kennung·Grund sagen]        fehlt eine Pflicht-Freigabe, nennt die Meldung die Kennung: nicht freigegeben oder nicht eingetragen
   [Ausgabe·Filter·Einlass]             unbekannte, doppelte oder falsch gestellte Filter werden beim Einlass verworfen
   [Ausgabe·Bereich·Exportweg]          das Modul wird ein Exportweg seines Bereichs; ein Standard mit Register nur signiert oder ab Werk
   [Kennung·…]                          Freigabe einer Kennung je Ausgabe (Abschnitt am Ende der Datei)
   Rot-Beweise je Probe. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ausgabe-bereich-pruefmodul.json'), 'utf8'));
const kopie = (x) => JSON.parse(JSON.stringify(x));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function depot(V, blut, ohneEingriff) {
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Prüfung');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [V.chipAusEingabe('snomedAllergen', 'Penicillin'), { text: 'Hausstaub' }]);
  if (!ohneEingriff) V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'Blinddarm', year: '1990' });
  V.sektorFeldSetzen('health', 'bloodType', blut || 'A+');
}
const kanal = (V, m) => {
  const g = V.formatModulPruefen(m || MODUL);
  assert.equal(g.gueltig, true, 'Prüfmodul gültig: ' + g.grund);
  return g.kanal;
};
const arten = (b) => b.entry.map((e) => e.resource.resourceType);

function funktion(src, name) {
  const a = src.indexOf('\nfunction ' + name + '(');
  assert.ok(a >= 0, 'Funktion steht im Kern: ' + name);
  return src.slice(a, src.indexOf('\n}\n', a) + 2);
}
const ohneKommentare = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const STELLEN = ['_ausgabePerson', '_ausgabeAusVorlage', '_ausgabeChip', 'bereichAusgabeKontext', 'bereichAusgabe', '_vorlageTabelle',
  '_vorlageTabellenPruefen', '_ausgabeBereichExportKanal', '_vorlageFilter', '_vorlageBeschriftungPfad', '_vorlagePlatzWert'];
// Was das Prüfmodul an Form trägt: jeder Schlüssel, der kein Steuerschlüssel ist, und die Bereichskennung.
function formNamen(knoten, aus) {
  if (Array.isArray(knoten)) { knoten.forEach((x) => formNamen(x, aus)); return aus; }
  if (knoten && typeof knoten === 'object') for (const k of Object.keys(knoten)) { if (k.charAt(0) !== '@') aus.add(k); formNamen(knoten[k], aus); }
  return aus;
}
// `birthDate` ist zugleich die Kennung des Felds im Bereich der Identität (der Kern filtert die Freigabe danach), wie bei den Messwerten.
const NEUTRAL = new Set(['birthDate', 'register', 'bereich', 'vorlage', 'teile', 'tabellen', 'kennungen', 'code', 'system', 'text', 'status', 'name']
  .concat(Object.keys(MODUL.ausgabe.teile), Object.keys(MODUL.ausgabe.tabellen)));
const FORM = [...formNamen(MODUL.ausgabe, new Set())].filter((w) => !NEUTRAL.has(w) && /^[A-Za-z]{3,}$/.test(w)).concat([MODUL.ausgabe.bereich]);
function formIm(text) {
  const roh = ohneKommentare(text);
  return FORM.filter((w) => new RegExp('\\b' + w + '\\b').test(roh));
}

test('[Ausgabe·Bereich·Kern ohne Inhalte] der Kern-Weg nennt keinen Ressourcen- oder Elementnamen und keinen Bereich', () => {
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.ok(FORM.includes('resourceType') && FORM.includes('health'), 'Suchraum besetzt');
  for (const n of STELLEN) assert.deepEqual(formIm(funktion(src, n)), [], n + ' trägt Form des Moduls');
  // Rot-Beweis: ein gepflanzter Ressourcenname fällt auf.
  assert.deepEqual(formIm(funktion(src, 'bereichAusgabe').replace('return _ausgabeAusVorlage', "o.resourceType = 'Bundle'; return _ausgabeAusVorlage")), ['resourceType']);
});

test('[Ausgabe·Bereich·Freigabe] sensible Angaben nur mit Freigabe, nurKennungen lässt nur Freigegebenes hinein', async () => {
  const { V } = ladeKern();
  await depot(V);
  const k = kanal(V);
  // Ohne Freigabe: der Bereich Gesundheit ist ganz sensibel, also entsteht keine Ausgabe.
  assert.equal(V.bereichAusgabe(k, {}), null);
  const voll = V.bereichAusgabe(k, { sensibel: true });
  assert.deepEqual(arten(voll), ['Composition', 'Patient', 'AllergyIntolerance', 'AllergyIntolerance', 'Procedure', 'Observation']);
  // nurKennungen: nur die Allergien (und Name/Geburtsdatum) sind freigegeben.
  const frei = new Set(['health.allergiesMedicationFoodOther', 'identity.givenName', 'identity.familyName', 'identity.birthDate']);
  const teil = V.bereichAusgabe(k, { sensibel: true, nurKennungen: frei });
  assert.deepEqual(arten(teil), ['Composition', 'Patient', 'AllergyIntolerance', 'AllergyIntolerance']);
  assert.equal(teil.entry[0].resource.section.length, 1, 'nur der Abschnitt der freigegebenen Angabe');
  // Ohne Freigabe des Geburtsdatums steht es nicht am Patienten.
  const ohneGeb = V.bereichAusgabe(k, { sensibel: true, nurKennungen: new Set(['health.allergiesMedicationFoodOther', 'identity.givenName']) });
  assert.equal(ohneGeb.entry[1].resource.birthDate, undefined);
  assert.deepEqual(ohneGeb.entry[1].resource.name, [{ given: ['Maria'] }]);
  // Rot-Beweis: mit voller Freigabe steht das Geburtsdatum.
  assert.equal(voll.entry[1].resource.birthDate, '1950-03-14');
});

test('[Ausgabe·Bereich·Listen] Listen, Chips und Teile ergeben wiederholte Elemente, je Eintrag eine eigene Kennung', async () => {
  const { V } = ladeKern();
  await depot(V);
  const b = V.bereichAusgabe(kanal(V), { sensibel: true, jetzt: new Date('2026-12-15T10:00:00Z') });
  assert.equal(b.timestamp, '2026-12-15T10:00:00.000Z');
  const [pen, staub] = b.entry.filter((e) => e.resource.resourceType === 'AllergyIntolerance').map((e) => e.resource);
  assert.deepEqual(pen.code.coding, [{ system: 'http://snomed.info/sct', code: '91936005' }], 'Chip mit Code: System aus der Code-Liste');
  assert.equal(staub.code.coding, undefined, 'Chip ohne Code: die Codierung entfällt, der Text bleibt');
  assert.equal(staub.code.text, 'Hausstaub');
  const proc = b.entry.find((e) => e.resource.resourceType === 'Procedure').resource;
  assert.equal(proc.code.text, 'Blinddarm');
  assert.equal(proc.performedString, '1990');
  const urls = b.entry.map((e) => e.fullUrl);
  assert.equal(new Set(urls).size, urls.length, 'jede Ressource hat ihre eigene fullUrl');
  const refs = b.entry[0].resource.section.flatMap((s) => s.entry.map((e) => e.reference));
  assert.ok(refs.every((r) => urls.includes(r)), 'jeder Abschnitt verweist auf eine Ressource im Bündel');
  // Rot-Beweis: ohne Listeneintrag entfällt der Abschnitt samt Ressource.
  const { V: W } = ladeKern();
  await depot(W, 'A+', true);
  const ohne = W.bereichAusgabe(kanal(W), { sensibel: true });
  assert.ok(!arten(ohne).includes('Procedure'));
  assert.ok(!ohne.entry[0].resource.section.some((s) => s.title === 'Eingriffe'));
});

test('[Ausgabe·Tabelle] Abbildung über eine Tabelle des Moduls, ohne Eintrag entfällt das Element, Grenzen beim Einlass', async () => {
  const { V } = ladeKern();
  await depot(V, 'A+');
  const obs = V.bereichAusgabe(kanal(V), { sensibel: true }).entry.find((e) => e.resource.resourceType === 'Observation').resource;
  assert.deepEqual(obs.valueCodeableConcept, MODUL.ausgabe.tabellen.blutgruppe['A+']);
  // Rot-Beweis: ein Wert ohne Tabelleneintrag lässt das Element weg.
  const { V: W } = ladeKern();
  await depot(W, 'B+');
  const ohne = W.bereichAusgabe(kanal(W), { sensibel: true }).entry.find((e) => e.resource.resourceType === 'Observation').resource;
  assert.equal(ohne.valueCodeableConcept, undefined);
  // Einlass: __proto__ als Tabellenschlüssel, unbekannte Tabelle, Tabelle mitten im Text, Platzhalter in einem Eintrag.
  const mit = (fn) => { const m = kopie(MODUL); fn(m.ausgabe); return V.formatModulPruefen(m); };
  const proto = JSON.parse(JSON.stringify(MODUL).replace('"A+":', '"__proto__":'));
  assert.equal(V.formatModulPruefen(proto).gueltig, false, '__proto__ als Schlüssel');
  assert.equal(mit((a) => { a.teile.blutgruppe.valueCodeableConcept = '{{felder.bloodType|tabelle:fehlt}}'; }).gueltig, false, 'unbekannte Tabelle');
  assert.equal(mit((a) => { a.teile.blutgruppe.valueCodeableConcept = 'Gruppe {{felder.bloodType|tabelle:blutgruppe}}'; }).gueltig, false, 'mitten im Text');
  assert.equal(mit((a) => { a.tabellen.blutgruppe['A+'] = '{{person.id}}'; }).gueltig, false, 'Platzhalter im Eintrag');
  assert.equal(mit((a) => { a.tabellen.blutgruppe['A+'] = { '@teil': 'patient' }; }).gueltig, false, 'Steuerschlüssel im Eintrag');
  assert.equal(mit((a) => { a.tabellen.blutgruppe = Object.fromEntries(Array.from({ length: 2001 }, (_, i) => ['w' + i, 'x'])); }).gueltig, false, 'zu viele Einträge');
  assert.equal(mit(() => {}).gueltig, true, 'Gegenprobe: das Prüfmodul selbst ist gültig');
});

test('[Ausgabe·Kennungen] je genanntem Namen eine eigene uuid, ungültige Namen werden verworfen', async () => {
  const { V } = ladeKern();
  await depot(V);
  const b = V.bereichAusgabe(kanal(V), { sensibel: true });
  const comp = b.entry[0].fullUrl.slice(9), blut = b.entry.find((e) => e.resource.resourceType === 'Observation').fullUrl.slice(9);
  assert.match(comp, UUID);
  assert.match(blut, UUID);
  assert.notEqual(comp, blut);
  assert.notEqual(V.bereichAusgabe(kanal(V), { sensibel: true }).entry[0].fullUrl, b.entry[0].fullUrl, 'je Ausgabe neu');
  for (const schlecht of [['__proto__'], ['a', 'a'], ['1x'], 'composition', Array.from({ length: 51 }, (_, i) => 'k' + i)]) {
    const m = kopie(MODUL); m.ausgabe.kennungen = schlecht;
    assert.equal(V.formatModulPruefen(m).gueltig, false, JSON.stringify(schlecht).slice(0, 40));
  }
});

test('[Ausgabe·Bereich·Exportweg] das Modul wird ein Exportweg seines Bereichs; ein Standard mit Register nur signiert oder ab Werk', async () => {
  const { V } = ladeKern();
  await depot(V);
  const def = V.formatModulZuExportKanal(MODUL);
  assert.ok(def, 'Exportweg entsteht');
  assert.equal(def.sektor, MODUL.ausgabe.bereich);
  assert.equal(def.mime, MODUL.mime);
  assert.equal(def.baue({ sensibel: true }).resourceType, 'Bundle');
  // Rot-Beweis: mit einem Standard samt Register und ohne Signatur kein Exportweg.
  const m = kopie(MODUL); m.standard = { register: 'fhir-r4', fassung: 'R4 4.0.1' };
  assert.equal(V.formatModulZuExportKanal(m), null);
  // Ohne Bereich ist ein Modul auf dem Register `bereich` keins, und ein Bereich auf dem Register messwerte ebenso.
  const ohneBereich = kopie(MODUL); delete ohneBereich.ausgabe.bereich;
  assert.equal(V.formatModulPruefen(ohneBereich).gueltig, false);
  const falsch = kopie(MODUL); falsch.ausgabe.register = 'messwerte';
  assert.equal(V.formatModulPruefen(falsch).gueltig, false);
});

// Ein Modul mit Narrativ: Blutgruppe als Beschriftung, Eingriff je Zeile, ein fehlender Wert mitten im Text.
function mitNarrativ(div) {
  const m = kopie(MODUL);
  m.ausgabe.teile.blutgruppe.text = { status: 'generated', div };
  return m;
}

test('[Ausgabe·Beschriftung] |beschriftung setzt den Anzeigetext statt des Optionswerts, auch je Listenzeile', async () => {
  const { V } = ladeKern();
  await depot(V, 'A-');
  const div = '<div xmlns="http://www.w3.org/1999/xhtml">{{felder.bloodType|beschriftung|xml}}</div>';
  const obs = V.bereichAusgabe(kanal(V, mitNarrativ(div)), { sensibel: true }).entry.find((e) => e.resource.resourceType === 'Observation').resource;
  assert.equal(obs.text.div, '<div xmlns="http://www.w3.org/1999/xhtml">A−</div>', 'die Beschriftung (A mit Minuszeichen), nicht der Optionswert A-');
  // Rot-Beweis: ohne den Filter steht der Optionswert.
  const roh = V.bereichAusgabe(kanal(V, mitNarrativ('<div xmlns="http://www.w3.org/1999/xhtml">{{felder.bloodType}}</div>')), { sensibel: true })
    .entry.find((e) => e.resource.resourceType === 'Observation').resource;
  assert.equal(roh.text.div, '<div xmlns="http://www.w3.org/1999/xhtml">A-</div>');
  // Je Listenzeile: die Beschriftung liegt neben den Werten der Zeile.
  const k = V.bereichAusgabeKontext('health', { sensibel: true });
  assert.deepEqual(k.listen.operationsProcedures[0].beschriftung, { procedure: 'Blinddarm', year: '1990' });
  assert.equal(k.beschriftung.bloodType, 'A−');
  assert.equal(k.felder.bloodType, 'A-');
  // Ohne Freigabe auch keine Beschriftung (dieselben Tore).
  assert.equal(V.bereichAusgabeKontext('health', {}), null);
});

test('[Ausgabe·Leer] |leer lässt einen fehlenden Wert mitten im Text leer, statt das Element zu verwerfen', async () => {
  const { V } = ladeKern();
  await depot(V);
  const mit = '<div xmlns="http://www.w3.org/1999/xhtml">Blutgruppe {{felder.bloodType|beschriftung|xml}}{{felder.fehlt|leer}}</div>';
  const obs = V.bereichAusgabe(kanal(V, mitNarrativ(mit)), { sensibel: true }).entry.find((e) => e.resource.resourceType === 'Observation').resource;
  assert.equal(obs.text.div, '<div xmlns="http://www.w3.org/1999/xhtml">Blutgruppe A+</div>');
  // Rot-Beweis: ohne |leer entfällt der ganze Text.
  const ohne = '<div xmlns="http://www.w3.org/1999/xhtml">Blutgruppe {{felder.bloodType|beschriftung|xml}}{{felder.fehlt}}</div>';
  const obs2 = V.bereichAusgabe(kanal(V, mitNarrativ(ohne)), { sensibel: true }).entry.find((e) => e.resource.resourceType === 'Observation').resource;
  assert.equal(obs2.text.div, undefined);
});

test('[Ausgabe·Filter·Einlass] unbekannte, doppelte oder falsch gestellte Filter werden beim Einlass verworfen', () => {
  const { V } = ladeKern();
  const pruef = (div) => V.formatModulPruefen(mitNarrativ(div)).gueltig;
  assert.equal(pruef('{{felder.bloodType|beschriftung|xml}} und {{felder.x|leer}}'), true, 'Gegenprobe gültig');
  assert.equal(pruef('{{felder.bloodType|fett}}'), false, 'unbekannter Filter');
  assert.equal(pruef('a {{felder.bloodType|xml|xml}}'), false, 'doppelter Filter');
  assert.equal(pruef('{{felder.bloodType|leer}}'), false, '|leer als ganzer Text');
  assert.equal(pruef('{{person.anzeige|beschriftung}}'), false, '|beschriftung ohne felder im Pfad');
  assert.equal(pruef('{{felder.bloodType|tabelle:blutgruppe|xml}}'), false, 'Tabelle mit weiterem Filter');
  assert.equal(pruef('a {{felder.bloodType|tabelle:blutgruppe}}'), false, 'Tabelle mitten im Text');
});

// Ein Kern mit ersetzten Stellen (je Stelle genau einmal), aus einer Wegwerf-Kopie geladen.
function kernMit(ersetzungen) {
  let html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  for (const [alt, neu] of ersetzungen) {
    assert.equal(html.split(alt).length, 2, 'die Stelle steht genau einmal im Kern: ' + alt.slice(0, 60));
    html = html.replace(alt, neu);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ausgabe-bereich-grenze-'));
  try {
    fs.writeFileSync(path.join(dir, 'vivodepot.html'), html);
    return ladeKern({ htmlPfad: path.join(dir, 'vivodepot.html'), backen: true }).V;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Ausgabe·Tabelle·Grenze] jeder Knoten eines kopierten Tabelleneintrags zählt auf die Grenze der Ausgabe', async () => {
  const KLEIN = ['const _VORLAGE_AUSGABE_HOECHSTENS = 64 * 2 * 1000 * 1000;', 'const _VORLAGE_AUSGABE_HOECHSTENS = 300;'];
  // Ein Eintrag mit über 200 Knoten, je Allergie kopiert: die Vorlage selbst bleibt unter 300 Knoten, die Kopien nicht.
  const m = kopie(MODUL);
  m.ausgabe.tabellen.gross = { 'Stoff 0': { liste: Array.from({ length: 100 }, (_, i) => i), mehr: Array.from({ length: 100 }, (_, i) => i) } };   // flach: die Tiefe des Moduls bleibt unter 6
  m.ausgabe.tabellen.gross['Stoff 1'] = m.ausgabe.tabellen.gross['Stoff 0'];
  m.ausgabe.teile.allergie.code.extension = '{{a.text|tabelle:gross}}';
  const fuellen = async (V) => {
    await depot(V);
    V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Stoff 0' }, { text: 'Stoff 1' }]);
  };
  const V = kernMit([KLEIN]);
  await fuellen(V);
  const k = V.formatModulPruefen(m).kanal;
  assert.ok(k, 'Modul mit großer Tabelle ist gültig');
  assert.throws(() => V.bereichAusgabe(k, { sensibel: true }), /ausgabe-zu-gross/);
  // Rot-Beweis: zählt die Kopie nur als ein Knoten, entsteht unter derselben Grenze eine Datei.
  const W = kernMit([KLEIN, ['    if (zaehler) zaehler.n += _vorlageKnoten(t[String(x)]);\n', '']]);
  await fuellen(W);
  const b = W.bereichAusgabe(W.formatModulPruefen(m).kanal, { sensibel: true });
  assert.equal(b.resourceType, 'Bundle', 'Vorbedingung: ohne Zählen der Kopie bliebe die Grenze unberührt');
  assert.equal(b.entry.filter((e) => e.resource.resourceType === 'AllergyIntolerance').length, 2);
});

/* FREIGABE EINER KENNUNG JE AUSGABE (15.12.2026, Bau-Wort PMO mit Kennung unter fünf Bedingungen der Krypto-Rolle).
   [Kennung·Ohne Freigabe]   ohne Freigabe keine Datei eines Moduls mit `freigabePflicht`, und kein Modul trägt eine Kennung ohne Freigabe
   [Kennung·Mit Freigabe]    mit Freigabe steht die Kennung nur am Patienten und an der Ärztin, mit System aus dem Rechtsraum-Modul
   [Kennung·Kern]            Kern und Template nennen keine Art, nur die Rolle; Art und System stehen nur im Rechtsraum-Modul; Einlass der Form
   [Kennung·Nicht gemerkt]   die Freigabe ist nur ein Parameter des einen Aufrufs: der nächste Export ohne Häkchen trägt keine Kennung
   [Kennung·Übersicht]       die Zeile der Freigabe startet aus und wird nicht gemerkt
   Rot-Beweise je Probe. */
const KVNR = 'A123456780';
const ANR = '123456601';
const PRAKTISCH = { resourceType: 'Practitioner' };
// Das Prüfmodul, erweitert um zwei Freigaben: die Kennung am Patienten, eine Ärztin mit ihrer Kennung.
function kennungsModul(pflicht) {
  const m = kopie(MODUL);
  m.format = 'pruef-bereich-gesundheit-kennung';
  m.ausgabe.freigabe = [{ name: 'patient', kennung: 'person' }, { name: 'arzt', kennung: 'gegenzeichnung' }];
  if (pflicht) m.ausgabe.freigabePflicht = true;
  m.ausgabe.teile.patient.identifier = [{ '@mit': 'freigabe.patient', '@als': 'k', system: '{{k.system}}', value: '{{k.wert}}' }];
  // Als Teil, denn ein Format-Modul ist höchstens sechs Ebenen tief.
  m.ausgabe.teile.arzt = Object.assign({}, PRAKTISCH, { identifier: [{ system: '{{a.system}}', value: '{{a.wert}}' }] });
  m.ausgabe.vorlage.entry.push({ '@mit': 'freigabe.arzt', '@als': 'a', resource: { '@teil': 'arzt' } });
  return m;
}
// Der Rechtsraum ab Werk backt das Rezept des Produkts; der rohe Kern ist leer, die Probe legt das deutsche Modul hinein.
const RR_DE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'rechtsraum-de-modul.json'), 'utf8'));
function rechtsraumAbWerk(V) {
  if (!V.AB_WERK_RECHTSRAUM_PRODUKT.some((m) => m && m.rechtsraum === 'DE')) V.AB_WERK_RECHTSRAUM_PRODUKT.push(RR_DE);
}
async function kennungsDepot(V) {
  rechtsraumAbWerk(V);
  await depot(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.sektorFeldSetzen('advanceCare', 'ecpPhysicianIdentifier', ANR);
}
// Wo die Werte der Kennungen im Erzeugnis stehen: je Fund der Ressourcentyp, in dem er steht.
function kennungsOrte(b) {
  const orte = [];
  const lauf = (x, typ) => {
    if (typeof x === 'string') { if (x.includes(KVNR) || x.includes(ANR)) orte.push(typ || '-'); return; }
    if (Array.isArray(x)) { x.forEach((y) => lauf(y, typ)); return; }
    if (x && typeof x === 'object') for (const k of Object.keys(x)) lauf(x[k], x.resourceType || typ);
  };
  lauf(b, null);
  return orte;
}

test('[Kennung·Ohne Freigabe] ohne Freigabe keine Datei, und kein Modul trägt eine Kennung ohne Freigabe', async () => {
  const { V } = ladeKern();
  await kennungsDepot(V);
  const pflicht = kanal(V, kennungsModul(true));
  assert.equal(V.bereichAusgabe(pflicht, { sensibel: true }), null, 'ohne Freigabe keine Datei');
  const gruende = [];
  assert.equal(V.bereichAusgabe(pflicht, { sensibel: true, kennungFreigabe: new Set(['patient']), _ausgabeGruende: gruende }), null, 'eine Freigabe fehlt: keine Datei');
  const arztArt = V.rechtsraumKennungsart('gegenzeichnung');
  assert.deepEqual(gruende, [{ grund: 'kennung-nicht-freigegeben', namen: ['arzt'],
    fehlend: [{ name: 'arzt', label: (arztArt && arztArt.label) || '', eingetragen: true }] }], 'der Grund nennt die fehlende Freigabe');
  // Ein Modul ohne Freigabe (wie die IPS) trägt keine Kennung, auch wenn die Person sensible Angaben freigibt und einen Namen anhakt.
  const ips = kanal(V);
  const b = V.bereichAusgabe(ips, { sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) });
  assert.deepEqual(kennungsOrte(b), []);
  assert.ok(!JSON.stringify(b).includes('"identifier":[{"system":"http'), 'kein identifier mit Kennung');
  // Die Kennung geht nie in felder, beschriftung oder listen des Kontexts.
  const kx = V.bereichAusgabeKontext('health', { sensibel: true });
  assert.equal(kx.felder.insuranceNumber, undefined);
  assert.equal(kx.beschriftung.insuranceNumber, undefined);
  // Rot-Beweis: ohne die Marke am Feld stünde sie im Kontext.
  const def = V.feldDefFuer('health', 'insuranceNumber');
  const marke = def.kennung;
  delete def.kennung;
  try { assert.equal(V.bereichAusgabeKontext('health', { sensibel: true }).felder.insuranceNumber, KVNR, 'Rot-Beweis: ohne Marke im Kontext'); }
  finally { def.kennung = marke; }
});

test('[Kennung·Mit Freigabe] mit Freigabe steht die Kennung nur am Patienten und an der Ärztin', async () => {
  const { V } = ladeKern();
  await kennungsDepot(V);
  const k = kanal(V, kennungsModul(true));
  const b = V.bereichAusgabe(k, { sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) });
  assert.ok(b, 'mit beiden Freigaben entsteht die Datei');
  assert.deepEqual(kennungsOrte(b).sort(), ['Patient', 'Practitioner']);
  const patient = b.entry.find((e) => e.resource.resourceType === 'Patient').resource;
  assert.deepEqual(patient.identifier, [{ system: 'http://fhir.de/sid/gkv/kvid-10', value: KVNR }]);
  const arzt = b.entry.find((e) => e.resource.resourceType === 'Practitioner').resource;
  assert.deepEqual(arzt.identifier, [{ system: 'https://fhir.kbv.de/NamingSystem/KBV_NS_Base_ANR', value: ANR }]);
  // Ohne Pflicht und mit einer Freigabe: nur diese.
  const nurPatient = V.bereichAusgabe(kanal(V, kennungsModul(false)), { sensibel: true, kennungFreigabe: new Set(['patient']) });
  assert.deepEqual(kennungsOrte(nurPatient), ['Patient']);
  // Eine Kennung, die der Form des Rechtsraums nicht genügt, wird nicht angeboten.
  V.sektorFeldSetzen('advanceCare', 'ecpPhysicianIdentifier', '12');
  assert.deepEqual(V.ausgabeKennungAngebote(k).map((z) => z.name), ['patient']);
  // Rot-Beweis: ohne die Prüfung der Freigabe käme die Kennung auch ohne Häkchen hinein.
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.match(funktion(src, 'ausgabeKennungFreigabe'), /if \(!an \|\| !an\.size\) return aus;/);
});

test('[Kennung·Kern] Kern und Template nennen keine Art, nur die Rolle; Art und System stehen nur im Rechtsraum-Modul; Einlass der Form', () => {
  const { V } = ladeKern({ zusatzBindungen: ['formatAngaben'] });
  rechtsraumAbWerk(V);
  const src = ohneKommentare(fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8'));
  // Die Templates so, wie die Anwendung sie geladen hat (in jeder Fassung, auch im öffentlichen Zuschnitt); sie tragen die Rollen.
  const vorlagen = JSON.stringify(V.SEKTOREN);
  assert.ok(vorlagen.includes('"kennung":"person"') && vorlagen.includes('"kennung":"gegenzeichnung"'), 'Vorbedingung: die Rollen stehen am Feld');
  for (const art of ['versichertennummer', 'arztnummer']) {
    assert.ok(!new RegExp('\\b' + art + '\\b').test(src), 'Kern nennt die Art ' + art);
    assert.ok(!new RegExp('\\b' + art + '\\b').test(vorlagen), 'Template nennt die Art ' + art);
  }
  const roh = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  for (const n of ['feldKennungsRolle', '_kennungsFeld', 'ausgabeKennungAngebote', 'ausgabeKennungFreigabe', 'rechtsraumKennungsart']) {
    assert.deepEqual(formIm(funktion(roh, n)), [], n + ' trägt Form des Moduls');
    assert.ok(!/kvid|KBV_NS|fhir\.de/.test(ohneKommentare(funktion(roh, n))), n + ' nennt ein System');
  }
  // Bereich und Feld der Kennung stehen im Format-Modul unter ihrer Rolle; unter der Art steht nichts.
  assert.deepEqual(kopie(V.__zusatz.formatAngaben('kennung-person')), { sektor: 'health', feld: 'insuranceNumber' });
  assert.deepEqual(kopie(V.__zusatz.formatAngaben('versichertennummer')), {});
  for (const n of ['_personIdKind', '_personIdentifierOfDepot', '_personIdentifierChosen']) assert.ok(funktion(roh, n).includes("'kennung-person'"), n + ' liest über die Rolle');
  const kv = V.rechtsraumKennungsart('person');
  assert.equal(kv && kv.system, 'http://fhir.de/sid/gkv/kvid-10');
  assert.equal(kv.art, 'versichertennummer');
  assert.equal(V.rechtsraumKennungsart('unbekannt'), null);
  // Ein Rechtsraum-Modul mit falscher Form der Arten ist kein Modul.
  const rr = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'rechtsraum-de-modul.json'), 'utf8'));
  assert.equal(V.validateRechtsraumModul(rr), '');
  for (const kaputt of [{ x: { art: 'a', system: 'ftp://a', muster: '^a$' } }, { x: { art: 'a', system: 'https://a', muster: 'a' } },
    { x: { art: 'a', system: 'https://a', muster: '^a$', y: 1 } }, { X: { art: 'a', system: 'https://a', muster: '^a$' } }, { x: { system: 'https://a', muster: '^a$' } }]) {
    assert.equal(V.validateRechtsraumModul(Object.assign({}, rr, { kennungsarten: kaputt })), 'kennungsarten', JSON.stringify(kaputt));
  }
  // Die Form des Systems kommt aus dem Format-Modul und ist die des Schemas; der Kern nennt keine.
  const schema = JSON.parse(fs.readFileSync(path.join(REPO, 'docs', 'rechtsraum-modul', 'rechtsraum-modul-schema.json'), 'utf8'));
  const formen = [];
  (function sammeln(o) { if (!o || typeof o !== 'object') return; if (o.system && o.muster && o.art && o.system.pattern) formen.push(o.system.pattern); Object.values(o).forEach(sammeln); })(schema);
  assert.deepEqual(formen, [V.__zusatz.formatAngaben('kennungsarten').systemForm]);
  assert.ok(!roh.includes('urn:oid:'), 'der Kern nennt kein Kennungsschema');
  const mitSystem = (v, system) => v.validateRechtsraumModul(Object.assign({}, rr, { kennungsarten: { x: { art: 'a', system, muster: '^a$' } } }));
  for (const gut of ['http://a', 'https://a', 'urn:oid:1.2.276']) assert.equal(mitSystem(V, gut), '', gut);
  for (const schlecht of ['urn:oid:', 'urn:uuid:1', 'https://a b', ' https://a', 'https://' + 'a'.repeat(201), 'https://a\n', 7]) assert.equal(mitSystem(V, schlecht), 'kennungsarten', String(schlecht));
  // Rot-Beweis: ohne Form, mit unlesbarer Form oder mit einer, die nicht den ganzen Text prüft, wird jede Kennungsart abgewiesen.
  assert.equal(V.rechtsraumKennungsart('person', [rr], 'DE').art, 'versichertennummer', 'Vorbedingung: mit der Form gilt die Kennungsart');
  const text = ladeKern({}).html, stelle = '"systemForm":' + JSON.stringify(formen[0]);
  assert.equal(text.split(stelle).length, 2, 'die Form steht genau einmal im Produkt');
  const ordner = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vd-kennungsform-'));
  try {
    for (const statt of ['"andere":1', '"systemForm":"^($"', '"systemForm":"https?://"', '"systemForm":7']) {
      const p = path.join(ordner, 'vivodepot.html');
      fs.writeFileSync(p, text.replace(stelle, () => statt));
      const ohne = ladeKern({ htmlPfad: p }).V;
      assert.equal(ohne.validateRechtsraumModul(rr), 'kennungsarten', statt);
      assert.equal(mitSystem(ohne, 'https://a'), 'kennungsarten', statt);
      assert.equal(ohne.rechtsraumKennungsart('person', [rr], 'DE'), null, statt);
    }
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  // Format-Modul: Name und Art nur in ihrer Form, Pflicht nur als Wahrheitswert und nur mit Freigabe.
  const ok = kennungsModul(true);
  assert.equal(V.formatModulPruefen(ok).gueltig, true);
  for (const f of [(m) => { m.ausgabe.freigabe[0].system = 'https://x'; }, (m) => { m.ausgabe.freigabe[0].name = '__proto__'; },
    (m) => { m.ausgabe.freigabe[1].name = 'patient'; }, (m) => { m.ausgabe.freigabe[0].kennung = 'Rolle Mit Leerzeichen'; }, (m) => { m.ausgabe.freigabe[0].art = 'arztnummer'; },
    (m) => { m.ausgabe.freigabePflicht = 'ja'; }, (m) => { m.ausgabe.freigabe = []; }]) {
    const m = kopie(ok); f(m);
    assert.equal(V.formatModulPruefen(m).gueltig, false, String(f));
  }
  // Rot-Beweis: eine Art im Kern fiele auf.
  assert.ok(new RegExp('\\barztnummer\\b').test(src + "\nconst a = 'arztnummer';"));
});

test('[Kennung·Übersicht] die Zeile der Freigabe startet aus und wird nicht gemerkt', () => {
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const f = funktion(src, 'flowExportUebersicht');
  const pruefen = (t) => /const kennungAn = new Set\(\);/.test(t) && /haken\([^\n]*data-kennung-freigabe[^\n]*kennungAn\.has\(z\.name\)\)/.test(t)
    && (t.match(/kennungAn\.add\(/g) || []).length === 1 && /if \(b\.checked\) kennungAn\.add\(kf\)/.test(t)
    && !/(depot|data)\.[A-Za-z]*\s*=\s*[^\n]*kennungAn/.test(t);
  assert.ok(pruefen(f), 'Startwert aus, nur das Häkchen setzt, nichts geht ins Depot');
  // Rot-Beweis: ein vorbelegter Startwert fiele auf, ebenso ein Merken im Depot.
  assert.equal(pruefen(f.replace('const kennungAn = new Set();', "const kennungAn = new Set(kennungAngebote.map((z) => z.name));")), false);
  assert.equal(pruefen(f.replace('kennungFreigabe: new Set(kennungAn) }))', 'kennungFreigabe: new Set(kennungAn) })); data.kennungWahl = [...kennungAn]')), false);
});

test('[Kennung·Nicht gemerkt] die Freigabe ist nur ein Parameter des einen Aufrufs: der nächste Export ohne Häkchen trägt keine Kennung', async () => {
  const { V } = ladeKern();
  await kennungsDepot(V);
  const k = kanal(V, kennungsModul(false));
  const vorher = JSON.stringify(V.getData());
  const mit = V.bereichAusgabe(k, { sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) });
  assert.deepEqual(kennungsOrte(mit).sort(), ['Patient', 'Practitioner'], 'Vorbedingung: der erste Export trägt die Kennungen');
  assert.equal(JSON.stringify(V.getData()), vorher, 'der Export mit Freigabe ändert das Depot nicht');
  const ohne = V.bereichAusgabe(k, { sensibel: true });
  assert.deepEqual(kennungsOrte(ohne), [], 'der zweite Export ohne neues Häkchen trägt keine Kennung');
  assert.ok(!/identifier/.test(JSON.stringify(ohne.entry.find((e) => e.resource.resourceType === 'Patient').resource)));
  // Rot-Beweis: wer die Freigabe im Kern behielte, fiele hier auf.
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const f = ohneKommentare(funktion(src, 'ausgabeKennungFreigabe') + funktion(src, 'bereichAusgabe') + funktion(src, 'ausgabeKennungAngebote'));
  const liestNurOpt = (t) => !/\b(data|depot|localStorage|sessionStorage)\b/.test(t) && /opt\.kennungFreigabe instanceof Set/.test(t);
  assert.ok(liestNurOpt(f), 'die Freigabe kommt nur aus dem Parameter des Aufrufs');
  assert.equal(liestNurOpt(f + '\nconst an = data.kennungFreigabe;'), false);
});

test('[Kennung·Aufrufer] nur die Übersicht vor dem Export setzt die Freigabe; kein anderer Aufrufer (QR, PDF, Sammel- oder Auto-Export)', () => {
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const stellen = (t) => {
    const roh = ohneKommentare(t);
    const aus = [];
    let i = roh.indexOf('kennungFreigabe');
    while (i >= 0) {
      const kopf = roh.lastIndexOf('\nfunction ', i);
      aus.push(roh.slice(kopf + 10, roh.indexOf('(', kopf)));
      i = roh.indexOf('kennungFreigabe', i + 1);
    }
    return [...new Set(aus)].sort();
  };
  assert.deepEqual(stellen(src), ['ausgabeKennungFreigabe', 'flowExportUebersicht']);
  // Rot-Beweis: ein PDF-Weg, der die Freigabe selbst setzte, fiele auf.
  const gepflanzt = src.replace('\nfunction flowBereichPdf(', "\nfunction flowBereichPdf(s, o) { o = Object.assign({}, o, { kennungFreigabe: new Set(['patient']) }); }\nfunction _x(");
  assert.deepEqual(stellen(gepflanzt), ['ausgabeKennungFreigabe', 'flowBereichPdf', 'flowExportUebersicht']);
});

test('[Kennung·Spuren] der Wert steht nicht im Dateinamen, nicht im Log und nicht auf der Abholseite', async () => {
  const { V } = ladeKern();
  await kennungsDepot(V);
  const modul = kennungsModul(false);
  const def = V.formatModulZuExportKanal(modul);
  assert.ok(def && typeof def.baue === 'function', 'Vorbedingung: das Modul ist ein Exportweg');
  const ohneWert = (t) => !String(t).includes(KVNR) && !String(t).includes(ANR);
  // Dateiname und die Texte, die der Link mit QR-Code und seine Abholseite tragen (Titel, Umfang): aus dem Modul, nie aus dem Inhalt.
  assert.ok(ohneWert(V.exportDateiname(def, 'json')), 'Dateiname');
  assert.ok(ohneWert(def.label), 'Titel des Links');
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.match(ohneKommentare(funktion(src, '_formatExportDownload')), /_herausgabeDreiWege\(\{ titel: def\.label, dateiname, blob, mime: aus\.mime, weg: def\.id,/);
  // Log: während Angebot und Bau der Ausgabe schreibt der Kern den Wert nirgends hin.
  const zeilen = [];
  const alt = {};
  for (const n of ['log', 'info', 'warn', 'error', 'debug']) { alt[n] = console[n]; console[n] = (...a) => { zeilen.push(a.map(String).join(' ')); }; }
  try {
    const angebote = V.ausgabeKennungAngebote(V.formatModulPruefen(modul).kanal);
    assert.equal(angebote.length, 2, 'Vorbedingung: beide Kennungen angeboten');
    const b = def.baue({ sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) });
    assert.ok(!ohneWert(JSON.stringify(b)), 'Vorbedingung: die Datei trägt die Kennungen');
  } finally { for (const n of Object.keys(alt)) console[n] = alt[n]; }
  assert.ok(zeilen.every(ohneWert), 'Log ohne Wert');
  // Rot-Beweis: ein Dateiname mit dem Wert fiele auf.
  assert.equal(ohneWert(V.exportDateiname(Object.assign({}, def, { label: KVNR }), 'json') + KVNR), false);
});

test('[Kennung·Eine Stelle] die Freigabe wird an genau einer Stelle gesetzt: `kennungFreigabe:` einmal im Kern, in flowExportUebersicht', () => {
  const src = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const fundstellen = (t) => {
    const aus = [];
    for (let i = t.indexOf('kennungFreigabe:'); i >= 0; i = t.indexOf('kennungFreigabe:', i + 1)) {
      const kopf = t.lastIndexOf('\nfunction ', i);
      aus.push(t.slice(kopf + 10, t.indexOf('(', kopf)));
    }
    return aus.sort();
  };
  assert.deepEqual(fundstellen(src), ['flowExportUebersicht']);
  // Rot-Beweis: eine zweite Stelle fiele auf.
  const zwei = src.replace('\nfunction flowBereichPdf(', "\nfunction flowBereichPdf(s, o) { return { kennungFreigabe: new Set() }; }\nfunction _x(");
  assert.deepEqual(fundstellen(zwei), ['flowBereichPdf', 'flowExportUebersicht']);
});

test('[Kennung·QR] der Link mit QR trägt die Kennung nur in der verschlüsselten PMO-Datei, nie im Klartext des Links oder der Abholseite', async () => {
  const { V } = ladeKern();
  await kennungsDepot(V);
  const def = V.formatModulZuExportKanal(kennungsModul(false));
  const inhalt = JSON.stringify(def.baue({ sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) }));
  assert.ok(inhalt.includes(KVNR) && inhalt.includes(ANR), 'Vorbedingung: die PMO-Datei trägt beide Kennungen');
  const teile = await V.auszugLinkTeile(new Blob([inhalt], { type: 'application/fhir+json' }), { mime: 'application/fhir+json', label: def.label });
  const ohneWert = (t) => !String(t).includes(KVNR) && !String(t).includes(ANR);
  // Der Link trägt url, Schlüssel, Flag, Beschriftung und Ablauf; die Beschriftung kommt aus dem Modul, der Inhalt nur verschlüsselt.
  assert.ok(ohneWert(teile.label), 'Beschriftung des Links');
  assert.ok(ohneWert(teile.jwe), 'die Datei auf der Ablage ist verschlüsselt');
  const nutzlast = JSON.stringify({ url: 'https://ablage.example/x', key: teile.key, flag: teile.flag, label: teile.label, exp: teile.exp });
  const uri = 'shlink:/' + Buffer.from(nutzlast).toString('base64url');
  assert.ok(ohneWert(Buffer.from(uri.slice(8), 'base64url').toString()), 'Klartext des Links');
  assert.ok(ohneWert(V.shlLinkMitAbholseite(uri)), 'Adresse der Abholseite');
  // Rot-Beweis: ein Link, der den Inhalt als Beschriftung trüge, fiele auf.
  const roh = await V.auszugLinkTeile(new Blob([inhalt], { type: 'application/fhir+json' }), { mime: 'application/fhir+json', label: KVNR });
  assert.equal(ohneWert(roh.label), false);
});

/* Befund AUSGABE-NULL-ALS-DATEI (15.12.2026): ein Bereich ohne Inhalt für das Format, oder nur mit sensiblen Angaben ohne Freigabe,
   gab eine Datei mit dem Inhalt „null“ und die Meldung „fertig“. */
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
function mitToasts(k) {
  const toasts = [];
  k.V.ui.toast = (text, art) => toasts.push({ text, art });
  return Object.assign(k, { toasts });
}

test('[Ausgabe·Nichts·Keine Datei] gibt der Bereich nichts her, entsteht keine Datei, und die Person erfährt den Grund', async () => {
  // Nur sensible Angaben, ohne Freigabe: keine Datei, der Grund „sensibel“.
  const a = mitToasts(ladeMitAusgabe());
  await depot(a.V);
  await a.V._formatExportDownload(a.V.formatModulZuExportKanal(MODUL), {});
  await warteAufDateien(a, 1, 300);
  assert.equal(a.gefangen.length, 0, 'keine Datei');
  assert.deepEqual(a.toasts.map((t) => t.text), [a.V.STRINGS.exportNichtsHerausgegebenSensibel]);
  // Nichts eingetragen: keine Datei, der Grund „leer“.
  const b = mitToasts(ladeMitAusgabe());
  await b.V.depotAnlegen('pw');
  b.V.akteurSelbstErklaeren('Prüfung');
  await b.V._formatExportDownload(b.V.formatModulZuExportKanal(MODUL), { sensibel: true });
  await warteAufDateien(b, 1, 300);
  assert.equal(b.gefangen.length, 0, 'keine Datei');
  assert.deepEqual(b.toasts.map((t) => t.text), [b.V.STRINGS.exportNichtsHerausgegebenLeer]);
  // Gegenprobe: mit Freigabe entsteht die Datei.
  await a.V._formatExportDownload(a.V.formatModulZuExportKanal(MODUL), { sensibel: true });
  assert.equal(await warteAufDateien(a, 1, 4000), 1, 'mit Freigabe eine Datei');
});

test('[Ausgabe·Nichts·Keine Datei·Rot-Beweis] ohne den Zweig entstünde eine Datei mit dem Inhalt null', async () => {
  const html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const ZWEIG = '  if (roh === null || roh === undefined) {\n    let mitFreigabe = null;';
  assert.equal(html.split(ZWEIG).length, 2, 'der Zweig steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ausgabe-nichts-'));
  let k;
  try {
    fs.writeFileSync(path.join(dir, 'vivodepot.html'), html.replace(ZWEIG, '  if (false) {\n    let mitFreigabe = null;'));
    k = ladeMitAusgabe({ htmlPfad: path.join(dir, 'vivodepot.html'), backen: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  await depot(k.V);
  await k.V._formatExportDownload(k.V.formatModulZuExportKanal(MODUL), {});
  assert.equal(await warteAufDateien(k, 1, 4000), 1, 'Vorbedingung: ohne Zweig entsteht eine Datei');
  assert.equal((await k.bytes(0)).toString('utf8').trim(), 'null');
});

test('[Ausgabe·Kennung·Grund sagen] fehlt eine Pflicht-Freigabe, nennt die Meldung die Kennung: nicht freigegeben oder nicht eingetragen', async () => {
  const PFLICHT = kennungsModul(true);
  // Beide Kennungen eingetragen, nur der Patient freigegeben: keine Datei, die Meldung nennt die Arztnummer als nicht freigegeben.
  const a = mitToasts(ladeMitAusgabe());
  await kennungsDepot(a.V);
  const arzt = a.V.rechtsraumKennungsart('gegenzeichnung');
  const arztName = (arzt && arzt.label) || 'arzt';
  await a.V._formatExportDownload(a.V.formatModulZuExportKanal(PFLICHT), { sensibel: true, kennungFreigabe: new Set(['patient']) });
  await warteAufDateien(a, 1, 300);
  assert.equal(a.gefangen.length, 0, 'keine Datei');
  assert.deepEqual(a.toasts.map((t) => t.text), [a.V.STRINGS.exportKennungNichtFreigegeben.replace('{kennungen}', arztName)]);
  assert.ok(a.toasts[0].text.includes(arztName) && !a.toasts[0].text.includes('{kennungen}'), 'die Meldung nennt die Kennung beim Namen');
  // Die Arztnummer fehlt: die Meldung sagt, dass sie nicht (gültig) eingetragen ist, nicht, dass sie freizugeben wäre.
  const b = mitToasts(ladeMitAusgabe());
  await kennungsDepot(b.V);
  b.V.sektorFeldSetzen('advanceCare', 'ecpPhysicianIdentifier', '');
  await b.V._formatExportDownload(b.V.formatModulZuExportKanal(PFLICHT), { sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) });
  await warteAufDateien(b, 1, 300);
  assert.equal(b.gefangen.length, 0, 'keine Datei');
  assert.deepEqual(b.toasts.map((t) => t.text), [b.V.STRINGS.exportKennungFehlt.replace('{kennungen}', arztName)]);
  // Gegenprobe: mit beiden Freigaben entsteht die Datei, ohne Meldung.
  await a.V._formatExportDownload(a.V.formatModulZuExportKanal(PFLICHT), { sensibel: true, kennungFreigabe: new Set(['patient', 'arzt']) });
  assert.equal(await warteAufDateien(a, 1, 4000), 1, 'mit beiden Freigaben eine Datei');
});
