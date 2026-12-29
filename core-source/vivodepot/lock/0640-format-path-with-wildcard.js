function _formatPfadMitStern(pfad) { const t = _formatPfadTeile(pfad); return !!t && t.some((x) => _formatStufe(x).index === '*'); }
// Ersetzt `[*]` durch `[i]` (als Stufenliste, damit ein Punkt im Namen erhalten bleibt).
function _formatSternSetzen(pfad, i) { return (_formatPfadTeile(pfad) || []).map((t) => { const s = _formatStufe(t); return s.index === '*' ? s.name + '[' + i + ']' : t; }); }
// Wie viele Wiederholungen der Baum an der `[*]`-Stufe trägt (ein Objekt zählt als eine).
function _formatSternAnzahl(baum, pfad) {
  const teile = _formatPfadTeile(pfad) || [];
  const i = teile.findIndex((t) => _formatStufe(t).index === '*');
  if (i < 0) return 0;
  const vor = teile.slice(0, i).concat([_formatStufe(teile[i]).name]);
  const v = _formatPfadLesen(baum, vor);
  return Array.isArray(v) ? v.length : (v !== undefined && v !== null ? 1 : 0);
}
/* Nachtrag 02.12.2026 (K7, K10): `wenn: { pfad, gleich? }` schreibt eine Zuordnung nur, wenn am Pfad der Vorlage ein Wert steht
   (mit `gleich`: genau dieser). Die Vorlage ist die Datei aus allen Zuordnungen ohne `wenn`; ein einzelner Wert an `[*]` fehlt in
   ihr, eine Liste an `[*]` steht darin. Steht im Ziel `[*]`,
   gilt `[*]` im Pfad für dieselbe Wiederholung. So steht `listVersionID` nur an einem Element mit Code, und ein Datum nur bei
   einem bestimmten Code. */
function _formatWennKopie(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w) || Object.keys(w).some((s) => s !== 'pfad' && s !== 'gleich' && s !== 'nicht')) return null;
  if (!_formatPfadTeile(w.pfad)) return null;
  if (w.nicht != null && w.nicht !== true) return null;   // Nachtrag 02.12.2026: `nicht: true` kehrt die Bedingung um
  const hatGleich = Object.prototype.hasOwnProperty.call(w, 'gleich');
  if (hatGleich && _FORMAT_FEST_TYPEN.indexOf(typeof w.gleich) < 0) return null;
  const k = { pfad: Array.isArray(w.pfad) ? w.pfad.slice() : w.pfad };
  if (hatGleich) k.gleich = w.gleich;
  if (w.nicht === true) k.nicht = true;
  return k;
}
function _formatWennErfuellt(wenn, vorlage, i) {
  if (!wenn) return true;
  if (wenn.nicht) return !_formatWennErfuellt(Object.assign({}, wenn, { nicht: false }), vorlage, i);
  const v = _formatPfadLesen(vorlage || {}, i ? _formatSternSetzen(wenn.pfad, i) : wenn.pfad);
  const text = (x) => (x && typeof x === 'object' && !Array.isArray(x) && Object.prototype.hasOwnProperty.call(x, '#text')) ? x['#text'] : x;
  const da = (x) => x !== undefined && x !== null && x !== '';
  const werte = (Array.isArray(v) ? v : [v]).map(text);
  if (!Object.prototype.hasOwnProperty.call(wenn, 'gleich')) return werte.some(da) || (da(v) && typeof v === 'object');
  return werte.some((x) => da(x) && typeof x !== 'object' && String(x) === String(wenn.gleich));
}
// Eine Wiederholung ohne Inhalt (eine Lücke vor `name[n]`, deren Werte fehlten) entfällt.
function _formatLeereWiederholungenEntfernen(baum) {
  if (!baum || typeof baum !== 'object') return;
  for (const s of Object.keys(baum)) {
    const v = baum[s];
    if (Array.isArray(v)) {
      for (const e of v) _formatLeereWiederholungenEntfernen(e);
      const rest = v.filter((e) => !(e && typeof e === 'object' && !Array.isArray(e) && !Object.keys(e).length));
      if (!rest.length) delete baum[s]; else if (rest.length !== v.length) baum[s] = rest;
    } else if (v && typeof v === 'object') _formatLeereWiederholungenEntfernen(v);
  }
}
// Eine Listenform wird kopiert, damit der Kanal nicht an der Liste des Moduls hängt (U2-ADR-465 Nachtrag).
const _formatZielKopie = (z) => (Array.isArray(z) ? z.slice() : z);
function _formatPfadLesen(quelle, pfad) {
  const teile = _formatPfadTeile(pfad);
  if (!teile) return undefined;
  let cur = quelle;
  for (const t of teile) {
    if (!cur || typeof cur !== 'object') return undefined;
    const s = _formatStufe(t);
    if (!Object.prototype.hasOwnProperty.call(cur, s.name)) return undefined;
    cur = cur[s.name];
    if (s.index === '*') return undefined;
    if (s.index !== null) cur = Array.isArray(cur) ? cur[s.index - 1] : (s.index === 1 ? cur : undefined);
  }
  return cur;
}
// `'a.b'` + Wert → { a: { b: Wert } }. Die Gegenrichtung von _formatPfadLesen, für den Export-Umschlag
// (Verwaltungs-Stammdaten `datensatz`, FIM `stammdaten`, EDCI `learningAchievements`).
function _formatUnterPfad(pfad, wert) {
  const teile = _formatPfadTeile(pfad);
  if (!teile) return wert;
  let out = wert;
  for (let i = teile.length - 1; i >= 0; i--) { const h = {}; h[teile[i]] = out; out = h; }
  return out;
}
/* `out` + `'a.b.c'` + Wert → `out.a.b.c = Wert`, und zwar MISCHEND: zwei Ziele unter demselben
   Ast (`a.b` und `a.c`) stehen danach nebeneinander, statt dass das zweite das erste ersetzt.
   Das ist der Unterschied zu `_formatUnterPfad`, das einen frischen Umschlag BAUT — der taugt
   für den einen Umschlag um das ganze Ergebnis, nicht für viele Ziele nebeneinander.

   DIESELBE ZERLEGUNG WIE BEIM LESEN: `_formatPfadTeile` — und damit derselbe Schutz gegen
   `__proto__`/`constructor`/`prototype`. Kein zweiter Pfad-Begriff neben dem vorhandenen.

   EIN ZIEL OHNE PUNKT VERHÄLT SICH GENAU WIE VORHER: `teile.length === 1` schreibt flach.
   Das ist keine Nebenbedingung, sondern die Zusicherung des Auftrags — 215 bestehende Ziele
   tragen heute keinen Punkt.

   WO EIN AST SCHON EIN BLATT IST, gewinnt das Blatt und der tiefere Wert wird NICHT gesetzt:
   ein Mapping mit `a` und `a.b` ist ein Widerspruch in sich, und ihn still aufzulösen hiesse,
   einen der beiden Werte zu verlieren, ohne dass es jemand sieht. */
function _formatPfadSchreiben(out, pfad, wert) {
  const teile = _formatPfadTeile(pfad);
  if (!teile) return false;
  let cur = out;
  // Nachtrag 02.12.2026 (K10): `name[n]` schreibt in die n-te Wiederholung; fehlende davor entstehen leer.
  const wiederholung = (eltern, s, blatt) => {
    if (s.index === '*') return null;
    if (!Object.prototype.hasOwnProperty.call(eltern, s.name)) eltern[s.name] = [];
    else if (!Array.isArray(eltern[s.name])) return null;
    const liste = eltern[s.name];
    while (liste.length < s.index - 1) liste.push({});
    if (blatt) { liste[s.index - 1] = blatt.wert; return true; }
    if (liste.length < s.index) liste.push({});
    else if (!liste[s.index - 1] || typeof liste[s.index - 1] !== 'object' || Array.isArray(liste[s.index - 1])) return null;
    return liste[s.index - 1];
  };
  for (let i = 0; i < teile.length - 1; i++) {
    const s = _formatStufe(teile[i]);
    if (s.index !== null) { cur = wiederholung(cur, s, null); if (!cur) return false; continue; }
    const t = teile[i];
    if (!Object.prototype.hasOwnProperty.call(cur, t)) cur[t] = {};
    else if (!cur[t] || typeof cur[t] !== 'object' || Array.isArray(cur[t])) return false;
    cur = cur[t];
  }
  const letzte = _formatStufe(teile[teile.length - 1]);
  if (letzte.index !== null) return !!wiederholung(cur, letzte, { wert });
  cur[teile[teile.length - 1]] = wert;
  return true;
}

/* Kette, Auftrag 5, Zug 1 (Strang 15, Zug 2 — 20.08.2026): `alsListe` nahm beim EINLESEN über
   `_formatErsterEintrag` nur den ERSTEN Eintrag. Ein Medikamentenplan mit acht Zeilen kam als
   eine Zeile an, und nichts sagte es. Jetzt trägt die Liste — und wo das Zielfeld nachweislich
   nur EINEN Wert fassen kann, wird der Verlust BENANNT statt verschwiegen (U2-ADR-150).
   `_formatErsterEintrag` bleibt als Rückfall für genau diesen Fall stehen. */
const _formatErsterEintrag = (v) => Array.isArray(v) ? (v[0] == null ? '' : v[0]) : v;
/* Ein eingelesenes Array auf ein KERN-Feld abbilden, ohne Einträge zu verlieren:
     · Listenfeld mit Unterfeldern → je Eintrag eine Zeile (Objekte verbatim, Skalare in das
       erste Unterfeld),
     · refMehrfach → je Eintrag ein `override` (derselbe Weg wie eine manuelle Namenseingabe),
     · Chip-/Mehrfachauswahl → das Array selbst,
     · alles andere (ein echter Skalar) → der erste Eintrag, und `verloren` sagt, wie viele
       nicht mitkonnten. */
function _formatListeAufFeld(werte, feld) {
  const arr = Array.isArray(werte) ? werte.filter(v => v != null && v !== '') : (werte == null || werte === '' ? [] : [werte]);
  if (!arr.length) return { wert: undefined, verloren: 0 };
  const typ = feld && feld.typ;
  if (typ === 'liste') {
    const uf = (feld && Array.isArray(feld.unterFelder) && feld.unterFelder.length) ? feld.unterFelder[0].id : null;
    return { wert: arr.map(v => (v && typeof v === 'object' && !Array.isArray(v))
      ? v : (uf ? { [uf]: String(v) } : { text: String(v) })), verloren: 0 };
  }
  if (typ === 'refMehrfach') return { wert: arr.map(v => ({ override: String(v) })), verloren: 0 };
  if (typ === 'mehrfachauswahl') return { wert: arr.map(String), verloren: 0 };
  /* Ein CHIP-Feld ist im Katalog `typ: 'text'` MIT `codeListe` — und trägt eine Liste von
     Einträgen (`[{text}]` oder codierte Werte). Ohne diesen Zweig fiele der Medikamentenplan
     in den Skalar-Fall und verlöre alles ab dem zweiten Eintrag; gemessen beim Bau an
     `health.medicationOngoing`. */
  if (typ === 'text' && feld && feld.codeListe) {
    return { wert: arr.map(v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : { text: String(v) }), verloren: 0 };
  }
  return { wert: arr[0], verloren: arr.length - 1 };
}
const _formatAlsListe = (v) => [v];

/* Trägt irgendein Wert in diesem Baum ausführbaren Code — oder einen Schlüssel, der die
   Prototypenkette anfasst? Ein Modul dieser Form ist flach; alles jenseits von sechs Ebenen
   ist keins und wird wie Code behandelt (eine Tiefenschranke ist auch ein Zyklus-Schutz). */
function _formatModulTraegtCode(wert, tiefe) {
  if (typeof wert === 'function') return true;
  if (!wert || typeof wert !== 'object') return false;
  const t = tiefe || 0;
  if (t > 6) return true;
  for (const k of Object.keys(wert)) {
    if (_FORMAT_PFAD_VERBOTEN.indexOf(k) >= 0) return true;
    if (_formatModulTraegtCode(wert[k], t + 1)) return true;
  }
  return false;
}

/* REIN/testbar. Prüft eine Kanal-Beschreibung und gibt den bereinigten Kanal zurück —
   dieselbe Ergebnisform wie textsatzModulPruefen (gueltig/grund/verworfene), damit der EINE
   Einlassweg (U2-ADR-145) sie ohne Sonderfall fahren kann. Wirft nie. */
/* ── U2-ADR-465 Nachtrag (W6, 04.11.2026): Vorprüfung der Ausgabe nach den Regeln, die das Modul aus dem XSD trägt ──────
   Der Erzeuger (tools/fim-modul-erzeugen.mjs) schreibt je Element des Schemas einen Eintrag in Dokumentfolge:
   { ziel, name?, min, max (null = unbegrenzt), gruppe? | typ, laenge?, bereich?, werte?, muster? }.
   Die Vorprüfung ist eine TEILMENGE der XSD-Prüfung: Pflicht (wenn die Elterngruppe in der Datei steht), Anzahl, Reihenfolge,
   unbekannte Elemente, Datentyp, Länge, Bereich, Aufzählung, Muster. Die amtliche Prüfung bleibt KoSIT (tests/kosit-validator-lauf.test.js).
   Sie prüft den Wertebaum, den der xml@1-Schreiber schreibt — nicht den Text, denn im Prüfstand gibt es keinen XML-Parser.
   Flach, weil der Einlass Verschachtelung tiefer als 6 als Code wertet (_formatModulTraegtCode). */
const _FORMAT_PRUEFUNG_SCHLUESSEL = Object.freeze(['ziel', 'name', 'min', 'max', 'gruppe', 'typ', 'laenge', 'bereich', 'werte', 'muster']);
const _FORMAT_PRUEFUNG_TYPEN = Object.freeze(['string', 'normalizedString', 'token', 'integer', 'decimal', 'float', 'double', 'boolean', 'date', 'dateTime', 'anhang']);
const _FORMAT_PRUEFUNG_HOECHSTENS = 5000;
const _FORMAT_PRUEFUNG_WERTE_HOECHSTENS = 2000;
function _formatPruefungZahlenpaar(p) {
  return Array.isArray(p) && p.length === 2 && p.every((x) => x === null || (typeof x === 'number' && Number.isFinite(x)));
}
/* REIN. Gibt die bereinigte Liste zurück oder null, wenn die Form nicht stimmt. Geprüft wird nur, was auch das Modul-Schema
   (docs/format-modul/format-modul-schema.json, `pruefung`) ausdrückt. Ein doppeltes Ziel, eine fehlende Elterngruppe oder `max` unter `min`
   scheitern geschlossen in der Vorprüfung selbst: ein Element ohne Eintrag ist `unbekannt`, eine unerfüllbare Anzahl ist ein Fehler. */
function formatPruefungFormPruefen(liste) {
  if (!Array.isArray(liste) || !liste.length || liste.length > _FORMAT_PRUEFUNG_HOECHSTENS) return null;
  const hat = (e, k) => Object.prototype.hasOwnProperty.call(e, k);
  const raus = [];
  for (const e of liste) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    if (Object.keys(e).some((k) => _FORMAT_PRUEFUNG_SCHLUESSEL.indexOf(k) < 0)) return null;
    if (typeof e.ziel !== 'string' || !_formatPfadTeile(e.ziel)) return null;
    if (!Number.isInteger(e.min) || e.min < 0) return null;
    if (!hat(e, 'max') || !(e.max === null || (Number.isInteger(e.max) && e.max >= 1))) return null;
    if (hat(e, 'name') && (typeof e.name !== 'string' || e.name.length > 300)) return null;
    const r = { ziel: e.ziel, name: (typeof e.name === 'string' && e.name.trim()) ? e.name.trim() : e.ziel, min: e.min, max: e.max };
    if (hat(e, 'gruppe')) {
      if (e.gruppe !== true || ['typ', 'laenge', 'bereich', 'werte', 'muster'].some((k) => hat(e, k))) return null;
      r.gruppe = true;
    } else {
      if (_FORMAT_PRUEFUNG_TYPEN.indexOf(e.typ) < 0) return null;
      r.typ = e.typ;
      if (hat(e, 'laenge')) { if (!_formatPruefungZahlenpaar(e.laenge)) return null; r.laenge = e.laenge.slice(); }
      if (hat(e, 'bereich')) { if (!_formatPruefungZahlenpaar(e.bereich)) return null; r.bereich = e.bereich.slice(); }
      if (hat(e, 'werte')) {
        if (!Array.isArray(e.werte) || !e.werte.length || e.werte.length > _FORMAT_PRUEFUNG_WERTE_HOECHSTENS || !e.werte.every((w) => typeof w === 'string')) return null;
        r.werte = e.werte.slice();
      }
      if (hat(e, 'muster')) { if (typeof e.muster !== 'string' || !e.muster || e.muster.length > 500) return null; r.muster = e.muster; }
    }
    raus.push(r);
  }
  return raus;
}
/* Ein XSD-Muster in eine JS-Regel, nur in enger Form (U2-ADR-465 Nachtrag W6, 04.11.2026): Zeichen, Zeichenklassen, Gruppen, `|`,
   `?`, `*`, `+`, `{m}`, `{m,n}` und die Escapes unten. Eine Gruppe mit Quantor darf weder einen Quantor noch `|` enthalten. Ganzer Wert (XSD verankert selbst). Nicht übersetzt — also „nicht vorgeprüft“,
   nie grün — werden: `^` und `$` (im XSD gewöhnliche Zeichen; bis zur Messung mit KoSIT in W7), `\p`, `\i`, `\c`, Rückverweise,
   und eine Gruppe mit Quantor, die selbst einen Quantor enthält (Rückverfolgung ohne Ende). REIN. */
const _FORMAT_MUSTER_ESCAPES = '.-+()[]{}\\?*|d';
function formatMusterUebersetzen(muster) {
  if (typeof muster !== 'string' || !muster || muster.length > 500) return null;
  if (/[\^$]/.test(muster)) return null;
  const tiefe = [];   // je offene Gruppe: enthält sie einen Quantor oder `|`?
  for (let i = 0; i < muster.length; i++) {
    const c = muster[i];
    if (c === '\\') { if (_FORMAT_MUSTER_ESCAPES.indexOf(muster[i + 1] || '') < 0) return null; i++; continue; }
    if (c === '[') {
      let ende = i + 1;
      while (ende < muster.length && muster[ende] !== ']') ende += (muster[ende] === '\\') ? 2 : 1;
      if (ende >= muster.length) return null;
      const innen = muster.slice(i + 1, ende);
      if (/\\(?![.\-+()[\]{}\\?*|d])|\[|-\[/.test(innen)) return null;   // keine Klassen-Subtraktion, keine fremden Escapes
      i = ende; continue;
    }
    if (c === '(') { if (muster[i + 1] === '?') return null; tiefe.push(false); continue; }
    if (c === '|') { if (tiefe.length) tiefe[tiefe.length - 1] = true; continue; }
    const quantor = (c === '?' || c === '*' || c === '+' || c === '{');
    if (c === ')') {
      if (!tiefe.length) return null;
      const hatte = tiefe.pop();
      const nach = muster[i + 1];
      if (hatte && (nach === '?' || nach === '*' || nach === '+' || nach === '{')) return null;
      if (hatte && tiefe.length) tiefe[tiefe.length - 1] = true;
      continue;
    }
    if (quantor) {
      if (c === '{') { const m = /^\{\d{1,4}(,\d{0,4})?\}/.exec(muster.slice(i)); if (!m) return null; i += m[0].length - 1; }
      if (tiefe.length) tiefe[tiefe.length - 1] = true;
    }
  }
  if (tiefe.length) return null;
  try { return new RegExp('^(?:' + muster + ')$'); } catch (_) { return null; }
}
const _FORMAT_PRUEFUNG_FORMEN = Object.freeze({
  boolean: /^(true|false|1|0)$/,
  integer: /^[+-]?\d+$/,
  decimal: /^[+-]?(\d+(\.\d*)?|\.\d+)$/,
  float: /^([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?|[+-]?INF|NaN)$/,
  double: /^([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?|[+-]?INF|NaN)$/,
  date: /^-?\d{4,}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(Z|[+-]\d{2}:\d{2})?$/,
  dateTime: /^-?\d{4,}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/,
});
/* Der Text, den der Schreiber schreibt (dieselbe Entfernung der Steuerzeichen wie _xmlSchreibEscape), nach der Leerraum-Regel
   des Typs: `string` bleibt, `normalizedString` ersetzt, alle übrigen fassen zusammen. */
function _formatPruefungText(w, typ) {
  const t = String(w == null ? '' : w).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (typ === 'string') return t;
  if (typ === 'normalizedString') return t.replace(/[\t\n\r]/g, ' ');
  return t.replace(/[\t\n\r ]+/g, ' ').trim();
}
function _formatPruefungWert(e, w) {
  if (e.typ === 'anhang') return null;
  // Ein Blatt mit eigenem Namensraum (`namensraeume`) steht als { '#text', '@xmlns' } im Baum; geprüft wird sein Text.
  if (w !== null && typeof w === 'object' && !Array.isArray(w) && Object.prototype.hasOwnProperty.call(w, '#text')
    && Object.keys(w).every((k) => k === '#text' || k[0] === '@')) w = w['#text'];
  if (w !== null && typeof w === 'object') return 'typ';
  const t = _formatPruefungText(w, e.typ);
  const form = _eigenerWert(_FORMAT_PRUEFUNG_FORMEN, e.typ);
  if (form && !form.test(t)) return 'typ';
  if (e.werte && e.werte.indexOf(t) < 0) return 'werte';
  if (e.laenge) { const n = Array.from(t).length; if ((e.laenge[0] != null && n < e.laenge[0]) || (e.laenge[1] != null && n > e.laenge[1])) return 'laenge'; }
  if (e.bereich) { const n = Number(t); if (!Number.isFinite(n) || (e.bereich[0] != null && n < e.bereich[0]) || (e.bereich[1] != null && n > e.bereich[1])) return 'bereich'; }
  return null;
}
/* REIN, wirft nie. `claims` ist der Wertebaum unter der Wurzel (ohne `#name`/`@xmlns`), `pruefung` die bereinigte Liste.
   Ergebnis: { fehler: [{ ziel, name, grund }], ungeprueft: [{ ziel, name, grund: 'muster' }] }. */
function formatVorpruefung(claims, pruefung) {
  const fehler = [], nichtVorgeprueft = [];
  const kinder = new Map();
  pruefung.forEach((e, i) => {
    const j = e.ziel.lastIndexOf('.');
    const eltern = j > 0 ? e.ziel.slice(0, j) : '';
    if (!kinder.has(eltern)) kinder.set(eltern, []);
    kinder.get(eltern).push({ e, lokal: j > 0 ? e.ziel.slice(j + 1) : e.ziel, i });
  });
  const muster = new Map();
  const musterFuer = (e) => { if (!muster.has(e.muster)) muster.set(e.muster, formatMusterUebersetzen(e.muster)); return muster.get(e.muster); };
  const melden = (liste, e, grund) => { if (!liste.some((f) => f.ziel === e.ziel && f.grund === grund)) liste.push({ ziel: e.ziel, name: e.name, grund }); };
  (function lauf(obj, eltern) {
    const ks = kinder.get(eltern) || [];
    const jeName = new Map(ks.map((k) => [k.lokal, k]));
    let zuletzt = -1;
    for (const key of Object.keys(obj)) {
      if (key[0] === '@' || key[0] === '#') continue;
      const k = jeName.get(key);
      if (!k) { melden(fehler, { ziel: eltern ? eltern + '.' + key : key, name: key }, 'unbekannt'); continue; }
      if (k.i < zuletzt) melden(fehler, k.e, 'reihenfolge');
      zuletzt = Math.max(zuletzt, k.i);
    }
    for (const { e, lokal } of ks) {
      const v = Object.prototype.hasOwnProperty.call(obj, lokal) ? obj[lokal] : undefined;
      const liste = v === undefined ? [] : (Array.isArray(v) ? v : [v]);
      if (liste.length < e.min) melden(fehler, e, 'pflicht');
      if (e.max !== null && liste.length > e.max) melden(fehler, e, 'anzahl');
      for (const w of liste) {
        if (e.gruppe) {
          if (!w || typeof w !== 'object' || Array.isArray(w)) { melden(fehler, e, 'typ'); continue; }
          lauf(w, e.ziel);
          continue;
        }
        const g = _formatPruefungWert(e, w);
        if (g) { melden(fehler, e, g); continue; }
        if (e.muster && e.typ !== 'anhang') {
          const re = musterFuer(e);
          if (!re) melden(nichtVorgeprueft, e, 'muster');
          else if (!re.test(_formatPruefungText(w, e.typ))) melden(fehler, e, 'muster');
        }
      }
    }
  })(claims && typeof claims === 'object' ? claims : {}, '');
  return { fehler, nichtVorgeprueft };
}

/* U2-ADR-533 (12.12.2026): `ablage` an einem Import-Modul sagt „diese Datei ist ein fremd ausgestelltes Original“. Der Kanal legt sie
   dann verbatim in der Mappe ab (rohe Bytes nach U2-ADR-233, autoritativ, nur lesbar), auf demselben Weg wie EDC und Open Badges,
   und flacht nichts in Felder. Das Modul nennt nur Werte: Bereich, MIME-Typ, Endung, die Pfade für Titel und Aussteller, die Kennung
   des Typs. Wirksam ist ein solches Modul nur ab Werk oder signiert (formatModulZuImportKanal, U2-ADR-146 §5). */
const FORMAT_ABLAGE_SCHLUESSEL = Object.freeze(['art', 'bereich', 'mime', 'endung', 'titel', 'aussteller']);
/* The key under which such a module names the kind of its original. The form of a module is public and signed, so the key stays as it is; which one it
   is, the table `format-angaben` says (`module-form`). Without that statement a module that names a kind is refused. */
function _formatOriginalKey() { return formatAngaben('module-form').originalKind || ''; }
const _FORMAT_ABLAGE_MIME = /^[a-z0-9][a-z0-9.+-]{0,63}\/[a-z0-9][a-z0-9.+-]{0,126}$/;
const _FORMAT_ABLAGE_ENDUNG = /^\.[a-z0-9][a-z0-9-]{0,15}$/;
function _formatAblageGrund(a, richtung) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return 'ablage';
  if (richtung !== 'import') return 'ablage-ohne-import';
  const key = _formatOriginalKey();
  if (Object.keys(a).some((k) => k !== key && FORMAT_ABLAGE_SCHLUESSEL.indexOf(k) < 0)) return 'ablage';
  const kind = key ? _eigenerWert(a, key) : null;
  if (a.art !== 'original') return 'ablage';
  if (typeof a.bereich !== 'string' || !bereicheAlle().some((b) => b.id === a.bereich)) return 'ablage-bereich';
  if (typeof a.mime !== 'string' || !_FORMAT_ABLAGE_MIME.test(a.mime)) return 'ablage-mime';
  if (typeof a.endung !== 'string' || !_FORMAT_ABLAGE_ENDUNG.test(a.endung)) return 'ablage-endung';
  if (a.titel != null && !_formatPfadTeile(a.titel)) return 'ablage-titel';
  if (a.aussteller != null && !_formatPfadTeile(a.aussteller)) return 'ablage-aussteller';
  if (kind != null && (typeof kind !== 'string' || !kind.trim() || kind.length > 200 || !_istReinerText(kind))) return 'ablage-kennung';
  // Ein Modul gibt sich nicht als eingebauter Typ aus: eine Kennung, die der Kern selbst auflöst (Labor, medizinische und
  // Bildungs-Dokumenttypen), schaltete sonst dessen Wege frei (Anzeige, sensibel, Weitergabe-Sperren).
  if (kind != null && _autoritativTypDef(kind)) return 'ablage-kennung';
  return null;
}
function _formatAblageKopie(a) {
  const key = _formatOriginalKey(), kind = key ? _eigenerWert(a, key) : '';
  return Object.freeze({ art: 'original', bereich: a.bereich, mime: a.mime, endung: a.endung,
    titel: (a.titel == null) ? null : _formatZielKopie(a.titel), aussteller: (a.aussteller == null) ? null : _formatZielKopie(a.aussteller),
    kind: (typeof kind === 'string') ? kind : '' });
}
// Ein Wert aus der Datei als Beschriftung: nur Text, gekürzt, ohne Markup. Alles andere zählt als nicht vorhanden.
function _formatAblageText(w) { return (typeof w === 'string' && w.trim() && _istReinerText(w)) ? w.trim().slice(0, 200) : ''; }
function formatModulPruefen(modul) {
  const verworfene = [];
  const nein = (grund) => ({ gueltig: false, grund, kanal: null, verworfene });
  if (!modul || typeof modul !== 'object' || Array.isArray(modul)) return nein('kein-objekt');
  // ZUERST, vor jeder anderen Prüfung: die harte Grenze.
  if (_formatModulTraegtCode(modul, 0)) return nein('kein-code-erlaubt');
  for (const k of Object.keys(modul)) {
    if (FORMAT_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (typeof modul.format !== 'string' || !modul.format.trim()) return nein('format');
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return nein('moduleVersion');
  const richtung = (modul.richtung == null) ? 'import' : modul.richtung;
  if (richtung !== 'import' && richtung !== 'export') return nein('richtung');
  // Reservierte Kennungen bleiben reserviert (U2-ADR-145 Punkt 5): der eingebaute Satz ist
  // nicht überschreibbar, in KEINER Richtung — sonst hinge es an der Reihenfolge zweier Listen,
  // welcher `json`-Kanal ein Depot wiederherstellt.
  if (Object.prototype.hasOwnProperty.call(IMPORT_FORMAT_BY_ID, modul.format) ||
      Object.prototype.hasOwnProperty.call(EXPORT_FORMAT_BY_ID, modul.format)) return nein('reserviert');
  // Auch eine frühere Kennung bleibt reserviert (01.10.2026): sonst läse formatKennungLesen ein fremdes Modul gleichen Namens als den eingebauten Kanal.
  if (formatKennungLesen(modul.format) !== modul.format) return nein('reserviert');
  // Und jede Kennung eines mitgelieferten Moduls, auch wenn der Kern es verworfen hat (22.12.2026).
  const formatRoh = modul.format.trim();
  if (formatKennungenAbWerk().some((k) => k === formatRoh || k === formatRoh.split('@')[0])) return nein('reserviert');
  // 17.12.2026: `ausgabewerte` nur am Ausgabe-Modul und nur mit einer Kennung der Form <kennung>@<fassung>; s. _formatAusgabewertePruefen.
  let ausgabewerte = null;
  if (modul.ausgabewerte != null) {
    if (richtung !== 'export') return nein('ausgabewerte-ohne-export');
    if (!_AUSGABEWERTE_FORMAT_MUSTER.test(modul.format)) return nein('ausgabewerte-format');
    const aw = _formatAusgabewertePruefen(modul.ausgabewerte, verworfene);
    if (!aw.gueltig) return nein(aw.grund);
    ausgabewerte = aw.werte;
    if (modul.zuordnung == null && modul.ausgabe == null && modul.messreihe == null) {
      const nurWerte = _formatAusgabewerteModulPruefen(modul, ausgabewerte, verworfene);
      if (!nurWerte.gueltig) return nein(nurWerte.grund);
      return nurWerte;
    }
  }
  // U2-ADR-530: ein Modul mit `messreihe` füllt das Register messwerte, keinen Bereich; seine Prüfung steht für sich.
  if (modul.messreihe != null) return _formatMessreiheModulPruefen(modul, richtung, verworfene);
  // 09.12.2026 (U2-ADR-530 Nr. 8, Berichtigung): ein Modul mit `ausgabe` setzt die Ausgabe eines Registers aus einer Vorlage zusammen.
  if (modul.ausgabe != null) {
    const r = _formatAusgabeModulPruefen(modul, richtung, verworfene);
    if (r.gueltig && ausgabewerte) r.kanal.ausgabewerte = ausgabewerte;   // die Werte gelten für die Vorlage wie für jede Ausgabe
    // Eine Grenze in `|passt:`/`|ueber:` muss das Modul führen (Bedingung Krypto K7, 18.12.2026).
    if (r.gueltig && !_vorlageGrenzenGefuehrt(modul.ausgabe, ausgabewerte && ausgabewerte.grenzen)) return nein('ausgabe-grenze');
    // Ein Datumsmuster in `|datum:` muss das Modul unter `ausgabewerte.werte` führen (W2b, 18.12.2026).
    if (r.gueltig && !_vorlageDatumGefuehrt(modul.ausgabe, ausgabewerte && ausgabewerte.werte)) return nein('ausgabe-datum');
    return r;
  }
  if (typeof modul.sektor !== 'string' || !bereicheAlle().some(s => s.id === modul.sektor)) return nein('sektor');
  if (typeof modul.label !== 'string' || !modul.label.trim()) return nein('label');
  if (!_istReinerText(modul.label)) return nein('kein-reiner-text');   // 16.09.2026: das Label steht im Import-Dialog
  const _sprGrund = _modulSpracheGrund(modul);   // 1.0a — `label` ist eine Beschriftung
  if (_sprGrund) return nein(_sprGrund);
  /* F1 (20.08.2026): aufgelöst statt nachgeschlagen — eine alte, unversionierte Kennung
     bleibt gültig (U2-ADR-151, Rückweg).

     UND: `leser` ist für ein AUSGABE-Modul nicht mehr Pflicht. Der Befund dazu ist gemessen
     und stand in keiner ADR und keinem Beschluss: bis heute verlangte diese Zeile die Kennung
     UNBEDINGT, ohne Rücksicht auf `richtung` — ein reines Ausgabemodul musste einen Leser
     nennen, den es nie benutzt. Das ist keine Lockerung einer Zusicherung, sondern das
     Streichen einer Anforderung ohne Gegenstand: der Leser wird ausschliesslich im
     Import-Kanal aufgerufen (`formatModulZuImportKanal`), der Export-Kanal liest ihn nie.
     Ein Bestandsmodul MIT `leser` bleibt gültig — die Prüfung wird weiter, nicht enger. */
  if (richtung === 'import' || modul.leser != null) {
    if (typeof modul.leser !== 'string' || !leserAufloesen(modul.leser)) return nein('leser');
  }
  /* U2-ADR-257 (04.09.2026) — der Schreiber, und die EINE bewusste Abweichung
     vom Spiegel darüber: `schreiber` ist NIE Pflicht, auch nicht für ein Ausgabe-Modul.

     WARUM DIE ASYMMETRIE RICHTIG IST, und nicht Nachlässigkeit: für das LESEN eines fremden
     Textes gibt es keinen naheliegenden Standardfall — darum verlangt `leser` bei `richtung:
     'import'` eine Nennung. Für das SCHREIBEN gibt es einen, und er ist bereits in Kraft: bis
     zum 04.09.2026 schrieb JEDER Ausgabe-Kanal aus einem Modul JSON, ohne dass irgendwo ein
     Name dafür stand. Verlangte diese Zeile jetzt eine Nennung, verlöre jedes heute gültige
     Ausgabe-Modul beim nächsten Andocken seine Gültigkeit — genau der Bruch an einer Datei,
     die allein bei der Bürgerin liegt, gegen den U2-ADR-151 gebaut ist.

     EIN GENANNTER SCHREIBER MUSS AUFLÖSEN, und zwar exakt (`schreiberAufloesen`) — eine
     unbekannte Kennung verwirft das Modul, wörtlich wie bei `leser`. Ein `schreiber` an einem
     IMPORT-Modul bleibt zulässig und folgenlos, spiegelbildlich zu `leser` am Ausgabe-Modul:
     die Prüfung wird weiter, nicht enger. */
  if (modul.schreiber != null) {
    if (typeof modul.schreiber !== 'string' || !schreiberAufloesen(modul.schreiber)) return nein('schreiber');
  }
  if (modul.akzeptiert != null && typeof modul.akzeptiert !== 'string') return nein('akzeptiert');
  if (modul.ablage != null) { const _abl = _formatAblageGrund(modul.ablage, richtung); if (_abl) return nein(_abl); }   // U2-ADR-533
  /* `vct` (09.12.2026): der Credential-Typ eines Ausgabe-Moduls mit dem Schreiber `sd-jwt@1`; an jedem anderen Modul hätte er keinen
     Gegenstand und wird abgewiesen statt still übergangen, wie `namensraum`. */
  if (modul.vct != null) {
    if (typeof modul.vct !== 'string' || !_FORMAT_NAMENSRAUM_FORM.test(modul.vct)) return nein('vct');
    if (richtung !== 'export' || (_eigenerWert(FORMAT_SCHREIBER, schreiberKennungHeute(modul.schreiber) || modul.schreiber) || {}).kompakt !== true) return nein('vct-ohne-sd-jwt');
  }
  if (modul.quelle != null && !_formatPfadTeile(modul.quelle)) return nein('quelle');
  // U2-ADR-255 (04.09.2026): optional, wie akzeptiert/quelle — ein Format-Modul
  // darf sich selbst an einen Rechtsraum binden (z. B. ein institutionelles Verwaltungsformat
  // eines zweiten Landes). Fehlt das Feld, bleibt der Kanal rechtsraumneutral wie bisher.
  if (modul.rechtsraum != null && typeof modul.rechtsraum !== 'string' && !rechtsraumKennung(modul.rechtsraum)) return nein('rechtsraum');   // U2-ADR-477: auch eine Liste
  /* U2-ADR-465: ein Namensraum ist eine Aussage über das Ziel-XML, also nur für Ausgabe-Module mit dem XML-Schreiber;
     an jedem anderen Modul hätte er keinen Gegenstand und würde abgewiesen statt still übergangen. Ob er einen fremden
     Standard behaupten darf, entscheidet `formatModulZuExportKanal` an der Signaturstufe des gespeicherten Moduls. */
  if (modul.namensraum != null) {
    if (typeof modul.namensraum !== 'string' || !_FORMAT_NAMENSRAUM_FORM.test(modul.namensraum)) return nein('namensraum');
    if (richtung !== 'export' || (schreiberKennungHeute(modul.schreiber) || modul.schreiber) !== 'xml@1') return nein('namensraum-ohne-xml');
  }
  // U2-ADR-465 Nachtrag (11.11.2026): nur am XML-Ausgabe-Modul mit benannter Wurzel, denn die Pfade gelten ab der Wurzel.
  let namensraeume = null;
  if (modul.namensraeume != null) {
    if (richtung !== 'export' || (schreiberKennungHeute(modul.schreiber) || modul.schreiber) !== 'xml@1' || typeof modul.wurzel !== 'string') return nein('namensraeume-ohne-xml');
    namensraeume = formatNamensraeumeForm(modul.namensraeume);
    if (!namensraeume) return nein('namensraeume');
  }
  if (modul.wurzel != null) {
    if (typeof modul.wurzel !== 'string' || richtung !== 'export' || (schreiberKennungHeute(modul.schreiber) || modul.schreiber) !== 'xml@1') return nein('wurzel-ohne-xml');
  }
  /* U2-ADR-465: `hinweis` sagt in der Datei selbst, was die Datei nicht ist (etwa „nicht einreichbar ohne Anhang“). Nur am
     XML-Ausgabe-Modul, wo ein Kommentar das Schema des Ziels nicht berührt. */
  if (modul.hinweis != null) {
    if (typeof modul.hinweis !== 'string' || !_FORMAT_HINWEIS_FORM.test(modul.hinweis)) return nein('hinweis');
    if (richtung !== 'export' || (schreiberKennungHeute(modul.schreiber) || modul.schreiber) !== 'xml@1') return nein('hinweis-ohne-xml');
  }
  /* U2-ADR-465 Nachtrag (W6, 04.11.2026): `pruefung` nur am xml@1-Ausgabe-Modul und nur in der festen Form. Eine falsche Form
     verwirft das ganze Modul — ein Kanal, dessen Vorprüfung still fehlt, sähe geprüft aus. */
  let pruefung = null;
  if (modul.pruefung !== undefined) {
    if (richtung !== 'export' || (schreiberKennungHeute(modul.schreiber) || modul.schreiber) !== 'xml@1' || typeof modul.wurzel !== 'string') return nein('pruefung-ohne-xml');
    pruefung = formatPruefungFormPruefen(modul.pruefung);
    if (!pruefung) return nein('pruefung');
  }
  // U2-ADR-465 Nachtrag: `schemaUri` nur als Text in fester Form, nur am Ausgabe-Modul (jeder Schreiber); s. _FORMAT_SCHEMA_URI_FORM.
  if (modul.schemaUri != null) {
    if (typeof modul.schemaUri !== 'string' || !_FORMAT_SCHEMA_URI_FORM.test(modul.schemaUri)) return nein('schemaUri');
    if (richtung !== 'export') return nein('schemaUri-ohne-ausgabe');
  }
  // U2-ADR-146 Nachtrag: `standard` nur in fester Form und nur am Ausgabe-Modul; s. _formatStandardGueltig.
  if (modul.standard != null) {
    if (!_formatStandardGueltig(modul.standard)) return nein('standard-form');
    if (richtung !== 'export') return nein('standard-ohne-export');
  }

  /* Der Erkenner ist eine UND-verknüpfte Liste von Vergleichen. FEHLT er, hat der Kanal keinen —
     das ist zulässig und beschreibt genau die zwei Fälle aus A272, die von Hand gewählt werden
     (xoev-verwaltung, fim-json). Ein Kanal ohne Erkenner beansprucht keine Datei. */
  const erkennen = [];
  if (modul.erkennen != null) {
    if (!Array.isArray(modul.erkennen)) return nein('erkennen');
    for (const b of modul.erkennen) {
      if (!b || typeof b !== 'object' || Array.isArray(b)) { verworfene.push({ grund: 'erkenner-kein-objekt' }); continue; }
      let unbekannt = false;
      for (const k of Object.keys(b)) if (FORMAT_ERKENNER_SCHLUESSEL.indexOf(k) < 0) { verworfene.push({ schluessel: k, grund: 'erkenner-schluessel' }); unbekannt = true; }
      if (unbekannt) continue;
      if (!_formatPfadTeile(b.pfad)) { verworfene.push({ pfad: b.pfad, grund: 'erkenner-pfad' }); continue; }
      const hatGleich = Object.prototype.hasOwnProperty.call(b, 'gleich');
      if (hatGleich && !(typeof b.gleich === 'string' || typeof b.gleich === 'number' || typeof b.gleich === 'boolean')) {
        verworfene.push({ pfad: b.pfad, grund: 'erkenner-gleich' }); continue;
      }
      if (b.enthaelt != null && (typeof b.enthaelt !== 'string' || !b.enthaelt.trim())) { verworfene.push({ pfad: b.pfad, grund: 'erkenner-enthaelt' }); continue; }
      if (!hatGleich && b.vorhanden !== true && b.istObjekt !== true && b.enthaelt == null) { verworfene.push({ pfad: b.pfad, grund: 'erkenner-ohne-vergleich' }); continue; }
      erkennen.push({ pfad: b.pfad, hatGleich, gleich: hatGleich ? b.gleich : undefined, vorhanden: b.vorhanden === true, istObjekt: b.istObjekt === true,
        enthaelt: b.enthaelt == null ? undefined : b.enthaelt });
    }
    // Ein Erkenner, von dem NICHTS übrig bleibt, ist kein Kanal ohne Erkenner — er ist ein
    // kaputter. Sonst beanspruchte ein Modul mit fehlerhaftem Erkenner still gar nichts und
    // sähe aus wie ein bewusst handgewählter Kanal.
    if (modul.erkennen.length && !erkennen.length) return nein('erkennen-leer');
  }

  if (!Array.isArray(modul.zuordnung) || !modul.zuordnung.length) return nein('zuordnung');
  const zuordnung = [];
  /* Nachtrag 02.12.2026 (K7/K10): `wenn` steht an jeder Art einer Ausgabe-Zuordnung. Es wird vorab geprüft und abgelöst; die
     übrige Zuordnung prüft derselbe Weg wie ohne `wenn`, und der fertige Eintrag bekommt es zurück. */
  const pruefeEine = (z) => {
    let unbekannt = false;
    for (const k of Object.keys(z)) if (FORMAT_ZUORDNUNG_SCHLUESSEL.indexOf(k) < 0) { verworfene.push({ schluessel: k, grund: 'zuordnung-schluessel' }); unbekannt = true; }
    if (unbekannt) return;
    /* U2-ADR-465: `bereich` (ein Feld aus einem anderen Bereich als `sektor`) und `fest` (ein fester Wert ohne Feld)
       tragen nur in der Ausgabe — beim Einlesen gäbe es kein Ziel für einen festen Wert, und ein Import-Kanal schreibt in
       genau einen Bereich. */
    if (z.angabe != null && z.anhang == null) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-anhang-angabe' }); return; }
    /* Nachtrag 02.12.2026: `zeilen: { kennungsform }` nur an einem Listen-Selektor in der Ausgabe. Die Prüfung verlangt die Form der
       Kennung (wie im Rechtsraum-Modul, _RR_KENNUNGSFORM_ID); welche Form gilt, löst der Bau aus dem Rechtsraum-Modul der Zusammenstellung auf.
       Kennt es die Form nicht, entsteht keine Zeile (nie ohne Filter geschrieben). So bleibt die Prüfung eines Format-Moduls unabhängig vom
       Rechtsraum des Depots, im Kern wie im Studio. */
    if (z.zeilen != null) {
      const zl = z.zeilen;
      if (richtung !== 'export' || typeof z.feld !== 'string' || !_listenSelektorZerlegen(z.feld) || z.codeliste != null
        || !zl || typeof zl !== 'object' || Array.isArray(zl) || Object.keys(zl).some((x) => x !== 'kennungsform')
        || typeof zl.kennungsform !== 'string' || !_RR_KENNUNGSFORM_ID.test(zl.kennungsform)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-zeilen' }); return; }
    }   // Nachtrag 02.12.2026 (K9): `angabe` nur am Anhang
    const hatFest = Object.prototype.hasOwnProperty.call(z, 'fest');
    if ((z.bereich != null || hatFest) && richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }
    /* U2-ADR-465 Nachtrag: `anhang` (eine Rolle aus ANHANG_ROLLEN, wahlweise `pflicht`) und `vertreter` (ein Feld der
       bevollmächtigten Person) stehen allein — ohne `feld`, `fest` und die übrigen Schlüssel — und tragen nur in der Ausgabe. */
    if ((z.anhang != null || z.vertreter != null || z.pflicht != null) && richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }
    if (z.anhang != null || z.vertreter != null) {
      const allein = Object.keys(z).filter((s) => ['ziel', 'anhang', 'pflicht', 'vertreter', 'angabe'].indexOf(s) < 0).length === 0;
      const art = (z.anhang != null) ? 'anhang' : 'vertreter';
      if (!allein || (z.anhang != null && z.vertreter != null)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-' + art }); return; }
      if (art === 'anhang' && (typeof z.anhang !== 'string' || !anhangRolle(z.anhang))) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-anhang-rolle' }); return; }
      if (art === 'vertreter' && (z.pflicht != null || FORMAT_VERTRETER_FELDER.indexOf(z.vertreter) < 0)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-vertreter' }); return; }
      if (z.pflicht != null && typeof z.pflicht !== 'boolean') { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-pflicht' }); return; }
      if (z.angabe != null && (art !== 'anhang' || FORMAT_ANHANG_ANGABEN.indexOf(z.angabe) < 0)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-anhang-angabe' }); return; }
      if (!_formatPfadTeile(z.ziel)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-ziel' }); return; }
      zuordnung.push(art === 'anhang' ? Object.assign({ anhang: z.anhang, ziel: _formatZielKopie(z.ziel), pflicht: z.pflicht === true }, z.angabe && z.angabe !== 'inhalt' ? { angabe: z.angabe } : {})
        : { vertreter: z.vertreter, ziel: _formatZielKopie(z.ziel) });
      return;
    }
    /* Listenzuordnung (05.12.2026): `liste` nennt ein Feld der Art `liste`, `zeile` ordnet je Zeile ein Unterfeld einem Namen zu
       ({ <name>: <unterfeld> }). In der Ausgabe wird daraus unter `ziel` eine Liste von Objekten, je Zeile eines; beim Einlesen
       wird jedes Objekt der Liste unter `ziel` eine neue Zeile. Steht allein, nur mit `ziel` und wahlweise `bereich`. */
    /* Chipzuordnung (17.12.2026, M6): `chips` liest je Objekt der Liste unter `ziel` einen Chip des Felds `feld` (ein Feld mit
       Codeliste). Nur beim Einlesen; was ein Chip trägt, sagt _formatChipzuordnungKopie. */
    if (z.chips != null) {
      if (richtung !== 'import') { verworfene.push({ ziel: z.ziel, grund: 'nur-einlesen' }); return; }
      const kopie = _formatChipzuordnungKopie(z, modul.sektor);
      if (!kopie) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-chips' }); return; }
      zuordnung.push(kopie);
      return;
    }
    if (z.liste != null || z.zeile != null) {
      if (z.bereich != null && richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }   // ein Import schreibt in einen Bereich
      const kopie = _formatListenzuordnungKopie(z, modul.sektor);
      if (!kopie) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-liste' }); return; }
      zuordnung.push(kopie);
      return;
    }
    /* U2-ADR-465 Nachtrag (05.11.2026): `leer` — ein leeres Element, das bei der Stelle ausgefüllt wird (die Unterschrift).
       Allein, nur mit `ziel`, nur in der Ausgabe, mit einer Beschriftung für den Hinweis an die Person. */
    if (z.leer != null) {
      if (richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }
      const b = (z.leer && typeof z.leer === 'object' && !Array.isArray(z.leer)) ? z.leer.beschriftung : null;
      if (Object.keys(z).some((s) => ['ziel', 'leer'].indexOf(s) < 0) || Object.keys(z.leer || {}).some((s) => s !== 'beschriftung')
        || typeof b !== 'string' || !b.trim() || b.length > _FORMAT_ANTRAG_FRAGE_HOECHSTENS || !_formatPfadTeile(z.ziel)) {
        verworfene.push({ ziel: z.ziel, grund: 'zuordnung-leerfeld' }); return;
      }
      zuordnung.push({ leer: { beschriftung: b }, ziel: _formatZielKopie(z.ziel) });
      return;
    }
    /* U2-ADR-465 Nachtrag (04.11.2026): `abgeleitet` und `antrag` stehen allein, nur mit `ziel`, und tragen nur in der Ausgabe. */
    if (z.abgeleitet != null || z.antrag != null || z.uebergabe != null) {
      const art = (z.abgeleitet != null) ? 'abgeleitet' : (z.antrag != null) ? 'antrag' : 'uebergabe';
      if (richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }
      if (Object.keys(z).some((s) => ['ziel', art].indexOf(s) < 0)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-' + art }); return; }
      const kopie = (art === 'abgeleitet') ? _formatAbleitungKopie(z.abgeleitet, modul.sektor)
        : (art === 'antrag') ? _formatAntragKopie(z.antrag, modul.sektor) : _formatUebergabeKopie(z.uebergabe);
      // 22.12.2026: eine verworfene Pflichtfrage oder ein verworfener Pflichtwert der Stelle trägt `pflicht` mit; der Kanal baut dann keine Datei.
      const pflichtZeile = art !== 'abgeleitet' && !!z[art] && typeof z[art] === 'object' && z[art].pflicht === true;
      const pflichtAngabe = pflichtZeile ? { pflicht: true, id: String(z[art].id || ''), art, beschriftung: String(z[art].frage || z[art].beschriftung || '') } : {};
      if (!kopie) { verworfene.push(Object.assign({ ziel: z.ziel, grund: 'zuordnung-' + art }, pflichtAngabe)); return; }
      if (!_formatPfadTeile(z.ziel)) { verworfene.push(Object.assign({ ziel: z.ziel, grund: 'zuordnung-ziel' }, pflichtAngabe)); return; }
      zuordnung.push({ [art]: kopie, ziel: _formatZielKopie(z.ziel) });
      return;
    }
    if (z.pflicht != null) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-pflicht' }); return; }   // `pflicht` gibt es nur am Anhang
    if (hatFest) {
      if (z.feld != null || _FORMAT_FEST_TYPEN.indexOf(typeof z.fest) < 0) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-fest' }); return; }
      if (!_formatPfadTeile(z.ziel)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-ziel' }); return; }
      zuordnung.push({ fest: z.fest, ziel: _formatZielKopie(z.ziel) });
      return;
    }
    /* U2-ADR-465: `werte` bildet den ROHWERT des Felds auf einen Zielwert ab (Codeliste des Ziels), `teil` nimmt einen Teil
       eines Datums. Beides nur in der Ausgabe; ein Rohwert ohne Eintrag in `werte` ergibt keinen Wert, keinen geratenen. */
    if ((z.werte != null || z.teil != null) && richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }
    if (z.werte != null) {
      const ok = z.werte && typeof z.werte === 'object' && !Array.isArray(z.werte) && Object.keys(z.werte).length > 0
        && Object.keys(z.werte).length <= _FORMAT_WERTE_HOECHSTENS && Object.values(z.werte).every((w) => _FORMAT_FEST_TYPEN.indexOf(typeof w) >= 0);
      if (!ok) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-werte' }); return; }
    }
    if (z.teil != null && !Object.prototype.hasOwnProperty.call(FORMAT_TEILE, z.teil)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-teil' }); return; }
    if (z.werte != null && z.teil != null) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-werte-und-teil' }); return; }
    // Nachtrag 02.12.2026 (K8): `"rechtsraum"` schreibt die Schlüssel der Liste des Rechtsraum-Moduls, `"rechtsraum-fassung"` deren Fassung; nur Ausgabe.
    if (z.codeliste != null && z.codeliste !== true && FORMAT_CODELISTE_FORMEN.indexOf(z.codeliste) < 0) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-codeliste' }); return; }
    if (typeof z.codeliste === 'string' && richtung !== 'export') { verworfene.push({ ziel: z.ziel, grund: 'nur-ausgabe' }); return; }
    if (z.codeliste != null && (z.werte != null || z.teil != null || z.alsListe != null)) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-codeliste-kombination' }); return; }
    const bereich = (z.bereich == null) ? modul.sektor : z.bereich;
    if (typeof bereich !== 'string' || !bereicheAlle().some(s => s.id === bereich)) { verworfene.push({ feld: z.feld, grund: 'zuordnung-bereich' }); return; }
    if (typeof z.feld !== 'string' || !z.feld.trim()) { verworfene.push({ ziel: z.ziel, grund: 'zuordnung-feld' }); return; }
    if (!_formatPfadTeile(z.ziel)) { verworfene.push({ feld: z.feld, grund: 'zuordnung-ziel' }); return; }
    // Ein Modul ERFINDET KEIN FELD. Es beschreibt einen Weg zu einem Feld, das es gibt.
    if (typeof feldDefFuer === 'function' && !feldDefFuer(bereich, z.feld)) { verworfene.push({ feld: z.feld, grund: 'feld-unbekannt' }); return; }
    /* U2-ADR-482: `codeliste` nur an einem Rechtsraum-Codefeld. Und umgekehrt: ein EINLESENDES Modul, das ein Codefeld ohne
       `codeliste` zuordnet, schriebe den Text des Dokuments als Freitext hinein — ein Weg an der Auswahl aus der Liste vorbei. */
    const _cfAbb = _rechtsraumCodefeldAbbildung(bereich + '.' + z.feld);
    if (z.codeliste === true && !_cfAbb) { verworfene.push({ feld: z.feld, grund: 'codeliste-ohne-codefeld' }); return; }
    if (typeof z.codeliste === 'string' && !rechtsraumCodefeld(bereich, z.feld)) { verworfene.push({ feld: z.feld, grund: 'codeliste-ohne-codefeld' }); return; }
    if (_cfAbb && z.codeliste !== true && richtung === 'import') { verworfene.push({ feld: z.feld, grund: 'codefeld-ohne-codeliste' }); return; }
    // Export schreibt über baueAusMapping in eine FLACHE Claim-Ebene; ein Punkt im Ziel würde
    // dort zu einem Schlüssel mit Punkt statt zu einer Verschachtelung. Der Umschlag ist `quelle`.
    /* Bis zum 21.08.2026 stand hier eine Abweisung: `export-ziel-verschachtelt`. Sie war richtig,
       solange `baueAusMapping` nur eine flache Ebene schreiben konnte — ein Punkt im Ziel wäre
       dort zu einem SCHLÜSSEL MIT PUNKT geworden statt zu einer Verschachtelung, und das Modul
       hätte ausgesehen, als sei es angekommen. Seit `_formatPfadSchreiben` trägt der Weg, und
       die Abweisung ist ersatzlos fort. Die Form des Pfades prüft `_formatPfadTeile` unten
       weiter — ein leeres Teilstück oder `__proto__` fällt nach wie vor durch. */
    const eintrag = { feld: z.feld, ziel: _formatZielKopie(z.ziel), alsListe: z.alsListe === true };
    if (bereich !== modul.sektor) eintrag.bereich = bereich;
    if (z.werte != null) eintrag.werte = Object.assign(Object.create(null), z.werte);
    if (z.teil != null) eintrag.teil = z.teil;
    if (z.codeliste != null) eintrag.codeliste = z.codeliste;
    if (z.zeilen != null) eintrag.zeilen = { kennungsform: z.zeilen.kennungsform };
    zuordnung.push(eintrag);
  };
  for (const z0 of modul.zuordnung) {
    if (!z0 || typeof z0 !== 'object' || Array.isArray(z0)) { verworfene.push({ grund: 'zuordnung-kein-objekt' }); continue; }
    let z = z0, wenn = null;
    if (Object.prototype.hasOwnProperty.call(z0, 'wenn')) {
      if (richtung !== 'export') { verworfene.push({ ziel: z0.ziel, grund: 'nur-ausgabe' }); continue; }
      wenn = _formatWennKopie(z0.wenn);
      // `[*]` im Pfad bindet an die Wiederholung des Ziels; ohne `[*]` im Ziel gibt es keine.
      if (!wenn || _formatSternGruppen(wenn.pfad).some((g) => _formatSternGruppen(z0.ziel).indexOf(g) < 0)) { verworfene.push({ ziel: z0.ziel, grund: 'zuordnung-wenn' }); continue; }
      z = Object.assign({}, z0); delete z.wenn;
    }
    const vorher = zuordnung.length;
    pruefeEine(z);
    if (wenn && zuordnung.length > vorher) zuordnung[zuordnung.length - 1].wenn = wenn;
  }
  if (!zuordnung.length) return nein('zuordnung-leer');
  if (!zuordnung.some((z) => z.feld || z.liste)) return nein('zuordnung-nur-fest');   // ein Kanal ohne ein einziges Depot-Feld gibt nichts heraus
  // U2-ADR-465 Nachtrag: die bevollmächtigte Person steht nur mit dem Nachweis der Vollmacht in der Datei — ohne die Rolle nie.
  if (zuordnung.some((z) => z.vertreter) && !zuordnung.some((z) => z.anhang && anhangRolle(z.anhang).vertretung)) return nein('vertreter-ohne-nachweis');
  // Nachtrag 02.12.2026 (K9): je Rolle jede Angabe (Inhalt, Dateiart, Dateiname) höchstens einmal.
  if (new Set(zuordnung.filter((z) => z.anhang).map((z) => z.anhang + '|' + (z.angabe || 'inhalt'))).size !== zuordnung.filter((z) => z.anhang).length) return nein('anhang-rolle-doppelt');
  // U2-ADR-465 Nachtrag (04.11.2026): die Antwort steht unter der `id` der Frage — jede `id` höchstens einmal.
  /* Nachtrag 02.12.2026 (K10): dieselbe Antwort an mehreren Zielen (etwa der Gemeindeschlüssel in Anschrift und Zuständigkeit) —
     dieselbe `id` mehrmals, aber nur mit genau derselben Frage; gefragt wird einmal. */
  { const je = new Map(); for (const z of zuordnung) if (z.antrag) { const f = JSON.stringify(z.antrag); if (je.has(z.antrag.id) && je.get(z.antrag.id) !== f) return nein('antrag-id-doppelt'); je.set(z.antrag.id, f); } }

  /* B3 (Kette, Auftrag 3, Zug 6 — 20.08.2026): Ein Modul mit einem verschachtelten UND einem
     flachen Ziel kam bis heute mit `gueltig: true` zurück — mit EINER statt zwei Zuordnungen.
     Der Verlust stand zwar in `verworfene`, aber niemand fragte danach: „gültig" war die
     Antwort, und die Institution sah ihr Feld nie wieder. Das ist U2-ADR-150 an dieser Stelle:
     ein unbekannter Fall wird BENANNT, nicht angeglichen.
     Der zweite Teil — verschachtelte Ziele und echte Listen TRAGEN — steht in Auftrag 5. */
  const verloreneZuordnungen = modul.zuordnung.length - zuordnung.length;

  /* U2-ADR-257: die WIRKSAME Schreiber-Kennung — immer eine, nie `null`. Das ist der zweite
     Unterschied zu `leser`, und er folgt aus dem ersten: ein Leser fehlt oder ist genannt, ein
     Schreiber ist genannt oder ist `json@1`. Stünde hier `null` für „nicht genannt", müsste
     jeder Leser dieses Kanals die Ersetzungsregel erneut kennen. */
  const schreiberKennung = (modul.schreiber == null)
    ? FORMAT_SCHREIBER_STANDARD
    : (schreiberKennungHeute(modul.schreiber) || modul.schreiber);
  /* Was ein einzelner Schreiber über den fertigen Kanal hinaus verlangt, steht am Schreiber und
     nicht hier — genau wie `lies` am Leser steht und nicht in dieser Funktion. Heute nutzt das
     nur `xml@1` (eine Wurzel, und Namen, die ein Parser liest); die Zeile trägt jeden künftigen
     Schreiber mit, ohne dass diese Funktion ihn kennen muss.

     NUR FÜR AUSGABE-MODULE: an einem Import-Modul ist der Schreiber folgenlos (s. oben), und
     eine Prüfung ohne Gegenstand wäre eine Anforderung ohne Grund — dasselbe Argument, mit dem
     die `leser`-Pflicht am Ausgabe-Modul gestrichen wurde. */
  if (richtung === 'export') {
    const schreiberEintrag = schreiberAufloesen(schreiberKennung);
    const schreiberGrund = (schreiberEintrag && typeof schreiberEintrag.kanalGrund === 'function')
      ? schreiberEintrag.kanalGrund({ quelle: (modul.quelle == null) ? null : modul.quelle, wurzel: (modul.wurzel == null) ? null : modul.wurzel, zuordnung, sektor: modul.sektor, vct: (modul.vct == null) ? null : modul.vct })
      : null;
    if (schreiberGrund) return nein(schreiberGrund);
  }

  return {
    gueltig: true, grund: null, verworfene,
    unvollstaendig: verloreneZuordnungen > 0,
    verloreneZuordnungen,
    kanal: {
      format: modul.format, richtung, sektor: modul.sektor, label: modul.label,
      akzeptiert: (typeof modul.akzeptiert === 'string' && modul.akzeptiert) ? modul.akzeptiert : '.json,application/json',
      // Gespeichert wird die HEUTE gültige Form; gelesen wurde auch die alte (s. `leserAufloesen`).
      leser: (modul.leser == null) ? null : (leserKennungHeute(modul.leser) || modul.leser),
      schreiber: schreiberKennung,   // U2-ADR-257 — immer gesetzt, s. oben
      quelle: (modul.quelle == null) ? null : modul.quelle,
      quelleWurzelFallback: modul.quelleWurzelFallback === true,
      // U2-ADR-255: durchgereicht, sonst ginge der Wert beim Andocken verloren (Befund Punkt 2/2).
      rechtsraum: rechtsraumKennung(modul.rechtsraum) || null,   // U2-ADR-477: der Schlüssel, gegen den flowHerausgeben vergleicht
      namensraum: (typeof modul.namensraum === 'string' && modul.namensraum) ? modul.namensraum : null,   // U2-ADR-465
      namensraeume,                                                                                      // U2-ADR-465 Nachtrag (11.11.2026)
      wurzel: (typeof modul.wurzel === 'string' && modul.wurzel) ? modul.wurzel : null,                 // U2-ADR-465
      hinweis: (typeof modul.hinweis === 'string' && modul.hinweis) ? modul.hinweis : null,             // U2-ADR-465
      schemaUri: (typeof modul.schemaUri === 'string' && modul.schemaUri) ? modul.schemaUri : null,     // U2-ADR-465 Nachtrag
      vct: (typeof modul.vct === 'string' && modul.vct) ? modul.vct : null,                             // sd-jwt@1, 09.12.2026
      standard: (modul.standard != null) ? Object.freeze(Object.assign({}, modul.standard)) : null,     // U2-ADR-146 Nachtrag
      pruefung,                                                                                          // U2-ADR-465 Nachtrag (W6)
      ablage: (modul.ablage != null) ? _formatAblageKopie(modul.ablage) : null,                          // U2-ADR-533
      ausgabewerte,                                                                                      // 17.12.2026
      erkennen, zuordnung,
    },
  };
}

/* Aus der Beschreibung ein formatListe('import')-Gegenstück bauen. Die Funktionen entstehen HIER,
   aus eingebauten Bausteinen — das Modul liefert nur Werte. Liefert null, wenn die
   Beschreibung nicht trägt oder in die andere Richtung zeigt. */
/* Beschriftungen eines Zuordnungs-Format-Moduls in der Sprache des Depots (22.12.2026). Wie _formatModulText: gilt nur, solange der Text dem
   Modul ab Werk mit demselben `format` gleicht; ein Modul des Depots mit eigenem Text behält ihn. Schlüssel im Raum des Moduls:
   `formatmodul:<format>.label`, `…#antrag.<id>.frage`, `…#antrag.<id>.wert.<code>`, `…#uebergabe.<id>.beschriftung`,
   `…#uebergabe.<id>.wert.<code>`, `…#leer.<i>.beschriftung`. Kennt kein Textmodul den Schlüssel, bleibt der Text des Moduls.
   Probe: tests/format-modul-beschriftung-und-pflicht.test.js. */
function _formatKanalBeschriftet(modul, k) {
  const ab = (typeof AB_WERK_FORMATMODUL_QUELLEN !== 'undefined' && Array.isArray(AB_WERK_FORMATMODUL_QUELLEN) ? AB_WERK_FORMATMODUL_QUELLEN : [])
    .find((m) => m && typeof m === 'object' && m.format === modul.format);
  if (!ab) return k;
  const text = (stelle, t, abT) => {
    if (typeof t !== 'string' || t !== abT) return t;
    let x = null;
    try { x = textLesen(FORMATMODUL_TEXT_PRAEFIX + modul.format + stelle); } catch (_) { x = null; }
    return (typeof x === 'string' && x) ? x : t;
  };
  const abZ = Array.isArray(ab.zuordnung) ? ab.zuordnung.filter((z) => z && typeof z === 'object') : [];
  const abVon = (art, id) => { const z = abZ.find((y) => y[art] && typeof y[art] === 'object' && y[art].id === id); return z ? z[art] : {}; };
  const werteText = (stelle, werte, abWerte) => {
    if (!werte || typeof werte !== 'object' || !abWerte || typeof abWerte !== 'object') return werte;
    const w = Object.create(null);
    for (const c of Object.keys(werte)) w[c] = text(stelle + '.wert.' + c, werte[c], abWerte[c]);
    return w;
  };
  const abLeer = abZ.filter((z) => z.leer && typeof z.leer === 'object');
  let leerI = 0;
  const zuordnung = (k.zuordnung || []).map((z) => {
    if (z.antrag) {
      const a = abVon('antrag', z.antrag.id), stelle = '#antrag.' + z.antrag.id;
      const n = Object.assign({}, z.antrag, { frage: text(stelle + '.frage', z.antrag.frage, a.frage) });
      if (z.antrag.werte && !z.antrag.codeliste && _FORMAT_ANTRAG_MIT_WERTEN.indexOf(z.antrag.typ) >= 0) n.werte = werteText(stelle, z.antrag.werte, a.werte);
      return Object.assign({}, z, { antrag: n });
    }
    if (z.uebergabe) {
      const u = abVon('uebergabe', z.uebergabe.id), stelle = '#uebergabe.' + z.uebergabe.id;
      const n = Object.assign({}, z.uebergabe, { beschriftung: text(stelle + '.beschriftung', z.uebergabe.beschriftung, u.beschriftung) });
      if (z.uebergabe.werte) n.werte = werteText(stelle, z.uebergabe.werte, u.werte);
      return Object.assign({}, z, { uebergabe: n });
    }
    if (z.leer) {
      const i = leerI++;
      const l = abLeer[i] ? abLeer[i].leer : {};
      return Object.assign({}, z, { leer: Object.assign({}, z.leer, { beschriftung: text('#leer.' + i + '.beschriftung', z.leer.beschriftung, l.beschriftung) }) });
    }
    return z;
  });
  return Object.assign({}, k, { label: text('.label', k.label, ab.label), zuordnung });
}
function formatModulZuImportKanal(modul) {
  const g = formatModulPruefen(modul);
  if (!g.gueltig || g.kanal.richtung !== 'import') return null;
  const k = _formatKanalBeschriftet(modul, g.kanal);
  const leserEintrag = leserAufloesen(k.leser);
  if (!leserEintrag) return null;         // ein Import-Kanal ohne Lesart ist keiner
  const leser = leserEintrag.lies;
  /* U2-ADR-465 Nachtrag: die flache Ebene ist nach der STELLE der Zuordnung geschlüsselt, nicht nach dem Ziel — ein Ziel kann
     eine Liste von Pfadstufen sein, und zwei verschiedene Listen dürfen nie auf denselben Schlüssel fallen. */
  // U2-ADR-482: eine `codeliste`-Zeile liest die Codes der PID-Form über dieselbe Abbildung wie der eingebaute PID-Kanal.
  const mapping = k.zuordnung.map((z, i) => (z.chips ? {} : z.codeliste ? { feld: z.feld, ziel: String(i), rueck: _rechtsraumCodefeldAbbildung(k.sektor + '.' + z.feld).aus }
                                                   : z.alsListe ? { feld: z.feld, ziel: String(i), alsListe: true }
                                                   : { feld: z.feld, ziel: String(i) }));
  const quelleLesen = (o) => {
    if (!k.quelle) return o;
    const u = _formatPfadLesen(o, k.quelle);
    if (u && typeof u === 'object') return u;
    return k.quelleWurzelFallback ? o : null;
  };
  const kanal = {
    id: k.format, kategorie: 'sektor', sektor: k.sektor, label: k.label,
    akzeptiert: k.akzeptiert, nurImport: true, eingelassen: true,
    parse: (text) => {
      try {
        const o = leser(String(text == null ? '' : text));
        if (!o) return null;
        if (typeof o['#abgewiesen'] === 'string') return { abgewiesen: o['#abgewiesen'] };   // sd-jwt@1: signiert, Prüfung zu
        const q = quelleLesen(o);
        if (!q || typeof q !== 'object') return null;
        /* Pfade auflösen und auf EINE flache Ebene bringen, damit dieselbe Umkehrung läuft,
           die der eingebaute Satz fährt. Ein zweiter Motor wäre eine zweite Gelegenheit,
           bei `sensibel`, `rueck` oder `_wertAusText` verschieden falsch zu liegen. */
        const flach = Object.create(null);
        k.zuordnung.forEach((z, i) => {
          if (z.liste || z.chips) return;
          const w = _formatPfadLesen(q, z.ziel);
          if (w !== undefined) flach[String(i)] = w;
        });
        // Listenzuordnung (05.12.2026): je Objekt eine neue Zeile, über den Listenweg des Plans wie bei den eingebauten Formaten.
        const listen = [];
        for (const z of k.zuordnung) {
          if (!z.liste) continue;
          const eintraege = _formatListenZeilenEinlesen(k.sektor, z, q);
          if (eintraege.length) listen.push({ sektorId: k.sektor, feldId: z.liste, eintraege });
        }
        // Chipzuordnung (17.12.2026, M6): je Feld die Chips, im Plan wie die Chips eines eingebauten Formats.
        const felder = _ausMappingZurueck(k.sektor, mapping.filter((m) => m.feld), flach);
        // Mehrere Chipzuordnungen auf ein Feld ergeben einen Eintrag; ein Chip gleichen Inhalts steht einmal (_formatChipDazu).
        const chipsJeFeld = new Map();
        for (const z of k.zuordnung) {
          if (!z.chips) continue;
          const c = _formatChipsEinlesen(k.sektor, z, q);
          let liste = chipsJeFeld.get(z.feld) || [];
          for (const chip of c.chips) liste = _formatChipDazu(liste, chip);
          chipsJeFeld.set(z.feld, liste);
        }
        for (const [feldId, wert] of chipsJeFeld) if (wert.length) felder.push({ sektorId: k.sektor, feldId, wert });
        return { felder, listen };
      } catch (e) { return null; }
    },
  };
  if (k.erkennen.length) {
    kanal.erkennen = (text) => {
      try {
        const o = leser(String(text == null ? '' : text));
        if (!o || typeof o !== 'object') return false;
        for (const b of k.erkennen) {
          const w = _formatPfadLesen(o, b.pfad);
          if (w === undefined) return false;
          if (b.istObjekt && (!w || typeof w !== 'object')) return false;
          if (b.hatGleich && w !== b.gleich) return false;
          if (b.enthaelt !== undefined && !(Array.isArray(w) && w.indexOf(b.enthaelt) >= 0)) return false;
        }
        return true;
      } catch (e) { return false; }
    };
  }
  /* U2-ADR-533: ein Ablage-Modul legt das Original ab, statt Felder vorzuschlagen. Ein selbst eingelassenes Modul ohne belegte
     Signatur wirkt gar nicht: sonst könnte jede Datei, die ein Depot trägt, beliebige Dateien als „Original der ausstellenden Stelle“
     in die Mappe bringen. `parse` bleibt für „Werte übernehmen“ (U2-ADR-049), wie bei EDC und Open Badges. */
  if (k.ablage) {
    if (!modulBelegGeprueft(modul) && !_abWerkGleich(modul)) return null;
    const a = k.ablage;
    kanal.autoritativDoc = true;
    kanal.einlesen = _einlesenAutoritativ;
    // Titel und Rückfall gehen durch denselben Filter: nur Buchstaben, Ziffern, _ und -, also kein „/“, kein „..“, kein Steuerzeichen.
    const _dn = (s) => String(s == null ? '' : s).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
    kanal.ablegen = (text, rohBytes) => {
      let o = null;
      try { o = leser(String(text == null ? '' : text)); } catch (e) { o = null; }
      if (!o || typeof o !== 'object' || typeof o['#abgewiesen'] === 'string') return null;
      const q = quelleLesen(o) || o;
      const titel = (a.titel && _formatAblageText(_formatPfadLesen(q, a.titel))) || k.label;
      const dataUrl = rohBytes ? _bytesZuDataUrl(rohBytes, a.mime) : _textZuDataUrl(text, a.mime);
      return mappeEintragHinzufuegen({
        beschriftung: titel,
        bereich: a.bereich,
        dateiname: (_dn(titel) || _dn(modul.format)) + a.endung,
        mime: a.mime,
        groesse: dataUrlGroesse(dataUrl),
        inhalt: dataUrl,
        autoritativ: true,
        aussteller: a.aussteller ? _formatAblageText(_formatPfadLesen(q, a.aussteller)) : '',
        importDatum: heuteLokal(),
        originalKind: a.kind,
      });
    };
  }
  return kanal;
}

/* Dieselbe Beschreibung, andere Richtung — formatListe('export')-Gegenstück. Derselbe Schnitt:
   `baueAusMapping` ist der Motor, `quelle` ist der Umschlag. Der Export trägt ihn besser als
   der Import (A272: 6 von 11 laufen schon über eine Tabelle). */
/* U2-ADR-465 Nachtrag: die Anhänge eines Kanals auflösen. `optionen.anhaenge` ist { rolle: Mappe-Kennung } — die Wahl, die die
   Person beim Export trifft und bestätigt; eine Kennung, die dort nicht steht, ist kein Anhang. Was nicht trägt, wird BENANNT:
     anhang-unbestaetigt   ein Pflicht-Anhang ist nicht gewählt
     anhang-datei-fehlt    die gewählte Kennung steht nicht (mehr) in „Meine Dokumente“
     anhang-ist-entwurf    die Datei hat Vivodepot erzeugt (nie ein Nachweis, `_madeByVivodepot`)
     anhang-keine-vollmacht  für den Nachweis der Vollmacht ist nur die Urschrift der Vorsorgevollmacht zulässig
     anhang-art-passt-nicht  die Dateiart passt nicht zur Rolle (Lichtbild: JPEG oder PNG)
     anhang-inhalt-ungueltig der Inhalt ist kein Base64 (Data-URL ohne „;base64,“ oder mit fremden Zeichen)
   Gibt { jeRolle: { rolle: { datei, b64 } }, gruende } — mit einem Grund entsteht keine Datei (der Aufrufer sagt ihn). */
function formatAnhaengeAufloesen(zuordnung, opt) {
  const jeRolle = Object.create(null);
  const gruende = [];
  const gewaehlt = (opt && opt.anhaenge && typeof opt.anhaenge === 'object') ? opt.anhaenge : {};
  const gesehen = new Set();
  for (const z0 of zuordnung) {
    if (!z0.anhang || gesehen.has(z0.anhang)) continue;
    gesehen.add(z0.anhang);
    // Pflicht ist die Rolle, wenn eine ihrer Angaben es ist.
    const z = { anhang: z0.anhang, pflicht: zuordnung.some((y) => y.anhang === z0.anhang && y.pflicht) };
    const rolle = anhangRolle(z.anhang);
    if (!rolle) { gruende.push({ rolle: z.anhang, grund: 'anhang-unbestaetigt' }); continue; }   // ohne vollständige Angabe keine Datei
    /* Nachtrag 02.12.2026 (K9): das PDF des Antrags erzeugt der Aufrufer vor dem Bau (`opt._antragPdf`). Im Vorlauf, der die Zeilen
       für genau dieses PDF sammelt, fehlt es noch; dann entfällt die Anlage ohne Grund. */
    if (rolle.eigen) {
      const pdf = opt && opt._antragPdf;
      if (pdf && typeof pdf.b64 === 'string' && _FORMAT_BASE64_FORM.test(pdf.b64) && pdf.dateiname) jeRolle[z.anhang] = { datei: null, b64: pdf.b64, mime: 'application/pdf', dateiname: String(pdf.dateiname) };
      else if (z.pflicht && !(opt && opt._antragPdfVorlauf)) gruende.push({ rolle: z.anhang, grund: 'anhang-antrag-pdf-fehlt' });
      continue;
    }
    const id = Object.prototype.hasOwnProperty.call(gewaehlt, z.anhang) ? gewaehlt[z.anhang] : null;
    if (!id) { if (z.pflicht) gruende.push({ rolle: z.anhang, grund: 'anhang-unbestaetigt' }); continue; }
    const datei = mappeEintrag(id);
    if (!datei) { gruende.push({ rolle: z.anhang, grund: 'anhang-datei-fehlt' }); continue; }
    if (_madeByVivodepot(datei)) { gruende.push({ rolle: z.anhang, grund: 'anhang-ist-entwurf' }); continue; }
    if (rolle.urschrift) {
      const u = _heldOriginal({ urschriftBestaetigt: id });
      if (u.grund || !u.datei || u.datei.id !== id) { gruende.push({ rolle: z.anhang, grund: 'anhang-keine-urschrift' }); continue; }
    }
    if (rolle.mime && rolle.mime.indexOf(String(datei.mime || '')) < 0) { gruende.push({ rolle: z.anhang, grund: 'anhang-art-passt-nicht' }); continue; }
    const m = /^data:[^,]*;base64,(.*)$/s.exec(String(datei.inhalt || ''));
    const b64 = m ? m[1].replace(/\s+/g, '') : '';
    if (!b64 || !_FORMAT_BASE64_FORM.test(b64)) { gruende.push({ rolle: z.anhang, grund: 'anhang-inhalt-ungueltig' }); continue; }
    jeRolle[z.anhang] = { datei, b64, mime: String(datei.mime || ''), dateiname: String(datei.dateiname || datei.beschriftung || '') };
  }
  return { jeRolle, gruende };
}
/* U2-ADR-465 Nachtrag: die bevollmächtigte Person der Vorsorgevollmacht, deren Urschrift als Nachweis beiliegt. Genau eine
   Person, nicht als „Privat“ markiert — mehrere werden nicht ausgewählt (der Antrag kennt eine), eine private geht nicht
   hinaus (wie bei der KBV-Ausgabe). Gelesen werden nur die getrennt geführten Felder (U2-ADR-467), nie aus `name` zerlegt. */
function formatVertreterAufloesen(frei) {
  const refs = [];
  for (const z of _vorsorgeZeilen()) {
    if (!_decidesOnTreatment(z)) continue;   // NOTFALLKARTE-VOLLMACHTART: nie die Person einer Bankvollmacht
    for (const r of _representedBy(z)) if (r && r.ref && refs.indexOf(r.ref) < 0) refs.push(r.ref);
  }
  const personen = refs.map((ref) => (Array.isArray(data.menschen) ? data.menschen : []).find((m) => m && m.id === ref)).filter(Boolean);
  if (personen.some(personWithheld)) return { grund: 'vertreter-privat' };
  if (personen.length > 1) return { grund: 'vertreter-mehrere' };
  if (!personen.length) return { grund: 'vertreter-fehlt' };
  return { person: personZurAusgabe(personen[0], undefined, frei) };
}
/* Listenzuordnung (05.12.2026): die geprüfte Kopie einer Zeile { liste, zeile, ziel, bereich? } — sonst `null`. `liste` ist ein Feld
   der Art `liste` im Bereich, jeder Wert von `zeile` eines seiner Unterfelder, jeder Name von `zeile` ein einzelner Pfadteil (kein
   `__proto__`, keine Verschachtelung). Ein Modul erfindet kein Feld und keine Spalte. */
const _FORMAT_ZEILE_HOECHSTENS = 50;
/* CHIPZUORDNUNG (17.12.2026, Medikationsliste einlesen, M6). Form:
     { feld, ziel, chips: { wenn?: [Vergleich …], angaben: { <schluessel>: [Pfad …] } } }
   `ziel` nennt die Liste der Objekte (etwa `ressourcen` der Lesart fhir-ressourcen@1). `wenn` wählt die Objekte, mit denselben
   Vergleichen wie `erkennen` (UND), relativ zum Objekt. Je Schlüssel gilt der erste Pfad, der einen Text oder eine Zahl trägt.
   Ein Pfad ist ein Text oder eine Liste von Stufen; eine Stufe `?name=wert` (nur in der Listenform) nimmt aus einer Liste das erste
   Objekt mit diesem Wert, eine andere Stufe an einer Liste ihr erstes Objekt. Schlüssel: `text` (Pflicht), die Angaben, die
   chipListeMitNeuem übernimmt, und die `chipAngaben` des Felds aus dem Template. Der Kern kennt dabei kein Element eines Standards. */
const _FORMAT_CHIP_PFADE_HOECHSTENS = 8;
function _formatChipVergleichKopie(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  if (Object.keys(b).some((k) => FORMAT_ERKENNER_SCHLUESSEL.indexOf(k) < 0) || !_formatPfadTeile(b.pfad)) return null;
  const hatGleich = Object.prototype.hasOwnProperty.call(b, 'gleich');
  if (hatGleich && !(typeof b.gleich === 'string' || typeof b.gleich === 'number' || typeof b.gleich === 'boolean')) return null;
  if (b.enthaelt != null && (typeof b.enthaelt !== 'string' || !b.enthaelt.trim())) return null;
  if (!hatGleich && b.vorhanden !== true && b.istObjekt !== true && b.enthaelt == null) return null;
  return { pfad: _formatZielKopie(b.pfad), hatGleich, gleich: hatGleich ? b.gleich : undefined, istObjekt: b.istObjekt === true,
    enthaelt: b.enthaelt == null ? undefined : b.enthaelt };
}
function _formatChipzuordnungKopie(z, sektor) {
  if (Object.keys(z).some((s) => ['feld', 'ziel', 'chips'].indexOf(s) < 0)) return null;
  if (typeof z.feld !== 'string' || !_formatPfadTeile(z.ziel)) return null;
  const def = _listenFeldDef(sektor, z.feld);
  if (!def || typeof def.codeListe !== 'string' || !def.codeListe) return null;
  const c = z.chips;
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).some((s) => s !== 'wenn' && s !== 'angaben')) return null;
  const wenn = [];
  if (c.wenn != null) {
    if (!Array.isArray(c.wenn) || !c.wenn.length || c.wenn.length > 16) return null;
    for (const b of c.wenn) { const k = _formatChipVergleichKopie(b); if (!k) return null; wenn.push(k); }
  }
  const a = c.angaben;
  if (!a || typeof a !== 'object' || Array.isArray(a) || !Array.isArray(a.text)) return null;
  const erlaubt = ENTRY_KEYS.concat((Array.isArray(def.chipAngaben) ? def.chipAngaben : []).map((x) => x && x.id).filter(Boolean));
  const angaben = {};
  for (const s of Object.keys(a)) {
    if (erlaubt.indexOf(s) < 0) return null;
    const pfade = a[s];
    if (!Array.isArray(pfade) || !pfade.length || pfade.length > _FORMAT_CHIP_PFADE_HOECHSTENS) return null;
    if (pfade.some((p) => !_formatPfadTeile(p) || (!Array.isArray(p) && String(p).charAt(0) === '?'))) return null;
    angaben[s] = pfade.map(_formatZielKopie);
  }
  return { chips: { wenn, angaben }, feld: z.feld, ziel: _formatZielKopie(z.ziel) };
}
// Ein Wert an einem Pfad der Chipzuordnung: Stufe `?name=wert` wählt aus einer Liste, jede andere Stufe an einer Liste nimmt das erste Objekt.
function _formatChipPfadLesen(quelle, pfad) {
  const teile = _formatPfadTeile(pfad);
  if (!teile) return undefined;
  let cur = quelle;
  for (const t of teile) {
    if (t.charAt(0) === '?') {
      const gl = t.indexOf('=');
      if (!Array.isArray(cur) || gl < 2) return undefined;
      const name = t.slice(1, gl), wert = t.slice(gl + 1);
      cur = cur.find((x) => x && typeof x === 'object' && Object.prototype.hasOwnProperty.call(x, name) && String(x[name]) === wert);
      continue;
    }
    if (Array.isArray(cur) && !/^\d+$/.test(t)) cur = cur[0];
    if (!cur || typeof cur !== 'object') return undefined;
    const s = Array.isArray(cur) ? Number(t) : t;
    if (!Object.prototype.hasOwnProperty.call(cur, s)) return undefined;
    cur = cur[s];
  }
  return cur;
}
function _formatChipVergleich(o, b) {
  const w = _formatChipPfadLesen(o, b.pfad);
  if (w === undefined) return false;
  if (b.istObjekt && (!w || typeof w !== 'object')) return false;
  if (b.hatGleich && w !== b.gleich) return false;
  if (b.enthaelt !== undefined && !(Array.isArray(w) && w.indexOf(b.enthaelt) >= 0)) return false;
  return true;
}
/* Nimmt einen Chip in die Liste auf. Gleicher Text und kein Widerspruch in dem, was die Einnahme bestimmt: ein Eintrag, der fehlende Angaben des
   zweiten bekommt. Sonst zwei Einträge (`intake` in `entry-kinds`): zwei Verordnungen desselben Mittels mit verschiedener Dosis stehen beide da. */
function _formatChipDazu(liste, chip) {
  const i = liste.findIndex((c) => c.text.trim().toLowerCase() === chip.text.trim().toLowerCase()
    && _ENTRY_INTAKE.every((f) => !c[f] || !chip[f] || c[f] === chip[f]));
  return i < 0 ? liste.concat([chip]) : liste.map((c, n) => (n === i ? { ...chip, ...c } : c));
}
/* Die Chips einer Chipzuordnung. Ein Chip entsteht über chipListeMitNeuem (dieselbe Bereinigung wie jede Eingabe); eine Angabe aus
   chipAngaben nur mit einem Wert, den das Template erlaubt (Auswahl: eine Option; Datum: ein ISO-Datum). Liefert { chips, ohneText }. */
function _formatChipsEinlesen(sektorId, z, q) {
  const def = _listenFeldDef(sektorId, z.feld);
  const roh = _formatPfadLesen(q, z.ziel);
  const aus = { chips: [], ohneText: 0 };
  if (!def || !Array.isArray(roh)) return aus;
  const zusatz = Array.isArray(def.chipAngaben) ? def.chipAngaben : [];
  let liste = [];
  for (const o of roh.slice(0, _FORMAT_LIST_MAX)) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
    if (!z.chips.wenn.every((b) => _formatChipVergleich(o, b))) continue;
    const chip = {};
    for (const [s, pfade] of Object.entries(z.chips.angaben)) {
      for (const p of pfade) {
        const w = _formatChipPfadLesen(o, p);
        if ((typeof w === 'string' && w.trim()) || (typeof w === 'number' && isFinite(w))) { chip[s] = String(w).trim(); break; }
      }
    }
    if (!chip.text) { aus.ohneText++; continue; }
    const neu = chipListeMitNeuem([], chip)[0];
    for (const a of zusatz) {
      const w = a && chip[a.id];
      if (!w) continue;
      if (a.typ === 'auswahl' && Array.isArray(a.optionen) && a.optionen.some((x) => x && x.wert === w)) neu[a.id] = w;
      else if (a.typ === 'datum' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(w)) neu[a.id] = w;
    }
    liste = _formatChipDazu(liste, neu);
  }
  aus.chips = liste;
  return aus;
}
function _formatListenzuordnungKopie(z, sektor) {
  if (Object.keys(z).some((s) => ['liste', 'zeile', 'ziel', 'bereich'].indexOf(s) < 0)) return null;
  const bereich = (z.bereich == null) ? sektor : z.bereich;
  if (typeof bereich !== 'string' || !bereicheAlle().some((b) => b.id === bereich)) return null;
  if (typeof z.liste !== 'string' || !z.liste.trim() || !_formatPfadTeile(z.ziel)) return null;
  const def = _listenFeldDef(bereich, z.liste);
  if (!def || def.typ !== 'liste') return null;
  const zl = z.zeile;
  if (!zl || typeof zl !== 'object' || Array.isArray(zl)) return null;
  const namen = Object.keys(zl);
  if (!namen.length || namen.length > _FORMAT_ZEILE_HOECHSTENS) return null;
  const zeile = {};
  for (const n of namen) {
    const teile = _formatPfadTeile(n);
    if (!teile || teile.length !== 1) return null;
    const uf = zl[n];
    if (typeof uf !== 'string' || !(def.unterFelder || []).some((u) => u && u.id === uf)) return null;
    zeile[n] = uf;
  }
  const kopie = { liste: z.liste, zeile, ziel: _formatZielKopie(z.ziel) };
  if (bereich !== sektor) kopie.bereich = bereich;
  return kopie;
}
/* Die Zeilen einer Listenzuordnung für die Ausgabe — hinter denselben Toren wie `baueAusMapping` für ein Einzelfeld:
     · sichtbar: ein Listenfeld, das sein Tor verbirgt, gibt nichts heraus; je Zeile ein verborgenes Unterfeld ebenso;
     · sensibel: das Listenfeld und jedes Unterfeld je Zeile (`unterfeldIstSensibel`), nur mit `optionen.sensibel`;
     · `nurKennungen`: nur, was die Person für diese Antwort freigegeben hat (`<bereich>.<liste>`);
     · Wahrheits-Filter: eine Liste aus einem signiert geprüften Nachweis geht nicht in eine Selbstauskunft (`_zurueck`).
   Ein Datum geht als ISO-Datum hinaus, eine Auswahl wie beim Einzelfeld (`sprachfrei`: der Optionswert). */
function _formatListenZeilen(sektorId, z, opt) {
  const def = _listenFeldDef(sektorId, z.liste);
  if (!def || def.typ !== 'liste') return [];
  const daten = (data && data.sektoren && data.sektoren[sektorId]) || {};
  if (_sektorAusKatalog(sektorId) && !feldSichtbar(def, daten, bereichFelder(sektorId))) return [];   // Katalog, nicht Anzeige-Index: das Tor gilt auch, wenn der Bereich ruht
  const sensibelOk = !!(opt && opt.sensibel);
  if (!sensibelOk && feldIstSensibel(def, sektorId)) return [];
  if (opt && opt.nurKennungen && !opt.nurKennungen.has(sektorId + '.' + z.liste)) return [];
  /* Wahrheits-Filter in zwei Stufen: der jüngste Stempel der ganzen Liste (ohne `eintragId`) und je Zeile ihr eigener Stempel
     (`_eintragStempel`) — eine Liste trägt Zeilen aus einem signierten Nachweis neben eigenen; eine geprüfte Zeile geht nicht in eine
     Selbstauskunft, auch wenn nach ihr eine eigene kam (Gegenlesung 05.12.2026, LISTE-WAHRHEITSFILTER-JE-ZEILE). Die Wahl, den Filter
     auszulassen, gilt hier nie: sie steht im Kern nur am Mapping-Weg und am Kanal einer Antwort (U2-ADR-030 Nachtrag 20.11.2026),
     eine Listenzuordnung ist immer Selbstauskunft. */
  const zurueck = (eintragId) => { if (opt && Array.isArray(opt._zurueck)) opt._zurueck.push(eintragId ? { feld: z.liste, ziel: z.ziel, eintragId } : { feld: z.liste, ziel: z.ziel }); };
  if (_feldVerifiziertStaemmig(sektorId, z.liste, { liste: true })) { zurueck(null); return []; }
  const ufs = def.unterFelder || [];
  const freigabeTraegt = feldFreigabeTraegtUnterfelder(def, sektorId);
  const out = [];
  for (const r of (Array.isArray(daten[z.liste]) ? daten[z.liste] : [])) {
    if (!r || typeof r !== 'object') continue;
    if (r.id && _feldVerifiziertStaemmig(sektorId, z.liste, { eintragId: r.id })) { zurueck(r.id); continue; }
    const o = {};
    for (const name of Object.keys(z.zeile)) {
      const uf = ufs.find((u) => u && u.id === z.zeile[name]);
      if (!uf || !feldSichtbar(uf, r, ufs)) continue;
      if (!sensibelOk && unterfeldAusgabeSensibel(sektorId, z.liste, r, uf, freigabeTraegt)) continue;
      const roh = r[uf.id];
      if (roh == null || roh === '' || (Array.isArray(roh) && !roh.length)) continue;
      const w = (uf.typ === 'datum') ? String(roh)
        : (opt && opt.sprachfrei && Array.isArray(uf.optionen)) ? (Array.isArray(roh) ? roh.map(String) : String(roh))
        : feldWertText(uf, roh, { data: true });
      if (w === undefined || w === null || w === '') continue;
      o[name] = w;
    }
    if (Object.keys(o).length) out.push(o);
  }
  return out;
}
/* Die Gegenrichtung: jedes Objekt der Liste unter `ziel` wird eine neue Zeile der Liste, über den Listenweg des Einlese-Plans
   (`listen`), denselben wie bei den eingebauten Formaten. Je Name von `zeile` der Wert über `_wertAusText` des Unterfelds;
   was nicht Text oder Zahl ist, bleibt draußen, ebenso ein Verweis auf eine Person. Eine Zeile ohne Wert entsteht nicht. */
function _formatListenZeilenEinlesen(sektorId, z, q) {
  const def = _listenFeldDef(sektorId, z.liste);
  const roh = _formatPfadLesen(q, z.ziel);
  if (!def || !Array.isArray(roh)) return [];
  const ufs = def.unterFelder || [];
  const out = [];
  for (const o of roh.slice(0, 1000)) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
    const zeile = {};
    for (const name of Object.keys(z.zeile)) {
      if (!Object.prototype.hasOwnProperty.call(o, name)) continue;
      const w = o[name];
      if (!(typeof w === 'string' || typeof w === 'number') || String(w).trim() === '') continue;
      const uf = ufs.find((u) => u && u.id === z.zeile[name]);
      // Ein Verweis auf eine Person entsteht nie aus Text (er zeigte auf niemanden oder auf die falsche).
      if (uf && uf.typ !== 'ref' && uf.typ !== 'refMehrfach') zeile[uf.id] = _wertAusText(uf, String(w));
    }
    if (Object.keys(zeile).length) out.push(zeile);
  }
  return out;
}
