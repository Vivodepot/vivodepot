
function _bereichsModuleAusDepotAnmeldenLesen(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const eigene = _depotModuleWirksamLesen((ziel && Array.isArray(ziel.bereichsModule)) ? ziel.bereichsModule : []);   // LESE-APP-MODULE-OHNE-WAHL
  /* Depot-eigene Module zuerst, die Mitschrift danach: der `gesehen`-Riegel weiter unten
     laesst die erste ID gewinnen — dieselbe Rangfolge wie im Kern. */
  const liste = eigene.concat(_mitschriftBereichsQuellenLesen(ziel));
  const ausDatei = liste.slice();
  for (const m of _bekannteBereichsQuellenLesen(ziel, liste)) liste.push(m);   // dritte Quelle (20.10.2026)
  _BEREICH_ERGAENZT_LESEN = Object.create(null); _FELDER_UNGEPRUEFT_LESEN = new Set(); _BEREICHE_GEPRUEFT_LESEN = new Set();
  const registry = [];
  const gesehen = Object.create(null);
  BEREICHS_MODUL_VERWORFEN_LESEN.length = 0;
  let n = 0;
  for (const m of liste) {
    const geprueft = bereichsModulPruefenLesen(m);
    if (!geprueft.gueltig) {
      BEREICHS_MODUL_VERWORFEN_LESEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
      // Wörtlicher Spiegel des Kerns (U2-ADR-186, dort am 09.09.2026 nachgezogen): auch bei
      // einem verworfenen GANZEN Modul reisen die EINZELNEN Verwurfsgründe je Bereichs-ID mit
      // — sonst zeigt die Diagnose nur „leer", nie WARUM (der Golden-Master-Fund vom 19.09.2026
      // wäre an dieser Stelle unsichtbar geblieben, hätte man sie einzeln nachgesehen).
      for (const v of (geprueft.verworfene || [])) BEREICHS_MODUL_VERWORFEN_LESEN.push(v);
      continue;
    }
    for (const v of geprueft.verworfene) BEREICHS_MODUL_VERWORFEN_LESEN.push(v);
    for (const b of geprueft.bereiche) {
      // Zwei Module, dieselbe Kennung: der erste gewinnt, der zweite wird benannt.
      if (gesehen[b.id]) { BEREICHS_MODUL_VERWORFEN_LESEN.push({ id: b.id, grund: 'doppelt' }); continue; }
      gesehen[b.id] = true;
      registry.push(b);
      if (ausDatei.indexOf(m) < 0 || _bereichsDefinitionAusgeliefertLesen(m.bereiche[b.id])) _BEREICHE_GEPRUEFT_LESEN.add(b.id);
    }
    n++;
  }
  _BEREICHS_MODUL_REGISTRY_LESEN = registry;
  _identitaetErgaenzenLesen(ziel);
  _sektorIndexNeuBauenLesen();
  try { for (const b of _aufgeloesteBereicheAusZielenLesen(ziel)) registry.push(b); } catch (_) { /* nicht lesbar: der Bereich bleibt ohne Beschreibung */ }
  try { _bereicheAusDateiErgaenzenLesen(ziel, ausDatei); } catch (_) { _BEREICH_ERGAENZT_LESEN = Object.create(null); /* Definition nicht lesbar: der eingebaute Bereich bleibt */ }
  _sektorIndexNeuBauenLesen();
  return n;
}
/* Alle Bereiche: die dreizehn eingebauten, danach die angedockten in Registrierungs-Reihenfolge.
   `SEKTOREN` bleibt eingefroren und unangetastet — dieselbe Bauart wie `bereicheAlle` im Kern. */
function bereicheAlleLesen() {
  return SEKTOREN.map((s) => ((_IDENTITAET_ERGAENZT_LESEN && s.id === _IDENTITAET_ERGAENZT_LESEN.id) ? _IDENTITAET_ERGAENZT_LESEN : s)).concat(_BEREICHS_MODUL_REGISTRY_LESEN)
    .map((s) => _BEREICH_ERGAENZT_LESEN[s.id] || s);
}
function _sektorIndexNeuBauenLesen() {
  SEKTOR_BY_ID = Object.freeze(Object.fromEntries(bereicheAlleLesen().map((s) => [s.id, s])));
  return SEKTOR_BY_ID;
}
let SEKTOR_BY_ID = Object.freeze(Object.fromEntries(SEKTOREN.map(s => [s.id, s])));
/* ══ ANGEHÖRIGEN-BLÄTTER AUS DER DATEI (ANG1, 19.09.2026) ══════════════════════════════════
   Die Angehörigen-Blätter sind ein Template, kein Gerüst-Inhalt: das Produkt, das die Datei
   anlegte, trägt seine Vorlage in `abWerkMitschrift.angehoerigen` mit, und die Bürgerin kann
   weitere Vorlagen in `data.angehoerigenVorlagenModule` mitbringen (Rechtsraum-, Berufs-Vorlagen).
   Die Lese-App hat kein Produkt, aus dem sie die Blätter sonst nehmen könnte — für sie ist die
   Datei die einzige Quelle. JEDE geladene Vorlage trägt ihre Blätter unverändert bei, nichts wird
   zusammengeführt oder gefiltert; ein Blatt zeigt seine eigene Herkunft (Rechtsraum, Berufsstand).
   Rangfolge wie im Kern (`_angehoerigenVorlagenAusDepotAnmelden`): Mitschrift zuerst, danach die
   Vorlagen der Datei; bei derselben Blatt-ID gewinnt die erste, die zweite wird benannt.
   Nur GELESEN: die Lese-App prüft nur so weit, wie sie zum Anzeigen braucht — Aufnahme, Signatur
   und Vertrauensstufe gehören an die Stelle, an der ein Modul HEREINKOMMT, und das ist der Kern.
   Jede Zeichenkette wird beim Anzeigen ohnehin escaped; der Reintext-Riegel unten ist der zweite
   Gurt (wörtlich dieselbe Grenze wie `_istReinerText` im Kern). */
const ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN = [];
let _ANGEHOERIGEN_VORLAGEN_REGISTRY_LESEN = [];
const _ANGEHOERIGEN_VORLAGE_ID_FORM_LESEN = /^[a-z][a-z0-9_-]{1,39}$/;
const _TAG_ODER_REFERENZ_LESEN = /<[A-Za-z\/!?]|&(?:#|[A-Za-z][A-Za-z0-9]*;)|"/;
function _nichtReinerTextLesen(wert) {
  if (typeof wert === 'string') return _TAG_ODER_REFERENZ_LESEN.test(wert);
  if (wert && typeof wert === 'object') return Object.keys(wert).some((k) => _nichtReinerTextLesen(wert[k]));
  return false;
}
function angehoerigenVorlagePruefenLesen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', situationen: null, verworfene };
  if (modul.modulTyp !== undefined && modul.modulTyp !== 'angehoerigenVorlage') return { gueltig: false, grund: 'modulTyp', situationen: null, verworfene };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', situationen: null, verworfene };
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) return { gueltig: false, grund: 'herkunft', situationen: null, verworfene };
  if (typeof modul.sprache !== 'string' || !modul.sprache.trim()) return { gueltig: false, grund: 'sprache', situationen: null, verworfene };
  for (const k of ['rechtsraum', 'rechtsraumName', 'berufsstand', 'berufsstandName', 'bereich']) {
    if (modul[k] !== undefined && (typeof modul[k] !== 'string' || !modul[k].trim())) return { gueltig: false, grund: k, situationen: null, verworfene };
  }
  if (!modul.situationen || typeof modul.situationen !== 'object' || Array.isArray(modul.situationen)) {
    return { gueltig: false, grund: 'situationen', situationen: null, verworfene };
  }
  if (_nichtReinerTextLesen(modul.situationen)) return { gueltig: false, grund: 'kein-reiner-text', situationen: null, verworfene };
  const situationen = [];
  for (const id of Object.keys(modul.situationen)) {
    const roh = modul.situationen[id];
    if (!roh || typeof roh !== 'object') { verworfene.push({ id, grund: 'kein-objekt' }); continue; }
    if (!_ANGEHOERIGEN_VORLAGE_ID_FORM_LESEN.test(id)) { verworfene.push({ id, grund: 'id' }); continue; }
    const titel = typeof roh.titel === 'string' ? roh.titel.trim() : '';
    if (!titel) { verworfene.push({ id, grund: 'kein-titel' }); continue; }
    let bloecke = [];
    if (roh.bloecke !== undefined) {
      if (!Array.isArray(roh.bloecke)) { verworfene.push({ id, grund: 'bloecke' }); continue; }
      const formOk = roh.bloecke.every((blk) => blk && typeof blk === 'object' && Array.isArray(blk.eintraege)
        && blk.eintraege.every((e) => e && typeof e.quelle === 'string' && typeof e.feld === 'string'));
      if (!formOk) { verworfene.push({ id, grund: 'bloecke' }); continue; }
      bloecke = roh.bloecke;
    }
    let dokumenttypen;
    if (roh.dokumenttypen !== undefined) {
      const dt = roh.dokumenttypen;
      const ok = Array.isArray(dt) && dt.length <= 40 && dt.every((t) => typeof t === 'string' && /^[a-z][a-z0-9_-]{1,39}$/.test(t))
        && (roh.dokumenttypenVorschlag === undefined || typeof roh.dokumenttypenVorschlag === 'boolean');
      if (!ok) { verworfene.push({ id, grund: 'dokumenttypen' }); continue; }
      dokumenttypen = Object.freeze(dt.slice());
    }
    situationen.push(Object.freeze({
      id, icon: roh.icon, titel,
      dokumenttypen, dokumenttypenVorschlag: dokumenttypen ? roh.dokumenttypenVorschlag === true : undefined,
      einfuehrung: (typeof roh.einfuehrung === 'string' && roh.einfuehrung.trim()) ? roh.einfuehrung : undefined,
      bloecke: Object.freeze(bloecke),
      herkunft: modul.herkunft, sprache: modul.sprache,
      rechtsraum: modul.rechtsraum, rechtsraumName: modul.rechtsraumName,
      berufsstand: modul.berufsstand, berufsstandName: modul.berufsstandName, bereich: modul.bereich,
    }));
  }
  if (!situationen.length) return { gueltig: false, grund: 'leer', situationen: null, verworfene };
  return { gueltig: true, grund: null, situationen, verworfene };
}
function _angehoerigenVorlagenAusDepotAnmeldenLesen(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  let mitschrift = [];
  try { if (ziel && ziel.abWerkMitschrift && Array.isArray(ziel.abWerkMitschrift.angehoerigen)) mitschrift = ziel.abWerkMitschrift.angehoerigen; } catch (_) { mitschrift = []; }
  const vonDatei = _depotModuleWirksamLesen((ziel && Array.isArray(ziel.angehoerigenVorlagenModule)) ? ziel.angehoerigenVorlagenModule : []);   // LESE-APP-MODULE-OHNE-WAHL
  const registry = [];
  const gesehen = Object.create(null);
  ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN.length = 0;
  let n = 0;
  const liste = mitschrift.concat(vonDatei);
  for (let i = 0; i < liste.length; i++) {
    const m = liste[i];
    /* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (05.10.2026): die Mitschrift steht in der Datei. Ab Werk ist ein Eintrag nur, wenn sein
       INHALT beim Öffnen als ab Werk festgestellt wurde (_abWerkGleichLesen); sonst ist er ungeprüft wie jedes Modul der Datei. */
    const istAbWerk = i < mitschrift.length && _abWerkHerkunftLesen(m);
    const geprueft = angehoerigenVorlagePruefenLesen(m);
    if (!geprueft.gueltig) { ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' }); continue; }
    for (const v of geprueft.verworfene) ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN.push(v);
    for (const s0 of geprueft.situationen) {
      // Wie im Kern (`_angehoerigenVorlagenAusDepotAnmelden`): Mitschrift = vom Produkt; eine Vorlage der Datei
      // ist `ungeprueft`, außer der Einlass hat eine verifizierte Signatur belegt (`ungeprueft === false`); nur
      // eine solche darf ein Mitschrift-Blatt gleicher ID ersetzen.
      /* Schutz-Wagen S2 (05.10.2026): die Lese-App hat keine Belegprüfung für diese Module. Eine Vorlage der Datei ist darum
         immer ungeprüft und ersetzt nie ein Blatt der Mitschrift; ein `ungeprueft:false` aus der Datei ist Selbstauskunft.
         Probe: tests/lese-app-vertrauen-nie-aus-datei.test.js. */
      const sit = Object.freeze(Object.assign({}, s0, { ungeprueft: !istAbWerk }));
      if (gesehen[sit.id]) {
        ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN.push({ id: sit.id, grund: 'doppelt' });
        continue;
      }
      gesehen[sit.id] = true;
      registry.push(sit);
    }
    n++;
  }
  _ANGEHOERIGEN_VORLAGEN_REGISTRY_LESEN = registry;
  return n;
}
function angehoerigenSituationenAlleLesen() {
  return _ANGEHOERIGEN_VORLAGEN_REGISTRY_LESEN.slice();
}
/* Was ein Bereich kann — die Leseregel der Lese-App. Bewusst die knappe Fassung: sie liest,
   sie schreibt nie, und sie braucht darum weder Prüf- noch Verwurfs-Weg (der gehört an die
   Stelle, an der ein Modul HEREINKOMMT, und das ist der Kern). Defensiv, wirft nie. */
function bereichRolle(sektorId, rolle) {
  try {
    const s = SEKTOR_BY_ID[sektorId];
    const r = s && s.rollen;
    return (r && Object.prototype.hasOwnProperty.call(r, rolle)) ? r[rolle] : null;
  } catch (e) { return null; }
}
function bereichFeldHatRolle(sektorId, feldId, rolle) {
  const r = bereichRolle(sektorId, rolle);
  if (r == null) return false;
  return Array.isArray(r) ? r.includes(feldId) : r === feldId;
}

/* ══ SITUATIONEN AUS DER DATEI (SIT2a, 19.09.2026) ═══════════════════════════════════════
   Die zehn Situationsblätter waren bis heute eine erzeugte Kopie im Gerüst dieser Datei
   (ein Erzeuger schrieb sie aus dem Kern hierher; er ist entfallen). Sie sind ein Template: das Produkt, das die Datei anlegte,
   trägt sie in `abWerkMitschrift.situationen` mit, und die Bürgerin kann weitere in
   `data.situationsModule` mitbringen. Was im Template steht, sieht die Empfängerin — die Lese-App
   hat kein Produkt, aus dem sie Situationen sonst nehmen könnte. Rangfolge wie im Kern: Mitschrift zuerst,
   danach die Module der Datei; bei derselben ID gewinnt die erste, die zweite wird benannt. Ein Modul der
   Datei ist `ungeprueft`, außer der Einlass hat eine verifizierte Signatur belegt (`ungeprueft === false`);
   nur ein solches darf ein Mitschrift-Blatt gleicher ID ersetzen (dieselbe Regel wie bei den
   Angehörigen-Blättern). Nur GELESEN: geprüft wird, was zum Anzeigen nötig ist. */
const SITUATIONEN_VERWORFEN_LESEN = [];
let SITUATIONEN = Object.freeze([]);
let SITUATION_BY_ID = Object.freeze({});
const _SITUATION_ID_FORM_LESEN = _kennungsFormLesen(/^[a-z][a-z0-9-]{1,39}$/);
function _situationBlockFormOkLesen(blk, streng) {
  if (!blk || typeof blk !== 'object') return false;
  if (blk.eintraege === undefined && !streng) return true;   // ein Anleitungsblock (nur `hint`) trägt keine Einträge
  if (!Array.isArray(blk.eintraege)) return false;
  return blk.eintraege.every((e) => e && typeof e === 'object'
    && (streng ? (typeof e.quelle === 'string' && typeof e.feld === 'string')
      : ((e.quelle === undefined || typeof e.quelle === 'string') && (typeof e.feld === 'string' || (e.feld && typeof e.feld === 'object')))));
}
/* Eine Situation aus einem Modul: `streng` = Modul der Datei (nur {quelle, feld}-Züge, Titel als Text und
   reiner Text), sonst die vertrauenswürdige Mitschrift des Produkts (auch eigene Felder, Bedingungen). */
function _situationAusModulLesen(id, roh, streng, herkunft) {
  if (!roh || typeof roh !== 'object') return { grund: 'kein-objekt' };
  if (!_SITUATION_ID_FORM_LESEN.test(id)) return { grund: 'id' };
  const titel = typeof roh.titel === 'string' ? roh.titel.trim() : '';
  if (!titel) return { grund: 'kein-titel' };
  const bloecke = roh.bloecke === undefined ? [] : roh.bloecke;
  if (!Array.isArray(bloecke) || !bloecke.every((blk) => _situationBlockFormOkLesen(blk, streng))) return { grund: 'bloecke' };
  if (streng && _nichtReinerTextLesen(roh)) return { grund: 'kein-reiner-text' };
  return { situation: Object.assign({}, roh, {
    id, titel, herkunft,
    einfuehrung: (typeof roh.einfuehrung === 'string' && roh.einfuehrung.trim()) ? roh.einfuehrung : undefined,
    bloecke: bloecke.map((blk) => Object.assign({}, blk, { eintraege: blk.eintraege || [] })),
  }) };
}
function _situationenAusDepotAnmeldenLesen(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  let mitschrift = [];
  try { if (ziel && ziel.abWerkMitschrift && Array.isArray(ziel.abWerkMitschrift.situationen)) mitschrift = ziel.abWerkMitschrift.situationen; } catch (_) { mitschrift = []; }
  const vonDatei = _depotModuleWirksamLesen((ziel && Array.isArray(ziel.situationsModule)) ? ziel.situationsModule : []);   // LESE-APP-MODULE-OHNE-WAHL
  const liste = mitschrift.concat(vonDatei);
  const registry = [];
  const gesehen = Object.create(null);
  SITUATIONEN_VERWORFEN_LESEN.length = 0;
  for (let i = 0; i < liste.length; i++) {
    const m = liste[i];
    /* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (05.10.2026): die Mitschrift steht in der Datei. Ab Werk ist ein Eintrag nur, wenn sein
       INHALT beim Öffnen als ab Werk festgestellt wurde (_abWerkGleichLesen); sonst ist er ungeprüft wie jedes Modul der Datei. */
    const istAbWerk = i < mitschrift.length && _abWerkHerkunftLesen(m);
    if (!m || typeof m !== 'object' || !m.situationen || typeof m.situationen !== 'object' || Array.isArray(m.situationen)) {
      SITUATIONEN_VERWORFEN_LESEN.push({ herkunft: (m && m.herkunft) || null, grund: 'situationen' });
      continue;
    }
    for (const id of Object.keys(m.situationen)) {
      const r = _situationAusModulLesen(id, m.situationen[id], !istAbWerk, (m && m.herkunft) || null);
      if (!r.situation) { SITUATIONEN_VERWORFEN_LESEN.push({ id, grund: r.grund }); continue; }
      // Schutz-Wagen S2 (05.10.2026): wie bei den Angehörigen-Vorlagen — ein Modul der Datei ist immer ungeprüft, ersetzt nie die Mitschrift.
      const sit = Object.freeze(Object.assign(r.situation, { ungeprueft: !istAbWerk }));
      if (gesehen[id]) {
        SITUATIONEN_VERWORFEN_LESEN.push({ id, grund: 'doppelt' });
        continue;
      }
      gesehen[id] = true;
      registry.push(sit);
    }
  }
  SITUATIONEN = Object.freeze(registry);
  SITUATION_BY_ID = Object.freeze(Object.fromEntries(registry.map((s) => [s.id, s])));
  return registry.length;
}
function situationenAlleLesen() { return SITUATIONEN; }
function situationByIdLesen(id) { return SITUATION_BY_ID[id] || null; }
/* SIT (19.09.2026): die Texte einer Situation laufen über den Textsatz (`textLesen`), damit ein Sprachmodul sie ersetzt —
   Titel, Einführung, Blocktitel, Block-Hinweis, Zeilenname und Optionsname eigener Felder. Ohne Sprachmodul gilt der Text
   der Situation selbst (das Template). Formen wie im Kern (`_textsatzBloeckeFuellen`/`_textsatzFeldFuellen`):
   situation:<id>.titel|.einfuehrung · situation:<id>#<block>.titel|.hint · situation:<id>.<feld>.label ·
   situation:<id>.<feld>/<option>.label. Die bekannten Kennungen werden aus der Struktur abgeleitet, nicht als Liste geführt. */
const _SITUATION_TEXTARTEN_LESEN = Object.freeze({ situation: ['titel', 'einfuehrung'], block: ['titel', 'hint'], feld: ['label'], option: ['label'] });
function _situationKnotenLesen(knoten, kennung, arten, aufloesen, bekannt) {
  const kopie = aufloesen ? Object.assign({}, knoten) : null;
  for (const art of arten) {
    if (typeof knoten[art] !== 'string') continue;
    const k = kennung + '.' + art;
    if (bekannt) bekannt.add(k);
    if (aufloesen) { const g = textLesen(k); if (g !== null) kopie[art] = g; }
  }
  return kopie;
}
function _situationFeldLesen(feld, kennung, aufloesen, bekannt) {
  const kopie = _situationKnotenLesen(feld, kennung, _SITUATION_TEXTARTEN_LESEN.feld, aufloesen, bekannt);
  const ufs = Array.isArray(feld.unterFelder) ? feld.unterFelder.map((uf) => _situationFeldLesen(uf, kennung + '/' + uf.id, aufloesen, bekannt)) : null;
  const ops = Array.isArray(feld.optionen)
    ? feld.optionen.map((o) => ((o && typeof o.wert === 'string') ? _situationKnotenLesen(o, kennung + '/' + o.wert, _SITUATION_TEXTARTEN_LESEN.option, aufloesen, bekannt) : o)) : null;
  if (aufloesen) { if (ufs) kopie.unterFelder = ufs; if (ops) kopie.optionen = ops; }
  return kopie;
}
function _situationLesen(si, aufloesen, bekannt) {
  const kennung = 'situation:' + si.id;
  const kopie = _situationKnotenLesen(si, kennung, _SITUATION_TEXTARTEN_LESEN.situation, aufloesen, bekannt);
  const bloecke = (Array.isArray(si.bloecke) ? si.bloecke : []).map((blk) => {
    const bk = blk && blk.id ? _situationKnotenLesen(blk, kennung + '#' + blk.id, _SITUATION_TEXTARTEN_LESEN.block, aufloesen, bekannt) : (aufloesen ? Object.assign({}, blk) : null);
    const eintraege = (Array.isArray(blk && blk.eintraege) ? blk.eintraege : []).map((e) => {
      if (e && e.feld && typeof e.feld === 'object' && e.feld.id) {
        const f = _situationFeldLesen(e.feld, kennung + '.' + e.feld.id, aufloesen, bekannt);
        return aufloesen ? Object.assign({}, e, { feld: f }) : e;
      }
      return e;
    });
    if (aufloesen) bk.eintraege = Array.isArray(blk && blk.eintraege) ? eintraege : blk.eintraege;
    return bk;
  });
  if (aufloesen) kopie.bloecke = bloecke;
  return kopie;
}
function situationAufgeloestLesen(id) {
  const si = SITUATION_BY_ID[id];
  return si ? _situationLesen(si, true, null) : null;
}
function situationenAufgeloestLesen() { return SITUATIONEN.map((si) => _situationLesen(si, true, null)); }
let _situationKennungenGemerkt = null;
function _situationKennungenLesen() {
  if (!_situationKennungenGemerkt || _situationKennungenGemerkt.fuer !== SITUATIONEN) {
    const menge = new Set();
    for (const si of SITUATIONEN) _situationLesen(si, false, menge);
    _situationKennungenGemerkt = { fuer: SITUATIONEN, menge };
  }
  return _situationKennungenGemerkt.menge;
}
function _istSituationKennungLesen(kennung) { return typeof kennung === 'string' && kennung.startsWith('situation:') && _situationKennungenLesen().has(kennung); }

/* ════════════════════════════════════════════════════════════════════════
   LESE-APP — Empfänger-Logik (Komponente 2 der Vier-Komponenten-Architektur)
   ────────────────────────────────────────────────────────────────────────
   READ-ONLY. Schreibt NIE. Hält keine Daten zwischen Sessions. Kein localStorage/
   sessionStorage/IndexedDB/Cookies. Keine Netz-Zugriffe (CSP connect-src 'none').
   Der VdCrypto-Block (Script 1) ist byte-identisch zur Bürger-App (Hash e0d98065…),
   der JWS-Block + Test-Sentinel (oben) ebenso. Diese Datei steuert die Krypto nur
   an (VdCrypto.decryptDepot über deriveDepotKeyV2) — sie verändert sie nie.
   ════════════════════════════════════════════════════════════════════════ */


/* ── Modus-Flächenfarbe (analog Bürger-App) ───────────────────────────────── */
/* Die Gestaltung der Lese-App (23.12.2026) kommt aus einem Modul, nicht aus dieser Datei: `stil` ist das Stylesheet, `werte` sind die
   Farben und Zuordnungen, mit denen das Skript rechnet. Der Bau füllt den Platz (tools/lib/lese-fertigen.js); ohne Modul bleibt die
   Datei lesbar, nur ohne Gestaltung. */
/* AB_WERK_ERSCHEINUNGSBILD_LESE_APP:BEGIN */
const AB_WERK_ERSCHEINUNGSBILD_LESE_APP = null;
/* AB_WERK_ERSCHEINUNGSBILD_LESE_APP:END */
function _lesenGestaltungWert(name, rueckfall) {
  const m = AB_WERK_ERSCHEINUNGSBILD_LESE_APP;
  const w = m && m.modulTyp === 'erscheinungsbild-lese-app' && m.werte;
  return Object.freeze(w && Object.prototype.hasOwnProperty.call(w, name) ? w[name] : rueckfall);
}
function _lesenGestaltungAnwenden() {
  const m = AB_WERK_ERSCHEINUNGSBILD_LESE_APP;
  const ziel = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('design-system') : null;
  if (ziel && m && m.modulTyp === 'erscheinungsbild-lese-app' && Array.isArray(m.stil)) ziel.textContent = m.stil.join('\n');
}
const MODUS_FARBE = _lesenGestaltungWert('modusFarbe', {});
/* SYMBOLS, GLYPHS AND MEASURES come from the appearance module (sections `symbols`, `glyphs`, `measures`). The core keeps the names and the
   drawing. Shapes go into the page as markup, so only empty SVG basic shapes with geometry attributes pass; anything else is dropped.
   Without a module nothing is drawn and the labels stay. Names under `mirrored` flip in right-to-left documents.
   Test: tests/ui-symbols-from-module.test.js. */
const UI_SHAPE_FORM = /^(?:<(?:path|circle|ellipse|rect|line|polyline|polygon)(?: (?:d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height)="[-A-Za-z0-9 .,]*")+\/>)+$/;
function uiSection(name) { return _lesenGestaltungWert(name, {}); }
function _uiOwn(table, name) { return table && Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined; }
function _uiRightToLeft() { return typeof document !== 'undefined' && !!document.documentElement && document.documentElement.dir === 'rtl'; }
function uiGlyph(name) {
  const g = uiSection('glyphs');
  const w = _uiOwn(g, (_uiRightToLeft() && _uiOwn(g.mirrored, name)) || name);
  return typeof w === 'string' ? w : '';
}
function uiMeasure(name) { const w = _uiOwn(uiSection('measures'), name); return typeof w === 'number' && isFinite(w) ? w : 0; }
// The window widths at which the style sheet changes; without a module there is none, and the wide form stays.
function uiWidthUpTo(name) { const px = uiMeasure(name); return px > 0 && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(max-width:' + px + 'px)').matches; }
function uiWidthFrom(name) { const px = uiMeasure(name); return px > 0 && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(min-width:' + px + 'px)').matches; }
function uiFrame(name) {
  const s = uiSection('symbols');
  return Object.assign({}, s.frame, _uiOwn(s.frames, name));
}
// Glyphs in fixed markup: <… data-glyph="name"></…>.
function uiGlyphsFill(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  for (const el of Array.from(root.querySelectorAll('[data-glyph]') || [])) el.textContent = uiGlyph(el.getAttribute('data-glyph'));
}
// A symbol of the module as markup; `end` follows the frame attributes.
function uiSymbolHTML(name, size, end) {
  const shape = _uiOwn(uiSection('symbols').shapes, name);
  if (typeof shape !== 'string' || !UI_SHAPE_FORM.test(shape)) return '';
  const f = uiFrame(name);
  return '<svg width="' + escapeHTML(String(size)) + '" height="' + escapeHTML(String(size)) + '" viewBox="0 0 ' + escapeHTML(String(f.grid)) + ' ' + escapeHTML(String(f.grid)) + '" fill="none" stroke="currentColor" stroke-width="' + escapeHTML(String(f.stroke))
    + '" stroke-linecap="' + escapeHTML(f.cap) + '" stroke-linejoin="' + escapeHTML(f.join) + '"' + (end || '') + '>' + shape + '</svg>';
}

/* ── Laufzeit-Daten — NUR im RAM, nie persistiert ─────────────────────────── */
