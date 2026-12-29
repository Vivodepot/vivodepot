// Die Herkunft eines Felds in einer kurzen Zeile, aus dem jüngsten Stempel (14.11.2026: Herkunft statt „Ihre Angabe“).
// Eingelesen: die Quelle (oder die bestätigende Stelle); selbst eingetragen: wer eingetragen hat; ohne Stempel: keine Zeile (Depot aus der Zeit vor dem Vermerk oder eingelesen ohne Eintragsverlauf),
// denn der Eintrag entstand vor der Herkunftserfassung. Es wird nichts geraten. Die Herkunft gilt je Feld, nicht je Listeneintrag.
function herkunftKurzText(sektorId, feldId) {
  const st = _letzterStempel(sektorId, feldId);
  if (!st) return '';   // ohne Stempel keine Herkunftszeile (17.11.2026), die Daten bleiben
  if (st.eingabeArt === 'import') {
    const q = (st.bestaetigtVon && st.bestaetigtVon.anbieterName) ? String(st.bestaetigtVon.anbieterName).trim() : String(st.quelle || '').trim();
    if (q) return STRINGS.sucheHerkunftQuelle.replace('%s', q);
    const e = String(STRINGS.urheberEingelesen || '');
    return e.charAt(0).toUpperCase() + e.slice(1);
  }
  const zeile = STRINGS.sucheHerkunftEingetragen.replace('%s', stempelName(st) || STRINGS.urheberUnbekannt);
  return actsForOther(st) ? zeile + ' (' + _actingText('mark') + ')' : zeile;
}
// Was ein Suchtreffer über die Herkunft einer Angabe zeigt (17.11.2026): nur Eingelesenes trägt Zeichen und Stelle. Selbst
// Eingetragenes wird nicht gekennzeichnet — keine Zeile „Eingetragen von …“, keine Initiale, kein Icon.
function sucheHerkunft(sektorId, feldId) {
  const st = _letzterStempel(sektorId, feldId);
  if (!st || st.eingabeArt !== 'import') return { initiale: '', herkunftZeile: '' };
  return { initiale: herkunftInitiale(sektorId, feldId), herkunftZeile: herkunftKurzText(sektorId, feldId) };
}
/* E3 (19.12.2026, Dummy 4): die Herkunft eines Felds klein unter dem Feld im Eintrag. Wie in der Suche und an den Fristen (Entscheidung zur
   Anzeige 17.11.2026) trägt nur Eingelesenes Zeichen und Stelle; selbst Eingetragenes bekommt keine Zeile. Ohne Stempel keine Zeile. */
function feldHerkunftZeileHTML(sektorId, feldId) {
  const h = sucheHerkunft(sektorId, feldId);
  if (!h || !h.herkunftZeile) return '';
  return '<p class="feld-herkunft" data-feld-herkunft="' + escapeAttr(feldId) + '"><span class="herkunft-zeichen" role="img" aria-label="' +
    escapeAttr(STRINGS.urheberEingelesen) + '"></span>' + escapeHTML(h.herkunftZeile) + '</p>';
}
// Das Quellen-Icon eines Treffers (U-8, D98, 16.11.2026): die Initiale derselben Herkunft, die herkunftKurzText nennt — bei
// eingelesenen Werten der Aussteller, sonst wer eingetragen hat. Ohne Stempel oder ohne Namen: leer (das Icon zeigt dann die Person).
function herkunftInitiale(sektorId, feldId) {
  const st = _letzterStempel(sektorId, feldId);
  if (!st) return '';
  const name = st.eingabeArt === 'import'
    ? ((st.bestaetigtVon && st.bestaetigtVon.anbieterName) ? String(st.bestaetigtVon.anbieterName) : String(st.quelle || ''))
    : String(stempelName(st) || '');
  const z = name.trim().charAt(0);
  return z ? z.toLocaleUpperCase() : '';
}
