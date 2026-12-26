'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Wächter: niemand wird zurückgelassen — jeder Weg mit Wallet oder eID hat einen gleichwertigen Weg ohne (08.10.2026)
   ────────────────────────────────────────────────────────────────────────
   Grundsatz der Geschäftsführung (08.10.2026, „Wallet will not be compulsory - so can we make sure nobody is left behind“):
   Jede Funktion, die eine EUDI-Wallet, eine eID oder einen Identitäts-Broker nutzt, hat einen gleichwertigen Weg ohne.
   Gemessen am Kanon a99f0f6a2: heute verlangt kein Weg eine Wallet oder eID. Dieser Wächter hält das fest.

   SUCHMUSTER (acht Klassen, Wort der Gegenlesung 08.10.): wallet/eudiw/handover (Name im Kern seit 23.12.2026) · oid4vp/openid4vp/oid4vci/openid4vci · vp_token · siop ·
   mdoc/mDL · eID · AusweisApp/eid-client · PID. Gesucht wird in Kern, Lese-App und Studio, Kommentarzeilen ausgenommen
   (sie öffnen keinen Weg).

   REGEL: jede Fundstelle, gruppiert nach Datei, umgebender Definition und Klasse, steht EINZELN in POSITIVLISTE —
     · `art: 'weg'`  — ein Wallet-/eID-Weg: `ohne` nennt die Funktion des gleichwertigen Wegs ohne, und die gibt es im Kern;
     · `art: 'begriff'` — kein Weg (Datei-Weg, der nur das Format nutzt; Kommentarblock; fremde Bedeutung wie Krypto-Wallet,
       Icon, Schriftparser) — mit Grund.
   Jeder Eintrag trägt `anzahl`, die genaue Zahl seiner Fundzeilen: eine weitere Fundzeile in derselben Funktion ist rot, nicht
   still mitgedeckt. Eine neue Stelle ohne Eintrag ist rot, ein Eintrag ohne Fund ist rot, ein `weg` ohne existierenden Weg
   ohne oder ohne existierende Probe ist rot.
   Dazu: eine Anfrage hat immer einen Antwortweg ohne Wallet, und „nur mit Wallet/eID“ ist nicht setzbar.
   ROT-BEWEIS je Klasse an synthetischem Code. GRENZE: der Wächter sieht Bezeichner, keine Bedeutung.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _entwicklerleisteSchneiden } = require('../tools/lib/produkt-text-erzeugen.js');

const WURZEL = path.join(__dirname, '..');
const DATEIEN = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'];
// Wie ausgeliefert: Bibliotheken und Grundstil stehen seit dem 23.12.2026 in eigenen Dateien und bleiben unter dieser Probe.
const { ausgeliefertLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const TEXTE = Object.fromEntries(DATEIEN.map((d) => [d, ausgeliefertLesen(path.join(WURZEL, d))]));
TEXTE['vivodepot.html'] = require('../tools/lib/grundstil.js').mitGrundstil(TEXTE['vivodepot.html']);
// A call by name (_formatFunction, U2-ADR-146) counts like a call of the function behind it, at the place that calls it. The table of names adds no
// second entry; a row that nothing calls stays and needs one.
const { resolveFormatCalls } = require('../tools/lib/format-code.js');
TEXTE['vivodepot.html'] = resolveFormatCalls(TEXTE['vivodepot.html'], undefined, { withoutCalled: true });

const KLASSEN = [
  ['wallet', /wallet|eudiw|_handover|handoverFormat|flowHandover|'handover'/i], ['oid4vp', /oid4vp|openid4vp|openid4vci|oid4vci/i], ['vp_token', /vp_token/i], ['siop', /\bsiop/i],
  ['mdoc', /\bmdoc\b|\bmdl\b|mDL/], ['eid', /\beid\b|eID/], ['ausweisapp', /ausweisapp|eid-client/i], ['pid', /\bpid\b|\bPID\b|pid_/],
];
const DEFINITION = /^(?:async )?function ([\w$]+)|^(?:const|let|var) ([\w$]+)|^\s*<(style)/;
const KOMMENTAR = /^\s*(?:\/\/|\*|\/\*)/;

// Je Stelle (Datei|Definition|Klasse) ein Eintrag — keine Sammel- oder Präfixeinträge.
const POSITIVLISTE = {
  // 23.12.2026 (U2-ADR-146): die Übergabe liest Sichtbarkeit und Texte aus dem Modul; die Abruf-Vorlage steht in crypto/sd-jwt.js.
  'vivodepot.html|_handover|wallet': { anzahl: 1, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'liest die Angaben der Übergabe (ausgeblendet) aus dem Modul' },
  'vivodepot.html|_handoverText|wallet': { anzahl: 1, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Texte der Übergabe (ausgeblendet) aus dem Modul' },
  'vivodepot.html|SIGNED_CLAIMS_FUNCTIONS|wallet': { anzahl: 1, art: 'begriff', grund: 'Hinweissatz im Umschlag des signierten Nachweises' },
  'vivodepot.html|source_sd_jwt|oid4vp': { anzahl: 1, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Abruf-Vorlage; derselbe Inhalt als Datei' },
  'vivodepot.html|source_sd_jwt|vp_token': { anzahl: 1, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Abruf-Vorlage; derselbe Inhalt als Datei' },
  'vivodepot.html|handoverFormat|wallet': { anzahl: 2, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Formatwahl je Bereich; dieselben Formate im Datei-Export' },
  'vivodepot.html|flowHandover|wallet': { anzahl: 4, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Wallet-Übergabe (ausgeblendet); dieselben Angaben als Datei' },
  'vivodepot.html|_handoverOutput|wallet': { anzahl: 16, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Ausgabe für die Wallet; derselbe Inhalt als Datei' },
  // Austausch (11.11.2026): der Knopf steht im Schritt Übergabe; die drei Stellen sind die eine frühere Stelle in flowHerausgeben.
  'vivodepot.html|_herausgabeFormen|wallet': { anzahl: 2, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Form „An EUDI-Wallet übergeben“ in der Liste der Formen, neben den Datei-Wegen derselben Auswahl' },
  'vivodepot.html|herausgabeFormStarten|wallet': { anzahl: 1, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'startet die gewählte Form; die Datei-Wege derselben Auswahl laufen durch dieselbe Funktion' },
  'vivodepot.html|flowHerausgabeUebergabe|wallet': { anzahl: 1, art: 'weg', ohne: 'flowFormatExport', probe: 'tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf', grund: 'Kennzeichen des Knopfs im Schritt Übergabe, neben den Datei-Wegen derselben Auswahl' },
  'vivodepot.html|_formatExportDownload|wallet': { anzahl: 1, art: 'begriff', grund: 'Datei-Weg; Hinweis bei unsignierter Selbstauskunft' },
  // (Kern raus, Klasse 5) mit den Tabellen in die Format-Module gezogen (tools/format-module/); im Kern steht keine Fundzeile mehr.
  'vivodepot.html|<style>|wallet': { anzahl: 3, art: 'begriff', grund: 'CSS-Klasse der Wallet-Warnung' },
  'vivodepot.html|_MODUL_SPRACHE_FORM|wallet': { anzahl: 1, art: 'begriff', grund: 'Kommentartext' },
  'vivodepot.html|flowBereichPdf|wallet': { anzahl: 2, art: 'begriff', grund: 'Kommentarblock zum QR-Zerleger' },
  'vivodepot.html|importAnwenden|pid': { anzahl: 2, art: 'begriff', grund: 'Personen-ID beim Import' },
  'vivodepot.html|_ebTtfCmap|eid': { anzahl: 2, art: 'begriff', grund: 'Schriftparser: encodingID' },
  'vivodepot.html|_ebTtfCmap|pid': { anzahl: 2, art: 'begriff', grund: 'Schriftparser: platformID' },
  'vivodepot.html|Ba|eid': { anzahl: 1, art: 'begriff', grund: 'eingebettete Bibliothek (jsPDF/pako)' },
  // Studio-Schritt 5 (12.11.2026): dieselbe Bibliothek im Studio, byte-gleiche Kopie des Kerns.
  'vivodepot-studio.html|Ba|eid': { anzahl: 1, art: 'begriff', grund: 'eingebettete Bibliothek (jsPDF/pako), byte-gleiche Kopie des Kerns' },
  'vivodepot-lesen.html|Ba|eid': { anzahl: 1, art: 'begriff', grund: 'eingebettete Bibliothek (jsPDF/pako), byte-gleiche Kopie des Kerns (PDF einer geöffneten Antwort)' },
  // 30.11.2026 (Entscheid W3, gelesen von der Krypto-Rolle): Stapel 2 bettet das Ab-Werk-Erscheinungsbild mit seiner Schrift in die Lese-App.
  // 15.10.2026, Wort der Gegenlesung: der OID4VP-Spike in einer ENTWICKLERLEISTE-Spanne, aus jedem Produkt geschnitten (Probe unten).
  'vivodepot.html|_OID4VP_JWS_ALGS|oid4vp': { anzahl: 1, art: 'begriff', grund: 'Spike, Entwicklerleiste: erlaubte JWS-Algorithmen der OID4VP-Anfrage (tests/oid4vp-spike.test.js)' },
  'vivodepot.html|_oid4vpJwsPruefen|oid4vp': { anzahl: 3, art: 'begriff', grund: 'Spike, Entwicklerleiste: Prüfung der OID4VP-Anfrage-JWS (tests/oid4vp-spike.test.js)' },
  // 23.10.2026: die Präsentation aus der Datei (U2-ADR-502). Jeder Weg hat als Weg ohne die Anfrage-Datei
  // mit Antwort per Einmalpasswort oder Schlüsselpaar. Die Blockkommentare dazu tragen den führenden Stern.
  'vivodepot.html|PLACE_REQUEST|oid4vp': { anzahl: 1, art: 'begriff', grund: 'der Platz der Datei crypto/openid4vp.js; ihre Wege stehen eine Zeile tiefer' },
  'vivodepot.html|source_openid4vp|oid4vp': { anzahl: 28, art: 'weg', ohne: 'antwortJwePasswort', probe: 'tests/ohne-wallet-gleichwertig.test.js#[Ohne Wallet·Anfrage] jede Anfrage hat einen Antwortweg ohne Wallet; „nur mit Wallet/eID“ ist nicht setzbar', grund: 'crypto/openid4vp.js, Präsentation auf eine signierte Anfrage (U2-ADR-502); dieselbe Anfrage geht als Anfrage-Datei mit Antwort per Einmalpasswort oder Schlüsselpaar' },
  'vivodepot.html|source_openid4vp|vp_token': { anzahl: 6, art: 'weg', ohne: 'antwortJwePasswort', probe: 'tests/ohne-wallet-gleichwertig.test.js#[Ohne Wallet·Anfrage] jede Anfrage hat einen Antwortweg ohne Wallet; „nur mit Wallet/eID“ ist nicht setzbar', grund: 'crypto/openid4vp.js, Präsentation auf eine signierte Anfrage (U2-ADR-502); dieselbe Anfrage geht als Anfrage-Datei mit Antwort per Einmalpasswort oder Schlüsselpaar' },
  'vivodepot.html|source_openid4vp|wallet': { anzahl: 4, art: 'begriff', grund: 'Kommentar in crypto/openid4vp.js: was OpenID4VP und HAIP von einer Wallet verlangen' },
  'vivodepot.html|source_openid4vp|pid': { anzahl: 2, art: 'begriff', grund: 'Kommentar in crypto/openid4vp.js: kein PID-Typ (U2-ADR-502 Punkt 3)' },
  'vivodepot.html|empfaengerJweAnnehmen|wallet': { anzahl: 1, art: 'begriff', grund: 'Kommentar zu U2-ADR-085 (steht nach dieser Funktion)' },
  'vivodepot-studio.html|BLATT_ICONS|wallet': { anzahl: 1, art: 'begriff', grund: 'Icon „wallet“' },
  'vivodepot-studio.html|BLATT_ICON_NAMEN|wallet': { anzahl: 1, art: 'begriff', grund: 'Icon „wallet“ = Finanzen' },
};

function funde(texte) {
  const raus = new Map();
  for (const [datei, text] of Object.entries(texte)) {
    let ort = '(kopf)';
    for (const zeile of text.split('\n')) {
      const m = DEFINITION.exec(zeile);
      if (m) ort = m[1] || m[2] || ('<' + m[3] + '>');
      if (KOMMENTAR.test(zeile)) continue;
      // CSP-Hashwerte ('sha256-…' im Kopf) sind base64 und ändern sich mit jedem Stand; ein zufälliges „eID“ darin öffnet keinen Weg
      // (16.11.2026, Fund an einem Wagen). Nur der Hashwert selbst fällt weg, der Rest der Zeile wird weiter gesucht.
      const zeileOhneHash = zeile.replace(/'sha(?:256|384|512)-[A-Za-z0-9+/=]+'/g, "''");
      for (const [klasse, rx] of KLASSEN) if (rx.test(zeileOhneHash)) { const k = datei + '|' + ort + '|' + klasse; raus.set(k, (raus.get(k) || 0) + 1); }
    }
  }
  return raus;   // Stelle → Zahl der Fundzeilen
}
function funktionGibtEs(text, name) { return new RegExp('^(?:async )?function ' + name + '\\(', 'm').test(text); }
function pruefen(texte, positiv = POSITIVLISTE) {
  const f = funde(texte);
  const kern = texte['vivodepot.html'] || '';
  return [...f.keys()].filter((k) => !Object.prototype.hasOwnProperty.call(positiv, k)).map((k) => 'ohne Eintrag: ' + k)
    .concat(Object.keys(positiv).filter((k) => !f.has(k)).map((k) => 'Eintrag ohne Fund: ' + k))
    // Exakt, nicht ≤: eine weitere Fundzeile in einer gelisteten Funktion ist eine neue Stelle und braucht einen Blick.
    .concat(Object.entries(positiv).filter(([k, e]) => f.has(k) && f.get(k) !== e.anzahl)
      .map(([k, e]) => k + ': ' + f.get(k) + ' Fundzeilen statt ' + e.anzahl))
    .concat(Object.entries(positiv).filter(([, e]) => e.art === 'weg' && !funktionGibtEs(kern, e.ohne)).map(([k, e]) => k + ': Weg ohne fehlt (' + e.ohne + ')'))
    .concat(Object.entries(positiv).filter(([, e]) => e.art === 'weg' && !probeGibtEs(e.probe)).map(([k, e]) => k + ': Probe fehlt (' + e.probe + ')'));
}
/* Die Probe des Wegs ohne: `tests/<datei>#<Testname>` — die Datei gibt es, und sie trägt genau diesen Testnamen. Eine Probe, die
   umbenannt wurde, macht den Wächter rot; so kann der Weg ohne nicht still aus der Suite fallen. */
function probeGibtEs(probe, lesen = (d) => { try { return fs.readFileSync(path.join(WURZEL, d), 'utf8'); } catch (_) { return null; } }) {
  if (typeof probe !== 'string' || probe.indexOf('#') < 0) return false;
  const [datei, name] = [probe.slice(0, probe.indexOf('#')), probe.slice(probe.indexOf('#') + 1)];
  const text = lesen(datei);
  return !!text && (text.indexOf("test('" + name + "'") >= 0 || text.indexOf('test("' + name + '"') >= 0);
}

test('[Ohne Wallet] jede Wallet-/eID-Stelle steht einzeln in der Liste, jeder Weg hat einen Weg ohne', () => {
  assert.deepEqual(pruefen(TEXTE), []);
  for (const [k, e] of Object.entries(POSITIVLISTE)) {
    assert.ok(e.art === 'weg' || e.art === 'begriff', k + ': art');
    assert.ok(e.grund && e.grund.length >= 8, k + ': Grund fehlt');
    if (e.art === 'weg') assert.ok(typeof e.ohne === 'string' && e.ohne && typeof e.probe === 'string', k + ': ohne und probe fehlen');
    assert.equal(k.split('|').length, 3, k + ': genau Datei|Definition|Klasse');
    assert.ok(Number.isInteger(e.anzahl) && e.anzahl >= 1, k + ': anzahl fehlt');
  }
});

test('[Ohne Wallet·Anfrage] jede Anfrage hat einen Antwortweg ohne Wallet; „nur mit Wallet/eID“ ist nicht setzbar', () => {
  const arten = /const ANFRAGE_ANTWORT_ARTEN = Object\.freeze\(\[([^\]]*)\]\)/.exec(TEXTE['vivodepot.html']);
  assert.ok(arten, 'ANFRAGE_ANTWORT_ARTEN gefunden');
  const liste = arten[1].split(',').map((s) => s.trim().replace(/['"]/g, '')).filter(Boolean);
  assert.ok(liste.some((a) => a === 'einmalpasswort' || a === 'schluesselpaar'), 'ein Antwortweg ohne Wallet: ' + liste.join(','));
  const nurWallet = /\bnurWallet\b|\bnurEid\b|pflicht\s*:\s*['"](?:eid|wallet)['"]|identifizierung\s*:\s*['"](?:wallet|eid)['"]/i;
  for (const [d, t] of Object.entries(TEXTE)) assert.doesNotMatch(t, nurWallet, d);
});

test('[Ohne Wallet·Positivkontrolle] die Wege von heute sind im Suchraum, die Wallet-Übergabe ist ausgeblendet', () => {
  const f = [...funde(TEXTE).keys()];
  for (const k of ['vivodepot.html|flowHandover|wallet', 'vivodepot.html|source_sd_jwt|oid4vp', 'vivodepot.html|source_sd_jwt|vp_token',
    'vivodepot.html|_herausgabeFormen|wallet']) assert.ok(f.includes(k), k);
  assert.ok(TEXTE['vivodepot.html'].includes("if (_handover('visible') === true && handoverFormat(sektorId)) formen.push({ id: 'handover'"), 'der Knopf hängt an der Angabe');
  assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools/format-module/zuordnung-format-angaben-modul.json'), 'utf8')).zeilen['credential-handover'].visible, false);
});

test('[Ohne Wallet·Aufruf über den Namen·Rot-Beweis] die Stelle zählt, wo sie aufgerufen wird; eine Zeile ohne Aufruf zählt in der Tabelle', () => {
  const kern = 'const FORMAT_CALLS = Object.freeze({\n  "a.show": walletVorzeigen,\n  "b.show": walletZeigen,\n});\n'
    + "function neuerWeg() {\n  return _formatFunction('a.show')();\n}\n";
  assert.deepEqual(pruefen({ 'vivodepot.html': resolveFormatCalls(kern, undefined, { withoutCalled: true }) }, {}).sort(),
    ['ohne Eintrag: vivodepot.html|FORMAT_CALLS|wallet', 'ohne Eintrag: vivodepot.html|neuerWeg|wallet']);
  assert.equal(funde({ 'vivodepot.html': resolveFormatCalls(kern, undefined, { withoutCalled: true }) }).get('vivodepot.html|FORMAT_CALLS|wallet'), 1, 'nur die Zeile ohne Aufruf');
});

test('[Ohne Wallet·Rot-Beweis] je Musterklasse fällt eine neue Stelle ohne Eintrag, ein Weg ohne Weg-ohne ebenfalls', () => {
  const muster = { wallet: 'walletVorzeigen()', oid4vp: 'openid4vp://authorize', vp_token: 'vp_token', siop: 'siopv2', mdoc: 'mdoc',
    eid: 'eID', ausweisapp: 'AusweisApp', pid: 'pid_issuer' };
  for (const [klasse, token] of Object.entries(muster)) {
    const r = pruefen({ 'vivodepot.html': 'function neuerWeg() {\n  const x = "' + token + '";\n}\n' }, {});
    assert.deepEqual(r, ['ohne Eintrag: vivodepot.html|neuerWeg|' + klasse], klasse);
    assert.deepEqual(pruefen({ 'vivodepot.html': 'function neuerWeg() {\n  // ' + token + '\n}\n' }, {}), [], klasse + ': Kommentar zählt nicht');
  }
  const positiv = { 'vivodepot.html|neuerWeg|wallet': { anzahl: 1, art: 'weg', ohne: 'gibtEsNicht', probe: 'tests/gibt-es-nicht.test.js#x', grund: 'Probe' } };
  assert.deepEqual(pruefen({ 'vivodepot.html': 'function neuerWeg() { walletVorzeigen(); }\n' }, positiv),
    ['vivodepot.html|neuerWeg|wallet: Weg ohne fehlt (gibtEsNicht)', 'vivodepot.html|neuerWeg|wallet: Probe fehlt (tests/gibt-es-nicht.test.js#x)']);
  assert.equal(probeGibtEs('tests/ohne-wallet-dateiweg.test.js#[Ohne Wallet·Datei] der Download je Wallet-Profil läuft ohne Wurf'), true, 'Positivkontrolle der Probenprüfung');
  assert.equal(probeGibtEs('tests/ohne-wallet-dateiweg.test.js#umbenannt'), false);
  // Eine ZWEITE Stelle in einer gelisteten Funktion fällt — der Eintrag deckt genau seine Zahl, nicht „alles in dieser Funktion“.
  const einStelle = { 'vivodepot.html|gelistet|wallet': { anzahl: 1, art: 'begriff', grund: 'Probe' } };
  assert.deepEqual(pruefen({ 'vivodepot.html': 'function gelistet() {\n  icon("wallet");\n}\n' }, einStelle), []);
  assert.deepEqual(pruefen({ 'vivodepot.html': 'function gelistet() {\n  icon("wallet");\n  walletVorzeigen();\n}\n' }, einStelle),
    ['vivodepot.html|gelistet|wallet: 2 Fundzeilen statt 1']);
  const nurWalletArten = "['wallet']".slice(1, -1).split(',').map((s) => s.trim().replace(/['"]/g, ''));
  assert.equal(nurWalletArten.some((a) => a === 'einmalpasswort' || a === 'schluesselpaar'), false, 'eine Liste nur mit wallet fiele');
});

/* Einträge mit „Spike, Entwicklerleiste" im Grund (15.10.2026): ihre Definition muss in einer ENTWICKLERLEISTE-Spanne liegen —
   im Kern vorhanden, nach dem Schnitt fort. Sonst stünde ein Produktweg unter dem Etikett des Spikes in der Liste. */
const SPIKE_GRUND = /Spike, Entwicklerleiste/;
function definitionDa(text, name) { return new RegExp('^(?:async )?function ' + name + '\\(|^(?:const|let|var) ' + name + '\\b', 'm').test(text); }
function spikeEintraegeAusserhalb(texte, positiv = POSITIVLISTE) {
  return Object.entries(positiv).filter(([, e]) => SPIKE_GRUND.test(e.grund)).map(([k]) => k).filter((k) => {
    const [datei, name] = k.split('|');
    const text = texte[datei] || '';
    return !definitionDa(text, name) || definitionDa(_entwicklerleisteSchneiden(text, datei), name);
  });
}

test('[Ohne Wallet·Spike] jeder Eintrag „Spike, Entwicklerleiste" nennt eine Definition in einer Entwicklerleisten-Spanne', () => {
  const spike = Object.entries(POSITIVLISTE).filter(([, e]) => SPIKE_GRUND.test(e.grund)).map(([k]) => k);
  assert.deepEqual(spike.sort(), ['vivodepot.html|_OID4VP_JWS_ALGS|oid4vp', 'vivodepot.html|_oid4vpJwsPruefen|oid4vp'], 'Positivkontrolle: die zwei Spike-Einträge');
  assert.deepEqual(spikeEintraegeAusserhalb(TEXTE), []);
});

test('[Ohne Wallet·Spike·Rot-Beweis] ein Eintrag „Spike, Entwicklerleiste" auf einer Produktdefinition fällt, ebenso einer ohne Definition', () => {
  const falsch = {
    'vivodepot.html|formatAusgabeErzeugen|wallet': { anzahl: 2, art: 'begriff', grund: 'Spike, Entwicklerleiste: falsch etikettiert' },
    'vivodepot.html|gibtEsNicht|oid4vp': { anzahl: 1, art: 'begriff', grund: 'Spike, Entwicklerleiste: fort' },
  };
  assert.deepEqual(spikeEintraegeAusserhalb(TEXTE, falsch).sort(), Object.keys(falsch).sort());
});

test('[Ohne Wallet·CSP-Hash·Rot-Beweis] ein „eID“ im Hashwert der CSP ist kein Fund; ein „eID“ daneben in derselben Zeile bleibt einer', () => {
  const nurHash = { 'vivodepot.html': '<meta http-equiv="Content-Security-Policy" content="script-src \'sha256-AbceIDx9+/=\'">' };
  assert.deepEqual([...funde(nurHash).keys()], []);
  const daneben = { 'vivodepot.html': '<meta content="script-src \'sha256-AbceIDx9+/=\' eID-Weg">' };
  assert.deepEqual([...funde(daneben).keys()], ['vivodepot.html|(kopf)|eid']);
});
