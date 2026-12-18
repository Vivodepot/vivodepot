'use strict';
/* Die Sterbefall-Angaben nach XPersonenstand kommen zurück (30.11.2026, Auftrag „Einbettung Leseseite“). Rundweg: ein Depot antwortet
   auf eine Anfrage im Format xpersonenstand-sterbefall (Hülle urn:vivodepot:antwort:xpersonenstand-sterbefall:v1); die erzeugte Datei
   geht in ein frisches Depot, die Registry erkennt sie, die Vorschau trägt die Angaben, nach der Übernahme stehen sie in der Identität.
   Rot-Beweis: auf c1432b0c4 fängt der Geburts-Eintrag die Datei am Namensraum und weist sie als „keine Geburtsantwort“ ab. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const IDENTITAET = {
  givenName: 'Gerda', familyName: 'Beispiel', birthName: 'Muster', birthDate: '1941-05-17', birthPlace: 'Beispielstadt',
  gender: 'w', street: 'Probeweg', houseNumber: '3', postalCode: '12345', city: 'Beispielstadt',
};
async function quelle() {
  const { V } = ladeKern();
  await V.depotAnlegen('xps-sterbefall-rundweg-pw-2026');
  V.akteurSelbstErklaeren('Inhaberin');
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, IDENTITAET);
  V.setData(d);
  V.sensibelFeldSetzen('identity', 'gender', false);
  return V;
}
const anfrage = () => ({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Bestattungshaus Beispiel', zweck: 'Anzeige eines Sterbefalls',
  grundlage: '§ 29 PStG', vorgang: 'TF-1', gestelltAm: '2026-11-20', gueltigBis: '2099-12-31',
  felder: Object.keys(IDENTITAET).map((f) => ({ kennung: 'identity.' + f, zweck: 'Anzeige beim Standesamt', pflicht: false })),
  antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid', format: 'xpersonenstand-sterbefall' } });

test('[XPS·Sterbefall·Rundweg] die Sterbefall-Angaben kommen über die Registry in ein frisches Depot', async () => {
  const V = await quelle();
  const ds = await V.anfrageAntwortDatensatzGeprueft({ anfrage: anfrage() }, { sensibel: true });
  const xml = ds && ds.zieldatei && ds.zieldatei.inhalt;
  assert.ok(typeof xml === 'string' && xml.includes('<verstorbener xmlns="http://xpsw.domap.de/xpsw2611">'), 'die Antwort trägt die Datei');
  const { V: Z } = ladeKern();
  await Z.depotAnlegen('xps-sterbefall-ziel-pw-2026');
  Z.akteurSelbstErklaeren('Angehörige');
  assert.equal(Z.importFormatErkennen(xml, 'identity'), 'xpersonenstand-sterbefall');
  assert.equal(Z.importFormatErkennen(xml, undefined), 'xpersonenstand-sterbefall', 'ohne Ziel ebenso');
  const plan = Z.importPlan('xpersonenstand-sterbefall', xml);
  assert.ok(!plan.ungueltig, 'gültiger Plan: ' + JSON.stringify(plan.grund || plan.ablehnungText || ''));
  Z.importAnwenden(plan, {});
  const id = Z.getData().sektoren.identity;
  for (const [k, w] of Object.entries(IDENTITAET)) assert.equal(id[k], w, k + ' kommt an');
});

test('[XPS·Sterbefall·Erkennung] eine Geburtsantwort bleibt beim Geburts-Eintrag; eine fremde Hülle wird nicht als Sterbefall gelesen', () => {
  const { V } = ladeKern();
  const geburt = '<?xml version="1.0"?><n:personenstand.antwortGeburt.0404 xmlns:n="http://xpsw.domap.de/xpsw2611"></n:personenstand.antwortGeburt.0404>';
  assert.notEqual(V.importFormatErkennen(geburt, 'identity'), 'xpersonenstand-sterbefall');
  assert.notEqual(V.importFormatErkennen('<sterbefallAngaben xmlns="urn:anderes"><verstorbener/></sterbefallAngaben>', 'identity'), 'xpersonenstand-sterbefall');
  assert.equal(V.importPlan('xpersonenstand-sterbefall', '<sterbefallAngaben xmlns="urn:vivodepot:antwort:xpersonenstand-sterbefall:v1"></sterbefallAngaben>').ungueltig, true,
    'ohne Teil verstorbener: ungültig, nichts übernommen');
});
