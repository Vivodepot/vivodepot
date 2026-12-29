/* V6: ein Zusicherungssatz aus einem belegten Sprachmodul nennt, wer die Übersetzung geprüft hat (vorhandene Prüfstufen-Wörter gibt es in der Lese-App
   nicht, darum steht hier die Prüfstufe selbst und der Anbieter — sprachneutral). */
function _textsatzZusicherungMitHerkunft(kennung, text) {
  if (!_istZusicherungsKennung(kennung)) return text;
  const sprache = textsatzSpracheAktiv();
  const h = sprache && _textsatzZusicherungHerkunft[sprache];
  if (!h) return text;
  return text + ' [' + (h.pruefstufe === 'intern' ? 'intern' : 'pruefer') + (h.anbieterId ? ' · ' + h.anbieterId : '') + ']';
}
/* Sprachfassung unvollständig: wie viele eigene Texte der Lese-App trägt die aktive Sprache nicht (ohne die Zusicherungssätze, die tragen ihre
   Kennzeichnung selbst)? Deterministisch aus dem Fach, nicht aus dem, was zufällig schon gelesen wurde. */
/* SL1 (23.09.2026): zwei Lücken dieser Zählung geschlossen. (1) Englisch war ausgenommen — die Begründung stand in der eingebackenen
   englischen Basis, die seit S1 (21.09.2026) leer ist; eine englische Datei mit unvollständigem Sprach-Eintrag blieb darum stumm.
   (2) Gezählt wurden nur Oberflächentexte, nie Bereichsnamen: ein fehlender `<bereich>.label` zeigte den deutschen Namen der Struktur
   ohne Hinweis. Bereichsnamen zählen jetzt mit — aber nur für Bereiche, deren Name die Lese-App über den Sprach-Eintrag liest
   (`_textLesenBekannt(id + '.label')`); ein Bereich mit eigener Beschriftung in der Datei ist kein Ausfall. Probe:
   tests/lese-app-sprachluecke-hinweis.test.js, samt Positivkontrolle an echt gebackenen privat-en-/pro-en-Dateien.
   Für Englisch zählt ein Oberflächentext nur, wenn auch die App-eigenen englischen Quellen ihn nicht tragen
   (`_textsatzEnglischLesen`: englisches Registry-Fach, englischer Ab-Werk-Satz) — genau dort liest STRINGS ihn ja auch. Gezählt werden die
   Kennungen (LESE_TEXT_SCHLUESSEL, samt den Texten der PDF-Frage; Probe: [Sprachlücke·PDF-Frage]), nicht die Schlüssel eines Satzes. */
function sprachfassungLueckenAnzahl() {
  let sprache = null;
  try { sprache = textsatzSpracheAktiv(); } catch (e) { return 0; }
  if (!sprache || sprache === _textsatzSpracheEingebaut()) return 0;
  const fach = _TEXTSATZ_MODUL_REGISTRY[sprache];
  if (!fach) return 0;
  let fehlend = 0;
  for (const k of LESE_TEXT_SCHLUESSEL) {
    const kennung = 'strings:' + k + '.text';
    if (_istZusicherungsKennung(kennung)) continue;
    if (typeof fach[kennung] === 'string') continue;
    if (sprache === _textsatzRueckfallspracheLesen() && _textsatzEnglischLesen(kennung, k) !== null) continue;
    fehlend++;
  }
  for (const b of bereicheAlleLesen()) {
    if (b && b.id && typeof fach[b.id + '.label'] !== 'string') fehlend++;
  }
  return fehlend;
}
function sprachfassungHinweisHTML() {
  return sprachfassungLueckenAnzahl() > 0
    ? '<div class="sprach-luecke" id="sprach-luecke" role="note">' + escapeHTML(STRINGS.sprachfassungUnvollstaendigHinweis) + '</div>' : '';
}

/* ── Der Rechtsraum steht der Ansicht zur Verfügung (Glied 8) ───────────────────────────
   AUSDRÜCKLICH NUR DIE LEITUNG. Der Rechtstext landet im erzeugten Dokument, nicht in dieser
   Ansicht; ob die Lese-App zusätzlich anzeigt, dass ein anderer Rechtsraum gilt, ist eine
   WORTLAUT-Frage und liegt bei. Hier wird gelesen und bereitgestellt — und kein
   Satz formuliert. Ein Modul, das keiner abruft, ist kein Fehler; ein Schlüssel, den niemand
   liest, war einer. */
let _RECHTSRAUM_MODUL_REGISTRY = Object.create(null);
function _rechtsraumModuleAusDepotAnmelden(d) {
  const ziel = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
  const liste = _depotModuleWirksamLesen((ziel && Array.isArray(ziel.rechtsraumModule)) ? ziel.rechtsraumModule : []);   // LESE-APP-MODULE-OHNE-WAHL
  const registry = Object.create(null);
  let n = 0;
  for (const m of liste) {
    if (!m || typeof m !== 'object') continue;
    if (typeof m.rechtsraum !== 'string' || !m.rechtsraum.trim()) continue;
    if (!Number.isInteger(m.moduleVersion) || m.moduleVersion < 1) continue;
    const alt = registry[m.rechtsraum];
    if (!alt || m.moduleVersion > alt.moduleVersion) { registry[m.rechtsraum] = m; if (!alt) n++; }
  }
  _RECHTSRAUM_MODUL_REGISTRY = registry;
  return n;
}
function rechtsraumModulFuer(code) {
  const m = _RECHTSRAUM_MODUL_REGISTRY[code];
  return (m && typeof m === 'object') ? m : null;
}
function rechtsraumModuleAlle() { return Object.keys(_RECHTSRAUM_MODUL_REGISTRY).map((k) => _RECHTSRAUM_MODUL_REGISTRY[k]); }

/* ══ U2-ADR-258 — DIE HERKUNFT EINES MODULS BEIM EMPFÄNGER ════════════════════════════════
   DER BEFUND (04.09.2026, vor dem Bau gemessen): `ungeprueft` und `pruefstufe` kamen in dieser
   Datei NULL Mal vor — im Kern 30 bzw. 26 Mal. Ein Depot, dessen Inhalt aus einem selbst
   gebauten, ungeprüften Modul stammt, sah beim Empfänger genauso aus wie eines aus einem
   signierten. Er hatte keine Möglichkeit, den Unterschied zu bemerken.

   WÖRTLICHER SPIEGEL des Kerns (`modulHerkunftStand`/`modulHerkunftBerechnen`/
   `modulHerkunftGiltAlsGeprueft`, vivodepot.html) — dieselben drei Stände, dieselbe Regel für
   die Abwesenheit. Die Lese-App führt ihre eigene Kopie, weil sie offline und für sich allein
   laufen muss; die Übereinstimmung wird von einer Probe gehalten, nicht von der Absicht
   (tests/u2-adr-258-herkunft-sichtbar.test.js, Paritäts-Fall).

   DIE SLOT-LISTE ist die einzige Stelle, an der der Spiegel auseinanderlaufen KÖNNTE: der Kern
   leitet sie aus `EINLASS_REGISTER` ab, die Lese-App hat dieses Register nicht. Sie zählt
   AUSDRÜCKLICH auch Register mit, die sie selbst gar nicht auswertet (Bereiche, Situationen,
   Wizards, Formate, …) — ein Modul, das den Inhalt des Depots geformt hat, gehört in die
   Herkunftsangabe, auch wenn der Empfänger seine Wirkung hier nicht sieht. Dieselbe Probe hält
   die Liste gegen das Kern-Register.

   WAS SIE NICHT IST: keine Sicherheitsgrenze. Der Kern steht unter EUPL-1.2; eine geforkte
   Fassung kann sie entfernen. Sie schützt die Nutzerin der ECHTEN Anwendung vor dem unbemerkten
   Unterschieben eines fremden Moduls — nicht gegen jemanden, der eine eigene Fassung ausliefert.
   Und sie deckt TÄUSCHUNG ab, nicht ZWANG: wer danebensteht und verlangt, dass ein Modul geladen
   wird, hält bei einem Hinweis nicht inne. Dieser Fall bleibt im Bedrohungsmodell offen.

   OHNE KENNZEICHNUNG GILT UNGEPRÜFT: `modulHerkunftGiltAlsGeprueft` gibt nur bei einem
   ausdrücklichen „geprüft" ohne alles daneben `true`. Ein Dokument ohne Herkunftsangabe — auch
   eines aus einer fremden Fassung, die sie wegläßt — geht damit nirgends als geprüft durch. */
const MODUL_HERKUNFT_FORMAT = 1;
const MODUL_SLOTS = Object.freeze(['textsatzModule', 'rechtsraumModule', 'institutionsArten',
  'formatModule', 'bereichsModule', 'situationsModule', 'wizardsModule', 'ereignisAchseModule',
  'brandingModule', 'logikModule', 'stellensatzModule',
  'erscheinungsModule',   // U2-ADR-351 Zug 2 (07.09.2026) — zwölftes Register, wörtlicher
  // Spiegel des Kerns. Zählt hier nur mit (Aggregat "X von Y Modulen geprüft/ungeprüft"), OHNE
  // eigene Zeile/Zuschreibung — Punkt A (Erscheinung ist Buchführung, keine angezeigte
  // Zuschreibung): der Prüfstatus wird PRO MODUL gelesen (m.ungeprueft), nie über eine geteilte
  // herkunft mit einem anderen Register abgeleitet — Punkt B, s. U2-ADR-351 §8.4.
  'blattformatModule',     // „blattformat" (07.09.2026) — dreizehntes Register
  'bedingungskatalogModule',   // Bedingungskatalog (16.09.2026, MyTerms Teil B) — vierzehntes Register
  // (nach `erscheinung`), wörtlicher Spiegel des Kerns.
  'angehoerigenVorlagenModule',   // Angehörigen-Vorlage (ANG1, 19.09.2026) — fünfzehntes Register, wörtlicher Spiegel des Kerns:
  // ohne diese Zeile zählte die Herkunftsangabe des Empfängers die Blätter einer Datei nicht mit.
  'lokaleModelle',   // KI-Andockpunkt (U2-ADR-516, 29.10.2026) — sechzehntes Register; zählt nur mit, zeigt keinen Inhalt.
  'gegenstellenModule']);   // Gegenstelle (Nachtrag zu U2-ADR-512, 29.11.2026) — siebzehntes Register; zählt nur mit, zeigt keinen Inhalt.
/* Der Spiegel des Kerns — unverändert, damit sichtbar bleibt, was das Depot BEHAUPTET. */
function _modulHerkunftBehauptung(m) {
  if (!m || typeof m !== 'object') return 'unbekannt';
  if (m.ungeprueft === false) {
    // Signiert, aber die Kette endet bei niemandem, den Vivodepot anerkennt — das ist keine
    // geprüfte Herkunft. Wörtlich dieselbe Ausnahme wie im Kern.
    if (m.pruefstufe === 'extern-ungeprueft') return 'ungeprueft';
    return 'geprueft';
  }
  if (m.ungeprueft === true) return 'ungeprueft';
  return 'unbekannt';
}
/* ── U2-ADR-335 · Die Lese-App liest, sie prüft nicht ──────────────────────────────────────
   DER BEFUND, gemessen am 06.09.2026: `ungeprueft` und `pruefstufe` sind DEPOT-Felder. Die
   Lese-App öffnet eine Datei, die der Absender vollständig in der Hand hat — ein Depot, dessen
   Module `ungeprueft: false` tragen, ließ die Kopfzeile sagen:

     „Deren Herkunft ist geprüft: sie tragen eine Unterschrift, die Vivodepot bestätigen konnte."

   über eine Datei, in der nie eine Unterschrift war.

   A467 (23.08.2026) hatte das Prinzip bereits — „eine Behauptung, die niemand widerlegt hat, ist
   keine Prüfung" — und setzte es dort durch, wo es durchzusetzen war: am Einlassweg des Kerns.
   Der Kommentar dort notierte die Folgenlosigkeit unter einer Bedingung: „heute folgenlos, weil
   niemand die Marke liest". Zwölf Tage später gab U2-ADR-258 der Marke einen Leser. Die Bedingung
   fiel still.

   DIE REGEL, und sie ist dauerhaft — kein Provisorium bis zum Beleg: eine Angabe, die in einer
   fremden Datei steht, ist dort eine Behauptung des Absenders, heute und später. Reist eines Tages
   ein Beleg mit (Folge-Posten, Muster: `importierteVorlagen.beleg`), kommt „geprüft" zurück —
   dann aber aus der PRÜFUNG und nicht aus dem Feld. Genau wie `vorlagenMarkeHTML` es heute schon
   macht: dort erscheint der Name des Anbieters ausschliesslich im geprüften Zustand.

   DER KERN BLEIBT UNANGETASTET. Dort ist `ungeprueft: false` belastbar — er hat es selbst gesetzt,
   im eigenen Prozess, nach echter Prüfung. Die Zusicherung aus U2-ADR-258, dass beide Fassungen
   GLEICH urteilen, ist damit enger gefasst: die Lese-App urteilt nie MILDER als der Kern. */
function modulHerkunftStand(m) {
  const behauptet = _modulHerkunftBehauptung(m);
  // Der einzige Unterschied zum Kern, und er ist die ganze Entscheidung: was die Lese-App nicht
  // geprüft hat, nennt sie nicht geprüft. `unbekannt` bleibt `unbekannt` — die Abwesenheit einer
  // Angabe ist etwas anderes als eine Angabe, der nicht zu trauen ist (U2-ADR-258, Abschnitt
  // „Die Semantik der Abwesenheit").
  return behauptet === 'geprueft' ? 'ungeprueft' : behauptet;
}
/* Die Arten der Mitschrift, deren ab-Werk-Nutzlasten REZEPT_FINGERABDRUECKE_LESEN kennt (gemessen 05.10.2026 an je einem frischen Depot
   der vier Produkte). Probe: tests/lese-app-vertrauen-nie-aus-datei.test.js. */
const MITSCHRIFT_ARTEN_NACH_INHALT_LESEN = Object.freeze(['sprache', 'logikModul', 'situationen', 'dokumentModule', 'wizards', 'angehoerigen',
  'rechtsraumModule', 'standardVorlagen']);
function modulHerkunftBerechnen(depot) {
  const raus = { format: MODUL_HERKUNFT_FORMAT, geprueft: 0, ungeprueft: 0, unbekannt: 0, module: [] };
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    if (!d) return raus;
    for (const slot of MODUL_SLOTS) {
      for (const m of (Array.isArray(d[slot]) ? d[slot] : [])) {
        if (!m || typeof m !== 'object') continue;
        /* Spiegel des Kerns: ab Werk zählt nicht (cross-20) — festgestellt nach INHALT beim Öffnen, nie aus dem Feld `abWerk`
           (04.10.2026). */
        if (_abWerkHerkunftLesen(m)) continue;
        const stand = modulHerkunftStand(m);
        raus[stand]++;
        raus.module.push({ slot: slot, stand: stand,
          stufe: (typeof m.pruefstufe === 'string' ? m.pruefstufe : null) });
      }
    }
    /* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (05.10.2026): die Mitschrift steht in der Datei. Ein Eintrag der Arten, die der
       Fingerabdruck abdeckt, zählt wie ein Modul der Datei, wenn er nach Inhalt nicht ab Werk ist — sonst wäre die Mitschrift ein
       Versteck für fremde Module. (Bereich, Rechtsraum-Katalog und Dokumente haben noch keine Fingerabdrücke: offen im Befund.) */
    const ms = (d.abWerkMitschrift && typeof d.abWerkMitschrift === 'object') ? d.abWerkMitschrift : null;
    for (const art of MITSCHRIFT_ARTEN_NACH_INHALT_LESEN) {
      const v = ms ? ms[art] : null;
      for (const m of (Array.isArray(v) ? v : (v ? [v] : []))) {
        if (!m || typeof m !== 'object' || _abWerkHerkunftLesen(m)) continue;
        const stand = modulHerkunftStand(m);
        raus[stand]++;
        raus.module.push({ slot: 'abWerkMitschrift.' + art, stand: stand, stufe: null });
      }
    }
    /* Bereiche „aus der Datei“ (11.10.2026): eine Bereichsdefinition der Mitschrift, die nicht als ausgeliefert erkannt ist, wird
       gezeigt und zählt als Erweiterung ohne geprüfte Herkunft, je Kennung einmal. */
    const reinesObjekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
    const gezaehlt = Object.create(null);
    const zaehlen = (bereiche, fach) => {
      for (const id of Object.keys(bereiche)) {
        if (gezaehlt[id] || !reinesObjekt(bereiche[id]) || BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) >= 0 || _bereichsDefinitionAusgeliefertLesen(bereiche[id])) continue;
        gezaehlt[id] = true;
        raus.ungeprueft++;
        raus.module.push({ slot: 'abWerkMitschrift.' + fach, stand: 'ungeprueft', stufe: null });
      }
    };
    if (ms && Array.isArray(ms.bereich)) for (const m of ms.bereich) if (reinesObjekt(m) && reinesObjekt(m.bereiche)) zaehlen(m.bereiche, 'bereich');
    if (ms && reinesObjekt(ms.bereichsErsatz) && reinesObjekt(ms.bereichsErsatz.neu)) zaehlen(ms.bereichsErsatz.neu, 'bereichsErsatz');
  } catch (e) { /* defensiv — eine Herkunftsangabe darf dem Empfänger nie sein Depot nehmen */ }
  return raus;
}
function modulHerkunftGiltAlsGeprueft(h) {
  if (!h || typeof h !== 'object') return false;
  if (!Number.isInteger(h.geprueft) || h.geprueft < 1) return false;
  return h.ungeprueft === 0 && h.unbekannt === 0;
}
function modulHerkunftOhnePruefung(h) {
  if (!h || typeof h !== 'object') return 0;
  return (Number.isInteger(h.ungeprueft) ? h.ungeprueft : 0) + (Number.isInteger(h.unbekannt) ? h.unbekannt : 0);
}
function modulHerkunftAnzahl(h) {
  if (!h || typeof h !== 'object') return 0;
  return (Number.isInteger(h.geprueft) ? h.geprueft : 0) + modulHerkunftOhnePruefung(h);
}
/* Der Satz, den der Empfänger liest. Vier Fälle, und der vierte ist der, den eine geforkte
   Fassung erzeugt: ein Dokument OHNE jede Herkunftsangabe. Es bekommt einen eigenen Wortlaut —
   „liegt keine Angabe vor, gilt als ungeprüft" — und wird damit nicht stumm behandelt.
   Sachlich, ohne Angstmache: „nicht geprüft" ist eine Herkunftsangabe, kein Verdacht. */
function modulHerkunftSatz(h) {
  if (!h || typeof h !== 'object' || !Number.isInteger(h.geprueft)) return STRINGS.herkunftSatzOhneAngabe;
  const n = modulHerkunftAnzahl(h), m = modulHerkunftOhnePruefung(h);
  if (!n) return STRINGS.herkunftSatzKeine;
  if (!m) return STRINGS.herkunftSatzAlleGeprueft.replace('{n}', String(n));
  return STRINGS.herkunftSatzTeilweise.replace('{n}', String(n)).replace('{m}', String(m));
}
/* Der sichtbare Block. Er steht IMMER — auch wenn gar kein Modul da ist und auch wenn die
   Angabe fehlt. Kein Schalter, keine Bedingung, keine Einstellung: eine Kennzeichnung, die
   verschwinden kann, lehrt den Empfänger, ihre Abwesenheit für Entwarnung zu halten.
   FARBE TRÄGT DEN UNTERSCHIED NICHT (Auflage 4, WCAG-AA): die Aussage steht im TEXT; die
   Klasse `herkunft-marke--*` färbt nur, was der Satz ohnehin schon sagt. */
function herkunftBlockHTML(h) {
  const stand = modulHerkunftGiltAlsGeprueft(h) ? 'geprueft' : 'offen';
  return '<div class="herkunft-marke herkunft-marke--' + stand + '" id="herkunft-marke">' +
    '<strong>' + escapeHTML(STRINGS.herkunftTitel) + '</strong> ' +
    escapeHTML(modulHerkunftSatz(h)) + '</div>';
}

/* ══ MODULE DER DATEI WIRKEN NUR NACH DEN AUSNAHMEN DES KERNS (Befund LESE-APP-MODULE-OHNE-WAHL, 17.10.2026) ══════
   DER BEFUND: der Kern lässt ein Modul, das eine geöffnete Datei mitbringt, nur wirken, wenn es ab Werk ist, mit der eigenen
   Auslieferung kam, nachgeprüft signiert ist oder die Person es in dieser Sitzung wählt (`_depotModuleNichtGewaehltMarkieren`,
   „Wahl statt Schalter“). Die Lese-App meldete jedes Modul der Datei an — ein Absender, der die Datei in der Hand hat,
   bestimmte damit Marke, Beschriftungen, Bereiche, Blätter und Dokumentvorlagen beim Empfänger.

   DIE ENTSCHEIDUNG: in der Lese-App wirkt ein Modul der Datei nur, wenn es unter dieselben Ausnahmen fällt wie im Kern.
   Alle anderen wirken nicht, und die Lese-App bietet KEINE Wahl an: sie liest eine fremde Datei, die Empfängerin hat keinen
   Grund und keine Grundlage, einem Modul daraus zu trauen. Sichtbar wird eine Zeile unter der Herkunftsangabe, die die nicht
   angewandten Module mit Name und Wirkung nennt (`moduleNichtAngewandtZeileHTML`). Die Werte der Datei bleiben unberührt.

   DIE AUSNAHMEN, je mit dem Gegenstück im Kern:
     - ab Werk nach Inhalt (`_abWerkHerkunftLesen`, Kern `_abWerkHerkunft`), festgestellt in `_depotModuleAbWerkPruefenLesen`;
     - ein Sprachmodul, dessen Inhalt einer beim Öffnen nachgeprüften Nutzlast gleicht (`_textsatzSigniertVollGleichLesen`,
       Kern `_textsatzSigniertVollGleich`) oder das über die eigene Treuhand kam (`_textsatzPruefstufeFuerSchutz`);
     - jedes Modul mit einem Beleg, den die Ladeprüfung unten nachgeprüft hat (`modulBelegGeprueftLesen`, Kern
       `modulBelegGeprueft`).
   ENTFÄLLT: `_vorDepotGleich` des Kerns. Dort ist es die Vor-Depot-Konfiguration einer Institution, die mit DIESER Anwendung
   ausgeliefert und beim Start gegen den Anker geprüft wurde. Die Lese-App hat keine Vor-Depot-Auslieferung (sie wird nicht
   konfektioniert, s. `_markeName`; dieselbe Lücke benennt `_waehrungNurAusSaatLesen`) — es gibt nichts, dem ein Modul der
   Datei gleichen könnte.
   Wer entscheidet, ob ein Modul wirkt, fragt `_depotModuleWirksamLesen(liste)`; ein Feld im Modul liest dafür niemand. */

/* Das Register jedes Fachs, Spiegel der Paare `typ`/`slot` in EINLASS_REGISTER des Kerns. Die Ladeprüfung verlangt wie dort,
   dass die signierte Nutzlast zu dem Fach passt, in dem das Modul steht. Gleichheit mit dem Kern hält
   eine nicht öffentliche Probe. */
const MODUL_SLOT_TYP_LESEN = Object.freeze({
  textsatzModule: 'textsatz', stellensatzModule: 'stellensatz', rechtsraumModule: 'rechtsraum', institutionsArten: 'institutionsArt',
  blattformatModule: 'blattformat', bedingungskatalogModule: 'bedingungskatalog', formatModule: 'format', bereichsModule: 'bereich',
  situationsModule: 'situation', wizardsModule: 'wizard', ereignisAchseModule: 'ereignisAchse',
  angehoerigenVorlagenModule: 'angehoerigenVorlage', brandingModule: 'branding', logikModule: 'logikModul', erscheinungsModule: 'erscheinung', lokaleModelle: 'lokalesModell', gegenstellenModule: 'gegenstelle',
});
/* LADEPRÜFUNG FÜR ALLE REGISTER (Spiegel von `_belegKettePruefen`/`_modulBelegNachpruefen`/`_depotModuleBelegPruefen` im Kern).
   Derselbe Kettenweg wie die Sprachmodule oben (verifiziereProviderCredential mit Widerrufsliste, _verifiziereTemplateSignatur,
   _pruefstufeFuerModul) — kein zweiter Prüfweg, keine eigene Kryptographie. Gilt nur, wenn die signierte Nutzlast zum Fach passt und
   INHALTSGLEICH mit dem gespeicherten Modul ist (_modulFingerabdruck ohne die Einlass-Felder). Das Ergebnis lebt nur im
   Arbeitsspeicher, je Modul-Objekt und gebunden an den Fingerabdruck zur Prüfzeit; ein Feld im Modul (`ungeprueft`, `pruefstufe`,
   `signiert` …) liest dafür niemand. Abweichung vom Kern, wie bei den Sprachmodulen oben: die Lese-App lehnt nach der Prüfstufe
   nichts ab, sie hält nur fest, was nachgeprüft ist. */
let _MODUL_BELEG_GEPRUEFT_LESEN = new WeakMap();
let _MODUL_BELEG_FP_LESEN = new WeakMap();
/* Warum ein Beleg beim Öffnen nicht mehr trägt (U2-ADR-499), Spiegel von `modulBelegVerlust` im Kern: widerrufen oder abgelaufen mit Datum. */
let _MODUL_BELEG_VERLUST_LESEN = new WeakMap();
/* Nur die Öffnen-Wege rufen diese Prüfung, der Einlass nie (dort gilt die Kette von heute). Ist die Herausgeberin widerrufen, trägt die
   Signatur der Signierstelle, die ein anderer Schlüssel gesetzt hat; ohne sie nur ein Eintrag in PRUEFVERMERK_BESTAND.
   `herausgeber`: was die Person dazu erfährt. */
async function _belegKettePruefenLesen(beleg, opts) {
  const b = beleg;
  if (!b || typeof b !== 'object' || typeof b.providerCredentialJws !== 'string' || typeof b.modulSignaturJws !== 'string') return null;
  const o = Object.assign({}, opts, typeof b.ausstellerZertifikatJws === 'string' ? { ausstellerZertifikatJws: b.ausstellerZertifikatJws } : {});
  const heute = await verifiziereProviderCredential(b.providerCredentialJws, o);
  let certRes = heute;
  let herausgeber = null;
  if (!heute || !heute.gueltig) {
    const streng = await _zertifikatFuerBestand(b.providerCredentialJws, o, false);
    certRes = streng;
    if (!streng || !streng.gueltig) {
      certRes = await _zertifikatFuerBestand(b.providerCredentialJws, o, true);
      if (!certRes || !certRes.gueltig) return null;
      if (!(await _bestandGelistet(b.modulSignaturJws, certRes, opts))) {
        if (!streng || !streng.widerrufen) return null;
        certRes = await _zertifikatFuerBestand(b.providerCredentialJws, Object.assign({}, o, { widerrufsListe: [] }), false);
        if (!certRes || !certRes.gueltig || !(await _signierstelleVermerkPruefen(b, certRes, opts, true)).gueltig) return null;
      }
    }
    // Der Widerruf aus der zurückgerechneten Prüfung: heute kann ein abgelaufenes Zertifikat der Ausgabestelle ihn verdecken.
    const widerrufen = !!((heute && heute.widerrufen) || (streng && streng.widerrufen));
    const ende = _fruehestesEnde([_ketteEnde(o.ausstellerZertifikatJws ? [b.providerCredentialJws, o.ausstellerZertifikatJws] : [b.providerCredentialJws]),
      _ankerEnde(o.ausstellerZertifikatJws || b.providerCredentialJws, o)]);
    herausgeber = { widerrufen, abgelaufen: !widerrufen, bis: ende === null ? null : new Date(ende).toISOString() };
  }
  if (!certRes || !certRes.gueltig) return null;
  const tv = await _verifiziereTemplateSignatur(certRes.nutzlast, b.modulSignaturJws, _bestandZeit(_ketteEnde([b.modulSignaturJws]), o));
  if (!tv || !tv.gueltig || !tv.nutzlast || typeof tv.nutzlast !== 'object') return null;
  return { certRes, tv, herausgeber };
}
/* ── Die Signatur der Signierstelle beim Öffnen (U2-ADR-499 Punkt 2, Nachtrag 29.11.2026: Pflicht) — wortgleich mit dem Kern
   (vivodepot.html, vor `modulEinlassenGeprueft`). Ein Modul der Datei wirkt in der Lese-App nur mit dieser Signatur, im Register
   textsatz auch mit der Prüfstelle; sonst steht es lesend da (lesen ja, gelten nein). */
const SIGNIERSTELLE_ANBIETERTYP = 'vivodepot/signierstelle';   // U2-ADR-498 Nachtrag 10.11.2026: Art des Zertifikats
const PRUEFVERMERK_ERSTE_ZEILE = 'vivodepot-signierstelle-pruefvermerk/1';
const KAUFBELEG_ANBIETERTYP = 'vivodepot/kaufbeleg';   // K1b: Art des Kaufbeleg-Zertifikats; nie Herausgeberin eines Moduls
/* Die Kennungen, die der Kern als Signierstelle führt (U2-ADR-499 Punkt 2: „dessen Kennung der Kern führt“): die Kennung des
   Zertifikats der Signierstelle nach U2-ADR-498 (Nachtrag 10.11.2026). Vertrauensgrund bleibt allein das Zertifikat direkt unter dem
   Anker mit der Art oben; die Kennung allein trägt nichts. Proben nennen weitere Kennungen über `opts.signierstelleKennungen`; auch
   dann gilt nur ein Zertifikat direkt unter dem Anker. Kein Aufruf der ausgelieferten Anwendung übergibt diese Liste. */
const SIGNIERSTELLE_KENNUNGEN = Object.freeze(['vivodepot-signierstelle']);
function _signierstelleKennungBekannt(kennung, opts) {
  if (SIGNIERSTELLE_KENNUNGEN.includes(kennung)) return true;
  return !!(opts && Array.isArray(opts.signierstelleKennungen) && opts.signierstelleKennungen.includes(kennung));
}
/* Erneuerung (U2-ADR-499): Zertifikate der Signierstelle, die die Anwendung mitbringt — öffentliche JWS, kein Schlüsselmaterial.
   Eines springt nur ein, wenn das mitgeführte Zertifikat abgelaufen ist (Signatur sonst gültig, nicht widerrufen), und nur mit
   derselben Kennung und demselben Schlüssel; die Prüfung von Art, Stellung und Kennung danach gilt für das gewählte wie sonst.
   Ein Widerruf schlägt alles. Zum Launch leer (Entscheid 30.11.2026); eingelegt wird ein Zertifikat mit Wort je Eintrag.
   Proben geben weitere über opts mit; kein Aufruf der ausgelieferten Anwendung übergibt sie. */
const SIGNIERSTELLE_ZERTIFIKATE = Object.freeze([]);
function _signierstelleZertifikateMitgeliefert(opts) {
  return SIGNIERSTELLE_ZERTIFIKATE.concat((opts && Array.isArray(opts.signierstelleZertifikate)) ? opts.signierstelleZertifikate : []);
}
/* Dieselben Schlüssel (Erneuerung): dieselbe Menge in `assertionMethod`. Jede `id` endet auf den geprüften Thumbprint ihres
   Schlüssels (`_cidSchluesselLesen`), gleiche Mengen heißen also gleiche Schlüssel. */
async function _signierstelleGleicherSchluessel(a, b) {
  const ka = await _cidSchluesselLesen(a, { eigeneKette: true });
  const kb = await _cidSchluesselLesen(b, { eigeneKette: true });
  if (!ka.ok || !kb.ok) return false;
  return ka.klassisch.id === kb.klassisch.id && ka.pq.id === kb.pq.id;
}
/* ── Geschlossene Schlüsselliste einer Stelle (U2-ADR-486, A3, Nachtrag W2 vom 04.12.2026 und Nachtrag S vom 12.12.2026) ────────
   `credentialSubject` in der Form der W3C Controlled Identifiers 1.0 (REC 15.05.2025, §2.2.3 JsonWebKey, §2.3.2 assertionMethod):
   `id` (Kennung der Stelle), `verificationMethod` und `assertionMethod`. Angenommen wird in `assertionMethod` nur ein `JsonWebKey`
   der Liste {OKP/Ed25519 mit alg Ed25519, EC/P-256 mit alg ES256, AKP/ML-DSA-65}: genau ein klassischer, höchstens ein ML-DSA-65,
   in der eigenen Kette immer einer. Abgelehnt werden ein privates Feld (`d`, `priv`), jede andere Kurve und jedes andere alg,
   `Multikey`, ein fremder `controller` und eine `id`, die nicht `<id der Stelle>#<Thumbprint>` ist (RFC 7638; für AKP RFC 9964 §6).
   P-256 steht in der Liste, weil die Secure Enclave nur P-256 und ML-DSA hält; ES256 ist nach RFC 9864 voll bestimmt. */
async function _cidThumbprint(jwk) {
  let m;
  if (jwk.kty === 'AKP') m = { alg: jwk.alg, kty: jwk.kty, pub: jwk.pub };
  else if (jwk.kty === 'EC') m = { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y };
  else m = { crv: jwk.crv, kty: jwk.kty, x: jwk.x };
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON(m)));
  return _jwsB64uFromBytes(new Uint8Array(buf));
}
function _cidSchluesselArt(jwk) {
  if (!jwk || typeof jwk !== 'object' || Array.isArray(jwk)) return null;
  if (Object.prototype.hasOwnProperty.call(jwk, 'd') || Object.prototype.hasOwnProperty.call(jwk, 'priv')) return 'privat';
  if (jwk.kty === 'OKP' && jwk.crv === 'Ed25519' && jwk.alg === 'Ed25519' && typeof jwk.x === 'string') return 'klassisch';
  if (jwk.kty === 'EC' && jwk.crv === 'P-256' && jwk.alg === 'ES256' && typeof jwk.x === 'string' && typeof jwk.y === 'string') return 'klassisch';
  if (jwk.kty === 'AKP' && jwk.alg === 'ML-DSA-65' && typeof jwk.pub === 'string') return 'pq';
  return null;
}
async function _cidSchluesselLesen(cs, opts) {
  const eigene = !!(opts && opts.eigeneKette);
  if (!cs || typeof cs !== 'object' || typeof cs.id !== 'string' || !cs.id || !Array.isArray(cs.verificationMethod) || !Array.isArray(cs.assertionMethod)) {
    return { ok: false, grund: 'cid-form' };
  }
  const ids = cs.assertionMethod;
  if (ids.length === 0 || ids.some((i) => typeof i !== 'string') || new Set(ids).size !== ids.length) return { ok: false, grund: 'cid-form' };
  let klassisch = null;
  let pq = null;
  let nKl = 0;
  let nPq = 0;
  for (const id of ids) {
    const treffer = cs.verificationMethod.filter((m) => m && typeof m === 'object' && m.id === id);
    if (treffer.length !== 1 || treffer[0].controller !== cs.id) return { ok: false, grund: 'cid-form' };
    const m = treffer[0];
    if (m.type !== 'JsonWebKey') return { ok: false, grund: 'cid-typ' };
    const art = _cidSchluesselArt(m.publicKeyJwk);
    if (art === 'privat') return { ok: false, grund: 'cid-privat' };
    if (!art) return { ok: false, grund: 'cid-schluessel' };
    if (id !== cs.id + '#' + await _cidThumbprint(m.publicKeyJwk)) return { ok: false, grund: 'cid-kid' };
    const jwk = m.publicKeyJwk;
    const e = Object.freeze({ id, jwk, alg: jwk.kty === 'EC' ? 'ES256' : (jwk.kty === 'OKP' ? 'Ed25519' : 'ML-DSA-65') });
    if (art === 'klassisch') { nKl++; klassisch = e; } else { nPq++; pq = e; }
  }
  if (nKl !== 1) return { ok: false, grund: 'cid-klassisch-anzahl' };
  if (nPq > 1) return { ok: false, grund: 'cid-pq-anzahl' };
  if (eigene && !pq) return { ok: false, grund: 'cid-pq-fehlt' };
  return { ok: true, grund: null, klassisch, pq };
}
/* Widerruf der Signierstelle: einer ihrer Schlüssel (Thumbprint nach RFC 7638 bzw. RFC 9964 §6) steht in der Sperrliste. Die Liste
   ist app-kontrolliert wie der Anker (opts.widerrufsListe nur aus Proben). Ein Widerruf schlägt jedes Datum und jede Erneuerung. */
async function _signierstelleWiderrufen(cs, opts) {
  const liste = (opts && opts.widerrufsListe) || WIDERRUFS_LISTE;
  if (!liste.length || !cs || !Array.isArray(cs.verificationMethod)) return false;
  for (const m of cs.verificationMethod) {
    if (m && m.publicKeyJwk && _cidSchluesselArt(m.publicKeyJwk) && liste.indexOf(await _cidThumbprint(m.publicKeyJwk)) !== -1) return true;
  }
  return false;
}
/* Der Vermerk als JWS JSON mit genau zwei Signaturen, je unter einem Schlüssel aus `assertionMethod`, beide gültig. Gibt die
   Nutzlast (base64url der acht Zeilen) zurück oder den Grund. */
async function _signierstelleVermerkJwsPruefen(text, schluessel) {
  const j = _jwsJsonLesen(text);
  if (j.grund) return { grund: 'vermerk-form' };
  if (j.signaturen.length !== 2) return { grund: 'vermerk-paar-pflicht' };
  const erwartet = new Map([[schluessel.klassisch.id, schluessel.klassisch], [schluessel.pq.id, schluessel.pq]]);
  const gesehen = new Set();
  for (const s of j.signaturen) {
    const e = erwartet.get(s.kopf.kid);
    if (!e || gesehen.has(s.kopf.kid) || s.kopf.alg !== e.alg) return { grund: 'vermerk-kid' };
    gesehen.add(s.kopf.kid);
  }
  for (const s of j.signaturen) {
    const e = erwartet.get(s.kopf.kid);
    const sig = _jwsB64uToBytes(s.signatur);
    if (_jwsB64uFromBytes(sig) !== s.signatur) return { grund: 'vermerk-signatur' };
    const eingabe = new TextEncoder().encode(s.geschuetzt + '.' + j.nutzlast);
    let ok;
    if (e.alg === 'ML-DSA-65') ok = await _mlDsaVerifizieren(e.jwk, sig, eingabe);
    else {
      if (sig.length !== 64) return { grund: 'vermerk-signatur' };
      const jwk = e.jwk.kty === 'EC' ? { kty: 'EC', crv: 'P-256', x: e.jwk.x, y: e.jwk.y } : { kty: 'OKP', crv: 'Ed25519', x: e.jwk.x };
      const key = await _jwsImportVerifyKey(jwk);
      ok = await crypto.subtle.verify(e.alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : { name: 'Ed25519' }, key, sig, eingabe);
    }
    if (ok !== true) return { grund: 'vermerk-signatur' };
  }
  return { nutzlast: j.nutzlast };
}
/* Ablaufdatum eines geprüften Zertifikats, für die Anzeige „Prüfung abgelaufen am …“. */
function _zertAblaufDatum(res) {
  const n = res && res.nutzlast;
  const bis = n && CREDENTIAL_TIME.endDate(n);
  return typeof bis === 'string' ? bis : null;
}
function _zertSubjekt(res) {
  const n = res && res.nutzlast;
  return (n && (n.credentialSubject || (n.vc && n.vc.credentialSubject))) || null;
}
/* ── Bestand (U2-ADR-186; U2-ADR-499, Nachtrag 13.12.2026) ────────────────────────────────────────────
   Beim Einlass gelten die Zertifikate von heute. Was schon im Depot liegt, bleibt nutzbar: beim Öffnen zählt, ob genau diese Fassung
   geprüft wurde, nicht ob das Zertifikat heute noch gilt. Alle Signaturen und der Inhalt werden weiter geprüft.
   Ablauf der Zertifikate: geprüft wird zum spätesten Zeitpunkt, zu dem sie galten. Widerruf: siehe `_belegKettePruefen`.
   Ende eines Ankers (nurPruefenBis, U2-ADR-486) und Widerruf eines Ankers werden nicht zurückgerechnet; dann trägt nur der Eintrag.
   PRUEFVERMERK_BESTAND: je Fassung, die trotz eines gesperrten Schlüssels oder beendeten Ankers echt geprüft ist, ein Eintrag
   `<inhaltFingerabdruck>:<schluesselFingerabdruck>` aus dem Protokoll der Signierstelle: SHA-256 (hex) über Kopf und Nutzlast der
   Modul-Signatur und der Thumbprint (RFC 7638) des Schlüssels der Herausgeberin. Beides zusammen, weil derselbe Inhalt mit einem
   entwendeten Schlüssel neu signiert denselben Abdruck trägt. Eine Auslieferung, die einen Schlüssel sperrt oder einen Anker beendet,
   bringt die Einträge mit; ein Datum in der Datei oder im Vermerk trägt dann nichts, weil der entwendete Schlüssel es selbst setzt.
   Leer, solange nichts gesperrt ist. Proben geben weitere über opts mit. Proben: U2-ADR-499, Nachtrag 13.12.2026. */
const PRUEFVERMERK_BESTAND = Object.freeze([]);
// `certRes`: das Zertifikat der Herausgeberin, mit dessen Schlüssel die Modul-Signatur geprüft wird.
async function _bestandGelistet(jws, certRes, opts) {
  const abdruck = await _modulSignaturAbdruck(jws);
  const cs = _zertSubjekt(certRes);
  const schluessel = cs && cs.publicKeyJwk ? await _jwkThumbprint(cs.publicKeyJwk) : '';
  if (!abdruck || !schluessel) return false;
  const eintrag = abdruck + ':' + schluessel;
  return PRUEFVERMERK_BESTAND.includes(eintrag) || !!(opts && Array.isArray(opts.pruefvermerkBestand) && opts.pruefvermerkBestand.includes(eintrag));
}
async function _modulSignaturAbdruck(jws) {
  const teile = String(jws || '').split('.');
  if (teile.length !== 3) return null;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teile[0] + '.' + teile[1]))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}
/* Köpfe und Nutzlast einer Signatur, ungeprüft gelesen: nur, um den Zeitpunkt der Prüfung zu wählen und das Ende des Ankers zu
   erkennen. Ob etwas gilt, entscheidet danach die Signaturprüfung über dieselben Bytes. Unlesbares weist sie ab. */
function _jwsUngeprueftLesen(jws) {
  try {
    if (String(jws).charCodeAt(0) === 123) {   // JWS JSON, doppelte Signatur
      const j = JSON.parse(jws);
      return { koepfe: j.signatures.map((s) => JSON.parse(_jwsB64uToString(s.protected))), nutzlast: JSON.parse(_jwsB64uToString(j.payload)) };
    }
    const teile = String(jws).split('.');
    return { koepfe: [JSON.parse(_jwsB64uToString(teile[0]))], nutzlast: JSON.parse(_jwsB64uToString(teile[1])) };
  } catch (e) { return { koepfe: [], nutzlast: null }; }
}
function _fruehestesEnde(enden) {
  // Ein unlesbares Ende gilt als abgelaufen (0), nie als „ohne Ende“: sonst verlängerte ein kaputtes Ende eines Zertifikats oder
  // nurPruefenBis die Geltung (Befund ZERTIFIKAT-ENDE-UNLESBAR-VERLAENGERT, 14.12.2026). Fehlt ein Ende (null), zählt es nicht.
  const zeiten = enden.filter((e) => e != null).map((e) => { const z = new Date(e).getTime(); return isNaN(z) ? 0 : z; });
  return zeiten.length ? Math.min.apply(null, zeiten) : null;
}
// Das früheste Ende der Nutzlasten (Ablauf), in Millisekunden, oder null.
function _ketteEnde(jwsListe) {
  return _fruehestesEnde(jwsListe.map((jws) => {
    return CREDENTIAL_TIME.end(_jwsUngeprueftLesen(jws).nutzlast);
  }));
}
// Das früheste Ende der Anker (nurPruefenBis), unter denen dieses Zertifikat steht; bei doppelter Signatur beide. Sonst null.
// Nur für gelistete Fassungen und die Anzeige. Ob ein Anker beendet ist, entscheidet _ankerWaehlen; die Kennung gilt hier wie dort.
function _ankerEnde(jws, opts) {
  const o = opts || {};
  return _fruehestesEnde(_jwsUngeprueftLesen(jws).koepfe.map((k) => {
    const a = _ankerWaehlen(k, o).gefunden;
    return a ? a.nurPruefenBis : null;
  }));
}
function _bestandZeit(ende, opts) {
  const jetzt = (opts && opts.jetzt ? new Date(opts.jetzt) : new Date()).getTime();
  return Object.assign({}, opts, { jetzt: new Date(ende !== null && ende < jetzt ? ende : jetzt).toISOString() });
}
/* Ein Zertifikat für eine Fassung im Depot. Ohne Eintrag zählt allein der Ablauf der Zertifikate zurück; ein beendeter Anker weist ab,
   auch wenn ein Zertifikat der Kette schon vorher ablief. `gelistet`: Sperrlisten und Ankerende treffen diese Fassung nicht. */
async function _zertifikatFuerBestand(zertifikatJws, opts, gelistet) {
  const aussteller = (opts && opts.ausstellerZertifikatJws) || null;
  const ende = _ketteEnde(aussteller ? [zertifikatJws, aussteller] : [zertifikatJws]);
  if (gelistet) {
    const o = _bestandZeit(_fruehestesEnde([ende, _ankerEnde(aussteller || zertifikatJws, opts)]), opts);
    return verifiziereProviderCredential(zertifikatJws, Object.assign(o, { widerrufsListe: [], bestandGelistet: true, ankerJetzt: null }));
  }
  const heute = (opts && opts.jetzt ? new Date(opts.jetzt) : new Date()).toISOString();
  return verifiziereProviderCredential(zertifikatJws, Object.assign(_bestandZeit(ende, opts), { ankerJetzt: heute }));
}
// `bestand`: nur die Öffnen-Wege setzen es, nie der Einlass.
async function _signierstelleVermerkPruefen(quelle, certRes, opts, bestand) {
  const sv = quelle && quelle.signierstelleVermerk;
  if (!sv || typeof sv !== 'object' || typeof sv.zertifikatJws !== 'string') return { gueltig: false, grund: 'signierstelle-fehlt' };
  if (typeof sv.jws !== 'string') return { gueltig: false, grund: 'vermerk-form' };
  try {
    const o = Object.assign({}, opts);
    delete o.ausstellerZertifikatJws;   // direkt unter dem Anker, nie über eine Zwischenstufe
    o.nurAnkerSatz = true;   // nur unter dem Anker-Satz (Paar mit paarPflicht), nie unter einem einzelnen eingeschobenen Schlüssel
    let st = await verifiziereProviderCredential(sv.zertifikatJws, o);
    if (st && (st.gueltig || st.abgelaufen) && await _signierstelleWiderrufen(_zertSubjekt(st), opts)) {
      st = Object.assign({}, st, { gueltig: false, widerrufen: true });
    }
    // Warum die Prüfung nicht mehr gilt, für die Anzeige: widerrufen, oder abgelaufen mit Datum.
    const verlust = { widerrufen: !!(st && st.widerrufen), abgelaufen: !!(st && st.abgelaufen && !st.widerrufen), bis: _zertAblaufDatum(st) };
    const abdruck = await _modulSignaturAbdruck(quelle.modulSignaturJws);
    let erneuert = false;
    if (st && !st.gueltig && st.abgelaufen && !st.widerrufen) {
      const alt = _zertSubjekt(st);
      st = null;
      if (alt && typeof alt.anbieterId === 'string') {
        for (const jws of _signierstelleZertifikateMitgeliefert(opts)) {
          const neu = await verifiziereProviderCredential(jws, o);
          const ncs = _zertSubjekt(neu);
          if (neu && neu.gueltig && ncs && ncs.anbieterId === alt.anbieterId && await _signierstelleGleicherSchluessel(ncs, alt)
              && !(await _signierstelleWiderrufen(ncs, opts))) { st = neu; erneuert = true; break; }
        }
      }
    }
    if (bestand && !(st && st.gueltig)) {
      const gelistet = await _bestandGelistet(quelle.modulSignaturJws, certRes, opts);
      st = await _zertifikatFuerBestand(sv.zertifikatJws, o, gelistet);
      // Die Schlüssel der Signierstelle stehen in verificationMethod; ihre Sperre prüft nur diese Stelle.
      if (st && st.gueltig && !gelistet && await _signierstelleWiderrufen(_zertSubjekt(st), opts)) st = null;
    }
    const scs = _zertSubjekt(st);
    // Doppelt signiert unter dem Anker-Paar (st.doppelt) und mit beiden Schlüsseln; eine Signierstelle mit einer Signatur gibt es nicht.
    const schluessel = (st && st.gueltig && st.doppelt === true && scs) ? await _cidSchluesselLesen(scs, { eigeneKette: true }) : null;
    if (!st || !st.gueltig || st.doppelt !== true || st.ausstellerAnbieterTyp || !scs || scs.anbieterTyp !== SIGNIERSTELLE_ANBIETERTYP
        || typeof scs.anbieterId !== 'string' || !scs.anbieterId || scs.id !== scs.anbieterId || !schluessel || !schluessel.ok
        || !_signierstelleKennungBekannt(scs.anbieterId, opts)) {
      return { gueltig: false, grund: 'signierstelle-zertifikat', verlust };
    }
    const hcs = _zertSubjekt(certRes);
    if (!hcs || typeof hcs.anbieterId !== 'string' || !hcs.publicKeyJwk) return { gueltig: false, grund: 'signierstelle-herausgeberin' };
    const vj = await _signierstelleVermerkJwsPruefen(sv.jws, schluessel);
    if (vj.grund) return { gueltig: false, grund: vj.grund };
    const bytes = _jwsB64uToBytes(vj.nutzlast);
    if (_jwsB64uFromBytes(bytes) !== vj.nutzlast) return { gueltig: false, grund: 'vermerk-form' };
    const zeilen = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split('\n');
    if (zeilen.length !== 8 || zeilen[0] !== PRUEFVERMERK_ERSTE_ZEILE) return { gueltig: false, grund: 'vermerk-form' };
    if (zeilen[1] !== scs.anbieterId) return { gueltig: false, grund: 'vermerk-signierstelle' };
    if (zeilen[2] !== hcs.anbieterId) return { gueltig: false, grund: 'vermerk-herausgeberin' };
    if (zeilen[3] !== await _jwkThumbprint(hcs.publicKeyJwk)) return { gueltig: false, grund: 'vermerk-schluessel' };
    if (!abdruck || zeilen[4] !== abdruck) return { gueltig: false, grund: 'vermerk-inhalt' };
    return { gueltig: true, grund: null, signierstelle: scs.anbieterId, verlust: erneuert ? null : verlust };
  } catch (e) {
    return { gueltig: false, grund: 'vermerk-unlesbar' };
  }
}
/* Die eine Entscheidung „darf dieses signierte Modul wirken“: Prüfstelle im Register textsatz oder Signatur der Signierstelle.
   Ein Zertifikat der Art `signierstelle` gilt nie als Herausgeberin. Gibt die Stufe zurück, mit der das Modul wirkt:
   eine Kette ohne eigene Prüfung (`extern-ungeprueft`) wird durch die Signierstelle zu `extern-geprueft:signierstelle`. */
async function _einlassNurGeprueft(quelle, certRes, nutzlast, stufe, opts, bestand) {
  const hcs = _zertSubjekt(certRes);
  if (hcs && hcs.anbieterTyp === SIGNIERSTELLE_ANBIETERTYP) return { ok: false, grund: 'signierstelle-als-herausgeberin' };
  if (hcs && hcs.anbieterTyp === KAUFBELEG_ANBIETERTYP) return { ok: false, grund: 'kaufbeleg-als-herausgeberin' };
  /* Eigene Auslieferung (Entscheidung 29.11.2026): Autor und Prüfer ist Vivodepot selbst, die Prüfung ist der Release-Stand. Die
     Stufe `intern` folgt allein aus der Kette (`_modulPruefstufeAusZertifikat`: vivodepot/kern direkt unter dem Anker oder die
     eigene Treuhand), nie aus einem Feld des Moduls; ein fremdes Zertifikat erreicht sie nicht (Probe [Intern·fremd]). */
  if (stufe === 'intern') return { ok: true, stufe };
  if (nutzlast && nutzlast.modulTyp === 'textsatz' && stufe === 'extern-geprueft:pruefer') return { ok: true, stufe };
  const v = await _signierstelleVermerkPruefen(quelle, certRes, opts, bestand);
  if (!v.gueltig) return { ok: false, grund: v.grund, verlust: v.verlust || null };
  return { ok: true, stufe: stufe === 'extern-ungeprueft' ? 'extern-geprueft:signierstelle' : stufe, verlust: v.verlust };
}
async function _modulBelegNachpruefenLesen(m, slot, opts, summen) {
  if (!m || typeof m !== 'object' || !MODUL_SLOT_TYP_LESEN[slot]) return null;
  const k = await _belegKettePruefenLesen(m.beleg, opts);
  if (!k || k.tv.nutzlast.modulTyp !== MODUL_SLOT_TYP_LESEN[slot]) return null;
  const fp = _modulFingerabdruck(m);
  if (!fp || fp !== _modulFingerabdruck(k.tv.nutzlast)) return null;
  const stufe = _pruefstufeFuerModul(k.certRes, k.tv.nutzlast, summen);
  const nurGeprueft = await _einlassNurGeprueft(m.beleg, k.certRes, k.tv.nutzlast, (stufe && stufe.stufe) || null, opts, true);
  if (!nurGeprueft.ok) {
    const v = nurGeprueft.verlust;
    if (v && (v.widerrufen || v.abgelaufen)) _MODUL_BELEG_VERLUST_LESEN.set(m, Object.freeze({ widerrufen: !!v.widerrufen, abgelaufen: !!v.abgelaufen, bis: v.bis || null }));
    return null;
  }
  return { stufe: nurGeprueft.stufe || null, anbieterId: (k.tv.anbieter || {}).anbieterId || null, fp };
}
async function _depotModuleBelegPruefenLesen(d, opts) {
  _MODUL_BELEG_GEPRUEFT_LESEN = new WeakMap();
  _MODUL_BELEG_VERLUST_LESEN = new WeakMap();
  _MODUL_BELEG_FP_LESEN = new WeakMap();
  if (!d || typeof d !== 'object') return 0;
  let n = 0, summen = null;   // die Summen der Originalsätze einmal je Öffnen, erst wenn ein Modul einen Beleg trägt
  for (const slot of MODUL_SLOTS) {
    for (const m of (Array.isArray(d[slot]) ? d[slot] : [])) {
      if (!m || typeof m !== 'object' || !m.beleg) continue;
      try {
        if (!summen) summen = await _originaleSummenLesen();
        const r = await _modulBelegNachpruefenLesen(m, slot, opts, summen);
        if (r) { _MODUL_BELEG_GEPRUEFT_LESEN.set(m, Object.freeze({ stufe: r.stufe, anbieterId: r.anbieterId })); _MODUL_BELEG_FP_LESEN.set(m, r.fp); n++; }
      } catch (_) { /* nicht prüfbar: ohne Beleg */ }
    }
  }
  return n;
}
function modulBelegGeprueftLesen(m) {
  const r = (m && typeof m === 'object' && _MODUL_BELEG_GEPRUEFT_LESEN.get(m)) || null;
  if (!r) return null;
  try { return (_MODUL_BELEG_FP_LESEN.get(m) === _modulFingerabdruck(m)) ? r : null; } catch (_) { return null; }
}
/* Die Markierung, einmal je Öffnen, NACH Ab-Werk- und Belegprüfung und VOR dem Falten (`_depotUebernehmenGeprueft`): kein Register
   meldet ein Modul an, bevor feststeht, ob es wirkt. Gemerkt wird das Modul-Objekt. Wer ein Modul-Objekt danach durch eine Kopie
   ersetzt, überträgt die Markierung (`_upgradeOpenedDepot`, Umschreibung der Logik-Module). */
let _DEPOT_NICHT_ANGEWANDT_LESEN = new WeakSet();
function _depotModuleNichtAngewandtMarkierenLesen(d) {
  _DEPOT_NICHT_ANGEWANDT_LESEN = new WeakSet();
  if (!d || typeof d !== 'object') return 0;
  let n = 0;
  for (const slot of MODUL_SLOTS) {
    for (const m of (Array.isArray(d[slot]) ? d[slot] : [])) {
      if (!m || typeof m !== 'object') continue;
      if (slot === 'textsatzModule' && _textsatzSigniertVollGleichLesen(m)) continue;
      if (slot === 'textsatzModule' && _textsatzPruefstufeFuerSchutz(m)) continue;
      if (_abWerkHerkunftLesen(m)) continue;
      if (modulBelegGeprueftLesen(m)) continue;
      _DEPOT_NICHT_ANGEWANDT_LESEN.add(m);
      n++;
    }
  }
  return n;
}
function _depotModulNichtAngewandtLesen(m) {
  return !!m && typeof m === 'object' && _DEPOT_NICHT_ANGEWANDT_LESEN.has(m);
}
/* Die EINE Stelle, an der jede Lesestelle eines Modul-Fachs filtert: was nicht angewandt wird, kommt nicht an. */
function _depotModuleWirksamLesen(liste) {
  if (!Array.isArray(liste)) return [];
  return liste.filter((m) => !_depotModulNichtAngewandtLesen(m));
}
/* Die Texte eines Rechtsraums (Name, Hinweise) aus der Datei (03.12.2026): sie stehen nicht im Rechtsraum-Modul, sondern in Textsatz-Modulen
   je Sprache (modulTyp `rechtsraumTextsatz`, Schlüssel `rechtsraum:<CODE>…`), die mit der Datei reisen — in der Mitschrift neben dem
   Rechtsraum-Modul, oder im Fach `rechtsraumModule`. Gelesen in der aktiven Sprache; ein Schlüssel in `vorschlag` ist nicht freigegeben.
   Ein Modul gilt nur ganz oder gar nicht, mit derselben Prüfung wie im Kern (`_rechtsraumTextsatzGrund`): Sprache in Kleinbuchstaben, ein
   Code, jeder Schlüssel im Raum genau dieses Codes, jeder Text reiner Text bis 2000 Zeichen. Ein Modul für einen anderen Code liefert für
   diesen nichts. Nur zum Anzeigen, ausgegeben über escapeHTML des Aufrufers. Kein Text: null. */
const _rrCodeLesen = (c) => (typeof c === 'string' ? c.trim().toUpperCase() : '');
function _rechtsraumTextsatzGrundLesen(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.modulTyp !== 'rechtsraumTextsatz') return 'modulTyp';
  if (typeof m.sprache !== 'string' || !/^[a-z]{2,3}$/.test(m.sprache)) return 'sprache';
  const code = _rrCodeLesen(m.rechtsraum);
  if (!code) return 'rechtsraum';
  if (!m.texte || typeof m.texte !== 'object' || Array.isArray(m.texte)) return 'texte';
  for (const k of Object.keys(m.texte)) {
    if (k.indexOf('rechtsraum:' + code + '.') !== 0 && k.indexOf('rechtsraum:' + code + '/') !== 0) return 'schluessel';
    const t = m.texte[k];
    if (typeof t !== 'string' || !t.trim() || t.length > 2000 || _nichtReinerTextLesen(t)) return 'text';
  }
  if (m.vorschlag !== undefined && !(Array.isArray(m.vorschlag) && m.vorschlag.every((k) => typeof k === 'string'))) return 'vorschlag';
  return '';
}
function rechtsraumTextAusDateiLesen(code, rest) {
  const c = _rrCodeLesen(code);
  if (!c) return null;
  const sp = textsatzSpracheAktiv();
  const k = 'rechtsraum:' + c + rest;
  const mit = (typeof data !== 'undefined' && data) ? data.abWerkMitschrift : null;
  const quellen = [].concat((mit && Array.isArray(mit.rechtsraumModule)) ? mit.rechtsraumModule : [],
    _depotModuleWirksamLesen((typeof data !== 'undefined' && data && Array.isArray(data.rechtsraumModule)) ? data.rechtsraumModule : []));
  for (const m of quellen) {
    if (_rechtsraumTextsatzGrundLesen(m) || m.sprache !== sp || _rrCodeLesen(m.rechtsraum) !== c) continue;
    if (Array.isArray(m.vorschlag) && m.vorschlag.includes(k)) continue;
    const t = Object.prototype.hasOwnProperty.call(m.texte, k) ? m.texte[k] : null;
    if (typeof t === 'string') return t.trim();
  }
  return null;
}
/* Name und Wirkung, Spiegel von `_modulAnzeigeName`/`_modulWirkung` im Kern: nie Typ oder Kennung in der Benutzersicht. */
function _modulAnzeigeNameLesen(typ, m) {
  const text = (x) => {
    if (typeof x === 'string') return x;
    if (x && typeof x === 'object' && !Array.isArray(x)) return Object.values(x).find((v) => typeof v === 'string' && v.trim()) || '';
    return '';
  };
  const art = ({
    textsatz: STRINGS.modulArtTextsatz, stellensatz: STRINGS.modulArtStellensatz, rechtsraum: STRINGS.modulArtRechtsraum,
    institutionsArt: STRINGS.modulArtInstitutionsArt, blattformat: STRINGS.modulArtBlattformat, bedingungskatalog: STRINGS.modulArtBedingungskatalog,
    format: STRINGS.modulArtFormat, bereich: STRINGS.modulArtBereich, situation: STRINGS.modulArtSituation, wizard: STRINGS.modulArtWizard,
    ereignisAchse: STRINGS.modulArtEreignisAchse, angehoerigenVorlage: STRINGS.modulArtAngehoerigenVorlage, branding: STRINGS.modulArtBranding,
    logikModul: STRINGS.modulArtLogikModul, erscheinung: STRINGS.modulArtErscheinung, lokalesModell: STRINGS.modulArtLokalesModell,
    gegenstelle: STRINGS.modulArtGegenstelle,
  })[typ];
  const eigen = m ? text(m.titel || m.name || m.label) : '';
  if (eigen && String(eigen).trim()) return art + ' · ' + String(eigen).trim();
  if (typ === 'bereich' && m && m.bereiche && typeof m.bereiche === 'object') {
    const namen = Object.values(m.bereiche).map((b) => b && text(b.label)).filter((x) => x && String(x).trim());
    if (namen.length) return art + ' · ' + listed(namen);
  }
  if (typ === 'rechtsraum' && m && typeof m.rechtsraum === 'string') {
    const name = rechtsraumTextAusDateiLesen(m.rechtsraum, '.name');
    if (name) return art + ' · ' + name;
  }
  if (typ === 'textsatz' && m && typeof m.sprache === 'string') {
    try {
      const sprache = new Intl.DisplayNames([m.sprache], { type: 'language' }).of(m.sprache);
      if (sprache && sprache !== m.sprache) return art + ' · ' + sprache;
    } catch (e) { /* Sprache unbekannt: die Art allein */ }
  }
  return art;
}
function _modulWirkungLesen(typ) {
  return ({
    textsatz: STRINGS.modulWirkungTextsatz, stellensatz: STRINGS.modulWirkungStellensatz, rechtsraum: STRINGS.modulWirkungRechtsraum,
    institutionsArt: STRINGS.modulWirkungInstitutionsArt, blattformat: STRINGS.modulWirkungBlattformat, bedingungskatalog: STRINGS.modulWirkungBedingungskatalog,
    format: STRINGS.modulWirkungFormat, bereich: STRINGS.modulWirkungBereich, situation: STRINGS.modulWirkungSituation, wizard: STRINGS.modulWirkungWizard,
    ereignisAchse: STRINGS.modulWirkungEreignisAchse, angehoerigenVorlage: STRINGS.modulWirkungAngehoerigenVorlage, branding: STRINGS.modulWirkungBranding,
    logikModul: STRINGS.modulWirkungLogikModul, erscheinung: STRINGS.modulWirkungErscheinung, lokalesModell: STRINGS.modulWirkungLokalesModell,
    gegenstelle: STRINGS.modulWirkungGegenstelle,
  })[typ];
}
/* Die nicht angewandten Module des Depots, je mit Name und Wirkung (Spiegel von `nichtGewaehlteDepotModule` im Kern). */
function moduleNichtAngewandtLesen(depot) {
  const raus = [];
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    if (!d) return raus;
    for (const slot of MODUL_SLOTS) {
      const typ = MODUL_SLOT_TYP_LESEN[slot];
      for (const m of (Array.isArray(d[slot]) ? d[slot] : [])) {
        if (!_depotModulNichtAngewandtLesen(m)) continue;
        raus.push({ typ, name: _modulAnzeigeNameLesen(typ, m), wirkung: _modulWirkungLesen(typ), verlust: _MODUL_BELEG_VERLUST_LESEN.get(m) || null });
      }
    }
  } catch (e) { /* defensiv — eine Angabe darf dem Empfänger nie sein Depot nehmen */ }
  return raus;
}
/* Die Zeile unter der Herkunftsangabe. BEDINGT, anders als herkunft-marke/stand-marke: sie erscheint nur, wenn die Datei ein
   Modul mitbringt, das hier nicht angewandt wird (U2-ADR-145: ein Hinweis ohne Anlass ist Rauschen). Ruhig gesetzt wie
   herkunft-marke--offen, keine Warnfarbe: die Aussage steht im Text. Jeder Wert über escapeHTML. */
function moduleNichtAngewandtZeileHTML(depot) {
  const liste = moduleNichtAngewandtLesen(depot);
  if (!liste.length) return '';
  let h = '<div class="modul-nicht-angewandt" id="modul-nicht-angewandt"><p>' + escapeHTML(STRINGS.moduleNichtAngewandtZeile) + '</p><ul>';
  for (const g of liste) {
    const v = g.verlust;
    const satz = !v ? '' : v.widerrufen ? STRINGS.erweiterungPruefungWiderrufen
      : v.abgelaufen ? String(STRINGS.erweiterungPruefungAbgelaufen).replace('{datum}', v.bis ? datumKurz(v.bis) : '—') : '';
    h += '<li>' + escapeHTML(g.name + ' · ' + g.wirkung + (satz ? ' · ' + satz : '')) + '</li>';
  }
  h += '</ul></div>';
  return h;
}

/* ══ U2-ADR-259 — DIE ZWEITE ANGABE AUF DEMSELBEN WEG ══════════════════════════════════════
   Wörtlicher Spiegel des Kerns (moduleStandBerechnen/moduleStandAnzahl/moduleStandSatz/
   moduleStandFussText, vivodepot.html) — dieselbe MODUL_SLOTS-Liste wie bei modulHerkunft
   oben, dieselbe Regel für Abwesenheit. Bewusst nur moduleVersion (angedockte Module), nicht
   katalogStand (Vorsorge-Instrumente-Feldebene) — benannte Lücke, s. ADR-Text. */
const MODUL_STAND_FORMAT = 1;
function moduleStandBerechnen(depot) {
  const raus = { format: MODUL_STAND_FORMAT, unbekannt: 0, module: [] };
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    if (!d) return raus;
    for (const slot of MODUL_SLOTS) {
      for (const m of (Array.isArray(d[slot]) ? d[slot] : [])) {
        if (!m || typeof m !== 'object') continue;
        const version = Number.isInteger(m.moduleVersion) ? m.moduleVersion : null;
        if (version === null) raus.unbekannt++;
        raus.module.push({ slot: slot, version: version });
      }
    }
  } catch (e) { /* defensiv — eine Stand-Angabe darf dem Empfänger nie sein Depot nehmen */ }
  return raus;
}
function moduleStandAnzahl(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.module)) return 0;
  return s.module.length;
}
/* Vierter Fall wie bei modulHerkunftSatz: ein Dokument OHNE jede Stand-Angabe (auch eine
   geforkte Fassung, die sie wegläßt) bekommt einen eigenen Wortlaut, statt stumm „keine" zu
   zeigen — Schweigen ist selbst das Signal, nicht Abwesenheit von Inhalt. */
function moduleStandSatz(s) {
  if (!s || typeof s !== 'object' || !Number.isInteger(s.unbekannt)) return STRINGS.standSatzOhneAngabe;
  const n = moduleStandAnzahl(s), u = s.unbekannt;
  if (!n) return STRINGS.standSatzKeine;
  if (!u) return STRINGS.standSatzBekannt.replace('{n}', String(n));
  return STRINGS.standSatzTeilweise.replace('{n}', String(n)).replace('{m}', String(u));
}
/* Der sichtbare Block, unbedingt wie herkunftBlockHTML — kein Schalter, keine Bedingung.
   Keine eigene Farbklasse: anders als Herkunft (geprüft/offen) trägt Stand keine binäre
   Trust-Unterscheidung, nur eine Tatsache — Farbe würde hier eine Wertung erfinden, die der
   Satz nicht macht (Auflage 5). */
/* Ohne Erweiterung sagt der Herkunfts-Block schon alles („Diese Angaben stammen ganz aus … selbst. Es ist keine Erweiterung eingelassen.“); die Stand-Zeile entfällt nur in diesem
   Fall (Durchgang als fremde Nutzerin, 24.11.2026, L4; wie im PDF-Fuß, Nachtrag U2-ADR-259 vom 02.11.2026). Fehlt die Stand-Angabe
   ganz (geforkte Fassung), bleibt der eigene Satz dafür sichtbar. */
function standBlockHTML(s) {
  if (s && typeof s === 'object' && Number.isInteger(s.unbekannt) && !moduleStandAnzahl(s)) return '';
  return '<div class="stand-marke" id="stand-marke">' +
    '<strong>' + escapeHTML(STRINGS.standTitel) + '</strong> ' +
    escapeHTML(moduleStandSatz(s)) + '</div>';
}

// Die eingebauten Bereiche aus dem Modul `lese-bereiche`; ohne Modul leer.
const SEKTOREN = inhaltAusModul('lese-bereiche', 'liste');
const _LESE_ALTBESTAND = _tiefEingefroren(inhaltAusModul('lese-altbestand', 'objekt'));
// The stages of the app, the same module as in the core: which areas and fields of an earlier version they concern stands only there.
const _ALTBESTAND_STUFEN_LESEN = _tiefEingefroren(inhaltAusModul('altbestand-stufen', 'objekt'));
function _altbestandNamenLesen() { return READER_LEGACY ? READER_LEGACY.namesFrom(_ALTBESTAND_STUFEN_LESEN, _LESE_ALTBESTAND, DOKUMENTTYP_ALT_ZU_NEU_L4) : null; }
const _VORSORGE_ABLAUF_LESEN = _tiefEingefroren(inhaltAusModul('vorsorge-ablauf', 'objekt'));
const _VORSORGE_ORTE_LESEN = _VORSORGE_ABLAUF_LESEN.orte || Object.freeze({});
const _BEREICH_ABLAUF_LESEN = _tiefEingefroren(inhaltAusModul('bereich-ablauf', 'objekt'));
const _PERSON_FIELDS_LESEN = _BEREICH_ABLAUF_LESEN.personFields || Object.freeze({});
// Ein Namensteil im Block `personen` einer Antwort: die Bedeutung (first, last) führt über den Eintrag zum Namen im Feldregister.
const _PERSON_ENTRIES_LESEN = _BEREICH_ABLAUF_LESEN.personEntries || Object.freeze({});
function _recordNameOf(id) { return _eigenerWert(_PERSON_ENTRIES_LESEN.registerNames || {}, id); }
function recordPersonName(meaning) { return _recordNameOf(_eigenerWert(_PERSON_ENTRIES_LESEN.fields || {}, meaning)); }
// Marked „Privat“ (the field with the mark `withhold`, as in the core); a module without that mark shows nobody.
function _personWithheldLesen(m) { const f = (_PERSON_ENTRIES_LESEN.formFields || []).find((x) => x.mark === 'withhold'); return !f || m[f.id] === true; }
/* DER RIEGEL FÜR ÄLTERE DATEIEN (23.12.2026, wie im Kern bei fehlenden Umzugsgruppen): umgestellt wird eine Datei nur, wenn alle
   Umzugstabellen und die Bereiche da sind. Fehlt eine, bliebe die Umstellung halb und Angaben wären unsichtbar. Dann bleibt die Datei, wie
   sie ist, und ihre Bereiche erscheinen mit Kennung und Inhalt. Der Bau lässt keine Lese-App ohne diese Module hinaus. */
function _umzugsModuleDa() {
  return SEKTOREN.length > 0 && KENNUNG_MAPPING.length > 0 && _KORB1_GRUPPEN.length > 0 && Object.keys(DOKUMENTTYP_ALT_ZU_NEU_84).length > 0
    && PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88.length > 0 && (_BEREICH_ABLAUF_LESEN.subfieldsKeptUnderFormerKey || []).length > 0 && Object.keys(DOKUMENTTYP_ALT_ZU_NEU_L4).length > 0
    && !!_PRO_IDENTITAET_FRUEHER.von && !!_VORSORGE_ORTE_LESEN.bereich && !!READER_LEGACY && READER_LEGACY.complete(_altbestandNamenLesen())
    && !!_eigenerWert(_SITUATIONSFELDER_FRUEHER, 'versicherungen') && !!_eigenerWert(_SITUATIONSFELDER_FRUEHER, 'personenstand');
}
/* ── U2-ADR-323 · Angedockte Bereiche erreichen den Empfänger ──────────────────────────────
   DER BEFUND, gemessen am 06.09.2026 an einer echten Export-Datei
   (ein Messwerkzeug im internen Bestand):

     Kern die eingebauten Bereiche PLUS die sechs des Pro-Moduls;
                 der Export traegt alle sechs mit Werten und Feld-Definitionen
     Empfaenger keiner davon — nicht in der Liste, nicht in der Navigation,
                 nichts gerendert. Sechs Marken gesetzt, keine angekommen.
                 (Die Positivkontrolle im Buerger-Bereich kam an — darum
                 bedeutet diese Null etwas.)

   Der Export trug alles: `bereichsModule`, die Feld-Definitionen und die Werte. Die Lese-App
   las es nur nicht — `bereichsModule` hatte in dieser ganzen Datei genau EIN Vorkommen, den
   Zähler der Herkunftszeile. Der Bereich war beim Empfänger nicht leer, sondern nicht vorhanden.

   WARUM HIER NICHT NUR EIN HINWEIS STEHT: „wenn etwas fehlt, dann muss es korrigiert werden
   und ich brauche nicht stattdessen eine Anzeige, wo steht, dass etwas fehlt" (die Produktentscheidung,
   06.09.2026). Ein Empfänger kann mit „hier fehlt etwas" nichts anfangen — er braucht den
   Inhalt. Gebaut ist darum das Gegenstück zum Kern, nicht eine Meldung über dessen Fehlen.

   DER PRÜFER IST GESPIEGELT, NICHT NUR DIE ANMELDUNG. Die Lese-App öffnet FREMDE Dateien; ein
   Modul, das im Kern abgewiesen würde, darf hier nicht durchgehen. Jede Entscheidung, die im
   Kern ein Modul VERWIRFT, steht darum auch hier: unbekannte Top-Level-Schlüssel, fehlende
   `moduleVersion`, fehlende `herkunft`, `bereiche` als Liste statt Objekt, fehlende
   Sprachangabe bei beschriftetem Modul, und je Bereich Form der Kennung, Reservierung und
   Beschriftung. Ein Modul mit unbekannten Kennungen wird abgewiesen — es leert den Bestand nicht.

   WAS AUSDRÜCKLICH NICHT GESPIEGELT IST, und warum — benannt statt stillschweigend weggelassen:
   · `merkmale`/`rollen`: verwerfen im Kern nie einen Bereich, sie beschreiben, was er KANN.
     Die Lese-App verzweigt an keiner Stelle danach (sie liest, sie rechnet nicht). Ein Bereich
     kommt hier darum ohne sie an — dieselbe Aussage, weniger Fläche.
   · Das Icon: die Navigation dieser Fassung zeigt Beschriftungen, keine Icons. Ein Icon-Name
     kann hier nichts verwerfen, weil er nichts anzeigt.
   · Die Identitäts-Map, die der Kern beim Index-Aufbau ins Depot zurückschreibt (Name und Icon
     je angedocktem Bereich, U2-ADR-187): die Lese-App schreibt NIE in ein fremdes Depot — das
     ist keine Auslassung, sondern ihre Regel. Der Namensraum wird hier darum weiterhin nicht
     aufgelöst; die Freistellung in der Paritäts-Probe gilt unverändert.

   Die Beschriftung läuft über `_bereichLabelText` durch denselben Textsatz wie im Kern: ein
   angedockter Bereich trägt seinen Namen in der Sprache, die das Depot mitbringt. */
// camelCase seit Umbau „Englisch vor v1" (14.09.2026) -- s. dieselbe Begründung/denselben
// Fund im Kern (_BEREICH_ID_FORM): drei native Ids tragen Grossbuchstaben.
// Riegel gegen Prototyp-Namen, Spiegel des Kerns (_kennungsForm, 05.12.2026): die Lese-App urteilt wie der Einlass.
function _kennungsFormLesen(muster) {
  return Object.freeze({ muster, test: (id) => typeof id === 'string' && muster.test(id) && !(id in Object.prototype) });
}
const _BEREICH_ID_FORM_LESEN = _kennungsFormLesen(/^[a-z][a-zA-Z0-9-]{1,39}$/);
const _MODUL_SPRACHE_FORM_LESEN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
/* EINE ABWEICHUNG VOM KERN, absichtlich und hier benannt: die Kern-Liste führt einen Schlüssel
   mehr — die erklärte Verträglichkeits-Untergrenze eines Moduls. Er fehlt hier, weil Erhebung 12
   (21.08.2026, `tests/erhebung12-vertraeglichkeitsspanne.test.js`) als gemessenen Befund
   festhält, dass die Lese-App keine dieser Angaben kennt, und über deren Zukunft man
   noch nicht entschieden hat. Der Befund wird dort über die WORTE geprüft, die in dieser Datei
   vorkommen — schon der Schlüsselname in einer Erlaubnisliste (oder in diesem Kommentar) stieße
   ihn um, ohne dass die Sache entschieden wäre. Der Name steht darum absichtlich nicht hier;
   nachzulesen ist er in der Kern-Liste und in Erhebung 12.
   FOLGE, und sie ist klein: ein Modul, das den Schlüssel trägt, wird angenommen wie im Kern —
   er landet nur zusätzlich als `unbekannt` in der internen Verwurfs-Liste, die niemandem
   angezeigt wird — GEMESSEN am 06.09.2026, nicht behauptet: die Liste wird in dieser Datei an
   drei Stellen geschrieben und an KEINER gelesen; die einzigen Leser sind zwei Testdateien.
   Gegenprobe im Kern: dort dasselbe Bild, auch sein Gegenstück lesen nur Proben.
   Ist Erhebung 12 entschieden, gehört der Schlüssel hierher. */
const BEREICH_MODUL_SCHLUESSEL_LESEN = Object.freeze(['modulTyp', 'moduleVersion', 'herkunft',
  'bereiche', 'sprache', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft']);
/* Die dreizehn eingebauten Kennungen kommen aus der EIGENEN Liste, nicht aus einer zweiten,
   danebengepflegten Aufzählung: ein Register über dieselbe Sache liefe auseinander. */
const BEREICH_IDS_EINGEBAUT_LESEN = Object.freeze(SEKTOREN.map((s) => s.id));
/* Die Bereiche der Pro-Produkte als dritte Quelle (19.10.2026, Fix b zu PRO-AUSSCHNITT-OHNE-BEREICHSDEFINITION): eine Datei ohne Mitschrift
   (ein Ausschnitt von vor v935, die QR-Übergabe) trägt Pro-Werte ohne ihre Definitionen; die Lese-App zeigte sie nirgends. Der Platz ist in der
   Quelle leer; der Bau setzt das Modul bereicheBekannt des Rezepts ein (18.12.2026, wie im Kern). Die Bereiche der Berufsmodule stehen nicht
   darin: die Berufsmodule gehen nicht hinaus. */
/* AB_WERK_BEREICHE_BEKANNT:BEGIN */
const AB_WERK_BEREICHE_BEKANNT = null;
/* AB_WERK_BEREICHE_BEKANNT:END */
let _BEREICHS_MODUL_REGISTRY_LESEN = [];
const BEREICHS_MODUL_VERWORFEN_LESEN = [];

/* DIE SPUR DER ZURÜCKWEISUNGEN (22.09.2026). Ein Modul, das diese Anwendung nicht annimmt, darf nicht schweigend
   verschwinden: die Datei ginge auf, der Inhalt fehlte, und nichts sagte der Bürgerin, dass etwas fehlte. Drei Stellen
   taten genau das (Logik-Modul in `logikModulAbschnitteHTML`, Sprachmodul in `_textsatzModuleAusDepotAnmelden`, und
   `ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN`, die gefüllt und von keinem Anwendungscode gelesen wurde). Die Lehre stand zwei
   Register weiter oben (`_bereichsModuleAusDepotAnmeldenLesen`): die Einzelgründe reisen mit, sonst zeigt die Diagnose
   nur „leer", nie WARUM. Dieselbe Naht, einmal geschlossen, dreimal offen.
   `_verwurfSpurLesen(art, id, grund)` schreibt eine Zeile je (art, id, grund); `_verwuerfeLesen()` ist der EINE Leser über
   alle Listen und sagt je Zeile, ob dabei etwas VERLOREN geht. Der sichtbare Hinweis (`_darstellungsLuecken`) zählt nur
   Verluste. Kein Verlust sind: `unbekannt` (ein Schlüssel, den diese Anwendung nicht liest, wird ignoriert, der Inhalt
   bleibt), `reserviert` (die eingebaute Kennung gewinnt, die Datei-Fassung wird nicht gebraucht), `leer` (das ganze Modul
   blieb ohne Bereich; jeder verworfene Bereich steht einzeln in der Liste), `sektor` (ein Logik-Modul für einen Bereich,
   den diese Datei nicht führt: es gibt keine Stelle, an der es erscheinen könnte), `zusicherung` und `zusicherung-form` (ein
   Zusicherungssatz eines nicht signierten Sprachmoduls wird bewusst nicht angenommen, wie im Kern: die Mitschrift steht in
   der Datei, änderbar von jedem, der sie besitzt; das ist die Vertrauensgrenze bei der Arbeit, kein Verlust der Bürgerin).
   Ein unbekannter Grund gilt als Verlust. Jede Zeile bleibt in der Spur, auch die ohne Verlust: der Hinweis ist die Auswahl,
   die Spur ist das Ganze. */
const MODUL_VERWURF_SPUR_LESEN = [];
// 'waehrung-nur-ab-werk' (Schutz-Wagen S4): eine bewusst nicht angenommene Regel wie ein Zusicherungssatz, kein Verlust an Inhalt.
const VERWURF_GRUND_OHNE_VERLUST_LESEN = Object.freeze(['unbekannt', 'reserviert', 'leer', 'sektor', 'zusicherung', 'zusicherung-form', 'waehrung-nur-ab-werk']);
function _verwurfSpurLesen(art, id, grund) {
  const g = (typeof grund === 'string' && grund) ? grund : 'ungueltig';
  const kennung = (id === undefined || id === null || id === '') ? null : String(id);
  if (MODUL_VERWURF_SPUR_LESEN.some((x) => x.art === art && x.id === kennung && x.grund === g)) return;
  MODUL_VERWURF_SPUR_LESEN.push({ art, id: kennung, grund: g });
}
function _verwurfSpurZuruecksetzenLesen(arten) {
  for (let i = MODUL_VERWURF_SPUR_LESEN.length - 1; i >= 0; i--) if (arten.indexOf(MODUL_VERWURF_SPUR_LESEN[i].art) >= 0) MODUL_VERWURF_SPUR_LESEN.splice(i, 1);
}
function _verwuerfeLesen() {
  const raus = [];
  const zeile = (art, v) => {
    const grund = (v && typeof v.grund === 'string' && v.grund) ? v.grund : 'ungueltig';
    raus.push({ art, id: (v && (v.id || v.herkunft || v.schluessel || v.kennung)) || null, grund, verlust: VERWURF_GRUND_OHNE_VERLUST_LESEN.indexOf(grund) < 0 });
  };
  for (const v of BEREICHS_MODUL_VERWORFEN_LESEN) zeile('bereich', v);
  for (const v of ANGEHOERIGEN_VORLAGEN_VERWORFEN_LESEN) zeile('angehoerigenVorlage', v);
  for (const v of MODUL_VERWURF_SPUR_LESEN) zeile(v.art, v);
  return raus;
}

/* Der Name eines angedockten Bereichs, durch den Textsatz — wörtlicher Spiegel des Kerns. */
function _bereichLabelTextLesen(bereichId, rueckfall) {
  let t = null;
  try { t = textLesen(bereichId + '.label'); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}
/* Trägt das Modul überhaupt Beschriftung? Nur dann verlangt der Kern eine Sprachangabe.
   Hier auf den Bereichs-Zweig verkürzt: ein `bereichsModule`-Eintrag kann nichts anderes sein. */
function _bereichsModulTraegtBeschriftungLesen(modul) {
  if (!modul || typeof modul !== 'object') return false;
  if (!modul.bereiche || typeof modul.bereiche !== 'object' || Array.isArray(modul.bereiche)) return false;
  return Object.values(modul.bereiche).some((b) => b && typeof b.label === 'string' && b.label.trim());
}
/* DIE REGISTER EINES BEREICHS AUS DER DATEI (Befund DATEI-BEREICH-AUSGEBLENDET, Teil C, 29.11.2026). Wörtlicher Spiegel der drei
   geschlossenen Listen des Kerns (`_BEREICH_AUS_DATEI_MERKMALE`, `_BEREICH_AUS_DATEI_SEKTIONS_ROLLEN`, `_BEREICH_AUS_DATEI_SPEICHER`) und
   des Filters in `_bereichAusDateiSchlicht`: behalten wird allein, was die Zeilen eines Registers zeigt, die im Depot liegen und nicht
   im Bereich. Ohne das stünde eine Stelle, auf die kein Feld verweist, in keiner Ansicht der Lese-App. Eine Sektions-Rolle zählt nur,
   wenn sie auf eine Sektion DESSELBEN Bereichs zeigt; der Speicher ist fest. Jedes Wachsen einer Liste braucht dasselbe Wort wie im Kern. */
const _BEREICH_AUS_DATEI_MERKMALE_LESEN = Object.freeze(['personenRegister', 'stellenRegister']);
const _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN_LESEN = Object.freeze(['personenSektion', 'schutzbefohleneSektion', 'stellenSektion']);
const _BEREICH_AUS_DATEI_SPEICHER_LESEN = Object.freeze({ stellenListe: 'institutionen' });
