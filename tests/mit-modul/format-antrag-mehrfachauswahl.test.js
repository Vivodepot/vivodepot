'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Eine Mehrfachauswahl im Antrag (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Manche Anträge fragen mehrere Codes aus einer Liste zugleich (etwa mehrere beantragte Klassen). `typ: "mehrfachauswahl"` nimmt
   eine Liste von Codes aus `werte` oder aus einer Codeliste des Rechtsraum-Moduls; an einem Ziel mit `[*]` steht je Code eine
   Wiederholung. Gehalten wird:
   · zwei Codes ergeben zwei Wiederholungen in der Folge der Antwort, ein doppelter Code eine;
   · ein Code außerhalb der Liste macht die ganze Antwort ungültig (Grund `antrag-ungueltig`), ein einzelner String ebenso;
   · Rot-Beweis: als `auswahl` nimmt dieselbe Frage nur einen Code an;
   · der Schritt „Angaben für diesen Antrag“ zeigt eine Auswahl mit mehreren Werten;
   · Kern und Schema verlangen `werte` oder `codeliste`, `vorbelegung` bleibt der einfachen Auswahl vorbehalten.
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const DE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'rechtsraum-de-modul.json'), 'utf8'));

function modul(antragExtra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-mehrfachauswahl', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Mehrfachauswahl', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { antrag: Object.assign({ id: 'klassen', frage: 'Beantragte Klassen', typ: 'mehrfachauswahl', werte: { A1: 'Klasse A1', B: 'Klasse B', BE: 'Klasse BE' } }, antragExtra || {}),
        ziel: 'klasse[*].code' },
    ],
  };
}
async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  return V;
}

test('[Antrag·Mehrfachauswahl] je Code eine Wiederholung in der Folge der Antwort; ein doppelter Code zählt einmal', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  assert.match(kanal.baue({ antrag: { klassen: ['B', 'A1'] }, _antragGruende: [] }), /<klasse><code>B<\/code><\/klasse><klasse><code>A1<\/code><\/klasse>/);
  const doppelt = kanal.baue({ antrag: { klassen: ['B', 'B'] }, _antragGruende: [] });
  assert.equal((doppelt.match(/<klasse>/g) || []).length, 1);
});

test('[Antrag·Mehrfachauswahl] ein Code außerhalb der Liste oder ein einzelner String macht die Antwort ungültig', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  for (const falsch of [['B', 'XYZ'], 'B', []]) {
    const o = { antrag: { klassen: falsch }, _antragGruende: [] };
    assert.equal(kanal.baue(o), null, JSON.stringify(falsch));
    assert.equal(o._antragGruende.length, 1, JSON.stringify(falsch));
  }
  const o = { antrag: { klassen: ['B', 'XYZ'] }, _antragGruende: [] };
  kanal.baue(o);
  assert.deepEqual(o._antragGruende, [{ antrag: 'klassen', grund: 'antrag-ungueltig' }]);
});

test('[Antrag·Mehrfachauswahl·Rot-Beweis] als `auswahl` nimmt dieselbe Frage nur einen Code an', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul({ typ: 'auswahl' }));
  const o = { antrag: { klassen: ['B', 'A1'] }, _antragGruende: [] };
  assert.equal(kanal.baue(o), null);
  // Ein einzelner Code an `[*]` gibt eine Wiederholung (ein Wert der Person geht nicht verloren, weil sonst keine da ist).
  assert.match(kanal.baue({ antrag: { klassen: 'B' }, _antragGruende: [] }), /<klasse><code>B<\/code><\/klasse><\/antrag>/);
});

test('[Antrag·Mehrfachauswahl·Oberfläche] der Schritt zeigt eine Auswahl mit mehreren Werten', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V._formatAngabenSchritt(kanal, {}, () => {});
  assert.ok(modale.length, 'der Schritt öffnet sich');
  assert.match(modale[0].koerperHTML, /<select data-format-angabe="0" multiple=""><option value="A1">Klasse A1<\/option>/);
});

test('[Antrag·Mehrfachauswahl·Schema] Kern und Schema verlangen `werte` oder `codeliste`; `vorbelegung` nur an der einfachen Auswahl', async () => {
  const V = await depot();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  const liste = DE.codeListen[0].systemId;
  for (const gut of [modul(), modul({ werte: undefined, codeliste: liste })]) {
    const m = JSON.parse(JSON.stringify(gut));
    assert.ok(pruefe(m), JSON.stringify(pruefe.errors));
    assert.ok(V.formatModulPruefen(m).kanal.zuordnung.some((z) => z.antrag), 'Kern: ' + JSON.stringify(m.zuordnung[1].antrag));
  }
  const vb = { feld: 'religiousAffiliation', bereich: 'personal', werte: { evangelisch: DE.codeListen[0].daten[0].code } };
  for (const extra of [{ werte: undefined }, { werte: {} }, { werte: undefined, codeliste: liste, vorbelegung: vb }]) {
    const m = JSON.parse(JSON.stringify(modul(extra)));
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(extra));
    const p = V.formatModulPruefen(m);
    assert.equal(p.gueltig && p.kanal.zuordnung.some((z) => z.antrag), false, 'Kern: ' + JSON.stringify(extra));
  }
});
