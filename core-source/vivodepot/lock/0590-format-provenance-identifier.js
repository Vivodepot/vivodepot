// Die gespeicherte Form für einen Weg: `export:<id>@<version>`. Ein unbekannter Weg behält
// seinen Namen unverändert — ein Protokoll-Eintrag wird nie verworfen, nur weil sein Format
// heute nicht mehr im Register steht.
function formatHerkunftKennung(wegId) {
  const def = formatKennungAufloesen(wegId);
  return 'export:' + (def ? formatKennung(def) : String(wegId == null ? '' : wegId));
}
