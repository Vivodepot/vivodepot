
// Schließt die Übergabe ab: hängt das Sub-Depot aus der aktiven Verwaltung aus.
// Bestätigter Einzelakt, NIE Nebenwirkung des Exports. Der verschlüsselte Umschlag
// bleibt unangetastet erhalten (Rettungs-Pfad). Wirft VOR jeder Mutation, wenn kein
// Sitzungs-Akteur die Handlung trägt — keine namenlose Übergabe.
/* ZWEI ABSICHTEN, NICHT EINE (27.07.2026, Posten 41).
   „Ich lege das Sub-Depot beiseite" und „ich gebe es ab" sind verschiedene
   Absichten mit verschiedenen Folgen. Bis heute waren sie EIN Vorgang:
   U2-ADR-003 baute das Beiseitelegen (Umschlag bleibt, Reaktivierung möglich),
   und die Sprache behauptete das andere — Parameter `{ empfaenger }`, Status
   `uebergeben-archiviert`, Audit-Eintrag `uebergabe-abgeschlossen`.

   Die `delegationsGeschichte` ist der Nachweis, auf den sich später jemand
   beruft. Sie behauptete eine Endgültigkeit, die es nicht gab: der Anker konnte
   allein reaktivieren, ohne Sub-Passwort und ohne dass die Empfängerin es
   erfährt. Ein Kanal zu ihr existiert nicht und kann nicht existieren —
   Vivodepot ist offline. Also ist das Aushängen der EINZIGE Ort, an dem die
   Entscheidung fallen kann.

   REIHENFOLGE, sicherheitskritisch: Datei ausgeben → Übergabe bestätigen lassen
   → DANN entfernen. Nie umgekehrt. Entfernt `abgeben` den Umschlag, während die
   Empfängerin die Datei nicht hat, ist das Depot weg. Die Bestätigung prüft
   darum etwas anderes als die Absichtsfrage: ob die Datei angekommen ist. */
function subDepotAushaengen(depotUUID, { empfaenger, absicht = 'beiseitelegen' } = {}) {
  if (!data) throw _keinDepotFehler();
  if (absicht !== 'beiseitelegen' && absicht !== 'abgeben') {
    throw _kennungsFehler('aushaengen-absicht-unbekannt', '', absicht);
  }
  const eintrag = verwalteterEintrag(depotUUID);
  if (!eintrag) throw _kennungsFehler('sub-depot-nicht-gefunden', STRINGS.subDepotNichtGefunden, depotUUID);
  if (!verwaltungAktiv(eintrag)) throw _kennungsFehler('sub-depot-archiviert', STRINGS.aushaengenBereitsArchiviert);

  const akteur = aktuellerSitzungsAkteur();
  if (!akteur) throw _kennungsFehler('kein-akteur', STRINGS.aushaengenOhneAkteur);

  const abgeben = absicht === 'abgeben';
  const zeitpunkt = new Date().toISOString();
  // Beiseitelegen: ausgegraut, Umschlag bleibt — der Weg aus U2-ADR-003.
  // Abgeben: der Umschlag verschwindet, und niemand kann zurück.
  eintrag.status = abgeben ? 'abgegeben' : 'uebergeben-archiviert';
  eintrag.archiviertAm = zeitpunkt;
  if (empfaenger != null && String(empfaenger).trim() !== '') eintrag.empfaenger = String(empfaenger).trim();
  if (abgeben) delete eintrag.umschlag;

  // Audit am Anker, anhängend, mit Person — nie überschreiben.
  // Die Art nennt jetzt, WELCHER der beiden Vorgänge es war. Vorher stand hier
  // `uebergabe-abgeschlossen` für beides — eine Behauptung, die für das
  // Beiseitelegen schlicht falsch war.
  if (!Array.isArray(eintrag.delegationsGeschichte)) eintrag.delegationsGeschichte = [];
  eintrag.delegationsGeschichte.push({
    art: abgeben ? 'abgegeben' : 'beiseitegelegt',
    zeitpunkt,
    initiiert_von: 'verwaltend',
    akteur: akteur.personId,                  // konkrete Person (Verweis auf data.menschen[])
    empfaenger: eintrag.empfaenger || '',
  });
  markiereUngespeichert(1);   // an der Quelle
  return eintrag;
}

/* ══ WIDERSPRUCH DER VERTRETENEN PERSON (28.09.2026, Verwahrung V3a) ════════════════════════════
   Die vertretene Person widerspricht der Verwaltung durch die haltende Person. Festgehalten, NIE gesperrt:
   Vivodepot dokumentiert, es entscheidet und berät nicht; eine Sperre griffe in die Pflichten einer Betreuerin ein
   (Produktentscheidung, Gegenlesung erteilt). Zwei Bedingungen, jede mit Probe (tests/widerspruch-vertretene-person.test.js):
   · SICHTBAR AN DER HANDLUNG: jeder Dialog, der für die Person exportiert, übergibt oder aushängt, zeigt offene
     Widersprüche vor der Bestätigung — über die EINE Stelle _widerspruchHinweisHTML.
   · NICHT STILL LÖSCHBAR: Entfernen setzt `entfernt` mit Person und Zeit und hängt einen Eintrag an
     delegationsGeschichte an; ein Eintrag verschwindet nie.
   Ort: am Anker-Eintrag (innerhalb der Verschlüsselung der Anker-Datei, außerhalb des Sub-Umschlags) — dort laufen alle
   Handlungen für die Person, ohne Sub-Passwort. „erklärt von" ist Pflicht: die Person selbst oder wer es weitergab.
   Der Selbstweg (die Person erfasst in ihrer eigenen Kopie, versiegelt im Umschlag) steht unten bei
   subDepotEigenenWiderspruchErfassen (WIDERSPRUCH-SELBSTWEG, 07.11.2026). */
function subDepotWiderspruchErfassen(depotUUID, { gegenstand, erklaertVon, weitergegebenDurch, wiedervorlageAm } = {}) {
  if (!data) throw _keinDepotFehler();
  const e = verwalteterEintrag(depotUUID);
  if (!e) throw _kennungsFehler('widerspruch-sub-depot-unbekannt', STRINGS.subDepotNichtGefunden);
  const g = String(gegenstand == null ? '' : gegenstand).trim();
  if (!g) throw _kennungsFehler('widerspruch-ohne-gegenstand', STRINGS.widerspruchOhneGegenstand);
  if (erklaertVon !== 'person-selbst' && erklaertVon !== 'weitergegeben') throw _kennungsFehler('widerspruch-ohne-erklaert-von', STRINGS.widerspruchOhneErklaertVon);
  const durch = String(weitergegebenDurch == null ? '' : weitergegebenDurch).trim();
  if (erklaertVon === 'weitergegeben' && !durch) throw _kennungsFehler('widerspruch-ohne-weitergeber', STRINGS.widerspruchOhneWeitergeber);
  const wv = (typeof wiedervorlageAm === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(wiedervorlageAm)) ? wiedervorlageAm : null;
  const akteur = aktuellerSitzungsAkteur();
  if (!akteur) throw _kennungsFehler('widerspruch-ohne-akteur', STRINGS.aushaengenOhneAkteur);
  if (!Array.isArray(e.widersprueche)) e.widersprueche = [];
  const eintrag = {
    id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
    erklaertAm: new Date().toISOString(), gegenstand: g, erklaertVon,
    weitergegebenDurch: erklaertVon === 'weitergegeben' ? durch : null,
    erfasstVon: akteur.personId, wiedervorlageAm: wv, bestaetigungErhalten: false,
  };
  e.widersprueche.push(eintrag);
  if (!Array.isArray(e.delegationsGeschichte)) e.delegationsGeschichte = [];
  e.delegationsGeschichte.push({ art: 'widerspruch-festgehalten', zeitpunkt: eintrag.erklaertAm, akteur: akteur.personId, widerspruchId: eintrag.id });
  markiereUngespeichert(1);   // an der Quelle
  return eintrag;
}
function subDepotWiderspruchEntfernen(depotUUID, widerspruchId) {
  if (!data) throw _keinDepotFehler();
  const e = verwalteterEintrag(depotUUID);
  const w = e && Array.isArray(e.widersprueche) ? e.widersprueche.find((x) => x.id === widerspruchId) : null;
  const selbst = (!w && e && Array.isArray(e.eigeneWiderspruecheSicht)) ? e.eigeneWiderspruecheSicht.find((x) => x && x.id === widerspruchId) : null;
  if (selbst) {
    // Der Eintrag der Person bleibt in ihrem Inhalt; am Anker steht, wer ihn wann aus der Anzeige genommen hat.
    if (!Array.isArray(e.eigeneWiderspruecheEntfernt)) e.eigeneWiderspruecheEntfernt = [];
    const schon = e.eigeneWiderspruecheEntfernt.find((x) => x && x.id === widerspruchId);
    if (schon) return schon;
    const ak = aktuellerSitzungsAkteur();
    if (!ak) throw _kennungsFehler('widerspruch-ohne-akteur', STRINGS.aushaengenOhneAkteur);
    const spur = { id: widerspruchId, am: new Date().toISOString(), von: ak.personId };
    e.eigeneWiderspruecheEntfernt.push(spur);
    if (!Array.isArray(e.delegationsGeschichte)) e.delegationsGeschichte = [];
    e.delegationsGeschichte.push({ art: 'widerspruch-entfernt', zeitpunkt: spur.am, akteur: ak.personId, widerspruchId, quelle: 'eigene-kopie' });
    markiereUngespeichert(1);
    return spur;
  }
  if (!w) throw _kennungsFehler('widerspruch-unbekannt', STRINGS.widerspruchUnbekannt);
  if (w.entfernt) return w;
  const akteur = aktuellerSitzungsAkteur();
  if (!akteur) throw _kennungsFehler('widerspruch-ohne-akteur', STRINGS.aushaengenOhneAkteur);
  const am = new Date().toISOString();
  w.entfernt = { am, von: akteur.personId };
  if (!Array.isArray(e.delegationsGeschichte)) e.delegationsGeschichte = [];
  e.delegationsGeschichte.push({ art: 'widerspruch-entfernt', zeitpunkt: am, akteur: akteur.personId, widerspruchId });
  markiereUngespeichert(1);
  return w;
}
function subDepotOffeneWidersprueche(eintrag) {
  const amAnker = (eintrag && Array.isArray(eintrag.widersprueche)) ? eintrag.widersprueche.filter((w) => w && !w.entfernt) : [];
  const entfernt = new Set(((eintrag && Array.isArray(eintrag.eigeneWiderspruecheEntfernt)) ? eintrag.eigeneWiderspruecheEntfernt : []).map((x) => x && x.id));
  const selbst = ((eintrag && Array.isArray(eintrag.eigeneWiderspruecheSicht)) ? eintrag.eigeneWiderspruecheSicht : [])
    .filter((w) => w && !entfernt.has(w.id))
    .map((w) => ({ id: w.id, erklaertAm: w.erklaertAm, gegenstand: w.gegenstand, erklaertVon: 'person-selbst', quelle: 'eigene-kopie',
      weitergegebenDurch: null, wiedervorlageAm: null }));
  return amAnker.concat(selbst);
}
/* ══ WIDERSPRUCH AUF DEM SELBSTWEG (07.11.2026, Befund WIDERSPRUCH-SELBSTWEG) ══════════════════════════════════════════════
   Die Person hält den Widerspruch in ihrer EIGENEN Kopie fest, mit ihrem eigenen Passwort (Selbstbedienung, U2-ADR-123). Er liegt
   in `eigeneWidersprueche` ihres verschlüsselten Inhalts und reist damit versiegelt mit jeder Datei — kein Feld außerhalb des
   Umschlags, keine neue Krypto. Der Anker zeigt ihn nach dem Öffnen als „erklärt von der Person selbst“ an (Sicht am Eintrag);
   Vivodepot ändert ihn nicht (subDepotNeuVersiegeln). Entfernen am Anker hinterlässt eine Spur am Anker; der Eintrag der Person
   bleibt in ihrem Inhalt. GRENZE: Kernregel, keine Kryptografie; einen Nachweis gegen Fälschung gäbe erst eine Signatur der
   Person. Das Fach eines Empfängerkreises öffnet `eigeneWidersprueche` nie (_empfaengerFaecherFuerSchreibweg). */
function _eigeneWiderspruecheNormalform(liste) {
  const rein = (Array.isArray(liste) ? liste : []).filter((w) => w && typeof w === 'object')
    .map((w) => ({ id: String(w.id == null ? '' : w.id), erklaertAm: String(w.erklaertAm == null ? '' : w.erklaertAm),
      gegenstand: String(w.gegenstand == null ? '' : w.gegenstand) }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return _kanonischJSON(rein);
}
function _eigeneWiderspruecheSichtSetzen(eintrag, liste) {
  if (!eintrag) return;
  const sicht = JSON.parse(_eigeneWiderspruecheNormalform(liste));
  // Ohne Widerspruch und ohne frühere Sicht bleibt der Eintrag unberührt (ein Altbestand öffnet unverändert).
  if (!sicht.length && !Object.prototype.hasOwnProperty.call(eintrag, 'eigeneWiderspruecheSicht')) return;
  eintrag.eigeneWiderspruecheSicht = sicht;
}
async function subDepotEigenenWiderspruchErfassen(umschlag, passwort, { gegenstand } = {}) {
  const g = String(gegenstand == null ? '' : gegenstand).trim();
  if (!g) throw _kennungsFehler('widerspruch-ohne-gegenstand', STRINGS.widerspruchOhneGegenstand);
  const r = await subDepotEntsiegeln(umschlag, passwort);           // wirft bei Falschpasswort — VOR jeder Mutation
  const inhalt = r.inhalt;
  if (_istNeuereFassung(inhalt)) _neuereFassungVerweigern();         // Versionstor: keine neuen Bytes für ein neueres Sub
  if (r.platz !== 0 || !r.masterKey) throw Object.assign(_kennungsFehler('fach-ausschnitt', STRINGS.subSelbstFachAusschnitt), { fachAusschnitt: true });
  if (!Array.isArray(inhalt.eigeneWidersprueche)) inhalt.eigeneWidersprueche = [];
  inhalt.eigeneWidersprueche.push({
    id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
    erklaertAm: new Date().toISOString(), gegenstand: g,
  });
  const fremd = _subFremdfelderGeprueft(umschlag, r.bindungBefund);
  const neu = await _depotV4Schreiben(inhalt, { hkdfKey: r.masterKey,
    pbkdf2Salt: base64ToBytes(umschlag.pbkdf2.salt), depotSalt: base64ToBytes(umschlag.depotSalt), depotUUID: umschlag.depotUUID }, fremd);
  return Object.assign(fremd, neu);   // depotUUID, Salze und Passwort bleiben — dieselbe Kopie, ein Eintrag mehr
}
const _WS_P = '<p role="note" class="widerspruch-warnung">';
function _widerspruchHinweisHTML(depotUUID) {
  // Im Sub-Kontext liegt `data` beim Sub-Depot; die Widersprüche stehen am Anker (_ankerData).
  const anker = _ankerData || data;
  const e = (anker && Array.isArray(anker.verwalteteDepots)) ? anker.verwalteteDepots.find((x) => x.depotUUID === depotUUID) : null;
  const offen = subDepotOffeneWidersprueche(e);
  if (!offen.length) return '';
  const name = (e && (e.inhaberin || e.bezeichnung)) || '';
  return offen.map((w) => _WS_P + escapeHTML(STRINGS.widerspruchHinweis
    .replaceAll('{name}', name).replace('{gegenstand}', w.gegenstand).replace('{datum}', datumKurz(w.erklaertAm))) + '</p>').join('');
}
function prueftermineWidersprueche(jetzt) {
  const liste = [];
  try {
    for (const e of (data && Array.isArray(data.verwalteteDepots)) ? data.verwalteteDepots : []) {
      for (const w of subDepotOffeneWidersprueche(e)) {
        if (!w.wiedervorlageAm) continue;
        const st = dokumentAmpel({ ablaufDatum: w.wiedervorlageAm }, jetzt);
        if (!st) continue;
        const name = e.inhaberin || e.bezeichnung || '';
        liste.push({
          id: 'widerspruch-' + w.id, name: STRINGS.widerspruchWiedervorlageName.replaceAll('{name}', name),
          hinweis: w.gegenstand, sektorId: '', istUebergabe: true, ereignisAnlaesse: [],
          stufe: st.stufe, text: st.text, faelligAm: w.wiedervorlageAm, ablaufDatum: w.wiedervorlageAm, tageBis: st.tageBis, aktualisiertAm: null,
        });
      }
    }
  } catch (err) { /* defensiv — eine Wiedervorlage darf das Prüfblatt nie brechen */ }
  liste.sort(_prueftermineSortierung);
  return liste;
}

/* ══ VORSORGE-ANWEISUNG AM SUB-DEPOT (31.10.2026, B16-ADR-052 Sub-Festlegung 4) ══════════════════════════
   Die Anker-Person hinterlegt optional, was mit dem Sub-Depot geschehen soll („Im Erbfall an …“), als Freitext.
   Ort: am Anker-Eintrag wie der Widerspruch — dort laufen Export und Aushängen, ohne Sub-Passwort. Jeder Dialog,
   der für die Person exportiert oder aushängt, zeigt sie oben, mit der Aufforderung, nach ihr zu verfahren — über
   die EINE Stelle _vorsorgeAnweisungHTML (Klassenprobe: tests/sub-depot-vorsorge-anweisung.test.js). Ein Prüftermin
   ist optional und gehört der Bürgerin; es gibt keinen berechneten Termin. Die Spur in delegationsGeschichte nennt
   Person und Zeit, nie den Text. Die Mitnahme in die ausgegebene Datei ist nicht gebaut (B16-ADR-052 „sichtbar“ gegen
   U2-ADR-432 „ein Format“, offen). */
function subDepotVorsorgeAnweisungSetzen(depotUUID, { text, pruefenAm } = {}) {
  if (!data) throw _keinDepotFehler();
  const e = verwalteterEintrag(depotUUID);
  if (!e) throw _kennungsFehler('vorsorge-anweisung-sub-depot-unbekannt', STRINGS.subDepotNichtGefunden);
  const t = String(text == null ? '' : text).trim();
  const akteur = aktuellerSitzungsAkteur();
  const am = new Date().toISOString();
  const von = akteur ? akteur.personId : null;
  if (!Array.isArray(e.delegationsGeschichte)) e.delegationsGeschichte = [];
  if (!t) {
    const hatte = !!e.vorsorgeAnweisung;
    e.vorsorgeAnweisung = null;
    if (hatte) e.delegationsGeschichte.push({ art: 'vorsorge-anweisung-entfernt', zeitpunkt: am, akteur: von });
    return null;
  }
  const pa = (typeof pruefenAm === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pruefenAm)) ? pruefenAm : null;
  e.vorsorgeAnweisung = { text: t, pruefenAm: pa, geaendertAm: am, geaendertVon: von };
  e.delegationsGeschichte.push({ art: 'vorsorge-anweisung-gesetzt', zeitpunkt: am, akteur: von });
  return e.vorsorgeAnweisung;
}
function _vorsorgeAnweisungHTML(depotUUID) {
  const e = verwalteterEintrag(depotUUID);
  const a = e && e.vorsorgeAnweisung;
  if (!a || !a.text) return '';
  return '<div data-vorsorge-anweisung role="note" class="hinweis-box">' +
    '<p><strong>' + escapeHTML(STRINGS.vorsorgeAnweisungAufforderung) + '</strong></p>' +
    '<p>' + escapeHTML(a.text).split('\n').join('<br>') + '</p></div>';
}
function prueftermineVorsorgeAnweisungen(jetzt) {
  const liste = [];
  try {
    for (const e of (data && Array.isArray(data.verwalteteDepots)) ? data.verwalteteDepots : []) {
      const a = e && e.vorsorgeAnweisung;
      if (!a || !a.pruefenAm || !verwaltungAktiv(e)) continue;
      const st = dokumentAmpel({ ablaufDatum: a.pruefenAm }, jetzt);
      if (!st) continue;
      const name = e.inhaberin || e.bezeichnung || '';
      liste.push({
        id: 'vorsorge-anweisung-' + e.depotUUID, name: STRINGS.vorsorgeAnweisungPruefenName.replaceAll('{name}', name),
        hinweis: a.text, sektorId: '', istUebergabe: true, ereignisAnlaesse: [],
        stufe: st.stufe, text: st.text, faelligAm: a.pruefenAm, ablaufDatum: a.pruefenAm, tageBis: st.tageBis, aktualisiertAm: null,
      });
    }
  } catch (err) { /* defensiv — ein Prüftermin darf das Prüfblatt nie brechen */ }
  liste.sort(_prueftermineSortierung);
  return liste;
}

// Nimmt ein übergeben-archiviertes Sub-Depot wieder in die aktive Verwaltung auf
// (Rettungs-Pfad, falls die Übergabe an die Empfänger-Person scheitert). Erst danach
// ist wieder ein Export möglich. Anhängender Audit-Eintrag mit Person, wo bekannt.
function subDepotReaktivieren(depotUUID) {
  if (!data) throw _keinDepotFehler();
  const eintrag = verwalteterEintrag(depotUUID);
  if (!eintrag) throw _kennungsFehler('sub-depot-nicht-gefunden', STRINGS.subDepotNichtGefunden, depotUUID);
  if (verwaltungAktiv(eintrag)) throw _kennungsFehler('sub-depot-schon-aktiv', STRINGS.reaktivierenSchonAktiv);
  /* ABGEGEBEN HEISST ABGEGEBEN (27.07.2026, Posten 41).
     Der Rettungs-Pfad oben gehört zum BEISEITELEGEN — er ist dort richtig und
     ausdrücklich gewollt. Beim ABGEBEN ist er der Verzicht, den die Bürgerin
     bewusst erklärt hat: „Danach können Sie es nicht mehr zu sich nehmen."
     Ohne diese Sperre wäre die zweite Absicht wirkungslos — der Anker holte
     sich das Depot allein zurück, und die Empfängerin erführe es nie, weil ein
     Kanal zu ihr nicht existiert (offline).
     Der Umschlag ist beim Abgeben ohnehin entfernt; die Sperre sagt es
     AUSDRÜCKLICH, statt es an einer fehlenden Eigenschaft scheitern zu lassen. */
  if (eintrag.status === 'abgegeben') {
    throw _kennungsFehler('sub-depot-abgegeben', STRINGS.reaktivierenAbgegeben);
  }

  const akteur = aktuellerSitzungsAkteur();
  eintrag.status = 'aktiv';
  if (!Array.isArray(eintrag.delegationsGeschichte)) eintrag.delegationsGeschichte = [];
  eintrag.delegationsGeschichte.push({
    art: 'wieder-aufgenommen',
    zeitpunkt: new Date().toISOString(),
    initiiert_von: 'verwaltend',
    akteur: akteur ? akteur.personId : null,
  });
  markiereUngespeichert(1);   // an der Quelle
  return eintrag;
}

/* ── Übergabe-Protokoll (U2-ADR-120) — EIGENSTÄNDIG neben verwalteteDepots/delegationsGeschichte ──
   Jede Weitergabe eines Dokuments an eine Gegenstelle, gleich auf welchem Weg — Export ODER
   Nachtrag (Zug 3). Anders als delegationsGeschichte (Sub-Depot-Verwaltung, ADR-068 v2 Klärung
   4–11) hat dieses Protokoll KEINE Beziehung zu einem verwalteten Sub-Depot; ein Empfänger kann
   irgendjemand sein (Arzt, Behörde, Angehörige), ohne dass je ein Sub-Depot für sie bestand. */
/* ── Vereinbarung am Übergabe-Eintrag: Bedingung, Ausweichbedingung, Stand, Annahme (Schema 82) ────
   Die BEDINGUNG trägt keinen Wortlaut. Sie nennt eine Kennung aus dem Bedingungskatalog und die Quelle,
   bei der der Vertrag steht — so ist es entschieden (16.09.2026): kein selbst geschriebener Text, kein
   übernommener Normtext ohne Erlaubnis. Die Prüfsumme bindet beides an den Eintrag: Auszug, Protokoll und
   eine spätere Annahme müssen dieselbe tragen, sonst meinen sie nicht dasselbe.
   Die ANNAHME ist die Gegenzeichnung der Stelle; sie wird hier nur in ihrer Form geprüft — Signatur und
   Zertifikat prüft der Einlass (derselbe Weg wie eine Anfrage, anfrageSignaturPruefen). */
const _BEDINGUNG_KENNUNG_MUSTER = _BEDINGUNGSKATALOG_KENNUNG_MUSTER;   // dieselbe Form wie im Katalog
function _bedingungKanonisch(kennung, quelle) {
  return JSON.stringify({ kennung: String(kennung), quelle: String(quelle) });
}
async function uebergabeBedingungPruefsumme(kennung, quelle) {
  const bytes = new TextEncoder().encode(_bedingungKanonisch(kennung, quelle));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
// REIN. Liefert die bereinigte Bedingung oder null. Wirft nie.
function uebergabeBedingungNormalisieren(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const kennung = typeof b.kennung === 'string' ? b.kennung.trim() : '';
  const quelle = typeof b.quelle === 'string' ? b.quelle.trim() : '';
  const pruefsumme = typeof b.pruefsumme === 'string' ? b.pruefsumme.trim().toLowerCase() : '';
  if (!_BEDINGUNG_KENNUNG_MUSTER.test(kennung)) return null;
  if (!/^https:\/\/[^\s]+$/.test(quelle)) return null;
  if (!/^[0-9a-f]{64}$/.test(pruefsumme)) return null;
  const aus = { kennung, quelle, pruefsumme };
  if (typeof b.katalog === 'string' && b.katalog.trim()) aus.katalog = b.katalog.trim();
  return aus;
}
/* Längengrenzen für Werte aus FREMDER Hand (Code-Review Teil C, C-1, 16.09.2026): die `stelle` einer Antwort
   landete sonst ungekappt im Depot, in der Begleitdatei und in jedem PDF-Anhang. Kappen hieße ändern, was die
   Stelle gesagt hat — darum wird verworfen und benannt, nicht gekürzt. */
const VEREINBARUNG_GRENZEN = Object.freeze({ stelle: 200, anbieterId: 200, jws: 8192 });
// REIN. Die Form einer Annahme — ob sie echt ist, entscheidet der Einlass, nicht diese Funktion.
function uebergabeAnnahmeNormalisieren(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const pruefsumme = typeof a.pruefsumme === 'string' ? a.pruefsumme.trim().toLowerCase() : '';
  const zeitpunkt = typeof a.zeitpunkt === 'string' ? a.zeitpunkt.trim() : '';
  const stelle = typeof a.stelle === 'string' ? a.stelle.trim() : '';
  if (!/^[0-9a-f]{64}$/.test(pruefsumme) || !stelle || isNaN(Date.parse(zeitpunkt))) return null;
  if (stelle.length > VEREINBARUNG_GRENZEN.stelle) return null;
  if (typeof a.anbieterId === 'string' && a.anbieterId.trim().length > VEREINBARUNG_GRENZEN.anbieterId) return null;
  if (typeof a.jws === 'string' && a.jws.trim().length > VEREINBARUNG_GRENZEN.jws) return null;
  const aus = { stelle, zeitpunkt, pruefsumme, geprueft: a.geprueft === true };
  if (typeof a.anbieterId === 'string' && a.anbieterId.trim()) aus.anbieterId = a.anbieterId.trim();
  if (typeof a.jws === 'string' && a.jws.trim()) aus.jws = a.jws.trim();
  return aus;
}

/* Der Stand einer Vereinbarung. `ohne-vereinbarung`: die Person hat trotzdem herausgegeben, ohne dass eine
   Bedingung angenommen wurde — das steht im Protokoll, statt still zu fehlen. */
const UEBERGABE_VEREINBARUNG_STAENDE = Object.freeze(['angeboten', 'angenommen', 'abgelehnt', 'ohne-vereinbarung']);
/* REIN. Liefert die bereinigte Vereinbarung oder null. Die Regeln sind die, die eine spätere Gegenzeichnung
   braucht, gleich in welcher Reihenfolge:
     · angeboten wird mindestens die bevorzugte Bedingung; die Ausweichbedingung ist optional und nie dieselbe;
     · `angenommen` braucht die Annahme UND die Angabe, welche der beiden angenommen wurde — und die Prüfsumme
       der Annahme muss genau die dieser Bedingung sein (sonst hat die Stelle etwas anderes angenommen);
     · `angeboten`, `abgelehnt`, `ohne-vereinbarung` tragen KEINE Annahme;
     · `freigabe` sagt, wer den Auszug freigegeben hat: `annahme` (geprüfte Annahme) oder `person` (ihr Ja auf
       „Ohne vereinbarte Bedingung weitergeben?"). Eine UNGEPRÜFTE Annahme gibt nie von selbst frei — bei ihr ist
       nur `person` zulässig, und das Protokoll zeigt „Annahme ungeprüft" (Entscheidung vom 16.09.2026). */
function uebergabeVereinbarungNormalisieren(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const angebot = (v.angebot && typeof v.angebot === 'object') ? v.angebot : null;
  const bevorzugt = angebot ? uebergabeBedingungNormalisieren(angebot.bevorzugt) : null;
  if (!bevorzugt) return null;
  const ausweich = (angebot.ausweich == null) ? null : uebergabeBedingungNormalisieren(angebot.ausweich);
  if (angebot.ausweich != null && !ausweich) return null;
  if (ausweich && ausweich.pruefsumme === bevorzugt.pruefsumme) return null;
  const status = UEBERGABE_VEREINBARUNG_STAENDE.includes(v.status) ? v.status : null;
  if (!status) return null;
  const aus = { angebot: { bevorzugt, ausweich }, status, angenommen: null, annahme: null };
  if (typeof angebot.zeitpunkt === 'string' && !isNaN(Date.parse(angebot.zeitpunkt))) aus.angebot.zeitpunkt = angebot.zeitpunkt;
  if (status === 'angenommen') {
    const welche = v.angenommen === 'ausweich' ? ausweich : (v.angenommen === 'bevorzugt' ? bevorzugt : null);
    const annahme = uebergabeAnnahmeNormalisieren(v.annahme);
    if (!welche || !annahme || annahme.pruefsumme !== welche.pruefsumme) return null;
    aus.angenommen = v.angenommen;
    aus.annahme = annahme;
  } else if (v.annahme != null) {
    return null;
  }
  if (v.freigabe != null) {
    if (v.freigabe !== 'annahme' && v.freigabe !== 'person') return null;
    if (v.freigabe === 'annahme' && !(status === 'angenommen' && aus.annahme.geprueft)) return null;
    if (v.freigabe === 'person' && !(status === 'ohne-vereinbarung' || (status === 'angenommen' && !aus.annahme.geprueft))) return null;
    aus.freigabe = v.freigabe;
  } else if (status === 'ohne-vereinbarung') {
    aus.freigabe = 'person';
  }
  /* Eine Ablehnung bleibt stehen, auch wenn die Person danach ohne Vereinbarung weitergibt — „eine Ablehnung
     steht im Protokoll" (Produktentscheidung, 16.09.2026) gilt über den Statuswechsel hinaus. */
  if (v.ablehnung != null) {
    const ab = v.ablehnung;
    if (!(status === 'abgelehnt' || status === 'ohne-vereinbarung') || !ab || typeof ab !== 'object') return null;
    const stelle = typeof ab.stelle === 'string' ? ab.stelle.trim() : '';
    if (!stelle || stelle.length > VEREINBARUNG_GRENZEN.stelle || typeof ab.zeitpunkt !== 'string' || isNaN(Date.parse(ab.zeitpunkt))) return null;
    aus.ablehnung = { stelle, zeitpunkt: ab.zeitpunkt, geprueft: ab.geprueft === true };
  }
  // Eine Freigabe gilt für EINE Ausgabe; danach trägt der Eintrag, wann sie verbraucht wurde.
  if (v.ausgegebenAm != null) {
    if (!aus.freigabe || typeof v.ausgegebenAm !== 'string' || isNaN(Date.parse(v.ausgegebenAm))) return null;
    aus.ausgegebenAm = v.ausgegebenAm;
  }
  return aus;
}

/* ══ DIE FESTLEGUNG DER PERSON ═════════════════════════════════════════════════════════════════════
   Eine Einstellung, keine Frage je Ausgabe (Entscheidung vom 16.09.2026): ohne Festlegung laufen alle Ausgaben wie
   heute, ohne Rückfrage. Mit Festlegung gilt „erst vereinbaren, dann der Auszug" für jede Weitergabe. */
function bedingungFestlegungNormalisieren(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const bevorzugt = uebergabeBedingungNormalisieren(f.bevorzugt);
  if (!bevorzugt) return null;
  const ausweich = f.ausweich == null ? null : uebergabeBedingungNormalisieren(f.ausweich);
  if (f.ausweich != null && !ausweich) return null;
  if (ausweich && ausweich.pruefsumme === bevorzugt.pruefsumme) return null;
  return { bevorzugt, ausweich };
}
// Three states, not two: nothing stored (both empty), readable (`terms`), stored but not readable. The last one never counts as "nothing stored".
function _storedTerms() {
  const stored = data ? data.bedingungFestlegung : null, terms = bedingungFestlegungNormalisieren(stored);
  return { terms, unreadable: stored != null && !terms };
}
/* Kennt der geltende Katalog diese gespeicherte Bedingung? Kennung und Quelle zusammen: dieselbe Kennung mit anderer Quelle ist eine andere
   Bedingung (die Prüfsumme bindet beide). */
function _bedingungImKatalog(b) {
  return bedingungskatalog().eintraege.some((e) => e.kennung === b.kennung && e.quelle === b.quelle);
}
// Setzt die Festlegung aus zwei Katalog-Kennungen; `null` als bevorzugte Kennung hebt sie auf. Statt einer Kennung darf eine schon
// gespeicherte Bedingung stehen: sie bleibt, wie sie ist, auch wenn der geltende Katalog sie nicht (mehr) kennt.
async function bedingungFestlegen(bevorzugtKennung, ausweichKennung) {
  if (!data) throw _keinDepotFehler();
  if (bevorzugtKennung == null || bevorzugtKennung === '') {
    const hatte = 'bedingungFestlegung' in data;
    delete data.bedingungFestlegung;
    if (hatte) markiereUngespeichert(1);
    return null;
  }
  const katalog = bedingungskatalog();
  const aus = async (kennung) => {
    if (kennung.kennung) return kennung;   // gespeicherte Bedingung; bedingungFestlegungNormalisieren prüft ihre Form
    const e = katalog.eintraege.find(x => x.kennung === kennung);
    if (!e) throw _kennungsFehler('bedingung-nicht-im-katalog', STRINGS.bedingungNichtImKatalog);
    const b = { kennung: e.kennung, quelle: e.quelle, pruefsumme: await uebergabeBedingungPruefsumme(e.kennung, e.quelle) };
    if (katalog.herkunft) b.katalog = katalog.herkunft;
    return b;
  };
  const f = bedingungFestlegungNormalisieren({
    bevorzugt: await aus(bevorzugtKennung),
    ausweich: (ausweichKennung == null || ausweichKennung === '') ? null : await aus(ausweichKennung),
  });
  if (!f) throw _kennungsFehler('bedingung-gleich', STRINGS.bedingungGleichFehler);
  data.bedingungFestlegung = f;
  markiereUngespeichert(1);
  return f;
}

/* ══ ANGEBOT UND ANTWORT, OFFLINE (MyTerms v1-Schnitt, Teil D, 16.09.2026) ══════════════════════════════
   Ausgerichtet am IETF-Entwurf draft-curtis-myterms-00 (informational, abgelaufen 30.07.2026), NICHT kompatibel
   behauptet: Feldnamen `agreementId`, `created`, `signature { version, id, signedOn, type, jws }` übernommen;
   eigenes Präfix statt MTRS/MTDS, weil die Nutzlast keine URL ist; kein Abruf, keine DID — der Schlüssel der
   Stelle kommt aus ihrem Vivodepot-Zertifikat, geprüft gegen den eingebauten Anker (dieselbe Kette wie eine
   Anfrage, `anfrageSignaturPruefen`). Abweichungstabelle: interne Vorlage „MyTerms v1-Schnitt", §3 Teil D. */
const VEREINBARUNG_PRAEFIX = 'VDVB1:';
const _VEREINBARUNG_ART_ANGEBOT = 'vivodepot-vereinbarung-angebot';
const _VEREINBARUNG_ART_ANTWORT = 'vivodepot-vereinbarung-antwort';

// REIN. Das Angebot, das die Person der Stelle gibt — nur Kennungen, Quellen und Prüfsummen, kein Depot-Inhalt.
function vereinbarungAngebotErzeugen(eintrag) {
  const v = eintrag && uebergabeVereinbarungNormalisieren(eintrag.vereinbarung);
  if (!v || v.status !== 'angeboten') throw _kennungsFehler('vereinbarung-kein-angebot');
  const bed = (b) => b ? { kennung: b.kennung, quelle: b.quelle, pruefsumme: b.pruefsumme } : null;
  const zeit = Date.parse(v.angebot.zeitpunkt || eintrag.zeitpunkt);
  return {
    art: _VEREINBARUNG_ART_ANGEBOT, version: 1,
    agreementId: eintrag.kennung,
    created: Math.floor((isNaN(zeit) ? Date.now() : zeit) / 1000),
    bevorzugt: bed(v.angebot.bevorzugt),
    ausweich: bed(v.angebot.ausweich),
  };
}
// Datei und QR tragen denselben Text: Präfix + base64url(JSON).
function vereinbarungAlsText(objekt) { return VEREINBARUNG_PRAEFIX + _jwsB64uFromString(JSON.stringify(objekt)); }
// Nimmt den QR-Text oder den Dateiinhalt (JSON). Liefert das Objekt oder null — nie ein erfundenes.
function vereinbarungAusText(text) {
  let t = String(text == null ? '' : text).trim();
  if (t.indexOf(VEREINBARUNG_PRAEFIX) === 0) {
    try { t = _jwsB64uToString(t.slice(VEREINBARUNG_PRAEFIX.length).trim()); } catch (e) { return null; }
  }
  try {
    const o = JSON.parse(t);
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : null;
  } catch (e) { return null; }
}

/* Die Antwort der Stelle prüfen — wörtlicher Spiegel von anfrageSignaturPruefen: Zertifikat gegen Anker,
   Signatur gegen den Schlüssel AUS dem Zertifikat, dann lesbar gegen signiert. Ohne Zertifikat: nicht
   verworfen, aber `geprueft: false` — und eine ungeprüfte Annahme gibt nie von selbst frei. */
async function vereinbarungAntwortPruefen(umschlag, opts) {
  const raus = { geprueft: false, grund: null, detail: null, anbieterId: null, anbieterName: null };
  const u = (umschlag && typeof umschlag === 'object') ? umschlag : {};
  const jws = u.signature && typeof u.signature.jws === 'string' ? u.signature.jws : null;
  if (!u.zertifikat || !jws) { raus.grund = 'ohne-zertifikat'; return raus; }
  let cert = null;
  try { cert = await verifiziereProviderCredential(String(u.zertifikat), opts); }
  catch (e) { raus.grund = 'zertifikat-fehler'; raus.detail = String((e && e.message) || e); return raus; }
  if (!cert || !cert.gueltig) { raus.grund = 'zertifikat-ungueltig'; raus.detail = (cert && cert.grund) || ''; return raus; }
  let tv = null;
  try { tv = await _verifiziereTemplateSignatur(cert.nutzlast, jws, opts); }
  catch (e) { raus.grund = 'signatur-fehler'; raus.detail = String((e && e.message) || e); return raus; }
  if (!tv || !tv.gueltig) { raus.grund = 'signatur-ungueltig'; raus.detail = (tv && tv.grund) || ''; return raus; }
  if (_kanonischJSON(tv.nutzlast) !== _kanonischJSON(u.antwort)) { raus.grund = 'antwort-abweichung'; return raus; }
  const cs = tv.anbieter || {};
  raus.geprueft = true;
  raus.anbieterId = cs.anbieterId || null;
  raus.anbieterName = cs.anbieterName || null;
  return raus;
}

/* Die Antwort an den Eintrag binden. Ergebnis:
     angenommen — und `frei: true` nur bei geprüfter Annahme; ungeprüft führt zur Frage an die Person;
     abgelehnt  — steht im Protokoll, gibt nichts frei;
     abgewiesen — die Antwort passt nicht (fremde Prüfsumme, anderes Angebot, kein offenes Angebot,
                  unterschriebener Text weicht ab); der Eintrag bleibt, wie er war. */
async function vereinbarungAntwortAnwenden(umschlag, opts) {
  const abgewiesen = (grund) => ({ ergebnis: 'abgewiesen', grund, frei: false, kennung: null });
  const u = (umschlag && typeof umschlag === 'object') ? umschlag : null;
  const a = u && u.antwort;
  if (!a || a.art !== _VEREINBARUNG_ART_ANTWORT) return abgewiesen('keine-antwort');
  if (!data || !Array.isArray(data.uebergabeProtokoll)) return abgewiesen('kein-angebot');
  const eintrag = data.uebergabeProtokoll.find(e => e && e.kennung === a.agreementId);
  const v = eintrag && uebergabeVereinbarungNormalisieren(eintrag.vereinbarung);
  if (!v || v.status !== 'angeboten') return abgewiesen('kein-angebot');
  const pruef = await vereinbarungAntwortPruefen(u, opts);
  // Eine Signatur, die da ist und nicht trägt, ist schlimmer als keine: dann hat jemand etwas verändert.
  if (!pruef.geprueft && pruef.grund !== 'ohne-zertifikat') return abgewiesen(pruef.grund);
  const stelle = String(pruef.anbieterName || a.stelle || '').trim();
  const zeitpunkt = (u.signature && Number.isFinite(u.signature.signedOn))
    ? new Date(u.signature.signedOn * 1000).toISOString() : new Date().toISOString();
  if (!stelle) return abgewiesen('stelle');
  // C-1: benannt statt still gekappt — die Antwort wird nicht übernommen, der Eintrag bleibt offen.
  if (stelle.length > VEREINBARUNG_GRENZEN.stelle) return abgewiesen('stelle-zu-lang');
  if (pruef.anbieterId && String(pruef.anbieterId).length > VEREINBARUNG_GRENZEN.anbieterId) return abgewiesen('anbieter-zu-lang');
  if (u.signature && typeof u.signature.jws === 'string' && u.signature.jws.length > VEREINBARUNG_GRENZEN.jws) return abgewiesen('signatur-zu-lang');
  if (a.entscheidung === 'abgelehnt') {
    eintrag.vereinbarung = uebergabeVereinbarungNormalisieren(Object.assign({}, v, {
      status: 'abgelehnt', ablehnung: { stelle, zeitpunkt, geprueft: pruef.geprueft },
    }));
    markiereUngespeichert(1);
    return { ergebnis: 'abgelehnt', grund: null, frei: false, kennung: eintrag.kennung };
  }
  if (a.entscheidung !== 'angenommen' || (a.angenommen !== 'bevorzugt' && a.angenommen !== 'ausweich')) return abgewiesen('entscheidung');
  const welche = v.angebot[a.angenommen];
  if (!welche || a.pruefsumme !== welche.pruefsumme) return abgewiesen('fremde-pruefsumme');
  const annahme = { stelle, zeitpunkt, pruefsumme: welche.pruefsumme, geprueft: pruef.geprueft };
  if (pruef.anbieterId) annahme.anbieterId = pruef.anbieterId;
  if (u.signature && typeof u.signature.jws === 'string') annahme.jws = u.signature.jws;
  const neu = uebergabeVereinbarungNormalisieren(Object.assign({}, v, {
    status: 'angenommen', angenommen: a.angenommen, annahme,
    freigabe: pruef.geprueft ? 'annahme' : undefined,
  }));
  if (!neu) return abgewiesen('form');
  eintrag.vereinbarung = neu;
  markiereUngespeichert(1);
  return { ergebnis: 'angenommen', grund: pruef.geprueft ? null : 'ungeprueft', frei: pruef.geprueft, kennung: eintrag.kennung };
}

/* Das Ja der Person auf „Ohne vereinbarte Bedingung weitergeben?". Gilt für ein offenes oder abgelehntes
   Angebot (→ ohne-vereinbarung) und für eine ungeprüfte Annahme (→ freigabe person, „Annahme ungeprüft"). */
function vereinbarungPersonGibtFrei(kennung) {
  if (!data || !Array.isArray(data.uebergabeProtokoll)) return false;
  const eintrag = data.uebergabeProtokoll.find(e => e && e.kennung === kennung);
  const v = eintrag && uebergabeVereinbarungNormalisieren(eintrag.vereinbarung);
  if (!v || v.ausgegebenAm) return false;
  let neu = null;
  if (v.status === 'angeboten' || v.status === 'abgelehnt') neu = Object.assign({}, v, { status: 'ohne-vereinbarung', freigabe: 'person' });
  else if (v.status === 'angenommen' && !v.annahme.geprueft) neu = Object.assign({}, v, { freigabe: 'person' });
  neu = neu && uebergabeVereinbarungNormalisieren(neu);
  if (!neu) return false;
  eintrag.vereinbarung = neu;
  markiereUngespeichert(1);
  return true;
}

/* DIE SPERRE, rein: darf zu diesem Eintrag JETZT ein Auszug hinaus? Nur mit Freigabe, und nur einmal. */
function vereinbarungAusgabeErlaubt(eintrag) {
  const v = eintrag && uebergabeVereinbarungNormalisieren(eintrag.vereinbarung);
  return !!(v && v.freigabe && !v.ausgegebenAm);
}
// Nach der Ausgabe: die Freigabe ist verbraucht. Wirft, wenn keine da war — eine Ausgabe ohne Freigabe ist ein Fehler.
function vereinbarungAusgabeVermerken(kennung) {
  const eintrag = (data && Array.isArray(data.uebergabeProtokoll)) ? data.uebergabeProtokoll.find(e => e && e.kennung === kennung) : null;
  if (!vereinbarungAusgabeErlaubt(eintrag)) throw _kennungsFehler('vereinbarung-keine-freigabe');
  eintrag.vereinbarung = uebergabeVereinbarungNormalisieren(Object.assign({}, eintrag.vereinbarung, { ausgegebenAm: new Date().toISOString() }));
  markiereUngespeichert(1);
}

/* ══ DIE SPERRE VOR DER WEITERGABE ════════════════════════════════════════════════════════════════════
   Welche Ausgabe eine Weitergabe ist, steht in tools/lib/ausgabewege-einordnung.js; der Wächter
   (tests/ausgabewege-einordnung.test.js) verlangt, dass genau diese Wege eine der zwei Türen unten rufen —
   und dass eigene Sicherung und Notfall es nie tun.
   Ohne Festlegung sind beide Türen durchlässig und SYNCHRON: `mitVereinbarung` ruft `fortfahren(null)` sofort
   und gibt dessen Rückgabe zurück — jede Ausgabe läuft wie vorher. */
function _vereinbarungNoetig() {
  const { terms, unreadable } = _storedTerms();
  return !!terms || unreadable;
}
// Liefert null (keine Festlegung, frei wie heute), { kennung } (frei, Freigabe verbraucht) oder false (nicht frei).
function vereinbarungFreigabeHolen(weg) {
  _vereinbarungImLauf = null;
  if (!_vereinbarungNoetig()) return Promise.resolve(null);
  if (typeof ui === 'undefined' || !ui.modal) return Promise.resolve(false);   // ohne Dialog keine Freigabe
  return new Promise((resolve) => _vereinbarungDialog(weg, resolve)).then((vb) => {
    _weitergabeStandVermerken(vb, _sendetWirklich(weg) ? 'nicht-gesendet' : 'nicht-exportiert');
    return vb;
  });
}
/* Mit der Freigabe steht der Eintrag, bevor etwas hinausging: er trägt das Zeichen, bis die erste Ausgabe gelingt
   (_weitergabeHinausWenn). „Nicht gesendet“ heißt es nur auf den Wegen, die wirklich senden: an eine Stelle und als Link. */
function _sendetWirklich(weg) {
  return weg === 'austausch' || weg === _linkShare('way');
}
function mitVereinbarung(weg, fortfahren) {
  if (!_vereinbarungNoetig()) { _vereinbarungImLauf = null; return fortfahren(null); }
  // Befund EXPORT-AUSWAHL-VERFAELLT-IM-MODAL: wartet die Übersicht auf diesen Weg (aufFortfahren), muss das Versprechen erst nach dem Bau
  // auflösen — sonst stellt exportAuswahlEphemerAnwenden die Auswahl zurück, bevor `fortfahren` baut. Auch bei Abbruch (vb false) auflösen.
  return vereinbarungFreigabeHolen(weg).then((vb) => { if (vb) return fortfahren(vb); });
}
/* Teil C — die Bedingung reist mit. `_vereinbarungImLauf` trägt die zuletzt freigegebene Vereinbarung, bis die
   nächste Weitergabe die Sperre durchläuft; gelesen wird sie NUR von den Weitergabe-Wegen, die einen Anhang
   schreiben (PDF), nie von eigener Sicherung oder Notfall. */
let _vereinbarungImLauf = null;
// REIN. Was mit dem Auszug reist: Kennung des Eintrags, Stand, die Bedingung(en) mit Quelle und Prüfsumme,
// die Annahme ohne Signatur-Rohdaten — dieselben Prüfsummen wie im Protokoll, kein Depot-Feld.
function vereinbarungBegleitdaten(eintrag) {
  const v = eintrag && uebergabeVereinbarungNormalisieren(eintrag.vereinbarung), own = importFormatWithRole('agreement-condition');
  if (!v) return null;
  if (!own) throw new Error('agreement-format-missing');   // an extract never goes out silently without its condition
  const bed = (b) => b ? { kennung: b.kennung, quelle: b.quelle, pruefsumme: b.pruefsumme } : null;
  const aus = {
    art: own.id, version: 1, agreementId: eintrag.kennung, status: v.status,
    bedingung: v.status === 'angenommen' ? bed(v.angebot[v.angenommen]) : null,
    angeboten: { bevorzugt: bed(v.angebot.bevorzugt), ausweich: bed(v.angebot.ausweich) },
    annahme: v.annahme ? { stelle: v.annahme.stelle, zeitpunkt: v.annahme.zeitpunkt, geprueft: v.annahme.geprueft,
      anbieterId: v.annahme.anbieterId || null } : null,
    ablehnung: v.ablehnung || null,
    freigabe: v.freigabe || null,
  };
  return aus;
}
function _vereinbarungEintragFuer(kennung) {
  return (data && Array.isArray(data.uebergabeProtokoll)) ? data.uebergabeProtokoll.find((e) => e && e.kennung === kennung) || null : null;
}
function vereinbarungPdfAnhang(doc) {
  if (!_vereinbarungImLauf) return false;
  const daten = vereinbarungBegleitdaten(_vereinbarungEintragFuer(_vereinbarungImLauf.kennung));
  if (!daten) return false;
  _pdfAnhangEinbetten(doc, JSON.stringify(daten, null, 2), _dateinameWort('dateinameAnhangBedingung') + '.json', 'Supplement');
  return true;
}
// Die Begleitdatei auf ausdrücklichen Wunsch (eigene Geste — ein zweiter Download direkt nach dem Auszug
// verlöre in manchen Browsern die Nutzer-Geste). Trägt nur die Vereinbarung, kein Depot-Feld.
function _vereinbarungBegleitdateiSichern(kennung) {
  const daten = vereinbarungBegleitdaten(_vereinbarungEintragFuer(kennung));
  if (!daten) return Promise.resolve('abgebrochen');
  const blob = new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' });
  return dateiAusgeben(blob, _dateiNamePraefix() + '_' + _dateinameWort('dateinameBedingung') + '_' + String(kennung).slice(0, 8) + '.json', 'application/json');
}
function _vereinbarungHerkunft(weg) {
  try { return (typeof formatHerkunftKennung === 'function') ? formatHerkunftKennung(weg) : 'export:' + String(weg); }
  catch (e) { return 'export:' + String(weg); }
}
function _vereinbarungFreigeben(kennung, fertig) {
  vereinbarungAusgabeVermerken(kennung);
  _vereinbarungImLauf = { kennung };
  if (typeof ui !== 'undefined' && ui.toast) {
    ui.toast(STRINGS.vereinbarungBegleitdateiToast, 'info', { label: STRINGS.vereinbarungBegleitdateiCta, handler: () => _vereinbarungBegleitdateiSichern(kennung) });
  }
  fertig({ kennung });
}
function _vereinbarungDialog(weg, resolve) {
  let erledigt = false;
  const fertig = (wert) => { if (erledigt) return; erledigt = true; resolve(wert); };
  const { terms: f, unreadable } = _storedTerms();
  if (unreadable) return _termsUnreadableDialog(fertig);
  const angebotNeu = (felder) => uebergabeProtokollEintragen({
    empfaenger: felder.empfaenger, zweck: felder.zweck, umfang: felder.umfang, herkunft: _vereinbarungHerkunft(weg),
    vereinbarung: { angebot: { bevorzugt: f.bevorzugt, ausweich: f.ausweich, zeitpunkt: new Date().toISOString() }, status: 'angeboten' },
  });
  ui.modal({
    titel: STRINGS.vereinbarungTitel,
    koerperHTML:
      textElement('p', 'class="einst-hint"', STRINGS.vereinbarungHinweis) +
      '<p>' + escapeHTML(STRINGS.vereinbarungBevorzugt.replace('{kennung}', f.bevorzugt.kennung)) +
        (f.ausweich ? '<br>' + escapeHTML(STRINGS.vereinbarungAusweich.replace('{kennung}', f.ausweich.kennung)) : '') + '</p>' +
      _uebergabeFelderHTML(),
    primaerLabel: STRINGS.vereinbarungAngebotCta,
    onPrimaer: () => {
      const felder = _uebergabeFelderPruefen();
      if (!felder) return;
      _vereinbarungAngebotZeigen(angebotNeu(felder), fertig);
    },
    zweitAktion: { label: STRINGS.vereinbarungAntwortCta, handler: () => _vereinbarungAntwortDialog(fertig) },
    drittAktion: { label: STRINGS.vereinbarungOhneCta, handler: () => {
      const felder = _uebergabeFelderPruefen();
      if (!felder) return;
      _vereinbarungOhneFragen(angebotNeu(felder).kennung, false, fertig);
    } },
    onAbbrechen: () => fertig(false),
  });
}
function _vereinbarungAngebotZeigen(eintrag, fertig) {
  const text = vereinbarungAlsText(vereinbarungAngebotErzeugen(eintrag));
  let qr = '';
  try { if (typeof window !== 'undefined' && typeof window.qrcode === 'function') { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); qr = qrBildTag(q, 'qrCell', STRINGS.vereinbarungAngebotTitel); } }
  catch (e) { qr = ''; }
  ui.modal({
    titel: STRINGS.vereinbarungAngebotTitel,
    koerperHTML: textElement('p', 'class="einst-hint"', STRINGS.vereinbarungAngebotText) +
      (qr ? '<div class="qr-teil">' + qr + '</div>' : '') +
      '<button type="button" class="btn btn-sek" id="vb-angebot-datei">' + escapeHTML(STRINGS.vereinbarungAngebotDateiCta) + '</button>',
    primaerLabel: STRINGS.vereinbarungAntwortCta,
    onPrimaer: () => _vereinbarungAntwortDialog(fertig),
    onAbbrechen: () => fertig(false),
  });
  const knopf = (typeof document !== 'undefined') ? document.getElementById('vb-angebot-datei') : null;
  if (knopf) knopf.onclick = () => _vereinbarungAngebotSichern(eintrag, text);
}
// Das Angebot als Datei: trägt nur Kennungen, Quellen und Prüfsummen — der Weg ZUR Vereinbarung, darum nie gesperrt.
function _vereinbarungAngebotSichern(eintrag, text) {
  const blob = new Blob([text], { type: 'text/plain' });
  return dateiAusgeben(blob, _dateiNamePraefix() + '_' + _dateinameWort('dateinameAngebot') + '_' + String(eintrag.kennung).slice(0, 8) + '.txt', 'text/plain');
}
function _vereinbarungAntwortDialog(fertig) {
  ui.modal({
    titel: STRINGS.vereinbarungAntwortTitel,
    koerperHTML: textElement('p', 'class="einst-hint"', STRINGS.vereinbarungAntwortText) +
      '<textarea id="vb-antwort-text" class="feld-input" rows="5" aria-label="' + escapeHTML(STRINGS.vereinbarungAntwortTitel) + '"></textarea>' +
      '<input id="vb-antwort-datei" type="file" accept=".txt,.json,text/plain,application/json">',
    primaerLabel: STRINGS.vereinbarungAntwortCta,
    onPrimaer: async (schliessen) => {
      const feld = document.getElementById('vb-antwort-text');
      const datei = document.getElementById('vb-antwort-datei');
      let roh = (feld && feld.value) || '';
      if (!roh.trim() && datei && datei.files && datei.files[0]) {
        if (eingangDateiZuGross(datei.files[0])) { ui.toast(STRINGS.importDateiZuGross, 'fehler'); return; }
        roh = await datei.files[0].text();
      }
      const r = await vereinbarungAntwortAnwenden(vereinbarungAusText(roh));
      if (r.ergebnis === 'abgewiesen') { ui.toast(importAnzeigeText(importAnzeigeModell('vereinbarung-antwort', r)), 'fehler'); return; }
      if (r.ergebnis === 'abgelehnt') { ui.toast(STRINGS.vereinbarungAntwortAbgelehnt, 'info'); _vereinbarungOhneFragen(r.kennung, false, fertig); return; }
      if (!r.frei) { _vereinbarungOhneFragen(r.kennung, true, fertig); return; }
      const e = data.uebergabeProtokoll.find((x) => x && x.kennung === r.kennung);
      const b = e.vereinbarung.angebot[e.vereinbarung.angenommen];
      ui.toast(STRINGS.vereinbarungAntwortAngenommen.replace('{kennung}', b.kennung), 'ok');
      schliessen();
      _vereinbarungFreigeben(r.kennung, fertig);
    },
    onAbbrechen: () => fertig(false),
  });
}
const _dialogText = (text) => '<p>' + escapeHTML(text) + '</p>';
function _vereinbarungOhneFragen(kennung, ungeprueft, fertig) {
  ui.modal({
    titel: ungeprueft ? STRINGS.vereinbarungAnnahmeUngeprueft : STRINGS.vereinbarungOhneFrage,
    koerperHTML: _dialogText(ungeprueft ? STRINGS.vereinbarungAnnahmeUngeprueftText : STRINGS.vereinbarungOhneText),
    primaerLabel: STRINGS.vereinbarungOhneJa,
    onPrimaer: (schliessen) => {
      if (!vereinbarungPersonGibtFrei(kennung)) { fertig(false); schliessen(); return; }
      schliessen();
      _vereinbarungFreigeben(kennung, fertig);
    },
    onAbbrechen: () => fertig(false),
  });
}
/* The stored condition cannot be read: nothing goes out. The person chooses it anew or lifts it, then starts the handover again; there is no way past it,
   because the entry in the log would have to name the condition that was offered. */
function _termsUnreadableDialog(done) {
  ui.modal({
    titel: STRINGS.termsUnreadableTitle, koerperHTML: _dialogText(STRINGS.termsUnreadableText),
    primaerLabel: STRINGS.termsChooseAgain,
    onPrimaer: (close) => { done(false); close(); _einstOffenSchluessel.add(_TERMS_SECTION); flowEinstellungen(); },
    zweitAktion: { label: STRINGS.termsLift, handler: async (close) => { await bedingungFestlegen(null); done(false); close(); } },
    onAbbrechen: () => done(false),
  });
}
// Ein Wort für die Protokollzeile — der Stand der Vereinbarung, sichtbar statt still.
function vereinbarungStatusText(e) {
  const v = e && uebergabeVereinbarungNormalisieren(e.vereinbarung);
  if (!v) return e && e.vereinbarung != null ? STRINGS.agreementUnreadable : null;
  if (v.status === 'angenommen') return v.annahme.geprueft ? STRINGS.vereinbarungStatusAngenommen : STRINGS.vereinbarungStatusUngeprueft;
  if (v.status === 'abgelehnt') return STRINGS.vereinbarungStatusAbgelehnt;
  if (v.status === 'ohne-vereinbarung') return STRINGS.vereinbarungStatusOhne + (v.ablehnung ? ' · ' + STRINGS.vereinbarungStatusAbgelehnt : '');
  return STRINGS.vereinbarungStatusAngeboten;
}

// B23-Z2: der Zweck eines Vermerks wird je Ausgabeweg vorbelegt und bleibt änderbar. Die Zuordnung Weg-Kennung → STRINGS-Schlüssel steht im
// Inhalts-Modul `ausgabe-zwecke` (`wege` nach Kennung, `vorsatz` nach Wortanfang); das Feld `zweck` jeder Weitergabe-Zeile in
// tools/lib/ausgabewege-einordnung.js nennt dieselben Schlüssel, ein Wächter in tests/ hält beide Seiten zusammen.
const _AUSGABE_ZWECKE = _tiefEingefroren(inhaltAusModul('ausgabe-zwecke', 'objekt'));
const HERAUSGABE_ZWECK_WEGE = _AUSGABE_ZWECKE.wege || Object.freeze({});
const HERAUSGABE_ZWECK_VORSATZ = _AUSGABE_ZWECKE.vorsatz || Object.freeze({});
function herausgabeZweckVorschlag(wegId) {
  const id = String(wegId == null ? '' : wegId);
  let rest = _eigenerWert(HERAUSGABE_ZWECK_WEGE, id);
  if (!rest) {
    const vor = Object.keys(HERAUSGABE_ZWECK_VORSATZ).find((v) => id.startsWith(v));
    if (vor) rest = _eigenerWert(HERAUSGABE_ZWECK_VORSATZ, vor);
  }
  if (!rest && id && formatKennungAufloesen(id)) rest = 'herausgabeZweckVorschlagFormat';   // jedes Registry-Format
  return STRINGS[(rest || 'herausgabeZweckVorschlagAllgemein')];
}
// B23-Z2: den Vermerk aus den VOR der Ausgabe gegebenen Angaben eintragen, ohne Dialog. Ohne Empfänger kein Eintrag (der
// Empfänger bleibt freiwillig) → null. Fehlt der Zweck, gilt die Vorbelegung des Wegs; der Umfang kommt wie bisher vom Weg.
function herausgabeVermerkEintragen(weg, { empfaenger, zweck, umfang } = {}) {
  if (!String(empfaenger == null ? '' : empfaenger).trim()) return null;
  const z = String(zweck == null ? '' : zweck).trim() || herausgabeZweckVorschlag(weg);
  return uebergabeProtokollEintragen({ empfaenger, zweck: z, umfang, herkunft: formatHerkunftKennung(weg) });
}

function uebergabeProtokollEintragen({ empfaenger, zweck, umfang, herkunft, vereinbarung } = {}) {
  if (!data) throw _keinDepotFehler();
  const e = String(empfaenger == null ? '' : empfaenger).trim();
  const z = String(zweck == null ? '' : zweck).trim();
  // F5 Posten 4 („F4 und F5", 09.08.2026): der Umfang — WAS tatsächlich
  // herausgegeben wurde — fehlte als eigenes Feld; die Maske erfasste bisher nur
  // Empfänger und Zweck (wofür).
  const u = String(umfang == null ? '' : umfang).trim();
  if (!e || !z || !u) throw _kennungsFehler('uebergabe-pflichtangabe-fehlt');
  if (!Array.isArray(data.uebergabeProtokoll)) data.uebergabeProtokoll = [];
  const eintrag = {
    kennung: uuidV4(),
    empfaenger: e,
    zweck: z,
    umfang: u,
    zeitpunkt: new Date().toISOString(),
    herkunft: herkunft || 'manuell',
  };
  // Schema 82: eine Vereinbarung nur, wenn sie die Prüfung besteht — eine halbe ist keine.
  if (vereinbarung !== undefined && vereinbarung !== null) {
    const v = uebergabeVereinbarungNormalisieren(vereinbarung);
    if (!v) throw _kennungsFehler('vereinbarung-ungueltig');
    eintrag.vereinbarung = v;
  }
  data.uebergabeProtokoll.push(eintrag);
  markiereUngespeichert(1);
  return eintrag;
}

/* ── Freigabe zurücknehmen (Nachträge U2-ADR-183 und U2-ADR-120, 02.11.2026) ─────────────────────────────────────────────
   Gab die Ablage einen Lösch-Code, steht er am Übergabe-Eintrag als `ablage: { host, loesch, ergebnis? }`. Der Eintrag entsteht
   dann immer: „Angaben freiwillig, Eintrag technisch“. Ohne Angaben ist er als automatisch angelegt erkennbar und löschbar;
   mit ihm verfällt der Code. KEINE Schemastufe: das Feld ist optional und wird beim Lesen geprüft (`uebergabeAblageLesen`) —
   was die Prüfung nicht besteht, zeigt keinen Knopf und bleibt sonst unberührt. Der Kern ruft die Ablage nie selbst: der Knopf
   ist ein echter Link auf die Adresse zum Zurücknehmen der Marke, der Code steht im Fragment (geht in keiner Anfrage mit).
   Probe: tests/freigabe-zuruecknehmen.test.js. */
const UEBERGABE_ABLAGE_ERGEBNISSE = Object.freeze(['zurueckgenommen', 'abgerufen']);
function uebergabeAblageLesen(e) {
  const a = e && e.ablage;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  if (typeof a.host !== 'string' || !a.host || !linkEraseCodeValid(a.loesch)) return null;
  if (a.ergebnis !== undefined && !UEBERGABE_ABLAGE_ERGEBNISSE.includes(a.ergebnis)) return null;
  const aus = a.ergebnis === undefined ? { host: a.host, loesch: a.loesch } : { host: a.host, loesch: a.loesch, ergebnis: a.ergebnis };
  if (_ablageExpGueltig(a.exp)) aus.exp = a.exp;   // der Ablauf des Links (13.12.2026); ein kaputtes exp fällt weg, die Ablage bleibt
  return aus;
}
function _uebergabeEintragFinden(kennung) {
  return (data && Array.isArray(data.uebergabeProtokoll)) ? data.uebergabeProtokoll.find((x) => x && x.kennung === kennung) || null : null;
}
// Legt den Lösch-Code ab: am genannten Eintrag (Vereinbarung oder schon angelegt), sonst an einem neuen, automatisch angelegten.
// Ablauf eines Freigabe-Links in Unix-Sekunden (SMART Health Links `exp`): eine positive ganze Zahl, sonst keiner.
function _ablageExpGueltig(exp) { return Number.isSafeInteger(exp) && exp > 0; }
function uebergabeAblageVermerken({ kennung, host, loesch, umfang, weg, exp } = {}) {
  if (!data) throw new Error('uebergabe-ablage:kein-depot');
  if (typeof host !== 'string' || !host || !linkEraseCodeValid(loesch)) throw new Error('uebergabe-ablage:loesch-code-ungueltig');
  if (!Array.isArray(data.uebergabeProtokoll)) data.uebergabeProtokoll = [];
  let e = kennung ? _uebergabeEintragFinden(kennung) : null;
  if (!e) {
    e = { kennung: uuidV4(), empfaenger: '', zweck: '', umfang: String(umfang == null ? '' : umfang).trim(),
      zeitpunkt: new Date().toISOString(), herkunft: weg || 'manuell', automatisch: true };
    data.uebergabeProtokoll.push(e);
  }
  e.ablage = _ablageExpGueltig(exp) ? { host, loesch, exp } : { host, loesch };
  markiereUngespeichert(1);
  return e.kennung;
}
// Füllt die Angaben eines Eintrags (aus der Nachfrage oder „Angaben ergänzen“); danach ist er ein gewöhnlicher Eintrag.
function uebergabeAngabenErgaenzen(kennung, { empfaenger, zweck, umfang } = {}) {
  const e = _uebergabeEintragFinden(kennung);
  if (!e) return false;
  const em = String(empfaenger == null ? '' : empfaenger).trim();
  const zw = String(zweck == null ? '' : zweck).trim();
  const um = String(umfang == null ? '' : umfang).trim();
  if (!em || !zw || !um) throw new Error('uebergabe-ablage:pflichtfelder');
  e.empfaenger = em; e.zweck = zw; e.umfang = um;
  delete e.automatisch;
  markiereUngespeichert(1);
  return true;
}
// Was die Bürgerin auf der Seite der Ablage gesehen hat, vermerkt sie selbst (der Kern bleibt ohne Netz und erfährt es nicht).
function uebergabeAblageErgebnisSetzen(kennung, ergebnis) {
  if (!UEBERGABE_ABLAGE_ERGEBNISSE.includes(ergebnis)) throw new Error('uebergabe-ablage:vermerk-unbekannt');
  const e = _uebergabeEintragFinden(kennung);
  if (!e || !uebergabeAblageLesen(e)) return false;
  e.ablage.ergebnis = ergebnis;
  markiereUngespeichert(1);
  return true;
}
function uebergabeFreigabeZuruecknehmenAdresse(e) {
  const a = uebergabeAblageLesen(e);
  const ziel = _linkAddress('takeBack');
  return (a && !a.ergebnis && ziel) ? ziel + '#' + a.loesch : null;
}
/* Kann etwas hinausgegangen sein? Nur „nicht exportiert“ und „nicht gesendet“ schließen es aus. Dann gibt es keine Kopie, und ein Widerruf
   würde eine Weitergabe bestätigen, die es nicht gab (U2-ADR-120, Nachtrag 23.12.2026). */
const uebergabeKannHinausSein = (e) => !(e && (e.bestaetigung === 'nicht-exportiert' || e.bestaetigung === 'nicht-gesendet'));
function uebergabeLoeschenWarnungText(e) {
  if (!uebergabeKannHinausSein(e)) return STRINGS.mappeEntfernenFrage;
  const name = (e && e.empfaenger) || STRINGS.uebergabeOhneAngaben;
  const text = STRINGS.uebergabeLoeschenWarnung.replace('{empfaenger}', name);
  // Die übliche Lösch-Rückfrage, auch mit Code: keine Erklärung zur Ablage (Entscheid 28.11.2026, der Zusatz entfällt).
  return text;
}

// Nach einem GEGLÜCKTEN Export: Empfänger + Zweck erfragen. Freiwillig — bricht die Bürgerin
// ab ("Später"), entsteht kein Eintrag; Zug 3 (Nachtrag) bleibt der Weg, es dann zu ergänzen.
// Kein Zwangsprotokoll (ADR-120 §4 gilt spiegelbildlich schon hier: kein Datum, das sie nicht
// selbst eingegeben hat).
// Geteiltes Eingabe-HTML (Zug 2 Export-Erfassung UND Zug 3 manueller Nachtrag, EINE Quelle).
// `vorbelegung` ({ empfaenger, umfang, zweck }, optional): was die App vom Weg her schon kennt, steht im Feld und bleibt änderbar.
// Gespeichert wird erst auf „Speichern“ — die Person bestätigt jedes Wort selbst (U2-ADR-120 §4).
function _uebergabeFelderHTML(vorbelegung) {
  const v = vorbelegung || {};
  const wert = (x) => (x ? ' value="' + escapeHTML(String(x)) + '"' : '');
  return '<div class="feld"><label for="up-empfaenger">' + escapeHTML(STRINGS.uebergabeEmpfaengerLabel) + '</label>' +
    '<input id="up-empfaenger" class="eingabe" type="text" autocomplete="off" placeholder="' + escapeAttr(_beispielPlatzhalter(STRINGS.uebergabeEmpfaengerBeispiel)) + '"' + wert(v.empfaenger) + '>' +
    '<div id="up-empfaenger-fehler" class="feld-inline-fehler" role="alert" hidden></div></div>' +
    // F5 Posten 4 („F4 und F5", 09.08.2026): der Umfang — WAS herausgegeben
    // wurde — fehlte als eigenes Feld; nur Empfänger und Zweck (wofür) standen zur Wahl.
    '<div class="feld"><label for="up-umfang">' + escapeHTML(STRINGS.uebergabeUmfangLabel) + '</label>' +
    '<input id="up-umfang" class="eingabe" type="text" autocomplete="off" placeholder="' + escapeAttr(_beispielPlatzhalter(STRINGS.uebergabeUmfangBeispiel)) + '"' + wert(v.umfang) + '>' +
    '<div id="up-umfang-fehler" class="feld-inline-fehler" role="alert" hidden></div></div>' +
    '<div class="feld"><label for="up-zweck">' + escapeHTML(STRINGS.uebergabeZweckLabel) + '</label>' +
    '<input id="up-zweck" class="eingabe" type="text" autocomplete="off" placeholder="' + escapeAttr(_beispielPlatzhalter(STRINGS.uebergabeZweckBeispiel)) + '"' + wert(v.zweck) + '>' +
    '<div id="up-zweck-fehler" class="feld-inline-fehler" role="alert" hidden></div></div>';
}
// D48/D49-Muster (geteilte Inline-Validierung, s. modalFeldFehlerZeigen): NIEMALS stilles
// Blockieren. Liefert {empfaenger, zweck, umfang} oder null (dann ist der Fehler bereits gezeigt).
function _uebergabeFelderPruefen() {
  ['up-empfaenger', 'up-umfang', 'up-zweck'].forEach((fid) => modalFeldFehlerLoeschen(fid, fid + '-fehler'));
  const empfaenger = (document.getElementById('up-empfaenger').value || '').trim();
  const umfang = (document.getElementById('up-umfang').value || '').trim();
  const zweck = (document.getElementById('up-zweck').value || '').trim();
  if (!empfaenger) { modalFeldFehlerZeigen('up-empfaenger', 'up-empfaenger-fehler', STRINGS.uebergabeEmpfaengerPflicht, true); return null; }
  if (!umfang) { modalFeldFehlerZeigen('up-umfang', 'up-umfang-fehler', STRINGS.uebergabeUmfangPflicht, true); return null; }
  if (!zweck) { modalFeldFehlerZeigen('up-zweck', 'up-zweck-fehler', STRINGS.uebergabeZweckPflicht, true); return null; }
  return { empfaenger, zweck, umfang };
}
function uebergabeProtokollNachExportErfassen(weg, vorbelegung) {
  if (typeof ui === 'undefined' || !ui.modal) return;
  vorbelegung = Object.assign({}, vorbelegung);
  if (!vorbelegung.zweck) vorbelegung.zweck = herausgabeZweckVorschlag(weg);   // B23-Z2: der Vermerk trägt immer einen Zweck
  ui.modal({
    titel: STRINGS.uebergabeProtokollTitel,
    koerperHTML: _uebergabeFelderHTML(vorbelegung),
    primaerLabel: STRINGS.uebergabeSpeichernCta,
    onPrimaer: (schliessen) => {
      const felder = _uebergabeFelderPruefen();
      if (!felder) return;
      // Gab die Ablage einen Lösch-Code, steht der Eintrag schon (automatisch angelegt): ihn füllen, keinen zweiten anlegen.
      if (vorbelegung && vorbelegung.kennung && uebergabeAngabenErgaenzen(vorbelegung.kennung, felder)) { if (typeof schliessen === 'function') schliessen(); return; }
      uebergabeProtokollEintragen({ empfaenger: felder.empfaenger, zweck: felder.zweck, umfang: felder.umfang, herkunft: formatHerkunftKennung(weg) });   // F2: versionierte Kennung, damit eine Umbenennung diesen Eintrag nicht ins Leere zeigen lässt
      if (typeof schliessen === 'function') schliessen();
    },
    zweitAktion: { label: STRINGS.uebergabeSpaeterCta, handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); } },
  });
}

// Nach einer geglückten Weitergabe die freiwillige Nachfrage für „Herausgegeben“ (25.10.2026, Pro: Herausgegeben auf
// allen Wegen). EINE Stelle für die Bedingung, damit jeder Weg gleich fragt: nicht nach Abbruch oder in der Vorschau,
// nicht in der Vorführung, und nicht, wenn die Vereinbarung (`vb`) den Eintrag schon angelegt hat. Welcher Weg hierher
// ruft, steht als `nachfrage` in der Einordnung der Ausgabewege; ihr Wächter hält beide Richtungen. Die Notfall-Wege
// rufen nie hierher — sie dürfen im Ernstfall nicht aufhalten.
function _nachWeitergabeNachfragen(weg, ergebnis, vb, vorbelegung) {
  if (ergebnis === 'abgebrochen' || ergebnis === 'vorschau' || ergebnis == null) return;
  if (vb) { _weitergabeStandVermerken(vb, null); return; }
  if (imVorfuehrung() || imVorschau()) return;
  uebergabeProtokollNachExportErfassen(weg, vorbelegung);
}
// Ein Auszug aus JSON und PDF (Anlass, Zusammenstellung): gefragt wird einmal, sobald beide Ausgaben feststehen und
// mindestens eine hinausging. Meldet das PDF eine Schriftlücke, steht deren Hinweis offen — dann keine Nachfrage
// darüber (ein Fenster überdeckte das andere); der Nachtrag von Hand bleibt.
function _nachAuszugNachfragen(weg, ausgaben, vb, vorbelegung) {
  return Promise.all((ausgaben || []).map((p) => Promise.resolve(_weitergabeHinausWenn(vb, p)).catch(() => null))).then((ergebnisse) => {
    if (ergebnisse.includes('schrift-luecke')) return;
    const hinaus = ergebnisse.find(_gingHinaus);
    _nachWeitergabeNachfragen(weg, hinaus || null, vb, vorbelegung);
  });
}
const AUSGABE_NICHT_HINAUS = Object.freeze(['abgebrochen', 'vorschau', 'kein-jspdf', 'kein-modell', 'schrift-luecke']);
function _gingHinaus(ergebnis) { return typeof ergebnis === 'string' && !AUSGABE_NICHT_HINAUS.includes(ergebnis); }
/* Nimmt das Zeichen am Eintrag der Vereinbarung weg, sobald eine Ausgabe gelang oder etwas auf dem Bildschirm steht, nicht erst nach
   dem Schließen des Fensters: Ein Eintrag darf nie „Nicht exportiert“ sagen, wenn etwas hinausging. Gibt `ergebnis` zurück. */
function _weitergabeHinausWenn(vb, ergebnis) {
  if (vb) Promise.resolve(ergebnis).then((w) => { if (_gingHinaus(w)) _weitergabeStandVermerken(vb, null); }, () => {});
  return ergebnis;
}

// Zug 3 — manueller Nachtrag: Ausdruck, Kopie, Vorzeigen, Post. Kein vorheriger Export nötig.
// herkunft:'manuell' (Default in uebergabeProtokollEintragen) macht den Eintrag von einem
// Export-Eintrag unterscheidbar (Abnahme 2) — sichtbar als Badge in der Liste (Zug 5).
function flowUebergabeProtokollManuellErfassen() {
  if (typeof ui === 'undefined' || !ui.modal) return;
  ui.modal({
    titel: STRINGS.uebergabeManuellTitel,
    koerperHTML: _uebergabeFelderHTML(),
    primaerLabel: STRINGS.uebergabeSpeichernCta,
    onPrimaer: (schliessen) => {
      const felder = _uebergabeFelderPruefen();
      if (!felder) return;
      uebergabeProtokollEintragen({ empfaenger: felder.empfaenger, zweck: felder.zweck, umfang: felder.umfang, herkunft: 'manuell' });
      if (typeof schliessen === 'function') schliessen();
      if (aktiveAnsicht === 'uebergabe-protokoll') renderContent();
    },
  });
}

// Zug 4 — Löschbarkeit: vollständig, kein Papierkorb, keine Schattenkopie, keine Markierung.
// Reiner Mutator (splice) — das Fehlen jeder "gelöscht"-Markierung IST die Zusage.
function uebergabeProtokollLoeschen(kennung) {
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.uebergabeProtokoll)) return false;
  const idx = data.uebergabeProtokoll.findIndex(e => e.kennung === kennung);
  if (idx < 0) return false;
  data.uebergabeProtokoll.splice(idx, 1);
  markiereUngespeichert(1);
  return true;
}
// Hinweis VOR dem Löschen (ADR-120 §4): der Widerrufsweg zu diesem Empfänger geht mit verloren.
function flowUebergabeProtokollLoeschen(kennung) {
  const eintrag = ((data && data.uebergabeProtokoll) || []).find(e => e.kennung === kennung);
  if (!eintrag || typeof ui === 'undefined' || !ui.modal) return;
  const loeschen = (schliessen) => {
    uebergabeProtokollLoeschen(kennung);
    if (typeof schliessen === 'function') schliessen();
    if (aktiveAnsicht === 'uebergabe-protokoll') renderContent();
  };
  const opt = {
    titel: STRINGS.uebergabeLoeschenTitel,
    koerperHTML: '<p>' + escapeHTML(uebergabeLoeschenWarnungText(eintrag)) + '</p>',
    primaerLabel: STRINGS.uebergabeLoeschenCta,
    onPrimaer: loeschen,
  };
  // Mit Code zum Zurücknehmen ist das Zurücknehmen der Hauptknopf, Löschen der zweite, als unumkehrbar markiert (28.11.2026:
  // nach dem Löschen bliebe die Datei bis zum Abruf liegen, und der Code wäre weg). Ohne Code kein zweiter Knopf.
  if (uebergabeFreigabeZuruecknehmenAdresse(eintrag)) {
    opt.primaerLabel = STRINGS.uebergabeFreigabeZuruecknehmenCta;
    opt.onPrimaer = (schliessen) => { if (typeof schliessen === 'function') schliessen(); flowUebergabeFreigabeZuruecknehmen(kennung); };
    opt.zweitAktion = { label: STRINGS.uebergabeLoeschenEintragCta, warnung: true, handler: loeschen };
  }
  ui.modal(opt);
}

/* ── Zug 5 — Oberfläche: eine Liste mit wenigen Spalten, kein Assistent, keine Konfiguration.
   Rücknahme-Weg AM Eintrag (kein eigener Menüpunkt „Widerruf", ADR-120 §2). ──
   Screenshot-Review Befund B (27.08.2026): für Karten-Leitmuster-Vereinheitlichung geprüft,
   bewusst NICHT auf .feldgruppen-karte umgestellt — eine Protokoll-Zeile (ein Ereignis: wer,
   wann, welcher Umfang), read-only bis auf ihre Zeilen-Aktionen. Kein Feld-Formular mit
   Vollständigkeits-Status. */
function uebergabeBestaetigungText(e) {
  const b = e && e.bestaetigung;
  return b === 'offen' ? STRINGS.uebergabeNichtBestaetigtBadge : b === 'abgelehnt' ? STRINGS.uebergabeNichtAngenommenBadge
    : b === 'nicht-gesendet' ? STRINGS.uebergabeNichtGesendetBadge : b === 'nicht-exportiert' ? STRINGS.uebergabeNichtExportiertBadge : '';
}
/* Der Eintrag einer Vereinbarung (`vb`) steht schon vor dem Senden; `stand` sagt, wie es ausging. null: Es ging etwas hinaus, das
   Zeichen fällt, und ein später gescheiterter Weg derselben Vereinbarung setzt keins mehr. Ein weiterer Versuch hebt das Zeichen nur
   an, denn der frühere kann angekommen sein. `vorher` ist das Zeichen vor diesem Versuch; ohne Angabe gilt das, was jetzt steht. */
const WEITERGABE_STAND_RANG = Object.freeze({ 'nicht-exportiert': 1, 'nicht-gesendet': 1, abgelehnt: 2, offen: 3 });
function _weitergabeStandVermerken(vb, stand, vorher) {
  if (!vb || imVorfuehrung() || (stand && vb.hinaus)) return;
  if (!stand) vb.hinaus = true;
  const e = _uebergabeEintragFinden(vb.kennung);
  if (!e) return;
  const alt = e.bestaetigung || null;
  const basis = vorher === undefined ? alt : vorher;
  const neu = stand && (_eigenerWert(WEITERGABE_STAND_RANG, basis) || 0) > _eigenerWert(WEITERGABE_STAND_RANG, stand) ? basis : stand;
  if (alt === neu) return;
  if (neu) e.bestaetigung = neu; else delete e.bestaetigung;
  markiereUngespeichert(1);
}
function uebergabeProtokollZeileHTML(e) {
  const _vbStatus = vereinbarungStatusText(e);
  const _ablage = uebergabeAblageLesen(e);
  // Freigabe zurücknehmen (Nachtrag U2-ADR-120): automatisch angelegt erkennbar, das Ergebnis als Zeichen am Eintrag.
  // Die Zeichen stehen als eigene, abgesetzte Zeile unter dem Namen (Fremde-Durchgang 28.11.2026: „Noch nicht eingetragen
  // automatisch angelegt“ lief ineinander und las sich wie ein Fehler); Klassen aus dem Bestand, kein eigener Stil.
  const badge = ((e.herkunft === 'manuell')
    ? [STRINGS.uebergabeNachgetragenBadge] : []).concat(
    _vbStatus ? [_vbStatus] : [],
    uebergabeBestaetigungText(e) ? [uebergabeBestaetigungText(e)] : [],
    e.automatisch ? [STRINGS.uebergabeAutomatischBadge] : [],
    _ablage && _ablage.ergebnis === 'zurueckgenommen' ? [STRINGS.uebergabeFreigabeZurueckgenommenBadge] : [],
    _ablage && _ablage.ergebnis === 'abgerufen' ? [STRINGS.uebergabeFreigabeAbgerufenBadge] : [],
    uebergabeErklaerungLesen(e) ? [STRINGS.uebergabeErklaerungBadge] : [],
  ).map((z) => escapeHTML(z)).join(' · ').replace(/^(.+)$/, '<br><span class="nachtrag-marker einst-hint">$1</span>');
  /* U-10 (16.11.2026, Dummy D64): eine Tabellenzeile Wann | An | Was | Format | Ansehen. Die Aktionen am Eintrag
     (Bedingung, Zurücknehmen, Löschen) stehen im Blatt hinter „Ansehen“ — weiter AM Eintrag, kein eigener Menüpunkt. */
  // Ohne Zweck kein führender Trenner (Fremde-Durchgang 28.11.2026: „· Befundbericht“ wirkte kaputt).
  const _wasText = [e.zweck, e.umfang].filter((x) => x).map(String).join(' · ');
  const _formatText = uebergabeFormatText(e);
  /* S-7c (17.11.2026): jede Zelle trägt ihren Spaltennamen als data-spalte und als eigenes Element vor dem Wert; der Stil zeigt
     es nur am Telefon, wo die Zeile eine Karte ist. Eine Zelle ohne Wert trägt die Klasse uebergabe-leer und entfällt dort. */
  return '<tr class="uebergabe-zeile" data-uebergabe-id="' + escapeHTML(e.kennung) + '">' +
      '<td class="uebergabe-wann" data-spalte="' + escapeHTML(STRINGS.uebergabeSpalteWann) + '"><span class="uebergabe-spalte-name" aria-hidden="true">' + escapeHTML(STRINGS.uebergabeSpalteWann) + '</span>' + escapeHTML(standKurz(e.zeitpunkt)) + '</td>' +
      '<td class="uebergabe-an" data-spalte="' + escapeHTML(STRINGS.uebergabeSpalteAn) + '"><span class="uebergabe-spalte-name" aria-hidden="true">' + escapeHTML(STRINGS.uebergabeSpalteAn) + '</span>' + escapeHTML(e.empfaenger || STRINGS.uebergabeOhneAngaben) + badge + '</td>' +
      // F5 Posten 4: umfang fehlt bei Alt-Einträgen von vor dieser Ergänzung (Verwaisungsregel — kein Nachtragen erfunden).
      '<td class="' + escapeHTML(_wasText ? 'uebergabe-was' : 'uebergabe-was uebergabe-leer') + '" data-spalte="' + escapeHTML(STRINGS.uebergabeSpalteWas) + '"><span class="uebergabe-spalte-name" aria-hidden="true">' + escapeHTML(STRINGS.uebergabeSpalteWas) + '</span>' + escapeHTML(_wasText) + '</td>' +
      '<td class="' + escapeHTML(_formatText ? 'uebergabe-format' : 'uebergabe-format uebergabe-leer') + '" data-spalte="' + escapeHTML(STRINGS.uebergabeSpalteFormat) + '"><span class="uebergabe-spalte-name" aria-hidden="true">' + escapeHTML(STRINGS.uebergabeSpalteFormat) + '</span>' + escapeHTML(_formatText) + '</td>' +
      '<td class="uebergabe-ansehen"><button class="btn btn-sek btn-klein" data-uebergabe-ansehen="' + escapeHTML(e.kennung) + '">' +
        escapeHTML(STRINGS.uebergabeAnsehenCta) + '</button></td>' +
    '</tr>';
}
/* Format eines Eintrags: aus der Herkunft „export:<format>@<fassung>“ die Bezeichnung des Formats; ein von Hand
   nachgetragener Eintrag hat kein Format, dann bleibt die Zelle leer (das Nachtrag-Zeichen steht schon bei „An“); im Blatt
   „Ansehen“ steht dort das Nachtrag-Wort (mitNachtrag). Liest die Herkunft nur für die Anzeige, ändert kein Vertrauen. */
function uebergabeFormatText(e, mitNachtrag) {
  const h = (e && typeof e.herkunft === 'string') ? e.herkunft : '';
  if (h === 'manuell' && mitNachtrag) return STRINGS.uebergabeNachgetragenBadge;
  if (!h.startsWith('export:')) return '';
  const kennung = h.slice('export:'.length);
  let def = null;
  try { def = formatKennungAufloesen(kennung); } catch (_) { def = null; }
  // Nur ein Name aus dem festen Register bekannter Formate (formatListe('export')/formatListe('import')); alles andere bleibt neutral leer,
  // nie der rohe Herkunftswert. Der Wert dient nur der Anzeige (escapeHTML) und fließt in keinen Prüf- oder Vertrauensstatus.
  return def && def.label ? String(def.label) : '';
}
/* S-7c (16.11.2026, Dummy D64): die neueste Herausgabe steht oben, nach dem Zeitpunkt, nicht nach der Reihenfolge des
   Eintragens (ein nachgetragener älterer Eintrag rutscht an seinen Platz). Ein Eintrag ohne lesbaren Zeitpunkt steht unten,
   in seiner bisherigen Folge (neuere Einträge zuerst). Ändert die Daten nicht, nur die Anzeige. */
function uebergabeNeuesteZuerst(liste) {
  const zeit = (e) => { const t = Date.parse(e && e.zeitpunkt); return Number.isFinite(t) ? t : -Infinity; };
  return liste.map((e, i) => ({ e, i })).sort((a, b) => (zeit(b.e) - zeit(a.e)) || (b.i - a.i)).map(x => x.e);
}
function uebergabeTabelleHTML(eintraege) {
  return '<div id="uebergabe-liste-host"><table class="uebergabe-tabelle"><thead><tr>' +
      '<th scope="col">' + escapeHTML(STRINGS.uebergabeSpalteWann) + '</th>' +
      '<th scope="col">' + escapeHTML(STRINGS.uebergabeSpalteAn) + '</th>' +
      '<th scope="col">' + escapeHTML(STRINGS.uebergabeSpalteWas) + '</th>' +
      '<th scope="col">' + escapeHTML(STRINGS.uebergabeSpalteFormat) + '</th>' +
      '<th scope="col" aria-label="' + escapeHTML(STRINGS.uebergabeAnsehenCta) + '"></th>' +
    '</tr></thead><tbody>' + eintraege.map(uebergabeProtokollZeileHTML).join('') + '</tbody></table></div>';
}
/* „Ansehen“: das Blatt zum Eintrag mit allen Angaben und den Wegen am Eintrag. Der Inhalt als reine Funktion
   (uebergabeEintragBlattHTML), damit die Wege am Eintrag prüfbar bleiben (Probe: tests/freigabe-zuruecknehmen.test.js). */
function uebergabeEintragBlattHTML(e) {
  const _vbStatus = vereinbarungStatusText(e);
  const _erk = uebergabeErklaerungLesen(e);
  const _knopf = (art, cta) => '<button class="btn btn-sek btn-klein" data-uebergabe-erklaerung="' + escapeAttr(art) + '">' + escapeHTML(cta) + '</button>';
  const zeile = (k, v) => v ? '<dt>' + escapeHTML(k) + '</dt><dd>' + escapeHTML(v) + '</dd>' : '';
  const format = uebergabeFormatText(e, true);
  const koerper =
    '<dl class="uebergabe-detail">' +
      zeile(STRINGS.uebergabeSpalteWann, standKurz(e.zeitpunkt)) +
      zeile(STRINGS.uebergabeSpalteAn, e.empfaenger || STRINGS.uebergabeOhneAngaben) +
      zeile(STRINGS.uebergabeSpalteWas, e.zweck) +
      zeile(STRINGS.uebergabeDetailUmfang, e.umfang || '') +
      zeile(STRINGS.uebergabeSpalteFormat, format) +
      zeile(STRINGS.uebergabeDetailStand, besideEachOther([_vbStatus, uebergabeBestaetigungText(e)].filter(Boolean))) +
      uebergabeErklaerungZeilen(e).map(([k, v]) => zeile(k, v)).join('') +
      zeile(STRINGS.uebergabeFreigabeLinkLabel, uebergabeFreigabeAblaufText(e, Date.now())) +
    '</dl>' +
    '<div class="uebergabe-eintrag-aktionen">' +
      (_erk ? _knopf('', STRINGS.uebergabeErklaerungAusgebenCta) : '') +
      (_erk && _erk.art === _ERK_FREIGABE ? _knopf(_ERK_WIDERRUF, STRINGS.uebergabeErklaerungWiderrufCta) : '') +
      (e.automatisch ? '<button class="btn btn-sek btn-klein" data-uebergabe-ergaenzen="' + escapeHTML(e.kennung) + '">' + escapeHTML(STRINGS.uebergabeAngabenErgaenzenCta) + '</button>' : '') +
      (uebergabeFreigabeZuruecknehmenAdresse(e) ? '<button class="btn btn-sek btn-klein" data-uebergabe-freigabe="' + escapeHTML(e.kennung) + '">' + escapeHTML(STRINGS.uebergabeFreigabeZuruecknehmenCta) + '</button>' : '') +
      (_vbStatus ? '<button class="btn btn-sek btn-klein" data-uebergabe-bedingung="' + escapeHTML(e.kennung) + '">' + escapeHTML(STRINGS.vereinbarungBegleitdateiCta) + '</button>' : '') +
      (uebergabeKannHinausSein(e) ? '<button class="btn btn-sek btn-klein" data-uebergabe-zuruecknehmen="' + escapeHTML(e.kennung) + '">' + escapeHTML(STRINGS.uebergabeZuruecknehmenCta) + '</button>' : '') +
      '<button class="btn btn-sek btn-klein" data-uebergabe-loeschen="' + escapeHTML(e.kennung) + '">' + escapeHTML(STRINGS.uebergabeLoeschenCta) + '</button>' +
    '</div>';
  return koerper;
}
function uebergabeBlattTitel(e) {
  return e.empfaenger || [e.umfang || e.zweck, standKurz(e.zeitpunkt)].filter((x) => x).join(' · ') || STRINGS.uebergabeOhneAngaben;
}
function uebergabeEintragAnsehen(kennung) {
  const e = ((data && Array.isArray(data.uebergabeProtokoll)) ? data.uebergabeProtokoll : []).find(x => x && x.kennung === kennung);
  if (!e) return;
  // Überschrift aus dem, was da ist (Fremde-Durchgang 28.11.2026: „Noch nicht eingetragen“ als Überschrift las sich wie ein Fehler):
  // die Stelle, sonst Umfang oder Zweck mit Datum; „Noch nicht eingetragen“ bleibt die Angabe in der Zeile „An“.
  const schliessen = ui.modal({ titel: uebergabeBlattTitel(e), koerperHTML: uebergabeEintragBlattHTML(e), primaerLabel: STRINGS.btnSchliessen, ohneAbbrechen: true, onPrimaer: (zu) => { if (typeof zu === 'function') zu(); } });
  const box = document.getElementById('modal-inhalt');
  if (!box) return;
  // Jeder Weg schließt zuerst das Blatt, dann läuft er wie bisher am Eintrag.
  const weiter = (fn) => () => { try { if (typeof schliessen === 'function') schliessen(); } catch (_) {} fn(); };
  box.querySelectorAll('[data-uebergabe-loeschen]').forEach(b => { b.onclick = weiter(() => flowUebergabeProtokollLoeschen(kennung)); });
  box.querySelectorAll('[data-uebergabe-bedingung]').forEach(b => { b.onclick = weiter(() => _vereinbarungBegleitdateiSichern(kennung)); });
  box.querySelectorAll('[data-uebergabe-zuruecknehmen]').forEach(b => { b.onclick = weiter(() => flowUebergabeWiderrufErzeugen(kennung)); });
  box.querySelectorAll('[data-uebergabe-freigabe]').forEach(b => { b.onclick = weiter(() => flowUebergabeFreigabeZuruecknehmen(kennung)); });
  box.querySelectorAll('[data-uebergabe-ergaenzen]').forEach(b => { b.onclick = weiter(() => flowUebergabeAngabenErgaenzen(kennung)); });
  // Erklärung exportieren (Wert leer) oder, an einer Freigabe, den Widerruf erstellen (Wert _ERK_WIDERRUF), mit dem Tag von heute.
  box.querySelectorAll('[data-uebergabe-erklaerung]').forEach(b => {
    b.onclick = weiter(() => uebergabeErklaerungHerausgeben(e, b.getAttribute('data-uebergabe-erklaerung') ? { widerrufAm: heuteLokal() } : undefined));
  });
}
function verdrahteUebergabeProtokoll(host) {
  const add = host.querySelector('#uebergabe-add');
  if (add) add.onclick = () => flowUebergabeProtokollManuellErfassen();
  if (add && add.nextElementSibling) add.nextElementSibling.onclick = () => flowUebergabeErklaerungErfassen();
  host.querySelectorAll('[data-uebergabe-ansehen]').forEach(b => {
    b.onclick = () => uebergabeEintragAnsehen(b.getAttribute('data-uebergabe-ansehen'));
  });
  host.querySelectorAll('[data-uebergabe-loeschen]').forEach(b => {
    b.onclick = () => flowUebergabeProtokollLoeschen(b.getAttribute('data-uebergabe-loeschen'));
  });
  host.querySelectorAll('[data-uebergabe-bedingung]').forEach(b => {
    b.onclick = () => _vereinbarungBegleitdateiSichern(b.getAttribute('data-uebergabe-bedingung'));
  });
  host.querySelectorAll('[data-uebergabe-zuruecknehmen]').forEach(b => {
    b.onclick = () => flowUebergabeWiderrufErzeugen(b.getAttribute('data-uebergabe-zuruecknehmen'));
  });
  host.querySelectorAll('[data-uebergabe-freigabe]').forEach(b => {
    b.onclick = () => flowUebergabeFreigabeZuruecknehmen(b.getAttribute('data-uebergabe-freigabe'));
  });
  host.querySelectorAll('[data-uebergabe-ergaenzen]').forEach(b => {
    b.onclick = () => flowUebergabeAngabenErgaenzen(b.getAttribute('data-uebergabe-ergaenzen'));
  });
  /* Kette, Auftrag 7, Zug 6 — der Ort bekommt seine zwei Wege: eine Anfrage annehmen (Datei,
     Link oder eingefügter QR-Text) und eine angekommene öffnen. KEIN neuer Menüpunkt. */
  const anfNeu = host.querySelector('#anfrage-empfangen');
  if (anfNeu) {
    anfNeu.onclick = () => flowAnfrageEmpfangen();
    _checkRequestsOfList(() => { if (aktiveAnsicht === 'uebergabe-protokoll') renderContent(); });
  }
  host.querySelectorAll('[data-anfrage-oeffnen]').forEach(b => {
    b.onclick = () => oeffneAnfrage(b.getAttribute('data-anfrage-oeffnen'));
  });
}
// Die Knöpfe über der Liste: ein gewöhnlicher Eintrag und, als eigene Eintragsart, eine Erklärung bei einer Stelle (13.12.2026).
function uebergabeAktionenHTML() {
  return '<div class="bereich-aktionen"><button class="btn" id="uebergabe-add"><span class="ico">' + svgIcon(ICONS.plus, 'iconButton') + '</span> ' + escapeHTML(STRINGS.uebergabeNeuerEintragCta) + '</button>' +
    '<button class="btn btn-sek">' + escapeHTML(STRINGS.uebergabeErklaerungCta) + '</button></div>';   // der zweite Knopf: Erklärung bei einer Stelle
}
function renderUebergabeProtokoll() {
  const c = document.getElementById('content');
  const eintraege = uebergabeNeuesteZuerst((data && Array.isArray(data.uebergabeProtokoll)) ? data.uebergabeProtokoll : []);
  let html = '<div class="content-narrow">' +
    '<div class="bereich-kopf"><span class="ico">' + icon('fileDown', 'iconHeading') + '</span><h2>' + escapeHTML(STRINGS.uebergabeProtokollListTitel) + '</h2></div>' +
    textElement('p', 'class="sektor-intro"', STRINGS.uebergabeProtokollEinfuehrung) +
    uebergabeAktionenHTML();
  if (!eintraege.length) {
    html += textElement('div', 'class="hinweis-box"', STRINGS.uebergabeProtokollLeer);
  } else {
    html += uebergabeTabelleHTML(eintraege);
  }
  /* Kette, Auftrag 4, Zug 3 (20.08.2026) — DER ORT MIT ZWEI RICHTUNGEN. „Wem haben Sie das
     gegeben" gab es; „Wer hat Sie gefragt" kommt DANEBEN — ein Bereich, KEIN zweiter Menüpunkt.
     Auftrag 7 füllt ihn; hier entsteht der Ort mit seinen drei Zuständen.
     ER LEGT KEINEN DEPOT-SCHLÜSSEL AN: das wäre eine zweite Migrationsstufe, und Auftrag 2 hat
     ausdrücklich EINE gefahren. Gelesen wird defensiv (`data.anfragen || []`); ob Anfragen
     überhaupt gespeichert werden müssen, entscheidet Auftrag 7. */
  // Aus Sub-Depots (25.10.2026): nur lesend, eigene Überschrift, keine Spiegelung in data.uebergabeProtokoll.
  html += subDepotHerausgegebenHTML();
  html += anfragenOrtHTML();
  html += '</div>';
  c.innerHTML = html;
  verdrahteUebergabeProtokoll(c);
}
// Rein/testbar: die Gegenrichtung des Protokolls. Drei Zustände, wie im Auftrag benannt.
const ANFRAGE_ZUSTAENDE = Object.freeze(['offen', 'beantwortet', 'abgelaufen', 'abgelehnt']);   // abgelehnt: Schema 102 (U-9)
/* Die Beschriftungen NAMENTLICH statt über `STRINGS['anfrageZustand_' + z]`: ein
   zusammengesetzter Schlüssel ist für den Tote-Schlüssel-Wächter unsichtbar, und ein Wächter,
   der einen benutzten Schlüssel für tot hält, wird beim nächsten Mal ignoriert. */
function anfrageZustandText(zustand) {
  if (zustand === 'offen') return STRINGS.anfrageZustand_offen;
  if (zustand === 'beantwortet') return STRINGS.anfrageZustand_beantwortet;
  if (zustand === 'abgelaufen') return STRINGS.anfrageZustand_abgelaufen;
  if (zustand === 'abgelehnt') return STRINGS.anfrageZustand_abgelehnt;
  return String(zustand == null ? '' : zustand);
}
function anfragenListe() {
  return (data && Array.isArray(data.anfragen)) ? data.anfragen.slice() : [];
}
/* Der Zustand wird BERECHNET (`anfrageZustand`), nicht aus dem Eintrag geglaubt: „abgelaufen"
   ist eine Aussage über die Uhr, und ein gespeicherter Zustand von gestern wäre morgen falsch.
   Kette, Auftrag 7, Zug 6 — der Ort aus Auftrag 4 wird hier gefüllt. */
function anfragenOrtModell(jetzt) {
  const liste = anfragenListe().map(_requestNow).map(a => Object.assign({}, a, { zustand: anfrageZustand(a, jetzt) }));
  const nachZustand = {};
  for (const z of ANFRAGE_ZUSTAENDE) nachZustand[z] = liste.filter(a => a && a.zustand === z).length;
  return { titel: STRINGS.anfragenTitel, leer: liste.length === 0, anzahl: liste.length, nachZustand, eintraege: liste };
}
function anfragenOrtHTML() {
  const m = anfragenOrtModell();
  // D.3 (Rest-Sichten, 26.08.2026): die Liste bereits angekommener Anfragen wandert hinter ein
  // <details> — offen bei JEDER vorhandenen Anfrage (m.anzahl > 0), nicht erst bei Zustand
  // "offen": eine beantwortete oder abgelaufene Anfrage ist ebenso eine, die jemand sehen soll,
  // ohne extra zu klicken. Titel/Einführung + der "Anfrage öffnen"-Knopf bleiben AUSSERHALB und
  // damit immer sichtbar/klickbar, unabhängig vom Klapp-Zustand — sonst wäre der Empfangsweg für
  // eine neue Anfrage in einem frischen (leeren) Depot unerreichbar, bis eine erste Anfrage da
  // ist (Henne-Ei), und tests/e2e/kette07-anfrage.spec.js Zug 6 bräche (#anfrage-empfangen muss
  // direkt nach dem Navigieren zu diesem Ort sichtbar sein).
  let h = '<div class="sektion" id="anfragen-ort"><h3 class="sektion-titel">' + escapeHTML(m.titel) + '</h3>';
  h += textElement('p', 'class="sektor-intro"', STRINGS.anfragenEinfuehrung);
  h += '<div class="bereich-aktionen"><button class="btn btn-sek" id="anfrage-empfangen">' +
    escapeHTML(STRINGS.anfrageEmpfangenCta) + '</button></div>';
  h += '<details class="anfragen-ort" id="anfragen-ort-liste"' + (m.anzahl > 0 ? ' open' : '') + '>';
  h += '<summary>' + escapeHTML(STRINGS.anfragenListeTitel) + '</summary>';
  if (m.leer) { h += '<div class="hinweis-box">' + escapeHTML(STRINGS.anfragenLeer) + '</div></details></div>'; return h; }
  h += '<ul class="export-geht-liste">';
  for (const a of m.eintraege) {
    /* Das Prüf-Etikett steht AN JEDER ZEILE, nicht nur im geöffneten Blatt: wer die Liste
       überfliegt, soll sehen, welche Anfrage niemand bestätigt hat. */
    const badge = ' <span class="doku-std-badge">' +
      escapeHTML(a.geprueft ? STRINGS.anfrageGeprueftBadge : STRINGS.anfrageUngeprueftBadge) + '</span>';
    h += '<li data-anfrage-zustand="' + escapeHTML(String(a.zustand || '')) + '">' +
      '<button type="button" class="btn-mini" data-anfrage-oeffnen="' + escapeHTML(String(a.id || '')) + '">' +
      escapeHTML(String(a.von || '')) + '</button>' + badge +
      ' — ' + escapeHTML(anfrageZustandText(a.zustand)) +
      (a.zweck ? ' <span class="fs-sm">' + escapeHTML(String(a.zweck)) + '</span>' : '') + '</li>';
  }
  h += '</ul></details></div>';
  return h;
}
// Nav-Einstieg — spiegelt oeffneMappe/oeffnePrueftermine (offene Edits sichern, Ansicht setzen).
function oeffneUebergabeProtokoll() {
  bearbeitungSpeichern();
  aktiveAnsicht = 'uebergabe-protokoll';
  renderSidebar();
  renderContent(true);   // N5: Navigation — Sicht beginnt oben
}

/* Freigabe zurücknehmen (Nachtrag U2-ADR-120/183): der Kern öffnet nur die Seite der Ablage mit dem Lösch-Code im Fragment.
   Was dort geschah, vermerkt die Bürgerin selbst. Hatte die Stelle schon abgerufen, führt der Vermerk zum Widerruf. */
function flowUebergabeFreigabeZuruecknehmen(kennung) {
  const eintrag = _uebergabeEintragFinden(kennung);
  const adresse = eintrag ? uebergabeFreigabeZuruecknehmenAdresse(eintrag) : null;
  if (!adresse || typeof ui === 'undefined' || !ui.modal) return;
  const nachVermerk = (schliessen) => { if (typeof schliessen === 'function') schliessen(); if (aktiveAnsicht === 'uebergabe-protokoll') renderContent(); };
  ui.modal({
    titel: STRINGS.uebergabeFreigabeZuruecknehmenTitel,
    koerperHTML: textElement('p', '', STRINGS.uebergabeFreigabeZuruecknehmenText) +
      '<p><a class="btn btn-prim" href="' + escapeHTML(uebergabeFreigabeZuruecknehmenAdresse(eintrag)) + '" target="_blank" rel="noopener noreferrer">' +
      escapeHTML(STRINGS.uebergabeFreigabeZuruecknehmenCta) + '</a></p>',
    primaerLabel: STRINGS.uebergabeFreigabeVermerkZurueckCta,
    onPrimaer: (schliessen) => { uebergabeAblageErgebnisSetzen(kennung, 'zurueckgenommen'); nachVermerk(schliessen); },
    zweitAktion: {
      label: STRINGS.uebergabeFreigabeVermerkAbgerufenCta,
      handler: (schliessen) => { uebergabeAblageErgebnisSetzen(kennung, 'abgerufen'); nachVermerk(schliessen); flowUebergabeWiderrufErzeugen(kennung); },
    },
  });
}
// Ein automatisch angelegter Eintrag bekommt seine Angaben nachträglich; dieselben Felder wie die Nachfrage.
function flowUebergabeAngabenErgaenzen(kennung) {
  const eintrag = _uebergabeEintragFinden(kennung);
  if (!eintrag || typeof ui === 'undefined' || !ui.modal) return;
  ui.modal({
    titel: STRINGS.uebergabeAngabenErgaenzenCta,
    koerperHTML: _uebergabeFelderHTML({ empfaenger: eintrag.empfaenger, umfang: eintrag.umfang }),
    primaerLabel: STRINGS.uebergabeSpeichernCta,
    onPrimaer: (schliessen) => {
      const felder = _uebergabeFelderPruefen();
      if (!felder) return;
      uebergabeAngabenErgaenzen(kennung, felder);
      if (typeof schliessen === 'function') schliessen();
      if (aktiveAnsicht === 'uebergabe-protokoll') renderContent();
    },
  });
}

/* ── Zug 6 — Wahrhaftigkeits-Hinweis: VOR der Erzeugung, nicht danach (ADR-120 §5).
   Ein Widerruf aus einer Offline-Anwendung wirkt beim Empfänger, nicht im Depot — kein
   Häkchen, das Löschung beim Empfänger suggeriert. B10-Block-5-Wächter (Muster geprüft,
   nicht wiederverwendbar: existiert nur auf dem u2-test-Zweig, nicht hier). ── */
function flowUebergabeWiderrufErzeugen(kennung) {
  const eintrag = ((data && data.uebergabeProtokoll) || []).find(e => e.kennung === kennung);
  if (!eintrag || typeof ui === 'undefined' || !ui.modal) return;
  ui.modal({
    titel: STRINGS.uebergabeWiderrufHinweisTitel,
    koerperHTML: textElement('p', '', STRINGS.uebergabeWiderrufHinweisText),
    primaerLabel: STRINGS.uebergabeWiderrufWeiterCta,
    onPrimaer: (schliessen) => {
      if (typeof schliessen === 'function') schliessen();
      uebergabeWiderrufHerausgeben(eintrag);
    },
  });
}

/* ── Zug 7 — Widerruf-Artefakt: ausdruckbar + für Menschen lesbar (PDF) UND maschinenlesbar
   (eingebetteter QR), Kennung verweist auf den Ursprungseintrag. Vivodepot übermittelt
   nichts selbst — nur erzeugen + lokal ausgeben (dateiAusgeben), wie die Karte
   (jsPDF + window.qrcode, dasselbe etablierte Muster). ── */
function uebergabeWiderrufNutzlast(eintrag) {
  return {
    typ: 'vivodepot-widerruf', version: 1,
    kennung: eintrag.kennung,
    empfaenger: eintrag.empfaenger,
    urspruenglicherZweck: eintrag.zweck,
    urspruenglicherZeitpunkt: eintrag.zeitpunkt,
    widerrufZeitpunkt: new Date().toISOString(),
  };
}
/* The finished model of the sheet for a withdrawal (drawFlowSheet, sheet `withdrawal`). `blatt` is another short declaration from the
   transfer record with the same sheet: { titel, rechts, zeilen, hinweis }, `zeilen` as [label, value, whole?]. Entries from before the
   scope was recorded have none; the row is left out then. The identifier is marked `whole`: it never breaks across two lines. */
function withdrawalSheetModel(eintrag, nutzlast, qrImage, blatt) {
  const b = blatt || { titel: STRINGS.uebergabeWiderrufPdfTitel, rechts: [datumKurz(nutzlast.widerrufZeitpunkt)], hinweis: STRINGS.uebergabeWiderrufPdfHinweis, zeilen: [
    [STRINGS.uebergabeEmpfaengerLabel, eintrag.empfaenger],
    ...(eintrag.umfang ? [[STRINGS.uebergabeUmfangLabel, eintrag.umfang]] : []),
    [STRINGS.uebergabeZweckLabel, eintrag.zweck],
    [STRINGS.uebergabeWiderrufPdfUrsprung, datumKurz(eintrag.zeitpunkt)],
    [STRINGS.uebergabeWiderrufPdfZeitpunkt, datumKurz(nutzlast.widerrufZeitpunkt)],
    [STRINGS.uebergabeWiderrufPdfKennung, eintrag.kennung, true],
  ] };
  return { titel: b.titel, rechts: b.rechts || [], zeilen: b.zeilen.map(([label, wert, whole]) => Object.assign({ label, wert }, whole ? { whole: true } : {})), hinweis: b.hinweis, qr: qrImage || null };
}
/* Der Widerruf als Datensatz (Widerruf A27, Maschine + PDF + QR, 28.11.2026): ein Einwilligungs-Datensatz im Zustand „widerrufen“ in dem Format, das das
   Modul nennt (format-angaben, Zeile widerruf: Format, Leitfaden, Namensräume, Dateityp und Endung), geschrieben und gelesen von dessen Datei in
   formats/. Datei, PDF-Anhang und QR tragen denselben Datensatz. Die Person steht wie im PDF nicht darin; die Kennung verweist auf den Eintrag im
   Protokoll. uebergabeWiderrufNutzlast bleibt die Quelle der Angaben. Probe: tests/widerruf-drei-wege.test.js. */
function uebergabeWiderrufDatensatz(eintrag, nutzlast) {
  const n = nutzlast || uebergabeWiderrufNutzlast(eintrag), row = formatAngaben('widerruf');
  return _formatTask(row.format, 'withdrawal')({ id: n.kennung, givenAt: n.urspruenglicherZeitpunkt, withdrawnAt: n.widerrufZeitpunkt, recipient: n.empfaenger,
    purpose: n.urspruenglicherZweck, scope: eintrag && eintrag.umfang, guide: row.leitfaden, context: row.kontext });
}
function _widerrufDateiname(eintrag) {
  return _dateiNamePraefix() + '_' + _dateinameWort('dateinameWiderruf') + '_' + String(eintrag.kennung || '').slice(0, 8);
}
function uebergabeWiderrufPdfErzeugen(eintrag, nutzlast, datensatz, opt) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    /* BERICHTIGT (21.08.2026, beim Streichen des Word-Wegs gefunden): hier stand `exportDocxFehlt`; der Fehler ist aber ein
       FEHLENDES jsPDF. Jetzt derselbe Wortlaut wie an den anderen jsPDF-Stellen. */
    if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info');
    return Promise.resolve('kein-jspdf');
  }
  const b = opt && opt.blatt;   // ein anderes Blatt im selben Weg (13.12.2026): { titel, rechts, zeilen, hinweis, datensatz, basis, endung, fertig }
  const n = b ? null : (nutzlast || uebergabeWiderrufNutzlast(eintrag));
  const ds = b ? b.datensatz : (datensatz || uebergabeWiderrufDatensatz(eintrag, n));
  let qrDataUrl = null;
  if (typeof window.qrcode === 'function') {
    try { const qr = window.qrcode(0, 'M'); qr.addData(JSON.stringify(ds)); qr.make(); qrDataUrl = qrImageAddress(qr); }
    catch (e) { qrDataUrl = null; }
  }
  const doc = new window.jspdf.jsPDF(_pdfPage('widerruf', 'mm', blattformat('widerruf')));
  doc.setProperties({ title: String(b ? b.titel : STRINGS.uebergabeWiderrufPdfTitel) });   // Dokumenttitel (18.09.2026)
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  drawFlowSheet(doc, 'withdrawal', withdrawalSheetModel(eintrag, n, qrDataUrl, b), {});
  const basis = b ? b.basis : _widerrufDateiname(eintrag);
  pdfDatenfassungEinbetten(doc, ds, basis + (b ? b.endung : formatAngaben('widerruf').ending));
  return new Promise((fertig) => _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
    // pdfBlobGeprueft meldet ein abgewiesenes PDF selbst (Toast); die Ablehnung endet unten in fertig(null), ohne Datei.
    pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => (blob ? dateiAusgeben(blob, basis + '.pdf', 'application/pdf') : 'abgebrochen')).then((weg) => {
      if (weg !== 'abgebrochen' && weg !== 'vorschau' && typeof ui !== 'undefined' && ui && ui.toast) ui.toast(b ? b.fertig : STRINGS.uebergabeWiderrufFertig, 'ok');
      fertig(weg);
    }, () => fertig(null));
  }));
}
