'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Eine Auswahl im Antrag aus einer Codeliste des Rechtsraum-Moduls, mit Vorbelegung nur wo eindeutig
   (U2-ADR-465, U2-ADR-482, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Ein Fachstandard verlangt einen Schlüssel aus einer amtlichen Liste, die das Depot nicht als Code führt (etwa die
   Religionszugehörigkeit). Die Frage „Angaben für diesen Antrag“ zeigt dann die Liste aus dem Rechtsraum-Modul (`codeliste`), nie
   eine Liste aus dem Format-Modul. `vorbelegung` belegt nur vor, wo der Rohwert eindeutig einem Code entspricht; alles andere
   wählt die Person, und die Antwort bleibt ihre. Gehalten wird (mit der Liste der Staatsangehörigkeit als Stellvertreter):
   · die Auswahl trägt Code und amtliche Bezeichnung aus dem Rechtsraum-Modul, die Antwort steht am Ziel;
   · eine systemId, die das Rechtsraum-Modul nicht führt, gibt keine Frage (Rot-Beweis); ein Code außerhalb der Liste ist ungültig;
   · die Vorbelegung greift nur bei einem Rohwert aus `werte`, und bei einem sensiblen Feld nur mit Freigabe;
   · der Schritt zeigt die Vorbelegung gewählt;
   · Kern und Schema nehmen dieselben Formen an.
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
const LISTE = DE.codeListen[0];
const EINTRAG = LISTE.daten.find((e) => e.code === '121');

function modul(antragExtra) {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-antrag-codeliste', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Auswahl aus Liste', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { antrag: Object.assign({ id: 'liste', frage: 'Eintrag der Liste', typ: 'auswahl', codeliste: LISTE.systemId }, antragExtra || {}), ziel: 'person.eintrag.code' },
    ],
  };
}
const VORBELEGUNG = { feld: 'religiousAffiliation', bereich: 'personal', werte: { 'römisch-katholisch': '121', evangelisch: '000' } };
async function depot(religion) {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  if (religion) V.sektorFeldSetzen('personal', 'religiousAffiliation', religion);
  return V;
}

test('[Antrag·Codeliste] die Auswahl trägt Code und Bezeichnung aus dem Rechtsraum-Modul; die Antwort steht am Ziel', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  const f = kanal.antragsfragen[0];
  assert.equal(Object.keys(f.werte).length, LISTE.daten.length);
  assert.equal(f.werte['121'], EINTRAG.anzeigeName);
  assert.match(kanal.baue({ antrag: { liste: '121' }, _antragGruende: [] }), /<eintrag><code>121<\/code><\/eintrag>/);
  const o = { antrag: { liste: 'XYZ' }, _antragGruende: [] };
  assert.equal(kanal.baue(o), null);
  assert.deepEqual(o._antragGruende, [{ antrag: 'liste', grund: 'antrag-ungueltig' }], 'ein Code außerhalb der Liste');
});

test('[Antrag·Codeliste·Rot-Beweis] eine Liste, die das Rechtsraum-Modul nicht führt, gibt keine Frage', async () => {
  const V = await depot();
  const p = V.formatModulPruefen(modul({ codeliste: 'nicht-im-modul' }));
  assert.equal(p.gueltig && p.kanal.zuordnung.some((z) => z.antrag), false);
});

test('[Antrag·Vorbelegung] nur bei einem Rohwert aus `werte`, bei einem sensiblen Feld nur mit Freigabe; der Schritt zeigt sie gewählt', async () => {
  const rk = await depot('römisch-katholisch');
  const kanal = rk.formatModulZuExportKanal(modul({ vorbelegung: VORBELEGUNG }));
  assert.deepEqual(kanal.antragVorschlaege({ sensibel: true }), { liste: '121' });
  assert.deepEqual(kanal.antragVorschlaege({}), {}, 'ein sensibles Feld nur mit Freigabe');
  const anders = await depot('buddhistisch');
  assert.deepEqual(anders.formatModulZuExportKanal(modul({ vorbelegung: VORBELEGUNG })).antragVorschlaege({ sensibel: true }), {}, 'nicht eindeutig: die Person wählt');
  const modale = [];
  rk.ui.modal = (o) => { modale.push(o); return () => {}; };
  rk._formatAngabenSchritt(kanal, { sensibel: true }, () => {});
  assert.ok(modale.length, 'der Schritt öffnet sich');
  assert.match(modale[0].koerperHTML, /<option value="121" selected="">/);
  assert.doesNotMatch(modale[0].koerperHTML, /<option value="000" selected="">/);
});

test('[Antrag·Codeliste·Schema] Kern und Schema nehmen `codeliste` und `vorbelegung` an und weisen dieselben falschen Formen ab', async () => {
  const V = await depot();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  const gut = modul({ vorbelegung: VORBELEGUNG });
  assert.ok(pruefe(gut), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(gut).kanal.zuordnung.length, 2);
  for (const extra of [{ werte: { a: 'A' } }, { typ: 'text' }, { codeliste: 'Gross' }, { vorbelegung: { feld: 'religiousAffiliation', bereich: 'personal' } },
    { vorbelegung: Object.assign({}, VORBELEGUNG, { mehr: 1 }) }]) {
    const m = modul(extra);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify(extra));
    const p = V.formatModulPruefen(m);
    assert.equal(p.gueltig && p.kanal.zuordnung.some((z) => z.antrag), false, 'Kern: ' + JSON.stringify(extra));
  }
  // Ein Code der Vorbelegung, der nicht in der Liste steht, prüft nur der Kern (die Liste kennt das Schema nicht).
  const p = V.formatModulPruefen(modul({ vorbelegung: Object.assign({}, VORBELEGUNG, { werte: { evangelisch: 'XYZ' } }) }));
  assert.equal(p.gueltig && p.kanal.zuordnung.some((z) => z.antrag), false);
});
