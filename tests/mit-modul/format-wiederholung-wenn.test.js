'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Wiederholungen und Bedingungen in der Ausgabe (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Fachschemas verlangen gleichnamige Geschwister (Telefon und E-Mail als zwei Elemente gleichen Namens), ein wiederholtes
   Element je Wert einer Liste, ein Attribut nur an einem Element mit Wert (`listVersionID` nur, wo ein Code steht) und ein
   Element nur bei einem bestimmten Code. Allgemeine Mittel dafür: die Stufe `name[n]` bzw. `name[*]` und `wenn: { pfad, gleich? }`.
   Gehalten wird:
   · `name[1]`, `name[2]` schreiben zwei gleichnamige Geschwister in der Folge der Zuordnung; fehlt der Wert der ersten, entfällt
     sie ganz (keine leere Wiederholung);
   · ein Listenwert an `name[*]` ergibt je Wert eine Wiederholung, ein fester Wert an `name[*]` steht in jeder;
   · `wenn` ohne `gleich` schreibt nur bei einem Wert am Pfad, mit `gleich` nur bei genau diesem; `[*]` im Pfad meint dieselbe
     Wiederholung (Rot-Beweis: ohne `wenn` steht das Attribut auch am leeren Element);
   · dieselbe Antrags-`id` an zwei Zielen mit derselben Frage: eine Frage, die Antwort an beiden Zielen; mit anderer Frage abgewiesen;
   · Kern und Schema nehmen die Formen an und weisen dieselben falschen ab.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));

function modul(zuordnung) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-wiederholung', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Wiederholung', wurzel: 'antrag',
    zuordnung: [{ feld: 'familyName', ziel: 'person.name' }].concat(zuordnung),
  };
}
async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  return V;
}
const bauen = (V, z, o) => {
  const kanal = V.formatModulZuExportKanal(modul(z));
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  return kanal.baue(Object.assign({ _antragGruende: [], _unabgebildet: [] }, o || {}));
};

test('[Format·Wiederholung] name[1] und name[2] sind gleichnamige Geschwister; eine Wiederholung ohne Wert entfällt', async () => {
  const V = await depot();
  const z = [
    { fest: 'email', ziel: 'kontakt[1].art', wenn: { pfad: 'kontakt[1].kennung' } },
    { feld: 'email', ziel: 'kontakt[1].kennung' },
    { fest: 'rufname', ziel: 'kontakt[2].art', wenn: { pfad: 'kontakt[2].kennung' } },
    { feld: 'givenName', ziel: 'kontakt[2].kennung' },
  ];
  const xml = bauen(V, z);
  assert.match(xml, /<\/person><kontakt><art>rufname<\/art><kennung>Erika<\/kennung><\/kontakt><\/antrag>/, 'nur die zweite, die erste ohne Wert entfällt');
  V.sektorFeldSetzen('identity', 'email', 'erika@probe.example');
  assert.match(bauen(V, z), /<kontakt><art>email<\/art><kennung>erika@probe\.example<\/kennung><\/kontakt><kontakt><art>rufname<\/art><kennung>Erika<\/kennung><\/kontakt>/);
});

test('[Format·Wiederholung·Stern] ein Listenwert an name[*] gibt je Wert eine Wiederholung, ein fester Wert steht in jeder', async () => {
  const V = await depot();
  const z = [
    { feld: 'givenName', alsListe: true, ziel: 'vorname[*].wert' },
    { fest: '1.0', ziel: 'vorname[*].@fassung' },
  ];
  const xml = bauen(V, z);
  assert.match(xml, /<vorname fassung="1\.0"><wert>Erika<\/wert><\/vorname>/);
});

test('[Format·wenn] listVersionID nur am Element mit Code; mit `gleich` nur bei genau diesem Code', async () => {
  const V = await depot();
  const z = [
    { fest: '2026-08-05', ziel: 'person.geschlecht.@listVersionID', wenn: { pfad: 'person.geschlecht.code' } },
    { antrag: { id: 'g', frage: 'Geschlecht', typ: 'auswahl', werte: { w: 'weiblich', m: 'männlich' } }, ziel: 'person.geschlecht.code' },
    { fest: '2026-12-01', ziel: 'person.datumDesAuszugs', wenn: { pfad: 'person.geschlecht.code', gleich: 'w' } },
  ];
  assert.doesNotMatch(bauen(V, z), /geschlecht|datumDesAuszugs/, 'ohne Antwort weder Attribut noch Datum');
  assert.match(bauen(V, z, { antrag: { g: 'w' } }), /<geschlecht listVersionID="2026-08-05"><code>w<\/code><\/geschlecht><datumDesAuszugs>2026-12-01<\/datumDesAuszugs>/);
  const m = bauen(V, z, { antrag: { g: 'm' } });
  assert.match(m, /<geschlecht listVersionID="2026-08-05"><code>m<\/code><\/geschlecht>/);
  assert.doesNotMatch(m, /datumDesAuszugs/, 'ein anderer Code: kein Datum');
});

test('[Format·wenn·Rot-Beweis] ohne `wenn` steht das Attribut auch am Element ohne Code', async () => {
  const V = await depot();
  const xml = bauen(V, [
    { fest: '2026-08-05', ziel: 'person.geschlecht.@listVersionID' },
    { antrag: { id: 'g', frage: 'Geschlecht', typ: 'auswahl', werte: { w: 'weiblich' } }, ziel: 'person.geschlecht.code' },
  ]);
  assert.match(xml, /<geschlecht listVersionID="2026-08-05"\/>|<geschlecht listVersionID="2026-08-05"><\/geschlecht>/);
});

test('[Format·Antrag·eine Antwort, zwei Ziele] dieselbe id mit derselben Frage wird einmal gefragt und an beiden Zielen geschrieben', async () => {
  const V = await depot();
  const frage = { id: 'ags', frage: 'Gemeindeschlüssel', typ: 'text', pflicht: true };
  const z = [{ antrag: frage, ziel: 'anschrift.ags' }, { antrag: Object.assign({}, frage), ziel: 'zustaendigkeit.ags' }];
  const kanal = V.formatModulZuExportKanal(modul(z));
  assert.deepEqual(kanal.antragsfragen.map((f) => f.id), ['ags'], 'eine Frage');
  const o = { _antragGruende: [] };
  assert.equal(kanal.baue(o), null);
  assert.deepEqual(o._antragGruende, [{ antrag: 'ags', grund: 'antrag-fehlt' }], 'ein Grund, nicht zwei');
  assert.match(kanal.baue({ antrag: { ags: '11000000' } }), /<anschrift><ags>11000000<\/ags><\/anschrift><zustaendigkeit><ags>11000000<\/ags><\/zustaendigkeit>/);
  const anders = modul([{ antrag: frage, ziel: 'anschrift.ags' }, { antrag: Object.assign({}, frage, { frage: 'Andere Frage' }), ziel: 'zustaendigkeit.ags' }]);
  assert.equal(V.formatModulPruefen(anders).gueltig, false, 'dieselbe id mit anderer Frage');
});

test('[Format·Wiederholung·Schema] Kern und Schema nehmen Stufen mit Index und `wenn` an und weisen dieselben falschen Formen ab', async () => {
  const V = await depot();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  const gut = modul([{ fest: 'a', ziel: 'k[2].wert', wenn: { pfad: 'person.name', gleich: 'Muster' } }, { fest: 'b', ziel: ['k[*]', '@x'], wenn: { pfad: 'k[*].wert' } }]);
  assert.ok(pruefe(gut), JSON.stringify(pruefe.errors));
  const p = V.formatModulPruefen(gut);
  assert.equal(p.gueltig, true);
  assert.equal(p.kanal.zuordnung.length, 3);
  for (const z of [{ fest: 'a', ziel: 'k[0].wert' }, { fest: 'a', ziel: 'k[100].wert' }, { fest: 'a', ziel: 'k[x].wert' },
    { fest: 'a', ziel: 'k.wert', wenn: { pfad: 'k[*].wert' } }, { fest: 'a', ziel: 'k.wert', wenn: { gleich: 'x' } },
    { fest: 'a', ziel: 'k.wert', wenn: { pfad: 'k', gleich: { x: 1 } } }, { fest: 'a', ziel: 'k.wert', wenn: { pfad: 'k', mehr: 1 } }]) {
    const m = modul([z]);
    const kern = V.formatModulPruefen(m);
    assert.equal(kern.gueltig && kern.kanal.zuordnung.length === 2, false, 'Kern: ' + JSON.stringify(z));
    // Das Schema prüft die Form; `wenn` mit `[*]` ohne `[*]` im Ziel (Bindung) prüft nur der Kern.
    if (!(z.wenn && z.wenn.pfad === 'k[*].wert')) assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(z));
  }
});
