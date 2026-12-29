function modulKarteHerkunft(m) {
  const km = _MODUL_KARTE[m.id];
  /* U2-ADR-326 — RUECKFALL auf die Angabe des Moduls selbst. Ohne ihn rendert ein Modul ohne
     Eintrag in `_MODUL_KARTE` einen LEEREN `<span class="regal-herkunft">` — sichtbar als Loch in
     der Karte. Das fiel nicht auf, solange es genau ein eingelassenes Logikmodul gab und dieses
     einen Eintrag hatte. Eine Kennung im Kern je Template waere genau das, was dieser Zug
     abschafft: die Herkunft steht im Modul, also wird sie dort gelesen. */
  if (!km) {
    /* U2-ADR-332 — die Quelle ist `data.logikModule[].herkunft`, NICHT `reg.generator.herkunft`.
       Der Rueckfall aus U2-ADR-326 las den zweiten Pfad; den gibt es an keinem Modul (gemessen:
       `generator` fuehrt datenLesen/optLabel/istSentinel/refmNamen/rolleLabel/eingangsformel/
       abschnitte, kein `herkunft`). Er lief nie ins Leere AUFFAELLIG, weil derselbe Zug die
       einzige Karte, die ihn gebraucht haette, per Bereichsfilter unsichtbar machte. Ein toter
       Rueckfall unter einer unsichtbaren Karte: zwei Fehler, die sich gegenseitig verdeckten. */
    const roh = _logikModuleAlle(data)
      .find((x) => x && x.id === m.id);
    const eigene = roh && roh.herkunft;
    /* Sprachneutrale Marke, erst HIER gegen STRINGS aufgeloest — die Regel aus dem Absatz ueber
       `_MODUL_KARTE`. Ein fremdes Modul, das eine eigene Herkunft mitbringt, zeigt sie wortwoertlich.
       Befund VIVODEPOT-MARKE-AUS-SELBSTAUSKUNFT (05.10.2026): `herkunft: 'vivodepot'` steht in der Datei und kann in jedem
       Modul stehen. Die Marke gibt es nur, wenn das Modul nach INHALT ab Werk ist (_abWerkGleich); sonst gar keine Zeile,
       auch nicht der Rohtext — ein fremdes Modul weist sich nie als Produktauszug aus. */
    const eigeneText = (typeof eigene === 'string') ? eigene.trim() : '';
    const abWerk = (Array.isArray(_abWerkLogikModule) && _abWerkLogikModule.indexOf(roh) >= 0) || _abWerkHerkunft(roh);   // Saat dieses Produkts oder nach Inhalt
    if (eigeneText.toLowerCase() === 'vivodepot') return abWerk ? STRINGS.vivodepotAuszugBadge : '';
    return eigeneText;
  }
  if (km.herkunft === 'amtlich') return STRINGS.amtlicherWortlautBadge;
  if (km.herkunft === 'eigenhaendig') return STRINGS.eigenhaendigBadge;
  return km.herkunft;
}
