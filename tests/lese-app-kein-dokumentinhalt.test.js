'use strict';
/* Die Lese-App trägt keinen Dokumentinhalt (12.12.2026). Dokumenttexte (`dok:<id>…`) kennt sie nur aus den Logikmodulen der geöffneten
   Datei (`logikModule`, `abWerkMitschrift.logikModul`); eine eingebaute Tabelle mit Kennungen und Wortlaut gibt es nicht mehr.
   Gemessen mit einem frei erfundenen Logikmodul, damit die Probe in jeder Fassung läuft. Rot-Beweis: eine Kopie der Lese-App ohne die
   Abfrage `_istLogikModulKennungLesen` verwirft den Text des Moduls als unbekannt.
   Schutz (12.12.2026): der Wortlaut eines Moduls der Mitschrift (ab Werk) setzt kein unbelegtes Sprachmodul, auch nicht, wenn ein eigenes
   Modul derselben id es überschattet. Rot-Beweis: ohne die Regel wird der Text angenommen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen } = require('./load-lesen.js');

const LESEN = path.join(__dirname, '..', 'vivodepot-lesen.html');
const ID = 'probe-erfundenes-dokument';
const KENNUNG = 'dok:' + ID + '#0.titel';
const MODUL = { modulTyp: 'logikModul', id: ID, titel: 'Erfundenes Dokument', sektor: 'identity', moduleVersion: 1, herkunft: 'probe',
  datenSchema: {}, abschnitte: [{ titel: 'Erster Abschnitt', bloecke: [] }] };
const SPRACHMODUL = { modulTyp: 'textsatz', sprache: 'en', moduleVersion: 1, anbieterId: 'probe', texte: { [KENNUNG]: 'First section' } };
const ABFRAGE = '  if (_istLogikModulKennungLesen(kennung)) return true;\n';

async function oeffnen(html, wo, vertrauen) {
  const { V, sandbox } = ladeLesen(html ? { html } : undefined);
  const modul = () => JSON.parse(JSON.stringify(MODUL));
  const obj = { schemaVersion: 83, menschen: [], urheberschaft: {}, mappe: [], feldDefinitionen: [], sensibelFelder: {},
    sektoren: { identity: { givenName: 'Hedwig', familyName: 'Muster' } }, textsprache: 'en',
    logikModule: (wo === 'eigen' || wo === 'beide') ? [modul()] : [],
    abWerkMitschrift: { logikModul: (wo === 'mitschrift' || wo === 'beide') ? [modul()] : [] } };
  V.setData(await V._depotUebernehmenGeprueft(obj));
  sandbox.__modul = SPRACHMODUL;
  const opt = vertrauen ? ', { schutzVertraut: true }' : '';
  const r = vm.runInContext('({ bekannt: _textsatzKennungBekannt(' + JSON.stringify(KENNUNG) + '), g: textsatzModulPruefen(__modul' + opt + ') })', sandbox);
  return { bekannt: r.bekannt, angenommen: !!(r.g && r.g.texte && r.g.texte[KENNUNG]), verworfen: (r.g && r.g.verworfene) || [] };
}

test('[Lese-App·kein Inhalt] die Lese-App trägt keinen eingebauten Dokumenttext', () => {
  const html = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(LESEN);
  const treffer = html.match(/^\s*"dok:[^"]+"\s*:\s*"/gm) || [];
  assert.equal(treffer.length, 0, 'eingebaute dok-Texte: ' + treffer.slice(0, 3).join(' | '));
});

test('[Lese-App·Dokumenttexte aus der Datei] ein Logikmodul der geöffneten Datei macht seine Kennungen übersetzbar, ohne Modul nicht', async () => {
  const mit = await oeffnen(null, 'mitschrift', true);
  assert.equal(mit.bekannt, true, 'Kennung des Moduls aus der Datei bekannt');
  assert.equal(mit.angenommen, true, 'der englische Text des Moduls wird aus dem mitgereisten Ab-Werk-Satz angenommen: ' + JSON.stringify(mit.verworfen));
  const ohne = await oeffnen(null, 'keins', true);
  assert.equal(ohne.bekannt, false, 'ohne das Modul in der Datei kennt die Lese-App die Kennung nicht');
  assert.equal(ohne.angenommen, false);
});

test('[Lese-App·Dokumenttexte aus der Datei·Rot-Beweis] ohne die Abfrage nach den Modulen der Datei bleibt der Text unbekannt', async () => {
  const html = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(LESEN);
  assert.equal(html.split(ABFRAGE).length - 1, 1, 'Abfrage genau einmal in _textsatzKennungBekannt');
  const r = await oeffnen(html.replace(ABFRAGE, ''), 'mitschrift', true);
  assert.equal(r.angenommen, false, 'Rot-Beweis: der Text wird verworfen');
  assert.ok(r.verworfen.some((v) => v.kennung === KENNUNG && v.grund === 'unbekannt'), JSON.stringify(r.verworfen));
});

const REGEL = '(SCHUTZ_SCHLUESSEL_LESEN.has(kennung) || _istAbWerkDokKennungLesen(kennung))';
test('[Schutz·Ab-Werk-Dokument] den Wortlaut eines Moduls der Mitschrift setzt kein unbelegtes Sprachmodul, auch nicht überschattet', async () => {
  for (const wo of ['mitschrift', 'beide']) {
    const r = await oeffnen(null, wo);
    assert.equal(r.angenommen, false, wo + ': unbelegtes Modul setzt den Ab-Werk-Text nicht');
    assert.ok(r.verworfen.some((v) => v.kennung === KENNUNG && v.grund === 'schutz'), wo + ': ' + JSON.stringify(r.verworfen));
  }
  assert.equal((await oeffnen(null, 'mitschrift', true)).angenommen, true, 'ein Ab-Werk-Sprachmodul setzt ihn');
});
test('[Schutz·Ab-Werk-Dokument·Rot-Beweis] ohne die Regel setzt das unbelegte Modul den Ab-Werk-Text', async () => {
  const html = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(LESEN);
  assert.equal(html.split(REGEL).length - 1, 1, 'Regel genau einmal in _istSchutzKennung');
  const r = await oeffnen(html.replace(REGEL, 'SCHUTZ_SCHLUESSEL_LESEN.has(kennung)'), 'mitschrift');
  assert.equal(r.angenommen, true, 'Rot-Beweis: ohne Regel angenommen ' + JSON.stringify(r.verworfen));
});
