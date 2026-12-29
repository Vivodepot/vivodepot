'use strict';
/* Pod-Brücke, Austausch-Brücke und Abholseite (pod/, share/austausch/, abholen/) tragen im Repo nur Struktur und Verhalten; Texte, Marke,
   Herkünfte, Vokabular, Gestaltung und Icon setzt tools/lib/seiten-fertigen.js vor der Auslieferung aus Modulen ein (22.12.2026). Gehalten:
   1. Fehlt ein Text, eine Herkunft, die Marke oder ein Stilteil, bricht der Schritt ab und nennt die Lücke.
   2. Die fertige Seite ist an keiner Stelle leer und trägt keinen Platzhalter; jeder Satz der Skripte steht in TEXT_KENNUNGEN.
   3. Eine andere Sprache und eine andere Marke entstehen allein durch Module; die Skripte bleiben Zeichen für Zeichen die Quelle,
      bis auf die Plätze für Angaben aus Standards (`angabenIn`).
   4. Die Quellen tragen keinen Treffer der Kern-Inventur und keine Kopie von Stilblatt oder Icon (mit Rot-Beweis).
   5. Die ungefertigte Seite tut nichts: kein Zuhörer, keine Anfrage. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const F = require('../tools/lib/seiten-fertigen.js');
const K = require('../tools/kern-inventur.js');

const WURZEL = path.join(__dirname, '..');
const quelle = (d) => fs.readFileSync(path.join(WURZEL, d), 'utf8');
const AUS_ANGABEN = new Set(Object.values(F.DIENSTSEITEN).flatMap((e) => e.angabenIn || []));
const EINGESETZT = Object.keys(F.DIENSTSEITEN).filter((o) => F.DIENSTSEITEN[o].texte === 'eingesetzt');
const kopie = () => JSON.parse(JSON.stringify(F.moduleLesen()));
const modulWert = (js) => JSON.parse(/const SEITEN_MODULE = ([\s\S]*?);\n\/\* SEITEN-MODULE:END \*\//.exec(js)[1]);
const rot = (ordner, aendern, muster) => { const m = kopie(); aendern(m, m.dienst[ordner]); assert.throws(() => F.dienstseiteFertigen(m, ordner), muster); };
const entfernen = (o, kennung) => { const weg = kennung.split('.'); const letzte = weg.pop(); delete weg.reduce((x, t) => x[t], o)[letzte]; };

test('[Dienstseiten·Fertigen] jeder fehlende Text bricht ab und nennt Datei und Kennung', () => {
  assert.deepEqual(EINGESETZT, ['share/austausch', 'pod']);
  for (const ordner of EINGESETZT) for (const k of F.kennungen(kopie().dienst[ordner].sprachen.de.bruecke)) {
    rot(ordner, (m, d) => { delete d.sprachen.de.bruecke[k]; }, (e) => e.message.includes(ordner + '/sprachen/de.json') && e.message.includes('Text fehlt: bruecke.' + k));
  }
  for (const k of F.kennungen(kopie().dienst.abholen.sprachen.en).filter((x) => x !== 'sprache' && x !== 'schreibrichtung')) {
    rot('abholen', (m, d) => entfernen(d.sprachen.en, k), (e) => e.message.includes('abholen/sprachen/en.json') && e.message.includes('Text fehlt: ' + k));
  }
});

test('[Dienstseiten·Fertigen] Text ohne Stelle, Herkunft, Marke, Gebietsschema und Stil brechen ab', () => {
  for (const ordner of EINGESETZT) {
    rot(ordner, (m, d) => { d.sprachen.de.bruecke.verwaist = 'x'; }, /Text ohne Stelle in Seite und Skript: bruecke\.verwaist/);
    rot(ordner, (m, d) => { delete d.sprachen.de.gebietsschema; }, /gebietsschema fehlt/);
    rot(ordner, (m, d) => { d.verzeichnis.standard = 'yy'; }, /Standardsprache fehlt/);
    rot(ordner, (m, d) => { d.konfiguration = ''; }, /konfiguration\.js: Bereich SEITEN-MODULE/);
    for (const falsch of [undefined, [], ['https://a.example/pfad'], ['http://a.example'], ['*'], ['null'], ['https://a.example', 'https://b.example/']]) {
      rot(ordner, (m) => { m.betrieb.herkuenfte = falsch; }, /betrieb\.json: herkuenfte fehlt oder nennt keine reine https-Herkunft/);
    }
  }
  for (const ordner of Object.keys(F.DIENSTSEITEN)) rot(ordner, (m) => { delete m.marke.name; }, /Marken-Modul: name fehlt/);
  rot('abholen', (m, d) => { d.sprachen.en.verwaist = 'x'; }, /en\.json: Text ohne Stelle: verwaist/);
});

/* Die Funde der Kern-Sperre in einer Datei, gemessen wie am ganzen Stand: ein Baustein des Verzeichnisses tools/service-files.json trägt das Wissen
   seines Standards, jede andere Datei nicht. */
let _kernFunde = null;
const imKern = (datei) => (_kernFunde = _kernFunde || K.messen(WURZEL)).filter((f) => f.datei === datei);

test('[Dienstseiten·Angaben] Codesysteme, Rolle, Assertion-Typ und Signaturverfahren kommen aus Modulen; ohne sie wird nichts gebaut', () => {
  const m = F.moduleLesen();
  const fhir = m.formate.zeilen.fhir;
  const daten = F.dienstseiteFertigen(m, 'abholen')['abholen-daten.js'], austausch = F.dienstseiteFertigen(m, 'share/austausch');
  assert.ok(daten.includes("{ system: '" + fhir.codes.eintragend.system + "', code: '" + m.angaben.beteiligungAusfuehrend + "' }"));
  assert.ok(austausch['gegenstelle.js'].includes("{ system: '" + fhir.systeme.loinc + "', code: def.code }"));
  assert.ok(austausch['smart-backend.js'].includes("client_assertion_type: '" + m.angaben.assertionTyp + "'"));
  assert.ok(austausch['smart-backend.js'].includes("var VORRANG = Object.freeze(['ES384', 'ES256']);"), 'das stärkere Verfahren zuerst');
  for (const [ordner, e] of Object.entries(F.DIENSTSEITEN)) for (const s of e.angabenIn || []) {
    assert.deepEqual(imKern(ordner + '/' + s), [], ordner + '/' + s + ': die Quelle trägt keine Angabe');
    assert.doesNotMatch(F.dienstseiteFertigen(m, ordner)[s], /\{\{/, ordner + '/' + s);
    rot(ordner, (x) => { x.angaben = {}; }, /kein Modul seitenAngaben/);
    rot(ordner, (x, d) => { d.angabenSkripte[s] = d.angabenSkripte[s].replace(/'\{\{[A-Za-z]+\}\}'/g, "''"); }, /kein Platz für eine Angabe/);
    rot(ordner, (x, d) => { d.angabenSkripte[s] += "\nvar x = '{{fremd}}';\n"; }, /Angabe fehlt oder ist ungültig: fremd/);
  }
  rot('abholen', (x) => { delete x.formate.zeilen.fhir.codes.eintragend; }, /ungültig: beteiligungAusfuehrend/);
  rot('abholen', (x) => { x.angaben.beteiligungAusfuehrend = "x' + fetch('"; }, /ungültig: beteiligungAusfuehrend/);
  rot('share/austausch', (x) => { delete x.formate.zeilen.fhir.systeme.loinc; }, /ungültig: dokumentTypSystem/);
  rot('share/austausch', (x) => { delete x.angaben.assertionTyp; }, /ungültig: assertionTyp/);
  // Pod-Brücke: die Namensräume stehen in JSON-LD, das die Seite schreibt.
  for (const s of ['bruecke.js', 'lws.js']) assert.deepEqual(K.messenText(quelle('pod/' + s), 'pod/' + s).filter((f) => f.art === 'fachadresse'), [], 'pod/' + s);
  for (const k of ['lws', 'lwsKontext', 'dpv']) for (const falsch of [undefined, '', 'acl', "https://a.example/x#>. <b", 'https://a.example/x y#']) {
    rot('pod', (x) => { x.angaben.podVokabulare[k] = falsch; }, new RegExp('podVokabulare fehlt oder ist ungültig: ' + k));
  }
  rot('pod', (x) => { x.angaben.podVokabulare.lws = 'https://www.w3.org/ns/lws'; }, /ungültig: lws/);
  for (const s of ['de', 'en']) for (const falsch of [undefined, [], 'geheim', ['a|b'], ['']]) {
    rot('pod', (x, d) => { d.sprachen[s].geheimwoerter = falsch; }, new RegExp(s + '\\.json: geheimwoerter fehlt oder ist ungültig'));
  }
  for (const falsch of [undefined, [], 'ES384']) rot('share/austausch', (x) => { x.angaben.signaturVorrang = falsch; }, /ungültig: signaturVorrang/);
  for (const falsch of ['none', 'HS256', 'RS256']) rot('share/austausch', (x) => { x.angaben.signaturVorrang = [falsch]; }, /Signaturverfahren ohne Beschreibung im Skript/);
});

test('[Dienstseiten·Fertigen] die fertige Seite ist an keiner Stelle leer und trägt keinen Platzhalter der Marke', () => {
  const m = F.moduleLesen();
  for (const ordner of Object.keys(F.DIENSTSEITEN)) {
    const aus = F.dienstseiteFertigen(m, ordner);
    for (const [datei, inhalt] of Object.entries(aus)) {
      assert.ok(inhalt.length > 20, ordner + '/' + datei);
      if (Buffer.isBuffer(inhalt)) continue;
      assert.doesNotMatch(inhalt, /data-fertigen|\{name\}|SEITEN_MODULE = null|lang="und"/, ordner + '/' + datei);
      for (const x of inhalt.matchAll(/<([a-z0-9]+)\b[^<>]* data-t="([^"]+)"[^<>]*>([\s\S]*?)<\/\1>/g)) assert.ok(x[3].trim(), datei + ': ' + x[2]);
    }
  }
  assert.match(F.dienstseiteFertigen(m, 'pod')['bruecke.html'], /<html lang="de" dir="ltr">[\s\S]*<title>Vivodepot — Pod-Brücke<\/title>/);
  assert.match(F.dienstseiteFertigen(m, 'share/austausch')['bruecke.html'], /<title>Vivodepot — An eine Institution senden<\/title>/);
});

test('[Dienstseiten·Fertigen] jeder Satz der Skripte steht in TEXT_KENNUNGEN, und jede Kennung wird gebraucht', () => {
  for (const ordner of EINGESETZT) {
    const js = quelle(ordner + '/bruecke.js');
    const liste = F.ausSkript(js, ordner);
    const ohneListe = js.replace(/const TEXT_KENNUNGEN = [\s\S]*?\]\);/, '') + (ordner === 'pod' ? quelle('pod/solid-oidc.js') : '');
    for (const m of ohneListe.matchAll(/\bsatz\('([a-z-]+)'[,)]/g)) assert.ok(liste.includes(m[1]), ordner + ': ' + m[1]);
    // „auftrag-“ + Art: die drei Arten der Ablage.
    for (const k of liste) assert.ok(ohneListe.includes("'" + k + "'") || /^auftrag-(eigen|link|stelle)$/.test(k), ordner + ': ' + k + ' ungenutzt');
  }
});

/* Was die Brücke eines Ordners unter `S` anspricht: die Quelldatei zu den Standards, geladen wie auf der Seite. */
function standards(ordner, K) {
  if (ordner === 'pod') return require('../pod/solid-speicher.js');
  const self = { VD_AUSTAUSCH_KONFIG: K };
  vm.runInNewContext(quelle(ordner + '/smart-backend.js'), { self, URL, URLSearchParams });
  return self.VD_SMART;
}

/* Führt den Kopf eines Brücken-Skripts aus (Texte, Satz-Tabelle, Anzeige) und liefert, was die Seite zu einer Kennung zeigt. */
function anzeige(ordner) {
  const js = quelle(ordner + '/bruecke.js');
  const bis = (von, ende) => js.slice(js.indexOf(von), js.indexOf(ende, js.indexOf(von)) + ende.length);
  const k = { K: modulWert(F.dienstseiteFertigen(F.moduleLesen(), ordner)['konfiguration.js']), gezeigt: null, konsole: [] };
  k.S = standards(ordner, k.K);
  k.zeigen = (id, t) => { k.gezeigt = t; };
  k.console = { error: (...a) => k.konsole.push(a) };
  let teil = bis('  const TEXT_KENNUNGEN', ']);') + '\n' + bis('  function satz(', '\n  }\n') + bis('  const FEHLER_SAETZE', ']]);') + '\n';
  if (ordner === 'pod') teil += bis('  function fehler(', '\n  }\n') + 'this.zeig = function (c) { fehler(c); return gezeigt; };';
  else teil += bis('  function fehlerSatz(', '\n  }\n') + 'this.zeig = fehlerSatz;';
  vm.runInNewContext(teil, k);
  return k;
}

test('[Dienstseiten·Fehler] zu jeder Kennung der Skripte steht ein Satz, keine Kennung kommt auf die Seite', () => {
  // Diese Kennungen haben bewusst nur den allgemeinen Satz: Fehler im Bau, nicht in der Bedienung.
  const NUR_ALLGEMEIN = { pod: /^(text-|seiten-module-fehlen$)/, 'share/austausch': /^(text-|seiten-module-fehlen$|methode$|gegenstelle-|dokument-|verfahren-unbekannt$|assertion-unvollstaendig$|signatur-laenge$)/ };
  for (const ordner of EINGESETZT) {
    const k = anzeige(ordner), allgemein = k.K.texte['fehler-allgemein'];
    const codes = new Set();
    for (const d of fs.readdirSync(path.join(WURZEL, ordner)).filter((x) => x.endsWith('.js'))) {
      for (const m of quelle(ordner + '/' + d).matchAll(/new Error\('([^']+)'( \+)?/g)) codes.add(m[1] + (m[2] ? '500' : ''));
    }
    assert.ok(codes.size > 15, ordner + ': ' + codes.size);
    for (const c of codes) {
      const satz = k.zeig(c);
      assert.ok(satz && !satz.includes(c) && /[.!]$/.test(satz), ordner + ': ' + c + ' -> ' + satz);
      if (!NUR_ALLGEMEIN[ordner].test(c)) assert.notEqual(satz, allgemein, ordner + ': ' + c + ' hat keinen eigenen Satz');
    }
    assert.equal(k.zeig('Failed to fetch'), allgemein, ordner + ': fremde Meldung des Browsers');
  }
});

test('[Dienstseiten·Fehler] eine engere Kennung geht vor der weiteren; die Konsole nennt die Kennung', () => {
  const p = anzeige('pod'), a = anzeige('share/austausch');
  for (const [c, anfang] of [['token-nicht-dpop', 'Dieser Pod-Anbieter'], ['token-400-invalid_grant', 'Die Anmeldung beim'], ['id-token-abgelaufen', 'Die Anmeldung ist abgelaufen'],
    ['id-token-nonce', 'Die Anmeldung beim'], ['anmeldung-access_denied', 'Die Anmeldung wurde abgebrochen'], ['anmeldung-server_error', 'Die Anmeldung beim'], ['webid-profil-404', 'Ihr WebID-Profil ließ'],
    ['webid-aussteller-nicht-im-profil', 'Ihr WebID-Profil nennt'], ['ablauf-jahresende', 'Dieses Ablaufdatum'], ['ablauf-412', 'Die Liste der Ablagen'], ['grant:zweck', 'Es wurde nichts abgelegt'],
    ['grant-dienst-500', 'Die Ablage ist nicht vollständig'], ['ersetzen-etag', 'Die Datei im Pod wurde inzwischen geändert'], ['ersetzen-nur-depot', 'Als eigene Sicherung'], ['ersetzen-500', 'Die Datei wurde nicht ersetzt'],
    ['keine-datei', 'Bitte wählen Sie zuerst eine Datei.'], ['liste-abgleich-aus', 'Die Liste der Ablagen ließ sich nicht abgleichen. Nichts wurde geändert'], ['nicht-chiffrat:form', 'Diese Datei ist keine passende verschlüsselte Datei aus Vivodepot']]) {
    assert.ok(p.zeig(c).startsWith(anfang), c + ' -> ' + p.gezeigt);
  }
  p.konsole.length = 0;
  p.zeig('ersetzen-500');
  assert.deepEqual(p.konsole.map((z) => [...z]), [['pod-bruecke', 'ersetzen-500']]);
  p.zeig('');
  assert.equal(p.gezeigt, '', 'eine leere Kennung leert die Stelle');
  assert.equal(p.konsole.length, 1);
  assert.equal(a.zeig('netz'), 'Nicht gesendet. Die Institution ist nicht erreichbar. Bitte später erneut versuchen.');
  assert.equal(a.zeig('gesendet-unklar'), 'Es ist nicht sicher, ob das Dokument angekommen ist. Bitte fragen Sie bei der Institution nach, bevor Sie es erneut senden.');
  assert.equal(a.zeig('token-fehlt'), 'Nicht gesendet. Die Anmeldung bei der Institution ist fehlgeschlagen.');
  assert.equal(a.zeig('signatur-laenge'), 'Nicht gesendet.');
});

test('[Dienstseiten·Module] andere Standardsprache und andere Marke allein durch Module', () => {
  const m = kopie();
  m.marke.name = 'Stadtbank Depot';
  m.betrieb.herkuenfte = ['https://depot.stadtbank.example'];
  for (const ordner of Object.keys(F.DIENSTSEITEN)) {
    const d = m.dienst[ordner];
    const neu = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? (k === 'dateiname-abgeholt' ? 'abgeholt.depot' : 'xx ' + v) : neu(v)]));
    d.sprachen.xx = Object.assign(neu(d.sprachen.de), { sprache: 'xx', schreibrichtung: 'rtl' }, F.DIENSTSEITEN[ordner].texte === 'eingesetzt' ? { gebietsschema: 'fr-FR' } : {}, d.sprachen.de.geheimwoerter ? { geheimwoerter: ['xxwort'] } : {});
    d.verzeichnis.sprachen.push('xx'); d.verzeichnis.standard = 'xx';
    const aus = F.dienstseiteFertigen(m, ordner);
    for (const [datei, inhalt] of Object.entries(aus)) if (datei.endsWith('.html')) {
      assert.match(inhalt, /<html lang="xx" dir="rtl">/);
      assert.doesNotMatch(inhalt.replace(/<!--[\s\S]*?-->/g, ''), /vivodepot/i, ordner + '/' + datei);
      assert.match(inhalt, /<title>Stadtbank Depot/);
    }
    const w = modulWert(aus['konfiguration.js']);
    if (ordner === 'pod') assert.ok(['xxwort', 'schluessel', 'passphrase'].every((x) => w.geheimwoerter.includes(x)), 'die Wörter aller Sprachen gelten, nicht nur die der Standardsprache');
    delete w.vokabular;   // die feste Adresse des Feldregisters ist keine Marke
    assert.doesNotMatch(JSON.stringify(w), /vivodepot/i, ordner);
    if (aus['sprachen/xx.json']) { assert.match(aus['sprachen/xx.json'], /Stadtbank Depot/); assert.doesNotMatch(aus['sprachen/xx.json'], /vivodepot/i); continue; }
    assert.deepEqual([w.sprache, w.gebietsschema, w.herkuenfte], ['xx', 'fr-FR', ['https://depot.stadtbank.example']]);
    assert.match(aus['bruecke.html'], /<h1 class="vd-h1" data-t="titel">xx /);
  }
  assert.equal(modulWert(F.dienstseiteFertigen(m, 'pod')['konfiguration.js']).texte['client-name'], 'xx Stadtbank Depot Pod-Brücke');
});

test('[Dienstseiten·Vokabular] der Access Request nennt dieselbe feste Adresse wie das Feldregister', () => {
  const { ADRESS_BASIS } = require('../tools/lib/feldregister-adressen.js');
  assert.deepEqual(modulWert(F.dienstseiteFertigen(F.moduleLesen(), 'pod')['konfiguration.js']).vokabular, { namensraum: 'https://register.vivodepot.de/ns#', feld: ADRESS_BASIS,
    lws: 'https://www.w3.org/ns/lws#', lwsKontext: 'https://www.w3.org/ns/lws/v1', dpv: 'https://w3id.org/dpv#' });
});

test('[Dienstseiten·Symbole] Form, Größe und Strichstärke kommen aus der Gestaltung; ohne sie wird nichts gebaut', () => {
  const m = kopie(), s = m.stil.symbole, seite = () => F.dienstseiteFertigen(m, 'pod')['bruecke.html'];
  assert.doesNotMatch(quelle('pod/bruecke.html'), /<path|stroke/, 'die Quelle zeichnet nichts');
  assert.equal(seite().split(s.shapes.eye).length, 4);
  assert.equal(seite().split(s.shapes.key).length, 4);
  assert.equal(seite().split('width="' + s.size + '" height="' + s.size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + s.stroke + '"').length, 7);
  s.stroke = 3; s.shapes.eye = '<circle cx="1" cy="1" r="1"/>';
  assert.ok(seite().includes('stroke-width="3"') && seite().includes('><circle cx="1" cy="1" r="1"/></svg>'), 'eine andere Gestaltung allein durch das Modul');
  for (const aendern of [(x) => { delete x.stil.symbole; }, (x) => { delete x.stil.symbole.shapes.key; }, (x) => { x.stil.symbole.shapes.eye = '<path d="M0 0" onload="x()"/>'; }, (x) => { x.stil.symbole.shapes.eye = '<script/>'; }]) {
    rot('pod', aendern, /symbole\.shapes fehlt oder ist ungültig/);
  }
  rot('pod', (x) => { delete x.stil.symbole.stroke; }, /Maße der Symbole fehlen/);
  rot('pod', (x) => { delete x.erscheinung.symbols.frame; }, /Maße der Symbole fehlen/);
});

/* Die Seiten mit eigener Herkunft sehen aus wie die Teilen-Seiten: Token und Formatvorlagen kommen aus dem Bereich TEILEN-ERSCHEINUNG. */
const LAUFZEIT = JSON.parse(quelle('tools/erscheinung/definition.json')).grundwerte.person.token;   // die Farbe der Person setzt die Anwendung
function gestaltungsFehler(aus) {
  const css = Object.entries(aus).filter(([d]) => d.endsWith('.css')).map(([, i]) => i).join('\n');
  const f = [];
  for (const [datei, html] of Object.entries(aus)) if (datei.endsWith('.html')) {
    if (!/<body class="vd-formate"/.test(html)) f.push(datei + ': body ohne vd-formate');
    for (const m of html.matchAll(/<(button|h1|h2|input|select)\b([^>]*)>/g)) {
      if (m[1] === 'input' && /type="file"/.test(m[2])) continue;   // die Dateiauswahl zeichnet der Browser
      if (!/class="vd-/.test(m[2])) f.push(datei + ': ' + m[1] + ' ohne Formatvorlage');
    }
    for (const k of new Set([...html.matchAll(/class="(vd-[\w-]+)"/g)].map((m) => m[1]))) if (!new RegExp('\\.' + k + '(?![\\w-])').test(css)) f.push(datei + ': keine Regel für ' + k);
  }
  for (const v of new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]))) if (!LAUFZEIT.includes(v) && !css.includes(v + ':')) f.push('Token fehlt: ' + v);
  return f;
}

test('[Dienstseiten·Gestaltung] jedes Element trägt seine Formatvorlage, jede Vorlage und jedes Token steht im Stilblatt der Seite', () => {
  for (const ordner of Object.keys(F.DIENSTSEITEN)) assert.deepEqual(gestaltungsFehler(F.dienstseiteFertigen(F.moduleLesen(), ordner)), [], ordner);
});

test('[Dienstseiten·Gestaltung·Rot-Beweis] ein Knopf ohne Vorlage, eine Vorlage ohne Regel und ein fehlendes Token fallen auf', () => {
  const aus = F.dienstseiteFertigen(F.moduleLesen(), 'pod');
  const mit = (d, alt, neu) => { assert.ok(aus[d].includes(alt), 'Vorbedingung: ' + alt); return gestaltungsFehler({ ...aus, [d]: aus[d].replaceAll(alt, neu) }); };
  assert.ok(mit('bruecke.html', ' class="vd-knopf--haupt"', '').includes('bruecke.html: button ohne Formatvorlage'));
  assert.ok(mit('bruecke.html', 'class="vd-karte"', 'class="vd-kartei"').includes('bruecke.html: keine Regel für vd-kartei'));
  assert.ok(mit('bruecke.css', 'var(--feld-kante)', 'var(--gibt-es-nicht)').includes('Token fehlt: --gibt-es-nicht'));
});

test('[Dienstseiten·Kern] die Quellen tragen keinen Treffer der Kern-Inventur und keine Kopie von Stilblatt oder Icon', () => {
  for (const ordner of Object.keys(F.DIENSTSEITEN)) {
    const dateien = fs.readdirSync(path.join(WURZEL, ordner));
    assert.deepEqual(dateien.filter((d) => /\.(css|png)$/.test(d)), [], ordner);
    const gemessen = dateien.filter((d) => /\.(html|js)$/.test(d));
    assert.ok(gemessen.length >= 5, 'Vorbedingung: ' + ordner + ' wird gelesen');
    for (const d of gemessen) assert.deepEqual(imKern(ordner + '/' + d), [], ordner + '/' + d);
    // Der blinde Fleck der Inventur: ein Text in einer data-t-Stelle zählt dort nicht. In der Quelle ist jede leer.
    for (const d of gemessen.filter((x) => x.endsWith('.html'))) assert.doesNotMatch(quelle(ordner + '/' + d), / data-t="[^"]+"[^<>]*>[^<]/, d);
  }
});

test('[Dienstseiten·Kern·Rot-Beweis] ein Satz im Skript, ein Text im Markup und eine Farbe werden gezählt', () => {
  const zahl = (t, art) => K.messenText(t, 'pod/probe.' + art).length;
  assert.ok(zahl(quelle('pod/bruecke.js') + "\nvar x = 'Die Ablage ließ sich nicht löschen.';\n", 'js') > 0);
  assert.ok(zahl(quelle('pod/bruecke.html').replace('<p id="wer"></p>', '<p>Diese Seite legt Dateien ab.</p>'), 'html') > 0);
  assert.ok(zahl(quelle('abholen/abholen.js') + "\nel.style.color = '#222222';\n", 'js') > 0);
});

test('[Dienstseiten·Kern] die ungefertigte Seite tut nichts und sagt, was fehlt', () => {
  const beruehrt = [];
  const falle = new Proxy({}, { get: (_, k) => { beruehrt.push(String(k)); return () => null; } });
  for (const d of ['pod/konfiguration.js', 'pod/bruecke.js', 'share/austausch/konfiguration.js', 'share/austausch/bruecke.js', 'share/austausch/smart-backend.js', 'abholen/konfiguration.js', 'abholen/abholen.js']) {
    const k = { document: falle, sessionStorage: falle, addEventListener: () => beruehrt.push('zuhoerer'), fetch: () => beruehrt.push('fetch') };
    k.self = k; k.window = k;
    assert.throws(() => vm.runInNewContext(quelle(d), k), /seiten-module-fehlen/, d);
  }
  assert.deepEqual(beruehrt, []);
});

test('[Dienstseiten·Sätze] ein eingesetzter Wert wird nicht noch einmal gelesen; die Größe folgt dem Gebietsschema', () => {
  for (const ordner of EINGESETZT) {
    const js = quelle(ordner + '/bruecke.js');
    const teil = js.slice(js.indexOf('  const TEXT_KENNUNGEN'), js.indexOf('\n  }\n', js.indexOf('function satz(')) + 5) + js.slice(js.indexOf('  function groesse('), js.indexOf('\n  }\n', js.indexOf('function groesse(')) + 5);
    const aus = F.dienstseiteFertigen(F.moduleLesen(), ordner)['konfiguration.js'];
    const k = { K: modulWert(aus) };
    k.S = standards(ordner, k.K);
    vm.runInNewContext(teil + '\nthis.satz = satz; this.groesse = groesse;', k);
    assert.deepEqual([500, 2048, 1572864].map(k.groesse), ['1 KB', '2 KB', '1,5 MB'], ordner);
    k.K.gebietsschema = 'en-GB';
    assert.equal(k.groesse(1572864), '1.5 MB');
    assert.throws(() => k.satz('gibt-es-nicht'), /text-gibt-es-nicht/);
    if (ordner === 'pod') assert.equal(k.satz('auftrag-ersetzen', { adresse: 'https://p.example/{groesse}', groesse: '1 KB' }), 'die verschlüsselte Datei unter https://p.example/{groesse} durch einen neuen Stand (1 KB) ersetzen.');
  }
});

test('[Dienstseiten·Sätze] die Liste der Ablagen nennt eine Art mit den Worten der Auswahl, nie mit der Kennung', () => {
  const js = quelle('pod/bruecke.js');
  const teil = js.slice(js.indexOf('  const TEXT_KENNUNGEN'), js.indexOf('\n  }\n', js.indexOf('function satz(')) + 5) + js.slice(js.indexOf('  const ART_TEXTE'), js.indexOf('\n', js.indexOf('  function artText(')) + 1);
  const k = { K: modulWert(F.dienstseiteFertigen(F.moduleLesen(), 'pod')['konfiguration.js']), S: require('../pod/solid-speicher.js') };
  vm.runInNewContext(teil + '\nthis.artText = artText;', k);
  assert.deepEqual(['stelle', 'link', 'eigen', undefined, 'fremd', 'constructor'].map(k.artText), ['Für eine Institution · ', 'Für einen Freigabe-Link · ', 'Eigene Sicherung · ', '', '', '']);
  assert.doesNotMatch(js, /e\.art \+/, 'die Kennung geht nicht in die Anzeige');
});

test('[Dienstseiten·Aufruf] --ordner schreibt den ganzen Ordner ohne eingesetzte Textmodule, die Skripte unverändert bis auf ihre Quelldatei; nie in die Quelle', () => {
  const werkzeug = path.join(WURZEL, 'tools', 'lib', 'seiten-fertigen.js');
  const lauf = (...a) => execFileSync(process.execPath, [werkzeug, ...a], { stdio: 'pipe' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dienst-ziel-'));
  try {
    for (const o of ['pod', 'abholen']) {
      lauf('--ziel', path.join(tmp, o), '--ordner', o);
      const da = fs.readdirSync(path.join(tmp, o));
      assert.equal(da.includes('sprachen'), o === 'abholen', o + ': nur Abholen lädt seine Texte beim Öffnen');
      assert.ok(da.includes('favicon.png') && da.includes(F.DIENSTSEITEN[o].stil + '.css'), o);
      for (const d of da.filter((x) => x.endsWith('.js') && x !== 'konfiguration.js' && !AUS_ANGABEN.has(x))) assert.equal(fs.readFileSync(path.join(tmp, o, d), 'utf8'), o + '/' + d === 'pod/bruecke.js' ? F.bridgeAsDelivered() : quelle(o + '/' + d), d);
      assert.throws(() => lauf('--ziel', path.join(WURZEL, o), '--ordner', o), (e) => e.status === 1 && /Quellordner/.test(String(e.stderr)));
    }
    assert.throws(() => lauf('--ziel', path.join(tmp, 'x'), '--ordner', 'tools'), (e) => /unbekannter Ordner/.test(String(e.stderr)));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('[Dienstseiten·Sprache] Schreibrichtung aus dem Sprachmodul, ohne Angabe kein Bau; die Sprachkennung wird nicht gekürzt', () => {
  for (const ordner of Object.keys(F.DIENSTSEITEN)) for (const falsch of [undefined, 'quer']) {
    const m = kopie();
    m.dienst[ordner].sprachen.de.schreibrichtung = falsch;
    assert.throws(() => F.dienstseiteFertigen(m, ordner), /de\.json: schreibrichtung fehlt oder ist weder ltr noch rtl/, ordner);
  }
  const js = quelle('abholen/abholen.js');
  const stueck = (kopf) => { const a = js.indexOf(kopf); assert.ok(a > 0, kopf); return js.slice(a, js.indexOf('\n  }\n', a) + 5); };
  const waehle = (text, languages, search = '') => vm.runInNewContext(text + '\nspracheWaehlen({ standard: "de", sprachen: ["de", "fil", "ar"] });', { navigator: { languages }, location: { search }, URLSearchParams });
  const wahl = stueck('  function spracheWaehlen(');
  assert.deepEqual([waehle(wahl, ['fil-PH', 'de']), waehle(wahl, ['ar-EG']), waehle(wahl, ['de-DE']), waehle(wahl, ['xx']), waehle(wahl, ['de'], '?sprache=fil')], ['fil', 'ar', 'de', 'de', 'fil']);
  assert.equal(waehle(wahl.replace("w.split('-')[0]", 'w.slice(0, 2)'), ['fil-PH', 'de']), 'de', 'Rot-Beweis: gekürzt wird die Sprache nicht gefunden');
  const seite = (T) => { const wurzel = {}, el = {}; vm.runInNewContext(stueck('  function texteSetzen(') + '\ntexteSetzen();', { T, ART: 'fest', t: (k) => k, $: () => el, document: { documentElement: wurzel } }); return [wurzel.lang, wurzel.dir]; };
  assert.deepEqual([seite({ sprache: 'ar', schreibrichtung: 'rtl' }), seite({ sprache: 'de', schreibrichtung: 'ltr' })], [['ar', 'rtl'], ['de', 'ltr']]);
});

/* Eine Sprache mit Region ist eine eigene Sprachdatei (Fund F2, 24.12.2026): erst die ganze Kennung, dann das erste Glied, je Wunsch der Reihe nach. */
test('[Dienstseiten·Sprache] eine Sprachdatei mit Region wird gewählt: pt-BR vor pt, de-AT fällt auf de, unbekannt auf die Standardsprache', () => {
  const SPRACHEN = ['de', 'en', 'pt', 'pt-BR'], WUNSCH = ['pt-BR', 'pt-br', 'pt', 'pt-PT', 'de-AT', 'en-US', 'xx-YY'], SOLL = ['pt-BR', 'pt-BR', 'pt', 'pt', 'de', 'en', 'en'];
  const funktion = (pfad, kopf, ende) => { const js = quelle(pfad), a = js.indexOf(kopf); assert.ok(a > 0, pfad); return js.slice(a, js.indexOf(ende, a) + ende.length); };
  const wege = {
    'abholen/abholen.js': [funktion('abholen/abholen.js', '  function spracheWaehlen(', '\n  }\n'), (w) => 'spracheWaehlen(vz)', (w) => ({ navigator: { languages: [w] }, location: { search: '' } })],
    'abholen/abholen.js, Adresse': [funktion('abholen/abholen.js', '  function spracheWaehlen(', '\n  }\n'), (w) => 'spracheWaehlen(vz)', (w) => ({ navigator: { languages: [] }, location: { search: '?sprache=' + w } })],
    'share/sprache.js': [funktion('share/sprache.js', '  function spracheWaehlen(', '\n  }\n'), (w) => 'spracheWaehlen(vz)', (w) => ({ navigator: { languages: [w] } })],
    'share/anfrage.js': [funktion('share/anfrage.js', 'function sprache(', '\n}\n'), (w) => "sprache('', " + JSON.stringify(w) + ')', () => ({})],
    'share/anfrage.js, Adresse': [funktion('share/anfrage.js', 'function sprache(', '\n}\n'), (w) => "sprache('?lang=" + w + "', 'de')", () => ({})],
  };
  const lauf = ([text, ruf, umgebung], w) => vm.runInNewContext(text + ruf(w), Object.assign({ URLSearchParams, vz: { standard: 'en', sprachen: SPRACHEN }, SEITEN_MODULE: { standard: 'en', sprachen: SPRACHEN } }, umgebung(w)));
  for (const [name, weg] of Object.entries(wege)) {
    assert.deepEqual(WUNSCH.map((w) => lauf(weg, w)), SOLL, name);
    const nurErstesGlied = [weg[0].replace('find(w) || ', ''), weg[1], weg[2]];
    assert.notEqual(nurErstesGlied[0], weg[0], name);
    assert.equal(lauf(nurErstesGlied, 'pt-BR'), 'pt', 'Rot-Beweis ' + name + ': ohne die ganze Kennung wird pt-BR nie gewählt');
  }
  // Mehrere Wünsche: die Reihenfolge der Person geht vor.
  const reihe = (languages) => vm.runInNewContext(wege['share/sprache.js'][0] + 'spracheWaehlen(vz)', { navigator: { languages }, vz: { standard: 'en', sprachen: SPRACHEN } });
  assert.deepEqual([reihe(['xx', 'pt-BR', 'de']), reihe(['de-AT', 'pt-BR'])], ['pt-BR', 'de']);
});

/* Zwei fertige Sätze hintereinander (Fund F1): die Folge setzt das Sprachmodul (`textFolge`), wie in der App. */
test('[Dienstseiten·Satzfolge] zwei fertige Sätze der Brücke folgen einander nach der Regel der Sprache', () => {
  const js = quelle('pod/bruecke.js');
  assert.doesNotMatch(js, /\.join\(' '\)|' ' \+ satz\(/, 'kein festes Leerzeichen zwischen zwei Sätzen');
  assert.match("a + ' ' + satz('x')", /\.join\(' '\)|' ' \+ satz\(/, 'Rot-Beweis');
  const text = js.slice(js.indexOf('  function rueckfrageZeigen('), js.indexOf('\n  }\n', js.indexOf('  function rueckfrageZeigen(')) + 5);
  const regel = js.slice(js.indexOf('  function textFolge('), js.indexOf('\n  }\n', js.indexOf('  function textFolge(')) + 5);
  const zeige = (folge, zusatz) => { let raus = ''; vm.runInNewContext(regel + text + 'rueckfrageZeigen(2, false, zusatz);', { zusatz, $: () => ({}), zeigen: (id, t) => { if (id === 'abmelden-satz') raus = t; },
    satzNachZahl: () => 'Eins.', satz: (k, w) => { assert.equal(k, 'textFolge'); return w ? folge.replace('{a}', w.a).replace('{b}', w.b) : folge; } }); return raus; };
  assert.deepEqual([zeige('{a} {b}', 'Zwei.'), zeige('{a}{b}', 'Zwei.'), zeige('{a} {b}')], ['Eins. Zwei.', 'Eins.Zwei.', 'Eins.']);
  assert.deepEqual([zeige('{a}', 'Zwei.'), zeige('{b}', 'Zwei.')], ['Eins. Zwei.', 'Eins. Zwei.'], 'vergisst das Modul einen Platzhalter, geht kein Satz verloren');
  assert.equal('{a}'.replace('{a}', 'Eins.').replace('{b}', 'Zwei.'), 'Eins.', 'Rot-Beweis: ohne die eingebaute Regel fehlte der zweite Satz');
  // Every language file of the folder, whichever the tree carries; the ones of the directory have to be among them.
  const sprachen = fs.readdirSync(path.join(WURZEL, 'pod', 'sprachen')).filter((d) => d !== 'verzeichnis.json').map((d) => path.basename(d, '.json'));
  for (const s of JSON.parse(quelle('pod/sprachen/verzeichnis.json')).sprachen.concat(['de', 'en'])) assert.ok(sprachen.includes(s), s);
  for (const s of sprachen) assert.equal(JSON.parse(quelle('pod/sprachen/' + s + '.json')).bruecke.textFolge, '{a} {b}', s);
});

/* Fund Krypto 24.12.2026: ein Sprachmodul ohne {a} oder {b} in der Aufzählung ließ Einträge weg. Jetzt gilt die eingebaute Regel. */
test('[Dienstseiten·Aufzählung] vergisst ein Sprachmodul {a} oder {b}, fällt kein Eintrag weg', () => {
  const stueck = (pfad, kopf, ende) => { const js = quelle(pfad), a = js.indexOf(kopf); assert.ok(a > 0, pfad); return js.slice(a, js.indexOf(ende, a) + ende.length); };
  const wege = {
    'share/empfangen.js': (regel, js) => vm.runInNewContext(js + "['Aa', 'Bb', 'Cc'].reduce((a, b) => verbunden(a, b))", { saetze: () => ({ 'aufzaehlung-weiter': regel }) }),
    'abholen/abholen.js': (regel, js) => vm.runInNewContext(js + "['Aa', 'Bb', 'Cc'].reduce((a, b) => verbunden(a, b))", { t: () => regel }),
  };
  const quellen = { 'share/empfangen.js': stueck('share/empfangen.js', 'function verbunden(', '\n}\n'), 'abholen/abholen.js': stueck('abholen/abholen.js', '  function verbunden(', '\n  }\n') };
  for (const [pfad, lauf] of Object.entries(wege)) {
    const js = quellen[pfad];
    assert.deepEqual(['{a}, {b}', '{a}、{b}', '{b}', '{a}', 'und'].map((r) => lauf(r, js)), ['Aa, Bb, Cc', 'Aa、Bb、Cc', 'Aa · Bb · Cc', 'Aa · Bb · Cc', 'Aa · Bb · Cc'], pfad);
    const ohne = js.replace(/ \? form : '\{a\} · \{b\}'/, ' ? form : form');
    assert.notEqual(ohne, js, pfad);
    assert.equal(lauf('{b}', ohne), 'Cc', 'Rot-Beweis ' + pfad);
  }
});

test('[Dienstseiten·Nummer] „Datei 1“ und der Grund stehen an der Stelle, die das Sprachmodul nennt', () => {
  const js = quelle('share/empfangen.js'), a = js.indexOf('function eingesetzt(');
  const lauf = (form, stelle, angabe) => vm.runInNewContext(js.slice(a, js.indexOf('\n}\n', a) + 3) + 'eingesetzt(form, stelle, angabe)', { form, stelle, angabe });
  const texte = (s) => JSON.parse(quelle('share/sprachen/' + s + '.json')).empfangen;
  const de = texte('de'), en = texte('en');
  assert.deepEqual([de, en].map((t) => [lauf(t.feld.datei, 'nummer', 1), lauf(t['datei-speichern'], 'nummer', 2), lauf(t.feld.fehlt, 'grund', 'x {grund}')]),
    [['Datei 1', 'Datei speichern 2', 'nicht lesbar — x {grund}'], ['File 1', 'Save file 2', 'not readable — x {grund}']]);
  assert.deepEqual([lauf('第{nummer}个文件', 'nummer', 1), lauf('Datei', 'nummer', 1)], ['第1个文件', 'Datei 1']);
  const fest = /\+ ' ' \+|\+ ' — ' \+ \(/;
  for (const d of ['share/empfangen.js', 'share/anfrage.js', 'share/zuruecknehmen.js', 'share/upload.js', 'abholen/abholen.js']) assert.doesNotMatch(quelle(d).replace("form + ' ' + angabe", ''), fest, d);
  assert.match("f.datei + ' ' + (i + 1)", fest, 'Rot-Beweis');
});
