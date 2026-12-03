'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   DER ZWECK AM AUSGABEWEG — Zug 0 weist den Bau ab, Zug 2 nimmt auf
   ────────────────────────────────────────────────────────────────────────────
   Produktentscheidung, 21.08.2026: nicht das Format entscheidet, sondern
   was mit dem Ergebnis geschieht — gelesen · verarbeitet · verändert ·
   mitgenommen.

   ZUG 0, DIE FRAGE VOR ALLEN ANDEREN: gibt es heute eine Stelle, die anders
   handeln würde, wenn sie den Zweck kennte?

   **DIE ANTWORT IST NEIN — und der Auftrag nennt das ausdrücklich ein gutes
   Ergebnis.** Gemessen mit `tools/ausgabewege-nach-zweck-messen.js`: der Kern
   liest acht registry-eigene Eigenschaften als Entscheidung —

     ohneAuswahl · kategorie · eudiw · toastLeer · toastLeerFn ·
     zurueckgehaltenFn · mime · endung

   — und **keine davon würde durch den Zweck anders ausfallen.** Sie beantworten:
   *wirkt die Auswahl?* · *ein Bereich oder das ganze Depot?* · *ist das ein
   Wallet-Kanal?* · *welche Meldung nach dem Download?* · *wie heisst die Datei?*
   `mime` steht dabei allein für den Blob-Typ, nicht für eine Entscheidung — es
   ist also nicht „schon ausreichend", sondern gar kein Entscheidungs-Eingang.

   **Der Zweck gehört damit in den veröffentlichten Kontrakt, nicht in den Kern.**
   Eine Eigenschaft, die niemand liest, ist Gewicht ohne Wirkung.

   ZWEI MESSMODELLE MUSSTEN GESCHÄRFT WERDEN, und ohne sie hätte die Antwort
   anders gelautet:
     (1) Der erste Zähler nahm `id`, `label`, `sektor` und `toast` mit — Namen,
         die im Kern an hundert anderen Objekten stehen. Er meldete 258
         Verzweigungen auf `id`.
     (2) Er übersah `eudiw`, weil `EXPORT_FORMATE.find(f => f.eudiw && …)` kein
         `if` davor trägt. **Ein Sucher, der eine echte Verzweigung übersieht,
         macht sein „nichts gefunden" wertlos** — genau darum ist die
         Positivkontrolle hier der Gegenstand.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const M = require('../tools/ausgabewege-nach-zweck-messen.js');

function mess() {
  const { V } = ladeKern();
  return M.messen(V);
}

/* ══ Zug 0 ═══════════════════════════════════════════════════════════════ */

test('[Zweck·Positivkontrolle] der Sucher findet die bekannten Verzweigungen', () => {
  /* Ohne sie sagt „keine Stelle braucht den Zweck" nichts — es hiesse womöglich nur, dass der
     Sucher gar nichts findet. */
  const m = mess();
  for (const eig of ['ohneAuswahl', 'kategorie', 'eudiw']) {
    assert.ok(m.verzweigungen[eig] > 0,
      '`' + eig + '` wird nicht als Verzweigung gefunden — der Sucher greift zu kurz, und sein '
      + 'Nein trägt nicht');
  }
});

test('[Zweck·DIE ANTWORT] keine der gelesenen Eigenschaften ist ein Zweck', () => {
  /* Die acht sind Mechanik-Fragen, keine Zweck-Fragen. Kommt eine NEUE dazu, ist das der
     Anlass, Zug 0 neu zu stellen — darum steht die Menge hier. */
  const m = mess();
  assert.deepEqual(Object.keys(m.verzweigungen).sort(),
    // 28.09.2026 (DATEINAME-PERSON): `endung` entfällt — exportDateiname verzweigt nicht mehr (kein Vorname im Dateinamen),
    // die Endung wird nur noch angehängt. Die Menge wird kleiner, keine neue Zweck-Frage.
    ['eudiw', 'kategorie', 'mime', 'ohneAuswahl', 'toastLeer', 'toastLeerFn', 'zurueckgehaltenFn'],
    'die Menge der entscheidungstragenden Eigenschaften hat sich verändert — dann gehört Zug 0 '
    + 'neu gestellt, statt diese Zeile nachzuziehen');
});

test('[Zweck] `mime` ist kein Entscheidungs-Eingang, sondern der Blob-Typ', () => {
  /* Der Auftrag nennt `mime` als möglichen Anhalt, „möglicherweise schon ausreichend — das ist zu
     prüfen, nicht zu übergehen". Geprüft: es steht am Download (`new Blob([…], { type: def.mime })`)
     und entscheidet nirgends. */
  const m = mess();
  assert.equal(m.mimeAlsEntscheidung, false,
    '`mime` wird jetzt als Entscheidung gelesen — dann ist Zug 0 neu zu stellen');
});

/* ══ Der Zähler selbst: dieselben Treffer, in linearer Zeit ═══════════════ */

/* Das Muster des Zählers bis dahin, Wort für Wort: die Messlatte der Gleichheit. Es wuchs quadratisch mit der Zeilenlänge:
   hinter JEDEM Auslöser einer Zeile lief `[^\n]*` bis ans Zeilenende, und der Kern trägt eingebettete Bibliotheken in Zeilen
   von über einer Million Zeichen. Gemessen: rund 9 s je Eigenschaft, rund 100 s je Messung, diese Datei über 700 s. */
function referenzZeilen(text, eig) {
  const muster = new RegExp('(if\\s*\\(|\\.filter\\(|\\.find\\(|\\.some\\(|\\?|&&|\\|\\|)[^\\n]*\\.' + eig + '\\b');
  return text.split('\n').filter((z) => muster.test(z)).length;
}

test('[Zweck·Zähler] dieselben Treffer wie das bisherige Muster, an Grenzfällen', () => {
  const zeilen = [
    'if (f.eudiw) x();', 'if(f.eudiw)x()', 'if   \t (a) { b = c.eudiw }', 'f.eudiw; if (a) b()', 'x = f.eudiw',
    'liste.filter((f) => f.eudiw)', 'f.eudiw.filter(g)', 'liste.find(f => f.eudiw && g)', 'liste.some(f=>f.eudiw)',
    'a ? b.eudiw : c', 'b.eudiw ? a : c', 'a && b.eudiw', 'b.eudiw && a', 'a &&& b.eudiw', 'a || b.eudiw', 'b.eudiw || a',
    'a | b.eudiw', 'a & b.eudiw', 'wenn (f.eudiw)', 'gif (f.eudiw)', 'if (f.eudiwx)', 'if (f.eudiw_)', 'if (f.eudiw)',
    'if (f.xeudiw)', 'if (f . eudiw)', 'if (feudiw)', 'if (f.eudiw.eudiw)', '?.eudiw', 'a?.eudiw', '.eudiw?', '&&.eudiw',
    'if (', 'if', '', '.eudiw', 'if (a) {} // .eudiw', 'if (a) x.Eudiw', '.filter(.eudiw', '.filter (f.eudiw)',
    '.find', 'x.some(y) ; z.eudiw', 'x.eudiw; y.some(z)', 'a ? b : c ? d.eudiw : e', 'a.eudiw ? b : c.eudiw',
  ];
  for (const z of zeilen) {
    assert.equal(M.verzweigteZeilen(z, 'eudiw'), referenzZeilen(z, 'eudiw'), JSON.stringify(z));
  }
  const alle = zeilen.join('\n');
  assert.equal(M.verzweigteZeilen(alle, 'eudiw'), referenzZeilen(alle, 'eudiw'));
  assert.ok(referenzZeilen(alle, 'eudiw') > 10, 'die Grenzfälle treffen kaum: die Probe misst dann nichts');
});

test('[Zweck·Zähler] dieselben Treffer wie das bisherige Muster, an zufällig gebauten Zeilen', () => {
  let s = 20261202;
  const zufall = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; };
  const VORRAT = ['if', ' ', '(', '.filter(', '.find(', '.some(', '?', '&', '&&', '|', '||', '.mime', '.mimex', 'mime', '.', 'a', ';', '\n', '\n'];
  let gesamt = 0;
  for (let i = 0; i < 600; i++) {
    let text = '';
    for (let j = zufall(40); j >= 0; j--) text += VORRAT[zufall(VORRAT.length)];
    const soll = referenzZeilen(text, 'mime');
    gesamt += soll;
    assert.equal(M.verzweigteZeilen(text, 'mime'), soll, JSON.stringify(text));
  }
  assert.ok(gesamt > 100, 'die gewürfelten Zeilen treffen kaum (' + gesamt + '): die Probe misst dann nichts');
});

test('[Zweck·Zähler] dieselben Treffer wie das bisherige Muster, an den Zeilen des echten Kerns', () => {
  /* Die überlangen Zeilen (eingebettete Bibliotheken) bleiben hier draußen: an ihnen braucht die Messlatte Sekunden je
     Eigenschaft. Was sie auszeichnet, viele Auslöser in einer Zeile, steht in der Frist-Probe darunter. */
  const fs = require('node:fs');
  const path = require('node:path');
  const { entkommentiert } = require('../tools/nur-vom-test-erreicht-pruefen.js');
  const text = entkommentiert(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'))
    .split('\n').filter((z) => z.length < 5000).join('\n');
  assert.ok(text.length > 1000000, 'der Kern hat kaum kurze Zeilen; die Probe misst dann nichts');
  for (const eig of ['ohneAuswahl', 'kategorie', 'eudiw', 'toastLeer', 'toastLeerFn', 'zurueckgehaltenFn', 'mime', 'endung', 'dateibasis']) {
    assert.equal(M.verzweigteZeilen(text, eig), referenzZeilen(text, eig), eig);
  }
});

test('[Zweck·Zähler] eine überlange Zeile voller Auslöser: in linearer Zeit gezählt', () => {
  /* 60.000 Auslöser in einer Zeile von 360.000 Zeichen, der gesuchte Zugriff ganz am Ende und in einer zweiten Zeile gar
     nicht. Das bisherige Muster braucht dafür viele Sekunden. */
  const lang = 'a?b:c;'.repeat(60000);
  const text = lang + 'x.mime\n' + lang + 'x.mimex\n' + 'x.mime' + lang;
  const start = process.hrtime.bigint();
  const n = M.verzweigteZeilen(text, 'mime');
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.equal(n, 1);
  assert.ok(ms < 1000, 'der Zähler brauchte ' + ms.toFixed(0) + ' ms (Frist 1000 ms); er wächst wieder quadratisch mit der Zeilenlänge');
});

/* ══ Zug 2 ═══════════════════════════════════════════════════════════════ */

test('[Zweck·Zug 2] jeder Weg trägt einen Zweck oder wird als offen BENANNT', () => {
  const m = mess();
  assert.ok(m.wege.length >= 12, 'die Aufnahme ist geschrumpft: ' + m.wege.length);
  for (const w of m.wege) {
    assert.ok(w.kennung && w.grund, 'ein Weg ohne Kennung oder Grund: ' + JSON.stringify(w));
    if (w.eindeutig) assert.equal(w.zweck.length, 1, w.kennung + ': eindeutig, aber nicht genau ein Zweck');
    else assert.ok(w.grund.length > 40, w.kennung + ': nicht eindeutig, aber ohne ausgeführten Grund');
  }
});

test('[Zweck·Zug 2] die drei nicht eindeutigen Fälle stehen namentlich', () => {
  /* Sie sind das eigentliche Ergebnis von Zug 2 — die Stellen, an denen die Entscheidung
     nachzuschärfen ist. Wer sie glättet, nimmt die Frage weg. */
  const m = mess();
  const offen = m.wege.filter((w) => !w.eindeutig).map((w) => w.kennung).sort();
  assert.deepEqual(offen, ['flowAnlassExport', 'flowNotfallkartePdf', 'flowSubDepotBlackboxExport'],
    'die Menge der unklaren Fälle hat sich verändert: ' + offen.join(', '));
});

test('[Zweck·DER FUND, eingelöst] kein Ausgabeweg führt mehr DOCX', () => {
  /* DER FUND, der diesen Zug ausgelöst hat: DOCX gab es im Kern an genau drei Stellen —
     `docxBereichModell`, `flowDocxExport` und der Knopf im Bereichs-Herausgabe-Chooser — und
     ALLE DREI gehörten zum Bereichs-Export. **Bei den Dokument-Generatoren gab es nie eins.**
     Die erste Fassung der Entscheidung wollte DOCX „bei den Generatoren behalten"; gemessen war
     dort nichts zu behalten.

     Die Produktentscheidung hat daraufhin die Entscheidung ERSETZT: DOCX entfällt ganz, der vierte Zweck
     wandert in den Generator. Dieser Zug hat den Weg gestrichen — die Probe hält jetzt fest,
     dass er fort BLEIBT. `docxBereichModell` steht weiter, und der Grund dafür steht in der
     A253-Grundlinie. */
  const m = mess();
  assert.equal(m.docx.beiGeneratoren, false, 'bei den Generatoren gibt es DOCX — das gab es nie');
  assert.ok(!m.docx.stellen.some((s) => s.includes('flowDocxExport')),
    'der Bereichs-Export ist zurück — der gestrichene Weg lebt wieder');
  assert.ok(!m.docx.stellen.some((s) => s.includes('Chooser')),
    'der Word-Knopf steht wieder im Chooser');
  assert.ok(m.docx.stellen.some((s) => s.includes('docxBereichModell')),
    'das Datenmodell ist fort — es sollte BLEIBEN, bis über seinen Namen entschieden ist');
});

test('[Zweck·angehalten] kein Zweck-Schlüssel ist gebaut worden', () => {
  /* Zug 1 lief nicht, weil Zug 0 ihn abgewiesen hat. Diese Probe hält fest, dass die
     Schlüsselmenge unberührt ist. */
  /* Am QUELLTEXT gemessen: `FORMAT_MODUL_SCHLUESSEL` ist nicht exportiert, und für eine
     read-only-Erhebung den Export-Haken zu erweitern hiesse, den Gegenstand für die Messung zu
     ändern. Die Liste steht als Literal im Kern und ist von dort ablesbar. */
  const fs = require('node:fs');
  const path = require('node:path');
  const text = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const treffer = text.match(/const FORMAT_MODUL_SCHLUESSEL = Object\.freeze\(\[([\s\S]*?)\]\)/);
  assert.ok(treffer, 'die Schlüsselliste ist am erwarteten Ort nicht mehr zu finden');
  const schluessel = (treffer[1].match(/'([^']+)'/g) || []).map((x) => x.replace(/'/g, ''));
  assert.ok(!schluessel.includes('zweck'),
    '`zweck` steht in FORMAT_MODUL_SCHLUESSEL — dann ist gebaut worden, was Zug 0 abgewiesen hat');
  /* NACHGEZOGEN 22.08.2026 (1.0a): 15 → 16. Der neue Schlüssel ist `sprache` — in
     welcher Sprache das `label` dieses Kanals steht. Er ist NICHT `zweck`, und die
     Zeile darüber hält das weiter fest: der abgewiesene Zug bleibt abgewiesen.
     Die Zahl wird hier bewusst nachgezogen und nicht gelockert — eine Grundlinie,
     die man auf „mindestens" stellt, meldet den nächsten Zuwachs nicht mehr. */
  /* NACHGEZOGEN 04.09.2026 (U2-ADR-255): 16 → 17. Der neue Schlüssel ist
     `rechtsraum` — ob ein Format-Modul sich selbst an einen Rechtsraum bindet (Ausgabeformat/
     Rechtsraum-Kopplung). Auch er ist NICHT `zweck`; der abgewiesene Zug bleibt abgewiesen. */
  /* NACHGEZOGEN 04.09.2026 (U2-ADR-257): 17 → 18. Der neue Schlüssel ist
     `schreiber` — welche der eingebauten Schreibformen ein Ausgabe-Modul nennt (`FORMAT_SCHREIBER`,
     die Spiegelseite zu `leser`). Auch er ist NICHT `zweck`; der abgewiesene Zug bleibt abgewiesen. */
  /* NACHGEZOGEN 05.10.2026 (U2-ADR-465, Wort der Gegenlesung): 18 → 21. Die neuen Schlüssel sind
     `namensraum`, `wurzel` und `hinweis` — Namensraum und Wurzel einer Leistungs-XML (FIM) und ein
     XML-Kommentar in der Datei. Keiner ist `zweck`; der abgewiesene Zug bleibt abgewiesen. */
  /* NACHGEZOGEN 16.10.2026 (U2-ADR-465 Nachtrag, FIM-JSON): 21 → 22. Der neue Schlüssel ist `schemaUri` — die Adresse des
     Schemas der Stelle, nur als Text, nie aufgelöst. Auch er ist NICHT `zweck`; der abgewiesene Zug bleibt abgewiesen. */
  /* NACHGEZOGEN 04.11.2026 (U2-ADR-465 Nachtrag, Vorprüfung): 22 → 23. Der neue Schlüssel ist `pruefung` — die Regeln
     aus dem XSD der Leistung für die Vorprüfung vor dem Speichern. Auch er ist NICHT `zweck`. */
  assert.equal(schluessel.length, 23,
    'die Schlüsselmenge hat sich verändert: ' + schluessel.join(', '));
  assert.ok(schluessel.includes('sprache'),
    'der sechzehnte Schlüssel ist `sprache` (1.0a) — steht er nicht mehr da, ist die '
    + 'Herkunftssprache eines Format-Moduls wieder unbenannt');
  assert.ok(schluessel.includes('rechtsraum'),
    'der siebzehnte Schlüssel ist `rechtsraum` (U2-ADR-255) — steht er nicht mehr da, ist die '
    + 'Rechtsraum-Kopplung eines Format-Moduls wieder unbenannt');
  assert.ok(schluessel.includes('schreiber'),
    'der achtzehnte Schlüssel ist `schreiber` (U2-ADR-257) — steht er nicht mehr da, kann ein '
    + 'Ausgabe-Modul wieder nur JSON schreiben');
  assert.ok(schluessel.includes('pruefung'), '`pruefung` (U2-ADR-465 Nachtrag) fehlt — die Vorprüfung hätte keine Regeln');
  for (const k of ['namensraum', 'wurzel', 'hinweis']) {
    assert.ok(schluessel.includes(k), '`' + k + '` (U2-ADR-465) fehlt — eine FIM-Leistungs-XML hätte wieder keinen Namensraum, keine Wurzel oder keinen Hinweis');
  }
});
