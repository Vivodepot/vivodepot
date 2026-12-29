'use strict';
/* What the person holds back stands neither on the sheet for a situation nor on the sheet for relatives nor on the emergency card and its QR code; a detail that
   is protected by itself goes out on none of these ways without a release. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');
const {
  HTML, PW, KONTEN, IBAN, gepflanzt, gepflanzterKern, anlassIds, minimal, katalogListen, alleAuswegeText, markenPlan, traegt, markenDepot,
  waechterLauf,
} = require('./helfer/output-subfields.js');

// Drei Familien des Wächters der Rücknahme (helfer/output-subfields.js) prüfen das Flag der Definition nicht, die Rücknahme der Person aber gilt dort.
const VERTRAUENSGRENZE = Object.freeze(['angehoerige', 'notfall', 'kreisBlaetter']);

test('[Situationsblatt·Unterfeld-Rücknahme · Rot-Beweis] ohne die Unterfeld-Prüfung trug das Blatt die zurückgenommene Angabe', async () => {
  const V = await minimal(gepflanzterKern('situation'));
  V.sensibelFeldSetzen('finance', V.LISTEN_UNTERFELD_PRAEFIX + 'accounts:*:accountType', true);
  const blaetter = new Set([...(V.SITUATIONEN || []).map((s) => s.id), ...Object.keys(V.SITUATION_BY_ID || {})]);
  assert.ok([...blaetter].some((id) => JSON.stringify(V.situationModell(id)).includes('Girokonto')), 'der alte Zustand gibt sie heraus');
});

test('[Situationsblatt·Unterfeld-Rücknahme] die zurückgenommene Kontoart steht in keinem Blatt', async () => {
  const V = await minimal(ladeKern().V);
  const blaetter = new Set([...(V.SITUATIONEN || []).map((s) => s.id), ...Object.keys(V.SITUATION_BY_ID || {})]);
  assert.ok([...blaetter].some((id) => JSON.stringify(V.situationModell(id)).includes('Girokonto')), 'Vorbedingung: ein Blatt trägt die Konten');
  V.sensibelFeldSetzen('finance', V.LISTEN_UNTERFELD_PRAEFIX + 'accounts:*:accountType', true);
  assert.ok(![...blaetter].some((id) => JSON.stringify(V.situationModell(id)).includes('Girokonto')));
});

/* DER WÄCHTER „ein von sich aus geschütztes Unterfeld geht ohne Freigabe über keinen Ausweg“ (SITUATIONSBLATT-IBAN-OHNE-FREIGABE,
   19.10.2026) — die andere Richtung derselben Klasse. Das Situationsblatt gab mit `feldFreigabe: true` jedes Listenfeld als
   freigegeben aus; bei einem offenen Feld (Konten) ging damit die IBAN hinaus, ohne dass die Person sie je freigegeben hatte.
   Dieselben Auswege und Marken wie im Wächter der Rücknahme; geprüft in zwei Zuständen: ohne jede Entscheidung und so, wie der Herausgabe-Dialog
   jedes mitgegebene Feld setzt (`false` am offenen Feld, das ist keine Freigabe seiner geschützten Unterfelder). */
async function vorgabeLauf(kern) {
  const listen0 = katalogListen(kern(), true);
  const { plan } = markenPlan(kern(), listen0);
  const G = kern();
  await markenDepot(G, plan, false);
  const grund = await alleAuswegeText(G, anlassIds(G));
  const zaehlt = (fam, z) => !traegt(grund[fam], z);
  const geschuetzt = plan.filter((z) => z.uf.sensibel === true && z.l.fdef.sensibel !== true);
  const raus = {};
  for (const zustand of ['ohne Entscheidung', 'wie der Dialog']) {
    const V = kern();
    const listen = katalogListen(V, true);
    await markenDepot(V, plan, true);
    if (zustand === 'wie der Dialog') for (const l of listen) if (l.fdef.sensibel !== true) V.sensibelFeldSetzen(l.sek, l.fdef.id, false);
    const text = await alleAuswegeText(V, anlassIds(V));
    // Positivkontrolle: das offene Listenfeld geht hinaus — seine offenen Unterfelder stehen in jeder Familie, die Listen trägt.
    const offen = plan.filter((z) => z.uf.sensibel !== true && z.l.fdef.sensibel !== true);
    for (const fam of ['situationen', 'formate', 'bereiche', 'vollExport']) assert.ok(offen.some((z) => zaehlt(fam, z) && traegt(text[fam], z)), zustand + ', ' + fam + ': Positivkontrolle');
    raus[zustand] = [];
    // Die Blätter an der Vertrauensgrenze prüfen das Flag der Definition bewusst nicht (U2-ADR-128); dort gilt allein die Rücknahme.
    for (const [fam, t] of Object.entries(text)) if (!VERTRAUENSGRENZE.includes(fam)) for (const z of geschuetzt) if (zaehlt(fam, z) && traegt(t, z)) raus[zustand].push(fam + ': ' + z.l.kennung + '/' + z.uf.id);
  }
  return { raus, geschuetzt };
}

test('[Ausgabe-Unterfelder · Vorgabe · Klasse] ein von sich aus geschütztes Unterfeld eines offenen Listenfelds geht ohne Freigabe über keinen Ausweg', async () => {
  const { raus, geschuetzt } = await vorgabeLauf(() => ladeKern().V);
  assert.ok(geschuetzt.some((z) => z.l.kennung === KONTEN && z.uf.id === 'iban'), 'die IBAN ist unter den Marken');
  assert.deepEqual(raus, { 'ohne Entscheidung': [], 'wie der Dialog': [] });
});

test('[Ausgabe-Unterfelder · Vorgabe · Klasse · Rot-Beweis] mit `feldFreigabe: true` im Situationsblatt geht die IBAN ohne Freigabe hinaus', async () => {
  const { raus } = await vorgabeLauf(() => gepflanzterKern('situationVorgabe'));
  for (const zustand of ['ohne Entscheidung', 'wie der Dialog']) assert.ok(raus[zustand].includes('situationen: ' + KONTEN + '/iban'), zustand + ': ' + raus[zustand].slice(0, 4).join(', '));
});

test('[Situationsblatt·IBAN] ohne Freigabe am Unterfeld steht die IBAN in keinem Blatt; mit ihr steht sie dort', async () => {
  const V = await minimal(ladeKern().V);
  const blaetter = new Set([...(V.SITUATIONEN || []).map((s) => s.id), ...Object.keys(V.SITUATION_BY_ID || {})]);
  const mitIban = () => [...blaetter].filter((id) => JSON.stringify(V.situationModell(id)).includes(IBAN));
  assert.ok([...blaetter].some((id) => JSON.stringify(V.situationModell(id)).includes('Girokonto')), 'Vorbedingung: ein Blatt trägt die Konten');
  assert.deepEqual(mitIban(), []);
  V.sensibelFeldSetzen('finance', 'accounts', false);
  assert.deepEqual(mitIban(), [], 'ein false am offenen Feld ist keine Freigabe der IBAN');
  V.sensibelFeldSetzen('finance', V.LISTEN_UNTERFELD_PRAEFIX + 'accounts:*:iban', false);
  assert.ok(mitIban().length > 0, 'die Freigabe am Unterfeld gibt sie frei');
});

test('[Ausgabe-Unterfelder · Vorgabe · statisch] kein Ausweg setzt die Freigabe des Felds fest: sie kommt aus feldFreigabeTraegtUnterfelder', () => {
  const html = fs.readFileSync(HTML, 'utf8');
  const fest = (text) => (text.match(/feldFreigabe:\s*true\s*[,}]/g) || []).length;
  assert.equal(fest(html), 0);
  assert.equal(fest(gepflanzt('situationVorgabe').replace('feldFreigabe = true;', 'feldFreigabe: true }')), 1, 'Rot-Beweis: eine feste Freigabe wird gefunden');
});

/* RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE (20.10.2026, Entscheidung: die Rücknahme einer Angabe gilt auch dort). Der Wächter der Rücknahme
   fährt die drei Familien an der Vertrauensgrenze mit; hier der einzelne Fall je Weg und sein Rot-Beweis. */
async function ruecknahmeDepot(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'living-will', organDonation: 'ja', storageLocation: 'Ablage-Marke-Kommode' });
  // Ein neues Depot schaltet Organspende auf der Notfallkarte aus (Schalter seit Schema 101); hier steht sie an, damit
  // „die übrige Angabe derselben Zeile bleibt“ etwas zu prüfen hat.
  const d = V.getData(); if (d.notfallKarte && d.notfallKarte.auswahl) d.notfallKarte.auswahl.organDonation = true;
  return V;
}
const ORGAN_SEL = 'liste:provisionInstruments:living-will:storageLocation';
function wegeText(V) {
  const blaetter = V.empfaengerBausteineAlle().filter((b) => !b.weit && !V.empfaengerSensibelFilterGilt(b)).map((b) => b.id);
  return {
    notfall: JSON.stringify(V.cardModel()),
    angehoerige: JSON.stringify(V.angehoerigenCacheModell()),
    kreisBlaetter: JSON.stringify(V.empfaengerZuschnittModell({ id: 'kb', name: 'Probe', bausteine: blaetter, ausnahmen: [] }, V.getData())),
  };
}
test('[Rücknahme·Angehörige·Notfallkarte] eine zurückgenommene Angabe steht weder im Angehörigen-Blatt noch auf der Notfallkarte noch in einem Kreis-Blatt', async () => {
  const V = await ruecknahmeDepot(ladeKern().V);
  const vorher = wegeText(V);
  for (const [weg, text] of Object.entries(vorher)) assert.ok(text.includes('Ablage-Marke-Kommode'), 'Vorbedingung: ' + weg + ' trägt den Ablageort');
  V.sensibelFeldSetzen('advanceCare', ORGAN_SEL, true);
  for (const [weg, text] of Object.entries(wegeText(V))) assert.ok(!text.includes('Ablage-Marke-Kommode'), weg + ': der zurückgenommene Ablageort steht nicht mehr da');
  assert.ok(JSON.stringify(V.cardModel()).includes('"liste:provisionInstruments:living-will:organDonation"'), 'die übrige Angabe derselben Zeile bleibt auf der Karte');
  V.sensibelFeldSetzen('advanceCare', ORGAN_SEL, false);
  V.sensibelFeldSetzen('advanceCare', 'provisionInstruments', true);
  for (const [weg, text] of Object.entries(wegeText(V))) assert.ok(!text.includes('Ablage-Marke-Kommode'), weg + ': die ganze Liste zurückgenommen');
});
test('[Rücknahme·Angehörige·Notfallkarte · Rot-Beweis] ohne die Prüfung trugen alle drei Wege die zurückgenommene Angabe', async () => {
  const V = await ruecknahmeDepot(gepflanzterKern('ruecknahmeBlaetter'));
  V.sensibelFeldSetzen('advanceCare', ORGAN_SEL, true);
  for (const [weg, text] of Object.entries(wegeText(V))) assert.ok(text.includes('Ablage-Marke-Kommode'), weg + ': der alte Zustand gibt sie heraus');
});
test('[Rücknahme·Angehörige·Notfallkarte · Klasse · Rot-Beweis] der Wächter erkennt die zurückgenommene Angabe auf der Notfallkarte und im Angehörigen-Cache', async () => {
  const r = await waechterLauf(() => gepflanzterKern('ruecknahmeBlaetter'));
  for (const fam of VERTRAUENSGRENZE) assert.ok(r.raus.some((x) => x.startsWith(fam + ': ')), fam + ': rot (' + r.raus.filter((x) => x.startsWith(fam)).slice(0, 3).join(', ') + ')');
});
/* KARTE-GANZE-LISTE-OHNE-UNTERFELD-RUECKNAHME (26.12.2026, HOCH): eine Liste, die das Modul card-fields als Ganzes nennt, stand mit jedem
   Unterfeld auf der Karte, in ihrem Datensatz am PDF und im Notfall-IPS, auch mit einem zurückgenommenen; geprüft wurde nur das Feld. Das Modul
   bekommt hier eine solche Liste als Pflichtangabe dazu, damit die Probe nicht davon abhängt, welche Felder die Karte gerade trägt. */
const KARTE_LISTE = [
  ['function _cardFields() {\n', "function _cardFields() {\n  if (CARD_COMPLETE) return CARD_FIELDS.concat([{ sektor: 'health', feld: 'operationsProcedures' }]);\n"],
  ['const CARD_REQUIRED = Object.freeze(CARD_FIELDS.filter(', "const CARD_REQUIRED = Object.freeze(CARD_FIELDS.concat([{ sektor: 'health', feld: 'operationsProcedures', pflicht: true, rang: 99 }]).filter("],
];
const KARTE_WEGE = Object.freeze({
  karte: ['_cardValue(e.sektor, e.feld, feldRohwert(e.sektor, e.feld));', 'feldRohwert(e.sektor, e.feld);'],
  pflicht: ['if (feldEingetragen(def, roh) && !feldEingetragen(def, _cardValue(p.sektor, p.feld, roh))) continue;', ''],
  datensatz: ['if (opt.card) roh = _cardValue(e.quelle, e.feld, roh);', ''],
  ips: ['opt && opt.card ? Object.fromEntries(Object.entries(stored).map(([f, w]) => [f, _cardValue(area, f, w)])) : stored', 'stored'],
});
function karteMitGanzerListe(ohne) {
  let text = fs.readFileSync(HTML, 'utf8');
  for (const [anker, ersatz] of KARTE_LISTE.concat(ohne ? [KARTE_WEGE[ohne]] : [])) {
    assert.equal(text.split(anker).length - 1, 1, 'Vorbedingung: der Anker steht genau einmal: ' + anker);
    text = text.replace(anker, () => ersatz);
  }
  const tmp = path.join(os.tmpdir(), 'ausgabe-unterfelder-karte-' + (ohne || 'gekuerzt') + '-' + process.pid + '.html');
  fs.writeFileSync(tmp, text);
  try { return ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
}
async function karteNachRuecknahme(ohne) {
  const V = await minimal(karteMitGanzerListe(ohne));
  V.sektorFeldSetzen('health', 'bloodType', 'A+');   // die Karte bleibt auch ohne die Liste nicht leer
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { year: '1993' });
  const stand = () => {
    const zeilen = V.cardModel(), satz = V.cardRecord(zeilen), feld = satz.felder.find((f) => f.feld === 'operationsProcedures');
    return { karte: JSON.stringify(zeilen.filter((z) => z.feld === 'operationsProcedures')), datensatz: feld ? ohneZufallsKennungen(feld) : '',
      zeilenImDatensatz: feld ? feld.roh.length : 0, ips: ohneZufallsKennungen(V.notfallIpsBundle(new Date('2026-12-26T00:00:00Z'))),
      leerzeile: V._cardRequiredRows(zeilen).some((z) => z.leer && z.feld === 'operationsProcedures') };
  };
  const nimm = (uf) => V.sensibelFeldSetzen('health', V.LISTEN_UNTERFELD_PRAEFIX + 'operationsProcedures:*:' + uf, true);
  const alles = stand(); nimm('year');
  const ohneJahr = stand(); nimm('procedure');
  return { alles, ohneJahr, ohneBeides: stand() };
}
test('[Rücknahme·Notfallkarte·ganze Liste] ein zurückgenommenes Unterfeld steht weder auf der Karte noch in ihrem Datensatz noch im Notfall-IPS, das übrige bleibt', async () => {
  const k = await karteNachRuecknahme();
  for (const weg of ['karte', 'datensatz', 'ips']) {
    assert.ok(k.alles[weg].includes('Blinddarm-Entfernung') && k.alles[weg].includes('1987'), weg + ': Vorbedingung, Eingriff und Jahr gehen mit');
    assert.ok(k.ohneJahr[weg].includes('Blinddarm-Entfernung'), weg + ': der Eingriff bleibt');
    for (const jahr of ['1987', '1993']) assert.ok(!k.ohneJahr[weg].includes(jahr), weg + ': das zurückgenommene Jahr ' + jahr + ' nicht');
    assert.ok(!k.ohneBeides[weg].includes('Blinddarm-Entfernung') && !k.ohneBeides[weg].includes('1987'), weg + ': ohne beides nichts');
  }
  assert.equal(k.alles.zeilenImDatensatz, 2, 'Vorbedingung: zwei Zeilen');
  assert.equal(k.ohneJahr.zeilenImDatensatz, 1, 'die Zeile, der nichts bleibt, entfällt');
  assert.equal(k.ohneBeides.karte, '[]', 'ohne eine Angabe keine Zeile');
  assert.equal(k.ohneBeides.leerzeile, false, 'und keine Leerzeile „nicht eingetragen“: die Angaben sind da, nur zurückgenommen');
});
test('[Rücknahme·Notfallkarte·ganze Liste · Rot-Beweis] ohne die Kürzung an einer der vier Stellen fällt genau dieser Weg auf', async () => {
  for (const weg of ['karte', 'datensatz', 'ips']) assert.ok((await karteNachRuecknahme(weg)).ohneJahr[weg].includes('1987'), weg);
  assert.equal((await karteNachRuecknahme('pflicht')).ohneBeides.leerzeile, true, 'pflicht');
});
test('[Rücknahme·Notfall-QR] zurückgenommene Notfallkontakte gehen weder auf die Karte noch in den QR; Rot-Beweis am alten Zustand', async () => {
  const qr = async (kern, zuruecknehmen) => {
    const V = await ruecknahmeDepot(kern);
    const p = V.personHinzufuegen({ name: 'Kontakt Beispiel', beziehung: 'kind', tel: '+49 30 1234567' });
    V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: (p && (p.id || p)) }]);
    const vorher = V.cardContactsQrText();
    if (zuruecknehmen) V.sensibelFeldSetzen('health', 'emergencyContacts', true);
    return { vorher, nachher: V.cardContactsQrText(), karte: JSON.stringify(V.cardModel()) };
  };
  const echt = await qr(ladeKern().V, true);
  assert.ok(echt.vorher.includes('1234567'), 'Vorbedingung: der QR trägt die Nummer');
  assert.ok(!echt.nachher.includes('1234567'), 'der zurückgenommene Kontakt steht nicht im QR');
  assert.ok(!echt.karte.includes('Kontakt Beispiel'), 'und nicht auf der Karte');
  const alt = await qr(gepflanzterKern('ruecknahmeBlaetter'), true);
  assert.ok(alt.nachher.includes('1234567') && alt.karte.includes('Kontakt Beispiel'), 'Rot-Beweis: der alte Zustand gibt ihn heraus');
});
