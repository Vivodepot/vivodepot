'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Notfall-Ausgabe auf dem gemeinsamen Ausgang (v1075, Entscheidung 27.11.2026 mit drei Bedingungen):
     Maschine (HL7 FHIR R4 IPS), PDF (die Notfallkarte, das IPS als Anhang /AFRelationship /Data) und QR (vCard der Kontakte wie heute,
     sonst Link mit Abholseite), über `_ausgabeWegWaehlen`. Die Kontakte zusätzlich als vCard-Datei (4.0; der QR bleibt 3.0) und als Patient.contact im IPS.
   Bedingungen:
     (a) Datei und PDF-Anhang tragen genau die Angaben, die die Karte zeigt (CARD_FIELDS), nichts darüber hinaus.
     (b) Der QR bleibt die vCard der Kontakte; medizinische Angaben wandern nicht in den offenen QR.
     (c) Die IPS-Fassung folgt der Pinnung im Kern, eine Stelle: dieselben Profile wie `fhirIpsBundle`.
   Das Notfallblatt (Passwortzeile zum Handschreiben) hat keinen Maschinenweg und keinen QR.
   Rot-Beweis: am Stand c1432b0c4 (vor dem Bau) sind alle Fälle außer dem Notfallblatt rot (es gibt die Notfall-Ausgabe dort nicht);
   ohne den Anlass-Filter am Patienten ist (a) rot (die Anschrift ging mit).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const PW = 'notfall-ausgabe-pw-2026';
const jetzt = new Date('2026-11-27T10:00:00Z');

// Ein Depot mit Angaben auf der Karte UND Angaben, die nicht auf die Karte gehören (Merkzeichen AUSSERHALB-…).
async function depot() {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  const V = k.V;
  V.sektorFeldSetzen('identity', 'givenName', 'Mira');
  V.sektorFeldSetzen('identity', 'familyName', 'Hollenbeck');
  V.sektorFeldSetzen('identity', 'birthDate', '1980-02-03');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  V.sektorFeldSetzen('health', 'bodyWeightKg', '64');
  // Ein Notfallkontakt (auf der Karte und im QR als vCard).
  const p = V.personHinzufuegen({ name: 'Kontakt Beispiel', beziehung: 'kind', tel: '+49 30 1234567' });
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: (p && (p.id || p)) }]);
  // Nicht auf der Karte: Voroperationen (IPS-Abschnitt „History of Procedures“) und Kontaktangaben der Person selbst.
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'AUSSERHALB-OPERATION', year: '2008' });
  for (const [feld, wert] of [['email', 'ausserhalb-mail@example.org'], ['phone', '+49 30 0000000'], ['street', 'AUSSERHALB-STRASSE 1']]) {
    try { V.sektorFeldSetzen('identity', feld, wert); } catch (_) { /* Feld gibt es in dieser Fassung nicht: dann kann es auch nicht hinaus */ }
  }
  return k;
}
// A call by name (_formatFunction) counts as a call of the function behind it, also where a call is forbidden.
const funktionsKoerper = (name) => require('../tools/lib/format-code.js').resolveFormatCalls(_koerperRoh(name), KERN);
const _koerperRoh = (name) => {
  const a = KERN.indexOf('\nfunction ' + name + '(');
  assert.ok(a >= 0, name + ' steht im Kern');
  let i = KERN.indexOf(') {', a) + 2, t = 0;   // nach der Parameterliste (ein Vorgabewert `= {}` zählt nicht)
  for (; i < KERN.length; i++) { if (KERN[i] === '{') t++; else if (KERN[i] === '}' && --t === 0) break; }
  return KERN.slice(a, i + 1);
};

test('[Notfall-Ausgabe·Weg] „Notfall herausgeben“ geht über den gemeinsamen Ausgang, mit PDF und QR', async () => {
  const k = await depot();
  assert.equal(typeof k.V.flowCardHandOut, 'function', 'es gibt die eine Notfall-Ausgabe');
  assert.match(funktionsKoerper('flowCardHandOut'), /_ausgabeWegWaehlen\(/, 'sie ruft den gemeinsamen Ausgang');
  k.V.flowCardHandOut();
  const m = k.document.getElementById('modal-inhalt').innerHTML;
  assert.ok(m.includes(k.V.escapeHTML(k.V.STRINGS.herunterladenKnopf)), 'Herunterladen (Maschinenformat)');
  assert.ok(m.includes(k.V.escapeHTML(k.V.STRINGS.antwortPdfKnopf)), 'Als PDF');
  assert.ok(m.includes(k.V.escapeHTML(k.V.STRINGS.antwortQrKnopf)), 'Als QR');
});

test('[Notfall-Ausgabe·(a)] die Datei trägt genau die Angaben der Karte, nichts darüber hinaus', async () => {
  const k = await depot();
  assert.equal(typeof k.V.notfallIpsBundle, 'function', 'das Maschinenformat der Notfall-Ausgabe');
  const ips = JSON.stringify(k.V.notfallIpsBundle(jetzt));
  assert.ok(ips.includes('Hollenbeck') && ips.includes('1980-02-03'), 'Name und Geburtsdatum (Karte) gehen mit');
  assert.ok(!ips.includes('AUSSERHALB-OPERATION'), 'Voroperationen stehen nicht auf der Karte und gehen nicht mit');
  for (const z of ['ausserhalb-mail@example.org', '+49 30 0000000', 'AUSSERHALB-STRASSE']) assert.ok(!ips.includes(z), z + ' steht nicht auf der Karte und geht nicht mit');
  // Die Datei kommt über den einen Eingang wieder herein: der Kern erkennt sie als FHIR.
  assert.ok(['fhir-ips', 'fhir-lab'].includes(k.V.importFormatErkennen(ips, 'health')), 'der Eingang erkennt die Notfall-Datei als FHIR');
  // Eine Quelle: die Auswahl sind die Zeilen der Karte, nicht eine zweite Liste.
  assert.match(funktionsKoerper('_releasedCardSummary'), /cardModel\(true\)/, 'die Feldauswahl sind die Zeilen der Karte');
});

// Ein Depot wie auf der Karte gewählt: Medikation abgeschaltet, Organspende auf der Vorgabe (aus), Schwangerschaft „nein“.
function kartenDepot(auswahl, schwanger) {
  const health = { bloodType: 'A+', medicationOngoing: [{ text: 'MEDIKAMENT-NICHT-AUF-DER-KARTE' }], emergencyContacts: [{ ref: 'm1' }] };
  if (schwanger !== undefined) health.pregnancy = schwanger;
  return {
    schemaVersion: 101,
    menschen: [{ id: 'm1', name: 'Karl Beispiel', tel: '0170 1112223' }],
    sektoren: {
      identity: { givenName: 'Lena', familyName: 'Beispiel', birthDate: '1990-03-14' },
      health,
      advanceCare: { provisionInstruments: [
        { id: 'p1', instrument: 'living-will', organDonation: 'ja', storageLocation: 'ABLAGE-BEIM-HAUSARZT', dateOfLastChange: '2025-06-01' }] },
    },
    notfallKarte: { auswahl: auswahl },
  };
}
const VORGABE_OHNE_MEDIKATION = { allergies: true, medication: false, conditions: true, bloodType: true, contacts: true, livingWill: true, organDonation: false };

test('[Notfall-Ausgabe·(a)·Schalter] was auf der Karte abgeschaltet ist, geht weder in die Datei noch in den Anhang', () => {
  const k = ladeKern();
  const V = k.V;
  V.setData(kartenDepot(VORGABE_OHNE_MEDIKATION));
  const aus = JSON.stringify(V.notfallIpsBundle(jetzt));
  assert.ok(!aus.includes('MEDIKAMENT-NICHT-AUF-DER-KARTE'), 'Medikation ist auf der Karte abgeschaltet');
  assert.ok(aus.includes('ABLAGE-BEIM-HAUSARZT'), 'der Ablageort steht auf der Karte und geht mit');
  assert.ok(!aus.includes('2025-06-01'), 'das ganze Instrument (Stand) steht nicht auf der Karte');
  assert.equal(V.cardModel().find((z) => /organDonation$/.test(z.feld)), undefined, 'Organspende ist auf der Vorgabe nicht auf der Karte');
  // Rot-Beweis im selben Depot: angeschaltet stehen beide auf der Karte und gehen mit.
  V.setData(kartenDepot(Object.assign({}, VORGABE_OHNE_MEDIKATION, { medication: true, organDonation: true })));
  const an = JSON.stringify(V.notfallIpsBundle(jetzt));
  const zeile = V.cardModel().find((z) => /organDonation$/.test(z.feld));
  assert.ok(zeile, 'angeschaltet steht die Organspende auf der Karte');
  assert.ok(an.includes('MEDIKAMENT-NICHT-AUF-DER-KARTE'), 'angeschaltet geht die Medikation mit');
  assert.ok(an.includes(zeile.ausgabeLabel || zeile.label), 'angeschaltet geht die Zeile Organspende mit');
  assert.ok(!aus.includes(zeile.ausgabeLabel || zeile.label), 'abgeschaltet geht die Zeile Organspende nicht mit');
});

test('[Notfall-Ausgabe·(a)·Patient] Geschlecht und Anschrift stehen nicht auf der Karte und gehen nicht mit, auch mit sensibel', () => {
  const k = ladeKern();
  const V = k.V;
  const d = kartenDepot(Object.assign({}, VORGABE_OHNE_MEDIKATION, { medication: true }));
  Object.assign(d.sektoren.identity, { gender: 'w', street: 'GEHEIM-STRASSE', houseNumber: '1', postalCode: '10115', city: 'GEHEIM-ORT',
    streetAddress: 'ALT-STRASSE 9', postcodeCity: '99999 ALT-ORT' });
  V.setData(d);
  const patient = V.notfallIpsBundle(jetzt).entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.equal(patient.gender, undefined, 'kein Geschlecht am Patienten');
  assert.equal(patient.address, undefined, 'keine Anschrift am Patienten');
  const text = JSON.stringify(V.notfallIpsBundle(jetzt));
  for (const z of ['GEHEIM-STRASSE', 'GEHEIM-ORT', 'ALT-STRASSE', 'ALT-ORT']) assert.ok(!text.includes(z), z + ' geht nicht mit');
  assert.ok(text.includes('MEDIKAMENT-NICHT-AUF-DER-KARTE'), 'die eingeschaltete Medikation geht mit (sensibel über die Karte)');
  // Rot-Beweis: dieselben Angaben stehen im vollen IPS mit sensibel — ohne den Anlass-Filter am Patienten gingen sie mit.
  const voll = V.fhirIpsBundle(jetzt, { sensibel: true });
  const vollPatient = voll.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.equal(vollPatient.gender, 'female', 'Rot-Beweis: das volle IPS trägt das Geschlecht');
  assert.ok(JSON.stringify(vollPatient.address || []).includes('GEHEIM-ORT'), 'Rot-Beweis: das volle IPS trägt die Anschrift');
});

/* ANLASS-AUSGABE-GIBT-NICHT-FREIGEGEBENES-MIT (HOCH, 30.11.2026, Spezifikation): am Kopf c1432b0c4 baute fhirIpsBundle den Patienten
   im Anlass-Fall ungefiltert — die Anschrift ging immer mit, das Geschlecht mit „sensibel“, obwohl keins von beiden im Anlass stand.
   Betroffen: die Anlass-Ausgabe (Datei, PDF-Anhang und „Link senden“ tragen dasselbe Bündel) und die Notfall-Ausgabe.
   Rot-Beweis: diese Probe am Kopf c1432b0c4 ist rot (GEHEIM-ORT und female im Bündel); mit dem Filter idAnlass an der Quelle grün. */
test('[Anlass-Ausgabe·Freigabe] Datei, PDF-Anhang und Link tragen am Patienten nur, was der Anlass zeigt', () => {
  const k = ladeKern();
  const V = k.V;
  V.setData({ schemaVersion: 101, menschen: [], sektoren: {
    identity: { givenName: 'Lena', familyName: 'Beispiel', birthDate: '1990-03-14', gender: 'w',
      street: 'GEHEIM-STRASSE', houseNumber: '1', postalCode: '10115', city: 'GEHEIM-ORT' },
    health: { bloodType: 'A+', medicationOngoing: [{ text: 'MEDIKAMENT-IM-ANLASS' }] } } });
  const anlassId = 'arzt';
  assert.equal(V.anlassAusgabeStandard(V.anlassDef(anlassId)), 'fhir-ips', 'Vorbedingung: der Anlass gibt FHIR IPS aus');
  for (const sensibel of [true, false]) {
    const a = V.anlassAusgaben(anlassId, { sensibel });
    const idFelder = new Set(a.datensatz.felder.filter((x) => x.bereich !== 'health').map((x) => x.feld));
    const bundle = V.fhirIpsBundle(null, { sensibel, anlass: a.datensatz });
    const patient = bundle.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
    if (!idFelder.has('gender')) assert.equal(patient.gender, undefined, 'sensibel=' + sensibel + ': kein Geschlecht, es steht nicht im Anlass');
    if (!['street', 'houseNumber', 'postalCode', 'city', 'streetAddress', 'postcodeCity'].some((x) => idFelder.has(x))) {
      assert.equal(patient.address, undefined, 'sensibel=' + sensibel + ': keine Anschrift, sie steht nicht im Anlass');
      assert.ok(!JSON.stringify(bundle).includes('GEHEIM-ORT'), 'sensibel=' + sensibel + ': die Anschrift steht nirgends im Bündel');
    }
    assert.deepEqual(patient.name, [{ family: 'Beispiel', given: ['Lena'] }], 'Name geht mit (IPS-Pflicht)');
  }
  // Datei, PDF-Anhang und Link: EIN Bündel. Die Probe oben deckt damit alle drei Wege der Anlass-Ausgabe.
  const koerper = funktionsKoerper('flowAnlassExport');
  assert.match(koerper, /const summary = formatAngaben\(standard\)\.exportDialog === true\s+\? _formatFunction\(standard \+ '\.baue@1'\)\(\{ sensibel: [^}]*anlass: a\.datensatz(, anker: [^}]*)? \}\)/, 'das Bündel kommt aus dem Schreiber der Kurzakte mit dem Anlass');
  assert.match(koerper, /new Blob\(\[JSON\.stringify\(summary \|\| a\.datensatz/, 'die Datei ist das Bündel');
  assert.match(koerper, /anhang = \{ inhalt: summary \|\| a\.datensatz/, 'der PDF-Anhang ist das Bündel (ohne Bündel der Datensatz)');
  assert.match(koerper, /_calledFormat\('keyedLink', 'from-file'\)\(blob,/, 'der Link trägt die Datei, also das Bündel');
});

/* ANLASS-AUSGABE-GIBT-NICHT-FREIGEGEBENES-MIT, gewöhnlicher IPS-Export (30.11.2026): was am Patienten hinausgeht, folgt der
   Freigabe. Am Kanon 83beebe80 und am Kopf c1432b0c4 ging eine von der Person zurückgenommene Anschrift ohne Opt-in mit (rot);
   mit dem Freigabe-Filter am Patienten in fhirIpsBundle grün. Mit Opt-in (sensibel) geht sie mit — die Entscheidung der Person. */
test('[IPS·Patient·Freigabe] eine zurückgenommene Anschrift geht im gewöhnlichen IPS-Export ohne Opt-in nicht mit', () => {
  const k = ladeKern();
  const V = k.V;
  V.setData({ schemaVersion: 101, menschen: [], sektoren: {
    identity: { givenName: 'Lena', familyName: 'Beispiel', birthDate: '1990-03-14',
      street: 'GEHEIM-STRASSE', houseNumber: '1', postalCode: '10115', city: 'GEHEIM-ORT' },
    health: { bloodType: 'A+' } } });
  const patientAus = (b) => b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.ok(JSON.stringify(patientAus(V.fhirIpsBundle(jetzt, { sensibel: false })).address || []).includes('GEHEIM-ORT'),
    'Vorbedingung: ohne Rücknahme geht die Anschrift mit');
  for (const f of ['street', 'houseNumber', 'postalCode', 'city']) V.sensibelFeldSetzen('identity', f, true);
  const ohne = V.fhirIpsBundle(jetzt, { sensibel: false });
  assert.equal(patientAus(ohne).address, undefined, 'zurückgenommen: keine Anschrift am Patienten');
  assert.ok(!JSON.stringify(ohne).includes('GEHEIM-ORT'), 'zurückgenommen: die Anschrift steht nirgends im Bündel');
  assert.deepEqual(patientAus(ohne).name, [{ family: 'Beispiel', given: ['Lena'] }], 'Name geht mit (IPS-Pflicht)');
  assert.ok(JSON.stringify(patientAus(V.fhirIpsBundle(jetzt, { sensibel: true })).address || []).includes('GEHEIM-ORT'),
    'mit Opt-in geht die Anschrift mit');
});

test('[Notfall-Ausgabe·(a)·nurWenn] Schwangerschaft „nein“ steht nicht auf der Karte und geht nicht mit', () => {
  const k = ladeKern();
  const V = k.V;
  const eintraege = (schwanger) => { V.setData(kartenDepot(VORGABE_OHNE_MEDIKATION, schwanger)); return V.notfallIpsBundle(jetzt).entry.length; };
  const ohne = eintraege(undefined);
  assert.equal(eintraege('nein'), ohne, '„nein“ legt nichts in die Datei');
  assert.ok(eintraege('ja') > ohne, 'Rot-Beweis: „ja“ steht auf der Karte und geht mit');
});

test('[Notfall-Ausgabe·Kontakte] die Kontakte gehen als Patient.contact, als vCard-Datei und im QR, aus einer Stelle', () => {
  const k = ladeKern();
  const V = k.V;
  V.setData(kartenDepot(VORGABE_OHNE_MEDIKATION));
  const patient = V.notfallIpsBundle(jetzt).entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.ok(Array.isArray(patient.contact) && patient.contact.length === 1, 'ein Notfallkontakt am Patienten');
  const c = patient.contact[0];
  assert.deepEqual(c.relationship[0].coding[0], { system: 'http://terminology.hl7.org/CodeSystem/v2-0131', code: 'C' }, 'Beziehung „Emergency Contact“');
  assert.equal(c.name.text, 'Karl Beispiel');
  assert.deepEqual(c.telecom, [{ system: 'phone', value: '0170 1112223' }]);
  // vCard-Datei: ein eigener Weg im Ausgang, Inhalt aus cardContactsQrText (derselbe Text wie im QR).
  V.flowCardHandOut();
  const m = k.document.getElementById('modal-inhalt').innerHTML;
  assert.ok(m.includes('ausgabe-nebenweg') && m.includes(V.escapeHTML(V.STRINGS.notfallKontakteVcardKnopf)), 'der Knopf „Kontakte als vCard“');
  assert.match(funktionsKoerper('flowCardHandOut'), /_cardWay\('contacts'\)[\s\S]*cardContactsFile\(\)[\s\S]*type: contacts\.mime/, 'die Datei bekommt den Medientyp aus dem Modul card');
  assert.equal(require('../tools/inhalt-module/card-inhalt-modul.json').eintraege.ways.contacts.mime, 'text/vcard', 'die Datei ist vCard 4.0, text/vcard');
  const datei = V.cardContactsFile();
  assert.match(datei, /^BEGIN:VCARD\r\nVERSION:4\.0\r\nFN:Karl Beispiel\r\nTEL;TYPE=voice:0170 1112223\r\nEND:VCARD\r\n$/, 'die Datei: vCard 4.0 (RFC 6350), Name und Nummer');
  assert.match(V.cardContactsQrText(), /VERSION:3\.0/, 'der QR bleibt vCard 3.0');
  for (const f of ['_releasedLists', 'cardContacts']) assert.match(funktionsKoerper(f), /_releasedPersons\(/, f + ' liest dieselbe Stelle');
  const vcardDatei = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'formats', 'vcard.js'), 'utf8');
  for (const n of ['writeEmergencyFile', 'writePeople']) {
    assert.match(vcardDatei.slice(vcardDatei.indexOf('function ' + n + '('), vcardDatei.indexOf('\n  }\n', vcardDatei.indexOf('function ' + n + '('))), /card4\(/, n + ' baut die Karte an derselben Stelle');
  }
  assert.match(funktionsKoerper('_releasedCardSummary'), /cardContacts\(\)/, 'Patient.contact liest dieselbe Stelle');
});

test('[Notfall-Ausgabe·Kontakte·Schalter] Kontakt auf der Karte abgeschaltet: kein Patient.contact, keine vCard-Datei, kein QR', () => {
  const k = ladeKern();
  const V = k.V;
  V.setData(kartenDepot(Object.assign({}, VORGABE_OHNE_MEDIKATION, { contacts: false })));
  const patient = V.notfallIpsBundle(jetzt).entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.equal(patient.contact, undefined, 'kein Kontakt am Patienten');
  assert.ok(!JSON.stringify(V.notfallIpsBundle(jetzt)).includes('0170 1112223'), 'die Nummer geht nirgends mit');
  assert.equal(V.cardContactsQrText(), '', 'keine vCard im QR');
  assert.equal(V.cardContactsFile(), '', 'keine vCard-Datei');
  V.flowCardHandOut();
  const m = k.document.getElementById('modal-inhalt').innerHTML;
  assert.ok(!m.includes('ausgabe-nebenweg'), 'kein Knopf „Kontakte als vCard“');
  assert.ok(!m.includes(V.escapeHTML(V.STRINGS.antwortQrKnopf)), 'kein QR');
});

test('[Notfall-Ausgabe·(a)] das PDF trägt dasselbe Notfall-IPS als Anhang', () => {
  const karte = funktionsKoerper('flowCardPdf');
  // The card module names the function; formats/fhir-ips.js carries it, and the kernel hands it the rows of the card (_releasedCardSummary).
  const named = require('../tools/inhalt-module/card-inhalt-modul.json').eintraege.ways.record.function;
  assert.equal(named, 'fhir-ips.emergency', 'der Name im Modul card führt zum Notfall-IPS');
  assert.match(karte, /const way = _cardWay\('record'\), (\w+) = _formatFunctionIf\(way\.function\)\([^;]*;[\s\S]*_pdfAnhangEinbetten\(\s*doc\s*,\s*JSON\.stringify\(\1\b/, 'die Karte bettet das Notfall-IPS ein (nicht das volle IPS)');
  assert.doesNotMatch(karte, /fhir-ips\.baue@1/, 'kein volles IPS an der Karte');
});

test('[Notfall-Ausgabe·(b)] der QR bleibt die vCard der Kontakte, keine medizinischen Angaben', async () => {
  const k = await depot();
  const ausgabe = funktionsKoerper('flowCardHandOut');
  assert.match(ausgabe, /cardContactsQrText\(/, 'der QR-Weg nimmt die vCard der Kontakte');
  assert.doesNotMatch(ausgabe.replace(/\/\/.*$/gm, ''), /qr[^;\n]*(fhir-ips|\bbundle\b)/i, 'kein IPS im QR');
});

test('[Notfall-Ausgabe·(c)] die IPS-Fassung kommt aus derselben Stelle wie das volle IPS', async () => {
  const k = await depot();
  const profile = (b) => [...new Set((b.entry || []).flatMap((e) => (e.resource && e.resource.meta && e.resource.meta.profile) || []))];
  // Verglichen mit dem vollen IPS gleicher Sensibilität: die Notfallkarte gibt ihre Zeilen als Gesundheitsangabe heraus (sensibel), das volle
  // IPS ohne Schalter nicht; Vitalwerte (Schema 111 über die Tabelle im Modul) stehen sonst nur in der Notfallfassung.
  const voll = profile(k.V.fhirIpsBundle(jetzt, { sensibel: true }));
  for (const p of profile(k.V.notfallIpsBundle(jetzt))) assert.ok(voll.includes(p), p + ' ist ein Profil des vollen IPS (eine Pinnung)');
  assert.match(funktionsKoerper('_releasedCardSummary'), /_releasedSummary\(/, 'freigegeben an derselben Stelle wie das volle IPS, kein zweiter Weg');
});

test('[Notfall-Ausgabe·Notfallblatt] das Blatt mit der Passwortzeile hat keinen Maschinenweg und keinen QR', () => {
  for (const name of ['handSheetHTML', 'openHandSheet', 'offerHandSheet']) {
    const k = funktionsKoerper(name);
    assert.doesNotMatch(k, /qrcode|IpsBundle|_ausgabeWegWaehlen|flowCardHandOut|_pdfAnhangEinbetten/, name + ': nur Druck, keine Daten hinaus');
  }
});

/* Ohne Rolle der Identität (ein Template, dessen Identität ankerNameFelder nicht trägt) lesen Werte und Rücknahme denselben Weg:
   der IPS-Export nimmt die Identität nur über die Rolle; fehlt sie, geht keine Identitätsangabe hinaus, auch keine zurückgenommene.
   Gestellt an einer Kern-Kopie, die die Rolle nicht kennt (BEREICH_ROLLEN_ERLAUBT ohne ankerNameFelder); der Export selbst bleibt unverändert. */
const ROLLE_ZEILE = "  'ankerNameFelder',        // string[] — Felder, die den Ankernamen speisen\n";
/* Die zwei Stellen, an denen Lesen, Prüfung und Ausgabe der Person an derselben Rolle hängen (_releasedSummaryPerson, _releasedPerson). */
const ROLLE_STELLEN = [
  ["area = bereichMitRolle('ankerNameFelder'), raw = (area && data && data.sektoren && data.sektoren[area]) || {}, occasion = _summaryOccasion(opt);", "area = bereichMitRolle('ankerNameFelder'), raw = (data && data.sektoren && data.sektoren.identity) || {}, occasion = _summaryOccasion(opt);"],
  ["kept = Object.assign({}, record), area = bereichMitRolle('ankerNameFelder');", "kept = Object.assign({}, record), area = 'identity';"],
];
function ohneIdentitaetsRolle(ersatz) {
  const os = require('node:os');
  let kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(ROLLE_ZEILE).length, 2, 'Vorbedingung: die Rolle steht genau einmal in der erlaubten Liste');
  kern = kern.replace(ROLLE_ZEILE, '');
  for (const [neu, alt] of ersatz || []) { assert.equal(kern.split(neu).length, 2, 'Vorbedingung: die Stelle steht genau einmal: ' + neu); kern = kern.replace(neu, alt); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ips-ohne-rolle-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern);
    const { V } = ladeKern({ htmlPfad: datei, backen: true });
    V.setData({ schemaVersion: 101, menschen: [], sektoren: {
      identity: { givenName: 'Lena', familyName: 'Beispiel', birthDate: '1990-03-14', street: 'GEHEIM-STRASSE', city: 'GEHEIM-ORT' },
      health: { bloodType: 'A+' } } });
    for (const f of ['street', 'city']) V.sensibelFeldSetzen('identity', f, true);
    return JSON.stringify(V.fhirIpsBundle(jetzt, { sensibel: false }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test('[IPS·Patient·ohne Rolle] fehlt der Identität die Rolle, geht keine zurückgenommene Angabe hinaus', () => {
  assert.ok(!ohneIdentitaetsRolle(null).includes('GEHEIM'), 'die zurückgenommene Anschrift steht nicht im Bündel');
});
test('[IPS·Patient·ohne Rolle·Rot-Beweis] mit Werten über die feste Kennung und Prüfung über die Rolle ginge sie hinaus', () => {
  assert.ok(ohneIdentitaetsRolle(ROLLE_STELLEN).includes('GEHEIM'), 'der frühere Weg gibt die zurückgenommene Anschrift aus');
});
