'use strict';
/* NAMENS-DIALOG NUR OHNE PICKER (02.12.2026): kein festes Warten auf #datei-name in den Reisen. Der Dialog erscheint nur ohne Datei-Picker;
   die Helfer fragen die Seite dieselbe Fähigkeit wie die App (hatDateiSpeichernPicker in vivodepot.html) und warten nur ohne Picker.
   1. Kein Spec und kein Helfer wartet mit fester kurzer Frist auf #datei-name (Rot-Beweis: die alte Zeile fiele auf).
   2. Der Helfer stellt wörtlich die Fähigkeitsfrage der App (Rot-Beweis: weicht die App ab, fällt die Probe). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.join(__dirname, '..');
const FRAGE = "'showSaveFilePicker' in window";
const FEST = /locator\('#datei-name'\)[\s\S]{0,120}?waitFor\(\{[^}]*timeout:\s*\d/;

function festeWarter(texte) { return texte.filter(([, t]) => FEST.test(t)).map(([d]) => d); }
function e2eTexte() {
  const ordner = path.join(WURZEL, 'tests', 'e2e');
  return fs.readdirSync(ordner).filter((d) => d.endsWith('.js')).map((d) => [d, fs.readFileSync(path.join(ordner, d), 'utf8')]);
}

test('[E2E·Dateiname] kein festes Warten auf #datei-name; Rot-Beweis mit der alten Zeile', () => {
  assert.deepStrictEqual(festeWarter(e2eTexte()), []);
  const alt = "  const dateiName = page.locator('#datei-name');\n  if (await dateiName.waitFor({ state: 'visible', timeout: 1500 }).then(() => true).catch(() => false)) {\n";
  assert.deepStrictEqual(festeWarter([['alt.js', alt]]), ['alt.js']);
});

test('[E2E·Dateiname] der Helfer fragt die Seite wie die App; Rot-Beweis: andere Frage der App', () => {
  const helfer = fs.readFileSync(path.join(WURZEL, 'tests', 'e2e', 'helpers.js'), 'utf8');
  const m = /async function dateiNamenDialogBestaetigen\(page\) \{[\s\S]*?\n\}/.exec(helfer);
  assert.ok(m, 'Helfer dateiNamenDialogBestaetigen');
  assert.ok(m[0].includes('page.evaluate(() => ' + FRAGE + ')'), 'gleiche Fähigkeitsfrage');
  assert.match(helfer, /async function depotAnlegen[\s\S]*?await dateiNamenDialogBestaetigen\(page\);/);
  const appFrage = (html) => /function hatDateiSpeichernPicker\(\) \{\n[^\n]*&& (.*?); \} catch/.exec(html);
  const app = appFrage(fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8'));
  assert.ok(app, 'hatDateiSpeichernPicker in vivodepot.html');
  assert.strictEqual(app[1], FRAGE);
  const anders = appFrage("function hatDateiSpeichernPicker() {\n  try { return typeof window !== 'undefined' && !!window && typeof window.showSaveFilePicker === 'function'; } catch (_) { return false; }");
  assert.notStrictEqual(anders[1], FRAGE);
});

/* 3. Ohne Picker ein Wettlauf (Entscheid 02.12.2026): auch ohne Picker kommt der Namens-Dialog nicht immer (intern gespeichert, oder der
   Name steht schon vom ersten Anlegen in derselben Seite). Der Zweig ohne Picker wartet darum auf #datei-name ODER auf das fertige Depot
   (Anker-Dialog zu, Status-Pille steht) und bestätigt nur im ersten Fall. Rot-Beweis: der Zweig, der nur auf #datei-name wartet. */
function wettlaufFunde(text) {
  const m = /async function dateiNamenDialogBestaetigen\(page\) \{[\s\S]*?\n\}/.exec(text);
  if (!m) return ['Helfer fehlt'];
  const f = m[0];
  const funde = [];
  if (!/waitForFunction\(/.test(f)) funde.push('kein Warten auf einen Seitenzustand');
  if (!f.includes("getElementById('datei-name')")) funde.push('Namens-Dialog nicht im Wettlauf');
  if (!f.includes("getElementById('id-vorname')") || !f.includes("getElementById('tb-save-status')")) funde.push('fertiges Depot nicht im Wettlauf');
  if (f.indexOf("getElementById('datei-name')") > f.indexOf("getElementById('tb-save-status')")) funde.push('Namens-Dialog wird nicht zuerst geprüft');
  if (!/if \(lage !== 'dialog'\) return false;/.test(f)) funde.push('bestätigt auch ohne Dialog');
  if (/locator\('#datei-name'\)\.waitFor/.test(f)) funde.push('wartet allein auf #datei-name');
  return funde;
}
test('[E2E·Dateiname] ohne Picker Wettlauf zwischen Namens-Dialog und fertigem Depot; Rot-Beweis: nur auf den Dialog warten', () => {
  const helfer = fs.readFileSync(path.join(WURZEL, 'tests', 'e2e', 'helpers.js'), 'utf8');
  assert.deepStrictEqual(wettlaufFunde(helfer), []);
  const alt = "async function dateiNamenDialogBestaetigen(page) {\n  const picker = await page.evaluate(() => " + FRAGE + ");\n  if (picker) return false;\n"
    + "  await page.locator('#datei-name').waitFor({ state: 'visible', timeout: ANLEGE_WEG_FRIST_MS });\n  await page.click('#m-ok');\n  return true;\n}\n";
  const funde = wettlaufFunde(alt);
  assert.ok(funde.includes('wartet allein auf #datei-name') && funde.includes('fertiges Depot nicht im Wettlauf'), funde.join(' | '));
});
