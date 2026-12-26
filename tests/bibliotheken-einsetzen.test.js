'use strict';
/* Fremdbibliotheken liegen neben dem Kern und werden beim Bau eingesetzt (U2-ADR-536, tools/lib/bibliotheken-einsetzen.js).
   Hält fest: der Kern trägt nur den Platz; eine falsche Prüfsumme, eine fehlende Datei oder ein offener Platz brechen den Bau ab;
   das Produkt trägt die Bibliothek Byte für Byte. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const REPO = path.join(__dirname, '..');
const B = require('../tools/lib/bibliotheken-einsetzen.js');
const { produktTextErzeugen, leseTextErzeugen } = require('../tools/lib/produkt-text-erzeugen.js');

const ERWARTET = {
  'vivodepot.html': ['jspdf', 'noble-ed25519', 'noble-post-quantum', 'pdfjs-dist', 'qrcode-generator', 'zxing-library'],
  'vivodepot-lesen.html': ['jspdf', 'noble-post-quantum', 'qrcode-generator'],
  'vivodepot-studio.html': ['jspdf', 'noble-post-quantum', 'qrcode-generator'],
};
// Eine interne Anwendung fehlt im öffentlichen Zuschnitt; geprüft wird, was da ist.
const DATEIEN = Object.keys(ERWARTET).filter((d) => fs.existsSync(path.join(REPO, d)));
const lesen = (d) => fs.readFileSync(path.join(REPO, d), 'utf8');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function mitOrdner(fn) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-bibliotheken-'));
  try {
    for (const f of fs.readdirSync(B.ORDNER)) fs.copyFileSync(path.join(B.ORDNER, f), path.join(ordner, f));
    return fn(ordner);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
}

test('[Bibliotheken] jede Anwendung nennt genau ihre Plätze, die Datei daneben trägt die genannte Prüfsumme', () => {
  assert.ok(DATEIEN.includes('vivodepot.html'));
  for (const d of DATEIEN) {
    const p = B.plaetze(lesen(d));
    assert.deepEqual(p.map((x) => x.name).sort(), ERWARTET[d], d);
    for (const x of p) assert.equal(sha(fs.readFileSync(path.join(B.ORDNER, x.name + '.js'))), x.pruefsumme, d + ': ' + x.name);
  }
});

test('[Bibliotheken] hinter jedem @vd-lib-Marker mit status="inline" steht nur der Platz', () => {
  for (const d of DATEIEN) {
    const fest = [];
    for (const m of lesen(d).matchAll(/<!--\s*@vd-lib name="([^"]+)"[^>]*?status="inline"[\s\S]*?-->\s*<script[^>]*>([\s\S]*?)<\/script>/g)) {
      if (!/^\/\* VD-BIBLIOTHEK [a-z0-9-]+ sha256-[0-9a-f]{64} \*\/$/.test(m[2])) fest.push(m[1]);
    }
    assert.deepEqual(fest, [], d + ': Bibliothek steht wieder im Kern');
  }
});

test('[Bibliotheken] eine Bibliothek mit anderem Inhalt bricht den Bau ab', () => {
  mitOrdner((ordner) => {
    fs.appendFileSync(path.join(ordner, 'jspdf.js'), ' ');
    assert.throws(() => B.bibliothekenEinsetzen(lesen('vivodepot.html'), { ordner }), /jspdf/);
  });
});

test('[Bibliotheken] eine fehlende Bibliothek bricht den Bau ab', () => {
  mitOrdner((ordner) => {
    fs.rmSync(path.join(ordner, 'pdfjs-dist.js'));
    assert.throws(() => B.bibliothekenEinsetzen(lesen('vivodepot.html'), { ordner }), /pdfjs-dist/);
  });
});

test('[Bibliotheken] ein Kern mit offenem Platz wird nicht zum Produkt', () => {
  assert.throws(() => produktTextErzeugen(lesen('vivodepot.html'), { modulauswahl: [] }), /VD-BIBLIOTHEK|[Bb]ibliothek/);
  if (DATEIEN.includes('vivodepot-lesen.html')) {
    assert.throws(() => leseTextErzeugen(lesen('vivodepot-lesen.html'), {}), /VD-BIBLIOTHEK|[Bb]ibliothek/);
  }
});

test('[Bibliotheken] eingesetzt steht jede Bibliothek Byte für Byte im Text, kein Platz bleibt, kein Nachladen kommt dazu', () => {
  for (const d of DATEIEN) {
    const roh = lesen(d);
    const voll = B.kernMitBibliotheken(roh);
    assert.equal(B.plaetze(voll).length, 0, d);
    for (const { name } of B.plaetze(roh)) assert.ok(voll.includes('>' + fs.readFileSync(path.join(B.ORDNER, name + '.js'), 'utf8') + '</script>'), d + ': ' + name);
    assert.equal(/<script[^>]*\ssrc=/i.test(voll.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, (s) => s.slice(0, s.indexOf('>') + 1))), false, d + ': lädt nach');
    assert.equal(B.kernMitBibliotheken(voll), voll, d + ': zweimal einsetzen ändert nichts');
  }
});

/* Die Bildmarke des Kerns (23.12.2026): im Kern steht ein Platz, die Zeichnung kommt aus tools/marken/bildmarke-symbol.svg. */
test('[Bildmarke] der Kern trägt nur den Platz, gebaut steht die Zeichnung Byte für Byte da', () => {
  const kernQuelle = lesen('vivodepot.html');
  assert.equal(kernQuelle.split(B.BILDMARKE_PLATZ).length, 2);
  assert.doesNotMatch(kernQuelle, /<symbol id="vd-logo"/);
  const voll = B.kernMitBibliotheken(kernQuelle);
  assert.equal(voll.includes(B.BILDMARKE_PLATZ), false);
  assert.ok(voll.includes('<body>\n' + lesen(B.BILDMARKE_DATEI).trim() + '\n'));
});

test('[Bildmarke·Rot-Beweis] fehlt die Datei oder trägt sie mehr als eine Zeichnung, wird nichts gebaut; ein offener Platz wird kein Produkt', () => {
  const roh = lesen('vivodepot.html');
  const bild = lesen(B.BILDMARKE_DATEI);
  assert.throws(() => B.bildmarkeEinsetzen(roh, () => null), /bildmarke-symbol\.svg fehlt/);
  for (const zusatz of ['<script>1</script>', '<g onload="x"/>', '<image href="https://x.example/a.png"/>', '<path fill="url(https://x.example/#a)"/>', '<!--']) {
    assert.throws(() => B.bildmarkeEinsetzen(roh, () => bild.replace('</symbol>', () => zusatz + '</symbol>')), /mehr als eine Zeichnung/, zusatz);
  }
  assert.throws(() => B.bildmarkeEinsetzen(roh, () => bild + '<svg></svg>'), /nicht genau ein SVG/);
  assert.throws(() => B.bildmarkeEinsetzen(roh, () => bild.replace('id="vd-logo"', 'id="x"')), /nicht genau ein SVG/);
  const offen = B.kernMitBibliotheken(roh).replace('<body>\n', '<body>\n' + B.BILDMARKE_PLATZ);
  assert.throws(() => produktTextErzeugen(offen, { modulauswahl: [] }), /Bildmarke ist nicht eingesetzt/);
});
