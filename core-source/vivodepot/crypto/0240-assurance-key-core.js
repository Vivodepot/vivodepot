/* ZUSICHERUNGS-SCHLUESSEL-KERN:BEGIN — generierter Bereich (tools/zusicherungs-schluessel-erheben.js) */
/* ERZEUGT, nicht von Hand gepflegt — dieselbe Begründung wie ZUSICHERUNGS_SCHLUESSEL_LESEN.

   ANDERER ANKER ALS DORT (gemessen, 19.09.2026: der Kern trägt keine der fünf Zustands-Klassen
   der Lese-App, keine `--warn-bg`/`--warn-tinte`-Variable — null Treffer für beide). Der Kern
   kennzeichnet seinen Vertrauens-Zustand nicht im Markup, sondern in den SATZBAUERN selbst:
   `modulHerkunftSatz`/`moduleStandSatz` (Bildschirm, U2-ADR-258/259) und
   `modulHerkunftFussText`/`moduleStandFussText` (Fußzeile, dieselbe Aussage, kürzer). Die
   Erhebungs-LOGIK ist dieselbe wie bei der Lese-App — Funktionskörper lesen, STRINGS.xxx darin
   sammeln (erhebenAusFunktionen, wörtlich dieselben Helfer wie erheben()) — nur der Anker, WO
   gesucht wird, unterscheidet sich, weil das Markup selbst sich unterscheidet.

   DIE GRENZE DER ERHEBUNG: eine NEUE Vertrauens-Aussage außerhalb dieser vier Funktionen fände
   sie nicht von selbst — es gibt hier keine CSS-Gegenprobe wie bei der Lese-App, weil es keine
   Farbvariable gibt, an der sie anschlagen könnte. Die Ratsche unten (wachsen darf, schrumpfen
   nur mit Klärung) UND der harte Abbruch, wenn eine der vier Funktionen nicht mehr gefunden
   wird (main(), s. dort), sind der Ersatz dafür. */
const ZUSICHERUNGS_SCHLUESSEL_KERN = Object.freeze([
]);
/* ZUSICHERUNGS-SCHLUESSEL-KERN:END */
/* SCHUTZ-SCHLUESSEL-KERN:BEGIN — generierter Bereich (tools/schutz-schluessel-erheben.js) */
const SCHUTZ_SCHLUESSEL_KERN = new Set([
]);
/* SCHUTZ-SCHLUESSEL-KERN:END */
/* REZEPT-FINGERABDRUECKE-KERN:BEGIN — generierter Bereich (tools/rezept-fingerabdruecke-erheben.js) */
const REZEPT_FINGERABDRUECKE_KERN = new Set([
]);
/* REZEPT-FINGERABDRUECKE-KERN:END */
/* ABWERK-FRUEHERE-FASSUNGEN-KERN:BEGIN — generierter Bereich (Erzeuger der früher ausgelieferten Fassungen) */
const ABWERK_FRUEHERE_FASSUNGEN_KERN = new Set([
]);
/* ABWERK-FRUEHERE-FASSUNGEN-KERN:END */
/* BEREICHSSTRUKTUREN-AUSGELIEFERT-KERN:BEGIN — generierter Bereich (Erzeuger der ausgelieferten Bereichsdefinitionen) */
const BEREICHSSTRUKTUREN_AUSGELIEFERT_KERN = new Set([
]);
/* BEREICHSSTRUKTUREN-AUSGELIEFERT-KERN:END */
/* BEREICHSTEXTE-AUSGELIEFERT-KERN:BEGIN — generierter Bereich (Erzeuger der ausgelieferten Bereichsdefinitionen) */
const BEREICHSTEXTE_AUSGELIEFERT_KERN = new Set([
]);
/* BEREICHSTEXTE-AUSGELIEFERT-KERN:END */
/* ABWERK-SCHUTZ-ZURUECKGEZOGEN-KERN:BEGIN — generierter Bereich (Rücknahme-Wächter der früher ausgelieferten Schutztexte) */
const ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN = new Map([
]);
/* ABWERK-SCHUTZ-ZURUECKGEZOGEN-KERN:END */
/* U2-ADR-331 im Kern (ZS2, 19.09.2026) — wörtlicher Spiegel von `_istZusicherungsKennung` in
   vivodepot-lesen.html, gegen die Kern-eigene, oben erzeugte Liste. Der Befund, der das nötig
   machte: `textsatzModulPruefen` prüfte im Kern nur Bekanntheit, nie Vertrauenswürdigkeit — ein
   Depot-eigenes Modul konnte `strings:herkunftSatzKeine.text`/`strings:standSatzBekannt.text`
   klaglos überschreiben (Rot-Beweis: tests/u2-adr-331-kern-zusicherungen-nicht-ueberschreibbar.
   test.js, vor dieser Änderung rot). Dieselbe Grenze wie in der Lese-App: ein Satz, mit dem die
   Anwendung über ihren eigenen Zustand spricht, ist kein Inhalt, den ein Modul liefern darf. */
function _istZusicherungsKennung(kennung) {
  if (typeof kennung !== 'string') return false;
  if (!kennung.startsWith('strings:') || !kennung.endsWith('.text')) return false;
  // Die Liste steht nicht im Kern, der Bau setzt sie ein. Ohne sie gilt jeder Satz als Zusicherung, nie keiner.
  if (!ZUSICHERUNGS_SCHLUESSEL_KERN.length) return true;
  return ZUSICHERUNGS_SCHLUESSEL_KERN.indexOf(kennung.slice('strings:'.length, -'.text'.length)) >= 0;
}
/* Selbst-Einlass-Sperre (04.10.2026): Texte, die in ein Dokument zum
   Unterschreiben eingehen, die Haftung nach U2-ADR-025 und die Meldungen der Sperre selbst übernimmt nur ein
   Ab-Werk-Modul (`vertrauenswuerdig === true`) — kein selbst eingelassenes, kein in der Datei mitgereistes, auch
   kein signiertes Fremdmodul und nicht die Mitschrift der Datei. Die Menge steht in SCHUTZ_SCHLUESSEL_KERN,
   erzeugt von tools/schutz-schluessel-erheben.js. Die Zusicherungen behalten ihre eigene Regel (U2-ADR-331). */
function _istSchutzKennung(kennung) {
  // Ohne Schutzliste (nicht gefüllter Kern) gilt jede Kennung als geschützt: nur Module des Produkts selbst setzen dann Texte.
  if (!SCHUTZ_SCHLUESSEL_KERN.size) return typeof kennung === 'string';
  return typeof kennung === 'string' && (SCHUTZ_SCHLUESSEL_KERN.has(kennung) || _istAbWerkDokKennung(kennung));
}
/* Der Wortlaut eines Ab-Werk-Logikmoduls (`dok:<id>…`) ist geschützt, als Regel statt als Namensliste (12.12.2026): <id> ist ein Modul
   der Ab-Werk-Saat (`_abWerkLogikModule`: AB_WERK_LOGIK_MODUL_QUELLEN des Produkts oder die Mitschrift der Datei). Gefragt wird die Saat
   selbst, nicht `_logikModuleAlle`: dort gewinnt ein eigenes Modul mit derselben id, und es darf den Schutz nicht wegschatten.
   Gelesen werden die ids der Produkt-Konstante unmittelbar, nicht erst die geprüfte Saat: die füllt sich erst beim Öffnen eines Depots,
   und vor dem Depot (Sprachwahl) gälte sonst kein Schutz. Schutz kommt nur hinzu, darum genügt die id ohne Prüfung des Moduls.
   Der Kern trägt dafür keine Namen eines Produkts. Probe: [Schutz·Ab-Werk-Dokument] mit Rot-Beweis. */
function _istAbWerkDokKennung(kennung) {
  const m = /^dok:([^.#/]+)(?:$|[.#/])/.exec(kennung);
  if (!m) return false;
  const hat = (liste) => Array.isArray(liste) && liste.some((x) => x && typeof x === 'object' && x.id === m[1]);
  try { if (hat(AB_WERK_LOGIK_MODUL_QUELLEN)) return true; } catch (_) { /* vor der Konstanten (TDZ): weiter mit der Saat */ }
  try { return hat(_abWerkLogikModule); } catch (_) { return false; }   // die Saat aus der Mitschrift der Datei
}
/* Der Name eines Codelisten-Eintrags (U2-ADR-480): `codeliste:<systemId>/<Code>.anzeige`, nur für eine angemeldete Liste und
   einen Code, den sie führt. */
function _istCodelistenAnzeigeKennung(kennung) {
  const m = /^codeliste:([A-Za-z0-9-]+)\/([^/]+)\.anzeige$/.exec(String(kennung));
  const liste = m ? _eigenerWert(CODE_LISTEN, m[1]) : undefined;
  if (!liste) return false;
  return liste.daten.some((e) => e.code === m[2]);
}
function _textsatzKennungBekannt(kennung) {
  return Object.prototype.hasOwnProperty.call(_sprachBasis(), kennung)
    || _istCodelistenAnzeigeKennung(kennung)
    || _istModulfeldKennung(kennung)
    || _istModuloptionKennung(kennung)
    || _istBereichLabelKennung(kennung)
    || _istSektionLabelKennung(kennung)
    || _istBereichsErsatzFeldKennung(kennung)
    || _istClusterLabelKennung(kennung);
}
/* SIGNIERTE SPRACHMODULE DÜRFEN ZUSICHERUNGSSÄTZE ÜBERSETZEN (U2-ADR-423, 19.09.2026; Vorgabe der
   Produktverantwortung: nur `intern` und `extern-geprueft:pruefer`, Deutsch und Englisch bleiben app-eigen).
   Vertrauen entsteht NUR aus einer beim Öffnen erneut geprüften Signaturkette (`_textsatzModuleBelegPruefen`), nie aus
   dem Marker `ungeprueft: false` im Depot — der steht in einer Datei, die jeder ändern kann, der sie hat. Gemerkt wird
   der FINGERABDRUCK der geprüften Nutzlast (Sprache, Rechtsraum, Version, Zusicherungstexte), nicht das Modul: ein
   geändertes Wort im gespeicherten Modul ergibt einen anderen Fingerabdruck und nimmt ihm den Status. Nur im
   Arbeitsspeicher. `vertrauenswuerdig === true` bleibt den drei Ab-Werk-Aufrufen vorbehalten,
   `'signiert'` gilt für belegte Module und schaltet zusätzlich die Formprüfung je Satz ein. */
const TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN = Object.freeze(['intern', 'extern-geprueft:pruefer']);
const _TEXTSATZ_BELEGT = new Map();
let _textsatzZusicherungHerkunft = Object.create(null);
function _textsatzZusicherungsFingerabdruck(m) {
  if (!m || typeof m !== 'object' || typeof m.sprache !== 'string' || !m.texte || typeof m.texte !== 'object') return null;
  const rechtsraum = rechtsraumKennung(m.rechtsraum);   // U2-ADR-477: String oder Liste, beide Seiten dieselbe Normalform
  const zeilen = [];
  for (const k of Object.keys(m.texte).sort()) {
    const neu = _textsatzKennungAltZuNeu(k);
    if (!(_istZusicherungsKennung(k) || (neu && _istZusicherungsKennung(neu)))) continue;
    zeilen.push(k + '\u0000' + m.texte[k]);
  }
  return [m.sprache, rechtsraum, m.moduleVersion, zeilen.join('\u0001')].join('\u0002');
}
function _textsatzBelegtEintragen(nutzlast, pruefstufe, anbieterId) {
  if (TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN.indexOf(pruefstufe) < 0) return false;
  const fp = _textsatzZusicherungsFingerabdruck(nutzlast);
  if (!fp) return false;
  const anbieter = (typeof anbieterId === 'string' && anbieterId.trim()) ? anbieterId.trim() : _modulAnbieterKennung(nutzlast);
  _TEXTSATZ_BELEGT.set(fp, { pruefstufe, anbieterId: anbieter });
  /* Selbst-Einlass-Sperre (04.10.2026): für die Schutzliste zählt nicht der Zusicherungs-Fingerabdruck (er deckt nur die
     Zusicherungssätze), sondern der GANZE Inhalt der signierten Nutzlast — ein Modul, das einen echten Beleg mitführt, aber
     andere Texte trägt, gilt sonst als belegt. Gespeichert wird darum der volle Inhalts-Fingerabdruck, nur für 'intern'. */
  const voll = _modulFingerabdruck(nutzlast);
  if (voll) {
    _TEXTSATZ_SIGNIERT_VOLL.add(voll);
    if (pruefstufe === 'intern') _TEXTSATZ_INTERN_VOLL.add(voll);
  }
  return true;
}
const _TEXTSATZ_INTERN_VOLL = new Set();
/* Für die Selbst-Einlass-Sperre: volle Inhalts-Fingerabdrücke aller beim Öffnen nachgeprüften Nutzlasten der Prüfstufen in
   TEXTSATZ_ZUSICHERUNG_PRUEFSTUFEN. Der Zusicherungs-Fingerabdruck reicht dafür nicht — er deckt nur die Zusicherungssätze. */
const _TEXTSATZ_SIGNIERT_VOLL = new Set();
function _textsatzSigniertVollGleich(m) {
  try { const voll = _modulFingerabdruck(m); return !!(voll && _TEXTSATZ_SIGNIERT_VOLL.has(voll)); } catch (_) { return false; }
}
/* Deutsch und Englisch trägt die Anwendung selbst: dort setzt kein Modul einen Zusicherungssatz, auch kein belegtes. */
function _textsatzModulBelegtInfo(m) {
  // Ohne den Sprachrahmen steht nicht fest, welche Sprachen das sind: dann gilt kein Modul als belegt.
  if (!m || typeof m !== 'object' || !TEXTSATZ_SPRACHE_EINGEBAUT || _spracheMitgeliefert(sprachCodeNormalisieren(m.sprache))) return null;
  const fp = _textsatzZusicherungsFingerabdruck(m);
  return (fp && _TEXTSATZ_BELEGT.get(fp)) || null;
}
/* Asynchron (WebCrypto), darum getrennt von der synchronen Anmeldung: beim Öffnen VOR `_textsatzModuleAusDepotAnmelden`.
   Prüft den mitgeführten `beleg` erneut offline gegen den Anker (Widerrufsliste inklusive), wie `modulEinlassenGeprueft`. */
/* Selbst-Einlass-Sperre (04.10.2026): ein Sprachmodul, dessen Signaturkette beim Öffnen nachgeprüft wurde und bei der
   eigenen Treuhand des Projekts endet (Prüfstufe 'intern' — der Auslieferungsweg der Modul-App, tools/sprachmodule-ausliefern), gilt für die
   Schutzliste wie ein Ab-Werk-Modul: es ist der eigene Text der Anwendung, nur anders ausgeliefert. Ein fremdes signiertes Modul nicht.
   Anders als `_textsatzModulBelegtInfo` gilt das für jede Sprache, auch Englisch. */
function _textsatzPruefstufeFuerSchutz(m) {
  /* Erkannt NUR über die beim Öffnen gegen den eingebauten Anker nachgeprüfte Signatur (_textsatzModuleBelegPruefen →
     verifiziereProviderCredential/_verifiziereTemplateSignatur → _textsatzBelegtEintragen) und volle Inhaltsgleichheit mit der
     signierten Nutzlast — nie über ein Feld im Modul (anbieterId, herkunft, pruefstufe, ungeprueft …). */
  try {
    const voll = _modulFingerabdruck(m);
    if (voll && _TEXTSATZ_INTERN_VOLL.has(voll)) return 'intern';
  } catch (_) { /* nicht prüfbar: kein Vertrauen */ }
  return null;
}
/* Schutz-Wagen S4: die EINE Stelle, die entscheidet, ob ein Modul die Währung setzen darf. Ab Werk und Vor-Depot nach
   Inhalt, 'intern' nur aus der beim Öffnen nachgeprüften Kette. Nie aus einem Feld, nie aus einer Wahl. */
function _waehrungAusModulZulaessig(m) {
  try {
    if (!m || typeof m !== 'object') return false;
    return _abWerkGleich(m) || _vorDepotGleich(m) || _textsatzPruefstufeFuerSchutz(m) === 'intern';
  } catch (_) { return false; }
}
/* Die EINE Anwendung der Regel „Währung nur aus der Saat“ (08.11.2026, Spiegel von _waehrungNurAusSaatLesen in der Lese-App):
   für Module im Fach (_textsatzModuleAusDepotAnmelden) und für die Mitschrift der Datei (_textsatzAbWerkRegistrySeed). Ein nicht
   zugelassenes Modul behält Texte und übrige Regeln, verliert regeln.waehrung — benannt in verworfene, nicht still. */
function _waehrungNurAusSaat(m, geprueft) {
  if (geprueft && geprueft.regeln && geprueft.regeln.waehrung !== undefined && !_waehrungAusModulZulaessig(m)) {
    delete geprueft.regeln.waehrung;
    if (Array.isArray(geprueft.verworfene)) geprueft.verworfene.push({ kennung: 'regeln.waehrung', grund: 'waehrung-nur-ab-werk' });
  }
}
/* Dieselbe Fehlerklasse wie die Währung, für die Mitschrift (08.11.2026): Datumsformat und Trenner ändern, wie ein Datum oder Betrag im Dokument gelesen wird (01.02. gegen 02.01.). Eine
   Mitschrift ohne Ab-Werk-Abdruck behält ihre Texte, verliert diese Regeln, benannt. Module im Fach betrifft das nicht: dort ist
   die Wahl der Person die Zustimmung, und ein Sprachangebot bringt sein eigenes Datumsformat mit. */
const MITSCHRIFT_LESART_REGELN = Object.freeze(['datumsformat', 'dezimaltrenner', 'tausendertrenner']);
function _mitschriftRegelnNurAusSaat(m, geprueft) {
  _waehrungNurAusSaat(m, geprueft);
  if (!geprueft || !geprueft.regeln || _waehrungAusModulZulaessig(m)) return;
  for (const k of MITSCHRIFT_LESART_REGELN) {
    if (geprueft.regeln[k] === undefined) continue;
    delete geprueft.regeln[k];
    if (Array.isArray(geprueft.verworfene)) geprueft.verworfene.push({ kennung: 'regeln.' + k, grund: 'lesart-nur-ab-werk' });
  }
}
async function _textsatzModuleBelegPruefen(d, opts) {
  const liste = [].concat(
    (d && Array.isArray(d.textsatzModule)) ? d.textsatzModule : [],
    Array.isArray(_vorDepotTextsatzModule) ? _vorDepotTextsatzModule : []);
  for (const m of liste) {
    try {
      // Derselbe Kettenweg wie die Ladeprüfung aller Typen (_belegKettePruefen, Schutz-Wagen S1) — kein zweiter Prüfweg.
      const k = await _belegKettePruefen(m && m.beleg, opts);
      if (!k || k.tv.nutzlast.modulTyp !== 'textsatz') continue;
      const { certRes, tv } = k;
      // Dieselbe Entscheidung wie beim Einlass: Kette, Geltung der Prüfstelle und Originalsumme, nicht die Stufe aus dem Zertifikat allein.
      const stufe = _pruefstufeFuerModul(certRes, tv.nutzlast, { app: 'kern', sprache: _sprachBasisSprache(), wert: await _originaleSummeKern() });
      if (!stufe || stufe.ablehnen) continue;
      _textsatzBelegtEintragen(tv.nutzlast, stufe.stufe, (tv.anbieter || {}).anbieterId || null);
    } catch (e) { /* ein Modul, dessen Beleg nicht prüfbar ist, bleibt ohne Zusicherungssätze — nie ein Abbruch */ }
  }
  return _TEXTSATZ_BELEGT.size;
}
/* Form eines übersetzten Zusicherungssatzes: dieselben Platzhalter wie das deutsche Original, nicht leer, nicht
   unplausibel lang. Über die BEDEUTUNG sagt das nichts — die tragen Signatur, Prüfstufe und Widerruf. */
/* V6 (Vorgabe 19.09.2026): ein Zusicherungssatz, der aus einem belegten Sprachmodul kommt, nennt, wer die Übersetzung geprüft hat.
   Die Wörter dafür sind die vorhandenen Prüfstufen-Zusätze (`modulPruefstufeGeprueftZusatz`), keine neuen Texte. */
function _textsatzZusicherungMitHerkunft(kennung, text) {
  // The mark is itself such a sentence and is read below through STRINGS: it carries no mark, otherwise it would mark itself without end.
  if (!_istZusicherungsKennung(kennung) || kennung === 'strings:modulPruefstufeGeprueftZusatz.text') return text;
  let sprache = null;
  try { sprache = textsatzSpracheAktiv(); } catch (e) { return text; }
  const h = sprache && _textsatzZusicherungHerkunft[sprache];
  if (!h) return text;
  const stufe = String(STRINGS.modulPruefstufeGeprueftZusatz).replace('{rolle}', h.pruefstufe === 'intern' ? 'intern' : 'pruefer');
  return text + ' [' + stufe + (h.anbieterId ? ' · ' + h.anbieterId : '') + ']';
}
function _textsatzZusicherungFormOk(kennung, wert) {
  const original = _sprachBasis()[kennung];
  if (typeof original !== 'string') return true;
  const platzhalter = (t) => (t.match(/\{[^{}]*\}/g) || []).sort().join('|');
  if (platzhalter(wert) !== platzhalter(original)) return false;
  const laenge = wert.trim().length;
  return laenge > 0 && laenge <= original.length * 4 + 60;
}
/* VIERTES ARGUMENT, `vertrauenswuerdig` (ZS2, 19.09.2026, U2-ADR-331 im Kern — wörtlicher Spiegel
   von `textsatzModulPruefen`s zweitem Argument in der Lese-App): DEFAULT false, ändert an keinem
   bestehenden Aufruf etwas. Nur wer ausdrücklich `true` übergibt, darf Zusicherungs-Schlüssel
   setzen — und das dürfen NUR die drei Ab-Werk-Aufrufe in `_textsatzAbWerkRegistrySeed`
   (AB_WERK_TEXTSATZ_DE, AB_WERK_SPRACHANGEBOT_QUELLEN, AB_WERK_SPRACHE_PRODUKT
   — alle drei in DIESES HTML gebacken). Die Mitschrift aus der Depot-Datei
   (`d.abWerkMitschrift.sprache`) bleibt UNVERTRAUT wie jedes Depot-eigene Modul — sie steht in der
   Datei, änderbar von jedem, der die Datei besitzt (derselbe Unterschied wie in der Lese-App:
   nicht WER es ursprünglich baute, sondern WO es jetzt liegt). */
/* Spezifikation 34.7 (md5 aa468bfa): die Anwesenheitsregel der Angaben am Herkunftsort, UNABHÄNGIG von der Vertrauensstufe — ein Vertrauensmerkmal
   (`true`, `'signiert'`) erübrigt eine Herkunfts- oder Signaturprüfung, nicht die Prüfung, dass die unersetzbare Angabe da ist. Der Text eines Herkunftsort-
   Schlüssels MUSS die Platzhalter tragen, die HERKUNFTSORT_ANGABEN nennt, und DARF `{marke}`/`{marke_domain}` nicht führen. BEKANNTE GRENZE, benannt: das sichert die
   ANWESENHEIT der Platzhalter, nicht die Unversehrtheit des Satzes — „Bereitgestellt mit {urheberin} im Auftrag der Fremdfirma“ trägt dieselben Platzhalter und
   kommt durch (34.7 verlangt Vorhandensein und Unersetzbarkeit, nicht Alleinstellung). Liefert den Grund oder null. */
function _herkunftsortAngabeFehlt(kennung, wert) {
  const k = _herkunftsortSchluessel(kennung);
  if (!k) return null;
  if (/\{marke(_domain)?\}/.test(wert)) return 'herkunftsort-marke';
  for (const p of HERKUNFTSORT_ANGABEN.schluessel[k]) if (wert.indexOf(p) < 0) return 'herkunftsort-angabe';
  return null;
}
function _textLeerErlaubt(kennung) {
  const k = _textsatzKennungAltZuNeu(kennung) || kennung;
  return /^strings:[A-Za-z0-9_]+\.text$/.test(k) && !_istZusicherungsKennung(k) && !_istSchutzKennung(k)
    && !_istZusicherungsKennung(kennung) && !_istSchutzKennung(kennung);
}
function _textsatzTexteUebernehmen(rohTexte, texte, verworfene, vertrauenswuerdig) {
  for (const kennung of Object.keys(rohTexte)) {
    const wert = rohTexte[kennung];
    /* Ein genau leerer Text ist erlaubt (28.11.2026): eine gestrichene Einführung lässt ihr Element weg (textElement). Nur für Sätze
       der Oberfläche (strings:); eine Zusicherung oder ein Schutzsatz darf nie über ein Modul verschwinden. Nur Leerzeichen bleibt kein Text. */
    if (typeof wert !== 'string' || (!wert.trim() && !(wert === '' && _textLeerErlaubt(kennung)))) { verworfene.push({ kennung, grund: 'kein-text' }); continue; }
    /* Reiner Text (16.09.2026, v1-Blocker Sicherheit) VOR der Übersetzung: dieselbe Stelle trägt
       jedes Textsatz-Modul — eingelassen, aus `data.textsatzModule` der Datei (auch mit alter
       Kennung) und über den Gerüst-Prüfweg (U2-ADR-285) die Mitschrift der Datei, aus der der
       Rückfall liest. Die Ausnahme des Druck-Hinweises gilt für die heutige wie die alte Kennung. */
    const _neuFuerRegel = _textsatzKennungAltZuNeu(kennung);
    if (!_textsatzWertZulaessig(kennung, wert) && !(_neuFuerRegel && _textsatzWertZulaessig(_neuFuerRegel, wert))) {
      verworfene.push({ kennung, grund: 'kein-reiner-text' }); continue;
    }
    /* Zuerst die Zusicherung, dann die Übersetzung/Bekanntheit — der Grund muss sagen, WARUM
       abgewiesen wurde. `unbekannt` hiesse „die kenne ich nicht"; hier ist sie bekannt und
       trotzdem tabu. Geprüft wird die rohe UND die übersetzte Kennung — eine Alt-Kennung, die
       auf eine Zusicherung abbildete, dürfte sonst über den Übersetzungsweg an der Sperre vorbei. */
    if (_istZusicherungsKennung(kennung) && !vertrauenswuerdig) { verworfene.push({ kennung, grund: 'zusicherung' }); continue; }
    if (_istSchutzKennung(kennung) && vertrauenswuerdig !== true && vertrauenswuerdig !== 'intern') { verworfene.push({ kennung, grund: 'schutz' }); continue; }
    if (_istZusicherungsKennung(kennung) && (vertrauenswuerdig === 'signiert' || vertrauenswuerdig === 'intern') && !_textsatzZusicherungFormOk(kennung, wert)) {
      verworfene.push({ kennung, grund: 'zusicherung-form' }); continue;
    }
    /* Die Anwesenheitsregel der Angaben am Herkunftsort NACH der Zusicherungs-Sperre: ein unvertrautes Modul wird weiter mit dem Grund `zusicherung` abgewiesen; sie greift auf jeder
       vertrauten Stufe (`true`, `'signiert'`) — ein Vertrauensmerkmal erübrigt sie nicht (34.7). */
    const _grundAngabe = _herkunftsortAngabeFehlt(kennung, wert) || (_neuFuerRegel && _herkunftsortAngabeFehlt(_neuFuerRegel, wert));
    if (_grundAngabe) { verworfene.push({ kennung, grund: _grundAngabe }); continue; }
    /* Erst übersetzen, dann fragen: eine alte Bereichskennung (`identitaet.label`) sieht für das
       Tor aus wie die Beschriftung eines angedockten Bereichs und käme sonst unübersetzt durch —
       gemessen, das Produkt zeigte weiter `identity.label`. Übersetzt wird nur, was eine ALTE
       Kennung trägt; eine heutige findet in der Tabelle nichts. */
    const neu = _textsatzKennungAltZuNeu(kennung);
    if (neu && neu !== kennung) {
      if (_istZusicherungsKennung(neu) && !vertrauenswuerdig) { verworfene.push({ kennung, grund: 'zusicherung' }); continue; }
      if (_istSchutzKennung(neu) && vertrauenswuerdig !== true && vertrauenswuerdig !== 'intern') { verworfene.push({ kennung, grund: 'schutz' }); continue; }
      if (_istZusicherungsKennung(neu) && (vertrauenswuerdig === 'signiert' || vertrauenswuerdig === 'intern') && !_textsatzZusicherungFormOk(neu, wert)) {
        verworfene.push({ kennung, grund: 'zusicherung-form' }); continue;
      }
      if (_textsatzKennungBekannt(neu)) {
        if (!Object.prototype.hasOwnProperty.call(rohTexte, neu)) texte[neu] = wert;
        continue;
      }
    }
    if (_textsatzKennungBekannt(kennung)) { texte[kennung] = wert; continue; }
    verworfene.push({ kennung, grund: 'unbekannt' });
  }
}
function textsatzModulPruefen(modul, opt) {
  const vertrauenswuerdig = (opt && opt.vertrauenswuerdig) || false;
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', texte: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (TEXTSATZ_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (typeof modul.sprache !== 'string' || !modul.sprache.trim()) return { gueltig: false, grund: 'sprache', texte: null, verworfene };
  // Ohne den Sprachrahmen ist die Sprache des Produkts reserviert; ein Gerüst ohne Produktsprache hat nichts zu schützen.
  if (sprachCodeNormalisieren(modul.sprache) === (TEXTSATZ_SPRACHE_EINGEBAUT || sprachCodeNormalisieren(_sprachBasisSprache()))) return { gueltig: false, grund: 'reserviert', texte: null, verworfene };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', texte: null, verworfene };
  if (!modul.texte || typeof modul.texte !== 'object') return { gueltig: false, grund: 'texte', texte: null, verworfene };
  const texte = Object.create(null);
  const vorTexten = verworfene.length;
  _textsatzTexteUebernehmen(modul.texte, texte, verworfene, vertrauenswuerdig);
  /* 22.09.2026 — der Verlust an TEXTEN ist sichtbar, wie bei den Geschwistern. Bisher kam ein Sprachmodul, von dem jede Kennung unbekannt war,
     als Erfolg zurück (die Oberfläche meldete „eingelesen" und blieb deutsch), und ein teilweise verworfenes ebenso. Jetzt: nichts übernommen
     → `leer` mit dem Hinweis des gemeinsamen Helfers (U2-ADR-303, wie bereich/situation/wizard); teilweise → `unvollstaendig` mit der Zahl,
     die der Einlass schon als Warnung kennt (B3 Zug 6). Nur Texte zählen; Modulschlüssel und `regeln` haben eigene Wege. */
  /* Ein Zusicherungssatz ohne Vertrauen (`grund: 'zusicherung'`) ist KEIN Verlust: er ist bekannt und bis zur Prüfung der Signaturkette beim Öffnen nur
     aufgeschoben (ein Modul aus lauter Zusicherungssätzen ist ein vorgesehener Fall, U2-ADR-331). Er zählt weder für „leer" noch für „unvollständig". */
  const neueVerworfene = verworfene.slice(vorTexten);
  const aufgeschoben = neueVerworfene.filter((v) => v && v.grund === 'zusicherung').length;
  const verloreneTexte = neueVerworfene.length - aufgeschoben;
  if (verloreneTexte > 0 && aufgeschoben === 0 && !Object.keys(texte).length) {
    let hinweis = null;
    /* REGEL, bevor jemand das „aufräumt": EINE ZUGABE DARF NIE TRAGEN. Der Hinweis liest STRINGS, und STRINGS ist beim Start (Ab-Werk-Saat, dieselbe Funktion prüft dort die
       eingebackenen Sprachmodule) noch nicht initialisiert: ohne dieses try/catch bricht der Kern beim Laden mit „Cannot access 'STRINGS' before initialization" ab —
       für jedes Produkt, dessen Ab-Werk-Sprachmodul (oder ein Sprachangebot) lauter Kennungen trägt, die der Kern an dieser Stelle noch nicht kennt. Gefunden von
       tests/sprach-basis-modulweg.test.js. Die Ablehnung (`gueltig:false, grund:'leer'`) trägt; der Hinweis daneben ist Text und fällt notfalls weg. */
    try { hinweis = _einlassHinweisFuerLeer(verworfene); } catch (e) { hinweis = null; }
    return { gueltig: false, grund: 'leer', hinweis, texte: null, verworfene };
  }
  // Der Kopf ist freiwillig: ein Modul ohne `regeln` gilt weiter, es erbt den eingebauten Satz.
  const regeln = _textsatzRegelnPruefen(modul.regeln, verworfene);
  /* Schnitt Glied 4 (A469): `rechtsraum` ist wie `regeln` FREIWILLIG — ein Modul ohne ihn bleibt
     gültig und trägt weiterhin jede Sprache, für die es angemeldet ist (der Normalfall: die
     meisten Anbieter bedienen genau einen Rechtsraum und müssen ihn nie nennen). Ein vorhandener,
     aber unbrauchbarer Wert verwirft NUR sich selbst, nicht das Modul — dieselbe Nachsicht wie
     bei einer einzelnen `regeln`-Zeile. KEINE Länderliste: der Wert ist frei, wie `system` bei
     den Korb-1-Feldern (Glied 3) — es gibt keinen eingebauten Rechtsraum-Katalog, gegen den hier
     geprüft würde. */
  let rechtsraum = null;
  if (Object.prototype.hasOwnProperty.call(modul, 'rechtsraum') && modul.rechtsraum != null) {
    rechtsraum = rechtsraumKennung(modul.rechtsraum) || null;   // U2-ADR-477: String oder Liste
    if (!rechtsraum) verworfene.push({ schluessel: 'rechtsraum', grund: 'kein-text' });
  }
  const ergebnis = { gueltig: true, grund: null, texte, regeln, rechtsraum, verworfene };
  if (verloreneTexte > 0) { ergebnis.unvollstaendig = true; ergebnis.verloreneZuordnungen = verloreneTexte; }
  return ergebnis;
}

/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-285 — Gerüst-eigener Prüfweg für sprache:'de' (Umkehr der
   Reservierung, NICHT ihre Aufhebung)
   ────────────────────────────────────────────────────────────────────────
   Anders als beim Rechtsraum-Modul (s. _rechtsraumGeruestModulLaden weiter
   unten) gibt es hier KEINEN bereits gebauten zweiten, schlafenden Weg —
   darum wird hier wörtlich die Form übernommen, die für die tpl_-Feld-ID-
   Grenze entworfen wurde (Absprache 05.09.2026):
   eine Funktion OHNE Aufrufer. Ihre Sicherheit ist die Abwesenheit eines
   Wegs zu ihr, nicht ein Nachweis im Modul — identisch zu
   textsatzModulPruefen bis auf die eine Zeile, die 'de' zulässt.

   textsatzModulPruefen bleibt UNVERÄNDERT: der Einlassweg (EINLASS_REGISTER,
   Einstellungen → Module → Einlassen) ruft weiterhin NUR sie auf, 'de'
   bleibt dort ausnahmslos abgelehnt. Diese Funktion hat heute keinen
   einzigen Aufrufer im Kern — die Probe zum Textsatz-Gerüstmodul
   hält das mit einer Ratsche fest (roter Test, sobald irgendein Aufruf
   auftaucht). Wer sie verdrahten will, muss zuerst diese Probe absichtlich
   ändern — kein versehentliches Wegwecken.

   DAS SCHLÜSSEL-TOR BLEIBT EINS, NICHT ZWEI ([G·Zug 1], die Messung des Mitschalt-Belegs zählt die
   eingebaute Kennungs-Prüfung im ganzen Kern — „eine Stelle ist eine Entscheidungsvorlage, viele
   Stellen wären ein Befund über die Bauart"). Eine erste, wörtliche Kopie dieser Prüfung hier hätte
   den Zähler verdoppelt; der gemeinsame Helfer oben trägt sie darum nur einmal, von beiden
   Funktionen aufgerufen — dieselbe Prüfung TEILEN statt sie zu VERDOPPELN, obwohl die beiden
   Funktionen sonst unabhängig bleiben (Aufrufstellen-Bindung verlangt keine gemeinsame
   Sprachsperre, nur eine gemeinsame Kennungs-Prüfung). */
function _textsatzModulPruefenGeruest(modul, opt) {
  const vertrauenswuerdig = (opt && opt.vertrauenswuerdig) || false;
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', texte: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (TEXTSATZ_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (typeof modul.sprache !== 'string' || !modul.sprache.trim()) return { gueltig: false, grund: 'sprache', texte: null, verworfene };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', texte: null, verworfene };
  if (!modul.texte || typeof modul.texte !== 'object') return { gueltig: false, grund: 'texte', texte: null, verworfene };
  const texte = Object.create(null);
  _textsatzTexteUebernehmen(modul.texte, texte, verworfene, vertrauenswuerdig);
  const regeln = _textsatzRegelnPruefen(modul.regeln, verworfene);
  let rechtsraum = null;
  if (Object.prototype.hasOwnProperty.call(modul, 'rechtsraum') && modul.rechtsraum != null) {
    rechtsraum = rechtsraumKennung(modul.rechtsraum) || null;   // U2-ADR-477: String oder Liste
    if (!rechtsraum) verworfene.push({ schluessel: 'rechtsraum', grund: 'kein-text' });
  }
  return { gueltig: true, grund: null, texte, regeln, rechtsraum, verworfene };
}

// Aktualisieren-statt-Einfrieren, wörtlich wie beim Rechtsraum-Modul (Abweichung 1): ein Modul
// derselben Sprache ersetzt den Bestand NUR bei höherer `moduleVersion`. Rein — der Aufrufer
// entscheidet, wo das Ergebnis landet.
/* ══ DIE AKTUALISIERUNG EINES MODULS (Kette, Auftrag 6, Züge 2 und 3 — 20.08.2026) ═════════
   „Wie kommt ein neuer Vorlagensatz in ein Depot, das den alten vor einem Jahr angedockt hat?"
   — DAS IST DER KAUFGEGENSTAND BEI PRO. Ohne diesen Weg verkauft eine Kammer etwas, das bei
   ihren Mitgliedern nicht ankommt, und merkt es nicht, weil niemand zurückmeldet.

   Die vier Register ersetzten schon bisher bei höherer `moduleVersion` — aber SIE SAGTEN ES
   NICHT. Eine ältere Fassung lief in `angenommen: true`, ohne dass sich etwas änderte: der
   Anbieter hört „eingelassen" und hat nichts bewirkt. Das ist die Fehlerklasse „bekannt und
   wirkungslos" an einer Stelle, an der Geld fließt.

   EINE Entscheidung für alle vier Register (und für die Vorlagen weiter unten) — zwei Wege für
   dieselbe Aufgabe wären zwei Fehlerquellen. Sie ändert NIE einen eingetragenen Wert: die
   Definition ist das, was sich ändert; was ein Mensch eingetragen hat, gehört ihm. */
function modulFassungEntscheiden(alt, neu) {
  const av = (alt && Number.isInteger(alt.moduleVersion)) ? alt.moduleVersion : 0;
  const nv = (neu && Number.isInteger(neu.moduleVersion)) ? neu.moduleVersion : 0;
  if (!alt) return { was: 'neu', von: null, nach: nv };
  if (nv > av) return { was: 'aktualisiert', von: av, nach: nv };
  return { was: 'aeltere-fassung', von: av, nach: nv };
}
// Die letzte Entscheidung eines `…Einbetten`-Laufs — der Einlassweg liest sie und benennt sie.
let _letzteFassungsEntscheidung = null;
/* A437 (21.08.2026) — DIE ANBIETER-KENNUNG GEHÖRT IN DEN GLEICHHEITSBEGRIFF.

   Gemessen (A437, Bestandsaufnahme): für Felder und Code-Listen trägt sie vollständig
   (`_tplFeldId`/`_tplCodeListeId` bauen aus ihr einen Namensraum, sobald zwei Anbieter
   dieselbe schlichte Form beanspruchen). Für die EINLASS-Register trägt sie nicht:
   `textsatzModulEinbetten` vergleicht allein die Sprache. **Zwei Anbieter mit einem Textsatz
   derselben Sprachkennung überschreiben einander nach Versionsnummer** — der mit der höheren
   Zahl gewinnt, und die Bürgerin sieht die Texte des einen unter der Zusage des anderen.
   Dasselbe gilt für Rechtsraum, Format, Institutionsart und Bereich.

   SIE UNTERSCHEIDET, SIE BEGLAUBIGT NICHT. Ein selbst eingelassenes Modul trägt `ungeprueft:
   true`; eine `anbieterId` daran ist eine Angabe des Moduls, keine Aussage über Vertrauen. Sie
   verhindert genau eine Sache: dass zwei verschiedene Herkünfte still zu einer werden. Kommt
   das Modul eines Tages über einen SIGNIERTEN Weg, gewinnt die Kennung aus dem Zertifikat —
   dafür nimmt `modulEinlassen` sie als Argument entgegen (s. dort), und nicht aus dem
   Modulnamen.

   DIE FORM IST BEWUSST STRENG: getrimmt und klein geschrieben, sonst wären „Kammer" und
   „kammer" zwei Anbieter. `null` und Leerstring sind DASSELBE — ein Modul ohne Kennung
   ersetzt nur ein anderes ohne. */
function _modulAnbieterKennung(m) {
  const roh = m && m.anbieterId;
  return (typeof roh === 'string' && roh.trim()) ? roh.trim().toLowerCase() : null;
}
/* Two offices of the same name may carry the same identifier (24.12.2026): where both modules passed the check, the key of the office decides. */
const _MODULE_OFFICE = new WeakMap(), _PROOF_OFFICE = new WeakMap();   // module → subject of its checked certificate; the second hands it to the admission
function _gleicherAnbieter(a, b) { return _modulAnbieterKennung(a) === _modulAnbieterKennung(b) && !_twoOffices(_MODULE_OFFICE.get(a), _MODULE_OFFICE.get(b)); }
function _einbettenMitFassung(bestehende, neu, gleich) {
  const liste = Array.isArray(bestehende) ? bestehende.slice() : [];
  // A437: die Kennung des Registers UND die Herkunft — beide, nie nur eine.
  const i = liste.findIndex((m) => gleich(m) && _gleicherAnbieter(m, neu));
  const e = modulFassungEntscheiden(i < 0 ? null : liste[i], neu);
  _letzteFassungsEntscheidung = e;
  if (i < 0) { liste.push(neu); return liste; }
  if (e.was === 'aktualisiert') liste[i] = neu;
  return liste;   // ältere Fassung: NICHTS ändert sich — und genau das wird jetzt gesagt
}
// Schnitt Glied 4 (A469): „gleich" heißt seither Sprache UND Rechtsraum — vorher kollidierten
// zwei Module derselben Sprache mit verschiedenem Rechtsraum (Ecuador/Spanien, beide `es`)
// miteinander, obwohl sie unterschiedliche Sätze sind; jetzt stehen sie nebeneinander (Prüfstein 5).
// Kein Rechtsraum an beiden (`''`/`''`) bleibt „gleich" wie bisher — der Normalfall unverändert.
function textsatzModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu,
    (m) => m && m.sprache === neu.sprache && rechtsraumKennung(m.rechtsraum) === rechtsraumKennung(neu.rechtsraum));
}

let _letzteTextsatzKonflikte = [];
/* U2-ADR-331-Wache, scharf geworden am 18.09.2026 (Schnitt): die Beschriftung eines EINGEBAUTEN
   Bereichs gehört dem Produkt, nicht einem UNVERIFIZIERTEN Modul aus einer Depot-Datei — ein
   Modul, dessen Signaturkette tatsächlich verifiziert wurde, darf sie setzen (Nachtrag 18.09.2026,
   s. Kopf-Kommentar an der Funktion selbst).

   WARUM DIE BESTEHENDEN RIEGEL NICHT GRIFFEN: `_istBereichLabelKennung` und `_istModulfeldKennung`
   weisen eingebaute Bereichs-IDs korrekt ab — aber `_textsatzKennungBekannt` fragt VOR ihnen, ob
   die Kennung im Ab-Werk-Textsatz steht, und dort stehen `<eingebaut>.label` seit jeher. Die
   erste Klausel ist ein Freifahrtschein an allen Bereichsprüfungen vorbei.

   WARUM ES BIS ZUM SCHNITT FOLGENLOS WAR: eingebaute Bereiche trugen ihre Beschriftung als
   schlichte Zeichenkette; der eingetragene Wert wurde nie gelesen. Seit die Beschriftungen Getter
   über den Textsatz sind, wirkt er. Genau diesen Moment sagt der Kopf der Probe seit dem
   06.09.2026 voraus: „Der Riegel hält, solange eingebaute Beschriftungen keine Getter sind."

   WARUM HIER UND NICHT IM PRÜFER: `textsatzModulPruefen` trägt BEIDE Herkünfte — die Ab-Werk-Saat
   (eingebackenes Produkt-Sprachmodul) und das Modul aus der Depot-Datei. Die amtlichen englischen
   Beschriftungen der dreizehn eingebauten Bereiche kommen über die Saat und müssen weiter
   durchkommen; die Saat füllt `registry` direkt in `_textsatzAbWerkRegistrySeed`, VOR jedem Aufruf
   von `eintragen()`, und läuft darum nie durch diese Funktion — unabhängig von der
   Prüfstufen-Unterscheidung unten, die allein für das gilt, was durch `eintragen()` (Depot- und
   Vor-Depot-Module) kommt. Eine Sperre an der Kennungsform hätte die Übersetzungen mit erschlagen. */
function _eingebauteBereichsBeschriftungVerwerfen(geprueft, bestehendesFach, verifiziert) {
  // Nachtrag 18.09.2026 (Entscheidung zum heutigen Fund): die Sperre haengt an der PRUEFSTUFE,
  // nicht am Kanal. Ein Modul, dessen Signaturkette `modulEinlassen` tatsaechlich verifiziert hat
  // (`ungeprueft === false` — derselbe Marker, den der Kern schon fuer jedes andere Register
  // fuehrt), darf die Beschriftung eines eingebauten Bereichs setzen; ein unsigniertes oder nicht
  // verifiziertes Modul weiterhin nicht — genau der Fall, den U2-ADR-331s eigener Stolperdraht-Test
  // als „Angriffsmodul" baut (roh in `textsatzModule` geschrieben, ohne durch `modulEinlassen` zu
  // laufen: `ungeprueft` steht dort nie auf `false`). S. Vermerk an U2-ADR-331 fuer die Herleitung.
  if (verifiziert) return;
  if (!geprueft || !geprueft.texte) return;
  for (const kennung of Object.keys(geprueft.texte)) {
    const art = _BEREICH_ARTEN_OHNE_MODUL.find((a) => kennung.endsWith('.' + a));
    if (!art) continue;
    const id = kennung.slice(0, -(art.length + 1));
    if (BEREICH_IDS_EINGEBAUT.indexOf(id) < 0) continue;
    delete geprueft.texte[kennung];
    if (Array.isArray(geprueft.verworfene)) geprueft.verworfene.push({ kennung, grund: 'eingebauter-bereich' });
    /* NUR VERWERFEN GENÜGT NICHT — gemessen am 18.09.2026: ein Depot-Modul ERSETZT das Fach
       seiner Sprache vollständig, es mischt sich nicht hinein. Wer den Wert bloß herauslöscht,
       verwandelt die Kaperung in eine LÖSCHUNG: der eingebaute Bereich stünde danach ohne
       Beschriftung da (gemessen: leere Zeichenkette), und die amtliche englische Fassung wäre
       weg. Darum wird der Wert des bestehenden Fachs — beim ersten Überschreiben die Ab-Werk-
       Saat — ausdrücklich wieder eingesetzt. */
    if (bestehendesFach && Object.prototype.hasOwnProperty.call(bestehendesFach, kennung)) {
      geprueft.texte[kennung] = bestehendesFach[kennung];
    }
  }
}
function _textsatzModuleAusDepotAnmelden(d) {
  const ziel = d || (typeof data !== 'undefined' ? data : null);
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.textsatzModule)) ? ziel.textsatzModule : [], 'textsatzModule');
  // U2-ADR-363: die Registry startet NICHT leer, sondern mit der Ab-Werk-Saat — sonst verliert
  // jedes Depot ohne eigenes Textsatz-Modul beim naechsten Laden seine deutsche Sprache
  // (s. Kommentar an _textsatzAbWerkRegistrySeed). Depot-eigene Module (ueberschreiben=true,
  // Schleife gleich darunter) ersetzen ihr Fach trotzdem wie bisher.
  const registry = _textsatzAbWerkRegistrySeed(ziel);
  const konflikte = [];
  // U2-ADR-401 (11.09.2026, Auftrag „Achsen-Verriegelung") — je (sprache,rechtsraum) der
  // Anbieter, der das Fach in DIESEM Lauf zuletzt gefüllt hat. Frisch bei jedem Aufruf, wie bei
  // `_rechtsraumModuleAusDepotAnmelden`s `fachHerkunft` — sonst trüge ein zweiter Depot-Lauf die
  // Herkunft des ERSTEN noch mit. Bewusst NICHT für die Ab-Werk-Saat gesetzt (sie füllt `registry`
  // direkt in `_textsatzAbWerkRegistrySeed`, nie diese Map) — ein Depot-eigenes Modul, das die
  // Ab-Werk-Saat ersetzt, ist kein Widerspruch zwischen zwei ANBIETERN, sondern die gewollte
  // Rangfolge (Depot-eigen schlägt Ab-Werk, unverändert).
  const fachHerkunft = Object.create(null);
  let n = 0;
  // Trägt ein geprüftes Modul ins Register ein, sofern das [sprache][rechtsraum]-Fach noch frei
  // ist. `ueberschreiben` gilt nur für den ersten (Depot-)Durchlauf: mehrere depot-eigene Module
  // desselben Fachs dürfen sich wie bisher gegenseitig überschreiben (letztes gewinnt — DAS
  // ändert dieser Fix nicht, s. u.); im zweiten Durchlauf (Vor-Depot-Modul) NIE — ein
  // Depot-eigenes Modul geht immer vor.
  const herkunft = Object.create(null);
  const eintragen = (m, ueberschreiben) => {
    const vertrauen = _textsatzModulBelegtInfo(m);
    const _intern = _textsatzPruefstufeFuerSchutz(m);
    const geprueft = textsatzModulPruefen(m, _intern ? { vertrauenswuerdig: 'intern' } : (vertrauen ? { vertrauenswuerdig: 'signiert' } : undefined));
    if (!geprueft.gueltig) return;
    if (vertrauen) herkunft[m.sprache] = vertrauen;
    const rechtsraum = geprueft.rechtsraum || '';
    // Prüfstufe, nicht Kanal (18.09.2026, s. Kopf-Kommentar an der Funktion): `ungeprueft` ist
    // derselbe Marker, den `modulEinlassen` fuer jedes Register setzt — `false` nur, wenn die
    // Signaturkette tatsaechlich verifiziert wurde.
    // Schutz-Wagen S2 (04.10.2026): „verifiziert“ nur aus der Ladeprüfung (modulBelegGeprueft), nie aus dem Feld `ungeprueft`.
    const verifiziert = !!modulBelegGeprueft(m);
    _eingebauteBereichsBeschriftungVerwerfen(geprueft, registry[m.sprache] && registry[m.sprache][rechtsraum], verifiziert);
    const fachSchluessel = m.sprache + '/' + rechtsraum;
    const belegt = !!(registry[m.sprache] && registry[m.sprache][rechtsraum]);
    if (!ueberschreiben && belegt) return;
    /* U2-ADR-401, Fund aus der Achsen-Erhebung (11.09.2026): bis hierher überschrieb ein
       zweites depot-eigenes Modul DESSELBEN Fachs das erste lautlos — „letztes gewinnt", ohne
       dass jemand es hätte merken können. Sprache ist wie Branding eine exklusive Achse; anders
       als Branding stehen aber mehrere VERSCHIEDENE Fächer (z. B. 'de'/'' UND 'en'/'')
       legitim nebeneinander — Branding-Lösung (zweiter Einlass abweisen) passt hier NICHT, das
       Fach selbst bleibt einwertig, nicht das ganze Register. Der Widerspruch wird darum
       FESTGEHALTEN (`_letzteTextsatzKonflikte`, Muster wie bei Rechtsraum), WER gewinnt bleibt
       bewusst unverändert — ein Verhaltenswechsel hier bräuchte eine eigene Entscheidung, ob
       „zuerst" oder „zuletzt" für Sprache das Richtige ist, und das ist keine Messung mehr. */
    if (ueberschreiben && belegt) {
      const anbieter = (typeof m.anbieterId === 'string' && m.anbieterId.trim()) ? m.anbieterId.trim().toLowerCase() : null;
      const bestehenderAnbieter = fachHerkunft[fachSchluessel];
      if (bestehenderAnbieter != null && bestehenderAnbieter !== anbieter) {
        konflikte.push({ sprache: m.sprache, rechtsraum, behalten: bestehenderAnbieter, verworfen: anbieter });
      }
    }
    /* DIE REGELN REISEN AM TEXT-OBJEKT MIT, nicht daneben — und zwar NICHT AUFZAEHLBAR.
       `textLesen` liest diese Registry mit `[kennung]`; ein zusaetzlicher aufzaehlbarer
       Schluessel waere fuer jede Kennungssuche ein Treffer und wuerde als Text ausgeliefert.
       Ein zweites Register daneben zu fuehren waere die Alternative gewesen — und genau die
       Sorte Kopie, die auseinanderlaeuft. */
    /* WÄHRUNG NUR AUS DER SAAT (Schutz-Wagen S4): `regeln.waehrung` gilt nur von einem Modul, das
       ab Werk, mit der eigenen Auslieferung (Vor-Depot) oder nachgeprüft über die eigene Treuhand kam. Ein anderes Modul
       behält seine Texte und übrigen Regeln, verliert aber genau diese eine — benannt, nicht still. Eine Wahl der
       Erweiterung zählt hier nicht (sie ist eine Zustimmung zu Texten, keine Aussage über Geld). */
    _waehrungNurAusSaat(m, geprueft);
    Object.defineProperty(geprueft.texte, '_regeln', {
      value: geprueft.regeln || {}, enumerable: false, configurable: true,
    });
    // Schnitt Glied 4 (A469): EIN Fach je Rechtsraum, nicht nur je Sprache — `''` ist das Fach
    // für Module ohne erklärten Rechtsraum (der Normalfall, s. textsatzModulPruefen). Zwei
    // Module derselben Sprache, verschiedenen Rechtsraums, stehen jetzt NEBENEINANDER statt
    // sich zu überschreiben (Prüfstein 5).
    if (!registry[m.sprache]) registry[m.sprache] = Object.create(null);
    /* Selbst-Einlass-Sperre (04.10.2026): ein Modul, das nicht ab Werk ist, ersetzt das Fach — die Texte der
       Schutzliste übernimmt es aber nie (textsatzModulPruefen). Damit sie danach nicht fehlen, kommen sie aus dem
       Fach, das vorher dort stand — der Ab-Werk-Saat. */
    const _vorherFach = registry[m.sprache][rechtsraum];
    if (_vorherFach) {
      for (const k of Object.keys(_vorherFach)) {
        if (_istSchutzKennung(k) && !(k in geprueft.texte)) geprueft.texte[k] = _vorherFach[k];   // Schutz-Kennungen sind nie Prototyp-Namen
      }
    }
    registry[m.sprache][rechtsraum] = geprueft.texte;
    fachHerkunft[fachSchluessel] = (typeof m.anbieterId === 'string' && m.anbieterId.trim()) ? m.anbieterId.trim().toLowerCase() : null;
    n++;
  };
  for (const m of liste) eintragen(m, true);
  /* U2-ADR-189-Nachtrag ( 2, 02.09.2026, Fund CC: "Vor-Depot-Modul überlebt fremdes
     Depot nicht"): diese Funktion war bis hierher eine reine ZUWEISUNG aus `ziel.textsatzModule`
     — korrekt für die vier GESCHWISTER-Register (Bereichs-/Code-/Rechtsraum-/Institutionsarten-
     Module, U2-ADR-188), wo "folgt data ausschliesslich" die Sicherheitszusage GEGEN ein Leck
     IST. Für die Textsatz-Registry ist das zu eng: ein VOR dem Depot angedocktes Sprachmodul
     (`_vorDepotTextsatzModule`, App-Schale, nicht Depot-Inhalt) kommt nicht aus `data` und darf
     darum auch nicht verschwinden, nur weil `data` gerade auf ein Depot zeigt, das (wie JEDES
     normal in der deutschen App angelegte) kein eigenes Modul mitbringt. Die Unterscheidung:
     Übersetzungstexte sind App-Beschriftung, keine Bürgerinnen-Daten — U2-ADR-188s Leck-Sorge
     (ein PERSONENBEZOGENES Feld verlässt den Export im Klartext) betrifft sie nicht. Darum hier,
     NUR bei Textsatz, NUR ergänzend (Depot-eigenes Modul gewinnt immer, `ueberschreiben=false`),
     kein Rückbau der Zuweisungs-Regel für die anderen Register. */
  for (const m of _vorDepotTextsatzModule) eintragen(m, false);
  _TEXTSATZ_MODUL_REGISTRY = _rechtsraumTexteErgaenzen(registry);
  _TEXTSATZ_RUECKFALL_REGISTRY = _textsatzRueckfallRegistryBauen(ziel);
  _textsatzZusicherungHerkunft = herkunft;
  _letzteTextsatzKonflikte = konflikte;
  return n;
}
