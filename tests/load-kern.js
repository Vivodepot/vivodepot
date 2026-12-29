'use strict';
/* ════════════════════════════════════════════════════════════════════════
   U2-Teststrategie (U2-ADR-004) — Lade-Hilfe der stehenden Suite
   ────────────────────────────────────────────────────────────────────────
   Extrahiert die beiden <script>-Blöcke aus vivodepot.html
   zur LAUFZEIT und lädt sie in einen Node-Kontext mit echtem WebCrypto und
   einem DOM-Stub. Die HTML wird NUR GELESEN — es werden KEINE Test-Haken in
   sie eingebaut. Der Export-Hook, der die internen Bindings sichtbar macht,
   wird an die im Speicher zusammengefügte Quelle angehängt, nie an die Datei.

   Beide Blöcke laufen als EINE vm-Quelle, damit sie — wie im Browser — einen
   gemeinsamen Lexical Scope teilen (Script 2 sieht die top-level-Bindings von
   Script 1). Jeder ladeKern()-Aufruf baut einen FRISCHEN Kontext: Test-Zustand
   (data, sessionSubKeys) leckt nicht zwischen Tests.

   Für CI/Gate-Nachweis kann die HTML-Quelle über KERN_HTML_PATH umgelenkt
   werden (z. B. auf eine Kopie mit gekipptem Byte), ohne das Produkt zu
   berühren.

   ABDECKUNGSWEG (Auftrag „Belegkette und Lücken", Glied 1, 14./15.08.2026):
   `new Function(...)`-erzeugter Code trägt keine Source-URL — V8-Coverage
   (`node --experimental-test-coverage`) kann ausgeführte Zeilen darum nicht
   auf `vivodepot.html` zurückabbilden. Mit `KERN_ABDECKUNG_TEMPDATEI=1`
   gesetzt schreibt `ladeKern()` denselben Quelltext zusätzlich in eine reale
   Temp-Datei und lädt ihn über `vm.Script`/`runInThisContext` (läuft im
   AKTUELLEN Realm, nicht in einem `vm.createContext`-Fremd-Realm — die
   Prototyp-Fallen vom 27.07. bleiben damit vermieden, s. Kommentar unten bei
   `ladeKern`). Normalbetrieb bleibt vollständig auf `new Function(...)`.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { webcrypto } = crypto;
const { BILDMARKE_PLATZ } = require('../tools/lib/bibliotheken-einsetzen.js');

const ABDECKUNG_TEMPDATEI = !!process.env.KERN_ABDECKUNG_TEMPDATEI;
const ABDECKUNG_PFAD = path.join(os.tmpdir(), 'vivodepot-kern-abdeckung-' + process.pid + '.js');

// Baut einen Text EXAKT derselben Länge/Zeilenstruktur wie `html`: jedes
// Zeichen AUSSERHALB der beiden <script>-Körper wird durch ein Leerzeichen
// ersetzt (Zeilenumbrüche bleiben stehen). Ergebnis: script1/script2 landen
// in der Rekonstruktion auf GENAU denselben Zeilennummern wie in
// `vivodepot.html` — kein einzelner linearer Offset könnte das leisten, weil
// zwischen den beiden <script>-Blöcken beliebig viel HTML liegt (der Grund,
// warum der Auftrag „Zeilenversatz ist der Kern der Aufgabe" nennt). Robuster
// als ein von Hand berechneter `lineOffset`: die Übereinstimmung folgt aus
// der Konstruktion, nicht aus einer Rechnung, die falsch sein könnte.
function baueZeilentreueQuelle(html, bounds) {
  const chars = html.split('');
  for (let i = 0; i < chars.length; i++) {
    let drin = false;
    for (const [a, b] of bounds) { if (i >= a && i < b) { drin = true; break; } }
    if (!drin && chars[i] !== '\n') chars[i] = ' ';
  }
  return chars.join('');
}

/* ── Die async-Falle laut machen (27.07.2026, Posten 41) ──────────────────
   DER ANLASS. Eine Messung rief `subDepotEntsiegeln` — eine async-Funktion —
   in einem `try/catch` OHNE `await`. Der Aufruf gibt ein Promise zurück und
   wirft nicht; das `catch` fing nichts, und die Messung meldete
   „lesbar ohne Passwort — Bruch". Ein Krypto-Bruch, den es nicht gibt.

   Aufgefallen ist es nur, weil die unbehandelte Ablehnung das Skript
   abbrach — Zufall, kein Mechanismus. Hätte das Skript danach noch etwas
   ausgegeben, wäre die Falschmeldung stehen geblieben.

   `node --test` fängt das bereits: die Datei faellt, auch wenn der einzelne
   Test gruen durchlaeuft (gemessen). Ungeschuetzt sind die AD-HOC-Messungen,
   und ihr gemeinsamer Engpass ist dieses Modul — jede Messung gegen den Kern
   geht durch `ladeKern()`. Darum steht der Schalter hier und nicht in einem
   Satz, an den jemand denken muesste.

   57 Kern-Exporte sind async; die Angriffsflaeche ist entsprechend breit. */
if (!process.env.KERN_KEINE_REJECTION_WACHE && !process.__vdRejectionWache) {
  process.__vdRejectionWache = true;
  process.on('unhandledRejection', (grund) => {
    const e = grund instanceof Error ? grund : new Error(String(grund));
    e.message = 'UNBEHANDELTE PROMISE-ABLEHNUNG — vermutlich ein async-Aufruf ohne `await`.\n' +
      'Ein try/catch faengt so NICHTS und meldet Erfolg, wo etwas geworfen hat:\n  ' + e.message;
    throw e;
  });
}

const REPO = path.join(__dirname, '..');
const HTML_PATH = process.env.KERN_HTML_PATH
  ? path.resolve(process.env.KERN_HTML_PATH)
  : path.join(REPO, 'vivodepot.html');
const PORT_VERBATIM_PATH = path.join(REPO, 'vivodepot-krypto-kern-PORT-VERBATIM.js');

/* FASSUNGSVERGLEICH BEI FREMDER DATEI (11.10.2026). Dieser Adapter nennt in seiner Ausgabeliste Namen des Kerns, neben dem
   er liegt. Lädt er über KERN_HTML_PATH oder `opts.htmlPfad` eine ANDERE Datei, kann sie eine andere Fassung tragen. Ein
   älterer Kern unter neuerem Adapter ist an vielen Stellen per typeof abgesichert; ein NEUERER Kern unter älterem Adapter
   (oder ein Name, den die Absicherung vergaß) scheiterte bisher mit `<name> is not defined`, ohne dass jemand sah, warum.
   Gemessen am 11.10.2026: die Proben eines Quellstands luden einen Kern einer anderen Fassung und fielen an einem Namen.
   Darum: scheitert das Auswerten einer fremden Datei, deren Fassungsstempel (SCHALEN_STAND) von dem des eigenen Baums
   abweicht, steht der Grund in EINEM Satz vor der ursprünglichen Meldung. Verglichen wird nur der Stempel, nie die Bytes:
   eine abgewandelte Kopie DERSELBEN Fassung (Rot-Beweis an einer Kopie) lädt wie bisher, und eine andere Fassung, die
   fehlerfrei lädt, lädt ebenfalls wie bisher — ohne Meldung, ohne Abbruch. */
const EIGENER_KERN_PFAD = path.join(REPO, 'vivodepot.html');
function fassungsStempelAus(text) {
  const m = /const SCHALEN_STAND = '(v\d+)'/.exec(String(text || ''));
  return m ? m[1] : null;
}
/* Der eine Satz, oder null (dieselbe Datei, dieselbe Fassung, oder der eigene Kern ist nicht lesbar). `eigenerText` nur für
   die Probe; sonst wird der Kern des eigenen Baums gelesen. */
function fassungsAbweichung(geladenerPfad, geladenerText, eigenerText) {
  if (path.resolve(geladenerPfad) === EIGENER_KERN_PFAD) return null;
  let eigener = eigenerText;
  if (eigener === undefined) { try { eigener = fs.readFileSync(EIGENER_KERN_PFAD, 'utf8'); } catch (_) { return null; } }
  const adapter = fassungsStempelAus(eigener);
  const datei = fassungsStempelAus(geladenerText);
  if (!adapter || adapter === datei) return null;
  return 'Der Testadapter gehört zur Fassung ' + adapter + ', die geladene Datei ' + geladenerPfad + ' trägt '
    + (datei ? 'die Fassung ' + datei : 'keinen Fassungsstempel') + ' — Adapter und Kern stammen nicht aus demselben Stand.';
}

// Erwarteter Hash des Krypto-Blocks (== vivodepot-krypto-kern-PORT-VERBATIM.js).
// Umbau „Englisch vor v1" (14.09.2026): der Block selbst (Krypto-Logik) ist byte-identisch
// geblieben -- nur ZWEI Kennung-BEISPIELE im Kopf-Kommentar wurden mitgezogen (sozialversicherung.gdb
// -> socialInsurance.degreeOfDisabilityGdb, gesundheit.blutgruppe/identitaet.vorname ->
// health.bloodType/identity.givenName), wie jede andere Kennung-Erwähnung im restlichen Kern auch.
// Neuer Pin gegen PORT-VERBATIM.js nachgerechnet (beide weiterhin byte-identisch).
const BLOCK_HASH_ERWARTET = 'e0d980652592cb2347c4f2b2e94db05d1e1b9c475cec2dfab7fa35001becd835';

/* ── Script-Block-Extraktion ─────────────────────────────────────────────── */
function extrahiereScripts(html) {
  const OPEN = '<script>', CLOSE = '</script>';
  const o1 = html.indexOf(OPEN), o1e = o1 + OPEN.length;
  const c1 = html.indexOf(CLOSE, o1e);
  const o2 = html.indexOf(OPEN, c1), o2e = o2 + OPEN.length;
  const c2 = html.indexOf(CLOSE, o2e);
  if (o1 < 0 || c1 < 0 || o2 < 0 || c2 < 0) {
    throw new Error('Konnte die beiden <script>-Blöcke nicht finden.');
  }
  return { script1: html.slice(o1e, c1), script2: html.slice(o2e, c2), bounds: [[o1e, c1], [o2e, c2]] };
}

/* Das Kopf-Skript <script id="erscheinungsbild"> (v894/v896): Region AB_WERK_ERSCHEINUNGSBILD_PRODUKT, Regeln, Prüfen, Anwenden.
   Seit v896 trägt es auch die Schriften, aus denen die PDF-Schrift kommt — darum lädt ladeKern es mit, VOR Script 1 wie im Dokument.
   Im DOM-Stub prüft es, wendet aber nichts an (erscheinungsbildAnwenden verlangt CSSOM). Fehlt das Skript (Kern vor v894), null. */
function extrahiereErscheinungsbild(html) {
  const OPEN = '<script id="erscheinungsbild">', CLOSE = '</script>';
  const o = html.indexOf(OPEN);
  if (o < 0) return null;
  const oe = o + OPEN.length, c = html.indexOf(CLOSE, oe);
  if (c < 0) return null;
  return { kopf: html.slice(oe, c), bounds: [oe, c] };
}
const ERSCHEINUNGSBILD_REGION = /(\/\* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:BEGIN \*\/\n)([\s\S]*?)(\/\* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:END \*\/)/;
const BRANDING_PRODUKT_REGION = /(\/\* AB_WERK_BRANDING_PRODUKT:BEGIN \*\/\n)([\s\S]*?)(\/\* AB_WERK_BRANDING_PRODUKT:END \*\/)/;
const RECHTSRAUM_PRODUKT_REGION = /(\/\* AB_WERK_RECHTSRAUM_PRODUKT:BEGIN \*\/\n)([\s\S]*?)(\/\* AB_WERK_RECHTSRAUM_PRODUKT:END \*\/)/;

// Kanonischer Krypto-Block: Inhalt zwischen den Tags, ohne das eine führende
// Zeilenende direkt hinter "<script>". Entspricht byte-genau dem Inhalt der
// Zeilen 216–474 (== PORT-VERBATIM.js).
function kryptoBlock(script1) {
  return script1.startsWith('\n') ? script1.slice(1) : script1;
}

function sha256(s) {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}

/* ── DOM-Stub: universelles Element via Proxy ────────────────────────────── */
function makeEl() {
  const store = { innerHTML: '', textContent: '', value: '', checked: false, className: '' };
  let styleObj = null, classListObj = null;
  const noop = () => undefined;
  return new Proxy(store, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'style') { if (!styleObj) styleObj = makeEl(); return styleObj; }
      if (prop === 'classList') {
        if (!classListObj) classListObj = { add: noop, remove: noop, toggle: noop, contains: () => false };
        return classListObj;
      }
      if (prop === 'querySelector') return () => makeEl();
      if (prop === 'querySelectorAll') return () => [];
      if (prop === 'appendChild' || prop === 'removeChild') return (x) => x;
      if (prop === 'insertAdjacentHTML') return (pos, html) => {
        if (pos === 'afterbegin') t.innerHTML = String(html) + (t.innerHTML || '');
        else t.innerHTML = (t.innerHTML || '') + String(html);
      };
      // CSS-Custom-Properties aufzeichnen, damit Tests gesetzte Variablen lesen können
      // (z. B. --vm-chrome beim Sub-Depot-Betreten). Rein additiv; vorher noop.
      if (prop === 'setProperty') return (k, v) => { t['__sp__' + k] = String(v); };
      if (prop === 'removeProperty') return (k) => { delete t['__sp__' + k]; };
      if (prop === 'getPropertyValue') return (k) =>
        (Object.prototype.hasOwnProperty.call(t, '__sp__' + k) ? t['__sp__' + k] : '');
      if (prop === 'getAttribute') return () => null;
      return noop; // focus/remove/setAttribute/addEventListener/onclick…
    },
    set(t, prop, val) { t[prop] = val; return true; },
  });
}
/* ── `getElementById` liefert `null`, wenn es die ID nicht gibt (A248, 16.08.2026) ──
   BIS HEUTE gab der Stub fuer JEDE angefragte ID ein Phantom zurueck, nie `null`.
   Das machte jede Probe blind gegen die haeufigste DOM-Fehlerklasse ueberhaupt:
   ein Element holen, das es nicht gibt, und ungeprueft weiterverwenden. Im
   Browser wirft das; hier lief es durch.

   DIE MESSUNG, DIE DEN SCHALTER UMGELEGT HAT. Zwei Anlaeufe zuvor nannten 378
   bzw. 261 blinde Proben. Beide Zahlen waren Artefakte des MESSMODELLS, nicht
   des Produkts: sie liessen auch `document.documentElement` und `document.body`
   zu `null` werden. Beide sind im Browser NIE `null` — sie tragen nur kein
   `id`-Attribut, weshalb eine Vorbelegung aus den `id="…"`-Attributen sie
   verfehlt. Mit dieser einen Korrektur faellt die Zahl auf NULL: das Produkt
   ist an jeder Stelle, die eine echte ID nachschlaegt, bereits abgesichert.

   WARUM DAS KEINE LEERMESSUNG IST. Positivkontrolle gefahren: EINE echte ID
   (`app`) aus der Menge genommen → 198 Fehlschlaege. Die Null ist also
   gemessen, nicht erschlichen. `tests/load-kern-null-modell.test.js` haelt
   diese Kontrolle dauerhaft, damit der Stub nicht still zum Phantom-fuer-alles
   zurueckfaellt.

   DIE GRENZE, die dazugehoert: die Menge kommt aus den statischen
   `id="…"`-Attributen der HTML-Quelle. Ein Element, das der Code zur Laufzeit
   mit einer neuen ID erzeugt und danach sucht, gaebe hier `null` — heute
   passiert das nirgends (sonst waere die Suite rot). Geschieht es einmal,
   faellt es auf, und das ist die richtige Richtung.

   `getAttribute` liefert im selben Stub weiterhin unbedingt `null` — und das
   BLEIBT so, jetzt aber gemessen statt offengelassen (16.08.2026, Zug 5 des
   Produkt-Reste-Auftrags):

   Ueber die gesamte Suite wird der Stub-`getAttribute` GENAU ZWEIMAL gerufen,
   beide Male mit `data-bereich`, beide aus derselben Stelle im Kern
   (`flowMappeMetadaten`). Vier `.getAttribute(`-Stellen stehen in den Proben
   selbst; drei davon laufen unter Playwright am echten DOM, die vierte
   (`fix-a62-geltungsbereich`) zerlegt einen String und fasst kein Element an.

   Warum trotzdem nicht geschaerft: es gibt hier nichts zu schaerfen. Bei
   `getElementById` existiert ein Modell der Wahrheit — die statischen IDs der
   HTML-Quelle. Fuer Attribute existiert keines: der Stub haelt keine Elemente,
   also auch keine Attributwerte. Ein `getAttribute`, das wirft, wuerde wieder
   das Modell messen statt den Browser — genau der Fehler, den A248 abgestellt
   hat.

   Der eine Ort, an dem die Luecke etwas verdeckte, ist stattdessen dort
   benannt worden, wo sie wirkt: `tests/mappe-upload.test.js` behauptete
   „Default-Bereich aus der Knopfreihe" und pruefte in Wahrheit die
   Normalisierung in `mappeEintragHinzufuegen`. Beschriftung richtiggestellt,
   Rest als Playwright-Luecke benannt. */
const _VORHANDENE_IDS = new Set(
  (fs.readFileSync(HTML_PATH, 'utf8').match(/\sid="[A-Za-z0-9_-]+"/g) || [])
    .map((treffer) => treffer.slice(5, -1))
    /* Die zwei Sentinel der Wurzelelemente — sie tragen kein id-Attribut, sind
       im Browser aber immer da. */
    .concat(['__html', '__body']));

function makeDocument() {
  const cache = new Map();
  const doc = {
    getElementById: (id) => {
      if (!cache.has(id)) {
        if (!_VORHANDENE_IDS.has(id)) return null;
        cache.set(id, makeEl());
      }
      return cache.get(id);
    },
    createElement: () => makeEl(),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    addEventListener: () => {},
    get documentElement() { return doc.getElementById('__html'); },
    get body() { return doc.getElementById('__body'); },
  };
  return doc;
}

/* ── Kontext bauen, Blöcke laden, interne Bindings exportieren ───────────── */
// Kern-Verschluss (18.09.2026, U2-ADR-509): EXPORT_HOOK selbst muss jetzt INNERHALB des
// Kern-IIFE laufen (s. spliceVorKernVerschluss), sonst sieht es keinen der eingeschlossenen
// Namen. Ein `return` dort würde nur aus DIESEM IIFE zurückkehren, nicht aus der äußeren
// new Function() — sein Ergebnis ginge verloren (V wäre `undefined`). Darum schreibt der Hook
// stattdessen in eine Variable, die AUSSERHALB des IIFE deklariert ist (`var`, hoisted auf die
// äußere Funktion) — die bare Zuweisung von innen löst über die Scope-Kette nach außen auf,
// unabhängig von "use strict". Die äußere Quelle gibt diese Variable danach zurück.
const EXPORT_HOOK = `
var _calls = (typeof FORMAT_CALLS !== 'undefined' ? FORMAT_CALLS : {});
;__LOAD_KERN_EXPORT__ = {
  /* Signing, checking and encrypting one certain form lives in crypto/ since 2026-12-23 (U2-ADR-146, addendum). The probes keep the earlier names:
     here they lead to the same function behind its entry in FORMAT_CALLS. An older kernel still has them itself. */
  sdJwtKompaktLesen: (typeof sdJwtKompaktLesen !== 'undefined' ? sdJwtKompaktLesen : _calls['sd-jwt.read']),
  sdJwtSelbstSignaturPruefen: (typeof sdJwtSelbstSignaturPruefen !== 'undefined' ? sdJwtSelbstSignaturPruefen : _calls['sd-jwt.check-signature']),
  sdJwtOffenlegungenGebunden: (typeof sdJwtOffenlegungenGebunden !== 'undefined' ? sdJwtOffenlegungenGebunden : _calls['sd-jwt.disclosures-bound']),
  _eudiwDigest: (typeof _eudiwDigest !== 'undefined' ? _eudiwDigest : _calls['sd-jwt.digest']),
  eudiwSdJwtVcSerialisieren: (typeof eudiwSdJwtVcSerialisieren !== 'undefined' ? eudiwSdJwtVcSerialisieren : _calls['sd-jwt.serialize']),
  eudiwOid4vpWrapper: (typeof eudiwOid4vpWrapper !== 'undefined' ? eudiwOid4vpWrapper : _calls['sd-jwt.presentation']),
  sdjwtHalterSchluessel: (typeof sdjwtHalterSchluessel !== 'undefined' ? sdjwtHalterSchluessel : _calls['sd-jwt.holder-key']),
  _shlTeile: (typeof _shlTeile !== 'undefined' ? _shlTeile : _calls['health-link.parts']),
  auszugLinkTeile: (typeof auszugLinkTeile !== 'undefined' ? auszugLinkTeile : _calls['health-link.from-file']),
  shlUriBauen: (typeof shlUriBauen !== 'undefined' ? shlUriBauen : _calls['health-link.build']),
  shlLinkAusRueckgabe: (typeof shlLinkAusRueckgabe !== 'undefined' ? shlLinkAusRueckgabe : _calls['health-link.build-from-return']),
  shlLinkLesen: (typeof shlLinkLesen !== 'undefined' ? shlLinkLesen : _calls['health-link.read']),
  shlJweOeffnen: (typeof shlJweOeffnen !== 'undefined' ? shlJweOeffnen : _calls['health-link.open']),
  shlLinkMitAbholseite: (typeof shlLinkMitAbholseite !== 'undefined' ? shlLinkMitAbholseite : (_calls['health-link.with-page'] && ((link) => _calls['health-link.with-page'](link, _pickupPage())))),
  shlAblageUrlPruefen: (typeof shlAblageUrlPruefen !== 'undefined' ? shlAblageUrlPruefen : (typeof linkAddressCheck === 'function' ? linkAddressCheck : undefined)),
  shlEinmaligZusage: (typeof shlEinmaligZusage !== 'undefined' ? shlEinmaligZusage : (typeof linkOneTime === 'function' ? linkOneTime : undefined)),
  ablageRueckgabeLesen: (typeof ablageRueckgabeLesen !== 'undefined' ? ablageRueckgabeLesen : (typeof linkReturnRead === 'function' ? linkReturnRead : undefined)),
  SHL_FREIGABEWEGE: (typeof SHL_FREIGABEWEGE !== 'undefined' ? SHL_FREIGABEWEGE : (_calls['health-link.ways'] && _calls['health-link.ways']())),
  SHL_EMPFANG_HOECHSTENS: (typeof SHL_EMPFANG_HOECHSTENS !== 'undefined' ? SHL_EMPFANG_HOECHSTENS : (_calls['health-link.most-characters'] && _calls['health-link.most-characters']())),
  EUDIW_MIME: (typeof EUDIW_MIME !== 'undefined' ? EUDIW_MIME : (_calls['sd-jwt.mime'] && _calls['sd-jwt.mime'](true))),
  /* What the standards say, as the probes expect it; the source files keep their own constants to themselves. */
  EUDIW_SD_JWT_TYP: (typeof EUDIW_SD_JWT_TYP !== 'undefined' ? EUDIW_SD_JWT_TYP : 'dc+sd-jwt'),
  EUDIW_SD_HASH_ALG: (typeof EUDIW_SD_HASH_ALG !== 'undefined' ? EUDIW_SD_HASH_ALG : 'sha-256'),
  EUDIW_SELBSTAUSKUNFT_TYP: (typeof EUDIW_SELBSTAUSKUNFT_TYP !== 'undefined' ? EUDIW_SELBSTAUSKUNFT_TYP : 'vivodepot-selbstauskunft+jwt'),
  SHL_URI_PRAEFIX: (typeof SHL_URI_PRAEFIX !== 'undefined' ? SHL_URI_PRAEFIX : 'shlink:/'),
  SHL_FREIGABEWEG_STANDARD: (typeof SHL_FREIGABEWEG_STANDARD !== 'undefined' ? SHL_FREIGABEWEG_STANDARD : 'direkt'),
  STRINGS, SEKTOR_BY_ID, leeresDepot, uuidV4, Modus, kernAPI, heuteLokal,
  VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL, VOLLEXPORT_STRUKTURELL_SCHLUESSEL, VOLLEXPORT_FELDWEISE_SCHLUESSEL,
  // Posten „Vollimport ist kein Vollimport" (11.09.2026) — typeof-abgesichert, weil manche
  // Proben (z. B. wizard-optionen-aus-materialisieren-u2-adr-341.test.js über kernVonCommit)
  // ältere Kern-Fassungen laden, die diese Namen noch nicht kennen (s. Regel „Neuer Kern-Export:
  // typeof absichern"). KEINE Backticks in diesem Kommentar — EXPORT_HOOK ist selbst ein
  // Template-Literal, ein Backtick hier bricht es mitten durch (Werkzeug-Falle, s. Memory).
  anlassLetzteStelle: (typeof anlassLetzteStelle === 'function' ? anlassLetzteStelle : undefined),
  depotSperren: (typeof depotSperren !== 'undefined' ? depotSperren : undefined),
  depotOeffnen: (typeof depotOeffnen !== 'undefined' ? depotOeffnen : undefined),
  exportAuswahlEphemerAnwenden: (typeof exportAuswahlEphemerAnwenden !== 'undefined' ? exportAuswahlEphemerAnwenden : undefined),
  anfrageAntwortDatensatz: (typeof anfrageAntwortDatensatz !== 'undefined' ? anfrageAntwortDatensatz : undefined),
  subDepotAnlegen: (typeof subDepotAnlegen !== 'undefined' ? subDepotAnlegen : undefined),
  subKontextBetreten: (typeof subKontextBetreten !== 'undefined' ? subKontextBetreten : undefined),
  subKontextVerlassen: (typeof subKontextVerlassen !== 'undefined' ? subKontextVerlassen : undefined),
  empfaengerZuschnittModell: (typeof empfaengerZuschnittModell !== 'undefined' ? empfaengerZuschnittModell : undefined),
  personName: (typeof personName !== 'undefined' ? personName : undefined),
  cardContactsQrText: (typeof cardContactsQrText !== 'undefined' ? cardContactsQrText : undefined),
  situationPdfMeta: (typeof situationPdfMeta !== 'undefined' ? situationPdfMeta : undefined),
  vollDepotPdfMeta: (typeof vollDepotPdfMeta !== 'undefined' ? vollDepotPdfMeta : undefined),
  anlassPdfMeta: (typeof anlassPdfMeta !== 'undefined' ? anlassPdfMeta : undefined),
  anfrageAbsender: (typeof anfrageAbsender !== 'undefined' ? anfrageAbsender : undefined),
  akteurSelbstErklaeren: (typeof akteurSelbstErklaeren !== 'undefined' ? akteurSelbstErklaeren : undefined),
  sensibelFeldSetzen: (typeof sensibelFeldSetzen !== 'undefined' ? sensibelFeldSetzen : undefined),
  personNameZurAusgabe: (typeof personNameZurAusgabe !== 'undefined' ? personNameZurAusgabe : undefined),
  verweisZieleNachziehen: (typeof verweisZieleNachziehen !== 'undefined' ? verweisZieleNachziehen : undefined),
  anlassFertigHTML: (typeof anlassFertigHTML === 'function' ? anlassFertigHTML : undefined),
  anlassAufgabenHTML: (typeof anlassAufgabenHTML === 'function' ? anlassAufgabenHTML : undefined),
  herausgabeAnHTML: (typeof herausgabeAnHTML === 'function' ? herausgabeAnHTML : undefined),
  _feldErwartetDokument: (typeof _feldErwartetDokument === 'function' ? _feldErwartetDokument : undefined),
  codeChipInhaltHTML: (typeof codeChipInhaltHTML === 'function' ? codeChipInhaltHTML : undefined),
  codeChipKlartext: (typeof codeChipKlartext === 'function' ? codeChipKlartext : undefined),
  anlassAusgabeStandard: (typeof anlassAusgabeStandard !== 'undefined' ? anlassAusgabeStandard : undefined),
  summaryOccasionId: (typeof summaryOccasionId === 'function' ? summaryOccasionId : undefined),
  summaryOccasionForArea: (typeof summaryOccasionForArea === 'function' ? summaryOccasionForArea : undefined),
  documentLinesModel: (typeof documentLinesModel !== 'undefined' ? documentLinesModel : undefined),
  documentPdfOutput: (typeof documentPdfOutput === 'function' ? documentPdfOutput : undefined),
  blackboxDateiname: (typeof blackboxDateiname === 'function' ? blackboxDateiname : undefined),
  feldAusgabeBeschriftung: (typeof feldAusgabeBeschriftung === 'function' ? feldAusgabeBeschriftung : undefined),
  // Ein Personen-Wähler (30.10.2026, Befund UX-PERSONENWAEHLER-DREIFACH); ältere Kerne kennen sie nicht.
  personAusEingabeFinden: (typeof personAusEingabeFinden === 'function' ? personAusEingabeFinden : undefined),
  personFindenNachName: (typeof personFindenNachName === 'function' ? personFindenNachName : undefined),
  _personNeuMaskeHTML: (typeof _personNeuMaskeHTML === 'function' ? _personNeuMaskeHTML : undefined),
  flowPersonNeuAnlegen: (typeof flowPersonNeuAnlegen === 'function' ? flowPersonNeuAnlegen : undefined),
  cardPeopleWithoutPhone: (typeof cardPeopleWithoutPhone === 'function' ? cardPeopleWithoutPhone : undefined),
  _kreisPersonAuswahlHTML: (typeof _kreisPersonAuswahlHTML === 'function' ? _kreisPersonAuswahlHTML : undefined),   // 09.10.2026, ältere Kerne kennen sie nicht
  subDepotWiderspruchErfassen: (typeof subDepotWiderspruchErfassen === 'function' ? subDepotWiderspruchErfassen : undefined),
  subDepotWiderspruchEntfernen: (typeof subDepotWiderspruchEntfernen === 'function' ? subDepotWiderspruchEntfernen : undefined),
  prueftermineWidersprueche: (typeof prueftermineWidersprueche === 'function' ? prueftermineWidersprueche : undefined),
  subDepotOffeneWidersprueche: (typeof subDepotOffeneWidersprueche === 'function' ? subDepotOffeneWidersprueche : undefined),
  subDepotEigenenWiderspruchErfassen: (typeof subDepotEigenenWiderspruchErfassen === 'function' ? subDepotEigenenWiderspruchErfassen : undefined),   // 07.11.2026, ältere Kerne kennen sie nicht
  subDepotVorsorgeAnweisungSetzen: (typeof subDepotVorsorgeAnweisungSetzen === 'function' ? subDepotVorsorgeAnweisungSetzen : undefined),
  flowSubDepotVorsorgeAnweisung: (typeof flowSubDepotVorsorgeAnweisung === 'function' ? flowSubDepotVorsorgeAnweisung : undefined),
  prueftermineVorsorgeAnweisungen: (typeof prueftermineVorsorgeAnweisungen === 'function' ? prueftermineVorsorgeAnweisungen : undefined),
  flowSubDepotBlackboxExport: (typeof flowSubDepotBlackboxExport === 'function' ? flowSubDepotBlackboxExport : undefined),
  // The writer of the patient summary is formats/fhir-ips.js since 2026-12-23 (U2-ADR-146); the probes keep their names, an older kernel has functions of its own.
  custodyCover: (typeof custodyCover === 'function' ? custodyCover : undefined),
  flowMappeVerwahrungHerunterladen: (typeof flowMappeVerwahrungHerunterladen === 'function' ? flowMappeVerwahrungHerunterladen : undefined),
  // The document of the person from a held original (U2-ADR-146, F5; formats/eu-lab.js); an older kernel has functions of its own.
  personDocumentType: (typeof personDocumentType === 'function' ? personDocumentType : undefined),
  personDocument: (typeof personDocument === 'function' ? personDocument : (typeof euLabDokumentDerPerson === 'function' ? euLabDokumentDerPerson : undefined)),
  flowPersonDocumentDownload: (typeof flowPersonDocumentDownload === 'function' ? flowPersonDocumentDownload : (typeof flowMappeEuLabDerPersonHerunterladen === 'function' ? flowMappeEuLabDerPersonHerunterladen : undefined)),
  flowOriginalPdf: (typeof flowOriginalPdf === 'function' ? flowOriginalPdf : undefined),
  originalPdfBlob: (typeof originalPdfBlob === 'function' ? originalPdfBlob : undefined),
  _linkScope: (typeof _linkScope === 'function' ? _linkScope : undefined),
  documentPdfModel: (typeof documentPdfModel !== 'undefined' ? documentPdfModel : undefined),
  originalPdfTemplate: (typeof originalPdfTemplate === 'function' ? originalPdfTemplate : undefined),
  // The types of originals come from modules (FF06, 23.12.2026); an older kernel has a list of its own.
  get MED_DOK_TYPEN() { return typeof originalTypes === 'function' ? originalTypes() : MED_DOK_TYPEN; },
  mappeEintrag: (typeof mappeEintrag === 'function' ? mappeEintrag : undefined),
  prueftermineUebergaben: (typeof prueftermineUebergaben === 'function' ? prueftermineUebergaben : undefined),
  _volljaehrigAm: (typeof _volljaehrigAm === 'function' ? _volljaehrigAm : undefined),
  kindDateiEinrichten: (typeof kindDateiEinrichten === 'function' ? kindDateiEinrichten : undefined),
  kindDateiAktualisieren: (typeof kindDateiAktualisieren === 'function' ? kindDateiAktualisieren : undefined),
  kindDateienMitschreiben: (typeof kindDateienMitschreiben === 'function' ? kindDateienMitschreiben : undefined),
  kindDateiVeraltet: (typeof kindDateiVeraltet === 'function' ? kindDateiVeraltet : undefined),
  kindDateiStand: (typeof kindDateiStand === 'function' ? kindDateiStand : undefined),
  kindDateiOrtVorschlag: (typeof kindDateiOrtVorschlag === 'function' ? kindDateiOrtVorschlag : undefined),
  prueftermineKindDateien: (typeof prueftermineKindDateien === 'function' ? prueftermineKindDateien : undefined),
  flowKindDateiEinrichten: (typeof flowKindDateiEinrichten === 'function' ? flowKindDateiEinrichten : undefined),
  // Lücke 4 A1 (05.11.2026): die Abbildung der Person aus „Meine Menschen“ auf Feldregister-Kennungen.
  PERSON_REGISTER_KENNUNG: (typeof PERSON_REGISTER_KENNUNG !== 'undefined' ? PERSON_REGISTER_KENNUNG : undefined),
  PERSON_REGISTER_UNTERFELDER: (typeof PERSON_REGISTER_UNTERFELDER !== 'undefined' ? PERSON_REGISTER_UNTERFELDER : undefined),
  // Arten von Einträgen mit Einzelangaben (Inhalts-Modul entry-kinds, 23.12.2026).
  ENTRY_KINDS: (typeof ENTRY_KINDS !== 'undefined' ? ENTRY_KINDS : undefined),
  ENTRY_KEYS: (typeof ENTRY_KEYS !== 'undefined' ? ENTRY_KEYS : undefined),
  ENTRY_DETAILS: (typeof ENTRY_DETAILS !== 'undefined' ? ENTRY_DETAILS : undefined),
  entryKindOf: (typeof entryKindOf !== 'undefined' ? entryKindOf : undefined),
  entryDetailText: (typeof entryDetailText !== 'undefined' ? entryDetailText : undefined),
  entryAmountButtonHTML: (typeof entryAmountButtonHTML !== 'undefined' ? entryAmountButtonHTML : undefined),
  chipAngabenAnzeige: (typeof chipAngabenAnzeige !== 'undefined' ? chipAngabenAnzeige : undefined),
  _kindDateiKarteHTML: (typeof _kindDateiKarteHTML === 'function' ? _kindDateiKarteHTML : undefined),   // KIND-POD-OHNE-ABLAUF, Nachtrag (07.11.2026)
  ANFRAGE_PERSON_FELDER: (typeof ANFRAGE_PERSON_FELDER !== 'undefined' ? ANFRAGE_PERSON_FELDER : undefined),   // Lücke 4, A3
  anfragePersonZeilen: (typeof anfragePersonZeilen === 'function' ? anfragePersonZeilen : undefined),
  listenVorschlaegeAbWerk: (typeof listenVorschlaegeAbWerk !== 'undefined' ? listenVorschlaegeAbWerk : undefined),   // Pro E14 (25.10.2026)
  listenVorschlaegeUebernehmen: (typeof listenVorschlaegeUebernehmen !== 'undefined' ? listenVorschlaegeUebernehmen : undefined),
  listenVorschlaegeHTML: (typeof listenVorschlaegeHTML !== 'undefined' ? listenVorschlaegeHTML : undefined),
  listenEintragTeile: (typeof listenEintragTeile === 'function' ? listenEintragTeile : undefined),   // Eintragszeile am Bildschirm (Nachtrag U2-ADR-497, 01.11.2026)
  pdfFussZeilen: (typeof pdfFussZeilen === 'function' ? pdfFussZeilen : undefined),   // PDF-Fuß bricht nur an Trennpunkten (02.11.2026)
  listenEintragZeileHTML: (typeof listenEintragZeileHTML === 'function' ? listenEintragZeileHTML : undefined),
  KIND_DATEI_ORTE: (typeof KIND_DATEI_ORTE !== 'undefined' ? KIND_DATEI_ORTE : undefined),
  _kindDateiSitzungsZiele: (typeof _kindDateiSitzungsZiele !== 'undefined' ? _kindDateiSitzungsZiele : undefined),
  _kindPodAblauf: (typeof _kindPodAblauf === 'function' ? _kindPodAblauf : undefined),   // Kind-Datei im Pod (05.11.2026)
  _kindPodJahreswechsel: (typeof _kindPodJahreswechsel === 'function' ? _kindPodJahreswechsel : undefined),   // KIND-ABLAUF-VERRAET-GEBURTSDATUM, KIND-POD-OHNE-ABLAUF (07.11.2026)
  _kindPodIstJahreswechsel: (typeof _kindPodIstJahreswechsel === 'function' ? _kindPodIstJahreswechsel : undefined),
  _kindPodGeburtsjahr: (typeof _kindPodGeburtsjahr === 'function' ? _kindPodGeburtsjahr : undefined),
  _kindPodFristJahre: (typeof _kindPodFristJahre === 'function' ? _kindPodFristJahre : undefined),
  _kindPodFristFehlt: (typeof _kindPodFristFehlt === 'function' ? _kindPodFristFehlt : undefined),
  _volljaehrigAb: (typeof _volljaehrigAb === 'function' ? _volljaehrigAb : undefined),
  VOLLIMPORT_MITNEHMEN_SCHLUESSEL: (typeof VOLLIMPORT_MITNEHMEN_SCHLUESSEL !== 'undefined' ? VOLLIMPORT_MITNEHMEN_SCHLUESSEL : undefined),
  VOLLIMPORT_DRAUSSEN_SCHLUESSEL: (typeof VOLLIMPORT_DRAUSSEN_SCHLUESSEL !== 'undefined' ? VOLLIMPORT_DRAUSSEN_SCHLUESSEL : undefined),
  VOLLIMPORT_REST_AUSGENOMMEN: (typeof VOLLIMPORT_REST_AUSGENOMMEN !== 'undefined' ? VOLLIMPORT_REST_AUSGENOMMEN : undefined),
  // STANDARDVORLAGE-NUR-DE (23.09.2026): Sprach-Hinweis an der deutschen Standardvorlage im englischen Produkt.
  wortlautVorlageHTML: (typeof wortlautVorlageHTML !== 'undefined' ? wortlautVorlageHTML : undefined),
  signaturStelleName: (typeof signaturStelleName !== 'undefined' ? signaturStelleName : undefined),
  _standardVorlage: (typeof _standardVorlage !== 'undefined' ? _standardVorlage : undefined),
  _datumDreifeldHTML: (typeof _datumDreifeldHTML !== 'undefined' ? _datumDreifeldHTML : undefined),   // Zielbild S4 (31.10.2026); ältere Fassungen laden ohne sie
  _datumDreifeldZusammensetzen: (typeof _datumDreifeldZusammensetzen !== 'undefined' ? _datumDreifeldZusammensetzen : undefined),
  _feldSichtbareTeile: (typeof _feldSichtbareTeile !== 'undefined' ? _feldSichtbareTeile : undefined),
  _datumDreifeldWertSetzen: (typeof _datumDreifeldWertSetzen !== 'undefined' ? _datumDreifeldWertSetzen : undefined),
  _abschnittTitelDoppelt: (typeof _abschnittTitelDoppelt !== 'undefined' ? _abschnittTitelDoppelt : undefined),
  renderErledigen: (typeof renderErledigen !== 'undefined' ? renderErledigen : undefined),
  oeffneErledigen: (typeof oeffneErledigen !== 'undefined' ? oeffneErledigen : undefined),
  empfaengerUnterfelderZurueck: (typeof empfaengerUnterfelderZurueck !== 'undefined' ? empfaengerUnterfelderZurueck : undefined),   // Teil C Kreis (07.11.2026); ältere Fassungen laden ohne sie
  kreisSchutzAngebot: (typeof kreisSchutzAngebot !== 'undefined' ? kreisSchutzAngebot : undefined),
  kreisAngebotVorlage: (typeof kreisAngebotVorlage !== 'undefined' ? kreisAngebotVorlage : undefined),
  _wertNachTor: (typeof _wertNachTor !== 'undefined' ? _wertNachTor : undefined),   // geschützte Angabe im Kreis freigeben (14.11.2026)
  nichtMitgeschicktSchutzSatz: (typeof nichtMitgeschicktSchutzSatz !== 'undefined' ? nichtMitgeschicktSchutzSatz : undefined),   // Einzahl/Mehrzahl im Kasten „Nicht mitgeschickt“ (14.11.2026)
  unterfelderMitListeName: (typeof unterfelderMitListeName !== 'undefined' ? unterfelderMitListeName : undefined),   // „<Liste>: <Unterfeld>, …“ im Kasten „Nicht mitgeschickt“ (14.11.2026)
  _anlassKachelnHTML: (typeof _anlassKachelnHTML !== 'undefined' ? _anlassKachelnHTML : undefined),
  _standardVorlageSprache: (typeof _standardVorlageSprache !== 'undefined' ? _standardVorlageSprache : undefined),
  importFormatWithRole: (typeof importFormatWithRole === 'function' ? importFormatWithRole : undefined),
  _importAnzeigeArtFuerFormat: (typeof _importAnzeigeArtFuerFormat === 'function' ? _importAnzeigeArtFuerFormat : undefined),
  vollimportNichtUebernommenNamen: (typeof vollimportNichtUebernommenNamen !== 'undefined' ? vollimportNichtUebernommenNamen : undefined),
  personPatchAusInlineNeuanlage: (typeof personPatchAusInlineNeuanlage !== 'undefined' ? personPatchAusInlineNeuanlage : undefined),
  PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88: (typeof PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88 !== 'undefined' ? PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88 : undefined),
  neuereFassungNurLesen: (typeof neuereFassungNurLesen !== 'undefined' ? neuereFassungNurLesen : undefined),
  // IMPORT A6 (07.11.2026): typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  migrationFehlerErgebnis: (typeof migrationFehlerErgebnis === 'function' ? migrationFehlerErgebnis : undefined),
  _migrationVersuchen: (typeof _migrationVersuchen === 'function' ? _migrationVersuchen : undefined),
  migrationFehlerBeschreibungText: (typeof migrationFehlerBeschreibungText === 'function' ? migrationFehlerBeschreibungText : undefined),   // A6: die Fehlerbeschreibung nach einem Migrationswurf (ältere Kerne kennen sie nicht)
  migrationFehlerBeschreibungDateiname: (typeof migrationFehlerBeschreibungDateiname === 'function' ? migrationFehlerBeschreibungDateiname : undefined),
  migrationFehlerBeschreibungSpeichern: (typeof migrationFehlerBeschreibungSpeichern === 'function' ? migrationFehlerBeschreibungSpeichern : undefined),
  dateiOeffnenMitPruefen: (typeof dateiOeffnenMitPruefen === 'function' ? dateiOeffnenMitPruefen : undefined),
  dateiOeffnenMitUebergeben: (typeof dateiOeffnenMitUebergeben === 'function' ? dateiOeffnenMitUebergeben : undefined),
  // Zerfall in Feld-Einheiten (18.08.2026) — Zug 1 gebaut und belegt, die Stufe wartet.
  CRYPTO_VERSION_ZERFALL, ZERFALL_ADRESSE_BYTES, ZERFALL_FACH_KENNUNG,
  _zerfallEinheiten, _zerfallZusammensetzen, depotSerialisierenV4, depotSerialisierenV3, _zerfallLesen,
  deriveAdressKeyV4, feldAdresseV4, _aadEinheitV4,
  _AAD_DEPOT_V2, deriveDepotKeyV2, importMasterHkdfKey, deriveMasterBits,
  PBKDF2_ITERATIONS,   // U2-ADR-230 (03.09.2026) — Wächter gegen eine Vor-Ort-Änderung der Konstante
  bytesToBase64, base64ToBytes, VdCrypto, normalizePassword,
  _bytesAlsBinaerstring,   // S17 („Die Base64-Grenzen", 09.08.2026)
  importMasterAesKey, deriveKey, _AAD_UEBERGABE_V2, CRYPTO_VERSION_AKTUELL, KRYPTO_VERSION_ALLOWLIST,
  depotAnlegen, depotSerialisieren, depotLaden, depotDateiname, istGueltigerUmschlag, umschlagEntpacken,
  // NOTFALLKARTE-VOLLMACHTART (17.10.2026): typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  formatVertreterAufloesen: (typeof formatVertreterAufloesen === 'function' ? formatVertreterAufloesen : undefined),
  _rowFilterPasses: (typeof _rowFilterPasses === 'function' ? _rowFilterPasses : undefined),
  // Option je Zeile (18.10.2026): typeof, weil ältere Kerne (opts.htmlPfad) den fünften Parameter nicht kennen.
  feldInputHTML: (typeof feldInputHTML === 'function' ? feldInputHTML : undefined),
  optionSichtbar: (typeof optionSichtbar === 'function' ? optionSichtbar : undefined),
  // S1 (17.10.2026): die Sicherung zur Probe öffnen. typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  sicherungPruefen: (typeof sicherungPruefen === 'function' ? sicherungPruefen : undefined),
  sicherungPruefenErgebnisText: (typeof sicherungPruefenErgebnisText === 'function' ? sicherungPruefenErgebnisText : undefined),
  sicherungDateiZuGross: (typeof sicherungDateiZuGross === 'function' ? sicherungDateiZuGross : undefined),
  anlegenAbweisungText: (typeof anlegenAbweisungText === 'function' ? anlegenAbweisungText : undefined),
  oeffnenAbweisungText: (typeof oeffnenAbweisungText === 'function' ? oeffnenAbweisungText : undefined),   // Klassenwächter: jede Abweisung beim Öffnen nennt ihren echten Grund (seit v929; ältere Kerne kennen sie nicht)
  idbGeoeffnetText: (typeof idbGeoeffnetText === 'function' ? idbGeoeffnetText : undefined),   // IDB-FALSCHES-PASSWORT (ältere Kerne kennen sie nicht)
  subDepotVersiegeln, subDepotEntsiegeln, subDepotAnlegen, flowKindSubDepotAnlegen,
  subDepotVertrauenOeffnen, subDepotVertrauenSchliessen,
  subDepotBlackboxExportieren, depotDateiAusUmschlag: (typeof depotDateiAusUmschlag !== 'undefined' ? depotDateiAusUmschlag : undefined),   // S8 (v970); ältere Schnappschüsse kennen sie nicht
  subDepotAushaengen, subDepotReaktivieren, verwaltungAktiv,
  uebergabeProtokollEintragen, uebergabeProtokollLoeschen,
  // Freigabe zurücknehmen (02.11.2026, Nachtrag U2-ADR-120/183). typeof-abgesichert (ältere Kerne).
  uebergabeAblageLesen: (typeof uebergabeAblageLesen !== 'undefined' ? uebergabeAblageLesen : undefined),
  uebergabeAblageVermerken: (typeof uebergabeAblageVermerken !== 'undefined' ? uebergabeAblageVermerken : undefined),
  // Erklärung bei Dritten und Ablauf des Freigabe-Links (13.12.2026)
  uebergabeErklaerungLesen: (typeof uebergabeErklaerungLesen !== 'undefined' ? uebergabeErklaerungLesen : undefined),
  uebergabeErklaerungEintragen: (typeof uebergabeErklaerungEintragen !== 'undefined' ? uebergabeErklaerungEintragen : undefined),
  uebergabeErklaerungGrundlagen: (typeof uebergabeErklaerungGrundlagen !== 'undefined' ? uebergabeErklaerungGrundlagen : undefined),
  _erklaerungsGrundlagenAusModulen: (typeof _erklaerungsGrundlagenAusModulen !== 'undefined' ? _erklaerungsGrundlagenAusModulen : undefined),
  declarationRecord: (typeof declarationRecord !== 'undefined' ? declarationRecord : undefined),
  uebergabeErklaerungZeilen: (typeof uebergabeErklaerungZeilen !== 'undefined' ? uebergabeErklaerungZeilen : undefined),
  uebergabeErklaerungPdfZeilen: (typeof uebergabeErklaerungPdfZeilen !== 'undefined' ? uebergabeErklaerungPdfZeilen : undefined),
  uebergabeErklaerungPdfTitel: (typeof uebergabeErklaerungPdfTitel !== 'undefined' ? uebergabeErklaerungPdfTitel : undefined),
  uebergabeErklaerungPdfErzeugen: (typeof uebergabeErklaerungPdfErzeugen !== 'undefined' ? uebergabeErklaerungPdfErzeugen : undefined),
  uebergabeErklaerungHerausgeben: (typeof uebergabeErklaerungHerausgeben !== 'undefined' ? uebergabeErklaerungHerausgeben : undefined),
  flowUebergabeErklaerungErfassen: (typeof flowUebergabeErklaerungErfassen !== 'undefined' ? flowUebergabeErklaerungErfassen : undefined),
  uebergabeFreigabeAblaufText: (typeof uebergabeFreigabeAblaufText !== 'undefined' ? uebergabeFreigabeAblaufText : undefined),
  uebergabeAktionenHTML: (typeof uebergabeAktionenHTML !== 'undefined' ? uebergabeAktionenHTML : undefined),
  _erklaerungFelderHTML: (typeof _erklaerungFelderHTML !== 'undefined' ? _erklaerungFelderHTML : undefined),
  _formatAngabeFeldHTML: (typeof _formatAngabeFeldHTML === 'function' ? _formatAngabeFeldHTML : undefined),   // Teil D sprachluecken-messen (Angaben fÃ¼r diesen Antrag)
  uebergabeAngabenErgaenzen: (typeof uebergabeAngabenErgaenzen !== 'undefined' ? uebergabeAngabenErgaenzen : undefined),
  uebergabeAblageErgebnisSetzen: (typeof uebergabeAblageErgebnisSetzen !== 'undefined' ? uebergabeAblageErgebnisSetzen : undefined),
  uebergabeFreigabeZuruecknehmenAdresse: (typeof uebergabeFreigabeZuruecknehmenAdresse !== 'undefined' ? uebergabeFreigabeZuruecknehmenAdresse : undefined),
  uebergabeLoeschenWarnungText: (typeof uebergabeLoeschenWarnungText !== 'undefined' ? uebergabeLoeschenWarnungText : undefined),
  flowUebergabeFreigabeZuruecknehmen: (typeof flowUebergabeFreigabeZuruecknehmen !== 'undefined' ? flowUebergabeFreigabeZuruecknehmen : undefined),
  flowUebergabeAngabenErgaenzen: (typeof flowUebergabeAngabenErgaenzen !== 'undefined' ? flowUebergabeAngabenErgaenzen : undefined),
  // Herausgegeben auf allen Wegen (25.10.2026): die gemeinsame Nachfrage nach einer Weitergabe. typeof-abgesichert (ältere Kerne).
  uebergabeProtokollNachExportErfassen: (typeof uebergabeProtokollNachExportErfassen === 'function' ? uebergabeProtokollNachExportErfassen : undefined),
  _nachWeitergabeNachfragen: (typeof _nachWeitergabeNachfragen === 'function' ? _nachWeitergabeNachfragen : undefined),
  _nachAuszugNachfragen: (typeof _nachAuszugNachfragen === 'function' ? _nachAuszugNachfragen : undefined),
  // Schema 82 (MyTerms v1-Schnitt): Bedingung und Annahme am Übergabe-Eintrag
  uebergabeBedingungNormalisieren: (typeof uebergabeBedingungNormalisieren !== 'undefined' ? uebergabeBedingungNormalisieren : undefined),
  uebergabeAnnahmeNormalisieren: (typeof uebergabeAnnahmeNormalisieren !== 'undefined' ? uebergabeAnnahmeNormalisieren : undefined),
  uebergabeBedingungPruefsumme: (typeof uebergabeBedingungPruefsumme !== 'undefined' ? uebergabeBedingungPruefsumme : undefined),
  uebergabeVereinbarungNormalisieren: (typeof uebergabeVereinbarungNormalisieren !== 'undefined' ? uebergabeVereinbarungNormalisieren : undefined),
  UEBERGABE_VEREINBARUNG_STAENDE: (typeof UEBERGABE_VEREINBARUNG_STAENDE !== 'undefined' ? UEBERGABE_VEREINBARUNG_STAENDE : undefined),
  VEREINBARUNG_PRAEFIX: (typeof VEREINBARUNG_PRAEFIX !== 'undefined' ? VEREINBARUNG_PRAEFIX : undefined),
  vereinbarungAngebotErzeugen: (typeof vereinbarungAngebotErzeugen !== 'undefined' ? vereinbarungAngebotErzeugen : undefined),
  vereinbarungAlsText: (typeof vereinbarungAlsText !== 'undefined' ? vereinbarungAlsText : undefined),
  vereinbarungAusText: (typeof vereinbarungAusText !== 'undefined' ? vereinbarungAusText : undefined),
  vereinbarungAntwortPruefen: (typeof vereinbarungAntwortPruefen !== 'undefined' ? vereinbarungAntwortPruefen : undefined),
  vereinbarungAntwortAnwenden: (typeof vereinbarungAntwortAnwenden !== 'undefined' ? vereinbarungAntwortAnwenden : undefined),
  vereinbarungPersonGibtFrei: (typeof vereinbarungPersonGibtFrei !== 'undefined' ? vereinbarungPersonGibtFrei : undefined),
  vereinbarungAusgabeErlaubt: (typeof vereinbarungAusgabeErlaubt !== 'undefined' ? vereinbarungAusgabeErlaubt : undefined),
  vereinbarungAusgabeVermerken: (typeof vereinbarungAusgabeVermerken !== 'undefined' ? vereinbarungAusgabeVermerken : undefined),
  bedingungFestlegungNormalisieren: (typeof bedingungFestlegungNormalisieren !== 'undefined' ? bedingungFestlegungNormalisieren : undefined),
  bedingungFestlegen: (typeof bedingungFestlegen !== 'undefined' ? bedingungFestlegen : undefined),
  vereinbarungFreigabeHolen: (typeof vereinbarungFreigabeHolen !== 'undefined' ? vereinbarungFreigabeHolen : undefined),
  mitVereinbarung: (typeof mitVereinbarung !== 'undefined' ? mitVereinbarung : undefined),
  vereinbarungStatusText: (typeof vereinbarungStatusText !== 'undefined' ? vereinbarungStatusText : undefined),
  vereinbarungBegleitdaten: (typeof vereinbarungBegleitdaten !== 'undefined' ? vereinbarungBegleitdaten : undefined),
  VEREINBARUNG_GRENZEN: (typeof VEREINBARUNG_GRENZEN !== 'undefined' ? VEREINBARUNG_GRENZEN : undefined),
  vereinbarungPdfAnhang: (typeof vereinbarungPdfAnhang !== 'undefined' ? vereinbarungPdfAnhang : undefined),
  _pdfAnhangEinbetten: (typeof _pdfAnhangEinbetten !== 'undefined' ? _pdfAnhangEinbetten : undefined),
  pdfDatenfassungEinbetten: (typeof pdfDatenfassungEinbetten !== 'undefined' ? pdfDatenfassungEinbetten : undefined),
  // PDF-Anhang-Leser (Gegenstück zu _pdfAnhangEinbetten; tests/pdf-anhaenge-lesen.test.js)
  pdfAnhaengeLesen: (typeof pdfAnhaengeLesen !== 'undefined' ? pdfAnhaengeLesen : undefined),
  _pdfTraegtSensibles: (typeof _pdfTraegtSensibles !== 'undefined' ? _pdfTraegtSensibles : undefined),
  _languageCopyFromFactory: (typeof _languageCopyFromFactory !== 'undefined' ? _languageCopyFromFactory : undefined),
  PDF_ANHANG_MAX_BYTES: (typeof PDF_ANHANG_MAX_BYTES !== 'undefined' ? PDF_ANHANG_MAX_BYTES : undefined),
  PDF_ANHANG_HOECHSTZAHL: (typeof PDF_ANHANG_HOECHSTZAHL !== 'undefined' ? PDF_ANHANG_HOECHSTZAHL : undefined),
  formatNamensraumFremd: (typeof formatNamensraumFremd !== 'undefined' ? formatNamensraumFremd : undefined),   // U2-ADR-465
  formatSchemaUriFremd: (typeof formatSchemaUriFremd !== 'undefined' ? formatSchemaUriFremd : undefined),   // U2-ADR-465 Nachtrag
  // U2-ADR-465 Nachtrag: Anhänge und die bevollmächtigte Person
  ANHANG_ROLLEN: (typeof ANHANG_ROLLEN !== 'undefined' ? ANHANG_ROLLEN : undefined),
  anhangRolle: (typeof anhangRolle !== 'undefined' ? anhangRolle : undefined),
  FORMAT_VERTRETER_FELDER: (typeof FORMAT_VERTRETER_FELDER !== 'undefined' ? FORMAT_VERTRETER_FELDER : undefined),
  formatAnhaengeAufloesen: (typeof formatAnhaengeAufloesen !== 'undefined' ? formatAnhaengeAufloesen : undefined),
  formatAnhangKandidaten: (typeof formatAnhangKandidaten !== 'undefined' ? formatAnhangKandidaten : undefined),
  _formatAnhangWahl: (typeof _formatAnhangWahl !== 'undefined' ? _formatAnhangWahl : undefined),
  _formatAnhangRolleText: (typeof _formatAnhangRolleText !== 'undefined' ? _formatAnhangRolleText : undefined),
  pdfArchivXmp: (typeof pdfArchivXmp !== 'undefined' ? pdfArchivXmp : undefined),
  _pdfDatumAlsXmp: (typeof _pdfDatumAlsXmp !== 'undefined' ? _pdfDatumAlsXmp : undefined),
  bedingungAbschnittHTML: (typeof bedingungAbschnittHTML !== 'undefined' ? bedingungAbschnittHTML : undefined),
  flowExtractXml: (typeof flowExtractXml !== 'undefined' ? flowExtractXml : undefined),
  empfaengerDateiHerausgeben: (typeof empfaengerDateiHerausgeben !== 'undefined' ? empfaengerDateiHerausgeben : undefined),
    // U2-ADR-120 — eigenständig, s. Kommentar am Kern
  flowUebergabeProtokollManuellErfassen, flowUebergabeProtokollLoeschen, _uebergabeFelderHTML,
  renderUebergabeProtokoll, oeffneUebergabeProtokoll, uebergabeProtokollZeileHTML, uebergabeEintragAnsehen: (typeof uebergabeEintragAnsehen === 'function' ? uebergabeEintragAnsehen : undefined), uebergabeEintragBlattHTML: (typeof uebergabeEintragBlattHTML === 'function' ? uebergabeEintragBlattHTML : undefined), uebergabeBlattTitel: (typeof uebergabeBlattTitel === 'function' ? uebergabeBlattTitel : undefined), uebergabeFormatText: (typeof uebergabeFormatText === 'function' ? uebergabeFormatText : undefined),
  // Verlauf eines Sub-Depots (25.10.2026), s. Kommentar am Kern
  subDepotVorgangText: (typeof subDepotVorgangText !== 'undefined' ? subDepotVorgangText : undefined),
  subDepotVerlaufModell: (typeof subDepotVerlaufModell !== 'undefined' ? subDepotVerlaufModell : undefined),
  subDepotVerlaufHTML: (typeof subDepotVerlaufHTML !== 'undefined' ? subDepotVerlaufHTML : undefined),
  subDepotHerausgegebenModell: (typeof subDepotHerausgegebenModell !== 'undefined' ? subDepotHerausgegebenModell : undefined),
  subDepotHerausgegebenHTML: (typeof subDepotHerausgegebenHTML !== 'undefined' ? subDepotHerausgegebenHTML : undefined),
  flowUebergabeWiderrufErzeugen, uebergabeWiderrufNutzlast, withdrawalSheetModel: (typeof withdrawalSheetModel === 'function' ? withdrawalSheetModel : undefined), uebergabeWiderrufPdfErzeugen,
  subDepotEinhaengen, pruefeBlackboxUmschlag, umschlagAusDatei,
  istEntsiegelt, sessionSubKeys,
  // Sub-Depot-Selbstbestimmung (U2-ADR, 01.08.2026) — eigenständiger Passwort-Wechsel + Export
  subDepotEigenerPasswortWechsel, flowSubDepotSelbstbedienung,
  _subSelbstAktionenZeigen, _subSelbstPasswortAendernZeigen, _subSelbstZuruecksetzen,
  _subSelbstUmschlagHalter: () => _subSelbstUmschlag,
  _subSelbstPasswortHalter: () => _subSelbstPasswort,
  // Navigations-Suche (Auftrag Suchfunktion, 01.08.2026)
  _sucheKatalogAufbauen, _sucheTreffer, _sucheVerdrahten, _sucheOeffneSituation,
  SUCHE_QUELLE_LABEL,
  // 18.10.2026: Alltagswörter im Textsatz, Bereiche und Abschnitte in der Suche
  _sucheAlltag: (typeof _sucheAlltag !== 'undefined' ? _sucheAlltag : undefined),
  _sucheQuelleText: (typeof _sucheQuelleText !== 'undefined' ? _sucheQuelleText : undefined),
  _sucheAlleTreffer: (typeof _sucheAlleTreffer !== 'undefined' ? _sucheAlleTreffer : undefined),
  herkunftKurzText: (typeof herkunftKurzText !== 'undefined' ? herkunftKurzText : undefined),
  oeffneSuchtreffer: (typeof oeffneSuchtreffer !== 'undefined' ? oeffneSuchtreffer : undefined),
  SUCHE_LISTE_MAX: (typeof SUCHE_LISTE_MAX !== 'undefined' ? SUCHE_LISTE_MAX : undefined),
  // 16.11.2026 (U-8): Palette — Gruppen, Quellen-Icon und Pfad, Dokumente, Befehle, Ziel der neuen Angabe
  herkunftInitiale: (typeof herkunftInitiale !== 'undefined' ? herkunftInitiale : undefined),
  _sucheGruppe: (typeof _sucheGruppe !== 'undefined' ? _sucheGruppe : undefined),
  _suchePfad: (typeof _suchePfad !== 'undefined' ? _suchePfad : undefined),
  _sucheNeueAngabeZiel: (typeof _sucheNeueAngabeZiel !== 'undefined' ? _sucheNeueAngabeZiel : undefined),
  _sucheStamm: (typeof _sucheStamm !== 'undefined' ? _sucheStamm : undefined),
  _sucheOeffneBereich: (typeof _sucheOeffneBereich !== 'undefined' ? _sucheOeffneBereich : undefined),
  // Strang 3 / Commit B — Sub-Depot-Akzentfarbe (Palette + Laufzeit-Variabilisierung)
  SUBDEPOT_PALETTE, subDepotAkzentToken, setzeSubDepotAkzent, entferneSubDepotAkzentOverride,
  // Strang 3 / Commit C — Auswahl-UI + pro-Farbe-Textfarbe (D28)
  SUBDEPOT_FARB_NAMEN: (typeof SUBDEPOT_FARB_NAMEN !== 'undefined' ? SUBDEPOT_FARB_NAMEN : undefined),   // bis 09.10.2026
  subDepotFarbName: (typeof subDepotFarbName === 'function' ? subDepotFarbName : undefined),   // ab 09.10.2026, Namen aus dem Textsatz
  SUBDEPOT_AKZENTE_FRUEHER: (typeof SUBDEPOT_AKZENTE_FRUEHER !== 'undefined' ? SUBDEPOT_AKZENTE_FRUEHER : undefined),
  _subDepotModulHex: (typeof _subDepotModulHex === 'function' ? _subDepotModulHex : undefined),
  subDepotTextFarbe, subDepotAkzentStark,
  subDepotAkzentLinie: (typeof subDepotAkzentLinie !== 'undefined' ? subDepotAkzentLinie : undefined),
  // White-Label-Akzent (12.09.2026, Nutzer-Rückmeldung) — freier Hex neben den acht benannten Tönen
  subDepotAkzentIstHex: (typeof subDepotAkzentIstHex !== 'undefined' ? subDepotAkzentIstHex : undefined),
  subDepotAkzentFarbe: (typeof subDepotAkzentFarbe !== 'undefined' ? subDepotAkzentFarbe : undefined),
  naechsterFreierAkzent, farbwahlAuswahlHTML,
  subDepotAkzentAttr: (typeof subDepotAkzentAttr !== 'undefined' ? subDepotAkzentAttr : undefined),   // ab 28.11.2026; ältere Kerne in Rot-Beweisen
  subDepotHexAnwenden: (typeof subDepotHexAnwenden !== 'undefined' ? subDepotHexAnwenden : undefined),
  subDepotNeuVersiegeln, subKontextBetreten, subKontextVerlassen,
  subDepotNieBetreten: (typeof subDepotNieBetreten !== 'undefined' ? subDepotNieBetreten : undefined),
  aktiverSubName, imSubKontext, ankerDaten,
  podEingerichtet: (typeof podEingerichtet !== 'undefined' ? podEingerichtet : undefined),
  // Geburtsurkunde, Depots autark (13.11.2026); typeof, damit ältere Fassungen (Migrationsproben) weiter laden.
  personImportModel: (typeof personImportModel !== 'undefined' ? personImportModel : undefined),
  flowPersonImport: (typeof flowPersonImport !== 'undefined' ? flowPersonImport : undefined),
  personImportAsDocument: (typeof personImportAsDocument !== 'undefined' ? personImportAsDocument : undefined),
  sicherungskopieToastText: (typeof sicherungskopieToastText !== 'undefined' ? sicherungskopieToastText : undefined),
  flowSubKontextBetreten, flowSubKontextVerlassen,
  flowSubDepotEntsiegeln: (typeof flowSubDepotEntsiegeln === 'function' ? flowSubDepotEntsiegeln : undefined),   // UX-SUBDEPOT-RUECKWEG (30.10.2026): „Mit Passwort öffnen“ führt hinein
  getAktiverSubKontext: () => aktiverSubKontext,
  setzeSitzungsAkteur, aktuellerSitzungsAkteur, akteurSelbstErklaeren,
  inhaberAkteurEtablieren, _inhaberPersonIdFinden,   // Wiedereintritts-Akteur (U2-ADR-005-Folge)
  personSicherstellen, provenancEintrag, urheberschaftAnhaengen,
  liesUrheberschaft, sektorFeldSetzen, codeSlotSicherstellen, liesCode, akteurName,
  // A475 — zwei Fassungen desselben Depots zusammenführen (Erkennen + Anwenden, reine Kern-
  // Fkt.). Guard wie bei textsatzRechtsraumAktiv: ein historischer Kern (docx-streichung-
  // gegenprobe.test.js lädt Commit 3df1b23) kennt diese Funktionen noch nicht.
  fassungenVergleichen: (typeof fassungenVergleichen !== 'undefined' ? fassungenVergleichen : undefined),
  fassungenZusammenfuehren: (typeof fassungenZusammenfuehren !== 'undefined' ? fassungenZusammenfuehren : undefined),
  // U2-ADR-463 (2) — Zusammenführen auf Eintragsebene (Listen und Register)
  eintraegeVergleichen: (typeof eintraegeVergleichen === 'function' ? eintraegeVergleichen : undefined),
  _ablageortSatz: (typeof _ablageortSatz === 'function' ? _ablageortSatz : undefined),
  _ablageortKnoepfeHTML: (typeof _ablageortKnoepfeHTML === 'function' ? _ablageortKnoepfeHTML : undefined),
  _ablageortGemerktHTML: (typeof _ablageortGemerktHTML === 'function' ? _ablageortGemerktHTML : undefined),
  dokumentMitDateiAblegen: (typeof dokumentMitDateiAblegen === 'function' ? dokumentMitDateiAblegen : undefined),
  eintraegeZusammenfuehren: (typeof eintraegeZusammenfuehren === 'function' ? eintraegeZusammenfuehren : undefined),
  _eintragZeileText: (typeof _eintragZeileText === 'function' ? _eintragZeileText : undefined),
  _eintragFrageHTML: (typeof _eintragFrageHTML === 'function' ? _eintragFrageHTML : undefined),
  MERGE_VIEW: (typeof MERGE_VIEW !== 'undefined' ? MERGE_VIEW : undefined),
  _eintragOrtLabel: (typeof _eintragOrtLabel === 'function' ? _eintragOrtLabel : undefined),
  _ZUSAMMENFUEHREN_AUSGELASSEN: (typeof _ZUSAMMENFUEHREN_AUSGELASSEN !== 'undefined' ? _ZUSAMMENFUEHREN_AUSGELASSEN : undefined),
  _fassungenNachOeffnenPruefen: (typeof _fassungenNachOeffnenPruefen === 'function' ? _fassungenNachOeffnenPruefen : undefined),
  _fassungenRuecknahmeText: (typeof _fassungenRuecknahmeText === 'function' ? _fassungenRuecknahmeText : undefined),
  _mergeAccessText: (typeof _mergeAccessText === 'function' ? _mergeAccessText : undefined),
  fassungenHabenAbweichung: (typeof fassungenHabenAbweichung !== 'undefined' ? fassungenHabenAbweichung : undefined),
  // A464/A465 — Größen-/Schachtelungstiefen-Mechanismus (gebaut, nicht verdrahtet). Gleicher
  // Guard-Grund wie bei fassungenVergleichen: ein historischer Kern kennt ihn noch nicht.
  _modulTiefe: (typeof _modulTiefe !== 'undefined' ? _modulTiefe : undefined),
  _modulGroesseTiefePruefen: (typeof _modulGroesseTiefePruefen !== 'undefined' ? _modulGroesseTiefePruefen : undefined),
  _MODUL_EINLASS_MAX_BYTES: (typeof _MODUL_EINLASS_MAX_BYTES !== 'undefined' ? _MODUL_EINLASS_MAX_BYTES : undefined),
  _MODUL_EINLASS_MAX_TIEFE: (typeof _MODUL_EINLASS_MAX_TIEFE !== 'undefined' ? _MODUL_EINLASS_MAX_TIEFE : undefined),
  // U2-ADR-513: die eigene Grenze der Sprachmodule und die Wahl nach Modultyp.
  _TEXTSATZ_MODUL_MAX_BYTES: (typeof _TEXTSATZ_MODUL_MAX_BYTES !== 'undefined' ? _TEXTSATZ_MODUL_MAX_BYTES : undefined),
  _modulEinlassMaxBytes: (typeof _modulEinlassMaxBytes !== 'undefined' ? _modulEinlassMaxBytes : undefined),
  ankerNameAusIdentitaetSpeisen,
  // „Ausdrücklich keine" (Auftrag 12.08.2026)
  ausdruecklichKeineGesetzt, ausdruecklichKeineDatum, ausdruecklichKeineSetzen,
  ausdruecklichKeineZeileHTML, _ausdruecklichKeineErlaubt, _wertGiltAlsBefuellt,
  // Nutzer-gewählte Sensibilität (Schema 21) — sensibelFeldUmschalten/darfSensibelMarkieren
  // entfernt mit dem Feldzeilen-Knopf („Herausgabe ohne Kästchen", 12.08.2026, Zug 5)
  feldSensibelMarkiert, feldIstSensibel, sensibelFeldSetzen, unterfeldIstSensibel, feldSensibelUeberschreibung,
  // Export-Durchgang: Transparenz-Übersicht + Pro-Bereich-Export (PDF / maschinenlesbar / QR)
  _BEREICH_ID_FORM: (typeof _BEREICH_ID_FORM === 'object' ? _BEREICH_ID_FORM : undefined),
  _SITUATION_ID_FORM: (typeof _SITUATION_ID_FORM === 'object' ? _SITUATION_ID_FORM : undefined),
  _WIZARD_ID_FORM: (typeof _WIZARD_ID_FORM === 'object' ? _WIZARD_ID_FORM : undefined),
  exportUebersichtModell, exportUnstimmigeFelder, flowExportUebersicht, herausgabeVorausgewaehlt: (typeof herausgabeVorausgewaehlt === "function" ? herausgabeVorausgewaehlt : undefined), flowHerausgeben, flowHerausgebenZentral, exportAuswahlEphemerAnwenden,
  // Befund 2 („Die Ausgabewege, an denen die Prüfung vorbeiläuft", 12.08.2026)
  _unstimmigeFelderAusPaaren, _unstimmigWarnenMitFundenDannFortfahren, _situationUnstimmigePaare,
  // 22.09.2026: typeof-gesichert, damit ein historischer Kern (KERN_HTML_PATH) ohne diese Funktionen weiter lädt.
  _unstimmigFundText: (typeof _unstimmigFundText !== 'undefined' ? _unstimmigFundText : undefined),
  _unstimmigFundeText: (typeof _unstimmigFundeText !== 'undefined' ? _unstimmigFundeText : undefined),
  openQuickView: (typeof openQuickView !== 'undefined' ? openQuickView : undefined),   // U2-ADR-059 (Rest — renderQuickView/cardModel/flow*/importFormat* — steht schon weiter unten im Hook)
  _bereichSektionenModell, bereichVollModell, flowBereichPdf, _bereichPdfToastText,
  pruefzifferHinweis, pruefzifferArtFuer, _ibanPlausibel,
  // 18.12.2026: typeof-gesichert, damit ein historischer Kern (KERN_HTML_PATH) ohne den allgemeinen Prüfziffer-Rechner weiter lädt.
  pruefzifferStimmt: (typeof pruefzifferStimmt === 'function' ? pruefzifferStimmt : undefined),
  // 24.12.2026: typeof-gesichert, damit ein historischer Kern (KERN_HTML_PATH) ohne die getrennten Feldkennungen weiter lädt.
  templateFieldNames: (typeof templateFieldNames === 'function' ? templateFieldNames : undefined), assignTemplateField: (typeof assignTemplateField === 'function' ? assignTemplateField : undefined),
  kennungBauen, kennungZerlegen, kennungAusSelektor, kennungZuSelektor, kennungFeldDef, kennungPruefen,
  formatKennung, formatKennungAufloesen, formatHerkunftKennung,
  anlassDef, anlassEintraege, anlassKennungen, anlassZweckFelder: (typeof anlassZweckFelder === 'function' ? anlassZweckFelder : undefined), _anlassDateinameBasis: (typeof _anlassDateinameBasis === 'function' ? _anlassDateinameBasis : undefined), _anlassDateiStamm: (typeof _anlassDateiStamm === 'function' ? _anlassDateiStamm : undefined), _anlassErgebnisWege: (typeof _anlassErgebnisWege === 'function' ? _anlassErgebnisWege : undefined), anlassDatensatz, anlassPdfModell, anlassPdfMeta: (typeof anlassPdfMeta === 'function' ? anlassPdfMeta : undefined), anlassQrTeile, anlassAusgaben, anlassVertretung,
  _datensatzAusEintraegen,
  zusammenstellungDatensatz, flowAnlassExport, anlaesseMitDaten, flowHerausgebenZentral,
  zusammenstellenTreffer, zusammenstellungAuswahl, zusammenstellungAufnehmen, zusammenstellungEntfernen,
  zusammenstellungZuruecksetzen, zusammenstellungFeldFuellen, zusammenstellungSpeichern, zusammenstellungenLesen,
  renderZusammenstellen, oeffneZusammenstellen, flowZusammenstellungHerausgeben,
  flowHerausgabeUebergabe: (typeof flowHerausgabeUebergabe === 'function' ? flowHerausgabeUebergabe : undefined),
  herausgabeFormStarten: (typeof herausgabeFormStarten === 'function' ? herausgabeFormStarten : undefined),
  herausgabeFormTraegt: (typeof herausgabeFormTraegt === 'function' ? herausgabeFormTraegt : undefined),
  _herausgabeFormen: (typeof _herausgabeFormen === 'function' ? _herausgabeFormen : undefined),
  _herausgabeFormateFuerBereich: (typeof _herausgabeFormateFuerBereich === 'function' ? _herausgabeFormateFuerBereich : undefined),
  herausgabeFormatTraegt: (typeof herausgabeFormatTraegt === 'function' ? herausgabeFormatTraegt : undefined),
  anfragenOrtModell, anfragenOrtHTML, anfragenListe, ANFRAGE_ZUSTAENDE,
  // Kette, Auftrag 7 (20.08.2026) — die Anfrage von aussen
  ANFRAGE_FORMAT_ID, ANFRAGE_FORMAT_VERSION, ANFRAGE_SCHLUESSEL, ANFRAGE_FELD_SCHLUESSEL,
  ANFRAGE_ANTWORT_ARTEN, ANFRAGE_WERT_SCHLUESSEL, ANFRAGE_LINK_MARKE,
  anfragePruefen, anfrageAbgelaufen, anfrageAbgleich, anfrageFeldNachtragen, anfrageAntwortDatensatz,
  anfrageSignaturPruefen, anfrageBestaetigungModell, anfrageAusText,
  // v929 — Anzeige-Modell für Importe, Grund einer abgelehnten Anfrage, Leser der Vorlagen-Formatfassung
  importAnzeigeModell: (typeof importAnzeigeModell !== 'undefined' ? importAnzeigeModell : undefined),
  importAnzeigeText: (typeof importAnzeigeText !== 'undefined' ? importAnzeigeText : undefined),
  einhaengenAbweisungText: (typeof einhaengenAbweisungText === 'function' ? einhaengenAbweisungText : undefined),   // Einhängen über das Anzeige-Modell (seit 18.11.2026; ältere Kerne kennen sie nicht)
  importAnzeigeZeigen: (typeof importAnzeigeZeigen !== 'undefined' ? importAnzeigeZeigen : undefined),
  IMPORT_ANZEIGE_ARTEN: (typeof IMPORT_ANZEIGE_ARTEN !== 'undefined' ? IMPORT_ANZEIGE_ARTEN : undefined),
  anfrageAblehnungsGrund: (typeof anfrageAblehnungsGrund !== 'undefined' ? anfrageAblehnungsGrund : undefined),
  VORLAGE_FORMAT_FASSUNG_BEKANNT: (typeof VORLAGE_FORMAT_FASSUNG_BEKANNT !== 'undefined' ? VORLAGE_FORMAT_FASSUNG_BEKANNT : undefined),
  VORLAGE_NUTZLAST_TYP: (typeof VORLAGE_NUTZLAST_TYP !== 'undefined' ? VORLAGE_NUTZLAST_TYP : undefined),
  vorDepotVorlagenVerworfen: (typeof _vorDepotVorlagenVerworfen !== 'undefined' ? (() => _vorDepotVorlagenVerworfen) : undefined),
  anfrageVorlagenfeldPruefen: (typeof anfrageVorlagenfeldPruefen !== 'undefined' ? anfrageVorlagenfeldPruefen : undefined),
  anfrageAntwortDatensatzGeprueft: (typeof anfrageAntwortDatensatzGeprueft !== 'undefined' ? anfrageAntwortDatensatzGeprueft : undefined),
  answerQuestionModel: (typeof answerQuestionModel !== 'undefined' ? answerQuestionModel : undefined),
  answerChoiceKeep: (typeof answerChoiceKeep !== 'undefined' ? answerChoiceKeep : undefined),
  answerQuestionHTML: (typeof answerQuestionHTML !== 'undefined' ? answerQuestionHTML : undefined),
  answerFileChannels: (typeof answerFileChannels !== 'undefined' ? answerFileChannels : undefined),
  _antwortZieldateiKanal: (typeof _antwortZieldateiKanal !== 'undefined' ? _antwortZieldateiKanal : undefined),
  _xpsEl: (typeof _xpsEl === 'function' ? _xpsEl : undefined),
  _xpsText: (typeof _xpsText === 'function' ? _xpsText : undefined),
  anfrageAuswahlKennungen: (typeof anfrageAuswahlKennungen !== 'undefined' ? anfrageAuswahlKennungen : undefined),
  _anfrageUmschlagAusEintrag: (typeof _anfrageUmschlagAusEintrag !== 'undefined' ? _anfrageUmschlagAusEintrag : undefined),
  anfragePruefenMitVorlagen: (typeof anfragePruefenMitVorlagen !== 'undefined' ? anfragePruefenMitVorlagen : undefined),
  anfrageZustand, anfrageMerken, anfrageBeantwortetVermerken, anfrageEinstiegSchritte,
  anfrageAblehnen: (typeof anfrageAblehnen !== 'undefined' ? anfrageAblehnen : undefined),   // U-9 Schema 102 (16.11.2026); ältere Fassungen laden ohne sie
  anfrageWiederOeffnen: (typeof anfrageWiederOeffnen !== 'undefined' ? anfrageWiederOeffnen : undefined),
  // U-3b Posteingang (Schema 103, U2-ADR-529, 17.11.2026); ältere Fassungen laden ohne sie
  posteingangListe: (typeof posteingangListe === 'function' ? posteingangListe : undefined),
  // Geräte-Import K1–K3, M1 (05.12.2026, U2-ADR-530): per typeof, weil ein älterer Kern unter diesem Adapter sie nicht kennt
  ZIP_GRENZEN: (typeof ZIP_GRENZEN !== 'undefined' ? ZIP_GRENZEN : undefined),
  zipVerzeichnisLesen: (typeof zipVerzeichnisLesen !== 'undefined' ? zipVerzeichnisLesen : undefined),
  zipEintragLesen: (typeof zipEintragLesen !== 'undefined' ? zipEintragLesen : undefined),
  STROM_GRENZEN: (typeof STROM_GRENZEN !== 'undefined' ? STROM_GRENZEN : undefined),
  MESSWERTE_MAX: (typeof MESSWERTE_MAX !== 'undefined' ? MESSWERTE_MAX : undefined),
  messwerteListe: (typeof messwerteListe !== 'undefined' ? messwerteListe : undefined),
  messwerteAufnehmen: (typeof messwerteAufnehmen !== 'undefined' ? messwerteAufnehmen : undefined),
  STROM_LESER: (typeof STROM_LESER !== 'undefined' ? STROM_LESER : undefined),
  messreiheKanaele: (typeof messreiheKanaele !== 'undefined' ? messreiheKanaele : undefined),
  messreiheEinheitLesen: (typeof messreiheEinheitLesen !== 'undefined' ? messreiheEinheitLesen : undefined),
  messreiheTageswerte: (typeof messreiheTageswerte !== 'undefined' ? messreiheTageswerte : undefined),
  messreiheLesen: (typeof messreiheLesen !== 'undefined' ? messreiheLesen : undefined),
  _messzeitIso: (typeof _messzeitIso !== 'undefined' ? _messzeitIso : undefined),
  messwerteAusgabe: (typeof messwerteAusgabe !== 'undefined' ? messwerteAusgabe : undefined),
  ausgabeKanal: (typeof ausgabeKanal !== 'undefined' ? ausgabeKanal : undefined),
  bereichAusgabe: (typeof bereichAusgabe !== 'undefined' ? bereichAusgabe : undefined),
  bereichAusgabeKontext: (typeof bereichAusgabeKontext !== 'undefined' ? bereichAusgabeKontext : undefined),
  _xmlElementSchreiben: (typeof _xmlElementSchreiben !== 'undefined' ? _xmlElementSchreiben : undefined),   // Plan-Ausgabe 18.12.2026
  _vorlageFilter: (typeof _vorlageFilter !== 'undefined' ? _vorlageFilter : undefined),   // Plan-Ausgabe W2b 18.12.2026
  _vorlageFormFiltern: (typeof _vorlageFormFiltern !== 'undefined' ? _vorlageFormFiltern : undefined),
  _vorlageDatumSchreiben: (typeof _vorlageDatumSchreiben !== 'undefined' ? _vorlageDatumSchreiben : undefined),
  _ausgabePerson: (typeof _ausgabePerson !== 'undefined' ? _ausgabePerson : undefined),
  planSeitenAufteilen: (typeof planSeitenAufteilen !== 'undefined' ? planSeitenAufteilen : undefined),
  planXmlOhneProlog: (typeof planXmlOhneProlog !== 'undefined' ? planXmlOhneProlog : undefined),
  planTraegerBild: (typeof planTraegerBild !== 'undefined' ? planTraegerBild : undefined),
  planBlattZeichnen: (typeof planBlattZeichnen !== 'undefined' ? planBlattZeichnen : undefined),
  planAusgabeSeiten: (typeof planAusgabeSeiten !== 'undefined' ? planAusgabeSeiten : undefined),
  planAusgabePdf: (typeof planAusgabePdf !== 'undefined' ? planAusgabePdf : undefined),
  planAusgabeGrundText: (typeof planAusgabeGrundText !== 'undefined' ? planAusgabeGrundText : undefined),
  flowPlanAusFormatModulAusgeben: (typeof flowPlanAusFormatModulAusgeben !== 'undefined' ? flowPlanAusFormatModulAusgeben : undefined),
  ausgabeKanalFuerFormat: (typeof ausgabeKanalFuerFormat !== 'undefined' ? ausgabeKanalFuerFormat : undefined),
  ausgabeKennungAngebote: (typeof ausgabeKennungAngebote !== 'undefined' ? ausgabeKennungAngebote : undefined),
  rechtsraumKennungsart: (typeof rechtsraumKennungsart !== 'undefined' ? rechtsraumKennungsart : undefined),
  AB_WERK_FORMATMODUL_QUELLEN: (typeof AB_WERK_FORMATMODUL_QUELLEN !== 'undefined' ? AB_WERK_FORMATMODUL_QUELLEN : undefined),
  _messwertePdfModell: (typeof _messwertePdfModell !== 'undefined' ? _messwertePdfModell : undefined),
  _messwertQuelle: (typeof _messwertQuelle !== 'undefined' ? _messwertQuelle : undefined),
  posteingangAufnehmen: (typeof posteingangAufnehmen === 'function' ? posteingangAufnehmen : undefined),
  posteingangEntfernen: (typeof posteingangEntfernen === 'function' ? posteingangEntfernen : undefined),
  posteingangIstUnterlage: (typeof posteingangIstUnterlage === 'function' ? posteingangIstUnterlage : undefined),
  _einlesenPosteingangHTML: (typeof _einlesenPosteingangHTML === 'function' ? _einlesenPosteingangHTML : undefined),
  einlesenDateienAnnehmen: (typeof einlesenDateienAnnehmen === 'function' ? einlesenDateienAnnehmen : undefined),
  posteingangUebernehmen: (typeof posteingangUebernehmen === 'function' ? posteingangUebernehmen : undefined),
  // Studio W3 — Endbildschirm und das einmal nachgeholte Absichern-Angebot
  anfrageEndeModell: (typeof anfrageEndeModell === 'function' ? anfrageEndeModell : undefined),
  antwortKopieModell: (typeof antwortKopieModell !== 'undefined' ? antwortKopieModell : undefined),
  anzeigeNamenListe: (typeof anzeigeNamenListe === 'function' ? anzeigeNamenListe : undefined),
  antwortKopiePdfAusgeben: (typeof antwortKopiePdfAusgeben !== 'undefined' ? antwortKopiePdfAusgeben : undefined),
  antwortPdfModell: (typeof antwortPdfModell !== 'undefined' ? antwortPdfModell : undefined),
  // S-6a (16.11.2026, neu aufgesetzt 30.11.2026): die Antwort im Standard (FHIR R4 QuestionnaireResponse) als Zieldatei.
  // The answer in the standard comes from the template of the format module (U2-ADR-146, F5); an older kernel has functions of its own.
  answerDocument: (typeof answerDocument === 'function' ? answerDocument : (typeof antwortQuestionnaireResponse === 'function' ? antwortQuestionnaireResponse : undefined)),
  answerFile: (typeof answerFile === 'function' ? answerFile : (typeof antwortStandardDatei === 'function' ? antwortStandardDatei : undefined)),
  antwortPdfAusgeben: (typeof antwortPdfAusgeben !== 'undefined' ? antwortPdfAusgeben : undefined),
  antwortPdfQr: (typeof antwortPdfQr !== 'undefined' ? antwortPdfQr : undefined),
  _anfrageAbsichernNachholen: (typeof _anfrageAbsichernNachholen === 'function' ? _anfrageAbsichernNachholen : undefined),
  anfrageEintragFuerId, oeffneAnfrage, renderAnfrage, anfrageZahlen: (typeof anfrageZahlen === 'function' ? anfrageZahlen : undefined), anfrageZahlenHTML: (typeof anfrageZahlenHTML === 'function' ? anfrageZahlenHTML : undefined), flowAnfrageEmpfangen, flowAnfrageAntworten,
  flowAnfrageEinstieg, anfrageAusAdresseVielleicht,
  anfrageAusKompakt: (typeof anfrageAusKompakt === 'function' ? anfrageAusKompakt : undefined),
  anfrageAusTextAsync: (typeof anfrageAusTextAsync === 'function' ? anfrageAusTextAsync : undefined),
  anfrageAusEingabeAsync: (typeof anfrageAusEingabeAsync === 'function' ? anfrageAusEingabeAsync : undefined),
  anfrageKameraFund: (typeof anfrageKameraFund === 'function' ? anfrageKameraFund : undefined),
  anfrageKameraHTML: (typeof anfrageKameraHTML === 'function' ? anfrageKameraHTML : undefined),
  anfrageKameraMoeglich: (typeof anfrageKameraMoeglich === 'function' ? anfrageKameraMoeglich : undefined),
  _anfrageKompaktRoh: (typeof _anfrageKompaktRoh === 'function' ? _anfrageKompaktRoh : undefined),
  ANFRAGE_KOMPAKT_MAX_BYTES: (typeof ANFRAGE_KOMPAKT_MAX_BYTES !== 'undefined' ? ANFRAGE_KOMPAKT_MAX_BYTES : undefined),
  ANFRAGE_KOMPAKT_PRAEFIX: (typeof ANFRAGE_KOMPAKT_PRAEFIX !== 'undefined' ? ANFRAGE_KOMPAKT_PRAEFIX : undefined),
  // A378 (20.08.2026) — der Code-Fall: die Form einer Angabe reist mit
  codeSystemPruefen, _codeFormLesen,
  // Kette, Auftrag 8 (20.08.2026) — der verschlüsselte Rückweg
  // Der Umschlag v1 (Schreiber, Öffner, AAD) ist seit 05.10.2026 aus dem Kern entfernt; nur die Lese-App öffnet ihn noch.
  antwortJweSchluessel: (typeof antwortJweSchluessel === 'function' ? antwortJweSchluessel : undefined), antwortJwePasswort: (typeof antwortJwePasswort === 'function' ? antwortJwePasswort : undefined), antwortJweKopf: (typeof antwortJweKopf === 'function' ? antwortJweKopf : undefined),
  antwortVerschluesseln,
  _antwortDateinameKennung: (typeof _antwortDateinameKennung === 'function' ? _antwortDateinameKennung : undefined),   // Dateiname der Antwort (04.11.2026)
  qrTeileZusammensetzen, anfrageAusTeilen, anfrageAusEingabe,
  _anfrageAntwortAusgeben, _anfrageAntwortSchreiben,
  // Mindestlänge des Einmalpassworts (17.10.2026) — ältere Kerne kennen sie nicht
  _einmalpasswortKurz: (typeof _einmalpasswortKurz === 'function' ? _einmalpasswortKurz : undefined),
  EINMALPASSWORT_MIN_ZEICHEN: (typeof EINMALPASSWORT_MIN_ZEICHEN !== 'undefined' ? EINMALPASSWORT_MIN_ZEICHEN : undefined),
  modulFassungEntscheiden, _vorlageAbgelaufen, _vorlageDokAusgabe,
  qrTeilePacken, _qrRahmenParsen, _qrGruppenId, QR_TEIL_MAX,
  // An EUDI-Wallet übergeben (Best-Effort SD-JWT-VC-Serialisierung, vorläufig)
  deriveHalterSignaturV4: (typeof deriveHalterSignaturV4 === 'function' ? deriveHalterSignaturV4 : undefined),
  ed25519Verfuegbar: (typeof ed25519Verfuegbar === 'function' ? ed25519Verfuegbar : undefined),
  jwkThumbprintOkp: (typeof jwkThumbprintOkp === 'function' ? jwkThumbprintOkp : undefined),
  _jwsAlgPasstZuKey: (typeof _jwsAlgPasstZuKey === 'function' ? _jwsAlgPasstZuKey : undefined),
  HKDF_INFO_HALTER_SIGNATUR_V4_PREFIX: (typeof HKDF_INFO_HALTER_SIGNATUR_V4_PREFIX !== 'undefined' ? HKDF_INFO_HALTER_SIGNATUR_V4_PREFIX : undefined),
  HKDF_INFO_DEPOT_V2_PREFIX: (typeof HKDF_INFO_DEPOT_V2_PREFIX !== 'undefined' ? HKDF_INFO_DEPOT_V2_PREFIX : undefined),
  HKDF_INFO_ADRESSE_V4_PREFIX: (typeof HKDF_INFO_ADRESSE_V4_PREFIX !== 'undefined' ? HKDF_INFO_ADRESSE_V4_PREFIX : undefined),
  HKDF_INFO_SUBDEPOT_V1: (typeof HKDF_INFO_SUBDEPOT_V1 !== 'undefined' ? HKDF_INFO_SUBDEPOT_V1 : undefined),
  JWS_ALG_ED25519: (typeof JWS_ALG_ED25519 !== 'undefined' ? JWS_ALG_ED25519 : undefined),
  handoverFormat: (typeof handoverFormat !== 'undefined' ? handoverFormat : undefined), flowHandover: (typeof flowHandover !== 'undefined' ? flowHandover : undefined), _fileNameWithEnding: (typeof _fileNameWithEnding !== 'undefined' ? _fileNameWithEnding : undefined),
  datumKurz, urheberschaftZeileHTML, aktuellerAnkerName, stempelName,
  personHinzufuegen, personAktualisieren, personName, personenVorschlag,
  personLoeschen, personReferenzStellen, menschenRegisterHTML, MENSCHEN_REGISTER_FELD,
  // Glied 2 (18.08.2026): das fuenfte Merkmal stellenRegister (KEINE Backticks hier, s. Hinweis oben)
  stellenRegisterHTML, flowStelleRegisterNeu,
  _referenzStellenListeHTML, _referenzStellenVerdrahten,   // M3 (Auftrag M3/M4, 09.08.2026)
  flowPersonRegisterNeu, flowPersonRegisterBearbeiten, flowPersonRegisterEntfernen,
  menschRegisterZeile,
  // „Volle Personalie" (F8, Freigabe vom 10.08.2026)
  personVollzeile, _identitaetPersonalienSatz, _identitaetLuecken, _identitaetKernVollstaendig,
  _identitaetLueckenHinweisHTML,
  // U2-ADR-023 — rechenbares Alter / abgeleitete Minderjährigkeit + Kinder-Live-Filter
  personGeburtsjahr, personAlter, minderjaehrigkeit, kinderMitStatus, kinderGefiltert,
  // U2-ADR-109: berechneter §-1358-Ablauf + das Sichtbarkeits-Praedikat (jetzt mit verborgenWenn).
  representationExpiryText: (typeof representationExpiryText === 'function' ? representationExpiryText : undefined), feldSichtbar,
  // W-7, Zug 3 (09.08.2026) — vier berechnete Fristen. Die vier Einzelfunktionen sind mit
  // A419 Weg 2 (21.08.2026) entfallen: die Regeln stehen deklarativ an den Felddefinitionen.
  _fristHinweisFuerFeld, _fristPlusWerktage, _fristPlusWochen, _fristPlusMonate,
  FELD_FRIST_DAUER_FORM: (typeof FELD_FRIST_DAUER_FORM !== 'undefined' ? FELD_FRIST_DAUER_FORM : undefined),
  _fristDauerRechner: (typeof _fristDauerRechner === 'function' ? _fristDauerRechner : undefined),
  feldFristRegelPruefen,
  // U2-ADR-110: der Datums-Einstieg selbst — die Probe fragt ihn DIREKT, statt sein Verhalten
  // ueber zwei Zwischenschichten zu erschliessen.
  _heuteTeile,
  // U2-ADR-111: das generische Wechselmoment-Praedikat und sein Buerger-Text.
  zeileVerwaisteFelder, wechselmomentText, importSichtbarkeitsHinweise,
  // U2-ADR-036 — Kind-Verhältnisse: Sorgerecht-Entdopplung, Roll-up, verlustfreie Migration, Export-Guard
  schutzbefohleneRollupHTML, SORGERECHT_LABEL: (typeof _VORSORGE_TEXTE !== 'undefined' ? _VORSORGE_TEXTE.sorgerecht : undefined), _kindVerhaeltnisseMigrieren, _ALTBESTAND_STUFEN: (typeof _ALTBESTAND_STUFEN !== 'undefined' ? _ALTBESTAND_STUFEN : undefined),
  _SITUATIONSFELDER_FRUEHER: (typeof _SITUATIONSFELDER_FRUEHER !== 'undefined' ? _SITUATIONSFELDER_FRUEHER : undefined),
  RECHTSRAUM_ALIAS: (typeof RECHTSRAUM_ALIAS !== 'undefined' ? RECHTSRAUM_ALIAS : undefined), depotNormalisieren,
  // Schnitt Glied 3 (A448, U2-ADR-161) — Korb 1 mehrwertig. typeof-Guard: load-kern ist
  // versionsgebunden — ein historischer Kern vor diesem Glied kennt diese Namen nicht, und ein
  // bloßes Bezeichner-Shorthand wuerfe hier ReferenceError statt undefined zu liefern
  // (docx-streichung-gegenprobe.test.js laedt echte Alt-Commits).
  _korb1MehrwertigMigrieren: (typeof _korb1MehrwertigMigrieren !== 'undefined' ? _korb1MehrwertigMigrieren : undefined),
  _KORB1_GRUPPEN: (typeof _KORB1_GRUPPEN !== 'undefined' ? _KORB1_GRUPPEN : undefined),
  // Altbestand aus Inhalts-Modulen (22.12.2026): Lesen älterer Dateien.
  _BEREICH_ALT_LABEL: (typeof _BEREICH_ALT_LABEL !== 'undefined' ? _BEREICH_ALT_LABEL : undefined),
  _DOKUMENTTYPEN_FRUEHER: (typeof _DOKUMENTTYPEN_FRUEHER !== 'undefined' ? _DOKUMENTTYPEN_FRUEHER : undefined),
  DOKUMENTTYP_ALT_ZU_NEU_84: (typeof DOKUMENTTYP_ALT_ZU_NEU_84 !== 'undefined' ? DOKUMENTTYP_ALT_ZU_NEU_84 : undefined),
  DOKUMENTTYP_ALT_ZU_NEU_L4: (typeof DOKUMENTTYP_ALT_ZU_NEU_L4 !== 'undefined' ? DOKUMENTTYP_ALT_ZU_NEU_L4 : undefined),
  _PRO_IDENTITAET_FRUEHER: (typeof _PRO_IDENTITAET_FRUEHER !== 'undefined' ? _PRO_IDENTITAET_FRUEHER : undefined),
  _feldVerifiziertStaemmig, _letzterStempel,
  // U2-ADR-467 (Schema 91): die feste Regel für Anschriften — versionsgebunden wie Korb 1 darüber.
  _anschriftTeileNachRegel: (typeof _anschriftTeileNachRegel !== 'undefined' ? _anschriftTeileNachRegel : undefined),
  ANSCHRIFT_TEILE: (typeof ANSCHRIFT_TEILE !== 'undefined' ? ANSCHRIFT_TEILE : undefined),
  anschriftVorschlag: (typeof anschriftVorschlag !== 'undefined' ? anschriftVorschlag : undefined),
  anschriftVorschlagErledigen: (typeof anschriftVorschlagErledigen !== 'undefined' ? anschriftVorschlagErledigen : undefined),
  anschriftVorschlagUebernehmen: (typeof anschriftVorschlagUebernehmen !== 'undefined' ? anschriftVorschlagUebernehmen : undefined),
  anschriftVorschlagVerwerfen: (typeof anschriftVorschlagVerwerfen !== 'undefined' ? anschriftVorschlagVerwerfen : undefined),
  personFormVorbereiten: (typeof personFormVorbereiten !== 'undefined' ? personFormVorbereiten : undefined),
  anschriftVorschlagKarteHTML: (typeof anschriftVorschlagKarteHTML !== 'undefined' ? anschriftVorschlagKarteHTML : undefined),
  anschriftFuerAusgabe: (typeof anschriftFuerAusgabe !== 'undefined' ? anschriftFuerAusgabe : undefined),
  feldDurchTeileErsetzt: (typeof feldDurchTeileErsetzt !== 'undefined' ? feldDurchTeileErsetzt : undefined),
  institutionHinzufuegen, institutionAktualisieren, institutionName, institutionenVorschlag, institutionFinden,
  // Fragen am Eintrag (U2-ADR-523)
  QUESTION_TARGETS: (typeof QUESTION_TARGETS !== 'undefined' ? QUESTION_TARGETS : undefined),
  frageAnlegen: (typeof frageAnlegen !== 'undefined' ? frageAnlegen : undefined),
  dokumentOrt: (typeof dokumentOrt !== 'undefined' ? dokumentOrt : undefined),
  dokumentOrtSetzen: (typeof dokumentOrtSetzen !== 'undefined' ? dokumentOrtSetzen : undefined),
  dokumentArt: (typeof dokumentArt !== 'undefined' ? dokumentArt : undefined),
  dokumenteVerwaisteAufnehmen: (typeof dokumenteVerwaisteAufnehmen !== 'undefined' ? dokumenteVerwaisteAufnehmen : undefined),
  dokumenteListe: (typeof dokumenteListe !== 'undefined' ? dokumenteListe : undefined),
  ablageorteBenutzt: (typeof ablageorteBenutzt !== 'undefined' ? ablageorteBenutzt : undefined),
  // Wagen D1 „Hinzufügen“ (30.11.2026): typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  dokumentHinzufuegenSpeichern: (typeof dokumentHinzufuegenSpeichern !== 'undefined' ? dokumentHinzufuegenSpeichern : undefined),
  dokumentHinzufuegenBlattHTML: (typeof dokumentHinzufuegenBlattHTML !== 'undefined' ? dokumentHinzufuegenBlattHTML : undefined),
  dokumentOrtFeldHTML: (typeof dokumentOrtFeldHTML !== 'undefined' ? dokumentOrtFeldHTML : undefined),
  dokumentErinnernHTML: (typeof dokumentErinnernHTML !== 'undefined' ? dokumentErinnernHTML : undefined),
  dokumentHinzufuegenFehlerText: (typeof dokumentHinzufuegenFehlerText !== 'undefined' ? dokumentHinzufuegenFehlerText : undefined),
  frageBeantworten: (typeof frageBeantworten !== 'undefined' ? frageBeantworten : undefined),
  frageEntfernen: (typeof frageEntfernen !== 'undefined' ? frageEntfernen : undefined),
  fragenOffen: (typeof fragenOffen !== 'undefined' ? fragenOffen : undefined),
  fragenZuEintrag: (typeof fragenZuEintrag !== 'undefined' ? fragenZuEintrag : undefined),
  fragenVerwaist: (typeof fragenVerwaist !== 'undefined' ? fragenVerwaist : undefined),
  fragenImAusschnitt: (typeof fragenImAusschnitt !== 'undefined' ? fragenImAusschnitt : undefined),
  frageZielText: (typeof frageZielText !== 'undefined' ? frageZielText : undefined),
  frageVerweisName: (typeof frageVerweisName !== 'undefined' ? frageVerweisName : undefined),
  questionSheetFields: (typeof questionSheetFields !== 'undefined' ? questionSheetFields : undefined),
  questionSheetModel: (typeof questionSheetModel !== 'undefined' ? questionSheetModel : undefined),
  questionSheetHTML: (typeof questionSheetHTML !== 'undefined' ? questionSheetHTML : undefined),
  questionSheetDocument: (typeof questionSheetDocument !== 'undefined' ? questionSheetDocument : undefined),
  questionSheetEmbedded: (typeof questionSheetEmbedded !== 'undefined' ? questionSheetEmbedded : undefined),
  questionSheetPdfModel: (typeof questionSheetPdfModel !== 'undefined' ? questionSheetPdfModel : undefined),
  questionSheetPdf: (typeof questionSheetPdf !== 'undefined' ? questionSheetPdf : undefined),
  questionSheetHandOut: (typeof questionSheetHandOut !== 'undefined' ? questionSheetHandOut : undefined),
  openQuestionSheet: (typeof openQuestionSheet !== 'undefined' ? openQuestionSheet : undefined),
  _ownQuestionSheetRead: (typeof _ownQuestionSheetRead !== 'undefined' ? _ownQuestionSheetRead : undefined),
  uebergabeWiderrufDatensatz: (typeof uebergabeWiderrufDatensatz !== 'undefined' ? uebergabeWiderrufDatensatz : undefined),
  uebergabeWiderrufHerausgeben: (typeof uebergabeWiderrufHerausgeben !== 'undefined' ? uebergabeWiderrufHerausgeben : undefined),
  flowFragenDialog: (typeof flowFragenDialog !== 'undefined' ? flowFragenDialog : undefined),
  openQuestionSheet: (typeof openQuestionSheet !== 'undefined' ? openQuestionSheet : undefined),
  renderBlattOverlay: (typeof renderBlattOverlay !== 'undefined' ? renderBlattOverlay : undefined),
  frageZeileHTML: (typeof frageZeileHTML !== 'undefined' ? frageZeileHTML : undefined),
  _fragenDialogHTML: (typeof _fragenDialogHTML !== 'undefined' ? _fragenDialogHTML : undefined),
  institutionReferenzStellen, flowInstitutionBearbeiten,   // A210 (Auftragskette 14.08.2026, Glied 9)
  REPRESENTATION_GROUNDS: (typeof REPRESENTATION_GROUNDS !== 'undefined' ? REPRESENTATION_GROUNDS : undefined),
  REPRESENTATION_PREFILL: (typeof REPRESENTATION_PREFILL !== 'undefined' ? REPRESENTATION_PREFILL : undefined),
  VERTRETUNG_ART_LABEL: (typeof _VORSORGE_TEXTE !== 'undefined' ? _VORSORGE_TEXTE.vertretung : undefined),
  entitaetAnzeige, CROSS_SEKTOR_FELDER,
  rowReferenceText: (typeof rowReferenceText === 'function' ? rowReferenceText : undefined),
  rowReferenceOptions: (typeof rowReferenceOptions === 'function' ? rowReferenceOptions : undefined),
  ROW_REFERENCES: (typeof ROW_REFERENCES !== 'undefined' ? ROW_REFERENCES : undefined),
  MAPPE_BEREICH_DEFAULT, mappeEintragHinzufuegen, mappeEintrag, mappeName, mappeEntfernen,
  // U2-ADR-045/048 — autoritative Original-Ablage (eu-lab-Laborbefund + eu-hdr-Entlassbrief verbatim)
  importAutoritativDokument,
  recognisedOriginal: (typeof recognisedOriginal === 'function' ? recognisedOriginal : undefined),
  _autoritativesMedDokumentTyp: (typeof _autoritativesMedDokumentTyp === 'function' ? _autoritativesMedDokumentTyp : (text) => (recognisedOriginal(text) || { typ: null }).typ),
  _istAutoritativesMedDokument: (typeof _istAutoritativesMedDokument === 'function' ? _istAutoritativesMedDokument : (text) => recognisedOriginal(text) !== null),
  _medDokAussteller: (typeof _medDokAussteller === 'function' ? _medDokAussteller : (bundle) => _formatFunction('document.issuer-of')(JSON.stringify(bundle))),
  get FHIR_LAB_DOC_IG() { return typeof originalTypes === 'function' ? (originalTypes().find((d) => d.typ === 'lab') || {}).package : FHIR_LAB_DOC_IG; },
  get FHIR_HDR_DOC_IG() { return typeof originalTypes === 'function' ? (originalTypes().find((d) => d.typ === 'hdr') || {}).package : FHIR_HDR_DOC_IG; },
  get FHIR_IPS_DOC_IG() { return typeof originalTypes === 'function' ? (originalTypes().find((d) => d.typ === 'ips') || {}).package : FHIR_IPS_DOC_IG; },
  /* The document check is a source file since 2026-12-23 (U2-ADR-045, addendum). The probes keep their names: text in, result out. */
  _igStrukturPruefen: (typeof DOCUMENT_CHECK !== 'undefined' && DOCUMENT_CHECK
    ? (text, rules, others) => { let read; try { read = JSON.parse(String(text)); } catch (e) { return { aussage: false }; } return DOCUMENT_CHECK.examine(read, rules, others); }
    : (typeof _igStrukturPruefen !== 'undefined' ? _igStrukturPruefen : undefined)),
  einheitPruefen: (typeof einheitPruefen === 'function' ? einheitPruefen : undefined),   // 13.12.2026: Prüfer-Art einheiten@1
  _igBefundHTML: (typeof _documentCheckHTML === 'function' ? _documentCheckHTML : (typeof _igBefundHTML !== 'undefined' ? _igBefundHTML : undefined)),
  // Neuschnitt FHIR-Prüfer (02.12.2026): die Prüfmodule je Art statt des festen Regelauszugs; typeof, weil ältere Kerne sie nicht tragen.
  pruefmoduleDerArt: (typeof pruefmoduleDerArt === 'function' ? pruefmoduleDerArt : undefined),
  _igStrukturBefund: (typeof _documentCheckResult === 'function' ? (text) => { const c = _documentCheckResult(text); return c && c.checked ? c.result : null; }
    : (typeof _igStrukturBefund === 'function' ? _igStrukturBefund : undefined)),
  IG_REGELAUSZUG: (typeof IG_REGELAUSZUG !== 'undefined' ? IG_REGELAUSZUG : undefined),
  // Bildungsnachweise halten (P3 Holder) — ein fremd ausgestelltes EDC als Original
  // und ein Open Badge 3.0 (U2-ADR-445)
  _keepOriginal: (typeof _keepOriginal === 'function' ? _keepOriginal : undefined),
  _formatInternalOriginal: (typeof _formatInternalOriginal === 'function' ? _formatInternalOriginal : undefined),
  // U2-ADR-049 — Feld-Übernahme aus dem autoritativen Original (nur Typen mit uebernahmeFormat, heute IPS)
  originalFieldsPlan: (typeof originalFieldsPlan === 'function' ? originalFieldsPlan : undefined), _autoritativKlartext,
  // U2-ADR-086 — Klasse-4-Datei-Export (Durchreiche): Original unverändert herunterladen
  flowMappeOriginalHerunterladen,
  // U2-ADR-076: foreign markup rebuilt from a closed list, all or nothing; the view of a stored document (typeof: an older kernel, htmlPfad, has other names).
  _safeMarkup: (typeof _safeMarkup !== 'undefined' ? _safeMarkup : undefined),
  _documentPassagesHTML: (typeof _documentPassagesHTML !== 'undefined' ? _documentPassagesHTML : undefined),
  _measurementTableHTML: (typeof _measurementTableHTML !== 'undefined' ? _measurementTableHTML : undefined),
  _documentRowHTML: (typeof _documentRowHTML !== 'undefined' ? _documentRowHTML : undefined),
  _hasDocumentView: (typeof _hasDocumentView === 'function' ? _hasDocumentView : undefined),
  documentViewHTML: (typeof documentViewHTML !== 'undefined' ? documentViewHTML : undefined),
  // U2-ADR-047 — SHL-Provider (Offline-Teil): JWE + shlink:/-Payload; Upload = offener Stub
  _jweCompactDir, documentLinkParts: (typeof documentLinkParts !== 'undefined' ? documentLinkParts : undefined), linkUploadBlocked: (typeof linkUploadBlocked !== 'undefined' ? linkUploadBlocked : undefined), documentLinkWithUpload: (typeof documentLinkWithUpload !== 'undefined' ? documentLinkWithUpload : undefined), 
  // Die Adressen der Marke (13.12.2026): im Kern nur noch über das Marken-Modul (_markeAdresse). Für die Proben hier als
  // Werte des geladenen Produkts, ab Werk gelesen; im nackten Gerüst null.
  // typeof-abgesichert: Proben laden auch Kernfassungen von vor dem Marken-Modul; dort gilt die alte Konstante.
  MARKEN_ADRESS_NAMEN: (typeof MARKEN_ADRESS_NAMEN !== 'undefined' ? MARKEN_ADRESS_NAMEN : undefined),
  _markeAdresse: (typeof _markeAdresse === 'function' ? _markeAdresse : undefined),
  _markeAktualisierungen: (typeof _markeAktualisierungen === 'function' ? _markeAktualisierungen : undefined),
  MARKEN_ADRESSEN: (typeof _markeAdresse === 'function' && typeof MARKEN_ADRESS_NAMEN !== 'undefined'
    ? Object.freeze(Object.assign({ aktualisierungen: _markeAktualisierungen() },
      Object.fromEntries(MARKEN_ADRESS_NAMEN.map((n) => [n, _markeAdresse(n)]))))
    : (typeof MARKEN_ADRESSEN !== 'undefined' ? MARKEN_ADRESSEN : undefined)),
  // „Link senden“ für jeden Auszug (v932): typeof-abgesichert, weil Proben auch ältere Kernfassungen laden
  // L1b „Link senden“ (tests/link-senden-antwort.test.js)
  antwortTraegtSignatur: (typeof antwortTraegtSignatur !== 'undefined' ? antwortTraegtSignatur : undefined),
  antwortLinkTeile: (typeof antwortLinkTeile !== 'undefined' ? antwortLinkTeile : undefined),
  _ausgabeWegWaehlen: (typeof _ausgabeWegWaehlen !== 'undefined' ? _ausgabeWegWaehlen : undefined),
  _herausgabeDreiWege: (typeof _herausgabeDreiWege !== 'undefined' ? _herausgabeDreiWege : undefined),
  // Antwort als QR-Serie (tests/mit-modul/antwort-qr-rundlauf.test.js)
  antwortQrTeile: (typeof antwortQrTeile !== 'undefined' ? antwortQrTeile : undefined),
  qrTeileBilderHTML: (typeof qrTeileBilderHTML !== 'undefined' ? qrTeileBilderHTML : undefined),
  // Ruhezone und Beschreibung der QR-Bilder (tests/qr-ruhezone.test.js)
  qrBildTag: (typeof qrBildTag !== 'undefined' ? qrBildTag : undefined),
  qrCell: (typeof qrCell !== 'undefined' ? qrCell : undefined),
  qrImageAddress: (typeof qrImageAddress !== 'undefined' ? qrImageAddress : undefined),
  uiWidthUpTo: (typeof uiWidthUpTo !== 'undefined' ? uiWidthUpTo : undefined),
  qrRandPx: (typeof qrRandPx !== 'undefined' ? qrRandPx : undefined),
  pdfQrModuleZeichnen: (typeof pdfQrModuleZeichnen !== 'undefined' ? pdfQrModuleZeichnen : undefined),
  QR_RUHEZONE_MODULE: (typeof QR_RUHEZONE_MODULE !== 'undefined' ? QR_RUHEZONE_MODULE : undefined),
  _antwortQrZeigen: (typeof _antwortQrZeigen !== 'undefined' ? _antwortQrZeigen : undefined),
  _linkDialog: (typeof _linkDialog !== 'undefined' ? _linkDialog : undefined),
  _linkValidLine: (typeof _linkValidLine !== 'undefined' ? _linkValidLine : undefined),
  // Im Pod ablegen (Nachtrag zu U2-ADR-512, Stufe 2; tests/pod-ablegen-kern.test.js): typeof-abgesichert wie oben
  podAblegen: (typeof podAblegen !== 'undefined' ? podAblegen : undefined),
  podAdressePruefen: (typeof podAdressePruefen !== 'undefined' ? podAdressePruefen : undefined),
  podSicherungAblegen: (typeof podSicherungAblegen !== 'undefined' ? podSicherungAblegen : undefined),
  POD_BRUECKE_URL: (typeof _markeAdresse === 'function' ? _markeAdresse('podBruecke')
    : (typeof POD_BRUECKE_URL !== 'undefined' ? POD_BRUECKE_URL : undefined)),
  POD_BRUECKE_HERKUNFT: (typeof _markeAdresse === 'function'
    ? (_markeAdresse('podBruecke') ? new URL(_markeAdresse('podBruecke')).origin : null)
    : (typeof POD_BRUECKE_HERKUNFT !== 'undefined' ? POD_BRUECKE_HERKUNFT : undefined)),
  austauschSenden: (typeof austauschSenden !== 'undefined' ? austauschSenden : undefined),
  austauschSendenMitHinweis: (typeof austauschSendenMitHinweis !== 'undefined' ? austauschSendenMitHinweis : undefined),
  flowMappeSenden: (typeof flowMappeSenden !== 'undefined' ? flowMappeSenden : undefined),
  _mappeSendenAngebot: (typeof _mappeSendenAngebot !== 'undefined' ? _mappeSendenAngebot : undefined),
  AUSTAUSCH_BRUECKE_URL: (typeof _markeAdresse === 'function' ? _markeAdresse('austauschBruecke') : undefined),
  _austauschBrueckeUrl: (typeof _austauschBrueckeUrl !== 'undefined' ? _austauschBrueckeUrl : undefined),
  AUSTAUSCH_BRUECKE_HERKUNFT: (typeof _markeAdresse === 'function'
    ? (_markeAdresse('austauschBruecke') ? new URL(_markeAdresse('austauschBruecke')).origin : null) : undefined),
  AUSTAUSCH_FRIST_MS: (typeof AUSTAUSCH_FRIST_MS !== 'undefined' ? AUSTAUSCH_FRIST_MS : undefined),
  gegenstelleModulPruefen: (typeof gegenstelleModulPruefen !== 'undefined' ? gegenstelleModulPruefen : undefined),
  gegenstelleModulEinbetten: (typeof gegenstelleModulEinbetten !== 'undefined' ? gegenstelleModulEinbetten : undefined),
  gegenstelleDokumentProfile: (typeof gegenstelleDokumentProfile !== 'undefined' ? gegenstelleDokumentProfile : undefined),
  gegenstelleArt: (typeof gegenstelleArt !== 'undefined' ? gegenstelleArt : undefined),
  gegenstellenFuer: (typeof gegenstellenFuer !== 'undefined' ? gegenstellenFuer : undefined),
  GEGENSTELLE_AUFTRAG_FELDER: (typeof GEGENSTELLE_AUFTRAG_FELDER !== 'undefined' ? GEGENSTELLE_AUFTRAG_FELDER : undefined),
  GEGENSTELLE_ART_FELDER: (typeof GEGENSTELLE_ART_FELDER !== 'undefined' ? GEGENSTELLE_ART_FELDER : undefined),
  GEGENSTELLEN_VERWORFEN: (typeof GEGENSTELLEN_VERWORFEN !== 'undefined' ? GEGENSTELLEN_VERWORFEN : undefined),
  // Verzeichnis der Außenablagen (U2-ADR-520, 03.11.2026); typeof-Wächter für ältere Kerne
  podVerzeichnisVerschluesseln: (typeof podVerzeichnisVerschluesseln !== 'undefined' ? podVerzeichnisVerschluesseln : undefined),
  podVerzeichnisEntschluesseln: (typeof podVerzeichnisEntschluesseln !== 'undefined' ? podVerzeichnisEntschluesseln : undefined),
  podVerzeichnisBitte: (typeof podVerzeichnisBitte !== 'undefined' ? podVerzeichnisBitte : undefined),
  _huelleFuerAussenablage: (typeof _huelleFuerAussenablage !== 'undefined' ? _huelleFuerAussenablage : undefined),
  AUSSENABLAGE_HUELLE_FELDER: (typeof AUSSENABLAGE_HUELLE_FELDER !== 'undefined' ? AUSSENABLAGE_HUELLE_FELDER : undefined),
  verzeichnisListePruefen: (typeof verzeichnisListePruefen !== 'undefined' ? verzeichnisListePruefen : undefined),
  POD_VERZEICHNIS_BITTEN_JE_AUFTRAG: (typeof POD_VERZEICHNIS_BITTEN_JE_AUFTRAG !== 'undefined' ? POD_VERZEICHNIS_BITTEN_JE_AUFTRAG : undefined),
  VERZEICHNIS_JWE_TYP: (typeof VERZEICHNIS_JWE_TYP !== 'undefined' ? VERZEICHNIS_JWE_TYP : undefined),
  flowLinkSenden: (typeof flowLinkSenden !== 'undefined' ? flowLinkSenden : undefined),
  LINK_SENDEN_FUER_AUSZUEGE: (typeof LINK_SENDEN_FUER_AUSZUEGE !== 'undefined' ? LINK_SENDEN_FUER_AUSZUEGE : undefined),
  // Befund SHL-ABLAGE-URL-UNGEPRUEFT (07.10.2026): Prüfung der Ablage-Adresse und Bestätigung des Hosts
  // SHL-Empfang im Kern (L6, Nachtrag zu U2-ADR-183; tests/shl-empfang-kern.test.js)
  linkPickup: (typeof linkPickup !== 'undefined' ? linkPickup : undefined),
  receivedAsProposal: (typeof receivedAsProposal !== 'undefined' ? receivedAsProposal : undefined),
  linkReceive: (typeof linkReceive !== 'undefined' ? linkReceive : undefined),
  receivedKeep: (typeof receivedKeep !== 'undefined' ? receivedKeep : undefined),
  flowLinkReceive: (typeof flowLinkReceive !== 'undefined' ? flowLinkReceive : undefined),
  PICKUP_PAGE: (typeof _markeAdresse === 'function' ? _markeAdresse('shlAbholen')
    : (typeof PICKUP_PAGE !== 'undefined' ? PICKUP_PAGE : undefined)),
  PICKUP_HERKUNFT: (typeof _markeAdresse === 'function'
    ? (_markeAdresse('shlAbholen') ? new URL(_markeAdresse('shlAbholen')).origin : null)
    : (typeof PICKUP_HERKUNFT !== 'undefined' ? PICKUP_HERKUNFT : undefined)),
  _linkHostConfirm: (typeof _linkHostConfirm !== 'undefined' ? _linkHostConfirm : undefined),
  // Die zwei Freigabewege (Nachtrag U2-ADR-047): exportiert, damit die Proben den Manifest-Weg
  // gegen die Tabelle halten koennen und nicht gegen eine im Test nachgebaute Kopie.
  flowDocumentLink: (typeof flowDocumentLink !== 'undefined' ? flowDocumentLink : undefined),
  // Yellow-Button-Zeichen an der Funktion (Nachtrag U2-ADR-400, 16.09.2026) — typeof-abgesichert fuer aeltere Kern-Fassungen.
  ybZeichenHTML: (typeof ybZeichenHTML !== 'undefined' ? ybZeichenHTML : undefined),
  ybGesundheitStandard: (typeof ybGesundheitStandard !== 'undefined' ? ybGesundheitStandard : undefined),
  mappePruefArt: (typeof mappePruefArt !== 'undefined' ? mappePruefArt : undefined),
  mappePruefKopieText: (typeof mappePruefKopieText !== 'undefined' ? mappePruefKopieText : undefined),
  ybZeichenFuerQuelle: (typeof ybZeichenFuerQuelle !== 'undefined' ? ybZeichenFuerQuelle : undefined),
  depotGroesseBytes, groesseLesbar, oeffneMappe, renderMappe, mappeBereichLabel,
  oeffnePrueftermine, renderPrueftermine,
  // Wagen D2: typeof, weil ältere Kerne (opts.htmlPfad, Rot-Beweis in tests/feld-hinweis-verknuepft.test.js) sie nicht tragen.
  oeffneDokumente: (typeof oeffneDokumente === 'function' ? oeffneDokumente : undefined),
  renderDokumente: (typeof renderDokumente === 'function' ? renderDokumente : undefined),
  dokumenteListeHTML: (typeof dokumenteListeHTML === 'function' ? dokumenteListeHTML : undefined),
  dokumenteKarteHTML: (typeof dokumenteKarteHTML === 'function' ? dokumenteKarteHTML : undefined),
  dokListeNeuBlattHTML: (typeof dokListeNeuBlattHTML === 'function' ? dokListeNeuBlattHTML : undefined),   // Wagen D3
  // Befund P11 (01.11.2026): Eintrag „Auszüge und Vorlagen“; typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  oeffneAuszuege: (typeof oeffneAuszuege === 'function' ? oeffneAuszuege : undefined),
  renderAuszuege: (typeof renderAuszuege === 'function' ? renderAuszuege : undefined),
  auszuegeEintragAngezeigt: (typeof auszuegeEintragAngezeigt === 'function' ? auszuegeEintragAngezeigt : undefined),
  prueftermineDokumente, prueftermineDokumenteOhneTermin, prueftermineSektionHTML, prueftermineSpringeZuDokument, verdrahtePrueftermine,
  mappeListeHTML, mappeSuche, flowMappeVorschau, mappeGueltigBis: (typeof mappeGueltigBis === 'function' ? mappeGueltigBis : undefined),
  // PDF ansehen (17.11.2026): die Seiten eines PDF im Depot als Bild. typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  mappePdfSeitenZeichnen: (typeof mappePdfSeitenZeichnen === 'function' ? mappePdfSeitenZeichnen : undefined),
  PDF_ANSICHT_OPTIONEN: (typeof PDF_ANSICHT_OPTIONEN !== 'undefined' ? PDF_ANSICHT_OPTIONEN : undefined),
  // v867: Gültigkeit und Status gehaltener Nachweise.
  nachweisGueltigkeit: (typeof nachweisGueltigkeit === 'function' ? nachweisGueltigkeit : undefined),
  mappeNachweisGueltigkeit: (typeof mappeNachweisGueltigkeit === 'function' ? mappeNachweisGueltigkeit : undefined),
  nachweisGueltigkeitSaetze: (typeof nachweisGueltigkeitSaetze === 'function' ? nachweisGueltigkeitSaetze : undefined),
  HELD_ORIGINALS: (typeof HELD_ORIGINALS !== 'undefined' ? HELD_ORIGINALS : undefined),
  flowImportAutoritativ: (typeof flowImportAutoritativ === 'function' ? flowImportAutoritativ : undefined),
  // 16.09.2026 (Sicherheit): Deckblatt und die gemeinsame Quellen-Prüfung der Mappe; typeof für ältere Kerne
  deckblattHTML: (typeof deckblattHTML === 'function' ? deckblattHTML : undefined),
  depotMasterHkdfKey: (typeof depotMasterHkdfKey === 'function' ? depotMasterHkdfKey : undefined),   // U2-ADR-002 (23.09.2026, S1)
  _mappeInhaltAlsQuelle: (typeof _mappeInhaltAlsQuelle === 'function' ? _mappeInhaltAlsQuelle : undefined),
  MAPPE_MAX_KANTE, MAPPE_JPEG_QUALITAET, bildSkalierungsMasse, dataUrlGroesse,
  importPlanAbweisungText: (typeof importPlanAbweisungText !== 'undefined' ? importPlanAbweisungText : undefined),
  LINK_MAX_BYTES: (typeof LINK_MAX_BYTES !== 'undefined' ? LINK_MAX_BYTES : undefined),   // Mappe M1 (14.11.2026): nur der Link-Weg
  mappeFreierPlatzBytes: (typeof mappeFreierPlatzBytes === 'function' ? mappeFreierPlatzBytes : undefined),
  mappeDateienAufnehmen: (typeof mappeDateienAufnehmen === 'function' ? mappeDateienAufnehmen : undefined),
  mappeAbweisungText: (typeof mappeAbweisungText === 'function' ? mappeAbweisungText : undefined),
  flowMappeMehrere: (typeof flowMappeMehrere === 'function' ? flowMappeMehrere : undefined),
  flowMappeDateienAblegen: (typeof flowMappeDateienAblegen === 'function' ? flowMappeDateienAblegen : undefined),
  dataUrlZuBlob, mappeDateiAufnehmen, flowMappeOriginalHerunterladen, flowMappeEigenesHerunterladen,
  // „Speichergrenzen" (12.08.2026): Gesamt-Depot-Warnschwelle/harte Grenze.
  MAPPE_GESAMT_WARNSCHWELLE_BYTES, MAPPE_GESAMT_HARTE_GRENZE_BYTES,
  EINGANG_DATEI_MAX_BYTES: (typeof EINGANG_DATEI_MAX_BYTES !== 'undefined') ? EINGANG_DATEI_MAX_BYTES : undefined,
  SICHERUNG_DATEI_MAX_BYTES: (typeof SICHERUNG_DATEI_MAX_BYTES !== 'undefined') ? SICHERUNG_DATEI_MAX_BYTES : undefined,
  eingangDateiZuGross: (typeof eingangDateiZuGross === 'function') ? eingangDateiZuGross : undefined,
  mappeBereichKnopfreiheHTML, flowMappeMetadaten, mappeVorschlag, mappeRefAnzeigeHTML,
  feldWertHTML, feldInputHTML,
  crossSektorAnmelden,
  SITUATIONEN, SITUATION_BY_ID, SITUATION_FELD_EXPORT, situationFeldExportAnmelden,
  BAUSTEINE,          // Lebenslagen-Katalog (A58/T5, 29.07.2026 in den Kern gezogen)
  // typeof-abgesichert: die Vergleichsprobe docx-streichung-gegenprobe laedt einen aelteren Kern (3df1b23), der es nicht kennt.
  renderAngehoerigenBlatt: (typeof renderAngehoerigenBlatt !== 'undefined' ? renderAngehoerigenBlatt : undefined),
  // A383 (20.08.2026) — die eigene Liste der Angehoerigen-Sicht. Ausgegeben, damit die Probe
  // die ENTKOPPLUNG am Gegenstand prueft und nicht an einer zweiten Fassung davon.
  _ANG_CACHE_ERLAUBT,
  // A361 (20.08.2026) — die Lese-Stelle des einen verschachtelten STRINGS-Schluessels.
  importKlartextFuer,
  // A384 (20.08.2026) — der Wegweiser des Anstosses. Ausgegeben, damit die Probe die
  // ABLEITUNG prueft und nicht eine nachgebaute zweite Fassung davon.
  lageBerichteteBereiche, vorgeschlageneLageBannerHTML,
  akutZeileHTML,
  situationFeldSetzen, liesSituation, renderSituation, situationSektorZeileHTML,
  feldWertText, situationModell, situationPdfMeta, flowSituationPdf, pdfFussText,
  flowSituationJson: (typeof flowSituationJson === 'function' ? flowSituationJson : undefined),
  vollDepotModell, vollDepotPdfMeta, drawFlowSheet: (typeof drawFlowSheet === 'function' ? drawFlowSheet : undefined), flowVollDepotPdf,
  // Zielbild S6 (31.10.2026): Fuß auf drei Zeilen, geschützte Telefonnummern, Pflichtzeilen der Notfallkarte.
  pdfFussZeilen: (typeof pdfFussZeilen === 'function' ? pdfFussZeilen : undefined),
  pdfTelefonGeschuetzt: (typeof pdfTelefonGeschuetzt === 'function' ? pdfTelefonGeschuetzt : undefined),
  _tplSlug: (typeof _tplSlug === 'function' ? _tplSlug : undefined),
  _isikPflichtFelder: (typeof _isikPflichtFelder === 'function' ? _isikPflichtFelder : undefined),
  _genitiveOfName: (typeof _genitiveOfName === 'function' ? _genitiveOfName : undefined),
  pdfWertEinheitGeschuetzt: (typeof pdfWertEinheitGeschuetzt === 'function' ? pdfWertEinheitGeschuetzt : undefined),
  pdfWertZeilen: (typeof pdfWertZeilen === 'function' ? pdfWertZeilen : undefined),
  cardRowLabel: (typeof cardRowLabel === 'function' ? cardRowLabel : undefined),
  cardRowsInOrder: (typeof cardRowsInOrder === 'function' ? cardRowsInOrder : undefined),
  _cardRequiredRows: (typeof _cardRequiredRows === 'function' ? _cardRequiredRows : undefined),
  operationsHTML: (typeof operationsHTML === 'function' ? operationsHTML : undefined),   // Zusicherungs-Anker (30.11.2026)
  // Eingebettete Datenfassung im PDF — reine Textbaustein-Helfer hier (node:test, schnell);
  // der Anhang selbst braucht echtes jsPDF, s. tests/e2e/pdf-datenfassung-anhang.spec.js.
  _pdfUtf8AlsBinaerstring: (typeof _pdfUtf8AlsBinaerstring !== 'undefined' ? _pdfUtf8AlsBinaerstring : undefined),
  _pdfTextString: (typeof _pdfTextString !== 'undefined' ? _pdfTextString : undefined),
  _pdfModDatum: (typeof _pdfModDatum !== 'undefined' ? _pdfModDatum : undefined),
  /* A4 (22.08.2026): Umbruch je Zeile — der Helfer, den alle vier Zeichenwege rufen.
     TOLERANT abgefragt, weil load-kern VERSIONSGEBUNDEN ist: docx-streichung-gegenprobe
     laedt ueber KERN_HTML_PATH einen Kern von vor dieser Nacht, und dort gibt es den Namen
     nicht — eine nackte Nennung waere dort ein ReferenceError beim Laden, nicht erst beim
     Aufruf. (KEINE Backticks in diesem Kommentar: der Block steht in einem Template-String,
     ein Backtick schliesst ihn und macht die ganze Datei zum Syntaxfehler.) */
  pdfZeilenZeichnen: (typeof pdfZeilenZeichnen === 'function' ? pdfZeilenZeichnen : undefined),
  // U2-ADR-263 — reine, in Node ohne window.jspdf testbare Funktionen der Schriftdeckung-Pruefung.
  pdfZeichenOhneDeckung: (typeof pdfZeichenOhneDeckung === 'function' ? pdfZeichenOhneDeckung : undefined),
  _pdfSchriftPruefungInstallieren: (typeof _pdfSchriftPruefungInstallieren === 'function' ? _pdfSchriftPruefungInstallieren : undefined),
  // PDF-Kästchen als Vektor (25.09.2026) — tolerant wie oben (versionsgebunden), s. eine nicht öffentliche Probe.
  pdfBoxes: (typeof pdfBoxes === 'function' ? pdfBoxes : undefined),
  _pdfKaestchenMass: (typeof _pdfKaestchenMass === 'function' ? _pdfKaestchenMass : undefined),
  _pdfSchriftLueckenBuendeln: (typeof _pdfSchriftLueckenBuendeln === 'function' ? _pdfSchriftLueckenBuendeln : undefined),
  pdfZeichenUnterstuetzt: (typeof pdfZeichenUnterstuetzt === 'function' ? pdfZeichenUnterstuetzt : undefined),
  // v896 (BRANDING-NICHT-IM-PDF) — PDF-Schrift einer Marke prüfen, s. tests/pdf-schrift-pruefen.test.js.
  pdfSchriftPruefen: (typeof pdfSchriftPruefen === 'function' ? pdfSchriftPruefen : undefined),
  pdfLogoMasse: (typeof pdfLogoMasse === 'function' ? pdfLogoMasse : undefined),
  pdfMarkeKopfZeichnen: (typeof pdfMarkeKopfZeichnen === 'function' ? pdfMarkeKopfZeichnen : undefined),
  pdfMarkeFussAufAllenSeiten: (typeof pdfMarkeFussAufAllenSeiten === 'function' ? pdfMarkeFussAufAllenSeiten : undefined),
  _pdfMarke: (typeof _pdfMarke === 'function' ? _pdfMarke : undefined),
  PDF_WINANSI_ZUSATZ: (typeof PDF_WINANSI_ZUSATZ !== 'undefined' ? PDF_WINANSI_ZUSATZ : undefined),
  // U2-ADR-263-Nachtrag (13.09.2026, PDF-CI) — Sub-Depot-Farbe im PDF. Die Einbettung selbst
  // (addFileToVFS/addFont) ist seit U2-ADR-097-Nachtrag (14.09.2026) kein Kern-Export mehr —
  // seit v896 im Gerüst-Block pdf-schriften-registrieren, die Schrift aus dem Erscheinungsbild (tests/pdf-schrift-tueren.test.js).
  _PDF_MARKE_SCHRIFT: (typeof _PDF_MARKE_SCHRIFT !== 'undefined' ? _PDF_MARKE_SCHRIFT : undefined),
  // v896: das Kopf-Skript läuft in ladeKern mit — das geprüfte Erscheinungsbild und die Region des gebackenen Kerns.
  ERSCHEINUNGSBILD: (typeof ERSCHEINUNGSBILD !== 'undefined' ? ERSCHEINUNGSBILD : undefined),
  AB_WERK_ERSCHEINUNGSBILD_PRODUKT: (typeof AB_WERK_ERSCHEINUNGSBILD_PRODUKT !== 'undefined' ? AB_WERK_ERSCHEINUNGSBILD_PRODUKT : undefined),
  _pdfSubAkzentPrimaerRgb: (typeof _pdfSubAkzentPrimaerRgb === 'function' ? _pdfSubAkzentPrimaerRgb : undefined),
  _SUBDEPOT_PALETTE_HEX: (typeof _SUBDEPOT_PALETTE_HEX !== 'undefined' ? _SUBDEPOT_PALETTE_HEX : undefined),
  _subDepotAkzentHexAufgeloest: (typeof _subDepotAkzentHexAufgeloest === 'function' ? _subDepotAkzentHexAufgeloest : undefined),
  // Marke-Achse-Plan §5/§6 Schritt 6 (14.09.2026) — Sub-Depot-Partner-Palette, Rangfolge-Vorbau.
  _subdepotPartnerPaletteGueltig: (typeof _subdepotPartnerPaletteGueltig === 'function' ? _subdepotPartnerPaletteGueltig : undefined),
  _farbAbstandDE2000: (typeof _farbAbstandDE2000 === 'function' ? _farbAbstandDE2000 : undefined),   // 09.10.2026
  _subdepotPaletteAktiv: (typeof _subdepotPaletteAktiv === 'function' ? _subdepotPaletteAktiv : undefined),
  _subDepotAkzentAlsHexOderNull: (typeof _subDepotAkzentAlsHexOderNull === 'function' ? _subDepotAkzentAlsHexOderNull : undefined),
  AB_WERK_SUBDEPOT_PALETTE_PRODUKT: (typeof AB_WERK_SUBDEPOT_PALETTE_PRODUKT !== 'undefined' ? AB_WERK_SUBDEPOT_PALETTE_PRODUKT : undefined),
  _SUBDEPOT_PARTNER_MIN_KONTRAST: (typeof _SUBDEPOT_PARTNER_MIN_KONTRAST !== 'undefined' ? _SUBDEPOT_PARTNER_MIN_KONTRAST : undefined),
  fhirIpsBundle: (typeof fhirIpsBundle !== 'undefined' ? fhirIpsBundle : (jetzt, opt) => _formatFunction('fhir-ips.baue@1')({ ...opt, jetzt })),
  flowSummaryExport: (typeof flowSummaryExport !== 'undefined' ? flowSummaryExport : undefined), flowSektorExport,
  BEZIEHUNGS_CODES, BEZIEHUNG_ROLECODE_SYSTEM, BEZIEHUNG_NULLFLAVOR_SYSTEM,   // U2-ADR-079 — delegierte RelatedPerson-Codierung
  dateiMitMagic, magicStrippen, DATEI_MAGIC_PREFIX,
  oeffneSituation, oeffneSektorFeld,
  // Wizard-Maschine (Teil 2)
  WIZARDS, WIZARD_BY_ID, wizardLauf, renderWizard, wizardDefAktiv,
  // U2-ADR-341 (06.09.2026) — typeof-geschuetzt (Muster: _situationIndexHalter oben),
  // weil ein historischer Kern-Stand (KERN_HTML_PATH auf einen aelteren Commit) diese
  // Funktion noch nicht kennt. Ungeschuetzt bricht load-kern.js selbst am ReferenceError,
  // bevor der Vergleich zweier Kerne (z. B. docx-streichung-gegenprobe.test.js,
  // u2-adr-257-format-schreiber.test.js) je zum eigentlichen Test kommt — gemessen, nicht
  // angenommen: im Gate real getroffen.
  _wizardOptionenAusMaterialisieren:
    (typeof _wizardOptionenAusMaterialisieren !== 'undefined') ? _wizardOptionenAusMaterialisieren : undefined,
  _WIZARD_OPTIONEN_AUS_MATERIALISIERT:
    (typeof _WIZARD_OPTIONEN_AUS_MATERIALISIERT !== 'undefined') ? _WIZARD_OPTIONEN_AUS_MATERIALISIERT : undefined,
  wizardZielLesen, wizardZielSetzen, wizardSchrittZiel, wizardTascheLesen,
  wizardFortschritt, wizardHatDaten, wizardSichtbareIndizes, wizardSchrittVerborgen, wizardSchrittTor: (typeof wizardSchrittTor === "function" ? wizardSchrittTor : undefined),
  wizardZielBereichNamen,   // Finding 13 (Zielbereiche vor Schritt 1)
  wizardSchrittSetzen, wizardSchrittSpeichern, wizardFehlerText,
  wizardWeiter, wizardZurueck, wizardAbbrechen, wizardAbschluss,
  wizardFertig: (typeof wizardFertig === 'function' ? wizardFertig : undefined),   // U-AS (23.11.2026): ältere Kerne kennen den Namen nicht
  wizardStartHTML, waehleAnlass,
  _wizardZielImProdukt: (typeof _wizardZielImProdukt === 'function' ? _wizardZielImProdukt : undefined),
  get _BEREICH_IDS_RUHEND() { return _BEREICH_IDS_RUHEND; }, get _BEREICH_IDS_ERSETZT() { return _BEREICH_IDS_ERSETZT; },
  // SIT2b: die Kacheln der Situationen kommen aus dem Template — ANLAESSE ist für Proben die fertige Liste (typeof: ältere Kerne).
  get ANLAESSE() { return (typeof anlaesseAlle === 'function') ? anlaesseAlle() : ANLAESSE; },
  anlaesseAlle: (typeof anlaesseAlle === 'function' ? anlaesseAlle : undefined),
  _situationModulAbWerkSeed: (typeof _situationModulAbWerkSeed === 'function' ? _situationModulAbWerkSeed : undefined),
  _ruhendeSituationenWecken: (typeof _ruhendeSituationenWecken === 'function' ? _ruhendeSituationenWecken : undefined),
  _abWerkMitschriftFelderNachtragen: (typeof _abWerkMitschriftFelderNachtragen === 'function' ? _abWerkMitschriftFelderNachtragen : undefined),
  modulBuendelListeEinlassenGeprueft: (typeof modulBuendelListeEinlassenGeprueft === 'function' ? modulBuendelListeEinlassenGeprueft : undefined),
  _alleModulRegisterAusDepotAnmelden: (typeof _alleModulRegisterAusDepotAnmelden === 'function' ? _alleModulRegisterAusDepotAnmelden : undefined),
  _MODUL_EINLASS_MAX_BUENDEL: (typeof _MODUL_EINLASS_MAX_BUENDEL !== 'undefined' ? _MODUL_EINLASS_MAX_BUENDEL : undefined),
  _abWerkMitschriftAusLebendemTemplateFuellen: (typeof _abWerkMitschriftAusLebendemTemplateFuellen === 'function' ? _abWerkMitschriftAusLebendemTemplateFuellen : undefined),
  waehleLage, flowBestandDialog: (typeof flowBestandDialog === 'function' ? flowBestandDialog : undefined),   // A61 — Achse „Bestand", umgezogen 04.08.2026; seit 30.10.2026 ein Dialog (UX-DOKUMENT-ABLEGEN)
  // PV-Dokument (BMJ-Zusammensteller, PV-Bau 10.07.): eine Quelle PV_BMJ für Wizard + Generator
  // U2-ADR-345 (06.09.2026) — Dokumentmodule + STANDARD_VORLAGEN ins Bündel: Motor-Mechanismus,
  // typeof-geschuetzt wie _wizardOptionenAusMaterialisieren oben, weil ein aelterer Kern-Stand
  // (KERN_HTML_PATH) diese Namen noch nicht kennt.
  /* One register of document engines instead of four fixed variables (23.12.2026). The proofs keep their names: each one is the engine of the
     register, read by the name the module gives it. The second branch serves the older kernels some proofs load (KERN_HTML_PATH). */
  ...(typeof documentEngine === 'function' ? {
    documentEngine, DOCUMENT_ENGINES, STEP_SETS, _engineData, _engineHasData, _engineRow,
    DOKUMENT_MODUL_MOTOREN_ERLAUBT: Object.keys(_VORSORGE_ABLAUF.motoren || {}).filter(_engineDescribed),
    PV_MODUL: documentEngine('pv'), KI_MODUL: documentEngine('ki'), VOLLMACHT_MODUL: documentEngine('vm'), BETREUUNG_MODUL: documentEngine('bv'),
    VOLLMACHT_BMJ: STEP_SETS.vm || { steps: [] },
    // The two step sets the kernel named until 24.12.2026: the texts of the document module with the live steps of the engine (same array).
    ...(typeof PV_BMJ === 'undefined' ? {
      PV_BMJ: ((name) => Object.assign({}, (_BUENDEL_DOKUMENTE || {})[_vorsorgeMotor(name).schrittsatz] || {}, { steps: (STEP_SETS[name] || { steps: [] }).steps }))('pv'),
      KI_KORPUS: ((name) => Object.assign({}, (_BUENDEL_DOKUMENTE || {})[_vorsorgeMotor(name).schrittsatz] || {}, { steps: (STEP_SETS[name] || { steps: [] }).steps }))('ki'),
      _pvEingangsformel: () => _engineOpeningSentence('pv'), _kiEingangsformel: () => _engineOpeningSentence('ki'),
    } : { PV_BMJ, KI_KORPUS, _pvEingangsformel, _kiEingangsformel }),
    pvDokumentAbschnitte: () => modulDokumentAbschnitte(documentEngine('pv')), pvDokumentHTML: () => dokumentHTML(_vorsorgeMotor('pv').modul), pvDokumentOeffnen: () => dokumentOeffnen(_vorsorgeMotor('pv').modul),
    kiDokumentAbschnitte: () => modulDokumentAbschnitte(documentEngine('ki')), kiDokumentHTML: () => dokumentHTML(_vorsorgeMotor('ki').modul),
    vollmachtDokumentAbschnitte: (id) => modulDokumentAbschnitte(documentEngine('vm'), id), vollmachtDokumentHTML: (id) => dokumentHTML(_vorsorgeMotor('vm').modul, id),
    vollmachtDokumentOeffnen: (id) => dokumentOeffnen(_vorsorgeMotor('vm').modul, id),
    betreuungDokumentAbschnitte: () => modulDokumentAbschnitte(documentEngine('bv')), betreuungDokumentHTML: () => dokumentHTML(_vorsorgeMotor('bv').modul),
    betreuungDokumentOeffnen: () => dokumentOeffnen(_vorsorgeMotor('bv').modul),
    _pvOptLabel: (f, w) => _engineOptionLabel('pv', f, w), _kiOptLabel: (f, w) => _engineOptionLabel('ki', f, w), _vmOptLabel: (f, w) => _engineOptionLabel('vm', f, w),
    _pvRolleLabel: (w, a) => _engineRoleLabel('pv', w, a), _pvIstSentinel: (l) => documentEngine('pv').istSentinel(l), _vmIstSentinel: (l) => documentEngine('vm').istSentinel(l),
    _pvHatDaten: () => _engineHasData('pv'), _kiHatDaten: () => _engineHasData('ki'), _bvHatDaten: () => _engineHasData('bv'), _vmZeileHatDaten: (id) => _engineHasData('vm', id),
    _vmZeile: (id) => _engineRow('vm', id), _bvZeile: () => _engineRow('bv'), _bvSektorDaten: () => _engineSource('bv'),
    _vmEingangsformel: (id) => _engineOpeningLines('vm', id), _bvEingangsformel: () => _engineOpeningLines('bv'),
  } : {
    DOKUMENT_MODUL_MOTOREN_ERLAUBT: (typeof DOKUMENT_MODUL_MOTOREN_ERLAUBT !== 'undefined' ? DOKUMENT_MODUL_MOTOREN_ERLAUBT : undefined),
    PV_BMJ, KI_KORPUS, _pvEingangsformel, _kiEingangsformel, PV_MODUL, KI_MODUL, VOLLMACHT_MODUL, BETREUUNG_MODUL, VOLLMACHT_BMJ, pvDokumentAbschnitte, pvDokumentHTML, pvDokumentOeffnen, kiDokumentAbschnitte, kiDokumentHTML,
    vollmachtDokumentAbschnitte, vollmachtDokumentHTML, vollmachtDokumentOeffnen, betreuungDokumentAbschnitte, betreuungDokumentHTML, betreuungDokumentOeffnen,
    _pvOptLabel, _kiOptLabel, _vmOptLabel, _pvRolleLabel, _pvIstSentinel, _vmIstSentinel, _pvHatDaten, _kiHatDaten, _bvHatDaten, _vmZeileHatDaten,
    _vmZeile, _bvZeile, _bvSektorDaten, _vmEingangsformel, _bvEingangsformel,
  }),
  dokumentModulImRezept: (typeof dokumentModulImRezept === 'function' ? dokumentModulImRezept : undefined),
  _dokumentModulAusBuendelErzeugen: (typeof _dokumentModulAusBuendelErzeugen !== 'undefined' ? _dokumentModulAusBuendelErzeugen : undefined),
  // _standardVorlageAusBuendelErzeugen wird nicht exportiert: STANDARD_VORLAGEN entsteht aus AB_WERK_STANDARD_VORLAGEN, geprüft wird
  // das Ergebnis (ein Werkzeug hält die Moduldateien gegen das gebackene Produkt), nicht die Hilfsfunktion.
  _dokumentModuleUndVorlagenAusBuendelMaterialisieren: (typeof _dokumentModuleUndVorlagenAusBuendelMaterialisieren !== 'undefined' ? _dokumentModuleUndVorlagenAusBuendelMaterialisieren : undefined),
  // Geteilter Dokument-Generator (Modul-Vertrag, U2-ADR-068): Engine + Blocktyp-Handler + PV-Instanz
  modulDokumentAbschnitte,
  // Platzhalter in der Anzeigesprache (11.11.2026); ältere Kerne, die eine Probe lädt, kennen den Namen nicht.
  _dokPlatzhalterErsetzen: (typeof _dokPlatzhalterErsetzen !== 'undefined' ? _dokPlatzhalterErsetzen : undefined),
  // U2-ADR-333: die Zahl der unuebersetzten Passagen — gemessen, nicht gefuehrt
  _dokumentUnuebersetzteStellen: (typeof _dokumentUnuebersetzteStellen !== 'undefined' ? _dokumentUnuebersetzteStellen : undefined), MODUL_BLOCK_HANDLER, modulSichtbar,
  // KI-Verfügung „Verfügung zur digitalen Nachbildung" (U2-ADR-069): zweite Generator-Instanz (Testament-Anlage)
  // Erbschein-Vorbereitungsauszug (Auftrag 27.08.2026) — Zug 1
  ERBSCHEIN_MODUL: (typeof ERBSCHEIN_MODUL !== 'undefined' ? ERBSCHEIN_MODUL : undefined),
  inheritanceExtractData: () => extractData(formatAngaben('auszug-xml')),
  // Vorlagen ergänzen (26.10.2026): „ergänzen“ an der Karte einer Vorlage, deren Bereich das Produkt ersetzt; typeof-Wächter für historische Kerne
  vorlageAngabenErgaenzen: (typeof vorlageAngabenErgaenzen === 'function' ? vorlageAngabenErgaenzen : undefined),
  erbscheinAuszugSektionHTML: (typeof erbscheinAuszugSektionHTML !== 'undefined' ? erbscheinAuszugSektionHTML : undefined),
  extractXml: (typeof extractXml === 'function' ? extractXml : undefined),
  inheritanceExtractXml: () => extractXml(extractData(formatAngaben('auszug-xml')), formatAngaben('auszug-xml')),
  flowExtractXml: (typeof flowExtractXml !== 'undefined' ? flowExtractXml : undefined),
  // Vorlagen-Sprache — Siebtes Register, Zug 1 (27.08.2026)
  bedingungAuswerten: (typeof bedingungAuswerten !== 'undefined' ? bedingungAuswerten : undefined),
  formatSchemaAnwenden: (typeof formatSchemaAnwenden !== 'undefined' ? formatSchemaAnwenden : undefined),
  datenSchemaLesen: (typeof datenSchemaLesen !== 'undefined' ? datenSchemaLesen : undefined),
  _codeListeLabelLesen: (typeof _codeListeLabelLesen !== 'undefined' ? _codeListeLabelLesen : undefined),
  // U2-ADR-366 Teil 1: die Ausgabe wird zur Antwort auf ein benanntes Template (07.09.2026)
  antwortAufTemplateErzeugen: (typeof antwortAufTemplateErzeugen !== 'undefined' ? antwortAufTemplateErzeugen : undefined),
  antwortPasstZuTemplate: (typeof antwortPasstZuTemplate !== 'undefined' ? antwortPasstZuTemplate : undefined),
  _datenSchemaFelderBekannt: (typeof _datenSchemaFelderBekannt !== 'undefined' ? _datenSchemaFelderBekannt : undefined),
  // Instrument-Modul-Registry (U2-ADR-070): sechs Module (PV, Vollmacht, Betreuung, KI voll; zwei leer) für Bild C
  VORSORGE_MODULE, VORSORGE_MODUL_BY_ID, modulIstLeer, moduleMitGenerator,
  // K8 (Auftrag K8/S9, 09.08.2026): eine Ausgabeschicht statt vier
  dokumentHTML, dokumentOeffnen,
  dokSignaturHTML: (typeof dokSignaturHTML !== 'undefined' ? dokSignaturHTML : undefined),
  // Siebtes Register, Zug 1 (27.08.2026): logikModul-Aufloesung neben VORSORGE_MODULE/Vorlagen
  _modulOderVorlage: (typeof _modulOderVorlage !== 'undefined' ? _modulOderVorlage : undefined),
  _logikModulGenerator: (typeof _logikModulGenerator !== 'undefined' ? _logikModulGenerator : undefined),
  // U2-ADR-288 (05.09.2026): Ab-Werk-Einlass des Erbschein-Vorbereitungsauszugs
  _erbscheinVorbereitungAbWerkEinlassen: (typeof _erbscheinVorbereitungAbWerkEinlassen !== 'undefined' ? _erbscheinVorbereitungAbWerkEinlassen : undefined),
  ERBSCHEIN_VORBEREITUNG_BUNDLE_TEXT_EINGEBAUT: (typeof ERBSCHEIN_VORBEREITUNG_BUNDLE_TEXT_EINGEBAUT !== 'undefined' ? ERBSCHEIN_VORBEREITUNG_BUNDLE_TEXT_EINGEBAUT : undefined),
  // S9 (Auftrag K8/S9, 09.08.2026): das Dokument wird eine Datei
  // „Nur PDF" (10.08.2026): dokumentHTMLDatei entfernt, s. Vermerk in vivodepot.html.
  drawDocumentSheet: (typeof drawDocumentSheet === 'function' ? drawDocumentSheet : undefined),   // typeof: older cores (opts.htmlPfad) do not have it
  documentSheetModel: (typeof documentSheetModel === 'function' ? documentSheetModel : undefined),
  flowDokumentDateiSichern,
  // U2-ADR-263: ersetzt dokumentPdfBlob (geloescht, keine Aufrufer mehr) fuer die
  // Nur-PDF-MIME-Typ-Probe — liest jetzt den lebenden Zeichenweg statt einer toten Kopie.
  _dokumentPdfMitPruefung: (typeof _dokumentPdfMitPruefung !== 'undefined' ? _dokumentPdfMitPruefung : undefined),
  flowDokumentInMappeAblegen, _dokumentWirksamkeitPlain, _dokumentDateiname, _blobZuDataUrl,
  // U2-ADR-089 Teil A Block 1 (17.07.): Vorsorge-Instrument-Liste — Einzigartigkeits-Policy +
  // Speicher-Sperre + generalisierte Existenz-Prüfung
  _instrumentEinzigartig, _instrumentVorhanden, _listenEintragPruefen,
  _rowReferenceRows: (typeof _rowReferenceRows === 'function' ? _rowReferenceRows : undefined),
  _vollmachtArtLabel: (typeof _rowOptionLabel === 'function' ? (w) => _rowOptionLabel('typeOfPowerOfAttorney', w) : typeof _vollmachtArtLabel === 'function' ? _vollmachtArtLabel : undefined),
  // Bild C (U2-Auftrag 11.07.): Regal + Cross-Sektor-Sichtbarkeit (Weg β, Liste-Projektion)
  modulSichtbarkeitsKarten, sichtbarkeitsKartenHTML, vorsorgeRegalHTML, modulKarteStatus, modulKarteHerkunft,
  nichtInstrumentSprunglisteHTML,
  // Phase 2 (28.08.2026, "Laufzeit-Audit Sprachmodule"): Textsatz-Anbindung für
  // Feldgruppen-Karten-Titel, Dokument-Katalog-Namen/-Hinweise, Datalist-Vorschlagslisten.
  // typeof-abgesichert (wie an anderer Stelle in dieser Datei): ein historischer Kern-Stand
  // (z. B. tests/docx-streichung-gegenprobe.test.js, lädt einen Commit von vor dieser Ergänzung)
  // kennt diese Funktionen noch nicht — ohne die Absicherung würfe der bloße Export-Zugriff.
  _feldgruppeLabelText: typeof _feldgruppeLabelText !== 'undefined' ? _feldgruppeLabelText : undefined,
  _dokumentTextsatzText: typeof _dokumentTextsatzText !== 'undefined' ? _dokumentTextsatzText : undefined,
  _vorschlaegeTextsatz: typeof _vorschlaegeTextsatz !== 'undefined' ? _vorschlaegeTextsatz : undefined,
  // Fund (29.08.2026, xShare-Beleg): Chrome-Nachziehen nach In-Depot-Modul-Einlass —
  // s. Kommentar an der Definition. Ebenso typeof-abgesichert (historischer Kern-Stand).
  _moduleEinlassWirken: typeof _moduleEinlassWirken !== 'undefined' ? _moduleEinlassWirken : undefined,
  // U2-ADR-267 (04.09.2026): die eine Stelle, die entscheidet, ob ein Register-Typ den
  // Unerreichbar-Hinweis bekommt — s. Kommentar an der Definition.
  _modulTypUnwiederbringlichHinweis: typeof _modulTypUnwiederbringlichHinweis !== 'undefined' ? _modulTypUnwiederbringlichHinweis : undefined,
  getVerweisRueckweg: () => _verweisRueckweg,
  getWizardState: () => ({ aktiverWizardId, wizardSchrittIndex, wizardFehlerGrund }),
  // Format-Export (Teil 3)
  // Die Formate und Zuordnungstabellen kommen aus Format-Modulen; ein Kern vor dem 22.12.2026 trägt sie noch als Konstante.
  formatListe: (typeof formatListe === 'function' ? formatListe : (richtung) => (richtung === 'export' ? EXPORT_FORMATE : IMPORT_FORMATE)),
  formatZuordnung: (typeof formatZuordnung === 'function' ? formatZuordnung : (kennung) => ({
    'vc-identitaet': () => VC_IDENTITAET_MAPPING, 'xoev-verwaltung': () => XOEV_VERWALTUNG_MAPPING, 'edci-bildung': () => EDCI_BILDUNG_MAPPING,
    'vc-finanzen': () => VC_FINANZEN_MAPPING, 'vc-sozialversicherung': () => VC_SOZIALVERSICHERUNG_MAPPING, 'xmeld-identitaet': () => XMELD_IDENTITAET_MAPPING,
    'fhir-ips': () => FHIR_IPS_MAPPING, 'ips-vorsorge': () => IPS_VORSORGE_ABBILDUNG, vcard: () => VCARD_MAPPING, 'xps-sterbefall': () => XPS_STERBEFALL_ZUORDNUNG,
  })[kennung]()),
  FORMAT_BAUSTEINE: (typeof FORMAT_BAUSTEINE !== 'undefined' ? FORMAT_BAUSTEINE : undefined),
  EXPORT_FORMAT_BY_ID, vollExportJSON, exportDateiname,
  formatAusgabeErzeugen: (typeof formatAusgabeErzeugen === 'function' ? formatAusgabeErzeugen : undefined),
  formatSerialisieren: (typeof formatSerialisieren === 'function' ? formatSerialisieren : undefined),
  _releasedPeople: (typeof _releasedPeople === 'function' ? _releasedPeople : undefined),
  _releasedIdentity: (typeof _releasedIdentity === 'function' ? _releasedIdentity : undefined),
  _personZeilen: (typeof _personZeilen === 'function' ? _personZeilen : undefined),
  _dokumentPersonEinbetten: (typeof _dokumentPersonEinbetten === 'function' ? _dokumentPersonEinbetten : undefined),
  formatExportInhalt, flowFormatExport,
  // 17.09.2026 (Rundlauf): der Ausgabeweg eines Registry-Formats und seine Leer-Prüfung; typeof für ältere Kerne
  _formatExportDownload: (typeof _formatExportDownload === 'function' ? _formatExportDownload : undefined),
  _formatInhaltKnoten: (typeof _formatInhaltKnoten === 'function' ? _formatInhaltKnoten : undefined),   // U2-ADR-465 Nachtrag (W6b)
  // Nachtrag 02.12.2026 (Antragsinhalt): der Angaben-Schritt, das PDF-Modell der Übergabe und der Element-Schreiber.
  _formatAngabenSchritt: (typeof _formatAngabenSchritt === 'function' ? _formatAngabenSchritt : undefined),
  _formatInhaltPdfModell: (typeof _formatInhaltPdfModell === 'function' ? _formatInhaltPdfModell : undefined),
  _formatInhaltPdfBytes: (typeof _formatInhaltPdfBytes === 'function' ? _formatInhaltPdfBytes : undefined),
  _xmlElementSchreiben: (typeof _xmlElementSchreiben === 'function' ? _xmlElementSchreiben : undefined),
  _credentialOhneClaims: (typeof _credentialOhneClaims === 'function' ? _credentialOhneClaims : undefined),
  // Format-Import (Import-Welle 1) — Spiegelbild der Export-Schicht
  IMPORT_FORMAT_BY_ID, importFormateFuerSektor,
  // Der Erkenner nach dem Typ des Nachweises, seit dem 23.12.2026 eine Angabe des Moduls.
  _sdJwtVctErkenner: (typeof _sdJwtVctErkenner === 'function' ? _sdJwtVctErkenner
    : (vct) => FORMAT_BAUSTEINE['json-form.erkennen@1']({ leser: 'claims', alle: [{ feld: 'vct', gleich: [vct] }] })),
  // Kern raus, Klasse 5 (19.12.2026): Formate aus Modulen — Steckplätze, Mechanik und das Verworfene; typeof-Wächter für ältere Kerne.
  AB_WERK_FORMAT_EINTRAEGE: (typeof AB_WERK_FORMAT_EINTRAEGE !== 'undefined' ? AB_WERK_FORMAT_EINTRAEGE : undefined),
  AB_WERK_FORMAT_ZUORDNUNGEN: (typeof AB_WERK_FORMAT_ZUORDNUNGEN !== 'undefined' ? AB_WERK_FORMAT_ZUORDNUNGEN : undefined),
  // The code of the formats lives in formats/ (U2-ADR-146, addendum 2026-12-23); typeof for older kernels
  FORMAT_KERNEL: (typeof FORMAT_KERNEL !== 'undefined' ? FORMAT_KERNEL : undefined),
  FORMAT_INPUTS: (typeof FORMAT_INPUTS !== 'undefined' ? FORMAT_INPUTS : undefined),
  FORMAT_FUNCTIONS: (typeof FORMAT_FUNCTIONS !== 'undefined' ? FORMAT_FUNCTIONS : undefined),
  FORMAT_AREAS: (typeof FORMAT_AREAS !== 'undefined' ? FORMAT_AREAS : undefined),
  FORMAT_CALLS: (typeof FORMAT_CALLS !== 'undefined' ? FORMAT_CALLS : undefined),
  _formatChipsEinlesen: (typeof _formatChipsEinlesen === 'function' ? _formatChipsEinlesen : undefined),
  _formatFunction: (typeof _formatFunction === 'function' ? _formatFunction : undefined),
  _formatFunctionIf: (typeof _formatFunctionIf === 'function' ? _formatFunctionIf : undefined),
  _formatMechanic: (typeof _formatMechanic === 'function' ? _formatMechanic : undefined),
  FORMAT_MECHANIK: (typeof FORMAT_MECHANIK !== 'undefined' ? FORMAT_MECHANIK : undefined),
  formatKennungenAbWerk: (typeof formatKennungenAbWerk === 'function' ? formatKennungenAbWerk : undefined),
  FORMAT_MODUL_VERWORFEN: (typeof FORMAT_MODUL_VERWORFEN !== 'undefined' ? FORMAT_MODUL_VERWORFEN : undefined),
  // PID-BIRTHPLACE-STRUKTUR (05.11.2026): Rückweg des Geburtsorts; typeof für ältere Kerne
  geburtsortAusPid: (typeof geburtsortAusPid === 'function' ? geburtsortAusPid : (v) => formatZuordnung('vc-identitaet').find((m) => m.ziel === 'place_of_birth').rueck(v)),
  importPlan, planOhneUebernahme, importAnwenden, flowEinlesen, flowEinlesenZentral, flowImportDatei, flowImportVorschau,
  importVerwaisteEintraege, importZeileBereinigt,
  // Umbau U-6 (16.11.2026): Einlesen als Seite; typeof für ältere Kerne
  oeffneEinlesen: (typeof oeffneEinlesen === 'function' ? oeffneEinlesen : undefined),
  renderEinlesen: (typeof renderEinlesen === 'function' ? renderEinlesen : undefined),
  einlesenErkanntZeileHTML: (typeof einlesenErkanntZeileHTML === 'function' ? einlesenErkanntZeileHTML : undefined),
  einleseStelleAusQuelle: (typeof einleseStelleAusQuelle === 'function' ? einleseStelleAusQuelle : undefined),
  // Umbau U-3 (17.11.2026): die Übersicht nach dem Desktop-Dummy.
  _uebersichtHTML: (typeof _uebersichtHTML === 'function' ? _uebersichtHTML : undefined),
  _tileShortLine: (typeof _tileShortLine === 'function' ? _tileShortLine : undefined),
  cardState: (typeof cardState === 'function' ? cardState : undefined),
  _tileContactLines: (typeof _tileContactLines === 'function' ? _tileContactLines : undefined),
  _meldungenBeimSeitenwechsel: (typeof _meldungenBeimSeitenwechsel === 'function' ? _meldungenBeimSeitenwechsel : undefined),
  _posteingangHinweisZeigen: (typeof _posteingangHinweisZeigen === 'function' ? _posteingangHinweisZeigen : undefined),
  _anlaesseFuerLeiste: (typeof _anlaesseFuerLeiste === 'function' ? _anlaesseFuerLeiste : undefined),
  uebersichtOffeneAnfragen: (typeof uebersichtOffeneAnfragen === 'function' ? uebersichtOffeneAnfragen : undefined),
  uebersichtZuletztGeaendert: (typeof uebersichtZuletztGeaendert === 'function' ? uebersichtZuletztGeaendert : undefined),
  uebersichtZeitpunkt: (typeof uebersichtZeitpunkt === 'function' ? uebersichtZeitpunkt : undefined),
  uebersichtHerkunft: (typeof uebersichtHerkunft === 'function' ? uebersichtHerkunft : undefined),
  _uebersichtKuerzel: (typeof _uebersichtKuerzel === 'function' ? _uebersichtKuerzel : undefined),
  importAutoDatei: (typeof importAutoDatei === 'function' ? importAutoDatei : undefined),
  renderSubDepotKonzept, oeffneSubKonzept, subKonzeptGrafikSVG, uiPicture: (typeof uiPicture !== 'undefined' ? uiPicture : undefined), _blattDruckMarkerHTML: (typeof _blattDruckMarkerHTML !== 'undefined' ? _blattDruckMarkerHTML : undefined),
  // Sicherheit Block C (Ebene 3a) — eingehende Provider-Zertifikat-Verifikation
  importPlanGeprueft, _planAusRoh,
  importUngueltigNachricht: (typeof importUngueltigNachricht === 'function' ? importUngueltigNachricht : undefined),
  // 1E Basistemplate-Signatur (U2-ADR-040)
  verifiziereTemplateKette, basisVorlagenVerifizieren, _basisVorlageSichtbar, _gepruefteBasisVorlagen,
  _verifiziereTemplateSignatur, STANDARD_VORLAGEN_CERTS, _basisCertFuer: (typeof _basisCertFuer === 'function' ? _basisCertFuer : undefined),
  _modulPruefstufeAusZertifikat: (typeof _modulPruefstufeAusZertifikat === 'function' ? _modulPruefstufeAusZertifikat : undefined),
  _kanonischJSON, _basisInhalt, _basisInhaltMatcht, STANDARD_VORLAGEN,
  // U2-ADR-505 — die Dokumente materialisieren sich aus einem eigenen Ab-Werk-Slot (Muster AB_WERK_RECHTSRAUM_DE/U2-ADR-382),
  // nicht mehr aus BUERGERMODUL_BUENDEL.dokumente. typeof-Waechter: historische Kerne vor diesem Zug kennen den Namen nicht.
  // (Der Slot AB_WERK_BASISTEMPLATE_DE ist mit dem Nachtrag vom 29.10.2026 entfallen.)
  AB_WERK_DOKUMENTE: (typeof AB_WERK_DOKUMENTE !== 'undefined' ? AB_WERK_DOKUMENTE : undefined),
  documentTextsAbWerk: (typeof _documentTextsAbWerk === 'function' ? _documentTextsAbWerk : undefined),
  _rechtsraumBauplanLesen: (typeof _rechtsraumBauplanLesen !== 'undefined' ? _rechtsraumBauplanLesen : undefined),
  AB_WERK_RECHTSRAUM_KATALOG_QUELLE: (typeof AB_WERK_RECHTSRAUM_KATALOG_QUELLE !== 'undefined' ? AB_WERK_RECHTSRAUM_KATALOG_QUELLE : undefined),
  // U2-ADR-121 — Rechtsraum-Katalog über die Instrument-Typen + geschützter Zugriff (Posten 7)
  // typeof-Wächter (U2-ADR-382-Nachtrag, wie beim benachbarten _rechtsraumVorschlagswert-Export
  // unten): historische Kerne vor der Umbenennung (RECHTSRAUM_KATALOG → AB_WERK_RECHTSRAUM_DE)
  // kennen diesen Namen nicht — eine nackte Referenz würfe dort ReferenceError statt den
  // Vergleich zu Ende zu führen (tests/wizard-optionen-aus-materialisieren-u2-adr-341.test.js
  // lädt genau so einen historischen Kern).
  AB_WERK_RECHTSRAUM_DE: (typeof AB_WERK_RECHTSRAUM_DE !== 'undefined' ? AB_WERK_RECHTSRAUM_DE : undefined),
  _rechtsraumKatalogLesen,
  // U2-ADR-477 — die Normalform des Registry-Schlüssels (String oder Liste); typeof-Wächter für historische Kerne
  rechtsraumKennung: (typeof rechtsraumKennung === 'function' ? rechtsraumKennung : undefined),
  rechtsraumCodeNormalisieren: (typeof rechtsraumCodeNormalisieren === 'function' ? rechtsraumCodeNormalisieren : undefined),
  // U2-ADR-254 — Vorschlagswert aus angedockten Rechtsraum-Modulen (ADR-121 Punkt 2)
  // typeof-Wächter: tests/docx-streichung-gegenprobe.test.js lädt einen historischen Kern
  // (3df1b23, vor diesem Zusatz) mit demselben EXPORT_HOOK — eine nackte Referenz würfe dort
  // ReferenceError statt den Vergleich zu Ende zu führen.
  _rechtsraumVorschlagswert: (typeof _rechtsraumVorschlagswert === 'function' ? _rechtsraumVorschlagswert : undefined),
  // R1 „Rechtsraum als Modul im Kern“ (09.10.2026)
  _rechtsraumCodeAbWerk: (typeof _rechtsraumCodeAbWerk === 'function' ? _rechtsraumCodeAbWerk : undefined),
  _rechtsraumDerZusammenstellung: (typeof _rechtsraumDerZusammenstellung === 'function' ? _rechtsraumDerZusammenstellung : undefined),
  _rechtsraumModulDerZusammenstellung: (typeof _rechtsraumModulDerZusammenstellung === 'function' ? _rechtsraumModulDerZusammenstellung : undefined),
  _rechtsraumKatalogDerZusammenstellung: (typeof _rechtsraumKatalogDerZusammenstellung === 'function' ? _rechtsraumKatalogDerZusammenstellung : undefined),
  _formatRechtsraumPasst: (typeof _formatRechtsraumPasst === 'function' ? _formatRechtsraumPasst : undefined),
  _dokFussRechtsraum: (typeof _dokFussRechtsraum === 'function' ? _dokFussRechtsraum : undefined),
  // DEUTSCHES-RECHT-UNSICHTBAR (17.10.2026): der Satz am Anlege-Ort
  _rechtsraumAnlegeHinweis: (typeof _rechtsraumAnlegeHinweis === 'function' ? _rechtsraumAnlegeHinweis : undefined),
  // Rechtsraum ohne Sprachfelder (03.12.2026): Texte eines Rechtsraums im Textsatz, als Ergänzung des Sprachfachs.
  _rechtsraumTexteErgaenzen: (typeof _rechtsraumTexteErgaenzen === 'function' ? _rechtsraumTexteErgaenzen : undefined),
  _rechtsraumTextLesen: (typeof _rechtsraumTextLesen === 'function' ? _rechtsraumTextLesen : undefined),
  _rechtsraumTextsatzGrund: (typeof _rechtsraumTextsatzGrund === 'function' ? _rechtsraumTextsatzGrund : undefined),
  AB_WERK_RECHTSRAUM_TEXTSATZ: (typeof AB_WERK_RECHTSRAUM_TEXTSATZ !== 'undefined' ? AB_WERK_RECHTSRAUM_TEXTSATZ : undefined),
  // Zutatenliste im Depot (09.12.2026, Spezifikation 9.8 bis 9.11).
  AB_WERK_ZUTATENLISTE: (typeof AB_WERK_ZUTATENLISTE !== 'undefined' ? AB_WERK_ZUTATENLISTE : undefined),
  zutatenlisteGeprueft: (typeof zutatenlisteGeprueft === 'function' ? zutatenlisteGeprueft : undefined),
  // U2-ADR-121 Posten 8 (Zug 6) — Rechtsraum-Modul-Payload-Vertrag
  validateRechtsraumModul, _rechtsraumModulUebersetzen, _rechtsraumModulEinbetten,
  _rechtsraumModuleAusDepotAnmelden, _rechtsraumTypBekannt,
  _RECHTSRAUM_TYPEN: (typeof _RECHTSRAUM_TYPEN !== 'undefined' ? _RECHTSRAUM_TYPEN : undefined),
  getRechtsraumModulRegistry: () => _RECHTSRAUM_MODUL_REGISTRY,
  // U2-ADR-401 (11.09.2026) — Widersprüche aus dem letzten _rechtsraumModuleAusDepotAnmelden-Lauf
  getRechtsraumKonflikte: () => (typeof _letzteRechtsraumKonflikte !== 'undefined' ? _letzteRechtsraumKonflikte : undefined),
  // U2-ADR-382 — Ab-Werk-Saat für Rechtsraum DE (Besitz-Zug, wie U2-ADR-367 für Sprache)
  _rechtsraumAbWerkRegistrySeed: (typeof _rechtsraumAbWerkRegistrySeed === 'function' ? _rechtsraumAbWerkRegistrySeed : undefined),
  _rechtsraumKatalogAlsModul: (typeof _rechtsraumKatalogAlsModul === 'function' ? _rechtsraumKatalogAlsModul : undefined),
  // U2-ADR-285 — Gerüst-eigener Ladeweg für "DE" (1E-Basistemplate-Form, Test-Schlüssel-bewiesen)
  _rechtsraumGeruestModulLaden: (typeof _rechtsraumGeruestModulLaden === 'function' ? _rechtsraumGeruestModulLaden : undefined),
  getRechtsraumGeruestRegistry: (typeof _RECHTSRAUM_GERUEST_REGISTRY !== 'undefined' ? () => _RECHTSRAUM_GERUEST_REGISTRY : undefined),
  _RECHTSRAUM_GERUEST_MODUL_CERTS: (typeof _RECHTSRAUM_GERUEST_MODUL_CERTS !== 'undefined' ? _RECHTSRAUM_GERUEST_MODUL_CERTS : undefined),
  // Auftrag „Rechtsraum DE als Modul" (07.09.2026) — Boot-Verdrahtung von Weg A
  _rechtsraumGeruestModulBooten: (typeof _rechtsraumGeruestModulBooten === 'function' ? _rechtsraumGeruestModulBooten : undefined),
  _RECHTSRAUM_GERUEST_MODUL_JWS: (typeof _RECHTSRAUM_GERUEST_MODUL_JWS !== 'undefined' ? _RECHTSRAUM_GERUEST_MODUL_JWS : undefined),
  // 1F Cert-Trennung (U2-ADR-038-Nachtrag/U2-ADR-040): Widerruf + Schonfrist + Ablauf-Vorwarnung
  _jwkThumbprint, WIDERRUFS_LISTE, _veralteteBasisVorlagen, _basisAblaufFaellig, _basisAblaufFruehWert,
  // 1B Bürger-App-Import-UI — Bundle-Aufteilung
  _importEingabeAufteilen,
  // 1C Multi-Typ-Validator (Empfänger, additiv)
  validateTemplate,
  // U2-ADR-514 — Lizenz der Vorlage (typeof-abgesichert: ein älterer Kern im Vergleichslauf kennt sie nicht)
  VORLAGEN_LIZENZEN: (typeof VORLAGEN_LIZENZEN !== 'undefined' ? VORLAGEN_LIZENZEN : undefined),
  vorlageLizenzAngabe: (typeof vorlageLizenzAngabe === 'function' ? vorlageLizenzAngabe : undefined),
  // U2-ADR-037 Stufe 2 — Vokabular-Übersetzer + Namensraum-Schutz
  _templateFelderUebersetzen, _templateFeldZuModell, _tplFeldId, _codeSystemId, _TEMPLATE_FELDID_PRAEFIX,
  // U2-ADR-290 — die Feld-/Assistenten-Rollenlisten. Die Proben halten sie gegen die
  // Modul-Erlaubnis; ohne Export waere die Ratsche blind statt rot.
  TEXTSATZ_ARTEN_FELD: (typeof TEXTSATZ_ARTEN_FELD !== 'undefined' ? TEXTSATZ_ARTEN_FELD : undefined),
  TEXTSATZ_ARTEN_ASSISTENT: (typeof TEXTSATZ_ARTEN_ASSISTENT !== 'undefined' ? TEXTSATZ_ARTEN_ASSISTENT : undefined),
  // U2-ADR-282 — die Erste-Partei-Zone. typeof-abgesichert wie die Nachbarn: ein Kern ohne
  // sie (aeltere Fassung im Vergleichslauf) soll nicht am Export scheitern.
  erstePartieFeldDefsPruefen: (typeof erstePartieFeldDefsPruefen !== 'undefined' ? erstePartieFeldDefsPruefen : undefined),
  // U2-ADR-303 — der Aufrufer auf die Erste-Partei-Zone. typeof-abgesichert wie die
  // Nachbarn: ein aelterer Kern im Vergleichslauf soll nicht am Export scheitern.
  buergermodulBuendelAnwenden: (typeof buergermodulBuendelAnwenden !== 'undefined' ? buergermodulBuendelAnwenden : undefined),
  // U2-ADR-307 — die Rechtsraum-Ueberlagerung fuer Feld-Fristen.
  rechtsraumFristUeberlagerungSetzen: (typeof rechtsraumFristUeberlagerungSetzen !== 'undefined' ? rechtsraumFristUeberlagerungSetzen : undefined),
  _rechtsraumUeberlagerungModul: (typeof _rechtsraumUeberlagerungModul === 'function' ? _rechtsraumUeberlagerungModul : undefined),
  _rechtsraumFristRegel: (typeof _rechtsraumFristRegel !== 'undefined' ? _rechtsraumFristRegel : undefined),
  // U2-ADR-314 — der Spiegel fuer den Gueltigkeits-Vorschlag, aus demselben Slot.
  _rechtsraumGueltigkeitVorschlag: (typeof _rechtsraumGueltigkeitVorschlag !== 'undefined' ? _rechtsraumGueltigkeitVorschlag : undefined),
  feldGueltigkeitVorschlagPruefen: (typeof feldGueltigkeitVorschlagPruefen !== 'undefined' ? feldGueltigkeitVorschlagPruefen : undefined),
  feldGueltigkeitVorschlag: (typeof feldGueltigkeitVorschlag !== 'undefined' ? feldGueltigkeitVorschlag : undefined),
  _fristHinweisFuerFeld: (typeof _fristHinweisFuerFeld !== 'undefined' ? _fristHinweisFuerFeld : undefined),
  feldFristRegelPruefen: (typeof feldFristRegelPruefen !== 'undefined' ? feldFristRegelPruefen : undefined),
  _buendelBereichZuFeldDefs: (typeof _buendelBereichZuFeldDefs !== 'undefined' ? _buendelBereichZuFeldDefs : undefined),
  BUERGERMODUL_BUENDEL: (typeof BUERGERMODUL_BUENDEL !== 'undefined' ? BUERGERMODUL_BUENDEL : undefined),
  // Fuer die rote Gegenprobe: der Depot-Ladeweg und sein Verwerfungs-Protokoll.
  _bereichsModuleAusDepotAnmelden: (typeof _bereichsModuleAusDepotAnmelden !== 'undefined' ? _bereichsModuleAusDepotAnmelden : undefined),
  _textGetterAnhaengen: (typeof _textGetterAnhaengen !== 'undefined' ? _textGetterAnhaengen : undefined),
  BEREICHS_MODUL_VERWORFEN: (typeof BEREICHS_MODUL_VERWORFEN !== 'undefined' ? BEREICHS_MODUL_VERWORFEN : undefined),
  _BUERGERMODUL_BUENDEL_BERICHT: (typeof _BUERGERMODUL_BUENDEL_BERICHT !== 'undefined' ? _BUERGERMODUL_BUENDEL_BERICHT : undefined),
  // ADR-292 (05.09.2026) — der Ladeweg auf der Zone. typeof-Guard: historische Kern-Staende kennen
  // die neuen Namen nicht.
  buergermodulSektorErsetzen: (typeof buergermodulSektorErsetzen !== 'undefined' ? buergermodulSektorErsetzen : undefined),
  _textsatzAufSektorenAnwenden: (typeof _textsatzAufSektorenAnwenden !== 'undefined' ? _textsatzAufSektorenAnwenden : undefined),
  _erstePartieErlaubteIdsFuerSektor: (typeof _erstePartieErlaubteIdsFuerSektor !== 'undefined' ? _erstePartieErlaubteIdsFuerSektor : undefined),
  // Nachtrag 05.09.2026 (SEKTOREN ab Werk, der Betriebszustand-vs-Tippfehler-Unterschied) —
  // exportiert, damit eine Probe die Grenze direkt gegen die Funktion prüfen kann.
  _katalogOptionen: (typeof _katalogOptionen !== 'undefined' ? _katalogOptionen : undefined),
  // Nachtrag 05.09.2026 (U2-ADR-292, „an Ort und Stelle angleichen") — exportiert, damit ein
  // Spiegel-Ladeweg auf einer anderen Achse (Wizard-Schritte, Situationen) dieselbe Mechanik
  // AUFRUFT statt sie wortgleich zu duplizieren.
  _feldObjektAngleichen: (typeof _feldObjektAngleichen !== 'undefined' ? _feldObjektAngleichen : undefined),
  _optionenArrayAngleichen: (typeof _optionenArrayAngleichen !== 'undefined' ? _optionenArrayAngleichen : undefined),
  // U2-ADR-308 — dasselbe fuer Situationen, wörtlicher Spiegel.
  buergermodulSituationErsetzen: (typeof buergermodulSituationErsetzen !== 'undefined' ? buergermodulSituationErsetzen : undefined),
  _erstePartieErlaubteIdsFuerSituation: (typeof _erstePartieErlaubteIdsFuerSituation !== 'undefined' ? _erstePartieErlaubteIdsFuerSituation : undefined),
  erstePartieBloeckeEintraegePruefen: (typeof erstePartieBloeckeEintraegePruefen !== 'undefined' ? erstePartieBloeckeEintraegePruefen : undefined),
  // U2-ADR-306 — dasselbe fuer Assistenten (WIZARDS), wörtlicher Spiegel.
  buergermodulWizardErsetzen: (typeof buergermodulWizardErsetzen !== 'undefined' ? buergermodulWizardErsetzen : undefined),
  _erstePartieErlaubteIdsFuerWizard: (typeof _erstePartieErlaubteIdsFuerWizard !== 'undefined' ? _erstePartieErlaubteIdsFuerWizard : undefined),
  erstePartieWizardSchritteDefsPruefen: (typeof erstePartieWizardSchritteDefsPruefen !== 'undefined' ? erstePartieWizardSchritteDefsPruefen : undefined),
  // Nachtrag 23.08.2026 — Zug 2, Drittens: generischer Unbekannt-Schlüssel-Check
  _TEMPLATE_FELD_BEKANNTE_SCHLUESSEL: (typeof _TEMPLATE_FELD_BEKANNTE_SCHLUESSEL !== 'undefined' ? _TEMPLATE_FELD_BEKANNTE_SCHLUESSEL : undefined),
  _TEMPLATE_UNTERFELD_BEKANNTE_SCHLUESSEL: (typeof _TEMPLATE_UNTERFELD_BEKANNTE_SCHLUESSEL !== 'undefined' ? _TEMPLATE_UNTERFELD_BEKANNTE_SCHLUESSEL : undefined),
  // Typ-Listen, die der Generator spiegelt (tests/generator-typlisten-gegen-kern.test.js)
  _TEMPLATE_ENTITAET_BEKANNT: (typeof _TEMPLATE_ENTITAET_BEKANNT !== 'undefined' ? _TEMPLATE_ENTITAET_BEKANNT : undefined),
  _bereichNurNamen: (typeof _bereichNurNamen !== 'undefined' ? _bereichNurNamen : undefined),
  _tplCodeListeId, _templateCodeListenUebersetzen, _codeListenAusDepotAnmelden,   // U2-ADR-051 (Template-Code-Listen)
  // U2-ADR-037 Stufe 3 — Render der eingewanderten Template-Felder
  _templateAbschnitte, templateAbschnitteHTML, _templateDefAlsFeld, _TEMPLATE_RENDER_TYPEN, _templateAbschnittSlug,
  // A5 (20.08.2026): die gefuehrten Terminologie-URIs als Quelle der erzeugten Torwaechter-Region.
  _GEFUEHRTE_TERMINOLOGIE_URIS, validateTemplate, _TEMPLATE_FELDTYPEN,
  _feldDef, _wertAusText, _ausMappingZurueck,
  // C7: parseICS/_icsFelder/_icsDatumZuIso entfallen — ICS-Import entfernt (reiner Export)
  // Schreiben und Lesen der drei Nachweise steht seit dem 23.12.2026 in ihren Format-Modulen; ein älterer Kern hat dafür eigene Funktionen.
  _sdJwtIdentitaetFelder: (typeof _sdJwtIdentitaetFelder === 'function' ? _sdJwtIdentitaetFelder : (parsed) => IMPORT_FORMAT_BY_ID['sd-jwt-vc-identitaet'].parse(JSON.stringify(parsed)).felder),
  _sdJwtFinanzenFelder: (typeof _sdJwtFinanzenFelder === 'function' ? _sdJwtFinanzenFelder : (parsed) => IMPORT_FORMAT_BY_ID['sd-jwt-vc-finanzen'].parse(JSON.stringify(parsed)).felder),
  _sdJwtSozialversicherungFelder: (typeof _sdJwtSozialversicherungFelder === 'function' ? _sdJwtSozialversicherungFelder : (parsed) => IMPORT_FORMAT_BY_ID['sd-jwt-vc-sozialversicherung'].parse(JSON.stringify(parsed)).felder),
  // The fields of a patient summary. Since formats/fhir-reader.js the reader takes the file as text and returns one proposal; an older kernel has a
  // function of its own that takes the bundle and fills two lists.
  _fhirIpsFelder: (typeof _fhirIpsFelder === 'function' ? _fhirIpsFelder : (bundle, verworfen, listen) => {
    const found = IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(bundle));
    if (!found) throw new Error('fhir-ips: not readable');
    if (Array.isArray(verworfen)) verworfen.push(...found.verworfeneFelder);
    if (Array.isArray(listen)) listen.push(...found.listen);
    return found.felder;
  }),
  FHIR_GESCHLECHT_AMTLICH: (typeof FHIR_GESCHLECHT_AMTLICH !== 'undefined' ? FHIR_GESCHLECHT_AMTLICH : undefined),
  _vollDepotParsen, _vollDepotFelder,
  // Format-Import (Import-Welle 2) — externe EINLESE-Standards (nurImport)
  parseXML, _xmlLocalName, _xmlDecode, _xKind, _xKinder, _xText, _xTief, _xmlDatumIso,
  // Read and write a file by the format module, as the app does.
  readFormat: (id, text) => importFormatFuerId(id).parse(text),
  buildFormat: (id, opt) => formatListe('export').find((f) => f.id === id).baue(opt),
  _jsonParse,
  // Format-Import (Import-Welle 3) — b16-Migration (Bestandsnutzer der alten Beta-App)
  // The parts of migrations/earlier-app.js; earlier states of the kernel hold them themselves (typeof, see below).
  ...(typeof EARLIER_APP_FUNCTIONS !== 'undefined' ? {
    parseVivodepotBeta: EARLIER_APP_FUNCTIONS.read, _b16Felder: EARLIER_APP_FUNCTIONS.plan, _b16ListeEintrag: EARLIER_APP_FUNCTIONS.listEntry,
    _b16Wert: EARLIER_APP_FUNCTIONS.value, _b16HatMerkmal: EARLIER_APP_FUNCTIONS.hasMark, B16_ERKANNTE_SCHLUESSEL: EARLIER_APP_FUNCTIONS.recognisedKeys,
    B16_IGNORE: new Set(EARLIER_APP_FUNCTIONS.ignoredKeys), _b16InstrumentZeilen: (d, used, rest) => EARLIER_APP_FUNCTIONS.instrumentRows(d, used, rest, instrumentTypeField()),
  } : { parseVivodepotBeta, _b16Felder, _b16ListeEintrag, _b16Wert, _b16HatMerkmal, B16_ERKANNTE_SCHLUESSEL, B16_IGNORE, _b16InstrumentZeilen }),
  // Etappe 2b (Schnitt Glied 2) — typeof-Wache wie bei _MODUL_SPRACHE_FORM oben: ältere Kern-
  // Fassungen (historische Vergleichsläufe, z. B. tests/docx-streichung-gegenprobe.test.js)
  // kennen die Kennung noch nicht, ein nackter Bezeichner würfe dort einen ReferenceError.
  _b16ZielExistiert: (typeof _b16ZielExistiert !== 'undefined') ? _b16ZielExistiert : undefined,
  B16_FELDER: (typeof B16_FELDER !== 'undefined' ? B16_FELDER : undefined), B16_SCHRITTE: (typeof B16_SCHRITTE !== 'undefined' ? B16_SCHRITTE : undefined), B16_INSTRUMENT_IMPORT,
  importFormatErkennen, flowImportAuto,
  _einlesenUeberEintrag: (typeof _einlesenUeberEintrag === 'function') ? _einlesenUeberEintrag : undefined,
  fragenAntwortenAbgleich: (typeof fragenAntwortenAbgleich === 'function') ? fragenAntwortenAbgleich : undefined,
  importAbweichungZeile: (typeof importAbweichungZeile === 'function') ? importAbweichungZeile : undefined,
  // QR (Teil 3.3, U2-ADR-077: QR = Kontakte-vCard, kein Gesundheitsdatum)
  CARD_FIELDS: (typeof CARD_FIELDS !== 'undefined' ? CARD_FIELDS : undefined), cardModel: (typeof cardModel !== 'undefined' ? cardModel : (typeof notfallKernModell !== 'undefined' ? notfallKernModell : undefined)), cardContactsQrText: (typeof cardContactsQrText !== 'undefined' ? cardContactsQrText : undefined), flowCardQr: (typeof flowCardQr !== 'undefined' ? flowCardQr : undefined), notfallIpsBundle: (typeof notfallIpsBundle === 'function' ? notfallIpsBundle : (now) => _formatFunction('fhir-ips.emergency')(now)),
  cardRecord: (typeof cardRecord === 'function' ? cardRecord : undefined),
  flowCardHandOut: (typeof flowCardHandOut === 'function' ? flowCardHandOut : undefined),
  cardContacts: (typeof cardContacts === 'function' ? cardContacts : undefined),
  cardContactsFile: (typeof cardContactsFile === 'function' ? cardContactsFile : undefined),
  // U-7 (Schema 101): typeof-abgesichert, ältere Kerne kennen die Namen nicht.
  CARD_SWITCHES: (typeof CARD_SWITCHES !== 'undefined' ? CARD_SWITCHES : undefined),
  CARD_DEFAULT: (typeof CARD_DEFAULT !== 'undefined' ? CARD_DEFAULT : undefined),
  cardChoice: (typeof cardChoice !== 'undefined' ? cardChoice : undefined),
  cardFieldChosen: (typeof cardFieldChosen !== 'undefined' ? cardFieldChosen : undefined),
  switchCardField: (typeof switchCardField !== 'undefined' ? switchCardField : undefined),
  // Notfall-Dreiklang (Teil 4) — U2-ADR-078: passwortloser Stufe-1-Cache entfernt
  // (notfallCacheBauen/notfallCacheAusUmschlag/flowNotfallAusDatei/scannedCard sind weg).
  renderQuickView: (typeof renderQuickView !== 'undefined' ? renderQuickView : undefined),
  // Nummer zum Antippen der Notfall-Sicht (08.11.2026); typeof-abgesichert für ältere Kerne.
  phoneHref: (typeof phoneHref === 'function' ? phoneHref : undefined),
  quickPersonHTML: (typeof quickPersonHTML === 'function' ? quickPersonHTML : undefined),
  cardMeta: (typeof cardMeta !== 'undefined' ? cardMeta : undefined), flowCardPdf: (typeof flowCardPdf !== 'undefined' ? flowCardPdf : undefined), ...(typeof drawCardSheet === 'function' ? { drawCardSheet } : {}),
  // Aktive Inhalte in einer Ausgabe (16.10.2026, AUSGABE-AKTIVE-INHALTE-UNGEPRUEFT); typeof-abgesichert für ältere Kerne.
  ausgabeInhaltPruefen: (typeof ausgabeInhaltPruefen === 'function' ? ausgabeInhaltPruefen : undefined),
  pdfBlobGeprueft: (typeof pdfBlobGeprueft === 'function' ? pdfBlobGeprueft : undefined),
  pdfAusgabeBlob: (typeof pdfAusgabeBlob === 'function' ? pdfAusgabeBlob : undefined),
  pdfAusgabeVorgang: (typeof pdfAusgabeVorgang === 'function' ? pdfAusgabeVorgang : undefined),
  mappeAktiveInhalte: (typeof mappeAktiveInhalte === 'function' ? mappeAktiveInhalte : undefined),
  mappeAktivBestaetigen: (typeof mappeAktivBestaetigen === 'function' ? mappeAktivBestaetigen : undefined),
  // Format-Profile (Teil 3.5)
  baueAusMapping,
  sdJwtVcIdentitaet: (typeof sdJwtVcIdentitaet === 'function' ? sdJwtVcIdentitaet : (opt) => EXPORT_FORMAT_BY_ID['sd-jwt-vc-identitaet'].baue(opt)),
  // Weitere Format-Exporte (Welle 1+2)
  sdJwtVcFinanzen: (typeof sdJwtVcFinanzen === 'function' ? sdJwtVcFinanzen : (opt) => EXPORT_FORMAT_BY_ID['sd-jwt-vc-finanzen'].baue(opt)),
  sdJwtVcSozialversicherung: (typeof sdJwtVcSozialversicherung === 'function' ? sdJwtVcSozialversicherung : (opt) => EXPORT_FORMAT_BY_ID['sd-jwt-vc-sozialversicherung'].baue(opt)),
  // The two contact exports, over the name that their format modules use; an older kernel has them as functions of its own.
  vcardIdentitaet: (typeof vcardIdentitaet === 'function' ? vcardIdentitaet : FORMAT_MECHANIK['vcard-identitaet.baue@1'].bind({ sektor: 'identity' })),
  vcardMenschen: (typeof vcardMenschen === 'function' ? vcardMenschen : FORMAT_MECHANIK['vcard-menschen.baue@1'].bind({ sektor: 'people' })),
  /* flowDocxExport ist am 21.08.2026 entfallen (Entscheidung 'Drei Zwecke, drei Ausgabewege').
     docxBereichModell bleibt: es ist das Datenmodell und der einzige Ort, an dem die
     Verweis-Anreicherung ueber einen GANZEN Bereich laeuft. */
  docxBereichModell,
  verweisExportFelder, VERWEIS_ZWECKE: (typeof VERWEIS_ZWECKE !== 'undefined' ? VERWEIS_ZWECKE : undefined),
  _verweisExportZeile, _verweisListenEintragZusammenfassung,
  feldEingetragen, feldValidieren, feldWertHTML, feldInputHTML, feldZeileHTML, feldSichtbar,
  // Statuskarten (26.08.2026, Task B.1) — Cluster-Tabelle + Render-Baustein für überladene Sektionen.
  // typeof-abgesichert (s. Kommentar bei fassungenVergleichen oben): ein historischer Kern-Stand vor
  // diesem Bau (docx-streichung-gegenprobe.test.js lädt einen alten Commit) kennt sie nicht.
  SEKTION_STATUSKARTEN_CLUSTER: (typeof SEKTION_STATUSKARTEN_CLUSTER !== 'undefined' ? SEKTION_STATUSKARTEN_CLUSTER : undefined),
  // Kern raus, Klasse 4 (19.12.2026): Inhalte aus Modulen — Steckplatz, Mechanik und das Verworfene; typeof-Wächter für ältere Kerne.
  EVENT_NOTICES: (typeof EVENT_NOTICES !== 'undefined' ? EVENT_NOTICES : undefined),
  AB_WERK_INHALT_QUELLEN: (typeof AB_WERK_INHALT_QUELLEN !== 'undefined' ? AB_WERK_INHALT_QUELLEN : undefined),
  INHALT_MECHANIK: (typeof INHALT_MECHANIK !== 'undefined' ? INHALT_MECHANIK : undefined),
  INHALT_MODUL_VERWORFEN: (typeof INHALT_MODUL_VERWORFEN !== 'undefined' ? INHALT_MODUL_VERWORFEN : undefined),
  _sektionKartenListe: (typeof _sektionKartenListe === 'function' ? _sektionKartenListe : undefined),
  feldgruppenKarteHTML: (typeof feldgruppenKarteHTML !== 'undefined' ? feldgruppenKarteHTML : undefined),
  feldgruppenStatusText: (typeof feldgruppenStatusText !== 'undefined' ? feldgruppenStatusText : undefined),
  // Bereichsgerüst v2: der gemeinsame Renderer (typeof, weil ältere Kerne ihn nicht tragen)
  BEREICH_GERUEST: (typeof BEREICH_GERUEST !== 'undefined' ? BEREICH_GERUEST : undefined),
  bereichGeruestFuer: (typeof bereichGeruestFuer !== 'undefined' ? bereichGeruestFuer : undefined),
  bereichGeruestHTML: (typeof bereichGeruestHTML !== 'undefined' ? bereichGeruestHTML : undefined),
  geruestDeklarationPruefen: (typeof geruestDeklarationPruefen !== 'undefined' ? geruestDeklarationPruefen : undefined),
  // A363 (19.08.2026) — der Paritäts-Wächter prüft den Grund seiner eigenen Freistellung
  KEINE_ANGABE_FELDER: (typeof KEINE_ANGABE_FELDER !== 'undefined' ? KEINE_ANGABE_FELDER : undefined),
  // A358 (19.08.2026) — der Meldeweg für katalogfremde Felder (U2-ADR-150, Kern-Seite)
  katalogFremdeFelder, katalogFremdSatz, KATALOG_FREMD_NENNUNGEN_MAX, sektorHatDaten,
  _zeileHTML, _zeilenPfeileHTML,   // K1 (Auftrag K1/K2/K6, 09.08.2026)
  _datumPlausibel, DATUM_JAHR_MIN_GEBURT, DATUM_JAHR_MIN_WEIT, _datumHeuteIso, _datumJahrMaxZukunft,
  _ibanPlausibel, IBAN_LAENGE,
  ereignisGeburtMarkieren,
  _datumDeutsch, _datumEingabePlausibel, _wertTextMenschlich,
  _feldEingabePlausibel, _feldWertNormalisiert,   // F7 Zug1 (Auftrag F7/K7, 09.08.2026)
  listenEintragZusammenfassung, listenEintragInputsHTML, liesEintragAusDOM, liesEintragAusWerten,
  listenEintragHinzufuegen, listenEintragAktualisieren, listenEintragEntfernen,
  listenEintragVerschieben, _refmSammeln, _refmInsRegister, personFindenOderAnlegen,
  // „Gebwiz Kind und Sub-Depot" (11.08.2026)
  _gebwizKindEintragErstellen, _gebwizSubDepotVorschlagen, _gebwizSubDepotAblehnen,
  liesEintragAusWerten,
  flowListenEintragHinzufuegen, flowListenEintragBearbeiten, flowListenEintragEntfernen, flowRefNeueEntitaet,
  _listenEintragSystemfelderErhalten,   // U2-ADR-121 Zug 4 — Systemfeld-Erhalt beim Bearbeiten-Speichern
  _institutionFelder, INSTITUTION_ART_LABEL,
  bearbeitungSpeichern, oeffneVerwaltung,
  // D40/D41 — Speicher-Lebenszyklus; D42 — context-aware Datei-Sicherung
  istUngespeichert, ungespeichertAnzahl, markiereUngespeichert, markiereGespeichert,
  markiereAlsDateiGesichert, saveStatusModell, schliessenWarnungNoetig,
  // U2-ADR-237 (03.09.2026) — Testhaken: die stille Auto-Save-Kette abwarten, bevor eine
  // Probe den internen Stand prüft (fire-and-forget in der echten Oberfläche, hier bewusst
  // awaitbar gemacht statt willkürlich zu warten). typeof-Wache: ältere vivodepot.html-Stände
  // (per KERN_HTML_PATH geladen, s. docx-streichung-gegenprobe.test.js) kennen die Funktion
  // nicht — ohne Wache bräche ihr Laden mit ReferenceError.
  _internAutoSpeichernAbschluss: (typeof _internAutoSpeichernAbschluss !== 'undefined' ? _internAutoSpeichernAbschluss : undefined),
  // U2-ADR-212 (02.09.2026) — reine Entscheidung: geht der Sichern-Klick über die Datei?
  // typeof-Wache wie bei _swAktivierenWennMoeglich oben: tests/docx-streichung-gegenprobe.test.js
  // lädt einen HISTORISCHEN Kern-Stand vor diesem ADR — ohne die Wache bricht der Export dort mit
  // ReferenceError, statt den fehlenden Export ehrlich als undefined durchzureichen.
  saveKnopfDateiWeg: (typeof saveKnopfDateiWeg !== 'undefined' ? saveKnopfDateiWeg : undefined),
  // U2-ADR-190 (01.09.2026) — bedingtes skipWaiting: die Seite entscheidet, der Worker gehorcht nur.
  _swAktivierenWennMoeglich: (typeof _swAktivierenWennMoeglich !== 'undefined' ? _swAktivierenWennMoeglich : undefined),
  _swNeueFassungUebernommen: (typeof _swNeueFassungUebernommen === 'function' ? _swNeueFassungUebernommen : undefined),
  _swNeuLadenRuhig: (typeof _swNeuLadenRuhig === 'function' ? _swNeuLadenRuhig : undefined),
  // Zug 1 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026) — vierter Zustand bekommt einen Abnehmer
  markiereDateiSicherungUnbestaetigt, bestaetigeDateiAngekommen,
  // Zug 2 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026) — S15: Uhrzeit im Nicht-Picker-Namen
  _dateinameMitUhrzeit,
  // Zug 5 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026) — Depot-Pille wird ein echtes Menü
  depotMenueOffen, depotMenueOeffnen, depotMenueSchliessen, depotMenueToggle,
  // Persistenz Stück 5 (U2-ADR-031-Nachtrag, 08.08.2026) — vierter Zustand „fehlgeschlagen"
  markiereSpeichernFehlgeschlagen, speichernOderFehlschlagMarkieren,
  speichernErgebnis: (typeof speichernErgebnis !== 'undefined' ? speichernErgebnis : undefined),
  stillGesichertMelden: (typeof stillGesichertMelden !== 'undefined' ? stillGesichertMelden : undefined),
  // Gesamtumbau (Nachtrag 08.08.2026) — Zug 1 (Ausweg-Schwelle), Zug 2 (Funktionsprobe), Zug 3 (Fehlermeldung)
  SPEICHER_FEHLSCHLAG_SCHWELLE_WIEDERHOLT,
  _speicherFehlschlagAnzahlInFolge: () => _speicherFehlschlagAnzahlInFolge,
  internSpeicherFunktionsprobe, internSpeicherProbeStarten, _internSpeicherProbeZuruecksetzen,
  _internSpeicherProbeErgebnis: () => _internSpeicherProbeErgebnis,
  _setzeInternSpeicherProbeErgebnis: (v) => { _internSpeicherProbeErgebnis = v; },
  _internSpeicherProbeGelaufenWert: () => _internSpeicherProbeGelaufen,
  pruefGrundText: (typeof pruefGrundText === 'function' ? pruefGrundText : undefined),
  fehlermeldungFuer, anzeigeSatz: (typeof anzeigeSatz === 'function' ? anzeigeSatz : undefined), zeigeKernFehler, zeigeInternenWiedereintritt, zeigeInternerWiedereinstiegBanner,
  _einstiegsmarkeWert: () => _einstiegsmarke,
  depotInDateiSichern, _autoDateiSchreibenAnstossen, _autoDateiSchreibenAusfuehren, AUTO_DATEI_SCHREIBEN_ENTPRELLUNG_MS,
  // Wiedereinstieg App-first (U2-ADR-031) — Einmal-Rückweg-Hinweis beim ersten Datei-Sichern
  wiedereinstiegHinweisNoetig, wiedereinstiegHinweisZeigen,
  // Migrations-Assistent Altdepots (Auftrag 12.08.2026, Zug 2)
  migrationsHinweisNoetig, migrationsHinweisZeigen,
  // A534 (25.08.2026) — Akteur-Bootstrap-Fehlschlag beim Wiedereintritt, jetzt sichtbar
  akteurBootstrapFehlerNoetig: (typeof akteurBootstrapFehlerNoetig !== 'undefined' ? akteurBootstrapFehlerNoetig : undefined),
  akteurBootstrapFehlerHinweisZeigen: (typeof akteurBootstrapFehlerHinweisZeigen !== 'undefined' ? akteurBootstrapFehlerHinweisZeigen : undefined),
  // D43 / U2-ADR-015 — Capability-Gerüst + Speicher-Abstraktion (Etappe 0+)
  hatIndexedDB, hatServiceWorker, hatDateiSpeichernPicker, internerSpeicherModus, _istDateiHerkunft,
  VdStore, _idbInMemoryBackend, _idbIndexedDbBackend, _idbOeffnen,
  VDSTORE_DB, VDSTORE_STORE, VDSTORE_DB_VERSION,
  // Produkt-Trennung im geteilten internen Speicher (02.09.2026, Fund). Geschützt wie
  // akteurBootstrapFehlerNoetig oben — ladeKern() lädt auch ÄLTERE HTML-Schnappschüsse
  // (tests/docx-streichung-gegenprobe.test.js vergleicht gegen einen Commit vor dieser
  // Funktion); eine bare Kurzschreibweise würfe dort ReferenceError, weil die alte Fassung
  // die Kennung nie definiert.
  _speicherProduktKennung: (typeof _speicherProduktKennung !== 'undefined' ? _speicherProduktKennung : undefined),
  _speicherEigenerRecord: (typeof _speicherEigenerRecord !== 'undefined' ? _speicherEigenerRecord : undefined),
  _eigeneInterneListe: (typeof _eigeneInterneListe !== 'undefined' ? _eigeneInterneListe : undefined),
  depotInIdbSichern, depotAusIdbLaden, internerStandMeta, internerStandVorhanden,
  // Stick-Mittelweg (16.09.2026): Auslieferungsform + Räumen der Browser-Kopie
  stickAusgabe: (typeof stickAusgabe !== 'undefined' ? stickAusgabe : undefined),
  stickWegGilt: (typeof stickWegGilt !== 'undefined' ? stickWegGilt : undefined),
  browserKopieRaeumenModell: (typeof browserKopieRaeumenModell !== 'undefined' ? browserKopieRaeumenModell : undefined),
  browserKopieRaeumen: (typeof browserKopieRaeumen !== 'undefined' ? browserKopieRaeumen : undefined),
  _setzeDateiBindung: (h) => { _dateiHandle = h; _dateiName = h && h.name; },   // wie _ablageortGemerktUebernehmen: der gemerkte Ort wird das Ziel
  _stickRaeumenFehlgeschlagenMelden: (typeof _stickRaeumenFehlgeschlagenMelden !== 'undefined' ? _stickRaeumenFehlgeschlagenMelden : undefined),
  depotInternSichern, depotPersistieren,
  persistAnfragen, exportErinnerungModell, exportErinnerungVielleichtZeigen,
  EXPORT_ERINNERUNG_SCHWELLE_TAGE,
  ICONS, svgIcon, svgSymbol: (typeof svgSymbol === 'function' ? svgSymbol : undefined), uiGlyph: (typeof uiGlyph === 'function' ? uiGlyph : undefined), uiMeasure: (typeof uiMeasure === 'function' ? uiMeasure : undefined), uiSizeAttrs: (typeof uiSizeAttrs === 'function' ? uiSizeAttrs : undefined), uiWritingLine: (typeof uiWritingLine === 'function' ? uiWritingLine : undefined),
  // Stück 4 (U2-ADR-031) — persist() ehrlich auswerten + iOS-Install-Hinweis
  hatPersistApi, erhoehtesVerlustRisiko, iosNichtInstalliert,
  iosInstallHinweisNoetig, iosInstallHinweisVielleichtZeigen, sitzungEtablieren,
  // Safari-Lücke (06.10.2026): Engine-Erkennung und Einstufung „WebKit im Tab mit Räumungsfrist“.
  webkitTabMitFrist: (typeof webkitTabMitFrist !== 'undefined' ? webkitTabMitFrist : undefined),
  _webkitEngine: (typeof _webkitEngine !== 'undefined' ? _webkitEngine : undefined),
  _persistGewaehrtWert: () => _persistGewaehrt,
  _iosHinweisGezeigt: () => _iosInstallHinweisGezeigt,
  serviceWorkerRegistrieren, _swRegistrierenErlaubt,
  _ohneNetz: (typeof _ohneNetz === 'function' ? _ohneNetz : undefined),   // Teil C Nr. 28 (07.11.2026)
  _anwendungAlsDateiNetzSetzen: (typeof _anwendungAlsDateiNetzSetzen === 'function' ? _anwendungAlsDateiNetzSetzen : undefined),
  // D43 Etappe 5 — Konflikt-Auflösung
  standKonfliktModell, konfliktWaehleGeraet, konfliktWaehleDatei, _konfliktZeitLesbar,
  speicherKonfliktModell, zielStandDatei, zielStandIntern, flowSpeicherKonfliktDialog,
  standMarkeFuer: (typeof standMarkeFuer !== 'undefined' ? standMarkeFuer : undefined),
  _einheitAufgefuellt: (typeof _einheitAufgefuellt !== 'undefined' ? _einheitAufgefuellt : undefined),
  depotHerunterladen, booteInternenStandVielleicht,
  // U2-ADR-095 — Passwort-Wechsel + Notfall-Blatt
  passwortWechselDurchfuehren, _passwortProbeRoundtrip, flowPasswortWechseln,
  handSheetHTML: (typeof handSheetHTML !== 'undefined' ? handSheetHTML : undefined), handSheetAt: (typeof handSheetAt !== 'undefined' ? handSheetAt : undefined),
  openHandSheet: (typeof openHandSheet !== 'undefined' ? openHandSheet : undefined), offerHandSheet: (typeof offerHandSheet !== 'undefined' ? offerHandSheet : undefined), passwortWechselAbschlussZeigen,
  // U2-ADR-271 (04.09.2026, nachgetragen 28.09.2026) — typeof-abgesichert.
  PBKDF2_ITERATIONEN_JE_KRYPTOVERSION: (typeof PBKDF2_ITERATIONEN_JE_KRYPTOVERSION !== 'undefined' ? PBKDF2_ITERATIONEN_JE_KRYPTOVERSION : undefined),
  // U2-ADR-430 — Wiederherstellungs-Code (typeof-gesichert: ein historischer Kern über KERN_HTML_PATH kennt ihn nicht).
  whcCodeErzeugen: (typeof whcCodeErzeugen !== 'undefined' ? whcCodeErzeugen : undefined),
  whcCodeGruppiert: (typeof whcCodeGruppiert !== 'undefined' ? whcCodeGruppiert : undefined),
  whcCodeLesen: (typeof whcCodeLesen !== 'undefined' ? whcCodeLesen : undefined),
  whcCodeNormalisieren: (typeof whcCodeNormalisieren === 'function' ? whcCodeNormalisieren : undefined),
  whcLaengeMeldung: (typeof whcLaengeMeldung === 'function' ? whcLaengeMeldung : undefined),
  _whcCodeFeld: (typeof _whcCodeFeld === 'function' ? _whcCodeFeld : undefined),
  whcHuelleWickeln: (typeof whcHuelleWickeln !== 'undefined' ? whcHuelleWickeln : undefined),
  whcHuelleVorhanden: (typeof whcHuelleVorhanden !== 'undefined' ? whcHuelleVorhanden : undefined),
  whcHuelleEntfernen: (typeof whcHuelleEntfernen !== 'undefined' ? whcHuelleEntfernen : undefined),
  whcCodePasst: (typeof whcCodePasst !== 'undefined' ? whcCodePasst : undefined),
  depotMitCodeLaden: (typeof depotMitCodeLaden !== 'undefined' ? depotMitCodeLaden : undefined),
  // Antwort-Seed, Wagen V2a (typeof-gesichert: ein Kern von vor dem Wagen kennt ihn nicht).
  ANTWORT_SEED_FELD: (typeof ANTWORT_SEED_FELD !== 'undefined' ? ANTWORT_SEED_FELD : undefined),
  _antwortSeedHolen: (typeof _antwortSeedHolen !== 'undefined' ? _antwortSeedHolen : undefined),
  _antwortSeedGueltig: (typeof _antwortSeedGueltig !== 'undefined' ? _antwortSeedGueltig : undefined),
  // Schlüssel je Stelle und signierte Antwort, Wagen V4 (typeof-gesichert wie oben).
  ANTWORT_SIGNIEREN: (typeof ANTWORT_SIGNIEREN !== 'undefined' ? ANTWORT_SIGNIEREN : undefined),
  antwortSchluesselInfo: (typeof ANSWER_KEY_FUNCTIONS !== 'undefined' ? ANSWER_KEY_FUNCTIONS.derivationInfo : undefined),   // crypto/answer-key.js
  antwortSchluesselJeStelle: (typeof antwortSchluesselJeStelle !== 'undefined' ? antwortSchluesselJeStelle : undefined),
  antwortAudKennung: (typeof antwortAudKennung !== 'undefined' ? antwortAudKennung : undefined),
  antwortSignieren: (typeof antwortSignieren !== 'undefined' ? antwortSignieren : undefined),
  _whcAuspacken: (typeof _whcAuspacken !== 'undefined' ? _whcAuspacken : undefined),
  _whcEinwickeln: (typeof _whcEinwickeln !== 'undefined' ? _whcEinwickeln : undefined),
  _whcCodeSchluessel: (typeof _whcCodeSchluessel !== 'undefined' ? _whcCodeSchluessel : undefined),
  _whcFrisch: (typeof _whcFrisch !== 'undefined' ? _whcFrisch : undefined),
  wiederherstellungAnbieten: (typeof wiederherstellungAnbieten !== 'undefined' ? wiederherstellungAnbieten : undefined),
  whcCodeZeigen: (typeof whcCodeZeigen !== 'undefined' ? whcCodeZeigen : undefined),
  anlegenCodeSchritt: (typeof anlegenCodeSchritt !== 'undefined' ? anlegenCodeSchritt : undefined),
  _whcEntfernenFragen: (typeof _whcEntfernenFragen !== 'undefined' ? _whcEntfernenFragen : undefined),
  zugangGeaendertDateiFuehren: (typeof zugangGeaendertDateiFuehren !== 'undefined' ? zugangGeaendertDateiFuehren : undefined),
  whcEingerichtetMeldung: (typeof whcEingerichtetMeldung !== 'undefined' ? whcEingerichtetMeldung : undefined),
  dateiOhneCodeFaellig: (typeof dateiOhneCodeFaellig !== 'undefined' ? dateiOhneCodeFaellig : undefined),
  dateiOhneCodeHinweisVielleichtZeigen: (typeof dateiOhneCodeHinweisVielleichtZeigen !== 'undefined' ? dateiOhneCodeHinweisVielleichtZeigen : undefined),
  whcAbschnittHTML: (typeof whcAbschnittHTML !== 'undefined' ? whcAbschnittHTML : undefined),
  WHC_FELD: (typeof WHC_FELD !== 'undefined' ? WHC_FELD : undefined),
  WHC_STELLEN: (typeof WHC_STELLEN !== 'undefined' ? WHC_STELLEN : undefined),
  WHC_GRUPPE: (typeof WHC_GRUPPE !== 'undefined' ? WHC_GRUPPE : undefined),
  WHC_ALPHABET: (typeof WHC_ALPHABET !== 'undefined' ? WHC_ALPHABET : undefined),
  whcKontrolleHinweis: (typeof whcKontrolleHinweis !== 'undefined' ? whcKontrolleHinweis : undefined),
  UMSCHLAG_FELDER_BEKANNT: (typeof UMSCHLAG_FELDER_BEKANNT !== 'undefined' ? UMSCHLAG_FELDER_BEKANNT : undefined),
  UMSCHLAG_FORM: (typeof UMSCHLAG_FORM !== 'undefined' ? UMSCHLAG_FORM : undefined),
  _umschlagNachForm: (typeof _umschlagNachForm !== 'undefined' ? _umschlagNachForm : undefined),
  renderCodeOeffnen: (typeof renderCodeOeffnen !== 'undefined' ? renderCodeOeffnen : undefined),
  codeOverlayOeffnen: (typeof codeOverlayOeffnen !== 'undefined' ? codeOverlayOeffnen : undefined),
  _aktuelleSalt: () => aktuelleSalt,
  _aktuellerDepotSalt: () => aktuelleDepotSalt,
  _aktuelleDepotUUID: () => aktuelleDepotUUID,
  // Kern-Fix Umschlagfeld-Verlust (22.09.2026): die gemerkten unbekannten Umschlag-Felder, für die Wisch-Proben (typeof-Guard: ältere Stände kennen sie nicht).
  _umschlagFremdfelder: () => (typeof aktuelleUmschlagFremdfelder !== 'undefined' ? aktuelleUmschlagFremdfelder : undefined),
  // Klartext-Bindung (U2-ADR-156-Nachtrag, 05.10.2026): der Befund nach dem letzten Öffnen und die Basismenge (typeof-Guard: ältere Stände kennen sie nicht).
  _klartextBindungBefund: () => (typeof _klartextBindungBefund !== 'undefined' ? _klartextBindungBefund : undefined),
  UMSCHLAG_FELDER_BASIS: (typeof UMSCHLAG_FELDER_BASIS !== 'undefined' ? UMSCHLAG_FELDER_BASIS : undefined),
  klartextBindungHinweisText: (typeof klartextBindungHinweisText !== 'undefined' ? klartextBindungHinweisText : undefined),
  klartextBindungHinweisZeigen: (typeof klartextBindungHinweisZeigen !== 'undefined' ? klartextBindungHinweisZeigen : undefined),
  _umschlagOhneKlartextHinweise: (typeof _umschlagOhneKlartextHinweise !== 'undefined' ? _umschlagOhneKlartextHinweise : undefined),
  // U2-ADR-244: fähigkeitsabhängiger Anlege-Hinweis (typeof-Guard: existiert nicht in älteren
  // geladenen Ständen, z. B. tests/docx-streichung-gegenprobe.test.js gegen einen historischen Commit).
  anlegenSpeicherHinweis: (typeof anlegenSpeicherHinweis !== 'undefined' ? anlegenSpeicherHinweis : undefined),
  // U2-ADR-474: das Speichermodell, eine Quelle für jede Aussage zum Speichern (typeof-Guard für historische Stände).
  speicherSatz: (typeof speicherSatz !== 'undefined' ? speicherSatz : undefined),
  speicherModellSicht: (typeof speicherModellSicht !== 'undefined' ? speicherModellSicht : undefined),
  sicherungskopieErstellen: (typeof sicherungskopieErstellen !== 'undefined' ? sicherungskopieErstellen : undefined),
  // Auftrag „Erfolg ohne Wirkung" (08.08.2026), Zug 2 — Test-Zugriff, um den stillen No-Op-Zustand
  // (sessionHkdfKey gesetzt, aktuelleDepotUUID leer) gezielt zu stellen, ohne auf ein zufälliges
  // Timing im echten Lade-Pfad angewiesen zu sein.
  _setzeAktuelleDepotUUID: (v) => { aktuelleDepotUUID = v; },
  _teilenBevorzugt, istStandaloneWebApp, dateiAusgeben,
  // F5 Zug 2 (21.08.2026): die Abschrift angehoerigenCache und alles um sie herum ist entfallen.
  // Der ZUSCHNITT bleibt — er ist Massstab fuer drei Waechter und war nie die Abschrift selbst.
  angehoerigenCacheModell,
  // Empfängerkreise (U2-ADR-156, 21.08.2026)
  EMPFAENGER_NIE,
  empfaengerBausteineAlle: (typeof empfaengerBausteineAlle !== 'undefined' ? empfaengerBausteineAlle : undefined),
  _empfaengerBausteinById: (typeof _empfaengerBausteinById !== 'undefined' ? _empfaengerBausteinById : undefined),
  _kreisBereichsbausteineSichtbar: (typeof _kreisBereichsbausteineSichtbar !== 'undefined' ? _kreisBereichsbausteineSichtbar : undefined),
  empfaengerBausteinTripel, empfaengerZuschnittModell,
  // Befund SENSIBEL-FILTER-BEREICHSBAUSTEIN (07.10.2026): Positivliste und Prädikat des Sensibel-Filters enger Bausteine
  EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER: (typeof EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER !== 'undefined' ? EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER : undefined),
  empfaengerSensibelFilterGilt: (typeof empfaengerSensibelFilterGilt !== 'undefined' ? empfaengerSensibelFilterGilt : undefined),
  // Befund UX-NOTFALLPAKET-OHNE-MEDIKAMENTE (31.10.2026): Angaben, deren Dasein schon ihr Inhalt ist
  feldDaseinIstInhalt: (typeof feldDaseinIstInhalt !== 'undefined' ? feldDaseinIstInhalt : undefined),
  _kreisGeschuetzteAngaben: (typeof _kreisGeschuetzteAngaben !== 'undefined' ? _kreisGeschuetzteAngaben : undefined),
  empfaengerDateiErzeugen, empfaengerDateiname, EMPFAENGER_PW_MIN,
  // L9 (18.12.2026): die Empfängerdatei als JWE, typeof-abgesichert für ältere Kerne
  empfaengerPdfModell: (typeof empfaengerPdfModell !== 'undefined' ? empfaengerPdfModell : undefined),
  empfaengerPdfMeta: (typeof empfaengerPdfMeta !== 'undefined' ? empfaengerPdfMeta : undefined),
  empfaengerPdfHerausgeben: (typeof empfaengerPdfHerausgeben !== 'undefined' ? empfaengerPdfHerausgeben : undefined),
  empfaengerJweSchreiben: (typeof empfaengerJweSchreiben !== 'undefined' ? empfaengerJweSchreiben : undefined),
  empfaengerJweKopf: (typeof empfaengerJweKopf !== 'undefined' ? empfaengerJweKopf : undefined),
  empfaengerJweOeffnen: (typeof empfaengerJweOeffnen !== 'undefined' ? empfaengerJweOeffnen : undefined),
  empfaengerJweAnnehmen: (typeof empfaengerJweAnnehmen !== 'undefined' ? empfaengerJweAnnehmen : undefined),
  _empfaengerUmschlagBauen: (typeof _empfaengerUmschlagBauen !== 'undefined' ? _empfaengerUmschlagBauen : undefined),
  _empfaengerPasswortFormen: (typeof _empfaengerPasswortFormen !== 'undefined' ? _empfaengerPasswortFormen : undefined),
  EMPFAENGER_JWE_MAX_ZEICHEN: (typeof EMPFAENGER_JWE_MAX_ZEICHEN !== 'undefined' ? EMPFAENGER_JWE_MAX_ZEICHEN : undefined),
  EMPFAENGER_JWE_TYP: (typeof EMPFAENGER_JWE_TYP !== 'undefined' ? EMPFAENGER_JWE_TYP : undefined),
  EMPFAENGER_JWE_KOPF_FELDER: (typeof EMPFAENGER_JWE_KOPF_FELDER !== 'undefined' ? EMPFAENGER_JWE_KOPF_FELDER : undefined),
  empfaengerkreiseListe, empfaengerkreisFinden, empfaengerkreisSetzen, empfaengerkreisEntfernen,
  empfaengerkreisVerengtGesehen: (typeof empfaengerkreisVerengtGesehen !== 'undefined' ? empfaengerkreisVerengtGesehen : undefined),
  empfaengerkreisAusgabeVermerken, empfaengerDateiHerausgeben, empfaengerkreiseAbschnittHTML,
  empfaengerkreisFachEinrichten, empfaengerkreisFachEntfernen, empfaengerkreisHatFach,
  // Befund FACH-IMPORT-MATERIAL-UEBERNOMMEN (05.10.2026): typeof-abgesichert, ältere Kerne kennen beide Namen nicht.
  empfaengerkreisFachVerwaist: (typeof empfaengerkreisFachVerwaist !== 'undefined') ? empfaengerkreisFachVerwaist : undefined,
  _FACH_MATERIAL_FELDER: (typeof _FACH_MATERIAL_FELDER !== 'undefined') ? _FACH_MATERIAL_FELDER : undefined,
  empfaengerkreisGiltBisVorschlaege: (typeof empfaengerkreisGiltBisVorschlaege === 'function' ? empfaengerkreisGiltBisVorschlaege : undefined),
  fachAbgelaufen: (typeof fachAbgelaufen === 'function' ? fachAbgelaufen : undefined),
  _delegationsRecht: (typeof _delegationsRecht === 'function' ? _delegationsRecht : undefined),
  _aktuelleVertretungsArt: (typeof _aktuelleVertretungsArt === 'function' ? _aktuelleVertretungsArt : undefined),
  subDepotGrundlageSetzen: (typeof subDepotGrundlageSetzen === 'function' ? subDepotGrundlageSetzen : undefined),
  _delExportGrundlageHTML: (typeof _delExportGrundlageHTML === 'function' ? _delExportGrundlageHTML : undefined),
  // Beziehungscode beim Anlegen (05.11.2026)
  flowDelegationsExportEntscheid: (typeof flowDelegationsExportEntscheid === 'function' ? flowDelegationsExportEntscheid : undefined),
  _beziehungZuLesen: (typeof _beziehungZuLesen === 'function' ? _beziehungZuLesen : undefined),
  subDepotBeziehungSetzen: (typeof subDepotBeziehungSetzen === 'function' ? subDepotBeziehungSetzen : undefined),
  _beziehungsAuswahlFuellen: (typeof _beziehungsAuswahlFuellen === 'function' ? _beziehungsAuswahlFuellen : undefined),
  _beziehungsText: (typeof _beziehungsText === 'function' ? _beziehungsText : undefined),   // EN-BEZIEHUNGSLISTE-DEUTSCH (18.11.2026)
  _jaNeinOptionen: (typeof _jaNeinOptionen === 'function' ? _jaNeinOptionen : undefined),   // Teil D sprachluecken-messen (19.11.2026)
  _mappeBereichAuswahlHTML: (typeof _mappeBereichAuswahlHTML === 'function' ? _mappeBereichAuswahlHTML : undefined),   // Teil D sprachluecken-messen (Mappe M1)
  instrumentZeileOptionen: (typeof instrumentZeileOptionen === 'function' ? instrumentZeileOptionen : undefined),   // Teil D sprachluecken-messen (19.11.2026)
  _auswahlPlatzhalterHTML: (typeof _auswahlPlatzhalterHTML === 'function' ? _auswahlPlatzhalterHTML : undefined),   // Teil D sprachluecken-messen (19.11.2026)
  _auswahlEntfernenHTML: (typeof _auswahlEntfernenHTML === 'function' ? _auswahlEntfernenHTML : undefined),   // Teil D sprachluecken-messen (19.11.2026)
  // Benannte Vollmacht im Sub-Depot (05.11.2026)
  _representationProofRead: (typeof _representationProofRead === 'function' ? _representationProofRead : undefined),
  subDepotProofSet: (typeof subDepotProofSet === 'function' ? subDepotProofSet : undefined),
  representationGroundWithProof: (typeof representationGroundWithProof === 'function' ? representationGroundWithProof : undefined),
  _proofSelectFill: (typeof _proofSelectFill === 'function' ? _proofSelectFill : undefined),
  _grundlageAuswahlFuellen: (typeof _grundlageAuswahlFuellen === 'function' ? _grundlageAuswahlFuellen : undefined),
  _chipVerweisAuswahlFuellen: (typeof _chipVerweisAuswahlFuellen === 'function' ? _chipVerweisAuswahlFuellen : undefined),
  _karteSubAenderungSichern: (typeof _karteSubAenderungSichern === 'function' ? _karteSubAenderungSichern : undefined),
  _karteSubStand: (typeof _karteSubStand === 'function' ? _karteSubStand : undefined),
  _subMigrationFehler: (typeof _subMigrationFehler !== 'undefined' ? _subMigrationFehler : undefined),
  VERTRETUNG_ROLECODES: (typeof VERTRETUNG_ROLECODES !== 'undefined' ? VERTRETUNG_ROLECODES : undefined),
  _vertretungsArt: (typeof _vertretungsArt !== 'undefined' ? _vertretungsArt : undefined),
  _ortHinweisFuerUmschlag,   // F5 Zug 1 (21.08.2026): der Torwaechter des Ort-Hinweises
  _empfaengerFaecherFuerSchreibweg, _zerfallAttrappe, _zerfallEintragLesen,
  _zerfallLaengenPruefen: (typeof _zerfallLaengenPruefen === 'function' ? _zerfallLaengenPruefen : undefined),
  _fachTuerSchluessel: (typeof _fachTuerSchluessel === 'function' ? _fachTuerSchluessel : undefined),   // K-06: Fach-Umschläge am Schlüssel prüfen (tests/fach-gilt-bis.test.js)
  _fachSchluesselAusRoh: (typeof _fachSchluesselAusRoh === 'function' ? _fachSchluesselAusRoh : undefined),   // echte Fächer zählen (tests/lib/echte-faecher.js, 04.11.2026)
  ZERFALL_FACH_STUFE: (typeof ZERFALL_FACH_STUFE === 'number' ? ZERFALL_FACH_STUFE : undefined),   // Attrappen-Fächer (04.11.2026)
  flowEmpfaengerkreisBearbeiten, flowEmpfaengerkreisDatei, flowEmpfaengerkreisEntfernen,
  flowEmpfaengerkreisFach, flowEmpfaengerkreisFachEntfernen,
  // QR-Übergabe (b16-Wiedereinbau, Krisenvorsorge-Auftrag 24.08.2026, Zug 3c) — typeof-
  // abgesichert: ein historischer Kern-Schnappschuss (docx-streichung-gegenprobe u. ä.) kennt
  // diese Namen nicht.
  empfaengerQrPayloadBauen: (typeof empfaengerQrPayloadBauen !== 'undefined' ? empfaengerQrPayloadBauen : undefined),
  empfaengerQrHerausgeben: (typeof empfaengerQrHerausgeben !== 'undefined' ? empfaengerQrHerausgeben : undefined),
  flowEmpfaengerkreisQr: (typeof flowEmpfaengerkreisQr !== 'undefined' ? flowEmpfaengerkreisQr : undefined),
  EMPFAENGER_QR_LESE_URL: (typeof _markeAdresse === 'function' ? _markeAdresse('empfaengerQrLesen')
    : (typeof EMPFAENGER_QR_LESE_URL !== 'undefined' ? EMPFAENGER_QR_LESE_URL : undefined)),
  EMPFAENGER_QR_HASH_PRAEFIX: (typeof EMPFAENGER_QR_HASH_PRAEFIX !== 'undefined' ? EMPFAENGER_QR_HASH_PRAEFIX : undefined),
  EMPFAENGER_QR_MAX_ZEICHEN: (typeof EMPFAENGER_QR_MAX_ZEICHEN !== 'undefined' ? EMPFAENGER_QR_MAX_ZEICHEN : undefined),
  EMPFAENGER_QR_VERSION: (typeof EMPFAENGER_QR_VERSION !== 'undefined' ? EMPFAENGER_QR_VERSION : undefined),
  EMPFAENGER_QR_AAD: (typeof EMPFAENGER_QR_AAD !== 'undefined' ? EMPFAENGER_QR_AAD : undefined),
  prueftermineFristen, prueftermineZeilen, _zeilenBezeichnung, feldHatMarke, feldMarkenPruefen, FELD_MARKEN_ERLAUBT,
  ereignisMarkieren, EREIGNIS_ACHSE_FELDER, EREIGNIS_ARTEN, _inhaberPersonIdFinden, dokumenteFuerEintrag,
  blattVorschlagPruefen, blattVorschlaege, blattFeldGehoben,
  blattFeldHeben, blattFeldSenken, blattGehobeneEintraege, _angedockteFeldDef,
  _blattVorschlagZeileHTML, blattVorschlagVerdrahten, templateAbschnitteHTML, _templateAbschnitte,
  ZERFALL_GEHEIM_POLSTER, _zerfallGeheimKlartext, _zerfallSchreiben,
  // U2-ADR-062-Nachtrag — Ort-Hinweis im Umschlag + Anzeige vor der Passwort-Eingabe
  angehoerigenOrtAusUmschlag, _angOrtHinweisAuffrischen, renderCryptoOverlay,
  _dateiTypErkennen, _dateiErkennungAuffrischen,
  passwortStaerke, pwGrundFehler,
  _standMarke: () => _aktuellerStandGespeichertAm,
  _persistStatus: () => _persistAngefragt,
  // U2-ADR-211: die frühere Arbeitsspeicher-Variable ist entfallen — der Test-Haken setzt
  // seither den persistierten Stand direkt (data.sicherungsStand). Braucht ein geladenes Depot
  // (data != null); ohne eines gibt es nichts, woran ein Sicherungsstand hängen könnte.
  _setzeLetzteSicherungskopie: (iso) => { data.sicherungsStand = { letzteDateiIso: iso, aenderungenDanach: 0 }; },
  // Persistenz Stück 5, Zug 2 (Nachtrag 08.08.2026) — Test-Zugriff auf die Quittierung, um den
  // Grenzfall „Fehlschlag bei Zähler 0 + bereits quittiertem Verlust" ohne echten DOM-Klick zu stellen.
  _dateiVerlustQuittiertWert: () => _dateiVerlustQuittiert,
  _setzeDateiVerlustQuittiert: (v) => { _dateiVerlustQuittiert = !!v; },
  renderVerwalteteDepots, renderSektor, renderContent, oeffneSektor, renderSidebar,
  bereichOhneEintraege,   // K2 (Auftrag K1/K2/K6, 09.08.2026)
  _scrollUndFokusMerken, _scrollUndFokusWiederherstellen,
  verwaltungsTypLabel, vertretungsGrundlageLabel, vertretungsGrundlageOptionenHTML, oeffneVerwaltung,
  geheZuZuhause, renderWelcome, renderTopbar, renderQuickView: (typeof renderQuickView !== 'undefined' ? renderQuickView : undefined), betreteApp, leaveQuickView: (typeof leaveQuickView !== 'undefined' ? leaveQuickView : undefined),
  oeffneMenue, schliesseMenue,
  // Strang 2 / Commit A — Lage B (crypto-overlay) + Eingangs-Dispatcher
  renderCryptoOverlay, cryptoOverlayOeffnen, booteEingang,
  // Befund F4 (22.09.2026): typeof-abgesichert wie die anderen jüngeren Exporte — ältere Kerne
  // (kernVonCommit u. ä.) kennen den Namen noch nicht, ein nackter Verweis würfe ReferenceError.
  _eingangsFehlerAnzeigen: (typeof _eingangsFehlerAnzeigen !== 'undefined' ? _eingangsFehlerAnzeigen : undefined),
  // Vorschau-/Umsehen-Modus (passwortloser Erstbesuch)
  imVorschau, _modalMitEingabe: (typeof _modalMitEingabe !== 'undefined' ? _modalMitEingabe : undefined), pausenZeileHTML: (typeof pausenZeileHTML !== 'undefined' ? pausenZeileHTML : undefined), vorschauDepotErzeugen, vorschauHatDaten, vorschauDatenUebernehmen,
  flowVorschauBetreten, vorschauBannerHTML, vorschauVerwerfenUndZuhause,
  imBeispiel: (typeof imBeispiel === 'function' ? imBeispiel : undefined), beispielAngaben: (typeof beispielAngaben === 'function' ? beispielAngaben : undefined), beispielAngabenEinsetzen: (typeof beispielAngabenEinsetzen === 'function' ? beispielAngabenEinsetzen : undefined), beispielStreifenStellen: (typeof beispielStreifenStellen === 'function' ? beispielStreifenStellen : undefined), beispielStreifenTeile: (typeof beispielStreifenTeile === 'function' ? beispielStreifenTeile : undefined),   // Befund U1, tests/umsehen-beispiel-gefuellt.test.js
  // Vorführung (AB_WERK_SHOWCASE, 15.09.2026) — typeof-gesichert, damit KERN_HTML_PATH auf einen älteren Kern lädt.
  AB_WERK_SHOWCASE: (typeof AB_WERK_SHOWCASE !== 'undefined' ? AB_WERK_SHOWCASE : undefined),
  vorfuehrungAnsichten: (typeof vorfuehrungAnsichten === 'function' ? vorfuehrungAnsichten : undefined),
  // Station 'ausgabe' (06.10.2026, VERTAMA): die fahrbaren Wege, der lesbare JWE-Auszug und die Stationssteuerung selbst.
  vorfuehrungAusgaben: (typeof vorfuehrungAusgaben === 'function' ? vorfuehrungAusgaben : undefined),
  vorfuehrungJweAuszug: (typeof vorfuehrungJweAuszug === 'function' ? vorfuehrungJweAuszug : undefined),
  _vorfuehrungAnsichtZeigen: (typeof _vorfuehrungAnsichtZeigen === 'function' ? _vorfuehrungAnsichtZeigen : undefined),
  _demoQuestionSheet: (typeof _demoQuestionSheet === 'function' ? _demoQuestionSheet : undefined),
  vorfuehrungGebacken: (typeof vorfuehrungGebacken === 'function' ? vorfuehrungGebacken : undefined),
  // Bildungsangaben (01.10.2026, vorher edci-bildung): frühere Kennung und frühere schemaVersion werden gelesen.
  formatKennungLesen: (typeof formatKennungLesen === 'function' ? formatKennungLesen : undefined),
  vorfuehrungDatei: (typeof vorfuehrungDatei === 'function' ? vorfuehrungDatei : undefined),
  vorfuehrungDateiAuszug: (typeof vorfuehrungDateiAuszug === 'function' ? vorfuehrungDateiAuszug : undefined),
  imVorfuehrung: (typeof imVorfuehrung === 'function' ? imVorfuehrung : undefined),
  vorfuehrungDepotErzeugen: (typeof vorfuehrungDepotErzeugen === 'function' ? vorfuehrungDepotErzeugen : undefined),
  vorfuehrungStarten: (typeof vorfuehrungStarten === 'function' ? vorfuehrungStarten : undefined),
  vorfuehrungSchleifeStarten: (typeof vorfuehrungSchleifeStarten === 'function' ? vorfuehrungSchleifeStarten : undefined),
  vorfuehrungSchleifeBeenden: (typeof vorfuehrungSchleifeBeenden === 'function' ? vorfuehrungSchleifeBeenden : undefined),
  vorfuehrungSchleifeLaeuft: (typeof vorfuehrungSchleifeLaeuft === 'function' ? vorfuehrungSchleifeLaeuft : undefined),
  vorfuehrungBeruehrt: (typeof vorfuehrungBeruehrt === 'function' ? vorfuehrungBeruehrt : undefined),
  vorfuehrungZuruecksetzen: (typeof vorfuehrungZuruecksetzen === 'function' ? vorfuehrungZuruecksetzen : undefined),
  // U2-ADR-413 Nachtrag (3): die Spalte „Die Situation", für die Bauform-Probe.
  _vorfuehrungSpalteHTML: (typeof _vorfuehrungSpalteHTML === 'function' ? _vorfuehrungSpalteHTML : undefined),
  // Kalt-Lesetest 26.09.2026: die Beschriftung im Freigabe-Dialog einer Anfrage, für tests/anfrage-klartext.test.js.
  _anfrageBeschriftung: (typeof _anfrageBeschriftung === 'function' ? _anfrageBeschriftung : undefined),
  vorfuehrungSperreMelden: (typeof vorfuehrungSperreMelden === 'function' ? vorfuehrungSperreMelden : undefined),
  _vorfuehrungAusgabeZeigen: (typeof _vorfuehrungAusgabeZeigen === 'function' ? _vorfuehrungAusgabeZeigen : undefined),
  _vorfuehrungStreifenSetzen: (typeof _vorfuehrungStreifenSetzen === 'function' ? _vorfuehrungStreifenSetzen : undefined),
  _pwHinweisStellen: (typeof _pwHinweisStellen === 'function' ? _pwHinweisStellen : undefined),
  anlegenDialogTitel, anlegenPrimaerLabel,
  // Strang 2 / Commit E — Passwort-Setzungs-Modal + geteilter verlustfreier Abschluss
  _depotAusPasswortFinalisieren, flowDepotAnlegen,
  // Sicherheit Block B (Krypto-Gutachten-Befund 1.7) — Passphrase-Stärke + harte Grund-Schranke
  passwortStaerke, pwGrundFehler, pwStaerkeAnzeigeVerdrahten, PW_BLOCKLISTE,
  // Kryptogutachten K-05 (14.12.2026) — Weitergabe-Passwörter nur „stark“ beim Setzen
  pwWeitergabeFehler: (typeof pwWeitergabeFehler === 'function' ? pwWeitergabeFehler : undefined),
  // Passwortregeln offline nach BSI (18.10.2026) — der Umlaut-Hinweis der Stärkeanzeige
  pwHatWechselndeZeichen: (typeof pwHatWechselndeZeichen === 'function' ? pwHatWechselndeZeichen : undefined),
  // U2-ADR-463 (1) — Passwort-Vorschlag aus sechs zufälligen Wörtern
  passwortVorschlag: (typeof passwortVorschlag === 'function' ? passwortVorschlag : undefined),
  passwortWortliste: (typeof passwortWortliste === 'function' ? passwortWortliste : undefined),
  _pwZufallsIndex: (typeof _pwZufallsIndex === 'function' ? _pwZufallsIndex : undefined),
  _pwIstVorschlagForm: (typeof _pwIstVorschlagForm === 'function' ? _pwIstVorschlagForm : undefined),
  pwProbeVergleich: (typeof pwProbeVergleich === 'function' ? pwProbeVergleich : undefined),
  pwWoerterKanon: (typeof pwWoerterKanon === 'function' ? pwWoerterKanon : undefined),
  _pwWoerterZerlegen: (typeof _pwWoerterZerlegen === 'function' ? _pwWoerterZerlegen : undefined),
  pwNeuForm: (typeof pwNeuForm === 'function' ? pwNeuForm : undefined),
  _pwKanonRueckfall: (typeof _pwKanonRueckfall === 'function' ? _pwKanonRueckfall : undefined),
  _passwortProbeMitKanon: (typeof _passwortProbeMitKanon === 'function' ? _passwortProbeMitKanon : undefined),
  modalPwMismatch: (typeof modalPwMismatch === 'function' ? modalPwMismatch : undefined),
  flowSubDepotAnlegen: (typeof flowSubDepotAnlegen === 'function' ? flowSubDepotAnlegen : undefined),
  pwProbeMeldung: (typeof pwProbeMeldung === 'function' ? pwProbeMeldung : undefined),
  whcProbeStelle: (typeof whcProbeStelle === 'function' ? whcProbeStelle : undefined),
  pwVorschlagHTML: (typeof pwVorschlagHTML === 'function' ? pwVorschlagHTML : undefined),
  // D38 — bewusste Eigen-Depot-Einrichtung aus dem Sub-Wunsch (mit Namensfeldern)
  flowEigenesDepotAusSubWunsch,
  depotHatNamen, _d37HinweisFaellig, namenlosHinweisHTML, flowD37NamenErgaenzen,
  depotHatGeburtsdatum, flowCompletePerson: (typeof flowCompletePerson !== 'undefined' ? flowCompletePerson : undefined),
  // Strang 2 / Commit C — D2 Schließen-Warnung + Schluss-Sicht
  flowAppSchliessen, flowSchliessenWarnung, flowSchliessenWarnungEchteSitzung, flowTrotzdemSchliessen, zeigeSchlussSicht, _depotSpeicherZuruecksetzen,
  // U2-ADR-103: Teardown-Garantie pruefbar machen. Die beiden let-Variablen brauchen GETTER —
  // ein Wert-Export waere ein Schnappschuss vom Ladezeitpunkt und immer 0 bzw. null.
  _hintergrundWipeVielleicht,
  _ungespeicherteAnzahl: () => _ungespeicherteAenderungen,
  _ankerDatenHalter: () => _ankerData,
  _aktiverSubKontextHalter: () => aktiverSubKontext,
  // U2-ADR-184: die Frist vor Politik A pruefbar machen — dieselbe Guard-Begruendung wie
  // direkt oberhalb (GETTER statt Schnappschuss). typeof-Guard wie bei fassungenVergleichen
  // weiter oben: ein historischer Kern vor diesem ADR (z. B. docx-streichung-gegenprobe.test.js,
  // laedt einen fest verdrahteten alten Commit) kennt diese Namen noch nicht.
  _hintergrundBeginnen: (typeof _hintergrundBeginnen !== 'undefined' ? _hintergrundBeginnen : undefined),
  _hintergrundBeenden: (typeof _hintergrundBeenden !== 'undefined' ? _hintergrundBeenden : undefined),
  HINTERGRUND_WIPE_FRIST_MS: (typeof HINTERGRUND_WIPE_FRIST_MS !== 'undefined' ? HINTERGRUND_WIPE_FRIST_MS : undefined),
  _hintergrundSeitHalter: () => (typeof _hintergrundSeit !== 'undefined' ? _hintergrundSeit : undefined),
  _hintergrundWipeTimerHalter: () => (typeof _hintergrundWipeTimer !== 'undefined' ? _hintergrundWipeTimer : undefined),
  // U2-ADR-185 — die drei Wiedereintritts-Halter, GETTER wie oben (nicht Schnappschuss).
  // typeof-Guard: vor dem Bau existieren die Variablen noch nicht (Positivkontrolle gegen
  // den alten Stand), danach schon.
  _gehaltenerUmschlagHalter: () => (typeof _gehaltenerUmschlag !== 'undefined' ? _gehaltenerUmschlag : undefined),
  _wipeStelleHalter: () => (typeof _wipeStelle !== 'undefined' ? _wipeStelle : undefined),
  _wipeErklaerungZeigenHalter: () => (typeof _wipeErklaerungZeigen !== 'undefined' ? _wipeErklaerungZeigen : undefined),
  flowDepotListe,
  // U2-ADR-089 Block 2 — abgeleitete Instrument-Zeile
  INSTRUMENT_ZEILE_PRAEFIX, instrumentZeileModell, instrumentZeileQuellFelder,
  _instrumentTypLabel, _instrumentGateFeldId, crossRefFeldUndRoh, akutZeileHTML,
  // U2-ADR-096 — Unterfeld-Adressierung für typisierte Listen
  LISTEN_AUSWAHLFORM, LISTEN_UNTERFELD_PRAEFIX, listenZeilenWaehlen, listenUnterfeldRoh,
  _listenSelektorZerlegen, modulKarteZiel, _listenUnterfeldDef, feldDefFuer, situationsFeldDefFuer, _listenTypLabel, SCHEMA_VERSION_AKTUELL, ALT_LABEL_REGISTER,
  // Umbauplan "Englisch vor v1", Plan-Commit 3 (Depot-Migration Schema 80->81, KENNUNG-MAPPING:BEGIN/END-Region)
  // typeof-abgesichert (nicht als Kurzform): eine ALTE Kern-Fassung (git show <hash>:vivodepot.html),
  // von A/B-Vergleichstests geladen, kennt diese Konstanten noch nicht -- eine Kurzform {NAME} wirft
  // dort ReferenceError statt undefined zu liefern (gemessen: 7 A/B-Tests rot, vor dieser Absicherung).
  KENNUNG_MAPPING: (typeof KENNUNG_MAPPING !== 'undefined' ? KENNUNG_MAPPING : undefined),
  FORMAT_SCHLUESSEL_MAPPING: (typeof FORMAT_SCHLUESSEL_MAPPING !== 'undefined' ? FORMAT_SCHLUESSEL_MAPPING : undefined),
  _kennungenNachschlageBauen: (typeof _kennungenNachschlageBauen !== 'undefined' ? _kennungenNachschlageBauen : undefined),
  _kennungenElementUmschreiben: (typeof _kennungenElementUmschreiben !== 'undefined' ? _kennungenElementUmschreiben : undefined),
  _sektorenKennungenUmschreiben: (typeof _sektorenKennungenUmschreiben !== 'undefined' ? _sektorenKennungenUmschreiben : undefined),
  _nebenablagenKennungenUmschreiben: (typeof _nebenablagenKennungenUmschreiben !== 'undefined' ? _nebenablagenKennungenUmschreiben : undefined),
  _logikModulKennungenUmschreiben: (typeof _logikModulKennungenUmschreiben !== 'undefined' ? _logikModulKennungenUmschreiben : undefined),
  // Doppel-Knopf-Regression (21.07.2026): die Dialoge selbst prüfbar machen
  ui, _dateiNameErfragen, flowSubDepotNachAnker, flowSubDepotAushaengen,
  BUILD_VERSION, SCHALEN_STAND,   // F2: _swCacheStandFuellen entfallen (Werkstatt-Labels weg)
  // Seite „Über und Hinweise" (1.11.2026), die an die Stelle der App-Fußzeile tritt. typeof-abgesichert: ein historischer Kern (KERN_HTML_PATH) kennt sie nicht.
  staleBandAktualisieren: (typeof staleBandAktualisieren !== 'undefined' ? staleBandAktualisieren : undefined),
  renderUeberHinweise: (typeof renderUeberHinweise !== 'undefined' ? renderUeberHinweise : undefined),
  oeffneUeberHinweise: (typeof oeffneUeberHinweise !== 'undefined' ? oeffneUeberHinweise : undefined),
  // Volle Versionsnummer v1.0.<Fassung> (VERSION-OHNE-FASSUNGSNUMMER, 21.11.2026); ein historischer Kern kennt sie nicht.
  fassungAnzeige: (typeof fassungAnzeige !== 'undefined' ? fassungAnzeige : undefined),
  _ueberHinweiseAbschnitteHTML: (typeof _ueberHinweiseAbschnitteHTML !== 'undefined' ? _ueberHinweiseAbschnitteHTML : undefined),
  _ueberStandardsHTML: (typeof _ueberStandardsHTML !== 'undefined' ? _ueberStandardsHTML : undefined),
  _ueberNachweiseHTML: (typeof _ueberNachweiseHTML !== 'undefined' ? _ueberNachweiseHTML : undefined),
  herkunftsortHTML: (typeof herkunftsortHTML !== 'undefined' ? herkunftsortHTML : undefined),
  ueberHinweiseVorDepotZeileHTML: (typeof ueberHinweiseVorDepotZeileHTML !== 'undefined' ? ueberHinweiseVorDepotZeileHTML : undefined),
  ueberHinweiseVorDepotZeigen: (typeof ueberHinweiseVorDepotZeigen !== 'undefined' ? ueberHinweiseVorDepotZeigen : undefined),
  // A70 (31.07.2026) — proaktive Stale-Cache-Warnung: Kern-Vergleich, die Prüfung und der DOM-anhängende Aufruf
  _staleCacheGeneration, _staleCacheWarnungPruefen, _staleCacheWarnungAnzeigen,
  // Datums-Helfer + Versions-Hinweis (Teil 3) — geteilt von der Dokument-Ebene (1b: Erinnerungs-Modell abgelöst)
  BUILD_DATUM, AKTUALISIERUNGEN_LINK: (typeof _markeAktualisierungen === 'function' ? _markeAktualisierungen()
    : (typeof AKTUALISIERUNGEN_LINK !== 'undefined' ? AKTUALISIERUNGEN_LINK : undefined)), VERSION_HINWEIS_SCHWELLE_TAGE, ERINNERUNG_TERMIN_FENSTER_TAGE,
  _erIsoVon, _erParseIso, _erTageBis, _erDatumPlusMonate,
  versionAlterTage, versionHinweisFaellig,
  // Ampel-Status (grün/gelb/rot) — übernommen aus beta.16, jetzt auf der Dokument-Ebene (1b: erinnerungAmpelStatus → dokumentAmpelStatus)
  ERINNERUNG_AMPEL_GELB_PUFFER_MONATE,
  dokumentAmpelStatus,
  // Dokument-Ebene (U2-ADR-014) — Datenmodell + Migration (Stufe 2, Einheit 1)
  DOKUMENT_QUELLEN, DOKUMENT_FELDER_SETZBAR,
  _dokumenteRoot, _dokumentFelderNormalisieren,
  dokumentLesen, dokumentAnlegen, dokumentSetzen, dokumentAlsGeprueft, dokumentLoeschen,
  dokumentFelder, dokumentAmpel, depotNormalisieren,
  // Zug 3 (17.08.2026): Bereichs-Rettung und M1 generisch
  _bereicheVerwaisteRetten, feldGueltigkeitLesen, feldGueltigkeitSetzen, feldGiltAm,
  // M1 (18.08.2026): die Marke laeuftAb an der Felddefinition
  FELD_MARKEN_ERLAUBT, feldMarkenPruefen, feldHatMarke,
  // M1 Zug 2/3 (18.08.2026): Eingabe und Vorschlag
  feldGueltigkeitZeileHTML, feldGueltigkeitVorschlag,
  // Nachfolge-ADR zu U2-ADR-314 (12.12.2026): die Zahlen stehen am Feld; die alten Namen kennt nur ein historischer Kern.
  _ausweisGueltigkeitVorschlagWert: (typeof _ausweisGueltigkeitVorschlagWert !== 'undefined' ? _ausweisGueltigkeitVorschlagWert : undefined),
  FELD_VORSCHLAG_REGELN: (typeof FELD_VORSCHLAG_REGELN !== 'undefined' ? FELD_VORSCHLAG_REGELN : undefined),
  _gueltigkeitVorschlagMonate: (typeof _gueltigkeitVorschlagMonate !== 'undefined' ? _gueltigkeitVorschlagMonate : undefined),
  _feldGueltigkeitRegel: (typeof _feldGueltigkeitRegel !== 'undefined' ? _feldGueltigkeitRegel : undefined),
  // U2-ADR-167 — die leise Prüf-Rhythmus-Änderung. Guard wie fassungenVergleichen: ein
  // historischer Kern (docx-streichung-gegenprobe.test.js) kennt sie noch nicht.
  feldPruefIntervallHinweisHTML: (typeof feldPruefIntervallHinweisHTML !== 'undefined' ? feldPruefIntervallHinweisHTML : undefined),
  // U2-ADR-168 — Rücknahme Stufe A/B. Gleicher Guard-Grund.
  importierteVorlagenUebersicht: (typeof importierteVorlagenUebersicht !== 'undefined' ? importierteVorlagenUebersicht : undefined),
  vorlagenAnzeigeOrdnen: (typeof vorlagenAnzeigeOrdnen !== 'undefined' ? vorlagenAnzeigeOrdnen : undefined),
  vorlageWerteLeeren: (typeof vorlageWerteLeeren !== 'undefined' ? vorlageWerteLeeren : undefined),
  // U2-ADR-169 — Bereichssatz-Auswahl im Anlage-Weg. Gleicher Guard-Grund.
  _bereichssatzAuswahlHTML: (typeof _bereichssatzAuswahlHTML !== 'undefined' ? _bereichssatzAuswahlHTML : undefined),
  _ankerAusIdentitaetFinalisieren: (typeof _ankerAusIdentitaetFinalisieren !== 'undefined' ? _ankerAusIdentitaetFinalisieren : undefined),
  _depotIdentitaetUndPasswortAbfragen: (typeof _depotIdentitaetUndPasswortAbfragen !== 'undefined' ? _depotIdentitaetUndPasswortAbfragen : undefined),
  // M1 Zug 5 (18.08.2026): die EINE Auflösung „geltender Rohwert"
  feldRohwert, feldRohwertSetzen,
  // M1 Zug 6: die Herkunft reist mit
  feldGueltigkeitHerkunft, _gueltigkeitStempelSchluessel,
  // Nachtrag „Vier Häufungen" (17.08.2026): was ein Bereich kann, als Eigenschaft
  BEREICH_MERKMALE_ERLAUBT, BEREICH_ROLLEN_ERLAUBT, bereichMerkmalePruefen, bereichRollenPruefen,
  bereichKann, bereichRolle, bereichFeldHatRolle,
  // U2-ADR-269 (04.09.2026): Listenzeilen-Form der Rollen, typeof-abgesichert (neuer Export)
  bereichListenUnterfeldHatRolle: (typeof bereichListenUnterfeldHatRolle !== 'undefined' ? bereichListenUnterfeldHatRolle : undefined),
  // Nachtrag Teil B (17.08.2026): das Prüfblatt liest auch Feldwerte
  prueftermineFelder, prueftermineAlle, feldAlsGeprueft, prueftermineSpringeZuFeld,
  _feldTerminId, _feldTerminZerlegen, _feldTerminName,
  // Glied 5 (17.08.2026): EIN Einlassweg für alle Register
  EINLASS_REGISTER, modulEinlassen, eingelasseneModule,
  _modulAnzeigeName: (typeof _modulAnzeigeName === 'function' ? _modulAnzeigeName : undefined),
  _modulWirkung: (typeof _modulWirkung === 'function' ? _modulWirkung : undefined),
  _istEigeneMarkeInhalt: (typeof _istEigeneMarkeInhalt === 'function' ? _istEigeneMarkeInhalt : undefined),
  // U2-ADR-258 (04.09.2026): die Herkunft eines Moduls reist bis zum Empfaenger. typeof-Absicherung,
  // damit ein Bestandstest gegen eine aeltere Kern-Fassung (KERN_HTML_PATH) nicht bricht.
  modulHerkunftStand: (typeof modulHerkunftStand !== 'undefined' ? modulHerkunftStand : undefined),
  modulHerkunftBerechnen: (typeof modulHerkunftBerechnen !== 'undefined' ? modulHerkunftBerechnen : undefined),
  modulHerkunftGiltAlsGeprueft: (typeof modulHerkunftGiltAlsGeprueft !== 'undefined' ? modulHerkunftGiltAlsGeprueft : undefined),
  modulHerkunftOhnePruefung: (typeof modulHerkunftOhnePruefung !== 'undefined' ? modulHerkunftOhnePruefung : undefined),
  modulHerkunftAnzahl: (typeof modulHerkunftAnzahl !== 'undefined' ? modulHerkunftAnzahl : undefined),
  modulHerkunftSatz: (typeof modulHerkunftSatz !== 'undefined' ? modulHerkunftSatz : undefined),
  modulHerkunftFussText: (typeof modulHerkunftFussText !== 'undefined' ? modulHerkunftFussText : undefined),
  // U2-ADR-259 (04.09.2026): die zweite Angabe auf demselben Weg (Stand/moduleVersion statt
  // Herkunft), gleiche typeof-Absicherung gegen einen aelteren Kern-Stand.
  moduleStandBerechnen: (typeof moduleStandBerechnen !== 'undefined' ? moduleStandBerechnen : undefined),
  moduleStandAnzahl: (typeof moduleStandAnzahl !== 'undefined' ? moduleStandAnzahl : undefined),
  moduleStandSatz: (typeof moduleStandSatz !== 'undefined' ? moduleStandSatz : undefined),
  moduleStandFussText: (typeof moduleStandFussText !== 'undefined' ? moduleStandFussText : undefined),
  vorDepotKonfigurationLeer: (typeof vorDepotKonfigurationLeer !== 'undefined' ? vorDepotKonfigurationLeer : undefined),
  vorDepotKonfigurationLaden: (typeof vorDepotKonfigurationLaden !== 'undefined' ? vorDepotKonfigurationLaden : undefined),
  vorDepotKonfigurationAnwenden: (typeof vorDepotKonfigurationAnwenden !== 'undefined' ? vorDepotKonfigurationAnwenden : undefined),
  modulEinlassenGeprueft: (typeof modulEinlassenGeprueft !== 'undefined' ? modulEinlassenGeprueft : undefined),
  // Signierstelle unter v3 (12.12.2026, tests/signierstelle-v3.test.js)
  _signierstelleVermerkPruefen: (typeof _signierstelleVermerkPruefen !== 'undefined' ? _signierstelleVermerkPruefen : undefined),
  _cidSchluesselLesen: (typeof _cidSchluesselLesen !== 'undefined' ? _cidSchluesselLesen : undefined),
  // Kaufbeleg (16.12.2026): Formprüfung, Probe gegen den Vorrat der Signierstelle
  _kaufbelegFormPruefen: (typeof _kaufbelegFormPruefen !== 'undefined' ? _kaufbelegFormPruefen : undefined),
  _kaufbelegPruefen: (typeof _kaufbelegPruefen !== 'undefined' ? _kaufbelegPruefen : undefined),
  _kaufbelegPflichtLesen: (typeof _kaufbelegPflichtLesen !== 'undefined' ? _kaufbelegPflichtLesen : undefined),
  modulBelegVerlust: (typeof modulBelegVerlust !== 'undefined' ? modulBelegVerlust : undefined),
  _ohneKaufbeleg: (typeof _ohneKaufbeleg !== 'undefined' ? _ohneKaufbeleg : undefined),
  RUECKGABE_LISTE: (typeof RUECKGABE_LISTE !== 'undefined' ? RUECKGABE_LISTE : undefined),
  KAUFBELEG_ANBIETERTYP: (typeof KAUFBELEG_ANBIETERTYP !== 'undefined' ? KAUFBELEG_ANBIETERTYP : undefined),
  // Schutz-Wagen S1 (04.10.2026): Ladeprüfung aller Modultypen.
  _depotModuleBelegPruefen: (typeof _depotModuleBelegPruefen !== 'undefined' ? _depotModuleBelegPruefen : undefined),
  modulBelegGeprueft: (typeof modulBelegGeprueft !== 'undefined' ? modulBelegGeprueft : undefined),
  vorlageWiderruf: (typeof vorlageWiderruf === 'function' ? vorlageWiderruf : undefined),
  _checkStoredProofs: (typeof _checkStoredProofs === 'function' ? _checkStoredProofs : undefined),
  // E4 (04.10.2026): alte Ab-Werk-Kopien beim Öffnen ersetzen.
  _alteAbWerkKopienErsetzen: (typeof _alteAbWerkKopienErsetzen !== 'undefined' ? _alteAbWerkKopienErsetzen : undefined),
  _abWerkErsetztNamenSetzen: (n) => { _abWerkErsetztNamen = n; },
  abWerkErsetztHinweisZeigen: (typeof abWerkErsetztHinweisZeigen !== 'undefined' ? abWerkErsetztHinweisZeigen : undefined),
  ABWERK_FRUEHERE_FASSUNGEN_KERN: (typeof ABWERK_FRUEHERE_FASSUNGEN_KERN !== 'undefined' ? ABWERK_FRUEHERE_FASSUNGEN_KERN : undefined),
  // HAFTUNG-SPRACHGRENZE (06.10.2026): Rücknahme-Liste und die Erkennung der früheren Fassung, deren Schutztexte gelten.
  ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN: (typeof ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN !== 'undefined' ? ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN : undefined),
  _abWerkFruehereSchutz: (m) => (typeof _ABWERK_FRUEHER_SCHUTZ !== 'undefined' && !!_ABWERK_FRUEHER_SCHUTZ && _ABWERK_FRUEHER_SCHUTZ.has(m)),
  _pruefstufeFuerModul: (typeof _pruefstufeFuerModul === 'function' ? _pruefstufeFuerModul : undefined),
  _prueferGeltung: (typeof _prueferGeltung === 'function' ? _prueferGeltung : undefined),
  _geltungPasst: (typeof _geltungPasst === 'function' ? _geltungPasst : undefined),
  _istPrueferUnterTreuhand: (typeof _istPrueferUnterTreuhand === 'function' ? _istPrueferUnterTreuhand : undefined),
  _originaleSummeKern: (typeof _originaleSummeKern === 'function' ? _originaleSummeKern : undefined),
  _vorDepotModulInsDepotUebernehmen: (typeof _vorDepotModulInsDepotUebernehmen !== 'undefined' ? _vorDepotModulInsDepotUebernehmen : undefined),
  // U2-ADR-252 Teil 2 (04.09.2026) — Halter statt direkter Export, dasselbe Muster wie
  // _subSelbstUmschlagHalter: das Ergebnis von vorDepotKonfigurationAnwenden() lebt in einer
  // modul-privaten let-Variable, nicht auf dem Export-Objekt.
  _vorDepotZielGecachtHalter: (typeof _vorDepotZielGecached !== 'undefined' ? (() => _vorDepotZielGecached) : undefined),
  // U2-ADR-404 (12.09.2026) — Provisionierung verdrahtet mit K9/Weg 2 (vorlage-Zertifikate).
  _vorDepotVorlagenZertifikatePlanHalter: (typeof _vorDepotVorlagenZertifikatePlan !== 'undefined' ? (() => _vorDepotVorlagenZertifikatePlan) : undefined),
  _vorDepotVorlagenZertifikateBerichte: (typeof _vorDepotVorlagenZertifikateBerichte !== 'undefined' ? (() => _vorDepotVorlagenZertifikateBerichte) : undefined),
  _istVorlagenZertifikat: (typeof _istVorlagenZertifikat !== 'undefined' ? _istVorlagenZertifikat : undefined),
  _vorlagenZertifikatPlanAnwenden: (typeof _vorlagenZertifikatPlanAnwenden !== 'undefined' ? _vorlagenZertifikatPlanAnwenden : undefined),
  _vorlagenPlanDefinitionenAnwenden: (typeof _vorlagenPlanDefinitionenAnwenden !== 'undefined' ? _vorlagenPlanDefinitionenAnwenden : undefined),
  // A437 (21.08.2026): der Gleichheitsbegriff der fuenf Einlass-Register.
  _einbettenMitFassung, _modulAnbieterKennung,
  // Glied 7 (18.08.2026): der Format-Kanal als BESCHREIBUNG (U2-ADR-146)
  FORMAT_LESER, leserAufloesen, leserKennungHeute, formatModulPruefen, formatModulZuImportKanal, formatModulZuExportKanal,
  formatModulEinbetten, alleImportFormate, alleExportFormate, importFormatFuerId, exportFormatFuerId,
  FORMAT_MODUL_SCHLUESSEL,   // U2-ADR-255 (Auftrag, 04.09.2026) — derselbe Name wie die Zeile darüber, kein Guard nötig
  // U2-ADR-465 Nachtrag (W6, 04.11.2026): die Vorprüfung; typeof, weil der Harnisch auch ältere Kerne lädt.
  formatPruefungFormPruefen: (typeof formatPruefungFormPruefen !== 'undefined' ? formatPruefungFormPruefen : undefined),
  formatMusterUebersetzen: (typeof formatMusterUebersetzen !== 'undefined' ? formatMusterUebersetzen : undefined),
  formatVorpruefung: (typeof formatVorpruefung !== 'undefined' ? formatVorpruefung : undefined),
  // 17.12.2026: Teil ausgabewerte am Format-Modul (tests/format-ausgabewerte.test.js)
  ausgabeformat: (typeof ausgabeformat !== 'undefined' ? ausgabeformat : undefined),
  ausgabeformatZeichenErsetzen: (typeof ausgabeformatZeichenErsetzen !== 'undefined' ? ausgabeformatZeichenErsetzen : undefined),
  AUSGABEWERTE_VERWORFEN: (typeof AUSGABEWERTE_VERWORFEN !== 'undefined' ? AUSGABEWERTE_VERWORFEN : undefined),
  _formatAusgabewerteAnwenden: (typeof _formatAusgabewerteAnwenden !== 'undefined' ? _formatAusgabewerteAnwenden : undefined),
  AUSGABEWERTE_ZEICHENSAETZE: (typeof AUSGABEWERTE_ZEICHENSAETZE !== 'undefined' ? AUSGABEWERTE_ZEICHENSAETZE : undefined),
  /* U2-ADR-257 (Auftrag, 04.09.2026) — die Schreibseite. ALS typeof-Ausdruck: dieser
     Harnisch laedt auch KERNE AUS AELTEREN COMMITS (s. den Absatz weiter unten), und dort
     gibt es diese Namen nicht — ein blosser Name wuerfe dort "is not defined" und risse eine
     fremde Probe mit. Genau dieser Vergleich mit einem aelteren Kern ist der Byte-Beweis der
     Rueckwaertskompatibilitaet in tests/u2-adr-257-format-schreiber.test.js. */
  FORMAT_SCHREIBER: (typeof FORMAT_SCHREIBER !== 'undefined') ? FORMAT_SCHREIBER : undefined,
  _formatListenZeilen: (typeof _formatListenZeilen !== 'undefined') ? _formatListenZeilen : undefined,
  FORMAT_SCHREIBER_STANDARD: (typeof FORMAT_SCHREIBER_STANDARD !== 'undefined') ? FORMAT_SCHREIBER_STANDARD : undefined,
  schreiberAufloesen: (typeof schreiberAufloesen !== 'undefined') ? schreiberAufloesen : undefined,
  schreiberKennungHeute: (typeof schreiberKennungHeute !== 'undefined') ? schreiberKennungHeute : undefined,
  _objektAlsXmlDokument: (typeof _objektAlsXmlDokument !== 'undefined') ? _objektAlsXmlDokument : undefined,
  // Nachtrag zu U2-ADR-257 (04.11.2026): csv@1
  _formatPfadLesen, _formatUnterPfad,
  // Standard-Dokument-Listen (U2-ADR-014, Stufe 2/Einheit 2) — reine Registry-Leser
  SEKTOREN, standardDokumenteFuer, alleStandardDokumente,
  /* Die Herkunftssprache einer Modul-Beschriftung (1.0a, 22.08.2026).
     ALS typeof-Ausdruck und nicht als blosser Name: dieser Harnisch laedt auch
     KERNE AUS AELTEREN COMMITS (tests/docx-streichung-gegenprobe.test.js gegen
     den Stand vor der Streichung). Ein blosser Name wirft dort "is not defined"
     und reisst eine Probe mit, die mit dieser Sache nichts zu tun hat.
     KEINE BACKTICKS HIER: dieser Kommentar steht INNERHALB des Template-Strings
     EXPORT_HOOK — ein Backtick beendet ihn, und load-kern.js laedt nicht mehr.
     Beim Bau genau so passiert. */
  _MODUL_SPRACHE_FORM: (typeof _MODUL_SPRACHE_FORM !== 'undefined') ? _MODUL_SPRACHE_FORM : undefined,
  _modulTraegtBeschriftung: (typeof _modulTraegtBeschriftung !== 'undefined') ? _modulTraegtBeschriftung : undefined,
  _modulSpracheGrund: (typeof _modulSpracheGrund !== 'undefined') ? _modulSpracheGrund : undefined,
  // Schnitt Glied 6 (23.08.2026, 1.4b) — typeof-geschuetzt wie oben.
  _istSprachvariantenObjekt: (typeof _istSprachvariantenObjekt !== 'undefined') ? _istSprachvariantenObjekt : undefined,
  _sprachvarianteRepraesentativ: (typeof _sprachvarianteRepraesentativ !== 'undefined') ? _sprachvarianteRepraesentativ : undefined,
  _templateLabelAktiv: (typeof _templateLabelAktiv !== 'undefined') ? _templateLabelAktiv : undefined,
  // Posten 3/1.1b (22.08.2026) — typeof-geschuetzt wie oben: der Harnisch laedt auch Kerne aus
  // aelteren Commits, die die Funktion noch nicht kennen.
  _istBereichLabelKennung: (typeof _istBereichLabelKennung !== 'undefined') ? _istBereichLabelKennung : undefined,
  // Auftrag (10.09.2026) — dieselbe typeof-Absicherung: die drei neuen Kennung-Prüfer
  // (Sektion, Feld/UnterFeld, Option) tragen dieselbe eingebaute-Bereich-Grenze wie
  // _istBereichLabelKennung oben, s. dessen Kopf-Kommentare in vivodepot.html.
  _istSektionLabelKennung: (typeof _istSektionLabelKennung !== 'undefined') ? _istSektionLabelKennung : undefined,
  _istModulfeldKennung: (typeof _istModulfeldKennung !== 'undefined') ? _istModulfeldKennung : undefined,
  _istModuloptionKennung: (typeof _istModuloptionKennung !== 'undefined') ? _istModuloptionKennung : undefined,
  // Auftrag „notiz bleibt Notiz" (10.09.2026) — vierter Spiegel, dieselbe
  // typeof-Absicherung: bereichId.feldId.label für ein fest benanntes bereichsErsatz-Feld.
  // KEINE Backticks in diesem Kommentar (EXPORT_HOOK ist selbst ein Template-Literal, s. oben —
  // ein unescapter Backtick hier beendet es vorzeitig, real getroffen beim ersten Anlauf).
  _istBereichsErsatzFeldKennung: (typeof _istBereichsErsatzFeldKennung !== 'undefined') ? _istBereichsErsatzFeldKennung : undefined,
  _istClusterLabelKennung: (typeof _istClusterLabelKennung !== 'undefined') ? _istClusterLabelKennung : undefined,
  // Bereiche als fuenftes Einlass-Register (A389, 20.08.2026)
  BEREICH_IDS_EINGEBAUT, BEREICHS_MODUL_VERWORFEN, bereichsModulPruefen, bereichsModulEinbetten,
  // Stufe 2 (09.09.2026) — die eingebauten Bereiche als Templates, neben ihren IDs.
  // typeof-abgesichert wie die Nachbarn: der Harnisch laedt auch aeltere Kern-Staende.
  BEREICH_QUELLEN_EINGEBAUT: (typeof BEREICH_QUELLEN_EINGEBAUT !== 'undefined' ? BEREICH_QUELLEN_EINGEBAUT : undefined),
  _bereichsModuleAusDepotAnmelden, bereicheAlle, _sektorIndexNeuBauen,
  // typeof-abgesichert wie die Nachbarn (Seitenleiste U-3): der Harnisch laedt auch aeltere Kern-Staende ohne diese Funktion.
  sektorAngabenZahl: (typeof sektorAngabenZahl === 'function' ? sektorAngabenZahl : undefined),
  // Eintragebereich (S.4c): die Wahl der offenen Rubrik je Bereich; typeof-abgesichert für ältere Kern-Stände.
  eintragebereichRubrikSetzen: (typeof eintragebereichRubrikSetzen === 'function' ? eintragebereichRubrikSetzen : undefined),
  eintragebereichDetailSetzen: (typeof eintragebereichDetailSetzen === 'function' ? eintragebereichDetailSetzen : undefined),
  eintragebereichHTML: (typeof eintragebereichHTML === 'function' ? eintragebereichHTML : undefined),
  // typeof-abgesichert wie die Nachbarn: der Harnisch laedt auch aeltere Kern-Staende, die
  // diese (neuere) Funktion noch nicht kennen (gefunden 17.09.2026, docx-streichung-gegenprobe
  // laedt einen historischen Kern-Stand ueber KERN_HTML_PATH).
  _bereichLabelText: (typeof _bereichLabelText !== 'undefined' ? _bereichLabelText : undefined),
  // Der KATALOG neben der Anzeige (16.09.2026, tools/altbestand-vier-produkte-messen.js): was ein
  // Produkt kennt, auch wo es den Bereich nicht zeigt. typeof-geschuetzt, der Harnisch laedt auch
  // aeltere Kerne. KEINE Backticks in diesem Kommentar.
  _bereicheImKatalog: (typeof _bereicheImKatalog !== 'undefined') ? _bereicheImKatalog : undefined,
  _sektorAusKatalog: (typeof _sektorAusKatalog !== 'undefined') ? _sektorAusKatalog : undefined,
  // Vivodepots eigene Treuhand-Kette ist intern (16.09.2026) — typeof-geschuetzt wie oben.
  EIGENE_AUSGABESTELLEN: (typeof EIGENE_AUSGABESTELLEN !== 'undefined') ? EIGENE_AUSGABESTELLEN : undefined,
  _istEigeneTreuhandKette: (typeof _istEigeneTreuhandKette !== 'undefined') ? _istEigeneTreuhandKette : undefined,
  // Der Rückfall in derselben Sprache (16.09.2026) — typeof-geschuetzt wie oben.
  TEXTSATZ_RUECKFAELLE: (typeof TEXTSATZ_RUECKFAELLE !== 'undefined') ? TEXTSATZ_RUECKFAELLE : undefined,
  _textsatzRueckfall: (typeof _textsatzRueckfall !== 'undefined') ? _textsatzRueckfall : undefined,
  // U2-ADR-348 (vorläufig, 07.09.2026) — Struktur-Achse, Tausch statt Ergänzung.
  // typeof-abgesichert: der Harnisch laedt auch Kerne aus aelteren Commits, die diese Namen
  // noch nicht kennen.
  AB_WERK_BEREICHE_BEKANNT: (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : undefined,
  _abWerkModulKennungen: (typeof _abWerkModulKennungen !== 'undefined') ? _abWerkModulKennungen : undefined,
  _abWerkMerkmalNeuSetzen: (typeof _abWerkMerkmalNeuSetzen !== 'undefined') ? _abWerkMerkmalNeuSetzen : undefined,
  _bereichIdsErsetztHalter: (typeof _BEREICH_IDS_ERSETZT !== 'undefined') ? (() => _BEREICH_IDS_ERSETZT) : undefined,
  _bereichIdsAusErsatzHalter: (typeof _BEREICH_IDS_AUS_ERSATZ !== 'undefined') ? (() => _BEREICH_IDS_AUS_ERSATZ) : undefined,
  // U2-ADR-246 (04.09.2026) — Situationen andockbar, wörtlicher Spiegel der Zeile darüber.
  // typeof-abgesichert: der Harnisch laedt auch Kerne aus aelteren Commits, die diese Namen
  // noch nicht kennen.
  SITUATION_IDS_EINGEBAUT: (typeof SITUATION_IDS_EINGEBAUT !== 'undefined') ? SITUATION_IDS_EINGEBAUT : undefined,
  SITUATIONEN_MODUL_VERWORFEN: (typeof SITUATIONEN_MODUL_VERWORFEN !== 'undefined') ? SITUATIONEN_MODUL_VERWORFEN : undefined,
  situationsModulPruefen: (typeof situationsModulPruefen !== 'undefined') ? situationsModulPruefen : undefined,
  situationsModulEinbetten: (typeof situationsModulEinbetten !== 'undefined') ? situationsModulEinbetten : undefined,
  _situationsModuleAusDepotAnmelden: (typeof _situationsModuleAusDepotAnmelden !== 'undefined') ? _situationsModuleAusDepotAnmelden : undefined,
  situationenAlle: (typeof situationenAlle !== 'undefined') ? situationenAlle : undefined,
  HILFE_THEMEN: (typeof HILFE_THEMEN !== 'undefined') ? HILFE_THEMEN : undefined,
  hilfeThemaModell: (typeof hilfeThemaModell !== 'undefined') ? hilfeThemaModell : undefined,
  hilfeUebersichtModell: (typeof hilfeUebersichtModell !== 'undefined') ? hilfeUebersichtModell : undefined,
  hilfeThemaHTML: (typeof hilfeThemaHTML !== 'undefined') ? hilfeThemaHTML : undefined,
  hilfeUebersichtHTML: (typeof hilfeUebersichtHTML !== 'undefined') ? hilfeUebersichtHTML : undefined,
  hilfeOverlayHTML: (typeof hilfeOverlayHTML !== 'undefined') ? hilfeOverlayHTML : undefined,
  _situationIndexNeuBauen: (typeof _situationIndexNeuBauen !== 'undefined') ? _situationIndexNeuBauen : undefined,
  // U2-ADR-435 (19.09.2026) — Angehörigen-Vorlagen, wörtlicher Spiegel der Situationen-Zeilen
  // direkt oberhalb. typeof-abgesichert wie dort: der Harnisch lädt auch ältere Commits.
  angehoerigenVorlagePruefen: (typeof angehoerigenVorlagePruefen !== 'undefined') ? angehoerigenVorlagePruefen : undefined,
  _angehoerigenVorlagenAusDepotAnmelden: (typeof _angehoerigenVorlagenAusDepotAnmelden !== 'undefined') ? _angehoerigenVorlagenAusDepotAnmelden : undefined,
  angehoerigenSituationenAlle: (typeof angehoerigenSituationenAlle !== 'undefined') ? angehoerigenSituationenAlle : undefined,
  _angSituationen: (typeof _angSituationen !== 'undefined') ? _angSituationen : undefined,
  _angSituationById: (typeof _angSituationById !== 'undefined') ? _angSituationById : undefined,
  _kreisBausteinZeileHTML: (typeof _kreisBausteinZeileHTML !== 'undefined') ? _kreisBausteinZeileHTML : undefined,
  _kreisZeileHTML: (typeof _kreisZeileHTML !== 'undefined') ? _kreisZeileHTML : undefined,
  oeffneAngehoerigenBlatt: (typeof oeffneAngehoerigenBlatt !== 'undefined') ? oeffneAngehoerigenBlatt : undefined,
  angehoerigenBlattZurueck: (typeof angehoerigenBlattZurueck !== 'undefined') ? angehoerigenBlattZurueck : undefined,
  get aktiverAngBlattId() { return (typeof aktiverAngBlattId !== 'undefined') ? aktiverAngBlattId : undefined; },
  AB_WERK_ANGEHOERIGEN_QUELLEN: (typeof AB_WERK_ANGEHOERIGEN_QUELLEN !== 'undefined') ? AB_WERK_ANGEHOERIGEN_QUELLEN : undefined,
  ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN: (typeof ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN !== 'undefined') ? ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN : undefined,
  // Wörtlicher Spiegel von _sektorIndexHalter (s. dort): SITUATION_BY_ID ist seit U2-ADR-246
  // eine let-Bindung. Der Wert-Export (Zeile ~394) bleibt der Schnappschuss der eingebauten
  // zehn; wer den LAUFENDEN Index nach dem Andocken braucht, nimmt diesen Getter.
  _situationIndexHalter: (typeof SITUATION_BY_ID !== 'undefined') ? (() => SITUATION_BY_ID) : undefined,
  // U2-ADR-250 (04.09.2026) — Assistenten andockbar, wörtlicher Spiegel der Situationen-Zeilen
  // direkt darüber. typeof-abgesichert, derselbe Grund.
  WIZARD_IDS_EINGEBAUT: (typeof WIZARD_IDS_EINGEBAUT !== 'undefined') ? WIZARD_IDS_EINGEBAUT : undefined,
  WIZARDS_MODUL_VERWORFEN: (typeof WIZARDS_MODUL_VERWORFEN !== 'undefined') ? WIZARDS_MODUL_VERWORFEN : undefined,
  wizardsModulPruefen: (typeof wizardsModulPruefen !== 'undefined') ? wizardsModulPruefen : undefined,
  wizardsModulEinbetten: (typeof wizardsModulEinbetten !== 'undefined') ? wizardsModulEinbetten : undefined,
  _wizardsModuleAusDepotAnmelden: (typeof _wizardsModuleAusDepotAnmelden !== 'undefined') ? _wizardsModuleAusDepotAnmelden : undefined,
  wizardsAlle: (typeof wizardsAlle !== 'undefined') ? wizardsAlle : undefined,
  _wizardIndexNeuBauen: (typeof _wizardIndexNeuBauen !== 'undefined') ? _wizardIndexNeuBauen : undefined,
  // Wörtlicher Spiegel von _situationIndexHalter (s. dort): WIZARD_BY_ID ist seit U2-ADR-250
  // eine let-Bindung. Der Wert-Export (Zeile ~422) bleibt der Schnappschuss der eingebauten
  // sieben; wer den LAUFENDEN Index nach dem Andocken braucht, nimmt diesen Getter.
  _wizardIndexHalter: (typeof WIZARD_BY_ID !== 'undefined') ? (() => WIZARD_BY_ID) : undefined,
  // U2-ADR-251 (04.09.2026) — Ereignis-Achse andockbar, wörtlicher Spiegel der Assistenten-
  // Zeilen direkt darüber. typeof-abgesichert, derselbe Grund. Kein eigener Index-Halter: die
  // Ereignis-Achse hat kein *_BY_ID-Gegenstück (kein natürliches Einzel-Schlüssel-Feld, s.
  // Kopfkommentar bei ereignisAchseModulPruefen im Kern).
  // U2-ADR-253 (Paket 3, Commit A) — reservierter Namensraum, wörtlicher Spiegel von
  // BEREICH_IDS_EINGEBAUT/SITUATION_IDS_EINGEBAUT/WIZARD_IDS_EINGEBAUT, hier bislang NEU.
  EREIGNIS_ACHSE_TRIPEL_EINGEBAUT: (typeof EREIGNIS_ACHSE_TRIPEL_EINGEBAUT !== 'undefined') ? EREIGNIS_ACHSE_TRIPEL_EINGEBAUT : undefined,
  EREIGNIS_ACHSE_MODUL_VERWORFEN: (typeof EREIGNIS_ACHSE_MODUL_VERWORFEN !== 'undefined') ? EREIGNIS_ACHSE_MODUL_VERWORFEN : undefined,
  ereignisAchseModulPruefen: (typeof ereignisAchseModulPruefen !== 'undefined') ? ereignisAchseModulPruefen : undefined,
  ereignisAchseModulEinbetten: (typeof ereignisAchseModulEinbetten !== 'undefined') ? ereignisAchseModulEinbetten : undefined,
  _ereignisAchseModuleAusDepotAnmelden: (typeof _ereignisAchseModuleAusDepotAnmelden !== 'undefined') ? _ereignisAchseModuleAusDepotAnmelden : undefined,
  ereignisAchseFelderAlle: (typeof ereignisAchseFelderAlle !== 'undefined') ? ereignisAchseFelderAlle : undefined,
  // U2-ADR-187 (01.09.2026) — Bereichs-Identität überlebt ihren Bereich. typeof-geschuetzt: der
  // Harnisch laedt auch Kerne aus aelteren Commits, die diese Namen noch nicht kennen.
  bereicheVerwaisteAlle: (typeof bereicheVerwaisteAlle !== 'undefined') ? bereicheVerwaisteAlle : undefined,
  // Stufe C (14.12.2026): Erweiterung entfernen, Angaben bleiben (tests/ruecknahme-stufe-c.test.js).
  erweiterungEntfernen: (typeof erweiterungEntfernen !== 'undefined') ? erweiterungEntfernen : undefined,
  verwaisteAngabenLoeschen: (typeof verwaisteAngabenLoeschen !== 'undefined') ? verwaisteAngabenLoeschen : undefined,
  _bereichAnzeigenameAusId: (typeof _bereichAnzeigenameAusId !== 'undefined') ? _bereichAnzeigenameAusId : undefined,
  // Sidebar-Cluster-Gruppierung (U2-ADR-171, 25.08.2026) — typeof-abgesichert: historische
  // Kern-Stände (docx-streichung-gegenprobe u.a.) kennen diese Namen noch nicht.
  BEREICH_CLUSTER_ZUORDNUNG: (typeof BEREICH_CLUSTER_ZUORDNUNG !== 'undefined' ? BEREICH_CLUSTER_ZUORDNUNG : typeof _BEREICH_ABLAUF !== 'undefined' ? (_BEREICH_ABLAUF.cluster || {}) : undefined),
  BEREICH_CLUSTER_REIHENFOLGE: (typeof BEREICH_CLUSTER_REIHENFOLGE !== 'undefined' ? BEREICH_CLUSTER_REIHENFOLGE : undefined),
  bereicheNachCluster: (typeof bereicheNachCluster !== 'undefined' ? bereicheNachCluster : undefined),
  bereicheNachClusterSichtbar: (typeof bereicheNachClusterSichtbar !== 'undefined' ? bereicheNachClusterSichtbar : undefined),
  bereichUebersetzt: (typeof bereichUebersetzt !== 'undefined' ? bereichUebersetzt : undefined),
  situationUebersetzt: (typeof situationUebersetzt !== 'undefined' ? situationUebersetzt : undefined),
  nichtUebersetzteZeigenSetzen: (typeof nichtUebersetzteZeigenSetzen !== 'undefined' ? nichtUebersetzteZeigenSetzen : undefined),
  _situationSichtbarInAuswahl: (typeof _situationSichtbarInAuswahl !== 'undefined' ? _situationSichtbarInAuswahl : undefined),
  _anlassSichtbar: (typeof _anlassSichtbar !== 'undefined' ? _anlassSichtbar : undefined),
  // SEKTOR_BY_ID ist seit A389 eine let-Bindung (sie waechst mit angedockten Bereichen).
  // Der Wert-Export oben bleibt fuer die Bestandsaufrufer stehen — er ist der Schnappschuss
  // der eingebauten Zwoelf. Wer den LAUFENDEN Index braucht, nimmt diesen Getter; dieselbe
  // Bauart wie _ankerDatenHalter weiter unten.
  _sektorIndexHalter: () => SEKTOR_BY_ID,
  // Institutions-Arten als fuenfter Andockweg (U2-ADR-142, 17.08.2026)
  INSTITUTION_ART_LABEL, INSTITUTION_ART_EINGEBAUT, INSTITUTION_ART_VERWORFEN,
  institutionsArtModulPruefen, institutionsArtModulEinbetten, _institutionsArtenAusDepotAnmelden,
  institutionsArtLabel, institutionsArtenAlle,
  // Blattformat als elfter Andockweg (Auftrag, 07.09.2026). typeof-abgesichert: ein
  // historischer Kern-Stand (Varianten-Proben u.ae.) kennt diese Namen nicht.
  blattformatModulPruefen: (typeof blattformatModulPruefen !== 'undefined' ? blattformatModulPruefen : undefined),
  blattformatModulEinbetten: (typeof blattformatModulEinbetten !== 'undefined' ? blattformatModulEinbetten : undefined),
  _blattformatModuleAusDepotAnmelden: (typeof _blattformatModuleAusDepotAnmelden !== 'undefined' ? _blattformatModuleAusDepotAnmelden : undefined),
  blattformat: (typeof blattformat !== 'undefined' ? blattformat : undefined),
  felderNurMitWert: (typeof felderNurMitWert !== 'undefined' ? felderNurMitWert : undefined),
  feldNurMitWertUndLeer: (typeof feldNurMitWertUndLeer !== 'undefined' ? feldNurMitWertUndLeer : undefined),
  feldSichtbar: (typeof feldSichtbar !== 'undefined' ? feldSichtbar : undefined),
  // SICHTBARKEIT-KASKADE (03.11.2026): der Geltungsbereich eines Abschnittsfelds; ältere Kern-Stände kennen ihn nicht.
  bereichFelder: (typeof bereichFelder !== 'undefined' ? bereichFelder : undefined),
  bedingungskatalogModulPruefen: (typeof bedingungskatalogModulPruefen !== 'undefined' ? bedingungskatalogModulPruefen : undefined),
  bedingungskatalogModulEinbetten: (typeof bedingungskatalogModulEinbetten !== 'undefined' ? bedingungskatalogModulEinbetten : undefined),
  _bedingungskatalogModuleAusDepotAnmelden: (typeof _bedingungskatalogModuleAusDepotAnmelden !== 'undefined' ? _bedingungskatalogModuleAusDepotAnmelden : undefined),
  bedingungskatalog: (typeof bedingungskatalog !== 'undefined' ? bedingungskatalog : undefined),
  AB_WERK_BEDINGUNGSKATALOG: (typeof AB_WERK_BEDINGUNGSKATALOG !== 'undefined' ? AB_WERK_BEDINGUNGSKATALOG : undefined),
  // Institutions-Branding als sechster Andockweg (A523, 24.08.2026), seit U2-ADR-296
  // (05.09.2026) real verdrahtet (CSS-Custom-Properties + Sektor-Rand bei Fremdmarke).
  // typeof-abgesichert: ein historischer Kern-Stand (docx-streichung-gegenprobe u.ae.) kennt
  // diese Namen noch nicht.
  brandingModulPruefen: (typeof brandingModulPruefen !== 'undefined' ? brandingModulPruefen : undefined),
  brandingModulEinbetten: (typeof brandingModulEinbetten !== 'undefined' ? brandingModulEinbetten : undefined),
  brandingAnwenden: (typeof brandingAnwenden !== 'undefined' ? brandingAnwenden : undefined),
  // Auftrag „Branding anschließen" (07.09.2026) — Fund 1: name/domain waren geprüft,
  // nie angewendet. typeof-abgesichert wie die Geschwister direkt oben.
  _markeName: (typeof _markeName !== 'undefined' ? _markeName : undefined),
  _wortmarkeHTML: (typeof _wortmarkeHTML !== 'undefined' ? _wortmarkeHTML : undefined),
  _enterLoestAus: (typeof _enterLoestAus !== 'undefined' ? _enterLoestAus : undefined),
  _markeKnopfName: (typeof _markeKnopfName !== 'undefined' ? _markeKnopfName : undefined),
  NAV_FLACH_BIS: (typeof NAV_FLACH_BIS !== 'undefined' ? NAV_FLACH_BIS : undefined),   // Navigation A (05.10.2026)
  _feldUmzuegeAnwenden: (typeof _feldUmzuegeAnwenden !== 'undefined' ? _feldUmzuegeAnwenden : undefined),
  // F5 (30.11.2026): Umzugs-Reste; typeof, weil ältere Kerne (opts.htmlPfad) sie nicht tragen.
  umzugsResteModell: (typeof umzugsResteModell !== 'undefined' ? umzugsResteModell : undefined),
  umzugsResteHTML: (typeof umzugsResteHTML !== 'undefined' ? umzugsResteHTML : undefined),
  _feldUmzugKennung: (typeof _feldUmzugKennung !== 'undefined' ? _feldUmzugKennung : undefined),
  FELD_UMZUEGE: (typeof FELD_UMZUEGE !== 'undefined' ? FELD_UMZUEGE : undefined),
  BEREICHE_AUFGELOEST: (typeof BEREICHE_AUFGELOEST !== 'undefined' ? BEREICHE_AUFGELOEST : undefined),   // Befund Z04-VERWEISE-ASSETS
  _aufgeloesterZielbereich: (typeof _aufgeloesterZielbereich !== 'undefined' ? _aufgeloesterZielbereich : undefined),
  _markeDomain: (typeof _markeDomain !== 'undefined' ? _markeDomain : undefined),
  _markePlatzhalterAufloesen: (typeof _markePlatzhalterAufloesen !== 'undefined' ? _markePlatzhalterAufloesen : undefined),
  // 34.7 (Angaben am Herkunftsort): die Ergänzungen der Ausgangsprüfung sind sichtbar, keine stille Reparatur (tests/herkunftsort-invariante.test.js).
  _HERKUNFTSORT_ERGAENZT: (typeof _HERKUNFTSORT_ERGAENZT !== 'undefined' ? _HERKUNFTSORT_ERGAENZT : undefined),
  // A352-Stolperdraht (tests/anker-und-certs-echte-kette.test.js): die Referenz auf den fire-and-forget Boot-Lauf
  // von basisVorlagenVerifizieren() — await V._basisVorlagenBootPromise statt einer geratenen Zeitgrenze.
  _basisVorlagenBootPromise: (typeof _basisVorlagenBootPromise !== 'undefined' ? _basisVorlagenBootPromise : undefined),
  _herkunftsortAusgabe: (typeof _herkunftsortAusgabe !== 'undefined' ? _herkunftsortAusgabe : undefined),
  _beschriftungPlatzhalterAufloesen: (typeof _beschriftungPlatzhalterAufloesen !== 'undefined' ? _beschriftungPlatzhalterAufloesen : undefined),
  _markeAnzeigeAnwenden: (typeof _markeAnzeigeAnwenden !== 'undefined' ? _markeAnzeigeAnwenden : undefined),
  _abWerkBrandingErmitteln: (typeof _abWerkBrandingErmitteln !== 'undefined' ? _abWerkBrandingErmitteln : undefined),
  _AB_WERK_BRANDING: (typeof _AB_WERK_BRANDING !== 'undefined' ? _AB_WERK_BRANDING : undefined),
  erscheinungAnwenden: (typeof erscheinungAnwenden !== 'undefined' ? erscheinungAnwenden : undefined),
  _VD_ERSCHEINUNG_FS_CSS_EIGENSCHAFTEN: (typeof _VD_ERSCHEINUNG_FS_CSS_EIGENSCHAFTEN !== 'undefined' ? _VD_ERSCHEINUNG_FS_CSS_EIGENSCHAFTEN : undefined),
  erscheinungModulPruefen: (typeof erscheinungModulPruefen !== 'undefined' ? erscheinungModulPruefen : undefined),
  erscheinungModulEinbetten: (typeof erscheinungModulEinbetten !== 'undefined' ? erscheinungModulEinbetten : undefined),
  // KI-Andockpunkt (U2-ADR-516, 29.10.2026): Prüfer, Einbettung und die gepinnte Feldliste des sechzehnten Registers.
  lokalesModellModulPruefen: (typeof lokalesModellModulPruefen !== 'undefined' ? lokalesModellModulPruefen : undefined),
  lokalesModellModulEinbetten: (typeof lokalesModellModulEinbetten !== 'undefined' ? lokalesModellModulEinbetten : undefined),
  _LOKALES_MODELL_SCHLUESSEL: (typeof _LOKALES_MODELL_SCHLUESSEL !== 'undefined' ? _LOKALES_MODELL_SCHLUESSEL : undefined),
  lokaleModelleUebersicht: (typeof lokaleModelleUebersicht !== 'undefined' ? lokaleModelleUebersicht : undefined),
  _bereichFremdeMarkeHerkunft: (typeof _bereichFremdeMarkeHerkunft !== 'undefined' ? _bereichFremdeMarkeHerkunft : undefined),
  // U2-ADR-297 (05.09.2026) — Fall 2: Vor-Depot-Branding füllt die Kopfzeile.
  _brandingProduktTopbarAnwenden: (typeof _brandingProduktTopbarAnwenden !== 'undefined' ? _brandingProduktTopbarAnwenden : undefined),
  // White Label ab Werk (05.10.2026): das Partner-Branding der Bau-Region, das Modell (A Branding / B White Label), die Bildmarke.
  _abWerkPartnerBranding: (typeof _abWerkPartnerBranding !== 'undefined' ? _abWerkPartnerBranding : undefined),
  _brandingModellAus: (typeof _brandingModellAus !== 'undefined' ? _brandingModellAus : undefined),
  _vdBildmarkeHTML: (typeof _vdBildmarkeHTML !== 'undefined' ? _vdBildmarkeHTML : undefined),
  _brandingProduktIconAnwenden: (typeof _brandingProduktIconAnwenden !== 'undefined' ? _brandingProduktIconAnwenden : undefined),
  _brandingLogoZulaessig: (typeof _brandingLogoZulaessig !== 'undefined' ? _brandingLogoZulaessig : undefined),
  _brandingTopbarKontrastText: (typeof _brandingTopbarKontrastText !== 'undefined' ? _brandingTopbarKontrastText : undefined),
  _brandingKontrastVerhaeltnisHex: (typeof _brandingKontrastVerhaeltnisHex !== 'undefined' ? _brandingKontrastVerhaeltnisHex : undefined),
  _brandingPaletteAbleiten: (typeof _brandingPaletteAbleiten !== 'undefined' ? _brandingPaletteAbleiten : undefined),
  _brandingPaletteAnwenden: (typeof _brandingPaletteAnwenden !== 'undefined' ? _brandingPaletteAnwenden : undefined),
  _brandingMarkentonTragfaehig: (typeof _brandingMarkentonTragfaehig !== 'undefined' ? _brandingMarkentonTragfaehig : undefined),
  _brandingHexZuHsl: (typeof _brandingHexZuHsl !== 'undefined' ? _brandingHexZuHsl : undefined),
  _brandingHslZuHex: (typeof _brandingHslZuHex !== 'undefined' ? _brandingHslZuHex : undefined),
  _VD_BRANDING_PALETTE_ROLLEN: (typeof _VD_BRANDING_PALETTE_ROLLEN !== 'undefined' ? _VD_BRANDING_PALETTE_ROLLEN : undefined),
  _VD_BRANDING_PALETTE_PAARE: (typeof _VD_BRANDING_PALETTE_PAARE !== 'undefined' ? _VD_BRANDING_PALETTE_PAARE : undefined),
  _VD_BRANDING_SEMANTISCHES_GRUEN: (typeof _VD_BRANDING_SEMANTISCHES_GRUEN !== 'undefined' ? _VD_BRANDING_SEMANTISCHES_GRUEN : undefined),
  // Auftrag „White Label bis ins PDF" (10.09.2026) — Transportweg/Reichweite. typeof-
  // abgesichert wie die Geschwister oben.
  AB_WERK_BRANDING_PRODUKT: (typeof AB_WERK_BRANDING_PRODUKT !== 'undefined' ? AB_WERK_BRANDING_PRODUKT : undefined),
  AB_WERK_RECHTSRAUM_PRODUKT: (typeof AB_WERK_RECHTSRAUM_PRODUKT !== 'undefined' ? AB_WERK_RECHTSRAUM_PRODUKT : undefined),
  _letztesBrandingOderAbWerk: (typeof _letztesBrandingOderAbWerk !== 'undefined' ? _letztesBrandingOderAbWerk : undefined),
  _markeFarbePrimaerHex: (typeof _markeFarbePrimaerHex !== 'undefined' ? _markeFarbePrimaerHex : undefined),
  _markeFarbeSekundaerHex: (typeof _markeFarbeSekundaerHex !== 'undefined' ? _markeFarbeSekundaerHex : undefined),
  _hexZuRgb: (typeof _hexZuRgb !== 'undefined' ? _hexZuRgb : undefined),
  _markeFarbePrimaerRgb: (typeof _markeFarbePrimaerRgb !== 'undefined' ? _markeFarbePrimaerRgb : undefined),
  _markeFarbeSekundaerRgb: (typeof _markeFarbeSekundaerRgb !== 'undefined' ? _markeFarbeSekundaerRgb : undefined),
  _dateiNamePraefix: (typeof _dateiNamePraefix !== 'undefined' ? _dateiNamePraefix : undefined),
  _dateinameWort: (typeof _dateinameWort !== 'undefined' ? _dateinameWort : undefined),
  _exportDateinameBasis: (typeof _exportDateinameBasis !== 'undefined' ? _exportDateinameBasis : undefined),
  _dokumentDateibasisWort: (typeof _dokumentDateibasisWort !== 'undefined' ? _dokumentDateibasisWort : undefined),
  exportDateiname: (typeof exportDateiname !== 'undefined' ? exportDateiname : undefined),
  _widerrufDateiname: (typeof _widerrufDateiname !== 'undefined' ? _widerrufDateiname : undefined),
  empfaengerDateiname: (typeof empfaengerDateiname !== 'undefined' ? empfaengerDateiname : undefined),
  chipAusEingabe: (typeof chipAusEingabe !== 'undefined' ? chipAusEingabe : undefined),
  sektorFeldSetzen: (typeof sektorFeldSetzen !== 'undefined' ? sektorFeldSetzen : undefined),
  HERKUNFT_LINK: (typeof HERKUNFT_LINK !== 'undefined' ? HERKUNFT_LINK : undefined),
  QUELLCODE_LINK: (typeof QUELLCODE_LINK !== 'undefined' ? QUELLCODE_LINK : undefined),
  DATENSCHUTZ_LINK: (typeof DATENSCHUTZ_LINK !== 'undefined' ? DATENSCHUTZ_LINK : undefined),
  // Design-Namensraum: Typprüfung statt Namensliste (U2-ADR-339 vorläufig, 06.09.2026)
  DESIGN_TOKEN_RESERVIERT: (typeof DESIGN_TOKEN_RESERVIERT !== 'undefined' ? DESIGN_TOKEN_RESERVIERT : undefined),
  DESIGN_TOKEN_KATEGORIE: (typeof DESIGN_TOKEN_KATEGORIE !== 'undefined' ? DESIGN_TOKEN_KATEGORIE : undefined),
  designTokenWertGueltig: (typeof designTokenWertGueltig !== 'undefined' ? designTokenWertGueltig : undefined),
  DESIGN_TOKEN_WORT: (typeof DESIGN_TOKEN_WORT !== 'undefined' ? DESIGN_TOKEN_WORT : undefined),
  designModulPruefen: (typeof designModulPruefen !== 'undefined' ? designModulPruefen : undefined),
  designTokenAnwenden: (typeof designTokenAnwenden !== 'undefined' ? designTokenAnwenden : undefined),
  // Siebtes Register — logikModul (Siebtes-Register-Auftrag, 27.08.2026, Zug 1)
  logikModulPruefen: (typeof logikModulPruefen !== 'undefined' ? logikModulPruefen : undefined),
  logikModulAuszugKartenHTML: (typeof logikModulAuszugKartenHTML !== 'undefined' ? logikModulAuszugKartenHTML : undefined),
  _abWerkAuszuegeEinlassen: (typeof _abWerkAuszuegeEinlassen !== 'undefined' ? _abWerkAuszuegeEinlassen : undefined),
  AB_WERK_AUSZUG_BUNDLE_TEXTE: (typeof AB_WERK_AUSZUG_BUNDLE_TEXTE !== 'undefined' ? AB_WERK_AUSZUG_BUNDLE_TEXTE : undefined),
  // U2-ADR-398 (08.09.2026, Auftrag „das gekündigte Zimmer") — die Mitschrift-Funktionen,
  // für Proben unabhängig von depotAnlegen()s eigentlicher Einfügestelle testbar.
  _abWerkMitschriftErzeugen: (typeof _abWerkMitschriftErzeugen !== 'undefined' ? _abWerkMitschriftErzeugen : undefined),
  _abWerkStrukturInsDepot: (typeof _abWerkStrukturInsDepot !== 'undefined' ? _abWerkStrukturInsDepot : undefined),
  // U2-ADR-421-Nachtrag (08.09.2026): achte Ab-Werk-Saat, Vorlagen-Felder. Name fest (Auflage).
  _abWerkVorlagenFelder: (typeof _abWerkVorlagenFelder !== 'undefined' ? _abWerkVorlagenFelder : undefined),
  _abWerkVorlagenInsDepot: (typeof _abWerkVorlagenInsDepot !== 'undefined' ? _abWerkVorlagenInsDepot : undefined),
  ZUGANG_RECHT_BERATUNGSHILFE_BUNDLE_TEXT_EINGEBAUT: (typeof ZUGANG_RECHT_BERATUNGSHILFE_BUNDLE_TEXT_EINGEBAUT !== 'undefined' ? ZUGANG_RECHT_BERATUNGSHILFE_BUNDLE_TEXT_EINGEBAUT : undefined),
  logikModulEinbetten: (typeof logikModulEinbetten !== 'undefined' ? logikModulEinbetten : undefined),
  // U2-ADR-370 (08.09.2026): 'modul' als DOKUMENT_QUELLE.
  logikModulPruefterminAnlegen: (typeof logikModulPruefterminAnlegen !== 'undefined' ? logikModulPruefterminAnlegen : undefined),
  // dokumentTypExistiert war vor U2-ADR-370 nicht exportiert (dokumentLesen/DOKUMENT_QUELLEN
  // s. weiter oben, bereits vorhanden — hier absichtlich nicht doppelt geführt).
  dokumentTypExistiert: (typeof dokumentTypExistiert !== 'undefined' ? dokumentTypExistiert : undefined),
  // U2-ADR-287 (05.09.2026): listenfeldAlle-Primitiv, bislang nicht exportiert. Typeof-
  // abgesichert wie jeder frische Export — tests/docx-streichung-gegenprobe.test.js lädt über
  // KERN_HTML_PATH auch HISTORISCHE vivodepot.html-Stände, die LOGIK_DATEN_TYPEN noch nicht
  // kennen (Fund am eigenen Bau: ReferenceError bei einer bar referenzierten "bestehenden"
  // Konstante, die tatsächlich nicht in jedem geladenen Stand existiert).
  LOGIK_DATEN_TYPEN: (typeof LOGIK_DATEN_TYPEN !== 'undefined' ? LOGIK_DATEN_TYPEN : undefined),
  // Textsatz (U2-ADR-141, Nachtkette Andockbarkeit 17.08.2026)
  TEXTSATZ_ARTEN, TEXTSATZ_FEHLSTELLEN, TEXTSATZ_SPRACHE_EINGEBAUT,
  textLesen, textsatzSpracheAktiv, textsatzModulPruefen, textsatzModulEinbetten,
  // U2-ADR-285 — Gerüst-eigener Prüfweg für sprache:'de' (Aufrufstellen-Bindung, keine Aufrufer)
  _textsatzModulPruefenGeruest: (typeof _textsatzModulPruefenGeruest === 'function' ? _textsatzModulPruefenGeruest : undefined),
  // Schnitt Glied 4 (23.08.2026, A469): neue Funktion, version-gebunden wie _korb1MehrwertigMigrieren
  // oben — alte Commits (KERN_HTML_PATH) kennen sie nicht, ein bloßer Bezeichner wuerfe dort.
  textsatzRechtsraumAktiv: (typeof textsatzRechtsraumAktiv !== 'undefined' ? textsatzRechtsraumAktiv : undefined),
  _textsatzModuleAusDepotAnmelden, textsatzNeuAnwenden,
  // Stellensatz (U2-ADR-284, 05.09.2026) — neue Symbole, version-gebunden wie textsatzRechtsraumAktiv
  // oben: ein historischer Kern (KERN_HTML_PATH-Override) kennt sie noch nicht, ein bloßer
  // Bezeichner wuerfe dort.
  STELLENSATZ_RECHTSRAUM_EINGEBAUT: (typeof STELLENSATZ_RECHTSRAUM_EINGEBAUT !== 'undefined' ? STELLENSATZ_RECHTSRAUM_EINGEBAUT : undefined),
  STELLENSATZ_EINGEBAUT: (typeof STELLENSATZ_EINGEBAUT !== 'undefined' ? STELLENSATZ_EINGEBAUT : undefined),
  stellensatzModulPruefen: (typeof stellensatzModulPruefen !== 'undefined' ? stellensatzModulPruefen : undefined),
  stellensatzModulEinbetten: (typeof stellensatzModulEinbetten !== 'undefined' ? stellensatzModulEinbetten : undefined),
  stelleLesen: (typeof stelleLesen !== 'undefined' ? stelleLesen : undefined),
  _stellensatzModuleAusDepotAnmelden: (typeof _stellensatzModuleAusDepotAnmelden !== 'undefined' ? _stellensatzModuleAusDepotAnmelden : undefined),
  _stelleFuerFeld: (typeof _stelleFuerFeld !== 'undefined' ? _stelleFuerFeld : undefined),
  getStellensatzModulRegistry: () => (typeof _STELLENSATZ_MODUL_REGISTRY !== 'undefined' ? _STELLENSATZ_MODUL_REGISTRY : undefined),
  // U2-ADR-253 (Paket 3, Commit A) — der Begehungslauf selbst, direkt aufrufbar mit einem
  // eigenen Aufrufer-Argument, damit ein Test beobachten kann, WELCHE Kennungen er besucht
  // (Spion statt AB_WERK_TEXTSATZ_DE/Stelle-2-Umweg, s. tests/paket3-commitA-entkopplung.test.js).
  // KEIN Backtick in diesem Kommentar — EXPORT_HOOK ist selbst ein Template-Literal, ein
  // Backtick hier bricht es (feedback_backtick_im_kommentar_bricht_template_literal, wieder).
  _textsatzOrteBegehen,
  textsatzRegeln, textsatzSchreibrichtungAnwenden, textsatzSprachkennungAnwenden, TEXTSATZ_REGEL_FORM,
  TEXTSATZ_REGELN_EINGEBAUT, TEXTSATZ_REGELN_ERLAUBT, _textsatzRegelnPruefen,
  // Die Formatstelle (05.10.2026, Befund SPRACHREGELN-NICHT-ANGEWENDET) — typeof-gesichert für ältere Kerne.
  datumAnzeigen: (typeof datumAnzeigen !== 'undefined' ? datumAnzeigen : undefined),
  datumAnzeigenAusDate: (typeof datumAnzeigenAusDate !== 'undefined' ? datumAnzeigenAusDate : undefined),
  uhrzeitAnzeigen: (typeof uhrzeitAnzeigen !== 'undefined' ? uhrzeitAnzeigen : undefined),
  zeitpunktAnzeigen: (typeof zeitpunktAnzeigen !== 'undefined' ? zeitpunktAnzeigen : undefined),
  zahlAnzeigen: (typeof zahlAnzeigen !== 'undefined' ? zahlAnzeigen : undefined),
  satzMit: (typeof satzMit !== 'undefined' ? satzMit : undefined), aufzaehlung: (typeof aufzaehlung !== 'undefined' ? aufzaehlung : undefined),
  textFolge: (typeof textFolge !== 'undefined' ? textFolge : undefined),
  nachZahl: (typeof nachZahl !== 'undefined' ? nachZahl : undefined),
  listed: (typeof listed !== 'undefined' ? listed : undefined),
  labelled: (typeof labelled !== 'undefined' ? labelled : undefined), labelAlone: (typeof labelAlone !== 'undefined' ? labelAlone : undefined),
  readNumber: (typeof readNumber !== 'undefined' ? readNumber : undefined),
  numberToStored: (typeof numberToStored !== 'undefined' ? numberToStored : undefined),
  compareTexts: (typeof compareTexts !== 'undefined' ? compareTexts : undefined),
  _fristFaelligkeitText: (typeof _fristFaelligkeitText !== 'undefined' ? _fristFaelligkeitText : undefined),
  _pdfBeschriftung: (typeof _pdfBeschriftung !== 'undefined' ? _pdfBeschriftung : undefined),
  listedGroups: (typeof listedGroups !== 'undefined' ? listedGroups : undefined), sentenceEnd: (typeof sentenceEnd !== 'undefined' ? sentenceEnd : undefined), _labelOpen: (typeof _labelOpen !== 'undefined' ? _labelOpen : undefined),
  labelledHTML: (typeof labelledHTML !== 'undefined' ? labelledHTML : undefined), labelledInDocument: (typeof labelledInDocument !== 'undefined' ? labelledInDocument : undefined),
  listedInDocument: (typeof listedInDocument !== 'undefined' ? listedInDocument : undefined), listedGroupsInDocument: (typeof listedGroupsInDocument !== 'undefined' ? listedGroupsInDocument : undefined),
  labelledAddition: (typeof labelledAddition !== 'undefined' ? labelledAddition : undefined),
  besideEachOther: (typeof besideEachOther !== 'undefined' ? besideEachOther : undefined),
  withExplanation: (typeof withExplanation !== 'undefined' ? withExplanation : undefined),
  periodOfDays: (typeof periodOfDays !== 'undefined' ? periodOfDays : undefined),
  _mergeText: (typeof _mergeText !== 'undefined' ? _mergeText : undefined),
  _calledFormat: (typeof _calledFormat !== 'undefined' ? _calledFormat : undefined),
  rechtsraumRegeln: (typeof rechtsraumRegeln !== 'undefined' ? rechtsraumRegeln : undefined),
  _rechtsraumRegelnGrund: (typeof _rechtsraumRegelnGrund !== 'undefined' ? _rechtsraumRegelnGrund : undefined),
  rechtstextDatumAnzeigen: (typeof rechtstextDatumAnzeigen !== 'undefined' ? rechtstextDatumAnzeigen : undefined),
  _pvDatumLesbar: (typeof _pvDatumLesbar !== 'undefined' ? _pvDatumLesbar : undefined),
  _personalienSatz: (typeof _personalienSatz !== 'undefined' ? _personalienSatz : undefined),
  standKurz: (typeof standKurz !== 'undefined' ? standKurz : undefined),
  datumMonatJahr: (typeof datumMonatJahr !== 'undefined' ? datumMonatJahr : undefined),
  // Dokument-Panel (U2-ADR-014, Stufe 2/Einheit 3) — Render + Standard-Übernahme-Helfer
  dokumentPanelHTML, dokumentAusStandard, _dokumentRhythmusOptionenHTML, verdrahteDokumentPanel,
  // Eintrag-Bezug (Auftrag M3, 11.08.2026) — Zeilen-Diskriminant-Auflösung für Standard-Doks
  _vorsorgeInstrumentZeileFuerStandardTyp, _standardDokumentFelderMitZeile, dokumenteFuerEintrag,
  // Wizard-Dokument-Registrierung (U2-ADR-014, Stufe 2/Einheit 4) — Dedup-by-typ + Abschluss-Hook
  dokumentFuerTyp, dokumentTypExistiert,
  // Ereignis-Achse („Die Ereignis-Achse", 13.08.2026)
  EREIGNIS_ARTEN, EREIGNIS_ACHSE_FELDER, ereignisMarkieren, dokumentEreignisSchliessen,
  ereignisAchseWaechterFunde, _ereignisAlleEntitaetPersonFelder, _ereignisBetroffeneZeilenIds,
  // A436 (21.08.2026): die Achse fuer angedockte Felder — Eintrag-Aufloeser und Standardmenge.
  _ereignisAchseEintragFuer, EREIGNIS_ACHSE_ANGEDOCKT_STANDARD, _ereignisAchseListen,
  // A435 (21.08.2026): der dritte Satz haengt am Instrument, nicht am Anlass.
  _ereignisAnlaesseFuerZeile,
  ereignisNeuesInstrumentMarkieren: (typeof ereignisNeuesInstrumentMarkieren === 'function' ? ereignisNeuesInstrumentMarkieren : undefined),
  // Auftragskette 14.08.2026, Glied 3, Zug 5
  familienstandLageVorschlag, vorgeschlageneLageSchliessen, vorgeschlageneLageBannerHTML,
  WIZARD_DOKUMENT_MAP, _wizardDokumentGueltigAb, wizardDokumentRegistrieren,
  _dokumentTypRegistrieren, instrumentDokumentNachtragen,   // C7/U2-ADR-118 (Weg 3)
  // Erkennung bestehender Standard-Dokumente (U2-ADR-014) — Vorschlag/Annehmen/Ablehnen/Reaktivieren
  ERKENNUNG_LEITFELDER, _erkennungFeldWert, _erkennungVorbelegung,
  erkennungsVorschlagFuer, erkennungsVorschlaege,
  dokumentAusErkennung, erkennungAblehnen, erkennungReaktivieren,
  SCHRIFT_SKALA, naechsteSchriftSkala, aktuelleSchriftSkala, schriftSkalaWeiterschalten,
  setzeSchriftSkala, toggleHtmlKlasse, htmlKlasseAktiv,
  // Vorlesen (Sprachausgabe, Web Speech API) — Text-Erzeuger + Steuerung + Test-Engine-Hook
  vorleseVerfuegbar, vorleseLaeuft, vorleseStarten, vorleseStoppen, vorleseToggle,
  vorleseTextSektor, vorleseTextSituation, vorleseTextWelcome, vorleseTextAktuell,
  waehleVorleseStimme, vorleseSprechen: (typeof vorleseSprechen === 'function' ? vorleseSprechen : undefined), vorleseStimmen, vorleseZustandSetzen, diktierHinweisHTML,
  _setVorleseEngine,
  flowEinstellungen, einstellungenHTML,
  modusFlaechenKlasse, escapeHTML,
  escapeAttr: (typeof escapeAttr === 'function' ? escapeAttr : undefined),
  // W-8 Zug 5 (09.08.2026) — PWA-Installations-Block: GETTER/SETTER statt Wert-Export, dieselbe
  // Begründung wie bei den anderen let/var-Zustandsvariablen oben (Schnappschuss vom Ladezeitpunkt).
  _installBlockHTML, _installKnopfVerdrahten, _installBlockAktualisieren,
  _appWurdeInstalliertHalter: () => _appWurdeInstalliert,
  _setzeAppWurdeInstalliert: (v) => { _appWurdeInstalliert = !!v; },
  _setzeDeferredInstallPrompt: (v) => { _deferredInstallPrompt = v; },
  getViewState: () => ({ aktiverSektorId, aktiveAnsicht, aktiveSituationId }),
  getData: () => data,
  setData: (v) => { data = v; },
  // Code-Listen-Andock (Paket 3)
  CODE_LISTEN, codeListeAnmelden, liesCodeListe, codeListeSuche, codeWertAus,
  // U2-ADR-480 (Währung aus dem Template, ISO 4217 selbst laden) — mit typeof, damit ältere Kerne (htmlPfad) weiter laden.
  textsatzWaehrung: (typeof textsatzWaehrung !== 'undefined' ? textsatzWaehrung : undefined),
  _rechtsraumAbWerkModul: (typeof _rechtsraumAbWerkModul !== 'undefined' ? _rechtsraumAbWerkModul : undefined),
  officialList: (typeof officialList !== 'undefined' ? officialList : undefined),
  officialListLoad: (typeof officialListLoad !== 'undefined' ? officialListLoad : undefined),
  officialListCodesInUse: (typeof officialListCodesInUse !== 'undefined' ? officialListCodesInUse : undefined),
  officialListCompare: (typeof officialListCompare !== 'undefined' ? officialListCompare : undefined),
  officialListStateText: (typeof officialListStateText !== 'undefined' ? officialListStateText : undefined),
  kanonischesCodeSystem: (typeof kanonischesCodeSystem === 'function' ? kanonischesCodeSystem : undefined),   // Schema 90 (28.09.2026)
  codingVersionPflicht: (typeof codingVersionPflicht === 'function' ? codingVersionPflicht : undefined),
  BAUSTEIN_BY_ID, lebenslageFelder,   // A58 — Katalog liegt seit T5 im Kern (BAUSTEINE)
  _bausteinHatEintraege,   // K2 (Auftrag K1/K2/K6, 09.08.2026)
  lebenslageAlsBlatt, oeffneLebenslage, _lageBlattSpeichern, _faltContainer,   // A58/A68 (U2-ADR-117) — das eine Lage-Blatt + Schreibweg
  _lebenslageHinweiseAusModulen: (typeof _lebenslageHinweiseAusModulen === 'function' ? _lebenslageHinweiseAusModulen : undefined),   // Lebenslage-Hinweise aus dem Rechtsraum-Modul (16.10.2026)
  _rechtsraumLebenslageHinweise: (typeof _rechtsraumLebenslageHinweise === 'function' ? _rechtsraumLebenslageHinweise : undefined),
  get aktiveLageId() { return aktiveLageId; },
  istCodierterWert, _codeEintraege, chipAusEingabe, entryWithAmount: (typeof entryWithAmount === 'function' ? entryWithAmount : undefined), chipAngabenDef: (typeof chipAngabenDef === 'function' ? chipAngabenDef : undefined), chipMitUnterangaben: (typeof chipMitUnterangaben === 'function' ? chipMitUnterangaben : undefined), chipUnterangabenAnzeige: (typeof chipUnterangabenAnzeige === 'function' ? chipUnterangabenAnzeige : undefined), _ipsZuordnung: (typeof _ipsZuordnung === 'function' ? _ipsZuordnung : undefined), _kalenderDatum: (typeof _kalenderDatum === 'function' ? _kalenderDatum : undefined), chipListeMitNeuem,
  scanRead: (typeof scanRead !== 'undefined' ? scanRead : undefined),
  scanJoin: (typeof scanJoin !== 'undefined' ? scanJoin : undefined),
  scanApply: (typeof scanApply !== 'undefined' ? scanApply : undefined),
  scanPreviewLines: (typeof scanPreviewLines !== 'undefined' ? scanPreviewLines : undefined),
  scanNotImported: (typeof scanNotImported !== 'undefined' ? scanNotImported : undefined),
  scanFormats: (typeof scanFormats !== 'undefined' ? scanFormats : undefined),
  _entryRowValue: (typeof _entryRowValue !== 'undefined' ? _entryRowValue : undefined),
  entryChanged: (typeof entryChanged !== 'undefined' ? entryChanged : undefined),
  scanButtonsHTML: (typeof scanButtonsHTML !== 'undefined' ? scanButtonsHTML : undefined),
  scanReadFiles: (typeof scanReadFiles !== 'undefined' ? scanReadFiles : undefined),
  SCAN_FILE_MAX_BYTES: (typeof SCAN_FILE_MAX_BYTES !== 'undefined' ? SCAN_FILE_MAX_BYTES : undefined),
  SCAN_IMAGE_MAX_BYTES: (typeof SCAN_IMAGE_MAX_BYTES !== 'undefined' ? SCAN_IMAGE_MAX_BYTES : undefined),
  SCAN_IMAGE_MAX_PIXELS: (typeof SCAN_IMAGE_MAX_PIXELS !== 'undefined' ? SCAN_IMAGE_MAX_PIXELS : undefined),
  _imageWithinLimit: (typeof _imageWithinLimit !== 'undefined' ? _imageWithinLimit : undefined),
  flowScanImport: (typeof flowScanImport !== 'undefined' ? flowScanImport : undefined),
  dataMatrixRead: (typeof dataMatrixRead !== 'undefined' ? dataMatrixRead : undefined),
  // Gemeinsamer JWS-Block (Krypto-Fundament der drei Säulen)
  JWS_TYP, JWS_ALG_PRIMAER, JWS_ALG_FALLBACK,
  _signJWS, _verifyJWS, _jwsImportSignKey, _jwsImportVerifyKey,
  _jwsAlgFuerKey, _jwsWebCryptoParams,
  _jwsB64uFromBytes, _jwsB64uToBytes, _jwsB64uFromString, _jwsB64uToString,
  // Trust-Authority-Anker (produktiv, Laufzeit) + Test-Sentinel (nur Test-Injektion via opts.ankerJwk)
  TRUST_AUTHORITY_PUBLIC_JWK, TEST_SENTINEL_PUBLIC_JWK, TEST_SENTINEL_ISSUER,
  verifiziereProviderCredential,
  fassungJwsPruefen: (typeof fassungJwsPruefen !== 'undefined' ? fassungJwsPruefen : undefined),   // Versions-Check (U2-ADR-097 §1, 09.12.2026)
  _fassungsquelleForm: (typeof _fassungsquelleForm !== 'undefined' ? _fassungsquelleForm : undefined),
  _markeFassungsquelle: (typeof _markeFassungsquelle !== 'undefined' ? _markeFassungsquelle : undefined),
  _fassungPruefen: (typeof _fassungPruefen !== 'undefined' ? _fassungPruefen : undefined),
  _fassungAusDienstHolen: (typeof _fassungAusDienstHolen !== 'undefined' ? _fassungAusDienstHolen : undefined),
  FASSUNG_TYP: (typeof FASSUNG_TYP !== 'undefined' ? FASSUNG_TYP : undefined),
  FASSUNG_ROLLE: (typeof FASSUNG_ROLLE !== 'undefined' ? FASSUNG_ROLLE : undefined),
  FASSUNG_MAX_BYTES: (typeof FASSUNG_MAX_BYTES !== 'undefined' ? FASSUNG_MAX_BYTES : undefined),
  _verifiziereZertifikatGegenSchluessel: (typeof _verifiziereZertifikatGegenSchluessel !== 'undefined' ? _verifiziereZertifikatGegenSchluessel : undefined),
  AUSGABESTELLE_ANBIETERTYP: (typeof AUSGABESTELLE_ANBIETERTYP !== 'undefined' ? AUSGABESTELLE_ANBIETERTYP : undefined),
  VIVODEPOT_PRUEFSTELLE_ANBIETERTYP: (typeof VIVODEPOT_PRUEFSTELLE_ANBIETERTYP !== 'undefined' ? VIVODEPOT_PRUEFSTELLE_ANBIETERTYP : undefined),
  VIVODEPOT_INSTITUTION_ANBIETERTYP: (typeof VIVODEPOT_INSTITUTION_ANBIETERTYP !== 'undefined' ? VIVODEPOT_INSTITUTION_ANBIETERTYP : undefined),
  VIVODEPOT_KERN_ANBIETERTYP: (typeof VIVODEPOT_KERN_ANBIETERTYP !== 'undefined' ? VIVODEPOT_KERN_ANBIETERTYP : undefined),
  // U2-ADR-174 Teilprojekt 2 (25.08.2026) — Karten-Raster-Renderer für den Eintragen-Tab, noch
  // nicht verdrahtet. Guard wie bei den Nachbarn oben: ein historischer Kern kennt ihn nicht.
  renderEintragenKartenraster: (typeof renderEintragenKartenraster !== 'undefined' ? renderEintragenKartenraster : undefined),
  // U2-ADR-174 Teilprojekt 2, Task 4 (25.08.2026) — öffnet die Eintragen-Übersicht (Karten-Raster).
  oeffneEintragenUebersicht: (typeof oeffneEintragenUebersicht !== 'undefined' ? oeffneEintragenUebersicht : undefined),
  // Vor-Depot-Sprachschalter, Strang 4 (27.08.2026). PRE_DEPOT_EN entfernt (U2-ADR-363,
  // Zug 2, 07.09.2026) — ersetzt durch das Sprachangebot AB_WERK_SPRACHANGEBOT_QUELLEN (s. unten).
  vorDepotText: (typeof vorDepotText !== 'undefined' ? vorDepotText : undefined),
  vorDepotSpracheUmschalten: (typeof vorDepotSpracheUmschalten !== 'undefined' ? vorDepotSpracheUmschalten : undefined),
  // U2-ADR-260 (04.09.2026): die Auflösung der Vor-Depot-Sprachkennung und ihr Anwenden ans
  // Dokument — getrennt exportiert, damit die Auflösung ohne DOM prüfbar bleibt.
  vorDepotSprachkennung: (typeof vorDepotSprachkennung !== 'undefined' ? vorDepotSprachkennung : undefined),
  vorDepotSprachkennungAnwenden: (typeof vorDepotSprachkennungAnwenden !== 'undefined' ? vorDepotSprachkennungAnwenden : undefined),
  // U2-ADR-256 (04.09.2026) — EINE Anzeige-Komposition statt 21 unabhängiger Kopien.
  identitaetAnzeigename: (typeof identitaetAnzeigename !== 'undefined' ? identitaetAnzeigename : undefined),
  // U2-ADR-318 (06.09.2026) — Deckung der Sprache-/Rechtsraum-Achse des Bündel-Erzeugers:
  // der reale Einlassweg für ein texte-tragendes Modul, gegen den ein eingefrorener
  // Verweis geprüft wird, statt eine eigene Existenzprüfung nachzubauen.
  textsatzModulPruefen: (typeof textsatzModulPruefen !== 'undefined' ? textsatzModulPruefen : undefined),
  // ZS2 (19.09.2026, U2-ADR-331 im Kern) — wörtlicher Spiegel von ZUSICHERUNGS_SCHLUESSEL_LESEN/
  // _istZusicherungsKennung in tests/load-lesen.js.
  ZUSICHERUNGS_SCHLUESSEL_KERN: (typeof ZUSICHERUNGS_SCHLUESSEL_KERN !== 'undefined' ? ZUSICHERUNGS_SCHLUESSEL_KERN : undefined),
  SCHUTZ_SCHLUESSEL_KERN: (typeof SCHUTZ_SCHLUESSEL_KERN !== 'undefined' ? SCHUTZ_SCHLUESSEL_KERN : undefined),
  textElement: (typeof textElement === 'function' ? textElement : undefined),
  _istSchutzKennung: (typeof _istSchutzKennung === 'function' ? _istSchutzKennung : undefined),
  _TEXTSATZ_INTERN_VOLL: (typeof _TEXTSATZ_INTERN_VOLL !== 'undefined' ? _TEXTSATZ_INTERN_VOLL : undefined),
  _TEXTSATZ_SIGNIERT_VOLL: (typeof _TEXTSATZ_SIGNIERT_VOLL !== 'undefined' ? _TEXTSATZ_SIGNIERT_VOLL : undefined),
  _textsatzSigniertVollGleich: (typeof _textsatzSigniertVollGleich !== 'undefined' ? _textsatzSigniertVollGleich : undefined),
  REZEPT_FINGERABDRUECKE_KERN: (typeof REZEPT_FINGERABDRUECKE_KERN !== 'undefined' ? REZEPT_FINGERABDRUECKE_KERN : undefined),
  _EINLASS_META_FELDER: (typeof _EINLASS_META_FELDER !== 'undefined' ? _EINLASS_META_FELDER : undefined),
  _modulRezeptFingerabdruck: (typeof _modulRezeptFingerabdruck === 'function' ? _modulRezeptFingerabdruck : undefined),
  // Haftung C (HAFTUNG-C-FEHLT-IM-DOKUMENT-PDF, 07.10.2026): abgesichert, weil Proben auch Kerne von vor dem Fix laden.
  _dokFussHaftungMitMarke: (typeof _dokFussHaftungMitMarke === 'function' ? _dokFussHaftungMitMarke : undefined),
  _datenFussHaftungMitMarke: (typeof _datenFussHaftungMitMarke === 'function' ? _datenFussHaftungMitMarke : undefined),
  _dokFussSegmente: (typeof _dokFussSegmente === 'function' ? _dokFussSegmente : undefined),
  _textsatzPruefstufeFuerSchutz: (typeof _textsatzPruefstufeFuerSchutz === 'function' ? _textsatzPruefstufeFuerSchutz : undefined),
  _depotModuleNichtGewaehltMarkieren: (typeof _depotModuleNichtGewaehltMarkieren === 'function' ? _depotModuleNichtGewaehltMarkieren : undefined),
  _bereicheNichtWirksam: (typeof _bereicheNichtWirksam === 'function' ? _bereicheNichtWirksam : undefined),
  _bereichNichtWirksamHTML: (typeof _bereichNichtWirksamHTML === 'function' ? _bereichNichtWirksamHTML : undefined),
  _depotModulNichtGewaehlt: (typeof _depotModulNichtGewaehlt === 'function' ? _depotModulNichtGewaehlt : undefined),
  _depotModuleWirksam: (typeof _depotModuleWirksam === 'function' ? _depotModuleWirksam : undefined),
  _abWerkGleich: (typeof _abWerkGleich === 'function' ? _abWerkGleich : undefined),
  nichtGewaehlteDepotModule: (typeof nichtGewaehlteDepotModule === 'function' ? nichtGewaehlteDepotModule : undefined),
  depotModuleWaehlen: (typeof depotModuleWaehlen === 'function' ? depotModuleWaehlen : undefined),
  erweiterungenWahlZeigen: (typeof erweiterungenWahlZeigen === 'function' ? erweiterungenWahlZeigen : undefined),
  _erweiterungWahlMoeglich: (typeof _erweiterungWahlMoeglich === 'function' ? _erweiterungWahlMoeglich : undefined),
  _erweiterungHinzufuegenFragen: (typeof _erweiterungHinzufuegenFragen === 'function' ? _erweiterungHinzufuegenFragen : undefined),
  _erweiterungAusEinstellungenFragen: (typeof _erweiterungAusEinstellungenFragen === 'function' ? _erweiterungAusEinstellungenFragen : undefined),
  _erweiterungWahlKoerperHTML: (typeof _erweiterungWahlKoerperHTML === 'function' ? _erweiterungWahlKoerperHTML : undefined),
  get _erweiterungWahlOffen() { return (typeof _erweiterungWahlOffen !== 'undefined' ? _erweiterungWahlOffen : undefined); },
  /* Schutz-Wagen S2: das Ergebnis der Ladeprüfung, für Proben, die ein Modul als „Kette beim Öffnen nachgeprüft“ voraussetzen.
     Die echte Prüfung belegt tests/ladepruefung-alle-modultypen.test.js. */
  /* Schutz-Wagen S6: ein Ergebnis setzen wie die Ladeprüfung, gebunden an den Inhalt zur Setzzeit (_modulBelegMerken). */
  _modulBelegAlsGeprueftSetzen: (m, r) => { _modulBelegMerken(m, r); return m; },
  _herausgeberNameAusZertifikat: (typeof _herausgeberNameAusZertifikat === 'function' ? _herausgeberNameAusZertifikat : undefined),
  _modulFingerabdruck: (typeof _modulFingerabdruck !== 'undefined' ? _modulFingerabdruck : undefined),
  get _MODUL_BELEG_GEPRUEFT() { return (typeof _MODUL_BELEG_GEPRUEFT !== 'undefined' ? _MODUL_BELEG_GEPRUEFT : undefined); },
  _istZusicherungsKennung: (typeof _istZusicherungsKennung === 'function' ? _istZusicherungsKennung : undefined),
  _textsatzModuleBelegPruefen: (typeof _textsatzModuleBelegPruefen !== 'undefined' ? _textsatzModuleBelegPruefen : undefined),
  _textsatzModulBelegtInfo: (typeof _textsatzModulBelegtInfo !== 'undefined' ? _textsatzModulBelegtInfo : undefined),
  _textsatzBelegtEintragen: (typeof _textsatzBelegtEintragen !== 'undefined' ? _textsatzBelegtEintragen : undefined),
  _TEXTSATZ_BELEGT: (typeof _TEXTSATZ_BELEGT !== 'undefined' ? _TEXTSATZ_BELEGT : undefined),
  _textsatzZusicherungFormOk: (typeof _textsatzZusicherungFormOk !== 'undefined' ? _textsatzZusicherungFormOk : undefined),
  // S8 (U2-ADR-428): die Lesestellen der Sprachbasis, damit je Stelle eine Probe OHNE Alias über das Modul laufen kann (tests/sprach-basis-modulweg.test.js).
  _sprachBasis: (typeof _sprachBasis !== 'undefined' ? _sprachBasis : undefined),
  _sprachBasisSprache: (typeof _sprachBasisSprache !== 'undefined' ? _sprachBasisSprache : undefined),
  _textsatzKennungBekannt: (typeof _textsatzKennungBekannt !== 'undefined' ? _textsatzKennungBekannt : undefined),
  _textsatzKnotenFuellen: (typeof _textsatzKnotenFuellen !== 'undefined' ? _textsatzKnotenFuellen : undefined),
  _textsatzKnotenFuellenOhnePflicht: (typeof _textsatzKnotenFuellenOhnePflicht !== 'undefined' ? _textsatzKnotenFuellenOhnePflicht : undefined),
  _textsatzListeFuellen: (typeof _textsatzListeFuellen !== 'undefined' ? _textsatzListeFuellen : undefined),
  _TEXTSATZ_ZURUECK: (typeof _TEXTSATZ_ZURUECK !== 'undefined' ? _TEXTSATZ_ZURUECK : undefined),
  _stringsAusSatz: (typeof _stringsAusSatz !== 'undefined' ? _stringsAusSatz : undefined),
  _bezeichnungenJePraefix: (typeof _bezeichnungenJePraefix !== 'undefined' ? _bezeichnungenJePraefix : undefined),
  _praefixUebersetzt: (typeof _praefixUebersetzt !== 'undefined' ? _praefixUebersetzt : undefined),

  sprachfassungLueckenAnzahl: (typeof sprachfassungLueckenAnzahl !== 'undefined' ? sprachfassungLueckenAnzahl : undefined),
  sprachfassungHinweisHTML: (typeof sprachfassungHinweisHTML !== 'undefined' ? sprachfassungHinweisHTML : undefined),
  TEXTSATZ_RUECKFAELLE: (typeof TEXTSATZ_RUECKFAELLE !== 'undefined' ? TEXTSATZ_RUECKFAELLE : undefined),
  TEXTSATZ_RUECKFALL_SPRACHE: (typeof TEXTSATZ_RUECKFALL_SPRACHE !== 'undefined' ? TEXTSATZ_RUECKFALL_SPRACHE : undefined),
  TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN: (typeof TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN !== 'undefined' ? TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN : undefined),
  TEXTSATZ_SPRACHE_EINGEBAUT: (typeof TEXTSATZ_SPRACHE_EINGEBAUT !== 'undefined' ? TEXTSATZ_SPRACHE_EINGEBAUT : undefined),
  textLesen: (typeof textLesen !== 'undefined' ? textLesen : undefined),
  textsatzSpracheAktiv: (typeof textsatzSpracheAktiv !== 'undefined' ? textsatzSpracheAktiv : undefined),
  ipsExportSprachen: (typeof ipsExportSprachen !== 'undefined' ? ipsExportSprachen : () => _formatFunction('fhir-ips.languages')()),
  // Grund leerer IPS-Pflichtabschnitte, eine Quelle für Bündel und Oberfläche (02.12.2026); typeof für ältere Kerne (opts.htmlPfad).
  ipsSektionLeergrund: (typeof ipsSektionLeergrund !== 'undefined' ? ipsSektionLeergrund : (typeof summarySectionsEmpty === 'function' ? (field, opts) => { const s = summarySectionsEmpty(opts).find((x) => x.feldId === field); return s ? { code: s.code, satz: s.satz } : null; } : undefined)),
  ipsSektionenLeergrund: (typeof ipsSektionenLeergrund !== 'undefined' ? ipsSektionenLeergrund : (typeof summarySectionsEmpty === 'function' ? summarySectionsEmpty : undefined)),
  ipsUebersetzungGeprueft: (typeof ipsUebersetzungGeprueft !== 'undefined' ? ipsUebersetzungGeprueft : (sprache) => _formatFunction('fhir-ips.translation-reviewed')(sprache)),
  chooseDocumentLanguage: (typeof chooseDocumentLanguage !== 'undefined' ? chooseDocumentLanguage : (typeof ipsExportSpracheWaehlen !== 'undefined' ? ipsExportSpracheWaehlen : undefined)),
  // One bundle with several documents, the release of an output and the terms that the person loads (U2-ADR-468, addendum 2026-12-23).
  formatBundle: (typeof formatBundle !== 'undefined' ? formatBundle : undefined),
  formatBundleReasons: (typeof formatBundleReasons !== 'undefined' ? formatBundleReasons : undefined),
  flowFormatBundleExport: (typeof flowFormatBundleExport !== 'undefined' ? flowFormatBundleExport : undefined),
  _formatReleaseReason: (typeof _formatReleaseReason !== 'undefined' ? _formatReleaseReason : undefined),
  termSource: (typeof termSource !== 'undefined' ? termSource : undefined),
  checkTerms: (typeof checkTerms !== 'undefined' ? checkTerms : undefined),
  loadTerms: (typeof loadTerms !== 'undefined' ? loadTerms : undefined),
  loadedTerms: (typeof loadedTerms !== 'undefined' ? loadedTerms : undefined),
  flowLoadTerms: (typeof flowLoadTerms !== 'undefined' ? flowLoadTerms : undefined),
  LOADED_TERMS_FORM: (typeof LOADED_TERMS_FORM !== 'undefined' ? LOADED_TERMS_FORM : undefined),
  _heldOriginal: (typeof _heldOriginal !== 'undefined' ? _heldOriginal : undefined),
  _madeByVivodepot: (typeof _madeByVivodepot !== 'undefined' ? _madeByVivodepot : undefined),
  // Documents from a template of the format module (U2-ADR-146, F5); an older kernel has functions of its own for the one format.
  formatDocuments: (typeof formatDocuments !== 'undefined' ? formatDocuments
    : (typeof kbvPkaVollmacht !== 'undefined' ? (format, jetzt, opt) => kbvPkaVollmacht(jetzt, opt) : undefined)),
  formatAngaben: (typeof formatAngaben !== 'undefined' ? formatAngaben : undefined),
  klartextHinweisVorSpeichern: (typeof klartextHinweisVorSpeichern !== 'undefined' ? klartextHinweisVorSpeichern : undefined),
  flowDocumentSeriesExport: (typeof flowDocumentSeriesExport !== 'undefined' ? flowDocumentSeriesExport
    : (typeof flowKbvPkaExport !== 'undefined' ? (format, optionen, vorab) => flowKbvPkaExport(optionen, vorab) : undefined)),
  formatDocumentsKennungen: (typeof formatDocumentsKennungen !== 'undefined' ? formatDocumentsKennungen
    : (typeof kbvPkaKennungen !== 'undefined' ? () => kbvPkaKennungen() : undefined)),
  // Until 2026-12-23 these had names after one format (IPS_BEGRIFFE, ipsBegriffeAnmelden, ipsExportSpracheWaehlen).
  TERMINOLOGY: (typeof TERMINOLOGY !== 'undefined' ? TERMINOLOGY : (typeof IPS_BEGRIFFE !== 'undefined' ? IPS_BEGRIFFE : undefined)),
  registerTerminology: (typeof registerTerminology !== 'undefined' ? registerTerminology : (typeof ipsBegriffeAnmelden !== 'undefined' ? ipsBegriffeAnmelden : undefined)),
  _browserFragtNachDauerspeicher: (typeof _browserFragtNachDauerspeicher !== 'undefined' ? _browserFragtNachDauerspeicher : undefined),
  _persistVorwarnungZeigen: (typeof _persistVorwarnungZeigen !== 'undefined' ? _persistVorwarnungZeigen : undefined),
  textsatzVolleSprachen: (typeof textsatzVolleSprachen !== 'undefined' ? textsatzVolleSprachen : undefined),
  textsatzSpracheWaehlen: (typeof textsatzSpracheWaehlen !== 'undefined' ? textsatzSpracheWaehlen : undefined),
  textsatzSprachnameEigen: (typeof textsatzSprachnameEigen !== 'undefined' ? textsatzSprachnameEigen : undefined),
  _sprachWahlHTML: (typeof _sprachWahlHTML !== 'undefined' ? _sprachWahlHTML : undefined),
  _textsatzModuleAusDepotAnmelden: (typeof _textsatzModuleAusDepotAnmelden !== 'undefined' ? _textsatzModuleAusDepotAnmelden : undefined),
  feldDefFuer: (typeof feldDefFuer !== 'undefined' ? feldDefFuer : undefined),
  _eintragStempel: (typeof _eintragStempel !== 'undefined' ? _eintragStempel : undefined),
  _chipAenderungen: (typeof _chipAenderungen !== 'undefined' ? _chipAenderungen : undefined),
  _chipKennungenNachtragen: (typeof _chipKennungenNachtragen !== 'undefined' ? _chipKennungenNachtragen : undefined),
  _liesSektorWertText: (typeof _liesSektorWertText !== 'undefined' ? _liesSektorWertText : undefined),   // Ausgabe-Tor-Wächter (d)
  rechtsraumCodefeld: (typeof rechtsraumCodefeld !== 'undefined' ? rechtsraumCodefeld : undefined),   // U2-ADR-482: W-4-Form rechtsraumCode
  // U2-ADR-363 (Zug 2, 07.09.2026) — Ab-Werk-Sprachmodule: Registry als Getter/Setter (ein
  // \`let\`, von _textsatzModuleAusDepotAnmelden() zur Laufzeit neu zugewiesen — derselbe Griff
  // wie bei aktiveLageId oben), damit ein Test sie fuer den Rot-Beweis gezielt leeren kann.
  get _TEXTSATZ_MODUL_REGISTRY() { return (typeof _TEXTSATZ_MODUL_REGISTRY !== 'undefined' ? _TEXTSATZ_MODUL_REGISTRY : undefined); },
  set _TEXTSATZ_MODUL_REGISTRY(v) { _TEXTSATZ_MODUL_REGISTRY = v; },
  // U2-ADR-401 (11.09.2026) — Widersprüche aus dem letzten _textsatzModuleAusDepotAnmelden-Lauf
  getTextsatzKonflikte: () => (typeof _letzteTextsatzKonflikte !== 'undefined' ? _letzteTextsatzKonflikte : undefined),
  _textsatzAbWerkRegistrySeed: (typeof _textsatzAbWerkRegistrySeed !== 'undefined' ? _textsatzAbWerkRegistrySeed : undefined),
  _abWerkTextsatzDeAbleiten: (typeof _abWerkTextsatzDeAbleiten !== 'undefined' ? _abWerkTextsatzDeAbleiten : undefined),
  AB_WERK_SPRACHANGEBOT_QUELLEN: (typeof AB_WERK_SPRACHANGEBOT_QUELLEN !== 'undefined' ? AB_WERK_SPRACHANGEBOT_QUELLEN : undefined),
  vorDepotSprachangebotVorhanden: (typeof vorDepotSprachangebotVorhanden === 'function' ? vorDepotSprachangebotVorhanden : undefined),
  vorDepotSprachenAngebot: (typeof vorDepotSprachenAngebot === 'function' ? vorDepotSprachenAngebot : undefined),
  vorDepotSprachKnopfHTML: (typeof vorDepotSprachKnopfHTML === 'function' ? vorDepotSprachKnopfHTML : undefined),
  vorDepotSpracheOhneModulHTML: (typeof vorDepotSpracheOhneModulHTML === 'function' ? vorDepotSpracheOhneModulHTML : undefined),
  anfuehrungszeichen: (typeof anfuehrungszeichen === 'function' ? anfuehrungszeichen : undefined),
  _STRINGS_EINGEBAUT: (typeof _STRINGS_EINGEBAUT !== 'undefined' ? _STRINGS_EINGEBAUT : undefined),
  // U2-ADR-387 (Auftrag, Ab-Werk-Rangfolge, 08.09.2026) — das logikModul-Gegenstück zu
  // _TEXTSATZ_MODUL_REGISTRY: ein \`let\`, damit ein Test die Ab-Werk-Liste für den Rot-Beweis
  // gezielt befüllen/leeren kann, ohne AB_WERK_LOGIK_MODUL_QUELLEN (eine gefrorene Konstante)
  // anzufassen.
  AB_WERK_LOGIK_MODUL_QUELLEN: (typeof AB_WERK_LOGIK_MODUL_QUELLEN !== 'undefined' ? AB_WERK_LOGIK_MODUL_QUELLEN : undefined),
  _logikModulAbWerkSeed: (typeof _logikModulAbWerkSeed !== 'undefined' ? _logikModulAbWerkSeed : undefined),
  _wizardModulAbWerkSeed: (typeof _wizardModulAbWerkSeed !== 'undefined' ? _wizardModulAbWerkSeed : undefined),
  _mitschriftNachInhalt: (typeof _mitschriftNachInhalt !== 'undefined' ? _mitschriftNachInhalt : undefined),
  _bereichsDefinitionZerlegen: (typeof _bereichsDefinitionZerlegen !== 'undefined' ? _bereichsDefinitionZerlegen : undefined),
  _bereichsAbdruck: (typeof _bereichsAbdruck !== 'undefined' ? _bereichsAbdruck : undefined),
  _bereichsDefinitionFormen: (typeof _bereichsDefinitionFormen !== 'undefined' ? _bereichsDefinitionFormen : undefined),
  _bereichsDefinitionUrteil: (typeof _bereichsDefinitionUrteil !== 'undefined' ? _bereichsDefinitionUrteil : undefined),
  /* Nur für Proben: eine Bereichsdefinition so stellen, als hätte die Inhaltsprüfung sie als ausgeliefert erkannt (steht für das
     Ergebnis von _bereichsDefinitionenPruefen; s. tests/helfer/mitschrift-als-ausgeliefert.js). */
  _alsAusgeliefertFestgestellt: (definition) => { _bereichsDefinitionVomProduktGeschrieben(definition); return definition; },
  _bereichsDefinitionAusgeliefert: (typeof _bereichsDefinitionAusgeliefert !== 'undefined' ? _bereichsDefinitionAusgeliefert : undefined),
  _bereichsDefinitionenPruefen: (typeof _bereichsDefinitionenPruefen !== 'undefined' ? _bereichsDefinitionenPruefen : undefined),
  _mitschriftBereichsDefinitionen: (typeof _mitschriftBereichsDefinitionen !== 'undefined' ? _mitschriftBereichsDefinitionen : undefined),
  _mitschriftBereicheFuerSaat: (typeof _mitschriftBereicheFuerSaat !== 'undefined' ? _mitschriftBereicheFuerSaat : undefined),
  _BEREICH_VERWEISE: (typeof _BEREICH_VERWEISE !== 'undefined' ? _BEREICH_VERWEISE : undefined),
  _BEREICH_AUS_DATEI_MERKMALE: (typeof _BEREICH_AUS_DATEI_MERKMALE !== 'undefined' ? _BEREICH_AUS_DATEI_MERKMALE : undefined),
  _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN: (typeof _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN !== 'undefined' ? _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN : undefined),
  _BEREICH_AUS_DATEI_SPEICHER: (typeof _BEREICH_AUS_DATEI_SPEICHER !== 'undefined' ? _BEREICH_AUS_DATEI_SPEICHER : undefined),
  _BEREICH_AUS_DATEI_ABSCHNITT: (typeof _BEREICH_AUS_DATEI_ABSCHNITT !== 'undefined' ? _BEREICH_AUS_DATEI_ABSCHNITT : undefined),
  _BEREICH_AUS_DATEI_FELD: (typeof _BEREICH_AUS_DATEI_FELD !== 'undefined' ? _BEREICH_AUS_DATEI_FELD : undefined),
  _BEREICH_AUS_DATEI_UNTERFELD: (typeof _BEREICH_AUS_DATEI_UNTERFELD !== 'undefined' ? _BEREICH_AUS_DATEI_UNTERFELD : undefined),
  _BEREICH_AUS_DATEI_OPTION: (typeof _BEREICH_AUS_DATEI_OPTION !== 'undefined' ? _BEREICH_AUS_DATEI_OPTION : undefined),
  _BEREICH_AUS_DATEI_FELDTYPEN: (typeof _BEREICH_AUS_DATEI_FELDTYPEN !== 'undefined' ? _BEREICH_AUS_DATEI_FELDTYPEN : undefined),
  _BEREICH_AUS_DATEI_ENTITAET: (typeof _BEREICH_AUS_DATEI_ENTITAET !== 'undefined' ? _BEREICH_AUS_DATEI_ENTITAET : undefined),
  _BEREICH_AUS_DATEI_VERWEISTYPEN: (typeof _BEREICH_AUS_DATEI_VERWEISTYPEN !== 'undefined' ? _BEREICH_AUS_DATEI_VERWEISTYPEN : undefined),
  /* Gilt dieses Bereichs-Objekt der Saat als „aus der Datei“ (nicht als ausgeliefert erkannt)? */
  _bereichAusDatei: (b) => !!_BEREICH_AUS_DATEI && _BEREICH_AUS_DATEI.has(b),
  BEREICHSSTRUKTUREN_AUSGELIEFERT_KERN: (typeof BEREICHSSTRUKTUREN_AUSGELIEFERT_KERN !== 'undefined' ? BEREICHSSTRUKTUREN_AUSGELIEFERT_KERN : undefined),
  BEREICHSTEXTE_AUSGELIEFERT_KERN: (typeof BEREICHSTEXTE_AUSGELIEFERT_KERN !== 'undefined' ? BEREICHSTEXTE_AUSGELIEFERT_KERN : undefined),
  _abWerkHerkunft: (typeof _abWerkHerkunft !== 'undefined' ? _abWerkHerkunft : undefined),
  _depotModuleAbWerkPruefen: (typeof _depotModuleAbWerkPruefen !== 'undefined' ? _depotModuleAbWerkPruefen : undefined),
  // Ab Werk über das Release-Manifest (19.12.2026), je mit typeof-Schutz für ältere Fassungen.
  abWerkBereit: (typeof abWerkBereit === 'function' ? abWerkBereit : undefined),
  abWerkModule: (typeof abWerkModule === 'function' ? abWerkModule : undefined),
  _releaseManifestPruefen: (typeof _releaseManifestPruefen === 'function' ? _releaseManifestPruefen : undefined),
  VOLLEXPORT_STRUKTURELL_SCHLUESSEL: (typeof VOLLEXPORT_STRUKTURELL_SCHLUESSEL !== 'undefined' ? VOLLEXPORT_STRUKTURELL_SCHLUESSEL : undefined),
  /* Nur für Proben: ein Modul als „nach Inhalt ab Werk festgestellt“ merken — steht für das Ergebnis von _depotModuleAbWerkPruefen bzw.
     für Inhalt, den ein konfektioniertes Produkt ab Werk trägt. Wer die Prüfung selbst proben will, nimmt _depotModuleAbWerkPruefen. */
  _alsAbWerkFestgestellt: (m) => { if (!_ABWERK_BELEGT) _ABWERK_BELEGT = new WeakSet(); if (m && typeof m === 'object') _ABWERK_BELEGT.add(m); return m; },
  // Strang A, Schnitt-Vorbedingung (17.09.2026) — die produktunabhängige Ab-Werk-Quelle der
  // zwei Auszüge (erbschein-vorbereitung/zugang-zum-recht-beratungshilfe), unabhängig von
  // AB_WERK_LOGIK_MODUL_QUELLEN (die ist produktspezifisch, s. dort) und vom Bündel.
  AB_WERK_LOGIK_MODUL_AUSZUEGE_QUELLEN: (typeof AB_WERK_LOGIK_MODUL_AUSZUEGE_QUELLEN !== 'undefined' ? AB_WERK_LOGIK_MODUL_AUSZUEGE_QUELLEN : undefined),
  _abWerkAuszugPflicht: (typeof _abWerkAuszugPflicht !== 'undefined' ? _abWerkAuszugPflicht : undefined),
  // U2-ADR-398 (08.09.2026) — Bereich-Pendant, für Proben direkt gegen die Mitschrift-
  // Rangfolge testbar, ohne den Umweg über _bereichsModuleAusDepotAnmelden.
  AB_WERK_BEREICH_QUELLEN: (typeof AB_WERK_BEREICH_QUELLEN !== 'undefined' ? AB_WERK_BEREICH_QUELLEN : undefined),
  _bereichModulAbWerkSeed: (typeof _bereichModulAbWerkSeed !== 'undefined' ? _bereichModulAbWerkSeed : undefined),
  // AB_WERK-Mitschrift Fach 8/9 (18.09.2026, Schnitt-Nachtrag, Fund -d2) — fehlten hier
  // bislang ganz, nicht nur ungeprüft: ein Test, der die Rundlauf-Wirklichkeit dieser beiden
  // Fächer prüfen wollte, konnte sie über V. nicht einmal LESEN. typeof-abgesichert wie die
  // Nachbarn — ein historischer Kern (KERN_HTML_PATH auf einen älteren Commit) kennt sie noch
  // nicht. KEINE Backticks in diesem Kommentar — EXPORT_HOOK ist selbst ein Template-Literal.
  AB_WERK_SITUATIONEN_QUELLEN: (typeof AB_WERK_SITUATIONEN_QUELLEN !== 'undefined' ? AB_WERK_SITUATIONEN_QUELLEN : undefined),
  AB_WERK_DOKUMENT_MODULE: (typeof AB_WERK_DOKUMENT_MODULE !== 'undefined' ? AB_WERK_DOKUMENT_MODULE : undefined),
  // Fach 10 (18.09.2026) — Wizard-Quellen, dieselbe Lücke, dritter Fund.
  AB_WERK_WIZARD_QUELLEN: (typeof AB_WERK_WIZARD_QUELLEN !== 'undefined' ? AB_WERK_WIZARD_QUELLEN : undefined),
  get _abWerkLogikModule() { return (typeof _abWerkLogikModule !== 'undefined' ? _abWerkLogikModule : undefined); },
  set _abWerkLogikModule(v) { _abWerkLogikModule = v; },
  _logikModuleAlle: (typeof _logikModuleAlle !== 'undefined' ? _logikModuleAlle : undefined),
  // 17.09.2026 (Pro-Struktur wie Privat): Übernahmen beim Öffnen und die Karten „Weitere Bereiche".
  VORLAGEN_UEBERNAHME_BEFUND: (typeof VORLAGEN_UEBERNAHME_BEFUND !== 'undefined' ? VORLAGEN_UEBERNAHME_BEFUND : undefined),
  _vorlagenFelderInBereichUebernehmen: (typeof _vorlagenFelderInBereichUebernehmen !== 'undefined' ? _vorlagenFelderInBereichUebernehmen : undefined),
  _proIdentitaetUebernehmen: (typeof _proIdentitaetUebernehmen !== 'undefined' ? _proIdentitaetUebernehmen : undefined),
  logikModuleAlsKarten: (typeof logikModuleAlsKarten !== 'undefined' ? logikModuleAlsKarten : undefined),
  // Auftrag, Ab-Werk-Rangfolge (08.09.2026) — Sprach-Pendant zu AB_WERK_LOGIK_MODUL_QUELLEN:
  // null im nativen Gerüst, von produkt-konfektionieren.js per Text-Ersetzung eingebacken. Bleibt
  // bleibt \`const\` im Kern (kein Setter hier) — Backen geschieht am Dateitext, nicht zur Laufzeit.
  AB_WERK_SPRACHE_PRODUKT: (typeof AB_WERK_SPRACHE_PRODUKT !== 'undefined' ? AB_WERK_SPRACHE_PRODUKT : undefined),
  get _vorDepotSpracheAktiv() { return (typeof _vorDepotSpracheAktiv !== 'undefined' ? _vorDepotSpracheAktiv : undefined); },
  set _vorDepotSpracheAktiv(v) { _vorDepotSpracheAktiv = v; },
  // U2-ADR-363 (Zug 2, Fund): der manuelle Vor-Depot-Schalter — getrennt von
  // _vorDepotSpracheAktiv (Sprache eines echten, geladenen Vor-Depot-Moduls), s. Kopf-
  // Kommentar am VOR-DEPOT-SPRACHSCHALTER-Block in vivodepot.html.
  get _vorDepotSprache() { return (typeof _vorDepotSprache !== 'undefined' ? _vorDepotSprache : undefined); },
  set _vorDepotSprache(v) { _vorDepotSprache = v; },
  get AMTLICHE_UEBERSETZUNG_FESTSTELLUNG() { return (typeof AMTLICHE_UEBERSETZUNG_FESTSTELLUNG !== 'undefined' ? AMTLICHE_UEBERSETZUNG_FESTSTELLUNG : undefined); },
  set AMTLICHE_UEBERSETZUNG_FESTSTELLUNG(v) { AMTLICHE_UEBERSETZUNG_FESTSTELLUNG = v; },
  amtlicheUebersetzungVermerkNoetig: (typeof amtlicheUebersetzungVermerkNoetig !== 'undefined' ? amtlicheUebersetzungVermerkNoetig : undefined),
  // Herausgeben mit Anlass (18.10.2026): Zählung der eigenen Angaben, Aufteilung offen/weitere und ihre Grenze.
  _anlassEigeneAngaben: (typeof _anlassEigeneAngaben !== 'undefined' ? _anlassEigeneAngaben : undefined),
  anlaesseHerausgebenAufteilen: (typeof anlaesseHerausgebenAufteilen !== 'undefined' ? anlaesseHerausgebenAufteilen : undefined),
  HERAUSGEBEN_ANLAESSE_SICHTBAR: (typeof HERAUSGEBEN_ANLAESSE_SICHTBAR !== 'undefined' ? HERAUSGEBEN_ANLAESSE_SICHTBAR : undefined),
  // FELD-HINWEIS-NICHT-VERKNUEPFT / FELD-FEHLER-NICHT-ZUGEORDNET (23.10.2026) — typeof-gesichert für ältere Kerne (htmlPfad).
  feldHinweisHTML: (typeof feldHinweisHTML !== 'undefined' ? feldHinweisHTML : undefined),
  FELDGRUPPE_OFFEN_AB_WERK: (typeof FELDGRUPPE_OFFEN_AB_WERK !== 'undefined' ? FELDGRUPPE_OFFEN_AB_WERK : undefined),
  _kartenZustand: (typeof _kartenZustand !== 'undefined' ? _kartenZustand : undefined),
  feldHinweisTeilen: (typeof feldHinweisTeilen !== 'undefined' ? feldHinweisTeilen : undefined),
  feldFehlerSetzen: (typeof feldFehlerSetzen !== 'undefined' ? feldFehlerSetzen : undefined),
  feldFehlerLoesen: (typeof feldFehlerLoesen !== 'undefined' ? feldFehlerLoesen : undefined),
  feldFehlerMeldungHTML: (typeof feldFehlerMeldungHTML !== 'undefined' ? feldFehlerMeldungHTML : undefined),
};
`;

// Kern-Verschluss (18.09.2026, U2-ADR-509): Script 2 schließt seither mit einem IIFE, das
// alle Top-Level-Namen bis auf eine benannte, kleine Fläche einschließt (Marker in
// vivodepot.html: `@vd-kern-verschluss-ende`, direkt vor der schließenden Klammer). Sowohl
// EXPORT_HOOK als auch die Codelisten-Blöcke unten rufen Kern-Namen BARE auf — sie müssen
// darum INNERHALB dieser Klammer laufen, nicht dahinter angehängt werden (sonst
// `ReferenceError: <name> is not defined`, gemessen an allen 92 Proben der Batterie).
const KERN_VERSCHLUSS_MARKER = '@vd-kern-verschluss-ende';
function spliceVorKernVerschluss(script2Text, einfuegen) {
  const idx = script2Text.indexOf(KERN_VERSCHLUSS_MARKER);
  if (idx < 0) {
    // Kern-Verschluss-Nachtrag (18.09.2026): KERN_HTML_PATH ist der im ganzen Modul dokumentierte,
    // ausdrückliche Weg, einen HISTORISCHEN (vor dem Kern-Verschluss liegenden) Kern zu laden
    // (s. Kommentar an HTML_PATH oben; dieselbe Umlenkung nutzen u. a. docx-streichung-
    // gegenprobe.test.js, u2-adr-257-format-schreiber.test.js, wizard-optionen-aus-
    // materialisieren-u2-adr-341.test.js). Ein solcher Stand kennt den Marker naturgemäß
    // nicht — keine Regression, sondern die erklärte Absicht der Testdatei, GENAU diesen
    // älteren Stand zu prüfen. Vor dem Verschluss liefen EXPORT_HOOK/Codelisten im selben,
    // flachen Geltungsbereich wie der Rest von Script 2 (script1 + script2 + Codelisten +
    // EXPORT_HOOK, ohne Splice — s. dceab851); ein Anhängen HINTER dem Text bildet dieses
    // damalige, marker-lose Verhalten unverändert nach.
    //
    // Fehlt der Marker dagegen im STANDARD-Pfad (kein KERN_HTML_PATH gesetzt, also im heutigen
    // vivodepot.html), bleibt es beim harten Fehler unten — dort wäre ein fehlender Marker eine
    // echte Regression (der Kern-Verschluss entfernt oder der Marker umbenannt), kein
    // historischer Stand, und darf nicht still überbrückt werden.
    if (process.env.KERN_HTML_PATH) {
      return script2Text + '\n' + einfuegen;
    }
    throw new Error('load-kern.js: Marker "' + KERN_VERSCHLUSS_MARKER + '" fehlt in Script 2 — '
      + 'EXPORT_HOOK/Codelisten können ohne ihn nicht in den Kern-Geltungsbereich gespleisst werden. '
      + 'Wurde der Kern-Verschluss (IIFE um Script 2) entfernt oder der Marker umbenannt?');
  }
  // Vor die MARKER-ZEILE einfügen, nicht mitten hinein — der Marker bleibt lesbar direkt vor
  // der schließenden Klammer, wie in vivodepot.html selbst.
  const zeilenstart = script2Text.lastIndexOf('\n', idx) + 1;
  return script2Text.slice(0, zeilenstart) + einfuegen + '\n' + script2Text.slice(zeilenstart);
}

// Paket 3: die @vd-codeliste-<script>-Blöcke am Dateiende EINES ÄLTEREN KERNS (KERN_HTML_PATH). Sie rufen das in
// Script 2 definierte codeListeAnmelden() — im Browser liefen sie nach der App; hier spleissen wir sie in die
// zusammengefügte Quelle VOR dem Kern-Verschluss (s. spliceVorKernVerschluss). Seit U2-ADR-494 (09.10.2026) stehen die
// Code-Listen des heutigen Kerns als Region CODE-LISTEN schon IN Script 2; dort findet diese Funktion nichts.
// jsPDF & andere Blöcke werden NICHT geladen (nur Blöcke, deren Inhalt mit
// `/* @vd-codeliste */` beginnt).
function extrahiereCodelisten(html) {
  const OPEN = '<script>', CLOSE = '</script>';
  const blocks = [];
  let from = 0;
  while (true) {
    const o = html.indexOf(OPEN, from);
    if (o < 0) break;
    const oe = o + OPEN.length;
    const c = html.indexOf(CLOSE, oe);
    if (c < 0) break;
    const inhalt = html.slice(oe, c);
    /* A58 (29.07.2026): `@vd-lebenslagen` kommt hinzu — der generierte Lebenslagen-Katalog ist
       derselbe Fall wie eine Code-Liste (Produktdaten, die nach Script 2 ihren Anmelder rufen).
       Als Liste geführt und nicht als zweite `if`-Zeile, damit der nächste Produktdaten-Block
       eine Marke ergänzt und keinen Zweig. */
    if (['/* @vd-codeliste', '/* @vd-lebenslagen', '/* @vd-terminologie'].some((m) => inhalt.trimStart().startsWith(m))) blocks.push(inhalt);
    from = c + CLOSE.length;
  }
  return blocks;
}

/* ── Minimale, aber ECHT funktionsfähige IndexedDB-Attrappe (Nachtrag 08.08.2026) ──────
   Gesamtumbau-Auftrag Zug 2 führt eine Boot-Zeit-Funktionsprobe ein (öffnen, schreiben,
   zurücklesen, löschen — echt gegen VdStore, kein Sonderpfad), die JETZT bei JEDEM
   ladeKern()-Aufruf automatisch mitläuft (booteEingang() steht unbedingt am Skript-Ende).
   14 bestehende Aufrufstellen reichen `indexedDB: {}` — ein reines Capability-Flag-Objekt
   ohne `.open` — nur um hatIndexedDB()===true zu erzwingen; sie erwarten NIE, dass darauf
   tatsächlich geschrieben wird. Ohne diese Attrappe würde die neue Probe GENAU DAS bei
   jedem dieser Tests versuchen, an der fehlenden `.open`-Methode scheitern und
   internerSpeicherModus() für den Rest des Tests still auf false kippen — ein
   Test-Infrastruktur-Artefakt, keine reale Aussage über echtes Safari. Diese Attrappe
   macht `indexedDB: {}` wieder das, was es immer war: ein funktionierender, isolierter
   Speicher pro ladeKern()-Aufruf. Tests, die eine ECHT kaputte Senke stellen wollen,
   injizieren weiterhin gezielt über `VdStore._backendSetzen(...)` — das hat immer Vorrang
   vor dieser Attrappe, weil es die Backend-Wahl selbst ersetzt statt indexedDB.open(). */
function _fakeIndexedDbFactory() {
  const datenbanken = new Map();   // name -> { version, stores: Map(storeName -> { keyPath, data: Map }) }
  return {
    open(name, version) {
      const req = {};
      queueMicrotask(() => {
        try {
          if (!datenbanken.has(name)) datenbanken.set(name, { version: 0, stores: new Map(), handle: null });
          const db = datenbanken.get(name);
          const zielVersion = typeof version === 'number' ? version : (db.version || 1);
          if (!db.handle) {
            db.handle = {
              objectStoreNames: { contains: (n) => db.stores.has(n) },
              createObjectStore: (n, o) => { db.stores.set(n, { keyPath: (o && o.keyPath) || 'id', data: new Map() }); },
              close: () => {},
              transaction: (storeNames) => {
                const n = Array.isArray(storeNames) ? storeNames[0] : storeNames;
                const store = db.stores.get(n);
                const tx = { oncomplete: null, onabort: null, onerror: null };
                tx.objectStore = () => ({
                  put: (rec) => {
                    const rq = {};
                    queueMicrotask(() => { store.data.set(rec[store.keyPath], rec); if (rq.onsuccess) rq.onsuccess(); if (tx.oncomplete) tx.oncomplete(); });
                    return rq;
                  },
                  get: (key) => {
                    const rq = {};
                    queueMicrotask(() => { rq.result = store.data.get(key); if (rq.onsuccess) rq.onsuccess(); });
                    return rq;
                  },
                  delete: (key) => {
                    const rq = {};
                    queueMicrotask(() => { store.data.delete(key); if (rq.onsuccess) rq.onsuccess(); if (tx.oncomplete) tx.oncomplete(); });
                    return rq;
                  },
                  getAll: () => {
                    const rq = {};
                    queueMicrotask(() => { rq.result = Array.from(store.data.values()); if (rq.onsuccess) rq.onsuccess(); });
                    return rq;
                  },
                });
                return tx;
              },
            };
          }
          req.result = db.handle;
          const brauchtUpgrade = zielVersion > db.version;
          if (brauchtUpgrade) { db.version = zielVersion; if (req.onupgradeneeded) req.onupgradeneeded({ target: req }); }
          if (req.onsuccess) req.onsuccess({ target: req });
        } catch (e) {
          req.error = e;
          if (req.onerror) req.onerror({ target: req });
        }
      });
      return req;
    },
  };
}

// opts (optional, rückwärts-kompatibel): { indexedDB, navigator, location } werden
// in den Sandkasten injiziert. Ohne opts bleibt das Verhalten unverändert
// (kein indexedDB/navigator/location top-level → Node = Datei-Modus/In-Memory).
// Damit lassen sich die echten IDB-/Capability-Pfade gegen einen Mock prüfen,
// ohne Test-Haken in die HTML einzubauen (U2-ADR-004).
/* ── KENNUNGS-PRÜFUNG an den Test-Schreibwegen (Kennungs-Umbau „Englisch vor v1", 15.09.2026) ──
   DER BEFUND, AUS DEM SIE KOMMT. `sektorFeldSetzen`, `listenEintragHinzufuegen` und
   `-Aktualisieren` nehmen eine Kennung, die das Modell nicht kennt, STILL an — einen alten
   Bereich (`identitaet`), ein altes Feld (`vorname`), einen alten Unterfeld-Schlüssel (`nr`).
   Nach der Umbenennung liefen darum rund zwanzig GRÜNE Proben mit alten Schlüsseln: sie
   schrieben ins Leere und prüften nichts, oder sie pinnten einen Kern-Fehler fest, der die
   alten Schlüssel noch las (Unit-Batches 2–5 der Kampagne, Commit-Nachrichten dort).

   WARUM HIER UND NICHT IM PRODUKT (Entscheidung, 15.09.2026). Ein Wurf im Kern könnte
   Import und Migration alter Depots brechen — die DoD verlangt, dass v515-Depots aufgehen.
   Die Prüfung sitzt deshalb NUR an den exportierten Funktionen, die eine Probe direkt ruft.
   Die Kern-internen Aufrufe (Import, Migration, Assistenten) laufen über die Closure-Bindung
   und sehen diese Hülle nicht: ein Fixture-Import über den Migrationsweg ist kein Verstoß.

   GEPRÜFT WIRD GEGEN DAS MODELL, nicht gegen eine Liste: Bereich/Feld über `feldDefFuer`
   (kennt auch den Listen-Selektor), Unterfeld-Schlüssel über `unterFelder` des Listenfelds.
   Ein Bereich, den das Modell GAR NICHT führt, ist nur dann ein Verstoß, wenn er eine frühere
   Bereichs-ID ist (KENNUNG_MAPPING des Kerns, `bereichAlt`). Mechanik-Proben mit einem
   synthetischen Bereich (`test_sektor`) prüfen gerade nicht das Modell und bleiben unberührt.
   Erlaubt sind zusätzlich die Zeilen-Metadaten, die der Kern selbst an eine Zeile stempelt
   (EINTRAG_META_ERLAUBT) und Schlüssel mit `_`-Präfix (Plan-Nutzlast wie `_person`).
   Dasselbe am Personen-Register (`personHinzufuegen`/`-Aktualisieren`): gegen
   MENSCHEN_REGISTER_FELD.unterFelder. Eine Probe, die einen Schlüssel schreibt, den das Register
   nicht führt (seit Schema 88 etwa den alten deutschen Namen statt `birthDate`), schriebe ins
   Leere, weil personHinzufuegen unbekannte Schlüssel still verwirft.

   ABSCHALTEN, wo eine Probe das Unbekannte ABSICHTLICH schreibt (Verwaisungs-, Rettungs-,
   Negativproben): `ladeKern({ kennungsPruefungAus: true })` — oder, mitten in einer Probe, die
   ungehüllte Produktfunktion über `V.__ungeprueft.<name>` (für Proben, die gerade belegen, DASS
   der Kern Unbekanntes klaglos annimmt, A379). Roter Beweis:
   tests/load-kern-kennungspruefung.test.js. */
const EINTRAG_META_ERLAUBT = new Set(['id', 'rechtsraum', 'rechtsraumAngenommen', 'katalogStand',
  'geprueft', 'geprueftAm', 'geprueftFuer', 'herkunft', 'subDepotAbgelehnt']);
// personHinzufuegen nimmt diese zwei an, ohne dass MENSCHEN_REGISTER_FELD sie als Unterfeld führt
// (T3, 31.07.2026: Fachrichtung/Notariatsnummer aus dem b16-Import). `schluessel` ist der
// Nachschlage-Schlüssel der Persona-Fixtures (`p[m.schluessel] = V.personHinzufuegen(m)`) — er wird
// nie gespeichert und gehört nicht zum Modell, ist aber auch kein Kennungsfehler.
const PERSON_ZUSATZ_ERLAUBT = new Set(['id', 'fachrichtung', 'notariatsnummer', 'schluessel']);
function _kennungsPruefungAnlegen(V) {
  /* Dieselben Auflösungswege wie `kennungFeldDef` im Kern: eingebauter Katalog, angedocktes Feld
     (`data.feldDefinitionen`, U2-ADR-037), Rollen-/Cross-Ref-Feld — dazu die flachen Felder, die
     ein Assistent in einen Bereich schreibt, ohne dass der Katalog sie führt (pvwiz). Ohne die
     letzten drei meldete die Prüfung Felder, die es gibt, nur nicht in SEKTOR_BY_ID. */
  const wizardFeld = (s, f) => {
    for (const w of (Array.isArray(V.WIZARDS) ? V.WIZARDS : [])) {
      for (const st of w.schritte || []) {
        if (!st || !st.feld || st.feld.id !== f) continue;
        let z = st.ziel || w.ziel;
        try { if (typeof V.wizardSchrittZiel === 'function') z = V.wizardSchrittZiel(w, st) || z; } catch (_) { /* Rückfall oben */ }
        if (z && z.sektor === s && !z.liste) return st.feld;
      }
    }
    return undefined;
  };
  const defFuer = (s, f) => {
    const versuch = (fn) => { try { return fn(); } catch (_) { return undefined; } };
    return versuch(() => typeof V.feldDefFuer === 'function' && V.feldDefFuer(s, f))
      || versuch(() => typeof V._angedockteFeldDef === 'function' && V._angedockteFeldDef(s, f))
      || versuch(() => { const x = typeof V.crossRefFeldUndRoh === 'function' && V.crossRefFeldUndRoh(s, f); return x && x.feld; })
      || wizardFeld(s, f)
      || undefined;
  };
  const fehler = (text) => {
    const e = new Error('KENNUNGS-PRÜFUNG (tests/load-kern.js): ' + text
      + ' — das Modell kennt diese Kennung nicht. Alte Kennung? Neue steht in '
      + 'docs/umbau-englisch-vor-v1/kennung-mapping.json. Schreibt die Probe das Unbekannte absichtlich: '
      + 'ladeKern({ kennungsPruefungAus: true }).');
    e.code = 'VD_KENNUNG_UNBEKANNT';
    return e;
  };
  const bereichBekannt = (s) => !!(V.SEKTOR_BY_ID && Object.prototype.hasOwnProperty.call(V.SEKTOR_BY_ID, s));
  const bereichFrueher = (s) => Array.isArray(V.KENNUNG_MAPPING) && V.KENNUNG_MAPPING.some((e) => e.bereichAlt === s);
  const bereichPruefen = (s) => {   // true: im Modell, weiter prüfen · false: synthetisch, nichts zu prüfen
    if (bereichBekannt(s)) return true;
    if (bereichFrueher(s)) throw fehler('früherer Bereich „' + s + '"');
    return false;
  };
  const feldPruefen = (s, f) => {
    if (!bereichPruefen(s)) return;
    if (!defFuer(s, f)) throw fehler('Bereich/Feld „' + s + '.' + f + '"');
  };
  const eintragPruefen = (s, f, eintrag) => {
    if (!bereichPruefen(s)) return;
    const def = defFuer(s, f);
    if (!def) throw fehler('Bereich/Liste „' + s + '.' + f + '"');
    if (!eintrag || typeof eintrag !== 'object' || !Array.isArray(def.unterFelder)) return;
    const bekannt = new Set(def.unterFelder.map((u) => u.id));
    const fremd = Object.keys(eintrag).filter((k) => !bekannt.has(k) && !EINTRAG_META_ERLAUBT.has(k) && k[0] !== '_');
    if (fremd.length) throw fehler('Unterfeld-Schlüssel ' + fremd.map((k) => '„' + k + '"').join(', ') + ' in „' + s + '.' + f + '"');
  };
  const personPruefen = (patch) => {
    if (!patch || typeof patch !== 'object') return;
    const reg = V.MENSCHEN_REGISTER_FELD;
    if (!reg || !Array.isArray(reg.unterFelder) || !reg.unterFelder.length) return;   // ohne Modul (blankes Gerüst) führt das Register keine Felder
    const bekannt = new Set(reg.unterFelder.map((u) => u.id));
    const fremd = Object.keys(patch).filter((k) => !bekannt.has(k) && !PERSON_ZUSATZ_ERLAUBT.has(k) && k[0] !== '_');
    if (fremd.length) throw fehler('Personen-Register-Schlüssel ' + fremd.map((k) => '„' + k + '"').join(', '));
  };
  const huellen = {
    personHinzufuegen: (orig) => function (patch, ...rest) { personPruefen(patch); return orig.call(this, patch, ...rest); },
    personAktualisieren: (orig) => function (id, patch, ...rest) { personPruefen(patch); return orig.call(this, id, patch, ...rest); },
    sektorFeldSetzen: (orig) => function (s, f, ...rest) { feldPruefen(s, f); return orig.call(this, s, f, ...rest); },
    listenEintragHinzufuegen: (orig) => function (s, f, eintrag, ...rest) { eintragPruefen(s, f, eintrag); return orig.call(this, s, f, eintrag, ...rest); },
    listenEintragAktualisieren: (orig) => function (s, f, idx, eintrag, ...rest) { eintragPruefen(s, f, eintrag); return orig.call(this, s, f, idx, eintrag, ...rest); },
  };
  const ungeprueft = {};
  for (const [name, huelle] of Object.entries(huellen)) {
    if (typeof V[name] === 'function') { ungeprueft[name] = V[name]; V[name] = huelle(V[name]); }
  }
  V.__ungeprueft = Object.freeze(ungeprueft);
}

/* Schnitt-Nachtrag (17.09.2026, bewusste Entscheidung): mit BUERGERMODUL_BUENDEL entfernt ist
   AB_WERK_BEREICH_QUELLEN im nativen Gerüst LEER (bereicheAlle() === 0, gewollt) — jeder Test, der
   ladeKern() bisher unbesehen als "ein Produkt mit dreizehn Bereichen" nutzte, prüfte in Wahrheit
   das nackte Gerüst. `ladeKern()` liefert darum standardmäßig das STANDARD-PRODUKT (privat-de:
   Gerüst + die dreizehn nativen Templates), nicht das nackte Gerüst — Umkehr der bisherigen
   Voreinstellung, nicht neu erfunden: derselbe Weg, den ein echtes Produkt geht
   (tools/lib/produkt-text-erzeugen.js, modulPfade aus tools/lib/vier-produkte.js), keine
   Testkern-Abkürzung. `ladeKern({ blank: true })` fordert das nackte Gerüst ausdrücklich an.
   NUR beim Standard-Pfad (kein KERN_HTML_PATH-Override, kein `blank`) gebacken — ein Test, der
   selbst schon einen bestimmten Kern-Text angibt (eigener Pfad ODER `blank`), meint das absichtlich
   so, keine zusätzliche Bäckerei obendrauf. */
function _standardProduktBaken(html, opts) {
  opts = opts || {};
  const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
  // S1 (20.09.2026, U2-ADR-426): das Gerüst trägt keinen englischen Satz mehr. Ein Test, der „Englisch ist
  // aktiv" misst, bäckt das ENGLISCHE Standardprodukt: `ladeKern({ produkt: 'privat-en' })` oder — für eine
  // ganze Datei — `process.env.VD_TEST_PRODUKT = 'privat-en'` vor dem require. Vorgabe bleibt privat-de.
  const privatDe = PRODUKTE.find((p) => p.slug === (opts.produkt || process.env.VD_TEST_PRODUKT || 'privat-de'));
  if (!privatDe) throw new Error('ladeKern: unbekanntes Produkt ' + (opts.produkt || process.env.VD_TEST_PRODUKT));
  // `opts` reicht wie bisher ganz an modulDateienFuer() durch (bereichTemplateVerzeichnis, abWerkFixtureVerzeichnis,
  // standardVorlagenVerzeichnis, textsatzDeModulPfad); `opts.ohneBereiche` (19.09.2026, U2-ADR-312) filtert davor.
  // Gebacken wird über den Auslieferungs-Backschritt (tests/produkt-test-backen.js), mit der einen benannten
  // Test-Option mitEntwicklerleiste.
  const { testProduktText } = require('./produkt-test-backen.js');
  return testProduktText(html, { ...opts, slug: privatDe.slug, ohneBereiche: !!opts.ohneBereiche, ausAblage: true });
}

/* Der Bereichs-Katalog im Gerüst (23.12.2026): der Kern bildet die eingebauten Bereichs-Kennungen aus der Region BEREICHE_NATIV_KATALOG und legt ohne
   sie kein Depot an. Jeder Kern-Text mit leerer Region bekommt hier dieselbe Moduldatei, die der Bau in jedes Produkt setzt. Einzeilig, die
   Zeilen bleiben. `opts.ohneBereichsKatalog` lässt die Region leer: für Proben, die das Fehlen zeigen. Ein Kern mit eigener Liste bleibt, wie er ist. */
const KATALOG_LEER = '\nconst BEREICHE_NATIV_KATALOG = null;\n';
let _katalogZeile = null;
function _bereichsKatalogEinsetzen(html) {
  if (!html.includes(KATALOG_LEER) || !html.includes('const BEREICH_IDS_EINGEBAUT = Object.freeze(Object.keys(')) return html;
  if (!_katalogZeile) {
    const repo = path.join(__dirname, '..');
    const pfad = require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(repo, require('../tools/lib/vier-produkte.js').BEREICHE_NATIV_KATALOG_PFAD);
    _katalogZeile = '\nconst BEREICHE_NATIV_KATALOG = ' + JSON.stringify(JSON.parse(fs.readFileSync(pfad, 'utf8'))).replace(/</g, '\\u003c') + ';\n';
  }
  return html.replace(KATALOG_LEER, () => _katalogZeile);
}

/* Für die Abdeckung: jede Region `NAME:BEGIN … NAME:END`, die der Bau füllt (Listen, Wortlaute, Icons), bekommt wieder so viele Zeilen wie in
   der Datei. Ihr Inhalt rückt in eine Zeile; Zeilenkommentare trügen das nicht, dann bricht es ab. An der Stelle des Nachlade-Zweigs, den
   der Bau herausnimmt, stehen gleich viele leere Zeilen. */
function _zeilenWieDatei(html, platte) {
  const REGION = /((?:\/\*|<!--) ([A-Z][A-Z0-9-]+):BEGIN[^\n]*\n)([\s\S]*?)((?:\/\*|<!--) \2:END)/g;
  const zeilen = (t) => t.split('\n').length - 1;
  // Ein Name kann mehrfach stehen (die Entwicklerleiste in Stil, Markup und Skript): verglichen wird das n-te Vorkommen mit dem n-ten.
  const zaehler = () => { const n = new Map(); return (name) => { n.set(name, (n.get(name) || 0) + 1); return name + '#' + n.get(name); }; };
  const alt = zaehler(), neu = zaehler();
  const soll = new Map([...platte.matchAll(REGION)].map((m) => [alt(m[2]), zeilen(m[3])]));
  html = html.replace(REGION, (ganz, a, name, inhalt, e) => {
    const k = neu(name);
    if (!soll.has(k) || soll.get(k) === zeilen(inhalt)) return ganz;
    if (/(^|\s)\/\//m.test(inhalt)) throw new Error('Abdeckung: die Region ' + name + ' trägt Zeilenkommentare und lässt sich nicht in eine Zeile setzen');
    return a + inhalt.trimEnd().split('\n').join(' ') + '\n'.repeat(soll.get(k)) + e;
  });
  const [von, bis] = require('../tools/lib/produkt-text-erzeugen.js').VOR_DEPOT_NACHLADEN_MARKEN;
  const i = platte.indexOf(von);
  if (i < 0 || html.includes(von)) return html;
  const davor = platte.slice(Math.max(0, i - 200), i);
  const stelle = html.indexOf(davor);
  if (stelle < 0 || html.indexOf(davor, stelle + 1) >= 0) throw new Error('Abdeckung: die Stelle des Nachlade-Zweigs ist nicht eindeutig');
  const n = zeilen(platte.slice(i, platte.indexOf(bis) + bis.length + 1));
  return html.slice(0, stelle + davor.length) + '\n'.repeat(n) + html.slice(stelle + davor.length);
}

function ladeKern(opts) {
  opts = opts || {};
  // `opts.htmlPfad` (01.10.2026): ein anderer Kern für DIESEN Aufruf — etwa eine ältere ausgelieferte Fassung, die eine
  // neu geschriebene Datei öffnen soll. Wie KERN_HTML_PATH: genau dieser Text, ungebacken (außer mit opts.backen).
  // Beide Schritte merkt sich das Prüfgerüst je Prozess nach dem Inhalt ihrer Eingaben (tests/produkt-test-backen.js).
  const { mitBibliothekenGemerkt, listenFuellenGemerkt } = require('./produkt-test-backen.js');
  // Unter `npm test` dürfen sie aus der Ablage des Laufs kommen, die sein Start gebaut hat (tests/product-store.js).
  let html = mitBibliothekenGemerkt(fs.readFileSync(opts.htmlPfad || HTML_PATH, 'utf8'), undefined, true);
  // Für den Fassungsvergleich (s. fassungsAbweichung oben): der Text, wie er auf der Platte liegt, vor jedem Backen.
  const geladenerPfad = opts.htmlPfad || HTML_PATH;
  const geladenerRohtext = html;
  // Die Ab-Werk-Listen stehen in der Quelldatei leer; geladen wird wie gebaut (tools/lib/ab-werk-listen.js). `opts.ohneAbWerkListen`: der ungefüllte Kern.
  if (!opts.ohneAbWerkListen) html = listenFuellenGemerkt(html, undefined, true);
  // `opts.backen` (19.09.2026): auch bei umgelenktem KERN_HTML_PATH das Standard-Produkt backen. Für
  // Proben, die den Quelltext MUTIEREN (Rot-Beweis an einer Kopie) und danach ein volles Produkt
  // brauchen — ohne diese Angabe meint KERN_HTML_PATH „genau diesen Text", also das nackte Gerüst.
  if (!opts.blank && ((!process.env.KERN_HTML_PATH && !opts.htmlPfad) || opts.backen)) html = _standardProduktBaken(html, opts);
  // `opts.mitInhaltsModulen` (22.12.2026), nur mit `blank`: das Gerüst mit den Inhalts-Modulen und den Feld-Umzügen ab Werk, sonst nichts gebacken. Für
  // Proben und Erhebungen, die ein älteres Depot im Gerüst heben: ohne die Umzugsgruppen lässt der Kern es unverändert (U2-ADR-161).
  if (opts.blank && opts.mitInhaltsModulen) html = require('./produkt-test-backen.js').geruestMitModulArten(html, ['inhalt', 'feldUmzuege']);
  // `opts.mitModulArten` (23.12.2026), nur mit `blank`: das Gerüst mit genau diesen Modularten ab Werk, etwa der Form der Kennungssysteme (`formatZuordnung`).
  if (opts.blank && opts.mitModulArten) html = require('./produkt-test-backen.js').geruestMitModulArten(html, opts.mitModulArten);
  if (opts.ohneAbWerkListen) html = require('../tools/lib/ab-werk-listen.js').listenLeeren(html).text;   // das Backen füllt sie
  if (!opts.ohneBereichsKatalog) html = _bereichsKatalogEinsetzen(html);
  // `opts.ohneErscheinungsbild` (v896): das gebackene Produkt, aber die Region leer — wie das nackte Gerüst ohne Erscheinungsbild.
  // Die Region wird auf genau so viele Zeilen gesetzt, wie sie hatte, damit die Zeilentreue des Abdeckungsmodus hält.
  if (opts.ohneErscheinungsbild) html = html.replace(ERSCHEINUNGSBILD_REGION, (_, a, inhalt, e) => a + 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = null;' + '\n'.repeat((inhalt.match(/\n/g) || []).length) + e);
  // `opts.erscheinungsbildModul` (W4, 05.10.2026): das gebackene Produkt mit einem ANDEREN Erscheinungsbild in der Region — für
  // Proben, die ein Profil mit eigener Schrift brauchen (Rückfallkette der PDF-Schrift). Zeilenzahl der Region bleibt gleich.
  if (opts.erscheinungsbildModul) html = html.replace(ERSCHEINUNGSBILD_REGION, (_, a, inhalt, e) => a + 'const AB_WERK_ERSCHEINUNGSBILD_PRODUKT = ' + JSON.stringify(opts.erscheinungsbildModul).replace(/<(?=\/?script|!--)/gi, '\\u003c') + ';' + '\n'.repeat((inhalt.match(/\n/g) || []).length) + e);
  // `opts.brandingProdukt` (05.10.2026): das gebackene Produkt mit einem Branding-Modul in der Bau-Region AB_WERK_BRANDING_PRODUKT —
  // dieselbe Stelle, die der Konfektionierer füllt. Für Proben eines Partnerprodukts (White Label ab Werk). Zeilenzahl bleibt gleich.
  // `opts.rechtsraumModule` (18.12.2026): das gebackene Produkt mit genau diesen Rechtsraum-Modulen ab Werk (ein leeres Feld: ein Produkt
  // ohne Rechtsraum). Für Proben, die ein Verfahren aus einem erfundenen Modul oder das Fehlen des Moduls zeigen.
  if (opts.rechtsraumModule) html = html.replace(RECHTSRAUM_PRODUKT_REGION, (_, a, inhalt, e) => a + 'const AB_WERK_RECHTSRAUM_PRODUKT = ' + JSON.stringify(opts.rechtsraumModule) + ';' + '\n'.repeat((inhalt.match(/\n/g) || []).length) + e);
  if (opts.brandingProdukt) html = html.replace(BRANDING_PRODUKT_REGION, (_, a, inhalt, e) => a + 'const AB_WERK_BRANDING_PRODUKT = ' + JSON.stringify(opts.brandingProdukt) + ';' + '\n'.repeat((inhalt.match(/\n/g) || []).length) + e);
  // Der Grundstil (23.12.2026) setzt mehrzeilige Texte vor die Skripte. Die Abdeckung bildet auf die Zeilen von vivodepot.html ab, also
  // bleiben die Stilelemente dort leer, wie auf der Platte.
  if (ABDECKUNG_TEMPDATEI && geladenerRohtext.includes('\n<style id="schutz-stil">\n</style>')) {
    html = html.replace(/(\n<style id="(?:design-system|schutz-stil)">\n)[\s\S]*?(<\/style>)/g, '$1$2');
  }
  // Ebenso die Bildmarke (23.12.2026): im Kern eine Zeile mit dem Platz. Alles andere, was der Bau einsetzt, bekommt die Zeilenzahl der Datei.
  const platte = ABDECKUNG_TEMPDATEI ? fs.readFileSync(geladenerPfad, 'utf8') : '';
  if (platte.includes(BILDMARKE_PLATZ)) html = html.replace(/<svg [^>]*><symbol id="vd-logo"[\s\S]*?<\/symbol><\/svg>/, BILDMARKE_PLATZ);
  if (ABDECKUNG_TEMPDATEI) html = _zeilenWieDatei(html, platte);
  const { script1, script2, bounds } = extrahiereScripts(html);
  const erscheinung = extrahiereErscheinungsbild(html);
  const kopf = erscheinung ? erscheinung.kopf : '';
  if (erscheinung) bounds.unshift(erscheinung.bounds);

  const documentStub = makeDocument();
  // PBKDF2 in Unit-Tests abgesenkt (tests/lib/pbkdf2-testabsenkung.js): eine Hülle je Instanz, Produkt bleibt 600.000.
  // opts.echteIterationen oder VD_PBKDF2_ECHT=1: echtes webcrypto. opts.pbkdf2Beobachten: sieht jede Ableitung.
  const kernCrypto = require('./lib/pbkdf2-testabsenkung.js').kernCrypto(opts);
  const windowStub = { crypto: kernCrypto, addEventListener: () => {}, location: opts.location || { href: '' } };
  if (opts.location) windowStub.location = opts.location;
  // Probelauf v1086 (15.12.2026): der load-Hörer der Service-Worker-Registrierung — injizierbar, um serviceWorkerRegistrieren() zu fahren.
  if (opts.windowAddEventListener) windowStub.addEventListener = opts.windowAddEventListener;
  if (opts.showSaveFilePicker) windowStub.showSaveFilePicker = opts.showSaveFilePicker;
  // Stück 4 (U2-ADR-031): istStandaloneWebApp() liest window.navigator / window.matchMedia —
  // separat injizierbar, um den „als App installiert"-Pfad (kein erhöhtes Risiko, kein Nudge) zu prüfen.
  if (opts.windowNavigator) windowStub.navigator = opts.windowNavigator;
  if (opts.matchMedia) windowStub.matchMedia = opts.matchMedia;
  // Auftrag (12.09.2026): die AB_WERK_SERVICE_WORKER_VORHANDEN-Region backt
  // `window.__abWerkServiceWorkerVorhanden` — hier injizierbar, um _swRegistrierenErlaubt() ohne
  // den echten Kern-Bake zu prüfen (true/false/undefined, nicht nur die zwei Bestandsfälle).
  if (opts.abWerkServiceWorkerVorhanden !== undefined) windowStub.__abWerkServiceWorkerVorhanden = opts.abWerkServiceWorkerVorhanden;
  // U2-ADR-120 Zug 7: jsPDF/qrcode sind im Kern NUR window.jspdf/window.qrcode (inline Libs, Guard
  // vorher) — hier injizierbar, um den PDF+QR-Pfad ohne die echten Libs zu prüfen (Fake-doc genügt).
  if (opts.jspdf) windowStub.jspdf = opts.jspdf;
  if (opts.qrcode) windowStub.qrcode = opts.qrcode;
  // PDF ansehen (17.11.2026): die eingebettete PDF-Anzeige ist im Kern NUR window.vdPdfjs — hier injizierbar wie jsPDF.
  if (opts.pdfjs) windowStub.vdPdfjs = opts.pdfjs;
  const sandbox = {
    crypto: kernCrypto,
    TextEncoder, TextDecoder,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    console,
    setTimeout, clearTimeout,
    queueMicrotask,
    window: windowStub,
    // Safari-Lücke (06.10.2026): CSS.supports für die Engine-Erkennung (ohne Option fehlt CSS, wie in Node).
    ...(opts.CSS ? { CSS: opts.CSS } : {}),
    document: documentStub,
    // Vorher ein reines Capability-Objekt ({createObjectURL, revokeObjectURL}) OHNE die
    // eigentliche URL-Klasse — im echten Browser ist `URL` der Web-URL-Parser UND trägt diese
    // zwei statischen Methoden zugleich; nie eines von beiden allein. Fund (12.09.2026, `verweis`-
    // Feldtyp): `new URL(...)` im Kern schlug im Test-Sandkasten fehl ("is not a constructor"),
    // obwohl derselbe Aufruf im echten Browser eine gültige URL parst — der Stub deckte eine
    // Fähigkeit ab, die der Kern längst brauchte, ohne es zu melden (dieselbe Fehlerklasse wie
    // A248: eine Stub-Lücke, die eine Suite nicht sieht). Jetzt die ECHTE Node-`URL`-Klasse
    // (dasselbe WHATWG-Interface wie im Browser), erweitert um die beiden Blob-Methoden.
    URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:stub', revokeObjectURL: () => {} }),
    Blob: opts.Blob || function () {},
    // U2-ADR-460 (v851): die kompakte Anfrage entpackt der Kern mit den Strom-Klassen des Browsers — hier die echten aus Node,
    // dasselbe WHATWG-Interface.
    ReadableStream, DecompressionStream,
  };
  // `opts.ausgabeErfassen(({ blob, name }) => …)` (19.09.2026, AUS1): fängt jede Datei ab, die der Kern
  // über den Download-Weg herausgibt (`dateiAusgeben` → Objekt-URL + <a download>). Das ist der ERZEUGTE
  // Artefakt-Byte-Strom, den die Proben in tests/ausgabewege-artefakte.test.js mit Fremdwerkzeugen lesen.
  if (typeof opts.ausgabeErfassen === 'function') {
    let letzterBlob = null;
    sandbox.URL.createObjectURL = (b) => { letzterBlob = b; return 'blob:erfasst'; };
    const vorherErzeugen = documentStub.createElement;
    documentStub.createElement = (tag) => {
      const el = vorherErzeugen(tag);
      if (String(tag).toLowerCase() === 'a') el.click = () => opts.ausgabeErfassen({ blob: letzterBlob, name: el.download });
      return el;
    };
  }
  // Ein `.open` in opts.indexedDB gewinnt (Test will EXPLIZIT ein bestimmtes Verhalten, z. B.
  // eine bewusst kaputte open()) — sonst füllt die funktionsfähige Attrappe das reine
  // Capability-Flag-Objekt `{}` zu einem echten, isolierten Speicher auf (s. Kommentar oben).
  if (opts.indexedDB) sandbox.indexedDB = (typeof opts.indexedDB.open === 'function') ? opts.indexedDB : _fakeIndexedDbFactory();
  if (opts.navigator) sandbox.navigator = opts.navigator;
  if (opts.location) sandbox.location = opts.location;
  // A70 (31.07.2026): `caches` ist in echten Browsern ZUGLEICH bare global UND window.caches (dasselbe
  // Objekt) — der Produktcode prüft `typeof caches !== 'undefined'` und ruft dann bare `caches.keys()`;
  // beide Stellen müssen im Sandkasten auf denselben injizierten Mock zeigen, sonst widerspricht sich
  // der Test der Realität, die er nachbilden soll.
  if (opts.caches) { sandbox.caches = opts.caches; windowStub.caches = opts.caches; }
  // opts.Date: erlaubt einem Test, die Uhr des Sandbox-Codes zu kontrollieren (z. B. eine feste
  // „jetzt"-Zeit an der UTC/lokal-Tagesgrenze für die Datums-Plausibilität). Ohne opts.Date bleibt
  // die kontext-eigene Date-Intrinsik unverändert — Bestandsverhalten aller anderen Tests.
  if (opts.Date) sandbox.Date = opts.Date;
  // opts.MessageChannel (09.12.2026): der Versions-Check spricht über einen Nachrichtenkanal mit dem Service Worker (tests/fassungspruefung.test.js).
  if (opts.MessageChannel) sandbox.MessageChannel = opts.MessageChannel;
  sandbox.globalThis = sandbox;
  // U2-ADR-457 Nachtrag v865: der Kern reicht die eingebettete noble-ed25519 (globalThis.vdNobleEd25519) in die Ableitung
  // des Halter-Schlüssels; im Browser setzt sie der Modul-Block, hier der Helfer aus demselben Block.
  if (sandbox.vdNobleEd25519 === undefined) sandbox.vdNobleEd25519 = require('./helfer/noble-ed25519.js').harnessBibliothek();

  /* KEIN vm-KONTEXT MEHR (27.07.2026, Posten 38).
     Früher lief der Kern in einem eigenen Realm (`vm.createContext` +
     `runInContext`). Das kostete an JEDER Zusicherungsgrenze Aufmerksamkeit:
     `deepStrictEqual` vergleicht auch den Prototyp, und ein Array aus dem
     Kern-Realm fiel gegen ein node-Array durch — bei GLEICHEM Inhalt.

     Gemessen am 27.07.: 74 Exporte trugen einen fremden Prototyp, null einen
     node-eigenen. 32 Testdateien trugen einen Kommentar dazu als Krücke,
     während der Mechanismus dagegen (`alsListe`) in GENAU EINER benutzt wurde.
     Sieben Fälle an einem Tag — der letzte in der Datei, die gerade gegen
     diese Falle geschrieben wurde.

     Der Sandkasten war nie ein jsdom, sondern immer ein einfaches Objekt. Also
     werden seine Einträge als PARAMETER übergeben — derselbe Quelltext, dieselben
     Stubs, nur im node-Realm. `globalThis` ist als Parametername zulässig und
     zeigt weiter auf den Sandkasten, so dass die zwei globalThis-Stellen im Kern
     unverändert tragen.

     Die Isolation bleibt: jeder Aufruf erzeugt einen frischen Funktions-Scope,
     genau wie vorher einen frischen Kontext. */
  const namen = Object.keys(sandbox);
  const werte = namen.map((n) => sandbox[n]);
  const codelisten = extrahiereCodelisten(html);
  /* ZUSATZBINDUNGEN (16.09.2026, tools/privat-pro-daten-antworten.js) — ein Werkzeug, das
     Kern-Funktionen aus dem QUELLTEXT sammelt statt aus einer Handliste, braucht an jede davon
     heran, auch an die, die nicht in der festen Export-Liste stehen. `opts.zusatzBindungen` ist
     eine Liste von Bezeichnern; jeder landet unter `V.__zusatz[name]`, per typeof abgesichert (ein
     Name, den es im Kern nicht gibt, wird `undefined`, nicht ein Wurf). Nur gültige
     JS-Bezeichner werden angenommen — der Text geht in die Quelle. Ohne die Option bleibt der
     Hook byte-gleich. */
  const zusatz = Array.isArray(opts.zusatzBindungen) ? opts.zusatzBindungen : [];
  for (const n of zusatz) {
    if (typeof n !== 'string' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(n)) throw new Error('ladeKern: ungültige Zusatzbindung ' + JSON.stringify(n));
  }
  const exportHook = zusatz.length
    ? EXPORT_HOOK.replace(';__LOAD_KERN_EXPORT__ = {', ';__LOAD_KERN_EXPORT__ = { __zusatz: {' + zusatz.map((n) => n + ': (typeof ' + n + " !== 'undefined' ? " + n + ' : undefined)').join(', ') + '},')
    : EXPORT_HOOK;
  // Kern-Verschluss (18.09.2026, U2-ADR-509): Script 2 endet seither auf ein IIFE, das fast
  // alle Top-Level-Namen einschließt (vorher lagen 1581 offen auf `window`). EXPORT_HOOK und
  // die Codelisten rufen aber genau solche Namen bare auf (codeListeAnmelden, Dutzende Exporte)
  // — vor dem Verschluss hing das am selben flachen Geltungsbereich wie der Rest des Kerns,
  // seither NICHT mehr, wenn man sie einfach HINTER die schließende Klammer hängt (ReferenceError,
  // gemessen: 85 von 92 Proben rot, ALLE mit `<name> is not defined`). Sie werden darum VOR die
  // Klammer gespleisst — der Marker `@vd-kern-verschluss-ende` in vivodepot.html nennt die Stelle.
  // `__LOAD_KERN_EXPORT__` ist AUSSERHALB des Kern-IIFE deklariert (`var`, hoisted auf DIESE
  // äußere new Function()) — EXPORT_HOOK schreibt sie von INNEN bare, die äußere Quelle gibt
  // sie am Ende zurück (s. Kommentar an EXPORT_HOOK/spliceVorKernVerschluss oben).
  const source = 'var __LOAD_KERN_EXPORT__;\n' + kopf + '\n' + script1 + '\n'
    + spliceVorKernVerschluss(script2, codelisten.join('\n') + '\n' + exportHook)
    + '\n;return __LOAD_KERN_EXPORT__;';

  let V;
  // Die Klammer um beide Auswertungswege (11.10.2026): scheitert eine FREMDE Datei anderer Fassung, sagt die Meldung es
  // zuerst. Der Fehler bleibt derselbe (Typ, Stapel); nur seine Meldung bekommt den Satz vorangestellt. Die zwei Zweige
  // darunter sind bewusst nicht neu eingerückt.
  try {
  if (ABDECKUNG_TEMPDATEI) {
    // Zeilentreue Rekonstruktion (s. `baueZeilentreueQuelle` oben): script1/script2
    // landen auf denselben Zeilennummern wie in `vivodepot.html`. codelisten +
    // EXPORT_HOOK haben keine 1:1-Entsprechung im Original und werden dahinter
    // angehängt (synthetische Zeilen jenseits der echten Dateilänge) — für die
    // Abdeckungsfrage (welche KERN-Zeilen liefen) ist das ohne Belang, da sie
    // reine Daten/Test-Zubehör sind, kein zu prüfender Verzweigungscode.
    const zeilentreu = baueZeilentreueQuelle(html, bounds);
    // Funktions-Wrapper AUF ZEILE 1 angehängt (nicht als eigene Zeile davor) —
    // sonst verschöbe sich jede folgende Zeile um eins. `vivodepot.html`s
    // erste Zeile (typischerweise `<!doctype html>`) ist längst blankiert;
    // wir überschreiben ihren Anfang, die Zeilenzahl bleibt unverändert.
    const zeilen = zeilentreu.split('\n');
    // `var __LOAD_KERN_EXPORT__` auf DIESER äußeren Funktion (nicht im Kern-IIFE) — dieselbe
    // Rückgabe-Brücke wie im `source`-Pfad oben, s. Kommentar an EXPORT_HOOK.
    zeilen[0] = '(function(' + namen.join(',') + '){var __LOAD_KERN_EXPORT__;' + zeilen[0];
    // Derselbe Verschluss-Spleiß wie im `source` oben — sonst dieselben ReferenceErrors, nur
    // unter Abdeckung statt im Normalfall.
    const tempQuelle = spliceVorKernVerschluss(zeilen.join('\n'), codelisten.join('\n') + '\n' + exportHook)
      + '\n;return __LOAD_KERN_EXPORT__;\n})';
    fs.writeFileSync(ABDECKUNG_PFAD, tempQuelle, 'utf8');
    // Die Auswertung erkennt die Datei an ihrer URL im V8-Bericht und liest sie nicht mehr; sie bleibt nicht liegen (der
    // Lauf unter eigenem TMPDIR fand sie als Rest, Befund TEMP-RESTE-FUELLEN-DIE-PLATTE). Wer sie danach noch lesen muss
    // (die Rot-Probe der Zeilentreue), setzt KERN_ABDECKUNG_BEHALTEN=1 und legt sie per TMPDIR in sein Wegwerf-Verzeichnis.
    if (process.env.KERN_ABDECKUNG_BEHALTEN !== '1') process.once('exit', () => { try { fs.unlinkSync(ABDECKUNG_PFAD); } catch (_) { /* schon weg */ } });
    // runInThisContext (NICHT vm.createContext/runInNewContext): läuft im
    // AKTUELLEN Node-Realm — dieselben Array/Object-Prototypen wie der Rest
    // der Suite. Genau die Prototyp-Falle vom 27.07. (deepStrictEqual über
    // Realm-Grenzen) bleibt damit vermieden, obwohl vm.Script beteiligt ist.
    const script = new vm.Script(tempQuelle, { filename: ABDECKUNG_PFAD });
    const fn = script.runInThisContext();
    V = fn(...werte);
  } else {
    // eslint-disable-next-line no-new-func
    V = new Function(...namen, source)(...werte);
  }
  } catch (e) {
    const satz = fassungsAbweichung(geladenerPfad, geladenerRohtext);
    if (satz && e && typeof e.message === 'string') {
      try { e.message = satz + ' Ursache: ' + e.message; } catch (_) { /* Meldung nicht schreibbar: der Fehler geht unverändert weiter */ }
    }
    throw e;
  }
  if (process.env.SEKTOREN_POISON && V && V.SEKTOREN) {
    V.SEKTOREN = new Proxy(V.SEKTOREN, {
      get(target, prop, receiver) {
        throw new Error('SEKTOREN_POISON: .SEKTOREN.' + String(prop) + ' aufgerufen');
      },
    });
  }
  if (process.env.BEREICHE_ALLE_POISON && V && typeof V.bereicheAlle === 'function') {
    const orig = V.bereicheAlle;
    V.bereicheAlle = new Proxy(orig, {
      apply(target, thisArg, args) {
        throw new Error('BEREICHE_ALLE_POISON: bereicheAlle() aufgerufen');
      },
    });
  }
  // Seit S1 (20.09.2026) trägt der Kern keinen vollen englischen Satz mehr. Tests, die „den englischen
  // Text zu einer Kennung" als Erwartung brauchen, lesen die QUELLE des EN-Sprachmoduls — kein Kern-Export.
  V.TEXTSATZ_EN_QUELLE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8'));
  // Seit S8 (U2-ADR-428) ist auch der deutsche Satz kein Kern-Bestand mehr, sondern das Sprachmodul des Produkts (wie das englische seit S1). Wer den deutschen
  // Text als Erwartung braucht, liest die QUELLE: `V.TEXTSATZ_DE_QUELLE` (oder tools/lib/textsatz-de-quelle.js). Einen Alias auf die alte Konstante gibt es nicht;
  // tests/textsatz-de-quelle-ein-leser.test.js hält jede Datei davon ab, sie zu nennen. Dass der KERN den Satz aus dem Modul liest, belegt tests/sprach-basis-modulweg.test.js.
  V.TEXTSATZ_DE_QUELLE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8'));
  sandbox.__VERIFY__ = V;
  if (!opts.kennungsPruefungAus) _kennungsPruefungAnlegen(V);

  return {
    V,
    document: documentStub,
    window: windowStub,
    html, src: html, script1, script2,
  };
}

module.exports = {
  ladeKern,
  // Für Tests mit eigenem KERN_HTML_PATH (mutierte Kopie), die trotzdem die dreizehn nativen
  // Bereiche brauchen: ladeKern() bäckt bei eigenem Pfad bewusst NICHT (s. dessen Kopf-Kommentar,
  // Schnitt 17.09.2026) — dieser Export ist der explizite Opt-in dafür.
  _standardProduktBaken,
  extrahiereScripts,
  kryptoBlock,
  sha256,
  HTML_PATH,
  // Fassungsvergleich bei fremder Datei (11.10.2026): der eine Satz, für die Probe und für Werkzeuge, die vorab fragen wollen.
  fassungsAbweichung,
  fassungsStempelAus,
  PORT_VERBATIM_PATH,
  BLOCK_HASH_ERWARTET,
  webcrypto,
  _fakeIndexedDbFactory,
  baueZeilentreueQuelle,
  ABDECKUNG_PFAD,
};
