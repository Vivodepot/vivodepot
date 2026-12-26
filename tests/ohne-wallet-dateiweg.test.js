'use strict';
/* Der Weg ohne Wallet: dieselben Nachweise gehen als Datei hinaus (Grundsatz „niemand zurückgelassen“, 08.10.2026).
   Die Proben, auf die tests/ohne-wallet-gleichwertig.test.js je Wallet-Stelle zeigt: der Datei-Erzeuger
   (`formatExportInhalt` → `formatAusgabeErzeugen`) liefert die SD-JWT-VC-Form, und der Download je Profil
   (`flowFormatExport`) läuft ohne Wurf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const SD_JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*~/;

async function frischMitDepot() {
  const k = ladeKern();
  await k.V.depotAnlegen('Ohne-Wallet-Probe-2026!');
  k.V.akteurSelbstErklaeren('Anna Probe');
  k.V.betreteApp();
  k.V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  k.V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  return k;
}

test('[Ohne Wallet·Datei] der Identitäts-Nachweis geht als Datei hinaus, ohne Wallet', async () => {
  const { V } = await frischMitDepot();
  const def = V.formatListe('export').find((d) => d.id === 'sd-jwt-vc-identitaet');
  assert.ok(def && def.kompakt, 'Vorbedingung: das SD-JWT-VC-Format steht in der Registry');
  const inhalt = await V.formatExportInhalt(def, {});
  assert.equal(typeof inhalt, 'string');
  assert.match(inhalt, SD_JWT, 'kompakte Form <JWT>~<Disclosures>~');
  const nutzlast = JSON.parse(Buffer.from(inhalt.split('.')[1], 'base64url').toString('utf8'));
  assert.ok(typeof nutzlast.vct === 'string' && nutzlast.vct.length > 0, 'trägt vct');
});

test('[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', async () => {
  const { V } = await frischMitDepot();
  for (const id of ['sd-jwt-vc-identitaet', 'sd-jwt-vc-finanzen']) {
    assert.ok(V.formatListe('export').some((d) => d.id === id), id + ' in der Registry');
    assert.doesNotThrow(() => V.flowFormatExport(id), id);
  }
});

test('[Ohne Wallet·Datei·Rot-Beweis] die Formprüfung fällt bei der rohen JSON-Form, die Probe misst also die SD-JWT-Ausgabe', async () => {
  const { V } = await frischMitDepot();
  const def = V.formatListe('export').find((d) => d.id === 'sd-jwt-vc-identitaet');
  assert.doesNotMatch(JSON.stringify(def.baue({})), SD_JWT, 'ohne den Datei-Erzeuger keine kompakte Form');
  assert.match(await V.formatExportInhalt(def, {}), SD_JWT, 'Gegenprobe: mit ihm schon');
});

// B23-Z2 (03.11.2026): derselbe Zweck ohne Wallet. Die Positivliste in tests/ohne-wallet-gleichwertig.test.js nennt
// HERAUSGABE_ZWECK_WEGE nur, um den Wallet-Wegen einen Zweck-Vorschlag zu geben; der Datei-Weg (flowFormatExport) trägt ihn auch.
test('[Ohne Wallet·Datei·Zweck] der Download je Wallet-Profil belegt im Vermerk denselben Zweck vor wie die Wallet-Übergabe', async () => {
  const k = ladeKern({ zusatzBindungen: ['herausgabeZweckVorschlag'] });
  await k.V.depotAnlegen('Ohne-Wallet-Probe-2026!');
  k.V.akteurSelbstErklaeren('Anna Probe');
  k.V.betreteApp();
  k.V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  k.V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  const wallet = k.V.__zusatz.herausgabeZweckVorschlag('eudiw');
  assert.ok(wallet && wallet.trim(), 'Vorbedingung: die Wallet-Übergabe hat einen Zweck-Vorschlag');
  for (const id of ['sd-jwt-vc-identitaet']) {   // das Profil mit Daten; dass alle Profile denselben Vorschlag tragen, hält tests/herausgabe-zweck-vorbelegung.test.js
    k.document.getElementById('modal-inhalt').innerHTML = '';
    k.V.flowFormatExport(id, {});   // mit Optionen: ohne Übersicht direkt zur Datei (wie nach der Übersicht)
    for (let i = 0; i < 200 && !/id="up-zweck"/.test(String(k.document.getElementById('modal-inhalt').innerHTML || '')); i++) await new Promise((r) => setTimeout(r, 10));
    const feld = (String(k.document.getElementById('modal-inhalt').innerHTML || '').match(/id="up-zweck"[^>]*>/) || [''])[0];
    assert.ok(feld.includes('value="' + wallet + '"'), id + ': der Datei-Weg belegt nicht denselben Zweck vor wie die Wallet-Übergabe: ' + (feld || 'keine Nachfrage; Modal: ' + String(k.document.getElementById('modal-inhalt').innerHTML || '').slice(0, 300)));
  }
});
