'use strict';
/* ═════════════════════════════════════════════════════════════════
   Übergabe-Protokoll: Freigaben und Widersprüche, die die Person bei Dritten erklärt (13.12.2026).
   ─────────────────────────────────────────────────────────────────
   Die Person gibt Daten für ein Register frei oder widerspricht, und zwar gegenüber einer meldenden Einrichtung oder direkt
   beim Register. Der Eintrag hält fest: Art, Register, über welche Einrichtung, wann und auf welcher Grundlage.
     · Kern: das optionale Feld `erklaerung` am Eintrag, beim Lesen geprüft, ohne Schemastufe; halbe Angaben zeigen nichts.
     · Modul: die Grundlagen stehen im Rechtsraum-Modul (`erklaerungsGrundlagen`), der Text im Textsatz des Rechtsraums.
       Der Kern nennt kein Register und keine Norm.
   Register, Einrichtung und Daten sind erfunden.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ohneKommentare } = require('../tools/lib/html-senken.js');

const PW = 'dritte-erklaert-pw-2026';
const REPO = path.join(__dirname, '..');
const RR_DE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'rechtsraum-de-modul.json'), 'utf8'));
const RR_TEXT = Object.fromEntries(['de', 'en'].map((sp) => [sp,
  JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'rechtsraum-textsatz-' + sp + '-de-modul.json'), 'utf8')).texte]));
const GUT = { art: 'widerspruch', gegenstand: 'Beispielregister Hüfte', ueber: 'Klinikum Beispielstadt', datum: '2026-11-03' };

async function bereit() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  return V;
}

test('[Dritte·Anlegen] die Eintragsart ist anlegbar: Art, Register, Einrichtung, Datum und Grundlage stehen am Eintrag', async () => {
  const V = await bereit();
  const kennung = V.uebergabeErklaerungEintragen(Object.assign({ grundlage: 'Satzung des Registers' }, GUT));
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === kennung);
  assert.ok(e, 'der Eintrag steht im Protokoll');
  assert.equal(e.herkunft, 'erklaerung');
  assert.equal(e.empfaenger, 'Klinikum Beispielstadt', 'An: die Stelle, gegenüber der erklärt wurde');
  assert.equal(e.zweck, 'Beispielregister Hüfte');
  assert.deepEqual(Object.assign({}, V.uebergabeErklaerungLesen(e)),
    { art: 'widerspruch', gegenstand: 'Beispielregister Hüfte', ueber: 'Klinikum Beispielstadt', datum: '2026-11-03', grundlage: 'Satzung des Registers' });
  // Direkt beim Register erklärt: ohne Einrichtung ist das Register die Stelle.
  const k2 = V.uebergabeErklaerungEintragen({ art: 'freigabe', gegenstand: 'Beispielregister Knie', datum: '2026-10-01' });
  const e2 = V.getData().uebergabeProtokoll.find((x) => x.kennung === k2);
  assert.equal(e2.empfaenger, 'Beispielregister Knie');
  assert.equal(V.uebergabeErklaerungLesen(e2).ueber, undefined);
});

test('[Dritte·Lese-Prüfung] halbe oder fremde Angaben zeigen nichts, ein Alt-Eintrag bleibt unberührt; Rot-Beweis', async () => {
  const V = await bereit();
  const lies = (erklaerung) => V.uebergabeErklaerungLesen({ kennung: 'x', erklaerung });
  assert.ok(lies(Object.assign({}, GUT)), 'Rot-Beweis: vollständige Angaben werden gelesen');
  for (const [name, roh] of Object.entries({
    'ohne Register': Object.assign({}, GUT, { gegenstand: '' }),
    'unbekannte Art': Object.assign({}, GUT, { art: 'zustimmung' }),
    'Datum ohne Form': Object.assign({}, GUT, { datum: '3.11.2026' }),
    'Einrichtung kein Text': Object.assign({}, GUT, { ueber: 42 }),
    'Liste statt Objekt': [GUT],
    'Text statt Objekt': 'widerspruch',
  })) assert.equal(lies(roh), null, name);
  assert.equal(V.uebergabeErklaerungLesen({ kennung: 'alt', empfaenger: 'Dr. Beispiel', zweck: 'Behandlung' }), null);
  const alt = V.uebergabeProtokollEintragen({ empfaenger: 'Dr. Beispiel', zweck: 'Behandlung', umfang: 'Befund' });
  assert.equal('erklaerung' in alt, false, 'ein gewöhnlicher Eintrag bekommt kein Feld');
  assert.throws(() => V.uebergabeErklaerungEintragen(Object.assign({}, GUT, { datum: '' })), /erklaerung:angaben/);
});

test('[Dritte·Modul] die Grundlagen stehen im Rechtsraum-Modul DE, als Entwurf benannt, je mit Text deutsch und englisch', async () => {
  const g = RR_DE.erklaerungsGrundlagen;
  assert.ok(Array.isArray(g) && g.length === 4, 'erklaerungsGrundlagen mit vier Einträgen');
  for (const e of g) {
    assert.match(e.norm, /\(Entwurf\)$/, 'die Norm trägt „(Entwurf)“: ' + e.norm);
    assert.equal(e.quelle, undefined, 'ein Entwurf hat noch keinen Normtext');
    for (const sp of ['de', 'en']) assert.ok(RR_TEXT[sp]['rechtsraum:DE/erklaerung/' + e.kennung + '.text'], sp + ': ' + e.kennung);
  }
  const V = await bereit();
  const liste = V.uebergabeErklaerungGrundlagen();
  assert.deepEqual(liste.map((x) => x.kennung), g.map((x) => x.kennung), 'die Anwendung liest sie aus dem Modul');
  assert.ok(liste.every((x) => x.text && x.norm), 'je mit Text und Norm');
  // Ein Eintrag ohne Text oder ohne Norm fällt weg; eine Quelle muss https sein.
  const modul = { modulTyp: 'rechtsraum', rechtsraum: 'XX', moduleVersion: 1, typen: { 'enduring-power-of-attorney': { katalogVersion: 1 } },
    erklaerungsGrundlagen: [{ kennung: 'a', norm: '§ 1' }, { kennung: 'b', norm: '' }, { kennung: 'c', norm: '§ 3', quelle: 'http://x.example/' }] };
  const aus = V._erklaerungsGrundlagenAusModulen([modul], 'XX', 'de', (k) => ({ a: 'Text A', b: 'Text B', c: 'Text C' })[k]);
  assert.deepEqual(aus.map((x) => x.kennung), ['a']);
});

test('[Dritte·Kern ohne Register] der Kern nennt kein Register und keine Norm des Moduls; Rot-Beweis', () => {
  const kern = ohneKommentare(fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8'));
  const verboten = (text) => ['Medizinregister', 'MRG'].filter((w) => new RegExp('\\b' + w + '\\b').test(text));
  assert.deepEqual(verboten(kern), []);
  assert.deepEqual(verboten(kern + "\nconst x = '§ 9 MRG';"), ['MRG'], 'Rot-Beweis');
});

test('[Dritte·Blatt] Zeile und Blatt zeigen die Erklärung; Freigabe bietet den Widerruf, jede Erklärung den Export', async () => {
  const V = await bereit();
  const kW = V.uebergabeErklaerungEintragen(Object.assign({}, GUT));
  const kF = V.uebergabeErklaerungEintragen(Object.assign({}, GUT, { art: 'freigabe' }));
  const eW = V.getData().uebergabeProtokoll.find((x) => x.kennung === kW);
  const eF = V.getData().uebergabeProtokoll.find((x) => x.kennung === kF);
  assert.ok(V.uebergabeProtokollZeileHTML(eW).includes(V.STRINGS.uebergabeErklaerungBadge), 'das Zeichen in der Zeile');
  const blattW = V.uebergabeEintragBlattHTML(eW), blattF = V.uebergabeEintragBlattHTML(eF);
  assert.ok(blattW.includes(V.STRINGS.uebergabeErklaerungArtWiderspruch));
  assert.ok(blattW.includes('Beispielregister Hüfte') && blattW.includes('Klinikum Beispielstadt'));
  assert.match(blattW, /data-uebergabe-erklaerung=""/, 'Erklärung exportieren');
  assert.doesNotMatch(blattW, /data-uebergabe-erklaerung="widerruf"/, 'ein Widerspruch hat keinen Widerruf');
  assert.match(blattF, /data-uebergabe-erklaerung="widerruf"/, 'Widerruf erstellen');
  const aktionen = V.uebergabeAktionenHTML();
  assert.ok(aktionen.includes(V.STRINGS.uebergabeErklaerungCta), 'die Eintragsart hat ihren Knopf');
  assert.match(aktionen, /id="uebergabe-add"[^]*<\/button><button class="btn btn-sek">/, 'gleich neben „Neuer Eintrag“');
});

test('[Dritte·Formular·Maskierung] eine Grundlage mit < und " kommt im Formular nur maskiert an', () => {
  const { V } = ladeKern();
  const fremd = [{ kennung: 'x"><b>', norm: '§ 1 <b>"fett"</b>', text: 'Text <img src=x onerror="a()">' }];
  const html = V._erklaerungFelderHTML(fremd);
  assert.ok(!/<b>|<img/.test(html), 'kein Tag aus der Grundlage im Formular');
  assert.ok(html.includes('§ 1 &lt;b&gt;&quot;fett&quot;&lt;/b&gt;') || html.includes('§ 1 &lt;b&gt;"fett"&lt;/b&gt;'), 'die Norm steht maskiert als Text');
  assert.ok(html.includes('value="x&quot;&gt;&lt;b&gt;"'), 'die Kennung steht maskiert im Wert');
  assert.equal((html.match(/<option /g) || []).length, 3 + 2, 'drei Arten, „keine“ und die eine Grundlage');
  // Rot-Beweis: ohne Maskierung stünde das Tag im Formular.
  assert.ok(/<b>/.test('<option>' + fremd[0].norm + '</option>'));
});

test('[Dritte·Formular·IDs] die zwölf IDs des Formulars sind eindeutig und fallen mit keiner festen ID des Kerns zusammen', () => {
  const { V } = ladeKern();
  const html = V._erklaerungFelderHTML([{ kennung: 'g', norm: 'N', text: 'T' }]);
  const alle = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  // Daneben nur die ID des Hinweises am Feld „über“, vergeben vom bestehenden Helfer feldHinweisHTML (fh-<Zähler>).
  assert.deepEqual(alle.filter((id) => !id.startsWith('ue-')).map((id) => /^fh-\d+$/.test(id)), [true]);
  const ids = alle.filter((id) => id.startsWith('ue-'));
  const soll = ['art', 'reg', 'ueb', 'dat', 'gl', 'glf'].flatMap((k) => ['ue-' + k, 'ue-' + k + '-f']);
  assert.deepEqual([...ids].sort(), [...soll].sort(), 'genau die zwölf IDs, jede einmal');
  // Feste IDs im Kern: jedes id="…" ohne verketteten Anteil, außerhalb dieses Formulars.
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const fest = new Set([...kern.matchAll(/\bid="([A-Za-z][\w-]*)"/g)].map((m) => m[1]));
  assert.deepEqual(soll.filter((id) => fest.has(id)), [], 'keine der zwölf IDs steht fest im Kern');
});

