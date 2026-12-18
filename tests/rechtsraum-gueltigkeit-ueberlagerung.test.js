'use strict';
/* U2-ADR-314 — die Rechtsraum-Überlagerung für den Gültigkeits-Vorschlag.

   Wörtlicher Spiegel von U2-ADR-307 (Fristen), aus DEMSELBEN Slot gelesen: ein Rechtsraum
   ist eine Sache, nicht zwei Module.

   DAS MODUL TRÄGT DIE ZAHL, DER KERN RECHNET. Ein Regelname aus einer geschlossenen
   Ein-Eintrags-Liste wäre für ein neues Land wirkungslos — dann wäre der Rechtsraum kein
   Andockpunkt, sondern ein Antragsformular. `monate` ist darum eine Zahl, keine Kennung.

   QUELLE IST PFLICHT. Der Schutzzweck der geschlossenen Liste bleibt: sie schützte gegen
   RATEN, und eine Zahl mit Fundstelle rät nicht.

   OHNE MODUL BYTE-GLEICH WIE HEUTE. Das ist die nicht verhandelbare Auflage, und die erste
   Probe hält sie fest. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
// Die Regel am Feld prüft diese Datei an einem erfundenen Rechtsraum (U2-ADR-531), in jeder Fassung gleich; der deutsche Inhalt der Regel
// steht in einer eigenen, im öffentlichen Zuschnitt zurückgehaltenen Probe.
const { erfundenePassregelAndocken } = require('./helfer/erfundene-passregel.js');

const KENNUNG = 'mobility.passportValidUntil';

/* Dasselbe Vorgehen wie tests/m1-gueltigkeit-eingabe.test.js: ein leeres Depot, dann die
   zwei Daten setzen, von denen die eingebaute Regel rechnet. Bei Ausstellung 29 Jahre alt
   → zehn Jahre. */
function frischMitPass() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { birthDate: '1990-05-04' });
  d.sektoren.mobility = Object.assign({}, d.sektoren.mobility, { passportIssuedOn: '2020-03-02' });
  V.setData(d);
  return V;
}

test('[Gültigkeit·LEERFALL] ohne Modul rechnet der Weg aus der Felddefinition unverändert', () => {
  const V = frischMitPass();
  const p = erfundenePassregelAndocken(V);
  try {
    V.rechtsraumFristUeberlagerungSetzen(null);
    const vorher = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
    V.rechtsraumFristUeberlagerungSetzen({ felder: { [KENNUNG]: { gueltigkeitVorschlag: { ausFeld: 'passportIssuedOn', monate: 60, quelle: 'PRÜF-FIXTURE' } } } });
    V.rechtsraumFristUeberlagerungSetzen(null);
    assert.equal(vorher, '2027-03-02', 'ohne geladenes Rechtsraum-Modul gilt die Regel am Feld (erfundener Rechtsraum: 84 Monate)');
    assert.equal(V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil'), vorher,
      'nach Laden und Entladen eines Moduls bleibt der Vorschlag byte-gleich: die nicht verhandelbare Auflage');
  } finally { p.zurueck(); }
});

test('[Gültigkeit·Überlagerung] ein Modul mit `monate` ändert den Vorschlag', () => {
  const V = frischMitPass();
  V.rechtsraumFristUeberlagerungSetzen({
    felder: { [KENNUNG]: { gueltigkeitVorschlag: { ausFeld: 'passportIssuedOn', monate: 60, quelle: 'PRÜF-FIXTURE' } } },
  });
  const nachher = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(nachher, '2025-03-02',
    'fünf Jahre ab 2020-03-02 ergeben 2025-03-02 — der Kern rechnet die Zahl des Moduls, '
    + 'nicht seine eigene');
});

test('[Gültigkeit·Rückweg] nach dem Entladen gilt wieder der eingebaute Stand', () => {
  const V = frischMitPass();
  V.rechtsraumFristUeberlagerungSetzen(null);
  const vorher = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen({
    felder: { [KENNUNG]: { gueltigkeitVorschlag: { ausFeld: 'passportIssuedOn', monate: 60, quelle: 'PRÜF-FIXTURE' } } },
  });
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil'), vorher,
    'nach dem Entladen bleibt etwas vom Modul stehen');
});

test('[Gültigkeit·ROT] ohne `quelle` wird die Angabe verworfen, der eingebaute Stand bleibt', () => {
  const V = frischMitPass();
  const eingebaut = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen({
    felder: { [KENNUNG]: { gueltigkeitVorschlag: { ausFeld: 'passportIssuedOn', monate: 60 } } },
  });
  const nachher = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(nachher, eingebaut,
    'eine Dauer OHNE Fundstelle hat gegriffen. Der Schutzzweck der geschlossenen Regel-Liste '
    + 'war, gegen Raten zu schützen — eine Zahl ohne Quelle ist geraten, und sie ist gefährlicher '
    + 'als der Regelname, den sie ablöst: sie sieht aus wie eine Aussage');
});

test('[Gültigkeit·ROT] eine unsinnige Monatszahl wird verworfen', () => {
  const V = frischMitPass();
  const eingebaut = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  for (const monate of [0, -12, 1.5, '60', null, 99999]) {
    V.rechtsraumFristUeberlagerungSetzen({
      felder: { [KENNUNG]: { gueltigkeitVorschlag: { ausFeld: 'passportIssuedOn', monate, quelle: 'PRÜF-FIXTURE' } } },
    });
    assert.equal(V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil'), eingebaut,
      'die Monatszahl ' + JSON.stringify(monate) + ' hat gegriffen');
  }
  V.rechtsraumFristUeberlagerungSetzen(null);
});

test('[Gültigkeit·Gegenprobe] eine Überlagerung unter der falschen Kennungsform greift nicht', () => {
  /* Derselbe Rot-Beweis wie bei den Fristen: wäre der Leser gegenüber der Kennung
     gleichgültig, träfen die 17 doppelt vergebenen UnterFeld-IDs einander gegenseitig. */
  const V = frischMitPass();
  const eingebaut = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen({
    felder: { 'passportValidUntil': { gueltigkeitVorschlag: { ausFeld: 'passportIssuedOn', monate: 60, quelle: 'PRÜF-FIXTURE' } } },
  });
  const nachher = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(nachher, eingebaut,
    'eine Überlagerung unter der bloßen `feldId` hat gegriffen — dann ist die Kennungsform '
    + 'wirkungslos und zwei Felder gleichen Namens überschreiben einander');
});

test('[Gültigkeit·Positivkontrolle] der Prüfer nimmt eine vollständige Angabe wirklich an', () => {
  /* Ohne diese Probe wären die vier Rot-Beweise oben auch dann grün, wenn der Prüfer
     ALLES verwürfe — dann prüften sie nichts als ihre eigene Wirkungslosigkeit. */
  const { V } = ladeKern();
  const r = V.feldGueltigkeitVorschlagPruefen({ ausFeld: 'x', monate: 60, quelle: '§ Prüf' });
  assert.ok(r.regel, 'der Prüfer verwirft eine vollständige Angabe');
  assert.equal(r.verworfen, null);
  const ohne = V.feldGueltigkeitVorschlagPruefen({ ausFeld: 'x', monate: 60 });
  assert.equal(ohne.regel, null);
  assert.equal(ohne.verworfen, '(ohne quelle)', 'das Verworfene wird BENANNT, nicht verschluckt');
});

test('[Gültigkeit·aus der Felddefinition] Dauer und Altersstufe kommen aus der Felddefinition (erfundener Rechtsraum), nicht aus dem Kern', () => {
  /* Nachfolge-ADR zu U2-ADR-314 (U2-ADR-531): die Regel steht als Zahlen mit Quelle am Feld des Bereich-Templates; der Kern rechnet nur. */
  const V = frischMitPass();
  const p = erfundenePassregelAndocken(V);
  try {
    V.rechtsraumFristUeberlagerungSetzen(null);
    const ueber = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
    const d = V.getData();
    d.sektoren.identity = Object.assign({}, d.sektoren.identity, { birthDate: '2005-01-10' });
    d.sektoren.mobility = Object.assign({}, d.sektoren.mobility, { passportIssuedOn: '2020-06-01' });
    V.setData(d);
    const unter = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
    assert.equal(ueber, '2027-03-02', '84 Monate ab 2020-03-02');
    assert.equal(unter, '2023-06-01', '36 Monate ab 2020-06-01');
    const regel = V._feldGueltigkeitRegel('mobility', 'passportValidUntil');
    assert.deepEqual(
      { monate: regel.monate, altersgrenzeJahre: regel.altersgrenzeJahre, monateUnterGrenze: regel.monateUnterGrenze, quelle: regel.quelle },
      { monate: 84, altersgrenzeJahre: 16, monateUnterGrenze: 36, quelle: p.regel.quelle });
  } finally { p.zurueck(); }
});

test('[Gültigkeit·Kern ohne Zahl] die Rechenfunktionen tragen keine Dauer und keine Altersgrenze', () => {
  const { V } = ladeKern();
  for (const fn of [V.feldGueltigkeitVorschlag, V._gueltigkeitVorschlagMonate, V._feldGueltigkeitRegel]) {
    const quelltext = String(fn).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(quelltext, /\b(24|72|120|6|10)\b/, 'eine Dauer oder Altersgrenze steht wieder im Kern: ' + fn.name);
  }
  assert.equal(V.FELD_VORSCHLAG_REGELN, undefined, 'die geschlossene Regel-Liste mit dem Namen ausweisdauer ist zurück');
});

const ALTERSSTUFE_PRUEF = { ausFeld: 'passportIssuedOn', monate: 120, altersgrenzeJahre: 18, monateUnterGrenze: 60, quelle: 'PRÜF-FIXTURE' };

test('[Gültigkeit·Altersstufe·Überlagerung] ein Modul bringt eine eigene Altersstufe, der Kern rechnet sie', () => {
  const V = frischMitPass();
  V.rechtsraumFristUeberlagerungSetzen({ felder: { [KENNUNG]: { gueltigkeitVorschlag: ALTERSSTUFE_PRUEF } } });
  const erwachsen = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { birthDate: '2005-01-10' });
  d.sektoren.mobility = Object.assign({}, d.sektoren.mobility, { passportIssuedOn: '2020-06-01' });
  V.setData(d);
  const minderjaehrig = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  d.sektoren.identity.birthDate = '2002-06-02';   // am 2020-06-01 noch 17, nicht 18
  V.setData(d);
  const tagVor18 = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(erwachsen, '2030-03-02', 'bei Ausstellung 29: die Dauer über der Grenze');
  assert.equal(minderjaehrig, '2025-06-01', 'bei Ausstellung 15: die Dauer unter der Grenze aus dem Modul');
  assert.equal(tagVor18, '2025-06-01', 'einen Tag vor dem 18. Geburtstag gilt noch die Dauer unter der Grenze');
});

test('[Gültigkeit·Altersstufe·Rot-Beweis] eine andere Grenze im Modul ändert das Ergebnis', () => {
  /* Hinge die Altersstufe noch an einer Zahl im Kern, bliebe das Ergebnis gleich. */
  const V = frischMitPass();
  V.rechtsraumFristUeberlagerungSetzen({ felder: { [KENNUNG]: { gueltigkeitVorschlag:
    Object.assign({}, ALTERSSTUFE_PRUEF, { altersgrenzeJahre: 30, monateUnterGrenze: 12 }) } } });
  const nachher = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(nachher, '2021-03-02', 'bei Ausstellung 29 und Grenze 30: zwölf Monate aus dem Modul');
});

test('[Gültigkeit·Altersstufe·ROT] eine halbe oder unsinnige Altersstufe wird verworfen, der eingebaute Stand bleibt', () => {
  const V = frischMitPass();
  const eingebaut = V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  const faelle = [
    { altersgrenzeJahre: 18, monateUnterGrenze: undefined },
    { altersgrenzeJahre: undefined, monateUnterGrenze: 60 },
    { altersgrenzeJahre: 0, monateUnterGrenze: 60 },
    { altersgrenzeJahre: 17.5, monateUnterGrenze: 60 },
    { altersgrenzeJahre: '18', monateUnterGrenze: 60 },
    { altersgrenzeJahre: 18, monateUnterGrenze: 0 },
    { altersgrenzeJahre: 18, monateUnterGrenze: 99999 },
  ];
  for (const f of faelle) {
    const roh = Object.assign({}, ALTERSSTUFE_PRUEF, f);
    for (const k of Object.keys(f)) if (f[k] === undefined) delete roh[k];
    V.rechtsraumFristUeberlagerungSetzen({ felder: { [KENNUNG]: { gueltigkeitVorschlag: roh } } });
    assert.equal(V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil'), eingebaut,
      'die Altersstufe ' + JSON.stringify(f) + ' hat gegriffen');
  }
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.equal(V.feldGueltigkeitVorschlagPruefen(Object.assign({}, ALTERSSTUFE_PRUEF, { monateUnterGrenze: undefined })).verworfen,
    '(altersstufe)', 'das Verworfene wird benannt');
});

test('[Gültigkeit·Altersstufe·ROT] ohne Geburtsdatum gibt es bei einer Altersstufe keinen Vorschlag', () => {
  /* Die längere Dauer anzunehmen, hieße zu raten — und für eine Person unter der Grenze zu
     lang. Leer ist die richtige Antwort. */
  const V = frischMitPass();
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { birthDate: '' });
  V.setData(d);
  assert.equal(V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil'), '');
});
