'use strict';
/* Befund BEISPIEL-ECHTE-DOMAIN (24.09.2026): Feldhilfen zeigten Beispieladressen bei echten Anbietern (Freemail- und
   Praxis-Domains). Eine Beispieladresse bei einer echten Domain kann einer echten Person
   gehören und lädt dazu ein, sie abzuschreiben. Beispiele stehen darum auf der reservierten Beispiel-Domain (RFC 2606), und zwar
   auf der, die Kern und Demo-Depots für die Persona Maria Mustermann schon nutzen: example.de (samt Unterdomänen).
   Klassenwächter: jeder Wert eines Beispiel-Textschlüssels (`….beispiel` oder ein JSON-Feld `beispiel`) in Kern, Lese-App und
   tools/, der eine Mailadresse trägt, steht auf example.de. Die Autorenadressen in den Lizenzköpfen eingebetteter Bibliotheken
   sind keine Beispiele und bleiben. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const ERLAUBT = /(^|\.)example\.de$/i;
const MAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
/* `"schluessel.beispiel": "wert"`, `'schluessel.beispiel': 'wert'` oder `"beispiel": "wert"` */
const BEISPIEL = /["']([^"'\n]*\.beispiel|beispiel)["']\s*:\s*(["'])((?:(?!\2)[^\\\n]|\\.)*)\2/g;

function dateien() {
  const raus = [path.join(REPO, 'vivodepot.html'), path.join(REPO, 'vivodepot-lesen.html')];
  const lauf = (ordner) => {
    for (const e of fs.readdirSync(ordner, { withFileTypes: true })) {
      const p = path.join(ordner, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') lauf(p); }
      else if (/\.(json|js)$/.test(e.name)) raus.push(p);
    }
  };
  lauf(path.join(REPO, 'tools'));
  return raus;
}
function funde(text, wo) {
  const raus = [];
  for (const m of text.matchAll(BEISPIEL)) {
    for (const a of m[3].matchAll(MAIL)) if (!ERLAUBT.test(a[1])) raus.push(wo + ' ' + m[1] + ': ' + a[0]);
  }
  return raus;
}

test('[Beispiel-Domain·Klasse] jede Mailadresse in einem Beispiel-Textschlüssel steht auf example.de', () => {
  const alle = dateien();
  let beispiele = 0;
  const f = [];
  for (const p of alle) {
    const text = fs.readFileSync(p, 'utf8');
    beispiele += [...text.matchAll(BEISPIEL)].length;
    f.push(...funde(text, path.relative(REPO, p)));
  }
  assert.ok(beispiele > 100, 'Kontrolle: Beispiel-Schlüssel werden gefunden (' + beispiele + ')');
  assert.deepEqual(f, []);
});

test('[Beispiel-Domain·Klasse·Rot-Beweis] die drei früheren Beispiele würden gefunden, die Persona-Adressen nicht', () => {
  // Die früheren Adressen aus Teilen gebaut, damit diese Datei selbst den Klassenwächter über tests/ besteht.
  const alt = (lokal, domain) => [lokal, domain].join('@');
  assert.equal(funde('"administration.furtherEmailAddress.beispiel": "' + alt('mariam', 'gmx.de') + ' (alte Adresse)"', 'x').length, 1);
  assert.equal(funde("'administration.protonMailEncryptedEmail.beispiel': '" + alt('maria.mustermann', 'proton.me') + "'", 'x').length, 1);
  assert.equal(funde('"beispiel": "' + alt('kontakt', 'praxis.de') + '"', 'x').length, 1);
  assert.deepEqual(funde('"identity.email.beispiel": "maria.mustermann@example.de"', 'x'), []);
  assert.deepEqual(funde('"institutionsFeld/email.beispiel": "kontakt@praxis.example.de"', 'x'), []);
});

/* ── Ausgedehnt auf tests/ und Fixtures (24.09.2026) ──────────────────────────────────────────────────────
   Dieselbe Klasse in den Proben: Persona- und Platzhalter-Adressen standen bei echten Anbietern (Freemail, erfundene
   Praxis- und Firmendomains, die es geben kann). Jede Mailadresse in tests/ steht jetzt auf einer reservierten Domain
   (RFC 2606/6761: example.*, .example, .invalid, .test) oder ist benannt ausgenommen. Die Ausnahmen tragen je einen Grund
   und sind so eng wie möglich: fremde Musterdateien werden unverändert geprüft, nicht umgeschrieben. */
const RESERVIERT = /(^|\.)(example|invalid|test|localhost)$|(^|\.)example\.(de|org|com|net)$/i;
const ADRESSE = /[A-Za-z0-9_%+-](?:[A-Za-z0-9._%+-]*[A-Za-z0-9_%+-])?@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;
const AUSNAHMEN_TESTS = [
  { praefix: 'tests/fixtures/edci-europass-', grund: 'amtliche Europass-Musterdateien der EU, unverändert als Eingabe geprüft' },
  { praefix: 'tests/fixtures/ob3-', grund: 'Testdateien des offiziellen 1EdTech-Prüfers (Apache-2.0), unverändert als Eingabe geprüft — U2-ADR-445, ob3-QUELLE.md' },
  { adresse: 'bestellung@bzga.de', grund: 'Bestelladresse einer Bundesbehörde im amtlichen Wortlaut (BMJ-Textbausteine)' },
  { domain: 'vivodepot.de', grund: 'eigene Funktionsadressen' },
  // Über die SHA-256 des Inhalts, nicht über den Pfad (Wort der Gegenlesung 03.10.2026; Entfall-Bedingung keine): enger als ein Pfad —
  // jede Änderung, auch eine neue Fassung, fällt auf und wird bewusst nachgezogen — und ohne zurückgehaltene Pfade im öffentlichen Text.
  { sha256: 'bbdfb4e6acbed2f322c4a766c527d760a87a7c21d1d376a570a0c8a2b8512132', grund: 'amtliche Fremd-Fixture unverändert (fundingjson.org v1.1.0)' },
  { sha256: '8bae002c25e723db7ee1f26afde680ae1a2b1a8f6b4b4b0fd65dc3becb090aae', grund: 'Fremd-Fixture unverändert (JSF 0.82 aus CycloneDX 1.6.2), nennt die Autorenadresse des Schemas' },
  { sha256: '1bf51524b5183bb7eec79c0cd8235ac785f5748faff235eef7047bccfd730e0d', grund: 'interne Probe, verlangt die Absenderadresse eines Werkzeugs im Klartext' },
  { sha256: 'e4a3b687ef571b104ca1c6b1ca031e1bfc4903a8ba09443c6547e11fed53e947', grund: 'eingefrorener Beispieltext früher ausgelieferter Fassungen; Datei nur intern, der heutige Kern enthält die Adressen nicht (Entscheid 01.12.2026)' },
];
function ausgenommen(rel, adresse, domain, inhaltHash) {
  return AUSNAHMEN_TESTS.some((a) => (a.praefix && rel.startsWith(a.praefix)) || (a.sha256 && a.sha256 === inhaltHash)
    || (a.adresse && a.adresse === adresse.toLowerCase()) || (a.domain && a.domain === domain.toLowerCase()));
}
/* Jede Adresse eines Textes mit ihrer Domain, in der Reihenfolge des Textes: dieselben Treffer wie `text.matchAll(ADRESSE)`,
   aber vom At-Zeichen aus gesucht statt von jedem Zeichen aus (der Grund steht unten bei den Proben des Suchers).
   Der Lokalteil ist der Lauf seiner Zeichen unmittelbar vor dem At-Zeichen, ohne führende Punkte und nicht auf einen Punkt
   endend; er reicht nie in den vorigen Treffer zurück. Die Domain liest derselbe Ausdruck wie im Muster, ab dem At-Zeichen. */
const LOKAL_ZEICHEN = /[A-Za-z0-9._%+-]/;
const DOMAIN_AB_HIER = /[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/y;
function adressen(text) {
  const raus = [];
  let frei = 0;   // das Ende des vorigen Treffers
  for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
    let anfang = at;
    while (anfang > frei && LOKAL_ZEICHEN.test(text[anfang - 1])) anfang--;
    while (anfang < at && text[anfang] === '.') anfang++;
    if (anfang === at || text[at - 1] === '.') continue;
    DOMAIN_AB_HIER.lastIndex = at + 1;
    const domain = DOMAIN_AB_HIER.exec(text);
    if (!domain) continue;
    frei = DOMAIN_AB_HIER.lastIndex;
    raus.push({ adresse: text.slice(anfang, frei), domain: domain[0] });
  }
  return raus;
}
function adressFunde(text, rel) {
  const raus = [];
  const inhaltHash = require('node:crypto').createHash('sha256').update(text, 'utf8').digest('hex');
  for (const { adresse, domain } of adressen(text)) {
    if (RESERVIERT.test(domain) || ausgenommen(rel, adresse, domain, inhaltHash)) continue;
    raus.push(rel + ': ' + adresse);
  }
  return raus;
}
function probenDateien() {
  const raus = [];
  const lauf = (ordner) => {
    for (const e of fs.readdirSync(ordner, { withFileTypes: true })) {
      const p = path.join(ordner, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') lauf(p); }
      else if (/\.(js|mjs|cjs|json|jsonld|html|md|txt|xml|csv|vcf|ics|yml|yaml)$/.test(e.name)) raus.push(p);
    }
  };
  lauf(path.join(REPO, 'tests'));
  return raus;
}

test('[Beispiel-Domain·Klasse·Proben] jede Mailadresse in tests/ steht auf einer reservierten Domain oder ist benannt ausgenommen', () => {
  const dateien = probenDateien();
  assert.ok(dateien.length > 1000, 'Kontrolle: der Proben-Bestand wird gelesen (' + dateien.length + ')');
  const f = [];
  for (const p of dateien) f.push(...adressFunde(fs.readFileSync(p, 'utf8'), path.relative(REPO, p).split(path.sep).join('/')));
  assert.deepEqual(f, []);
});

test('[Beispiel-Domain·Klasse·Proben·Rot-Beweis] eine Persona bei einem echten Anbieter wird gefunden, reservierte und ausgenommene nicht', () => {
  const echt = ['elisabeth.ews', 'proton.me'].join('@');
  assert.deepEqual(adressFunde('mail: "' + echt + '"', 'tests/fixtures/x.json'), ['tests/fixtures/x.json: ' + echt]);
  assert.equal(adressFunde('a@' + ['b', 'de'].join('.'), 'tests/x.test.js').length, 1);
  assert.deepEqual(adressFunde('elisabeth.ews@example.de a@b.example.de x@y.invalid', 'tests/x.test.js'), []);
  assert.deepEqual(adressFunde(echt, 'tests/fixtures/edci-europass-muster.xml'), []);
  assert.deepEqual(adressFunde("ziel: 'Person.@art.tief'", 'tests/x.test.js'), [], 'kein gültiger Lokalteil, keine Adresse');
});

test('[Beispiel-Domain·Ausnahme·Inhalt·Rot-Beweis] eine Ausnahme über die SHA-256 deckt nur genau diesen Inhalt, keine geänderte Fassung', () => {
  const sha = (t) => require('node:crypto').createHash('sha256').update(t, 'utf8').digest('hex');
  const fassung = '{ "version": "v1.1.0" }\n';
  AUSNAHMEN_TESTS.push({ sha256: sha(fassung), grund: 'Rot-Beweis' });
  try {
    assert.equal(ausgenommen('tests/fixtures/x.json', 'probe@example.com', 'example.com', sha(fassung)), true, 'genau dieser Inhalt: ausgenommen');
    assert.equal(ausgenommen('tests/fixtures/x.json', 'probe@example.com', 'example.com', sha(fassung.replace('v1.1.0', 'v1.2.0'))), false, 'neue Fassung: nicht ausgenommen');
    assert.equal(ausgenommen('tests/fixtures/x.json', 'probe@example.com', 'example.com', sha(fassung + ' ')), false, 'ein Zeichen mehr: nicht ausgenommen');
    // Eine dritte Datei mit derselben Adresse, aber anderem Inhalt bleibt rot: die Ausnahme gilt dem Inhalt, nicht der Adresse.
    assert.equal(ausgenommen('tests/fixtures/dritte.json', 'probe@example.com', 'example.com', sha('{ "anderes": 1 }\n')), false, 'dritte Datei: nicht ausgenommen');
  } finally { AUSNAHMEN_TESTS.pop(); }
});

/* ── Der Sucher selbst: dieselben Treffer wie das Muster ADRESSE, in linearer Zeit ─────────────────────────
   Das Muster setzt an JEDEM Zeichen eines Laufs aus Buchstaben und Ziffern neu an und läuft bis an dessen Ende, ehe es
   merkt, dass kein `@` folgt: quadratisch mit der Lauflänge, und tests/ trägt eingebettete Schriften, Schlüssel und Bilder
   in Läufen von Hunderttausenden Zeichen. Gemessen: 19 s für den einen Durchgang über tests/. */
const referenzAdressen = (text) => [...text.matchAll(ADRESSE)].map((m) => ({ adresse: m[0], domain: m[1] }));

test('[Beispiel-Domain·Sucher] dieselben Treffer wie das Muster, an Grenzfällen', () => {
  // `#` steht für das At-Zeichen: ausgeschrieben fände die Probe über tests/ diese Zeilen selbst.
  const faelle = [
    'a#b.de', 'x a#b.de y', 'a.b#c.de', '.a#b.de', 'a.#b.de', '..a..b#c.de', '.#b.de', '#b.de', 'a#', 'a#b', 'a#b.d', 'a#b.de.',
    'a#b.de#c.de', 'a#b.de c#d.de', 'a#b.dec#d.de', 'a##b.de', 'a#b..de', 'a#-b.de', 'a#b-.de', 'a#b.c.d.ef', 'a#b.de1', 'a#b.d1e',
    'a+b%c_d-e#f.gh', 'ä#b.de', 'aä#b.de', 'äa#b.de', 'a#bä.de', 'a b#c.de', 'a\nb#c.de', "ziel: 'Person.#art.tief'", '',
    'a#b.de,c#d.de;e#f.gh', '<a#b.de>', 'mailto:a#b.de?x=y#z.de', 'a#b.de.c#d.ef', 'x.y.z#a.b.c.de#e.fg', 'a.b.c#d', '###', 'a#b.de#',
  ].map((t) => t.replace(/#/g, '@'));
  for (const text of faelle) assert.deepEqual(adressen(text), referenzAdressen(text), JSON.stringify(text));
  assert.ok(faelle.filter((t) => referenzAdressen(t).length).length > 15, 'die Grenzfälle treffen kaum: die Probe misst dann nichts');
});

test('[Beispiel-Domain·Sucher] dieselben Treffer wie das Muster, an zufällig gebauten Texten', () => {
  let s = 20261202;
  const zufall = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; };
  const VORRAT = ['a', 'b', 'Z', '9', '_', '%', '+', '-', '.', '@', '@', '@', ' ', '.de', '.org', 'x.y', 'ä', '\n'];
  let treffer = 0;
  for (let i = 0; i < 3000; i++) {
    let text = '';
    for (let j = zufall(24); j >= 0; j--) text += VORRAT[zufall(VORRAT.length)];
    const soll = referenzAdressen(text);
    treffer += soll.length;
    assert.deepEqual(adressen(text), soll, JSON.stringify(text));
  }
  assert.ok(treffer > 100, 'die gewürfelten Texte treffen kaum (' + treffer + '): die Probe misst dann nichts');
});

test('[Beispiel-Domain·Sucher] ein langer Lauf ohne Adresse: in linearer Zeit durchsucht', () => {
  /* 80.000 Zeichen wie aus einer eingebetteten Schrift, die Adresse erst ganz am Ende. Das Muster braucht dafür Sekunden. */
  const text = 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo'.repeat(2300) + ' ' + ['probe', 'example.de'].join('@');
  const start = process.hrtime.bigint();
  const gefunden = adressen(text);
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.deepEqual(gefunden, [{ adresse: ['probe', 'example.de'].join('@'), domain: 'example.de' }]);
  assert.ok(ms < 500, 'der Sucher brauchte ' + ms.toFixed(0) + ' ms (Frist 500 ms); er wächst wieder quadratisch mit der Lauflänge');
});
