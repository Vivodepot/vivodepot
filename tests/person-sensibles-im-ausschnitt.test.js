'use strict';
/* Teil von PERSON-GESCHLECHT-WIRD-NICHT-GESPEICHERT (23.12.2026): das Geschlecht einer Person ist sensibel und geht nur mit Freigabe in Ausgaben.
   Kreis, Fach und Angehörigen-Sicht nahmen die Person als Ganzes aus dem Register. Der Filter gilt, bevor das Modul das Geschlecht speichert;
   darum steht es hier direkt im Eintrag. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('person-felder-probe-2026!');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  return V;
}
function mitGeschlecht(V, gender) {
  const id = V.personHinzufuegen({ name: 'Nachbar Beispiel', tel: '0221 555001' });
  V.getData().menschen.find((m) => m.id === id).gender = gender;
  return id;
}

test('[Person·Anlegen] „verstorben“ steht schon beim Anlegen im Eintrag', async () => {
  const V = await depot(), id = V.personHinzufuegen({ name: 'Nachbar Beispiel', verstorben: true });
  assert.equal(V.getData().menschen.find((m) => m.id === id).verstorben, true);
});

test('[Person·Geschlecht] ohne Freigabe nennt es keine Ausgabe', async () => {
  const V = await depot();
  const id = mitGeschlecht(V, 'w');
  const label = V.MENSCHEN_REGISTER_FELD.unterFelder.find((u) => u.id === 'gender').optionen.find((o) => o.wert === 'w').label;
  const nennt = (x) => { const t = typeof x === 'string' ? x : JSON.stringify(x); return t.includes('"gender"') || t.includes(label); };
  const ausgaben = {
    json: (o) => V.vollExportJSON(o), pdf: (o) => V.bereichVollModell('people', o), vcard: () => V.vcardMenschen(), zeile: () => V.personVollzeile({ ref: id }),
  };
  for (const [name, aus] of Object.entries(ausgaben)) {
    // Der Voll-Export ohne Freigabe trägt keine Person; mit Freigabe steht sie darin.
    assert.ok(JSON.stringify(aus({ sensibel: name === 'json' })).includes('Nachbar Beispiel'), 'Vorbedingung: die Person steht in ' + name);
    assert.ok(!nennt(aus({ sensibel: false })), 'ohne Freigabe steht das Geschlecht in: ' + name);
  }
  for (const name of ['json', 'pdf']) assert.ok(nennt(ausgaben[name]({ sensibel: true })), 'mit Freigabe fehlt es in: ' + name);
});

/* Die Wege, die eine Person als Ganzes aus dem Register nehmen (Krypto-Lesung 23.12.2026): die Datei je Baustein eines Kreises, das
   Fach in der Datei, die Angehörigen-Sicht und die Antwort auf eine Anfrage. Sensible Unterfelder fehlen dort, außer im weiten
   Baustein oder mit eigener Freigabe der Person. Zurück kommt, in welchen Wegen die Person steht und in welchen ihr Geschlecht. */
const ZUSATZ = ['angehoerigenCacheModell', 'empfaengerZuschnittModell', 'empfaengerBausteineAlle'];
const FACH_PW = 'person-felder-fach-2026!';
async function wege(opts, freigeben) {
  const V = await depot(Object.assign({ zusatzBindungen: ZUSATZ }, opts)), Z = V.__zusatz;
  const id = mitGeschlecht(V, 'd');
  // Ein Verweis zieht die Person auch dort nach, wo ein Baustein die Liste nicht trägt.
  const d = V.getData();
  d.sektoren.people = Object.assign({}, d.sektoren.people, { spouseOrCivilPartner: { ref: id } });
  V.setData(d);
  if (freigeben) V.sensibelFeldSetzen('people', 'liste:' + V.MENSCHEN_REGISTER_FELD.id + ':*:gender', false);
  const da = [], mit = [];
  const messen = (name, x) => {
    const m = ((x && x.menschen) || []).find((p) => p && p.name === 'Nachbar Beispiel');
    if (m) da.push(name);
    if (m && m.gender) mit.push(name);
  };
  messen('Angehörige', Z.angehoerigenCacheModell());
  for (const b of Z.empfaengerBausteineAlle()) messen(b.weit ? 'weit' : b.id, Z.empfaengerZuschnittModell({ id: 'k', name: 'Kreis', bausteine: [b.id] }));
  await V.empfaengerkreisSetzen({ name: 'Fachkreis', bausteine: ['bereich:people'] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], FACH_PW);
  const datei = JSON.parse(JSON.stringify(await V.depotSerialisierenV4()));
  const { V: F } = ladeKern(opts);
  await F.depotLaden(datei, FACH_PW);
  messen('Fach', F.getData());
  const antwort = V.anfrageAntwortDatensatz({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Stelle Beispiel', zweck: 'Probe', grundlage: 'Einwilligung',
    vorgang: 'PROBE-1', gestelltAm: '2026-12-23', gueltigBis: '2099-12-31', antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' },
    felder: ['people.menschen', 'people.spouseOrCivilPartner'].map((kennung) => ({ kennung, zweck: 'Probe', pflicht: false })) }, {});
  const text = JSON.stringify(antwort);
  if (text.includes('Nachbar Beispiel')) da.push('Antwort');
  if (/"gender"|divers/.test(text)) mit.push('Antwort');
  return { da, mit };
}

test('[Person·Geschlecht] Kreis, Fach, Angehörigen-Sicht und Antwort tragen die Person ohne ihr Geschlecht, nur der weite Baustein trägt es', async () => {
  const { da, mit } = await wege();
  for (const weg of ['Angehörige', 'weit', 'bereich:people', 'Antwort']) assert.ok(da.includes(weg), 'Vorbedingung: die Person steht in ' + weg + ' (' + da + ')');
  assert.deepEqual(mit, ['weit']);
});

test('[Person·Geschlecht] hat die Person es selbst freigegeben, geht es mit; die Antwort nennt von einer Person nur den Namen', async () => {
  const { da, mit } = await wege({}, true);
  assert.ok(da.includes('Antwort'), 'Vorbedingung: die Person steht in der Antwort');
  assert.deepEqual(mit, da.filter((weg) => weg !== 'Antwort'));
  assert.ok(da.includes('Fach'), 'das Fach trägt die Person');
});

test('[Person·Geschlecht·Rot-Beweis] ohne den Filter steht es in jedem engen Weg', async () => {
  const kern = fs.readFileSync(process.env.KERN_HTML_PATH || path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const kopf = 'function _personWithoutSensitive(person, source) {';
  assert.equal(kern.split(kopf).length, 2, 'Vorbedingung: ein Filter für Kreis, Fach und Angehörigen-Sicht');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'person-ausschnitt-'));
  try {
    const htmlPfad = path.join(ordner, 'kern.html');
    fs.writeFileSync(htmlPfad, kern.replace(kopf, kopf + ' return tiefKopie(person);'));
    const { mit } = await wege({ htmlPfad, backen: true });
    for (const weg of ['Angehörige', 'Fach', 'bereich:people']) assert.ok(mit.includes(weg), 'fällt nicht auf: ' + weg);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
