'use strict';
/* KOPF-WARNUNG-LANGE-SAETZE (Teil B, Entscheid 20.11.2026): in den Warnzuständen „Fehlgeschlagen“, „Unbestätigt“ und „Speicher voll“
   steht im Kopf ein Kurztitel; der volle Satz bleibt im zugänglichen Namen der Pille, im Hinweistext und im Blatt. Statisch gelesen.
   Vierter Zustand (Entscheid 02.12.2026): „Noch nicht als Datei gesichert“ heißt im Kopf „Nicht gesichert“, aber nur, wenn es noch nie eine
   Sicherung gab (der volle Titel ist genau saveStatusKeineDatei); nach einer früheren Sicherung oder bei fehlendem Code wäre der Kurztitel falsch.
   Rot-Beweis: am Kanon steht im Kopf noch der volle Satz, die Kurztitel fehlen; die Probe schlägt an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(wurzel, 'vivodepot.html'), 'utf8');
const i0 = html.indexOf('function renderSaveStatus()');
const rumpf = html.slice(i0, html.indexOf('\n}\n', i0));
const KURZ = ['saveStatusFehlgeschlagenKurz', 'saveStatusUnbestaetigtKurz', 'saveStatusQuotaKurz', 'saveStatusKeineDateiKurz'];
const VOLL = { saveStatusFehlgeschlagenKurz: 'saveStatusFehlgeschlagen', saveStatusUnbestaetigtKurz: 'saveStatusUnbestaetigt', saveStatusQuotaKurz: 'saveStatusQuotaFehlgeschlagen', saveStatusKeineDateiKurz: 'saveStatusKeineDatei' };

test('KWK-1: die Kurztitel stehen in allen vier Sprachmodulen, knapp und kürzer als der volle Satz', () => {
  // Die zwei gemeinsamen Sprachmodule immer; die Pro-Sprachmodule, wo sie im Stand liegen (im öffentlichen Stand fehlen sie).
  const pro = ['textsatz-de-pro-modul', 'textsatz-en-pro-modul'].filter((f) => fs.existsSync(path.join(wurzel, 'tools', f + '.json')));
  for (const f of ['textsatz-de-modul', 'textsatz-en-modul', ...pro]) {
    const t = JSON.parse(fs.readFileSync(path.join(wurzel, 'tools', f + '.json'), 'utf8')).texte;
    for (const k of KURZ) {
      const kurz = t['strings:' + k + '.text'], voll = t['strings:' + VOLL[k] + '.text'];
      assert.ok(typeof kurz === 'string' && kurz.length > 0, f + ': ' + k + ' fehlt');
      assert.ok(kurz.split(/\s+/).length <= 2, f + ': ' + k + ' hat mehr als zwei Wörter');
      assert.ok(kurz.length < voll.length, f + ': ' + k + ' ist nicht kürzer als der volle Satz');
    }
  }
});

test('KWK-2: der sichtbare Kopftext ist in den vier Zuständen der Kurztitel', () => {
  assert.ok(i0 > 0 && rumpf.length > 500, 'renderSaveStatus nicht gefunden');
  for (const k of KURZ) assert.ok(rumpf.includes('STRINGS.' + k), 'renderSaveStatus liest ' + k + ' nicht');
  assert.match(rumpf, /txt\.textContent\s*=\s*kurzText\s*\|\|\s*text\b/, 'sichtbarer Text ist nicht der Kurztitel');
  // Der Kurztitel nur, wenn er zutrifft: noch nie gesichert, nicht ohne Code.
  assert.match(rumpf, /m\.zustand === 'keine-datei' && !m\.ohneCode && text === STRINGS\.saveStatusKeineDatei\) \? STRINGS\.saveStatusKeineDateiKurz/,
    'der Kurztitel gilt nur für „noch nie als Datei gesichert“');
});

test('KWK-3: der volle Satz bleibt im zugänglichen Namen, im Hinweistext und im Blatt', () => {
  assert.match(rumpf, /el\.setAttribute\('aria-label',\s*m\.knopfAktiv \? \(text \+/, 'aria-label trägt den vollen Satz nicht');
  assert.match(rumpf, /if \(kurzText\) \{ el\.title = text;/, 'Hinweistext trägt den vollen Satz nicht');
  assert.match(rumpf, /speicherWarnBlattOeffnen\(knopf, text,/, 'Blatt bekommt nicht den vollen Satz');
});
