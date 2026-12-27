'use strict';
/* Proben zu tools/beitrag-aufnehmen.js (Wagen 3, Weg B): aus jedem Beitrag nur Modul und, mit Zustimmung, der Name in die
   Mitwirkenden-Quelle; keine Adresse, keine Autorenzeile, kein Copyright mit Namen. Fixtures erfunden. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const W = require('../tools/beitrag-aufnehmen.js');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');

const WERKZEUG = path.join(__dirname, '..', 'tools', 'beitrag-aufnehmen.js');
const ANGELEGT = [];
const baum = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'beitrag-aufnehmen-')); ANGELEGT.push(d); return d; };
test.after(() => { for (const d of ANGELEGT) fs.rmSync(d, { recursive: true, force: true }); });
const lesen = (b, p) => fs.readFileSync(path.join(b, p), 'utf8');
const NAME = 'Nino Kapanadze';
/* Ein Kanon-Baum zum Aufnehmen: eigenes git mit lokaler Adresse, unabhängig von der Kennung der Maschine. */
function gitBaum(mail = 'aufnahme@vivodepot.de') {
  const t = baum();
  for (const a of [['init', '-q'], ['config', 'user.email', mail], ['config', 'user.name', 'Aufnahme']]) {
    const r = spawnSync('git', ['-C', t, ...a], { encoding: 'utf8', env: ohneGitUmgebung() });
    assert.equal(r.status, 0, r.stderr);
  }
  return t;
}
const cli = (t, ...a) => spawnSync(process.execPath, [WERKZEUG, '--baum', t, ...a], { encoding: 'utf8', env: Object.assign(ohneGitUmgebung(), { GIT_CONFIG_GLOBAL: '/dev/null' }) });
const AUFNAHME = ['--ziel', 'module/sprache-ka.json', '--gegenstand', 'sprache-ka', '--fassung', '1.0.0'];

function beitrag(o = {}) {
  return Object.assign({
    format: W.FORMAT, beitragArt: 'sprache', erstellt: '2026-12-07',
    lizenzen: [{ spdx: 'EUPL-1.2', zugestimmt: true, datum: '2026-12-07', wortlaut: { kennung: 'BH-EUPL-1', sha256: 'a'.repeat(64) } }],
    nennung: { zugestimmt: false },
    inhalt: { modulTyp: 'textsatz', sprache: 'ka', texte: { 'strings:start.titel': 'საწყისი' } },
  }, o);
}
function aufnehmenIn(b) { const t = baum(); const r = W.aufnehmen({ beitrag: b, baum: t, ziel: 'module/sprache-ka.json', gegenstand: 'sprache-ka', fassung: '1.0.0' }); return { t, r }; }

test('[Beitrag·Kontakt] ein Feld kontakt wird abgewiesen, auch tief im Inhalt, und nichts wird geschrieben', () => {
  for (const b of [beitrag({ kontakt: 'x' }), beitrag({ inhalt: { texte: { 'strings:a': 'b' }, meta: { kontakt: 'Telefon' } } })]) {
    const { t, r } = aufnehmenIn(b);
    assert.equal(r.ok, false);
    assert.ok(r.fehler.some((f) => /kontakt/.test(f)), r.fehler.join(' | '));
    assert.deepEqual(fs.readdirSync(t), [], 'nichts geschrieben');
  }
});

test('[Beitrag·Adresse] eine E-Mail-Adresse in irgendeinem Feld wird abgewiesen', () => {
  const faelle = [
    beitrag({ nennung: { zugestimmt: true, datum: '2026-12-07', name: 'nino@example.org' } }),
    beitrag({ inhalt: { texte: { 'hilfe:text': 'Fragen an nino@example.org' } } }),
    beitrag({ inhalt: { texte: { 'nino@example.org': 'x' } } }),
  ];
  for (const b of faelle) assert.equal(aufnehmenIn(b).r.ok, false, JSON.stringify(b.inhalt));
});

test('[Beitrag·OhneNennung] ohne Zustimmung weder Name noch Mitwirkenden-Eintrag; Name ohne Zustimmung wird abgewiesen', () => {
  const { t, r } = aufnehmenIn(beitrag());
  assert.equal(r.ok, true, (r.fehler || []).join(' | '));
  assert.deepEqual(r.geschrieben, ['module/sprache-ka.json']);
  assert.ok(!fs.existsSync(path.join(t, W.MITWIRKENDE)));
  assert.equal(aufnehmenIn(beitrag({ nennung: { zugestimmt: false, name: NAME } })).r.ok, false);
});

test('[Beitrag·Nennung] mit Zustimmung steht der Name nur in der Mitwirkenden-Quelle, nicht im Modul und nicht in der Nachricht', () => {
  const { t, r } = aufnehmenIn(beitrag({ nennung: { zugestimmt: true, datum: '2026-12-07', name: ' ' + NAME + ' ', orcid: '0000-0002-1825-0097' } }));
  assert.equal(r.ok, true, (r.fehler || []).join(' | '));
  const m = JSON.parse(lesen(t, W.MITWIRKENDE));
  assert.deepEqual(m, { beitraege: [{ art: 'sprache', gegenstand: 'sprache-ka', fassung: '1.0.0', name: NAME, orcid: '0000-0002-1825-0097', nennungAm: '2026-12-07' }] });
  assert.equal(lesen(t, 'module/sprache-ka.json').indexOf(NAME), -1, 'kein Name im Modul');
  assert.equal(r.nachricht.indexOf(NAME), -1, 'kein Name in der Commit-Nachricht');
  /* Adresse heißt Mailadresse; das @ im Formatnamen (vivodepot-beitrag@1) ist keine. */
  const trailerOderAdresse = /co-authored-by|signed-off-by|[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;
  assert.doesNotMatch(r.nachricht, trailerOderAdresse, 'kein Trailer, keine Adresse');
  assert.match('Co-Authored-By: N <n@example.org>', trailerOderAdresse, 'Rot-Beweis: ein Trailer fällt auf');
  assert.match('Kontakt nino@example.org', trailerOderAdresse, 'Rot-Beweis: eine Adresse fällt auf');
  assert.doesNotMatch('Format vivodepot-beitrag@1', trailerOderAdresse);
});

test('[Beitrag·Widerruf] --widerruf nimmt den Eintrag aus der Quelle, andere bleiben', () => {
  const t = baum();
  for (const [n, g] of [[NAME, 'sprache-ka'], ['Ana Beridze', 'sprache-ka']]) {
    const r = W.aufnehmen({ beitrag: beitrag({ nennung: { zugestimmt: true, datum: '2026-12-07', name: n } }), baum: t, ziel: 'module/sprache-ka.json', gegenstand: g, fassung: '1.0.0' });
    assert.equal(r.ok, true);
  }
  const p = cli(t, '--widerruf', NAME);
  assert.equal(p.status, 0, p.stderr);
  assert.deepEqual(JSON.parse(lesen(t, W.MITWIRKENDE)).beitraege.map((e) => e.name), ['Ana Beridze']);
  assert.equal(cli(t, '--widerruf', NAME).status, 1, 'nichts mehr zu entfernen');
});

test('[Beitrag·PR] aus einem Pull-Request-Verzeichnis zählt nur die Beitragsdatei; die fremde Autorenkennung erscheint nirgends', () => {
  const pr = baum();
  const AUTOR = 'Fremde Person <fremd@example.net>';
  fs.writeFileSync(path.join(pr, 'COMMIT_AUTOR'), AUTOR + '\n');
  fs.writeFileSync(path.join(pr, 'beitrag.json'), JSON.stringify(beitrag()));
  const t = gitBaum();
  const p = cli(t, '--beitrag', path.join(pr, 'beitrag.json'), ...AUFNAHME);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr.indexOf('fremd@example.net'), -1);
  for (const s of [p.stdout, lesen(t, 'module/sprache-ka.json')]) {
    assert.equal(s.indexOf('Fremde Person'), -1);
    assert.equal(s.indexOf('fremd@example.net'), -1);
  }
  assert.ok(!fs.existsSync(path.join(t, W.MITWIRKENDE)));
});

test('[Beitrag·Copyright] keine Copyright-Zeile mit Namen in Modul, Quelle oder Nachricht', () => {
  const { t, r } = aufnehmenIn(beitrag({ nennung: { zugestimmt: true, datum: '2026-12-07', name: NAME } }));
  for (const s of [lesen(t, 'module/sprache-ka.json'), lesen(t, W.MITWIRKENDE), r.nachricht]) assert.doesNotMatch(s, /copyright|©|\(c\)/i);
});

test('[Beitrag·Lizenz] falsche oder fehlende Lizenz, fehlende Zustimmung und falsches Format werden abgewiesen', () => {
  const ohne = (spdx, z = true) => [{ spdx, zugestimmt: z, datum: '2026-12-07' }];
  for (const b of [
    beitrag({ lizenzen: ohne('MIT') }),
    beitrag({ lizenzen: ohne('EUPL-1.2', false) }),
    beitrag({ lizenzen: ohne('CC0-1.0') }),
    beitrag({ beitragArt: 'zuordnung', lizenzen: ohne('EUPL-1.2') }),
    beitrag({ format: 'vivodepot-beitrag@0' }),
  ]) assert.equal(aufnehmenIn(b).r.ok, false, JSON.stringify(b.lizenzen) + b.format);
  const zb = zuordnungsBaum();
  const gueltig = JSON.parse(fs.readFileSync(path.join(ZP.FIXTURE, 'vorschlag', 'gueltig.json'), 'utf8'));
  assert.equal(W.aufnehmen({ beitrag: Object.assign(gueltig, { lizenzen: ohne('CC0-1.0') }), baum: zb }).ok, true, 'Zuordnung mit CC0');
  assert.equal(W.aufnehmen({ beitrag: beitrag({ beitragArt: 'zuordnung', lizenzen: ohne('CC0-1.0'), inhalt: { zuordnungen: [] } }), baum: zuordnungsBaum() }).ok, false, 'leere Zuordnung');
});

test('[Beitrag·Autor] Aufnahme nur mit einer Adresse von Vivodepot im Baum; der Commit nennt Vivodepot als Autor', () => {
  const datei = path.join(baum(), 'beitrag.json');
  fs.writeFileSync(datei, JSON.stringify(beitrag()));
  const fremd = gitBaum('jemand@example.org');
  const r = cli(fremd, '--beitrag', datei, ...AUFNAHME);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /keine Adresse von Vivodepot/);
  assert.ok(!fs.existsSync(path.join(fremd, 'module')), 'nichts geschrieben');
  const gut = cli(gitBaum(), '--beitrag', datei, ...AUFNAHME);
  assert.equal(gut.status, 0, gut.stderr);
  assert.ok(gut.stderr.indexOf('--author "' + W.AUTOR + '"') >= 0);
  assert.equal(W.AUTOR, 'Vivodepot <register@vivodepot.de>');
});

function prFall() {
  const quelle = baum();
  const datei = path.join(quelle, 'beitrag.json');
  fs.writeFileSync(datei, JSON.stringify(beitrag()));
  const erkl = path.join(quelle, 'erklaerung.txt');
  fs.writeFileSync(erkl, '[x] Mit dem Einreichen stelle ich diese Übersetzung der Oberflächentexte unter die EUPL-1.2.\n');
  return { datei, erkl };
}
const PR = 'https://github.com/vivodepot/vivodepot/pull/42';

test('[Beitrag·Nachweis] vom Pull Request nur fünf Felder und die Beitragsdatei; --verwerfen löscht beides', () => {
  const { datei, erkl } = prFall();
  const ordner = path.join(baum(), 'nachweise');
  const r = cli(gitBaum(), '--beitrag', datei, ...AUFNAHME, '--pr', PR, '--pr-konto', 'nino-k', '--pr-tag', '2026-12-07', '--pr-erklaerung', erkl, '--nachweis', ordner);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fs.readdirSync(ordner).sort(), ['2026-12-07-pr-42-beitrag.json', '2026-12-07-pr-42.json']);
  const n = JSON.parse(fs.readFileSync(path.join(ordner, '2026-12-07-pr-42.json'), 'utf8'));
  assert.deepEqual(Object.keys(n).sort(), ['beitragSha256', 'erklaerung', 'kontoname', 'prAdresse', 'tag']);
  assert.equal(JSON.stringify(n).indexOf('@'), -1, 'keine Adresse im Nachweis');
  assert.equal(cli(gitBaum(), '--verwerfen', path.join(ordner, '2026-12-07-pr-42.json')).status, 0);
  assert.deepEqual(fs.readdirSync(ordner), []);
});

test('[Beitrag·Nachweis·Ort] ohne --nachweis oder mit einem Ordner in einem Git-Baum wird abgewiesen, und nichts wird geschrieben', () => {
  const { datei, erkl } = prFall();
  const t = gitBaum();
  const pr = ['--pr', PR, '--pr-konto', 'nino-k', '--pr-tag', '2026-12-07', '--pr-erklaerung', erkl];
  const ohne = cli(t, '--beitrag', datei, ...AUFNAHME, ...pr);
  assert.equal(ohne.status, 1);
  assert.match(ohne.stderr, /--nachweis fehlt/);
  const drin = cli(t, '--beitrag', datei, ...AUFNAHME, ...pr, '--nachweis', path.join(t, 'nachweise'));
  assert.equal(drin.status, 1);
  assert.match(drin.stderr, /Git-Arbeitsbaum/);
  assert.ok(!fs.existsSync(path.join(t, 'module')) && !fs.existsSync(path.join(t, 'nachweise')));
  const fremdePr = cli(t, '--beitrag', datei, ...AUFNAHME, '--pr', 'https://github.com/andere/repo/pull/1', '--pr-konto', 'nino-k', '--pr-tag', '2026-12-07', '--pr-erklaerung', erkl, '--nachweis', path.join(baum(), 'n'));
  assert.equal(fremdePr.status, 1);
});

/* Vorlagen-Wortlaut (z. B. Feld-Bezeichnungen) und Oberfläche brauchen je ihre Erklärung, im Beitrag und im Pull Request. */
const VORLAGE = { sprache: 'ka', texte: { 'mobility.label': 'მობილობა' } };
const NR = (z = true) => ({ spdx: 'LicenseRef-Vivodepot-Vorlagen', zugestimmt: z, datum: '2026-12-07' });
const EU = (z = true) => ({ spdx: 'EUPL-1.2', zugestimmt: z, datum: '2026-12-07' });

test('[Beitrag·Haken·Arten] Lizenz folgt den Kennungen: Oberfläche EUPL, Vorlage Nutzungsrecht, beides beide', () => {
  assert.deepEqual(W.hakenArten(beitrag()), ['eupl']);
  assert.deepEqual(W.hakenArten(beitrag({ inhalt: VORLAGE })), ['nutzungsrecht']);
  assert.deepEqual(W.hakenArten(beitrag({ inhalt: { texte: { 'hilfe:x': 'a', 'stringsX:y': 'b' } } })), ['eupl', 'nutzungsrecht']);
  assert.equal(aufnehmenIn(beitrag({ inhalt: VORLAGE, lizenzen: [EU()] })).r.ok, false, 'Vorlage nur mit EUPL');
  assert.equal(aufnehmenIn(beitrag({ inhalt: VORLAGE, lizenzen: [NR(false)] })).r.ok, false, 'Nutzungsrecht ohne Zustimmung');
  assert.equal(aufnehmenIn(beitrag({ inhalt: VORLAGE, lizenzen: [NR()] })).r.ok, true);
  assert.equal(aufnehmenIn(beitrag({ lizenzen: [NR()] })).r.ok, false, 'Oberfläche nur mit Nutzungsrecht');
});

function prMit(inhalt, lizenzen, erklaerung) {
  const q = baum();
  const datei = path.join(q, 'beitrag.json');
  fs.writeFileSync(datei, JSON.stringify(beitrag({ inhalt, lizenzen })));
  const erkl = path.join(q, 'erklaerung.txt');
  fs.writeFileSync(erkl, erklaerung);
  const t = gitBaum();
  return { t, r: cli(t, '--beitrag', datei, ...AUFNAHME, '--pr', PR, '--pr-konto', 'nino-k', '--pr-tag', '2026-12-07', '--pr-erklaerung', erkl, '--nachweis', path.join(baum(), 'n')) };
}
const Z_NR = '- [x] Mit dem Einreichen räume ich der Vivodepot GmbH an dieser Übersetzung ein einfaches … Nutzungsrecht … ein.\n';
const Z_EU = '- [x] By submitting, I release this translation of the interface texts under the EUPL-1.2.\n';

test('[Beitrag·PR·Nutzungsrecht] Vorlagen-Übersetzung aus einem Pull Request ohne angehakten Nutzungsrecht-Haken wird abgewiesen', () => {
  const ohne = prMit(VORLAGE, [NR()], Z_NR.replace('[x]', '[ ]') + Z_EU);
  assert.equal(ohne.r.status, 1);
  assert.match(ohne.r.stderr, /Haken nutzungsrecht/);
  assert.ok(!fs.existsSync(path.join(ohne.t, 'module')));
  assert.equal(prMit(VORLAGE, [NR()], Z_NR).r.status, 0);
});

test('[Beitrag·PR·EUPL] Oberflächen-Übersetzung aus einem Pull Request ohne angehakten EUPL-Haken wird abgewiesen', () => {
  const ohne = prMit({ sprache: 'ka', texte: { 'hilfe:start': 'x' } }, [EU()], Z_NR);
  assert.equal(ohne.r.status, 1);
  assert.match(ohne.r.stderr, /Haken eupl/);
  assert.equal(prMit({ sprache: 'ka', texte: { 'hilfe:start': 'x' } }, [EU()], Z_EU).r.status, 0);
});

/* Die Erklärungszeilen kommen aus den echten Vorlagen im Repo (.github, öffentlich in jeder Fassung). Ändert jemand den Wortlaut
   so, dass das Werkzeug eine Zeile nicht mehr erkennt, wird diese Probe rot. Zuordnung: Issue-Formular über die id der
   Checkbox-Gruppe, PR-Vorlage über die Pflicht-Haken im Abschnitt zur Übersetzung oder Bearbeitung einer Vorlage. */
const REPO = path.join(__dirname, '..');
function issueHaken() {
  const yml = fs.readFileSync(path.join(REPO, '.github', 'ISSUE_TEMPLATE', 'translate-module.yml'), 'utf8');
  const zeilen = [];
  for (const [id, art] of [['right-of-use', 'nutzungsrecht'], ['eupl', 'eupl']]) {
    const a = yml.indexOf('id: ' + id + '\n');
    assert.ok(a > 0, 'Checkbox-Gruppe ' + id + ' fehlt im Issue-Formular');
    const rest = yml.slice(a);
    const ende = rest.search(/\n  - type:/);
    const block = ende > 0 ? rest.slice(0, ende) : rest;
    const labels = [...block.matchAll(/- label:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    assert.ok(labels.length >= 1, 'keine Option in ' + id);
    for (const l of labels) zeilen.push({ art, text: l });
  }
  return zeilen;
}
function prHaken() {
  const md = fs.readFileSync(path.join(REPO, '.github', 'PULL_REQUEST_TEMPLATE.md'), 'utf8');
  const a = md.search(/^## .*(Übersetzung|Translation)/m);
  assert.ok(a >= 0, 'Abschnitt zur Übersetzung fehlt in der PR-Vorlage');
  const abschnitt = md.slice(a).split(/\n## /)[0];
  /* Die Art eines Hakens folgt aus dem Geltungsbereich im Kommentar davor (wie im Issue-Formular): „außer strings:*“ ist
     Vorlagen-Wortlaut (Nutzungsrecht), sonst „strings:*“ die Oberfläche (EUPL). Nicht aus dem Kennwort, das das Werkzeug sucht. */
  const haken = [];
  let bereich = null;
  for (const z of abschnitt.split('\n')) {
    if (/<!--/.test(z)) bereich = /außer strings:\*|except strings:\*/i.test(z) ? 'nutzungsrecht' : (/strings:\*/.test(z) ? 'eupl' : bereich);
    if (/^- \[ \]/.test(z) && !/freiwillig|optional/i.test(z)) {
      assert.ok(bereich, 'Haken ohne Geltungsbereich davor: ' + z.slice(0, 60));
      haken.push({ art: bereich, text: z.replace(/^- \[ \]\s*/, '') });
    }
  }
  assert.ok(haken.length >= 1, 'kein Pflicht-Haken in der PR-Vorlage');
  return haken;
}
const INHALT = { eupl: { sprache: 'ka', texte: { 'strings:a': 'x' } }, nutzungsrecht: { sprache: 'ka', texte: { 'mobility.label': 'x' } } };

test('[Beitrag·Vorlagen] jede Erklärungszeile aus Issue-Formular und PR-Vorlage wird angehakt erkannt, nicht angehakt nicht', () => {
  const zeilen = issueHaken().concat(prHaken());
  assert.deepEqual([...new Set(issueHaken().map((z) => z.art))].sort(), ['eupl', 'nutzungsrecht'], 'beide Arten im Issue-Formular');
  assert.deepEqual([...new Set(prHaken().map((z) => z.art))].sort(), ['eupl', 'nutzungsrecht'], 'beide Arten in der PR-Vorlage');
  for (const z of zeilen) {
    const b = beitrag({ inhalt: INHALT[z.art] });
    for (const form of ['- [x] ', '- [X] ']) assert.deepEqual(W.prErklaerungPruefen(b, form + z.text + '\n'), [], z.art + ': ' + z.text.slice(0, 60));
    assert.equal(W.prErklaerungPruefen(b, '- [ ] ' + z.text + '\n').length, 1, 'nicht angehakt zählt nicht: ' + z.text.slice(0, 60));
  }
});
test('[Beitrag·Vorlagen·Rot-Beweis] eine Zeile der anderen Art und die Nennung ersetzen den nötigen Haken nicht', () => {
  const zeilen = issueHaken().concat(prHaken());
  for (const z of zeilen) {
    const andere = z.art === 'eupl' ? 'nutzungsrecht' : 'eupl';
    assert.equal(W.prErklaerungPruefen(beitrag({ inhalt: INHALT[andere] }), '- [x] ' + z.text + '\n').length, 1, z.art + ' trägt nicht ' + andere);
  }
  const nennung = fs.readFileSync(path.join(REPO, '.github', 'PULL_REQUEST_TEMPLATE.md'), 'utf8').split('\n').find((z) => /^- \[ \].*(freiwillig|optional)/i.test(z));
  assert.ok(nennung, 'Nennungs-Haken in der PR-Vorlage');
  for (const art of ['eupl', 'nutzungsrecht']) assert.equal(W.prErklaerungPruefen(beitrag({ inhalt: INHALT[art] }), nennung.replace('[ ]', '[x]')).length, 1);
});

/* Die Oberflächentexte aller Anwendungen gehören zum Programm (LICENSING.md; Dateiköpfe von Studio, Aussteller, Teiler, Lese-App). */
test('[Beitrag·Oberfläche] Studio, Aussteller, Teiler und Lese-App brauchen die EUPL, nicht das Nutzungsrecht', () => {
  for (const inhalt of [{ texte: { 'studio:a.text': 'x' } }, { texte: { 'issuer:a.text': 'x' } }, { texte: { 'teiler:a.text': 'x' } }, { modulTyp: 'textsatz-lese-app', texte: { kameraTitel: 'x' } }]) {
    assert.deepEqual(W.hakenArten(beitrag({ inhalt: Object.assign({ sprache: 'ka' }, inhalt) })), ['eupl'], JSON.stringify(inhalt));
  }
  // Der Rot-Beweis: Vorlagentext bleibt Vorlagentext, auch ohne Präfix.
  assert.deepEqual(W.hakenArten(beitrag({ inhalt: { sprache: 'ka', texte: { kameraTitel: 'x' } } })), ['nutzungsrecht']);
});

/* Pull Request ohne Beitragsdatei: die Hülle entsteht aus dem geänderten Modul und der ausgefüllten Vorlage (echte PR-Vorlage). */
function prVorlageAusgefuellt({ haken = [], nennung = false, name = '', orcid = '' }) {
  let md = fs.readFileSync(path.join(REPO, '.github', 'PULL_REQUEST_TEMPLATE.md'), 'utf8');
  const zeilen = prHaken();
  for (const z of zeilen) if (haken.includes(z.art)) md = md.replace('- [ ] ' + z.text, '- [x] ' + z.text);
  if (nennung) md = md.replace(/^- \[ \] \((freiwillig|optional)\)/m, '- [x] ($1)');
  md = md.replace(/^(\s*Name für die Nennung[^:\n]*:)\s*$/m, '$1 ' + name).replace(/^(\s*ORCID[^:\n]*:)\s*$/m, '$1 ' + orcid);
  return md;
}
const MODUL_KA = { modulTyp: 'textsatz', sprache: 'ka', moduleVersion: 1, texte: { 'strings:start.titel': 'საწყისი', 'mobility.label': 'მობილობა' } };

test('[Beitrag·PR·OhneDatei] Hülle aus Modul und ausgefüllter PR-Vorlage: Lizenzen je Haken, Nennung mit Name und ORCID', () => {
  const md = prVorlageAusgefuellt({ haken: ['eupl', 'nutzungsrecht'], nennung: true, name: 'Nino Kapanadze', orcid: '0000-0002-1825-0097' });
  const h = W.huelleAusPr({ modul: MODUL_KA, erklaerung: md, tag: '2026-12-07' });
  assert.deepEqual(h.lizenzen.map((l) => l.spdx).sort(), ['EUPL-1.2', 'LicenseRef-Vivodepot-Vorlagen']);
  assert.deepEqual(h.nennung, { zugestimmt: true, datum: '2026-12-07', name: 'Nino Kapanadze', orcid: '0000-0002-1825-0097' });
  assert.deepEqual(W.pruefen(h), []);
  const ohne = W.huelleAusPr({ modul: MODUL_KA, erklaerung: prVorlageAusgefuellt({ haken: ['eupl', 'nutzungsrecht'], name: 'Nino' }), tag: '2026-12-07' });
  assert.deepEqual(ohne.nennung, { zugestimmt: false });
});

test('[Beitrag·PR·OhneDatei·Rot-Beweis] fehlender Haken, Adresse als Name und falsche ORCID werden abgewiesen; über die Kommandozeile nichts geschrieben', () => {
  const nurEupl = W.huelleAusPr({ modul: MODUL_KA, erklaerung: prVorlageAusgefuellt({ haken: ['eupl'] }), tag: '2026-12-07' });
  assert.ok(W.pruefen(nurEupl).some((f) => /LicenseRef-Vivodepot-Vorlagen/.test(f)));
  const adresse = W.huelleAusPr({ modul: MODUL_KA, erklaerung: prVorlageAusgefuellt({ haken: ['eupl', 'nutzungsrecht'], nennung: true, name: 'nino@example.org' }), tag: '2026-12-07' });
  assert.ok(W.pruefen(adresse).length > 0);
  const orcid = W.huelleAusPr({ modul: MODUL_KA, erklaerung: prVorlageAusgefuellt({ haken: ['eupl', 'nutzungsrecht'], nennung: true, name: 'Nino', orcid: '0000-0002-1825-0098' }), tag: '2026-12-07' });
  assert.ok(W.pruefen(orcid).some((f) => /orcid/.test(f)));
  const q = baum();
  fs.writeFileSync(path.join(q, 'modul.json'), JSON.stringify(MODUL_KA));
  fs.writeFileSync(path.join(q, 'pr.md'), prVorlageAusgefuellt({ haken: ['eupl'] }));
  const t = gitBaum();
  const r = cli(t, '--pr-modul', path.join(q, 'modul.json'), ...AUFNAHME, '--pr', PR, '--pr-konto', 'nino-k', '--pr-tag', '2026-12-07', '--pr-erklaerung', path.join(q, 'pr.md'), '--nachweis', path.join(baum(), 'n'));
  assert.equal(r.status, 1);
  assert.ok(!fs.existsSync(path.join(t, 'module')));
});

test('[Beitrag·Issue·OhneDatei] aus dem Issue-Formular: Haken X, Name und ORCID unter den Überschriften, „_No response_“ ist leer', () => {
  const issue = issueHaken().map((z) => '- [X] ' + z.text).join('\n') + '\n\n### Naming\n\n- [X] (optional) I consent …\n\n### Name to be shown\n\nNino Kapanadze\n\n### ORCID (optional)\n\n_No response_\n';
  const h = W.huelleAusPr({ modul: MODUL_KA, erklaerung: issue, tag: '2026-12-07' });
  assert.deepEqual(W.pruefen(h), []);
  assert.deepEqual(h.nennung, { zugestimmt: true, datum: '2026-12-07', name: 'Nino Kapanadze' });
});

/* Fund 08.12.2026: im pre-commit erbt die Probe GIT_DIR; ohne Bereinigung schrieb gitBaum() user.name/user.email in die
   gemeinsame Config des Repos statt in den Wegwerf-Baum. Hier steht eine Wegwerf-Hülle für das fremde Repo. */
function fremdesRepo() {
  const f = baum();
  const r = spawnSync('git', ['-C', f, 'init', '-q'], { encoding: 'utf8', env: ohneGitUmgebung() });
  assert.equal(r.status, 0, r.stderr);
  return path.join(f, '.git');
}
const nameIn = (gitDir) => spawnSync('git', ['config', '--file', path.join(gitDir, 'config'), '--get', 'user.name'], { encoding: 'utf8', env: ohneGitUmgebung() }).stdout.trim();

test('[Beitrag·GitUmgebung] mit geerbtem GIT_DIR schreibt gitBaum() seine Adresse in den Wegwerf-Baum, nie in die fremde Config', () => {
  const fremd = fremdesRepo();
  const vorher = process.env.GIT_DIR;
  process.env.GIT_DIR = fremd;
  let t;
  try { t = gitBaum(); } finally { if (vorher === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = vorher; }
  assert.equal(nameIn(fremd), '', 'die fremde Config bleibt ohne user.name');
  assert.equal(nameIn(path.join(t, '.git')), 'Aufnahme', 'der Wegwerf-Baum trägt die Adresse');
});

test('[Beitrag·GitUmgebung·Rot-Beweis] ohne Bereinigung landet git -C <baum> config bei gesetztem GIT_DIR in der fremden Config', () => {
  const fremd = fremdesRepo();
  const t = baum();
  const r = spawnSync('git', ['-C', t, 'config', 'user.name', 'Aufnahme'], { encoding: 'utf8', env: Object.assign(ohneGitUmgebung(), { GIT_DIR: fremd }) });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(nameIn(fremd), 'Aufnahme', 'Rot-Beweis: der Eintrag trifft die fremde Config');
});

/* ── Zuordnung aus dem Issue „Map this field“ (.github/ISSUE_TEMPLATE/map-field.yml) ─────────────────────────────────────
   Eine Zuordnung geht durch dieselbe Prüfung wie jeder Vorschlag (tools/zuordnung-vorschlag-pruefen.js) und landet als Zeile
   in bereiche/bezuege.json. Ohne angehakte CC0-Zeile (Pflicht-Haken im Formular seit 18.12.2026) wird sie abgewiesen.
   Bestand und Quellen: die erfundene Fixture tests/fixtures/zuordnungen-pruefen/. */
const ZP = require('../tools/zuordnungen-pruefen.js');
const NENNUNG_ISSUE = '- [X] (optional) I consent to Vivodepot GmbH publishing my name …';
const CC0_ISSUE = '- [X] By submitting, I dedicate this mapping to the public domain under CC0 1.0 Universal. I confirm that I hold the rights in it or am authorised to apply CC0 to it.';
function zuordnungsIssue({ cc0 = true, nennung = true, name = 'Erika Beispiel' } = {}) {
  return ['### Field', '', 'identity.familyName', '', '### Target standard and version', '', 'probe-xdf 1.0', '',
    '### Target element or code', '', 'F99000001', '', '### Kind of correspondence', '', 'close (skos:closeMatch)', '',
    '### Source of the mapping', '', 'Beide halten einen Namensteil der Person als Text fest', '(erfundenes Beispiel).', '',
    ...(cc0 ? ['### CC0 1.0', '', CC0_ISSUE, ''] : []), '### Naming', '', nennung ? NENNUNG_ISSUE : NENNUNG_ISSUE.replace('[X]', '[ ]'), '',
    '### Name to be shown', '', name, '', '### ORCID (optional)', '', '_No response_', ''].join('\n');
}
function zuordnungsBaum() {
  const t = baum();
  fs.mkdirSync(path.join(t, 'bereiche'));
  for (const d of ['bezuege.json', 'bezuege-quellen.json']) fs.copyFileSync(path.join(ZP.FIXTURE, d), path.join(t, 'bereiche', d));
  return t;
}
const quellenIn = (t) => JSON.parse(lesen(t, 'bereiche/bezuege-quellen.json'));

test('[Beitrag·Issue·Zuordnung] Issue mit CC0-Zeile und Nennung: Hülle ohne Befund, aufgenommen als Zeile „vorgeschlagen“ mit Name', () => {
  const t = zuordnungsBaum();
  const h = W.huelleAusIssueZuordnung({ erklaerung: zuordnungsIssue(), tag: '2026-12-09', quellen: quellenIn(t) });
  assert.deepEqual(W.pruefen(h), []);
  assert.deepEqual(W.prErklaerungPruefen(h, zuordnungsIssue()), []);
  assert.deepEqual(h.inhalt.zuordnungen[0], { kennung: 'identity.familyName', datensatz: 'probe-xdf', ziel: 'F99000001', fassung: '1.0',
    grad: 'naeherung', begruendung: 'Beide halten einen Namensteil der Person als Text fest (erfundenes Beispiel).' });
  assert.deepEqual(h.nennung, { zugestimmt: true, datum: '2026-12-09', name: 'Erika Beispiel' });
  const vorher = JSON.parse(lesen(t, 'bereiche/bezuege.json')).zeilen.length;
  const r = W.aufnehmen({ beitrag: h, baum: t });
  assert.equal(r.ok, true, JSON.stringify(r.fehler));
  assert.deepEqual(r.geschrieben, ['bereiche/bezuege.json']);
  const zeilen = JSON.parse(lesen(t, 'bereiche/bezuege.json')).zeilen;
  assert.equal(zeilen.length, vorher + 1);
  const neu = zeilen[zeilen.length - 1];
  assert.equal(neu.stufe, 'vorgeschlagen');
  assert.equal(neu.vorgeschlagenVon, 'Erika Beispiel');
  assert.equal(neu.nennungAm, '2026-12-09');
  assert.ok(!fs.existsSync(path.join(t, 'bereiche', 'mitwirkende.json')), 'die Nennung steht in der Zeile, nicht in einer zweiten Datei');
  assert.deepEqual(Object.keys(W.SKOS_GRAD).map((k) => W.SKOS_GRAD[k]).sort(), [...ZP.GRADE].sort(), 'jeder SKOS-Grad trifft einen Grad der Tabelle');
});

test('[Beitrag·Issue·Zuordnung·Rot-Beweis] ohne angehakte CC0-Zeile wird abgewiesen und nichts geschrieben', () => {
  const t = zuordnungsBaum();
  const vorher = lesen(t, 'bereiche/bezuege.json');
  const text = zuordnungsIssue({ cc0: false });
  const h = W.huelleAusIssueZuordnung({ erklaerung: text, tag: '2026-12-09', quellen: quellenIn(t) });
  assert.deepEqual(W.prErklaerungPruefen(h, text), ['im Pull Request ist der Haken cc0 nicht gesetzt']);
  const r = W.aufnehmen({ beitrag: h, baum: t });
  assert.equal(r.ok, false);
  assert.ok(r.fehler.includes('Pflichtlizenz CC0-1.0 fehlt'), r.fehler.join('; '));
  assert.equal(lesen(t, 'bereiche/bezuege.json'), vorher, 'die Tabelle bleibt unverändert');
  const ohneNennung = W.huelleAusIssueZuordnung({ erklaerung: zuordnungsIssue({ nennung: false }), tag: '2026-12-09', quellen: quellenIn(t) });
  assert.deepEqual(ohneNennung.nennung, { zugestimmt: false }, 'ohne Häkchen kein Name');
  const leer = W.huelleAusIssueZuordnung({ erklaerung: zuordnungsIssue({ name: '_No response_' }), tag: '2026-12-09', quellen: quellenIn(t) });
  assert.equal(leer.nennung.name, undefined, '„_No response_“ ist kein Name');
  assert.deepEqual(W.pruefen(leer).filter((f) => /Name/.test(f)), ['Nennung zugestimmt, aber kein Name']);
});

test('[Beitrag·Issue·Zuordnung·Rot-Beweis] eine Zuordnung, die die Prüfung des Registers nicht besteht, wird abgewiesen', () => {
  const t = zuordnungsBaum();
  const text = zuordnungsIssue().replace('identity.familyName', 'gibt.es.nicht');
  const r = W.aufnehmen({ beitrag: W.huelleAusIssueZuordnung({ erklaerung: text, tag: '2026-12-09', quellen: quellenIn(t) }), baum: t });
  assert.equal(r.ok, false);
  assert.ok(r.fehler.some((f) => f.startsWith('kennung-unbekannt')), r.fehler.join('; '));
});

/* Die Nennung in „Map this field“ ist dieselbe wie in „Translate this module“: freigegebener Wortlaut, nicht neu geschrieben. */
const FORMULARE = path.join(__dirname, '..', '.github', 'ISSUE_TEMPLATE');
const block = (yml, id) => { const i = yml.indexOf('\n    id: ' + id + '\n'); if (i < 0) return null; const e = yml.indexOf('\n  - type:', i + 1); return yml.slice(i, e < 0 ? undefined : e).trimEnd(); };
function gleichlaufMaengel(karte, uebersetzen) {
  const m = [];
  for (const id of ['naming', 'name-shown', 'orcid']) {
    if (block(karte, id) === null) m.push(id + ' fehlt');
    else if (block(karte, id) !== block(uebersetzen, id)) m.push(id + ' weicht vom Übersetzungs-Formular ab');
  }
  for (const z of karte.match(/^\s*- label: .*$/gm) || []) {
    if (!block(karte, 'naming').includes(z.trim()) && !W.hakenFuer({ beitragArt: 'zuordnung' }).some((a) => W.HAKEN[a].pr.test(z))) m.push('Haken ohne Lesung in der Aufnahme: ' + z.trim().slice(0, 40));
  }
  return m;
}
test('[Formular·Gleichlauf] Nennung, Name und ORCID in map-field.yml wortgleich mit translate-module.yml; jeder Haken hat eine Lesung', () => {
  const karte = fs.readFileSync(path.join(FORMULARE, 'map-field.yml'), 'utf8');
  const uebersetzen = fs.readFileSync(path.join(FORMULARE, 'translate-module.yml'), 'utf8');
  assert.deepEqual(gleichlaufMaengel(karte, uebersetzen), []);
  assert.match(block(karte, 'naming'), /\(optional\) I consent to Vivodepot GmbH publishing my name/);
});
test('[Formular·Gleichlauf·Rot-Beweis] ein geändertes Wort in der Nennung und ein Haken ohne Lesung fallen auf', () => {
  const karte = fs.readFileSync(path.join(FORMULARE, 'map-field.yml'), 'utf8');
  const uebersetzen = fs.readFileSync(path.join(FORMULARE, 'translate-module.yml'), 'utf8');
  assert.deepEqual(gleichlaufMaengel(karte.replace('publishing my name', 'showing my name'), uebersetzen), ['naming weicht vom Übersetzungs-Formular ab']);
  const fremd = karte + '  - type: checkboxes\n    id: extra\n    attributes:\n      label: Extra\n      options:\n        - label: "I agree to something else."\n';
  assert.deepEqual(gleichlaufMaengel(fremd, uebersetzen), ['Haken ohne Lesung in der Aufnahme: - label: "I agree to something else."']);
});

/* Vokabular aus der Angabe (18.12.2026): pinnt die Quellenliste je Vokabular, liest das Issue das Vokabular mit; die Fassung ist die
   gepinnte, die in der Angabe steht. Erfundene Quellenliste im Muster von bereiche/bezuege-quellen.json. */
const VOK_QUELLEN = { quellen: [
  { datensatz: 'probe-fhir', paket: 'probe.fhir.core 9.9.9 (erfunden)', fassung: '9.9.9', dateien: [{ vokabular: 'PROBE FHIR', fassung: '9.9.9' }] },
  { datensatz: 'probe-semic', paket: 'Probe Vokabulare (erfunden)', fassung: '1', dateien: [{ vokabular: 'Probe Person', fassung: '2.1.2' }, { vokabular: 'Probe Ort', fassung: '2.1.1' }] },
  { datensatz: 'probe-karte', paket: 'Probe-Karte (erfunden)', fassung: 'RFC 9999', dateien: [{ vokabular: 'Karte', fassung: 'RFC 9999' }] },
] };
const mitStandard = (s) => zuordnungsIssue().replace('probe-xdf 1.0', s);
test('[Beitrag·Issue·Vokabular] Vokabular und Fassung aus der Angabe, auch ohne Kennung des Datensatzes; die Zeile ist gepinnt', () => {
  const lesen = (s) => W.huelleAusIssueZuordnung({ erklaerung: mitStandard(s), tag: '2026-12-18', quellen: VOK_QUELLEN }).inhalt.zuordnungen[0];
  assert.deepEqual([lesen('PROBE FHIR 9.9.9')].map((z) => [z.datensatz, z.vokabular, z.fassung]), [['probe-fhir', 'PROBE FHIR', '9.9.9']]);
  assert.deepEqual([lesen('Probe Person 2.1.2')].map((z) => [z.datensatz, z.vokabular, z.fassung]), [['probe-semic', 'Probe Person', '2.1.2']]);
  assert.deepEqual([lesen('Karte RFC 9999')].map((z) => [z.datensatz, z.vokabular, z.fassung]), [['probe-karte', 'Karte', 'RFC 9999']]);
  const z = lesen('PROBE FHIR 9.9.9');
  const pin = (zeile) => ZP.pruefen({ tabelle: { zeilen: [Object.assign({ stufe: 'vorgeschlagen', vorgeschlagenVon: 'extern', bestaetigtVon: '', datum: '2026-12-18' }, zeile)] }, lock: VOK_QUELLEN })
    .befunde.filter((b) => b.art === 'quelle-nicht-gepinnt');
  assert.deepEqual(pin(z), [], 'mit Vokabular gepinnt');
  // Rot-Beweis: ohne Vokabular, wie das Issue es bis zum 18.12. las, ist dieselbe Zeile nicht gepinnt.
  const ohne = Object.assign({}, z); delete ohne.vokabular;
  assert.equal(pin(ohne).length, 1, 'ohne Vokabular nicht gepinnt');
});
