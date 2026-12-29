
/* REIN/testbar. Dieselbe Ergebnisform wie im Kern (gueltig/grund/texte/regeln/verworfene). Wirft nie. */
/* SIGNIERTE SPRACHMODULE DÜRFEN ZUSICHERUNGSSÄTZE ÜBERSETZEN (Spiegel des Kerns, U2-ADR-423, 19.09.2026). Vertrauen kommt NUR aus
   einer beim Öffnen erneut geprüften Signaturkette (`_textsatzModuleBelegPruefen`), nie aus einem Marker in der Datei; gemerkt wird der
   Fingerabdruck der geprüften Nutzlast. Prüfstufe nur `intern` und `extern-geprueft:pruefer`; Deutsch und Englisch bleiben app-eigen. */
const TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN = Object.freeze(['intern', 'extern-geprueft:pruefer']);
const _TEXTSATZ_BELEGT = new Map();
let _textsatzZusicherungHerkunft = Object.create(null);
function _textsatzZusicherungsFingerabdruck(m) {
  if (!m || typeof m !== 'object' || typeof m.sprache !== 'string' || !m.texte || typeof m.texte !== 'object') return null;
  const zeilen = [];
  for (const k of Object.keys(m.texte).sort()) if (_istZusicherungsKennung(k)) zeilen.push(k + '\u0000' + m.texte[k]);
  return [m.sprache, m.moduleVersion, zeilen.join('\u0001')].join('\u0002');
}
function _textsatzBelegtEintragen(nutzlast, pruefstufe, anbieterId) {
  if (TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN.indexOf(pruefstufe) < 0) return false;
  const fp = _textsatzZusicherungsFingerabdruck(nutzlast);
  if (!fp) return false;
  const anbieter = (typeof anbieterId === 'string' && anbieterId.trim()) ? anbieterId.trim()
    : ((nutzlast && typeof nutzlast.anbieterId === 'string' && nutzlast.anbieterId.trim()) ? nutzlast.anbieterId.trim().toLowerCase() : null);
  _TEXTSATZ_BELEGT.set(fp, { pruefstufe, anbieterId: anbieter });
  /* Für die Schutzliste zählt der GANZE Inhalt der signierten Nutzlast, nicht der Zusicherungs-Fingerabdruck (Spiegel des Kerns). */
  const voll = _modulFingerabdruck(nutzlast);
  if (voll) {
    _TEXTSATZ_SIGNIERT_VOLL_LESEN.add(voll);   // Befund LESE-APP-MODULE-OHNE-WAHL: wirkt ohne Wahl, Spiegel von _TEXTSATZ_SIGNIERT_VOLL im Kern
    if (pruefstufe === 'intern') _TEXTSATZ_INTERN_VOLL.add(voll);
  }
  return true;
}
/* Volle Inhalts-Fingerabdrücke der beim Öffnen nachgeprüften Sprachmodul-Nutzlasten (Spiegel des Kerns): ein Sprachmodul der Datei
   mit genau diesem Inhalt wird angewandt (`_depotModuleNichtAngewandtMarkierenLesen`). */
const _TEXTSATZ_SIGNIERT_VOLL_LESEN = new Set();
function _textsatzSigniertVollGleichLesen(m) {
  try { const voll = _modulFingerabdruck(m); return !!(voll && _TEXTSATZ_SIGNIERT_VOLL_LESEN.has(voll)); } catch (_) { return false; }
}
function _textsatzModulBelegtInfo(m) {
  if (!m || typeof m !== 'object' || _originaleSprachenLesen().indexOf(m.sprache) >= 0) return null;
  const fp = _textsatzZusicherungsFingerabdruck(m);
  return (fp && _TEXTSATZ_BELEGT.get(fp)) || null;
}
/* HERKUNFT NACH INHALT (Schutz-Wagen, 04.10.2026, Spiegel des Kerns: _EINLASS_META_FELDER, _modulFingerabdruck,
   _modulRezeptFingerabdruck, _depotModuleAbWerkPruefen, _abWerkGleich, _textsatzPruefstufeFuerSchutz). Ob ein Modul der Datei ab Werk ist,
   entscheidet der Fingerabdruck seines Inhalts gegen REZEPT_FINGERABDRUECKE_LESEN, beim Öffnen asynchron gerechnet
   (_depotUebernehmenGeprueft). Ein Feld `abWerk`, `ungeprueft` oder `pruefstufe` liest dafür niemand — es steht in der Datei, die der Absender
   in der Hand hat. Gemerkt wird das Modul-Objekt, nur im Arbeitsspeicher. */
const _EINLASS_META_FELDER = Object.freeze(['ungeprueft', 'eingelassenAm', 'anbieterIdGeprueft', 'beleg', 'abWerk', 'pruefstufe', 'anbieterId', 'kaufKennung']);   // kaufKennung: K1b, 16.12.2026
function _modulFingerabdruck(m) {
  const ohneMeta = (o) => {
    if (Array.isArray(o)) return o.map(ohneMeta);
    if (!o || typeof o !== 'object') return o;
    const raus = {};
    for (const k of Object.keys(o).sort()) raus[k] = ohneMeta(o[k]);
    return raus;
  };
  try {
    const kopie = Object.assign({}, m);
    for (const f of _EINLASS_META_FELDER) delete kopie[f];
    return JSON.stringify(ohneMeta(kopie));
  } catch (e) { return null; }
}
let _ABWERK_BELEGT_LESEN = new WeakSet();
/* E4 (04.10.2026, Spiegel des Kerns `_alteAbWerkKopienErsetzen`): eine Kopie eines Ab-Werk-Logikmoduls, deren Inhalt einer früher
   ausgelieferten Fassung entspricht (ABWERK_FRUEHERE_FASSUNGEN_LESEN) und deren Kennung die Mitschrift der Datei trägt, verdeckt die
   Fassung des Absender-Produkts nicht. Die Lese-App ändert die Datei nicht — sie zeigt die Mitschrift statt der alten Kopie. */
let _ALTE_ABWERK_KOPIEN_LESEN = new WeakSet();
const _TEXTSATZ_INTERN_VOLL = new Set();
async function _modulRezeptFingerabdruck(m) {
  const kopie = Object.assign(Object.create(null), m);   // ohne Prototyp: ein eigener Schlüssel „__proto__“ zählt mit
  for (const f of _EINLASS_META_FELDER) delete kopie[f];
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON(kopie)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
/* Hash-Kennung (U2-ADR-486 Punkt 7, 08.10.2026): die Mengen REZEPT_FINGERABDRUECKE und ABWERK_FRUEHERE_FASSUNGEN tragen jeden
   Eintrag als `sha256:<hex>`. Bekannt ist ein berechneter SHA-256-Wert, wenn die Menge ihn mit dieser Kennung trägt oder, aus einer
   Form vor der Kennung, ohne. Ein Eintrag mit einer anderen Kennung (etwa ein späteres `sha384:`) ist für diesen Wert nie ein Treffer. */
const FINGERABDRUCK_KENNUNG = 'sha256:';
// Ein berechneter SHA-256-Wert: genau 64 Zeichen klein geschriebenes Hex — die Verankerung, die beide Leser teilen.
function _fingerabdruckHexGueltig(hex) {
  return typeof hex === 'string' && /^[0-9a-f]{64}$/.test(hex);
}
function _fingerabdruckBekannt(menge, hex) {
  return _fingerabdruckHexGueltig(hex) && (menge.has(FINGERABDRUCK_KENNUNG + hex) || menge.has(hex));
}
/* Rücknahme-Liste (U2-ADR-486 Punkt 7, Wort der Gegenlesung 09.10.2026): ABWERK_SCHUTZ_ZURUECKGEZOGEN trägt ihre Schlüssel ebenfalls als
   `sha256:<hex>`. Gelesen wird nur hier, mit derselben Verankerung wie _fingerabdruckBekannt: ein berechneter SHA-256-Wert trifft seinen
   Eintrag mit Kennung oder, aus einer Form davor, ohne; eine andere Kennung trifft nie. Kein Treffer heißt: nichts zurückgezogen. */
function _fingerabdruckZurueckgezogen(tabelle, hex) {
  if (!_fingerabdruckHexGueltig(hex)) return [];
  return tabelle.get(FINGERABDRUCK_KENNUNG + hex) || tabelle.get(hex) || [];
}
/* AB WERK ÜBER DAS RELEASE-MANIFEST (Entscheidung 17.12.2026, eigene Signatur; 19.12.2026 eine Abfrage je Release). Ein Rezept-Modul ist ab
   Werk auch ohne Eintrag in der eingefrorenen Fingerabdruck-Liste, wenn sein Fingerabdruck (_modulRezeptFingerabdruck, ohne die
   Einlass-Felder) in einem Release-Manifest steht, das nachgerechnet gilt:
   - genau ein Kopf mit typ RELEASE_MANIFEST_JWS_TYP (ein Rezept-JWS, Prüfsatz oder Zertifikat desselben Schlüssels ist nie ein Manifest);
   - gezeichnet von einem Zertifikat direkt unter dem Anker (keine Zwischenstufe), anbieterTyp RELEASE_MANIFEST_ZEICHNERIN_TYP und
     anbieterId aus RELEASE_MANIFEST_ZEICHNERINNEN, Rolle für Rezepte (_releaseManifestRolleGilt); ein Blatt unter der Treuhand oder ein Kaufbeleg zeichnet nie;
   - nicht widerrufen (kein Weg über PRUEFVERMERK_BESTAND); abgelaufen zählt nur, wenn `erstellt` vor dem Ablauf liegt;
   - Nutzlast typ RELEASE_MANIFEST_NUTZLAST_TYP, version 1, `module` als Liste von SHA-256-Werten.
   Kein Feld im Modul zählt. Quellen: der eigene Platz der Datei (RELEASE_MANIFEST_PLATZ_ID, beim Bau leer, nach dem Signieren gefüllt)
   für die laufende Fassung und die Mitschrift `releaseManifeste` des Depots für eine früher ausgelieferte (Rücknahme-Liste gilt). Gültige Manifeste schreibt die Prüfung in die Mitschrift zurück, ungültige fallen
   heraus. Jeder Fehler heißt „nicht ab Werk“, nie ein Wurf. Gleich im Kern und in der Lese-App; Proben: tests/ab-werk-manifest.test.js. */
const RELEASE_MANIFEST_JWS_TYP = 'vivodepot-manifest+jws';
const RELEASE_MANIFEST_NUTZLAST_TYP = 'vivodepot-release-manifest';
const RELEASE_MANIFEST_ZEICHNERIN_TYP = 'vivodepot/ausgabestelle';
// Wer Manifeste zeichnet: eine eigene Liste, nur dafür. EIGENE_AUSGABESTELLEN entscheidet über Herausgeber und Prüfer und bleibt davon getrennt.
// Die Ausgabestelle für Rezepte gilt nur mit der Rolle im Zertifikat, nie über den Übergang ohne Rolle.
const RELEASE_MANIFEST_ZEICHNERIN_REZEPTE = 'vivodepot/ausgabestelle-rezept';
const RELEASE_MANIFEST_ZEICHNERINNEN = Object.freeze(['vivodepot-ausgabestelle', RELEASE_MANIFEST_ZEICHNERIN_REZEPTE]);
const RELEASE_MANIFEST_PLATZ_ID = 'vd-release-manifest';
const RELEASE_MANIFEST_ROLLE = 'rezept';
// Übergang: Zertifikat der Ausgabestelle ohne Feld `rolle`, nur für diesen Schlüssel (RFC-7638-Abdruck); es endet am 23.08.2027.
const RELEASE_MANIFEST_OHNE_ROLLE = Object.freeze(['2Q91vXXeMOVkMUxt7ELScUslvZ-xVU8ImTxzGnyryK4']);
// Nur die Rolle für Rezepte zeichnet Manifeste; ein Zertifikat für einen anderen Zweck (etwa Fassungen) nie. `opts.uebergangAusgabestellen` nur in Proben.
async function _releaseManifestRolleGilt(z, opts) {
  if (z.rolle !== undefined) return z.rolle === RELEASE_MANIFEST_ROLLE;
  if (z.anbieterId === RELEASE_MANIFEST_ZEICHNERIN_REZEPTE) return false;
  const uebergang = opts && Array.isArray(opts.uebergangAusgabestellen) ? opts.uebergangAusgabestellen : RELEASE_MANIFEST_OHNE_ROLLE;
  return uebergang.includes(await _jwkThumbprint(z.publicKeyJwk));
}
// Ein Eintrag besteht nur aus den zwei Zeichenketten, nie aus dem, was ein Objekt sonst unter diesen Namen trägt.
function _releaseManifestEintrag(e) {
  return e && typeof e === 'object' && typeof e.manifestJws === 'string' && typeof e.zertifikatJws === 'string'
    ? Object.freeze({ manifestJws: e.manifestJws, zertifikatJws: e.zertifikatJws }) : null;
}
// Der eigene Platz der Datei: ein Datenblock, der nie ausgeführt wird. Leer, fehlend oder unlesbar: kein Manifest.
function _releaseManifestEigenerPlatz() {
  try {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return null;
    const el = document.getElementById(RELEASE_MANIFEST_PLATZ_ID);
    const t = el && typeof el.textContent === 'string' ? el.textContent.trim() : '';
    return t ? _releaseManifestEintrag(JSON.parse(t)) : null;
  } catch (_) { return null; }
}
function _fingerabdruckOhneKennung(x) {
  const t = typeof x === 'string' && x.indexOf(FINGERABDRUCK_KENNUNG) === 0 ? x.slice(FINGERABDRUCK_KENNUNG.length) : x;
  return _fingerabdruckHexGueltig(t) ? t : null;
}
/** Die Fingerabdrücke eines nachgerechnet gültigen Manifests als Set, sonst null. Wirft nie. */
async function _releaseManifestPruefen(e, opts) {
  try {
    const ein = _releaseManifestEintrag(e);
    if (!ein) return null;
    const koepfe = _jwsUngeprueftLesen(ein.manifestJws).koepfe;
    if (koepfe.length !== 1 || !koepfe[0] || koepfe[0].typ !== RELEASE_MANIFEST_JWS_TYP) return null;
    const o = Object.assign({}, opts);
    delete o.ausstellerZertifikatJws;   // direkt unter dem Anker, nie über eine Zwischenstufe
    const heute = await verifiziereProviderCredential(ein.zertifikatJws, o);
    let cert = heute;
    if (!heute || !heute.gueltig) {
      if (!heute || heute.widerrufen || !heute.abgelaufen) return null;
      const streng = await _zertifikatFuerBestand(ein.zertifikatJws, o, false);
      if (!streng || !streng.gueltig || streng.widerrufen) return null;
      cert = streng;
    }
    if (cert.ausstellerAnbieterTyp) return null;
    const z = cert.nutzlast && (cert.nutzlast.credentialSubject || (cert.nutzlast.vc && cert.nutzlast.vc.credentialSubject));
    if (!z || z.anbieterTyp !== RELEASE_MANIFEST_ZEICHNERIN_TYP || !RELEASE_MANIFEST_ZEICHNERINNEN.includes(z.anbieterId)) return null;
    if (!(await _releaseManifestRolleGilt(z, o))) return null;
    const ende = _ketteEnde([ein.zertifikatJws]);
    const tv = await _verifiziereTemplateSignatur(cert.nutzlast, ein.manifestJws, _bestandZeit(ende, o));
    const n = tv && tv.gueltig ? tv.nutzlast : null;
    if (!n || typeof n !== 'object' || n.typ !== RELEASE_MANIFEST_NUTZLAST_TYP || n.version !== 1 || !Array.isArray(n.module)) return null;
    const erstellt = Date.parse(n.erstellt);
    if (!Number.isFinite(erstellt)) return null;
    if (cert !== heute && !(ende !== null && erstellt < ende)) return null;   // abgelaufen: nur, was vor dem Ablauf signiert wurde
    const raus = new Set();
    for (const x of n.module) { const h = _fingerabdruckOhneKennung(x); if (!h) return null; raus.add(h); }
    return raus;
  } catch (_) { return null; }
}
/* Alle gültigen Manifeste für ein Depot: der eigene Platz (`opts.releaseManifestPlatz` ersetzt ihn in Proben) und die Mitschrift.
   Ergebnis: { eigen: Set der Fingerabdrücke aus dem eigenen Platz, module: Set aller, gueltig: [Einträge], eindeutig nach manifestJws }. */
async function _releaseManifesteGeprueft(d, opts) {
  const eigen = opts && opts.releaseManifestPlatz !== undefined ? _releaseManifestEintrag(opts.releaseManifestPlatz) : _releaseManifestEigenerPlatz();
  const liste = [eigen].concat(d && Array.isArray(d.releaseManifeste) ? d.releaseManifeste : []);
  const module = new Set();
  const imPlatz = new Set();
  const gueltig = [];
  const gesehen = new Set();
  for (const roh of liste) {
    const e = _releaseManifestEintrag(roh);
    if (!e || gesehen.has(e.manifestJws)) continue;
    gesehen.add(e.manifestJws);
    const fps = await _releaseManifestPruefen(e, opts);
    if (!fps) continue;
    gueltig.push(e);
    for (const h of fps) { module.add(h); if (roh === eigen) imPlatz.add(h); }
  }
  return { eigen: imPlatz, module, gueltig };
}
/* abWerkBereit / abWerkModule: die Module, die diese Datei selbst ab Werk mitbringt, für Leser außerhalb eines Depots (eigene Texte,
   Erscheinungsbild). Quelle in der Lese-App: der Datenblock ABWERK_MODULE_PLATZ_ID mit rohen Modul-Objekten (die Signatur trägt das
   Manifest, nicht das Modul).
   Ab Werk ist davon nur, was im geprüften Manifest des EIGENEN Platzes oder in der eingefrorenen Liste steht. abWerkBereit() rechnet
   die Fingerabdrücke (asynchron) und legt das Ergebnis ab; abWerkModule(modulTyp) gibt es synchron zurück: tief eingefrorene Kopien,
   sortiert nach kennung und version. Vor abWerkBereit() und nach jedem Fehler: leere Liste (fail closed). `opts.abWerkModulQuelle`
   und `opts.releaseManifestPlatz` ersetzen die Quellen in Proben. */
let _ABWERK_MODULE_BEREIT = null;
function _tiefEingefroren(w) {
  if (!w || typeof w !== 'object') return w;
  for (const k of Object.keys(w)) _tiefEingefroren(w[k]);
  return Object.freeze(w);
}
const ABWERK_MODULE_PLATZ_ID = 'vd-ab-werk-module';
function _abWerkModulQuelle() {
  try {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return [];
    const el = document.getElementById(ABWERK_MODULE_PLATZ_ID);
    const t = el && typeof el.textContent === 'string' ? el.textContent.trim() : '';
    const w = t ? JSON.parse(t) : [];
    return Array.isArray(w) ? w : [];
  } catch (_) { return []; }
}
const _modulTypBekanntLesen = (typ) => typeof typ === 'string' && Object.values(MODUL_SLOT_TYP_LESEN).includes(typ);
async function abWerkBereit(opts) {
  try {
    const platz = opts && opts.releaseManifestPlatz !== undefined ? opts.releaseManifestPlatz : _releaseManifestEigenerPlatz();
    const eigen = await _releaseManifestPruefen(platz, opts);
    const quelle = opts && Array.isArray(opts.abWerkModulQuelle) ? opts.abWerkModulQuelle : _abWerkModulQuelle();
    const raus = new Map();
    for (const m of quelle) {
      if (!m || typeof m !== 'object' || typeof m.modulTyp !== 'string' || !m.modulTyp) continue;   // ab Werk entscheidet allein das Manifest, kein Register
      const fp = await _modulRezeptFingerabdruck(m);
      if (!_fingerabdruckHexGueltig(fp)) continue;
      if (!((eigen && eigen.has(fp)) || _fingerabdruckBekannt(REZEPT_FINGERABDRUECKE_LESEN, fp))) continue;
      const kopie = _tiefEingefroren(JSON.parse(JSON.stringify(m)));
      if (!raus.has(m.modulTyp)) raus.set(m.modulTyp, []);
      raus.get(m.modulTyp).push(kopie);
    }
    const schluessel = (m) => [String(m.kennung || ''), String(m.version || '')];
    for (const l of raus.values()) l.sort((x, y) => { const a = schluessel(x), b = schluessel(y); return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0); });
    _ABWERK_MODULE_BEREIT = raus;
    return true;
  } catch (_) {
    _ABWERK_MODULE_BEREIT = new Map();
    return false;
  }
}
function abWerkModule(modulTyp) {
  const l = _ABWERK_MODULE_BEREIT && _ABWERK_MODULE_BEREIT.get(modulTyp);
  return l ? l.slice() : [];
}
/* Der Kern schreibt auch Module in die Mitschrift, die kein Einlass-Fach haben: genau diese drei Arten, je Fach ein Typ. Nur dort gilt ein solches
   Modul über das gezeichnete Manifest als ab Werk; in jedem anderen Fach nicht. Kern und Lese-App führen dieselben Paare (23.12.2026). */
const MITSCHRIFT_TYP_OHNE_EINLASSFACH_LESEN = Object.freeze({ dokumentModule: 'dokumentModul', rechtsraumModule: 'rechtsraumTextsatz', standardVorlagen: 'standardVorlage' });
async function _depotModuleAbWerkPruefenLesen(d, opts) {
  _ABWERK_BELEGT_LESEN = new WeakSet();
  _ABWERK_FRUEHER_LESEN = new WeakSet();
  _ABWERK_FRUEHER_SCHUTZ_LESEN = new WeakMap();
  _ALTE_ABWERK_KOPIEN_LESEN = new WeakSet();
  if (!d || typeof d !== 'object') return;
  const mitschriftIds = new Set();
  try { for (const m of ((d.abWerkMitschrift && Array.isArray(d.abWerkMitschrift.logikModul)) ? d.abWerkMitschrift.logikModul : [])) if (m && typeof m.id === 'string') mitschriftIds.add(m.id); } catch (_) { /* leer */ }
  for (const m of (Array.isArray(d.logikModule) ? d.logikModule : [])) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !mitschriftIds.has(m.id)) continue;
    try { if (_fingerabdruckBekannt(ABWERK_FRUEHERE_FASSUNGEN_LESEN, await _modulRezeptFingerabdruck(m))) _ALTE_ABWERK_KOPIEN_LESEN.add(m); } catch (_) { /* nicht prüfbar: bleibt */ }
  }
  const kandidaten = [];
  const fachVon = new Map();   // Fach des Moduls: sein modulTyp muss zu diesem Fach passen (Mitschrift: irgendein Fach)
  const mitschriftFach = new WeakSet();
  for (const slot of MODUL_SLOTS) for (const m of (Array.isArray(d[slot]) ? d[slot] : [])) { kandidaten.push(m); if (m && typeof m === 'object') fachVon.set(m, MODUL_SLOT_TYP_LESEN[slot]); }
  const ms = d.abWerkMitschrift;
  if (ms && typeof ms === 'object') {
    for (const k of Object.keys(ms)) {
      const v = ms[k];
      for (const m of (Array.isArray(v) ? v : [v])) { kandidaten.push(m); if (m && typeof m === 'object' && typeof m.modulTyp === 'string' && _eigenerWert(MITSCHRIFT_TYP_OHNE_EINLASSFACH_LESEN, k) === m.modulTyp) mitschriftFach.add(m); }
    }
  }
  let manifeste = { eigen: new Set(), module: new Set(), gueltig: [] };
  try { manifeste = await _releaseManifesteGeprueft(d, opts); } catch (_) { /* nicht prüfbar: kein Manifest */ }
  const fachPasst = (m) => (fachVon.has(m) ? fachVon.get(m) === m.modulTyp : (_modulTypBekanntLesen(m.modulTyp) || mitschriftFach.has(m)));
  for (const m of kandidaten) {
    if (!m || typeof m !== 'object' || _ABWERK_BELEGT_LESEN.has(m)) continue;
    /* Eine FRÜHER ausgelieferte Nutzlast (Beleg mit Herkunftspaar) ist ab Werk für die HERKUNFT — Zählung, Marke an Blättern —, nicht
       für den Schutz: _textsatzSchutzVertraut fragt allein die laufende Fassung (Befunde MITSCHRIFT-AB-WERK-NACH-POSITION und
       ABWERK-ABDRUCK-VERLUST-ZWISCHEN-FASSUNGEN, 05.10.2026). */
    try {
      const fp = await _modulRezeptFingerabdruck(m);
      if (_fingerabdruckBekannt(REZEPT_FINGERABDRUECKE_LESEN, fp)) {
        // Die Rücknahme gilt zuerst: Ein zurückgezogener Abdruck ist eine FRÜHERE Fassung, auch wenn ihn die eingefrorene Liste nennt.
        const zurueck = _fingerabdruckZurueckgezogen(ABWERK_SCHUTZ_ZURUECKGEZOGEN_LESEN, fp);
        if (!zurueck.length) _ABWERK_BELEGT_LESEN.add(m);
        else { _ABWERK_FRUEHER_LESEN.add(m); _ABWERK_FRUEHER_SCHUTZ_LESEN.set(m, zurueck); }
      }
      // Laufend macht nur das Manifest des eigenen Platzes. Ein Manifest aus der Datei belegt eine FRÜHER ausgelieferte Fassung: Für sie gilt die
      // Rücknahme-Liste, sonst brächte ein altes Manifest zurückgezogene Schutztexte wieder (Befund MANIFEST-HEBT-RUECKNAHME-AUF, 20.12.2026).
      else if (_fingerabdruckHexGueltig(fp) && manifeste.eigen.has(fp) && fachPasst(m)) _ABWERK_BELEGT_LESEN.add(m);
      // Das Fach muss auf beiden Wegen passen: Auch ein ausgeliefertes Modul gilt in einem fremden Fach nicht als ab Werk.
      else if (fachPasst(m) && (_fingerabdruckBekannt(ABWERK_FRUEHERE_FASSUNGEN_LESEN, fp) || (_fingerabdruckHexGueltig(fp) && manifeste.module.has(fp)))) {
        _ABWERK_FRUEHER_LESEN.add(m);
        _ABWERK_FRUEHER_SCHUTZ_LESEN.set(m, _fingerabdruckZurueckgezogen(ABWERK_SCHUTZ_ZURUECKGEZOGEN_LESEN, fp));
      }
    } catch (_) { /* nicht prüfbar: nicht ab Werk */ }
  }
  await _bereichsDefinitionenPruefenLesen(d);
}
/* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (11.10.2026) — die Fächer `bereich` und `bereichsErsatz` der Mitschrift, wie im Kern: zwei
   Mengen, erhoben aus den ausgelieferten Ständen, nie von Hand. STRUKTUR: SHA-256 über { art: 'bereichsstruktur', id, definition }, die
   Definition mit geleerten Texten (`label`, `hint`, `beispiel`, `einfuehrungstext`; die Eigenschaft bleibt). TEXT: je Text SHA-256 über
   { art: 'bereichstext', id, ort, schluessel, text }. Ausgeliefert ist eine Definition, wenn ihre Struktur in der einen UND jeder ihrer
   Texte in der anderen Menge steht. Die Zerlegung steht zeichengleich im Kern. Ein Treffer macht nichts ab Werk. */
const _BEREICHS_TEXT_SCHLUESSEL = Object.freeze(['label', 'hint', 'beispiel', 'einfuehrungstext']);
function _bereichsDefinitionZerlegen(definition) {
  const texte = [];
  const gehe = (w, ort) => {
    if (Array.isArray(w)) return w.map((x) => gehe(x, ort));
    if (!w || typeof w !== 'object') return w;
    const marke = typeof w.id === 'string' ? w.id : (typeof w.format === 'string' ? w.format : (typeof w.wert === 'string' ? w.wert : null));
    const hier = marke === null ? ort : ort.concat([marke]);
    const raus = {};
    for (const k of Object.keys(w)) {
      if (_BEREICHS_TEXT_SCHLUESSEL.indexOf(k) >= 0 && typeof w[k] === 'string') { texte.push({ ort: hier, schluessel: k, text: w[k] }); raus[k] = ''; }
      else raus[k] = gehe(w[k], hier);
    }
    return raus;
  };
  return { struktur: gehe(definition, []), texte };
}
/* Die Formen, über die die Abdrücke EINER Definition gerechnet werden: eine für die Struktur, je eine je Text. */
function _bereichsDefinitionFormen(id, definition) {
  const z = _bereichsDefinitionZerlegen(definition);
  return {
    struktur: _kanonischJSON({ art: 'bereichsstruktur', id, definition: z.struktur }),
    texte: z.texte.map((t) => _kanonischJSON({ art: 'bereichstext', id, ort: t.ort, schluessel: t.schluessel, text: t.text })),
  };
}
/* Das Urteil aus den gerechneten Abdrücken: ausgeliefert ist die Definition, wenn ihre Struktur in der einen UND jeder ihrer Texte in
   der anderen Menge steht. Die EINE Stelle dieses Urteils; wie der SHA-256 entsteht (WebCrypto beim Öffnen), entscheidet nichts.
   Die zwei Mengen reicht die Aufrufstelle herein, jede ihre eigenen; so ist die Funktion in Kern und Lese-App byte-gleich
   (tools/krypto-huelle-soll.json). */
function _bereichsDefinitionUrteil(strukturen, texte, strukturHex, textHexe) {
  return _fingerabdruckBekannt(strukturen, strukturHex) && textHexe.every((hex) => _fingerabdruckBekannt(texte, hex));
}
async function _bereichsAbdruck(formText) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(formText));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
let _BEREICHSDEFINITION_AUSGELIEFERT_LESEN = new WeakSet();
function _bereichsDefinitionAusgeliefertLesen(definition) {
  return !!definition && typeof definition === 'object' && _BEREICHSDEFINITION_AUSGELIEFERT_LESEN.has(definition);
}
async function _bereichsDefinitionenPruefenLesen(d) {
  _BEREICHSDEFINITION_AUSGELIEFERT_LESEN = new WeakSet();
  const reinesObjekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
  const ms = d && d.abWerkMitschrift;
  if (!reinesObjekt(ms)) return;
  const paare = [];
  for (const m of (Array.isArray(ms.bereich) ? ms.bereich : [])) {
    if (!reinesObjekt(m) || !reinesObjekt(m.bereiche)) continue;
    for (const id of Object.keys(m.bereiche)) paare.push([id, m.bereiche[id]]);
  }
  const e = ms.bereichsErsatz;
  if (reinesObjekt(e) && reinesObjekt(e.neu)) for (const id of Object.keys(e.neu)) paare.push([id, e.neu[id]]);
  for (const [id, definition] of paare) {
    if (!definition || typeof definition !== 'object') continue;
    try {
      const f = _bereichsDefinitionFormen(id, definition);
      const struktur = await _bereichsAbdruck(f.struktur);
      const texte = await Promise.all(f.texte.map(_bereichsAbdruck));
      if (_bereichsDefinitionUrteil(BEREICHSSTRUKTUREN_AUSGELIEFERT_LESEN, BEREICHSTEXTE_AUSGELIEFERT_LESEN, struktur, texte)) _BEREICHSDEFINITION_AUSGELIEFERT_LESEN.add(definition);
    } catch (_) { /* nicht prüfbar: nicht ausgeliefert */ }
  }
}
let _ABWERK_FRUEHER_LESEN = new WeakSet();
/* HAFTUNG-SPRACHGRENZE (06.10.2026, Weg B, Einzelwort der Gegenlesung): früher ausgelieferte Nutzlasten, deren Schutztexte weiter gelten,
   je Nutzlast mit den Kennungen, die die Rücknahme-Liste ABWERK_SCHUTZ_ZURUECKGEZOGEN_LESEN zurückzieht (Weg A je Kennung, 08.10.2026).
   Gelesen allein für die Mitschrift, nie für ein Modul der Datei. */
let _ABWERK_FRUEHER_SCHUTZ_LESEN = new WeakMap();
/* Ab Werk für die HERKUNFT: laufende oder früher ausgelieferte Fassung. Für den Schutz gilt allein _abWerkGleichLesen. */
function _abWerkHerkunftLesen(m) {
  return _abWerkGleichLesen(m) || (!!m && typeof m === 'object' && _ABWERK_FRUEHER_LESEN.has(m));
}
function _abWerkGleichLesen(m) {
  return !!m && typeof m === 'object' && _ABWERK_BELEGT_LESEN.has(m);
}
function _textsatzPruefstufeFuerSchutz(m) {
  try { const voll = _modulFingerabdruck(m); if (voll && _TEXTSATZ_INTERN_VOLL.has(voll)) return 'intern'; } catch (_) { /* kein Vertrauen */ }
  return null;
}
function _textsatzSchutzVertraut(m) {
  return _abWerkGleichLesen(m) || _textsatzPruefstufeFuerSchutz(m) === 'intern';
}
/* Schutz-Wagen S4, Spiegel des Kerns (`_waehrungAusModulZulaessig`): `regeln.waehrung` gilt nur von einem Modul, das nach
   INHALT ab Werk ist oder nachgeprüft über die eigene Treuhand kam. Die übrigen Regeln und die Texte bleiben; der Verwurf ist
   benannt. Die Lese-App kennt keine Vor-Depot-Auslieferung, darum fehlt dieser dritte Weg hier. */
function _waehrungNurAusSaatLesen(m, geprueft, sprache) {
  if (!geprueft || !geprueft.regeln || !Object.prototype.hasOwnProperty.call(geprueft.regeln, 'waehrung')) return;
  if (_textsatzSchutzVertraut(m)) return;
  delete geprueft.regeln.waehrung;
  if (Array.isArray(geprueft.verworfene)) geprueft.verworfene.push({ kennung: 'regeln.waehrung', grund: 'waehrung-nur-ab-werk' });
}
function _istSchutzKennung(kennung) {
  // Ohne Schutzliste (nicht gefüllte Lese-App) gilt jede Kennung als geschützt.
  if (!SCHUTZ_SCHLUESSEL_LESEN.size) return typeof kennung === 'string';
  return typeof kennung === 'string' && (SCHUTZ_SCHLUESSEL_LESEN.has(kennung) || _istAbWerkDokKennungLesen(kennung));
}
/* Wie im Kern (12.12.2026): der Wortlaut eines Ab-Werk-Logikmoduls (`dok:<id>…`) ist geschützt, wenn <id> ein Modul der Mitschrift der
   Datei ist (`abWerkMitschrift.logikModul`). Gefragt wird die Mitschrift selbst, nicht `_logikModuleAlleLesen`: dort gewinnt ein eigenes
   Modul mit derselben id und dürfte den Schutz nicht wegschatten. Gesetzt beim Anmelden der Sprachmodule. Probe: [Schutz·Ab-Werk-Dokument]. */
let _ABWERK_LOGIK_IDS_LESEN = new Set();
function _istAbWerkDokKennungLesen(kennung) {
  const m = /^dok:([^.#/]+)(?:$|[.#/])/.exec(kennung);
  return !!m && _ABWERK_LOGIK_IDS_LESEN.has(m[1]);
}
async function _textsatzModuleBelegPruefen(d, opts) {
  _TEXTSATZ_BELEGT.clear();
  _TEXTSATZ_INTERN_VOLL.clear();
  _TEXTSATZ_SIGNIERT_VOLL_LESEN.clear();
  const liste = (d && Array.isArray(d.textsatzModule)) ? d.textsatzModule : [];
  let summen = null;   // einmal je Öffnen gerechnet, erst wenn ein Modul einen Beleg trägt
  for (const m of liste) {
    try {
      const b = m && m.beleg;
      // Derselbe Kettenweg wie die Ladeprüfung aller Typen, kein zweiter Prüfweg.
      const k = await _belegKettePruefenLesen(b, opts);
      if (!k || k.tv.nutzlast.modulTyp !== 'textsatz') continue;
      const { certRes, tv } = k;
      // Die Stufe nach derselben Regel wie im Kern: Geltung der Prüfstelle und Summen der Originalsätze, nicht das Zertifikat allein.
      if (!summen) summen = await _originaleSummenLesen();
      _textsatzBelegtEintragen(tv.nutzlast, _pruefstufeFuerModul(certRes, tv.nutzlast, summen).stufe, (tv.anbieter || {}).anbieterId || null);
    } catch (e) { /* ein Modul, dessen Beleg nicht prüfbar ist, bleibt ohne Zusicherungssätze — nie ein Abbruch */ }
  }
  return _TEXTSATZ_BELEGT.size;
}
/* Ein leerer Satz (genau "") ist erlaubt wie im Kern (_textLeerErlaubt): ein Sprachmodul darf einen Satz der Oberfläche streichen.
   Nur Leerzeichen bleibt „kein Text“; eine Zusicherung oder ein Schutzsatz kommt auch leer nie über ein Modul. */
function _textLeerErlaubt(kennung) {
  return /^strings:[A-Za-z0-9_]+\.text$/.test(kennung) && !_istZusicherungsKennung(kennung) && !_istSchutzKennung(kennung);
}
/* Form eines übersetzten Zusicherungssatzes: dieselben Platzhalter wie das deutsche Original, nicht leer, nicht unplausibel lang. */
function _textsatzZusicherungFormOk(kennung, wert) {
  const original = _abWerkTextLesen(_textsatzSpracheEingebaut(), kennung.slice('strings:'.length, -'.text'.length));
  if (typeof original !== 'string') return true;
  const platzhalter = (t) => (t.match(/\{[^{}]*\}/g) || []).sort().join('|');
  if (platzhalter(wert) !== platzhalter(original)) return false;
  const laenge = wert.trim().length;
  return laenge > 0 && laenge <= original.length * 4 + 60;
}
function textsatzModulPruefen(modul, opt) {
  const vertrauenswuerdig = (opt && opt.vertrauenswuerdig) || false;
  /* Schutz-Wagen (04.10.2026, Spiegel des Kerns): eine geschützte Kennung (SCHUTZ_SCHLUESSEL_LESEN) setzt nur, wessen Herkunft beim
     Öffnen nach INHALT festgestellt wurde — ab Werk (Fingerabdruck gegen REZEPT_FINGERABDRUECKE_LESEN) oder nachgeprüft signiert über die
     eigene Treuhand. Wer das feststellt, ist der Aufrufer (`_textsatzSchutzVertraut`); kein Feld im Modul und keine Sprache entscheidet.
     DEFAULT: nicht vertraut. */
  const schutzVertraut = !!(opt && opt.schutzVertraut === true);
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', texte: null, regeln: null, verworfene };
  if (typeof modul.sprache !== 'string' || !modul.sprache.trim()) return { gueltig: false, grund: 'sprache', texte: null, regeln: null, verworfene };
  if (modul.sprache === _textsatzSpracheEingebaut()) return { gueltig: false, grund: 'reserviert', texte: null, regeln: null, verworfene };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', texte: null, regeln: null, verworfene };
  if (!modul.texte || typeof modul.texte !== 'object') return { gueltig: false, grund: 'texte', texte: null, regeln: null, verworfene };
  const texte = Object.create(null);
  for (const kennung of Object.keys(modul.texte)) {
    const wert = modul.texte[kennung];
    if (typeof wert !== 'string' || (!wert.trim() && !(wert === '' && _textLeerErlaubt(kennung)))) { verworfene.push({ kennung, grund: 'kein-text' }); continue; }
    /* Zuerst die Zusicherung, dann die Bekanntheit — der Grund muss sagen, WARUM abgewiesen
       wurde. `unbekannt` hiesse „die kenne ich nicht"; hier ist sie bekannt und trotzdem tabu. */
    if (_istSchutzKennung(kennung) && !schutzVertraut) { verworfene.push({ kennung, grund: 'schutz' }); continue; }
    if (_istZusicherungsKennung(kennung) && vertrauenswuerdig !== 'signiert') { verworfene.push({ kennung, grund: 'zusicherung' }); continue; }
    if (_istZusicherungsKennung(kennung) && !_textsatzZusicherungFormOk(kennung, wert)) { verworfene.push({ kennung, grund: 'zusicherung-form' }); continue; }
    if (!_textsatzKennungBekannt(kennung)) { verworfene.push({ kennung, grund: 'unbekannt' }); continue; }
    texte[kennung] = wert;
  }
  // Der Kopf ist freiwillig, wie im Kern: ein Modul ohne `regeln` gilt weiter und erbt den
  // eingebauten Satz.
  const regeln = _textsatzRegelnPruefen(modul.regeln, verworfene);
  return { gueltig: true, grund: null, texte, regeln, verworfene };
}

/* Beim Öffnen eines Depots: die Sätze anmelden. Gibt die Zahl der angenommenen Module zurück.
   Ein kaputtes Modul wird übersprungen, nicht geworfen — ein Empfänger, der an einem fremden
   Modul abstürzt, ist schlimmer als einer, der die eingebaute Sprache zeigt. */
function _textsatzModuleAusDepotAnmelden(d) {
  _verwurfSpurZuruecksetzenLesen(['sprache', 'sprache-mitschrift', 'sprache-eingebaut', 'sprache-text']);
  const ziel = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
  _logikModulIdsAusDateiSetzenLesen(ziel);
  const liste = _depotModuleWirksamLesen((ziel && Array.isArray(ziel.textsatzModule)) ? ziel.textsatzModule : []);   // LESE-APP-MODULE-OHNE-WAHL
  const registry = Object.create(null);
  const regelnRegistry = Object.create(null);
  /* Die eingebackene englische Basis (B3-EN-BASIS, 19.09.2026) ist seit S1 leer (null): Englisch hängt ausschließlich an der Mitschrift und an
     den Modulen der geöffneten Datei. Der Zweig bleibt für ein Produkt, das ihr Fach künftig wieder backt. */
  {
    let geprueft = null;
    if (AB_WERK_TEXTSATZ_EN) { try { geprueft = textsatzModulPruefen(AB_WERK_TEXTSATZ_EN, { schutzVertraut: true }); } catch (e) { geprueft = null; } }
    if (geprueft && geprueft.gueltig) {
      registry[AB_WERK_TEXTSATZ_EN.sprache] = Object.assign(registry[AB_WERK_TEXTSATZ_EN.sprache] || Object.create(null), geprueft.texte);
      regelnRegistry[AB_WERK_TEXTSATZ_EN.sprache] = Object.assign(regelnRegistry[AB_WERK_TEXTSATZ_EN.sprache] || Object.create(null), geprueft.regeln);
    } else if (AB_WERK_TEXTSATZ_EN) {
      // Nur ein GEBACKENES, aber ungültiges Fach ist ein Verlust; ein leeres (seit S1 null) ist keiner und hat keine Sprache zu nennen.
      _verwurfSpurLesen('sprache-eingebaut', AB_WERK_TEXTSATZ_EN.sprache, geprueft ? geprueft.grund : 'wirft');
    }
  }
  let n = 0, sprache = null;
  /* DIE AB WERK EINGEBACKENE SPRACHE (16.09.2026, Befund B3 des DoD-Code-Reviews).
     Ein konfektioniertes Produkt backt sein volles Sprachmodul in seinen eigenen
     Quelltext (`AB_WERK_SPRACHE_PRODUKT`) und schreibt es beim Anlegen als
     Mitschrift in die Datei (`data.abWerkMitschrift.sprache`, `_abWerkStrukturInsDepot`
     im Kern). Diese Datei ist alles, was die Lese-App je bekommt — las sie nur
     `data.textsatzModule`, stand die Sprache in der Datei und kam trotzdem nicht an:
     die Bürgerin sah ihr englisches Depot auf Deutsch.

     DIE SAAT STEHT VOR DER SCHLEIFE, nicht dahinter — wörtlicher Spiegel von
     `_textsatzAbWerkRegistrySeed` im Kern: ein Depot-EIGENES Modul überschreibt sein
     Fach danach, wie dort. `_TEXTSATZ_MODUL_SPRACHE` bekommt die Mitschrift nur als
     RÜCKFALL (`sprache` bleibt null, wenn kein eigenes Modul folgt) — `data.textsprache`
     gewinnt weiterhin über beides (`textsatzSpracheAktiv`).

     n ZÄHLT SIE NICHT MIT: der Rückgabewert heißt „so viele Module hat das DEPOT
     mitgebracht" und wird als solcher gemeldet; die Mitschrift ist keine Mitbringsel
     der Bürgerin, sondern die Herkunft ihres Produkts. */
  let abWerkSprache = null;
  try { abWerkSprache = (ziel && ziel.abWerkMitschrift && ziel.abWerkMitschrift.sprache) || null; } catch (_) { abWerkSprache = null; }
  if (abWerkSprache) {
    let geprueft = null;
    // HAFTUNG-SPRACHGRENZE: die Mitschrift einer früher ausgelieferten Fassung trägt ihre Schutztexte, außer den Kennungen, die die Rücknahme-Liste zurückzieht.
    const _laufend = _textsatzSchutzVertraut(abWerkSprache);
    const _schutz = _laufend || _ABWERK_FRUEHER_SCHUTZ_LESEN.has(abWerkSprache);
    try { geprueft = textsatzModulPruefen(abWerkSprache, { schutzVertraut: _schutz }); } catch (e) { geprueft = null; }
    if (geprueft && geprueft.gueltig && geprueft.texte && !_laufend) for (const k of (_ABWERK_FRUEHER_SCHUTZ_LESEN.get(abWerkSprache) || [])) delete geprueft.texte[k];
    if (geprueft && geprueft.gueltig && typeof abWerkSprache.sprache === 'string' && abWerkSprache.sprache.trim()) {
      const s = abWerkSprache.sprache.trim();
      _waehrungNurAusSaatLesen(abWerkSprache, geprueft, s);
      registry[s] = Object.assign(registry[s] || Object.create(null), geprueft.texte);
      regelnRegistry[s] = Object.assign(regelnRegistry[s] || Object.create(null), geprueft.regeln);
      sprache = s;
      // Sprachmodul einer früher ausgelieferten Fassung: seine Schutz-Kennungen gelten nicht (laufende Fassung) — still, ohne Verlustmeldung.
      for (const v of (geprueft.verworfene || [])) if (!(v.grund === 'schutz' && _abWerkHerkunftLesen(abWerkSprache))) _verwurfSpurLesen('sprache-text', s, v.grund);
    } else if (geprueft && geprueft.grund === 'reserviert' && typeof abWerkSprache.sprache === 'string') {
      /* Die Mitschrift in der eingebauten Sprache (Deutsch): ihre TEXTE nimmt die App als „reserviert“ nicht an — sie zeigt
         ihren eigenen Satz. Ihre REGELN schon (05.10.2026, Befund SPRACHREGELN-NICHT-ANGEWENDET): Datumsformat und Trenner
         sind Beschreibung, geschlossen geprüft, und gehören zur Datei, nicht in den Code der App. Ohne Mitschrift gilt das
         neutrale Format, wie im Kern. */
      regelnRegistry[abWerkSprache.sprache.trim()] = _textsatzRegelnPruefen(abWerkSprache.regeln, []);
      _verwurfSpurLesen('sprache-mitschrift', abWerkSprache.sprache, 'reserviert');   // die Texte bleiben verworfen
    } else {
      _verwurfSpurLesen('sprache-mitschrift', abWerkSprache && abWerkSprache.sprache, geprueft ? geprueft.grund : 'wirft');
    }
  }
  const herkunft = Object.create(null);
  for (const m of liste) {
    let geprueft = null;
    const vertrauen = _textsatzModulBelegtInfo(m);
    try { geprueft = textsatzModulPruefen(m, Object.assign(vertrauen ? { vertrauenswuerdig: 'signiert' } : {}, { schutzVertraut: _textsatzSchutzVertraut(m) })); } catch (e) { geprueft = null; }
    if (!geprueft || !geprueft.gueltig) { _verwurfSpurLesen('sprache', m && m.sprache, geprueft ? geprueft.grund : 'wirft'); continue; }
    _waehrungNurAusSaatLesen(m, geprueft, m.sprache);
    for (const v of (geprueft.verworfene || [])) if (!(v.grund === 'schutz' && _abWerkHerkunftLesen(m))) _verwurfSpurLesen('sprache-text', m.sprache, v.grund);
    if (vertrauen) herkunft[m.sprache] = vertrauen;
    registry[m.sprache] = Object.assign(registry[m.sprache] || Object.create(null), geprueft.texte);
    // A479: dieselbe Anmeldung wie bei den Texten, für die Regeln daneben.
    regelnRegistry[m.sprache] = Object.assign(regelnRegistry[m.sprache] || Object.create(null), geprueft.regeln);
    /* Ein Depot-eigenes Modul bestimmt die Sprache — auch gegen die Mitschrift
       (dieselbe Rangfolge wie im Kern: Depot-Modul vor Ab-Werk-Saat). Unter den
       Depot-Modulen gewinnt weiterhin das erste. */
    if (sprache === null || (n === 0 && abWerkSprache)) sprache = m.sprache;
    n++;
  }
  _TEXTSATZ_MODUL_REGISTRY = registry;
  _TEXTSATZ_MODUL_REGELN = regelnRegistry;
  _TEXTSATZ_MODUL_SPRACHE = sprache;
  _textsatzZusicherungHerkunft = herkunft;
  return n;
}
/* KORREKTUR 18.08.2026 (Glied 10). Hier stand „das erste angemeldete Modul gewinnt" — das war
   eine ABWEICHUNG vom Kern, eingebaut in Glied 8 und beim Bau der vier Rot-Belege aufgefallen.
   Der Kern wählt die Sprache über `data.textsprache` (ein Wert IM Depot), nicht über die
   Reihenfolge der Anmeldung. Zwei Regeln über dieselbe Sache wären genau die Sorte Kopie, die
   auseinanderläuft: ein Depot mit zwei Sätzen zeigte in Kern und Lese-App verschiedene Sprachen,
   je nachdem, welches Modul zufällig zuerst im Array steht.
   `_TEXTSATZ_MODUL_SPRACHE` bleibt als Rückfall für ein Depot, das einen Satz mitbringt, aber
   keine Sprache nennt — sonst wäre ein solches Modul stumm, obwohl es angenommen wurde. */
function textsatzSpracheAktiv() {
  let s = '';
  try { s = (data && typeof data.textsprache === 'string') ? data.textsprache.trim() : ''; } catch (_) { s = ''; }
  if (s || _TEXTSATZ_MODUL_SPRACHE) return s || _TEXTSATZ_MODUL_SPRACHE;
  /* KEIN Depot geöffnet (Willkommen, Passwort, QR-Einlass): die Sprache der Seite ist die des Browsers oder
     die Wahl am Umschalter. Ein geöffnetes Depot bringt seine eigene mit (oben) — oder bleibt deutsch. */
  let offen = false;
  try { offen = !!data; } catch (_) { offen = false; }
  return offen ? _textsatzSpracheEingebaut() : vorSpracheAktiv();
}
/* Sprache VOR dem Entschlüsseln (19.09.2026): die Sprache des Browsers, wenn sie angeboten ist (ganz oder ihr Hauptteil, „en-GB“ →
   „en“), unbekannt → die eingebaute Sprache, jede andere → der Rückfall Englisch (U2-ADR-423, Punkt 6: Modulsprache → Englisch →
   Deutsch). Der Umschalter überschreibt das, nur im Speicher (die Lese-Ansicht speichert nichts). Der Kopf der Datei verrät die
   Sprache bewusst nicht — vor dem Entschlüsseln kann sie nur der Browser oder die Person nennen. Angeboten ist, was ein Modul trägt
   (_vorSprachenAngebot, 04.12.2026): eine neue Sprache entsteht ohne Eingriff hier. */
let _vorSprache = null;
function vorSpracheAktiv() {
  const angebot = _vorSprachenAngebot();
  if (_vorSprache && angebot.indexOf(_vorSprache) >= 0) return _vorSprache;
  let l = '';
  try { l = String((typeof navigator !== 'undefined' && navigator && navigator.language) || ''); } catch (_) { l = ''; }
  if (!l) return _textsatzSpracheEingebaut();
  const ganz = l.replace(/_/g, '-').toLowerCase(), haupt = ganz.split('-')[0];
  const treffer = angebot.find((k) => k.toLowerCase() === ganz) || angebot.find((k) => k.toLowerCase() === haupt);
  if (treffer) return treffer;
  return angebot.indexOf(_textsatzRueckfallspracheLesen()) >= 0 ? _textsatzRueckfallspracheLesen() : _textsatzSpracheEingebaut();
}
/* SPRACHMODULE VOR DEM ENTSCHLÜSSELN (30.10.2026, Entscheid A/B/C zu Wagen 5; Spiegel von vorDepotKonfigurationAnwenden im Kern).
   Bis hierher bot die Lese-App vor dem Entschlüsseln nur Deutsch und Englisch an: ein Modul gab es erst aus der geöffneten Datei.
   Jetzt liest sie das Vor-Depot-Bündel wie der Kern (window.__vorDepotKonfiguration, eingebacken in der Region
   AB_WERK_VOR_DEPOT_KONFIGURATION; kein Nachladen, kein Netzabruf) und bietet jede Sprache an, deren Modul diese Kette besteht:
     Zertifikat des Herausgebers (verifiziereProviderCredential) → Modulsignatur (_verifiziereTemplateSignatur) → modulTyp textsatz
     → Prüfstufe intern (_pruefstufeFuerModul, eigene Treuhand) → Form (textsatzModulPruefen).
   Ein Bündel, das an einer Stelle scheitert, fehlt im Angebot und verwirft nur sich selbst. Zusicherungs- und Schutzsätze nimmt die
   Lese-App vor dem Entschlüsseln nicht aus dem Modul (sie fallen auf Englisch mit Kennzeichnung zurück); das Urteil darüber fällt
   wie bisher beim Öffnen einer Datei über deren Beleg. Das Ergebnis lebt nur im Speicher und gilt nur, solange keine Datei offen ist:
   eine geöffnete Datei bringt ihre eigene Sprache mit (textsatzSpracheAktiv), und aus der Datei wird vor dem Entschlüsseln nichts
   gelesen. Proben: tests/lese-app-vor-depot-sprachmodul.test.js. */
const VOR_DEPOT_KONFIGURATION_GLOBAL_LESEN = '__vorDepotKonfiguration';
let _VOR_DEPOT_TEXTSATZ_LESEN = Object.create(null);   // sprache → { texte, regeln }
function _vorDepotBuendelLesen() {
  try {
    const roh = (typeof window !== 'undefined' && window) ? window[VOR_DEPOT_KONFIGURATION_GLOBAL_LESEN] : null;
    return Array.isArray(roh) ? roh : [];
  } catch (_) { return []; }
}
/* Die Kette eines Bündels: Zertifikat des Herausgebers → Modulsignatur. Liefert { gueltig, certRes, nutzlast }; die Prüfstufe prüft
   der Aufrufer, weil sie vom Modul abhängt (Sprachmodule: Originale). Gemeinsam für Sprachmodule und das Ausgabe-Modul. Wer ein
   ungültiges Bündel verwirft, tut das sichtbar am Aufrufer (`if (!tv.gueltig …) continue;`), wo der Klassenwächter es sieht. */
async function _vorDepotBuendelKettePruefen(roh, opts) {
  const nein = { gueltig: false, certRes: null, nutzlast: null };
  const b = typeof roh === 'string' ? JSON.parse(roh) : roh;
  if (!b || typeof b.providerCredentialJws !== 'string' || typeof b.modulSignaturJws !== 'string') return nein;
  const o = Object.assign({}, opts, typeof b.ausstellerZertifikatJws === 'string' ? { ausstellerZertifikatJws: b.ausstellerZertifikatJws } : {});
  const certRes = await verifiziereProviderCredential(b.providerCredentialJws, o);
  if (!certRes || !certRes.gueltig) return nein;
  const tv = await _verifiziereTemplateSignatur(certRes.nutzlast, b.modulSignaturJws, o);
  if (!tv || !tv.gueltig || !tv.nutzlast || typeof tv.nutzlast !== 'object') return nein;
  return { gueltig: true, certRes, nutzlast: tv.nutzlast };
}
