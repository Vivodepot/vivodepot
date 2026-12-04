'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Befund KBV-PKA-KLICKWEG-OHNE-DATEI (HOCH, 27.11.2026), geschlossen 28.11.2026.
   Über die Oberfläche entsteht beim KBV-PKA-Weg nie eine Datei: die Übersicht (Bereich Vorsorge) reicht ihre Wahl als Markierung der
   Felder weiter, nie als `sensibel: true`, und `kbvPkaVollmacht` verlangt `opt.sensibel`. Anhaken lässt sich die Freigabe dort nicht:
   die Versichertennummer liegt im Bereich Gesundheit, die Unterfelder des Ablageorts stehen nur als Vermerk da.
   Entscheidung „Freigabe mit Häkchen in Gruppen“ (17.11.2026): Häkchen heißt „geht mit“; sensible Angaben sind nie vorausgewählt.
   Fix (28.11.2026): die Übersicht des Wegs bietet über eine Kennungs-Liste (kbvPkaKennungen) auch Versichertennummer, Geschlecht und
   die Unterfelder des Ablageorts an; freigegeben ist der Weg, wenn diese Pflichtangaben angehakt sind (_kbvPkaPflichtFelder,
   _wegPflichtAngehakt wie bei ISiK). Diese Probe hält beide Richtungen:
     · ohne Häkchen an den sensiblen Angaben geht nichts Sensibles hinaus;
     · mit allen Häkchen kommt die Datei über den Klickweg heraus.
   Die Personen und Anschriften sind erfunden (tools/lib/ips-vorsorge-beispiel.js).
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const KVNR = kvnr('A', '12345678');

async function klickweg(auswahl) {
  const k = ladeMitAusgabe();
  const V = k.V;
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  // Angeboten wird, was die Übersicht des Wegs anbietet: die Kennungs-Liste des Wegs, nicht nur der Bereich Vorsorge.
  const m = V.exportUebersichtModell(null, undefined, V.kbvPkaKennungen());
  const angeboten = m.enthalten.concat(m.zurueckgehalten);
  await V.flowKbvPkaExport(undefined, { gewaehlt: new Set(angeboten.filter(auswahl).map((e) => e.sektor + '/' + e.feld)) });
  // Der Klickweg zeigt vor dem Speichern den Satz „nicht verschlüsselt“; bestätigt wird, wie die Person es täte.
  for (let i = 0; i < 100 && !modale.some((x) => /klartext-hinweis/.test(String(x.koerperHTML))); i++) await tick(10);
  const hinweis = modale.find((x) => /klartext-hinweis/.test(String(x.koerperHTML)));
  if (hinweis) hinweis.onPrimaer(() => {});
  // Über die Oberfläche öffnet danach je Bündel die Wahl Datei, PDF oder Link (tests/export-drei-wege-alle-formate.test.js); hier die Datei.
  const istWahl = (x) => x.primaerLabel === V.STRINGS.herunterladenKnopf;
  for (let i = 0; i < 100 && !modale.some(istWahl); i++) await tick(10);
  const wahl = modale.find(istWahl);
  if (wahl) wahl.onPrimaer(() => {});
  await warteAufDateien(k, 1, 3000);
  return { k, V, modale };
}

test('[KBV-PKA · Klickweg] ohne Häkchen an den sensiblen Angaben geht nichts Sensibles hinaus', async () => {
  const { k } = await klickweg((e) => !e.schemaSensibel && !e.nutzerMarkiert);
  for (let i = 0; i < k.gefangen.length; i++) {
    const text = (await k.bytes(i)).toString('latin1');
    assert.ok(!text.includes(KVNR) && !text.includes('Rennweg'), 'keine Versichertennummer und kein Ablageort in ' + k.gefangen[i].name);
  }
});

test('[KBV-PKA · Klickweg] mit allen Häkchen kommt die Datei über den Klickweg heraus', async () => {
    const { k } = await klickweg(() => true);
    assert.ok(k.gefangen.some((g) => /_KBV_PKA_Vorsorgevollmacht_.*\.json$/.test(g.name)), 'die Datei kommt heraus: ' + k.gefangen.map((g) => g.name).join(', '));
  });

// Rot-Beweis (vor dem Fix gemessen, Lauf vom 28.11.2026): mit der Übersicht des Bereichs Vorsorge allein blieben Versichertennummer und
// Ablageort unangeboten; mit allen dort angebotenen Häkchen entstand keine Datei. Diese Probe hält den Grund fest: der Bereich allein
// reicht nicht, die Pflichtangaben stehen nur in der Kennungs-Liste des Wegs.
test('[KBV-PKA · Klickweg · Rot-Beweis] die Pflichtangaben stehen nicht im Bereich Vorsorge, nur in der Kennungs-Liste des Wegs', () => {
  const k = ladeMitAusgabe();
  const V = k.V;
  const bereich = V.exportUebersichtModell('advanceCare');
  const schluessel = (m) => new Set(m.enthalten.concat(m.zurueckgehalten).map((e) => e.sektor + '/' + e.feld));
  return vorsorgeDepotAnlegen(V).then(() => {
    V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
    const nurBereich = schluessel(V.exportUebersichtModell('advanceCare'));
    const weg = schluessel(V.exportUebersichtModell(null, undefined, V.kbvPkaKennungen()));
    assert.ok(!nurBereich.has('health/insuranceNumber'), 'der Bereich Vorsorge bietet die Versichertennummer nicht an');
    assert.ok(weg.has('health/insuranceNumber'), 'die Kennungs-Liste des Wegs bietet sie an');
    assert.ok(bereich, 'Modell vorhanden');
  });
});

/* Klickweg über den Bereich (02.12.2026): in der Oberfläche wählt die Person zuerst im Bereich Vorsorge („Herausgeben“ → Bereich →
   Weiter) und dann die Form „Patientenkurzakte (KBV)“; flowSektorExport reicht diese Wahl als `vorab` weiter. Die Wahl aus dem Bereich
   trägt keine Pflichtangabe. Der Weg öffnet dann seine eigene Übersicht mit den Pflichtangaben zum Anhaken, statt mit „keine Datei“
   zu enden. Rot-Beweis: wird die Wahl aus dem Bereich unverändert durchgereicht, steht keine Übersicht da, nur die Gründe. */
async function bereichsWeg(V, modale) {
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  const m = V.exportUebersichtModell('advanceCare');
  const ausBereich = new Set(m.enthalten.concat(m.zurueckgehalten).map((e) => e.sektor + '/' + e.feld));
  await V.flowSektorExport('kbv-pka', { gewaehlt: ausBereich });
  for (let i = 0; i < 50 && !modale.length; i++) await tick(10);
}
const bietetPflicht = (o) => /data-feld="insuranceNumber"/.test(String(o && o.koerperHTML));

test('[KBV-PKA · Klickweg · Bereich] nach der Wahl im Bereich bietet der Weg die Pflichtangaben zum Anhaken an', async () => {
  const k = ladeMitAusgabe();
  const modale = [];
  await bereichsWeg(k.V, modale);
  assert.ok(modale.some(bietetPflicht), 'die Übersicht des Wegs steht da, mit der Versichertennummer: ' + modale.map((o) => o.titel).join(' | '));
});

test('[KBV-PKA · Klickweg · Bereich · Rot-Beweis] reicht der Weg die Wahl aus dem Bereich durch, steht keine Übersicht da', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const os = require('node:os');
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const fix = "    const ausBereich = !mitPflicht && vorab && vorab.gewaehlt instanceof Set;\n";
  assert.equal(html.split(fix).length - 1, 1, 'Vorbedingung: die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kbv-pka-bereich-rot-'));
  try {
    const rot = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(rot, html.split(fix).join('    const ausBereich = false;\n'));
    const k = ladeMitAusgabe({ htmlPfad: rot, backen: true });
    const modale = [];
    await bereichsWeg(k.V, modale);
    assert.ok(!modale.some(bietetPflicht), 'ohne den Fix bietet niemand die Pflichtangaben an');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* Kasten „Nicht mitgeschickt“ (02.12.2026, Bild KBV-PKA): bietet die Übersicht die Unterfelder des Ablageorts selbst als Zeilen an,
   nennt der Listeneintrag „Vorsorgedokumente“ sie nicht noch einmal. Vorher stand „Ablageort: Straße“ zweimal im Kasten (einmal als
   eigene Zeile, einmal in der Liste), auch wenn die Zeile angehakt war. Rot-Beweis: ohne den Abgleich steht sie zweimal da. */
const kastenStrasse = (o) => {
  const box = (String(o && o.koerperHTML).match(/<div class="export-nicht-box">[\s\S]*?<\/div>/) || [''])[0];
  return box.split('Ablageort: Straße').length - 1;
};
test('[KBV-PKA · Kasten] ein selbst angebotenes Unterfeld steht im Kasten nur mit seinem eigenen Namen', async () => {
  const k = ladeMitAusgabe();
  const modale = [];
  await bereichsWeg(k.V, modale);
  const ue = modale.find(bietetPflicht);
  assert.equal(kastenStrasse(ue), 1, 'einmal, als eigene Zeile, nicht noch einmal in der Liste');
});
test('[KBV-PKA · Kasten · Rot-Beweis] ohne den Abgleich steht das Unterfeld zweimal im Kasten', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const os = require('node:os');
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "    const ufAngeboten = new Set(toggelbar.filter(";
  assert.equal(html.split(stelle).length - 1, 1, 'Vorbedingung: die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kbv-pka-kasten-rot-'));
  try {
    const rot = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(rot, html.split(stelle).join('    const ufAngeboten = new Set([].filter('));
    const k = ladeMitAusgabe({ htmlPfad: rot, backen: true });
    const modale = [];
    await bereichsWeg(k.V, modale);
    assert.equal(kastenStrasse(modale.find(bietetPflicht)), 2, 'ohne den Abgleich zweimal');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* Studio-Einwand (02.12.2026): die Wahl aus dem Bereich gilt in der Übersicht des Wegs weiter, auch eine Abwahl. */
test('[KBV-PKA · Klickweg · Bereich] eine im Bereich abgewählte Angabe startet in der Übersicht des Wegs zurückgehalten', async () => {
  const k = ladeMitAusgabe();
  const V = k.V;
  const modale = [];
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  await V.flowSektorExport('kbv-pka', { gewaehlt: new Set() });   // im Bereich alles abgewählt
  for (let i = 0; i < 50 && !modale.length; i++) await tick(10);
  const ue = modale.find(bietetPflicht);
  assert.ok(ue, 'die Übersicht des Wegs steht da');
  const angehakt = (String(ue.koerperHTML).match(/<input[^>]*class="[^"]*export-haken[^"]*"[^>]*>/g) || []).filter((t) => /\schecked/.test(t));
  assert.deepEqual(angehakt, [], 'nichts startet als „geht mit“');
});

/* Andere Richtung: eine im Bereich angehakte sensible Angabe startet in der Übersicht des Wegs als „geht mit“; die Pflichtangaben,
   die der Bereich nicht anbietet, starten zurückgehalten. */
test('[KBV-PKA · Klickweg · Bereich] eine im Bereich angehakte sensible Angabe startet in der Übersicht des Wegs als „geht mit“', async () => {
  const k = ladeMitAusgabe();
  const V = k.V;
  const modale = [];
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.sensibelFeldSetzen('advanceCare', 'provisionInstruments', true);   // die Person hat die Liste selbst als sensibel markiert
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  const m = V.exportUebersichtModell('advanceCare');
  const alle = m.enthalten.concat(m.zurueckgehalten);
  assert.ok(alle.some((e) => e.feld === 'provisionInstruments' && (e.nutzerMarkiert || e.schemaSensibel)), 'Vorbedingung: die Liste ist sensibel');
  await V.flowSektorExport('kbv-pka', { gewaehlt: new Set(alle.map((e) => e.sektor + '/' + e.feld)) });   // im Bereich alles angehakt
  for (let i = 0; i < 50 && !modale.length; i++) await tick(10);
  const ue = modale.find(bietetPflicht);
  assert.ok(ue, 'die Übersicht des Wegs steht da');
  const haken = (feld) => (String(ue.koerperHTML).match(new RegExp('<input[^>]*data-feld="' + feld + '"[^>]*>')) || [''])[0];
  assert.match(haken('provisionInstruments'), /\schecked/, 'die angehakte sensible Liste geht mit');
  assert.doesNotMatch(haken('insuranceNumber'), /\schecked/, 'die Versichertennummer ist nicht vorbelegt');
});
