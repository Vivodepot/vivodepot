#!/usr/bin/env node
'use strict';
/* Der Grundstil der Haupt-App: der Text der Stilelemente „design-system“ und „schutz-stil“ (23.12.2026, „Alles raus aus dem Kern“).
   Quelle sind tools/erscheinung/grundstil/design-system.css und schutz-stil.css, Ziel ist grundstil-modul.json daneben. Der
   Produktbau setzt beide Texte in die im Repo leeren Stilelemente ein (_grundstilAufText, tools/lib/produkt-text-erzeugen.js).
   Eigener Modultyp, damit kein Erscheinungsbild-Modul den Schutz-Stil tragen oder ersetzen kann.
     node tools/grundstil-modul.js            baut das Modul
     node tools/grundstil-modul.js --check    Exit 1, wenn das Modul nicht dem Bau aus den Quellen entspricht */
const fs = require('node:fs');
const path = require('node:path');

const ORDNER = path.join(__dirname, 'erscheinung');
const ZIEL = path.join(ORDNER, 'grundstil', 'grundstil-modul.json');
const teil = (name) => fs.readFileSync(path.join(ORDNER, 'grundstil', name + '.css'), 'utf8');

function grundstilBauen() {
  return JSON.stringify({ modulTyp: 'grundstil', id: 'vivodepot', designSystem: teil('design-system'), schutz: teil('schutz-stil') }, null, 2) + '\n';
}

/* Derselbe Weg für das Studio: seine Regeln, die kein Erscheinungsbild-Modul tragen darf (studio-geruest.css), und sein Schutz-CSS
   (studio-schutz.css). Eigener Modultyp, eingesetzt von tools/lib/studio-fertigen.js. */
const ZIEL_STUDIO = path.join(ORDNER, 'grundstil', 'studio-grundstil-modul.json');
function studioGrundstilBauen() {
  return JSON.stringify({ modulTyp: 'grundstil-studio', id: 'studio', geruest: teil('studio-geruest'), schutz: teil('studio-schutz') }, null, 2) + '\n';
}

module.exports = { grundstilBauen, ZIEL, studioGrundstilBauen, ZIEL_STUDIO };

if (require.main === module) {
  const beide = [[ZIEL, grundstilBauen()], [ZIEL_STUDIO, studioGrundstilBauen()]];
  if (process.argv.includes('--check')) {
    const alt = beide.filter(([ziel, soll]) => !fs.existsSync(ziel) || fs.readFileSync(ziel, 'utf8') !== soll).map(([ziel]) => path.basename(ziel));
    if (!alt.length) console.log('✓ Grundstil-Module = Bau aus tools/erscheinung/grundstil/');
    else console.error('✗ ' + alt.join(', ') + ': nicht der Bau aus den Quellen — neu bauen: node tools/grundstil-modul.js');
    process.exit(alt.length ? 1 : 0);
  }
  for (const [ziel, soll] of beide) fs.writeFileSync(ziel, soll);
}
