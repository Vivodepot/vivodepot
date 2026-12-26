'use strict';
const { studioLesefassung, studioText } = require('./studio-lesefassung.js');   // Wortlaut-Proben lesen die Texte aus dem Studio-Textsatz an ihrer Stelle
/* ═════════════════════════════════════════════════════════════════════════════
   Studio · Befund STUDIO-EMPFEHLUNG-OHNE-WEG (10.10.2026): jede Meldung hat einen Weg zur Stelle, an der sie behoben wird
   ─────────────────────────────────────────────────────────────────────────────
   Anlass: „ich kann nicht zurück und diese Pflichtfelder erstellen“. Schritt 3 von „Fertigstellen und einreichen“ nannte
   Empfehlungen und Hindernisse aus pruefeKonformitaet, aber keinen Weg dorthin; der Assistent hatte keinen Pflicht-Schalter.
   (a) KLASSEN-WÄCHTER: jede Meldung, die pruefeKonformitaet und validiereStammdaten erzeugen können, hat ein Ziel in
       MELDUNG_ZIEL. Gesammelt STATISCH aus dem Quelltext (jedes Argument von blocker.push / warnungen.push / fehler.push
       und das Rückgabe-Array) — eine neue Meldung ohne Ziel wird rot, bevor sie jemand sieht. Rot-Beweis: eine Kopie
       mit einer zusätzlichen Warnung meldet genau ein fehlendes Ziel.
   (b) START-BEISPIEL UND ARBEITSFLÄCHE (seit 14.11.2026, vorher der Assistent): ein Beispiel legt Felder mit pflicht: true an,
       auch ein Standardfeld; der Schalter „Pflichtfeld“ der Feldkarte schreibt ins Feld.
   (c) SCHRITT 3: renderefPruefung baut Blocker und Warnungen über pruefZeile, und pruefZeile hängt bei einem Ziel den
       Knopf „Beheben“ an.
   Der Weg im Browser (mit Rot-Beweis) steht in tests/e2e-cross/T-CROSS-35-studio-empfehlung-beheben.spec.js.
   ═════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { FX } = require('./helfer/studio-fixture-module.js');   // erfundene Studio-Module, über den Modulweg der Anwendung

const HTML = studioLesefassung(fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8'));
const nativ = (x) => JSON.parse(JSON.stringify(x));

/* Der Rumpf einer Funktion der obersten Ebene: vom Kopf bis zur ersten Zeile, die nur „}“ ist. */
function rumpf(html, name) {
  const a = html.indexOf('function ' + name + '(');
  assert.ok(a > 0, 'Funktion ' + name + ' nicht gefunden');
  const e = html.indexOf('\n}\n', a);
  assert.ok(e > a, 'Ende von ' + name + ' nicht gefunden');
  return html.slice(a, e + 2);
}
/* Das Argument eines Aufrufs ab der öffnenden Klammer, bis zur passenden schließenden (Zeichenketten berücksichtigt). */
function argumentAb(q, start) {
  let tiefe = 0, i = start, quote = null;
  for (; i < q.length; i++) {
    const c = q[i];
    if (quote) { if (c === '\\') { i++; continue; } if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '(' || c === '[') tiefe++;
    else if (c === ')' || c === ']') { tiefe--; if (tiefe === 0) return q.slice(start + 1, i); }
  }
  throw new Error('Klammer ohne Ende ab ' + start);
}
/* Ein Ausdruck aus Zeichenketten und Werten → eine Beispiel-Meldung. Zeichenketten bleiben wörtlich, `nr` wird
   „Feld 1 („Name“)“ (so baut pruefeKonformitaet die Feldnummer), jeder andere Wert ein Platzhalter. */
function beispielMeldung(ausdruck) {
  const teile = [];
  let i = 0, tiefe = 0, start = 0, quote = null;
  for (; i < ausdruck.length; i++) {
    const c = ausdruck[i];
    if (quote) { if (c === '\\') { i++; continue; } if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"') { quote = c; continue; }
    if (c === '(' || c === '[' || c === '{') tiefe++;
    else if (c === ')' || c === ']' || c === '}') tiefe--;
    else if (c === '+' && tiefe === 0) { teile.push(ausdruck.slice(start, i).trim()); start = i + 1; }
  }
  teile.push(ausdruck.slice(start).trim());
  return teile.map((t) => {
    const lit = /^'((?:[^'\\]|\\.)*)'$/.exec(t);
    if (lit) return lit[1].replace(/\\(.)/g, '$1');
    if (t === 'nr') return 'Feld 1 („Name“)';
    /* TQ('studio:…', { p1: nr, p2: … }): der Text der Quellsprache, `nr` als Feldnummer, jeder andere Wert ein Platzhalter. */
    const tq = /^TQ\('(studio:[^']+)'/.exec(t);
    if (tq) return String(studioText(tq[1])).replace(/\{(p\d+)\}/g, (m, p) => (new RegExp('\\b' + p + ': nr\\b').test(t) ? 'Feld 1 („Name“)' : 'X'));
    return 'X';
  }).join('');
}
const REGISTER = require('../tools/lib/studio-register.js').registerLesen();
// Die Meldungen je Feld der Anschrift und der Rechtsangaben stehen im Registermodul (addressFields.missing, legalFields.invalid).
const JE_FELD = { 'TQ(f.missing)': REGISTER.addressFields.map((f) => f.missing), 'TQ(f.invalid)': REGISTER.legalFields.map((f) => f.invalid).filter(Boolean) };
/* Alle Meldungen der beiden Prüfungen, statisch aus dem Quelltext. */
function meldungenAusQuelle(html) {
  const out = [];
  for (const name of ['validiereStammdaten', 'pruefeKonformitaet']) {
    const q = rumpf(html, name);
    for (const m of q.matchAll(/\b(?:blocker|warnungen|fehler)\.push\(/g)) {
      const auf = m.index + m[0].length - 1;
      const argument = argumentAb(q, auf);
      const zeilen = JE_FELD[argument] ? JE_FELD[argument].map((k) => "TQ('" + k + "')") : [argument];
      for (const z of zeilen) out.push({ funktion: name, meldung: beispielMeldung(z) });
    }
    for (const m of q.matchAll(/\breturn \['((?:[^'\\]|\\.)*)'\]/g)) out.push({ funktion: name, meldung: m[1] });
  }
  return out;
}
/* Der Wächter: welche Meldungen haben kein Ziel? */
function ohneZiel(html) {
  const { V } = ladeGenerator({ ...FX, html });
  return meldungenAusQuelle(html).filter((x) => !V.meldungZiel(x.meldung, [])).map((x) => x.funktion + ': ' + x.meldung);
}

/* ── (a) Klassen-Wächter ─────────────────────────────────────────────────── */
test('[Empfehlung mit Weg · Wächter] jede Meldung von pruefeKonformitaet und validiereStammdaten hat ein Ziel', () => {
  const alle = meldungenAusQuelle(HTML);
  assert.ok(alle.length >= 25, 'zu wenige Meldungen gesammelt (' + alle.length + ') — die Sammlung ist blind geworden');
  assert.ok(alle.some((x) => /keine Pflichtfelder/.test(x.meldung)), 'die Anlass-Meldung fehlt in der Sammlung');
  assert.ok(alle.some((x) => /^Feld 1 \(„Name“\): Pflicht-Status fehlt\.$/.test(x.meldung)), 'Feld-Meldungen werden nicht mit Nummer gebaut');
  assert.deepEqual(ohneZiel(HTML), []);
});
test('[Empfehlung mit Weg · Wächter · Rot-Beweis] eine neue Warnung ohne Ziel wird als genau eine fehlende gemeldet', () => {
  const anker = '  return { blocker: blocker, warnungen: warnungen };';
  assert.equal(HTML.split(anker).length, 2, 'Anker nicht eindeutig');
  const kopie = HTML.replace(anker, "  warnungen.push('Neue Meldung ohne Ziel.');\n" + anker);
  assert.deepEqual(ohneZiel(kopie), ['pruefeKonformitaet: Neue Meldung ohne Ziel.']);
});
test('[Empfehlung mit Weg · Ziele] die Laufzeit-Meldungen treffen das erwartete Ziel samt Feld', () => {
  const { V } = ladeGenerator(FX);
  const felder = [{ feldname: 'A', feldtyp: 'text', bereich: 'identity', pflicht: false },
    { feldname: 'B'.repeat(70), feldtyp: 'text', bereich: 'identity' }];
  const res = V.pruefeKonformitaet({ felder, anbieter: { anbieterName: '' }, publicKeyJwk: null });
  const ziele = [...res.blocker, ...res.warnungen].map((m) => ({ m, z: V.meldungZiel(m, felder) }));
  for (const { m, z } of ziele) assert.ok(z, 'kein Ziel für: ' + m);
  const z = (re) => nativ(ziele.find((x) => re.test(x.m)).z);
  assert.equal(z(/^Anbieter-Stammdaten/).art, 'stammdaten');
  assert.ok(z(/^Anbieter-Stammdaten/).stammFehler.includes('Bitte geben Sie die Straße an.'));
  assert.equal(z(/Schlüsselpaar/).art, 'schluessel');
  assert.deepEqual(z(/^Feld 2 .*Pflicht-Status fehlt/), { art: 'feld-pflicht', index: 1, fokus: 'ed-pflicht' });
  assert.deepEqual(z(/keine Pflichtfelder/), { art: 'feld-pflicht', index: 0, fokus: 'ed-pflicht' });
  assert.equal(z(/sehr lang/).index, 1, 'der lange Feldname gehört zu Feld 2');
  assert.equal(V.meldungZiel('Etwas ganz anderes.', felder), null);
});

/* ── (b) Start-Beispiel und Arbeitsfläche ───────────────────────────────────────────────────────── */
test('[Empfehlung mit Weg · Start-Beispiel] ein Beispiel legt Vorname, Nachname, E-Mail als Pflicht in die Arbeitsfläche, auch ein Standardfeld trägt Pflicht; der Schalter Pflichtfeld der Feldkarte ändert STATE.felder', () => {
  const { V } = ladeGenerator(FX);
  const felder = nativ(V.beispielFelder('andere'));     // „Kontaktbogen“: drei Standardfelder, als „Muss“ vorbelegt
  assert.deepEqual(felder.map((f) => f.pflicht), [true, true, true]);
  assert.equal(V.pruefeKonformitaet({ felder }, { nurInhalt: true }).warnungen.filter((w) => /keine Pflichtfelder/.test(w)).length, 0);
  // Der Schalter der Feldkarte schreibt ins Modell der Arbeitsfläche: feldUebernehmen liest ed-pflicht und legt das Feld in STATE.felder ab.
  const uebernehmen = rumpf(HTML, 'feldUebernehmen');
  assert.match(uebernehmen, /pflicht: \$\('ed-pflicht'\)\.checked/);
  assert.match(uebernehmen, /STATE\.felder\[editorIndex\] = /);
  const ohne = felder.map((f) => Object.assign({}, f, { pflicht: false }));   // abgewählt: keine Pflicht
  assert.equal(V.pruefeKonformitaet({ felder: ohne }, { nurInhalt: true }).warnungen.filter((w) => /keine Pflichtfelder/.test(w)).length, 1);
  ohne[0].pflicht = true;                                // ein Standardfeld (Vorname) genügt
  assert.equal(V.pruefeKonformitaet({ felder: ohne }, { nurInhalt: true }).warnungen.filter((w) => /keine Pflichtfelder/.test(w)).length, 0);
});
test('[Empfehlung mit Weg · Arbeitsfläche] die Feldkarte zeigt das Sternchen und trägt den Schalter Pflichtfeld; die Vorschau der Anfrage nennt Pflicht oder freiwillig', () => {
  const karten = rumpf(HTML, 'rendereFelder');
  assert.match(karten, /if \(f\.pflicht\) kopf\.appendChild\(el\('span', \{ class: 'vk-stern'/);
  assert.match(HTML, /<input type="checkbox" id="ed-pflicht">/);
  const vorschau = rumpf(HTML, 'anfrageVorschauRendern');
  assert.match(vorschau, /f\.pflicht \? L\('Pflicht', 'required'\) : L\('freiwillig', 'optional'\)/);
  assert.match(rumpf(HTML, 'fertigOeffnen'), /fertigEinfach = STATE\.art !== 'blatt';/);
});

/* ── (c) Schritt 3 ───────────────────────────────────────────────────────── */
test('[Empfehlung mit Weg · Schritt 3] Blocker und Warnungen laufen über pruefZeile, die bei einem Ziel „Beheben“ anhängt', () => {
  const render = rumpf(HTML, 'renderefPruefung');
  // Seit 16.10.2026 ohne den Blocker „kein Schlüsselpaar“ (er entsteht in „Fertig“ selbst); jeder gezeigte läuft über pruefZeile.
  assert.match(render, /gezeigt\.forEach\(\(b\) => ul\.appendChild\(pruefZeile\(b\)\)\)/);
  assert.match(render, /res\.warnungen\.forEach\(\(w\) => ul\.appendChild\(pruefZeile\(w\)\)\)/);
  const zeile = rumpf(HTML, 'pruefZeile');
  assert.match(zeile, /const ziel = meldungZiel\(meldung, STATE\.felder\);/);
  assert.match(zeile, /if \(ziel\) \{[\s\S]*el\('button', \{ type: 'button', class: 'link-knopf pr-beheben'[\s\S]*text: L\('Beheben', 'Fix'\), onclick: \(\) => meldungBeheben\(ziel\)/);
  const beheben = rumpf(HTML, 'meldungBeheben');
  assert.doesNotMatch(beheben, /SCHLUESSEL_TRESOR\.verwerfen|STATE\.(anbieter|publicKeyJwk|pubDownloaded|privDownloaded)\s*=/, '„Beheben“ darf nichts verwerfen');
  assert.doesNotMatch(beheben, /zeigeSchritt\('assistent'\)/, '„Beheben“ führt in die Arbeitsfläche, nirgends in einen Assistenten');
  assert.match(beheben, /zeigeSchritt\('template'\)/);
});
test('[Empfehlung mit Weg · Schritt 3 · Rot-Beweis] ein Render ohne pruefZeile fällt auf', () => {
  const kopie = HTML.replace('res.warnungen.forEach((w) => ul.appendChild(pruefZeile(w)))', "res.warnungen.forEach((w) => ul.appendChild(el('li', { text: meldungL(w) })))");
  assert.notEqual(kopie, HTML);
  assert.doesNotMatch(rumpf(kopie, 'renderefPruefung'), /res\.warnungen\.forEach\(\(w\) => ul\.appendChild\(pruefZeile\(w\)\)\)/);
});

// 23.12.2026: die Meldungen werden an der Kennung erkannt, nicht am deutschen Satz. Dasselbe Studio mit einem anderen Wortlaut.
test('[Empfehlung mit Weg · Kennung statt Wortlaut] Feld-Meldungen und Schlüssel-Meldung sind auch mit anderem Wortlaut dieselben', () => {
  const g = ladeGenerator(FX);
  const felder = [{ feldname: 'A', feldtyp: 'gibt-es-nicht', bereich: 'identity' }];
  const messen = () => {
    const alle = nativ(g.V.pruefeKonformitaet({ felder, anbieter: { anbieterName: '' }, publicKeyJwk: null }).blocker);
    return { alle, feld: alle.filter((b) => g.sandbox.istFeldMeldung(b)), schluessel: alle.filter((b) => g.sandbox.meldungErkennen('studio:pruef.esWurdeNochKeinSchluesselpaar', b)) };
  };
  const vorher = messen();
  assert.equal(vorher.feld.length, 2, 'Feldtyp und Pflicht-Status');
  assert.ok(vorher.feld.every((b) => /^Feld 1/.test(b)));
  assert.equal(vorher.schluessel.length, 1);
  const texte = Object.assign({}, g.V.STUDIO_TEXTE[g.V.SITUATION_TITEL_QUELLE], { 'studio:pruef.feldNr': 'Posten {p1}', 'studio:pruef.feldNrName': 'Posten {p1} ({p2})',
    'studio:pruef.esWurdeNochKeinSchluesselpaar': 'Kein Paar da.' });
  g.V.studioTexteSaeen([{ modulTyp: 'textsatz', sprache: g.V.SITUATION_TITEL_QUELLE, moduleVersion: 1, texte }]);
  const nachher = messen();
  assert.equal(nachher.alle.length, vorher.alle.length);
  assert.equal(nachher.feld.length, 2, 'dieselben Feld-Meldungen');
  assert.deepEqual(nachher.schluessel, ['Kein Paar da.']);
  // Rot-Beweis: die frühere Erkennung am Satzanfang fände keine mehr.
  assert.equal(nachher.alle.filter((b) => /^Feld \d/.test(b)).length, 0);
});
