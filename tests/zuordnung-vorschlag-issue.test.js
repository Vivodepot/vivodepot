'use strict';
/* Vorschlagsweg über das Issue „Map this field“ (18.12.2026): tools/zuordnung-vorschlag-issue.js und der Workflow
   .github/workflows/zuordnung-vorschlag.yml. Gehalten wird:
   - ein gültiges Issue ergibt einen grünen Kommentar mit Marke, ein ungültiges einen roten mit jedem Grund (dieselbe Prüfung wie
     tools/zuordnung-vorschlag-pruefen.js, keine zweite);
   - ein Issue, dessen Zuordnung schon in bereiche/bezuege.json steht, wird als aufgenommen gemeldet, ein anderes nicht;
   - das Abholen nimmt ein angenommenes Issue über tools/beitrag-aufnehmen.js auf und überspringt ein schon aufgenommenes;
   - der Workflow läuft nur bei issues (opened, edited, labeled), ohne Push, Zeitplan und Geheimnis, liest den Text des
     Issues aus der Ereignisdatei, nie im Skript, und nimmt bei einer Änderung das Etikett „angenommen“ weg.
   Bestand und Quellen: die erfundene Fixture tests/fixtures/zuordnungen-pruefen/. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const I = require('../tools/zuordnung-vorschlag-issue.js');
const ZP = require('../tools/zuordnungen-pruefen.js');
const FV = require('../tools/lib/feldkatalog-voll.js');

const REPO = path.join(__dirname, '..');
const WEGWERF = [];
test.after(() => { for (const d of WEGWERF) fs.rmSync(d, { recursive: true, force: true }); });
const wegwerf = (praefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), praefix)); WEGWERF.push(d); return d; };
const CC0 = '- [X] By submitting, I dedicate this mapping to the public domain under CC0 1.0 Universal. I confirm that I hold the rights in it or am authorised to apply CC0 to it.';
function issueText({ kennung = 'identity.familyName', cc0 = true } = {}) {
  return ['### Field', '', kennung, '', '### Target standard and version', '', 'probe-xdf 1.0', '',
    '### Target element or code', '', 'F99000001', '', '### Kind of correspondence', '', 'close (skos:closeMatch)', '',
    '### Source of the mapping', '', 'Beide halten einen Namensteil der Person als Text fest (erfundenes Beispiel).', '',
    '### CC0 1.0', '', cc0 ? CC0 : CC0.replace('[X]', '[ ]'), '', '### Naming', '', '- [ ] (optional) I consent …', ''].join('\n');
}
function baum({ git = false } = {}) {
  const t = wegwerf('vorschlag-issue-');
  fs.mkdirSync(path.join(t, 'bereiche'));
  for (const d of ['bezuege.json', 'bezuege-quellen.json']) fs.copyFileSync(path.join(ZP.FIXTURE, d), path.join(t, 'bereiche', d));
  if (git) for (const a of [['init', '-q'], ['config', 'user.email', 'aufnahme@vivodepot.de'], ['config', 'user.name', 'Aufnahme']]) {
    const r = spawnSync('git', ['-C', t, ...a], { encoding: 'utf8', env: ohneGitUmgebung() });
    assert.equal(r.status, 0, r.stderr);
  }
  return t;
}

test('[Vorschlag·Issue] gültig: grüner Kommentar mit Marke und Feldseite; ungültig: roter Kommentar mit jedem Grund', () => {
  const t = baum();
  const gruen = I.issuePruefen(issueText(), { tag: '2026-12-18', baum: t });
  assert.equal(gruen.ok, true, JSON.stringify(gruen.befunde));
  const k = I.kommentar(gruen);
  assert.ok(k.startsWith(I.MARKE) && k.includes('Machine check passed') && k.includes('https://register.vivodepot.de/feld/identity.familyName'), k);
  // Rot-Beweis: unbekannte Kennung und fehlender CC0-Haken, beide Gründe stehen im Kommentar.
  const rot = I.issuePruefen(issueText({ kennung: 'gibt.es.nicht', cc0: false }), { tag: '2026-12-18', baum: t });
  assert.equal(rot.ok, false);
  const kr = I.kommentar(rot);
  assert.ok(kr.startsWith(I.MARKE) && kr.includes('Machine check found problems'), kr);
  assert.match(kr, /kennung-unbekannt: gibt\.es\.nicht/);
  assert.match(kr, /CC0-1\.0/);
});

/* Der Kommentar erscheint im Namen des Repos. Außerhalb von Codezeilen darf darum kein Zeichen aus einem fremden Issue stehen. */
test('[Vorschlag·Kommentar] Text aus dem Issue wirkt nicht: keine Erwähnung, kein Link, kein Bild, kein Markdown, kein Umbruch', () => {
  const boese = 'x @vivodepot/team [klick](https://boese.example) <img src=https://boese.example/a.png> #1 ``` `y` @erika\r\n\n# Titel\u2028- Punkt \u202e' + '--> <!--';
  const aussen = (k) => k.slice(I.MARKE.length).replace(/`[^`\n]*`/g, '');
  const pruefe = (k, was) => {
    assert.ok(k.startsWith(I.MARKE), was);
    assert.ok(/boese\.example/.test(k), 'Positivkontrolle, der fremde Text kommt vor: ' + was);
    const rest = aussen(k);
    assert.ok(!/[@<>#\[\]`\u202e\u2028\r]|boese|Titel|Punkt/.test(rest), was + ': außerhalb der Codezeilen steht ' + JSON.stringify(rest));
  };
  // je Befund, wie ihn die Prüfung meldet
  pruefe(I.kommentar({ ok: false, zeilen: [], befunde: [{ art: 'kennung-unbekannt', text: boese }] }), 'roter Kommentar');
  // je Teil der grünen Zeile
  const gut = { kennung: 'identity.givenName', datensatz: 'probe-xdf', ziel: 'F1', fassung: '1.0', grad: 'naeherung' };
  for (const teil of Object.keys(gut)) pruefe(I.kommentar({ ok: true, befunde: [], zeilen: [Object.assign({}, gut, { [teil]: boese })] }), 'grüner Kommentar, ' + teil);
  // durch die ganze Prüfung, vom Issue-Text bis zum Kommentar
  const t = baum();
  const r = I.issuePruefen(issueText({ kennung: boese.split('\r')[0] }), { tag: '2026-12-18', baum: t });
  assert.equal(r.ok, false);
  pruefe(I.kommentar(r), 'ganzer Weg');
  // Länge und Zahl sind begrenzt
  const lang = I.kommentar({ ok: false, zeilen: [], befunde: Array.from({ length: 500 }, () => ({ art: 'format', text: 'a'.repeat(5000) })) });
  assert.ok(lang.length < (I.FREMD_MAX + 20) * I.BEFUNDE_MAX + 300, 'Kommentar bleibt kurz: ' + lang.length);
  // Rot-Beweis: ohne Codezeile fällt derselbe Text auf.
  assert.throws(() => pruefe(I.MARKE + '\n- kennung-unbekannt: ' + boese, 'roh'), /außerhalb der Codezeilen/);
});

test('[Vorschlag·Issue] aufgenommen meldet nur Issues, deren Zuordnung schon in bezuege.json steht; Abholen nimmt auf und überspringt', () => {
  const t = baum({ git: true });
  const nachweis = wegwerf('vorschlag-nachweis-');
  const issue = { number: 7, body: issueText(), url: 'https://github.com/vivodepot/vivodepot/issues/7', createdAt: '2026-12-18T10:00:00Z', author: { login: 'erika-beispiel' } };
  assert.deepEqual(I.aufgenommen([issue], { baum: t }), [], 'vor der Aufnahme ist nichts aufgenommen');
  const e = I.abholen([issue], { nachweis, baum: t });
  assert.equal(e.length, 1);
  assert.equal(e[0].ok, true, e[0].ausgabe);
  assert.deepEqual(e[0].uebernommen.map((z) => [z.kennung, z.ziel]), [['identity.familyName', 'F99000001']], 'die übernommene Zeile steht zum Vergleich im Ergebnis');
  const zeilen = JSON.parse(fs.readFileSync(path.join(t, 'bereiche', 'bezuege.json'), 'utf8')).zeilen;
  assert.equal(zeilen[zeilen.length - 1].stufe, 'vorgeschlagen');
  assert.deepEqual(I.aufgenommen([issue], { baum: t }), [{ nummer: 7, kennung: 'identity.familyName' }]);
  assert.deepEqual(I.abholen([issue], { nachweis, baum: t }), [], 'ein schon aufgenommenes Issue wird nicht noch einmal aufgenommen');
  // Rot-Beweis: ein angenommenes Issue ohne CC0-Haken wird abgewiesen, die Tabelle bleibt.
  const vorher = fs.readFileSync(path.join(t, 'bereiche', 'bezuege.json'), 'utf8');
  const ohne = Object.assign({}, issue, { number: 8, url: issue.url.replace('/7', '/8'), body: issueText({ cc0: false }).replace('F99000001', 'F99000002') });
  const r = I.abholen([ohne], { nachweis, baum: t });
  assert.equal(r[0].ok, false);
  assert.equal(fs.readFileSync(path.join(t, 'bereiche', 'bezuege.json'), 'utf8'), vorher);
});

/* Zeilen zu Feldern aus dem Modul der Vorlagenfelder schreibt die Aufnahme nicht nach bereiche/bezuege.json, sondern in das Bezüge-Modul
   (tools/lib/feldkatalog-voll.js). Das Abholen und der Abgleich lesen darum beide Stellen. Katalog und Modul sind hier erfunden. */
test('[Vorschlag·Issue] Feld aus dem Modul der Vorlagenfelder: die übernommene Zeile steht zum Vergleich da, das Issue gilt als aufgenommen', () => {
  const t = baum({ git: true });
  const bestand = JSON.parse(fs.readFileSync(path.join(t, 'bereiche', 'bezuege.json'), 'utf8'));
  const kennungen = [...new Set((bestand.zeilen || []).map((z) => z.kennung.split('/')[0]).concat('identity.familyName'))];
  const schreibe = (rel, x) => { fs.mkdirSync(path.dirname(path.join(t, rel)), { recursive: true }); fs.writeFileSync(path.join(t, rel), JSON.stringify(x)); };
  schreibe(FV.KATALOG_REL, { felder: kennungen.map((kennung) => ({ kennung })) });
  schreibe(FV.MODUL_REL, { modulTyp: 'studioFeldkatalog', felder: [{ kennung: 'probe-vorlage.tpl_beispiel' }], nach: ['identity.familyName'] });
  const issue = { number: 9, body: issueText({ kennung: 'probe-vorlage.tpl_beispiel' }), url: 'https://github.com/vivodepot/vivodepot/issues/9', createdAt: '2026-12-18T10:00:00Z', author: { login: 'erika-beispiel' } };
  const nachweis = wegwerf('vorschlag-nachweis-');
  const e = I.abholen([issue], { nachweis, baum: t });
  assert.equal(e[0].ok, true, e[0].ausgabe);
  // Positivkontrolle: Die Zeile steht im Modul und nicht in der öffentlichen Tabelle. Wer nur diese liest, sieht nichts.
  const zeigt = (rel) => JSON.parse(fs.readFileSync(path.join(t, rel), 'utf8')).zeilen.some((z) => z.kennung === 'probe-vorlage.tpl_beispiel');
  assert.deepEqual([zeigt(FV.BEZUEGE_REL), zeigt(FV.BEZUEGE_MODUL_REL)], [false, true]);
  assert.deepEqual(e[0].uebernommen.map((z) => [z.kennung, z.ziel]), [['probe-vorlage.tpl_beispiel', 'F99000001']]);
  assert.deepEqual(I.aufgenommen([issue], { baum: t }), [{ nummer: 9, kennung: 'probe-vorlage.tpl_beispiel' }]);
  assert.deepEqual(I.abholen([issue], { nachweis, baum: t }), []);
});

test('[Vorschlag·Abholen] eine Aufnahme ohne übernommene Zeile endet rot', () => {
  const gut = { nummer: 1, ok: true, ausgabe: '', nachricht: 'n', uebernommen: [{ kennung: 'identity.familyName' }] };
  assert.equal(I.abholBericht([gut]).code, 0);
  assert.match(I.abholBericht([gut]).zeilen.join('\n'), /VOR DEM COMMIT MIT DEM ANGENOMMENEN VERGLEICHEN #1: .*identity\.familyName/);
  const leer = I.abholBericht([gut, Object.assign({}, gut, { nummer: 2, uebernommen: [] })]);
  assert.equal(leer.code, 1);
  assert.match(leer.zeilen.join('\n'), /ROT #2/);
  assert.equal(I.abholBericht([Object.assign({}, gut, { ok: false, uebernommen: [] })]).code, 1);
});

test('[Vorschlag·Workflow] ein Lauf je Issue-Ereignis, kein Push, kein Zeitplan, kein Geheimnis, Text aus der Ereignisdatei, Annahme an den Text gebunden', () => {
  const w = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'zuordnung-vorschlag.yml'), 'utf8');
  assert.match(w, /^on:\n {2}issues:\n {4}types: \[opened, edited, labeled\]\n\npermissions:\n {2}contents: read\n\n/m);
  assert.ok(!/schedule|workflow_run|secrets\./.test(w), 'kein Zeitplan, keine Kette, kein Geheimnis');
  assert.ok(!/github\.event\.issue\.(body|title)/.test(w), 'Text und Titel des Issues stehen in keinem Ausdruck');
  assert.match(w, /jq -r '\.issue\.body \/\/ ""' "\$GITHUB_EVENT_PATH" > "\$RUNNER_TEMP\/issue\.md"/);
  const teil = (name) => { const i = w.indexOf('- name: ' + name); assert.ok(i > 0, 'Schritt ' + name); return w.slice(i, (w.indexOf('- name: ', i + 8) + 1 || w.length + 1) - 1); };
  assert.ok(!teil('Vorschlag prüfen').includes('GH_TOKEN'), 'der Schritt, der den fremden Text liest, hat kein Token');
  // Die Annahme gilt dem angenommenen Text: Eine Änderung nimmt das Etikett weg, vor der Prüfung. Rot ohne den Schritt.
  const weg = teil('Etikett „angenommen“ nach einer Änderung entfernen');
  assert.match(weg, /if: github\.event\.action == 'edited'/);
  assert.match(weg, /gh issue edit "\$NUMMER" -R "\$GITHUB_REPOSITORY" --remove-label angenommen/);
  assert.ok(w.indexOf('--remove-label angenommen') < w.indexOf('--issue "$RUNNER_TEMP'), 'erst das Etikett, dann die Prüfung');
  // Ein geschlossenes Issue wird nicht mehr geprüft, sonst ersetzte --edit-last den Schlusskommentar.
  assert.match(w, /if: .*github\.event\.issue\.state == 'open'.*'field-mapping'\)/);
  // „angenommen“ startet keine Prüfung, sonst bräche es den Lauf einer Änderung ab. Geschlossen wird erst nach der Prüfung.
  assert.match(w, /\n {2}pruefen:\n(?: {4}#.*\n)* {4}if: .* && contains\(fromJSON\('\["opened:","edited:","labeled:field-mapping"\]'\), format\('\{0\}:\{1\}', github\.event\.action, github\.event\.label\.name\)\)\n/);
  assert.match(w, /\n {2}schliessen:\n(?: {4}#.*\n)* {4}needs: pruefen\n {4}if: .*!cancelled\(\) && contains\(fromJSON\('\["success","skipped"\]'\), needs\.pruefen\.result\)\n/);
  // Mit shell: bash gilt pipefail: Ein Absturz des Werkzeugs vor der Pipe wird rot.
  assert.equal((w.match(/^ {8}shell: bash$/gm) || []).length, (w.match(/^ {8}run: \|$/gm) || []).length);
  // Schreibrecht nur je Job, oben nur Lesen; das Token bleibt nicht im ausgecheckten Baum liegen.
  assert.equal((w.match(/^ {4}permissions:\n {6}contents: read\n {6}issues: write\n/gm) || []).length, 2, 'beide Jobs nennen ihre Rechte');
  assert.equal((w.match(/: write$/gm) || []).length, 2, 'kein weiteres Schreibrecht');
  assert.equal((w.match(/persist-credentials: false/g) || []).length, (w.match(/actions\/checkout@/g) || []).length);
  // Kein GitHub-Ausdruck in einem Skript: ${{ … }} steht nur in env: und in der Gruppe der Nebenläufigkeit.
  for (const z of w.split('\n').filter((l) => l.includes('${{'))) assert.match(z, /^( {10}(GH_TOKEN|NUMMER): | {6}group: zuordnung-vorschlag-)\$\{\{ [a-z._]+ \}\}$/, z);
  assert.match(w, /node tools\/zuordnung-vorschlag-issue\.js --issue /);
  assert.match(w, /node tools\/zuordnung-vorschlag-issue\.js --aufgenommen /);
  // Formular und Leser: jede Überschrift, die das Werkzeug liest, steht als label im Formular.
  const f = fs.readFileSync(path.join(REPO, '.github', 'ISSUE_TEMPLATE', 'map-field.yml'), 'utf8');
  for (const l of ['Field', 'Target standard and version', 'Target element or code', 'Kind of correspondence', 'Source of the mapping', 'CC0 1.0']) {
    assert.match(f, new RegExp('^ {6}label: ' + l.replace(/\./g, '\\.') + '$', 'm'), 'Formular ohne Feld ' + l);
  }
  assert.match(f, /labels: \[.*"field-mapping".*\]/);
});
