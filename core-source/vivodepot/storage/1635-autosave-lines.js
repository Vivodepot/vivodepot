/* Die Zeilen der Felder, die sich beim letzten Falten geändert haben (Durchgang als fremde Nutzerin, 24.11.2026, I5): das Datum in drei
   Feldern schreibt sein verstecktes Feld schon beim Tippen; gefaltet wird es oft erst beim Verlassen des NÄCHSTEN Felds, und die Ansage
   nannte dann dessen Namen („Geburtsjahr …“ statt „Geburtsdatum“). Nur wenn keines der geänderten Felder im Inhalt steht, zählt die Zeile
   des auslösenden Felds. */
let _zuletztGefalteteFelder = [];
function _autosaveZeilen(zielEl, geaenderteIds, finde) {
  const zeilen = [];
  for (const fid of (geaenderteIds || [])) {
    const el = finde(fid);
    const z = el && el.closest && el.closest('.feld-zeile');
    if (z && zeilen.indexOf(z) === -1) zeilen.push(z);
  }
  if (!zeilen.length) { const z = zielEl && zielEl.closest && zielEl.closest('.feld-zeile'); if (z) zeilen.push(z); }
  return zeilen;
}
