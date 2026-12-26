'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Steuerzeichen in Titel, Autor und den übrigen Dokument-Eigenschaften (30.11.2026). XML 1.0 erlaubt von U+0000 bis U+001F nur
   Tab, Zeilenvorschub und Wagenrücklauf; ein Titel mit U+0001 oder U+000B machte das XMP-Paket ungültig, und das PDF wäre kein
   PDF/A mehr. Der PDF/A-Baustein nimmt sie vor dem Schreiben heraus, für XMP und Info-Wörterbuch gleich (Klausel 6.6.2.3).
   Geprüft wird der Baustein so, wie er im Kern steht und wie die Lese-App ihn trägt (erzeugt aus derselben Quelle,
   tools/build-pdf-schrift-lesen.js), mit dem echten jsPDF des Produkts. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { echtesJsPdf } = require('./ausgabe-fang.js');

const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
const LESEN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot-lesen.html')));
const VERBOTEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
// Das XMP steht im PDF als UTF-8-Binärzeichenkette; U+FFFE/U+FFFF sind dort EF BF BE/BF, ein einzelnes Surrogat ED A0–BF xx.
const VERBOTEN_UTF8 = /\xEF\xBF[\xBE\xBF]|\xED[\xA0-\xBF][\x80-\xBF]/;

const baustein = (q) => {
  const a = q.indexOf('/* ── PDF/A für jede Ausgabe: OutputIntent und XMP');
  const f = q.indexOf('\nfunction _pdfArchivfassungInstallieren(doc) {');
  assert.ok(a >= 0 && f >= 0, 'der PDF/A-Baustein steht in der Datei');
  return q.slice(a, q.indexOf('\n}\n', f) + 3);
};
const utf8Fn = (q) => {
  const a = q.indexOf('function _pdfUtf8AlsBinaerstring(text) {');
  assert.ok(a >= 0, '_pdfUtf8AlsBinaerstring steht in der Datei');
  return q.slice(a, q.indexOf('\n}\n', a) + 3);
};

/* Ein PDF mit den Eigenschaften `eig` durch den Baustein; zurück: das XMP-Paket und die Info-Werte als Text. */
function pdfMit(quelle, block, eig) {
  const jspdf = echtesJsPdf(true);
  const ctx = vm.createContext({ atob, TextEncoder, window: { jspdf }, SCHALEN_STAND: 'probe' });
  vm.runInContext(utf8Fn(quelle) + '\n' + block + '\nthis._inst = _pdfArchivfassungInstallieren;', ctx);
  const doc = new jspdf.jsPDF({ unit: 'pt' });
  ctx._inst(doc);
  doc.setProperties(eig);
  doc.text('x', 20, 20);
  const s = doc.output();
  const a = s.indexOf('<?xpacket begin'), e = s.indexOf('end="w"?>', a);
  assert.ok(a >= 0 && e > a, 'das PDF trägt ein XMP-Paket');
  const info = /\/Title \(([^)]*)\)/.exec(s);
  const autor = /\/Author \(([^)]*)\)/.exec(s);
  return { xmp: s.slice(a, e), title: info && info[1], author: autor && autor[1] };
}

const EIG = { title: 'Vor\u0001sorge\u000BTi\uFFFEt\uFFFFel\uD800', author: 'Ma\u0002r\uDC00ia', keywords: 'Lachen \uD83D\uDE00' };

for (const [name, quelle] of [['Kern', KERN], ['Lese-App', LESEN]]) {
  test('[PDF/A·XMP·Steuerzeichen] ' + name + ': U+0001, U+000B, U+FFFE, U+FFFF und einzelne Surrogate fehlen in XMP und Info, beide gleich', () => {
    const r = pdfMit(quelle, baustein(quelle), EIG);
    assert.doesNotMatch(r.xmp, VERBOTEN);
    assert.doesNotMatch(r.xmp, VERBOTEN_UTF8, 'kein U+FFFE, U+FFFF und kein einzelnes Surrogat');
    assert.match(r.xmp, /<pdf:Keywords>Lachen \xF0\x9F\x98\x80<\/pdf:Keywords>/, 'ein gültiges Surrogatpaar bleibt');
    assert.match(r.xmp, /<dc:title><rdf:Alt><rdf:li xml:lang="x-default">VorsorgeTitel<\/rdf:li>/);
    assert.match(r.xmp, /<rdf:li>Maria<\/rdf:li>/);
    assert.equal(r.title, 'VorsorgeTitel', 'Info /Title wie im XMP');
    assert.equal(r.author, 'Maria', 'Info /Author wie im XMP');
  });
}

/* Ohne Lookbehind (30.11.2026): auf älteren Browsern startet ein Skript mit Lookbehind nicht. Eine Browser-Untergrenze, die ihn trüge,
   ist nicht entschieden; darum tragen Kern und Lese-App keinen, auch nicht im Baustein, den beide teilen. */
const LOOKBEHIND = /\(\?<[=!]/;
test('[Ohne Lookbehind] Kern und Lese-App tragen keinen Lookbehind', () => {
  for (const q of [KERN, LESEN]) assert.doesNotMatch(baustein(q), LOOKBEHIND);
  assert.doesNotMatch(KERN, LOOKBEHIND, 'der ganze Kern');
  assert.doesNotMatch(LESEN, LOOKBEHIND, 'die ganze Lese-App');
});
test('[Ohne Lookbehind·Rot-Beweis] ein Lookbehind im Kern fiele auf', () => {
  assert.match(KERN.replace('const _FORMAT_HINWEIS_FORM = /^(?!.*--)(?!.*-$)', 'const _FORMAT_HINWEIS_FORM = /^(?<!x)(?!.*--)(?!.*-$)'), LOOKBEHIND);
});

test('[PDF/A·XMP·Steuerzeichen·Rot-Beweis] ohne die Bereinigung stünden U+0001, U+FFFE und ein einzelnes Surrogat im XMP', () => {
  const block = baustein(KERN);
  const ohne = block.replace(/\n {4}for \(const n of \['title', 'author', 'subject', 'keywords', 'creator'\]\) \{[\s\S]*?\n {4}\}\n/, '\n');
  assert.notEqual(ohne, block, 'die Ersetzung muss greifen');
  const r = pdfMit(KERN, ohne, EIG);
  assert.match(r.xmp, VERBOTEN);
  assert.match(r.xmp, VERBOTEN_UTF8);
});
