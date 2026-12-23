'use strict';
/* Die Seiten zum Ablegen und Zurücknehmen (share/index.html, share/zuruecknehmen.html) tragen weder Texte noch Marke noch
   Gestaltung im Code (21.12.2026): Texte aus share/sprachen/, Marke aus share/marke.json (gebacken aus dem Marken-Modul), Betrieb
   aus share/betrieb.json, Gestaltung aus dem Bereich TEILEN-ERSCHEINUNG. Gehalten wird:
   1. Jede Sprache trägt jeden Schlüssel der Standardsprache; Verzeichnis und Dateien sind gleich.
   2. Jeder Schlüssel, den die Seiten und Skripte nennen, steht im Modul.
   3. Eine neue Sprache entsteht allein durch eine neue Datei in sprachen/ und einen Eintrag im Verzeichnis: der Lader setzt ihre
      Texte, mit Marke und Betrieb, ohne Änderung an Seite oder Skript.
   4. Die Seiten und Skripte tragen keinen Treffer der Kern-Inventur. Rot-Beweis: eine Farbe als Wert im Stilblatt und ein Satz
      im Skript werden gezählt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const K = require('../tools/kern-inventur.js');

const SHARE = path.join(__dirname, '..', 'share');
const lesen = (p) => fs.readFileSync(path.join(SHARE, p), 'utf8');
const json = (p) => JSON.parse(lesen(p));
const SEITEN = Object.freeze({ ablegen: ['index.html', 'upload.js'], zuruecknehmen: ['zuruecknehmen.html', 'zuruecknehmen.js'] });

function schluessel(o, vor = '') {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? schluessel(v, vor + k + '.') : [vor + k]));
}

test('[Share·Module] jede Sprache trägt jeden Schlüssel der Standardsprache, Verzeichnis und Dateien sind gleich', () => {
  const vz = json('sprachen/verzeichnis.json');
  const dateien = fs.readdirSync(path.join(SHARE, 'sprachen')).filter((d) => d !== 'verzeichnis.json').map((d) => d.replace(/\.json$/, ''));
  assert.deepEqual(dateien.sort(), [...vz.sprachen].sort());
  assert.ok(vz.sprachen.includes(vz.standard));
  const soll = schluessel(json('sprachen/' + vz.standard + '.json')).sort();
  for (const s of vz.sprachen) assert.deepEqual(schluessel(json('sprachen/' + s + '.json')).sort(), soll, s);
});

test('[Share·Module] jeder Schlüssel aus Seite und Skript steht im Sprachmodul', () => {
  const de = json('sprachen/de.json');
  for (const [seite, [html, js]] of Object.entries(SEITEN)) {
    const da = new Set([...schluessel(de[seite]), ...schluessel(de.gemeinsam)]);
    const genannt = [...lesen(html).matchAll(/data-t="([^"]+)"/g)].map((m) => m[1])
      .concat([...lesen(js).matchAll(/\bt\('([a-z.-]+)'\)/g)].map((m) => m[1]))
      .concat([...lesen(js).matchAll(/setAttribute\('data-t', [^)]*\)/g)].flatMap((m) => [...m[0].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]).filter((x) => x !== 'data-t')));
    for (const k of genannt) assert.ok(da.has(k), seite + ': ' + k + ' fehlt im Sprachmodul');
  }
});

/* Eine kleine Seite für den Lader: Elemente mit data-t und data-adresse aus dem Markup, dazu die Sprachwahl. */
function seiteBauen(html) {
  const elemente = [...html.matchAll(/<(\w+)\b([^>]*)>/g)].filter((m) => /data-(t|adresse)=/.test(m[2])).map((m) => {
    const attr = Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    return { tag: m[1], attr, textContent: '', href: '', getAttribute: (n) => attr[n] ?? null, setAttribute: (n, v) => { attr[n] = v; } };
  });
  const wahl = { kinder: [], attr: {}, appendChild(k) { this.kinder.push(k); }, setAttribute(n, v) { this.attr[n] = v; }, querySelectorAll: () => wahl.kinder };
  const document = {
    title: '', documentElement: { lang: '' },
    getElementById: (id) => (id === 'sprachwahl' ? wahl : null),
    createElement: () => {
      const a = {};
      return { attr: a, setAttribute: (n, v) => { a[n] = v; }, getAttribute: (n) => a[n], addEventListener: (e, f) => { a['on' + e] = f; }, textContent: '' };
    },
    querySelectorAll: (sel) => elemente.filter((e) => e.attr[sel.slice(1, -1)] !== undefined),
  };
  return { document, elemente, wahl };
}

async function laden(seite, dateien, sprachen) {
  const { document, elemente, wahl } = seiteBauen(lesen(SEITEN[seite][0]));
  const fetch = async (pfad) => (pfad in dateien ? { ok: true, json: async () => dateien[pfad] } : { ok: false, status: 404 });
  const kontext = { window: {}, document, fetch, URL, navigator: { languages: sprachen, language: sprachen[0] } };
  vm.runInNewContext(lesen('sprache.js'), kontext);
  const api = await kontext.window.shareTexte.laden(seite);
  return { api, document, elemente, wahl };
}

const MODULE = () => ({
  'sprachen/verzeichnis.json': json('sprachen/verzeichnis.json'),
  'sprachen/de.json': json('sprachen/de.json'),
  'sprachen/en.json': json('sprachen/en.json'),
  'marke.json': json('marke.json'),
  'betrieb.json': json('betrieb.json'),
});

test('[Share·Module] die Seite bekommt ihre Texte, Marke und Betrieb aus den Modulen', async () => {
  const { document, elemente } = await laden('ablegen', MODULE(), ['de-DE']);
  const marke = json('marke.json'); const betrieb = json('betrieb.json');
  assert.equal(document.documentElement.lang, 'de');
  assert.ok(document.title.startsWith(marke.name));
  const einwilligung = elemente.find((e) => e.attr['data-t'] === 'einwilligung').textContent;
  assert.ok(einwilligung.includes(betrieb.betreiberin) && einwilligung.includes(new URL(marke.adressen.shlAblage).host) && einwilligung.includes(betrieb.kontakt));
  assert.doesNotMatch(einwilligung, /\{[a-zA-Z]+\}/, 'kein Platzhalter bleibt stehen');
  assert.equal(elemente.find((e) => e.attr['data-adresse'] === 'impressum').href, betrieb.adressen.impressum);
});

test('[Share·Module] eine neue Sprache entsteht allein durch ein Modul, eine andere Marke allein durch marke.json', async () => {
  const m = MODULE();
  const xx = JSON.parse(JSON.stringify(m['sprachen/de.json']).replace(/"([^"\\]|\\.)*"(?=\s*[,}\]])/g, (s) => (s.includes('{') || s === '"de"' ? s : '"xx ' + s.slice(1))));
  xx.sprache = 'xx'; xx.gemeinsam.eigenname = 'Xxisch';
  m['sprachen/xx.json'] = xx;
  m['sprachen/verzeichnis.json'] = { standard: 'de', sprachen: ['de', 'en', 'xx'] };
  m['marke.json'] = { name: 'Stadtbank Depot', adressen: { shlAblage: 'https://ablage.stadtbank.example/', shlZuruecknehmen: 'https://ablage.stadtbank.example/zuruecknehmen.html' } };
  const { document, elemente, wahl } = await laden('ablegen', m, ['xx']);
  assert.equal(document.documentElement.lang, 'xx');
  assert.ok(elemente.find((e) => e.attr['data-t'] === 'titel').textContent.startsWith('xx '));
  assert.ok(document.title.includes('Stadtbank Depot'));
  assert.ok(elemente.find((e) => e.attr['data-t'] === 'einwilligung').textContent.includes('ablage.stadtbank.example'));
  assert.deepEqual(wahl.kinder.map((k) => k.textContent), ['Deutsch', 'English', 'Xxisch']);
});

test('[Share·Module] Seiten, Skripte und Stilblatt tragen keinen Treffer der Kern-Inventur; Rot-Beweis: Farbe und Satz werden gezählt', () => {
  const summe = (r) => Object.values(r.zaehlung).reduce((a, g) => a + Object.values(g).reduce((x, y) => x + y, 0), 0);
  for (const f of ['index.html', 'zuruecknehmen.html', 'upload.js', 'zuruecknehmen.js', 'sprache.js', 'style.css']) {
    const art = f.endsWith('.html') ? 'html' : f.endsWith('.css') ? 'css' : 'js';
    assert.deepEqual(K.messenText(lesen(f), art).funde, [], f);
  }
  assert.ok(summe(K.messenText(lesen('style.css') + '\nbody { color: #222; }\n', 'css')) > 0, 'eine Farbe als Wert');
  assert.ok(summe(K.messenText(lesen('upload.js') + "\nfehlerText.textContent = 'Die Datei ist zu groß.';\n", 'js')) > 0, 'ein Satz im Skript');
});

test('[Share·Betrieb] betrieb.json wird an der eigenen Kennung erkannt; ohne sie setzt der Lader nichts (Rot-Beweis)', async () => {
  assert.equal(json('betrieb.json').modulTyp, 'ablageBetrieb');
  for (const falsch of [{}, Object.assign({}, json('betrieb.json'), { modulTyp: 'branding' }), Object.assign({}, json('betrieb.json'), { moduleVersion: 2 })]) {
    const m = MODULE(); m['betrieb.json'] = falsch;
    await assert.rejects(laden('ablegen', m, ['de']), /kein-betriebsmodul/);
  }
});

/* Grenze (21.12.2026): betrieb.json gilt nur für die Seiten zum Ablegen und Zurücknehmen. Der Datenschutz-Link der App ist
   Herkunftsort (tools/herkunftsort-register.json, Gruppe unersetzbar) und bleibt davon unberührt: keine Datei des Kerns liest das
   Betriebs-Modul, und DATENSCHUTZ_LINK bleibt unersetzbar. */
test('[Share·Betrieb·Grenze] der Kern liest betrieb.json nicht; DATENSCHUTZ_LINK der App bleibt unersetzbar', () => {
  const wurzel = path.join(__dirname, '..');
  for (const datei of Object.values(K.DATEI_ZU)) {
    const p = path.join(wurzel, datei);
    if (!fs.existsSync(p)) continue;
    const t = fs.readFileSync(p, 'utf8');
    assert.ok(!t.includes('betrieb.json') && !t.includes('ablageBetrieb'), datei + ' liest das Betriebs-Modul der Ablage');
  }
  const register = JSON.parse(fs.readFileSync(path.join(wurzel, 'tools', 'herkunftsort-register.json'), 'utf8'));
  assert.ok(register.gruppen.unersetzbar.includes('DATENSCHUTZ_LINK'));
});
