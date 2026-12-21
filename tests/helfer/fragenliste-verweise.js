'use strict';
/* Fragenlisten-Modul: Verträge, die docs/fragenliste-modul/fragenliste-modul-schema.json nicht ausdrückt.
   Jede Frage verweist auf eine vorhandene Quelle, hat eine eigene Kennung und einen Beleg; unfreier Wortlaut wird nicht übernommen. */
function verweise(m) {
  const fehler = [];
  const quellen = new Map(m.quellen.map((q) => [q.id, q]));
  const fragenIds = new Set();
  for (const f of m.fragen) {
    const q = quellen.get(f.quelle);
    if (!q) fehler.push(`Frage ${f.id}: Quelle ${f.quelle} fehlt`);
    if (fragenIds.has(f.id)) fehler.push(`Kennung ${f.id} doppelt`);
    fragenIds.add(f.id);
    if (q && f.bezug === 'wortlaut' && !q.wortlautUebernehmbar) fehler.push(`Frage ${f.id}: Wortlaut nicht übernehmbar`);
    if (!f.beleg) fehler.push(`Frage ${f.id}: ohne Beleg`);
  }
  return fehler;
}
module.exports = { verweise };
