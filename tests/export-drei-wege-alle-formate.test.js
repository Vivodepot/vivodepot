'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Jedes Exportformat, das ein Bereich anbietet, auf allen drei Wegen: Maschine, PDF, QR (Regel 10.11. und 14.11.2026,
   „immer alle 3 Wege“). Befund KBV-PKA-DREI-WEGE (02.12.2026): der KBV-PKA-Weg gab nur Datei und PDF aus, ohne Link und
   QR-Code. Die Wahl steht seither an einer Stelle (_herausgabeDreiWege); jeder Ausgabeweg ruft sie, statt sie selbst zu bauen.
   - [Klasse] In privat und pro: jedes Format aus `exporte` eines Bereichs geht über flowSektorExport in einen Weg, der die drei
     Wege führt (Registry über flowFormatExport, ISiK, KBV-PKA über den Helfer; FHIR-IPS mit eigener Wahl, Link und PDF). Jedes
     Registry-Format hat einen PDF-Weg.
   - [KBV-PKA] Über die Oberfläche öffnet je Bündel die Wahl mit Datei, „Als PDF“ und „Link senden“; vor der Wahl geht nichts hinaus.
   - [Abbruch] Schließt die Person die Wahl mitten in der Kette, endet sie; die eine Nachfrage kommt für das schon Hinausgegangene.
   - [Gegenprobe] Ein direkter Aufruf (Optionen) gibt bei KBV-PKA wie bisher Datei und PDF ohne Wahl aus.
   - [Rot-Beweis] an einer Kopie des Kerns, deren KBV-PKA-Weg die Wahl nicht ruft: über die Oberfläche öffnet keine Wahl.
   Die Personen und Anschriften sind erfunden (tools/lib/ips-vorsorge-beispiel.js).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');
const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const EIGENE_WEGE = { isik: 'flowFormatBundleExport', 'kbv-pka': 'flowDocumentSeriesExport', 'fhir-ips': 'flowSummaryExport' };

test('[Drei Wege·Klasse] jedes angebotene Exportformat in privat und pro führt Datei, PDF und Link mit QR', () => {
  const produkte = ['privat-de', 'pro-de'].filter((slug) => baubar(slug));
  assert.ok(produkte.length >= 1, 'Vorbedingung: ein Produkt ist baubar');
  for (const produkt of produkte) {
    const V = ladeKern({ produkt }).V;
    const formate = [...new Set(V.bereicheAlle().flatMap((b) => (Array.isArray(b.exporte) ? b.exporte : []).map((e) => e.format)))];
    // pro führt weniger Bereiche mit Exporten als privat; die Vorbedingung verlangt nur, dass die Erhebung etwas findet.
    assert.ok(formate.length >= (produkt === 'privat-de' ? 3 : 1), produkt + ': Vorbedingung: Formate gefunden (' + formate.join(', ') + ')');
    const ohne = [];
    for (const f of formate) {
      const eigen = EIGENE_WEGE[f];
      if (eigen) {
        const quelle = V[eigen].toString();
        const ok = f === 'fhir-ips' ? /flowLinkSenden\(/.test(quelle) && /documentPdfOutput\(/.test(quelle) : /_herausgabeDreiWege\(/.test(quelle);
        if (!ok) ohne.push(f + ' (' + eigen + ')');
        continue;
      }
      const def = V.exportFormatFuerId(f);
      if (!def) { ohne.push(f + ' (kein Format)'); continue; }
      const pdf = typeof def.pdf === 'function' || (!def.ohneAuswahl && !!def.sektor);
      if (!pdf) ohne.push(f + ' (kein PDF)');
    }
    assert.deepEqual(ohne, [], produkt);
    assert.match(V._formatExportDownload.toString(), /_herausgabeDreiWege\(\{/, produkt + ': die Registry ruft den Helfer');
    assert.match(require('../tools/lib/format-code.js').resolveFormatCalls(V._herausgabeDreiWege.toString(), fs.readFileSync(KERN, 'utf8')), /flowLinkSenden\(\(o\) => _calledFormat\('keyedLink', 'from-file'\)\(blob,/, 'der Link verschlüsselt den Blob der Datei');
  }
});

async function kbvKlickweg(htmlPfad, vorbereiten) {
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  const V = k.V;
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  if (vorbereiten) vorbereiten(V);
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  const m = V.exportUebersichtModell(null, undefined, V.formatDocumentsKennungen('kbv-pka'));
  const angeboten = m.enthalten.concat(m.zurueckgehalten);
  await V.flowDocumentSeriesExport('kbv-pka', undefined, { gewaehlt: new Set(angeboten.map((e) => e.sektor + '/' + e.feld)) });
  for (let i = 0; i < 100 && !modale.some((x) => /klartext-hinweis/.test(String(x.koerperHTML))); i++) await tick(10);
  const hinweis = modale.find((x) => /klartext-hinweis/.test(String(x.koerperHTML)));
  if (hinweis) hinweis.onPrimaer(() => {});
  const istWahl = (x) => x.primaerLabel === V.STRINGS.herunterladenKnopf;
  for (let i = 0; i < 150 && !modale.some(istWahl); i++) await tick(10);
  return { k, V, modale, wahl: modale.find(istWahl) };
}

test('[Drei Wege·KBV-PKA] über die Oberfläche: die Wahl mit Datei, „Als PDF“ und „Link senden“, vorher geht nichts hinaus', async () => {
  const { k, V, wahl, modale } = await kbvKlickweg();
  assert.ok(wahl, 'die Wahl öffnet sich: ' + modale.map((x) => x.titel + ' [' + x.primaerLabel + ']').join(' | '));
  assert.equal(k.gefangen.length, 0, 'vor der Wahl geht nichts hinaus');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ (der QR-Weg) steht daneben');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'die Datei geht hinaus');
  assert.match(k.gefangen[0].name, /_KBV_PKA_Vorsorgevollmacht_.*\.json$/);
});

test('[Drei Wege·Abbruch] Bündel 1 hinaus, bei Bündel 2 die Wahl geschlossen: die Kette endet, die Nachfrage kommt für Bündel 1', async () => {
  const { k, V, modale, wahl } = await kbvKlickweg(undefined, (V) => {
    const liste = V.getData().sektoren.advanceCare.provisionInstruments;
    liste.push(Object.assign(JSON.parse(JSON.stringify(liste[0])), { id: liste[0].id + '-zwei' }));
  });
  assert.ok(wahl, 'die erste Wahl öffnet sich');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'Bündel 1 geht als Datei hinaus');
  const istWahl = (x) => x.primaerLabel === V.STRINGS.herunterladenKnopf;
  for (let i = 0; i < 150 && modale.filter(istWahl).length < 2; i++) await tick(10);
  const zweite = modale.filter(istWahl)[1];
  assert.ok(zweite, 'für Bündel 2 öffnet sich die Wahl erneut (zwei Vollmachten, zwei Bündel)');
  assert.equal(typeof zweite.onAbbrechen, 'function', 'die Wahl kennt das Schließen');
  zweite.onAbbrechen();
  const nachfrage = () => modale.find((x) => x.titel === V.STRINGS.uebergabeProtokollTitel);
  for (let i = 0; i < 150 && !nachfrage(); i++) await tick(10);
  assert.ok(nachfrage(), 'die eine Nachfrage am Ende kommt für das Hinausgegangene');
  await tick(100);
  assert.equal(k.gefangen.length, 1, 'Bündel 2 geht nicht hinaus');
});

test('[Drei Wege·Gegenprobe] ein direkter Aufruf gibt bei KBV-PKA wie bisher Datei und PDF ohne Wahl aus', async () => {
  const k = ladeMitAusgabe();
  const V = k.V;
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return { schliessen() {} }; };
  assert.equal(V.flowDocumentSeriesExport('kbv-pka', { sensibel: true }), 'datei');
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'Datei und PDF: ' + k.gefangen.map((g) => g.name).join(', '));
  assert.equal(modale.filter((x) => x.primaerLabel === V.STRINGS.herunterladenKnopf).length, 0, 'keine Wahl ohne die Oberfläche');
});

test('[Drei Wege·Rot-Beweis] ruft der KBV-PKA-Weg die Wahl nicht, öffnet über die Oberfläche keine', async () => {
  const text = fs.readFileSync(KERN, 'utf8');
  const alt = '    const wahl = !!mitHinweis && !imVorfuehrung();';
  assert.equal(text.split(alt).length, 2, 'die Zeile steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drei-wege-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, text.replace(alt, '    const wahl = false;'));
    const { wahl } = await kbvKlickweg(kopie);
    assert.equal(wahl, undefined, 'ohne den Helfer fehlt die Wahl, also Link und QR: die Probe [KBV-PKA] wäre rot');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
