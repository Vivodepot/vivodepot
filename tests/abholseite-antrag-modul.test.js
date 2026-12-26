'use strict';
/* ════════════════════════════════════════════════════════════════════════
   abholseite-antrag-modul.test.js — der QR der Antragsdatei führt auf der Abholseite nicht ins Leere
   (Befund QR-ANTRAG-FUEHRT-INS-LEERE, HOCH, 30.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Das Studio schreibt in den QR der Antragsdatei einen Link auf share/anfrage.html mit `#antrag=` und dem Kopf (Antragsnummer,
   Art der Einreichung, sha256 über die Bytes der Datei). Die Seite las nur `#anfrage=` und `#vorlage=` und zeigte „kein Inhalt“.
   Gehalten wird:
   1. Der Link, den das Studio wirklich baut (modulAntragAusgeben → abholQr), zeigt auf der Seite Nummer, Art und Abdruck.
   2. `#modul=` mit demselben Kopf (Kennung, Modultyp, Abdruck) wird ebenso gelesen.
   3. Eine gewählte Datei wird auf dem Gerät gegen den Abdruck verglichen, ohne Netz: gleiche Bytes passen, andere nicht.
   4. Kaputter Kopf gibt eine Meldung; fremde Werte gehen nur als Text in die Seite.
   Rot-Beweis: mit dem alten Lesen des Fragments (nur anfrage und vorlage) bleibt die Seite leer. Die Angaben sind erfunden. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');

const WURZEL = path.join(__dirname, '..');
const { fertigerOrdner } = require('../tools/lib/seiten-fertigen.js');
const A = require(path.join(fertigerOrdner(), 'anfrage.js'));

const PW = 'probe-passwort-abholseite-antrag';   // frei erfunden, nur hier
const MODUL = { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', bereiche: { probe: { id: 'probe', label: 'Probe', sektionen: [] } } };

/* Der QR-Link genau so, wie das Studio ihn für die Antragsdatei baut. */
async function studioAntragLink() {
  const g = ladeGenerator();
  const html = mitBibliothekenLesen(GEN_PATH);
  const a = html.indexOf('<script id="qrcode_VivodepotInline">');
  vm.runInContext(html.slice(html.indexOf('>', a) + 1, html.indexOf('</script>', a)), g.sandbox);
  vm.runInContext('ABHOLSEITE_LIVE = true', g.sandbox);
  const V = g.V;
  const state = { anbieter: V.baueAnbieter({ anbieterName: 'Stadtwerke Musterstadt', rechtsform: 'GmbH', strasse: 'Am Markt 1', plz: '12345',
    ort: 'Musterstadt', land: 'Deutschland', kontaktName: 'Erika Beispiel', kontaktEmail: 'register@beispiel-einrichtung.example' }) };
  state.publicKeyJwk = (await V.SCHLUESSEL_TRESOR.erzeugen({ passwort: PW })).publicJwk;
  const hinaus = [];
  g.sandbox.blobDownload = (name, inhalt, typ) => { hinaus.push({ name, inhalt, typ }); };
  const arbeit = async (k) => ({ format: 'probe', modul: MODUL, modulSignaturJws: await V._signJWS(MODUL, k, {}) });
  const qrs = [];
  const echtQr = g.sandbox.abholQr;
  g.sandbox.abholQr = async (...x) => { const r = await echtQr(...x); qrs.push(r); return r; };
  const ergBox = { className: '', appendChild(k) { return k; } };
  const klick = { isTrusted: true, currentTarget: { id: 'bm-erzeugen' }, timeStamp: performance.now() };
  await g.sandbox.modulAntragAusgeben(klick, ergBox, state, arbeit, 'bereich-probe.json');
  const datei = hinaus.find((h) => h.name === 'Antrag-bereich-probe.json');
  assert.ok(datei && qrs.length === 1, 'Vorbedingung: das Studio gibt Datei und QR aus');
  return { link: qrs[0].link, datei: JSON.parse(datei.inhalt), bytes: Buffer.from(datei.inhalt, 'utf8') };
}

/* ── die Seite in einer kleinen Nachbildung des Dokuments ── */
function nachbau() {
  const html = fs.readFileSync(path.join(fertigerOrdner(), 'anfrage.html'), 'utf8');
  const elemente = {};
  const mk = (id) => ({
    id, hidden: false, textContent: '', children: [], attrs: {}, ereignisse: {}, files: null, value: '',
    get firstChild() { return this.children[0] || null; }, removeChild(c) { this.children.splice(this.children.indexOf(c), 1); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    addEventListener(n, f) { this.ereignisse[n] = f; },
  });
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) elemente[m[1]] = mk(m[1]);
  const dataT = [];
  for (const m of html.matchAll(/<[a-z0-9]+\b[^>]*\bdata-t="([^"]+)"[^>]*>/g)) {
    const id = (m[0].match(/\sid="([^"]+)"/) || [])[1];
    const el = id ? elemente[id] : mk(null);
    el.attrs['data-t'] = m[1];
    dataT.push(el);
  }
  const doc = {
    documentElement: { lang: 'de' }, getElementById: (id) => elemente[id], querySelectorAll: () => dataT, createElement: () => mk(null),
    body: { appendChild() {}, removeChild() {} },
    defaultView: { Blob: class { constructor(t, o) { this.teile = t; this.type = o.type; } } },
  };
  return { doc, elemente };
}
const sichtbareKaesten = (el) => ['leer', 'anfrage', 'vorlage', 'vorlage-kennung', 'pruefung', 'fehler'].filter((k) => el[k] && el[k].hidden === false);
const ort = (hash) => ({ hash, search: '', replace() { throw new Error('keine Weiterleitung erwartet'); } });
const datei = (bytes) => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });

async function seite(link) {
  const { doc, elemente } = nachbau();
  await A.seiteStarten(doc, ort(link.slice(link.indexOf('#'))), { language: 'de-DE' }, null);
  return elemente;
}
async function dateiWaehlen(el, bytes) {
  el['pruefung-datei'].files = [datei(bytes)];
  await el['pruefung-datei'].ereignisse.change();
}

test('[Abholseite·Antrag] der QR-Link des Studios zeigt Nummer, Art und Abdruck der Antragsdatei', async () => {
  const { link, datei: antrag, bytes } = await studioAntragLink();
  assert.ok(link.startsWith('https://share.vivodepot.de/anfrage.html#antrag='), link.slice(0, 60));
  const el = await seite(link);
  assert.deepEqual(sichtbareKaesten(el), ['pruefung'], 'nicht „kein Inhalt“');
  assert.equal(el['pruefung-nummer'].textContent, antrag.antragId);
  assert.equal(el['pruefung-art'].textContent, 'bereich');
  assert.equal(el['pruefung-abdruck'].textContent, createHash('sha256').update(bytes).digest('hex'));
});

test('[Abholseite·Antrag] die gewählte Datei wird auf dem Gerät gegen den Abdruck verglichen', async () => {
  const { link, bytes } = await studioAntragLink();
  const el = await seite(link);
  await dateiWaehlen(el, bytes);
  assert.equal(el['pruefung-ergebnis'].attrs['data-ergebnis'], 'passt');
  assert.ok(el['pruefung-ergebnis'].textContent.length > 10);
  const anders = Buffer.concat([bytes, Buffer.from(' ')]);
  await dateiWaehlen(el, anders);
  assert.equal(el['pruefung-ergebnis'].attrs['data-ergebnis'], 'passt-nicht');
});

test('[Abholseite·Modul] #modul= mit Kennung, Modultyp und Abdruck wird ebenso gelesen', async () => {
  const bytes = Buffer.from(JSON.stringify(MODUL));
  const kopf = { id: 'probe/bereich-probe', modulTyp: 'bereich', sha256: createHash('sha256').update(bytes).digest('hex') };
  const el = await seite('https://share.vivodepot.de/anfrage.html#modul=' + Buffer.from(JSON.stringify(kopf)).toString('base64url'));
  assert.deepEqual(sichtbareKaesten(el), ['pruefung']);
  assert.equal(el['pruefung-nummer'].textContent, 'probe/bereich-probe');
  assert.equal(el['pruefung-art'].textContent, 'bereich');
  assert.equal(el['pruefung-abdruck'].textContent, kopf.sha256);
  await dateiWaehlen(el, bytes);
  assert.equal(el['pruefung-ergebnis'].attrs['data-ergebnis'], 'passt');
});

test('[Abholseite·Antrag] kaputter Kopf gibt eine Meldung; fremde Werte nur als Text', async () => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  for (const kaputt of ['', '!!!', b([1]), b({ antragId: 'a' }), b({ antragId: 'a', sha256: 'x'.repeat(64) }), b({ antragId: 'a'.repeat(200), sha256: 'a'.repeat(64) })]) {
    const el = await seite('https://share.vivodepot.de/anfrage.html#antrag=' + kaputt);
    assert.deepEqual(sichtbareKaesten(el), ['fehler'], JSON.stringify(kaputt.slice(0, 20)));
  }
  const el = await seite('https://share.vivodepot.de/anfrage.html#antrag=' + b({ antragId: '<img src=x>', einreichungsArt: '<b>x</b>', sha256: 'a'.repeat(64) }));
  assert.equal(el['pruefung-nummer'].textContent, '<img src=x>');
  const js = fs.readFileSync(path.join(fertigerOrdner(), 'anfrage.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\b(fetch|XMLHttpRequest|innerHTML|outerHTML|insertAdjacentHTML)\b/.test(js), 'kein Netz, keine HTML-Senke');
});

test('[Abholseite·Antrag·Rot-Beweis] mit dem alten Lesen (nur anfrage und vorlage) bliebe die Seite leer', async () => {
  const { link } = await studioAntragLink();
  const alt = (hash) => {
    for (const teil of String(hash).replace(/^#/, '').split('&')) {
      const i = teil.indexOf('=');
      const art = i < 0 ? '' : teil.slice(0, i);
      if (art === 'anfrage' || art === 'vorlage') return { art, wert: teil.slice(i + 1) };
    }
    return { art: null, wert: '' };
  };
  assert.equal(alt(link.slice(link.indexOf('#'))).art, null, 'der alte Stand fand im Studio-Link nichts');
  assert.equal(A.fragmentLesen(link.slice(link.indexOf('#'))).art, 'antrag', 'der neue Stand liest ihn');
});
