#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════
   build-qr-teile.js — der QR-Zerleger des Kerns, im Studio und in der Lese-App
   ─────────────────────────────────────────────────────────────────
   Das Studio gibt eine signierte Anfrage als QR-Serie „Teil i von n“ aus (U2-ADR-460, Nachtrag 22.11.2026: die Anwendung liest den
   QR selbst mit der Kamera, auch als Serie). Der Kern setzt die Serie wieder zusammen. Zerlegen und Zusammensetzen müssen
   denselben Rahmen sprechen; darum zerlegt das Studio nicht mit einem eigenen Nachbau, sondern mit dem Quelltext des Kerns.

   WÖRTLICH, NICHT NACHGEBAUT — dasselbe Muster wie tools/build-torwaechter.js: der Bereich QR-TEILE im Studio ist aus
   vivodepot.html erzeugt. Mit:
     · QR_TEIL_MAX, _qrGruppenId, qrTeilePacken — Nutzlast je Teil, Gruppen-Kennung, Zerleger mit Rahmen „VDQR|gid|i/n|nutzlast“,
     · ANLASS_QR_TEILE_MAX — die Grenze an Teilen, über der kein Bild mehr gezeigt wird (dieselbe Zahl wie Anlass- und Antwort-Serie),
     · QR_RUHEZONE_MODULE — die Ruhezone um jedes Symbol in Modulen; Studio und Lese-App rechnen ihren Bildrand daraus.
   Gekapselt: erreichbar allein über `KERN_QR_TEILE`, damit keine Kennung des Studios überschrieben wird.
   Zweites Ziel (28.11.2026): die Lese-App zeigt eine geöffnete Antwort als QR-Serie und liest sie mit qrTeilAufnehmen wieder ein;
   auch sie zerlegt mit dem Quelltext des Kerns. Ohne --generator schreibt bzw. prüft das Werkzeug beide Ziele.

   Aufruf:
     node tools/build-qr-teile.js            → schreibt den Bereich
     node tools/build-qr-teile.js --check    → schreibt nichts, meldet Drift (Exit 1)
     node tools/build-qr-teile.js --generator <pfad>   → --check gegen EINE Kopie
   Probe: tests/anfrage-qr-ohne-fremde-kurzadresse.test.js „[Anfrage · QR · 4]“.
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const GENERATOR = path.join(REPO, 'vivodepot-studio.html');
const ZIELE = [GENERATOR, path.join(REPO, 'vivodepot-lesen.html')];

const BEGIN = '/* QR-TEILE:BEGIN — generierter Bereich (tools/build-qr-teile.js); Quelle: vivodepot.html qrTeilePacken */';
const ENDE = '/* QR-TEILE:END */';

/* Ein Block aus dem Kern, von einer Ankerzeile bis zu einer Endzeile; der Anfang MUSS genau einmal vorkommen. */
function block(quelle, von, bis) {
  const a = quelle.indexOf(von);
  if (a < 0) throw new Error('Anker nicht gefunden: ' + von.slice(0, 60));
  if (quelle.indexOf(von, a + 1) >= 0) throw new Error('Anker mehrdeutig: ' + von.slice(0, 60));
  const b = quelle.indexOf(bis, a);
  if (b < 0) throw new Error('Endanker nicht gefunden: ' + bis.slice(0, 60));
  return quelle.slice(a, b + bis.length);
}

function qrTeileAusKern(kernQuelle) {
  const zerleger = block(kernQuelle, 'const QR_TEIL_MAX = ', "rahmen: 'VDQR|' + gid + '|' + (idx + 1) + '/' + gesamt + '|' + teil,\n  }));\n}");
  const grenze = block(kernQuelle, 'const ANLASS_QR_TEILE_MAX = ', '\n').trimEnd();
  return { zerleger, grenze };
}

function studioRegion(teile) {
  const einruecken = (t) => t.split('\n').map((z) => (z ? '  ' + z : z)).join('\n');
  return [
    BEGIN,
    '/* WÖRTLICH aus vivodepot.html erzeugt — nicht von Hand bearbeiten. Der Kern setzt die Serie zusammen; dies ist sein Zerleger,',
    '   damit beide Seiten denselben Rahmen sprechen. Erreichbar allein über `KERN_QR_TEILE`. */',
    'const KERN_QR_TEILE = (function () {',
    einruecken(teile.grenze),
    einruecken(teile.zerleger),
    '  return Object.freeze({ qrTeilePacken, TEIL_MAX: QR_TEIL_MAX, TEILE_MAX: ANLASS_QR_TEILE_MAX, RUHEZONE_MODULE: QR_RUHEZONE_MODULE });',
    '})();',
    ENDE,
  ].join('\n');
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0) throw new Error('QR-TEILE-Marker fehlen in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const iG = process.argv.indexOf('--generator');
  const nurGenerator = iG >= 0 && process.argv[iG + 1] ? path.resolve(process.argv[iG + 1]) : null;
  const region = studioRegion(qrTeileAusKern(fs.readFileSync(KERN, 'utf8')));
  let drift = false;
  for (const ziel of (nurGenerator ? [nurGenerator] : ZIELE)) {
    const q = fs.readFileSync(ziel, 'utf8');
    const neu = regionErsetzen(q, region, path.basename(ziel));
    if (neu === q) { console.log('build-qr-teile: kein Drift in ' + path.basename(ziel) + ' — der Zerleger ist derselbe.'); continue; }
    if (check || nurGenerator) {
      console.error('build-qr-teile: DRIFT — ' + path.basename(ziel) + ' (QR-TEILE-Bereich)');
      drift = true; continue;
    }
    fs.writeFileSync(ziel, neu);
    console.log('build-qr-teile: Bereich geschrieben in ' + path.basename(ziel) + ' (' + region.split('\n').length + ' Zeilen).');
  }
  if (drift) { console.error('  Abhilfe: node tools/build-qr-teile.js'); process.exit(1); }
}

if (require.main === module) main();
module.exports = { qrTeileAusKern, studioRegion, regionErsetzen, BEGIN, ENDE, GENERATOR, KERN };
