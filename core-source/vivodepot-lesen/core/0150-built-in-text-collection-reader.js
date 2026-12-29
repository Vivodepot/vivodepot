/* Die Kennungen, die die Lese-App selbst rendert. Der Schlüsselraum ist der Zweck: `_textsatzKennungEingebautLesen` fragt nur, ob es
   die Kennung gibt; der Wert ist die deutsche Beschriftung des Kerns als Beleg. */
const TEXTSATZ_EINGEBAUT_LESEN = inhaltAusModul('lese-kennungen', 'objekt');
/* S1 (21.09.2026): die Lese-App trägt keinen vollen englischen Satz mehr. Englisch kommt aus der Datei: aus `data.abWerkMitschrift.sprache`
   (das Sprachmodul des Produkts, das die Datei anlegte, seit U2-ADR-398, 08.09.2026) und aus `data.textsatzModule`. Bis dahin (B3, 16.09.2026)
   säte die Region AB_WERK_TEXTSATZ_EN, ein Auszug aus dem Kern-EN-Modul, ein Basis-Fach für ältere Dateien ohne Mitschrift und für Kennungen,
   die seither zum Kern hinzukamen; die Datei überschrieb sie schon damals. Der Preis, gemessen an echten Dateien: eine englische Datei OHNE
   `abWerkMitschrift.sprache` zeigt Bereichsnamen und Einführungen deutsch (Dateien von vor dem 08.09.2026). Eine Datei MIT Mitschrift zeigt
   dieselbe Darstellung wie vorher, Byte für Byte. Die Oberflächentexte der Lese-App selbst stehen seit 23.12.2026 im englischen Ab-Werk-Textsatz-Modul
   (AB_WERK_TEXTSATZ_LESE_APP). Leerform der Region: null (wie AB_WERK_SPRACHE_PRODUKT im Kern). */
/* AB_WERK_TEXTSATZ_EN:BEGIN */
const AB_WERK_TEXTSATZ_EN = null;
/* AB_WERK_TEXTSATZ_EN:END */
/* Wörtlicher Spiegel von Kerns erster Prüf-Bedingung in `_textsatzTexteUebernehmen`
   (`hasOwnProperty(AB_WERK_TEXTSATZ_DE.texte, kennung)`, vivodepot.html) — eine Kennung, die die
   Lese-App selbst schon als eigene Beschriftung führt, darf ein Modul ÜBERSETZEN. Das öffnet
   KEINEN neuen Namensraum (der Riegel `_istBereichLabelKennungLesen` bleibt unverändert
   bestehen, s. Kommentar darüber) — es macht nur sichtbar, was die Lese-App an Kennungen
   bereits selbst rendert (55s Fund, Auftrag, 07.09.2026). */
function _textsatzKennungEingebautLesen(kennung) {
  return typeof kennung === 'string' && Object.prototype.hasOwnProperty.call(TEXTSATZ_EINGEBAUT_LESEN, kennung);
}
/* Dokumenttexte (`dok:<id>…`) kennt die Lese-App nur aus den Logikmodulen der geöffneten Datei, genau denen, die sie zeigt
   (`_logikModuleAlleLesen`: eigene und mitgereiste). Die App selbst trägt keinen Dokumentinhalt. Die Menge wird beim Anmelden der
   Sprachmodule aus derselben Datei gesetzt (`_textsatzModuleAusDepotAnmelden`). Probe: [Lese-App·Dokumenttexte aus der Datei] mit Rot-Beweis. */
let _LOGIK_MODUL_IDS_LESEN = new Set();
function _logikModulIdsAusDateiSetzenLesen(d) {
  const ids = new Set();
  let liste = [];
  try { liste = d ? _logikModuleAlleLesen(d) : []; } catch (_) { liste = []; }
  for (const m of (Array.isArray(liste) ? liste : [])) if (m && typeof m === 'object' && typeof m.id === 'string' && m.id) ids.add(m.id);
  _LOGIK_MODUL_IDS_LESEN = ids;
  const abWerk = new Set();
  try {
    const ms = d && d.abWerkMitschrift && d.abWerkMitschrift.logikModul;
    for (const m of (Array.isArray(ms) ? ms : [])) if (m && typeof m === 'object' && typeof m.id === 'string' && m.id) abWerk.add(m.id);
  } catch (_) { /* Mitschrift nicht lesbar: nichts ab Werk */ }
  _ABWERK_LOGIK_IDS_LESEN = abWerk;
}
function _istLogikModulKennungLesen(kennung) {
  if (typeof kennung !== 'string' || !kennung.startsWith('dok:')) return false;
  const m = /^dok:([^.#/]+)(?:$|[.#])/.exec(kennung);
  return !!m && _LOGIK_MODUL_IDS_LESEN.has(m[1]);
}
function _textsatzKennungBekannt(kennung) {
  if (typeof kennung !== 'string') return false;
  if (_textsatzKennungEingebautLesen(kennung)) return true;
  if (_istLogikModulKennungLesen(kennung)) return true;
  if (_istBereichLabelKennungLesen(kennung)) return true;
  if (_istAngedocktTextKennungLesen(kennung)) return true;
  if (_istSituationKennungLesen(kennung)) return true;   // SIT: aus den Situationen der geöffneten Datei abgeleitet
  if (_PERSON_ENTRIES_LESEN.textKey && kennung === _PERSON_ENTRIES_LESEN.textKey + '.label') return true;   // das Personenregister, Kennung wie im Kern (_textsatzFeldFuellen)
  if (!kennung.startsWith('strings:') || !kennung.endsWith('.text')) return false;
  const schluessel = kennung.slice('strings:'.length, -'.text'.length);
  /* Der Kennungsraum der Lese-App (LESE_TEXT_SCHLUESSEL), samt den Texten der PDF-Frage (01.12.2026; Probe: [Sprachlücke·PDF-Frage]). */
  return _LESE_TEXT_SCHLUESSEL_MENGE.has(schluessel);
}

/* A479 (Laufzettel Nacht 22./23.08.2026, Posten 8) — DIE REGELN, NICHT NUR DIE TEXTE.
   GEMESSEN gegen den heutigen Kern (nicht nur gegen die Registerzeile übernommen — die
   nannte sechs Regeln, der Kern WENDET nur zwei davon tatsächlich an): `schreibrichtung`
   und `sprachkennung` steuern über `textsatzSchreibrichtungAnwenden`/
   `textsatzSprachkennungAnwenden` `dir`/`lang` am Dokument. `datumsformat`, `dezimaltrenner`,
   `tausendertrenner` und `waehrung` werden im Kern selbst GEPRÜFT UND GESPEICHERT, aber
   NIRGENDS gelesen — `_datumDeutsch` im Kern ist ebenso hart auf „TT.MM.JJJJ" verdrahtet wie
   `datumKurz`/`_datumDeutsch` hier. Die ECHTE Lücke zwischen Kern und Lese-App sind darum
   NUR die zwei tatsächlich wirksamen Regeln — die anderen vier fehlen hier genauso wie dort,
   das ist keine Parität, die diese Anwendung allein herstellen könnte, ohne eine Formatierung
   zu erfinden, die der Kern selbst nicht hat.
   NACHTRAG 05.10.2026 (Befund SPRACHREGELN-NICHT-ANGEWENDET): Kern und Lese-App wenden jetzt alle
   drei Formatregeln an, über dieselbe Formatstelle (`datumAnzeigen`/`zahlAnzeigen`, unten bei
   `textsatzRegeln`). Der eingebaute Satz ist in beiden für Datum und Trenner neutral (ISO, Punkt, kein Tausendertrenner);
   Deutsch kommt aus dem Sprachmodul der Datei (Mitschrift).

   Konstanten UND Prüfer sind wörtlich aus dem Kern gespiegelt (`TEXTSATZ_REGELN_EINGEBAUT`/
   `_ERLAUBT`/`_FORM`, `_textsatzRegelnPruefen`, vivodepot.html) — eine zweite Fassung derselben
   Regel-Tabelle wäre die Kopie, die auseinanderläuft, die A469/A492 an anderer Stelle schon
   gefunden haben. */
const TEXTSATZ_REGELN_EINGEBAUT = Object.freeze({
  schreibrichtung: 'ltr',
  datumsformat: 'yyyy-MM-dd',
  dezimaltrenner: '.',
  tausendertrenner: '',
  // ohne `waehrung` (U2-ADR-480), wie im Kern: die Währung gehört dem Template, nicht dem Gerüst.
  sprachkennung: _textsatzSprachkennungAbWerk(),   // aus den Regeln des Ab-Werk-Textsatzes
});
const _SPRACH_RAHMEN = inhaltAusModul('sprach-rahmen', 'objekt');
const _DATUMSPLATZHALTER_FRUEHER = _SPRACH_RAHMEN.datumsplatzhalterFrueher || {};
/* Datumsmuster nach Unicode CLDR (UTS 35): je genau einmal Tag (d, dd), Monat (M, MM) und Jahr (y, yyyy), in beliebiger Reihenfolge,
   dazwischen freie Trennzeichen; Buchstaben als Text stehen in einfachen Anführungszeichen (d 'de' M 'de' y). Eine Sprache oder ein
   Rechtsraum bringt so die eigene Form mit, der Kern führt keine Liste. Die frühere Schreibweise älterer Module übersetzt das
   Inhalts-Modul `sprach-rahmen` (`datumsplatzhalterFrueher`). Ziffern, Anführungszeichen (") und < > & sind im Text nicht erlaubt: das
   Muster soll kein anderes Datum vortäuschen und kein Markup tragen. Liefert die Teile oder null. */
const _DATUMSMUSTER_TEIL = /'([^']*)'|(d{1,2}|M{1,2}|yyyy|y|H{1,2}|h{1,2}|mm|a)|([^'A-Za-z])/gu;
const _DATUMSMUSTER_TEXT = /^[\p{L}\p{M}\p{P}\p{Zs}\u061C\u200E\u200F]*$/u;
function _datumsmusterLesen(muster) {
  if (typeof muster !== 'string' || !muster || muster.length > 60) return null;
  let m = muster;
  if (m.indexOf('y') < 0) for (const [alt, neu] of Object.entries(_DATUMSPLATZHALTER_FRUEHER)) m = m.split(alt).join(neu);
  const teile = [], gesehen = {};
  let ende = 0;
  for (const t of m.matchAll(_DATUMSMUSTER_TEIL)) {
    if (t.index !== ende) return null;
    ende = t.index + t[0].length;
    const letzter = teile[teile.length - 1];
    if (t[2]) {
      const feld = t[2].charAt(0);
      if (gesehen[feld] || (letzter && letzter.feld && feld !== 'a' && letzter.feld !== 'a')) return null;   // jedes Feld einmal, nie zwei Zahlen ohne Trennung
      gesehen[feld] = true;
      teile.push({ feld, kurz: t[2].length === 1 });
      continue;
    }
    const text = t[1] !== undefined ? (t[1] || "'") : t[3];
    if (!_DATUMSMUSTER_TEXT.test(text) || /["&]/.test(text)) return null;
    if (letzter && letzter.text !== undefined) letzter.text += text; else teile.push({ text });
  }
  if (ende !== m.length || !gesehen.d || !gesehen.M || !gesehen.y) return null;
  if (!gesehen.H && !gesehen.h && !gesehen.m && !gesehen.a) return { datum: teile, zeit: null };
  if (!gesehen.m || !!gesehen.H === !!gesehen.h || !!gesehen.a !== !!gesehen.h) return null;
  // Datum und Uhrzeit stehen je am Stück; der Text dazwischen fügt sie.
  const istDatum = (t) => 'dMy'.indexOf(t.feld) >= 0, zeitVorn = !istDatum(teile.find((t) => t.feld));
  const grenze = teile.findIndex((t) => t.feld && istDatum(t) === zeitVorn);
  if (teile.some((t, i) => i > grenze && t.feld && istDatum(t) !== zeitVorn) || teile[grenze - 1].text === undefined) return null;
  const vorn = teile.slice(0, grenze - 1), hinten = teile.slice(grenze);
  return { datum: zeitVorn ? hinten : vorn, zeit: zeitVorn ? vorn : hinten, fuge: teile[grenze - 1].text, zeitVorn };
}
function _datumsmusterTeile(muster) {
  const gelesen = _datumsmusterLesen(muster);
  return gelesen && gelesen.datum;
}
// Setzt Jahr, Monat und Tag in ein gelesenes Muster. `kurz`: zweistelliges Jahr, außer es steht vorn (`26-10-05` läse niemand als Datum).
function _datumsmusterSetzen(teile, tag, kurz) {
  const jahrVorn = (teile.find((t) => t.feld) || {}).feld === 'y';
  const ohneNull = (s, ja) => (ja ? s.replace(/^0/, '') : s);
  return teile.map((t) => (t.text !== undefined ? t.text
    : t.feld === 'y' ? ((kurz && !jahrVorn) ? tag.j.slice(-2) : tag.j)
      : ohneNull(t.feld === 'M' ? tag.m : tag.t, t.kurz))).join('');
}
const TEXTSATZ_REGELN_ERLAUBT = Object.freeze({
  schreibrichtung: ['ltr', 'rtl'],
  datumsformat: null,   // freies Datumsmuster, s. _datumsmusterTeile
  dezimaltrenner: null, tausendertrenner: null,   // je ein freies Zeichen; leer heißt beim Tausendertrenner: keine Gruppen
  anfuehrungszeichen: null,   // freies Paar um „…“
  namensgenitiv: null, einheitenwoerter: null,   // TEXTSATZ_REGELN_GEFUEGT
  waehrung: null,       // freier ISO-4217-Code, drei Grossbuchstaben
  sprachkennung: null,  // freies BCP-47-Sprach-Tag, keine geschlossene Liste (wie im Kern)
});
const TEXTSATZ_REGEL_FORM = Object.freeze({
  // Ein Satzzeichen, das keine Ziffer, kein Vorzeichen und kein Markup ist; zwischen Tausendern auch ein Leerzeichen oder nichts.
  dezimaltrenner: /^(?!["#%&*\/:;?@\\!])\p{Po}$/u,
  tausendertrenner: /^(?:(?!["#%&*\/:;?@\\!])[\p{Po}\p{Pf}\p{Zs}])?$/u,
  // Öffnendes und schließendes Zeichen um „…“, je Unicode-Klasse Klammer oder Anführung, wahlweise mit geschütztem Leerzeichen.
  anfuehrungszeichen: /^[\p{Pi}\p{Pf}\p{Ps}\p{Pe}][\u00A0\u202F]?…[\u00A0\u202F]?[\p{Pi}\p{Pf}\p{Ps}\p{Pe}]$/u,
  waehrung: /^[A-Z]{3}$/,
  sprachkennung: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/,
});
// Zwei Regeln sind keine Texte: der Genitiv eines Vornamens und die ausgeschriebenen Einheiten einer Sprache.
const TEXTSATZ_REGELN_GEFUEGT = Object.freeze(['namensgenitiv', 'einheitenwoerter']);
/* `namensgenitiv`: { endung, nach } — was an einen Vornamen tritt („Mias“); `nach` nennt je Wortende eine andere Endung („Jonas’“). */
function _namensgenitivGueltig(g) {
  const endung = (e) => typeof e === 'string' && /^[\p{L}\p{M}'’-]{0,6}$/u.test(e);
  if (!g || typeof g !== 'object' || Array.isArray(g) || Object.keys(g).some((k) => k !== 'endung' && k !== 'nach') || !endung(g.endung)) return false;
  if (g.nach === undefined) return true;
  if (!g.nach || typeof g.nach !== 'object' || Array.isArray(g.nach) || Object.keys(g.nach).length > 40) return false;
  return Object.keys(g.nach).every((k) => /^[\p{Ll}\p{Lo}\p{M}]{1,6}$/u.test(k) && endung(g.nach[k]));
}
// `einheitenwoerter`: Wörter, die eine Zahl als Einheit begleiten („Tropfen“, „Std.“); das Leerzeichen davor bricht nicht um.
function _einheitenwoerterGueltig(w) {
  return Array.isArray(w) && w.length > 0 && w.length <= 100 && new Set(w).size === w.length
    && w.every((x) => typeof x === 'string' && /^\p{L}[\p{L}\p{M}.]{0,23}$/u.test(x));
}
// Drei Regeln prüft eine Funktion, kein Muster.
const _TEXTSATZ_REGEL_PRUEFER = Object.freeze({ datumsformat: (muster) => !!_datumsmusterTeile(muster), namensgenitiv: _namensgenitivGueltig, einheitenwoerter: _einheitenwoerterGueltig });
// Trägt der Wert die Regel? Aus der geschlossenen Liste, wo es eine gibt, sonst nach der Formprobe.
function _textsatzRegelWertGut(schluessel, wert) {
  if (typeof wert !== 'string' && TEXTSATZ_REGELN_GEFUEGT.indexOf(schluessel) < 0) return false;
  const erlaubt = _eigenerWert(TEXTSATZ_REGELN_ERLAUBT, schluessel);
  const pruefer = _eigenerWert(_TEXTSATZ_REGEL_PRUEFER, schluessel), form = _eigenerWert(TEXTSATZ_REGEL_FORM, schluessel);
  if (pruefer) return pruefer(wert);
  return erlaubt ? erlaubt.indexOf(wert) >= 0 : !!form && form.test(wert);
}
function _textsatzRegelnPruefen(roh, verworfene) {
  const raus = {};
  if (!roh || typeof roh !== 'object') return raus;
  for (const schluessel of Object.keys(roh)) {
    if (!Object.prototype.hasOwnProperty.call(TEXTSATZ_REGELN_ERLAUBT, schluessel)) {   // wie im Kern (U2-ADR-480)
      verworfene.push({ kennung: 'regeln.' + schluessel, grund: 'unbekannte-regel' });
      continue;
    }
    const wert = roh[schluessel];
    // Ein Leerzeichen oder leer ist ein Text, wenn die Regel ihn zulässt (Tausendertrenner, z. B. Französisch).
    if (TEXTSATZ_REGELN_GEFUEGT.indexOf(schluessel) < 0 && (typeof wert !== 'string' || (!wert.trim() && !_textsatzRegelWertGut(schluessel, wert)))) {
      verworfene.push({ kennung: 'regeln.' + schluessel, grund: 'kein-text' });
      continue;
    }
    if (!_textsatzRegelWertGut(schluessel, wert)) { verworfene.push({ kennung: 'regeln.' + schluessel, grund: 'unerlaubter-wert' }); continue; }
    raus[schluessel] = wert;
  }
  return raus;
}
