'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-465 Nachtrag (W6b, 05.11.2026) — „Was diese Datei enthält“: die Herkunft jedes geschriebenen Werts
   ────────────────────────────────────────────────────────────────────────
   Zusicherungen:
     · Fragt der Aufrufer mit `_herkunft: []`, schreibt der Kanal je geschriebenem Ziel genau eine Zeile
       { ziel, name, art, quelle, wert }. art ist depot | abgeleitet | antrag | fest | anhang | vertreter.
     · Die Zeile entsteht dort, wo der Wert in die Datei geht: ein Feld, das der Filter zurückhält, ergibt keine Zeile.
     · Ohne Nachfrage ändert sich nichts: dieselbe Datei, kein Seitenergebnis.
   Rot vor dem Bau: der Kanal kennt `_herkunft` nicht, die Liste bleibt leer (jede Zusicherung fällt).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const MODUL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-herkunft', richtung: 'export', schreiber: 'xml@1',
  sektor: 'identity', label: 'Probe Herkunft', quelle: 'antrag',
  zuordnung: [
    { fest: '3', ziel: 'G0.F0' },
    { feld: 'familyName', ziel: 'G1.F1' },
    { abgeleitet: { regel: 'nichtLeer', feld: 'email' }, ziel: 'G1.F2' },
    { bereich: 'health', feld: 'bloodType', ziel: 'G1.F3' },
    { antrag: { id: 'umzug', frage: 'Ist ein Umzug geplant?', typ: 'janein', pflicht: true }, ziel: 'G2.F4' },
  ],
});
const ANTWORTEN = Object.freeze({ umzug: false });

async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  V.sektorFeldSetzen('identity', 'email', 'a@example.org');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  return V;
}
function bauen(kanal, extra) {
  const o = Object.assign({ antrag: ANTWORTEN, _antragGruende: [], _unabgebildet: [] }, extra || {});
  return { xml: kanal.baue(o), herkunft: o._herkunft };
}
// Die Blätter der Datei (Elemente F<n> ohne Kinder) gegen die Zeilen: jedes Blatt genau eine Zeile, keine Zeile ohne Blatt.
function blaetter(xml) { return [...xml.matchAll(/<(F\d+)>[^<]*<\/\1>/g)].map((m) => m[1]).sort(); }
function luecken(xml, zeilen) {
  const ziele = zeilen.map((z) => z.ziel.split('.').pop()).sort();
  const b = blaetter(xml);
  return { ohneZeile: b.filter((x) => !ziele.includes(x)), ohneBlatt: ziele.filter((x) => !b.includes(x)),
    doppelt: ziele.filter((x, i) => ziele.indexOf(x) !== i) };
}

test('[W6b] je geschriebenem Ziel genau eine Zeile mit der richtigen Herkunft', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(MODUL);
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  const { xml, herkunft } = bauen(kanal, { sensibel: true, _herkunft: [] });
  assert.ok(Array.isArray(herkunft) && herkunft.length, 'der Kanal füllt _herkunft');
  assert.deepEqual(luecken(xml, herkunft), { ohneZeile: [], ohneBlatt: [], doppelt: [] });
  const je = Object.fromEntries(herkunft.map((z) => [z.ziel, z]));
  assert.equal(je['G0.F0'].art, 'fest');
  assert.equal(je['G0.F0'].wert, '3');
  assert.equal(je['G1.F1'].art, 'depot');
  assert.equal(je['G1.F1'].quelle, 'identity.familyName');
  assert.equal(je['G1.F1'].wert, 'Muster');
  assert.equal(je['G1.F2'].art, 'abgeleitet');
  assert.equal(je['G1.F2'].quelle, 'identity.email');
  assert.equal(je['G1.F3'].art, 'depot');
  assert.equal(je['G1.F3'].quelle, 'health.bloodType');
  assert.equal(je['G2.F4'].art, 'antrag');
  assert.equal(je['G2.F4'].quelle, 'umzug');
  for (const z of herkunft) assert.ok(typeof z.name === 'string' && z.name.length, 'jede Zeile hat einen Namen: ' + z.ziel);
});

test('[W6b] ein Feld, das der Filter zurückhält, ergibt keine Zeile', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(MODUL);
  const { xml, herkunft } = bauen(kanal, { sensibel: false, _herkunft: [] });
  assert.equal(blaetter(xml).includes('F3'), false, 'das sensible Feld steht nicht in der Datei');
  assert.equal(herkunft.some((z) => z.ziel === 'G1.F3'), false, 'und hat keine Zeile');
  assert.deepEqual(luecken(xml, herkunft), { ohneZeile: [], ohneBlatt: [], doppelt: [] });
});

test('[W6b] ohne Nachfrage dieselbe Datei und kein Seitenergebnis', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(MODUL);
  const mit = bauen(kanal, { sensibel: true, _herkunft: [] });
  const ohne = bauen(kanal, { sensibel: true });
  assert.equal(ohne.xml, mit.xml);
  assert.equal(ohne.herkunft, undefined);
});

test('[W6b·Rot-Beweis] ein Ziel ohne Zeile oder eine Zeile ohne Ziel fällt auf', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(MODUL);
  const { xml, herkunft } = bauen(kanal, { sensibel: true, _herkunft: [] });
  // Ein Zweig, der an der Zeile vorbei schreibt: in der Datei steht ein Ziel, das keine Zeile hat.
  assert.deepEqual(luecken(xml, herkunft.filter((z) => z.ziel !== 'G1.F1')).ohneZeile, ['F1']);
  // Eine Zeile für etwas, das nicht in die Datei ging.
  assert.deepEqual(luecken(xml, [...herkunft, { ziel: 'G9.F9' }]).ohneBlatt, ['F9']);
});

/* Ein kleines Dokument für die Probe: Elemente mit Kindern, Attributen und Text; `html()` gibt die Form so aus, wie der Browser sie
   zeigen würde (Text maskiert). So prüft die Probe den Bau aus Elementen ohne Browser. Die echte Darstellung prüft
   tests/e2e/format-inhalt-ansicht.spec.js. */
function probeDokument() {
  const maske = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const knoten = (tag) => ({
    tag, kinder: [], attr: {}, className: '', _html: null, type: '', onclick: null,
    setAttribute(k, v) { this.attr[k] = String(v); }, getAttribute(k) { return this.attr[k]; },
    appendChild(k) { this.kinder.push(k); return k; },
    // wie im Browser: textContent ersetzt die Kinder durch einen Textknoten; spätere Kinder kommen dahinter
    set textContent(t) { this.kinder = [{ textContent: String(t), html: () => maske(t) }]; }, get textContent() { return this.kinder.map((k) => k.textContent).join(''); },
    set innerHTML(h) { this._html = String(h); this.kinder = []; }, get innerHTML() { return this._html; },
    html() {
      const a = (this.className ? ' class="' + this.className + '"' : '') + Object.entries(this.attr).map(([k, v]) => ' ' + k + '="' + maske(v).replace(/"/g, '&quot;') + '"').join('');
      const innen = this._html !== null ? this._html : this.kinder.map((k) => k.html()).join('');
      return '<' + this.tag + a + '>' + innen + '</' + this.tag + '>';
    },
    alle(pred, aus = []) { if (pred(this)) aus.push(this); for (const k of this.kinder) if (k.alle) k.alle(pred, aus); return aus; },
  });
  return {
    createElement: knoten,
    createTextNode: (t) => ({ textContent: String(t), html: () => maske(t) }),
  };
}

test('[W6b·Ansicht] zugeklappt mit Zahl je Herkunft; Depot-Zeile führt zum Feld, Warnzeichen nur am beanstandeten Wert', async () => {
  const V = await depot();
  const { herkunft } = bauen(V.formatModulZuExportKanal(MODUL), { _herkunft: [] });
  const wurzel = V._formatInhaltKnoten(herkunft, [{ ziel: 'G1.F1', name: 'Familienname', grund: 'muster' }], probeDokument());
  const html = wurzel.html();
  assert.match(html, /^<details class="format-inhalt"><summary>/, 'zugeklappt (kein open)');
  const kopf = html.slice(0, html.indexOf('</summary>'));
  for (const art of ['depot', 'antrag', 'abgeleitet', 'fest']) {
    const n = herkunft.filter((z) => z.art === art).length;
    assert.ok(n > 0, art);
    assert.match(kopf, new RegExp('data-herkunft="' + art + '">' + n + ' '), 'Zahl je Herkunft: ' + art);
  }
  const li = (ziel) => (html.match(new RegExp('<li data-ziel="' + ziel.replace('.', '\\.') + '">.*?</li>')) || [''])[0];
  assert.match(li('G1.F1'), /format-inhalt-sprung" type|format-inhalt-sprung" data-sektor="identity" data-feld="familyName"/);
  const knopf = wurzel.alle((k) => k.className === 'btn-text format-inhalt-sprung')[0];
  assert.equal(typeof knopf.onclick, 'function', 'die Depot-Zeile führt zum Feld');
  assert.match(li('G1.F1'), /role="img" aria-label=/, 'Warnzeichen am beanstandeten Wert');
  assert.equal((html.match(/role="img"/g) || []).length, 1, 'genau ein Warnzeichen');
  assert.doesNotMatch(li('G2.F4'), /format-inhalt-sprung/, 'eine Antwort ist kein Feld im Depot');
  assert.doesNotMatch(html, /<p\b/, 'kein Erklärsatz');
  assert.equal(V._formatInhaltKnoten([], [], probeDokument()), null, 'ohne Zeilen keine Ansicht');
});

test('[W6b·Ansicht·Text] Name, Wert und Herkunft aus der Datei bleiben Text, auch mit Tags', async () => {
  const V = await depot();
  const zeilen = [{ ziel: 'G1.F1', name: '<b>Name</b>', art: 'depot', quelle: 'identity.familyName', wert: '<img src=x onerror=1>' },
    { ziel: 'G1.F2', name: 'Frage', art: '<i>art</i>', quelle: 'x', wert: ['<u>a</u>', 'b'] }];
  const wurzel = V._formatInhaltKnoten(zeilen, [], probeDokument());
  const html = wurzel.html();
  assert.match(html, /&lt;b&gt;Name&lt;\/b&gt;/);
  assert.match(html, /&lt;img src=x onerror=1&gt;/);
  assert.doesNotMatch(html, /<b>|<img|<i>|<u>/, 'kein Tag aus einem Wert');
  assert.equal(wurzel.alle((k) => k._html !== null).every((k) => /^<svg\b/.test(k._html)), true, 'innerHTML nur mit einem Zeichen');
});

/* Die zwei HTML-Senken der Ansicht tragen nur feste Zeichen (Wort 08.11.2026): jedes `.innerHTML =` in _formatHerkunftChip und
   _formatInhaltKnoten hat als Argument `svgIcon(ICONS.<name>, '<Maß>')`. Rot-Beweis: ein Wert aus der Zeile in der Senke ist rot. */
function senkenFehler(quelle) {
  const fehler = [];
  for (const name of ['_formatHerkunftChip', '_formatInhaltKnoten']) {
    const a = quelle.indexOf('function ' + name + '(');
    if (a < 0) { fehler.push(name + ' fehlt'); continue; }
    const e = quelle.indexOf('\nfunction ', a + 1);
    for (const m of quelle.slice(a, e < 0 ? undefined : e).matchAll(/\.innerHTML\s*=\s*([^;\n]*)/g)) {
      if (!/^svgIcon\(ICONS\.[A-Za-z]+, 'icon[A-Za-z]+'\)$/.test(m[1].trim())) fehler.push(name + ': ' + m[1].trim());
    }
  }
  return fehler;
}
test('[W6b·Senken] die HTML-Senken der Ansicht setzen nur svgIcon(ICONS.…); Rot-Beweis mit einem Nutzerwert', () => {
  const quelle = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.deepEqual(senkenFehler(quelle), []);
  assert.equal((quelle.slice(quelle.indexOf('function _formatHerkunftChip('), quelle.indexOf('function _formatInhaltEinsetzen(')).match(/\.innerHTML\s*=/g) || []).length, 2, 'genau zwei Senken');
  const rot1 = quelle.replace("warn.innerHTML = svgIcon(ICONS.alertTriangle, 'iconNote')", 'warn.innerHTML = String(z.name)');
  assert.deepEqual(senkenFehler(rot1), ['_formatInhaltKnoten: String(z.name)']);
  const rot2 = quelle.replace("zeichen.innerHTML = svgIcon(ICONS.users, 'iconNote')", "zeichen.innerHTML = svgIcon(art, 'iconNote')");
  assert.deepEqual(senkenFehler(rot2), ["_formatHerkunftChip: svgIcon(art, 'iconNote')"]);
});
