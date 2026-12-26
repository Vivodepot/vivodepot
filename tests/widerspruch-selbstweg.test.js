'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Widerspruch auf dem Selbstweg (07.11.2026, Befund WIDERSPRUCH-SELBSTWEG)
   ────────────────────────────────────────────────────────────────────────
   Bis hierher hielt nur die haltende Person einen Widerspruch fest, am
   Anker-Eintrag. Damit hing die Stimme der Person am guten Willen genau der
   Person, gegen die sie widerspricht, und der Widerspruch reiste nicht mit
   der Übergabe-Datei.
   Jetzt schreibt die Person ihn in ihre eigene Kopie, mit ihrem eigenen
   Passwort (Selbstbedienung, U2-ADR-123): in `eigeneWidersprueche` ihres
   verschlüsselten Inhalts. Er reist damit versiegelt mit jeder Datei.
     P1  Selbstweg: erfasst in der eigenen Kopie, steht nach dem Einhängen und
         Öffnen am Anker als „erklärt von der Person selbst“ und an jedem
         Dialog, der für die Person exportiert, übergibt oder aushängt.
     P2  Vivodepot ändert ihn nicht: ändert die haltende Person ihn im
         geöffneten Inhalt, verweigert das Neuversiegeln, der Umschlag bleibt
         byte-gleich — auch nach einem Öffnen über den NFD-Weg. Entfernen am
         Anker hinterlässt eine Spur; der Eintrag der Person bleibt stehen.
     P3  Er reist mit: exportieren, in einen fremden Anker einhängen, öffnen.
   ROT-BEWEIS: gegen den Kern vor diesem Commit (4f1e853e7) fallen die sechs
   Proben Leer, P1, P2 (drei) und P3 — er kennt weder das Feld noch den
   Selbstweg noch die Sperre vor dem Neuversiegeln. Das Versionstor trägt
   seinen Rot-Beweis unten selbst.
   GRENZE (offen genannt): der Schutz ist eine Regel des Kerns, keine
   Kryptografie. Wer das Sub-Passwort kennt, kann mit eigenem Code jeden Inhalt
   neu versiegeln. Darum sagt Vivodepot „ändert den Widerspruch nicht“, nie
   „kann nicht geändert werden“.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { ladeKern } = require('./load-kern.js');

const SUB_PW = 'Sub-Selbst-2026!';

async function ankerMitSub(name = 'Lea', opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('Anker-Selbst-2026!');
  V.akteurSelbstErklaeren('Mutter');
  const e = await V.subDepotAnlegen({ bezeichnung: name, inhaberin: name, verwaltungsTyp: 'verwaltet' }, SUB_PW);
  return { V, e };
}
function dialoge(V) { const gesehen = []; V.ui.modal = (opt) => { gesehen.push(opt); return () => {}; }; return gesehen; }
function eintragVon(V, uuid) { return V.getData().verwalteteDepots.find((x) => x.depotUUID === uuid); }

test('[Selbstweg·Leer] jedes Depot trägt eigeneWidersprueche, auch leer — ein neues Sub ebenso', async () => {
  const { V, e } = await ankerMitSub();
  assert.deepEqual(V.leeresDepot().eigeneWidersprueche, []);
  const { inhalt } = await V.subDepotEntsiegeln(eintragVon(V, e.depotUUID).umschlag, SUB_PW);
  assert.deepEqual(inhalt.eigeneWidersprueche, []);
  const alt = V.leeresDepot(); delete alt.eigeneWidersprueche;
  V.depotNormalisieren(alt);
  assert.deepEqual(alt.eigeneWidersprueche, [], 'ein älteres Depot bekommt das Feld beim Normalisieren');
});

test('[Selbstweg·P1] die Person erfasst in ihrer eigenen Kopie; nach dem Einhängen steht er am Anker als „von der Person selbst“', async () => {
  const { V, e } = await ankerMitSub();
  const datei = V.subDepotBlackboxExportieren(e.depotUUID);
  const umschlag = V.umschlagAusDatei(datei);
  await assert.rejects(V.subDepotEigenenWiderspruchErfassen(umschlag, SUB_PW, { gegenstand: '  ' }), { code: 'widerspruch-ohne-gegenstand' });
  await assert.rejects(V.subDepotEigenenWiderspruchErfassen(umschlag, 'falsch-2026!', { gegenstand: 'x' }));
  const neu = await V.subDepotEigenenWiderspruchErfassen(umschlag, SUB_PW, { gegenstand: 'Weitergabe an die Schule' });
  assert.equal(neu.depotUUID, umschlag.depotUUID, 'dieselbe depotUUID — kein neues Sub');
  const { inhalt } = await V.subDepotEntsiegeln(neu, SUB_PW);
  assert.equal(inhalt.eigeneWidersprueche.length, 1);
  assert.equal(inhalt.eigeneWidersprueche[0].gegenstand, 'Weitergabe an die Schule');

  // Ein fremder Anker hängt die Datei der Person ein und öffnet sie.
  const { V: W } = ladeKern();
  await W.depotAnlegen('Anker-Zwei-2026!');
  W.akteurSelbstErklaeren('Betreuer');
  W.subDepotEinhaengen(W.depotDateiAusUmschlag(neu), { bezeichnung: 'Lea', inhaberin: 'Lea' });
  assert.equal(W.subDepotOffeneWidersprueche(eintragVon(W, neu.depotUUID)).length, 0, 'vor dem Öffnen kennt der Anker ihn nicht');
  await W.subDepotVertrauenOeffnen(neu.depotUUID, SUB_PW);
  const offen = W.subDepotOffeneWidersprueche(eintragVon(W, neu.depotUUID));
  assert.equal(offen.length, 1);
  assert.equal(offen[0].erklaertVon, 'person-selbst');
  assert.equal(offen[0].quelle, 'eigene-kopie');
  // Nach dem Schließen bleibt er am Anker sichtbar (Sicht am Eintrag), und jeder Dialog zeigt ihn.
  W.subDepotVertrauenSchliessen(neu.depotUUID);
  const gesehen = dialoge(W);
  W.flowSubDepotBlackboxExport(neu.depotUUID);
  W.flowSubDepotAushaengen(neu.depotUUID);
  for (const g of gesehen) assert.match(g.koerperHTML, /Lea hat widersprochen: Weitergabe an die Schule/, 'Hinweis fehlt in: ' + g.titel);
});

test('[Selbstweg·P2] Vivodepot ändert den Widerspruch der Person nicht: Neuversiegeln verweigert, Umschlag byte-gleich', async () => {
  const { V, e } = await ankerMitSub();
  const eintrag = eintragVon(V, e.depotUUID);
  eintrag.umschlag = await V.subDepotEigenenWiderspruchErfassen(eintrag.umschlag, SUB_PW, { gegenstand: 'Umzug ins Heim' });
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  V.subKontextBetreten(e.depotUUID);
  const vorher = JSON.stringify(eintrag.umschlag);
  // Ohne Änderung versiegelt es wie bisher (auch nach dem Normalisieren beim Betreten).
  await V.subDepotNeuVersiegeln(e.depotUUID);
  const nachUnveraendert = JSON.stringify(eintrag.umschlag);
  for (const aendern of [
    (d) => { d.eigeneWidersprueche[0].gegenstand = 'nichts'; },
    (d) => { d.eigeneWidersprueche.length = 0; },
    (d) => { d.eigeneWidersprueche.push({ id: 'x', erklaertAm: '2026-11-07T00:00:00.000Z', gegenstand: 'untergeschoben' }); },
    (d) => { delete d.eigeneWidersprueche; },
  ]) {
    const sicherung = JSON.parse(JSON.stringify(V.getData().eigeneWidersprueche));
    aendern(V.getData());
    await assert.rejects(V.subDepotNeuVersiegeln(e.depotUUID), /widerspruch-der-person-unveraenderlich/);
    assert.equal(JSON.stringify(eintrag.umschlag), nachUnveraendert, 'der Umschlag bleibt byte-gleich');
    V.getData().eigeneWidersprueche = sicherung;
  }
  assert.ok(vorher.length > 0);
});

/* Auflagen der Gegenlesung zu P2 (08.11.2026): ein Rot-Beweis als Kernmutation, und die Prüfung ist fail-closed. */
const P2_PRUEFUNG = "  if (typeof sess.eigeneWiderspruecheBeimOeffnen !== 'string'\n"
  + "      || _eigeneWiderspruecheNormalform(sess.inhalt && sess.inhalt.eigeneWidersprueche) !== sess.eigeneWiderspruecheBeimOeffnen) {\n"
  + "    const f = new Error('widerspruch-der-person-unveraenderlich'); f.code = f.message; throw f;\n  }\n";
async function aenderungVersiegelt(opts) {
  const { V, e } = await ankerMitSub('Lea', opts);
  const eintrag = eintragVon(V, e.depotUUID);
  eintrag.umschlag = await V.subDepotEigenenWiderspruchErfassen(eintrag.umschlag, SUB_PW, { gegenstand: 'Umzug ins Heim' });
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  V.subKontextBetreten(e.depotUUID);
  V.getData().eigeneWidersprueche[0].gegenstand = 'nichts';
  try { await V.subDepotNeuVersiegeln(e.depotUUID); return true; } catch (_) { return false; }
}
test('[Selbstweg·P2·Rot-Beweis] ohne die Prüfung in subDepotNeuVersiegeln versiegelte der Kern die Änderung neu', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(html.split(P2_PRUEFUNG).length, 2, 'die Prüfung steht nicht mehr an ihrem Ort — die Probe muss nachgezogen werden');
  assert.equal(await aenderungVersiegelt(), false, 'mit der Prüfung wird die Änderung verweigert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'selbstweg-p2-'));
  try {
    const ohne = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(ohne, html.replace(P2_PRUEFUNG, ''));
    assert.equal(await aenderungVersiegelt({ htmlPfad: ohne, backen: true }), true, 'ohne die Prüfung läuft das Neuversiegeln durch');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('[Selbstweg·P2·fail-closed] fehlt der Stand beim Öffnen in der Sitzung, verweigert das Neuversiegeln', async () => {
  const { V, e } = await ankerMitSub();
  const eintrag = eintragVon(V, e.depotUUID);
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  V.subKontextBetreten(e.depotUUID);
  const vorher = JSON.stringify(eintrag.umschlag);
  delete V.sessionSubKeys.get(e.depotUUID).eigeneWiderspruecheBeimOeffnen;
  await assert.rejects(V.subDepotNeuVersiegeln(e.depotUUID), /widerspruch-der-person-unveraenderlich/);
  assert.equal(JSON.stringify(eintrag.umschlag), vorher, 'der Umschlag bleibt byte-gleich');
});

test('[Selbstweg·P2·NFD] auch nach dem Öffnen über den NFD-Weg verweigert das Neuversiegeln eine Änderung', async () => {
  const { V, e } = await ankerMitSub();
  const NFD = 'Müller-Sub-Selbst-2026'.normalize('NFD');
  assert.notEqual(NFD, NFD.normalize('NFC'), 'Vorbedingung: NFC und NFD unterscheiden sich');
  const randB64 = (n) => { const a = new Uint8Array(n); webcrypto.getRandomValues(a); return Buffer.from(a).toString('base64'); };
  const inhalt = V.leeresDepot();
  inhalt.eigeneWidersprueche = [{ id: 'w-nfd', erklaertAm: '2026-11-01T10:00:00.000Z', gegenstand: 'Kontosperre' }];
  const pbkdf2SaltB64 = randB64(16), depotSaltB64 = randB64(32);
  const master = await V.importMasterHkdfKey(await V.deriveMasterBits(NFD, V.base64ToBytes(pbkdf2SaltB64)));   // roh, nicht normalisiert
  const neu = await V._zerfallSchreiben(inhalt, { hkdfKey: master, pbkdf2Salt: V.base64ToBytes(pbkdf2SaltB64),
    depotSalt: V.base64ToBytes(depotSaltB64), depotUUID: e.depotUUID, fachName: null, ortHinweis: null, faecher: [] });
  const eintrag = eintragVon(V, e.depotUUID);
  eintrag.umschlag = { kryptoVersion: neu.kryptoVersion, depotUUID: e.depotUUID, pbkdf2: { salt: pbkdf2SaltB64 },
    depotSalt: depotSaltB64, einheiten: neu.einheiten, umschlagTabelle: neu.umschlagTabelle };
  await V.subDepotVertrauenOeffnen(e.depotUUID, NFD);
  assert.ok(eintrag.umschlag.pbkdf2.salt, 'über den NFD-Weg geöffnet und unter NFC neu versiegelt');
  V.subKontextBetreten(e.depotUUID);
  await V.subDepotNeuVersiegeln(e.depotUUID);   // unverändert: läuft
  const stand = JSON.stringify(eintrag.umschlag);
  V.getData().eigeneWidersprueche[0].gegenstand = 'geändert';
  await assert.rejects(V.subDepotNeuVersiegeln(e.depotUUID), /widerspruch-der-person-unveraenderlich/);
  assert.equal(JSON.stringify(eintrag.umschlag), stand);
});

test('[Selbstweg·P2·Entfernen] Entfernen am Anker hinterlässt eine Spur; der Eintrag der Person bleibt in ihrem Inhalt', async () => {
  const { V, e } = await ankerMitSub();
  const eintrag = eintragVon(V, e.depotUUID);
  eintrag.umschlag = await V.subDepotEigenenWiderspruchErfassen(eintrag.umschlag, SUB_PW, { gegenstand: 'Verkauf des Autos' });
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  const [w] = V.subDepotOffeneWidersprueche(eintrag);
  V.subDepotWiderspruchEntfernen(e.depotUUID, w.id);
  assert.equal(V.subDepotOffeneWidersprueche(eintrag).length, 0, 'nicht mehr offen');
  assert.ok(eintrag.delegationsGeschichte.some((g) => g.art === 'widerspruch-entfernt' && g.widerspruchId === w.id));
  V.subKontextBetreten(e.depotUUID);
  await V.subDepotNeuVersiegeln(e.depotUUID);
  const { inhalt } = await V.subDepotEntsiegeln(eintrag.umschlag, SUB_PW);
  assert.equal(inhalt.eigeneWidersprueche.length, 1, 'der Eintrag der Person bleibt in ihrem Inhalt');
  assert.equal(inhalt.eigeneWidersprueche[0].gegenstand, 'Verkauf des Autos');
});

test('[Selbstweg·P3] er reist versiegelt mit: Export, fremder Anker, Öffnen', async () => {
  const { V, e } = await ankerMitSub();
  const eintrag = eintragVon(V, e.depotUUID);
  eintrag.umschlag = await V.subDepotEigenenWiderspruchErfassen(eintrag.umschlag, SUB_PW, { gegenstand: 'Weitergabe an die Bank' });
  const datei = V.subDepotBlackboxExportieren(e.depotUUID);
  assert.ok(!JSON.stringify(datei).includes('Weitergabe an die Bank'), 'kein Klartext in der Datei');
  const { V: W } = ladeKern();
  await W.depotAnlegen('Anker-Drei-2026!');
  W.akteurSelbstErklaeren('Betreuerin');
  W.subDepotEinhaengen(datei, { bezeichnung: 'Lea', inhaberin: 'Lea' });
  await W.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  const offen = W.subDepotOffeneWidersprueche(eintragVon(W, e.depotUUID));
  assert.deepEqual(offen.map((x) => x.gegenstand), ['Weitergabe an die Bank']);
});

/* Versionstor (07.11.2026, Eintrag in tests/versionstor-engstelle.test.js): ein Sub aus einer neueren Fassung bekommt
   auf dem Selbstweg keine neuen Bytes. Rot-Beweis: ohne die Fassungsprüfung in subDepotEigenenWiderspruchErfassen schreibt der
   Kern das neuere Sub in seinem eigenen Format neu, und die Probe fällt. */
const TOR_ZEILE = "  if (_istNeuereFassung(inhalt)) _neuereFassungVerweigern();         // Versionstor: keine neuen Bytes für ein neueres Sub\n  if (r.platz !== 0 || !r.masterKey)";
async function neueresSubVerweigert(opts) {
  const { V } = ladeKern(opts);
  const inhalt = V.leeresDepot();
  inhalt.schemaVersion = 9999;
  const umschlag = await V.subDepotVersiegeln(inhalt, SUB_PW);
  try { await V.subDepotEigenenWiderspruchErfassen(umschlag, SUB_PW, { gegenstand: 'x' }); return false; }
  catch (e) { return e && e.code === 'neuere-fassung-nur-lesen'; }
}
test('[Selbstweg·Versionstor] ein neueres Sub bekommt auf dem Selbstweg keine neuen Bytes', async () => {
  assert.equal(await neueresSubVerweigert(), true);
});
test('[Selbstweg·Versionstor·Rot-Beweis] ohne die Fassungsprüfung schreibt der Selbstweg das neuere Sub neu', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const KERN = path.join(__dirname, '..', 'vivodepot.html');
  const html = fs.readFileSync(KERN, 'utf8');
  assert.equal(html.split(TOR_ZEILE).length, 2, 'die Fassungsprüfung steht nicht mehr an ihrem Ort — die Probe muss nachgezogen werden');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'selbstweg-tor-'));
  try {
    const ohne = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(ohne, html.replace(TOR_ZEILE, '  if (r.platz !== 0 || !r.masterKey)'));
    assert.equal(await neueresSubVerweigert({ htmlPfad: ohne, backen: true }), false, 'ohne die Prüfung fällt die Probe');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
