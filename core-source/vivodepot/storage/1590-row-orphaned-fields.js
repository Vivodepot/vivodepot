/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-111 — der Wechselmoment: EIN Prädikat, zwei Aufrufer
   ────────────────────────────────────────────────────────────────────────
   BEFUND (26.07.2026, empirisch mit Positivkontrolle): eine Instrument-Zeile vom Typ
   `enduring-power-of-attorney` mit gefülltem `zvr_nummer`, Typ auf `testament` gewechselt — der Wert
   BLEIBT gespeichert, die Sichtbarkeit kippt von `true` auf `false`, und NIEMAND FRAGT.
   Gemessen sind 41 Unterfelder, die so verwaisen können; elf davon kamen mit U2-ADR-109
   an einem einzigen Nachmittag dazu.

   GENERISCH, NICHT FELDWEISE — das ist die tragende Entscheidung. Das Prädikat hängt am
   Ereignis „Leitfeld ändert sich" und liest die Felddefinition; es kennt keine Feldliste.
   Damit ist die 41 eine Aussage über die FLÄCHE, nicht über den Aufwand, und der
   zweiundvierzigste Fall ist automatisch gedeckt. Wäre der Handler feldweise, wäre die
   Zahl ein Kostenfaktor — und der Zuschnitt falsch.

   ES WIRD NICHTS GELÖSCHT. Das Datenmodell-Gesamtkonzept trägt die Regel bereits:
   Bürgerdaten werden nie gelöscht, Werte entfallener Felder bleiben liegen, nur ihre
   Erfassungs-UI entfällt. Der Wechselmoment ist darum eine SICHTBARKEITS-Ankündigung,
   keine Verlust-Ankündigung — und der Import landet in genau demselben Zustand.
   Ein Mechanismus, zwei Wege dorthin.
   ════════════════════════════════════════════════════════════════════════ */
function zeileVerwaisteFelder(feld, zeile) {
  const raus = [];
  if (!feld || !Array.isArray(feld.unterFelder) || !zeile || typeof zeile !== 'object') return raus;
  for (const u of feld.unterFelder) {
    if (!u.sichtbarWenn && !u.verborgenWenn) continue;      // ohne Gate kann nichts verwaisen
    if (!feldEingetragen(u, zeile[u.id])) continue;         // leer → nichts zu verlieren
    if (feldSichtbar(u, zeile, feld.unterFelder)) continue;                   // sichtbar → in Ordnung
    raus.push({ id: u.id, label: u.label });
  }
  return raus;
}
