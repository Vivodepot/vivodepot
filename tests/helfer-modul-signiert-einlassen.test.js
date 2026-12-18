'use strict';
/* Proben-Helfer für „Einlass nur signiert“ (tests/helfer/modul-signiert-einlassen.js, 29.11.2026).
   Die Proben lassen Module künftig nur noch signiert ein. Diese Probe hält zwei Dinge fest:
   1. Der Helfer liefert ein Bündel, das der geprüfte Weg annimmt, mit Herkunft und Beleg.
   2. Der Test-Anker gilt nur in der Probe: dasselbe Bündel ohne `opts.ankerJwk` aus der Probe wird abgewiesen, auch wenn
      jemand den Anker in die Datei schreibt. Die ausgelieferte Anwendung prüft gegen ihren eingebauten Anker. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern');
const { signiertesBuendel, einlassenSigniert, vermerkAnhaengen } = require('./helfer/modul-signiert-einlassen');

const modul = () => ({ modulTyp: 'blattformat', moduleVersion: 1, herkunft: 'probe', format: 'letter' });

test('[Helfer·signiert] der geprüfte Weg nimmt das Bündel an, mit Anbieter und Beleg', async () => {
  const { V } = ladeKern();
  const d = { blattformatModule: [] };
  const r = await einlassenSigniert(V, modul(), d);
  assert.equal(r.angenommen, true, JSON.stringify(r));
  const m = d.blattformatModule[0];
  assert.ok(m, 'Modul liegt im Register');
  assert.equal(m.ungeprueft, false, 'nicht als ungeprüft markiert');
  assert.equal(m.anbieterId, 'vivodepot/probe');
  // Die niedrigste angenommene Stufe: ein Proben-Modul hat keine Rechte eigener Module.
  assert.equal(m.pruefstufe, 'extern-geprueft:herausgeber', JSON.stringify(m));
  const d2 = { blattformatModule: [] };
  await einlassenSigniert(V, Object.assign(modul(), { anbieterId: 'kammer-a' }), d2, { stufe: 'intern' });
  assert.equal(d2.blattformatModule[0].pruefstufe, 'intern');
  assert.equal(d2.blattformatModule[0].anbieterId, 'kammer-a', 'die Kennung des Moduls');
});

test('[Helfer·Text] ein Modul als JSON-Text wird ebenso signiert', async () => {
  const { V } = ladeKern();
  const d = { blattformatModule: [] };
  const r = await einlassenSigniert(V, JSON.stringify(modul()), d);
  assert.equal(r.angenommen, true, JSON.stringify(r));
});

test('[Helfer·Gegenprobe] ohne den Test-Anker aus der Probe gilt das Bündel nicht (ausgelieferte Anwendung)', async () => {
  const { V } = ladeKern();
  const b = await signiertesBuendel(V, modul());
  const d = { blattformatModule: [] };
  const ohne = await V.modulEinlassenGeprueft(b.text, d, {});
  assert.equal(ohne.angenommen, false, JSON.stringify(ohne));
  assert.equal(d.blattformatModule.length, 0, 'nichts eingelassen');
  // Steht der Anker in der Datei selbst, ändert das nichts: der Kern liest ihn nur aus den opts der Probe.
  const mitAnkerInDatei = JSON.stringify(Object.assign({}, b.bundle, { ankerJwk: b.opts.ankerJwk, opts: b.opts }));
  const r2 = await V.modulEinlassenGeprueft(mitAnkerInDatei, d, {});
  assert.equal(r2.angenommen, false, JSON.stringify(r2));
  assert.equal(d.blattformatModule.length, 0);
  // Rot-Beweis der Gegenprobe: mit den opts der Probe nimmt derselbe Kern dasselbe Bündel an.
  const mit = await V.modulEinlassenGeprueft(b.text, d, b.opts);
  assert.equal(mit.angenommen, true, JSON.stringify(mit));
});

test('[Helfer·Signierstelle] der Vermerk ist ein gültiger Prüfvermerk, an die Modulsignatur gebunden, Zertifikat doppelt unter dem Proben-Anker-Paar', async () => {
  const { createHash, createPublicKey, verify } = require('node:crypto');
  const abdruck = (jws) => { const [k, n] = jws.split('.'); return createHash('sha256').update(k + '.' + n, 'ascii').digest('hex'); };
  const { V } = ladeKern();
  const b = await signiertesBuendel(V, modul());
  const sv = b.bundle.signierstelleVermerk;
  assert.deepEqual(Object.keys(sv || {}).sort(), ['jws', 'zertifikatJws']);
  const bytes = Buffer.from(JSON.parse(sv.jws).payload, 'base64url');
  const zeilen = bytes.toString('utf8').split('\n');
  assert.equal(zeilen.length, 8, 'acht Zeilen');
  assert.equal(zeilen[0], 'vivodepot-signierstelle-pruefvermerk/1');
  assert.equal(zeilen[4], abdruck(b.bundle.modulSignaturJws), 'Zeile 5 bindet an Kopf.Nutzlast der Modulsignatur');
  assert.equal(zeilen[2], 'vivodepot/probe', 'Herausgeberin = Anbieter des Bündels');
  // Das Zertifikat der Signierstelle gilt nur unter dem Anker-Satz (Paar), nie unter dem eingeschobenen Test-Anker der Herausgeberin.
  const satzOpts = Object.assign({}, b.opts); delete satzOpts.ankerJwk;
  const cert = await V.verifiziereProviderCredential(sv.zertifikatJws, satzOpts);
  assert.equal(cert.gueltig, true, JSON.stringify(cert));
  assert.equal(cert.doppelt, true, 'doppelt signiert');
  const cs = cert.nutzlast.credentialSubject;
  assert.equal(cs.anbieterTyp, 'vivodepot/signierstelle');
  // Beide Signaturen gegen die zwei Schlüssel des Zertifikats, hier unabhängig vom Kern mit node:crypto nachgerechnet.
  const j = JSON.parse(sv.jws);
  const schluesselNachKid = new Map(cs.verificationMethod.map((m) => [m.id, m.publicKeyJwk]));
  const algs = j.signatures.map((s) => {
    const kopf = JSON.parse(Buffer.from(s.protected, 'base64url').toString('utf8'));
    const jwk = schluesselNachKid.get(kopf.kid);
    assert.ok(jwk && cs.assertionMethod.includes(kopf.kid), 'kid aus assertionMethod: ' + kopf.kid);
    const eingabe = Buffer.from(s.protected + '.' + j.payload, 'ascii');
    const sig = Buffer.from(s.signature, 'base64url');
    const schl = createPublicKey({ key: jwk, format: 'jwk' });
    const ok = kopf.alg === 'ES256' ? verify('sha256', eingabe, { key: schl, dsaEncoding: 'ieee-p1363' }, sig) : verify(null, eingabe, schl, sig);
    assert.equal(ok, true, kopf.alg + ' trägt');
    return kopf.alg;
  });
  assert.deepEqual(algs, ['ES256', 'ML-DSA-65'], 'beide Signaturen der Signierstelle');
  // Rot-Beweis: eine andere Modulsignatur passt nicht zu Zeile 5.
  const b2 = await signiertesBuendel(V, Object.assign(modul(), { format: 'a5' }));
  assert.notEqual(zeilen[4], abdruck(b2.bundle.modulSignaturJws));
  // Ohne Vermerk, für Proben, die das Fehlen prüfen.
  const ohne = await signiertesBuendel(V, modul(), { ohneSignierstelle: true });
  assert.equal(ohne.bundle.signierstelleVermerk, undefined);
});

/* Die Vorführ-Werkzeuge (tools/pro-modul-*) übergeben keine opts.signierstelleKennungen: sie nehmen die Kennung, die der Kern selbst
   führt. Derselbe Test-Anker bleibt in den opts; die Liste fehlt. */
test('[Helfer·Kennung des Kerns] mit wahl.kennung vivodepot-signierstelle angenommen, ohne opts.signierstelleKennungen', async () => {
  const { V } = ladeKern();
  const b = await signiertesBuendel(V, modul(), { kennung: 'vivodepot-signierstelle' });
  // Unter v3 reist das Proben-Anker-Paar der Signierstelle als ankerSatz mit, wie in den Vorführ-Werkzeugen; nur die Liste fehlt.
  const ohneListe = { ankerJwk: b.opts.ankerJwk, ankerSatz: b.opts.ankerSatz, jetzt: b.opts.jetzt };
  const d = { blattformatModule: [] };
  const r = await V.modulEinlassenGeprueft(b.text, d, ohneListe);
  assert.equal(r.angenommen, true, JSON.stringify(r));
  // Derselbe Weg über vermerkAnhaengen, wie ihn die Werkzeuge gehen.
  const roh = await signiertesBuendel(V, modul(), { ohneSignierstelle: true });
  const angehaengt = await vermerkAnhaengen(V, roh.bundle, undefined, { kennung: 'vivodepot-signierstelle' });
  const r2 = await V.modulEinlassenGeprueft(JSON.stringify(angehaengt), { blattformatModule: [] }, ohneListe);
  assert.equal(r2.angenommen, true, JSON.stringify(r2));
  // Rot-Beweis: mit der Probe-Kennung und ohne Liste kennt der Kern die Signierstelle nicht.
  const probe = await signiertesBuendel(V, modul());
  const r3 = await V.modulEinlassenGeprueft(probe.text, { blattformatModule: [] }, ohneListe);
  assert.equal(r3.angenommen, false, JSON.stringify(r3));
});

test('[Helfer·Quelle] der Helfer trägt keinen festen Schlüssel, nur Wegwerf-Schlüssel', () => {
  const quelle = require('node:fs').readFileSync(require('node:path').join(__dirname, 'helfer', 'modul-signiert-einlassen.js'), 'utf8');
  assert.ok(/generateKey\(/.test(quelle), 'Schlüssel entstehen zur Laufzeit');
  assert.ok(!/\bd\s*:\s*['"]/.test(quelle), 'kein privater JWK-Teil als Text');
});
