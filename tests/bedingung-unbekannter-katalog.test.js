'use strict';
/* Befund (22.12.2026, Datenverlust): Kennt der eingelassene Bedingungskatalog die festgelegte Bedingung nicht, stand die Auswahl auf „Keine“,
   und jede Änderung der Ausweichbedingung löschte die Festlegung. Dasselbe galt für eine gleiche Kennung mit anderer Quelle: die Festlegung
   wurde auf die fremde Quelle umgeschrieben. Geprüft wird der Weg der Einstellungen: der Abschnitt wird gebaut, die zwei Felder tragen genau
   die dort vorgewählten Werte, dann ändert die Person ein Feld. Aufgehoben wird nur, wenn sie die bevorzugte Bedingung auf „Keine“ stellt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'Probe-Passwort-2026!';
const klon = (x) => JSON.parse(JSON.stringify(x));
const FREMD = { modulTyp: 'bedingungskatalog', moduleVersion: 1, herkunft: 'probe-kammer', eintraege: [
  { kennung: 'PROBE-A', quelle: 'https://example.org/bedingungen/a' },
  { kennung: 'PROBE-B', quelle: 'https://example.org/bedingungen/b' }] };
const GLEICHE_KENNUNG = { modulTyp: 'bedingungskatalog', moduleVersion: 1, herkunft: 'probe-kammer', eintraege: [
  { kennung: 'SD-BASE', quelle: 'https://example.org/andere-quelle' },
  { kennung: 'PROBE-B', quelle: 'https://example.org/bedingungen/b' }] };

// Die Auswahlfelder, wie sie der Abschnitt zeichnet: Optionen und vorgewählter Wert (ohne Vorwahl die erste Option, wie im Browser).
function felderAus(html) {
  const aus = {};
  for (const [, id, innen] of html.matchAll(/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const optionen = [...innen.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)<\/option>/g)].map((m) => ({ wert: m[1], gewaehlt: !!m[2], text: m[3] }));
    aus[id] = { optionen, value: (optionen.find((o) => o.gewaehlt) || optionen[0]).wert };
  }
  return aus;
}
async function aufbau({ katalog, bevorzugt = 'SD-BASE', ausweich = 'PDC-AI', blank, laden = ladeKern } = {}) {
  const P = ladeKern().V;
  await P.depotAnlegen(PW);
  await P.bedingungFestlegen(bevorzugt, ausweich);
  const festlegung = klon(P.getData().bedingungFestlegung);
  const { V, document: dok } = laden({ blank: !!blank, zusatzBindungen: ['_bedingungAuswahlVerdrahten', '_bedingungskatalogModuleAusDepotAnmelden'] });
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.bedingungFestlegung = klon(festlegung);
  if (katalog) { d.bedingungskatalogModule = [klon(katalog)]; assert.equal(V.__zusatz._bedingungskatalogModuleAusDepotAnmelden(d), 1, 'Vorbedingung: der Katalog gilt'); }
  const html = V.bedingungAbschnittHTML();
  const felder = felderAus(html);
  const bev = felder['einst-bedingung-bevorzugt'], aus = felder['einst-bedingung-ausweich'];
  const vorher = dok.getElementById;
  dok.getElementById = (id) => felder[id] || vorher.call(dok, id);
  V.__zusatz._bedingungAuswahlVerdrahten();
  const stand = () => (V.getData().bedingungFestlegung ? klon(V.getData().bedingungFestlegung) : null);
  return { html, bev, aus, festlegung, stand };
}

test('[Bedingung unbekannt] die Auswahl zeigt die gespeicherte Festlegung mit ihrer Kennung, nicht „Keine“', async () => {
  const { html, bev, aus } = await aufbau({ katalog: FREMD });
  assert.notEqual(bev.value, '', 'bevorzugte Bedingung vorgewählt');
  assert.notEqual(aus.value, '', 'Ausweichbedingung vorgewählt');
  assert.match(bev.optionen.find((o) => o.gewaehlt).text, /^SD-BASE\b/);
  assert.match(aus.optionen.find((o) => o.gewaehlt).text, /^PDC-AI\b/);
  assert.ok(html.includes('href="https://myterms.info/agreements/"'), 'auch ihre Quelle ist verlinkt');
  assert.equal(bev.optionen.length, 4, '„Keine“, die gespeicherte und die zwei des Katalogs');
});

test('[Bedingung unbekannt] ein Wechsel der Ausweichbedingung lässt die bevorzugte unverändert stehen', async () => {
  const { aus, festlegung, stand } = await aufbau({ katalog: FREMD });
  aus.value = 'PROBE-A';
  await aus.onchange();
  assert.deepEqual(stand().bevorzugt, festlegung.bevorzugt);
  assert.equal(stand().ausweich.quelle, 'https://example.org/bedingungen/a');
  aus.value = '';
  await aus.onchange();
  assert.deepEqual(stand(), { bevorzugt: festlegung.bevorzugt, ausweich: null });
});

test('[Bedingung unbekannt] ein Wechsel der bevorzugten Bedingung lässt die Ausweichbedingung unverändert stehen, der Weg zurück auch', async () => {
  const { bev, festlegung, stand } = await aufbau({ katalog: FREMD });
  const gespeichert = bev.value;
  bev.value = 'PROBE-A';
  await bev.onchange();
  assert.equal(stand().bevorzugt.kennung, 'PROBE-A');
  assert.deepEqual(stand().ausweich, festlegung.ausweich);
  bev.value = gespeichert;
  await bev.onchange();
  assert.deepEqual(stand(), festlegung, 'die gespeicherte lässt sich wieder wählen');
});

test('[Bedingung unbekannt] gleiche Kennung mit anderer Quelle ist eine andere Bedingung und schreibt die gespeicherte nicht um', async () => {
  const { bev, aus, festlegung, stand } = await aufbau({ katalog: GLEICHE_KENNUNG });
  assert.notEqual(bev.value, 'SD-BASE', 'nicht der Eintrag des Katalogs ist gewählt');
  aus.value = 'PROBE-B';
  await aus.onchange();
  assert.deepEqual(stand().bevorzugt, festlegung.bevorzugt);
});

test('[Bedingung unbekannt] ohne jeden Katalog gilt dasselbe; aufgehoben wird nur durch „Keine“ bei der bevorzugten', async () => {
  const { bev, aus, festlegung, stand } = await aufbau({ blank: true });
  assert.notEqual(bev.value, '');
  aus.value = '';
  await aus.onchange();
  assert.deepEqual(stand(), { bevorzugt: festlegung.bevorzugt, ausweich: null });
  bev.value = '';
  await aus.onchange();
  assert.ok(stand(), 'die Ausweichbedingung hebt nie auf');
  await bev.onchange();
  assert.equal(stand(), null, 'die ausdrückliche Wahl der Person gilt');
});

test('[Bedingung unbekannt] kennt der Katalog die Festlegung, bleibt die Auswahl wie bisher', async () => {
  const { bev, aus, festlegung, stand } = await aufbau();
  assert.deepEqual([bev.value, aus.value, bev.optionen.length], ['SD-BASE', 'PDC-AI', 6]);
  aus.value = 'PDC-GOOD';
  await aus.onchange();
  assert.deepEqual(stand().bevorzugt, festlegung.bevorzugt);
  assert.equal(stand().ausweich.kennung, 'PDC-GOOD');
});

test('[Bedingung unbekannt] mehrere Quellen: jeder Link nennt seine Adresse; eine Quelle: der Linktext bleibt', async () => {
  const links = (html) => [...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(links((await aufbau({ katalog: FREMD })).html), [
    ['https://myterms.info/agreements/', 'myterms.info/agreements'],
    ['https://example.org/bedingungen/a', 'example.org/bedingungen/a'],
    ['https://example.org/bedingungen/b', 'example.org/bedingungen/b']]);
  assert.deepEqual(links((await aufbau()).html), [['https://myterms.info/agreements/', 'Quelle']]);
});

test('[Bedingung unbekannt·Rot-Beweis] ohne die gespeicherte Bedingung in der Auswahl steht sie auf „Keine“, und die Wahl der Person kommt nicht an', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const PRODUKT = require('./produkt-html-erzeugen.js');
  const text = fs.readFileSync(PRODUKT.produktHtml('privat-de'), 'utf8');
  const heute = 'const zeilen = (b) => (b && !_bedingungImKatalog(b)';
  assert.equal(text.split(heute).length, 2, 'Vorbedingung: die Weiche steht genau einmal da');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bedingung-rot-'));
  try {
    const pfad = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(pfad, text.replace(heute, 'const zeilen = (b) => (false'), 'utf8');
    const { bev, aus, festlegung, stand } = await aufbau({ katalog: FREMD, laden: (opts) => PRODUKT.kernAus(pfad, opts) });
    assert.equal(bev.value, '', 'die Auswahl steht auf „Keine“');
    aus.value = 'PROBE-A';
    await aus.onchange();
    assert.deepEqual(stand(), festlegung, 'die Wahl der Person käme nicht an');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
