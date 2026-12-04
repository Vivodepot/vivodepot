'use strict';
/* P04-Pro (HOCH, 04.11.2026): Die Sub-Depot-Ansicht von Pro trug den Text von Privat. „Was ein Sub-Depot ist“ erzählte vom
   Kind („Ein Kind kommt zur Welt …“), und jede Karte eines Sub-Depots trug „Kind-Datei einrichten“. Regel seit diesem Fix,
   geprüft am gebauten Pro (DE, EN):
   (1) die Erklärung spricht vom Betrieb (Standort, Gesellschaft, Praxis) und nicht von einem Kind;
   (2) die Karte eines Sub-Depots zeigt keine Kind-Datei. Der Kern leitet das aus dem Bereichsersatz ab: Pro ersetzt den Bereich,
       in dem die Kinder stehen.
   Gegenprobe am gebauten Privat: dort bleiben Kind-Text und Kind-Datei.
   Pro kommt aus der Produktliste: öffentlich führt sie nur die Privat-Produkte, dann springen die Pro-Proben auf skip.
   Rot-Beweis: ohne die Abfrage im Kern zeigt die Pro-Karte die Kind-Datei wieder. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');

const SLUGS = VP.PRODUKTE.map((p) => p.slug);
const PRO = SLUGS.filter((s) => s.startsWith('pro-'));
const PRIVAT_DE = SLUGS.find((s) => s.startsWith('privat-') && s.endsWith('-de'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-p04-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const KIND = /\bKind(es)?\b|\bchild\b|volljährig|comes of age/i;
const BETRIEB = { de: /Standort.*Gesellschaft.*Praxis/, en: /site.*company.*practice/ };

async function ansichten(datei) {
  const k = kernAus(datei);
  const V = k.V;
  await V.depotAnlegen('probe-passwort-p04-2026-11-04');
  V.akteurSelbstErklaeren('Inhaberin');
  const sub = 'probe-sub-passwort-p04-2026-11-04';
  const e = await V.subDepotAnlegen({ bezeichnung: 'Standort Nord', inhaberin: 'Standort Nord', verwaltungsTyp: 'verwaltet' }, sub);
  // Die Kind-Datei steht nur an der Karte eines geöffneten Sub-Depots.
  await V.subDepotVertrauenOeffnen(e.depotUUID, sub);
  const inhalt = () => String(k.document.getElementById('content').innerHTML);
  V.renderSubDepotKonzept();
  const konzept = inhalt();
  V.renderVerwalteteDepots();
  return { konzept, liste: inhalt() };
}
/* Die Textabsätze und Listenpunkte der Erklärung, ohne Auszeichnung. */
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function maengel({ konzept, liste }, sprache) {
  const f = [];
  if (KIND.test(text(konzept))) f.push('(1) Erklärung spricht von einem Kind');
  if (!BETRIEB[sprache].test(text(konzept))) f.push('(1) Erklärung nennt Standort, Gesellschaft, Praxis nicht');
  if (!/data-verwaltet|Standort Nord/.test(liste)) f.push('Vorbedingung: Karte des Sub-Depots fehlt');
  if (/data-kind-datei=/.test(liste)) f.push('(2) Karte zeigt die Kind-Datei');
  return f;
}

for (const slug of PRO) {
  test('[P04-Pro·' + slug + '] Sub-Depots sprechen vom Betrieb, die Karte zeigt keine Kind-Datei', async () => {
    assert.deepEqual(maengel(await ansichten(produktHtml(slug)), slug.slice(-2)), []);
  });
}

test('[P04-Pro·Gegenprobe Privat] Privat behält Kind-Text und Kind-Datei', async () => {
  const a = await ansichten(produktHtml(PRIVAT_DE));
  assert.match(text(a.konzept), KIND);
  assert.match(a.liste, /data-kind-datei=/);
});

function ohne(slug, stelle, ersatz) {
  const quelle = fs.readFileSync(produktHtml(slug), 'utf8');
  assert.ok(quelle.includes(stelle), 'Mutationsstelle fehlt: ' + stelle.slice(0, 60));
  const kopie = path.join(TMP, 'rot-' + Math.random().toString(36).slice(2) + '.html');
  fs.writeFileSync(kopie, quelle.split(stelle).join(ersatz));
  return kopie;
}
if (PRO.length) test('[P04-Pro·Rot-Beweis] ohne die Abfrage im Kern zeigt Pro die Kind-Datei', async () => {
  const slug = PRO.find((s) => s.endsWith('-de'));
  const a = await ansichten(ohne(slug, "if (!e || !verwaltungAktiv(e) || !_kindDateiImProdukt()) return '';", "if (!e || !verwaltungAktiv(e)) return '';"));
  assert.ok(maengel(a, 'de').includes('(2) Karte zeigt die Kind-Datei'), maengel(a, 'de').join('; '));
});
