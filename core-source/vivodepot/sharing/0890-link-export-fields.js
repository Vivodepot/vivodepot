/* VERWEIS-ZWECKE-KERN:END */
// Reine Filterfunktion: Register-Eintrag + Zweck → nur die erlaubten Felder. `kontextWert` (fach/
// stelle) ist KEIN Register-Feld — wird separat unter `_kontext` angehängt, damit Aufrufer ihn von
// echten Register-Feldern unterscheiden können. null, wenn Zweck/Eintrag fehlt (nichts geht mit).
function verweisExportFelder(zweck, entitaet, registerEintrag, kontextWert) {
  const erlaubt = _eigenerWert(_eigenerWert(VERWEIS_ZWECKE, zweck) || {}, entitaet === 'institution' ? 'institution' : 'person');
  if (!Array.isArray(erlaubt) || !registerEintrag || typeof registerEintrag !== 'object') return null;
  const out = {};
  for (const k of _VERWEIS_FELDER) {
    if (erlaubt.indexOf(k) >= 0 && registerEintrag[k]) out[k] = registerEintrag[k];
  }
  // U2-ADR-467: die Anschrift einer Person über die eine Leseregel — Teile, sonst die bisherige Zeile; nie die rohe Zeile allein.
  if (erlaubt.indexOf('adresse') >= 0 && entitaet !== 'institution') { const z = anschriftFuerAusgabe(registerEintrag).zeile; if (z) out.adresse = z; else delete out.adresse; }
  if (kontextWert) out._kontext = kontextWert;
  return out;
}
// Browser-Brücke (docx-Ebene): löst roh (ref-Objekt {ref,override}) auf den Register-Eintrag auf,
// filtert per verweisExportFelder, formt einen Anzeige-String „Name · Art · Telefon · Adresse ·
// Kontext". Freitext-Override (keine Register-Person/-Institution) liefert NUR den Freitext zurück —
// für ihn gibt es kein Register, also keine Anreicherung, kein Datenschutz-Risiko.
function _verweisExportZeile(entitaet, zweck, roh, kontextWert) {
  if (!roh) return '';
  if (typeof roh === 'string') return roh;
  if (typeof roh.override === 'string' && roh.override) return roh.override;
  if (!roh.ref) return '';
  const eintrag = (entitaet === 'institution')
    ? (data && Array.isArray(data.institutionen) ? data.institutionen : []).find(x => x.id === roh.ref)
    : (data && Array.isArray(data.menschen) ? data.menschen : []).find(m => m.id === roh.ref);
  if (!eintrag) return '';
  const gefiltert = verweisExportFelder(zweck, entitaet, entitaet === 'institution' ? eintrag
    : Object.assign({}, eintrag, { name: personNameZurAusgabe(eintrag.id, eintrag.name, data) }), kontextWert);
  if (!gefiltert) return '';
  /* Die Art einer Institution ist eine Kennung ('krankenkasse'), keine Beschriftung — sie stand als Rohwert in der Notfall-Ansicht
     („Beispielkasse · krankenkasse", 26.09.2026). Angezeigt wird die Beschriftung; eine unbekannte Kennung fällt weg. */
  const art = gefiltert.art ? (entitaet === 'institution' ? institutionsArtLabel(gefiltert.art) : gefiltert.art) : null;
  const teile = [gefiltert.name, art, gefiltert.tel, gefiltert.adresse].filter(Boolean);
  if (gefiltert._kontext) teile.push(gefiltert._kontext);
  return teile.join(' · ');
}
