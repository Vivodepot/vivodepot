
/* U2-ADR-363 (Zug 2), U2-ADR-367 (Zug 3) — DIE AB-WERK-SAAT: baut eine frische Registry mit
   GENAU zwei Faechern, 'de' (AB_WERK_TEXTSATZ_DE selbst, seit Zug 3 direkt ein Modul, keine
   Ableitung mehr) und 'en' (nur Vor-Depot-Teilmenge,
   das Sprachangebot des Produkts, AB_WERK_SPRACHANGEBOT_QUELLEN) — dieselbe Pruef-/Eintrag-Form wie _textsatzModuleAusDepotAnmelden
   's eintragen, hier aber OHNE ueberschreiben-Fallunterscheidung: es gibt noch nichts, das
   ueberschrieben werden koennte, diese Funktion IST die Grundlage, auf der jede weitere Anmeldung
   aufbaut. ZWEI Aufrufstellen: einmal HIER als Anfangswert (Skript-Ausfuehrung, vor jedem Depot,
   vor jedem Render), ein zweites Mal als erster Schritt in _textsatzModuleAusDepotAnmelden selbst
   (s. dort) — sonst wuerde deren registry = Object.create(null) die Ab-Werk-Saat beim ERSTEN
   echten Depot-Laden wieder auf null zuruecksetzen, und ein Depot ohne eigenes Textsatz-Modul
   (der Normalfall: jede normal in der deutschen App angelegte Datei) verlöre die deutsche
   Sprache komplett — genau der Rueckschritt, den dieser ganze Umbau vermeiden soll. */
/*, Ab-Werk-Rangfolge (08.09.2026) — AB_WERK_SPRACHE_PRODUKT: null im nativen
   Gerüst (die Reservierung der Quellsprache des Moduls `sprach-rahmen` gilt unverändert). Ein
   KONFEKTIONIERTES Produkt ersetzt diese Konstante beim Bauen durch sein volles Sprachmodul —
   die aktive Sprache eines Produkts ist danach eine FOLGE dessen, WAS eingebacken wurde, kein
   zusätzlicher Hebel (kein zweiter Schreiber auf `_vorDepotSpracheAktiv`, kein dritter Hebel
   daneben — beide von ausdrücklich verworfen). Zwischen den Markern steht NUR die
   Nutzlast (ein Literal, keine Logik) — der Backschritt ersetzt beim Bauen
   ausschließlich den Text ZWISCHEN den Markern, die Marker selbst bleiben in jedem Produkt
   stehen. Das ist die Grundlage von gerüstByteGleich()'s Rangfolge-Auflage (08.09.2026,
   „Antwort ist (d)"): außerhalb der Marker-Regionen bleiben alle konfektionierten Produkte
   byte-identisch, geprüft, nicht nur innerhalb der Marker darf Inhalt variieren. */
/* AB_WERK_SPRACHE_PRODUKT:BEGIN */
const AB_WERK_SPRACHE_PRODUKT = null;
/* AB_WERK_SPRACHE_PRODUKT:END */
/* AB_WERK_BEGLEITTEXT:BEGIN */
const AB_WERK_BEGLEITTEXT = null;
/* AB_WERK_BEGLEITTEXT:END */
/* Amtliche Vorlagen ohne Hinweis auf aktive Inhalte (16.10.2026): gebacken je Produkt aus tools/amtliche-vorlagen.json; das Gerüst trägt keine. */
/* AB_WERK_AMTLICHE_VORLAGEN:BEGIN */
const AB_WERK_AMTLICHE_VORLAGEN = null;
/* AB_WERK_AMTLICHE_VORLAGEN:END */

/* S8 (U2-ADR-428): DER EINE ZUGRIFFSPUNKT auf den Grundsatz der Sprache, in der dieses Produkt gebaut ist. Die Kennungen, die der Kern kennt, ihre
   Art-Slots und der Originaltext, gegen den ein übersetzter Satz verglichen wird, kommen von hier — keine Lesestelle greift auf eine Tabelle selbst.
   Das ist das Sprachmodul DES PRODUKTS (`AB_WERK_SPRACHE_PRODUKT`): im deutschen Produkt Deutsch, im englischen Englisch. Im nackten Gerüst gibt es keines —
   dann kennt der Kern keine Sprachkennung und liest nichts (ein Gerüst trägt keine Inhalte, U2-ADR-426). Ungedeckt heißt leer, kein Rückfall. */
const _SPRACH_BASIS_LEER = Object.freeze(Object.create(null));
function _sprachBasis() {
  return (AB_WERK_SPRACHE_PRODUKT && AB_WERK_SPRACHE_PRODUKT.texte) || _SPRACH_BASIS_LEER;
}
/* Die Sprache dieser Basis — „Deutsch und Englisch sind immer übersetzt“ heißt: die aktive Sprache IST die Basissprache oder Englisch. */
function _sprachBasisSprache() {
  return (AB_WERK_SPRACHE_PRODUKT && AB_WERK_SPRACHE_PRODUKT.sprache) || TEXTSATZ_SPRACHE_EINGEBAUT;
}

// U2-ADR-398 (08.09.2026) — `d` optional (fehlt beim allerersten, pre-Depot-Aufruf unten,
// s. Kommentar dort). Dieselbe Rangfolge-Zeile wie bei Bereich/Logikmodul: die lebendige
// AB_WERK_SPRACHE_PRODUKT DIESES Produkts gewinnt immer; nur wenn sie leer ist, greift die
// Mitschrift aus `d.abWerkMitschrift.sprache` — dasselbe Fach, dieselbe Überschreib-Semantik.
/* Texte eines Moduls als Ergänzung (03.12.2026 für Rechtsraum-Module, 14.12.2026 auch für Format-Module). Ein Modul
   `rechtsraumTextsatz` gehört genau einem Modul: einem Rechtsraum (`rechtsraum`, Schlüssel `rechtsraum:<CODE>.…` oder
   `rechtsraum:<CODE>/…`) oder einem Format-Modul (`formatModul`, Schlüssel `formatmodul:<format>.…` oder `formatmodul:<format>#…`,
   s. _formatModulText). Es trägt nur Schlüssel im Raum seines Moduls und nur reinen Text. Ein Verstoß weist das ganze
   Modul ab. Eingetragen wird in das Fach der Sprache ohne Rechtsraum-Bindung (''), und nur ein Schlüssel, den das Fach noch nicht
   trägt: kein anderer Text wird je überschrieben. Schlüssel in `vorschlag` (Übersetzung noch nicht freigegeben) kommen nicht hinein;
   es gibt keinen Rückfall auf eine andere Sprache. */
// Kennungsraum der Texte eines Format-Moduls (14.12.2026): ein Präfix für die Prüfung der Textmodule und das Lesen in _formatModulText.
const FORMATMODUL_TEXT_PRAEFIX = 'formatmodul:';
function _rechtsraumTextsatzGrund(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.modulTyp !== 'rechtsraumTextsatz') return 'modulTyp';
  if (typeof m.sprache !== 'string' || !/^[a-z]{2,3}$/.test(m.sprache)) return 'sprache';
  const format = m.formatModul;
  const code = typeof m.rechtsraum === 'string' ? rechtsraumKennung(m.rechtsraum) : '';
  if (format !== undefined && (m.rechtsraum !== undefined || format !== String(format) || !/^\S+$/.test(format))) return 'formatModul';
  if (format === undefined && !code) return 'rechtsraum';
  const raum = format === undefined ? 'rechtsraum:' + code : FORMATMODUL_TEXT_PRAEFIX + format;
  const trenner = format === undefined ? /^[./]/ : /^[.#]/;
  if (!m.texte || typeof m.texte !== 'object' || Array.isArray(m.texte)) return 'texte';
  for (const k of Object.keys(m.texte)) {
    if (k.indexOf(raum) !== 0 || !trenner.test(k.slice(raum.length))) return 'schluessel';
    const t = m.texte[k];
    if (typeof t !== 'string' || !t.trim() || t.length > 2000 || !_istReinerText(t)) return 'text';
  }
  if (m.vorschlag !== undefined && !(Array.isArray(m.vorschlag) && m.vorschlag.every((k) => typeof k === 'string'))) return 'vorschlag';
  return '';
}
function _rechtsraumTexteErgaenzen(registry, module) {
  const liste = module === undefined ? AB_WERK_RECHTSRAUM_TEXTSATZ : module;   // `module`: eine andere Liste (Probe)
  for (const m of (Array.isArray(liste) ? liste : [])) {
    if (_rechtsraumTextsatzGrund(m)) continue;
    const fach = registry[m.sprache] && registry[m.sprache][''];
    if (!fach) continue;   // ohne Sprachfach dieser Sprache gibt es nichts zu ergänzen
    const offen = new Set(Array.isArray(m.vorschlag) ? m.vorschlag : []);
    const dazu = Object.keys(m.texte).filter((k) => !offen.has(k) && !Object.prototype.hasOwnProperty.call(fach, k));
    if (!dazu.length) continue;
    // Eine Kopie des Fachs, nie das Text-Objekt eines Moduls selbst; die Regeln reisen nicht aufzählbar mit wie beim Eintragen.
    const neu = Object.assign(Object.create(Object.getPrototypeOf(fach)), fach);
    Object.defineProperty(neu, '_regeln', { value: fach._regeln || {}, enumerable: false, configurable: true });
    for (const k of dazu) neu[k] = m.texte[k];
    registry[m.sprache][''] = neu;
  }
  return registry;
}
function _textsatzAbWerkRegistrySeed(d) {
  /* Selbst-Einlass-Sperre (04.10.2026): die Mitschrift bleibt unvertraut — außer sie ist beim Öffnen als unverändertes
     Modul eines Vivodepot-Rezepts erkannt worden (_depotModuleAbWerkPruefen, Fingerabdruck gegen REZEPT_FINGERABDRUECKE_KERN). */
  /* HAFTUNG-SPRACHGRENZE (06.10.2026, Weg B, Einzelwort der Gegenlesung): auch die Mitschrift einer FRÜHER ausgelieferten Fassung
     trägt ihre Schutz- und Zusicherungs-Kennungen — es ist der von Vivodepot selbst ausgelieferte Text in der Sprache des Depots, und das
     Produkt der anderen Sprache hat dafür kein Fach derselben Sprache (hat es eines, gewinnt es: der Zweig unten trägt die Mitschrift
     dann gar nicht ein). Erkannt allein am vollen Abdruck (_depotModuleAbWerkPruefen → _ABWERK_FRUEHER_SCHUTZ), nie an einem Feld; ein
     Abdruck auf der Rücknahme-Liste (ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN) verliert genau die Kennungen seines Grunds — für sie gilt der
     Rückfall mit Sprachangabe (Weg A je Kennung, 08.10.2026).
     Nur die Mitschrift, nie ein Modul im Fach. Sperre und Prüfanzeige fragen weiter _abWerkHerkunft/_abWerkGleich: frühere Fassung. */
  const _mitschriftVertraut = (m) => (typeof _ABWERK_BELEGT !== 'undefined' && !!_ABWERK_BELEGT && _ABWERK_BELEGT.has(m))
    || (typeof _ABWERK_FRUEHER_SCHUTZ !== 'undefined' && !!_ABWERK_FRUEHER_SCHUTZ && _ABWERK_FRUEHER_SCHUTZ.has(m));
  /* Weg A je Kennung (Einzelwort der Gegenlesung, 08.10.2026): ein Abdruck auf der Rücknahme-Liste bleibt vertraut, nur die Kennungen
     seines Grunds fallen weg — für sie gilt der Rückfall mit Sprachangabe, alle übrigen Schutztexte stehen in der Sprache des Depots. */
  const _mitschriftPruefer = (m) => {
    const g = _textsatzModulPruefenGeruest(m, _mitschriftVertraut(m) ? { vertrauenswuerdig: true } : undefined);
    const zurueck = (g && g.gueltig && g.texte && !(typeof _ABWERK_BELEGT !== 'undefined' && !!_ABWERK_BELEGT && _ABWERK_BELEGT.has(m))
      && typeof _ABWERK_FRUEHER_SCHUTZ !== 'undefined' && !!_ABWERK_FRUEHER_SCHUTZ) ? (_ABWERK_FRUEHER_SCHUTZ.get(m) || []) : [];
    for (const k of zurueck) delete g.texte[k];
    /* WÄHRUNG NUR AUS DER SAAT auch für die Mitschrift (08.11.2026): dieselbe EINE Stelle
       wie für Module im Fach — eine Mitschrift ohne Ab-Werk-Abdruck behält ihre Texte, verliert aber regeln.waehrung, benannt.
       Gemessen vorher in allen vier Produkten: USD aus der Mitschrift einer fremden Datei wurde die Währung. */
    if (g && g.gueltig) _mitschriftRegelnNurAusSaat(m, g);
    return g;
  };
  const registry = Object.create(null);
  const eintragen = (modul, pruefer) => {
    const geprueft = pruefer(modul);
    if (!geprueft.gueltig) return;
    const rechtsraum = geprueft.rechtsraum || '';
    Object.defineProperty(geprueft.texte, '_regeln', {
      value: geprueft.regeln || {}, enumerable: false, configurable: true,
    });
    if (!registry[modul.sprache]) registry[modul.sprache] = Object.create(null);
    registry[modul.sprache][rechtsraum] = geprueft.texte;
  };
  /* { vertrauenswuerdig: true } (ZS2, 19.09.2026, U2-ADR-331 im Kern) — NUR an diesen zwei
     Stellen (plus AB_WERK_SPRACHE_PRODUKT gleich unten): alle drei Module sind in DIESES HTML
     gebacken, keine Depot-Datei kann sie verändern, ohne die Anwendung selbst zu verändern.
     Der `mitschrift`-Zweig unten trägt das Argument nur über `_mitschriftPruefer`: vertrauenswürdig ist sie allein,
     wenn sie inhaltsgleich mit einer Nutzlast eines Vivodepot-Rezepts ist (Fingerabdruck-Abgleich, nie ein Modulfeld). */
  // Das Vor-Depot-Sprachangebot des Produkts (Region AB_WERK_SPRACHANGEBOT_QUELLEN): textsatz-förmig, unter eigenem modulTyp, damit es kein Produkt-Sprachmodul ist.
  for (const angebot of AB_WERK_SPRACHANGEBOT_QUELLEN) eintragen(Object.assign({}, angebot, { modulTyp: 'textsatz' }), (m) => textsatzModulPruefen(m, { vertrauenswuerdig: true }));
  // eingebackenes volles Produkt-Sprachmodul überschreibt die Vordepot-Teilmenge, gleiches Fach
  let mitschrift = null;
  try { mitschrift = (d && d.abWerkMitschrift && d.abWerkMitschrift.sprache) || null; } catch (_) { mitschrift = null; }
  if (AB_WERK_SPRACHE_PRODUKT) {
    eintragen(AB_WERK_SPRACHE_PRODUKT, (m) => _textsatzModulPruefenGeruest(m, { vertrauenswuerdig: true }));
    // S8: auch das deutsche Produkt trägt jetzt ein Produkt-Sprachmodul. Die Sprache der Datei, die ein ANDERES Fach ist als die des Produkts, gilt weiter
    // (wie bisher im deutschen Produkt); dieselbe Sprache wie die des Produkts nie — das eingebackene, vertrauenswürdige Modul gewinnt.
    if (mitschrift && mitschrift.sprache !== AB_WERK_SPRACHE_PRODUKT.sprache) eintragen(mitschrift, _mitschriftPruefer);
  } else if (mitschrift) {
    eintragen(mitschrift, _mitschriftPruefer);
  }
  return _rechtsraumTexteErgaenzen(registry);
}
_TEXTSATZ_MODUL_REGISTRY = _textsatzAbWerkRegistrySeed();
_TEXTSATZ_RUECKFALL_REGISTRY = _TEXTSATZ_MODUL_REGISTRY;
/* Die Quellen des Rückfalls je Sprachfach: erst das Vor-Depot-Modul (App-Schale, der neueste Stand
   einer Modul-App), dann die Ab-Werk-Saat samt Mitschrift der Datei. Ein Fach gehört genau einer
   Sprache — gemischt wird nur innerhalb desselben Fachs. */
function _textsatzRueckfallRegistryBauen(d) {
  const rueck = _textsatzAbWerkRegistrySeed(d);
  for (const m of (Array.isArray(_vorDepotTextsatzModule) ? _vorDepotTextsatzModule : [])) {
    const _intern = _textsatzPruefstufeFuerSchutz(m);
    const geprueft = textsatzModulPruefen(m, _intern ? { vertrauenswuerdig: 'intern' } : undefined);
    if (!geprueft.gueltig) continue;
    const rechtsraum = geprueft.rechtsraum || '';
    if (!rueck[m.sprache]) rueck[m.sprache] = Object.create(null);
    rueck[m.sprache][rechtsraum] = Object.assign(Object.create(null), rueck[m.sprache][rechtsraum] || {}, geprueft.texte);
  }
  return rueck;
}
/* RÜCKFALL-REIHENFOLGE (Vorgabe 19.09.2026, löst „nie eine andere Sprache" aus U2-ADR-363 ab): fehlt ein Text in der aktiven
   Sprache, gilt die Quelle derselben Sprache, dann Englisch, dann Deutsch. Bei einem ZUSICHERUNGSSATZ trägt der Satz die
   Sprache, in der er tatsächlich steht, sichtbar mit („[English]"/„[Deutsch]") — die Leserin soll nicht rätseln, ob die
   Aussage stimmt. Für die übrigen Texte zeigt `sprachfassungLueckenAnzahl()` einmal je Ansicht den Hinweis. */
const TEXTSATZ_RUECKFALL_SPRACHE = Object.create(null);   // Kennung → Sprache, in der der Rückfall tatsächlich stand
/* HAFTUNG-SPRACHGRENZE F3 (06.10.2026, Einzelwort der Gegenlesung): die Sprachangabe eines Rückfalls steht im Textsatz
   (`strings:rueckfallSprachangabe.text`, Platzhalter {sprache}, Schutzliste), in der aktiven Sprache, sonst in der des Produkts. Trägt
   keine Quelle sie mit {sprache}, bleibt die Angabe trotzdem stehen — sie darf nicht still wegfallen (Probe zur Sprachgrenze, Weg b). */
/* Ein Oberflächen-Text (Kennung im `strings:`-Raum): nur er trägt im Rückfall die Sprachangabe im Text (s. _textsatzRueckfall). */
function _istOberflaechenKennung(kennung) { return typeof kennung === 'string' && kennung.indexOf('strings:') === 0; }
function _textsatzRueckfallSprachangabe(s) {
  const name = textsatzSprachnameEigen(s) || s;
  const K = 'strings:rueckfallSprachangabe.text';
  let vorlage = null;
  try { vorlage = textLesen(K); } catch (_) { vorlage = null; }
  if (typeof vorlage !== 'string' || vorlage.indexOf('{sprache}') < 0) vorlage = _sprachBasis()[K];
  if (typeof vorlage !== 'string' || vorlage.indexOf('{sprache}') < 0) vorlage = '[{sprache}]';
  return vorlage.split('{sprache}').join(name);
}
function _textsatzRueckfall(kennung) {
  let sprache = null;
  try { sprache = textsatzSpracheAktiv(); } catch (e) { return kennung; }
  // Nur wo EIN MODUL dieser Sprache aktiv ist und die Kennung nicht trägt. Ohne jedes Modul der
  // Sprache gilt U2-ADR-363 §1 unverändert: die Kennung (tests/textsatz-geruest-sprachagnostisch.test.js).
  if (!sprache || !_TEXTSATZ_MODUL_REGISTRY || !_TEXTSATZ_MODUL_REGISTRY[sprache]) return kennung;
  if (!_TEXTSATZ_RUECKFALL_REGISTRY) return kennung;
  const rechtsraum = textsatzRechtsraumAktiv();
  const reihe = [sprache];
  for (const s of _SPRACH_RUECKFALL) if (s !== sprache) reihe.push(s);
  for (const s of reihe) {
    const nachSprache = _TEXTSATZ_RUECKFALL_REGISTRY[s];
    if (!nachSprache) continue;
    const satz = (s === sprache && rechtsraum && nachSprache[rechtsraum]) || nachSprache[''];
    if (!satz || typeof satz[kennung] !== 'string') continue;
    if (TEXTSATZ_RUECKFAELLE.indexOf(kennung) < 0) TEXTSATZ_RUECKFAELLE.push(kennung);
    const geschuetzt = _istZusicherungsKennung(kennung);
    let text = _textsatzAufgeloest(satz[kennung], kennung, geschuetzt);
    if (s !== sprache) {
      TEXTSATZ_RUECKFALL_SPRACHE[kennung] = s;
      // Zusicherung (U2-ADR-331) und, seit HAFTUNG-SPRACHGRENZE F3, jede Schutz-Kennung: der Satz trägt die Sprache, in der er steht.
      // Im Text nur bei Oberflächen-Texten (`strings:`, darunter der Haftungshinweis). Dokumentinhalt — Wortlaut (`dok:`) und amtliche
      // Sektionstitel (`pvBmj#`, `vollmachtBmj#`, `kiKorpus#`) — bleibt byte-gleich mit seiner Quelle (U2-ADR-025, Wort der Gegenlesung
      // 07.10.2026); seine Sprache nennt der eigene Hinweis im Dokumentkopf (dokument.uebersetzungOffen, mit der gemessenen Zahl).
      if (geschuetzt || (_istSchutzKennung(kennung) && _istOberflaechenKennung(kennung))) text += ' ' + _textsatzRueckfallSprachangabe(s);
    }
    return text;
  }
  return kennung;
}
/* Befund ALTMODUL-UEBERDECKT-PRODUKT (01.10.2026, U2-ADR-463): `_textLesenOderRueckfall(k, deutscher) Literal` übersprang den Rückfall oben.
   Eine ältere Datei mit eigenem, älterem Sprachmodul zeigte darum jeden seither neuen Text deutsch, obwohl das Produkt ihn in
   derselben Sprache trug. EIN Weg für jede Stelle, die einen Literal als letzten Ausweg hat: erst das aktive Modul, dann der
   Rückfall derselben Sprache (Produkt, Mitschrift, Vor-Depot), dann en, dann de — und erst wenn keine Quelle die Kennung kennt,
   der Literal. Wächter: kein `textLesen(…) ||` im Kern (tests/textsatz-rueckfall-alle-stellen.test.js). */
function _textLesenOderRueckfall(kennung, literal) {
  const t = textLesen(kennung);
  if (t !== null) return t;
  const r = _textsatzRueckfall(kennung);
  return (typeof r === 'string' && r !== kennung) ? r : literal;
}
/* Wie viele Texte der aktiven Sprache kamen (seit dem letzten Textsatz-Lauf) aus einer anderen Sprache — ohne die
   Zusicherungssätze, die tragen ihre Kennzeichnung selbst. Grundlage des Hinweises „Diese Sprachfassung ist unvollständig". */
function sprachfassungLueckenAnzahl() {
  return TEXTSATZ_RUECKFAELLE.filter((k) => TEXTSATZ_RUECKFALL_SPRACHE[k] && !_istZusicherungsKennung(k)).length;
}

/* U2-ADR-387 (Ab-Werk-Rangfolge, 08.09.2026) — DAS AB-WERK-LOGIKMODUL: dasselbe Prinzip wie
   bei textsatz oben (Ab-Werk-Saat < signiertes Vor-Depot-Bündel < Bürgerin), aber ANDERS
   umgesetzt, weil logikModul strukturell anders ist als textsatz: keine Ausschließlichkeit
   (mehrere logikModule bestehen bewusst nebeneinander, kein "eines ist aktiv"), und
   `data.logikModule` als Konzept existiert erst MIT einem Depot — während textsatz schon VOR
   jedem Depot eine Registry braucht.

   EIN PUSH IN `data.logikModule` WÜRDE BEIM NÄCHSTEN SICHERN MITGESCHRIEBEN — geprüft, nicht
   angenommen: `depotSerialisierenV4()` → `_zerfallSchreiben(data, …)` liest `data` zum
   Schreibzeitpunkt VOLLSTÄNDIG, kein Journal/Diff. Das Ab-Werk-Modul gehört zum PRODUKT, nicht
   zur Datei der Bürgerin — sie öffnet dieselbe Datei morgen im privaten Produkt, und dann darf
   das Pro-Modul nicht plötzlich darin stehen. Darum, wörtlich wie `_vorDepotTextsatzModule`: ein
   eigener, von `data` GETRENNTER Script-Global, nur zur Laufzeit zugemischt, nie gesichert.

   `AB_WERK_LOGIK_MODUL_QUELLEN` ist LEER im nativen Gerüst — ein konfektioniertes Produkt (z. B.
   Pro) trägt sein eigenes Logik-Modul ab Werk, indem es DIESE Konstante beim Bauen befüllt
   (Konfektionieren, kein Einlassweg, keine Signatur — Vivodepot baut sein eigenes Produkt,
   dieselbe Unterscheidung wie bei AB_WERK_TEXTSATZ_DE). Zwischen den Markern nur die Nutzlast
   (ein Literal-Array, keine Logik) — s. Marker-Kommentar bei AB_WERK_SPRACHE_PRODUKT, dieselbe
   Auflage (08.09.2026, „Antwort ist (d)"). */
/* AB_WERK_LOGIK_MODUL_QUELLEN:BEGIN */
const AB_WERK_LOGIK_MODUL_QUELLEN = Object.freeze([]);
/* AB_WERK_LOGIK_MODUL_QUELLEN:END */

/* Register-Ausbau (VDM1-Auftrag, 17.09.2026) — wörtlicher Spiegel von AB_WERK_LOGIK_MODUL_QUELLEN
   zwei Absätze oben: dieselbe Listen-Nutzlast, derselbe bestehende Einlassweg (EINLASS_REGISTER,
   Eintrag 'situation'/'wizard', s. situationsModulPruefen/wizardsModulPruefen weiter unten) —
   kein neuer Prüfcode, nur ein neuer Speisepfad davor (s. _situationenUndWizardsAbWerkSeed).
   Leer, solange kein Rezept (tools/lib/vier-produkte.js) eine Fixture hierher zeigt — dieselbe
   Rangfolge-Zeile wie bei Bereich/Logikmodul (U2-ADR-387): die lebendige Ab-Werk-Konstante
   gewinnt immer, die native BUERGERMODUL_BUENDEL-Fassung bleibt der Rückfall, solange keine
   Konstante befüllt ist. */
/* AB_WERK_SITUATIONEN_QUELLEN:BEGIN */
const AB_WERK_SITUATIONEN_QUELLEN = Object.freeze([]);
/* AB_WERK_SITUATIONEN_QUELLEN:END */
/* U2-ADR-435 (19.09.2026, „Angehörigen-Blätter sind Template, kein Gerüst") — Inhalt statt
   Gerüst: die fünf früher hartkodierten Angehörigen-Blätter (bis ANG1 die Konstante `_ANG_SITUATIONEN`) sind KEIN
   Anlass des Depot-Eigentümers (anders als `AB_WERK_SITUATIONEN_QUELLEN` direkt darüber) —
   eine EIGENE, PARALLELE Region, bewusst nicht in `situationsModule`/`SITUATIONEN` gemischt:
   ein Angehörigen-Blatt darf niemals in der Anlass-Auswahl der Eigentümerin auftauchen. Jede
   Vorlage ist bereits auf EINE Sprache/EINEN Rechtsraum festgelegt (`angehoerigenVorlagePruefen`)
   — kein Textsatz-Getter nötig, anders als bei `SITUATIONEN`/Bereichen, die JEDE Sprache
   bedienen müssen. Leer im nativen Gerüst; `produkt-konfektionieren.js` backt hier das
   Rechtsraum-DE-Template ein (`tools/angehoerigen-vorlagen/vivodepot-angehoerigen-de.json`). */
/* AB_WERK_ANGEHOERIGEN_QUELLEN:BEGIN */
const AB_WERK_ANGEHOERIGEN_QUELLEN = Object.freeze([]);
/* AB_WERK_ANGEHOERIGEN_QUELLEN:END */
/* AB_WERK_WIZARD_QUELLEN:BEGIN */
const AB_WERK_WIZARD_QUELLEN = Object.freeze([]);
/* AB_WERK_WIZARD_QUELLEN:END */

/* U2-ADR-398 (08.09.2026) — dieselbe Rangfolge-Zeile wie bei Bereich: die lebendige
   Ab-Werk-Konstante DIESES Produkts gewinnt immer; nur wenn sie leer ist, greift die
   Mitschrift aus `d.abWerkMitschrift.logikModul`. `d` fehlt beim allerersten,
   pre-Depot-Aufruf (s. Kommentar unten) — dann bleibt es bei der leeren Konstante, wie bisher. */
/* Befund MITSCHRIFT-AB-WERK-NACH-POSITION (05.10.2026): die Mitschrift steht in der Datei. Als Ab-Werk-Saat taugt ein Eintrag nur, wenn
   sein INHALT ab Werk ist (_abWerkGleich: Rezept-Fingerabdruck, beim Öffnen auch eine früher ausgelieferte Fassung); alles andere
   wird nicht gesät, sondern in `verworfen` benannt — wie ein fremdes Modul der Datei unter der Selbst-Einlass-Sperre.
   Probe: tests/mitschrift-ab-werk-nach-inhalt.test.js. */
function _mitschriftNachInhalt(liste, verworfen) {
  const raus = [];
  for (const m of (Array.isArray(liste) ? liste : [])) {
    if (_abWerkHerkunft(m)) raus.push(m);
    else if (Array.isArray(verworfen)) verworfen.push({ herkunft: (m && m.herkunft) || null, grund: 'mitschrift-nicht-ab-werk' });
  }
  return raus;
}
function _logikModulAbWerkSeed(d) {
  const ergebnis = [];
  let quelle = AB_WERK_LOGIK_MODUL_QUELLEN;
  if (!quelle.length) {
    try { if (d && Array.isArray(d.abWerkMitschrift && d.abWerkMitschrift.logikModul)) quelle = _mitschriftNachInhalt(d.abWerkMitschrift.logikModul); } catch (_) { /* Mitschrift nicht lesbar, bleibt leer */ }
  }
  /* Befund AUSZUG-HINWEIS-VERLOREN (05.11.2026): die Saat ist das ROHE, gültige Bündel, nicht die geprüfte Form. Jeder Leser
     prüft selbst neu (s. `_modulOderVorlage`); aus der geprüften Form baute die zweite Prüfung den Hinweis leer, weil sie
     nur noch `toolbarHinweisHTML` trägt und HTML aus einem Bündel nie übernommen wird. */
  for (const roh of quelle) {
    const geprueft = logikModulPruefen(roh);
    if (geprueft.gueltig) ergebnis.push(roh);
  }
  return ergebnis;
}
// TDZ-Falle, gemessen (08.09.2026): `logikModulPruefen` liest `LOGIK_MODUL_SCHLUESSEL`, eine
// `const` weiter UNTEN in der Datei — solange AB_WERK_LOGIK_MODUL_QUELLEN nativ leer ist, läuft
// diese Schleife nie und die TDZ bleibt unsichtbar. Ein konfektioniertes Pro-Produkt füllt die
// Konstante VOR diesem Aufruf (Skript-Ausführung von oben nach unten) — dieselbe Deckung wie
// beim Re-Seed unten (_alleModulRegisterAusDepotAnmelden, „dito"): dort ist LOGIK_MODUL_SCHLUESSEL
// längst initialisiert, hier — dem allerersten Aufruf — noch nicht. Fängt hier, holt sich beim
// ERSTEN Depot-Übergang (Re-Seed) korrekt nach, exakt wie beim textsatz-Zwilling oben.
let _abWerkLogikModule = [];
try { _abWerkLogikModule = _logikModulAbWerkSeed(); } catch (e) { /* s. Kommentar — Re-Seed holt nach */ }

/* Liefert ALLE für dieses Depot wirkenden Logik-Module — die eigenen der Bürgerin UND die ab
   Werk mitgebrachten (s. Kopf-Kommentar oben), getrennt gehalten und hier zusammengeführt.
   Kollision (dieselbe `id`): die BÜRGERIN gewinnt IMMER — Stufe 3 der Rangfolge. Hat sie
   dasselbe Modul selbst eingelassen (z. B. eine neuere Fassung), bleibt ihre bestehen, die
   Ab-Werk-Fassung tritt zurück.

   DIES IST DIE EINE LESESTELLE, DIE `d.logikModule` UND DIE AB-WERK-LISTE KENNT — jeder andere
   Verbraucher ruft diese Funktion, statt `d.logikModule` selbst zu prüfen. Vorher standen sieben
   Kopien derselben Prüfung (`Array.isArray(data.logikModule) ? data.logikModule : []`) im Kern —
   sieben Gelegenheiten zum Auseinanderlaufen, jetzt eine. */
function _logikModuleAlle(d) {
  const eigene = (d && Array.isArray(d.logikModule)) ? d.logikModule : [];
  // Selbst-Einlass-Sperre (04.10.2026): ein beim Öffnen gesperrtes, mitgereistes Modul wirkt nicht — die Saat tritt an seine Stelle.
  const wirksam = _depotModuleWirksam(eigene, 'logikModule');
  const eigeneIds = new Set(wirksam.filter((m) => m && m.id).map((m) => m.id));
  const abWerk = _abWerkLogikModule.filter((m) => !eigeneIds.has(m.id));
  return wirksam.concat(abWerk);
}

/* Welche Sprache gilt. HEUTE immer die eingebaute: es gibt keinen Umschalter in der
   Oberfläche, und ihn zu bauen ist ausdrücklich NICHT Gegenstand (U2-ADR-141, offene
   Frage 1 — dieselbe, die `docs/JURISDICTIONS.md` Schicht 2 führt). Gelesen wird
   `data.textsprache`, damit der Weg vollständig prüfbar ist und nicht erst dann
   entsteht, wenn jemand ihn braucht. */
/* U2-ADR-182 Task 3 — (28.08.2026, vor dem Bau geprüft): textsatzSpracheAktiv()
   liest NUR data.textsprache, ein Feld, das im ganzen Kern nirgends gesetzt wird (auch im
   Depot-Fall nicht, U2-ADR-141). Ein registriertes Vor-Depot-Sprachmodul bräuchte also einen
   eigenen Träger für „welche Sprache gilt gerade" — diese Variable ist er, VOR dem eingebauten
   Rückfall geprüft. Deklariert HIER, direkt bei ihrem Leser (nicht erst bei
   vorDepotKonfigurationAnwenden(), das sie setzt, viel weiter unten) — sonst dieselbe temporale
   Totzone, die der Kommentar zu `data` gleich darunter beschreibt: textsatzSpracheAktiv() läuft
   schon beim Depot-Bau, lange bevor die Kern-Datei bei einer später deklarierten Variable ankäme. */
let _vorDepotSpracheAktiv = '';
/* Produktentscheidung (01.09.2026, wörtlich): „Die Datei muss doch die Eigenschaften des
   Moduls erben, mit dem sie erstellt ist." Ein VOR dem Depot angedocktes Textsatz-Modul lebt bis
   hierher nur in dieser Laufzeit-Variable (dieselbe TDZ-Begründung wie bei
   `_vorDepotSpracheAktiv` direkt darüber) — `vorDepotKonfigurationAnwenden()` (weiter unten)
   füllt sie, `_vorDepotModulInsDepotUebernehmen()` (bei `depotAnlegen`/`depotSerialisieren`)
   liest sie. KEIN Sonderfall, KEIN zweiter Mechanismus: derselbe `textsatzModulEinbetten()`,
   den auch ein regulär im offenen Depot angedocktes Modul nimmt (:10000). */
let _vorDepotTextsatzModule = [];

/* U2-ADR-252 Teil 2 (04.09.2026) — vorDepotKonfigurationAnwenden() lieferte ihr geprüftes `ziel`
   schon immer zurück, aber ihr einziger Aufrufer (`booteEingang`, `.then(() => {…})`) nahm den
   Rückgabewert nie entgegen. Acht von zehn Registern liefen durch die volle Zertifikatskette,
   wurden angenommen — und dann verworfen, weil niemand sie hielt (Trockenlauf 04.09.2026).
   Diese Variable behebt das an der Quelle: die
   Funktion merkt sich ihr eigenes Ergebnis selbst, unabhängig davon, was der Aufrufer damit tut —
   derselbe Griff wie bei `_vorDepotTextsatzModule` direkt darüber, nur für das VOLLE `ziel`
   (alle zehn Slots), nicht nur textsatz. */
let _vorDepotZielGecached = null;
// U2-ADR-404 (12.09.2026) — wörtlicher Spiegel von `_vorDepotZielGecached`, für verifizierte
// K9-Vorlagen-Zertifikate (Weg 2) aus der Provisionierung statt der zehn `EINLASS_REGISTER`-
// Slots. Getrennte Variable, weil die Schreibform eine andere ist (`plan`-Objekte, nie ein
// `EINLASS_REGISTER`-Slot) — s. Kopf-Kommentar an `vorDepotKonfigurationAnwenden`.
let _vorDepotVorlagenZertifikatePlan = [];
let _vorDepotVorlagenVerworfen = [];   // v929: eingebackene Vorlagen, die nicht eingelassen wurden, je mit Grund
// U2-ADR-404-Nachtrag (12.09.2026) — ein Ergebnis-Eintrag je angewendetem Plan, geschrieben von
// `_vorDepotModulInsDepotUebernehmen`. `vollstaendigGescheitert: true` markiert ein signiertes
// Zertifikat, das keine einzige seiner Felder setzen konnte (z. B. Zielbereich existiert im
// Produkt nicht) — sichtbar statt still, s. Kopf-Kommentar dort.
let _vorDepotVorlagenZertifikateBerichte = [];

/* Every text lookup asks for the active language, thousands of times while a file opens. Comparing the content of the language copy
   reads the whole module; its result is therefore kept until the running call has ended, for this object only. The next call measures
   again, so a changed copy never keeps an old result. Marks set while opening (_abWerkHerkunft) are asked every time. */
var _languageCopyMeasured = null;
function _languageCopyFromFactory(copy) {
  if ((_ABWERK_BELEGT && _ABWERK_BELEGT.has(copy)) || (_ABWERK_FRUEHER && _ABWERK_FRUEHER.has(copy))) return true;
  if (!_languageCopyMeasured || _languageCopyMeasured.copy !== copy) {
    _languageCopyMeasured = { copy, same: _abWerkGleich(copy) };
    Promise.resolve().then(() => { _languageCopyMeasured = null; });
  }
  return _languageCopyMeasured.same;
}
function textsatzSpracheAktiv() {
  // try/catch statt `typeof data !== 'undefined'`: `data` ist ein `let` WEITER UNTEN in der
  // Datei, und der erste Aufruf steht im Sektoren-Bau darüber — in der temporalen Totzone
  // wirft schon der `typeof`-Test (das ist der Unterschied zu `var`). Gemessen beim Bau,
  // nicht vermutet: ohne diesen Fang lädt der Kern nicht.
  let s = '';
  try { s = (data && typeof data.textsprache === 'string') ? data.textsprache.trim() : ''; } catch (_) { s = ''; }
  /* Selbst-Einlass-Sperre (04.10.2026): nennt die Datei eine Sprache, deren Modul beim Öffnen gesperrt wurde, und trägt
     sie nichts anderes für diese Sprache (kein ungesperrtes Modul, keine ab Werk erkannte Mitschrift, nicht die Sprache des
     Produkts), gilt die Sprache, als nenne die Datei keine (der Wert in der Datei bleibt unverändert). Ein Ab-Werk-Fach
     derselben Sprache zählt dafür nicht: es kann ein Ausschnitt sein (die Willkommenstexte), und die Oberfläche stünde
     dann unter fremder Sprachkennung in der Rückfallsprache. */
  if (s) {
    try {
      const tm = Array.isArray(data.textsatzModule) ? data.textsatzModule : [];
      const ms = data.abWerkMitschrift && data.abWerkMitschrift.sprache;
      if (tm.some((m) => m && m.sprache === s && _depotModulNichtGewaehlt('textsatzModule', m))
        && !tm.some((m) => m && m.sprache === s && !_depotModulNichtGewaehlt('textsatzModule', m))
        && !(AB_WERK_SPRACHE_PRODUKT && AB_WERK_SPRACHE_PRODUKT.sprache === s)
        && !(ms && ms.sprache === s && _languageCopyFromFactory(ms))) s = '';
    } catch (_) { /* früher Aufruf vor dem Depot: nichts zu prüfen */ }
  }
  // U2-ADR-182 Task 3 / U2-ADR-387 (Drei-Stufen-Ab-Werk-Rangfolge): ein offenes Depot mit
  // eigener Sprache gewinnt IMMER (falls es je gesetzt wird, U2-ADR-141 ist noch offen) — erst
  // danach die signierte Vor-Depot-Sprache (Willkommensschirm vor dem ersten Depot), erst danach
  // die ab Werk eingebackene Produktsprache (leer im nativen Gerüst), erst danach der eingebaute
  // Rückfall.
  return s || _vorDepotSpracheAktiv || (AB_WERK_SPRACHE_PRODUKT && AB_WERK_SPRACHE_PRODUKT.sprache) || TEXTSATZ_SPRACHE_EINGEBAUT;
}

/* SPRACHE UMSCHALTEN (Entscheidung 20.09.2026: „wenn alles mitreist, muss auch die dt. sprache mitreisen, und
   sie müsste dann beim öffnen evtl. umschalten können"). Ein Depot trägt seine Sprache (`data.textsprache`),
   und die Bürgerin wählt unter den Sprachen, die in der Registry ein VOLLES Fach haben — die Registry kennt
   die Ab-Werk-Fächer und das, was die Datei mitbringt (Mitschrift, eingelassene Module). VOLL heißt: das Fach
   trägt mindestens neun Zehntel der Kennungen des größten Fachs — die kleine Teilmenge vor dem Depot ist
   kein Angebot. Keine Wörter im Gerüst: die Namen der Sprachen kommen aus Intl.DisplayNames, je in der
   eigenen Sprache. */
/* Gezählt werden nur Kennungen, die jedes geprüfte Modul liefern darf. Geschützte Kennungen (Schutzliste) und Zusicherungen
   kommen nur aus einem Ab-Werk- oder intern belegten Modul; ein Fach ohne sie ist deshalb nicht weniger voll. Die Schwelle hängt so
   nicht an der Zahl geschützter Texte. Welche Texte ein Modul liefern darf, entscheidet weiter allein textsatzModulPruefen.
   Probe: [Volle Sprachen·Schutz] mit Rot-Beweis. */
function _textsatzZaehltFuerVoll(kennung) {
  return !_istSchutzKennung(kennung) && !_istZusicherungsKennung(kennung);
}
function textsatzVolleSprachen() {
  const reg = _TEXTSATZ_MODUL_REGISTRY;
  if (!reg) return [];
  const groesse = (sprache) => {
    const fach = reg[sprache];
    if (!fach) return 0;
    let n = 0;
    for (const rechtsraum of Object.keys(fach)) n = Math.max(n, Object.keys(fach[rechtsraum] || {}).filter(_textsatzZaehltFuerVoll).length);
    return n;
  };
  const sprachen = Object.keys(reg);
  const meiste = sprachen.reduce((m, sprache) => Math.max(m, groesse(sprache)), 0);
  return sprachen.filter((sprache) => meiste > 0 && groesse(sprache) * 10 >= meiste * 9).sort();
}
function textsatzSprachnameEigen(sprache) {
  try {
    const name = new Intl.DisplayNames([sprache], { type: 'language' }).of(sprache);
    return name ? name.charAt(0).toLocaleUpperCase(sprache) + name.slice(1) : sprache;
  } catch (e) { return sprache; }
}
/* Anführungszeichen je Sprache (29.10.2026): deutsch „…“, französisch « … » mit schmalem geschütztem Leerzeichen innen, sonst “…”.
   Probe: tests/vor-depot-sprachwahl-module.test.js. */
/* Einzahl oder Mehrzahl nach der Zahl (04.11.2026): genau 1 nimmt die Einzahl, 0 und alles andere die Mehrzahl. More forms come from the text itself
   and the plural rule of the language (outputs/text-for-number.js); `sprache` names the language of a document that differs from the page.
   Proben: tests/einzahl-mehrzahl-nach-zahl.test.js, tests/text-for-number.test.js. */
/* SOURCE-FILE:BEGIN outputs/text-for-number.js — filled by the build. */
const TEXT_FOR_NUMBER = null;
/* SOURCE-FILE:END */
const _pluralRules = Object.create(null);
function pluralCategory(language) { return (n) => (_pluralRules[language] = _pluralRules[language] || new Intl.PluralRules(language)).select(n); }
/* An enumeration that a person reads: the language module says how two entries are joined („{a}, {b}“, in Arabic with U+060C). `parts` of listedHTML are
   markup already; the words of the module are masked. */
/* A rule that has lost {a} or {b} would drop entries without a word; then the built-in one counts. Probe: [Regel·Unvollständig]. */
function _joinRule(sentence, builtIn = '{a} · {b}') { const s = String(sentence || ''); return s.includes('{a}') && s.includes('{b}') ? s : builtIn; }
const _LABEL_RULE = '{a}: {b}';
function _listedBy(sentence, entries) {
  const rule = _joinRule(sentence);
  return entries.map((x) => (x == null ? '' : String(x))).reduce((a, b, i) => (i ? rule.replace(/\{([ab])\}/g, (_, k) => (k === 'a' ? a : b)) : b), '');
}
function listed(entries) { return _listedBy(STRINGS.aufzaehlungWeiter, entries); }
// In a document of the legal area the wording, and so this sign too, belongs to the document (module vorsorge-texte), whatever the surface shows.
function listedInDocument(entries) { return _listedBy((_VORSORGE_TEXTE.personalien || {}).aufzaehlung, entries); }
function listedHTML(parts) { return _listedBy(escapeHTML(_joinRule(STRINGS.aufzaehlungWeiter)), parts); }
/* Entries that contain the sign of the enumeration themselves („Anna, Tochter; Ben, Sohn“). */
function listedGroups(entries) { return _listedBy(STRINGS.aufzaehlungGruppen, entries); }
function listedGroupsInDocument(entries) { return _listedBy((_VORSORGE_TEXTE.personalien || {}).gruppen, entries); }
// The joining of groups that belongs to a joining of entries: a file and a document keep their own sign.
function _groupsLike(join) { return join === listedAsData ? listedGroupsAsData : join === listedInDocument ? listedGroupsInDocument : listedGroups; }
// A text of several groups taken apart again for the drawing, by the sign of the language and by the one of a file.
function _groupsApart(text) { return String(text == null ? '' : text).split(listedGroups(['', ''])).flatMap((t) => t.split(listedGroupsAsData(['', '']))); }
/* A text that is read stands as a sentence with the full stop of the language (Chinese U+3002). */
function sentenceEnd(text) { return satzMit(STRINGS.satzSchluss || '{a}', { a: text }); }
/* What something is called and what stands there („Beruf: Lehrerin“): the language module has the sign and the space before it (French „ :“, Chinese U+FF1A).
   labelAlone is the same without a content, for a label above its text; labelledHTML takes markup that is masked already. */
function labelled(label, content) { return _listedBy(_joinRule(STRINGS.beschriftungAngabe, _LABEL_RULE), [label, content]); }
function labelledHTML(label, content) { return _listedBy(escapeHTML(_joinRule(STRINGS.beschriftungAngabe, _LABEL_RULE)), [label, content]); }
// A label with what tells it from another one with the same name („Beginn (Gesundheit)“); without a rule both still stand there.
function labelledAddition(label, addition) { return _listedBy(STRINGS.beschriftungZusatz, [label, addition]); }
function labelAlone(label) { return labelled(label, '').trim(); }
function labelledAsData(label, content) { return [label, content].join(formatAngaben('value-list').labelSeparator); }
function labelledInDocument(label, content) { return _listedBy(_joinRule((_VORSORGE_TEXTE.personalien || {}).beschriftung, _LABEL_RULE), [label, content]); }
/* Lines that a person reads; the signs between their parts come from the language module: details beside each other („·“), a line with its explanation („—“),
   and the beginning and end of a period („–“). */
function besideEachOther(entries) { return _listedBy(STRINGS.zeileNebeneinander, entries); }
function withExplanation(...parts) { return _listedBy(STRINGS.zeileGedankenstrich, parts); }
function periodOfDays(days) { return _listedBy(STRINGS.zeitraumVonBis, days); }
/* Several values in ONE field of a file or of the depot: the sign belongs to the data and is the same in every language, because a reader takes such a
   text apart again. It stands in the module format-angaben (`value-list`). */
function listedAsData(entries) { return entries.join(formatAngaben('value-list').separator); }
function listedGroupsAsData(entries) { return entries.join(formatAngaben('value-list').groupSeparator); }
function nachZahl(n, einzahl, mehrzahl, sprache) {
  return TEXT_FOR_NUMBER ? TEXT_FOR_NUMBER.choose(n, einzahl, mehrzahl, pluralCategory(sprache || textsatzRegeln().sprachkennung)) : mehrzahl;
}
/* A sentence of the language module with its details: the module says where each one stands. The values go in once and are not read as templates.
   A module from before 24.12.2026 has no placeholder in these sentences; the detail then follows the text, as it did, and is never lost. */
function satzMit(vorlage, angaben) {
  const offen = new Set(Object.keys(angaben));
  const text = String(vorlage).replace(/\{(\w+)\}/g, (ganz, name) => {
    if (!Object.prototype.hasOwnProperty.call(angaben, name)) return ganz;
    offen.delete(name);
    return String(angaben[name]);
  });
  return Array.from(offen).reduce((bisher, name) => `${bisher} ${angaben[name]}`, text);
}
// One rule per language for every enumeration in a sentence, and one for finished texts that follow each other.
function aufzaehlung(namen) {
  return namen.length ? namen.reduce((a, b, i) => _listedBy(i === namen.length - 1 ? STRINGS.aufzaehlungLetzte : STRINGS.aufzaehlungWeiter, [a, b])) : '';
}
function textFolge(...texte) {
  const da = texte.filter(Boolean);
  return da.length ? _listedBy(STRINGS.textFolge, da) : '';
}
function textFolgeHTML(a, b) { return _listedBy(escapeHTML(_joinRule(STRINGS.textFolge)), [a, b]); }   // two pieces of markup
function anfuehrungszeichen(sprache) {
  const s = sprachCodeNormalisieren(sprache).split('-')[0];
  // Zuerst die Regel des Sprachmoduls (12.11.2026): ein Modul nennt sein Paar, z. B. Griechisch „«…»“. Der Sprachrahmen
  // (Inhalts-Modul) ist der Rückfall für Module ohne diese Regel. Probe: [EL·Kern].
  const fach = _TEXTSATZ_MODUL_REGISTRY && _eigenerWert(_TEXTSATZ_MODUL_REGISTRY, s);
  const rechtsraum = fach ? textsatzRechtsraumAktiv() : '';
  const modul = fach && ((rechtsraum && fach[rechtsraum]) || fach['']);
  const regel = modul && modul._regeln && modul._regeln.anfuehrungszeichen;
  const rahmen = _SPRACH_RAHMEN.anfuehrungszeichen || {};
  const paar = (typeof regel === 'string' && regel.indexOf('…') > 0) ? regel : _eigenerWert(rahmen, s) || _eigenerWert(rahmen, 'default');   // default: every other language
  if (typeof paar === 'string' && paar.indexOf('…') > 0) return paar.split('…').slice(0, 2);
  return ['"', '"'];
}
/* A value quoted inside a line of a list or a note. The module may name an own pair for this place (`quotedInLine`, per language). */
function inQuotes(text) {
  const language = textsatzSpracheAktiv() || _sprachBasisSprache(), own = _eigenerWert(_SPRACH_RAHMEN.quotedInLine || {}, language.split('-')[0]);
  const [open, close] = typeof own === 'string' && own.indexOf('…') > 0 ? own.split('…') : anfuehrungszeichen(language);
  return open + text + close;
}
