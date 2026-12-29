
function feldGueltigkeitSetzen(sektorId, feldId, von, bis, d) {
  const q = (d && typeof d === 'object') ? d : data;
  if (!q || typeof q !== 'object') return null;
  if (!q.feldGueltigkeit || typeof q.feldGueltigkeit !== 'object') q.feldGueltigkeit = {};
  const iso = (w) => (typeof w === 'string' && _erParseIso(w) != null) ? w.slice(0, 10) : null;
  const v = iso(von), b = iso(bis);
  if (v == null && b == null) {
    // Zurücknehmen heißt AUFRÄUMEN, nicht einen leeren Eintrag hinterlassen: ein `{}` an dieser
    // Stelle sähe im Export wie eine gesetzte, aber leere Gültigkeit aus.
    if (q.feldGueltigkeit[sektorId]) {
      delete q.feldGueltigkeit[sektorId][feldId];
      if (!Object.keys(q.feldGueltigkeit[sektorId]).length) delete q.feldGueltigkeit[sektorId];
    }
    return null;
  }
  if (!q.feldGueltigkeit[sektorId] || typeof q.feldGueltigkeit[sektorId] !== 'object') q.feldGueltigkeit[sektorId] = {};
  const e = {};
  if (v != null) e.von = v;
  if (b != null) e.bis = b;
  q.feldGueltigkeit[sektorId][feldId] = e;
  /* Der Stempel ist BESTE ABSICHT, kein Tor: `urheberschaftAnhaengen` wirft ohne
     Sitzungs-Akteur, und die Gültigkeit ist deswegen nicht weniger wahr. Im Produkt gibt es
     den Akteur immer (ohne ihn ist `darfBearbeiten()` false und keine Eingabe erreichbar);
     ein Aufruf aus einer Probe oder einer Migration hat ihn nicht — und soll trotzdem
     schreiben dürfen. Ein fehlender Stempel heisst dann „nicht von hier", und genau das ist
     die Aussage, die `feldGueltigkeitHerkunft` liefert. */
  if (q === data) {
    try { urheberschaftAnhaengen(sektorId, _gueltigkeitStempelSchluessel(feldId), { eingabeArt: 'manuell' }); }
    catch (err) { /* kein Akteur — die Gültigkeit steht trotzdem, ohne Stempel */ }
  }
  return e;
}
/* Gilt der Wert dieses Felds am Stichtag? Ohne Gültigkeitsangabe: ja — „unbekannt" heißt hier
   „wie bisher", nicht „ungültig". Das ist die Zusicherung aus Zug 3 in einer Zeile. */
function feldGiltAm(sektorId, feldId, stichtag, d) {
  const g = feldGueltigkeitLesen(sektorId, feldId, d);
  if (!g) return true;
  // `heuteLokal` statt `toISOString().slice(0,10)`: UTC und Kalendertag sind nicht dasselbe —
  // um 22:30 Uhr ist in Berlin bereits der Folgetag, und eine Gültigkeit, die einen Tag zu früh
  // oder zu spät endet, ist bei einem Ausweis kein Rundungsfehler.
  const tag = (stichtag instanceof Date) ? heuteLokal(stichtag) : String(stichtag || '').slice(0, 10);
  if (!tag) return true;
  if (g.von && tag < g.von) return false;
  if (g.bis && tag > g.bis) return false;
  return true;
}

/* KENNUNG-MAPPING:BEGIN — generierter Bereich (tools/build-kennung-mapping-region.js); Quellen: die interne Kennungs-Zuordnung (Umbau auf englische Kennungen) + die Format-Schlüssel-Zuordnung */
/* Leere Plätze; gefüllt vom Leser unter der Region aus Inhalts-Modulen (tools/inhalt-module/), geschrieben von diesem Werkzeug. Ohne das
   Modul der Kennungen hebt der Kern kein älteres Depot (_altbestandVollstaendig), und der Produktbau bricht ab. */
let KENNUNG_MAPPING = [];
let FORMAT_SCHLUESSEL_MAPPING = {};
/* KENNUNG-MAPPING:END */
function _kennungsTabellenLesen() {
  KENNUNG_MAPPING = _tiefEingefroren(inhaltAusModul('kennungs-zuordnung', 'liste'));
  FORMAT_SCHLUESSEL_MAPPING = _tiefEingefroren(inhaltAusModul('format-schluessel-zuordnung', 'objekt'));
}
_kennungsTabellenLesen();

/* ── Schlüssel-Umschreibung für die Depot-Migration (Schema 80→81) ─────────
   U2-ADR-487 (Kennungen nur vor v1, ersetzt U2-ADR-409 Punkt 12), Umbau „Englisch vor v1", Plan-Commit 3. Wortgleich
   zu `tools/lib/kennungen-umschreiben.js` (Nicht-Kern-Vorarbeit, dort mit neun
   Tests gegen dieselbe Tabelle geprüft) — hier als Kern-natives Duplikat, weil
   der Kern nichts nachladen kann (Offline-Garantie, G11) und KEIN Modulsystem
   hat. Zwei Fassungen derselben Logik sind hier bewusst in Kauf genommen (wie
   bei anderen "byte-identisch gepinnten" Blöcken auch), nicht ein `require()`.

   REGEL: ein Top-Level-Feld ist entweder (a) direkt als `kennungAlt` (ohne
   „/") in der Tabelle geführt -> Schlüssel wird umbenannt, Wert bleibt
   unangetastet — oder (b) ein LISTENFELD: keine eigene Zeile ohne „/", aber
   Zeilen mit `kennungAlt = <bereich>.<feld>/<unterfeld>` -> der Container wird
   auf den gemeinsamen Präfix umbenannt, jedes Array-Element wird selbst
   umgeschrieben — oder (c) UNBEKANNT: Schlüssel bleibt unverändert (additiv-
   tolerant, wie der Kern grundsätzlich mit unbekannten Schlüsseln umgeht).
   Ein gefundener Reihenfolge-Fehler aus der Vorarbeit ist hier bereits
   behoben: `listenfelder` wird VOR `topLevel` geprüft, weil ein Listenfeld
   oft zusätzlich eine eigene Top-Level-Katalogzeile hat (z. B.
   `identity.idDocuments`), die sonst die Rekursion in die Array-Elemente
   verdeckt hätte. */
function _kennungenNachschlageBauen(kennungMapping) {
  const bereichAltZuNeu = new Map();
  const topLevel = new Map();
  const listenfelder = new Map();
  for (const zeile of kennungMapping) {
    if (!zeile.kennungNeu) continue;
    if (zeile.bereichNeu) bereichAltZuNeu.set(zeile.bereichAlt, zeile.bereichNeu);
    if (!zeile.istUnterfeld) {
      topLevel.set(zeile.kennungAlt, zeile.kennungNeu.slice(zeile.bereichNeu.length + 1));
      continue;
    }
    const nachPunkt = zeile.kennungAlt.slice(zeile.bereichAlt.length + 1);
    const listenfeldAltVoll = zeile.bereichAlt + '.' + nachPunkt.split('/')[0];
    const teileNeu = zeile.kennungNeu.slice(zeile.bereichNeu.length + 1).split('/');
    if (!listenfelder.has(listenfeldAltVoll)) {
      listenfelder.set(listenfeldAltVoll, { neuerName: teileNeu[0], unterfelder: new Map() });
    }
    listenfelder.get(listenfeldAltVoll).unterfelder.set(nachPunkt.split('/')[1], teileNeu[1]);
  }
  return { bereichAltZuNeu, topLevel, listenfelder };
}
function _kennungenElementUmschreiben(element, unterfelder) {
  if (!element || typeof element !== 'object' || Array.isArray(element)) return element;
  const raus = {};
  for (const k of Object.keys(element)) raus[unterfelder.has(k) ? unterfelder.get(k) : k] = element[k];
  return raus;
}
/** Reine Funktion: `sektorenAlt` wird nicht verändert, das Ergebnis ist ein neues Objekt. */
function _sektorenKennungenUmschreiben(sektorenAlt, kennungMapping) {
  const { bereichAltZuNeu, topLevel, listenfelder } = _kennungenNachschlageBauen(kennungMapping);
  const sektorenNeu = {};
  for (const bereichAlt of Object.keys(sektorenAlt || {})) {
    const inhaltAlt = sektorenAlt[bereichAlt];
    const bereichNeu = bereichAltZuNeu.get(bereichAlt) || bereichAlt;
    if (!inhaltAlt || typeof inhaltAlt !== 'object') { sektorenNeu[bereichNeu] = inhaltAlt; continue; }
    const inhaltNeu = {};
    for (const feldAlt of Object.keys(inhaltAlt)) {
      const wert = inhaltAlt[feldAlt];
      const kennungAltVoll = bereichAlt + '.' + feldAlt;
      if (listenfelder.has(kennungAltVoll)) {
        const def = listenfelder.get(kennungAltVoll);
        inhaltNeu[def.neuerName] = Array.isArray(wert)
          ? wert.map((el) => _kennungenElementUmschreiben(el, def.unterfelder)) : wert;
      } else if (topLevel.has(kennungAltVoll)) {
        inhaltNeu[topLevel.get(kennungAltVoll)] = wert;
      } else {
        inhaltNeu[feldAlt] = wert;
      }
    }
    sektorenNeu[bereichNeu] = inhaltNeu;
  }
  return sektorenNeu;
}
/* Kennungs-Umbau (15.09.2026): dieselbe Tabelle für die Ablagen NEBEN `sektoren`. Sie sind nach
   [sektorId][feldId] geschlüsselt (Gültigkeit, Urheberschaft, Codes, Sensibel-Schalter,
   „ausdrücklich keine") bzw. tragen „sektor.feld" als Wert (`blattFelder`) oder den Bereich als
   Schlüssel (`bereichsIdentitaeten`). Stufe 81 schrieb zuerst nur `sektoren` um — ein Depot von
   vor dem Umbau behielt seine Ablaufdaten unter `feldGueltigkeit.finanzen.private_av_ablauf`,
   und der Kern suchte unter `finance.privatePensionProvisionAgreed`: die Frist war fort, ein
   gesperrtes Feld war nicht mehr gesperrt. `feldId` kann ein Listen-Selektor sein
   (`liste:<liste>:<typwert>:<unterfeld>`); der Typwert ist ein Wert und bleibt. */
const NEBENABLAGEN_BEREICH_FELD = Object.freeze(['feldGueltigkeit', 'feldGueltigkeitGerettet', 'urheberschaft',
  'ausdruecklichKeine', 'codes', 'sensibelFelder',
  // Klassenprüfung zum Code-Review (15.09.2026): verwaiste Werte warten unter ihrer Bereichs-ID auf
  // die Rettung — unter der alten ID fänden sie ihren Bereich nie wieder.
  'bereicheVerwaist']);
const NEBENABLAGEN_BEREICH = Object.freeze(['bereichsIdentitaeten', 'bereicheVerwaistIdentitaet']);
