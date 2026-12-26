'use strict';
/* Drei Fehler der Weitergabe (22.12.2026, HOCH), je Klasse über alle Wege gemessen:
   1. FORMAT-GIBT-NICHT-ANGEBOTENES-MIT: das FIM-Format trägt Angaben anderer Bereiche (Name, Anschrift, Telefon); die Übersicht vor dem
      Export bot sie nicht an, sie gingen auch ohne ein einziges Häkchen hinaus.
   2. DASEINS-ANGABE-IM-PDF-BENANNT: eine Angabe, deren Dasein schon ihr Inhalt ist (Schwangerschaft: nur „ja“), stand nicht freigegeben
      mit ihrem Namen im PDF des Bereichs.
   3. KODIERUNGS-FACH-NENNT-ZURUECKGEHALTENES: `codes` nennt jedes je ausgefüllte Feld und ging ganz in jeden Ausschnitt.
   Rot-Beweis: am Stand vor dem Fix fallen [FIM·…], [PDF·…] und [Kodierung·…], die Gegenproben bleiben grün. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const DASEIN = ['pregnancy', 'pregnancyEstimatedDueDate', 'wanderingRisk', 'wanderingRiskDetails'];
const EIGEN = { givenName: 'KANvorname', familyName: 'KANnachname', birthPlace: 'KANgeburtsort', telephone: 'KANtelefon',
  email: 'kan@example.org', street: 'KANstrasse', houseNumber: '17', postalCode: '99999', city: 'KANort' };

async function depot() {
  const { V } = ladeKern();
  await V.depotAnlegen('weitergabe-nur-gewaehltes-pw');
  V.akteurSelbstErklaeren('Tester');
  for (const [k, v] of Object.entries(EIGEN)) V.sektorFeldSetzen('identity', k, v);
  V.sektorFeldSetzen('administration', 'mainEmailAddress', 'amt@example.org');
  V.sektorFeldSetzen('housing', 'homeSize', '77');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  V.sektorFeldSetzen('health', 'insuranceNumber', 'KANversichert');
  V.sektorFeldSetzen('health', 'pregnancy', 'ja');
  V.sektorFeldSetzen('health', 'pregnancyEstimatedDueDate', '2027-03-04');
  V.sektorFeldSetzen('health', 'wanderingRisk', 'ja');
  V.sektorFeldSetzen('health', 'wanderingRiskDetails', 'KANumstand');
  return V;
}
const schluessel = (e) => e.sektor + '/' + e.feld;
const angebot = (V, sektor, format) => { const m = V.exportUebersichtModell(sektor, format); return m.enthalten.concat(m.zurueckgehalten); };
async function unterAuswahl(V, kandidaten, gewaehlt, bauen) {
  let r;
  await V.exportAuswahlEphemerAnwenden(kandidaten, new Set(gewaehlt), (o) => { r = bauen(o); });
  return r;
}
const FIM_FORMATE = ['fim-json', 'xoev-verwaltung'];
const kennungen = (dat) => dat.felder.map((x) => x.kennung);

for (const id of FIM_FORMATE) {
  const bau = (V) => (o) => V.EXPORT_FORMAT_BY_ID[id].baue(o);

  test('[FIM·' + id + '] ohne ein Häkchen trägt die Datei keine Angabe', async () => {
    const V = await depot();
    const dat = await unterAuswahl(V, angebot(V, 'administration', id), [], bau(V));
    assert.deepEqual(kennungen(dat), []);
  });

  test('[FIM·' + id + '·Angebot] was das Format aus anderen Bereichen trägt, steht in der Übersicht zur Wahl', async () => {
    const V = await depot();
    const an = new Set(angebot(V, 'administration', id).map((e) => e.sektor + '.' + e.feld));
    const fehlt = kennungen(bau(V)({ sensibel: true })).filter((k) => !an.has(k));
    assert.deepEqual(fehlt, []);
  });

  test('[FIM·' + id + '·gewählt] genau das Gewählte geht mit', async () => {
    const V = await depot();
    const dat = await unterAuswahl(V, angebot(V, 'administration', id), ['identity/familyName', 'administration/mainEmailAddress'], bau(V));
    assert.deepEqual([...new Set(kennungen(dat))].sort(), ['administration.mainEmailAddress', 'identity.familyName']);
  });

  test('[FIM·' + id + '·fremde Übersicht] eine Übersicht, die nur den Bereich zeigt (PDF mit eingebetteter Datei), gibt nichts Fremdes frei', async () => {
    const V = await depot();
    const kand = angebot(V, 'administration');
    assert.ok(kand.length && kand.every((e) => e.sektor === 'administration'));
    const dat = await unterAuswahl(V, kand, kand.map(schluessel), bau(V));
    assert.deepEqual(kennungen(dat).filter((k) => !k.startsWith('administration.')), []);
    assert.ok(kennungen(dat).includes('administration.mainEmailAddress'), 'Gegenprobe: das Gewählte geht mit');
  });

  test('[Gegenprobe·' + id + '] ohne Übersicht (Aufruf aus einem Modul) bleibt die Ausgabe, wie sie war', async () => {
    const V = await depot();
    const k = kennungen(bau(V)({}));
    for (const soll of ['identity.familyName', 'identity.birthPlace', 'identity.city', 'housing.homeSize']) assert.ok(k.includes(soll), soll);
  });
}

test('[FIM·Vorauswahl] eine Wahl aus dem Bereich öffnet die Übersicht des Formats, statt Name und Anschrift still wegzulassen', async () => {
  const V = await depot();
  const gesehen = [];
  V.ui.modal = (o) => { gesehen.push(String(o.koerperHTML || '')); };
  V.flowFormatExport('fim-json', undefined, { gewaehlt: new Set(['administration/mainEmailAddress']) });
  assert.equal(gesehen.length, 1, 'die Übersicht erscheint');
  assert.match(gesehen[0], /data-sektor="identity" data-feld="familyName"/);
  const an = (s, f) => new RegExp('data-sektor="' + s + '" data-feld="' + f + '" checked').test(gesehen[0]);
  assert.ok(an('administration', 'mainEmailAddress'), 'die Wahl aus dem Bereich gilt weiter');
  gesehen.length = 0;
  V.flowFormatExport('fim-json', undefined, { gewaehlt: new Set() });
  assert.match(gesehen[0], /data-sektor="administration" data-feld="mainEmailAddress">/, 'auch die Abwahl');
});

const satzZeilen = (V, m) => m.bereiche.flatMap((b) => b.sektionen).flatMap((s) => s.zeilen).filter((z) => z.wert === V.STRINGS.zurueckgehaltenVorhanden);
const WEGE = { Bereich: (V, o) => V.bereichVollModell('health', o), Gesamt: (V, o) => V.vollDepotModell(o) };
for (const [name, bau] of Object.entries(WEGE)) {
  test('[PDF·' + name + '] nicht freigegeben, nennt das Blatt keine Angabe, deren Dasein ihr Inhalt ist', async () => {
    const V = await depot();
    const felder = V.bereichFelder('health').filter((f) => DASEIN.includes(f.id));
    assert.equal(felder.length, DASEIN.length);
    const m = bau(V, {});
    const labels = m.bereiche.flatMap((b) => b.sektionen).flatMap((s) => s.zeilen).map((z) => z.label);
    assert.deepEqual(felder.map((f) => f.label).filter((l) => labels.includes(l)), []);
    const neutral = satzZeilen(V, m).filter((z) => z.label === V.STRINGS.exportNichtMitgeschicktLabel);
    assert.equal(neutral.length, 1, 'eine neutrale Zeile, gleich wie viele Angaben sie meint');
    const versichert = V.bereichFelder('health').find((f) => f.id === 'insuranceNumber').label;
    assert.ok(satzZeilen(V, m).some((z) => z.label === versichert), 'die übrigen Angaben stehen weiter mit Namen und Satz da');
  });
}

test('[PDF·nur Daseins-Angabe] ein Bereich, der nur sie trägt, gilt nicht als leer; ohne sie steht kein neutraler Satz', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('weitergabe-dasein-pw');
  V.akteurSelbstErklaeren('Tester');
  assert.equal(V.bereichVollModell('health', {}).bereiche[0].leer, true);
  V.sektorFeldSetzen('health', 'pregnancy', 'ja');
  const m = V.bereichVollModell('health', {});
  assert.equal(m.bereiche[0].leer, false);
  assert.deepEqual(satzZeilen(V, m).map((z) => z.label), [V.STRINGS.exportNichtMitgeschicktLabel]);
  const frei = V.bereichVollModell('health', { sensibel: true });
  assert.deepEqual(satzZeilen(V, frei), [], 'mit Freigabe steht die Angabe selbst da');
  assert.ok(JSON.stringify(frei).includes(V.bereichFelder('health').find((f) => f.id === 'pregnancy').label));
});

// Jeder Eintrag in `codes`, dessen Wert die Ausgabe nicht trägt, nennt etwas Zurückgehaltenes.
const ohneWert = (aus) => Object.keys(aus.codes || {}).flatMap((b) => Object.keys(aus.codes[b]).filter((f) => {
  const ort = b.startsWith('sit:') ? (aus.situationen || {})[b.slice(4)] : (aus.sektoren || {})[b];
  return !(ort && Object.prototype.hasOwnProperty.call(ort, f));
}).map((f) => b + '.' + f));

test('[Kodierung·Kreis] kein Baustein trägt eine Kodierung zu einer Angabe, die nicht mitgeht, auch nicht im QR-Zuschnitt und im Fach', async () => {
  const V = await depot();
  const d = V.getData();
  assert.ok('pregnancy' in d.codes.health, 'Vorbedingung: das Depot führt das Fach');
  const rot = [];
  for (const b of V.empfaengerBausteineAlle()) {
    for (const opt of [{}, { fuerFach: true }, { ohneMitschrift: true, ohneDateien: true }]) {
      const z = V.empfaengerZuschnittModell({ id: 'k', bausteine: [b.id] }, d, opt);
      for (const k of ohneWert(z)) rot.push(b.id + ' ' + JSON.stringify(opt) + ' ' + k);
    }
  }
  assert.deepEqual(rot, []);
});

test('[Kodierung·Kreis·Gegenprobe] eine gesetzte Kodierung reist mit der Angabe, die mitgeht', async () => {
  const V = await depot();
  const d = V.getData();
  d.codes.housing.homeSize = { system: 'x', code: 'y' };
  const b = V.empfaengerBausteineAlle().find((x) => x.bereich === 'housing');
  const z = V.empfaengerZuschnittModell({ id: 'k', bausteine: [b.id] }, d, {});
  assert.equal(z.sektoren.housing.homeSize, '77');
  assert.deepEqual(z.codes.housing.homeSize, { system: 'x', code: 'y' });
});

test('[Kodierung·Vollexport] ohne sensible Angaben nennt auch die JSON-Datei keine zurückgehaltene; mit ihnen bleibt sie vollständig', async () => {
  const V = await depot();
  const ohne = V.vollExportJSON({ sensibel: false }).depot;
  assert.ok(!('pregnancy' in ohne.sektoren.health));
  assert.deepEqual(ohneWert(ohne), []);
  assert.deepEqual(V.vollExportJSON({ sensibel: true }).depot.codes, V.getData().codes);
});
