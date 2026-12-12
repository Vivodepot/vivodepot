'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Zuordnung vorschlagen und Würdigung im Register (07.12.2026)
   ────────────────────────────────────────────────────────────────────────
   tools/zuordnung-vorschlag-pruefen.js prüft einen Zuordnungs-Vorschlag von außen (Beitrag der Art „zuordnung“) mit derselben
   Prüfung wie den Bestand (tools/zuordnungen-pruefen.js) und dem, was nur ein Vorschlag haben kann: Hülle, unbekannte Kennung,
   schon im Register, Widerspruch zum Bestand. Genannt wird nur, wer zugestimmt hat: ein Name oder eine ORCID nur mit nennungAm,
   sonst „extern“. Im Register steht je Zuordnung author_id/author_label und creator_id (das Register als Stelle), in der
   SSSOM-Tabelle und im JSON-LD gleich. Den Registerbau (creator_id im Kopf, mitwirkende.json, Knopf auf den Seiten) prüft eine
   eigene Probe, die mit dem Ausgabebetrieb drinnen bleibt; diese Probe lädt nur, was hinausgeht.
   Rot-Beweise: je Befund eine erfundene Einreichung unter tests/fixtures/zuordnungen-pruefen/vorschlag/.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const V = require('../tools/zuordnung-vorschlag-pruefen.js');
const Z = require('../tools/zuordnungen-pruefen.js');
const S = require('../tools/lib/feldregister-sssom.js');
const A = require('../tools/lib/feldregister-adressen.js');

const lesen = (n) => JSON.parse(fs.readFileSync(path.join(V.FIXTURES_ORDNER, n), 'utf8'));
const umgebung = () => ({ ...V.fixtureUmgebung(), kennungen: V.kennungenLesen() });
const arten = (r) => [...new Set(r.befunde.map((b) => b.art))].sort();

test('[Vorschlag·Selbsttest] jede Fixture liefert genau ihre Befund-Arten; die gültige ist ohne Befund', () => {
  assert.ok(Object.keys(V.FIXTURES_ERWARTUNG).length >= 9, 'Positivkontrolle: Fixtures');
  for (const [datei, erwartet] of Object.entries(V.FIXTURES_ERWARTUNG)) {
    assert.deepEqual(arten(V.zuordnungVorschlagPruefen(lesen(datei), umgebung())), erwartet, datei);
  }
});

test('[Vorschlag·Nennung] mit Zustimmung ORCID, Name und Tag; ohne Zustimmung „extern“ — die Zeile besteht die Bestandsprüfung', () => {
  const mit = V.alsZeilen(lesen('gueltig.json'))[0];
  assert.equal(mit.vorgeschlagenVon, 'https://orcid.org/0000-0002-1825-0097');
  assert.equal(mit.vorgeschlagenVonName, 'Erika Beispiel');
  assert.equal(mit.nennungAm, '2026-12-07');
  assert.equal(mit.stufe, 'vorgeschlagen');
  assert.deepEqual(Z.formatMaengel(mit), []);
  const ohne = V.alsZeilen(lesen('gueltig-ohne-nennung.json'))[0];
  assert.equal(ohne.vorgeschlagenVon, Z.EXTERN);
  assert.ok(!('nennungAm' in ohne) && !('vorgeschlagenVonName' in ohne), 'ohne Zustimmung kein Name');
  assert.deepEqual(Z.formatMaengel(ohne), []);
});

test('[Vorschlag·Rot-Beweis·Bestandsprüfung] Name ohne Tag, Tag ohne Genannte, Name neben der Redaktion sind Formatfehler', () => {
  const zeile = () => ({ ...V.alsZeilen(lesen('gueltig.json'))[0] });
  let z = zeile(); z.vorgeschlagenVon = 'Erika Beispiel'; delete z.vorgeschlagenVonName;
  assert.deepEqual(Z.formatMaengel(z), [], 'bloßer Name mit Tag ist erlaubt');
  delete z.nennungAm;
  assert.match(Z.formatMaengel(z).join(), /ohne nennungAm/);
  z = zeile(); z.vorgeschlagenVon = Z.EXTERN; delete z.vorgeschlagenVonName;
  assert.match(Z.formatMaengel(z).join(), /nennungAm ohne genannte/);
  z = zeile(); z.vorgeschlagenVon = Z.REDAKTION; delete z.nennungAm;
  assert.match(Z.formatMaengel(z).join(), /vorgeschlagenVonName nur zu ORCID oder ROR/);
  z = zeile(); z.vorgeschlagenVon = 'https://beispiel.invalid/ich';
  assert.match(Z.formatMaengel(z).join(), /weder/);
});

test('[Vorschlag·Würdigung] SSSOM und JSON-LD tragen author_id, author_label und creator_id aus derselben Zeile', () => {
  const zeile = { kennung: 'identity.givenName', datensatz: 'vcard-4', ziel: 'http://www.w3.org/2006/vcard/ns#given-name', fassung: '4.0', grad: 'exakt',
    stufe: 'aufgenommen', begruendung: 'erfunden', vorgeschlagenVon: 'https://orcid.org/0000-0002-1825-0097', vorgeschlagenVonName: 'Erika Beispiel',
    nennungAm: '2026-12-07', bestaetigtVon: '', datum: '2026-12-07' };
  const s = S.sssomZeile(zeile, { kern: 'v1' }, { quellen: [] });
  assert.equal(s.author_id, 'orcid:0000-0002-1825-0097');
  assert.equal(s.author_label, 'Erika Beispiel');
  assert.equal(S.ausCurie(s.creator_id, S.PRAEFIXE), A.REGISTER_STELLE);
  const ld = A.urheberJsonld(zeile);
  assert.equal(ld['sssom:author_id']['@id'], 'https://orcid.org/0000-0002-1825-0097');
  assert.equal(ld['sssom:author_label'], 'Erika Beispiel');
  assert.equal(ld['sssom:creator_id']['@id'], A.REGISTER_STELLE);
  assert.equal(A.urheberJsonld({ vorgeschlagenVon: Z.EXTERN })['sssom:author_label'], Z.EXTERN, 'ohne Nennung kein Name');
  // Die Spalte „erfasst“ trägt bis zum freigegebenen Wortlaut den bisherigen Text (Entscheid 07.12.2026), keine Herkunft des Vorschlags.
  assert.doesNotMatch(A.pruefstand({ ...zeile, stufe: 'aufgenommen' }).de, /Vorschlag/);
  const extern = A.pruefstand({ stufe: 'aufgenommen', vorgeschlagenVon: Z.EXTERN, datum: '2026-12-07' });
  assert.match(extern.de, /der Vivodepot-Redaktion/);
  assert.doesNotMatch(extern.de + extern.en, /Vorschlag|proposal|extern/);
});

test('[Vorschlag·Ausgabe] der Prüfbericht ist ein PDF; eine Einreichung ohne Lizenz-Zustimmung hat Befunde', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zuordnung-vorschlag-'));
  try {
    const pdf = path.join(tmp, 'bericht.pdf');
    const r = V.zuordnungVorschlagPruefen(lesen('gueltig.json'), umgebung());
    fs.writeFileSync(pdf, V.berichtPdf({ quelle: 'gueltig.json', ergebnis: r }));
    assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString('latin1'), '%PDF-');
    const rot = V.zuordnungVorschlagPruefen(lesen('ohne-lizenz.json'), umgebung());
    assert.ok(rot.befunde.length > 0);
    fs.writeFileSync(path.join(tmp, 'rot.pdf'), V.berichtPdf({ quelle: 'ohne-lizenz.json', ergebnis: rot }));
    assert.match(V.huelleMaengel({ ...lesen('gueltig.json'), kontakt: 'a@b.invalid' }).join(), /kontakt gehört nicht/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('[Vorschlag·Hülle·Eine Form] die Hülle ist die Beitragsdatei des Studios (format, lizenzen[]); die alte Form „lizenz“ fällt auf', () => {
  const gut = lesen('gueltig.json');
  assert.equal(gut.format, 'vivodepot-beitrag@1');
  assert.ok(Array.isArray(gut.lizenzen));
  assert.deepEqual(V.huelleMaengel(gut), []);
  const alt = { ...gut, lizenz: gut.lizenzen[0] };
  delete alt.lizenzen; delete alt.format;
  assert.deepEqual(V.huelleMaengel(alt), ['format ist nicht vivodepot-beitrag@1', 'Lizenz CC0-1.0 fehlt (das Feldregister steht unter CC0)', 'der Lizenz ist nicht zugestimmt']);
});
