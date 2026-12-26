'use strict';
/* IPS-VORSORGE-INSTRUMENT-UNCODIERT: Im Abschnitt Advance Directives trägt jedes Consent neben `acd` eine zweite category mit dem
   LOINC-Code seines Instruments. Heute steht die Art nur als Text in category[0].text.
   Die Probe baut das Beispiel-Depot mit dem echten Generator. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');

const LOINC = 'http://loinc.org';
const ERWARTET = Object.freeze({
  '__1820.html': '64298-3',   // Vorsorgevollmacht: Power of attorney
  '__1827.html': '86533-7',   // Patientenverfügung: Patient Living will
  '__1816.html': '75320-2',   // Betreuungsverfügung: Advance directive
  '__1358.html': '75320-2',   // Widerspruch gegen die Notvertretung: Advance directive
});

test('[Vorsorge·Instrument] jedes Consent trägt neben acd eine category mit dem LOINC-Code seines Instruments', async () => {
  const { V } = ladeKern();
  await vorsorgeDepotAnlegen(V);
  const b = V.fhirIpsBundle('2026-10-01T12:00:00Z', { sensibel: true });
  const consents = b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'Consent');
  assert.equal(consents.length, 4);
  const ist = consents.map((c) => {
    const norm = Object.keys(ERWARTET).find((n) => c.policy && c.policy[0].uri.endsWith(n));
    assert.ok(norm, 'unbekannte Rechtsgrundlage: ' + JSON.stringify(c.policy));
    assert.equal(c.category[0].coding[0].code, 'acd', 'acd bleibt die erste category');
    const zweite = c.category.slice(1).flatMap((k) => k.coding || []).filter((x) => x.system === LOINC).map((x) => x.code);
    return [norm, zweite];
  });
  assert.deepEqual(ist, ist.map(([norm]) => [norm, [ERWARTET[norm]]]));
});

/* Klassenschutz: jedes abgebildete Instrument und der Widerspruch haben einen LOINC-Code in den Terminologie-Daten, und im Kern steht kein Code. */
const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const TERMINOLOGIE = JSON.parse(fs.readFileSync(path.join(REPO, 'code-listen', 'terminologie', 'ips-nfd.json'), 'utf8')).advanceDirectives.instrumentKategorie;
const WIDERSPRUCH = 'spousal-emergency-representation';

// Seit 19.12.2026 (Kern raus, Klasse 5) steht IPS_VORSORGE_ABBILDUNG im Format-Modul `ips-vorsorge` (tools/format-module/), nicht im Kern.
function abgebildet() {
  const modul = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'format-module', 'zuordnung-ips-vorsorge-modul.json'), 'utf8'));
  assert.ok(modul.zeilen && typeof modul.zeilen === 'object', 'IPS_VORSORGE_ABBILDUNG im Format-Modul ips-vorsorge');
  return Object.keys(modul.zeilen);
}
function ohneCode(arten, tabelle) {
  return arten.filter((a) => typeof tabelle[a] !== 'string' || !/^\d{1,7}-\d$/.test(tabelle[a]));
}
const inTabelle = (t) => Object.keys(t).filter((k) => k !== 'system' && !k.startsWith('_'));

test('[Vorsorge·Instrument·Klasse] jedes abgebildete Instrument und der Widerspruch haben einen LOINC-Code', () => {
  const arten = abgebildet().concat(WIDERSPRUCH);
  assert.ok(arten.length >= 4, 'Ausbeute: ' + arten.length);
  assert.equal(TERMINOLOGIE.system, LOINC);
  assert.deepEqual(ohneCode(arten, TERMINOLOGIE), []);
  assert.deepEqual(inTabelle(TERMINOLOGIE).filter((k) => !arten.includes(k)), [], 'kein Code für ein Instrument, das nicht abgebildet ist');
  // Rot-Beweis im Test: ein neues Instrument ohne Code fällt auf
  assert.deepEqual(ohneCode(arten.concat('neues-instrument'), TERMINOLOGIE), ['neues-instrument']);
});

// Ausgenommen ist nur der erzeugte Bereich CODE-LISTEN zwischen seinen Markern (Terminologie und Codelisten wie loinc.json): das
// sind Daten, nicht der Code des Kerns. Alles davor und dahinter ist Code.
function codesImCode(kern, codes) {
  const anfang = kern.indexOf('/* CODE-LISTEN:BEGIN'); const ende = kern.indexOf('/* CODE-LISTEN:END */');
  assert.ok(anfang > 0 && ende > anfang, 'der Bereich CODE-LISTEN steht im Kern');
  const code = (kern.slice(0, anfang) + kern.slice(ende)).split('\n');
  return [...new Set(codes)].filter((c) => code.some((z) => z.includes("'" + c + "'") || z.includes('"' + c + '"')));
}
test('[Vorsorge·Instrument·Klasse] die LOINC-Codes stehen in den Terminologie-Daten, nicht im Code des Kerns', () => {
  const codes = inTabelle(TERMINOLOGIE).map((k) => TERMINOLOGIE[k]);
  assert.deepEqual(codesImCode(KERN, codes), []);
  // Rot-Beweis: derselbe Code außerhalb des erzeugten Bereichs (vor seinem Anfang und hinter seinem Ende) wird gefunden.
  const anfang = KERN.indexOf('/* CODE-LISTEN:BEGIN'); const ende = KERN.indexOf('/* CODE-LISTEN:END */');
  const davor = KERN.slice(0, anfang) + "const x = '" + codes[0] + "';\n" + KERN.slice(anfang);
  const dahinter = KERN.slice(0, ende) + KERN.slice(ende).replace('\n', "\nconst y = '" + codes[0] + "';\n");
  assert.deepEqual(codesImCode(davor, codes), [codes[0]], 'vor dem Bereich fällt der Code auf');
  assert.deepEqual(codesImCode(dahinter, codes), [codes[0]], 'hinter dem Bereich fällt der Code auf');
});
