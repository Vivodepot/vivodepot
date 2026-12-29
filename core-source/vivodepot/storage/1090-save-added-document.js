/* D1: speichert ein hinzugefügtes Dokument. Mit Datei: erst die Datei in die Mappe (die Grenze prüft mappeEintragHinzufuegen und
   wirft vor dem Ablegen), dann der Datensatz mit Verweis. Scheitert der Datensatz, nimmt dokumenteVerwaisteAufnehmen die Datei beim
   nächsten Öffnen auf; nichts geht verloren. Der Ort geht ins eigene Register. Ohne Name: { fehler: 'name' }, nichts wird angelegt. */
function dokumentHinzufuegenSpeichern(sektorId, angaben, vorschlag, jetzt) {
  // Die Angaben des Blatts sind ein anderer Gegenstand als ein Feld des Schemas: `opt` (tools/sensibel-direktlesung-pruefen.js).
  const opt = angaben || {};
  const name = String(opt.name || '').trim();
  if (!name) return { fehler: 'name' };
  const monate = parseInt(opt.monate, 10) || 0;
  let mappeId = null;
  if (vorschlag) mappeId = mappeEintragHinzufuegen(Object.assign({}, vorschlag, { beschriftung: name, bereich: sektorId, sensibel: opt.sensibel === true }));
  let doc;
  try {
    doc = dokumentAnlegen({
    name, sektorId, quelle: 'eigen',
    gueltigAb: opt.gueltigAb || null,
    pruefIntervallMonate: monate > 0 ? monate : undefined,
    adresse: String(opt.adresse || '').trim(), partei: String(opt.partei || '').trim(),
    mappeRef: mappeId ? { ref: mappeId, override: null } : null,
    sensibel: opt.sensibel === true,
  }, jetzt, mappeId ? data : undefined);   // mit Datei hat die Ablage schon markiert: ein Dokument zählt als eine Änderung
  } catch (e) {
    // Die Datei liegt schon in der Mappe: nicht ein zweites Mal ablegen lassen, sondern ihr gleich den Datensatz geben
    // (dieselbe Aufnahme wie beim Öffnen). Ohne Datei bleibt es beim Fehler. Hinweis der Gegenlesung, 30.11.2026.
    if (mappeId) { dokumenteVerwaisteAufnehmen(); return { doc: null, nurDatei: mappeId }; }
    throw e;
  }
  if (!doc) return { fehler: 'depot' };
  const ort = String(opt.ort || '').trim();
  if (ort) dokumentOrtSetzen(doc.id, ort, data);
  return { doc };
}
