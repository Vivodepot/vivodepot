/* Schalter „powered by aus“ (U2-ADR-473 W2, Abstimmung 18.10.2026). Gilt NUR, wenn das Modul durch die Signaturprüfung kam: es
   stammt aus `_vorDepotZielGecached` (allein `modulEinlassenGeprueft` füllt es, Register `nurGeprueft`), besteht
   `brandingModulPruefen` erneut und ist die Marke, die gerade gilt. Ein Vertrauensfeld am Modul liest er nicht: die Zugehörigkeit
   zu dieser Liste ist der Beleg. Eine Depot-Datei (auch eine, die die Marken selbst behauptet) und jedes unsignierte Modul lassen
   den Hinweis an. Wirkt allein auf die App-Hinweise in der
   Seitenleiste und am Herkunftsort der Seite „Über und Hinweise“ (`renderSidebar`, `herkunftsortHTML`); `_ausgabeErstelltMit` liest ihn nie (tests/branding-v2-powered-by-schalter.test.js). */
function _herkunftHinweisAppAus() {
  try {
    const liste = (_vorDepotZielGecached && Array.isArray(_vorDepotZielGecached.brandingModule)) ? _vorDepotZielGecached.brandingModule : [];
    const m = liste.length ? liste[liste.length - 1] : null;
    if (!m) return false;
    const r = brandingModulPruefen(m);
    return !!(r.gueltig && r.branding.poweredByAus === true && r.branding.name && r.branding.name === _markeName());
  } catch (e) { return false; }
}
