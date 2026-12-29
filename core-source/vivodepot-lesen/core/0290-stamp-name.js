function stempelName(stempel) {
  if (!stempel) return '';
  if (stempel.eingabeDurchName && String(stempel.eingabeDurchName).trim()) return String(stempel.eingabeDurchName).trim();
  return akteurName(stempel.akteur) || '';
}
function liesUrheberschaft(sektorId, feldId) {
  const s = data && data.urheberschaft && data.urheberschaft[sektorId];
  const liste = s && s[feldId];
  return Array.isArray(liste) ? tiefKopie(liste) : [];
}
// Acting for another person: the stored word comes from the module, as in the kernel (23.12.2026).
const ACTING_PERSON = _tiefEingefroren(inhaltAusModul('acting-person', 'objekt'));
function actsForOther(entry) {
  const stored = entry && entry.eigenschaft;
  return !!stored && (ACTING_PERSON.storedValue ? stored === ACTING_PERSON.storedValue : stored !== 'selbst');
}
/* A sentence of the language module with its details: the module says where each one stands. The values go in once and are not read as templates. As in the kernel.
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
function _actingText(use, kind) {
  const texts = ACTING_PERSON[use] || {};
  const entry = _eigenerWert(texts, kind) || texts.ohne;
  return (entry && STRINGS[entry.satz]) || '';
}
function urheberschaftZeileHTML(sektorId, feldId) {
  const liste = (data && data.urheberschaft && data.urheberschaft[sektorId] && data.urheberschaft[sektorId][feldId]) || [];
  if (!liste.length) return '';
  const letzter = liste[liste.length - 1];
  // U2-ADR-017: eigene Identitäts-Namensfelder bleiben STILL (Spiegel der Bürger-App) — Selbst-
  // Stempel auf vorname/nachname zeigen kein „von [Name]". Unter Vollmacht bleibt sichtbar.
  if (bereichFeldHatRolle(sektorId, feldId, 'ankerNameFelder') && letzter.eigenschaft === 'selbst') return '';
  const name = stempelName(letzter);
  const forOther = actsForOther(letzter);
  const abweichend = forOther || (!!name && name !== aktuellerAnkerName());
  if (!abweichend) return '';
  const anzeige = name || STRINGS.urheberUnbekannt;
  const datum = datumKurz(letzter.zeitpunkt);
  return '<div class="feld-urheber">' +
    escapeHTML(satzMit(STRINGS.urheberVon, { name: anzeige })) +
    (forOther ? ' (' + escapeHTML(_actingText('mark')) + ')' : '') +
    (datum ? ' · ' + escapeHTML(datum) : '') + '</div>';
}

/* Wörtlicher Spiegel von `SITUATION_BEDINGUNGEN_ERLAUBT` im Kern (U2-ADR-341c) — ALLERLISTE,
   NICHT STREICHLISTE: ein Block trägt `bedingung: '<Name>'`, nur ein hier NAMENTLICH bekannter
   Name schaltet ihn frei. `todesfall-uebernahme`s bloecke-Getter im Kern baut den
   KI-Verfügungs-Block nur ein, wenn `_kiHatDaten()` wahr ist — das Template trägt ihn
   UNBEDINGT mit `bedingung` (sonst müsste der Erzeuger raten, ob
   „heute" die Bedingung gilt), und DIESE Stelle wertet sie zur LESE-Zeit gegen das Depot aus,
   das gerade offen ist. Ohne diese Auswertung sähe JEDE Leserin den Block, auch ohne eigene
   KI-Verfügung im Depot — ein Fehler in die andere Richtung als das Weglassen, das dieser
   ganze Auftrag schließt, aber derselbe Fehlertyp: Inhalt, der nicht zum Depot passt.
   `_kiSektorDatenLesen` spiegelt `_kiSektorDaten()` im Kern (vivodepot.html, Zeile ~40855):
   der KI-Datensatz wohnt an der Instrument-Zeile `vorsorge_instrumente[].typ==='ki-verfuegung'`,
   nicht mehr flach unter `verwaltung` (kiwiz-Umzug Schritt B, 25.07.2026) — dieselbe Stelle,
   aus der die Lese-App an anderer Stelle bereits liest (s. den `ki-fold`-Umzug oben in dieser
   Datei). */
function _kiSektorDatenLesen() {
  const ki = (_VORSORGE_ABLAUF_LESEN.motoren || {}).ki;
  return (ki && _vorsorgeZeilenLesen().find(r => r && instrumentTypeOf(r) === ki.typ)) || {};
}
// Umbauplan „Englisch vor v1": Präfix-Erkennung ('ki_') entfiel mit der Katalog-Umbenennung
// (kein gemeinsames Präfix mehr, s. _KI_ALT_ZU_NEU_LESEN) — Mitgliedschaft in der echten,
// deklarierten Feld-Id-Liste ersetzt sie, byte-gleicher Spiegel von _kiHatDaten() im Kern
// (dieselbe Ausschlusswirkung für verwaiste Alt-Schlüssel wie ki_verhalten_* inklusive, weil
// die nie unter den aktuellen Feld-Ids standen).
function _kiHatDatenLesen() {
  const d = _kiSektorDatenLesen();
  const liste = _vorsorgeListeDefLesen();
  const gueltig = new Set(((liste && liste.unterFelder) || []).map(u => u.id));
  return Object.keys(d).some(k => gueltig.has(k) && d[k] != null &&
    (Array.isArray(d[k]) ? d[k].length : String(d[k]).trim().length));
}
const SITUATION_BEDINGUNGEN_ERLAUBT_LESEN = Object.freeze({
  'ki-hat-daten': () => _kiHatDatenLesen(),
});
function _situationBedingungAuswertenLesen(name) {
  const f = SITUATION_BEDINGUNGEN_ERLAUBT_LESEN[name];
  return typeof f === 'function' && !!f();
}

/* ── Situations-Modell (faithful, read-only) ──────────────────────────────── */
/* Der Name eines Felds auf einer Anlass-Seite, aus derselben Stelle wie in der Bereichsseite: erst der Textsatz der aktiven Sprache
   (`<bereich>.<feld>.label`, bei einer Listenspalte `<bereich>.<liste>/<spalte>.label`, beim Personenregister der Stamm, den das Feld
   selbst nennt, wie im Kern), sonst die Beschriftung der Definition. Der Bereich daneben kommt aus `bereichNameLesen`. */
function _anlassFeldNameLesen(sektorId, feldKennung, qF) {
  const roh = (qF && qF.label) || feldKennung;
  if (typeof sektorId !== 'string' || typeof feldKennung !== 'string') return roh;
  const sel = _listenSelektorZerlegen(feldKennung);
  const kennung = sel ? sektorId + '.' + sel.listeId + '/' + sel.unterfeldId + '.label'
    : _feldKennungStammLesen(sektorId, feldKennung) + '.label';
  return _textLesenBekannt(kennung) || roh;
}
function situationModell(sitOrId) {
  // Eine Situation der Datei löst ihre Texte über den Textsatz auf; ein übergebenes Blatt-Objekt (Angehörigen-Blatt) trägt seinen Text selbst.
  const si = (typeof sitOrId === 'string') ? situationAufgeloestLesen(sitOrId) : sitOrId;
  if (!si) return null;
  const sitId = si.id;
  const eigeneDaten = (data && data.situationen && data.situationen[sitId]) || {};
  const rohBloecke = (si.bloecke || []).slice();
  const bloecke = [];
  for (const block of rohBloecke) {
    if (block.bedingung && !_situationBedingungAuswertenLesen(block.bedingung)) continue;
    const zeilen = [];
    for (const eintrag of (block.eintraege || [])) {
      /* ANG1: eine Quelle `sit:<id>` zieht ein INLINE-Anlass-Feld aus data.situationen[<id>] (z. B. der
         erb_*-Satz des Blatts „Behörden und Nachlass" aus `erbfall`) — Spiegel des Kerns
         (crossRefFeldUndRoh, Zweig `sit:`). Vorher fiel jeder solche Eintrag hier still weg: die
         Lese-App kannte nur Sektor-Quellen, 23 von 30 Einträgen dieses Blatts fehlten. Sensible
         Felder bleiben draußen, ein Ziel ohne Felddefinition entfällt (Weglassen, nicht Umbelegen). */
      if (eintrag && typeof eintrag.quelle === 'string' && eintrag.quelle.startsWith('sit:')) {
        const sid = eintrag.quelle.slice(4);
        const quellSit = situationAufgeloestLesen(sid);
        const inlineFeld = quellSit && (quellSit.bloecke || []).flatMap((b2) => b2.eintraege || [])
          .map((e2) => e2.feld).find((f2) => f2 && typeof f2 === 'object' && f2.id === eintrag.feld);
        if (!inlineFeld) continue;
        const rohSit = ((data && data.situationen && data.situationen[sid]) || {})[eintrag.feld];
        if (feldIstSensibel(inlineFeld, eintrag.quelle)) {
          if (feldEingetragen(inlineFeld, rohSit)) zeilen.push({ label: inlineFeld.label || eintrag.feld, wert: STRINGS.zurueckgehaltenVorhanden, quelle: quellSit.titel || sid, zurueckgehalten: true });
          continue;
        }
        zeilen.push({ label: inlineFeld.label || eintrag.feld, wert: _wertTextMenschlich(inlineFeld, rohSit, eintrag.quelle), quelle: quellSit.titel || sid });
        continue;
      }
      if (eintrag && eintrag.quelle) {
        const qS = SEKTOR_BY_ID[eintrag.quelle];
        // U2-ADR-089 Block 2: abgeleitete Instrument-Zeile (Record ODER Gate) statt Flachfeld.
        let qF, roh;
        const _sel = _listenSelektorZerlegen(eintrag.feld);
        if (typeof eintrag.feld === 'string' && eintrag.feld.startsWith(INSTRUMENT_ZEILE_PRAEFIX)) {
          const m = instrumentZeileModellLesen(eintrag.feld.slice(INSTRUMENT_ZEILE_PRAEFIX.length));
          qF = m.feld; roh = m.roh;
        } else if (_sel) {                                   // U2-ADR-096: Zeile waehlen, Unterfeld lesen
          const uf = _listenUnterfeldDef(eintrag.quelle, _sel.listeId, _sel.unterfeldId);
          const werte = listenUnterfeldRoh(eintrag.quelle, _sel.listeId, _sel.typWert, _sel.unterfeldId);
          qF = werte.length > 1 ? Object.assign({}, uf, { typ: 'text' }) : uf;
          roh = !werte.length ? undefined
              : (werte.length === 1 ? werte[0] : werte.map(v => _wertTextMenschlich(uf, v)).join(' · '));
        } else {
          qF = qS && qS.sektionen.flatMap(s2 => s2.felder || []).find(f => f.id === eintrag.feld);
          // A527-Nachtrag (27.08.2026): dieselbe Quelle wie sektorHTML — _sektorDatenFuerLesen
          // speist 'meine-menschen'.menschen aus dem echten Register (data.menschen[]), nicht aus
          // dem seit U2-ADR-022 toten Sektor-Feld. Ohne das zeigte "Einfach so" & Co. "nicht
          // hinterlegt", obwohl echte Personen im Register standen.
          roh = _sektorDatenFuerLesen(eintrag.quelle)[eintrag.feld];
        }
        // Befund 2 (12./13.08.2026), wortgleicher Spiegel des Kerns (crossRefFeldUndRoh-Aufrufer,
        // U2-ADR „Die Sensibel-Architektur" Zug 2): ein ECHTES Sektorfeld zieht sonst ungeprüft in
        // ein Situationsblatt, auch wenn dieselbe Feld-id im eigenen Bereich zurückgehalten wird.
        // Schnitt Glied 2/Etappe 2c — „Weglassen, nicht Umbelegen" (Spiegel des Kerns,
        // situationModell): ein Ziel ohne Felddefinition entfällt aus dem Blatt, statt mit
        // rohem feldId als Beschriftung zu erscheinen. Vorbeugend — W-9 findet heute keine
        // toten SITUATIONEN-Ziele; hier keine eigene Grundlinie, weil die Lese-App ihre eigene
        // SITUATIONEN-Definition führt (kein Import aus dem Kern).
        if (!qF) continue;
        if (qF && feldIstSensibel(qF, eintrag.quelle)) {
          if (feldEingetragen(qF, roh)) zeilen.push({ label: _anlassFeldNameLesen(eintrag.quelle, eintrag.feld, qF), wert: STRINGS.zurueckgehaltenVorhanden, quelle: bereichNameLesen(qS) || eintrag.quelle, zurueckgehalten: true });
          continue;
        }
        zeilen.push({ label: _anlassFeldNameLesen(eintrag.quelle, eintrag.feld, qF), wert: _wertTextMenschlich(qF || { typ: 'text' }, roh, eintrag.quelle), quelle: bereichNameLesen(qS) || eintrag.quelle });
      } else if (eintrag && eintrag.feld && typeof eintrag.feld === 'object') {
        const f = eintrag.feld;
        if (f.sensibel) {
          if (feldEingetragen(f, eigeneDaten[f.id])) zeilen.push({ label: f.label || f.id, wert: STRINGS.zurueckgehaltenVorhanden, quelle: '', zurueckgehalten: true });
          continue;
        }
        zeilen.push({ label: f.label || f.id, wert: _wertTextMenschlich(f, eigeneDaten[f.id]), quelle: '' });
      }
    }
    // Nachtrag (06.09.2026, todesfall-uebernahme-Auftrag): ein Block ohne eintraege ist
    // NICHT leer, wenn er einen hint trägt (real getroffen: alle sechs unbedingten
    // todesfall-uebernahme-Blöcke sind
    // reiner Anleitungstext, `eintraege: []`). Vorher fiel ein solcher Block hier lautlos raus —
    // derselbe Fehlertyp wie „Weglassen, nicht Umbelegen" oben, nur eine Ebene höher (der ganze
    // Block statt einer Zeile).
    if (zeilen.length || block.hint) bloecke.push({ titel: block.titel || '', zeilen, hint: block.hint || '' });
  }
  /* SIT1: die Dokumente, die dieses Blatt zeigt, nennt das Blatt der Vorlage (`dokumenttypen`) — die Lese-App
     kennt keine Zuordnung Typ → Blatt. Ein sensibles Dokument: Name und Freigabe-Satz, nie die Angaben. */
  const typen = si.dokumenttypen;
  if (Array.isArray(typen) && typen.length) {
    const dokZeilen = [];
    for (const d of ((data && Array.isArray(data.dokumente)) ? data.dokumente : [])) {
      if (!d || typen.indexOf(d.typ) < 0 || d.quelle === 'erkannt-abgelehnt') continue;
      const label = d.name || STRINGS.prueftermineNamenlos;
      if (d.sensibel) { dokZeilen.push({ label, wert: STRINGS.zurueckgehaltenVorhanden, quelle: '', zurueckgehalten: true }); continue; }
      dokZeilen.push({ label, wert: d.gueltigAb ? labelled(STRINGS.dokumentDatumLabel, datumKurz(d.gueltigAb)) : STRINGS.prueftermineOhneZeile, quelle: '' });
    }
    if (dokZeilen.length) bloecke.push({ titel: STRINGS.dokumentPanelTitel + (si.dokumenttypenVorschlag === true ? ' (' + STRINGS.vorschlagMarke + ')' : ''), zeilen: dokZeilen, hint: '' });
  }
  return { id: sitId, titel: si.titel, einfuehrung: si.einfuehrung || '', bloecke };
}

/* ── Notfall-Kern-Modell (faithful, read-only) ────────────────────────────── */
/* Die Erlaubnisliste kommt wie im Kern aus den Modulen card-* (23.12.2026), eingesetzt beim Bau in dieselbe Region. Alle Module
   gelten gemeinsam oder keines. Sonst zeigt die Sicht den Namen und die Notfallkontakte (Feld aus der Rolle `notfallKontakte` des
   eingebauten Bereichs) und sagt, dass sie unvollständig ist. Probe: tests/notfall-karte-module.test.js. */
/* AB_WERK_CARD:BEGIN */
const AB_WERK_CARD = Object.freeze([]);
/* AB_WERK_CARD:END */
const CARD_COMPLETE = ['fields', 'switches', 'default', 'recipient-sheet', 'relatives-view', 'places']
  .every((k) => { const t = AB_WERK_CARD.filter((m) => m && m.inhalt === 'card-' + k); return t.length === 1 && !!t[0].eintraege && Object.keys(t[0].eintraege).length > 0; })
  && AB_WERK_CARD.length === 6 && Array.isArray(AB_WERK_CARD.find((m) => m.inhalt === 'card-fields').eintraege);
const CARD_FIELDS = Object.freeze(CARD_COMPLETE ? AB_WERK_CARD.find((m) => m.inhalt === 'card-fields').eintraege.slice() : []);
// Texts of the card from the module `card`, as in the core.
const _CARD = Object.freeze(inhaltAusModul('card', 'objekt'));
function _cardText(name) { const t = _CARD.texts || {}, s = Object.prototype.hasOwnProperty.call(t, name) ? STRINGS[t[name]] : ''; return typeof s === 'string' ? s : ''; }
function _cardFields() {
  if (CARD_COMPLETE) return CARD_FIELDS;
  const orte = SEKTOREN.filter((b) => b.rollen && _CARD.role && (b.rollen[_CARD.role] || {}).feld);
  return orte.length === 1 ? [{ sektor: orte[0].id, feld: orte[0].rollen[_CARD.role].feld, gruppe: 'kopf', rang: 0, rolle: 'call' }] : [];
}
function shortenForCard(wert, max) {
  const s = String(wert);
  if (s.length <= max) return s;
  const schnitt = s.slice(0, max);
  const wortende = schnitt.lastIndexOf(' ');
  return (wortende > max * 0.6 ? schnitt.slice(0, wortende) : schnitt).replace(/[\s,;.:]+$/, '') + ' … ' + _cardText('moreInFile');
}
function cardModel() {
  const zeilen = [];
  for (const e of _cardFields()) {
    const sek = SEKTOR_BY_ID[e.sektor];
    // U2-ADR-096 §5a: Instrument-Felder ueber den Selektor, IMMER mit `genauEine`.
    const sel = _listenSelektorZerlegen(e.feld);
    let feld, roh;
    if (sel) {
      feld = _listenUnterfeldDef(e.sektor, sel.listeId, sel.unterfeldId);
      roh = listenUnterfeldRoh(e.sektor, sel.listeId, sel.typWert, sel.unterfeldId, { genauEine: true, nur: e.nur })[0];
    } else {
      feld = sek && sek.sektionen.flatMap(s => s.felder || []).find(f => f.id === e.feld);
      roh = ((data && data.sektoren[e.sektor]) || {})[e.feld];
    }
    if (!feld) continue;
    if (!feldEingetragen(feld, roh)) continue;
    if (e.nurWenn !== undefined && roh !== e.nurWenn) continue;   // wie im Kern: nur dieser Wert gehört auf die Karte
    if (e.nurMit && ((data && data.sektoren[e.sektor]) || {})[e.nurMit.feld] !== e.nurMit.wert) continue;
    // Wie im Kern: nurMitListe prüft ein Listen-Unterfeld derselben gewählten Zeile (genauEine wählt beide Male dieselbe Zeile).
    if (e.nurMitListe && sel && listenUnterfeldRoh(e.sektor, sel.listeId, sel.typWert, e.nurMitListe.unterfeld, { genauEine: true })[0] !== e.nurMitListe.wert) continue;
    let wert = _wertTextMenschlich(feld, roh);
    if (e.maxZeichen && typeof wert === 'string' && wert.length > e.maxZeichen) wert = shortenForCard(wert, e.maxZeichen);
    // 01.11.2026 (Nachtrag U2-ADR-497, Spiegel des Kerns): `label` bleibt die Eingabe-Beschriftung, `ausgabeLabel` ist die kurze für die Sicht.
    // Ein Feld über den Selektor (Ablageort einer Verfügung) trägt keine eigene kurze Beschriftung.
    const kurz = sel ? null : (_textLesenBekannt(e.sektor + '.' + e.feld + '.ausgabeLabel') || feld.ausgabeLabel);
    zeilen.push({ label: feld.label, ausgabeLabel: (typeof kurz === 'string' && kurz.trim()) ? kurz : feld.label, wert, sektor: e.sektor, feld: e.feld });
  }
  return zeilen;
}
/* Die Reihenfolge der Notfall-Sicht (01.11.2026), wortgleich zum Kern (cardRowsInOrder): oben die Angaben für die Behandlung,
   darunter die für die Verwaltung. Zeilen aus einem Klartext-Fund tragen kein `feld`; sie bleiben in ihrer Reihenfolge. */
// Gruppe und Rang nennt das Modul card-fields.
function _cardEntry(z) { return (z && _cardFields().find((e) => e.feld === z.feld)) || null; }
function cardRowGroup(z) { const e = _cardEntry(z); return (e && e.gruppe) || 'uebrig'; }
function cardRowsInOrder(zeilen) {
  const rang = (z) => { const e = _cardEntry(z); return e && typeof e.rang === 'number' ? e.rang : 99; };
  return zeilen.map((z, i) => [z, i]).sort((a, b) => (rang(a[0]) - rang(b[0])) || (a[1] - b[1])).map((x) => x[0]);
}
function cardRowLabel(z) {
  return String((z && (z.ausgabeLabel || z.label)) || '');
}
// Wie im Kern: Zahl und Einheit bleiben zusammen (geschütztes Leerzeichen); umbrochen wird bevorzugt nach „; “.
/* Zahl und Einheit bleiben zusammen. Kurzzeichen gelten in jeder Sprache; sie und die Wörter nennt
   das Inhalts-Modul `sprach-rahmen`, weitere Wörter die Sprachmodule (`regeln.einheitenwoerter`), alle geladenen zusammen, weil die Angabe einer Person nicht der Sprache der Oberfläche folgt. */
const _UNIT_SIGNS = Object.freeze(_SPRACH_RAHMEN.einheitenkurzzeichen || []);
let _einheitenRegel = { stand: null, re: null };
function _wertEinheitenRe() {
  const woerter = _einheitenwoerterAllerSprachen();
  const stand = woerter.join('|');
  if (_einheitenRegel.stand !== stand) {
    const alle = _UNIT_SIGNS.concat(woerter).map((w) => w.replace(/[.]/g, '\\.')).join('|') || '(?!)';   // without a sign or word nothing matches
    _einheitenRegel = { stand, re: new RegExp('(\\d(?:[.,]\\d+)?) (' + alle + ')(?![\\p{L}\\d])', 'gu') };
  }
  return _einheitenRegel.re;
}
function _einheitenwoerterAllerSprachen() {
  const alle = new Set(_SPRACH_RAHMEN.einheitenwoerter || []);
  const saetze = _abWerkTextsaetzeLesen().saetze;
  for (const r of Object.values(saetze).map((x) => x.regeln).concat(Object.values(_TEXTSATZ_MODUL_REGELN || {}))) {
    if (r && _einheitenwoerterGueltig(r.einheitenwoerter)) for (const w of r.einheitenwoerter) alle.add(w);
  }
  return [...alle];
}
function pdfWertEinheitGeschuetzt(text) {
  return String(text == null ? '' : text).replace(_wertEinheitenRe(), '$1\u00a0$2');
}

/* ════════════════════════════════════════════════════════════════════════
   FORMAT-ERKENNUNG (F-2) — inhaltsbasiert, ohne Endung zu vertrauen
   ──────────────────────────────────────────────────────────────────────── */
/* ══ DIE ANTWORT AUF EINE ANFRAGE LESEN (Kette, Auftrag 8, Zug 2 — 20.08.2026) ═════════════
   *Die Institution empfängt, ohne etwas zu installieren.* Diese Datei IST die Empfängerseite.

   OHNE NETZ. Alles läuft über `crypto.subtle` gegen Material, das entweder eingetippt
   (Einmalpasswort) oder als Datei geladen wird (privater Empfangsschlüssel). Eine
   Empfängerseite, die eine Verbindung braucht, ist für den Tresen einer Behörde wertlos —
   das ist die zweite Abbruchklausel des Auftrags, und sie trifft nicht zu.

   SPIEGEL, KEIN ZWEITER MECHANISMUS: dieselben Konstanten, dieselbe AAD-Bildung, dieselbe
   HKDF-`info` wie im Kern. Weicht eine davon ab, entschlüsselt nichts mehr — und das ist der
   Sinn: eine Empfängerseite, die etwas ANDERES öffnet als die Bürger-App verschlüsselt hat,
   wäre schlimmer als eine, die gar nichts öffnet. */
const ANTWORT_FORMAT_ID = 'vivodepot-antwort';
const ANTWORT_FORMAT_VERSION = 1;
const ANTWORT_VERFAHREN = Object.freeze(['einmalpasswort', 'schluesselpaar']);
const ANTWORT_ECDH_KURVE = 'P-256';
const ANTWORT_HKDF_INFO = 'vivodepot/antwort/v1';
