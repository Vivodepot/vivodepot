'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Kein neues Passwort aus nichts: Anlegen, Sub-Depot, Öffnen mit dem Code (07.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Befund: depotAnlegen(password), subDepotAnlegen(felder, subPasswort) und
   depotMitCodeLaden(umschlag, code, pwNeu) reichten das neue Passwort
   ungeprüft an pwNeuForm weiter. Ohne Passwort brach das mit einem rohen
   TypeError ab (kein Code, keine Ursache); ein leeres "" oder reiner
   Leerraum lief durch und leitete unter diesem Passwort ab. Eine Probe, die
   das Sub-Passwort im Feld-Objekt statt als zweites Argument übergab, zeigte
   die Lücke.
   Gehalten: _neuesPasswortPflicht weist an allen drei Stellen jedes Passwort
   ab, das kein Text ist oder nur aus Leerraum besteht, mit einem Code je
   Stelle, bevor etwas abgeleitet oder ausgepackt wird. Es entsteht weder
   Depot noch Sub-Depot noch Sitzung.
   ROT-BEWEIS: je Stelle dieselbe Prüfung an einer Kopie des Kerns, in der
   nur der Riegel dieser Stelle fehlt.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const PW = 'Anker-Pflicht-2026!';
const UNGUELTIG = [['fehlt', undefined], ['null', null], ['leer', ''], ['nur Leerraum', '   '], ['Zahl', 42]];
const riegel = (variable, code) => new RegExp("\\n  _neuesPasswortPflicht\\(" + variable + ", '" + code + "'\\);[^\\n]*", 'g');
const RIEGEL = {
  anlegen: riegel('password', 'depot-passwort-fehlt'),
  sub: riegel('subPasswort', 'subdepot-passwort-fehlt'),
  code: riegel('pwNeu', 'code-passwort-fehlt'),
};
const kopie = (u) => JSON.parse(JSON.stringify(u));

async function versuch(fn) {
  try { await fn(); return null; } catch (e) { return e; }
}
function zeile(name, fehler, code, entstanden) {
  const f = [];
  if (!fehler || fehler.code !== code) f.push(name + ': nicht mit ' + code + ' abgewiesen (' + (fehler ? String(fehler.message).slice(0, 60) : 'durchgelaufen') + ')');
  if (entstanden) f.push(name + ': trotzdem abgeleitet');
  return f;
}

// Je Stelle: eine Zeile je ungültigem Passwort, das nicht mit dem Code abgewiesen wird oder doch etwas entstehen lässt.
async function befundAnlegen(lade) {
  const f = [];
  for (const [name, pw] of UNGUELTIG) {
    const { V } = lade();
    const fehler = await versuch(() => V.depotAnlegen(pw));
    f.push(...zeile(name, fehler, 'depot-passwort-fehlt', !!V.getData()));
  }
  return f;
}
async function befundSub(lade) {
  const f = [];
  const { V } = lade();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  for (const [name, pw] of UNGUELTIG) {
    const vorher = (V.getData().verwalteteDepots || []).length;
    const fehler = await versuch(() => V.subDepotAnlegen({ bezeichnung: 'Kind', inhaberin: 'Kind', verwaltungsTyp: 'verwaltet' }, pw));
    f.push(...zeile(name, fehler, 'subdepot-passwort-fehlt', (V.getData().verwalteteDepots || []).length !== vorher));
  }
  return f;
}
async function dateiMitHuelle() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  const code = V.whcCodeErzeugen();
  await V.whcHuelleWickeln(PW, code.slice(0, V.WHC_STELLEN));
  return { datei: kopie(await V.depotSerialisieren()), code: V.whcCodeGruppiert(code) };
}
async function befundCode(lade, { datei, code }) {
  const f = [];
  for (const [name, pw] of UNGUELTIG) {
    const { V } = lade();
    const fehler = await versuch(() => V.depotMitCodeLaden(kopie(datei), code, pw));
    f.push(...zeile(name, fehler, 'code-passwort-fehlt', !!V.getData()));
  }
  return f;
}

test('[Passwort-Pflicht·Anlegen] ohne, leer, nur Leerraum oder kein Text: abgewiesen mit Code, kein Depot', async () => {
  assert.deepEqual(await befundAnlegen(() => ladeKern()), []);
});

test('[Passwort-Pflicht·Sub] ohne, leer, nur Leerraum oder kein Text: abgewiesen mit Code, kein Sub-Depot', async () => {
  assert.deepEqual(await befundSub(() => ladeKern()), []);
});

test('[Passwort-Pflicht·Code] ohne, leer, nur Leerraum oder kein Text: abgewiesen mit Code, keine Sitzung', async () => {
  assert.deepEqual(await befundCode(() => ladeKern(), await dateiMitHuelle()), []);
});

test('[Passwort-Pflicht] mit Passwort entstehen Depot, Sub-Depot und Sitzung aus dem Code weiter', async () => {
  const h = await dateiMitHuelle();
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Kind', inhaberin: 'Kind', verwaltungsTyp: 'verwaltet' }, 'Sub-Pflicht-2026!');
  assert.ok(e && e.depotUUID, 'Sub-Eintrag mit depotUUID');
  assert.equal(V.getData().verwalteteDepots.length, 1);
  const W = ladeKern().V;
  assert.ok(await W.depotMitCodeLaden(kopie(h.datei), h.code, 'Neu-Pflicht-2026!'), 'der Code öffnet mit neuem Passwort');
  assert.ok(W.getData());
});

// Die Klasse: jede Funktion im Kern, die ein neues Passwort über pwNeuForm ZUWEIST (nicht nur vergleicht), prüft es vorher —
// mit _neuesPasswortPflicht oder einem eigenen Typ-/Leer-Riegel. Ein neuer Ableitungsweg ohne Riegel fällt hier.
const ZUWEISUNG = /(^|[^=!<>])=\s*(\([^)]*\)\s*\?\s*)?pwNeuForm\(/;
const EIGENER_RIEGEL = /_neuesPasswortPflicht\(|typeof (\w+) !== 'string'|!(\w+) \|\| \2 !== String\(\2\)/;
function wegeOhneRiegel(quelle) {
  const z = quelle.split('\n');
  const f = [];
  z.forEach((zeile, i) => {
    if (!ZUWEISUNG.test(zeile) || /^\s*(\/\/|\*)/.test(zeile)) return;
    let k = i;
    while (k > 0 && !/^(async )?function \w+\(/.test(z[k])) k--;
    if (!EIGENER_RIEGEL.test(z.slice(k, i + 1).join('\n'))) f.push((z[k].match(/function (\w+)/) || [, '?'])[1] + ' (Z. ' + (i + 1) + ')');
  });
  return f;
}

test('[Passwort-Pflicht·Klasse] jeder Ableitungsweg über pwNeuForm prüft das neue Passwort vorher', () => {
  const quelle = fs.readFileSync(KERN, 'utf8');
  assert.ok(quelle.split('\n').filter((z) => ZUWEISUNG.test(z)).length >= 6, 'die Suche trifft die bekannten Ableitungswege');
  assert.deepEqual(wegeOhneRiegel(quelle), []);
});

test('[Passwort-Pflicht·Klasse·Rot-Beweis] ein Ableitungsweg ohne Riegel fällt, ein Vergleich nicht', () => {
  const quelle = 'async function neuerWeg(pw) {\n  const x = pwNeuForm(pw);\n}\nfunction vergleich(a, b) {\n  if (pwNeuForm(a) === pwNeuForm(b)) return;\n}\n';
  assert.deepEqual(wegeOhneRiegel(quelle), ['neuerWeg (Z. 2)']);
});

// Rot-Beweis: Kopie des Kerns ohne genau den einen Riegel, Produkt gebacken wie im Standardpfad.
async function ohneRiegel(stelle, fn) {
  const text = fs.readFileSync(KERN, 'utf8');
  assert.equal((text.match(RIEGEL[stelle]) || []).length, 1, 'der Riegel ' + stelle + ' steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-pflicht-' + stelle + '-'));
  try {
    const kern = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kern, text.replace(RIEGEL[stelle], ''));
    return await fn(() => ladeKern({ htmlPfad: kern, backen: true }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function erwartetRot(f) {
  assert.ok(f.some((z) => z.startsWith('leer: trotzdem abgeleitet')), f.join(' | '));
  assert.ok(f.some((z) => z.startsWith('fehlt: nicht mit ')), f.join(' | '));
}

test('[Passwort-Pflicht·Rot-Beweis] ohne den Riegel in depotAnlegen: "" legt ein Depot an, ein fehlendes bricht ohne Code ab', async () => {
  erwartetRot(await ohneRiegel('anlegen', befundAnlegen));
});

test('[Passwort-Pflicht·Rot-Beweis] ohne den Riegel in subDepotVersiegeln: "" versiegelt ein Sub-Depot, ein fehlendes bricht ohne Code ab', async () => {
  erwartetRot(await ohneRiegel('sub', befundSub));
});

test('[Passwort-Pflicht·Rot-Beweis] ohne den Riegel in depotMitCodeLaden: "" öffnet mit Sitzung, ein fehlendes bricht ohne Code ab', async () => {
  const h = await dateiMitHuelle();
  erwartetRot(await ohneRiegel('code', (lade) => befundCode(lade, h)));
});
