

/* ── Format-Modul (U2-ADR-146) — ein Kanal ist BESCHREIBUNG, niemals Code ──────────
   A272 hat gemessen, woran die Andockbarkeit der Formate hängt, und der Befund war nicht
   „es fehlt etwas", sondern: die drei Teile eines Kanals — Leser, Erkenner, Zuordnung —
   sind alle da, sie treffen nur nirgends zusammen. Die Kanäle mit Tabellen-Zuordnung haben
   keinen Erkenner in Datenform, die mit Erkenner keine Tabelle. Diese Form bringt die drei
   an EINER Stelle zusammen, und zwar so, dass sie in einer Datei stehen können.

   DIE HARTE GRENZE, und sie ist der Grund für die Bauweise jeder Zeile hier:
   ein Format-Modul ist BESCHREIBUNG. Kein `eval`, keine Funktion aus einer Datei, kein
   Nachladen. Der Leser wird NAMENTLICH aus einer eingebauten Tabelle GEWÄHLT statt
   mitgeliefert; der Erkenner ist eine Liste von Vergleichen; die Zuordnung ist dieselbe
   {feld,ziel}-Tabelle, die der eingebaute Satz seit Welle 1 fährt, und sie läuft durch
   DENSELBEN Motor (`_ausMappingZurueck` / `baueAusMapping`) — kein zweiter daneben.

   Warum die Code-Prüfung trotzdem gebaut ist, obwohl JSON keine Funktion tragen kann:
   `modulEinlassen` nimmt Rohtext ODER ein bereits geparstes Objekt. Der zweite Weg ist der,
   auf dem ein Funktionswert ankäme. `formatModulPruefen` läuft darum den ganzen Baum ab.

   WAS DIESE FORM NICHT AUSDRÜCKT, steht je Kanal in einem Satz im Bericht zu A298. Wo ein
   eigener Parser zwingend bleibt (FHIR-IPS, CAMT.053, XMeld, ELSTER), ist das die Grenze
   zwischen Werkzeug und Plattform und kein Mangel. */

// Die eingebauten Leser, NAMENTLICH wählbar. Ein Modul nennt einen Namen; die Funktion stellt
// der Kern. Ein Name, den diese Tabelle nicht kennt, verwirft das Modul — das ist die Stelle,
// an der „Beschreibung, niemals Code" mechanisch wird und nicht nur behauptet.
/* ══ F1 — DIE LESER-KENNUNGEN TRAGEN IHRE VERSION (20.08.2026) ═════════════════════════════
   DIE AUFLAGE AUS U2-ADR-151 IST HIER EINGELÖST: „Wird der dritte Leser gebaut, werden `json`
   und `vcard-erste` IM SELBEN ZUG mit umbenannt. Danach ist es teuer." Der dritte und vierte
   Leser (`xml@1`, `csv@1`) entstehen in diesem Zug — also jetzt.

   WARUM ÜBERHAUPT: die Leser-Kennung reist in Bürgerdateien. `formatModule` ist ein Schlüssel
   des leeren Depots und steht in `VOLLEXPORT_STRUKTURELL_SCHLUESSEL` — ein Modul, das eine
   Kammer heute einlässt, trägt seinen `leser`-Namen für immer mit. Ändert sich später die
   Lesart (etwa: `json` liefert Arrays nicht mehr als `null`), gibt es keine Stelle, an der ein
   Modul sagen könnte, WELCHE Fassung es meinte.

   DIE FORM IST DIESELBE WIE BEI DEN FORMAT-KENNUNGEN (U2-ADR-151): `<name>@<version>`. Kein
   zweiter Kennungsraum, keine zweite Regel.

   DER RÜCKWEG IST PFLICHT UND STEHT IM CODE, NICHT IN EINER NOTIZ: `fruehereKennungen` je
   Eintrag, aufgelöst von `leserAufloesen`. Ein Depot, das nie durch die Migrationsstufe lief,
   trägt `leser: 'json'` — und wird weiter verstanden. Ohne diesen Rückweg wäre die Umbenennung
   genau der Bruch, gegen den U2-ADR-151 gebaut ist. */
const _FORMAT_LIST_MAX = 1000;   // entries of a list that a format module turns into entries of a field
const FORMAT_LESER = Object.freeze({
  ...FORMAT_FUNCTIONS.readers,   // from formats/
  // Ein JSON-Dokument als Objekt. Deckt die vier weiten Fälle aus A272 (sd-jwt-vc-*, bildungsangaben)
  // und die beiden ohne Erkenner (xoev-verwaltung, fim-json).
  'json@1': Object.freeze({
    fruehereKennungen: Object.freeze(['json']),
    lies: (text) => { const o = _jsonParse(text); return (o && typeof o === 'object' && !Array.isArray(o)) ? o : null; },
  }),
  /* B1 — EIN XML-BAUM ALS OBJEKT. Der dritte Leser, und er erbt fast alles: `parseXML` ist
     seit A272 ein allgemeiner, namensraum-agnostischer Parser mit drei Nutzern; hier kommt
     ein vierter DANEBEN, keiner hinein. Die zwei bestehenden XML-Wege (CAMT.053, XMeld)
     bleiben unberührt.

     DIE KONVENTION IST NICHT ERFUNDEN, SIE IST ÜBERNOMMEN (s. U2-ADR-155):
       · Der Schlüssel ist der ELEMENTNAME ohne Präfix, adressiert über den PFAD — genau die
         Form, die `quelle`/`zuordnung.ziel` für JSON schon haben. Wer für XML anders
         entschiede, führte zwei Konventionen nebeneinander.
       · Wiederholungen: mehrere gleichnamige Kinder werden ein ARRAY. Damit gilt dieselbe
         Regel wie überall sonst — ohne `alsListe` nimmt der Kanal den ersten Eintrag, mit
         `alsListe` die ganze Liste. `vcard-erste` konnte das nicht, weil er Daten
         liefert und keine Struktur; `parseXML` liefert Struktur, und die Einschränkung von
         vCard ist darum kein Vorbild.
       · Namensräume: agnostisch, wie `parseXML` es ohnehin tut — ab hier als ZUSAGE
         ausgesprochen und nicht nur als Verhalten. Zwei Elemente gleichen lokalen Namens aus
         verschiedenen Namensräumen sind dasselbe.
       · Attribute unter `@name`, gemischter Text unter `#text`, der Wurzelname unter `#name`.
         Drei Zeichen, die ein XML-Name nicht tragen kann — eine Kollision ist ausgeschlossen,
         nicht unwahrscheinlich. `#name` ist der Grund, warum ein Modul ein XML-Format am
         Wurzelelement ERKENNEN kann (`erkennen: [{ pfad: '#name', gleich: 'Document' }]`). */
  'xml@1': Object.freeze({
    fruehereKennungen: Object.freeze([]),
    lies: (text) => {
      const wurzel = parseXML(text);
      if (!wurzel || typeof wurzel !== 'object' || !wurzel.name) return null;
      return _xmlKnotenAlsObjekt(wurzel, true);
    },
  }),
});

/* ══ K1 GERÄTE-IMPORT — EIN ZIP LESEN (05.12.2026, Bauplan Geräte-Import M1) ══════════════════════════════════════════
   Geräte-Exporte kommen oft als ZIP mit einer großen XML- oder CSV-Datei darin (mehrere hundert MB entpackt). Gelesen wird
   das Verzeichnis am Ende der Datei (End of Central Directory, bei großen Dateien in der ZIP64-Form) und daraus je Eintrag
   Name, Methode und Größen. Ein Eintrag wird mit dem DecompressionStream des Browsers in Stücken entpackt ('deflate-raw',
   dasselbe Verfahren wie `_anfrageInflateBegrenzt`) oder bei Methode 0 (stored) unverändert gereicht. Die Stücke gehen an
   `jeStueck`, damit ein Strom-Leser sie gleich weiterliest und nie die ganze Datei als ein Text entsteht.
   FAIL CLOSED, wirft nie: jedes Problem ist ein benannter `grund`.
     kein-zip                 kein Verzeichnis am Ende der Datei
     zip-verzeichnis-kaputt   Verzeichnis oder lokaler Kopf liegt außerhalb der Datei oder trägt eine falsche Kennung
     zip-zu-viele-eintraege   mehr als ZIP_GRENZEN.eintraege
     zip-ueberlappend         die Daten zweier Einträge überlappen sich oder das Verzeichnis (Muster der Zip-Bomben)
     zip-pfad                 ein Name ist absolut, enthält '..', '\' oder ':' (der Eintrag wird nicht gelesen)
     zip-verschluesselt       der Eintrag ist verschlüsselt (wird nicht gelesen)
     zip-methode              weder stored noch deflate
     zip-zu-gross             entpackt mehr als angegeben oder mehr als die Grenze des Aufrufers
     zip-pruefsumme           die CRC-32 des Entpackten stimmt nicht
     zip-unlesbar             der Deflate-Strom bricht ab
     entpacken-fehlt          der Browser hat keinen DecompressionStream
   Die Grenzen kann ein Aufrufer (oder eine Probe) nur senken, nie heben. Probe: tests/format-leser-zip.test.js. */
const ZIP_GRENZEN = Object.freeze({ eintraege: 65535, eintragBytes: 8 * 1024 * 1024 * 1024 });
function _zipGrenzen(grenzen) {
  const g = grenzen || {};
  const senken = (wert, max) => (Number.isInteger(wert) && wert >= 0 && wert < max ? wert : max);
  return { eintraege: senken(g.eintraege, ZIP_GRENZEN.eintraege), eintragBytes: senken(g.eintragBytes, ZIP_GRENZEN.eintragBytes) };
}
const _ZIP_CRC_TABELLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function _zipCrcWeiter(crc, u8) {
  let c = (crc ^ 0xFFFFFFFF) >>> 0;
  for (let i = 0; i < u8.length; i++) c = _ZIP_CRC_TABELLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function _zipBytes(eingang) {
  if (!eingang || typeof eingang !== 'object') return null;
  if (ArrayBuffer.isView(eingang)) return new Uint8Array(eingang.buffer, eingang.byteOffset, eingang.byteLength);
  if (typeof eingang.byteLength === 'number') { try { return new Uint8Array(eingang); } catch (e) { return null; } }
  return null;
}
// Kleine Leser über einen DataView; eine 64-Bit-Zahl über 2^53 ist für eine Datei im Browser ohnehin nicht lesbar und gilt als kaputt.
function _zipU64(dv, o) { const lo = dv.getUint32(o, true), hi = dv.getUint32(o + 4, true); return hi >= 0x200000 ? -1 : hi * 0x100000000 + lo; }
function _zipName(u8, utf8) {
  if (utf8) { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return null; } }
  let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);   // ohne UTF-8-Marke: Byte für Byte
  return s;
}
function _zipPfadUnzulaessig(name) {
  if (typeof name !== 'string' || !name || name.charAt(0) === '/' || name.indexOf('\\') >= 0 || name.indexOf(':') >= 0) return true;
  return name.split('/').some((teil) => teil === '..');
}
function zipVerzeichnisLesen(eingang, grenzen) {
  const aus = { eintraege: [], grund: null };
  const nein = (g) => { aus.eintraege = []; aus.grund = g; return aus; };
  const u8 = _zipBytes(eingang);
  if (!u8 || u8.length < 22) return nein('kein-zip');
  const g = _zipGrenzen(grenzen);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 0xFFFF); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return nein('kein-zip');
  let anzahl = dv.getUint16(eocd + 10, true), cdGroesse = dv.getUint32(eocd + 12, true), cdOffset = dv.getUint32(eocd + 16, true);
  if (anzahl === 0xFFFF || cdGroesse === 0xFFFFFFFF || cdOffset === 0xFFFFFFFF) {
    const loc = eocd - 20;
    if (loc < 0 || dv.getUint32(loc, true) !== 0x07064b50) return nein('zip-verzeichnis-kaputt');
    const z64 = _zipU64(dv, loc + 8);
    if (z64 < 0 || z64 + 56 > u8.length || dv.getUint32(z64, true) !== 0x06064b50) return nein('zip-verzeichnis-kaputt');
    anzahl = _zipU64(dv, z64 + 32); cdGroesse = _zipU64(dv, z64 + 40); cdOffset = _zipU64(dv, z64 + 48);
    if (anzahl < 0 || cdGroesse < 0 || cdOffset < 0) return nein('zip-verzeichnis-kaputt');
  }
  if (anzahl > g.eintraege) return nein('zip-zu-viele-eintraege');
  if (cdOffset + cdGroesse > u8.length) return nein('zip-verzeichnis-kaputt');
  let p = cdOffset;
  for (let n = 0; n < anzahl; n++) {
    if (p + 46 > cdOffset + cdGroesse || dv.getUint32(p, true) !== 0x02014b50) return nein('zip-verzeichnis-kaputt');
    const flags = dv.getUint16(p + 8, true), methode = dv.getUint16(p + 10, true), crc32 = dv.getUint32(p + 16, true);
    let komprimiert = dv.getUint32(p + 20, true), entpackt = dv.getUint32(p + 24, true);
    const nLen = dv.getUint16(p + 28, true), xLen = dv.getUint16(p + 30, true), kLen = dv.getUint16(p + 32, true);
    let lokal = dv.getUint32(p + 42, true);
    if (p + 46 + nLen + xLen + kLen > cdOffset + cdGroesse) return nein('zip-verzeichnis-kaputt');
    // ZIP64-Zusatz (Kennung 1): die Felder, die 0xFFFFFFFF tragen, in dieser Reihenfolge als 64-Bit-Zahl.
    for (let x = p + 46 + nLen; x + 4 <= p + 46 + nLen + xLen;) {
      const id = dv.getUint16(x, true), len = dv.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (entpackt === 0xFFFFFFFF && q + 8 <= x + 4 + len) { entpackt = _zipU64(dv, q); q += 8; }
        if (komprimiert === 0xFFFFFFFF && q + 8 <= x + 4 + len) { komprimiert = _zipU64(dv, q); q += 8; }
        if (lokal === 0xFFFFFFFF && q + 8 <= x + 4 + len) { lokal = _zipU64(dv, q); }
      }
      x += 4 + len;
    }
    if (entpackt < 0 || komprimiert < 0 || lokal < 0) return nein('zip-verzeichnis-kaputt');
    const name = _zipName(u8.subarray(p + 46, p + 46 + nLen), (flags & 0x0800) !== 0);
    if (name === null) return nein('zip-verzeichnis-kaputt');
    const e = { name, methode, komprimiert, entpackt, crc32, lokal, daten: -1, ordner: name.endsWith('/'), abgewiesen: null };
    if (_zipPfadUnzulaessig(name)) e.abgewiesen = 'zip-pfad';
    else if (flags & 0x0001) e.abgewiesen = 'zip-verschluesselt';
    else if (methode !== 0 && methode !== 8) e.abgewiesen = 'zip-methode';
    // Der lokale Kopf sagt, wo die Daten beginnen; seine Länge kann von der im Verzeichnis abweichen.
    if (lokal + 30 > u8.length || dv.getUint32(lokal, true) !== 0x04034b50) return nein('zip-verzeichnis-kaputt');
    e.daten = lokal + 30 + dv.getUint16(lokal + 26, true) + dv.getUint16(lokal + 28, true);
    if (e.daten + komprimiert > cdOffset) return nein('zip-ueberlappend');
    aus.eintraege.push(e);
    p += 46 + nLen + xLen + kLen;
  }
  // Keine zwei Einträge dürfen dieselben Bytes teilen: ein Bombenmuster, bei dem viele Einträge auf einen Strom zeigen.
  const sortiert = aus.eintraege.slice().sort((a, b) => a.lokal - b.lokal);
  for (let i = 1; i < sortiert.length; i++) {
    if (sortiert[i].lokal < sortiert[i - 1].daten + sortiert[i - 1].komprimiert) return nein('zip-ueberlappend');
  }
  return aus;
}
/* Einen Eintrag entpacken. Ohne `opt.jeStueck` kommt { bytes } zurück (für kleine Einträge); mit `jeStueck(u8)` gehen die
   Stücke dorthin, und zurück kommt { bytes: null, laenge }. Abgebrochen wird, sobald mehr entsteht als der Eintrag angibt oder als
   `opt.max` (nur senken). Am Ende muss die CRC-32 stimmen. Ein Rückgabewert `false` aus `jeStueck` bricht ohne Grund ab. */
async function zipEintragLesen(eingang, eintrag, opt) {
  const o = opt || {};
  const u8 = _zipBytes(eingang);
  if (!u8 || !eintrag || typeof eintrag !== 'object') return { grund: 'zip-verzeichnis-kaputt' };
  if (eintrag.abgewiesen) return { grund: eintrag.abgewiesen };
  const max = Math.min(_zipGrenzen({ eintragBytes: o.max }).eintragBytes, eintrag.entpackt);
  if (eintrag.entpackt > _zipGrenzen({ eintragBytes: o.max }).eintragBytes) return { grund: 'zip-zu-gross' };
  if (!(eintrag.daten >= 0) || eintrag.daten + eintrag.komprimiert > u8.length) return { grund: 'zip-verzeichnis-kaputt' };
  const roh = u8.subarray(eintrag.daten, eintrag.daten + eintrag.komprimiert);
  const sammeln = typeof o.jeStueck !== 'function';
  const teile = [];
  let n = 0, crc = 0, abgebrochen = false;
  const nimm = (stueck) => {
    n += stueck.length;
    if (n > max) return false;
    crc = _zipCrcWeiter(crc, stueck);
    if (sammeln) teile.push(stueck);
    else if (o.jeStueck(stueck) === false) abgebrochen = true;
    return true;
  };
  if (eintrag.methode === 0) {
    for (let i = 0; i < roh.length && !abgebrochen; i += 1024 * 1024) {
      if (!nimm(roh.subarray(i, Math.min(roh.length, i + 1024 * 1024)))) return { grund: 'zip-zu-gross' };
    }
  } else {
    if (typeof DecompressionStream !== 'function' || typeof ReadableStream !== 'function') return { grund: 'entpacken-fehlt' };
    let leser;
    try {
      const quelle = new ReadableStream({ start(c) { c.enqueue(roh); c.close(); } });
      leser = quelle.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    } catch (e) { return { grund: 'zip-unlesbar' }; }
    try {
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        if (!nimm(value)) { try { await leser.cancel(); } catch (e) { /* schon zu */ } return { grund: 'zip-zu-gross' }; }
        if (abgebrochen) { try { await leser.cancel(); } catch (e) { /* schon zu */ } break; }
      }
    } catch (e) { return { grund: 'zip-unlesbar' }; }
  }
  if (abgebrochen) return { grund: null, abgebrochen: true, bytes: null, laenge: n };
  if (n !== eintrag.entpackt) return { grund: 'zip-unlesbar' };
  if (crc !== (eintrag.crc32 >>> 0)) return { grund: 'zip-pruefsumme' };
  if (!sammeln) return { grund: null, bytes: null, laenge: n };
  const ganz = new Uint8Array(n);
  let p = 0;
  for (const t of teile) { ganz.set(t, p); p += t.length; }
  return { grund: null, bytes: ganz, laenge: n };
}

/* ══ READING A FILE AS A STREAM (2026-12-05, U2-ADR-530) ══════════════════════════════════════════════════════════════
   The readers of the single formats (xml-strom@1, csv-strom@1) stand in formats/ (table `streams`). They get bytes in pieces, build no tree and report
   only what the caller asks for; each ends with a named reason and never throws. Here stand the limits, which a caller can only lower, and the decoding
   of UTF-8 across the pieces. Test: tests/format-leser-strom.test.js. */
const STROM_GRENZEN = Object.freeze({ bytes: ZIP_GRENZEN.eintragBytes, einheiten: 50 * 1000 * 1000 });
function _stromGrenzen(grenzen) {
  const g = grenzen || {};
  const senken = (wert, max) => (Number.isInteger(wert) && wert >= 0 && wert < max ? wert : max);
  return { bytes: senken(g.bytes, STROM_GRENZEN.bytes), einheiten: senken(g.einheiten, STROM_GRENZEN.einheiten) };
}
/* Called with bytes: the next piece; without: the end. Bytes that are no UTF-8 throw. */
function _utf8Stream() {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return (...given) => (given.length ? decoder.decode(given[0], { stream: true }) : decoder.decode());
}
/* Text in UTF-8 that was read as Windows-1252 or Latin-1: a letter beyond ASCII then stands as two or more characters, a lead byte and its followers.
   Found by the bytes, so it holds for every language: one pair with the lead byte C3 (letters of Latin-1) is enough; other scripts count when the
   whole text read back into bytes is valid UTF-8. */
const _WINDOWS_1252_BYTES = new Map([...new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 128 }, (_, i) => i + 128))].map((c, i) => [c.charCodeAt(0), i + 128]));
function _readInWrongEncoding(text) {
  const bytes = Array.from(text, (c) => { const code = c.codePointAt(0); return code < 256 ? code : _WINDOWS_1252_BYTES.get(code); });
  if (!bytes.some((b) => b === undefined || b > 127)) return false;
  if (bytes.some((b, i) => b === 0xc3 && bytes[i + 1] >= 0x80 && bytes[i + 1] <= 0xbf)) return true;
  if (bytes.includes(undefined)) return false;
  try { new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes)); return true; } catch (_) { return false; }
}

/* ══ M1 GERÄTE-IMPORT — EIN FORMAT-MODUL MIT MESSREIHE (U2-ADR-530, 05.12.2026, Nachtrag zu U2-ADR-465) ══════════════════════════
   Ein Format-Modul, das `messreihe` statt `zuordnung` trägt, beschreibt eine Datei voller Messwerte (ein Geräte-Export). Es nennt nur Werte:
     leser        die äußere Lesart aus STROM_LESER: 'zip@1' (ein Behälter), 'xml-strom@1' oder 'csv-strom@1'
     eintrag      bei 'zip@1': der Name des Eintrags im ZIP, oder eine Liste von Namen (der erste vorhandene gilt)
     innererLeser bei 'zip@1': die Lesart des Eintrags ('xml-strom@1' oder 'csv-strom@1')
     einheiten    bei XML: die Elemente, die je eine Einheit sind (s. formats/xml-stream.js)
     erkennen     wie bei jedem Format-Modul; bei XML prüft der Kern `#name` an der Wurzel, sobald sie gelesen ist
     messreihe    die Regeln, je Regel:
       wenn       { attribut: wert, … } — alle müssen gleich sein (bei CSV sind die Attribute die Spalten)
       code       { system, code }, einheit (UCUM), art 'einzel' | 'tag', bei 'tag' zusätzlich tag 'summe' | 'mittel'
       wert       der Name des Attributs mit der Zahl; oder dauer: true (Minuten zwischen beginn und ende); faktor (optional, Zahl)
       beginn, ende, geraet, app   die Namen der Attribute
       nurWerte   (optional) nur Einheiten, deren Attribut `wert` einen dieser Texte trägt (bei dauer: true)
       komponenten [{ wenn, code, wert, faktor? }] — die Kinder einer Einheit (Blutdruck: systolisch, diastolisch)
   DER KERN KENNT KEIN GERÄT. Was ein Hersteller wie nennt, steht im Modul; ein weiteres Gerät oder Format ist ein weiteres Modul.
   Ein Zeitstempel wird in ISO 8601 gebracht (`JJJJ-MM-TT hh:mm:ss ±hhmm` ist dieselbe Angabe in anderer Schreibweise); der Tag eines
   Tageswerts ist der Kalendertag in der Zeitzone des Zeitstempels. Es gibt keine Schwelle und keine Bewertung (E4).
   FAIL CLOSED, wirft nie. Gründe des Moduls: messreihe-form, messreihe-leser, messreihe-regel, messreihe-einheit. Gründe des Lesens: die von zip@1 und den
   Strom-Lesern, dazu messreihe-eintrag-fehlt (kein genannter Eintrag im ZIP) und messreihe-nicht-erkannt (die Wurzel passt nicht).
   Probe: tests/geraete-import-messreihe.test.js. */
const STROM_LESER = Object.freeze({
  ...FORMAT_FUNCTIONS.streams,   // from formats/
  'zip@1': Object.freeze({ behaelter: true }),
});
const _MESSREIHE_REGELN_HOECHSTENS = 500;
function _messreiheName(n) { return typeof n === 'string' && /^[A-Za-z_][A-Za-z0-9_.:-]{0,127}$/.test(n) && _FORMAT_PFAD_VERBOTEN.indexOf(n) < 0; }
function _messreiheWenn(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w) || !Object.keys(w).length) return null;
  const aus = {};
  for (const k of Object.keys(w)) { if (!_messreiheName(k) || typeof w[k] !== 'string') return null; aus[k] = w[k]; }
  return aus;
}
function _messreiheRegelPruefen(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const wenn = _messreiheWenn(r.wenn), code = _messwertCode(r.code);
  if (!wenn || !code || typeof r.einheit !== 'string' || !r.einheit) return null;
  if (r.art !== 'einzel' && r.art !== 'tag') return null;
  if (r.art === 'tag' && r.tag !== 'summe' && r.tag !== 'mittel') return null;
  const aus = { wenn, code, einheit: r.einheit, art: r.art };
  if (r.art === 'tag') aus.tag = r.tag;
  // `label`: die Überschrift des Werts in der Sprache des Moduls (PDF der Messwerte); ohne sie steht der Code.
  if (r.label != null) { if (typeof r.label !== 'string' || !r.label.trim() || r.label.length > 200) return null; aus.label = r.label.trim(); }
  for (const n of ['beginn', 'ende', 'geraet', 'app']) {
    if (r[n] == null) continue;
    if (!_messreiheName(r[n])) return null;
    aus[n] = r[n];
  }
  if (!aus.beginn) return null;
  // `kennung`: die Attribute, mit denen die Quelle einen Einzelwert selbst kennzeichnet (Apple Health: creationDate, sourceName).
  if (r.kennung != null) {
    if (r.art !== 'einzel' || !Array.isArray(r.kennung) || !r.kennung.length || r.kennung.length > 4 || !r.kennung.every(_messreiheName)) return null;
    aus.kennung = r.kennung.slice();
  }
  if (r.faktor != null) { if (_messwertZahl(r.faktor) === null) return null; aus.faktor = r.faktor; }
  // `fhir` (09.12.2026, U2-ADR-530 Nr. 8): Kategorie und Profil der Observation zu diesem Code, wie der Standard sie festlegt. Sie stehen
  // im Modul, nicht im Kern; der Export übernimmt sie (_messwertFhir).
  if (Array.isArray(r.komponenten)) {
    if (!r.komponenten.length || r.art !== 'einzel' || r.wert != null || r.dauer) return null;
    aus.komponenten = [];
    for (const k of r.komponenten) {
      const kw = _messreiheWenn(k && k.wenn), kc = _messwertCode(k && k.code);
      if (!kw || !kc || !_messreiheName(k.wert)) return null;
      const ka = { wenn: kw, code: kc, wert: k.wert };
      if (k.faktor != null) { if (_messwertZahl(k.faktor) === null) return null; ka.faktor = k.faktor; }
      aus.komponenten.push(ka);
    }
  } else if (r.dauer === true) {
    if (!aus.ende) return null;
    aus.dauer = true;
    if (r.wert != null) { if (!_messreiheName(r.wert)) return null; aus.wert = r.wert; }
    if (r.nurWerte != null) {
      if (!Array.isArray(r.nurWerte) || !r.nurWerte.length || !aus.wert || r.nurWerte.some((x) => typeof x !== 'string')) return null;
      aus.nurWerte = r.nurWerte.slice();
    }
  } else {
    if (!_messreiheName(r.wert) || r.nurWerte != null) return null;
    aus.wert = r.wert;
  }
  return aus;
}
/* Die Prüfung eines Moduls mit `messreihe`. Gerufen aus formatModulPruefen, bevor dort `sektor` verlangt wird: das Ziel ist das
   Register messwerte, kein Bereich. Liefert dieselbe Form wie formatModulPruefen; der Kanal trägt `art: 'messreihe'`. Ein solcher
   Kanal ist kein Eintrag in alleImportFormate (formatModulZuImportKanal findet für ihn keinen Leser); ihn liest die zweite Lesestelle. */
/* Ein Format-Modul mit Teil `ausgabe` (09.12.2026, U2-ADR-530 Nr. 8 Berichtigung): Register, Vorlage, Teile, Angaben je Code, MIME und
   Endung. Die Register, die eine Ausgabe tragen können, nennt der Kern (_AUSGABE_REGISTER); alles andere steht im Modul. */
const _AUSGABE_REGISTER = Object.freeze(['messwerte', 'bereich']);
// Die erlaubten Datenformate einer Ausgabe; `+json`/`+xml` steht für jede strukturierte Endung dieser Art unter application/ (RFC 6839).
// They and the endings are named by the module of the formats (format-angaben, `module-form`); without them no module with an output is taken in.
function _outputAllowed(list, value) { const names = formatAngaben('module-form')[list]; return Array.isArray(names) && names.indexOf(value) >= 0; }
const _OUTPUT_MIME_BARRED = /xhtml|html|svg|script/, _OUTPUT_ENDING_BARRED = /^(?:[xs]?html?|svgz?|[cm]?js)$/;   // whatever a module names
function _formatAusgabeModulPruefen(modul, richtung, verworfene) {
  const nein = (grund) => ({ gueltig: false, grund, kanal: null, verworfene });
  if (richtung !== 'export') return nein('ausgabe-form');
  if (modul.zuordnung != null || modul.sektor != null || modul.quelle != null || modul.messreihe != null) return nein('ausgabe-form');
  if (typeof modul.label !== 'string' || !modul.label.trim()) return nein('label');
  if (!_istReinerText(modul.label)) return nein('kein-reiner-text');
  const _sprGrund = _modulSpracheGrund(modul);
  if (_sprGrund) return nein(_sprGrund);
  // Nur Datenformate (Bedingung Krypto 09.12.2026): nie eine Seite, ein Bild mit Skript oder ein Skript mit den Daten der Person.
  if (typeof modul.mime !== 'string' || _OUTPUT_MIME_BARRED.test(modul.mime)
    || !_outputAllowed('outputKinds', modul.mime.replace(/^application\/[a-z0-9.-]{1,60}(?=\+[a-z]+$)/, ''))) return nein('ausgabe-form');
  const endung = modul.endung;
  if (_OUTPUT_ENDING_BARRED.test(endung) || !_outputAllowed('outputEndings', endung)) return nein('ausgabe-form');
  const a = modul.ausgabe;
  if (!a || typeof a !== 'object' || Array.isArray(a) || _AUSGABE_REGISTER.indexOf(a.register) < 0) return nein('ausgabe-form');
  const teile = (a.teile == null) ? {} : a.teile;
  if (!teile || typeof teile !== 'object' || Array.isArray(teile)) return nein('ausgabe-vorlage');
  if (Object.keys(teile).some((n) => !/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(n) || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(n) >= 0)) return nein('ausgabe-vorlage');
  if (!a.vorlage || typeof a.vorlage !== 'object') return nein('ausgabe-vorlage');
  // Register `bereich` (15.12.2026): das Modul nennt seinen Bereich; ob es ihn gibt, entscheidet der Bau der Ausgabe.
  if ((a.register === 'bereich') !== (a.bereich != null)) return nein('ausgabe-form');
  if (a.bereich != null && (typeof a.bereich !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(a.bereich))) return nein('ausgabe-form');
  const tabellen = _vorlageTabellenPruefen(a.tabellen);
  if (!tabellen) return nein('ausgabe-vorlage');
  // Die Kennungen, die das Modul je Ausgabe neu braucht (fullUrl je Ressource): nur Namen, der Kern erzeugt je Name eine uuid.
  const kennungen = (a.kennungen == null) ? [] : a.kennungen;
  if (!Array.isArray(kennungen) || kennungen.length > 50 || new Set(kennungen).size !== kennungen.length
    || kennungen.some((n) => typeof n !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(n) || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(n) >= 0)) return nein('ausgabe-form');
  // Freigabe einer Kennung (15.12.2026): je Eintrag ein Name für den Kontext und eine Rolle; Art, System und Form legt das Rechtsraum-Modul fest.
  // `freigabePflicht`: ohne jede der genannten Freigaben entsteht keine Datei.
  const freigabe = (a.freigabe == null) ? [] : a.freigabe;
  if (!Array.isArray(freigabe) || freigabe.length > 50 || freigabe.some((e) => !e || typeof e !== 'object' || Array.isArray(e)
    || Object.keys(e).some((x) => x !== 'name' && x !== 'kennung') || typeof e.name !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(e.name)
    || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(e.name) >= 0 || typeof e.kennung !== 'string' || !_KENNUNGSART_NAME.test(e.kennung))
    || new Set(freigabe.map((e) => e.name)).size !== freigabe.length) return nein('ausgabe-form');
  // `needsIdentity` (U2-ADR-107): no file without the name and the date of birth; only an output of an area carries the person and can hold to it.
  const flag = (v, possible) => v == null || (typeof v === 'boolean' && (!v || possible));
  if (!flag(a.freigabePflicht, freigabe.length > 0) || !flag(a.needsIdentity, a.bereich != null)) return nein('ausgabe-form');
  const zaehler = { n: 0, tabellen };
  if (!_vorlageFormPruefen(a.vorlage, teile, zaehler)) return nein('ausgabe-vorlage');
  for (const n of Object.keys(teile)) if (!_vorlageFormPruefen(teile[n], teile, zaehler)) return nein('ausgabe-vorlage');
  if (_vorlageTeileZyklisch(teile)) return nein('ausgabe-vorlage');
  if (!Array.isArray(a.jeCode == null ? [] : a.jeCode)) return nein('ausgabe-vorlage');
  const jeCode = [];
  for (const e of (a.jeCode == null ? [] : a.jeCode)) {
    const code = e && _messwertCode(e.code);
    if (!code || !e.angaben || typeof e.angaben !== 'object' || Array.isArray(e.angaben) || !_vorlageFormPruefen(e.angaben, {}, zaehler)) return nein('ausgabe-vorlage');
    jeCode.push({ code, angaben: e.angaben });
  }
  const plan = _planTeilePruefen(a);
  if (!plan) return nein('ausgabe-plan');
  return { gueltig: true, grund: null, verworfene, kanal: Object.assign({ art: 'ausgabe', format: modul.format, richtung: 'export', label: _formatModulText(modul, '', modul.label),
    mime: modul.mime, endung: modul.endung, register: a.register, bereich: a.bereich, vorlage: a.vorlage, teile, tabellen, kennungen, jeCode,
    freigabe: freigabe.map((e) => ({ name: e.name, kennung: e.kennung })), freigabePflicht: a.freigabePflicht === true, needsIdentity: a.needsIdentity === true }, plan) };
}
/* PLAN-AUSGABE (18.12.2026; Bedingungen Krypto K1–K8). Ein Ausgabe-Modul kann neben der
   Vorlage drei Teile tragen, die der Kern auslegt, ohne ein Format zu kennen:
     · `wahlen`: Fragen an die Person vor der Ausgabe ({ name, label }); die Antwort liegt im Kontext unter `wahl.<name>`, nur bei Ja;
     · `seiten`: wie die Einträge einer Liste im Baum auf Seiten verteilt werden (Zeilen je Seite, Zeichen je Träger, Zeilengewicht,
       Attribute für Seite und Seitenzahl an der Wurzel);
     · `traeger`: je Seite ein Code (heute `datamatrix`), das XML ohne Prolog im Zeichensatz der `ausgabewerte`.
   Alle Zahlen haben feste Grenzen (K2), alle Namen die feste Form ohne __proto__/constructor/prototype (K3). Fehlt ein Teil, gilt er nicht.
   Proben: tests/plan-ausgabe-seiten.test.js. */
const _PLAN_NAME = /^[A-Za-z][A-Za-z0-9]{0,40}$/;
const _PLAN_TEXTKENNUNG = /^[A-Za-z][A-Za-z0-9_-]{0,40}:[A-Za-z0-9:._@-]{1,160}$/;   // eine Kennung des Textsatzes (Vorsilbe:Rest), nie Text
const _PLAN_WAHLEN_HOECHSTENS = 10;
const _PLAN_GEWICHT_HOECHSTENS = 10;
const _PLAN_ZEILEN_HOECHSTENS = 100;
const _PLAN_SEITEN_HOECHSTENS = 99;
// Data Matrix ECC200, größtes Symbol 144×144: 1556 Byte (ISO/IEC 16022:2006, Tabelle 7). Ein Träger nimmt nie mehr.
const _PLAN_DATAMATRIX_BYTE_HOECHSTENS = 1556;
function _planNameOk(n) { return typeof n === 'string' && _PLAN_NAME.test(n) && _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(n) < 0; }
function _planAttrNameOk(n) { return typeof n === 'string' && _VORLAGE_ATTR_NAME.test(n) && !/^xml/i.test(n) && _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(n) < 0; }
function _planGanz(x, min, max) { return Number.isInteger(x) && x >= min && x <= max; }
function _planTeilePruefen(a) {
  const aus = {};
  if (a.wahlen != null) {
    if (!Array.isArray(a.wahlen) || !a.wahlen.length || a.wahlen.length > _PLAN_WAHLEN_HOECHSTENS) return null;
    const wahlen = [];
    for (const w of a.wahlen) {
      if (!w || typeof w !== 'object' || Array.isArray(w) || Object.keys(w).some((k) => k !== 'name' && k !== 'label')) return null;
      if (!_planNameOk(w.name) || typeof w.label !== 'string' || !_PLAN_TEXTKENNUNG.test(w.label)) return null;
      if (wahlen.some((x) => x.name === w.name)) return null;
      wahlen.push({ name: w.name, label: w.label });
    }
    aus.wahlen = wahlen;
  }
  if (a.seiten != null) {
    const t = a.seiten;
    const erlaubt = ['liste', 'zeilen', 'seitenHoechstens', 'zeichenJeTraeger', 'gewicht', 'attrSeite', 'attrSeiten'];
    if (!t || typeof t !== 'object' || Array.isArray(t) || Object.keys(t).some((k) => erlaubt.indexOf(k) < 0)) return null;
    const liste = _formatPfadTeile(t.liste);
    if (!liste || liste.length < 2 || liste.some((x) => !_xmlNameGueltig(x))) return null;
    if (!_planGanz(t.zeilen, 1, _PLAN_ZEILEN_HOECHSTENS) || !_planGanz(t.seitenHoechstens, 1, _PLAN_SEITEN_HOECHSTENS)) return null;
    if (!_planGanz(t.zeichenJeTraeger, 1, _PLAN_DATAMATRIX_BYTE_HOECHSTENS)) return null;
    if (!_planAttrNameOk(t.attrSeite) || !_planAttrNameOk(t.attrSeiten) || t.attrSeite === t.attrSeiten) return null;
    const gewicht = [];
    for (const r of (t.gewicht == null ? [] : t.gewicht)) {
      if (!r || typeof r !== 'object' || Array.isArray(r) || gewicht.length >= _PLAN_GEWICHT_HOECHSTENS) return null;
      if (!_planGanz(r.plus, 1, 5)) return null;
      if (r.attr != null && Object.keys(r).every((k) => k === 'attr' || k === 'plus') && _planAttrNameOk(r.attr)) { gewicht.push({ attr: r.attr, plus: r.plus }); continue; }
      if (r.liste != null && Object.keys(r).every((k) => ['liste', 'anzahl', 'plus'].indexOf(k) >= 0) && _xmlNameGueltig(r.liste)
        && _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(r.liste) < 0 && _planGanz(r.anzahl, 1, 50)) { gewicht.push({ liste: r.liste, anzahl: r.anzahl, plus: r.plus }); continue; }
      return null;
    }
    aus.seiten = { liste, zeilen: t.zeilen, seitenHoechstens: t.seitenHoechstens, zeichenJeTraeger: t.zeichenJeTraeger, gewicht,
      attrSeite: t.attrSeite, attrSeiten: t.attrSeiten };
  }
  // `namen` (Beschriftung je Zielname, für die Meldung an die Person): Kennungen des Textsatzes, nie Text.
  if (a.namen != null) {
    const n = a.namen;
    if (!n || typeof n !== 'object' || Array.isArray(n) || Object.keys(n).length > _VORLAGE_ATTR_HOECHSTENS) return null;
    for (const k of Object.keys(n)) if (!_planAttrNameOk(k) || typeof n[k] !== 'string' || !_PLAN_TEXTKENNUNG.test(n[k])) return null;
    aus.namen = Object.assign({}, n);
  }
  if (a.traeger != null) {
    const t = a.traeger;
    if (!t || typeof t !== 'object' || Array.isArray(t) || Object.keys(t).some((k) => k !== 'art') || t.art !== 'datamatrix') return null;
    if (!aus.seiten) return null;   // ein Träger je Seite: ohne Seiten-Teil keine Grenze für den Code
    aus.traeger = { art: 'datamatrix' };
  }
  if (a.blatt != null) {
    if (!aus.seiten) return null;
    const b = _planBlattPruefen(a.blatt, aus);
    if (!b) return null;
    aus.blatt = b;
  }
  return aus;
}
/* Das Zeilengewicht eines Eintrags: 1 plus je erfüllter Regel ihr `plus` (ein Attribut steht; eine Kind-Liste hat genau `anzahl` Glieder). */
function _planGewicht(e, regeln) {
  let g = 1;
  for (const r of regeln) {
    if (r.attr && e && Object.prototype.hasOwnProperty.call(e, '@' + r.attr)) g += r.plus;
    else if (r.liste && e && Array.isArray(e[r.liste]) && e[r.liste].length === r.anzahl) g += r.plus;
  }
  return g;
}
/* Ein Baum als XML ohne Prolog (der Träger trägt keinen; Kap. eines Standards, der das verlangt, steht im Modul, nicht hier). */
function planXmlOhneProlog(baum) {
  const namen = baum && typeof baum === 'object' && !Array.isArray(baum) ? Object.keys(baum) : [];
  if (namen.length !== 1 || !_xmlNameGueltig(namen[0])) return null;
  return _xmlElementSchreiben(namen[0], baum[namen[0]], null);
}
/* Der Code eines Trägers (18.12.2026, Plan-Ausgabe): ein Text → Data Matrix ECC200, quadratisch, über den eingebetteten Auszug
   (vdDataMatrix.schreiben; Zeichen bis 0xFF gehen als ISO-8859-1 hinein, Bedingung Krypto K6). Kante und Ruhezone nennt das Blatt
   des Moduls, in Millimetern; die Ruhezone ist mindestens `ruheMm` und mindestens `ruheModule` Module breit. Alle Zahlen haben feste
   Grenzen (K2); mehr als 1556 Byte nimmt kein Symbol. Ohne eingebetteten Auszug null; ein Text, der nicht passt, wirft. */
function planTraegerBild(text, mass) {
  if (typeof vdDataMatrix === 'undefined' || !vdDataMatrix || typeof vdDataMatrix.schreiben !== 'function') return null;
  const m = mass || {};
  const zahl = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  if (!zahl(m.kanteMm, 5, 200) || !zahl(m.ruheMm, 0, 20) || !Number.isInteger(m.ruheModule) || !zahl(m.ruheModule, 0, 10)) throw new Error('traeger-mass');
  const t = String(text == null ? '' : text);
  if (!t || t.length > _PLAN_DATAMATRIX_BYTE_HOECHSTENS) throw new Error('traeger-text');
  const b = vdDataMatrix.schreiben(t);
  const modulMm = m.kanteMm / b.breite;
  const ruhezoneMm = Math.max(m.ruheMm, m.ruheModule * modulMm);
  return { breite: b.breite, hoehe: b.hoehe, bits: b.bits, modulMm, kanteMm: m.kanteMm, ruhezoneMm,
    ruheModule: Math.ceil(ruhezoneMm / modulMm - 1e-9), gesamtMm: m.kanteMm + 2 * ruhezoneMm };
}
