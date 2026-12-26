'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Test — „Sensibel ist eine Voreinstellung, keine Sperre"
   (11.08.2026), Zug 2: der Herausgabedialog kennt keine unerreichbare
   Gruppe mehr. `schemaFest` entfällt als eigene, nicht ankreuzbare Liste —
   die Felder stehen bei den Kandidaten, sichtbar und erreichbar, nie in
   einer stummen Sperr-Liste.

   NACHGEZOGEN 12.08.2026 („Die Herausgabe kommt ohne Kästchen aus"): bei
   GESETZTER sektorId ist der Dialog seither Opt-out statt Opt-in (ADR-024-Nachtrag) — kein
   Kästchen, kein `export-schema-badge` mehr. Die TRAGENDE Zusage von Zug 2 bleibt trotzdem
   wahr, nur die Mechanik wechselt: ein schema-sensibles Feld steht sichtbar, mit Namen, in der
   „Nicht mitgeschickt"-Box (nicht in einer stummen, unerreichbaren Liste) — und bleibt über
   den Rückhalte-Weg („Doch mitgeben") erreichbar. `sektorId:null` (Gesamt-PDF/JSON) bleibt
   unverändert Opt-in mit Kästchen und Badge — dort testet weiterhin die alte Mechanik.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

async function offenesDepotMitSchemaSensiblemFeld() {
  const { V } = ladeKern();
  await V.depotAnlegen('sicherung-2026');
  V.akteurSelbstErklaeren('Tester');
  let ziel = null;
  for (const s of V.SEKTOREN) {
    for (const sek of (s.sektionen || [])) {
      for (const f of (sek.felder || [])) {
        if (f.sensibel === true && f.typ === 'text') { ziel = { sektorId: s.id, feldId: f.id, label: f.label }; break; }
      }
      if (ziel) break;
    }
    if (ziel) break;
  }
  if (!ziel) throw new Error('kein schema-sensibles Textfeld gefunden — Vorbedingung nicht erfüllt');
  V.sektorFeldSetzen(ziel.sektorId, ziel.feldId, 'Testwert');
  return { V, ziel };
}

test('[Sensibel-Freigabe·Zug2] ein schema-sensibles Feld steht sichtbar mit Namen in „Nicht mitgeschickt", nicht in einer stummen Sperr-Liste', async () => {
  const { V, ziel } = await offenesDepotMitSchemaSensiblemFeld();
  let gesehenesModal = null;
  const echtesModal = V.ui.modal;
  V.ui.modal = (opt) => { gesehenesModal = opt; return () => {}; };
  try {
    V.flowExportUebersicht({ sektorId: ziel.sektorId, titel: 'Test', aufFortfahren: () => {} });
  } finally {
    V.ui.modal = echtesModal;
  }
  assert.ok(gesehenesModal, 'Modal wurde aufgerufen');
  const html = gesehenesModal.koerperHTML;
  assert.ok(html.includes(ziel.label), 'das schema-sensible Feld wird BEIM NAMEN genannt, nicht stillschweigend versteckt');
  assert.ok(html.includes('export-nicht-box'), 'es steht in der „Nicht mitgeschickt"-Box, sichtbar erklärt');
  assert.equal(html.includes('export-schemafest'), false, 'die alte, nicht-ankreuzbare Sperr-Liste entfällt');
  assert.equal(html.includes('grundsätzlich außen vor'), false, 'die falsche Ansage steht nicht mehr im Dialog');
});

test('[Sensibel-Freigabe·Zug2] das schema-sensible Feld steht mit Namen unter „Nicht exportiert“, ohne Zusatz (Wortlaut 23.12.2026)', async () => {
  const { V, ziel } = await offenesDepotMitSchemaSensiblemFeld();
  let gesehenesModal = null;
  const echtesModal = V.ui.modal;
  V.ui.modal = (opt) => { gesehenesModal = opt; return () => {}; };
  try {
    V.flowExportUebersicht({ sektorId: ziel.sektorId, titel: 'Test', aufFortfahren: () => {} });
  } finally {
    V.ui.modal = echtesModal;
  }
  const kasten = (gesehenesModal.koerperHTML.match(/<div class="export-nicht-box"[\s\S]*?<\/div>/) || [''])[0];
  assert.ok(kasten.includes('<b>Nicht exportiert</b>') && kasten.includes(ziel.label + '.</p>'), kasten);
  assert.doesNotMatch(kasten, / \.|besonders geschützt/);
});

test('[Sensibel-Freigabe·Zug2] Opt-out bei gesetzter sektorId (ADR-024-Nachtrag 12.08.2026): ein schema-sensibles Feld startet ZURÜCKGEHALTEN, nicht in der Geht-mit-Liste', async () => {
  const { V, ziel } = await offenesDepotMitSchemaSensiblemFeld();
  let gesehenesModal = null;
  const echtesModal = V.ui.modal;
  V.ui.modal = (opt) => { gesehenesModal = opt; return () => {}; };
  try {
    V.flowExportUebersicht({ sektorId: ziel.sektorId, titel: 'Test', aufFortfahren: () => {} });
  } finally {
    V.ui.modal = echtesModal;
  }
  const html = gesehenesModal.koerperHTML;
  assert.ok(!new RegExp('<li[^>]*data-feld="' + ziel.feldId + '"').test(html),
    'startet NICHT in der Geht-mit-Liste — dieselbe Datensparsamkeit wie zuvor, nur die Richtung ist Opt-out statt Opt-in (s. ADR-024-Nachtrag)');
});

test('[Sensibel-Freigabe·Zug2] echter Rundlauf: wird das schema-sensible Feld angekreuzt, landet es im Export — sonst nicht', async () => {
  const { V, ziel } = await offenesDepotMitSchemaSensiblemFeld();
  const kandidat = { sektor: ziel.sektorId, feld: ziel.feldId, label: ziel.label };

  // Die ephemere Markierung gilt NUR während aufFortfahren läuft — der Export-Modell-Aufbau
  // muss darum INNERHALB des Callbacks passieren, nicht danach (exportAuswahlEphemerAnwenden
  // stellt die persistente Markierung im finally-Block sofort wieder her).
  let werteOhne = '', werteMit = '';
  await V.exportAuswahlEphemerAnwenden([kandidat], new Set(), (opt) => {
    const modell = V.vollDepotModell(opt);
    werteOhne = JSON.stringify(modell.bereiche.find((b) => b.id === ziel.sektorId));
  });
  assert.equal(werteOhne.includes('Testwert'), false, 'ohne Ankreuzen bleibt der Wert draußen');

  await V.exportAuswahlEphemerAnwenden([kandidat], new Set([ziel.sektorId + '/' + ziel.feldId]), (opt) => {
    const modell = V.vollDepotModell(opt);
    werteMit = JSON.stringify(modell.bereiche.find((b) => b.id === ziel.sektorId));
  });
  assert.ok(werteMit.includes('Testwert'), 'angekreuzt: der Wert landet im Export');

  // Ephemer: nach beiden Aufrufen ist die persistente Markierung wieder wie zuvor (leer).
  assert.deepEqual(V.getData().sensibelFelder, {}, 'die Auswahl persistiert nicht — jeder Export beginnt bei null');
});

/* 24.12.2026: a release covers the content that the person saw when giving it. With a new sensitive entry the note is sensitive again; the person can
   release it anew, and nothing takes that back. Without a sensitive entry, or without a note that is written, the release stays. */
const NOTE_WISH = { nachname: 'Probe', palliativ_wunsch: 'sensibler Wunsch' };
const uebernehmen = (V, alt) => V.importAnwenden(V.importPlan('vivodepot-beta', JSON.stringify(alt)), {});
async function noteReleaseViolations(options) {
  const { V } = ladeKern(options || {}), found = [];
  const check = (holds, what) => { if (!holds) found.push(what); };
  await V.depotAnlegen('altbestand-probe-2026!');
  V.akteurSelbstErklaeren('Probe');
  V.sensibelFeldSetzen('identity', 'furtherDetails', false);
  uebernehmen(V, NOTE_WISH);
  check(V.getData().sektoren.identity.furtherDetails.includes('sensibler Wunsch'), 'the entry stands in the note');
  check(V.feldSensibelMarkiert('identity', 'furtherDetails') === true, 'the note is sensitive again');
  check(!JSON.stringify(V.vollExportJSON({})).includes('sensibler Wunsch'), 'the entry does not go out');
  V.sensibelFeldSetzen('identity', 'furtherDetails', false);
  const again = V.depotNormalisieren(JSON.parse(JSON.stringify(V.getData())));
  check(again.sensibelFelder.identity.furtherDetails === false, 'the new release still stands after opening');
  uebernehmen(V, NOTE_WISH);
  check(V.getData().sensibelFelder.identity.furtherDetails === false, 'the same note once more does not take it back');
  return found;
}
test('[Sensibel-Freigabe·Notiz] eine freigegebene Notiz ist nach der Übernahme einer sensiblen Angabe wieder sensibel, bis die Person sie neu freigibt', async () => {
  assert.deepEqual(await noteReleaseViolations(), []);
});
test('[Sensibel-Freigabe·Notiz·Rot-Beweis] bliebe eine frühere Freigabe bestehen, ginge die neue Angabe hinaus', async () => {
  const text = ladeKern().html;
  const now = 'feldSensibelUeberschreibung(n.sektorId, n.feldId) !== true;';
  assert.equal(text.split(now).length, 2, 'Vorbedingung: die Stelle steht genau einmal im Kern');
  const fs = require('node:fs'), path = require('node:path');
  const folder = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'note-release-'));
  try {
    const file = path.join(folder, 'vivodepot.html');
    fs.writeFileSync(file, text.replace(now, () => now.replace('!== true', '=== undefined')));
    assert.deepEqual(await noteReleaseViolations({ htmlPfad: file }), ['the note is sensitive again', 'the entry does not go out']);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

module.exports = {
  PROBEN: [
    { fuer: '[Sensibel-Freigabe·Notiz] eine freigegebene Notiz ist nach der Übernahme einer sensiblen Angabe wieder sensibel, bis die Person sie neu freigibt', diskriminante: noteReleaseViolations },
  ],
};
