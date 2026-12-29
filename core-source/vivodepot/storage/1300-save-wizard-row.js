
// Eine Zeile speichern: Wert aus IHREM Container lesen, prüfen, ins Ziel schreiben. Liefert das Resultat von wizardSchrittSetzen.
function _wizardZeileSpeichern(def, i) {
  const c = document.getElementById('content');
  const zeile = c && c.querySelector ? c.querySelector('[data-wiz-idx="' + i + '"]') : null;
  if (!zeile) return null;
  const schritt = def.schritte[i];
  const wert = _feldWertAusEditor(zeile, schritt.feld);
  if (wert === undefined) return null;
  // Unverändert gegenüber dem Gespeicherten: kein zweiter Stempel (eine Eingabe sichert beim Verlassen der Zeile, der Ausstieg danach nicht noch einmal).
  const roh = (wizardTascheLesen(wizardSchrittZiel(def, schritt)) || {})[schritt.feld.id];
  const gleich = (a, b) => (typeof a === 'string' && typeof b === 'string') ? a.trim() === b.trim() : JSON.stringify(a) === JSON.stringify(b);
  if (_wizWertBelegt(roh) && gleich(wert, roh)) return { ok: true, unveraendert: true };
  return wizardSchrittSetzen(def.id, i, wert, true);
}
