/* U2-ADR-467: der Wert einer bisherigen Anschriftzeile der Identität für eine Ausgabe, die nach ihr fragt. `null`: das Feld ist
   keine solche Zeile. Sonst die Zeile nach `anschriftFuerAusgabe` (Teile vor der Zeile), leer, wenn nichts eingetragen ist. */
function _bisherigeZeileAusTeilen(sektorId, fdef) {
  if (!fdef || !Array.isArray(fdef.ersetztDurch) || !fdef.ersetztDurch.length) return null;
  if (sektorId !== bereichMitRolle('adresseFelder')) return null;   // die Identität, über ihre Rolle gefunden
  const line = (_BEREICH_ORTE.anschriftAlt || []).indexOf(fdef.id);   // the former lines: street, then town (as in anschriftFuerAusgabe)
  if (line < 0) return null;
  const a = anschriftFuerAusgabe(sektorId);
  return (line === 0 ? a.strasseNr : a.plzOrt) || '';
}
