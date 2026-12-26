'use strict';
/* Kopf und Fuß des Vorlagen-Generators (26.09.2026, Fund auf register.vivodepot.de):
   - Im Kopf stand ein Schild-Symbol statt des Vivodepot-Logos. Jetzt dasselbe Logo wie in der App: das Symbol `vd-logo`,
     byte-gleich aus vivodepot.html, mit derselben Wortmarke. Byte-gleich heißt: ändert sich das Logo in der App, wird diese
     Probe rot, bis der Generator es auch trägt.
   - Das eingebaute Impressum trug Platzhalter („Name vor der Freigabe einsetzen"). Es ist gestrichen; der Fuß verlinkt das
     Impressum und die Datenschutzerklärung auf vivodepot.de, in der Sprache des Werkzeugs.
   Die Breiten (Logo sichtbar, keine Navigation außerhalb des Bilds bei 1440/1280/390) prüft
   tests/e2e-cross/T-CROSS-30-generator-arbeitsflaeche.spec.js im Browser. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const GEN = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const KERN = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));   // mit eingesetzter Bildmarke
const symbol = (t) => { const a = t.indexOf('<symbol id="vd-logo" viewBox'); return a < 0 ? null : t.slice(a, t.indexOf('</symbol>', a) + 9); };
/* K-S2 (19.12.2026): das Studio trägt die Bildmarke nicht mehr im Markup. Sie kommt aus dem Branding-Modul ab Werk
   (tools/studio-branding-modul.json, logoSvg: eigenständiges SVG, Farben als stop-color) und erscheint als <img> mit data:-URL.
   Byte-gleich bleibt die Zeichnung: das Symbol der App mit den Logofarben des Studio-Moduls eingesetzt. */
const MARKE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'studio-branding-modul.json'), 'utf8'));
const EB = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-studio-modul.json'), 'utf8'));
const LOGO_TOKEN = { 1: '--logo-gold-1', 2: '--logo-gold-2', 3: '--logo-gold-3', 4: '--logo-gruen-1', 5: '--logo-gruen-2', 6: '--logo-gruen-3' };
function zeichnungAusSymbol(sym) {
  const innen = sym.slice(sym.indexOf('>') + 1, sym.lastIndexOf('</symbol>'));
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="575 75 1850 1850">'
    + innen.replace(/class="logo-v([1-6])"/g, (_, n) => 'stop-color="' + EB.basis[LOGO_TOKEN[n]] + '"') + '</svg>';
}

test('[Generator·Kopf] das Logo ist das der App — Zeichnung byte-gleich aus dem Modul, im Kopf als Bild, kein Schild mehr', () => {
  assert.equal(symbol(GEN), null, 'das Studio trägt kein Symbol im Markup');
  assert.equal(MARKE.logoSvg, zeichnungAusSymbol(symbol(KERN)), 'die Bildmarke des Moduls weicht vom Symbol in vivodepot.html ab');
  const kopf = GEN.slice(GEN.indexOf('<header class="app">'), GEN.indexOf('</header>'));
  assert.match(kopf, /<img class="logo-svg" id="marke-bildmarke" alt="">/);
  assert.match(kopf, /<span class="logo-wort" data-ab-werk-wortmarke><\/span>/, 'die Quelle trägt den Schriftzug nicht');
  const fertig = require('../tools/lib/studio-fertigen.js').studioGefertigtLesen(path.join(REPO, 'vivodepot-studio.html'));
  assert.match(fertig.slice(fertig.indexOf('<header class="app">'), fertig.indexOf('</header>')), /<span class="lw-vivo"[^>]*>VIVO<\/span><span class="lw-depot"[^>]*>DEPOT<\/span>/);
  assert.ok(!/marke-schild/.test(GEN), 'das Schild-Symbol ist fort');
});

test('[Generator·Fuß] kein eigenes Impressum; Impressum und Datenschutzerklärung auf vivodepot.de, je Sprache', () => {
  assert.ok(!/impressum: \{ titel:/.test(GEN), 'kein eingebauter Impressumstext');
  assert.ok(!/data-recht="impressum"/.test(GEN), 'kein Knopf auf einen eingebauten Impressumstext');
  const mitListen = require('./studio-lesefassung.js').studioLesefassung(fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8'));   // die Zeilen der Fußzeile setzt der Bau aus dem Register ein
  const fuss = mitListen.slice(mitListen.indexOf('<footer class="app">'), mitListen.indexOf('</footer>'));
  // Die Adressen stehen im Branding-Modul ab Werk (K-S2; bis dahin MARKEN_ADRESSEN); der Fuß trägt den Schlüssel, der Start setzt die Adresse.
  assert.match(fuss, /id="fuss-impressum" href="#" data-marke-href="impressum"/);
  assert.match(fuss, /id="fuss-datenschutzerklaerung" href="#" data-marke-href="datenschutz"/);
  assert.deepEqual(MARKE.adressenJeSprache.impressum, { de: 'https://vivodepot.de/impressum.html', en: 'https://vivodepot.de/impressum.html?lang=en' });
  assert.deepEqual(MARKE.adressenJeSprache.datenschutz, { de: 'https://vivodepot.de/datenschutz.html', en: 'https://vivodepot.de/datenschutz.html?lang=en' });
  assert.match(GEN, /querySelectorAll\('\[data-marke-href\]'\)/, 'der Sprachschalter stellt die Links um');
});

// Rot-Beweis: dieselben Prüfungen an veränderten Kopien — ein abweichendes Logo und das alte, eingebaute Impressum werden gefunden.
test('[Generator·Kopf·Rot-Beweis] ein abweichendes Logo-Symbol und ein zurückgekehrtes Impressum werden gefunden', () => {
  const s = symbol(KERN);
  const anders = s.replace('<stop  offset="0" class="logo-v1"/>', '<stop  offset="0.1" class="logo-v1"/>');
  assert.notEqual(anders, s);
  assert.notEqual(zeichnungAusSymbol(anders), MARKE.logoSvg, 'ein verändertes Symbol fällt auf');
  const mitImpressum = GEN.replace('const RECHT_REIHENFOLGE =', "const EIGEN = {\n  impressum: { titel: 'studio:recht.impressum.titel', entwurf: false },\n};\nconst RECHT_REIHENFOLGE =");
  assert.notEqual(mitImpressum, GEN);
  assert.ok(/impressum: \{ titel:/.test(mitImpressum), 'die Prüfung auf einen eingebauten Impressumstext schlägt an');
});
