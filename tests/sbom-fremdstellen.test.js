'use strict';
/* sbom-fremdstellen.test.js — eingebettete Fremdbestandteile stehen in SBOM, NOTICE und THIRD_PARTY_LICENSES (02.10.2026)
   ────────────────────────────────────────────────────────────────────────────
   Klassensuche nach dem Lucide-Befund: die Wortlisten (dys2p, EFF) und die IHE-Value-Sets for XDS standen in NOTICE
   und THIRD_PARTY_LICENSES, aber nicht in der SBOM; der xShare-Button stand in SBOM und NOTICE, nicht in
   THIRD_PARTY_LICENSES. Die HL7-Terminologie (elf Systeme, CC0) und IHE formatcode (CC BY 4.0) standen nirgends.
   tools/sbom-pflegen.js erzeugt die fehlenden Komponenten jetzt aus ihren Quellen und bricht ab, sobald ein
   HL7-Codesystem ohne Lizenzbeleg in den Kern kommt.
   ROT-BEWEISE: ein neues HL7-System im Kern bricht die Erzeugung ab; fehlt der Terminologie-Block, bricht sie ab;
   eine leere Wortliste bricht ab. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../tools/sbom-pflegen.js');

const REPO = path.join(__dirname, '..');
const lies = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
const SBOM = JSON.parse(lies('vivodepot.sbom.cdx.json'));
const KERN = lies('vivodepot.html');
const komponente = (name) => SBOM.components.find((c) => c.name === name);
const lizenz = (k) => k.licenses.map((l) => (l.license && l.license.id) || l.expression).join('|');

test('[SBOM·Fremdstellen] Wortlisten, IHE-Value-Sets, HL7-Terminologie und IHE formatcode stehen in der SBOM, mit Hash und Lizenz', () => {
  const soll = { 'wortliste-de-dys2p': 'CC0-1.0', 'wortliste-en-eff': 'CC-BY-4.0', 'terminologie-ihe-xds-value-sets': 'CC-BY-4.0',
    'terminologie-hl7-tho': 'CC0-1.0', 'terminologie-ihe-formatcode': 'CC-BY-4.0', 'terminologie-kbv-nfd-runaway-risk': 'Apache-2.0' };
  for (const [name, id] of Object.entries(soll)) {
    const k = komponente(name);
    assert.ok(k, name + ' fehlt in der SBOM');
    assert.equal(lizenz(k), id, name);
    assert.deepEqual(k.hashes.map((h) => h.alg), ['SHA-256', 'SHA-512'], name);
  }
  const systeme = komponente('terminologie-hl7-tho').properties.filter((p) => p.name === 'vivodepot:codesystem').map((p) => p.value.split('/').pop());
  assert.deepEqual(systeme.sort(), [...S.HL7_THO_CC0].sort());
  assert.ok(!systeme.includes('iso-21089-lifecycle'), 'iso-21089-lifecycle ist offen, nicht CC0');
});

test('[SBOM·Fremdstellen] jedes HL7-System im Kern ist belegt (CC0) oder steht als offen', () => {
  const genutzt = [...S.hl7SystemeImKern(KERN).keys()];
  assert.ok(genutzt.length >= 12, 'Positivkontrolle: der Kern nennt die HL7-Systeme');
  for (const id of genutzt) assert.ok(S.HL7_THO_CC0.includes(id) || S.HL7_THO_OFFEN.includes(id), id);
});

test('[SBOM·Fremdstellen] NOTICE nennt IHE formatcode und THO, THIRD_PARTY_LICENSES nennt den xShare-Button', () => {
  const notice = lies('NOTICE.md');
  const tpl = lies('THIRD_PARTY_LICENSES');
  assert.match(notice, /Copyright © 2015 IHE International, Inc\., lizenziert unter der Creative Commons Attribution 4\.0/);
  assert.match(notice, /made available under the CC0 designation/);
  assert.match(notice, /EFF Short Wordlist 1[\s\S]{0,300}CC BY 4\.0/);
  assert.match(tpl, /xShare Yellow Button — Visual Identity Kit/);
  assert.match(tpl, /IHE formatcode — ein Code/);
});

test('[SBOM·Fremdstellen·Rot-Beweis] ein neues HL7-System ohne Lizenzbeleg bricht die Erzeugung ab', () => {
  const bisherig = SBOM;
  const neu = KERN.replace('</body>', "<script>const x = { system: 'http://terminology.hl7.org/CodeSystem/v3-ErfundenFuerProbe', code: 'X' };</script></body>");
  assert.throws(() => S.erzeugeSBOM(neu, bisherig, REPO), /HL7-Codesystem ohne Lizenzbeleg im Kern: v3-ErfundenFuerProbe/);
  assert.doesNotThrow(() => S.erzeugeSBOM(KERN, bisherig, REPO), 'Gegenprobe: der echte Kern erzeugt');
});

test('[SBOM·Fremdstellen·Rot-Beweis] ohne Terminologie-Block oder mit leerer Wortliste bricht die Erzeugung ab', () => {
  const ohneBlock = KERN.replace('/* @vd-terminologie isik ', '/* entfernt ');
  assert.throws(() => S.erzeugeSBOM(ohneBlock, SBOM, REPO), /@vd-terminologie isik/);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-sbom-fremd-'));
  try {
    fs.mkdirSync(path.join(tmp, 'tools'));
    const modul = JSON.parse(lies('tools/textsatz-de-modul.json'));
    modul.texte['strings:passwortWortliste.text'] = ' ';
    fs.writeFileSync(path.join(tmp, 'tools', 'textsatz-de-modul.json'), JSON.stringify(modul));
    assert.throws(() => S.wortlisteAusModul('de', tmp), /passwortWortliste\.text fehlt/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* ── Beide Richtungen: SBOM ↔ THIRD_PARTY_LICENSES (02.12.2026, Quellenprüfung Website v1077) ─────────────────────────
   Gefunden: in der SBOM fehlten das sRGB-Farbprofil und die Code-Liste Staatsangehörigkeit, in THIRD_PARTY_LICENSES der
   FHIR-Regelauszug. Jetzt erzeugt tools/sbom-pflegen.js die beiden Komponenten, und THIRD_PARTY_LICENSES nennt den Auszug.
   Die Probe hält jede SBOM-Komponente gegen ihren Eintrag in THIRD_PARTY_LICENSES und jeden Eintrag dort (nummeriert oder
   mit •) gegen eine SBOM-Komponente. Eine neue Komponente oder ein neuer Eintrag ohne Gegenstück fällt hier auf. */
const TPL_EINTRAG = Object.freeze({
  jspdf: /^\d+\) jsPDF /m, 'qrcode-generator': /^\d+\) qrcode-generator /m,
  'font-inter': /^\d+\) Inter \(Schriftfamilie\) —/m, 'font-inter-pdf': /^\d+\) Inter \(Schriftfamilie, PDF-Einbettung\)/m,
  'font-inter-grek-cyrl-pdf': /^\d+\) Inter Grek Cyrl \(Schrift-Modul/m,   // F10 17.12.2026: Schrift-Modul Griechisch und Kyrillisch
  'noble-ed25519': /^\d+\) noble-ed25519/m, 'noble-post-quantum': /^\d+\) @noble\/post-quantum/m, 'lucide-icons': /^\d+\) Lucide-Icons/m, 'farbprofil-srgb2014': /^\d+\) sRGB-Farbprofil sRGB2014\.icc/m,
  'zxing-library': /^\d+\) @zxing\/library/m, 'pdfjs-dist': /^\d+\) pdf\.js \(pdfjs-dist\)/m,
  'wortliste-de-dys2p': /^ {2}• Deutsch: dys2p/m, 'wortliste-en-eff': /^ {2}• Englisch: EFF Short Wordlist/m,
  'code-liste-atc': /^ {2}• ATC \(systemId=atc\)/m, 'code-liste-icd10gm': /^ {2}• ICD-10-GM \(systemId=icd10\)/m,
  'code-liste-iso4217': /^ {2}• ISO 4217 \(systemId=iso4217\)/m, 'code-liste-loinc': /^ {2}• LOINC \(systemId=loinc\)/m,
  'code-liste-snomed-allergen': /^ {2}• SNOMED CT — Global Patient Set/m, 'terminologie-kbv-nfd-runaway-risk': /^ {2}• KBV MIO Patientenkurzakte/m,
  'terminologie-ihe-xds-value-sets': /^ {2}• IHE Deutschland — Value Sets for XDS/m, 'terminologie-ihe-formatcode': /^ {2}• IHE formatcode/m,
  'terminologie-hl7-tho': /^ {2}• HL7 Terminology \(THO\)/m, 'fhir-ig-regelauszug': /^ {2}• FHIR-Regelauszug/m, 'fhir-pruefmodul-studio-ausgaben': /^ {2}• Prüfmodul Studio-Ausgaben/m, 'ucum-essence': /^ {2}• UCUM \(Unified Code for Units of Measure\)/m,
  'code-liste-esco': /^ {4}esco — /m, 'code-liste-xoev-rollencode': /^ {4}xoev-rollencode — /m,
  'code-liste-destatis-staatsangehoerigkeit': /^ {2}• Staatsangehörigkeit \(systemId=destatis-staatsangehoerigkeit\)/m,
  'xshare-yellow-button': /^ {2}• xShare Yellow Button/m,
});
// Einträge ohne SBOM-Komponente, je mit Grund: nicht eingebettet.
const TPL_OHNE_KOMPONENTE = Object.freeze([
  /^\d+\) docx 8\.5\.0 — ENTFALLEN/,                       // nicht mehr im Produkt
  /^ {2}• KDL .*— nicht Teil von Vivodepot/,                // die Person lädt sie selbst
  /^ {2}• STUBS \(leer, keine Codes\):/,                    // Sammelkopf; esco und xoev-rollencode stehen einzeln oben
]);
function sbomTplLuecken(sbom, tpl) {
  const luecken = [];
  const namen = sbom.components.map((c) => c.name);
  for (const n of namen) {
    if (!TPL_EINTRAG[n]) luecken.push('SBOM-Komponente ohne Zuordnung: ' + n);
    else if (!TPL_EINTRAG[n].test(tpl)) luecken.push('fehlt in THIRD_PARTY_LICENSES: ' + n);
  }
  for (const zeile of tpl.split('\n').filter((z) => /^\d+\) |^ {2}• /.test(z))) {
    if (TPL_OHNE_KOMPONENTE.some((r) => r.test(zeile))) continue;
    const treffer = Object.entries(TPL_EINTRAG).find(([, r]) => new RegExp(r.source).test(zeile));
    if (!treffer) luecken.push('Eintrag in THIRD_PARTY_LICENSES ohne Zuordnung: ' + zeile.trim().slice(0, 60));
    else if (!namen.includes(treffer[0])) luecken.push('fehlt in der SBOM: ' + treffer[0]);
  }
  return luecken;
}

test('[SBOM·Fremdstellen·beide Richtungen] jede SBOM-Komponente steht in THIRD_PARTY_LICENSES und jeder Eintrag dort in der SBOM', () => {
  assert.deepEqual(sbomTplLuecken(SBOM, lies('THIRD_PARTY_LICENSES')), []);
  const srgb = komponente('farbprofil-srgb2014');
  assert.equal(srgb.hashes[0].content, '384b832de3412066743b52a75ee906b6fb9fb8d9e09e936fc2c43223815c6e0a', 'Hash wie THIRD_PARTY_LICENSES Nr. 6');
  assert.match(lies('THIRD_PARTY_LICENSES'), /SHA-256: 384b832de3412066743b52a75ee906b6fb9fb8d9e09e936fc2c43223815c6e0a/);
  assert.ok(komponente('code-liste-destatis-staatsangehoerigkeit'), 'Staatsangehörigkeit in der SBOM');
  const frisch = S.erzeugeSBOM(KERN, SBOM, REPO);
  for (const n of ['farbprofil-srgb2014', 'code-liste-destatis-staatsangehoerigkeit']) assert.ok(frisch.components.some((c) => c.name === n), n + ' wird erzeugt');
});

test('[SBOM·Fremdstellen·beide Richtungen·Rot-Beweis] fehlt eine Seite, meldet der Abgleich die Lücke', () => {
  const tpl = lies('THIRD_PARTY_LICENSES');
  const ohne = (n) => ({ ...SBOM, components: SBOM.components.filter((c) => c.name !== n) });
  assert.deepEqual(sbomTplLuecken(ohne('farbprofil-srgb2014'), tpl), ['fehlt in der SBOM: farbprofil-srgb2014']);
  assert.deepEqual(sbomTplLuecken(ohne('code-liste-destatis-staatsangehoerigkeit'), tpl), ['fehlt in der SBOM: code-liste-destatis-staatsangehoerigkeit']);
  assert.deepEqual(sbomTplLuecken(SBOM, tpl.replace(/^ {2}• FHIR-Regelauszug/m, '  - Regelauszug')), ['fehlt in THIRD_PARTY_LICENSES: fhir-ig-regelauszug']);
  assert.deepEqual(sbomTplLuecken(SBOM, tpl + '\n9) neue-bibliothek 1.0 — STATUS: inline\n'), ['Eintrag in THIRD_PARTY_LICENSES ohne Zuordnung: 9) neue-bibliothek 1.0 — STATUS: inline']);
  assert.deepEqual(sbomTplLuecken({ ...SBOM, components: SBOM.components.concat([{ name: 'neu-ohne-eintrag' }]) }, tpl), ['SBOM-Komponente ohne Zuordnung: neu-ohne-eintrag']);
  // Ohne die Region im Kern bricht die Erzeugung ab, statt das Farbprofil still wegzulassen.
  assert.throws(() => S.erzeugeSBOM(KERN.replace('const _PDF_ICC_SRGB2014_B64 = ', 'const _X = '), SBOM, REPO), /PDF-ICC-B64/);
});
