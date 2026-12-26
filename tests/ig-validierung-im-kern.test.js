'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   Strukturprüfung gegen die IG im Kern, offline  ·  Nachtrag U2-ADR-045 (02.11.2026)
   `_igStrukturPruefen(bundleText, auszug)` prüft ein eingelesenes Dokument-Bündel gegen den Regelauszug
   (tools/ig-regelauszug-bauen.js): Kardinalität, fixed/pattern, Scheiben, Ziel- und Typprofile. Ohne Terminologie,
   ohne FHIRPath. Das Ergebnis blockiert nichts; es hängt als Befund am Mappe-Eintrag.
   Geprüft gegen den Auszug aus den selbst erzeugten Mini-Paketen (tests/fixtures/ig-regelauszug/pakete) und gegen das Prüfmodul
   tools/ig-regelauszug.json, das das Rezept einschaltet und der Produktbau in AB_WERK_PRUEFMODUL_QUELLEN setzt (Neuschnitt
   FHIR-Prüfer, 02.12.2026; das Gerüst trägt keines). Chip in der Mappe-Vorschau:
   `_igBefundHTML`. Rot-Beweis: mit leeren Regeln bleibt der fehlende Titel unbemerkt.
   ══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const W = require('../tools/ig-regelauszug-bauen.js');

const E = 'http://example.org/fhir/StructureDefinition/';
const AUSZUG = W.bauen();

function buendel(aendern) {
  const b = {
    resourceType: 'Bundle', meta: { profile: [E + 'bundle-test-a'] }, type: 'document',
    entry: [
      { fullUrl: 'urn:uuid:c1', resource: {
        resourceType: 'Composition', status: 'final', type: { coding: [{ system: 'http://loinc.org', code: '60591-5' }] }, date: '2026-11-02',
        author: [{ reference: 'urn:uuid:p1' }], title: 'Kurzakte', subject: { reference: 'urn:uuid:p1' },
        section: [{ title: 'Probleme', code: { coding: [{ system: 'http://loinc.org', code: '11450-4', display: 'Problem list' }] }, text: { status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">x</div>' } }],
      } },
      { fullUrl: 'urn:uuid:p1', resource: { resourceType: 'Patient', id: 'p1' } },
    ],
  };
  if (aendern) aendern(b, b.entry[0].resource);
  return JSON.stringify(b);
}
function pruefe(text, auszug = AUSZUG) {
  const { V } = ladeKern();
  assert.equal(typeof V._igStrukturPruefen, 'function', '_igStrukturPruefen fehlt im Kern');
  return V._igStrukturPruefen(text, auszug);
}
const pfade = (b) => b.fehler.map((f) => f.pfad + ' ' + f.regel).sort();

test('[IG-Prüfung] ein Bündel, das die Regeln erfüllt, hat keine Fehler und nennt IG und Version', () => {
  const b = pruefe(buendel());
  assert.equal(b.aussage, true);
  assert.equal(b.ig, 'test.ig.a');
  assert.equal(b.version, '1.0.0');
  assert.equal(b.ballot, false);
  assert.deepEqual(b.fehler, []);
});

test('[IG-Prüfung·Pflicht] ein fehlendes Pflichtfeld wird mit Pfad gemeldet', () => {
  const b = pruefe(buendel((_, c) => { delete c.title; }));
  assert.deepEqual(pfade(b), ['Composition.title min']);
});

test('[IG-Prüfung·Scheibe] eine Pflicht-Sektion, die fehlt, wird als Scheibe gemeldet', () => {
  const b = pruefe(buendel((_, c) => { c.section[0].code.coding[0].code = '10160-0'; }));
  assert.deepEqual(pfade(b), ['Composition.section:probleme min']);
});

test('[IG-Prüfung·Fest] ein fester Wert, der abweicht, wird gemeldet', () => {
  const b = pruefe(buendel((x) => { x.type = 'collection'; }));
  assert.deepEqual(pfade(b), ['Bundle.type fix']);
});

test('[IG-Prüfung·Höchstens] ein verbotenes Element (max 0) wird gemeldet', () => {
  const b = pruefe(buendel((_, c) => { c.section[0].section = [{ title: 'Unter' }]; }));
  assert.deepEqual(pfade(b), ['Composition.section.section max']);
});

test('[IG-Prüfung·Ziel] ein Verweis auf den falschen Ressourcentyp wird gemeldet, einer nach außen nicht aufgelöst', () => {
  const falsch = pruefe(buendel((x, c) => { x.entry.push({ fullUrl: 'urn:uuid:o1', resource: { resourceType: 'Organization' } }); c.subject.reference = 'urn:uuid:o1'; }));
  assert.deepEqual(pfade(falsch), ['Composition.subject ziel']);
  const aussen = pruefe(buendel((_, c) => { c.subject.reference = 'https://example.org/Patient/9'; }));
  assert.deepEqual(aussen.fehler, []);
  assert.ok(aussen.ohneRegel.some((u) => /Composition\.subject/.test(u)), 'ein nicht auflösbarer Verweis steht als ungeprüft da');
});

test('[IG-Prüfung·Patientenprofil] das Patientenprofil des Bündels gilt auch für den Eintrag', () => {
  const b = pruefe(buendel((x) => { x.entry[1].resource.link = [{ other: { reference: 'urn:uuid:p1' }, type: 'seealso' }]; }));
  assert.deepEqual(pfade(b), ['Patient.link max']);
});

test('[IG-Prüfung·Ohne Profil] ein Bündel ohne bekanntes Profil bekommt keine Aussage, nicht „bestanden“', () => {
  const b = pruefe(buendel((x) => { x.meta.profile = ['http://example.org/fhir/StructureDefinition/unbekannt']; }));
  assert.deepEqual(b, { aussage: false });
  assert.deepEqual(pruefe('kein json'), { aussage: false });
});

test('[IG-Prüfung·Rot-Beweis] mit leeren Regeln bliebe der fehlende Titel unbemerkt', () => {
  const leer = JSON.parse(JSON.stringify(AUSZUG));
  for (const p of Object.values(leer.profile)) p.r = [];
  leer.basis = {};
  const b = pruefe(buendel((_, c) => { delete c.title; }), leer);
  assert.equal(b.aussage, true);
  assert.deepEqual(b.fehler, [], 'erst die Regeln aus dem Auszug machen den Fehler sichtbar');
});

/* ── Gleichlauf mit dem HL7-Validator: dieselben Fälle wie tests/konformitaet/externe-validatoren.mjs, gegen den echten
   Auszug (tools/ig-regelauszug.json) und die Vorführdokumente (Laborbefund am 16.10.2026 bei EVS als Original
   DONE_PASSED). Gültig bleibt gültig, die Gegenstücke fallen am selben Pfad. ──────────────────────────────────────── */
const fs = require('node:fs');
const path = require('node:path');
const ECHT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'ig-regelauszug.json'), 'utf8'));
const vorfuehrung = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin', n), 'utf8'));
const comp = (b) => b.entry.find((e) => e.resource.resourceType === 'Composition').resource;

test('[IG-Prüfung·Gleichlauf] Laborbefund und Entlassbrief der Vorführung: keine Fehler, IG und Version stimmen', () => {
  const lab = pruefe(JSON.stringify(vorfuehrung('laborbefund-hba1c.json')), ECHT);
  assert.equal(lab.ig, 'hl7.fhir.eu.laboratory');
  assert.equal(lab.version, '2.0.0');
  assert.deepEqual(lab.fehler, []);
  const hdr = pruefe(JSON.stringify(vorfuehrung('entlassbrief.json')), ECHT);
  assert.equal(hdr.ig, 'hl7.fhir.eu.hdr');
  assert.equal(hdr.ballot, true, 'HDR 0.1.0-ballot trägt den Ballot-Hinweis');
  assert.deepEqual(hdr.fehler, []);
});

test('[IG-Prüfung·Gleichlauf] die Gegenstücke fallen: ohne DiagnosticReport, ohne Encounter, ohne Composition.subject', () => {
  const lab = vorfuehrung('laborbefund-hba1c.json');
  lab.entry = lab.entry.filter((e) => e.resource.resourceType !== 'DiagnosticReport');
  assert.deepEqual(pfade(pruefe(JSON.stringify(lab), ECHT)), ['Bundle.entry:diagnosticReport min']);
  const hdr = vorfuehrung('entlassbrief.json');
  hdr.entry = hdr.entry.filter((e) => e.resource.resourceType !== 'Encounter');
  assert.deepEqual(pfade(pruefe(JSON.stringify(hdr), ECHT)), ['Bundle.entry:encounter min']);
  const hdr2 = vorfuehrung('entlassbrief.json');
  delete comp(hdr2).subject;
  assert.deepEqual(pfade(pruefe(JSON.stringify(hdr2), ECHT)), ['Composition.subject min']);
});

test('[IG-Prüfung·Terminologie] eine Scheibe, deren Zuordnung an Terminologie hängt, steht als ungeprüft da, nicht als Fehler', () => {
  const lab = pruefe(JSON.stringify(vorfuehrung('laborbefund-hba1c.json')), ECHT);
  assert.ok(lab.ohneRegel.includes('Composition.section:annotations'));
});

test('[IG-Prüfung·Auszug] der Auszug kommt nur aus CC0-Paketen und nennt je Paket die Prüfsumme', () => {
  assert.equal(ECHT.erzeugtVon, 'tools/ig-regelauszug-bauen.js');
  assert.deepEqual(ECHT.dokumente.map((d) => d.paket), ['hl7.fhir.uv.ips#2.0.1', 'hl7.fhir.eu.laboratory#2.0.0', 'hl7.fhir.eu.hdr#0.1.0-ballot']);
  for (const p of ECHT.pakete) { assert.equal(p.lizenz, 'CC0-1.0', p.paket); assert.match(p.sha256, /^[0-9a-f]{64}$/); assert.match(p.sha512, /^[0-9a-f]{128}$/); }
});

test('[IG-Prüfung·IPS 2.0.1] die Kurzakte, die der Kern selbst schreibt, wird erkannt und gegen IPS 2.0.1 geprüft', async () => {
  // Gepinnt ist IPS 2.0.1 (Bau Div, Nachtrag U2-ADR-049); der Auszug prüft Bündel mit Bundle-uv-ips gegen 2.0.1 (die Regeln
  // gleichen denen aus 2.0.0, gemessen 30.11.2026: 29 Profile, 0 Unterschiede), auch eingelesene 2.0.0-Dokumente.
  const { V } = ladeKern();
  await V.depotAnlegen('ig-ips-201-pw');
  V.akteurSelbstErklaeren('B');
  // Name und Geburtsdatum verlangt IPS (Patient.name, Patient.birthDate 1..1); die Kurzakte geht erst mit ihnen hinaus
  // (tests/fhir-ips-geburtsdatum-pflicht.test.js). Erfundene Person.
  V.sektorFeldSetzen('identity', 'givenName', 'Rosa');
  V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  V.sektorFeldSetzen('identity', 'birthDate', '1961-05-14');
  const b = V._igStrukturPruefen(JSON.stringify(V.fhirIpsBundle()), ECHT);
  assert.equal(b.aussage, true, 'die eigene Kurzakte wird erkannt');
  assert.equal(b.ig, 'hl7.fhir.uv.ips');
  assert.equal(b.version, '2.0.1');
  assert.deepEqual(b.fehler, [], 'die eigene Kurzakte erfüllt die Struktur von IPS 2.0.1');
});

/* ── Als Prüfmodul im Produkt und als Chip in der Mappe-Vorschau ───────────────────────────────────────────────── */
const imProdukt = (V) => V.pruefmoduleDerArt('fhir-struktur@1')[0];
test('[IG-Prüfung·Modul] das Produkt trägt das Prüfmodul gleich tools/ig-regelauszug.json, das Gerüst trägt keines', () => {
  const { V } = ladeKern();
  // Daneben trägt das Produkt das Prüfmodul der Studio-Ausgaben (tests/pruefmodul-studio-ausgaben.test.js), nach diesem.
  const STUDIO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'pruefmodul-studio-ausgaben.json'), 'utf8'));
  assert.deepEqual(JSON.parse(JSON.stringify(V.pruefmoduleDerArt('fhir-struktur@1'))), [ECHT, STUDIO], 'privat-de schaltet genau diese Module ein');
  assert.equal(ECHT.modulTyp, 'pruefmodul');
  assert.equal(ECHT.art, 'fhir-struktur@1');
  const nativ = ladeKern({ blank: true }).V;
  assert.deepEqual(nativ.pruefmoduleDerArt('fhir-struktur@1'), [], 'das Gerüst trägt kein Prüfmodul');
  assert.equal(nativ._igBefundHTML(JSON.stringify(vorfuehrung('laborbefund-hba1c.json'))), '', 'ohne Modul keine Aussage, kein Chip');
});

const ohneTags = (h) => h.replace(/<[^>]*>/g, '');
function chip(text) {
  const { V } = ladeKern();
  assert.equal(typeof V._igBefundHTML, 'function', '_igBefundHTML fehlt im Kern');
  return V._igBefundHTML(text);
}

test('[IG-Prüfung·Chip] Laborbefund: „Struktur geprüft“ mit IG und Version, Terminologie steht unter „Nicht geprüft“', () => {
  const h = chip(JSON.stringify(vorfuehrung('laborbefund-hba1c.json')));
  assert.match(h, /data-check-result="ok"/);
  assert.match(ohneTags(h), /Struktur geprüft · hl7\.fhir\.eu\.laboratory 2\.0\.0/);
  assert.match(h, /Nicht geprüft<\/p><ul class="check-result-liste"><li>FHIRPath-Regeln und Bindungen ohne mitgelieferte Wertemenge<\/li>/);
  assert.doesNotMatch(h, /validiert/i);
});

test('[IG-Prüfung·Chip] Entlassbrief: die Version nennt „ballot“', () => {
  const h = chip(JSON.stringify(vorfuehrung('entlassbrief.json')));
  assert.match(ohneTags(h), /Struktur geprüft · hl7\.fhir\.eu\.hdr 0\.1\.0-ballot/);
  assert.match(h, /<span class="check-version">0\.1\.0-ballot<\/span>/, 'die Fassung bricht nicht um');
});

test('[IG-Prüfung·Chip] eine Abweichung steht im Chip und mit Pfad in der Liste', () => {
  const hdr = vorfuehrung('entlassbrief.json');
  delete comp(hdr).subject;
  const h = chip(JSON.stringify(hdr));
  assert.match(h, /data-check-result="abweichung"/);
  assert.match(ohneTags(h), /Struktur: 1 Abweichung · hl7\.fhir\.eu\.hdr/);
  assert.match(h, /<li><code>Composition\.subject<\/code> · fehlt<\/li>/);
});

test('[IG-Prüfung·Chip] ohne bekanntes Profil kein Chip; ein Pfad aus dem Dokument wird maskiert', () => {
  assert.equal(chip(buendel((x) => { x.meta.profile = ['http://example.org/x']; })), '');
  assert.equal(chip('kein json'), '');
  const lab = vorfuehrung('laborbefund-hba1c.json');
  lab.meta.profile = lab.meta.profile.map((u) => u + '|<b>');   // Fassungszusatz am Profil: wird abgeschnitten, nie gezeigt
  assert.doesNotMatch(chip(JSON.stringify(lab)), /<b>/);
});

// „Struktur geprüft · {ig} {version}“ wirkt nach außen: der Satz steht nur, wenn der Kern das Dokument wirklich gegen den
// Regelauszug genau dieser Fassung geprüft hat. IG und Version kommen aus dem Auszug, nie aus dem Dokument.
test('[IG-Prüfung·Chip·Wahrheit] IG und Version im Chip sind die des geprüften Auszugs, nicht die Behauptung des Dokuments', () => {
  const { V } = ladeKern();
  const lab = vorfuehrung('laborbefund-hba1c.json');
  const eintrag = imProdukt(V).dokumente.find((d) => lab.meta.profile.some((u) => u.split('|')[0] === d.bundle));
  assert.ok(eintrag, 'Vorbedingung: der Laborbefund gehört zu einem Dokument des Auszugs');
  const b = V._igStrukturPruefen(JSON.stringify(lab), imProdukt(V));
  assert.ok(b.aussage);
  assert.equal(b.ig, eintrag.ig);
  assert.equal(b.version, eintrag.version);
  lab.meta.profile = lab.meta.profile.map((u) => u.split('|')[0] + '|9.9.9');   // das Dokument behauptet eine andere Fassung
  const h = ohneTags(chip(JSON.stringify(lab)));
  assert.match(h, new RegExp('Struktur geprüft · ' + eintrag.ig.replace(/\./g, '\\.') + ' ' + eintrag.version.replace(/\./g, '\\.')));
  assert.doesNotMatch(h, /9\.9\.9/);
});

test('[IG-Prüfung·Chip·Wahrheit] ohne Prüfung gegen diese Fassung kein „Struktur geprüft“', () => {
  const { V } = ladeKern();
  const lab = JSON.stringify(vorfuehrung('laborbefund-hba1c.json'));
  // Ein Auszug ohne das Dokument dieser Fassung: keine Aussage, also kein Chip.
  const ohne = { ...imProdukt(V), dokumente: imProdukt(V).dokumente.filter((d) => d.ig !== 'hl7.fhir.eu.laboratory') };
  assert.equal(V._igStrukturPruefen(lab, ohne).aussage, false);
  // Ein Bündel, das sich nicht prüfen lässt, zeigt nichts.
  assert.equal(chip('{"resourceType":"Bundle","meta":{"profile":[1]}}'), '');
  // Rot-Beweis: mit einer Abweichung steht die Zahl der Abweichungen, nie „Struktur geprüft“.
  const hdr = vorfuehrung('entlassbrief.json');
  delete comp(hdr).subject;
  const h = ohneTags(chip(JSON.stringify(hdr)));
  assert.doesNotMatch(h, /Struktur geprüft/);
  assert.match(h, /Abweichung/);
});

/* Bindung der zwei Sätze, die von einer Prüfung sprechen (Liste ANDERER_GEGENSTAND der
   Probe zu „geprüft“-Anzeigen): igChipGeprueft steht nur nach einer Prüfung ohne
   Abweichung, igAbschnittUngeprueft nur im Befund einer Prüfung und dort verneinend. Ohne Prüfung steht keiner von beiden.
   Rot-Beweis: eine Kern-Kopie, die den Chip „geprüft“ ohne die Bedingung n === 0 wählt, zeigt ihn bei einer Abweichung. */
function igSaetze(V) {
  return { geprueft: V.STRINGS.igChipGeprueft.split('·')[0].trim(), ungeprueft: V.STRINGS.igAbschnittUngeprueft };
}
test('[IG-Prüfung·Chip·Wahrheit·Bindung] „Struktur geprüft“ und „Nicht geprüft“ stehen nur im Befund einer Prüfung, „geprüft“ nur ohne Abweichung', () => {
  const { V } = ladeKern();
  const t = igSaetze(V);
  assert.equal(t.geprueft, 'Struktur geprüft', 'Vorbedingung: der Chip-Text');
  assert.equal(t.ungeprueft, 'Nicht geprüft', 'Vorbedingung: der Abschnitt');
  const ok = ohneTags(V._igBefundHTML(JSON.stringify(vorfuehrung('laborbefund-hba1c.json'))));
  assert.ok(ok.includes(t.geprueft) && ok.includes(t.ungeprueft), 'geprüftes Dokument: beide Sätze');
  const hdr = vorfuehrung('entlassbrief.json');
  delete comp(hdr).subject;
  const ab = ohneTags(V._igBefundHTML(JSON.stringify(hdr)));
  assert.ok(!ab.includes(t.geprueft) && ab.includes(t.ungeprueft), 'Abweichung: kein „geprüft“, der Abschnitt bleibt');
  for (const ohne of ['{"resourceType":"Bundle","meta":{"profile":[1]}}', '{}', 'kein json']) {
    const h = ohneTags(V._igBefundHTML(ohne));
    assert.ok(!h.includes(t.geprueft) && !h.includes(t.ungeprueft), 'ohne Prüfung keiner der Sätze: ' + ohne);
  }
});
test('[IG-Prüfung·Chip·Wahrheit·Rot-Beweis] wählt der Kern den Chip ohne die Bedingung n === 0, steht „geprüft“ trotz Abweichung', () => {
  const os = require('node:os');
  const ALT = 'const vorlage = n === 0 ? c.texts.passed';
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(ALT).length, 2, 'Vorbedingung: die Bedingung steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-chip-wahrheit-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(ALT, 'const vorlage = true ? c.texts.passed'));
    const { V } = ladeKern({ htmlPfad: datei, backen: true });
    const hdr = vorfuehrung('entlassbrief.json');
    delete comp(hdr).subject;
    assert.ok(ohneTags(V._igBefundHTML(JSON.stringify(hdr))).includes(igSaetze(V).geprueft), 'die Kopie zeigt „geprüft“ trotz Abweichung');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[IG-Prüfung·Vorschau] die FHIR-Vorschau der Mappe setzt den Chip vor die Ansicht', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zweig = kern.slice(kern.indexOf('} else if (_hasDocumentView(e)) {'));
  assert.match(zweig.slice(0, 900), /koerperHTML = _documentCheckHTML\(_klartext\) \+/);
});

test('[IG-Prüfung·SBOM] die SBOM führt den Auszug mit je einem Quellpaket, Lizenz und Prüfsummen aus dem Auszug', () => {
  const sbom = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.sbom.cdx.json'), 'utf8'));
  const k = sbom.components.find((c) => c.name === 'fhir-ig-regelauszug');
  assert.ok(k, 'Komponente fhir-ig-regelauszug fehlt — node tools/sbom-pflegen.js');
  assert.deepEqual(k.components.map((u) => u.name + '#' + u.version + ' ' + u.licenses[0].license.id + ' ' + u.hashes.map((h) => h.content).join(' ')),
    ECHT.pakete.map((p) => p.paket + ' ' + p.lizenz + ' ' + p.sha256 + ' ' + p.sha512));
});

/* Das Prüfmodul trägt nur Daten. Diese Probe hält, was das voraussetzt:
   (1) Das Modul ist reines JSON; im Produkt steht es als Nutzlast der Ab-Werk-Region (das Backen weist alles andere ab,
       _regionIstReineNutzlast in tools/lib/produkt-text-erzeugen.js).
   (2) Jede URL darin ist ein Bezeichner im Namensraum von HL7 oder IHE, oder die URI eines Codesystems, die HL7-Profile
       als Muster nennen (LOINC, UCUM), oder die Adresse einer Wertemenge, an die ein HL7-Profil bindet (Regelfeld b, Schritt 3a,
       07.12.2026: eHDSI-Wertemengen der EU unter terminology.ehdsi.eu, die RadLex-Bindung unter www.rsna.org; nur als Adresse, ohne Inhalt).
   (3) Das Modul wird nie Ziel: AB_WERK_PRUEFMODUL_QUELLEN und pruefmoduleDerArt lesen nur die
       Funktionen in LESER, und keine dieser Funktionen ruft fetch, window.open, location oder setzt href/src. */
const IG_NAMENSRAUM = /^https?:\/\/(?:hl7\.org|hl7\.eu|terminology\.hl7\.org|profiles\.ihe\.net|loinc\.org|unitsofmeasure\.org|terminology\.ehdsi\.eu|www\.rsna\.org)(?:\/|$)/;
const ZIEL_SENKE = /\bfetch\s*\(|window\.open\s*\(|\blocation\b|\.href\s*=|\.src\s*=|setAttribute\(\s*['"](?:href|src)|\bimport\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/;
// Einheiten (14.12.2026): pruefmoduleMitLizenz liest die Region für die Lizenzhinweise, _einheitenModul die Module der Art einheiten@1;
// beide stehen unten auch in der Ziel-Prüfung. Dokumenttypen aus Modulen (17.12.2026): originalTypes liest die Module der Art
// dokumenttyp@1 und steht ebenso in der Ziel-Prüfung; ebenso _originalStore (Name des gespeicherten Schlüssels) und _packageWithVersion
// (Fassung eines Pakets, aus jedem Prüfmodul mit `dokumente`). _notCheckedText (23.12.2026) liest nur das Wort für „ungeprüft“.
const LESER = Object.freeze({ AB_WERK_PRUEFMODUL_QUELLEN: ['pruefmoduleDerArt', 'pruefmoduleMitLizenz', '_packageWithVersion', '_notCheckedText'], pruefmoduleDerArt: ['_documentCheckResult', '_originalStore', '_einheitenModul', 'originalTypes'] });

function _funktionsKoerper(kern, name) {
  const a = kern.indexOf('\nfunction ' + name + '(');
  if (a < 0) return null;
  const e = kern.indexOf('\n}\n', a);
  return kern.slice(a, e + 2);
}

const REGION = /\/\* AB_WERK_PRUEFMODUL_QUELLEN:BEGIN \*\/\n[\s\S]*?\/\* AB_WERK_PRUEFMODUL_QUELLEN:END \*\/\n/;
function modulVerstoesse(kern, modulText) {
  const raus = [];
  let modul = null;
  try { modul = JSON.parse(modulText); } catch (_) { raus.push('das Modul ist kein JSON'); }
  if (modul) for (const u of new Set(modulText.match(/https?:\/\/[^\s"'\\]+/g) || [])) {
    if (!IG_NAMENSRAUM.test(u)) raus.push('URL außerhalb des HL7/IHE-Namensraums: ' + u);
  }
  const region = (REGION.exec(kern) || [null])[0];
  if (!region) return raus.concat(['Region AB_WERK_PRUEFMODUL_QUELLEN fehlt']);
  const aussen = kern.replace(region, '');
  for (const [name, erlaubt] of Object.entries(LESER)) {
    const zeilen = aussen.split('\n').filter((z) => new RegExp('\\b' + name + '\\b').test(z) && !/^\s*(?:\/\/|\/\*|\*)/.test(z));
    const koerper = erlaubt.map((f) => _funktionsKoerper(aussen, f) || '');
    for (const z of zeilen) {
      if (new RegExp('^function ' + name + '\\(').test(z)) continue;
      if (!koerper.some((k) => k.includes(z))) raus.push(name + ' außerhalb von ' + erlaubt.join('/') + ' gelesen: ' + z.trim().slice(0, 100));
    }
  }
  const helfer = new Map();
  for (const f of ['_documentCheckHTML', '_documentCheckResult', 'pruefmoduleDerArt', '_packageWithVersion', '_notCheckedText', '_originalStore', 'pruefmoduleMitLizenz', '_einheitenModul', 'originalTypes']) { const k = _funktionsKoerper(aussen, f); if (k) helfer.set(f, k); else raus.push(f + ' fehlt'); }
  for (const [f, k] of helfer) if (ZIEL_SENKE.test(k)) raus.push(f + ' benutzt ein Ziel (fetch, window.open, location, href, src)');
  return raus;
}

const KERN_TEXT = () => fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const MODUL_TEXT = () => fs.readFileSync(path.join(__dirname, '..', 'tools', 'ig-regelauszug.json'), 'utf8');

test('[IG-Modul·Daten] das Modul trägt nur Daten, jede URL ist ein HL7/IHE-Bezeichner, das Modul wird nie Ziel', () => {
  assert.deepEqual(modulVerstoesse(KERN_TEXT(), MODUL_TEXT()), []);
  // The check itself is a source file: the build refuses it when it names the page, the network or a target (tests/source-files.test.js).
  const S = require('../tools/lib/source-files.js');
  const file = 'checks/fhir-structure-check.js';
  const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.deepEqual(S.checkSourceFile(file, text, KERN_TEXT()), []);
  const target = text.replace("  function asList(x) {", "  function asList(x) { if (x === 0) location.assign(String(x));");
  assert.notEqual(target, text);
  assert.ok(S.checkSourceFile(file, target, KERN_TEXT()).includes('uses the foreign name location'), 'Rot-Beweis: ein Ziel in der Prüfung');
});

test('[IG-Modul·Daten·Rot-Beweis] eine eingeschmuggelte Ziel-URL, ein Modul ohne JSON und ein Modul als Ziel sind rot', () => {
  const kern = KERN_TEXT();
  const modul = MODUL_TEXT();
  assert.ok(modulVerstoesse(kern, modul.replace('"fassung":1', '"fassung":1,"ziel":"https://boese.example/holen"'))
    .some((v) => v.includes('https://boese.example/holen')), 'Ziel-URL');
  assert.ok(modulVerstoesse(kern, modul.replace('"fassung":1', '"fassung":1});fetch("http://hl7.org/x");({"b":1')).some((v) => /kein JSON/.test(v)), 'Code im Modul');
  const HEAD = '\nfunction _documentCheckHTML(text) {\n';
  assert.equal(kern.split(HEAD).length, 2, 'Vorbedingung: die Anzeige steht genau einmal im Kern');
  const ziel = kern.replace(HEAD, HEAD + "  window.open(pruefmoduleDerArt('fhir-struktur@1')[0].pakete[0].paket);\n");
  assert.ok(modulVerstoesse(ziel, modul).some((v) => /außerhalb von|benutzt ein Ziel/.test(v)), 'Modul als Ziel');
  const leser = kern.replace(HEAD, '\nconst _second = AB_WERK_PRUEFMODUL_QUELLEN[0];' + HEAD);
  assert.ok(modulVerstoesse(leser, modul).some((v) => /AB_WERK_PRUEFMODUL_QUELLEN außerhalb/.test(v)), 'zweiter Leser der Region');
  const leser2 = kern.replace(HEAD, "\nfunction _another() { return pruefmoduleDerArt('x'); }" + HEAD);
  assert.ok(modulVerstoesse(leser2, modul).some((v) => /pruefmoduleDerArt außerhalb/.test(v)), 'zweiter Leser der Module');
  const ziel2 = kern.replace('\nfunction originalTypes() {\n', '\nfunction originalTypes() {\n  window.open(\'x\');\n');
  assert.notEqual(ziel2, kern, 'Vorbedingung: originalTypes steht im Kern');
  assert.ok(modulVerstoesse(ziel2, modul).some((v) => /originalTypes benutzt ein Ziel/.test(v)), 'die Dokumenttypen aus Modulen werden nie Ziel');
  const ziel3 = kern.replace('\nfunction _notCheckedText() {\n', '\nfunction _notCheckedText() {\n  location.assign(\'x\');\n');
  assert.notEqual(ziel3, kern, 'Vorbedingung: _notCheckedText steht im Kern');
  assert.ok(modulVerstoesse(ziel3, modul).some((v) => /_notCheckedText benutzt ein Ziel/.test(v)), 'das Wort für „ungeprüft“ wird nie Ziel');
});

test('[Document check·Strict] without the check, or with a module that does not name all its texts, a document is not checked, never checked', () => {
  const os = require('node:os');
  const lab = JSON.stringify(vorfuehrung('laborbefund-hba1c.json'));
  const shown = (change) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'document-check-'));
    try {
      const file = path.join(dir, 'vivodepot.html');
      fs.writeFileSync(file, change(KERN_TEXT()));
      const { V } = ladeKern({ htmlPfad: file, backen: true });
      return { html: ohneTags(V._igBefundHTML(lab)), s: igSaetze(V) };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  const whole = shown((k) => k);
  assert.ok(whole.html.includes(whole.s.geprueft), 'counter-check: with the check and its texts it says checked');
  const swap = (a, b) => (k) => { assert.equal(k.split(a).length, 2, a); return k.replace(a, b); };
  const missing = shown(swap('/* SOURCE-FILE:BEGIN checks/fhir-structure-check.js', '/* checks/fhir-structure-check.js'));
  assert.equal(missing.html, missing.s.ungeprueft);
  const noText = shown(swap("_eigenerWert(result.texts || {}, name)", "(name === 'limits' ? null : _eigenerWert(result.texts || {}, name))"));
  assert.equal(noText.html, noText.s.ungeprueft);
});
