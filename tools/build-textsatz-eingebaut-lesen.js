#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   build-textsatz-eingebaut-lesen.js — die Lese-App erkennt ihre EIGENEN
   Beschriftungen als übersetzbar (55s Fund, Auftrag, 07.09.2026).
   ────────────────────────────────────────────────────────────────────────
   GEMESSEN (Peer 55, im Browser, nicht vermutet): ein Depot mit aktivem
   englischem Textsatz-Modul zeigt in der Lese-App weiterhin deutsche Sektor-
   und Feld-Beschriftungen. Zwei Ursachen, beide nötig für den vollen Fix:

   URSACHE 1 — DER FILTER: `_textsatzKennungBekannt()` in vivodepot-lesen.html
   akzeptierte bislang nur zwei Kennung-Formen: `<dockedBereichId>.label`
   (U2-ADR-334) und `strings:<schluessel>.text` (die eigene, kleine
   `_STRINGS_EINGEBAUT`-Tabelle). Jede Kennung der Form `<sektorId>.label`,
   `<sektorId>#<sektionId>.label` oder `<sektorId>.<feldId>.label` — also
   praktisch jede reale Sektor-/Feld-Beschriftung — fiel durch: nicht weil
   sie verboten wäre, sondern weil die Lese-App KEINEN Tisch führt, an dem
   sie als „bekannt" erkannt werden könnte. Der Kern führt diesen Tisch
   (`AB_WERK_TEXTSATZ_DE.texte`) und akzeptiert eine Modul-Kennung, wenn sie DORT
   bereits als Schlüssel steht (vivodepot.html, `_textsatzTexteUebernehmen`,
   `Object.prototype.hasOwnProperty.call(AB_WERK_TEXTSATZ_DE.texte, kennung)`) — DAS
   fehlte hier vollständig.

   U2-ADR-334s RIEGEL IST KEIN WIDERSPRUCH, SONDERN EINE ANDERE FRAGE: der
   Riegel („ein Modul beschriftet nur den Bereich, den es selbst mitgebracht
   hat — niemals identitaet, gesundheit, vorsorge") verhindert, dass ein
   Modul eine NEUE `<eingebaute-id>.label`-Kennung ERFINDET (einen fremden
   Bereichsnamen kapert). Er verhindert NICHT, eine BEREITS BEKANNTE Kennung
   zu ÜBERSETZEN — genau das ist der erste, im Kern längst bestehende Zweig
   der Prüfung. Diese Tabelle hier ist die Lese-App-Entsprechung von
   `AB_WERK_TEXTSATZ_DE.texte` — sie ÖFFNET keinen neuen Namensraum, sie macht nur
   sichtbar, welche Kennungen die Lese-App selbst schon als „ihre eigenen"
   führt (dieselben, die vorher als Rohtext im Code standen). Der Riegel
   (`_istBereichLabelKennungLesen`, U2-ADR-334) bleibt unverändert bestehen
   und wird von diesem Zug nicht berührt.

   URSACHE 2 — DIE RENDERING-FUNKTIONEN: `sektorHTML()`/`feldZeileHTML()`
   lasen `sek.label`/`sektion.label`/`feld.label` ROH aus `SEKTOR_BY_ID`,
   ohne je `textLesen()` aufzurufen — selbst ein korrekt registriertes Modul
   hätte am Bildschirm nichts geändert. Behoben in vivodepot-lesen.html
   direkt an den beiden Stellen (nicht Teil dieses Werkzeugs).

   BEANTWORTET U2-ADR-141 (17.08.2026), OFFENE FRAGE 3: „Ob die Lese-App aus
   demselben Satz lesen soll. Heute trägt sie eine eigene Kopie. Die Frage
   ist eine Architekturfrage über zwei Anwendungen, keine Textfrage." Antwort:
   NEIN, keine gemeinsame Laufzeit-Quelle (die Lese-App hat kein ladeKern()),
   aber JA zum wörtlichen Spiegel — derselbe Kennungsraum, ERZEUGT statt
   getippt, damit ein Modul, das der Kern versteht, auch die Lese-App
   versteht. Dasselbe Muster wie U2-ADR-166 („Spiegel statt Umbau der
   bestehenden Struktur").

   WARUM ERZEUGT UND NICHT VON HAND (07.09.2026): 310 Kennungen (13
   Sektoren + 27 Sektionen + 270 Felder) von Hand abzutippen ist exakt die
   Bauform, die die 41 zurückgehaltenen sensiblen Felder aus U2-ADR-347
   erzeugt hat — eine Kopie, bei der eine Markierung nicht mitkommt. Der
   Aufwand eines Erzeugers wächst nicht mit der Zahl der Kennungen; eine
   Handtabelle würde es lautlos tun.

   NUR LABEL, KEINE HINTS: die Lese-App fragt (heute) nur `label`-Kennungen
   ab (`sektorHTML`, `feldZeileHTML`, `situationModell` via Sektor-Referenzen)
   — kein Konsument liest je einen `.hint` an dieser Stelle. Eine `.hint`-Zeile
   wäre angenommen und wirkungslos (dieselbe Zurückhaltung wie bei
   `_istModulfeldKennung`s Rollen-Liste im Kern). Kommt ein Konsument dazu,
   wird die Art hier ergänzt — nicht vorsorglich.
   ERGÄNZT 16.11.2026: `feldZeileHTML` zeigt den Hinweis eines Verweises auf eine
   Datei der Mappe (typ ref, entitaet mappe) unter dem Wert. Nur diese `.hint`-Zeilen
   stehen darum in der Tabelle, keine anderen.

   Aufruf:
     node tools/build-textsatz-eingebaut-lesen.js            → schreibt die Region
     node tools/build-textsatz-eingebaut-lesen.js --check    → schreibt nichts, meldet Drift (Exit 1)
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const LESEN = path.join(REPO, 'vivodepot-lesen.html');
const BEGIN = '/* TEXTSATZ_EINGEBAUT_LESEN:BEGIN — generierter Bereich (tools/build-textsatz-eingebaut-lesen.js); Quelle: vivodepot.html SEKTOREN (ladeKern) */';
const ENDE = '/* TEXTSATZ_EINGEBAUT_LESEN:END */';

/* Die drei Kennung-Formen, die die Lese-App tatsächlich rendert — wörtlich dieselbe Form wie
   im Kern (AB_WERK_TEXTSATZ_DE.texte), nur die LABEL-Zeilen daraus. `kennungAusSelektor` ist derselbe
   Kern-Helfer, den auch ein nicht öffentliches Werkzeug schon verwendet — kein zweiter Kennungs-Bauer. */
function kennungenAusKern() {
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  const { V } = ladeKern();
  /* Kampagne „eine Leseart statt dreiundvierzig", Zug 1 (09.09.2026) — `bereicheAlle()`
     statt der Bündel-Liste. Ein AB WERK gesäter Bereich steht nicht im Bündel; wer es liest,
     lässt seine Rubriken, Sektionen und Felder aus dieser Tabelle fallen. Die Lese-App kennt
     sie dann nicht als übersetzbar und zeigt für genau diesen einen Bereich weiter Deutsch —
     still, ohne Fehler. `bereicheAlle()` führt Bündel und Registry zusammen. */
  const bereiche = V.bereicheAlle();
  if (!Array.isArray(bereiche) || !bereiche.length) {
    throw new Error('bereicheAlle() im Kern nicht gefunden oder leer — Form geändert? Nicht raten, nachsehen.');
  }
  const raus = {};
  for (const s of bereiche) {
    if (!s || !s.id) throw new Error('Bereichs-Eintrag ohne id im Kern-Bestand — Form geändert? Nicht raten, nachsehen.');
    raus[s.id + '.label'] = s.label;
    for (const sek of (s.sektionen || [])) {
      if (!sek || !sek.id) throw new Error('Sektion ohne id in Sektor "' + s.id + '" — Form geändert? Nicht raten, nachsehen.');
      raus[s.id + '#' + sek.id + '.label'] = sek.label;
      // Die Titel der Karten aus dem Bereichs-Template (02.12.2026): die Lese-App zeigt sie über textLesen wie der Kern (_feldgruppeLabelText).
      for (const k of (Array.isArray(sek.karten) ? sek.karten : [])) {
        const titel = k && typeof k.id === 'string' ? V.textLesen('feldgruppe.' + k.id + '.label') : null;
        if (typeof titel === 'string' && titel) raus['feldgruppe.' + k.id + '.label'] = titel;
      }
      for (const f of (sek.felder || [])) {
        const kennung = V.kennungAusSelektor(s.id, f.id);
        if (!kennung) continue;   // abgeleitete Zeilen tragen keine Kennung, wie build-feldkatalog.js
        raus[kennung + '.label'] = f.label;
        // Die kurze Beschriftung für Ausgaben (Nachtrag U2-ADR-497, 01.11.2026) steht neben der Eingabe-Beschriftung; die Notfall-Sicht liest sie.
        if (typeof f.ausgabeLabel === 'string' && f.ausgabeLabel) raus[kennung + '.ausgabeLabel'] = f.ausgabeLabel;
        // Der Hinweis eines Verweises auf eine Datei der Mappe (16.11.2026): die Lese-App zeigt ihn unter dem Wert (feldZeileHTML).
        if (f.typ === 'ref' && f.entitaet === 'mappe' && typeof f.hint === 'string' && f.hint) raus[kennung + '.hint'] = f.hint;
        /* Optionen und Listen-Unterfelder (Lese-App zeigt Auswahlwerte als Klartext-Label, `_optionLabelLesen`).
           Sensibilität entscheidet die Lese-App zur Laufzeit (Nutzer-Markierung), darum steht jede Option hier.
           Seit 05.10.2026 (Befund LESE-APP-UNTERFELD-OHNE-BESCHRIFTUNG) trägt jedes Unterfeld eines Listeneintrags seine
           Beschriftung, darum steht jede hier, nicht nur die bei ja/nein-Optionen: Sonst fiele ein englisches Produkt für
           diese Kennungen auf die deutsche Definition zurück. */
        for (const o of (f.optionen || [])) {
          if (o && typeof o.wert === 'string') raus[s.id + '.' + f.id + '/' + o.wert + '.label'] = o.label;
        }
        for (const u of (f.unterFelder || [])) {
          if (!u || typeof u.id !== 'string') continue;
          const optionen = (u.optionen || []).filter((o) => o && typeof o.wert === 'string');
          // Die Ausgabe-Beschriftung vor der Eingabe-Beschriftung, wie feldAusgabeBeschriftung im Kern: ein Dokument trägt
          // „Name“, nicht den Eingabehinweis „Name im Depot“.
          const beschriftung = (typeof u.ausgabeLabel === 'string' && u.ausgabeLabel) ? u.ausgabeLabel : u.label;
          if (typeof beschriftung === 'string' && beschriftung) raus[s.id + '.' + f.id + '/' + u.id + '.label'] = beschriftung;
          // Die kurze Beschriftung auch unter ihrer eigenen Kennung, wie beim Feld: sonst kann ein Sprachmodul sie in der Lese-App nicht übersetzen.
          if (typeof u.ausgabeLabel === 'string' && u.ausgabeLabel) raus[s.id + '.' + f.id + '/' + u.id + '.ausgabeLabel'] = u.ausgabeLabel;
          for (const o of optionen) raus[s.id + '.' + f.id + '/' + u.id + '/' + o.wert + '.label'] = o.label;
        }
        // Die Unterangaben am Chip (Schema 109), Kennungen wie im Kern (_textsatzFeldFuellen, Vorsatz „chip-“): die Lese-App zeigt sie hinter der Zeile.
        for (const a of (f.chipAngaben || [])) {
          if (!a || typeof a.id !== 'string') continue;
          const stamm = s.id + '.' + f.id + '/chip-' + a.id;
          if (typeof a.label === 'string' && a.label) raus[stamm + '.label'] = a.label;
          for (const o of (a.optionen || [])) if (o && typeof o.wert === 'string' && typeof o.label === 'string') raus[stamm + '/' + o.wert + '.label'] = o.label;
        }
      }
    }
    if (typeof s.einfuehrungstext === 'string' && s.einfuehrungstext.trim()) raus[s.id + '.einfuehrungstext'] = s.einfuehrungstext;
  }
  /* Die Angaben eines Medikaments (Feldregister, 04.12.2026): Eigenschaften des Chips, keine Unterfelder. Die Lese-App zeigt sie mit
     ihrer Beschriftung unter der Kennung des Kerns (MEDIKATION_REGISTER_KENNUNG/<name>.label), derselben Quelle wie am Bildschirm des Kerns. */
  for (const [id, name] of Object.entries(V.MEDIKATION_REGISTER_ANGABEN || {})) {
    raus[V.MEDIKATION_REGISTER_KENNUNG + '/' + name + '.label'] = V.medikationAngabeText(id);
  }
  /* Das Personenregister (01.12.2026): die Lese-App zeigt es als Feld `menschen` des Bereichs people, beschriftet unter dem Kern-Stamm
     `menschenRegister` (MENSCHEN_REGISTER_FELD, _textsatzFeldFuellen). Ohne diese Kennungen verwürfe sie die Übersetzungen der
     Unterfelder als „unbekannt“ und zeigte in jeder anderen Sprache die deutschen Beschriftungen. */
  const register = V.MENSCHEN_REGISTER_FELD;
  if (!register || !Array.isArray(register.unterFelder)) {
    throw new Error('MENSCHEN_REGISTER_FELD im Kern nicht gefunden — Form geändert? Nicht raten, nachsehen.');
  }
  if (typeof register.label === 'string' && register.label) raus['menschenRegister.label'] = register.label;
  for (const u of register.unterFelder) {
    if (!u || typeof u.id !== 'string') continue;
    if (typeof u.label === 'string' && u.label) raus['menschenRegister/' + u.id + '.label'] = u.label;
    if (typeof u.ausgabeLabel === 'string' && u.ausgabeLabel) raus['menschenRegister/' + u.id + '.ausgabeLabel'] = u.ausgabeLabel;
    for (const o of (u.optionen || [])) {
      if (o && typeof o.wert === 'string' && typeof o.label === 'string') raus['menschenRegister/' + u.id + '/' + o.wert + '.label'] = o.label;
    }
  }
  /* Namen der Codelisten-Einträge (U2-ADR-480): dieselben Kennungen `codeliste:<systemId>/<Code>.anzeige`, die der Kern kennt. Die Lese-App
     zeigt einen codierten Chip in der Sprache der Leserin; ohne diese Kennungen verwürfe sie das Sprachmodul-Stück als „unbekannt“.
     Abgeleitet aus tools/textsatz-codelisten-daten.js (keine Handliste); der Wert ist der deutsche Name als Beleg. */
  const { TEXTSATZ_DE_CODELISTEN, TEXTSATZ_EN_CODELISTEN } = require(path.join(__dirname, 'textsatz-codelisten-daten.js'));
  const listen = {};
  for (const f of fs.readdirSync(path.join(REPO, 'code-listen')).filter((n) => n.endsWith('.json'))) {
    const l = JSON.parse(fs.readFileSync(path.join(REPO, 'code-listen', f), 'utf8'));
    listen[l.systemId] = l;
  }
  for (const k of Object.keys(TEXTSATZ_EN_CODELISTEN).sort()) {
    let wert = TEXTSATZ_DE_CODELISTEN[k];
    if (typeof wert !== 'string') {
      const m = /^codeliste:([^/]+)\/(.+)\.anzeige$/.exec(k);
      const e = m && listen[m[1]] && (listen[m[1]].daten || []).find((d) => d.code === m[2]);
      wert = e && e.anzeigeName;
    }
    if (typeof wert !== 'string' || !wert) throw new Error('Codelisten-Kennung ohne deutschen Beleg: ' + k);
    raus[k] = wert;
  }
  return raus;
}

function region(kennungen) {
  return [
    BEGIN,
    '/* Wörtlicher Auszug aus AB_WERK_TEXTSATZ_DE.texte im Kern — nur die Kennung-Formen, die die',
    '   Lese-App rendert: Sektor-Label (<id>.label), Sektions-Label (<sektorId>#<sektionId>.label),',
    '   Feld-Label (<sektorId>.<feldId>.label), Optionen (<sektorId>.<feldId>[/<unterfeld>]/<wert>.label),',
    '   Unterfeld-Label (<sektorId>.<feldId>/<unterfeld>.label), Einführungstext (<id>.einfuehrungstext),',
    '   Codelisten-Name (codeliste:<systemId>/<Code>.anzeige), Kartentitel (feldgruppe.<id>.label).',
    '   Der SCHLÜSSELRAUM ist der Zweck dieser Tabelle —',
    "   `_textsatzKennungBekannt()` fragt nur `hasOwnProperty`, die Werte sind das deutsche",
    '   Original als Beleg, nicht als eigener Konsument. */',
    'const TEXTSATZ_EINGEBAUT_LESEN = Object.freeze(' + JSON.stringify(kennungen, null, 2) + ');',
    ENDE,
  ].join('\n');
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0) throw new Error('TEXTSATZ_EINGEBAUT_LESEN-Marker fehlen in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const kennungen = kennungenAusKern();
  console.log('build-textsatz-eingebaut-lesen: ' + Object.keys(kennungen).length + ' Kennungen aus dem Kern gelesen.');
  const neuRegion = region(kennungen);
  const q = fs.readFileSync(LESEN, 'utf8');
  const neu = regionErsetzen(q, neuRegion, path.basename(LESEN));
  if (neu === q) {
    console.log('build-textsatz-eingebaut-lesen: kein Drift — die Lese-App kennt dieselben Kennungen wie der Kern.');
    return;
  }
  if (check) {
    console.error('build-textsatz-eingebaut-lesen: DRIFT — vivodepot-lesen.html (TEXTSATZ_EINGEBAUT_LESEN-Region)');
    console.error('  Abhilfe: node tools/build-textsatz-eingebaut-lesen.js');
    process.exit(1);
  }
  fs.writeFileSync(LESEN, neu);
  console.log('build-textsatz-eingebaut-lesen: Region geschrieben.');
}

if (require.main === module) main();
module.exports = { kennungenAusKern, region, regionErsetzen, BEGIN, ENDE, KERN, LESEN };
