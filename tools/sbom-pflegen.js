'use strict';
/* ════════════════════════════════════════════════════════════════════════
   sbom-pflegen.js — die SBOM wird erzeugt, nicht geschrieben (A2026-07-30, „A2/SBOM";
   erweitert „SBOM-Pflichtfelder" 12.08.2026, BSI TR-03183 Teil 2)
   ────────────────────────────────────────────────────────────────────────
   QUELLEN DER WAHRHEIT: die `@vd-lib`-Marker in `vivodepot.html` (jspdf/qrcode-generator),
   die Font-Face-Blöcke dort (font-inter), die JSON-Quellen unter `code-listen/*.json`
   (die vier Code-Listen) — plus eine kleine, im Code dokumentierte Referenztabelle für
   Ersteller/Dateiname/Klassifikation, wo keine Quelle im Repo diese Angabe trägt.

   SECHS TR-03183-Teil-2-PFLICHTFELDER, vorher fehlend, jetzt erzeugt (nicht von Hand
   eingetragen — wer sie in die JSON-Datei tippt, hat sie beim nächsten Lauf wieder
   verloren):
     1. Ersteller der SBOM            → metadata.authors / metadata.supplier
     2. Ersteller je Komponente        → component.author / component.supplier
     3. Dateiname der Komponente       → component.properties["bsi:component:filename"]
     4. dependencies auf oberster Ebene → das SBOM-weite dependencies-Array
     5. SHA-512 zusätzlich zu SHA-256  → component.hashes
     6. Executable/Archive/Structured  → component.properties["bsi:component:executable
                                          /archive/structured"] (BSI-Property-Taxonomie,
                                          github.com/BSI-Bund/tr-03183-cyclonedx-property-taxonomy)

   GEPRÜFT, NICHT NUR ANGENOMMEN (Regel 18): eine erste, per Hand mit `sed`/Zeilennummern
   gezogene Stichprobe schien zu zeigen, die vorhandenen SHA-256-Werte für jspdf und
   qrcode-generator stimmten nicht mehr mit dem eingebetteten Inhalt überein — das war ein
   eigener Messfehler (falsche Zeilengrenze), nicht ein Produktfehler: die hier gebaute,
   indexbasierte Grenzziehung (Inhalt zwischen dem öffnenden `<script`-Tag und dem
   nächsten `</script>`, exakt) reproduziert für BEIDE Komponenten exakt die schon
   vorhandenen SHA-256-Werte — kein Drift. Echter, bestätigter Fund bleibt: `font-inter`
   (vier Base64-WOFF2-Nutzlasten, dekodiert und einzeln gehasht — die naheliegende, korrekte
   Deutung von „Datei-Hash" für eine Schriftdatei) reproduziert die vorhandenen Werte NICHT;
   woher die alten vier Werte stammen, ließ sich nicht feststellen — vermutlich ein früherer
   Einbettungs-Stand. Die vier Code-Listen-Komponenten trugen bislang GAR KEINEN Hash. Alle
   sieben Komponenten tragen jetzt frisch berechnete, aus der jeweiligen Quelle
   reproduzierbare SHA-256- UND SHA-512-Werte.

   `--check` schreibt nichts, meldet Drift (Exit 1) — für Hook/CI.
   Ohne `--check` wird die Drift behoben UND — nur bei tatsächlicher Änderung — der
   Zeitstempel auf heute gesetzt.

   ARGUMENTE STATT FEST VERDRAHTETER PFADE (stehende Schreibregel):
     node tools/sbom-pflegen.js --check
     node tools/sbom-pflegen.js
     node tools/sbom-pflegen.js --check --html <pfad> --sbom <pfad> --codelisten <pfad>
     --traeger-wurzel <ordner>: dort nach weiteren Anwendungen mit Kopien suchen (Vorgabe: das Repo). Eine Probe, die den Kern
       im Speicher verändert, sucht in einem leeren Ordner; sonst bräche der Gleichlauf ab, bevor die gesuchte Drift erscheint.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { kernMitBibliotheken, mitBibliothekenLesen } = require('./lib/bibliotheken-einsetzen.js');
const REPO = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const arg = (n, s) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : s; };
const HTML = arg('html', path.join(REPO, 'vivodepot.html'));
const SBOM = arg('sbom', path.join(REPO, 'vivodepot.sbom.cdx.json'));
const CODELISTEN = arg('codelisten', path.join(REPO, 'code-listen'));
const TRAEGER_WURZEL = arg('traeger-wurzel', REPO);
const CHECK = argv.includes('--check');

/* ── @vd-lib-Marker lesen (unverändert aus der Vorfassung) ──────────────────
   Bewusst NICHT auf `<!-- @vd-lib ... -->` als EIN Kommentar gematcht: der
   docx-Marker (status="pending-inline") steht als Dokumentations-Zeile
   INNERHALB eines anderen, viel längeren Kommentarblocks — ein Match bis zum
   nächsten `-->` griffe über hunderte Zeilen. Gematcht wird nur das
   Attribut-Cluster direkt hinter `@vd-lib`, unabhängig von der Kommentarform
   drumherum. */
function vdLibsInline(text) {
  const out = [];
  const re = /@vd-lib\s+((?:[\w-]+="[^"]*"\s*)+)/g;
  let m;
  while ((m = re.exec(text))) {
    const attrs = {};
    const are = /([\w-]+)="([^"]*)"/g;
    let am;
    while ((am = are.exec(m[1]))) attrs[am[1]] = am[2];
    if (attrs.status === 'inline' && attrs.name) out.push(attrs);
  }
  return out;
}

/* Ersetzt NUR, wenn die Fundstelle im ganzen Text eindeutig ist — sonst Abbruch
   statt einer Ersetzung an der falschen Stelle. Nur noch für kleine, gezielte
   Text-Patches außerhalb der SBOM selbst genutzt (die SBOM wird jetzt komplett
   neu erzeugt, nicht mehr per Textersetzung gepflegt) — als Baustein weiter
   exportiert, weil der Selbsttest ihn prüft. */
function ersetzeEindeutig(text, alt, neu, beschreibung) {
  if (alt === neu) return text;
  const teile = text.split(alt);
  if (teile.length - 1 === 0) throw new Error(`„${alt}" (${beschreibung}) nicht gefunden.`);
  if (teile.length - 1 > 1) throw new Error(`„${alt}" (${beschreibung}) ${teile.length - 1}-mal gefunden — nicht eindeutig.`);
  return teile.join(neu);
}

function ersetzeAlle(text, alt, neu, beschreibung) {
  if (alt === neu) return text;
  if (!text.includes(alt)) throw new Error(`„${alt}" (${beschreibung}) nicht gefunden.`);
  return text.split(alt).join(neu);
}

/* ── Inline-Skriptblock-Inhalt extrahieren ───────────────────────────────────
   Grenze: der Inhalt ZWISCHEN dem öffnenden `<script...>`-Tag (exklusive) und
   dem NÄCHSTEN `</script>` (exklusive) — die erste Zeile nach dem Marker-
   Kommentar. Verifiziert (12.08.2026): für jsPDF ist der so extrahierte
   SHA-256 byte-identisch mit dem offiziellen `jspdf.umd.min.js` aus dem
   npm-Release — die Grenzziehung ist damit belegt, nicht nur angenommen. */
function skriptInhaltNachMarker(html, markerEndeIndex) {
  const scriptStart = html.indexOf('<script', markerEndeIndex);
  if (scriptStart < 0) throw new Error('Kein <script>-Tag nach dem Marker gefunden.');
  const tagEnde = html.indexOf('>', scriptStart);
  const inhaltStart = tagEnde + 1;
  const inhaltEnde = html.indexOf('</script>', inhaltStart);
  if (inhaltEnde < 0) throw new Error('Kein schließendes </script> gefunden.');
  return html.slice(inhaltStart, inhaltEnde);
}

function hashes(inhalt) {
  return [
    { alg: 'SHA-256', content: crypto.createHash('sha256').update(inhalt, 'utf8').digest('hex') },
    { alg: 'SHA-512', content: crypto.createHash('sha512').update(inhalt, 'utf8').digest('hex') },
  ];
}

function hashesVonBuffer(buf) {
  return [
    { alg: 'SHA-256', content: crypto.createHash('sha256').update(buf).digest('hex') },
    { alg: 'SHA-512', content: crypto.createHash('sha512').update(buf).digest('hex') },
  ];
}

/* ── font-inter: die vier Bildschirm-Schnitte, gehasht ──────────────────────
   Seit v896 nicht mehr als @font-face im Gerüst, sondern als Dateien des Erscheinungsbilds
   (tools/erscheinung/schriften/Inter-*.woff2), die jedes Produkt im Modul mitbekommt. Gehasht
   werden dieselben Bytes wie bis v895 — die Komponente bleibt gleich. `html` wird nicht mehr
   gebraucht; der Parameter bleibt, damit die Aufrufer unverändert bleiben. */
function fontInterHashesUndDateien(html) {   // eslint-disable-line no-unused-vars
  const ordner = path.join(REPO, 'tools', 'erscheinung', 'schriften');
  const NAMEN = ['InterDisplay-Regular.woff2 (weight 400)', 'Inter-Medium.woff2 (weight 500)',
    'Inter-SemiBold.woff2 (weight 600)', 'Inter-Bold.woff2 (weight 700)'];
  const alleHashes = [];
  for (const w of [400, 500, 600, 700]) {
    const datei = path.join(ordner, 'Inter-' + w + '.woff2');
    if (!fs.existsSync(datei)) throw new Error('Schriftdatei fehlt: ' + path.relative(REPO, datei));
    alleHashes.push(...hashesVonBuffer(fs.readFileSync(datei)));
  }
  return { hashes: alleHashes, dateinamen: NAMEN };
}

/* ── Code-Listen: derselbe Generator wie build-code-listen.js, wiederverwendet ──
   Damit ist der gehashte Text GARANTIERT derselbe, den build-code-listen.js auch
   inline schreibt — kein zweiter, abweichender Nachbau der Blockform. */
function codeListenBlockText(liste) {
  const j = (v) => JSON.stringify(v);
  const eintraege = (liste.daten || []).map((e) => '    ' + j(e)).join(',\n');
  const datenJs = (liste.daten && liste.daten.length) ? '[\n' + eintraege + '\n  ]' : '[]';
  return [
    `<!-- @vd-codeliste systemId="${liste.systemId}" — ${liste.hinweis || ''} -->`,
    '<script>',
    `/* @vd-codeliste ${liste.systemId} — ${liste.hinweis || ''} */`,
    `codeListeAnmelden(${j(liste.systemId)}, {`,
    `  uri: ${j(liste.uri || '')}, version: ${j(liste.version || '')}, kuerzel: ${j(liste.kuerzel || liste.systemId)},`,
    ...(liste.teilliste ? ['  teilliste: true,'] : []),
    `  lizenz: ${j(liste.lizenz || '')},`,
    `  daten: ${datenJs}`,
    '});',
    '</script>',
  ].join('\n');
}

function ladeCodeListenQuellen() {
  if (!fs.existsSync(CODELISTEN)) return [];
  return fs.readdirSync(CODELISTEN).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(CODELISTEN, f), 'utf8')));
}

/* ── Referenztabelle: Ersteller/Dateiname/Klassifikation für Komponenten, für
   die keine Quelle im Repo diese Angabe trägt (npm hat keinen author-Eintrag
   für jspdf, code-listen/*.json keinen Ersteller-Namen). Jede Zeile ist belegt
   — Beleg in der jeweiligen Zeile, damit eine spätere Prüfung nicht neu
   recherchieren muss. Klassifikation nach der BSI-Property-Taxonomie
   (github.com/BSI-Bund/tr-03183-cyclonedx-property-taxonomy):
   bsi:component:executable ∈ {executable, non-executable}
   bsi:component:archive    ∈ {archive, no archive}
   bsi:component:structured ∈ {structured, unstructured} */
function pakoAusJspdf(inhalt) {
  const m = /\/\*! pako (\d+\.\d+\.\d+) (https:\/\/github\.com\/nodeca\/pako) @license \(([^)]+)\) \*\//.exec(inhalt);
  if (!m) return null;
  return {
    'bom-ref': 'pako',
    type: 'library',
    name: 'pako',
    version: m[1],
    description: 'Bestandteil des jsPDF-Bundles (Kompression), mit ihm im selben Skriptblock eingebettet; kein eigener Hash, die Bytes deckt der Hash von jspdf.',
    purl: `pkg:npm/pako@${m[1]}`,
    author: REFERENZ.pako.author,
    supplier: REFERENZ.pako.supplier,
    licenses: [{ expression: m[3] }],
  };
}

/* Gebündelte npm-Pakete in einem eingebetteten Block (14.12.2026): tools/noble-pq-einbetten.js setzt vor jedes Modul eine
   Zeile „// ── Modul node_modules/<paket>/<datei> ──“. Jedes so gebündelte Paket wird eine Unterkomponente des Blocks, mit eigenem
   SHA-256 und SHA-512 über seine Module (vom Kopf des ersten bis vor den nächsten Modulkopf oder das Blockende, in Kernreihenfolge).
   Version, Ersteller und Lizenz stehen in REFERENZ; ein gebündeltes Paket ohne Eintrag dort bricht die Erzeugung ab. */
function gebuendeltePakete(inhalt) {
  const koepfe = [...inhalt.matchAll(/^\/\/ ── Modul node_modules\/((?:@[\w.-]+\/)?[\w.-]+)\/([^\s]+) ──$/gm)];
  const ende = inhalt.search(/^\/\/ [^\n]* — Ende der eingebetteten Bibliothek$/m);
  const pakete = new Map();
  koepfe.forEach((m, i) => {
    const bis = i + 1 < koepfe.length ? koepfe[i + 1].index : (ende >= 0 ? ende : inhalt.length);
    const e = pakete.get(m[1]) || { teile: [], dateien: [] };
    e.teile.push(inhalt.slice(m.index, bis));
    e.dateien.push(m[2]);
    pakete.set(m[1], e);
  });
  return [...pakete].map(([paket, e]) => {
    const r = REFERENZ[paket];
    if (!r || !r.version) throw new Error(`Gebündeltes npm-Paket ${paket} ohne Eintrag in REFERENZ (Version, Ersteller, Lizenz).`);
    const purlName = encodeURIComponent(paket).replace(/%2F/g, '/');
    return {
      'bom-ref': r.bomRef,
      type: 'library',
      name: r.bomRef,
      version: r.version,
      description: r.beschreibung,
      purl: `pkg:npm/${purlName}@${r.version}`,
      author: r.author,
      supplier: r.supplier,
      licenses: [{ license: { id: r.lizenz } }],
      hashes: hashes(e.teile.join('')),
      properties: [...e.dateien.map((d) => ({ name: 'bsi:component:filename', value: d })),
        { name: 'bsi:component:executable', value: r.klasse.executable },
        { name: 'bsi:component:archive', value: r.klasse.archive },
        { name: 'bsi:component:structured', value: r.klasse.structured }],
    };
  });
}

// Die Zeichen stehen seit 23.12.2026 nicht mehr im Kern, sondern im Erscheinungsbild-Modul, das jedes Produkt mitbekommt (wie die Schriften).
function xshareZeichenHashes(quelle = path.join(REPO, 'tools', 'erscheinung', 'zeichen.json')) {
  if (!fs.existsSync(quelle)) return null;
  const zeichen = JSON.parse(fs.readFileSync(quelle, 'utf8'));
  const treffer = ['download', 'upload', 'share'].map((k) => /^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/.exec(zeichen[k] || '')).filter(Boolean);
  if (treffer.length !== 3) throw new Error(`Erwartet drei xShare-Zeichen, gefunden: ${treffer.length}.`);
  const alle = [];
  for (const m of treffer) alle.push(...hashesVonBuffer(Buffer.from(m[1], 'base64')));
  return alle;
}

/* 02.10.2026, Befund LUCIDE-LIZENZHINWEIS: die Icons sind Lucide-Pfaddaten (ISC, Feather-Anteil MIT) und standen in keiner SBOM.
   Seit 23.12.2026 stehen sie nicht mehr im Kern, sondern im Abschnitt `symbols` des Erscheinungsbild-Moduls, das jedes Produkt
   mitbekommt. Gehasht wird der Text der Formen aus Lucide; SYMBOLS_OWN sind eigene Zeichnungen.
   Fehlt die Quelle (öffentlicher Zuschnitt), gibt es hier nichts. */
const SYMBOLS_OWN = Object.freeze(['searchField', 'commandKey', 'place', 'info']);
function lucideShapes(quelle = path.join(REPO, 'tools', 'erscheinung', 'symbols.json')) {
  if (!fs.existsSync(quelle)) return null;
  const shapes = Object.entries(JSON.parse(fs.readFileSync(quelle, 'utf8')).shapes || {}).filter(([name]) => !SYMBOLS_OWN.includes(name));
  return shapes.length ? shapes.map(([name, shape]) => name + ': ' + shape).join('\n') : null;
}

const REFERENZ = {
  jspdf: {
    author: 'James Hall', // npm-Maintainer mrjameshall (james@parall.ax), Repo github.com/parallax/jsPDF
    supplier: { name: 'parallax', url: ['https://github.com/parallax/jsPDF'] },
    dateinamen: ['jspdf.umd.min.js'], // verifiziert: eingebetteter Inhalt = byte-identisch mit diesem npm-4.2.1-Release-Artefakt
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  'qrcode-generator': {
    author: 'Kazuhiko Arase', // npm package.json author-Feld, Copyright-Zeile im Quelltext
    supplier: { name: 'Kazuhiko Arase', url: ['https://github.com/kazuhikoarase/qrcode-generator'] },
    dateinamen: ['qrcode.js'], // Kopfzeilen-Vergleich: eingebetteter Block deckt sich mit dieser (Nicht-UTF8-)Variante
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  'noble-ed25519': {
    author: 'Paul Miller', // LICENSE und Kopfzeile des Quelltexts am Commit fa14496
    supplier: { name: 'Paul Miller', url: ['https://github.com/paulmillr/noble-ed25519'] },
    // Build von fa14496 (tsc 4.5.4, @types/node 16.11.21), eine Zeile geändert; beide SHA-256 im Fremdcode-Register
    // (tools/geruest-waechter-grundlinie.json) und in tests/halter-schluessel-noble.test.js (U2-ADR-457, Nachtrag v865).
    dateinamen: ['lib/esm/index.js'],
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  'zxing-library': {
    author: 'ZXing authors', // Copyright-Kopf jeder Quelldatei („Copyright 2007 ZXing authors“), github.com/zxing-js/library
    supplier: { name: 'zxing-js', url: ['https://github.com/zxing-js/library'] },
    // Data-Matrix-Auszug (Lese- und Schreibteil) aus dem ESM-Baum von @zxing/library 0.23.0, gebaut mit tools/datamatrix-auszug-bauen.js;
    // ts-custom-error durch eine eigene Zeile ersetzt, drei Zeilen des Schreibteils berichtigt (ZEILEN_ERSATZ im Bauwerkzeug).
    // Prüfung: node tools/datamatrix-auszug-bauen.js --pruefen.
    dateinamen: ['esm/core/datamatrix/DataMatrixReader.js'],
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  'pdfjs-dist': {
    author: 'Mozilla Foundation', // Copyright-Kopf jeder Bündeldatei („Copyright 2024 Mozilla Foundation“), github.com/mozilla/pdf.js
    supplier: { name: 'Mozilla Foundation', url: ['https://github.com/mozilla/pdf.js'] },
    // legacy/build aus dem npm-Paket pdfjs-dist 4.10.38, gebaut mit tools/pdfjs-einbetten.js (Integrität des Tarballs geprüft);
    // nur die export-Anweisungen sind ersetzt. Prüfung: node tools/pdfjs-einbetten.js --pruefen.
    dateinamen: ['legacy/build/pdf.worker.min.mjs', 'legacy/build/pdf.min.mjs'],
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  'noble-post-quantum': {
    author: 'Paul Miller', // LICENSE und Kopf von ml-dsa.js in @noble/post-quantum 0.7.1 (github.com/paulmillr/noble-post-quantum)
    supplier: { name: 'Paul Miller', url: ['https://github.com/paulmillr/noble-post-quantum'] },
    // ML-DSA-Prüfteil aus den npm-Paketen @noble/post-quantum 0.7.1, @noble/hashes 2.4.0 und @noble/curves 2.4.0, zusammengefügt
    // mit tools/noble-pq-einbetten.js (nur Import- und Exportzeilen ersetzt); Prüfsummen in THIRD_PARTY_LICENSES.
    // Prüfung: node tools/noble-pq-einbetten.js --noble <ordner> --pruefen.
    dateinamen: ['ml-dsa.js', '_crystals.js', 'utils.js'],
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  // 14.12.2026: im Block noble-post-quantum gebündelt (tools/noble-pq-einbetten.js); Fassungen, purl und Tarball-Prüfsummen in
  // THIRD_PARTY_LICENSES, Abschnitt 9. Prüfung: node tools/noble-pq-einbetten.js --noble <ordner> --pruefen.
  '@noble/hashes': {
    bomRef: 'noble-hashes', version: '2.4.0', lizenz: 'MIT',
    beschreibung: 'Bestandteil des Blocks noble-post-quantum (SHA-3/SHAKE und Hilfsfunktionen für ML-DSA); Hash über seine Module im Kern.',
    author: 'Paul Miller', // LICENSE von @noble/hashes 2.4.0 (github.com/paulmillr/noble-hashes)
    supplier: { name: 'Paul Miller', url: ['https://github.com/paulmillr/noble-hashes'] },
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  '@noble/curves': {
    bomRef: 'noble-curves', version: '2.4.0', lizenz: 'MIT',
    beschreibung: 'Bestandteil des Blocks noble-post-quantum (modulare Arithmetik und NTT für ML-DSA); Hash über seine Module im Kern.',
    author: 'Paul Miller', // Lizenzkopf „noble-curves - MIT License (c) 2022 Paul Miller“ (github.com/paulmillr/noble-curves)
    supplier: { name: 'Paul Miller', url: ['https://github.com/paulmillr/noble-curves'] },
    klasse: { executable: 'executable', archive: 'no archive', structured: 'unstructured' },
  },
  'font-inter': {
    author: 'The Inter Project Authors', // OFL.txt-Lizenzkopf, github.com/rsms/inter
    supplier: { name: 'The Inter Project Authors', url: ['https://github.com/rsms/inter'] },
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'unstructured' },
  },
  // 23.09.2026: pako steckt im jsPDF-Bundle (Kopfzeile `/*! pako … @license (MIT AND Zlib) */` im
  // jsPDF-Skriptblock). Unterkomponente von jspdf, ohne eigenen Hash: ihre Bytes sind im
  // minifizierten Bundle nicht abgrenzbar, der Hash von jspdf deckt sie.
  pako: {
    author: 'Vitaly Puzrin, Andrei Tuputcyn', // LICENSE des Tags 2.1.0, github.com/nodeca/pako
    supplier: { name: 'nodeca', url: ['https://github.com/nodeca/pako'] },
  },
  // 23.09.2026: die drei Zeichen des xShare Yellow Button (tools/erscheinung/zeichen.json, Erscheinungsbild-Modul), je als
  // data:-URI eingebettetes PNG. Gehasht wird das dekodierte PNG, wie bei font-inter.
  'xshare-yellow-button': {
    supplier: { name: 'xShare (Horizon Europe, Grant Agreement No. 101136734)', url: ['https://xshare-project.eu'] },
    dateinamen: ['yb-download.png', 'yb-upload.png', 'yb-share.png'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'unstructured' },
  },
  // 02.10.2026: die Icons im Kern, abgeleitet aus lucide-static (Herkunft und Abweichungen in
  // THIRD_PARTY_LICENSES, Abschnitt 6). Feather-Anteil (MIT) laut LICENSE von lucide-static.
  'lucide-icons': {
    author: 'Lucide Contributors; Cole Bemis (Feather)', // LICENSE von lucide-static 0.350.0 und feather-icons 4.29.2
    supplier: { name: 'Lucide Icons and Contributors', url: ['https://lucide.dev', 'https://github.com/lucide-icons/lucide'] },
    dateinamen: ['erscheinungsbild-modul.json (symbols)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-atc': {
    // Quelle ist die amtliche deutsche Fassung (BfArM, erstellt vom WIdO), nicht der WHOCC-Index.
    supplier: { name: 'Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM)', url: ['https://www.bfarm.de/DE/Kodiersysteme/Klassifikationen/ATC/_node.html'] },
    dateinamen: ['code-listen/atc.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-icd10gm': {
    supplier: { name: 'Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM)', url: ['https://www.bfarm.de'] },
    dateinamen: ['code-listen/icd10.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-loinc': {
    supplier: { name: 'Regenstrief Institute', url: ['https://loinc.org'] },
    dateinamen: ['code-listen/loinc.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  // 02.10.2026 (Klassensuche nach Lucide): drei Fremdbestandteile standen in NOTICE.md und THIRD_PARTY_LICENSES,
  // aber nicht in der SBOM. Die Wortlisten stehen in den Sprachmodulen (strings:passwortWortliste.text), die IHE-Codes
  // in den Begriffen des Format-Moduls ISiK. Gehasht wird jeweils genau dieser Text.
  'wortliste-de-dys2p': {
    author: 'dys2p', // github.com/dys2p/wordlists-de, README
    supplier: { name: 'dys2p', url: ['https://github.com/dys2p/wordlists-de'] },
    dateinamen: ['tools/textsatz-de-modul.json (strings:passwortWortliste.text)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'unstructured' },
  },
  'wortliste-en-eff': {
    author: 'Electronic Frontier Foundation',
    supplier: { name: 'Electronic Frontier Foundation', url: ['https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases'] },
    dateinamen: ['tools/textsatz-en-modul.json (strings:passwortWortliste.text)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'unstructured' },
  },
  'terminologie-ihe-xds-value-sets': {
    author: 'IHE Deutschland e.V.',
    supplier: { name: 'IHE Deutschland e.V.', url: ['https://github.com/IHE-Germany/ITI.XDS.VS'] },
    dateinamen: ['tools/format-module/isik-format-modul.json (begriffe)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'fhir-ig-regelauszug': {
    author: 'Vivodepot GmbH (Auszug), Health Level Seven International und HL7 Europe (Quellpakete)',
    supplier: { name: 'Vivodepot GmbH', url: ['https://vivodepot.de'] },
    dateinamen: ['tools/ig-regelauszug.json (Prüfmodul, im Produkt AB_WERK_PRUEFMODUL_QUELLEN)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'fhir-pruefmodul-studio-ausgaben': {
    author: 'Vivodepot GmbH (Auszug), Health Level Seven International (Quellpaket hl7.fhir.r4.core)',
    supplier: { name: 'Vivodepot GmbH', url: ['https://vivodepot.de'] },
    dateinamen: ['tools/pruefmodul-studio-ausgaben.json (Prüfmodul, im Produkt AB_WERK_PRUEFMODUL_QUELLEN und im Register des Studios)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'ucum-einheiten': {
    author: 'Regenstrief Institute, Inc.',
    supplier: { name: 'Regenstrief Institute, Inc.', url: ['https://ucum.org'] },
    dateinamen: ['tools/ucum/ucum-essence.xml', 'tools/ucum-einheiten-pruefmodul.json (Prüfmodul, im Produkt AB_WERK_PRUEFMODUL_QUELLEN)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  // 02.12.2026 (Quellenprüfung Website v1077): zwei eingebettete Fremdbestandteile, die in THIRD_PARTY_LICENSES standen, nicht in der SBOM.
  'farbprofil-srgb2014': {
    author: 'International Color Consortium (ICC)',
    supplier: { name: 'International Color Consortium (ICC)', url: ['https://registry.color.org/rgb-registry/profiles/sRGB2014.icc'] },
    dateinamen: ['vivodepot.html (Region PDF-ICC-B64, _PDF_ICC_SRGB2014_B64)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-destatis-staatsangehoerigkeit': {
    author: 'Statistisches Bundesamt (Destatis)',
    supplier: { name: 'Statistisches Bundesamt (Destatis), bezogen über XRepository', url: ['https://www.xrepository.de'] },
    dateinamen: ['tools/rechtsraum-de-modul.json (codeListen)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'terminologie-hl7-tho': {
    author: 'Health Level Seven International',
    supplier: { name: 'HL7 International (HL7 Terminology, THO)', url: ['https://terminology.hl7.org'] },
    dateinamen: ['vivodepot.html (Codes der HL7-Terminologie, FHIR-Ausgaben)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'unicode-confusables': {
    author: 'Unicode, Inc.', // Copyright line of https://www.unicode.org/license.txt
    supplier: { name: 'Unicode, Inc.', url: ['https://www.unicode.org/Public/17.0.0/security/confusables.txt'] },
    dateinamen: ['tools/letter-lookalikes-modul.json (letters)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'terminologie-ihe-formatcode': {
    author: 'IHE International, Inc.',
    supplier: { name: 'IHE International, Inc.', url: ['https://profiles.ihe.net/fhir/ihe.formatcode.fhir/'] },
    dateinamen: ['tools/format-module/isik-format-modul.json (begriffe)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'terminologie-kbv-nfd-runaway-risk': {
    author: 'Kassenärztliche Bundesvereinigung (KBV)',
    supplier: { name: 'Kassenärztliche Bundesvereinigung (KBV)', url: ['https://github.com/kassenaerztliche-bundesvereinigung/MIOParser'] },
    dateinamen: ['code-listen/terminologie/ips-nfd.json (kbvWeglauf)'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-snomed-allergen': {
    supplier: { name: 'SNOMED International', url: ['https://www.snomed.org'] },
    dateinamen: ['code-listen/snomedAllergen.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  // 23.10.2026 (SBOM-CODELISTE-FEHLT): die drei Codelisten, die bis dahin nur im Kern und in NOTICE.md standen.
  'code-liste-iso4217': {
    // Die Liste pflegt die SIX Group als Maintenance Agency im Auftrag der ISO (code-listen/iso4217.json, lizenz); URL wie NOTICE.md.
    supplier: { name: 'SIX Group (ISO 4217 Maintenance Agency)', url: ['https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html'] },
    beschreibung: 'Währungscodes nach ISO 4217, nur die von Vorlagen verwendeten Codes mit eigener Bezeichnung (U2-ADR-480); die vollständige Liste lädt die Person selbst. Nachweis: NOTICE.md, THIRD_PARTY_LICENSES.',
    dateinamen: ['code-listen/iso4217.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-esco': {
    supplier: { name: 'Europäische Kommission (ESCO)', url: ['https://esco.ec.europa.eu'] },
    beschreibung: 'ESCO-Klassifikation, eingebetteter Block ohne Einträge (STUB); geführt, weil der Block im Kern steht.',
    dateinamen: ['code-listen/esco.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
  'code-liste-xoev-rollencode': {
    supplier: { name: 'BLK-AG IT-Standards in der Justiz (über XRepository)', url: ['https://www.xrepository.de'] },
    beschreibung: 'Vorgesehen: XÖV-Codeliste GDS.Rollenbezeichnung; eingebetteter Block ohne Einträge (STUB), bis der Herausgeber die Nutzung genehmigt.',
    dateinamen: ['code-listen/xoev-rollencode.json'],
    klasse: { executable: 'non-executable', archive: 'no archive', structured: 'structured' },
  },
};

/* ── Jede eingebundene Codeliste steht in der SBOM (23.10.2026, Befund SBOM-CODELISTE-FEHLT) ──────────────
   Bis hierher nannte eine feste Liste vier Codelisten; ISO 4217, ESCO und XÖV-Rollencode standen im Kern
   (`@vd-codeliste`) und in NOTICE.md, nicht in der SBOM. Jetzt wird jede Quelle unter code-listen/ zur Komponente;
   eine neue Quelle ohne Eintrag hier bricht die Erzeugung ab, statt still zu fehlen. Leere Listen (STUB) stehen mit,
   weil ihr Block eingebettet ist. Probe: tests/sbom-codelisten-vollstaendig.test.js. */
const CODE_KOMPONENTEN = Object.freeze({
  atc: 'code-liste-atc', icd10: 'code-liste-icd10gm', loinc: 'code-liste-loinc', snomedAllergen: 'code-liste-snomed-allergen',
  iso4217: 'code-liste-iso4217', esco: 'code-liste-esco', 'xoev-rollencode': 'code-liste-xoev-rollencode',
});
function codeListenKomponenten(quellen) {
  const paare = [];
  for (const l of [...quellen].sort((a, b) => (a.systemId < b.systemId ? -1 : 1))) {
    if (!Object.prototype.hasOwnProperty.call(CODE_KOMPONENTEN, l.systemId)) {
      throw new Error(`Codeliste ${l.systemId} (code-listen/${l.systemId}.json) hat keine SBOM-Komponente — in CODE_KOMPONENTEN und REFERENZ eintragen.`);
    }
    paare.push([l.systemId, CODE_KOMPONENTEN[l.systemId]]);
  }
  return paare;
}

function eigenschaften(name) {
  const r = REFERENZ[name];
  const props = [];
  for (const dn of r.dateinamen || []) props.push({ name: 'bsi:component:filename', value: dn });
  props.push({ name: 'bsi:component:executable', value: r.klasse.executable });
  props.push({ name: 'bsi:component:archive', value: r.klasse.archive });
  props.push({ name: 'bsi:component:structured', value: r.klasse.structured });
  return props;
}

/* ── VON HAND GEPFLEGTE KOMPONENTEN (15.09.2026) ──────────────────────────────
   Nicht jede Komponente hat eine Quelle, aus der dieses Werkzeug sie erzeugt: `font-inter-pdf`
   (PDF-Schrift als base64-TrueType, U2-ADR-263-Nachtrag, gebaut von
   tools/build-pdf-inter-einbetten.js) wurde von Hand in die SBOM eingetragen. Bis heute warf
   `erzeugeSBOM` jede solche Komponente beim Neuschreiben still hinaus, und `--check` merkte es nicht,
   weil es nur die ERZEUGTEN Komponenten gegen die bisherigen hielt.
   Jetzt: jede nicht erzeugte Komponente der bisherigen SBOM bleibt an ihrer Stelle erhalten. Wer
   hier eingetragen ist, MUSS in der SBOM stehen — fehlt sie, meldet `--check` das, und der Lauf
   ohne `--check` schreibt nicht, denn den Inhalt kann er nicht wiederherstellen. Die Hashes werden
   gegen die Dateien aus `bsi:component:filename` gehalten (je Datei SHA-256, dann SHA-512). */
const HANDGEPFLEGT = Object.freeze(['font-inter-pdf', 'font-inter-grek-cyrl-pdf']);   // F10 17.12.2026: Schrift-Modul Grek+Cyrl

function dateinamenAus(komponente) {
  return (komponente.properties || []).filter((p) => p.name === 'bsi:component:filename').map((p) => p.value);
}

/* HL7-Terminologie im Kern (02.10.2026, Lizenzmessung je System: Feld copyright von
   https://terminology.hl7.org/CodeSystem-<id>.json, Abruf 02.10.2026, in allen elf gleich). CC0: „THO is copyright
   ©1989+ Health Level Seven International and is made available under the CC0 designation.“ OFFEN: iso-21089-lifecycle trägt „Copyright by ISO International“ und keinen CC0-Satz. */
const HL7_THO_BASIS = 'http://terminology.hl7.org/CodeSystem/';
const HL7_THO_CC0 = Object.freeze(['allergyintolerance-clinical', 'allergyintolerance-verification', 'condition-clinical',
  'consentcategorycodes', 'consentscope', 'list-empty-reason', 'provenance-participant-type', 'v3-Confidentiality',
  'v3-NullFlavor', 'v3-RoleClass', 'v3-RoleCode',
  // 10.10.2026 (Herkunft je Ressource, Provenance.activity): Feld copyright von CodeSystem-v3-DataOperation.json im Paket
  // hl7.terminology.r5#7.1.0 (~/.fhir/packages), derselbe CC0-Satz.
  'v3-DataOperation',
  // 02.11.2026 (Regelauszug der FHIR-IGs, Muster-Codes aus den IG-Profilen; seit 02.12.2026 im Prüfmodul tools/ig-regelauszug.json): Feld copyright von
  // CodeSystem-<id>.json im Paket hl7.terminology.r5#7.1.0 (~/.fhir/packages), derselbe CC0-Satz.
  'observation-category', 'v2-0203', 'v2-0443', 'v3-ActClass', 'v3-ParticipationType',
  // 30.11.2026 (Notfall-Ausgabe, Patient.contact „Emergency Contact“): Feld copyright von CodeSystem-v2-0131.json im Paket
  // hl7.terminology#7.4.0 (~/.fhir/packages), derselbe CC0-Satz.
  'v2-0131',
  // 07.12.2026 (FHIR-Prüfer Schritt 3a, Wertemengen der Bindungen im Prüfmodul tools/ig-regelauszug.json): Feld copyright von
  // CodeSystem-<id>.json in den Paketen hl7.terminology.r4#6.4.0 und #7.2.0 (~/.fhir/packages), derselbe CC0-Satz.
  'condition-category', 'condition-ver-status', 'v3-ActCode']);
const HL7_THO_OFFEN = Object.freeze(['iso-21089-lifecycle']);

/* System → Menge der Codes, die direkt dahinter stehen (`…/<id>', code: 'x'` oder `…/<id>","code":"x"`). Systeme ohne
   benachbarten Code (als Konstante abgelegt) stehen mit leerer Menge. */
function hl7SystemeImKern(html) {
  const aus = new Map();
  for (const m of html.matchAll(/terminology\.hl7\.org\/CodeSystem\/([A-Za-z0-9._-]+)['"](?:\s*,\s*['"]?code['"]?\s*:\s*['"]([^'"]+))?/g)) {
    if (!aus.has(m[1])) aus.set(m[1], new Set());
    if (m[2]) aus.get(m[1]).add(m[2]);
  }
  return aus;
}

function wortlisteAusModul(sprache, repo) {
  const modul = JSON.parse(fs.readFileSync(path.join(repo, 'tools', `textsatz-${sprache}-modul.json`), 'utf8'));
  const text = modul.texte && modul.texte['strings:passwortWortliste.text'];
  if (typeof text !== 'string' || !text.trim()) throw new Error(`Sprachmodul ${sprache}: strings:passwortWortliste.text fehlt.`);
  return text;
}

/* The signs from the Unicode data in the module of the issuer, without the additions of our own. */
function unicodeConfusables(repo = REPO) {
  const { letters } = JSON.parse(fs.readFileSync(path.join(repo, 'tools', 'letter-lookalikes-modul.json'), 'utf8'));
  if (!letters || !Object.keys(letters).length) throw new Error('letter-lookalikes-modul.json: letters is missing.');
  return letters;
}

/* Die Begriffe der ISiK-Ausgabe aus ihrem Format-Modul; gehasht wird genau dieser Text. */
function isikBegriffeAusModul(repo) {
  const begriffe = JSON.parse(fs.readFileSync(path.join(repo, 'tools', 'format-module', 'isik-format-modul.json'), 'utf8')).begriffe;
  if (!begriffe || !begriffe.isik || !begriffe.isik.xdsTyp) throw new Error('Format-Modul ISiK: die Begriffe fehlen (begriffe.isik).');
  return JSON.stringify(begriffe.isik);
}

/* Die Begriffe der FHIR-Ausgaben aus ihrem Inhaltsmodul, und der Text aller Module, deren feste Codes jede Ausgabe setzen kann. */
const FHIR_BEGRIFFE_MODUL = path.join('tools', 'inhalt-module', 'terminologie-begriffe-inhalt-modul.json');
function fhirBegriffeAusModul(repo) {
  return JSON.parse(fs.readFileSync(path.join(repo, FHIR_BEGRIFFE_MODUL), 'utf8')).eintraege[0] || {};
}
function fhirCodesAusModulen(repo) {
  const ordner = path.join(repo, 'tools', 'format-module');
  return [...fs.readdirSync(ordner).filter((n) => n.endsWith('-modul.json')).sort().map((n) => path.join(ordner, n)), path.join(repo, FHIR_BEGRIFFE_MODUL)]
    .map((p) => fs.readFileSync(p, 'utf8')).join('\n');
}

function hashesAusDateien(dateinamen, repo) {
  const out = [];
  for (const dn of dateinamen) {
    const abs = path.join(repo, dn);
    if (!fs.existsSync(abs)) return null;
    const buf = fs.readFileSync(abs);
    out.push({ alg: 'SHA-256', content: crypto.createHash('sha256').update(buf).digest('hex') });
    out.push({ alg: 'SHA-512', content: crypto.createHash('sha512').update(buf).digest('hex') });
  }
  return out;
}

/* ── Zusätzliche Träger einer inline-Bibliothek (U2-ADR-460, v851) ──────────
   Eine weitere Anwendung in der Wurzel des Repos darf denselben Block (Marker + Skript) tragen — dann byte-gleich zum Kern, sonst
   bricht die SBOM ab (zwei Fassungen derselben Bibliothek liefen sonst still auseinander). Genannt wird der Träger mit dem Titel
   seiner Seite, nicht mit dem Dateinamen: im öffentlichen Zuschnitt fehlt eine interne Anwendung, und die SBOM nennt keine Datei,
   die nicht hinausgeht. Probe: tests/qrcode-kopie-gleichlauf.test.js */
/* Der Name einer weiteren Anwendung: ihr Titel. Das Studio trägt ihn als leeren Platz, ihn setzt der Bau aus den Modulen ein;
   die Lese-App nimmt ihn aus ihrem Sprachmodul ab Werk (strings appName). */
function leseTitel() {
  const satz = require('./lib/lese-fertigen.js').eigeneModule(__dirname).map((m) => m.roh).find((m) => m && m.modulTyp === 'textsatz-lese-app');
  return String((satz && satz.texte && (satz.texte.appName || satz.texte['strings:appName.text'])) || '').trim();
}
function titelVon(html, datei) {
  const t = (html.match(/<title\b[^>]*>([^<]*)<\/title>/) || [null, ''])[1].trim();
  if (t) return t;
  if (datei === 'vivodepot-lesen.html') return leseTitel() || datei;
  const g = datei === 'vivodepot-studio.html' ? require('./lib/studio-fertigen.js').studioFertigen(html) : '';
  return (g.match(/<title\b[^>]*>([^<]*)<\/title>/) || [null, ''])[1].trim() || datei;
}
function zusaetzlicheTraeger(name, kernHtml, repo = REPO) {
  const marker = `@vd-lib name="${name}"`;
  const blockVon = (html) => {
    const m = html.indexOf(marker);
    if (m < 0) return null;
    const anfang = html.lastIndexOf('<!--', m);
    const ende = html.indexOf('</script>', m);
    return ende < 0 ? null : html.slice(anfang, ende + '</script>'.length);
  };
  const soll = blockVon(kernMitBibliotheken(kernHtml));
  const traeger = [];
  for (const d of fs.readdirSync(repo).filter((x) => x.endsWith('.html') && x !== 'vivodepot.html').sort()) {
    const html = kernMitBibliotheken(fs.readFileSync(path.join(repo, d), 'utf8'));
    const ist = blockVon(html);
    if (ist === null) continue;
    if (ist !== soll) throw new Error(`${name}: eine weitere Anwendung trägt eine abweichende Kopie (${d}) — byte-gleich zum Kern nachziehen.`);
    const titel = titelVon(html, d);
    traeger.push(titel);
  }
  return traeger;
}

/* Studio-Schritt 5 (12.11.2026): weitere Anwendungen, die die PDF-Schrift Inter tragen (Region STUDIO-PDF-SCHRIFT, erzeugt von
   tools/studio-pdf-schrift-bauen.js). Jeder getragene Schnitt muss byte-gleich zu einer Datei der Komponente font-inter-pdf sein;
   eine abweichende Kopie bricht ab, wie bei zusaetzlicheTraeger. */
function interPdfTraeger(dateinamen, repo = REPO, traegerWurzel = repo) {
  const soll = dateinamen.map((d) => { try { return fs.readFileSync(path.join(repo, d)); } catch (e) { return null; } }).filter(Boolean);
  const traeger = [];
  for (const d of fs.readdirSync(traegerWurzel).filter((x) => x.endsWith('.html') && x !== 'vivodepot.html').sort()) {
    // Im Studio steht die Region leer; die Schnitte setzt der Bau ein. Geprüft wird, was er einsetzt.
    const html = require('./studio-pdf-schrift-bauen.js').schriftEinsetzen(fs.readFileSync(path.join(traegerWurzel, d), 'utf8'));
    const m = /const STUDIO_PDF_SCHRIFTEN = (\[[\s\S]*?\]);\n\/\* STUDIO-PDF-SCHRIFT:END \*\//.exec(html);
    if (!m) continue;
    for (const s of JSON.parse(m[1])) {
      const b = Buffer.from(String(s.ttf || ''), 'base64');
      if (!soll.some((x) => x.equals(b))) throw new Error(`font-inter-pdf: ${d} trägt einen Schnitt (${s.art}), der keiner Datei der Komponente gleicht — node tools/studio-pdf-schrift-bauen.js`);
    }
    traeger.push(titelVon(html, d));
  }
  return traeger;
}

/* ── Die vollständige SBOM aus den Quellen erzeugen ──────────────────────── */
/* Formatversion (Befund SBOM-CYCLONEDX-UNTER-1-6): BSI TR-03183-2 v2.1.0 §4 verlangt für eine neu erzeugte oder
   aktualisierte SBOM CycloneDX 1.6 oder höher. Die Fassung steht hier und nicht in der alten Datei — bis 23.10.2026
   wurde `specVersion` aus der vorhandenen SBOM übernommen, und die trug 1.4, obwohl Komponenten vom Typ `data` und
   `annotations` erst ab 1.5 gültig sind. Geprüft wird gegen das Schema in tests/mit-modul/sbom-formatversion.test.js. */
const CYCLONEDX_VERSION = '1.6';
const CYCLONEDX_SCHEMA = 'http://cyclonedx.org/schema/bom-1.6.schema.json';

/* CycloneDX 1.6 verlangt je Anmerkung `annotator` und `timestamp`. Die Anmerkungen hier schreibt die Herstellerin
   selbst; der Zeitpunkt wird einmal gesetzt (der SBOM-Zeitstempel beim Umstieg) und danach mitgeführt. */
function annotationNach16(a, zeitpunkt) {
  return {
    subjects: a.subjects,
    annotator: a.annotator || { organization: { name: 'Vivodepot GmbH' } },
    timestamp: a.timestamp || zeitpunkt,
    text: a.text,
  };
}

function erzeugeSBOM(html, bisherigesSbom, repo = REPO, traegerWurzel = repo) {
  const libs = new Map(vdLibsInline(html).map((l) => [l.name, l]));
  const kompNamen = [];
  const komponenten = [];

  // jspdf, qrcode-generator — Version/purl/Lizenz aus dem @vd-lib-Marker, Hash aus dem
  // tatsächlichen Skriptblock (nicht aus dem Marker — der trägt keinen verlässlichen Hash).
  for (const name of ['jspdf', 'qrcode-generator', 'noble-ed25519', 'zxing-library', 'pdfjs-dist', 'noble-post-quantum']) {
    const lib = libs.get(name);
    if (!lib) throw new Error(`Kein @vd-lib status="inline"-Marker für „${name}" gefunden.`);
    const markerIdx = html.indexOf(`@vd-lib name="${name}"`);
    const markerEnde = html.indexOf('-->', markerIdx);
    const inhalt = skriptInhaltNachMarker(html, markerEnde);
    komponenten.push({
      'bom-ref': name,
      type: 'library',
      name,
      version: lib.version,
      description: (bisherigesSbom.components.find((c) => c.name === name) || {}).description || '',
      purl: lib.purl,
      author: REFERENZ[name].author,
      supplier: REFERENZ[name].supplier,
      licenses: [{ license: { id: lib.license } }],
      hashes: hashes(inhalt),
      properties: [...eigenschaften(name),
        ...zusaetzlicheTraeger(name, html, traegerWurzel).map((t) => ({ name: 'vivodepot:zusaetzlicher-traeger', value: t + ' (byte-gleiche Kopie)' }))],
    });
    if (name === 'noble-post-quantum') {
      const gebuendelt = gebuendeltePakete(inhalt);
      if (gebuendelt.length) komponenten[komponenten.length - 1].components = gebuendelt;
    }
    if (name === 'jspdf') {
      const pako = pakoAusJspdf(inhalt);
      if (pako) komponenten[komponenten.length - 1].components = [pako];
    }
    kompNamen.push(name);
  }

  // xShare Yellow Button — drei eingebettete PNG, ein Komponenten-Eintrag (wie font-inter).
  {
    const yb = xshareZeichenHashes();
    if (yb) {
      const alt = bisherigesSbom.components.find((c) => c.name === 'xshare-yellow-button') || {};
      komponenten.push({
        'bom-ref': 'xshare-yellow-button',
        type: 'file',
        name: 'xshare-yellow-button',
        version: 'visual-identity-kit-2026-07-22',
        description: alt.description || 'Programmzeichen am Knopf der Funktion (Herunterladen, Hochladen, einmaliges Teilen), '
          + 'Variante „Full – light background", verkleinert, sonst unverändert. Nachweis: NOTICE.md, docs/fremdquellen.md.',
        supplier: REFERENZ['xshare-yellow-button'].supplier,
        licenses: [{ license: { name: 'xShare Yellow Button Visual Identity Kit, zur Verwendung in Yellow-Button-Implementierungen bereitgestellt; ohne eigene Nutzungsbedingungen' } }],
        hashes: yb,
        properties: eigenschaften('xshare-yellow-button'),
      });
      kompNamen.push('xshare-yellow-button');
    }
  }

  // Lucide-Icons — Textformen im Erscheinungsbild-Modul, ein Komponenten-Eintrag (wie xshare-yellow-button).
  {
    const block = lucideShapes();
    if (block) {
      const alt = bisherigesSbom.components.find((c) => c.name === 'lucide-icons') || {};
      komponenten.push({
        'bom-ref': 'lucide-icons',
        type: 'file',
        name: 'lucide-icons',
        version: alt.version || 'auswahl-aus-lucide-static-0.300.0-bis-0.495.0',
        description: alt.description || 'Pfaddaten von 35 Icons, als Text im Abschnitt symbols des Erscheinungsbild-Moduls. '
          + 'Abgeleitet aus lucide-static, 31 wörtlich, 4 verändert. Nachweis: NOTICE.md, THIRD_PARTY_LICENSES Abschnitt 6.',
        purl: 'pkg:npm/lucide-static',
        author: REFERENZ['lucide-icons'].author,
        supplier: REFERENZ['lucide-icons'].supplier,
        licenses: [{ expression: 'ISC AND MIT' }],
        hashes: hashesVonBuffer(Buffer.from(block, 'utf8')),
        properties: eigenschaften('lucide-icons'),
      });
      kompNamen.push('lucide-icons');
    }
  }

  // font-inter — vier Dateien, ein Komponenten-Eintrag (bestehende Modellierung beibehalten).
  {
    const { hashes: fh, dateinamen } = fontInterHashesUndDateien(html);
    const alt = bisherigesSbom.components.find((c) => c.name === 'font-inter') || {};
    komponenten.push({
      'bom-ref': 'font-inter',
      type: 'file',
      name: 'font-inter',
      version: alt.version || 'bundled-woff2',
      description: alt.description || '',
      author: REFERENZ['font-inter'].author,
      supplier: REFERENZ['font-inter'].supplier,
      licenses: alt.licenses || [{ license: { id: 'OFL-1.1' } }],
      hashes: fh,
      properties: [
        ...dateinamen.map((dn) => ({ name: 'bsi:component:filename', value: dn })),
        { name: 'bsi:component:executable', value: REFERENZ['font-inter'].klasse.executable },
        { name: 'bsi:component:archive', value: REFERENZ['font-inter'].klasse.archive },
        { name: 'bsi:component:structured', value: REFERENZ['font-inter'].klasse.structured },
      ],
    });
    kompNamen.push('font-inter');
  }

  // Code-Listen — Version/Lizenz aus der JSON-Quelle, Hash aus demselben generierten
  // Blocktext, den build-code-listen.js auch inline schreibt. Jede Quelle unter code-listen/ wird
  // eine Komponente; eine ohne Eintrag in CODE_KOMPONENTEN bricht die Erzeugung ab (SBOM-CODELISTE-FEHLT).
  const quellen = new Map(ladeCodeListenQuellen().map((l) => [l.systemId, l]));
  for (const [systemId, kompName] of codeListenKomponenten([...quellen.values()])) {
    const liste = quellen.get(systemId);
    const alt = bisherigesSbom.components.find((c) => c.name === kompName) || {};
    const blockText = codeListenBlockText(liste);
    komponenten.push({
      'bom-ref': kompName,
      type: 'file',
      name: kompName,
      version: liste.version,
      description: alt.description || REFERENZ[kompName].beschreibung || '',
      supplier: REFERENZ[kompName].supplier,
      licenses: [{ license: { name: liste.lizenz } }],
      hashes: hashes(blockText),
      properties: eigenschaften(kompName),
    });
    kompNamen.push(kompName);
  }

  // Wortlisten (Passwort-Vorschlag) aus den Sprachmodulen — Hash über genau den Listentext.
  for (const [kompName, sprache, version, lizenz, beschreibung] of [
    ['wortliste-de-dys2p', 'de', 'de-1296-v1', { license: { id: 'CC0-1.0' } },
      'dys2p wordlists-de, de-1296-v1.txt; Lizenz nach Wahl Unlicense, CC0 oder BSD-3-Clause, genutzt unter CC0. Verändert: 45 Wörter entfernt. Nachweis: NOTICE.md, THIRD_PARTY_LICENSES (Wortlisten).'],
    ['wortliste-en-eff', 'en', 'eff-short-wordlist-1-2016', { license: { id: 'CC-BY-4.0' } },
      'EFF Short Wordlist 1 (2016); CC BY 4.0 laut https://www.eff.org/copyright. Verändert: 101 Wörter entfernt, Würfelnummern weggelassen. Nachweis: NOTICE.md, THIRD_PARTY_LICENSES (Wortlisten).'],
  ]) {
    const text = wortlisteAusModul(sprache, repo);
    komponenten.push({
      'bom-ref': kompName, type: 'data', name: kompName, version, description: beschreibung,
      author: REFERENZ[kompName].author, supplier: REFERENZ[kompName].supplier,
      licenses: [lizenz], hashes: hashes(text), properties: eigenschaften(kompName),
    });
    kompNamen.push(kompName);
  }

  // IHE Deutschland — Value Sets for XDS (ISiK-Ausgabe) — Hash über die Begriffe des Format-Moduls ISiK (seit 22.12.2026 nicht mehr im Kern).
  {
    const block = isikBegriffeAusModul(repo);
    komponenten.push({
      'bom-ref': 'terminologie-ihe-xds-value-sets', type: 'data', name: 'terminologie-ihe-xds-value-sets', version: '4.0.0',
      description: 'IHE Deutschland, Value Sets for XDS 4.0.0 (Commit aa1e0e5b): vier Codes mit unveränderter Bezeichnung in der Ausgabe für Krankenhäuser (ISiK). Der gehashte Block trägt daneben eigene und fremde Kennungen ohne Werkcharakter (Profil-URL, KDL-Codes, s. NOTICE.md). Nachweis: NOTICE.md, THIRD_PARTY_LICENSES.',
      author: REFERENZ['terminologie-ihe-xds-value-sets'].author, supplier: REFERENZ['terminologie-ihe-xds-value-sets'].supplier,
      licenses: [{ license: { id: 'CC-BY-4.0' } }], hashes: hashes(block), properties: eigenschaften('terminologie-ihe-xds-value-sets'),
    });
    kompNamen.push('terminologie-ihe-xds-value-sets');
  }

  // HL7-Terminologie (THO) — jedes im Kern genannte System braucht einen Lizenzbeleg (HL7_THO_CC0) oder steht als
  // offen (HL7_THO_OFFEN, Befund-Ratsche). Ein neues System ohne beides bricht den Lauf ab: so kommt keines still dazu.
  {
    // Seit dem Neuschnitt FHIR-Prüfer (02.12.2026) stehen die Muster-Codes der IG-Profile im Prüfmodul, das jedes Rezept einbackt,
    // nicht mehr im Kern: gezählt wird beides, damit jedes ausgelieferte System seinen Lizenzbeleg behält.
    // Ebenso die Format-Module (22.12.2026): ihre Codes standen vorher im Kern, jedes Rezept backt sie ein.
    // Und die Begriffe der FHIR-Ausgaben (23.12.2026): sie stehen im Inhaltsmodul terminologie-begriffe.
    const genutzt = hl7SystemeImKern([html, fs.readFileSync(path.join(REPO, 'tools', 'ig-regelauszug.json'), 'utf8'), fhirCodesAusModulen(repo)].join('\n'));
    const unbelegt = [...genutzt.keys()].filter((id) => !HL7_THO_CC0.includes(id) && !HL7_THO_OFFEN.includes(id));
    if (unbelegt.length) throw new Error(`HL7-Codesystem ohne Lizenzbeleg im Kern: ${unbelegt.join(', ')} — Feld copyright des CodeSystems messen, dann HL7_THO_CC0 oder HL7_THO_OFFEN ergänzen.`);
    const belegt = [...genutzt.entries()].filter(([id]) => HL7_THO_CC0.includes(id)).sort(([x], [y]) => (x < y ? -1 : 1));
    komponenten.push({
      'bom-ref': 'terminologie-hl7-tho', type: 'data', name: 'terminologie-hl7-tho', version: 'THO 7.4.0',
      description: 'Codes aus der HL7 Terminology (THO), die der Kern in seinen FHIR-Ausgaben setzt. Je System belegt im Feld copyright des CodeSystems: „made available under the CC0 designation“. Gehasht wird die sortierte Liste System|Code. Nicht hier: iso-21089-lifecycle (Inhalt von ISO, Lizenz offen, Befund-Ratsche).',
      author: REFERENZ['terminologie-hl7-tho'].author, supplier: REFERENZ['terminologie-hl7-tho'].supplier,
      licenses: [{ license: { id: 'CC0-1.0' } }],
      hashes: hashes(belegt.map(([id, codes]) => [id, ...[...codes].sort()].join('|')).join('\n')),
      properties: [...eigenschaften('terminologie-hl7-tho'), ...belegt.map(([id]) => ({ name: 'vivodepot:codesystem', value: HL7_THO_BASIS + id }))],
    });
    kompNamen.push('terminologie-hl7-tho');
  }

  // KBV-CodeSystem NFD Runaway Risk — Quelle MIOParser der KBV (Apache-2.0: CodeSystem/NFDRunawayRisk.ts mit Apache-Kopf,
  // Anzeige in ConceptMap/NFDRunawayRiskGerman.ts); NOTICE des Werks in THIRD_PARTY_LICENSES.
  {
    const k = fhirBegriffeAusModul(repo).kbvWeglauf;
    if (!k || !k.system || !k.code || !k.display) throw new Error('KBV NFD Runaway Risk: kbvWeglauf im Inhaltsmodul terminologie-begriffe nicht gefunden — Komponente prüfen.');
    komponenten.push({
      'bom-ref': 'terminologie-kbv-nfd-runaway-risk', type: 'data', name: 'terminologie-kbv-nfd-runaway-risk', version: k.version || '1.0.0',
      description: 'KBV_CS_MIO_NFD_Runaway_Risk: ein Code (' + k.code + ', Anzeige „' + k.display + '“) im IPS-Export. Quelle: MIOParser der KBV, src/Definitions/KBV/PKA/1.0.0/CodeSystem/NFDRunawayRisk.ts, Apache License 2.0; NOTICE des Werks in THIRD_PARTY_LICENSES.',
      author: REFERENZ['terminologie-kbv-nfd-runaway-risk'].author, supplier: REFERENZ['terminologie-kbv-nfd-runaway-risk'].supplier,
      licenses: [{ license: { id: 'Apache-2.0' } }], hashes: hashes([k.system, k.code, k.display].join('|')),
      properties: eigenschaften('terminologie-kbv-nfd-runaway-risk'),
    });
    kompNamen.push('terminologie-kbv-nfd-runaway-risk');
  }

  // IHE formatcode (ISiK-Ausgabe) — CC BY 4.0, Namensnennung in NOTICE.md.
  {
    const codes = [...isikBegriffeAusModul(repo).matchAll(/ihe\.formatcode\.fhir\/CodeSystem\/formatcode","code":"([^"]+)"/g)].map((m) => m[1]);
    if (!codes.length) throw new Error('IHE formatcode: kein Code im Format-Modul ISiK gefunden — Komponente prüfen.');
    komponenten.push({
      'bom-ref': 'terminologie-ihe-formatcode', type: 'data', name: 'terminologie-ihe-formatcode', version: 'ihe.formatcode.fhir',
      description: 'Some content from IHE® Copyright © 2015 IHE International, Inc., lizenziert unter CC BY 4.0. Genutzt: ' + [...new Set(codes)].sort().join(', ') + '. Nachweis: NOTICE.md.',
      author: REFERENZ['terminologie-ihe-formatcode'].author, supplier: REFERENZ['terminologie-ihe-formatcode'].supplier,
      licenses: [{ license: { id: 'CC-BY-4.0' } }], hashes: hashes([...new Set(codes)].sort().join('\n')),
      properties: eigenschaften('terminologie-ihe-formatcode'),
    });
    kompNamen.push('terminologie-ihe-formatcode');
  }

  // Regelauszug der FHIR-IGs (Nachtrag U2-ADR-045): eine Komponente über das Prüfmodul, je Quellpaket eine Unterkomponente
  // mit Fassung, Lizenz und den Prüfsummen, die tools/ig-regelauszug-bauen.js über die verwendeten Paketdateien bildet.
  // Seit dem Neuschnitt FHIR-Prüfer (02.12.2026) ist der Auszug ein Prüfmodul, das das Rezept einschaltet, nicht mehr Teil des Kerns.
  // Seit 07.12.2026 zwei Prüfmodule (Studio-Ausgaben aus hl7.fhir.r4.core dazu): je Modul eine Komponente, derselbe Bau.
  for (const [datei, ref] of [['ig-regelauszug.json', 'fhir-ig-regelauszug'], ['pruefmodul-studio-ausgaben.json', 'fhir-pruefmodul-studio-ausgaben']]) {
    const modulText = fs.readFileSync(path.join(REPO, 'tools', datei), 'utf8').replace(/\n$/, '');
    const m = [null, modulText];
    const a = JSON.parse(m[1]);
    const lieferant = (name) => (name.startsWith('hl7.fhir.eu.') ? { name: 'HL7 Europe', url: ['https://hl7europe.org'] } : { name: 'HL7 International', url: ['https://www.hl7.org'] });
    komponenten.push({
      'bom-ref': ref, type: 'data', name: ref, version: 'fassung-' + a.fassung,
      description: 'Strukturregeln (Kardinalität, fixed/pattern, Scheiben, Profile) aus den FHIR-Paketen ' + [...new Set(a.dokumente.map((d) => d.paket))].join(', ')
        + ' mit ihren Abhängigkeiten, als Prüfmodul für die Strukturprüfung (Prüfer-Art ' + a.art + '). Nur Pakete mit CC0-1.0. Erzeugt von tools/ig-regelauszug-bauen.js.',
      author: REFERENZ[ref].author, supplier: REFERENZ[ref].supplier,
      licenses: [{ license: { id: 'CC0-1.0' } }], hashes: hashes(m[1]), properties: eigenschaften(ref),
      components: a.pakete.map((p) => {
        const [name, version] = p.paket.split('#');
        return { 'bom-ref': 'fhir-paket-' + name + '-' + version + (ref === 'fhir-ig-regelauszug' ? '' : '-' + ref), type: 'data', name, version, purl: 'pkg:generic/' + name + '@' + version,
          supplier: lieferant(name), licenses: [{ license: { id: p.lizenz } }],
          hashes: [{ alg: 'SHA-256', content: p.sha256 }, { alg: 'SHA-512', content: p.sha512 }],
          properties: [{ name: 'vivodepot:verwendete-dateien', value: String(p.dateien) }] };
      }),
    });
    kompNamen.push(ref);
  }
  // UCUM-Einheiten (13.12.2026): die Tabelle ucum-essence.xml unverändert, als Prüfmodul der Art einheiten@1. Gehasht wird die Datei selbst.
  {
    const u = require(path.join(REPO, 'tools', 'ucum-pruefmodul-bauen.js'));
    const tabelle = fs.readFileSync(u.TABELLE, 'utf8');
    komponenten.push({
      'bom-ref': 'ucum-einheiten', type: 'data', name: 'ucum-essence', version: u.QUELLE.fassung,
      description: u.QUELLE.name + ', revision-date ' + u.QUELLE.revisionsdatum + ', unverändert als Prüfmodul für die Einheitenprüfung (Prüfer-Art einheiten@1). Erzeugt von tools/ucum-pruefmodul-bauen.js.',
      author: REFERENZ['ucum-einheiten'].author, supplier: REFERENZ['ucum-einheiten'].supplier,
      licenses: [{ license: { name: 'LicenseRef-UCUM-1.2: ' + u.LIZENZ.name + ', Version ' + u.LIZENZ.fassung, url: u.LIZENZ.adresse } }],
      hashes: hashes(tabelle), properties: eigenschaften('ucum-einheiten'),
    });
    kompNamen.push('ucum-einheiten');
  }

  // Letters of other scripts that look like a Latin one, in the issuer. Only `letters` is Unicode data; `ownLetters` are additions of our own.
  {
    const letters = unicodeConfusables(repo);
    komponenten.push({
      'bom-ref': 'unicode-confusables', type: 'data', name: 'unicode-confusables', version: '17.0.0',
      description: 'Auswahl aus confusables.txt (Unicode Technical Standard #39): Zeichen anderer Schriften, die einem der Buchstaben ' + Object.keys(letters).sort().join(', ')
        + ' ähnlich sehen. Im Aussteller, nicht im Kern. Nachweis: NOTICE.md, THIRD_PARTY_LICENSES Abschnitt 11.',
      author: REFERENZ['unicode-confusables'].author, supplier: REFERENZ['unicode-confusables'].supplier,
      licenses: [{ license: { id: 'Unicode-3.0' } }], hashes: hashes(JSON.stringify(letters)), properties: eigenschaften('unicode-confusables'),
    });
    kompNamen.push('unicode-confusables');
  }

  // sRGB-Farbprofil (Ausgabe-Intent jeder PDF/A-Ausgabe): gehasht wird das dekodierte Profil, wie THIRD_PARTY_LICENSES Nr. 6
  // es nennt. Lizenz laut ICC: frei kopier- und einbettbar, ohne SPDX-Kennung, darum als benannte Lizenz.
  {
    const m = /const _PDF_ICC_SRGB2014_B64 = '([A-Za-z0-9+/=]+)';/.exec(html);
    if (!m) throw new Error('Region PDF-ICC-B64 im Kern nicht gefunden — Komponente farbprofil-srgb2014 prüfen.');
    komponenten.push({
      'bom-ref': 'farbprofil-srgb2014', type: 'data', name: 'farbprofil-srgb2014', version: 'sRGB2014 (Revision Februar 2015)',
      description: 'ICC-Farbprofil sRGB2014.icc, unverändert eingebettet als Ausgabe-Intent jeder PDF/A-Ausgabe. Lizenz im Wortlaut in THIRD_PARTY_LICENSES.',
      author: REFERENZ['farbprofil-srgb2014'].author, supplier: REFERENZ['farbprofil-srgb2014'].supplier,
      licenses: [{ license: { name: 'ICC profile licence: may be copied, distributed, embedded, made, used, and sold without restriction', url: 'https://registry.color.org/profile-library/' } }],
      hashes: hashesVonBuffer(Buffer.from(m[1], 'base64')), properties: eigenschaften('farbprofil-srgb2014'),
    });
    kompNamen.push('farbprofil-srgb2014');
  }

  // Code-Liste Staatsangehörigkeit: steht nicht als @vd-codeliste im Gerüst, sondern im Template des deutschen Rechtsraums, das
  // jedes Produkt trägt. Gehasht wird die Liste so, wie sie im Modul steht (JSON).
  {
    const modul = JSON.parse(fs.readFileSync(path.join(repo, 'tools/rechtsraum-de-modul.json'), 'utf8'));
    const l = (modul.codeListen || []).find((c) => c && c.systemId === 'destatis-staatsangehoerigkeit');
    if (!l || !Array.isArray(l.daten) || !l.daten.length) throw new Error('Code-Liste destatis-staatsangehoerigkeit im Rechtsraum-Modul nicht gefunden oder leer — Komponente prüfen.');
    komponenten.push({
      'bom-ref': 'code-liste-destatis-staatsangehoerigkeit', type: 'data', name: 'code-liste-destatis-staatsangehoerigkeit', version: l.version,
      description: 'Staatsangehörigkeit (Staats- und Gebietssystematik, ' + l.daten.length + ' Einträge), im Template des deutschen Rechtsraums. '
        + 'Lizenz laut Destatis-Impressum: Vervielfältigung und Verbreitung mit Quellennachweis gestattet; Wortlaut in THIRD_PARTY_LICENSES.',
      author: REFERENZ['code-liste-destatis-staatsangehoerigkeit'].author, supplier: REFERENZ['code-liste-destatis-staatsangehoerigkeit'].supplier,
      licenses: [{ license: { name: 'Destatis: Vervielfältigung und Verbreitung, auch auszugsweise, mit Quellennachweis gestattet', url: 'https://www.destatis.de/DE/Service/Impressum/_inhalt.html' } }],
      hashes: hashes(JSON.stringify(l)), properties: [...eigenschaften('code-liste-destatis-staatsangehoerigkeit'), { name: 'vivodepot:codesystem', value: l.uri || l.systemId }],
    });
    kompNamen.push('code-liste-destatis-staatsangehoerigkeit');
  }

  // Erzeugte Komponenten ersetzen ihre bisherigen an derselben Stelle; jede NICHT erzeugte
  // bisherige Komponente bleibt erhalten (von Hand gepflegt, s. HANDGEPFLEGT). Neue erzeugte
  // Komponenten kommen ans Ende.
  const erzeugt = new Map(komponenten.map((k) => [k.name, k]));
  const alle = [];
  for (const alt of bisherigesSbom.components || []) {
    if (erzeugt.has(alt.name)) { alle.push(erzeugt.get(alt.name)); erzeugt.delete(alt.name); continue; }
    const frischeHashes = HANDGEPFLEGT.includes(alt.name) ? hashesAusDateien(dateinamenAus(alt), repo) : null;
    let k = frischeHashes && frischeHashes.length ? { ...alt, hashes: frischeHashes } : alt;
    if (alt.name === 'font-inter-pdf') {
      const ohne = (alt.properties || []).filter((p) => p.name !== 'vivodepot:zusaetzlicher-traeger');
      k = { ...k, properties: ohne.concat(interPdfTraeger(dateinamenAus(alt), repo, traegerWurzel).map((t) => ({ name: 'vivodepot:zusaetzlicher-traeger', value: t + ' (byte-gleiche Kopie)' }))) };
    }
    alle.push(k);
  }
  for (const k of erzeugt.values()) alle.push(k);
  const alleNamen = alle.map((k) => k.name);

  const unter = (k) => (k.components || []).map((u) => u['bom-ref']);
  const dependencies = [
    { ref: 'vivodepot', dependsOn: alleNamen },
    ...alle.map((k) => ({ ref: k.name, dependsOn: unter(k) })),
    ...alle.flatMap((k) => unter(k).map((r) => ({ ref: r, dependsOn: [] }))),
  ];

  return {
    $schema: CYCLONEDX_SCHEMA,
    bomFormat: 'CycloneDX',
    specVersion: CYCLONEDX_VERSION,
    version: bisherigesSbom.version,
    metadata: {
      timestamp: bisherigesSbom.metadata.timestamp,
      authors: [{ name: 'Vivodepot GmbH' }], // Erstellerin dieser SBOM (tools/sbom-pflegen.js läuft in ihrem Auftrag)
      supplier: { name: 'Vivodepot GmbH', url: ['https://vivodepot.de'] }, // Lieferantin der App selbst
      component: { 'bom-ref': 'vivodepot', ...bisherigesSbom.metadata.component },
    },
    components: alle,
    dependencies,
    annotations: (bisherigesSbom.annotations || []).map((a) => annotationNach16(a, bisherigesSbom.metadata.timestamp)),
  };
}

function drifteListe(alt, neu) {
  const drift = [];
  const altKomp = new Map(alt.components.map((c) => [c.name, c]));
  for (const k of neu.components) {
    const a = altKomp.get(k.name);
    if (!a) { drift.push(`${k.name}: neue Komponente`); continue; }
    if (a.version !== k.version) drift.push(`${k.name}: Version ${a.version} → ${k.version}`);
    if (JSON.stringify(a.hashes) !== JSON.stringify(k.hashes)) drift.push(`${k.name}: Hashes weichen ab (SHA-256${k.hashes.length > 1 ? '/SHA-512' : ''} neu berechnet)`);
    if (!a.author && k.author) drift.push(`${k.name}: Ersteller ergänzt (${k.author})`);
    if (!a.supplier && k.supplier) drift.push(`${k.name}: Lieferant ergänzt (${k.supplier.name})`);
    if (!a.properties && k.properties) drift.push(`${k.name}: Eigenschaften ergänzt (Dateiname, Executable/Archive/Structured)`);
    const traegerVon = (c) => JSON.stringify((c.properties || []).filter((p) => p.name === 'vivodepot:zusaetzlicher-traeger'));
    if (traegerVon(a) !== traegerVon(k)) drift.push(`${k.name}: zusätzliche Träger weichen ab (U2-ADR-460)`);
    if (JSON.stringify(a.components || []) !== JSON.stringify(k.components || [])) drift.push(`${k.name}: Unterkomponenten weichen ab`);
  }
  const neuNamen = new Set(neu.components.map((c) => c.name));
  for (const a of alt.components) if (!neuNamen.has(a.name)) drift.push(`${a.name}: Komponente entfiele beim Neuschreiben`);
  for (const name of HANDGEPFLEGT) {
    if (!altKomp.has(name)) drift.push(`${name}: von Hand gepflegte Komponente FEHLT in der SBOM — von Hand wiederherstellen`);
  }
  if (!alt.metadata.authors) drift.push('metadata.authors ergänzt (Vivodepot GmbH)');
  if (!alt.metadata.supplier) drift.push('metadata.supplier ergänzt (Vivodepot GmbH)');
  if (!alt.dependencies) drift.push('dependencies (oberste Ebene) ergänzt');
  if (alt.specVersion !== neu.specVersion || alt.$schema !== neu.$schema) drift.push(`Formatversion CycloneDX ${alt.specVersion} → ${neu.specVersion}`);
  if (JSON.stringify(alt.annotations || []) !== JSON.stringify(neu.annotations || [])) drift.push('annotations weichen ab (annotator/timestamp nach CycloneDX 1.6)');
  return drift;
}

function pruefeUndPflege() {
  const htmlText = mitBibliothekenLesen(HTML);   // die Bibliotheken liegen in bibliotheken/, gehasht wird, was im Produkt steht
  const sbomText = fs.readFileSync(SBOM, 'utf8');
  const bisherig = JSON.parse(sbomText);
  const neu = erzeugeSBOM(htmlText, bisherig, REPO, TRAEGER_WURZEL);
  const drift = drifteListe(bisherig, neu);
  const neuerText = JSON.stringify(neu, null, 2) + '\n';
  return { drift, sbomText, neuerText, altTimestamp: bisherig.metadata && bisherig.metadata.timestamp, neuesObjekt: neu };
}

function main() {
  let ergebnis;
  try {
    ergebnis = pruefeUndPflege();
  } catch (e) {
    /* Eine weitere Anwendung trägt eine Kopie, die vom Kern abweicht: das ist Drift zwischen zwei Fassungen derselben Komponente
       (zusaetzlicheTraeger, interPdfTraeger), kein Fehler des Werkzeugs. */
    if (/abweichende Kopie|keiner Datei der Komponente gleicht/.test(e.message)) {
      console.log('sbom-pflegen: Drift gefunden —');
      console.log('  · ' + e.message);
      process.exit(1);
    }
    console.error('SBOM-PFLEGE FEHLGESCHLAGEN: ' + e.message);
    process.exit(2);
  }
  const { drift, sbomText, neuerText, altTimestamp } = ergebnis;

  if (!drift.length) {
    console.log('sbom-pflegen: kein Drift — SBOM deckt Marker/Quellen/Pflichtfelder vollständig.');
    process.exit(0);
  }

  console.log('sbom-pflegen: Drift gefunden —');
  for (const d of drift) console.log('  · ' + d);

  if (CHECK) {
    console.error('\nABBRUCH: SBOM weicht vom erzeugten Stand ab. Beheben mit: npm run sbom:build');
    process.exit(1);
  }
  if (drift.some((d) => /FEHLT in der SBOM/.test(d))) {
    console.error('\nABBRUCH: eine von Hand gepflegte Komponente fehlt — dieses Werkzeug kann sie nicht erzeugen, nichts geschrieben.');
    process.exit(1);
  }

  const heute = new Date().toISOString().slice(0, 10) + 'T00:00:00Z';
  const mitZeitstempel = neuerText.replace(`"timestamp": "${altTimestamp}"`, `"timestamp": "${heute}"`);
  JSON.parse(mitZeitstempel); // Selbstprüfung: das Ergebnis muss gültiges JSON bleiben, bevor es geschrieben wird
  fs.writeFileSync(SBOM, mitZeitstempel);
  console.log(`sbom-pflegen: behoben, Zeitstempel ${altTimestamp} → ${heute}.`);
}

if (require.main === module) main();
module.exports = {
  gebuendeltePakete,
  lucideShapes, unicodeConfusables,
  hl7SystemeImKern, HL7_THO_CC0, HL7_THO_OFFEN, isikBegriffeAusModul, fhirBegriffeAusModul, fhirCodesAusModulen, wortlisteAusModul,
  titelVon, zusaetzlicheTraeger, interPdfTraeger, HANDGEPFLEGT, hashesAusDateien, vdLibsInline, ersetzeEindeutig, ersetzeAlle, pruefeUndPflege, erzeugeSBOM, skriptInhaltNachMarker, fontInterHashesUndDateien, codeListenBlockText,
  CODE_KOMPONENTEN, codeListenKomponenten, ladeCodeListenQuellen, CYCLONEDX_VERSION, CYCLONEDX_SCHEMA, annotationNach16 };
