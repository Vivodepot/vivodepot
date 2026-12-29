/* PDF-ERSCHEINUNGSBILD-LESEN:BEGIN — generierter Bereich (tools/build-pdf-schrift-lesen.js); Quelle: vivodepot.html */
/* ERSCHEINUNGSBILD-REGELN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (erscheinungsbildRegeln) */
const ERSCHEINUNGSBILD_REGELN = Object.freeze({
});
/* Ende ERSCHEINUNGSBILD_REGELN */
/* ERSCHEINUNGSBILD-REGELN:END */
const _EB_SCHRIFT_FELDER = Object.freeze(['familie', 'gewicht', 'stil', 'woff2', 'ttf', 'pdf', 'lizenz', 'quelle', 'schriftsysteme', 'ergaenzung']);
function _ebB64Laenge(s) {
  const ende = s.length && s.charCodeAt(s.length - 1) === 61 ? (s.length > 1 && s.charCodeAt(s.length - 2) === 61 ? 2 : 1) : 0;
  return s.length / 4 * 3 - ende;
}
/* Prüft die Form von `schriften[]`. Liefert die Funde [{ schluessel: Index oder null, grund }] — leer = gültig. */
function _ebSchriftenFormPruefen(liste, R) {
  const funde = [];
  if (!Array.isArray(liste) || !liste.length) return [{ schluessel: null, grund: 'schriften-keine-liste' }];
  const gesehen = {};
  let gesamt = 0;
  liste.forEach(function (e, i) {
    const f = function (g) { funde.push({ schluessel: i, grund: g }); };
    if (!e || typeof e !== 'object' || Array.isArray(e)) return f('schrift-form');
    if (Object.keys(e).some(function (k) { return _EB_SCHRIFT_FELDER.indexOf(k) < 0; })) return f('schrift-form');
    if (typeof e.familie !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 -]{0,47}$/.test(e.familie)) return f('schrift-form');
    const g = e.gewicht;
    const gOk = (typeof g === 'number' && g >= 100 && g <= 900 && g % 100 === 0)
      || (typeof g === 'string' && /^[1-9]00 [1-9]00$/.test(g) && Number(g.slice(0, 3)) < Number(g.slice(4)));
    if (!gOk || (e.stil !== 'normal' && e.stil !== 'italic')) return f('schrift-form');
    if (typeof e.quelle !== 'string' || !/^https:\/\/\S{1,290}$/.test(e.quelle)) return f('schrift-form');
    if (typeof e.lizenz !== 'string' || !(R.schriftLizenzen || []).includes(e.lizenz.toLowerCase())) return f('schrift-lizenz');
    const ss = e.schriftsysteme;
    if (ss !== undefined && (!Array.isArray(ss) || !ss.length || ss.length > 16
      || ss.some(function (k, j) { return typeof k !== 'string' || !/^[A-Z][a-z]{3}$/.test(k) || ss.indexOf(k) !== j; }))) return f('schrift-form');
    if (e.ergaenzung !== undefined && e.ergaenzung !== true) return f('schrift-form');
    const istTtf = e.ttf !== undefined, istWoff2 = e.woff2 !== undefined;
    if (istTtf === istWoff2 || istTtf !== (e.pdf === true) || (e.pdf !== undefined && e.pdf !== true)) return f('schrift-form');
    const s = istTtf ? e.ttf : e.woff2;
    if (typeof s !== 'string' || s.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return f(istTtf ? 'schrift-kein-ttf' : 'schrift-kein-woff2');
    // Signatur am Anfang des base64-Texts: wOF2 = d09GMg, TrueType 0x00010000 = AAEAAA.
    if (istWoff2 && !/^d09GMg/.test(s)) return f('schrift-kein-woff2');
    if (istTtf && !/^AAEAAA/.test(s)) return f('schrift-kein-ttf');   // exakt: base64 unterscheidet Groß und Klein
    const n = _ebB64Laenge(s);
    if (!(n <= R.schriftenMaxBytesJeSchnitt)) return f('schrift-zu-gross');
    gesamt += n;
    const schl = [e.familie.toLowerCase(), e.stil, String(e.gewicht), istTtf ? 'pdf' : 'bild'].join('|');
    if (gesehen[schl]) return f('schrift-doppelt');
    gesehen[schl] = true;
  });
  if (!(gesamt <= R.schriftenMaxBytesGesamt)) funde.push({ schluessel: null, grund: 'schriften-zu-gross' });
  return funde;
}
/* PDF-ERSCHEINUNGSBILD-LESEN:END */
