'use strict';
/* studio-erscheinungsbild-modul.test.js — Modul-Wagen „Erscheinungsbild Studio“ (aus M-S2, 19.12.2026, geteilt 21.12.2026): die Gestaltung
   des Studios als Modul. Quelle tools/erscheinung/studio.css (+ stil/studio-*.css in der Reihenfolge stil-reihenfolge-studio.json) →
   tools/erscheinung/erscheinungsbild-studio-modul.json (id studio, modulTyp erscheinungsbild-studio). Die Erwartungen sind eingefroren: die
   Probe trägt auch, wenn die Werte später aus vivodepot-studio.html verschwinden; solange sie dort stehen, wird zusätzlich gegen die Datei
   gelesen. Die Marke (Branding-Modul) prüft ihre eigene Probe. Nicht im Modul: Größenleiter --fs-role-*, die Studio-Namen --bg/--karte/…. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const B = require('../tools/studio-erscheinung-backen.js');
const { ORDNER: STUDIO_INHALTE } = require('./helfer/studio-fixture-module.js');
const { cssZuModul, modulText, stilBauen, schriftenBauen, SCHRIFTEN_HEUTE, abschnitteBauen } = require('../tools/erscheinungsbild-modul.js');

const REPO = path.join(__dirname, '..');
const ERS = path.join(REPO, 'tools', 'erscheinung');
const MODUL_DATEI = path.join(ERS, 'erscheinungsbild-studio-modul.json');
const QUELLE = path.join(ERS, 'studio.css');
const STIL_REIHENFOLGE = path.join(ERS, 'stil-reihenfolge-studio.json');
const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
const STUDIO = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot-studio.html'));
const lesen = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ── eingefroren (Stand der Werte am 19.12.2026) ───────────────────────────────────────────────
const TOKEN_REGION = Object.freeze({
  "--ink": "#1d211e",
  "--ink2": "#4a524b",
  "--ink3": "#626a63",
  "--salbei-dunkel": "#4F6539",
  "--salbei-mid": "#7B9A6A",
  "--salbei-light": "#eaefe3",
  "--cream": "#f7f6f2",
  "--white": "#ffffff",
  "--line": "#e3e1d9",
  "--gold": "var(--warten-text)",
  "--gold-soft": "#fbf1e2",
  "--error": "#a33a2a",
  "--info": "#3d5878",
  "--dialog-deckkraft": "1",
  "--logo-gold-1": "#AE9363",
  "--logo-gold-2": "#F7E3A3",
  "--logo-gold-3": "#9A7B46",
  "--logo-gruen-1": "#696E4A",
  "--logo-gruen-2": "#45593F",
  "--logo-gruen-3": "#234731"
});
// Flächen-Token des Glases: das Modul trägt sie im Stil (studio-glas), nicht in der Ebene basis.
const TOKEN_REGION_STIL = Object.freeze({
  "--sg-weiss-66": "rgba(255,255,255,.66)",
  "--sg-salbei-10": "rgba(79,101,57,.10)",
  "--sg-chrome-flaeche-hell": "#f7f8f4"
});
const TOKEN_NUR_STUDIO = Object.freeze({
  "--warten-text": "#8a5216",
  "--auf-akzent": "var(--white)",
  "--feld-flaeche": "color-mix(in srgb, var(--salbei-dunkel) 7%, var(--white))"
});
const TOKEN_PRUEFPFLICHT = Object.freeze({
  "--papier-bereich": "#f7f6f2",
  "--flaeche-warnung": "var(--gold-soft)",
  "--flaeche-hinweis": "var(--salbei-light)",
  "--modus-notfall": "#a82a1c",
  "--feld-fehler-schrift": "#9a3412",
  "--fehler-flaeche": "#fdecea",
  "--hafer-text": "#1c2a1e",
  "--hafer": "#D9C9A3",
  "--schilf-text": "#1c2a1e",
  "--schilf": "#bbcda7",
  "--pfirsich-text": "#1c2a1e",
  "--pfirsich": "#F6E6DA",
  "--hellblau-text": "#1c2a1e",
  "--hellblau": "#E4EBF4",
  "--rose-text": "#1c2a1e",
  "--rose": "#F3E1DA"
});
const STIL_ZEILEN = Object.freeze([
  ":root { --sg-weiss-66: rgba(255,255,255,.66); --sg-salbei-10: rgba(79,101,57,.10); --sg-chrome-flaeche-hell: #f7f8f4; }",
  ".logo-v1 { stop-color: var(--logo-gold-1); } .logo-v2 { stop-color: var(--logo-gold-2); } .logo-v3 { stop-color: var(--logo-gold-3); } .logo-v4 { stop-color: var(--logo-gruen-1); } .logo-v5 { stop-color: var(--logo-gruen-2); } .logo-v6 { stop-color: var(--logo-gruen-3); }",
  "body { background-attachment: fixed; background: var(--cream); }",
  "header.app { background: var(--vd-branding-topbar-primaer, var(--sg-weiss-66)); box-shadow: 0 18px 50px var(--sg-salbei-10); -webkit-backdrop-filter: blur(14px) saturate(1.4); backdrop-filter: blur(14px) saturate(1.4); }",
  ".kachel, .palette, .eigenschaften, .karte-innen, .bsp-karte, .weg-liste li, .fs, .blatt-meta, .bk-blatt, .as-telefon { background: var(--white); border-radius: var(--radius-md); box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "dialog.dlg { border-radius: var(--radius-8); background: var(--white); box-shadow: var(--schatten-dialog); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  ".vorschau.hat-felder, .as-rechts { background: var(--white); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "@media (prefers-reduced-transparency: reduce), (forced-colors: active) {",
  "  header.app { background: var(--sg-chrome-flaeche-hell); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "  .kachel, .palette, .eigenschaften, .karte-innen, .bsp-karte, .weg-liste li, .fs, .blatt-meta, .bk-blatt, .as-telefon { background: var(--sg-chrome-flaeche-hell); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "  dialog.dlg { background: var(--sg-chrome-flaeche-hell); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "  .vorschau.hat-felder, .as-rechts { background: var(--sg-chrome-flaeche-hell); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "}",
  "#dlg-fertig { background: #fbfcf8; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "#dlg-fertig::backdrop { background: rgba(28,42,30,.55); }",
  "#dlg-fertig .fs, #dlg-fertig .karte-innen { background: #edefea; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "#dlg-fertig .es.es-offen { background: #ffffff; box-shadow: 0 6px 20px rgba(28,42,30,.08); }",
  "#dlg-fertig .es.es-spaeter { background: #f6f5f1; }",
  ".kachel:hover { border-color: transparent; background: rgba(255,255,255,.80); }"
]);
function kernPruefen(modul) {
  const a = KERN.indexOf('<script id="erscheinungsbild">'); const e = KERN.indexOf('</script>', a);
  const k = vm.runInContext(KERN.slice(a + '<script id="erscheinungsbild">'.length, e) + ';({ p: erscheinungsbildPruefen, R: ERSCHEINUNGSBILD_REGELN })', vm.createContext({}));
  return k.p(modul, Object.assign({}, k.R, { modulTyp: 'erscheinungsbild-studio' }));
}
const flach = (t) => String(t).replace(/\s+/g, ' ').trim();

test('[Erscheinungsbild Studio] das Modul besteht erscheinungsbildPruefen des Kerns und ist der Bau aus der Quelle', () => {
  const m = lesen(MODUL_DATEI);
  assert.equal(m.modulTyp, 'erscheinungsbild-studio', 'Signatur des Studios');
  assert.equal(m.id, 'studio');
  const k = kernPruefen(m);
  assert.equal(JSON.stringify([k.gueltig, k.verworfene, k.verstoesse]), JSON.stringify([true, [], []]));
  assert.equal(P._erscheinungsbildPruefen(m, Object.assign({}, P.erscheinungsbildRegelnLesen(KERN), { modulTyp: 'erscheinungsbild-studio' })).gueltig, true);
  const stil = stilBauen({ reihenfolge: STIL_REIHENFOLGE, ordner: path.join(ERS, 'stil') });
  const gebaut = cssZuModul(fs.readFileSync(QUELLE, 'utf8'), 'studio', { stil, schriften: schriftenBauen(SCHRIFTEN_HEUTE), modulTyp: 'erscheinungsbild-studio', abschnitte: abschnitteBauen('erscheinungsbild-studio') });
  assert.equal(fs.readFileSync(MODUL_DATEI, 'utf8'), modulText(gebaut), 'neu bauen: node tools/erscheinungsbild-modul.js --quelle tools/erscheinung/studio.css --ziel tools/erscheinung/erscheinungsbild-studio-modul.json --id studio --stil-reihenfolge tools/erscheinung/stil-reihenfolge-studio.json --schriften tools/erscheinung/schriften.json --modul-typ erscheinungsbild-studio');
  assert.ok(!m.layout, 'ein layout fiele unter die Layout-Brücke');
});

test('[Erscheinungsbild Studio] jeder eingefrorene Wert steht gleich im Modul (Token, Glas, Flächen)', () => {
  const m = lesen(MODUL_DATEI);
  for (const gruppe of [TOKEN_REGION, TOKEN_NUR_STUDIO, TOKEN_PRUEFPFLICHT]) for (const [k, v] of Object.entries(gruppe)) assert.equal(m.basis[k], v, k);
  assert.equal(Object.keys(m.basis).length, Object.keys(TOKEN_REGION).length + Object.keys(TOKEN_NUR_STUDIO).length + Object.keys(TOKEN_PRUEFPFLICHT).length, 'das Modul trägt kein Token mehr als erwartet');
  assert.deepEqual(m.stil['studio-glas'].trimEnd().split('\n'), STIL_ZEILEN);
  assert.equal(m.schriften.length, 7);
});

test('[Erscheinungsbild Studio] solange die Werte in vivodepot-studio.html stehen, gleichen sie den eingefrorenen', () => {
  const region = B.regionLesen(STUDIO);
  if (region) {
    const wurzel = region.split('\n').find((z) => z.startsWith(':root {'));
    const gelesen = {};
    for (const x of wurzel.matchAll(/(--[a-z0-9-]+): ([^;]+);/g)) gelesen[x[1]] = x[2];
    assert.deepEqual(gelesen, { ...TOKEN_REGION, ...TOKEN_REGION_STIL }, 'Token der Region STUDIO-ERSCHEINUNG');
    const z = region.split('\n');
    const ab = z.findIndex((l) => l.startsWith('.logo-v1'));
    const regelZeilen = z.slice(ab, z.length - 1);
    for (const l of regelZeilen) if (!/^\/\*/.test(l)) assert.ok(STIL_ZEILEN.some((s) => flach(s) === flach(l)), 'Glas-Zeile fehlt im Modul: ' + l.slice(0, 80));
  }
  for (const [k, v] of Object.entries(TOKEN_NUR_STUDIO)) {
    const hits = [...STUDIO.matchAll(new RegExp('^\\s+' + k + ': ([^;]+);', 'gm'))];
    if (hits.length) assert.equal(flach(hits[hits.length - 1][1]), v, k + ' im Studio');
  }
  // K-S2 (19.12.2026): verglichen wird nur, solange die Regel selbst (Selektor und erste Angabe) noch im Studio steht.
  for (const zeile of STIL_ZEILEN.filter((s) => /^(#dlg-fertig|\.kachel:hover)/.test(s))) if (STUDIO.includes(zeile.slice(0, zeile.indexOf(';') + 1))) assert.ok(STUDIO.includes(zeile), 'Studio-Regel weicht ab: ' + zeile.slice(0, 80));
});

test('[Erscheinungsbild Studio · Rot-Beweis] ein geänderter Wert fällt auf, ein verdorbener verletzt die Regeln des Kerns', () => {
  const m = lesen(MODUL_DATEI);
  assert.notEqual(modulText({ ...m, basis: { ...m.basis, '--salbei-dunkel': '#4F6540' } }), fs.readFileSync(MODUL_DATEI, 'utf8'));
  assert.notEqual(m.basis['--salbei-dunkel'], '#4F6540');
  const verdorben = { ...m, basis: { ...m.basis, '--ink': '#ffffff' } };
  assert.equal(kernPruefen(verdorben).gueltig, false, 'weiß auf weiß verletzt die Kontrastregel');
});

/* Die Maße des PDFs (23.12.2026): fehlt dem Modul des Studios eine Angabe unter `pdf.masse`, nach der das Studio fragt, wird es nicht gebaut. */
test('[Erscheinungsbild·Studio·PDF-Maße] der Bau bricht ab und nennt die fehlende Angabe', () => {
  const F = require('../tools/lib/studio-fertigen.js');
  // Die Gestaltung des Produkts mit erfundenen Inhalten und leerem Feldkatalog: trägt in jedem Zuschnitt, gefragt sind hier nur die Maße.
  const modulLesen = () => ({ ...F.moduleLesen(STUDIO_INHALTE, path.join(REPO, 'tools')), feldkatalog: { modulTyp: 'studioFeldkatalog', zeilen: [] } });
  const bauen = (aend) => () => {
    const module = modulLesen();
    module.oberflaeche = module.oberflaeche.map((m) => { if (m.modulTyp !== 'erscheinungsbild-studio') return m; const k = JSON.parse(JSON.stringify(m)); if (aend) aend(k); return k; });
    return F.studioFertigen(STUDIO, { pflicht: true, module });
  };
  assert.doesNotThrow(bauen(), 'Gegenprobe: vollständig baut es');
  assert.ok(P._pdfMasseGefragt(STUDIO).length >= 19, 'Positivkontrolle');
  assert.throws(bauen((m) => { delete m.pdf.masse.leseblatt.rand; }), /nicht gebaut: pdf\.masse\.leseblatt\.rand$/);
  assert.throws(bauen((m) => { delete m.pdf.masse.studioblatt; }), /pdf\.masse\.studioblatt\.code\b/);
  assert.throws(bauen((m) => { delete m.pdf; }), /pdf\.masse\.leseblatt\.rand/);
  // Rot-Beweis: ein Studio, das nach einem neuen Maß fragt, baut mit dem heutigen Modul nicht.
  const neu = STUDIO.replace("M.luft('nachTitel')", "M.luft('neuesMass')");
  assert.notEqual(neu, STUDIO);
  assert.throws(() => F.studioFertigen(neu, { pflicht: true, module: modulLesen() }), /nicht gebaut: pdf\.masse\.leseblatt\.neuesMass$/);
});
