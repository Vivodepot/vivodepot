'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ════════════════════════════════════════════════════════════════════════
   vcard@4 und ical@1 als Schreibarten für Formatmodule, und die Listenzuordnung (05.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Gehalten wird:
   · Listenzuordnung { liste, zeile: { name: unterfeld }, ziel }: in der Ausgabe je Zeile ein Objekt unter `ziel`, beim Einlesen
     je Objekt eine neue Zeile — hinter denselben Toren wie ein Einzelfeld (sichtbar, sensibel, nurKennungen, Wahrheits-Filter).
   · vcard@4: die Einzelfelder ergeben eine Karte, jede Listenzeile eine weitere; FN ist Pflicht, eine Karte ohne FN wird benannt.
   · ical@1: je Datum ein ganztägiges VEVENT; Einzelfeld nur mit `teil: 'datum'`, Listenzeile mit `dtstart` auf ein Datumsfeld.
   · Beide bauen ihre Datei an derselben Stelle wie die eingebauten Exporte (`card4` in formats/vcard.js, `calendar` in formats/icalendar.js).
   · Beim Andocken abgewiesen: Eigenschaften, die keine sind, Listen ohne FN oder ohne Datum, Umschlag, unbekanntes Unterfeld,
     `__proto__` als Name, eine Liste in csv@1.
   ROT-BEWEIS: je Tor eine Zeile, die ohne das Tor in der Datei stünde (Gegenprobe ohne die Bedingung zeigt sie); die Abweisungen.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const FAELLE = [
  { authority: 'Finanzamt Mitte', contactPerson: 'Frau Beispiel', fileReferenceNumber: '12/345', deadline: '2027-03-01', opposingParty: 'Gegner GmbH' },
  { authority: 'Bürgeramt', contactPerson: 'Herr Muster; Abt. 2', deadline: '2027-04-15' },
  { authority: 'Ohne Ansprechperson', deadline: '2027' },
];
const VCARD_MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'kontakte-probe', richtung: 'export',
  sektor: 'administration', label: 'Kontakte Probe', schreiber: 'vcard@4',
  zuordnung: [{ liste: 'ongoingAdministrativeCases', ziel: 'kontakte', zeile: { fn: 'contactPerson', org: 'authority', note: 'fileReferenceNumber' } }] };
const ICAL_MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'fristen-probe', richtung: 'export',
  sektor: 'administration', label: 'Fristen Probe', schreiber: 'ical@1',
  zuordnung: [{ liste: 'ongoingAdministrativeCases', ziel: 'fristen', zeile: { dtstart: 'deadline', summary: 'authority' } }] };
const JSON_MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'vorsorge-liste-probe', richtung: 'export',
  sektor: 'advanceCare', label: 'Liste Probe',
  zuordnung: [{ liste: 'provisionInstruments', ziel: 'urkunden', zeile: { art: 'instrument', strasse: 'storageStreet', ort: 'storageLocation' } }] };

async function kern(module, sektoren) {
  const { V } = ladeKern();
  await V.depotAnlegen('vcard4-ical1-pw-2026');
  const d = V.getData();
  for (const [s, w] of Object.entries(sektoren || {})) d.sektoren[s] = Object.assign({}, d.sektoren[s], w);
  d.formatModule = (Array.isArray(d.formatModule) ? d.formatModule : []).concat(module);
  V.setData(d);
  return V;
}
const fest = (text) => String(text).replace(/DTSTAMP:[0-9TZ]+/g, 'DTSTAMP:X');

test('[vcard@4] je Listenzeile eine Karte, ORG und NOTE, maskiertes Semikolon; Zeile ohne FN benannt', async () => {
  const V = await kern([VCARD_MODUL], { administration: { ongoingAdministrativeCases: FAELLE } });
  const k = V.exportFormatFuerId('kontakte-probe');
  assert.ok(k, 'Kanal entsteht');
  assert.equal(k.mime, 'text/vcard');
  assert.equal(k.endung, 'vcf');
  const opt = { _unabgebildet: [] };
  assert.equal(k.baue(opt), [
    'BEGIN:VCARD', 'VERSION:4.0', 'FN:Frau Beispiel', 'ORG:Finanzamt Mitte', 'NOTE:12/345', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:4.0', 'FN:Herr Muster\\; Abt. 2', 'ORG:Bürgeramt', 'END:VCARD', ''].join('\r\n'));
  assert.deepEqual(opt._unabgebildet, [{ ziel: 'kontakte', grund: 'vcard-ohne-fn' }]);
  const zurueck = V.FORMAT_LESER['vcard@4'].lies(k.baue({}));
  assert.equal(zurueck.karte[1].fn, 'Herr Muster; Abt. 2', 'der eigene Leser liest die Datei zurück');
  assert.equal(zurueck.karte[0].org, 'Finanzamt Mitte');
});

test('[vcard@4] Einzelfelder ergeben eine eigene Karte vor den Listenkarten', async () => {
  const m = Object.assign({}, VCARD_MODUL, { format: 'kontakte-mit-mir', zuordnung: [
    { bereich: 'identity', feld: 'familyName', ziel: 'fn' }, { bereich: 'identity', feld: 'givenName', ziel: 'n.given' },
  ].concat(VCARD_MODUL.zuordnung) });
  const V = await kern([m], { identity: { familyName: 'Beispiel', givenName: 'Walter' }, administration: { ongoingAdministrativeCases: FAELLE.slice(0, 1) } });
  const text = V.exportFormatFuerId('kontakte-mit-mir').baue({});
  assert.equal(text.split('BEGIN:VCARD').length - 1, 2);
  assert.ok(text.startsWith('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Beispiel\r\nN:;Walter;;;\r\nEND:VCARD\r\n'), text);
});

test('[ical@1] je Datum ein ganztägiges VEVENT, SUMMARY aus der Zeile; Teildatum benannt statt geraten', async () => {
  const V = await kern([ICAL_MODUL], { administration: { ongoingAdministrativeCases: FAELLE } });
  const k = V.exportFormatFuerId('fristen-probe');
  assert.equal(k.mime, 'text/calendar');
  assert.equal(k.endung, 'ics');
  const opt = { _unabgebildet: [] };
  const text = fest(k.baue(opt));
  assert.match(text, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:-\/\/[^\r]+\/\/Termine\/\/[A-Z]+\r\nCALSCALE:GREGORIAN\r\n/);
  assert.match(text, /BEGIN:VEVENT\r\nUID:fristen-probe-fristen-1@[^\r]+\r\nDTSTAMP:X\r\nDTSTART;VALUE=DATE:20270301\r\nSUMMARY:Finanzamt Mitte\r\nEND:VEVENT/);
  assert.match(text, /UID:fristen-probe-fristen-2@[^\r]+\r\nDTSTAMP:X\r\nDTSTART;VALUE=DATE:20270415\r\nSUMMARY:Bürgeramt\r\n/);
  assert.equal(text.split('BEGIN:VEVENT').length - 1, 2);
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.deepEqual(opt._unabgebildet, [{ ziel: 'fristen', grund: 'ical-ohne-datum' }]);
  const zurueck = V.FORMAT_LESER['ical@1'].lies(text);
  assert.deepEqual(zurueck.termin.map((t) => t.dtstart), ['2027-03-01', '2027-04-15'], 'der eigene Leser liest die Datei zurück');
});

test('[ical@1] Einzelfeld mit teil datum: SUMMARY ist die Beschriftung des Felds', async () => {
  const m = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'ausweis-frist', richtung: 'export', sektor: 'identity',
    label: 'Ausweis', schreiber: 'ical@1', zuordnung: [{ feld: 'birthDate', teil: 'datum', ziel: 'geburt' }] };
  const V = await kern([m], { identity: { birthDate: '1950-06-07' } });
  const text = V.exportFormatFuerId('ausweis-frist').baue({});
  assert.match(text, /DTSTART;VALUE=DATE:19500607\r\nSUMMARY:[^\r]+\r\n/);
  assert.ok(!/SUMMARY:geburt\r/.test(text), 'die Beschriftung, nicht die Kennung des Ziels');
});

test('[Listenzuordnung·Tor sichtbar·Rot-Beweis] ein verborgenes Unterfeld geht nicht hinaus, ein sichtbares schon', async () => {
  const V = await kern([JSON_MODUL], { advanceCare: { provisionInstruments: [
    { instrument: 'living-will', storageStreet: 'Verborgene Str. 1', storageLocation: 'Schrank' },
    { instrument: 'enduring-power-of-attorney', storageStreet: 'Sichtbare Str. 2', storageLocation: 'Tresor' }] } });
  // Mit Zustimmung (`sensibel`): beide Unterfelder sind sensibel; hier zählt allein das Tor `sichtbarWenn` je Zeile.
  const o = JSON.parse(V.exportFormatFuerId('vorsorge-liste-probe').baue({ sensibel: true }));
  assert.equal(o.urkunden.length, 2);
  assert.equal(o.urkunden[0].strasse, undefined, 'storageStreet ist bei living-will verborgen');
  assert.equal(o.urkunden[0].ort, 'Schrank');
  assert.equal(o.urkunden[1].strasse, 'Sichtbare Str. 2', 'Gegenprobe: dasselbe Unterfeld, sichtbar');
});

test('[Listenzuordnung·Tor sensibel·Rot-Beweis] ein sensibles Unterfeld nur mit Zustimmung; eine zurückgenommene Liste gar nicht', async () => {
  const m = Object.assign({}, VCARD_MODUL, { format: 'gegner-probe', schreiber: 'json@1',
    zuordnung: [{ liste: 'ongoingAdministrativeCases', ziel: 'faelle', zeile: { stelle: 'authority', gegner: 'opposingParty' } }] });
  const V = await kern([m], { administration: { ongoingAdministrativeCases: FAELLE.slice(0, 1) } });
  const k = V.exportFormatFuerId('gegner-probe');
  assert.equal(JSON.parse(k.baue({})).faelle[0].gegner, undefined, 'ohne Zustimmung nicht');
  assert.equal(JSON.parse(k.baue({ sensibel: true })).faelle[0].gegner, 'Gegner GmbH', 'Gegenprobe: mit Zustimmung');
  V.sensibelFeldSetzen('administration', 'ongoingAdministrativeCases', true);
  assert.equal(JSON.parse(k.baue({})).faelle, undefined, 'die Person hat die ganze Liste zurückgenommen');
});

test('[Listenzuordnung·Tor nurKennungen·Rot-Beweis] nur die freigegebene Liste geht in eine Antwort', async () => {
  const V = await kern([VCARD_MODUL], { administration: { ongoingAdministrativeCases: FAELLE.slice(0, 1) } });
  const k = V.exportFormatFuerId('kontakte-probe');
  assert.equal(k.baue({ nurKennungen: new Set(['administration.anderesFeld']) }), '');
  assert.match(k.baue({ nurKennungen: new Set(['administration.ongoingAdministrativeCases']) }), /FN:Frau Beispiel/, 'Gegenprobe: freigegeben');
});

test('[Listenzuordnung·Tor Wahrheits-Filter·Rot-Beweis] eine Liste aus einem geprüften Nachweis geht nicht in eine Selbstauskunft', async () => {
  const V = await kern([VCARD_MODUL], { administration: { ongoingAdministrativeCases: FAELLE.slice(0, 1) } });
  const k = V.exportFormatFuerId('kontakte-probe');
  assert.match(k.baue({}), /FN:Frau Beispiel/, 'Gegenprobe: ohne Stempel');
  const d = V.getData();
  d.urheberschaft = Object.assign({}, d.urheberschaft, { administration: { ongoingAdministrativeCases: [{ verifiziert: true }] } });
  V.setData(d);
  const opt = { _zurueck: [] };
  assert.equal(k.baue(opt), '');
  assert.deepEqual(opt._zurueck, [{ feld: 'ongoingAdministrativeCases', ziel: 'kontakte' }]);
});

test('[Listenzuordnung·Tor Wahrheits-Filter·Überführungsmarke·Rot-Beweis] eine Marke nach dem geprüften Stempel gibt die Liste nicht frei', async () => {
  const V = await kern([VCARD_MODUL], { administration: { ongoingAdministrativeCases: FAELLE.slice(0, 1) } });
  const d = V.getData();
  // Eine Überführung hängt an die Kette eine Marke ohne eintragId an; sie ist kein Stempel einer Angabe.
  d.urheberschaft = Object.assign({}, d.urheberschaft, { administration: { ongoingAdministrativeCases: [
    { verifiziert: true }, { ueberfuehrung: 'kontakt-teilen', unterfeld: 'contactPerson' }] } });
  V.setData(d);
  const opt = { _zurueck: [] };
  assert.equal(V.exportFormatFuerId('kontakte-probe').baue(opt), '', 'die im Ganzen geprüfte Liste bleibt zurück');
  assert.deepEqual(opt._zurueck, [{ feld: 'ongoingAdministrativeCases', ziel: 'kontakte' }]);
});

test('[Listenzuordnung·Tor Wahrheits-Filter je Zeile·Rot-Beweis] eine geprüfte Zeile bleibt draußen, auch wenn nach ihr eine eigene kam', async () => {
  const V = await kern([VCARD_MODUL], { administration: { ongoingAdministrativeCases: [
    Object.assign({ id: 'zeile-geprueft' }, FAELLE[0]), Object.assign({ id: 'zeile-eigen' }, FAELLE[1])] } });
  const d = V.getData();
  d.urheberschaft = Object.assign({}, d.urheberschaft, { administration: { ongoingAdministrativeCases: [
    { eintragId: 'zeile-geprueft', verifiziert: true }, { eintragId: 'zeile-eigen' }] } });
  V.setData(d);
  const opt = { _zurueck: [] };
  const text = V.exportFormatFuerId('kontakte-probe').baue(opt);
  assert.ok(!/Frau Beispiel/.test(text), 'die Zeile aus dem geprüften Nachweis geht nicht in die Selbstauskunft');
  assert.match(text, /FN:Herr Muster/, 'die eigene Zeile danach geht hinaus');
  assert.deepEqual(opt._zurueck, [{ feld: 'ongoingAdministrativeCases', ziel: 'kontakte', eintragId: 'zeile-geprueft' }]);
});

test('[Listenzuordnung·Einlesen] eine vCard-Datei wird je Karte eine neue Zeile, ohne den Bestand zu ersetzen', async () => {
  const ein = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'kontakte-ein', richtung: 'import', sektor: 'administration',
    label: 'Kontakte ein', leser: 'vcard@4', zuordnung: [{ liste: 'ongoingAdministrativeCases', ziel: 'karte', zeile: { fn: 'contactPerson', org: 'authority' } }] };
  const V = await kern([ein], { administration: { ongoingAdministrativeCases: [{ authority: 'Bestand' }] } });
  V.akteurSelbstErklaeren('Testerin');
  const datei = 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Erika Muster\r\nORG:Amt A\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:4.0\r\nFN:Max Probe\r\nEND:VCARD\r\n';
  const plan = V.importPlan('kontakte-ein', datei);
  assert.equal(plan.ungueltig, false);
  assert.deepEqual(plan.listen.map((l) => [l.feldId, l.anzahl]), [['ongoingAdministrativeCases', 2]]);
  V.importAnwenden(plan);
  const zeilen = V.getData().sektoren.administration.ongoingAdministrativeCases;
  assert.equal(zeilen.length, 3);
  assert.equal(zeilen[0].authority, 'Bestand');
  assert.deepEqual(zeilen.slice(1).map((r) => [r.contactPerson, r.authority]), [['Erika Muster', 'Amt A'], ['Max Probe', undefined]]);
});

test('[Abweisung·Rot-Beweis] was die Schreibarten und die Listenzuordnung nicht tragen, weist das Andocken ab', () => {
  const { V } = ladeKern();
  for (const m of [VCARD_MODUL, ICAL_MODUL, JSON_MODUL]) assert.equal(V.formatModulPruefen(m).gueltig, true, 'Positivkontrolle ' + m.format + ': ' + V.formatModulPruefen(m).grund);
  const mitZeile = (basis, zeile) => Object.assign({}, basis, { zuordnung: [Object.assign({}, basis.zuordnung[0], { zeile })] });
  const faelle = [
    ['vcard: keine Eigenschaft', mitZeile(VCARD_MODUL, { fn: 'contactPerson', geburtstag: 'start' }), 'schreiber-vcard-eigenschaft'],
    ['vcard: Liste ohne FN', mitZeile(VCARD_MODUL, { org: 'authority' }), 'schreiber-vcard-ohne-fn'],
    ['vcard: Einzelziel keine Eigenschaft', Object.assign({}, VCARD_MODUL, { zuordnung: [{ feld: 'givenName', bereich: 'identity', ziel: 'vorname' }] }), 'schreiber-vcard-eigenschaft'],
    ['vcard: Umschlag', Object.assign({}, VCARD_MODUL, { quelle: 'kontakte' }), 'schreiber-vcard-umschlag'],
    ['ical: dtstart auf Text', mitZeile(ICAL_MODUL, { dtstart: 'authority' }), 'schreiber-ical-ohne-datum'],
    ['ical: Einzelfeld ohne teil datum', Object.assign({}, ICAL_MODUL, { zuordnung: [{ feld: 'birthDate', bereich: 'identity', ziel: 'geburt' }] }), 'schreiber-ical-ohne-datum'],
    ['csv: Liste', Object.assign({}, VCARD_MODUL, { schreiber: 'csv@1', zuordnung: [{ liste: 'ongoingAdministrativeCases', ziel: 'k', zeile: { a: 'authority' } }] }), 'schreiber-csv-liste'],
    ['Liste: unbekanntes Unterfeld', mitZeile(JSON_MODUL, { art: 'gibtEsNicht' }), 'zuordnung-leer'],
    ['Liste: kein Listenfeld', Object.assign({}, JSON_MODUL, { zuordnung: [{ liste: 'familyName', ziel: 'x', zeile: { a: 'b' } }] }), 'zuordnung-leer'],
    // `__proto__` weist schon die allgemeine Prüfung jedes Moduls ab, bevor die Listenzuordnung es sieht.
    ['Liste: __proto__ als Name', mitZeile(JSON_MODUL, JSON.parse('{"__proto__":"instrument"}')), 'kein-code-erlaubt'],
    ['Liste: verschachtelter Name', mitZeile(JSON_MODUL, { 'a.b': 'instrument' }), 'zuordnung-leer'],
  ];
  for (const [fall, m, grund] of faelle) {
    const g = V.formatModulPruefen(m);
    assert.equal(g.gueltig, false, fall);
    assert.equal(g.grund, grund, fall);
  }
  assert.equal(({}).instrument, undefined, 'kein Prototyp verändert');
});

test('[eine Stelle] die eingebauten Exporte bauen Karte und Kalender an derselben Stelle wie die Schreibarten', () => {
  const read = (name) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'formats', name + '.js'), 'utf8');
  const { V } = ladeKern();
  const write = (value) => V.FORMAT_SCHREIBER['vcard@4'].schreib(value, { unabgebildet: [] });
  assert.equal(write({ fn: 'A', tel: '1', email: 'a@b', n: { family: 'F', given: 'G' }, note: 'N' }),
    'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:A\r\nTEL;TYPE=voice:1\r\nEMAIL:a@b\r\nN:F;G;;;\r\nNOTE:N\r\nEND:VCARD\r\n');
  assert.equal(write({ tel: '1' }), '', 'ohne FN keine Karte');
  // vCard: every 4.0 card of a person or a module comes from the one function `card4`; the own identity has its own order of lines.
  const vcard = read('vcard');
  for (const name of ['writePeople', 'writeEmergencyFile', 'write']) {
    const i = vcard.indexOf('  function ' + name + '(');
    assert.match(vcard.slice(i, vcard.indexOf('\n  }\n', i)), /card4\(/, name);
  }
  // iCalendar: both writers of formats/icalendar.js use the one function `calendar`.
  const ics = read('icalendar');
  assert.equal(ics.split("'BEGIN:VCALENDAR'").length, 2, 'the calendar is built in one place');
  for (const name of ['writeDueDates', 'write']) {
    const i = ics.indexOf('  function ' + name + '(');
    assert.match(ics.slice(i, ics.indexOf('\n  }\n', i)), /return calendar\(/, name);
  }
});

/* K2: ein Bereich mit einem Formatmodul gibt nach der Auswahl auf allen drei Wegen aus — die Datei, das PDF des Bereichs (mit der Datei
   als Anhang) und den Link mit QR-Code. Kein eigener Weg: derselbe wie bei den eingebauten Formaten (`_herausgabeDreiWege`). */
test('[K2 · drei Wege] ein Formatmodul vcard@4 führt nach der Auswahl zu Datei, PDF und Link', async () => {
  const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen('vcard4-drei-wege-2026!');
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  const d = V.getData();
  d.sektoren.administration = Object.assign({}, d.sektoren.administration, { ongoingAdministrativeCases: FAELLE.slice(0, 1) });
  d.formatModule = (Array.isArray(d.formatModule) ? d.formatModule : []).concat([VCARD_MODUL]);
  V.setData(d);
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V.flowFormatExport('kontakte-probe');
  let wahl = null;
  for (let i = 0; i < 600 && !wahl; i++) {
    const letzte = modale[modale.length - 1];
    if (letzte && letzte.primaerLabel === V.STRINGS.herunterladenKnopf) wahl = letzte;
    // Nicht abwarten: die Übersicht löst erst auf, wenn der nächste Schritt („Was diese Datei enthält“ → Speichern) bestätigt ist.
    else if (letzte && !letzte._gedrueckt && typeof letzte.onPrimaer === 'function') { letzte._gedrueckt = true; Promise.resolve(letzte.onPrimaer(() => {})).catch(() => {}); }
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(wahl, 'die Wahl des Ausgabewegs öffnet sich');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ steht daneben');
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  assert.match(k.gefangen[0].name, /\.pdf$/);
  assert.ok((await k.bytes(0)).includes(Buffer.from('BEGIN:VCARD')) || (await k.bytes(0)).includes(Buffer.from('.vcf')), 'die Datei hängt am PDF');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben');
  assert.match(k.gefangen[1].name, /\.vcf$/);
});
