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
  assert.match(quelle, /'archive', '--format=tar', 'refs\/tags\/' \+ tag \+ '\^\{commit\}'\], \{ maxBuffer: [^}]*ohneGitUmgebung\(\)/);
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
    const ausDemTag = (d) => S.ausTagFertigen(q, 'v1.0.1', d);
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
  } finally { fs.rmSync(q, { recursive: true, force: true }); }
});

/* JEDE ANLAGE EINES ECHTEN STANDS (27.12.2026): Bei v1.0.1117 hielt der Spiegel an, weil der Kern und seine Prüfsummendatei mit der rohen
   Datei des Tags verglichen wurden; hinaus geht der Kern mit Bibliotheken und Listen. Die kleine Fixture oben trägt keine Plätze dafür und
   sah das nicht. Hier liegt der Stand dieses Repos in einem Git-Baum mit Tag. */
const { spawnSync } = require('node:child_process');
const os = require('node:os');
const crypto = require('node:crypto');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const { ERSATZ_WURZEL } = require('../tools/lib/vorlage-aufloesen.js');
function mitTag(tun) {
  const q = fs.mkdtempSync(path.join(os.tmpdir(), 'spiegel-stand-'));
  const git = (...a) => { const x = spawnSync('git', ['-C', q, '-c', 'user.name=probe', '-c', 'user.email=probe@example.org', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...a], { env: { ...ohneGitUmgebung(), GIT_COMMITTER_DATE: '2026-01-02T03:04:05Z' }, encoding: 'utf8' }); assert.equal(x.status, 0, x.stderr); return x.stdout; };
  const holen = (d) => fs.cpSync(path.join(REPO, d), path.join(q, d), { recursive: true });
  return (async () => {
    try {
      for (const d of [...R.ANHAENGE, 'bibliotheken', 'formats', 'tools', path.join('docs', 'template-generator'), 'code-listen', ERSATZ_WURZEL]) holen(d);   // ERSATZ_WURZEL: im öffentlichen Stand kommen Module der Lese-App von dort
      for (const f of JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'source-files.json'), 'utf8')).files) holen(f.path);
      fs.mkdirSync(path.join(q, R.NOTES_ORDNER), { recursive: true });
      fs.writeFileSync(path.join(q, 'CHANGELOG.md'), '# Changelog\n\n## [v1.0.900] – 2026-01-02\n\n- Etwas.\n');
      git('init', '-q'); git('add', '-A', '-f'); git('commit', '-q', '-m', 'Stand'); git('tag', '-a', 'v1.0.900', '-m', 'v1.0.900');
      await tun(q, git);
    } finally { fs.rmSync(q, { recursive: true, force: true }); }
  })();
}

test('[Spiegel·jede Anlage] ein Stand mit Bibliotheken und Listen geht hinaus; jede abweichende Anlage hält den Spiegel an; Nachtrag', async () => {
  await mitTag(async (q, git) => {
    // Rot-Beweis: Die rohe Datei des Tags ist nicht die Anlage. So verglich der Spiegel bis v1.0.1118 Kern und Prüfsumme.
    const roh = (d) => fs.readFileSync(path.join(q, d));
    for (const d of ['vivodepot.html', 'vivodepot.html.sha256']) assert.equal(roh(d).equals(R.anhangInhalt(q, d)), false, d + ': die Anlage ist gefertigt');
    const abzug = S.abzugDesTags(q, 'v1.0.900');
    try {
      const soll = (d) => S.anlageAusAbzug(abzug.ordner, d);
      const haelt = async (tagDatei, muster) => { const f = falscheAblage(); await assert.rejects(() => S.veroeffentlichen({ tag: 'v1.0.900', quelle: q, tagDatei, api: f.api }), muster); assert.deepEqual(f.aufrufe, [], 'nichts angefragt'); };
      await haelt((d) => (/^vivodepot\.html/.test(d) ? roh(d) : soll(d)), /^Error: vivodepot\.html ist nicht Byte für Byte/);
      for (const name of R.ANHAENGE) {
        assert.ok(soll(name).equals(R.anhangInhalt(q, name)), name + ': aus dem Tag dieselben Bytes');
        await haelt((d) => (d === name ? Buffer.concat([soll(d), Buffer.from(' ')]) : soll(d)), (e) => e.message.startsWith(name + ' ist nicht Byte für Byte'));
      }
    } finally { abzug.weg(); }
    // Der Tag-Lauf und danach der Nachtrag: dieselben Anlagen; nur der Nachtrag trägt das Datum des Tags.
    const summen = R.ANHAENGE.map((d) => crypto.createHash('sha256').update(R.anhangInhalt(q, d)).digest('hex') + '  ' + d).join('\n') + '\n';
    const lauf = async (nachtrag, summenLesen = async () => summen) => {
      const gesendet = []; const f = falscheAblage();
      const api = (m, p, o = {}) => { if (m === 'POST') gesendet.push(JSON.parse(o.body)); return f.api(m, p, o); };
      assert.equal((await S.releaseAusTag({ tag: 'v1.0.900', repo: q, nachtrag, api, log: () => {}, summenLesen })).dateien, 7);
      return gesendet[0];
    };
    const normal = await lauf(false);
    assert.equal(normal.released_at, undefined);
    fs.appendFileSync(path.join(q, 'vivodepot.html'), '\n<!-- nach dem Tag -->\n');
    await assert.rejects(() => lauf(false), /vivodepot\.html ist nicht Byte für Byte/, 'eine Änderung nach dem Tag hält an');
    const { released_at: datum, ...rest } = await lauf(true);   // liest nur das Tag, nicht den geänderten Ordner
    assert.equal(new Date(datum).toISOString(), '2026-01-02T03:04:05.000Z');
    assert.deepEqual(rest, normal);
    // Rot-Beweis: andere, unvollständige oder keine veröffentlichten Prüfsummen halten den Nachtrag an.
    await assert.rejects(() => lauf(true, async () => summen.replace(/^[0-9a-f]{64}/, '0'.repeat(64))), /vivodepot\.html weicht von der veröffentlichten Prüfsumme ab/);
    await assert.rejects(() => lauf(true, async () => summen.split('\n').slice(1).join('\n')), /vivodepot\.html steht nicht in den veröffentlichten Prüfsummen/);
    await assert.rejects(() => lauf(true, async () => ''), /steht nicht in den veröffentlichten Prüfsummen/);
    // Ein Tag, dessen Werkzeug die Lese-App anders fertigt als das hiesige: hochgeladen wird, was das Tag ergibt.
    const W = path.join(q, 'tools', 'opencode-release-vorbereiten.js');
    fs.appendFileSync(W, "\nconst hier = module.exports.anhangInhalt;\nmodule.exports.anhangInhalt = (o, n) => (n === 'vivodepot-lesen.html' ? Buffer.concat([hier(o, n), Buffer.from('<!-- damals -->')]) : hier(o, n));\n");
    git('add', '-A', '-f'); git('commit', '-q', '-m', 'älteres Werkzeug'); git('tag', '-a', 'v1.0.902', '-m', 'v1.0.902');
    fs.writeFileSync(path.join(q, 'CHANGELOG.md'), fs.readFileSync(path.join(q, 'CHANGELOG.md'), 'utf8').replace('v1.0.900', 'v1.0.902'));
    git('add', '-A', '-f'); git('commit', '-q', '-m', 'Changelog'); git('tag', '-f', '-a', 'v1.0.902', '-m', 'v1.0.902');
    const alt = S.abzugDesTags(q, 'v1.0.902');
    let damals;
    try { damals = R.ANHAENGE.map((d) => crypto.createHash('sha256').update(S.anlageAusAbzug(alt.ordner, d)).digest('hex') + '  ' + d).join('\n'); } finally { alt.weg(); }
    const hoch = new Map(); const f = falscheAblage();
    const api = (m, p, o = {}) => { if (m === 'PUT') hoch.set(p.split('/').pop(), fs.readFileSync(o.datei)); return f.api(m, p, o); };
    await S.releaseAusTag({ tag: 'v1.0.902', repo: q, nachtrag: true, api, log: () => {}, summenLesen: async () => damals });
    assert.match(hoch.get('vivodepot-lesen.html').toString('utf8'), /<!-- damals -->$/);
    assert.ok(hoch.get('SHA256SUMS').toString('utf8').startsWith(damals), 'die Prüfsummen daneben gelten den hochgeladenen Dateien');
    await assert.rejects(() => S.releaseAusTag({ tag: 'v1.0.901', repo: q, nachtrag: true, api: falscheAblage().api, log: () => {} }), /v1\.0\.901 lässt sich nicht lesen/);
  });
});

test('[Spiegel·Nachtrag] nur auf einem Fassungs-Tag, nur für ein Fassungs-Tag, nur signiert, nur dieses Tag; der Workflow prüft und reiht es für sich', async () => {
  const p = (o) => S.spiegelPlan({ ereignis: 'workflow_dispatch', refTyp: 'tag', refName: 'v1.0.1119', ...o });
  assert.deepEqual(p({ nachtrag: 'v1.0.1117' }).refspecs, ['refs/tags/v1.0.1117:refs/tags/v1.0.1117']);
  assert.match(p({ nachtrag: 'main' }).fehler, /kein Fassungs-Tag/);
  assert.match(p({ nachtrag: 'v1.0.1117', refTyp: 'branch', refName: 'main' }).fehler, /startet auf einem Fassungs-Tag/, 'auf main gäbe es keine Freigabe');
  // Rot-Beweis: Ein Tag aus der Zeit vor den Signaturen fällt im Plan und noch einmal vor dem Abzug; angefragt wird nichts.
  assert.match(p({ nachtrag: 'v1.0.856' }).fehler, /sind nicht signiert/);
  assert.equal(p({ nachtrag: 'v1.0.857' }).fehler, undefined);
  const f = falscheAblage();
  await assert.rejects(() => S.releaseAusTag({ tag: 'v1.0.856', repo: REPO, nachtrag: true, api: f.api, log: () => {} }), /sind nicht signiert/);
  assert.deepEqual(f.aufrufe, []);
  assert.deepEqual(p({ nachtrag: '' }).refspecs, ['refs/tags/v1.0.1119:refs/tags/v1.0.1119']);
  const wf = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'mirror-to-opencode.yml'), 'utf8');
  assert.ok(wf.indexOf('--pruefen "$VD_NACHTRAG"') > 0 && wf.indexOf('--pruefen "$VD_NACHTRAG"') < wf.indexOf('--release "$VD_NACHTRAG" --nachtrag'), 'die Signatur zuerst');
  assert.equal((wf.match(/\$\{\{ inputs\.nachtrag/g) || []).length, 2, 'die Eingabe steht in keinem Befehl, nur in der Umgebung und im Namen der Reihe');
});
