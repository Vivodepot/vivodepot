'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   studio-tresor-modul-nachweis.test.js — Besitznachweis je Modul (29.11.2026, Einlass nur signiert)
   ───────────────────────────────────────────────────────────────────────────
   Ein Modul geht mit seiner Antragsdatei art=vorlage an die Signierstelle. Die siebte Zeile des Nachweises ist der SHA-256
   über die Zeichen der Modulsignatur (nachweisZeilen). Der Tresor zeichnet darum Modul und Nachweis in EINEM Klick:
   SCHLUESSEL_TRESOR.modulMitNachweisZeichnen(ereignis, arbeit, eingabe)
     · nur auf einen echten, frischen Klick an einem Modul-Knopf (SCHLUESSEL_MODUL_KNOEPFE), nie an sk-antrag oder pr-submit;
     · `arbeit(k)` signiert das Modul; der Tresor nimmt `modulSignaturJws` aus dem Ergebnis, prüft sie gegen DEN gehaltenen
       Schlüssel und bildet die siebte Zeile selbst; ein Aufrufer gibt weder Abdruck, Kennung noch Vorlage-Abdruck mit;
     · je Stück ein eigener Nachweis: zwei Module, zwei Nachweise, je an ihre Signatur gebunden;
     · der Schlüssel ist danach fort, wie bei signiereEinmal; der Nachweis der Antragsdatei art=zertifikat bleibt einmal je
       Schlüssel (studio-tresor-nachweis-zeichnen.test.js).
   Gezählt wird jeder crypto.subtle.sign. Die Angaben sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto, createHash } = require('node:crypto');
const { ladeGenerator } = require('./load-generator.js');

const PW = 'probe-passwort-modul-nachweis';   // frei erfunden, nur hier
const ANTRAG_ID = '0123456789abcdef0123456789abcdef';
const klick = (id, extra) => Object.assign({ isTrusted: true, currentTarget: { id: id || 'bm-erzeugen' }, timeStamp: performance.now() }, extra || {});
const MODUL = (n) => ({ modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', bereiche: { ['probe-' + n]: { id: 'probe-' + n, label: 'Probe ' + n, sektionen: [] } } });

async function aufbau() {
  const gen = ladeGenerator();
  const zaehler = { sign: 0 };
  const echt = gen.sandbox.crypto;
  gen.sandbox.crypto = {
    getRandomValues: (a) => echt.getRandomValues(a),
    randomUUID: () => echt.randomUUID(),
    subtle: new Proxy(echt.subtle, { get(t, p) { const f = t[p]; if (typeof f !== 'function') return f; return p === 'sign' ? (...x) => { zaehler.sign++; return f.apply(t, x); } : f.bind(t); } }),
  };
  const V = gen.V;
  const r = await V.SCHLUESSEL_TRESOR.erzeugen({ passwort: PW });
  const anbieter = V.baueAnbieter({ anbieterName: 'Stadtwerke Musterstadt', rechtsform: 'GmbH', strasse: 'Am Markt 1', plz: '12345', ort: 'Musterstadt',
    land: 'Deutschland', kontaktName: 'Erika Beispiel', kontaktEmail: 'register@beispiel-einrichtung.example' });
  const gebaut = await V.baueAntragsdatei({ anbieter, publicJwk: r.publicJwk, antragId: ANTRAG_ID, ausstelltag: '2026-11-29' });
  const eingabe = Object.assign({}, gebaut.eingabe, { art: 'vorlage' });
  return { V, T: V.SCHLUESSEL_TRESOR, publicJwk: r.publicJwk, eingabe, zaehler };
}
const arbeitFuer = (V, modul) => async (k) => ({ format: 'probe', modul, modulSignaturJws: await V._signJWS(modul, k, {}) });

async function prueftGegen(V, publicJwk, eingabe, jws, besitznachweis) {
  const zeilen = V.nachweisZeilen({ art: 'vorlage', antragId: eingabe.antragId, schluesselFingerabdruck: await V._jwkThumbprint(publicJwk),
    angabenFingerabdruck: eingabe.angabenFingerabdruck, konto: eingabe.konto, ausstelltag: eingabe.ausstelltag,
    vorlageSha256: createHash('sha256').update(jws, 'utf8').digest('hex') });
  const pub = await webcrypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: publicJwk.x }, { name: 'Ed25519' }, false, ['verify']);
  return webcrypto.subtle.verify({ name: 'Ed25519' }, pub, Buffer.from(besitznachweis, 'base64url'), new TextEncoder().encode(zeilen));
}

test('[Studio·Tresor·Modul-Nachweis] je Stück ein eigener Nachweis, an die Modulsignatur gebunden', async () => {
  const { V, T, publicJwk, eingabe, zaehler } = await aufbau();
  assert.equal(typeof T.modulMitNachweisZeichnen, 'function', 'der Tresor hat den Griff für Module');
  const a = await T.modulMitNachweisZeichnen(klick('bm-erzeugen'), arbeitFuer(V, MODUL(1)), eingabe);
  assert.equal(zaehler.sign, 2, 'Modul und Nachweis');
  assert.equal(T.zustand().vorhanden, false, 'der Schlüssel ist danach fort');
  assert.match(a.besitznachweis, /^[A-Za-z0-9_-]{86}$/);
  assert.equal(a.vorlageSha256, createHash('sha256').update(a.ergebnis.modulSignaturJws, 'utf8').digest('hex'));
  assert.ok(await prueftGegen(V, publicJwk, eingabe, a.ergebnis.modulSignaturJws, a.besitznachweis), 'Nachweis 1 trägt');
  // Zweites Stück: Schlüssel neu geladen (wie nach jedem Paket), eigener Nachweis.
  const r2 = await V.SCHLUESSEL_TRESOR.erzeugen({ passwort: PW });
  const b = await T.modulMitNachweisZeichnen(klick('lm-erzeugen'), arbeitFuer(V, MODUL(2)), Object.assign({}, eingabe));
  assert.notEqual(b.besitznachweis, a.besitznachweis);
  assert.notEqual(b.vorlageSha256, a.vorlageSha256);
  assert.ok(await prueftGegen(V, r2.publicJwk, eingabe, b.ergebnis.modulSignaturJws, b.besitznachweis), 'Nachweis 2 trägt');
  // Rot-Beweis: Nachweis 1 trägt nicht für die Signatur von Stück 2.
  assert.equal(await prueftGegen(V, publicJwk, eingabe, b.ergebnis.modulSignaturJws, a.besitznachweis), false);
});

test('[Studio·Tresor·Modul-Nachweis·Abweisung] falscher Knopf, unechter oder alter Klick, Fremdfeld, fremde Signatur: kein Nachweis', async () => {
  const { V, T, eingabe, zaehler } = await aufbau();
  const abweisungen = [
    ['unechter Klick', klick('bm-erzeugen', { isTrusted: false }), eingabe],
    ['Antrags-Knopf', klick('sk-antrag'), eingabe],
    ['Paket-Knopf', klick('pr-submit'), eingabe],
    ['alter Klick', klick('bm-erzeugen', { timeStamp: performance.now() - 5000 }), eingabe],
    ['art zertifikat', klick(), Object.assign({}, eingabe, { art: 'zertifikat' })],
    ['Vorlage-Abdruck vom Aufrufer', klick(), Object.assign({}, eingabe, { vorlageSha256: 'a'.repeat(64) })],
    ['Fingerabdruck vom Aufrufer', klick(), Object.assign({}, eingabe, { schluesselFingerabdruck: 'A'.repeat(43) })],
  ];
  for (const [was, ev, e] of abweisungen) {
    await assert.rejects(() => T.modulMitNachweisZeichnen(ev, arbeitFuer(V, MODUL(1)), e), was);
    assert.equal(zaehler.sign, 0, was + ': kein sign');
    assert.equal(T.zustand().vorhanden, true, was + ': die Abweisung verbraucht den Schlüssel nicht');
  }
  // Eine Signatur, die nicht vom gehaltenen Schlüssel stammt: kein Nachweis, der Schlüssel ist trotzdem fort.
  const fremd = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const fremdArbeit = async () => ({ modulSignaturJws: await V._signJWS(MODUL(9), fremd.privateKey, {}) });
  const vorher = zaehler.sign;
  await assert.rejects(() => T.modulMitNachweisZeichnen(klick(), fremdArbeit, eingabe), /nachweis-vorlage-fremd/);
  assert.equal(zaehler.sign, vorher + 1, 'nur die fremde Signatur, kein Nachweis');
  assert.equal(T.zustand().vorhanden, false);
});
