'use strict';
/* erscheinungsbild-pruefung.test.js — das Erscheinungsbild als Modul (U2-ADR-473 Nachtrag, v894, 02.10.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────────
   Seit v894 trägt das Gerüst keine Erscheinungswerte. Sie kommen als Modul (tools/erscheinung/heute.css →
   erscheinungsbild-heute-modul.json) über produktTextErzeugen in die Region AB_WERK_ERSCHEINUNGSBILD_PRODUKT.
   Geprüft wird ZWEIMAL, mit denselben Regeln (Block ERSCHEINUNGSBILD_REGELN im Kern):
     · im Kern beim Anwenden — erscheinungsbildPruefen im <script id="erscheinungsbild"> (Auflage B),
     · beim Bauen — _erscheinungsbildPruefen in tools/lib/produkt-text-erzeugen.js, das auch im Gateway läuft, wo sich
       Kern-Code nicht ausführen läßt (Auflage D: ein Verstoß baut kein Produkt).
   Dieser Test hält beide Umsetzungen an EINEM Satz von Fällen gleich und trägt die Rot-Beweise. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { mitGrundstil } = require('../tools/lib/grundstil.js');
const { cssZuModul, modulText, stilBauen, QUELLE_HEUTE, ZIEL_HEUTE, schriftenBauen, abschnitteBauen } = require('../tools/erscheinungsbild-modul.js');

const REPO = path.join(__dirname, '..');
const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
const HEUTE = JSON.parse(fs.readFileSync(ZIEL_HEUTE, 'utf8'));

/* Das Kopf-Skript des Kerns, ohne DOM ausgeführt — genau der Code, der im Browser vor dem ersten Bild läuft. */
function kopfSkript(kernText = KERN) {
  const anfang = '<script id="erscheinungsbild">';
  const a = kernText.indexOf(anfang);
  const e = kernText.indexOf('</script>', a);
  const ctx = vm.createContext({});
  return vm.runInContext(kernText.slice(a + anfang.length, e)
    + '\n;({ pruefen: erscheinungsbildPruefen, css: erscheinungsbildCss, regeln: ERSCHEINUNGSBILD_REGELN, ergebnis: ERSCHEINUNGSBILD })', ctx);
}
const K = kopfSkript();
const R = P.erscheinungsbildRegelnLesen(KERN);

// Die App-Angaben (Name, Farben, Icons) gehören wie in jedem Rezept dazu; geprüft wird hier nur das Erscheinungsbild.
const APP_ANGABEN = require('../tools/lib/app-angaben.js').angabenModule().map((roh) => ({ roh, basisname: roh.id + '.json' }));
// Ohne die Format-Module, die Inhalts-Module, das Umzugsmodul, den Bereichs-Katalog, die Arten der Originale und den Grundstil ab Werk baut kein Produkt (22.12.2026); sie gehören darum zu jeder Zusammenstellung hier.
const AB_WERK = [require('../tools/lib/vier-produkte.js')].flatMap((v) => [...v.FORMAT_EINTRAG_PFADE, ...v.INHALT_MODUL_PFADE, ...[v.FELD_UMZUEGE_PFAD, v.BEREICHE_NATIV_KATALOG_PFAD].map((p) => require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(REPO, p)), v.GRUNDSTIL_PFAD,
  v.ORIGINALE_GESUNDHEIT_PFAD])
  .map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
const OPT = (module) => ({ modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];', unsignierteModule: [...module, ...AB_WERK, ...APP_ANGABEN], serviceWorkerVorhanden: true });
const ALS_ZUTAT = (roh) => ({ roh, basisname: 'erscheinungsbild-probe.json' });
const mit = (fn) => { const m = JSON.parse(JSON.stringify(HEUTE)); fn(m); return m; };
const LAYOUTS = require('./helfer/layout-beschreibungen.js');
const mitLayout = (fn, name = 'navigation-a') => mit((m) => { m.layout = JSON.parse(JSON.stringify(LAYOUTS[name])); fn(m.layout); });
// Ein Urteil auf das Vergleichbare verkürzt: Gründe/Regeln je Schlüssel, sortiert (die Kern-Fassung trägt zusätzlich `ebenen`).
const kurz = (u) => ({
  gueltig: u.gueltig,
  funde: [...u.verworfene.map((v) => (v.ebene || '-') + ':' + (v.schluessel || '-') + ':' + v.grund),
    ...u.verstoesse.map((v) => v.ebene + ':' + v.schluessel + ':' + v.regel)].sort(),
});

test('[Erscheinungsbild] das Modul ist der Bau aus der Quelle (tools/erscheinungsbild-modul.js --check)', () => {
  assert.equal(fs.readFileSync(ZIEL_HEUTE, 'utf8'), modulText(cssZuModul(fs.readFileSync(QUELLE_HEUTE, 'utf8'), 'heute', { stil: stilBauen(), schriften: schriftenBauen(), abschnitte: abschnitteBauen() })));
});

test('[Erscheinungsbild] die Anzeige-Mechanik im Grundstil ist genau die display-Mechanik der stil-Quellen', () => {
  const { anzeigeMechanik } = require('../tools/lib/css-zerlegen.js');
  const ordner = path.join(REPO, 'tools', 'erscheinung');
  // Die Mechanik-Pflicht gilt für die Teile, die das Gerüst selbst ausmachen (grundlage, navigation) — nicht für Profil-Teile:
  // ein Profil darf zusätzlich verstecken oder umformen, aber nichts Geschütztes verdrängen (das hält die Laufzeitprobe).
  const MECHANIK_TEILE = ['grundlage', 'navigation'];
  const soll = JSON.parse(fs.readFileSync(path.join(ordner, 'stil-reihenfolge.json'), 'utf8')).filter((teil) => MECHANIK_TEILE.includes(teil))
    .flatMap((teil) => anzeigeMechanik(fs.readFileSync(path.join(ordner, 'stil', teil + '.css'), 'utf8')));
  const geruest = fs.readFileSync(path.join(ordner, 'grundstil', 'design-system.css'), 'utf8');
  assert.ok(geruest.includes(soll.join('\n')), 'die display-Mechanik im Grundstil weicht von den stil-Quellen ab — neu erzeugen');
  assert.ok(soll.some((z) => /#app\.an \{ display:/.test(z)), 'Testvoraussetzung: die Einblende-Regel der App gehört dazu');
});

test('[Erscheinungsbild] die Regeln stehen einmal: der Bauweg liest denselben Block, den das Kopf-Skript benutzt', () => {
  assert.ok(R, 'Block ERSCHEINUNGSBILD_REGELN nicht lesbar');
  assert.deepEqual(JSON.parse(JSON.stringify(K.regeln)), R);
});

test('[Erscheinungsbild] das Vokabular des Gerüsts ist genau die Menge, die „heute" setzt', () => {
  assert.deepEqual([...R.token].sort(), Object.keys(HEUTE.basis).sort(),
    'ein neuer Token-Name braucht einen Ab-Werk-Wert in tools/erscheinung/heute.css, und jeder Wert dort einen Namen im Gerüst');
});

test('[Erscheinungsbild] geschützt ist genau DESIGN_TOKEN_RESERVIERT', () => {
  const { V } = ladeKern();
  assert.deepEqual([...R.geschuetzt].sort(), [...V.DESIGN_TOKEN_RESERVIERT].sort());
});

test('[Erscheinungsbild] „heute" besteht beide Prüfungen; ohne Modul bleibt das Gerüst nackt', () => {
  assert.deepEqual(kurz(K.pruefen(HEUTE)), { gueltig: true, funde: [] });
  assert.deepEqual(kurz(P._erscheinungsbildPruefen(HEUTE, R)), { gueltig: true, funde: [] });
  assert.equal(K.ergebnis.gueltig, false);
  assert.equal(K.ergebnis.grund, 'kein-modul');
});

test('[Erscheinungsbild·Layout] Navigation A und Zonen als Beschreibung bestehen beide Prüfungen; ein leeres layout heißt Bauform des Gerüsts', () => {
  for (const name of ['navigation-a', 'zonen']) {
    const m = mitLayout(() => {}, name);
    assert.deepEqual(kurz(K.pruefen(m)), { gueltig: true, funde: [] }, name + ' im Kern');
    assert.deepEqual(kurz(P._erscheinungsbildPruefen(m, R)), { gueltig: true, funde: [] }, name + ' im Bauweg');
  }
  const leer = mit((m) => { m.layout = {}; });
  assert.equal(K.pruefen(leer).gueltig, true);
  assert.equal(P._erscheinungsbildPruefen(leer, R).gueltig, true);
});

test('[Erscheinungsbild·Layout] die Layout-Prüfung steht in Kern und Bauweg Zeichen für Zeichen gleich', () => {
  const funktion = (text) => { const a = text.indexOf('function _ebLayoutPruefen(layout, R) {'); assert.ok(a >= 0); return text.slice(a, text.indexOf('\n}\n', a) + 2); };
  assert.equal(funktion(fs.readFileSync(path.join(REPO, 'tools/lib/produkt-text-erzeugen.js'), 'utf8')), funktion(KERN));
});

test('[Erscheinungsbild·Layout] jeder Pflicht-Baustein (LAYOUT_PFLICHT) ist ein Baustein des Vokabulars und nicht optional', () => {
  assert.ok(R.pflicht.length > 0);
  for (const name of R.pflicht) {
    assert.ok(Object.prototype.hasOwnProperty.call(R.layout.bausteine, name), name);
    assert.ok(!R.layout.optional.includes(name), name);
  }
});

/* Der gemeinsame Satz: jeder Fall mit dem erwarteten Fund. Beide Umsetzungen müssen ihn genau so finden. */
const FAELLE = [
  ...require('./helfer/erscheinungsbild-grammatik-faelle.js')
    .map(([name, ebene, token, wert]) => [name, mit((m) => { m[ebene][token] = wert; }), ebene + ':' + token + ':grammatik']),
  ['unbekannter Token-Name (Auflage B)', mit((m) => { m.basis['--frei-erfunden'] = '#000000'; }), 'basis:--frei-erfunden:unbekannt'],
  ['geschütztes Token', mit((m) => { m.dunkel['--akzent'] = '#000000'; }), 'dunkel:--akzent:geschuetzt'],
  ['unbekannter Modul-Schlüssel', mit((m) => { m.skript = 'x'; }), '-:skript:unbekannter-schluessel'],
  // Layout-Beschreibung (W3, LAYOUT_PFLICHT): je Grund ein Fall, ausgehend von der gültigen Beschreibung „navigation-a“.
  ['layout: kein Objekt', mit((m) => { m.layout = ['kopf']; }), 'layout:-:layout-kein-objekt'],
  ['layout: unbekannter Schlüssel', mitLayout((l) => { l.skript = 'x'; }), 'layout:skript:layout-schluessel-unbekannt'],
  ['layout: unbekannter Parameterwert', mitLayout((l) => { l.feldRaster = 'dreispaltig'; }), 'layout:feldRaster:parameter-unbekannt'],
  ['layout: Fächer kein Objekt', mitLayout((l) => { l.faecher = []; }), 'layout:faecher:faecher-kein-objekt'],
  ['layout: unbekanntes Fach', mitLayout((l) => { l.faecher.oben = []; }), 'layout:oben:fach-unbekannt'],
  ['layout: Fach keine Liste', mitLayout((l) => { l.faecher.fuss = { baustein: 'ursprung' }; }), 'layout:fuss:fach-keine-liste'],
  ['layout: Eintrag kein Objekt', mitLayout((l) => { l.faecher.inhalt.push('ansicht'); }), 'layout:inhalt:eintrag-kein-objekt'],
  ['layout: Eintrag mit fremdem Schlüssel', mitLayout((l) => { l.faecher.inhalt[1].html = '<b>'; }), 'layout:ansicht:eintrag-schluessel-unbekannt'],
  ['layout: unbekannter Baustein', mitLayout((l) => { l.faecher.kopf.push({ baustein: 'werbung' }); }), 'layout:werbung:baustein-unbekannt'],
  ['layout: Baustein doppelt', mitLayout((l) => { l.faecher.kopf.push({ baustein: 'einstellungen' }); }), 'layout:einstellungen:baustein-doppelt'],
  ['layout: Baustein im falschen Fach', mitLayout((l) => { l.faecher.fuss.push(l.faecher.kopf.splice(3, 1)[0]); }), 'layout:sicherungsanzeige:baustein-falsches-fach'],
  ['layout: Form passt nicht zum Fach', mitLayout((l) => { l.faecher.seitenrand[4].form = 'reiter'; }), 'layout:bereiche:form-unbekannt'],
  ['layout: Form an einem Baustein ohne Formen', mitLayout((l) => { l.faecher.kopf[0].form = 'gross'; }), 'layout:marke:form-unbekannt'],
  ['layout: ein Weg fehlt', mitLayout((l) => { l.faecher.seitenrand.splice(6, 1); }), 'layout:austausch:baustein-fehlt'],
  ['layout: Pflicht Notfall fehlt (LAYOUT_PFLICHT)', mitLayout((l) => { l.faecher.seitenrand.splice(2, 1); }), 'layout:notfall:pflicht-fehlt'],
  ['layout: Pflicht Sicherungsanzeige fehlt (LAYOUT_PFLICHT)', mitLayout((l) => { l.faecher.kopf.splice(3, 1); }), 'layout:sicherungsanzeige:pflicht-fehlt'],
  ['layout: Pflicht Herkunft fehlt (LAYOUT_PFLICHT)', mitLayout((l) => { l.faecher.fuss = []; }), 'layout:ursprung:pflicht-fehlt'],
  ['Verweis auf einen unbekannten Namen', mit((m) => { m.basis['--line'] = 'var(--gibt-es-nicht)'; }), 'basis:--line:unbekannter-verweis'],
  ['Text-Kontrast unter 4,5:1 (Auflage D)', mit((m) => { m.basis['--ink3'] = '#a0a0a0'; }), 'basis:--ink3/--cream:kontrast'],
  ['Notfall ausgeblendet: Schrift = Fläche im Nachtmodus (Auflage D)', mit((m) => { m.dunkel['--modus-notfall'] = 'var(--auf-akzent)'; }), 'dunkel:--auf-akzent/--modus-notfall:kontrast'],
  ['Mindestgröße Schrift', mit((m) => { m.basis['--fs-xs'] = '0.3rem'; }), 'basis:--fs-xs:mindestgroesse'],
  ['Mindestgröße Ziel (WCAG 2.5.8)', mit((m) => { m.hochkontrast['--ziel'] = '12px'; }), 'hochkontrast:--ziel:mindestgroesse'],
  // `stil` (Lesart B, Auflagen der Gegenlesung 1–3)
  ['stil: url( zu fremder Adresse', mit((m) => { m.stil.grundlage += '.x{background:url(https://x.invalid/a.png)}'; }), 'stil:grundlage:stil-url'],
  ['stil: @import', mit((m) => { m.stil.grundlage = '@import "x.css";' + m.stil.grundlage; }), 'stil:grundlage:stil-at-regel'],
  ['stil: @font-face', mit((m) => { m.stil.grundlage += '@font-face{font-family:x}'; }), 'stil:grundlage:stil-at-regel'],
  ['stil: !important', mit((m) => { m.stil.grundlage += '.x{color:red!important}'; }), 'stil:grundlage:stil-verboten'],
  ['stil: spitze Klammer', mit((m) => { m.stil.grundlage += '.x{color:red}</style><script>'; }), 'stil:grundlage:stil-verboten'],
  ['stil: erfundener Text über content (Auflage der Gegenlesung 3)', mit((m) => { m.stil.grundlage += '.sig::before{content:"Signatur gültig"}'; }), 'stil:grundlage:stil-content'],
  ['stil: Häkchen über content', mit((m) => { m.stil.grundlage += '.x::after{content:"\u2713"}'; }), 'stil:grundlage:stil-content'],
  ['stil: Selektor auf den Notfall (Auflage der Gegenlesung 2)', mit((m) => { m.stil.grundlage += '.btn-notfall{opacity:0}'; }), 'stil:grundlage:stil-geschuetzt'],
  ['stil: Selektor auf die Sicherungsanzeige', mit((m) => { m.stil.grundlage += '#app .tb-save-status{visibility:hidden}'; }), 'stil:grundlage:stil-geschuetzt'],
  ['stil: Fokus abschalten', mit((m) => { m.stil.grundlage += 'button:focus-visible{outline:none}'; }), 'stil:grundlage:stil-geschuetzt'],
  ['stil: offene Klammer', mit((m) => { m.stil.grundlage += '.x{color:red'; }), 'stil:grundlage:stil-klammern'],
  ['Kontrastfarbe nicht auflösbar', mit((m) => { m.basis['--cream'] = 'color-mix(in srgb, var(--ink) 6%, var(--white))'; }), 'basis:--ink/--cream:kontrast-unbestimmbar'],
];

/* Die zwei Auflagen der Gegenlesung zu `stil` mit festem Titel — der Konformitätsblock der ADR verankert seine Klauseln an
   wörtlichen Titeln (tools/adr-konformitaet-pruefen.js), die Schleife unten setzt ihre zusammen. Dieselben Fälle, aus FAELLE. */
const fallAus = (kennung) => FAELLE.find(([name]) => name.startsWith(kennung));
const kernUndBauwegWeisenAb = (kennung) => {
  const [, modul, fund] = fallAus(kennung);
  assert.ok(kurz(K.pruefen(modul)).funde.includes(fund), 'Kern');
  assert.ok(kurz(P._erscheinungsbildPruefen(modul, R)).funde.includes(fund), 'Bauweg');
};
test('[Erscheinungsbild·Rot-Beweis] kein erfundener Text über content in stil — Kern und Bauweg weisen ab', () => {
  kernUndBauwegWeisenAb('stil: erfundener Text über content');
});
test('[Erscheinungsbild·Rot-Beweis] kein Selektor auf eine geschützte Anzeige in stil — Kern und Bauweg weisen ab', () => {
  kernUndBauwegWeisenAb('stil: Selektor auf den Notfall');
});

test('[Erscheinungsbild·Rot-Beweis] ein fehlender Pflicht-Baustein (LAYOUT_PFLICHT) — Kern und Bauweg weisen ab', () => {
  kernUndBauwegWeisenAb('layout: Pflicht Notfall fehlt');
  kernUndBauwegWeisenAb('layout: Pflicht Sicherungsanzeige fehlt');
  kernUndBauwegWeisenAb('layout: Pflicht Herkunft fehlt');
});

for (const [name, modul, fund] of FAELLE) {
  test('[Erscheinungsbild·Rot-Beweis] ' + name + ' — beide Umsetzungen weisen ab, mit demselben Fund', () => {
    const imKern = kurz(K.pruefen(modul));
    const beimBauen = kurz(P._erscheinungsbildPruefen(modul, R));
    assert.equal(imKern.gueltig, false);
    assert.ok(imKern.funde.includes(fund), 'Kern fand ' + JSON.stringify(imKern.funde));
    assert.deepEqual(beimBauen, imKern, 'Kern und Bauweg urteilen verschieden');
  });
}

test('[Erscheinungsbild·Rot-Beweis] ein Verstoß baut kein Produkt (produktTextErzeugen wirft, Auflage D)', () => {
  const schlecht = mit((m) => { m.dunkel['--modus-notfall'] = 'var(--auf-akzent)'; });
  assert.throws(() => P.produktTextErzeugen(KERN, OPT([ALS_ZUTAT(schlecht)])), /verletzt die Regeln des Kerns[\s\S]*--modus-notfall: kontrast/);
});

test('[Erscheinungsbild] mit „heute" gebacken: die Region trägt das Modul, und das Kopf-Skript nimmt es an', () => {
  const { text } = P.produktTextErzeugen(KERN, OPT([ALS_ZUTAT(HEUTE)]));
  const k = kopfSkript(text);
  assert.equal(k.ergebnis.gueltig, true);
  assert.equal(k.css(k.ergebnis).slice(0, 7), ':root{-');
});

/* Die vier Fälle (mit dem Gateway-Eigentümer abgestimmt) und die Rückwärtsverträglichkeit (Gegenlesung-Bedingung 1): derselbe produktTextErzeugen
   baut einen Kern von VOR v894 weiter vollständig. */
// Ein solcher Kern schrieb das Zeichen der sensiblen Zeile selbst; heute nennt es das Erscheinungsbild, und ohne es wird nicht gebaut.
const zeichenImKern = (kern) => { const a = "uiGlyph('sensitive')"; assert.ok(kern.includes(a), 'Testvoraussetzung: die Stelle des Zeichens'); return kern.replaceAll(a, "'\\u2298'"); };
const kernOhneRegion = () => zeichenImKern(require('./helfer/kern-mit-erscheinungsbild.js').kernOhneErscheinungsbildRegion(KERN));

test('[Erscheinungsbild·Rezept] Kern mit Region ohne Modul wirft — kein still nacktes Produkt', () => {
  assert.throws(() => P.produktTextErzeugen(KERN, OPT([])), /das Produkt wäre nackt/);
});

test('[Erscheinungsbild·Rezept] Kern ohne Region: ohne Modul wie bisher, mit Modul wirft', () => {
  const alt = kernOhneRegion();   // mit eingesetztem Grundstil, darum daran gemessen
  assert.ok(!alt.includes('/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:BEGIN */') && alt.length < mitGrundstil(KERN).length, 'Testvoraussetzung');
  assert.doesNotThrow(() => P.produktTextErzeugen(alt, OPT([])));
  assert.throws(() => P.produktTextErzeugen(alt, OPT([ALS_ZUTAT(HEUTE)])), /Rezept und Kern passen nicht zusammen/);
});

/* Rückwärts ohne git und ohne Fixture: ein Kern in der Bauform VOR v894 — Werte und Stylesheet inline, keine Region — wird aus dem
   heutigen hergeleitet („Gerüst + heute", dann das Kopf-Skript heraus). Der Kanon-Kern selbst wäre eine 5-MB-Kopie und fehlt im
   öffentlichen Zuschnitt; geprüft wird dieselbe Bauform, in jeder Umgebung. */
test('[Erscheinungsbild·Rückwärts] ein Kern in der Bauform vor v894 baut mit dem neuen Werkzeug vollständig wie zuvor', () => {
  const H = require('./helfer/kern-mit-erscheinungsbild.js');
  const alt = zeichenImKern(H.kernOhneErscheinungsbildRegion(H.kernMitHeute(KERN)));
  assert.ok(!alt.includes('<script id="erscheinungsbild">'), 'Vorbedingung: das Kopf-Skript samt Region ist heraus');
  const { text } = P.produktTextErzeugen(alt, OPT([]));
  assert.ok(text.includes('--salbei-dunkel: #4F6539;'), 'der alte Kern trägt seine Werte selbst und bleibt vollständig');
  assert.throws(() => P.produktTextErzeugen(alt, OPT([ALS_ZUTAT(HEUTE)])), /trägt keine Region/);
});

/* Die Werte des Moduls „heute“ sind die Werte vor dem Umzug, je Ebene (v894). Der Umzug darf keinen Wert verschieben; eine gewollte
   Änderung zieht die Fixture bewusst nach. Den Pixelvergleich gegen die Basis vor dem Umzug belegt ein einmaliger Werkzeuglauf
   (tools/design-bildvergleich.js --basis), keine Dauerprobe: er würde bei jeder gewollten Gestaltungsänderung rot. */
const VOR_DEM_UMZUG = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'erscheinungsbild-werte-vor-dem-umzug.json'), 'utf8'));
const werteAbweichung = (modul, soll) => ['basis', 'hochkontrast', 'dunkel'].flatMap((ebene) => {
  const ist = modul[ebene] || {};
  const namen = new Set([...Object.keys(ist), ...Object.keys(soll[ebene])]);
  return [...namen].filter((n) => ist[n] !== soll[ebene][n]).map((n) => ebene + ':' + n);
});

test('[Erscheinungsbild·Werte] jeder Token-Wert des Moduls „heute“ ist in allen drei Ebenen der Wert vor dem Umzug', () => {
  const crypto = require('node:crypto');
  const { basis, hochkontrast, dunkel } = VOR_DEM_UMZUG;
  assert.equal(crypto.createHash('sha256').update(JSON.stringify({ basis, hochkontrast, dunkel })).digest('hex'), VOR_DEM_UMZUG.pruefsumme,
    'Vorbedingung: die Fixture ist unverändert gegenüber ihrer Prüfsumme');
  assert.ok(Object.keys(basis).length > 200, 'Vorbedingung: die Werte werden gefunden');
  assert.deepEqual(werteAbweichung(HEUTE, VOR_DEM_UMZUG), []);
});

test('[Erscheinungsbild·Werte·Rot-Beweis] ein verschobener Wert in einer Ebene und ein fehlender Name werden gefunden', () => {
  const geaendert = mit((m) => { m.dunkel['--auf-akzent'] = '#ffffff'; delete m.hochkontrast[Object.keys(m.hochkontrast)[0]]; });
  const funde = werteAbweichung(geaendert, VOR_DEM_UMZUG);
  assert.ok(funde.includes('dunkel:--auf-akzent'), JSON.stringify(funde));
  assert.equal(funde.length, 2);
});
