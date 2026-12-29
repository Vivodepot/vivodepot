function _istEigeneTreuhandKette(certRes, blattSubject) {
  return certRes.ausstellerAnbieterTyp === AUSGABESTELLE_ANBIETERTYP
    && EIGENE_AUSGABESTELLEN.includes(certRes.ausstellerAnbieterId)
    && (!certRes.ausstellerRolle || certRes.ausstellerRolle === 'herausgeber')
    && !!blattSubject && typeof blattSubject.anbieterTyp === 'string' && blattSubject.anbieterTyp.startsWith('vivodepot/')
    && !ZWISCHENSTUFEN_ANBIETERTYPEN.includes(blattSubject.anbieterTyp);
}
/* PRÜFER UNTER DER TREUHAND (Zertifikatsweg für externe Prüfer, 19.09.2026, U2-ADR-441): der Regelweg,
   eine Prüfstelle zuzulassen, braucht keine neue Anker-Zeremonie. Die Treuhand (eine Ausgabestelle aus
   EIGENE_AUSGABESTELLEN, vom Anker signiert) stellt der Stelle ein BLATT-Zertifikat mit `rolle: 'pruefer'`
   und `geltung` aus. Die Rolle im Blatt zählt NUR unter der eigenen Treuhand: unter jeder anderen
   Zwischenstufe wäre sie eine Selbstauskunft der Kundin und wird ignoriert; ein Blatt aus `vivodepot/` ist
   kein Prüfer (es ist entweder intern oder gar nichts). Der zweite Weg, eine Prüfstelle als eigene
   Zwischenstufe (`vivodepot/pruefstelle`, Anker-Zeremonie) mit Rolle und Geltungsbereich im
   Zwischenzertifikat, gilt weiter, ist aber nicht nötig. */
function _blattSubject(certRes) {
  return certRes && certRes.nutzlast && (certRes.nutzlast.credentialSubject || (certRes.nutzlast.vc && certRes.nutzlast.vc.credentialSubject)) || null;
}
function _istPrueferUnterTreuhand(certRes) {
  const cs = _blattSubject(certRes);
  return !!cs && cs.rolle === 'pruefer'
    && certRes.ausstellerAnbieterTyp === AUSGABESTELLE_ANBIETERTYP
    && EIGENE_AUSGABESTELLEN.includes(certRes.ausstellerAnbieterId)
    && !certRes.ausstellerRolle
    && typeof cs.anbieterTyp === 'string' && !cs.anbieterTyp.startsWith('vivodepot/');
}
// Der Geltungsbereich steht dort, wo die Rolle steht: im Zwischenzertifikat einer Prüfstelle oder im Blatt unter der Treuhand.
function _prueferGeltung(certRes) {
  if (certRes && certRes.ausstellerRolle === 'pruefer') return certRes.ausstellerGeltung || null;
  const cs = _blattSubject(certRes);
  return _istPrueferUnterTreuhand(certRes) && cs ? (cs.geltung || null) : null;
}
function _modulPruefstufeAusZertifikat(certRes) {
  const cs = certRes.nutzlast && (certRes.nutzlast.credentialSubject || (certRes.nutzlast.vc && certRes.nutzlast.vc.credentialSubject));
  if (certRes.ausstellerAnbieterTyp) {
    if (_istPrueferUnterTreuhand(certRes)) return 'extern-geprueft:pruefer';
    return _istEigeneTreuhandKette(certRes, cs) ? 'intern' : 'extern-geprueft:' + (certRes.ausstellerRolle || 'herausgeber');
  }
  if (cs && cs.anbieterTyp === VIVODEPOT_KERN_ANBIETERTYP) return 'intern';
  return 'extern-ungeprueft';
}

/* ── PRÜFSTELLE: GELTUNGSBEREICH UND BINDUNG AN DIE ORIGINALSÄTZE (19.09.2026) ─────────────────
   Wer ein Sprachmodul mit Zusicherungssätzen bürgt, ist eine Prüfstelle: der Anker zertifiziert sie als
   Zwischenstufe (`vivodepot/pruefstelle`, `rolle: 'pruefer'`, U2-ADR-181). Zwei Ergänzungen, im
   ADR zum Zertifikatsweg entschieden:
   1. GELTUNGSBEREICH im Zwischenzertifikat: `geltung: { modulTypen: [...], sprachen: [...] }`. Die
      Stelle bürgt nur, wo sie zugelassen ist. FEHLT er oder passt er nicht, gilt die Stelle nicht als
      Prüferin: das Modul ist `extern-ungeprueft`. Im Zweifel zu, nicht auf.
   2. BINDUNG AN DIE ORIGINALE: die Nutzlast trägt `originaleSumme: { kern: { de, en }, lesen: { de, en } }` — je
      Basissprache die Prüfsumme der Zusicherungssätze, die die Prüfstelle vor sich hatte (seit U2-ADR-428 trägt ein
      Produkt nur seine Basissprache; 28.09.2026). FEHLT die Summe der Basissprache dieses Produkts: abgelehnt.
      Weicht sie ab (ein Originalsatz wurde geändert), war die Übersetzung nicht für diesen Satz geprüft:
      `extern-ungeprueft`. Die Summen liegen in der signierten Nutzlast — eine nachträgliche Änderung bricht die Signatur.
   Eine reine Entscheidung ohne Zugriff auf das Depot: `_pruefstufeFuerModul` liefert Stufe UND Grund,
   damit jeder, der ein Modul erneut prüft (Einlass, Laden), dieselbe Antwort bekommt. Gründe:
   `kette-ungueltig` (auch abgelaufen oder widerrufen), `geltung-fehlt`, `geltung-ungueltig`,
   `geltung-modultyp`, `geltung-sprache`, `originale-fehlt`, `originale-geaendert`. */
function _geltungPasst(geltung, modul) {
  if (!geltung) return { passt: false, grund: 'geltung-fehlt' };
  const liste = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim() !== '');
  if (typeof geltung !== 'object' || !liste(geltung.modulTypen) || !liste(geltung.sprachen)) return { passt: false, grund: 'geltung-ungueltig' };
  if (!modul || !geltung.modulTypen.includes(modul.modulTyp)) return { passt: false, grund: 'geltung-modultyp' };
  if (typeof modul.sprache === 'string' && !geltung.sprachen.includes(modul.sprache)) return { passt: false, grund: 'geltung-sprache' };
  return { passt: true, grund: null };
}
/* Prüfsumme der Originalsätze DIESER App: SHA-256 (hex) über die kanonische Liste [{k, de, en}] aller
   Zusicherungsschlüssel des Kerns, nach Schlüssel sortiert. Deutsch aus der Ab-Werk-Saat, Englisch aus
   der eingebackenen englischen Saat: dieselben Sätze, die ein Modul übersetzt. */
/* ORIGINALSÄTZE JE BASISSPRACHE (28.09.2026, U2-ADR-441 §4, abgestimmt mit der Gegenlesung). Seit U2-ADR-428 trägt ein
   Produkt nur SEINE Basissprache (AB_WERK_SPRACHE_PRODUKT): privat-de kein Englisch, privat-en kein Deutsch. Die Summe
   läuft darum über die Zusicherungssätze der Basissprache dieses Produkts, und die Sprache steht in der Summe mit. Das
   Werkzeug der Prüfstelle rechnet dieselbe Summe aus der Sprachmoduldatei (tools/lib/originale-summe.js); eine Probe hält
   beide gleich. `texte`/`sprache` nur für Proben — im Betrieb gilt die Basis des Produkts. */
async function _originaleSummeKern(texte, sprache) {
  const t = texte || _sprachBasis() || {};
  const liste = [...ZUSICHERUNGS_SCHLUESSEL_KERN].sort().map((k) => {
    const kennung = 'strings:' + k + '.text';
    return { k, text: t[kennung] === undefined ? null : t[kennung] };
  });
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON({ sprache: sprache || _sprachBasisSprache(), saetze: liste })));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// summen: { app: 'kern' | 'lesen', sprache: <Basissprache>, wert: <Prüfsumme> }. → { stufe, grund }
// Das Modul trägt originaleSumme: { kern: { de, en }, lesen: { de, en } } — FEHLT die Summe der Basissprache, wird es abgelehnt.
function _pruefstufeFuerModul(certRes, modul, summen) {
  if (!certRes || !certRes.gueltig) return { stufe: 'extern-ungeprueft', grund: 'kette-ungueltig' };
  const stufe = _modulPruefstufeAusZertifikat(certRes);
  if (stufe !== 'extern-geprueft:pruefer') return { stufe, grund: null };
  const g = _geltungPasst(_prueferGeltung(certRes), modul);
  if (!g.passt) return { stufe: 'extern-ungeprueft', grund: g.grund };
  if (modul && modul.modulTyp === 'textsatz') {
    const jeApp = modul.originaleSumme && summen ? modul.originaleSumme[summen.app] : null;
    const summe = jeApp && typeof jeApp === 'object' ? jeApp[summen.sprache] : null;
    // Fehlt die Summe der Basissprache DIESES Produkts, wird das Modul abgelehnt, nicht ungeprüft eingelassen (U2-ADR-441 §4).
    if (typeof summe !== 'string' || !summe) return { stufe: 'extern-ungeprueft', grund: 'originale-fehlt', ablehnen: true };
    if (!summen || summe !== summen.wert) return { stufe: 'extern-ungeprueft', grund: 'originale-geaendert' };
  }
  return { stufe, grund: null };
}
/* Wahl statt Schalter (Schutz-Wagen; Entscheidung der Produktverantwortung 04.10.2026: bei jedem Öffnen fragen, nichts
   außerhalb der Datei speichern). Ein Modul, das eine geöffnete Depot-Datei mitbringt und das weder ab Werk noch mit der
   eigenen Auslieferung gekommen noch beim Öffnen nachgeprüft signiert ist, wirkt erst, wenn die Person es in dieser Sitzung
   ausdrücklich wählt: beim Öffnen (erweiterungenWahlZeigen, „nein“ vorgewählt) oder in den Einstellungen. Die Wahl lebt nur
   im Arbeitsspeicher — gewählt heißt: das Objekt ist aus `_DEPOT_NICHT_GEWAEHLT` genommen. Sie wird nie gespeichert und nie
   aus der Datei gelesen; ein Feld, das „gewählt“ behauptet, liest niemand. Wählen kann man nur, solange die Ladeprüfung
   (`_depotModuleBelegPruefen`) und die Schutzliste stehen — ohne beide gäbe eine Wahl Haftung und amtliche Wortlaute frei
   oder ließe ein signiert aussehendes Modul ungeprüft wirken. Dasselbe gilt für den Knopf „Erweiterung aus einer Datei
   einlesen“. `modulEinlassen` bleibt die Prüfstelle für beide Wege und für Proben. */
/* Einlass nur geprüft, signiert, zertifiziert (Entscheidung 28.11.2026): fest an. Keine Wahl für ungeprüfte Module. */
const EINLASS_NUR_GEPRUEFT = true;
function _erweiterungWahlMoeglich() {
  return typeof _depotModuleBelegPruefen === 'function'
    && typeof SCHUTZ_SCHLUESSEL_KERN !== 'undefined' && !!SCHUTZ_SCHLUESSEL_KERN && SCHUTZ_SCHLUESSEL_KERN.size > 0;
}
/* Was beim Öffnen einer Depot-Datei (`depotLaden`) in ihren Modul-Fächern liegt und weder ab Werk (Inhaltsgleichheit)
   noch beim Öffnen nachgeprüft signiert ist, wird hier vermerkt — nach Objekt, nicht nach Inhalt: ein Modul, das
   danach in dieser Sitzung über die Prüfstelle `modulEinlassen` hereinkommt (Weg 1 mit Bestätigung, signierter Weg,
   Proben), ist kein mitgereistes. `depotLaden` beginnt die Menge neu und markiert zweimal (vor und nach
   `depotNormalisieren`, das Modul-Objekte beim Heben ersetzen kann). Die Wahl nimmt ein Objekt heraus
   (`depotModuleWaehlen`); das nächste Öffnen beginnt wieder mit „nicht gewählt“. */
var _DEPOT_NICHT_GEWAEHLT = null;
/* Ab Werk heißt: inhaltsgleich mit einer Nutzlast, die in DIESES Produkt gebacken ist — nie ein Feld, das das Modul
   selbst trägt (`abWerk`, `herkunft`, `ungeprueft`, `pruefstufe` …). Verglichen wird ohne die Felder, die der
   Einlassweg selbst ans Modul schreibt. */
var _ABWERK_FINGERABDRUECKE = null;
const _EINLASS_META_FELDER = Object.freeze(['ungeprueft', 'eingelassenAm', 'anbieterIdGeprueft', 'beleg', 'abWerk', 'pruefstufe', 'anbieterId', 'kaufKennung']);   // kaufKennung: K1b, 16.12.2026
/* SELBSTAUSKUNFT-MARKE-UEBERLEBT-EINLASS (05.10.2026, geschlossen 07.11.2026): Vertrauensfelder, die ein Modul über sich selbst
   behaupten kann und die `modulEinlassen` verwirft. `pruefstufe` setzt allein der geprüfte Zweig; `signiert` und `verifiziert`
   liest heute keine Stelle eines Moduls, sie überleben den Einlass trotzdem nicht. Probe: tests/einlass-selbstauskunft-neutral.test.js. */
// `zutatenliste` (09.12.2026): die Liste der Bausteine schreibt allein depotAnlegen aus dem eigenen Bau; ein Modul bringt keine mit.
const _EINLASS_SELBSTAUSKUNFT_VERWORFEN = Object.freeze(['pruefstufe', 'signiert', 'verifiziert', 'zutatenliste', 'kaufKennung']);
function _modulFingerabdruck(m) {
  const ohneMeta = (o) => {
    if (Array.isArray(o)) return o.map(ohneMeta);
    if (!o || typeof o !== 'object') return o;
    /* V-06-Nachtrag (14.12.2026): ohne Prototyp, damit ein eigener Schlüssel „__proto__“ (JSON.parse legt ihn an) mitzählt; mit `{}`
       setzte die Zuweisung den Prototyp, und der Schlüssel fiel aus dem Abdruck. Probe: tests/migrationswurf-module-nicht-gewaehlt.test.js. */
    const raus = Object.create(null);
    for (const k of Object.keys(o).sort()) raus[k] = ohneMeta(o[k]);
    return raus;
  };
  try {
    const kopie = Object.create(null);
    for (const k of Object.keys(m)) kopie[k] = m[k];
    for (const f of _EINLASS_META_FELDER) delete kopie[f];
    return JSON.stringify(ohneMeta(kopie));
  } catch (e) { return null; }
}
function _abWerkFingerabdruecke() {
  if (_ABWERK_FINGERABDRUECKE) return _ABWERK_FINGERABDRUECKE;
  const menge = new Set();
  const nimm = (x) => {
    if (Array.isArray(x)) { for (const y of x) nimm(y); return; }
    if (x && typeof x === 'object') { const f = _modulFingerabdruck(x); if (f) menge.add(f); }
  };
  const quellen = [
    () => AB_WERK_SPRACHE_PRODUKT, () => AB_WERK_SPRACHANGEBOT_QUELLEN, () => AB_WERK_BEREICH_QUELLEN, () => AB_WERK_LOGIK_MODUL_QUELLEN,
    () => AB_WERK_VORLAGEN_QUELLEN, () => AB_WERK_WIZARD_QUELLEN, () => AB_WERK_SITUATIONEN_QUELLEN, () => AB_WERK_ANGEHOERIGEN_QUELLEN,
    () => AB_WERK_RECHTSRAUM_PRODUKT, () => AB_WERK_BRANDING_PRODUKT, () => AB_WERK_DOKUMENT_MODULE, () => AB_WERK_STANDARD_VORLAGEN,
    () => AB_WERK_FORMATMODUL_QUELLEN,
  ];
  for (const q of quellen) { try { nimm(q()); } catch (e) { /* nicht in diesem Produkt gebacken */ } }
  _ABWERK_FINGERABDRUECKE = menge;
  return menge;
}
/* Ab Werk für die HERKUNFT: laufende Fassung (_abWerkGleich) oder eine früher ausgelieferte (beim Öffnen gemessen). Für den Schutz gilt
   allein die laufende Fassung bzw. die nachgeprüfte Signatur (_textsatzPruefstufeFuerSchutz). */
let _ABWERK_FRUEHER = null;
function _abWerkHerkunft(m) {
  return _abWerkGleich(m) || (!!m && typeof m === 'object' && !!_ABWERK_FRUEHER && _ABWERK_FRUEHER.has(m));
}
function _abWerkGleich(m) {
  if (m && typeof m === 'object' && _ABWERK_BELEGT && _ABWERK_BELEGT.has(m)) return true;
  const f = _modulFingerabdruck(m);
  return !!f && _abWerkFingerabdruecke().has(f);
}
/* „Ab Werk“ heißt auch: inhaltsgleich mit einer Nutzlast IRGENDEINES Vivodepot-Rezepts (Entscheidung der Gegenlesung,
   04.10.2026; B13: eine Privat-Datei bringt Auszüge mit, die im Pro-Produkt nicht gebacken sind; ein englisches Depot im
   deutschen Produkt seine Mitschrift). Gemessen wird beim Öffnen, asynchron (WebCrypto): SHA-256 über die kanonische Form
   ohne die Einlass-Felder, gegen REZEPT_FINGERABDRUECKE_KERN (erzeugt aus tools/lib/vier-produkte.js). Ein Feld im Modul,
   das einen Fingerabdruck behauptet, liest niemand. */
var _ABWERK_BELEGT = null;
/* HAFTUNG-SPRACHGRENZE (06.10.2026): die früher ausgelieferten Nutzlasten, deren geschützte Texte weiter gelten, je Nutzlast mit den
   Kennungen, die die Rücknahme-Liste zurückzieht (leer, wenn keine; Weg A je Kennung, 08.10.2026). `var`, weil die Ab-Werk-Saat schon
   vor dieser Zeile läuft. Gelesen allein von _textsatzAbWerkRegistrySeed. */
var _ABWERK_FRUEHER_SCHUTZ = null;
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
   Erscheinungsbild). Quelle im Kern: die eingebackene Vor-Depot-Konfiguration nach modulEinlassenGeprueft (_vorDepotZielGecached).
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
function _abWerkModulQuelle() {
  const z = _vorDepotZielGecached;
  const raus = [];
  if (z && typeof z === 'object') for (const reg of EINLASS_REGISTER) for (const m of (Array.isArray(z[reg.slot]) ? z[reg.slot] : [])) raus.push(m);
  return raus;
}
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
      if (!((eigen && eigen.has(fp)) || _fingerabdruckBekannt(REZEPT_FINGERABDRUECKE_KERN, fp))) continue;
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
const MITSCHRIFT_TYP_OHNE_EINLASSFACH = Object.freeze({ dokumentModule: 'dokumentModul', rechtsraumModule: 'rechtsraumTextsatz', standardVorlagen: 'standardVorlage' });
async function _depotModuleAbWerkPruefen(d, neu, opts) {
  if (neu || !_ABWERK_BELEGT) _ABWERK_BELEGT = new WeakSet();
  if (neu || !_ABWERK_FRUEHER) _ABWERK_FRUEHER = new WeakSet();
  if (neu || !_ABWERK_FRUEHER_SCHUTZ) _ABWERK_FRUEHER_SCHUTZ = new WeakMap();
  if (!d || typeof d !== 'object') return;
  const kandidaten = [];
  const fachVon = new Map();   // Fach des Moduls: sein modulTyp muss zu diesem Fach passen (Mitschrift: irgendein Fach)
  for (const reg of EINLASS_REGISTER) for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) { kandidaten.push(m); if (m && typeof m === 'object') fachVon.set(m, reg); }
  const mitschriftFach = new WeakSet();
  const ms = d.abWerkMitschrift;
  if (ms && typeof ms === 'object') {
    for (const k of Object.keys(ms)) {
      const v = ms[k];
      for (const m of (Array.isArray(v) ? v : [v])) { kandidaten.push(m); if (m && typeof m === 'object' && typeof m.modulTyp === 'string' && _eigenerWert(MITSCHRIFT_TYP_OHNE_EINLASSFACH, k) === m.modulTyp) mitschriftFach.add(m); }
    }
  }
  let manifeste = { eigen: new Set(), module: new Set(), gueltig: [] };
  try { manifeste = await _releaseManifesteGeprueft(d, opts); } catch (_) { /* nicht prüfbar: kein Manifest */ }
  if (manifeste.gueltig.length || Array.isArray(d.releaseManifeste)) d.releaseManifeste = manifeste.gueltig.slice();   // Mitschrift: nur gültige, der eigene Platz eingeschlossen
  const fachPasst = (m) => { const r = _einlassRegisterFuer(m.modulTyp); return r ? (!fachVon.has(m) || fachVon.get(m) === r) : mitschriftFach.has(m); };
  for (const m of kandidaten) {
    if (!m || typeof m !== 'object' || _ABWERK_BELEGT.has(m)) continue;
    /* Eine FRÜHER ausgelieferte Nutzlast (Beleg mit Herkunftspaar, ABWERK_FRUEHERE_FASSUNGEN_KERN) ist ab Werk für die HERKUNFT —
       Sperre, Zählung, Saat, Marke —, nicht für den Schutz: Schutz-Kennungen kommen weiter aus der laufenden Fassung
       (Befunde MITSCHRIFT-AB-WERK-NACH-POSITION und ABWERK-ABDRUCK-VERLUST-ZWISCHEN-FASSUNGEN, 05.10.2026). Ausnahme allein für die
       Mitschrift in der Sprache, die das Produkt nicht trägt (HAFTUNG-SPRACHGRENZE): _ABWERK_FRUEHER_SCHUTZ, mit den zurückgezogenen Kennungen. */
    try {
      const fp = await _modulRezeptFingerabdruck(m);
      if (_fingerabdruckBekannt(REZEPT_FINGERABDRUECKE_KERN, fp)) {
        // Die Rücknahme gilt zuerst: Ein zurückgezogener Abdruck ist eine FRÜHERE Fassung, auch wenn ihn die eingefrorene Liste nennt.
        const zurueck = _fingerabdruckZurueckgezogen(ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN, fp);
        if (!zurueck.length) _ABWERK_BELEGT.add(m);
        else { _ABWERK_FRUEHER.add(m); _ABWERK_FRUEHER_SCHUTZ.set(m, zurueck); }
      }
      // Laufend macht nur das Manifest des eigenen Platzes. Ein Manifest aus der Datei belegt eine FRÜHER ausgelieferte Fassung: Für sie gilt die
      // Rücknahme-Liste, sonst brächte ein altes Manifest zurückgezogene Schutztexte wieder (Befund MANIFEST-HEBT-RUECKNAHME-AUF, 20.12.2026).
      else if (_fingerabdruckHexGueltig(fp) && manifeste.eigen.has(fp) && fachPasst(m)) _ABWERK_BELEGT.add(m);
      // Das Fach muss auf beiden Wegen passen: Auch ein ausgeliefertes Modul gilt in einem fremden Fach nicht als ab Werk.
      else if (fachPasst(m) && (_fingerabdruckBekannt(ABWERK_FRUEHERE_FASSUNGEN_KERN, fp) || (_fingerabdruckHexGueltig(fp) && manifeste.module.has(fp)))) {
        _ABWERK_FRUEHER.add(m);
        _ABWERK_FRUEHER_SCHUTZ.set(m, _fingerabdruckZurueckgezogen(ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN, fp));
      }
    } catch (_) { /* nicht prüfbar: nicht ab Werk */ }
  }
  await _bereichsDefinitionenPruefen(d, neu);
}
/* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (11.10.2026) — die Fächer `bereich` und `bereichsErsatz` der Mitschrift. Die Mitschrift
   steht in der Datei. Ein Bereichs-Modul dort ist nicht die Template-Datei eines Rezepts: das Produkt schreibt je Bereich die
   Definition mit seinen Beschriftungen, und der Bereichsersatz ist gar kein Modul. Dazu hat jedes bis v923 ausgelieferte Produkt, das
   eine Datei öffnete, seine eigenen Beschriftungen in ihre Definitionen geschrieben (Sprache, Wortlaut, aufgelöster Markenname); volle
   Definitionen gibt es darum in mehr Fassungen, als sich aufzählen lassen. Gemessen ändert das Öffnen nur die Werte von `label`,
   `hint` und `beispiel`. Darum zwei Mengen, erhoben aus den ausgelieferten Ständen, nie von Hand:
     STRUKTUR  SHA-256 über { art: 'bereichsstruktur', id, definition } — die Definition mit geleerten Texten (die Eigenschaft bleibt);
     TEXT      je Text SHA-256 über { art: 'bereichstext', id, ort, schluessel, text } — `ort` ist die Kette der Kennungen der
               umschließenden Objekte (`id`, sonst `format`, sonst `wert`), ohne Listenplätze.
   Ausgeliefert ist eine Definition, wenn ihre Struktur in der einen UND jeder ihrer Texte in der anderen Menge steht. Art und Kennung
   gehen in die Bytes ein; ein Text gilt nur für diesen Bereich, diese Stelle und diese Eigenschaft. Eine Datei kann so an einer Stelle
   höchstens den Wortlaut einer anderen ausgelieferten Fassung oder Sprache zeigen — eigenen Text, eigene Felder oder eine eigene
   Struktur bringt sie nicht ein. Ein Treffer heißt „so hat Vivodepot diesen Bereich ausgeliefert“, nicht „ab Werk“: gesät wird weiter
   mit abWerk: false, und _abWerkGleich kennt diese Mengen nicht. Probe: tests/mitschrift-bereich-nach-inhalt.test.js. */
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
/* Die Definitionen DIESER Datei, deren Abdruck beim Öffnen in der Menge stand, und die, die das Produkt in dieser Sitzung selbst aus
   seinen Konstanten in die Datei geschrieben hat. `var`, weil die Ab-Werk-Saat schon vor dieser Zeile läuft. */
var _BEREICHSDEFINITION_AUSGELIEFERT = null;
function _bereichsDefinitionAusgeliefert(definition) {
  return !!definition && typeof definition === 'object' && !!_BEREICHSDEFINITION_AUSGELIEFERT && _BEREICHSDEFINITION_AUSGELIEFERT.has(definition);
}
function _bereichsDefinitionVomProduktGeschrieben(definition) {
  if (!definition || typeof definition !== 'object') return;
  if (!_BEREICHSDEFINITION_AUSGELIEFERT) _BEREICHSDEFINITION_AUSGELIEFERT = new WeakSet();
  _BEREICHSDEFINITION_AUSGELIEFERT.add(definition);
}
/* Die Definitionen der beiden Fächer, je Kennung: [[id, definition], …]. Der EINE Leser beider Fächer für die Inhaltsprüfung. */
function _mitschriftBereichsDefinitionen(d) {
  const raus = [];
  const reinesObjekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
  const ms = d && d.abWerkMitschrift;
  if (!reinesObjekt(ms)) return raus;
  for (const m of (Array.isArray(ms.bereich) ? ms.bereich : [])) {
    if (!reinesObjekt(m) || !reinesObjekt(m.bereiche)) continue;
    for (const id of Object.keys(m.bereiche)) raus.push([id, m.bereiche[id]]);
  }
  const e = ms.bereichsErsatz;
  if (reinesObjekt(e) && reinesObjekt(e.neu)) for (const id of Object.keys(e.neu)) raus.push([id, e.neu[id]]);
  return raus;
}
async function _bereichsDefinitionenPruefen(d, neu) {
  if (neu || !_BEREICHSDEFINITION_AUSGELIEFERT) _BEREICHSDEFINITION_AUSGELIEFERT = new WeakSet();
  for (const [id, definition] of _mitschriftBereichsDefinitionen(d)) {
    if (!definition || typeof definition !== 'object' || _BEREICHSDEFINITION_AUSGELIEFERT.has(definition)) continue;
    try {
      const f = _bereichsDefinitionFormen(id, definition);
      const struktur = await _bereichsAbdruck(f.struktur);
      const texte = await Promise.all(f.texte.map(_bereichsAbdruck));
      if (_bereichsDefinitionUrteil(BEREICHSSTRUKTUREN_AUSGELIEFERT_KERN, BEREICHSTEXTE_AUSGELIEFERT_KERN, struktur, texte)) _BEREICHSDEFINITION_AUSGELIEFERT.add(definition);
    } catch (_) { /* nicht prüfbar: nicht ausgeliefert */ }
  }
}
/* Die EINE Entscheidung, ob ein Modul aus einem Depot-Fach wirkt: gesperrt ist, was beim Öffnen markiert wurde. Ein
   selbst erklärtes „signiert“ zählt als unsigniert; nachgeprüft wird die Signatur beim Öffnen bis zum Schutz-Wagen nur
   für Textsatz-Module (`_textsatzModuleBelegPruefen`). */
/* Die Auslieferung einer Institution bringt ihre Module als Vor-Depot-Konfiguration neben der Anwendung mit
   (vorabkonfiguration.js, beim Start gegen den Anker geprüft, vorDepotKonfigurationAnwenden). Was inhaltsgleich mit einem
   dieser angenommenen Module ist, wurde mit DIESER Anwendung ausgeliefert und wird nicht gesperrt. Gelesen wird nur, was
   der Start selbst angenommen hat (_vorDepotZielGecached), nie ein Feld im Modul. */
function _vorDepotGleich(m) {
  try {
    const ziel = (typeof _vorDepotZielGecached !== 'undefined') ? _vorDepotZielGecached : null;
    if (!ziel || !m || typeof m !== 'object') return false;
    const fp = _modulFingerabdruck(m);
    if (!fp) return false;
    for (const reg of EINLASS_REGISTER) {
      for (const v of (Array.isArray(ziel[reg.slot]) ? ziel[reg.slot] : [])) {
        if (v && typeof v === 'object' && _modulFingerabdruck(v) === fp) return true;
      }
    }
  } catch (_) { /* nicht prüfbar: nicht ausgenommen */ }
  return false;
}
/* ALTE AB-WERK-KOPIEN BEIM ÖFFNEN ERSETZEN (E4, Entscheidung der Produktverantwortung 04.10.2026; Befunde der Stufen 87 und 81).
   Eine Kopie eines Ab-Werk-Logikmoduls, die eine frühere Fassung beim Anlegen oder Migrieren in die Datei geschrieben hat, verdeckt
   das Modul des Produkts (eigene Module gewinnen bei gleicher Kennung, `_logikModuleAlle`). Ersetzt wird sie still, mit Vermerk,
   aber NUR, wenn ihr Inhalt (SHA-256 ohne die Einlass-Felder, `_modulRezeptFingerabdruck`) einer früher AUSGELIEFERTEN Ab-Werk-Fassung
   entspricht (ABWERK_FRUEHERE_FASSUNGEN_KERN, erzeugt aus den ausgelieferten Artefakten) UND das öffnende Produkt ein Modul derselben
   Kennung selbst trägt. Nie nach einem Feld des Moduls, nie nach der Kennung allein: eine veränderte Kopie oder eine ohne Treffer
   bleibt. Asynchron (WebCrypto), darum im Öffnen-Weg nach depotNormalisieren, nicht darin. */
var _abWerkErsetztNamen = [];
async function _alteAbWerkKopienErsetzen(ziel) {
  const ersetzt = [];
  if (!ziel || typeof ziel !== 'object' || !Array.isArray(ziel.logikModule) || !ziel.logikModule.length) return ersetzt;
  const traegt = new Map();
  try { for (const m of (Array.isArray(AB_WERK_LOGIK_MODUL_QUELLEN) ? AB_WERK_LOGIK_MODUL_QUELLEN : [])) if (m && typeof m.id === 'string') traegt.set(m.id, m); } catch (_) { return ersetzt; }
  if (!traegt.size) return ersetzt;
  const bleiben = [];
  for (const m of ziel.logikModule) {
    let raus = false;
    try {
      if (m && typeof m === 'object' && typeof m.id === 'string' && traegt.has(m.id)
        && _fingerabdruckBekannt(ABWERK_FRUEHERE_FASSUNGEN_KERN, await _modulRezeptFingerabdruck(m))) raus = true;
    } catch (_) { raus = false; }
    if (raus) {
      const t = traegt.get(m.id);
      ersetzt.push({ id: m.id, name: anzeigeName(t && t.titel, STRINGS.anzeigeSammelModul) });
    } else bleiben.push(m);
  }
  if (ersetzt.length) ziel.logikModule = bleiben;
  return ersetzt;
}
/* LADEPRÜFUNG FÜR ALLE MODULTYPEN (Schutz-Wagen S1, 04.10.2026; Befund SELBST-EINLASS, Fund F1). Beim Öffnen wird für jedes
   Modul jedes EINLASS_REGISTER-Fachs, das einen `beleg` mitführt, die Kette erneut offline gegen den eingebauten Anker geprüft —
   derselbe Weg wie beim Einlassen (`modulEinlassenGeprueft`: verifiziereProviderCredential mit Widerrufsliste,
   _verifiziereTemplateSignatur, _pruefstufeFuerModul). Gilt nur, wenn die signierte Nutzlast zum Fach passt
   (_einlassRegisterFuer(modulTyp)) und INHALTSGLEICH mit dem gespeicherten Modul ist (_modulFingerabdruck, ohne die Einlass-Felder).
   Das Ergebnis lebt nur im Arbeitsspeicher, je Modul-Objekt; kein Feld im Modul (`ungeprueft`, `pruefstufe`, `anbieterIdGeprueft`,
   `signiert` …) wird dafür gelesen. Wer Vertrauen oder Herkunft entscheidet, fragt `modulBelegGeprueft(m)`. */
let _MODUL_BELEG_GEPRUEFT = new WeakMap();
/* Schutz-Wagen S6 (05.10.2026): je Modul-Objekt der Inhalts-Fingerabdruck zur Prüfzeit. Das Ergebnis gilt nur, solange das Objekt
   noch diesen Inhalt trägt; ein danach an Ort und Stelle geändertes Modul (Hebung, Bearbeitung) verliert es. */
let _MODUL_BELEG_FP = new WeakMap();
/* U2-ADR-499 Punkt 3: der Name der Herausgeberin in der Anzeige kommt aus dem Zertifikat, das Ladeprüfung oder Einlass gerade
   geprüft haben, nie aus dem Modul oder der Depot-Datei. Probe zur Anzeige der Prüfstufe eines Moduls. */
function _herausgeberNameAusZertifikat(cs) {
  const n = cs && typeof cs.anbieterName === 'string' ? cs.anbieterName.trim() : '';
  return n || null;
}
function _modulBelegMerken(m, r, fp) { _MODUL_BELEG_GEPRUEFT.set(m, Object.freeze(r)); _MODUL_BELEG_FP.set(m, fp || _modulFingerabdruck(m)); }
/* Warum ein Beleg beim Öffnen nicht mehr trägt (U2-ADR-499): Kette der Signierstelle widerrufen oder abgelaufen, mit Datum. Nur im
   Speicher, je Modul-Objekt, je Öffnen neu; gelesen von der Zeile der Erweiterung (`modulBelegVerlust`). */
let _MODUL_BELEG_VERLUST = new WeakMap();
function modulBelegVerlust(m) {
  return (m && typeof m === 'object' && _MODUL_BELEG_VERLUST && _MODUL_BELEG_VERLUST.get(m)) || null;
}
function _modulBelegVerlustMerken(m, verlust) {
  if (verlust && (verlust.widerrufen || verlust.abgelaufen)) _MODUL_BELEG_VERLUST.set(m, Object.freeze({ widerrufen: !!verlust.widerrufen, abgelaufen: !!verlust.abgelaufen, bis: verlust.bis || null }));
}
/* Der Schlüssel des Kaufbelegs ist widerrufen (K1b Schritt 1b): das Modul wirkt nicht, die Zeile sagt, dass der Beleg erneuert werden
   muss; die Angaben bleiben. Ein anderer Grund als eine Rückgabe. */
function _kaufbelegErneuernMerken(m) {
  _MODUL_BELEG_VERLUST.set(m, Object.freeze({ kaufbeleg: 'erneuern', widerrufen: false, abgelaufen: false, bis: null }));
}
/* Die Erweiterung wirkt weiter, ihre Zertifikate gelten heute nicht mehr: die Anzeige sagt es, die Person entscheidet (U2-ADR-186).
   Ein Widerruf der Herausgeberin geht vor, sonst der Ablauf, gleich welches der beiden Zertifikate er trifft. */
function _modulBelegHinweisMerken(m, herausgeber, signierstelle) {
  if (herausgeber && herausgeber.widerrufen) { _MODUL_BELEG_VERLUST.set(m, Object.freeze({ wirkt: true, widerrufen: true, abgelaufen: false, bis: null })); return; }
  const ab = [herausgeber, signierstelle].find((v) => v && v.abgelaufen);
  if (ab) _MODUL_BELEG_VERLUST.set(m, Object.freeze({ wirkt: true, widerrufen: false, abgelaufen: true, bis: ab.bis || null }));
}
/* Nur die Öffnen-Wege rufen diese Prüfung, der Einlass nie (dort gilt die Kette von heute). Ist die Herausgeberin widerrufen, trägt die
   Signatur der Signierstelle, die ein anderer Schlüssel gesetzt hat; ohne sie nur ein Eintrag in PRUEFVERMERK_BESTAND.
   `herausgeber`: was die Person dazu erfährt. */
async function _belegKettePruefen(beleg, opts) {
  const b = beleg;
  if (!b || typeof b !== 'object' || typeof b.providerCredentialJws !== 'string' || typeof b.modulSignaturJws !== 'string') return null;
  const o = Object.assign({}, opts, typeof b.ausstellerZertifikatJws === 'string' ? { ausstellerZertifikatJws: b.ausstellerZertifikatJws } : {});
  const heute = await verifiziereProviderCredential(b.providerCredentialJws, o);
  let certRes = heute;
  let herausgeber = null;
  if (!heute || !heute.gueltig) {
    const streng = await _zertifikatFuerBestand(b.providerCredentialJws, o, false);
    certRes = streng;
    if (!streng || !streng.gueltig) {
      certRes = await _zertifikatFuerBestand(b.providerCredentialJws, o, true);
      if (!certRes || !certRes.gueltig) return null;
      if (!(await _bestandGelistet(b.modulSignaturJws, certRes, opts))) {
        if (!streng || !streng.widerrufen) return null;
        certRes = await _zertifikatFuerBestand(b.providerCredentialJws, Object.assign({}, o, { widerrufsListe: [] }), false);
        if (!certRes || !certRes.gueltig || !(await _signierstelleVermerkPruefen(b, certRes, opts, true)).gueltig) return null;
      }
    }
    // Der Widerruf aus der zurückgerechneten Prüfung: heute kann ein abgelaufenes Zertifikat der Ausgabestelle ihn verdecken.
    const widerrufen = !!((heute && heute.widerrufen) || (streng && streng.widerrufen));
    const ende = _fruehestesEnde([_ketteEnde(o.ausstellerZertifikatJws ? [b.providerCredentialJws, o.ausstellerZertifikatJws] : [b.providerCredentialJws]),
      _ankerEnde(o.ausstellerZertifikatJws || b.providerCredentialJws, o)]);
    herausgeber = { widerrufen, abgelaufen: !widerrufen, bis: ende === null ? null : new Date(ende).toISOString() };
  }
  if (!certRes || !certRes.gueltig) return null;
  const tv = await _verifiziereTemplateSignatur(certRes.nutzlast, b.modulSignaturJws, _bestandZeit(_ketteEnde([b.modulSignaturJws]), o));
  if (!tv || !tv.gueltig || !tv.nutzlast || typeof tv.nutzlast !== 'object') return null;
  return { certRes, tv, herausgeber };
}
async function _modulBelegNachpruefen(m, reg, opts) {
  if (!m || typeof m !== 'object' || !reg) return null;
  const k = await _belegKettePruefen(m.beleg, opts);
  if (!k) return null;
  if (_einlassRegisterFuer(k.tv.nutzlast.modulTyp) !== reg) return null;
  const fp = _modulFingerabdruck(m);
  if (!fp || fp !== _modulFingerabdruck(k.tv.nutzlast)) return null;
  const stufe = _pruefstufeFuerModul(k.certRes, k.tv.nutzlast, { app: 'kern', sprache: _sprachBasisSprache(), wert: await _originaleSummeKern() });
  if (!stufe || stufe.ablehnen) return null;
  // Altbestand (29.11.2026): ein Beleg ohne Signatur der Signierstelle trägt nicht mehr; das Modul bleibt in der Datei, wirkt aber nicht.
  const nurGeprueft = await _einlassNurGeprueft(m.beleg, k.certRes, k.tv.nutzlast, stufe.stufe, opts, true);
  if (!nurGeprueft.ok) { _modulBelegVerlustMerken(m, nurGeprueft.verlust); return null; }
  // Kaufbeleg (K1b Schritt 1b): die Pflicht aus der nachgeprüften Nutzlast, nie aus der Kopie; der gespeicherte Beleg wird samt
  // Bündel-Bindung und Rückgabeliste neu gerechnet. Die Kennung gilt nur aus dem Beleg: steht sie ohne gültigen Beleg da oder
  // weicht sie von ihm ab, wirkt das Modul nicht (nicht gewählt, gemeldet); seine Angaben bleiben in der Datei.
  const kaufPflicht = _kaufbelegPflichtLesen(k.tv.nutzlast);
  if (kaufPflicht === 'fehlerhaft') return null;
  const kauf = await _kaufbelegPruefen(m.beleg, opts);
  if (kauf.grund === 'kaufbeleg-widerrufen') _kaufbelegErneuernMerken(m);
  if (kauf.vorhanden && !kauf.gueltig) return null;
  if (kaufPflicht === true && !kauf.gueltig) return null;
  if ('kaufKennung' in m && (!kauf.gueltig || m.kaufKennung !== kauf.kaufKennung)) return null;
  _modulBelegHinweisMerken(m, k.herausgeber, nurGeprueft.verlust);
  if (await _rememberOffice(k.tv.anbieter, opts)) _MODULE_OFFICE.set(m, k.tv.anbieter);
  return { stufe: nurGeprueft.stufe, anbieterId: (k.tv.anbieter || {}).anbieterId || null, herausgeberName: _herausgeberNameAusZertifikat(k.tv.anbieter) };
}
async function _depotModuleBelegPruefen(d, neu, opts) {
  if (neu || !_MODUL_BELEG_GEPRUEFT) { _MODUL_BELEG_GEPRUEFT = new WeakMap(); _MODUL_BELEG_FP = new WeakMap(); _MODUL_BELEG_VERLUST = new WeakMap(); }
  if (!d || typeof d !== 'object') return 0;
  let n = 0;
  for (const reg of EINLASS_REGISTER) {
    for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
      if (!m || typeof m !== 'object' || !m.beleg || modulBelegGeprueft(m)) continue;
      try { const r = await _modulBelegNachpruefen(m, reg, opts); if (r) { _modulBelegMerken(m, r); n++; } }
      catch (_) { /* nicht prüfbar: ohne Beleg */ }
    }
  }
  return n;
}
/* VORLAGE-WIDERRUF-NICHT-NACHGEPRUEFT (06.11.2026): eine eingelesene Vorlage trägt ihren Beleg (`beleg`: Zertifikat und
   signiertes Template). Beim Öffnen wird er wie der Modul-Beleg nachgeprüft; steht der Herausgeberschlüssel oder das Zertifikat
   inzwischen auf der Widerrufsliste, gilt die Vorlage als widerrufen. Gehalten wird das nur im Speicher, nie in die Datei
   geschrieben: jedes Öffnen prüft neu, und ein Widerruf, der zurückgenommen wird, verschwindet beim nächsten Öffnen.
   Eine Fassung in PRUEFVERMERK_BESTAND trifft der Widerruf nicht. Nur ein Widerruf zählt; abgelaufen hat seinen eigenen Weg (`_vorlageAbgelaufen`), ein anders ungültiger Beleg bleibt wie
   bisher. Probe: tests/vorlage-widerruf-beim-oeffnen.test.js. */
let _VORLAGE_WIDERRUF_BEIM_OEFFNEN = new WeakMap();
/* Die Kette einer Vorlage, die schon im Depot liegt. Widerruf und Ankerende treffen eine Fassung nicht, die in PRUEFVERMERK_BESTAND steht. */
async function _vorlagenKetteImBestand(zertifikatJws, templateJws, opts) {
  const k = await verifiziereTemplateKette(zertifikatJws, templateJws, opts);
  if (!k || k.gueltig || (k.abgelaufen && !k.widerrufen && k.templateOk)) return k;
  const zert = await _zertifikatFuerBestand(zertifikatJws, opts, true);
  if (!zert || !zert.gueltig || !(await _bestandGelistet(templateJws, zert, opts))) return k;
  return _verifiziereTemplateSignatur(zert.nutzlast, templateJws, _bestandZeit(_ketteEnde([templateJws]), opts));
}
/* The signed template and the certificate of an entry, as the check just found them: from the opening, the import or a request, only in memory. Whoever
   needs the names or the office of a template asks here, never the entry. */
const _TEMPLATE_CHECKED = new WeakMap(), _PLAN_CHECKED = new WeakMap(), _TEMPLATE_OFFICE_REVOKED = new WeakSet();
function _rememberCheckedTemplate(v, k) {
  if (k && (k.gueltig || k.templateOk) && k.nutzlast && k.anbieter) _TEMPLATE_CHECKED.set(v, Object.freeze({ nutzlast: k.nutzlast, anbieter: k.anbieter }));
  else _TEMPLATE_CHECKED.delete(v);
  if (k && k.grund === 'zertifikat-ungueltig:anbieter-widerrufen') _TEMPLATE_OFFICE_REVOKED.add(v); else _TEMPLATE_OFFICE_REVOKED.delete(v);
}
/* WHICH OFFICE (addendum 2026-12-24 to U2-ADR-366). The identifier of an office comes from its name; two offices of the same name may carry the same one.
   What tells them apart is the key in the checked certificate. An office that got a new key names the earlier ones in its new certificate
   (`earlierKeys`, fingerprints after RFC 7638); only the issuer writes them, from its register. A revoked key does not count.
   Kept per certificate subject, only in memory. Test: tests/provider-id-duplicate.test.js. */
const _OFFICE_KEYS = new WeakMap();
async function _rememberOffice(cs, opts) {
  if (!cs || !cs.publicKeyJwk) return null;
  const widerrufen = (opts && opts.widerrufsListe) || WIDERRUFS_LISTE;
  const fruehere = (Array.isArray(cs.earlierKeys) ? cs.earlierKeys : []).filter((x) => x && widerrufen.indexOf(x) < 0);
  const schluessel = await _jwkThumbprint(cs.publicKeyJwk);
  if (!schluessel) return null;
  const s = Object.freeze({ schluessel, fruehere: Object.freeze(fruehere) });
  _OFFICE_KEYS.set(cs, s);
  return s;
}
// `neu` may act for `alt`: the same key, or its certificate names the key of `alt` as an earlier one.
function _officeActsFor(neu, alt) { return !!neu && !!alt && (neu.schluessel === alt.schluessel || neu.fruehere.indexOf(alt.schluessel) >= 0); }
// Two subjects of checked certificates that belong to two offices. Where one of them is not known, nothing is said.
function _twoOffices(a, b) {
  const x = a && _OFFICE_KEYS.get(a), y = b && _OFFICE_KEYS.get(b);
  return !!x && !!y && !_officeActsFor(x, y) && !_officeActsFor(y, x);
}
/* An entry whose proof cannot be checked (none, or one that does not pass) does not say whose it is. It stays with the office that brought it, and a checked template
   stands beside it: nothing of it is replaced, and no request reaches what the person entered under it. The same holds for a field that no entry lists. */
function _templateOfOtherOffice(v, plan) {
  const da = _TEMPLATE_CHECKED.get(v), neu = _PLAN_CHECKED.get(plan);
  return !!neu && (_TEMPLATE_OFFICE_REVOKED.has(v) || !da || _twoOffices(da.anbieter, neu.anbieter));
}
function _fieldWithoutEntry(d, plan, eintraege) {
  return _PLAN_CHECKED.has(plan) && !!d.sektorId && !!d.anbieterId && String(d.anbieterId) === String(plan.anbieterId)
    && !eintraege.some((v) => v && Array.isArray(v.feldIds) && v.feldIds.indexOf(d.feldId) >= 0);
}
/* A field of an area that belongs to another office than the template of the plan: the rule of _separateFieldIds (`fremd`), asked for one field. An entry whose
   proof cannot be checked counts too. */
function _fieldOfOtherOffice(d, plan, depot) {
  const entries = Array.isArray(depot.importierteVorlagen) ? depot.importierteVorlagen : [], own = _findTemplateEntry(depot, plan);
  const lists = (v) => !!v && Array.isArray(v.feldIds) && v.feldIds.includes(d.feldId);
  return !lists(own) && (entries.some((v) => v !== own && lists(v) && _templateOfOtherOffice(v, plan)) || _fieldWithoutEntry(d, plan, entries));
}
/* A choice between two forms (_importMatchForms) is offered only within one office. Whose template it is, the plan knows after its check: then the choice is
   taken out of the preview, and once more before writing. The field is named as not taken over, and its definition gets a field of its own.
   Probe: tests/provider-id-duplicate.test.js D9. */
function _importSiftOtherOffice(plan) {
  if (!data || !plan || !Array.isArray(plan.zeilen) || _planWholeDepot(plan)) return;
  const other = plan.zeilen.filter((z) => z.formOfFile && _dockedDefinition(z, data) && _fieldOfOtherOffice(_dockedDefinition(z, data), plan, data));
  if (!other.length) return;
  plan.zeilen = plan.zeilen.filter((z) => !other.includes(z));
  plan.verworfeneFelder = (plan.verworfeneFelder || []).concat(other.map((z) => Object.assign(_wrongForm(z.label), { ausDatei: true })));
}
// The entries that nobody checked yet in this session: a depot that was read in as a whole brings them.
async function _checkTemplatesLeft(d, opts) {
  const offen = ((d && Array.isArray(d.importierteVorlagen)) ? d.importierteVorlagen : []).filter((v) => v && !_TEMPLATE_CHECKED.has(v));
  if (offen.length) await _vorlagenWiderrufPruefen({ importierteVorlagen: offen }, false, opts);
}
async function _vorlagenWiderrufPruefen(d, neu, opts) {
  if (neu || !_VORLAGE_WIDERRUF_BEIM_OEFFNEN) _VORLAGE_WIDERRUF_BEIM_OEFFNEN = new WeakMap();
  const liste = (d && typeof d === 'object' && Array.isArray(d.importierteVorlagen)) ? d.importierteVorlagen : [];
  let n = 0;
  for (const v of liste) {
    if (!v || typeof v !== 'object' || !v.beleg || typeof v.beleg.providerCredentialJws !== 'string' || typeof v.beleg.templateJws !== 'string') continue;
    let r = null;
    try { r = await _vorlagenKetteImBestand(v.beleg.providerCredentialJws, v.beleg.templateJws, opts); } catch (_) { r = null; }
    _rememberCheckedTemplate(v, r);
    if (r && r.anbieter) await _rememberOffice(r.anbieter, opts);
    if (r && !r.gueltig && r.widerrufen) { _VORLAGE_WIDERRUF_BEIM_OEFFNEN.set(v, Object.freeze({ grund: null, schluesselWiderrufen: true })); n++; }
  }
  return n;
}
/* Der eine Leser für „ist diese Vorlage widerrufen“: der mitgereiste Widerruf des Anbieters (`v.widerrufen`) oder der beim
   Öffnen festgestellte. Wer über Widerruf entscheidet oder ihn zeigt, fragt hier, nicht `v.widerrufen` direkt. */
function vorlageWiderruf(v) {
  if (!v || typeof v !== 'object') return null;
  if (v.widerrufen && typeof v.widerrufen === 'object') return v.widerrufen;
  return (_VORLAGE_WIDERRUF_BEIM_OEFFNEN && _VORLAGE_WIDERRUF_BEIM_OEFFNEN.get(v)) || null;
}
/* The check of all stored proofs of a depot next to the open one (a sub-depot, the other version of the same depot): adds to what is known,
   clears nothing. Whatever cannot be checked stays without proof. */
async function _checkStoredProofs(d, belegOpts) {
  for (const check of [() => _textsatzModuleBelegPruefen(d, belegOpts), () => _depotModuleBelegPruefen(d, false, belegOpts),
    () => _vorlagenWiderrufPruefen(d, false, belegOpts), () => _depotModuleAbWerkPruefen(d, false, belegOpts)]) {
    try { await check(); } catch (_) { /* not checkable: no proof */ }
  }
}
function modulBelegGeprueft(m) {
  const r = (m && typeof m === 'object' && _MODUL_BELEG_GEPRUEFT && _MODUL_BELEG_GEPRUEFT.get(m)) || null;
  if (!r) return null;
  try { return (_MODUL_BELEG_FP.get(m) === _modulFingerabdruck(m)) ? r : null; } catch (_) { return null; }
}
function _depotModuleNichtGewaehltMarkieren(d, neu) {
  if (neu || !_DEPOT_NICHT_GEWAEHLT) _DEPOT_NICHT_GEWAEHLT = new WeakSet();
  if (!d || typeof d !== 'object') return;
  for (const reg of EINLASS_REGISTER) {
    for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
      if (!m || typeof m !== 'object') continue;
      if (reg.slot === 'textsatzModule' && _textsatzSigniertVollGleich(m)) continue;
      if (reg.slot === 'textsatzModule' && typeof _textsatzPruefstufeFuerSchutz === 'function' && _textsatzPruefstufeFuerSchutz(m)) continue;
      if (_abWerkHerkunft(m)) continue;
      if (_vorDepotGleich(m)) continue;
      /* Schutz-Wagen S6 (E2, 05.10.2026): ein Modul, dessen Kette die Ladeprüfung beim Öffnen nachgeprüft hat, wirkt ohne
         Rückfrage, gleich welcher Prüfstufe. Schutzliste und Zusicherungen behalten ihre eigene Regel (textsatzModulPruefen). */
      if (modulBelegGeprueft(m)) continue;
      _DEPOT_NICHT_GEWAEHLT.add(m);
    }
  }
}
function _depotModulNichtGewaehlt(slot, m) {
  return !!_DEPOT_NICHT_GEWAEHLT && !!m && typeof m === 'object' && _DEPOT_NICHT_GEWAEHLT.has(m);
}
function _depotModuleWirksam(liste, slot) {
  if (!Array.isArray(liste)) return [];
  return liste.filter((m) => !_depotModulNichtGewaehlt(slot, m));
}
/* Für die Wahl beim Öffnen und den Vermerk in den Einstellungen: welche Module des Depots sind gerade nicht gewählt. */
function nichtGewaehlteDepotModule(ziel) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const raus = [];
  if (!d) return raus;
  for (const reg of EINLASS_REGISTER) {
    for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
      if (!_depotModulNichtGewaehlt(reg.slot, m)) continue;
      let kennung = null;
      try { kennung = reg.kennung(m); } catch (e) { kennung = null; }
      const name = _modulAnzeigeName(reg.typ, m);   // nie Typ oder Kennung in der Benutzersicht (07.10.2026)
      raus.push({ typ: reg.typ, kennung: kennung == null ? null : String(kennung), name, wirkung: _modulWirkung(reg.typ), modul: m });
    }
  }
  return raus;
}
function _nichtGewaehltName(g) {
  return g.name;   // nie Typ oder Kennung in der Benutzersicht (07.10.2026)
}
/* Die Herkunftsangabe eines nicht gewählten Moduls für die Wahl — aus der Ladeprüfung, nie aus einem Feld des Moduls:
   nachgeprüft signiert, aber von keiner anerkannten Stelle → „signiert, nicht anerkannt“; sonst „unsigniert“. */
function _nichtGewaehltHerkunft(m) {
  const beleg = (typeof modulBelegGeprueft === 'function') ? modulBelegGeprueft(m) : null;
  return beleg ? STRINGS.modulPruefstufeUngeprueftZusatz : STRINGS.modulPruefstufeUnsigniertZusatz;
}
/* Die Wahl: nimmt die genannten Modul-Objekte aus `_DEPOT_NICHT_GEWAEHLT` und meldet die Register neu an. Nur im
   Arbeitsspeicher, nichts wird in die Datei geschrieben. Ohne Ladeprüfung und Schutzliste wird nichts gewählt. */
/* Einlass nur geprüft (29.11.2026): Ein Modul der Datei, das weder ab Werk noch Vor-Depot noch beim Öffnen nachgeprüft mit der
   Signatur der Signierstelle ist, wirkt nicht und lässt sich auch nicht wählen. Es bleibt in der Datei; sein Bereich steht
   lesend da. Die Funktion bleibt als Tür, die zu ist, damit kein zweiter Weg entsteht. */
function depotModuleWaehlen(module) {
  if (EINLASS_NUR_GEPRUEFT) return 0;
  if (!_erweiterungWahlMoeglich() || !_DEPOT_NICHT_GEWAEHLT || !Array.isArray(module)) return 0;
  let n = 0;
  for (const m of module) if (m && typeof m === 'object' && _DEPOT_NICHT_GEWAEHLT.delete(m)) n++;
  if (n) _moduleWirkenLassen();
  return n;
}
function modulEinlassen(rohText, ziel, anbieterIdGeprueft, pruefstufe, beleg, einlassArt) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const raus = { angenommen: false, grund: null, typ: null, kennung: null, verworfene: [], ungeprueft: true };
  try {
    if (!d) { raus.grund = 'kein-depot'; return raus; }
    if (d._vorfuehrung) { raus.grund = 'vorfuehrung'; return raus; }   // Vorführung: kein Modul-Einlass
    let modul = rohText;
    if (typeof rohText === 'string') {
      try { modul = JSON.parse(rohText); } catch (e) { raus.grund = 'kein-json'; return raus; }
    }
    if (!modul || typeof modul !== 'object' || Array.isArray(modul)) { raus.grund = 'kein-objekt'; return raus; }
    /* Posten 2 (23.08.2026) — die Größen-/Tiefen-Grenze gilt VOR der typ-spezifischen Prüfung
       und für jedes der Register gleichermaßen: ein zu großes oder zu tief geschachteltes
       Modul muss den gefährlichen `JSON.stringify`-Pfad in `reg.pruefen` nie erreichen.
       Die Byte-Grenze hängt am Modultyp (U2-ADR-513): textsatz 1 MiB, jedes andere 512 KB. */
    const groesseTiefe = _modulGroesseTiefePruefen(modul, { maxBytes: _modulEinlassMaxBytes(modul), maxTiefe: _MODUL_EINLASS_MAX_TIEFE });
    if (!groesseTiefe.ok) { raus.grund = groesseTiefe.grund; return raus; }
    const reg = _einlassRegisterFuer(modul.modulTyp);
    if (!reg) { raus.grund = 'unbekannter-typ'; return raus; }
    raus.typ = reg.typ;
    raus.kennung = reg.kennung(modul);
    /* B3 (Code-Review 17.09.2026): Ein Logikmodul mit der Kennung eines ab Werk eingebackenen, aber
       mit anderem Inhalt, wird benannt abgewiesen. Der Einlass bettet über die Kennung ein; ohne
       diese Prüfung ersetzte ein fremdes Modul das eingebackene unter dessen Kennung, und beim
       nächsten Laden trüge es das Merkmal `abWerk` (B2). Das eigene, ab Werk eingebackene Modul,
       Zeichen für Zeichen gleich, bleibt einlassbar — etwa als Datei zurückgeholt. */
    if (reg.typ === 'logikModul' && einlassArt !== 'ab-werk' && typeof raus.kennung === 'string'
        && _abWerkModulKennungen().has(raus.kennung) && !_istAbWerkModulInhalt(modul)) {
      raus.grund = 'kennung-ab-werk';
      return raus;
    }
    /* Institutions-Branding (A523, Zug 1 — 24.08.2026): das einzige Register mit
       `nurGeprueft` — der unsignierte Weg (kein geprüfter `anbieterIdGeprueft`-String von
       `modulEinlassenGeprueft`) wird HIER, VOR jeder typ-spezifischen Prüfung, verworfen. */
    if (reg.nurGeprueft && !(typeof anbieterIdGeprueft === 'string' && anbieterIdGeprueft.trim())) {
      raus.grund = 'nur-signiert-erlaubt';
      return raus;
    }
    /* Einlass nur geprüft, signiert, zertifiziert (Entscheidung 28.11.2026; U2-ADR-145 Punkt 2 und 3 aufgehoben, U2-ADR-499
       Nachtrag 29.11.2026). Für JEDES Register gilt jetzt, was bisher nur branding und lokalesModell galt: Eingelassen wird nur
       über den geprüften Weg (`modulEinlassenGeprueft`, der die Signatur der Signierstelle nachrechnet) oder ein Modul, das
       inhaltsgleich ab Werk oder mit der eigenen Auslieferung gekommen ist. Ein selbst eingelassenes, unsigniertes Modul gibt es
       nicht mehr; die Rückfrage „Verwenden?“ entfällt mit ihm. Probe: [Einlass·nur-signiert]. */
    if (!(typeof anbieterIdGeprueft === 'string' && anbieterIdGeprueft.trim()) && einlassArt !== 'ab-werk'
        && !_abWerkGleich(modul) && !_vorDepotGleich(modul)) {
      raus.grund = 'nur-signiert-erlaubt';
      return raus;
    }
    /* F5 (Kette Auftrag 1, Zug 2): `appVersion` ist eine UNTERGRENZE an die Anwendung, keine
       Pflichtangabe. Sie steht HIER, im einen Einlassweg, und nicht in den vier Prüfern —
       die Frage „versteht diese Anwendung dieses Modul überhaupt" ist für alle Register
       dieselbe (U2-ADR-145 Punkt 1). Fehlt sie, bleibt alles wie bisher; sonst wäre jedes
       bestehende Modul mit diesem Zug ungültig geworden. Abgelehnt wird BENANNT: `grund`
       allein sagt der Bürgerin nicht, was fehlt — die zwei Zahlen tun es. */
    if (modul.appVersion != null) {
      if (!Number.isInteger(modul.appVersion) || modul.appVersion < 1) { raus.grund = 'appVersion'; return raus; }
      if (modul.appVersion > APP_VERSION) {
        raus.grund = 'app-zu-alt';
        raus.verlangtAppVersion = modul.appVersion;
        raus.appVersion = APP_VERSION;
        return raus;
      }
    }
    const geprueft = reg.pruefen(modul);
    raus.verworfene = (geprueft && geprueft.verworfene) || [];
    if (!geprueft || !geprueft.gueltig) { raus.grund = (geprueft && geprueft.grund) || 'ungueltig'; return raus; }
    /* B3 (Kette Auftrag 3, Zug 6): Ein Modul, das bei der Prüfung ein Feld VERLOREN hat, wird
       angenommen — aber nicht schweigend. Angenommen, weil ein Rest-Modul der Institution mehr
       nützt als eine pauschale Ablehnung; benannt, weil sie sonst nie erfährt, dass ihr Feld
       nicht ankam. */
    if (geprueft.unvollstaendig) {
      raus.unvollstaendig = true;
      raus.verloreneZuordnungen = geprueft.verloreneZuordnungen || 0;
    }
    /* Die Marke reist AM MODUL mit, nicht in einer Liste daneben: ein zweites Register über
       dieselbe Sache liefe auseinander (dieselbe Überlegung wie bei den Textsatz-Regeln, A281).
       Sie überlebt damit auch Export und Re-Import.
       A467 (Schicht 3, 23.08.2026) — die Marke `anbieterIdGeprueft` gehört in DIESELBE
       erzwungene Gruppe wie `ungeprueft`/`eingelassenAm`: gemessen war, dass eine SELBSTAUSKUNFT
       (vom Modul selbst behauptet: „das bin ich, und geprüft") unverändert in den Slot
       überlebte — heute folgenlos, weil niemand die Marke liest, aber eine Behauptung, die
       niemand widerlegt hat, ist keine Prüfung. Erzwungen auf `false`, GENAU WIE `ungeprueft`;
       nur der EINE Zweig unten (geprüfte Quelle) darf sie danach auf `true` heben.

       C1 (06.09.2026, "Der Beleg bleibt im Depot"): `beleg` gehört in DIESELBE erzwungene
       Gruppe, aus demselben Grund — ein Modul, das selbst ein `beleg`-Feld mitbringt, behauptet
       einen Prüfgegenstand, den niemand geprüft hat. `Object.assign({}, modul, …)` kopiert
       zuerst ALLE Felder aus `modul`, ein selbst eingebrachtes `beleg` also mit — erzwungen auf
       `null`, GENAU WIE `ungeprueft`/`anbieterIdGeprueft`; nur der EINE geprüfte Zweig unten
       darf ihn setzen, und nur mit dem BELEG DIESES Einlasses (s. dort), nie mit dem, was `modul`
       selbst nennt. */
    const markiert = Object.assign({}, modul, { ungeprueft: true, eingelassenAm: heuteLokal(new Date()),
      anbieterIdGeprueft: false, beleg: null });
    /* cross-20 (15.09.2026, Entscheidung): `abWerk` gehört in DIESELBE erzwungene Gruppe —
       ein Modul, das die Marke selbst mitbringt (oder `herkunft: 'vivodepot'` behauptet), ist
       deshalb NICHT eingebacken. Gesetzt wird sie allein über `einlassArt === 'ab-werk'`, den nur
       der Ab-Werk-Einlass übergibt (früher `_abWerkAuszuegeEinlassen`, seit Schema 87 ohne Aufrufer). */
    delete markiert.abWerk;
    if (einlassArt === 'ab-werk') markiert.abWerk = true;
    /* Ordnungsposten (30.10.2026): `pruefstufe` gehört in DIESELBE erzwungene Gruppe. Ein selbst eingelassenes Modul,
       das die Stufe selbst mitbringt, trug sie bisher weiter; gesetzt wird sie allein im geprüften Zweig unten. */
    for (const f of _EINLASS_SELBSTAUSKUNFT_VERWORFEN) delete markiert[f];
    /* A437: eine Kennung aus einer GEPRÜFTEN Quelle gewinnt über die, die das Modul selbst
       nennt. Heute reicht sie niemand — die Register werden ausschliesslich selbst
       eingelassen. Der Parameter steht trotzdem hier und nicht erst, wenn der signierte Weg
       kommt: sonst entstünde an jener Stelle ein zweiter Einlassweg, und das ist genau der
       Fehler, den U2-ADR-145 Punkt 1 für diese Register schon einmal aufgelöst hat. */
    if (typeof anbieterIdGeprueft === 'string' && anbieterIdGeprueft.trim()) {
      markiert.anbieterId = anbieterIdGeprueft.trim();
      markiert.anbieterIdGeprueft = true;
      // A467 zu Ende geführt (23.08.2026, "Zertifikatsbetrieb", Zug 4): DER EINE
      // geprüfte Zweig hebt beide Marken, nicht nur `anbieterIdGeprueft` — sonst würde ein
      // kryptografisch signiertes Modul der Bürgerin weiterhin als "ungeprüft" angezeigt, und
      // der ganze Zertifikatsbetrieb hätte für die Anzeige nichts bewirkt.
      markiert.ungeprueft = false;
      // U2-ADR-181 (27.08.2026): additiv — nur der geprüfte Zweig setzt `pruefstufe`, ein
      // selbst eingelassenes Modul bekommt das Feld gar nicht erst (kein stiller Default).
      if (typeof pruefstufe === 'string' && pruefstufe) markiert.pruefstufe = pruefstufe;
      // C1 (06.09.2026): der Beleg reist NUR, wenn er von `modulEinlassenGeprueft` selbst
      // gebaut wurde (s. dort) — zwei String-Felder, sonst nichts. `Object.freeze` schützt ihn
      // vor nachträglicher Veränderung am selben Objekt, genau wie `importierteVorlagen` es
      // bei `_plan.beleg` (Vorbild dieser Bauform) bereits macht.
      if (beleg && typeof beleg === 'object' && typeof beleg.providerCredentialJws === 'string' && typeof beleg.modulSignaturJws === 'string') {
        // `ausstellerZertifikatJws` (19.09.2026): ohne das Ausgabestellen-Zertifikat lässt sich eine Kette über eine Zwischenstufe
        // (auch die eigene Treuhand) beim Öffnen nicht erneut prüfen — das Vertrauen in Zusicherungssätze hängt daran.
        // Die Signatur der Signierstelle reist mit, damit das Öffnen sie nachrechnen kann (U2-ADR-499, 29.11.2026).
        markiert.beleg = Object.freeze(Object.assign({ providerCredentialJws: beleg.providerCredentialJws, modulSignaturJws: beleg.modulSignaturJws },
          typeof beleg.ausstellerZertifikatJws === 'string' ? { ausstellerZertifikatJws: beleg.ausstellerZertifikatJws } : {},
          _signierstelleVermerkKopie(beleg), _kaufbelegKopie(beleg)));
        // Die Kennung eines geprüften Kaufbelegs (K1b), nur von `modulEinlassenGeprueft` gesetzt; eine mitgebrachte ist oben verworfen.
        if (typeof beleg.kaufKennung === 'string' && markiert.beleg.kaufbeleg) markiert.kaufKennung = beleg.kaufKennung;
      }
    }
    if (_PROOF_OFFICE.has(beleg)) _MODULE_OFFICE.set(markiert, _PROOF_OFFICE.get(beleg));
    raus.anbieterId = _modulAnbieterKennung(markiert);
    if (!Array.isArray(d[reg.slot])) d[reg.slot] = [];
    _letzteFassungsEntscheidung = null;
    /* Kaufbeleg erneuern (K1b Schritt 1b): dasselbe Modul (gleicher Fingerabdruck, gleiche Herkunft) mit einem eben geprüften
       Kaufbeleg ersetzt das vorhandene samt Beleg und Kennung, an seinem Platz: keine zweite Kopie, keine Abweisung als ältere
       Fassung. `kaufKennung` steht nur hier, wenn `modulEinlassenGeprueft` den Beleg geprüft hat; eine mitgebrachte ist verworfen. */
    const kaufErneuern = (typeof markiert.kaufKennung === 'string' && Array.isArray(d[reg.slot]))
      ? d[reg.slot].findIndex((x) => x && typeof x === 'object' && _gleicherAnbieter(x, markiert) && _modulFingerabdruck(x) === _modulFingerabdruck(markiert))
      : -1;
    if (kaufErneuern >= 0) {
      d[reg.slot] = d[reg.slot].slice();
      d[reg.slot][kaufErneuern] = markiert;
      _letzteFassungsEntscheidung = { was: 'kaufbeleg-erneuert', von: markiert.moduleVersion, nach: markiert.moduleVersion };
    } else {
      d[reg.slot] = reg.einbetten(d[reg.slot], markiert);
    }
    /* Kette, Auftrag 6, Zug 2: Der Einlassweg SAGT, was mit der Fassung geschehen ist —
       `neu`, `aktualisiert` oder `aeltere-fassung`. Eine ältere Fassung gilt NICHT als
       angenommen: sie hat nichts bewirkt, und „eingelassen" wäre dafür das falsche Wort. */
    const fassung = _letzteFassungsEntscheidung || { was: 'neu', von: null, nach: null };
    raus.fassung = fassung.was;
    raus.fassungVon = fassung.von;
    raus.fassungNach = fassung.nach;
    if (fassung.was === 'aeltere-fassung') { raus.grund = 'aeltere-fassung'; return raus; }
    _herausnahmeAufheben(d, reg.typ, reg.kennung(markiert));   // bewusst wieder eingelesen: die Herausnahme gilt nicht mehr
    /* U2-ADR-401 (11.09.2026, Auftrag „Achsen-Verriegelung", Fund aus der Achsen-Erhebung
       vom selben Tag): Branding ist eine EXKLUSIVE Achse — GENAU eine Herkunft darf je gelten,
       nicht „die zuletzt angedockte". Bis hierher wuchs `data.brandingModule` unbegrenzt (zwei
       verschiedene Herkünfte werden von `brandingModulEinbetten`/`_einbettenMitFassung` bewusst
       NICHT zu einer verschmolzen, s. dort), und `_letztesBrandingOderAbWerk` nahm still
       `liste[liste.length - 1]` — eine Konvention (Aufrufreihenfolge), keine Zusicherung. Eine
       zweite, andere Herkunft schlägt jetzt HIER an, am Einlass selbst, statt sich lautlos ins
       Array zu legen und erst beim Lesen zu gewinnen (oder eben nicht — je nach Reihenfolge).
       `fassung.was === 'neu'` heisst: die eben eingelassene Herkunft war noch NICHT im Array
       (ein Update derselben Herkunft bleibt bei Länge 1 und ist kein Fall hiervon). */
    if (reg.typ === 'branding' && fassung.was === 'neu' && Array.isArray(d[reg.slot]) && d[reg.slot].length > 1) {
      d[reg.slot].pop();   // die eben eingefügte, zweite Herkunft wieder herausnehmen — reg.einbetten haengt neue Herkuenfte ans Ende
      raus.grund = 'zweite-herkunft';
      raus.bestehendeHerkunft = (d[reg.slot][d[reg.slot].length - 1] && d[reg.slot][d[reg.slot].length - 1].herkunft) || null;
      return raus;
    }
    // U2-ADR-373 (08.09.2026): „Annahme" IST der Einlass — es gibt keinen zweiten, späteren
    // Zustimmungsschritt für ein logikModul in diesem Kern. Nur der frische ('neu'/'aktualisiert')
    // Fall zählt, nie die verworfene ältere Fassung oben. Wirft nie (s. Kopf-Kommentar an der
    // Funktion selbst), verhindert also nie den Einlass, der Aufruf steht rein additiv daneben.
    if (reg.typ === 'logikModul') logikModulPruefterminAnlegen(markiert, new Date(), d);
    raus.angenommen = true;
    return raus;
  } catch (e) { raus.grund = 'fehler'; return raus; }
}
/* Zug 4 ("Zertifikatsbetrieb", 23.08.2026): der durchgehende Weg für ein signiertes
   Modul — von der Anmeldung des Anbieters (sein Zertifikat) über die Zwischenstufe (U2-ADR-172,
   optional) bis zur Annahme. Bundle-Form (JSON-Text): { providerCredentialJws,
   modulSignaturJws, ausstellerZertifikatJws? }. Der Modul-INHALT steht nirgends im Klartext im
   Bundle — er lebt ausschließlich verifiziert in der JWS-Nutzlast von `modulSignaturJws`, damit
   kein "behauptet eins, signiert ein anderes" möglich ist.

   Ruft NUR bestehende Prüfungen auf, dieselben wie bei Vorlagen (U2-ADR-040) — "diese Stufe
   ändert sich nicht": `verifiziereProviderCredential` (mit oder ohne Zwischenstufe) für das
   Zertifikat, `_verifiziereTemplateSignatur` für die Modul-Signatur gegen den zertifizierten
   Anbieter-Key (der Name ist historisch — die Prüfung selbst ist "JWS gegen Cert-Key", nicht an
   Vorlagen gebunden). Erst bei bestandener Kette bekommt `modulEinlassen` seinen dritten
   Parameter (die geprüfte Anbieterkennung, s. A467) — ein Modul ohne gültige Kette erreicht
   `modulEinlassen` in dieser Funktion gar nicht erst. */
/* EINE VORLAGE, MEHRERE SIGNIERTE BÜNDEL (02.10.2026, U2-ADR-243 §8) — der Datei-Einlass nimmt auch eine LISTE signierter Bündel,
   z. B. ein Berufsmodul aus Bereich und Auszug. Kein neuer Einlass-Typ: jedes Bündel läuft einzeln über `modulEinlassenGeprueft`,
   also genau den heutigen Prüfweg seines Registers (ein Logikmodul über den Logikmodul-Weg, ein Bereich über den Bereichs-Weg).
   ALLES ODER NICHTS: eingelassen wird in eine Kopie der Register-Slots; fällt ein Bündel, wird die Kopie verworfen und die
   Merkliste belegter Sprachmodule auf den Stand davor gesetzt — es bleibt kein Teil zurück, auch nicht das gute erste Bündel.
   REIHENFOLGE: ein Auszug prüft, dass sein Bereich bekannt ist. Darum wird nach jedem angenommenen Bündel das Bereichs-Register
   aus der Kopie angemeldet (wie beim Einzel-Einlass nach der ersten Datei) und am Ende, ob angenommen oder nicht, aus dem Depot.
   Nur wenn alle angenommen sind, gehen die Slots ins Depot. Höchstens `_MODUL_EINLASS_MAX_BUENDEL` Bündel; jedes muss signiert
   sein (ein unsigniertes Element verwirft die ganze Liste, bevor geprüft wird). Probe: tests/modul-buendel-liste-einlassen.test.js. */
const _MODUL_EINLASS_MAX_BUENDEL = 8;
async function modulBuendelListeEinlassenGeprueft(liste, ziel, opts) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const raus = { angenommen: false, grund: null, ungeprueft: true, ergebnisse: [] };
  if (!Array.isArray(liste) || !liste.length) { raus.grund = 'kein-signiertes-bundle'; return raus; }
  if (liste.length > _MODUL_EINLASS_MAX_BUENDEL) { raus.grund = 'zu-viele-buendel'; return raus; }
  if (!liste.every((b) => b && typeof b.providerCredentialJws === 'string' && typeof b.modulSignaturJws === 'string')) {
    raus.grund = 'kein-signiertes-bundle';
    return raus;
  }
  if (!d) { raus.grund = 'kein-depot'; return raus; }
  const kopie = JSON.parse(JSON.stringify(d));
  for (const reg of EINLASS_REGISTER) if (!Array.isArray(kopie[reg.slot])) kopie[reg.slot] = [];
  const belegtVorher = new Map(_TEXTSATZ_BELEGT);
  const bereicheAusDepot = () => { try { _bereichsModuleAusDepotAnmelden(d); } catch (e) { /* Registry-Aufbau darf den Einlass nie brechen */ } };
  for (const b of liste) {
    const r = await modulEinlassenGeprueft(JSON.stringify(b), kopie, opts);
    raus.ergebnisse.push(r);
    if (!r || !r.angenommen) {
      _TEXTSATZ_BELEGT.clear();
      for (const [k, v] of belegtVorher) _TEXTSATZ_BELEGT.set(k, v);
      bereicheAusDepot();
      raus.grund = (r && r.grund) || 'ungueltig';
      return raus;
    }
    try { _bereichsModuleAusDepotAnmelden(kopie); } catch (e) { /* Registry-Aufbau darf den Einlass nie brechen */ }
  }
  /* Wahl statt Schalter (VD-SEC-009 S5, 16.10.2026): die Kopie ersetzt die Modul-Objekte des Depots. Ein bisher nicht gewähltes Modul
     bliebe sonst als neues Objekt still wirksam, und ein nachgeprüftes verlöre seinen Beleg. Beides geht über den Fingerabdruck auf
     das neue Objekt über; ein eben mit geprüfter Kette eingelassenes Modul ist gewählt. Probe: tests/wahl-sub-depot-betreten.test.js. */
  for (const reg of EINLASS_REGISTER) {
    if (!(Array.isArray(d[reg.slot]) || kopie[reg.slot].length)) continue;
    const nichtGewaehlt = new Set(); const belege = new Map();
    for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
      if (!m || typeof m !== 'object') continue;
      const fp = _modulFingerabdruck(m);
      if (_depotModulNichtGewaehlt(reg.slot, m)) nichtGewaehlt.add(fp);
      const b = modulBelegGeprueft(m);
      if (b) belege.set(fp, b);
    }
    for (const m of kopie[reg.slot]) {
      if (!m || typeof m !== 'object' || modulBelegGeprueft(m)) continue;
      const fp = _modulFingerabdruck(m);
      if (belege.has(fp)) _modulBelegMerken(m, belege.get(fp), fp);
      else if (nichtGewaehlt.has(fp) && _DEPOT_NICHT_GEWAEHLT) _DEPOT_NICHT_GEWAEHLT.add(m);
    }
    d[reg.slot] = kopie[reg.slot];
  }
  bereicheAusDepot();
  raus.angenommen = true;
  raus.ungeprueft = false;
  raus.typ = raus.ergebnisse.map((r) => r.typ).join(' + ');
  raus.kennung = raus.ergebnisse.map((r) => r.kennung).join(' + ');
  return raus;
}
/* ── DIE SIGNATUR DER SIGNIERSTELLE IM EINLASS (U2-ADR-499 Punkt 2, mit Nachtrag 29.11.2026: Pflicht) ─────────────────────
   Ein Bündel trägt `signierstelleVermerk: { jws, zertifikatJws }`. `jws` ist ein JWS in JSON General Serialization (RFC 7515
   §7.2.1): die Nutzlast sind die acht Zeilen des Prüfvermerks (U2-ADR-498 Nr. 5), dazu genau zwei Signaturen, `ES256` (oder
   `Ed25519`) und `ML-DSA-65`, je unter einem `kid` aus `assertionMethod` des Zertifikats; beide müssen gelten (U2-ADR-486, A3,
   Nachtrag S 12.12.2026: die Signierstelle gehört zur eigenen Kette, und die bleibt nie klassisch). `zertifikatJws`
   ist das Zertifikat der Signierstelle, doppelt signiert unter dem Anker-Paar, mit den zwei Schlüsseln in der Form der W3C
   Controlled Identifiers 1.0 (`_cidSchluesselLesen`). Die alte Form (eine rohe Signatur über die Zeilen) gilt nicht; einen
   Vermerk in ihr hat es nie gegeben, denn ein Zertifikat der Signierstelle entsteht erst unter v3. Als Signierstelle gilt nur ein Zertifikat DIREKT unter dem Anker mit der Art
   `signierstelle`; ein solches Zertifikat gilt nie als das einer Herausgeberin. Der Vermerk muss zu genau diesem Bündel
   passen: Zeile 2 die Kennung der Signierstelle aus ihrem Zertifikat, Zeile 3 die Herausgeberin aus dem Zertifikat des Bündels,
   Zeile 4 der Fingerabdruck ihres Schlüssels (RFC 7638), Zeile 5 der SHA-256 über `Kopf.Nutzlast` der Modulsignatur.
   Eine Regel für beide Wege: den Einlass (`modulEinlassenGeprueft`) und das Öffnen (`_modulBelegNachpruefen`).
   Ausnahme, entschieden 29.11.2026: Im Register textsatz zählt auch die Prüfstelle mit Geltung und Originalsumme (U2-ADR-441). */
const SIGNIERSTELLE_ANBIETERTYP = 'vivodepot/signierstelle';   // U2-ADR-498 Nachtrag 10.11.2026: Art des Zertifikats
const PRUEFVERMERK_ERSTE_ZEILE = 'vivodepot-signierstelle-pruefvermerk/1';
const KAUFBELEG_ANBIETERTYP = 'vivodepot/kaufbeleg';   // K1b: Art des Kaufbeleg-Zertifikats; nie Herausgeberin eines Moduls
/* Die Kennungen, die der Kern als Signierstelle führt (U2-ADR-499 Punkt 2: „dessen Kennung der Kern führt“): die Kennung des
   Zertifikats der Signierstelle nach U2-ADR-498 (Nachtrag 10.11.2026). Vertrauensgrund bleibt allein das Zertifikat direkt unter dem
   Anker mit der Art oben; die Kennung allein trägt nichts. Proben nennen weitere Kennungen über `opts.signierstelleKennungen`; auch
   dann gilt nur ein Zertifikat direkt unter dem Anker. Kein Aufruf der ausgelieferten Anwendung übergibt diese Liste. */
const SIGNIERSTELLE_KENNUNGEN = Object.freeze(['vivodepot-signierstelle']);
function _signierstelleKennungBekannt(kennung, opts) {
  if (SIGNIERSTELLE_KENNUNGEN.includes(kennung)) return true;
  return !!(opts && Array.isArray(opts.signierstelleKennungen) && opts.signierstelleKennungen.includes(kennung));
}
/* Erneuerung (U2-ADR-499): Zertifikate der Signierstelle, die die Anwendung mitbringt — öffentliche JWS, kein Schlüsselmaterial.
   Eines springt nur ein, wenn das mitgeführte Zertifikat abgelaufen ist (Signatur sonst gültig, nicht widerrufen), und nur mit
   derselben Kennung und demselben Schlüssel; die Prüfung von Art, Stellung und Kennung danach gilt für das gewählte wie sonst.
   Ein Widerruf schlägt alles. Zum Launch leer (Entscheid 30.11.2026); eingelegt wird ein Zertifikat mit Wort je Eintrag.
   Proben geben weitere über opts mit; kein Aufruf der ausgelieferten Anwendung übergibt sie. */
const SIGNIERSTELLE_ZERTIFIKATE = Object.freeze([]);
function _signierstelleZertifikateMitgeliefert(opts) {
  return SIGNIERSTELLE_ZERTIFIKATE.concat((opts && Array.isArray(opts.signierstelleZertifikate)) ? opts.signierstelleZertifikate : []);
}
/* Dieselben Schlüssel (Erneuerung): dieselbe Menge in `assertionMethod`. Jede `id` endet auf den geprüften Thumbprint ihres
   Schlüssels (`_cidSchluesselLesen`), gleiche Mengen heißen also gleiche Schlüssel. */
async function _signierstelleGleicherSchluessel(a, b) {
  const ka = await _cidSchluesselLesen(a, { eigeneKette: true });
  const kb = await _cidSchluesselLesen(b, { eigeneKette: true });
  if (!ka.ok || !kb.ok) return false;
  return ka.klassisch.id === kb.klassisch.id && ka.pq.id === kb.pq.id;
}
/* ── Geschlossene Schlüsselliste einer Stelle (U2-ADR-486, A3, Nachtrag W2 vom 04.12.2026 und Nachtrag S vom 12.12.2026) ────────
   `credentialSubject` in der Form der W3C Controlled Identifiers 1.0 (REC 15.05.2025, §2.2.3 JsonWebKey, §2.3.2 assertionMethod):
   `id` (Kennung der Stelle), `verificationMethod` und `assertionMethod`. Angenommen wird in `assertionMethod` nur ein `JsonWebKey`
   der Liste {OKP/Ed25519 mit alg Ed25519, EC/P-256 mit alg ES256, AKP/ML-DSA-65}: genau ein klassischer, höchstens ein ML-DSA-65,
   in der eigenen Kette immer einer. Abgelehnt werden ein privates Feld (`d`, `priv`), jede andere Kurve und jedes andere alg,
   `Multikey`, ein fremder `controller` und eine `id`, die nicht `<id der Stelle>#<Thumbprint>` ist (RFC 7638; für AKP RFC 9964 §6).
   P-256 steht in der Liste, weil die Secure Enclave nur P-256 und ML-DSA hält; ES256 ist nach RFC 9864 voll bestimmt. */
async function _cidThumbprint(jwk) {
  let m;
  if (jwk.kty === 'AKP') m = { alg: jwk.alg, kty: jwk.kty, pub: jwk.pub };
  else if (jwk.kty === 'EC') m = { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y };
  else m = { crv: jwk.crv, kty: jwk.kty, x: jwk.x };
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON(m)));
  return _jwsB64uFromBytes(new Uint8Array(buf));
}
function _cidSchluesselArt(jwk) {
  if (!jwk || typeof jwk !== 'object' || Array.isArray(jwk)) return null;
  if (Object.prototype.hasOwnProperty.call(jwk, 'd') || Object.prototype.hasOwnProperty.call(jwk, 'priv')) return 'privat';
  if (jwk.kty === 'OKP' && jwk.crv === 'Ed25519' && jwk.alg === 'Ed25519' && typeof jwk.x === 'string') return 'klassisch';
  if (jwk.kty === 'EC' && jwk.crv === 'P-256' && jwk.alg === 'ES256' && typeof jwk.x === 'string' && typeof jwk.y === 'string') return 'klassisch';
  if (jwk.kty === 'AKP' && jwk.alg === 'ML-DSA-65' && typeof jwk.pub === 'string') return 'pq';
  return null;
}
async function _cidSchluesselLesen(cs, opts) {
  const eigene = !!(opts && opts.eigeneKette);
  if (!cs || typeof cs !== 'object' || typeof cs.id !== 'string' || !cs.id || !Array.isArray(cs.verificationMethod) || !Array.isArray(cs.assertionMethod)) {
    return { ok: false, grund: 'cid-form' };
  }
  const ids = cs.assertionMethod;
  if (ids.length === 0 || ids.some((i) => typeof i !== 'string') || new Set(ids).size !== ids.length) return { ok: false, grund: 'cid-form' };
  let klassisch = null;
  let pq = null;
  let nKl = 0;
  let nPq = 0;
  for (const id of ids) {
    const treffer = cs.verificationMethod.filter((m) => m && typeof m === 'object' && m.id === id);
    if (treffer.length !== 1 || treffer[0].controller !== cs.id) return { ok: false, grund: 'cid-form' };
    const m = treffer[0];
    if (m.type !== 'JsonWebKey') return { ok: false, grund: 'cid-typ' };
    const art = _cidSchluesselArt(m.publicKeyJwk);
    if (art === 'privat') return { ok: false, grund: 'cid-privat' };
    if (!art) return { ok: false, grund: 'cid-schluessel' };
    if (id !== cs.id + '#' + await _cidThumbprint(m.publicKeyJwk)) return { ok: false, grund: 'cid-kid' };
    const jwk = m.publicKeyJwk;
    const e = Object.freeze({ id, jwk, alg: jwk.kty === 'EC' ? 'ES256' : (jwk.kty === 'OKP' ? 'Ed25519' : 'ML-DSA-65') });
    if (art === 'klassisch') { nKl++; klassisch = e; } else { nPq++; pq = e; }
  }
  if (nKl !== 1) return { ok: false, grund: 'cid-klassisch-anzahl' };
  if (nPq > 1) return { ok: false, grund: 'cid-pq-anzahl' };
  if (eigene && !pq) return { ok: false, grund: 'cid-pq-fehlt' };
  return { ok: true, grund: null, klassisch, pq };
}
/* Widerruf der Signierstelle: einer ihrer Schlüssel (Thumbprint nach RFC 7638 bzw. RFC 9964 §6) steht in der Sperrliste. Die Liste
   ist app-kontrolliert wie der Anker (opts.widerrufsListe nur aus Proben). Ein Widerruf schlägt jedes Datum und jede Erneuerung. */
async function _signierstelleWiderrufen(cs, opts) {
  const liste = (opts && opts.widerrufsListe) || WIDERRUFS_LISTE;
  if (!liste.length || !cs || !Array.isArray(cs.verificationMethod)) return false;
  for (const m of cs.verificationMethod) {
    if (m && m.publicKeyJwk && _cidSchluesselArt(m.publicKeyJwk) && liste.indexOf(await _cidThumbprint(m.publicKeyJwk)) !== -1) return true;
  }
  return false;
}
/* Der Vermerk als JWS JSON mit genau zwei Signaturen, je unter einem Schlüssel aus `assertionMethod`, beide gültig. Gibt die
   Nutzlast (base64url der acht Zeilen) zurück oder den Grund. */
async function _signierstelleVermerkJwsPruefen(text, schluessel) {
  const j = _jwsJsonLesen(text);
  if (j.grund) return { grund: 'vermerk-form' };
  if (j.signaturen.length !== 2) return { grund: 'vermerk-paar-pflicht' };
  const erwartet = new Map([[schluessel.klassisch.id, schluessel.klassisch], [schluessel.pq.id, schluessel.pq]]);
  const gesehen = new Set();
  for (const s of j.signaturen) {
    const e = erwartet.get(s.kopf.kid);
    if (!e || gesehen.has(s.kopf.kid) || s.kopf.alg !== e.alg) return { grund: 'vermerk-kid' };
    gesehen.add(s.kopf.kid);
  }
  for (const s of j.signaturen) {
    const e = erwartet.get(s.kopf.kid);
    const sig = _jwsB64uToBytes(s.signatur);
    if (_jwsB64uFromBytes(sig) !== s.signatur) return { grund: 'vermerk-signatur' };
    const eingabe = new TextEncoder().encode(s.geschuetzt + '.' + j.nutzlast);
    let ok;
    if (e.alg === 'ML-DSA-65') ok = await _mlDsaVerifizieren(e.jwk, sig, eingabe);
    else {
      if (sig.length !== 64) return { grund: 'vermerk-signatur' };
      const jwk = e.jwk.kty === 'EC' ? { kty: 'EC', crv: 'P-256', x: e.jwk.x, y: e.jwk.y } : { kty: 'OKP', crv: 'Ed25519', x: e.jwk.x };
      const key = await _jwsImportVerifyKey(jwk);
      ok = await crypto.subtle.verify(e.alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : { name: 'Ed25519' }, key, sig, eingabe);
    }
    if (ok !== true) return { grund: 'vermerk-signatur' };
  }
  return { nutzlast: j.nutzlast };
}
/* Ablaufdatum eines geprüften Zertifikats, für die Anzeige „Prüfung abgelaufen am …“. */
function _zertAblaufDatum(res) {
  const n = res && res.nutzlast;
  const bis = n && CREDENTIAL_TIME.endDate(n);
  return typeof bis === 'string' ? bis : null;
}
function _zertSubjekt(res) {
  const n = res && res.nutzlast;
  return (n && (n.credentialSubject || (n.vc && n.vc.credentialSubject))) || null;
}
