'use strict';
/* Probe — Dosierung im MedicationStatement der Patientenkurzakte.
   Ein eingelesener Medikationsplan kennt die Dosis getrennt. Sie geht als eigenes Chip-Feld `dosis` mit und erscheint im
   IPS als dosage[0].text; die Rückrichtung liest sie von dort zurück. Die Dosis wird nie aus einem Chip-Text geraten.
   Belegt:
     • [DOSIS·a] ein Planeintrag mit Dosis ergibt dosage[0].text, der Chip-Text bleibt wie bisher;
     • [DOSIS·b] ohne Dosis und bei einem getippten Chip steht kein dosage, auch wenn der Text nach Dosis aussieht;
     • [DOSIS·c] zweites Einlesen: ein vorhandener Chip gleichen Texts ohne dosis bekommt den Wert nachgetragen, nichts doppelt;
     • [DOSIS·d] Rückrichtung aus einem fremden IPS, aus den Texten der Dosierungen (dosage[].text, seit 16.12.2026 jede, nicht nur die erste);
     • [DOSIS·e] Schemastufe 96 steht in den Stufen-Fixtures;
     • [DOSIS·Rot-Beweis] ohne die Ausgabe im Generator fällt dieselbe Zusicherung;
     • [Anzeige·a–d] eine Dosis, die nicht schon im Chip-Text steht, ist am Chip und in der Import-Vorschau zu sehen;
     • [Anzeige·Rot-Beweis] ohne die Ausgabe am Chip fehlt sie;
     • [Dosis·Ausgaben] sie steht in jeder lesbaren Ausgabe, genau einmal, [Dosis·Altbestand] ohne Dosis bleibt der Text gleich;
     • [Dosis·Mapper] kein Text-Mapper liest die Medikation;
     • [Dosis·Rot-Beweis] ohne die Dosis in chipAusgabeZeile fehlt sie in den Ausgaben. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-10-01T12:00:00Z';
// Erfunden: Namen, PZN und Instanz-ID stammen aus keinem echten Plan.
const PLAN = '<MP v="026" U="00112233445566778899AABBCCDDEEFF" l="de-DE">'
  + '<P g="Erika" f="Musterfrau" b="19600101"/>'
  + '<A n="Praxis Beispielweg" s="Lindenallee 3" z="12345" c="Musterstadt" t="20261106"/>'
  + '<S>'
  + '<M p="1234567" a="Beispielol 5 mg" m="1" v="1" i="nüchtern einnehmen"><W w="Beispielwirkstoff" s="5 mg"/></M>'
  + '<M a="Mustersalbe ohne Angabe"/>'
  + '</S></MP>';

async function frisch(optionen) {
  const k = ladeKern(optionen);
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
/* Ein Eintrag mit Darreichungsform oder Wirkstoffen trägt seit der Medikamentenliste eine eigene Medication (medicationReference,
   tests/ips-medikation-strukturiert.test.js); hier zählt der Begriff, darum wird der Verweis zur Ansicht aufgelöst. */
const statements = (b) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'MedicationStatement')
  .map((r) => (r.medicationReference ? { ...r, medicationCodeableConcept: b.entry.find((e) => e.fullUrl === r.medicationReference.reference).resource.code } : r));
const zuName = (b, teil) => statements(b).find((r) => r.medicationCodeableConcept.text.includes(teil));
const klar = (w) => JSON.parse(JSON.stringify(w));

test('[DOSIS·a] ein Planeintrag mit Dosis ergibt dosage[0].text, der Chip-Text bleibt', async () => {
  const k = await frisch();
  k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  const chips = k.V.getData().sektoren.health.medicationOngoing;
  assert.equal(chips[0].text, 'Beispielol 5 mg · 1-0-1-0 · nüchtern einnehmen', 'Mappe und Blätter lesen weiter den Text');
  assert.equal(chips[0].dosis, '1-0-1-0');
  const r = zuName(k.V.fhirIpsBundle(JETZT, { sensibel: true }), 'Beispielol');
  assert.equal(r.dosage[0].text, '1-0-1-0');
});

test('[DOSIS·b] ohne Dosis und bei einem getippten Chip steht kein dosage', async () => {
  const k = await frisch();
  k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  const liste = k.V.getData().sektoren.health.medicationOngoing.concat([{ text: 'Getipptol 1-0-1-0' }]);
  k.V.sektorFeldSetzen('health', 'medicationOngoing', liste);
  assert.equal(Object.prototype.hasOwnProperty.call(liste[1], 'dosis'), false, 'kein leeres Feld am Chip');
  const b = k.V.fhirIpsBundle(JETZT, { sensibel: true });
  assert.equal('dosage' in zuName(b, 'Mustersalbe'), false, 'Planeintrag ohne Dosis');
  assert.equal('dosage' in zuName(b, 'Getipptol'), false, 'die Dosis wird nie aus dem Chip-Text geraten');
});

test('[DOSIS·c] zweites Einlesen trägt die Dosis nach und legt nichts doppelt an', async () => {
  const k = await frisch();
  const plan = k.V.scanRead('medikationsplan', PLAN).plan;
  const [e1, e2] = plan.entries;
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: e1.text }, { text: e2.text }, { text: 'Fremdes', dosis: '0-0-1-0' }]);
  const r = k.V.scanApply('medikationsplan', plan);
  assert.deepEqual({ ...r }, { added: 0, present: 2 });
  const chips = k.V.getData().sektoren.health.medicationOngoing;
  assert.equal(chips.length, 3);
  assert.equal(chips[0].dosis, '1-0-1-0', 'Nachtrag');
  assert.equal('dosis' in chips[1], false, 'der Plan nennt hier keine Dosis');
  assert.equal(chips[2].dosis, '0-0-1-0', 'ein anderer Chip bleibt unberührt');
});

test('[DOSIS·c2] eine vorhandene Dosis wird beim zweiten Einlesen nicht überschrieben', async () => {
  const k = await frisch();
  const plan = k.V.scanRead('medikationsplan', PLAN).plan;
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: plan.entries[0].text, dosis: 'eigene Angabe' }]);
  k.V.scanApply('medikationsplan', plan);
  assert.equal(k.V.getData().sektoren.health.medicationOngoing[0].dosis, 'eigene Angabe');
});

test('[DOSIS·d] die Rückrichtung liest die Texte der Dosierungen', async () => {
  const k = await frisch();
  const res = (dosage) => ({ resource: Object.assign({ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittel' } }, dosage === undefined ? {} : { dosage }) });
  const lies = (dosage) => {
    const f = k.V._fhirIpsFelder({ resourceType: 'Bundle', entry: [res(dosage)] }).find((x) => x.feldId === 'medicationOngoing');
    return f.wert[0];
  };
  assert.equal(lies([{ text: ' 1-0-0-0 ' }]).dosis, '1-0-0-0');
  assert.equal(lies([{ text: 'morgens 1' }, { text: 'abends 2' }]).dosis, 'morgens 1 · abends 2', 'eine zweite Dosierung fällt nicht weg');
  assert.equal('dosis' in lies(undefined), false);
  assert.equal('dosis' in lies([{ route: {} }]), false, 'ohne text keine Dosis');
  assert.equal('dosis' in lies([{ text: '   ' }]), false);
  const allergie = k.V._fhirIpsFelder({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'AllergyIntolerance', code: { text: 'Hasel' }, dosage: [{ text: 'x' }] } }] })
    .find((x) => x.feldId === 'allergiesMedicationFoodOther');
  assert.equal('dosis' in allergie.wert[0], false, 'nur am MedicationStatement');
});

test('[DOSIS·e] Schemastufe 96 steht in den Stufen-Fixtures', async () => {
  const { V } = await frisch();
  assert.ok(V.SCHEMA_VERSION_AKTUELL >= 96);
  const { STUFEN } = require('./fixtures/migrations-stufen.js');
  assert.ok(STUFEN.some((st) => st.nach === 96));
});

test('[DOSIS·Rot-Beweis] ohne die Ausgabe im Generator steht kein dosage', async () => {
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));   // mit dem Schreiber formats/fhir-ips.js
  const stelle = '...(dose ? { text: dose } : {})';
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-dosis-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(stelle, '...{}'));
    const k = await frisch({ htmlPfad: kopie, backen: true });
    k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
    assert.equal('text' in zuName(k.V.fhirIpsBundle(JETZT, { sensibel: true }), 'Beispielol').dosage[0], false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Erfunden: ein fremdes IPS mit einem Medikament und seiner Dosis.
const fremdeChips = (k, dosis) => k.V._fhirIpsFelder({ resourceType: 'Bundle', entry: [{ resource: {
  resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittel 10 mg' }, dosage: [{ text: dosis }] } }] })
  .find((x) => x.feldId === 'medicationOngoing').wert;
const feldDef = (k) => k.V.feldDefFuer('health', 'medicationOngoing');
// Was die Person liest: ohne das Attribut data-chip, das den Chip-Wert für das Speichern trägt.
const chipAmBildschirm = (k, chips) => [k.V.feldInputHTML(feldDef(k), chips), k.V.feldWertHTML(feldDef(k), chips)].map((h) => h.replace(/ data-chip="[^"]*"/g, '')
  // Jede Angabe steht am Bildschirm in einem eigenen Element mit ihrer Beschriftung (title); verglichen wird der Text.
  .replace(/<span data-chip-angabe="[^"]*" title="[^"]*">([^<]*)<\/span>/g, '$1'));

test('[Anzeige·a] die Dosis aus einem fremden IPS steht am Chip beim Bearbeiten und in der Ansicht', async () => {
  const k = await frisch();
  // Beim Bearbeiten steht die Medikamentenliste (D38/D39, tests/medikation-seite.test.js): Name und Wann in eigenen Feldern.
  const [eingabe, anzeige] = chipAmBildschirm(k, fremdeChips(k, '1 Tablette morgens'));
  assert.ok(eingabe.includes('data-med-feld="name" value="Mittel 10 mg"') && eingabe.includes('data-med-feld="dosis" value="1 Tablette morgens"'), eingabe);
  assert.ok(anzeige.includes('Mittel 10 mg · 1 Tablette morgens'), anzeige);
});

test('[Anzeige·b] die Import-Vorschau zeigt die Dosis, eine geänderte Dosis ist ein Konflikt', async () => {
  const k = await frisch();
  const vorschau = (dosis) => k.V.importPlan('fhir-ips', JSON.stringify({ resourceType: 'Bundle', entry: [{ resource: {
    resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittel 10 mg' }, dosage: [{ text: dosis }] } }] }))
    .zeilen.find((z) => z.feldId === 'medicationOngoing');
  assert.ok(vorschau('1-0-0').neuText.includes('Mittel 10 mg · 1-0-0'), vorschau('1-0-0').neuText);
  k.V.sektorFeldSetzen('health', 'medicationOngoing', klar(fremdeChips(k, '1-0-0')));
  assert.equal(vorschau('1-0-0').status, 'gleich');
  assert.equal(vorschau('0-0-1').status, 'konflikt');
});

test('[Anzeige·c] steht die Dosis schon im Chip-Text, erscheint sie nicht doppelt; ein Zahlenanklang im Namen zählt nicht', async () => {
  const k = await frisch();
  k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  const chips = klar(k.V.getData().sektoren.health.medicationOngoing);
  const c = chips.find((x) => x.text.includes('Beispielol'));
  assert.ok(c.dosis, 'der Planeintrag trägt eine Dosis');
  const [eingabe, anzeige] = chipAmBildschirm(k, [c]);
  assert.equal(eingabe.split(c.dosis).length, 2, 'beim Bearbeiten genau einmal, im Feld Wann: ' + eingabe);
  assert.equal(anzeige.split('· ' + c.dosis).length, 2, anzeige);
  const [eingabe1, anzeige1] = chipAmBildschirm(k, fremdeChips(k, '1'));
  assert.ok(eingabe1.includes('data-med-feld="dosis" value="1"'), 'die 1 aus „10 mg“ ist keine Dosis');
  assert.ok(anzeige1.includes('Mittel 10 mg · 1'), 'die 1 aus „10 mg“ ist keine Dosis');
});

test('[Anzeige·d] ein Chip ohne Dosis bleibt unverändert, Markup in der Dosis kommt maskiert an; der Klartext trägt die Dosis', async () => {
  const k = await frisch();
  for (const html of chipAmBildschirm(k, [{ text: 'Getipptol' }])) assert.equal(html.includes(' · '), false, html);
  for (const html of chipAmBildschirm(k, fremdeChips(k, '<img src=x>'))) assert.equal(html.includes('<img src=x>'), false, html);
  assert.equal(k.V.feldWertText(feldDef(k), fremdeChips(k, '1-0-0')), 'Mittel 10 mg · 1-0-0');
});

test('[Anzeige·Rot-Beweis] ohne die Ausgabe am Chip fehlt die Dosis', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "(dosis ? escapeHTML(' · ') + dosis : '')";
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-dosis-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(stelle, "''"));
    const k = await frisch({ htmlPfad: kopie, backen: true });
    for (const html of chipAmBildschirm(k, fremdeChips(k, '1-0-0'))) assert.equal(html.includes('· 1-0-0'), false, html);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Jede lesbare Ausgabe, die die Medikation trägt: Name der Ausgabe und ihr Text.
function ausgabenMedikation(k) {
  const V = k.V;
  const a = V.anlassAusgaben('krankenhausakut', { sensibel: true });
  const zeile = (s) => { const z = JSON.stringify(s); return z; };
  const imDatensatz = a.datensatz.felder.find((f) => f.feld === 'medicationOngoing');
  return {
    notfallkarte: zeile(V.cardModel().find((z) => z.feld === 'medicationOngoing')),
    bereichPdf: zeile(V._bereichSektionenModell(V.SEKTOR_BY_ID.health, true, {}).flatMap((s) => s.zeilen).filter((z) => z.label === feldDef(k).label)),
    docx: zeile(V.docxBereichModell('health', { sensibel: true }).zeilen.filter((z) => z.label === feldDef(k).label)),
    vorlesen: String(V.vorleseTextSektor('health', V.getData().sektoren.health)),
    datensatz: imDatensatz.wert,
    anlassPdf: zeile(a.pdfModell.bereiche.flatMap((b) => b.sektionen.flatMap((s) => s.zeilen)).filter((z) => z.label === imDatensatz.label)),
    anlassQr: JSON.parse(a.qr.teile.map((t) => t.nutzlast).join('')).felder.find((f) => f.feld === 'medicationOngoing').wert,
  };
}
function mitChips(k, chips) { k.V.sektorFeldSetzen('health', 'medicationOngoing', klar(chips)); return ausgabenMedikation(k); }

test('[Dosis·Ausgaben] eine Dosis aus einem fremden IPS steht in jeder lesbaren Ausgabe genau einmal', async () => {
  const k = await frisch();
  for (const [name, text] of Object.entries(mitChips(k, fremdeChips(k, '1-0-0')))) {
    assert.equal(text.split('Mittel 10 mg · 1-0-0').length, 2, name + ': ' + text);
  }
});

test('[Dosis·Ausgaben] steht die Dosis schon im Chip-Text, steht sie in jeder Ausgabe nicht doppelt', async () => {
  const k = await frisch();
  k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  const c = klar(k.V.getData().sektoren.health.medicationOngoing).find((x) => x.text.includes('Beispielol'));
  for (const [name, text] of Object.entries(ausgabenMedikation(k))) {
    assert.equal(text.split('· ' + c.dosis).length, 2, name + ': ' + text);
  }
});

test('[Dosis·Altbestand] ein Chip ohne Dosis liefert denselben Text wie vorher', async () => {
  const k = await frisch();
  for (const [name, text] of Object.entries(mitChips(k, [{ text: 'Getipptol 5 mg 1-0-0' }]))) {
    assert.ok(text.includes('Getipptol 5 mg 1-0-0'), name + ': ' + text);
    assert.equal(text.includes('1-0-0 · '), false, name + ': ' + text);
  }
});

test('[Dosis·Fassungen] eine geänderte Dosis ist im Klartext ein Unterschied', async () => {
  const k = await frisch();
  assert.notEqual(k.V.feldWertText(feldDef(k), fremdeChips(k, '1-0-0')), k.V.feldWertText(feldDef(k), fremdeChips(k, '0-0-1')));
});

test('[Dosis·Mapper] kein Text-Mapper liest die Medikation: dort bräuchte die Dosis ein eigenes Feld der Zielstruktur', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(/_liesSektorWertText\(\s*'health'\s*,\s*'medicationOngoing'/.test(quelle), false);
  // Einträge dieser Form: die Tabelle der Notfallkarte (seit 23.12.2026 im Inhalts-Modul `card-fields`) und die Zeile in FHIR_IPS_MAPPING
  // (strukturierte IPS-Abbildung; die Dosis trägt dort _medikationElemente, kein Text). Seit 19.12.2026 (Kern raus, Klasse 5)
  // steht FHIR_IPS_MAPPING im Format-Modul `fhir-ips` (tools/format-module/), nicht mehr im Kern.
  const ipsModul = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'format-module', 'zuordnung-fhir-ips-modul.json'), 'utf8'));
  const ipsZeilen = ipsModul.zeilen.filter((z) => z.feld === 'medicationOngoing');
  assert.equal(ipsZeilen.length, 1, 'die IPS-Tabelle nennt das Feld genau einmal');
  assert.equal(JSON.stringify(ipsZeilen[0]).includes('wandler'), false, 'die IPS-Zeile der Medikation trägt keinen Wandler (kein Text-Mapper)');
  const karte = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'card-fields-inhalt-modul.json'), 'utf8'));
  const kartenZeilen = [];
  (function sammeln(o) { if (!o || typeof o !== 'object') return; if (o.feld === 'medicationOngoing') kartenZeilen.push(o); Object.values(o).forEach(sammeln); })(karte.eintraege);
  assert.equal(kartenZeilen.length, 1, 'die Tabelle der Notfallkarte nennt das Feld genau einmal');
  assert.equal(JSON.stringify(kartenZeilen[0]).includes('wandler'), false, 'und trägt keinen Wandler');
  assert.equal(quelle.split(/\bfeld:\s*'medicationOngoing'/).length, 1, 'der Kern trägt keine eigene Zeile');
});

test('[Dosis·Rot-Beweis] ohne die Dosis in chipAusgabeZeile fehlt sie in den Ausgaben', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "return [voll].concat(_chipNichtImText(voll, ENTRY_DETAILS.map((f) => _chipFeldText(chip, f)))).join(' · ');";
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-dosis-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(stelle, "return [voll].concat(_chipNichtImText(voll, ENTRY_DETAILS.filter((f) => f !== 'dosis').map((f) => _chipFeldText(chip, f)))).join(' · ');"));
    const k = await frisch({ htmlPfad: kopie, backen: true });
    assert.equal(mitChips(k, fremdeChips(k, '1-0-0')).notfallkarte.includes('· 1-0-0'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Die eigene Dosis (U2-ADR-524, Nachtrag L2): Die Person trägt sie am Chip ein, sie liegt im Feld `dosis` und geht als Standardfeld hinaus.
test('[Eingabe·Speichern] eine Dosis von Hand liegt nach dem Speichern und Neuladen am Chip, der Text bleibt', async () => {
  const k = await frisch();
  const chip = k.V.entryWithAmount(k.V.chipAusEingabe('atc', 'Selbstol 5 mg'), ' 1-0-1 ', k.V.ENTRY_KINDS.medication);
  assert.deepEqual(klar(chip), { text: 'Selbstol 5 mg', dosis: '1-0-1' });
  k.V.sektorFeldSetzen('health', 'medicationOngoing', k.V.chipListeMitNeuem([], chip));
  const gelesen = JSON.parse(JSON.stringify(k.V.getData().sektoren.health.medicationOngoing));
  assert.equal(typeof gelesen[0].id, 'string', 'der Chip trägt seine Kennung (Schema 104)');
  assert.deepEqual(gelesen.map(({ id, ...rest }) => rest), [{ text: 'Selbstol 5 mg', dosis: '1-0-1' }]);
});
/* Herkunft je Chip (Schema 104): Eine Dosis von Hand ändert den Chip und nicht seine Kennung. Der Chip bekommt einen eigenen Stempel
   „geaendert“, auch ein Chip aus einem fremden IPS; der übrige Chip bleibt, wie er war. */
test('[Eingabe·Herkunft] eine Dosis von Hand stempelt den Chip als geändert und behält seine Kennung', async () => {
  const k = await frisch();
  const V = k.V;
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Mittel 10 mg' }, { text: 'Anderol' }]);
  const vorher = klar(V.getData().sektoren.health.medicationOngoing);
  const [a, b] = vorher;
  V.sektorFeldSetzen('health', 'medicationOngoing', [V.entryWithAmount(a, '1-0-0', V.ENTRY_KINDS.medication), b]);
  const nachher = klar(V.getData().sektoren.health.medicationOngoing);
  assert.equal(nachher[0].id, a.id, 'die Kennung bleibt');
  assert.equal(nachher[0].dosis, '1-0-0');
  assert.equal(V._eintragStempel('health', 'medicationOngoing', a.id).listenAenderung, 'geaendert');
  assert.equal(V._eintragStempel('health', 'medicationOngoing', b.id).listenAenderung, 'neu', 'der andere Chip bleibt bei seinem Stempel');
  V.sektorFeldSetzen('health', 'medicationOngoing', [V.entryWithAmount(nachher[0], '', V.ENTRY_KINDS.medication), nachher[1]]);
  assert.equal('dosis' in klar(V.getData().sektoren.health.medicationOngoing)[0], false, 'ein leeres Feld nimmt die Dosis weg');
  assert.equal(V._eintragStempel('health', 'medicationOngoing', a.id).listenAenderung, 'geaendert');
});
test('[Eingabe·IPS] die eigene Dosis geht als dosage[0].text hinaus und kommt gleich zurück', async () => {
  const k = await frisch();
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [k.V.entryWithAmount({ text: 'Selbstol 5 mg' }, '1-0-1', k.V.ENTRY_KINDS.medication)]);
  const b = k.V.fhirIpsBundle(JETZT, { sensibel: true });
  assert.deepEqual(klar(zuName(b, 'Selbstol').dosage), [{ text: '1-0-1' }]);
  const zurueck = k.V._fhirIpsFelder(b).find((x) => x.feldId === 'medicationOngoing').wert;
  assert.equal(zurueck.find((c) => c.text.includes('Selbstol')).dosis, '1-0-1');
});
test('[Eingabe·leer] ein geleertes Feld entfernt die Dosis, kein leeres dosage; der übrige Chip bleibt', async () => {
  const k = await frisch();
  const code = { system: 'http://www.whocc.no/atc', code: 'C09AA05' };
  const chip = k.V.entryWithAmount({ text: 'Selbstol', code, dosis: '1-0-1' }, '   ', k.V.ENTRY_KINDS.medication);
  assert.deepEqual(klar(chip), { text: 'Selbstol', code });
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [chip]);
  assert.equal('dosage' in zuName(k.V.fhirIpsBundle(JETZT, { sensibel: true }), 'Selbstol'), false);
});
test('[Eingabe·nie geraten] ohne Eingabe im Dosisfeld bleibt eine Dosis im Text Text', async () => {
  const k = await frisch();
  const chip = k.V.chipAusEingabe('atc', 'Ramipril 5 mg 1-0-0');
  assert.equal('dosis' in chip, false);
});
/* Seit Schema 108 steht die laufende Medikation als Liste (Medikament, Stärke, Wann): die Dosis-Eingabe ist die Spalte „Wann“
   (med-feld-dosis), nicht mehr der Knopf am Chip. */
test('[Eingabe·Merkmal] nur ein Feld mit dem Merkmal zeigt die Dosis-Eingabe, die Kennung des Felds zählt nicht', async () => {
  const k = await frisch();
  const hatKnopf = (feld) => /data-chip-dosis|med-feld-dosis/.test(k.V.feldInputHTML(feld, [{ text: 'Eintrag' }]));
  assert.equal(feldDef(k).dosisAmChip, true);
  assert.equal(hatKnopf(feldDef(k)), true, 'laufende Medikation');
  assert.equal(hatKnopf(k.V.feldDefFuer('health', 'allergiesMedicationFoodOther')), false, 'Allergie-Chip');
  const ohne = Object.assign({}, feldDef(k)); delete ohne.dosisAmChip;
  assert.equal(hatKnopf(ohne), false, 'dieselbe Kennung ohne Merkmal');
  const orte = JSON.parse(JSON.stringify(k.V.bereicheAlle())).flatMap((b) => b.sektionen.flatMap((s) => s.felder)).filter((f) => f.dosisAmChip).map((f) => f.id);
  assert.deepEqual(orte, ['medicationOngoing'], 'das Merkmal steht nur an der laufenden Medikation');
});
test('[Eingabe·Markup] eine Dosis mit Markup kommt maskiert am Chip an', async () => {
  const k = await frisch();
  const chip = k.V.entryWithAmount({ text: 'Selbstol' }, '<img src=x onerror=alert(1)>', k.V.ENTRY_KINDS.medication);
  for (const html of chipAmBildschirm(k, [chip])) {
    assert.equal(html.includes('<img'), false, html);
    assert.ok(html.includes('&lt;img'), html);
  }
});
test('[Eingabe·Sprache] die Spalte „Wann“ trägt ihr Etikett aus dem Textsatz und zeigt eine eingetragene Dosis', async () => {
  const k = await frisch();
  const wann = (chip) => /<input[^>]*med-feld-dosis[^>]*>/.exec(k.V.feldInputHTML(feldDef(k), [chip]))[0];
  assert.match(wann({ text: 'Eintrag' }), new RegExp('aria-label="' + k.V.STRINGS.medikationSpalteWann + '"'));
  assert.match(wann({ text: 'Eintrag' }), /value=""/);
  assert.match(wann({ text: 'Eintrag', dosis: '1-0-0' }), /value="1-0-0"/);
  assert.equal(k.V.STRINGS.medikationSpalteWann, 'Wann');
});
test('[Dosis·Trenner] enthält eine Dosis ein Komma, trennt das Semikolon die Einträge; sonst bleibt das Komma', async () => {
  const k = await frisch();
  const mitKomma = [{ text: 'Mittel A', dosis: '1,5 mg' }, { text: 'Mittel B' }];
  const ohneKomma = [{ text: 'Mittel A', dosis: '1-0-0' }, { text: 'Mittel B' }];
  assert.equal(k.V.feldWertText(feldDef(k), mitKomma), 'Mittel A · 1,5 mg; Mittel B');
  assert.equal(k.V.feldWertText(feldDef(k), ohneKomma), 'Mittel A · 1-0-0, Mittel B');
});

/* Seit Schema 108 (Medikamentenliste): die Dosis-Angabe eines Chips kommt vollständig in den Spalten an — die Dosis in „Wann“, die Stärke
   in „Stärke“, der Name bleibt, wie er war; die Text-Ausgabe trägt alles, und das IPS-dosage ist unverändert. */
test('[Liste·Dosis] die Dosis-Angabe kommt vollständig in Stärke und Wann an; Text-Ausgabe und IPS-dosage bleiben', async () => {
  const k = await frisch();
  const spalte = (html, f) => new RegExp('<input[^>]*med-feld-' + f + '[^>]*value="([^"]*)"').exec(html)[1];
  const alt = { text: 'Selbstol 5 mg', dosis: '1-0-1' };          // ein Chip von vor Schema 108: Stärke im Text
  const neu = { text: 'Zweitol', strength: '10 mg', dosis: 'abends' };
  const html = (c) => k.V.feldInputHTML(feldDef(k), [c]);
  assert.deepEqual(['name', 'strength', 'dosis'].map((f) => spalte(html(alt), f)), ['Selbstol 5 mg', '', '1-0-1']);
  assert.deepEqual(['name', 'strength', 'dosis'].map((f) => spalte(html(neu), f)), ['Zweitol', '10 mg', 'abends']);
  const text = k.V.feldWertText(feldDef(k), [alt, neu]);
  for (const teil of ['Selbstol 5 mg', '1-0-1', 'Zweitol', '10 mg', 'abends']) assert.ok(text.includes(teil), teil + ' in: ' + text);
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [alt, neu]);
  const b = k.V.fhirIpsBundle(JETZT, { sensibel: true });
  assert.deepEqual(klar(zuName(b, 'Selbstol').dosage), [{ text: '1-0-1' }]);
  assert.deepEqual(klar(zuName(b, 'Zweitol').dosage), [{ text: 'abends' }]);
});
