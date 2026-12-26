'use strict';
/* Probe — Herkunft je Eintrag aus dem Stempel, nicht aus der exportierenden Person (13.11.2026).
   Befund IPS-HERKUNFT-EXPORTEUR-STATT-STEMPEL (MITTEL): das IPS-Bündel setzte `asserter`/`informationSource` jedes eigenen Eintrags
   auf die Person, die exportiert, nicht auf die, die eingetragen hat. Die Bedienenden eines Depots wechseln über die Jahre (Eltern,
   Ehepartner, Kinder); wer eingetragen hat, steht im Stempel des Felds (`data.urheberschaft`, U2-ADR-005), mit der Eigenschaft
   „selbst“ oder „unter Vollmacht“. Jetzt zeigt die Herkunft jeder Ressource auf den Patient (selbst) oder auf eine RelatedPerson mit
   der Art der Vollmacht als Rolle (unter Vollmacht); ohne Stempel (Altbestand) steht keine, statt zu raten. Das PDF liest nur das
   Bündel und sagt dasselbe: „Eingetragen von <Name>“, „Eingetragen von <Name> (<Art>)“, ohne Einwilligung zum Namen „Eingetragen in
   Vertretung (<Art>)“, ohne Stempel „Eintrag ohne Angabe, wer ihn gemacht hat“. Der Sub-Depot-Fall nennt nie die vertretene Person
   als Eintragende.
   Belegt: [Stempel·Sub], [Stempel·Sub·ohne Namen], [Stempel·gemischt], [Stempel·Altbestand], [Stempel·Klasse], [Stempel·Tabelle], [Stempel·Rot-Beweis]. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

/* Die festen Sätze kommen aus dem Begleittext des IPS (dieselbe Quelle und dieselben Kennungen wie im Kern), nicht als Literal: im
   öffentlichen Zuschnitt stehen dort erfundene Sätze. Platzhalter {name} und {rolle} setzt die Probe wie der Kern ein. */
const SPRACHEN = ladeKern({ zusatzBindungen: ['AB_WERK_BEGLEITTEXT'] }).V.__zusatz.AB_WERK_BEGLEITTEXT.sprachen;
const T = SPRACHEN.de.texte;
const einsetzen = (t, ersetze) => ersetze.reduce((x, [k, v]) => x.replace('{' + k + '}', () => v), t);
const rolleIn = (sp, rolleKennung) => SPRACHEN[sp].texte[rolleKennung] || SPRACHEN[sp].texte.vorsorgeVertreterin;
// Die Herkunft einer Zeile in der Sprache `sp`: Patient (selbst), RelatedPerson mit Namen, RelatedPerson ohne Namen.
const VON_IN = (sp, name, rolleKennung) => rolleKennung
  ? einsetzen(SPRACHEN[sp].texte.eingetragenVonVertretung, [['name', name], ['rolle', rolleIn(sp, rolleKennung)]])
  : einsetzen(SPRACHEN[sp].texte.eingetragenVon, [['name', name]]);
const IN_VERTRETUNG_IN = (sp, rolleKennung) => einsetzen(SPRACHEN[sp].texte.eingetragenInVertretung, [['rolle', rolleIn(sp, rolleKennung)]]);
const VON = (name, rolleKennung) => VON_IN('de', name, rolleKennung);
const IN_VERTRETUNG = (rolleKennung) => IN_VERTRETUNG_IN('de', rolleKennung);
const DPOWATT = 'rolleDPOWATT';

const PW = 'Anker-Stempel-2026!';
const PW_SUB = 'Sub-Stempel-2026!';
const MIT_NAME = { name: 'Anna Anker', beziehungCode: 'CHILD', grundlage: 'vorsorge' };
const OHNE_NAME = { beziehungCode: 'OTH', grundlage: 'vorsorge' };

async function subDepot() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Anna Anker');
  V.sektorFeldSetzen('identity', 'givenName', 'Anna');
  V.sektorFeldSetzen('identity', 'familyName', 'Anker');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Mama', inhaberin: 'Maria Mustermann', vorname: 'Maria', nachname: 'Mustermann',
    verwaltungsTyp: 'verwaltet', vertretungsGrundlage: 'vorsorge' }, PW_SUB);
  await V.subDepotVertrauenOeffnen(e.depotUUID, PW_SUB);
  V.subKontextBetreten(e.depotUUID);
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Ramipril · 5 mg · morgens' }]);
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'Asthma' }]);
  return V;
}
const res = (b, typ) => b.entry.map((x) => x.resource).filter((r) => r.resourceType === typ);
const ziel = (b, ref) => { const t = b.entry.find((x) => x.fullUrl === (ref && ref.reference)); return t ? t.resource : null; };
const zeilen = (m) => m.bereiche.filter((x) => x.titel).flatMap((x) => x.sektionen[0].zeilen.map((z) => x.titel + ' | ' + z.wert));

test('[Stempel·Sub] im Sub-Depot nennt das Bündel die Bevollmächtigte mit der Art der Vollmacht, das PDF ebenso, nie die vertretene Person', async () => {
  const V = await subDepot();
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de', anker: MIT_NAME });
  const ms = res(b, 'MedicationStatement')[0];
  const wer = ziel(b, ms.informationSource);
  assert.equal(wer && wer.resourceType, 'RelatedPerson', 'eingetragen hat die Bevollmächtigte: ' + JSON.stringify(ms.informationSource));
  assert.ok(wer.relationship.some((r) => r.coding.some((c) => c.code === 'DPOWATT')), 'die Art der Vollmacht steht als Rolle');
  const z = zeilen(V.documentLinesModel(b));
  assert.ok(z.includes(T.sektionMedikation + ' | Ramipril · 5 mg · morgens · ' + VON('Anna Anker', DPOWATT)), z.join(' || '));
  assert.ok(z.includes(T.sektionDiagnosen + ' | Asthma · ' + VON('Anna Anker', DPOWATT)), z.join(' || '));
  assert.ok(!z.some((x) => x.includes(VON('Maria Mustermann'))), 'die vertretene Person ist nicht die Eintragende: ' + z.join(' || '));
});

test('[Stempel·Sub·ohne Namen] ohne Einwilligung zum Namen: „Eingetragen in Vertretung (Art)“, im Bündel ohne Namen', async () => {
  const V = await subDepot();
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de', anker: OHNE_NAME });
  const wer = ziel(b, res(b, 'MedicationStatement')[0].informationSource);
  assert.equal(wer.resourceType, 'RelatedPerson');
  assert.equal(wer.name, undefined, 'kein Name ohne Einwilligung');
  const z = zeilen(V.documentLinesModel(b));
  assert.ok(z.includes(T.sektionMedikation + ' | Ramipril · 5 mg · morgens · ' + IN_VERTRETUNG(DPOWATT)), z.join(' || '));
  assert.ok(!z.some((x) => /Anna Anker/.test(x)), 'kein Name im PDF: ' + z.join(' || '));
});

test('[Stempel·gemischt] ein Feld, das die Person selbst eingetragen hat, bleibt ihres, auch wenn die Bevollmächtigte exportiert', async () => {
  const V = await subDepot();
  // Den Eintrag der Diagnosen hat die Person früher selbst eingetragen (ihr Stempel ist der jüngste), die Medikation die Bevollmächtigte.
  // Seit Schema 104 (Herkunft je Chip) gilt der Stempel des Eintrags (eintragId), nicht der des Felds: der jüngste je Kennung.
  const d = V.getData();
  const st = d.urheberschaft.health.chronicConditionsDiagnoses;
  const eintragsStempel = st.filter((x) => x && x.eintragId).pop();
  assert.ok(eintragsStempel, 'Vorbedingung: der Eintrag trägt einen eigenen Stempel (Schema 104)');
  st.push(Object.assign({}, eintragsStempel, { eigenschaft: 'selbst', eingabeDurchName: 'Maria Mustermann', vollmachtsGrundlage: undefined, vertretungsArt: undefined }));
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de', anker: MIT_NAME });
  assert.equal(ziel(b, res(b, 'Condition')[0].asserter).resourceType, 'Patient', 'selbst eingetragen: der Patient');
  assert.equal(ziel(b, res(b, 'MedicationStatement')[0].informationSource).resourceType, 'RelatedPerson', 'unter Vollmacht: die Bevollmächtigte');
  const z = zeilen(V.documentLinesModel(b));
  assert.ok(z.includes(T.sektionDiagnosen + ' | Asthma · ' + VON('Maria Mustermann')), z.join(' || '));
  assert.ok(z.includes(T.sektionMedikation + ' | Ramipril · 5 mg · morgens · ' + VON('Anna Anker', DPOWATT)), z.join(' || '));
});

test('[Stempel·Altbestand] ein Feld ohne Stempel trägt keine Herkunft, das PDF sagt das, statt zu raten', async () => {
  const V = await subDepot();
  const d = V.getData();
  delete d.urheberschaft.health.chronicConditionsDiagnoses;
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de', anker: MIT_NAME });
  assert.equal(res(b, 'Condition')[0].asserter, undefined, 'ohne Stempel keine Herkunft im Bündel');
  const z = zeilen(V.documentLinesModel(b));
  assert.ok(z.includes(T.sektionDiagnosen + ' | Asthma · ' + T.eingetragenOhneAngabe), z.join(' || '));
});

test('[Stempel·Klasse] in jeder Exportsprache trägt jeder Eintrag des Sub-Depots die Herkunft aus dem Stempel', async () => {
  const V = await subDepot();
  for (const sp of V.ipsExportSprachen()) {
    const m = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: sp, anker: MIT_NAME }));
    const z = m.bereiche.filter((x) => x.titel).flatMap((x) => x.sektionen[0].zeilen.map((y) => y.wert));
    assert.ok(z.length >= 2, sp + ': die Messung sieht die Einträge');
    for (const w of z) assert.ok(w.endsWith(' · ' + VON_IN(sp, 'Anna Anker', DPOWATT)), sp + ': ' + w);
  }
});

/* Eintrag und Herkunft sichtbar getrennt (Produktentscheidung 13.11.2026, Tabelle je Abschnitt): jede Sektion mit Einträgen hat einen
   Kopf aus drei Spalten, jede Zeile drei Spalten Eintrag | Angaben | Herkunft; die Herkunftsspalte sagt dasselbe wie die ganze Zeile. */
test('[Stempel·Tabelle] je Abschnitt eine Tabelle Eintrag | Angaben | Herkunft, in jeder Exportsprache', async () => {
  const V = await subDepot();
  for (const sp of V.ipsExportSprachen()) {
    const m = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: sp, anker: MIT_NAME }));
    const sek = m.bereiche.filter((x) => x.titel).map((x) => x.sektionen[0]);
    assert.ok(sek.length >= 2, sp + ': die Messung sieht die Abschnitte');
    for (const s of sek) {
      assert.ok(Array.isArray(s.kopf) && s.kopf.length === 3 && s.kopf.every((t) => typeof t === 'string' && t.trim()), sp + ': Kopf ' + JSON.stringify(s.kopf));
      for (const z of s.zeilen) {
        assert.equal(z.spalten.length, 3, sp + ': ' + z.wert);
        assert.ok(z.wert.startsWith(z.spalten[0]) && z.wert.endsWith(' · ' + z.spalten[2]), sp + ': Spalten passen zur Zeile: ' + JSON.stringify(z.spalten));
        assert.equal(z.spalten[2], VON_IN(sp, 'Anna Anker', DPOWATT), sp + ': die Herkunft steht in der eigenen Spalte');
      }
    }
  }
  const de = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: 'de', anker: MIT_NAME }));
  const med = de.bereiche.find((x) => x.titel === T.sektionMedikation).sektionen[0];
  assert.deepEqual(med.kopf, [T.spalteEintrag, T.spalteAngaben, T.spalteHerkunft]);
  assert.deepEqual(med.zeilen[0].spalten, ['Ramipril', '5 mg · morgens', VON('Anna Anker', DPOWATT)]);
});

/* Rot-Beweis: mit dem alten Weg (die Herkunft jedes eigenen Eintrags ist die exportierende Person) zeigt ein Feld, das die Person
   selbst eingetragen hat, auf die Vertretung — genau der Befund. Der Kern wird dafür an einer Wegwerf-Kopie zurückgebaut. */
test('[Stempel·Rot-Beweis] mit der Exportierenden statt dem Stempel fällt der gemischte Fall', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const KERN = path.join(__dirname, '..', 'vivodepot.html');
  const original = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);   // mit dem Schreiber formats/fhir-ips.js
  const anker = 'const maker = origins.has(fullUrl) ? makerOf(latest(fullUrl)) : exporter;';
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: die Herkunft je Eintrag steht genau einmal im Schreiber');
  const tmp = path.join(os.tmpdir(), 'ips-herkunft-stempel-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, original.replace(anker, 'const maker = exporter;'));
  try {
    const { V } = ladeKern({ htmlPfad: tmp, backen: true });
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Anna Anker');
    const e = await V.subDepotAnlegen({ bezeichnung: 'Mama', inhaberin: 'Maria Mustermann', vorname: 'Maria', nachname: 'Mustermann',
      verwaltungsTyp: 'verwaltet', vertretungsGrundlage: 'vorsorge' }, PW_SUB);
    await V.subDepotVertrauenOeffnen(e.depotUUID, PW_SUB);
    V.subKontextBetreten(e.depotUUID);
    V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'Asthma' }]);
    const st = V.getData().urheberschaft.health.chronicConditionsDiagnoses;
    st.push(Object.assign({}, st[st.length - 1], { eigenschaft: 'selbst', eingabeDurchName: 'Maria Mustermann', vollmachtsGrundlage: undefined }));
    const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de', anker: MIT_NAME });
    assert.equal(ziel(b, res(b, 'Condition')[0].asserter).resourceType, 'RelatedPerson', 'der alte Weg nennt die Exportierende — die Probe oben wäre rot');
  } finally {
    fs.rmSync(tmp, { force: true });
  }
});
