'use strict';
/* Ein neuer Geräte-Export enthält die ganze Vorgeschichte (Apple Health schreibt bei „Alle Gesundheitsdaten exportieren“ immer alles).
   Liest die Person nach einer Woche den neuen Export ein, steht danach jeder Messwert genau einmal im Depot. Der Schlüssel für „schon da“
   hängt am Messwert, nicht an der Datei (Befund GERAETE-MESSWERT-DOPPELT, 09.12.2026; Bedingungen der Abstimmung und der Gegenlesung Krypto).
   Gegenstand: messwerteAufnehmen, _messwertSchluessel, _messwertErsetzbar und messwerteAusgabe im Kern; der erfundene Export
   (tools/geraete-export-synthetisch.js) über das Format-Modul ab Werk für Apple Health.
   [Messwerte·Kein-Doppel·Export]      zwei Exporte, der zweite = Tage des ersten + ein neuer Tag → jeder Wert genau einmal
   [Messwerte·Kein-Doppel·Gleich]      dieselbe Datei zweimal → nichts neu, nichts ersetzt, keine Spur
   [Messwerte·Tageswert·Voller]        ein späterer, vollständigerer Tag (Anzahl 50 → 288) ersetzt mit Spur; die id bleibt
   [Messwerte·Tageswert·Kleiner]       ein späterer, kleinerer Tag (288 → 50) ersetzt nicht; ohne Anzahl auch nicht
   [Messwerte·Tageswert·Quelle]        ein Tag aus einer anderen App ist ein eigener Eintrag
   [Messwerte·Tageswert·Selbst]        ein Wert ohne Datei (selbst eingetragen) wird nie ersetzt
   [Messwerte·Einzel·Kennung]          zwei gleiche Einzelwerte mit verschiedener Kennung bleiben zwei; gleiche Kennung ist derselbe Wert
   [Messwerte·Spur·Grenze]             an der Grenze der Spur wird nicht ersetzt: der bisherige Wert bleibt, der neue mit Grund in spurVoll
   [Messwerte·Spur·Gespeichert]        eine gespeicherte Spur, die keine Liste ist, verschwindet bei einem neuen Import nicht
   [Messwerte·App-Weg·Verlust]         wie die App einliest (Datei nur mit Namen): zwei Quellen am selben Tag und zwei gleiche Messungen zur
                                       selben Zeit bleiben je zwei (vor dem Fix fielen sie zu einem zusammen)
   [Messwerte·Spur·FHIR]               die Ausgabe nennt den früheren Stand in einer Provenance UPDATE, nicht als eigenen Messwert
   Rot-Beweise: ein Schlüssel mit der Datei, ein Ersetzen ohne Spur, ein Ersetzen durch den kleineren Stand, ein Schlüssel ohne Kennung. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const MODUL = JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), path.join(__dirname, '..', 'tools', 'geraete-apple-health-modul.json')), 'utf8')); // zuschnitt-privat: öffentlich das erfundene Gegenstück
const KERN = path.join(__dirname, '..', 'vivodepot.html');
const LOINC = 'http://loinc.org';
const SHA_A = 'a'.repeat(64), SHA_B = 'b'.repeat(64);

function kernMit(alt, neu) {
  const html = fs.readFileSync(KERN, 'utf8');
  assert.equal(html.split(alt).length, 2, 'die Stelle steht genau einmal im Kern: ' + alt.slice(0, 60));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messwert-doppel-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, html.replace(alt, neu));
  try { return ladeKern({ htmlPfad: datei, backen: true }).V; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function leeresDepot(V) {
  await V.depotAnlegen('Messwert-Doppel-2026!');
  const d = V.getData();
  d.formatModule = [MODUL];
  V.setData(d);
  return V;
}
async function einlesen(V, tage, importiert) {
  const { zip } = G.appleExportZip({ tage, seed: 7 });
  const r = await V.messreiheLesen(V.messreiheKanaele()[0], new Uint8Array(zip), { importiert, datei: { name: 'export-' + tage + '.zip' } });
  assert.equal(r.grund, null);
  return { eintraege: r.eintraege, ergebnis: V.messwerteAufnehmen(r.eintraege) };
}
async function zweiExporte(V) {
  await leeresDepot(V);
  const erst = await einlesen(V, 2, '2026-12-01T10:00:00Z');
  const dann = await einlesen(V, 3, '2026-12-08T10:00:00Z');
  return { erst, dann, bestand: V.getData().messwerte.length };
}
const tag = (anzahl, wert, herkunft) => ({ code: { system: LOINC, code: '41950-7' }, wert, einheit: '{steps}', art: 'tag',
  beginn: '2026-01-01T00:00:00+01:00', ende: '2026-01-01T23:59:59+01:00',
  statistik: anzahl == null ? { summe: wert } : { summe: wert, anzahl }, herkunft });
const ausDatei = (sha, extra) => Object.assign({ geraet: 'Beispieluhr', datei: { name: sha === SHA_A ? 'alt.zip' : 'neu.zip', sha256: sha }, importiert: '2026-12-05T10:00:00Z' }, extra || {});
const einzel = (kennung) => Object.assign({ code: { system: LOINC, code: '29463-7' }, wert: 71.3, einheit: 'kg', art: 'einzel', beginn: '2026-01-01T07:00:00+01:00',
  herkunft: ausDatei(SHA_A, { geraet: undefined, app: 'Waage' }) }, kennung ? { kennung } : {});

test('[Messwerte·Kein-Doppel·Export] ein späterer Export mit Vorgeschichte legt nichts doppelt an, jeder Wert steht genau einmal', async () => {
  const { erst, dann, bestand } = await zweiExporte(ladeKern().V);
  assert.ok(erst.ergebnis.neu > 0 && dann.eintraege.length > erst.eintraege.length, 'Vorbedingung: der zweite Export ist länger');
  assert.equal(bestand, dann.eintraege.length, 'nach beiden Importen so viele Werte wie im längeren Export');
  assert.equal(dann.ergebnis.schonDa + dann.ergebnis.ersetzt, erst.eintraege.length, 'jeder Wert des ersten Exports ist schon da oder vollständiger ersetzt');
  assert.equal(dann.ergebnis.neu, dann.eintraege.length - erst.eintraege.length, 'nur die Werte des neuen Tags kommen hinzu');
});

test('[Messwerte·Kein-Doppel·Export·Rot-Beweis] ein Schlüssel, der die Datei mitzählt, legt die Vorgeschichte ein zweites Mal an', async () => {
  // Der Schlüssel vor dem Fix: Code, Art, Zeitraum und die Datei (hier ihr Name, im Kern ihr SHA-256).
  const V = kernMit("function _messwertSchluessel(e) {\n  const h = e.herkunft || {};\n",
    "function _messwertSchluessel(e) {\n  const h = e.herkunft || {};\n  if (h.datei) return [e.code.system, e.code.code, e.art, e.beginn, e.ende, h.datei.sha256 || h.datei.name].join('|');\n");
  const { erst, dann, bestand } = await zweiExporte(V);
  assert.equal(bestand, erst.eintraege.length + dann.eintraege.length, 'mit der Datei im Schlüssel steht die Vorgeschichte doppelt');
});

test('[Messwerte·Kein-Doppel·Gleich] dieselbe Datei zweimal: nichts neu, nichts ersetzt, keine Spur', async () => {
  const V = await leeresDepot(ladeKern().V);
  const a = await einlesen(V, 2, '2026-12-01T10:00:00Z');
  const vorher = JSON.stringify(V.messwerteListe());
  const b = await einlesen(V, 2, '2026-12-02T10:00:00Z');
  assert.deepEqual([b.ergebnis.neu, b.ergebnis.ersetzt, b.ergebnis.schonDa], [0, 0, a.eintraege.length]);
  assert.equal(JSON.stringify(V.messwerteListe()), vorher);
  assert.ok(V.messwerteListe().every((m) => !m.frueher), 'keine Spur');
});

test('[Messwerte·Tageswert·Voller] ein späterer, vollständigerer Tag ersetzt mit Spur, die id bleibt, nie zwei Einträge', async () => {
  const V = await leeresDepot(ladeKern().V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  const id = V.messwerteListe()[0].id;
  const r = V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B, { importiert: '2026-12-08T10:00:00Z' }))]);
  assert.deepEqual([r.neu, r.ersetzt, r.schonDa], [0, 1, 0]);
  const m = V.messwerteListe();
  assert.equal(m.length, 1, 'nie zwei Einträge zum selben Tag');
  assert.deepEqual([m[0].id, m[0].wert, m[0].statistik.anzahl], [id, 8412, 288]);
  assert.deepEqual(m[0].frueher, [{ wert: 2100, statistik: { summe: 2100, anzahl: 50 }, herkunft: ausDatei(SHA_A) }], 'der frühere Stand mit seiner Datei in der Spur');
  // Die Spur übersteht Speichern und Öffnen (Bereinigen).
  const d = V.getData(); V.setData(JSON.parse(JSON.stringify(d)));
  assert.equal(V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]).schonDa, 1, 'derselbe Stand noch einmal: schon da');
});

test('[Messwerte·Tageswert·Voller·Rot-Beweis] ein Kern, der ohne Spur ersetzt, verliert den früheren Stand', async () => {
  const V = kernMit("  return Object.assign({}, neu, { id: alt.id, frueher });", "  return Object.assign({}, neu, { id: alt.id });");
  await leeresDepot(V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  assert.equal(V.messwerteListe()[0].frueher, undefined, 'der frühere Stand ist weg — die Probe oben fiele');
});

test('[Messwerte·Tageswert·Kleiner] ein späterer, kleinerer Tag ersetzt nicht; ohne Anzahl auch nicht', async () => {
  const V = await leeresDepot(ladeKern().V);
  V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_A))]);
  const vorher = JSON.stringify(V.messwerteListe());
  assert.deepEqual([V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_B))])].map((r) => [r.neu, r.ersetzt, r.schonDa])[0], [0, 0, 1]);
  assert.deepEqual([V.messwerteAufnehmen([tag(null, 9000, ausDatei(SHA_B))])].map((r) => [r.neu, r.ersetzt, r.schonDa])[0], [0, 0, 1]);
  assert.equal(JSON.stringify(V.messwerteListe()), vorher, 'der vollständigere Stand bleibt unverändert');
});

test('[Messwerte·Tageswert·Kleiner·Rot-Beweis] ein Kern ohne die Abdeckungs-Bedingung ersetzt den vollen Tag durch den halben', async () => {
  const V = kernMit("|| na < aa) return false;", ") return false;");
  await leeresDepot(V);
  V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_A))]);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_B))]);
  assert.equal(V.messwerteListe()[0].wert, 2100, 'der halbe Tag hat den vollen ersetzt — die Probe oben fiele');
});

test('[Messwerte·Tageswert·Quelle] ein Tag aus einer anderen App ist ein eigener Eintrag', async () => {
  const V = await leeresDepot(ladeKern().V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  const r = V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B, { geraet: undefined, app: 'Telefon' }))]);
  assert.deepEqual([r.neu, r.ersetzt], [1, 0]);
  assert.equal(V.messwerteListe().length, 2);
});

test('[Messwerte·Tageswert·Selbst] ein Tageswert ohne Datei wird nie von einem Import ersetzt', async () => {
  const V = await leeresDepot(ladeKern().V);
  V.messwerteAufnehmen([tag(50, 2100, { geraet: 'Beispieluhr', importiert: '2026-12-01T10:00:00Z' })]);
  const r = V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  assert.deepEqual([r.ersetzt, r.schonDa], [0, 1]);
  assert.equal(V.messwerteListe()[0].wert, 2100);
});

test('[Messwerte·Einzel·Kennung] zwei gleiche Einzelwerte mit verschiedener Kennung bleiben zwei; gleiche Kennung ist derselbe Wert', async () => {
  const V = await leeresDepot(ladeKern().V);
  const r = V.messwerteAufnehmen([einzel('2026-01-01 07:00:00 +0100|Waage'), einzel('2026-01-01 07:00:05 +0100|Waage')]);
  assert.deepEqual([r.neu, r.schonDa], [2, 0], 'zwei echte, gleiche Messungen bleiben zwei');
  const s = V.messwerteAufnehmen([Object.assign(einzel('2026-01-01 07:00:00 +0100|Waage'), { herkunft: ausDatei(SHA_B, { geraet: undefined, app: 'Waage' }) })]);
  assert.deepEqual([s.neu, s.schonDa], [0, 1], 'derselbe Wert aus einem späteren Export ist schon da');
  // Der Leser trägt die Kennung aus dem Export (creationDate, sourceName) an jeden Einzelwert.
  const W = await leeresDepot(ladeKern().V);
  const { eintraege } = await einlesen(W, 1, '2026-12-01T10:00:00Z');
  const ez = eintraege.filter((e) => e.art === 'einzel');
  assert.ok(ez.length > 0 && ez.every((e) => typeof e.kennung === 'string' && e.kennung.includes('|')), 'jeder Einzelwert trägt die Kennung der Quelle');
});

test('[Messwerte·Einzel·Kennung·Rot-Beweis] ein Schlüssel ohne Kennung macht zwei echte, gleiche Messungen zu einer', async () => {
  const V = kernMit("  if (e.art === 'einzel' && typeof e.kennung === 'string' && e.kennung) return", "  if (false) return");
  await leeresDepot(V);
  const r = V.messwerteAufnehmen([einzel('2026-01-01 07:00:00 +0100|Waage'), einzel('2026-01-01 07:00:05 +0100|Waage')]);
  assert.deepEqual([r.neu, r.schonDa], [1, 1], 'eine echte Messung ging verloren — die Probe oben fiele');
});

/* Gegenlesung Krypto 09.12.2026: synchronisiert eine Waagen- oder Blutdruck-App ihre Historie auf einmal nach Health, tragen viele Proben
   dieselbe creationDate und denselben sourceName. Der Zeitraum gehört darum in den Schlüssel; ein späterer Export behält ihn. */
const KENNUNG_SYNC = '2026-03-01 09:00:00 +0100|Waage';
const amTag = (beginn) => Object.assign(einzel(KENNUNG_SYNC), { beginn, ende: beginn });
test('[Messwerte·Einzel·Kennung·Sync] gleiche Kennung, verschiedener Zeitraum: beide bleiben; derselbe Export noch einmal ist schon da', async () => {
  const V = await leeresDepot(ladeKern().V);
  const werte = [amTag('2026-01-01T07:00:00+01:00'), amTag('2026-01-02T07:00:00+01:00')];
  const r = V.messwerteAufnehmen(werte);
  assert.deepEqual([r.neu, r.schonDa], [2, 0], 'zwei Wiegungen an zwei Tagen mit derselben Kennung der Synchronisierung bleiben zwei');
  const s = V.messwerteAufnehmen(werte.map((w) => Object.assign({}, w, { herkunft: ausDatei(SHA_B, { geraet: undefined, app: 'Waage' }) })));
  assert.deepEqual([s.neu, s.schonDa], [0, 2], 'derselbe Export noch einmal legt nichts doppelt an');
  assert.equal(V.getData().messwerte.length, 2);
});
test('[Messwerte·Einzel·Kennung·Sync·Rot-Beweis] ein Kennungs-Schlüssel ohne Zeitraum legt die Historie zu einem Wert zusammen', async () => {
  const V = kernMit("'kennung', e.kennung, e.beginn, e.ende].join(", "'kennung', e.kennung].join(");
  await leeresDepot(V);
  const r = V.messwerteAufnehmen([amTag('2026-01-01T07:00:00+01:00'), amTag('2026-01-02T07:00:00+01:00')]);
  assert.deepEqual([r.neu, r.schonDa], [1, 1], 'eine Wiegung ging verloren — die Probe oben fiele');
});

test('[Messwerte·Spur·FHIR] die Ausgabe nennt den früheren Stand in einer Provenance UPDATE, nicht als eigenen Messwert', async () => {
  const V = await leeresDepot(ladeKern().V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  const b = JSON.parse(JSON.stringify(V.messwerteAusgabe({ jetzt: new Date('2026-12-08T12:00:00Z') })));
  const res = b.entry.map((e) => e.resource);
  assert.equal(res.filter((r) => r.resourceType === 'Observation').length, 1, 'der frühere Stand ist kein eigener Messwert');
  const upd = res.filter((r) => r.resourceType === 'Provenance' && r.activity.coding[0].code === 'UPDATE');
  assert.equal(upd.length, 1);
  assert.deepEqual(upd[0].entity, [{ role: 'revision', what: { display: 'alt.zip · 2100', identifier: { system: 'urn:ietf:rfc:3986', value: 'urn:sha256:' + SHA_A } } }]);
});

async function mitVollerSpur(V, n) {
  await leeresDepot(V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  const d = V.getData();
  d.messwerte[0].frueher = Array.from({ length: n }, (_, i) => ({ wert: 1000 + i, statistik: { summe: 1000 + i, anzahl: 10 }, herkunft: ausDatei(SHA_A) }));
  V.setData(d);
  return JSON.stringify(V.messwerteListe());
}
test('[Messwerte·Spur·Grenze] an der Grenze der Spur wird nicht ersetzt: der bisherige Wert bleibt, der neue mit Grund in spurVoll', async () => {
  const V = ladeKern().V;
  const vorher = await mitVollerSpur(V, 50);
  const r = V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  assert.deepEqual([r.neu, r.ersetzt, r.schonDa], [0, 0, 1]);
  assert.deepEqual(r.spurVoll.map((x) => x.grund), ['messwert-spur-voll']);
  assert.equal(JSON.stringify(V.messwerteListe()), vorher, 'nichts fällt aus der Spur, der Eintrag bleibt');
  // Unter der Grenze wird ersetzt, die ganze Spur bleibt.
  const W = ladeKern().V;
  await mitVollerSpur(W, 49);
  assert.equal(W.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]).ersetzt, 1);
  assert.equal(W.messwerteListe()[0].frueher.length, 50);
  assert.equal(W.messwerteListe()[0].frueher[0].wert, 1000, 'der älteste Stand ist noch da');
});

test('[Messwerte·Spur·Grenze·Rot-Beweis] ein Kern, der an der Grenze den ältesten Stand abschneidet, verliert ihn still', async () => {
  const V = kernMit("        if ((Array.isArray(alt.frueher) ? alt.frueher.length : 0) < _MESSWERT_FRUEHER_MAX) { ersetzen.set(i, _messwertErsetzt(alt, b.eintrag)); return; }",
    "        if (true) { const n = _messwertErsetzt(alt, b.eintrag); n.frueher = n.frueher.slice(-_MESSWERT_FRUEHER_MAX); ersetzen.set(i, n); return; }");
  await mitVollerSpur(V, 50);
  V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  assert.equal(V.messwerteListe()[0].frueher[0].wert, 1001, 'der älteste Stand ist weg — die Probe oben fiele');
});

test('[Messwerte·Spur·Gespeichert] eine gespeicherte Spur, die keine Liste ist, verschwindet bei einem neuen Import nicht', async () => {
  const V = await leeresDepot(ladeKern().V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  const d = V.getData(); d.messwerte[0].frueher = { unlesbar: true }; V.setData(d);
  const vorher = JSON.stringify(V.messwerteListe());
  const r = V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  assert.deepEqual([r.neu, r.ersetzt, r.schonDa, r.abgewiesen.length], [0, 0, 1, 0]);
  assert.equal(JSON.stringify(V.messwerteListe()), vorher, 'Eintrag und Spur bleiben, wie sie gespeichert sind');
});

test('[Messwerte·Spur·Gespeichert·Rot-Beweis] ein Kern ohne diese Prüfung ersetzt und verliert die gespeicherte Spur', async () => {
  const V = kernMit("  if (alt.frueher != null && !Array.isArray(alt.frueher)) return false;", "");
  await leeresDepot(V);
  V.messwerteAufnehmen([tag(50, 2100, ausDatei(SHA_A))]);
  const d = V.getData(); d.messwerte[0].frueher = { unlesbar: true }; V.setData(d);
  V.messwerteAufnehmen([tag(288, 8412, ausDatei(SHA_B))]);
  assert.ok(Array.isArray(V.messwerteListe()[0].frueher), 'die gespeicherte Spur ist überschrieben — die Probe oben fiele');
});

// Der Schlüssel vor dem Fix, wie er im App-Weg wirkte: die Datei trug dort keinen SHA-256, der Schlüssel war Code, Art und Zeitraum.
const ALTER_SCHLUESSEL = ["function _messwertSchluessel(e) {\n  const h = e.herkunft || {};\n",
  "function _messwertSchluessel(e) {\n  const h = e.herkunft || {};\n  return [e.code.system, e.code.code, e.art, e.beginn, e.ende, (h.datei && h.datei.sha256) || ''].join('|');\n"];
const nurName = (extra) => Object.assign({ datei: { name: 'export.zip' }, importiert: '2026-12-05T10:00:00Z' }, extra);
const appWeg = (V) => V.messwerteAufnehmen([
  tag(120, 8412, nurName({ geraet: 'Beispieluhr' })), tag(80, 3100, nurName({ app: 'Telefon' })),
  einzel('2026-01-01 07:00:00 +0100|Waage'), einzel('2026-01-01 07:00:05 +0100|Waage'),
].map((e) => (e.art === 'einzel' ? Object.assign({}, e, { herkunft: nurName({ app: 'Waage' }) }) : e)));

test('[Messwerte·App-Weg·Verlust] zwei Quellen am selben Tag und zwei gleiche Messungen zur selben Zeit bleiben je zwei', async () => {
  const V = await leeresDepot(ladeKern().V);
  const r = appWeg(V);
  assert.deepEqual([r.neu, r.schonDa, r.ersetzt], [4, 0, 0]);
  assert.deepEqual(V.messwerteListe().map((m) => m.wert), [8412, 3100, 71.3, 71.3]);
});

test('[Messwerte·App-Weg·Verlust·Rot-Beweis] mit dem Schlüssel vor dem Fix fallen sie je zu einem zusammen', async () => {
  const V = kernMit(ALTER_SCHLUESSEL[0], ALTER_SCHLUESSEL[1]);
  await leeresDepot(V);
  const r = appWeg(V);
  assert.deepEqual([r.neu, r.schonDa], [2, 2], 'die zweite Quelle und die zweite Messung gingen verloren — die Probe oben fiele');
});
