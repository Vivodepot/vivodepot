'use strict';
/* L9 (18.12.2026): die Empfängerdatei als JWE (RFC 7516 kompakt, PBES2-HS512+A256KW, A256GCM; RFC 7518 §4.8). Der Kern schreibt,
   Kern und Lese-App öffnen über denselben EMPFÄNGER-JWE-BLOCK (zeichengleich, Spiegel-Probe unten). Je Punkt der Gegenlesung
   Krypto vom 18.12.2026 eine Probe mit Rot-Beweis:
     (1) Kopf geschlossen, Werte fest, Abweisung vor jeder Ableitung   (5) depotUUID nur als uuid-v4, Konfliktfrage greift
     (2) Grenze im einen Eingang, gleich der Pod-Grenze der Art stelle (6) Klartext nur vier Felder, polster verworfen
     (3) Weiche nach der Form, kein zweiter Versuch über den alten Weg (7) PDF: Zuschnitt, kein Passwort, keine Kennung, Rechteweg
     (4) eine Meldung für falsches Passwort und veränderte Datei
   Die Fremdleser-Probe läuft mit node:crypto (zweite Umsetzung, nicht „fremd“; eine unabhängige JOSE-Bibliothek ist nicht eingehängt).
   GERÜST-TEST: die Spiegel-Probe liest den QUELLTEXT beider Dateien. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const zlib = require('node:zlib');
const { ladeLesen } = require('./load-lesen.js');
const pod = require('../pod/chiffrat-pruefen.js');

const WURZEL = path.join(__dirname, '..');
const PW = 'empfaenger-jwe-probe-2026';
const KREIS = { id: 'k1', name: 'Anna', bausteine: ['bereich:advanceCare', 'bereich:people'] };

async function anker(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('anker-jwe-probe-pw-2026');
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  const anna = V.personHinzufuegen({ name: 'Anna Beispiel', beziehung: 'kind' });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments',
    { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: anna }] });
  return V;
}
const kopfVon = (jwe) => JSON.parse(Buffer.from(jwe.split('.')[0], 'base64url').toString('utf8'));
function mitKopf(jwe, aendern) {
  const t = jwe.split('.');
  const k = kopfVon(jwe);
  aendern(k);
  t[0] = Buffer.from(JSON.stringify(k)).toString('base64url');
  return t.join('.');
}
const kopie = (o) => JSON.parse(JSON.stringify(o));
// Der Zuschnitt trägt den Zeitpunkt seiner Bildung (empfaengerAusschnitt.stand); verglichen wird ohne ihn.
const ohneStand = (o) => { const k = kopie(o); if (k.empfaengerAusschnitt) delete k.empfaengerAusschnitt.stand; return k; };

/* Zweite Umsetzung mit node:crypto (RFC 7518 §4.8 und §5.3): PBKDF2-SHA-512 über (alg ‖ 0x00 ‖ p2s), AES-256-KW, AES-256-GCM mit
   dem base64url-Kopf als AAD. Für Schreiben und Öffnen außerhalb von WebCrypto. */
function kwSchluessel(pw, p2s, p2c) {
  const salt = Buffer.concat([Buffer.from('PBES2-HS512+A256KW'), Buffer.from([0]), p2s]);
  return nodeCrypto.pbkdf2Sync(Buffer.from(pw.normalize('NFC')), salt, p2c, 32, 'sha512');
}
function nodeOeffnen(jwe, pw) {
  const [k, ek, iv, ct, tag] = jwe.split('.');
  const kopf = JSON.parse(Buffer.from(k, 'base64url').toString('utf8'));
  const kw = kwSchluessel(pw, Buffer.from(kopf.p2s, 'base64url'), kopf.p2c);
  const u = nodeCrypto.createDecipheriv('id-aes256-wrap', kw, Buffer.from('A6A6A6A6A6A6A6A6', 'hex'));
  const cek = Buffer.concat([u.update(Buffer.from(ek, 'base64url')), u.final()]);
  const d = nodeCrypto.createDecipheriv('aes-256-gcm', cek, Buffer.from(iv, 'base64url'));
  d.setAAD(Buffer.from(k, 'ascii'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8'));
}
function nodeSchreiben(klartext, pw, kopfAenderung) {
  const p2s = nodeCrypto.randomBytes(16);
  const kopf = { alg: 'PBES2-HS512+A256KW', enc: 'A256GCM', p2s: p2s.toString('base64url'), p2c: 600000,
    typ: 'vivodepot-empfaenger+jwe', cty: 'json', kennung: nodeCrypto.randomBytes(16).toString('base64url') };
  if (kopfAenderung) kopfAenderung(kopf);
  const k = Buffer.from(JSON.stringify(kopf)).toString('base64url');
  const cek = nodeCrypto.randomBytes(32);
  const w = nodeCrypto.createCipheriv('id-aes256-wrap', kwSchluessel(pw, p2s, 600000), Buffer.from('A6A6A6A6A6A6A6A6', 'hex'));
  const ek = Buffer.concat([w.update(cek), w.final()]);
  const iv = nodeCrypto.randomBytes(12);
  const c = nodeCrypto.createCipheriv('aes-256-gcm', cek, iv);
  c.setAAD(Buffer.from(k, 'ascii'));
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(klartext))), c.final()]);
  return [k, ek.toString('base64url'), iv.toString('base64url'), ct.toString('base64url'), c.getAuthTag().toString('base64url')].join('.');
}

let _datei = null;
async function datei() {
  if (_datei) return _datei;
  const V = await anker();
  const r = await V.empfaengerDateiErzeugen(KREIS, PW);
  _datei = { V, r, modell: V.empfaengerZuschnittModell(KREIS) };
  return _datei;
}

test('[Empfänger-JWE·Rundlauf] der Kern schreibt eine JWE, Lese-App und Kern öffnen sie zum Zuschnitt', async () => {
  const { r, modell } = await datei();
  assert.ok(typeof r.jwe === 'string' && r.jwe.split('.').length === 5, 'kompakte Form aus fünf Teilen');
  assert.ok(!r.jwe.startsWith('VIVODEPOT'), 'ohne Vorspann: eine fremde Bibliothek liest sie ohne Vorarbeit');
  assert.match(r.dateiname, /\.jwe$/);
  assert.ok(r.felder > 0);
  const { V: L } = ladeLesen();
  const offen = await L.empfaengerJweOeffnen(r.jwe, L._empfaengerPasswortFormenLesen(PW));
  assert.deepEqual(ohneStand(offen.inhalt), ohneStand(modell));
  assert.equal(offen.fachName, 'Anna');
  const { V: W } = ladeKern();
  const { umschlag, passwort } = await W.empfaengerJweAnnehmen(r.jwe, PW);
  await W.depotLaden(kopie(umschlag), passwort);
  assert.equal(W._aktuelleDepotUUID(), offen.depotUUID, 'das Depot trägt die Kennung aus dem Chiffrat');
});

test('[Empfänger-JWE·Zweite Umsetzung] node:crypto öffnet die Datei des Kerns; eine mit node:crypto geschriebene öffnet im Kern', async () => {
  const { r, modell } = await datei();
  const klar = nodeOeffnen(r.jwe, PW);
  assert.deepEqual(Object.keys(klar).sort(), ['depotUUID', 'fachName', 'inhalt', 'polster']);
  assert.deepEqual(ohneStand(klar.inhalt), ohneStand(modell));
  const fremd = nodeSchreiben({ depotUUID: nodeCrypto.randomUUID(), fachName: 'Fremd', inhalt: { sektoren: {} } }, PW);
  const { V: L } = ladeLesen();
  const offen = await L.empfaengerJweOeffnen(fremd, [PW]);
  assert.equal(offen.fachName, 'Fremd');
});

test('[Empfänger-JWE·Kopf] (1) genau sieben Felder, feste Werte, kennung 16 frische Zufallsbytes je Datei', async () => {
  const { V, r } = await datei();
  const k = kopfVon(r.jwe);
  assert.deepEqual(Object.keys(k).sort(), ['alg', 'cty', 'enc', 'kennung', 'p2c', 'p2s', 'typ']);
  assert.equal(k.alg, 'PBES2-HS512+A256KW'); assert.equal(k.enc, 'A256GCM'); assert.equal(k.typ, 'vivodepot-empfaenger+jwe');
  assert.equal(k.cty, 'json'); assert.equal(k.p2c, 600000);
  assert.equal(Buffer.from(k.p2s, 'base64url').length, 16); assert.equal(Buffer.from(k.kennung, 'base64url').length, 16);
  const zweite = await V.empfaengerDateiErzeugen(KREIS, PW);
  const k2 = kopfVon(zweite.jwe);
  assert.notEqual(k2.kennung, k.kennung, 'je Datei eine neue Kennung: zwei Dateien sind nicht verknüpfbar');
  assert.notEqual(k2.p2s, k.p2s);
  assert.notEqual(zweite.jwe.split('.')[2], r.jwe.split('.')[2], 'neuer IV');
});

test('[Empfänger-JWE·Kopf·Rot-Beweis] (1) jede Abweichung im Kopf weist ab, bevor eine Ableitung läuft', async () => {
  const { r } = await datei();
  let ableitungen = 0;
  const { V: L } = ladeLesen({ pbkdf2Beobachten: () => { ableitungen++; } });
  const faelle = {
    zip: (k) => { k.zip = 'DEF'; }, crit: (k) => { k.crit = ['x']; }, pad: (k) => { k.pad = '...'; },
    'ohne kennung': (k) => { delete k.kennung; }, 'alg dir': (k) => { k.alg = 'dir'; }, 'enc A128GCM': (k) => { k.enc = 'A128GCM'; },
    'typ antwort': (k) => { k.typ = 'vivodepot-antwort+jwe'; }, 'cty JWT': (k) => { k.cty = 'JWT'; },
    'p2c +1': (k) => { k.p2c = 600001; }, 'p2c -1': (k) => { k.p2c = 599999; }, 'p2c riesig': (k) => { k.p2c = 1e12; },
    'p2s 8 Byte': (k) => { k.p2s = Buffer.alloc(8, 1).toString('base64url'); },
    'kennung 8 Byte': (k) => { k.kennung = Buffer.alloc(8, 1).toString('base64url'); },
  };
  for (const [name, f] of Object.entries(faelle)) {
    const t = mitKopf(r.jwe, f);
    assert.equal(L.empfaengerJweKopf(t), null, name);
    await assert.rejects(() => L.empfaengerJweOeffnen(t, [PW]), (e) => e.name === 'OperationError', name);
  }
  assert.equal(L.empfaengerJweKopf(r.jwe.split('.').slice(0, 4).join('.')), null, 'vier Teile');
  assert.equal(ableitungen, 0, 'keine einzige Ableitung für einen abgewiesenen Kopf');
  assert.ok(L.empfaengerJweKopf(r.jwe), 'Gegenprobe: der echte Kopf besteht');
});

test('[Empfänger-JWE·Grenze] (2) die Grenze ist die des Pod-Prüfers für die Art stelle; die Datei besteht dort als Form antwort', async () => {
  const { V, r } = await datei();
  assert.equal(V.EMPFAENGER_JWE_MAX_ZEICHEN, pod.GRENZE.stelle);
  assert.deepEqual(pod.pruefen(r.jwe), { art: 'antwort' });
  assert.equal(pod.passtZurArt(r.jwe, 'stelle', r.jwe.length), true);
  assert.equal(pod.passtZurArt(r.jwe, 'stelle', pod.GRENZE.stelle), true, 'an der Grenze');
  assert.equal(pod.passtZurArt(r.jwe, 'stelle', pod.GRENZE.stelle + 1), false, 'über der Grenze');
});

test('[Empfänger-JWE·Grenze·Rot-Beweis] (2) über der Grenze wird nichts zerlegt: die Länge zählt vor split, Regex und Dekodieren', () => {
  const quelle = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  const fn = quelle.slice(quelle.indexOf('function empfaengerJweKopf('), quelle.indexOf('async function empfaengerJweOeffnen('));
  const grenze = fn.indexOf('EMPFAENGER_JWE_MAX_ZEICHEN');
  for (const zugriff of ['.trim()', '.split(', '.test(t)', '_jweAusB64u(']) assert.ok(grenze >= 0 && grenze < fn.indexOf(zugriff), zugriff);
  // Rot-Beweis: stünde die Länge hinter dem ersten Zugriff, fiele die Probe.
  const verschoben = fn.replace(/if \(typeof text !== 'string' \|\| text\.length > EMPFAENGER_JWE_MAX_ZEICHEN\) return null;[^\n]*\n/, '') + 'EMPFAENGER_JWE_MAX_ZEICHEN';
  assert.ok(verschoben.indexOf('EMPFAENGER_JWE_MAX_ZEICHEN') > verschoben.indexOf('.trim()'));
  // Die Eingangsfunktionen prüfen keine eigene Grenze: es gibt genau eine.
  const kern = quelle.slice(quelle.indexOf('async function empfaengerJweAnnehmen('), quelle.indexOf('/* ══ ENDE EMPFÄNGER-JWE SCHREIBEN UND ANNEHMEN'));
  assert.ok(!kern.includes('MAX_ZEICHEN'));
});

test('[Empfänger-JWE·Weiche] (3) eine gescheiterte JWE geht nie zusätzlich den alten Weg', async () => {
  const quelle = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  const { V: L } = ladeLesen();
  const { r } = await datei();
  assert.deepEqual(Object.keys(L._leseDateiArt(r.jwe)), ['empfaengerJwe']);
  const kaputt = mitKopf(r.jwe, (k) => { k.zip = 'DEF'; });
  assert.equal(L._leseDateiArt(kaputt), null, 'kein JSON-Versuch mit denselben Bytes, keine Antwort');
  // Im Kern: jeder Eingang entscheidet einmal nach der Form; der JSON-Zweig liegt im else.
  for (const eingang of ['async function cryptoOverlayOeffnen(', 'function flowSubDepotSelbstbedienung(', 'function flowSubDepotEinhaengen(']) {
    const i = quelle.indexOf(eingang);
    const stueck = quelle.slice(i, quelle.indexOf('\n}\n', i));
    assert.ok(stueck.includes('empfaengerJweKopf('), eingang);
  }
});

test('[Empfänger-JWE·Eine Meldung] (4) falsches Passwort, veränderter Kopf und verändertes Chiffrat ergeben denselben Fehler', async () => {
  const { r } = await datei();
  const { V: L } = ladeLesen();
  const teile = r.jwe.split('.');
  const kippen = (s) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
  const faelle = {
    'falsches Passwort': [r.jwe, 'ganz-anderes-passwort-2026'],
    'Kennung im Kopf verändert': [mitKopf(r.jwe, (k) => { k.kennung = Buffer.alloc(16, 7).toString('base64url'); }), PW],
    'Chiffrat verändert': [[teile[0], teile[1], teile[2], kippen(teile[3]), teile[4]].join('.'), PW],
    'Tag verändert': [[teile[0], teile[1], teile[2], teile[3], kippen(teile[4])].join('.'), PW],
  };
  const meldungen = new Set();
  for (const [name, [t, pw]] of Object.entries(faelle)) {
    await assert.rejects(() => L.empfaengerJweOeffnen(t, [pw]), (e) => { meldungen.add(e.name + '|' + e.message + '|' + (e.code || '')); return true; }, name);
  }
  assert.deepEqual([...meldungen], ['OperationError|empfaenger-jwe|']);
});

test('[Empfänger-JWE·depotUUID] (5) nur eine uuid-v4 gilt; sonst entsteht eine neue', async () => {
  const { V: L } = ladeLesen();
  const { V: W } = ladeKern();
  for (const [uuid, gilt] of [['3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e', true], ['3f2b8c1e-4d5a-1b6c-8d7e-9f0a1b2c3d4e', false],
    ['../../depot', false], ['', false]]) {
    const t = nodeSchreiben({ depotUUID: uuid, fachName: null, inhalt: { sektoren: {} } }, PW);
    const offen = await L.empfaengerJweOeffnen(t, [PW]);
    assert.equal(offen.depotUUID, gilt ? uuid : null, uuid);
    if (!gilt) {
      const { umschlag } = await W.empfaengerJweAnnehmen(t, PW);
      assert.match(umschlag.depotUUID, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'eine neue Kennung');
    }
  }
});

test('[Empfänger-JWE·depotUUID·Konflikt] (5) dieselbe Datei zweimal ergibt dieselbe Kennung, und ein vorhandenes Depot löst die Konfliktfrage aus', async () => {
  const { r } = await datei();
  const { V: W } = ladeKern();
  const a = await W.empfaengerJweAnnehmen(r.jwe, PW);
  const b = await W.empfaengerJweAnnehmen(r.jwe, PW);
  assert.equal(a.umschlag.depotUUID, b.umschlag.depotUUID, 'dieselbe Kennung: kein zweites Depot je Öffnen');
  // Das vorhandene Depot steht unter derselben Kennung mit eigenem Stand; die JWE bringt keinen Stand mit.
  const intern = { depotUUID: a.umschlag.depotUUID, gespeichert_am: '2026-12-18T09:00:00.000Z' };
  const km = W.standKonfliktModell(intern, kopie(b.umschlag), await W.standMarkeFuer(intern.gespeichert_am));
  assert.equal(km.konflikt, true, 'die Konfliktfrage greift, statt still zu überschreiben');
  // Gegenprobe: ohne vorhandenes Depot gibt es nichts zu fragen.
  assert.equal(W.standKonfliktModell(null, kopie(b.umschlag), null).konflikt, false);
});

test('[Empfänger-JWE·Klartext] (6) nur vier Felder; polster wird geprüft und verworfen', async () => {
  const { V: L } = ladeLesen();
  const { r } = await datei();
  const klar = nodeOeffnen(r.jwe, PW);
  assert.match(klar.polster, /^\.*$/);
  assert.equal(Buffer.byteLength(JSON.stringify(klar)) % 1024, 0, 'Klartext auf einer 1-KiB-Stufe');
  const offen = await L.empfaengerJweOeffnen(r.jwe, [PW]);
  assert.deepEqual(Object.keys(offen).sort(), ['depotUUID', 'fachName', 'inhalt']);
  assert.ok(!JSON.stringify(offen).includes('polster'));
  const basis = { depotUUID: nodeCrypto.randomUUID(), fachName: null, inhalt: { sektoren: {} } };
  for (const [name, klartext] of Object.entries({
    'fünftes Feld': Object.assign({}, basis, { extra: 1 }), 'polster mit Inhalt': Object.assign({}, basis, { polster: 'geheim' }),
    'inhalt fehlt': { depotUUID: basis.depotUUID }, 'inhalt als Liste': Object.assign({}, basis, { inhalt: [] }),
    'fachName als Zahl': Object.assign({}, basis, { fachName: 7 }),
  })) {
    await assert.rejects(() => L.empfaengerJweOeffnen(nodeSchreiben(klartext, PW), [PW]), (e) => e.name === 'OperationError', name);
  }
  await assert.doesNotReject(() => L.empfaengerJweOeffnen(nodeSchreiben(basis, PW), [PW]), 'Gegenprobe');
});

test('[Empfänger-JWE·Größe] zwei Dateien mit gleichem Inhalt: gleiche Länge, verschiedene Bytes', async () => {
  const { V, r } = await datei();
  const zweite = await V.empfaengerDateiErzeugen(KREIS, PW);
  assert.equal(zweite.jwe.length, r.jwe.length);
  assert.notEqual(zweite.jwe, r.jwe);
});

test('[Empfänger-JWE·Alt] (3) eine Empfängerdatei im alten Format (Kryptoversion 4 mit VIVODEPOT) öffnet unverändert', async () => {
  const { V, modell } = await datei();
  const umschlag = await V._empfaengerUmschlagBauen(modell, PW, '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e', 'Anna');
  const alt = 'VIVODEPOT\u0004' + JSON.stringify(umschlag);
  const { V: L } = ladeLesen();
  const art = L._leseDateiArt(alt);
  assert.ok(art.obj && !art.empfaengerJwe, 'der alte Weg, nicht die JWE');
  const obj = await L.leseDepotUmschlag(art.obj, PW);
  assert.deepEqual(kopie(obj.sektoren), kopie(modell.sektoren));
});

test('[Empfänger-JWE·Spiegel] der EMPFÄNGER-JWE-BLOCK steht in Kern und Lese-App zeichengleich', () => {
  const block = (datei) => {
    const s = fs.readFileSync(path.join(WURZEL, datei), 'utf8');
    const a = s.indexOf('/* ══ EMPFÄNGER-JWE-BLOCK');
    const e = s.indexOf('/* ══ ENDE EMPFÄNGER-JWE-BLOCK ══ */');
    assert.ok(a >= 0 && e > a, datei);
    return s.slice(a, e);
  };
  const kern = block('vivodepot.html');
  assert.equal(block('vivodepot-lesen.html'), kern);
  assert.ok(!/unwrapKey|decrypt/.test(kern.split('async function empfaengerJweOeffnen(')[0]), 'die Kopfprüfung ruft keine Krypto');
  // Rot-Beweis: ein geändertes Zeichen fällt auf.
  assert.notEqual(kern.replace('600.000', '600.001'), kern);
});

test('[Empfänger-JWE·PDF] (7) das PDF trägt genau den Zuschnitt, kein Passwort, keine Kennung, und geht nur über den Rechteweg', async () => {
  const quelle = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  const i = quelle.indexOf('async function empfaengerPdfHerausgeben(');
  assert.ok(i >= 0, 'der PDF-Weg der Empfängerdatei');
  const fn = quelle.slice(i, quelle.indexOf('\n}\n', i));
  assert.ok(fn.includes("vereinbarungFreigabeHolen('empfaengerkreis')"), 'Rechteweg');
  assert.ok(fn.includes('empfaengerkreisAusgabeVermerken('), 'Vermerk');
  assert.ok(fn.includes('empfaengerPdfModell(kreis)'), 'das Modell aus dem Zuschnitt');
  const m = quelle.slice(quelle.indexOf('function empfaengerPdfModell('), i);
  assert.ok(m.includes('empfaengerZuschnittModell(kreis)'), 'genau der Zuschnitt');
  assert.ok(m.includes('quelle: zuDrucken'), 'das Modell liest den Zuschnitt als Angabe (ohne die zurückgehaltenen Namen fürs Banner)');
  assert.ok(!/(?<![\w.])data\s*=(?!=)/.test(m), 'das offene Depot bleibt unberührt: data wird nicht umgehängt');
  for (const nie of ['passwort', 'kennung', 'empfaengerJweSchreiben', 'encrypt']) assert.ok(!fn.includes(nie), 'kein ' + nie);
});

test('[Empfänger-JWE·PDF·Modell] (7) das PDF-Modell zeigt den Zuschnitt und lässt das offene Depot, wie es war', async () => {
  const { V } = await datei();
  const vorher = JSON.stringify(V.getData ? V.getData() : null);
  const { modell, zuschnitt } = V.empfaengerPdfModell(KREIS);
  // Der Bereich der Personenliste steht auch ohne eigene Felder im Blatt, wenn der Kreis ihn trägt und der Zuschnitt Personen hat (22.12.2026).
  const imZuschnitt = (id) => Object.prototype.hasOwnProperty.call(zuschnitt.sektoren, id) || (id === 'people' && (zuschnitt.menschen || []).length > 0);
  for (const b of modell.bereiche) assert.ok(imZuschnitt(b.id), b.id + ' steht im Zuschnitt');
  assert.ok(modell.bereiche.length > 0 && modell.bereiche.every((b) => !b.leer));
  assert.ok(!JSON.stringify(modell).includes('kennung'));
  assert.equal(JSON.stringify(V.getData ? V.getData() : null), vorher);
  // Rot-Beweis: der Bereich, den der Kreis nicht trägt, steht nicht im PDF.
  const nurPersonen = V.empfaengerPdfModell({ id: 'k2', name: 'B', bausteine: ['bereich:people'] }).modell;
  assert.ok(!nurPersonen.bereiche.some((b) => b.id === 'advanceCare'));
});

/* Auflage der Krypto-Durchsicht (18.12.2026) zur Umstellung auf vollDepotModell({ quelle }): Marker in Feldern AUSSERHALB des Kreises,
   in einem Gesundheitsfeld, einer Person (ein Mensch), einem Anlass (Situationsblatt) und dem Akteur, erscheinen weder im Modell und
   Kopf des Blatts noch in den Bytes des ausgegebenen PDF samt eingebetteter Datenfassung; ein Wert IM Kreis erscheint. Der Name der
   Person gehört zum Zuschnitt (jeder Ausschnitt nennt, wessen er ist); der Kopf nennt ihn aus dem Zuschnitt, nicht aus dem offenen
   Depot. Rot-Beweis: dieselbe Suche findet die Marker im Gesamt-PDF des offenen Depots. Und: eine Angabe quelle, die kein Objekt ist,
   fällt nie auf data zurück. */
const NAME = ['Markerkopfvorname', 'Markerkopfnachname'];
const MARKER = ['Markerallergie-7Z', 'Markermensch Ohnekreis', 'Markeranlass-4Q', 'Markerakteur'];
const IM_KREIS = 'Annakreis Bevollmaechtigte';   // eine Person, auf die die Vollmacht im Kreis verweist
async function markerDepot() {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren(MARKER[3]);
  V.sektorFeldSetzen('identity', 'givenName', NAME[0]);
  V.sektorFeldSetzen('identity', 'familyName', NAME[1]);
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: MARKER[0], code: '' }]);
  V.personHinzufuegen({ name: MARKER[1], beziehung: 'freund' });   // eine Person, auf die im Kreis nichts verweist
  V.situationFeldSetzen('arzt', 'arzt_begleitung', MARKER[2]);
  const anna = V.personHinzufuegen({ name: IM_KREIS, beziehung: 'kind' });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments',
    { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: anna }] });
  return k;
}
const MARKER_KREIS = { id: 'k-marker', name: 'Vorsorge', bausteine: ['bereich:advanceCare'] };
/* Alle Bytes eines PDF, dazu jeder Flate-Stream entpackt (die eingebettete Datenfassung liegt meist gepackt darin). */
function pdfAlsText(buf) {
  const roh = Buffer.from(buf).toString('latin1');
  const teile = [Buffer.from(buf).toString('utf8')];
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(roh))) {
    const start = m.index + m[0].length;
    const ende = roh.indexOf('endstream', start);
    if (ende < 0) break;
    try { teile.push(zlib.inflateSync(Buffer.from(roh.slice(start, ende), 'latin1')).toString('utf8')); } catch (_) { /* nicht gepackt */ }
  }
  return teile.join('\n');
}
async function erstesPdf(k) {
  const ende = Date.now() + 8000;
  while (Date.now() < ende && !k.gefangen.some((g) => /\.pdf$/i.test(g.name))) await warteAufDateien(k, k.gefangen.length + 1, 100);
  const i = k.gefangen.findIndex((g) => /\.pdf$/i.test(g.name));
  assert.ok(i >= 0, 'kein PDF ausgegeben');
  return pdfAlsText(await k.bytes(i));
}

test('[Empfänger-JWE·PDF·Marker] (7) Marker außerhalb des Kreises stehen weder im Blatt noch in der eingebetteten Datenfassung', async () => {
  const k = await markerDepot();
  const { V } = k;
  await V.empfaengerkreisSetzen(MARKER_KREIS);
  const kreis = V.empfaengerkreiseListe().find((x) => x.name === MARKER_KREIS.name);
  const teile = V.empfaengerPdfModell(kreis);
  const zu = JSON.stringify(teile.zuschnitt);
  for (const m of MARKER) assert.ok(!zu.includes(m), 'Vorbedingung: ' + m + ' steht nicht im Zuschnitt');
  assert.equal(teile.meta.person, NAME.join(' '), 'der Kopf nennt die Person aus dem Zuschnitt');
  assert.equal(teile.meta.generierer, '', 'kein Ersteller aus dem offenen Depot');
  const blatt = JSON.stringify([teile.modell, teile.meta]);
  for (const m of MARKER) assert.ok(!blatt.includes(m), 'Blatt (Modell/Kopf) trägt ' + m);
  assert.ok(blatt.includes(IM_KREIS), 'Positivkontrolle: der Wert im Kreis steht im Blatt');
  const r = await V.empfaengerPdfHerausgeben(kreis, { zweck: 'aufbewahren' });
  assert.equal(r.weg !== 'abgebrochen', true, 'das PDF ging hinaus');
  const text = await erstesPdf(k);
  for (const m of MARKER) assert.ok(!text.includes(m), 'PDF-Bytes tragen ' + m);
  assert.ok(text.includes(IM_KREIS), 'Positivkontrolle: die eingebettete Datenfassung trägt den Wert im Kreis');
});

test('[Empfänger-JWE·PDF·Marker·Rot-Beweis] dieselbe Suche findet die Marker im Gesamt-PDF des offenen Depots; quelle ohne Objekt fällt nie auf data zurück', async () => {
  const k = await markerDepot();
  const { V } = k;
  const voll = JSON.stringify([V.vollDepotModell({ sensibel: true }), V.vollDepotPdfMeta()]);
  assert.ok(voll.includes(MARKER[0]), 'die Suche sieht ' + MARKER[0] + ' im vollen Modell');
  await V.flowVollDepotPdf({ zweck: 'aufbewahren', sensibel: true });
  const text = await erstesPdf(k);
  assert.ok(text.includes(MARKER[0]), 'die Suche sieht den Marker in den Bytes des Gesamt-PDF');
  for (const leer of [null, undefined, 'x', [], 0]) {
    assert.throws(() => V.vollDepotModell({ sensibel: true, quelle: leer }), /vollDepotModell-quelle/, String(leer));
  }
});

test('[Empfänger-JWE·Öffnen mit] beide Manifeste melden .jwe an, und der Öffnen-Schirm nimmt die Endung', () => {
  const quelle = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  const m = quelle.match(/rel="manifest" href="data:application\/manifest\+json;base64,([A-Za-z0-9+/=]+)"/);
  const inline = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
  const datei = JSON.parse(fs.readFileSync(path.join(WURZEL, 'manifest.webmanifest'), 'utf8'));
  for (const mf of [inline, datei]) assert.deepEqual(mf.file_handlers[0].accept['application/jose'], ['.jwe']);
  const { V } = ladeKern();
  assert.equal(V.dateiOeffnenMitPruefen({ name: 'empfaengerdatei-probe.jwe' }).ok, true);
  assert.equal(V.dateiOeffnenMitPruefen({ name: 'foto.jpg' }).grund, 'endung-unbekannt', 'Gegenprobe');
});
