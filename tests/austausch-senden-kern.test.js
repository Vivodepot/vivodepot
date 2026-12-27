'use strict';
/* ═══════════════════════════════════════════════════════════
   An eine Stelle senden aus dem Kern (29.11.2026, Nachtrag zu U2-ADR-512)
   ───────────────────────────────────────────────────────────
   Gehalten wird:
   1. Die Gegenstelle ist ein Modultyp (EINLASS_REGISTER 'gegenstelle', Slot gegenstellenModule), nur signiert. Ein unsigniertes
      Modul wird abgewiesen; ein Modul, das ohne geprüften Beleg im Slot liegt, bietet gegenstellenFuer nicht an.
   2. Kern (gegenstelleModulPruefen) und Brücke (share/austausch/gegenstelle.js) nehmen dieselben Module an und weisen dieselben ab,
      und sie erkennen dieselbe Dokumentart. Die Arten bringt allein das Modul (Code, Anzeige, Profile; Wort der Abstimmung 13.12.2026), der
      Kern kennt keine.
   3. austauschSenden: nur an eine Stelle, die gegenstellenFuer für dieses Dokument anbietet (id und basis); fester Ort, vor „bereit“ nichts, das Dokument einmal an die feste Herkunft (nie '*'), byte-gleich; die
      Antwort zählt nur aus dem geöffneten Fenster, mit eigener id und genau den Feldern; Frist; in der Vorschau nichts.
   4. Bei Annahme (201) steht der Vermerk unter „Herausgegeben“ mit der Stelle als Empfänger.
   5. Die Einstiege: Mappe und Patientenkurzakte holen zuerst die Vereinbarung; der Weg erscheint nur mit einer Gegenstelle.
   Rot-Beweise: eine Kopie ohne Herkunftsprüfung nimmt eine fremde Antwort an; eine ohne Belegprüfung bietet ein
   unsigniertes Modul an; eine ohne Tor der Vorschau öffnet die Brücke.
   ═══════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, HTML_PATH } = require('./load-kern.js');
const BRUECKE = require(require('../tools/lib/seiten-fertigen.js').fertigerOrdner() + '/austausch/gegenstelle.js');

const W = path.join(__dirname, '..');
const MODUL = JSON.parse(fs.readFileSync(path.join(W, 'tests/fixtures/austausch/gegenstelle-probe.json'), 'utf8'));
const ENTLASSBRIEF = fs.readFileSync(path.join(W, 'tools/vorfuehrung/patientin/entlassbrief.json'), 'utf8');
const HERKUNFT = 'https://share.vivodepot.de';
const LABOR = JSON.stringify(Object.assign(JSON.parse(ENTLASSBRIEF), { meta: { profile: ['http://hl7.eu/fhir/laboratory/StructureDefinition/Bundle-eu-lab'] } }));
const NUR_KURZAKTE = MODUL.dokumentarten.filter((a) => a.code === '60591-5');

const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
/* Signiert eingelassen über den gemeinsamen Helfer: Zertifikat, Modulsignatur und der Vermerk der Signierstelle (U2-ADR-499), wie
   die Anwendung ein Modul allein annimmt. */
async function signiertEinlassen(V, d, modul) {
  return einlassenSigniert(V, modul, d);
}

/* Gesendet wird nur an eine angebotene Stelle (Eingangsprüfung): die Probe lässt sie zuerst signiert ins offene Depot ein. */
async function mitStelle(V, d) {
  const ziel = d || V.leeresDepot();
  const r = await signiertEinlassen(V, ziel, MODUL);
  assert.equal(r.angenommen, true, 'Grund: ' + r.grund);
  V.setData(ziel);
  return ziel;
}

function aufbau(opt) {
  const gesendet = [];
  const w = { postMessage: (nachricht, ziel, transfer) => gesendet.push({ nachricht, ziel, transfer }) };
  const fremd = { postMessage: () => { throw new Error('an das fremde Fenster darf nichts gehen'); } };
  const hoerer = new Set();
  const ziel = { addEventListener: (t, f) => { if (t === 'message') hoerer.add(f); }, removeEventListener: (t, f) => hoerer.delete(f) };
  const uhren = [];
  const geoeffnet = [];
  const o = Object.assign({
    oeffnen: (name) => { geoeffnet.push(name); return w; }, ziel,
    uhr: (f, ms) => { uhren.push({ f, ms }); return uhren.length; }, uhrAus: () => {}, jetzt: () => 1000000,
  }, opt || {});
  const senden = (source, origin, data) => { for (const f of [...hoerer]) f({ source, origin, data }); };
  return { w, fremd, gesendet, hoerer, uhren, geoeffnet, o, senden };
}
const offen = async (p) => { let fertig = false; p.then(() => { fertig = true; }, () => { fertig = true; }); await new Promise((r) => setImmediate(r)); return !fertig; };
const text = (u8) => new TextDecoder().decode(new Uint8Array(u8));

test('[Austausch·Kern·Modul] die Gegenstelle ist ein Modultyp im Register, nur signiert', () => {
  const { V } = ladeKern();
  const reg = V.EINLASS_REGISTER.find((r) => r.typ === 'gegenstelle');
  assert.ok(reg, 'Register gegenstelle fehlt');
  assert.equal(reg.slot, 'gegenstellenModule');
  assert.equal(reg.nurGeprueft, true);
  assert.equal(reg.kennung(MODUL), 'probe/gegenstelle');
  const d = V.leeresDepot();
  const r = V.modulEinlassen(JSON.stringify(MODUL), d);
  assert.equal(r.angenommen, false);
  assert.equal(r.grund, 'nur-signiert-erlaubt');
  assert.equal((d.gegenstellenModule || []).length, 0);
});

test('[Austausch·Kern·Modul] signiert eingelassen bietet gegenstellenFuer die Stelle an, nur mit den Feldern für die Brücke', async () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  const r = await signiertEinlassen(V, d, MODUL);
  assert.equal(r.angenommen, true, 'Grund: ' + r.grund);
  assert.equal(d.gegenstellenModule.length, 1);
  const stellen = V.gegenstellenFuer(ENTLASSBRIEF, d);
  assert.equal(stellen.length, 1);
  assert.deepEqual(Object.keys(stellen[0]).sort(), [...V.GEGENSTELLE_AUFTRAG_FELDER].sort());
  assert.equal(stellen[0].basis, MODUL.basis);
  assert.deepEqual(V.gegenstellenFuer(LABOR, d), [], 'eine Art, die die Stelle nicht annimmt, bietet sie nicht an');
  assert.notEqual(stellen[0].dokumentarten, d.gegenstellenModule[0].dokumentarten, 'die Arten gehen als Kopie an die Brücke');
  assert.notEqual(stellen[0].dokumentarten[0], d.gegenstellenModule[0].dokumentarten[0], 'tief kopiert');
  // Die Brücke nimmt genau diese Felder an.
  assert.equal(BRUECKE.gegenstellePruefen(stellen[0]).basis, MODUL.basis);
});

test('[Austausch·Kern·Modul·Rot-Beweis] ein Modul ohne geprüften Beleg im Slot wird nicht angeboten; ohne Belegprüfung wäre es das', () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  d.gegenstellenModule = [Object.assign({}, MODUL, { ungeprueft: false })];
  assert.deepEqual(V.gegenstellenFuer(ENTLASSBRIEF, d), [], 'ohne Beleg nichts');
  // Kein Feld der Datei stiftet das Angebot: auch alle Selbstauskünfte zusammen nicht.
  d.gegenstellenModule = [Object.assign({}, MODUL, { ungeprueft: false, pruefstufe: 'intern', anbieterIdGeprueft: true, abWerk: true,
    beleg: { providerCredentialJws: 'x', modulSignaturJws: 'y' } })];
  assert.deepEqual(V.gegenstellenFuer(ENTLASSBRIEF, d), [], 'Selbstauskunft ohne geprüften Beleg: nichts');
  const roh = fs.readFileSync(HTML_PATH, 'utf8');
  const stelle = "if (!g || !g.gueltig || !modulBelegGeprueft(m)) {";
  assert.equal(roh.split(stelle).length, 2, 'die Prüfung steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'austausch-kern-beleg-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(stelle, 'if (!g || !g.gueltig) {'));
    const { V: K } = ladeKern({ htmlPfad: kopie, backen: true });
    const d2 = K.leeresDepot();
    d2.gegenstellenModule = [Object.assign({}, MODUL)];
    assert.equal(K.gegenstellenFuer(ENTLASSBRIEF, d2).length, 1, 'ROT ohne Belegprüfung: das unsignierte Modul würde angeboten');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Austausch·Kern·Modul·Ausfall] eine Stelle, deren Beleg beim Öffnen nicht mehr trägt, wird genannt; gesendet wird nichts', async () => {
  const { V } = ladeKern();
  const d = V.leeresDepot();
  const r = await signiertEinlassen(V, d, MODUL);
  assert.equal(r.angenommen, true, 'Grund: ' + r.grund);
  const eintrag = { id: 'probe-entlassbrief', beschriftung: 'Entlassbrief', autoritativ: true,
    inhalt: 'data:application/fhir+json;base64,' + Buffer.from(ENTLASSBRIEF).toString('base64') };
  d.mappe = [eintrag];
  V.setData(d);
  assert.equal(V._mappeSendenAngebot(eintrag).stellen.length, 1, 'Vorbedingung: die Stelle wird angeboten');
  // Danach verändert (wie eine Datei, deren Inhalt nicht mehr zur Signatur passt): der Beleg trägt nicht mehr.
  d.gegenstellenModule[0].name = 'Andere Stelle';
  assert.deepEqual(V.gegenstellenFuer(ENTLASSBRIEF, d), [], 'ohne tragenden Beleg kein Angebot');
  const angebot = V._mappeSendenAngebot(eintrag);
  assert.ok(angebot, 'der Knopf steht da und nennt den Ausfall');
  assert.deepEqual(angebot.stellen, []);
  const gesehen = [];
  V.ui.toast = (t, art) => gesehen.push({ t: String(t), art });
  await V.flowMappeSenden('probe-entlassbrief');
  assert.deepEqual(gesehen, [{ t: V.STRINGS.austauschStelleNichtGeprueft, art: 'fehler' }], 'genau der Satz, keine Vereinbarung, kein Senden');
  assert.ok(gesehen[0].t && gesehen[0].t !== 'undefined', 'der Satz kommt aus dem Textmodul');
  // Gezählt wird nur für die gefragte Art: nimmt die Stelle diese Art nicht an, gibt es keinen Knopf.
  d.gegenstellenModule[0].dokumentarten = NUR_KURZAKTE;
  assert.equal(V._mappeSendenAngebot(eintrag), null);
});

/* Fälle, an denen Kern und Brücke dasselbe sagen müssen. */
const FAELLE = [
  ['gut', MODUL],
  ['Basis ohne Schrägstrich', { ...MODUL, basis: 'https://gegenstelle.example' }],
  ['http', { ...MODUL, basis: 'http://gegenstelle.example/' }],
  ['Zugangsdaten', { ...MODUL, basis: 'https://a:b@gegenstelle.example/' }],
  ['Abfrage', { ...MODUL, basis: 'https://gegenstelle.example/?x=1' }],
  ['Leerzeichen', { ...MODUL, basis: 'https://gegenstelle.example/a b' }],
  ['Registrierung ..', { ...MODUL, registrierung: '../reg' }],
  ['Registrierung absolut', { ...MODUL, registrierung: 'https://boese.example/reg' }],
  ['Scope fremd', { ...MODUL, scope: 'system/*.read' }],
  ['Scope zwei', { ...MODUL, scope: 'system/DocumentReference.c system/DocumentReference.write' }],
  ['Transport', { ...MODUL, transport: 'xds' }],
  ['Anmeldung', { ...MODUL, anmeldung: 'basic' }],
  ['Art nur als Code', { ...MODUL, dokumentarten: ['18842-5'] }],
  ['Art ohne Profil', { ...MODUL, dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: [] }] }],
  ['Profil ohne StructureDefinition', { ...MODUL, dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/bundle-eu-hdr'] }] }],
  ['Code doppelt', { ...MODUL, dokumentarten: [MODUL.dokumentarten[0], MODUL.dokumentarten[0]] }],
  ['Art mit Muster', { ...MODUL, dokumentarten: [{ ...MODUL.dokumentarten[0], muster: '.*' }] }],
  ['Arten leer', { ...MODUL, dokumentarten: [] }],
  ['Name mit Tag', { ...MODUL, name: '<b>x</b>' }],
  ['id groß', { ...MODUL, id: 'Probe' }],
  ['Fassung', { ...MODUL, moduleVersion: 2 }],
  ['Zusatzfeld', { ...MODUL, token: 'x' }],
];
test('[Austausch·Kern·Gleichlauf] Kern und Brücke nehmen dieselben Module an und weisen dieselben ab', () => {
  const { V } = ladeKern();
  const abweichend = [];
  for (const [was, m] of FAELLE) {
    const kern = V.gegenstelleModulPruefen(m).gueltig;
    let bruecke = true; try { BRUECKE.gegenstellePruefen(m); } catch (_) { bruecke = false; }
    if (kern !== bruecke) abweichend.push(was + ': Kern ' + kern + ', Brücke ' + bruecke);
  }
  assert.deepEqual(abweichend, []);
  assert.equal(V.gegenstelleModulPruefen(MODUL).gueltig, true);
  // The lists that go out are those of the bridge, neither more nor less; the bridge has its own, so nobody can widen it through a module.
  const row = JSON.parse(fs.readFileSync(path.join(W, 'tools/format-module/zuordnung-format-angaben-modul.json'), 'utf8')).zeilen['remote-station'];
  const source = fs.readFileSync(path.join(W, 'share/austausch/gegenstelle.js'), 'utf8');
  const ofBridge = { signIn: [/anmeldung !== '([^']+)'/.exec(source)[1]], transport: [/transport !== '([^']+)'/.exec(source)[1]], scopes: [.../SCOPES = Object\.freeze\(\[([^\]]+)\]/.exec(source)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) };
  assert.deepEqual(row, ofBridge);
  // Ways and permissions come from the row `remote-station`: without it no station is let in, with another entry only that one.
  const { kernelWithSettings } = require('./kernel-with-settings.js');
  assert.equal(kernelWithSettings((rows) => { delete rows['remote-station']; }).gegenstelleModulPruefen(MODUL).grund, 'anmeldung', 'red proof');
  const other = kernelWithSettings((rows) => { rows['remote-station'].transport = ['probe-way']; });
  assert.equal(other.gegenstelleModulPruefen(MODUL).grund, 'transport');
  assert.equal(other.gegenstelleModulPruefen(Object.assign({}, MODUL, { transport: 'probe-way' })).gueltig, true, 'a new way needs no change of the kernel');
  assert.ok(FAELLE.filter(([, m]) => !V.gegenstelleModulPruefen(m).gueltig).length >= 18, 'die Fälle weisen wirklich ab');
});

test('[Austausch·Kern·Gleichlauf] Kern und Brücke erkennen dieselbe Dokumentart, allein aus dem Modul', () => {
  const { V } = ladeKern();
  const g = BRUECKE.gegenstellePruefen(MODUL);
  assert.equal(V.gegenstelleArt(MODUL, ENTLASSBRIEF), '18842-5');
  assert.ok(BRUECKE.dokumentPruefen(ENTLASSBRIEF, BRUECKE.artVon(g, '18842-5')));
  const ips = JSON.stringify({ resourceType: 'Bundle', type: 'document', meta: { profile: ['http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips|2.0.0'] }, entry: [] });
  assert.equal(V.gegenstelleArt(MODUL, ips), '60591-5', 'die Fassungsangabe nach | zählt nicht');
  assert.ok(BRUECKE.dokumentPruefen(ips, BRUECKE.artVon(g, '60591-5')));
  assert.equal(V.gegenstelleArt(MODUL, LABOR), null, 'eine Art, die das Modul nicht bringt, kennt der Kern nicht');
  assert.throws(() => BRUECKE.dokumentPruefen(LABOR, BRUECKE.artVon(g, '18842-5')), /dokument-profil/);
  assert.equal(V.gegenstelleArt(MODUL, '{"resourceType":"Bundle","type":"collection"}'), null);
  assert.throws(() => BRUECKE.dokumentPruefen('{"resourceType":"Bundle","type":"collection"}', BRUECKE.artVon(g, '18842-5')), /dokument-kein-fhir-dokument/);
  // Kein Inhalt im Kern: keine Tabelle der Arten, keine Profil-Adresse einer Art.
  assert.equal(V.GEGENSTELLE_DOKUMENTARTEN, undefined);
  assert.equal(BRUECKE.ARTEN, undefined);
  const roh = fs.readFileSync(HTML_PATH, 'utf8');
  const gegenstelleTeil = roh.slice(roh.indexOf('const _GEGENSTELLE_SCHLUESSEL'), roh.indexOf('function gegenstellenFuer('));
  assert.ok(gegenstelleTeil.length > 500, 'Positivkontrolle: der Teil ist gefunden');
  assert.doesNotMatch(gegenstelleTeil, /bundle-eu-hdr|Bundle-eu-lab|18842-5|11502-2/);
});

test('[Austausch·Kern·Senden] fester Ort, nichts vor „bereit“, das Dokument einmal an die feste Herkunft, dann die Antwort', async () => {
  const { V } = ladeKern();
  await mitStelle(V);
  assert.equal(V.AUSTAUSCH_BRUECKE_URL, HERKUNFT + '/austausch/bruecke.html');
  assert.equal(V.AUSTAUSCH_BRUECKE_HERKUNFT, HERKUNFT);
  const a = aufbau();
  const p = V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o);
  assert.deepEqual(a.geoeffnet, ['vd-austausch-bruecke']);
  assert.equal(a.gesendet.length, 0, 'vor „bereit“ geht nichts hinaus');
  a.senden(a.w, 'https://boese.example', { typ: 'vd-austausch-bereit', fassung: 1 });
  a.senden(a.fremd, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  assert.equal(a.gesendet.length, 0, 'fremde Herkunft und fremdes Fenster lösen nichts aus');
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  assert.equal(a.gesendet.length, 1, 'das Dokument geht genau einmal');
  const g = a.gesendet[0];
  assert.equal(g.ziel, HERKUNFT, 'targetOrigin ist die feste Herkunft, nie *');
  assert.deepEqual(Object.keys(g.nachricht).sort(), ['art', 'bis', 'daten', 'fassung', 'gegenstelle', 'id', 'typ']);
  assert.equal(g.nachricht.typ, 'vd-austausch-senden');
  assert.equal(g.nachricht.bis, 1000000 + 10 * 60 * 1000 - 5000);
  assert.match(g.nachricht.id, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(text(g.nachricht.daten), ENTLASSBRIEF, 'byte-gleich mit dem Dokument');
  assert.equal(g.transfer[0], g.nachricht.daten, 'der Puffer wird übertragen, nicht kopiert');
  assert.deepEqual(Object.keys(g.nachricht.gegenstelle).sort(), [...V.GEGENSTELLE_AUFTRAG_FELDER].sort());
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: g.nachricht.id, status: 201, ort: '/fhir/DocumentReference/1' });
  assert.deepEqual(await p, { status: 201, ort: '/fhir/DocumentReference/1', host: 'gegenstelle.example' });
  assert.equal(a.hoerer.size, 0, 'nach dem Ende hört niemand mehr zu');
});

test('[Austausch·Kern·Senden] die Antwort zählt nur mit eigener id, genau den Feldern, fester Herkunft, aus dem Fenster', async () => {
  const { V } = ladeKern();
  await mitStelle(V);
  const a = aufbau();
  const p = V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o);
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: 'x'.repeat(22), status: 201, ort: null });
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  const id = a.gesendet[0].nachricht.id;
  const gut = { typ: 'vd-austausch-gesendet', fassung: 1, id, status: 201, ort: null };
  const schlecht = [
    [a.w, HERKUNFT, { ...gut, id: 'y'.repeat(22) }, 'fremde id'],
    [a.w, HERKUNFT, { ...gut, extra: 1 }, 'Zusatzfeld'],
    [a.w, HERKUNFT, { typ: gut.typ, fassung: 1, id, status: 201 }, 'Feld fehlt'],
    [a.w, 'https://boese.example', gut, 'fremde Herkunft'],
    [a.fremd, HERKUNFT, gut, 'fremdes Fenster'],
    [a.w, HERKUNFT, { ...gut, status: '201' }, 'Status als Text'],
    [a.w, HERKUNFT, { ...gut, fassung: 2 }, 'andere Fassung'],
  ];
  for (const [quelle, herkunft, daten, was] of schlecht) {
    a.senden(quelle, herkunft, daten);
    assert.ok(await offen(p), was + ' wird verworfen');
  }
  a.senden(a.w, HERKUNFT, { ...gut, ort: 'https://boese.example/x' });
  assert.equal((await p).ort, null, 'ein Ort, der kein Pfad ist, wird nicht übernommen');
});

test('[Austausch·Kern·Bereit-Frist] meldet sich die Brücke nicht mit „bereit“, schließt sich das Fenster nach 30 s, nichts geht hinaus', async () => {
  const { V } = ladeKern();
  await mitStelle(V);
  const a = aufbau();
  let zu = 0;
  a.w.close = () => { zu++; };
  const p = V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o);
  const bereit = a.uhren.find((u) => u.ms === 30 * 1000);
  assert.ok(bereit, 'eine Frist für „bereit“ von 30 s ist gesetzt');
  bereit.f();
  await assert.rejects(p, /austausch-nicht-erreichbar/);
  assert.equal(zu, 1, 'das Fenster der Brücke wird geschlossen');
  assert.deepEqual(a.gesendet, [], 'ohne „bereit“ geht nichts an das Fenster');
  assert.equal(a.hoerer.size, 0, 'nach dem Ende hört niemand mehr zu');
  // Nach „bereit“ greift sie nicht mehr: das Senden läuft weiter bis zur Antwort.
  const b = aufbau();
  b.w.close = () => { throw new Error('nach „bereit“ darf das Fenster nicht zugehen'); };
  const q = V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', b.o);
  b.senden(b.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  b.uhren.find((u) => u.ms === 30 * 1000).f();
  assert.ok(await offen(q), 'nach „bereit“ wartet der Auftrag weiter auf die Antwort');
  b.senden(b.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: b.gesendet[0].nachricht.id, status: 201, ort: null });
  assert.equal((await q).status, 201);
});

test('[Austausch·Kern·Senden] Frist; falsche Art, fremdes Modul und fehlendes Fenster gehen nicht hinaus', async () => {
  const { V } = ladeKern();
  await mitStelle(V);
  const a = aufbau();
  const p = V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o);
  assert.equal(a.uhren[0].ms, 10 * 60 * 1000);
  a.uhren[0].f();
  await assert.rejects(p, /austausch-frist/);
  assert.equal(a.hoerer.size, 0);
  const b = aufbau();
  await assert.rejects(V.austauschSenden(MODUL, ENTLASSBRIEF, '60591-5', b.o), /austausch-art/);
  await assert.rejects(V.austauschSenden({ ...MODUL, dokumentarten: NUR_KURZAKTE }, ENTLASSBRIEF, '18842-5', b.o), /austausch-art/);
  await assert.rejects(V.austauschSenden(MODUL, LABOR, '18842-5', b.o), /austausch-art/);
  await assert.rejects(V.austauschSenden({ ...MODUL, basis: 'http://x.example/' }, ENTLASSBRIEF, '18842-5', b.o), /austausch-gegenstelle/);
  await assert.rejects(V.austauschSenden(MODUL, '', '18842-5', b.o), /austausch-art/);
  assert.deepEqual(b.geoeffnet, [], 'ohne gültigen Auftrag öffnet sich kein Fenster');
  await assert.rejects(V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', { ...b.o, oeffnen: () => null }), /austausch-fenster/);
});

test('[Austausch·Kern·Senden·Rot-Beweis] ohne Herkunftsprüfung nähme der Kern eine Antwort einer fremden Seite an', async () => {
  const roh = fs.readFileSync(HTML_PATH, 'utf8');
  const stelle = 'if (!e || e.source !== w || e.origin !== AUSTAUSCH_BRUECKE_HERKUNFT) return;';
  assert.equal(roh.split(stelle).length, 2, 'die Prüfung steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'austausch-kern-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(stelle, 'if (!e) return;'));
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    await mitStelle(V);
    const a = aufbau();
    const p = V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o);
    a.senden(a.fremd, 'https://boese.example', { typ: 'vd-austausch-bereit', fassung: 1 });
    assert.equal(a.gesendet.length, 1, 'ROT ohne Prüfung: eine fremde Seite löst das Senden aus');
    a.senden(a.fremd, 'https://boese.example', { typ: 'vd-austausch-gesendet', fassung: 1, id: a.gesendet[0].nachricht.id, status: 201, ort: null });
    assert.equal((await p).status, 201, 'ROT ohne Prüfung: die fremde Antwort wird übernommen');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Austausch·Kern·Vorschau] in der Vorschau öffnet sich keine Brücke; mit Rot-Beweis', async () => {
  const { V } = ladeKern();
  V.setData({ _vorschau: true });
  const a = aufbau();
  await assert.rejects(V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o), /austausch-vorschau/);
  assert.deepEqual(a.geoeffnet, []);
  const roh = fs.readFileSync(HTML_PATH, 'utf8');
  const stelle = "  if (imVorschau()) return Promise.reject(new Error('austausch-vorschau'));\n";
  assert.equal(roh.split(stelle).length, 2, 'das Tor steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'austausch-kern-vorschau-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(stelle, ''));
    const { V: K } = ladeKern({ htmlPfad: kopie, backen: true });
    const dk = K.leeresDepot();
    await signiertEinlassen(K, dk, MODUL);
    dk._vorschau = true;
    K.setData(dk);
    const b = aufbau();
    K.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', b.o).catch(() => {});
    assert.deepEqual(b.geoeffnet, ['vd-austausch-bruecke'], 'ROT ohne Tor: aus der Vorschau öffnete sich die Brücke');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Austausch·Kern·Eingang] gesendet wird nur an eine angebotene Stelle (id und basis); die verworfenen bleiben; mit Rot-Beweis', async () => {
  const { V } = ladeKern();
  const nichtAngeboten = [
    ['nicht im Depot', V.leeresDepot(), MODUL],
    ['andere basis', null, { ...MODUL, basis: 'https://andere.example/' }],
    ['andere id', null, { ...MODUL, id: 'probe/andere-stelle' }],
  ];
  for (const [was, depot, stelle] of nichtAngeboten) {
    if (depot) V.setData(depot); else await mitStelle(V);
    assert.equal(V.gegenstelleModulPruefen(stelle).gueltig, true, was + ': Vorbedingung, die Form allein ist gültig');
    const a = aufbau();
    await assert.rejects(V.austauschSenden(stelle, ENTLASSBRIEF, '18842-5', a.o), /austausch-stelle-nicht-angeboten/, was);
    assert.deepEqual(a.geoeffnet, [], was + ': kein Fenster');
  }
  // Eine Stelle, deren Beleg nicht mehr trägt, wird nicht beliefert; die Liste der verworfenen, die die Ausgabe gesetzt hat, bleibt.
  const d = await mitStelle(V);
  d.gegenstellenModule[0].name = 'Andere Stelle';
  assert.deepEqual(V.gegenstellenFuer(ENTLASSBRIEF), []);
  const vorher = JSON.stringify(V.GEGENSTELLEN_VERWORFEN);
  assert.equal(V.GEGENSTELLEN_VERWORFEN.length, 1, 'Vorbedingung: die Stelle ist verworfen');
  const b = aufbau();
  await assert.rejects(V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', b.o), /austausch-stelle-nicht-angeboten/);
  assert.deepEqual(b.geoeffnet, []);
  assert.equal(JSON.stringify(V.GEGENSTELLEN_VERWORFEN), vorher, 'die Eingangsprüfung lässt die Liste stehen');
  // Rot-Beweis: ohne die Prüfung öffnete sich die Brücke für eine Stelle, die nicht im Depot ist.
  const roh = fs.readFileSync(HTML_PATH, 'utf8');
  const stelle = "  if (!_austauschStelleAngeboten(gegenstelle, text)) return Promise.reject(new Error('austausch-stelle-nicht-angeboten'));\n";
  assert.equal(roh.split(stelle).length, 2, 'die Prüfung steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'austausch-kern-eingang-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(stelle, ''));
    const { V: K } = ladeKern({ htmlPfad: kopie, backen: true });
    K.setData(K.leeresDepot());
    const c = aufbau();
    K.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', c.o).catch(() => {});
    assert.deepEqual(c.geoeffnet, ['vd-austausch-bruecke'], 'ROT ohne Eingangsprüfung: die Brücke öffnete sich für eine fremde Stelle');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Austausch·Kern·Vermerk] bei Annahme steht die Stelle unter „Herausgegeben“; bei Ablehnung nicht', async () => {
  const { V } = ladeKern();
  const d = await mitStelle(V);
  const a = aufbau();
  const p = V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', null, a.o);
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: a.gesendet[0].nachricht.id, status: 201, ort: null });
  assert.equal((await p).status, 201);
  const prot = d.uebergabeProtokoll || [];
  assert.equal(prot.length, 1);
  assert.equal(prot[0].empfaenger, MODUL.name);
  assert.equal(prot[0].umfang, 'Entlassbrief');
  const b = aufbau();
  const q = V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', null, b.o);
  b.senden(b.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  b.senden(b.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: b.gesendet[0].nachricht.id, status: 403, ort: null });
  assert.equal((await q).status, 403);
  assert.equal((d.uebergabeProtokoll || []).length, 1, 'eine abgelehnte Sendung ist keine Herausgabe');
});

/* Ein Lauf des Sendens bis zur Antwort der Brücke; `antwort` null: die Frist läuft nach der Übergabe des Auftrags ab. */
async function sendeLauf(V, antwort, vb) {
  const gesehen = [];
  V.ui.toast = (t, art) => gesehen.push({ t: String(t), art });
  const a = aufbau();
  const p = V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', vb || null, a.o);
  a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
  if (antwort === null) a.uhren.find((u) => u.ms === 10 * 60 * 1000).f();
  else a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: a.gesendet[0].nachricht.id, status: antwort, ort: null });
  await p;
  return gesehen[gesehen.length - 1];
}
const mitName = (satz) => String(satz).replace('{stelle}', MODUL.name);

test('[Austausch·Kern·Unklar] Status 0, 502 und 504 zeigen „nicht bestätigt“, nie „nicht angenommen“; eine Ablehnung bleibt eine', async () => {
  const { V } = ladeKern();
  await mitStelle(V);
  const satz = V.STRINGS.austauschNichtBestaetigt;
  assert.ok(satz && satz.includes('{stelle}'), 'der Satz kommt aus dem Textmodul und nennt die Stelle');
  for (const status of [0, 502, 504]) {
    assert.deepEqual(await sendeLauf(V, status), { t: mitName(satz), art: 'fehler' }, 'Status ' + status);
  }
  for (const status of [400, 403, 500]) {
    assert.equal((await sendeLauf(V, status)).t, mitName(V.STRINGS.austauschNichtAngenommen), 'Status ' + status);
  }
});

test('[Austausch·Kern·Unklar·Frist] läuft die Frist nach der Übergabe des Auftrags ab, steht derselbe Satz; davor „kam nicht zustande“', async () => {
  const { V } = ladeKern();
  const d = await mitStelle(V);
  assert.equal((await sendeLauf(V, null)).t, mitName(V.STRINGS.austauschNichtBestaetigt));
  assert.equal((d.uebergabeProtokoll || []).length, 0, 'ohne Antwort der Brücke kein Vermerk');
  const gesehen = [];
  V.ui.toast = (t) => gesehen.push(String(t));
  const a = aufbau();
  a.w.close = () => {};
  const p = V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', null, a.o);
  a.uhren.find((u) => u.ms === 30 * 1000).f();
  await p;
  assert.equal(gesehen[gesehen.length - 1], V.STRINGS.austauschKeineAntwort, 'vor „bereit“ ging nichts hinaus');
});

test('[Austausch·Kern·Unklar·Vermerk] 502 und 504 tragen genau einen Eintrag „nicht bestätigt“, mit und ohne Vereinbarung; 0 und 403 keinen', async () => {
  const { V } = ladeKern();
  const d = await mitStelle(V);
  for (const status of [0, 403]) {
    await sendeLauf(V, status);
    assert.equal((d.uebergabeProtokoll || []).length, 0, 'Status ' + status + ' legt keinen Eintrag an');
  }
  const wort = V.STRINGS.uebergabeNichtBestaetigtBadge;
  assert.ok(wort, 'das Wort kommt aus dem Textmodul');
  for (const status of [502, 504]) {
    d.uebergabeProtokoll = [];
    await sendeLauf(V, status);
    assert.equal(d.uebergabeProtokoll.length, 1, 'Status ' + status);
    const e = d.uebergabeProtokoll[0];
    assert.equal(e.empfaenger, MODUL.name);
    assert.equal(e.bestaetigung, 'offen');
    assert.ok(V.uebergabeProtokollZeileHTML(e).includes(wort), 'die Liste nennt es');
    assert.ok(V.uebergabeEintragBlattHTML(e).includes(wort), 'das Blatt hinter „Ansehen“ nennt es');
  }
  // Mit Vereinbarung steht der Eintrag schon vor dem Senden: er wird gekennzeichnet, kein zweiter entsteht.
  d.uebergabeProtokoll = [];
  const mitVb = V.uebergabeProtokollEintragen({ empfaenger: 'Praxis Probe', zweck: 'Behandlung', umfang: 'Entlassbrief' });
  await sendeLauf(V, 403, { kennung: mitVb.kennung });
  assert.equal(mitVb.bestaetigung, 'abgelehnt', 'eine Ablehnung steht als solche da, nicht als „nicht bestätigt“');
  await sendeLauf(V, 504, { kennung: mitVb.kennung });
  assert.equal(d.uebergabeProtokoll.length, 1);
  assert.equal(d.uebergabeProtokoll[0].bestaetigung, 'offen');
  // Ein Eintrag ohne das Feld und einer mit unbekanntem Inhalt zeigen das Wort nicht.
  for (const b of [undefined, 'fremd', true]) {
    const e = Object.assign({}, d.uebergabeProtokoll[0], { bestaetigung: b });
    assert.ok(!V.uebergabeProtokollZeileHTML(e).includes(wort), 'bestaetigung ' + b);
  }
  // Bei Annahme bleibt der Eintrag ohne Kennzeichen.
  d.uebergabeProtokoll = [];
  await sendeLauf(V, 201);
  assert.equal(d.uebergabeProtokoll.length, 1);
  assert.equal('bestaetigung' in d.uebergabeProtokoll[0], false);
});

/* Mit Vereinbarung steht der Eintrag schon vor dem Senden (g15 Nr. 56, 23.12.2026): Ohne Zeichen sah er nach einer Ablehnung aus wie nach
   einer Annahme. Das Zeichen sagt, wie es ausging; ging auf einem anderen Weg derselben Vereinbarung etwas hinaus, steht keins. */
const standZeichen = (V, e) => [V.STRINGS.uebergabeNichtAngenommenBadge, V.STRINGS.uebergabeNichtGesendetBadge, V.STRINGS.uebergabeNichtBestaetigtBadge]
  .filter((wort) => V.uebergabeProtokollZeileHTML(e).includes(wort) && V.uebergabeEintragBlattHTML(e).includes(wort));
function eintragMitVereinbarung(V, d) {
  d.uebergabeProtokoll = [];
  const e = V.uebergabeProtokollEintragen({ empfaenger: 'Praxis Probe', zweck: 'Behandlung', umfang: 'Entlassbrief' });
  return { e, vb: { kennung: e.kennung } };
}
for (const [status, zeichen] of [[400, 'uebergabeNichtAngenommenBadge'], [403, 'uebergabeNichtAngenommenBadge'], [500, 'uebergabeNichtAngenommenBadge'],
  [0, 'uebergabeNichtBestaetigtBadge'], [504, 'uebergabeNichtBestaetigtBadge'], [null, 'uebergabeNichtBestaetigtBadge'], [201, null]]) {
  test('[Austausch·Kern·Vereinbarung·Ausgang] ' + (status === null ? 'Frist nach der Übergabe' : 'Status ' + status) + ': Liste und Blatt tragen ' + (zeichen || 'kein Zeichen'), async () => {
    const { V } = ladeKern();
    const { e, vb } = eintragMitVereinbarung(V, await mitStelle(V));
    await sendeLauf(V, status, vb);
    assert.deepEqual(standZeichen(V, e), zeichen ? [V.STRINGS[zeichen]] : []);
    assert.equal(V.getData().uebergabeProtokoll.length, 1, 'der Eintrag bleibt, kein zweiter entsteht');
  });
}

test('[Austausch·Kern·Vereinbarung·Ausgang] kam das Senden nicht zustande, steht „Dokument nicht gesendet“', async () => {
  const { V } = ladeKern();
  const d = await mitStelle(V);
  V.ui.toast = () => {};
  const frueh = eintragMitVereinbarung(V, d);   // die Frist läuft ab, bevor die Brücke bereit ist
  const a = aufbau();
  const p = V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', frueh.vb, a.o);
  a.uhren.find((u) => u.ms === 10 * 60 * 1000).f();
  await p;
  assert.deepEqual(standZeichen(V, frueh.e), [V.STRINGS.uebergabeNichtGesendetBadge]);
  const zu = eintragMitVereinbarung(V, d);      // der Browser öffnet kein Fenster
  await V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', zu.vb, Object.assign({}, aufbau().o, { oeffnen: () => null }));
  assert.deepEqual(standZeichen(V, zu.e), [V.STRINGS.uebergabeNichtGesendetBadge]);
});

test('[Austausch·Kern·Vereinbarung·Ausgang] aus der Mappe: das Zeichen steht mit der Freigabe, vor der Auswahl der Stelle', () => {
  const { V } = ladeKern();
  const mappe = String(V.flowMappeSenden);
  assert.ok(mappe.indexOf("vereinbarungFreigabeHolen('austausch')") >= 0 && mappe.indexOf('vereinbarungFreigabeHolen') < mappe.indexOf('_gegenstelleWaehlen'));
  // Dass die Freigabe das Zeichen setzt: tests/vereinbarung-angebot-antwort.test.js [Ausgang·Eintrag].
});

// Zwei Versuche mit demselben Eintrag, wie im Dialog der Patientenkurzakte. 'zu' heißt: Der Browser öffnet kein Fenster.
for (const [eins, zwei, zeichen] of [[504, 'zu', 'uebergabeNichtBestaetigtBadge'], [403, 'zu', 'uebergabeNichtAngenommenBadge'],
  [504, 403, 'uebergabeNichtBestaetigtBadge'], [403, 504, 'uebergabeNichtBestaetigtBadge'], ['zu', 403, 'uebergabeNichtAngenommenBadge'], [504, 201, null]]) {
  test('[Austausch·Kern·Vereinbarung·Zweiter Versuch] erst ' + eins + ', dann ' + zwei + ': ' + (zeichen || 'kein Zeichen'), async () => {
    const { V } = ladeKern();
    const { e, vb } = eintragMitVereinbarung(V, await mitStelle(V));
    for (const versuch of [eins, zwei]) {
      if (versuch !== 'zu') { await sendeLauf(V, versuch, vb); continue; }
      V.ui.toast = () => {};
      await V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', vb, Object.assign({}, aufbau().o, { oeffnen: () => null }));
    }
    assert.deepEqual(standZeichen(V, e), zeichen ? [V.STRINGS[zeichen]] : []);
  });
}

for (const status of [201, 403]) {
  test('[Austausch·Kern·Vereinbarung·Übergabe] ab der Übergabe steht „nicht bestätigt“; kommt die Antwort ' + status + ' bei gesperrtem Depot, bleibt es dabei', async () => {
    const { V } = ladeKern();
    const d = await mitStelle(V);
    const { e, vb } = eintragMitVereinbarung(V, d);
    e.bestaetigung = 'nicht-gesendet';   // so steht der Eintrag aus der Mappe vor der Auswahl der Stelle
    V.ui.toast = () => {};
    const a = aufbau();
    const p = V.austauschSendenMitHinweis(MODUL, ENTLASSBRIEF, '18842-5', 'Entlassbrief', vb, a.o);
    assert.deepEqual(standZeichen(V, e), [V.STRINGS.uebergabeNichtGesendetBadge], 'vor der Übergabe');
    a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-bereit', fassung: 1 });
    assert.deepEqual(standZeichen(V, e), [V.STRINGS.uebergabeNichtBestaetigtBadge], 'nach der Übergabe');
    V.setData(null);
    a.senden(a.w, HERKUNFT, { typ: 'vd-austausch-gesendet', fassung: 1, id: a.gesendet[0].nachricht.id, status, ort: null });
    await p;
    V.setData(d);
    assert.deepEqual(standZeichen(V, e), [V.STRINGS.uebergabeNichtBestaetigtBadge], 'nach der Antwort');
  });
}

test('[Austausch·Kern·Vereinbarung·Ausgang] ging auf einem anderen Weg derselben Vereinbarung etwas hinaus, steht kein Zeichen, in beiden Reihenfolgen', async () => {
  const { V } = ladeKern();
  const d = await mitStelle(V);
  const eins = eintragMitVereinbarung(V, d);
  await sendeLauf(V, 403, eins.vb);
  assert.deepEqual(standZeichen(V, eins.e), [V.STRINGS.uebergabeNichtAngenommenBadge]);
  V._nachWeitergabeNachfragen('fhir-ips', 'abgebrochen', eins.vb, {});
  assert.equal(standZeichen(V, eins.e).length, 1, 'ein Abbruch ist keine Weitergabe');
  V._nachWeitergabeNachfragen('fhir-ips', 'download', eins.vb, {});
  assert.deepEqual(standZeichen(V, eins.e), [], 'erst abgelehnt, dann als Datei hinaus');
  const zwei = eintragMitVereinbarung(V, d);
  V._nachWeitergabeNachfragen('fhir-ips', 'download', zwei.vb, {});
  await sendeLauf(V, 403, zwei.vb);
  assert.deepEqual(standZeichen(V, zwei.e), [], 'erst als Datei hinaus, dann abgelehnt');
});

test('[Austausch·Kern·Einstiege] Mappe und Patientenkurzakte: erst die Vereinbarung, der Weg nur mit Gegenstelle', () => {
  const { V } = ladeKern();
  const q = (f) => String(V[f]);
  const mappe = q('flowMappeSenden');
  assert.ok(mappe.indexOf("vereinbarungFreigabeHolen('austausch')") >= 0);
  assert.ok(mappe.indexOf('vereinbarungFreigabeHolen') < mappe.indexOf('austauschSendenMitHinweis'), 'die Vereinbarung gilt auch hier');
  assert.match(q('_mappeSendenAngebot'), /gegenstellenFuer\(text\)/);
  assert.match(q('_mappeSendenAngebot'), /if \(!_austauschBrueckeUrl\(\)\) return null;/, 'ohne Adresse der Brücke in der Marke kein Knopf');
  const roh = fs.readFileSync(HTML_PATH, 'utf8');
  assert.match(roh, /if \(_mappeSendenAngebot\(e\)\) \{\n\s+koerperHTML \+= '<button type="button" class="btn btn-sek" data-mappe-senden=/);
  assert.match(roh, /bSenden\.onclick = \(\) => mappeAktivBestaetigen\(_aktivFunde, \(\) => flowMappeSenden\(id\)\)/);
  const ips = q('flowSummaryExport');
  assert.ok(ips.indexOf("mitVereinbarung(format") < ips.indexOf('austauschSendenMitHinweis'), 'im Auszug nach der Vereinbarung');
  assert.match(ips, /const senden = stellen\.length \? /);
  assert.match(ips, /\(_austauschBrueckeUrl\(\) && GEGENSTELLEN_VERWORFEN\.length\) \? \(\) => \{ if \(typeof ui !== 'undefined' && ui\.toast\) ui\.toast\(STRINGS\.austauschStelleNichtGeprueft, 'fehler'\)/, 'auch im Auszug wird der Ausfall genannt');
  assert.match(ips, /new Blob\(\[text\]/, 'derselbe Text wie die Datei');
  // Die Herausgabe aus dem Bereich endet auf der Seite „Fertig“ (flowAnlassExport): dort steht derselbe Weg, mit demselben Bündel.
  const anlass = q('flowAnlassExport');
  assert.match(anlass, /const summaryText = summary \? JSON\.stringify\(summary, null, 2\) : '';/, 'derselbe Text wie die Datei der Herausgabe');
  assert.match(anlass, /\(summaryText && _austauschBrueckeUrl\(\)\) \? gegenstellenFuer\(summaryText\) : \[\]/, 'nur mit Brücke und passender Stelle');
  assert.ok(anlass.indexOf("mitVereinbarung('anlass:'") < anlass.indexOf('austauschSendenMitHinweis'), 'auf der Seite „Fertig“ nach der Vereinbarung');
  const fertig = (senden) => V.anlassFertigHTML({ stelle: '', zeit: '12:00', wege: [], qr: false, link: false, senden });
  assert.ok(fertig(true).includes('data-fertig-senden>' + V.STRINGS.austauschSendenKnopf + '<'), 'mit Stelle steht der Knopf auf der Seite');
  assert.ok(!fertig(false).includes('data-fertig-senden'), 'Rot-Beweis: ohne Stelle kein Knopf');
  const d = V.leeresDepot();
  V.setData(d);
  assert.equal(V._mappeSendenAngebot({ autoritativ: true, inhalt: 'data:application/fhir+json;base64,' + Buffer.from(ENTLASSBRIEF).toString('base64') }), null, 'ohne Gegenstelle kein Angebot');
});

test('[Austausch·Kern·Marke] die Adresse der Brücke kommt aus dem Marken-Modul; ohne sie gibt es den Weg nicht', async () => {
  const marke = JSON.parse(fs.readFileSync(path.join(W, 'tools/marken/vivodepot-marke.json'), 'utf8'));
  assert.equal(marke.adressen.austauschBruecke, HERKUNFT + '/austausch/bruecke.html', 'die Adresse steht im Marken-Modul');
  // Das Produkt mit einer Marke ohne diese Adresse; alles andere, auch die Wege der Gegenstelle, trägt es.
  const { _standardProduktBaken } = require('./load-kern.js');
  const ordner = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'austausch-ohne-bruecke-'));
  const text = _standardProduktBaken(fs.readFileSync(path.join(W, 'vivodepot.html'), 'utf8'));
  const ohne = text.replace(/"austauschBruecke":\s*"[^"]*",?/g, '');
  assert.notEqual(ohne, text, 'Vorbedingung: das Produkt trägt die Adresse');
  fs.writeFileSync(path.join(ordner, 'vivodepot.html'), ohne);
  const { V } = ladeKern({ blank: true, htmlPfad: path.join(ordner, 'vivodepot.html') });
  fs.rmSync(ordner, { recursive: true, force: true });
  assert.equal(V.gegenstelleModulPruefen(MODUL).gueltig, true, 'Vorbedingung: die Gegenstelle gilt');
  assert.equal(V._austauschBrueckeUrl(), null, 'Vorbedingung: keine Marke bringt die Adresse');
  const a = aufbau();
  await assert.rejects(V.austauschSenden(MODUL, ENTLASSBRIEF, '18842-5', a.o), /austausch-keine-bruecke/);
  assert.deepEqual(a.geoeffnet, [], 'kein Fenster ohne Adresse');
  const d = V.leeresDepot();
  await signiertEinlassen(V, d, MODUL);
  const eintrag = { id: 'probe-entlassbrief', autoritativ: true, inhalt: 'data:application/fhir+json;base64,' + Buffer.from(ENTLASSBRIEF).toString('base64') };
  d.mappe = [eintrag];
  V.setData(d);
  assert.equal(V._mappeSendenAngebot(eintrag), null, 'ohne Adresse kein Knopf, auch mit Gegenstelle');
});
