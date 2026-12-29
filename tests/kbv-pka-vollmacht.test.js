'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   KBV-PKA-Ausgabe der Vorsorgevollmacht (U2-ADR-471) — DPE-Bundles nach MIO Patientenkurzakte 1.0.0
   ───────────────────────────────────────────────────────────────────────────
   Was das Profil verlangt (gemessen am validator_cli, tools/kbv-pka-validieren.js), hält diese Probe ohne Validator:
     · je Vollmacht und bevollmächtigter Person ein Bundle, die Composition mit genau zwei Einträgen — Erklärung ohne
       provision, Vertretung mit genau einem actor (AGNT, Name);
     · der Ablageort kommt nur aus den vier Unterfeldern, nie aus dem Freitext; fehlt einer, gibt es einen Grund und keine Datei;
     · KVNR, Geschlecht und Familienname sind Torgründe — keine PKV-Nummer, weil das Profil sie nicht erfüllbar macht;
     · eine als privat markierte Person geht nicht hinaus, und das wird gesagt;
     · jeder Grund hat einen Satz in DE und EN; der Ausgabeweg schreibt eine Datei je Bundle — und keine, wenn ein Tor zu ist.
   Rot-Beweise: ein Freitext, der wie eine Anschrift aussieht, ergibt keine Datei; eine Nummer im PKV-Format ergibt keine.
   Die Personen und Anschriften sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const JETZT = '2026-10-02T12:00:00Z';
const ANSCHRIFT = { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' };
const GRUENDE = ['sensibel-nicht-freigegeben', 'number-missing', 'name-missing', 'sex-missing', 'entry-missing',
  'entry-date-missing', 'address-missing', 'recipients-missing', 'recipients-private'];

async function depot(opts, mitAnschrift = true) {
  const { V } = ladeKern(opts || {});
  const personen = await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  if (mitAnschrift) Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0], ANSCHRIFT);
  return { V, personen };
}
const res = (b, typ) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === typ);

test('[PKA·Tor] ohne Freigabe der sensiblen Felder, ohne KVNR und ohne Geschlecht: kein Bundle, die Gründe stehen da', async () => {
  const { V } = ladeKern();
  await vorsorgeDepotAnlegen(V);
  const r = V.formatDocuments('kbv-pka', JETZT, {});
  assert.deepEqual(r.bundles, []);
  for (const g of ['sensibel-nicht-freigegeben', 'number-missing', 'sex-missing']) assert.ok(r.gruende.includes(g), g);
  assert.ok(!r.gruende.includes('name-missing'), 'der Familienname ist eingetragen');
});

test('[PKA·Bundle] je bevollmächtigter Person ein DPE-Bundle mit genau zwei Erklärungen; die Bankvollmacht und die private Person fehlen', async () => {
  const { V } = await depot();
  const T = V.TERMINOLOGY.kbvPka;
  const r = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.deepEqual(r.gruende, ['recipients-private'], 'der Sohn ist als privat markiert');
  assert.equal(r.bundles.length, 1, 'eine Vorsorgevollmacht, eine mitgebbare Person; die Bankvollmacht ist keine Vorsorge');
  const b = r.bundles[0];
  assert.deepEqual(b.meta.profile, [T.profilBundle]);
  assert.equal(b.type, 'document');
  assert.deepEqual(b.identifier.type.coding, [{ system: T.bundleTyp.system, code: 'DPE_Vorsorgevollmacht' }]);
  assert.equal(b.entry[0].resource.resourceType, 'Composition', 'die Composition steht vorn');
  for (const e of b.entry) assert.equal(e.fullUrl, 'urn:uuid:' + e.resource.id);
  const [comp] = res(b, 'Composition');
  assert.equal(comp.section.length, 1);
  assert.equal(comp.section[0].entry.length, 2, 'genau zwei Einträge (section.entry 2..2)');
  const consents = res(b, 'Consent');
  assert.deepEqual(comp.section[0].entry.map((x) => x.reference).sort(), b.entry.filter((e) => e.resource.resourceType === 'Consent').map((e) => e.fullUrl).sort());
  const erkl = consents.find((c) => c.meta.profile[0] === T.profilErklaerung);
  const vertr = consents.find((c) => c.meta.profile[0] === T.profilVertretung);
  assert.equal(erkl.provision, undefined, 'die Erklärung trägt keine provision');
  assert.equal(erkl.policyRule.coding[0].code, '186065003');
  assert.equal(erkl.scope.coding[0].code, 'adr', 'das Profil fixiert adr');
  assert.equal(erkl.dateTime, '2025-03-01');
  assert.equal(vertr.provision.actor.length, 1);
  assert.equal(vertr.provision.actor[0].role.coding[0].code, 'AGNT');
  assert.equal(vertr.provision.actor[0].reference.display, 'Anna Mustermann');
  assert.equal(JSON.stringify(b).includes('Jonas'), false, 'die private Person steht nirgends im Bundle');
  const [pat] = res(b, 'Patient');
  assert.deepEqual(pat.identifier.map((i) => i.system), ['http://fhir.de/NamingSystem/gkv/kvid-10']);
  assert.equal(pat.gender, 'female');
  assert.equal(pat.name[0].family, 'Mustermann');
});

test('[PKA·Anschrift] der Ablageort der Vertretung kommt aus den vier Unterfeldern; die Erklärung nennt den Freitext der Person', async () => {
  const { V } = await depot();
  const b = V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles[0];
  const T = V.TERMINOLOGY.kbvPka;
  const vertr = res(b, 'Consent').find((c) => c.meta.profile[0] === T.profilVertretung);
  const ext = vertr.sourceReference._display.extension;
  assert.equal(ext.length, 1);
  assert.equal(ext[0].url, T.extAblageort);
  const a = ext[0].valueAddress;
  assert.deepEqual([a.line, a.postalCode, a.city], [['Rennweg 35'], '56626', 'Andernach']);
  assert.deepEqual(a._line[0].extension.map((x) => x.valueString), ['Rennweg', '35'], 'Straße und Hausnummer getrennt (Pflicht-Extensions)');
  assert.equal(a.text, undefined, 'Address.text verbietet das Profil');
  assert.equal(vertr.sourceReference.display, 'Rennweg 35, 56626 Andernach');
  const erkl = res(b, 'Consent').find((c) => c.meta.profile[0] === T.profilErklaerung);
  assert.equal(erkl.sourceReference.display, 'Schreibtisch, oberste Schublade', 'die Worte der Person');
});

test('[PKA·Anschrift·Rot] ein Freitext, der wie eine Anschrift aussieht, ergibt keine Datei — geraten wird nie', async () => {
  const { V } = await depot(undefined, false);
  V.getData().sektoren.advanceCare.provisionInstruments[0].storageLocation = 'beim Notar, Hauptstraße 5, 80331 München';
  const r = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.deepEqual(r.bundles, []);
  assert.ok(r.gruende.includes('address-missing'));
  // Positivkontrolle im selben Depot: mit den Unterfeldern entsteht das Bundle
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0], ANSCHRIFT);
  const nachher = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.equal(nachher.bundles.length, 1);
});

test('[PKA·KVNR·Rot] eine Nummer, die keine 10-stellige KVNR ist (etwa eine PKV-Nummer), schließt das Tor', async () => {
  const { V } = await depot();
  const vorher = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.equal(vorher.bundles.length, 1, 'Positivkontrolle: mit gültiger KVNR entsteht das Bundle');
  V.sektorFeldSetzen('health', 'insuranceNumber', '123456789');
  const r = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.deepEqual(r.bundles, []);
  assert.ok(r.gruende.includes('number-missing'));
  const echt = kvnr('A', '12345678');
  V.sektorFeldSetzen('health', 'insuranceNumber', echt.slice(0, 9) + String((Number(echt[9]) + 1) % 10));
  assert.ok(V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).gruende.includes('number-missing'), 'eine falsche Prüfziffer schließt das Tor ebenso');
});

test('[PKA·Person·Rot] only text is a detail: a number, an object or a list from a damaged depot gives the reason and no file', async () => {
  for (const [field, reason, values] of [['familyName', 'name-missing', [7, { a: 1 }, ['Probe']]], ['gender', 'sex-missing', [5, {}, ['w']]]]) for (const value of values) {
    const { V } = await depot();
    V.getData().sektoren.identity[field] = value;
    const r = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
    assert.deepEqual(r.bundles, [], field + ' ' + JSON.stringify(value));
    assert.ok(r.gruende.includes(reason), field + ' ' + JSON.stringify(value));
  }
});

test('[PKA·Geschlecht] d wird other mit der amtlichen Angabe D, k wird unknown', async () => {
  const { V } = await depot();
  V.sektorFeldSetzen('identity', 'gender', 'd');
  let [pat] = res(V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles[0], 'Patient');
  assert.equal(pat.gender, 'other');
  assert.equal(pat._gender.extension[0].valueCoding.code, 'D');
  V.sektorFeldSetzen('identity', 'gender', 'k');
  [pat] = res(V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles[0], 'Patient');
  assert.equal(pat.gender, 'unknown');
  assert.equal(pat._gender, undefined);
});

test('[PKA·Mehrere] zwei mitgebbare bevollmächtigte Personen ergeben zwei Bundles mit je einem actor', async () => {
  const { V, personen } = await depot();
  const z = V.getData().sektoren.advanceCare.provisionInstruments[0];
  const dritte = V.personHinzufuegen({ name: 'Lea Beispiel' });
  z.authorizedPersons = [{ ref: personen.tochter }, { ref: dritte }];
  const r = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.deepEqual(r.gruende, []);
  assert.deepEqual(r.bundles.map((b) => res(b, 'Consent').find((c) => c.provision).provision.actor[0].reference.display), ['Anna Mustermann', 'Lea Beispiel']);
  assert.notEqual(r.bundles[0].identifier.value, r.bundles[1].identifier.value);
});

test('[PKA·Texte] jeder Grund hat einen Satz, das Register kennt den Weg', async () => {
  const { V } = ladeKern();
  const { texte } = V.formatAngaben('kbv-pka');
  for (const g of GRUENDE) assert.ok(texte[g] && V.STRINGS[texte[g]], g);
  for (const k of ['kbvPkaExportLabel', 'kbvPkaExportKurz', 'kbvPkaExportiert']) assert.ok(V.STRINGS[k], k);
  const def = V.formatListe('export').find((f) => f.id === 'kbv-pka');
  assert.equal(def.sektor, 'advanceCare');
  assert.equal(def.baue({}), null, 'ohne Freigabe kein Inhalt');
});

test('[PKA·Ausgabeweg] eine Datei je Bundle; mit geschlossenem Tor keine', async () => {
  const dateien = [];
  const { V } = await depot({ ausgabeErfassen: (d) => dateien.push(d), Blob: require('node:buffer').Blob });
  V.sektorFeldSetzen('health', 'insuranceNumber', '');
  assert.equal(V.flowDocumentSeriesExport('kbv-pka', { sensibel: true }), 'ohne-datei');
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  assert.equal(V.flowDocumentSeriesExport('kbv-pka', { sensibel: true }), 'datei');
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(dateien.length, 1);
  assert.match(dateien[0].name, /_KBV_PKA_Vorsorgevollmacht_\d{4}-\d{2}-\d{2}\.json$/);
  const b = JSON.parse(await dateien[0].blob.text());
  assert.equal(b.meta.profile[0], V.TERMINOLOGY.kbvPka.profilBundle);
});

/* TOP-Bedingungen zum Klartext-Register (05.10.2026, b16-113 erlaubt-Klartext für flowDocumentSeriesExport). */
test('[PKA·Klartext-Hinweis] vor dem Speichern steht „nicht verschlüsselt“; gespeichert wird erst nach der Bestätigung', async () => {
  const { V } = await depot();
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  let gespeichert = 0;
  assert.equal(V.klartextHinweisVorSpeichern('Titel', () => { gespeichert++; }), 'hinweis');
  assert.equal(gespeichert, 0, 'vor der Bestätigung keine Datei');
  assert.match(modale[0].koerperHTML, /Diese Datei ist nicht verschlüsselt\. Geben Sie sie nur direkt an die Person oder Institution, für die sie bestimmt ist\./);
  modale[0].onPrimaer(() => {});
  assert.equal(gespeichert, 1);
  assert.ok(V.ZUSICHERUNGS_SCHLUESSEL_KERN.includes('klartextNichtVerschluesselt'), 'der Satz steht auf der Schutzliste');
});

test('[PKA·Klartext-Hinweis·Rot] der Klickweg ruft den Hinweis — ohne ihn fiele die Probe', () => {
  const { V } = ladeKern({});
  const quelle = V.flowDocumentSeriesExport.toString();
  assert.match(quelle, /aufFortfahren: \(exportOpt\) => ausgeben\(exportOpt \|\| \{\}, true\)/, 'der Klickweg verlangt den Hinweis');
  assert.match(quelle, /return klartextHinweisVorSpeichern\(/);
  const ohne = quelle.replace('ausgeben(exportOpt || {}, true)', 'ausgeben(exportOpt || {})');
  assert.doesNotMatch(ohne, /aufFortfahren: \(exportOpt\) => ausgeben\(exportOpt \|\| \{\}, true\)/);
});

test('[PKA·Freigabe] der Klickweg führt zuerst über die Freigabe-Übersicht; dort sind die sensiblen Angaben nicht vorgewählt', async () => {
  const dateien = [];
  const { V } = await depot({ ausgabeErfassen: (d) => dateien.push(d), Blob: require('node:buffer').Blob });
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  const gesagt = [];
  V.ui.toast = (t) => gesagt.push(t);
  await V.flowDocumentSeriesExport('kbv-pka');
  assert.equal(modale.length, 1, 'zuerst die Übersicht, kein Weg an ihr vorbei');
  /* Häkchen in Gruppen (Entscheidung 17.11.2026): vorausgewählt ist, was der Weg verlangt; sensible Angaben nicht. Darum prüft die
     Probe jedes vorab gesetzte Häkchen gegen die zurückgehaltenen (sensiblen) Felder des Bereichs. */
  const sensibel = new Set(V.exportUebersichtModell('advanceCare').zurueckgehalten.map((e) => e.sektor + '/' + e.feld));
  const vorab = [...modale[0].koerperHTML.matchAll(/<input[^>]*class="export-haken"[^>]*data-sektor="([^"]+)" data-feld="([^"]+)"[^>]* checked/g)].map((x) => x[1] + '/' + x[2]);
  assert.ok(vorab.every((k) => !sensibel.has(k)), 'keine sensible Angabe ist vorab angehakt: ' + vorab.filter((k) => sensibel.has(k)).join(', '));
  await modale[0].onPrimaer(() => {});
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(dateien.length, 0, 'ohne einzelne Freigabe bleiben die sensiblen Angaben und mit ihnen die Anschrift des Ablageorts zurück: keine Datei');
  assert.ok(modale.every((m) => !/klartext-hinweis/.test(m.koerperHTML)), 'ohne Datei auch kein Hinweis');
});

/* F5 (23.12.2026, U2-ADR-146): template, terms, required details and sentences stand in the format module; the kernel holds the conditions. */
const { kernelWithSettings } = require('./kernel-with-settings.js');
async function filled(V) {
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0], ANSCHRIFT);
  return V;
}
test('[PKA·Modul] another template gives another document, without a change in the kernel', async () => {
  const V = await filled(kernelWithSettings((rows) => { rows['kbv-pka'].documents.vorlage = { agent: '{{mandate.agent}}', place: '{{mandate.place.storageCity}}' }; }));
  assert.deepEqual(JSON.parse(JSON.stringify(V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles)), [{ agent: 'Anna Mustermann', place: 'Andernach' }]);
});
test('[PKA·Module] the row says what is needed of the person and how it is called; the kernel names no such field', async () => {
  const V = await filled(kernelWithSettings((rows) => {
    const d = rows['kbv-pka'].documents; d.person.phone = { fields: ['reachPhone'], reason: 'phone-missing' }; d.vorlage = { p: '{{person.phone}}', n: '{{person.displayName}}' };
  }));
  const run = () => JSON.parse(JSON.stringify(V.formatDocuments('kbv-pka', JETZT, { sensibel: true })));
  const field = 'telephone';   // personFields.reachPhone of the module bereich-ablauf
  V.sektorFeldSetzen('identity', field, '');
  assert.ok(run().gruende.includes('phone-missing'));
  assert.deepEqual(run().bundles, []);
  V.sektorFeldSetzen('identity', field, '030 1234567');
  assert.ok(!run().gruende.includes('phone-missing'));
  assert.deepEqual(run().bundles.map((b) => b.p), ['030 1234567']);
});
test('[PKA·Modul·Rot-Beweis] without template, required details or terms nothing goes out, also with everything released', async () => {
  const changes = {
    row: (rows) => { delete rows['kbv-pka']; }, documents: (rows) => { delete rows['kbv-pka'].documents; }, template: (rows) => { delete rows['kbv-pka'].documents.vorlage; },
    required: (rows) => { delete rows['kbv-pka'].documents.required; }, place: (rows) => { rows['kbv-pka'].documents.required.instrumentFields = []; },
    terms: (rows) => { rows['kbv-pka'].documents.terms = 'nobody'; },
    // A sensitive detail that the template gets without standing in the list, and a kind of its own beside the one the kernel chooses.
    'person empty': (rows) => { rows['kbv-pka'].documents.required.person = []; }, 'other kind': (rows) => { rows['kbv-pka'].documents.required.instrumentType = 'living-will'; },
    'free text as required': (rows) => { rows['kbv-pka'].documents.required.instrumentFields.push('storageLocation'); },
    // The other details: each one named, known to the catalogue, and a sensitive one never without standing in the list.
    fields: (rows) => { delete rows['kbv-pka'].documents.fields; }, 'date missing': (rows) => { delete rows['kbv-pka'].documents.fields.date; },
    'unknown field': (rows) => { rows['kbv-pka'].documents.fields.words = 'nobody'; }, 'sensitive date': (rows) => { rows['kbv-pka'].documents.fields.date = 'storageLocation'; },
    'sensitive recipients': (rows) => { rows['kbv-pka'].documents.fields.recipients = 'storageLocation'; }, 'required as free text': (rows) => { rows['kbv-pka'].documents.fields.words = 'storageCity'; },
    settings: (rows) => { delete rows['kbv-pka'].documents.settings; },
    // The details of the person (2026-12-24): named by the row, none without the checked identifier, every field known, and a sensitive one never
    // without standing in the list, also when only the shown name reads it.
    'no person': (rows) => { delete rows['kbv-pka'].documents.person; }, 'no identifier': (rows) => { delete rows['kbv-pka'].documents.person.number; },
    'identifier without a reason': (rows) => { delete rows['kbv-pka'].documents.person.number.reason; }, 'unknown meaning': (rows) => { rows['kbv-pka'].documents.person.born.fields = ['nobody']; },
    'last name without a reason': (rows) => { delete rows['kbv-pka'].documents.person.familyName.reason; }, 'no last name': (rows) => { delete rows['kbv-pka'].documents.person.familyName; },
    'name with other content': (rows) => { rows['kbv-pka'].documents.person.displayName.name = 'yes'; }, 'identifier with other content': (rows) => { rows['kbv-pka'].documents.person.more = { identifier: 1, reason: 'x' }; },
    'unknown kind': (rows) => { rows['kbv-pka'].documents.person.born = { path: 'x' }; }, 'sensitive person detail': (rows) => { rows['kbv-pka'].documents.person.more = { fields: ['sex'] }; rows['kbv-pka'].documents.required.person = []; },
  };
  for (const [name, change] of Object.entries(changes)) {
    const V = await filled(kernelWithSettings(change));
    assert.throws(() => V.formatDocuments('kbv-pka', JETZT, { sensibel: true }), /format-documents-not-registered/, name);
  }
  const V = await filled(kernelWithSettings(() => {}));
  assert.equal(V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles.length, 1, 'positive control: with the row the document is made');
});
/* Every document of the way that carries the free text of the storage place. */
const STORAGE_WORDS = 'Im Schrank bei Frau Probe 7Q';
function documentsWithFreeText(made) {
  return made.bundles.map((b, i) => (JSON.stringify(b).includes(STORAGE_WORDS) ? 'document ' + (i + 1) + ' carries the free text' : '')).filter(Boolean);
}
test('[PKA·Free text] the free text of the storage place goes out only when the person releases it; the address stays', async () => {
  const V = await filled(kernelWithSettings(() => {}));
  V.getData().sektoren.advanceCare.provisionInstruments[0].storageLocation = STORAGE_WORDS;
  const ids = V.formatDocumentsKennungen('kbv-pka');
  const freeText = ids.find((k) => /storageLocation$/.test(k));
  assert.ok(freeText, 'the overview offers it');
  const release = (field, on) => V.sensibelFeldSetzen(...field, !on);
  const place = ['storageStreet', 'storageHouseNumber', 'storagePostalCode', 'storageCity'].map((f) => ['advanceCare', 'liste:provisionInstruments:enduring-power-of-attorney:' + f]);
  for (const f of [['health', 'insuranceNumber'], ['identity', 'gender'], ...place]) release(f, true);
  const without = V.formatDocuments('kbv-pka', JETZT, {});
  assert.equal(without.bundles.length, 1, 'the required details are released: ' + without.gruende.join());
  assert.deepEqual(documentsWithFreeText(without), [], 'not released: the free text stays here');
  assert.ok(JSON.stringify(without.bundles).includes('Andernach'));
  release(['advanceCare', 'liste:provisionInstruments:enduring-power-of-attorney:storageLocation'], true);
  // Red proof: with the release the same look at the same way names the document.
  assert.deepEqual(documentsWithFreeText(V.formatDocuments('kbv-pka', JETZT, {})), ['document 1 carries the free text']);
});
test('[PKA·Modul·Rot-Beweis] without the field of the insurance number the way stays closed and no number is read', async () => {
  const V = await filled(kernelWithSettings((rows) => { delete rows['kennung-person'].feld; }));
  const r = V.formatDocuments('kbv-pka', JETZT, { sensibel: true });
  assert.deepEqual(r.bundles, []);
  assert.ok(r.gruende.includes('number-missing'));
  assert.ok(V.formatDocuments('kbv-pka', JETZT, {}).gruende.includes('sensibel-nicht-freigegeben'), 'without the selector the way counts as not released');
});
test('[PKA·Lesen] the kernel takes the insurance number only in the form of the jurisdiction, at the field of the settings', async () => {
  const { V } = await depot();
  const b = V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles[0];
  const read = (change) => { const copy = JSON.parse(JSON.stringify(b)); change(res(copy, 'Patient')[0]); return V.formatListe('import').find((f) => f.id === 'kbv-pka').parse(JSON.stringify(copy)); };
  assert.deepEqual(JSON.parse(JSON.stringify(read(() => {}).felder)), [{ sektorId: 'health', feldId: 'insuranceNumber', wert: kvnr('A', '12345678') }]);
  const other = read((p) => { p.identifier[0].value = '123456789'; });
  assert.deepEqual(JSON.parse(JSON.stringify(other.felder)), [], 'another number is no insurance number');
  assert.equal(other.personIdentifiers, undefined, 'the candidates do not reach the plan');
});
test('[PKA·Modul·Lesen·Rot-Beweis] the file of the format writes into the fields that the module names; without them it reads nothing', async () => {
  const { V } = await depot();
  const text = JSON.stringify(V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles[0]);
  const row = (change) => ((kernelWithSettings(change).formatListe('import').find((f) => f.id === 'kbv-pka').parse(text) || {}).listen || [])[0];
  const as = row(() => {}).eintraege[0], other = row((rows) => { rows['kbv-pka'].documents.place.parts[1].field = 'storageStreet'; }).eintraege[0];
  assert.equal(as.storageCity, 'Andernach');
  assert.equal(other.storageCity, undefined);
  assert.equal(other.storageStreet, 'Andernach');
  for (const key of ['fields', 'place']) assert.equal(row((rows) => { delete rows['kbv-pka'].documents[key]; }), undefined, key);
});
test('[PKA·Kern] the source of the kernel names neither the profile nor its functions', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert.doesNotMatch(source, /kbvPka|KbvPka|'kbv-pka|KBV_PR_|KBV_EX_/);
});

const COUPLING = { PROBEN: [
  { fuer: '[PKA·Free text] the free text of the storage place goes out only when the person releases it; the address stays', diskriminante: documentsWithFreeText },
] };
void COUPLING;

/* What the person did not release, or held back, stays here in every health document, also where no overview was open before (the complete PDF embeds
   the files). The formats are built without the overall release; only number and sex are released, as each case says. */
const AREA = 'advanceCare', MANDATE = 'liste:provisionInstruments:enduring-power-of-attorney:';
/* The place in the sentence belongs to the companion text of the module. The invented text of the public cut has none, so the look would find nothing there,
   with a release or without. Every sentence for the storage place gets one; a sentence that has its place stays as it is. */
const kernelNamingThePlace = () => require('./kernel-with-settings.js').kernelWithRegion('AB_WERK_BEGLEITTEXT', (module) => {
  for (const { texte } of Object.values([].concat(module)[0].sprachen)) if (!texte.vorsorgeAblageort.includes('{ort}')) texte.vorsorgeAblageort += ' {ort}';
});
async function healthDocuments(prepare, options) {
  const V = await filled(kernelNamingThePlace());
  const rows = V.getData().sektoren.advanceCare.provisionInstruments;
  rows[0].storageLocation = STORAGE_WORDS;
  const release = (area, field, on) => V.sensibelFeldSetzen(area, field, !on);
  release('health', 'insuranceNumber', true);
  release('identity', 'gender', true);
  prepare(release, () => Object.keys(ANSCHRIFT).forEach((f) => release(AREA, MANDATE + f, true)), V);
  const build = (id) => JSON.stringify(V.formatListe('export').find((f) => f.id === id).baue(Object.assign({ jetzt: JETZT }, options))) || '';
  const labels = new Proxy({}, { get: () => 'Platzhalter', has: () => true, getOwnPropertyDescriptor: () => ({ value: 'Platzhalter', configurable: true, enumerable: true }) });
  const isik = JSON.stringify(V.formatBundle('isik', JETZT, Object.assign({ anzeigetexte: labels }, options)).bundle) || '';
  const inside = [...isik.matchAll(/"data":"([A-Za-z0-9+/=]+)"/g)].map((m) => Buffer.from(m[1], 'base64').toString('utf8')).join('');
  return { 'kbv-pka': build('kbv-pka'), 'fhir-ips': build('fhir-ips'), isik: isik + inside };
}
const carrying = (made, words) => Object.keys(made).filter((id) => words.some((w) => made[id].includes(w)));
test('[Health documents·Free text] the free text of the storage place is in no document without its release', async () => {
  assert.deepEqual(carrying(await healthDocuments((r, address) => address()), [STORAGE_WORDS]), []);
  assert.deepEqual(carrying(await healthDocuments(() => {}, { sensibel: true }), [STORAGE_WORDS]), ['kbv-pka', 'fhir-ips', 'isik'], 'red proof: released, the same look finds it in all three');
});
test('[Health documents·Address] the address of the storage place is in no document without its release', async () => {
  assert.deepEqual(carrying(await healthDocuments(() => {}), [ANSCHRIFT.storageStreet]), []);
});
test('[Health documents·List] a list of provisions that is held back is in no document', async () => {
  const made = await healthDocuments((r, address) => { address(); r(AREA, 'provisionInstruments', false); });
  assert.deepEqual(carrying(made, [ANSCHRIFT.storageStreet, 'Anna']), []);
});
test('[Health documents·Person] a name and a date of birth that the person holds back are in no document', async () => {
  const made = await healthDocuments((r, address) => { address(); for (const f of ['givenName', 'familyName', 'birthDate']) r('identity', f, false); });
  assert.deepEqual(carrying(made, ['Maria']), [], 'the given name');
  assert.deepEqual(carrying(made, ['1950-03-14']), [], 'the date of birth');
});

/* Holding back in the KBV document itself: what the profile needs and allows to be marked as absent is marked (unknown, the only code the profile of the
   patient takes at the date of birth); without the rest there is no file, and it is not called missing. */
async function heldBack(fields, options, over) {
  const V = await filled(ladeKern(over || {}).V);
  V.sensibelFeldSetzen('health', 'insuranceNumber', false);
  V.sensibelFeldSetzen('identity', 'gender', false);
  for (const f of Object.keys(ANSCHRIFT)) V.sensibelFeldSetzen(AREA, MANDATE + f, false);
  for (const [area, field] of fields) V.sensibelFeldSetzen(area, field, true);
  return JSON.parse(JSON.stringify(V.formatDocuments('kbv-pka', JETZT, options || {})));
}
const ABSENT = { extension: [{ url: 'http://hl7.org/fhir/StructureDefinition/data-absent-reason', valueCode: 'unknown' }] };
test('[PKA·Held back] given name and date of birth held back: the file is made, both are marked as absent', async () => {
  const [open] = res((await heldBack([])).bundles[0], 'Patient');
  assert.deepEqual([open.name[0].given, open.birthDate, open.name[0]._given, open._birthDate], [['Maria'], '1950-03-14', undefined, undefined], 'nothing held back: no mark');
  const [closed] = res((await heldBack([['identity', 'givenName'], ['identity', 'birthDate']])).bundles[0], 'Patient');
  assert.deepEqual([closed.name[0].given, closed.birthDate], [undefined, undefined]);
  assert.deepEqual([closed.name[0]._given, closed._birthDate], [[ABSENT], ABSENT]);
  assert.equal(closed.name[0].text, 'Mustermann', 'the shown name only from what goes out');
});
test('[PKA·Held back·Red proof] what the profile needs and cannot mark as absent: no file, and it is not called missing', async () => {
  const parts = [['identity', 'familyName'], [AREA, 'provisionInstruments'], ...['dateOfLastChange', 'authorizedPersons', 'typeOfPowerOfAttorney', 'instrument', ...Object.keys(ANSCHRIFT)].map((f) => [AREA, MANDATE + f])];
  for (const part of parts) {
    const r = await heldBack([part]);
    assert.deepEqual(r.bundles, [], part.join('/'));
    assert.deepEqual(r.gruende.filter((g) => g !== 'recipients-private'), ['sensibel-nicht-freigegeben'], part.join('/'));
    assert.equal((await heldBack([part], { sensibel: true })).bundles.length, 1, 'released for this file: ' + part.join('/'));
  }
});
test('[PKA·Held back·Complete PDF] the files that the PDF embeds: none with a list that is held back, one when it is released', async () => {
  const made = async (held) => {
    const V = await filled(ladeKern({ zusatzBindungen: ['_bereicheAusgabeRoh'] }).V);
    V.sensibelFeldSetzen('health', 'insuranceNumber', false);
    V.sensibelFeldSetzen('identity', 'gender', false);
    for (const f of Object.keys(ANSCHRIFT)) V.sensibelFeldSetzen(AREA, MANDATE + f, held === 'address');
    if (held === 'kind' || held === 'instrument') V.sensibelFeldSetzen(AREA, MANDATE + (held === 'kind' ? 'typeOfPowerOfAttorney' : held), true);
    if (held === 'list') V.sensibelFeldSetzen(AREA, 'provisionInstruments', true);
    return V.__zusatz._bereicheAusgabeRoh([AREA], {}).filter((x) => x.def && x.def.id === 'kbv-pka').length;
  };
  assert.deepEqual([await made('list'), await made('address'), await made('kind'), await made('instrument'), await made('')], [0, 0, 0, 0, 1]);
});

/* The KBV document names a mandate for care by its form; with the kind held back there is none ([PKA·Held back]).
   The kind of a mandate, held back: whether it is one for treatment is asked of the whole row, never of the row cut for the output. A bank mandate whose
   kind stays back would otherwise count as one without a kind, and that one is taken for treatment. */
const KIND = MANDATE + 'typeOfPowerOfAttorney';
async function withBankMandate(hold, bankOnly) {
  return healthDocuments((release, address, V) => {
    address();
    const data = V.getData(), rows = data.sektoren.advanceCare.provisionInstruments;
    const bank = { id: 'bank-1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', authorizedPersons: [{ ref: V.personHinzufuegen({ name: 'Bodo Bankmann' }) }] };
    if (bankOnly) rows.splice(0, rows.length, bank); else rows.push(bank);
    release(AREA, KIND, !hold);
  });
}
for (const [id, name] of [['fhir-ips', 'IPS'], ['isik', 'ISiK'], ['kbv-pka', 'KBV']]) {
  test('[Health documents·Kind of mandate · ' + name + '] the person of a bank mandate stays out, also when its kind is held back', async () => {
    for (const bankOnly of id === 'kbv-pka' ? [false] : [false, true]) for (const hold of [false, true]) {
      assert.ok(!(await withBankMandate(hold, bankOnly))[id].includes('Bankmann'), 'kind held back: ' + hold + ', only a bank mandate: ' + bankOnly);
    }
  });
  // The kind decides whether a mandate stands in the document. Held back, it must not show through that: were the one for treatment in and the bank one out,
  // the missing row would tell its kind. Released, the mandate for treatment is in.
  if (id !== 'kbv-pka') test('[Health documents·Kind of mandate · ' + name + '] with the kind held back no mandate stands in the document, released the one for treatment does', async () => {
    assert.ok((await withBankMandate(false, false))[id].includes('Anna'));
    assert.ok(!(await withBankMandate(true, false))[id].includes('Anna'));
  });
}
