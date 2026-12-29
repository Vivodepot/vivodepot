'use strict';
/* Befund FACH-NOTFALLKONTAKT-OHNE-PERSON (23.12.2026, HOCH): Das Fach eines Empfängerkreises öffnet eine Einheit nur, wenn der Zuschnitt sie
   ganz trägt. Personen, Institutionen und Vorsorgedokumente trägt er fast immer gekürzt: Der Notfallkontakt stand im Fach ohne Name und
   Nummer, die Hausarztpraxis und die Bankvollmacht fehlten. Jetzt stehen die Listen gekürzt in eigenen Einheiten (COMPARTMENT_LISTS).
   Gehalten wird: das Fach trägt genau die Listen der Datei für den Kreis; es kann nichts darüber hinaus entschlüsseln; Zahl und Länge der
   Einheiten verraten weder Kreise noch Inhalt; die Inhaberin liest und speichert die volle Liste. Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'Eigene-Listen-Inhaberin-2026!';
const PW_FACH = 'Eigene-Listen-Kreis-2026!';
const KERN = path.join(__dirname, '..', 'vivodepot.html');
const kopie = (o) => JSON.parse(JSON.stringify(o));
const liste = (d, name) => (name === 'provisionInstruments' ? ((d.sektoren || {}).advanceCare || {}).provisionInstruments : d[name]) || [];
const OPTS = { zusatzBindungen: ['_fachTuerSchluessel', '_fachSchluesselAusRoh', 'VdCrypto', 'base64ToBytes', 'COMPARTMENT_LISTS'] };

const RECHT = { rechtsraum: 'DE', rechtsraumAngenommen: true, katalogStand: null };   // trägt das Öffnen sonst nach

async function depot(bausteine, opts) {
  const { V } = ladeKern(Object.assign({}, OPTS, opts));
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const id = {};
  for (const [k, p] of Object.entries({ tochter: { name: 'Tina Tochter', tel: '0221 555001' }, privat: { name: 'Paula Privat', tel: '0221 555002', nichtMitgeben: true },
    fremd: { name: 'Frieda Fremd', tel: '0221 555003' } })) id[k] = V.personHinzufuegen(p);
  const d = V.getData();
  // Direkt im Eintrag: das Anlegen speichert das Geschlecht erst mit dem Modul aus Karte 978.
  d.menschen.find((m) => m.id === id.tochter).gender = 'w';
  d.institutionen = [{ id: 'i-praxis', name: 'Praxis Beispiel', tel: '0221 555010' }, { id: 'i-fremd', name: 'Verein Fremdbeispiel' }];
  d.sektoren.advanceCare = { provisionInstruments: [
    { id: 'v-bank', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', ...RECHT, storageLocation: 'GEHEIMORT-BANK' },
    { id: 'v-vorsorge', instrument: 'enduring-power-of-attorney', ...RECHT, authorizedPersons: [{ ref: id.tochter }, { ref: id.privat }], storageLocation: 'GEHEIMORT-VORSORGE' },
    { id: 'v-fremd', instrument: 'living-will', ...RECHT, storageLocation: 'GEHEIMORT-FREMD' }] };
  d.sektoren.health = Object.assign({}, d.sektoren.health, { emergencyContacts: [{ ref: id.tochter }], verweisTest: { ref: 'i-praxis' } });
  d.sektoren.finance = { accounts: [{ id: 'k1', bank: 'Bank Beispiel', bankingPowersOfAttorneyFrom: [{ ref: 'v-bank' }, { ref: 'v-vorsorge' }] }] };
  V.setData(d);
  for (const [i, b] of bausteine.entries()) {
    await V.empfaengerkreisSetzen({ name: 'Kreis ' + i, bausteine: b });
    await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[i], PW_FACH + i);
  }
  return { V, id };
}
const datei = async (V) => kopie(await V.depotSerialisierenV4());
async function fach(u, i, opts) {
  const { V } = ladeKern(Object.assign({}, OPTS, opts));
  await V.depotLaden(kopie(u), PW_FACH + i);
  return V;
}
// Jede Einheit, die der Schlüssel des Fachs öffnet, ohne das Verzeichnis zu fragen: über JEDEN Eintrag und JEDEN Umschlag der Datei.
async function allesEntschluesselbare(u, i) {
  const Z = ladeKern(OPTS).V.__zusatz;
  const raus = [];
  let tueren = 0;
  for (const e of u.umschlagTabelle.slice(1)) {
    let key;
    try {
      const tuer = await Z._fachTuerSchluessel(PW_FACH + i, Z.base64ToBytes(e.kdf.salt), Z.base64ToBytes(e.kdf.tuerSalt), u.depotUUID);
      key = await Z._fachSchluesselAusRoh(await Z.VdCrypto.decryptDepot(e.fachSchluessel, tuer, Z.VdCrypto.aadEinheit(u.depotUUID, e.kennung)));
    } catch (_) { continue; }
    tueren++;
    for (const eintrag of u.umschlagTabelle) for (const [adresse, wickel] of Object.entries(eintrag.umschlaege)) {
      const aad = Z.VdCrypto.aadEinheit(u.depotUUID, adresse);
      try { raus.push(await Z.VdCrypto.decryptDepot(u.einheiten[adresse], await Z.VdCrypto.schluesselEntwickeln(wickel, key, aad), aad)); } catch (_) { /* nicht für dieses Fach */ }
    }
  }
  assert.equal(tueren, 1, 'Kontrolle: das Passwort öffnet genau ein Fach');
  return raus;
}

test('[Fach·Eigene Listen] der Notfallkontakt steht im Fach Gesundheit mit Name und Nummer, die Praxis ebenso, sonst niemand', async () => {
  const { V, id } = await depot([['bereich:health']]);
  assert.equal(V.getData().menschen.find((m) => m.id === id.tochter).gender, 'w', 'Kontrolle: bei der Inhaberin steht das Geschlecht');
  const d = (await fach(await datei(V), 0)).getData();
  assert.deepEqual(d.menschen.map((m) => [m.id, m.name, m.tel]), [[id.tochter, 'Tina Tochter', '0221 555001']]);
  assert.deepEqual(d.institutionen.map((x) => [x.id, x.tel]), [['i-praxis', '0221 555010']]);
  assert.ok(!('gender' in d.menschen[0]), 'das geschützte Geschlecht fehlt, die Person nicht');
});

test('[Fach·Eigene Listen] die Bankvollmacht steht im Fach Finanzen, ohne ihre geschützten Angaben, die private Person nur mit ihrer Rolle', async () => {
  const { V, id } = await depot([['bereich:finance']]);
  const d = (await fach(await datei(V), 0)).getData();
  assert.deepEqual(liste(d, 'provisionInstruments').map((z) => z.id), ['v-bank', 'v-vorsorge']);
  const personen = liste(d, 'provisionInstruments')[1].authorizedPersons;
  assert.equal(personen[0].ref, id.tochter);
  assert.deepEqual([personen[1].ref, personen[1].override], [undefined, 'Privat']);
  assert.doesNotMatch(JSON.stringify(d), /GEHEIMORT/);
});

test('[Fach·Eigene Listen·Klasse] jeder enge Baustein: das Fach trägt genau die Listen der Datei für den Kreis', async () => {
  const { V } = await depot([]);
  const enge = V.empfaengerBausteineAlle().filter((b) => !b.weit).map((b) => b.id);
  assert.ok(enge.length >= 10);
  for (const b of enge) {
    const d = V.getData(); d.empfaengerkreise = []; V.setData(d);
    await V.empfaengerkreisSetzen({ name: 'K', bausteine: [b] });
    const k = V.empfaengerkreiseListe()[0];
    const soll = kopie(V.empfaengerZuschnittModell(k));
    await V.empfaengerkreisFachEinrichten(k, PW_FACH + 0);
    const ist = kopie((await fach(await datei(V), 0)).getData());
    for (const name of ['menschen', 'institutionen', 'provisionInstruments', 'dokumente']) assert.deepEqual(liste(ist, name), liste(soll, name), b + ' · ' + name);
  }
});

test('[Fach·Eigene Listen·Klasse] kein enges Fach kann einen fremden oder privaten Namen, eine Nummer oder eine geschützte Angabe entschlüsseln', async () => {
  const { V, id } = await depot([['bereich:health'], ['bereich:finance'], ['bereich:advanceCare']]);
  const u = await datei(V);
  for (const i of [0, 1, 2]) {
    const text = JSON.stringify(await allesEntschluesselbare(u, i));
    assert.match(text, /Tina Tochter/, 'Kontrolle: das Fach öffnet seine Liste');
    assert.doesNotMatch(text, /Frieda Fremd|0221 555003|Verein Fremdbeispiel|Paula Privat|0221 555002|GEHEIMORT|"gender"/, 'Fach ' + i);
    assert.ok(!text.includes(id.privat), 'Fach ' + i + ': auch nicht die Kennung der privaten Person');
  }
});

// Ohne Passwort: wie viele Einheiten die Datei hat und wie lang die Einheiten sind, die nicht im Verzeichnis der Inhaberin stehen.
async function aufbau(V) {
  const Z = V.__zusatz, u = await datei(V);
  const gelesen = ladeKern(OPTS).V;
  let geheim = null;
  const d = V.getData();
  assert.ok(d);
  await gelesen.depotLaden(kopie(u), PW);
  const anker = await gelesen.__zusatz.VdCrypto.depotSchluessel(Z.base64ToBytes(u.depotSalt), u.depotUUID);
  geheim = await gelesen.__zusatz.VdCrypto.decryptDepot(u.umschlagTabelle[0].geheim, anker, Z.VdCrypto.aadEinheit(u.depotUUID, u.umschlagTabelle[0].kennung));
  const eigene = Object.keys(u.einheiten).filter((a) => !geheim.adressen.includes(a));
  const laengen = {};
  for (const a of eigene) { const n = u.einheiten[a].ct.length; laengen[n] = (laengen[n] || 0) + 1; }
  return { faecher: u.umschlagTabelle.length - 1, eigene: eigene.length, laengen: Object.values(laengen).sort() };
}
test('[Fach·Eigene Listen·Hülle] Zahl und Längen sind gleich, ob kein Kreis, einer, drei oder ein abgelaufener ein Fach hat', async () => {
  const soll = await aufbau((await depot([])).V);
  assert.equal(soll.eigene, soll.faecher * 4, 'je Eintrag hinter Platz 0 und je Liste genau eine Einheit');
  assert.ok(soll.laengen.every((n) => n % soll.faecher === 0), 'je Liste alle Einheiten gleich lang: ' + soll.laengen);
  assert.deepEqual(await aufbau((await depot([['bereich:health']])).V), soll);
  assert.deepEqual(await aufbau((await depot([['bereich:health'], ['bereich:finance'], ['bereich:pets']])).V), soll);
  const { V } = await depot([['bereich:health']]);
  V.getData().empfaengerkreise[0].giltBis = '2020-01-01';
  assert.deepEqual(await aufbau(V), soll, 'abgelaufen');
});

// Mit langen Listen: unter 1 KiB sind alle Einheiten gleich lang, dort fiele ein Unterschied nicht auf.
async function eigeneLaengen(bausteine) {
  const { V } = await depot([]);
  for (let i = 0; i < 40; i++) V.personHinzufuegen({ name: 'Person Beispiel ' + i, tel: '0221 5552' + String(i).padStart(2, '0'), anmerkung: 'Erfundene Angabe '.repeat(4) });
  for (const [i, b] of bausteine.entries()) {
    await V.empfaengerkreisSetzen({ name: 'Kreis ' + i, bausteine: b });
    await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[i], PW_FACH + i);
  }
  const Z = V.__zusatz, u = await datei(V), anker = await Z.VdCrypto.depotSchluessel(Z.base64ToBytes(u.depotSalt), u.depotUUID);
  const aad = (a) => Z.VdCrypto.aadEinheit(u.depotUUID, a), { umschlaege, geheim, kennung } = u.umschlagTabelle[0];
  const { adressen } = await Z.VdCrypto.decryptDepot(geheim, anker, aad(kennung));
  const eigene = [], volle = {};
  for (const a of Object.keys(u.einheiten)) {
    const { name } = await Z.VdCrypto.decryptDepot(u.einheiten[a], await Z.VdCrypto.schluesselEntwickeln(umschlaege[a], anker, aad(a)), aad(a));
    if (!Z.COMPARTMENT_LISTS.includes(name)) continue;
    if (adressen.includes(a)) volle[name] = u.einheiten[a].ct.length; else eigene.push([name, u.einheiten[a].ct.length]);
  }
  return { eigene, volle };
}
test('[Fach·Eigene Listen·Hülle] bei langen Listen ist jede eigene Einheit so lang wie die volle Liste, auch wenn jeder Platz belegt ist', async () => {
  for (const kreise of [[], [['bereich:health']], [['bereich:health'], ['bereich:finance'], ['bereich:advanceCare']]]) {
    const { eigene, volle } = await eigeneLaengen(kreise);
    assert.ok(volle.menschen > 4096, 'Kontrolle: die volle Liste ist länger als eine Stufe');
    assert.equal(eigene.length, 12);
    for (const [name, laenge] of eigene) assert.equal(laenge, volle[name], kreise.length + ' Kreise · ' + name);
  }
});

test('[Fach·Eigene Listen·Klasse] zwei Kreise mit derselben Kennung öffnen je nur ihre eigenen Listen, und die Tabelle bleibt aufgefüllt', async () => {
  const { V } = await depot([]);
  await V.empfaengerkreisSetzen({ name: 'Gesundheit', bausteine: ['bereich:health'] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_FACH + 0);
  const erster = V.getData().empfaengerkreise;   // so entsteht es: zwei Geräte vergeben dieselbe nächste Nummer, danach werden die Fassungen zusammengeführt
  V.getData().empfaengerkreise = [];
  await V.empfaengerkreisSetzen({ name: 'Haustiere', bausteine: ['bereich:pets'] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_FACH + 1);
  V.getData().empfaengerkreise = erster.concat(V.getData().empfaengerkreise);
  const u = await datei(V), kennungen = u.umschlagTabelle.map((e) => e.kennung);
  assert.equal(new Set(kennungen).size, kennungen.length - 1, 'Kontrolle: eine Kennung steht zweimal');
  assert.equal(u.umschlagTabelle.length % 4, 0);
  assert.match(JSON.stringify(await allesEntschluesselbare(u, 0)), /Tina Tochter/, 'Kontrolle: der erste Kreis liest seine Liste');
  assert.doesNotMatch(JSON.stringify(await allesEntschluesselbare(u, 1)), /Tina Tochter|0221 555001|Praxis Beispiel/);
});

test('[Fach·Eigene Listen·Frist] ein abgelaufenes Fach öffnet keine einzige Einheit', async () => {
  const { V } = await depot([['bereich:health']]);
  V.getData().empfaengerkreise[0].giltBis = '2020-01-01';
  assert.deepEqual(await allesEntschluesselbare(await datei(V), 0), []);
});

test('[Fach·Eigene Listen·Prüfung] eine veränderte oder entfernte eigene Einheit weist das Fach ab', async () => {
  const { V } = await depot([['bereich:health']]);
  const u = await datei(V);
  const Z = V.__zusatz, voll = new Set();
  const e = u.umschlagTabelle[1];
  const tuer = await Z._fachTuerSchluessel(PW_FACH + 0, Z.base64ToBytes(e.kdf.salt), Z.base64ToBytes(e.kdf.tuerSalt), u.depotUUID);
  const key = await Z._fachSchluesselAusRoh(await Z.VdCrypto.decryptDepot(e.fachSchluessel, tuer, Z.VdCrypto.aadEinheit(u.depotUUID, e.kennung)));
  const geheim = await Z.VdCrypto.decryptDepot(e.geheim, key, Z.VdCrypto.aadEinheit(u.depotUUID, e.kennung));
  let ziel = null;
  for (const a of geheim.adressen) {
    const aad = Z.VdCrypto.aadEinheit(u.depotUUID, a);
    const klar = await Z.VdCrypto.decryptDepot(u.einheiten[a], await Z.VdCrypto.schluesselEntwickeln(e.umschlaege[a], key, aad), aad);
    voll.add(klar.name); if (klar.name === 'menschen') ziel = a;
  }
  assert.ok(ziel && voll.has('institutionen'), 'Kontrolle: das Fach führt seine Listen im Verzeichnis');
  const anders = kopie(u), ct = anders.einheiten[ziel].ct;
  anders.einheiten[ziel].ct = (ct[0] === 'A' ? 'B' : 'A') + ct.slice(1);
  await assert.rejects(() => fach(anders, 0));
  const weg = kopie(u); delete weg.einheiten[ziel];
  await assert.rejects(() => fach(weg, 0), /laden-adresse-ohne-einheit/);
});

test('[Fach·Eigene Listen·Volles Depot] die Inhaberin liest und speichert die volle Liste, das Fach schreibt nicht', async () => {
  const { V } = await depot([['bereich:health'], ['bereich:finance']]);
  const vorher = kopie(V.getData()), u = await datei(V);
  const { V: I } = ladeKern();
  await I.depotLaden(kopie(u), PW);
  for (const n of ['menschen', 'institutionen', 'provisionInstruments']) assert.deepEqual(kopie(liste(I.getData(), n)), liste(vorher, n), n);
  const { V: J } = ladeKern();
  await J.depotLaden(kopie(await I.depotSerialisierenV4()), PW);
  for (const n of ['menschen', 'institutionen', 'provisionInstruments']) assert.deepEqual(kopie(liste(J.getData(), n)), liste(vorher, n), n + ' nach dem Speichern');
  const E = await fach(u, 0);
  assert.throws(() => E.personHinzufuegen({ name: 'Neu' }), (e) => e.code === 'fach-nur-lesen');
  await assert.rejects(async () => E.depotSerialisieren(), 'über ein Fach geöffnet wird nicht gespeichert');
});

test('[Fach·Eigene Listen·Rot-Beweis] ohne die eigenen Einheiten fehlen Person, Praxis und Vollmacht im Fach', async () => {
  const html = fs.readFileSync(KERN, 'utf8'), stelle = '      const meine = new Set(ownAddresses[i + 1] || []);';
  assert.equal(html.split(stelle).length, 2, 'die Stelle steht nicht mehr an ihrem Ort, die Probe muss nachgezogen werden');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fach-listen-'));
  try {
    const opts = { htmlPfad: path.join(dir, 'vivodepot.html'), backen: true };
    fs.writeFileSync(opts.htmlPfad, html.replace(stelle, '      const meine = new Set();'));
    const { V } = await depot([['bereich:health'], ['bereich:finance']], opts);
    const u = await datei(V);
    const g = (await fach(u, 0)).getData(), f = (await fach(u, 1)).getData();
    assert.deepEqual([liste(g, 'menschen').length, liste(g, 'institutionen').length, liste(f, 'provisionInstruments').length], [0, 0, 0]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Eine Vollmacht, von der die Person alles zurücknimmt, steht im Fach nicht einmal mit ihrer Kennung: Eine gekürzte Liste öffnet nie die volle Einheit, und
   bleibt keine Zeile, gibt es keine eigene Einheit, auch keine leere. */
const VOLLMACHT_ANGABEN = ['instrument', 'typeOfPowerOfAttorney', 'authorizedPersons', 'storageLocation'];
async function vollmachtenZurueck(bausteine, opts) {
  const { V } = await depot(bausteine, opts);
  for (const id of VOLLMACHT_ANGABEN) V.sensibelFeldSetzen('advanceCare', 'liste:provisionInstruments:enduring-power-of-attorney:' + id, true);
  return datei(V);
}
const zeilenKennung = (einheiten, id) => JSON.stringify(einheiten).replace(/\\/g, '').includes('"id":"' + id + '"');
test('[Fach·Leere Zeile] fällt eine Zeile weg, öffnet das Fach nie die volle Liste; fällt jede weg, gibt es keine Einheit dafür', async () => {
  const u = await vollmachtenZurueck([['bereich:finance'], ['bereich:advanceCare']]);
  const finanzen = await allesEntschluesselbare(u, 0), vorsorge = await allesEntschluesselbare(u, 1);
  for (const id of ['v-bank', 'v-vorsorge']) {
    assert.ok(!zeilenKennung(finanzen, id), 'Finanzen: ' + id);
    assert.ok(!zeilenKennung(vorsorge, id), 'Vorsorge: ' + id);
  }
  assert.ok(!finanzen.some((x) => JSON.stringify(x) === '[]' || x === '[]'), 'keine leere Einheit');
  assert.deepEqual(liste((await fach(u, 0)).getData(), 'provisionInstruments'), []);
  assert.deepEqual(liste((await fach(u, 1)).getData(), 'provisionInstruments').map((z) => z.id), ['v-fremd'], 'die Patientenverfügung bleibt');
});
test('[Fach·Leere Zeile·Rot-Beweis] ohne die Kürzung öffnet das Fach die Kennungen der zurückgenommenen Vollmachten', async () => {
  const html = fs.readFileSync(KERN, 'utf8'), stelle = 'function _withoutEmptiedParts(subset, source) {\n';
  assert.equal(html.split(stelle).length, 2, 'die Stelle steht nicht mehr an ihrem Ort, die Probe muss nachgezogen werden');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fach-leere-zeile-'));
  try {
    const opts = { htmlPfad: path.join(dir, 'vivodepot.html'), backen: true };
    fs.writeFileSync(opts.htmlPfad, html.replace(stelle, (a) => a + '  return subset;\n'));
    const u = await vollmachtenZurueck([['bereich:finance'], ['bereich:advanceCare']], opts);
    assert.ok(zeilenKennung(await allesEntschluesselbare(u, 1), 'v-bank'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
