'use strict';
/* Konfiguration der Pod-Brücke (Nachtrag zu U2-ADR-512, Stufe 2). herkuenfte: die Herkünfte der Anwendung, eingesetzt beim Bau. Ihre
   Übergabe lässt die Brücke unter dem Namen der Marke bestätigen. Außer ihnen nimmt sie nur 'null' an (vom Stick, aber ebenso jede
   sandbox- oder data:-Seite), dann mit dem Satz „ohne erkennbare Herkunft“ und einer Warnung; jede andere Herkunft verwirft sie.
   Dazu die Texte (pod/sprachen/), das Gebietsschema, unter geheimwoerter die Wörter aller Sprachen für Schlüssel und Passwort (lws.js) und unter vokabular die Adressen des Feldregisters und der Standards (LWS, DPV) für lws.js. */
/* SEITEN-MODULE:BEGIN — leer in der Quelle; tools/lib/seiten-fertigen.js setzt Herkünfte, Texte und Vokabular vor der Auslieferung ein */
const SEITEN_MODULE = null;
/* SEITEN-MODULE:END */
if (!SEITEN_MODULE) throw new Error('seiten-module-fehlen');
(function (wurzel) {
  wurzel.VD_POD_KONFIG = Object.freeze(Object.assign({}, SEITEN_MODULE, { herkuenfte: Object.freeze(SEITEN_MODULE.herkuenfte) }));
  if (typeof module === 'object' && module.exports) module.exports = wurzel.VD_POD_KONFIG;
})(typeof self !== 'undefined' ? self : globalThis);
