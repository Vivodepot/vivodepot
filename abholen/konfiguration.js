'use strict';
/* Konfiguration der Abholseite: der Name der Marke. Er steht als client_name in der Registrierung bei der Einrichtung (smart-patient.js)
   und als Ausführende in der Herkunftsangabe der Sammlung (abholen-daten.js). Texte lädt die Seite selbst aus abholen/sprachen/. */
/* SEITEN-MODULE:BEGIN — leer in der Quelle; tools/lib/seiten-fertigen.js setzt die Marke vor der Auslieferung ein */
const SEITEN_MODULE = null;
/* SEITEN-MODULE:END */
if (!SEITEN_MODULE) throw new Error('seiten-module-fehlen');
self.VD_ABHOLEN_KONFIG = Object.freeze(SEITEN_MODULE);
