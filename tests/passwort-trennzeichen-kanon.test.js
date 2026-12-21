'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ════════════════════════════════════════════════════════════════════════
   PASSWORT-TRENNZEICHEN (HOCH, 11.11.2026) — die sechs Wörter öffnen so, wie sie angezeigt sind
   ────────────────────────────────────────────────────────────────────────
   Das Raster beim Anlegen zeigt die sechs vorgeschlagenen Wörter ohne Bindestrich; abgeleitet wird aus der Kanonform (klein, mit
   Bindestrichen). Probe und Öffnen nahmen nur die Kanonform an. Jetzt (K9 Variante B): eine Quelle für die Kanonform
   (pwWoerterKanon), die Probe zählt Trenner und Schreibung nicht, und JEDER Einlass des Depot-Passworts versucht nach einem
   Fehlschlag genau einmal die Kanonform. Keine neue Ableitung: ein Depot aus einem Vorschlag liegt unter der Kanonform, jedes
   andere öffnet weiter mit dem ersten Versuch.

   Teil 1: die Funktionen. Teil 2: die Einlässe im Kern und in der Lese-App, mit gezählten Ableitungen. Teil 3: der Wächter über
   die Ableitungs-Senken (VdCrypto.setupSession, depotMasterHkdfKey): jede Funktion, die sie ruft, ist entweder ein Einlass mit dem
   Rückfall, setzt ein NEUES Passwort, oder bekommt das Passwort von einem Einlass durchgereicht. Ein neuer Aufrufer ohne
   Einordnung fällt. Rot-Beweise je Teil. Die E2E-Probe: tests/e2e/passwort-woerter-wie-angezeigt.spec.js.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const { istOeffentlich } = require('./helfer/nur-privat.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { webcrypto } = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const WURZEL = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
const LESEN = fs.readFileSync(path.join(WURZEL, 'vivodepot-lesen.html'), 'utf8');
const KANON = 'tinte-wolke-hafen-apfel-geige-birke';
const WIE_ANGEZEIGT = 'tinte wolke hafen apfel geige birke';
const LISTE = ['tinte', 'wolke', 'hafen', 'apfel', 'geige', 'birke', 'kanne'];

/* Zählt die PBKDF2-Ableitungen während `lauf` (wie tests/passwort-nfc-klasse.test.js). */
async function pbkdf2Zaehlen(lauf) {
  const proto = Object.getPrototypeOf(webcrypto.subtle);
  const echt = proto.deriveBits;
  let n = 0;
  proto.deriveBits = function (alg, ...rest) { if (alg && alg.name === 'PBKDF2') n++; return echt.call(this, alg, ...rest); };
  try { await lauf(); } finally { proto.deriveBits = echt; }
  return n;
}
const kopie = (o) => JSON.parse(JSON.stringify(o));

/* ══ Teil 1: die Funktionen ═══════════════════════════════════════════════ */

test('[Trennzeichen·Kanon] Leerraum, Satzzeichen und Schreibung fallen auf die Kanonform; sonst null', () => {
  const { V } = ladeKern();
  const k = V.pwWoerterKanon;
  assert.equal(typeof k, 'function');
  assert.equal(k(WIE_ANGEZEIGT), KANON);
  assert.equal(k('Tinte Wolke Hafen Apfel Geige Birke'), KANON);
  assert.equal(k(' tinte\nwolke\thafen  apfel, geige; birke '), KANON);
  assert.equal(k('TINTE-wolke_hafen.apfel/geige birke'), KANON);
  assert.equal(k(KANON), KANON);
  assert.equal(k('tinte wolke hafen apfel geige'), null, 'fünf Wörter');
  assert.equal(k('tinte wolke hafen apfel geige birke kanne'), null, 'sieben Wörter');
  assert.equal(k('tinte wolke hafen apfel geige birke2'), null, 'Ziffer');
  assert.equal(k('tinte wolke hafen äpfel geige birke'), null, 'Umlaut: keine Listenwortform');
  assert.equal(k(''), null);
  assert.equal(k(null), null);
});

test('[Trennzeichen·Probe] die Wörter, wie angezeigt, sind gleich; ein falsches Wort bleibt benannt; ein eigenes Passwort zeichengenau', () => {
  const { V } = ladeKern();
  const f = V.pwProbeVergleich;
  assert.deepEqual(f(KANON, WIE_ANGEZEIGT, LISTE), { art: 'gleich', wort: -1 });
  assert.deepEqual(f(KANON, 'Tinte Wolke Hafen Apfel Geige Birke', LISTE), { art: 'gleich', wort: -1 });
  assert.deepEqual(f(KANON, 'tinte wolke hofen apfel geige birke', LISTE), { art: 'wort', wort: 2 });
  assert.deepEqual(f('mein-eigenes-passwort', 'Mein-eigenes-passwort', LISTE), { art: 'ungleich', wort: -1 });
  assert.ok(!/\bart:\s*'form'/.test(KERN), 'die Art „form“ gibt es nicht mehr');
});

test('[Trennzeichen·Kopie] die Lese-App trägt dieselbe pwWoerterKanon und _pwWoerterZerlegen wie der Kern', () => {
  const koerper = (t, name) => {
    const i = t.indexOf('function ' + name + '(');
    assert.ok(i >= 0, name);
    return t.slice(i, t.indexOf('\n}\n', i) + 2);
  };
  for (const name of ['pwWoerterKanon', '_pwWoerterZerlegen']) assert.equal(koerper(LESEN, name), koerper(KERN, name), name);
  const k = ladeLesen().V.pwWoerterKanon;
  assert.equal(k(WIE_ANGEZEIGT), KANON);
  // Die Lese-App trägt keine Wortliste: ohne Trenner keine Wörter, mit übergebener Liste wie im Kern.
  assert.equal(k('tintewolkehafenapfelgeigebirke'), null);
  assert.equal(k('tintewolkehafenapfelgeigebirke', LISTE), KANON);
});

/* ── PASSWORT-OHNE-TRENNER (HOCH, 24.11.2026): die sechs Wörter aneinander getippt ──────────────────────────────────────────── */

test('[OhneTrenner·Kanon] aneinander getippt fällt auf die Kanonform, über die Liste der Produktsprache; sonst null', () => {
  const { V } = ladeKern();
  const k = V.pwWoerterKanon;
  // Ohne Liste: die Wortliste des geladenen Produkts.
  assert.equal(k('tintewolkehafenapfelgeigebirke'), KANON);
  assert.equal(k('TinteWolkeHafenApfelGeigeBirke'), KANON);
  assert.equal(k('  TINTEwolkehafenapfelgeigebirke\n'), KANON);
  assert.equal(k('tintewolkehafenapfelgeigebirke', LISTE), KANON);
  assert.equal(k('tintewolkehafenapfelgeigebirkekanne', LISTE), null, 'sieben Wörter');
  assert.equal(k('tintewolkehafenapfelgeige', LISTE), null, 'fünf Wörter');
  assert.equal(k('tintewolkehafenapfelgeigexyz', LISTE), null, 'kein Listenwort');
  assert.equal(k('tintewolkehafenapfelgeigebirke2', LISTE), null, 'Ziffer');
  assert.equal(k('tintewolkehafenäpfelgeigebirke', LISTE), null, 'Umlaut');
  assert.equal(k('tintewolkehafenapfelgeigebirke', []), null, 'ohne Liste keine Zerlegung');
  // Zwei Zerlegungen in sechs Wörter: keine Wörter. Kommt bei den Listen der Produkte nicht vor (Wächter unten).
  assert.equal(V._pwWoerterZerlegen('xyxzzzz', ['x', 'xy', 'yx', 'z']), null, 'x|yx|z… und xy|x|z…');
  assert.equal(V._pwWoerterZerlegen('xyzzzzz', ['x', 'xy', 'yx', 'z']), 'xy-z-z-z-z-z');
  // Ein Wort, das Anfang eines anderen ist, zerlegt trotzdem eindeutig.
  assert.equal(V._pwWoerterZerlegen('hafenhafentinteapfelgeigebirke', ['hafen', 'hafent', 'tinte', 'apfel', 'geige', 'birke']),
    'hafen-hafen-tinte-apfel-geige-birke');
});

test('[OhneTrenner·Probe] aneinander getippt: gleich, das erste abweichende Wort von vorn, oder ungleich', () => {
  const f = ladeKern().V.pwProbeVergleich;
  assert.deepEqual(f(KANON, 'tintewolkehafenapfelgeigebirke', LISTE), { art: 'gleich', wort: -1 });
  assert.deepEqual(f(KANON, 'TinteWolkeHafenApfelGeigeBirke', LISTE), { art: 'gleich', wort: -1 });
  assert.deepEqual(f(KANON, 'tintewolkehofenapfelgeigebirke', LISTE), { art: 'wort', wort: 2 });
  assert.deepEqual(f(KANON, 'tintewolkehafenapfelgeigebirk', LISTE), { art: 'wort', wort: 5 });
  assert.deepEqual(f(KANON, 'tintewolkehafenapfelgeigebirkekanne', LISTE), { art: 'ungleich', wort: -1 });
  assert.deepEqual(f('mein-eigenes-passwort', 'meineigenespasswort', LISTE), { art: 'ungleich', wort: -1 }, 'eigenes Passwort: zeichengenau');
});

test('[OhneTrenner·Kern·depotLaden] ein Depot unter der Kanonform öffnet aneinander getippt; genau ein weiterer Versuch', async () => {
  const { V: A } = ladeKern();
  await A.depotAnlegen(KANON);
  A.getData()._marker = 'ohne-trenner';
  const u = await A.depotSerialisieren();
  for (const eingabe of ['tintewolkehafenapfelgeigebirke', 'TinteWolkeHafenApfelGeigeBirke']) {
    assert.equal((await ladeKern().V.depotLaden(kopie(u), eingabe))._marker, 'ohne-trenner', eingabe);
  }
  const einVersuch = await pbkdf2Zaehlen(() => assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'falsch-ascii-2026')));
  const falsch = await pbkdf2Zaehlen(() => assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'tintewolkehafenapfelgeigekanne')));
  assert.equal(falsch, 2 * einVersuch, 'falsche Wörter ohne Trenner: genau ein weiterer Versuch');
  const keinWort = await pbkdf2Zaehlen(() => assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'tintewolkehafenapfelgeigexyz')));
  assert.equal(keinWort, einVersuch, 'nicht zerlegbar: kein weiterer Versuch');
  // Die Probe des alten Passworts (Wechsel, Code einrichten) nimmt es ebenso.
  const { V } = ladeKern();
  await V.depotAnlegen(KANON);
  assert.equal(await V._passwortProbeMitKanon('TinteWolkeHafenApfelGeigeBirke'), KANON);
});

test('[OhneTrenner·Kern·Rot-Beweis] ohne die Zerlegung bleibt ein Depot unter der Kanonform aneinander getippt zu', async () => {
  const von = 'if (teile.length === 1) return _pwWoerterZerlegen(teile[0], liste);';
  assert.equal(KERN.split(von).length, 2, 'Vorbedingung: die Zeile steht genau einmal im Kern');
  const { V: A } = ladeKern();
  await A.depotAnlegen(KANON);
  A.getData()._marker = 'rot-ohne-trenner';
  const u = await A.depotSerialisieren();
  const alt = kernMit(von, '');
  await assert.rejects(() => alt.depotLaden(kopie(u), 'tintewolkehafenapfelgeigebirke'), 'ohne Zerlegung: zu');
  assert.equal((await alt.depotLaden(kopie(u), WIE_ANGEZEIGT))._marker, 'rot-ohne-trenner', 'mit Trennern weiter offen');
  assert.equal(alt.pwWoerterKanon('tintewolkehafenapfelgeigebirke'), null);
});

/* Sardinas-Patterson: eine Liste ist eindeutig zerlegbar, wenn kein hängender Rest selbst ein Listenwort ist. */
function eindeutigZerlegbar(liste) {
  const C = new Set(liste);
  const woerter = [...C];
  const rest = new Set();
  const schlange = [];
  const dazu = (x) => { if (x && !rest.has(x)) { rest.add(x); schlange.push(x); } };
  for (const a of woerter) for (const b of woerter) if (a !== b && b.startsWith(a)) dazu(b.slice(a.length));
  while (schlange.length) {
    const x = schlange.shift();
    if (C.has(x)) return { eindeutig: false, zeuge: x };
    for (const c of woerter) {
      if (c !== x && c.startsWith(x)) dazu(c.slice(x.length));
      if (c !== x && x.startsWith(c)) dazu(x.slice(c.length));
    }
  }
  return { eindeutig: true, zeuge: null };
}

test('[OhneTrenner·Wächter] jede Wortliste eines Sprachmoduls ist eindeutig zerlegbar und besteht nur aus a–z', () => {
  const module = fs.readdirSync(path.join(WURZEL, 'tools')).filter((d) => /^textsatz-.*-modul\.json$/.test(d));
  const mitListe = [];
  for (const d of module) {
    const text = (JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', d), 'utf8')).texte || {})['strings:passwortWortliste.text'];
    if (!text) continue;
    mitListe.push(d);
    const liste = text.trim().split(/\s+/);
    assert.ok(liste.every((w) => /^[a-z]+$/.test(w)), d + ': nur a–z');
    assert.equal(new Set(liste).size, liste.length, d + ': keine Doppel');
    assert.deepEqual(eindeutigZerlegbar(liste), { eindeutig: true, zeuge: null }, d);
  }
  // Öffentlich (Kennzeichen „läuft nur im privaten Repo“, tests/helfer/nur-privat.js) fehlen die Pro-Textsätze: dort zwei, privat unverändert vier.
  const mindestens = istOeffentlich(WURZEL) ? 2 : 4;
  assert.ok(mitListe.length >= mindestens, 'Wächter blind: weniger als ' + mindestens + ' Sprachmodule mit Wortliste (' + mitListe.join(', ') + ')');
});

test('[OhneTrenner·Wächter·Rot-Beweis] eine Liste mit zwei Zerlegungen fällt', () => {
  assert.equal(eindeutigZerlegbar(['x', 'xy', 'yx', 'z']).eindeutig, false);
  assert.equal(eindeutigZerlegbar(['tinte', 'wolke', 'tintewolke']).eindeutig, false);
  assert.equal(eindeutigZerlegbar(LISTE).eindeutig, true);
});

/* ══ Teil 2: die Einlässe ═════════════════════════════════════════════════ */

const inhalt = (V, marker) => Object.assign(V.leeresDepot(), { _marker: marker });

test('[Trennzeichen·Kern·depotLaden] ein Depot unter der Kanonform öffnet mit den Wörtern, wie angezeigt; ein falsches mit zwei Versuchen zu', async () => {
  const { V: A } = ladeKern();
  await A.depotAnlegen(KANON);
  A.getData()._marker = 'kanon-depot';
  const u = await A.depotSerialisieren();
  for (const eingabe of [KANON, WIE_ANGEZEIGT, 'Tinte Wolke Hafen Apfel Geige Birke']) {
    const { V } = ladeKern();
    assert.equal((await V.depotLaden(kopie(u), eingabe))._marker, 'kanon-depot', eingabe);
  }
  // Die Kanonform selbst: genau ein Versuch.
  assert.equal(await pbkdf2Zaehlen(() => ladeKern().V.depotLaden(kopie(u), KANON)), 1);
  // Ein Versuch mit falschem Passwort kostet mehrere Ableitungen (Anker und Fach-Türen). Gezählt wird darum im Verhältnis:
  // ohne andere Kanonform ein Versuch, mit falschen Wörtern genau zwei (die Eingabe und die Kanonform).
  const einVersuch = await pbkdf2Zaehlen(() => assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'falsch-ascii-2026')));
  assert.ok(einVersuch >= 1);
  const n = await pbkdf2Zaehlen(() => assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'tinte wolke hafen apfel geige kanne')));
  assert.equal(n, 2 * einVersuch, 'falsche Wörter: genau ein weiterer Versuch');
  const kanonFalsch = await pbkdf2Zaehlen(() => assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'tinte-wolke-hafen-apfel-geige-kanne')));
  assert.equal(kanonFalsch, einVersuch, 'schon in Kanonform: kein weiterer Versuch');
});

test('[Trennzeichen·Kern·Bestand] ein eigenes Passwort aus sechs Wörtern mit Leerzeichen, vor PW-WECHSEL-GLEICH angelegt, öffnet nur mit sich selbst', async () => {
  // Seit PW-WECHSEL-GLEICH legt der Kern sechs Wörter in der Kanonform an. Der Bestand von davor liegt unter der getippten
  // Form; ein Kern mit der alten Anlege-Form erzeugt ihn.
  const eigen = 'mein eigenes passwort mit sechs worten';
  const A = kernMitErsatz([['  return (teile.length > 1 && pwWoerterKanon(nfc)) || nfc;', '  return nfc;']]);
  await A.depotAnlegen(eigen);
  A.getData()._marker = 'eigen-depot';
  const u = await A.depotSerialisieren();
  assert.equal((await ladeKern().V.depotLaden(kopie(u), eigen))._marker, 'eigen-depot');
  await assert.rejects(() => ladeKern().V.depotLaden(kopie(u), 'mein-eigenes-passwort-mit-sechs-worten'));
});

test('[Trennzeichen·Kern·Sub] subDepotEntsiegeln öffnet ein Sub unter der Kanonform mit den Wörtern, wie angezeigt', async () => {
  const { V: A } = ladeKern();
  await A.depotAnlegen('anker-passwort-trennzeichen');
  const sub = A.depotDateiAusUmschlag(await A.subDepotVersiegeln(Object.assign(inhalt(A, 'kanon-sub'), { verwaltungsTyp: 'verwaltet' }), KANON));
  const r = await A.subDepotEntsiegeln(kopie(sub), WIE_ANGEZEIGT);
  assert.equal(r.inhalt._marker, 'kanon-sub');
  await assert.rejects(() => A.subDepotEntsiegeln(kopie(sub), 'tinte wolke hafen apfel geige kanne'));
});

test('[Trennzeichen·Kern·Probe-Roundtrip] das alte Passwort, wie angezeigt, besteht und liefert die Kanonform', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(KANON);
  assert.equal(await V._passwortProbeMitKanon(WIE_ANGEZEIGT), KANON);
  assert.equal(await V._passwortProbeMitKanon(KANON), KANON);
  await assert.rejects(() => V._passwortProbeMitKanon('tinte wolke hafen apfel geige kanne'));
});

test('[Trennzeichen·Lese-App] ein Depot unter der Kanonform öffnet in der Lese-App mit den Wörtern, wie angezeigt', async () => {
  const { V: A } = ladeKern();
  await A.depotAnlegen(KANON);
  A.getData()._marker = 'kanon-lesen';
  const u = await A.depotSerialisieren();
  assert.equal((await ladeLesen().V.leseDepotUmschlag(kopie(u), WIE_ANGEZEIGT))._marker, 'kanon-lesen');
  await assert.rejects(() => ladeLesen().V.leseDepotUmschlag(kopie(u), 'tinte wolke hafen apfel geige kanne'));
});

/* ══ Teil 3: der Wächter über die Ableitungs-Senken ═══════════════════════ */

// deriveMasterBits dazu (Draufblick Review 11.11.2026): whcHuelleWickeln leitet daran vorbei ab.
const SENKE = /(VdCrypto\.setupSession|(?<![\w.$])depotMasterHkdfKey|(?<![\w.$])deriveMasterBits)\(/g;

/* Jede Funktion, die eine Senke ruft, mit ihrer Einordnung. Näherung: die umschließende Funktion ist die letzte Deklaration
   `function NAME(` davor (Pfeilfunktionen wie entschluessleMit liegen darin). Kommentarzeilen und die Deklaration der Senke
   selbst zählen nicht. */
function senkenAufrufer(text) {
  const zeilen = text.split('\n');
  const aus = new Map();
  let m;
  SENKE.lastIndex = 0;
  while ((m = SENKE.exec(text))) {
    const vor = text.slice(0, m.index);
    const zeile = zeilen[vor.split('\n').length - 1];
    if (/^\s*(\/\/|\*|\/\*)/.test(zeile) || /function\s+(depotMasterHkdfKey|deriveMasterBits)\s*\(/.test(zeile) || /->\s*Promise/.test(zeile)) continue;
    const d = [...vor.matchAll(/function\s+([\w$]+)\s*\(/g)].pop();
    aus.set(d ? d[1] : '?', true);
  }
  return [...aus.keys()].sort();
}
function funktionsKoerper(text, name) {
  const i = text.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name + ' fehlt');
  const j = text.indexOf('\n}\n', i);
  return text.slice(i, j + 2);
}

/* Einlass: liest ein vorhandenes Depot-Passwort, muss den Kanon-Rückfall tragen. */
const EINLASS = Object.freeze({
  'vivodepot.html': { depotLaden: /_pwKanonRueckfall\(/, subDepotEntsiegeln: /_pwKanonRueckfall\(/, whcHuelleWickeln: /_passwortProbeMitKanon\(/ },
  'vivodepot-lesen.html': { leseDepotUmschlag: /_mitNfcDannNfd\(/ },
});
/* Setzt ein NEUES Passwort (Anlegen, Wechsel, Wiederherstellen) oder bekommt es vom Einlass: kein Rückfall. */
const KEIN_EINLASS = Object.freeze({
  'vivodepot.html': {
    depotAnlegen: 'Neuanlage: das Passwort wird gesetzt, nicht gelesen.',
    empfaengerDateiErzeugen: 'Neuanlage einer Empfängerdatei mit einem neuen Passwort.',
    _empfaengerUmschlagBauen: 'Bekommt die Form, mit der empfaengerJweAnnehmen die Empfängerdatei geöffnet hat (Formen mit Kanon-Rückfall: _empfaengerPasswortFormen).',
    depotMitCodeLaden: 'Wiederherstellen mit dem Code: das neue Passwort wird gesetzt.',
    subDepotVersiegeln: 'Neuanlage oder Neuversiegeln eines Subs mit dem gesetzten Passwort.',
    _passwortWechselKern: 'Das neue Passwort beim Wechsel.',
    _passwortSessionZurueckdrehen: 'Bekommt die Form, die _passwortProbeMitKanon geliefert hat.',
    _passwortProbeRoundtrip: 'Wird nur über _passwortProbeMitKanon gerufen (eigene Prüfung unten).',
    _fachTuerSchluessel: 'Bekommt das Passwort vom Einlass durchgereicht (depotLaden, subDepotEntsiegeln: Versuch mit der Kanonform).',
    deriveKey: 'Baustein im Krypto-Block; Passwort kommt von einem eingeordneten Aufrufer.',
    setupMasterSession: 'Ist VdCrypto.setupSession (Krypto-Block).',
    depotMasterHkdfKey: 'Selbst Senke; ihre Aufrufer sind eingeordnet.',
    _whcCodeBits: 'Wiederherstellungs-Code, kein Passwort.',
  },
  'vivodepot-lesen.html': {
    _fachTuerSchluessel: 'Bekommt das Passwort von leseDepotUmschlag durchgereicht.',
    deriveKey: 'Baustein im Krypto-Block.',
    setupMasterSession: 'Ist VdCrypto.setupSession (Krypto-Block).',
    depotMasterHkdfKey: 'Selbst Senke; ihre Aufrufer sind eingeordnet.',
  },
});

/* Leiten ein NEUES Passwort ab (PW-WECHSEL-GLEICH, 12.11.2026): sechs Wörter in der Kanonform, sonst wie getippt. whcHuelleWickeln
   mit geprueft:true bekommt immer ein eben gesetztes Passwort und braucht darum dieselbe Form wie das Depot. */
const NEU_PASSWORT = Object.freeze(['depotAnlegen', 'empfaengerDateiErzeugen', 'depotMitCodeLaden', 'subDepotVersiegeln',
  '_passwortWechselKern', 'whcHuelleWickeln']);

/* Aufrufer von whcHuelleWickeln (Draufblick Review 11.11.2026): mit geprueft:true nur ein eben gesetztes Passwort. */
const WHC_AUFRUFER = Object.freeze({
  depotMitCodeLaden: 'geprueft:true mit dem eben gesetzten neuen Passwort (pwNfc aus pwNeu).',
  passwortWechselDurchfuehren: 'geprueft:true mit neuNfc, dem eben gesetzten neuen Passwort.',
  _whcKontrolleEinrichten: 'reicht geprueft durch: true nur aus anlegenCodeSchritt (eben gesetzt, eigene Prüfung), mit getipptem Passwort false.',
});

function waechterFunde(dateien) {
  const funde = [];
  for (const [datei, text] of Object.entries(dateien)) {
    const einlass = EINLASS[datei] || {};
    const kein = KEIN_EINLASS[datei] || {};
    for (const f of senkenAufrufer(text)) {
      if (einlass[f]) {
        if (!einlass[f].test(funktionsKoerper(text, f))) funde.push(datei + '|' + f + ': Einlass ohne Kanon-Rückfall');
      } else if (!kein[f]) {
        funde.push(datei + '|' + f + ': ruft eine Ableitung und ist nicht eingeordnet');
      }
    }
    for (const f of Object.keys(einlass)) if (!senkenAufrufer(text).includes(f)) funde.push(datei + '|' + f + ': Einlass nicht mehr gefunden (Wächter blind?)');
  }
  // Die Lese-App: der Rückfall liegt in _mitNfcDannNfd.
  if (dateien['vivodepot-lesen.html'] && !/pwWoerterKanon\(/.test(funktionsKoerper(dateien['vivodepot-lesen.html'], '_mitNfcDannNfd'))) {
    funde.push('vivodepot-lesen.html|_mitNfcDannNfd: ohne Kanon-Rückfall');
  }
  // PW-WECHSEL-GLEICH: jede Funktion, die ein NEUES Passwort ableitet, nimmt die Form aus pwNeuForm.
  if (dateien['vivodepot.html']) {
    const t = dateien['vivodepot.html'];
    for (const f of NEU_PASSWORT) {
      if (!/pwNeuForm\(/.test(funktionsKoerper(t, f))) funde.push('vivodepot.html|' + f + ': neues Passwort ohne pwNeuForm');
    }
    for (const z of t.split('\n').filter((l) => l.includes('STRINGS.pwWechselGleich') && /===/.test(l))) {
      if ((z.match(/pwNeuForm\(/g) || []).length < 2) funde.push('vivodepot.html|pwWechselGleich: Vergleich ohne pwNeuForm auf beiden Seiten');
    }
  }
  // whcHuelleWickeln überspringt mit `geprueft` den Rückfall: jeder Aufrufer ist eingeordnet, ein neuer fällt.
  if (dateien['vivodepot.html']) {
    const t = dateien['vivodepot.html'];
    for (const m of t.matchAll(/(?<!function\s)whcHuelleWickeln\(/g)) {
      const d = [...t.slice(0, m.index).matchAll(/function\s+([\w$]+)\s*\(/g)].pop();
      const wer = d ? d[1] : '?';
      if (!WHC_AUFRUFER[wer]) funde.push('vivodepot.html|' + wer + ': ruft whcHuelleWickeln und ist nicht eingeordnet');
    }
    for (const m of t.matchAll(/_whcKontrolleEinrichten\([^)]*?,\s*true\s*,/g)) {
      const d = [...t.slice(0, m.index).matchAll(/function\s+([\w$]+)\s*\(/g)].pop();
      if (!d || d[1] !== 'anlegenCodeSchritt') funde.push('vivodepot.html|' + (d ? d[1] : '?') + ': _whcKontrolleEinrichten mit geprueft=true außerhalb des Anlege-Schritts');
    }
  }
  // _passwortProbeRoundtrip nur über die Hülle mit dem Rückfall.
  const k = dateien['vivodepot.html'];
  if (k) {
    const rufe = [...k.matchAll(/(?<!function\s)_passwortProbeRoundtrip\(/g)].map((m) => {
      const d = [...k.slice(0, m.index).matchAll(/function\s+([\w$]+)\s*\(/g)].pop();
      return d ? d[1] : '?';
    });
    for (const r of rufe) if (r !== '_passwortProbeMitKanon') funde.push('vivodepot.html|' + r + ': ruft _passwortProbeRoundtrip ohne den Rückfall');
  }
  return funde;
}

test('[Trennzeichen·Wächter] jede Funktion, die ein Depot-Passwort ableitet, ist eingeordnet; jeder Einlass trägt den Kanon-Rückfall', () => {
  assert.deepEqual(waechterFunde({ 'vivodepot.html': KERN, 'vivodepot-lesen.html': LESEN }), []);
});

test('[Trennzeichen·Wächter·Rot-Beweis] ein Einlass ohne Rückfall, ein neuer Aufrufer und ein Roundtrip ohne Hülle fallen', () => {
  const ohneRueckfall = KERN.replace('obj = await _pwKanonRueckfall(nfc, e1, entschluessleMit);', 'throw e1;');
  assert.notEqual(ohneRueckfall, KERN);
  assert.ok(waechterFunde({ 'vivodepot.html': ohneRueckfall }).some((f) => /depotLaden: Einlass ohne/.test(f)));

  const neuerAufrufer = KERN + '\nasync function neuerEinlassProbe(pw, s) {\n  await VdCrypto.setupSession(pw, s);\n}\n';
  assert.ok(waechterFunde({ 'vivodepot.html': neuerAufrufer }).some((f) => /neuerEinlassProbe: ruft eine Ableitung/.test(f)));

  const ohneHuelle = KERN.replace('const altNfc = await _passwortProbeMitKanon(normalizePassword(pwAlt));',
    'const altNfc = normalizePassword(pwAlt); await _passwortProbeRoundtrip(altNfc);');
  assert.notEqual(ohneHuelle, KERN);
  assert.ok(waechterFunde({ 'vivodepot.html': ohneHuelle }).some((f) => /passwortWechselDurchfuehren: ruft _passwortProbeRoundtrip ohne/.test(f)));

  const neuerWhc = KERN + '\nasync function neuerWhcProbe(pw, st) {\n  await whcHuelleWickeln(pw, st, { geprueft: true });\n}\n';
  assert.ok(waechterFunde({ 'vivodepot.html': neuerWhc }).some((f) => /neuerWhcProbe: ruft whcHuelleWickeln/.test(f)));

  const leseOhne = LESEN.replace('const kanon = pwWoerterKanon(nfc);', 'const kanon = null;');
  assert.notEqual(leseOhne, LESEN);
  assert.ok(waechterFunde({ 'vivodepot-lesen.html': leseOhne }).some((f) => /_mitNfcDannNfd: ohne Kanon-Rückfall/.test(f)));
});

/* Ein Kern mit einer ersetzten Zeile, geladen wie in tests/passwort-nfc-klasse.test.js. */
function kernMit(von, nach) {
  assert.equal(KERN.split(von).length, 2, 'Vorbedingung Rot-Beweis: die Zeile steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-trennzeichen-'));
  try {
    const datei = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(datei, KERN.split(von).join(nach));
    return ladeKern({ htmlPfad: datei, backen: true }).V;
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
}

/* Ein Kern ohne den Rückfall in depotLaden (wie vor dem Fix), geladen wie in tests/passwort-nfc-klasse.test.js. */
function kernMitErsatz(paare, ladeOpts = {}) {
  let text = KERN;
  for (const [von, nach] of paare) {
    assert.equal(text.split(von).length, 2, 'Vorbedingung Rot-Beweis: die Zeile steht genau einmal im Kern: ' + von);
    text = text.split(von).join(nach);
  }
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-trennzeichen-'));
  try {
    const datei = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(datei, text);
    return ladeKern({ ...ladeOpts, htmlPfad: datei, backen: true }).V;
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
}
function kernOhneRueckfall() {
  return kernMitErsatz([['obj = await _pwKanonRueckfall(nfc, e1, entschluessleMit);', 'throw e1;']]);
}

test('[Trennzeichen·Kern·Rot-Beweis] ohne den Rückfall bleibt ein Depot unter der Kanonform mit den Wörtern, wie angezeigt, zu', async () => {
  const { V: A } = ladeKern();
  await A.depotAnlegen(KANON);
  A.getData()._marker = 'rot-beweis';
  const u = await A.depotSerialisieren();
  const alt = kernOhneRueckfall();
  await assert.rejects(() => alt.depotLaden(kopie(u), WIE_ANGEZEIGT), 'ohne Rückfall: zu');
  assert.equal((await alt.depotLaden(kopie(u), KANON))._marker, 'rot-beweis', 'die Kanonform öffnet auch ohne Rückfall');
  // Die Grenzen des Rückfalls selbst.
  const V = ladeKern().V;
  await assert.rejects(() => V._pwKanonRueckfall('tinte wolke', new Error('erst'), async () => 'nie'), /erst/);
  await assert.rejects(() => V._pwKanonRueckfall(KANON, new Error('gleich'), async () => 'nie'), /gleich/, 'Kanonform gleich der Eingabe: kein Versuch');
  const abgelaufen = Object.assign(new Error('fach'), { code: 'fach-abgelaufen' });
  await assert.rejects(() => V._pwKanonRueckfall(WIE_ANGEZEIGT, abgelaufen, async () => 'nie'), /fach/, 'abgelaufene Fach-Tür: kein Versuch');
  assert.equal(await V._pwKanonRueckfall(WIE_ANGEZEIGT, new Error('x'), async (k) => k), KANON);
});

/* ══ Teil 4: PW-WECHSEL-GLEICH (MITTEL, 12.11.2026) — ein neues Passwort aus sechs Wörtern liegt unter der Kanonform ═══
   Befund: beim Wechsel (und beim Anlegen) wurde aus der getippten Form abgeleitet. Wer die Wörter so tippte, wie sie angezeigt
   sind („Tinte Wolke …“), sperrte sich aus: die Kanonform der späteren Eingabe traf die gespeicherte Form nicht. Der Hinweis
   „gleich wie bisher“ verglich nur die NFC-Formen. Jetzt: pwNeuForm an jeder Stelle, die ein NEUES Passwort ableitet (Wächter
   in Teil 3), und die zwei Vergleiche über pwNeuForm. Ein Passwort, das keine sechs Wörter sind, bleibt wie getippt. */

const ANDERS = 'Tinte Wolke Hafen Apfel Geige Birke';
const NEU_KANON = 'hafen-apfel-tinte-birke-wolke-geige';
const NEU_ANDERS = 'Hafen, Apfel, Tinte, Birke, Wolke, Geige';

function dateiAttrappe() {
  const geschrieben = [];
  function FakeBlob(t) { this._text = String((t && t[0]) || ''); }
  const handle = { name: 'pw-wechsel.vivodepot', createWritable: async () => ({ write: async (b) => { geschrieben.push(b._text); }, close: async () => {} }) };
  const letzte = () => { const t = geschrieben[geschrieben.length - 1]; return JSON.parse(t.slice(t.indexOf('{'))); };
  return { opts: { Blob: FakeBlob, showSaveFilePicker: async () => handle }, letzte };
}

test('[Wechsel·Neu·Form] pwNeuForm: sechs Wörter in jeder Schreibung → Kanonform; alles andere NFC wie getippt', () => {
  const { V } = ladeKern();
  assert.equal(typeof V.pwNeuForm, 'function', 'pwNeuForm fehlt');
  for (const e of [ANDERS, WIE_ANGEZEIGT, KANON, '  tinte_wolke.hafen;apfel/geige-BIRKE ']) assert.equal(V.pwNeuForm(e), KANON, e);
  for (const e of ['Mein Pass wort 2026!', 'fünf wörter sind zu wenig', 'tinte wolke hafen apfel geige birke kanne']) {
    assert.equal(V.pwNeuForm(e), e.normalize('NFC'), e);
  }
  assert.equal(V.pwNeuForm('Café ist kein Wort aus a bis z'), 'Café ist kein Wort aus a bis z', 'NFC wie bisher');
});

test('[Wechsel·Neu·Anlegen] ein Depot aus sechs Wörtern in anderer Schreibung liegt unter der Kanonform: ein Versuch', async () => {
  for (const eingabe of [ANDERS, WIE_ANGEZEIGT]) {
    const { V: A } = ladeKern();
    await A.depotAnlegen(eingabe);
    A.getData()._marker = 'neu-' + eingabe;
    const u = await A.depotSerialisieren();
    assert.equal(await pbkdf2Zaehlen(async () => assert.equal((await ladeKern().V.depotLaden(kopie(u), KANON))._marker, 'neu-' + eingabe)), 1, eingabe);
    assert.equal((await ladeKern().V.depotLaden(kopie(u), eingabe))._marker, 'neu-' + eingabe, 'die getippte Form öffnet weiter');
  }
  const eigen = 'Mein Pass wort 2026!';
  const { V: B } = ladeKern();
  await B.depotAnlegen(eigen);
  const v = await B.depotSerialisieren();
  assert.equal(await pbkdf2Zaehlen(() => ladeKern().V.depotLaden(kopie(v), eigen)), 1, 'ein anderes Passwort: wie getippt, ein Versuch');
});

test('[Wechsel·Kern] nach dem Wechsel auf die Wörter in anderer Schreibung öffnet jede Schreibung', async () => {
  const a = dateiAttrappe();
  const { V } = ladeKern(a.opts);
  await V.depotAnlegen(KANON);
  V.getData()._marker = 'gewechselt';
  assert.equal(await V.passwortWechselDurchfuehren(WIE_ANGEZEIGT, NEU_ANDERS), 'gewechselt');
  const neu = a.letzte();
  assert.equal(await pbkdf2Zaehlen(async () => assert.equal((await ladeKern().V.depotLaden(kopie(neu), NEU_KANON))._marker, 'gewechselt')), 1);
  for (const e of [NEU_ANDERS, 'hafen apfel tinte birke wolke geige']) assert.equal((await ladeKern().V.depotLaden(kopie(neu), e))._marker, 'gewechselt', e);
  await assert.rejects(() => ladeKern().V.depotLaden(kopie(neu), KANON), 'das alte Passwort öffnet die neue Datei nicht');
});

test('[Wechsel·Sub] ein Sub aus sechs Wörtern in anderer Schreibung, auch nach dem Selbst-Wechsel, öffnet mit der Kanonform in einem Versuch', async () => {
  const { V: A } = ladeKern();
  await A.depotAnlegen('anker-passwort-wechsel');
  const umschlag = await A.subDepotVersiegeln(Object.assign(inhalt(A, 'sub-neu'), { verwaltungsTyp: 'verwaltet' }), ANDERS);
  const r = await A.subDepotEntsiegeln(kopie(A.depotDateiAusUmschlag(umschlag)), KANON);
  assert.equal(r.inhalt._marker, 'sub-neu');
  const gewechselt = await A.subDepotEigenerPasswortWechsel(kopie(umschlag), WIE_ANGEZEIGT, NEU_ANDERS);
  const r2 = await A.subDepotEntsiegeln(kopie(A.depotDateiAusUmschlag(gewechselt)), NEU_KANON);
  assert.equal(r2.inhalt._marker, 'sub-neu');
});

test('[Wechsel·Hülle] die Wiederherstellungs-Hülle passt zu einem Depot aus Wörtern in anderer Schreibung; das neue Passwort liegt unter der Kanonform', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(ANDERS);
  V.getData()._marker = 'huelle';
  const code = V.whcCodeErzeugen();
  await V.whcHuelleWickeln(ANDERS, code.slice(0, V.WHC_STELLEN), { geprueft: true });
  const datei = kopie(await V.depotSerialisieren());
  const W = ladeKern().V;
  assert.equal((await W.depotMitCodeLaden(kopie(datei), V.whcCodeGruppiert(code), NEU_ANDERS))._marker, 'huelle', 'der Code öffnet');
  const neu = kopie(await W.depotSerialisieren());
  assert.equal(await pbkdf2Zaehlen(async () => assert.equal((await ladeKern().V.depotLaden(kopie(neu), NEU_KANON))._marker, 'huelle')), 1);
});

test('[Wechsel·Gleich] der Hinweis „gleich wie bisher“ vergleicht die Formen aus pwNeuForm', () => {
  const zeilen = KERN.split('\n').filter((l) => l.includes('STRINGS.pwWechselGleich') && /===/.test(l));
  assert.equal(zeilen.length, 2, 'Ausbeute: zwei Vergleiche (eigenes Depot, Sub-Selbstbedienung)');
  assert.deepEqual(waechterFunde({ 'vivodepot.html': KERN }).filter((f) => /pwWechselGleich|pwNeuForm/.test(f)), []);
  const { V } = ladeKern();
  assert.equal(V.pwNeuForm(WIE_ANGEZEIGT), V.pwNeuForm(KANON), 'dieselben Wörter: gleich');
  assert.notEqual(V.pwNeuForm('Mein Pass wort 2026!'), V.pwNeuForm('mein pass wort 2026!'), 'ein anderes Passwort: zeichengenau');
});

test('[Wechsel·Rot-Beweis] ohne pwNeuForm-Kanon liegt ein neues Depot unter der getippten Form; der Wächter benennt jede Stelle ohne pwNeuForm', async () => {
  const alt = kernMitErsatz([['  return (teile.length > 1 && pwWoerterKanon(nfc)) || nfc;', '  return nfc;']]);
  await alt.depotAnlegen(ANDERS);
  const u = await alt.depotSerialisieren();
  await assert.rejects(() => ladeKern().V.depotLaden(kopie(u), KANON), 'ohne Kanon-Anlage: die Kanonform öffnet nicht');
  for (const f of NEU_PASSWORT) {
    const koerper = funktionsKoerper(KERN, f);
    const ohne = KERN.replace(koerper, koerper.split('pwNeuForm(').join('normalizePassword('));
    assert.notEqual(ohne, KERN, f);
    assert.ok(waechterFunde({ 'vivodepot.html': ohne }).some((x) => x.includes(f + ': neues Passwort ohne pwNeuForm')), f);
  }
  const gleichAlt = KERN.split('\n').map((l) => (l.includes('STRINGS.pwWechselGleich') ? l.split('pwNeuForm(').join('normalizePassword(') : l)).join('\n');
  assert.ok(waechterFunde({ 'vivodepot.html': gleichAlt }).some((x) => /pwWechselGleich: Vergleich ohne/.test(x)));
});

/* ══ PW-WECHSEL-GLEICH, Sprache (05.12.2026) ═══════════════════════════════════════════════════════════════════════════════════
   Ohne Trenner zerlegt pwWoerterKanon über die Wortliste der PRODUKTSPRACHE. Leitete pwNeuForm daraus ab (der Fix vom 12.11.,
   Sicherung 417e5c2b5: `return pwWoerterKanon(nfc) || nfc;`), läge ein in DE ohne Trenner angelegtes Depot unter „w1-w2-…“; unter
   EN kennt der Einlass die Liste nicht, die Eingabe wie getippt passt nicht, das Depot bliebe zu. pwNeuForm leitet darum nur die
   Form MIT Trennern ab. Je Richtung (DE→EN, EN→DE): mit Passwort und mit Wiederherstellungs-Code. */
const SPRACH_PAARE = [['privat-de', 'privat-en'], ['privat-en', 'privat-de']];
const ALTER_FIX = [['  return (teile.length > 1 && pwWoerterKanon(nfc)) || nfc;', '  return pwWoerterKanon(nfc) || nfc;']];

/* Sechs Wörter der Liste von `von`, aneinander: in `von` eindeutig zerlegbar, in `nach` nicht (Vorbedingung, sonst prüfte die
   Probe nichts). `ab` wählt einen anderen Ausschnitt der Liste, für das neue Passwort nach dem Code. */
function ohneTrenner(V_von, V_nach, ab = 0) {
  const w = V_von.passwortWortliste().slice(ab, ab + 6);
  assert.equal(w.length, 6, 'Vorbedingung: sechs Wörter in der Liste');
  const s = w.join('');
  assert.equal(V_von.pwWoerterKanon(s), w.join('-'), 'Vorbedingung: in der eigenen Sprache zerlegbar');
  assert.equal(V_nach.pwWoerterKanon(s), null, 'Vorbedingung: in der anderen Sprache nicht zerlegbar');
  return s;
}

async function spracheProbe(laden) {
  for (const [von, nach] of SPRACH_PAARE) {
    const A = laden(von);
    const pw = ohneTrenner(A, ladeKern({ produkt: nach }).V);
    await A.depotAnlegen(pw);
    A.getData()._marker = 'sprache-' + von;
    const code = A.whcCodeErzeugen();
    await A.whcHuelleWickeln(pw, code.slice(0, A.WHC_STELLEN), { geprueft: true });
    const datei = kopie(await A.depotSerialisieren());
    // mit Passwort: dieselbe Eingabe öffnet in der anderen Sprache
    const B = laden(nach);
    assert.equal((await B.depotLaden(kopie(datei), pw))._marker, 'sprache-' + von, von + ' → ' + nach + ': Passwort');
    // mit Wiederherstellungs-Code: neues Passwort ohne Trenner in der anderen Sprache, danach öffnet es in der ersten
    const C = laden(nach);
    const pwNeu = ohneTrenner(C, ladeKern({ produkt: von }).V, 6);
    assert.equal((await C.depotMitCodeLaden(kopie(datei), A.whcCodeGruppiert(code), pwNeu))._marker, 'sprache-' + von, von + ' → ' + nach + ': Code');
    const neu = kopie(await C.depotSerialisieren());
    assert.equal((await laden(von).depotLaden(kopie(neu), pwNeu))._marker, 'sprache-' + von, nach + ' → ' + von + ': neues Passwort nach dem Code');
  }
}

test('[Wechsel·Sprache] ohne Trenner angelegt öffnet ein Depot in der anderen Sprache: DE→EN und EN→DE, mit Passwort und mit Code', async () => {
  await spracheProbe((produkt) => ladeKern({ produkt }).V);
});

test('[Wechsel·Sprache·Rot-Beweis] mit dem Fix vom 12.11. (Kanonform auch ohne Trenner) bleibt das Depot in der anderen Sprache zu', async () => {
  await assert.rejects(() => spracheProbe((produkt) => kernMitErsatz(ALTER_FIX, { produkt })), 'mit dem alten Fix öffnet mindestens ein Weg nicht');
  // Je Weg einzeln: das alte pwNeuForm leitet ohne Trenner die Kanonform ab, die andere Sprache trifft sie nicht.
  const A = kernMitErsatz(ALTER_FIX, { produkt: 'privat-de' });
  const pw = ohneTrenner(A, ladeKern({ produkt: 'privat-en' }).V);
  assert.notEqual(A.pwNeuForm(pw), pw, 'der alte Fix kanonisiert ohne Trenner');
  await A.depotAnlegen(pw);
  const datei = kopie(await A.depotSerialisieren());
  await assert.rejects(() => ladeKern({ produkt: 'privat-en' }).V.depotLaden(kopie(datei), pw), 'DE→EN mit Passwort: zu');
});
