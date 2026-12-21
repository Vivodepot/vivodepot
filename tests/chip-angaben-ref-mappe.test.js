'use strict';
/* VERWEIS AM CHIP (17.12.2026). Eine Unterangabe am Chip kann neben datum, auswahl und text auch auf einen Eintrag der Mappe zeigen:
   { id, typ: 'ref', entitaet: 'mappe' }. Welche Angabe ein Verweis ist, sagt das Template; der Kern kennt keinen Dokumenttyp.
   Gehalten:
   (1) chipAngabenDef lässt den Verweis durch, eine andere Entität (person) und eine unbekannte Art nicht.
   (2) chipMitUnterangaben speichert { ref } nur für einen bestehenden Eintrag; eine unbekannte Kennung wird nicht gespeichert, leer nimmt
       den Verweis weg.
   (3) Die Sammlung der Verweise (_mappeVerweiseSammeln) findet den Verweis am Chip, ohne eigenen Zweig.
   (4) Anzeige im Kern und in der Lese-App: die Beschriftung des Eintrags, nie die Kennung; ein gelöschter Eintrag zeigt nichts.
   (5) Der Verweis geht nicht als Text in die Code-Einträge der Ausgabe (_codeEintraege): in ein Standard-Bündel nur über eine Zuordnung.
   Rot-Beweis: ohne den Verweis-Zweig in chipMitUnterangaben fällt (2). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const VERWEIS = Object.freeze({ id: 'packungsbeilage', typ: 'ref', entitaet: 'mappe', label: 'Beilage' });
const klar = (w) => JSON.parse(JSON.stringify(w));

async function frisch(opts) {
  const k = ladeKern(Object.assign({ zusatzBindungen: ['_mappeVerweiseSammeln', 'chipAngabenKnopfHTML'] }, opts || {}));
  await k.V.depotAnlegen('chip-ref-pw-2026');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
function beilage(V) {
  return V.mappeEintragHinzufuegen({ beschriftung: 'Gebrauchsinformation Mittelin', dateiname: 'mittelin.pdf', mime: 'application/pdf', inhalt: 'data:application/pdf;base64,JVBERi0=' });
}

test('[Chip·Verweis·Art] chipAngabenDef lässt den Verweis auf die Mappe durch, andere Entität und unbekannte Art nicht', async () => {
  const k = await frisch();
  const f = k.V._feldDef('health', 'medicationOngoing');
  assert.ok(f, 'Vorbedingung: das Feld steht im Katalog');
  f.chipAngaben = (Array.isArray(f.chipAngaben) ? f.chipAngaben : []).concat([
    VERWEIS, { id: 'arzt', typ: 'ref', entitaet: 'person' }, { id: 'anhang', typ: 'datei' }]);
  const ids = k.V.chipAngabenDef('health', 'medicationOngoing').map((a) => a.id);
  assert.ok(ids.includes('packungsbeilage'), JSON.stringify(ids));
  assert.equal(ids.includes('arzt'), false, 'ein Verweis auf eine Person ist am Chip nicht erklärt');
  assert.equal(ids.includes('anhang'), false, 'eine unbekannte Art fällt weg');
});

test('[Chip·Verweis·Setzen] gespeichert wird { ref } nur für einen bestehenden Eintrag; leer nimmt ihn weg', async () => {
  const k = await frisch();
  const id = beilage(k.V);
  const c = k.V.chipMitUnterangaben({ text: 'Mittelin 10 mg' }, [VERWEIS], { packungsbeilage: id });
  assert.deepEqual(klar(c), { text: 'Mittelin 10 mg', packungsbeilage: { ref: id } });
  assert.deepEqual(klar(k.V.chipMitUnterangaben({ text: 'Mittelin 10 mg' }, [VERWEIS], { packungsbeilage: 'gibt-es-nicht' })), { text: 'Mittelin 10 mg' },
    'eine unbekannte Kennung wird nicht gespeichert');
  assert.deepEqual(klar(k.V.chipMitUnterangaben(c, [VERWEIS], { packungsbeilage: '' })), { text: 'Mittelin 10 mg' }, 'leer nimmt den Verweis weg');
  assert.ok(k.V.__zusatz.chipAngabenKnopfHTML(c, [VERWEIS]).includes(k.V.STRINGS.chipAngaben), 'der Knopf zeigt: Angaben gesetzt');
});

test('[Chip·Verweis·Sammeln] die Sammlung der Verweise findet den Verweis am Chip', async () => {
  const k = await frisch();
  const id = beilage(k.V);
  const frei = beilage(k.V);
  const c = k.V.chipMitUnterangaben({ text: 'Mittelin 10 mg' }, [VERWEIS], { packungsbeilage: id });
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [klar(c)]);
  const ids = k.V.__zusatz._mappeVerweiseSammeln();
  assert.ok(ids.has(id), 'der Verweis am Chip zählt');
  assert.equal(ids.has(frei), false, 'ein Eintrag ohne Verweis zählt nicht');
});

test('[Chip·Verweis·Anzeige] Kern und Lese-App zeigen die Beschriftung des Eintrags, nie die Kennung', async () => {
  const k = await frisch();
  const id = beilage(k.V);
  const c = k.V.chipMitUnterangaben({ text: 'Mittelin 10 mg' }, [VERWEIS], { packungsbeilage: id });
  assert.equal(k.V.chipUnterangabenAnzeige(c, [VERWEIS]), 'Beilage Gebrauchsinformation Mittelin');
  assert.equal(k.V.chipUnterangabenAnzeige({ text: 'x', packungsbeilage: { ref: 'weg' } }, [VERWEIS]), '', 'ein gelöschter Eintrag zeigt nichts');
  assert.equal(k.V.chipUnterangabenAnzeige({ text: 'x', packungsbeilage: id }, [VERWEIS]), '', 'eine Kennung als Text ist kein Verweis');

  const { V } = ladeLesen();
  V.setData({ mappe: [{ id, beschriftung: 'Gebrauchsinformation Mittelin', dateiname: 'mittelin.pdf' }] });
  let lf = null;
  for (const se of V.SEKTOR_BY_ID.health.sektionen || []) for (const x of se.felder || []) if (x.id === 'medicationOngoing') lf = x;
  assert.ok(lf && lf.codeListe, 'Vorbedingung: die Lese-App kennt das Feld als Chip-Feld');
  const feld = Object.assign({}, lf, { chipAngaben: [VERWEIS] });
  const zeile = V.feldWertText(feld, [klar(c)], 'health');
  assert.ok(zeile.includes('Gebrauchsinformation Mittelin'), zeile);
  assert.equal(zeile.includes(id), false, 'die Kennung erscheint nicht: ' + zeile);
});

test('[Chip·Verweis·Ausgabe] der Verweis geht nicht als Text in die Code-Einträge der Ausgabe', async () => {
  const k = await frisch();
  const id = beilage(k.V);
  const f = k.V._feldDef('health', 'medicationOngoing');
  f.chipAngaben = (Array.isArray(f.chipAngaben) ? f.chipAngaben : []).concat([VERWEIS]);
  const c = k.V.chipMitUnterangaben({ text: 'Mittelin 10 mg' }, [VERWEIS], { packungsbeilage: id });
  const [e] = k.V._codeEintraege([klar(c)], 'health', 'medicationOngoing');
  assert.equal(e.anzeigeName, 'Mittelin 10 mg');
  assert.equal('packungsbeilage' in e, false, JSON.stringify(e));
});

test('[Chip·Verweis·Rot-Beweis] ohne den Verweis-Zweig in chipMitUnterangaben wird nichts gespeichert', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zweig = "    if (_chipAngabeIstVerweis(a)) {\n      if (!w) delete neu[a.id]; else if (mappeEintrag(w)) neu[a.id] = { ref: w };\n      continue;\n    }\n";
  assert.equal(quelle.split(zweig).length, 2, 'der Zweig steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'chip-ref-rot-'));
  try {
    const htmlPfad = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(htmlPfad, quelle.replace(zweig, ''));
    const k = await frisch({ htmlPfad, backen: true });
    const id = beilage(k.V);
    const c = k.V.chipMitUnterangaben({ text: 'Mittelin 10 mg' }, [VERWEIS], { packungsbeilage: id });
    assert.notDeepEqual(klar(c), { text: 'Mittelin 10 mg', packungsbeilage: { ref: id } }, 'ohne den Zweig fällt das Setzen');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
