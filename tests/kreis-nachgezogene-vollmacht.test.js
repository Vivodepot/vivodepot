'use strict';
/* Befund KREIS-NACHGEZOGENE-VOLLMACHT-UNGEFILTERT (23.12.2026, HOCH): Verweist ein Konto auf eine Bankvollmacht, zieht der Zuschnitt eines
   Empfängerkreises deren Zeile aus den Vorsorgedokumenten nach (verweisZieleNachziehen). Die Zeile kam ungefiltert mit, samt Ablageort und
   jeder anderen geschützten Unterangabe; der Kreis mit dem Bereich Vorsorge hält sie zurück. Jetzt geht sie durch dieselben Filter. Die
   Probe gilt der Klasse: jeder enge Baustein mit Verweisen auf Vollmachten, in Datei, Code, PDF und Fach. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'Vollmacht-Inhaberin-2026!';
const PW_KREIS = 'Vollmacht-Kreis-2026!';
const KERN = path.join(__dirname, '..', 'vivodepot.html');
const kopie = (o) => JSON.parse(JSON.stringify(o));
const marken = (o) => [...new Set((JSON.stringify(o) || '').match(/MARKE-[A-Za-z]+/g) || [])].sort();

async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const tochter = V.personHinzufuegen({ name: 'Tochter Muster', tel: '0221 555001' });
  const geschuetzt = V.feldDefFuer('advanceCare', 'provisionInstruments').unterFelder.filter((u) => u.sensibel && !/^ref/.test(u.typ)).map((u) => u.id);
  assert.ok(geschuetzt.includes('storageLocation') && geschuetzt.length > 10, 'Vorbedingung: die Definition nennt geschützte Unterangaben');
  const zeile = (id, instrument) => Object.assign({ id, instrument, authorizedPersons: [{ ref: tochter }] }, Object.fromEntries(geschuetzt.map((u) => [u, 'MARKE-' + u])));
  const d = V.getData();
  d.sektoren.advanceCare = { provisionInstruments: [Object.assign(zeile('v-bank', 'enduring-power-of-attorney'), { typeOfPowerOfAttorney: 'bank' }), zeile('v-vorsorge', 'enduring-power-of-attorney')] };
  d.sektoren.finance = { accounts: [{ id: 'k1', accountType: 'Girokonto', bankingPowersOfAttorneyFrom: [{ ref: 'v-bank' }, { ref: 'v-vorsorge' }] }] };
  for (const b of V.bereicheAlle()) if (b.id !== 'advanceCare') d.sektoren[b.id] = Object.assign({}, d.sektoren[b.id], { verweisTest: [{ ref: 'v-bank' }, { ref: 'v-vorsorge' }] });
  V.setData(d);
  return { V, tochter };
}
// Die vier Wege zum Kreis: was der Empfänger wirklich liest, nicht nur der Zuschnitt.
async function wege(V, bausteine, opts) {
  const kreis = { id: 'k', name: 'Kreis', bausteine };
  const datei = (await V.empfaengerJweOeffnen((await V.empfaengerDateiErzeugen(kreis, PW_KREIS)).jwe, [PW_KREIS])).inhalt;
  const code = (await V.empfaengerQrPayloadBauen(kreis, PW_KREIS)).inhalt;
  const pdf = V.empfaengerPdfModell(kreis).modell;
  const d = kopie(V.getData()); d.empfaengerkreise = []; V.setData(d);
  await V.empfaengerkreisSetzen({ name: 'Kreis', bausteine });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_KREIS);
  const F = ladeKern(opts).V;
  await F.depotLaden(kopie(await V.depotSerialisierenV4()), PW_KREIS);
  return { datei, code, pdf, fach: F.getData() };
}

test('[Kreis·Nachgezogen·Klasse] keine nachgezogene Vollmacht bringt einem engen Kreis eine geschützte Unterangabe, in Datei, Code, PDF und Fach', async () => {
  const { V } = await depot();
  // Notfall und Pflege führen die Vorsorgedokumente selbst und ungefiltert (U2-ADR-128); dort zieht kein Verweis sie nach.
  const enge = V.empfaengerBausteineAlle().filter((b) => !b.weit && !['notfall', 'pflege'].includes(b.id)).map((b) => b.id);
  assert.ok(enge.length >= 10, 'Kontrolle: es gibt enge Bausteine');
  const zuviel = [];
  for (const id of enge) for (const [weg, inhalt] of Object.entries(await wege(V, [id]))) if (marken(inhalt).length) zuviel.push(id + '/' + weg + ': ' + marken(inhalt).length);
  assert.deepEqual(zuviel, []);
});

test('[Kreis·Nachgezogen] die Vollmacht selbst kommt weiter mit, mit ihrer Art und der bevollmächtigten Person', async () => {
  const { V, tochter } = await depot();
  const { datei, pdf } = await wege(V, ['bereich:finance']);
  assert.deepEqual(datei.sektoren.advanceCare.provisionInstruments.map((z) => z.id).sort(), ['v-bank', 'v-vorsorge']);
  const zeile = datei.sektoren.advanceCare.provisionInstruments.find((z) => z.id === 'v-vorsorge');   // Bevollmächtigte führt der Katalog nur hier
  assert.deepEqual(zeile.authorizedPersons, [{ ref: tochter }]);
  assert.ok(datei.menschen.some((m) => m.id === tochter && m.tel === '0221 555001'));
  assert.match(JSON.stringify(pdf), /Vorsorgevollmacht · Tochter Muster/, 'das PDF druckt die nachgezogene Zeile');
});

test('[Kreis·Nachgezogen] eine Freigabe des Kreises gilt auch für die nachgezogene Zeile; ist die ganze Liste geschützt, kommt sie nicht mit', async () => {
  const { V } = await depot();
  const frei = V.empfaengerZuschnittModell({ id: 'k', bausteine: ['bereich:finance'], freigaben: ['advanceCare.liste:provisionInstruments:*:storageLocation'] });
  assert.deepEqual(marken(frei), ['MARKE-storageLocation']);
  const d = V.getData(); d.sensibelFelder = { advanceCare: { provisionInstruments: true } }; V.setData(d);
  const zu = V.empfaengerZuschnittModell({ id: 'k', bausteine: ['bereich:finance'] });
  assert.equal(zu.sektoren.advanceCare, undefined, 'auch der Bereich wird nicht genannt');
});

test('[Kreis·Nachgezogen] der weite Baustein trägt weiter alles (U2-ADR-156 §3)', async () => {
  const { V } = await depot();
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  assert.ok(marken(V.empfaengerZuschnittModell({ id: 'k', bausteine: [weit.id] })).includes('MARKE-storageLocation'));
});

test('[Kreis·Nachgezogen·Rot-Beweis] ohne den Filter gehen Ablageort und weitere geschützte Angaben mit', async () => {
  const html = fs.readFileSync(KERN, 'utf8'), stelle = 'verweisZieleNachziehen(subset, quelle, ausgenommen, registerKopie, instrumentKopie);';
  assert.equal(html.split(stelle).length, 2, 'der Filter steht nicht mehr an seinem Ort, die Probe muss nachgezogen werden');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nachgezogen-'));
  try {
    const opts = { htmlPfad: path.join(dir, 'vivodepot.html'), backen: true };
    fs.writeFileSync(opts.htmlPfad, html.replace(stelle, 'verweisZieleNachziehen(subset, quelle, ausgenommen, registerKopie);'));
    const { V } = await depot(opts);
    const w = await wege(V, ['bereich:finance'], opts);
    for (const weg of ['datei', 'code', 'fach']) assert.ok(marken(w[weg]).includes('MARKE-storageLocation'), weg);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
