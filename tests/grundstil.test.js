'use strict';
/* Der Grundstil (23.12.2026): der Text der Stilelemente „design-system“ und „schutz-stil“ steht im Modul des Typs „grundstil“, der Kern trägt
   beide Elemente leer, der Produktbau setzt den Text ein. Der Schutz-Stil hält Notfall, Warnungen, Sicherungsanzeige und Fokus gegen das
   Erscheinungsbild; ohne ihn entsteht kein Produkt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { grundstilBauen, ZIEL } = require('../tools/grundstil-modul.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { mitGrundstil } = require('../tools/lib/grundstil.js');
const { testProduktText } = require('./produkt-test-backen.js');

const REPO = path.join(__dirname, '..');
const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
const MODUL = JSON.parse(fs.readFileSync(ZIEL, 'utf8'));
const quelle = (n) => fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'grundstil', n + '.css'), 'utf8');
const stil = (html, id) => {
  const marke = '\n<style id="' + id + '">\n';
  assert.equal(html.split(marke).length, 2, id + ' steht genau einmal');
  const a = html.indexOf(marke) + marke.length;
  return html.slice(a, html.indexOf('</style>', a));
};
const einsetzen = (module) => P._grundstilAufText(KERN, module, 'kern');

test('[Grundstil] das Modul ist der Bau aus den Quellen (tools/grundstil-modul.js --check)', () => {
  assert.equal(fs.readFileSync(ZIEL, 'utf8'), grundstilBauen());
});

test('[Grundstil] der Kern trägt beide Stilelemente leer', () => {
  assert.equal(stil(KERN, 'design-system'), '');
  assert.equal(stil(KERN, 'schutz-stil'), '');
});

test('[Grundstil] jedes Rezept nennt den Grundstil genau einmal, und jedes Produkt trägt beide Texte zeichengleich', () => {
  for (const p of VP.PRODUKTE) {
    assert.equal(VP.modulDateienFuer(p).filter((d) => d === VP.GRUNDSTIL_PFAD).length, 1, p.slug);
    const text = testProduktText(KERN, { slug: p.slug });
    assert.equal(stil(text, 'design-system'), quelle('design-system'), p.slug);
    assert.equal(stil(text, 'schutz-stil'), quelle('schutz-stil'), p.slug);
    assert.ok(text.indexOf('<style id="design-system">') < text.indexOf('<style id="schutz-stil">'), p.slug + ': der Schutz-Stil steht zuletzt');
  }
});

test('[Grundstil·Rot-Beweis] ein Rezept ohne Grundstil-Modul oder mit zweien baut kein Produkt', () => {
  assert.throws(() => einsetzen([]), /Ohne Schutz-Stil wird kein Produkt gebaut/);
  assert.throws(() => einsetzen([MODUL, MODUL]), /2 Grundstil-Module/);
  const p = VP.PRODUKTE[0];
  const module = VP.modulDateienFuer(p).filter((d) => d !== VP.GRUNDSTIL_PFAD).map((d) => ({ roh: JSON.parse(fs.readFileSync(d, 'utf8')), basisname: path.basename(d) }));
  assert.throws(() => P.produktTextErzeugen(require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'))), { modulauswahl: [], unsignierteModule: module, serviceWorkerVorhanden: true,
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];' }), /Ohne Schutz-Stil wird kein Produkt gebaut/);
});

test('[Grundstil·Rot-Beweis] ein Modul ohne oder mit beschnittenem Schutz-Stil, mit fremdem Schlüssel oder HTML baut kein Produkt', () => {
  const ohne = { ...MODUL }; delete ohne.schutz;
  assert.throws(() => einsetzen([ohne]), /schutz fehlt oder ist leer/);
  assert.throws(() => einsetzen([{ ...MODUL, schutz: '' }]), /schutz fehlt oder ist leer/);
  assert.throws(() => einsetzen([{ ...MODUL, designSystem: ' \n' }]), /designSystem fehlt oder ist leer/);
  assert.throws(() => einsetzen([{ ...MODUL, stil: {} }]), /unbekannter Schlüssel stil/);
  assert.throws(() => einsetzen([{ ...MODUL, schutz: MODUL.schutz + '</style><script>x</script>\n' }]), /schutz trägt HTML/);
  for (const [was, muster] of [['Fokus', /^:focus-visible \{[^\n]*\n/m], ['Warnung', /^\.modal-warnung \{/m], ['Notfall', /^\.quick-frame \{/m],
    ['Sicherungsanzeige', /\.tb-save-status\.ist-fehlgeschlagen \{/g], ['Herkunft', /^\.herkunft-zeichen \{/m]]) {
    const beschnitten = MODUL.schutz.replace(muster, was === 'Fokus' ? '' : '.weg {');
    assert.notEqual(beschnitten, MODUL.schutz, 'Testvoraussetzung ' + was);
    assert.throws(() => einsetzen([{ ...MODUL, schutz: beschnitten }]), /schutz ohne Pflichtregel/, was);
  }
  const auskommentiert = MODUL.schutz.replace(/^:focus-visible \{[^\n]*/m, (z) => '/* ' + z + ' */');
  assert.throws(() => einsetzen([{ ...MODUL, schutz: auskommentiert }]), /schutz ohne Pflichtregel/);
});

test('[Grundstil] ein Kern mit gefüllten Stilelementen bleibt unverändert; ist nur eines leer, wird nicht gebaut', () => {
  const voll = mitGrundstil(KERN);
  assert.equal(P._grundstilAufText(voll, [], 'kern'), voll);
  assert.equal(mitGrundstil(voll), voll);
  assert.throws(() => P._grundstilAufText(KERN.replace('\n<style id="design-system">\n', '\n<style id="design-system">\n.x { color: red; }\n'), [MODUL], 'kern'), /nur eines der Stilelemente/);
});

test('[Grundstil·Rot-Beweis] ein Erscheinungsbild kann den Schutz-Stil weder tragen noch seine Selektoren setzen', () => {
  const regeln = P.erscheinungsbildRegelnLesen(KERN);
  const eb = JSON.parse(fs.readFileSync(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8'));
  assert.equal(P._erscheinungsbildPruefen(eb, regeln).gueltig, true);
  assert.equal(P._erscheinungsbildPruefen({ ...eb, schutz: 'x' }, regeln).gueltig, false);
  // The classes of the view to read quickly were renamed on 2026-12-23: the new and the earlier names are both closed to an appearance module.
  for (const selector of ['.quick-frame', '.quick-card-preview', '.quick-phone', '[data-quick]', '[data-overview-quick]', '.modus-quick .content', '.notfall-rahmen', '.notfall-karte']) {
    assert.equal(P._erscheinungsbildPruefen({ ...eb, stil: { ...eb.stil, boese: selector + ' { display: none; }' } }, regeln).gueltig, false, selector);
  }
});

test('[Grundstil] ohne Schutz-CSS wendet der Kern kein Erscheinungsbild an', () => {
  const i = KERN.indexOf('function erscheinungsbildAnwenden(');
  const rumpf = KERN.slice(i, KERN.indexOf('\n}', i));
  assert.match(rumpf, /if \(schutzEl && !String\(schutzEl\.textContent \|\| ''\)\.trim\(\)\) return false;/);
  assert.ok(rumpf.indexOf("trim()) return false;") < rumpf.indexOf('adoptedStyleSheets'), 'die Sperre steht vor dem ersten Blatt');
});
