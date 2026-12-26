'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════
   Neue Sprache übersetzen — die Übersetzungsmaske der Sprachmodul-Kachel (07.12.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────
   Was diese Datei hält:
   (1) die Quelle ist ein Textsatz-Modul; die Zielsprache ist ein BCP-47-Kürzel, nicht die eingebaute und nicht die der Quelle;
   (2) eine Kennung außerhalb der Quelle wird abgewiesen, beim Setzen, beim Laden eines Zwischenstands und beim Einlesen von XLIFF;
   (3) Platzhalter, die gegenüber der Quelle fehlen oder fremd sind, werden gemeldet;
   (4) XLIFF 2.1 hin und zurück ist verlustfrei, auch mit Kennungen, die `/` und `+` tragen, und mit Sonderzeichen im Text;
   (5) das ausgegebene Modul besteht die Prüfung der Kachel und trägt nur übersetzte Kennungen der Quelle;
   (6) die Maske steht in der Kachel, ihre Texte stehen in beiden Studio-Textsätzen.
   Die Quelle der echten Proben ist das veröffentlichte englische Modul des Produkts, gelesen über den Weg der Anwendung (eine Datei).
   ROT-BEWEIS: die gepflanzten Fälle in (2) und (3) und der Fall „Platzhalter fehlt“ in (5).
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { texteJeSprache } = require('./studio-lesefassung.js');

const REPO = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const gen = () => ladeGenerator().V;
const j = (x) => JSON.parse(JSON.stringify(x));
const quelle = (texte, extra) => Object.assign({ modulTyp: 'textsatz', sprache: 'en', moduleVersion: 1, texte }, extra || {});
const KLEIN = quelle({ 'strings:a.text': 'Hello {name}', 'strings:b.text': 'Two', 'betrieb:x/y+z.text': 'A & B <ok>' });

/* ── (1) Quelle und Ziel ──────────────────────────────────────────────────────────────────── */

test('[Übersetzen·Start] eine Textsatz-Quelle und ein Kürzel ergeben einen leeren Stand mit allen Kennungen der Quelle', () => {
  const V = gen();
  const r = V.uebersetzungStart(KLEIN, 'ka');
  assert.equal(r.gueltig, true);
  assert.equal(r.stand.ziel, 'ka');
  assert.equal(r.stand.quelleSprache, 'en');
  assert.deepEqual(j(V.uebersetzungFortschritt(r.stand)), { fertig: 0, gesamt: 3 });
});

test('[Übersetzen·Start·Rot-Beweis] keine Quelle, kein Kürzel, die eingebaute Sprache und die Sprache der Quelle werden abgelehnt', () => {
  const V = gen();
  assert.equal(V.uebersetzungStart(null, 'ka').grund, 'quelle');
  assert.equal(V.uebersetzungStart({ modulTyp: 'wizard', sprache: 'en', texte: {} }, 'ka').grund, 'quelle');
  assert.equal(V.uebersetzungStart(quelle({ 'strings:a.text': ' ' }), 'ka').grund, 'quelle');
  assert.equal(V.uebersetzungStart(KLEIN, '').grund, 'ziel');
  assert.equal(V.uebersetzungStart(KLEIN, 'ka ge').grund, 'ziel');
  assert.equal(V.uebersetzungStart(KLEIN, 'de').grund, 'reserviert');
  assert.equal(V.uebersetzungStart(KLEIN, 'EN').grund, 'gleich');
  assert.equal(V.uebersetzungStart(KLEIN, 'pt-BR').gueltig, true);
});

/* ── (2) Kennungen nur aus der Quelle ─────────────────────────────────────────────────────── */

test('[Übersetzen·Kennung·Rot-Beweis] eine Kennung außerhalb der Quelle wird abgewiesen: beim Setzen, beim Laden und beim Einlesen von XLIFF', () => {
  const V = gen();
  const st = V.uebersetzungStart(KLEIN, 'ka').stand;
  assert.equal(V.uebersetzungSetzen(st, 'strings:fremd.text', 'x'), false);
  assert.equal(V.uebersetzungSetzen(st, 'strings:b.text', 'ორი'), true);
  const geladen = V.uebersetzungLaden(st, { texte: { 'strings:a.text': 'გამარჯობა {name}', 'strings:fremd.text': 'x' } });
  assert.deepEqual(j(geladen), { gueltig: true, uebernommen: 1, abgewiesen: ['strings:fremd.text'] });
  const xliff = V.uebersetzungsdateiAusStand(st).replace('name="strings:b.text"', 'name="strings:untergeschoben.text"');
  const x = V.standAusUebersetzungsdatei(V.uebersetzungStart(KLEIN, 'ka').stand, xliff);
  assert.deepEqual(j(x.abgewiesen), ['strings:untergeschoben.text']);
  assert.equal(x.uebernommen, 1);
  assert.deepEqual(Object.keys(V.uebersetzungModul(st).texte).sort(), ['strings:a.text', 'strings:b.text']);
});

test('[Übersetzen·Kennung] ein Leertext macht die Zeile wieder offen; „nur offene“, Suche und Seiten zu je 50 Zeilen', () => {
  const V = gen();
  const texte = {}; for (let i = 0; i < 120; i++) texte['strings:t' + i + '.text'] = 'Text ' + i;
  const st = V.uebersetzungStart(quelle(texte), 'ka').stand;
  V.uebersetzungSetzen(st, 'strings:t0.text', 'x');
  V.uebersetzungSetzen(st, 'strings:t0.text', '  ');
  assert.equal(V.uebersetzungFortschritt(st).fertig, 0);
  V.uebersetzungSetzen(st, 'strings:t1.text', 'x');
  const s3 = V.uebersetzungZeilen(st, { seite: 3 });
  assert.equal(V.UEBERSETZUNG_SEITE, 50);
  assert.deepEqual([s3.seite, s3.seiten, s3.zeilen.length, s3.treffer], [3, 3, 20, 120]);
  assert.equal(V.uebersetzungZeilen(st, { nurOffen: true }).treffer, 119);
  const such = V.uebersetzungZeilen(st, { suche: 'TEXT 11' });
  assert.deepEqual(j(such.zeilen.map((z) => z.kennung)), ['strings:t11.text', 'strings:t110.text', 'strings:t111.text', 'strings:t112.text',
    'strings:t113.text', 'strings:t114.text', 'strings:t115.text', 'strings:t116.text', 'strings:t117.text', 'strings:t118.text', 'strings:t119.text']);
  assert.equal(V.uebersetzungZeilen(st, { seite: 99 }).seite, 3, 'eine Seite über dem Ende wird die letzte');
});

/* ── (3) Platzhalter und Form ─────────────────────────────────────────────────────────────── */

test('[Übersetzen·Platzhalter·Rot-Beweis] ein fehlender oder fremder Platzhalter, eine unpaarige Klammer und neues Markup werden gemeldet', () => {
  const V = gen();
  const st = V.uebersetzungStart(KLEIN, 'ka').stand;
  V.uebersetzungSetzen(st, 'strings:a.text', 'გამარჯობა {nme} {');
  V.uebersetzungSetzen(st, 'strings:b.text', 'ორი <b>');
  V.uebersetzungSetzen(st, 'betrieb:x/y+z.text', 'A & B <ok>');
  const funde = j(V.uebersetzungFunde(st));
  assert.deepEqual(funde.find((f) => f.grund === 'platzhalter'), { kennung: 'strings:a.text', grund: 'platzhalter', fehlt: ['{name}'], fremd: ['{nme}'] });
  assert.ok(funde.some((f) => f.kennung === 'strings:a.text' && f.grund === 'klammer'));
  assert.ok(funde.some((f) => f.kennung === 'strings:b.text' && f.grund === 'markup'));
  assert.ok(!funde.some((f) => f.kennung === 'betrieb:x/y+z.text'), 'Markup, das schon die Quelle trägt, ist kein Fund');
  V.uebersetzungSetzen(st, 'strings:a.text', '{name}, გამარჯობა');
  assert.ok(!j(V.uebersetzungFunde(st)).some((f) => f.kennung === 'strings:a.text'), 'dieselben Platzhalter in anderer Stellung sind kein Fund');
});

/* ── (4) XLIFF 2.1 ────────────────────────────────────────────────────────────────────────── */

test('[Übersetzen·XLIFF] XLIFF 2.1 hin und zurück ist verlustfrei: Kennung im Attribut name, id als NMTOKEN, Sonderzeichen erhalten', () => {
  const V = gen();
  const st = V.uebersetzungStart(KLEIN, 'ka').stand;
  V.uebersetzungSetzen(st, 'strings:a.text', 'გამარჯობა {name} — "x" & \'y\'');
  V.uebersetzungSetzen(st, 'betrieb:x/y+z.text', 'A & B <ok> &amp;');
  const xml = V.uebersetzungsdateiAusStand(st);
  assert.match(xml, /<xliff xmlns="urn:oasis:names:tc:xliff:document:2\.0" version="2\.1" srcLang="en" trgLang="ka">/);
  for (const id of xml.match(/<unit id="([^"]*)"/g).map((m) => m.slice(10, -1))) assert.match(id, /^[A-Za-z_][A-Za-z0-9._-]*$/, 'id ist ein NMTOKEN ohne / und +');
  assert.match(xml, /<unit id="u3" name="betrieb:x\/y\+z\.text">/);
  assert.match(xml, /<segment state="initial">\s*<source>Two<\/source>\s*<\/segment>/, 'eine offene Zeile trägt kein target');
  const zurueck = V.uebersetzungStart(KLEIN, 'ka').stand;
  const r = V.standAusUebersetzungsdatei(zurueck, xml);
  assert.deepEqual(j(r), { gueltig: true, grund: null, uebernommen: 2, abgewiesen: [] });
  assert.deepEqual(j(zurueck.texte), j(st.texte));
});

test('[Übersetzen·XLIFF·Rot-Beweis] eine Datei ohne XLIFF-2-Namensraum, eine andere Zielsprache und Inline-Elemente im Ziel werden abgewiesen', () => {
  const V = gen();
  const st = V.uebersetzungStart(KLEIN, 'ka').stand;
  assert.equal(V.standAusUebersetzungsdatei(st, '<xliff version="1.2"><file/></xliff>').grund, 'form');
  V.uebersetzungSetzen(st, 'strings:b.text', 'ორი');
  const xml = V.uebersetzungsdateiAusStand(st);
  assert.equal(V.standAusUebersetzungsdatei(V.uebersetzungStart(KLEIN, 'ka').stand, xml.replace('trgLang="ka"', 'trgLang="hy"')).grund, 'zielsprache');
  const inline = xml.replace('<target>ორი</target>', '<target>ორი <ph id="1"/></target>');
  const r = V.standAusUebersetzungsdatei(V.uebersetzungStart(KLEIN, 'ka').stand, inline);
  assert.deepEqual(j(r.abgewiesen), ['strings:b.text']);
});

/* ── (5) das Modul ────────────────────────────────────────────────────────────────────────── */

test('[Übersetzen·Modul] aus dem veröffentlichten englischen Modul: Zwischenstand speichern und laden, das Modul besteht die Prüfung der Kachel', () => {
  const V = gen();
  const en = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-en-modul.json'), 'utf8'));
  const r = V.uebersetzungStart(en, 'ka');
  assert.equal(r.gueltig, true);
  const st = r.stand;
  const k = Object.keys(st.quelle).slice(0, 3);
  for (const x of k) V.uebersetzungSetzen(st, x, st.quelle[x]);
  const zw = j(V.uebersetzungZwischenstand(st));
  assert.equal(zw.format, V.UEBERSETZUNG_ZWISCHENSTAND);
  const neu = V.uebersetzungStart(en, 'ka').stand;
  assert.equal(V.uebersetzungLaden(neu, zw).uebernommen, 3);
  const modul = V.uebersetzungModul(neu);
  assert.deepEqual(Object.keys(modul).sort(), ['modulTyp', 'moduleVersion', 'sprache', 'texte']);
  for (const s of Object.keys(modul)) assert.ok(V._SPRACHMODUL_SCHLUESSEL.includes(s), 'nur Schlüssel, die der Einlass kennt');
  const p = V.sprachmodulPruefen(modul);
  assert.equal(p.gueltig, true);
  assert.equal(p.texteAnzahl, 3);
  assert.match(V.uebersetzungDateistamm(neu), /^vivodepot-sprachmodul-ka-aus-en$/);
});

test('[Übersetzen·Modul·Rot-Beweis] ohne übersetzten Text besteht das Modul die Prüfung nicht', () => {
  const V = gen();
  const st = V.uebersetzungStart(KLEIN, 'ka').stand;
  assert.equal(V.sprachmodulPruefen(V.uebersetzungModul(st)).gueltig, false);
});

/* ── (6) Kachel und Texte ─────────────────────────────────────────────────────────────────── */

test('[Übersetzen·Kachel] die Maske steht in der Sprachmodul-Kachel, ihre Texte in beiden Studio-Textsätzen', () => {
  const i = HTML.indexOf('id="ts-block"');
  const block = HTML.slice(i, HTML.indexOf('</details>', i));
  for (const id of ['tu-quelle', 'tu-ziel', 'tu-starten', 'tu-zeilen', 'tu-laden', 'tu-speichern', 'tu-ausgeben']) assert.ok(block.includes('id="' + id + '"'), id);
  assert.ok(block.includes('<!-- STUDIO-MARKUP:sourceModules -->'), 'die Links auf die Ausgangsmodule setzt der Bau hier ein (tests/studio-module-vom-bau.test.js)');
  const kennungen = [...block.matchAll(/data-t(?:-ph|-aria|-html)?="(studio:[^"]+)"/g)].map((m) => m[1]);
  const t = texteJeSprache();   // die Texte, wie das Studio sie eingebacken trägt
  for (const sp of ['de', 'en']) for (const k of kennungen) assert.ok(typeof (t[sp] || {})[k] === 'string' && t[sp][k].trim(), sp + ': ' + k);
});

/* ── (6) die Ausgabe in drei Wegen (08.12.2026) ──────────────────────────────────────────────────────────────────────────
   „Zwischenstand speichern“ und „Sprachmodul ausgeben“ geben je die Datei des Studios (JSON), XLIFF 2.1 und ein PDF mit beiden
   als Anhang aus; Link und QR folgen über die Ablage (studioStandardUndPdfAusgeben). Die Grundlinie der Ausgabewege führt beide
   Wege als geschlossen (tools/studio-ausgabewege-grundlinie.json). Rot-Beweis (gefahren 08.12.2026): an der Fassung davor gab „Zwischenstand speichern“
   nur die JSON-Datei aus. */
test('[Übersetzen·Ausgabe] Zwischenstand und Sprachmodul gehen als JSON, XLIFF und PDF mit beiden als Anhang hinaus', async () => {
  const g = ladeGenerator();
  const en = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-en-modul.json'), 'utf8'));
  const st = g.sandbox.uebersetzungStart(en, 'ka').stand;
  for (const k of Object.keys(st.quelle).slice(0, 2)) g.sandbox.uebersetzungSetzen(st, k, st.quelle[k]);
  require('node:vm').runInContext('UEBERSETZUNG', g.sandbox).stand = st;
  for (const [weg, stamm] of [['uebersetzungSpeichern', 'vivodepot-sprachmodul-ka-aus-en-zwischenstand'], ['uebersetzungAusgeben', 'vivodepot-sprachmodul-ka-aus-en']]) {
    const hinaus = [];
    g.sandbox.blobDownload = (name, inhalt, typ) => { hinaus.push({ name, inhalt, typ }); };
    await g.sandbox[weg]();
    assert.deepEqual(hinaus.map((h) => h.name), [stamm + '.json', stamm + '.xlf', stamm + '.pdf'], weg);
    assert.match(String(hinaus[1].inhalt), /<xliff [^>]*version="2\.1"/, weg + ': XLIFF 2.1');
    const pdf = Buffer.from(hinaus[2].inhalt).toString('latin1');
    assert.equal((pdf.match(/\/Type\s*\/EmbeddedFile\b/g) || []).length, 2, weg + ': JSON und XLIFF als Anhang im PDF');
    assert.equal(g.document.getElementById('tu-ergebnis').className, 'meldung ok', weg);
  }
});
