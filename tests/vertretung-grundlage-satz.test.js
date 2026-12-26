'use strict';
/* Probe: Export und PDF-Fuß nennen die Vertretung nach ihrer Grundlage. „Unter Vollmacht“ steht nur, wo eine Vollmacht ist. Betreuung,
   elterliche Sorge, Vormundschaft und Notvertretung sind gesetzliche Vertretung; ohne bekannte Grundlage steht „in Vertretung“.
   Rot-Beweis: [Rot·Art] pflanzt eine neue Grundlage ohne Art. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const WURZEL = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(WURZEL, d), 'utf8');
const KERN = lies('vivodepot.html');
// Über zusatzBindungen, nicht über die feste Export-Liste: die Liste liest auch die Sprachlücken-Messung (Teil C) als Text-Träger.
const IPS = ladeKern({ zusatzBindungen: ['AB_WERK_BEGLEITTEXT'] }).V.__zusatz.AB_WERK_BEGLEITTEXT.sprachen;
const TEXTSATZ = { de: JSON.parse(lies('tools/textsatz-de-modul.json')), en: JSON.parse(lies('tools/textsatz-en-modul.json')) };
const JETZT = new Date('2026-10-01T12:00:00Z');
const VOLLMACHT = /unter vollmacht|under power of attorney/i;

/* Die Sätze kommen aus den Modulen, über dieselben Kennungen wie im Kern: die Sätze des IPS aus dem Begleittext (Platzhalter {name} wie
   representation im Format-Modul), der Fuß aus dem Textsatz je Sprache. Ein Literal stünde im öffentlichen Zuschnitt gegen erfundene Sätze. */
const NAME = 'Anna Beispiel';
const IPS_KENNUNG = {
  vollmacht: { name: 'zusammengestelltVollmachtName', ohne: 'zusammengestelltVollmacht', rp: 'vertretungOhneName' },
  gesetzlich: { name: 'zusammengestelltGesetzlichName', ohne: 'zusammengestelltGesetzlich', rp: 'vertretungOhneNameGesetzlich' },
  ohne: { name: 'zusammengestelltNeutralName', ohne: 'zusammengestelltNeutral', rp: 'vertretungOhneNameNeutral' },
};
const FUSS_SCHLUESSEL = { vollmacht: 'pdfFussErstelltUnterVollmacht', gesetzlich: 'pdfFussErstelltGesetzlich', ohne: 'pdfFussErstelltInVertretung' };
const fussSatz = (sprache, art) => TEXTSATZ[sprache].texte['strings:' + FUSS_SCHLUESSEL[art] + '.text'].replace('{name}', 'Anna Beispiel').replace('{inhaber}', 'Maria Beispiel');
const SATZ = {};
for (const art of Object.keys(IPS_KENNUNG)) {
  SATZ[art] = {};
  for (const sp of ['de', 'en']) {
    const t = IPS[sp].texte;
    SATZ[art][sp] = {
      name: t[IPS_KENNUNG[art].name].replace('{name}', NAME),
      ohne: t[IPS_KENNUNG[art].ohne],
      rp: t[IPS_KENNUNG[art].rp],
      fuss: fussSatz(sp, art),
    };
  }
}
const FAELLE = [['vorsorge', 'vollmacht'], ['gesetzliche_betreuung', 'gesetzlich'], ['elterliche_sorge', 'gesetzlich'], [null, 'ohne'], ['betreuung', 'ohne']];

const res = (b, typ) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === typ);

for (const sprache of ['de', 'en']) {
  for (const [grundlage, art] of FAELLE) {
    test('[Grundlage·Export] ' + sprache + ' ' + grundlage + ': Provenance und RelatedPerson nennen die Art ' + art, () => {
      const { V } = ladeKern();
      const anker = { beziehungCode: 'CHILD' };
      if (grundlage) anker.grundlage = grundlage;
      const mit = V.fhirIpsBundle(JETZT, { sprache, anker: { ...anker, name: NAME } });
      assert.ok(res(mit, 'Provenance')[0].text.div.includes(SATZ[art][sprache].name), res(mit, 'Provenance')[0].text.div);
      const ohne = V.fhirIpsBundle(JETZT, { sprache, anker });
      assert.ok(res(ohne, 'Provenance')[0].text.div.includes(SATZ[art][sprache].ohne), res(ohne, 'Provenance')[0].text.div);
      const rp = res(ohne, 'RelatedPerson').find((r) => r.text);
      assert.ok(rp.text.div.includes(SATZ[art][sprache].rp), rp.text.div);
    });
  }
}

for (const [grundlage, art] of FAELLE) {
  test('[Grundlage·PDF] ' + grundlage + ': der Fuß nennt die Art ' + art, () => {
    const { V } = ladeKern();
    const fuss = V.pdfFussText({ generierer: 'Anna Beispiel', forOther: true, inhaber: 'Maria Beispiel', vertretungsArt: V._vertretungsArt(grundlage), datum: '01.10.2026' });
    assert.ok(fuss.includes(SATZ[art].de.fuss), fuss);
    // Die englische Fassung des Fußes trägt das englische Standardprodukt: derselbe Weg, dieselbe Kennung.
    const en = ladeKern({ produkt: 'privat-en' }).V.pdfFussText({ generierer: 'Anna Beispiel', forOther: true, inhaber: 'Maria Beispiel', vertretungsArt: V._vertretungsArt(grundlage), datum: '01.10.2026' });
    assert.ok(en.includes(SATZ[art].en.fuss), en);
  });
}

test('[Grundlage·Ohne] ein Fuß ohne Art nennt keine Vollmacht', () => {
  const { V } = ladeKern();
  const fuss = V.pdfFussText({ generierer: 'Anna Beispiel', forOther: true, inhaber: 'Maria Beispiel', datum: '01.10.2026' });
  assert.ok(fuss.includes(SATZ.ohne.de.fuss), fuss);
});

test('[Grundlage·Neutral] der VC-Hinweis nennt keine Vollmacht', () => {
  const { V } = ladeKern({ zusatzBindungen: ['formatAngaben'] });
  assert.equal(V.__zusatz.formatAngaben('vc-sozialversicherung').hinweisVertretung, 'Einzelne Angaben wurden durch eine vertretende Person eingetragen — nicht selbst erklärt.', 'VC-Hinweis');
  const row = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tools', 'format-module', 'sd-jwt-vc-sozialversicherung-format-modul.json'), 'utf8')).export.baue.mit.huelle._eingabe;
  assert.deepEqual([row.aus, row.format, row.angabe], ['vertretung', 'vc-sozialversicherung', 'hinweisVertretung'], 'der Nachweis nimmt genau diesen Satz');
});

test('[Grundlage·Vollständig] jede Grundlage mit Rollen-Eintrag hat eine Art', () => {
  const { V } = ladeKern();
  assert.deepEqual(Object.keys(V.VERTRETUNG_ROLECODES).filter((k) => !V.VERTRETUNG_ROLECODES[k].art), []);
});

test('[Grundlage·Sprachen] jede Sprache trägt die neuen Kennungen; die ungeprüften tragen die englische Fassung', () => {
  const NEU = ['zusammengestelltGesetzlichName', 'zusammengestelltGesetzlich', 'vertretungOhneNameGesetzlich', 'zusammengestelltNeutralName', 'zusammengestelltNeutral', 'vertretungOhneNameNeutral'];
  for (const [sp, fach] of Object.entries(IPS)) {
    for (const k of NEU) {
      assert.ok(fach.texte[k], sp + ': ' + k);
      if (sp !== 'de') assert.equal(fach.texte[k], IPS.en.texte[k], sp + ': ' + k + ' trägt die englische Fassung');
    }
  }
});


/* Der Schlüssel in der Sozialversicherungs-Datei sagt dasselbe wie das PDF. Die Art steht nur, wo sie bekannt ist und zu allen benannten Feldern passt. */
async function subMitGrundlage(V, grundlage) {
  await V.depotAnlegen('testpasswort-lang-genug');
  V.akteurSelbstErklaeren('Berta Beispiel');
  const angabe = { bezeichnung: 'Depot von Anna', inhaberin: 'Anna Inhaber', verwaltungsTyp: 'verwaltet' };
  if (grundlage) angabe.vertretungsGrundlage = grundlage;
  const e = await V.subDepotAnlegen(angabe, 'subpw');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'subpw');
  V.subKontextBetreten(e.depotUUID);
}
for (const [grundlage, art] of [['vorsorge', 'vollmacht'], ['gesetzliche_betreuung', 'gesetzlich'], ['elterliche_sorge', 'gesetzlich'], [null, undefined]]) {
  test('[Grundlage·Schlüssel] ' + grundlage + ': in_vertretung, vertretungsart ' + art, async () => {
    const { V } = ladeKern();
    await subMitGrundlage(V, grundlage);
    assert.equal(V._aktuelleVertretungsArt(), art || 'ohne', 'dieselbe Art wie im PDF-Fuß');
    V.sektorFeldSetzen('socialInsurance', 'careLevel', '2');
    const vc = V.sdJwtVcSozialversicherung({ sensibel: true });
    assert.deepEqual(vc._eingabe.in_vertretung, [{ feld: 'care_level', durch: 'Berta Beispiel' }]);
    assert.equal(vc._eingabe.vertretungsart, art);
    assert.equal(JSON.stringify(vc).indexOf('unter_vollmacht'), -1);
  });
}

test('[Grundlage·Schlüssel] Feld einer anderen Person: keine Art, der Stempel kennt sie nicht', async () => {
  const { V } = ladeKern();
  await subMitGrundlage(V, 'vorsorge');
  const selbst = V.aktuellerSitzungsAkteur();
  V.setzeSitzungsAkteur({ personId: V.personHinzufuegen({ name: 'Clara Andere' }), eigenschaft: 'unter-vollmacht', vollmachtsGrundlage: 'x' });
  V.sektorFeldSetzen('socialInsurance', 'careLevel', '2');
  V.setzeSitzungsAkteur(selbst);
  const vc = V.sdJwtVcSozialversicherung({ sensibel: true });
  assert.deepEqual(vc._eingabe.in_vertretung, [{ feld: 'care_level', durch: 'Clara Andere' }]);
  assert.ok(!('vertretungsart' in vc._eingabe));
});

function ohneKommentare(kern) {
  return kern.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((z) => !/^\s*\/\//.test(z)).join('\n');
}
function schluesselFunde(kern) {
  return ohneKommentare(kern).split('\n').filter((z) => /\bunter_vollmacht\b|\bunder_power_of_attorney\b/i.test(z)).map((z) => z.trim());
}
test('[Wächter·Schlüssel] kein Ausgabe-Schlüssel behauptet eine Vollmacht', () => {
  assert.deepEqual(schluesselFunde(KERN), []);
  assert.deepEqual(schluesselFunde("eigenschaft: 'unter-vollmacht'"), [], 'der interne Stempel bleibt erlaubt');
});
test('[Rot·Schlüssel] ein neuer Schlüssel unter_vollmacht wird gefunden', () => {
  assert.equal(schluesselFunde(KERN + '\n  vc.x = { unter_vollmacht: [] };\n').length, 1);
});


test('[Rot·Art] eine neue Grundlage ohne Art fällt', () => {
  const a = "_VERTRETUNGS_ANGABEN.rollen || {}";   // die Tabelle steht im Format-Modul; der Kern liest sie an dieser Stelle
  assert.ok(KERN.includes(a), 'die Stelle steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-grundlage-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, KERN.split(a).join("{ neueGrundlage: { code: 'X' } }"));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    assert.deepEqual(Object.keys(V.VERTRETUNG_ROLECODES).filter((k) => !V.VERTRETUNG_ROLECODES[k].art), ['neueGrundlage']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
