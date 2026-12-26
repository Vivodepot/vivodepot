'use strict';
/* Befund SHL-ABLAGE-URL-UNGEPRUEFT (MITTEL, 07.10.2026). Die Ablage-Adresse im shlink:/ wurde beim Erzeugen nur auf „nicht leer,
   höchstens 128 Zeichen“ geprüft, beim Lesen (Abholseite) nur auf das Präfix https://. Durch gingen http:, javascript:, data:,
   Zugangsdaten (user:pw@), Leer- und Steuerzeichen; die Halterin sah den Host nicht, bevor der Link entstand.
   Jetzt entscheidet EINE Datei (transfers/link-address.js), eingesetzt in Kern, Studio und share/empfangen.js, über new URL() und gegen
   die Originaleingabe. Gehalten wird:
     · Quelle: alle drei tragen dieselbe Datei und entscheiden über dieselbe Liste gleich; ohne die Datei gilt jede Adresse als falsch;
     · jede böse Form fällt, jede gute geht durch — beim Erzeugen (shlUriBauen) und beim Lesen (Block der Abholseite);
     · die Abholseite benutzt den Block für die url im Link und für die location im Manifest (keine Präfix-Regex mehr);
     · der Host steht sichtbar da, bevor der Link entsteht; ein fremder Host bekommt einen Hinweis.
   Rot-Beweis: je Form gegen die alte Prüfung (nur Länge bzw. nur Präfix), die sie durchließ. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { fertigerOrdner } = require('../tools/lib/seiten-fertigen.js');

const WURZEL = path.join(__dirname, '..');
const PRUEFUNG = 'transfers/link-address.js';
/* Der Platz der Datei samt Anschluss, wie ihn der Kern und die Abholseite tragen. */
const eingesetzt = (text) => { const m = /\/\* SOURCE-FILE:BEGIN transfers\/link-address\.js[^\n]*\n([\s\S]*?)\nconst LINK_ADDRESS = /.exec(text); return m && m[1]; };
const fertig = {
  'vivodepot.html': () => mitBibliothekenLesen(path.join(WURZEL, 'vivodepot.html')),
  'vivodepot-studio.html': () => mitBibliothekenLesen(path.join(WURZEL, 'vivodepot-studio.html')),
  'share/empfangen.js': () => fs.readFileSync(path.join(fertigerOrdner(), 'empfangen.js'), 'utf8'),
};
function pruefer(datei) {
  const kontext = { URL };
  vm.runInNewContext(eingesetzt(fertig[datei]()) + '\nthis.f = source_link_address().connect({ Url: URL, textFromBase64url: null, depositAddress: null }).check;', kontext);
  return kontext.f;
}

const GUT = [
  'https://share.vivodepot.de/f/abc123',
  'https://share.vivodepot.de',
  'https://pod.example.org/vivodepot/datei.jwe?x=1',
  'HTTPS://Share.Vivodepot.de/f/abc',
];
const BOESE = {
  'kein-https': ['http://share.vivodepot.de/f/abc', 'javascript:alert(1)', 'data:text/plain,abc', 'ftp://x.example/a'],
  zugangsdaten: ['https://user:pw@x.example/a', 'https://user@x.example/a'],
  zeichen: ['https://x.example/a b', 'https://x.example/a\tb', 'https://x.example/a\u0000', 'https://x.example/a%0ab',
    'https://x.example/a b', 'https://x.example/a b', 'https://x.example\\@evil.example/a', 'https://x.example/a%20b'],
  laenge: ['https://x.example/' + 'y'.repeat(200)],
  leer: [''],
};
const ALLE = [...GUT, ...Object.values(BOESE).flat()];

test('[SHL-Adresse·Quelle] Kern, Studio und Abholseite tragen dieselbe Datei transfers/link-address.js, und alle entscheiden gleich', () => {
  const quelle = fs.readFileSync(path.join(WURZEL, PRUEFUNG), 'utf8').trimEnd();
  for (const datei of Object.keys(fertig)) {
    assert.equal(eingesetzt(fertig[datei]()), quelle, datei);
    const f = pruefer(datei); const kern = pruefer('vivodepot.html');
    for (const u of ALLE) assert.deepEqual({ ...f(u) }, { ...kern(u) }, datei + ' ' + JSON.stringify(u));
    // Keine zweite Fassung daneben: die Gründe der Prüfung nennt nur die Quelldatei.
    for (const grund of ["grund: 'kein-https'", "grund: 'zugangsdaten'"]) {
      assert.ok(quelle.includes(grund), grund);
      assert.equal(fs.readFileSync(path.join(WURZEL, datei), 'utf8').includes(grund), false, datei + ': eine eigene Prüfung, ' + grund);
    }
  }
});

test('[SHL-Adresse·ohne Datei] fehlt die Datei, gilt jede Adresse als falsch: im Kern und auf der Abholseite', () => {
  const kern = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  const zeile = (text, anfang) => text.slice(text.indexOf(anfang), text.indexOf('\n}\n', text.indexOf(anfang)) + 3);
  const k = {}; vm.runInNewContext("const _LINK_ADDRESS = Object.freeze({});\n" + kern.split('\n').filter((z) => /^function link(?:AddressCheck|ReturnRead|OneTime|EraseCodeValid)\(/.test(z)).join('\n')
    + '\nthis.f = [linkAddressCheck, linkReturnRead, linkOneTime, linkEraseCodeValid];', k);
  assert.deepEqual([k.f[0](GUT[0]).ok, k.f[1](GUT[0]).ok, k.f[2](GUT[0]), k.f[3]('A'.repeat(43))], [false, false, 'nein', false]);
  const seite = fs.readFileSync(path.join(WURZEL, 'share', 'empfangen.js'), 'utf8');
  const s = {}; vm.runInNewContext('const LINK_ADDRESS_FUNCTIONS = null;\n' + zeile(seite, 'function linkAddressCheck(') + '\nthis.f = linkAddressCheck;', s);
  assert.equal(s.f(GUT[0]).ok, false);
});

test('[SHL-Adresse] gute Adressen gehen durch, mit Host; jede böse Form fällt mit ihrem Grund', () => {
  const f = pruefer('vivodepot.html');
  for (const u of GUT) assert.equal(f(u).ok, true, u);
  assert.equal(f('HTTPS://Share.Vivodepot.de/f/abc').host, 'share.vivodepot.de');
  for (const [grund, liste] of Object.entries(BOESE)) {
    for (const u of liste) {
      const r = f(u);
      assert.equal(r.ok, false, JSON.stringify(u));
      if (grund !== 'zeichen') assert.equal(r.grund, grund, JSON.stringify(u));
    }
  }
  assert.equal(f('https://x.example/' + 'y'.repeat(200), { ohneLaenge: true }).ok, true, 'location im Manifest: ohne Längengrenze');
});

test('[SHL-Adresse·Rot] jede böse Form ging durch die alte Prüfung — Erzeugen: nur Länge, Lesen: nur Präfix', () => {
  const altErzeugen = (u) => typeof u === 'string' && !!u && u.length <= 128;
  const altLesen = (u) => /^https:\/\//i.test(u);
  for (const u of [...BOESE['kein-https'], ...BOESE.zugangsdaten, ...BOESE.zeichen]) assert.equal(altErzeugen(u), true, 'alt Erzeugen ließ durch: ' + JSON.stringify(u));
  for (const u of [...BOESE.zugangsdaten, ...BOESE.zeichen]) assert.equal(altLesen(u), true, 'alt Lesen ließ durch: ' + JSON.stringify(u));
});

test('[SHL-Adresse·Erzeugen] shlUriBauen wirft bei jeder bösen Form und baut den Link bei einer guten', () => {
  const { V } = ladeKern();
  const teile = { key: 'k'.repeat(43), label: 'Probe' };   // ohne weg: Flag U wie vor der Wahl der Wege
  for (const u of Object.values(BOESE).flat()) assert.throws(() => V.shlUriBauen(teile, u), /SHL:url-/, JSON.stringify(u));
  assert.ok(V.shlUriBauen(teile, 'https://share.vivodepot.de/f/abc').startsWith(V.SHL_URI_PRAEFIX));
});

test('[SHL-Adresse·Lesen] die Abholseite prüft url und location über den Block, keine Präfix-Regex mehr', () => {
  const seite = fertig['share/empfangen.js']();
  const ohneDatei = seite.replace(eingesetzt(seite), '');
  assert.match(ohneDatei, /textFromBase64url: b64uZuText, checkAddress: linkAddressCheck \}/, 'das Lesen des Links bekommt den Block');
  assert.match(ohneDatei, /function readOnPage\(roh\) \{[\s\S]{0,200}?checkAddress\(n\.url\)/);
  assert.match(ohneDatei, /linkAddressCheck\(eintrag\.address, \{ ohneLaenge: true \}\)/, 'die Adresse jeder Datei geht vor dem Abruf durch den Block');
  assert.doesNotMatch(ohneDatei, /\/\^https:\\\/\\\/\/i\.test/, 'die alte Präfix-Prüfung ist fort');
});

test('[SHL-Adresse·Oberfläche] der Host steht sichtbar da, bevor der Link entsteht; ein fremder Host bekommt einen Hinweis', () => {
  const { V } = ladeKern();
  const ziel = () => ({ textContent: 'alt', kinder: [], appendChild(x) { this.kinder.push(x); return x; } });
  let weiter = 0;
  const eigen = ziel();
  V._linkHostConfirm(eigen, 'share.vivodepot.de', () => { weiter++; });
  assert.equal(eigen.textContent, '', 'vorheriger Inhalt geleert');
  assert.ok(eigen.kinder[0].textContent.includes('share.vivodepot.de'), 'Host sichtbar');
  const knopf = eigen.kinder[eigen.kinder.length - 1];
  assert.equal(eigen.kinder.length, 2, 'eigene Ablage: Satz und Knopf, kein Hinweis');
  assert.equal(weiter, 0, 'kein Link ohne Bestätigung');
  knopf.onclick();
  assert.equal(weiter, 1, 'erst die Bestätigung baut den Link');
  const fremd = ziel();
  V._linkHostConfirm(fremd, 'evil.example', () => {});
  assert.equal(fremd.kinder.length, 3, 'fremder Host: Satz, Hinweis, Knopf');
  // Der Dialog ruft die Bestätigung vor shlUriBauen.
  const kern = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  // Seit „Freigabe zurücknehmen“ (02.11.2026) liest der Dialog den Rückgabe-Text der Ablage; die Adresse prüft darin weiter transfers/link-address.js.
  const i = kern.indexOf('const vorab = linkReturnRead(roh);');
  assert.ok(i > 0 && i < kern.indexOf("try { link = _calledFormat('keyedLink', 'build-from-return')(Object.assign({}, teile, { weg: _linkWayChosen(box) }), roh); }", i), 'Bestätigung vor dem Bauen');
});
