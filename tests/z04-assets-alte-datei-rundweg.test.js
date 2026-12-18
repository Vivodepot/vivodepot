'use strict';
/* Bereichsgerüst Z04 (U2-ADR-517), Klasse Datenverlust: eine Datei aus der Zeit vor der Auflösung von `assets` (Schema 106) mit
   allen elf assets-Werten, darunter dem eigenen Netto-Einkommen, geht den ganzen Weg der Person:
     verschlüsselt speichern → mit Passwort öffnen → Anzeige im Zielbereich → Ausgaben (Bereichs-PDF, Datensatz des Bereichs,
     Gesamt-PDF; echtes jsPDF, gelesen mit poppler) → wieder speichern → wieder öffnen.
   Die Sensibel-Marke des Einkommens zieht mit (education.netMonthlyIncome, im zweiten Fall finance.formerNetMonthlyIncome).
   Rot-Beweis: eine Kernkopie ohne die Umzugszeile assets.yourOwnIncomeNetMonthly verliert das Einkommen am Zielort.
   Jeder Wert steht an jedem Schritt an seinem Zielort; nichts bleibt in `assets` oder in `bereicheVerwaist`.
   Der zweite Fall: das Netto-Einkommen in Bildung ist schon anders gefüllt. Dann bleibt das Ziel, und der alte Wert steht in
   finance.formerNetMonthlyIncome, sichtbar und im PDF von Finanzen.
   Die Zieltabelle ist dieselbe wie in tests/z04-assets-aufloesen-kein-verlust.test.js (ZIEL). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const PW = 'z04-alte-datei-rundweg-pw';

const ZIEL = Object.freeze({
  livingSituation:          { bereich: 'housing',   feld: 'livingSituation' },
  homeSize:                 { bereich: 'housing',   feld: 'homeSize' },
  numberOfPeopleInTheHome:  { bereich: 'housing',   feld: 'numberOfPeopleInTheHome' },
  housingCostsTotal:        { bereich: 'housing',   feld: 'housingCostsTotal' },
  housingCostsOwnShare:     { bereich: 'housing',   feld: 'housingCostsOwnShare' },
  housingCostsBorneAlone:   { bereich: 'housing',   feld: 'housingCostsBorneAlone' },
  additionalTypesOfIncome:  { bereich: 'finance',   feld: 'additionalTypesOfIncome' },
  incomeOfOtherPeopleInThe: { bereich: 'finance',   feld: 'incomeOfOtherPeopleInThe' },
  monthlyCommitments:       { bereich: 'finance',   feld: 'monthlyCommitments' },
  maintenanceObligations:   { bereich: 'finance',   feld: 'maintenanceObligations' },
  yourOwnIncomeNetMonthly:  { bereich: 'education', feld: 'netMonthlyIncome' },
});

/* Freitext- und Zahlwerte, die im PDF als Text wiederzufinden sind; die Auswahl (livingSituation, additionalTypesOfIncome)
   prüft die Probe am Datenstand und an der Anzeige über das Feld, nicht über den Wortlaut. */
const WERTE = Object.freeze({
  livingSituation: 'mit_angehoerigen',
  homeSize: '74',
  numberOfPeopleInTheHome: '3',
  housingCostsTotal: '1140,00',
  housingCostsOwnShare: '570,00',
  housingCostsBorneAlone: '0',
  additionalTypesOfIncome: ['wohngeld', 'kindergeld'],
  incomeOfOtherPeopleInThe: '1830,50',
  monthlyCommitments: 'Haftpflicht, Ratenkredit, Fahrtkosten',
  maintenanceObligations: 'Unterhalt für Tochter Lea, monatlich',
  yourOwnIncomeNetMonthly: '2310,00',
});
const IM_PDF = ['1140,00', '570,00', '1830,50', 'Haftpflicht, Ratenkredit, Fahrtkosten', 'Unterhalt für Tochter Lea, monatlich', '2310,00'];

function pdfText(bytes) {
  assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z04-rundweg-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — ein PDF-Test ohne Fremdwerkzeug ist rot, nicht übersprungen');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* Eine Datei wie aus v1074: Schema 106, die Werte unter `assets`. Gebaut mit dem heutigen Kern, damit der Umschlag echt
   verschlüsselt ist; der Inhalt wird VOR dem Verschlüsseln auf den alten Stand gesetzt. */
async function alteDatei(extraSektoren) {
  const k = ladeMitAusgabe();
  await k.V.depotAnlegen(PW);
  const d = k.V.getData();
  d.schemaVersion = 106;
  d.sektoren = Object.assign({}, d.sektoren, { assets: JSON.parse(JSON.stringify(WERTE)) }, extraSektoren || {});
  d.sensibelFelder = Object.assign({}, d.sensibelFelder, { assets: { housingCostsTotal: true, yourOwnIncomeNetMonthly: true } });
  k.V.setData(d);
  return k.V.depotSerialisieren();
}

async function oeffnen(umschlag, opts) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['bereichDatensatz'] }, opts || {}));
  await k.V.depotLaden(umschlag, PW);
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}

function zielwerteHalten(d, wo, ohneEinkommen) {
  for (const [quelle, ziel] of Object.entries(ZIEL)) {
    if (ohneEinkommen && quelle === 'yourOwnIncomeNetMonthly') continue;
    assert.deepEqual((d.sektoren[ziel.bereich] || {})[ziel.feld], WERTE[quelle], wo + ': ' + quelle + ' → ' + ziel.bereich + '.' + ziel.feld);
  }
  assert.ok(!d.sektoren.assets || Object.keys(d.sektoren.assets).length === 0, wo + ': in assets bleibt nichts');
  assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets && Object.keys(d.bereicheVerwaist.assets).length), wo + ': nichts unsichtbar in bereicheVerwaist');
}

async function pdfAus(k, wer, ausloesen) {
  const vorher = k.gefangen.length;
  ausloesen();
  await warteAufDateien(k, vorher + 1, 8000);
  assert.ok(k.gefangen.length > vorher, 'das PDF ' + wer + ' wurde nicht herausgegeben');
  return pdfText(await k.bytes(vorher));
}
const bereichPdf = (k, bereich) => pdfAus(k, 'von ' + bereich, () => k.V.flowBereichPdf(bereich, { sensibel: true }));
const gesamtPdf = (k) => pdfAus(k, 'gesamt', () => k.V.flowVollDepotPdf({ sensibel: true, zweck: 'aufbewahren' }));
// Datensatz des Bereichs (vivodepot-anlass@1, der Rückfall der Registry und die eingebettete Datei des Bereichs-PDF), mit Freigabe.
const datensatz = (k, bereich) => JSON.stringify(k.V.__zusatz.bereichDatensatz(bereich, { sensibel: true }) || null);

test('[Z04·alte Datei] Öffnen, Anzeige, Bereichs-PDF, Speichern und Wiederöffnen: alle elf assets-Werte bleiben', async () => {
  const k = await oeffnen(await alteDatei());
  const d = k.V.getData();
  assert.ok(d.schemaVersion >= 107, 'die Datei ist auf den heutigen Stand gehoben (' + d.schemaVersion + ')');
  zielwerteHalten(d, 'nach dem Öffnen');

  // Anzeige: jedes Zielfeld steht im gerenderten Bereich, die Freitext- und Zahlwerte stehen als Wert darin.
  for (const bereich of ['housing', 'finance', 'education']) {
    k.V.renderSektor(bereich);
    const html = String(k.document.getElementById('content').innerHTML);
    for (const [quelle, ziel] of Object.entries(ZIEL)) {
      if (ziel.bereich !== bereich) continue;
      assert.ok(html.includes('data-feld="' + ziel.feld + '"'), 'Anzeige ' + bereich + ': Feld ' + ziel.feld + ' fehlt');
      if (typeof WERTE[quelle] === 'string' && IM_PDF.includes(WERTE[quelle])) {
        assert.ok(html.includes(WERTE[quelle]), 'Anzeige ' + bereich + ': Wert von ' + quelle + ' fehlt');
      }
    }
  }

  // Ausgabe: das Bereichs-PDF jedes Zielbereichs trägt die Werte (mit Freigabe auch die sensiblen).
  const text = (await bereichPdf(k, 'housing')) + (await bereichPdf(k, 'finance')) + (await bereichPdf(k, 'education'));
  for (const w of IM_PDF) assert.ok(text.includes(w), 'Bereichs-PDF: ' + w + ' fehlt');
  const ds = datensatz(k, 'housing') + datensatz(k, 'finance') + datensatz(k, 'education');
  for (const w of IM_PDF) assert.ok(ds.includes(w), 'Datensatz des Bereichs: ' + w + ' fehlt');
  const gesamt = await gesamtPdf(k);
  for (const w of IM_PDF) assert.ok(gesamt.includes(w), 'Gesamt-PDF: ' + w + ' fehlt');
  assert.equal(d.sensibelFelder.education.netMonthlyIncome, true, 'die Sensibel-Marke des Einkommens zieht mit (nach dem Öffnen)');

  // Zurückspeichern und wieder öffnen: der Stand bleibt, assets entsteht nicht neu.
  const zweiter = await oeffnen(await k.V.depotSerialisieren());
  zielwerteHalten(zweiter.V.getData(), 'nach Speichern und Wiederöffnen');
  assert.equal(zweiter.V.getData().sensibelFelder.housing.housingCostsTotal, true, 'die Sensibel-Marke bleibt');
  assert.equal(zweiter.V.getData().sensibelFelder.education.netMonthlyIncome, true, 'die Sensibel-Marke des Einkommens bleibt (nach dem Wiederöffnen)');
});

test('[Z04·alte Datei] zwei Einkommen: das Ziel bleibt, das eigene Netto-Einkommen steht in Finanzen, angezeigt, im PDF und nach dem Speichern', async () => {
  const k = await oeffnen(await alteDatei({ education: { netMonthlyIncome: '2400,00' } }));
  const d = k.V.getData();
  assert.equal(d.sektoren.education.netMonthlyIncome, '2400,00', 'das Ziel bleibt');
  assert.equal(d.sektoren.finance.formerNetMonthlyIncome, '2310,00', 'der alte Wert steht an der Ausweichstelle');
  zielwerteHalten(d, 'nach dem Öffnen', true);
  k.V.renderSektor('finance');
  const html = String(k.document.getElementById('content').innerHTML);
  assert.ok(html.includes('data-feld="formerNetMonthlyIncome"') && html.includes('2310,00'), 'Anzeige Finanzen: das frühere Netto-Einkommen fehlt');
  assert.ok((await bereichPdf(k, 'finance')).includes('2310,00'), 'Bereichs-PDF Finanzen: das frühere Netto-Einkommen fehlt');
  assert.ok(datensatz(k, 'finance').includes('2310,00'), 'Datensatz Finanzen: das frühere Netto-Einkommen fehlt');
  assert.ok((await gesamtPdf(k)).includes('2310,00'), 'Gesamt-PDF: das frühere Netto-Einkommen fehlt');
  assert.equal(d.sensibelFelder.finance.formerNetMonthlyIncome, true, 'die Sensibel-Marke zieht an die Ausweichstelle (nach dem Öffnen)');
  const zweiter = await oeffnen(await k.V.depotSerialisieren());
  assert.equal(zweiter.V.getData().sektoren.finance.formerNetMonthlyIncome, '2310,00', 'nach Speichern und Wiederöffnen');
  assert.equal(zweiter.V.getData().sektoren.education.netMonthlyIncome, '2400,00');
  assert.equal(zweiter.V.getData().sensibelFelder.finance.formerNetMonthlyIncome, true, 'die Sensibel-Marke bleibt (nach dem Wiederöffnen)');
});

test('[Z04·alte Datei·Rot-Beweis] eine Kernkopie ohne die Umzugszeile des Netto-Einkommens verliert es am Zielort', async () => {
  // Die Umzugszeile steht seit 16.12.2026 im Umzugsmodul des Rezepts: die Kopie ist das gebackene Produkt mit einem Modul ohne sie.
  const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
  const { FELD_UMZUEGE_PFAD } = require('../tools/lib/vier-produkte.js');
  const { AB_WERK_REGIONEN, _regionNutzlastSetzen } = require('../tools/lib/produkt-text-erzeugen.js');
  const modul = JSON.parse(fs.readFileSync(vorlageAufloesen(path.join(__dirname, '..'), FELD_UMZUEGE_PFAD), 'utf8'));
  const ohne = modul.umzuege.filter((u) => u.von !== 'assets.yourOwnIncomeNetMonthly');
  assert.equal(modul.umzuege.length - ohne.length, 1, 'Vorbedingung: die Umzugszeile steht im Umzugsmodul');
  const gebacken = require('./produkt-test-backen.js').testProduktText(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), { slug: 'privat-de' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z04-rundweg-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, _regionNutzlastSetzen(gebacken, AB_WERK_REGIONEN.find((r) => r.modulTyp === 'feldUmzuege'), [Object.assign({}, modul, { umzuege: ohne })], 'vivodepot.html'));
    const umschlag = await alteDatei();
    const heute = await oeffnen(umschlag);
    assert.equal(heute.V.getData().sektoren.education.netMonthlyIncome, '2310,00', 'Gegenprobe: der Kern zieht das Einkommen');
    const k = await oeffnen(umschlag, { htmlPfad: kopie });
    assert.notEqual((k.V.getData().sektoren.education || {}).netMonthlyIncome, '2310,00', 'ohne die Zeile steht das Einkommen nicht am Zielort');
    assert.throws(() => zielwerteHalten(k.V.getData(), 'Kern-Kopie'), 'die Probe wird mit der Kernkopie rot');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
