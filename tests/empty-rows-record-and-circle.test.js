'use strict';
/* A row of a list from which the person holds back every detail is not named: not in the record, not in the patient summary, not in the file for a circle, not
   in the view for relatives. Its presence and the number of rows would tell that it exists. PDF, sheet and overview: empty-rows-pdf-sheet-overview.test.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const {
  PW, OPS, gepflanzterKern, wertFuer, marke, zeileFuer, katalogListen, unterfelderMarkieren, leereZeilenLauf,
} = require('./helfer/output-subfields.js');

test('[Leere Zeile · Klasse] jede Liste: Sind alle Angaben aller Einträge zurückgenommen, gleichen Datensatz, Antwort, IPS, Bereichs-PDF, Situationsblatt und Übersicht dem zurückgenommenen Feld', async () => {
  const { anders, listen } = await leereZeilenLauf(() => ladeKern().V);
  assert.ok(listen > 0);
  assert.deepEqual(anders, []);
});
test('[Leere Zeile · Klasse · Rot-Beweis] ohne die Kürzung blieb je Liste eine leere Zeile im Datensatz, im IPS eine leere Familienanamnese', async () => {
  const { anders, listen } = await leereZeilenLauf(() => gepflanzterKern('leereZeile'));
  assert.equal(anders.filter((x) => x.endsWith(': Datensatz')).length, listen);
  assert.ok(anders.includes('health.familyMedicalHistory: IPS'));
});
async function dreiEingriffe(V, folge) {
  const zeilen = { leer: { year: '2001' }, frei: { procedure: 'Eingriff frei' }, teils: { procedure: 'Eingriff teils', year: '2003' } };
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  for (const z of folge) V.listenEintragHinzufuegen('health', 'operationsProcedures', Object.assign({}, zeilen[z]));
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  V.sensibelFeldSetzen('health', V.LISTEN_UNTERFELD_PRAEFIX + 'operationsProcedures:*:year', true);
  const feld = V.zusammenstellungDatensatz([OPS], { id: 'z', titel: '' }, {}).felder.find((f) => f.kennung === OPS);
  return { namen: feld.roh.map((z) => z.procedure) };
}
const FOLGEN = [['leer', 'frei', 'teils'], ['teils', 'leer', 'frei'], ['frei', 'teils', 'leer']];
test('[Leere Zeile · Zuordnung] fällt eine Zeile weg, bleiben die anderen, in jeder Reihenfolge', async () => {
  for (const folge of FOLGEN) {
    const { namen } = await dreiEingriffe(ladeKern().V, folge);
    assert.deepEqual(namen, folge.filter((z) => z !== 'leer').map((z) => 'Eingriff ' + z), folge.join(' '));
  }
});
test('[Leere Zeile · Gegenfälle] mit allen Angaben ausgegeben bleibt jede Zeile; eine Zeile, die nichts zurückhält, bleibt auch leer stehen', async () => {
  const V = ladeKern().V;
  await dreiEingriffe(V, FOLGEN[0]);
  const mitAllem = V.zusammenstellungDatensatz([OPS], { id: 'z', titel: '' }, { sensibel: true }).felder.find((f) => f.kennung === OPS);
  assert.equal(mitAllem.roh.length, 3);
  V.getData().sektoren.health.operationsProcedures.push({ id: 'zeile-ohne-angabe' });
  const feld = V.zusammenstellungDatensatz([OPS], { id: 'z', titel: '' }, {}).felder.find((f) => f.kennung === OPS);
  assert.ok(feld.roh.some((z) => z.id === 'zeile-ohne-angabe'), 'die leere Zeile der Person bleibt');
  assert.equal(feld.roh.length, 3);
});

/* ── Dieselbe Regel in der Datei für einen Kreis und in der Sicht der Angehörigen: Ein Eintrag, von dem nur die Kennung übrig ist, steht nicht darin, auch
   nicht als Kennung. Der Dialog der Person misst weiter an allen Zeilen. Was beim Zusammenführen daraus folgt: tests/fassungen-eintraege-zusammenfuehren.test.js. ── */
const engeBausteine = (V) => V.empfaengerBausteineAlle().filter((b) => !b.weit).map((b) => b.id);
const engerKreis = (bausteine, mehr) => Object.assign({ id: 'k-eng', name: 'Probe', bausteine, ausnahmen: [] }, mehr);
async function leereZeilenKreis(V, ganz) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  const ref = V.personHinzufuegen({ name: 'Anna Beispiel', beziehung: 'kind' }), listen = new Set();
  let n = 0;
  for (const l of katalogListen(V, true)) {
    if (!ganz && l.fdef.sensibel === true) continue;
    const geschuetzt = new Set(l.fdef.unterFelder.filter((u) => u.sensibel).map((u) => u.id));
    for (const uf of l.fdef.unterFelder) {
      if (uf.typ === 'hinweis') continue;
      const zeile = zeileFuer(l.fdef, uf, ref);
      zeile[uf.id] = wertFuer(V, uf, ref, marke(l.fdef.id, uf.id));
      if (!V.feldSichtbar(uf, zeile) || (!ganz && !Object.keys(zeile).every((k) => geschuetzt.has(k)))) continue;
      V.listenEintragHinzufuegen(l.sek, l.fdef.id, Object.assign({ id: 'leer-' + (n++) }, zeile));
      listen.add(l.kennung);
    }
    if (ganz) { V.sensibelFeldSetzen(l.sek, l.fdef.id, false); unterfelderMarkieren(V, l, l.fdef.unterFelder.map((u) => u.id), true); }
  }
  assert.ok(JSON.stringify(V.getData().sektoren).includes('"leer-0"'), 'Vorbedingung: die Kennungen stehen im Depot');
  return listen;
}
const kennungenDarin = (x) => [...new Set(JSON.stringify(x).match(/"leer-\d+"/g) || [])];
test('[Leere Zeile · Kreis · Klasse] jede Liste: Bleibt von einem Eintrag nichts übrig, steht auch seine Kennung in keinem engen Baustein und nicht in der Sicht der Angehörigen', async () => {
  for (const ganz of [true, false]) {
    const { V } = ladeKern(), listen = await leereZeilenKreis(V, ganz);
    assert.ok(listen.has('identity.formerNames'), 'Vorbedingung: die Listen sind gefüllt');
    // Ein Blatt trägt eine ab Werk geschützte Angabe; nur ein Bereich hält sie zurück.
    for (const b of engeBausteine(V).filter((x) => ganz || x.startsWith('bereich:'))) for (const opt of [undefined, { fuerFach: true }, { ohneMitschrift: true, ohneDateien: true }]) {
      assert.deepEqual(kennungenDarin(V.empfaengerZuschnittModell(engerKreis([b]), undefined, opt)), [], b + ' ' + JSON.stringify(opt || {}) + ', selbst zurückgenommen: ' + ganz);
    }
    if (ganz) assert.deepEqual(kennungenDarin(V.angehoerigenCacheModell()), []);
  }
});
test('[Leere Zeile · Kreis · Klasse · Rot-Beweis] ohne die Kürzung, und auch ohne sie als Normalfall, stehen die Kennungen im Ausschnitt', async () => {
  for (const art of ['leereZeileKreis', 'leereZeileOhneAngabe']) for (const ganz of [true, false]) {
    const V = gepflanzterKern(art);
    await leereZeilenKreis(V, ganz);
    assert.ok(kennungenDarin(V.empfaengerZuschnittModell(engerKreis(engeBausteine(V).filter((x) => x.startsWith('bereich:'))))).length > 0, art + ', selbst zurückgenommen: ' + ganz);
    if (ganz && art === 'leereZeileKreis') assert.ok(kennungenDarin(V.angehoerigenCacheModell()).length > 0, 'Sicht der Angehörigen');
  }
});
test('[Leere Zeile · Kreis · Zeilen] die anderen Einträge bleiben unverändert, in jeder Reihenfolge; ein Eintrag, in dem nie etwas stand, bleibt', async () => {
  for (const folge of FOLGEN) {
    const { V } = ladeKern();
    await dreiEingriffe(V, folge);
    V.getData().sektoren.health.operationsProcedures.push({ id: 'zeile-ohne-angabe' });
    const zeilen = V.empfaengerZuschnittModell(engerKreis(['bereich:health'])).sektoren.health.operationsProcedures;
    assert.deepEqual(JSON.parse(JSON.stringify(zeilen.map((z) => [z.procedure, z.year]))),
      JSON.parse(JSON.stringify(folge.filter((z) => z !== 'leer').map((z) => ['Eingriff ' + z, undefined]).concat([[undefined, undefined]]))), folge.join(' '));
    assert.equal(zeilen[zeilen.length - 1].id, 'zeile-ohne-angabe');
  }
});
test('[Leere Zeile · Kreis · Liste und Bereich] bleibt kein Eintrag, fehlen Liste und Bereich; die Freigabe des Kreises bringt den Eintrag zurück', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  V.listenEintragHinzufuegen('finance', 'assetsForTheEstate', Object.assign({ id: 'leer-1' }, Object.fromEntries(
    V.kennungFeldDef('finance.assetsForTheEstate').unterFelder.filter((u) => u.typ === 'text' || u.typ === 'textarea').map((u) => [u.id, 'Probe']))));
  assert.equal('finance' in V.empfaengerZuschnittModell(engerKreis(['bereich:finance'])).sektoren, false);
  const freigaben = V.kreisSchutzAngebot(engerKreis(['bereich:finance'])).map((a) => a.adresse);
  assert.ok(freigaben.length > 0 && freigaben.every((a) => a.startsWith('finance.' + V.LISTEN_UNTERFELD_PRAEFIX)), 'angeboten werden die Unterfelder: ' + freigaben.join(', '));
  assert.deepEqual(V.empfaengerZuschnittModell(engerKreis(['bereich:finance'], { freigaben })).sektoren.finance.assetsForTheEstate.map((z) => z.id), ['leer-1']);
});
test('[Leere Zeile · Kreis · Dialog] der Dialog nennt und bietet an, was ohne die Kürzung dastand, und jede angebotene Freigabe wirkt', async () => {
  const dialog = async (V) => {
    await leereZeilenKreis(V, false);
    const k = engerKreis(engeBausteine(V).filter((b) => b.startsWith('bereich:')));
    return { k, zurueck: JSON.parse(JSON.stringify(V.empfaengerUnterfelderZurueck(k))), angebot: JSON.parse(JSON.stringify(V.kreisSchutzAngebot(k))) };
  };
  const { V } = ladeKern(), jetzt = await dialog(V), vorher = await dialog(gepflanzterKern('leereZeileKreis'));
  assert.ok(jetzt.zurueck.length > 0 && jetzt.angebot.length > 0);
  assert.deepEqual(jetzt.zurueck, vorher.zurueck);
  assert.deepEqual(jetzt.angebot, vorher.angebot);
  const ausschnitt = (freigaben) => JSON.stringify(V.empfaengerZuschnittModell(Object.assign({}, jetzt.k, { freigaben })).sektoren);
  const ohne = ausschnitt([]);
  for (const a of jetzt.angebot) assert.notEqual(ausschnitt([a.adresse]), ohne, 'die Freigabe wirkt: ' + a.adresse);
});
test('[Leere Zeile · Kreis · Dialog · Rot-Beweis] mäße das Angebot am gekürzten Ausschnitt, böte es das ganze Feld an, und die Freigabe wirkte nicht', async () => {
  const V = gepflanzterKern('leereZeileAngebot');
  await leereZeilenKreis(V, false);
  const k = engerKreis(['bereich:identity']), ausschnitt = (freigaben) => JSON.stringify(V.empfaengerZuschnittModell(Object.assign({}, k, { freigaben })).sektoren);
  assert.ok(V.kreisSchutzAngebot(k).some((a) => a.adresse === 'identity.formerNames'));
  assert.equal(ausschnitt(['identity.formerNames']), ausschnitt([]));
});
async function kontoMitVollmacht(V, offen) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  const privat = V.personHinzufuegen({ name: 'Paula Privat', nichtMitgeben: true });
  const vollmacht = { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', authorizedPersons: [{ ref: privat }], storageLocation: 'Bankschließfach' };
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', Object.assign({ id: 'v-bank' }, vollmacht));
  V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', institution: { override: 'Bank Beispiel' }, bankingPowersOfAttorneyFrom: [{ ref: 'v-bank' }] });
  V.getData().fragen = [{ id: 'f-1', ziel: { bereich: 'advanceCare', feld: 'provisionInstruments', eintragId: 'v-bank' }, frage: 'Gilt sie noch?', an: {}, gestellt: '2026-12-01' }];
  for (const id of Object.keys(vollmacht)) if (!offen.includes(id)) V.sensibelFeldSetzen('advanceCare', V.LISTEN_UNTERFELD_PRAEFIX + 'provisionInstruments:' + vollmacht.instrument + ':' + id, true);
}
const vollmachtImKreis = (V, b) => (((V.empfaengerZuschnittModell(engerKreis([b])).sektoren || {}).advanceCare || {}).provisionInstruments || []);
test('[Leere Zeile · Kreis · Verweis und Frage] ein Verweis holt die Zeile nicht zurück, eine Frage zu ihr geht nicht mit; „Privat“ ist eine Angabe', async () => {
  const { V } = ladeKern();
  await kontoMitVollmacht(V, []);
  for (const b of ['bereich:finance', 'bereich:advanceCare']) {
    assert.deepEqual(vollmachtImKreis(V, b), [], b);
    assert.equal(V.empfaengerZuschnittModell(engerKreis([b])).fragen, undefined, b + ': keine Frage');
  }
  assert.equal(V.empfaengerZuschnittModell(engerKreis(['bereich:finance'])).sektoren.finance.accounts[0].bankingPowersOfAttorneyFrom[0].ref, 'v-bank', 'der Verweis am Konto bleibt, wie er ist');
  const { V: W } = ladeKern();
  await kontoMitVollmacht(W, ['authorizedPersons']);
  const [zeile] = vollmachtImKreis(W, 'bereich:advanceCare');
  assert.equal(zeile && zeile.authorizedPersons[0].override, 'Privat');
});
test('[Leere Zeile · Kreis · Verweis · Rot-Beweis] vor dem Nachziehen gestrichen, steht die Zeile über den Verweis wieder da', async () => {
  const V = gepflanzterKern('leereZeileVorVerweis');
  await kontoMitVollmacht(V, []);
  assert.deepEqual(vollmachtImKreis(V, 'bereich:finance').map((z) => z.id), ['v-bank']);
});
test('[Leere Zeile · Kreis · Personen] eine Person, von der nur die Kennung übrig ist, fehlt; nennt ein Feld sie, bleibt sie; Rot-Beweis ohne die Kürzung', async () => {
  for (const [V, rot] of [[ladeKern().V, false], [gepflanzterKern('leereZeileKreis'), true]]) {
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Gertrud Beispiel');
    V.getData().menschen.push({ id: 'p-leer', gender: 'w' }, { id: 'p-genannt', gender: 'w' }, { id: 'p-voll', name: 'Vera Beispiel', gender: 'w' });
    V.sektorFeldSetzen('people', 'spouseOrCivilPartner', { ref: 'p-genannt' });
    const da = (x) => x.menschen.map((m) => m.id).filter((id) => id.startsWith('p-')).filter((id) => ['p-leer', 'p-genannt', 'p-voll'].includes(id));
    const kreis = V.empfaengerZuschnittModell(engerKreis(['bereich:people'])), sicht = V.angehoerigenCacheModell();
    assert.deepEqual(da(kreis), rot ? ['p-leer', 'p-genannt', 'p-voll'] : ['p-genannt', 'p-voll']);
    assert.equal(da(sicht).includes('p-leer'), rot, 'Sicht der Angehörigen');
    assert.ok(da(sicht).includes('p-voll'), 'Vorbedingung: die Sicht trägt das Verzeichnis');
    assert.ok(!JSON.stringify([kreis.menschen, sicht.menschen]).includes('"gender"'), 'das Geschlecht bleibt zurück');
  }
});
async function personOhneNamen(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  V.getData().menschen.push({ id: 'p-name', name: 'Nora Beispiel' }, { id: 'p-fach', name: 'Fritz Beispiel', frueheresFeld: 'Urologie' });
  V.sensibelFeldSetzen('people', V.LISTEN_UNTERFELD_PRAEFIX + V.MENSCHEN_REGISTER_FELD.id + ':*:name', true);
  return [V.empfaengerZuschnittModell(engerKreis(['bereich:people'])), V.angehoerigenCacheModell()]
    .map((x) => x.menschen.filter((m) => ['p-name', 'p-fach'].includes(m.id)).map((m) => [m.id, m.name, m.frueheresFeld]));
}
test('[Leere Zeile · Kreis · Personen] mit zurückgenommenem Namen bleibt eine Person, von der noch eine Angabe außerhalb des Formulars übrig ist', async () => {
  for (const personen of await personOhneNamen(ladeKern().V)) assert.deepEqual(personen, [['p-fach', undefined, 'Urologie']]);
});
test('[Leere Zeile · Kreis · Personen · Rot-Beweis] zählten nur die Felder des Formulars, fiele diese Person weg', async () => {
  for (const personen of await personOhneNamen(gepflanzterKern('leereZeilePersonFormular'))) assert.deepEqual(personen, []);
});
