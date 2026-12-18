'use strict';
/* ═════════════════════════════════════════════════════════════════
   Ablauf des Freigabe-Links am Übergabe-Eintrag (13.12.2026).
   ─────────────────────────────────────────────────────────────────
   Der Freigabe-Link (SMART Health Link) trägt seinen Ablauf `exp` (Unix-Sekunden). Beim Ablegen des Lösch-Codes steht
   er jetzt am Eintrag (`ablage.exp`), ohne Schemastufe. Am Eintrag steht „gültig bis …“ oder „abgelaufen am …“,
   gerechnet gegen die Uhr des Geräts, ohne Netz. Alt-Einträge ohne `exp` zeigen nichts.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'freigabe-ablauf-pw-2026';
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const b64u = (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const L = b64u(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 0xff));
const EXP = 1900000000;   // 17.03.2030

async function bereit() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  return V;
}

test('[Ablauf·Ablage] exp steht am Eintrag und wird gelesen; ein kaputtes exp fällt weg, der Lösch-Code bleibt', async () => {
  const V = await bereit();
  const kn = V.uebergabeAblageVermerken({ host: 'share.example', loesch: L, umfang: 'Befund', weg: 'shl', exp: EXP });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === kn);
  assert.equal(e.ablage.exp, EXP);
  assert.equal(V.uebergabeAblageLesen(e).exp, EXP);
  for (const kaputt of ['1900000000', -5, 1.5, NaN]) {
    const a = V.uebergabeAblageLesen({ ablage: { host: 'share.example', loesch: L, exp: kaputt } });
    assert.ok(a, 'die Ablage bleibt lesbar: ' + kaputt);
    assert.equal(a.exp, undefined, 'kein exp: ' + kaputt);
  }
  const ohne = V.uebergabeAblageVermerken({ host: 'share.example', loesch: L, umfang: 'Befund', weg: 'shl' });
  assert.equal('exp' in V.getData().uebergabeProtokoll.find((x) => x.kennung === ohne).ablage, false, 'ohne exp kein Feld');
});

test('[Ablauf·Anzeige] vor dem Ablauf „gültig bis“, danach „abgelaufen am“, ohne exp nichts; Rot-Beweis', async () => {
  const V = await bereit();
  const kn = V.uebergabeAblageVermerken({ host: 'share.example', loesch: L, umfang: 'Befund', weg: 'shl', exp: EXP });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === kn);
  const vorher = V.uebergabeFreigabeAblaufText(e, (EXP - 3600) * 1000);
  const nachher = V.uebergabeFreigabeAblaufText(e, (EXP + 3600) * 1000);
  const kopf = (s) => String(s).split('{datum}')[0];
  assert.ok(vorher.startsWith(kopf(V.STRINGS.uebergabeFreigabeGueltigBis)), vorher);
  assert.ok(nachher.startsWith(kopf(V.STRINGS.uebergabeFreigabeAbgelaufen)), nachher);
  assert.ok(vorher.includes('2030') && nachher.includes('2030'), 'mit dem Datum');
  assert.notEqual(vorher, nachher, 'Rot-Beweis: die Uhr entscheidet');
  assert.equal(V.uebergabeFreigabeAblaufText({ kennung: 'alt', ablage: { host: 'share.example', loesch: L } }, Date.now()), '');
  assert.equal(V.uebergabeFreigabeAblaufText({ kennung: 'ohne' }, Date.now()), '');
  assert.ok(V.uebergabeEintragBlattHTML(e).includes(V.uebergabeFreigabeAblaufText(e, Date.now())), 'im Blatt am Eintrag');
});

test('[Ablauf·Dialog] der Link-Dialog gibt den Ablauf des Links an die Ablage weiter', () => {
  assert.match(KERN, /o\.loeschCodeAblegen\(link\.host, link\.loesch, teile\.exp\)/);
  assert.equal((KERN.match(/loeschCodeAblegen: \(host, loesch, exp\) => uebergabeAblageVermerken\(\{[^}]*\bexp\b/g) || []).length, 2,
    'beide Aufrufer reichen exp durch');
});
