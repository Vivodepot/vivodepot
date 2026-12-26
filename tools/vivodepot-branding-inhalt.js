#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Vivodepots eigene Marke als expliziter Datenwert (U2-ADR-296, 05.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   Bislang war „Vivodepot" im Gerüst nur die ABWESENHEIT eines Branding-Moduls —
   die im Stylesheet fest eingetragenen Werte (`--salbei-dunkel`, `--gold`,
   „Inter"), nie ein Datensatz, der dieselbe `brandingModulPruefen`-Prüfung
   durchläuft wie ein fremdes Institutions-Branding. „Alles ist modular" gilt
   erst, wenn auch die EIGENE Marke ein Modul ist, kein impliziter Rest.

   EINE QUELLE: das Marken-Modul `tools/marken/vivodepot-marke.json`, das jedes Rezept in die Region
   AB_WERK_BRANDING_PRODUKT setzt (seit 22.12.2026 steht die Marke nicht mehr im Kern; vorher las dieses
   Werkzeug die Konstante AB_WERK_BRANDING, U2-ADR-384). Im Produkt läuft dasselbe Modul durch dieselbe
   `brandingModulPruefen` wie ein fremdes Institutions-Branding, nur ohne Signatur.

   Signiert NICHTS. Fasst keinen Schlüssel an. Nur Dateninhalt — derselbe
   Grundsatz wie tools/betriebssatz-aufbereiten.js.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const VIVODEPOT_BRANDING = Object.freeze(JSON.parse(fs.readFileSync(path.join(__dirname, 'marken', 'vivodepot-marke.json'), 'utf8')));

if (require.main === module) {
  console.log(JSON.stringify(VIVODEPOT_BRANDING, null, 2));
}

module.exports = { VIVODEPOT_BRANDING };
