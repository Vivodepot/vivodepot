#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   opencode-release-vorbereiten.js — die Anhänge für ein GitLab-Release auf openCoDE, und die Befehle dazu
   ────────────────────────────────────────────────────────────────────────────
   WOZU (01.10.2026, openCoDE-Badges). Die Prüfung PACKAGES zählt Container-Tags, Pakete und Releases mit Anhang. Ein
   Release zu einem Fassungs-Tag mit den eigenständigen Anwendungsdateien als Paket und als Release-Link erfüllt sie und
   gibt Lesenden die Dateien der Fassung an einem Ort.

   WAS ES TUT: Aus einem Ordner mit dem Stand des Fassungs-Tags (Checkout des öffentlichen Repos) legt es in `--ziel`
     · die Anwendungsdateien (ANHAENGE), kopiert; die Seiten neben dem Kern gefertigt (GEFERTIGT, 22.12.2026): im Repo stehen ihre
       Icons in Modulen, beim Aussteller und bei „Schlüssel teilen“ auch Texte, Gestaltung und Marke. Bliebe eine leer, hält das Werkzeug an,
     · `SHA256SUMS` über sie,
     · `release.json` (Name, Tag, Beschreibung aus docs/release-notes/<fassung>.md, sonst aus dem CHANGELOG-Abschnitt der
       Fassung, Links auf die Paketdateien) und `github-release.md` mit genau derselben Beschreibung,
   und gibt die Befehle aus: Hochladen in die Generic Package Registry, dann das Release anlegen; danach den Befehl für das
   GitHub-Release mit denselben Anhängen (gh release create … --latest, seit 08.11.2026).

   VORAB gibt es die vier Befehle für den signierten Stand aus (git commit -S, git tag -s, git verify-commit, git tag -v),
   die im öffentlichen Klon vor dem Push auf GitHub laufen (Entscheidung 01.10.2026; Prüfung des Tags:
   tools/oeffentlich-tag-signieren.js). Es liest dafür keinen Schlüssel und keinen Pfad.

   WAS ES NICHT TUT: Es lädt nichts hoch und kennt kein Token. Die Befehle lesen das Token aus der Umgebungsvariable
   `OPENCODE_TOKEN` der Person, die sie ausführt — es steht in keiner Datei und in keiner Ausgabe.

   Aufruf:
     node tools/opencode-release-vorbereiten.js --quelle <ordner> --fassung v1.0.843 --ziel <ordner>
     ohne Argumente: Trockenlauf gegen tests/fixtures/opencode-release-quelle (schreibt nichts, gibt die Befehle aus)
   Exit 1, wenn eine Anlage fehlt, die Fassung keinen CHANGELOG-Abschnitt hat oder das Format nicht stimmt.
   ════════════════════════════════════════════════════════════════════════════ */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { fertigText } = require('./lib/app-angaben.js');
const { kernMitBibliotheken, wieAusgeliefert, plaetze } = require('./lib/bibliotheken-einsetzen.js');

const HOST = 'https://gitlab.opencode.de';
const PROJEKT_ID = 10391;   // vivodepot/vivodepot — nachsehen: GET <HOST>/api/v4/projects/vivodepot%2Fvivodepot
const PAKET = 'vivodepot';
const ANHAENGE = Object.freeze([
  'vivodepot.html', 'vivodepot.html.sha256', 'vivodepot-lesen.html', 'vivodepot-schluessel-teilen.html',
  'vivodepot-vc-issuer.html', 'vivodepot.sbom.cdx.json',
]);
const FIXTURE = path.join(__dirname, '..', 'tests', 'fixtures', 'opencode-release-quelle');
const ISSUER = 'vivodepot-vc-issuer.html';
const { issuerFertigen, fertigMaengel, rezeptFinden } = require('./lib/issuer-fertigen.js');
const { SCHEMA_PFAD } = require('./lib/schemata-einsetzen.js');
/* Der Aussteller aus dem Stand des Tags, mit Modulen und Schema desselben Stands. Das Rezept ist das des Stands; der öffentliche Stand trägt es
   unter tools/lib/issuer-rezept-oeffentlich.json (gleicher Inhalt, gehalten von tests/issuer-aus-modulen.test.js). Eine ältere Fassung ohne
   Regionen geht unverändert durch. */
const ISSUER_REZEPT_OEFFENTLICH = path.join('tools', 'lib', 'issuer-rezept-oeffentlich.json');
function issuerAnhang(quelle) {
  const roh = fs.readFileSync(path.join(quelle, ISSUER), 'utf8');
  const modulOrdner = path.join(quelle, 'tools');
  const oeffentlich = path.join(quelle, ISSUER_REZEPT_OEFFENTLICH);
  const rezept = rezeptFinden(modulOrdner) || (fs.existsSync(oeffentlich) ? oeffentlich : undefined);
  const text = issuerFertigen(roh, { rezept, modulOrdner, schemaOrdner: path.join(quelle, SCHEMA_PFAD) });
  const maengel = fertigMaengel(text);
  if (maengel.length) throw new Error(ISSUER + ' wäre leer oder unvollständig: ' + maengel.join(', '));
  return Buffer.from(text);
}
/* „Schlüssel teilen“ ebenso: Rezept und Module des Stands, öffentlich das Rezept in tools/lib. */
const TEILER = 'vivodepot-schluessel-teilen.html';
const TF = require('./lib/teiler-fertigen.js');
function teilerAnhang(quelle) {
  const modulOrdner = path.join(quelle, 'tools'), oeffentlich = path.join(quelle, TF.REZEPT_OEFFENTLICH);
  const rezept = TF.rezeptFinden(modulOrdner) || (fs.existsSync(oeffentlich) ? oeffentlich : undefined);
  const text = TF.fertigen(fs.readFileSync(path.join(quelle, TEILER), 'utf8'), { rezept, modulOrdner });
  const maengel = TF.fertigMaengel(text);
  if (maengel.length) throw new Error(TEILER + ' wäre leer oder unvollständig: ' + maengel.join(', '));
  return Buffer.from(text);
}
/* Die Lese-App (23.12.2026): derselbe Bauschritt wie im Register (leseFertigen), mit Ab-Werk-Listen, Modulen und Bibliotheken des Stands.
   Öffentlich gilt das öffentliche Rezept mit den Gegenstücken (standQuelle in tools/lib/lese-fertigen.js). Die Bytes bleiben die der ausgelieferten Datei (tests/lese-app-anlage-wie-ausgeliefert.test.js).
   Eine ältere Fassung, deren Ab-Werk-Listen noch im Text stehen, geht wie bisher mit ihren Icons hinaus. */
const LESEN = 'vivodepot-lesen.html';
function leseAnhang(quelle) {
  const L = require('./lib/lese-fertigen.js');
  const roh = fs.readFileSync(path.join(quelle, LESEN), 'utf8');
  if (!require('./lib/ab-werk-listen.js').zustand(roh).leer.length) return null;
  return Buffer.from(L.leseFertigen(roh, { pflicht: true, quelle: L.standQuelle(quelle) }), 'utf8');
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/* Der Inhalt einer Anlage aus einem Stand: gefertigte Stücke (GEFERTIGT) aus den Modulen dieses Stands, alle übrigen die Datei selbst.
   Derselbe Stand gibt immer dieselben Bytes; wer eine Anlage mit dem Tag vergleicht, ruft dies auf einem Abzug des Tags auf.
   Gefertigt sind die Seiten neben dem Kern, mit ihren Icons (tools/lib/app-angaben.js). Eine ältere Fassung geht unverändert durch.
   Jede Anwendung geht mit eingesetzten Fremdbibliotheken aus demselben Stand hinaus (U2-ADR-536), auch der Kern; `<datei>.html.sha256`
   nennt darum die Prüfsumme der Anlage daneben, nicht die der Quelldatei. */
const GEFERTIGT = Object.freeze(ANHAENGE.filter((n) => n.endsWith('.html') && n !== 'vivodepot.html'));
const anhangInhalt = (quelle, name) => {
  if (name === ISSUER) return issuerAnhang(quelle);   // Texte, Gestaltung, Marke und Icons
  if (name === TEILER) return teilerAnhang(quelle);
  const lese = name === LESEN ? leseAnhang(quelle) : null;
  if (lese) return lese;
  const inhalt = fs.readFileSync(path.join(quelle, name));
  const m = /^(.+\.html)\.sha256$/.exec(name);
  if (m && fs.existsSync(path.join(quelle, m[1])) && plaetze(fs.readFileSync(path.join(quelle, m[1]), 'utf8')).length) {
    return Buffer.from(sha256(anhangInhalt(quelle, m[1])) + '  ' + m[1] + '\n', 'utf8');
  }
  if (!name.endsWith('.html')) return inhalt;
  // Der Kern trägt dazu die Ab-Werk-Listen dieses Stands: Die Anlage ist die Kern-Zeile der Fassung in SECURITY.md.
  const setzen = name === 'vivodepot.html' ? wieAusgeliefert : kernMitBibliotheken;
  const text = setzen(inhalt.toString('utf8'), { ordner: path.join(quelle, 'bibliotheken'), repo: quelle });
  const fertig = GEFERTIGT.includes(name) ? fertigText(text, name, { toolsOrdner: path.join(quelle, 'tools') }) : text;
  return fertig === inhalt.toString('utf8') ? inhalt : Buffer.from(fertig, 'utf8');
};

/* Der Abschnitt „## [v1.0.843] – …“ bis zur nächsten Fassungs-Überschrift, ohne die Überschrift selbst. */
function changelogAbschnitt(text, fassung) {
  const zeilen = String(text).split('\n');
  const kopf = zeilen.findIndex((z) => z.startsWith('## [' + fassung + ']'));
  if (kopf < 0) return null;
  let ende = zeilen.findIndex((z, i) => i > kopf && /^## \[/.test(z));
  if (ende < 0) ende = zeilen.length;
  const inhalt = zeilen.slice(kopf + 1, ende).join('\n').trim();
  return inhalt || null;
}

/* Die vier Befehle für den signierten Stand (Entscheidung 01.10.2026): im öffentlichen Klon, vor dem Push auf GitHub, mit
   der eigenen git-Konfiguration der Schlüsselhalterin. Kein Schlüssel, kein Pfad — git signiert und prüft selbst. */
function signierBefehle(fassung) {
  const kern = 'v' + String(fassung).replace(/^v1\.0\./, '');
  return [
    `git commit -S -m "Vivodepot v1.0 (Kern ${kern})"`,
    `git tag -s ${fassung} -m "Vivodepot ${fassung}"`,
    'git verify-commit HEAD',
    `git tag -v ${fassung}`,
  ];
}

/* PFLICHTHINWEISE (04.10.2026, Befund LOINC-PFLICHTHINWEIS-DOWNLOADSTELLEN): ein Release bietet vivodepot.html zum
   Herunterladen an — die LOINC-Lizenz verlangt ihren Hinweis „on the same Internet page from which the product is available
   for download“, SNOMED (GPS, CC BY-ND 4.0) die Namensnennung. Wörtlich aus code-listen/wortlaut/ DIESES Repos (nicht aus dem
   Tag-Checkout: so trägt auch der Nachtrag für eine ältere Fassung den heutigen, gegen die Quelle geprüften Wortlaut). */
const PFLICHTHINWEISE = Object.freeze([
  ['LOINC', 'code-listen/wortlaut/LOINC_short_license.txt'],
  ['SNOMED CT', 'code-listen/wortlaut/snomed-gps-hinweis.txt'],
]);
function mitPflichthinweisen(beschreibung, repo = path.join(__dirname, '..')) {
  return beschreibung + PFLICHTHINWEISE.map(([titel, datei]) => '\n\n### ' + titel + '\n\n' + fs.readFileSync(path.join(repo, datei), 'utf8')).join('');
}

/* RELEASE-NOTES (16.10.2026). Bis v930 trug das openCoDE-Release den deutschen CHANGELOG-Abschnitt; die geprüften Notes
   (Deutsch und Englisch) wurden danach von Hand eingesetzt, auf openCoDE wie auf GitHub. Jetzt liegen sie im Stand des Tags unter
   docs/release-notes/<fassung>.md, und openCoDE und GitHub lesen dieselbe Datei. Fehlt sie (ältere Fassungen), gilt wie bisher
   der CHANGELOG-Abschnitt. Die Datei trägt nur die Notes: den Satz zu SHA256SUMS und die Pflichthinweise hängt dieses Werkzeug an,
   beides doppelt wäre ein Fehler, ebenso eine fehlende Sprache. Probe: tests/opencode-release-vorbereiten.test.js, [Release·Notes]. */
const NOTES_ORDNER = 'docs/release-notes';
const NOTES_AB = 931;
const SPRACHEN = Object.freeze(['## Deutsch', '## English']);
const PRUEFSUMMEN_SATZ = Object.freeze({
  de: 'Prüfsummen (SHA-256) der Anhänge in `SHA256SUMS`.',
  en: 'SHA-256 checksums of the attachments are in `SHA256SUMS`.',
});
const LIZENZ_KOPF = '---\n\n## Lizenzhinweise / License notices\n\nPflichthinweise der Rechteinhaber, auf Englisch. / Required notices of the rights holders.';
/* Rein: die Notes prüfen. Liefert die Liste der Fehler (leer = gut). `wortlaute` sind die Pflichthinweis-Texte. */
function notesPruefen(text, wortlaute = []) {
  const fehler = [];
  for (const s of SPRACHEN) if (!new RegExp('^' + s + '\\s*$', 'm').test(text)) fehler.push('Release-Notes ohne Abschnitt „' + s + '“');
  if (/SHA256SUMS/.test(text)) fehler.push('Release-Notes nennen SHA256SUMS — den Satz hängt das Werkzeug an');
  for (const w of wortlaute) {
    const anfang = String(w).trim().slice(0, 60);
    if (anfang && text.includes(anfang)) fehler.push('Release-Notes tragen schon einen Pflichthinweis — den hängt das Werkzeug an');
  }
  return fehler;
}
/* Rein: die Notes vor die zwei Sprachfassungen des Prüfsummen-Satzes setzen, je ans Ende ihres Sprachabschnitts. */
function notesMitPruefsummen(text) {
  const t = String(text).trim();
  const en = t.indexOf(SPRACHEN[1]);
  const deTeil = t.slice(0, en).replace(/\s*(---\s*)?$/, '');
  const enTeil = t.slice(en).trim();
  return deTeil + '\n\n' + PRUEFSUMMEN_SATZ.de + '\n\n---\n\n' + enTeil + '\n\n' + PRUEFSUMMEN_SATZ.en;
}

/* RELEASE-KOPF (06.12.2026): jedes Release sagt in seinem Namen, was neu ist, und nennt am Anfang jeder
   Sprache das Wichtigste und den Link zum Öffnen. Beides entsteht aus den geprüften Notes, nicht von Hand (Form seit 26.12.2026):
   Das Wichtigste sind die Einträge mit fett gesetztem Titel, höchstens drei, je als „Titel. Erster Satz.“; trägt keiner einen, ist es
   der erste ganze Satz des ersten Eintrags. Der Name nimmt aus dem englischen Abschnitt die Titel bzw. diesen Satz. Ohne Auszeichnung
   und nie gekürzt: Bis v1117 endete ein Stichwort nach 60 Zeichen, mitten im Wort. Was nicht ganz in NAME_LAENGE passt, entfällt. */
const OEFFNEN = Object.freeze({
  de: { wort: 'Vivodepot Privat öffnen', stich: 'Das Wichtigste', url: 'https://privat-de.vivodepot.org/?von=github' },
  en: { wort: 'Open Vivodepot Private', stich: 'Highlights', url: 'https://privat-en.vivodepot.org/?von=github' },
});
const NAME_LAENGE = 200;
/* Satzende: Satzzeichen nach einem Wort, dahinter ein Großbuchstabe. Kein Ende: „30. Februar“, „z. B. Das“, „Nr. A“. */
const SATZENDE = /(?<=[^\s\d.]{2}[.!?][“”’)]?)(?<!(?:^|[\s(])(?:Nr|Abs|Art|bzw|ca|usw|etc|No|vs)\.)\s+(?=[„“(]?\p{Lu})/u;
const ohneAuszeichnung = (t) => t.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|[`"]/g, '').trim();
const ersterSatz = (t) => ohneAuszeichnung(t.split(SATZENDE)[0]);
/* [{ wort, satz }] · wort: Titel bzw. Satz ohne Schlusszeichen, für den Namen; satz: die Angabe für die Zeile am Anfang. */
function wichtigstes(abschnitt, n = 3) {
  const alle = (String(abschnitt).match(/^- (.+)$/gm) || []).map((z) => z.slice(2).trim());
  const fette = alle.map((t) => /^\*\*(.+?)\*\*:?\s*(.*)$/.exec(t)).filter(Boolean).slice(0, n).map((m) => {
    const wort = ohneAuszeichnung(m[1]).replace(/[.:]+$/, '');
    return { wort, satz: (wort + '. ' + ersterSatz(m[2])).trim() };
  });
  return fette.length ? fette : alle.slice(0, 1).map((t) => ({ wort: ersterSatz(t).replace(/[.:]+$/, ''), satz: ersterSatz(t) }));
}
function notesMitKopf(text) {
  return String(text).split(/(?=^## (?:Deutsch|English)\s*$)/m).map((abschnitt) => {
    const sprache = /^## Deutsch\s*$/m.test(abschnitt.split('\n')[0]) ? 'de' : /^## English\s*$/m.test(abschnitt.split('\n')[0]) ? 'en' : null;
    if (!sprache) return abschnitt;
    const o = OEFFNEN[sprache], st = wichtigstes(abschnitt).map((e) => e.satz);
    const kopf = (st.length ? o.stich + ': ' + st.join(' · ') + '\n\n' : '') + '[' + o.wort + '](' + o.url + ')';
    return /^\*\*[^\n]*\*\*[ \t]*$/m.test(abschnitt)
      ? abschnitt.replace(/^(\*\*[^\n]*\*\*)[ \t]*$/m, '$1\n\n' + kopf)
      : abschnitt.replace(/^(## [^\n]*)$/m, '$1\n\n' + kopf);
  }).join('');
}
/* Rein: der Name des Releases. Ohne Notes oder ohne Eintrag bleibt er „Vivodepot <Fassung>“. */
function releaseTitel(fassung, notes) {
  const en = String(notes || '').split(/^## English\s*$/m)[1];
  let name = 'Vivodepot ' + fassung, trenner = ' · ';
  for (const { wort } of en ? wichtigstes(en) : []) {
    if ((name + trenner + wort).length > NAME_LAENGE) break;
    name += trenner + wort;
    trenner = ', ';
  }
  return name;
}

/* GITHUB-RELEASE (08.11.2026, Befund GITHUB-RELEASE-FEHLT): nach v952 entstand zu keinem Fassungs-Tag mehr ein Release auf GitHub;
   vier wurden am 08.11.2026 von Hand nachgetragen. Die Befehle dafür stehen jetzt hier und im Release-Werkzeug (Teil 2 nennt
   sie nach dem Push des Tags, Teil 3 verlangt das Release). Die Anhänge kommen aus dem Baum des Tags, nicht aus dem Kanon:
   so trägt das Release genau die Bytes, die das signierte Tag beschreibt. Das Werkzeug ruft gh nicht selbst auf. */
const GITHUB_REPO = 'vivodepot/vivodepot';
const GITHUB_ANHAENGE = Object.freeze(ANHAENGE.concat(['SHA256SUMS']));
function githubReleaseBefehle(fassung, { klon = '<öffentlicher-klon>', quelle = '<tag-baum>', ziel = '<ziel>', titel = 'Vivodepot ' + fassung } = {}) {
  return [
    `mkdir -p ${quelle} && git -C ${klon} archive ${fassung} | tar -x -C ${quelle}`,
    `node tools/opencode-release-vorbereiten.js --quelle ${quelle} --fassung ${fassung} --ziel ${ziel}`,
    `cd ${ziel} && gh release create ${fassung} -R ${GITHUB_REPO} --verify-tag --title "${titel}" --notes-file github-release.md --latest `
      + GITHUB_ANHAENGE.join(' '),
  ];
}

function paketUrl(version, datei) {
  return `${HOST}/api/v4/projects/${PROJEKT_ID}/packages/generic/${PAKET}/${version}/${datei}`;
}

/* Prüft und plant; schreibt nur, wenn `ziel` gesetzt ist. Liefert { fehler:[], dateien:[], release, befehle:[] }. */
/* KEIN PRO-TEXT (22.12.2026, Open Core): jede HTML-Anlage gegen die Merkmale der Pro-Inhalte (tools/lib/pro-merkmale.js), vor dem
   ersten Schreiben. Die Anwendung selbst zählt vorerst nur Pro-Vorlagen (U2-ADR-398 backt die Bereiche aller Produkte ein); Lese-App,
   Aussteller und Schlüssel-Teilen zählen auch die Texte der Pro-Bereiche. Ohne Pro-Sprachmodul hält die Vorbereitung an („nicht
   gemessen“). Die Prüfung ist Pflicht beim Signieren des Tags (tools/oeffentlich-tag-signieren.js, intern, mit den Pro-Modulen) und
   beim GitHub-Release. Der Spiegel nach openCoDE läuft im öffentlichen Repo ohne Pro-Module; er ruft mit `proPruefung: 'am-tag'`:
   Seine Anhänge sind Byte für Byte die Dateien des signierten Tags (Checkout genau dieses Commits nach geprüfter Signatur, ohne
   .gitattributes; jede hochgeladene Datei wird gegen ihre sha256 zurückgelesen), und das Tag wurde vor dem Signieren geprüft. Er sagt
   das in einer Zeile (`hinweise`), er läuft nie still. Probe: tests/opencode-release-vorbereiten.test.js [Release·Pro-Text]. */
const PRO_BEREICHE_ZAEHLEN_NICHT = Object.freeze(['vivodepot.html']);
const PRO_AM_TAG_HINWEIS = 'Pro-Texte am signierten Tag geprüft (tools/oeffentlich-tag-signieren.js), hier nicht erneut gemessen';
/* `anhang(quelle, name)`: woher der Inhalt einer Anlage kommt. Beim Nachtragen eines Tags fertigt ihn das Werkzeug dieses Tags. */
function releaseVorbereiten({ quelle, fassung, ziel, proModule, proPruefung = 'pflicht', anhang = anhangInhalt }) {
  if (proPruefung !== 'pflicht' && proPruefung !== 'am-tag') throw new Error('proPruefung ist „pflicht“ oder „am-tag“, nicht: ' + proPruefung);
  const fehler = [];
  if (!/^v1\.0\.\d+$/.test(String(fassung || ''))) fehler.push('Fassung im Format v1.0.<n> erwartet, nicht: ' + fassung);
  const fehlend = ANHAENGE.filter((d) => !fs.existsSync(path.join(quelle, d)));
  for (const d of fehlend) fehler.push('Anlage fehlt in der Quelle: ' + d);
  const inhalte = new Map();
  for (const d of ANHAENGE.filter((n) => !fehlend.includes(n))) { try { inhalte.set(d, anhang(quelle, d)); } catch (e) { fehler.push(e.message); } }
  const hinweise = [];
  if (proPruefung === 'am-tag') hinweise.push(PRO_AM_TAG_HINWEIS);
  else {
    const PM = require('./lib/pro-merkmale.js');
    const html = ANHAENGE.filter((d) => d.endsWith('.html') && inhalte.has(d))   // gemessen wird die Anlage selbst, gefertigte Stücke also gefertigt
      .map((d) => ({ name: d, text: inhalte.get(d).toString('utf8'), bereiche: !PRO_BEREICHE_ZAEHLEN_NICHT.includes(d) }));
    for (const f of PM.auslieferungPruefen(html, proModule ? { module: proModule } : {})) fehler.push(f);
  }
  const notesPfad = path.join(quelle, NOTES_ORDNER, String(fassung) + '.md');
  const notes = fs.existsSync(notesPfad) ? fs.readFileSync(notesPfad, 'utf8') : null;
  let beschreibung;
  if (notes !== null) {
    const wortlaute = PFLICHTHINWEISE.map(([, datei]) => fs.readFileSync(path.join(__dirname, '..', datei), 'utf8'));
    for (const f of notesPruefen(notes, wortlaute)) fehler.push(f + ' (' + NOTES_ORDNER + '/' + fassung + '.md)');
    beschreibung = notesMitKopf(notesMitPruefsummen(notes)) + '\n\n' + LIZENZ_KOPF;
  } else {
    // Ab v1.0.931 gibt es keinen stillen Rückfall mehr (19.11.2026, RELEASE-NOTES-AUSNAHME-JE-FASSUNG): die Notes fehlen.
    const nr = Number((/^v1\.0\.(\d+)$/.exec(String(fassung)) || [])[1]);
    if (nr >= NOTES_AB) fehler.push('Release-Notes fehlen: ' + NOTES_ORDNER + '/' + fassung + '.md (ab v1.0.' + NOTES_AB + ' Pflicht)');
    const changelogPfad = path.join(quelle, 'CHANGELOG.md');
    const abschnitt = fs.existsSync(changelogPfad) ? changelogAbschnitt(fs.readFileSync(changelogPfad, 'utf8'), fassung) : null;
    if (!abschnitt) fehler.push('kein CHANGELOG-Abschnitt für ' + fassung);
    beschreibung = abschnitt && abschnitt + '\n\n' + PRUEFSUMMEN_SATZ.de;
  }
  if (fehler.length) return { fehler, hinweise, dateien: [], release: null, befehle: [] };

  const version = fassung.slice(1);
  const dateien = ANHAENGE.map((name) => {
    const inhalt = inhalte.get(name);
    return { name, sha256: sha256(inhalt), groesse: inhalt.length, inhalt };
  });
  const summen = dateien.map((d) => d.sha256 + '  ' + d.name).join('\n') + '\n';
  const alle = dateien.concat([{ name: 'SHA256SUMS', sha256: sha256(Buffer.from(summen)), groesse: summen.length, inhalt: Buffer.from(summen) }]);
  const release = {
    name: releaseTitel(fassung, notes),
    tag_name: fassung,
    description: mitPflichthinweisen(beschreibung),
    assets: { links: alle.map((d) => ({ name: d.name, url: paketUrl(version, d.name), link_type: d.name.endsWith('.html') ? 'package' : 'other' })) },
  };
  const befehle = ['cd ' + JSON.stringify(ziel || '<ziel>')]
    .concat(alle.map((d) => `curl --fail --location --header "PRIVATE-TOKEN: $OPENCODE_TOKEN" --upload-file ${d.name} "${paketUrl(version, d.name)}"`))
    .concat([`curl --fail --request POST --header "PRIVATE-TOKEN: $OPENCODE_TOKEN" --header "Content-Type: application/json" --data @release.json "${HOST}/api/v4/projects/${PROJEKT_ID}/releases"`]);

  if (ziel) {
    fs.mkdirSync(ziel, { recursive: true });
    for (const d of alle) fs.writeFileSync(path.join(ziel, d.name), d.inhalt);
    fs.writeFileSync(path.join(ziel, 'release.json'), JSON.stringify(release, null, 2) + '\n');
    // Für das GitHub-Release (gh release create --notes-file): derselbe Text wie auf openCoDE, Byte für Byte.
    fs.writeFileSync(path.join(ziel, 'github-release.md'), release.description + '\n');
  }
  return { fehler, hinweise, dateien: alle.map(({ inhalt, ...rest }) => rest), release, befehle };
}

function main(argv) {
  const wert = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const quelle = wert('--quelle') || FIXTURE;
  const fassung = wert('--fassung') || (quelle === FIXTURE ? 'v1.0.1' : undefined);
  const ziel = wert('--ziel');
  // Ohne --quelle läuft der Trockenlauf gegen die Fixtures im Repo, die Pro-Merkmale eingeschlossen; jede echte Quelle misst gegen die
  // Pro-Sprachmodule des Baums (Pflicht, siehe releaseVorbereiten).
  const proModule = quelle === FIXTURE ? require('./lib/pro-merkmale.js').sprachmodule(path.join(__dirname, '..', 'tests', 'fixtures', 'pro-merkmale')) : undefined;
  const r = releaseVorbereiten({ quelle, fassung, ziel, proModule });
  if (r.fehler.length) {
    for (const f of r.fehler) console.error('[opencode-release] ' + f);
    return 1;
  }
  console.log('[opencode-release] ' + (ziel ? 'geschrieben nach ' + ziel : 'Trockenlauf, nichts geschrieben') + ' — ' + r.dateien.length + ' Dateien');
  for (const d of r.dateien) console.log('  ' + d.sha256 + '  ' + d.name + '  (' + d.groesse + ' Byte)');
  console.log('\n1. Im öffentlichen Klon, vor dem Push auf GitHub — signiert, mit der eigenen git-Konfiguration:\n');
  for (const b of signierBefehle(fassung)) console.log(b);
  console.log('\n2. Nach dem Spiegeln, für das Release auf openCoDE (Token aus der eigenen Umgebung: export OPENCODE_TOKEN=…, es steht nirgends sonst):\n');
  for (const b of r.befehle) console.log(b);
  console.log('\n3. Nach dem Push des Tags auf GitHub, das GitHub-Release mit denselben Anhängen (gh mit der eigenen Anmeldung):\n');
  console.log(githubReleaseBefehle(fassung, { ziel: ziel || '<ziel>', titel: r.release.name })[2]);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { HOST, ANHAENGE, GITHUB_REPO, GITHUB_ANHAENGE, githubReleaseBefehle, PROJEKT_ID, PFLICHTHINWEISE, mitPflichthinweisen, GEFERTIGT, anhangInhalt, issuerAnhang, changelogAbschnitt, paketUrl, releaseVorbereiten, signierBefehle, main, FIXTURE,
  NOTES_ORDNER, SPRACHEN, PRUEFSUMMEN_SATZ, notesPruefen, notesMitPruefsummen, notesMitKopf, releaseTitel, wichtigstes, NAME_LAENGE, OEFFNEN };
