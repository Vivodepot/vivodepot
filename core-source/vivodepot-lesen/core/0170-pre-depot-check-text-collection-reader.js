/* `buendel` (optional) ist das Nadelöhr der Proben, wie im Kern; ohne Angabe gilt das eingebackene Bündel. */
async function vorDepotTextsatzPruefenLesen(buendel, opts) {
  const raus = Object.create(null);
  const liste = Array.isArray(buendel) ? buendel : _vorDepotBuendelLesen();
  let summen = null;
  for (const roh of liste) {
    try {
      const tv = await _vorDepotBuendelKettePruefen(roh, opts);
      if (!tv.gueltig || tv.nutzlast.modulTyp !== 'textsatz') continue;
      if (!summen) summen = await _originaleSummenLesen();
      if (_pruefstufeFuerModul(tv.certRes, tv.nutzlast, summen).stufe !== 'intern') continue;
      const sprache = tv.nutzlast.sprache;
      if (sprache === _textsatzRueckfallspracheLesen() || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(String(sprache))) continue;   // ab Werk eigene Fassung
      const g = textsatzModulPruefen(tv.nutzlast);
      if (!g.gueltig) continue;
      raus[sprache] = { texte: g.texte, regeln: g.regeln };
    } catch (e) { /* ein einzelnes kaputtes Bündel darf die übrigen nie verhindern */ }
  }
  _VOR_DEPOT_TEXTSATZ_LESEN = raus;
  return Object.keys(raus).sort();
}
/* DAS AUSGABE-MODUL (U2-ADR-535): welche Wege die Lese-App für eine geöffnete Datei anbietet, sagt ein Format-Modul aus dem
   Vor-Depot-Bündel (`modulTyp: format`, `richtung: export`, `schreiber: lese-ausgabe@1`, `wege`). Dieselbe Kette wie die Sprachmodule,
   Prüfstufe intern. Ohne gültiges Modul: kein Weg. Die Lese-App kennt nur, was sie schreiben kann; welche davon gelten, steht im Modul. */
const LESE_AUSGABE_SCHREIBER = 'lese-ausgabe@1';
// Welche Wege die Lese-App schreiben kann, sagen ihre Ausgabe-Funktionen selbst (`_leseAusgaben`), keine zweite Liste.
function _leseAusgabeWegeKoennen() { return Object.keys(_leseAusgaben()); }
let _LESE_AUSGABE_WEGE = [];
function leseAusgabeModulPruefen(m) {
  if (!m || typeof m !== 'object' || m.modulTyp !== 'format' || m.richtung !== 'export' || m.schreiber !== LESE_AUSGABE_SCHREIBER) return null;
  if (!Array.isArray(m.wege) || !m.wege.length || m.wege.some((w) => _leseAusgabeWegeKoennen().indexOf(w) < 0)) return null;
  return _leseAusgabeWegeKoennen().filter((w) => m.wege.indexOf(w) >= 0);
}
async function vorDepotAusgabePruefenLesen(buendel, opts) {
  const liste = Array.isArray(buendel) ? buendel : _vorDepotBuendelLesen();
  const gefunden = [];
  let summen = null;
  for (const roh of liste) {
    try {
      const tv = await _vorDepotBuendelKettePruefen(roh, opts);
      if (!tv.gueltig) continue;
      const wege = leseAusgabeModulPruefen(tv.nutzlast);
      if (!wege) continue;
      if (!summen) summen = await _originaleSummenLesen();
      if (_pruefstufeFuerModul(tv.certRes, tv.nutzlast, summen).stufe !== 'intern') continue;
      gefunden.push(...wege);
    } catch (e) { /* ein einzelnes kaputtes Bündel darf die übrigen nie verhindern */ }
  }
  _LESE_AUSGABE_WEGE = _leseAusgabeWegeKoennen().filter((w) => gefunden.indexOf(w) >= 0);
  return _LESE_AUSGABE_WEGE.slice();
}
function leseAusgabeWege() { return _LESE_AUSGABE_WEGE.slice(); }
/* Der Satz vor dem Entschlüsseln: nur ohne offene Datei, nur für die gewählte Sprache. Erst ein geprüftes Vor-Depot-Bündel, sonst
   der Ab-Werk-Satz der Lese-App (Platz AB_WERK_TEXTSATZ_LESE_APP): seine Texte unter den
   Kennungen, unter denen textLesen fragt, und seine Regeln (sprachkennung, z. B. en-GB) aus dem Modul (04.12.2026). Die Basissprache
   trägt hier wie vorher keinen Satz: sie gilt über STRINGS und TEXTSATZ_REGELN_EINGEBAUT, Byte für Byte wie bis v1094. */
const _LESE_SATZ_EINGEBAUT_CACHE = Object.create(null);
function _leseSatzEingebaut(sprache) {
  const abWerk = _abWerkTextsaetzeLesen();
  if (!sprache || sprache === abWerk.basis || !abWerk.saetze[sprache]) return null;
  if (_LESE_SATZ_EINGEBAUT_CACHE[sprache] && _LESE_SATZ_EINGEBAUT_CACHE[sprache].stand !== abWerk) delete _LESE_SATZ_EINGEBAUT_CACHE[sprache];
  if (!_LESE_SATZ_EINGEBAUT_CACHE[sprache]) {
    const quelle = abWerk.saetze[sprache];
    const texte = Object.create(null);
    for (const [k, w] of Object.entries(quelle.texte || {})) if (typeof w === 'string') texte['strings:' + k + '.text'] = w;
    _LESE_SATZ_EINGEBAUT_CACHE[sprache] = { stand: abWerk, satz: Object.freeze({ texte: Object.freeze(texte), regeln: _textsatzRegelnPruefen(quelle.regeln, []) }) };
  }
  return _LESE_SATZ_EINGEBAUT_CACHE[sprache].satz;
}
function _vorDepotSatzLesen(sprache) {
  let offen = false;
  try { offen = !!data; } catch (_) { offen = false; }
  if (offen || !sprache) return null;
  if (Object.prototype.hasOwnProperty.call(_VOR_DEPOT_TEXTSATZ_LESEN, sprache)) return _VOR_DEPOT_TEXTSATZ_LESEN[sprache];
  return _leseSatzEingebaut(sprache);
}
function _vorSprachenAngebot() {
  const weitere = _abWerkTextsaetzeLesen().sprachen.concat(Object.keys(_VOR_DEPOT_TEXTSATZ_LESEN)).filter((k) => k !== _textsatzSpracheEingebaut());
  return [_textsatzSpracheEingebaut()].concat([...new Set(weitere)].sort());
}
function _vorSprachName(k) {
  try {
    const name = new Intl.DisplayNames([k], { type: 'language' }).of(k);
    return name ? name.charAt(0).toLocaleUpperCase(k) + name.slice(1) : k;
  } catch (e) { return k; }
}
function sprachUmschalterHTML() {
  const aktiv = vorSpracheAktiv();
  // Die gewählte Sprache trägt den Hauptknopf, die andere den Nebenknopf — dieselbe Regel wie auf den Teilen-Seiten (Formatvorlagen).
  const knopf = (k, name) => '<button type="button" class="btn ' + (aktiv === k ? 'vd-knopf--haupt' : 'btn-sek vd-knopf--neben') + '" id="sprache-' + escapeHTML(k) + '" lang="' + escapeHTML(k) + '" aria-pressed="' + (aktiv === k ? 'true' : 'false') + '">' + escapeHTML(name) + '</button>';
  return '<div class="sprach-umschalter" role="group" aria-label="' + escapeHTML(STRINGS.spracheUmschalter) + '">' + _vorSprachenAngebot().map((k) => knopf(k, _vorSprachName(k))).join('') + '</div>';
}
/* Das lang-Attribut der Seite ist die Sprachkennung der aktiven Textsatz-Sprache aus den Regeln ihres Moduls (`sprachkennung`,
   z. B. en-GB): ohne Depot die Wahl am Umschalter (textsatzSpracheAktiv fällt dorthin zurück), mit Depot dessen Sprache. Eine Quelle
   für jede Ansicht und fürs Laden des Depots: textsatzSprachkennungAnwenden. */
function spracheAttributSetzen() {
  try {
    const sprache = textsatzSpracheAktiv() || _textsatzSpracheEingebaut();
    const kennung = textsatzRegeln().sprachkennung;
    // Wie vorDepotSprachkennung im Kern: trägt die aktive Sprache keine eigenen Regeln (ein Modul ohne `sprachkennung`), gilt ihr
    // Kürzel und nicht die Kennung des Gerüsts. Vor dem Entschlüsseln trägt der eingebaute Satz seine Regeln (_vorDepotSatzLesen).
    document.documentElement.setAttribute('lang', (sprache !== _textsatzSpracheEingebaut() && kennung === TEXTSATZ_REGELN_EINGEBAUT.sprachkennung) ? sprache : kennung);
    textsatzSchreibrichtungAnwenden();   // the direction belongs to the same language
  } catch (_) { /* Sandkasten ohne Dokument */ }
}
/* Der Name eines Bereichs in der aktiven Sprache, für Seitenleiste und Seitenkopf aus derselben Stelle: erst der Textsatz, sonst die
   Beschriftung der Bereichsdefinition. */
function bereichNameLesen(s) {
  return (s && _textLesenBekannt(s.id + '.label')) || (s && s.label) || '';
}
/* neuZeichnen: die Ansicht, auf der der Umschalter steht, mit denselben Argumenten. */
function sprachUmschalterVerdrahten(neuZeichnen) {
  spracheAttributSetzen();
  for (const k of _vorSprachenAngebot()) {
    const b = el('sprache-' + k);
    if (b) b.addEventListener('click', () => { _vorSprache = k; neuZeichnen(); });
  }
}

/* A479 — die geltenden Regeln: der eingebaute Satz, darüber die des aktiven Moduls.
   Wörtlicher Spiegel von `textsatzRegeln()` im Kern (dort zusätzlich über den Rechtsraum
   verschachtelt seit Glied 4 — die Lese-App kennt diese zweite Achse im Textsatz-Schlüssel
   noch nicht, s. Kommentar am Registry-Aufbau oben; das ist ein anderer, eigener Befund). */
function textsatzRegeln(spracheFest) {
  const raus = Object.assign({}, TEXTSATZ_REGELN_EINGEBAUT);
  // `spracheFest`: die Regeln einer bestimmten Sprache statt der aktiven, wie im Kern (Zwilling, gleiche Stelligkeit).
  const sprache = spracheFest || textsatzSpracheAktiv();
  const vorDepot = _vorDepotSatzLesen(sprache);
  const modulRegeln = sprache && (_TEXTSATZ_MODUL_REGELN[sprache] || (vorDepot && vorDepot.regeln));
  if (modulRegeln) Object.assign(raus, modulRegeln);
  return raus;
}
/* Die Wirkungen, die nicht über einen Text laufen — wörtlicher Spiegel der zwei Funktionen im
   Kern (`textsatzSchreibrichtungAnwenden`/`textsatzSprachkennungAnwenden`). Datumsformat und
   Trenner wirken über die Formatstelle darunter (seit 05.10.2026); die Währung bleibt ungelesen
   (Nachfolge-ADR zu U2-ADR-337, Währung aus dem Rechtsraum-Template). */
function textsatzSchreibrichtungAnwenden(dok) {
  const d = dok || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.documentElement) return null;
  const richtung = textsatzRegeln().schreibrichtung;
  d.documentElement.setAttribute('dir', richtung);
  return richtung;
}
function textsatzSprachkennungAnwenden(dok) {
  const d = dok || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.documentElement) return null;
  const kennung = textsatzRegeln().sprachkennung;
  d.documentElement.setAttribute('lang', kennung);
  return kennung;
}
/* DIE FORMATSTELLE — wörtlicher Spiegel des Kerns (vivodepot.html, „DIE FORMATSTELLE", 05.10.2026).
   Jede Anzeige eines Datums oder einer Zahl läuft hier durch; Maschinenformate (ISO) bauen ihr ISO
   selbst (Probe der angewendeten Sprachregeln, Punkt 4).
   Ohne `Intl`, ohne deutschen Rückfall. */
const _DATUMSFORMAT_NEUTRAL = 'yyyy-MM-dd, HH:mm';
function _kalenderTag(iso) {
  const s = String(iso == null ? '' : iso);
  const nurTag = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (nurTag) return { j: nurTag[1], m: nurTag[2], t: nurTag[3] };
  if (!/^\d{4}-\d{2}-\d{2}[T ]/.test(s)) return null;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return _kalenderTagAusDate(d);
}
function _kalenderTagAusDate(d) {
  const zwei = (n) => String(n).padStart(2, '0');
  return { j: String(d.getFullYear()), m: zwei(d.getMonth() + 1), t: zwei(d.getDate()) };
}
function _datumsregel(regeln) {
  const eigen = _datumsmusterLesen(regeln && regeln.datumsformat), neutral = _datumsmusterLesen(_DATUMSFORMAT_NEUTRAL);
  return !eigen || eigen.zeit ? eigen || neutral : Object.assign({}, neutral, { datum: eigen.datum });
}
function _datumNachRegel(tag, regeln, kurz) {
  return _datumsmusterSetzen(_datumsregel(regeln).datum, tag, kurz);
}
// Stunde und Minute nach derselben Regel. Die Wörter zur Tageshälfte sind Text; fehlt eines, steht die Uhrzeit mit 24 Stunden, nie zweideutig.
function _uhrzeitNachRegel(d, regeln) {
  const stunde = d.getHours(), zwei = (n) => String(n).padStart(2, '0');
  let teile = _datumsregel(regeln || textsatzRegeln()).zeit, haelfte = '';
  if (teile.some((t) => t.feld === 'a')) {
    try { haelfte = (stunde < 12 ? STRINGS.uhrzeitVormittag : STRINGS.uhrzeitNachmittag) || ''; } catch (_) { haelfte = ''; }
    if (!haelfte) teile = _datumsregel(null).zeit;
  }
  const zahl = { H: stunde, h: stunde % 12 || 12, m: d.getMinutes() };
  return teile.map((t) => (t.text !== undefined ? t.text : t.feld === 'a' ? haelfte : t.kurz ? String(zahl[t.feld]) : zwei(zahl[t.feld]))).join('');
}
// Ein gesetztes Datum und die Uhrzeit dazu, in Folge und Fuge der Regel.
function _datumMitUhrzeit(datum, d, opt) {
  const regel = _datumsregel((opt && opt.regeln) || textsatzRegeln()), zeit = uhrzeitAnzeigen(d, opt);
  return regel.zeitVorn ? zeit + regel.fuge + datum : datum + regel.fuge + zeit;
}
function datumAnzeigen(iso, opt) {
  const tag = _kalenderTag(iso);
  if (!tag) return null;
  return _datumNachRegel(tag, (opt && opt.regeln) || textsatzRegeln(), !!(opt && opt.kurz));
}
function uhrzeitAnzeigen(d, opt) {
  if (!d || typeof d.getTime !== 'function' || isNaN(d.getTime())) return null;
  const zeit = _uhrzeitNachRegel(d, opt && opt.regeln);
  let muster = null;
  try { muster = STRINGS.uhrzeitAnzeige; } catch (_) { muster = null; }
  return (typeof muster === 'string' && muster.indexOf('{zeit}') >= 0) ? muster.replace('{zeit}', zeit) : zeit;
}
/* The text that fits a number, as in the main file: outputs/text-for-number.js. */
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
function listedHTML(parts) { return _listedBy(escapeHTML(_joinRule(STRINGS.aufzaehlungWeiter)), parts); }
/* Entries that contain the sign of the enumeration themselves („Anna, Tochter; Ben, Sohn“). */
function listedGroups(entries) { return _listedBy(STRINGS.aufzaehlungGruppen, entries); }
function sentenceEnd(text) { return satzMit(STRINGS.satzSchluss || '{a}', { a: text }); }
/* What something is called and what stands there („Beruf: Lehrerin“): the language module has the sign and the space before it (French „ :“, Chinese U+FF1A).
   labelAlone is the same without a content, for a label above its text; labelledHTML takes markup that is masked already. */
function labelled(label, content) { return _listedBy(_joinRule(STRINGS.beschriftungAngabe, _LABEL_RULE), [label, content]); }
function labelledHTML(label, content) { return _listedBy(escapeHTML(_joinRule(STRINGS.beschriftungAngabe, _LABEL_RULE)), [label, content]); }
function labelAlone(label) { return labelled(label, '').trim(); }
// The rows of a document (region LOGIK-ZEILEN-HELFER, taken from the core) follow the sentences of a document there; the reader has the ones of its language.
function labelledInDocument(label, content) { return labelled(label, content); }
function listedGroupsInDocument(entries) { return listedGroups(entries); }
function nachZahl(n, einzahl, mehrzahl, sprache) {
  return TEXT_FOR_NUMBER ? TEXT_FOR_NUMBER.choose(n, einzahl, mehrzahl, pluralCategory(sprache || textsatzRegeln().sprachkennung)) : mehrzahl;
}
// Digits in the groups of the language of the rules (outputs/text-for-number.js); rules without a language count as the built-in one. Without the file no groups.
function _integerParts(languages, count) {
  return new Intl.NumberFormat(languages, { useGrouping: 'always' }).formatToParts(BigInt(10) ** BigInt(count - 1)).filter((part) => part.type === 'integer');
}
function _digitGroups(digits, rules) {
  return TEXT_FOR_NUMBER ? TEXT_FOR_NUMBER.groups(digits, [rules && rules.sprachkennung, _textsatzSpracheEingebaut()].filter(Boolean), _integerParts) : [digits];
}
function zahlAnzeigen(n, opt) {
  const regeln = (opt && opt.regeln) || textsatzRegeln();
  const stellen = (opt && Number.isInteger(opt.stellen) && opt.stellen >= 0) ? opt.stellen : null;
  let s;
  if (typeof n === 'number') {
    if (!Number.isFinite(n)) return null;
    s = (stellen != null) ? n.toFixed(stellen) : String(n);
  } else {
    s = String(n == null ? '' : n).trim();
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    if (stellen != null) s = Number(s).toFixed(stellen);
  }
  if (/e/i.test(s)) return s;
  const minus = s.charAt(0) === '-' ? '-' : '';
  const [ganz, bruch] = s.replace(/^-/, '').split('.');
  const tausender = (regeln && typeof regeln.tausendertrenner === 'string') ? regeln.tausendertrenner : '';
  const dezimal = (regeln && typeof regeln.dezimaltrenner === 'string' && regeln.dezimaltrenner) ? regeln.dezimaltrenner : '.';
  const gruppiert = tausender && tausender !== dezimal ? _digitGroups(ganz, regeln).join(tausender) : ganz;
  return minus + gruppiert + (bruch != null ? dezimal + bruch : '');
}

/* Die EINE Leseregel: der angedockte Satz zuerst, sonst null. Der eingebaute Wert kommt aus
   der Tabelle selbst — hier wird er NICHT verdoppelt. */
function textLesen(kennung) {
  const sprache = textsatzSpracheAktiv();
  const vorDepot = _vorDepotSatzLesen(sprache);
  const satz = _TEXTSATZ_MODUL_REGISTRY[sprache] || (vorDepot && vorDepot.texte);
  if (satz && typeof satz[kennung] === 'string') return _markePlatzhalterAufloesen(satz[kennung]);
  return null;
}

/* Nur Kennungen anfragen, die diese App als eigene führt: eine, die sie beim Einlassen verwerfen würde (etwa die
   drei Felder aus alten Dateien, die der Kern nicht mehr kennt), kann kein Sprachmodul liefern — sie bleibt beim Katalog-Text. */
function _textLesenBekannt(kennung) {
  return _textsatzKennungBekannt(kennung) ? textLesen(kennung) : null;
}

/* Das Ziel des Proxys ist leer: kein Text im Kern. Gelesen wird aus der Registry, dann aus den Ab-Werk-Sätzen. */
const STRINGS = new Proxy({}, {
  set(ziel, schluessel) {
    throw Object.assign(new TypeError('strings-unveraenderlich:' + String(schluessel)), { code: 'strings-unveraenderlich' });
  },
  defineProperty(ziel, schluessel) {
    throw Object.assign(new TypeError('strings-unveraenderlich:' + String(schluessel)), { code: 'strings-unveraenderlich' });
  },
  deleteProperty(ziel, schluessel) {
    throw Object.assign(new TypeError('strings-unveraenderlich:' + String(schluessel)), { code: 'strings-unveraenderlich' });
  },
  /* Aufzählen und `in` zeigen den Kennungsraum (LESE_TEXT_SCHLUESSEL), wie vorher die Schlüssel der Tabelle; der Wert ist der gelesene. */
  ownKeys() { return LESE_TEXT_SCHLUESSEL.slice(); },
  has(ziel, schluessel) { return _LESE_TEXT_SCHLUESSEL_MENGE.has(schluessel) || schluessel in ziel; },
  getOwnPropertyDescriptor(ziel, schluessel) {
    if (typeof schluessel !== 'string' || !_LESE_TEXT_SCHLUESSEL_MENGE.has(schluessel)) return undefined;
    return { value: STRINGS[schluessel], writable: false, enumerable: true, configurable: true };
  },
  get(ziel, schluessel) {
    if (typeof schluessel === 'string') {
      try {
        const kennung = 'strings:' + schluessel + '.text';
        const aus = textLesen(kennung);
        if (aus !== null) return _textsatzZusicherungMitHerkunft(kennung, aus);
        const sprache = textsatzSpracheAktiv();
        const basis = _textsatzSpracheEingebaut();
        const original = _abWerkTextLesen(basis, schluessel);
        const basisText = original !== null ? original : (_LESE_TEXT_SCHLUESSEL_MENGE.has(schluessel) ? schluessel : ziel[schluessel]);
        if (sprache === basis) return basisText;
        /* Rückfall-Reihenfolge (19.09.2026): Modulsprache → Englisch → Deutsch. Bei `en` als aktiver Sprache ist Englisch die eigene
           Fassung der App (keine Ersatzsprache, keine Kennzeichnung); für jede andere Sprache ist es der Rückfall, bei einem Zusicherungssatz
           mit sichtbarer Kennzeichnung, sonst zählt die Lücke für den Hinweis „Sprachfassung unvollständig". */
        // Eine Liste (Absätze der Einführung) führt textLesen nicht: zuerst die des Ab-Werk-Satzes der aktiven Sprache.
        const liste = _abWerkTextLesen(sprache, schluessel);
        if (Array.isArray(liste)) return liste;
        const en = _textsatzEnglischLesen(kennung, schluessel);
        if (en !== null) return sprache === _textsatzRueckfallspracheLesen() ? en : _textsatzRueckfallMarkieren(kennung, en, _textsatzRueckfallspracheLesen());
        if (sprache === _textsatzRueckfallspracheLesen() && !_istZusicherungsKennung(kennung)) return basisText;
        return _textsatzRueckfallMarkieren(kennung, basisText, basis);
      } catch (e) { /* noch keine Registry — der Ab-Werk-Wert gilt */ }
      try {
        const original = _abWerkTextLesen(_textsatzSpracheEingebaut(), schluessel);
        if (original !== null) return original;
      } catch (_) { /* kein Ab-Werk-Satz lesbar: die Kennung, kein Wurf */ }
      if (_LESE_TEXT_SCHLUESSEL_MENGE.has(schluessel)) return schluessel;
    }
    return ziel[schluessel];
  },
});
/* Englisch aus den Quellen der App selbst: das englische Fach der Registry, sonst der englische Ab-Werk-Satz. */
function _textsatzEnglischLesen(kennung, schluessel) {
  const fach = _TEXTSATZ_MODUL_REGISTRY[_textsatzRueckfallspracheLesen()];
  if (fach && typeof fach[kennung] === 'string') return _markePlatzhalterAufloesen(fach[kennung]);
  return _abWerkTextLesen(_textsatzRueckfallspracheLesen(), schluessel);
}
/* Befund ALTMODUL-UEBERDECKT-PRODUKT (01.10.2026, U2-ADR-463), Lese-App-Seite: `_textLesenOderRueckfall(k, deutscher) Literal` zeigte einen
   Auszugstext, den das Modul der Datei nicht trägt, still deutsch. Die Lese-App hat für diese Texte keine neuere Quelle derselben
   Sprache als die Datei selbst — darum: erst das aktive Modul, dann Englisch aus den App-eigenen Quellen, dann der deutsche
   Literal, und jeder Ersatz wird markiert wie bei STRINGS (Zusicherung sichtbar gekennzeichnet, sonst gezählt). Wächter: kein
   `textLesen(…) ||` in der Lese-App (tests/textsatz-rueckfall-alle-stellen.test.js). */
function _textLesenOderRueckfall(kennung, literal) {
  const t = textLesen(kennung);
  if (t !== null) return t;
  let sprache = null;
  try { sprache = textsatzSpracheAktiv(); } catch (e) { return literal; }
  if (!sprache || sprache === _textsatzSpracheEingebaut() || typeof literal !== 'string') return literal;
  const rueckfall = _textsatzRueckfallspracheLesen(), fach = _TEXTSATZ_MODUL_REGISTRY[rueckfall];
  if (sprache !== rueckfall && fach && typeof fach[kennung] === 'string') return _textsatzRueckfallMarkieren(kennung, _markePlatzhalterAufloesen(fach[kennung]), rueckfall);
  return _textsatzRueckfallMarkieren(kennung, literal, _textsatzSpracheEingebaut());
}
const TEXTSATZ_RUECKFALL_SPRACHE = Object.create(null);   // Kennung → Sprache, in der der Ersatz tatsächlich stand
function _textsatzRueckfallMarkieren(kennung, text, ersatzSprache) {
  TEXTSATZ_RUECKFALL_SPRACHE[kennung] = ersatzSprache;
  // Zusicherung und, seit HAFTUNG-SPRACHGRENZE F3 (06.10.2026), jede Schutz-Kennung: der Satz trägt die Sprache, in der er steht.
  // Im Text nur bei Oberflächen-Texten (`strings:`); Dokumentinhalt bleibt byte-gleich mit seiner Quelle, wie im Kern (Wort der Gegenlesung 07.10.2026).
  const angabe = _istZusicherungsKennung(kennung) || (_istSchutzKennung(kennung) && String(kennung).indexOf('strings:') === 0);
  return (typeof text === 'string' && angabe) ? text + ' ' + _textsatzRueckfallSprachangabe(ersatzSprache) : text;
}
/* Die Sprachangabe steht im Textsatz (`strings:rueckfallSprachangabe.text`, Platzhalter {sprache}, Schutzliste): aus dem aktiven Fach, sonst
   aus dem englischen; trägt keine Quelle sie, bleibt sie trotzdem stehen — wie im Kern. */
function _textsatzRueckfallSprachangabe(s) {
  const name = _vorSprachName(s);
  const K = 'strings:rueckfallSprachangabe.text';
  let vorlage = null;
  try { vorlage = textLesen(K); } catch (_) { vorlage = null; }
  const fach = _TEXTSATZ_MODUL_REGISTRY && _TEXTSATZ_MODUL_REGISTRY[_textsatzRueckfallspracheLesen()];
  if ((typeof vorlage !== 'string' || vorlage.indexOf('{sprache}') < 0) && fach) vorlage = fach[K];
  if (typeof vorlage !== 'string' || vorlage.indexOf('{sprache}') < 0) vorlage = '[{sprache}]';
  return vorlage.split('{sprache}').join(name);
}
