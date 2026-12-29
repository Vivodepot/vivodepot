/* FELD, UNTERFELD UND OPTION (Befund DATEI-BEREICH-FELD-EIGENSCHAFTEN, 11.10.2026). Der Prüfer kopiert ein Feld als Ganzes; ohne
   diese Listen ging jede Eigenschaft eines Feldes aus der Datei durch, und ein Feld mit der Marke `frist` setzte einen Termin in
   die Prüftermine des Depots. Für einen Bereich „aus der Datei“ bleibt je Ebene nur, was in einer geschlossenen Liste steht:
   was zeigt und Eingabe annimmt (Kennung, Typ, Beschriftungen, Optionen, Unterfelder, Eingabehilfen, die Art eines Verweises auf
   eine Stelle, damit er als Name lesbar bleibt) und was nur einschränkt (`sensibel`, `pflicht`, `keineZukunft`,
   `datumJahrMin`). Alles andere fällt, auch jede künftige Eigenschaft: Marken, Fristen, Prüf-Intervalle, Gültigkeitsvorschläge,
   Verweis-Zweck und Rolle, Quellen, Code-Listen, Ersetzungen, Sichtbarkeitsbedingungen (ihr Wegfall zeigt nur mehr). Ein Typ
   außerhalb der Typenliste wird als Text gezeigt, damit die Angabe lesbar bleibt. Jedes Wachsen einer Liste braucht ein Einzelwort;
   eine Probe schlägt an, und eine zweite, wenn eine neue Feld-Eigenschaft im Repo ohne Einordnung auftaucht. */
const _BEREICH_AUS_DATEI_ABSCHNITT = Object.freeze(['id', 'label', 'hint', 'felder']);
const _BEREICH_AUS_DATEI_FELD = Object.freeze(['id', 'typ', 'label', 'hint', 'beispiel', 'optionen', 'unterFelder', 'entitaet', 'eingabeTyp',
  'inputmode', 'vorschlaege', 'ebene', 'zusammenfassungFelder', 'nurAnzeige', 'nurMitWert', 'sensibel', 'pflicht', 'keineZukunft', 'datumJahrMin',
  'dosisAmChip',     // Dosis am Chip (U2-ADR-524), Einzelwort 01.12.2026: nur ein Wahrheitswert, der Knopf trägt Texte des Kerns
  'chipAngaben',     // Unterangaben am Chip (02.12.2026), Einzelwort 02.12.2026: nur Eingabe; Typen (datum, auswahl) und Optionen aus dem Template; Wort 17.12.2026: dazu ref auf die Mappe
  'ausText']);       // Text wird Liste (Schema 111), Einzelwort 13.12.2026: nur eine Zeichenkette, wirkt nur, wenn sie ein vorhandenes Unterfeld nennt
const _BEREICH_AUS_DATEI_UNTERFELD = Object.freeze(['id', 'typ', 'label', 'hint', 'beispiel', 'optionen', 'entitaet', 'eingabeTyp',
  'inputmode', 'vorschlaege', 'ebene', 'zusammenfassungFelder', 'unterdrueckeInZusammenfassungWennGesetzt', 'nurAnzeige', 'nurMitWert',
  'sensibel', 'pflicht', 'keineZukunft', 'datumJahrMin']);
const _BEREICH_AUS_DATEI_OPTION = Object.freeze(['wert', 'label']);
const _BEREICH_AUS_DATEI_FELDTYPEN = Object.freeze(['text', 'textarea', 'zahl', 'datum', 'auswahl', 'mehrfachauswahl', 'checkbox', 'liste',
  'hinweis', 'ref', 'refMehrfach']);
/* EIN VERWEIS IN EINEM BEREICH AUS DER DATEI WIRD NUR GELESEN. Ein Feld vom Typ `ref` oder `refMehrfach` zeigt den Namen und bietet
   keine Auswahl und kein Anlegen (`nurAnzeige`): so entsteht aus einem solchen Feld kein Eintrag in den Registern des Depots. Die
   Art des Verweises bleibt nur als `institution` stehen, weil ein Verweis auf eine Stelle sonst nicht als Name lesbar wäre
   (gemessen 11.10.2026); ein Verweis auf eine Person ist es ohne die Angabe, und ohne sie sieht ihn kein Sammler, der Verweise auf
   Personen im ganzen Depot sucht. Jede andere Art fällt. */
const _BEREICH_AUS_DATEI_ENTITAET = Object.freeze(['institution']);
const _BEREICH_AUS_DATEI_VERWEISTYPEN = Object.freeze(['ref', 'refMehrfach']);
function _nurAusListe(objekt, erlaubt) {
  const raus = {};
  for (const k of erlaubt) if (Object.prototype.hasOwnProperty.call(objekt, k)) raus[k] = objekt[k];
  return raus;
}
function _feldAusDateiSchlicht(feld, erlaubt) {
  if (!feld || typeof feld !== 'object' || Array.isArray(feld)) return feld;
  const raus = _nurAusListe(feld, erlaubt);
  if (typeof raus.typ === 'string' && _BEREICH_AUS_DATEI_FELDTYPEN.indexOf(raus.typ) < 0) raus.typ = 'text';
  if ('entitaet' in raus && _BEREICH_AUS_DATEI_ENTITAET.indexOf(raus.entitaet) < 0) delete raus.entitaet;
  if (_BEREICH_AUS_DATEI_VERWEISTYPEN.indexOf(raus.typ) >= 0) raus.nurAnzeige = true;
  if (Array.isArray(raus.optionen)) raus.optionen = raus.optionen.map((o) => ((o && typeof o === 'object' && !Array.isArray(o)) ? _nurAusListe(o, _BEREICH_AUS_DATEI_OPTION) : o));
  if (Array.isArray(raus.unterFelder)) raus.unterFelder = raus.unterFelder.map((u) => _feldAusDateiSchlicht(u, _BEREICH_AUS_DATEI_UNTERFELD));
  return raus;
}
function _bereichAusDateiSchlicht(kopie) {
  for (const k of _BEREICH_VERWEISE) delete kopie[k];
  if (Array.isArray(kopie.sektionen)) kopie.sektionen = kopie.sektionen.map((sek) => {
    if (!sek || typeof sek !== 'object' || Array.isArray(sek)) return sek;
    const raus = _nurAusListe(sek, _BEREICH_AUS_DATEI_ABSCHNITT);
    if (Array.isArray(raus.felder)) raus.felder = raus.felder.map((f) => _feldAusDateiSchlicht(f, _BEREICH_AUS_DATEI_FELD));
    return raus;
  });
  const merkmale = (Array.isArray(kopie.merkmale) ? kopie.merkmale : []).filter((m) => _BEREICH_AUS_DATEI_MERKMALE.indexOf(m) >= 0);
  if (merkmale.length) kopie.merkmale = merkmale; else delete kopie.merkmale;
  const roh = (kopie.rollen && typeof kopie.rollen === 'object' && !Array.isArray(kopie.rollen)) ? kopie.rollen : {};
  const eigeneSektionen = (Array.isArray(kopie.sektionen) ? kopie.sektionen : []).map((sek) => sek && sek.id).filter((x) => typeof x === 'string');
  const rollen = {};
  for (const k of _BEREICH_AUS_DATEI_SEKTIONS_ROLLEN) if (typeof roh[k] === 'string' && eigeneSektionen.indexOf(roh[k]) >= 0) rollen[k] = roh[k];
  for (const k of Object.keys(_BEREICH_AUS_DATEI_SPEICHER)) if (roh[k] === _BEREICH_AUS_DATEI_SPEICHER[k]) rollen[k] = roh[k];
  if (Object.keys(rollen).length) kopie.rollen = rollen; else delete kopie.rollen;
}
/* Die Bereichs-Objekte der Saat, die „aus der Datei“ gelten. `var` ohne Anfangswert: die Ab-Werk-Saat kann schon vor dieser Zeile
   laufen, und eine Zuweisung hier würfe ihre Menge weg. */
var _BEREICH_AUS_DATEI;
/* Die Kopie EINER Definition für die Saat; `ausDatei` sammelt die Kennungen, die nicht als ausgeliefert erkannt sind.
   Eine KOPIE, weil der Text-Sweep aufgelöste Sätze (etwa den Markennamen statt des Platzhalters) in die Feld-Objekte schreibt, die
   er bekommt: bekäme er die Objekte der Datei, stünde danach in der Mitschrift eine Definition, die kein Produkt so geschrieben hat.
   UNTER EINER EINGEBAUTEN KENNUNG GILT DER EIGENE KATALOG (Befund DATEI-HEBT-SENSIBEL-AUF-IN-PRO, 23.12.2026): eine dort nicht als
   ausgeliefert erkannte Definition wird nicht gesät (`null`) und als `reserviert` benannt; den ruhenden Bereich reicht
   `_sektorIndexNeuBauen` aus `_BEREICHE_NATIV_DEFINITIONEN` nach. Sonst hob eine Datei ohne die Marke `sensibel` das Zurückhalten auf.
   Führt das Produkt den Bereich selbst, benennt ihn der Prüfer; ohne Katalog (nacktes Gerüst) gibt es keine eigene Definition. */
function _mitschriftBereichFuerSaat(id, definition, ausDatei) {
  const kopie = JSON.parse(JSON.stringify(definition));
  if (_bereichsDefinitionAusgeliefert(definition)) return kopie;
  if (BEREICH_IDS_EINGEBAUT.indexOf(id) >= 0) {
    if (SEKTOREN.some((s) => s && s.id === id) || !_BEREICHE_NATIV_DEFINITIONEN[id]) return kopie;
    BEREICHS_MODUL_VERWORFEN.push({ id, grund: 'reserviert' });
    return null;
  }
  if (kopie && typeof kopie === 'object' && !Array.isArray(kopie)) _bereichAusDateiSchlicht(kopie);
  ausDatei[id] = true;
  return kopie;
}
function _mitschriftBereicheFuerSaat(module, ausDatei) {
  const raus = [];
  for (const m of (Array.isArray(module) ? module : [])) {
    if (!m || typeof m !== 'object' || !m.bereiche || typeof m.bereiche !== 'object' || Array.isArray(m.bereiche)) { if (m) raus.push(m); continue; }
    const bereiche = {};
    for (const id of Object.keys(m.bereiche)) {
      bereiche[id] = _mitschriftBereichFuerSaat(id, m.bereiche[id], ausDatei);
      if (bereiche[id] === null) delete bereiche[id];
    }
    if (Object.keys(bereiche).length) raus.push(Object.assign({}, m, { bereiche }));
  }
  return raus;
}
function _bereichModulAbWerkSeed(d) {
  /* VEREINIGUNG STATT RÜCKFALL (Zug 0, 09.09.2026).

     WAS HIER STAND UND WARUM ES FALSCH WAR. Die Funktion las `d.abWerkMitschrift.bereich`
     NUR, wenn `AB_WERK_BEREICH_QUELLEN` leer war (`if (!quelle.length)`). Das sah wie eine
     Rangfolge aus und war keine: es funktionierte ausschliesslich, SOLANGE die Konstante
     leer war. Ein Produkt, das seine Bereiche ab Werk mitbringt — also genau ein Pro —
     konnte die Mitschrift einer fremden Datei damit gar nicht mehr lesen. Die Zusicherung
     aus U2-ADR-398 („die Datei bringt alles mit") griff ausgerechnet für die Produkte
     nicht, für die sie gedacht war.

     DIE RANGFOLGE BLEIBT WÖRTLICH DIESELBE, sie wird nur erreichbar: hat das Programm das
     Modul, gewinnt das Programm; nur wenn es keines hat, gilt die Kopie aus der Datei. Der
     `gesehen`-Riegel setzt das um — erste ID gewinnt, spätere Stufen ergänzen nur.

     DIE SICHERHEITSGRENZE AUS STUFE 1 BLEIBT UNANGETASTET: `abWerk: true` gilt NUR für die
     eingebackene Konstante, die in der ausgelieferten Datei liegt. Mitschrift-Einträge
     stammen aus einer DEPOT-DATEI, also von aussen, und laufen mit `abWerk: false`.

     UND EIN ABGEWIESENER EINTRAG WIRD BENANNT, nicht still übersprungen — wörtlich
     gleichgezogen mit `_bereichsModuleAusDepotAnmelden` darunter, das denselben Fall schon
     immer als `doppelt-ab-werk` meldet. Ein Kaperungsversuch über die Mitschrift soll eine
     Spur hinterlassen. */
  if (!_BEREICH_AUS_DATEI) _BEREICH_AUS_DATEI = new WeakSet();
  const ergebnis = [];
  const gesehen = Object.create(null);
  const einspeisen = (quelle, ausKonstante, ausDatei) => {
    for (const roh of quelle || []) {
      const geprueft = bereichsModulPruefen(roh, { abWerk: ausKonstante });
      /* U2-ADR-186, hier nachgezogen (Stufe 2, 09.09.2026): die Saat warf das PRÜFERGEBNIS
         weg — `if (!geprueft.gueltig) continue;` ohne eine Zeile zu hinterlassen. Der
         Registry-Weg darunter hat genau diese Korrektur schon (s. seinen Kommentar); die
         Saat hatte sie nie.

         WAS DAS BEDEUTETE: eine Depot-Datei, deren Mitschrift eine reservierte ID mitbringt,
         wurde korrekt abgewiesen — der `reserviert`-Riegel greift, gemessen — aber der
         Versuch hinterliess KEINE SPUR. Der Prüfer erzeugt sie bereits
         (`verworfene: [{id, grund: 'reserviert'}]`); sie wurde nur nicht übernommen. Das
         traf nicht nur Kaperungsversuche, sondern JEDE aus einer Datei abgewiesene Struktur. */
      if (!geprueft.gueltig) {
        BEREICHS_MODUL_VERWORFEN.push({ herkunft: (roh && roh.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
        for (const v of (geprueft.verworfene || [])) BEREICHS_MODUL_VERWORFEN.push(v);
        continue;
      }
      for (const v of (geprueft.verworfene || [])) BEREICHS_MODUL_VERWORFEN.push(v);
      for (const b of geprueft.bereiche) {
        if (gesehen[b.id]) { BEREICHS_MODUL_VERWORFEN.push({ id: b.id, grund: 'doppelt-ab-werk' }); continue; }
        gesehen[b.id] = true;
        if (ausKonstante) _BEREICH_AUS_PRODUKT_KONSTANTE.add(b);
        else if (ausDatei && ausDatei[b.id]) _BEREICH_AUS_DATEI.add(b);
        ergebnis.push(b);
      }
    }
  };
  /* Schnitt (17.09.2026, DoD-Register-Umbau): BEREICH_QUELLEN_EINGEBAUT ("wohnen"/housing als
     einzige eingebaute Sonderquelle, Übergangsmuster seit U2-ADR-348) entfernt — housing kommt
     jetzt ohne Sonderweg über AB_WERK_BEREICH_QUELLEN, wie die anderen zwölf nativen Bereiche
     (tools/lib/vier-produkte.js modulPfade, s. dort). */
  einspeisen(AB_WERK_BEREICH_QUELLEN, true);
  let mitschrift = null;
  const mitschriftAusDatei = Object.create(null);
  try {
    if (d && Array.isArray(d.abWerkMitschrift && d.abWerkMitschrift.bereich)) mitschrift = _mitschriftBereicheFuerSaat(d.abWerkMitschrift.bereich, mitschriftAusDatei);
  } catch (_) { /* Mitschrift nicht lesbar, bleibt leer */ }
  einspeisen(mitschrift, false, mitschriftAusDatei);

  /* STUFE 4 (16.09.2026) — DIE BEREICHE AUS DEM MITGESCHRIEBENEN BEREICHSERSATZ.

     Ein Pro-Produkt bringt seine Bereiche nicht über `AB_WERK_BEREICH_QUELLEN`, sondern als
     `bereichsErsatz` am Bündel (zweites U2-ADR-421). Seit heute steht dieser Ersatz in der
     Mitschrift; hier wird er lesbar gemacht — sonst läge er in der Datei und bliebe stumm,
     was die Lücke nur verschöbe.

     NUR `neu`, NIE `ersetzt`: die Mitschrift kann BENENNEN, was ein anderes Produkt anlegte,
     sie darf aber nichts VERDRÄNGEN. Die 13 nativen Bereiche aus einer Datei heraus
     herauszunehmen, ist genau die Fähigkeit, die U2-ADR-348 hinter den Identitäts-Riegel
     gelegt hat („nur das eingebettete, signierte Bündel"). Die `ersetzt`-Liste reist darum
     zwar mit (nichts geht verloren, ein Pro-Produkt liest sie aus seiner eigenen Konstante),
     wird hier aber nicht angewandt. Für die Zusicherung genügt das: die Bürgerin, die Pro
     gekündigt hat, sieht ihre Pro-Sektoren NEBEN den privaten, mit Namen und Feldern — sie
     bekommt kein fremdes Produkt-Aussehen aus einer Datei aufgezwungen.

     `abWerk: false`, wie bei jedem Mitschrift-Eintrag: das kommt aus einer Depot-Datei. */
  let ersatzMitschrift = null;
  const ersatzAusDatei = Object.create(null);
  try {
    const e = d && d.abWerkMitschrift && d.abWerkMitschrift.bereichsErsatz;
    if (e && typeof e === 'object' && !Array.isArray(e) && e.neu && typeof e.neu === 'object' && !Array.isArray(e.neu)
        && Object.keys(e.neu).length) {
      /* `sprache` ist Pflicht, sobald ein Modul Beschriftungen trägt (`_modulSpracheGrund`) —
         ohne sie verwirft der Prüfer das ganze Modul mit `grund: 'sprache'`. Gemessen beim
         Bau, nicht vermutet. Die Sprache des Ersatzes ist die des Produkts, das ihn
         eingebacken hat: seine mitgeschriebene Sprache, sonst die eingebaute. */
      let sprache = TEXTSATZ_SPRACHE_EINGEBAUT;
      try {
        const s = d.abWerkMitschrift.sprache;
        if (s && typeof s.sprache === 'string' && s.sprache.trim()) sprache = s.sprache.trim();
      } catch (_) { /* bleibt beim eingebauten Wert */ }
      /* DAS LAUFENDE PRODUKT GEWINNT (Korrektur 16.09.2026, Code-Review M1).
         Die erste Fassung speiste JEDEN Bereich aus `neu` ein. Ein Pro-Produkt trägt dieselben
         Bereiche aber selbst — über seinen eigenen `bereichsErsatz` am Bündel, und die stehen
         im KATALOG (`SEKTOREN`), nicht in dieser Saat. Der `gesehen`-Riegel oben kennt nur die
         Saat, also sah er sie nicht: gemessen öffnete `pro-de` seine eigene Datei mit 14 statt
         7 Pro-Einträgen, jeder Bereich doppelt in der Navigation.

         Gefragt wird der KATALOG, nicht der Anzeige-Index (Vorhandensein ist eine Datenfrage):
         ein Bereich, den das laufende Produkt selbst kennt, kommt nicht noch einmal aus der
         Datei. Das ist dieselbe Rangfolge wie in den drei anderen Fächern, und es ist KEIN
         Verwurf — darum auch keine Zeile in BEREICHS_MODUL_VERWORFEN: das ist der Normalfall
         jeder Pro-Datei im Pro-Produkt, keine abgewiesene Struktur. */
      /* NUR DIE BEREICHE DES PRODUKTS, NICHT DIE EINGEBAUTEN: ein nativer Bereich im Katalog
         (`BEREICH_IDS_EINGEBAUT`) wird hier NICHT still übersprungen, sondern geht an den Prüfer,
         der ihn als `reserviert` BENENNT. Eine Datei, die unter `identity` eine Definition
         mitbringt, ist kein Normalfall, sondern ein Kaperungsversuch, und der soll eine Spur
         hinterlassen. Beim Bau dieser Korrektur gemessen: ohne diese Unterscheidung verschwand
         genau diese Spur. */
      const imKatalog = (id) => Array.isArray(SEKTOREN) && SEKTOREN.some((s) => s && s.id === id);
      const bereiche = {};
      for (const id of Object.keys(e.neu)) {
        if (imKatalog(id) && BEREICH_IDS_EINGEBAUT.indexOf(id) < 0) continue;
        /* Gesät wird jede; was nicht als ausgeliefert erkannt ist, gilt „aus der Datei“ (Kopie, wie beim Fach `bereich`). */
        bereiche[id] = _mitschriftBereichFuerSaat(id, e.neu[id], ersatzAusDatei);
        if (bereiche[id] === null) delete bereiche[id];
      }
      /* EIN Modul: der Prüfer benennt einen unzulässigen Eintrag einzeln und behält die übrigen
         (gemessen 16.09.2026 an einer echten pro-de-Datei mit einer Definition unter `identity`:
         sieben Pro-Bereiche bleiben, `identity` wird als `reserviert` benannt). */
      ersatzMitschrift = Object.keys(bereiche).length ? [{
        modulTyp: 'bereich', moduleVersion: 1, herkunft: 'mitschrift/bereichsErsatz',
        sprache, bereiche,
      }] : null;
    }
  } catch (_) { /* Mitschrift nicht lesbar, bleibt leer */ }
  einspeisen(ersatzMitschrift, false, ersatzAusDatei);

  /* STUFE 5 (Entscheidung 16.09.2026, U2-ADR-398) — DIE BEREICHE ALLER VIVODEPOT-PRODUKTE.

     Jede Datei öffnet in jedem Produkt, und alles muss drin sein. Eine Pro-Datei von VOR dem
     vierten Fach trägt ihre Pro-Werte, aber keine Definition der Pro-Bereiche; ein
     Privat-Produkt parkte die Werte darum in `bereicheVerwaist` und zeigte nichts. Die
     Definitionen existieren unverändert — in jedem Vivodepot-Bereichsersatz. Der Konfektionierer
     backt ihren `neu`-Teil darum in JEDES Produkt (`AB_WERK_BEREICHE_BEKANNT`).

     DRITTE QUELLE, NICHT ERSTE: das laufende Produkt gewinnt (Katalog), dann die Mitschrift
     der Datei (`gesehen`), erst dann diese Region. Nur `neu`, nie `ersetzt`, und keine
     eingebaute ID — dieselben Grenzen wie beim vierten Fach.

     NUR MIT WERTEN: ein Pro-Bereich erscheint in Privat nur, wenn die Datei dort Werte trägt —
     das Spiegelbild der ruhenden Bürger-Bereiche in Pro (U2-ADR-348). Ein Privat-Depot ohne
     Pro-Werte bleibt unverändert.

     BEIM SICHERN TRÄGT DIE DATEI SIE SELBST: fehlt das vierte Fach, schreibt diese Stufe die
     benutzten Definitionen hinein. Danach öffnet dieselbe Datei auch in einem Produkt, das die
     Region nicht (mehr) trägt.

     `abWerk: true`: die Region liegt in der ausgelieferten Datei, nicht in einem Depot. */
  let bekannt = null;
  try {
    const quelle = (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : null;
    if (quelle && quelle.neu && typeof quelle.neu === 'object' && d && typeof d === 'object') {
      const imKatalog = (id) => Array.isArray(SEKTOREN) && SEKTOREN.some((s) => s && s.id === id);
      const bereiche = {};
      for (const id of Object.keys(quelle.neu)) {
        if (gesehen[id] || imKatalog(id) || BEREICH_IDS_EINGEBAUT.indexOf(id) >= 0) continue;
        if (!_bereichTraegtWerteInDatei(d, id)) continue;
        bereiche[id] = quelle.neu[id];
      }
      if (Object.keys(bereiche).length) {
        bekannt = [{
          modulTyp: 'bereich', moduleVersion: 1, herkunft: 'vivodepot/bereiche-bekannt',
          sprache: TEXTSATZ_SPRACHE_EINGEBAUT, bereiche,
        }];
        if (!d.abWerkMitschrift || typeof d.abWerkMitschrift !== 'object') d.abWerkMitschrift = {};
        const fach = d.abWerkMitschrift.bereichsErsatz;
        if (!fach || typeof fach !== 'object' || !fach.neu || typeof fach.neu !== 'object') {
          d.abWerkMitschrift.bereichsErsatz = { modulTyp: 'bereichsErsatz', ersetzt: [], neu: JSON.parse(JSON.stringify(bereiche)) };
          /* Aus der eingebackenen Region des Produkts geschrieben: beim nächsten Anmelden in dieser Sitzung kein Verwurf. */
          for (const id of Object.keys(d.abWerkMitschrift.bereichsErsatz.neu)) _bereichsDefinitionVomProduktGeschrieben(d.abWerkMitschrift.bereichsErsatz.neu[id]);
        } else if (!Object.keys(fach.neu).length) {
          /* Ein Pro-Produkt schreibt die ersetzte Menge mit leerem `neu` ab Werk mit. Das Fach trägt dann keine Definition: sie
             kommt hierher, `ersetzt` bleibt, wie es ist. */
          fach.neu = JSON.parse(JSON.stringify(bereiche));
          for (const id of Object.keys(fach.neu)) _bereichsDefinitionVomProduktGeschrieben(fach.neu[id]);
        }
      }
    }
  } catch (_) { /* Region nicht lesbar, bleibt leer */ }
  einspeisen(bekannt, true);

  /* STUFE 6 (19.10.2026, Fix b zu PRO-AUSSCHNITT-OHNE-BEREICHSDEFINITION) — DIE BEREICHE DER BERUFSMODULE NUR BENENNEN.
     Eine Datei ohne Mitschrift (ein Ausschnitt von vor v935, die QR-Übergabe) trägt Werte aus einem Berufsmodul, das dieses
     Produkt nicht hat; ohne Definition stünden sie nirgends. Die Region AB_WERK_BEREICHE_BENENNEN bringt sie in Anzeigeform
     mit (nur der Produktbau füllt sie, öffentlich bleibt sie null). EINGESPEIST WIE EINE MITSCHRIFT AUS EINER DATEI, abWerk false, nie als Produkt-Konstante: ein
     Berufsmodul ab Werk in jedem Produkt hieße das gekaufte Modul ohne Kauf. Der Bereich erscheint darum nur mit Werten, zuletzt
     (das laufende Produkt, die Mitschrift und „neu“ gewinnen), gerahmt als aus der Datei. Je Modul die Sprache des Produkts, sonst
     die erste vorhandene. */
  let benennen = null;
  const benennenAusDatei = Object.create(null);
  try {
    const quelle = AB_WERK_BEREICHE_BENENNEN;   // vor seiner Zeile (TDZ) fängt das catch unten
    if (quelle && Array.isArray(quelle.module) && d && Object(d) === d) {
      const sprache = textsatzSpracheAktiv();
      const jeKennung = new Map();
      for (const m of quelle.module) {
        const def = m && m.bereiche;
        if (!def || Array.isArray(def) || Object(def) !== def) continue;
        for (const id of Object.keys(def)) {
          if (gesehen[id] || BEREICH_IDS_EINGEBAUT.indexOf(id) >= 0 || !_bereichTraegtWerteInDatei(d, id)) continue;
          const bisher = jeKennung.get(id);
          if (!bisher || (bisher.sprache !== sprache && m.sprache === sprache)) jeKennung.set(id, m);
        }
      }
      if (jeKennung.size) {
        benennen = [...jeKennung].map(([id, m]) => Object.assign({}, m, { bereiche: { [id]: m.bereiche[id] } }));
        for (const id of jeKennung.keys()) benennenAusDatei[id] = true;
      }
    }
  } catch (_) { /* Region nicht lesbar, bleibt leer */ }
  einspeisen(benennen, false, benennenAusDatei);
  return ergebnis;
}

/* Trägt die Datei Werte zu diesem Bereich — im Bereich selbst oder schon geparkt in
   `bereicheVerwaist` (dorthin räumt `_bereicheVerwaisteRetten` einen unbekannten Bereich)? */
function _bereichTraegtWerteInDatei(d, id) {
  const hatWert = (o) => !!o && typeof o === 'object'
    && Object.keys(o).some((k) => { const v = o[k]; return v != null && v !== '' && !(Array.isArray(v) && !v.length); });
  try {
    return hatWert(d && d.sektoren && d.sektoren[id]) || hatWert(d && d.bereicheVerwaist && d.bereicheVerwaist[id]);
  } catch (_) { return false; }
}

function _bereichsModuleAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.bereichsModule)) ? ziel.bereichsModule : [], 'bereichsModule');
  const registry = [];
  const herkunftById = Object.create(null);
  const abWerkDesProdukts = Object.create(null);
  const gesehen = Object.create(null);
  BEREICHS_MODUL_VERWORFEN.length = 0;
  let n = 0;
  for (const m of liste) {
    const geprueft = bereichsModulPruefen(m);
    /* U2-ADR-186 — die Protokoll-Zeile stand bislang HINTER dem `continue`: ein Modul, das die
       Strukturprüfung als Ganzes nicht bestand, hinterließ nicht einmal einen internen Eintrag,
       nur Stille. Jetzt zuerst benennen (Kennung + Grund, so weit vorhanden), dann erst
       überspringen — dieselbe Reihenfolge wie beim Doppel-Fall zwei Zeilen weiter unten. */
    if (!geprueft.gueltig) {
      BEREICHS_MODUL_VERWORFEN.push({ herkunft: (m && m.herkunft) || null, grund: geprueft.grund || 'ungueltig' });
      continue;
    }
    for (const v of geprueft.verworfene) BEREICHS_MODUL_VERWORFEN.push(v);
    for (const b of geprueft.bereiche) {
      // Zwei Module, dieselbe ID: der erste gewinnt. Der zweite wird BENANNT, nicht
      // stillschweigend übergangen — sonst sähe ein Kennungs-Zusammenstoss aus wie ein
      // Modul, das den Bereich gar nicht mitbringen wollte.
      if (gesehen[b.id]) { BEREICHS_MODUL_VERWORFEN.push({ id: b.id, grund: 'doppelt' }); continue; }
      gesehen[b.id] = true;
      // U2-ADR-296 (05.09.2026): `b` bleibt UNANGETASTET (s. Kommentar an
      // `_BEREICHS_MODUL_HERKUNFT`) — herkunft je Bereichs-ID lebt in der separaten Map.
      herkunftById[b.id] = m.herkunft || null;
      registry.push(b);
    }
    n++;
  }
  //, Ab-Werk-Rangfolge (08.09.2026) — Stufe 1 NACH der Bürgerin (Stufe 3) gemischt,
  // wie überall in der Rangfolge: eine ab-Werk-Bereichs-ID, die die Bürgerin bereits selbst
  // (kollidierend) trägt, verliert, wird aber wie jeder andere Doppel-Fall BENANNT, nicht still
  // übersprungen.
  for (const b of _bereichModulAbWerkSeed(ziel)) {
    if (gesehen[b.id]) { BEREICHS_MODUL_VERWORFEN.push({ id: b.id, grund: 'doppelt-ab-werk' }); continue; }
    gesehen[b.id] = true;
    herkunftById[b.id] = (_BEREICH_AUS_DATEI && _BEREICH_AUS_DATEI.has(b)) ? 'datei' : 'ab-werk';
    if (_BEREICH_AUS_PRODUKT_KONSTANTE.has(b)) abWerkDesProdukts[b.id] = true;
    registry.push(b);
  }
  _BEREICHS_MODUL_REGISTRY = registry;
  _BEREICHS_MODUL_HERKUNFT = herkunftById;
  _BEREICH_AB_WERK_DES_PRODUKTS = abWerkDesProdukts;
  _sektorIndexNeuBauen();
  // Schnitt-Fund (17.09.2026, -96/-4d): die alte bereichsErsatz-Route rief danach
  // _bereichsErsatzFelderLebendigMachen auf (Sektion/Feld/Unterfeld/Option-Getter) — die
  // modulPfade-Route hier tat das nie. Ohne diese Zeile bleibt f.label an jedem Feld
  // undefined, escapeHTML(undefined) stürzt beim Rendern ab. Kein zweiter Mechanismus:
  // dieselbe, bereits generische Funktion, liest nur SEKTOR_BY_ID[sektorId].
  for (const b of registry) _bereichsErsatzFelderLebendigMachen(b.id);
  return n;
}
