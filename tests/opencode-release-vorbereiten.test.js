'use strict';
/* ═════════════════════════════════════════════════════════════════
   tools/opencode-release-vorbereiten.js — Anhänge und Befehle für ein GitLab-Release auf openCoDE (Badge PACKAGES).
   Geprüft gegen die Fixture tests/fixtures/opencode-release-quelle: der Ordner trägt die Anhänge unverändert mit
   SHA256SUMS, release.json nimmt den CHANGELOG-Abschnitt der Fassung und verlinkt jede Paketdatei, die Befehle lesen das
   Token nur aus der Umgebung. Rot-Beweise: fehlende Anlage, fehlender CHANGELOG-Abschnitt, falsches Fassungsformat.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const R = require('../tools/opencode-release-vorbereiten.js');
// Erfundenes Pro-Modul (tests/fixtures/pro-merkmale): die Pflichtprüfung der Anhänge auf Pro-Texte läuft in jedem Zuschnitt.
const PRO_FIXTURE = require('../tools/lib/pro-merkmale.js').sprachmodule(path.join(__dirname, 'fixtures', 'pro-merkmale'));
const RV = (o) => R.releaseVorbereiten({ proModule: PRO_FIXTURE, ...o });

function mitZiel(tun) {
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-release-'));
  try { return tun(ziel); } finally { fs.rmSync(ziel, { recursive: true, force: true }); }
}
function mitKopie(aendern, tun) {
  const quelle = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-release-quelle-'));
  try {
    fs.cpSync(R.FIXTURE, quelle, { recursive: true });
    aendern(quelle);
    return tun(quelle);
  } finally { fs.rmSync(quelle, { recursive: true, force: true }); }
}

test('[openCoDE-Release] Anhänge unverändert, SHA256SUMS stimmt, release.json mit Abschnitt und Links', () => mitZiel((ziel) => {
  const r = RV({ quelle: R.FIXTURE, fassung: 'v1.0.1', ziel });
  assert.deepEqual(r.fehler, []);
  for (const d of R.ANHAENGE) {
    assert.deepEqual(fs.readFileSync(path.join(ziel, d)), fs.readFileSync(path.join(R.FIXTURE, d)), d + ' unverändert');
  }
  for (const zeile of fs.readFileSync(path.join(ziel, 'SHA256SUMS'), 'utf8').trim().split('\n')) {
    const [summe, name] = zeile.split('  ');
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ziel, name))).digest('hex'), summe, name);
  }
  const rel = JSON.parse(fs.readFileSync(path.join(ziel, 'release.json'), 'utf8'));
  assert.equal(rel.tag_name, 'v1.0.1');
  assert.match(rel.description, /Erste Fixture-Fassung/);
  assert.doesNotMatch(rel.description, /Davor/, 'nur der Abschnitt dieser Fassung');
  assert.deepEqual(rel.assets.links.map((l) => l.name), R.ANHAENGE.concat(['SHA256SUMS']));
  assert.ok(rel.assets.links.every((l) => l.url === R.paketUrl('1.0.1', l.name)));
}));

test('[openCoDE-Release] die Befehle nennen das Token nur als Umgebungsvariable und laden jede Datei hoch', () => {
  const r = RV({ quelle: R.FIXTURE, fassung: 'v1.0.1' });
  const text = r.befehle.join('\n');
  assert.ok(r.befehle.filter((b) => b.includes('--upload-file')).length === R.ANHAENGE.length + 1);
  assert.match(text, /PRIVATE-TOKEN: \$OPENCODE_TOKEN/);
  assert.equal(/PRIVATE-TOKEN: (?!\$OPENCODE_TOKEN)/.test(text), false, 'kein anderer Token-Wert');
  assert.match(text, /--data @release\.json ".*\/projects\/10391\/releases"/);
});

test('[openCoDE-Release·Trockenlauf] ohne --ziel wird nichts geschrieben', () => {
  const vorher = fs.readdirSync(R.FIXTURE).sort();
  assert.equal(R.main([]), 0);
  assert.deepEqual(fs.readdirSync(R.FIXTURE).sort(), vorher);
});

test('[openCoDE-Release·Rot-Beweis] eine fehlende Anlage, ein fehlender Abschnitt, ein falsches Format halten an', () => {
  mitKopie((q) => fs.rmSync(path.join(q, 'vivodepot-lesen.html')), (q) => {
    assert.deepEqual(RV({ quelle: q, fassung: 'v1.0.1' }).fehler, ['Anlage fehlt in der Quelle: vivodepot-lesen.html']);
  });
  assert.deepEqual(RV({ quelle: R.FIXTURE, fassung: 'v1.0.9' }).fehler, ['kein CHANGELOG-Abschnitt für v1.0.9']);
  assert.match(RV({ quelle: R.FIXTURE, fassung: '1.0.1' }).fehler[0], /Format v1\.0\.<n>/);
  mitZiel((ziel) => {
    RV({ quelle: R.FIXTURE, fassung: 'v1.0.9', ziel });
    assert.deepEqual(fs.readdirSync(ziel), [], 'bei einem Fehler entsteht keine Datei');
  });
});

test('[openCoDE-Release·gefertigt] jede Seite neben dem Kern liegt mit ihren Icons bei; ohne das Modul hält das Werkzeug an', () => {
  const repo = path.join(__dirname, '..');
  const seiten = ['vivodepot-lesen.html', 'vivodepot-schluessel-teilen.html', 'vivodepot-vc-issuer.html'];
  for (const n of seiten) {
    assert.ok(R.GEFERTIGT.includes(n), n);
    assert.ok(!fs.readFileSync(path.join(repo, n), 'utf8').includes('rel="apple-touch-icon"'), n + ': die Quelldatei ist leer');
    assert.ok(R.anhangInhalt(repo, n).toString('utf8').includes('rel="apple-touch-icon"'), n + ': der Anhang trägt die Icons');
  }
  // Der Kern bleibt das Gerüst ohne Module; seine Fremdbibliotheken trägt er in der Anlage selbst (U2-ADR-536), und die Prüfsumme daneben gilt ihr.
  const kern = R.anhangInhalt(repo, 'vivodepot.html').toString('utf8');
  assert.equal(kern, require('../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(repo, 'vivodepot.html')), 'der Kern samt Listen und Bibliotheken');
  assert.ok(!kern.includes('/* VD-BIBLIOTHEK '), 'kein offener Platz');
  if (R.ANHAENGE.includes('vivodepot.html.sha256')) assert.equal(R.anhangInhalt(repo, 'vivodepot.html.sha256').toString('utf8').split(' ')[0], crypto.createHash('sha256').update(kern).digest('hex'));
  mitKopie((q) => {
    fs.mkdirSync(path.join(q, 'tools'));
    for (const d of ['vivodepot-lesen.html', 'tools/ab-werk-listen-modul.json', 'tools/vorlagen-hinweis.json', 'tools/herkunftsort-angaben.json']) fs.copyFileSync(path.join(repo, d), path.join(q, d));
    fs.cpSync(path.join(repo, 'bibliotheken'), path.join(q, 'bibliotheken'), { recursive: true });
    for (const d of ['tools/source-files.json', ...JSON.parse(fs.readFileSync(path.join(repo, 'tools', 'source-files.json'), 'utf8')).files.map((f) => f.path)]) { const z = path.join(q, d); fs.mkdirSync(path.dirname(z), { recursive: true }); fs.copyFileSync(path.join(repo, d), z); }
  }, (q) => {
    const r = R.releaseVorbereiten({ quelle: q, fassung: 'v1.0.1' });
    assert.equal(r.dateien.length, 0);
    assert.match(r.fehler.join(' '), /app-angaben: tools\/.+ ist im Stand nicht lesbar/);
  });
});

test('[openCoDE-Release] die Anhänge sind Dateien, die der öffentliche Zuschnitt trägt', () => {
  for (const d of R.ANHAENGE) assert.ok(fs.existsSync(path.join(__dirname, '..', d)), d);
});

test('[openCoDE-Release·Signieren] die vier Befehle: signierter Commit, signierter Tag, beide geprüft — ohne Schlüssel oder Pfad', () => {
  const b = R.signierBefehle('v1.0.856');
  assert.deepEqual(b, ['git commit -S -m "Vivodepot v1.0 (Kern v856)"', 'git tag -s v1.0.856 -m "Vivodepot v1.0.856"',
    'git verify-commit HEAD', 'git tag -v v1.0.856']);
  assert.equal(b.some((z) => /signingkey|allowed|\.ssh|\.pub\b/.test(z)), false);
});

test('[openCoDE-Release·Signieren·Rot-Beweis] ein unsignierter Befehl fiele auf', () => {
  const unsigniert = ['git commit -m "x"', 'git tag -a v1.0.856 -m "x"'];
  assert.equal(unsigniert.every((z) => / -S | -s /.test(z)), false);
  assert.equal(R.signierBefehle('v1.0.856').slice(0, 2).every((z) => / -S | -s /.test(z)), true);
});

/* RELEASE-NOTES (16.10.2026): liegt docs/release-notes/<fassung>.md im Tag-Stand, tragen openCoDE und GitHub genau diesen Text,
   mit dem Prüfsummen-Satz in beiden Sprachen und den Pflichthinweisen; ohne die Datei gilt der CHANGELOG-Abschnitt wie bisher. */
const NOTES = '## Deutsch\n\n**Fassung 1 (1. Oktober 2026)**\n\n### Behoben\n- Etwas auf Deutsch.\n\n---\n\n'
  + '## English\n\n**Version 1 (1 October 2026)**\n\n### Fixed\n- Something in English.\n';
const mitNotes = (text) => (q) => {
  fs.mkdirSync(path.join(q, R.NOTES_ORDNER), { recursive: true });
  fs.writeFileSync(path.join(q, R.NOTES_ORDNER, 'v1.0.1.md'), text);
};
const lesen = (ziel) => ({ rel: JSON.parse(fs.readFileSync(path.join(ziel, 'release.json'), 'utf8')), gh: fs.readFileSync(path.join(ziel, 'github-release.md'), 'utf8') });

test('[Release·Notes] mit Notes-Datei: der geprüfte Text auf beiden Seiten, Prüfsummen-Satz je Sprache, Pflichthinweise am Ende', () =>
  mitKopie(mitNotes(NOTES), (q) => mitZiel((ziel) => {
    assert.deepEqual(RV({ quelle: q, fassung: 'v1.0.1', ziel }).fehler, []);
    const { rel } = lesen(ziel);
    assert.ok(rel.description.startsWith('## Deutsch\n\n**Fassung 1'), rel.description.slice(0, 80));
    assert.doesNotMatch(rel.description, /Erste Fixture-Fassung/, 'nicht der CHANGELOG-Abschnitt');
    const de = rel.description.indexOf(R.PRUEFSUMMEN_SATZ.de), en = rel.description.indexOf('## English'), enSatz = rel.description.indexOf(R.PRUEFSUMMEN_SATZ.en);
    assert.ok(de > 0 && de < en && en < enSatz, 'der deutsche Satz im deutschen, der englische im englischen Abschnitt');
    for (const [titel] of R.PFLICHTHINWEISE) assert.ok(rel.description.indexOf('### ' + titel) > enSatz, titel + ' nach den Notes');
  })));

test('[Release·Notes·gleich] openCoDE und GitHub tragen denselben Text, mit und ohne Notes-Datei', () => {
  for (const aendern of [mitNotes(NOTES), () => {}]) {
    mitKopie(aendern, (q) => mitZiel((ziel) => {
      assert.deepEqual(RV({ quelle: q, fassung: 'v1.0.1', ziel }).fehler, []);
      const { rel, gh } = lesen(ziel);
      assert.equal(gh, rel.description + '\n');
    }));
  }
});

/* RELEASE-KOPF (06.12.2026): Name, das Wichtigste und „Privat öffnen“ entstehen aus den Notes, nicht von Hand. */
test('[Release·Kopf] je Sprache: das Wichtigste und der Öffnen-Link nach der Fassungszeile; der Name nennt, was neu ist; GitHub und openCoDE gleich', () =>
  mitKopie(mitNotes(NOTES), (q) => mitZiel((ziel) => {
    assert.deepEqual(RV({ quelle: q, fassung: 'v1.0.1', ziel }).fehler, []);
    const { rel, gh } = lesen(ziel);
    assert.match(rel.description, /\*\*Fassung 1 \(1\. Oktober 2026\)\*\*\n\nDas Wichtigste: Etwas auf Deutsch\.\n\n\[Vivodepot Privat öffnen\]\(https:\/\/privat-de\.vivodepot\.org\/\?von=github\)/);
    assert.match(rel.description, /\*\*Version 1 \(1 October 2026\)\*\*\n\nHighlights: Something in English\.\n\n\[Open Vivodepot Private\]\(https:\/\/privat-en\.vivodepot\.org\/\?von=github\)/);
    assert.equal(rel.name, 'Vivodepot v1.0.1 · Something in English');
    assert.equal(gh, rel.description + '\n');
    assert.match(R.githubReleaseBefehle('v1.0.1', { titel: rel.name })[2], /--title "Vivodepot v1\.0\.1 · Something in English" --notes-file/);
  })));

/* Der Anfang der Notes v1.0.1117, wörtlich. ROT-BEWEIS: Mit dem Schnitt nach 60 Zeichen hieß das Release „… · **New structure of the
   application:** Languages, content, ju, When you open an older file, details that now belong in a di, …“. */
const NOTES_1117 = '## Deutsch\n\n**Fassung 1117 (26. Dezember 2026)**\n\n### Geändert\n'
  + '- **Neuer Aufbau der Anwendung:** Sprachen, Inhalte, Rechtsräume, Gestaltung und Ausgabeformate liegen jetzt in eigenen Modulen. Das Programm selbst enthält davon keine festen Texte mehr.\n'
  + '- Beim Öffnen einer älteren Datei werden Angaben, die inzwischen ein anderes Feld haben, diesem Feld zugeordnet. Weicht eine Angabe ab, steht sie bei der Person.\n\n'
  + '## English\n\n**Version 1117 (26 December 2026)**\n\n### Changed\n'
  + '- **New structure of the application:** Languages, content, jurisdictions, design and output formats are now in modules of their own. The program itself no longer contains any fixed texts for them.\n'
  + '- When you open an older file, details that now belong in a different field are assigned to that field. If a detail differs, it is placed with the person.\n';

test('[Release·Kopf·v1117] Name: der fett gesetzte Titel; Zeile am Anfang: Titel und erster ganzer Satz, ohne Sternchen', () => {
  assert.equal(R.releaseTitel('v1.0.1117', NOTES_1117), 'Vivodepot v1.0.1117 · New structure of the application');
  const zeilen = R.notesMitKopf(NOTES_1117).match(/^(?:Das Wichtigste|Highlights): .*$/gm);
  assert.deepEqual(zeilen, [
    'Das Wichtigste: Neuer Aufbau der Anwendung. Sprachen, Inhalte, Rechtsräume, Gestaltung und Ausgabeformate liegen jetzt in eigenen Modulen.',
    'Highlights: New structure of the application. Languages, content, jurisdictions, design and output formats are now in modules of their own.',
  ]);
});

test('[Release·Kopf·ganze Sätze] ohne fetten Titel der erste ganze Satz des ersten Eintrags; mehrere Titel höchstens drei; nie gekürzt', () => {
  const en = (liste) => '## Deutsch\n\nx\n\n## English\n\n**Version 2**\n\n### New\n' + liste.map((z) => '- ' + z + '\n').join('');
  const zeile = (z) => R.wichtigstes('- ' + z + '\n').map((e) => e.satz);
  const LANG = 'When you open an older file, details that now belong in a different field are assigned to that field';
  assert.equal(R.releaseTitel('v1.0.2', en([LANG + '. More.', 'Two.'])), 'Vivodepot v1.0.2 · ' + LANG);
  assert.equal(R.releaseTitel('v1.0.2', en(['Plain.', '**One:** a.', '**Two:** b.', '**Three:** c.', '**Four:** d.'])), 'Vivodepot v1.0.2 · One, Two, Three');
  assert.deepEqual(zeile('Ein Datum wie der 30. Februar wird abgelehnt, z. B. Das Datum in Nr. A der Liste. Danach mehr.'),
    ['Ein Datum wie der 30. Februar wird abgelehnt, z. B. Das Datum in Nr. A der Liste.'], 'eine Abkürzung oder ein Tag beendet den Satz nicht');
  assert.deepEqual(zeile('Die Seite nennt „Fertig.“ Danach mehr.'), ['Die Seite nennt „Fertig.“']);
  assert.deepEqual(zeile('Siehe [Anleitung](https://example.org/a) und `x`. Mehr.'), ['Siehe Anleitung und x.']);
  // Was nicht ganz passt, entfällt ganz.
  const w = 'w'.repeat(R.NAME_LAENGE);
  assert.equal(R.releaseTitel('v1.0.2', en([w + '. More.'])), 'Vivodepot v1.0.2');
  assert.equal(R.releaseTitel('v1.0.2', en(['**One:** a.', '**' + w + ':** b.'])), 'Vivodepot v1.0.2 · One');
  assert.equal(R.releaseTitel('v1.0.2', null), 'Vivodepot v1.0.2');
  assert.equal(R.releaseTitel('v1.0.2', '## Deutsch\n\nnur Text ohne Liste\n\n## English\n\nplain\n'), 'Vivodepot v1.0.2');
});

test('[Release·Kopf·Bestand] jede vorhandene Notes-Datei: kein Sternchen, die Zeile endet mit einem Satzzeichen, ihr Text steht ganz in den Notes', () => {
  const ordner = path.join(__dirname, '..', R.NOTES_ORDNER);
  const dateien = fs.existsSync(ordner) ? fs.readdirSync(ordner).filter((n) => /^v1\.0\.\d+\.md$/.test(n)) : [];
  const blank = (t) => t.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|[`"]/g, '');
  for (const n of dateien) {
    const text = fs.readFileSync(path.join(ordner, n), 'utf8');
    for (const teil of text.split(/^(?=## (?:Deutsch|English)\s*$)/m)) {
      for (const { wort, satz } of R.wichtigstes(teil)) {
        assert.match(satz, /[.!?][“”’)]?$/, n + ': ' + satz);
        assert.doesNotMatch(satz, /\*/, n + ': ' + satz);
        const rest = satz.startsWith(wort + '. ') ? satz.slice(wort.length + 2) : satz;
        assert.ok(blank(teil).includes(wort) && blank(teil).includes(rest), n + ': nicht wörtlich in den Notes: ' + satz);
      }
    }
  }
});

test('[Release·Notes·Rückfall] ohne Notes-Datei bleibt die Beschreibung, wie sie war: CHANGELOG-Abschnitt, Satz, Hinweise', () =>
  mitKopie(() => {}, (q) => {
    const r = RV({ quelle: q, fassung: 'v1.0.1' });
    const abschnitt = R.changelogAbschnitt(fs.readFileSync(path.join(q, 'CHANGELOG.md'), 'utf8'), 'v1.0.1');
    assert.equal(r.release.description, R.mitPflichthinweisen(abschnitt + '\n\n' + R.PRUEFSUMMEN_SATZ.de));
  }));

test('[Release·Notes·Rot-Beweis] eine fehlende Sprache, ein eigener SHA256SUMS-Satz, ein eingefügter Pflichthinweis halten an', () => {
  const loinc = fs.readFileSync(path.join(__dirname, '..', R.PFLICHTHINWEISE[0][1]), 'utf8');
  const faelle = [
    [NOTES.replace('## English', '## Englisch'), /ohne Abschnitt „## English“/],
    [NOTES.replace('## Deutsch', 'Deutsch'), /ohne Abschnitt „## Deutsch“/],
    [NOTES + '\nPrüfsummen in `SHA256SUMS`.\n', /nennen SHA256SUMS/],
    [NOTES + '\n### LOINC\n\n' + loinc, /tragen schon einen Pflichthinweis/],
  ];
  for (const [text, muster] of faelle) {
    mitKopie(mitNotes(text), (q) => {
      const r = RV({ quelle: q, fassung: 'v1.0.1' });
      assert.equal(r.release, null, 'kein Release mit halbem Text');
      assert.ok(r.fehler.some((f) => muster.test(f)), r.fehler.join(' | '));
    });
  }
});

/* GITHUB-RELEASE (08.11.2026): der Befehl für das GitHub-Release, mit den Anhängen aus dem Baum des Tags. */
test('[openCoDE-Release·GitHub] der Befehl holt die Anhänge aus dem Tag-Baum und legt das Release mit allen Anhängen, SHA256SUMS und --latest an', () => {
  const b = R.githubReleaseBefehle('v1.0.900', { klon: '/k', quelle: '/q', ziel: '/z' });
  assert.equal(b[0], 'mkdir -p /q && git -C /k archive v1.0.900 | tar -x -C /q');
  assert.equal(b[1], 'node tools/opencode-release-vorbereiten.js --quelle /q --fassung v1.0.900 --ziel /z');
  assert.equal(b[2], 'cd /z && gh release create v1.0.900 -R vivodepot/vivodepot --verify-tag --title "Vivodepot v1.0.900" --notes-file github-release.md --latest '
    + R.ANHAENGE.join(' ') + ' SHA256SUMS');
  assert.deepEqual(R.GITHUB_ANHAENGE, R.ANHAENGE.concat(['SHA256SUMS']));
});

/* RELEASE-NOTES-AUSNAHME-JE-FASSUNG (19.11.2026): ab v1.0.931 fällt das Werkzeug nicht mehr still auf den CHANGELOG zurück.
   ROT-BEWEIS: vor dem Fix nannte es für v1.0.931 ohne Notes nur den fehlenden CHANGELOG-Abschnitt, mit Abschnitt gar nichts. */
test('[Release·Notes·openCoDE] ab v1.0.931 ohne Notes-Datei: Fehler mit Pfad; vor 931 bleibt der Rückfall', () => {
  mitKopie((q) => {
    const p = path.join(q, 'CHANGELOG.md');
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('## [v1.0.1]', '## [v1.0.931]'));
  }, (q) => {
    const r = RV({ quelle: q, fassung: 'v1.0.931' });
    assert.ok(r.fehler.some((f) => /Release-Notes fehlen: docs\/release-notes\/v1\.0\.931\.md/.test(f)), JSON.stringify(r.fehler));
  });
  assert.equal(RV({ quelle: R.FIXTURE, fassung: 'v1.0.1' }).fehler.length, 0, 'vor 931 bleibt der CHANGELOG-Rückfall');
});

/* KEIN PRO-TEXT IN DEN ANHÄNGEN (22.12.2026, Open Core): Pflicht vor dem signierten Tag und beim GitHub-Release. Gemessen mit einem
   erfundenen Pro-Modul (tests/fixtures/pro-merkmale/). Lese-App, Aussteller und Schlüssel-Teilen zählen Pro-Vorlagen und Texte der
   Pro-Bereiche; die Anwendung (vivodepot.html) vorerst nur Pro-Vorlagen. Rot-Beweise: je ein gepflanzter Satz; ohne Pro-Modul
   „nicht gemessen“. Der Spiegel ruft mit 'am-tag' (tests/opencode-spiegel.test.js [Spiegel·am Tag]). */
test('[Release·Pro-Text] Anhänge ohne Pro-Text; Rot-Beweise: gepflanzte Sätze, kein Pro-Modul, unbekannte Prüfweise', () => {
  const q = fs.mkdtempSync(path.join(os.tmpdir(), 'release-pro-text-'));
  try {
    fs.cpSync(R.FIXTURE, q, { recursive: true });
    assert.deepEqual(RV({ quelle: q, fassung: 'v1.0.1' }).fehler, []);
    const pflanzen = (d, satz) => fs.writeFileSync(path.join(q, d), fs.readFileSync(path.join(R.FIXTURE, d), 'utf8') + '\n<!-- ' + satz + ' -->\n');
    const BEREICH = 'Hier stehen die Falter des Gartens, geordnet nach ihrer ersten Flugzeit.';
    const VORLAGE = 'Der Zitronenfalter überwintert als Falter im Laub und fliegt im ersten warmen Licht.';
    pflanzen('vivodepot-lesen.html', BEREICH);
    assert.match(RV({ quelle: q, fassung: 'v1.0.1' }).fehler.join('\n'), /Pro-Text in vivodepot-lesen\.html/);
    fs.copyFileSync(path.join(R.FIXTURE, 'vivodepot-lesen.html'), path.join(q, 'vivodepot-lesen.html'));
    pflanzen('vivodepot-vc-issuer.html', VORLAGE);
    assert.match(RV({ quelle: q, fassung: 'v1.0.1' }).fehler.join('\n'), /Pro-Text in vivodepot-vc-issuer\.html/);
    fs.copyFileSync(path.join(R.FIXTURE, 'vivodepot-vc-issuer.html'), path.join(q, 'vivodepot-vc-issuer.html'));
    pflanzen('vivodepot.html', BEREICH);
    assert.deepEqual(RV({ quelle: q, fassung: 'v1.0.1' }).fehler, [], 'in der Anwendung zählen vorerst nur Pro-Vorlagen');
    pflanzen('vivodepot.html', VORLAGE);
    assert.match(RV({ quelle: q, fassung: 'v1.0.1' }).fehler.join('\n'), /Pro-Text in vivodepot\.html/);
    fs.copyFileSync(path.join(R.FIXTURE, 'vivodepot.html'), path.join(q, 'vivodepot.html'));
    assert.match(R.releaseVorbereiten({ quelle: q, fassung: 'v1.0.1', proModule: { pro: [], oeffentlich: [] } }).fehler.join('\n'), /Pro-Texte nicht gemessen/);
    assert.throws(() => R.releaseVorbereiten({ quelle: q, fassung: 'v1.0.1', proPruefung: 'aus' }), /pflicht.*am-tag/);
  } finally { fs.rmSync(q, { recursive: true, force: true }); }
});

/* ── Der Aussteller wird gefertigt angehängt (22.12.2026) ─────────────────────────────────────── */
const ISSUER = 'vivodepot-vc-issuer.html';
const REPO_W = path.join(__dirname, '..');
const F = require('../tools/lib/issuer-fertigen.js');
/* Ein Stand wie der öffentliche: der Aussteller dieses Baums, Schema, Module und öffentliches Rezept; ohne das Rezept im Modulordner. */
function standMitAussteller(fn) {
  const quelle = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-release-issuer-'));
  try {
    fs.cpSync(R.FIXTURE, quelle, { recursive: true });
    const rezept = path.join('tools', 'lib', 'issuer-rezept-oeffentlich.json');
    const r = JSON.parse(fs.readFileSync(path.join(REPO_W, rezept), 'utf8'));
    const module = r.textsaetze.concat([r.erscheinungsbild, r.marke, r.schriften, r.sprachRahmen, r.commonPasswords, r.letterLookalikes]).map((d) => path.join('tools', d));
    const schema = path.join('docs', 'template-generator', 'submission-schema.json');
    const icons = require('../tools/lib/app-angaben.js').APP_ANGABEN_DATEIEN.map((d) => path.join('tools', d));
    for (const d of ['tools/source-files.json', ...JSON.parse(fs.readFileSync(path.join(REPO_W, 'tools', 'source-files.json'), 'utf8')).files.map((f) => f.path)]) { const z = path.join(quelle, d); fs.mkdirSync(path.dirname(z), { recursive: true }); fs.copyFileSync(path.join(REPO_W, d), z); }
    for (const d of [ISSUER, rezept, schema, ...module, ...icons]) { fs.mkdirSync(path.dirname(path.join(quelle, d)), { recursive: true }); fs.copyFileSync(path.join(REPO_W, d), path.join(quelle, d)); }
    return fn(quelle, { rezept: path.join(quelle, rezept), schema: path.join(quelle, schema), module: module.map((d) => path.join(quelle, d)), icons: icons.map((d) => path.join(quelle, d)) });
  } finally { fs.rmSync(quelle, { recursive: true, force: true }); }
}
test('[openCoDE-Release·Aussteller] der Anhang ist die gefertigte Datei; SHA256SUMS nennt ihre Prüfsumme; GitHub nimmt dieselbe', () => standMitAussteller((quelle) => mitZiel((ziel) => {
  const r = RV({ quelle, fassung: 'v1.0.1', ziel });
  assert.deepEqual(r.fehler, []);
  const anhang = fs.readFileSync(path.join(ziel, ISSUER), 'utf8');
  assert.equal(F.regionLeer(anhang), false);
  assert.deepEqual(F.fertigMaengel(anhang), []);
  assert.match(anhang, /<title[^>]*>Vivodepot · VC-Issuer<\/title>/);
  const summe = require('node:crypto').createHash('sha256').update(anhang).digest('hex');
  assert.ok(fs.readFileSync(path.join(ziel, 'SHA256SUMS'), 'utf8').includes(summe + '  ' + ISSUER));
  assert.equal(anhang, require('./load-issuer.js').issuerHtml(), 'Byte für Byte die Datei, die auch die Proben laden');
})));

test('[openCoDE-Release·Aussteller·Rot-Beweis] ohne Rezept, ohne Modul, ohne Schema oder mit leerem Modul hält es an und schreibt nichts', () => {
  const haeltAn = (aendern, muster) => standMitAussteller((quelle, orte) => mitZiel((ziel) => {
    aendern(orte);
    const vorher = fs.existsSync(ziel) ? fs.readdirSync(ziel) : [];
    const r = RV({ quelle, fassung: 'v1.0.1', ziel });
    assert.equal(r.fehler.length, 1); assert.match(r.fehler[0], muster);
    assert.deepEqual(fs.existsSync(ziel) ? fs.readdirSync(ziel) : [], vorher);
  }));
  const setzen = (datei, fn) => { const j = JSON.parse(fs.readFileSync(datei, 'utf8')); fn(j); fs.writeFileSync(datei, JSON.stringify(j)); };
  haeltAn((o) => fs.rmSync(o.rezept), /leer oder unvollständig: kein Textsatz, keine Marke, keine Liste verbreiteter Passwörter, keine Liste ähnlicher Buchstaben, kein Nachweis-Kontext, keine Kennung der ausstellenden Institution, keine Laufzeit der Zertifikate, keine Methoden der Anbieterprüfung, kein Erscheinungsbild/);
  haeltAn((o) => fs.rmSync(o.module[0]), /die Datei fehlt/);
  haeltAn((o) => fs.rmSync(o.schema), /submission-schema\.json fehlt/);   // das Schema kommt aus dem Stand, nie aus diesem Baum
  haeltAn((o) => fs.rmSync(o.icons[0]), /leer oder unvollständig: keine Icons/);
  haeltAn((o) => setzen(o.module[0], (j) => { j.texte = {}; }), /Kennungen ohne Text/);
  haeltAn((o) => setzen(o.rezept, (j) => { delete j.nachweisKontext; }), /kein Nachweis-Kontext/);
});

/* ── „Schlüssel teilen“ wird gefertigt angehängt (22.12.2026) ─────────────────────────────────── */
const TEILER = 'vivodepot-schluessel-teilen.html';
const REPO_T = path.join(__dirname, '..');
const F_TEILER = require('../tools/lib/teiler-fertigen.js');
/* Ein Stand wie der öffentliche: die Seite dieses Baums, die Module, das öffentliche Rezept; ohne das Rezept im Modulordner. */
function standMitTeiler(fn) {
  const quelle = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-release-teiler-'));
  try {
    fs.cpSync(R.FIXTURE, quelle, { recursive: true });
    const r = JSON.parse(fs.readFileSync(path.join(REPO_T, F_TEILER.REZEPT_OEFFENTLICH), 'utf8'));
    const module = r.textsaetze.concat([r.erscheinungsbild, r.marke, r.commonPasswords]).map((d) => path.join('tools', d));
    const icons = require('../tools/lib/app-angaben.js').APP_ANGABEN_DATEIEN.map((d) => path.join('tools', d));
    for (const d of [TEILER, F_TEILER.REZEPT_OEFFENTLICH, ...module, ...icons]) { fs.mkdirSync(path.dirname(path.join(quelle, d)), { recursive: true }); fs.copyFileSync(path.join(REPO_T, d), path.join(quelle, d)); }
    return fn(quelle, { rezept: path.join(quelle, F_TEILER.REZEPT_OEFFENTLICH), module: module.map((d) => path.join(quelle, d)), icons: icons.map((d) => path.join(quelle, d)) });
  } finally { fs.rmSync(quelle, { recursive: true, force: true }); }
}
test('[openCoDE-Release·Schlüssel teilen] der Anhang ist die gefertigte Datei; SHA256SUMS nennt ihre Prüfsumme', () => standMitTeiler((quelle) => mitZiel((ziel) => {
  const r = RV({ quelle, fassung: 'v1.0.1', ziel });
  assert.deepEqual(r.fehler, []);
  const anhang = fs.readFileSync(path.join(ziel, TEILER), 'utf8');
  assert.deepEqual(F_TEILER.fertigMaengel(anhang), []);
  assert.match(anhang, /<title[^>]*>Vivodepot · Schlüssel teilen<\/title>/);
  const summe = require('node:crypto').createHash('sha256').update(anhang).digest('hex');
  assert.ok(fs.readFileSync(path.join(ziel, 'SHA256SUMS'), 'utf8').includes(summe + '  ' + TEILER));
  assert.equal(anhang, F_TEILER.gefertigtLesen(null, { rezept: path.join(REPO_T, F_TEILER.REZEPT_OEFFENTLICH) }), 'Byte für Byte der Fertigungsschritt dieses Baums');
})));
test('[openCoDE-Release·Schlüssel teilen·Rot-Beweis] ohne Rezept, ohne Modul oder mit leerem Modul hält es an und schreibt nichts', () => {
  const haeltAn = (aendern, muster) => standMitTeiler((quelle, orte) => mitZiel((ziel) => {
    aendern(orte);
    const vorher = fs.existsSync(ziel) ? fs.readdirSync(ziel) : [];
    const r = RV({ quelle, fassung: 'v1.0.1', ziel });
    assert.equal(r.fehler.length, 1); assert.match(r.fehler[0], muster);
    assert.deepEqual(fs.existsSync(ziel) ? fs.readdirSync(ziel) : [], vorher);
  }));
  const setzen = (datei, fn) => { const j = JSON.parse(fs.readFileSync(datei, 'utf8')); fn(j); fs.writeFileSync(datei, JSON.stringify(j)); };
  haeltAn((o) => fs.rmSync(o.rezept), /leer oder unvollständig: kein Textsatz, keine Marke/);
  haeltAn((o) => fs.rmSync(o.module[0]), /die Datei fehlt/);
  haeltAn((o) => setzen(o.module[0], (j) => { j.texte = {}; }), /Kennungen ohne Text/);
  haeltAn((o) => fs.rmSync(o.icons[0]), /leer oder unvollständig: keine Icons/);
  haeltAn((o) => setzen(o.rezept, (j) => { delete j.schluesselInhaber; }), /die Angabe schluesselInhaber fehlt/);
});
