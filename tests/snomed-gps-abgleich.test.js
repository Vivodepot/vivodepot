'use strict';
/* ════════════════════════════════════════════════════════════════════════
   tools/snomed-gps-abgleich.js gegen seine erfundene Fixture (26.09.2026)
   ────────────────────────────────────────────────────────────────────────
   Ohne --gps läuft das Werkzeug gegen tests/fixtures/snomed-gps-abgleich/ —
   so fährt die Suite es, ohne den Release (der nicht ins Repo kommt). Dazu:
   jede freigegebene Kennung im Repo trägt `gps: { release, aktiv: true }`.
   ROT-BEWEIS: eine inaktive, eine fehlende Kennung, ein abweichender Begriff,
   ein fehlendes gps-Feld; ein unlesbarer Release endet mit 2, nie grün.
   CODELISTE (--liste, 02.12.2026): quellBegriff je Kennung gleich dem US Preferred Term; --schreiben übernimmt ihn,
   die eigene Anzeige bleibt, bei fehlender oder inaktiver Kennung wird nichts geschrieben. ROT-BEWEIS: anderer
   Begriff, inaktiv, fehlend; ein Abgleich gegen den FSN statt des Preferred Term fällt auf.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { releaseTabelle, releaseAusName, abgleich, listeAbgleich, listeSchreiben, main } = require('../tools/snomed-gps-abgleich.js');

const REPO = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures', 'snomed-gps-abgleich');
const GPS = path.join(FIX, 'SnomedINTL_GPSRelease_PRODUCTION_20990101T120000Z.txt');
const tabelle = releaseTabelle(fs.readFileSync(GPS, 'utf8'));
const gpsFeld = { release: '20990101', aktiv: true };
// Eine erfundene Kennung, die im Fixture-Release fehlt — zur Laufzeit gefügt (sonst fände der SNOMED-Erkenner sie hier).
const FEHLT = String(1000000000 + 9);

test('[SNOMED·GPS-Abgleich] ohne Argument grün gegen die Fixture', () => {
  assert.equal(releaseAusName(path.basename(GPS)), '20990101');
  const leise = console.log; console.log = () => {};
  try { assert.equal(main([]), 0); } finally { console.log = leise; }
});

test('[SNOMED·GPS-Abgleich] jede freigegebene Kennung im Repo nennt ihren GPS-Release und ist dort aktiv', () => {
  const frei = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'snomed-freigabe.json'), 'utf8')).freigegeben;
  // Seit U2-ADR-446: genau der gepinnte Release (tools/standards-artefakte.json), nicht irgendeiner.
  const pin = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'standards-artefakte.json'), 'utf8')).find((a) => a.id.startsWith('snomed-gps-')).version;
  const ohne = Object.entries(frei).filter(([, e]) => !e.gps || e.gps.aktiv !== true || e.gps.release !== pin).map(([id]) => id);
  assert.deepEqual(ohne, []);
});

test('[SNOMED·GPS-Abgleich·Rot-Beweis] inaktiv, fehlend, anderer Begriff, ohne gps-Feld — und unlesbar endet mit 2', () => {
  const freigabe = { freigegeben: {
    1000000001: { begriff: 'Erfundenes Konzept A', gps: gpsFeld },
    1000000002: { begriff: 'Anderer Begriff', gps: gpsFeld },
    1000000003: { begriff: 'Erfundenes Konzept C', gps: gpsFeld },
    [FEHLT]: { begriff: 'Gibt es nicht', gps: gpsFeld },
  } };
  freigabe.freigegeben['1000000001'] = { begriff: 'Erfundenes Konzept A' };
  const { befund } = abgleich({ freigabe, offen: null, tabelle, release: '20990101' });
  assert.ok(befund.some((b) => b.startsWith('1000000001: Feld gps')), befund.join('\n'));
  assert.ok(befund.some((b) => b.startsWith('1000000002: begriff')), befund.join('\n'));
  assert.ok(befund.some((b) => b === '1000000003: im GPS 20990101 INAKTIV'), befund.join('\n'));
  assert.ok(befund.some((b) => b === FEHLT + ': nicht im GPS 20990101'), befund.join('\n'));
  const leise = console.error; console.error = () => {};
  try { assert.equal(main(['--gps', path.join(FIX, 'gibt-es-nicht_20990101T120000Z.txt')]), 2); } finally { console.error = leise; }
});

test('[SNOMED·GPS-Abgleich·FSN] mit begriffArt fsn gilt der FSN — und nur er (Profile, die den FSN fixieren, U2-ADR-471)', () => {
  const frei = (begriff) => ({ freigegeben: { 1000000001: { begriff, begriffArt: 'fsn', gps: gpsFeld } } });
  assert.deepEqual(abgleich({ freigabe: frei('Erfundenes Konzept A (finding)'), offen: null, tabelle, release: '20990101' }).befund, []);
  const { befund } = abgleich({ freigabe: frei('Erfundenes Konzept A'), offen: null, tabelle, release: '20990101' });
  assert.deepEqual(befund, ['1000000001: begriff „Erfundenes Konzept A" ist nicht der FSN „Erfundenes Konzept A (finding)"']);
});

/* Codeliste (--liste). */
const LISTE = JSON.parse(fs.readFileSync(path.join(FIX, 'codeliste.json'), 'utf8'));
const listeMit = (daten) => ({ ...LISTE, daten: daten.map((e) => ({ ...e })) });

test('[SNOMED·GPS-Abgleich·Liste] ohne Argument grün gegen die Fixture, jede Kennung aktiv, quellBegriff = Preferred Term', () => {
  const leise = console.log; console.log = () => {};
  try { assert.equal(main(['--liste']), 0); } finally { console.log = leise; }
  assert.deepEqual(listeAbgleich({ liste: LISTE, tabelle, release: '20990101' }).befund, []);
});

test('[SNOMED·GPS-Abgleich·Liste·Schreiben] übernimmt den Preferred Term, die eigene Anzeige bleibt; bei Lücke nichts', () => {
  const liste = listeMit([{ code: '1000000002', quellBegriff: 'alt', anzeigeName: 'Eigene Anzeige B' }]);
  assert.deepEqual(listeSchreiben({ liste, tabelle }).daten, [{ code: '1000000002', quellBegriff: 'Erfundenes Konzept B', anzeigeName: 'Eigene Anzeige B' }]);
  const inaktiv = listeMit([{ code: '1000000003', quellBegriff: 'alt', anzeigeName: 'C' }]);
  assert.throws(() => listeSchreiben({ liste: inaktiv, tabelle }), /nicht geschrieben: 1000000003/);
  assert.equal(inaktiv.daten[0].quellBegriff, 'alt');
});

test('[SNOMED·GPS-Abgleich·Liste·Rot-Beweis] anderer Begriff, inaktiv, fehlend; der FSN statt des Preferred Term fällt auf', () => {
  const liste = listeMit([
    { code: '1000000001', quellBegriff: 'Erfundenes Konzept A (finding)', anzeigeName: 'A' },
    { code: '1000000003', quellBegriff: 'Erfundenes Konzept C', anzeigeName: 'C' },
    { code: FEHLT, quellBegriff: 'Gibt es nicht', anzeigeName: 'X' },
  ]);
  assert.deepEqual(listeAbgleich({ liste, tabelle, release: '20990101' }).befund, [
    '1000000001: quellBegriff „Erfundenes Konzept A (finding)" ist nicht der US Preferred Term „Erfundenes Konzept A"',
    '1000000003: im GPS 20990101 INAKTIV',
    FEHLT + ': nicht im GPS 20990101',
  ]);
});
