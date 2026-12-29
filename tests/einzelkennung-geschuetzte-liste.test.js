'use strict';   // deckel-vorlauf: zählt
/* Befund KERN-EINZELKENNUNG-LIEST-GESCHUETZTE-LISTE (23.12.2026, MITTEL). Schützt die Person eine Liste als Ganzes, fehlte die Liste in
   jeder Ausgabe; nannte eine Ausgabe aber eine einzelne Spalte daraus (`liste:<liste>:<art>:<spalte>`), ging der Wert trotzdem hinaus:
   Situationsblatt (Druck und PDF), Datensatz, Antwort auf eine Anfrage, Übersicht vor dem Senden, Format nach Zuordnung.
   Geprüft je Ausgabeweg: offen steht die Angabe darin (Gegenprobe), mit geschützter Liste nicht; je Weg ein Rot-Beweis am Kern, dem
   genau diese eine Prüfung fehlt. Dazu die Klasse an allen Listen-Spalten des Katalogs und die Freigabe für eine einzelne Ausgabe. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const BEREICH = 'advanceCare', LISTE = 'provisionInstruments', ART = 'ki-verfuegung';
const SPALTE = 'liste:' + LISTE + ':' + ART + ':basicDecision';
const KENNUNG = BEREICH + '.' + LISTE + '[' + ART + '].basicDecision';
const WERT = 'untersagung';
const BLATT = 'notar';   // steht in jeder Fassung; die Zeile mit der Spalte legt `offen` hinein, damit die Probe an keinem ausgelieferten Blatt hängt

async function offen(htmlPfad) {
  const k = ladeKern(Object.assign({ produkt: 'privat-de' }, htmlPfad ? { htmlPfad, backen: true } : {}));
  await k.V.depotAnlegen('Probe-Passwort-2026');
  k.V.akteurSelbstErklaeren('Erna Mustermann');
  k.V.listenEintragHinzufuegen(BEREICH, LISTE, { instrument: ART, basicDecision: WERT });
  k.V.SITUATION_BY_ID[BLATT].bloecke[0].eintraege.push({ quelle: BEREICH, feld: SPALTE });
  const def = k.V.kennungFeldDef(KENNUNG);
  k.label = def.optionen.find((o) => o.wert === WERT).label;
  return k;
}
const steht = (k, x) => { const s = typeof x === 'string' ? x : (JSON.stringify(x) || ''); return s.includes(k.label) || s.includes('"' + WERT + '"'); };
const anfrage = () => ({
  modulTyp: 'anfrage', anfrageVersion: 1, von: 'Beispielklinik', zweck: 'Aufnahme', grundlage: 'Einwilligung', vorgang: 'P-1',
  gueltigBis: '2099-12-31', felder: [{ kennung: KENNUNG, zweck: 'Aufnahme', pflicht: true }], antwort: { art: 'einmalpasswort' },
});

// Je Ausgabeweg: `geht` misst, ob die Angabe hinausgeht; `alt` nimmt im Kern genau die Prüfung dieses Wegs zurück.
const WEGE = [
  { name: 'Situationsblatt, PDF', geht: (k) => steht(k, k.V.situationModell(BLATT)),
    alt: ['if (qF && angabeNachKennungSensibel(qF, eintrag.quelle, eintrag.feld)', 'if (qF && feldIstSensibel(Object.assign({}, qF, { id: eintrag.feld }), eintrag.quelle)'] },
  { name: 'Situationsblatt, Druck', geht: (k) => { k.V.renderSituation(k.V.SITUATION_BY_ID[BLATT], { druck: true }); return steht(k, k.document.getElementById('content').innerHTML); },
    alt: ['return angabeNachKennungSensibel(qF, quelle, feld);', 'return feldIstSensibel(Object.assign({}, qF, { id: feld }), quelle);'] },
  { name: 'Datensatz', geht: (k) => steht(k, k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, {})),
    alt: ['fdef && angabeNachKennungSensibel(fdef, e.quelle, e.feld)', 'fdef && feldIstSensibel(Object.assign({}, fdef, { id: e.feld }), e.quelle)'] },
  { name: 'Antwort auf eine Anfrage', geht: (k) => steht(k, k.V.anfrageAntwortDatensatz(anfrage())),
    alt: ['fdef && angabeNachKennungSensibel(fdef, e.quelle, e.feld)', 'fdef && feldIstSensibel(Object.assign({}, fdef, { id: e.feld }), e.quelle)'] },
  { name: 'Ansicht der Anfrage (als geschützt genannt)', geht: (k) => { const a = k.V.anfrageAbgleich(anfrage()); return a.vorhanden.length === 1 && !a.vorhanden[0].sensibel && a.vollstaendigMitVorgaben; },
    alt: ['return !!def && angabeNachKennungSensibel(def, bereich, sel ? sel.feldId : def.id);', 'return !!def && feldIstSensibel(def, bereich);'] },
  { name: 'Übersicht vor dem Senden (vorausgewählt)', geht: (k) => k.V.exportUebersichtModell(null, null, [KENNUNG]).enthalten.length === 1,
    alt: ['if (nothingLeft || angabeNachKennungSensibel(f, s.id, sel.feldId)) zurueck', 'if (nothingLeft || feldIstSensibel(Object.assign({}, f, { id: sel.feldId }), s.id)) zurueck'] },
  { name: 'Format nach Zuordnung', geht: (k) => steht(k, k.V.baueAusMapping(BEREICH, [{ feld: SPALTE, ziel: 'w', listenwerte: true }], { sprachfrei: true })) || !!k.V.baueAusMapping(BEREICH, [{ feld: SPALTE, ziel: 'w', listenwerte: true }], {}).w,
    alt: ['if (!sensibelOk && angabeNachKennungSensibel(def, sektorId, m.feld)) continue;', 'if (!sensibelOk && feldIstSensibel(def, sektorId)) continue;'] },
];

test('[Einzelkennung·Geschützte Liste] je Ausgabeweg: offen geht die Spalte mit, mit geschützter Liste nicht', async () => {
  const k = await offen();
  for (const w of WEGE) assert.equal(w.geht(k), true, 'Gegenprobe ohne Schutz: ' + w.name);
  k.V.sensibelFeldSetzen(BEREICH, LISTE, true);
  for (const w of WEGE) assert.equal(w.geht(k), false, 'Liste geschützt: ' + w.name);
  k.V.sensibelFeldSetzen(BEREICH, SPALTE, false);
  for (const w of WEGE) assert.equal(w.geht(k), false, 'Liste geschützt, Spalte für sich freigegeben: ' + w.name);
});

test('[Einzelkennung·Geschützte Liste·Rot-Beweis] fehlt die Prüfung an einem Weg, geht die Angabe dort hinaus', async () => {
  const quelle = fs.readFileSync(KERN, 'utf8');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-einzelkennung-'));
  try {
    for (const w of WEGE) {
      assert.equal(quelle.split(w.alt[0]).length, 2, 'die Prüfung steht genau einmal im Kern: ' + w.name);
      const datei = path.join(ordner, 'kern.html');
      fs.writeFileSync(datei, quelle.replace(w.alt[0], () => w.alt[1]));
      const k = await offen(datei);
      k.V.sensibelFeldSetzen(BEREICH, LISTE, true);
      assert.equal(w.geht(k), true, 'ohne die Prüfung geht die Angabe hinaus: ' + w.name);
    }
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Einzelkennung·Geschützte Liste·Datensatz] die zurückgehaltene Angabe wird gezählt und verschwindet nicht still; ein Aufruf mit `sensibel` trägt sie', async () => {
  const k = await offen();
  k.V.sensibelFeldSetzen(BEREICH, LISTE, true);
  const ds = k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, {});
  assert.equal(ds.zurueckgehalten.sensibel, 1);
  assert.equal(steht(k, k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, { sensibel: true })), true);
});

test('[Einzelkennung·Geschützte Liste·Freigabe] hakt die Person die Spalte in der Übersicht an, geht sie für diese eine Ausgabe mit, danach nicht mehr', async () => {
  const k = await offen();
  k.V.sensibelFeldSetzen(BEREICH, LISTE, true);
  const m = k.V.exportUebersichtModell(null, null, [KENNUNG]);
  assert.equal(m.zurueckgehalten.length, 1, 'die Übersicht nennt die Angabe als zurückgehalten');
  assert.equal(m.zurueckgehalten[0].nutzerMarkiert, true, 'mit dem Grund: von der Person geschützt');
  const senden = async (gewaehlt) => {
    let aus = null;
    await k.V.exportAuswahlEphemerAnwenden(m.zurueckgehalten, new Set(gewaehlt), (o) => { aus = k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, o); });
    return steht(k, aus);
  };
  assert.equal(await senden([BEREICH + '/' + SPALTE]), true, 'angehakt: geht mit');
  assert.equal(await senden([]), false, 'nicht angehakt: bleibt zurück');
  assert.equal(steht(k, k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, {})), false, 'nach der Ausgabe gilt der Schutz wieder');
  let fest = null;
  const ds = () => k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, {});
  await k.V.exportAuswahlEphemerAnwenden(m.zurueckgehalten, new Set([BEREICH + '/' + SPALTE]), (o) => { fest = o._auswahl; });
  assert.equal(steht(k, fest(ds)), true, 'ein PDF, das erst nach dem Dialog entsteht, trägt die angehakte Angabe');
  assert.equal(steht(k, ds()), false, 'außerhalb der weitergereichten Auswahl gilt der Schutz');
  await k.V.exportAuswahlEphemerAnwenden(m.zurueckgehalten, new Set(), (o) => { fest = o._auswahl; });
  assert.equal(steht(k, fest(ds)), false, 'nicht angehakt: auch nach dem Dialog nicht');
  await assert.rejects(k.V.exportAuswahlEphemerAnwenden(m.zurueckgehalten, new Set([BEREICH + '/' + SPALTE]), () => { throw new Error('Abbruch'); }));
  assert.equal(steht(k, k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, {})), false, 'auch nach einem Abbruch');
});

test('[Einzelkennung·Geschützte Liste·Freigabe] schützt die Person die Liste erst während der Ausgabe, bleibt die vorher gewählte Spalte zurück', async () => {
  const k = await offen();
  const ds = () => k.V.zusammenstellungDatensatz([KENNUNG], { id: 'probe', titel: 'Probe' }, {});
  const m = k.V.exportUebersichtModell(null, null, [KENNUNG]);
  let vorher = null, nachher = null;
  await k.V.exportAuswahlEphemerAnwenden(m.enthalten, new Set([BEREICH + '/' + SPALTE]), () => {
    vorher = steht(k, ds()); k.V.sensibelFeldSetzen(BEREICH, LISTE, true); nachher = steht(k, ds());
  });
  assert.deepEqual([vorher, nachher], [true, false]);
});

test('[Einzelkennung·Geschützte Liste·Klasse] jede Listen-Spalte des Katalogs bleibt zurück, wenn die Person die Liste schützt, auch bei freigegebener Spalte; eine ab Werk geschützte Liste ohne Entscheidung der Person hält eine freigegebene Spalte nicht fest', async () => {
  const { V } = await offen();
  const zurueck = (kennung) => { const ds = V.zusammenstellungDatensatz([kennung], { id: 'probe', titel: 'Probe' }, {}); return !!(ds && ds.zurueckgehalten && ds.zurueckgehalten.sensibel); };
  let geprueft = 0, abWerk = 0; const hinaus = [], fest = [];
  for (const s of V.bereicheAlle()) for (const sek of s.sektionen || []) for (const f of sek.felder || []) {
    if (f.typ !== 'liste' || !Array.isArray(f.unterFelder)) continue;
    for (const u of f.unterFelder) {
      const feld = 'liste:' + f.id + ':*:' + u.id, kennung = V.kennungAusSelektor(s.id, feld);
      if (!kennung || !V.kennungFeldDef(kennung)) continue;
      geprueft++;
      V.getData().sensibelFelder = { [s.id]: { [f.id]: true, [feld]: false } };
      if (!zurueck(kennung)) hinaus.push(kennung);
      if (f.sensibel) { abWerk++; V.getData().sensibelFelder = { [s.id]: { [feld]: false } }; if (zurueck(kennung)) fest.push(kennung); }
    }
  }
  V.getData().sensibelFelder = {};
  assert.ok(geprueft >= 100 && abWerk > 0, 'Spalten gefunden: ' + geprueft + ', davon in ab Werk geschützten Listen: ' + abWerk);
  assert.deepEqual(hinaus.slice(0, 5), [], hinaus.length + ' von ' + geprueft + ' Spalten gehen trotz geschützter Liste hinaus');
  assert.deepEqual(fest.slice(0, 5), [], fest.length + ' freigegebene Spalten bleiben zurück');
});
