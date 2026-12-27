'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Die Patientenkurzakte auch als PDF (U2-ADR-412: was herausgeht, geht auch als PDF heraus)
   ───────────────────────────────────────────────────────────────────────────
   Lücke bis heute: `flowSummaryExport` gab nur `application/fhir+json` aus. Der Anlass-Auszug gibt in einem Lauf JSON
   und PDF aus; das Bereichs-PDF ersetzt das nicht (anderer Umfang, Sprache der Oberfläche, eigener Durchgang).
   Diese Probe verlangt:
   - beide Dateien aus einem Lauf, eine Nachfrage;
   - jeder Eintrag des Bündels hat eine Zeile im Modell, je Ressourcenart;
   - ein zurückgehaltenes Feld fehlt im Bündel, im Modell und im Anhang;
   - die gewählte Sprache steht im PDF (Überschriften und Leer-Gründe aus dem Bündel), nicht die Oberflächensprache;
   - die Dosis jeder Herkunft steht einmal in der Spalte Details;
   - der Anhang ist das Bündel;
   - Klasse: jedes Format in EXPORT_FORMATE mit application/fhir+json hat einen PDF-Weg oder steht namentlich als offen da;
   - Rot-Beweise in einer Kopie des Kerns: ohne PDF-Aufruf, mit Narrative statt Zeile bei der Medikation.
   Die Deckung der PDF-Schrift je Exportsprache wird gemessen und ausgegeben, nicht verlangt (Zahl im Bau-Stand).
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { wurzelIstOeffentlich } = require('../tools/lib/wurzel-kopfzeile.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const HTML = path.join(__dirname, '..', 'vivodepot.html');
/* Die festen Sätze des PDFs (Titel, Quelle, Herkunft) werden zur Laufzeit aus dem Begleittext des IPS gelesen, über die Kennungen des Kerns,
   nicht als Literal: im öffentlichen Zuschnitt stehen dort erfundene Sätze. Platzhalter {name} und {rolle} setzt die Probe wie der Kern ein. */
const SPRACHEN = ladeMitAusgabe({ zusatzBindungen: ['AB_WERK_BEGLEITTEXT'] }).V.__zusatz.AB_WERK_BEGLEITTEXT.sprachen;
const einsetzen = (t, ersetze) => ersetze.reduce((x, [k, v]) => x.replace('{' + k + '}', () => v), t);
const eingetragenVon = (sp, name) => einsetzen(SPRACHEN[sp].texte.eingetragenVon, [['name', name]]);
const FREMD = { text: 'Metformin', dosis: '500 mg 1-0-1' };                       // Dosis nur im Feld (fremdes IPS)
const EIGEN = { text: 'Ramipril · 5 mg · morgens', dosis: '5 mg' };                // eigener Plan: Dosis im Chip-Text

async function depot(k) {
  const V = k.V;
  await V.depotAnlegen('ips-pdf-zwilling-pw-2026');
  V.akteurSelbstErklaeren('T');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Penicillin' }]);
  V.sektorFeldSetzen('health', 'medicationOngoing', [FREMD, EIGEN]);
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'Asthma' }]);
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'Blinddarm', year: '1990' });
  V.listenEintragHinzufuegen('health', 'implantsProsthesesPacemakers', { device: 'Hüft-TEP rechts' });
  V.sektorFeldSetzen('health', 'wanderingRisk', 'ja');
  return V;
}

const medSpalten = (modell) => modell.bereiche.flatMap((b) => b.sektionen.flatMap((s) => s.zeilen))
  .filter((z) => z.rowType === 'MedicationStatement').map((z) => z.spalten);
const medZeilen = (modell) => modell.bereiche.flatMap((b) => b.sektionen.flatMap((s) => s.zeilen))
  .filter((z) => z.rowType === 'MedicationStatement').map((z) => z.wert);

/* ── Ein Lauf, zwei Dateien ── */
async function lauf(k, frist) {
  const V = await depot(k);
  V.flowSummaryExport('fhir-ips', { sprache: 'de' });
  await warteAufDateien(k, 2, frist || 8000);
  return V;
}

test('[IPS-PDF·Ein Lauf] die Patientenkurzakte gibt JSON und PDF aus, aus demselben Bündel', async () => {
  const k = ladeMitAusgabe();
  await lauf(k);
  const namen = k.gefangen.map((g) => g.name);
  assert.equal(namen.length, 2, 'zwei Dateien: ' + namen.join(', '));
  assert.ok(namen.some((n) => /_Gesundheit_IPS\.json$/.test(n)), 'die JSON-Datei');
  assert.ok(namen.some((n) => /_Gesundheit_IPS\.pdf$/.test(n)), 'das PDF');
  const iJson = namen.findIndex((n) => /\.json$/.test(n)), iPdf = namen.findIndex((n) => /\.pdf$/.test(n));
  const json = (await k.bytes(iJson)).toString('utf8');
  const pdf = await k.bytes(iPdf);
  assert.equal(pdf.slice(0, 5).toString('latin1'), '%PDF-', 'das PDF ist ein PDF');
  // Der Anhang ist das Bündel: dieselben Daten wie die JSON-Datei desselben Laufs.
  assert.deepEqual(JSON.parse(datenfassungAusPdfLesen(pdf)), JSON.parse(json), 'der Anhang ist das unveränderte Bündel');
});

/* Seit 27.11.2026 (Maschine, PDF, QR): in der Wahl ist „Als PDF“ ein eigener Knopf; „Herunterladen“ gibt die Datei aus. Ohne Wahl
   (Vorführung, direkter Aufruf) gehen beide zusammen hinaus. Jede Wahl und der Weg ohne Wahl gehen durch EINE Nachfrage. */
test('[IPS-PDF·Eine Nachfrage] jede Ausgabe geht durch EINE Nachfrage, ohne Wahl beide zusammen, wie beim Anlass-Auszug', () => {
  const src = fs.readFileSync(HTML, 'utf8');
  const start = src.indexOf('function flowSummaryExport(');
  const rumpf = src.slice(start, src.indexOf('\nfunction ', start + 10));
  assert.match(rumpf, /const nachfragen = \(fertig\) => _nachAuszugNachfragen\(format, fertig,/, 'eine Nachfrage je Wahl');
  assert.match(rumpf, /\} else nachfragen\(\[json\(\), pdf\(\)\]\);/, 'ohne Wahl: Datei und PDF durch eine Nachfrage');
  assert.match(rumpf, /\(\) => nachfragen\(\[pdf\(\)\]\)/, 'in der Wahl: „Als PDF“ als eigener Weg');
  assert.doesNotMatch(rumpf, /_nachWeitergabeNachfragen\(/, 'keine zweite, eigene Nachfrage je Datei');
});

/* ── Das Modell aus dem Bündel ── */
test('[IPS-PDF·Je Art] jeder Eintrag eines Abschnitts hat eine Zeile, je Ressourcenart gezählt', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const bundle = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  const comp = bundle.entry.find((e) => e.resource.resourceType === 'Composition').resource;
  const nachUrl = new Map(bundle.entry.map((e) => [e.fullUrl, e.resource]));
  const erwartet = {};
  for (const s of comp.section) for (const r of (s.entry || [])) {
    const t = nachUrl.get(r.reference).resourceType;
    erwartet[t] = (erwartet[t] || 0) + 1;
  }
  const modell = V.documentLinesModel(bundle);
  const ist = {};
  for (const b of modell.bereiche) for (const s of b.sektionen) for (const z of s.zeilen) if (z.rowType) ist[z.rowType] = (ist[z.rowType] || 0) + 1;
  assert.deepEqual(ist, erwartet, 'je Ressourcenart so viele Zeilen wie Einträge');
  for (const art of ['AllergyIntolerance', 'MedicationStatement', 'Condition', 'Procedure', 'DeviceUseStatement', 'Flag']) {
    assert.ok(ist[art] >= 1, 'die Probe deckt ' + art + ' ab');
  }
  assert.equal(modell.bereiche.length, comp.section.length, 'ein Abschnitt im PDF je Abschnitt im Bündel, in derselben Reihenfolge');
  // Titel und Geburtsdatum in der Exportsprache des Bündels ([IPS-PDF·Sprache]); der Titel der Composition steht darunter.
  assert.ok(modell.titel === comp.title || modell.titelZusatz.startsWith(comp.title), 'der Titel der Composition steht im Kopf');
  assert.ok(modell.untertitel.startsWith('Maria Mustermann'), 'der Name steht im Untertitel: ' + modell.untertitel);
  assert.match(modell.untertitel, /1950/);
  // Ein leerer Abschnitt zeigt seinen Grund und erscheint nicht als fehlend.
  const leer = comp.section.findIndex((s) => !s.entry);
  if (leer >= 0) assert.deepEqual(modell.bereiche[leer].sektionen[0].zeilen.map((z) => z.wert), [comp.section[leer].emptyReason.text]);
});

test('[IPS-PDF·Zurückgehalten] ein zurückgehaltenes Feld fehlt im Bündel und im PDF-Modell', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const mit = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  const ohne = V.fhirIpsBundle(null, { sensibel: false, sprache: 'de' });
  assert.match(JSON.stringify(V.documentLinesModel(mit)), /Asthma/, 'Vorbedingung: freigegeben steht es im Modell');
  assert.doesNotMatch(JSON.stringify(ohne), /Asthma/, 'zurückgehalten fehlt es im Bündel');
  assert.doesNotMatch(JSON.stringify(V.documentLinesModel(ohne)), /Asthma/, 'und im PDF-Modell');
});

test('[IPS-PDF·Withheld] ein Abschnitt mit emptyReason withheld fehlt im PDF und bleibt im Bündel', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const b = V.fhirIpsBundle(null, { sensibel: false, sprache: 'de' });   // ohne Freigabe sind die Abschnitte leer
  const sek = b.entry[0].resource.section.find((s) => s.emptyReason);
  assert.ok(sek, 'Vorbedingung: ein leerer Abschnitt');
  const satz = 'Probe: kein Eintrag vorhanden.';
  sek.emptyReason = { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/list-empty-reason', code: 'notasked', display: 'Not Asked' }], text: satz };
  assert.ok(JSON.stringify(V.documentLinesModel(b)).includes(satz), 'Vorbedingung: notasked steht im PDF');
  sek.emptyReason.coding = [{ system: 'http://terminology.hl7.org/CodeSystem/list-empty-reason', code: 'withheld', display: 'Information Withheld' }];
  assert.ok(!JSON.stringify(V.documentLinesModel(b)).includes(satz), 'withheld steht nicht im PDF');
  assert.ok(JSON.stringify(b).includes(satz), 'das Bündel behält den Abschnitt');
});

test('[IPS-PDF·Sprache] Überschriften und Leer-Gründe in der gewählten Sprache, nicht in der Oberflächensprache', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const sprachen = V.ipsExportSprachen();
  const andere = sprachen.find((s) => s !== 'de');
  assert.ok(andere, 'Voraussetzung: eine zweite Exportsprache');
  const titel = (sp) => V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: sp })).bereiche.map((b) => b.titel);
  const de = titel('de'), x = titel(andere);
  assert.notDeepEqual(de, x, 'die Überschriften folgen der Exportsprache (' + andere + ')');
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: andere });
  const comp = b.entry.find((e) => e.resource.resourceType === 'Composition').resource;
  assert.match(comp.section[0].text.div, new RegExp(x[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'die Überschrift ist die section.text des Bündels');
});

test('[IPS-PDF·Dosis] die Dosis jeder Herkunft steht einmal in der Spalte Details, nie im Eintrag', async () => {
  // Regel seit dem Befund L1 (Dosis aus fremdem IPS fehlte in PDF, QR und Notfallkarte, Bau 10.11.2026) und den Medikations-
  // Elementen: der Name trägt keine Dosis, die Dosis steht an ihrem Element und im PDF in der Spalte Details, für jede Herkunft gleich.
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const bundle = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  assert.match(JSON.stringify(bundle), /500 mg 1-0-1/, 'Vorbedingung: die fremde Dosis steht im Bündel (dosage)');
  const zeilen = medSpalten(V.documentLinesModel(bundle));
  assert.equal(zeilen.length, 2);
  const metformin = zeilen.find((sp) => sp[0] === 'Metformin');
  const ramipril = zeilen.find((sp) => sp[0] === 'Ramipril');
  assert.ok(metformin && ramipril, 'der Eintrag ist der Name: ' + JSON.stringify(zeilen));
  assert.equal(metformin[1], '500 mg 1-0-1', 'die fremde Dosis steht in Details');
  assert.equal(ramipril[1].split('5 mg').length - 1, 1, 'die eigene Dosis genau einmal in Details: ' + ramipril[1]);
  // Auch wenn eine Narrative die Dosis anders schreibt („Metformin 500 mg 1-0-1“): die Zeile kommt aus den Elementen.
  const ms = bundle.entry.find((e) => e.resource.resourceType === 'MedicationStatement' && /Metformin/.test(e.resource.medicationCodeableConcept.text)).resource;
  ms.text = { status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">Metformin 500 mg 1-0-1</div>' };
  assert.ok(medSpalten(V.documentLinesModel(bundle)).every((sp) => !/mg/.test(sp[0])), 'die Narrative trägt die Zeile der Medikation nicht');
});
/* ── Klasse: kein FHIR-Ausgabeweg ohne PDF, außer namentlich offen ── */
const FHIR_PDF_WEG = Object.freeze({ 'fhir-ips': 'documentPdfOutput(bundle, dateiBasis', 'fhir-messwerte': '_messwertePdfModell(this.sektor)' });
const FHIR_PDF_OFFEN = Object.freeze({
  isik: 'Inhalt: Urschrift der Vollmacht und IPS als DocumentReference; der PDF-Weg braucht eine eigene Klärung. Eigentümer xShare.',
  'kbv-pka': 'Inhalt wie ISiK; der PDF-Weg braucht eine eigene Klärung. Eigentümer xShare.',
});
test('[IPS-PDF·Klasse] jedes FHIR-Format hat einen PDF-Weg oder steht namentlich als offen da', async () => {
  const k = ladeMitAusgabe();
  const src = fs.readFileSync(HTML, 'utf8');
  const fhir = k.V.formatListe('export').filter((f) => f.mime === 'application/fhir+json').map((f) => f.id);
  assert.ok(fhir.includes('fhir-ips'), 'Vorbedingung: die Registry ist lesbar');
  const ohne = fhir.filter((id) => !FHIR_PDF_WEG[id] && !FHIR_PDF_OFFEN[id]);
  assert.deepEqual(ohne, [], 'FHIR-Format ohne PDF-Weg und ohne Eintrag als offen');
  for (const [id, marker] of Object.entries(FHIR_PDF_WEG)) assert.ok(src.includes(marker), id + ': PDF-Aufruf fehlt (' + marker + ')');
  // Die Offen-Liste wird nur kürzer: ein Eintrag, dessen Format es nicht mehr gibt oder das einen PDF-Weg hat, muss raus.
  for (const id of Object.keys(FHIR_PDF_OFFEN)) assert.ok(fhir.includes(id) && !FHIR_PDF_WEG[id], 'Offen-Eintrag ' + id + ' ist überholt');
});

/* ── Schriftdeckung je Exportsprache: gemessen, nicht verlangt ── */
test('[IPS-PDF·Schrift] Deckung der PDF-Schrift je Exportsprache (Messung)', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  V.ui.modal = () => () => {};
  const ohneDeckung = [];
  for (const sp of V.ipsExportSprachen()) {
    const r = await V.documentPdfOutput(V.fhirIpsBundle(null, { sensibel: true, sprache: sp }), 'probe-' + sp, {});
    assert.ok(r === 'schrift-luecke' || typeof r === 'string', sp + ': ' + r);
    if (r === 'schrift-luecke') ohneDeckung.push(sp);
  }
  console.log('[IPS-PDF·Schrift] Exportsprachen ohne Deckung: ' + ohneDeckung.length + ' von ' + V.ipsExportSprachen().length + (ohneDeckung.length ? ' (' + ohneDeckung.join(', ') + ')' : ''));
});

/* ── Rot-Beweise: der alte Zustand, in eine Kopie des Kerns gepflanzt ── */
const PFLANZEN = {
  ohnePdf: ['    const pdf = () => documentPdfOutput(bundle, dateiBasis, delegationsOpt);\n', () => '    const pdf = () => null;\n'],
  narrativeStattZeile: ["    if (r.resourceType === 'MedicationStatement' && concept && typeof concept.text === 'string' && concept.text.trim()) {\n", () => "    if (false) {\n"],
};
function gepflanzt(art) {
  const original = mitBibliothekenLesen(HTML);   // mit den Dateien aus formats/ (die Zeile der Medikation steht in formats/fhir-ips.js)
  const [anker, ersatz] = PFLANZEN[art];
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: der Anker steht genau einmal: ' + anker);
  const tmp = path.join(os.tmpdir(), 'ips-pdf-zwilling-' + art + '-' + process.pid + '.html');
  fs.writeFileSync(tmp, original.replace(anker, ersatz(anker)));
  try { return ladeMitAusgabe({ htmlPfad: tmp, backen: true }); } finally { fs.rmSync(tmp, { force: true }); }
}

test('[IPS-PDF·Rot-Beweis] ohne PDF-Aufruf kommt nur die JSON-Datei heraus', async () => {
  const k = gepflanzt('ohnePdf');
  await lauf(k, 1500);
  assert.deepEqual(k.gefangen.map((g) => /\.pdf$/.test(g.name)), [false], 'die Probe [IPS-PDF·Ein Lauf] wäre hier rot');
});

test('[IPS-PDF·Rot-Beweis] mit der Narrative statt der Zeile steht die Dosis im Eintrag', async () => {
  const k = gepflanzt('narrativeStattZeile');
  const V = await depot(k);
  const bundle = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  const ms = bundle.entry.find((e) => e.resource.resourceType === 'MedicationStatement' && /Metformin/.test(e.resource.medicationCodeableConcept.text)).resource;
  ms.text = { status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">Metformin 500 mg 1-0-1</div>' };
  assert.ok(medSpalten(V.documentLinesModel(bundle)).some((sp) => /500 mg/.test(sp[0])), 'die Probe [IPS-PDF·Dosis] wäre hier rot');
});

/* ── Titel, Geburtsdatum und Herkunft in der Exportsprache (13.11.2026) ── */
test('[IPS-PDF·Sprache] deutsch: Titel Patientenkurzakte, darunter die Kurzform des Standards, Geburtsdatum TT.MM.JJJJ; englisch wie das Bündel', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const de = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' }));
  // Der Titel ist der Satz des Begleittexts; die Kurzform des Standards ist der Titel der Composition (FHIR), solange der Satz ein anderer ist.
  const compTitel = (sp) => V.fhirIpsBundle(null, { sensibel: true, sprache: sp }).entry[0].resource.title;
  // The sentence of the short form comes from the module; one without {titel} leaves the title alone. The public tree reads an invented counterpart.
  const satz = (sp) => SPRACHEN[sp].texte.titelMitKurzform;
  if (!wurzelIstOeffentlich(path.join(__dirname, '..'))) for (const sp of ['de', 'en']) assert.equal(satz(sp), '{titel} (IPS)', sp);
  const zusatz = (sp) => SPRACHEN[sp].texte.titel === compTitel(sp) ? '' : satz(sp).includes('{titel}') ? satz(sp).replace('{titel}', () => compTitel(sp)) : compTitel(sp);
  assert.equal(de.titel, SPRACHEN.de.texte.titel);
  assert.equal(de.titelZusatz, zusatz('de'));
  assert.equal(de.untertitel, 'Maria Mustermann · 14.03.1950');
  const en = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: 'en' }));
  assert.equal(en.titel, SPRACHEN.en.texte.titel);
  assert.equal(en.titelZusatz, zusatz('en'), 'englisch: keine zweite Zeile, wo der Titel der Composition schon der Satz ist');
  assert.equal(en.untertitel, 'Maria Mustermann · 14/03/1950');
  // Klasse: jede Exportsprache hat einen Titel und eine erlaubte Datumsregel, sonst stünde sie nicht in der Auswahl.
  for (const sp of V.ipsExportSprachen()) {
    const m = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: sp }));
    assert.ok(m.titel, sp + ': Titel fehlt');
    assert.ok(['14.03.1950', '1950-03-14', '03/14/1950', '14/03/1950'].some((d) => m.untertitel.endsWith(' · ' + d)), sp + ': Geburtsdatum nach keiner erlaubten Regel: ' + m.untertitel);
  }
});

test('[IPS-PDF·Herkunft] ein eingelesener Eintrag nennt im PDF seine Quelle, ein selbst eingetragener die Person als Eintragende', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  const med = b.entry.find((e) => e.resource.resourceType === 'MedicationStatement' && /Metformin/.test(JSON.stringify(e.resource)));
  assert.ok(med, 'Vorbedingung: Metformin steht im Bündel');
  b.entry.push({ fullUrl: 'urn:uuid:00000000-0000-4000-8000-000000000001', resource: { resourceType: 'Provenance', target: [{ reference: med.fullUrl }],
    recorded: '2026-11-13T10:00:00Z', agent: [{ type: { coding: [{ code: 'author' }] }, who: { display: 'Praxis Dr. Beispiel' } }] } });
  const zeilen = medZeilen(V.documentLinesModel(b));
  assert.ok(zeilen.some((z) => z === 'Metformin · 500 mg 1-0-1 · ' + SPRACHEN.de.texte.quelle + ': Praxis Dr. Beispiel'), 'eingelesen: ' + zeilen.join(' | '));
  assert.ok(zeilen.some((z) => /^Ramipril/.test(z) && z.endsWith(' · ' + eingetragenVon('de', 'Maria Mustermann'))), 'selbst eingetragen mit der Person: ' + zeilen.join(' | '));
});

/* Klasse (Produktentscheidung 13.11.2026, „Konvention für eigene und fremde Daten“): JEDER Eintrag JEDES Abschnitts trägt seine Herkunft, in JEDER
   Exportsprache, in derselben Form „<Quelle>: <wer>“. Ein Abschnitt ohne Einträge (nur sein Grund) trägt keine. */
test('[IPS-PDF·Herkunft·Klasse] jeder Eintrag nennt seine Herkunft, in jeder Exportsprache', async () => {
  const k = ladeMitAusgabe();
  const V = await depot(k);
  for (const sp of V.ipsExportSprachen()) {
    const m = V.documentLinesModel(V.fhirIpsBundle(null, { sensibel: true, sprache: sp }));
    let gezaehlt = 0;
    // Ein Abschnitt mit Einträgen hat eine Überschrift; ein leerer nur seinen Grund ohne Überschrift (documentLinesModel).
    for (const bereich of m.bereiche.filter((x) => x.titel)) {
      for (const z of bereich.sektionen[0].zeilen) {
        gezaehlt++;
        // Die Wortwahl je Sprache steht im Begleittext-Modul; hier zählt: der letzte Teil ist der Satz „eingetragen von“ mit der Person, die eingetragen hat.
        assert.ok(z.wert.endsWith(' · ' + eingetragenVon(sp, 'Maria Mustermann')), sp + ': Eintrag ohne Herkunft: ' + z.wert);
      }
    }
    assert.ok(gezaehlt >= 5, sp + ': die Messung sieht die Einträge (' + gezaehlt + ')');
  }
});

test('[IPS·PDF·Setting] without the field of the medication in the module there are no lines: a stopped medication would look like a current one', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'formats', 'fhir-ips.js'), 'utf8');
  const lines = (settings) => {
    const kernel = { settings: () => settings, entry: () => ({ text: 'Mittelin' }), listText: () => 'Mittelin', plainText: () => '', dayText: (day) => day, companion: () => ({ zuordnung: { felder: { medication: { status: { element: 'status', art: 'code', werte: { stopped: 'stopped' }, vorgabe: 'active' } } } }, sprachen: { xx: { angaben: { 'status/stopped': 'stopped' } } } }), terms: () => null,
      ownValue: (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined),
      texts: () => ({ texts: null, notes: { 'status/stopped': 'stopped' }, fields: { medication: { status: { element: 'status', art: 'code', werte: { stopped: 'stopped' }, vorgabe: 'active' } } } }) };
    const bundle = { entry: [{ resource: { resourceType: 'Composition', section: [{ entry: [{ reference: 'm' }] }] } },
      { fullUrl: 'm', resource: { resourceType: 'MedicationStatement', status: 'stopped', medicationCodeableConcept: { text: 'Mittelin' } } }] };
    return JSON.stringify(new Function('kernel', source + '\nreturn format_fhir_ips(kernel);')(kernel).internal['document.lines'].write(bundle));
  };
  assert.match(lines({ medikationsfeld: 'medication', sprache: 'xx' }), /Mittelin · stopped/, 'precondition: the state stands in the line');
  assert.throws(() => lines({ sprache: 'xx' }), /document-lines-medication-field-missing/);
});
