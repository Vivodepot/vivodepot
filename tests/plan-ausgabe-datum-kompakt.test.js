'use strict';
/* PLAN-AUSGABE W2b: DATUM, KOMPAKTE KENNUNG UND GESCHLECHT DER PERSON IN DER AUSGABE-VORLAGE (18.12.2026)
   Generische Stücke des Vorlagen-Motors. Zwei erfundene Format-Module mit denselben Filtern und anderen Mustern zeigen, dass der Kern
   kein Format kennt: das Muster, die Abbildung und der Ort stehen allein im Modul.
     [Plan·Datum]           `|datum:<name>` schreibt Tag und Zeitpunkt nach dem Muster aus `ausgabewerte.werte`; fehlende Teile 00
     [Plan·Datum·Einlass]   ein Muster, das das Modul nicht führt oder das andere Zeichen trägt, weist das Modul ab
     [Plan·Kompakt]         `|kompakt` schreibt eine uuid ohne Striche in Großbuchstaben; ein anderer Wert ergibt keinen Wert
     [Plan·Geschlecht]      `person.geschlecht` nur mit `sensibel`; die Abbildung macht das Modul über `tabelle`
     [Plan·Zweites Modul]   ein zweites, fremdes Modul mit anderen Mustern und anderer Abbildung liefert ein anderes Ergebnis
   Rot-Beweise: je Regel ein Modul oder ein Wert, der anders ausgehen muss. Personen und Werte sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { planProbeBasis } = require('./helfer/plan-probe-modul.js');

const kopie = (x) => JSON.parse(JSON.stringify(x));
const UUID_KOMPAKT = /^[0-9A-F]{32}$/;

// Modul A: das Probe-Plan-Modul mit Tag als JJJJMMTT, Zeitpunkt mit Sekunden, Kennung kompakt, Geschlecht als Großbuchstabe.
function modulA() {
  const m = planProbeBasis();
  m.ausgabewerte.werte = { tag: 'JJJJMMTT', zeit: 'JJJJ-MM-TTThh:mm:ss' };
  m.ausgabe.tabellen = { geschlecht: { w: 'W', m: 'M', d: 'D', x: 'X' } };
  m.ausgabe.vorlage.PL['@attr'] = { v: '7', u: '{{dokument.id|kompakt}}' };
  m.ausgabe.vorlage.PL.P = { '@attr': { g: '{{person.name.vorname}}', b: '{{person.geburtsdatum|datum:tag}}', s: '{{person.geschlecht|tabelle:geschlecht}}' } };
  m.ausgabe.vorlage.PL.Q = { '@attr': { z: '{{jetzt|datum:zeit}}' } };
  return m;
}
// Modul B: ein fremdes Format; Tag in deutscher Schreibung, Zeitpunkt nur auf die Minute, Geschlecht als Wort, die Kennung in einem Element.
function modulB() {
  return {
    modulTyp: 'format', format: 'probe-karte@2.0', moduleVersion: 1, richtung: 'export', label: 'Probe: Karte', sprache: 'de',
    mime: 'application/xml', endung: 'xml',
    ausgabewerte: { zeichensatz: 'utf-8', grenzen: {}, werte: { geb: 'TT.MM.JJJJ', stand: 'JJJJ/MM/TT hh:mm' } },
    ausgabe: {
      register: 'bereich', bereich: 'health',
      tabellen: { art: { w: 'weiblich', m: 'männlich' } },
      vorlage: { Karte: { Kennung: '{{dokument.id|kompakt}}', Geboren: '{{person.geburtsdatum|datum:geb}}', Art: '{{person.geschlecht|tabelle:art}}', Stand: '{{jetzt|datum:stand}}', E: [{ '@je': 'felder.medicationOngoing', '@als': 'e', N: '{{e.text}}' }] } },
    },
  };
}

async function lauf(modul, opt, person) {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  const p = Object.assign({ givenName: 'Erika', familyName: 'Probe', birthDate: '1950-03-07', gender: 'w' }, person || {});
  for (const f of Object.keys(p)) if (p[f] != null) k.V.sektorFeldSetzen('identity', f, p[f]);
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Eins', dosis: '1-0-0' }]);
  const g = k.V.formatModulPruefen(modul);
  assert.equal(g.gueltig, true, 'Probe-Modul gültig: ' + g.grund);
  const gruende = [];
  const aus = k.V.bereichAusgabe(g.kanal, Object.assign({ sensibel: true, _ausgabeGruende: gruende, jetzt: new Date(2026, 11, 18, 9, 5, 7) }, opt || {}));
  return { V: k.V, aus, gruende };
}

test('[Plan·Datum] Tag und Zeitpunkt nach dem Muster des Moduls', async () => {
  const { aus } = await lauf(modulA());
  assert.equal(aus.PL.P['@b'], '19500307');
  assert.equal(aus.PL.Q['@z'], '2026-12-18T09:05:07', 'Ortszeit, Sekunden ohne Bruchteil');
});

test('[Plan·Datum] ein unvollständiger Tag bekommt 00; ein Wert ohne Datumsform entfällt', async () => {
  const { V } = await lauf(modulA());
  assert.equal(V._vorlageDatumSchreiben('1950', 'JJJJMMTT'), '19500000');
  assert.equal(V._vorlageDatumSchreiben('1950-03', 'JJJJMMTT'), '19500300');
  assert.equal(V._vorlageDatumSchreiben('07.03.1950', 'JJJJMMTT'), undefined, 'Rot-Beweis: nur ISO wird gelesen');
  assert.equal(V._vorlageDatumSchreiben('2026-12-18T25:99', 'JJJJMMTT'), undefined, 'ungültiger Zeitpunkt');
});

test('[Plan·Datum·Einlass] fehlendes oder fremdes Muster weist das Modul ab', () => {
  const { V } = ladeKern();
  assert.equal(V.formatModulPruefen(modulA()).gueltig, true, 'Gegenprobe');
  for (const [fall, aend] of [
    ['Muster fehlt', (m) => { delete m.ausgabewerte.werte.tag; }],
    ['Muster mit Platzhalter', (m) => { m.ausgabewerte.werte.tag = 'JJJJ{{x}}'; }],
    ['Muster mit Buchstaben', (m) => { m.ausgabewerte.werte.tag = 'JJJJ Jahr'; }],
    ['Muster ist eine Zahl', (m) => { m.ausgabewerte.werte.tag = 19500307; }],
    ['Muster zu lang', (m) => { m.ausgabewerte.werte.tag = 'JJJJ'.repeat(11); }],
  ]) {
    const m = modulA();
    aend(m);
    const g = V.formatModulPruefen(m);
    assert.equal(g.gueltig, false, fall);
    assert.equal(g.grund, 'ausgabe-datum', fall);
  }
});

test('[Plan·Kompakt] die Kennung des Dokuments ohne Striche in Großbuchstaben; anderes ergibt nichts', async () => {
  const { V, aus } = await lauf(modulA());
  assert.match(aus.PL['@u'], UUID_KOMPAKT);
  const f = V._vorlageFilter('|kompakt');
  assert.equal(V._vorlageFormFiltern('0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', f, null), '0A1B2C3D4E5F4A6B8C7D9E0F1A2B3C4D');
  assert.equal(V._vorlageFormFiltern('keine-kennung', f, null), undefined, 'Rot-Beweis: nur die Form einer uuid');
  assert.equal(V._vorlageFilter('|kompakt|kompakt'), null, 'doppelt');
});

test('[Plan·Geschlecht] nur mit sensibel; die Abbildung macht das Modul; ohne Eintrag entfällt der Wert', async () => {
  const mit = await lauf(modulA());
  assert.equal(mit.aus.PL.P['@s'], 'W');
  // Die Tore der Person selbst (dieselben wie für Name und Geburtsdatum): ohne `sensibel` und ohne Einzelfreigabe kein Geschlecht.
  const V = mit.V;
  assert.equal(V._ausgabePerson({ sensibel: true }).geschlecht, 'w');
  assert.equal(V._ausgabePerson({}).geschlecht, undefined, 'Rot-Beweis: ohne sensibel kein Geschlecht');
  assert.equal(V._ausgabePerson({}).name.vorname, 'Erika', 'der Name bleibt');
  assert.equal(V._ausgabePerson({ sensibel: true, nurKennungen: new Set(['identity.givenName']) }).geschlecht, undefined, 'Einzelfreigabe ohne das Geschlecht');
  assert.equal(V._ausgabePerson({ sensibel: true, nurKennungen: new Set(['identity.gender']) }).geschlecht, 'w', 'mit Freigabe');
  const k = await lauf(modulA(), null, { gender: 'k' });
  assert.equal(k.aus.PL.P['@s'], undefined, 'ein Wert ohne Eintrag in der Tabelle des Moduls entfällt');
});

test('[Plan·Zweites Modul] dieselben Filter, anderes Modul, anderes Ergebnis', async () => {
  const { aus } = await lauf(modulB());
  assert.match(aus.Karte.Kennung, UUID_KOMPAKT);
  assert.equal(aus.Karte.Geboren, '07.03.1950');
  assert.equal(aus.Karte.Art, 'weiblich');
  assert.equal(aus.Karte.Stand, '2026/12/18 09:05');
  const a = await lauf(modulA());
  assert.notEqual(a.aus.PL.P['@b'], aus.Karte.Geboren, 'Rot-Beweis: das Muster kommt aus dem Modul');
  // Die neuen Stücke des Kerns tragen kein Muster und kein Wort eines Formats.
  const quelle = [a.V._vorlageFilter, a.V._vorlageFormFiltern, a.V._vorlageDatumSchreiben].map(String).join('\n');
  for (const fremd of ['TT.MM', 'JJJJMMTT', 'JJJJ-MM-TTT', 'weiblich', "'W'", "'M'"]) assert.equal(quelle.includes(fremd), false, 'kein Muster und kein Wort im Kern: ' + fremd);
});
