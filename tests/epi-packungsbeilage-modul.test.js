'use strict';
/* ePI-PACKUNGSBEILAGE ALS MODUL (17.12.2026). Die elektronische Packungsbeilage (EU ePI Common Standard 1.0.0 auf FHIR R5, Bundle-Profil
   EUEpiBundle; dazu die HL7-Basis Bundle-uv-epi) ist ein Dokumenttyp aus einem Prüfmodul der Art dokumenttyp@1, kein Eintrag im Kern.
   Privat und Pro schalten es per Rezept ein, die Beschriftung kommt je Sprache aus einem Textmodul. Der Kern erzeugt keine ePI: er legt
   die Datei des Ausstellers byte-gleich ab; PDF und Link mit Abholseite reichen genau diese Datei aus.
   Geprüft:
     (1) die Fixture wird mit dem Modul als ePI erkannt und abgelegt, nicht als IPS gelesen;
     (2) die Ansicht zeigt die Narrative der Abschnitte (section.text.div);
     (3) „Als PDF“ ergibt ein PDF, der Anhang ist das Original;
     (4) die SHL-Nutzlast entschlüsselt byte-gleich zum Original, der Link geht über die Abholseite;
     (5) jedes Produkt-Rezept trägt das Modul und die Textmodule de/en; die Textmodule sind gültig und tragen die Beschriftung.
   Rot-Beweis: ohne das Modul ist dieselbe Datei kein anerkanntes Dokument und wird vom IPS-Weg gelesen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const REGION_LEER = 'const AB_WERK_PRUEFMODUL_QUELLEN = Object.freeze([]);';
const MODUL_PFAD = path.join(REPO, 'tools', 'epi-packungsbeilage-dokumenttyp-modul.json');
const TEXT_PFADE = { de: path.join(REPO, 'tools', 'epi-packungsbeilage-textsatz-de-modul.json'), en: path.join(REPO, 'tools', 'epi-packungsbeilage-textsatz-en-modul.json') };
const MODUL = JSON.parse(fs.readFileSync(MODUL_PFAD, 'utf8'));
const FIXTURE = path.join(__dirname, 'fixtures', 'epi-packungsbeilage-fiktiv.json');
const TEXT = fs.readFileSync(FIXTURE, 'utf8');
const PW = 'ePI-Probe-2026!';

// Mit Modul: das Standardprodukt, gebacken aus seinem Rezept (tools/lib/vier-produkte.js), wie es ausgeliefert wird.
// Ohne Modul: das Gerüst ungebacken, seine Region der Prüfmodule steht leer.
function kern(t, mitModul, produkt) {
  delete require.cache[require.resolve('./load-kern.js')];
  if (mitModul) return ladeMitAusgabe(produkt ? { produkt } : {});
  assert.equal(KERN.split(REGION_LEER).length, 2, 'Vorbedingung: die Region der Prüfmodule steht im Gerüst leer');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epi-modul-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, KERN);
  return ladeMitAusgabe({ htmlPfad: pfad });
}
async function mitEpi(t, mitModul, produkt) {
  const k = kern(t, mitModul, produkt);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('T');
  return { k, V: k.V, id: k.V.importAutoritativDokument(TEXT) };
}
function b64uToBuf(s) { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }

test('[ePI·Erkennung] mit dem Modul liegt die Packungsbeilage als ePI in der Mappe, verbatim, nicht als IPS gelesen', async (t) => {
  const { V, id } = await mitEpi(t, true);
  assert.ok(id, 'die ePI liegt in der Mappe');
  const e = V.getData().mappe.find((m) => m.id === id);
  assert.equal(e.gepruefteIG, 'EUePI', 'das Paket der EU-ePI aus dem Modul');
  assert.equal(e.bereich, 'health');
  assert.equal(e.autoritativ, true);
  assert.equal(e.aussteller, 'Beispiel-Pharma (fiktiv)');
  assert.equal(e.inhalt, 'data:application/fhir+json;base64,' + Buffer.from(TEXT, 'utf8').toString('base64'), 'byte-gleich');
  assert.equal(V.mappeMedDokumentPdfTemplate(e).pdf.kurzform, 'ePI');
  assert.notEqual(e.gepruefteIG, 'hl7.fhir.uv.ips', 'nicht als IPS');
  assert.equal(e.beschriftung, 'Produktinformation (ePI)', 'die Beschriftung aus dem deutschen Textmodul');
});

test('[ePI·Sprache] im englischen Produkt trägt die ePI die Beschriftung aus dem englischen Textmodul', async (t) => {
  const { V, id } = await mitEpi(t, true, 'privat-en');
  assert.equal(V.getData().mappe.find((m) => m.id === id).beschriftung, 'Product information (ePI)');
});

test('[ePI·Rot-Beweis] ohne das Modul ist dieselbe Datei kein anerkanntes Dokument', async (t) => {
  const { V, id } = await mitEpi(t, false);
  assert.equal(id, null);
  assert.deepEqual(V.pruefmoduleDerArt('dokumenttyp@1'), [], 'Vorbedingung: kein Modul der Art dokumenttyp@1');
});

// Dieselbe Datei mit dem Profil der HL7-Basis statt dem der EU: der zweite Dokumenttyp des Moduls.
const PROFIL_EU = 'http://ema.europa.eu/fhir/StructureDefinition/EUEpiBundle';
const PROFIL_HL7 = 'http://hl7.org/fhir/uv/emedicinal-product-info/StructureDefinition/Bundle-uv-epi';
function mitProfil(profil) {
  const b = JSON.parse(TEXT);
  assert.deepEqual(b.meta.profile, [PROFIL_EU], 'Vorbedingung: die Fixture trägt das EU-Profil');
  b.meta.profile = [profil];
  return JSON.stringify(b, null, 2);
}

test('[ePI·HL7-Profil] dieselbe Packungsbeilage mit dem Profil Bundle-uv-epi wird über den zweiten Dokumenttyp erkannt', async (t) => {
  const { V } = await mitEpi(t, true);
  const hl7 = mitProfil(PROFIL_HL7);
  const id = V.importAutoritativDokument(hl7);
  assert.ok(id, 'die ePI liegt in der Mappe');
  const e = V.getData().mappe.find((m) => m.id === id);
  assert.equal(e.gepruefteIG, 'hl7.fhir.uv.emedicinal-product-info', 'das Paket der HL7-Basis aus dem Modul');
  assert.equal(e.inhalt, 'data:application/fhir+json;base64,' + Buffer.from(hl7, 'utf8').toString('base64'), 'byte-gleich');
  assert.equal(e.beschriftung, 'Produktinformation (ePI)');
});

test('[ePI·HL7-Profil·Rot-Beweis] eine abweichende Profil-Adresse bleibt unerkannt', async (t) => {
  const { V } = await mitEpi(t, true);
  assert.equal(V.importAutoritativDokument(mitProfil(PROFIL_HL7 + '-anders')), null);
});

test('[ePI·Ansicht] die Ansicht zeigt die Narrative der Abschnitte', async (t) => {
  const { V } = await mitEpi(t, true);
  const html = V._fhirDokumentAnsichtHTML(TEXT);
  assert.ok(html.includes('Mittelin ist ein erfundenes Mittel für Proben.'), 'Abschnitt 1');
  assert.ok(html.includes('Nehmen Sie Mittelin nicht ein.'), 'Abschnitt 3');
});

test('[ePI·PDF] „Als PDF“ ergibt ein PDF, der Anhang ist das Original', async (t) => {
  const { k, V, id } = await mitEpi(t, true);
  await V.flowMappeMedDokumentPdf(id);
  await warteAufDateien(k, 1, 8000);
  assert.equal(k.gefangen.length, 1, 'genau eine Datei');
  assert.match(k.gefangen[0].name, /\.pdf$/);
  const pdf = await k.bytes(0);
  assert.equal(pdf.slice(0, 5).toString('latin1'), '%PDF-');
  assert.equal(datenfassungAusPdfLesen(pdf), TEXT, 'der Anhang ist das Original');
});

test('[ePI·Link] die SHL-Nutzlast ist das Original, der Link geht über die Abholseite', async (t) => {
  const { V, id } = await mitEpi(t, true);
  const teile = await V.shlProviderPayload(id);
  const [protHdr, , ivB, ctB, tagB] = String(teile.jwe).split('.');
  const d = nodeCrypto.createDecipheriv('aes-256-gcm', b64uToBuf(teile.key), b64uToBuf(ivB));
  d.setAAD(Buffer.from(protHdr, 'ascii'));
  d.setAuthTag(b64uToBuf(tagB));
  assert.equal(Buffer.concat([d.update(b64uToBuf(ctB)), d.final()]).toString('utf8'), TEXT, 'byte-gleich');
  const uri = 'shlink:/' + Buffer.from(JSON.stringify({ url: 'https://ablage.example/x', key: teile.key, flag: teile.flag, exp: teile.exp })).toString('base64url');
  assert.ok(V.shlLinkMitAbholseite(uri).endsWith(uri), 'der Link trägt die SHL-Adresse, mit Abholseite davor, wenn die Marke eine nennt');
});

test('[ePI·Rezept] jedes Produkt trägt das Modul und die Beschriftung je Sprache', async (t) => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  assert.ok(PRODUKTE.length > 0);
  for (const p of PRODUKTE) {
    const dateien = modulDateienFuer(p);
    for (const f of [MODUL_PFAD, TEXT_PFADE.de, TEXT_PFADE.en]) assert.ok(dateien.includes(f), p.slug + ': ' + path.basename(f));
  }
  const { V } = kern(t, false);
  const erwartet = { de: 'Produktinformation (ePI)', en: 'Product information (ePI)' };
  for (const [sp, f] of Object.entries(TEXT_PFADE)) {
    const m = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(V._rechtsraumTextsatzGrund(m), '', sp + ': das Textmodul ist gültig');
    const reg = { [sp]: { '': {} } };
    V._rechtsraumTexteErgaenzen(reg, [m]);
    for (const d of MODUL.dokumenttypen) assert.equal(reg[sp][''][d.beschriftung], erwartet[sp], sp + ': Beschriftung für ' + d.typ);
  }
});
