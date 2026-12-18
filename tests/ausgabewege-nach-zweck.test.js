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
   liest sieben registry-eigene Eigenschaften als Entscheidung —

     ohneAuswahl · kategorie · eudiw · toastLeer · toastLeerFn ·
     zurueckgehaltenFn · mime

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
  /* Die sieben sind Mechanik-Fragen, keine Zweck-Fragen. Kommt eine NEUE dazu, ist das der
     Anlass, Zug 0 neu zu stellen — darum steht die Menge hier. */
  const m = mess();
  assert.deepEqual(Object.keys(m.verzweigungen).sort(),
    // 28.09.2026 (DATEINAME-PERSON): `endung` entfällt — exportDateiname verzweigt nicht mehr (kein Vorname im Dateinamen),
    // die Endung wird nur noch angehängt. Die Menge wird kleiner, keine neue Zweck-Frage.
    // 01.12.2026: auch die Ausgabe mehrerer Dateien hängt die Endung nur an (formatAusgabeErzeugen setzt sie immer,
    // kein Rückfall auf die Endung des Eintrags). `endung` bleibt darum draußen.
    // 12.12.2026 (U2-ADR-533), Zug 0 neu gestellt: `endung` kommt zurück, aber nicht am Ausgabeweg. Gelesen wird sie in der
    // Formprüfung der Ablage-Beschreibung eines Import-Moduls (_formatAblageGrund: ist `ablage.endung` eine Dateiendung?).
    // Die Prüfung fiele mit einem Zweck nicht anders aus; die Antwort bleibt NEIN.
    ['endung', 'eudiw', 'kategorie', 'mime', 'ohneAuswahl', 'toastLeer', 'toastLeerFn', 'zurueckgehaltenFn'],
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
  /* NACHGEZOGEN 11.11.2026 (U2-ADR-465 Nachtrag): 23 → 24. Der neue Schlüssel ist `namensraeume` — ein Namensraum je Elementpfad
     eines Fachschemas. Auch er ist NICHT `zweck`. */
  /* NACHGEZOGEN (U2-ADR-146 Nachtrag): 24 → 25. Der neue Schlüssel ist `standard` — in welchem Standard ein
     Ausgabe-Modul schreibt. Auch er ist NICHT `zweck`. */
  /* NACHGEZOGEN 05.12.2026 (U2-ADR-530): 25 → 29. Die neuen Schlüssel sind `messreihe`, `eintrag`, `innererLeser` und
     `einheiten` — ein Modul, das einen Geräte-Export in das Register messwerte liest. Keiner ist `zweck`. */
  /* NACHGEZOGEN 09.12.2026 (U2-ADR-530 Nr. 8, Berichtigung): 29 → 30. Der neue Schlüssel ist `einheitSystem` — das System der
     Einheiten eines Geräte-Moduls, damit der Kern keines kennt. Er ist nicht `zweck`. */
  /* NACHGEZOGEN 12.12.2026 (U2-ADR-533): 30 → 31. Der neue Schlüssel ist `ablage` — ein Import-Modul legt die Datei als
     Original ab, statt Felder vorzuschlagen. Er ist nicht `zweck`. */
  /* NACHGEZOGEN 09.12.2026 (U2-ADR-257 Nachtrag, Schreiber sd-jwt@1): 31 → 32. Der neue Schlüssel ist `vct` — der Credential-Typ
     eines SD-JWT-VC-Ausgabe-Moduls. Auch er ist NICHT `zweck`.
     NACHGEZOGEN (U2-ADR-530 Nr. 8): 32 → 35. Die neuen Schlüssel sind `ausgabe`, `mime` und `endung` — ein Modul, das die
     Ausgabe eines Registers als Vorlage trägt. Keiner ist `zweck`. */
  /* NACHGEZOGEN 17.12.2026 (U2-ADR-465/530): 35 → 36. Der neue Schlüssel ist `ausgabewerte` — die festen Werte eines
     Ausgabeformats (Zeichensatz, Ersatz, Grenzen) am Format-Modul statt im Kern. Auch er ist NICHT `zweck`. */
  assert.equal(schluessel.length, 36,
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

/* ══ Linear (Befund AUSGABEWEGE-NACH-ZWECK-LANGSAM-UNTER-VERBERGEN) ═════════════════════════════════════════════════════
   Das frühere Muster `(if\s*\(|…|\?|&&|\|\|)[^\n]*\.eig\b` setzte an jeder Bedingung neu an und lief die Zeile bis zum Ende ab:
   quadratisch in der Zeilenlänge. Der verborgene Kern trägt Zeilen von Megabytes; die Probe lief fast eine Minute. Der Sucher
   prüft jetzt je Zeile einmal: die letzte Fundstelle von `.eig`, davor eine Bedingung. */
const ALT = (eig) => new RegExp('(if\\s*\\(|\\.filter\\(|\\.find\\(|\\.some\\(|\\?|&&|\\|\\|)[^\\n]*\\.' + eig + '\\b');

test('[Zweck·Linear] der Zeilen-Sucher urteilt wie das alte Muster', () => {
  const faelle = [
    ['if (f.eudiw) x();', true], ['const a = f.eudiw;', false], ['L.find(f => f.eudiw && f.x)', true],
    ['a ? b.kategorie : c', true], ['f.kategorie ? 1 : 2', false], ['x || y.mime', true], ['y.mimeTyp && z', false],
    ['f.mime; if (a) b();', false], ['if (a) f.mime; f.mime', true], ['', false],
  ];
  for (const [z, soll] of faelle) {
    const eig = /eudiw/.test(z) ? 'eudiw' : /kategorie/.test(z) ? 'kategorie' : 'mime';
    assert.equal(M.zeileVerzweigt(z, eig), soll, 'Zeile ' + JSON.stringify(z));
    assert.equal(ALT(eig).test(z), soll, 'altes Muster weicht ab bei ' + JSON.stringify(z));
  }
});

test('[Zweck·Linear] eine lange Zeile voller Bedingungen bleibt schnell; Rot-Beweis: das alte Muster nicht', () => {
  const z = 'a ? b : '.repeat(2000) + 'x.eudiw';
  const lang = z.repeat(4);   // ~65 kB, eine Zeile
  let t = process.hrtime.bigint();
  assert.equal(M.zeileVerzweigt(lang, 'eudiw'), true);
  const neu = Number(process.hrtime.bigint() - t) / 1e6;
  const ohne = 'a ? b : '.repeat(2000);   // ohne Fundstelle: das alte Muster setzt an jeder Bedingung neu an
  t = process.hrtime.bigint();
  assert.equal(ALT('eudiw').test(ohne), false);
  const alt = Number(process.hrtime.bigint() - t) / 1e6;
  t = process.hrtime.bigint();
  assert.equal(M.zeileVerzweigt(ohne, 'eudiw'), false);
  const neuOhne = Number(process.hrtime.bigint() - t) / 1e6;
  assert.ok(neu < 200 && neuOhne < 50, 'der Sucher braucht ' + neu.toFixed(1) + ' / ' + neuOhne.toFixed(1) + ' ms für eine lange Zeile');
  assert.ok(alt > 20 * Math.max(neuOhne, 0.05), 'Rot-Beweis trägt nicht: altes Muster ' + alt.toFixed(1) + ' ms, neuer Sucher '
    + neuOhne.toFixed(2) + ' ms — die Messung unterscheidet die beiden nicht');
});
