'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   BEREICH-ID-PROTOTYPNAME · SITUATION-ID-PROTOTYPNAME (HOCH, Selbst-Einlass, 05.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Eine Kennung aus einem eingelassenen Modul darf keinen Namen aus
   `Object.prototype` tragen. Die Formprüfungen der Register liessen
   `constructor` (Bereich, Situation) und beim Bereich auch `toString`,
   `valueOf`, `hasOwnProperty` … durch. Ein Schreibweg der Form
   `if (!data.sektoren[id]) data.sektoren[id] = {}` findet dann ein GEERBTES
   Objekt vor und schreibt in die eingebaute Funktion statt in das Depot.
   `__proto__` fällt schon an der Form (führender Unterstrich) und steht hier
   als Gegenprobe.

   Riegel je Kennungsform, nicht je Fundstelle: geprüft wird an der
   Modulprüfung des Registers, nicht an einzelnen Lesern.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

function kern() { return ladeKern().V; }

const PROTOTYP_NAMEN_BEREICH = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf',
  'propertyIsEnumerable', 'toLocaleString'];
const PROTOTYP_NAMEN_SITUATION = ['constructor'];

function bereichsModul(id) {
  return { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', sprache: 'de',
    bereiche: { [id]: { label: 'Probe-Rubrik' } } };
}
function situationsModul(id) {
  return { modulTyp: 'situation', moduleVersion: 1, herkunft: 'probe', sprache: 'de',
    situationen: { [id]: { titel: 'Probe-Situation' } } };
}
const angenommeneBereiche = (g) => Array.from((g && g.bereiche) || [], (b) => b && b.id);
function wizardsModul(id) {
  return { modulTyp: 'wizard', moduleVersion: 1, herkunft: 'probe', sprache: 'de',
    wizards: { [id]: { titel: 'Sonde', ziel: { sektor: 'identity' },
      schritte: [{ feld: { id: 'x_sonde', typ: 'text' }, frage: 'Sonde?' }], abschluss: {} } } };
}
const angenommeneSituationen = (g) => Array.from((g && g.situationen) || [], (s) => s && s.id);
const angenommeneWizards = (g) => Array.from((g && g.wizards) || [], (w) => w && w.id);

test('[Prototypname·Gegenprobe] eine gewöhnliche Kennung kommt durch (Bereich und Situation)', () => {
  const V = kern();
  const gb = V.bereichsModulPruefen(bereichsModul('zzprobe'));
  assert.equal(gb.gueltig, true, 'Bereichsmodul abgewiesen: ' + gb.grund);
  assert.deepEqual(angenommeneBereiche(gb), ['zzprobe']);
  const gs = V.situationsModulPruefen(situationsModul('zz-probe'));
  assert.equal(gs.gueltig, true, 'Situationsmodul abgewiesen: ' + gs.grund);
  assert.deepEqual(angenommeneSituationen(gs), ['zz-probe']);
  const gw = V.wizardsModulPruefen(wizardsModul('zz-sonde-wiz'));
  assert.equal(gw.gueltig, true, 'Wizardmodul abgewiesen: ' + gw.grund);
  assert.deepEqual(angenommeneWizards(gw), ['zz-sonde-wiz']);
});

test('[Prototypname·Gegenprobe] __proto__ fällt schon an der Form', () => {
  const V = kern();
  const m = { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', sprache: 'de', bereiche: {} };
  Object.defineProperty(m.bereiche, '__proto__', { value: { label: 'Probe-Rubrik' }, enumerable: true });
  assert.deepEqual(angenommeneBereiche(V.bereichsModulPruefen(m)), []);
});

for (const id of PROTOTYP_NAMEN_BEREICH) {
  test('[BEREICH-ID-PROTOTYPNAME] Bereichskennung „' + id + '" wird abgewiesen', () => {
    const g = kern().bereichsModulPruefen(bereichsModul(id));
    assert.deepEqual(angenommeneBereiche(g), [], 'angenommen: ' + id);
    assert.ok((g.verworfene || []).some((v) => v && v.id === id), 'nicht benannt verworfen: ' + id);
  });
}

for (const id of PROTOTYP_NAMEN_SITUATION) {
  test('[SITUATION-ID-PROTOTYPNAME] Situationskennung „' + id + '" wird abgewiesen', () => {
    const g = kern().situationsModulPruefen(situationsModul(id));
    assert.deepEqual(angenommeneSituationen(g), [], 'angenommen: ' + id);
    assert.ok((g.verworfene || []).some((v) => v && v.id === id), 'nicht benannt verworfen: ' + id);
  });
}

/* Die Wizard-Kennung hat dieselbe Form wie die Situation; derselbe Riegel gilt dort (eine Form, ein Riegel). */
test('[Prototypname·Wizard] Wizardkennung „constructor" wird abgewiesen', () => {
  const g = kern().wizardsModulPruefen(wizardsModul('constructor'));
  assert.deepEqual(angenommeneWizards(g), [], 'angenommen: constructor');
  assert.ok((g.verworfene || []).some((v) => v && v.id === 'constructor'), 'nicht benannt verworfen');
});

/* Rot-Beweis: das blosse Muster jeder Form laesst die Prototyp-Namen durch; erst der Riegel weist sie ab.
   Faellt der Riegel weg, werden die Proben oben rot (auf dem Stand vor dem Riegel gemessen: 8 rot). */
test('[Prototypname·Rot-Beweis] das Muster allein nimmt die Namen an, die Form mit Riegel nicht', () => {
  const V = kern();
  for (const [form, namen] of [[V._BEREICH_ID_FORM, PROTOTYP_NAMEN_BEREICH],
    [V._SITUATION_ID_FORM, PROTOTYP_NAMEN_SITUATION], [V._WIZARD_ID_FORM, PROTOTYP_NAMEN_SITUATION]]) {
    assert.ok(form && Object.prototype.toString.call(form.muster) === '[object RegExp]', 'Form ohne Muster');
    for (const id of namen) {
      assert.equal(form.muster.test(id), true, 'Muster weist ' + id + ' schon ab, der Rot-Beweis traegt nicht');
      assert.equal(form.test(id), false, 'Riegel laesst ' + id + ' durch');
    }
  }
});

/* Lese-App (Gegenlesung 05.12.2026): ihre Formen `_BEREICH_ID_FORM_LESEN` und `_SITUATION_ID_FORM_LESEN` tragen denselben
   Riegel, damit Kern und Lese-App eine Datei gleich einlassen. */
test('[Prototypname·Lese-App] Bereich und Situation mit Prototyp-Namen werden abgewiesen, gewöhnliche Kennungen nicht', () => {
  const { ladeLesen } = require('./load-lesen.js');
  const L = ladeLesen().V;
  const gut = L.bereichsModulPruefenLesen(bereichsModul('zzprobe'));
  assert.deepEqual(angenommeneBereiche(gut), ['zzprobe'], 'Gegenprobe Bereich: ' + gut.grund);
  for (const id of PROTOTYP_NAMEN_BEREICH) {
    assert.deepEqual(angenommeneBereiche(L.bereichsModulPruefenLesen(bereichsModul(id))), [], 'Lese-App nimmt Bereich ' + id + ' an');
  }
  assert.ok(L._situationAusModulLesen('zz-probe', { titel: 'Probe-Situation' }, true, 'probe').situation, 'Gegenprobe Situation');
  for (const id of PROTOTYP_NAMEN_SITUATION) {
    assert.equal(L._situationAusModulLesen(id, { titel: 'Probe-Situation' }, true, 'probe').grund, 'id', 'Lese-App nimmt Situation ' + id + ' an');
  }
  for (const form of [L._BEREICH_ID_FORM_LESEN, L._SITUATION_ID_FORM_LESEN]) {
    assert.equal(form.muster.test('constructor'), true, 'Rot-Beweis trägt nicht');
    assert.equal(form.test('constructor'), false, 'Riegel der Lese-App fehlt');
  }
});
