/* Schlüssel des Depots, die zu einem Thema gehören: Das Thema meldet Namen und Anfangsstand an, der Kern kennt den Namen nicht. Ein so
   angemeldeter Schlüssel wird im Vollexport zurückgehalten und beim Umzug mitgenommen (Listen VOLLEXPORT_… und VOLLIMPORT_…). Angemeldet
   wird nur aus dem Kern selbst. Den Namen kann ein Inhalts-Modul ab Werk nennen, das der Bau prüft (card), nie ein Depot. */
const _DEPOT_SCHLUESSEL_THEMEN = new Map();
function _depotSchluesselAnmelden(schluessel, leer) {
  if (!/^[a-z][A-Za-z]+$/.test(schluessel) || typeof leer !== 'function' || _DEPOT_SCHLUESSEL_THEMEN.has(schluessel)) throw new Error('depot-schluessel-ungueltig');
  _DEPOT_SCHLUESSEL_THEMEN.set(schluessel, leer);
}
