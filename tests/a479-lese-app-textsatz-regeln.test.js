'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   A479 (Laufzettel Nacht 22./23.08.2026, Posten 8) — die Lese-App trägt die
   Textsatz-REGELN, nicht nur die Texte
   ────────────────────────────────────────────────────────────────────────────
   GEMESSEN gegen den heutigen Kern, nicht die Registerzeile übernommen: die
   Zeile nannte sechs Regeln (Schreibrichtung, Datumsformat, Dezimaltrenner,
   Tausendertrenner, Währung, Sprachkennung) als fehlend. Der Kern selbst WENDET
   davon nur ZWEI tatsächlich an — `schreibrichtung` (dir) und `sprachkennung`
   (lang). `datumsformat`/`dezimaltrenner`/`tausendertrenner`/`waehrung` werden
   im Kern geprüft und gespeichert (`_textsatzRegelnPruefen`, `textsatzRegeln()`),
   aber NIRGENDS gelesen — `_datumDeutsch` im Kern ist so hart auf
   „TT.MM.JJJJ" verdrahtet wie die Lese-App-Fassung. Die ECHTE Parität-Lücke
   sind darum nur die zwei wirksamen Regeln — das prüft diese Datei, nicht die
   vier wirkungslosen (Gegenprobe unten hält das ausdrücklich fest).

   `dir`/`lang` werden wie im Kern-Test (`tests/textsatz-mechanismus.test.js`,
   Zug 2) über einen eigenen `dok` mit trackendem `setAttribute`/`getAttribute`
   geprüft — der generische Proxy-DOM-Stub in `load-lesen.js` liefert für JEDES
   Element immer `getAttribute() → null` (kein State-Tracking), darum reicht der
   Rückgabewert der Funktion + ein eigener `dok` als Nachweis, genau wie im Kern.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');

const lesen = () => { const r = ladeLesen(); return r.V || r; };
const KERN_QUELLE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const LESEN_QUELLE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
const trackendesDok = () => ({ documentElement: { _attr: {},
  setAttribute(k, w) { this._attr[k] = w; }, getAttribute(k) { return this._attr[k]; } } });

/* ══ Vorbedingung — die Gegenprobe zur eigenen Prämisse ═══════════════════ */

test('[A479·Vorbedingung] Kern und Lese-App lesen datumsformat/dezimaltrenner/tausendertrenner an derselben Formatstelle', () => {
  // Bis 05.10.2026 hielt diese Probe das Gegenteil fest („der Kern liest sie nirgends") und kündigte an: bricht sie, gehört die
  // Lese-App an derselben Stelle nachgezogen. Das ist geschehen (Befund SPRACHREGELN-NICHT-ANGEWENDET, Formatstelle
  // `datumAnzeigen`/`zahlAnzeigen` in beiden Dateien). Die Währung liest der Kern nur in `textsatzWaehrung()` (unten).
  for (const [name, quelle] of [['Kern', KERN_QUELLE], ['Lese-App', LESEN_QUELLE]]) {
    for (const regel of ['datumsformat', 'dezimaltrenner', 'tausendertrenner']) {
      assert.ok(new RegExp('regeln\\.' + regel + '\\b').test(quelle), name + ' liest `regeln.' + regel + '` nicht');
    }
  }
  // B03 (01.11.2026): `datumsformat` liest der Kern an genau einer Stelle; `datumKurzAnzeige` rufen die Prüftermine und
  // Schreiben an Dritte (P05-DATUM). Die Lese-App trägt `datumKurzAnzeige` wörtlich aus dem Kern (Region LOGIK-ZEILEN-HELFER,
  // tools/build-logik-typen.js) und die Formatstelle dahinter als Spiegel des Kerns.
  const leser = [...new Set([...KERN_QUELLE.matchAll(/\.datumsformat\b/g)].map((m) => {
    const vorher = KERN_QUELLE.slice(0, m.index);
    const f = [...vorher.matchAll(/\nfunction (\w+)\(/g)].pop();
    return f ? f[1] : '?';
  }))];
  // Das Datum im PDF der Patientenkurzakte (27.11.2026, U2-ADR-412) nimmt die Regel aus dem Begleittext der Exportsprache; sie liest seit dem
  // 23.12.2026 die Quelldatei formats/fhir-ips.js, nicht mehr der Kern. Die Lese-App erzeugt dieses PDF nicht.
  // Seit 30.11.2026 (Formatstelle, U2-ADR-484): `datumKurzAnzeige` liest die Regel nicht mehr selbst, sondern über `_datumsregel`,
  // die eine Stelle hinter `datumAnzeigen` und `uhrzeitAnzeigen` (24.12.2026).
  assert.deepEqual([...leser].sort(), ['_datumsregel'], 'der Kern liest `.datumsformat` außerhalb der Formatstelle _datumsregel');
  // U2-ADR-480: der Kern liest die Währung an GENAU einer Stelle, `textsatzWaehrung()` — die Lese-App kennt keine
  // Zusammenstellung und liest keine Währung. Jeder andere Leser ist rot (dasselbe Werkzeug wie tests/waehrung-fest.test.js).
  assert.deepEqual(require('../tools/waehrung-fest-erheben.js').leserFinden(KERN_QUELLE), [],
    'der Kern liest `textsatzRegeln().waehrung` außerhalb von textsatzWaehrung() — die A479-Grenze ist überholt');
});

/* ══ Die Verdrahtung — am selben Trichter wie der Kern am selben Ladeschritt ══ */

test('[A479·Verdrahtung] beide Anwenden-Funktionen laufen GENAU EINMAL, direkt nach der Registry-Anmeldung', () => {
  assert.equal((LESEN_QUELLE.match(/\n\s*try \{ textsatzSchreibrichtungAnwenden\(\); \}/g) || []).length, 1);
  assert.equal((LESEN_QUELLE.match(/\n\s*try \{ textsatzSprachkennungAnwenden\(\); \}/g) || []).length, 1);
  // The way of the opened file. The switch before opening sets language and direction too (spracheAttributSetzen), there no file is registered yet.
  const weg = /\nfunction _registerDepotModules\(obj\) \{[\s\S]*?\n\}/.exec(LESEN_QUELLE)[0];
  const anmelden = weg.indexOf('_textsatzModuleAusDepotAnmelden(obj)');
  const dir = weg.indexOf('textsatzSchreibrichtungAnwenden();');
  const lang = weg.indexOf('textsatzSprachkennungAnwenden();');
  assert.ok(anmelden > 0 && dir > anmelden && lang > dir, 'Reihenfolge: erst die Registry, dann die zwei Wirkungen');
});

/* ══ Der Bau: schreibrichtung + sprachkennung erreichen den Empfänger ═════ */

test('[A479] ein Modul ohne regeln ändert nichts — dir bleibt ltr, lang bleibt de-DE', () => {
  const L = lesen();
  L._foldVollmachtenLesen({ sektoren: {}, textsatzModule: [] });
  const dok = trackendesDok();
  assert.equal(L.textsatzSchreibrichtungAnwenden(dok), 'ltr');
  assert.equal(L.textsatzSprachkennungAnwenden(dok), 'de-DE');
});

test('[A479·Rot 1] ein Modul mit regeln.schreibrichtung=rtl setzt "dir" auf rtl', () => {
  const L = lesen();
  L._foldVollmachtenLesen({
    sektoren: {},
    textsatzModule: [{ modulTyp: 'textsatz', sprache: 'ar', moduleVersion: 1,
      texte: {}, regeln: { schreibrichtung: 'rtl', sprachkennung: 'ar' } }],
  });
  assert.equal(L.textsatzSpracheAktiv(), 'ar');
  const dok = trackendesDok();
  assert.equal(L.textsatzSchreibrichtungAnwenden(dok), 'rtl');
  assert.equal(dok.documentElement.getAttribute('dir'), 'rtl');
  assert.equal(L.textsatzSprachkennungAnwenden(dok), 'ar');
  assert.equal(dok.documentElement.getAttribute('lang'), 'ar');
});

test('[A479·Rot 2] textsatzRegeln() liefert die Modul-Regel gemischt mit dem eingebauten Rest', () => {
  const L = lesen();
  L._foldVollmachtenLesen({
    sektoren: {},
    textsatzModule: [{ modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1,
      texte: {}, regeln: { sprachkennung: 'fr-FR' } }],
  });
  const regeln = L.textsatzRegeln();
  assert.equal(regeln.sprachkennung, 'fr-FR', 'die Modul-Regel gewinnt');
  assert.equal(regeln.schreibrichtung, 'ltr', 'ungenannte Regeln bleiben eingebaut');
  assert.equal(regeln.waehrung, undefined, 'der eingebaute Satz trägt keine Währung mehr (U2-ADR-480, wie im Kern)');
});

test('[A479] eine ungültige regeln-Zeile verwirft NUR sich selbst, nicht das Modul', () => {
  const L = lesen();
  const geprueft = L.textsatzModulPruefen({
    modulTyp: 'textsatz', sprache: 'es', moduleVersion: 1, texte: {},
    regeln: { schreibrichtung: 'diagonal', sprachkennung: 'es-ES' },
  });
  assert.equal(geprueft.gueltig, true, 'das Modul bleibt gültig');
  assert.equal(geprueft.regeln.sprachkennung, 'es-ES');
  assert.equal(geprueft.regeln.schreibrichtung, undefined, 'der unerlaubte Wert ist verworfen, nicht übernommen');
  assert.ok(geprueft.verworfene.some((v) => v.kennung === 'regeln.schreibrichtung' && v.grund === 'unerlaubter-wert'));
});

test('[A479] der Satz geht MIT dem Depot — nach dem Schliessen gilt wieder ltr/de-DE', () => {
  const L = lesen();
  L._foldVollmachtenLesen({
    sektoren: {},
    textsatzModule: [{ modulTyp: 'textsatz', sprache: 'ar', moduleVersion: 1,
      texte: {}, regeln: { schreibrichtung: 'rtl', sprachkennung: 'ar' } }],
  });
  assert.equal(L.textsatzSchreibrichtungAnwenden(trackendesDok()), 'rtl');
  L._foldVollmachtenLesen({ sektoren: {}, textsatzModule: [] });
  const dok = trackendesDok();
  assert.equal(L.textsatzSchreibrichtungAnwenden(dok), 'ltr', 'der Rückweg gilt auch für Regeln');
  assert.equal(L.textsatzSprachkennungAnwenden(dok), 'de-DE');
});

/* ══ Seit 05.10.2026: die Regel wirkt — datumKurz folgt dem Modul ══ */

test('[A479·Datumsformat] datumKurz folgt der datumsformat-Regel des Moduls', () => {
  // Bis 05.10.2026 hielt diese Probe fest, dass datumKurz die Regel NICHT liest (bewusst kein Bau, „wie im Kern").
  // Seit dem Befund SPRACHREGELN-NICHT-ANGEWENDET lesen beide sie; die volle Probe je Regelwert steht bei
  // U2-ADR-484 (sie liest die Sprach- und Rechtsraum-Module und läuft deshalb im Kanon).
  const L = lesen();
  L._foldVollmachtenLesen({
    sektoren: {},
    textsatzModule: [{ modulTyp: 'textsatz', sprache: 'en', moduleVersion: 1,
      texte: {}, regeln: { datumsformat: 'MM/TT/JJJJ' } }],
  });
  assert.equal(L.textsatzRegeln().datumsformat, 'MM/TT/JJJJ', 'die Regel selbst IST übernommen …');
  assert.equal(L.datumKurz('2026-08-23'), '08/23/26', '… und datumKurz liest sie, wie im Kern');
});
