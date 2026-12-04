'use strict';
/* Probe — Herkunft je Listeneintrag (Chip) statt je Feld.
   Befund HERKUNFT-JE-FELD-NICHT-JE-EINTRAG: Ein Feld mit `codeListe` (Chips: Allergien, Dauermedikation, Diagnosen) trägt EINEN
   Herkunfts-Stempel für alle Chips. Tippt die Person nach einem Import einen Chip dazu, gilt das ganze Feld als ihres und
   die eingelesenen Chips gehen als ihre Angabe hinaus; umgekehrt gilt nach einem Import ein eigener Chip als eingelesen.
   Echte Listen (`typ: 'liste'`) stempeln schon je Eintrag (`eintragId`, `listenAenderung`); Chips bekommen dasselbe.
   Belegt:
     • [Chip·Kennung] jeder neue Chip trägt eine stabile `id`, eine vorhandene bleibt;
     • [Chip·Stempel] jeder neue, geänderte oder entfernte Chip bekommt einen eigenen Stempel mit `eintragId` und `listenAenderung`;
     • [Export·Import+Hand] eingelesene Chips gehen mit der Quelle hinaus, der von Hand dazugetippte als Angabe der Person;
     • [Export·Sub] im Sub-Depot trägt nur der Chip der Bedienerin die Vertretung, die eingelesenen nicht;
     • [Altbestand] Chips ohne `id` bekommen beim Normalisieren eine `id`, aber keinen Stempel; der Export setzt dann keine
       Herkunft am Eintrag, und der Feldstempel wird nicht auf den Chip übertragen (gekennzeichnet, nicht geraten);
     • [Wächter·Klasse] kein Schreibweg auf ein `codeListe`-Feld läuft am Chip-Vergleich vorbei. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-11-14T12:00:00Z';
const QUELLE = 'Praxis Beispielweg';   // erfunden
const FELD = ['health', 'allergiesMedicationFoodOther'];

async function frisch() {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
const ressourcen = (b, typ) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === typ);
const fullUrlVon = (b, r) => b.entry.find((e) => e.resource === r).fullUrl;
const patientUrl = (b) => b.entry.find((e) => e.resource.resourceType === 'Patient').fullUrl;
const allergieNach = (b, text) => ressourcen(b, 'AllergyIntolerance').find((r) => r.code && r.code.text === text);
const ausQuelle = (b, r) => ressourcen(b, 'Provenance').some((p) => p.target.some((t) => t.reference === fullUrlVon(b, r))
  && p.agent.some((a) => a.type.coding[0].code === 'author' && a.who.display === QUELLE));

test('[Chip·Kennung] jeder neue Chip trägt eine id, eine vorhandene bleibt', async () => {
  const { V } = await frisch();
  V.sektorFeldSetzen(...FELD, [{ text: 'A' }, { id: 'fest-1', text: 'B' }]);
  const chips = V.getData().sektoren.health.allergiesMedicationFoodOther;
  assert.ok(chips[0].id, 'neuer Chip ohne id');
  assert.equal(chips[1].id, 'fest-1');
});

test('[Chip·Stempel] je Chip ein Stempel mit eintragId und listenAenderung', async () => {
  const { V } = await frisch();
  V.sektorFeldSetzen(...FELD, [{ text: 'A' }, { text: 'B' }]);
  const [a, b] = V.getData().sektoren.health.allergiesMedicationFoodOther;
  V.sektorFeldSetzen(...FELD, [{ id: a.id, text: 'A', dosis: 'x' }]);   // A geändert, B entfernt
  const kette = V.liesUrheberschaft(...FELD);
  const je = (id, art) => kette.filter((s) => s.eintragId === id && s.listenAenderung === art).length;
  assert.equal(je(a.id, 'neu'), 1);
  assert.equal(je(b.id, 'neu'), 1);
  assert.equal(je(a.id, 'geaendert'), 1);
  assert.equal(je(b.id, 'entfernt'), 1);
  assert.equal(V._eintragStempel(...FELD, a.id).listenAenderung, 'geaendert');
});

test('[Export·Import+Hand] eingelesene Chips mit Quelle, der dazugetippte als Angabe der Person', async () => {
  const { V } = await frisch();
  V.sektorFeldSetzen(...FELD, [{ text: 'Eingelesen1' }, { text: 'Eingelesen2' }], { eingabeArt: 'import', quelle: QUELLE });
  const vorher = V.getData().sektoren.health.allergiesMedicationFoodOther;
  V.sektorFeldSetzen(...FELD, vorher.concat([{ text: 'VonHand' }]));
  const b = JSON.parse(JSON.stringify(V.fhirIpsBundle(JETZT, { sensibel: true })));
  const pat = patientUrl(b);
  for (const t of ['Eingelesen1', 'Eingelesen2']) {
    const r = allergieNach(b, t);
    assert.ok(!(r.asserter && r.asserter.reference === pat), t + ' geht als Angabe der Person hinaus');
    assert.ok(ausQuelle(b, r), t + ' ohne Provenance der Quelle');
  }
  const hand = allergieNach(b, 'VonHand');
  assert.equal(hand.asserter.reference, pat);
  assert.ok(!ausQuelle(b, hand), 'der Handeintrag gilt als eingelesen');
});

test('[Export·Sub] im Sub-Depot trägt nur der Chip der Bedienerin die Vertretung', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('anker-pw');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Depot Kind', inhaberin: 'Kind Beispiel', verwaltungsTyp: 'verwaltet' }, 'sub-pw');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'sub-pw');
  V.subKontextBetreten(e.depotUUID);
  V.sektorFeldSetzen(...FELD, [{ text: 'Eingelesen' }], { eingabeArt: 'import', quelle: QUELLE });
  V.sektorFeldSetzen(...FELD, V.getData().sektoren.health.allergiesMedicationFoodOther.concat([{ text: 'VonBedienerin' }]));
  const chips = V.getData().sektoren.health.allergiesMedicationFoodOther;
  const st = (t) => V._eintragStempel(...FELD, chips.find((c) => c.text === t).id);
  assert.equal(st('VonBedienerin').eigenschaft, 'unter-vollmacht');
  // Die Art der Vollmacht steht eingefroren im Stempel (Stand beim Eintragen, nicht beim Lesen); Schlüssel aus RECHTSGRUNDLAGEN_VERTRETUNG oder null.
  assert.ok('vertretungsArt' in st('VonBedienerin'), 'Stempel ohne vertretungsArt');
  assert.equal(st('Eingelesen').eingabeArt, 'import');
  assert.notEqual(st('Eingelesen').listenAenderung, undefined);
});

test('[Altbestand] Chips ohne id: id ja, Stempel nein, keine geratene Herkunft im Export', async () => {
  const { V } = await frisch();
  // Altform: Chips ohne id, ein Feldstempel ohne eintragId (Stand vor dem Umbau).
  const d = V.getData();
  d.sektoren.health = d.sektoren.health || {};
  d.sektoren.health.allergiesMedicationFoodOther = [{ text: 'Alt1' }, { text: 'Alt2' }];
  d.urheberschaft = d.urheberschaft || {};
  d.urheberschaft.health = d.urheberschaft.health || {};
  d.urheberschaft.health.allergiesMedicationFoodOther = [{ akteur: 'x', eigenschaft: 'selbst', eingabeDurchName: 'Tester', zeitpunkt: '2026-01-01T00:00:00Z' }];
  V.depotNormalisieren();
  const chips = V.getData().sektoren.health.allergiesMedicationFoodOther;
  for (const c of chips) {
    assert.ok(c.id, 'Altchip ohne id nach dem Normalisieren');
    assert.equal(V._eintragStempel(...FELD, c.id), null, 'Altchip mit erfundenem Stempel');
  }
  const b = JSON.parse(JSON.stringify(V.fhirIpsBundle(JETZT, { sensibel: true })));
  for (const t of ['Alt1', 'Alt2']) {
    const r = allergieNach(b, t);
    assert.equal(r.asserter, undefined, t + ': Herkunft geraten (asserter)');
    assert.equal(r.recorder, undefined, t + ': Herkunft geraten (recorder)');
    assert.equal(r.verificationStatus.coding[0].code, 'confirmed', 'die Angabe bleibt bestätigt');
  }
});

test('[Altbestand·stabil] dieselbe Datei ergibt über zwei Ladewege dieselben Kennungen; ein anderes Depot andere; der Inhalt geht nicht ein', async () => {
  const kennungen = async (depotKennung, inhalt) => {
    const { V } = await frisch();
    Object.assign(V.getData().sektoren, JSON.parse(JSON.stringify(inhalt)));
    V._chipKennungenNachtragen(V.getData(), depotKennung);
    const h = V.getData().sektoren.health;
    return [...h.allergiesMedicationFoodOther, ...h.medicationOngoing].map((c) => c.id);
  };
  const alt = { health: { allergiesMedicationFoodOther: [{ text: 'Alt1' }, { text: 'Alt1' }], medicationOngoing: [{ text: 'M' }] } };
  const erster = await kennungen('depot-a', alt);
  assert.deepEqual(await kennungen('depot-a', alt), erster, 'zwei Ladewege, verschiedene Kennungen für denselben Altbestand');
  assert.equal(new Set(erster).size, erster.length, 'zwei gleiche Chips an verschiedenen Stellen teilen eine Kennung');
  for (const k of erster) assert.match(k, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'UUID Version 8: ' + k);
  const andersDepot = await kennungen('depot-b', alt);
  for (const k of andersDepot) assert.ok(!erster.includes(k), 'zwei Depots leiten dieselbe Kennung her: ' + k);
  const andererInhalt = { health: { allergiesMedicationFoodOther: [{ text: 'Anders' }, { text: 'Auch anders' }], medicationOngoing: [{ text: 'X' }] } };
  assert.deepEqual(await kennungen('depot-a', andererInhalt), erster, 'die Kennung verrät den Inhalt');
  // Ohne depotUUID (Einlesen eines fremden Depots) bleibt die Kennung zufällig, Version 4.
  for (const k of await kennungen(undefined, alt)) assert.match(k, /^[0-9a-f]{8}-[0-9a-f]{4}-4/);
  // Neue Chips beim Schreiben bleiben zufällig (Version 4).
  const { V } = await frisch();
  V.sektorFeldSetzen(...FELD, [{ text: 'Neu' }]);
  assert.match(V.getData().sektoren.health.allergiesMedicationFoodOther[0].id, /^[0-9a-f]{8}-[0-9a-f]{4}-4/);
});

/* [Altbestand·Weg]: Wirft der Fehlerweg der Migration selbst (hier console.error), läuft der Ladeweg nicht bis zu seinem
   Ende. Die depotUUID darf dann nicht stehen bleiben: das nächste Depot, das ohne Ladeweg normalisiert wird (Einlesen eines
   fremden Depots), bekäme sonst Kennungen aus der alten depotUUID. Den Wurf der Migration erzeugt tests/import-a6-helfer.js. */
test('[Altbestand·Weg] nach einem Wurf beim Laden trägt das nächste Depot nicht die alte Kennung', async () => {
  const A6 = require('./import-a6-helfer.js');
  const schreiber = (await frisch()).V;
  schreiber.getData().zzProbeMigrationWurf = true;
  const umschlag = await schreiber.depotSerialisieren();
  const { V } = A6.kernMitWurf();
  const fehlerAusgabe = console.error;
  console.error = () => { throw new Error('zz-probe-fehlerweg-wirft'); };
  let geworfen = null;
  try { await V.depotLaden(umschlag, 'pw'); } catch (e) { geworfen = e; } finally { console.error = fehlerAusgabe; }
  assert.ok(geworfen, 'der Fehlerweg hat nicht geworfen; die Probe prüft dann nichts');
  const fremd = { schemaVersion: V.SCHEMA_VERSION_AKTUELL, sektoren: { health: { allergiesMedicationFoodOther: [{ text: 'A' }] } }, menschen: [] };
  assert.equal(V._migrationVersuchen(fremd).ok, true);
  const id = fremd.sektoren.health.allergiesMedicationFoodOther[0].id;
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4/, 'die Kennung ist aus der depotUUID des vorigen Ladewegs hergeleitet (v8), nicht zufällig (v4)');
});

test('[Altbestand·doppelt] eine Kennung, die in derselben Liste zweimal steht, wird neu vergeben, nicht verschmolzen', async () => {
  for (const depotKennung of ['depot-a', undefined]) {
    const { V } = await frisch();
    Object.assign(V.getData().sektoren, { health: { allergiesMedicationFoodOther: [{ id: 'gleich', text: 'A' }, { id: 'gleich', text: 'B' }] } });
    V._chipKennungenNachtragen(V.getData(), depotKennung);
    const chips = V.getData().sektoren.health.allergiesMedicationFoodOther;
    assert.equal(chips.length, 2, 'ein Chip verloren');
    assert.equal(chips[0].id, 'gleich', 'die erste Kennung bleibt');
    assert.notEqual(chips[1].id, 'gleich', 'die doppelte Kennung bleibt stehen');
    assert.deepEqual(chips.map((c) => c.text), ['A', 'B'], 'der Inhalt bleibt');
  }
});

/* [Wächter·Klasse]: jedes codeListe-Feld des Katalogs stempelt beim Schreiben je Chip. Dazu statisch: der Kern schreibt einen
   Bereichswert nur an zwei Stellen in data.sektoren — in sektorFeldSetzen (das den Chip-Vergleich trägt) und in _listeOder
   (Listen, die schon je Eintrag stempeln). Ein dritter Schreibweg fiele hier auf. */
const fs = require('node:fs');
const path = require('node:path');
function codeListeFelder(V) {
  const aus = [];
  for (const sek of V.SEKTOREN) for (const sektion of (sek.sektionen || [])) for (const f of (sektion.felder || [])) {
    const def = V.feldDefFuer(sek.id, f.id);
    if (def && def.codeListe && def.typ !== 'liste') aus.push([sek.id, f.id]);
  }
  return aus;
}
async function chipFehler(k) {
  const { V } = k;
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  const felder = codeListeFelder(V);
  assert.ok(felder.length >= 3, 'Vorbedingung: der Katalog kennt Chip-Felder (' + felder.length + ')');
  const fehler = [];
  for (const [s, f] of felder) {
    try { V.sektorFeldSetzen(s, f, [{ text: 'Eins' }, { text: 'Zwei' }]); } catch (e) { fehler.push(s + '.' + f + ': ' + e.message); continue; }
    const chips = V.getData().sektoren[s] && V.getData().sektoren[s][f];
    if (!Array.isArray(chips)) continue;   // ein Feld mit laeuftAb/giltAb liegt nicht im Bereich
    for (const c of chips) {
      if (!c.id) fehler.push(s + '.' + f + ': Chip ohne id');
      else if (!V._eintragStempel(s, f, c.id)) fehler.push(s + '.' + f + ': Chip ohne eigenen Stempel');
    }
  }
  return fehler;
}
test('[Wächter·Klasse] jedes codeListe-Feld stempelt beim Schreiben je Chip', async () => {
  assert.deepEqual(await chipFehler(ladeKern()), []);
});
test('[Wächter·Klasse] der Kern schreibt Bereichswerte nur über sektorFeldSetzen und _listeOder', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zeilen = kern.split('\n');
  const stellen = [];
  let fn = '';
  zeilen.forEach((z) => {
    const m = /^function ([A-Za-z0-9_$]+)\s*\(/.exec(z);
    if (m) fn = m[1];
    if (/\bdata\.sektoren\[[^\]]+\]\[[^\]]+\]\s*=[^=]/.test(z)) stellen.push(fn);
  });
  assert.deepEqual([...new Set(stellen)].sort(), ['_listeOder', 'sektorFeldSetzen'], 'ein neuer Schreibweg in data.sektoren muss den Chip-Vergleich tragen');
});
/* Rot-Beweis: ein Kern, dessen Setter den Chip-Vergleich überspringt (der Stand vor dem Fix), fällt am Laufzeit-Wächter an jedem
   Feld auf; ein gepflanzter dritter Schreibweg trifft das statische Muster. */
const os = require('node:os');
function gepflanzterKern() {
  const original = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const anker = '  if (_def && _def.codeListe && Array.isArray(wert)) {';
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: der Anker steht genau einmal');
  const tmp = path.join(os.tmpdir(), 'herkunft-je-chip-probe-' + process.pid + '.html');
  fs.writeFileSync(tmp, original.replace(anker, '  if (false) {'));
  try { return ladeKern({ htmlPfad: tmp, backen: true }); } finally { fs.rmSync(tmp, { force: true }); }
}
test('[Wächter·Klasse · Rot-Beweis] ein Setter ohne Chip-Vergleich und ein dritter Schreibweg fallen auf', async () => {
  const fehler = await chipFehler(gepflanzterKern());
  assert.ok(fehler.length >= 3 && fehler.every((f) => /Chip ohne id/.test(f) || /ohne eigenen Stempel/.test(f)), fehler.join(' | '));
  const gepflanzt = '  data.sektoren[s][f] = w;';
  assert.ok(/\bdata\.sektoren\[[^\]]+\]\[[^\]]+\]\s*=[^=]/.test(gepflanzt));
});

/* Stufe 104 (Wort der Abstimmung 28.11.2026 zum Neuaufsatz 103 → 104): die Stufe ist wiederholbar ohne Wirkung, lässt bei
   einem Fehler das Depot unverändert, und ein Depot auf 100 läuft die ganze Kette bis 104 durch, ohne dass sich eine Angabe
   ändert. Die Depots sind konstruiert wie in tests/fixtures/migrations-stufen.js. Das Ziel der Kette ist die aktuelle Stufe
   (V.SCHEMA_VERSION_AKTUELL), nicht 104: jede spätere Stufe läuft hinter 104 weiter, und die Probe hält nur, was 104 tut. */
const { basis } = require('./fixtures/migrations-stufen.js');
const altChips = () => ({
  allergiesMedicationFoodOther: [{ text: 'Alt1' }, { id: 'fest-1', text: 'Alt2' }],
  chronicConditionsDiagnoses: [{ text: 'Diagnose alt' }],
});

test('[Stufe104·Wiederholbar] ein zweiter Lauf vergibt keine neue id und ändert nichts', () => {
  const { V } = ladeKern();
  const einmal = V.depotNormalisieren(JSON.parse(JSON.stringify(basis(103, { health: altChips() }))));
  const vorher = JSON.parse(JSON.stringify(einmal));
  const zweimal = V.depotNormalisieren(einmal);
  assert.equal(zweimal.schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.deepEqual(zweimal.sektoren.health, vorher.sektoren.health, 'der zweite Lauf hat die Chips verändert');
  assert.ok(vorher.sektoren.health.allergiesMedicationFoodOther[0].id, 'erster Lauf ohne id');
});

test('[Stufe104·Fehler] wirft ein Chip beim Nachtragen, bleibt jedes Chip-Feld unverändert', () => {
  const { V } = ladeKern();
  const d = basis(103, { health: { allergiesMedicationFoodOther: [{ text: 'Alt1' }], chronicConditionsDiagnoses: [] } });
  // Ein Chip, der erst beim Kopieren seiner Felder wirft (Object.assign liest den Getter), im zweiten Feld.
  const kaputt = {};
  Object.defineProperty(kaputt, 'text', { enumerable: true, get() { throw new Error('Chip nicht lesbar'); } });
  d.sektoren.health.chronicConditionsDiagnoses.push(kaputt);
  assert.throws(() => V.depotNormalisieren(d), /Chip nicht lesbar/);
  assert.equal(d.sektoren.health.allergiesMedicationFoodOther.length, 1);
  assert.equal('id' in d.sektoren.health.allergiesMedicationFoodOther[0], false, 'das erste Feld wurde vor dem Fehler schon geschrieben');
});

test('[Stufe104·Kette] ein Depot auf 100 läuft über 104 bis zur aktuellen Stufe, die Angaben bleiben gleich', () => {
  const { V } = ladeKern();
  const alt = basis(100, { health: altChips() });
  const neu = V.depotNormalisieren(JSON.parse(JSON.stringify(alt)));
  assert.equal(neu.schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  const ohneId = (l) => l.map(({ id, ...rest }) => rest);
  for (const f of Object.keys(alt.sektoren.health)) {
    assert.deepEqual(ohneId(neu.sektoren.health[f]), ohneId(alt.sektoren.health[f]), f + ': Angabe verändert');
    for (const c of neu.sektoren.health[f]) assert.equal(typeof c.id, 'string', f + ': Chip ohne id');
  }
  assert.equal(neu.sektoren.health.allergiesMedicationFoodOther[1].id, 'fest-1', 'vorhandene id ersetzt');
  assert.deepEqual(neu.menschen, alt.menschen);
});

/* [Stufe104·Erhalt] (29.11.2026; die Stufe 103 → 104 schreibt in die Datei der Person, darum gehört sie zur Datenverlust-Klasse): ein Depot im Schema 103 behält nach
   dem Öffnen alle Einträge und alle Feldstempel. Gebaut wird eine echte Datei: im Kern angelegt, auf die Form 103 zurückgesetzt
   (Chips ohne id, nur Feldstempel ohne eintragId), verschlüsselt gespeichert und in einem frischen Kern geöffnet. Verglichen werden
   die Angaben ohne die neue id und die ganze Stempelkette je Feld. Der Rot-Beweis zeigt, dass der Vergleich einen verlorenen
   Eintrag, einen verlorenen Stempel und einen dazuerfundenen Stempel findet. */
function verluste104(alt, neu) {
  const aus = [];
  const ohneId = (l) => (Array.isArray(l) ? l.map((c) => (c && typeof c === 'object' && !Array.isArray(c)) ? (({ id, ...rest }) => rest)(c) : c) : l);
  for (const s of Object.keys(alt.sektoren || {})) for (const f of Object.keys(alt.sektoren[s] || {})) {
    const a = alt.sektoren[s][f];
    const n = neu.sektoren && neu.sektoren[s] ? neu.sektoren[s][f] : undefined;
    if (JSON.stringify(ohneId(a)) !== JSON.stringify(ohneId(n))) aus.push('Angabe ' + s + '.' + f);
  }
  for (const s of Object.keys(alt.urheberschaft || {})) for (const f of Object.keys(alt.urheberschaft[s] || {})) {
    const a = alt.urheberschaft[s][f];
    const n = neu.urheberschaft && neu.urheberschaft[s] ? neu.urheberschaft[s][f] : undefined;
    if (JSON.stringify(a) !== JSON.stringify(n)) aus.push('Stempel ' + s + '.' + f);
  }
  return aus;
}
async function depot103() {
  const { V } = await frisch();
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Penicillin' }, { text: 'Nüsse' }]);
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Ramipril · 5 mg · morgens' }]);
  V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: 'Asthma' }]);
  const d = V.getData();
  for (const sek of Object.values(d.sektoren)) for (const [f, w] of Object.entries(sek || {})) {
    if (Array.isArray(w)) sek[f] = w.map((c) => (c && typeof c === 'object' && !Array.isArray(c)) ? (({ id, ...rest }) => rest)(c) : c);
  }
  for (const sek of Object.values(d.urheberschaft || {})) for (const f of Object.keys(sek || {})) {
    if (Array.isArray(sek[f])) sek[f] = sek[f].filter((st) => !(st && st.eintragId));
  }
  d.schemaVersion = 103;
  return { V, alt: JSON.parse(JSON.stringify(d)) };
}

test('[Stufe104·Erhalt] ein Depot im Schema 103 behält nach dem Öffnen alle Einträge und alle Feldstempel', async () => {
  const { V, alt } = await depot103();
  assert.ok(alt.sektoren.health.allergiesMedicationFoodOther.every((c) => !('id' in c)), 'Vorbedingung: Chips ohne id (Form 103)');
  assert.ok((alt.urheberschaft.health.allergiesMedicationFoodOther || []).length >= 1, 'Vorbedingung: das Feld trägt einen Feldstempel');
  const umschlag = await V.depotSerialisieren();
  const leser = ladeKern().V;
  await leser.depotLaden(umschlag, 'pw');
  const neu = JSON.parse(JSON.stringify(leser.getData()));
  assert.equal(neu.schemaVersion, leser.SCHEMA_VERSION_AKTUELL, 'nach dem Öffnen auf der aktuellen Stufe');
  assert.deepEqual(verluste104(alt, neu), []);
  for (const f of ['allergiesMedicationFoodOther', 'medicationOngoing', 'chronicConditionsDiagnoses']) {
    for (const c of neu.sektoren.health[f]) assert.equal(typeof c.id, 'string', f + ': Chip ohne id nach dem Öffnen');
  }
});

test('[Stufe104·Erhalt·Rot-Beweis] der Vergleich findet einen verlorenen Eintrag, einen verlorenen und einen erfundenen Stempel', async () => {
  const { alt } = await depot103();
  const kopie = () => JSON.parse(JSON.stringify(alt));
  const ohneEintrag = kopie(); ohneEintrag.sektoren.health.allergiesMedicationFoodOther.pop();
  assert.deepEqual(verluste104(alt, ohneEintrag), ['Angabe health.allergiesMedicationFoodOther']);
  const ohneStempel = kopie(); ohneStempel.urheberschaft.health.medicationOngoing.pop();
  assert.deepEqual(verluste104(alt, ohneStempel), ['Stempel health.medicationOngoing']);
  const erfunden = kopie(); erfunden.urheberschaft.health.chronicConditionsDiagnoses.push({ eintragId: 'x', listenAenderung: 'neu' });
  assert.deepEqual(verluste104(alt, erfunden), ['Stempel health.chronicConditionsDiagnoses']);
  assert.deepEqual(verluste104(alt, kopie()), [], 'Gegenprobe: ohne Änderung kein Fund');
});
