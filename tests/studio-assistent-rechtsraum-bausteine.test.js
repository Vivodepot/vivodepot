'use strict';
/* Posten G Schritt 5 (30.11.2026): Schritte des Assistenten, Formvorschriften und Fristen-Vorrang im Studio entstehen aus Feldern,
   nicht aus JSON-Text.
   Gehalten, je Feld mit Einlass im Kern (signiert):
     · Schritte: je Zeile ein Baustein aus dem Katalog und eine Frage; der Schritt trägt das Feld des Bausteins, ein eigenes Ziel nur,
       wo der Bereich vom Ziel des Assistenten abweicht; Zeilen ohne Baustein oder Frage zählen nicht;
     · Formvorschriften und Fristen-Vorrang: je Angabe ein Feld (paragraf, hinweis; auswahlform, gueltigkeit, monate, paragraf, hinweis);
       Angaben, die das Studio nicht als Feld führt, bleiben erhalten;
     · ein fertiges Modul als Datei geht unverändert durch (Assistent und Rechtsraum);
     · im Studio steht für diese drei Angaben kein Textfeld mehr.
   Rot-Beweis: unbekannte Kennung, fehlende Frage, Bausteine bei Ziel Situation, ungültige Monate und Auswahlform. Die Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

const rein = (x) => JSON.parse(JSON.stringify(x));
async function kern() {
  const { V } = require('./load-kern.js').ladeKern();
  await V.depotAnlegen('Assistent-Rechtsraum-2026!');
  V.akteurSelbstErklaeren('B');
  return V;
}

test('[Studio·Bausteine·Schritt 5] kein JSON-Textfeld für Schritte, Formvorschriften und Fristen-Vorrang', () => {
  const html = fs.readFileSync(GEN_PATH, 'utf8');
  for (const alt of ["const schritte = el('textarea'", "const formvorschriften = el('textarea'", "const fristenVorrang = el('textarea'"]) {
    assert.equal(html.indexOf(alt), -1, alt);
  }
  for (const id of ['wm-entwurf-datei', 'rr-entwurf-datei']) assert.ok(html.indexOf('id="' + id + '"') > 0, id);
});

test('[Studio·Bausteine·Assistent] aus Zeilen entstehen Schritte; der Kern lässt das Modul ein', async () => {
  const g = ladeGenerator();
  const schritte = rein(g.sandbox.wizardSchritteAusZeilen([
    { kennung: 'identity.givenName', frage: 'Ihr Vorname?' },
    { kennung: '', frage: 'ohne Baustein' },
    { kennung: 'identity.familyName', frage: '  ' },
  ], 'identity'));
  assert.deepEqual(schritte, [{ feld: { id: 'givenName', label: schritte[0].feld.label, typ: 'text' }, frage: 'Ihr Vorname?' }]);
  assert.ok(schritte[0].feld.label, 'der Name aus dem Katalog');
  const st = { wizard: { moduleVersion: 1, herkunft: 'fr-anbieter', sprache: 'de', wizards: [{ id: 'mein-assistent', titel: 'Mein Assistent', icon: '',
    zielTyp: 'sektor', zielWert: 'identity', einleitung: '', schritteJson: '', schritteListe: [{ kennung: 'identity.givenName', frage: 'Ihr Vorname?' }] }] } };
  assert.deepEqual(rein(g.V.pruefeWizard(st).blocker), []);
  const modul = rein(g.V.baueWizardModul(st));
  assert.deepEqual(modul.wizards['mein-assistent'].schritte, schritte);
  const r = await einlassenSigniert(await kern(), JSON.stringify(modul));
  assert.equal(r.angenommen, true, 'der Kern nimmt den Assistenten an: ' + r.grund);
});

test('[Studio·Bausteine·Assistent·Rot-Beweis] unbekannte Kennung zählt nicht; Bausteine brauchen als Ziel einen Bereich', () => {
  const g = ladeGenerator();
  assert.deepEqual(rein(g.sandbox.wizardSchritteAusZeilen([{ kennung: 'identity.gibtEsNicht', frage: 'x?' }], 'identity')), []);
  const anderer = rein(g.sandbox.wizardSchritteAusZeilen([{ kennung: 'identity.givenName', frage: 'x?' }], 'health'));
  assert.deepEqual(anderer[0].ziel, { sektor: 'identity' }, 'eigenes Ziel, wo der Bereich abweicht');
  const st = { wizard: { moduleVersion: 1, herkunft: 'fr-anbieter', wizards: [{ id: 'mein-assistent', titel: 'T', zielTyp: 'situation', zielWert: 'geburt',
    schritteListe: [{ kennung: 'identity.givenName', frage: 'x?' }] }] } };
  assert.ok(g.V.pruefeWizard(st).blocker.some((b) => /Bausteine brauchen als Ziel einen Bereich/.test(b)));
});

test('[Studio·Bausteine·Assistent·Entwurf] ein fertiges Assistenten-Modul als Datei geht unverändert durch', () => {
  const g = ladeGenerator();
  const schritte = [{ feld: { id: 'eigenes_feld', label: 'Eigenes Feld', typ: 'textarea' }, frage: 'Was noch?', hilfetext: 'frei' }];
  const modul = { modulTyp: 'wizard', moduleVersion: 3, herkunft: 'fr-anbieter', wizards: { 'mein-assistent': { titel: 'Mein Assistent', ziel: { sektor: 'identity' }, schritte } } };
  const zeilen = rein(g.sandbox.wizardEntwurfAusText(JSON.stringify({ format: 'umschlag', modul })));
  assert.equal(zeilen.length, 1);
  assert.equal(zeilen[0].zielTyp, 'sektor');
  const gebaut = rein(g.V.baueWizardModul({ wizard: { moduleVersion: 3, herkunft: 'fr-anbieter', wizards: zeilen } }));
  assert.deepEqual(gebaut.wizards['mein-assistent'].schritte, schritte);
  assert.equal(g.sandbox.wizardEntwurfAusText('{kein'), null);
  assert.equal(g.sandbox.wizardEntwurfAusText('{"wizards": []}'), null);
});

test('[Studio·Bausteine·Rechtsraum] Formvorschriften und Fristen-Vorrang aus Feldern; der Kern lässt das Modul ein', async () => {
  const g = ladeGenerator();
  const setzen = (t, k, w) => g.sandbox.rechtsraumAngabeSetzen(t, k, w);
  let fv = setzen('', 'paragraf', ' § 1 Probegesetz ');
  fv = setzen(fv, 'hinweis', 'Eigenhändig.');
  let fr = setzen('', 'auswahlform', 'neueste');
  fr = setzen(fr, 'monate', '6');
  fr = setzen(fr, 'gueltigkeit', 'lebenslang');
  assert.deepEqual(JSON.parse(fv), { paragraf: '§ 1 Probegesetz', hinweis: 'Eigenhändig.' });
  assert.deepEqual(JSON.parse(fr), { auswahlform: 'neueste', monate: 6, gueltigkeit: 'lebenslang' });
  // Eine Angabe, die das Studio nicht als Feld führt, bleibt erhalten; eine geleerte Angabe fällt weg.
  assert.deepEqual(JSON.parse(setzen('{"eigen":"x","paragraf":"§ 2"}', 'paragraf', '')), { eigen: 'x' });
  assert.equal(setzen('{"paragraf":"§ 2"}', 'paragraf', ''), '');
  const st = { rechtsraum: { rechtsraum: 'AT', moduleVersion: 1, sprache: '', typen: [{ typ: 'will', typEigen: '', katalogVersion: 1, wortlaut: '',
    formvorschriften: fv, fristenVorrang: fr, zweck: '' }] } };
  assert.deepEqual(rein(g.V.pruefeRechtsraum(st).blocker), []);
  const modul = rein(g.V.baueRechtsraumModul(st));
  assert.deepEqual(modul.typen.will.formvorschriften, { paragraf: '§ 1 Probegesetz', hinweis: 'Eigenhändig.' });
  assert.deepEqual(modul.typen.will.fristenVorrang, { auswahlform: 'neueste', monate: 6, gueltigkeit: 'lebenslang' });
  const r = await einlassenSigniert(await kern(), JSON.stringify(modul));
  assert.equal(r.angenommen, true, 'der Kern nimmt den Rechtsraum an: ' + r.grund);
});

test('[Studio·Bausteine·Rechtsraum·Rot-Beweis] ungültige Monate und Auswahlform werden nicht übernommen', () => {
  const g = ladeGenerator();
  assert.equal(g.sandbox.rechtsraumAngabeSetzen('', 'monate', '0'), '');
  assert.equal(g.sandbox.rechtsraumAngabeSetzen('', 'monate', 'sechs'), '');
  assert.equal(g.sandbox.rechtsraumAngabeSetzen('', 'auswahlform', 'irgendeine'), '');
});

test('[Studio·Bausteine·Rechtsraum·Entwurf] ein fertiges Rechtsraum-Modul als Datei geht unverändert durch', () => {
  const g = ladeGenerator();
  const echt = { modulTyp: 'rechtsraum', rechtsraum: 'AT', moduleVersion: 2, typen: {
    will: { katalogVersion: 1, formvorschriften: { paragraf: '§ 1', eigen: { tief: true } }, fristenVorrang: { auswahlform: 'alle' }, zweck: ['a', 'b'] },
    tpl_eigen: { katalogVersion: 4, wortlaut: 'Text' } } };
  const e = rein(g.sandbox.rechtsraumEntwurfAusText(JSON.stringify(echt)));
  assert.equal(e.rechtsraum, 'AT');
  assert.equal(e.typen[1].typ, '__eigen__');
  const gebaut = rein(g.V.baueRechtsraumModul({ rechtsraum: { rechtsraum: e.rechtsraum, moduleVersion: e.moduleVersion, sprache: '', typen: e.typen } }));
  assert.deepEqual(gebaut.typen, echt.typen);
  assert.equal(g.sandbox.rechtsraumEntwurfAusText('{"typen": []}'), null);
});
