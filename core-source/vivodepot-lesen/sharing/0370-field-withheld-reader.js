// Datenlesen-Primitiv — SICHERHEITSKRITISCH: prüft feldIstSensibel/unterfeldIstSensibel VOR
// jedem Lesen (anders als der Kern, der das erst beim Export tut — die Lese-App hat keine
// "eigene Sicht der Bürgerin", jede Sicht hier ist eine dritte Person, s. Befund 2). Ein
// sensibles Quellfeld liefert `undefined` — dieselbe Wirkung wie "nie eingetragen".
/* OHNE DEFINITION = ZURÜCKGEHALTEN (23.12.2026, VD-SEC-058 in der Lese-App): kennt weder die Datei noch die Lese-App ein Feld, sagt niemand, ob es
   geschützt ist. Es zählt dann als geschützt, in jedem Lesetyp; eine Freigabe der Person gilt auch hier. */
function _feldZurueckgehaltenLesen(sektorId, feldId) {
  return feldIstSensibel(_feldDefOderQuelleLesen(sektorId, feldId) || { id: feldId, sensibel: true }, sektorId);
}
function _unterfeldZurueckgehaltenLesen(sektorId, listeId, zeile, ufId) {
  if (_feldZurueckgehaltenLesen(sektorId, listeId)) return true;   // eine als Ganzes geschützte Liste gibt keine Spalte heraus, wie im Bereich
  return unterfeldIstSensibel(sektorId, listeId, zeile, _unterfeldDefOderQuelleLesen(sektorId, listeId, ufId) || { id: ufId, sensibel: true });
}
