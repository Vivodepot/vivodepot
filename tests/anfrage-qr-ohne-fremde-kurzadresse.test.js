'use strict';
/* QR-Code einer signierten Anfrage zum Aushängen am Schalter (U2-ADR-460 mit Nachtrag 22.11.2026). Die kompakte Form einer signierten
   Anfrage ist viel länger, als ein Aushang-Code fasst (gemessen: die Demo-Anfrage hat über 2000 Zeichen, ein Aushang-Code fasst 300).
   Die Ablage mit kurzer Adresse wird nicht gebaut (Nachtrag 22.11.); die Anwendung liest den QR selbst mit der Kamera, auch als Serie.
   Darum gibt das Studio die kompakte Form als QR-Serie „Teil i von n" aus, mit dem Zerleger aus dem Kern (generierter Bereich
   QR-TEILE, tools/build-qr-teile.js), und der Kern setzt die Serie wieder zur selben signierten Anfrage zusammen.
   (1) Messung: die kompakte Adresse passt nicht in einen Aushang-Code (begründet die Serie).
   (2) Das Studio erzeugt die Serie; der Kern liest sie eingefügt und über die Kamera-Sammlung, in beliebiger Reihenfolge, Signatur geprüft.
   (3) Rot-Beweise: ein fehlender Teil wird benannt, nie als Anfrage gelesen; über der Grenze zeigt die Serie keine Bilder.
   (4) Der Bereich QR-TEILE im Studio ist wörtlich der Kern-Quelltext; eine Abweichung fällt auf. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');
const { ladeKern, webcrypto } = require('./load-kern.js');
const QR_TEILE = require('../tools/build-qr-teile.js');
const KERN_QUELLE = mitBibliothekenLesen(QR_TEILE.KERN);

const STUDIO = mitBibliothekenLesen(GEN_PATH);
const { studioLesefassung } = require('./studio-lesefassung.js');   // Wortlaut-Proben lesen die Texte aus dem Studio-Textsatz an ihrer Stelle
const STUDIO_LESEN = studioLesefassung(STUDIO);
/* Eine kleine Anfrage genügt: schon Signatur und Zertifikat machen die kompakte Form länger, als ein Aushang-Code fasst. */
const ANFRAGE = { modulTyp: 'anfrage', anfrageVersion: 1, vorgang: 'HEIM-1', von: 'Pflegeheim am Beispielpark', zweck: 'Aufnahme',
  gueltigBis: '2027-06-30', felder: [{ feld: 'identity.firstName', pflicht: true }, { feld: 'identity.lastName', pflicht: true },
    { feld: 'identity.birthDate', pflicht: true }, { feld: 'health.allergies', pflicht: false }] };
async function paar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}
async function signierterUmschlag(K) {
  const anker = await paar(); const stelle = await paar();
  const cert = { '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-05-31T12:00:00Z', expirationDate: '2027-11-30T12:00:00Z',
    credentialSubject: { anbieterId: 'heim/beispielpark', anbieterName: 'Pflegeheim am Beispielpark', anbieterTyp: 'institution/pflege', publicKeyJwk: stelle.pub } };
  const zertifikat = await K._signJWS(cert, await K._jwsImportSignKey(anker.priv), {});
  const anfrageJws = await K._signJWS(ANFRAGE, await K._jwsImportSignKey(stelle.priv), {});
  return { format: 'vivodepot-anfrage@1', anfrage: ANFRAGE, zertifikat, anfrageJws };
}

test('[Anfrage · QR · 1] die kompakte signierte Anfrage passt nicht in einen Aushang-Code', async () => {
  const { V: K } = ladeKern();
  const geladen = ladeGenerator();
  const a = STUDIO.indexOf('<script id="qrcode_VivodepotInline">');
  vm.runInContext(STUDIO.slice(STUDIO.indexOf('>', a) + 1, STUDIO.indexOf('</script>', a)), geladen.sandbox);
  const form = await geladen.V.anfrageKompakt(await signierterUmschlag(K));
  const link = 'https://share.vivodepot.de/anfrage.html#anfrage=' + form;
  assert.ok(link.length > 300, 'Vorbedingung: die Adresse ist länger als ein Aushang-Code fasst (' + link.length + ')');
  assert.equal(geladen.V.kurzlinkQrDataUrl(link), null);
});

/* Eine vollständige, gültige Anfrage (der Kern liest nur, was anfragePruefen trägt), erfunden wie in tests/anfrage-kompakt.test.js. */
const ANFRAGE_GANZ = {
  modulTyp: 'anfrage', anfrageVersion: 1, von: 'Pflegeheim am Beispielpark',
  zweck: 'Aufnahme in die vollstationäre Pflege', grundlage: 'Heimvertrag und Pflegeplanung',
  vorgang: 'BSP-2026-0002', gestelltAm: '2026-09-28', gueltigBis: '2027-12-31',
  felder: [
    { kennung: 'identity.givenName', zweck: 'Anrede im Aufnahmebogen', pflicht: true },
    { kennung: 'identity.familyName', zweck: 'Anrede im Aufnahmebogen', pflicht: true },
    { kennung: 'identity.birthDate', zweck: 'Abgleich mit der Pflegekasse', pflicht: true },
    { kennung: 'address.street', zweck: 'Meldeadresse im Aufnahmebogen', pflicht: true },
    { kennung: 'address.postalCode', zweck: 'Meldeadresse im Aufnahmebogen', pflicht: true },
    { kennung: 'address.city', zweck: 'Meldeadresse im Aufnahmebogen', pflicht: true },
    { kennung: 'insurance.healthInsurer', zweck: 'Abrechnung mit der Kranken- und Pflegekasse', pflicht: true },
    { kennung: 'contact.emergencyContact', zweck: 'Benachrichtigung im Notfall', pflicht: false },
  ],
  antwort: { art: 'einmalpasswort', an: 'aufnahme@example.de' },
};
async function signiertGanz(K) {
  const anker = await paar(); const stelle = await paar();
  const cert = { '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-05-31T12:00:00Z', expirationDate: '2027-11-30T12:00:00Z',
    credentialSubject: { anbieterId: 'heim/beispielpark', anbieterName: 'Pflegeheim am Beispielpark', anbieterTyp: 'institution/pflege', publicKeyJwk: stelle.pub } };
  const zertifikat = await K._signJWS(cert, await K._jwsImportSignKey(anker.priv), {});
  const anfrageJws = await K._signJWS(ANFRAGE_GANZ, await K._jwsImportSignKey(stelle.priv), {});
  const opt = { jetzt: '2026-10-01T10:00:00Z', ankerJwk: { kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: anker.pub.x } };
  return { umschlag: { format: 'vivodepot-anfrage@1', anfrage: ANFRAGE_GANZ, zertifikat, anfrageJws }, opt };
}
function studioMitQr() {
  const geladen = ladeGenerator();
  const a = STUDIO.indexOf('<script id="qrcode_VivodepotInline">');
  vm.runInContext(STUDIO.slice(STUDIO.indexOf('>', a) + 1, STUDIO.indexOf('</script>', a)), geladen.sandbox);
  return geladen.V;
}

test('[Anfrage · QR · 2] das Studio gibt die signierte Anfrage als QR-Serie aus, der Kern setzt sie zur selben geprüften Anfrage zusammen', async () => {
  const { V: K } = ladeKern();
  const S = studioMitQr();
  assert.equal(typeof S.anfrageQrSerie, 'function', 'das Studio hat keine QR-Serie der Anfrage');
  const { umschlag, opt } = await signiertGanz(K);
  const serie = await S.anfrageQrSerie(umschlag);
  assert.ok(serie && serie.anzahl >= 2, 'eine Anfrage, die nicht in einen QR passt, ergibt eine Serie: ' + (serie && serie.anzahl));
  assert.equal(serie.ueberGrenze, false);
  serie.teile.forEach((t, i) => {
    assert.equal(t.index, i + 1); assert.equal(t.gesamt, serie.anzahl);
    assert.ok(t.rahmen.startsWith('VDQR|'), 'Rahmen wie im Kern');
  });
  // Jeder Teil lässt sich als QR zeichnen (die Bibliothek des Studios, Fehlerkorrektur M).
  for (const t of serie.teile) assert.ok(S.anfrageQrTeilBild(t), 'Teil ' + t.index + ' lässt sich nicht zeichnen');
  const rahmen = serie.teile.map((t) => t.rahmen);
  const rueckwaerts = rahmen.slice().reverse();
  // Eingefügt, in umgekehrter Reihenfolge.
  const ein = await K.anfrageAusEingabeAsync(rueckwaerts.join('\n'));
  assert.equal(ein.ok, true, 'der Kern liest die Serie nicht: ' + ein.grund);
  assert.deepEqual(ein.umschlag.anfrage, ANFRAGE_GANZ);
  assert.equal(ein.umschlag.anfrageJws, umschlag.anfrageJws);
  assert.equal(ein.umschlag.zertifikat, umschlag.zertifikat);
  const p = await K.anfrageSignaturPruefen(ein.umschlag, opt);
  assert.equal(p.geprueft, true, p.grund + ' ' + (p.detail || ''));
  // Über die Kamera-Sammlung, ein Teil doppelt vor der Linse.
  let gesammelt = []; let f;
  for (const r of [rahmen[1], rahmen[1], rahmen[0]].concat(rahmen.slice(2))) { f = await K.anfrageKameraFund(gesammelt, r); gesammelt = f.gesammelt; }
  assert.equal(f.fertig, true, 'die Kamera-Sammlung wird nicht fertig: ' + f.grund);
  assert.equal(gesammelt.length, rahmen.length, 'kein Doppel');
  const ausKamera = await K.anfrageAusEingabeAsync(f.text);
  assert.deepEqual(ausKamera.umschlag.anfrage, ANFRAGE_GANZ);
});

test('[Anfrage · QR · 3 · Rot-Beweis] ein fehlender Teil wird benannt, über der Grenze zeigt die Serie keine Bilder', async () => {
  const { V: K } = ladeKern();
  const S = studioMitQr();
  const { umschlag } = await signiertGanz(K);
  const serie = await S.anfrageQrSerie(umschlag);
  const ohneErsten = serie.teile.slice(1).map((t) => t.rahmen);
  const ein = await K.anfrageAusEingabeAsync(ohneErsten.join('\n'));
  assert.equal(ein.ok, false, 'eine halbe Serie darf nie als Anfrage gelesen werden');
  assert.equal(ein.grund, 'unvollstaendig');
  assert.deepEqual(ein.fehlend, [1]);
  const f = await K.anfrageKameraFund([], ohneErsten[0]);
  assert.equal(f.fertig, false);
  // Über der Grenze: kein Bild, der Wechsel zu Datei und Link wird angesagt.
  const eng = await S.anfrageQrSerie(umschlag, { maxNutzlast: 40 });
  assert.equal(eng.ueberGrenze, true);
  // Ohne Signatur gibt es keine Serie (die kompakte Form IST der JWS).
  assert.equal(await S.anfrageQrSerie({ anfrage: ANFRAGE_GANZ }), null);
});

test('[Anfrage · QR · 4] der Zerleger im Studio ist wörtlich der des Kerns (generierter Bereich QR-TEILE)', () => {
  const region = QR_TEILE.studioRegion(QR_TEILE.qrTeileAusKern(KERN_QUELLE));
  assert.ok(STUDIO.includes(region), 'Bereich QR-TEILE weicht vom Kern ab; Abhilfe: node tools/build-qr-teile.js');
  // Rot-Beweis: eine von Hand geänderte Zahl im Bereich fällt auf, und eine Kern-Änderung reist mit.
  const verbogen = STUDIO.replace('const QR_TEIL_MAX = 600;', 'const QR_TEIL_MAX = 900;');
  assert.notEqual(QR_TEILE.regionErsetzen(verbogen, region, 'x'), verbogen, 'eine Handänderung im Bereich bliebe unbemerkt');
  const kernNeu = KERN_QUELLE.replace('const QR_TEIL_MAX = 600;', 'const QR_TEIL_MAX = 500;');
  assert.ok(!STUDIO.includes(QR_TEILE.studioRegion(QR_TEILE.qrTeileAusKern(kernNeu))), 'eine Kern-Änderung reiste nicht mit');
});

/* Der Aushang als PDF (Modell ohne PDF-Bibliothek): das Datum in der Schreibweise der Sprache, und neben der Kamera der Weg für alle,
   deren Browser nicht mit der Kamera liest. */
function aushangText(m) {
  return [m.titel].concat(m.abschnitte.map((a) => [a.titel || '', a.text || '', (a.zeilen || []).map((z) => z.join(': ')).join('\n')].join('\n'))).join('\n');
}
test('[Anfrage · QR · 5] der Aushang schreibt „gültig bis“ in der Schreibweise der Sprache: 31.12.2027 und 31/12/2027', async () => {
  const { V: K } = ladeKern();
  const geladen = ladeGenerator();
  const a = STUDIO.indexOf('<script id="qrcode_VivodepotInline">');
  vm.runInContext(STUDIO.slice(STUDIO.indexOf('>', a) + 1, STUDIO.indexOf('</script>', a)), geladen.sandbox);
  const S = geladen.V;
  const { umschlag } = await signiertGanz(K);
  const serie = await S.anfrageQrSerie(umschlag);
  const de = aushangText(S.anfrageAushangModell(umschlag, serie));
  assert.match(de, /Gültig bis: 31\.12\.2027/);
  assert.doesNotMatch(de, /2027-12-31/, 'Rot-Beweis: die rohe Form JJJJ-MM-TT steht nicht im Aushang');
  vm.runInContext("LANG = 'en';", geladen.sandbox);
  const en = aushangText(S.anfrageAushangModell(umschlag, serie));
  assert.match(en, /Valid until: 31\/12\/2027/);
  vm.runInContext("LANG = 'de';", geladen.sandbox);
});
test('[Anfrage · QR · 6] der Aushang nennt neben der Kamera den Weg über Link oder Datei, sinngleich zur Studio-Seite', async () => {
  const { V: K } = ladeKern();
  const S = studioMitQr();
  const { umschlag } = await signiertGanz(K);
  const text = aushangText(S.anfrageAushangModell(umschlag, await S.anfrageQrSerie(umschlag)));
  assert.match(text, /Mit Kamera lesen/);
  assert.match(text, /nur in Browsern, die einen QR-Leser eingebaut haben/, 'derselbe Satz zur Grenze wie auf der Studio-Seite');
  assert.match(text, /Liest Ihr Browser nicht mit der Kamera, bitten Sie Pflegeheim am Beispielpark um den Link oder die Datei/);
  // Die Studio-Seite trägt denselben Satz zur Grenze (sinngleich, nicht abweichend formuliert).
  const rumpf = STUDIO_LESEN.slice(STUDIO_LESEN.indexOf('async function anfrageQrTeilAnhaengen('), STUDIO_LESEN.indexOf('async function anfrageErzeugen('));
  assert.match(rumpf, /Mit der Kamera liest Vivodepot nur in Browsern, die einen QR-Leser eingebaut haben/);
});
