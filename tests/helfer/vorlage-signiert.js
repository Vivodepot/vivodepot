'use strict';
/* Ein Bündel mit einer signierten Vorlage für Proben: Anker und Herausgeberin sind Wegwerf-Schlüssel, die nur im Arbeitsspeicher dieses
   Prozesses entstehen. `opts.ankerJwk` macht es am Kern gültig, der Abdruck von `herausgeber.pub` auf der Widerrufsliste widerrufen. */
const { webcrypto } = require('node:crypto');
const { ladeGenerator } = require('../load-generator.js');
const { ladeIssuer } = require('../load-issuer.js');

const JETZT = '2026-11-06T00:00:00Z';

async function paar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}

let _bündel = null;
function buendel() {
  if (_bündel) return _bündel;
  _bündel = (async () => {
    const anker = await paar();
    const herausgeber = await paar();
    const G = ladeGenerator().V;
    const anbieter = G.baueAnbieter({
      anbieterName: 'Beispiel-Verlag eG', rechtsform: 'eG', ustId: 'DE123456789',
      strasse: 'Musterstraße 1', plz: '12345', ort: 'Musterstadt', land: 'Deutschland',
      kontaktName: 'E. Beispiel', kontaktFunktion: 'Vorstand', kontaktEmail: 'vorstand@beispiel-verlag.example',
      kontaktTelefon: '+49 30 1234567', bereich: 'housing', useCase: 'Probe: Widerruf einer eingelesenen Vorlage.',
    });
    const submission = await G.baueSubmissionSigniert({
      anbieter, publicKeyJwk: herausgeber.pub, ankerTauglich: true, subTauglich: false, sorgerechtTauglich: false,
      felder: [{ feldname: 'Vertragsnummer', feldtyp: 'text', pflicht: false, bereich: 'housing', gruppe: 'Verlag' }],
    }, herausgeber.priv);
    const I = ladeIssuer().V;
    const d = I.submissionZuAnbieterDaten(submission);
    const vc = I.baueProviderVC({
      anbieterId: d.anbieterId, anbieterName: d.anbieterName, anbieterTyp: d.anbieterTyp, publicKeyJwk: d.publicKeyJwk,
      templates: d.templates, issuanceDate: '2026-11-01T00:00:00Z', expirationDate: '2028-05-01T00:00:00Z',
      anbieterPruefungAbgeschaltet: true,   // Wegwerf-Probe; die Prüfung vor der Ausstellung ist hier nicht Gegenstand
    });
    const cert = await I.stelleProviderCredentialAus(vc, await I._jwsImportSignKey(anker.priv));
    const b = I.baueAuslieferungsBundle(cert, d.templatesJws[0]);
    const ankerJwk = { kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: anker.pub.x };
    return { b, ankerJwk, herausgeber };
  })();
  return _bündel;
}

module.exports = { buendel, JETZT };
