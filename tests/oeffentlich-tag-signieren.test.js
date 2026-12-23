'use strict';
/* ═════════════════════════════════════════════════════════════════
   Release-Commit und Release-Tag des öffentlichen Stands sind signiert (30.09.2026, umgebaut 01.10.2026)
   ─────────────────────────────────────────────────────────────────
   tools/oeffentlich-tag-signieren.js verlangt einen signierten Release-Commit (`git verify-commit`), legt `v1.0.<Fassung>`
   mit `git tag -s` an und lässt nur einen Tag stehen, der eine Signatur trägt und `git tag -v` besteht — beides gegen die
   eigene git-Konfiguration der aufrufenden Person, nicht gegen eine Schlüsseldatei im Repo.
   DIE PROBE BENUTZT NIE EINEN ECHTEN SCHLÜSSEL: Wegwerf-SSH-Schlüssel entstehen im Temp, die globale und die
   System-Konfiguration von git sind abgeschaltet (HOME und GIT_CONFIG_GLOBAL im Temp, GIT_CONFIG_NOSYSTEM). Die Liste
   vertrauter Schlüssel steht in der Temp-Globalkonfiguration, außerhalb des Klons — wie bei der Schlüsselhalterin.
   ROT-BEWEIS: ein unsignierter Commit, ein Klon ohne eingerichtete Prüfung, ein vorhandener Tag und ein fremder Schlüssel
   enden rot, und es bleibt kein neuer Tag stehen. Der Klon trägt dabei nie eine Schlüsseldatei.
   BELEG DES ÖFFENTLICHEN LAUFS (05.10.2026): jeder Commit der Wegwerf-Umgebung bekommt einen grünen Beleg für seinen Baum,
   damit die Rot-Beweise oben aus ihrem eigenen Grund fallen. Eigene Proben: fehlender, fremder, roter Beleg und die
   Grundliste bekannter roter Proben.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { signieren, tagInhaltSigniert } = require('../tools/oeffentlich-tag-signieren.js');
const lauf = require('../tools/oeffentlicher-lauf-beleg.js');
const { ANHAENGE, FIXTURE } = require('../tools/opencode-release-vorbereiten.js');

const PRINZIPAL = 'probe@example.invalid';

function wegwerfUmgebung() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tag-signieren-'));
  const home = path.join(tmp, 'home'); fs.mkdirSync(home);
  const globalCfg = path.join(tmp, 'gitconfig-global'); fs.writeFileSync(globalCfg, '');
  const env = { PATH: process.env.PATH, HOME: home, GIT_CONFIG_GLOBAL: globalCfg, GIT_CONFIG_NOSYSTEM: '1' };
  const klon = path.join(tmp, 'klon'); fs.mkdirSync(klon);
  const g = (...a) => execFileSync('git', ['-C', klon, ...a], { env, encoding: 'utf8', stdio: 'pipe' });
  const global = (...a) => execFileSync('git', ['config', '--global', ...a], { env, encoding: 'utf8', stdio: 'pipe' });
  g('init', '-q'); g('config', 'user.name', 'Probe'); g('config', 'user.email', PRINZIPAL);
  const schluessel = (name) => {
    const p = path.join(tmp, name);
    execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', name, '-f', p], { env, stdio: 'pipe' });
    const fp = execFileSync('ssh-keygen', ['-lf', p + '.pub'], { env, encoding: 'utf8' }).split(' ')[1];
    return { privat: p, oeffentlich: fs.readFileSync(p + '.pub', 'utf8').trim(), fp };
  };
  // Die Liste vertrauter Schlüssel liegt AUSSERHALB des Klons und wird in der (Temp-)Globalkonfiguration genannt.
  const vertrauen = (pub) => {
    const datei = path.join(home, 'allowed_signers');
    fs.writeFileSync(datei, PRINZIPAL + ' ' + pub + '\n');
    global('gpg.ssh.allowedSignersFile', datei);
  };
  const signierenEinrichten = (k) => { g('config', 'gpg.format', 'ssh'); g('config', 'user.signingkey', k.privat); };
  // SECURITY.md des Stands nennt in 2.1 den Fingerabdruck des Release-Schlüssels (das Werkzeug verlangt es seit 03.10.2026).
  // Der Stand trägt, was der Spiegel für die Release-Seite braucht: die Anlagen und je Fassung einen CHANGELOG-Abschnitt.
  for (const d of ANHAENGE) fs.copyFileSync(path.join(FIXTURE, d), path.join(klon, d));
  fs.writeFileSync(path.join(klon, 'CHANGELOG.md'), '# Changelog\n\n' + [905, 901, 900, 899].map((n) => '## [v1.0.' + n + ']\n\n- Probe\n').join('\n'));
  const commit = (signiert, fpInSecurity) => {
    fs.appendFileSync(path.join(klon, 'datei.txt'), 'x\n');
    fs.writeFileSync(path.join(klon, 'SECURITY.md'), '### 2.1 Repository\nFingerabdruck ' + (fpInSecurity || 'SHA256:' + 'A'.repeat(43)) + '\n### 2.2 Weiter\n');
    g('add', '.');
    g('commit', '-q', ...(signiert ? ['-S'] : []), '-m', 'Stand');
    belegFuerHead({ unit: { exit: 0, rot: [] }, e2e: { exit: 0, rot: [] } });
  };
  const belegFuerHead = (teile) => {
    const baum = g('rev-parse', 'HEAD^{tree}').trim();
    lauf.belegSchreiben(klon, { baum, commit: g('rev-parse', 'HEAD').trim(), datum: '2026-10-05', ...teile });
    return baum;
  };
  // Die zwei Register (Auslieferungen, öffentliche Stände) liegen außerhalb des Klons; der jüngste öffentliche Stand ist v1.0.857.
  const auslieferungen = path.join(tmp, 'auslieferungen.md');
  fs.writeFileSync(auslieferungen, '| Stand | … |\n' + [857, 899, 900, 901, 905].map((n) => '| v' + n + ' | x |').join('\n') + '\n');
  const staende = path.join(tmp, 'staende.json');
  fs.writeFileSync(staende, JSON.stringify({ staende: [{ fassung: 'v1.0.843' }, { fassung: 'v1.0.857' }] }));
  // --baum-soll (05.11.2026): der Baum, den der eigene Runner grün gemessen hat; hier der Baum von HEAD, damit die Proben oben
  // aus ihrem eigenen Grund fallen. Ein Getter: er wird beim Ausbreiten in den Aufruf gelesen, nach dem jüngsten Commit.
  // Erfundenes Pro-Modul (tests/fixtures/pro-merkmale): die Prüfung der Anhänge auf Pro-Texte läuft in jedem Zuschnitt.
  const proModule = require('../tools/lib/pro-merkmale.js').sprachmodule(path.join(__dirname, 'fixtures', 'pro-merkmale'));
  const register = { auslieferungen, staende, proModule, get baumSoll() { try { return g('rev-parse', 'HEAD^{tree}').trim(); } catch { return undefined; } } };
  const aufraeumen = () => fs.rmSync(tmp, { recursive: true, force: true });
  return { env, klon, g, schluessel, vertrauen, signierenEinrichten, commit, aufraeumen, register, belegFuerHead, tmp };
}
const leise = () => {};
const tags = (u) => u.g('tag', '-l').split('\n').filter(Boolean);
const keineSchluesseldateiImKlon = (u) => assert.equal(fs.existsSync(path.join(u.klon, '.github', 'allowed_signers')), false);

test('[Tag-Signatur] signierter Commit, signierter Tag, beides grün gegen die eigene git-Konfiguration', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('wegwerf');
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich); u.commit(true, k.fp);
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 0);
    assert.ok(tagInhaltSigniert(u.g('cat-file', 'tag', 'v1.0.900')), 'der Tag trägt eine Signatur');
    u.g('tag', '-v', 'v1.0.900');
    u.g('verify-commit', 'HEAD');
    keineSchluesseldateiImKlon(u);
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur·Rot-Beweis] unsignierter Commit, keine eingerichtete Prüfung, vorhandener Tag, fremder Schlüssel: rot, kein neuer Tag', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('wegwerf');
    const fremd = u.schluessel('fremd');
    // 1 · der Release-Commit ist nicht signiert
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich); u.commit(false);
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.901', schreiben: leise, env: u.env }), 1);
    assert.deepEqual(tags(u), [], 'nach dem Fehlschlag steht kein Tag');
    // 2 · signiert, aber in der eigenen Konfiguration ist keine Prüfliste eingerichtet
    u.commit(true);
    execFileSync('git', ['config', '--global', '--unset', 'gpg.ssh.allowedSignersFile'], { env: u.env, stdio: 'pipe' });
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.902', schreiben: leise, env: u.env }), 1);
    assert.deepEqual(tags(u), []);
    // 3 · ein schon vorhandener, nur annotierter Tag wird nicht überschrieben
    u.vertrauen(k.oeffentlich);
    u.g('tag', '-a', 'v1.0.903', '-m', 'unsigniert');
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.903', schreiben: leise, env: u.env }), 1);
    // 4 · die eigene Prüfliste nennt einen anderen Schlüssel: verify-commit ist rot, es entsteht kein Tag
    u.vertrauen(fremd.oeffentlich);
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.904', schreiben: leise, env: u.env }), 1);
    assert.deepEqual(tags(u), ['v1.0.903'], 'nur der vorher angelegte unsignierte Tag steht, kein neuer');
    keineSchluesseldateiImKlon(u);
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur·Rot-Beweis] ein Schlüssel, dessen Fingerabdruck nicht in SECURITY.md 2.1 steht: rot, der Tag wird wieder gelöscht', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('neu');
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich); u.commit(true);   // SECURITY nennt einen anderen Fingerabdruck
    let text = '';
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.901', schreiben: (t) => { text += t; }, env: u.env }), 1);
    assert.match(text, /gilt laut SECURITY\.md 2\.1/);
    assert.deepEqual(tags(u), [], 'kein Tag bleibt stehen');
  } finally { u.aufraeumen(); }
  assert.equal(stehtInSecurity21IstRein(), true);
});
function stehtInSecurity21IstRein() {
  const { stehtInSecurity21, fingerabdruckAusTagV } = require('../tools/oeffentlich-tag-signieren.js');
  const fp = 'SHA256:' + 'B'.repeat(43);
  return fingerabdruckAusTagV('Good "git" signature for x with ECDSA key ' + fp) === fp
    && stehtInSecurity21('### 2.1\n' + fp + '\n### 2.2', fp) && !stehtInSecurity21('### 2.1\n### 2.2\n' + fp, fp) && !stehtInSecurity21('', null);
}

test('[Tag-Signatur·Zeitraum·Rot-Beweis] nach dem Schlüsselwechsel: neues Tag mit dem abgelösten Schlüssel fällt, alte Tags bleiben gültig', () => {
  const { tagSchluesselPruefen } = require('../tools/oeffentlich-tag-signieren.js');
  const alt = 'SHA256:' + 'A'.repeat(43);
  const neu = 'SHA256:' + 'N'.repeat(43);
  const sec = '### 2.1 Repository\nRelease-Schlüssel:\n- `' + alt + '` (ED25519), bis v1.0.900\n- `' + neu + '` (ECDSA), gilt ab v1.0.901\n### 2.2 x';
  assert.deepEqual(tagSchluesselPruefen(sec, 'v1.0.905', neu), { ok: true });
  assert.match(tagSchluesselPruefen(sec, 'v1.0.905', alt).grund, /für v1\.0\.905 gilt laut SECURITY\.md 2\.1 SHA256:N/, 'abgelöster Schlüssel für ein neues Tag: rot');
  assert.deepEqual(tagSchluesselPruefen(sec, 'v1.0.857', alt), { ok: true }, 'ein altes Tag bleibt mit dem alten Schlüssel gültig');
  assert.match(tagSchluesselPruefen(sec, 'v1.0.857', neu).grund, /gilt laut SECURITY\.md 2\.1 SHA256:A/);
  const ueberlapp = sec.replace('gilt ab v1.0.901', 'gilt ab v1.0.890');
  assert.match(tagSchluesselPruefen(ueberlapp, 'v1.0.895', neu).grund, /nicht genau ein Schlüssel \(2\)/, 'Überlappung: rot');
  assert.match(tagSchluesselPruefen('### 2.1\n### 2.2', 'v1.0.900', neu).grund, /nicht genau ein Schlüssel \(0\)/);
  assert.match(tagSchluesselPruefen(sec, 'v1.0.905', null).grund, /nicht lesbar/);
  assert.deepEqual(tagSchluesselPruefen('### 2.1\nFingerabdruck `' + alt + '` (ED25519)\n### 2.2', 'v1.0.999', alt), { ok: true }, 'ohne Bereich gilt ein einzelner Schlüssel für alle');
});

test('[Tag-Signatur·Zeitraum·Rot-Beweis] am echten Git: ein Tag v1.0.905 mit dem Schlüssel „bis v1.0.900“ wird angelegt, geprüft und wieder gelöscht', () => {
  const u = wegwerfUmgebung();
  try {
    const alt = u.schluessel('alt');
    const neu = u.schluessel('neu');
    u.signierenEinrichten(alt); u.vertrauen(alt.oeffentlich);
    u.commit(true, alt.fp + '` (ED25519), bis v1.0.900\n- `' + neu.fp + '` (ECDSA), gilt ab v1.0.901');
    let text = '';
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.905', schreiben: (t) => { text += t; }, env: u.env }), 1);
    assert.match(text, /für v1\.0\.905 gilt laut SECURITY\.md 2\.1/);
    assert.deepEqual(tags(u), [], 'kein Tag bleibt stehen');
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.899', schreiben: leise, env: u.env }), 0, 'für v1.0.899 gilt der alte Schlüssel');
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur·Fassung·Rot-Beweis] alter Schlüssel mit erfundener alter Fassung, nie ausgelieferte Fassung, fehlende Register: rot, kein Tag', () => {
  const { fassungPruefen } = require('../tools/oeffentlich-tag-signieren.js');
  const doku = '| v856 | x |\n| v900 | x |\n';
  const st = JSON.stringify({ staende: [{ fassung: 'v1.0.857' }] });
  assert.match(fassungPruefen('v1.0.856', { standDoku: doku, oeffentlicheStaende: st }).grund, /nicht neuer als der jüngste öffentliche Stand v1\.0\.857/);
  assert.match(fassungPruefen('v1.0.950', { standDoku: doku, oeffentlicheStaende: st }).grund, /nie ausgeliefert/);
  assert.deepEqual(fassungPruefen('v1.0.900', { standDoku: doku, oeffentlicheStaende: st }), { ok: true });
  assert.match(fassungPruefen('v1.0.900', { standDoku: doku, oeffentlicheStaende: '{' }).grund, /nicht lesbar/);
  const u = wegwerfUmgebung();
  try {
    const alt = u.schluessel('alt');
    u.signierenEinrichten(alt); u.vertrauen(alt.oeffentlich);
    u.commit(true, alt.fp + '` (ED25519), bis v1.0.900');
    let text = '';
    fs.appendFileSync(u.register.auslieferungen, '| v856 | x |\n');
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.856', schreiben: (t) => { text += t; }, env: u.env }), 1, 'alter Schlüssel, erfundene alte Fassung');
    assert.match(text, /nicht neuer/);
    assert.equal(signieren({ klon: u.klon, tag: 'v1.0.899', schreiben: leise, env: u.env }), 1, 'ohne Register kein Tag');
    assert.deepEqual(tags(u), []);
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur] mit falschem Tag-Namen und ohne Klon endet der Lauf rot, bevor git etwas anlegt', () => {
  const u = wegwerfUmgebung();
  try {
    u.commit(false);
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'release-1', schreiben: leise, env: u.env }), 1);
    assert.equal(signieren({ klon: path.join(u.klon, 'gibt-es-nicht'), tag: 'v1.0.905', schreiben: leise, env: u.env }), 1);
    assert.deepEqual(tags(u), []);
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur·Grenze] das Werkzeug nennt weder einen Schlüsselpfad noch eine Schlüsseldatei im Repo', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'oeffentlich-tag-signieren.js'), 'utf8');
  const code = quelle.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((z) => !/^\s*\/\//.test(z)).join('\n');
  assert.equal(/allowed_signers|allowedSignersFile=|user\.signingkey|\.ssh\//.test(code), false);
  // Gegenprobe: die alte Fassung (Prüfung gegen .github/allowed_signers) fiele hier auf.
  assert.equal(/allowed_signers/.test("const erlaubt = path.join(klon, '.github', 'allowed_signers');"), true);
});

test('[Tag-Signatur·Öffentlicher Lauf·Rot-Beweis] ohne Beleg, mit rotem Beleg, mit Beleg eines anderen Baums: rot, kein Tag', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('release');
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich);
    u.commit(true, k.fp);
    const baum = u.g('rev-parse', 'HEAD^{tree}').trim();
    fs.rmSync(lauf.belegPfad(u.klon, baum));
    let text = '';
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: (t) => { text += t; }, env: u.env }), 1);
    assert.match(text, /kein Beleg des öffentlichen Laufs/);
    u.belegFuerHead({ unit: { exit: 1, rot: ['[X] eine Probe'] }, e2e: { exit: 0, rot: [] } });
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 1, 'roter Beleg');
    u.belegFuerHead({ unit: { exit: 0, rot: [] }, e2e: { exit: 1, rot: [] } });
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 1, 'Abbruch ohne Namen');
    fs.writeFileSync(lauf.belegPfad(u.klon, baum), JSON.stringify({ baum: 'f'.repeat(40), unit: { exit: 0, rot: [] }, e2e: { exit: 0, rot: [] } }));
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 1, 'Beleg eines anderen Baums');
    assert.deepEqual(tags(u), [], 'kein Tag bleibt stehen');
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur·Release-Text·Rot-Beweis] ohne CHANGELOG-Abschnitt und ohne Notes, oder ohne Anlage: rot, kein Tag (v1.0.956)', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('release');
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich);
    // So stand v1.0.956: Abschnitt angelegt, aber leer — der Spiegel brach erst nach dem Push ab.
    fs.writeFileSync(path.join(u.klon, 'CHANGELOG.md'), '# Changelog\n\n## [v1.0.900]\n\n## [v1.0.899]\n\n- Probe\n');
    u.commit(true, k.fp);
    let text = '';
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: (t) => { text += t; }, env: u.env }), 1);
    assert.match(text, /kein CHANGELOG-Abschnitt für v1\.0\.900/);
    assert.deepEqual(tags(u), [], 'kein Tag bleibt stehen');
    // Abschnitt da, aber eine Anlage fehlt im Stand: ebenso rot.
    fs.writeFileSync(path.join(u.klon, 'CHANGELOG.md'), '# Changelog\n\n## [v1.0.900]\n\n- Probe\n');
    u.g('rm', '-q', 'vivodepot-vc-issuer.html');
    u.commit(true, k.fp);
    text = '';
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: (t) => { text += t; }, env: u.env }), 1);
    assert.match(text, /Anlage fehlt in der Quelle: vivodepot-vc-issuer\.html/);
    assert.deepEqual(tags(u), []);
    // Gegenprobe: mit Anlage und Abschnitt grün.
    fs.copyFileSync(path.join(FIXTURE, 'vivodepot-vc-issuer.html'), path.join(u.klon, 'vivodepot-vc-issuer.html'));
    u.commit(true, k.fp);
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 0);
  } finally { u.aufraeumen(); }
});

test('[Tag-Signatur·Öffentlicher Lauf·Grundliste] bekannte rote Proben halten nicht an, eine neue schon', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('release');
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich);
    u.commit(true, k.fp);
    const grundliste = path.join(u.tmp, 'grundliste.json');
    fs.writeFileSync(grundliste, JSON.stringify(['tests/e2e/a.spec.js › bekannt']));
    u.belegFuerHead({ unit: { exit: 0, rot: [] }, e2e: { exit: 1, rot: ['tests/e2e/a.spec.js › bekannt', 'tests/e2e/b.spec.js › neu'] } });
    let text = '';
    assert.equal(signieren({ ...u.register, grundliste, klon: u.klon, tag: 'v1.0.900', schreiben: (t) => { text += t; }, env: u.env }), 1);
    assert.match(text, /neue rote Probe.*b\.spec\.js › neu/);
    u.belegFuerHead({ unit: { exit: 0, rot: [] }, e2e: { exit: 1, rot: ['tests/e2e/a.spec.js › bekannt'] } });
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 1, 'ohne Grundliste gilt nur grün');
    assert.equal(signieren({ ...u.register, grundliste, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 0, 'nur Bekanntes rot');
  } finally { u.aufraeumen(); }
});

test('[Öffentlicher Lauf·Auswertung] rote Namen aus node --test und aus dem Playwright-Bericht', () => {
  const ausgabe = 'ℹ pass 3\n✖ failing tests:\n\ntest at tests/a.test.js:1:1\n✖ [A] fällt (1.5ms)\n  Error: x\n\ntest at tests/b.test.js:1:1\n✖ tests/b.test.js (60.1ms)\n';
  assert.deepEqual(lauf.roteUnitProben(ausgabe), ['[A] fällt', 'tests/b.test.js']);
  assert.deepEqual(lauf.roteUnitProben('ℹ pass 3\n'), []);
  const bericht = { suites: [{ file: 'altkern.spec.js', specs: [{ title: 'baut nach', ok: false }, { title: 'grün', ok: true }],
    suites: [{ specs: [{ title: 'innen', ok: false }] }] }] };
  assert.deepEqual(lauf.roteReisen(bericht), ['altkern.spec.js › baut nach', 'altkern.spec.js › innen']);
  assert.deepEqual(lauf.roteReisen(null), []);
});

/* KLASSE KANDIDATEN-KLON (17.10.2026): zweimal (v929, v930) war der öffentliche Lauf rot, ohne dass ein Test lief — einmal
   „Klon nicht sauber“ (node_modules ohne Ausschluss), einmal Exit 1 ohne rote Probe (npm test ohne vererbten Suite-Platz),
   und die Ausgabe dazu fiel weg. Geprüft an einem echten Klon, npm und Playwright eingesetzt. */
const { ohneGitUmgebung: ohneGit } = require('../tools/lib/ohne-git-umgebung.js');
/* Ein Klon mit dem Nötigsten, das der Lauf vor dem Start liest: Workflow-Job e2e-reisen mit seiner Installationszeile,
   playwright.config.js und eine Spec (Standard: alles chromium, wie die CI es installiert). */
function kandidatenKlon({ installiert = 'chromium', spec = "test('x', async ({ page }) => {});\n" } = {}) {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-lauf-klon-'));
  const env = { ...ohneGit(), GIT_AUTHOR_NAME: 'Probe', GIT_AUTHOR_EMAIL: PRINZIPAL, GIT_COMMITTER_NAME: 'Probe', GIT_COMMITTER_EMAIL: PRINZIPAL };
  const g = (...a) => execFileSync('git', ['-C', k, ...a], { env, encoding: 'utf8' }).trim();
  fs.mkdirSync(path.join(k, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(k, '.github', 'workflows', 'e2e.yml'), 'jobs:\n  e2e-reisen:\n    runs-on: ubuntu-latest\n    steps:\n'
    + '      - run: npx playwright install --with-deps ' + installiert + '\n      - run: npm run test:e2e\n');
  fs.writeFileSync(path.join(k, 'playwright.config.js'), "module.exports = { testDir: 'tests/e2e', projects: [{ name: 'chromium', use: { browserName: 'chromium' } }] };\n");
  fs.mkdirSync(path.join(k, 'tests', 'e2e'), { recursive: true });
  fs.writeFileSync(path.join(k, 'tests', 'e2e', 'x.spec.js'), spec);
  g('init', '-q'); fs.writeFileSync(path.join(k, 'a'), 'a'); g('add', '-A'); g('commit', '-q', '-m', 'a');
  fs.mkdirSync(path.join(k, 'node_modules', 'x'), { recursive: true }); fs.writeFileSync(path.join(k, 'node_modules', 'x', 'i.js'), '');
  return { k, baum: g('rev-parse', 'HEAD^{tree}'), status: () => g('status', '--porcelain'), weg: () => fs.rmSync(k, { recursive: true, force: true }) };
}
const stub = (unit, e2e = { status: 0, stdout: '', stderr: '' }) => (bin) => (bin === 'npm' ? unit : e2e);

test('[Öffentlicher Lauf·Klon] die Ausschlüsse schreibt das Werkzeug selbst; ein Klon mit node_modules läuft durch', () => {
  const l = kandidatenKlon();
  try {
    assert.match(l.status(), /node_modules/, 'Rot-Beweis: ohne Ausschluss ist der Klon nicht sauber');
    const aus = [];
    const rc = lauf.laufen(l.k, (t) => aus.push(t), { spawn: stub({ status: 0, stdout: 'ok', stderr: '' }) });
    assert.equal(rc, 0, aus.join(''));
    assert.equal(l.status(), '', 'danach sauber');
    const ex = fs.readFileSync(path.join(l.k, '.git', 'info', 'exclude'), 'utf8');
    for (const z of lauf.KLON_AUSSCHLUESSE) assert.ok(ex.split('\n').includes(z), z);
    assert.deepEqual(lauf.ausschluesseSichern(l.k), [], 'ein zweiter Lauf ergänzt nichts doppelt');
  } finally { l.weg(); }
});

test('[Öffentlicher Lauf·Arbeiter] die Browser-Reisen laufen mit drei Arbeitern, nicht mit dem CI-Rückfall auf einen', () => {
  const l = kandidatenKlon();
  try {
    const aufrufe = [];
    lauf.laufen(l.k, () => {}, { spawn: (bin, args) => { aufrufe.push([bin, ...args]); return { status: 0, stdout: '', stderr: '' }; } });
    const e2e = aufrufe.find((a) => a[0] === 'npx');
    assert.ok(e2e, 'E2E lief');
    assert.ok(e2e.includes('--workers=3'), 'drei Arbeiter: ' + e2e.join(' '));
    assert.equal(lauf.PROBELAUF_PW_WORKERS, 3);
    // Rot-Beweis: ohne ausdrückliche Zahl fiele die Konfiguration unter CI auf einen Arbeiter zurück.
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'playwright.config.js'), 'utf8'), /workers: process\.env\.CI \? 1 :/);
    assert.deepEqual(aufrufe.map((a) => a[0]), ['npm', 'npx'], 'Unit vor E2E, nacheinander (Air: nie node und Browser gleichzeitig)');
  } finally { l.weg(); }
});

test('[Öffentlicher Lauf·Ausgabe] die Ausgaben von npm test und E2E liegen neben dem Beleg', () => {
  const l = kandidatenKlon();
  try {
    lauf.laufen(l.k, () => {}, { spawn: stub({ status: 0, stdout: 'UNIT-AUS', stderr: 'UNIT-ERR' }, { status: 0, stdout: 'E2E-AUS', stderr: '' }) });
    const o = path.join(l.k, '.git', lauf.ORDNER, l.baum);
    assert.equal(fs.readFileSync(o + '.unit.log', 'utf8'), 'UNIT-AUSUNIT-ERR');
    assert.equal(fs.readFileSync(o + '.e2e.log', 'utf8'), 'E2E-AUS');
  } finally { l.weg(); }
});

/* ZWEI AIRS (09.12.2026): je Air eine Hälfte, Teil-Belege, Urteil erst beim Zusammenführen (tools/oeffentlicher-lauf-beleg.js). */
test('[Öffentlicher Lauf·Zwei Airs] ein Teil-Lauf fährt nur seine Hälfte und schreibt einen Teil-Beleg, keinen Beleg', () => {
  for (const teil of lauf.TEILE) {
    const l = kandidatenKlon();
    try {
      const aufrufe = [];
      const rc = lauf.laufen(l.k, () => {}, { teil, spawn: (bin) => { aufrufe.push(bin); return { status: 1, stdout: '', stderr: '' }; } });
      assert.equal(rc, 0, 'der Teil urteilt nicht, auch nicht über eine rote Hälfte');
      assert.deepEqual(aufrufe, [teil === 'unit' ? 'npm' : 'npx'], 'nur die eigene Hälfte (' + teil + ')');
      const o = path.join(l.k, '.git', lauf.ORDNER);
      const t = JSON.parse(fs.readFileSync(lauf.teilPfad(o, l.baum, teil), 'utf8'));
      assert.equal(t.teil, teil); assert.equal(t.baum, l.baum); assert.ok(t[teil]);
      assert.equal(t[teil === 'unit' ? 'e2e' : 'unit'], undefined, 'keine fremde Hälfte');
      assert.equal(lauf.belegLesen(l.k, l.baum), null, 'kein ganzer Beleg aus einem Teil');
      assert.ok(fs.existsSync(path.join(o, l.baum + '.' + teil + '.log')));
    } finally { l.weg(); }
  }
});

test('[Öffentlicher Lauf·Zwei Airs·Rot-Beweis] Zusammenführen: grün nur mit beiden Teilen desselben Baums, rote Hälfte bleibt rot', () => {
  const B1 = 'a'.repeat(40); const B2 = 'b'.repeat(40);
  const gruen = { exit: 0, rot: [], enoent: [] };
  const unit = (o = {}) => ({ baum: B1, commit: 'c', datum: '2026-12-09T10:00:00Z', teil: 'unit', unit: gruen, umgebung: {}, ...o });
  const e2e = (o = {}) => ({ baum: B1, commit: 'c', datum: '2026-12-09T10:05:00Z', teil: 'e2e', e2e: gruen, umgebung: { browser: ['chromium'] }, ...o });
  const z = lauf.teileZusammenfuehren([e2e(), unit()]);
  assert.equal(z.fehler, undefined);
  assert.deepEqual(lauf.laufBelegPruefen(z.beleg, { baum: B1 }).ok, true);
  assert.equal(z.beleg.datum, '2026-12-09T10:05:00Z'); assert.equal(z.beleg.zweiAirs, true);
  const faelle = [
    [[unit()], /fehlt der Teil e2e/],
    [[], /fehlt der Teil unit und e2e/],
    [[unit(), e2e({ baum: B2 })], /verschiedenen Bäumen/],
    [[unit(), unit(), e2e()], /doppelt/],
    [[unit({ e2e: gruen }), e2e()], /auch ein Ergebnis für e2e/],
    [[unit({ unit: undefined }), e2e()], /kein Ergebnis für unit/],
    [[unit({ teil: 'alles' }), e2e()], /ohne gültigen Teil/],
  ];
  for (const [teile, m] of faelle) assert.match(String(lauf.teileZusammenfuehren(teile).fehler), m);
  // Eine rote Hälfte macht den Beleg rot, wie beim ganzen Lauf.
  const r = lauf.teileZusammenfuehren([unit(), e2e({ e2e: { exit: 1, rot: ['Reise X'], enoent: [] } })]);
  assert.equal(lauf.laufBelegPruefen(r.beleg, { baum: B1 }).ok, false);
});

test('[Öffentlicher Lauf·Zwei Airs] zusammenfuehren schreibt den Beleg <baum>.json; ohne zweiten Teil keinen', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zwei-airs-'));
  try {
    const B = 'c'.repeat(40);
    const von = path.join(d, 'teile'); const ziel = path.join(d, 'beleg');
    fs.mkdirSync(von);
    const g = { exit: 0, rot: [], enoent: [] };
    fs.writeFileSync(lauf.teilPfad(von, B, 'unit'), JSON.stringify({ baum: B, teil: 'unit', unit: g }));
    assert.equal(lauf.zusammenfuehren(von, ziel, () => {}), 1, 'Rot-Beweis: ein Teil allein');
    assert.equal(fs.existsSync(path.join(ziel, B + '.json')), false);
    fs.writeFileSync(lauf.teilPfad(von, B, 'e2e'), JSON.stringify({ baum: B, teil: 'e2e', e2e: g }));
    assert.equal(lauf.zusammenfuehren(von, ziel, () => {}), 0);
    assert.equal(JSON.parse(fs.readFileSync(path.join(ziel, B + '.json'), 'utf8')).baum, B);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('[Öffentlicher Lauf·Platz·Rot-Beweis] npm test ohne Platz nennt die Ursache, ein anderer Abbruch nicht', () => {
  for (const [ausgabe, muster] of [
    ['[suite-platz] ABBRUCH: alle Suite-Plätze belegt', /keinen Suite-Platz — .*VD_SUITE_PLATZ_GEHALTEN vererben/],
    ['Segmentation fault', /brach ab, ohne eine rote Probe zu nennen$/],
  ]) {
    const l = kandidatenKlon();
    try {
      const aus = [];
      assert.equal(lauf.laufen(l.k, (t) => aus.push(t), { spawn: stub({ status: 1, stdout: '', stderr: ausgabe }) }), 1);
      assert.match(aus.join('').trim().split('\n').pop(), muster);
    } finally { l.weg(); }
  }
});

/* DIESELBEN BROWSER WIE DIE CI (17.10.2026): von v928 bis v931 war e2e-reisen öffentlich rot (WebKit nicht installiert), der
   lokale Lauf desselben Baums grün, weil WebKit hier im Cache liegt. Der Lauf hält jetzt vor dem Start an. */
test('[Öffentlicher Lauf·CI-Browser·Rot-Beweis] startet eine Spec einen Browser, den die CI nicht installiert, läuft nichts', () => {
  const rot = kandidatenKlon({ installiert: 'chromium', spec: "const b = await webkit.launch();\n" });
  const gestartet = [];
  try {
    const aus = [];
    assert.equal(lauf.laufen(rot.k, (t) => aus.push(t), { spawn: (bin) => { gestartet.push(bin); return { status: 0, stdout: '', stderr: '' }; } }), 1);
    assert.match(aus.join(''), /installiert webkit nicht/);
    assert.deepEqual(gestartet, [], 'weder npm test noch E2E laufen an');
  } finally { rot.weg(); }
  const gruen = kandidatenKlon({ installiert: 'chromium webkit', spec: "const b = await webkit.launch();\n" });
  try {
    const aus = [];
    assert.equal(lauf.laufen(gruen.k, (t) => aus.push(t), { spawn: stub({ status: 0, stdout: 'ok', stderr: '' }) }), 0, aus.join(''));
    const beleg = lauf.belegLesen(gruen.k, gruen.baum);
    assert.deepEqual(beleg.umgebung, { plattform: process.platform, ciRunner: 'ubuntu-latest', browser: ['chromium', 'webkit'] });
  } finally { gruen.weg(); }
});

/* Das Tag kommt nur auf den Baum, den der eigene Runner grün gemessen hat (05.11.2026):
   --baum-soll ist Pflicht. Der Release-Ablauf nennt ihn im fertigen Befehl; fehlt er oder weicht der Baum des Commits ab, bleibt
   es rot, und kein Tag bleibt stehen. */
test('[Tag-Signatur·Baum-Soll·Rot-Beweis] ohne --baum-soll oder mit einem anderen Baum: rot, kein Tag', () => {
  const u = wegwerfUmgebung();
  try {
    const k = u.schluessel('release');
    u.signierenEinrichten(k); u.vertrauen(k.oeffentlich);
    u.commit(true, k.fp);
    let text = '';
    const ohne = { auslieferungen: u.register.auslieferungen, staende: u.register.staende };
    assert.equal(signieren({ ...ohne, klon: u.klon, tag: 'v1.0.900', schreiben: (t) => { text += t; }, env: u.env }), 1, 'ohne --baum-soll');
    assert.match(text, /--baum-soll/);
    text = '';
    assert.equal(signieren({ ...ohne, baumSoll: 'f'.repeat(40), klon: u.klon, tag: 'v1.0.900', schreiben: (t) => { text += t; }, env: u.env }), 1, 'anderer Baum');
    assert.match(text, /fffffffff/);
    assert.equal(signieren({ ...ohne, baumSoll: 'abc', klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 1, 'kein voller Baum');
    assert.deepEqual(tags(u), [], 'kein Tag bleibt stehen');
    assert.equal(signieren({ ...u.register, klon: u.klon, tag: 'v1.0.900', schreiben: leise, env: u.env }), 0, 'mit dem Baum des Commits grün');
  } finally { u.aufraeumen(); }
});
