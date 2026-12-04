'use strict';
/* Befund DATEI-BEREICH-AUSGEBLENDET (HOCH), Teil B — ein Bereich aus `bereichsModule[]` der Datei, samt Angaben.

   Jede Datei öffnet in jedem Produkt (U2-ADR-160, U2-ADR-398): was eine Datei an Bereichen und Angaben trägt, wird gezeigt.
   Sichtbarkeit und Rechte sind zwei Dinge; die Selbst-Einlass-Sperre bewacht Vorrechte, nicht das Lesen. Für die Mitschrift hält
   das eine nicht öffentliche Probe (Abschnitt 5). Für ein Bereichsmodul im Fach `bereichsModule` gilt es im Kern
   noch nicht: ein nicht ab Werk geliefertes, nicht kettengeprüftes Modul wird als Ganzes nicht angemeldet, und der Bereich fehlt
   mit seinen Angaben. Die Lese-App zeigt denselben Bereich. Die erste Probe ist der offene Rot-Beweis; die zweite hält die
   Lese-App; die letzte meldet, sobald die Lücke geschlossen ist. Teil C steht weiter unten. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const PW = 'probe-passwort-datei-bereich-2026-10-11';
const kopie = (x) => JSON.parse(JSON.stringify(x));
const MODUL = Object.freeze({ modulTyp: 'bereich', moduleVersion: 1, herkunft: 'urn:partner-probe:v1', sprache: 'de',
  bereiche: { 'partner-werkstatt': { id: 'partner-werkstatt', icon: 'wrench', label: 'Werkstatt & Lager',
    sektionen: [{ id: 'lager', label: 'Lager', felder: [{ id: 'regal', typ: 'text', label: 'Regal' }] }] } } });

/* Der Öffnen-Weg für eine Datei, die das Modul und Angaben dazu schon trägt: prüfen, sperren, anmelden, zeigen. */
async function imKernGezeigt() {
  const { V, document } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.bereichsModule = [kopie(MODUL)];
  d.sektoren['partner-werkstatt'] = { regal: 'Regal 7' };
  await V._depotModuleAbWerkPruefen(d, true);
  V._depotModuleNichtGewaehltMarkieren(d, true);
  V._bereichsModuleAusDepotAnmelden(d);
  V.renderSidebar();
  const navigation = String(document.getElementById('sidebar').innerHTML);
  V.renderSektor('partner-werkstatt');
  return { angemeldet: !!V._sektorIndexHalter()['partner-werkstatt'], navigation, html: String(document.getElementById('content').innerHTML) };
}

/* Geschlossen mit „Einlass nur geprüft“ (29.11.2026): lesen ja, gelten nein auch im Kern. Das unsignierte Modul wirkt nicht (kein
   angemeldeter Bereich), der Bereich steht mit seinen Angaben lesend da und in der Navigation. */
test('[Datei-Bereich·Kern] ein Bereich aus bereichsModule der Datei wird im Kern mit seinen Angaben gezeigt, das Modul wirkt nicht',
  async () => {
    const r = await imKernGezeigt();
    assert.equal(r.angemeldet, false, 'das unsignierte Modul wirkt nicht');
    assert.ok(r.html.includes('Regal 7'), 'die Angabe steht da');
    assert.match(r.navigation, /data-sektor="partner-werkstatt"/, 'der Bereich steht in der Navigation');
    assert.ok(!/<input|<textarea|<select/.test(r.html), 'kein Eingabefeld');
  });

/* Befund LESE-APP-MODULE-OHNE-WAHL (HOCH, 17.10.2026, entschieden: „lesen ja, gelten nein“). Ein unsigniertes Bereichsmodul der Datei
   wird in der Lese-App nicht angewandt; der Bereich mit seinen Angaben steht trotzdem in einer Ansicht — neutral, je Feld Kennung und
   Wert, gekennzeichnet als aus einer nicht angewandten Erweiterung (tests/lese-app-module-ohne-wahl.test.js). Gemessen an der echten
   Lese-App. */
test('[Datei-Bereich·Lese-App] die Lese-App zeigt denselben Bereich mit seinen Angaben', async () => {
  const { V } = ladeLesen({ ohneSaat: true });
  V.setData(await V._depotUebernehmenGeprueft({ sektoren: { 'partner-werkstatt': { regal: 'Regal 7' } }, bereichsModule: [kopie(MODUL)] }));
  assert.match(V.sidebarHTML(), /data-sektor="partner-werkstatt"/, 'der Bereich steht in der Navigation');
  assert.ok(String(V.sektorHTML('partner-werkstatt')).includes('Regal 7'), 'die Angabe steht da');
  assert.equal(V.SEKTOR_BY_ID['partner-werkstatt'], undefined, 'das Modul selbst wirkt nicht');
});

/* Teil C — die Lese-App und das Stellen-Register. Aus einem Datei-Bereich übernimmt der Prüfer der Lese-App nur Kennung,
   Beschriftung und Abschnitte; ein Register rendert sie dort bis zum 29.11.2026 nie. Die Zeilen des Stellen-Registers liegen im Depot
   (`institutionen`). Die Lese-App löst eine Stelle nur auf, wo ein Feld auf sie verweist; eine Stelle, auf die kein Feld verweist,
   steht in keiner Ansicht. Gemessen wird über jeden angemeldeten Bereich. */
const STELLEN_MODUL = Object.freeze({ modulTyp: 'bereich', moduleVersion: 1, herkunft: 'urn:partner-probe:v1', sprache: 'de',
  bereiche: { 'partner-kontakte': { id: 'partner-kontakte', icon: 'users', label: 'Partner-Kontakte', merkmale: ['stellenRegister'],
    rollen: { stellenListe: 'institutionen', stellenSektion: 'stellen' },
    sektionen: [{ id: 'stellen', label: 'Stellen', felder: [{ id: 'notiz', typ: 'text', label: 'Notiz' }] }] } } });
/* Befund LESE-APP-MODULE-OHNE-WAHL (17.10.2026): in der echten Lese-App wirkt das unsignierte Modul nicht, der Bereich stünde dann
   nie da und dieser Stolperdraht schlüge nie an. Teil C fragt nach dem Stellen-Register eines angemeldeten Bereichs; gemessen wird
   darum an einer Lese-App ohne den Markierungsaufruf. */
const LESE_OHNE_MARKIERUNG = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8')
  .replace('  _depotModuleNichtAngewandtMarkierenLesen(obj);\n', '');
async function stelleInDerLeseApp() {
  const { V } = ladeLesen({ ohneSaat: true, html: LESE_OHNE_MARKIERUNG });
  V.setData(await V._depotUebernehmenGeprueft({ sektoren: { 'partner-kontakte': { notiz: 'Notiz' } }, bereichsModule: [kopie(STELLEN_MODUL)],
    institutionen: [{ id: 'i-probe', name: 'Stadtwerke Stellenzeile' }] }));
  return Object.keys(V.SEKTOR_BY_ID).filter((id) => String(V.sektorHTML(id)).includes('Stadtwerke Stellenzeile'));
}
/* Geschlossen 29.11.2026: der Prüfer der Lese-App behält die Register-Angaben nach den Listen des Kerns, und `sektorHTML` zeigt die
   Zeilen des Stellen-Registers an der Stelle seiner Sektion. */
test('[Datei-Bereich·Lese-App·Teil C] eine Stelle des Depots, auf die kein Feld verweist, steht in der Lese-App in ihrem Bereich', async () => {
  assert.deepEqual(await stelleInDerLeseApp(), ['partner-kontakte'], 'die Stellen-Zeile steht im Bereich mit dem Stellen-Register');
});
/* Gegenprobe: dieselben Grenzen wie im Kern. Ein anderer Speicher als `institutionen` oder eine Sektion eines anderen Bereichs zählt
   nicht; dann zeigt die Lese-App keine Register-Zeile, auch nicht die Zeilen des Personen-Registers. */
test('[Datei-Bereich·Lese-App·Teil C·Grenze] ein fremder Speicher oder eine fremde Sektion zeigt keine Register-Zeile', async () => {
  for (const rollen of [{ stellenListe: 'menschen', stellenSektion: 'stellen' }, { stellenListe: 'institutionen', stellenSektion: 'lager' }]) {
    const modul = kopie(STELLEN_MODUL);
    modul.bereiche['partner-kontakte'].rollen = rollen;
    const { V } = ladeLesen({ ohneSaat: true, html: LESE_OHNE_MARKIERUNG });
    V.setData(await V._depotUebernehmenGeprueft({ sektoren: { 'partner-kontakte': { notiz: 'Notiz' } }, bereichsModule: [modul],
      institutionen: [{ id: 'i-probe', name: 'Stadtwerke Stellenzeile' }], menschen: [{ id: 'm-probe', name: 'Person Registerzeile' }] }));
    const html = String(V.sektorHTML('partner-kontakte'));
    assert.ok(!html.includes('Stadtwerke Stellenzeile') && !html.includes('Person Registerzeile'), JSON.stringify(rollen));
  }
});
/* Datei an Angehörige: die Definitionen aller Bereichsmodule gehen immer mit, eine Stelle schon dann, wenn ein freigegebenes Feld eines
   anderen Bereichs auf sie verweist. Ihre Zeile steht im Register nur, wenn der Ausschnitt Angaben aus diesem Bereich trägt. */
test('[Datei-Bereich·Lese-App·Teil C·Ausschnitt] in einer Datei an Angehörige zeigt das Register nur bei freigegebenem Bereich', async () => {
  const zeigt = async (sektoren) => {
    const { V } = ladeLesen({ ohneSaat: true, html: LESE_OHNE_MARKIERUNG });
    V.setData(await V._depotUebernehmenGeprueft({ sektoren, bereichsModule: [kopie(STELLEN_MODUL)],
      institutionen: [{ id: 'i-probe', name: 'Stadtwerke Stellenzeile' }], empfaengerAusschnitt: { kreis: 'probe' } }));
    return String(V.sektorHTML('partner-kontakte')).includes('Stadtwerke Stellenzeile');
  };
  assert.equal(await zeigt({ identity: { givenName: 'Probe' } }), false, 'Bereich nicht freigegeben: keine Register-Zeile');
  assert.equal(await zeigt({ 'partner-kontakte': { notiz: 'Notiz' } }), true, 'Bereich freigegeben: die Register-Zeile steht da');
});
