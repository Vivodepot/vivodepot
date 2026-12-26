'use strict';
/* BEFUND VERTRETUNGSNAME-OHNE-FRAGE (22.12.2026, HOCH; U2-ADR-079): in einem Sub-Depot nannten Blatt, Bereich, „Alle Daten“ und
   Gesprächsblatt die vertretende Person mit Namen, ohne sie zu fragen, wie sie erscheinen will. Jetzt fragt jeder dieser Wege über den
   vorhandenen Dialog; ein Weg, der nicht fragt, nennt sie nicht. Geprüft an der fertigen Datei: Seiten und Anhänge.
   Die Antwort auf eine Anfrage nennt weiter, wer antwortet (U2-ADR-437). Alle Personen sind erfunden.
   Rot-Beweis: am Stand davor nennt die fertige Datei die vertretende Person, ohne zu fragen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');
const { createIdbMock } = require('./idb-mock.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const HANDELND = 'Berta Vertretungsprobe';
const VERTRETEN = 'Anna';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vertretung-pdf-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try { return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist ein roter Befund.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* Sub-Depot offen; jeder Dialog wird sofort beantwortet: die Frage nach dem Namen mit `wahl` ('del-mit' oder 'del-ohne'), sonst
   „Als PDF“, wo es angeboten wird, sonst der erste Knopf. */
async function subDepot(wahl) {
  const k = ladeMitAusgabe({ produkt: 'privat-de', indexedDB: createIdbMock(), location: { protocol: 'https:', href: 'https://vivodepot.example/app' },
    zusatzBindungen: ['anfrageAbsender', '_antwortPdfMeta', 'EXPORT_FORMAT_BY_ID'] });
  const { V } = k;
  await V.depotAnlegen('vertretung-anker');
  V.akteurSelbstErklaeren(HANDELND);
  const e = await V.subDepotAnlegen({ bezeichnung: 'Depot Anna', inhaberin: VERTRETEN, verwaltungsTyp: 'verwaltet' }, 'vertretung-sub');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'vertretung-sub');
  V.subKontextBetreten(e.depotUUID);
  // Als Angabe der vertretenen Person eingetragen: der Name der Vertretung steht damit nur dort, wo eine Ausgabe ihn selbst nennt.
  for (const [f, w] of Object.entries({ givenName: 'Anna', city: 'Musterstadt' })) V.getData().sektoren.identity = Object.assign({}, V.getData().sektoren.identity, { [f]: w });
  V.situationFeldSetzen('arzt', 'arzt_anliegen', 'Kontrolle');
  const knoepfe = {};
  k.document.getElementById('modal-inhalt').querySelector = (s) => (knoepfe[s] = knoepfe[s] || { addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, value: '' });
  k.gefragt = 0;
  V.ui.modal = (o) => {
    setTimeout(() => {
      if (o.titel === V.STRINGS.delExportTitel) { k.gefragt++; knoepfe['#' + wahl].onclick(); return; }
      if (o.zweitAktion && o.zweitAktion.label === V.STRINGS.antwortPdfKnopf) { o.zweitAktion.handler(() => {}); return; }
      if (o.onPrimaer) o.onPrimaer(() => {});
    }, 5);
    return () => {};
  };
  return k;
}
async function ausgabe(k, endung, mitAnhang) {
  for (let i = 0; i < 60 && !k.gefangen.some((g) => g.name.endsWith(endung)); i++) await pause(100);
  const i = k.gefangen.findIndex((g) => g.name.endsWith(endung));
  assert.ok(i >= 0, 'Vorbedingung: eine Datei kam heraus');
  const bytes = await k.bytes(i);
  if (endung !== '.pdf') return Buffer.from(bytes).toString('utf8');
  const anhaenge = (await k.V.pdfAnhaengeLesen(bytes)).map((a) => Buffer.from(a.bytes).toString('utf8'));
  if (mitAnhang) assert.ok(anhaenge.length > 0, 'die Datei steckt im PDF; der QR-Code des Blatts trägt genau sie');
  return [pdfText(bytes)].concat(anhaenge).join('\n');
}
const nennt = (s) => s.replace(/\s+/g, ' ').includes(HANDELND);

const WEGE = {
  'Blatt als PDF': [(V) => V.flowSituationPdf('arzt'), '.pdf'],
  'Blatt als Datei': [(V) => V.flowSituationJson('arzt'), '.json'],
  'Blatt mit der Personenliste als PDF': [(V) => V.flowSituationPdf('einfach-so'), '.pdf'],
  'Blatt mit der Personenliste als Datei': [(V) => V.flowSituationJson('einfach-so'), '.json'],
  'Bereich als PDF': [(V) => V.flowBereichPdf('identity'), '.pdf'],
  'Alle Daten als PDF': [(V) => V.flowVollDepotPdf(), '.pdf'],
  'Gesprächsblatt als PDF': [(V) => {
    V.questionSheetHandOut({ id: 'probe', recipient: 'Praxis', asOf: '22.12.2026', details: [{ label: 'Ort', text: 'Musterstadt' }], questions: [{ about: 'Ort', question: 'Stimmt das?' }] }, null, null);
  }, '.pdf'],
};

for (const [weg, [starten, endung]] of Object.entries(WEGE)) {
  test('[Vertretungsname] ' + weg + ': gefragt wird einmal, „ohne Namen“ nennt niemanden, „mit Namen“ nennt die Person', async () => {
    const ohne = await subDepot('del-ohne');
    starten(ohne.V);
    const a = await ausgabe(ohne, endung, true);
    assert.equal(ohne.gefragt, 1, 'der Weg fragt');
    assert.equal(nennt(a), false, 'ohne Namen: ' + a.slice(0, 900));
    const mit = await subDepot('del-mit');
    starten(mit.V);
    assert.equal(nennt(await ausgabe(mit, endung)), true, 'mit Namen steht sie da');
  });
}

test('[Vertretungsname·Vorgabe] ohne Antwort auf die Frage nennt keine Fußzeile und kein Datensatz die vertretende Person', async () => {
  const { V } = await subDepot('del-ohne');
  assert.equal(V.situationPdfMeta('arzt').generierer, '');
  assert.equal(V.vollDepotPdfMeta().generierer, '');
  const v = V.anlassAusgaben('arzt', {}).datensatz.vertretung;
  assert.equal(v.handelnd, '');
  assert.ok(v.fuer, 'für wen gehandelt wird, bleibt gesagt');
});

test('[Vertretungsname·Format] ein Format-PDF, das nicht fragt, nennt die vertretende Person nicht', async () => {
  const k = await subDepot('del-ohne');
  k.V.flowFormatExport('sd-jwt-vc-identitaet');
  assert.equal(nennt(await ausgabe(k, '.pdf')), false);
  const kontakte = await subDepot('del-ohne');
  kontakte.V.personHinzufuegen({ name: 'Karl Kontakt', tel: '0301234' });
  kontakte.V.flowFormatExport('vcard-menschen');
  const pdf = await ausgabe(kontakte, '.pdf', true);
  assert.ok(pdf.includes('Karl Kontakt'), 'Kontrolle: der Kontakt steht da');
  assert.equal(nennt(pdf), false);
});

test('[Vertretungsname·Personenliste] der beim Betreten angelegte Eintrag geht nicht mit, ein geführter Kontakt schon', async () => {
  const { V } = await subDepot('del-ohne');
  const liste = () => JSON.stringify(V.anlassDatensatz('einfach-so', {}));
  const ich = V.getData().menschen.find((m) => m.name === HANDELND);
  assert.deepEqual(Object.keys(ich).sort(), ['id', 'name'], 'Vorbedingung: nur Kennung und Name');
  V.personHinzufuegen({ name: 'Karl Kontakt', tel: '0301234' });
  assert.ok(liste().includes('Karl Kontakt'));
  assert.equal(nennt(liste()), false);
  ich.tel = '0305555';   // als Kontakt der vertretenen Person geführt: ihre Angabe bleibt vollständig
  assert.equal(nennt(liste()), true);
});

test('[Vertretungsname·Neuer Name] heißt die vertretende Person im eigenen Depot anders, entsteht keine zweite, und der alte Name geht nicht hinaus', async () => {
  const { V } = await subDepot('del-ohne');
  const vorher = V.getData().menschen.find((m) => m.name === HANDELND).id;
  await V.subKontextVerlassen();
  V.sektorFeldSetzen('identity', 'givenName', 'Berta');
  V.sektorFeldSetzen('identity', 'familyName', 'Neuname');
  const e = V.getData().verwalteteDepots[0];
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'vertretung-sub');
  V.subKontextBetreten(e.depotUUID);
  assert.deepEqual(V.getData().menschen.filter((m) => /Berta/.test(m.name)).map((m) => [m.id, m.name]), [[vorher, 'Berta Neuname']]);
  V.personHinzufuegen({ name: 'Karl Kontakt', tel: '0301234' });
  for (const s of [JSON.stringify(V.anlassDatensatz('einfach-so', {})), V.vcardMenschen()]) {
    assert.ok(s.includes('Karl Kontakt'), 'Kontrolle: der Kontakt steht da');
    assert.ok(!/Berta/.test(s), s);
  }
});

test('[Vertretungsname·Frühere Vertretung] wer hier früher unter Vollmacht eingetragen hat und sonst nichts trägt, ist kein Kontakt', async () => {
  const { V } = await subDepot('del-ohne');
  const d = V.getData();
  d.menschen.push({ id: 'p-frueher', name: 'Frieda Früher' }, { id: 'p-karl', name: 'Karl Kontakt' });
  d.urheberschaft = Object.assign({}, d.urheberschaft, { health: { bloodType: [{ akteur: 'p-frueher', eigenschaft: 'unter-vollmacht', eingabeDurchName: 'Frieda Früher', zeitpunkt: '2026-01-01T00:00:00Z' }] } });
  for (const s of [JSON.stringify(V.anlassDatensatz('einfach-so', {})), V.vcardMenschen()]) {
    assert.ok(s.includes('Karl Kontakt'), 'ein Kontakt nur mit Namen bleibt');
    assert.ok(!s.includes('Frieda'), s);
  }
});

test('[Vertretungsname·Notfallkontakt] wen ein Feld nennt, der bleibt Kontakt, auch wenn er früher unter Vollmacht eingetragen hat', async () => {
  const { V } = await subDepot('del-ohne');
  const d = V.getData();
  d.menschen.push({ id: 'p-frueher', name: 'Frieda Früher' });
  d.urheberschaft = Object.assign({}, d.urheberschaft, { finance: { taxSoftware: [{ akteur: 'p-frueher', eigenschaft: 'unter-vollmacht', eingabeDurchName: 'Frieda Früher', zeitpunkt: '2026-01-01T00:00:00Z' }] } });
  const kontakte = () => V.vcardMenschen() || '';
  assert.ok(!kontakte().includes('Frieda'), 'Kontrolle: ohne Verweis kein Kontakt');
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: 'p-frueher' }]);
  assert.match(kontakte(), /Frieda Früher/);
});

test('[Vertretungsname·Direkter Wechsel] von Sub zu Sub kommt der Name aus dem eigenen Depot, nicht aus dem vorigen Sub', async () => {
  const { V } = await subDepot('del-ohne');
  await V.subKontextVerlassen();
  const eins = V.getData().verwalteteDepots[0];
  const zwei = await V.subDepotAnlegen({ bezeichnung: 'Depot Zoe', inhaberin: 'Zoe Zweite', verwaltungsTyp: 'verwaltet' }, 'zwei-sub-pw');
  const auf = async () => { await V.subDepotVertrauenOeffnen(eins.depotUUID, 'vertretung-sub').catch(() => {}); await V.subDepotVertrauenOeffnen(zwei.depotUUID, 'zwei-sub-pw').catch(() => {}); };
  await auf();
  V.subKontextBetreten(eins.depotUUID);
  V.getData().menschen.find((m) => m.name === HANDELND).tel = '0301234';   // geführter Eintrag: behält seinen Namen
  await V.subKontextVerlassen();
  V.sektorFeldSetzen('identity', 'givenName', 'Berta');
  V.sektorFeldSetzen('identity', 'familyName', 'Neuname');
  await auf();
  V.subKontextBetreten(eins.depotUUID);
  assert.ok(V.getData().menschen.some((m) => m.name === HANDELND), 'Vorbedingung: das erste Sub trägt den alten Namen');
  V.subKontextBetreten(zwei.depotUUID);
  assert.deepEqual(V.getData().menschen.filter((m) => /Berta/.test(m.name)).map((m) => m.name), ['Berta Neuname']);
});

test('[Vertretungsname·Antwort] die Antwort auf eine Anfrage sagt weiter, wer antwortet, auch im Fuß ihres PDF', async () => {
  const { V } = await subDepot('del-ohne');
  assert.equal(V.__zusatz.anfrageAbsender().name, HANDELND);
  assert.equal(V.__zusatz._antwortPdfMeta({ titel: 'Antwort' }, null).generierer, HANDELND);
});

test('[Vertretungsname·Klasse] jeder Bauer einer Fußzeile und des Vertretungsblocks geht durch dieselbe Entscheidung', () => {
  const bauer = KERN.split(/\n(?=(?:async )?function )/).filter((f) => /akteurNameZurAusgabe\(akteur\.personId/.test(f) && /generierer|handelnd:/.test(f));
  assert.ok(bauer.length >= 3, 'Kontrolle: die Bauer sind gefunden');
  for (const f of bauer) assert.match(f, /_ohneVertretungsNamen\(anker\)|imSubKontext\(\) && !\(datensatz && datensatz\.vertretung && datensatz\.vertretung\.handelnd\)/, f.slice(0, 80));
  assert.equal((KERN.match(/flowDelegationsExportEntscheid\(\(d\) => /g) || []).length, 1, 'gefragt wird über mitVertretungsFrage');
});

test('[Vertretungsname·Eigenes Depot] ohne Vertretung fragt nichts und der Fuß nennt die Inhaberin wie bisher', async () => {
  const k = ladeMitAusgabe({ produkt: 'privat-de', indexedDB: createIdbMock(), location: { protocol: 'https:', href: 'https://vivodepot.example/app' } });
  const { V } = k;
  await V.depotAnlegen('eigenes');
  V.akteurSelbstErklaeren('Erika Beispiel');
  assert.equal(V.situationPdfMeta('arzt').generierer, 'Erika Beispiel');
  assert.equal(V.vollDepotPdfMeta().generierer, 'Erika Beispiel');
});
