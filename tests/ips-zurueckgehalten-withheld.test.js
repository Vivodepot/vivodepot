'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Zurückgehalten ist nicht „keine Informationen“ (Befund IPS-ZURUECKGEHALTEN-ALS-NOTASKED, HOCH, 11.11.2026)
   ───────────────────────────────────────────────────────────────────────────
   Ohne Freigabe der sensiblen Felder setzte der IPS-Export für Allergien, Medikation und Diagnosen `emptyReason` notasked und
   den Satz „Zu Allergien der Person liegen keine Informationen vor“ — auch wenn die Person Angaben hat. Eine Ärztin liest das als
   Aussage über die Person. Richtig ist `withheld` (list-empty-reason „Information Withheld“), ohne diesen Satz.
   - [Withheld·Bündel]  nicht freigegeben → withheld, die Narrative ist die Überschrift, kein Leer-Satz;
   - [Withheld·PDF]     der Abschnitt fehlt im PDF-Modell;
   - [Withheld·Wirklich keine] leer → notasked mit Leer-Satz, mit und ohne Freigabe (dann stimmt der Satz);
   - [Withheld·Klasse]  jede emptyReason im Kern kommt aus `_ipsLeerGrund`, das zurückgehalten und wirklich keine unterscheidet;
                        der Code „notasked“ steht nur dort;
   - [Withheld·Rot-Beweis] mit der Sektion-Stelle von vorher (zurückgehalten → notasked) wird [Withheld·Bündel] rot.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const HTML = path.join(__dirname, '..', 'vivodepot.html');
const SEK = { '48765-2': 'allergiesMedicationFoodOther', '10160-0': 'medicationOngoing', '11450-4': 'chronicConditionsDiagnoses' };
/* Die Leer-Sätze kommen aus dem Begleittext des IPS, über dieselben Kennungen wie im Kern, nicht als Literal: im öffentlichen Zuschnitt stehen dort
   erfundene Sätze. */
const SATZ_DE = ladeMitAusgabe({ zusatzBindungen: ['AB_WERK_IPS_BEGLEITTEXT'] }).V.__zusatz.AB_WERK_IPS_BEGLEITTEXT.sprachen.de.texte;
const LEER_KENNUNG = { '48765-2': 'leerAllergien', '10160-0': 'leerMedikamente', '11450-4': 'leerDiagnosen' };
const LEER_SATZ = (code) => SATZ_DE[LEER_KENNUNG[code]];
const EINTRAG = {
  allergiesMedicationFoodOther: [{ text: 'Penicillin' }],
  medicationOngoing: [{ text: 'Ramipril 5 mg' }],
  chronicConditionsDiagnoses: [{ text: 'Asthma bronchiale' }],
};

async function depot(opts, fuellen) {
  const k = ladeMitAusgabe(opts);
  const V = k.V;
  await V.depotAnlegen('withheld-probe-pw');
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  if (fuellen) for (const [feld, eintraege] of Object.entries(EINTRAG)) for (const e of eintraege) V.listenEintragHinzufuegen('health', feld, e);
  return V;
}
const sektion = (b, code) => b.entry[0].resource.section.find((s) => s.code.coding[0].code === code);
const klartext = (s) => String((s && s.text && s.text.div) || '').replace(/<[^>]*>/g, ' ');

function pruefeWithheld(V) {
  const ohne = V.fhirIpsBundle(null, { sensibel: false, sprache: 'de' });
  const mit = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  for (const code of Object.keys(SEK)) {
    assert.ok(sektion(mit, code).entry, 'Vorbedingung: freigegeben hat ' + code + ' Einträge');
    const s = sektion(ohne, code);
    assert.ok(!s.entry, code + ': nicht freigegeben ohne Einträge');
    assert.equal(s.emptyReason && s.emptyReason.coding[0].code, 'withheld', code + ': zurückgehalten heißt withheld, nicht notasked');
    assert.ok(!klartext(s).includes(LEER_SATZ(code)) && !String(s.emptyReason.text || '').includes(LEER_SATZ(code)),
      code + ': kein Leer-Satz („liegen keine Informationen vor“) für eine zurückgehaltene Angabe');
  }
  return ohne;
}

test('[Withheld·Bündel] nicht freigegebene Gesundheitsangaben stehen als withheld da, ohne Leer-Satz', async () => {
  pruefeWithheld(await depot(undefined, true));
});

test('[Withheld·PDF] ein zurückgehaltener Abschnitt fehlt im PDF', async () => {
  const V = await depot(undefined, true);
  const ohne = pruefeWithheld(V);
  const modell = JSON.stringify(V.ipsPdfModell(ohne));
  for (const code of Object.keys(SEK)) assert.ok(!modell.includes(JSON.stringify(LEER_SATZ(code)).slice(1, -1)), code + ': der Leer-Satz steht nicht im PDF-Modell');
  for (const code of Object.keys(SEK)) {
    const titel = klartext(sektion(ohne, code)).trim();
    assert.ok(titel && !modell.includes(titel), code + ': Überschrift „' + titel + '“ steht nicht im PDF');
  }
});

test('[Withheld·Wirklich keine] ein leeres Feld bleibt notasked mit Leer-Satz, mit und ohne Freigabe', async () => {
  const V = await depot(undefined, false);
  for (const sensibel of [true, false]) {
    const b = V.fhirIpsBundle(null, { sensibel, sprache: 'de' });
    for (const code of Object.keys(SEK)) {
      const s = sektion(b, code);
      assert.equal(s.emptyReason.coding[0].code, 'notasked', code + ' (sensibel ' + sensibel + ')');
      assert.equal(String(s.emptyReason.text), LEER_SATZ(code), code + ': der Leer-Satz bleibt, wo wirklich nichts eingetragen ist');
    }
  }
});

test('[Withheld·Klasse] jede emptyReason im Kern kommt aus _ipsLeerGrund, „notasked“ steht nur dort', () => {
  const src = fs.readFileSync(HTML, 'utf8');
  const start = src.indexOf('function _ipsLeerGrund(');
  assert.ok(start > 0, '_ipsLeerGrund fehlt');
  const ende = src.indexOf('\n}\n', start);
  const helfer = src.slice(start, ende);
  const ausserhalb = src.slice(0, start) + src.slice(ende);
  assert.match(helfer, /'withheld'/, 'der Helfer kennt zurückgehalten');
  assert.match(helfer, /'notasked'/, 'der Helfer kennt wirklich keine');
  assert.doesNotMatch(ausserhalb, /code: 'notasked'|code: "notasked"/, '„notasked“ als Code nur im Helfer');
  const zuweisungen = ausserhalb.split('\n').filter((z) => /\.emptyReason\s*=[^=]|\bemptyReason:\s*[{_]/.test(z) && !/^(\/\/|\*|\/\*)/.test(z.trim()));
  const ohneHelfer = zuweisungen.filter((z) => !/_ipsLeerGrund\(/.test(z));
  assert.deepEqual(ohneHelfer, [], 'emptyReason ohne _ipsLeerGrund');
  assert.ok(zuweisungen.length >= 1, 'Kontrolle: die Zuweisung wird gefunden');
});

test('[Withheld·Rot-Beweis] mit „zurückgehalten → notasked“ wird [Withheld·Bündel] rot', async () => {
  const original = fs.readFileSync(HTML, 'utf8');
  const anker = 'function _ipsLeerGrund(zurueckgehalten, leerText, anzeigeNichtGefragt) {\n';
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: der Anker steht genau einmal');
  const tmp = path.join(os.tmpdir(), 'withheld-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, original.replace(anker, anker + '  zurueckgehalten = false;   // GEPFLANZT: alter Weg\n'));
  let V;
  try { V = await depot({ htmlPfad: tmp, backen: true }, true); } finally { fs.rmSync(tmp, { force: true }); }
  assert.throws(() => pruefeWithheld(V), /withheld|Leer-Satz/, 'mit dem alten Weg wäre die Probe rot');
});
