'use strict';
/* ═════════════════════════════════════════════════════════════════
   Pflichtdateien des öffentlichen Repos (tools/lib/pflichtdateien-oeffentliches-repo.js) — dass sie DA sind.

   Die Liste diente bis zum 01.10.2026 nur der Einordnung im Zuschnitt; ob jede Pflichtdatei wirklich im Bestand steht und
   hinausgeht, prüfte nichts. Mit `.gitlab-ci.yml` (openCoDE-Badges: ohne die Datei läuft dort keine Pipeline) kam die
   Probe dazu:
     1 · jede Pflichtdatei steht im Wurzelverzeichnis (von LICENSE/LICENSE.md genügt eine),
     2 · jede geht beim Zuschnitt hinaus — das hält die Probe der Positivliste, die mit der Liste drinnen bleibt,
     3 · `.gitlab-ci.yml` prüft publiccode.yml mit DERSELBEN Parser-Fassung wie der GitHub-Workflow und fährt die Tests.
   Rot-Beweise: ein Bestand ohne `.gitlab-ci.yml`, ohne beide Lizenz-Schreibweisen, und eine abweichende Parser-Fassung.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { KONVENTION_PFLICHT, EINE_VON, pflichtdateienFehlend } = require('../tools/lib/pflichtdateien-oeffentliches-repo.js');

const REPO = path.join(__dirname, '..');
const wurzel = () => fs.readdirSync(REPO, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);

const parserFassung = (text) => {
  const m = /publiccode-parser-go\/v5\/publiccode-parser@(v[\d.]+)/.exec(text);
  return m ? m[1] : null;
};

test('[Pflichtdateien] jede steht im Wurzelverzeichnis', () => {
  assert.ok(KONVENTION_PFLICHT.includes('.gitlab-ci.yml'), 'Vorbedingung: die CI-Datei ist Pflicht');
  assert.deepEqual(pflichtdateienFehlend(wurzel()), []);
});

test('[Pflichtdateien·.gitlab-ci.yml] dieselbe Parser-Fassung wie auf GitHub, und die Tests laufen', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  const github = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'publiccode-pruefen.yml'), 'utf8');
  assert.ok(parserFassung(github), 'Vorbedingung: der GitHub-Workflow nennt eine Fassung');
  assert.equal(parserFassung(gitlab), parserFassung(github));
  assert.match(gitlab, /publiccode-parser (?:-no-network )?publiccode\.yml/);
  assert.match(gitlab, /^\s*- npm ci$/m);
  assert.match(gitlab, /^\s*- node tools\/test-teil\.js$/m);
});

/* openCoDE-Pipeline gleich der GitHub-Suite (16.10.2026, Befund OPENCODE-PIPELINE-ROT): der GitLab-Job `tests` fuhr nur
   npm ci && npm test und war in jeder Pipeline rot — ohne Chromium, ohne pdftotext/xmllint, im flachen Klon. Er trägt jetzt jede
   Vorbereitung des GitHub-Jobs schicht1-unit. Die Netzprüfung des Parsers darf nur auf openCoDE fehlen (dort löst die eigene
   Adresse intern auf); auf GitHub läuft sie mit Netz. */
const VORBEREITUNG = (text) => ({
  chromium: /npx playwright install --with-deps chromium/.test(text),
  poppler: /apt-get install[^\n]*poppler-utils/.test(text),
  xmllint: /apt-get install[^\n]*libxml2-utils/.test(text),
  historie: /fetch-depth: 0|GIT_DEPTH: "0"/.test(text),
});
const OHNE_NETZ = /publiccode-parser -no-network/;
test('[Pflichtdateien·.gitlab-ci.yml·Gleich GitHub] der Job tests trägt jede Vorbereitung von schicht1-unit; ohne Netz prüft nur openCoDE', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  const e2e = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'e2e.yml'), 'utf8');
  const github = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'publiccode-pruefen.yml'), 'utf8');
  const s1 = e2e.slice(e2e.indexOf('schicht1-unit:'), e2e.indexOf('e2e-reisen:'));
  assert.deepEqual(VORBEREITUNG(s1), { chromium: true, poppler: true, xmllint: true, historie: true }, 'Vorbedingung: schicht1-unit trägt alle vier');
  assert.deepEqual(VORBEREITUNG(gitlab), VORBEREITUNG(s1));
  assert.equal(OHNE_NETZ.test(github), false, 'auf GitHub prüft der Parser mit Netz');
});
test('[Pflichtdateien·.gitlab-ci.yml·Gleich GitHub·Rot-Beweis] fehlt eine Vorbereitung oder prüft GitHub ohne Netz, fällt es auf', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.equal(VORBEREITUNG(gitlab.replace(/.*npx playwright install.*\n/, '')).chromium, false);
  assert.equal(VORBEREITUNG(gitlab.replace('poppler-utils', '')).poppler, false);
  assert.equal(VORBEREITUNG(gitlab.replace('GIT_DEPTH: "0"', '')).historie, false);
  assert.equal(OHNE_NETZ.test('    - publiccode-parser -no-network publiccode.yml'), true);
});

/* lsof im Abbild (04.12.2026): Das Abbild node:24 des Jobs tests bringt ps mit, aber kein lsof. tools/verwaiste-test-prozesse-pruefen.js
   liest das Arbeitsverzeichnis eines Prozesses über lsof; ohne lsof war die Probe darüber auf openCoDE in jedem Lauf rot. Der
   GitHub-Runner (ubuntu) hat lsof schon, darum steht es nicht in VORBEREITUNG. Kein Überspringen in der Probe: der Job installiert es. */
const MIT_LSOF = (text) => /apt-get install[^\n]*\blsof\b/.test(text);
test('[Pflichtdateien·.gitlab-ci.yml·lsof·Rot-Beweis] der Job tests installiert lsof; ohne die Angabe fällt es auf', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.equal(MIT_LSOF(gitlab), true, 'der Job tests installiert lsof');
  assert.equal(MIT_LSOF(gitlab.replace(/ lsof\b/, '')), false, 'Rot-Beweis: ohne lsof in der apt-get-Zeile');
});

const DEVGUARD = (text) => ({
  komponente: /component: \$CI_SERVER_FQDN\/l3montree\/devguard-ci-components\/software-composition-analysis@v\d+\.\d+\.\d+\b/.test(text),
  asset: /devguard_asset_name: "\$DEVGUARD_ASSET_NAME"/.test(text),
  token: /devguard_token: "\$DEVGUARD_TOKEN"/.test(text),
  api: /devguard_api_url: "\$DEVGUARD_API_URL"/.test(text),
});

test('[Pflichtdateien·.gitlab-ci.yml] DevGuard scannt mit fester Komponenten-Fassung, alle Zugangswerte kommen aus den Variablen des Auto-Setups', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.deepEqual(DEVGUARD(gitlab), { komponente: true, asset: true, token: true, api: true });
  assert.equal(/devguard_(?:token|asset_name|api_url): "(?!\$)/.test(gitlab), false, 'kein eingetragener Wert');
});

test('[Pflichtdateien·Rot-Beweis] eine wandernde Fassung oder ein eingetragener Wert fällt auf', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.equal(DEVGUARD(gitlab.replace(/software-composition-analysis@v[\d.]+/, 'software-composition-analysis@main')).komponente, false);
  assert.equal(DEVGUARD(gitlab.replaceAll('"$DEVGUARD_TOKEN"', '"geheim"')).token, false);
  assert.equal(DEVGUARD(gitlab.replaceAll('"$DEVGUARD_ASSET_NAME"', '"@opencode/projects/x/assets/y"')).asset, false);
});

test('[Pflichtdateien·Rot-Beweis] fehlt die CI-Datei oder jede Lizenz-Schreibweise, wird es gemeldet', () => {
  const ohneCi = wurzel().filter((f) => f !== '.gitlab-ci.yml');
  assert.deepEqual(pflichtdateienFehlend(ohneCi), ['.gitlab-ci.yml']);
  const ohneLizenz = wurzel().filter((f) => !EINE_VON[0].includes(f));
  assert.deepEqual(pflichtdateienFehlend(ohneLizenz), ['LICENSE | LICENSE.md']);
  assert.deepEqual(pflichtdateienFehlend(wurzel().filter((f) => f !== 'LICENSE.md')), [], 'eine Schreibweise genügt');
});

test('[Pflichtdateien·Rot-Beweis] eine abweichende Parser-Fassung fällt auf', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  const geaendert = gitlab.replace(/publiccode-parser@v[\d.]+/, 'publiccode-parser@v0.0.1');
  assert.notEqual(parserFassung(geaendert), parserFassung(fs.readFileSync(path.join(REPO, '.github', 'workflows', 'publiccode-pruefen.yml'), 'utf8')));
});

/* Die Suite in Teilen (19.11.2026, Befund OPENCODE-PIPELINE-ROT, Rückfall): jede Pipeline auf openCoDE endete an der Zeitgrenze
   des geteilten Runners (job_execution_timeout nach 3601 s); die volle Suite braucht schon auf GitHub über eine Stunde. Der Job
   `tests` fährt sie in TEILE Teilen (tools/test-teil.js), jeder Teil mit eigener Frist unter der Stunde, und nur auf dem
   Standard-Branch: die Tag-Pipeline am selben Commit fährt die Suite nicht ein zweites Mal. */
const { TEILE } = require('../tools/test-teil.js');
function testsJob(text) {
  const job = text.slice(text.search(/^tests:$/m));
  const parallel = /^\s+parallel: (\d+)$/m.exec(job);
  const frist = /^\s+timeout: (\d+) minutes$/m.exec(job);
  const regeln = (job.match(/^\s+- if: .*$/gm) || []).map((z) => z.trim());
  return {
    teile: parallel ? Number(parallel[1]) : null,
    frist: frist ? Number(frist[1]) : null,
    nurMain: regeln.length === 1 && regeln[0] === '- if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH',
    geteilt: /^\s+- node tools\/test-teil\.js$/m.test(job) && !/^\s+- npm test$/m.test(job),
  };
}
test('[Pflichtdateien·.gitlab-ci.yml·Teile] die Suite läuft in Teilen mit Frist unter der Stunde, nur auf dem Standard-Branch', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.deepEqual(testsJob(gitlab), { teile: TEILE, frist: testsJob(gitlab).frist, nurMain: true, geteilt: true });
  assert.ok(TEILE >= 8, 'mindestens acht Teile (gemessen 19.11.2026: bei acht rund 32 Minuten Prozesszeit im längsten Teil)');
  assert.ok(testsJob(gitlab).frist > 0 && testsJob(gitlab).frist < 60, 'eine eigene Frist je Teil unter der Stunde des Runners');
});

test('[Pflichtdateien·.gitlab-ci.yml·Teile·Rot-Beweis] der Job bis 19.11.2026 (ungeteilt, ohne Frist, auch auf Tags) fällt', () => {
  const alt = ['tests:', '  stage: pruefen', '  image: node:24', '  variables:', '    GIT_DEPTH: "0"', '  script:', '    - npm ci', '    - npm test', ''].join('\n');
  assert.deepEqual(testsJob(alt), { teile: null, frist: null, nurMain: false, geteilt: false });
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.equal(testsJob(gitlab.replace('$CI_DEFAULT_BRANCH\n  variables:', '$CI_DEFAULT_BRANCH\n    - if: $CI_COMMIT_TAG =~ /^v/\n  variables:')).nurMain, false, 'eine Tag-Regel am Job fällt');
});

/* Die eigene SBOM für DevGuard (08.12.2026): openCoDE zeigte als SBOM nur den Wurzelknoten „source“ des Scans, weil im Quellbaum
   nur Lockfiles mit Entwicklungsabhängigkeiten liegen. Die eingebetteten Bibliotheken nennt allein vivodepot.sbom.cdx.json; die
   Komponente sbom-upload lädt sie hoch. Die Probe hält: die Einbindung steht da, mit derselben Fassung wie der Scan, unter einem
   eigenen Artifact-Namen, mit den Zugangswerten aus den Variablen des Auto-Setups, und die Datei führt dieses Repository (im
   öffentlichen Repo heißt das: sie liegt im Zuschnitt; dass der Zuschnitt sie hinausgibt, prüft eine eigene Probe im Kanon). */
const { execFileSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');

function sbomUpload(text) {
  const fassung = (name) => { const m = new RegExp('devguard-ci-components/' + name + '@(v\\d+\\.\\d+\\.\\d+)\\b').exec(text); return m ? m[1] : null; };
  const start = text.search(/component: \$CI_SERVER_FQDN\/l3montree\/devguard-ci-components\/sbom-upload@/);
  const block = start < 0 ? '' : text.slice(start).split(/\n(?=\s*- component:|\S)/)[0];
  const wert = (k) => { const m = new RegExp('^\\s+' + k + ': (.+)$', 'm').exec(block); return m ? m[1].trim().replace(/^"(.*)"$/, '$1') : null; };
  return {
    fassung: fassung('sbom-upload'),
    fassungScan: fassung('software-composition-analysis'),
    datei: wert('sbom_file'),
    artifact: wert('devguard_artifact_name'),
    zugang: [wert('devguard_asset_name'), wert('devguard_token'), wert('devguard_api_url')],
  };
}

test('[Pflichtdateien·.gitlab-ci.yml·SBOM] die eigene SBOM wird hochgeladen: gleiche Fassung wie der Scan, eigenes Artifact, Datei im Repository', () => {
  const s = sbomUpload(fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8'));
  assert.ok(s.fassung, 'sbom-upload ist eingebunden, mit fester Fassung');
  assert.equal(s.fassung, s.fassungScan, 'dieselbe Fassung wie software-composition-analysis');
  assert.equal(s.datei, 'vivodepot.sbom.cdx.json');
  assert.ok(s.artifact && s.artifact !== 'source', 'eigener Artifact-Name neben dem des Scans');
  assert.deepEqual(s.zugang, ['$DEVGUARD_ASSET_NAME', '$DEVGUARD_TOKEN', '$DEVGUARD_API_URL']);
  execFileSync('git', ['-C', REPO, 'ls-files', '--error-unmatch', '--', s.datei], { env: ohneGitUmgebung(), stdio: 'pipe' });
  assert.equal(JSON.parse(fs.readFileSync(path.join(REPO, s.datei), 'utf8')).bomFormat, 'CycloneDX');
});

test('[Pflichtdateien·.gitlab-ci.yml·SBOM·Rot-Beweis] ohne Einbindung, mit anderer Fassung, Artifact „source“ oder eingetragenem Wert fällt es auf', () => {
  const gitlab = fs.readFileSync(path.join(REPO, '.gitlab-ci.yml'), 'utf8');
  assert.equal(sbomUpload(gitlab.replace(/sbom-upload@/, 'sbom-hochladen@')).fassung, null);
  const andere = sbomUpload(gitlab.replace(/sbom-upload@v[\d.]+/, 'sbom-upload@v0.0.1'));
  assert.notEqual(andere.fassung, andere.fassungScan);
  assert.equal(sbomUpload(gitlab.replace('"pkg:generic/vivodepot"', 'source')).artifact, 'source');
  assert.notDeepEqual(sbomUpload(gitlab.replace(/(sbom-upload@[\s\S]*?devguard_token: )"\$DEVGUARD_TOKEN"/, '$1"geheim"')).zugang,
    ['$DEVGUARD_ASSET_NAME', '$DEVGUARD_TOKEN', '$DEVGUARD_API_URL']);
  assert.equal(sbomUpload(gitlab.replace('sbom_file: vivodepot.sbom.cdx.json', 'sbom_file: sbom.json')).datei, 'sbom.json');
});
