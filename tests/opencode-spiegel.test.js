'use strict';
/* opencode-spiegel.test.js — der Spiegel trägt das signierte Tag unverändert und legt das Release an (02.10.2026)
   ────────────────────────────────────────────────────────────────────────────
   Beim Release v1.0.857 kam das Tag flach auf openCoDE an; Tag, Release und Pakete wurden danach von Hand nachgeschoben.
   tools/opencode-spiegel.js und der Workflow holen die Tags annotiert, schieben nur das auslösende Tag, prüfen vorher
   Annotation und Signatur und legen danach das Release an, mit Zurücklesen.
   ROT-BEWEISE: ein leichtgewichtiges Tag fällt; ein unsigniertes Tag ab v1.0.857 fällt; ein Tag-Lauf schiebt nie mehr als
   sein Tag; ein abweichend zurückgelesenes Paket bricht ab; ein abgelaufenes Token bricht ab; der Workflow schiebt nicht
   mehr pauschal alle v*-Tags. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../tools/opencode-spiegel.js');
const R = require('../tools/opencode-release-vorbereiten.js');
// Die Dateien „des Tags“ in den Proben: die Fixture selbst (der Spiegel vergleicht jede Anlage Byte für Byte mit dem Tag).
const AUS_DEM_TAG = (d) => fs.readFileSync(path.join(R.FIXTURE, d));

const REPO = path.join(__dirname, '..');

test('[Spiegel] ein Tag-Lauf schiebt genau sein Tag, ein main-Lauf nur main', () => {
  assert.deepEqual(S.spiegelPlan({ refTyp: 'tag', refName: 'v1.0.857', ereignis: 'push' }).refspecs, ['refs/tags/v1.0.857:refs/tags/v1.0.857']);
  assert.deepEqual(S.spiegelPlan({ refTyp: 'branch', refName: 'main', ereignis: 'push' }).refspecs, ['refs/remotes/origin/main:refs/heads/main']);
  assert.deepEqual(S.spiegelPlan({ refTyp: 'branch', refName: 'x', ereignis: 'workflow_dispatch' }).refspecs, ['refs/remotes/origin/main:refs/heads/main']);
  assert.match(S.spiegelPlan({ refTyp: 'tag', refName: 'quelle-v1.0.857', ereignis: 'push' }).fehler, /kein Fassungs-Tag/);
});

test('[Spiegel·Rot-Beweis] leichtgewichtig fällt; unsigniert ab v1.0.857 fällt; ältere Tags brauchen keine Signatur', () => {
  const annotiert = { art: () => 'tag', signaturGut: () => true };
  assert.equal(S.tagPruefen('v1.0.857', annotiert).ok, true);
  assert.match(S.tagPruefen('v1.0.857', { art: () => 'commit', signaturGut: () => true }).grund, /leichtgewichtig/);
  assert.match(S.tagPruefen('v1.0.858', { art: () => 'tag', signaturGut: () => false }).grund, /keine gute Signatur/);
  assert.equal(S.tagPruefen('v1.0.843', { art: () => 'tag', signaturGut: () => false }).ok, true);
  assert.equal(S.ERSTE_SIGNIERTE, 857);
});

test('[Spiegel·Rot-Beweis] Token: unter 14 Tagen Warnung, abgelaufen Abbruch, ohne Ablauf still', () => {
  const heute = new Date(Date.UTC(2026, 9, 2));
  assert.deepEqual(S.tokenFrist('2026-10-15', heute), { tage: 13, warnen: true, abgelaufen: false });
  assert.deepEqual(S.tokenFrist('2026-10-30', heute), { tage: 28, warnen: false, abgelaufen: false });
  assert.equal(S.tokenFrist('2026-10-02', heute).abgelaufen, true);
  assert.deepEqual(S.tokenFrist(null, heute), { tage: null, warnen: false, abgelaufen: false });
});

test('[Spiegel·Rot-Beweis] ein persönliches Token fällt, ein ungemessenes auch; ein Projekt-Token geht', () => {
  assert.equal(S.tokenArt({ bot: true, username: 'project_10391_bot' }).ok, true);
  assert.match(S.tokenArt({ bot: false, username: 'jemand' }).grund, /gehört einer Person/);
  assert.match(S.tokenArt({ username: 'x' }).grund, /ungemessen/);
  assert.match(S.tokenArt(null).grund, /ungemessen/);
});

function falscheAblage({ releaseBesteht = false, verfaelschen = null } = {}) {
  const pakete = new Map();
  let release = null;
  const aufrufe = [];
  const api = async (methode, pfad, { body, datei, binaer } = {}) => {
    aufrufe.push(methode + ' ' + pfad);
    if (pfad.startsWith('/releases/')) {
      if (releaseBesteht || release) return { status: 200, text: JSON.stringify(release || { assets: { links: new Array(7).fill({}) } }) };
      return { status: 404, text: '' };
    }
    if (methode === 'POST' && pfad === '/releases') { release = JSON.parse(body); return { status: 201, text: '' }; }
    const name = pfad.split('/').pop();
    if (methode === 'PUT') { pakete.set(name, fs.readFileSync(datei)); return { status: 201, text: '' }; }
    if (methode === 'GET' && binaer) {
      if (releaseBesteht && !pakete.has(name)) pakete.set(name, fs.readFileSync(path.join(R.FIXTURE, name === 'SHA256SUMS' ? 'vivodepot.html' : name)));
      const b = pakete.get(name);
      return { status: b ? 200 : 404, buffer: name === verfaelschen ? Buffer.from('anders') : b };
    }
    return { status: 400, text: '' };
  };
  return { api, aufrufe };
}

test('[Spiegel] Release anlegen: sieben Pakete, ein Release, alles zurückgelesen', async () => {
  const { api, aufrufe } = falscheAblage();
  const r = await S.veroeffentlichen({ tag: 'v1.0.1', quelle: R.FIXTURE, tagDatei: AUS_DEM_TAG, api });
  assert.equal(r.dateien, 7);
  assert.equal(aufrufe.filter((a) => a.startsWith('PUT ')).length, 7);
  assert.equal(aufrufe.filter((a) => a === 'POST /releases').length, 1);
});

test('[Spiegel·Rot-Beweis] ein abweichend zurückgelesenes Paket bricht ab; ein bestehendes Release wird nicht neu beladen', async () => {
  await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.1', quelle: R.FIXTURE, tagDatei: AUS_DEM_TAG, api: falscheAblage({ verfaelschen: 'vivodepot-lesen.html' }).api }),
    /vivodepot-lesen\.html auf openCoDE weicht ab/);
  const { api, aufrufe } = falscheAblage({ releaseBesteht: true, verfaelschen: 'SHA256SUMS' });
  await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.1', quelle: R.FIXTURE, tagDatei: AUS_DEM_TAG, api }), /SHA256SUMS auf openCoDE weicht ab/);
  assert.equal(aufrufe.filter((a) => a.startsWith('PUT ') || a.startsWith('POST ')).length, 0, 'nichts hochgeladen');
});

test('[Spiegel·Wächter] der Workflow holt die Tags annotiert, prüft vor dem Schieben und schiebt nur nach Plan', () => {
  const wf = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'mirror-to-opencode.yml'), 'utf8');
  const holen = wf.indexOf("git fetch --force --no-tags origin '+refs/tags/*:refs/tags/*'");
  const pruefen = wf.indexOf('node tools/opencode-spiegel.js --pruefen');
  const schieben = wf.indexOf('node tools/opencode-spiegel.js --plan');
  const release = wf.indexOf('node tools/opencode-spiegel.js --release');
  assert.ok(holen > 0 && holen < pruefen && pruefen < schieben && schieben < release, 'Reihenfolge holen → prüfen → schieben → Release');
  assert.ok(!wf.includes("'refs/tags/v*:refs/tags/v*'"), 'kein pauschales Schieben aller Tags');
  assert.ok(!/--force[^\n]*gitlab|push[^\n]*--force/.test(wf), 'kein Überschreiben auf openCoDE');
  assert.match(wf, /vivodepot\.de\/\.well-known\/vivodepot-allowed-signers/);
  assert.match(wf, /environment: \$\{\{ github\.ref_type == 'tag' && 'opencode-spiegel-release' \|\| 'opencode-spiegel' \}\}/, 'Job im Environment, Tags mit eigener Freigabe');
  assert.match(wf, /^permissions:\n  contents: read$/m);
  assert.match(wf, /persist-credentials: false/);
});

/* BYTE FÜR BYTE DAS TAG (22.12.2026): Die Anhänge des Spiegels sind die am signierten Tag auf Pro-Texte geprüften Dateien. Weicht eine
   Anlage der Quelle vom Tag ab, oder fehlt der Vergleich, wird nichts hochgeladen. Die Pro-Prüfung läuft hier nicht erneut ('am-tag'),
   der Spiegel sagt das in einer Zeile. */
test('[Spiegel·am Tag] Anlage weicht vom signierten Tag ab → nichts hochgeladen; ohne Vergleich kein Release; Hinweis „am Tag geprüft“', async () => {
  const hoch = [];
  const api = async (methode, pfad) => { hoch.push(methode + ' ' + pfad); return { status: 404, text: '' }; };
  const anders = (d) => d === 'vivodepot-lesen.html' ? Buffer.concat([fs.readFileSync(path.join(R.FIXTURE, d)), Buffer.from(' ')]) : AUS_DEM_TAG(d);
  await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.1', quelle: R.FIXTURE, tagDatei: anders, api }), /vivodepot-lesen\.html ist nicht Byte für Byte die Datei des signierten Tags/);
  await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.1', quelle: R.FIXTURE, tagDatei: () => null, api }), /nicht Byte für Byte/);
  await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.1', quelle: R.FIXTURE, api }), /tagDatei fehlt/);
  assert.deepEqual(hoch, [], 'nichts angefragt, nichts hochgeladen');
  const r = R.releaseVorbereiten({ quelle: R.FIXTURE, fassung: 'v1.0.1', proPruefung: 'am-tag' });
  assert.deepEqual(r.fehler, []);
  assert.match(r.hinweise.join('\n'), /Pro-Texte am signierten Tag geprüft/);
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'opencode-spiegel.js'), 'utf8');
  assert.match(quelle, /proPruefung: 'am-tag'/);
  assert.match(quelle, /tagDatei = \(d\) => \{ const x = spawnSync\('git', \['-C', quelle, 'show', 'refs\/tags\/' \+ tag \+ '\^\{commit\}:' \+ d\]/);
  assert.match(quelle, /'\^\{commit\}:' \+ d\], \{ maxBuffer: [^}]*ohneGitUmgebung\(\)/);
});

/* EIN GEFERTIGTES STÜCK (22.12.2026): Der Aussteller liegt im Tag ohne Texte und Gestaltung; hochgeladen wird die gefertigte Datei. Verglichen
   wird sie mit einer zweiten Fertigung aus einem Abzug des Tags. Gemessen an einem kleinen Git-Baum mit einem Tag. */
test('[Spiegel·am Tag·gefertigt] der Aussteller wird aus dem Tag erneut gefertigt und Byte für Byte verglichen; Rot-Beweise', async () => {
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
  const ISSUER = R.GEFERTIGT.find((n) => n === 'vivodepot-vc-issuer.html');
  const REZEPT = path.join('tools', 'lib', 'issuer-rezept-oeffentlich.json');
  const q = fs.mkdtempSync(path.join(os.tmpdir(), 'spiegel-gefertigt-'));
  const git = (...a) => { const x = spawnSync('git', ['-C', q, '-c', 'user.name=probe', '-c', 'user.email=probe@example.org', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...a], { env: ohneGitUmgebung() }); assert.equal(x.status, 0, String(x.stderr)); };
  try {
    fs.cpSync(R.FIXTURE, q, { recursive: true });
    const rezept = JSON.parse(fs.readFileSync(path.join(REPO, REZEPT), 'utf8'));
    const module = rezept.textsaetze.concat([rezept.erscheinungsbild, rezept.marke, rezept.schriften, rezept.sprachRahmen, rezept.commonPasswords, rezept.letterLookalikes]).map((d) => path.join('tools', d));
    const icons = require('../tools/lib/app-angaben.js').APP_ANGABEN_DATEIEN.map((d) => path.join('tools', d));
    const schema = path.join('docs', 'template-generator', 'submission-schema.json');
    const quellen = ['tools/source-files.json', ...JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'source-files.json'), 'utf8')).files.map((f) => f.path)];
    for (const d of [ISSUER, REZEPT, schema, ...quellen, ...icons, ...module]) { fs.mkdirSync(path.dirname(path.join(q, d)), { recursive: true }); fs.copyFileSync(path.join(REPO, d), path.join(q, d)); }
    git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'Stand'); git('tag', 'v1.0.1');
    const ausDemTag = (d) => (R.GEFERTIGT.includes(d) ? S.ausTagFertigen(q, 'v1.0.1', d) : fs.readFileSync(path.join(R.FIXTURE, d)));
    const roh = fs.readFileSync(path.join(q, ISSUER));
    assert.equal(ausDemTag(ISSUER).equals(roh), false, 'die Anlage ist die gefertigte, nicht die leere Datei');
    const { api, aufrufe } = falscheAblage();
    assert.equal((await S.veroeffentlichen({ tag: 'v1.0.1', quelle: q, tagDatei: ausDemTag, api })).dateien, 7);
    assert.equal(aufrufe.filter((a) => a.startsWith('PUT ')).length, 7);
    const haelt = async (tagDatei, muster) => { const f = falscheAblage(); await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.1', quelle: q, tagDatei, api: f.api }), muster); assert.deepEqual(f.aufrufe, [], 'nichts angefragt'); };
    // Rot: die leere Datei des Tags statt der Fertigung; ein Tag, das es nicht gibt; ein Modul, das nach dem Tag geändert wurde.
    await haelt((d) => (d === ISSUER ? roh : ausDemTag(d)), /vivodepot-vc-issuer\.html ist nicht Byte für Byte/);
    assert.equal(S.ausTagFertigen(q, 'v1.0.2', ISSUER), null);
    const m = path.join(q, module[0]); const j = JSON.parse(fs.readFileSync(m, 'utf8')); const k = Object.keys(j.texte)[0]; j.texte[k] += ' anders'; fs.writeFileSync(m, JSON.stringify(j));
    await haelt(ausDemTag, /vivodepot-vc-issuer\.html ist nicht Byte für Byte/);
    assert.match(fs.readFileSync(path.join(REPO, 'tools', 'opencode-spiegel.js'), 'utf8'), /R\.GEFERTIGT\.includes\(d\) \? ausTagFertigen\(quelle, tag, d\) : tagDatei\(d\)/);
  } finally { fs.rmSync(q, { recursive: true, force: true }); }
});
