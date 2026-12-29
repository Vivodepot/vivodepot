/* LESE-GRENZEN:END */
/* ══ PDF-ANHANG-LESER-BLOCK — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Das Gegenstück zu `_pdfAnhangEinbetten` (Kern): `pdfAnhaengeLesen(bytes)` liest aus den Bytes einer PDF die eingebetteten
   Dateien (Namensbaum /Names /EmbeddedFiles, /AF am Katalog, jede weitere /Filespec mit /EF, auch in Objektströmen) und gibt
   `[{ dateiname, subtype, beziehung, bytes }]` zurück. Ströme ohne Filter und mit /FlateDecode (ohne Prädiktor).
   Er liest JEDE PDF, nicht nur ab Werk erzeugte. Was mit einem Anhang geschieht, entscheidet der Aufrufer: eine .vivodepot geht
   in den bestehenden Öffnen-Weg, der selbst prüft. Rein lesend, ohne Netz, ohne eval, kein Krypto-Aufruf.
   FAIL CLOSED: Die Rückgabe ist immer eine Liste, nie ein Wurf. An ihr steht `grund`: null, wenn alles gelesen wurde, sonst die
   Kennung des ersten Problems. Bei unlesbarer Struktur (keine PDF, verschlüsselt, keine Objekte, kein Katalog, zu viele
   Anhänge) ist die Liste leer; ein einzelner unlesbarer oder zu großer Anhang fällt heraus, die übrigen bleiben.
   GRENZEN (gegen Dekompressionsbomben): je Anhang und für alle Anhänge zusammen höchstens PDF_ANHANG_MAX_BYTES; das ist die Grenze
   einer Depot-Datei (SICHERUNG_DATEI_MAX_BYTES, im Kern 2 × MAPPE_GESAMT_HARTE_GRENZE_BYTES, in der Lese-App aus der erzeugten Region
   LESE-GRENZEN), denn ein Anhang kann ein Depot sein, und was der Kern öffnet, muss auch als Anhang aufgehen. Höchstens
   PDF_ANHANG_HOECHSTZAHL Anhänge; jede gewählte Datei am Eingang, auch die PDF selbst, höchstens EINGANG_DATEI_MAX_BYTES (die Depot-Grenze
   und Platz für die Seiten einer PDF, die ein Depot trägt). Entpackt wird mit
   dem DecompressionStream des Browsers in Stücken, abgebrochen sobald die Grenze überschritten ist (dasselbe Verfahren wie
   `_anfrageInflateBegrenzt` im Kern, hier mit 'deflate', dem zlib-Format von /FlateDecode). Ein Aufrufer (oder eine Probe) kann
   die Grenzen über `grenzen` nur senken, nie heben.
   Spiegel-Probe: tests/pdf-anhaenge-lesen.test.js. */
const PDF_ANHANG_HOECHSTZAHL = 32;
const PDF_ANHANG_MAX_BYTES = SICHERUNG_DATEI_MAX_BYTES;
const EINGANG_DATEI_MAX_BYTES = SICHERUNG_DATEI_MAX_BYTES + 32 * 1024 * 1024;
const _PDF_ANHANG_TIEFE = 32;
const _PDF_ANHANG_FEHLER = Object.freeze({});
function _pdfAnhangGrenzen(grenzen) {
  const g = grenzen || {};
  const senken = (wert, max) => (Number.isInteger(wert) && wert >= 0 && wert < max ? wert : max);
  return { anzahl: senken(g.anzahl, PDF_ANHANG_HOECHSTZAHL), bytes: senken(g.bytes, PDF_ANHANG_MAX_BYTES) };
}
// Die EINE Stelle, an der eine Größe gegen die Grenze geht: für den rohen Strom, das Entpackte und die Summe.
function _pdfAnhangZuGross(n, max) { return n > max; }
function _pdfAnhangErgebnis(liste, grund) { liste.grund = grund || null; return liste; }
function _pdfAnhangBytes(eingang) {
  if (!eingang || typeof eingang !== 'object') return null;
  if (ArrayBuffer.isView(eingang)) return new Uint8Array(eingang.buffer, eingang.byteOffset, eingang.byteLength);
  if (typeof eingang.byteLength === 'number' && typeof eingang.slice === 'function') {
    try { return new Uint8Array(eingang); } catch (e) { return null; }
  }
  return null;
}
// Byte für Byte ein Zeichen (0–255): die Versätze im Text sind die Versätze in der Datei.
function _pdfAnhangAlsText(u8) {
  const teile = [];
  for (let i = 0; i < u8.length; i += 0x8000) teile.push(String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)));
  return teile.join('');
}
function _pdfAnhangTextBytes(s) {
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i) & 0xff;
  return u8;
}
async function _pdfAnhangEntpacken(roh, max) {
  if (typeof DecompressionStream !== 'function' || typeof ReadableStream !== 'function') return { grund: 'entpacken-fehlt' };
  let leser;
  try {
    const quelle = new ReadableStream({ start(c) { c.enqueue(roh); c.close(); } });
    leser = quelle.pipeThrough(new DecompressionStream('deflate')).getReader();
  } catch (e) { return { grund: 'anhang-unlesbar' }; }
  const teile = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      n += value.length;
      if (_pdfAnhangZuGross(n, max)) { try { await leser.cancel(); } catch (e) { /* schon zu */ } return { grund: 'anhang-zu-gross' }; }
      teile.push(value);
    }
  } catch (e) { return { grund: 'anhang-unlesbar' }; }
  const aus = new Uint8Array(n);
  let o = 0;
  for (const t of teile) { aus.set(t, o); o += t.length; }
  return { bytes: aus };
}
/* Der Objekt-Leser. Werte: Zahl, true/false/null, Name `{ n }`, Zeichenkette `{ s }` (Bytes als Zeichen 0–255), Verweis `{ r }`,
   Feld (Array), Wörterbuch `{ d }` (ohne Prototyp, Schlüssel ohne den Schrägstrich). Ein Fehler wirft `_PDF_ANHANG_FEHLER`, den
   nur dieser Block fängt. */
function _pdfAnhangLeer(c) { return c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32; }
function _pdfAnhangTrenner(c) { return c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37; }
function _pdfAnhangUeberspringen(t, p) {
  for (;;) {
    while (p < t.length && _pdfAnhangLeer(t.charCodeAt(p))) p++;
    if (t.charCodeAt(p) !== 37) return p;
    while (p < t.length && t.charCodeAt(p) !== 10 && t.charCodeAt(p) !== 13) p++;
  }
}
function _pdfAnhangName(t, p) {
  let q = p;
  while (q < t.length && !_pdfAnhangLeer(t.charCodeAt(q)) && !_pdfAnhangTrenner(t.charCodeAt(q))) q++;
  const roh = t.slice(p, q).replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return [{ n: roh }, q];
}
function _pdfAnhangLiteral(t, p) {
  let tiefe = 1;
  let aus = '';
  while (p < t.length) {
    const c = t.charCodeAt(p);
    if (c === 92) {
      const d = t.charCodeAt(p + 1);
      if (d >= 48 && d <= 55) {
        const m = /^[0-7]{1,3}/.exec(t.slice(p + 1, p + 4));
        aus += String.fromCharCode(parseInt(m[0], 8) & 0xff); p += 1 + m[0].length; continue;
      }
      if (d === 13) { p += t.charCodeAt(p + 2) === 10 ? 3 : 2; continue; }
      if (d === 10) { p += 2; continue; }
      const ersatz = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[d];
      aus += String.fromCharCode(ersatz !== undefined ? ersatz : d); p += 2; continue;
    }
    if (c === 40) tiefe++;
    else if (c === 41 && --tiefe === 0) return [{ s: aus }, p + 1];
    aus += t[p]; p++;
  }
  throw _PDF_ANHANG_FEHLER;
}
function _pdfAnhangHex(t, p) {
  const e = t.indexOf('>', p);
  if (e < 0) throw _PDF_ANHANG_FEHLER;
  let h = t.slice(p, e).replace(/[\0\t\n\f\r ]/g, '');
  if (/[^0-9A-Fa-f]/.test(h)) throw _PDF_ANHANG_FEHLER;
  if (h.length % 2) h += '0';
  let aus = '';
  for (let i = 0; i < h.length; i += 2) aus += String.fromCharCode(parseInt(h.slice(i, i + 2), 16));
  return [{ s: aus }, e + 1];
}
function _pdfAnhangWert(t, p, tiefe) {
  if (tiefe > _PDF_ANHANG_TIEFE) throw _PDF_ANHANG_FEHLER;
  p = _pdfAnhangUeberspringen(t, p);
  const c = t.charCodeAt(p);
  if (c === 47) return _pdfAnhangName(t, p + 1);
  if (c === 40) return _pdfAnhangLiteral(t, p + 1);
  if (c === 60 && t.charCodeAt(p + 1) === 60) {
    const d = Object.create(null);
    p += 2;
    for (;;) {
      p = _pdfAnhangUeberspringen(t, p);
      if (t.charCodeAt(p) === 62 && t.charCodeAt(p + 1) === 62) return [{ d }, p + 2];
      if (t.charCodeAt(p) !== 47) throw _PDF_ANHANG_FEHLER;
      const [schluessel, q] = _pdfAnhangName(t, p + 1);
      const [wert, r] = _pdfAnhangWert(t, q, tiefe + 1);
      d[schluessel.n] = wert; p = r;
    }
  }
  if (c === 60) return _pdfAnhangHex(t, p + 1);
  if (c === 91) {
    const feld = [];
    p += 1;
    for (;;) {
      p = _pdfAnhangUeberspringen(t, p);
      if (t.charCodeAt(p) === 93) return [feld, p + 1];
      if (p >= t.length) throw _PDF_ANHANG_FEHLER;
      const [wert, q] = _pdfAnhangWert(t, p, tiefe + 1);
      feld.push(wert); p = q;
    }
  }
  const verweis = /(\d{1,10})[\0\t\n\f\r ]+(\d{1,5})[\0\t\n\f\r ]+R(?![\w])/y;
  verweis.lastIndex = p;
  const v = verweis.exec(t);
  if (v) return [{ r: Number(v[1]) }, verweis.lastIndex];
  const zahl = /[+-]?(?:\d+\.?\d*|\.\d+)/y;
  zahl.lastIndex = p;
  const z = zahl.exec(t);
  if (z) return [Number(z[0]), zahl.lastIndex];
  const wort = /(?:(true)|(false)|null)(?![\w])/y;
  wort.lastIndex = p;
  const w = wort.exec(t);
  if (w) return [w[1] ? true : (w[2] ? false : null), wort.lastIndex];
  throw _PDF_ANHANG_FEHLER;
}
function _pdfAnhangIstName(v, muster) { return !!v && typeof v === 'object' && typeof v.n === 'string' && muster.test(v.n); }
function _pdfAnhangText(v) {
  if (!v || typeof v !== 'object' || typeof v.s !== 'string') return null;
  const s = v.s;
  if (s.charCodeAt(0) === 0xfe && s.charCodeAt(1) === 0xff) {
    let aus = '';
    for (let i = 2; i + 1 < s.length; i += 2) aus += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1));
    return aus;
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(_pdfAnhangTextBytes(s.charCodeAt(0) === 0xef && s.charCodeAt(1) === 0xbb && s.charCodeAt(2) === 0xbf ? s.slice(3) : s)); }
  catch (e) { return s; }
}
// Alle indirekten Objekte `n g obj … endobj` der Reihe nach; ein späteres mit derselben Nummer gilt (inkrementelle Fassungen).
// Ein Strom wird übersprungen, damit seine Bytes nicht als Objekte gelesen werden.
function _pdfAnhangObjekteSammeln(t) {
  const objekte = new Map();
  const kopf = /(?:^|[^\d])(\d{1,10})[\0\t\n\f\r ]+(\d{1,5})[\0\t\n\f\r ]+obj(?![\w])/g;
  const stromKopf = /[\0\t\n\f\r ]*stream(?:\r\n|\n|\r)/y;
  let m;
  while ((m = kopf.exec(t))) {
    const nr = Number(m[1]);
    let eintrag;
    try {
      const [wert, p] = _pdfAnhangWert(t, kopf.lastIndex, 0);
      eintrag = { wert, strom: -1 };
      stromKopf.lastIndex = p;
      if (wert && wert.d && stromKopf.test(t)) {
        eintrag.strom = stromKopf.lastIndex;
        const laenge = wert.d.Length;
        const ende = (Number.isInteger(laenge) && laenge >= 0 && eintrag.strom + laenge <= t.length)
          ? eintrag.strom + laenge : t.indexOf('endstream', eintrag.strom);
        if (ende > kopf.lastIndex) kopf.lastIndex = ende;
      } else kopf.lastIndex = p;
    } catch (e) { continue; }
    objekte.set(nr, eintrag);
  }
  return objekte;
}
function _pdfAnhangAufloesen(objekte, v) {
  for (let i = 0; i < _PDF_ANHANG_TIEFE && v && typeof v === 'object' && typeof v.r === 'number'; i++) {
    const o = objekte.get(v.r);
    v = o ? o.wert : null;
  }
  return (v && typeof v === 'object' && typeof v.r === 'number') ? null : v;
}
function _pdfAnhangDict(objekte, v) { const w = _pdfAnhangAufloesen(objekte, v); return w && w.d ? w.d : null; }
// Die Rohbytes eines Stroms; null, wenn /Length nicht stimmt (kein Raten über das Ende hinaus).
function _pdfAnhangStromRoh(t, objekte, eintrag) {
  if (!eintrag || eintrag.strom < 0) return null;
  const laenge = _pdfAnhangAufloesen(objekte, eintrag.wert.d.Length);
  if (!Number.isInteger(laenge) || laenge < 0 || eintrag.strom + laenge > t.length) return null;
  const ende = /[\0\t\n\f\r ]*endstream/y;
  ende.lastIndex = eintrag.strom + laenge;
  if (!ende.test(t)) return null;
  return { anfang: eintrag.strom, laenge };
}
async function _pdfAnhangStromDaten(t, objekte, eintrag, max) {
  const roh = _pdfAnhangStromRoh(t, objekte, eintrag);
  if (!roh) return { grund: 'anhang-unlesbar' };
  if (_pdfAnhangZuGross(roh.laenge, max)) return { grund: 'anhang-zu-gross' };
  const d = eintrag.wert.d;
  let filter = _pdfAnhangAufloesen(objekte, d.Filter);
  if (Array.isArray(filter)) {
    if (filter.length > 1) return { grund: 'filter-unbekannt' };
    filter = _pdfAnhangAufloesen(objekte, filter[0]);
  }
  let parm = _pdfAnhangAufloesen(objekte, d.DecodeParms);
  if (Array.isArray(parm)) parm = _pdfAnhangAufloesen(objekte, parm[0]);
  const praediktor = parm && parm.d ? _pdfAnhangAufloesen(objekte, parm.d.Predictor) : null;
  const bytes = _pdfAnhangTextBytes(t.slice(roh.anfang, roh.anfang + roh.laenge));
  if (filter == null) return { bytes };
  if (!_pdfAnhangIstName(filter, /^FlateDecode$/) || (praediktor != null && praediktor !== 1)) return { grund: 'filter-unbekannt' };
  return _pdfAnhangEntpacken(bytes, max);
}
// Objektströme (/Type /ObjStm): die darin liegenden Objekte füllen nur Nummern, die kein gewöhnliches Objekt trägt.
async function _pdfAnhangObjektstroemeLesen(t, objekte, budget) {
  const zusatz = new Map();
  for (const eintrag of objekte.values()) {
    if (eintrag.strom < 0 || !_pdfAnhangIstName(eintrag.wert.d.Type, /^ObjStm$/)) continue;
    const r = await _pdfAnhangStromDaten(t, objekte, eintrag, budget.rest);
    if (!r.bytes) { budget.grund = budget.grund || r.grund; continue; }
    budget.rest -= r.bytes.length;
    const innen = _pdfAnhangAlsText(r.bytes);
    const anzahl = _pdfAnhangAufloesen(objekte, eintrag.wert.d.N);
    const erstes = _pdfAnhangAufloesen(objekte, eintrag.wert.d.First);
    if (!Number.isInteger(anzahl) || !Number.isInteger(erstes) || anzahl < 0 || erstes < 0) continue;
    try {
      let p = 0;
      for (let i = 0; i < anzahl; i++) {
        const [nr, q] = _pdfAnhangWert(innen, p, 0);
        const [ort, s] = _pdfAnhangWert(innen, q, 0);
        p = s;
        if (!Number.isInteger(nr) || !Number.isInteger(ort) || objekte.has(nr) || zusatz.has(nr)) continue;
        zusatz.set(nr, { wert: _pdfAnhangWert(innen, erstes + ort, 0)[0], strom: -1 });
      }
    } catch (e) { budget.grund = budget.grund || 'struktur-unlesbar'; }
  }
  for (const [nr, e] of zusatz) objekte.set(nr, e);
}
// Der Katalog: über /Root der Anhänge (trailer oder Querverweis-Strom), sonst das letzte /Type /Catalog.
function _pdfAnhangKatalog(t, objekte) {
  let wurzel = null;
  const anhang = /trailer[\0\t\n\f\r ]*(?=<<)/g;
  let m;
  while ((m = anhang.exec(t))) {
    try { const [w] = _pdfAnhangWert(t, anhang.lastIndex, 0); if (w && w.d && w.d.Root) wurzel = w.d.Root; } catch (e) { /* nächster */ }
  }
  let katalog = wurzel ? _pdfAnhangDict(objekte, wurzel) : null;
  if (!katalog) {
    for (const e of objekte.values()) if (e.wert && e.wert.d && _pdfAnhangIstName(e.wert.d.Type, /^Catalog$/)) katalog = e.wert.d;
  }
  return katalog;
}
function _pdfAnhangVerschluesselt(t, objekte) {
  const anhang = /trailer[\0\t\n\f\r ]*(?=<<)/g;
  let m;
  while ((m = anhang.exec(t))) {
    try { const [w] = _pdfAnhangWert(t, anhang.lastIndex, 0); if (w && w.d && w.d.Encrypt) return true; } catch (e) { /* nächster */ }
  }
  for (const e of objekte.values()) if (e.wert && e.wert.d && _pdfAnhangIstName(e.wert.d.Type, /^XRef$/) && e.wert.d.Encrypt) return true;
  return false;
}
// Die Dateibeschreibungen in fester Reihenfolge: /AF am Katalog, dann der Namensbaum, dann jede weitere /Filespec mit /EF.
function _pdfAnhangBeschreibungen(objekte, katalog) {
  const liste = [];
  const gesehen = new Set();
  const aufnehmen = (v, schluessel) => {
    const spec = _pdfAnhangDict(objekte, v);
    const ef = spec ? _pdfAnhangDict(objekte, spec.EF) : null;
    const strom = ef ? (ef.UF || ef.F) : null;
    if (!strom || typeof strom.r !== 'number' || gesehen.has(strom.r)) return;
    gesehen.add(strom.r);
    liste.push({ spec, strom: strom.r, schluessel: schluessel || null });
  };
  if (katalog) {
    const af = _pdfAnhangAufloesen(objekte, katalog.AF);
    if (Array.isArray(af)) for (const v of af) aufnehmen(v);
    const namen = _pdfAnhangDict(objekte, katalog.Names);
    const besucht = new Set();
    const baum = (v, tiefe) => {
      if (tiefe > _PDF_ANHANG_TIEFE) return;
      if (v && typeof v.r === 'number') { if (besucht.has(v.r)) return; besucht.add(v.r); }
      const knoten = _pdfAnhangDict(objekte, v);
      if (!knoten) return;
      const paare = _pdfAnhangAufloesen(objekte, knoten.Names);
      if (Array.isArray(paare)) for (let i = 0; i + 1 < paare.length; i += 2) aufnehmen(paare[i + 1], _pdfAnhangText(_pdfAnhangAufloesen(objekte, paare[i])));
      const kinder = _pdfAnhangAufloesen(objekte, knoten.Kids);
      if (Array.isArray(kinder)) for (const k of kinder) baum(k, tiefe + 1);
    };
    if (namen) baum(namen.EmbeddedFiles, 0);
  }
  const nummern = [...objekte.keys()].sort((a, b) => a - b);
  for (const nr of nummern) {
    const w = objekte.get(nr).wert;
    if (w && w.d && w.d.EF && (w.d.Type == null || _pdfAnhangIstName(w.d.Type, /^Filespec$/))) aufnehmen({ r: nr });   // /Type ist bei /Filespec freiwillig
  }
  return liste;
}
async function pdfAnhaengeLesen(eingang, grenzen) {
  try {
    const grenze = _pdfAnhangGrenzen(grenzen);
    const u8 = _pdfAnhangBytes(eingang);
    if (!u8) return _pdfAnhangErgebnis([], 'kein-pdf');
    if (_pdfAnhangZuGross(u8.length, EINGANG_DATEI_MAX_BYTES)) return _pdfAnhangErgebnis([], 'eingang-zu-gross');
    const t = _pdfAnhangAlsText(u8);
    if (!/%PDF-\d/.test(t.slice(0, 1024))) return _pdfAnhangErgebnis([], 'kein-pdf');
    const objekte = _pdfAnhangObjekteSammeln(t);
    if (!objekte.size) return _pdfAnhangErgebnis([], 'struktur-unlesbar');
    if (_pdfAnhangVerschluesselt(t, objekte)) return _pdfAnhangErgebnis([], 'pdf-verschluesselt');
    const budget = { rest: grenze.bytes, grund: null };
    await _pdfAnhangObjektstroemeLesen(t, objekte, budget);
    const katalog = _pdfAnhangKatalog(t, objekte);
    if (!katalog) return _pdfAnhangErgebnis([], 'struktur-unlesbar');   // abgeschnitten oder kein Dokument: nichts aus Resten
    const beschreibungen = _pdfAnhangBeschreibungen(objekte, katalog);
    if (beschreibungen.length > grenze.anzahl) return _pdfAnhangErgebnis([], 'zu-viele-anhaenge');
    let grund = budget.grund;
    let summe = 0;
    const liste = [];
    for (const b of beschreibungen) {
      const eintrag = objekte.get(b.strom);
      const r = (eintrag && eintrag.strom >= 0) ? await _pdfAnhangStromDaten(t, objekte, eintrag, grenze.bytes - summe) : { grund: 'anhang-unlesbar' };   // nur das, was von der Summe noch frei ist
      if (r.bytes && _pdfAnhangZuGross(summe + r.bytes.length, grenze.bytes)) r.grund = 'anhang-zu-gross';
      if (r.grund) { grund = grund || r.grund; continue; }
      summe += r.bytes.length;
      const subtype = _pdfAnhangAufloesen(objekte, eintrag.wert.d.Subtype);
      const beziehung = _pdfAnhangAufloesen(objekte, b.spec.AFRelationship);
      liste.push({
        dateiname: _pdfAnhangText(_pdfAnhangAufloesen(objekte, b.spec.UF)) || _pdfAnhangText(_pdfAnhangAufloesen(objekte, b.spec.F)) || b.schluessel,
        subtype: subtype && typeof subtype.n === 'string' ? subtype.n : null,
        beziehung: beziehung && typeof beziehung.n === 'string' ? beziehung.n : null,
        bytes: r.bytes,
      });
    }
    return _pdfAnhangErgebnis(liste, grund);
  } catch (e) {
    return _pdfAnhangErgebnis([], 'struktur-unlesbar');
  }
}
/* ══ ENDE PDF-ANHANG-LESER-BLOCK ══ */
/* ══ DIE SIGNIERTE ANTWORT LESEN (U2-ADR-501, Abschnitt A und C, Punkt 12) — nur in der Lese-App ══════════════════════════════
   Ab dem Bau im Kern (hinter dem Schalter ANTWORT_SIGNIEREN, ab Werk aus) ist die Antwort sign-then-encrypt: ein JWS Compact im
   JWE, der JWE-Kopf trägt `cty` `JWT`. Die Lese-App kommt ZUERST (Punkt 13): eine ältere Lese-App öffnet eine signierte Antwort nicht.
   Was hier steht, liegt AUSSERHALB der gepinnten Blöcke (JWS-Block, ANTWORT-JWE-BLOCK, Öffnen): es ruft `antwortJweOeffnen`,
   `_jwkThumbprint`, `_jwsImportVerifyKey` und `_verifyJWS` nur auf. Kein eigener WebCrypto-Aufruf.
   WAS GEPRÜFT WIRD, in dieser Reihenfolge; jede Abweichung ist eine Abweisung mit Grund, und dann wird kein Inhalt gezeigt:
     · Kopf: `typ` `vivodepot-antwort+jwt`, kein `crit`, `alg` nur `Ed25519` oder `EdDSA`, `jwk` nur OKP/Ed25519 (öffentlich, ohne `d`).
       ES*, HS*, `none` und jede andere Paarung fallen hier, bevor gerechnet wird. Trägt der Kopf `kid`, muss es der Abdruck nach
       RFC 7638 von `jwk` sein.
     · Signatur über `_verifyJWS` (prüft auch `exp`/`nbf`, falls gesetzt).
     · Nutzlast: `iat` (Zahl), `aud` eine Kennung der Stelle (stellenKennung, STELLENKENNUNG-BLOCK), `anfrage.vorgang` = der Vorgang
       aus dem geschützten JWE-Kopf.
   WOMIT `aud` VERGLICHEN WIRD (Entscheid der Gegenlesung, 15.10.2026): NUR mit der Kennung der Stelle, die eben ENTSCHLÜSSELT hat —
   nie mit dem JWE-Kopf derselben Nachricht. Den schreibt, wer verschlüsselt: eine Stelle A, die eine Antwort öffnet und mit
   unverändertem Kopf an Stelle B neu verschlüsselt, setzte sonst selbst den Vergleichswert. Gebunden ist die Kennung erst über die
   Kette Anker → Anbieter-Zertifikat → signierte Anfrage → Schlüssel (Wagen V3b, schluesselAnfrageBindung): die Schlüsseldatei trägt
   ihre Anfrage. Ohne diese Kette (Einmalpasswort, ältere Schlüsseldatei, Anfrage ohne Zertifikat) gibt es keinen Abgleich, nur die
   Sachangabe „Signiert für ‹aud›“ — auch kein „für eine andere Stelle“, dafür bräuchte es eine geprüfte Identität. Nie ein
   Rückgriff auf den JWE-Kopf. Der Vorgang kommt ebenso aus der getragenen Anfrage; ohne sie aus dem geschützten JWE-Kopf (Grenze:
   das fängt eine Hülle, die zu einer anderen Anfrage gehört, nicht aber eine bewußt umetikettierte).
   SCHLÜSSELGEDÄCHTNIS: Die Lese-App hat keinen Speicher (kein localStorage, keine Datei). „Zuerst am …“ gilt darum nur, solange sie
   geöffnet ist; der Sachsatz auf dem Blatt sagt das. Der zuerst gesehene Schlüssel ist nie „der richtige“ (Punkt 3).
   Die Herkunftsanzeige der Angaben (antwortAngabeHerkunft, U2-ADR-437) bleibt unberührt: die Signatur macht keine Angabe geprüft.
   Probe: tests/lese-app-signierte-antwort.test.js. */
/* ══ ANTWORT-SIGNATUR-BLOCK (U2-ADR-501, Wagen V3b) — in vivodepot-lesen.html und vivodepot-studio.html zeichengleich ══
   Die Prüfung einer signierten Antwort, wie oben beschrieben. Was die App danach zeigt und woher `erwartet` kommt, steht außerhalb. */
const ANTWORT_JWS_TYP = 'vivodepot-antwort+jwt';
