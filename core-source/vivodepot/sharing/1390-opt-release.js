// Die Freigabe der Person für genau diese Ausgabe: `inklSensibel` (Bereichs-Wege) oder `sensibel` (Format-Optionen).
function optFreigabe(opt) {
  return !!(opt && (opt.inklSensibel || opt.sensibel));
}
