'use strict';
/* What the probes for the ways out share: the earlier states of the core, planted by their anchor, and a depot with one row per list and detail of the
   catalogue. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('../load-kern.js');
const { ohneZufallsKennungen } = require('../ohne-zufallskennungen.js');

const REPO = path.join(__dirname, '..', '..');
const HTML = path.join(REPO, 'vivodepot.html');
const PW = 'ausgabe-unterfelder-pw-2026';
const OPS = 'health.operationsProcedures';
const KONTEN = 'finance.accounts';
const IBAN = 'DE02120300000000202051';

/* ── Der alte Zustand, gepflanzt: je Befund ein Anker, der genau einmal steht ── */
const PFLANZEN = {
  // Die Feldfreigabe trägt die Unterfelder nicht.
  feldfreigabe: ['function feldFreigabeTraegtUnterfelder(fdef, sektorId, quelle) {\n', (a) => a + '  return false;\n'],
  // Die Übersicht nennt die zurückbleibenden Unterfelder nicht.
  uebersicht: ['function _unterfelderZurueckVermerken(eintrag, unterfelder, listenDef) {\n', (a) => a + '  return;\n'],
  // Der Datensatz filtert keine Unterfelder (der Zustand vor DATENSATZ-ROH): die IBAN ginge an die Stelle.
  datensatzFilter: ['      if (!inklSensibel && unterfeldAusgabeSensibel(sektorId, fdef.id, zeile, uf, feldFreigabe)) continue;\n', () => ''],
  // IPS liest die Liste roh.
  ips: ['carries = feldFreigabeTraegtUnterfelder(def, area), entered = _withoutEmptiedEntries(def, raw[field], area, sensitive, carries);\n' +
    '    if (entered !== raw[field] && !entered.length) return [field, { withheld: true, none }];   // nothing left: as a field that stays back as a whole\n' +
    '    const value = _rohFuerAusgabe(def, entered, area, sensitive, carries);\n',
  () => 'carries = feldFreigabeTraegtUnterfelder(def, area), entered = raw[field];\n    const value = entered;\n'],
  // Eine Zeile, von der nichts übrig ist, bleibt als leere Zeile stehen.
  leereZeile: ['function _withoutEmptiedEntries(def, rows, area, sensitive, released) {\n', (a) => a + '  return rows;\n'],
  // Nur Bereichs-PDF und Situationsblatt zeigen die Bezeichnung mit leerem Inhalt.
  leereZeilePdf: ['    const entries = _withoutEmptiedEntries(f, roh, s.id, inklSensibel, opt.feldFreigabe);\n', () => '    const entries = roh;\n'],
  leereZeileBlatt: ['        const entries = _withoutEmptiedEntries(qF, roh, eintrag.quelle, false, feldFreigabe);\n', () => '        const entries = roh;\n'],
  // Die Übersicht vor dem Senden führt eine Liste, von der nichts übrig ist, unter dem, was mitgeht.
  leereZeileUebersicht: ['nothingLeft = entries !== roh && !entries.length;\n', () => 'nothingLeft = false;\n'],
  // Kreis-Datei und Angehörigen-Sicht behalten eine Zeile, von der nur die Kennung übrig ist.
  leereZeileKreis: ['function _withoutEmptiedParts(subset, source) {\n', (a) => a + '  return subset;\n'],
  // Gestrichen wird vor dem Nachziehen der Verweise: ein Verweis holt die Zeile zurück.
  leereZeileVorVerweis: ['  verweisZieleNachziehen(subset, quelle, ausgenommen, registerKopie, instrumentKopie);\n',
    (a) => '  _withoutEmptiedParts(subset, quelle);\n  opt = Object.assign({}, opt, { allRows: true });\n' + a],
  // Das Angebot im Kreis-Dialog misst am gekürzten Ausschnitt.
  leereZeileAngebot: ['  const mit = empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true, allRows: true });\n',
    () => '  const mit = empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true });\n'],
  // Ohne Angabe liefert der Zuschnitt jede Zeile; ein neuer Aufrufer gäbe die leere hinaus.
  leereZeileOhneAngabe: ['  if (!istWeit && !(opt && opt.allRows)) _withoutEmptiedParts(subset, quelle);', () => '  if (!istWeit && opt && opt.allRows === false) _withoutEmptiedParts(subset, quelle);'],
  // Bei Personen zählen nur die Felder des Formulars, nicht jede gespeicherte Angabe.
  leereZeilePersonFormular: ['named = left(undefined, people,', () => 'named = left(MENSCHEN_REGISTER_FELD.unterFelder, people,'],
  // Die Frage, ob es einen Eintrag gibt, beantwortet auch ein Eintrag, dessen Angaben alle zurückbleiben.
  fimVorhanden: ['return _entryGoesOut(feld, roh, sektorId, sensitive) ? z.code : undefined;', () => 'return (Array.isArray(roh) && roh.length) ? z.code : undefined;'],
  // Das Situationsblatt liest Listen ohne Unterfeld-Prüfung.
  situation: ['        const entries = _withoutEmptiedEntries(qF, roh, eintrag.quelle, false, feldFreigabe);\n' +
    '        if (entries !== roh && !entries.length) continue;   // nothing left of any entry: as a field that stays back as a whole\n' +
    "        zeilen.push({ label: (qF && qF.label) || eintrag.feld, wert: _wertTextMenschlich(qF || { typ: 'text' }, entries, { sektorId: eintrag.quelle, feldFreigabe }), quelle:",
  () => "        zeilen.push({ label: (qF && qF.label) || eintrag.feld, wert: _wertTextMenschlich(qF || { typ: 'text' }, roh), quelle:"],
  // Das Situationsblatt gibt jedes Listenfeld als freigegeben aus (der Zustand vor SITUATIONSBLATT-IBAN-OHNE-FREIGABE).
  // Die Rücknahme gilt weder auf der Notfallkarte noch im Angehörigen-Cache noch in den Kreis-Blättern (vor RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE).
  ruecknahmeBlaetter: ['function angabeZurueckgenommen(sektorId, feldId, quelle) {\n', (a) => a + '  return false;\n'],
  situationVorgabe: ['        const feldFreigabe = feldFreigabeTraegtUnterfelder(qF, eintrag.quelle);\n', () => '        const feldFreigabe = true;\n'],
  // Teil C, Kreis-Zuschnitt: der Sensibel-Filter der engen Bausteine prüft jedes Unterfeld ohne die Freigabe des Felds.
  kreisFilter: ['unterfeldAusgabeSensibel(sek, feldId, zeile, u, feldFreigabe, quelle) && !ufFrei(u)))', () => 'unterfeldIstSensibel(sek, feldId, zeile, u, quelle) && !ufFrei(u)))'],
  // Teil C, Kreis-Zuschnitt: die Dialoge vor dem Senden nennen nicht, was zurückbleibt.
  kreisUebersicht: ['function _kreisUnterfelderZurueckHTML(kreis) {\n', (x) => x + "  return '';\n"],
  // Der Kasten „Nicht mitgeschickt“ nennt ein Unterfeld ohne seine Liste („Jahr“ statt „Operationen: Jahr“).
  unterfeldOhneListe: ['function unterfelderMitListeName(listenDef, ufs) {\n', (x) => x + "  return ufs.map(feldAusgabeBeschriftung).join(', ');\n"],
  // Die Liste steht vor jedem Unterfeld einzeln („Liste: A, Liste: B“), statt einmal für alle.
  listeJeUnterfeld: ['function unterfelderMitListeName(listenDef, ufs) {\n', (x) => x + "  return ufs.map((uf) => feldAusgabeBeschriftung(listenDef) + ': ' + feldAusgabeBeschriftung(uf)).join(', ');\n"],
  // Der Kreis-Zuschnitt liest die Freigaben des Kreises nicht (der Zustand vor dem 14.11.2026).
  // Der Anker trägt den Filter-Zweig (`alleFreigeben`): seit dem Feld-Umzug liest auch der Kasten der zurückgehaltenen Dateien die Freigaben (30.11.2026).
  kreisFreigabeUngelesen: ['(opt && opt.alleFreigeben) ? true : new Set((kreis && Array.isArray(kreis.freigaben)) ? kreis.freigaben : [])', () => '(opt && opt.alleFreigeben) ? true : new Set()'],
  // Das Angebot im Kreis-Dialog kennt nur ganze Felder, keine Unterfelder einer Liste, die mitgeht.
  angebotOhneUnterfelder: ['        if (fehlt) raus.push(', () => '        if (false) raus.push('],
};
function gepflanzt(art) {
  const original = fs.readFileSync(HTML, 'utf8');
  const [anker, ersatz] = PFLANZEN[art];
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: der Anker steht genau einmal: ' + anker);
  return original.replace(anker, ersatz(anker));
}
function gepflanzterKern(art) {
  const tmp = path.join(os.tmpdir(), 'ausgabe-unterfelder-probe-' + art + '-' + process.pid + '.html');
  fs.writeFileSync(tmp, gepflanzt(art));
  try { return ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
}

/* ── Ein minimales eigenes Depot ── */
function anfrage(kennungen) {
  return { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Beispielklinik', zweck: 'Aufnahme', grundlage: 'Einwilligung',
    vorgang: 'AU-2026-1', gueltigBis: '2099-12-31',
    felder: kennungen.map((kennung) => ({ kennung, zweck: 'Aufnahme', pflicht: true })), antwort: { art: 'einmalpasswort' } };
}
function anlassIds(V) {
  const ids = new Set();
  for (const s of (V.angehoerigenSituationenAlle ? V.angehoerigenSituationenAlle() : [])) if (s && s.id) ids.add(s.id);
  for (const s of (V.SITUATIONEN || [])) if (s && s.id) ids.add(s.id);
  return [...ids];
}
function uebersicht(V, kennungen) {
  const modell = V.exportUebersichtModell(null, null, kennungen);
  let gesehen = null;
  const echt = V.ui.modal;
  V.ui.modal = (o) => { gesehen = o; return () => {}; };
  try { V.flowExportUebersicht({ kennungen, titel: 'Probe', aufFortfahren: () => {} }); } finally { V.ui.modal = echt; }
  return { modell, html: gesehen.koerperHTML, gesehen };
}

async function minimal(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'Blinddarm-Entfernung', year: '1987' });
  V.listenEintragHinzufuegen('finance', 'accounts', { accountType: 'Girokonto', iban: IBAN });
  return V;
}

/* ── Die Klasse: jedes Listenfeld jedes Bereichs mit geschützten Unterfeldern, aus dem Katalog erhoben ── */
function wertFuer(V, uf, ref, marke) {
  switch (uf.typ) {
    case 'text': case 'textarea': return marke;
    case 'datum': return '2001-02-03';
    case 'auswahl': return uf.optionen[0].wert;
    case 'mehrfachauswahl': return [uf.optionen[0].wert];
    case 'ref': return { ref };
    case 'refMehrfach': return [{ ref }];
    default: throw new Error('Unterfeld-Typ ohne Probewert: ' + uf.typ + ' (' + uf.id + ')');
  }
}
const marke = (feld, uf) => 'MK_' + feld + '_' + uf + '_E';
function zeileFuer(fdef, ziel, ref) {
  const byId = new Map(fdef.unterFelder.map((u) => [u.id, u]));
  const zeile = {};
  const erfuellen = (u, tiefe) => {
    if (!u || tiefe > 6) return;
    const sw = u.sichtbarWenn;
    if (sw && typeof sw.feld === 'string' && typeof sw.minAnzahl === 'number') {
      zeile[sw.feld] = Array.from({ length: sw.minAnzahl }, () => ({ ref }));   // „mindestens n Personen“
      erfuellen(byId.get(sw.feld), tiefe + 1);
    } else if (sw && typeof sw.feld === 'string') {
      zeile[sw.feld] = Array.isArray(sw.wert) ? sw.wert[0] : sw.wert;
      erfuellen(byId.get(sw.feld), tiefe + 1);
    }
    const vw = u.verborgenWenn;
    if (vw && typeof vw.feld === 'string') {
      const c = byId.get(vw.feld);
      const verboten = [].concat(vw.wert);
      const o = ((c && c.optionen) || []).find((x) => !verboten.includes(x.wert));
      if (o) zeile[vw.feld] = o.wert;
      erfuellen(c, tiefe + 1);
    }
  };
  erfuellen(ziel, 0);
  return zeile;
}
function katalogListen(V, alle) {
  const raus = [];
  for (const s of V.bereicheAlle()) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) {
    if (f.typ !== 'liste' || !(f.unterFelder || []).length) continue;
    if (alle || f.unterFelder.some((u) => u.sensibel)) raus.push({ sek: s.id, fdef: f, kennung: V.kennungAusSelektor(s.id, f.id) });
  }
  return raus;
}
function allesFreigeben(V, listen) {
  for (const l of listen) {
    V.sensibelFeldSetzen(l.sek, l.fdef.id, false);   // wie der Dialog; trägt nur beim geschützten Feld (s. Kopf)
    if (l.fdef.sensibel === true) continue;
    for (const z of (V.getData().sektoren[l.sek] || {})[l.fdef.id] || []) {
      const art = (typeof z.instrument === 'string' && z.instrument) || '*';
      for (const uf of l.fdef.unterFelder.filter((u) => u.sensibel)) V.sensibelFeldSetzen(l.sek, V.LISTEN_UNTERFELD_PRAEFIX + l.fdef.id + ':' + art + ':' + uf.id, false);
    }
  }
}

/* ── Eine Zeile, von der nach der Rücknahme nichts übrig ist: Ihre Anwesenheit und die Zahl der Zeilen verrieten sie. Sie fehlt im Datensatz und im
   IPS; bleibt keine Zeile, gilt die Liste wie ein ganz zurückgenommenes Feld. Kreis-Datei und Angehörigen-Sicht stehen in empty-rows-record-and-circle.test.js. ── */
const glatt = (x) => ohneZufallsKennungen(JSON.stringify(x)).replace(/\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})/g, '<zeit>');
function unterfelderMarkieren(V, l, ids, an) {
  const arten = new Set(['*']);
  for (const z of (V.getData().sektoren[l.sek] || {})[l.fdef.id] || []) if (typeof z.instrument === 'string' && z.instrument) arten.add(z.instrument);
  for (const art of arten) for (const id of ids) V.sensibelFeldSetzen(l.sek, V.LISTEN_UNTERFELD_PRAEFIX + l.fdef.id + ':' + art + ':' + id, an);
}
async function leereZeilenLauf(kern) {
  const anders = [];
  let listen = 0;
  for (const { kennung } of katalogListen(kern(), true)) {
    const V = kern();
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Gertrud Beispiel');
    const ref = V.personHinzufuegen({ name: 'Anna Beispiel', beziehung: 'kind' }), l = katalogListen(V, true).find((x) => x.kennung === kennung);
    for (const uf of l.fdef.unterFelder) {
      if (uf.typ === 'hinweis') continue;
      const zeile = zeileFuer(l.fdef, uf, ref);
      zeile[uf.id] = wertFuer(V, uf, ref, marke(l.fdef.id, uf.id));
      if (V.feldSichtbar(uf, zeile)) V.listenEintragHinzufuegen(l.sek, l.fdef.id, zeile);
    }
    const wege = () => ({ Datensatz: glatt(V.zusammenstellungDatensatz([kennung], { id: 'z', titel: '' }, {})), Antwort: glatt(V.anfrageAntwortDatensatz(anfrage([kennung]))),
      IPS: glatt(V.fhirIpsBundle(new Date('2026-10-19T00:00:00Z'), { sensibel: false })),
      // Der Fuß des PDF zählt zurückgehaltene Angaben, einzelne und ganze Felder verschieden; hier zählt, was auf dem Blatt steht.
      Bereich: glatt(V.bereichVollModell(l.sek, {})).replace(/"nichtAngeboten":\d+/g, ''), Blatt: glatt(blaetter.map((id) => V.situationModell(id))),
      Übersicht: glatt(V.exportUebersichtModell(null, null, [kennung]).enthalten.map((e) => e.feld)) });
    const blaetter = [...new Set([...(V.SITUATIONEN || []).map((s) => s.id), ...Object.keys(V.SITUATION_BY_ID || {})])];
    const alle = l.fdef.unterFelder.map((u) => u.id);
    V.sensibelFeldSetzen(l.sek, l.fdef.id, false);
    unterfelderMarkieren(V, l, alle, true);
    const zeilenweise = wege();
    unterfelderMarkieren(V, l, alle, false);
    V.sensibelFeldSetzen(l.sek, l.fdef.id, true);
    const ganz = wege();
    listen++;
    for (const w of Object.keys(ganz)) if (zeilenweise[w] !== ganz[w]) anders.push(kennung + ': ' + w);
  }
  return { anders, listen };
}

/* DER WÄCHTER „Rücknahme am Unterfeld gilt in jedem Ausgabeweg“ — eine Klasse, keine Liste. Die Auswege werden aus den
   Verzeichnissen des Kerns erhoben, nicht aufgezählt: jedes Format in EXPORT_FORMATE, jedes Situationsblatt, jeder Anlass
   (Datensatz und QR), jeder Bereich (PDF, DOCX), der Gesamt-Auszug, der Voll-Export, jeder Empfänger-Baustein, für den der Kern
   seinen Sensibel-Filter gelten lässt (`empfaengerSensibelFilterGilt`). Ein neuer Eintrag in einem dieser Verzeichnisse, der
   Unterfelder ohne `unterfeldAusgabeSensibel`/`_rohFuerAusgabe` ausgibt, trägt die zurückgenommene Marke hinaus und macht ihn rot.
   Seit RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE (20.10.2026) auch der Angehörigen-Cache, die Notfallkarte mit ihrem QR und die
   Blätter des Kreises ohne Sensibel-Filter (VERTRAUENSGRENZE in withdrawn-details-sheet-and-emergency-card.test.js): sie prüfen das Flag der Definition nicht (U2-ADR-128/
   U2-ADR-435, die Aufnahme ins Blatt ist die Vertrauensgrenze), die Rücknahme der Person aber gilt dort.
   Nicht darunter, mit Grund im Kern: `anfrageAbgleich` (fragt mit `sensibel: true` — die Bestandsaufnahme der Person, geht
   nicht hinaus) und der weite Baustein des Kreises (U2-ADR-156 §3: weit heisst weit). */
async function alleAuswegeText(V, ids) {
  const fam = { datensatz: '', formate: '', situationen: '', bereiche: '', vollExport: '', kreis: '', angehoerige: '', notfall: '', kreisBlaetter: '' };
  const kennungen = katalogListen(V, true).map((l) => l.kennung);
  fam.datensatz += JSON.stringify(V.zusammenstellungDatensatz(kennungen, { id: 'z', titel: '' }, {}));
  fam.datensatz += JSON.stringify(V.anfrageAntwortDatensatz(anfrage(kennungen)));
  for (const id of ids) { const ds = V.anlassDatensatz(id, {}); if (ds) fam.datensatz += JSON.stringify(ds) + JSON.stringify(V.anlassQrTeile(ds)); }
  for (const f of V.formatListe('export')) {
    let o = f.baue({ sensibel: false, jetzt: new Date('2026-10-19T00:00:00Z') });
    if (o && typeof o.then === 'function') o = await o;
    fam.formate += JSON.stringify(o) || '';
  }
  const blaetter = new Set([...(V.SITUATIONEN || []).map((s) => s.id), ...Object.keys(V.SITUATION_BY_ID || {})]);
  for (const id of blaetter) fam.situationen += JSON.stringify(V.situationModell(id));
  for (const b of V.bereicheAlle()) fam.bereiche += JSON.stringify(V.bereichVollModell(b.id, {})) + JSON.stringify(V.docxBereichModell(b.id, {}));
  fam.bereiche += JSON.stringify(V.vollDepotModell({}));
  fam.vollExport = JSON.stringify(V.vollExportJSON({ sensibel: false }));
  const bausteine = V.empfaengerBausteineAlle().filter((b) => V.empfaengerSensibelFilterGilt(b)).map((b) => b.id);
  assert.ok(bausteine.length > 0);
  fam.kreis = JSON.stringify(kreisOhneDefinitionen(V, V.empfaengerZuschnittModell({ id: 'k', name: 'Probe', bausteine, ausnahmen: [] }, V.getData())));
  fam.angehoerige = JSON.stringify(V.angehoerigenCacheModell());
  fam.notfall = JSON.stringify(V.cardModel()) + V.cardContactsQrText() + ohneZufallsKennungen(V.cardRecord(V.cardModel())) + ohneZufallsKennungen(V.notfallIpsBundle(new Date('2026-10-19T00:00:00Z')));
  const kreisBlaetter = V.empfaengerBausteineAlle().filter((b) => !b.weit && !V.empfaengerSensibelFilterGilt(b)).map((b) => b.id);
  assert.ok(kreisBlaetter.length > 0, 'Blätter des Kreises ohne Sensibel-Filter erhoben');
  fam.kreisBlaetter = JSON.stringify(kreisOhneDefinitionen(V, V.empfaengerZuschnittModell({ id: 'kb', name: 'Probe', bausteine: kreisBlaetter, ausnahmen: [] }, V.getData())));
  return fam;
}
/* Der Kreis-Ausschnitt trägt seit dem Pro-Ausschnitt (19.10.2026) die DEFINITIONEN seiner Bereiche (`abWerkMitschrift.bereich`). Darin steht
   jede Option mit Wert und Beschriftung — eine Auswahl-Marke träfe die Definition, nicht die Angabe, und der Wächter schlüge an, auch wenn
   die Angabe nicht hinausgeht (gemessen 20.10.2026: 18 Funde, alle Art „auswahl“, alle Familie kreis). Gesucht wird darum OHNE die
   Definitionen; damit dort nichts anderes hinausgeht, gilt vorher: das Fach trägt nur `bereich`, und jede Definition steht wörtlich so in
   der Mitschrift der Datei — eine Angabe der Person kann darin nicht stehen. */
function kreisOhneDefinitionen(V, subset) {
  const ms = subset && subset.abWerkMitschrift;
  if (ms === undefined) return subset;
  assert.deepEqual(Object.keys(ms), ['bereich'], 'Kreis-Ausschnitt: die Mitschrift trägt nur Bereichsdefinitionen');
  const quelle = ((V.getData().abWerkMitschrift || {}).bereich || []).flatMap((m) => Object.entries((m && m.bereiche) || {}));
  for (const m of ms.bereich) for (const [id, def] of Object.entries(m.bereiche || {})) {
    assert.ok(quelle.some(([qid, q]) => qid === id && JSON.stringify(q) === JSON.stringify(def)), 'Kreis-Ausschnitt: die Definition von ' + id + ' steht wörtlich in der Mitschrift der Datei');
  }
  const ohne = Object.assign({}, subset);
  delete ohne.abWerkMitschrift;
  return ohne;
}

/* Marken in JEDER Unterfeld-Art, nach der Felddefinition (der Fall VD-SEC-026 war ein Jahr):
   · Text: eine eindeutige Zeichenkette; ein Jahres-Unterfeld (Kennung mit year/jahr) ein eindeutiges Jahr ab 1913
   · Datum: ein eindeutiges Datum im Jahr 1907 (gesucht als 1907-MM-TT und TT.MM.1907)
   · Auswahl / Mehrfachauswahl: eine Option, deren Wert und Beschriftung im ganzen Katalog nur einmal vorkommen
   · Verweis (ref / refMehrfach): eine eigene Person mit eindeutigem Namen
   · Hinweis: trägt keinen Wert. Eine Auswahl ohne eindeutige Option ist nicht markierbar und wird gezählt, nicht verschwiegen.
   Was in einer Familie von Auswegen schon OHNE die Probezeilen steht (Grundlinie: dasselbe Depot ohne Zeilen), zählt dort nicht. */
function optionenHaeufigkeit(V) {
  const h = new Map();
  const zaehle = (o) => { for (const k of [o.wert, o.label]) if (typeof k === 'string') h.set(k, (h.get(k) || 0) + 1); };
  const durch = (f) => { for (const o of (f.optionen || [])) zaehle(o); for (const u of (f.unterFelder || [])) durch(u); };
  for (const s of V.bereicheAlle()) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) durch(f);
  return h;
}
function markenPlan(V, listen) {
  const h = optionenHaeufigkeit(V);
  /* Ein Optionswert, der zugleich eine Feldkennung ist, taugt nicht als Marke: er steht als Schlüssel in jeder Zeile, die dieses Feld
     trägt („person“ seit der Organspende-Option, 30.11.2026, Schlüssel `person` in childrenAndDependants) — die Suche fände den Schlüssel. */
  const kennungen = new Set(listen.flatMap((l) => [l.fdef.id, ...l.fdef.unterFelder.map((u) => u.id)]));
  const plan = [], unmarkierbar = [];
  let jahr = 1913, tag = 0, person = 0;
  for (const l of listen) {
    for (const uf of l.fdef.unterFelder) {
      const ziel = { l, uf };
      if (uf.typ === 'text' || uf.typ === 'textarea') {
        if (/year|jahr/i.test(uf.id)) { ziel.wert = String(jahr++); ziel.suche = [new RegExp('(?<![\\w-])' + ziel.wert + '(?![\\w-])')]; ziel.art = 'jahr'; }
        else { ziel.wert = marke(l.fdef.id, uf.id); ziel.suche = [ziel.wert]; ziel.art = 'text'; }
      } else if (uf.typ === 'datum') {
        const d = new Date(Date.UTC(1907, 0, 1 + tag++));
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0'), tt = String(d.getUTCDate()).padStart(2, '0');
        ziel.wert = '1907-' + mm + '-' + tt; ziel.suche = [ziel.wert, tt + '.' + mm + '.1907']; ziel.art = 'datum';
      } else if (uf.typ === 'auswahl' || uf.typ === 'mehrfachauswahl') {
        const o = (uf.optionen || []).filter((x) => typeof x.wert === 'string' && x.wert.length >= 4 && h.get(x.wert) === 1 && !kennungen.has(x.wert) && typeof x.label === 'string' && h.get(x.label) === 1)
          .sort((a, b) => b.label.length - a.label.length)[0];
        if (!o) { unmarkierbar.push(l.kennung + '/' + uf.id); continue; }
        ziel.wert = uf.typ === 'auswahl' ? o.wert : [o.wert]; ziel.suche = ['"' + o.wert + '"', o.label]; ziel.art = 'auswahl';
      } else if (uf.typ === 'ref' || uf.typ === 'refMehrfach') {
        const name = 'Refperson' + String.fromCharCode(65 + Math.floor(person / 26)) + String.fromCharCode(65 + (person % 26));
        person++;
        ziel.person = name; ziel.suche = [name]; ziel.art = 'verweis';
      } else if (uf.typ === 'hinweis') continue;
      else { unmarkierbar.push(l.kennung + '/' + uf.id + ' (' + uf.typ + ')'); continue; }
      plan.push(ziel);
    }
  }
  return { plan, unmarkierbar };
}
const traegt = (text, ziel) => ziel.suche.some((x) => (typeof x === 'string' ? text.includes(x) : x.test(text)));
async function markenDepot(V, plan, mitZeilen) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  // Die Personenliste steht im PDF und im Datensatz (22.12.2026). Hier zählt nur der Name am Verweis; die Person ist im Register darum abgewählt.
  for (const z of plan) if (z.person) {
    z.ref = V.personHinzufuegen({ name: z.person, beziehung: 'kind' });
    V.sensibelFeldSetzen('people', 'person:' + z.ref, true);
  }
  const hilfe = V.personHinzufuegen({ name: 'Hilfsperson Beispiel', beziehung: 'kind' });
  if (!mitZeilen) return;
  const unerreicht = [];
  const wertVon = (z) => (z.person ? (z.uf.typ === 'ref' ? { ref: z.ref } : [{ ref: z.ref }]) : z.wert);
  // Eine Zeile je Ziel; dazu jede weitere Marke derselben Liste, deren Unterfeld kein Tor einer Bedingung ist — so stehen
  // Angaben, die nur gemeinsam hinausgehen (Eingriff und Jahr einer Operation), auch gemeinsam in der Zeile.
  const torIds = (fdef) => new Set(fdef.unterFelder.flatMap((u) => [u.sichtbarWenn, u.verborgenWenn]).filter((b) => b && typeof b.feld === 'string').map((b) => b.feld));
  for (const z of plan) {
    const zeile = zeileFuer(z.l.fdef, z.uf, hilfe);
    const tore = torIds(z.l.fdef);
    for (const w of plan) if (w.l === z.l && w !== z && !tore.has(w.uf.id) && zeile[w.uf.id] === undefined) zeile[w.uf.id] = wertVon(w);
    zeile[z.uf.id] = wertVon(z);
    if (!V.feldSichtbar(z.uf, zeile)) { unerreicht.push(z.l.kennung + '/' + z.uf.id); continue; }
    V.listenEintragHinzufuegen(z.l.sek, z.l.fdef.id, zeile);
  }
  assert.deepEqual(unerreicht, [], 'jedes markierte Unterfeld ist in einer Probezeile sichtbar');
}
async function waechterLauf(kern) {
  const listen0 = katalogListen(kern(), true);
  const { plan, unmarkierbar } = markenPlan(kern(), listen0);
  const G = kern();
  await markenDepot(G, plan, false);
  const grund = await alleAuswegeText(G, anlassIds(G));
  const V = kern();
  const listen = katalogListen(V, true);
  await markenDepot(V, plan, true);
  allesFreigeben(V, listen);
  const ids = anlassIds(V);
  const zaehlt = (fam, z) => !traegt(grund[fam], z);
  const vorher = await alleAuswegeText(V, ids);
  for (const [fam, text] of Object.entries(vorher)) assert.ok(plan.some((z) => zaehlt(fam, z) && traegt(text, z)), fam + ': Positivkontrolle');
  for (const art of new Set(plan.map((z) => z.art))) {
    assert.ok(plan.some((z) => z.art === art && Object.entries(vorher).some(([fam, text]) => zaehlt(fam, z) && traegt(text, z))), art + ': Positivkontrolle der Unterfeld-Art');
  }
  for (const z of plan) {
    for (const zeile of (V.getData().sektoren[z.l.sek] || {})[z.l.fdef.id] || []) {
      const art = (typeof zeile.instrument === 'string' && zeile.instrument) || '*';
      V.sensibelFeldSetzen(z.l.sek, V.LISTEN_UNTERFELD_PRAEFIX + z.l.fdef.id + ':' + art + ':' + z.uf.id, true);
    }
  }
  const nachher = await alleAuswegeText(V, ids);
  const raus = [];
  for (const [fam, text] of Object.entries(nachher)) for (const z of plan) if (zaehlt(fam, z) && traegt(text, z)) raus.push(fam + ': ' + z.l.kennung + '/' + z.uf.id + ' (' + z.art + ')');
  return { raus, plan, unmarkierbar };
}

module.exports = {
  REPO, HTML, PW, OPS, KONTEN, IBAN, gepflanzt, gepflanzterKern, anfrage, anlassIds, uebersicht, minimal, wertFuer, marke, zeileFuer, katalogListen,
  allesFreigeben, unterfelderMarkieren, leereZeilenLauf, alleAuswegeText, kreisOhneDefinitionen, markenPlan, traegt, markenDepot, waechterLauf,
};
