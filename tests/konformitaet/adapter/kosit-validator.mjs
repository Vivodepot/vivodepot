/* ═══════════════════════════════════════════════════════════════════════════════════════
   kosit-validator.mjs — Adapter: XML nach einem FIM-Leistungsschema gegen den KoSIT-Validator (U2-ADR-465)
   ───────────────────────────────────────────────────────────────────────────────────────
   WAS GEPRÜFT WIRD: die Datei, die der Kern über ein eingelassenes Format-Modul (`xml@1`, `wurzel`, `namensraum`,
   `hinweis`) schreibt, gegen das XSD der Leistung. Das XSD erzeugt der amtliche Umwandler des FIM-Portals
   (`/tools/xdf2-xsd-converter`, s. tools/fim-schema-beschaffen.mjs), nicht eine eigene Ableitung.

   ZWEI LÄUFE, EIN ADAPTER:
     · In der Suite: die ERFUNDENE Leistung S99000001 (tests/fixtures/fim-schema/S99000001-antrag.xsd und
       -format-modul.json). Sie hält den Weg Kern → Datei → KoSIT, ohne dass FIM-Inhalt im Repo steht.
     · Echt: VD_FIM_XSD (das gepinnte XSD der Leistung) und VD_FIM_MODUL (das Modul), beide außerhalb des Repos
       (gepinnte Dateien der echten Leistung; Nutzung frei nach U2-ADR-465, Nachtrag 08.11.2026).
   Das Modul gilt hier als von der Ladeprüfung nachgeprüft (das Ergebnis wird gesetzt wie in den Proben, nie über ein Feld
   des Moduls) — die Signaturbedingung selbst hält tests/u2-adr-465-format-bereiche-fest-namensraum.test.js. Geprüft wird hier, ob
   die geschriebene Datei das Schema erfüllt.

   DAS URTEIL kommt aus dem Bericht (createReportInput), nicht aus dem Rückgabecode: gelesen = ein Szenario hat
   gegriffen und es gibt keinen Wohlgeformtheitsfehler; gültig = dazu kein Fehler der XSD-Prüfung. Ohne Bericht
   (nicht wohlgeformt, kein Szenario) gibt es kein Urteil, nie ein geratenes Grün.

   GEPINNT ist das offizielle Release-Asset (github.com/itplr-kosit/validator, v1.6.3, Apache-2.0).
   Aufruf: node tools/kosit-beschaffen.mjs. Die Suite beschafft nie selbst: ohne diesen Schritt ist der Lauf ungemessen.
   ═══════════════════════════════════════════════════════════════════════════════════════ */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { javaPfad, cacheWurzel } from './_umgebung.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HIER, '..', '..', '..');
const require = createRequire(import.meta.url);
const FX = path.join(REPO, 'tests', 'fixtures', 'fim-schema');

export const WERKZEUG = Object.freeze({
  version: '1.6.3',
  url: 'https://github.com/itplr-kosit/validator/releases/download/v1.6.3/validator-1.6.3-standalone.jar',
  sha256: '799e64befca97d4080e03608c80b85dd5a5ecc5f4ae4f35d1116ec2855b9a7c9',
  datei: 'validator-1.6.3-standalone.jar',
});
export const ARTEFAKTE = Object.freeze([
  { id: 'kosit-validator-1.6.3', art: 'werkzeug', version: WERKZEUG.version, lizenz: 'Apache-2.0', url: WERKZEUG.url, sha256: WERKZEUG.sha256 },
]);
export const FIXTURE = Object.freeze({
  xsd: path.join(FX, 'S99000001-antrag.xsd'),
  modul: path.join(FX, 'S99000001-format-modul.json'),
});

export function cacheVerzeichnis() { return process.env.KOSIT_CACHE || path.join(cacheWurzel(), 'kosit-validator-' + WERKZEUG.version); }
function jar() { return path.join(cacheVerzeichnis(), WERKZEUG.datei); }
function jarOk() { return fs.existsSync(jar()) && crypto.createHash('sha256').update(fs.readFileSync(jar())).digest('hex') === WERKZEUG.sha256; }

let _arbeit = null;
function arbeit() { return _arbeit || (_arbeit = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-kosit-'))); }

export async function beschaffen({ ausgabe = () => {} } = {}) {
  fs.mkdirSync(cacheVerzeichnis(), { recursive: true });
  if (!jarOk()) {
    ausgabe('lade ' + WERKZEUG.url);
    const antwort = await fetch(WERKZEUG.url);
    if (!antwort.ok) throw new Error('Download ' + antwort.status);
    fs.writeFileSync(jar(), Buffer.from(await antwort.arrayBuffer()));
    if (!jarOk()) { fs.rmSync(jar(), { force: true }); throw new Error('SHA-256 weicht ab vom Pin ' + WERKZEUG.sha256); }
  }
  if (!javaPfad(11)) throw new Error('kein Java 11+ gefunden (JAVA_HOME, PATH oder Homebrew openjdk)');
  ausgabe('KoSIT-Validator ' + WERKZEUG.version + ' in ' + jar());
}

/** Der Namensraum (targetNamespace) und der Name des Wurzelelements eines XSD, ohne XML-Bibliothek. */
export function schemaKopf(xsdText) {
  const ns = (/targetNamespace="([^"]+)"/.exec(xsdText) || [])[1] || null;
  const wurzel = (/<xs:element\s+name="([^"]+)"/.exec(xsdText) || [])[1] || null;
  return { ns, wurzel };
}

/** Eine Szenario-Konfiguration für genau ein XSD: es greift, wenn die Wurzel im Namensraum des Schemas steht. */
export function szenarioXml(ns, xsdName) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<scenarios xmlns="http://www.xoev.de/de/validator/framework/1/scenarios" frameworkVersion="1.1.2">',
    '<name>Vivodepot FIM-Leistung</name><author>Vivodepot</author><date>2026-10-05</date>',
    '<description><p>Nur XSD-Prüfung gegen das Schema der Leistung.</p></description>',
    '<scenario><name>leistung</name><description><p>XSD</p></description>',
    '<match>/*[namespace-uri() = \'' + esc(ns) + '\']</match>',
    '<validateWithXmlSchema><resource><name>XSD der Leistung</name><location>' + esc(xsdName) + '</location></resource></validateWithXmlSchema>',
    '</scenario>',
    '<noScenarioReport><resource><name>kein Szenario</name><location>' + esc(xsdName) + '</location></resource></noScenarioReport>',
    '</scenarios>', ''].join('\n');
}

/** Liest einen KoSIT-Bericht (createReportInput) zu gelesen, gültig und den Meldungen der Fehler. Die Präfixe der
    Namensräume wechseln von Lauf zu Lauf (gemessen 05.10.2026: einmal ns2:scenario, einmal ns3:scenario), darum
    wird nach dem lokalen Namen gesucht. */
export function berichtLesen(xml) {
  const P = '(?:[A-Za-z_][\\w.-]*:)?';
  const abschnitt = (name) => { const m = new RegExp('<' + P + name + '\\b[^>]*?(?:/>|>([\\s\\S]*?)</' + P + name + '>)').exec(xml); return m ? (m[1] || '') : null; };
  const element = (name, text) => (new RegExp('<' + P + name + '>([\\s\\S]*?)</' + P + name + '>').exec(text) || [])[1];
  const fehlerIn = (teil) => (teil == null ? [] : [...teil.matchAll(new RegExp('<' + P + 'xmlSyntaxError>([\\s\\S]*?)</' + P + 'xmlSyntaxError>', 'g'))]
    .filter((x) => /SEVERITY_(?:ERROR|FATAL_ERROR)/.test(x[1]))
    .map((x) => (element('message', x[1]) || 'ohne Meldung').trim()));
  const szenario = new RegExp('<' + P + 'scenario>').test(xml);
  const wohl = abschnitt('validationResultsWellformedness');
  const xsd = abschnitt('validationResultsXmlSchema');
  const wohlFehler = fehlerIn(wohl);
  const xsdFehler = fehlerIn(xsd);
  const gelesen = szenario && wohl !== null && wohlFehler.length === 0 && xsd !== null;
  return { gelesen, gueltig: gelesen && xsdFehler.length === 0, fehler: wohlFehler.concat(xsdFehler) };
}

/** Prüft Dateien gegen EIN XSD in einem Werkzeuglauf; je Datei ein Urteil. */
export function pruefeGegenSchema(umg, xsdPfad, pfade) {
  const leer = (grund) => new Map(pfade.map((p) => [p, { gelesen: false, gueltig: false, fehler: [grund] }]));
  if (!umg || !umg.ok) return leer('KoSIT-Validator nicht beschafft — kein Urteil');
  const dir = fs.mkdtempSync(path.join(arbeit(), 'lauf-'));
  const repo = path.join(dir, 'repo'), aus = path.join(dir, 'aus');
  fs.mkdirSync(repo); fs.mkdirSync(aus);
  const xsdText = fs.readFileSync(xsdPfad, 'utf8');
  const { ns } = schemaKopf(xsdText);
  if (!ns) return leer('XSD ohne targetNamespace: ' + xsdPfad);
  fs.writeFileSync(path.join(repo, 'leistung.xsd'), xsdText);
  fs.writeFileSync(path.join(dir, 'scenarios.xml'), szenarioXml(ns, 'leistung.xsd'));
  // Kopien unter festen Namen: der Bericht heißt nach der Datei, zwei gleichnamige Eingaben überschrieben sich.
  const kopien = pfade.map((p, i) => { const k = path.join(dir, 'fall-' + i + '.xml'); fs.copyFileSync(p, k); return k; });
  const r = spawnSync(umg.java, ['-jar', umg.jar, '-s', path.join(dir, 'scenarios.xml'), '-r', repo, '-o', aus, ...kopien],
    { encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) return leer('KoSIT-Validator lief nicht: ' + r.error.message);
  return new Map(pfade.map((p, i) => {
    const bericht = path.join(aus, 'fall-' + i + '-report.xml');
    if (!fs.existsSync(bericht)) return [p, { gelesen: false, gueltig: false, fehler: ['kein Bericht (nicht wohlgeformt oder kein Szenario): ' + p] }];
    return [p, berichtLesen(fs.readFileSync(bericht, 'utf8'))];
  }));
}

/** Die Werte des Probe-Depots je `bereich.feld`. Für den echten Lauf aus VD_FIM_WERTE (JSON außerhalb des Repos). */
const PROBE_WERTE = Object.freeze({ 'identity.familyName': 'Muster', 'identity.givenName': 'Erika' });
/* M4 (05.11.2026): läuft ein echtes Modul (VD_FIM_MODUL) ohne eigene Werte, kommt die Person aus dem Repo
   (tests/fixtures/antrag-wohnen-person.js, nur Depot-Felder). VD_FIM_WERTE geht vor. */
const echterLauf = () => !!process.env.VD_FIM_MODUL;
function probeWerte() {
  if (process.env.VD_FIM_WERTE) return JSON.parse(fs.readFileSync(process.env.VD_FIM_WERTE, 'utf8'));
  return echterLauf() ? require(path.join(REPO, 'tests', 'fixtures', 'antrag-wohnen-person.js')).WERTE : PROBE_WERTE;
}

/* U2-ADR-465 Nachtrag: ERFUNDENE Probe-Anhänge je Rolle — ein PDF mit Probetext, ein PNG mit einem Bildpunkt. Der Nachweis der
   Vollmacht wird im Probe-Depot als Urschrift der Vorsorgevollmacht abgelegt, mit einer bevollmächtigten Person. Für den echten
   Lauf: VD_FIM_ANHAENGE (JSON außerhalb des Repos, { rolle: pfad }, wahlweise "vertreter": { familyName, givenName, … }). */
const PNG_EIN_PUNKT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
export const PROBE_ANHAENGE = Object.freeze({
  bescheid: Object.freeze({ dateiname: 'bescheid-probe.pdf', mime: 'application/pdf', bytes: Buffer.from('%PDF-1.4\n% erfundener Probe-Bescheid\n%%EOF\n') }),
  'vollmacht-nachweis': Object.freeze({ dateiname: 'vollmacht-scan-probe.pdf', mime: 'application/pdf', bytes: Buffer.from('%PDF-1.4\n% erfundener Scan einer Vollmacht\n%%EOF\n') }),
  lichtbild: Object.freeze({ dateiname: 'lichtbild-probe.png', mime: 'image/png', bytes: Buffer.from(PNG_EIN_PUNKT, 'base64') }),
});
export const PROBE_VERTRETER = Object.freeze({ familyName: 'Beispiel', givenName: 'Lea' });
function probeAnhaenge() {
  if (!process.env.VD_FIM_ANHAENGE) return { anhaenge: PROBE_ANHAENGE, vertreter: PROBE_VERTRETER };
  const j = JSON.parse(fs.readFileSync(process.env.VD_FIM_ANHAENGE, 'utf8'));
  const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.jpe?g$/i.test(p) ? 'image/jpeg' : 'application/pdf');
  const anhaenge = {};
  for (const [rolle, p] of Object.entries(j)) if (rolle !== 'vertreter') anhaenge[rolle] = { dateiname: path.basename(p), mime: mime(p), bytes: fs.readFileSync(p) };
  return { anhaenge, vertreter: j.vertreter || null };
}

/** Legt die Probe-Anhänge in „Meine Dokumente“ ab und gibt { rolle: Mappe-Kennung } zurück — die Wahl der Person beim Export. */
function anhaengeAblegen(V, anhaenge, vertreter) {
  const gewaehlt = {};
  for (const [rolle, a] of Object.entries(anhaenge)) {
    const id = V.mappeEintragHinzufuegen({ beschriftung: a.dateiname, dateiname: a.dateiname, mime: a.mime, groesse: a.bytes.length,
      inhalt: 'data:' + a.mime + ';base64,' + a.bytes.toString('base64') });
    if (rolle === 'vollmacht-nachweis') {
      const doc = V.dokumentAnlegen({ typ: 'enduring-power-of-attorney', sektorId: 'advanceCare', name: 'Vorsorgevollmacht' });
      V.dokumentSetzen(doc.id, 'mappeRef', { ref: id });
      const zeile = { instrument: 'enduring-power-of-attorney', authorizedPersons: [] };
      if (vertreter) zeile.authorizedPersons.push({ ref: V.personHinzufuegen(Object.assign({ name: [vertreter.givenName, vertreter.familyName].filter(Boolean).join(' ') }, vertreter)) });
      const ac = V.getData().sektoren.advanceCare || (V.getData().sektoren.advanceCare = {});
      ac.provisionInstruments = [zeile];
    }
    gewaehlt[rolle] = id;
  }
  return gewaehlt;
}

/* U2-ADR-465 Nachtrag (04.11.2026): die Antworten auf die Antragsfragen des Moduls ({ id: antwort }), nie im Depot. Für den
   echten Lauf aus VD_FIM_ANTRAG (JSON außerhalb des Repos); die erfundene Leistung S99000001 fragt nichts. */
function probeAntrag() { return process.env.VD_FIM_ANTRAG ? JSON.parse(fs.readFileSync(process.env.VD_FIM_ANTRAG, 'utf8')) : {}; }

/* M4 (05.11.2026): ein signiertes Bündel wie das eines Anbieters. Anker und Anbieter-Schlüssel erzeugt die Probe zur Laufzeit;
   kein gespeicherter Schlüssel. Der Anker geht als Option an den Einlass, wie in den übrigen Proben des geprüften Einlasses. */
const EINLASS_JETZT = '2026-11-05T12:00:00Z';
async function signiertEinlassen(V, modul) {
  const { webcrypto } = require('node:crypto');
  const paar = async () => {
    const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
  };
  const anker = await paar(), anbieter = await paar();
  const signieren = async (nutzlast, priv) => V._signJWS(nutzlast, await V._jwsImportSignKey(priv), {});
  const zertifikat = {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-01-01T00:00:00Z',
    credentialSubject: { anbieterId: 'institution/test-anbieter', anbieterTyp: 'institution/test', anbieterName: 'Test-Anbieter', publicKeyJwk: anbieter.pub },
  };
  // Einlass nur signiert (29.11.2026): das Bündel trägt den Vermerk der Proben-Signierstelle unter demselben Wegwerf-Anker.
  const { vermerkAnhaengen, SIGNIERSTELLE_OPTS } = require(path.join(REPO, 'tests', 'helfer', 'modul-signiert-einlassen.js'));
  const buendel = JSON.stringify(await vermerkAnhaengen(V, { providerCredentialJws: await signieren(zertifikat, anker.priv), modulSignaturJws: await signieren(modul, anbieter.priv) }, anker.priv));
  return V.modulEinlassenGeprueft(buendel, undefined, { ankerJwk: anker.pub, jetzt: EINLASS_JETZT, ...SIGNIERSTELLE_OPTS });
}

/** Schreibt die Datei, die der Kern über `modul` aus einem Probe-Depot erzeugt. `ohne` lässt Felder leer; `sensibel`
    ist die Zustimmung, die die Person im Export gibt (ohne sie fehlen sensible Felder wie die Staatsangehörigkeit).
    `anhaenge` (Rolle → Probe-Datei) legt die Dateien ab und wählt sie; `antrag` sind die Antworten auf die Antragsfragen;
    `gruende` nimmt die Gründe auf, wenn der Kern keine
    Datei schreibt (dann ist der Rückgabewert null). `aus` (ein Objekt) nimmt unter `vorpruefung` das Ergebnis der Vorprüfung
    des Kerns auf (U2-ADR-465 Nachtrag W6), für den Gleichlauf mit KoSIT. `einlass` nimmt den Weg der Person (signierter
    Einlass ins Depot, Kanal aus den Ausgabeformaten) statt eines gesetzten Belegs; `signiert: false` lässt das Modul dabei
    unsigniert ein. */
export async function kernDatei(modul, name, { ohne = [], werte = probeWerte(), sensibel = !!process.env.VD_FIM_WERTE || echterLauf(),
  anhaenge = probeAnhaenge().anhaenge, vertreter = probeAnhaenge().vertreter, antrag = probeAntrag(), gruende = [], aus = null,
  einlass = false, signiert = true } = {}) {
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  for (const [k, wert] of Object.entries(werte)) {
    const [bereich, feld] = k.split('.');
    if (!ohne.includes(feld)) V.sektorFeldSetzen(bereich, feld, wert);
  }
  let kanal;
  if (einlass) {
    // Der Weg der Person: das Modul kommt als signiertes Bündel über den geprüften Einlass ins Depot, der Kanal aus der
    // Liste der Ausgabeformate. Mit `signiert: false` liegt es ohne Beleg im Depot (Rot-Beweis): seit „Einlass nur signiert“
    // (29.11.2026) weist der einfache Einlass ein unsigniertes Modul ab, darum kommt es mit gesetzter Herkunft, aber ohne
    // geprüfte Signatur herein — der Kanal darf daraus nicht entstehen.
    const r = signiert ? await signiertEinlassen(V, modul) : V.modulEinlassen(JSON.stringify(modul), undefined, 'probe/kosit-ohne-beleg');
    gruende.push({ einlass: !!(r && r.angenommen), grund: (r && r.grund) || null });
    kanal = V.alleExportFormate().find((k) => k.id === modul.format) || null;
    if (!kanal) return null;
  } else {
    const geprueft = Object.assign({}, modul);
    V._modulBelegAlsGeprueftSetzen(geprueft, { stufe: 'extern-ungeprueft', anbieterId: null });
    kanal = V.formatModulZuExportKanal(geprueft);
  }
  const gewaehlt = anhaengeAblegen(V, anhaenge || {}, vertreter);
  if (!kanal) throw new Error('das Modul ergibt keinen Kanal: ' + (V.formatModulPruefen(modul).grund || '?'));
  // `leerGesehen`: die Person hat im Schritt gesehen, welche Felder leer bleiben und bei der Stelle ausgefüllt werden.
  const opt = { sensibel, anhaenge: gewaehlt, antrag, leerGesehen: true, _anhangGruende: gruende, _antragGruende: gruende, _vorpruefung: null };
  const text = kanal.baue(opt);
  if (aus) aus.vorpruefung = opt._vorpruefung;
  if (text === null) return null;
  const pfad = path.join(arbeit(), name + '.xml');
  fs.writeFileSync(pfad, text);
  return pfad;
}

function quelle() {
  const xsd = process.env.VD_FIM_XSD, modul = process.env.VD_FIM_MODUL;
  if (xsd || modul) {
    if (!xsd || !modul) throw new Error('VD_FIM_XSD und VD_FIM_MODUL gehören zusammen');
    return { xsd, modul: JSON.parse(fs.readFileSync(modul, 'utf8')), echt: true };
  }
  return { xsd: FIXTURE.xsd, modul: JSON.parse(fs.readFileSync(FIXTURE.modul, 'utf8')), echt: false };
}

export default {
  id: 'kosit-validator',
  familie: 'xml-xsd',
  autoritaet: 'Koordinierungsstelle für IT-Standards (KoSIT) — KoSIT-Validator, Prüfwerkzeug der XÖV-Standards',
  prueft: 'die XML-Datei eines eingelassenen FIM-Format-Moduls gegen das XSD der Leistung, das der Umwandler des FIM-Portals erzeugt',
  werkzeugVersion: WERKZEUG.version,
  werkzeug: 'kosit-validator-1.6.3',
  standards: ['fim-leistungsschema'],

  vorhanden() {
    if (process.env.KOSIT_AUS) return { ok: false, grund: 'KoSIT-Validator abgeschaltet (KOSIT_AUS)' };
    const java = javaPfad(11);
    if (!java) return { ok: false, grund: 'der KoSIT-Validator braucht Java 11+ — keines gefunden' };
    if (!jarOk()) return { ok: false, grund: 'KoSIT-Validator nicht beschafft — node tools/kosit-beschaffen.mjs' };
    return { ok: true, java, jar: jar() };
  },

  urteileAlle(umg, pfade) { return pruefeGegenSchema(umg, quelle().xsd, pfade); },
  urteile(umg, dateiPfad) { return this.urteileAlle(umg, [dateiPfad]).get(dateiPfad); },

  async artefakte() {
    const q = quelle();
    const pfad = await kernDatei(q.modul, 'kern-' + q.modul.format);
    return [{ name: q.modul.format + '·kern', standard: 'fim-leistungsschema', pfad, erwartet: 'gueltig', herkunft: 'generator',
      warum: q.echt ? 'die Datei des Kerns nach dem gepinnten Schema der Leistung' : 'die Datei des Kerns nach der erfundenen Leistung S99000001' }];
  },

  // Ein Pflichtfeld fehlt im Depot: der Kern erfindet es nicht (U2-ADR-465), also fehlt das Element, und das XSD lehnt ab.
  async kaputt() {
    const q = quelle();
    const feld = (q.modul.zuordnung.find((z) => z.feld) || {}).feld;
    const pfad = await kernDatei(q.modul, 'kern-ohne-' + feld, { ohne: [feld] });
    return [{ standard: 'fim-leistungsschema', pfad, warum: 'ohne ' + feld + ' fehlt ein Pflichtelement; der Kern füllt es nicht' }];
  },

  /* U2-ADR-465 Nachtrag: ein Modul ohne Zuordnung des Pflicht-Anhangs (die Form der ersten Stufe) schreibt eine Datei ohne das
     Element — das XSD lehnt sie ab. Der Kern selbst schreibt mit Zuordnung ohne gewählte Datei gar keine (tests/fim-anhang.test.js).
     Nachtrag 05.11.2026: ein Pflicht-Element vom Typ xs:anyType kann auch `leer` zugeordnet sein (die Unterschrift); dann fehlt es. */
  async ohnePflichtAnhang() {
    const q = quelle();
    const z = q.modul.zuordnung.find((e) => (e.anhang && e.pflicht) || e.leer);
    if (!z) return [];
    const modul = Object.assign({}, q.modul, { zuordnung: q.modul.zuordnung.filter((e) => e !== z) });
    const name = z.anhang || 'leer';
    const pfad = await kernDatei(modul, 'kern-ohne-anhang-' + name);
    const element = String(Array.isArray(z.ziel) ? z.ziel[z.ziel.length - 1] : z.ziel).split('.').pop();
    return [{ standard: 'fim-leistungsschema', pfad, element, warum: 'ohne ' + name + ' fehlt das Pflichtelement ' + element }];
  },

  /** true im echten Lauf (VD_FIM_XSD/VD_FIM_MODUL), false mit der erfundenen Leistung S99000001. */
  echt() { return quelle().echt; },

  /* M4 (05.11.2026): die Datei auf dem Weg der Person — Depot, Modul über den signierten Einlass, Kanal aus den Ausgabeformaten,
     Antworten des Antragsschritts, Datei. `signiert: false` lässt das Modul unsigniert ein (Rot-Beweis). */
  async einlassArtefakt({ signiert = true } = {}) {
    const q = quelle();
    const gruende = [];
    const pfad = await kernDatei(q.modul, 'kern-einlass-' + (signiert ? 'signiert-' : 'unsigniert-') + q.modul.format, { einlass: true, signiert, gruende });
    return { pfad, gruende, namensraum: q.modul.namensraum || null };
  },

  aufraeumen() { if (_arbeit) { fs.rmSync(_arbeit, { recursive: true, force: true }); _arbeit = null; } },
};
