#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   kern-inventur.js — die Sperre: was im Kern fest steht und in Module oder Templates gehört, kommt nicht hinein
   ────────────────────────────────────────────────────────────────────────────
   Grundsatz (19.12. und 22.12.2026: „Absolut alles und draußen bleibt.“): Der Kern trägt nur Struktur. Gestaltung, Sprache,
   Rechtsraum, Inhalte, Formate und Listen, die Module benennen, kommen aus Modulen und Templates.

   KERN ist jede versionierte .html-, .htm-, .js-, .mjs-, .cjs-, .css-, .svg- und .webmanifest-Datei und jede manifest.json,
   außer in den Ordnern AUSSER_ORDNER und außer NICHT_KERN; in den Ordnern der Quelldateien (QUELL_ORDNER) jede Datei. Eine neue Datei oder ein neuer Ordner ist damit von selbst Kern.
   Gezählt wird Code ohne Kommentare, auch in erzeugten Regionen (NAME:BEGIN … NAME:END). Eine leere Region (null, [], {})
   zählt 0. Eine Listen-Region zählt nur als Modul-Liste. Ein Platz AB_WERK_…, den erst der Bau aus dem Rezept füllt, ist in der
   Quelle leer: trägt er etwas, ist jede seiner Zeilen eine Fundstelle (inhalte), auch wenn dort nur Kennungen stehen.

   Klassen (Musterzählung, heuristisch), alle scharf. Gezählt wird jede Fundstelle, auch mehrere auf einer Zeile; nur Modul-Listen,
   PDF-Konstanten und lange Zeilen zählen als ganze Zeile:
     gestaltung   CSS-Deklarationen mit Literal (Farbe, Maß, Rundung, Abstand, Schrift, Schatten, Ebene, Dauer, Deckkraft, Token
                  mit Wert) in <style>, style="…", .style.x = …, cssText; Farben in Skript; PDF-Aufrufe und PDF-Konstanten mit
                  Zahl; Farbattribute; Marke (Adresse oder Name des Produkts); Farben in Webmanifesten; lange Zeilen mit Bild,
                  Schrift oder Bibliothek; je eingebettete Bibliothek eine Fundstelle (s. BIBLIOTHEK). Dazu jede Angabe nur mit Schlüsselwort oder Zahl (display: flex, margin: 0).
                  Im Skript auch Umbruchgrenzen, gezeichnete SVG-Formen, Zahlen an einem Namen für Abstand oder Schrift, Kontrastgrenzen,
                  Bildpunkte je QR-Modul und Blattformate, s. UMBRUCH.
                  Einzige Ausnahme ist die Sichtbarkeits-Mechanik, s. sichtbarkeitsMechanik.
     sprache      Zeile mit natürlichsprachigem Text (deutsch, englisch), auch als Rückfall neben einem Textschlüssel und als
                  Fehlertext; einzelnes Wort als Beschriftung; Sprachcode als feste Angabe; Name und Beschreibung in
                  Webmanifesten. Ein leerer Wert und lang="und" (Sprache unbestimmt) zählen nicht.
                  Dazu die Grammatik einer Sprache: ein Satz aus festen Teilen und einer Angabe (satz-aus-teilen), Einzahl und Mehrzahl
                  über === 1 statt über die Mehrzahlregel der Sprache (zahlform), eine Aufzählung mit festem Komma statt über listed
                  (Text) oder listedAsData (Angabe in einer Datei) (feste-aufzaehlung), die Sprache einer Seite ohne ihre Schreibrichtung.
     rechtsraum   Gesetze und §, Behörden, landesgebundene Dokumente, Formate, Verfahren und Kennungen, Ländercode im Vergleich;
                  feste Altersgrenzen und Fristen in Tagen, Wochen, Monaten oder Jahren, s. fristen; Tabellen je Land.
     inhalte      Bereichs-, Feld-, Dokumentart- und Lebenslage-Kennungen; Bereichs-Vergleiche; nach der Form: Zeilen mit
                  `kennung` als Literal und ein Modul (`modulTyp`) als feste Konstante; Codelisten; lange Zeilen mit Daten; Felder
                  und Bereiche ohne Anführungszeichen (d.identity.x, Schlüssel eines Objekts), s. namenImCode; Wortlisten und der
                  Aufbau eines Dokuments, s. inhaltDerDeklaration; jede Datendatei neben den Quelldateien.
     formate      Zeilen in Format- und Zuordnungstabellen (…_FORMATE, …_MAPPING, …_ZUORDNUNG, …_ABBILDUNG) und Zeilen mit einer
                  Fachadresse (Normgeber, Register, urn:). In Tabellen: Name, Schlüssel, Literale. Dazu jeder Aufruf eines Formats
                  mit seinem Namen statt über die Rolle, s. inhaltAnZeichen.
     modul-listen Einträge in erzeugten Listen, die Module benennen (Regionen …-KERN, ABWERK-…, REZEPT-FINGERABDRUECKE-…,
                  SCHUTZ-SCHLUESSEL-…, ZUSICHERUNGS-SCHLUESSEL…, …AUSGELIEFERT…, …_BEKANNT außer AB_WERK_…) und Zeilen in
                  Deklarationen, die Module oder Marken aufzählen. Je Zeile.
     format-code  jede Deklaration der obersten Ebene, die ein bestimmtes Format oder ein bestimmtes Dokument kennt, eine Fundstelle je
                  Deklaration, s. formatCode.
     modul-kennung  die Kennung eines Eintrags, die ein Modul desselben Stands vergibt (Format, Assistent, Feld, Lebenslage, Motor), fest im
                  Kern. Gelesen aus den Modulen, keine Liste, s. KENNUNGS_ARTEN. Bestand als Grundlinie, die nur sinkt.
   Die Muster stehen hier im Werkzeug. Die Bereichs-Kennungen kommen aus bereiche/bereiche.json, s. BEREICHE_FRUEHER.

   FINGERABDRUCK je Fundstelle: Hash aus Klasse, Datei und gefundenem Inhalt, Leerraum normalisiert (color: #ff0000, der Text, die
   Kennung). Ohne Zeile, Gruppe und Selektor: Wer den Code neben einem Inhalt ändert oder den Inhalt in derselben Datei verschiebt,
   bleibt grün; ein anderer Inhalt ist neu, ebenso derselbe ein weiteres Mal oder in einer anderen Kerndatei.

   BIBLIOTHEK: ein Skriptblock hinter einem Marker @vd-lib (status="inline"). Er zählt als genau eine Fundstelle mit dem Namen der
   Bibliothek; sein Inhalt wird nicht nach Mustern durchsucht. Bedingung ist der Nachweis im SBOM desselben Stands: Name, Fassung und
   SHA-256 des ganzen Blocks. Ein Update mit nachgezogenem SBOM bleibt damit grün. Rot sind: kein passender Nachweis, eine
   weitere Bibliothek oder Kopie, und ein anderer Inhalt bei gleicher Fassung, auch mit nachgezogenem SBOM.

   Im Ordner bibliotheken/ ist <name>.js kein Kern, wenn das SBOM desselben Stands Name und SHA-256 nachweist; sonst zählt sie wie
   Kern. Eine Bibliothek, die der Stand davor nicht trägt, ist auch mit eigenem SBOM-Eintrag ein neuer Fund.
   Trägt der Skriptblock im Kern nur den Platz dafür, zählt er 0; kehrt der Text der Bibliothek zurück, ist das ein neuer Fund.

   ZWEI PRÜFUNGEN
     1 --gegen <ref>: misst zwei Stände mit diesem Werkzeug. Ein Fingerabdruck, der im neuen Stand öfter vorkommt als im alten,
       ist rot. Die Grundlinie spielt dabei keine Rolle; sie anzuheben hilft nicht.
     2 Grundlinie (tools/kern-inventur-grundlinie.json): je Klasse × Datei × Gruppe die Zahl und ein Sammel-Hash (Summe der
       Fingerabdrücke, unabhängig von der Reihenfolge). Sie gilt auch, wo kein git liegt. Rot, sobald Zahl oder Sammel-Hash
       einer Datei abweicht, auch beim Tausch in derselben Gruppe. Gruppe ist die umschließende Deklaration auf oberster Ebene,
       „<style>“ für Stilblöcke, „(markup)“ für HTML, „R:<name>“ in einer Region. Ziel je Klasse: 0.

   Aufruf:
     node tools/kern-inventur.js                          → gegen die Grundlinie; Exit 0 grün, 1 rot; Summen je Klasse
     node tools/kern-inventur.js --gegen <ref>            → Arbeitsbaum gegen <ref>; dazu --index (gestagter Stand; bei einem Merge
                                                            zählt auch der zweite Elternteil) oder --rev <ref>
     … --gegen <ref> --rev <ref> --ab-sperre              → liegt <ref> vor dem Commit, der diese Sperre einführt, zählt ab diesem
     … --gegen sperre --rev <ref>                         → alles seit dem Commit, der diese Sperre einführt
     node tools/kern-inventur.js --grundlinie-schreiben   → schreibt den Ist-Stand, nur wenn --gegen HEAD nichts Neues findet
     node tools/kern-inventur.js --bericht <datei.tsv>    → jede Fundstelle: Klasse, Datei, Zeile, Gruppe, Art, Auszug, Abdruck
     … --repo <pfad>                                      → einen anderen Baum messen (gegen dessen Grundlinie)
   Exit 2: nicht messbar (Stand fehlt, kein git) — nie grün.
   GRENZE: Die Muster bleiben eine Heuristik. Eine Wortliste, die weder ihrem Namen nach noch in einem Modul eine ist, bleibt grün, ebenso der Aufbau eines
   Dokuments unter einem Namen, den kein Modul nennt, ein Format, dessen Name über eine Variable kommt, ein Land mit drei Buchstaben und Länder in einem Text
   am Stück ('DE,AT,CH'). Ebenso ein Wort in einem zusammengesetzten Text ohne Bindestrich, Einheit oder Trennzeichen, das keine der übrigen Formen hat,
   und Postleitzahl und Ort in fester Folge über zwei Anweisungen. Die Datei-Prüfung liest Namen, nicht Inhalte: was in einer bekannten Datei oder in einer .md steht, zählt nicht. Ein zerlegter Text zählt, wenn feste Teile mit +, concat oder join verbunden sind (s. zusammengesetzt);
   über Variablen oder Umkehren zerlegt bleibt er grün, ebenso ein Zeichencode aus einer Rechnung (feste Zahlen zählen, s. zeichencodes). Feldnamen aus einem einzigen Wort (street, name) zählen
   nur an einem Bereichsobjekt (s. einzelnamen), nicht an einem Eintrag einer Liste oder an einer Person.
   Einzelne Wörter findet die Klasse sprache nur mit den Buchstaben A bis Z und Umlauten; ein französisches oder griechisches Einzelwort
   bleibt grün. format-code liest Namen: eine Funktion ohne Formatwort in Name und Rumpf bleibt grün,
   ebenso mehr Zeilen in einer Funktion, die schon zählt. Eine Zahl an einem anderen Namen als denen in MASS_NAME bleibt grün: ob
   sie eine Anzeige misst oder eine Grenze setzt, steht nicht in ihrer Form. Ebenso eine Altersgrenze oder Frist ohne ein Wort dafür im
   Namen (a > 16, const SCHWELLE = 18, if (a === 18)): 14, 18 und 21 zählen im Größenvergleich auch so, jede andere Zahl sieht aus wie eine
   Länge oder ein Zähler. Auch eine Frist in Stunden oder Minuten bleibt grün, und ein Jahr als Grenze (JAHR_MIN = 1900).
   Probe: tests/kern-inventur-ratsche.test.js.
   ════════════════════════════════════════════════════════════════════════════ */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('./lib/ohne-git-umgebung.js');
const { LEITFADEN_DATEI } = require('./build-styleguide-klassen.js');
const { vdLibsInline } = require('./sbom-pflegen.js');
const { SOURCE_DIR, provenSources } = require('./core-assemble.js');
const { literalFindings, CLASS: LITERALS } = require('./core-literals.js');   // the closed list of all literals

const REPO = path.join(__dirname, '..');
const GRUNDLINIE_REL = 'tools/kern-inventur-grundlinie.json';
const BEREICHE_REL = 'bereiche/bereiche.json';
const SBOM_REL = 'vivodepot.sbom.cdx.json';
/* Alle Felder und Unterfelder mit ihrer Kennung, erzeugt aus den Bereichs-Modulen. Öffentlich: im öffentlichen Zuschnitt misst die Sperre dasselbe. */
const KATALOG_REL = 'bereiche/feldkatalog.json';
/* Marke in der Grundlinie. Der erste Commit, der sie trägt, ist der Beginn der Sperre (--ab-sperre, --gegen sperre). */
const SPERRE = 'fingerabdruck-2026-12-22';

/* ── Was ist Kern ────────────────────────────────────────────────────────── */
const AUSSER_ORDNER = Object.freeze(['tests', 'tools', 'docs', 'scripts', 'hooks', 'examples', '.github', 'bereiche', 'code-listen']);
/* Kein Kern: der aus der App erzeugte Leitfaden (seinen Namen nennt sein Erzeuger) und die Prüfkonfiguration. */
const NICHT_KERN = (rel) => rel === LEITFADEN_DATEI || /^playwright\.config(?:\.[\w-]+)?\.js$/.test(rel);
const KERN_ENDUNG = /\.(?:html?|[mc]?js|css|svg|webmanifest)$|(?:^|\/)manifest\.json$/;
/* Datendateien (24.12.2026): in den Ordnern der Quelldateien, der Dienste und in der Wurzel liegt nur Code. Jede andere Datei dort ist eine Fundstelle
   (inhalte, datendatei), auch eine reine JSON-Datei. Was heute dort liegen muss, steht hier mit Namen; Text für Menschen (.md) zählt nicht.
   `sprachen/<Sprache>.json` ist der Platz, an dem ein Dienst seine Sprachmodule liest: eine weitere Sprache braucht keinen Eintrag. */
const QUELL_ORDNER = /^(?:checks|crypto|formats|migrations|outputs|transfers)\//;
/* A dot file in the root sets up git, Node or the CI and is never delivered. The rule needs no names; one that a kernel file names is a finding (datenFunde). */
const PUNKTDATEI = /^\.[a-z][\w.-]*$/;
const DATEN_BEKANNT = new Set(['CITATION.cff', 'LICENSE', 'Makefile', 'OFL.txt', 'THIRD_PARTY_LICENSES',
  'funding.json', 'logo.png', 'package-lock.json', 'package.json', 'publiccode.yml', 'vivodepot.html.sha256', 'vivodepot.sbom.cdx.json',
  'abholen/gegenstellen/eu-health-data-api.json', 'abholen/gegenstellen/smart-launcher-r4.json', 'abholen/gegenstellen/verzeichnis.json',
  'pages/.nojekyll', 'share/betrieb.json', 'share/favicon.png', 'share/marke.json']);
const SPRACHPLATZ = /^(?:abholen|pod|share|share\/austausch)\/sprachen\/(?:[a-z]{2,3}(?:-[A-Za-z]{2,4})?|verzeichnis)\.json$/;
const istDatendatei = (rel) => {
  if (QUELL_ORDNER.test(rel)) return !/\.[mc]?js$/.test(rel);
  const i = rel.indexOf('/');
  return !(i > 0 && AUSSER_ORDNER.includes(rel.slice(0, i))) && !KERN_ENDUNG.test(rel) && !/\.md$/.test(rel) && !PUNKTDATEI.test(rel) && !DATEN_BEKANNT.has(rel) && !SPRACHPLATZ.test(rel);
};
/* Ein Verzeichnis der Quelldateien ist keine Datendatei, solange sein Text Zeichen für Zeichen die eigene Neuschrift aus Name und Prüfsumme ist: ein
   weiteres Feld, ein doppelter Schlüssel, ein anderer Typ oder eine Bemerkung im Leerraum ist ein Fund. Ob es jede genannte Datei gibt, s. verzeichnisFunde. */
function istVerzeichnis(rel, text) {
  const v = QUELL_VERZEICHNISSE.find((x) => x.liste === rel);
  if (!v) return false;
  try {
    const { files, blocks } = JSON.parse(text);
    if (v.bloecke ? !Array.isArray(blocks) || !blocks.every((b) => v.bloecke.test(b.path) && /^[A-Z][A-Z0-9_]*$/.test(b.mark) && /^[0-9a-f]{64}$/.test(b.sha256)) : blocks !== undefined) return false;
    return files.every((f) => typeof f[v.name] === 'string' && v.form.test(f[v.name]) && /^[0-9a-f]{64}$/.test(f.sha256))
      && new Set(files.map((f) => f[v.name])).size === files.length
      && text === JSON.stringify({ modulTyp: v.modulTyp, files: files.map((f) => ({ [v.name]: f[v.name], sha256: f.sha256 })),
        ...(v.bloecke ? { blocks: blocks.map((b) => ({ path: b.path, mark: b.mark, sha256: b.sha256 })) } : {}) }, null, v.einzug) + '\n';
  } catch (_) { return false; }
}
const verzeichnisPfade = (rel, { files, blocks }) => [...files.map(QUELL_VERZEICHNISSE.find((v) => v.liste === rel).pfad), ...(blocks || []).map((b) => b.path)];
function verzeichnisFunde(stand) {
  const fund = (v, inhalt) => ({ klasse: 'inhalte', datei: v.liste, nr: 1, gruppe: 'Datei ' + v.liste, art: 'datendatei', auszug: normal(inhalt).slice(0, 160), abdruck: abdruckVon('inhalte', v.liste, inhalt) });
  return QUELL_VERZEICHNISSE.flatMap((v) => {
    const text = stand.lesen(v.liste);
    if (text === null || text === undefined) return [];
    if (!istVerzeichnis(v.liste, text)) return istKerndatei(v.liste) ? [] : [fund(v, text)];   // eine Kerndatei misst messenText
    const daten = JSON.parse(text);
    return verzeichnisPfade(v.liste, daten).filter((p) => stand.lesen(p) == null).map((p) => fund(v, 'nennt eine Datei, die es nicht gibt: ' + p))
      .concat(daten.files.map(v.pfad).filter((p) => stand.lesen(p) != null && !NENNT_STANDARD(stand.lesen(p))).map((p) => fund(v, 'ohne Kopfzeile „Standard:“ oder „Eigenes Format:“: ' + p)));
  });
}
/* Wörter in den bekannten Datendateien der Dienste: ein Wort allein ("freigabe") oder neben einem Platzhalter ("{name}-vorlage"). Ein Name, eine Adresse und
   ein Schlüsselwort des Moduls (modulTyp) sind keine; die Datei der Marke ist ein Modul. */
const DIENST_DATEN = /^(?:share|abholen|pod)\/.*\.json$/;
function datenFunde(stand) {
  const aus = [];
  const punkte = stand.punktdateien ? stand.punktdateien() : [];
  if (punkte.length) for (const kern of stand.dateien.keys()) {
    if (artVon(kern) === 'daten' || BIBLIOTHEK_DATEI.test(kern)) continue;
    const text = stand.lesen(kern) || '';
    for (const rel of punkte) if (["'", '"', '`', '/'].some((z) => new RegExp(z + rel.replace(/\./g, '\\.') + '[\'"`?#]').test(text))) aus.push({ klasse: 'inhalte', datei: rel, nr: 1, gruppe: 'Datei ' + rel, art: 'datendatei', auszug: 'gelesen von ' + kern, abdruck: abdruckVon('inhalte', rel, kern) });
  }
  for (const rel of [...DATEN_BEKANNT].filter((p) => DIENST_DATEN.test(p) && p !== 'share/marke.json')) {
    const text = stand.lesen(rel); let wurzel; if (text == null) continue; try { wurzel = JSON.parse(text); } catch (_) { continue; }
    const gehe = (x, name) => {
      if (Array.isArray(x)) { for (const y of x) gehe(y, name); return; }
      if (x && typeof x === 'object') { for (const [k, y] of Object.entries(x)) gehe(y, k); return; }
      if (typeof x !== 'string' || name === 'modulTyp' || (rel.startsWith('abholen/gegenstellen/') && STANDARD_ABFRAGE.test(x))) return;
      if (/\{\w+\}/.test(x) ? /[A-Za-zÄÖÜäöüß]{3,}/.test(x.replace(/\{\w+\}/g, ' ').replace(/https?:\S+/g, '')) : DATEI_WORT.test(x))
        aus.push({ klasse: 'sprache', datei: rel, nr: 1 + text.slice(0, Math.max(0, text.indexOf(JSON.stringify(x)))).split('\n').length - 1, gruppe: 'Datei ' + rel, art: 'betriebsdatei', auszug: normal(x).slice(0, 160), abdruck: abdruckVon('sprache', rel, x) });
    };
    gehe(wurzel, '');
  }
  return aus;
}
const STANDARD_ABFRAGE = /^[A-Z][A-Za-z]+(?:\/\{patient\}|\?patient=\{patient\}(?:&type=https?:\/\/[\w./]+\|[\w-]+)?)$/;   // Abfrage nach FHIR: Ressource und Patientin
const DATEI_WORT = /^(?:vorlage|modul|freigabe|manifest|datei|auszug|antwort|anfrage)$/;
function istKerndatei(rel) {
  if (istDatendatei(rel)) return true;
  if (!KERN_ENDUNG.test(rel) || NICHT_KERN(rel)) return false;
  const i = rel.indexOf('/');
  return i < 0 || !AUSSER_ORDNER.includes(rel.slice(0, i));
}
const artVon = (rel) => (istDatendatei(rel) ? 'daten' : artNachEndung(rel));
const artNachEndung = (rel) => (/\.css$/.test(rel) ? 'css' : /\.[mc]?js$/.test(rel) ? 'js' : /\.webmanifest$|manifest\.json$/.test(rel) ? 'manifest' : 'html');
const KLASSEN = Object.freeze(['gestaltung', 'sprache', 'rechtsraum', 'inhalte', 'formate', 'modul-listen', 'format-code', 'modul-kennung', LITERALS]);
const normal = (text) => text.replace(/\s+/g, ' ').trim();
const LANGE_ZEILE = 5000; // eine längere Zeile zählt einmal, mit dem Abdruck der ganzen Zeile

/* ── Zeilenleser ─────────────────────────────────────────────────────────── */
const REGION = /\b([A-Z][A-Za-z0-9_-]*[A-Za-z0-9]):(BEGIN|END)\b/;
const DEKL = /^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|^(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/;

/* Öffnet „/*“ am Ende von Zeile i wirklich einen Kommentar? Ja, wenn das nächste Kommentarzeichen danach ein schließendes ist.
   Sonst (Muster, Text, gepackter Code) verschluckte der Leser alles bis zum nächsten Kommentar.
   `amAnfang`: Vor „/*“ steht auf der Zeile nichts. Dort beginnt kein Muster und kein Text; der Kommentar reicht bis zum ersten
   schließenden Zeichen, auch wenn darin ein Pfad wie code-listen/*.json steht. */
function kommentarOffen(zeilen, i, amAnfang = false) {
  for (let k = i + 1; k < zeilen.length; k++) {
    const zu = zeilen[k].indexOf('*/'); const auf = amAnfang ? -1 : zeilen[k].indexOf('/*');
    if (zu < 0 && auf < 0) continue;
    return zu >= 0 && (auf < 0 || zu <= auf + 1);
  }
  return false;
}

/* Liefert je Zeile { nr, code, ctx, region, gruppe, lang }. ctx: 'style' | 'script' | 'markup' | 'manifest'.
   code ist die Zeile ohne Kommentare. region ist der Name der innersten erzeugten Region oder null. Steht ein <style>- oder
   <script>-Wechsel mitten in der Zeile, liefert sie je Teil einen Eintrag. */
function zeilenLesen(text, art = 'html') {
  const istHtml = art === 'html';
  const aus = [];
  const regionen = [];
  let ctx = art === 'css' ? 'style' : art === 'js' ? 'script' : art === 'manifest' ? 'manifest' : 'markup';
  let gruppe = art === 'css' ? '<style>' : art === 'js' ? '(oberste Ebene)' : '(markup)';
  let blockKom = false;
  let htmlKom = false;
  const zeilen = text.split('\n');
  const wechsel = (c, g) => { ctx = c; gruppe = g; blockKom = false; };

  const teil = (roh, i) => {
    if (!roh.trim()) return;
    const region = regionen.length ? regionen[regionen.length - 1] : null;
    if (roh.length > LANGE_ZEILE) {
      if (ctx === 'markup') {
        if (htmlKom) { if (!roh.includes('-->')) return; htmlKom = false; }
        if (roh.lastIndexOf('<!--') > roh.lastIndexOf('-->')) htmlKom = true;
      } else if (ctx !== 'manifest') {
        if (blockKom) { if (!roh.includes('*/')) return; blockKom = false; }
        if (/^\s*\/\//.test(roh) && ctx === 'script') return;
        if (/^\s*\/\*/.test(roh) && roh.indexOf('*/') < 0) { blockKom = true; return; }
        if (/^\s*\/\*/.test(roh) && !roh.slice(roh.indexOf('*/') + 2).trim()) return;
        if (roh.lastIndexOf('/*') > roh.lastIndexOf('*/') && kommentarOffen(zeilen, i)) blockKom = true;
      }
      const d = ctx === 'script' ? DEKL.exec(roh) : null;
      if (d) gruppe = d[1] || d[2];
      aus.push({ nr: i + 1, code: roh, ctx, region, gruppe, lang: true });
      return;
    }
    let c = roh;
    if (ctx === 'markup') {
      if (htmlKom) { const e = c.indexOf('-->'); if (e < 0) return; htmlKom = false; c = c.slice(e + 3); }
      c = c.replace(/<!--.*?-->/g, '');
      const s = c.indexOf('<!--'); if (s >= 0) { htmlKom = true; c = c.slice(0, s); }
    } else if (ctx !== 'manifest') {
      if (blockKom) { const e = c.indexOf('*/'); if (e < 0) return; blockKom = false; c = c.slice(e + 2); }
      c = c.replace(/\/\*.*?\*\//g, '');
      const s = c.indexOf('/*');
      if (s >= 0 && !/['"`][^'"`]*\/\*/.test(c.slice(0, s + 2)) && kommentarOffen(zeilen, i, !c.slice(0, s).trim())) { blockKom = true; c = c.slice(0, s); }
      if (ctx === 'script') {
        if (/^\s*\/\//.test(c)) return;
        c = c.replace(/\s\/\/\s.*$/, '');
        const d = DEKL.exec(roh);
        if (d) gruppe = d[1] || d[2];
      }
    }
    if (!c.trim()) return;
    aus.push({ nr: i + 1, code: c, ctx, region, gruppe });
  };

  for (let i = 0; i < zeilen.length; i++) {
    const roh = zeilen[i];
    const r = roh.length > LANGE_ZEILE ? null : REGION.exec(roh);
    // Die Marke steht in einem Kommentar am Zeilenanfang; Code auf derselben Zeile zählt mit.
    if (r && /^\s*(?:\/\*|<!--|\/\/)/.test(roh)) {
      if (r[2] === 'BEGIN') { regionen.push(r[1]); teil(roh, i); } else { teil(roh, i); const k = regionen.lastIndexOf(r[1]); if (k >= 0) regionen.length = k; }
      continue;
    }
    if (!istHtml) { teil(roh, i); continue; }
    if (ctx === 'markup' && !htmlKom) {
      const m = /<(style|script)\b[^>]*>/i.exec(roh);
      if (m && !new RegExp('</' + m[1] + '>', 'i').test(roh)) {
        teil(roh.slice(0, m.index), i);
        if (m[1].toLowerCase() === 'style') wechsel('style', '<style>'); else wechsel('script', '(oberste Ebene)');
        teil(roh.slice(m.index + m[0].length), i);
        continue;
      }
      // Öffnender Tag über mehrere Zeilen: ab hier gilt der neue Kontext.
      const offen = m ? null : /<(style|script)\b[^>]*$/i.exec(roh);
      if (offen) { teil(roh, i); if (offen[1].toLowerCase() === 'style') wechsel('style', '<style>'); else wechsel('script', '(oberste Ebene)'); continue; }
    } else if (ctx === 'style' || ctx === 'script') {
      const m = ctx === 'style' ? /<\/style>/i.exec(roh) : /^\s*<\/script>|<\/script>\s*$/i.exec(roh);
      if (m) {
        teil(roh.slice(0, m.index), i);
        wechsel('markup', '(markup)');
        teil(roh.slice(m.index + m[0].length), i);
        continue;
      }
    }
    teil(roh, i);
  }
  return aus;
}

/* ── Klasse gestaltung ───────────────────────────────────────────────────── */
const EIGENSCHAFT = {
  farbe: /^(color|background|background-color|background-image|border|border-(top|right|bottom|left)|border-color|outline|outline-color|fill|stroke|stop-color|accent-color|caret-color|text-decoration-color)$/,
  rundung: /^border(-(top|bottom)-(left|right))?-radius$/,
  abstand: /^(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/,
  schrift: /^(font|font-size|font-family|font-weight|letter-spacing)$/,
  schatten: /^(box-shadow|text-shadow)$/,
};
const FARBE = new RegExp('#[0-9a-fA-F]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(|(?<![\\w-])(?:white|black|red|green|blue|gray|grey|orange|yellow|navy|silver|purple|teal'
  + '|maroon|olive|lime|aqua|cyan|magenta|fuchsia|pink|brown|gold|beige|ivory|indigo|violet|crimson|coral|salmon|khaki|tan|turquoise|plum|orchid|lavender|linen|snow|wheat|sienna|chocolate|tomato'
  + '|(?:dark|light|medium|pale|deep|hot|dim|slate|royal|steel|sky|sea|forest|lawn|spring|midnight|ghost|antique|floral|misty|rosy|sandy|saddle|navajo|old|powder|cadet|cornflower|dodger|alice|corn|burly|fire|indian|blanched|lemon|papaya|peach|mint|honey|white|green|yellow|blue)'
  + '(?:red|green|blue|gray|grey|orange|yellow|purple|pink|white|smoke|cyan|slategray|slategrey|slateblue|seagreen|goldenrod|goldenrodyellow|khaki|magenta|olivegreen|orchid|salmon|turquoise|violet|violetred|rose|brown|brick|silk|wood|almond|chiffon|whip|puff|cream|dew|lace|aquamarine|springgreen|skyblue|steelblue))(?![\\w-])', 'i');
const LAENGE = /(^|[\s(,/*+-])-?(\d*\.)?\d+(px|rem|em|pt|pc|mm|cm|in|Q|vh|vw|vmin|vmax|[dsl]v[hw]|cq[whib]|ch|ex|lh|rlh)\b/;
const ANTEIL = /(^|[\s(,/])-?(\d*\.)?\d*[1-9]\d*%/;
const NEUTRALE_SCHRIFT = /VAR|inherit|initial|unset|sans-serif|serif|monospace|system-ui|ui-[a-z]+/g;

/* Jede Angabe mit einem festen Wert zählt, auch eine nur mit Schlüsselwort oder Zahl (display: flex, margin: 0). Ein fester Wert als
   Rückfall in var(--x, wert) zählt mit; eine Angabe nur aus var(…) ist Verdrahtung und zählt nicht. */
function gestaltungsArt(prop, wert) {
  const v = wert.replace(/\$\{[^}]*\}/g, 'VAR').replace(/var\(\s*--[\w-]+\s*\)/gi, 'VAR').replace(/var\(\s*--[\w-]+\s*,/gi, 'VAR( ').replace(/!important/g, '').trim();
  const art = wertArt(prop, v);
  if (art) return art;
  const fest = v.replace(/VAR/g, '').replace(/\b(?:calc|min|max|clamp)\(/g, '');
  return /[A-Za-z]|["'][^"']/.test(fest) ? 'schluesselwort' : /\d/.test(fest) ? 'zahl' : null;
}
function wertArt(prop, v) {
  if (prop.startsWith('--')) return (FARBE.test(v) || LAENGE.test(v)) ? 'token' : null;
  for (const [art, re] of Object.entries(EIGENSCHAFT)) {
    if (!re.test(prop)) continue;
    if (art === 'farbe') return FARBE.test(v) ? art : (LAENGE.test(v) ? 'mass' : null); // border: 1px solid var(--x)
    if (art === 'schrift') {
      if (prop === 'font-family') return /[a-z]/i.test(v.replace(NEUTRALE_SCHRIFT, '').replace(/[\s,'"]/g, '')) ? art : null;
      if (prop === 'font-weight') return /\b\d{3}\b|\bbold(er)?\b|\blighter\b/.test(v) ? art : null;
      return LAENGE.test(v) || (prop === 'font-size' && ANTEIL.test(v)) ? art : null;
    }
    if (art === 'schatten') return (FARBE.test(v) || LAENGE.test(v)) ? art : null;
    return LAENGE.test(v) || (art === 'rundung' && ANTEIL.test(v)) ? art : null;
  }
  // Jede weitere Eigenschaft mit festem Wert: Maße (outline, outline-offset, Randbreiten, width, min-height, max-width,
  // Umbruchgrenzen …), Ebene (z-index) und Zeilenhöhe als Zahl. Auch Werte im Schutz-Stil zählen: was ein Modul tragen
  // kann, steht nicht fest im Kern.
  if (prop === 'z-index') return /^-?\d+$/.test(v) ? 'ebene' : null;
  if (prop === 'line-height') return /^(\d*\.)?\d+$/.test(v) || LAENGE.test(v) ? 'zeilenhoehe' : null;
  if (prop === 'opacity') return /^(0?\.\d+|\d+(\.\d+)?%)$/.test(v) ? 'deckkraft' : null;
  if (/^(transition|animation)(-|$)/.test(prop)) return /(^|[\s,(])(\d*\.)?\d+m?s\b/.test(v) ? 'dauer' : null;
  if (FARBE.test(v) && /image|mask|filter|decoration|emphasis|column-rule|scrollbar-color|border|outline/.test(prop)) return 'farbe';
  if (LAENGE.test(v)) return 'mass';
  return null;
}

/* Liest CSS über Zeilen hinweg. stuecke: [{ code, z }] → { angaben: [{ prop, wert, sel, huelle, z }], koepfe: [{ text, z }] }; z ist die
   Zeile, auf der die Angabe beginnt, huelle sind die At-Regeln darum. */
function cssLesen(stuecke) {
  const angaben = []; const koepfe = []; const stapel = [];
  let puffer = ''; let start = null; let quote = null; let tiefe = 0;
  const angabe = () => {
    const m = /^(--[\w-]+|-?[a-z][a-z-]*)\s*:\s*([^]+)$/i.exec(puffer.trim());
    if (m) {
      const k = stapel.filter((x) => !x.startsWith('@'));
      angaben.push({ prop: m[1].startsWith('--') ? m[1] : m[1].toLowerCase(), wert: m[2].trim(), sel: k.length ? normal(k[k.length - 1]) : '',
        huelle: stapel.filter((x) => x.startsWith('@')).map(normal).join('\n'), z: start });
    } else if (/^@/.test(puffer.trim())) koepfe.push({ text: puffer.trim(), z: start });
    puffer = ''; start = null; tiefe = 0;
  };
  for (const { code, z } of stuecke) {
    for (let i = 0; i < code.length; i++) {
      const c = code[i];
      if (quote) { if (c === '\\') { puffer += c + (code[++i] || ''); continue; } if (c === quote) quote = null; puffer += c; continue; }
      if (c === '{') {
        const kopf = puffer.trim();
        if (kopf.startsWith('@')) koepfe.push({ text: kopf, z: start || z });
        stapel.push(kopf); puffer = ''; start = null; tiefe = 0; continue;
      }
      if (c === '}') { angabe(); stapel.pop(); continue; }
      if (c === ';' && !tiefe) { angabe(); continue; }
      if (c === '"' || c === "'") quote = c; else if (c === '(') tiefe++; else if (c === ')' && tiefe) tiefe--;
      if (!start && c.trim()) start = z;
      puffer += c;
    }
    quote = null; puffer += ' ';
  }
  angabe();
  return { angaben, koepfe };
}

/* EINZIGE AUSNAHME, die Sichtbarkeits-Mechanik (U2-ADR-473: im Gerüst bleibt, was ein- und ausblendet, sonst wäre ohne Modul
   Falsches zu sehen). Eine Regel, keine Liste von Fundstellen:
   1. display: none und visibility mit Schlüsselwort;
   2. eine andere display-Angabe, die ein display: none derselben Datei aufhebt: dasselbe oder ein allgemeineres Subjekt (dessen
      Kennungen ⊆ ihren), anderer Selektor oder andere At-Regel.
   Jedes andere display (flex, grid, block …) ordnet an und zählt. */
const VERBIRGT = (a) => a.prop === 'display' && /^none\b/i.test(a.wert);
const NUR_SICHTBAR = (a) => VERBIRGT(a) || (a.prop === 'visibility' && /^(?:hidden|visible|collapse|inherit)\b/i.test(a.wert));
const subjekte = (sel) => sel.split(',').map((s) => (s.trim().split(/\s+|>|\+|~/).filter(Boolean).pop() || '').match(/[#.][\w-]+|^[a-z][\w-]*/gi) || []);
function sichtbarkeitsMechanik(angaben) {
  const none = angaben.filter(VERBIRGT).map((a) => ({ a, subj: subjekte(a.sel).filter((x) => x.length) }));
  return (a) => NUR_SICHTBAR(a) || (a.prop === 'display' && none.some((n) => (n.a.sel !== a.sel || n.a.huelle !== a.huelle)
    && n.subj.some((ns) => subjekte(a.sel).some((s) => ns.every((x) => s.includes(x))))));
}
/* → [{ art, inhalt, z }]: Angaben mit festem Wert und Umbruchgrenzen (Maß im Kopf einer At-Regel). */
function stilFunde(stuecke) {
  const { angaben, koepfe } = cssLesen(stuecke);
  const frei = sichtbarkeitsMechanik(angaben);
  const aus = [];
  for (const a of angaben) {
    if (frei(a)) continue;
    const art = gestaltungsArt(a.prop, a.wert);
    if (art) aus.push({ art, inhalt: a.prop + ': ' + a.wert, z: a.z });
  }
  for (const k of koepfe) for (const m of k.text.matchAll(/\(\s*([a-z-]+)\s*:\s*([^()]+)\)/g)) if (LAENGE.test(m[2])) aus.push({ art: 'mass', inhalt: '@ ' + m[1] + ': ' + m[2], z: k.z });
  return aus;
}
const inlineFunde = (text) => stilFunde([{ code: text, z: true }]);

/* Sammelt die Funde einer Zeile; was sich mit einem früheren Fund überlappt, zählt nicht doppelt. */
function sammler() {
  const spannen = []; const aus = [];
  const frei = (a, b) => !spannen.some(([x, y]) => a < y && x < b);
  const dazu = (art, inhalt, a, b) => { if (!frei(a, b)) return; spannen.push([a, b]); aus.push({ art, inhalt }); };
  return {
    aus, dazu,
    alle: (code, re, art, inhalt = (m) => m[0]) => { for (const m of code.matchAll(re)) dazu(art, inhalt(m), m.index, m.index + m[0].length); },
    mehrere: (m, funde) => { const a = m.index; const b = a + m[0].length; if (!funde.length || !frei(a, b)) return; spannen.push([a, b]); aus.push(...funde); },
  };
}

/* PDF-Maße und -Farben als Konstante; Grenzen (Bytes, Anzahl, Tiefe) sind keine Gestaltung. */
const PDF_KONSTANTE = /^_?(?:[A-Z][A-Z0-9]*_)*PDF_[A-Z0-9_]+$/;
const PDF_KEINE_GESTALT = /DATA_URL|BYTES|HOECHSTZAHL|TIEFE|OPTIONEN|WINANSI|AKTION|AKTIV|PRUEFBAR/;
/* Ein Zugriff auf eine Stelle (liste[0].familie) ist kein fester Wert: eine Variable, die ihren Inhalt aus dem Modul bekommt, zählt
   nicht. Dieselbe Variable mit festem Text (Schrift, Zeichenvorrat) zählt. */
const ohneZugriff = (c) => c.replace(/(?<=[\w$)\]])\[\d+\]/g, '');
const PDF_FESTER_TEXT = /(?<=^\s*(?:(?:const|let|var)\s+)?_?(?:[A-Z][A-Z0-9]*_)*PDF_(?:[A-Z0-9]+_)*(?:SCHRIFT|FONT|FAMILIE|CMAP|ZEICHEN)[A-Z0-9_]*\s*=(?!=)[^;]*?)(['"`])(?:(?!\1)[^\\]|\\.)+\1/g;
const PDF_AUFRUF = /\.(?:setFillColor|setTextColor|setDrawColor|setFontSize|setLineWidth|setLineDash)\(\s*[\d#'"[][^)]*\)?/g;
const MARKE_ADRESSE = /https?:\/\/[^\s'"`<>)]*vivodepot[^\s'"`<>)]*|\bvivodepot\\\.(?:de|org|eu|com)\b/gi;   // 24.12.2026: auch unter fremder Adresse (…/vivodepot/…) und im Muster
const MARKE_POST = /[\w.+-]+@(?:[\w-]+\.)*vivodepot\.(?:de|org|eu|com)\b/gi;   // 24.12.2026: auch eine Post-Adresse ist die Adresse einer Marke
const MARKE_NAME = /(?:['"`>]|\btitle\s*=\s*")[^'"`<]*?([\w-]*\bVivodepot\b[\w-]*)/g;
/* Eine Schriftfamilie in einem Skript, auch in einem zusammengesetzten Text oder in JSON. */
const SCHRIFTFAMILIE = /(?:[\w -]*,\s*)+(?:sans-serif|monospace|serif|system-ui)\b/g;
/* Feste Gestaltung im Skript, die weder CSS noch Farbe ist (Befund 23.12.2026): eine Umbruchgrenze in einer Medienabfrage, die Maße einer
   gezeichneten SVG-Form, eine Zahl an einem Namen für Abstand oder Schrift, die Mindestgrenze eines Kontrasts, die Bildpunkte je
   QR-Modul, das Blattformat und eine einzelne Ersatzschrift. Nicht gezählt: 0, ein gerechneter Wert, ein Rahmen, dessen Zahlen aus dem
   Modul kommen (viewBox="0 0 ' + raster), und eine Abfrage ohne Maß (prefers-color-scheme). */
const UMBRUCH = /\(\s*(?:min|max)-(?:width|height)\s*:\s*[\d.]+(?:px|r?em)\s*\)/g;
const SVG_FORM = /<(?:svg|g|path|circle|ellipse|rect|line|polyline|polygon)\b[^<>]*?\s(?:viewBox|d|points|x[12]?|y[12]?|c[xy]|r[xy]?|width|height|stroke-width|opacity|transform)=\\?"[A-Za-z(]?[\s\d.,-]*[1-9][^"'`<>]*\\?"[^<>]*>?/g;
const MASS_NAME = /(?<![\w$.])(?:rand|abstand|luft|einzug|radius|schrift|schrift(?:grad|groesse|hoehe)|zeilen(?:hoehe|abstand)|margin|padding|gap|fontSize|lineHeight)\s*=\s*(?!0(?![.\d]))\d+(?:\.\d+)?(?=\s*[,;)]|\s*$)/gi;
const KONTRAST_GRENZE = /\b\w*KONTRAST\w*\s*=\s*\d+(?:\.\d+)?/g;
const QR_BILDPUNKTE = /\.createDataURL\(\s*\d+/g;
const BLATTFORMAT = /\bformat\s*:\s*(['"])(?:a\d|letter|legal)\1/gi;
const ERSATZSCHRIFT = /(['"`])(?:sans-serif|serif|monospace|system-ui)\1/g;
const mitArt = (vor, funde) => funde.map((f) => ({ art: vor + f.art, inhalt: f.inhalt }));
function gestaltung(z) {
  if (z.ctx === 'style') return z.stil || [];
  const c = z.code;
  const s = sammler();
  if (z.ctx === 'manifest') {
    s.alle(c, /"(?:theme_color|background_color)"\s*:\s*"(?!\s*")[^"]*"|"[^"]*#[0-9a-fA-F]{3,8}"/g, 'manifest-farbe');
    s.alle(c, /data:image[^"]*|"[^"]+\.(?:png|svg|ico|webp)"/g, 'manifest-bild');
    s.alle(c, /"[^"]*\bVivodepot\b/g, 'marke-name', () => 'Vivodepot');
    return s.aus;
  }
  for (const m of c.matchAll(/style\s*=\s*(\\?["'])(.*?)\1/g)) s.mehrere(m, mitArt('inline-', inlineFunde(m[2])));
  if (z.ctx === 'markup') {
    for (const m of c.matchAll(/<style\b[^>]*>(.*?)<\/style>/gi)) s.mehrere(m, inlineFunde(m[1]));
    s.alle(c, /\b(?:fill|stroke|stop-color|color|content|bgcolor)\s*=\s*["']#[0-9a-fA-F]{3,8}["']/g, 'markup-farbe');
  } else {
    for (const m of c.matchAll(/\.style\.([a-zA-Z]+)\s*=\s*(['"`])([^'"`]*)\2/g)) {
      if (m[1] !== 'cssText') s.mehrere(m, mitArt('js-', inlineFunde(m[1].replace(/[A-Z]/g, (x) => '-' + x.toLowerCase()) + ': ' + m[3])));
    }
    for (const m of c.matchAll(/setProperty\(\s*(['"`])([\w-]+)\1\s*,\s*(['"`])([^'"`]*)\3/g)) s.mehrere(m, mitArt('js-', inlineFunde(m[2] + ': ' + m[4])));
    for (const m of c.matchAll(/cssText\s*\+?=\s*(['"`])([^'"`]*)\1/g)) s.mehrere(m, mitArt('js-', inlineFunde(m[2])));
    s.alle(c, /['"`]#[0-9a-fA-F]{3,8}['"`]/g, 'js-farbe', (m) => m[0].slice(1, -1));
    s.alle(c, /\b(?:rgba?|hsla?)\(\s*\d[^)]*\)?/g, 'js-farbe');
    if (PDF_KONSTANTE.test(z.gruppe) && !PDF_KEINE_GESTALT.test(z.gruppe) && !/^\s*(?:for|if|else|while|return)\b/.test(c) && /[[{(:=,\s]-?(\d*\.)?\d+\s*([,\])};]|$)/.test(ohneZugriff(c.replace(/(['"`]).*?\1/g, '')))) s.dazu('pdf-konstante', c, 0, c.length);
    if (PDF_KONSTANTE.test(z.gruppe) && !PDF_KEINE_GESTALT.test(z.gruppe)) s.alle(c, PDF_FESTER_TEXT, 'pdf-konstante');
    s.alle(c, PDF_AUFRUF, 'pdf');
    for (const [art, re] of [['umbruch', UMBRUCH], ['svg-form', SVG_FORM], ['mass', MASS_NAME], ['kontrast', KONTRAST_GRENZE], ['qr-bildpunkte', QR_BILDPUNKTE], ['blattformat', BLATTFORMAT], ['schriftfamilie', ERSATZSCHRIFT]]) s.alle(c, re, art);
  }
  if (z.ctx !== 'manifest') s.alle(c, SCHRIFTFAMILIE, 'schriftfamilie', (m) => m[0]);
  s.alle(c, MARKE_ADRESSE, 'marke-adresse');
  s.alle(c, MARKE_POST, 'marke-adresse');
  s.alle(c, MARKE_NAME, 'marke-name', (m) => m[1]);
  return s.aus;
}

/* ── Klasse sprache ──────────────────────────────────────────────────────── */
const LITERAL = /(['"`])((?:(?!\1)[^\\]|\\.)*?)\1/g;
function natuerlich(t) {
  return /^[A-ZÄÖÜ][a-zäöüß]+[ ,][^]*[a-zäöüß]{2,}/.test(t) || (/[äöüß]/.test(t) && / [a-zäöüßA-ZÄÖÜ]{2,}/.test(t)) || satz(t);
}
/* Ein Satz ohne Großbuchstaben am Anfang und ohne Umlaut: mindestens drei Wörter, davon zwei Funktionswörter derselben Sprache. */
const WOERTER_EN = /^(the|a|an|is|are|was|were|not|please|your|you|of|for|with|and|or|this|that|cannot|can|must|no|to|in|on|has|have|been|be|it|by|from|at|only|could|will)$/i;
const WOERTER_DE = /^(der|die|das|ein|eine|einen|einer|ist|sind|war|nicht|bitte|ihr|ihre|sie|von|mit|und|oder|dieser|diese|dieses|kein|keine|muss|im|in|zu|zum|zur|auf|aus|hat|wird|werden|den|dem|des|als|bei|nur|noch|konnte|kann)$/i;
function funktionswoerter(t, muster) { const w = t.split(/[^A-Za-zÄÖÜäöüß]+/).filter(Boolean); return w.length >= 3 ? w.filter((x) => muster.test(x)).length : 0; }
function satz(t) {
  if (t.length > 2000 || !/^[^<>{}=;]*$/.test(t) || !/[a-zäöüß]{2,} [A-Za-zÄÖÜäöüß]{2,}/.test(t)) return false;
  return funktionswoerter(t, WOERTER_EN) >= 2 || funktionswoerter(t, WOERTER_DE) >= 2;
}
const englisch = (t) => !/[äöüß]/i.test(t) && funktionswoerter(t, WOERTER_EN) >= 2 && funktionswoerter(t, WOERTER_EN) > funktionswoerter(t, WOERTER_DE);
const INTERN_MELDUNG = /\bthrow\b|console\.|Error\(|\bassert/;
const RUECKFALL = /STRINGS\s*&&|STRINGS\.|\|\|\s*['"`]|\?\?\s*['"`]|Text\(\s*['"][\w.:#-]+['"]\s*,|_\w*[tT]ext\w*\(|data-i18n|data-text|data-t=|data-t-[a-z-]+=/;
/* Ein einzelnes Wort zählt, wo es eine Beschriftung ist: zwischen zwei Tags, an einer Textstelle, als Rückfall. */
const WORT = '(?:[A-ZÄÖÜ][a-zäöüß]{2,}(?:-[A-ZÄÖÜa-zäöüß]{2,})*|[A-ZÄÖÜ]{3,})[.:!?…]?';
/* Dazu (23.12.2026): ein kleingeschriebenes Wort zwischen zwei Tags im Markup; ein Wort hinter oder vor einem Trenner oder Leerzeichen am
   Rand eines Literals (' · Lesen', 'Assistent '); ein Text mit Platzhalter ('Gespeichert: {feld}'); ein fester Dateiname ('Antrag.pdf');
   eine Beschriftung neben ihrem Schlüssel in einer Liste (['abschnitteJson', 'Abschnitte']). */
const WORT_KLEIN_TAG = />\s*([a-zäöüß]{3,})\s*(?=<\/)/g;
/* Wörter des HTTP-Protokolls (RFC 9110, RFC 6750, RFC 9449) sind keine Beschriftung; nur in den zwei Regeln für den Rand und den Rückfall. */
const PROTOKOLLWORT = /^(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|Bearer|Basic|DPoP)$/;
const WORT_RAND = /(['"`])(\s*[·|–—:]\s*[A-ZÄÖÜ][a-zäöüß]{2,}\s*|[A-ZÄÖÜ][a-zäöüß]{2,}:? +)\1/g;
const TEXT_PLATZHALTER = /(['"`])((?=[^'"`]*\{[a-z]\w*\})(?=[^'"`]*[a-zäöüß]{3,}(?![\w}]))[^'"`<>=;$\/]*[A-ZÄÖÜ][a-zäöüß]{2,}[^'"`<>=;$\/]*)\1/g;
const DATEINAME = /(['"`])([A-ZÄÖÜ][\wäöüÄÖÜß-]*\.(?:pdf|json|html|xml|zip|csv|txt|docx|ics|vcf))\1/g;
const WORT_PAAR = new RegExp('(?<=\\[\\s*\\1[a-z][\\w:.-]*(["\'])\\s*,\\s*)(["\'])(' + WORT + '|[A-ZÄÖÜ][a-zäöüß]{2,}-[A-ZÄÖÜ][a-zäöüß]+)\\2(?=\\s*[,\\]])', 'g');
const WORT_TAG = new RegExp('>\\s*(' + WORT + ')\\s*(?=<)', 'g');
const WORT_STELLE = new RegExp('(?:\\.(?:textContent|innerText|placeholder|title|ariaLabel|label|alt)\\s*=|(?:\\b|["\'])(?:label|titel|title|beschriftung|text|hinweis|placeholder|kurz|ueberschrift|untertitel|legende|caption|aria-label|alt)["\']?\\s*[:=])\\s*(["\'`])(' + WORT + ')\\1', 'g');
const WORT_RUECKFALL = new RegExp('(?:\\|\\||\\?\\?|[tT]ext\\(\\s*["\'][\\w.:#-]+["\']\\s*,|\\b[tT]\\(\\s*["\'][\\w.:#-]+["\']\\s*,)\\s*(["\'`])(' + WORT + ')\\1', 'g');
/* Dazu (24.12.2026): ein Wort mit Ergänzungsstrich ('Steuer- oder '), und der feste Text eines Attributs, auch wenn er kein Satz ist
   (alt="Beispiel Yellow Button"). Eine Adresse oder eine Kennung als Beispiel ('https://…', 'tpl_…') ist kein Text. */
const ERGAENZUNGSSTRICH = /(?<![\wäöüßÄÖÜ-])[A-Za-zÄÖÜäöüß]{2,}- (?:und|oder|bis|and|or)(?![\wäöüß])/g;
const ATTRIBUT_TEXT = /(?<![\w-])(?:aria-label|title|placeholder|alt)\s*=\s*\\?["']([A-ZÄÖÜ][A-Za-zÄÖÜäöüß]{2,}|[A-Za-zÄÖÜäöüß]{2,}(?:[ -][A-Za-zÄÖÜäöüß]{2,})+)[.!?…]?\\?["']/g;
const SPRACHCODE = /(['"`])(?:de|en|fr|es|it|ar|ka|pl|ru|uk|nl)(?:-[A-Z]{2})?\1|(?<![\w-])lang=\\?["'](?!und\\?["'])[a-z]{2}|(?<=["'{,\s])(?:de|en|fr)(?=["']?\s*:\s*['"`{[])/g;
/* Alle Texte einer Zeile. Der Inhalt eines Fundes ist der Text ohne Auszeichnung und ohne ${…}: Code darum herum gehört nicht dazu. */
function texteIn(z, s, art) {
  const c = z.code;
  const text = (t, a, b) => { if (natuerlich(t)) s.dazu(art(t), t, a, b); };
  for (const m of c.matchAll(LITERAL)) {
    const t = normal(m[2].replace(/\$\{[^}]*\}/g, ' ').replace(/<[^>]*>/g, ' '));
    if (t.length >= 6) text(t, m.index, m.index + m[0].length);
  }
  for (const m of c.matchAll(/>([^<>{}'"`]{6,})(?=<)/g)) text(m[1].trim(), m.index, m.index + m[0].length);
  // Textzeile ohne Code: im Markup und in einem mehrzeiligen Text im Skript.
  if ((z.ctx === 'markup' ? /^\s*[^<>{}=]{6,}\s*$/ : /^\s*[^<>{}=;()'"`]* [^<>{}=;()'"`]* [^<>{}=;()'"`]*$/).test(c)) text(c.trim(), 0, c.length);
  if (z.ctx === 'markup') {
    const hinten = />([^<>{}]{6,})$/.exec(c); if (hinten) text(hinten[1].trim(), hinten.index, c.length);
    const vorn = /^([^<>{}=]{6,})</.exec(c); if (vorn) text(vorn[1].trim(), 0, vorn[1].length);
  }
  // Text eines Attributs, das in einem größeren Literal steht und dort als Auszeichnung wegfiel.
  for (const m of c.matchAll(/(?:aria-label|title|placeholder|alt)=\\?"([^"\\]{4,})\\?"/g)) {
    if (natuerlich(m[1]) && !s.aus.some((f) => f.inhalt.includes(normal(m[1])))) s.aus.push({ art: art(m[1]), inhalt: m[1] });
  }
}
function sprache(z) {
  const c = z.code;
  const s = sammler();
  if (z.ctx === 'style') {
    s.alle(c, /\bcontent\s*:\s*(["'])((?:(?!\1).){3,})\1/g, 'fest', (m) => m[2]);
    return s.aus.filter((f) => /[A-Za-zÄÖÜäöüß]{3,}/.test(f.inhalt));
  }
  if (z.ctx === 'manifest') { s.alle(c, /"(?:name|short_name|description|label|title|lang)"\s*:\s*"(?!\s*"|und")[^"]*"/g, 'manifest-text'); return s.aus; }
  texteIn(z, s, (t) => (INTERN_MELDUNG.test(c) ? 'fehlertext' : RUECKFALL.test(c) ? 'rueckfall' : englisch(t) ? 'englisch' : 'fest'));
  for (const [re, art] of [[WORT_RUECKFALL, 'wort-rueckfall'], [WORT_RAND, 'wort']]) for (const m of c.matchAll(re)) if (!PROTOKOLLWORT.test(m[2].trim())) s.dazu(art, m[2], m.index, m.index + m[0].length);
  s.alle(c, WORT_TAG, 'wort', (m) => m[1]);
  s.alle(c, WORT_STELLE, 'wort', (m) => m[2]);
  s.alle(c, ERGAENZUNGSSTRICH, 'wort');
  for (const m of c.matchAll(ATTRIBUT_TEXT)) if (!s.aus.some((f) => f.inhalt.includes(normal(m[1])))) s.aus.push({ art: 'attribut-text', inhalt: m[1] });
  if (z.ctx === 'markup') s.alle(c, WORT_KLEIN_TAG, 'wort', (m) => m[1]);
  s.alle(c, TEXT_PLATZHALTER, 'wort', (m) => m[2]);
  s.alle(c, DATEINAME, 'dateiname', (m) => m[2]);
  s.alle(c, WORT_PAAR, 'wort', (m) => m[3]);
  s.alle(c, SPRACHCODE, 'sprachcode');
  return s.aus;
}

/* Felder: die Kennungen des Katalogs (bereich.feld/unterfeld). Überall gezählt werden nur zusammengesetzte Namen (birthDate); ein einzelnes
   Wort (street) ist im Code zu oft etwas anderes und zählt nur an einem Bereichsobjekt, s. einzelnamen. */
const ZUSAMMENGESETZTER_NAME = /^(?=.{8})[a-z][A-Za-z0-9]*(?:[a-z][A-Z]|_)[A-Za-z0-9_]*$/;
const EINZELNAME = /^[a-z]{3,}$/;
function felderAus(text) {
  let liste = null;
  try { liste = JSON.parse(text).felder; } catch (_) { /* kein lesbarer Katalog: keine Namen */ }
  const ids = (Array.isArray(liste) ? liste : []).flatMap((f) => (f && typeof f.kennung === 'string' ? f.kennung.split('.').slice(1).join('.').split('/') : []));
  return [...new Set(ids)].filter((id) => ZUSAMMENGESETZTER_NAME.test(id) || EINZELNAME.test(id));
}
const NAMEN = { 'feld-name': null, 'bereich-name': null };
const nameImCode = (ids) => (ids.length ? new RegExp('(?<=[\\w$\\])]\\s*\\??\\.\\s*|(?:[{,]|^)\\s*(?:\\.\\.\\.)?)(?:' + ids.join('|') + ')(?![\\w$])', 'gm') : null);
let einzelne = null;   // Muster der einzelnen Wörter
let bereiche = [];
function felderSetzen(...listen) {
  const ids = [...new Set(listen.flat())].sort();
  NAMEN['feld-name'] = nameImCode(ids.filter((id) => ZUSAMMENGESETZTER_NAME.test(id)));
  const kurz = ids.filter((id) => EINZELNAME.test(id));
  einzelne = kurz.length ? '\\s*\\??\\.\\s*(' + kurz.join('|') + ')(?!\\s*\\(|[\\w$])' : null;
}
/* Einzelne Wörter an einem Bereichsobjekt: d.sektoren[x].street, d.identity.street, (d.identity || {}).street, und an einer Variablen, die in
   derselben Funktion ein Bereichsobjekt bekommt. */
function einzelnamen(maske, code) {
  if (!einzelne) return [];
  const ids = bereiche.join('|');
  const genau = new RegExp('^\\[\\s*([\'"`])(?:' + ids + ')\\1\\s*\\]$');
  const text = maske.replace(/\[\s*(['"`]) *\1\s*\]/g, (m, q, i) => { const roh = code.slice(i, i + m.length); return genau.test(roh) ? roh : m; });
  const objekt = '(?:\\??\\.\\s*(?:' + ids + ')(?![\\w$])|\\[\\s*[\'"`](?:' + ids + ')[\'"`]\\s*\\]|(?<![\\w$])sektoren\\s*(?:\\?\\.\\s*)?\\[[^\\]\\n]*\\])[\\s)]*(?:(?:\\|\\||\\?\\?)\\s*(?:\\{\\s*\\}|null)[\\s)]*)?';
  const aus = [];
  const dazu = (m, ab) => aus.push({ art: 'feld-name', inhalt: m[m.length - 1], stelle: ab + m.index + m[0].length - 1 });
  for (const m of text.matchAll(new RegExp(objekt + einzelne, 'g'))) dazu(m, 0);
  const alsWert = new RegExp(objekt + '(?::\\s*(?:null|\\{\\s*\\})[\\s)]*)?$');
  let ab = 0;
  for (const teil of text.split(/\n(?=(?:async\s+)?function\b|(?:const|let|var|class)\s)/)) {
    const namen = new Set();
    for (const m of teil.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^;\n]*)/g)) if (alsWert.test(m[2].replace(/,\s*[A-Za-z_$][\w$]*\s*=(?![=>]).*$/, ''))) namen.add(m[1].replace(/\$/g, '\\$'));
    if (namen.size) for (const m of teil.matchAll(new RegExp('(?<![\\w$.])(?:' + [...namen].join('|') + ')' + einzelne, 'g'))) dazu(m, ab);
    ab += teil.length + 1;
  }
  return aus;
}
/* `maske`: der Code eines Skripts ohne Inhalt der Texte. Ein Komma vor dem Namen zählt nur, wenn danach „:“ steht oder es in einer
   Zerlegung ({ birthDate } = p) steht; ein Argument gleichen Namens ist kein Feld. */
function namenImCode(maske, code) {
  const aus = einzelnamen(maske, code);
  for (const [art, re] of Object.entries(NAMEN)) {
    if (!re) continue;
    for (const m of maske.matchAll(re)) {
      const zugriff = /\.\s*$/.test(maske.slice(Math.max(0, m.index - 6), m.index));
      const danach = maske.slice(m.index + m[0].length, m.index + m[0].length + 400);
      if (zugriff || /^\s*:/.test(danach) || /^[^{}()]*\}\s*(?:=(?!=)|of\b)/.test(danach)) aus.push({ art, inhalt: m[0], stelle: m.index });
    }
  }
  return aus;
}

/* ── Klassen rechtsraum und inhalte: Muster je Art ───────────────────────── */
const RECHTSRAUM = Object.freeze({
  gesetz: /§\s*\d+[a-z]?|\b(BGB|SGB|ZPO|FamFG|BeurkG|AO|EStG|ErbStG|GBO|PStG|BMG|PAuswG|AufenthG|BtOG|VwVfG|HGB|BDSG|TTDSG)\b/u,
  behoerde: /(Finanzamt|Standesamt|Nachlassgericht|Betreuungsgericht|Amtsgericht|Bürgeramt|Meldebehörde|Ausländerbehörde|Versorgungsamt|Rentenversicherung|Bundeszentralamt|Bundesministerium|\bBMJV?\b|\bNotar|Krankenkasse|Pflegekasse|Jobcenter|Familienkasse|Vorsorgeregister|\bZVR\b|Bundesnotarkammer)/u,
  dokument: /(Personalausweis|Reisepass|Aufenthaltstitel|Schwerbehindertenausweis|Erbschein|Steuer-?ID|Steueridentifikationsnummer|Steuernummer|Sozialversicherungsnummer|Rentenversicherungsnummer|Krankenversichertennummer|\beGK\b|Organspendeausweis|Patientenverfügung|Vorsorgevollmacht|Betreuungsverfügung)/u,
  format: /\\d\{5\}|\[0-9\]\{5\}|\bDE\d{2}\b|DE\\d|['"]DE['"]|['"]de-DE['"]|Europe\/Berlin|['"]\+49|\bEUR\b|['"]€['"]/u,
  /* Eine amtliche oder landesgebundene Kennung als Text, auch als Teil eines Grundes ('kvnr-fehlt'), und ein Ländercode im Vergleich. */
  kennung: /(['"`])(?:[\w.:-]*[-.:_])?(?:iban|bic|kvnr|ust-?idnr|steuer-?id|steuernummer|finanzamt)(?:[-.:_][\w.:-]*)?\1/iu,
  land: /(?<=[=!]==?\s*|(?<![=!<>])=\s*)(['"])(?:AT|CH|GB|UK|FR|GR|ES|IT|US)\1/u,
  verfahren: /\b(ELSTER|XJustiz|XMeld|XPersonenstand|XInneres|OZG|BundID|ePA|gematik|KBV|Pflegegrad|GdB)\b/u,
});
/* Eine feste Zahl mit fachlicher Bedeutung (Befund 23.12.2026: return a > 18): eine Altersgrenze oder eine Frist in Tagen, Wochen, Monaten
   oder Jahren. Gezählt wird ab 2, im Vergleich, als Angabe, Rückfall oder Liste an einem solchen Namen, als Argument einer
   solchen Funktion, in einer Rechnung mit einem Kalendertag (getUTCMonth() + 18) und als Produkt ganzer Tage (7 * 24 * 3600). Was die Zahl meint, sagt das Wort im Namen daneben; bei
   einem Namen aus einem oder zwei Zeichen das Wort im Namen der Funktion. 14, 18 und 21 zählen im Größenvergleich auch ohne solches Wort, außer
   an Länge, Anzahl, Tiefe, Fassung oder Zähler. Kein Fund ist die Mechanik: 0 und 1, Umrechnung (/ 86400000, % 12, * 7), der Kalender selbst
   (monat > 12, tag <= 31), eine Zeitspanne der Technik (Name auf MS, S, SEK ohne ganze Tage) und der Wertebereich einer Angabe (x < 1 || x > 1200). */
const FRIST_WORT = /^(?:alters?|altersgrenze|age|(?:voll|minder)jaehrig(?:keit)?|tagen?|wochen|monaten?|jahren?|werktagen?|days|weeks|months|years|frist(?:en)?|laufzeit|gueltig(?:keit)?)$/;
const FRIST_IM_WORT = /^(?:alters|volljaehrig|minderjaehrig)|(?:frist|laufzeit)$/;
const KALENDER_WORT = new Set(['tag', 'monat', 'jahr']);
const ZAEHL_WORT = /^(?:length|size|laenge|anzahl|zahl|zaehler|tiefe|depth|level|ebene|stufe|breite|hoehe|width|height|top|bottom|bytes?|bits?|index|idx|pos|offset|version|fassung|status|code|versuche|runde|lauf|seite|zeile|spalte|grau|kontrast|score|rang)$/;
const TECHNIK_ENDE = /^(?:ms|s|sek|versuche|stufe|bytes|stellen|max|min)$/;
const teileVon = (name) => woerter(name).split(' ').map((w) => w.toLowerCase()).filter(Boolean);
const fristName = (name) => teileVon(name).some((w) => !KALENDER_WORT.has(w) && (FRIST_WORT.test(w) || FRIST_IM_WORT.test(w)));
const zahlVon = (t) => Number(t.replace(/_/g, ''));
const FEST = '(\\d[\\d_]*(?:\\.\\d+)?)(?![\\w.])';
const SEITE = '((?:[A-Za-z_$][\\w$]*(?:\\((?:[^()]|\\([^()]*\\))*\\)|\\[[^\\]]*\\])*\\s*\\??\\.\\s*)*[A-Za-z_$][\\w$]*)((?:\\((?:[^()]|\\([^()]*\\))*\\)|\\[[^\\]]*\\])*)';
const GROESSER = new RegExp(SEITE + '\\s*\\)*\\s*(?:<=|>=|<(?!<)|(?<!=)>(?!>))\\s*' + FEST + '(?!\\s*[*/%])', 'g');
const GROESSER_UM = new RegExp('(?<![\\w.$]|[-+*/%]\\s*)' + FEST + '\\s*(?:<=|>=|<(?!<)|>(?!>))\\s*\\(*' + SEITE, 'g');
const FRIST_ANGABE = new RegExp('([A-Za-z_$][\\w$]*)\\s*(?:=(?![=>])|:|\\|\\||\\?\\?|[-+](?![-+=])|[-+]=)\\s*' + FEST + '(?!\\s*[*/%])', 'g');
const KALENDER_RECHNUNG = new RegExp('\\.\\s*get(?:UTC)?(?:Date|Month|FullYear)\\(\\)\\s*[-+]\\s*' + FEST + '(?!\\s*[*/%])', 'g');
const GLEICH = new RegExp(SEITE + '\\s*[=!]==?\\s*' + FEST, 'g');
const FRIST_AUFRUF = /([A-Za-z_$][\w$]*)\(\s*(?:(?:[^()]|\([^()]*\))*,\s*)?(\d[\d_]*)\s*(?=[,)])/g;
const FRIST_LISTE = /([A-Za-z_$][\w$]*)\s*[:=]\s*(?:Object\.freeze\(\s*)?\[\s*\d[\d_]*(?:\s*,\s*\d[\d_]*)*\s*,?\s*\]/g;
const GANZE_TAGE = /(?<![\w.$])(?:(\d[\d_]*)\s*\*\s*)?(?:24\s*\*\s*(?:3600|60\s*\*\s*60)|86_?400(?:_?000)?)(?:\s*\*\s*1_?000)?(?:\s*\*\s*(\d[\d_]*))?(?![\w.])/g;
function fristen(z) {
  if (z.ctx !== 'script') return [];
  // Text zählt nicht; ein Schlüssel in Anführungszeichen bleibt lesbar.
  const c = z.code.replace(/(['"])([A-Za-z_$][\w$]*)\1(?=\s*:)/g, ' $2 ').replace(/(['"`])(?:(?!\1)[^\\]|\\.)*\1/g, (t) => "'" + ' '.repeat(t.length - 2) + "'");
  if (!/\d/.test(c)) return [];
  const s = sammler();
  const dazu = (m) => s.dazu('frist', m[0], m.index, m.index + m[0].length);
  const eigen = (/(?:function\s+|(?:const|let|var)\s+)([A-Za-z_$][\w$]*)/.exec(c) || [])[1] || '';
  const inFrist = fristName(z.gruppe) || fristName(eigen);
  const vergleich = (m, seite, zahl) => {
    const n = zahlVon(zahl);
    if (n < 2) return;
    const name = seite.split('.').pop().trim(); const t = teileVon(name);
    const vor = m.index >= 0 ? c.slice(0, m.index) : '';
    if (/\bfor\s*\([^;]*;[^;]*$/.test(vor) || t.some((w) => ZAEHL_WORT.test(w)) || /\[[^\]]*\]\s*$/.test(m[2] || '')) return;
    const rand = seite.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('(?<![\\w$.])' + rand + '\\s*<=?\\s*[01]\\s*\\|\\|').test(c) && new RegExp('\\|\\|\\s*' + rand + '\\s*>=?\\s*' + zahl).test(c)) return;
    if (fristName(name) || (name.length <= 2 && inFrist) || n === 14 || n === 18 || n === 21) dazu(m);
  };
  for (const m of c.matchAll(GANZE_TAGE)) {
    const n = Math.max(m[1] ? zahlVon(m[1]) : 1, m[2] ? zahlVon(m[2]) : 1);
    if (n >= 2 || (eigen && fristName(eigen) && !/[-+*/%]\s*$/.test(c.slice(0, m.index)))) dazu(m);
  }
  for (const m of c.matchAll(GROESSER)) vergleich(m, m[1], m[3]);
  for (const m of c.matchAll(GROESSER_UM)) vergleich(m, m[2], m[1]);
  for (const m of c.matchAll(KALENDER_RECHNUNG)) if (zahlVon(m[1]) >= 2) dazu(m);
  for (const m of c.matchAll(FRIST_ANGABE)) if (zahlVon(m[2]) >= 2 && fristName(m[1]) && !TECHNIK_ENDE.test(teileVon(m[1]).pop())) dazu(m);
  for (const m of c.matchAll(GLEICH)) if (zahlVon(m[3]) >= 2 && fristName(m[1].split('.').pop())) dazu(m);
  for (const m of c.matchAll(FRIST_AUFRUF)) if (zahlVon(m[2]) >= 2 && fristName(m[1])) dazu(m);
  for (const m of c.matchAll(FRIST_LISTE)) if (fristName(m[1])) dazu(m);
  return s.aus;
}
/* Die Kennungen der Bereiche kommen aus bereiche/bereiche.json. Eine dort gestrichene öffnet den Kern nicht: der Vergleich zweier Stände
   liest auch jede Fassung der Datei seit dem Beginn der Sperre (bereicheSeitSperre). Hier stehen nur die davor aufgelösten. */
const BEREICHE_FRUEHER = Object.freeze(['digitalEstate', 'work', 'insurance']);
const INHALTE = {
  bereich: null,   // aus BEREICHE_FRUEHER und bereiche/bereiche.json, s. bereicheSetzen
  feld: /\b(feldId|feld|unterFeldId|zielFeld|quellFeld)\s*:\s*['"][a-z][A-Za-z0-9_.]+['"]|\bfelder\s*:\s*\[\s*['"][a-z][^\]]*/,
  dokumentart: /['"](patientenverfuegung|vorsorgevollmacht|betreuungsverfuegung|testament(-[a-z]+)?|sorgerechtsverfuegung|ki-verfuegung|living-will|enduring-power-of-attorney|custodianship-declaration|erbschein[a-z-]*|vollmachtBmj|pvBmj)['"]/,
  lebenslage: /(?<!typeof\s+[\w$.]*)\b(situation|wizard|anlass|lebenslage)(Id)?\s*(:|===?)\s*['"][a-z][^'"]*['"]?/,
  'bereich-vergleich': /\b(?:bereich|sektor)(?:Id|\.id)?\s*[!=]==?\s*(?!['"](?:string|object|undefined|function|number|boolean)['"])['"][A-Za-z][^'"]*['"]?/,
};
function bereicheSetzen(...texte) {
  const ids = new Set(BEREICHE_FRUEHER);
  for (const t of texte) {
    if (!t) continue;
    for (const b of JSON.parse(t).bereiche || []) if (b && /^[A-Za-z][\w-]*$/.test(b.id)) ids.add(b.id);
  }
  const alle = [...ids].sort().join('|');
  bereiche = [...ids].sort();
  NAMEN['bereich-name'] = nameImCode(bereiche);
  INHALTE.bereich = new RegExp('[\'"`](?:' + alle + ')[\'"`]|\\.(?:sektoren|bereiche)(?:\\?\\.|\\.)(?:' + alle + ')\\b');
}
bereicheSetzen();
/* Form statt Liste (19.12.2026): ein Modul, das als feste Konstante im Kern steht, wird an seiner Form erkannt, nicht an
   einer Liste seiner Kennungen (die wächst mit jedem Modul). Gezählt wird jede Zeile mit `kennung` als Literal und ein
   `modulTyp`-Literal in einer Konstante (Name in Großbuchstaben); Bauer, die ein Modul erst erzeugen, sind Funktionen
   und zählen beim modulTyp nicht. */
const FORM_KENNUNG = /["']?\bkennung["']?\s*:\s*["'][a-z][\w-]*["']/;
const FORM_MODULTYP = /["']?\bmodulTyp["']?\s*:\s*["'][^"']*["']?/;
const KONSTANTE = /^_?[A-Z][A-Z0-9_]+$/;
/* Codeliste (23.12.2026): eine Liste von Codes ist Inhalt, auch wenn daneben kein Satz steht. Erkannt an der Anmeldung mit fester
   Kennung, an einer Konstante, die nach ihr heißt, und an der Form: Code mit Bezeichnung ('248152002': 'x', M: 'x'), Feld code,
   mehrere Codes nebeneinander oder einer allein auf seiner Zeile. Code: Ziffern oder Großbuchstaben mit Ziffer; ohne Ziffer nur
   kurz. In der Region CODE-LISTEN zählt jede Zeile als Ganzes (s. messenText). */
const CODE_ZIFFER = '(?=[\\w.-]*\\d)[A-Z0-9][\\w.-]{0,19}';
const CODE_KURZ = '[A-Z]{1,3}';
const EIN_CODE = `(?:'(?:${CODE_ZIFFER}|${CODE_KURZ})'|"(?:${CODE_ZIFFER}|${CODE_KURZ})")`;
const CODELISTE = [
  /\bcodeListeAnmelden\(\s*["'][^"']+["']/,
  new RegExp(`(?<=[{,]\\s*|^\\s*)(?:${EIN_CODE}|\\d+|${CODE_KURZ})\\s*:\\s*(["'])(?:(?!\\1)[^\\\\]|\\\\.)+\\1`),
  /(?<=[{,]\s*|^\s*)["']?code["']?\s*:\s*(["'])(?:(?!\1)[^\\]|\\.)+\1/,
  new RegExp(`(?<=\\[\\s*)${EIN_CODE}(?:\\s*,\\s*${EIN_CODE})+`),
  new RegExp(`^\\s*${EIN_CODE}(?:\\s*,\\s*${EIN_CODE})*\\s*,?\\s*$`),
];
/* Keine Codeliste: die technische Kennung eines Fehlers, unmittelbar am Fehlerobjekt (…Error(…), { code: 'datei-defekt' }). Sie steht
   statt des Satzes, den das Sprachmodul liefert. Nur Kleinbuchstaben, Ziffern und Bindestrich, mindestens zwei Teile. */
const FEHLERKENNUNG = /(?<=\bnew \w*Error\(.*\)\s*,\s*\{\s*)code\s*:\s*(["'])[a-z][a-z0-9]*(?:-[a-z0-9]+)+\1(?=\s*[,}])/g;
/* Zeichen einer Maßeinheit der Fachwelt als Text: die Liste der Einheiten kommt aus dem Modul. Einheiten der Gestaltung (px, pt, mm) sind keine. */
const EINHEIT = /(['"`])(?:mg|µg|mcg|ug|kg|ml|mmol|mmol\/l|mg\/dl)\1/;
const CODE_DEKL = /(?:CODES?|CODELISTEN?|CODE_LISTEN?|CODE_?SYSTEME?|VALUE_?SETS?|WERTELISTEN?|SCHLUESSELLISTEN?)$/;
function inhalte(z) {
  const s = musterFunde(INHALTE, z);
  if (z.ctx !== 'script') return s.aus;
  const ohneKennung = z.code.replace(FEHLERKENNUNG, (m) => ' '.repeat(m.length));
  for (const re of CODELISTE) s.alle(ohneKennung, alle(re), 'codeliste');
  if (KONSTANTE.test(z.gruppe) && CODE_DEKL.test(z.gruppe)) for (const re of [TABELLEN_ANGABE, LITERAL, TABELLEN_ZAHL]) s.alle(z.code, re, 'codeliste');
  if (KONSTANTE.test(z.gruppe)) s.alle(z.code, alle(FORM_MODULTYP), 'modul-konstante');
  s.alle(z.code, alle(FORM_KENNUNG), 'kennung');
  s.alle(z.code, alle(EINHEIT), 'einheit');
  return s.aus;
}

/* Alle Treffer aller Muster einer Zeile, nicht nur der erste: der Abdruck gilt dem Inhalt, ein zweiter Inhalt auf derselben Zeile ist
   ein eigener Fund. */
const ALLE = new Map();
const alle = (re) => { if (!ALLE.has(re)) ALLE.set(re, new RegExp(re.source, re.flags + 'g')); return ALLE.get(re); };
function musterFunde(muster, z) {
  const s = sammler();
  if (z.ctx !== 'style') for (const [art, re] of Object.entries(muster)) s.alle(z.code, alle(re), art);
  return s;
}

/* ── Klasse formate ──────────────────────────────────────────────────────── */
const FORMAT_DEKL = /^(?:[A-Z][A-Z0-9_]*_)?(?:FORMATE|MAPPING|ZUORDNUNG|ABBILDUNG)$|_(?:FORMATE|MAPPING|ZUORDNUNG|ABBILDUNG)$|^_IPS_TITEL$/;
/* Ein Element, das nur in der Datei eines Standards vorkommt (UCUM: base-unit). */
const FACHELEMENT = /\bbase-unit\b/g;
const FACHADRESSE = /https?:\/\/[^'"`\s]*(?:kbv|gematik|hl7|fhir|fim\w*|loinc|snomed|xrepository|xoev|osci|elster|bfarm|dimdi|who\.int|ihe\.net|openid|1edtech|imsglobal|europa\.eu|w3\.org\/ns|w3id)[^'"`\s]*|\burn:(?:oid|iso|xoev|de|ihe|ietf|eu)\b[^'"`\s]*/gi;
/* In einer Tabelle zählen ihr Name, jeder Schlüssel (mit seinem einfachen Wert) und jedes weitere Literal; reiner Code dazwischen nicht. */
const TABELLEN_NAME = /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g;
const TABELLEN_ANGABE = /(?<=^\s*|[{,([]\s*)(["']?)[\w$.-]+\1\s*:(?!:)(?:\s*(?:(["'`])(?:(?!\2)[^\\]|\\.)*?\2|-?\d+(?:\.\d+)?|true|false|null)(?=\s*(?:[,})\]]|$)))?/g;
const TABELLEN_ZAHL = /(?<=[[,]\s*)-?\d+(?:\.\d+)?(?=\s*[,\]])/g;
function formate(z) {
  const s = sammler();
  if (z.ctx === 'script' && FORMAT_DEKL.test(z.gruppe)) {
    s.alle(z.code, TABELLEN_NAME, 'tabelle', (m) => m[1]);
    for (const re of [TABELLEN_ANGABE, LITERAL, TABELLEN_ZAHL]) s.alle(z.code, re, 'tabelle');
  }
  if (z.ctx !== 'style') s.alle(z.code, FACHADRESSE, 'fachadresse');
  if (z.ctx === 'script') s.alle(z.code, FACHELEMENT, 'fachelement');
  return s.aus;
}

/* ── Klasse modul-listen ─────────────────────────────────────────────────── */
const LISTEN_REGION = /(-KERN$|^ABWERK-|^REZEPT-FINGERABDRUECKE|^SCHUTZ-SCHLUESSEL|^ZUSICHERUNGS-SCHLUESSEL|AUSGELIEFERT|_BEKANNT$)/;
const LISTEN_DEKL = /^(VORSORGE_MODULE|MARKEN_ADRESSEN|[A-Z][A-Z0-9_]*_BEKANNT)$/;
function istListenRegion(name) { return !!name && !/^AB_WERK_/.test(name) && LISTEN_REGION.test(name); }
function modulListen(z) {
  if (istListenRegion(z.region)) return z.ctx !== 'style' && /['"]/.test(z.code) ? [{ art: 'region', inhalt: z.code }] : [];
  return (z.ctx === 'script' && LISTEN_DEKL.test(z.gruppe) && /['"]/.test(z.code)) ? [{ art: 'deklaration', inhalt: z.code }] : [];
}

/* ── Klasse format-code ──────────────────────────────────────────────────── */
/* Eine Funktion oder Konstante, die ein bestimmtes Format oder Dokument kennt, gehört ins Modul oder in eine Quelldatei je Format; im
   Kern bleiben der Format-Motor und das allgemeine Zeichnen. Je Deklaration der obersten Ebene höchstens ein Fund, die erste Art gilt:
     seitenaufbau     zeichnet unmittelbar auf ein PDF und heißt nicht wie ein Teil des Zeichenwerks (ZEICHENWERK)
     format           das Format steht im Namen
     dokument         das Dokument steht im Namen
     format-bezug     nur der Rumpf nennt ein Format, als Name oder in einem Text (der Kern ruft ein Format mit Namen)
     dokument-bezug   ebenso ein Dokument
   Verglichen werden ganze Wörter eines Namens (fhirIpsBundle: fhir, ips, bundle). Der Abdruck gilt Art und Name: der Umbau im Rumpf
   bleibt grün. PRUEFUNG (Zertifikate, Anfragen, verschlüsselte Antwort) ist kein Format und zählt nicht. Eine Quelldatei je Format
   (s. quelldateien) darf ihr Format kennen, auch die Eigenschaften ihres Standards (s. STANDARD_NAMEN); alle anderen Klassen zählen in ihr weiter. */
/* Quelldatei ist nicht ein Ordner, sondern eine Datei, die im Verzeichnis der Quelldateien steht, deren Inhalt zur Prüfsumme dort passt und für
   die eine Anwendung die leere Stelle trägt, an der der Bau sie einsetzt. Fehlt eines davon, zählt sie wie jede Kerndatei. */
const QUELL_VERZEICHNISSE = Object.freeze([
  { liste: 'tools/source-files.json', modulTyp: 'sourceFiles', name: 'path', form: /^[a-z]+\/[a-z0-9-]+\.js$/, einzug: 1, bloecke: /^tools\/lib\/[a-z0-9-]+\.js$/, pfad: (f) => f.path, stelle: (p) => new RegExp('/\\* SOURCE-FILE:BEGIN ' + p.replace(/[.]/g, '\\.') + '[\\s*][^\\n]*\\nconst [A-Z][A-Z0-9_]* = null;') },
  /* Die Bausteine der Dienste für je einen Standard. Sie werden nicht eingesetzt; nur ihre Formatkennungen zählen nicht (s. dienstdateien). */
  { liste: 'tools/service-files.json', modulTyp: 'serviceFiles', name: 'path', form: /^(?:abholen|pod|share\/austausch)\/[a-z0-9-]+\.js$/, einzug: 1, pfad: (f) => f.path, stelle: () => null },
  { liste: 'formats/formats.json', modulTyp: 'formatCode', name: 'format', form: /^[a-z0-9-]+$/, einzug: 2, pfad: (f) => 'formats/' + f.format + '.js', stelle: () => /\/\* FORMAT-CODE:BEGIN[^]*?const FORMAT_CODE_FILES = Object\.freeze\(\{\}\);/ },
]);
/* → (pfad) → true, wenn die Datei im Stand eine Quelldatei ist. Die Anwendungen werden erst gelesen, wenn eine Datei danach fragt. */
function quelldateien(stand) {
  const eintraege = new Map(); const antwort = new Map();
  let seiten = null;
  for (const v of QUELL_VERZEICHNISSE) {
    let liste = null;
    try { liste = JSON.parse(stand.lesen(v.liste)); } catch (_) { /* kein lesbares Verzeichnis: keine Quelldatei */ }
    for (const f of (liste && Array.isArray(liste.files) ? liste.files : [])) if (f && /^[0-9a-f]{64}$/.test(f.sha256 || '')) eintraege.set(v.pfad(f), { sha256: f.sha256, stelle: v.stelle(v.pfad(f)) });
  }
  return (p) => {
    const e = eintraege.get(p);
    if (!e) return false;
    if (!antwort.has(p)) {
      const passt = crypto.createHash('sha256').update(stand.lesen(p) || '', 'utf8').digest('hex') === e.sha256;
      if (passt && !seiten) seiten = [...stand.dateien.keys()].filter((d) => artVon(d) === 'html' || /^share\/[^/]+\.js$/.test(d)).map((d) => stand.lesen(d) || '');
      antwort.set(p, passt && !!e.stelle && seiten.some((t) => e.stelle.test(t)));
    }
    return antwort.get(p);
  };
}
/* → (pfad) → true für einen Baustein eines Dienstes: genannt in tools/service-files.json, unverändert, und der Kopf der Datei nennt den Standard. */
const NENNT_STANDARD = (text) => /^[\s/*]*(?:Standard|Eigenes Format): \S/m.test((/^\s*(?:'use strict';\s*)?\/\*[^]*?\*\//.exec(text || '') || [''])[0]);
function dienstdateien(stand) {
  const v = QUELL_VERZEICHNISSE.find((x) => x.modulTyp === 'serviceFiles'); const liste = stand.lesen(v.liste);
  if (!liste || !istVerzeichnis(v.liste, liste)) return () => false;
  const summen = new Map(JSON.parse(liste).files.map((f) => [f.path, f.sha256]));
  return (p) => summen.has(p) && NENNT_STANDARD(stand.lesen(p)) && crypto.createHash('sha256').update(stand.lesen(p), 'utf8').digest('hex') === summen.get(p);
}
/* Eigenschaftsnamen, die ein Standard für das Nachweis-Objekt vorgibt und die zugleich Felder des Depots heißen. Sie sind in einer
   Quelldatei (s. quelldateien) Wissen über das Format und nicht Inhalt, wenn der Kopfkommentar der Datei den Standard in einer eigenen
   Zeile nennt („Standard: …“, genau wie hier). Jeder andere Feld- oder Bereichsname zählt dort weiter als inhalte. */
const STANDARD_NAMEN = Object.freeze({
  'W3C Verifiable Credentials Data Model 2.0': ['validFrom', 'validUntil'],
  'W3C Verifiable Credentials Data Model 1.1': ['issuanceDate', 'expirationDate'],
});
function standardNamen(text) {
  const kopf = /^\s*\/\*[^]*?\*\//.exec(text);
  const genannt = kopf ? [...kopf[0].matchAll(/^[\s/*]*Standard: (.+?)[\s*/]*$/gm)].map((m) => m[1]) : [];
  return new Set(genannt.flatMap((n) => (Object.hasOwn(STANDARD_NAMEN, n) ? STANDARD_NAMEN[n] : [])));
}
const FORMAT_WORT = /^(?:vcards?|vcard\d|ics|ical\d?|icalendar|fhir|ips|isik|kdl|kbv|pka|bmp|sdjwt|eudiw?|mdoc|xoev|fim|xmeld|xps|xpersonenstand|camt\d*|elster|edci|europass|ob3|openbadges?|questionnaires?|shl|ig|cda|zugferd|datev|gdt|ldt|orcid|ucum)$/;
const FORMAT_FOLGE = /(?:^| )(?:sd jwt\d?|eu lab|v cards?|x meld|med dok\w*|open badges?|smart health|provider credential bundle|fuer pid|aus pid|pid staats\w*)(?: |$)/;
const DOKUMENT_WORT = /^(?:notfall(?!s)\w*|\w*vollmacht(?:en)?|betreuung\w*|erbschein\w*|testament\w*|patientenverfuegung\w*|sterbefall\w*|gespraechsblatt\w*|widerrufs?(?:blatt|erklaerung)|medikation\w*|medikamentenliste|medication\w*|emergency|testaments?|attorney)$/;
const PRUEFUNG = /(?:^| )(?:x509|x5c|oid4vp|jwe|dcql|doppelsignatur|provider credential)(?: |$)/;
const ZEICHENWERK = /^_?(?:pdf|sheet|draw|plan)(?=[A-Z])/;
const PDF_ZEICHNEN = /\b(?:doc|pdf|d)\.(?:text|rect|roundedRect|line|circle|ellipse|triangle|addImage)\s*\(\s*(?=[^\s)])/;
const NAME_ODER_TEXT = /[A-Za-z_$][\w$]*/g;
/* Der Bildtyp `image/bmp` ist kein Medikationsplan: nach `image/`, auch in der Auswahl eines Musters (`image\/(?:png|bmp)`), nennt `bmp` ein Bild.
   Weggenommen wird dort nur dieses eine Wort; jedes andere Formatwort an derselben Stelle zählt weiter, ebenso `bmp` an jeder anderen.
   Folgt darauf ein Buchstabe, eine Ziffer, `_` oder `$`, ist es kein Bildtyp, sondern der Anfang eines anderen Wortes, und es zählt. */
const BILDTYPEN = /\bimage\\?\/(?:\((?:\?:)?)?[a-z0-9.+|\-]+(?![\p{L}\p{N}_$])/gu;
const ohneBildtyp = (code) => code.replace(BILDTYPEN, (t) => t.replace(/(?<=[/(:|])bmp(?![a-z0-9.+-])/g, ''));
const woerter = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/[_$]+/g, ' ').trim().toLowerCase();
const WISSEN = new Map();
function wissenAus(name) {
  if (WISSEN.has(name)) return WISSEN.get(name);
  const w = woerter(name);
  const k = FORMAT_FOLGE.test(w) || w.split(' ').some((x) => FORMAT_WORT.test(x)) ? 'format' : PRUEFUNG.test(w) ? 'pruefung' : w.split(' ').some((x) => DOKUMENT_WORT.test(x)) ? 'dokument' : null;
  WISSEN.set(name, k);
  return k;
}
/* Inhalt, den der Aufbau einer Deklaration verrät (24.12.2026) → [{ z, art, inhalt }].
   wortliste   eine Liste von mindestens drei Wörtern in einer Konstante, die nach ihr heißt (…_BLOCKLISTE, …_WOERTER, …_PALETTE). Wörter eines Moduls
               zählen unter jedem Namen, s. inhaltAnZeichen. */
const WORTLISTEN_NAME = /(?:BLOCKLISTE|WORTLISTE|WOERTER|PALETTE|WORDS|WORD_?LIST|PASSWORDS|TONES|TOENE)$/;
const LISTE_IM_CODE = /\[((?:\s*(["'])(?:(?!\2)[^\\\n])*\2\s*,)*\s*(["'])(?:(?!\3)[^\\\n])*\3\s*,?\s*)\]/g;
const IST_LISTE = /=\s*(?:(?:Object\.freeze|new Set)\(\s*)*\[/;   // die Konstante ist selbst die Liste, nicht ein Bauplan mit Listen darin
const WORT_IM_CODE = /^[a-zäöüß][\wäöüß]*$/i;
function inhaltDerDeklaration(deklarationen) {
  return deklarationen.flatMap(({ name, z, code }) => {
    const aus = [];
    const listen = [...code.matchAll(LISTE_IM_CODE)].map((m) => [...m[1].matchAll(/(["'])((?:(?!\1)[^\\\n])*)\1/g)].map((x) => x[2])).filter((l) => l.length >= 3 && l.filter((w) => WORT_IM_CODE.test(w)).length >= 3);
    for (const l of listen) if (KONSTANTE.test(name) && WORTLISTEN_NAME.test(name) && IST_LISTE.test(code)) aus.push({ z, art: 'wortliste', inhalt: name + ': ' + l.join(' ') });
    return aus;
  });
}
/* `deklarationen`: [{ name, z, code }] → [{ z, art, inhalt }]. */
function formatCode(deklarationen) {
  return deklarationen.flatMap(({ name, z, code }) => {
    const eigen = wissenAus(name);
    if (eigen === 'pruefung') return [];
    let art = PDF_ZEICHNEN.test(code) && !ZEICHENWERK.test(name) ? 'seitenaufbau' : eigen;
    if (!art) {
      const im = new Set((ohneBildtyp(code).match(NAME_ODER_TEXT) || []).map(wissenAus));
      art = im.has('format') ? 'format-bezug' : im.has('dokument') ? 'dokument-bezug' : null;
    }
    return art ? [{ z, art, inhalt: name }] : [];
  });
}

const PRUEFER = Object.freeze({
  gestaltung,
  sprache,
  rechtsraum: (z) => [...musterFunde(RECHTSRAUM, z).aus, ...fristen(z)],
  inhalte,
  formate,
  'modul-listen': modulListen,
  'format-code': () => [],   // je Deklaration statt je Zeile, s. messenText
  'modul-kennung': () => [],   // je Skript statt je Zeile, s. modulKennungen
  [LITERALS]: () => [],   // per state, see tools/core-literals.js
});


/* ── Zusammengesetzte Texte und Namen im Code ────────────────────────────── */
/* Zerlegt Skriptcode → { maske, teile }. maske: gleicher Text, der Inhalt von Texten und Mustern durch Leerzeichen ersetzt, ${…} bleibt.
   teile: Texte { t, a, b } und einzelne Zeichen { c, a, b } (Namen als c: 'n'). */
function codeZerlegen(code) {
  const maske = code.split('');
  const teile = [];
  const leeren = (a, b) => { for (let k = a; k < b; k++) if (maske[k] !== '\n') maske[k] = ' '; };
  const klammern = [];   // offene ${ in Vorlagen: Tiefe der geschweiften Klammern
  let tiefe = 0;
  let i = 0;
  const vorlage = (a, anfang) => {   // liest ab i bis ` oder ${; anfang: die Vorlage begann hier
    const von = i;
    while (i < code.length && code[i] !== '`' && !(code[i] === '$' && code[i + 1] === '{')) i += code[i] === '\\' ? 2 : 1;
    leeren(von, Math.min(i, code.length));
    if (code[i] === '`' || i >= code.length) { i += 1; teile.push(anfang ? { t: code.slice(von, i - 1), a, b: i } : { c: 'n', mitte: code.slice(von, i - 1), a, b: i }); return; }
    const mitte = anfang ? undefined : code.slice(von, i);   // zwischen zwei ${…}: ein Trennzeichen zählt auch dort
    i += 2; klammern.push(tiefe); tiefe += 1; teile.push({ c: '${', mitte, a, b: i });
  };
  while (i < code.length) {
    const z = code[i]; const a = i;
    if (/\s/.test(z)) { i += 1; continue; }
    if (z === '"' || z === "'") {
      i += 1;
      while (i < code.length && code[i] !== z && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1;
      leeren(a + 1, Math.min(i, code.length)); i += 1;
      teile.push({ t: code.slice(a + 1, i - 1), a, b: i });
    } else if (z === '`') { i += 1; vorlage(a, true);
    } else if (z === '}' && klammern.length && klammern[klammern.length - 1] === tiefe - 1) { klammern.pop(); tiefe -= 1; i += 1; vorlage(a, false);
    } else if (/[A-Za-z0-9_$]/.test(z)) { while (i < code.length && /[\w$]/.test(code[i])) i += 1; teile.push({ c: 'n', wort: code.slice(a, i), a, b: i });
    } else {
      const v = teile[teile.length - 1];
      const muster = z === '/' && (!v || (v.c && (v.c === 'n' ? /^(?:return|typeof|case|in|of|else|do|void)$/.test(v.wort || '') : !/[)\]}]/.test(v.c))));
      if (muster) {
        i += 1; let klasse = false;
        while (i < code.length && code[i] !== '\n' && (klasse || code[i] !== '/')) { if (code[i] === '[') klasse = true; if (code[i] === ']') klasse = false; i += code[i] === '\\' ? 2 : 1; }
        leeren(a + 1, Math.min(i, code.length)); i += 1; teile.push({ c: 'n', a, b: i });
      } else { if (z === '{') tiefe += 1; if (z === '}') tiefe -= 1; i += 1; teile.push({ c: z, a, b: i }); }
    }
  }
  return { maske: maske.join(''), teile };
}
/* Feste Texte, die der Code zusammensetzt: 'a' + 'b', ('a') + 'b', ['a', 'b'].join(''), 'a'.concat('b'), ['a', 'b']. → [{ t, a, b }] */
function zusammengesetzt(teile) {
  const s = [];
  const text = (x) => !!x && x.t !== undefined;
  const ist = (x, c) => !!x && x.c === c;
  const wort = (x, w) => ist(x, 'n') && x.wort === w;
  const kuerzen = () => {
    const n = s.length; const l = s[n - 1];
    if (text(l) && ist(s[n - 2], '+') && text(s[n - 3])) { s.splice(n - 3, 3, { t: s[n - 3].t + l.t, a: s[n - 3].a, b: l.b, neu: true }); return true; }
    if (!ist(l, ')')) return false;
    let k = n - 2; const im = [];
    while (k >= 0 && (text(s[k]) || ist(s[k], ','))) { if (text(s[k])) im.unshift(s[k]); k -= 1; }
    if (!ist(s[k], '(')) return false;
    const vor = s[k - 1];
    if (im.length === 1 && (!vor || (vor.c && !/[)\]n}]/.test(vor.c)) || wort(vor, 'return'))) { s.splice(k, n - k, { ...im[0], a: s[k].a, b: l.b }); return true; }
    if (wort(vor, 'concat') && ist(s[k - 2], '.') && text(s[k - 3]) && im.length) { s.splice(k - 3, n - k + 3, { t: s[k - 3].t + im.map((x) => x.t).join(''), a: s[k - 3].a, b: l.b, neu: true }); return true; }
    if (wort(vor, 'join') && ist(s[k - 2], '.') && ist(s[k - 3], ']') && im.length < 2) {
      let j = k - 4; const el = [];
      while (j >= 0 && (text(s[j]) || ist(s[j], ','))) { if (text(s[j])) el.unshift(s[j]); j -= 1; }
      if (ist(s[j], '[') && el.length > 1) { s.splice(j, n - j, { t: el.map((x) => x.t).join(im.length ? im[0].t : ','), a: s[j].a, b: l.b, neu: true }); return true; }
    }
    return false;
  };
  // Eine Liste nur aus Texten kann später über eine Variable verbunden werden: auch sie wird am Stück geprüft.
  const listen = [];
  const liste = () => {
    if (!ist(s[s.length - 1], ']')) return;
    let j = s.length - 2; const el = [];
    while (j >= 0 && (text(s[j]) || ist(s[j], ','))) { if (text(s[j])) el.unshift(s[j]); j -= 1; }
    if (ist(s[j], '[') && el.length > 1 && !(s[j - 1] && /[n)\]]/.test(s[j - 1].c) && s[j - 1].wort !== 'return')) listen.push({ t: el.map((x) => x.t).join(''), a: s[j].a, b: s[s.length - 1].b, liste: true });
  };
  for (const x of teile) { s.push(x); while (kuerzen()); liste(); }
  const aus = s.filter((x) => x.neu);
  return [...aus, ...listen.filter((l) => !aus.some((x) => l.a < x.b && x.a < l.b))].sort((x, y) => x.a - y.a);
}
/* ── Verkleidete Zeichen und geteilte Kennungen ──────────────────────────── */
/* Ein sichtbares Zeichen, das als Nummer dasteht (Text, Muster, HTML-Zeichenverweis, String.fromCharCode mit festen Zahlen), steht am Wächter
   vorbei im Kern. Es zählt selbst (Klasse gestaltung, Art zeichencode), und die Zeile zählt noch einmal so, als stünde das Zeichen da.
   Unsichtbares (Steuerzeichen, Leerraum, Richtungs- und Trennzeichen, Kombinierendes) ist als Nummer lesbarer und zählt nicht; auch ein
   Bereich in einem Muster (\u0000-\u001f) ist kein Zeichen. Eine geteilte Kennung ist ein Text ohne Leerraum mit mindestens zwei Teilen
   im Namen, den der Code aus festen Stücken zusammensetzt ('a.b.' + 'c.'): Klasse inhalte, Art geteilte-kennung. */
const ZEICHENCODE = /\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|&#x([0-9a-fA-F]{1,6});|&#([0-9]{1,7});/g;
const FESTE_CODES = /\bString\s*\.\s*from(?:CharCode|CodePoint)\s*\(\s*((?:0x[0-9a-fA-F]+|\d+)(?:\s*,\s*(?:0x[0-9a-fA-F]+|\d+))*)\s*,?\s*\)/g;
const SICHTBAR = /^[\p{L}\p{N}\p{P}\p{S}]+$/u;
const zeichenAus = (zahl) => (zahl <= 0x10ffff ? String.fromCodePoint(zahl) : '');
/* → { code, codes }: die Zeile mit den sichtbaren Zeichen am Klartext, dazu die ersetzten Schreibweisen. */
function zeichencodes(code) {
  const codes = [];
  const klar = code.replace(ZEICHENCODE, (ganz, a, b, c, d, e, stelle) => {
    if (/(?:^|[^\\])(?:\\\\)*\\$/.test(code.slice(0, stelle)) && ganz[0] === '\\') return ganz;   // \\u2713 ist der Text \u2713
    if (code[stelle - 1] === '-' || code[stelle + ganz.length] === '-') return ganz;
    const zeichen = zeichenAus(e !== undefined ? parseInt(e, 10) : parseInt(a || b || c || d, 16));
    if (!SICHTBAR.test(zeichen) || (ganz[0] === '&' && /[&<>"']/.test(zeichen))) return ganz;   // &#39; schützt HTML, dort geht das Zeichen selbst nicht
    codes.push(ganz);
    return zeichen;
  }).replace(FESTE_CODES, (ganz, zahlen) => {
    const text = zahlen.split(',').map((x) => zeichenAus(Number(x.trim()))).join('');
    if (!SICHTBAR.test(text)) return ganz;
    codes.push(normal(ganz));
    return "'" + text + "'";
  });
  return { code: klar, codes };
}
const GETEILTE_KENNUNG = /^[A-Za-z_][\w-]*(?:[.:/][A-Za-z_][\w-]*)+[.:/]?$/;

/* ── Klasse modul-kennung ────────────────────────────────────────────────── */
/* Kennungen eines Moduls (24.12.2026). Der Kern fragt nach einer Rolle oder einem Merkmal, das ein Modul nennt, nie nach dessen Kennung: sonst
   wirkt ein Modul mit anderer Kennung nicht. Welche Kennungen es gibt, steht in den Modulen desselben Stands: jede .json mit `modulTyp`
   außerhalb von MODULE_AUSSER. KENNUNG ist ein Wert unter einem Merkmal aus KENNUNGS_ARTEN. Schlüssel, `modulTyp` und die Namen der Tabellen
   (`zuordnung`, `inhalt`) sind es nicht: nach ihnen fragt der Kern, sie sind die Schnittstelle.

   Allgemeine Wörter (name, text, form) sind auch Kennungen. Statt einer Liste von Ausnahmen gelten zwei Regeln:
     1 Eine ZUSAMMENGESETZTE Kennung (Bindestrich, Punkt, Doppelpunkt oder ein Großbuchstabe im Wort: ein-format, someField) zählt an jeder Stelle,
       an der sie ganz steht: als Text, auch zusammengesetzt, in einem Muster, als Wert eines Attributs, als Name nach einem Punkt.
     2 Ein EINZELNES WORT zählt nur, wo der Code daneben sagt, dass er nach einer solchen Kennung fragt: im Vergleich mit einem Namen, als
       erstes Argument (Name der Funktion oder ihres ersten Parameters) und in einer festen Konstante (deren Name). Welche Wörter das sind,
       steht je Art in `wort`: x.id === 'umzug', wizardStarten('abc'), const WIZARD_IDS = ['abc'].
   Dazu: In einer Konstante zählen alle Kennungen, wenn eine zählt oder alle von derselben Art sind (nicht Art kennung). Ein Textschlüssel
   mit einer Kennung ('hilfe:<kennung>.titel') zählt wie die Kennung selbst, ein einzelnes Wort dort nur nach einem Namen aus TEXT_ART.
     3 Ein einzelnes Wort mit einer FESTEN BEDEUTUNG zählt auch dort, wo der Name daneben nichts sagt: im Vergleich (k === 'umzug'), als Rückfall
       (x || 'umzug'), als Rückgabewert, als erstes Argument, als Wert eines Merkmals mit „Feld“ im Namen. Feste Bedeutung hat, was ein
       Modul an einer von fünf Stellen nennt (BEDEUTUNGEN): ein Bereich, auch ein aufgelöster oder früherer; eine Gruppe von Bereichen; eine Lebenslage oder einer ihrer Bausteine; das
       Feld, das eine Rolle ausfüllt (`rollen`, `orte`); die Zeile einer Tabelle von Auswahlregeln. Für all das nennt das Modul die Rolle, der
       Kern braucht das Wort nie. Ein Wort, das selbst eine Rolle heißt (person), ist die Schnittstelle und zählt nicht.
       Nennt der Name daneben eine andere Art (x.typ === 'umzug', modus), zählt es nicht.
       Als Name einer Eigenschaft ({ x: … }) zählen Bereich, Auswahlregel und das Unterfeld einer Zeile (Rolle mit „Unterfeld“ am Ende).
     4 Ein FRÜHERER Name (Bereich oder Feld, den nur Dateien älterer Fassungen tragen) steht im Modul, das alte Dateien liest: `bereichAlt` und
       `kennungAlt` der Kennungs-Zuordnung, die Angaben je Stufe unter `stufen`. Trägt ihn kein heutiger Bereich und kein heutiges Feld, zählt er,
       auch als einzelnes Wort: in der Umstellung älterer Dateien (UMSTELLUNG) als Text, als Eigenschaft und als Name nach einem Punkt;
       als Bereich überall, wo der Code ihn aus `sektoren` liest (d.sektoren.beispiel, sektoren['beispiel']).
       FRUEHER_ANDERS nennt die Wörter, die dort etwas anderes heißen; aus `sektoren` gelesen zählen auch sie.
       Grenze: ein früheres Unterfeld aus einem einzelnen Wort (typ, art) erkennt die Regel nicht.
   Kein Fund: sonst der Name einer Eigenschaft in einem Objekt (mit Bindestrich, Punkt oder Doppelpunkt zählt er) und die Formate in einer Quelldatei für Formate (s. quelldateien).
   GRENZE: Ein einzelnes Wort ohne feste Bedeutung an einem Namen, der nichts sagt (k === 'name'), bleibt grün.
   Im öffentlichen Stand fehlen Module, dort gibt es weniger Kennungen und nie mehr Funde. Deshalb ist eine kleinere Zahl als in der
   Grundlinie in dieser Klasse kein Fehler; --grundlinie-schreiben senkt sie. */
const MODULE_AUSSER = /^(?:tests|docs|examples|node_modules)\/|fixtures\/|archiv\//;
const istModulpfad = (p) => p.endsWith('.json') && !MODULE_AUSSER.test(p);
const KENNUNGS_ARTEN = Object.freeze([
  { art: 'kennung', merkmal: /^(?:id|kennung|format)$/, wort: /^(?:id|ids|fid|kennung|kennungen)$/ },
  { art: 'motor', merkmal: /^motor$/, wort: /^(?:motor|engine)$/ },
  { art: 'ereignis', merkmal: /^ereignisse$/, wort: /^ereignis(?:se)?$/ },
  { art: 'assistent', merkmal: /^(?:wizards|wizardId|assistent)$/, wort: /^(?:wizards?|assistent)$/ },
  { art: 'lebenslage', merkmal: /[sS]ituationen$|^situationId$|^zwischenfrage$/, wort: /^(?:situation|anlass|lebenslage)$/ },
  { art: 'dokumenttyp', merkmal: /^typ$/, wort: /^(?:typ|dokumenttyp)$/, nur: /^bereich/, form: /-/ },   // ohne Bindestrich ist es die Art des Felds
  { art: 'richtung', merkmal: /^richtung$/, wort: /^richtung$/, form: /-/ },   // export und import sind Wörter des Kerns
  { art: 'auswahl', merkmal: /^wert$/, wort: /^wert$/, nur: /^bereich/ },   // die Codes einer Auswahl, nur aus Bereichen: `wert` heißt anderswo vieles
]);
/* Regel 3: die Stellen eines Moduls, die einem einzelnen Wort eine feste Bedeutung geben. `rolle` sind die Namen der Rollen selbst. */
const BEDEUTUNGEN = Object.freeze(['bereich', 'gruppe', 'lebenslage', 'stelle', 'zeilenfeld', 'auswahlregel']);
const ALS_EIGENSCHAFT = Object.freeze(['bereich', 'zeilenfeld', 'auswahlregel']);
const ANDERE_ART = /(?:^| )(?:typ|type|art|kind|modus|mode)$/;
/* Regel 4: wo der Kern ältere Dateien umstellt (Deklaration, Ordner), und die Wörter, die dort auch etwas anderes heißen. */
const UMSTELLUNG = /^(?:depotNormalisieren|UPGRADE_\w+|_UPGRADE_\w+|_upgrade\w+|_formerTextToCatalogue)$/;
const UMSTELLUNG_ORDNER = /^migrations\//;
const FRUEHER_ANDERS = Object.freeze({
  verwaltung: 'Name einer Ansicht der Anwendung',
  kinder: 'Name eines Abschnitts der Tabelle und der Rolle der Kinder',
  familienstand: 'Name eines Ereignisses',
});
const FRUEHERE_ARTEN = Object.freeze(['bereich-frueher', 'feld-frueher', 'heutig']);
function fruehereAus(modul, dazu) {
  const teile = (x) => String(x || '').split(/[./]/).filter(Boolean);
  const lesen = (x) => {
    if (Array.isArray(x)) { x.forEach(lesen); return; }
    if (!istObjekt(x)) return;
    if (typeof x.kennungAlt === 'string') {
      const [bereich, feld, ...unter] = teile(x.kennungAlt);
      dazu(x.bereichAlt || bereich, 'bereich-frueher'); dazu(feld, 'feld-frueher');
      for (const u of unter) if (u.includes('_')) dazu(u, 'feld-frueher');
      for (const n of teile(x.kennungNeu)) dazu(n, 'heutig');
    }
    Object.values(x).forEach(lesen);
  };
  lesen(modul.eintraege);
  const stufen = istObjekt(modul.eintraege) && istObjekt(modul.eintraege.stufen) ? Object.values(modul.eintraege.stufen).flat() : [];
  for (const s of stufen.filter(istObjekt)) {
    for (const k of ['area', 'toArea']) dazu(s[k], 'bereich-frueher');
    for (const k of ['field', 'from', 'text', 'mail', 'list']) dazu(s[k], 'feld-frueher');
    for (const f of [].concat(istObjekt(s.fields) ? Object.values(s.fields) : s.fields || [], (s.rows || []).flatMap((r) => Object.values(r)), s.then || [])) dazu(f, 'feld-frueher');
  }
}
const istObjekt = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function bedeutungenAus(modul, dazu) {
  if (/-filters$/.test(String(modul.inhalt)) && istObjekt(modul.eintraege)) for (const k of Object.keys(modul.eintraege)) dazu(k, 'auswahlregel');
  const lesen = (x, merkmal) => {
    if (Array.isArray(x)) {
      for (const y of x) {
        if (typeof y === 'string' && merkmal === 'aufgeloest') dazu(y, 'bereich');
        if (istObjekt(y) && Array.isArray(y.sektionen)) dazu(y.id, 'bereich');
        if (istObjekt(y) && /^(?:anlaesse|situationen|bausteine)$/.test(merkmal)) dazu(y.id, 'lebenslage');
        lesen(y, merkmal);
      }
    } else if (istObjekt(x)) {
      for (const [k, y] of Object.entries(x)) {
        if (merkmal === 'bereiche' && istObjekt(y) && Array.isArray(y.sektionen)) dazu(k, 'bereich');
        if (k === 'bereichAlt' && /-/.test(String(y))) dazu(y, 'bereich');
        if (merkmal === 'cluster' || k === 'cluster') dazu(y, 'gruppe');   // Zuordnung Bereich → Gruppe, oder die Gruppe am Bereich selbst
        if (merkmal === 'messreihe' && k === 'wenn' && istObjekt(y)) for (const w of Object.values(y)) dazu(w, 'kennung');   // der Name der Messreihe in der fremden Quelle
        if (merkmal === 'rollen' || merkmal === 'orte') { dazu(k, 'rolle'); for (const w of [].concat(y)) { dazu(w, 'stelle'); if (/Unterfeld$/.test(k)) dazu(w, 'zeilenfeld'); } }
        lesen(y, k);
      }
    }
  };
  lesen(modul, '');
}
const KENNUNG_FORM = /^[A-Za-z][\w-]*(?:[.:][\w-]+)*$/;
const ZUSAMMENGESETZT = /[-.:]|[a-z][A-Z]/;
/* Zwei Merkmale heißen wie eine Kennung und sind keine: `messreihe[].kennung` als LISTE nennt die Attribute der fremden Datei, aus denen sich ein
   Eintrag wiedererkennen lässt (der Name der Messreihe selbst, `wenn`, zählt); `standards[].id` der Standards-Seite ist die Nummer einer Zeile zum Lesen, das Format steht in seinem Modul.
   Nennt ein anderes Merkmal dasselbe Wort, zählt es: ein einzelner Text unter `kennung`, ein Format-Modul, `richtung`. */
const istFremderName = (modul, ueber, merkmal, wert) => (ueber === 'messreihe' && merkmal === 'kennung' && Array.isArray(wert) && wert.every((x) => typeof x === 'string'))
  || (modul.inhalt === 'standards-seite' && ueber === 'standards' && merkmal === 'id');
/* Text eines Moduls → [[kennung, art], …]; kein Modul: leer. */
function kennungenAus(text) {
  let modul = null;
  if (typeof text !== 'string' || !text.includes('"modulTyp"')) return [];
  try { modul = JSON.parse(text); } catch (_) { return []; }
  if (!modul || typeof modul.modulTyp !== 'string') return [];
  const nebenbei = modulWoerter(modul);
  const arten = KENNUNGS_ARTEN.filter((k) => !k.nur || k.nur.test(modul.modulTyp));
  const aus = new Map();
  const dazu = (merkmal, wert) => { if (KENNUNG_FORM.test(wert)) for (const k of arten) if (k.merkmal.test(merkmal) && (!k.form || k.form.test(wert))) aus.set(wert + '\n' + k.art, [wert, k.art]); };
  const lesen = (x, merkmal) => {
    if (typeof x === 'string') dazu(merkmal, x);
    else if (Array.isArray(x)) x.forEach((y) => lesen(y, merkmal));
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (!istFremderName(modul, merkmal, k, y)) lesen(y, k);
  };
  lesen(modul, '');
  bedeutungenAus(modul, (wert, art) => { if (typeof wert === 'string' && KENNUNG_FORM.test(wert)) aus.set(wert + '\n' + art, [wert, art]); });
  fruehereAus(modul, (wert, art) => { if (typeof wert === 'string' && KENNUNG_FORM.test(wert)) aus.set(wert + '\n' + art, [wert, art]); });
  return [...aus.values(), ...nebenbei];
}
/* Wörter eines Inhaltsmoduls, das eine Liste ist (`eintraege` als Texte oder als Zeilen mit `id`; `words`), und die Namen der Dokumente eines Moduls. */
function modulWoerter(modul) {
  const namen = modul.modulTyp === 'dokumente' && istObjekt(modul.dokumente) ? Object.keys(modul.dokumente).map((n) => [n, 'dokumentname']) : [];
  const liste = Array.isArray(modul.words) ? modul.words : modul.modulTyp === 'inhalt' && Array.isArray(modul.eintraege) ? modul.eintraege : [];
  const w = liste.map((x) => (typeof x === 'string' ? x : x && x.id)).filter((x) => typeof x === 'string' && WORT_IM_CODE.test(x));
  const zeilen = modul.modulTyp === 'formatZuordnung' && istObjekt(modul.zeilen) && istObjekt(modul.zeilen['called-formats']) ? Object.values(modul.zeilen['called-formats']) : [];
  const formate = zeilen.concat(modul.modulTyp === 'formatCode' && Array.isArray(modul.files) ? modul.files.map((f) => f && f.format) : []);
  for (const f of formate) if (typeof f === 'string') namen.push([f, 'formatname']);
  return namen.concat(w.length >= 3 ? w.map((x) => [x, 'wort:' + (modul.inhalt || modul.modulTyp)]) : []);
}
let wortlisten = [];   // je Inhaltsmodul die Menge seiner Wörter
let dokumentnamen = new Set();   // „pv bmj“ für pvBmj
let formatnamen = new Set();   // „sd-jwt“: der Teil vor dem Punkt im Namen einer Aufgabe
const nurWort = (art) => art === 'dokumentname' || art === 'formatname' || art.startsWith('wort:');
let kennungen = new Map();   // Kennung → Set der Arten
let fruehere = new Map();   // früherer Name → Set aus bereich-frueher, feld-frueher; ohne die Namen, die heute noch gelten
function kennungenSetzen(...alleListen) {
  const listen = alleListen.map((l) => l.filter(([, art]) => !nurWort(art)));
  const jeListe = new Map();
  dokumentnamen = new Set();
  anlaesse = new Set(alleListen.flat().filter(([w, art]) => /^(?:ereignis|lebenslage)$/.test(art) && w.length > 3).map(([w]) => w));
  formatnamen = new Set(alleListen.flat().filter(([, art]) => art === 'formatname').map(([w]) => w));
  for (const [w, art] of alleListen.flat()) { if (art === 'dokumentname') dokumentnamen.add(woerter(w)); else if (art.startsWith('wort:')) jeListe.set(art, (jeListe.get(art) || new Set()).add(w)); }
  wortlisten = [...jeListe.values()];
  kennungen = new Map();
  fruehere = new Map();
  const heutig = new Set(listen.flat().filter(([, art]) => art === 'heutig').map(([w]) => w));
  for (const [w, art] of listen.flat()) if (art !== 'heutig' && FRUEHERE_ARTEN.includes(art) && !heutig.has(w)) fruehere.set(w, (fruehere.get(w) || new Set()).add(art));
  for (const [w, art] of listen.flat()) if (!FRUEHERE_ARTEN.includes(art)) kennungen.set(w, (kennungen.get(w) || new Set()).add(art));
  for (const [w, arten] of kennungen) if (arten.delete('rolle')) { arten.delete('stelle'); if (!arten.size) kennungen.delete(w); }
}
const hatBedeutung = (w, arten = BEDEUTUNGEN) => kennungen.has(w) && arten.some((a) => kennungen.get(w).has(a));
const istZusammengesetzt = (w) => ZUSAMMENGESETZT.test(w) && kennungen.has(w) && [...kennungen.get(w)].some((a) => a !== 'auswahl');
/* Nennt der Name neben der Kennung ihre Art? Für `auswahl` muss er ganz so heißen; `id` passt zu jeder anderen Art. */
function nameNennt(name, w) {
  const arten = kennungen.get(w);
  if (!arten || !name) return false;
  const teile = teileVon(name);
  return KENNUNGS_ARTEN.some((k) => (k.art === 'auswahl' ? arten.has(k.art) && k.wort.test(name)
    : (arten.has(k.art) || (k.art === 'kennung' && [...arten].some((a) => a !== 'auswahl'))) && teile.some((t) => k.wort.test(t))));
}
/* Kennung in einem Textschlüssel: 'art:kennung' oder 'art:kennung.rest'. Ein einzelnes Wort zählt nur nach einem Namen aus TEXT_ART. */
const TEXT_ART = /^(?:bereich|anlass|lebenslage|feld|hilfe|assistent|wizard|format):/;
const imTextschluessel = (t) => { const e = /^([\w-]+)[./][\w./-]*$/.exec(t); if (e && /[a-z][A-Z]/.test(e[1]) && istZusammengesetzt(e[1])) return true; const m = /^[a-z][a-zA-Z]*:([\w-]+)(?:\.[\w.-]*)?$/.exec(t); return !!m && (istZusammengesetzt(m[1]) || (TEXT_ART.test(t) && nameNennt('id', m[1]))); };
const ATTRIBUT_WERT = /(?<![\w-])(?!(?:id|class|for|href|src|type|name)=)[a-z][\w-]*=(["'])([\w.:-]+)\1/g;
const kennungenInMarkup = (text) => [...text.matchAll(ATTRIBUT_WERT)].filter((m) => istZusammengesetzt(m[2])).map((m) => ({ inhalt: m[2], stelle: m.index }));
/* Regel 4 → [{ inhalt, stelle }]. */
function fruehereNamen({ maske, teile }, inUmstellung) {
  if (!fruehere.size) return [];
  const aus = new Map();
  const dazu = (inhalt, stelle) => aus.set(stelle + '\n' + inhalt, { inhalt, stelle });
  const zaehlt = (w, stelle) => fruehere.has(w) && inUmstellung(stelle) && !Object.prototype.hasOwnProperty.call(FRUEHER_ANDERS, w);
  const istBereich = (w) => fruehere.has(w) && fruehere.get(w).has('bereich-frueher');
  const ist = (x, c) => !!x && x.c === c;
  teile.forEach((x, i) => {
    if (x.t !== undefined) {
      let k = i - 1;
      if (ist(teile[k], '[')) { k -= 1; while (ist(teile[k], '.') || ist(teile[k], '?')) k -= 1; if (ist(teile[k], 'n') && teile[k].wort === 'sektoren' && istBereich(x.t)) dazu(x.t, x.a); }
      if (zaehlt(x.t, x.a)) dazu(x.t, x.a);
    } else if (x.wort && ist(teile[i + 1], ':') && (ist(teile[i - 1], '{') || ist(teile[i - 1], ',')) && zaehlt(x.wort, x.a)) dazu(x.wort, x.a);
  });
  for (const m of maske.matchAll(/(?:\?\.|\.)\s*([A-Za-z_]\w*)(?![\w$])/g)) {
    const stelle = m.index + m[0].length - m[1].length;
    if ((istBereich(m[1]) && /\bsektoren[)\s]*$/.test(maske.slice(Math.max(0, m.index - 60), m.index))) || zaehlt(m[1], stelle)) dazu(m[1], stelle);
  }
  return [...aus.values()];
}
/* `gruppeAn(stelle)`: Name der Deklaration dort; `ersterParameter(name)`: der einer Funktion derselben Datei. → [{ inhalt, stelle }] */
function modulKennungen({ code, maske, teile }, gruppeAn, ersterParameter) {
  if (!kennungen.size) return [];
  const aus = new Map();
  const dazu = (inhalt, stelle) => aus.set(stelle + '\n' + inhalt, { inhalt, stelle });
  const ist = (x, c) => !!x && x.c === c;
  const text = (x) => !!x && x.t !== undefined;
  const listen = new Map();   // Klammer, mit der die Liste einer Konstante beginnt → ihre Texte
  teile.forEach((x, i) => {
    if (!text(x)) {
      const roh = x.c === 'n' && x.wort === undefined ? code.slice(x.a, x.b) : '';
      if (x.wort && ist(teile[i + 1], ':') && (ist(teile[i - 1], '{') || ist(teile[i - 1], ',')) && hatBedeutung(x.wort, ALS_EIGENSCHAFT)) dazu(x.wort, x.a);
      if (roh[0] === '/') for (const m of roh.replace(/\\([-.:/])/g, '$1').matchAll(/[A-Za-z][\w-]*(?:[.:][\w-]+)*/g)) if (istZusammengesetzt(m[0])) dazu(m[0], x.a);
      return;
    }
    const schluessel = ist(teile[i + 1], ':') && (ist(teile[i - 1], '{') || ist(teile[i - 1], ','));
    if (schluessel && !/[-.:]/.test(x.t)) { if (hatBedeutung(x.t, ALS_EIGENSCHAFT)) dazu(x.t, x.a); return; }
    const imSchluessel = imTextschluessel(x.t);
    if (istZusammengesetzt(x.t) || imSchluessel) dazu(x.t, x.a);
    for (const m of x.t.includes('=') ? kennungenInMarkup(x.t.replace(/\\(["'])/g, '$1')) : []) dazu(m.inhalt, x.a);
    if (KONSTANTE.test(gruppeAn(x.a))) {
      let j = i - 1;
      while (text(teile[j]) || ist(teile[j], ',')) j -= 1;
      if (ist(teile[j], '[')) listen.set(teile[j], [...(listen.get(teile[j]) || []), x]);
    }
    if (!kennungen.has(x.t)) return;
    const namen = [];
    let k = i - 1;
    if (ist(teile[k], '=') && ist(teile[k - 1], '=')) {
      while (ist(teile[k], '=') || ist(teile[k], '!')) k -= 1;
      let vorn = k;   // `typeof x.id` vergleicht eine Typangabe, keine Kennung
      while (ist(teile[vorn], 'n') && (ist(teile[vorn - 1], '.') || ist(teile[vorn - 1], '?'))) { vorn -= 1; while (ist(teile[vorn], '.') || ist(teile[vorn], '?')) vorn -= 1; }
      if (ist(teile[k], 'n') && !(ist(teile[vorn - 1], 'n') && teile[vorn - 1].wort === 'typeof')) namen.push(teile[k].wort);
    }
    k = i + 1;
    if ((ist(teile[k], '=') || ist(teile[k], '!')) && ist(teile[k + 1], '=')) {
      while (ist(teile[k], '=') || ist(teile[k], '!')) k += 1;
      let letzter = null;
      while (ist(teile[k], 'n') || ist(teile[k], '.') || ist(teile[k], '?')) { if (teile[k].wort) letzter = teile[k].wort; k += 1; }
      namen.push(letzter);
    }
    if (ist(teile[i - 1], '(') && ist(teile[i - 2], 'n') && teile[i - 2].wort) namen.push(teile[i - 2].wort, ersterParameter(teile[i - 2].wort));
    if (namen.some((n) => nameNennt(n, x.t))) dazu(x.t, x.a);
    if (!hatBedeutung(x.t)) return;
    const vor = teile[i - 1], davor = teile[i - 2];
    const andere = namen.length && namen.every((n) => ANDERE_ART.test(teileVon(n || '').join(' ')));
    if ((namen.length && !andere) || (ist(vor, '|') && ist(davor, '|')) || (ist(vor, '?') && ist(davor, '?')) || (ist(vor, 'n') && vor.wort === 'return')
      || (ist(vor, ':') && ist(davor, 'n') && /feld|field/i.test(davor.wort || ''))) dazu(x.t, x.a);
  });
  for (const liste of listen.values()) {
    const name = gruppeAn(liste[0].a);
    const bekannt = liste.filter((x) => kennungen.has(x.t) && [...kennungen.get(x.t)].some((a) => a !== 'auswahl'));
    const eineArt = KENNUNGS_ARTEN.some((k) => k.art !== 'kennung' && k.art !== 'auswahl' && liste.every((x) => kennungen.has(x.t) && kennungen.get(x.t).has(k.art)));
    if (eineArt || bekannt.some((x) => istZusammengesetzt(x.t) || nameNennt(name, x.t))) for (const x of bekannt) dazu(x.t, x.a);
  }
  for (const m of maske.matchAll(/(?<=[\w$\])]\s*\??\.\s*)[a-z][a-z0-9]*[A-Z]\w*(?![\w$])/g)) if (istZusammengesetzt(m[0]) && kennungen.get(m[0]).has('kennung')) dazu(m[0], m.index);
  return [...aus.values()];
}

/* Zusammenhängende Skriptzeilen als ein Text; stelle → Zeile. */
function skripte(zeilen) {
  const aus = []; let offen = null;
  for (const z of zeilen) {
    if (z.ctx !== 'script') { offen = null; continue; }
    if (z.lang || istListenRegion(z.region) || (z.region && LEERE_REGION.test(z.code))) continue;
    if (!offen) aus.push(offen = { zeilen: [], ab: [], code: '' });
    offen.zeilen.push(z); offen.ab.push(offen.code.length); offen.code += z.code + '\n';
  }
  return aus;
}
/* Inhalt in jeder Schreibweise (24.12.2026): gelesen werden die Zeichen des ganzen Skripts (codeZerlegen), nicht seine Zeilen. Ein Umbruch, ein
   Anführungszeichen oder ein ?. ändert nichts. → [{ klasse, art, stelle, inhalt }]
   laendertabelle  ein Land als Schlüssel eines Objekts, als Ziel einer Zuweisung, als erster Eintrag eines Paars oder als Fall (case), s. laenderDer.
   wortliste       drei verschiedene Wörter derselben Wortliste eines Moduls in einer Deklaration, in Texten jeder Art oder als Schlüssel.
   dokument        der Name eines Dokuments, das ein Modul trägt (pvBmj, PV_BMJ), an jeder Stelle: Konstante, Funktion, Eigenschaft, Text.
   formataufruf    ein Format mit seinem Namen statt über die Rolle (_calledFormat); auch der Name einer Aufgabe als fester Text ('sd-jwt.open'). In einer
                   Quelldatei stehen die Namen ihrer eigenen Aufgaben, dort zählt der Text nicht.
   formatkennung   die Kennung eines Formats als Text ('fhir+json', 'dpv:hasPurpose') oder als Eigenschaft (obj.resourceType); nicht in einer Quelldatei, deren Kopf den Standard nennt
                   („Standard: …“), und nicht in einem Baustein eines Dienstes (s. dienstdateien). Die eigenen Typen: EIGENE_TYPEN.
   wort            ein Wort an einem zusammengesetzten Text: Bindestrich ('-Sicherung'), Einheit (' KB'), Antwort oder Bindewort (' ja '), Dateiname; ein Wort in
                   einer ausgegebenen Kennung ('//Termine//', in einer Quelldatei auch 'gruppe-' vor einer Nummer).
   internes-wort   ein Name, den nur der Code kennt, sichtbar vor oder hinter einem Trennzeichen (e.art + ' · ').
   sprachvorliebe  eine Sprache mit Namen vor den anderen (value.de || value.en).
   adressfolge     Postleitzahl und Ort in fester Folge verbunden.
   symbolmass, mass, linie  die Größe eines Symbols im Aufruf (icon(x, 18)), width/height/stroke-width mit fester Zahl, eine Linie aus Unterstrichen.
   amtskuerzel, datumskuerzel, hausfarbe, angaben-name  interne Namen, s. INTERNE_NAMEN.
   anfuehrungszeichen  Zeichen, die nur manche Sprachen setzen („ « ‚).
   farbrolle       ein Gestaltungstoken in einer Liste mit einer Zahl (['--x', 0.51]) oder als Paar in einer Tabelle ([['--x', '--y']]).
   sprachmuster    ein Muster mit Wortendungen, mit Umlaut oder mit den Zeichen, die ein falsch gelesener Umlaut hinterlässt.
   codelisten-fassung  Prüfsumme oder Tag einer Fassung als Angabe, und der Leser einer Codeliste mit festem Namen.
   lizenz          die feste Kennung einer Lizenz.
   fachzahl        eine Menge, die aus einer Angabe und festen Zahlen entsteht (anzahl * 2 * 10); Umrechnung von Zeit und Bytes ist keine. */
const LAENDER = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const istLand = (w) => /^(?:[A-Z]{2}|[a-z]{2})$/.test(w) && LAENDER.of(w.toUpperCase()) !== undefined;
const AUSWEICHNAME = /^(?:default|other|others|else|andere|sonst|alle|all|_|\*)$/i;
/* Welche Schlüssel einer Tabelle Länder sind: [{ w, i, liste }] → [i]. Großbuchstaben mit einer Zahl, einer Liste oder einem Objekt immer, mit einem anderen
   Wert, wenn mindestens die Hälfte der Schlüssel Länder sind; Kleinbuchstaben ab zwei Ländern, wenn sonst nur ein Ausweichname daneben steht. */
function laenderDer(eintraege) {
  const laender = eintraege.filter((e) => istLand(e.w));
  const gross = laender.filter((e) => e.w === e.w.toUpperCase()), klein = laender.filter((e) => e.w !== e.w.toUpperCase());
  const namen = new Set(eintraege.map((e) => e.w));
  const aus = gross.filter((e) => e.liste || gross.length * 2 >= eintraege.length);
  if (new Set(klein.map((e) => e.w)).size >= 2 && [...namen].every((w) => istLand(w) || AUSWEICHNAME.test(w))) aus.push(...klein);
  return aus.map((e) => e.i);
}
const FORMAT_RUFER = new Set(['_formatFunction', '_formatFunctionIf', '_formatTask']);
const FORMATKENNUNG = /^(?:[a-z][a-z0-9.-]*\+(?:json|xml|jwt|jws|jwe|sd-jwt|cbor|cose|zip)|(?!image\/)[a-z]+\/[a-z0-9.-]+\+(?:json|xml|jwt|sd-jwt|cbor)|(?:dpv|dct|dcterms|dcat|skos|foaf|schema|fhir|edci|elm|vcard|prov|odrl):[A-Za-z]\w*|[a-z_]+\.jwt|dcql_query|link:[a-z][a-z-]+)$/;
/* Die eigenen Typen von Unterschrift und Verschlüsselung (typ im Kopf von JWS und JWE) sind Teil der Prüfung und stehen fest im Kern. Geschlossene Liste,
   Name und Inhalt: ein weiterer Name, ein anderer Inhalt oder derselbe Inhalt an anderer Stelle ist ein Fund. */
const EIGENE_TYPEN = Object.freeze({ JWS_TYP: 'vc+jwt', RELEASE_MANIFEST_JWS_TYP: 'vivodepot-manifest+jws', ANTWORT_JWS_TYP_SCHREIBEN: 'vivodepot-antwort+jwt', ANTWORT_JWS_TYP: 'vivodepot-antwort+jwt',
  VERZEICHNIS_JWE_TYP: 'vivodepot-verzeichnis+jwe', ANTWORT_JWE_TYP: 'vivodepot-antwort+jwe', EMPFAENGER_JWE_TYP: 'vivodepot-empfaenger+jwe' });
/* Eigene Kennungen, die in ausgegebenen Nachweisen stehen: fest in genau dieser Datei, mit Name und Inhalt; in crypto/ ist jede andere ein Fund. */
const KENNUNGEN_JE_DATEI = Object.freeze({ 'crypto/answer-key.js': [' vivodepot-', ' vivodepot-sdjwt-ausgabe-selbstprobe-1/'],
  'crypto/issuer-form-v1.js': ['lines vivodepot-herausgeber-angaben/1'],
  'crypto/sd-jwt.js': ['SELF_STATED_TYPE vivodepot-selbstauskunft+jwt', 'iss urn:vivodepot:selbstauskunft', 'vct urn:vivodepot:credential', '_typ vivodepot-oid4vp-praesentation-entwurf'] });
const EIGENE_KENNUNG = /^(?:urn:vivodepot:|vivodepot-)/;
const TYPNAME = /(?:^|_)JW[SE]_TYP(?:_|$)/;
/* Namen einer Art, die nur der Code kennt; hinter ihnen steht kein Text eines Sprachmoduls. */
const ARTNAME = /^(?:art|kind|rolle)$/;
const TRENNZEICHEN = /^\s*[·•|–—:]\s+$|^\s+[·•|–—]\s*$/;
const SPRACHKUERZEL = /^(?:de|en|fr|it|es|pt|nl|el|ka|ar|pl|tr|uk|ru)$/;
const POSTLEITZAHL = /^(?:plz|postleitzahl|postal_?code|post_?code|zip(?:_?code)?)$/i, ORTSNAME = /^(?:ort|wohnort|city|town|locality|stadt)$/i;
/* Interne Namen, die mit der englischen Umbenennung gehen (24.12.2026): kein Nutzer sieht sie, ein Modul nennt sie als Schlüssel. Geschlossene Liste, die nur
   kürzer wird; ein weiterer Name derselben Sorten ist ein Fund: Kürzel einer deutschen Stelle im Namen, deutsche Kürzel eines Datumsmusters, der Name
   eines Tokens nach einer Farbe des Hauses, und in einer Quelldatei der Name von Angaben (kernel.settings, kernel.terms), der kein Format nennt. */
const INTERNE_NAMEN = Object.freeze({
  amtskuerzel: ['bmjBaustein', 'wizBmjBaustein'],
  datumskuerzel: ['_JJJJ_MM_TT'],
  angaben: ['advanceDirectives', 'beziehungen', 'bildungsnachweis', 'fhir', 'ips-vorsorge', 'question-sheet', 'sektionen', 'snomed', 'vertretung'],
  kennungsvorsatz: ['entry-', 'fold-', 'group-', 'kette-', 'kind-datei-', 'step-'],
  meldungskennung: ['link:kind-not-shared'],
});
const AMTSKUERZEL = /(?:^| )(?:bmjv?|bzga|bioeg|bbk|bfarm|gkv|rki|destatis|bamf)(?: |$)/, DATUMSKUERZEL = /JJJJ|(?:^|[^A-Za-z])TT(?![A-Za-z])/, HAUSFARBE = /^--(?:salbei|tinte|koralle|nebel|moos)(?:-|$)/;
const SYMBOLNAME = /icon|symbol(?!en)|glyph/i;
const SVG_EINFACH = /<(?:g|path|circle|ellipse|rect|line|polyline|polygon)\b/;   // eine gezeichnete Form zählt schon ganz, mit jedem Maß
const FESTES_MASS = /(?:^|[\s"'<])(?:width|height|stroke-width)=\\?["']?\d+(?:\.\d+)?/g, LINIE = /_{4,}/;
/* Endungen, die den Gegenstand eines Standards nennen (CodeSystem, Questionnaire, SD-JWT VC), in jeder Sprache gleich. */
const STANDARD_ENDUNGEN = new Set(['-codesystem.json', '-questionnaire.json', '-sd-jwt-vc.json']);
/* Teil eines Dateinamens: ein Wort mit Binde- oder Unterstrich, in einem Ausdruck, dessen Namen von einer Datei handeln. */
const NAMENSTEIL = /^[-_]?(?:[A-Za-zÄÖÜäöüß]{3,}[-_])+$|^[-_][a-zäöüß]{3,}(?:-[a-zäöüß]+)*$/, DATEIKONTEXT = /datei|file|download|herunterlad|suffix|stem/i;
const GANZER_DATEINAME = /^[a-zäöüß][a-zäöüß-]{2,}\.(?:pdf|json|html|zip|csv|txt|docx|ics|vcf)$/;
const ZWEIWORT = /^(?!(?:Content|Cache|Accept|Last|Basic|Bearer)-)[A-ZÄÖÜ][a-zäöüß]{2,}-(?:[A-ZÄÖÜ][a-zäöüß]{2,})?$/;
/* Ein Wort in einer ausgegebenen Kennung: '-//Name//Termine//DE', 'gruppe-' vor einer Nummer. */
const WORT_IN_KENNUNG = /\/\/[A-ZÄÖÜ][a-zäöüß]{2,}\/\//, WORTVORSATZ = /^[a-zäöüß]{4,}-$/;
const FORMATEIGENSCHAFT = new Set(['resourceType', 'dcql_query', 'dcqlQuery']);
const KURZWORT = /^\s*(?:ja|nein|yes|no|und|oder|and|or|von|bis|from|to|schon drin)\s*$/;
const EINHEIT_AM_TEXT = /^\s*(?:[KMGT]i?B|Bytes?)\b[\s).,;:]*$/;
const STRICHWORT = /^-(?:[A-ZÄÖÜ][a-zäöüß]{2,}|(?:von|bis|und|oder|and|for)-)/;
const DATEINAME_TEIL = /^-?[a-zäöüß][a-zäöüß-]{2,}\.(?:pdf|json|html|xml|zip|csv|txt|docx|ics|vcf|gif|png)$/;
const ANFUEHRUNG = /[„“”«»‚‘]/;   // ‹ und › allein sind im Kern Pfeile
const LIZENZ = /^(?:CC-BY(?:-[A-Z]{2})*-\d\.\d|CC0-\d\.\d|EUPL-\d\.\d|OFL-\d\.\d|Apache-\d\.\d|MIT|[AL]?GPL-\d\.\d(?:-only|-or-later)?|BSD-\d-Clause|MPL-\d\.\d|ISC|cc-by(?:-[a-z]{2})*-\d\.\d|cc0-\d\.\d|eupl-\d\.\d|ofl-\d\.\d)$/;
const FASSUNG = /^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const LISTENNAME = /ISO_?\d|_PIN$|CODE_?LIST|VALUE_?SET|SNOMED|LOINC|ICD|ATC|UCUM/i;   // ein Tag zählt nur an einer Liste; der Stand eines Vertrauensankers ist keiner
const LISTENLESER = /^_?(?:lies|lese|read|load|lade)?_?(?:CodeListe|codeListe|codeList|CodeList|codeliste|Codeliste)(?:n|s)?(?:Lesen|Laden|Holen)?$/;
/* Ein Muster nennt Wortendungen: am Ende des Worts eine Auswahl aus mindestens drei kurzen Buchstabenfolgen. */
const ENDUNGSMUSTER = /\((?:\?:)?[a-zäöüß]{1,5}(?:\|[a-zäöüß]{1,5}){2,}\)\??\$/;
const CSS_EINHEIT = /^(?:px|r?em|pt|pc|mm|cm|in|ex|ch|v[hw]|vmin|vmax|m?s|deg|fr|dpi)$/;
const nenntEndungen = (m) => { const e = ENDUNGSMUSTER.exec(m); return !!e && !e[0].replace(/^\((?:\?:)?|\)\??\$$/g, '').split('|').every((x) => CSS_EINHEIT.test(x)); };
const UMLAUT_IM_MUSTER = /[ÄÖÜäöüßÃ]|\\u00(?:c3|[cdef][0-9a-f])/i;
const BUCHSTABENKLASSE = /\[[^\]]*(?:a-z|A-Z)[^\]]*\]/g;   // [A-Za-zÄÖÜäöüß] nimmt jeden Buchstaben an; das ist keine Sprachregel
const UMRECHNUNG = new Set([7, 8, 12, 24, 60, 100, 360, 365, 1000, 1024, 3600, 86400]);
const MENGENNAME = /(?:^| )(?:anzahl|personen?|leute|count|people|persons|heads?|koepfe|liter|litres?|kilo|kg|gramm|menge|bedarf|amount|quantity)(?: |$)/;
/* Zu jeder Klammer: die Einträge ihrer Tabelle, und welche Funktion eine Stelle umschließt. `tabelle(eintraege, i)` läuft beim Schließen. */
function klammernLesen(teile, tabelle) {
  const ist = (i, c) => !!teile[i] && teile[i].c === c;
  const stapel = [{ art: '', eintraege: [], fn: 0 }]; const funktion = new Int32Array(teile.length);
  let nr = 0;
  for (let i = 0; i < teile.length; i += 1) {
    const x = teile[i]; const oben = stapel[stapel.length - 1];
    funktion[i] = oben.fn;
    if (x.c === '{' || x.c === '[' || x.c === '(' || x.c === '${') {
      let fn = oben.fn;
      if (x.c === '{' && ((ist(i - 1, '>') && ist(i - 2, '=')) || (ist(i - 1, ')') && teile[i - 1].kopf))) fn = (nr += 1);
      const kopf = x.c === '(' && !!teile[i - 1] && (teile[i - 1].wort === 'function' || (!!teile[i - 2] && teile[i - 2].wort === 'function'));
      if (x.c === '[' && oben.art === '[' && teile[i + 1] && typeof teile[i + 1].t === 'string' && ist(i + 2, ',')) oben.eintraege.push({ w: teile[i + 1].t, i: i + 1, liste: true, paar: true });
      stapel.push({ art: x.c, eintraege: [], fn, kopf });
    } else if ((x.c === '}' || x.c === ']' || x.c === ')') && stapel.length > 1) {
      const zu = stapel.pop();
      if (x.c === ')') x.kopf = zu.kopf;
      if (zu.eintraege.length) tabelle(zu.eintraege.filter((e) => zu.art === '{' || e.paar));
    } else if (oben.art === '{' && (ist(i - 1, '{') || ist(i - 1, ',')) && ist(i + 1, ':')) {
      const wert = teile[i + 2];
      oben.eintraege.push({ w: x.t !== undefined ? x.t : x.wort, i, liste: !!wert && (/^[[{-]$/.test(wert.c || '') || /^\d/.test(wert.wort || '')) });
    }
  }
  return funktion;
}
function inhaltAnZeichen(teile, code, gruppeAn, istQuelldatei, kenntFormat = istQuelldatei, datei = '') {
  const aus = [], jeGruppe = new Map(), ziele = new Map();
  const ist = (i, c) => !!teile[i] && teile[i].c === c;
  const text = (i) => (teile[i] && teile[i].t !== undefined ? teile[i].t : null);
  const zahl = (i) => (teile[i] && /^\d[\d_]*$/.test(teile[i].wort || '') ? Number(teile[i].wort.replace(/_/g, '')) : null);
  const dazu = (klasse, art, i, inhalt) => aus.push({ klasse, art, stelle: teile[i].a, inhalt });
  const land = (i) => dazu('rechtsraum', 'laendertabelle', i, text(i) !== null ? text(i) : teile[i].wort);
  /* Der Name, unter dem ein Text steht: sein Schlüssel, seine Konstante oder die Angabe, mit der er verglichen wird. */
  const nameVor = (i) => {
    for (let k = i - 1; k > i - 16 && k > 0 && !/^[;{}]$/.test(teile[k].c || ''); k -= 1) if ((ist(k, ':') || ist(k, '=')) && teile[k - 1] && !ist(k - 1, '=')) return teile[k - 1].t !== undefined ? teile[k - 1].t : (teile[k - 1].wort || '');
    return '';
  };
  const zuweisung = (i) => ist(i, '=') && !ist(i + 1, '=') && !ist(i + 1, '>');
  const funktion = klammernLesen(teile, (eintraege) => laenderDer(eintraege).forEach(land));
  // Eine Quelldatei steht als Ganzes in einer Hülle: dort zählt je Funktion, sonst je Deklaration.
  const gruppe = (i) => { const g = istQuelldatei ? funktion[i] : gruppeAn(teile[i].a); if (!jeGruppe.has(g)) jeGruppe.set(g, wortlisten.map(() => new Map())); return jeGruppe.get(g); };
  for (let i = 0; i < teile.length; i += 1) {
    const t = text(i), w = t !== null ? t : teile[i].wort;
    if (teile[i].c === 'n' && w === undefined && code[teile[i].a] === '/') {   // ein Muster
      const m = code.slice(teile[i].a, teile[i].b);
      if (nenntEndungen(m) || UMLAUT_IM_MUSTER.test(m.replace(BUCHSTABENKLASSE, ''))) dazu('sprache', 'sprachmuster', i, m);
      continue;
    }
    if (teile[i].mitte !== undefined && TRENNZEICHEN.test(teile[i].mitte)) {   // `${e.art} · ${e.adresse}`
      let nach = i + 1; while (teile[nach] && teile[nach].wort && (ist(nach + 1, '.') || ist(nach + 1, '?'))) nach += ist(nach + 1, '?') ? 3 : 2;
      const art = [i - 1, nach].find((k) => teile[k] && ARTNAME.test(teile[k].wort || '') && ist(k - 1, '.'));
      if (art !== undefined) dazu('sprache', 'internes-wort', i, art < i ? teile[art].wort + teile[i].mitte : teile[i].mitte + teile[art].wort);
    }
    if (typeof w !== 'string') continue;
    if (!istQuelldatei && AMTSKUERZEL.test(woerter(w)) && /^[\w$-]+$/.test(w) && !INTERNE_NAMEN.amtskuerzel.includes(w)) dazu('rechtsraum', 'amtskuerzel', i, w);
    if (DATUMSKUERZEL.test(w) && !INTERNE_NAMEN.datumskuerzel.includes(w)) dazu('sprache', 'datumskuerzel', i, w);
    if (HAUSFARBE.test(w)) dazu('gestaltung', 'hausfarbe', i, w);
    if (istQuelldatei && t === null && /^(?:settings|terms)$/.test(w) && ist(i - 1, '.') && ist(i + 1, '(') && text(i + 2) !== null && !formatnamen.has(text(i + 2)) && !INTERNE_NAMEN.angaben.includes(text(i + 2))) dazu('modul-kennung', 'angaben-name', i, text(i + 2));
    if (t === null && SYMBOLNAME.test(w) && ist(i + 1, '(')) {   // icon(x, 18)
      for (let k = i + 2, tief = 1; teile[k] && tief && k < i + 60; k += 1) {
        if (/^[([{]$/.test(teile[k].c || '')) tief += 1; else if (/^[)\]}]$/.test(teile[k].c || '')) tief -= 1;
        else if (tief === 1 && zahl(k) > 4 && ist(k - 1, ',')) dazu('gestaltung', 'symbolmass', i, w + ' ' + zahl(k));
      }
    }
    if (/^(?:width|height|strokeWidth|stroke-width)$/.test(w) && ist(i + 1, ':') && /^\d+(?:\.\d+)?(?:px)?$/.test(text(i + 2) || '')) dazu('gestaltung', 'mass', i, w + ' ' + text(i + 2));
    const inKlammer = t !== null && ist(i - 1, '[') && ist(i + 1, ']');
    const schluessel = ist(i + (inKlammer ? 2 : 1), ':') && (ist(i - (inKlammer ? 2 : 1), '{') || ist(i - (inKlammer ? 2 : 1), ','));
    if (istLand(w) && ((inKlammer && (schluessel || zuweisung(i + 2))) || (t === null && ist(i - 1, '.') && zuweisung(i + 1)))) {
      const ziel = gruppeAn(teile[i].a) + '\n' + ((teile[i - (inKlammer && ist(i - 2, '.') ? 3 : 2)] || {}).wort || '');
      if (!ziele.has(ziel)) ziele.set(ziel, []);
      ziele.get(ziel).push({ w, i, liste: true });
    }
    if (t !== null && istLand(w) && w === w.toUpperCase() && teile[i - 1] && teile[i - 1].wort === 'case') land(i);
    if (dokumentnamen.size && dokumentnamen.has(woerter(w))) dazu('inhalte', 'dokument', i, w);
    if (t !== null || schluessel) wortlisten.forEach((l, k) => { for (const x of w.split(/[^\wäöüßÄÖÜ-]+/)) if (l.has(x)) { const g = gruppe(i)[k]; if (!g.has(x)) g.set(x, i); } });
    if (FORMAT_RUFER.has(teile[i].wort) && ist(i + 1, '(') && text(i + 2) !== null) dazu('formate', 'formataufruf', i, w + ' ' + text(i + 2));
    if (teile[i].wort === 'FORMAT_CALLS') {
      const k = ist(i + 1, '?') && ist(i + 2, '.') ? i + 2 : i + 1;
      const n = ist(k, '.') && ist(k + 1, '[') ? k + 2 : k + 1;   // FORMAT_CALLS?.['x'], ['x'], .x und fn(FORMAT_CALLS, 'x')
      if ((ist(k, '.') || ist(k, '[') || ist(k, ',')) && (text(n) !== null || (ist(k, '.') && teile[n] && teile[n].wort))) dazu('formate', 'formataufruf', i, w + ' ' + (text(n) !== null ? text(n) : teile[n].wort));
    }
    if (LISTENLESER.test(teile[i].wort || '') && ist(i + 1, '(') && text(i + 2)) dazu('inhalte', 'codelisten-fassung', i, w + ' ' + text(i + 2));
    if (!kenntFormat && FORMATEIGENSCHAFT.has(w) && (t !== null || schluessel || ist(i - 1, '.'))) dazu('formate', 'formatkennung', i, w);
    if (SPRACHKUERZEL.test(w) && (ist(i - 1, '.') || inKlammer)) {   // value.de || …, … || value.de, ebenso mit ??
      const hinten = i + (inKlammer ? 2 : 1); let vorn = i - 1;
      while (ist(vorn, '.') || ist(vorn, '?') || ist(vorn, '[')) { vorn -= 1; if (teile[vorn] && teile[vorn].wort) vorn -= 1; }
      const oder = (k) => (ist(k, '|') && ist(k + 1, '|')) || (ist(k, '?') && ist(k + 1, '?'));
      if (oder(hinten) || oder(vorn - 1)) dazu('sprache', 'sprachvorliebe', i, w);
    }
    if (POSTLEITZAHL.test(w) && !ist(i + 1, ':')) {   // Postleitzahl vor Ort, mit Leerzeichen oder in einer Liste verbunden
      let k = i + 1, verbunden = false;
      for (; k < i + 14 && teile[k] && !/^[:;={]$/.test(teile[k].c || ''); k += 1) {
        if (ist(k, '+') || ist(k, '${') || (text(k) !== null && !text(k).trim())) verbunden = true;
        if (teile[k].t === undefined && ORTSNAME.test(teile[k].wort || '')) {
          let z = k + 1; while (teile[z] && z < k + 8 && !ist(z, ']') && !/^[;{}(]$/.test(teile[z].c || '')) z += 1;
          while (ist(z, ']') && ist(z + 1, ']')) z += 1;
          if (verbunden || (ist(z, ']') && ist(z + 1, '.') && /^(?:filter|join|map)$/.test((teile[z + 2] || {}).wort || ''))) dazu('rechtsraum', 'adressfolge', i, w + ' ' + teile[k].wort);
          break;
        }
        if (text(k) !== null && text(k).trim() && !/^\s*,?\s*$/.test(text(k)) && !ORTSNAME.test(text(k))) break;
      }
    }
    const mal = (k) => ist(k, '*') && !ist(k - 1, '*') && !ist(k + 1, '*');
    if (t === null && /^[A-Za-z_$]/.test(w) && mal(i + 1) && zahl(i + 2) !== null && !UMRECHNUNG.has(zahl(i + 2)) && zahl(i + 2) > 1
      && ((mal(i + 3) && zahl(i + 4) !== null && !UMRECHNUNG.has(zahl(i + 4))) || MENGENNAME.test(woerter(w)))) dazu('rechtsraum', 'fachzahl', i, [w, zahl(i + 2), zahl(i + 4)].filter((x) => x !== null).join(' * '));
    if (t === null) continue;
    if (!istQuelldatei && formatnamen.has(t.split('.')[0]) && /^[a-z0-9-]+\.[a-z0-9-]+$/.test(t)) dazu('formate', 'formataufruf', i, t);
    const typname = ist(i - 1, '=') && teile[i - 2] && teile[i - 3] && teile[i - 3].wort === 'const' ? teile[i - 2].wort || '' : '';
    const eigenerTyp = Object.hasOwn(EIGENE_TYPEN, typname) && EIGENE_TYPEN[typname] === t && gruppeAn(teile[i].a) === typname;
    if (!kenntFormat && !eigenerTyp && (FORMATKENNUNG.test(t) || TYPNAME.test(typname)) && !INTERNE_NAMEN.meldungskennung.includes(t)) dazu('formate', 'formatkennung', i, t);
    if (datei.startsWith('crypto/') && EIGENE_KENNUNG.test(t) && !(KENNUNGEN_JE_DATEI[datei] || []).includes(nameVor(i) + ' ' + t)) dazu('formate', 'eigene-kennung', i, nameVor(i) + ' ' + t);
    const angefuegt = ist(i - 1, '+') || ist(i + 1, '+') || ist(i - 1, '${');
    if (STANDARD_ENDUNGEN.has(t) || INTERNE_NAMEN.kennungsvorsatz.includes(t) || DATEN_BEKANNT.has('share/' + t)) { /* der Gegenstand eines Standards, eine bekannte Datei */ }
    else if (STRICHWORT.test(t) || (DATEINAME_TEIL.test(t) && (angefuegt || t[0] === '-')) || (angefuegt && (KURZWORT.test(t) || EINHEIT_AM_TEXT.test(t)))) dazu('sprache', DATEINAME_TEIL.test(t) ? 'dateiname' : 'wort', i, t);
    else if (GANZER_DATEINAME.test(t)) dazu('sprache', 'dateiname', i, t);
    else if (ZWEIWORT.test(t) && (!t.endsWith('-') || angefuegt)) dazu('sprache', 'wort', i, t);
    else if (angefuegt && NAMENSTEIL.test(t)) {
      const namen = [gruppeAn(teile[i].a)];
      /* Der Ausdruck: rückwärts bis zu seinem Anfang, vorwärts bis zu seinem Ende; ein Komma trennt Einträge eines Objekts und einer Liste. */
      for (const s of [-1, 1]) for (let k = i + s, tief = 0; Math.abs(k - i) < 40 && teile[k]; k += s) {
        const c = teile[k].c || '', auf = s < 0 ? /^[)\]}]$/ : /^(?:[([{]|\$\{)$/, zu = s < 0 ? /^(?:[([{]|\$\{)$/ : /^[)\]}]$/;
        if (auf.test(c)) tief += 1; else if (zu.test(c) && (tief -= 1) < 0) break;
        if (c === ';' || (c === ',' && tief === 0)) break;
        if (teile[k].t === undefined && teile[k].wort) namen.push(teile[k].wort);
      }
      if (namen.some((n) => DATEIKONTEXT.test(n))) dazu('sprache', 'dateiname', i, t);
    }
    if (!SVG_EINFACH.test(t)) for (const m of t.matchAll(FESTES_MASS)) dazu('gestaltung', 'mass', i, m[0].trim());
    if (LINIE.test(t)) dazu('gestaltung', 'linie', i, t);
    if (WORT_IN_KENNUNG.test(t) || (istQuelldatei && WORTVORSATZ.test(t) && !INTERNE_NAMEN.kennungsvorsatz.includes(t) && !EIGENE_KENNUNG.test(t) && (ist(i + 1, '+') || ist(i + 1, '${')))) dazu('sprache', 'wort', i, t);
    if (TRENNZEICHEN.test(t)) {   // e.art + ' · ', ' · ' + e.art und dasselbe in einer Vorlage
      const vor = ist(i - 1, '+') || ist(i - 1, '}') ? i - 2 : -1; let nach = ist(i + 1, '+') || ist(i + 1, '${') ? i + 2 : -1;
      while (nach > 0 && teile[nach] && teile[nach].wort && (ist(nach + 1, '.') || ist(nach + 1, '?'))) nach += ist(nach + 1, '?') ? 3 : 2;
      const nenntArt = (k, davor) => k > 0 && !!teile[k] && teile[k].t === undefined && ARTNAME.test(teile[k].wort || '') && (davor === undefined || ist(davor, '.'));
      if (nenntArt(vor, vor - 1) || nenntArt(nach, nach - 1)) dazu('sprache', 'internes-wort', i, (nenntArt(vor, vor - 1) ? teile[vor].wort + t : t + teile[nach].wort));
    }
    if (ANFUEHRUNG.test(t)) dazu('sprache', 'anfuehrungszeichen', i, t);
    if (LIZENZ.test(t)) dazu('inhalte', 'lizenz', i, t);
    if (/^[0-9a-f]{64}$/.test(t) || (FASSUNG.test(t) && ist(i - 1, ':') && LISTENNAME.test(gruppeAn(teile[i].a)))) dazu('inhalte', 'codelisten-fassung', i, t);
    if (/^--[a-z]/.test(t) && ist(i - 1, '[') && ist(i + 1, ',')) {
      let k = i + 2; while (teile[k] && !/^[[\](){}]$/.test(teile[k].c || '') && !(zahl(k) !== null || /^--[a-z]/.test(text(k) || ''))) k += 1;
      const inListe = ist(i - 2, '[') || ist(i - 2, ',');   // ein Paar in einer Liste; eine flache Liste von Namen ordnet nichts zu
      if (zahl(k) !== null || (inListe && /^--[a-z]/.test(text(k) || ''))) dazu('gestaltung', 'farbrolle', i, code.slice(teile[i].a, teile[k].b));
    }
  }
  for (const eintraege of ziele.values()) laenderDer(eintraege).forEach(land);
  for (const listen of jeGruppe.values()) for (const m of listen) if (m.size >= 3) dazu('inhalte', 'wortliste', Math.min(...m.values()), [...m.keys()].join(' '));
  return aus;
}
/* ── Fixed assumptions (24.12.2026) ───────────────────────────────────────────
   What a language, a country or a brand decides, written into the course of the code without a sentence, a colour or a list. Every kind reads
   the form of the code; none carries the places of a review. Kinds:
     fremde-schrift     a letter of another script than the Latin one, in script, markup or as an escape, one finding per line
     wochentag          a weekday compared with fixed numbers (weekend); the conversion between countings of the week is mechanics
     altersgrenze       a comparison with the age of a right, by the number or by the name beside it
     frist-stunden      a span of hours or days as a product or a finished number; one unit alone (a day in milliseconds) is conversion
     waehrung           a currency sign or a currency code as text
     datumsfolge        day, month and year joined in a fixed order with a point or slash, or month and year, or three fields in that order
     uhrzeitform        hours and minutes joined for display
     laendercode        the three letter code of a country as text, or a two letter one in a list or under a name that means a country
     fachcode           the code of a terminology as text (LOINC and SNOMED CT by their check digit, ICD-10 and ATC by their form)
     satz-aus-teilen    a text of the language module joined with a blank to a detail or a second text: the order of words belongs to the module
     grossschrift       a name or title turned to capitals
     modulwort          a single word that the German texts of the modules use and the English ones do not, with a capital letter or as a label
     bereichsname       in a source file the name of an area or of an occasion, as the modules write it */
const FREMDE_SCHRIFT = /(?=[\p{L}\p{Nd}])[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const ENTSCHLUESSELT = (s) => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|&#x([0-9a-f]+);|&#(\d+);/gi, (m, a, b, c, d) => { const n = d ? Number(d) : parseInt(a || b || c, 16); return n > 0x24f && n < 0x110000 ? String.fromCodePoint(n) : m; });
const WOCHENTAG_WORT = /getDay|getUTCDay|weekday|wochentag|weekend|wochenende|arbeitsfrei|dayOfWeek/i;
const ALTER_WORT = /(?:^|[^a-z])(?:alter|age|aged|jahre|years|birth|geburt|minderj|vollj|adult|minor|child|kind)|(?:Alter|Age|Jahre|Years|Birth|Geburt|Adult|Minor)(?![a-z])/;
const ALTERSZAHL = new Set([12, 13, 14, 15, 16, 17, 18, 21, 25, 60, 62, 63, 65, 66, 67, 70, 75, 80]);
const LAENGE_WORT = /length|byte|size|bits?|offset|index|count|anzahl|laenge|width|height|breite|hoehe|zeile|spalte|code|char|nr\b|px|scale|pos/i;
const WAEHRUNG_ZEICHEN = /(?!\$)\p{Sc}|^\s+\$\s*$|^\$\s+$|\d\s?\$(?:\s|$)|\$\s?\d+[.,]\d/u;   // $1 is a reference to a group
const WAEHRUNG_CODES = new Set(Intl.supportedValuesOf('currency').concat(['EUR', 'USD', 'GBP', 'CHF']));
const TAG_WORT = /^(?:t|d|tag|tage|day|dd|tt|getDate|getUTCDate)$/i, MONAT_WORT = /^(?:m|mi|mo|monat|month|mm|getMonth|getUTCMonth|_monatName|monatName|monthName)$/i, JAHR_WORT = /^(?:j|y|jahr|year|yyyy|jjjj|getFullYear|getUTCFullYear)$/i;
const LAND_NAME = /land|country|nation|staat|rechtsraum|jurisdi|region/i;
const TEXTLESER = /^(?:STRINGS|TEXTE)$/, TEXTRUFER = /^(?:T|t|text|_text|textLesen|terms|_actingText|label)$/;
let landCodes3 = null;
/* ISO 3166-1 alpha-3, as far as the runtime knows a region under the code (the user-assigned ones do not count). */
function istLandCode3(w) {
  if (!landCodes3) landCodes3 = new Set(ALPHA3.split(' '));
  return landCodes3.has(w);
}
const ALPHA3 = 'ABW AFG AGO AIA ALA ALB AND ARE ARG ARM ASM ATA ATF ATG AUS AUT AZE BDI BEL BEN BES BFA BGD BGR BHR BHS BIH BLM BLR BLZ BMU BOL BRA BRB BRN BTN BVT BWA CAF CAN CCK CHE CHL CHN CIV CMR COD COG COK COL COM CPV CRI CUB CUW CXR CYM CYP CZE DEU DJI DMA DNK DOM DZA ECU EGY ERI ESH ESP EST ETH FIN FJI FLK FRA FRO FSM GAB GBR GEO GGY GHA GIB GIN GLP GMB GNB GNQ GRC GRD GRL GTM GUF GUM GUY HKG HMD HND HRV HTI HUN IDN IMN IND IOT IRL IRN IRQ ISL ISR ITA JAM JEY JOR JPN KAZ KEN KGZ KHM KIR KNA KOR KWT LAO LBN LBR LBY LCA LIE LKA LSO LTU LUX LVA MAC MAF MAR MCO MDA MDG MDV MEX MHL MKD MLI MLT MMR MNE MNG MNP MOZ MRT MSR MTQ MUS MWI MYS MYT NAM NCL NER NFK NGA NIC NIU NLD NOR NPL NRU NZL OMN PAK PAN PCN PER PHL PLW PNG POL PRI PRK PRT PRY PSE PYF QAT REU ROU RUS RWA SAU SDN SEN SGP SGS SHN SJM SLB SLE SLV SMR SOM SPM SRB SSD STP SUR SVK SVN SWE SWZ SXM SYC SYR TCA TCD TGO THA TJK TKL TKM TLS TON TTO TUN TUR TUV TWN TZA UGA UKR UMI URY USA UZB VAT VCT VEN VGB VIR VNM VUT WLF WSM YEM ZAF ZMB ZWE';
function luhn(z) { let s = 0; for (let i = z.length - 1, d = true; i >= 0; i -= 1, d = !d) { let n = Number(z[i]); if (d) { n *= 2; if (n > 9) n -= 9; } s += n; } return (10 - (s % 10)) % 10; }
const VERHOEFF_D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'];
const VERHOEFF_P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258'];
const verhoeff = (z) => [...z].reverse().reduce((c, d, i) => Number(VERHOEFF_D[c][Number(VERHOEFF_P[i % 8][Number(d)])]), 0) === 0;
function istFachcode(t) {
  const l = /^(\d{1,7})-(\d)$/.exec(t);
  if (l && l[1].length > 2) return luhn(l[1]) === Number(l[2]);
  if (/^\d{6,18}$/.test(t) && /[01]0$/.test(t.slice(0, -1).slice(-2)) && !/^(?:19|20)\d{6}$/.test(t)) return verhoeff(t);
  return /^[A-TV-Z]\d{2}\.\d{1,2}$/.test(t) || /^[A-V]\d{2}[A-Z]{2}\d{2}$/.test(t);
}
function festeAnnahmen(teile, code, istQuelldatei, kenntFormat) {
  const aus = [];
  const ist = (i, c) => !!teile[i] && teile[i].c === c;
  const text = (i) => (teile[i] && teile[i].t !== undefined ? teile[i].t : null);
  const wort = (i) => (teile[i] && teile[i].t === undefined ? teile[i].wort || '' : '');
  const zahl = (i) => (teile[i] && /^\d[\d_]*(?:e\d+)?$/i.test(teile[i].wort || '') ? Number(teile[i].wort.replace(/_/g, '')) : null);
  const dazu = (klasse, art, i, bis) => aus.push({ klasse, art, stelle: teile[i].a, inhalt: normal(code.slice(teile[i].a, teile[Math.min(bis === undefined ? i : bis, teile.length - 1)].b)) });
  const grenze = (k) => !teile[k] || /^[;{}]$/.test(teile[k].c || '');
  const vomWochentag = new Set();   // names that take the day of the week
  for (let i = 0; i < teile.length; i += 1) if (/^get(?:UTC)?Day$/.test(teile[i].wort || '')) for (let k = i; k > i - 30 && k > 1 && !/^[;{}]$/.test(teile[k].c || ''); k -= 1) if (teile[k].c === '=' && teile[k - 1].wort) { vomWochentag.add(teile[k - 1].wort); break; }
  const umfeld = (i, vor = 14, nach = 14) => { let a = i, b = i; while (a > 0 && i - a < vor && !grenze(a - 1)) a -= 1; while (b - i < nach && !grenze(b + 1)) b += 1; return code.slice(teile[a].a, teile[b].b); };
  /* The operands of a chain joined with plus or placed in a template: [{ von, bis, worte }] with the text between. */
  for (let i = 0; i < teile.length; i += 1) {
    const t = text(i), w = wort(i), n = zahl(i);
    // weekend
    if (ist(i, '[') && zahl(i + 1) !== null && !/[\w$)\]]/.test((teile[i - 1] && (teile[i - 1].wort || teile[i - 1].c)) || '')) {
      let k = i + 1; const tage = [];
      while (zahl(k) !== null) { tage.push(zahl(k)); k += ist(k + 1, ',') ? 2 : 1; }
      if (ist(k, ']') && tage.length <= 5 && tage.every((d) => d <= 7) && (tage.length > 1 ? true : ist(k + 1, '.')) && WOCHENTAG_WORT.test(umfeld(i, 24, 24))) dazu('rechtsraum', 'wochentag', i, k);
    }
    const vgl = n !== null && [i - 1, i + 1].find((k) => (ist(k, '>') || ist(k, '<') || ist(k, '=')) && !(ist(k, '=') && !ist(k - 1, '=') && !ist(k + 1, '=') && !ist(k - 1, '>') && !ist(k - 1, '<') && !ist(k - 1, '!')) && !(ist(k, '>') && ist(k - 1, '=')));
    let seite = '';   // the name on the other side of the comparison
    if (vgl) { let k = vgl, schritt = vgl < i ? -1 : 1; while (/^[=<>!]$/.test((teile[k] || {}).c || '')) k += schritt; seite = wort(k); }
    if (n !== null && n <= 7 && vgl && (vomWochentag.has(seite) || WOCHENTAG_WORT.test(umfeld(i, 12, 12)))) dazu('rechtsraum', 'wochentag', i - (vgl < i ? 2 : 0), i);
    const gesetzt = n !== null && (ist(i - 1, ':') || (ist(i - 1, '=') && !/^[=<>!]$/.test((teile[i - 2] || {}).c || ''))) ? woerter(text(i - 2) || wort(i - 2)) : '';
    if (n >= 10 && n < 100 && /(?:^| )(?:alter|alters|age|jahre|years|volljaehrig\w*|minderjaehrig\w*)(?: |$)/.test(gesetzt)) dazu('rechtsraum', 'altersgrenze', i - 2, i);
    if (n >= 2 && /(?:^| )(?:stunden|hours|tage|days|wochen|weeks|monate|months)$/.test(gesetzt)) dazu('rechtsraum', 'frist-stunden', i - 2, i);
    if (n !== null && vgl && ALTERSZAHL.has(n) && !(/^[<>]$/.test(teile[vgl].c) && [vgl - 1, vgl + 1].some((k) => ist(k, teile[vgl].c)))) {
      const u = umfeld(i, 9, 9);
      if (ALTER_WORT.test(u)) dazu('rechtsraum', 'altersgrenze', Math.max(0, i - 2), Math.min(teile.length - 1, i + 1));
    }
    if (w === 'case' && zahl(i + 1) !== null && zahl(i + 1) <= 7) { let k = i; while (k > 0 && i - k < 60 && wort(k) !== 'switch') k -= 1; if (wort(k) === 'switch' && (WOCHENTAG_WORT.test(code.slice(teile[k].a, teile[k + 12] ? teile[k + 12].b : teile[i].a)) || vomWochentag.has(wort(k + 2)))) dazu('rechtsraum', 'wochentag', i, i + 1); }
    if (n !== null && n <= 7 && ist(i + 1, ':') && wort(i + 2) === 'true' && (ist(i - 1, '{') || ist(i - 1, ','))) dazu('rechtsraum', 'wochentag', i, i + 2);
    // two texts chosen by "is it 1": German and English only; the form belongs to the plural rule of the language (outputs/text-for-number.js)
    if (n === 1 && vgl) {
      const danach = /^\s*=*\s*(?:[\w$.]+\s*)?\)?\s*(?:\?\s*|\)?\s*(?:\{\s*)?return\s+)([^;]{0,240})/.exec(code.slice(teile[Math.max(i, vgl)].b, teile[Math.max(i, vgl)].b + 260)), davor = code.slice(Math.max(0, teile[i].a - 90), teile[i].a);
      const text = /^[\s(]*(?:String\(|escapeHTML\(|(['"])\s*\1\s*\+\s*)*\s*(?:STRINGS\b|T[A-Z]?\(|satz\(|say\(|textLesen\(|[\w.]*\btexts?\b[.[(])/;
      const einzeln = ist(vgl, '=') || /:\s*(?:(['"])\1|[^:]*\b(?:STRINGS|T[A-Z]?\(|satz\())/.test(danach ? danach[1] : '');   // "more than 1" only where the other side is a text or nothing
      if (danach && einzeln && (text.test(danach[1]) || (/\b(?:T[A-Z]?|satz|say|textLesen|t)\(\s*[\w$.]+\s*[=!<>]+\s*$/.test(davor) && /^['"]/.test(danach[1])))) dazu('sprache', 'zahlform', Math.max(0, i - 4), i + 1);
    }
    // spans
    if (/^set(?:UTC)?(?:Hours|Minutes)$/.test(w) && ist(i + 1, '(')) for (let k = i + 2; k < i + 12 && teile[k] && !ist(k, ';'); k += 1) if ((ist(k, '+') || ist(k, '-')) && zahl(k + 1) >= 2) dazu('rechtsraum', 'frist-stunden', i, k + 1);
    // a length times a unit by name (5 * DAY_MS); not the size of the unit itself (weeks * 7, days * 86400)
    if (n !== null && n >= 2 && n < 1000 && [i - 2, i + 2].some((k) => { const m = ist((k + i) / 2, '*') && /(?:^| )(tag|tage|day|days|stunde|stunden|hour|hours|woche|wochen|week|weeks|monat|month)(?: |$)/.exec(woerter(wort(k)));
      return m && n !== (/^[wm]/.test(m[1]) ? (/^w/.test(m[1]) ? 7 : 30) : /^(?:t|d)/.test(m[1]) ? 24 : 60); })) dazu('rechtsraum', 'frist-stunden', Math.max(0, i - 2), i + 2);
    if (n !== null && !ist(i - 1, '*')) {
      const f = [n]; let k = i;
      while (ist(k + 1, '*') && zahl(k + 2) !== null) { f.push(zahl(k + 2)); k += 2; }
      const p = f.reduce((a, b) => a * b, 1), einheit = new Set([1000, 60000, 3600000, 86400000, 604800000, 3600, 86400, 604800, 1440, 60]);
      const zeit = f.length > 1 ? f.some((x) => x === 3600 || x === 86400 || x === 3600000 || x === 86400000 || x === 604800 || x === 604800000 || x === 1440) || f.filter((x) => x === 60).length >= 2 || (f.includes(24) && f.includes(60)) : (p >= 7200000 && p % 3600000 === 0 && p < 1e13);
      if (zeit && !einheit.has(p) && p >= 7200) dazu('rechtsraum', 'frist-stunden', i, k);
    }
    if (t !== null) {
      if (/\$\d([./-])\$\d\1\$\d/.test(t) && !/\$1-\$2-\$3/.test(t)) dazu('sprache', 'datumsfolge', i);
      const muenze = t.length < 12 && t.split(/[^A-Za-z]+/).find((x) => WAEHRUNG_CODES.has(x));
      if (WAEHRUNG_ZEICHEN.test(t) || (muenze && !istLandCode3(muenze) && !/[A-Za-z]/.test(t.replace(muenze, '')))) dazu('rechtsraum', 'waehrung', i);
      if (istLandCode3(t) && t !== 'PNG') dazu('rechtsraum', 'laendercode', i);   // PNG is the kind of a picture
      if (istFachcode(t)) dazu('formate', 'fachcode', i);
      // a sample or a name in a place that shows it ("tpl_ihr-neuer-typ"), also as an attribute in composed markup
      if ((/^(?:placeholder|label|text|textContent|innerText|titel|title|ariaLabel|beschriftung|hinweis|beispiel)$/.test(wort(i - 2)) && (ist(i - 1, '=') || ist(i - 1, ':')) && /^[\p{L}\d]+(?:[-_]\p{L}+)+$/u.test(t) && t.split(/[-_]/).some((x) => modulworte.has(x.toLowerCase())))
        || [...t.matchAll(ATTRIBUT_ANZEIGE)].some((m) => (m[2].match(/\p{L}{4,}/gu) || []).some((x) => modulworte.has(x.toLowerCase())))) dazu('sprache', 'modulwort', i);
      if (/^\s*\p{Lu}\p{Ll}[\p{L}-]+[:.]?\s*$/u.test(t) && modulworte.has(t.replace(/[\s:.]/g, '').toLowerCase())) dazu('sprache', 'modulwort', i);
      if (istQuelldatei && (bereichsworte.has(t.toLowerCase()) || anlaesse.has(t))) dazu('inhalte', 'bereichsname', i);
    }
    if (/^to(?:Locale)?UpperCase$/.test(w) && ist(i - 1, '.') && ist(i + 1, '(')) {
      if (/^(?:\w*[nN]ame|\w*[tT]ite?l|\w*[lL]abel|\w*[mM]arke|\w*[bB]rand|\w*[uU]eberschrift|\w*[hH]eading)$/.test(wort(i - 2))) dazu('gestaltung', 'grossschrift', i - 2, i);
    }
    // a text of the language joined to a detail; the pair "label: detail" has its own kind, festes-paar
    const ruf = (k) => TEXTRUFER.test(wort(k)) && ist(k + 1, '(') && !ist(k - 1, '.');
    if ((TEXTLESER.test(w) && (ist(i + 1, '.') || ist(i + 1, '['))) || ruf(i)) {
      let k = i + 1, tief = 0;   // to the end of the operand
      for (; teile[k] && k < i + 40; k += 1) { if (/^[([{]$/.test(teile[k].c || '')) tief += 1; else if (/^[)\]}]$/.test(teile[k].c || '')) { if (!tief) break; tief -= 1; } else if (!tief && !ist(k, '.') && !(wort(k) && ist(k - 1, '.')) && text(k) === null) break; else if (!tief && text(k) !== null) break; }
      const symbol = (x) => { let s = x; if (ist(s, ')')) { let auf = 1; for (s -= 1; s > 0 && auf; s -= 1) { if (ist(s, ')')) auf += 1; else if (ist(s, '(')) auf -= 1; } } return SYMBOLNAME.test(wort(s)); };
      // a text that brings its own space or punctuation at the edge, glued to its neighbour; "label: " counts as festes-paar
      const kennung = ist(i + 1, '.') ? wort(i + 2) : text(i + 2);
      if (kennung && randtexte.has(kennung.replace(/^strings:|\.text$/g, ''))) {
        let l = i - 1, r = k;
        while (ist(l, '(') && ist(r, ')') && /^(?:esc|escapeHTML|escapeAttr|String|h)$/.test(wort(l - 1))) { l -= 2; r += 1; }
        const block = (x) => text(x) !== null && /^\s*(?:<\/?(?:p|div|li|ul|h[1-6]|td|th|tr|span|button|label|section)\b[^]*)?$/.test(text(x));
        if ((ist(l, '+') && !block(l - 1)) || (ist(r, '+') && !block(r + 1))) { dazu('sprache', 'satz-aus-teilen', i, k - 1); continue; }
      }
      const blank = (x) => text(x) !== null && /^(?:\s|\\u00a0|\\u202f|\\xa0|&nbsp;)+$/i.test(text(x));
      if (ist(k, '+') && blank(k + 1) && ist(k + 2, '+') && !symbol(k + 3)) dazu('sprache', 'satz-aus-teilen', i, k + 3);
      else if (ist(i - 1, '+') && blank(i - 2) && ist(i - 3, '+') && !symbol(i - 4)) dazu('sprache', 'satz-aus-teilen', i - 4, k - 1);
      // the same with concat and as a list: STRINGS.x.concat(' ', detail), [STRINGS.x, detail].join(' ')
      else if (wort(k - 3) === 'concat' || (wort(k) === 'concat' || code.slice(teile[i].a, teile[Math.min(k + 4, teile.length - 1)].b).match(/\.concat\(\s*(['"])\s+\1/))) dazu('sprache', 'satz-aus-teilen', i, k);
      else if ((ist(i - 1, '[') || ist(i - 1, ',')) && (ist(k, ',') || ist(k, ']')) && /^[^;[\]{}]*\]\s*(?:\.filter\([^;)]*\))?\s*\.join\(\s*(['"])\s+\1/.test(code.slice(teile[k].a, teile[k].a + 200))) dazu('sprache', 'satz-aus-teilen', i, k);
      // the same in a template: `${STRINGS.x} ${detail}`
      else if (teile[k] && teile[k].c === '${' && /^\s+$/.test(teile[k].mitte || '')) dazu('sprache', 'satz-aus-teilen', i, k + 1);
      else if (ist(i - 1, '${') && /^\s+$/.test(teile[i - 1].mitte || '')) dazu('sprache', 'satz-aus-teilen', i - 2, k - 1);
    }
    // parts of a date; capital letters: groups of a pattern, there only the turned order counts
    const folgeFest = (l, r) => !!l && !!r && (/^(?:TM|MJ|mJ|Mj|tM|Tm)$/.test(l + r) || (!/[A-Z]/.test(l + r) && l !== r));
    const rolle = (k) => { for (let x = k; x < k + 7 && teile[x] && !grenze(x) && !ist(x, '+') && text(x) === null; x += 1) { const y = wort(x); if (ist(x, '[') && zahl(x + 1) !== null && ist(x + 2, ']') && /^m$/.test(wort(x - 1))) return ['', 'J', 'M', 'T'][zahl(x + 1)] || ''; if (ist(x + 1, '.')) continue; if (JAHR_WORT.test(y)) return 'j'; if (TAG_WORT.test(y) && !ist(x + 1, '(') === !/^get/.test(y)) return 't'; if (MONAT_WORT.test(y) && !ist(x + 1, '[')) return 'm'; } return ''; };
    if (t !== null && /^\s*[./]\s*$|^ $/.test(t) && ist(i - 1, '+') && ist(i + 1, '+')) {
      let a = i - 2; let tief = 0;
      for (; a > 0 && i - a < 24; a -= 1) { if (/^[)\]]$/.test(teile[a].c || '')) tief += 1; else if (/^[([]$/.test(teile[a].c || '')) { if (!tief) break; tief -= 1; } else if (!tief && (ist(a, '+') || ist(a, '=') || ist(a, ',') || ist(a, '?') || ist(a, ':') || grenze(a) || wort(a) === 'return')) break; }
      const l = rolle(a + 1), r = rolle(i + 2);
      if (folgeFest(l, r)) dazu('sprache', 'datumsfolge', a + 1, i + 2);
      if (/getHours|getUTCHours|stunde|hour/i.test(code.slice(teile[a + 1].a, teile[i].a)) && /getMinutes|getUTCMinutes|minute/i.test(umfeld(i + 2, 0, 8))) dazu('sprache', 'uhrzeitform', a + 1, i + 2);
    }
    // `${t}.${m}.${j}`, [t, m, j].join('.') and three fields 't', 'm', 'j' one after the other
    if (ist(i, '${') && /^\s*[./]\s*$|^ $/.test(teile[i].mitte || '')) { let v = i - 1; while (v > 0 && !ist(v, '${') && i - v < 24) v -= 1; if (folgeFest(rolle(v + 1), rolle(i + 1))) dazu('sprache', 'datumsfolge', v, i + 1); }
    if (w === 'join' && /^\s*[./]\s*$|^ $/.test(text(i + 2) || '') && ist(i - 2, ']')) {
      let v = i - 3, tief = 0; for (; v > 0 && i - v < 60; v -= 1) { if (ist(v, ']')) tief += 1; else if (ist(v, '[')) { if (!tief) break; tief -= 1; } }
      const rollen = []; for (let x = v + 1, tiefe = 0; x < i - 2; x += 1) { if (!tiefe && (x === v + 1 || ist(x - 1, ','))) rollen.push(rolle(x)); if (/^[([]$/.test(teile[x].c || '')) tiefe += 1; else if (/^[)\]]$/.test(teile[x].c || '')) tiefe -= 1; }
      if (rollen.length >= 2 && folgeFest(rollen[0], rollen[1])) dazu('sprache', 'datumsfolge', v, i + 2);
    }
    if (t !== null && /^(?:t|d|tag|day)$/i.test(t)) { const f = []; for (let x = i + 1; x < i + 70 && teile[x] && !ist(x, ';') && f.length < 2; x += 1) if (text(x) !== null && /^(?:m|monat|month|j|y|jahr|year)$/i.test(text(x))) f.push(text(x).toLowerCase()[0]); const kette = ist(i - 1, '(') && /\)\s*\+\s*[\w$.]+\(\s*['"]m/.test(code.slice(teile[i].b, teile[i].b + 400)), liste = ist(i - 1, '[') && /\.join\(/.test(umfeld(i, 0, 60)); if (/^m[jy]$/.test(f.join('')) && (kette || liste)) dazu('sprache', 'datumsfolge', i); }
    if (w === 'reverse' && ist(i + 1, '(') && /\.split\(\s*(['"])-\1\s*\)\s*\.$/.test(code.slice(Math.max(0, teile[i].a - 40), teile[i].a))) dazu('sprache', 'datumsfolge', i, i + 2);
    if (/^hour(?:12|Cycle)$/.test(w) && ist(i + 1, ':') && (text(i + 2) !== null || /^(?:true|false)$/.test(wort(i + 2)))) dazu('sprache', 'uhrzeitform', i, i + 2);
    if (/^(?:label|text|titel|title|beschriftung|ja|nein|yes|no)$/.test(t !== null ? t : w) && ist(i + 1, ':') && (ist(i - 1, '{') || ist(i - 1, ',')) && /^[a-zäöüß]{4,}$/.test(text(i + 2) || '') && modulworte.has(text(i + 2))) dazu('sprache', 'modulwort', i, i + 2);
    if (t === ':' && ist(i - 1, '+') && ist(i + 1, '+') && !/(['"])T\1/.test(umfeld(i, 40, 0)) && /getHours\b/.test(umfeld(i, 9, 0)) && /getMinutes\b/.test(umfeld(i, 0, 9))) dazu('sprache', 'uhrzeitform', i);
  }
  return aus;
}
const ATTRIBUT_ANZEIGE = /\b(?:placeholder|title|alt|aria-label)=(\\?["'])([^"'<>$]+?)\1/g;
let modulworte = new Set(), bereichsworte = new Set(), anlaesse = new Set(), randtexte = new Set();
const RANDTEXT_QUELLEN = Object.freeze(['', 'lese-', 'teiler-', 'issuer-', 'studio-'].flatMap((v) => ['de', 'en', 'fr'].map((s) => 'tools/' + v + 'textsatz-' + s + '-modul.json')).concat('tools/textsatz-de-studio-modul.json', 'tools/textsatz-en-studio-modul.json'));
const WORTQUELLEN = Object.freeze({ de: 'tools/textsatz-de-modul.json', en: 'tools/textsatz-en-modul.json' });
/* The words of the German texts that no English text uses; empty where a state does not carry the modules (public cut). */
function modulworteSetzen(lesen) {
  const worte = (p) => {
    const s = lesen(p), aus = new Set();
    if (!s) return null;
    const gehen = (x) => { if (typeof x === 'string') for (const m of x.matchAll(/\p{L}{3,}/gu)) aus.add(m[0].toLowerCase()); else if (x && typeof x === 'object') Object.values(x).forEach(gehen); };
    try { gehen(JSON.parse(s).texte || {}); } catch (_) { return null; }
    return aus;
  };
  const de = worte(WORTQUELLEN.de), en = worte(WORTQUELLEN.en);
  modulworte = de && en ? new Set([...de].filter((x) => !en.has(x))) : new Set();
  bereichsworte = new Set();
  randtexte = new Set();
  for (const p of RANDTEXT_QUELLEN) {
    let texte = {}; try { texte = JSON.parse(lesen(p)).texte || {}; } catch (_) { /* a state without this module */ }
    for (const [k, x] of Object.entries(texte)) if (typeof x === 'string' && /\p{L}/u.test(x) && (/^[\s.,;)]/.test(x) || (/\s$/.test(x) && !/[:.!?]\s*$/.test(x)))) randtexte.add(k.replace(/^strings:|\.text$/g, ''));
  }
  const enNamen = new Set();   // an area whose English name is the same word is a word of the standards too
  try { for (const [k, x] of Object.entries(JSON.parse(lesen(WORTQUELLEN.en)).texte)) if (/^[\w-]+\.label$/.test(k)) for (const m of String(x).matchAll(/\p{L}{4,}/gu)) enNamen.add(m[0].toLowerCase()); } catch (_) { /* public cut */ }
  try { for (const b of JSON.parse(lesen(BEREICHE_REL)).bereiche || []) for (const m of String((b && b.label) || '').matchAll(/\p{L}{4,}/gu)) if (!enNamen.has(m[0].toLowerCase())) bereichsworte.add(m[0].toLowerCase()); } catch (_) { /* a state without areas */ }
}

function skriptFunde(zeilen, vorhanden, datei = '', istQuelldatei = false, kenntFormat = istQuelldatei) {
  const aus = [];
  let parameter = null;   // Funktion → ihr erster Parameter, erst bei Bedarf gelesen
  const ersterParameter = (name) => {
    if (!parameter) { parameter = new Map(); for (const z of zeilen) if (z.ctx === 'script' && !z.lang) for (const m of z.code.matchAll(/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(\s*([A-Za-z_$][\w$]*)/g)) parameter.set(m[1], m[2]); }
    return parameter.get(name);
  };
  for (const { zeilen: zs, ab, code } of skripte(zeilen)) {
    const zeileVon = (stelle) => { let u = 0; let o = ab.length - 1; while (u < o) { const m = (u + o + 1) >> 1; if (ab[m] <= stelle) u = m; else o = m - 1; } return u; };
    const { maske, teile } = codeZerlegen(code);
    for (const f of inhaltAnZeichen(teile, code, (stelle) => zs[zeileVon(stelle)].gruppe || '', istQuelldatei, kenntFormat, datei)) aus.push({ klasse: f.klasse, z: zs[zeileVon(f.stelle)], art: f.art, inhalt: f.inhalt });
    for (const f of festeAnnahmen(teile, code, istQuelldatei, kenntFormat)) aus.push({ klasse: f.klasse, z: zs[zeileVon(f.stelle)], art: f.art, inhalt: f.inhalt });
    for (const f of namenImCode(maske, code)) aus.push({ klasse: 'inhalte', z: zs[zeileVon(f.stelle)], art: f.art, inhalt: f.inhalt });
    for (const f of modulKennungen({ code, maske, teile }, (stelle) => zs[zeileVon(stelle)].gruppe || '', ersterParameter)) aus.push({ klasse: 'modul-kennung', z: zs[zeileVon(f.stelle)], art: 'modul-kennung', inhalt: f.inhalt });
    const inUmstellung = (stelle) => UMSTELLUNG_ORDNER.test(datei) || UMSTELLUNG.test(zs[zeileVon(stelle)].gruppe || '');
    for (const f of fruehereNamen({ maske, teile }, inUmstellung)) aus.push({ klasse: 'modul-kennung', z: zs[zeileVon(f.stelle)], art: 'frueherer-name', inhalt: f.inhalt });
    // Je Stelle mit zusammengesetztem Text: dieselben Zeilen noch einmal, der Text am Stück; es zählt, was so dazukommt.
    const alleTexte = zusammengesetzt(teile);
    const texte = alleTexte.filter((x) => !x.liste);
    for (const x of texte) if (istZusammengesetzt(x.t)) aus.push({ klasse: 'modul-kennung', z: zs[zeileVon(x.a)], art: 'modul-kennung', inhalt: x.t });
    for (const x of texte) if (GETEILTE_KENNUNG.test(x.t)) aus.push({ klasse: 'inhalte', z: zs[zeileVon(x.a)], art: 'geteilte-kennung', inhalt: x.t });
    const quote = (t) => (!/(?<!\\)'/.test(t) ? "'" : !/(?<!\\)"/.test(t) ? '"' : '`');
    const pruefen = (von, bis, neuerCode, liste) => {
      const z = { ...zs[von], code: neuerCode };
      const da = new Set(zs.slice(von, bis + 1).flatMap((y) => vorhanden.get(y) || []));
      for (const klasse of ZEILEN_KLASSEN) for (const f of PRUEFER[klasse](z)) if (!da.has(klasse + '\n' + normal(f.inhalt)) && !(liste && f.art === 'codeliste')) aus.push({ klasse, z, art: f.art, inhalt: f.inhalt });
    };
    // Eine Liste ohne join zählt nur mit ihrem Text, nicht mit dem Code davor: dort steht eine Liste, kein Text.
    // Aneinandergehängte Kürzel sehen wie ein Code aus; die Einträge selbst hat die Zeile schon geprüft.
    for (const x of alleTexte) if (x.liste) pruefen(zeileVon(x.a), zeileVon(x.b - 1), quote(x.t) + x.t + quote(x.t), true);
    for (let i = 0; i < texte.length;) {
      const von = zeileVon(texte[i].a); let bis = zeileVon(texte[i].b - 1); let k = i + 1;
      while (k < texte.length && zeileVon(texte[k].a) <= bis) { bis = Math.max(bis, zeileVon(texte[k].b - 1)); k += 1; }
      let stueck = ''; let stelle = ab[von];
      for (const x of texte.slice(i, k)) { const q = quote(x.t); stueck += code.slice(stelle, x.a) + q + x.t + q; stelle = x.b; }
      pruefen(von, bis, (stueck + code.slice(stelle, bis + 1 < ab.length ? ab[bis + 1] : code.length)).replace(/\n/g, ' '));
      i = k;
    }
  }
  return aus;
}
const ZEILEN_KLASSEN = Object.freeze(KLASSEN.filter((k) => k !== 'modul-listen' && k !== 'format-code' && k !== 'modul-kennung' && k !== LITERALS));

/* ── Messen ──────────────────────────────────────────────────────────────── */
const LEERE_REGION = /^\s*(?:(?:const|let|var)\s+[\w$]+\s*=\s*)?(?:Object\.freeze\(\s*)?(?:null|\[\s*\]|\{\s*\}|''|"")\s*\)?\s*;?\s*$/;
const BILD_SCHRIFT_BIBLIOTHEK = /data:(?:image|font|application)|base64|jspdf|FontFile|AAEAAA/i;
/* Plätze AB_WERK_…, die nicht leer sind (Namen). Leer ist genau eine Zuweisung eines leeren Werts oder nichts; die Skript-Marken um
   sie herum gehören zum Gerüst. Gelesen wird der Platz als Ganzes, die Zuweisung darf über mehrere Zeilen gehen. */
const LEERER_PLATZ = /^(?:(?:(?:const|let|var)\s+[\w$]+|window\.[\w$]+)\s*=\s*)?(?:Object\.freeze\(\s*(?:\[\s*\]|\{\s*\})\s*\)|null|\[\s*\]|\{\s*\}|''|"")\s*;?$/;
function gefuelltePlaetze(zeilen) {
  const je = new Map();
  for (const z of zeilen) if (/^AB_WERK_/.test(z.region || '')) je.set(z.region, (je.get(z.region) || '') + '\n' + z.code);
  return new Set([...je].filter(([, code]) => {
    const rest = code.replace(/<script(?: type="application\/json")?(?: id="[\w-]+")?>|<\/script>/g, ' ').trim();
    return rest && !LEERER_PLATZ.test(rest);
  }).map(([name]) => name));
}
/* Der Abdruck gilt der Fundstelle: Klasse, Datei, gefundener Inhalt. Eine Änderung am Code daneben ändert ihn nicht, ein anderer Inhalt
   immer. Nur in Modul-Listen, PDF-Konstanten und Zeilen über LANGE_ZEILE ist die ganze Zeile der Inhalt. */
const abdruckVon = (klasse, datei, inhalt) => crypto.createHash('sha256').update(klasse + '\n' + datei + '\n' + normal(inhalt)).digest('hex').slice(0, 16);
/* Sammel-Hash: Summe der Abdrücke modulo 2^64. Er hängt nicht an der Reihenfolge und lässt sich über Gruppen addieren. */
const MODUL = 1n << 64n;
const plus = (a, b) => (((BigInt('0x' + a) + BigInt('0x' + b)) % MODUL).toString(16)).padStart(16, '0');
const NULL_HASH = '0'.repeat(16);

/* ── Eingebettete Bibliotheken ───────────────────────────────────────────── */
/* Marker, danach nur Leerraum, danach der Skriptblock. Dieselbe Grenze wie im SBOM: alles zwischen <script…> und </script>. */
const BIBLIOTHEK_BLOCK = /(<!--\s*@vd-lib\s(?:(?!-->)[^])*-->\s*<script\b[^>]*>)([^]*?)(?=<\/script>)/g;
/* → { rest, bibliotheken: [{ name, fassung, sha, nr }] }; rest ist der Text ohne den Inhalt der Blöcke, die Zeilennummern bleiben. */
function bibliothekenTrennen(text) {
  const bibliotheken = [];
  const rest = text.replace(BIBLIOTHEK_BLOCK, (ganz, kopf, inhalt, stelle) => {
    const m = vdLibsInline(kopf);
    if (m.length !== 1) return ganz;
    const platz = BIBLIOTHEK_PLATZ.exec(inhalt);
    bibliotheken.push({ name: m[0].name, fassung: m[0].version || '', sha: platz ? platz[2] : crypto.createHash('sha256').update(inhalt, 'utf8').digest('hex'), platz: !!platz && platz[1] === m[0].name, nr: text.slice(0, stelle).split('\n').length });
    return kopf + inhalt.replace(/[^\n]+/g, '');
  });
  return { rest, bibliotheken };
}
/* Ordner der Fremdbibliotheken (Wort der Abstimmung 23.12.2026): bibliotheken/<name>.js ist kein Kern, wenn das SBOM desselben Stands
   genau diese Bibliothek mit der SHA-256 der Datei nachweist. Ohne Nachweis zählt die Datei selbst als Fund und ihr Inhalt wie Kern.
   Ein Skriptblock hinter @vd-lib, der nur den Platz dafür trägt (Kommentar VD-BIBLIOTHEK mit Name und Prüfsumme), ist leer, solange der
   Nachweis zu Name, Fassung und Prüfsumme passt. */
const BIBLIOTHEK_DATEI = /^bibliotheken\/([a-z0-9][a-z0-9-]*)\.js$/;
const BIBLIOTHEK_PLATZ = /^\s*\/\* VD-BIBLIOTHEK ([a-z0-9][a-z0-9-]*) sha256-([0-9a-f]{64}) \*\/\s*$/;
const bibliothekAusDatei = (datei, text) => { const m = BIBLIOTHEK_DATEI.exec(datei); return m && { name: m[1], sha: crypto.createHash('sha256').update(text, 'utf8').digest('hex'), nr: 1 }; };
/* Der Nachweis eines Stands: trägt sein SBOM genau diese Bibliothek mit dieser Fassung und Prüfsumme? Kein lesbares SBOM: nein. */
function nachweisAus(sbomText) {
  let teile = [];
  try { teile = JSON.parse(sbomText).components || []; } catch (_) { /* kein Nachweis */ }
  const eintrag = (name) => { const k = teile.filter((x) => x && x.type === 'library' && x.name === name); return k.length === 1 ? k[0] : null; };
  const nachweis = (b) => {
    const k = eintrag(b.name);
    const h = k ? (k.hashes || []).filter((x) => x.alg === 'SHA-256') : [];
    return h.length === 1 && (b.fassung === undefined || k.version === b.fassung) && h[0].content === b.sha;
  };
  nachweis.fassung = (name) => { const k = eintrag(name); return k ? k.version : null; };
  return nachweis;
}

/* Three assumptions about language and country (24.12.2026): a language code cut to a fixed length, a language set on the page without its
   direction, and one fixed separator for an output. A list of separators that a reader tries is mechanics. */
const CODE_KUERZUNG = /\.(?:slice|substring|substr)\(\s*0\s*,\s*[23]\s*\)|\/\^\[a-z(?:A-Z)?\]\{2\}/, SPRACHWORT = /lang|sprach|locale/i;
const WURZEL = '(?:documentElement|querySelector\\(\\s*[\'"](?:html|:root)[\'"]\\s*\\)|\\b(?:html|root|wurzel))';
const anWurzel = (name) => new RegExp(WURZEL + '\\s*(?:\\.\\s*' + name + '\\s*=(?!=)|\\[\\s*[\'"]' + name + '[\'"]\\s*\\]\\s*=(?!=)|\\.\\s*setAttribute\\(\\s*[\'"]' + name + '[\'"])');
const SEITE_SPRACHE = anWurzel('lang'), SEITE_RICHTUNG = anWurzel('dir');
const FESTER_TRENNER = /\b(?:SEP|DELIM|\w*(?:separator|delimiter|trenn)\w*)\s*[=:]\s*(?:'(?:[;,|]|\\t)'|"(?:[;,|]|\\t)")/i, TRENNER_ZEILE = /\.join\(\s*['"](?:[;,|]|\\t)['"]\s*\)[^;]*\\n/;
/* The comma of an enumeration is a rule of the language („،“, „、“), and so is the semicolon („؛“). `,` without a space joins codes and is mechanics; a
   former text is frozen. The sign between a label and its detail is one too: French puts a space before the colon. */
const FESTE_AUFZAEHLUNG = /(?:\.join\(|[+?:])\s*(['"`])(?:[,;](?:\s|&nbsp;)+|[،、؛]\s*)\1(?!\w)|\}[,;]\s+\$\{/;
const LEER = '(?:\\s|&nbsp;|\\\\u00a0|\\\\u202f|\\\\xa0)', PAAR_TEIL = '(?:' + LEER + '*[:：]' + LEER + '+|' + LEER + '+[:：]|：)';
const FESTES_PAAR = new RegExp(['(?:\\.join\\(|(?<![(,?:=\\s][\'"`])[+?:[,])\\s*([\'"`])' + PAAR_TEIL + '\\1(?!\\w)', '\\}' + PAAR_TEIL + '\\$\\{',
  '(?:\\bSTRINGS\\.\\w+|\\w*(?:[lL]abel|[tT]ite?l|[bB]eschriftung|[hH]eading))\\)*\\s*\\+\\s*([\'"`]):\\2(?!\\w)'].join('|'));
function sprachAnnahmen(zeilen) {
  const aus = [], script = zeilen.filter((z) => z.ctx === 'script' && !z.lang && !istListenRegion(z.region));
  for (const z of zeilen) if (!z.lang && z.ctx !== 'style') { const c = ENTSCHLUESSELT(z.code), m = FREMDE_SCHRIFT.exec(c); if (m) aus.push({ klasse: 'sprache', z, art: 'fremde-schrift', inhalt: c.slice(Math.max(0, m.index - 20), m.index + 60) }); const geld = z.ctx === 'markup' && /&(?:euro|pound|yen|cent|curren);|(?!\$)\p{Sc}/u.exec(c); if (geld) aus.push({ klasse: 'rechtsraum', z, art: 'waehrung', inhalt: geld[0] }); }
  for (const z of script) {
    const k = CODE_KUERZUNG.exec(z.code);
    if (k && SPRACHWORT.test(z.code)) aus.push({ klasse: 'sprache', z, art: 'sprachkuerzung', inhalt: z.code.trim() });
    const reihe = !UMSTELLUNG.test(z.gruppe || '') && FESTE_AUFZAEHLUNG.exec(ENTSCHLUESSELT(z.code));
    if (reihe) aus.push({ klasse: 'sprache', z, art: 'feste-aufzaehlung', inhalt: z.code.trim() });
    if (!UMSTELLUNG.test(z.gruppe || '') && FESTES_PAAR.test(ENTSCHLUESSELT(z.code))) aus.push({ klasse: 'sprache', z, art: 'festes-paar', inhalt: z.code.trim() });
    const t = FESTER_TRENNER.exec(z.code) || TRENNER_ZEILE.exec(z.code);
    if (t) aus.push({ klasse: 'formate', z, art: 'fester-trenner', inhalt: t[0] });
  }
  const setzt = script.filter((z) => SEITE_SPRACHE.test(z.code));
  if (!setzt.length) return aus;
  const je = new Map();   // function → its lines
  for (const z of script) je.set(z.gruppe, (je.get(z.gruppe) || '') + '\n' + z.code);
  const ruft = (code, name) => new RegExp('(?<![\\w$.])' + name.replace(/\$/g, '\\$&') + '\\s*\\(').test(code);
  const richtungen = [...je].filter(([, code]) => SEITE_RICHTUNG.test(code)).map(([n]) => n);
  const mitRichtung = (name) => richtungen.includes(name) || richtungen.some((r) => ruft(je.get(name), r));
  for (const z of setzt) {
    const rufer = [...je].filter(([n, code]) => n !== z.gruppe && ruft(code, z.gruppe)).map(([n]) => n);
    const nah = script.filter((y) => y.gruppe === z.gruppe && Math.abs(y.nr - z.nr) <= 15).map((y) => y.code).join('\n');   // a service keeps all its code in one function
    if (SEITE_RICHTUNG.test(nah) || richtungen.some((r) => r !== z.gruppe && ruft(nah, r)) || (rufer.length && rufer.every(mitRichtung))) continue;
    aus.push({ klasse: 'sprache', z, art: 'sprache-ohne-richtung', inhalt: SEITE_SPRACHE.exec(z.code)[0] });
  }
  return aus;
}

/* Misst einen Text → [{ klasse, datei, nr, gruppe, art, auszug, abdruck }]. `nachweis` s. nachweisAus. */
function messenText(roh, datei = 'text.html', art = artVon(datei), nachweis = () => false, istQuelldatei = false, istDienst = false) {
  const funde = [];
  if (art === 'daten') {
    return istVerzeichnis(datei, roh) ? [] : [{ klasse: 'inhalte', datei, nr: 1, gruppe: 'Datei ' + datei, art: 'datendatei', auszug: normal(roh).slice(0, 160), abdruck: abdruckVon('inhalte', datei, roh) }];
  }
  const { rest: text, bibliotheken } = art === 'html' ? bibliothekenTrennen(roh) : { rest: roh, bibliotheken: [] };
  const imOrdner = bibliothekAusDatei(datei, roh);
  if (imOrdner && nachweis(imOrdner)) return [];
  if (imOrdner) {
    funde.push({ klasse: 'gestaltung', datei, nr: 1, gruppe: 'Bibliothek ' + imOrdner.name, art: 'bibliothek',
      auszug: imOrdner.name + ' — kein passender Nachweis (Name, SHA-256) in ' + SBOM_REL, abdruck: abdruckVon('gestaltung', datei, 'Bibliothek ohne Nachweis ' + imOrdner.sha) });
  }
  for (const b of bibliotheken) {
    const ok = nachweis(b);
    if (ok && b.platz) continue;
    funde.push({ klasse: 'gestaltung', datei, nr: b.nr, gruppe: 'Bibliothek ' + b.name, art: 'bibliothek', bibliothek: b,
      auszug: b.name + ' ' + b.fassung + (ok ? '' : ' — kein passender Nachweis (Name, Fassung, SHA-256) in ' + SBOM_REL),
      abdruck: abdruckVon('gestaltung', datei, 'Bibliothek ' + b.name + (ok ? '' : ' ohne Nachweis ' + b.sha)) });
  }
  const dazu = (klasse, z, gruppe, f) => funde.push({ klasse, datei, nr: z.nr, gruppe, art: f.art, auszug: normal(f.inhalt).slice(0, 160), abdruck: abdruckVon(klasse, datei, f.inhalt) });
  const zeilen = zeilenLesen(text, art);
  for (const f of stilFunde(zeilen.filter((z) => z.ctx === 'style').map((z) => ({ code: z.code, z })))) (f.z.stil = f.z.stil || []).push(f);
  const gefuellt = gefuelltePlaetze(zeilen);
  const vorhanden = new Map();   // je Zeile, was die Zeile selbst schon ergab
  const deklarationen = [];
  for (const z of zeilen) {
    if (z.ctx !== 'script' || z.lang || istListenRegion(z.region)) continue;
    const d = DEKL.exec(z.code);
    if (d) deklarationen.push({ name: d[1] || d[2], z, code: z.code });
    else if (deklarationen.length && deklarationen[deklarationen.length - 1].name === z.gruppe && !/^const [\w$]+ = null;$/.test(deklarationen[deklarationen.length - 1].code)) deklarationen[deklarationen.length - 1].code += '\n' + z.code;
  }
  for (const f of inhaltDerDeklaration(deklarationen)) dazu('inhalte', f.z, f.z.region ? 'R:' + f.z.region : f.z.gruppe, f);
  if (!istQuelldatei) for (const f of formatCode(deklarationen)) dazu('format-code', f.z, f.z.region ? 'R:' + f.z.region : f.inhalt, f);
  for (const z of zeilen) {
    const gruppe = z.region ? 'R:' + z.region : z.gruppe;
    if (z.lang) {
      const f = { art: 'lange-zeile', inhalt: z.code };
      if (istListenRegion(z.region) && /['"]/.test(z.code)) dazu('modul-listen', z, gruppe, f);
      else dazu(BILD_SCHRIFT_BIBLIOTHEK.test(z.code) ? 'gestaltung' : 'inhalte', z, gruppe, f);
      continue;
    }
    if (gefuellt.has(z.region)) dazu('inhalte', z, gruppe, { art: 'ab-werk-platz', inhalt: z.code });
    if (z.region && LEERE_REGION.test(z.code)) continue;
    if (z.region === 'CODE-LISTEN' && /\w/.test(z.code)) { dazu('inhalte', z, gruppe, { art: 'codeliste', inhalt: z.code }); continue; }
    const liste = modulListen(z);
    if (liste.length && z.region) { dazu('modul-listen', z, gruppe, liste[0]); continue; }
    for (const k of KLASSEN) for (const f of PRUEFER[k](z)) { if (!istDienst || f.art !== 'fachadresse') dazu(k, z, gruppe, f); vorhanden.set(z, [...(vorhanden.get(z) || []), k + '\n' + normal(f.inhalt)]); }
  }
  for (const z of zeilen) {
    if (z.lang || istListenRegion(z.region) || (z.region && LEERE_REGION.test(z.code))) continue;
    const { code, codes } = zeichencodes(z.code);
    if (!codes.length) continue;
    const gruppe = z.region ? 'R:' + z.region : z.gruppe;
    for (const c of codes) dazu('gestaltung', z, gruppe, { art: 'zeichencode', inhalt: c });
    const da = new Set(vorhanden.get(z) || []);
    if (!gefuellt.has(z.region)) for (const k of ZEILEN_KLASSEN) for (const f of PRUEFER[k]({ ...z, code })) if (!da.has(k + '\n' + normal(f.inhalt))) dazu(k, z, gruppe, f);
  }
  for (const z of zeilen) if (z.ctx === 'markup' && !z.lang) for (const f of kennungenInMarkup(z.code)) dazu('modul-kennung', z, z.region ? 'R:' + z.region : z.gruppe, { art: 'modul-kennung', inhalt: f.inhalt });
  for (const z of zeilen) if (z.ctx === 'markup' && !z.lang) {
    for (const m of z.code.matchAll(FESTES_MASS)) dazu('gestaltung', z, z.region ? 'R:' + z.region : z.gruppe, { art: 'mass', inhalt: m[0].trim() });
    if (LINIE.test(z.code)) dazu('gestaltung', z, z.region ? 'R:' + z.region : z.gruppe, { art: 'linie', inhalt: LINIE.exec(z.code)[0] });
  }
  /* Eine Seite, die nur ein Rechtsraum verlangt (Impressum), mit Namen im Aufbau: welche Seiten es gibt, sagt die Betriebsdatei. */
  for (const z of zeilen) if (z.ctx === 'markup' && !z.lang) for (const m of z.code.matchAll(/=\s*["']?(impressum|imprint|datenschutz|privacy|agb|widerruf)["'\s>]/gi)) dazu('rechtsraum', z, z.region ? 'R:' + z.region : z.gruppe, { art: 'rechtsseite', inhalt: m[1] });
  for (const f of sprachAnnahmen(zeilen)) dazu(f.klasse, f.z, f.z.region ? 'R:' + f.z.region : f.z.gruppe, f);
  const standard = istQuelldatei ? standardNamen(roh) : new Set();
  for (const f of skriptFunde(zeilen, vorhanden, datei, istQuelldatei, istDienst || (istQuelldatei && NENNT_STANDARD(roh)))) if ((f.art !== 'feld-name' || !standard.has(f.inhalt)) && !(istQuelldatei && f.art === 'modul-kennung')) dazu(f.klasse, f.z, f.z.region ? 'R:' + f.z.region : f.z.gruppe, f);
  /* A finding that another kind on the same line already names counts once: an age as a span, a code as a list, a word as part of a joined text. */
  const jeZeile = new Map();
  for (const f of funde) jeZeile.set(f.nr, [...(jeZeile.get(f.nr) || []), f]);
  const schonDa = { altersgrenze: (g) => g.art === 'frist', fachcode: (g) => g.art === 'codeliste', 'frist-stunden': (g) => g.art === 'frist', modulwort: (g, f) => g.art !== 'modulwort' && g.auszug.includes(f.auszug.replace(/^['"`\s]+|['"`\s]+$/g, '')) };
  return funde.filter((f) => !schonDa[f.art] || !jeZeile.get(f.nr).some((g) => schonDa[f.art](g, f)));
}

/* Zusammengefasst: { klasse: { datei: { gruppe: [zahl, sammelhash] } } }, sortiert. */
function zusammenfassen(funde) {
  const roh = Object.fromEntries(KLASSEN.map((k) => [k, {}]));
  for (const f of funde) {
    const d = (roh[f.klasse][f.datei] = roh[f.klasse][f.datei] || {});
    const g = Object.prototype.hasOwnProperty.call(d, f.gruppe) ? d[f.gruppe] : [0, NULL_HASH];
    d[f.gruppe] = [g[0] + 1, plus(g[1], f.abdruck)];
  }
  const sortiert = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return Object.fromEntries(KLASSEN.map((k) => [k, sortiert(Object.fromEntries(Object.entries(roh[k]).map(([d, g]) => [d, sortiert(g)])))]));
}
const gesamt = (gruppen) => Object.values(gruppen || {}).reduce((s, [n, h]) => [s[0] + n, plus(s[1], h)], [0, NULL_HASH]);
const summen = (deckel) => Object.fromEntries(KLASSEN.map((k) => [k, Object.values(deckel[k] || {}).reduce((s, g) => s + gesamt(g)[0], 0)]));

/* ── Stände: Arbeitsbaum, gestagter Stand, Commit ────────────────────────── */
/* Im Hook gibt git den gestagten Stand über GIT_INDEX_FILE mit (Commit mit Pfadangabe); nur dieser Wert bleibt erhalten. */
function git(repo, args, index = false) {
  const env = ohneGitUmgebung();
  if (index && process.env.GIT_INDEX_FILE && path.resolve(repo) === path.resolve(process.cwd())) env.GIT_INDEX_FILE = path.resolve(process.env.GIT_INDEX_FILE);
  return spawnSync('git', ['-C', repo, ...args], { env, maxBuffer: 1024 * 1024 * 1024 });
}
function gitText(repo, args, index) {
  const r = git(repo, args, index);
  if (r.status !== 0) throw new Error('git ' + args.slice(0, 2).join(' ') + ': ' + String(r.stderr || r.error || '').trim().split('\n')[0]);
  return r.stdout.toString('utf8');
}
const commitVon = (repo, ref) => { const r = git(repo, ['rev-parse', '--verify', '--quiet', '--end-of-options', ref + '^{commit}']); return r.status === 0 ? r.stdout.toString().trim() : null; };
const blobSha = (bytes) => crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');

/* Ein Stand: { name, dateien: Map(pfad → blob), lesen(pfad) → Text | null, felder() → Namen }. */
const feldLeser = (lesen) => { let namen = null; return () => namen || (namen = felderAus(lesen(KATALOG_REL))); };
/* Kennungen je Inhalt einer Moduldatei, einmal gelesen: zwei Stände unterscheiden sich in wenigen Dateien. */
const KENNUNGEN_JE_BLOB = new Map();
function kennungenAusBlobs(repo, blobs) {
  const offen = [...new Set(blobs)].filter((b) => !KENNUNGEN_JE_BLOB.has(b));
  if (offen.length) {
    const r = spawnSync('git', ['-C', repo, 'cat-file', '--batch'], { env: ohneGitUmgebung(), input: offen.join('\n') + '\n', maxBuffer: 1024 * 1024 * 1024 });
    if (r.status !== 0) throw new Error('git cat-file: ' + String(r.stderr || r.error || '').trim().split('\n')[0]);
    let ab = 0;
    for (const b of offen) {
      const ende = r.stdout.indexOf(10, ab);
      const m = /^[0-9a-f]+ blob (\d+)$/.exec(r.stdout.toString('utf8', ab, ende));
      if (!m) throw new Error('Moduldatei nicht lesbar: ' + b);
      KENNUNGEN_JE_BLOB.set(b, kennungenAus(r.stdout.toString('utf8', ende + 1, ende + 1 + Number(m[1]))));
      ab = ende + 2 + Number(m[1]);
    }
  }
  return blobs.flatMap((b) => KENNUNGEN_JE_BLOB.get(b));
}
function standAusBlobs(repo, name, zeilen, muster) {
  const alle = new Map();
  for (const z of zeilen) { const m = muster.exec(z); if (m && /^100/.test(m[1])) alle.set(m[3], m[2]); }
  const lesen = (p) => (alle.has(p) ? gitText(repo, ['cat-file', 'blob', alle.get(p)]) : null);
  return { name, dateien: new Map([...alle].filter(([p]) => istKerndatei(p))), lesen, felder: feldLeser(lesen), punktdateien: () => [...alle.keys()].filter((p) => PUNKTDATEI.test(p)), kennungen: () => kennungenAusBlobs(repo, [...alle].filter(([p]) => istModulpfad(p)).map(([, b]) => b)) };
}
/* The source files under core-source/ are the core in pieces. As long as they add up to their HTML file byte for byte, every literal is
   counted there, once. If one byte differs, all pieces of that app count as core files, so nothing new can wait in them unseen. */
function countedOnce(state) {
  const pieces = [...state.dateien.keys()].filter((p) => p.startsWith(SOURCE_DIR + '/'));
  if (pieces.length) for (const p of provenSources(pieces, state.lesen)) state.dateien.delete(p);
  return state;
}
function standCommit(repo, ref) {
  const c = commitVon(repo, ref);
  if (!c) throw new Error('Stand nicht gefunden: ' + ref);
  return countedOnce(standAusBlobs(repo, ref, gitText(repo, ['ls-tree', '-r', '-z', c]).split('\0'), /^(\d+) blob ([0-9a-f]+)\t([^]*)$/));
}
function standIndex(repo) {
  const zeilen = gitText(repo, ['ls-files', '-s', '-z'], true).split('\0');
  if (zeilen.some((z) => /^\d+ [0-9a-f]+ [123]\t/.test(z))) throw new Error('der gestagte Stand hat ungelöste Konflikte');
  return countedOnce(standAusBlobs(repo, 'gestagt', zeilen, /^(\d+) ([0-9a-f]+) 0\t([^]*)$/));
}
const WALK_AUS = new Set(['node_modules', 'playwright-report', 'test-results']);
function wandern(repo, rel = '') {
  const aus = [];
  for (const e of fs.readdirSync(path.join(repo, rel), { withFileTypes: true })) {
    const p = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!e.name.startsWith('.') && !WALK_AUS.has(e.name) && (rel || !AUSSER_ORDNER.includes(e.name))) aus.push(...wandern(repo, p)); } else if (e.isFile()) aus.push(p);
  }
  return aus;
}
/* Arbeitsbaum: versionierte und neue, nicht ignorierte Dateien; ohne git jede Datei des Ordners. */
function standBaum(repo) {
  const lesen = (p) => { try { return fs.readFileSync(path.join(repo, p), 'utf8'); } catch (_) { return null; } };
  const oben = git(repo, ['rev-parse', '--show-prefix']);
  const imGit = oben.status === 0 && oben.stdout.toString().trim() === '';
  const pfade = imGit ? gitText(repo, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean) : wandern(repo);
  const dateien = new Map();
  for (const p of new Set(pfade.filter(istKerndatei))) { const voll = path.join(repo, p); if (fs.existsSync(voll) && fs.lstatSync(voll).isFile()) dateien.set(p, blobSha(fs.readFileSync(voll))); }
  return countedOnce({ name: 'Arbeitsbaum', dateien, lesen, felder: feldLeser(lesen), punktdateien: () => [...new Set(pfade)].filter((p) => PUNKTDATEI.test(p)), kennungen: () => [...new Set(pfade)].filter(istModulpfad).flatMap((p) => kennungenAus(lesen(p))) });
}

/* The readers tools/core-literals.js uses: there is no second parser. */
const LITERAL_READERS = Object.freeze({ zeilenLesen, codeZerlegen, cssLesen, bibliothekenTrennen, bibliothekAusDatei, artVon, standBaum, standCommit });
function standMessen(stand) {
  if (!stand.dateien.size) throw new Error('keine Kerndatei im Stand ' + stand.name + ' — ein Wächter über nichts prüft nichts');
  bereicheSetzen(stand.lesen(BEREICHE_REL));
  felderSetzen(stand.felder());
  kennungenSetzen(stand.kennungen ? stand.kennungen() : []);
  modulworteSetzen(stand.lesen);
  const nachweis = nachweisAus(stand.lesen(SBOM_REL));
  const quelle = quelldateien(stand);
  const dienst = dienstdateien(stand);
  return verzeichnisFunde(stand).concat(datenFunde(stand), literalFindings(stand, LITERAL_READERS), [...stand.dateien.keys()].sort().flatMap((p) => messenText(stand.lesen(p), p, artVon(p), nachweis, quelle(p), dienst(p))));
}
const messen = (repo = REPO) => standMessen(standBaum(repo));

/* ── Prüfung 1: zwei Stände gegeneinander ────────────────────────────────── */
/* Neue Fundstellen in `neu` gegenüber `alte` (mehrere: Eltern eines Merges; es zählt je Abdruck das größte Vorkommen).
   Eine Datei mit demselben Inhalt in einem alten Stand kann nichts Neues tragen und wird nicht gelesen. */
function neueFunde(alte, neu, bereicheFrueher = [], felderFrueher = []) {
  bereicheSetzen(neu.lesen(BEREICHE_REL), ...alte.map((a) => a.lesen(BEREICHE_REL)), ...bereicheFrueher);
  felderSetzen(...[neu, ...alte].map((s) => (s.felder ? s.felder() : [])), felderFrueher);
  kennungenSetzen(...[neu, ...alte].map((s) => (s.kennungen ? s.kennungen() : [])));
  modulworteSetzen(neu.lesen);
  const verzeichnisse = new Set(alte.flatMap((a) => [...verzeichnisFunde(a), ...datenFunde(a)].map((f) => f.abdruck)));
  const aus = [...verzeichnisFunde(neu), ...datenFunde(neu)].filter((f) => !verzeichnisse.has(f.abdruck));
  const literalsBefore = new Set(alte.flatMap((a) => literalFindings(a, LITERAL_READERS)).map((f) => f.abdruck));
  aus.push(...literalFindings(neu, LITERAL_READERS, alte).filter((f) => !literalsBefore.has(f.abdruck)));
  const quellen = new Map([neu, ...alte].map((s) => [s, quelldateien(s)])), dienste = new Map([neu, ...alte].map((s) => [s, dienstdateien(s)]));
  const nachweise = new Map([neu, ...alte].map((s) => [s, nachweisAus(s.lesen(SBOM_REL))]));
  // Bibliotheken, die ein alter Stand schon trägt, mit Nachweis: als Datei im Ordner oder als Block im Kern. Erst bei Bedarf gelesen.
  let namen = null;
  const bekannt = () => namen || (namen = new Set(alte.flatMap((a) => [...a.dateien.keys()].flatMap((d) => {
    const datei = BIBLIOTHEK_DATEI.test(d) ? bibliothekAusDatei(d, a.lesen(d)) : null;
    return (datei ? [datei] : artVon(d) === 'html' ? bibliothekenTrennen(a.lesen(d)).bibliotheken : []).filter(nachweise.get(a)).map((b) => b.name);
  }))));
  for (const [p, blob] of [...neu.dateien].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // Dieselbe Datei wie zuvor trägt nichts Neues, außer sie war Quelldatei und ist es nicht mehr.
    if (alte.some((a) => a.dateien.get(p) === blob && (!quellen.get(a)(p) || quellen.get(neu)(p)) && (!dienste.get(a)(p) || dienste.get(neu)(p)))) continue;
    const im = bibliothekAusDatei(p, neu.lesen(p));
    if (im && nachweise.get(neu)(im) && !bekannt().has(im.name)) {   // der eigene SBOM-Eintrag allein macht keine Bibliothek
      const auszug = im.name + ' — weitere Bibliothek, im Stand davor nicht da';
      aus.push({ klasse: 'gestaltung', datei: p, nr: 1, gruppe: 'Bibliothek ' + im.name, art: 'bibliothek', auszug, abdruck: abdruckVon('gestaltung', p, auszug + im.sha) });
      continue;
    }
    if (im && nachweise.get(neu)(im) && alte.some((a) => a.dateien.has(p) && nachweise.get(a)(bibliothekAusDatei(p, a.lesen(p))) && nachweise.get(a).fassung(im.name) === nachweise.get(neu).fassung(im.name))) {
      const auszug = im.name + ' ' + nachweise.get(neu).fassung(im.name) + ' — anderer Inhalt bei gleicher Fassung';
      aus.push({ klasse: 'gestaltung', datei: p, nr: 1, gruppe: 'Bibliothek ' + im.name, art: 'bibliothek', auszug, abdruck: abdruckVon('gestaltung', p, auszug + im.sha) });
      continue;
    }
    const vorrat = new Map();
    const frueher = [];
    for (const a of alte) {
      if (!a.dateien.has(p)) continue;
      const je = new Map();
      for (const f of messenText(a.lesen(p), p, artVon(p), nachweise.get(a), quellen.get(a)(p), dienste.get(a)(p))) { je.set(f.abdruck, (je.get(f.abdruck) || 0) + 1); if (f.bibliothek) frueher.push(f.bibliothek); }
      for (const [h, n] of je) vorrat.set(h, Math.max(n, vorrat.get(h) || 0));
    }
    for (const f of messenText(neu.lesen(p), p, artVon(p), nachweise.get(neu), quellen.get(neu)(p), dienste.get(neu)(p))) {
      const n = vorrat.get(f.abdruck) || 0;
      const gleiche = f.bibliothek && !f.bibliothek.platz ? frueher.filter((b) => b.name === f.bibliothek.name && b.fassung === f.bibliothek.fassung) : [];
      if (gleiche.length && !gleiche.some((b) => b.sha === f.bibliothek.sha)) aus.push({ ...f, auszug: f.bibliothek.name + ' ' + f.bibliothek.fassung + ' — anderer Inhalt bei gleicher Fassung' });
      else if (n > 0) vorrat.set(f.abdruck, n - 1); else aus.push(f);
    }
  }
  return aus;
}

/* Der Commit, der die Sperre einführt: der erste im Verlauf von `ref`, dessen Grundlinie die Marke SPERRE trägt; null davor. */
function sperrCommit(repo, ref) {
  const r = git(repo, ['show', ref + ':' + GRUNDLINIE_REL]);
  if (r.status !== 0 || !r.stdout.toString().includes(SPERRE)) return null;
  const c = gitText(repo, ['log', '--format=%H', '--reverse', '-S' + SPERRE, ref, '--', GRUNDLINIE_REL]).split('\n').filter(Boolean)[0];
  if (!c) throw new Error('der Commit, der die Sperre einführt, ist im Verlauf nicht lesbar');
  return c;
}
/* bereiche/bereiche.json beim Beginn der Sperre und in jedem Commit seither, der sie ändert; leer, solange die Sperre nicht begonnen hat. */
function bereicheSeitSperre(repo, ref) {
  const s = sperrCommit(repo, ref);
  if (!s) return [];
  return [s, ...gitText(repo, ['log', '--format=%H', '-m', s + '..' + ref, '--', BEREICHE_REL]).split('\n').filter(Boolean)].flatMap((c) => {
    const r = git(repo, ['show', c + ':' + BEREICHE_REL]);
    return r.status === 0 ? [r.stdout.toString()] : [];   // in diesem Stand gibt es die Datei nicht
  });
}

/* Eine Klasse, die nach dem Beginn der Sperre dazukam, gilt ab dem Commit, dessen Grundlinie sie als erste führt. Davor wusste niemand von ihr,
   und was dieser Commit an Bestand trägt, steht in seiner Grundlinie. → null: im Stand `ref` gilt sie noch nicht. */
const SPAETERE_KLASSEN = Object.freeze(['modul-kennung', LITERALS]);
function klassenBeginn(repo, klasse, ref) {
  const r = git(repo, ['show', ref + ':' + GRUNDLINIE_REL]);
  if (r.status !== 0 || !r.stdout.toString().includes('"' + klasse + '"')) return null;
  return gitText(repo, ['log', '--format=%H', '--reverse', '-S"' + klasse + '"', ref, '--', GRUNDLINIE_REL]).split('\n').filter(Boolean)[0] || null;
}
/* `gegen`: Ref oder „sperre“. → { basis, funde } ; basis null: die Sperre gilt in diesem Stand noch nicht. */
function gegenPruefen(repo, { gegen, rev = null, index = false, abSperre = false }) {
  let basis = gegen;
  if (gegen === 'sperre' || abSperre) {
    const s = sperrCommit(repo, rev || 'HEAD');
    if (!s) return { basis: null, funde: [] };
    if (gegen === 'sperre') basis = s;
    else {
      const c = commitVon(repo, gegen);
      if (!c) throw new Error('Stand nicht gefunden: ' + gegen);
      if (git(repo, ['merge-base', '--is-ancestor', s, c]).status !== 0) basis = s;
    }
  }
  const alte = [standCommit(repo, basis)];
  if (index) {
    const m = gitText(repo, ['rev-parse', '--git-path', 'MERGE_HEAD']).trim();
    const datei = path.resolve(repo, m);
    if (fs.existsSync(datei)) for (const h of fs.readFileSync(datei, 'utf8').split('\n').filter(Boolean)) alte.push(standCommit(repo, h));
  }
  // Felder, die beim Beginn der Sperre galten, bleiben ein Fund, auch wenn der Katalog sie nicht mehr führt.
  const beginn = sperrCommit(repo, rev || 'HEAD');
  const neu = rev ? standCommit(repo, rev) : index ? standIndex(repo) : standBaum(repo);
  const vergleich = (a) => neueFunde(a, neu, bereicheSeitSperre(repo, rev || 'HEAD'), beginn ? standCommit(repo, beginn).felder() : []);
  const funde = vergleich(alte);
  const spaeter = SPAETERE_KLASSEN.filter((k) => funde.some((f) => f.klasse === k) && !klassenBeginn(repo, k, basis));
  if (!spaeter.length) return { basis, funde };
  return { basis, funde: [...funde.filter((f) => !spaeter.includes(f.klasse)), ...spaeter.flatMap((k) => {
    const ab = klassenBeginn(repo, k, rev || 'HEAD');
    return ab ? vergleich([standCommit(repo, ab)]).filter((f) => f.klasse === k) : [];
  })] };
}
const GEHOERT = 'gehört in ein Modul oder Template';
function fundeZeilen(funde, hoechstens = 40) {
  const je = new Map();
  for (const f of funde) { const s = f.klasse + ' · ' + f.datei + ':' + f.nr + ' · ' + f.gruppe + ' · ' + f.art; const e = je.get(s); if (e) e.n += 1; else je.set(s, { n: 1, text: f.auszug.slice(0, 110) }); }
  const zeilen = [...je].map(([s, e]) => s + (e.n > 1 ? ' (' + e.n + '×)' : '') + ': ' + e.text);
  return zeilen.length > hoechstens ? [...zeilen.slice(0, hoechstens), '… und ' + (zeilen.length - hoechstens) + ' weitere Zeilen'] : zeilen;
}

/* ── Prüfung 2: gegen die Grundlinie ─────────────────────────────────────── */
const SCHREIBEN = 'Grundlinie im selben Commit schreiben: node tools/kern-inventur.js --grundlinie-schreiben';
/* Verglichen wird je Klasse × Datei Zahl und Sammel-Hash über alle Gruppen; eine Zeile, die nur die Gruppe wechselt, bleibt grün. */
function pruefen(ist, grundlinie) {
  const fehler = [];
  const deckel = grundlinie.deckel || {};
  if (grundlinie.sperre !== SPERRE) return ['Grundlinie ohne Marke „' + SPERRE + '“ — ' + SCHREIBEN];
  for (const k of KLASSEN) {
    if (!deckel[k]) { fehler.push('Grundlinie ohne Klasse „' + k + '“'); continue; }
    for (const d of [...new Set([...Object.keys(ist[k] || {}), ...Object.keys(deckel[k])])].sort()) {
      const soll = deckel[k][d] || {}; const hat = (ist[k] || {})[d] || {};
      const [sn, sh] = gesamt(soll); const [hn, hh] = gesamt(hat);
      if (sn === hn && sh === hh) continue;
      for (const g of [...new Set([...Object.keys(hat), ...Object.keys(soll)])].sort()) {
        const [a, ah] = soll[g] || [0, NULL_HASH]; const [n, nh] = hat[g] || [0, NULL_HASH];
        const wo = k + ' · ' + d + ': ';
        if (n > a) fehler.push(wo + 'neuer Treffer im Kern in „' + g + '“ (' + a + ' → ' + n + ') — ' + GEHOERT);
        else if (n < a) { if (!SPAETERE_KLASSEN.includes(k)) fehler.push(wo + '„' + g + '“ gesunken (' + a + ' → ' + n + '), ' + SCHREIBEN); }
        else if (ah !== nh) fehler.push(wo + 'geänderter oder getauschter Treffer in „' + g + '“ (Zahl gleich, ' + n + ') — ' + GEHOERT);
      }
    }
  }
  return fehler;
}

function grundlinieAus(ist) {
  return {
    zweck: 'Sperre des Kerns: je Klasse, Kerndatei und Gruppe die Zahl der Fundstellen, die in Module oder Templates gehören, und der Sammel-Hash ihrer Fingerabdrücke. Sinkt nur, Ziel 0. Werkzeug: tools/kern-inventur.js',
    sperre: SPERRE, ziel: 0, summe: summen(ist), deckel: ist,
  };
}
/* Je Gruppe eine Zeile: Wagen, die verschiedene Gruppen leeren, geraten beim Pick nicht in derselben Zeile aneinander. */
const grundlinieText = (g) => JSON.stringify(g, null, 1).replace(/\[\n\s+(\d+),\n\s+("[0-9a-f]{16}")\n\s+\]/g, '[$1, $2]') + '\n';

/* Schreibt nur, was gegen HEAD nichts Neues trägt. Verglichen wird mit der Grundlinie aus HEAD, nicht mit der Datei im Baum. */
function grundlinieSchreiben(repo) {
  const { funde } = gegenPruefen(repo, { gegen: 'HEAD' });
  if (funde.length) return { ok: false, gruende: fundeZeilen(funde) };
  const neu = grundlinieAus(zusammenfassen(messen(repo)));
  const r = git(repo, ['show', 'HEAD:' + GRUNDLINIE_REL]);
  const alt = r.status === 0 ? JSON.parse(r.stdout.toString('utf8')) : null;
  if (alt && alt.sperre === SPERRE) {
    const hoeher = KLASSEN.filter((k) => neu.summe[k] > alt.summe[k]);
    if (hoeher.length) return { ok: false, gruende: hoeher.map((k) => k + ': ' + alt.summe[k] + ' → ' + neu.summe[k] + ' — der Stand in HEAD trägt schon mehr als seine Grundlinie') };
  }
  fs.writeFileSync(path.join(repo, GRUNDLINIE_REL), grundlinieText(neu));
  return { ok: true, summe: neu.summe };
}

function berichtSchreiben(pfad, funde) {
  const kopf = 'klasse\tdatei\tzeile\tgruppe\tart\tauszug\tabdruck';
  fs.writeFileSync(pfad, [kopf, ...funde.map((f) => [f.klasse, f.datei, f.nr, f.gruppe, f.art, f.auszug.replace(/\t/g, ' '), f.abdruck].join('\t'))].join('\n') + '\n');
}

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); if (i < 0) return null; const w = argv[i + 1]; if (!w || w.startsWith('--')) throw new Error(n + ' ohne Wert'); return w; };
  const zeile = (s) => Object.entries(s).map(([k, n]) => k + ' ' + n).join(' · ');
  const repo = path.resolve(arg('--repo') || REPO);
  const erlaubt = new Set(['--repo', '--gegen', '--rev', '--index', '--ab-sperre', '--grundlinie-schreiben', '--bericht']);
  const fremd = argv.filter((a) => a.startsWith('--') && !erlaubt.has(a));
  if (fremd.length) throw new Error('unbekannter Schalter ' + fremd.join(' '));
  if (arg('--gegen')) {
    const wahl = { gegen: arg('--gegen'), rev: arg('--rev'), index: argv.includes('--index'), abSperre: argv.includes('--ab-sperre') };
    const { basis, funde } = gegenPruefen(repo, wahl);
    const stand = wahl.rev || (wahl.index ? 'gestagter Stand' : 'Arbeitsbaum');
    if (basis === null) { process.stdout.write('[kern-inventur] ' + stand + ' trägt die Sperre noch nicht — nichts zu vergleichen.\n'); return 0; }
    if (!funde.length) { process.stdout.write('[kern-inventur] OK — ' + stand + ' bringt gegen ' + basis.slice(0, 12) + ' nichts Neues in den Kern.\n'); return 0; }
    process.stderr.write('[kern-inventur] ROT — ' + stand + ' bringt gegen ' + basis.slice(0, 12) + ' ' + funde.length + ' neue Fundstelle(n) in den Kern; das ' + GEHOERT + ':\n  - ' + fundeZeilen(funde).join('\n  - ') + '\n');
    return 1;
  }
  if (argv.includes('--rev') || argv.includes('--index') || argv.includes('--ab-sperre')) throw new Error('--rev, --index und --ab-sperre brauchen --gegen');
  if (argv.includes('--grundlinie-schreiben')) {
    const e = grundlinieSchreiben(repo);
    if (!e.ok) { process.stderr.write('[kern-inventur] NICHT geschrieben — die Grundlinie sinkt nur, Neues ' + GEHOERT + ':\n  - ' + e.gruende.join('\n  - ') + '\n'); return 1; }
    process.stdout.write('[kern-inventur] Grundlinie geschrieben: ' + zeile(e.summe) + '\n');
    return 0;
  }
  const funde = messen(repo);
  if (arg('--bericht')) berichtSchreiben(path.resolve(arg('--bericht')), funde);
  const ist = zusammenfassen(funde);
  const fehler = pruefen(ist, JSON.parse(fs.readFileSync(path.join(repo, GRUNDLINIE_REL), 'utf8')));
  if (fehler.length) { process.stderr.write('[kern-inventur] ROT (' + zeile(summen(ist)) + '):\n  - ' + fehler.join('\n  - ') + '\n'); return 1; }
  process.stdout.write('[kern-inventur] OK — Fundstellen im Kern je Klasse: ' + zeile(summen(ist)) + '. Ziel je Klasse: 0.\n');
  return 0;
}

module.exports = { modulworteSetzen, standMessen, LITERAL_READERS,
  bereicheSetzen, zeilenLesen, messenText, messen, zusammenfassen, summen, pruefen, grundlinieAus, grundlinieText, gegenPruefen, sperrCommit, neueFunde,
  messenCommit: (repo, ref) => standMessen(standCommit(repo, ref)),
  felderSetzen, felderAus, kennungenSetzen, kennungenAus, codeZerlegen, zusammengesetzt, zeichencodes, fundeZeilen, grundlinieSchreiben, istKerndatei, istListenRegion, EIGENE_TYPEN, KENNUNGEN_JE_DATEI, INTERNE_NAMEN, STANDARD_ENDUNGEN, DATEN_BEKANNT, verzeichnisPfade, kernDateien: (repo = REPO) => [...standBaum(repo).dateien.keys()].sort(), KLASSEN, AUSSER_ORDNER, GRUNDLINIE_REL, SBOM_REL, SPERRE,
};
if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.stderr.write('[kern-inventur] NICHT MESSBAR — ' + String(e.message).split('\n')[0] + '\n'); process.exitCode = 2; }
}
