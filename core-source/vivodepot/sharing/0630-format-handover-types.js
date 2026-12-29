/* U2-ADR-465 Nachtrag (02.12.2026): `uebergabe` — ein Wert, den die Stelle vergibt, an die der Antrag geht (etwa die
   Vorgangsnummer und der Zeitpunkt eines Onlinedienstes). Das Depot erzeugt ihn nicht und fragt ihn nicht als eigene Angabe ab:
   er kommt über die Übergabe beim Erzeugen (`optionen.uebergabe = { id: wert }`), eingegeben oder eingelesen. Fehlt ein Pflichtwert,
   entsteht die Datei im Standard nicht (Grund `uebergabe-fehlt`); PDF und Link entstehen trotzdem (s. _formatExportDownload).
   Typen wie bei `antrag`, ohne ja/nein, dazu `zeitpunkt` (xs:dateTime). Nichts davon geht ins Depot. */
const FORMAT_UEBERGABE_TYPEN = Object.freeze(['text', 'datum', 'zeitpunkt', 'auswahl']);
function _formatUebergabeKopie(u) {
  if (!u || typeof u !== 'object' || Array.isArray(u)) return null;
  if (Object.keys(u).some((k) => ['id', 'beschriftung', 'typ', 'werte', 'pflicht'].indexOf(k) < 0)) return null;
  if (typeof u.id !== 'string' || !_FORMAT_ANTRAG_ID_FORM.test(u.id)) return null;
  if (typeof u.beschriftung !== 'string' || !u.beschriftung.trim() || u.beschriftung.length > _FORMAT_ANTRAG_FRAGE_HOECHSTENS) return null;
  if (FORMAT_UEBERGABE_TYPEN.indexOf(u.typ) < 0) return null;
  if ((u.typ === 'auswahl') !== (u.werte != null)) return null;
  if (u.werte != null) {
    const ok = typeof u.werte === 'object' && !Array.isArray(u.werte) && Object.keys(u.werte).length > 0
      && Object.keys(u.werte).length <= _FORMAT_WERTE_HOECHSTENS
      && Object.values(u.werte).every((b) => typeof b === 'string' && b.trim() && b.length <= _FORMAT_ANTRAG_FRAGE_HOECHSTENS);
    if (!ok) return null;
  }
  if (u.pflicht != null && typeof u.pflicht !== 'boolean') return null;
  const k = { id: u.id, beschriftung: u.beschriftung, typ: u.typ, pflicht: u.pflicht === true };
  if (u.werte != null) k.werte = Object.assign(Object.create(null), u.werte);
  return k;
}
const _FORMAT_ZEITPUNKT_FORM = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)?$/;
function formatUebergabeWertPruefen(u, w) {
  if (u.typ === 'zeitpunkt') {
    const t = typeof w === 'string' ? w.trim() : '';
    const m = _FORMAT_ZEITPUNKT_FORM.exec(t);
    if (!m) return undefined;
    return formatAntragAntwortPruefen({ typ: 'datum' }, m[1] + '-' + m[2] + '-' + m[3]) !== undefined ? t : undefined;
  }
  return formatAntragAntwortPruefen(u, w);
}
/* Die Antwort der Person in der Form des Typs, sonst `undefined`. */
function formatAntragAntwortPruefen(a, w) {
  if (a.typ === 'janein') return (typeof w === 'boolean') ? w : undefined;
  if (a.typ === 'mehrfachauswahl') {   // alle oder keine: ein Code außerhalb der Liste macht die ganze Antwort ungültig
    if (!Array.isArray(w) || !w.length || w.length > _FORMAT_WERTE_HOECHSTENS) return undefined;
    const codes = [];
    for (const c of w) { const t = typeof c === 'string' ? c.trim() : ''; if (!Object.prototype.hasOwnProperty.call(a.werte, t)) return undefined; if (codes.indexOf(t) < 0) codes.push(t); }
    return codes;
  }
  if (typeof w !== 'string') return undefined;
  const t = w.trim();
  if (a.typ === 'text') return (t && t.length <= _FORMAT_ANTRAG_TEXT_HOECHSTENS) ? t : undefined;
  if (a.typ === 'datum') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    if (!m) return undefined;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return (d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]) ? t : undefined;
  }
  return Object.prototype.hasOwnProperty.call(a.werte, t) ? t : undefined;   // auswahl: der Code, nicht die Beschriftung
}
/* xs:base64Binary (XML Schema 1.1 Teil 2, 3.3.17), ohne Leerraum: Vierergruppen, am Ende höchstens zwei „=“ mit den dort
   erlaubten Zeichen davor. Gilt für den Inhalt, den der Kern schreibt — eine eigene Regel, nicht das Urteil des Validators
   (xs:anyType nimmt alles an). */
const _FORMAT_BASE64_FORM = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}[AEIMQUYcgkosw048]=|[A-Za-z0-9+/][AQgw]==)?$/;
// Ein Pfad liest Daten; er läuft die Prototypenkette NICHT hoch.
const _FORMAT_PFAD_VERBOTEN = Object.freeze(['__proto__', 'constructor', 'prototype']);

/* U2-ADR-465 Nachtrag (16.10.2026): ein Pfad darf auch eine LISTE von Pfadstufen sein. FIM-Schlüssel tragen selbst einen
   Punkt („G99000002V1.0“); als Punkt-String wäre der Pfad mehrdeutig. Jede Stufe ist fremde Eingabe und wird geprüft wie
   ein Teilstück des Strings (dazu: kein bloßer Leerraum, höchstens _FORMAT_PFAD_STUFEN_HOECHSTENS Stufen); eine Stufe mit
   Punkt gibt es nur hier, der String trennt weiter an jedem Punkt. Zurück kommt eine Kopie, nie die Liste des Moduls. */
const _FORMAT_PFAD_STUFEN_HOECHSTENS = 64;
function _formatPfadTeile(pfad) {
  if (Array.isArray(pfad)) {
    if (!pfad.length || pfad.length > _FORMAT_PFAD_STUFEN_HOECHSTENS) return null;
    for (const t of pfad) { if (typeof t !== 'string' || !t.trim() || _FORMAT_PFAD_VERBOTEN.indexOf(t) >= 0) return null; }
    return pfad.slice();
  }
  if (typeof pfad !== 'string' || !pfad.trim()) return null;
  const teile = pfad.split('.');
  for (const t of teile) { if (!t || _FORMAT_PFAD_VERBOTEN.indexOf(t) >= 0) return null; }
  return teile;
}
/* Nachtrag 02.12.2026 (K10): eine Stufe `name[n]` meint die n-te Wiederholung des Elements (1 bis 99), `name[*]` jede. Damit
   stehen mehrere Felder als gleichnamige Geschwister (Telefon und E-Mail) und eine Liste von Werten als wiederholtes Element. */
/* Nachtrag 02.12.2026 (benannte Wiederholungsgruppen): `name[*g]` (g: bis 8 Kleinbuchstaben oder Ziffern) ist eine eigene Gruppe von
   Wiederholungen desselben Elements. Zwei Listen an `name[*a]` und `name[*b]` überschreiben einander nicht; in der Datei stehen die
   Gruppen hintereinander, in der Folge ihres ersten Auftretens in der Zuordnung. Feste Werte und `wenn` binden an ihre Gruppe. */
const _FORMAT_STUFE_INDEX = /^(.+)\[(\*[a-z0-9]{0,8}|[1-9][0-9]?)\]$/;
const _FORMAT_GRUPPE_TRENNER = '\u0001';   // nur während des Baus: `name[*g]` heißt innen `name\u0001g[*]`
function _formatStufe(t) {
  const m = _FORMAT_STUFE_INDEX.exec(t);
  if (!m) return { name: t, index: null, gruppe: '' };
  return m[2][0] === '*' ? { name: m[1], index: '*', gruppe: m[2].slice(1) } : { name: m[1], index: Number(m[2]), gruppe: '' };
}
// Die Gruppen der `[*]`-Stufen eines Pfades ('' für das schlichte `[*]`).
function _formatSternGruppen(pfad) { return (_formatPfadTeile(pfad) || []).map(_formatStufe).filter((s) => s.index === '*').map((s) => s.name + '[*' + s.gruppe + ']'); }
// Der Pfad mit der inneren Form der benannten Gruppen (als Stufenliste); ohne Gruppe unverändert.
function _formatGruppeInnenPfad(pfad) {
  const t = _formatPfadTeile(pfad);
  if (!t || !t.some((x) => _formatStufe(x).gruppe)) return pfad;
  return t.map((x) => { const s = _formatStufe(x); return s.gruppe ? s.name + _FORMAT_GRUPPE_TRENNER + s.gruppe + '[*]' : x; });
}
function _formatGruppeInnen(z) {
  const ziel = _formatGruppeInnenPfad(z.ziel), pw = z.wenn ? _formatGruppeInnenPfad(z.wenn.pfad) : null;
  if (ziel === z.ziel && (!z.wenn || pw === z.wenn.pfad)) return z;
  const k = Object.assign({}, z, { ziel });
  if (z.wenn) k.wenn = Object.assign({}, z.wenn, { pfad: pw });
  return k;
}
// Nach dem Bau: die Gruppen eines Elements zu einer Folge, an der Stelle der ersten (Schlüsselfolge = Elementfolge).
function _formatGruppenZusammenfuehren(baum) {
  if (!baum || typeof baum !== 'object') return;
  if (Array.isArray(baum)) { for (const e of baum) _formatGruppenZusammenfuehren(e); return; }
  const schluessel = Object.keys(baum);
  for (const s of schluessel) _formatGruppenZusammenfuehren(baum[s]);
  if (!schluessel.some((s) => s.indexOf(_FORMAT_GRUPPE_TRENNER) >= 0)) return;
  const basis = (s) => s.split(_FORMAT_GRUPPE_TRENNER)[0];
  const neu = [];
  for (const s of schluessel) {
    const b = basis(s);
    if (neu.some((e) => e[0] === b)) continue;
    const folge = [];
    for (const t of schluessel) if (basis(t) === b) { const v = baum[t]; if (Array.isArray(v)) folge.push(...v); else if (v !== undefined) folge.push(v); }
    neu.push([b, folge.length === 1 ? folge[0] : folge]);
  }
  for (const s of schluessel) delete baum[s];
  for (const [b, v] of neu) baum[b] = v;
}
