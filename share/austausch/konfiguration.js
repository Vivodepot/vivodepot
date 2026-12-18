'use strict';
/* Konfiguration der Austausch-Brücke: die Herkünfte der Anwendung, deren Auftrag die Brücke als „Vivodepot“ zeigt. Dieselbe Liste wie
   pod/konfiguration.js (Probe tests/austausch-bruecke-quelltext.test.js). Außer ihnen nimmt sie nur 'null' an, mit Warnung. */
self.VD_AUSTAUSCH_KONFIG = Object.freeze({
  herkuenfte: Object.freeze(['https://privat-de.vivodepot.org', 'https://privat-en.vivodepot.org', 'https://pro-de.vivodepot.org', 'https://pro-en.vivodepot.org'])
});
