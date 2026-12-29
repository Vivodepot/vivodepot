'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   Studio · Einfach-Weg „Vorlage einreichen“ (Studio-Umbau, Wagen 1.5, 09.11.2026; seit 14.11.2026 Start und eine Arbeitsfläche)
   ─────────────────────────────────────────────────────────────────────────────
   Der Weg einer Person ohne Fachwissen von der Kachel bis zur eingereichten Vorlage: wenige Handgriffe, Unklarheiten mit
   einem Muster gelöst (Kopfzeile, Haken, Schrittzeichen), nicht mit einem weiteren Satz. Gehalten wird, ohne Browser:
     1 · „Aufnahmebogen“ und „Vorlage erstellen“ führen auf denselben Start mit einer Überschrift (bis 14.11.2026: ein
         Assistent mit der Kopfzeile der Kachel).
     2 · „Standardfeld“ steht nirgends sichtbar: tests/studio-sa2.test.js, Z.22.
     3 · Vorname, Nachname und E-Mail stehen als „Muss ausgefüllt werden“ vorbelegt da und lassen sich abwählen.
     4 · Anschrift und Ansprechperson stehen am Start unter „Angaben der Stelle“; das Land ist eine Eingabe mit Vorschlägen
         aus den Rechtsraum-Modulen, ohne Vorbelegung (U2-ADR-495).
     5 · „Weiter: Einreichen“ übernimmt vollständige Angaben in die Einreichung: der Dialog beginnt bei der Sicherung.
         Unvollständige Angaben öffnen den Dialog wie bisher bei „Wer reicht ein?“.
     6 · Die Einfach-Sicht des Dialogs nennt keine Fachwörter (Anbieter-Stammdaten, Template, Pflichtfelder, Rechtsraum,
         USt-ID, .vdkey/.jwk); die Expertensicht behält sie.
     7 · „Sicherung speichern“ zeigt in der Einfach-Sicht Schrittzeichen statt des Satzes.
     8 · Die ausgeblendete Zeile zu den Angaben ist nur Anzeige: das Tor (res.blocker) sperrt weiter.
   Teil 2 (09.11.2026):
     9 · Einrichtung und Bogen stehen auf einer Seite: kein Knopf „Weiter: Bogen gestalten“; mit der Art erscheint das Beispiel,
         außer die Person hat an den Fragen schon etwas geändert.
    10 · Das Land bleibt leer (U2-ADR-495 Nr. 4); aus der Region der ersten Browser-Sprache schlägt das Studio es als Chip vor,
         der Klick trägt den Namen aus dem Rechtsraum-Modul ein. Kein Ländername steht im Code.
    11 · Das Mailprogramm öffnet im selben Zug wie die Einreichung, wenn der Klick noch als Nutzeraktivierung gilt, sonst bleibt der Knopf.
   Den Klickpfad und den Dialog zählt und sieht tests/e2e-cross/T-CROSS-42-studio-einfach-weg.spec.js.
   ROT-BEWEIS: `git show dbf1c70b4:vivodepot-studio.html > <kopie>; GENERATOR_HTML_PATH=<kopie> node --test
   tests/studio-einfach-weg-einreichen.test.js` → jede Probe rot.
   ═════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { FX } = require('./helfer/studio-fixture-module.js');   // erfundene Studio-Module, über den Modulweg der Anwendung
const { studioLesefassung, studioText } = require('./studio-lesefassung.js');

const PFAD = process.env.GENERATOR_HTML_PATH ? path.resolve(process.env.GENERATOR_HTML_PATH) : path.join(__dirname, '..', 'vivodepot-studio.html');
const HTML = studioLesefassung(fs.readFileSync(PFAD, 'utf8'));   // Wortlaut an seiner Stelle, aus dem Studio-Textsatz
const nativ = (x) => JSON.parse(JSON.stringify(x));

function block(html, anfang, ende) {
  const a = html.indexOf(anfang);
  assert.ok(a >= 0, 'nicht gefunden: ' + anfang);
  return html.slice(a, html.indexOf(ende, a));
}
function rumpf(html, name) {
  const a = html.indexOf('function ' + name + '(');
  assert.ok(a >= 0, 'keine Funktion ' + name);
  const b = html.indexOf('\nfunction ', a + 10);
  return html.slice(a, b);
}
function kachelTitel(html, id) {
  const k = block(html, 'id="' + id + '"', '</button>');
  const m = k.match(/<span class="ek-titel" data-en="([^"]*)">([^<]*)<\/span>/);
  assert.ok(m, 'Kachel ' + id + ' ohne Titel');
  return [m[2], m[1]];
}
const FACHWORT = /Anbieter-Stammdaten|Template|Pflichtfeld|Rechtsraum|USt-ID|\.vdkey|\.jwk|Stammdaten/;

/* ── 1 · beide Kacheln, ein Start ──────────────────────────────────────────── */
test('[Einfach-Weg · Start] der Anfang ist der Start mit einer Überschrift (seit S-1 ohne die Kacheln „Aufnahmebogen“ und „Vorlage erstellen“ davor); kein zweiter Raum', () => {
  assert.ok(HTML.includes("if (id === 'willkommen') { dlgZu('dlg-fertig'); raumZeigen('start');"), 'der Anfang ist der Start');
  assert.ok(!/id="ein-aufnahme"|id="ein-vorlage"/.test(HTML), 'keine Kachel, die nur auf den Start zurückführt');
  const start = block(HTML, '<main id="raum-start"', '</main>');
  assert.equal(start.split('<h1 ').length - 1, 1, 'eine Überschrift');
  assert.match(start, /<h1 data-en="Create a template">Vorlage erstellen<\/h1>/);
  assert.doesNotMatch(HTML, /id="raum-assistent"/);
});

/* ── 3 · Muss vorbelegt ────────────────────────────────────────────────────── */
test('[Einfach-Weg · Muss] Vorname, Nachname und E-Mail stehen als Pflicht da, abwählbar; die übrigen Standardfelder nicht', () => {
  const { V } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  const fragen = nativ(V.ASSISTENT_BEISPIELE.behoerde.fragen);
  const felder = nativ(V.beispielFelder('behoerde'));
  const pflicht = {};
  fragen.forEach((f, i) => { if (f.reg) pflicht[f.reg] = felder[i].pflicht; });
  assert.deepEqual(pflicht, { vorname: true, nachname: true, strasse: false, hausnummer: false, plz: false, ort: false, email: true });
  assert.equal(felder.filter((f) => f.pflicht).length, 4, 'Vorname, Nachname, E-Mail und „Anliegen“');
  // abwählbar: der Schalter „Pflichtfeld“ der Feldkarte schreibt ins Feld (Probe studio-empfehlung-mit-weg, Start-Beispiel)
  assert.match(HTML, /<input type="checkbox" id="ed-pflicht">/);
  assert.match(rumpf(HTML, 'feldUebernehmen'), /pflicht: \$\('ed-pflicht'\)\.checked/);
});

/* ── 4 · Anschrift und Ansprechperson am Start ─────────────────────────────── */
const AS_KONTAKT = ['as-strasse', 'as-plz', 'as-ort', 'as-land', 'as-rechtsform', 'as-k-name', 'as-k-email'];
test('[Einfach-Weg · Angaben] Anschrift und Ansprechperson stehen am Start unter „Angaben der Stelle“, jede mit Beschriftung DE/EN; das Land ohne Vorbelegung', () => {
  const s1 = block(HTML, '<details class="start-angaben" id="start-angaben">', '</details>');
  for (const id of AS_KONTAKT) {
    assert.match(s1, new RegExp('<input [^>]*id="' + id + '"'), id + ' fehlt am Start');
    assert.match(s1, new RegExp('<label class="as-feld" for="' + id + '"><span(?: class="muss")? data-en="[^"]+">[^<]+</span></label>'), id + ' ohne Beschriftung');
  }
  const land = s1.match(/<input [^>]*id="as-land"[^>]*>/)[0];
  assert.match(land, /list="as-land-liste"/, 'das Land bekommt Vorschläge');
  assert.doesNotMatch(land, /value=/, 'kein Land vorbelegt (U2-ADR-495)');
});

/* ── 9 · ein Start, eine Arbeitsfläche (K3; seit 14.11.2026 ohne zweiten Raum) ── */
test('[Einfach-Weg · eine Seite] es gibt keinen zweiten Raum und keine Schritte: Start und Arbeitsfläche', () => {
  assert.doesNotMatch(HTML, /id="raum-assistent"|id="as-weiter-1"|id="as-weiter-2"|id="as-zurueck-2"|id="as-schritt-\d"/);
  assert.doesNotMatch(HTML, /ASSISTENT\.schritt\b/);
  assert.doesNotMatch(HTML, /zeigeSchritt\('assistent'\)/);
});
test('[Einfach-Weg · eine Seite] die Art stellt ihr Beispiel an die erste Stelle; geladen wird erst auf Klick; der Wechsel der Art ändert die Felder der Vorlage nicht', () => {
  const { V, sandbox } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  const alle = Object.keys(V.ASSISTENT_BEISPIELE);
  assert.deepEqual(nativ(sandbox.startBeispielArten()), alle, 'ohne Art: alle Beispiele');
  V.STATE.felder = [];
  sandbox.assistentArtWaehlen('verein');
  assert.equal(V.ASSISTENT.art, 'verein');
  const mitArt = nativ(sandbox.startBeispielArten());
  assert.equal(mitArt[0], 'verein', 'mit Art: ihr Beispiel zuerst');
  assert.deepEqual(mitArt.slice().sort(), alle.slice().sort(), 'die übrigen bleiben wählbar');
  assert.equal(V.STATE.felder.length, 0, 'die Art lädt nichts');
  V.startBeispielLaden('verein');
  const geladen = nativ(V.STATE.felder);
  assert.ok(geladen.length >= 3, 'das Beispiel steht in der Arbeitsfläche');
  sandbox.assistentArtWaehlen('schule');
  assert.equal(V.ASSISTENT.art, 'schule');
  assert.deepEqual(nativ(V.STATE.felder), geladen, 'die Felder der Vorlage bleiben');
});
test('[Einfach-Weg · eine Seite] ein Beispiel nennt die Art, solange keine gewählt ist; eine gewählte Art bleibt', () => {
  const { V } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  V.ASSISTENT.art = '';
  V.startBeispielLaden('verein');
  assert.equal(V.ASSISTENT.art, 'verein');
  V.startBeispielLaden('schule'); V.startBeispielLaden('schule');   // der erste Klick fragt, weil schon Datenfelder dastehen
  assert.equal(V.ASSISTENT.art, 'verein');
});

/* ── 10 · Land: Vorschlag als Chip, kein Voreintrag (U2-ADR-495 Nr. 4) ─────── */
test('[Einfach-Weg · Land] der Chip schlägt aus der Region der Browser-Sprache das Land eines Rechtsraum-Moduls vor; das Feld bleibt leer, bis geklickt wird', () => {
  const g = ladeGenerator(FX);
  const { V, sandbox, document } = g;
  V.spracheFuerProbeSetzen('de');
  const nav = (languages) => { sandbox.navigator = { languages, language: languages[0] }; };
  nav(['de-DE', 'en']);
  const de = nativ(sandbox.assistentLandVorschlag());
  assert.ok(de && de.rechtsraum === 'DE', 'de-DE → das DE-Modul');
  nav(['de']);         assert.equal(sandbox.assistentLandVorschlag(), null, 'eine Sprache ohne Region schlägt nichts vor');
  nav(['xx-ZZ']);      assert.equal(sandbox.assistentLandVorschlag(), null, 'eine Region ohne Modul schlägt nichts vor');
  nav(['xx-ZZ', 'de-DE']); assert.equal(sandbox.assistentLandVorschlag(), null, 'nur die erste Sprache mit Region zählt');
  sandbox.navigator = undefined; assert.equal(sandbox.assistentLandVorschlag(), null, 'ohne Browser-Angabe nichts');
  nav(['de-DE']);
  const land = document.getElementById('as-land'), box = document.getElementById('as-land-vorschlag'), chip = document.getElementById('as-land-chip');
  land.value = '';
  sandbox.assistentZeigen();
  assert.equal(land.value, '', 'kein Land vorbelegt');
  assert.equal(box.hidden, false, 'der Chip steht neben dem leeren Feld');
  assert.equal(chip.textContent, V.rechtsraumAnzeige('DE') + '?');
  const form = document.getElementById('as-rechtsform');
  V.ASSISTENT.art = 'verein';
  sandbox.assistentLandUebernehmen();
  assert.equal(land.value, V.rechtsraumAnzeige('DE'), 'der Klick trägt den Namen aus dem Modul ein');
  assert.equal(form.value, V.rechtsformFuerArt('DE', 'verein'), 'die Rechtsform folgt aus Land und Art');
  assert.equal(box.hidden, true, 'mit eingetragenem Land verschwindet der Chip');
  land.value = ''; sandbox.assistentZeigen();
  assert.equal(box.hidden, false);
  land.value = 'Österreich'; sandbox.assistentLandVorschlagZeigen();
  assert.equal(box.hidden, true, 'ein getipptes Land bleibt, der Chip geht');
  // Der Studio-Code nennt kein Land: der Name kommt aus dem Modul
  const code = rumpf(HTML, 'assistentLandVorschlag') + rumpf(HTML, 'assistentLandVorschlagZeigen') + rumpf(HTML, 'assistentLandUebernehmen');
  assert.doesNotMatch(code, /Deutschland|Germany|Österreich|Austria|Schweiz|Switzerland|'DE'|"DE"/);
});
test('[Einfach-Weg · Land] ohne Land meldet die Prüfung weiter das fehlende Land (der Vorschlag ersetzt die Pflicht nicht)', () => {
  const { V } = assistentMitAngaben({ ...VOLLSTAENDIG, 'as-land': '' });
  assert.equal(V.STATE.anbieter, null, 'Angaben unvollständig');
});

/* ── 11 · Mail im selben Zug (K8) ───────────────────────────────────────────── */
function mailProbe(navigatorWert, einfach) {
  const g = ladeGenerator(FX);
  const { sandbox, document } = g;
  const a = document.getElementById('fs-fertig-mail');
  let klicks = 0;
  a.getAttribute = () => 'mailto:register@beispiel.example?subject=x';
  a.click = () => { klicks++; };
  sandbox.navigator = navigatorWert;
  sandbox.ebeneIstEinfach = () => einfach;
  return { erg: sandbox.mailNachSpeichernOeffnen(), klicks: () => klicks };
}
test('[Einfach-Weg · Mail] im Einfach-Weg öffnet das Mailprogramm im selben Zug, solange die Nutzeraktivierung gilt; sonst geschieht nichts', () => {
  const an = mailProbe({ userActivation: { isActive: true } }, true);
  assert.equal(an.erg, true); assert.equal(an.klicks(), 1, 'ein Klick der Seite auf den Link');
  const abgelaufen = mailProbe({ userActivation: { isActive: false } }, true);
  assert.equal(abgelaufen.erg, false); assert.equal(abgelaufen.klicks(), 0, 'abgelaufen: der Knopf bleibt der Weg');
  const ohne = mailProbe({}, true);
  assert.equal(ohne.klicks(), 0, 'ein Browser ohne userActivation: der Knopf bleibt der Weg');
  const fach = mailProbe({ userActivation: { isActive: true } }, false);
  assert.equal(fach.klicks(), 0, 'außerhalb der einfachen Darstellung (Angehörigen-Blatt) bleibt es beim Knopf');
  assert.match(HTML, /fertigKarteZeigen\(paket\);\s*mailNachSpeichernOeffnen\(\);/, 'die Mail öffnet nach der Erfolgskarte, im selben Lauf wie der Download');
});

test('[Einfach-Weg · Rechtsform] die Rechtsform kommt aus dem Modul des eingetragenen Landes und der Art; ohne Land keine, eine eigene Eingabe bleibt', () => {
  const g = ladeGenerator(FX);
  const { V, sandbox, document } = g;
  assert.equal(typeof sandbox.assistentRechtsformVorschlagen, 'function', 'kein Vorschlag der Rechtsform am Start');
  V.spracheFuerProbeSetzen('de');
  const land = document.getElementById('as-land'), form = document.getElementById('as-rechtsform');
  V.ASSISTENT.art = 'verein';
  land.value = ''; sandbox.assistentRechtsformVorschlagen();
  assert.equal(form.value, '', 'ohne Land keine Rechtsform (U2-ADR-495)');
  land.value = 'Deutschland'; sandbox.assistentRechtsformVorschlagen();
  assert.equal(form.value, V.rechtsformFuerArt('DE', 'verein'));
  assert.ok(form.value, 'Vorbedingung: das DE-Modul ordnet dem Verein eine Rechtsform zu');
  land.value = 'Atlantis'; sandbox.assistentRechtsformVorschlagen();
  assert.equal(form.value, '', 'ein Land ohne Modul: kein Vorschlag');
});

/* ── 5 · Übergabe ──────────────────────────────────────────────────────────── */
function assistentMitAngaben(werte) {
  const g = ladeGenerator(FX);
  const { V, sandbox } = g;
  V.spracheFuerProbeSetzen('de');
  V.ASSISTENT.name = 'Sportverein Beispielstadt';
  V.ASSISTENT.art = 'verein';
  V.startBeispielLaden('verein');
  for (const [id, wert] of Object.entries(werte)) { const e = g.document.getElementById(id); assert.ok(e, id + ' gibt es nicht'); e.value = wert; }
  sandbox.fertigOeffnen();
  return g;
}
const VOLLSTAENDIG = { 'as-strasse': 'Am Sportplatz 3', 'as-plz': '12345', 'as-ort': 'Beispielstadt', 'as-land': 'Deutschland', 'as-rechtsform': 'e.V.', 'as-k-name': 'Erika Beispiel', 'as-k-email': 'verein@beispiel.example' };
test('[Einfach-Weg · Übergabe] vollständige Angaben gehen in die Einreichung: der Dialog beginnt bei der Sicherung', () => {
  const { V, sandbox, document } = assistentMitAngaben(VOLLSTAENDIG);
  assert.ok(V.STATE.anbieter, 'die Angaben stehen nicht in der Einreichung');
  assert.equal(V.STATE.anbieter.anbieterName, 'Sportverein Beispielstadt');
  assert.equal(V.STATE.anbieter.adresse.ort, 'Beispielstadt');
  assert.equal(V.STATE.anbieter.kontakt.email, 'verein@beispiel.example');
  assert.equal(V.STATE.anbieter.rechtsform, 'e.V.', 'die Rechtsform braucht die Antragsdatei');
  assert.deepEqual(nativ(V.validiereStammdaten(V.STATE.anbieter)), []);
  assert.equal(sandbox.naechsterFertigSchritt(), 'pruefung');
  assert.equal(document.getElementById('sd-strasse').value, 'Am Sportplatz 3', 'die Angaben stehen auch in „Wer reicht ein?“ zum Ändern');
  assert.equal(sandbox.ebeneIstEinfach(), true);
});
test('[Einfach-Weg · Übergabe] unvollständige Angaben öffnen „Wer reicht ein?“ mit dem, was schon steht', () => {
  const { V, document } = assistentMitAngaben({ 'as-strasse': 'Am Sportplatz 3' });
  assert.equal(V.STATE.anbieter, null);
  assert.equal(document.getElementById('sd-strasse').value, 'Am Sportplatz 3');
  assert.equal(document.getElementById('sd-name').value, 'Sportverein Beispielstadt');
});

/* ── 5b · Anzeige ist nicht Tor ─────────────────────────────────────────────
   In der einfachen Darstellung blendet renderefPruefung die Zeile „Anbieter-Stammdaten unvollständig“ aus, solange „Wer reicht
   ein?“ offen ist. Das ist nur die Anzeige: res.blocker bleibt unverändert, der Knopf „Einreichung speichern“ bleibt
   gesperrt und submissionErzeugen gibt nichts hinaus, auch wenn der Schlüssel bereit wäre.
   ROT-BEWEIS: in einer Kopie `$('pr-submit').disabled = res.blocker.length > 0` → `gezeigt.length > 0` (renderefPruefung)
   bzw. in submissionErzeugen `res.blocker.length` → `0` setzen: diese Probe wird rot. */
test('[Einfach-Weg · Tor] die ausgeblendete Zeile zu den Angaben sperrt weiter: Knopf gesperrt, keine Einreichung', async () => {
  const g = assistentMitAngaben({ 'as-strasse': 'Am Sportplatz 3' });
  const { V, sandbox, document } = g;
  assert.equal(V.STATE.anbieter, null, 'Vorbedingung: Angaben unvollständig');
  assert.equal(require('node:vm').runInContext('fertigEinfach', sandbox), true, 'Vorbedingung: einfache Darstellung');
  sandbox.einreichungFrei = () => true;                      // der Schlüssel wäre bereit: nur die Angaben fehlen
  const res = sandbox.pruefeKonformitaet(sandbox.aktuellerState());
  assert.ok(res.blocker.some((b) => /^Anbieter-Stammdaten unvollständig: /.test(b)), 'res.blocker trägt die fehlenden Angaben');
  const knopf = document.getElementById('pr-submit');
  knopf.disabled = false;
  sandbox.renderefPruefung();
  assert.equal(knopf.disabled, true, 'der Knopf „Einreichung speichern“ bleibt gesperrt');
  const hinaus = [];
  sandbox.blobDownload = (name) => { hinaus.push(name); };
  const erg = document.getElementById('pr-ergebnis'); erg.hidden = true;
  await sandbox.submissionErzeugen({ isTrusted: true, currentTarget: knopf, timeStamp: 0 });
  assert.deepEqual(hinaus, [], 'nichts geht hinaus');
  assert.equal(erg.hidden, true, 'kein Ergebnis');
});

/* ── 6 · Fachwörter ────────────────────────────────────────────────────────── */
function dialog(html) { return block(html, '<dialog id="dlg-fertig"', '</dialog>'); }
test('[Einfach-Weg · Fachwörter] Rechtsraum, USt-ID und .vdkey/.jwk haben im Dialog ein Alltagswort für die Einfach-Sicht; die Expertensicht behält ihr Wort', () => {
  const d = dialog(HTML);
  for (const id of ['sd-rechtsraum', 'sd-ustid', 'pr-privkey']) {
    const m = d.match(new RegExp('<label for="' + id + '">(.*?)</label>'));
    assert.ok(m, id + ': keine Beschriftung mit zwei Fassungen');
    const fach = m[1].match(/<span class="nur-fach" data-en="([^"]*)">([^<]*)<\/span>/), einfach = m[1].match(/<span class="nur-einfach" data-en="([^"]*)">([^<]*)<\/span>/);
    assert.ok(fach && einfach, id + ': nur-fach und nur-einfach fehlen');
    assert.match(fach[2], FACHWORT, id + ': die Expertensicht behält ihr Wort');
    assert.doesNotMatch(einfach[2] + ' ' + einfach[1], /Rechtsraum|jurisdiction|USt|VAT|\.vdkey|\.jwk/, id + ': Fachwort in der Einfach-Sicht');
  }
  assert.match(HTML, /#dlg-fertig\.einfach \.nur-fach\s*\{\s*display:\s*none/);
  assert.match(HTML, /#dlg-fertig:not\(\.einfach\) \.nur-einfach\s*\{\s*display:\s*none/);
});
test('[Einfach-Weg · Fachwörter] Meldungen im Dialog nennen in der Einfach-Sicht keine Fachwörter (DE und EN)', () => {
  const { V, sandbox } = ladeGenerator(FX);
  assert.equal(typeof sandbox.einfachWorte, 'function', 'keine Einfach-Fassung der Meldungen (einfachWorte)');
  const meldungen = ['Anbieter-Stammdaten unvollständig: Bitte geben Sie das Land an.', 'Die Vorlage hat keine Pflichtfelder — das ist ungewöhnlich. Bitte prüfen Sie, ob das beabsichtigt ist.',
    'Die Vorlage hat mehr als 50 Felder — eventuell zu detailliert für die ausfüllende Person.'];
  for (const sprache of ['de', 'en']) {
    V.spracheFuerProbeSetzen(sprache);
    for (const m of meldungen) {
      const einfach = sandbox.einfachWorte(V.meldungL(m));
      assert.doesNotMatch(einfach, /Anbieter-Stammdaten|Template|Pflichtfeld|Provider details|required fields/, sprache + ': ' + einfach);
    }
  }
  V.spracheFuerProbeSetzen('de');
  assert.match(rumpf(HTML, 'pruefZeile'), /einfachWorte\(/, 'die Zeilen im Dialog benutzen die Einfach-Fassung');
});

/* ── 7 · Schrittzeichen ────────────────────────────────────────────────────── */
test('[Einfach-Weg · Schrittzeichen] „Sicherung speichern“ zeigt in der Einfach-Sicht Schrittzeichen statt des Satzes', () => {
  const r = block(HTML, '<div class="fs-rumpf" id="es-sichern-rumpf"', '<div id="sk-passwort">');
  const ol = r.match(/<ol class="sk-zeichen nur-einfach"[^>]*>([^]*?)<\/ol>/);
  assert.ok(ol, 'keine Schrittzeichen');
  const schritte = [...ol[1].matchAll(/<li[^>]*><span class="sk-z-symbol" aria-hidden="true"(?: data-glyph="[a-z]+")?>[^<]*<\/span><span data-en="([^"]+)">([^<]+)<\/span><\/li>/g)];
  assert.ok(schritte.length >= 3, 'mindestens drei Schrittzeichen');
  for (const s of schritte) assert.ok(s[2].split(/\s+/).length <= 3, 'ein Schrittzeichen ist ein Wort oder zwei, kein Satz: ' + s[2]);
  assert.match(r, /<details class="sk-wofuer nur-fach"><summary data-en="What for\?">Wofür\?<\/summary><p class="hint" data-en="The backup file stays with you\./, 'die Expertensicht behält den Satz, als Aufklapper „Wofür?“ (S-B)');
});
