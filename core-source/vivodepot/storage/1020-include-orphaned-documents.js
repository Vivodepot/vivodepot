/* Jede Mappe-Datei, auf die weder ein Dokument (mappeRef) noch ein Feld zeigt, bekommt einen Dokument-Datensatz. Löscht
   nichts, ändert keine Datei; ein zweiter Lauf findet nichts mehr (idempotent). Läuft bei jedem Öffnen, ohne Versions-Tor
   (wie Stufe 94): so bekommt auch eine Datei, die ein älterer Weg ohne Datensatz abgelegt hat, beim nächsten Öffnen ihren.
   Bereich „allgemein“ wird kein Bereich des Dokuments (Entscheidung E2, 07.11.2026). */
function dokumenteVerwaisteAufnehmen(d) {
  const q = d || data;
  if (!q || !Array.isArray(q.mappe) || !q.mappe.length) return 0;
  const reg = _dokumenteRoot(q);
  if (!reg) return 0;
  const belegt = _mappeVerweiseInFeldern(q);
  for (const doc of reg) if (doc && doc.mappeRef && typeof doc.mappeRef.ref === 'string') belegt.add(doc.mappeRef.ref);
  let neu = 0;
  for (const m of q.mappe) {
    if (!m || typeof m.id !== 'string' || belegt.has(m.id)) continue;
    dokumentAnlegen({
      name: String(m.beschriftung || m.dateiname || ''),
      sektorId: (m.bereich && m.bereich !== MAPPE_BEREICH_DEFAULT) ? String(m.bereich) : '',
      mappeRef: { ref: m.id, override: null },
      sensibel: m.sensibel === true,
      quelle: 'migration',
      erstelltAm: m.hinzugefuegtAm || undefined,
    }, undefined, q);
    belegt.add(m.id);
    neu++;
  }
  return neu;
}
