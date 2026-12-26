'use strict';
/* Studio-Sprache aus den Modulen ab Werk (19.12.2026: die gebackene Region STUDIO-TEXTSATZ ist aus dem Kern).
   vivodepot-studio.html trägt keine Region STUDIO-TEXTSATZ mehr. Beim Start liest das Studio seine Oberflächentexte aus den
   Modulen ab Werk (`await abWerkBereit()`, dann `abWerkModule('textsatz')`, nur Kennungen „studio:…“); bis der Ab-Werk-Weg im
   Kern steht, stellt tests/load-generator.js beides als Stub bereit. Gehalten wird:
     (a) keine Region STUDIO-TEXTSATZ im Studio, tools/build-studio-textsatz.js backt nichts;
     (b) studioTexteLaden wartet auf abWerkBereit und fragt abWerkModule('textsatz');
     (c) die Saat nimmt nur Kennungen „studio:“: der Textsatz der Haupt-App ab Werk ändert das Studio nicht;
     (d) ohne Modul: T() gibt die Kennung, das Markup bleibt, wie es ist, nichts wirft, boot() läuft;
     (e) scheitert die Prüfung der Module (abWerkBereit verwirft), startet das Studio trotzdem, mit dem Rückfall;
     (f) modulDateienFuer('studio') nennt genau die Studio-Textsatz-Dateien, keine der Haupt-App.
   Je Fall ein Rot-Beweis an einer absichtlich verschlechterten Fassung. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeGenerator, studioTextsatzModule } = require('./load-generator.js');
const S = require('../tools/build-studio-textsatz.js');

const REPO = path.join(__dirname, '..');
const STUDIO = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const HAUPT_APP = ['de', 'en'].map((s) => JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-' + s + '-modul.json'), 'utf8')));
const tabelle = (V) => JSON.parse(JSON.stringify(V.STUDIO_TEXTE));

/* ── (a) ───────────────────────────────────────────────────────────────── */
const hatRegion = (html) => html.includes('STUDIO-TEXTSATZ:BEGIN') || html.includes('STUDIO-TEXTSATZ:END');
test('[Studio·Sprache·Modul (a)] keine Region STUDIO-TEXTSATZ im Studio; das Werkzeug backt nichts', () => {
  assert.equal(hatRegion(STUDIO), false);
  assert.equal(typeof S.region, 'undefined');
  assert.equal(typeof S.regionErsetzen, 'undefined');
});
test('[Studio·Sprache·Modul (a) Rot-Beweis] eine Region im Studio wird gemeldet', () => {
  assert.equal(hatRegion(STUDIO + '\n/* STUDIO-TEXTSATZ:BEGIN */ /* STUDIO-TEXTSATZ:END */'), true);
});

/* ── (b) ───────────────────────────────────────────────────────────────── */
async function ladenMitProtokoll(html) {
  const g = ladeGenerator({ ...(html ? { html } : {}), textsatzModule: [] });   // ein Studio, in das der Bau keine Texte eingesetzt hat
  let bereit = false;
  const protokoll = [];
  const module = studioTextsatzModule();
  g.sandbox.abWerkBereit = async () => { bereit = true; protokoll.push('bereit'); };
  g.sandbox.abWerkModule = (typ) => { protokoll.push('module:' + typ); return Object.freeze(bereit ? module.filter((m) => m.modulTyp === typ) : []); };
  await g.V.studioTexteLaden();
  return { g, protokoll };
}
test('[Studio·Sprache·Modul (b)] die vom Bau eingesetzten Texte gelten ohne Warten', async () => {
  const g = ladeGenerator();
  let gewartet = 0;
  g.sandbox.abWerkBereit = async () => { gewartet++; };
  await g.V.studioTexteLaden();
  assert.equal(gewartet, 0);
  assert.deepEqual(Object.keys(g.V.STUDIO_TEXTE), studioTextsatzModule().map((m) => m.sprache));
});
test('[Studio·Sprache·Modul (b)] ohne eingesetzte Texte: studioTexteLaden: erst abWerkBereit, dann abWerkModule(\'textsatz\'), dann die Tabelle', async () => {
  const { g, protokoll } = await ladenMitProtokoll();
  assert.deepEqual(protokoll.slice(-2), ['bereit', 'module:textsatz']);
  assert.deepEqual(Object.keys(g.V.STUDIO_TEXTE), studioTextsatzModule().map((m) => m.sprache));
  assert.equal(g.V.T('studio:meldung.keinFeld'), studioTextsatzModule()[0].texte['studio:meldung.keinFeld']);
});
test('[Studio·Sprache·Modul (b) Rot-Beweis] ohne das Warten auf abWerkBereit meldet die Probe die Reihenfolge', async () => {
  const alt = "  if (!studioModule('textsatz').length && typeof abWerkBereit === 'function') await abWerkBereit();\n";
  assert.ok(STUDIO.includes(alt));
  const { g, protokoll } = await ladenMitProtokoll(STUDIO.replace(alt, ''));
  assert.ok(!protokoll.includes('bereit'));
  assert.deepEqual(tabelle(g.V), {});
});

/* ── (c) ───────────────────────────────────────────────────────────────── */
test('[Studio·Sprache·Modul (c)] der Textsatz der Haupt-App ab Werk ändert das Studio nicht', () => {
  const { V } = ladeGenerator();
  const nurStudio = tabelle(V);
  V.studioTexteSaeen([...HAUPT_APP, ...studioTextsatzModule()]);
  assert.deepEqual(tabelle(V), nurStudio);
  V.studioTexteSaeen(HAUPT_APP);
  assert.deepEqual(tabelle(V), {}, 'die Haupt-App allein gibt dem Studio keinen Text');
  // Ein Modul eines anderen Typs zählt nicht.
  V.studioTexteSaeen(studioTextsatzModule().map((m) => ({ ...m, modulTyp: 'erscheinungsbild' })));
  assert.deepEqual(tabelle(V), {});
});
test('[Studio·Sprache·Modul (c) Rot-Beweis] ohne die Grenze „studio:“ käme der Textsatz der Haupt-App ins Studio', () => {
  const alt = "if (/^studio:/.test(k) && typeof m.texte[k] === 'string'";
  assert.ok(STUDIO.includes(alt));
  const { V } = ladeGenerator({ html: STUDIO.replace(alt, "if (typeof m.texte[k] === 'string'") });
  V.studioTexteSaeen(HAUPT_APP);
  assert.notDeepEqual(tabelle(V), {});
});

/* ── (d) ───────────────────────────────────────────────────────────────── */
const VORHER = 'Text im Markup';
function attrappe(html) {
  const elemente = [...html.matchAll(/\s(data-t(?:-html|-ph|-aria)?)="(studio:[^"]+)"/g)].map((m) => {
    const attrs = { [m[1]]: m[2] };
    return { art: m[1], textContent: VORHER, innerHTML: VORHER, gesetzt: {}, getAttribute: (n) => attrs[n], setAttribute(n, v) { this.gesetzt[n] = v; } };
  });
  return { elemente, querySelector: () => null,
    querySelectorAll: (sel) => { const a = /^\[([a-z-]+)\]$/.exec(sel); return a ? elemente.filter((x) => x.art === a[1]) : []; } };
}
const unveraendert = (x) => x.textContent === VORHER && x.innerHTML === VORHER && Object.keys(x.gesetzt).length === 0;
test('[Studio·Sprache·Modul (d)] ohne Modul: T() gibt die Kennung, das Markup behält seinen Text, nichts wirft, boot() läuft', () => {
  const g = ladeGenerator({ textsatzModule: [] });
  assert.deepEqual(tabelle(g.V), {});
  assert.equal(g.V.T('studio:meldung.keinFeld'), 'studio:meldung.keinFeld');
  const dom = attrappe(STUDIO);
  assert.ok(dom.elemente.length > 500, 'das Markup trägt die Kennungen (' + dom.elemente.length + ')');
  assert.doesNotThrow(() => g.V.markupTexteSetzen(dom));
  assert.deepEqual(dom.elemente.filter((x) => !unveraendert(x)).map((x) => x.art + ' ' + x.getAttribute(x.art)), []);
  assert.doesNotThrow(() => vm.runInContext('boot()', g.sandbox));
});
test('[Studio·Sprache·Modul (d) Rot-Beweis] ohne den Rückfall überschreibt der Lader das Markup mit der Kennung', () => {
  const alt = '    if (/^studio:/.test(k) && t === k) return;\n';
  assert.ok(STUDIO.includes(alt));
  const g = ladeGenerator({ html: STUDIO.replace(alt, ''), textsatzModule: [] });
  const dom = attrappe(STUDIO);
  g.V.markupTexteSetzen(dom);
  assert.ok(dom.elemente.some((x) => !unveraendert(x)));
});

/* ── (e) ───────────────────────────────────────────────────────────────── */
async function startenBeiFehler(html) {
  const g = ladeGenerator({ html, textsatzModule: [] });
  g.sandbox.abWerkBereit = async () => { throw new Error('Manifest ungültig (Probe)'); };
  let gestartet = 0;
  g.sandbox.boot = () => { gestartet++; };
  await vm.runInContext('studioStarten()', g.sandbox);
  return gestartet;
}
test('[Studio·Sprache·Modul (e)] verwirft abWerkBereit, startet das Studio trotzdem (Rückfall, kein Wurf)', async () => {
  assert.ok(/document\.addEventListener\('DOMContentLoaded', studioStarten\);/.test(STUDIO), 'der Start geht über studioStarten');
  assert.equal(await startenBeiFehler(STUDIO), 1);
});
test('[Studio·Sprache·Modul (e) Rot-Beweis] ohne das Auffangen bricht der Start ab', async () => {
  const alt = 'return studioTexteLaden().catch(() => studioTexteSaeen([])).then(boot);';
  assert.ok(STUDIO.includes(alt));
  await assert.rejects(() => startenBeiFehler(STUDIO.replace(alt, 'return studioTexteLaden().then(boot);')));
});

/* ── (f) ───────────────────────────────────────────────────────────────── */
test('[Studio·Sprache·Modul (f)] modulDateienFuer(\'studio\') nennt genau die Studio-Textsatz-Dateien, keine der Haupt-App', () => {
  const { modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const namen = modulDateienFuer('studio').map((p) => path.basename(p)).sort();
  assert.deepEqual(namen, ['textsatz-de-studio-modul.json', 'textsatz-en-studio-modul.json']);
  for (const m of HAUPT_APP) assert.equal(S.istStudioTextsatz(m), false, 'Haupt-App ' + m.sprache);
});
test('[Studio·Sprache·Modul (f) Rot-Beweis] ein Textsatz der Haupt-App unter dem Namen eines Studio-Moduls wird nicht gelistet', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-sprache-'));
  try {
    fs.writeFileSync(path.join(dir, 'textsatz-fr-studio-modul.json'), JSON.stringify({ ...HAUPT_APP[0], sprache: 'fr' }));
    fs.writeFileSync(path.join(dir, 'textsatz-de-studio-modul.json'), JSON.stringify(studioTextsatzModule()[0]));
    assert.deepEqual(S.studioModulDateien(dir).map((p) => path.basename(p)), ['textsatz-de-studio-modul.json']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ── Schreibrichtung ───────────────────────────────────────────────────── */
test('[Studio·Sprache·Schreibrichtung] die Seite nimmt sie aus den Regeln des Sprachmoduls; ohne Angabe von links nach rechts', () => {
  const module = JSON.parse(JSON.stringify(studioTextsatzModule()));
  const [erste, zweite] = module.map((m) => m.sprache);
  module[1].regeln = { schreibrichtung: 'rtl' };
  const g = ladeGenerator({ textsatzModule: module });
  const gesetzt = {};
  g.document.documentElement.setAttribute = (n, w) => { gesetzt[n] = w; };
  const zeigen = (sprache) => { g.sandbox.LANG = sprache; g.sandbox.sprachAnwenden(); return [gesetzt.lang, gesetzt.dir]; };
  assert.deepEqual(zeigen(erste), [erste, 'ltr']);
  assert.deepEqual(zeigen(zweite), [zweite, 'rtl']);
  assert.deepEqual(zeigen(erste), [erste, 'ltr']);
});
