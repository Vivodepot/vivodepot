'use strict';
/* Proben lassen ein Modul so ein, wie die Anwendung es nach „Einlass nur signiert“ allein annimmt: als Bündel mit Zertifikat
   und Modulsignatur, geprüft über `modulEinlassenGeprueft`. Anker und Anbieter sind Wegwerf-Schlüssel, die nur im
   Arbeitsspeicher dieses Prozesses entstehen (Muster tests/helfer/vor-depot-ausliefern.js); kein Schlüssel steht in einer Datei.

   Der Anker reist ausschließlich über `opts.ankerJwk` aus der Probe an den Kern. Die ausgelieferte Anwendung kennt ihn nicht:
   dasselbe Bündel ohne diese opts wird abgewiesen (Gegenprobe in tests/helfer-modul-signiert-einlassen.test.js).

   Stufe: ohne Angabe die niedrigste Stufe, die der Einlass annimmt, `extern-geprueft:herausgeber`. Der Anker zeichnet dafür
   eine Institution als Zwischenstufe (`vivodepot/institution`, Bündelfeld `ausstellerZertifikatJws`), die Institution den
   Anbieter. So hat ein Proben-Modul keine Rechte, die nur Vivodepots eigene Module haben (Schutzliste, Ab-Werk-Fach).
   `{ stufe: 'intern' }` zeichnet den Anbieter direkt als `vivodepot/kern` (Stufe `intern`), für Proben eigener Module.
   Anbieter-Kennung: die des Moduls (`anbieterId`), sonst `vivodepot/probe`.

   Signierstelle (U2-ADR-499 Punkt 2, Schnittstelle mit der Kryptografie, 29.11.2026): Das Bündel trägt `signierstelleVermerk:
   { vermerk, signatur, zertifikatJws }`. `vermerk` sind die acht Zeilen des Prüfvermerks (U2-ADR-498 Nr. 5) als base64url, Zeile 5 ist
   der Abdruck über `Kopf.Nutzlast` der Modulsignatur; `signatur` zeichnet ein Wegwerf-Schlüssel der Signierstelle über
   Ed25519 der Proben-Signierstelle; `zertifikatJws` ist das Zertifikat der Signierstelle direkt unter demselben Test-Anker (anbieterTyp
   'vivodepot/signierstelle'). `ohneSignierstelle: true` lässt den Vermerk weg, für Proben, die genau das Fehlen prüfen. */
const { webcrypto, createHash, sign, KeyObject } = require('node:crypto');
/* Der Prüfvermerk der Signierstelle, hier selbst gebaut (die acht Zeilen, wie sie der Kern prüft; U2-ADR-498 Nr. 5). Der Helfer
   ist öffentlich und lädt darum kein Werkzeug der Signierstelle. */
const VERMERK_ERSTE_ZEILE = 'vivodepot-signierstelle-pruefvermerk/1';
const istKennung = (w) => typeof w === 'string' && w.length >= 1 && w.length <= 1221 && w.split('/').every((a) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(a));
const inhaltAbdruck = (jws) => { const [kopf, nutzlast] = String(jws).split('.'); return createHash('sha256').update(kopf + '.' + nutzlast, 'ascii').digest('hex'); };
const vermerkZeilen = (e) => Buffer.from([VERMERK_ERSTE_ZEILE, e.signierstelle, e.herausgeberin, e.schluesselFingerabdruck, e.inhaltAbdruck,
  e.regelFassung, e.kernFassung, e.ausstelltag].join('\n'), 'utf8');

async function wegwerfKeypair() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pubJwk: await webcrypto.subtle.exportKey('jwk', kp.publicKey), privJwk: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}

let _schluessel = null;
async function schluessel() {
  if (!_schluessel) {
    _schluessel = (async () => {
      const [anker, anbieter, institution] = await Promise.all([wegwerfKeypair(), wegwerfKeypair(), wegwerfKeypair()]);
      const st = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
      const signierstelle = { pubJwk: await webcrypto.subtle.exportKey('jwk', st.publicKey), privKey: KeyObject.from(st.privateKey) };
      return { anker, anbieter, institution, signierstelle };
    })();
  }
  return _schluessel;
}

async function signieren(V, payload, privJwk) {
  return V._signJWS(payload, await V._jwsImportSignKey(privJwk), {});
}

/* RFC 7638: Fingerabdruck eines Ed25519-Schlüssels, base64url über die Pflichtfelder in fester Reihenfolge. */
function fingerabdruck(jwk) {
  return createHash('sha256').update(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x })).digest('base64url');
}

function zertifikat(V, aussteller, subjekt) {
  return signieren(V, {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2099-01-01T00:00:00Z',
    credentialSubject: subjekt,
  }, aussteller.privJwk);
}

async function signierstelleVermerk(V, k, modulSignaturJws, herausgeberin, tag, anbieterPubJwk, ankerPriv, kennung) {
  const stelle = kennung || 'vivodepot/signierstelle-probe';
  const bytes = vermerkZeilen({
    signierstelle: stelle, herausgeberin, schluesselFingerabdruck: fingerabdruck(anbieterPubJwk || k.anbieter.pubJwk),
    inhaltAbdruck: inhaltAbdruck(modulSignaturJws), regelFassung: '1', kernFassung: 'vivodepot/kern', ausstelltag: tag,
  });
  const signatur = Buffer.from(sign(null, bytes, k.signierstelle.privKey)).toString('base64url');
  const zertifikatJws = await zertifikat(V, ankerPriv ? { privJwk: ankerPriv } : k.anker, {
    anbieterId: stelle, anbieterTyp: 'vivodepot/signierstelle', anbieterName: 'Signierstelle (Probe)', publicKeyJwk: k.signierstelle.pubJwk,
  });
  return { vermerk: Buffer.from(bytes).toString('base64url'), signatur, zertifikatJws };
}

/* Angehängt wird über den einen Ort im Issuer (`signierstelleVermerkAnhaengen`, Rückweg des Vermerks, 30.11.2026), wie bei der
   Herausgeberin; erzeugt und gezeichnet wird der Vermerk hier, als Attrappe der Signierstelle unter dem Test-Anker. Der Issuer prüft
   die Passung zum Bündel. Die Bytes des Bündels bleiben dabei, wie sie vorher waren: weicht der angehängte Vermerk ab, bricht die
   Hilfe ab, statt nachzuziehen. Das Bündel wird wie bisher an Ort und Stelle ergänzt. */
let _issuer = null;
async function anhaengenUeberIssuer(bundle, sv) {
  if (!_issuer) _issuer = require('../load-issuer.js').ladeIssuer().V;
  const r = await _issuer.signierstelleVermerkAnhaengen(bundle, { format: 'vivodepot-signierstelle-ergebnis/1', signiert: true, signierstelleVermerk: sv });
  if (!r.ok) throw new Error('Proben-Hilfe: der Issuer hängt den Vermerk nicht an (' + r.grund + ')');
  const neu = { vermerk: r.bundle.signierstelleVermerk.vermerk, signatur: r.bundle.signierstelleVermerk.signatur, zertifikatJws: r.bundle.signierstelleVermerk.zertifikatJws };
  if (JSON.stringify(neu) !== JSON.stringify(sv)) throw new Error('Proben-Hilfe: der Vermerk aus dem Issuer weicht von dem der Attrappe ab');
  bundle.signierstelleVermerk = neu;
  return bundle;
}

const SIGNIERSTELLE_OPTS = Object.freeze({ signierstelleKennungen: Object.freeze(['vivodepot/signierstelle-probe']) });

/* Für Proben, die ihr Bündel selbst bauen (eigene Kette unter ihrem Test-Anker): hängt den Vermerk der Proben-Signierstelle an.
   Herausgeberin und Anbieterschlüssel liest es aus dem Bündelzertifikat; das Signierstellen-Zertifikat zeichnet derselbe
   Test-Anker, dessen privaten Teil die Probe als Variable übergibt. Die opts der Probe brauchen dazu SIGNIERSTELLE_OPTS.
   `wahl.kennung: 'vivodepot-signierstelle'` nimmt die Kennung, die der Kern selbst führt; dann braucht es keine opts-Liste. So bauen
   die öffentlichen Vorführ-Werkzeuge (tools/pro-modul-*) ihr Bündel, denn außerhalb von tests/ übergibt niemand signierstelleKennungen. */
async function vermerkAnhaengen(V, bundle, ankerPrivJwk, wahl) {
  const w = wahl || {};
  const k = await schluessel();
  const nutzlast = JSON.parse(Buffer.from(String(bundle.providerCredentialJws).split('.')[1], 'base64url').toString('utf8'));
  const cs = nutzlast.credentialSubject || (nutzlast.vc && nutzlast.vc.credentialSubject) || {};
  return anhaengenUeberIssuer(bundle, await signierstelleVermerk(V, k, bundle.modulSignaturJws, cs.anbieterId, w.ausstelltag || '2026-08-28', cs.publicKeyJwk, ankerPrivJwk, w.kennung));
}

function alsModul(modul) {
  if (typeof modul === 'string') return JSON.parse(modul);
  return modul;
}

/* Liefert { text, opts, bundle }. `text` ist der Bündeltext für modulEinlassenGeprueft (oder einen Dateiwähler), `opts` trägt
   den Test-Anker und einen festen Zeitpunkt innerhalb der Gültigkeit des Zertifikats. */
async function signiertesBuendel(V, modul, wahl) {
  const w = wahl || {};
  const k = await schluessel();
  const m = alsModul(modul);
  const eigene = m && typeof m.anbieterId === 'string' ? m.anbieterId.trim().toLowerCase() : '';
  const anbieterId = w.anbieterId || (istKennung(eigene) ? eigene : 'vivodepot/probe');
  const intern = w.stufe === 'intern';
  const providerCredentialJws = await zertifikat(V, intern ? k.anker : k.institution, {
    anbieterId,
    anbieterTyp: w.anbieterTyp || (intern ? (V.VIVODEPOT_KERN_ANBIETERTYP || 'vivodepot/kern') : 'institution/probe'),
    anbieterName: w.anbieterName || 'Probe',
    publicKeyJwk: k.anbieter.pubJwk,
  });
  const modulSignaturJws = await signieren(V, m, k.anbieter.privJwk);
  const bundle = { providerCredentialJws, modulSignaturJws };
  if (!intern) {
    bundle.ausstellerZertifikatJws = await zertifikat(V, k.anker, {
      anbieterId: 'institution/probe-aussteller', anbieterTyp: V.VIVODEPOT_INSTITUTION_ANBIETERTYP || 'vivodepot/institution',
      anbieterName: 'Institution (Probe)', rolle: 'herausgeber', publicKeyJwk: k.institution.pubJwk,
    });
  }
  if (!w.ohneSignierstelle) await anhaengenUeberIssuer(bundle, await signierstelleVermerk(V, k, modulSignaturJws, anbieterId, w.ausstelltag || '2026-08-28', undefined, undefined, w.kennung));
  const opts = { ankerJwk: { kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: k.anker.pubJwk.x }, jetzt: w.jetzt || '2026-08-28T09:00:00Z',
    // Die Kennung der Proben-Signierstelle gilt nur zusammen mit dem Test-Anker (Kern: SIGNIERSTELLE_KENNUNGEN, U2-ADR-499 P2).
    signierstelleKennungen: SIGNIERSTELLE_OPTS.signierstelleKennungen.slice() };
  return { text: JSON.stringify(bundle), opts, bundle };
}

/* Ersatz für `V.modulEinlassen(roh, ziel)` in Proben: signiert und lässt über den geprüften Weg ein. `extra` geht in die opts. */
async function einlassenSigniert(V, modul, ziel, extra) {
  // Was kein Modul-Objekt ist (kein JSON, kein Objekt), lässt sich nicht signieren: es geht unverändert an den Einlass, der es
  // vor jeder Herkunftsfrage abweist (kein-json, kein Objekt). So prüfen Proben kaputter Eingaben weiter den Kern, nicht den Helfer.
  let m;
  try { m = alsModul(modul); } catch (_) { return V.modulEinlassen(modul, ziel); }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return V.modulEinlassen(modul, ziel);
  const b = await signiertesBuendel(V, m, extra);
  return V.modulEinlassenGeprueft(b.text, ziel, Object.assign({}, b.opts, extra && extra.opts));
}

/* Die opts der Probe für den Ladeweg (depotLaden(umschlag, pw, opts), _depotUebernehmenGeprueft(obj, opts)): derselbe Test-Anker wie beim
   Einlass, sonst gilt ein mit dem Helfer eingelassenes Modul nach dem Öffnen als nicht geprüft. */
async function probeOpts(wahl) {
  const k = await schluessel();
  return { ankerJwk: { kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: k.anker.pubJwk.x }, jetzt: (wahl && wahl.jetzt) || '2026-08-28T09:00:00Z',
    signierstelleKennungen: SIGNIERSTELLE_OPTS.signierstelleKennungen.slice() };
}

/* vermerkZeilen, inhaltAbdruck und istKennung nur für die innere Probe, die sie byte-gleich gegen das Vermerk-Werkzeug hält. */
module.exports = { signiertesBuendel, einlassenSigniert, vermerkAnhaengen, probeOpts, SIGNIERSTELLE_OPTS, vermerkZeilen, inhaltAbdruck, istKennung };
