
/* ── DER RESERVIERT-RIEGEL, UND WO ER WIRKLICH SITZT (08.09.2026) ──────────
   `BEREICH_IDS_EINGEBAUT` verhindert, dass ein FREMDES Modul einen eingebauten Bereich
   kapert. Das ist richtig und bleibt. Gemessen wurde aber, dass derselbe Pruefer auch die
   AB-WERK-SAAT begeht (`_bereichModulAbWerkSeed`) — und die ist per Definition nicht fremd:
   sie ist eigener Inhalt des Herausgebers, beim Konfektionieren in die eigene Datei gebacken. Wer
   diese Konstante schreiben kann, hat das Produkt bereits in der Hand; ein Riegel dagegen
   schuetzt nichts, den es zu schuetzen gaebe.

   `abWerk` verschiebt die Grenze also NICHT, es sagt, wo sie immer schon lag: zwischen
   dem Eigenen und dem Fremden — dieselbe Haftungsgrenze, die auch den `tpl_`-Riegel
   ersetzen wird. Jeder andere Aufrufer (Einlassweg, Depot-Anmeldung) laesst den Vorgabewert
   `false` stehen und verwirft eine eingebaute ID unveraendert als `reserviert`.

   ROT BEWIESEN in `tests/mit-modul/template-traeger-stufe1.test.js`: ein fremdes Modul mit
   eingebauter ID faellt weiterhin, und zwar mit demselben Grund wie vorher. Ohne diese Probe
   waere die Ausnahme eine Behauptung. */
/* ── `exporte` WIRD AN DER TUER GEPRUEFT, NICHT DAHINTER (08.09.2026) ───────
   GEMESSEN, und der Befund ist eine Bauform, nicht ein Einzelfall. Der Chooser filtert so:

       const def = exportFormatFuerId(ex.format);
       if (imSubKontext() && def && def.nurAnker)              return false;
       if (def && def.rechtsraum != null && def.rechtsraum !== …) return false;
       return true;

   **Beide Einschraenkungen haengen an `def`.** Ist das Format unbekannt, ist `def`
   `undefined` — und keine der beiden greift. Je unbekannter der Eintrag, desto weniger
   Regeln gelten. Genau verkehrt herum: ein unbekannter Eintrag ist der, bei dem man am
   wenigsten weiss, also der, bei dem am meisten gelten muesste.

   Solange `exporte` nur aus dem eingebetteten Buendel kam, war das folgenlos — dort stehen
   nur bekannte Formate. Seit ein TEMPLATE `exporte` tragen darf, ist es eine Tuer: ein
   fremdes Template koennte sich einen Ausgabeweg geben. Ein Template, das sich einen KANAL
   gibt, ist etwas anderes als eines, das Felder mitbringt.

   DARUM FAIL-CLOSED HIER: ein Format, das `formatListe('export')` nicht kennt, wird NAMENTLICH
   verworfen. Was nicht hereinkommt, muss dahinter nicht verfolgt werden — und ob ein
   unbekanntes Format hinter dem Chooser folgenlos bliebe, ist NICHT gemessen und wird hier
   auch nicht angenommen.

   DER `typeof`-RIEGEL IST PFLICHT, NICHT VORSICHT: `formatListe('export')` steht rund 6500 Zeilen
   WEITER UNTEN (17188) als diese Funktion (10711). Beim Aufruf ist sie da — der Einlass
   laeuft lange danach. Aber ein kuenftiger frueherer Aufrufer traefe die temporale Totzone
   einer `const`, und das ist an genau dieser Naht heute zweimal passiert. Ohne die Konstante
   wird nicht geraten, sondern durchgelassen: der Riegel darf keine neue Fehlerquelle sein,
   und der Bestand aus dem Buendel kommt ohnehin ungeprueft an derselben Stelle vorbei. */
function _templateExportePruefen(bereichId, roh, verworfene) {
  if (roh === undefined || roh === null) return undefined;
  if (!Array.isArray(roh)) { verworfene.push({ id: bereichId, grund: 'exporte-keine-liste' }); return undefined; }
  let bekannt = null;
  try { bekannt = (typeof EXPORT_FORMAT_BY_ID === 'object' && EXPORT_FORMAT_BY_ID) ? EXPORT_FORMAT_BY_ID : null; }
  catch (_) { bekannt = null; }      // TDZ: Konstante noch nicht gesetzt — s. Kopf
  const raus = [];
  for (const ex of roh) {
    if (!ex || typeof ex !== 'object' || typeof ex.format !== 'string' || !ex.format.trim()) {
      verworfene.push({ id: bereichId, grund: 'export-ohne-format' }); continue;
    }
    if (bekannt && !Object.prototype.hasOwnProperty.call(bekannt, ex.format)) {
      verworfene.push({ id: bereichId, grund: 'export-format-unbekannt', was: ex.format }); continue;
    }
    raus.push(ex);
  }
  return Object.freeze(raus);
}
