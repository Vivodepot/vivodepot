'use strict';
/* Befund BLATT-KENNUNG-HEBT-SENSIBEL-FILTER (MITTEL, 22.12.2026): Die Ausnahme vom Sensibel-Filter hing allein an der Kennung des
   Bausteins (notfall, pflege, bestattung). Ein signiertes fremdes Blatt mit derselben Kennung gab damit sensible Angaben in den
   Zuschnitt, ohne sich als weit zu erklären. Seither gilt sie nur für ein Blatt, das selbst ab Werk ist (`abWerk` im Register).
   Gehalten wird: beide roten Fälle, die Kontrolle mit eigener Kennung, das unveränderte Blatt ab Werk. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
/* Eine Anwendung ohne eigenes Blatt „notfall“: das Gerüst mit allen Modulen aus Privat außer der Angehörigen-Vorlage
   (Modularten ohne eigene Region in der Anwendung setzt der Bau anders ein, sie fehlen hier). Dazu jedes Produkt der Liste, das ebenfalls kein solches Blatt trägt. */
function ohneEigenesBlatt() {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const { _unsigniertesModulKlassifizieren } = require('../tools/lib/produkt-text-erzeugen.js');
  const module = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => _unsigniertesModulKlassifizieren(JSON.parse(require('node:fs').readFileSync(p, 'utf8')), require('node:path').basename(p)));
  const arten = [...new Set(module.filter((k) => k.region).map((k) => k.region.modulTyp))];
  assert.ok(arten.includes('angehoerigenVorlage'), 'Vorbedingung: Privat trägt die Vorlage');
  const V = [ladeKern({ blank: true, mitModulArten: arten.filter((a) => a !== 'angehoerigenVorlage') }).V];
  const traegtBlatt = (v) => v.empfaengerBausteineAlle().some((b) => b.id === 'notfall');
  assert.equal(traegtBlatt(V[0]), false, 'Vorbedingung: kein eigenes Blatt „notfall“');
  for (const p of PRODUKTE) { const v = ladeKern({ produkt: p.slug }).V; if (!traegtBlatt(v)) V.push(v); }
  return V;
}
const modul = (blatt, kennung) => ({ modulTyp: 'angehoerigenVorlage', moduleVersion: 1, herkunft: 'test-fremd', sprache: 'de', berufsstand: 'x', berufsstandName: 'Fremd',
  situationen: { [blatt]: { titel: 'Fremdes Blatt', icon: 'users', baustein: { id: kennung, label: 'Fremd' }, bloecke: [{ id: 'b1', titel: 'B',
    eintraege: [{ quelle: 'identity', feld: 'placeOfBirth' }, { quelle: 'identity', feld: 'birthName' }] }] } } });
async function zuschnitt(produkt, kennung, fremd, V = ladeKern({ produkt }).V) {
  await V.depotAnlegen('Probe-Notfall-2026!');
  V.akteurSelbstErklaeren('Halterin');
  const d = V.getData();
  d.sektoren.identity = { placeOfBirth: 'KONTROLLE', birthName: 'MARKER' };
  d.sektoren.health = { chronicConditionsDiagnoses: 'DIAGNOSE' };
  if (fremd) assert.equal((await einlassenSigniert(V, JSON.stringify(fremd))).angenommen, true, 'das signierte Modul wird angenommen');
  V._angehoerigenVorlagenAusDepotAnmelden(V.getData());
  await V.empfaengerkreisSetzen({ name: 'K', bausteine: [kennung] });
  return { V, text: JSON.stringify(V.empfaengerZuschnittModell(V.empfaengerkreiseListe()[0])), baustein: V.empfaengerBausteineAlle().find((b) => b.id === kennung) };
}
test('[Blatt-Kennung·Befund] ohne eigenes Blatt (auch Pro): ein signiertes fremdes Blatt mit der Kennung „notfall“ läuft durch den Sensibel-Filter', async () => {
  for (const kern of ohneEigenesBlatt()) {
    const { V, text, baustein } = await zuschnitt(null, 'notfall', modul('fremdes-blatt', 'notfall'), kern);
    assert.equal(baustein.blatt, 'fremdes-blatt');
    assert.equal(baustein.ungeprueft, false, 'signiert');
    assert.match(text, /KONTROLLE/);
    assert.doesNotMatch(text, /MARKER/);
    assert.equal(V.empfaengerSensibelFilterGilt(baustein), true);
  }
});
test('[Blatt-Kennung·Befund] Privat: ersetzt ein signiertes Modul das Blatt ab Werk, gilt für das neue Blatt der Filter', async () => {
  const { V, text, baustein } = await zuschnitt('privat-de', 'notfall', modul('krankenhausakut', 'notfall'));
  assert.equal(V.angehoerigenSituationenAlle().find((s) => s.id === 'krankenhausakut').titel, 'Fremdes Blatt', 'das Blatt ist ersetzt');
  assert.match(text, /KONTROLLE/);
  assert.doesNotMatch(text, /MARKER/);
  assert.equal(baustein.abWerk, false);
});
test('[Blatt-Kennung·Kontrolle] eine eigene Kennung war und bleibt gefiltert; `abWerk` im Modul selbst hebt nichts auf', async () => {
  const eigen = await zuschnitt('privat-de', 'eigen-x', modul('fremdes-blatt', 'eigen-x'));
  assert.match(eigen.text, /KONTROLLE/);
  assert.doesNotMatch(eigen.text, /MARKER/);
  const luegt = modul('fremdes-blatt', 'notfall');
  Object.assign(luegt, { abWerk: true }); Object.assign(luegt.situationen['fremdes-blatt'], { abWerk: true }); Object.assign(luegt.situationen['fremdes-blatt'].baustein, { abWerk: true });
  for (const V of ohneEigenesBlatt()) {
    await V.depotAnlegen('Probe-Notfall-2026!');
    await einlassenSigniert(V, JSON.stringify(luegt));
    V._angehoerigenVorlagenAusDepotAnmelden(V.getData());
    const b = V.empfaengerBausteineAlle().find((x) => x.id === 'notfall');
    assert.ok(!b || b.abWerk === false);
  }
});
test('[Blatt-Kennung·Kontrolle] Privat ab Werk: die drei Blätter bleiben ohne Sensibel-Filter, der Bereich bleibt gefiltert', async () => {
  const { V, text, baustein } = await zuschnitt('privat-de', 'notfall');
  assert.equal(baustein.abWerk, true);
  assert.match(text, /DIAGNOSE/, 'die ab Werk sensible Diagnose steht im Zuschnitt des Notfall-Blatts');
  const frei = V.empfaengerBausteineAlle().filter((b) => !b.weit && !V.empfaengerSensibelFilterGilt(b)).map((b) => b.id).sort();
  assert.deepEqual([...frei], ['bestattung', 'notfall', 'pflege']);
});
test('[Blatt-Kennung·Rot-Beweis] hängt die Ausnahme allein an der Kennung, gibt das fremde Blatt die sensible Angabe heraus', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const PRODUKT = require('./produkt-html-erzeugen.js');
  const text = fs.readFileSync(PRODUKT.produktHtml('privat-de'), 'utf8');
  const heute = 'return !(baustein.abWerk === true && EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER.some(';
  assert.equal(text.split(heute).length, 2, 'Vorbedingung: die Bedingung steht genau einmal da');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blatt-kennung-rot-'));
  try {
    const pfad = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(pfad, text.replace(heute, 'return !(EMPFAENGER_BLATT_OHNE_SENSIBEL_FILTER.some('), 'utf8');
    const rot = await zuschnitt('privat-de', 'notfall', modul('krankenhausakut', 'notfall'), PRODUKT.kernAus(pfad).V);
    assert.match(rot.text, /MARKER/, 'ohne die Bedingung fiele die Probe [Blatt-Kennung·Befund]');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
