#!/usr/bin/env node
'use strict';
/* e2e-artefakt-ordner-vergleichen.js — vergleicht das Test-Artefakt der Playwright-Proben (tests/e2e/global-setup.js,
   tests/produkt-test-backen.js) mit den Dateien eines Abnahme-Ordners, wie tools/vier-produkte-erzeugen.js --wie-ausgeliefert
   ihn baut.

   Das Test-Artefakt ist der Auslieferungs-Bau bis auf die Region der Entwicklerleiste und die Region der Testfläche
   (tests/e2e-artefakt-gleich-auslieferung.test.js). Ein Ordner „wie ausgeliefert“ trägt dazu sw.js daneben und backt darum
   den Service-Worker-Schalter (`window.__abWerkServiceWorkerVorhanden`) als `true`; das Test-Artefakt backt ihn als `false`.
   Dieses Werkzeug sagt je Produkt, welche Abweichung bleibt:
     gleich              — nach dem Schnitt der beiden Regionen byte-gleich
     nur-sw-schalter     — gleich, sobald der Schalter auf `true` steht (die CSP-Hashes neu gezogen, wie im Bau)
     abweichend          — jede andere Abweichung; Exit 1
   Die Lese-App vergleicht es byteweise mit der gefertigten Datei des Baums (mit Icons, tools/lib/app-angaben.js).
   Die Zutatenliste (Region AB_WERK_ZUTATENLISTE, Spezifikation 9.8) beschreibt einen Bau mit Zielpfaden und Prüfsummen; das
   Test-Artefakt trägt keine, damit Proben über neu angelegte Depots nicht von der Prüfsumme des Kerns abhängen. Vor dem Urteil
   übernimmt es darum den Inhalt dieser einen Region aus der Ordner-Datei; jede andere Abweichung bleibt eine.

   Aufruf:
     node tools/e2e-artefakt-ordner-vergleichen.js --ordner <abnahme-ordner> [--produkt <slug>]
     ohne --ordner: baut einen Ordner wie ausgeliefert in ein Temp-Verzeichnis und vergleicht dagegen (erwartet: nur-sw-schalter).
   Ausgabe: eine Zeile je Produkt, zuletzt `URTEIL: …`. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SW_FALSCH = 'window.__abWerkServiceWorkerVorhanden = false;';
const SW_WAHR = 'window.__abWerkServiceWorkerVorhanden = true;';

function testArtefaktGeschnitten(kern, slug) {
  const { _entwicklerleisteSchneiden, _kernTestflaecheSchneiden } = require(path.join(REPO, 'tools', 'lib', 'produkt-text-erzeugen.js'));
  const { testProduktText } = require(path.join(REPO, 'tests', 'produkt-test-backen.js'));
  return _kernTestflaecheSchneiden(_entwicklerleisteSchneiden(testProduktText(kern, { slug }), 'vivodepot.html'), 'vivodepot.html');
}

// Den Inhalt der Region der Zutatenliste aus der Ordner-Datei in den Text des Test-Artefakts übernehmen (s. Kopf).
const ZUTATENLISTE_BEGIN = '/* AB_WERK_ZUTATENLISTE:BEGIN */';
const ZUTATENLISTE_ENDE = '/* AB_WERK_ZUTATENLISTE:END */';
function zutatenlisteUebernehmen(geschnitten, ordnerText) {
  const region = (t) => { const a = t.indexOf(ZUTATENLISTE_BEGIN); const b = t.indexOf(ZUTATENLISTE_ENDE); return a >= 0 && b > a && t.indexOf(ZUTATENLISTE_BEGIN, a + 1) < 0 ? [a, b] : null; };
  const g = region(geschnitten);
  const o = region(ordnerText);
  if (!g || !o) return geschnitten;
  return geschnitten.slice(0, g[0]) + ordnerText.slice(o[0], o[1]) + geschnitten.slice(g[1]);
}

// Rein: das Urteil für einen Text des Test-Artefakts (schon geschnitten, CSP noch nicht neu gezogen) gegen die Ordner-Datei.
function urteil(geschnitten, ordnerText, cspNachBau) {
  if (cspNachBau(geschnitten) === ordnerText) return 'gleich';
  if (geschnitten.split(SW_FALSCH).length === 2 && cspNachBau(geschnitten.replace(SW_FALSCH, SW_WAHR)) === ordnerText) return 'nur-sw-schalter';
  return 'abweichend';
}

const { kernMitBibliotheken, mitBibliothekenLesen } = require('./lib/bibliotheken-einsetzen.js');
function vergleichen(ordner, { produkte } = {}) {
  const { wurzelKopfzeileZuruecksetzen } = require(path.join(REPO, 'tools', 'lib', 'wurzel-kopfzeile.js'));
  const { cspNachBau } = require(path.join(REPO, 'tools', 'lib', 'csp-nach-bau.js'));
  const { PRODUKTE } = require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js'));
  const { gefertigtLesen } = require(path.join(REPO, 'tools', 'lib', 'app-angaben.js'));
  const kern = kernMitBibliotheken(wurzelKopfzeileZuruecksetzen(fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8')));
  const zeilen = [];
  for (const p of PRODUKTE) {
    if (produkte && !produkte.includes(p.slug)) continue;
    const datei = path.join(ordner, p.slug, 'vivodepot.html');
    if (!fs.existsSync(datei)) { zeilen.push({ was: p.slug, urteil: 'fehlt' }); continue; }
    const ordnerText = fs.readFileSync(datei, 'utf8');
    zeilen.push({ was: p.slug, urteil: urteil(zutatenlisteUebernehmen(testArtefaktGeschnitten(kern, p.slug), ordnerText), ordnerText, cspNachBau) });
  }
  const lese = path.join(ordner, 'vivodepot-lesen.html');
  if (fs.existsSync(lese)) zeilen.push({ was: 'vivodepot-lesen.html', urteil: fs.readFileSync(lese).equals(Buffer.from(gefertigtLesen(path.join(REPO, 'vivodepot-lesen.html')), 'utf8')) ? 'gleich' : 'abweichend' });
  const ok = zeilen.length > 0 && zeilen.every((z) => z.urteil === 'gleich' || z.urteil === 'nur-sw-schalter');
  return { zeilen, ok };
}

function ordnerWieAusgeliefertBauen(slug) {
  const { konfektionieren } = require(path.join(REPO, 'tools', 'produkt-konfektionieren.js'));
  const { PRODUKTE, modulDateienFuer } = require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js'));
  const { ladeIssuer } = require(path.join(REPO, 'tests', 'load-issuer.js'));
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-artefakt-ordner-'));
  try {
    konfektionieren({
      ziel, slug, modulauswahl: [], wieAusgeliefert: true,
      vorDepotKonfigurationInhaltFn: ladeIssuer().V.vorDepotKonfigurationDateiInhalt,
      unsignierteModulDateien: modulDateienFuer(PRODUKTE.find((p) => p.slug === slug)),
    });
  } catch (e) {
    fs.rmSync(ziel, { recursive: true, force: true });   // scheitert der Bau, bleibt kein Temp-Rest; sonst räumt der Aufrufer
    throw e;
  }
  return ziel;
}

function main(argv) {
  const wert = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  let ordner = wert('--ordner');
  const produkt = wert('--produkt');
  let temp = null;
  if (!ordner) { temp = ordnerWieAusgeliefertBauen(produkt || 'privat-de'); ordner = temp; }
  try {
    const { zeilen, ok } = vergleichen(path.resolve(ordner), { produkte: produkt ? [produkt] : (temp ? ['privat-de'] : null) });
    for (const z of zeilen) console.log(z.was + ': ' + z.urteil);
    console.log('URTEIL: ' + (ok ? 'gleich bis auf benannte Regionen' : 'ABWEICHUNG'));
    return ok ? 0 : 1;
  } finally { if (temp) fs.rmSync(temp, { recursive: true, force: true }); }
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { urteil, zutatenlisteUebernehmen, vergleichen, ordnerWieAusgeliefertBauen, main, SW_FALSCH, SW_WAHR };
