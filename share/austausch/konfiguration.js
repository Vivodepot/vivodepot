'use strict';
/* Konfiguration der Austausch-Brücke: die Herkünfte der Anwendung, deren Auftrag die Brücke unter dem Namen der Marke zeigt. Dieselbe
   Liste wie bei der Pod-Brücke, aus share/betrieb.json (Probe tests/austausch-bruecke-quelltext.test.js). Außer ihnen nimmt sie nur
   'null' an, mit Warnung. Dazu der Name der Marke, das Gebietsschema und die Texte (share/austausch/sprachen/). */
/* SEITEN-MODULE:BEGIN — leer in der Quelle; tools/lib/seiten-fertigen.js setzt Herkünfte, Marke und Texte vor der Auslieferung ein */
const SEITEN_MODULE = null;
/* SEITEN-MODULE:END */
if (!SEITEN_MODULE) throw new Error('seiten-module-fehlen');
(function (wurzel) {
  wurzel.VD_AUSTAUSCH_KONFIG = Object.freeze(Object.assign({}, SEITEN_MODULE, { herkuenfte: Object.freeze(SEITEN_MODULE.herkuenfte) }));
  if (typeof module === 'object' && module.exports) module.exports = wurzel.VD_AUSTAUSCH_KONFIG;
})(typeof self !== 'undefined' ? self : globalThis);
