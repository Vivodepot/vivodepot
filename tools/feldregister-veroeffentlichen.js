#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   feldregister-veroeffentlichen.js — eine Fassung des Feldregisters in das öffentliche Verzeichnis
   ────────────────────────────────────────────────────────────────────────
   Feldregister E1 (Konzept „Verankerung in Datenräumen“, 28.11.2026): Das Register liegt zusätzlich als öffentliches,
   versioniertes Git-Verzeichnis vor, getrennt vom Kanon, ohne interne Dokumente. Je Fassung ein Tag und eine Änderungsliste,
   die sagt, welche Felder und welche Zuordnungen hinzugekommen, geändert oder zurückgezogen sind.

   Dieses Werkzeug baut nichts neu. Es nimmt die Ausgabe des Register-Baus (--quelle), prüft deren Prüfsummen,
   vergleicht sie mit dem Stand, der im Ziel liegt (--ziel, ein Klon des öffentlichen Verzeichnisses), kopiert die Dateien
   hinüber und schreibt CHANGELOG.md, README.md und LICENSE. Tag, Commit und Push macht, wer veröffentlicht, mit git.

   Die Änderungsliste entsteht aus dem Vergleich, nie von Hand:
     Felder       je Kennung (feldregister.json): neu · geändert (welche Angaben) · zurückgezogen (Status deprecated/obsoleted
                  neu gesetzt) · fehlt (stand in der vorigen Fassung und fehlt jetzt; das Register löscht nie, also ein Befund)
     Zuordnungen  je Schlüssel subject_id, predicate_id, predicate_modifier, object_id (feldregister.sssom.tsv):
                  neu · geändert (welche Spalten) · entfallen
   Gegenprobe: `diff` der beiden SSSOM-Dateien zeigt dieselben Zeilen.

   Lizenz: wie die Register-Daten selbst, CC0-1.0 für Kennungen, Beschriftungen, Status, Nachfolger und Adressen
   (Quelle: tools/lib/feldregister-adressen.js, LIZENZ; U2-ADR-490). Codelisten Dritter stehen nicht im Verzeichnis.

   Aufruf:
     node tools/feldregister-veroeffentlichen.js --quelle <ausgabe des register-baus> --ziel <klon des verzeichnisses>
     node tools/feldregister-veroeffentlichen.js --pruefen --quelle … --ziel …   → nur vergleichen, nichts schreiben
     node tools/feldregister-veroeffentlichen.js                                → gegen die Fixtures im Repo (Probe), schreibt
                                                                                    in ein Wegwerf-Verzeichnis
   ════════════════════════════════════════════════════════════════════════ */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const sssom = require('./lib/feldregister-sssom.js');
const adressen = require('./lib/feldregister-adressen.js');

const REPO = path.join(__dirname, '..');
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'feldregister-veroeffentlichen');
const FASSUNGEN_PFAD = path.join(__dirname, 'feldregister-fassungen.json');

const JSON_DATEI = 'feldregister.json';
/* Die Dateien einer Fassung. conceptmap-*.json kommen hinzu, soweit die Quelle sie trägt. */
const FESTE_DATEIEN = Object.freeze([JSON_DATEI, JSON_DATEI + '.sha256', 'feldregister.jsonld',
  sssom.SSSOM_DATEI, sssom.SSSOM_PRUEFSUMME, sssom.PDF_DATEI]);
const PFLICHT = Object.freeze([JSON_DATEI, JSON_DATEI + '.sha256', sssom.SSSOM_DATEI, sssom.SSSOM_PRUEFSUMME]);
const ZURUECKGEZOGEN = Object.freeze(['deprecated', 'obsoleted']);
const SSSOM_SCHLUESSEL = Object.freeze(['subject_id', 'predicate_id', 'predicate_modifier', 'object_id']);

function dateienDerQuelle(quelle) {
  const fehlt = PFLICHT.filter((d) => !fs.existsSync(path.join(quelle, d)));
  if (fehlt.length) throw new Error('feldregister-veroeffentlichen: in ' + quelle + ' fehlt ' + fehlt.join(', ') + ' — erst das Register in dieses Verzeichnis bauen');
  const karten = fs.readdirSync(quelle).filter((d) => /^conceptmap-[a-z0-9-]+-r[45]\.json$/.test(d)).sort();
  return [...FESTE_DATEIEN.filter((d) => fs.existsSync(path.join(quelle, d))), ...karten];
}

/** Prüft jede .sha256 der Quelle gegen die Bytes ihrer Datei. Wirft beim ersten Abweichen. */
function pruefsummenPruefen(quelle, dateien) {
  for (const d of dateien.filter((x) => x.endsWith('.sha256'))) {
    const [hex, name] = fs.readFileSync(path.join(quelle, d), 'utf8').trim().split(/\s+/);
    const ist = crypto.createHash('sha256').update(fs.readFileSync(path.join(quelle, name))).digest('hex');
    if (ist !== hex) throw new Error('feldregister-veroeffentlichen: ' + d + ' passt nicht zu ' + name + ' (' + ist + ' statt ' + hex + ')');
  }
}

function jsonLesen(p) { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; }
function sssomLesen(p) { return fs.existsSync(p) ? sssom.sssomLesen(fs.readFileSync(p, 'utf8')) : null; }

/** Vergleich der Felder je Kennung. */
function felderVergleichen(vorher, nachher) {
  const alt = new Map((vorher ? vorher.felder : []).map((f) => [f.kennung, f]));
  const neu = new Map(nachher.felder.map((f) => [f.kennung, f]));
  const e = { neu: [], geaendert: [], zurueckgezogen: [], fehlt: [] };
  for (const [k, f] of neu) {
    const a = alt.get(k);
    if (!a) { e.neu.push(k); continue; }
    const angaben = [...new Set([...Object.keys(a), ...Object.keys(f)])].filter((s) => JSON.stringify(a[s]) !== JSON.stringify(f[s])).sort();
    if (!angaben.length) continue;
    if (ZURUECKGEZOGEN.includes(f.status) && !ZURUECKGEZOGEN.includes(a.status)) e.zurueckgezogen.push({ kennung: k, status: f.status, nachfolger: f.nachfolger || null });
    else e.geaendert.push({ kennung: k, angaben });
  }
  for (const k of alt.keys()) if (!neu.has(k)) e.fehlt.push(k);
  for (const l of Object.values(e)) l.sort((x, y) => String(x.kennung || x) < String(y.kennung || y) ? -1 : 1);
  return e;
}

/** Vergleich der Zuordnungen je Schlüssel. */
function zuordnungenVergleichen(vorher, nachher) {
  const schluessel = (z) => SSSOM_SCHLUESSEL.map((s) => z[s] || '').filter(Boolean).join(' ');
  const alt = new Map((vorher ? vorher.zeilen : []).map((z) => [schluessel(z), z]));
  const neu = new Map(nachher.zeilen.map((z) => [schluessel(z), z]));
  const e = { neu: [], geaendert: [], entfallen: [] };
  for (const [k, z] of neu) {
    const a = alt.get(k);
    if (!a) { e.neu.push(k); continue; }
    const spalten = sssom.SPALTEN.filter((s) => (a[s] || '') !== (z[s] || ''));
    if (spalten.length) e.geaendert.push({ schluessel: k, spalten });
  }
  for (const k of alt.keys()) if (!neu.has(k)) e.entfallen.push(k);
  e.neu.sort(); e.entfallen.sort(); e.geaendert.sort((x, y) => x.schluessel < y.schluessel ? -1 : 1);
  return e;
}

function fassungsAbschnitt(fassung, felder, zuordnungen, ersteFassung) {
  const z = [];
  z.push('## ' + fassung.datum + ' (core ' + fassung.kern + ')', '');
  if (ersteFassung) z.push('First edition in this repository.', '');
  const liste = (titel, eintraege, form) => {
    z.push('### ' + titel + ' (' + eintraege.length + ')', '');
    if (!eintraege.length) { z.push('None.', ''); return; }
    for (const x of eintraege) z.push('- ' + form(x));
    z.push('');
  };
  liste('Fields added', felder.neu, (k) => '`' + k + '`');
  liste('Fields changed', felder.geaendert, (x) => '`' + x.kennung + '`: ' + x.angaben.join(', '));
  liste('Fields withdrawn', felder.zurueckgezogen, (x) => '`' + x.kennung + '`: ' + x.status + (x.nachfolger ? ', replaced by `' + x.nachfolger + '`' : ''));
  liste('Mappings added', zuordnungen.neu, (k) => '`' + k + '`');
  liste('Mappings changed', zuordnungen.geaendert, (x) => '`' + x.schluessel + '`: ' + x.spalten.join(', '));
  liste('Mappings removed', zuordnungen.entfallen, (k) => '`' + k + '`');
  return z.join('\n');
}

const CHANGELOG_KOPF = '# Changelog\n\nOne section per edition, newest first. Generated by comparing each edition with the previous one'
  + ' (fields by identifier in `' + JSON_DATEI + '`, mappings by subject_id, predicate_id, predicate_modifier and object_id in `'
  + sssom.SSSOM_DATEI + '`). Do not edit by hand.\n';

function changelogSchreiben(alt, abschnitt, fassung) {
  const rumpf = alt ? alt.slice(alt.indexOf('\n## ') >= 0 ? alt.indexOf('\n## ') + 1 : alt.length) : '';
  if (rumpf.startsWith('## ' + fassung.datum + ' ')) throw new Error('feldregister-veroeffentlichen: Fassung ' + fassung.datum + ' steht schon in CHANGELOG.md');
  return CHANGELOG_KOPF + '\n' + abschnitt + (rumpf ? '\n' + rumpf : '');
}

function readme(fassung, dateien) {
  const f = jsonLesen(FASSUNGEN_PFAD) || {};
  const doi = f.conceptDoi ? 'https://doi.org/' + f.conceptDoi : null;
  return [
    '# field-registry',
    '',
    'Stable identifiers for personal data fields, with mappings to other standards. Each field has an ASCII identifier',
    'that is not translated (the meaning is in the labels per language), labels, a status (permanent, deprecated,',
    'obsoleted) and a successor where the status is obsoleted (optional where deprecated). Withdrawn identifiers stay',
    'in the registry and are never deleted.',
    '',
    'Current edition: ' + fassung.datum + ' (core ' + fassung.kern + '). Each edition is a git tag (`' + tagName(fassung) + '`);',
    '`CHANGELOG.md` lists, per edition, the fields that were added, changed or withdrawn and the mappings that were',
    'added, changed or removed.',
    '',
    '## Files',
    '',
    ...dateien.map((d) => '- `' + d + '`'),
    '',
    'Mappings follow SSSOM ' + sssom.STANDARD.fassung + ' (' + sssom.STANDARD.quelle + '). Checksums use the output format of',
    '`shasum -a 256`; check them with `shasum -a 256 -c <file>.sha256`.',
    '',
    'Web view: ' + new URL('..', adressen.ADRESS_BASIS).href + ' · Per-field addresses: ' + adressen.ADRESS_BASIS + '<identifier>',
    ...(doi ? ['', 'Archived editions with DOI: ' + doi] : []),
    '',
    '## Licence',
    '',
    adressen.LIZENZ.spdx + ' (' + adressen.LIZENZ.url + ') for ' + 'identifiers, labels, status, successors, addresses and mappings'
      + '. Code lists of third parties are not part of this repository.',
    '',
    '## Maintainer',
    '',
    'Published by ' + adressen.HERAUSGEBER + '. The registry is meant to move to a neutral steward later; identifiers',
    'will stay the same, and the current addresses will keep working (permanent redirect).',
    '',
    'Generated from the Vivodepot field catalogue for each edition. Do not edit by hand.',
    '',
  ].join('\n');
}

function lizenzDatei() {
  return 'SPDX-License-Identifier: ' + adressen.LIZENZ.spdx + '\n\n' + adressen.LIZENZ.url + '\n\n'
    + 'Applies to identifiers, labels, status, successors, addresses and mappings in this repository.'
    + ' Code lists of third parties are not part of this repository.\n';
}

/** Der Tag einer Fassung, so im README genannt; setzen muss ihn, wer veröffentlicht. */
function tagName(fassung) { return 'edition-' + fassung.datum; }

/** Der ganze Lauf. Ergebnis: { fassung, felder, zuordnungen, dateien, geschrieben } */
function veroeffentlichen({ quelle, ziel, nurPruefen = false }) {
  const dateien = dateienDerQuelle(quelle);
  pruefsummenPruefen(quelle, dateien);
  const nachherJson = jsonLesen(path.join(quelle, JSON_DATEI));
  const fassung = nachherJson.fassung;
  if (!fassung || !/^\d{4}-\d{2}-\d{2}$/.test(fassung.datum) || !fassung.kern) throw new Error('feldregister-veroeffentlichen: ' + JSON_DATEI + ' trägt keine Fassung {datum, kern}');
  const vorherJson = jsonLesen(path.join(ziel, JSON_DATEI));
  const felder = felderVergleichen(vorherJson, nachherJson);
  const zuordnungen = zuordnungenVergleichen(sssomLesen(path.join(ziel, sssom.SSSOM_DATEI)), sssomLesen(path.join(quelle, sssom.SSSOM_DATEI)));
  if (felder.fehlt.length) throw new Error('feldregister-veroeffentlichen: Kennungen fehlen gegenüber der vorigen Fassung (das Register löscht nie): ' + felder.fehlt.join(', '));
  if (vorherJson && vorherJson.fassung && vorherJson.fassung.datum >= fassung.datum) throw new Error('feldregister-veroeffentlichen: Fassung ' + fassung.datum + ' ist nicht jünger als die im Ziel (' + vorherJson.fassung.datum + ')');
  const abschnitt = fassungsAbschnitt(fassung, felder, zuordnungen, !vorherJson);
  const geschrieben = [];
  if (!nurPruefen) {
    fs.mkdirSync(ziel, { recursive: true });
    const altCl = fs.existsSync(path.join(ziel, 'CHANGELOG.md')) ? fs.readFileSync(path.join(ziel, 'CHANGELOG.md'), 'utf8') : null;
    const changelog = changelogSchreiben(altCl, abschnitt, fassung);
    for (const d of dateien) { fs.copyFileSync(path.join(quelle, d), path.join(ziel, d)); geschrieben.push(d); }
    fs.writeFileSync(path.join(ziel, 'CHANGELOG.md'), changelog); geschrieben.push('CHANGELOG.md');
    fs.writeFileSync(path.join(ziel, 'README.md'), readme(fassung, dateien)); geschrieben.push('README.md');
    fs.writeFileSync(path.join(ziel, 'LICENSE'), lizenzDatei()); geschrieben.push('LICENSE');
  }
  return { fassung, felder, zuordnungen, dateien, abschnitt, geschrieben };
}

function main(argv) {
  const wert = (f) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : null; };
  let quelle = wert('--quelle');
  let ziel = wert('--ziel');
  let probeZiel = null;
  if (!quelle && !ziel) {
    probeZiel = fs.mkdtempSync(path.join(os.tmpdir(), 'feldregister-veroeffentlichen-'));
    ziel = probeZiel;
    fs.cpSync(path.join(FIXTURE, 'vorher'), ziel, { recursive: true });
    quelle = path.join(FIXTURE, 'nachher');
    console.log('[feldregister-veroeffentlichen] Probe gegen die Fixtures, Ziel ' + ziel + ' (danach entfernt)');
  } else if (!quelle || !ziel) {
    console.error('feldregister-veroeffentlichen: --quelle und --ziel gehören zusammen.');
    return 2;
  }
  try {
    const r = veroeffentlichen({ quelle: path.resolve(quelle), ziel: path.resolve(ziel), nurPruefen: argv.includes('--pruefen') });
    console.log('[feldregister-veroeffentlichen] Fassung ' + r.fassung.datum + ' (core ' + r.fassung.kern + '): Felder +' + r.felder.neu.length
      + ' ~' + r.felder.geaendert.length + ' zurückgezogen ' + r.felder.zurueckgezogen.length + '; Zuordnungen +' + r.zuordnungen.neu.length
      + ' ~' + r.zuordnungen.geaendert.length + ' −' + r.zuordnungen.entfallen.length
      + (r.geschrieben.length ? '; geschrieben: ' + r.geschrieben.join(', ') + '; danach im Ziel: git tag ' + tagName(r.fassung) : '; nichts geschrieben (--pruefen)'));
    return 0;
  } catch (e) {
    console.error(e.message);
    return 1;
  } finally {
    if (probeZiel) fs.rmSync(probeZiel, { recursive: true, force: true });
  }
}

module.exports = { tagName, veroeffentlichen, felderVergleichen, zuordnungenVergleichen, fassungsAbschnitt, changelogSchreiben, readme, FESTE_DATEIEN };
if (require.main === module) process.exit(main(process.argv.slice(2)));
