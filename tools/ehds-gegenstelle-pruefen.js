#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   ehds-gegenstelle-pruefen.js — Vivodepot gegen eine Gegenstelle der HL7 Europe Health Data API (EHDS) prüfen:
   anmelden (SMART Backend Services), abholen (IPS $summary, MHD ITI-67/68) und einliefern (ITI-105 Simplified Publish).
   (19.11.2026)
   ────────────────────────────────────────────────────────────────────────────
   Der Kern bleibt ohne Netz (CSP connect-src 'none', B16-ADR-066). Dieses Werkzeug ist der Transport: es lädt den Kern
   wie die Proben (tests/load-kern.js), gibt Abgeholtes an den Import A5 (`IMPORT_FORMAT_BY_ID['fhir-ips'].parse`) und
   liefert ein Bundle ein, das der Export des Kerns (`fhirIpsBundle`) für eine ERFUNDENE Testperson baut.

   Aufruf:
     node tools/ehds-gegenstelle-pruefen.js                       gegen die Fixture tests/fixtures/ehds-gegenstelle/ (kein Netz)
     node tools/ehds-gegenstelle-pruefen.js --basis <https-url> --schritt anmelden|abholen|einliefern [--bericht <pfad>]
       [--typ 60591-5|18842-5]   Dokumenttyp nach LOINC (Vorgabe Patientenkurzakte; 18842-5 Entlassbrief), für abholen und einliefern
       [--datei <bündel.json>]   einliefern: genau diese Bytes statt des Bündels aus dem Kern (Testperson-Pflicht bleibt)
       [--ausgabe <pfad>]        abholen: die abgeholten Bytes unverändert in diese Datei

   Regeln, gehalten von tests/ehds-gegenstelle-pruefen.test.js:
     - ohne --basis kein Netz: der Transport ist die Fixture-Tabelle, globalThis.fetch wird nie gerufen;
     - höchstens 60 Anfragen je Minute (Hälfte des Limits der Gegenstelle), über der Grenze wird gewartet;
     - nur GET und POST, nie DELETE, PUT oder PATCH; bei 429 oder 5xx Abbruch, keine Wiederholung;
     - vor jedem POST eines Dokuments prüft `nurTestperson`, dass das Bundle die erfundene Testperson trägt — sonst Abbruch (Exit 2);
     - der Bericht nennt Methode, Pfad ohne Abfragewerte, Status und Dauer; nie Token, Schlüssel oder Inhalte.
   Ein Lauf gegen eine echte Gegenstelle ist je Schritt ein eigener Lauf; die Anmeldung läuft dabei jedes Mal mit.
   ════════════════════════════════════════════════════════════════════════════ */

const fs = require('node:fs');
const path = require('node:path');
const { anmelden } = require('./lib/smart-backend-anmeldung.js');

const FIXTURE_ORDNER = path.join(__dirname, '..', 'tests', 'fixtures', 'ehds-gegenstelle');
const FIXTURE_BASIS = 'https://gegenstelle.example';
const MAX_JE_MINUTE = 60;
const ERLAUBTE_METHODEN = new Set(['GET', 'POST']);
// Scope wie in der Beschreibung der Gegenstelle (llms.txt, „Access“ und Abschnitt 2): Lesen system/*.rs, Einliefern
// system/DocumentReference.c. Einzelne Lese-Scopes (…/Bundle.r) reichten für den Abruf des Dokument-Bündels nicht (HTTP 403, 19.11.2026).
const SCOPE = 'system/*.rs system/DocumentReference.c';
// Abgeholt wird gezielt die Patientenkurzakte (LOINC 60591-5, llms.txt „The six EHDS priority categories“), nicht der erste
// Treffer der Dokumentsuche: ohne Typ kam am 19.11.2026 ein Bildgebungsbericht zurück.
const PATIENT_SUMMARY_TYP = 'http://loinc.org%7C60591-5';
// Dokumenttypen nach LOINC, wie die Gegenstelle sie sucht (llms.txt „The six EHDS priority categories“). --typ wählt einen davon,
// für abholen wie für einliefern; ohne --typ die Patientenkurzakte wie bisher. Ein weiterer Typ ist eine weitere Zeile.
const DOKUMENT_TYPEN = Object.freeze({
  '60591-5': 'Patient summary Document',
  '18842-5': 'Discharge summary',
});
function typParameter(typ) { return 'http://loinc.org%7C' + typ; }
const TESTPERSON = Object.freeze({ system: 'urn:vivodepot:testperson', value: 'synthetisch', given: 'Testperson', family: 'Beispiel' });

/* Drossel: höchstens `max` Anfragen in jedem Fenster von 60 s. `uhr` und `schlafen` eingesetzt für Proben. */
function drossel({ max = MAX_JE_MINUTE, uhr = () => Date.now(), schlafen = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const zeiten = [];
  return async function warten() {
    for (;;) {
      const jetzt = uhr();
      while (zeiten.length && jetzt - zeiten[0] >= 60000) zeiten.shift();
      if (zeiten.length < max) { zeiten.push(jetzt); return jetzt; }
      await schlafen(60000 - (jetzt - zeiten[0]));
    }
  };
}

/* Transport über die Fixture: Tabelle aus Methode + Pfad (+ Merkmal) → Antwort. */
function fixtureAbruf(ordner = FIXTURE_ORDNER) {
  const tabelle = JSON.parse(fs.readFileSync(path.join(ordner, 'antworten.json'), 'utf8')).antworten;
  const angefragt = [];
  const abruf = async (methode, url, kopf, koerper) => {
    const u = new URL(url);
    angefragt.push({ methode, pfad: u.pathname, suche: u.search, kopf: { ...kopf }, koerper });
    const mitToken = /^Bearer /.test((kopf && kopf.authorization) || '');
    const treffer = tabelle.find((z) => z.methode === methode && z.pfad === u.pathname
      && (z.suche == null || z.suche === u.search)
      && (z.ohneToken == null || z.ohneToken === !mitToken)
      && (z.koerperEnthaelt == null || String(koerper || '').includes(z.koerperEnthaelt))
      && (z.zweiterAufruf == null || z.zweiterAufruf === (angefragt.filter((a) => a.methode === methode && a.pfad === u.pathname).length > 1)));
    if (!treffer) return { status: 404, kopf: {}, koerper: '{"resourceType":"OperationOutcome"}' };
    const koerperAus = treffer.koerperDatei ? fs.readFileSync(path.join(ordner, treffer.koerperDatei), 'utf8') : JSON.stringify(treffer.koerper || {});
    return { status: treffer.status, kopf: treffer.kopf || {}, koerper: koerperAus };
  };
  abruf.angefragt = angefragt;
  return abruf;
}

/* Transport über das Netz (nur mit --basis). */
function netzAbruf() {
  return async (methode, url, kopf, koerper) => {
    const r = await fetch(url, { method: methode, headers: kopf, body: koerper, redirect: 'error' });
    const kopfAus = {};
    r.headers.forEach((v, k) => { kopfAus[k] = v; });
    return { status: r.status, kopf: kopfAus, koerper: await r.text() };
  };
}

/* Hülle um jeden Transport: Methodenliste, Drossel, Abbruch bei 429/5xx, Protokoll ohne Inhalte. */
function geschuetzt(abruf, { warten, protokoll }) {
  return async (methode, url, kopf = {}, koerper) => {
    if (!ERLAUBTE_METHODEN.has(methode)) throw new Error('Methode nicht erlaubt: ' + methode);
    await warten();
    const start = Date.now();
    const r = await abruf(methode, url, kopf, koerper);
    protokoll.push({ methode, pfad: new URL(url).pathname, status: r.status, ms: Date.now() - start });
    if (r.status === 429 || r.status >= 500) throw new Error('Gegenstelle antwortet HTTP ' + r.status + ' — Abbruch ohne Wiederholung');
    return r;
  };
}

/* Wächter vor dem Einliefern: nur ein Dokument der erfundenen Testperson geht hinaus. */
function nurTestperson(bundle) {
  if (!bundle || bundle.resourceType !== 'Bundle' || bundle.type !== 'document') return false;
  const patienten = (bundle.entry || []).map((e) => e && e.resource).filter((r) => r && r.resourceType === 'Patient');
  if (patienten.length !== 1) return false;
  const p = patienten[0];
  const kennung = (p.identifier || []).some((i) => i && i.system === TESTPERSON.system && i.value === TESTPERSON.value);
  const name = (p.name || []).some((n) => n && n.family === TESTPERSON.family && (n.given || []).includes(TESTPERSON.given));
  return kennung && name;
}

/* Baut das einzuliefernde Bundle mit dem Export des Kerns für die erfundene Testperson. */
async function testpersonBundle() {
  const { ladeKern } = require('../tests/load-kern.js');
  const { V } = ladeKern();
  await V.depotAnlegen('ehds-testperson');
  V.akteurSelbstErklaeren('B');
  V.sektorFeldSetzen('identity', 'givenName', TESTPERSON.given);
  V.sektorFeldSetzen('identity', 'familyName', TESTPERSON.family);
  V.sektorFeldSetzen('identity', 'gender', 'w');
  V.sektorFeldSetzen('identity', 'birthDate', '1980-01-01');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Penicillin' }]);
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Ramipril 5 mg' }]);
  const bundle = V.fhirIpsBundle(new Date(), { sensibel: true });
  // Merkmal der Testperson: nur dieses Werkzeug setzt es, und nurTestperson verlangt es.
  const pe = bundle.entry.find((e) => e.resource && e.resource.resourceType === 'Patient');
  pe.resource.identifier = (pe.resource.identifier || []).concat([{ system: TESTPERSON.system, value: TESTPERSON.value }]);
  return { V, bundle };
}

/* Abgeholtes Bundle an den Import A5 des Kerns. Liefert nur Zählungen, keine Inhalte. */
function importAuswerten(V, bundleText) {
  const r = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(bundleText);
  return {
    felder: Array.isArray(r && r.felder) ? r.felder.length : 0,
    verworfene: (r && Array.isArray(r.verworfene) ? r.verworfene : []).map((v) => ({ name: v.name, grund: v.grund, anzahl: v.anzahl })),
  };
}

async function laufen({ basis = FIXTURE_BASIS, schritt = 'alle', abruf, warten, datum = new Date().toISOString().slice(0, 10), patientSuche, bundleBauen = testpersonBundle, typ = '60591-5', dateiText = null, bundleId = null } = {}) {
  if (bundleId != null && !/^[A-Za-z0-9.-]+$/.test(String(bundleId))) throw new Error('bundleId ungültig');
  if (!Object.prototype.hasOwnProperty.call(DOKUMENT_TYPEN, typ)) throw new Error('unbekannter Dokumenttyp: ' + typ);
  const protokoll = [];
  const ergebnis = { schritte: [], protokoll };
  const http = geschuetzt(abruf, { warten: warten || drossel(), protokoll });
  const basisMitStrich = basis.endsWith('/') ? basis : basis + '/';
  const adr = (p) => new URL(p, basisMitStrich).href;

  // erkunden
  const sk = await http('GET', adr('.well-known/smart-configuration'));
  const md = await http('GET', adr('metadata'));
  if (sk.status !== 200 || md.status !== 200) throw new Error('Erkunden fehlgeschlagen');
  const smartKonfiguration = JSON.parse(sk.koerper);

  // anmelden (läuft für jeden Schritt mit; Token nur in dieser Variablen)
  const a = await anmelden({ abruf: http, basis, smartKonfiguration, scope: SCOPE, datum });
  const auth = { authorization: 'Bearer ' + a.token, accept: 'application/fhir+json' };
  ergebnis.schritte.push({ schritt: 'anmelden', status: 'ok', gueltigS: a.gueltigS });
  if (schritt === 'anmelden') return ergebnis;

  // --datei: genau diese Bytes einliefern (etwa das Original, das die App herausgibt), sonst das Bündel des Kerns für die Testperson.
  const gebaut = await bundleBauen();
  const V = gebaut.V;
  const bundle = dateiText == null ? gebaut.bundle : JSON.parse(dateiText);

  // bundleId: genau dieses Bündel abholen (etwa das eben eingelieferte), ohne Patienten- und Dokumentsuche; nie „das erste“ eines Patienten.
  if (schritt === 'abholen' && bundleId != null) {
    const bd = await http('GET', adr('Bundle/' + encodeURIComponent(bundleId)), auth);
    if (bd.status !== 200) throw new Error('Bundle HTTP ' + bd.status);
    ergebnis.abgeholt = bd.koerper;
    ergebnis.schritte.push({ schritt: 'abholen', status: 'ok', typ, dokument: importAuswerten(V, bd.koerper), sha256: sha256(bd.koerper) });
    return ergebnis;
  }
  if (schritt === 'abholen' || schritt === 'alle') {
    const suche = patientSuche || 'identifier=urn:ehds-demo:slot%7Cp-001';
    const pr = await http('GET', adr('Patient?' + suche), auth);
    if (pr.status !== 200) throw new Error('Patientensuche HTTP ' + pr.status);
    const treffer = JSON.parse(pr.koerper);
    const pid = treffer.entry && treffer.entry[0] && treffer.entry[0].resource && treffer.entry[0].resource.id;
    if (!pid) throw new Error('Patientensuche ohne Treffer');
    const sum = await http('GET', adr('Patient/' + encodeURIComponent(pid) + '/$summary'), auth);
    if (sum.status !== 200) throw new Error('$summary HTTP ' + sum.status);
    const dr = await http('GET', adr('DocumentReference?patient=' + encodeURIComponent(pid) + '&type=' + typParameter(typ)), auth);
    if (dr.status !== 200) throw new Error('DocumentReference-Suche HTTP ' + dr.status);
    const drb = JSON.parse(dr.koerper);
    const url = drb.entry && drb.entry[0] && drb.entry[0].resource && drb.entry[0].resource.content
      && drb.entry[0].resource.content[0] && drb.entry[0].resource.content[0].attachment && drb.entry[0].resource.content[0].attachment.url;
    if (!url || !/^Bundle\/[A-Za-z0-9.-]+$/.test(url)) throw new Error('DocumentReference ohne Bundle-Verweis');
    const bd = await http('GET', adr(url), auth);
    if (bd.status !== 200) throw new Error('Bundle HTTP ' + bd.status);
    ergebnis.abgeholt = bd.koerper;
    ergebnis.schritte.push({ schritt: 'abholen', status: 'ok', typ, summary: importAuswerten(V, sum.koerper), dokument: importAuswerten(V, bd.koerper),
      autoritativ: !!V.IMPORT_FORMAT_BY_ID['fhir-lab'].erkennen(bd.koerper), sha256: sha256(bd.koerper) });
  }

  if (schritt === 'einliefern' || schritt === 'alle') {
    if (!nurTestperson(bundle)) { const e = new Error('Bundle trägt nicht die erfundene Testperson — kein Einliefern'); e.exitCode = 2; throw e; }
    const bytes = Buffer.from(dateiText == null ? JSON.stringify(bundle) : dateiText, 'utf8');
    const daten = bytes.toString('base64');
    const docRef = {
      resourceType: 'DocumentReference', status: 'current',
      type: { coding: [{ system: 'http://loinc.org', code: typ, display: DOKUMENT_TYPEN[typ] }] },
      subject: { reference: 'Patient/' + bundle.entry.find((e) => e.resource.resourceType === 'Patient').resource.id },
      content: [{ attachment: { contentType: 'application/fhir+json', data: daten } }],
    };
    const ein = await http('POST', adr('DocumentReference'), { ...auth, 'content-type': 'application/fhir+json' }, JSON.stringify(docRef));
    if (ein.status !== 201) throw new Error('Einliefern HTTP ' + ein.status);
    // Die Antwort trägt den Verweis auf das abgelegte Dokument (attachment.url = Bundle/<id>, llms.txt „Publish“); unter dieser
    // Kennung zeigt die Oberfläche der Gegenstelle es (ui/#/documents/<id>).
    let dokument = null;
    try { const u = JSON.parse(ein.koerper).content[0].attachment.url; if (/^Bundle\/[A-Za-z0-9.-]+$/.test(u)) dokument = u.slice(7); } catch (_) { /* ohne Verweis bleibt null */ }
    ergebnis.schritte.push({ schritt: 'einliefern', status: 'ok', typ, sha256: sha256(bytes), dokument, location: (ein.kopf && (ein.kopf.location || ein.kopf.Location)) ? new URL(ein.kopf.location || ein.kopf.Location).pathname : null });
  }
  return ergebnis;
}

function berichtText(ergebnis, { basis, schritt }) {
  const z = ['# EHDS-Gegenstelle, Lauf ' + new Date().toISOString(), '', 'Basis: ' + basis + ' · Schritt: ' + schritt, '',
    '| Methode | Pfad | Status | ms |', '|---|---|---|---|'];
  for (const p of ergebnis.protokoll) z.push('| ' + p.methode + ' | ' + p.pfad + ' | HTTP ' + p.status + ' | ' + p.ms + ' |');
  z.push('', '```json', JSON.stringify(ergebnis.schritte, null, 1), '```', '');
  return z.join('\n');
}

async function haupt(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const basis = arg('--basis');
  const schritt = arg('--schritt') || 'alle';
  if (!['anmelden', 'abholen', 'einliefern', 'alle'].includes(schritt)) throw new Error('unbekannter Schritt: ' + schritt);
  if (basis && schritt === 'alle') throw new Error('gegen eine echte Gegenstelle je Schritt ein eigener Lauf: --schritt angeben');
  if (basis && new URL(basis).protocol !== 'https:') throw new Error('--basis muss https sein');
  const datei = arg('--datei');
  const ergebnis = await laufen({ basis: basis || FIXTURE_BASIS, schritt, abruf: basis ? netzAbruf() : fixtureAbruf(),
    typ: arg('--typ') || '60591-5', dateiText: datei ? fs.readFileSync(datei, 'utf8') : null });
  // --ausgabe: die abgeholten Bytes unverändert in eine Datei, damit die App sie einlesen kann.
  const ausgabe = arg('--ausgabe');
  if (ausgabe && ergebnis.abgeholt != null) fs.writeFileSync(ausgabe, ergebnis.abgeholt);
  const text = berichtText(ergebnis, { basis: basis || FIXTURE_BASIS, schritt });
  const bericht = arg('--bericht');
  if (bericht) fs.writeFileSync(bericht, text);
  process.stdout.write(text);
}

if (require.main === module) {
  haupt(process.argv.slice(2)).then(() => process.exit(0), (e) => {
    process.stderr.write('ehds-gegenstelle-pruefen: ' + e.message + '\n');
    process.exit(e.exitCode || 1);
  });
}

function sha256(x) { return require('node:crypto').createHash('sha256').update(x).digest('hex'); }

module.exports = { DOKUMENT_TYPEN, netzAbruf, laufen, drossel, fixtureAbruf, geschuetzt, nurTestperson, testpersonBundle, importAuswerten, berichtText, TESTPERSON, FIXTURE_BASIS, MAX_JE_MINUTE, SCOPE, PATIENT_SUMMARY_TYP };
