#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   formate-einbacken.js — die Register tragen die Formatvorlagen aus der einen Quelle
   ────────────────────────────────────────────────────────────────────────────
   Umbauplan Gestaltung, Schritt 5 (Anschließen). Die Quelle ist tools/erscheinung/vd-formate.css: gebacken aus
   tools/erscheinung/definition.json (vorlagen) und dem Erscheinungsbild-Modul durch tools/gestaltung-definition.js.
   Dieser Baustein ändert an der Quelle nichts und schreibt keine Datei: die Register-Erzeuger (Feldregister,
   tools/bausteinregister-bauen.js) holen sich formateZeilen() beim Bau und setzen die Region Zeichen für Zeichen in ihr
   Stilblatt. Die Wurzel ist die Klasse .vd-formate am <body> der Seite.
   Die Lese-App backt nach dem Muster des Kopfs (formateErzeugen, Region LESEN-FORMATE), die Teilen-Seiten über
   tools/teilen-erscheinung-backen.js; beide nicht über diesen Baustein. Er bleibt, solange formateZeilen() die Quelle
   unverändert liest und nicht selbst backt (Entscheid Gestaltung, 30.11.2026).
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const QUELLE = path.join(__dirname, 'erscheinung', 'vd-formate.css');
const BEGIN = '/* VD-FORMATE-REGION:BEGIN — eingebacken von tools/formate-einbacken.js aus tools/erscheinung/vd-formate.css, nicht von Hand ändern */';
const ENDE = '/* VD-FORMATE-REGION:END */';

function quelleLesen(quelle = QUELLE) { return fs.readFileSync(quelle, 'utf8').replace(/\n+$/, ''); }

/* Die Region als Zeilen (für die Register-Erzeuger, die ihr <style> zeilenweise bauen). */
function formateZeilen(quelle) { return [BEGIN, ...quelleLesen(quelle).split('\n'), ENDE]; }
function regionErzeugen(quelle) { return formateZeilen(quelle).join('\n') + '\n'; }

module.exports = { formateZeilen, regionErzeugen, BEGIN, ENDE, QUELLE };
