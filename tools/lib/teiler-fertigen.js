#!/usr/bin/env node
'use strict';
/* teiler-fertigen.js — die Seite „Schlüssel teilen“ bekommt Texte, Gestaltung und Marke aus Modulen (22.12.2026).
   In der Quelldatei stehen zwei Regionen leer: TEILER-ERSCHEINUNG und TEILER-MODULE. Was das Rezept (modulTyp teilerAbWerk) nennt,
   setzt der gemeinsame Schritt tools/lib/seite-fertigen.js ein. Eigene Angaben des Rezepts:
     schluesselInhaber  wessen Schlüssel geteilt wird; steht auf dem Anteilsblatt
     kennungVorgabe     Vorbelegung des Feldes „Kennung des Schlüssels“
     dateiPraefix       Anfang der Dateinamen beim Sichern
   Die Krypto-Funktionen der Seite liest und ändert dieser Schritt nicht.

   Aufruf:  node tools/lib/teiler-fertigen.js --ziel <datei.html> [--rezept <datei.json>] [--module <ordner>] */
const path = require('node:path');
const { seitenFertigung, cssBauen } = require('./seite-fertigen.js');

const REPO = path.join(__dirname, '..', '..');
const REZEPT_OEFFENTLICH = path.join('tools', 'lib', 'teiler-rezept-oeffentlich.json');
const TEILER = seitenFertigung({ name: 'TEILER', werkzeug: 'tools/lib/teiler-fertigen.js', quelle: path.join(REPO, 'vivodepot-schluessel-teilen.html'),
  rezeptPraefix: 'teiler', rezeptTyp: 'teilerAbWerk', erscheinungTyp: 'erscheinungsbild-teiler', angaben: ['schluesselInhaber', 'kennungVorgabe', 'dateiPraefix'] });

/* Das Rezept dieses Baums: das im Modulordner, sonst das öffentliche. */
const rezept = () => TEILER.rezeptFinden() || path.join(REPO, REZEPT_OEFFENTLICH);

module.exports = { ...TEILER, cssBauen, REZEPT_OEFFENTLICH, rezept };

if (require.main === module) process.exitCode = TEILER.befehl(process.argv.slice(2));
