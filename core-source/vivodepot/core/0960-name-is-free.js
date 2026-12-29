// `frei`: die Person gibt das Zurückgehaltene für genau diese Weitergabe ausdrücklich frei (opt.sensibel); ohne die Angabe gefiltert.
function _nameIstFrei(frei) { return frei === true && !_nurFreigegebeneNamen; }
function inhaberNameFreigegeben(depot, frei) { return identitaetAnzeigename(_nameIstFrei(frei) ? _identitaetDes(depot || data) : identitaetOhneZurueckgehaltenenNamen(depot || data)); }
// Das Depot, nach dessen Entscheidungen der Name dieser Person gefiltert wird; `null`, wenn nichts zu filtern ist.
function _namensquelleZurAusgabe(personId, depot, frei) {
  const quelle = depot || data;
  // Ohne zurückgehaltenen Namensbestandteil gibt es nichts zu rechnen.
  if (_nameIstFrei(frei) || !(nameZurueckgehalten(quelle) || (imSubKontext() && nameZurueckgehalten(ankerDaten())))) return null;
  let von = null;
  if (personId && imSubKontext() && ((sitzungsAkteur && personId === sitzungsAkteur.personId)
    || personId === (_aktiverSubEintrag() || {}).handelndeKennung)) von = ankerDaten();
  else if (personId && quelle && _ankerAkteur && quelle === _ankerData && personId === _ankerAkteur.personId) von = quelle;
  else if (personId && quelle && (personId === quelle.inhaberPersonId
    || (quelle === data && (personId === _inhaberPersonIdFinden()
      || (sitzungsAkteur && sitzungsAkteur.eigenschaft === 'selbst' && personId === sitzungsAkteur.personId))))) von = quelle;
  return (von && nameZurueckgehalten(von)) ? von : null;
}
function personNameZurAusgabe(personId, gespeichert, depot, frei) {
  const von = _namensquelleZurAusgabe(personId, depot, frei);
  return von ? inhaberNameFreigegeben(von) : (gespeichert || '');
}
/* Der Registereintrag einer Person, wie er in eine Ausgabe darf (Befund NAME-IM-PERSONENBLOCK, 22.12.2026): neben `name` stehen dort
   Familienname und Vornamen getrennt, und auch sie folgen der Entscheidung der Person. Jede Ausgabe, die einen dieser drei Werte aus
   dem Register liest, liest ihn hier. Eine Kopie nur, wenn etwas zurückgehalten ist; das Register selbst bleibt unberührt. */
function personZurAusgabe(person, depot, frei) {
  const von = person ? _namensquelleZurAusgabe(person.id, depot, frei) : null;
  if (!von) return person;
  const id = _identitaetDes(von), freigegeben = identitaetOhneZurueckgehaltenenNamen(von);
  const aus = Object.assign({}, person, { name: inhaberNameFreigegeben(von) });
  // Der Familienname im Register kann beide Nachnamen tragen. Neu gerechnet wird ein Teil nur, wenn an ihm etwas zurückgehalten ist.
  for (const teile of [['last', 'second'], ['first']]) {
    const f = entryField(teile[0]), felder = teile.map(personField);
    if (!f || !aus[f] || !felder.some((t) => id[t] && !freigegeben[t])) continue;
    const rest = felder.map((t) => freigegeben[t]).find(Boolean);   // höchstens einer: der andere ist zurückgehalten oder es gibt ihn nicht
    if (rest) aus[f] = rest; else delete aus[f];
  }
  return aus;
}
function akteurNameZurAusgabe(personId, frei) { return personNameZurAusgabe(personId, akteurName(personId), undefined, frei); }
function _nurKennungUndName(m) { return !Object.keys(m).some((k) => k !== 'id' && k !== 'name' && m[k]); }
/* Prüfer für einen Eintrag, den der Kern nur angelegt hat, weil jemand dieses Sub-Depot vertretungsweise führt oder geführt hat: die
   handelnde Person dieser Sitzung und jede, die ein Eingabestempel „unter Vollmacht“ nennt.
   Wen ein Feld nennt (etwa als Notfallkontakt), der ist eine Angabe der vertretenen Person und bleibt. Im eigenen Depot trifft er nie zu. */
function _nurFuerVertretungAngelegt() {
  const ids = new Set();
  if (imSubKontext()) {
    ids.add((aktuellerSitzungsAkteur() || {}).personId);
    for (const bereich of Object.values((data && data.urheberschaft) || {})) for (const kette of Object.values(bereich || {})) {
      if (Array.isArray(kette)) for (const st of kette) if (st && actsForOther(st)) ids.add(st.akteur);
    }
  }
  return (m) => !!m && !!m.id && ids.has(m.id) && _nurKennungUndName(m) && !_personIrgendwoReferenziert(m.id);
}
/* Die ganze Personenliste für eine Ausgabe (Befund KONTAKT-PRIVAT-IM-BLATT, 22.12.2026): ohne die Einträge, die als „Privat“ markiert
   sind, wie in der Kontakte-Datei, und jeder Eintrag durch `personZurAusgabe`.
   Im Sub-Depot legt der Kern die vertretende Person beim Betreten selbst an, nur mit Kennung und Name (`personSicherstellen`). Dieser
   Eintrag ist keine Angabe der vertretenen Person und fehlt hier; trägt er mehr, hat ihn jemand als Kontakt geführt, und er bleibt. */
function personenListeZurAusgabe(frei) {
  const nurAngelegt = _nurFuerVertretungAngelegt();
  return (data && Array.isArray(data.menschen) ? data.menschen : []).filter((m) => m && !personWithheld(m) && !nurAngelegt(m)).map((m) => personZurAusgabe(m, undefined, frei));
}
// Die Inhaberin eines Sub-Depots: ihr gespeicherter Name aus der Liste des Ankers, gefiltert nach IHREN Entscheidungen.
function _menschenFuerAusschnitt(liste, depot) {
  return tiefKopie(liste).map((m) => personZurAusgabe(m, depot));
}
function subNameZurAusgabe(frei) { return (!_nameIstFrei(frei) && nameZurueckgehalten(data)) ? inhaberNameFreigegeben(data) : aktiverSubName(); }
function akteurName(personId) {
  const p = (data && data.menschen || []).find(m => m.id === personId);
  return (p && p.name) ? p.name : '';
}

/* ── Andock-Vertrag (3.3) — die schmale, stabile Kern-API für Module ────── */
// Module sprechen ausschließlich über dieses Objekt mit dem Kern. Es existiert
// bereits, obwohl in diesem Klumpen noch kein Modul andockt.
let _dynamischeAnlaesse = [];               // von kernAPI.registriereAnlass() gefüllt

function tiefKopie(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

// Nachtrag (Einstiegsmarken-Auftrag 08.08.2026, nach b32a9b9) — ERSETZT die vorherige Zwei-Flag-
// Fassung (`_hatteEchteSitzung`/`_hatteVorschauSitzung`) vollständig: ein boolesches „war es echt
// oder Vorschau" musste einen unbekannten Rest übriglassen (der Vertrauenspersonen-Weg fiel dort
// hinein und bekam eine unpassende Meldung). Jeder der fünf Wege, auf denen `data` einen echten
// Wert bekommt (gemessen — genau fünf Zuweisungsstellen im ganzen Kern), setzt jetzt beim Eintritt
// SEINE EIGENE Marke. Sub-Depot-Eintritt (`subKontextBetreten`, `data = sess.inhalt`) setzt bewusst
// KEINE eigene Marke — er läuft nur innerhalb einer bereits laufenden Anker-Sitzung, die Marke des
// Ankers bleibt richtig. `_depotSpeicherZuruecksetzen()` löscht diese Marke bewusst NICHT, aus
// demselben Grund wie bei der vorherigen Fassung: sie wird erst gebraucht, NACHDEM `data` schon
// weg ist — ein Reset genau dann wäre Selbstsabotage.
//   'anker-angelegt'         — depotAnlegen(): neues Depot, evtl. noch nie gesichert
//   'anker-datei-geoeffnet'  — depotLaden() über eine Datei (cryptoOverlayOeffnen, konfliktWaehleDatei)
//   'interner-wiedereinstieg'— depotLaden() über den internen Stand (depotAusIdbLaden), keine Datei nötig
//   'vertrauensperson'       — angehoerigenAusUmschlag(): fremdes Depot, Einladung/Datei einer anderen Person
//   'vorschau'               — vorschauDepotErzeugen(): nie ein Passwort, nie eine Datei
//   null                     — sollte nach diesem Bau nie mehr vorkommen; reine Absicherung (Zug 3)
let _einstiegsmarke = null;
// Nachtrag (Gesamtumbau 08.08.2026, Zug 3): 26 Schreibschutz-Wächter im Kern werfen wortgleich
// `_keinDepotFehler()`, wenn `data` null ist. Diese EINE Stelle erkennt genau diese
// Fehlerklasse an ihrer Kennung wieder und liefert den zur Einstiegsmarke passenden Wortlaut; jeder andere Fehler
// bleibt bei der bestehenden Generalmeldung. Regel statt Einzelfall-Reparatur — künftige Aufrufer
// desselben Wächters (Modal-Sicherheitsnetz, direkte Knopf-Handler wie listenEintragVerschieben)
// nutzen diese Funktion statt eigener Fallunterscheidung.
const _EINSTIEGSMARKE_MELDUNG = {
  'anker-angelegt': 'keinOffenesDepotFehlerMitDatei',
  'anker-datei-geoeffnet': 'keinOffenesDepotFehlerMitDatei',
  'interner-wiedereinstieg': 'keinOffenesDepotFehlerInternerWiedereinstieg',
  'vertrauensperson': 'keinOffenesDepotFehlerVertrauensperson',
  'vorschau': 'keinOffenesDepotFehlerVorschau',
};
// Der Fehler trägt die Kennung; der Satz für eine Anzeige, die `message` zeigt, kommt aus dem Textsatz.
const KEIN_DEPOT = 'kein-depot';
function _keinDepotFehler() { return Object.assign(new Error(STRINGS.keinOffenesDepot || KEIN_DEPOT), { code: KEIN_DEPOT }); }
// Jeder andere Wurf des Kerns: `code` ist die Kennung. `satz` steht nur dort, wo eine Anzeige `message` zeigt, und kommt aus dem Textsatz;
// sonst ist `message` die Kennung, mit `zusatz` (welches Ding betroffen ist) dahinter.
function _kennungsFehler(code, satz, zusatz) {
  return Object.assign(new Error(satz || (zusatz === undefined ? code : code + ':' + zusatz)), { code });
}
function fehlermeldungFuer(e) {
  if (e && e.code === KEIN_DEPOT) {
    const schluessel = _EINSTIEGSMARKE_MELDUNG[_einstiegsmarke];
    return STRINGS[schluessel] || STRINGS.keinOffenesDepotFehlerUnbekannt;   // Zug 3: reine Absicherung
  }
  return STRINGS.aktionFehlgeschlagen;
}
// Was eine Anzeige der Person zu einem Fehler sagt: den Satz am Fehlerobjekt, wenn es eine Kennung und einen Satz trägt, sonst den
// allgemeinen Satz der Stelle. Die rohe Meldung (Kennung ohne Satz, Meldung des Browsers) steht nur in der Konsole.
function anzeigeSatz(e, allgemein) {
  const code = e && typeof e.code === 'string' ? e.code : '';
  if (code === KEIN_DEPOT) return fehlermeldungFuer(e);
  const satz = code ? String(e.message || '') : '';
  if (satz && satz !== code && !satz.startsWith(code + ':')) return satz;
  try { console.error('anzeige-ohne-satz', e); } catch (_) {}
  return allgemein || STRINGS.aktionFehlgeschlagen;
}

// Arbeitsregel Wortlaute (08.08.2026): „wer zum Passwort auffordert, sorgt dafür, dass ein
// Passwortfeld sichtbar oder einen Klick entfernt ist — ist es das nicht, wird der Weg gebaut,
// nicht der Text weichgespült." Bei 'interner-wiedereinstieg' feuert die Meldung, während die
// Nutzerin irgendwo im Content steht (Modal-Sicherheitsnetz oder ein Knopf-Handler wie
// listenEintragVerschieben) — das Passwortfeld des internen Eintritts (#co-pw im crypto-overlay)
// ist von dort NICHT sichtbar. Diese Funktion räumt die Sicht frei und zeigt es. `data` ist an
// dieser Stelle bereits null (genau deshalb feuert die Meldung) — bewusst KEIN geheZuZuhause():
// das prüft auf eine noch laufende Sitzung (Speichern, Warnungen), die es hier nicht mehr gibt.
function zeigeInternenWiedereintritt() {
  try { const banner = document.getElementById('wiedereinstieg-banner'); if (banner) banner.hidden = true; } catch (_) {}
  try { const appEl = document.getElementById('app'); if (appEl) appEl.classList.remove('an'); } catch (_) {}
  overlayModalOeffnen();
  renderCryptoOverlay(null, true);
}

// Nachtrag 08.08.2026 (Einwand gegen den reinen Toast-Knopf): ein Toast ist FLÜCHTIG — nach
// Sekunden weg, ohne Fokus-Management per Tastatur nicht erreichbar, als Live-Region statt fokussiert
// angesagt, auf Mobil leicht übersehen/weggewischt. Für 'interner-wiedereinstieg' ist er der EINZIGE
// Weg zurück — ein flüchtiger Träger dafür verdeckt die Erreichbarkeits-Lücke, statt sie zu schließen.
// Dieses Banner ist der TRÄGER (bleibt stehen, bis genutzt oder bewusst geschlossen); der Toast bleibt
// als schnellerer Beschleuniger daneben bestehen (Klick auf eine der beiden Stellen tut dasselbe).
function zeigeInternerWiedereinstiegBanner() {
  try {
    const el = document.getElementById('wiedereinstieg-banner'); if (!el) return;
    const t = document.getElementById('wiedereinstieg-text'); if (t) t.textContent = STRINGS.keinOffenesDepotFehlerInternerWiedereinstieg;
    const btn = document.getElementById('wiedereinstieg-oeffnen');
    if (btn) { btn.textContent = STRINGS.btnDepotOeffnen; btn.onclick = () => zeigeInternenWiedereintritt(); }
    const x = document.getElementById('wiedereinstieg-x');
    if (x) { x.setAttribute('aria-label', STRINGS.d37NamenlosWeg); x.onclick = () => { el.hidden = true; }; }
    el.hidden = false;
  } catch (_) {}
}

/* ── Einmal-Dialoge in Reihe (05.10.2026, Befund VERSIONSTOR-HINWEIS-AIR-ROT) ─────────────────
   ui.modal hat EINEN Host und stapelt nicht. Sieben Einmal-Dialoge warteten darum je für sich in einer
   Schleife auf einen freien Host und gaben nach 40 × 250 ms still auf. Auf einem belasteten Prüfrechner
   fehlte so der Hinweis „nur lesen“ zu einer Datei aus einer neueren Fassung, ohne Spur. Jetzt gibt
   es eine Warteschlange: Ein Dialog, der den Host belegt findet, wird beim nächsten Schließen
   nachgeholt, ohne Frist. Überschreibt ein anderer ui.modal-Aufruf einen Dialog aus dieser Reihe,
   wandert er zurück an den Anfang. Gleiche Schlüssel werden zusammengelegt. Die Reihe und die Spur
   fallen mit dem Depot (_depotSpeicherZuruecksetzen: Schließen, Hintergrund-Wipe, Eingangsschirm).
   Den Belegt-Zustand des Hosts liest außerhalb dieses Blocks und ui.modal niemand mehr
   (Wächter tests/einmal-dialoge-reihe.test.js). */
let _dialogReihe = [];             // [{ schluessel, fn }], wartend
let _dialogAusReihe = null;        // der gerade gezeigte Eintrag aus der Reihe, sonst null
let _dialogReiheImAufbau = null;   // gesetzt, während fn() ui.modal aufruft
let _dialogGeneration = 0;         // steigt mit jedem Depot-Reset; ein Wartender aus einer früheren Generation verfällt
/* Die Spur: nur Schlüssel der letzten Dialoge, nie ihr Text. Ein Dialog aus der Reihe trägt seinen Schlüssel,
   ein Titel aus STRINGS seine Kennung, alles andere heißt '(frei)'; ein freier Titel kann Depot-Inhalt tragen
   (Namen), und die Spur steht in der Testfassung auf der Test-Fläche (U2-ADR-494), dort für jedes Skript der Seite lesbar; das ausgelieferte Produkt trägt die Fläche nicht. Nur im Arbeitsspeicher,
   nie in Datei, Export oder Konsole. Sie erklärt einen fehlenden Hinweis, wenn eine Probe ihn vermisst. */
const _DIALOG_SPUR_MAX = 8;
let _dialogSpurRing = [];
let _modalLauf = 0;                // zählt jeden gezeigten Dialog; daran erkennt die Konfliktfrage, ob sie noch steht

/* I02 (Bedienkonzept, Muster 03 und 15): der Schließweg jedes Dialogs. Ob ein Körper Eingaben trägt, ist rein prüfbar. Das Schließen-Kreuz und die
   Verwerfen-Rückfrage kommen aus der Vorlage #modal-teile (keine zweite HTML-Senke, Texte nur als Text); die Rückfrage ist verborgen,
   bis sie gebraucht wird. Esc und Hintergrund hängen am Dokument bzw. am Host, solange ein Dialog offen ist. */
function _modalMitEingabe(koerperHTML) {
  return /<(select|textarea)\b|<input\b(?![^>]*\btype="(?:hidden|button|submit|reset)")/i.test(String(koerperHTML || ''));
}
function _modalTeileEinsetzen(box, o) {
  if (o.mitEingabe) { const abbr = document.getElementById('m-abbr'); if (abbr && abbr.remove) abbr.remove(); }
  const vorlage = document.getElementById('modal-teile');
  const titelKnoten = document.getElementById('modal-titel');
  if (vorlage && vorlage.content && typeof vorlage.content.cloneNode === 'function' && titelKnoten) {
    const teile = vorlage.content.cloneNode(true);
    const kopf = teile.querySelector('.modal-kopf');
    const frage = teile.querySelector('.modal-verwerfen');
    box.insertBefore(kopf, titelKnoten);
    kopf.appendChild(titelKnoten);
    box.appendChild(frage);
  }
  const x = document.getElementById('m-x');
  if (x) { x.setAttribute('aria-label', String(STRINGS.btnSchliessen)); x.hidden = !!o.pflicht; }
  const frageText = document.getElementById('m-verwerfen-frage');
  if (frageText) frageText.textContent = String(STRINGS.modalVerwerfenFrage);
  const weiter = document.getElementById('m-weiter');
  if (weiter) weiter.textContent = String(STRINGS.modalWeiterBearbeiten);
  const ja = document.getElementById('m-verwerfen');
  if (ja) ja.textContent = String(STRINGS.btnVerwerfen);
}
function _modalVerwerfenFragen(box, verwerfen, zurueck) {
  const akt = box.querySelector ? box.querySelector('.modal-aktionen') : null;
  if (akt) akt.hidden = true;
  const frage = document.getElementById('m-verwerfen-block');
  if (frage) frage.hidden = false;
  const weiter = document.getElementById('m-weiter');
  const ja = document.getElementById('m-verwerfen');
  if (weiter) { weiter.onclick = zurueck; if (weiter.focus) weiter.focus(); }
  if (ja) ja.onclick = verwerfen;
}
function _modalVerwerfenZurueck(box) {
  const frage = document.getElementById('m-verwerfen-block');
  if (frage) frage.hidden = true;
  const akt = box.querySelector ? box.querySelector('.modal-aktionen') : null;
  if (akt) akt.hidden = !_modalAktionenMitKnopf(akt);
}
/* DIALOG-SCHLIESSEN-DOPPELT (I02): ein Dialog, dessen Hauptknopf nur „Schließen“ heißt, zeigt ihn nicht; das Schließen-Kreuz, Esc und der
   Hintergrund gehen seinen Weg (beimSchliessen 'primaer'), so bleibt seine Wirkung. Bleibt in der Leiste kein sichtbarer Knopf, verschwindet sie. */
/* Rückfrage vor etwas Unumkehrbarem (Entscheid 20.11.2026: „Löschen sollte lieber rot sein … denn es ist irreversibel“): EINE Art für alle Stellen.
   „Abbrechen“ ist der Hauptknopf, das Bestätigen der zweite Knopf in Warnfarbe (zweitAktion.warnung, Vorbild: Löschen einer Übergabe).
   Eine Stelle setzt hier nur Titel, Körper, Beschriftung und Wirkung — kein eigenes primaerLabel für das Entfernen. Gibt wie ui.modal die Schließfunktion zurück. */
function rueckfrageUnumkehrbar({ titel, koerperHTML, bestaetigenLabel, onBestaetigen }) {
  return ui.modal({
    titel,
    koerperHTML,
    primaerLabel: STRINGS.btnAbbrechen,
    onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); },
    ohneAbbrechen: true,
    zweitAktion: { label: bestaetigenLabel, warnung: true, handler: onBestaetigen },
  });
}
/* Dasselbe Sicherheitsnetz wie am Hauptknopf (#m-ok) für die Zweit- und Drittaktion eines Dialogs: ein Fehler (geworfen oder als
   abgelehntes Versprechen) bleibt nicht still im offenen Dialog stehen, er erscheint über zeigeKernFehler. Probe: tests/modal-zweitaktion-netz.test.js. */
async function _modalAktionMitNetz(handler, schliessen) {
  try { await handler(schliessen); } catch (e) {
    try { console.error(e); } catch (_) {}
    zeigeKernFehler(e, schliessen);
  }
}
function _modalNurSchliessenKnopf(primaerLabel, pflicht) {
// 01.12.2026: Nur ein Text gilt als „Schließen“. Im Gerüst ohne Sprachsatz sind Label und STRINGS.btnSchliessen beide undefined; sie galten als gleich, #m-ok verschwand.
  return !pflicht && typeof STRINGS === 'object' && STRINGS && typeof primaerLabel === 'string' && primaerLabel === STRINGS.btnSchliessen;
}
function _modalAktionenMitKnopf(akt) {
  if (!akt || !akt.querySelectorAll) return true;
  for (const b of akt.querySelectorAll('button')) if (!b.hidden) return true;
  return false;
}
let _modalEscHoerer = null;
function _modalSchliesswegeSetzen(host, versuch) {
  _modalSchliesswegeLoesen();
  host.onclick = (e) => { if (e && e.target === host) versuch(); };
  _modalEscHoerer = (e) => { if (e && e.key === 'Escape' && _modalBelegt() && !e.defaultPrevented) { e.preventDefault(); versuch(); } };
  if (document.addEventListener) document.addEventListener('keydown', _modalEscHoerer);
}
function _modalSchliesswegeLoesen() {
  const host = document.getElementById('modal-rueck');
  if (host) host.onclick = null;
  if (_modalEscHoerer && document.removeEventListener) document.removeEventListener('keydown', _modalEscHoerer);
  _modalEscHoerer = null;
}
/* Befund DIALOG-HANDLER-HAELT-PASSWORT (20.12.2026): #modal-rueck und #modal-inhalt bleiben stehen, Esc hört am Dokument. Was dort hängt, hält
   die Umgebung seines Dialogs im Speicher, bei einem Passwort-Dialog auch das Passwort, bis der nächste Dialog öffnet. Darum löst es
   jedes Schließen und jede Sperre. Die Knöpfe und Felder fallen mit dem Inhalt weg. Probe: tests/schliessen-raeumt-klartext.test.js. */
function _modalHandlerLoesen() {
  _modalSchliesswegeLoesen();
  const box = document.getElementById('modal-inhalt');
  if (box) { box.oninput = null; box.onchange = null; }
}
/* Hintergrund eines offenen Dialogs (BITV 2.4.3 Fokusreihenfolge, 2.4.11 Fokus nicht verdeckt; 13.12.2026). Vorher verließ Tab jeden
   Dialog und landete verdeckt unter dem Hintergrund in Seitenleiste und Kopfleiste. Offen: #overlay und jedes Kind von #app bekommen
   `inert`, der Fokus vor dem Öffnen wird gemerkt. Zu: `inert` kommt weg, und der Fokus geht zurück, wenn sein Element noch steht.
   .banner-stapel bleibt frei: seine Meldungen liegen über dem Schleier und müssen auch bei offenem Dialog bedienbar und hörbar sein.
   #content gehört zugleich dem Eingangsschirm (overlayModalOeffnen setzt dort inert und aria-hidden): trägt es aria-hidden, bleibt es zu.
   Jeder Weg, der den Dialog schließt, ruft diese Stelle mit false: ui.modal selbst, _vorfuehrungModalZu und _eingangsschirmDomAufraeumen
   (Eingangsschirm nach dem Sperren). */
// Der gemerkte Fokus hängt an der Funktion, nicht an einer Variablen der Datei: der Eingangsschirm räumt schon beim Start auf.
function _modalHintergrundSetzen(offen) {
  const app = document.getElementById('app');
  const ziele = [document.getElementById('overlay')];
  for (const kind of Array.from((app && app.children) || [])) if (!kind.matches('.banner-stapel')) ziele.push(kind);
  if (offen && !_modalHintergrundSetzen.fokus) {
    const a = document.activeElement;
    if (a && a !== document.body && !(a.closest && a.closest('#modal-rueck'))) _modalHintergrundSetzen.fokus = a;
  }
  for (const el of ziele) {
    if (!el || !el.setAttribute) continue;
    if (offen) el.setAttribute('inert', '');
    else if (!(el.id === 'content' && el.getAttribute('aria-hidden') === 'true')) el.removeAttribute('inert');
  }
  if (!offen) {
    _modalHandlerLoesen();   // jeder Weg, der den Dialog schließt, kommt hier vorbei
    const f = _modalHintergrundSetzen.fokus;
    _modalHintergrundSetzen.fokus = null;
    if (f && f.isConnected !== false && typeof f.focus === 'function' && !(f.closest && f.closest('[inert]'))) {
      try { f.focus({ preventScroll: true }); } catch (_) { /* Fokus zurück ist Zugabe, das Schließen gilt */ }
    }
  }
}
function _modalBelegt() {
  const host = document.getElementById('modal-rueck');
  return !!(host && host.classList && host.classList.contains('an'));
}
function _wennDialogFrei(schluessel, fn) {
  if (typeof fn !== 'function') return;
  if (_dialogReihe.some((e) => e.schluessel === schluessel)) return;            // zusammenlegen
  if (_dialogAusReihe && _dialogAusReihe.schluessel === schluessel && _modalBelegt()) return;   // steht gerade
  const eintrag = { schluessel, fn };
  if (_modalBelegt()) { _dialogReihe.push(eintrag); return; }
  _dialogAusReiheZeigen(eintrag);
}
function _dialogAusReiheZeigen(eintrag) {
  _dialogReiheImAufbau = eintrag;
  try { eintrag.fn(); } catch (_) { /* ein Einmal-Dialog darf den Weg, der ihn auslöst, nie stören */ }
  finally { _dialogReiheImAufbau = null; }
}
function _dialogReiheAbarbeiten() {
  while (_dialogReihe.length && !_modalBelegt()) _dialogAusReiheZeigen(_dialogReihe.shift());
}
function _dialogReiheLeeren() {
  _dialogGeneration += 1;
  _konfliktFrageFallenLassen();
  if (_zusammenOhneAntwort) _zusammenOhneAntwort();
  _dialogReihe = []; _dialogAusReihe = null; _dialogReiheImAufbau = null; _dialogSpurRing = [];
}
function _dialogSpur() { return _dialogSpurRing.slice(); }
function _dialogSpurSchluessel(ausReihe, titel) {
  if (ausReihe) return ausReihe.schluessel;
  if (typeof titel === 'string' && titel && typeof STRINGS === 'object' && STRINGS) {
    for (const k of Object.keys(STRINGS)) if (STRINGS[k] === titel) return k;
  }
  return '(frei)';
}

// Ein Feld im scrollenden Dialog-Körper ganz in Sicht holen: über die Knopfleiste, wenn es unten angeschnitten ist, unter den Kopf,
// wenn es oben angeschnitten ist. Liegt es schon mit Rand im Körper, bleibt der Körper stehen. Der Rand hält Unterlinie und Fokusring frei.
function modalFeldInSicht(koerper, el) {
  if (!el || !el.getBoundingClientRect || !koerper || !koerper.getBoundingClientRect) return;
  const k = koerper.getBoundingClientRect();
  const f = el.getBoundingClientRect();
  const rand = uiMeasure('dialogEdge');
  if (f.bottom > k.bottom - rand && f.height < k.height - 2 * rand) koerper.scrollTop += f.bottom - k.bottom + rand;
  else if (f.top < k.top + rand) koerper.scrollTop -= k.top - f.top + rand;
}

// Zentrale Fehler-Anzeige für den 26-fachen Schreibschutz-Wächter („Kein offenes Depot."). Ersetzt
// die vier gleichlautenden `ui.toast(fehlermeldungFuer(e), 'fehler')`-Aufrufe — Regel statt
// Wiederholung. `vorherSchliessen` (optional): ein bereits offenes Modal muss VOR dem Wechsel zum
// crypto-overlay weg (sonst läge es blockierend über der neuen Sicht) — nur der Modal-Aufrufer hat
// diese Funktion, Knopf-Handler außerhalb eines Modals übergeben nichts.
function zeigeKernFehler(e, vorherSchliessen) {
  const meldung = fehlermeldungFuer(e);
  let aktion = null;
  if (e && e.code === KEIN_DEPOT && _einstiegsmarke === 'interner-wiedereinstieg') {
    aktion = { label: STRINGS.btnDepotOeffnen, handler: () => {
      if (typeof vorherSchliessen === 'function') { try { vorherSchliessen(); } catch (_) {} }
      zeigeInternenWiedereintritt();
    } };
    zeigeInternerWiedereinstiegBanner();   // der TRÄGER — der Toast (unten) ist nur der Beschleuniger
  }
  try { if (ui && ui.toast) ui.toast(meldung, 'fehler', aktion); } catch (_) {}
}

/* ── UI-Bausteine (werden als kernAPI.ui durchgereicht) ─────────────────── */
const ui = {
  icon,
  leerZustand() {
    const span = document.createElement('span');
    span.className = 'leer';
    span.textContent = STRINGS.leerZustand;     // „Nicht hinterlegt" — überall dieselbe Phrase
    return span;
  },
  // `aktion` (optional, additiv, Nachtrag 08.08.2026): { label, handler() } — ein Knopf im Toast
  // für Fehler, deren Weg zurück eine erreichbare Handlung braucht (Arbeitsregel Wortlaute:
  // „wer zum Passwort auffordert, sorgt dafür, dass ein Passwortfeld sichtbar oder einen Klick
  // entfernt ist"). Wiederverwendet die .toast-tipp/.toast-tipp-btn-Klassen. Ohne Angabe unverändert.
  toast(text, art, aktion, optionen) {
    const host = document.getElementById('toast-host');
    const el = document.createElement('div');
    el.className = 'toast' + (art ? ' ' + art : '') + (aktion ? ' toast-tipp' : '');
    const textEl = document.createElement('span');
    if (aktion) textEl.className = 'toast-tipp-text';
    textEl.textContent = text;
    el.appendChild(textEl);
    // `aktion.bleibt` (v929): der Toast bleibt, bis die Person den Knopf drückt — für Listen, deren Inhalt sonst verloren wäre.
    // `optionen.dauer` (04.11.2026): eine Meldung mit einer Angabe, die man lesen muss, bleibt länger stehen.
    const dauer = (optionen && optionen.dauer) || (aktion ? 8000 : 3200);
    let timer = (aktion && aktion.bleibt) ? null : _ohneProzessHalt(setTimeout(() => el.remove(), dauer));   // Knopf braucht mehr Lesezeit
    // MELDUNG-NACH-SEITENWECHSEL (23.11.2026): Zeitpunkt und „bleibt“ am Element, damit _meldungenBeimSeitenwechsel ältere Meldungen beim
    // Wechsel der Seite entfernt, eine bleibende aber stehen lässt.
    el.setAttribute('data-toast-zeit', String(Date.now()));
    if (aktion && aktion.bleibt) el.classList.add('toast-bleibt');
    // (27.08.2026): mehrere schnell hintereinander ausgeloeste Toasts stapelten
    // sich unten (position:fixed) und verdeckten Seiteninhalt bis zu ~3,2s PRO Toast, ohne
    // Wegklick-Moeglichkeit. Nur bei !aktion — ein Toast MIT aktion hat schon eine bewusste
    // Handlung (der Knopf); ein zusaetzlicher Flaechen-Klick wuerde ihn konkurrieren.
    if (!aktion) el.onclick = () => { clearTimeout(timer); el.remove(); };
    if (aktion && typeof aktion.handler === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-tipp-btn';
      btn.textContent = aktion.label;
      btn.onclick = () => { clearTimeout(timer); el.remove(); aktion.handler(); };
      el.appendChild(btn);
    }
    host.appendChild(el);
  },
  // `zweitAktion` (optional, additiv): eine ZWEITE Aktion neben Primär/Abbrechen — { label, handler(schliessen) }.
  // Genutzt z. B. von der D2-Schließen-Warnung ([Passwort setzen] [Trotzdem schließen]). Ohne Angabe
  // unverändert (rückwärts-kompatibel).
  // `zweitAktion.warnung` (optional, additiv, Frischer-Blick-Fund 27./28.08.2026, Entscheidung
  // 28.08.2026): markiert eine IRREVERSIBLE zweitAktion mit Text in --error statt der
  // normalen .btn-sek-Farbe — Apple-Konvention (Knopf-Farbe selbst, kein Rahmen), keine neue
  // Erfindung. Genutzt vom Aushängen-Dialog ("Ich gebe es ab."), das sonst optisch nicht von
  // "Abbrechen" zu unterscheiden war. Ohne Angabe unverändert.
  // `onAbbrechen` (optional, additiv, Karteileiche-Rollback — keine tragende ADR): läuft VOR dem Schließen, NUR auf dem
  // echten Abbrechen-Weg (das „Abbrechen"-Knopf ist heute der EINZIGE Schließ-Pfad — kein X/Backdrop/
  // Escape). NICHT bei onPrimaer/Speichern. Genutzt für den Rollback provisorisch im Eintrags-Modal
  // angelegter, unreferenzierter Personen. Ohne Angabe unverändert.
  // `zweitAktion.textKnopf` und `zweitAktion.hinweis` (optional, additiv, S2 31.10.2026): die zweitAktion als Textknopf links,
  // der Hinweis in derselben Zeile daneben (Schritt 2 des Anlegens: „Später einrichten“ mit seiner Tragweite). Ohne Angabe unverändert.
  // `drittAktion` (optional, additiv, Zug 2 Auftrag „Depot ist Datei" 08.08.2026): eine DRITTE
  // Aktion neben Primär/Zweit/Abbrechen — { label, handler(schliessen) }. Genutzt vom Dirty-Fall
  // des Schließen-Dialogs (drei bewusste Wege statt zwei: sichern / nur merken / trotzdem
  // schließen). Rendert links von zweitAktion (am weitesten von der Primär-Aktion entfernt, für
  // die am wenigsten empfohlene Option). Ohne Angabe unverändert (rückwärts-kompatibel).
  /* 16.09.2026 (v1-Blocker Sicherheit): das Modal maskiert Titel und jede Knopf-Beschriftung SELBST.
     Vorher setzte es sie roh ins innerHTML und verließ sich darauf, dass jeder Aufrufer maskiert —
     85 Aufrufer, 17 taten es, fünf reichten Werte aus Daten oder Modulen roh durch. Ein Titel, der
     absichtlich HTML trägt (heute nur das Logo vor drei Anlege-/Passwort-Dialogen), kommt über das
     ausdrückliche Feld `titelHTML`; `koerperHTML` bleibt HTML per Vertrag. */
  // `beimSchliessen` (I02): was Schließen-Kreuz, Esc und Hintergrund in einem Dialog ohne „Abbrechen“ tun, der eine Zusage schuldet: 'zweit' geht den Weg
  // der zweitAktion („Später“, „Nein“), 'primaer' den des Hauptknopfs (ein „Schließen“, das danach weiterfragt);
  // 'schliessen' sagt ausdrücklich: nur schließen, obwohl ein Knopf weiterführt (zu einer anderen Wahl). Ohne Angabe: nur schließen.
  // `pflicht` (I02, 04.11.2026): ein Schritt, der eine Entscheidung verlangt (Konflikt, Anlege-Schritt): kein Schließen-Kreuz, Esc und Hintergrund
  // schließen nicht. `wendetLiveAn` (I02): der Dialog übernimmt Eingaben sofort (Einstellungen); dann fragt das Schließen-Kreuz nicht nach dem Verwerfen.
  modal({ titel, titelHTML, koerperHTML, primaerLabel, onPrimaer, ohneAbbrechen, zweitAktion, drittAktion, onAbbrechen, pflicht, wendetLiveAn, beimSchliessen, nebenwegHTML, abbrechenBleibt, blatt }) {
    const host = document.getElementById('modal-rueck');
    const box = document.getElementById('modal-inhalt');
    // Härtung: ohne Modal-Container kein stiller Tot-Zustand — wenigstens ein Toast.
    if (!host || !box) { try { ui.toast((STRINGS && STRINGS.anlegenFehler) || 'dialog-nicht-verfuegbar', 'fehler'); } catch (_) {} return () => {}; }
    // #modal-titel ist der zugängliche NAME des Dialogs (aria-labelledby am Host, siehe
    // dort). Er muss bei JEDEM Öffnen entstehen — ui.modal ist der einzige Weg, der
    // #modal-rueck.an setzt, darum trägt genau diese Zeile den Namen.
    // I02 (Bedienkonzept, Muster 03/15): jeder Dialog trägt links oben ein Schließen-Kreuz; Esc und ein Klick auf den Hintergrund schließen ebenso.
    // Ein Blatt mit Eingabe hat unten nur den Hauptknopf; „Abbrechen“ als Zweitknopf bleibt nur in kurzen Rückfragen ohne Eingabe.
    const mitEingabe = _modalMitEingabe(koerperHTML);
    // DIALOG-SCHLIESSEN-DOPPELT: ein Hauptknopf „Schließen“ neben dem Kreuz wäre ein zweiter Weg für dieselbe Handlung; er bleibt verborgen im Baum
    // (Enter und das Kreuz lösen ihn aus), seine Wirkung geht über das Kreuz.
    const nurSchliessenKnopf = _modalNurSchliessenKnopf(primaerLabel, pflicht);
    if (nurSchliessenKnopf && !beimSchliessen) beimSchliessen = 'primaer';
    box.innerHTML =
      '<h3 id="modal-titel">' + (titelHTML != null ? titelHTML : escapeHTML(String(titel))) + '</h3>' +
      '<div class="modal-koerper">' + koerperHTML + '</div>' +
      '<div class="modal-aktionen">' +
        // Zielbild 01 (Depot anlegen): ein Nebenweg als Textknopf links in der Fußleiste; am Telefon steht er unter dem Hauptknopf.
        (nebenwegHTML ? '<span class="modal-nebenweg">' + nebenwegHTML + '</span>' : '') +
        // Dialoge, die LIVE anwenden (z. B. Einstellungen), brauchen kein „Abbrechen".
        (ohneAbbrechen ? '' : '<button class="btn btn-sek" id="m-abbr">' + escapeHTML(String(STRINGS.btnAbbrechen)) + '</button>') +
        (drittAktion ? '<button class="btn btn-sek" id="m-dritt">' + escapeHTML(String(drittAktion.label)) + '</button>' : '') +
        (zweitAktion && zweitAktion.textKnopf ? '<span class="modal-zweit-text"><button type="button" class="btn-text" id="m-zweit">' + escapeHTML(String(zweitAktion.label)) + '</button>' +
          '<span class="einst-hint" id="m-zweit-hinweis">' + escapeHTML(String(zweitAktion.hinweis || '')) + '</span></span>' :
         zweitAktion ? '<button class="btn btn-sek' + (zweitAktion.warnung ? ' btn-sek-warnung' : '') + '" id="m-zweit">' + escapeHTML(String(zweitAktion.label)) + '</button>' : '') +
        '<button class="btn" id="m-ok">' + escapeHTML(String(primaerLabel)) + '</button>' +
      '</div>';
    // I02: das Schließen-Kreuz links oben neben dem Titel und die verborgene Rückfrage „Ihre Eingaben verwerfen?“ kommen aus der Vorlage
    // #modal-teile (keine zweite HTML-Senke); ein Blatt mit Eingabe verliert „Abbrechen“, es schließt über das Kreuz.
    // Zielbild 01: ein Fenster mit Schritten behält „Abbrechen“ neben dem Hauptknopf (am Telefon nur das Kreuz); es geht den Weg des Kreuzes.
    _modalTeileEinsetzen(box, { pflicht: !!pflicht, mitEingabe: mitEingabe && !abbrechenBleibt });
    if (box.classList) { box.classList.remove('modal-mit-abbrechen'); if (abbrechenBleibt) box.classList.add('modal-mit-abbrechen'); }
    // Entscheid 17.11.2026 (Dummy 11.11.2026, Desktop-Dummy Z. 252–255): JEDES Fenster steht schmal (bis 767 px) als Blatt unten, breit bleibt es mittig;
    // die Klasse „modal-blatt“ ist der Standard, kein Aufrufer muss etwas angeben. Ein Aufrufer kann die Option `blatt` ausdrücklich auf false setzen; die Ausnahmeliste ist leer
    // (tests/dialoge-als-blatt.test.js), jede Ausnahme braucht einen benannten Grund und einen eigenen Entscheid.
    if (box.classList) { box.classList.remove('modal-blatt'); if (blatt !== false) box.classList.add('modal-blatt'); }
    if (nurSchliessenKnopf) {
      const okKnopf = document.getElementById('m-ok');
      if (okKnopf) okKnopf.hidden = true;
      const akt = box.querySelector ? box.querySelector('.modal-aktionen') : null;
      if (akt && !_modalAktionenMitKnopf(akt)) akt.hidden = true;
    }
    // Befund der Produktverantwortung 01.11.2026 (Anlegen-Fenster): WebKit holt ein Feld beim Fokus nur bis an die Kante des scrollenden
    // Körpers, die Unterlinie bleibt darunter. Bekommt ein Feld im Körper den Fokus, holt der Körper es mit Rand in Sicht (modalFeldInSicht).
    const koerper = box.querySelector ? box.querySelector('.modal-koerper') : null;
    if (koerper && koerper.addEventListener) koerper.addEventListener('focusin', (ev) => modalFeldInSicht(koerper, ev.target));
    // U2-ADR-065-Nachlauf: die Scroll-Position der Eingangsseite merken, damit sie nach dem Schließen
    // WIEDERHERGESTELLT wird (sonst „Sprung nach oben" bei jedem Eintrags-Dialog — Befund 08.07.).
    const _scrollVorModal = (typeof window !== 'undefined' && typeof window.scrollY === 'number') ? window.scrollY : 0;
    // Einmal-Dialoge in Reihe: überschreibt dieser Aufruf einen Dialog aus der Reihe, geht der an den Anfang zurück.
    if (_dialogAusReihe && _dialogAusReihe !== _dialogReiheImAufbau && host.classList.contains('an')) _dialogReihe.unshift(_dialogAusReihe);
    const _ausReihe = _dialogReiheImAufbau;
    _dialogAusReihe = _ausReihe;
    _dialogSpurRing.push(_dialogSpurSchluessel(_ausReihe, titel));
    if (_dialogSpurRing.length > _DIALOG_SPUR_MAX) _dialogSpurRing.shift();
    host.classList.add('an');
    _modalLauf += 1;
    _modalHintergrundSetzen(true);
    // Jeder Dialog, der ein Info-Zeichen nach einer Beschriftung trägt (infoBeschriftungHTML, Muster 26), bekommt es hier verdrahtet.
    try { infoblaetterVerdrahten(box); } catch (_) { /* ein Erklärblatt ist Zugabe, der Dialog öffnet auch ohne */ }
    // Härtung Mobil: der Dialog liegt per z-index über dem Overlay (#modal-rueck:200 >
    // #overlay:100) und ist position:fixed am Viewport. Der Dialog-INHALT startet oben (host.scrollTop=0);
    // der Fenster-Scroll wird beim Schließen zurückgesetzt statt hart auf 0 (kein Verlust der Stelle).
    try { if (host.scrollTop != null) host.scrollTop = 0; } catch (_) {}
    const schliessen = () => {
      host.classList.remove('an'); box.innerHTML = '';
      _modalHintergrundSetzen(false);
      try { if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, _scrollVorModal); } catch (_) {}
      if (_dialogAusReihe === _ausReihe) _dialogAusReihe = null;
      // Nach dem Schließen, nicht darin: ein Aufrufer, der schliesst und gleich den nächsten Dialog öffnet,
      // geht vor; die Reihe wartet dann auf dessen Schließen.
      if (_dialogReihe.length && typeof setTimeout === 'function') setTimeout(_dialogReiheAbarbeiten, 0);
    };
    // 1a: Abbruch-Hook VOR dem Schließen. Ein geworfener Fehler darf das Schließen nie verhindern
    // (sonst totes Modal) — daher gekapselt. Ohne onAbbrechen exakt das alte Verhalten.
    const abbrechenSchliessen = () => {
      // Der Weg der zweitAktion; trägt sie einen eigenen Schließweg (WHC-SCHLIESSEN-OHNE-HINWEIS, 01.12.2026), gehen Kreuz, Escape und Hintergrund dorthin.
      if (beimSchliessen === 'zweit' && zweitAktion && typeof zweitAktion.handler === 'function') { (typeof zweitAktion.beimSchliessen === 'function' ? zweitAktion.beimSchliessen : zweitAktion.handler)(schliessen); return; }
      if (beimSchliessen === 'primaer') { const ok = document.getElementById('m-ok'); if (ok) { ok.click(); return; } }
      if (typeof onAbbrechen === 'function') {
        try { onAbbrechen(); } catch (e) { try { console.error('modal-abbrechen-fehlgeschlagen', e); } catch (_) {} }
      }
      schliessen();
    };
    // I02: Schließen-Kreuz, Esc und Hintergrund gehen denselben Weg wie „Abbrechen“. Hat die Person etwas geändert, fragt der Dialog erst, ob die
    // Eingaben verworfen werden sollen. Während der Hauptknopf arbeitet (aria-busy), schließt nichts.
    let geaendert = false;
    let fragt = false;
    const zurueck = () => { fragt = false; _modalVerwerfenZurueck(box); };
    const merken = (e) => { if (!wendetLiveAn && (!e || e.isTrusted !== false)) geaendert = true; };
    box.oninput = merken; box.onchange = merken;
    const schliessenVersuch = () => {
      const ok = document.getElementById('m-ok');
      if (ok && ok.getAttribute && ok.getAttribute('aria-busy') === 'true') return;
      if (fragt) { zurueck(); return; }
      if (geaendert) { fragt = true; _modalVerwerfenFragen(box, abbrechenSchliessen, zurueck); return; }
      abbrechenSchliessen();
    };
    const abbr = document.getElementById('m-abbr');
    if (abbr) abbr.onclick = abbrechenBleibt ? schliessenVersuch : abbrechenSchliessen;
    const x = document.getElementById('m-x');
    if (x) x.onclick = schliessenVersuch;
    if (pflicht) _modalSchliesswegeLoesen(); else _modalSchliesswegeSetzen(host, schliessenVersuch);
    if (zweitAktion && typeof zweitAktion.handler === 'function') {
      const zweit = document.getElementById('m-zweit');
      if (zweit) zweit.onclick = () => _modalAktionMitNetz(zweitAktion.handler, schliessen);
    }
    if (drittAktion && typeof drittAktion.handler === 'function') {
      const dritt = document.getElementById('m-dritt');
      if (dritt) dritt.onclick = () => _modalAktionMitNetz(drittAktion.handler, schliessen);
    }
    // Sicherheitsnetz gegen ein „totes" Modal: ein in onPrimaer geworfener/abgelehnter
    // Fehler darf NICHT still hängenbleiben. Schlägt der Primär-Schritt fehl, wird der
    // Knopf wieder bedienbar gemacht (der jeweilige Dialog zeigt seine eigene Meldung).
    document.getElementById('m-ok').onclick = async () => {
      const ok = document.getElementById('m-ok');
      try {
        await onPrimaer(schliessen);
      } catch (e) {
        // Sicherheitsnetz: ein in onPrimaer geworfener Fehler darf NIE still verschwinden (sonst
        // sieht die Nutzerin einen toten Knopf ohne Konsolen-Spur, wie beim Rückkehrer-Akteur-Bug).
        try { console.error('modal-aktion-fehlgeschlagen', e); } catch (_) {}
        zeigeKernFehler(e, schliessen);
        if (ok) {
          ok.disabled = false;
          if (ok.removeAttribute) ok.removeAttribute('aria-busy');
          if (ok.classList) ok.classList.remove('btn-laeuft');
        }
      }
    };
    // Enter in einem einzeiligen Feld des Dialogs löst die Hauptaktion aus (_enterLoestAus).
    if (box.querySelectorAll) {
      for (const feld of box.querySelectorAll('input')) {
        if (!_ENTER_FELDTYPEN.has(String(feld.type || 'text').toLowerCase())) continue;
        _enterLoestAus(feld, () => { const ok = document.getElementById('m-ok'); if (ok && !ok.disabled) ok.click(); });
      }
    }
    return schliessen;
  },
};

const kernAPI = Object.freeze({
  // — Daten —
  /* KATALOG, NICHT ANZEIGE-INDEX (16.09.2026, Katalog-Schnitt K1) — „Unbekannter Sektor" soll
     heißen: diesen Bereich gibt es nicht. Es hieß bis heute: dieses Produkt zeigt ihn nicht. In
     Pro warf darum jeder Zugriff eines Moduls auf einen ruhenden Bürger-Bereich, obwohl die
     geöffnete Datei seine Werte trug — dieselbe Verwechslung wie bei der Modul-Prüfung (R1).

     WAS EIN SCHREIBVORGANG IN EINEN RUHENDEN BEREICH TUT, IST GEMESSEN (pro-de, Datei-Weg):
     Der Wert landet in `data.sektoren` und übersteht das Sichern — nach erneutem Öffnen ist der
     Bereich da (einer mehr sichtbar als vorher), denn `_ruhendeBereichIds` weckt datengetrieben, was Werte
     trägt. Seit dem 09.11.2026 weckt auch der Schreibweg selbst, in derselben Sitzung: `_nachSchreibenWecken`
     (U2-ADR-160-Nachtrag). */
  liesBereich(sektorId) {
    if (!_sektorImKatalog(sektorId)) throw _kennungsFehler('sektor-unbekannt', '', sektorId);
    return tiefKopie(data.sektoren[sektorId] || {});          // read-only Kopie
  },
  schreibBereich(sektorId, daten) {
    if (!_sektorImKatalog(sektorId)) throw _kennungsFehler('sektor-unbekannt', '', sektorId);
    if (!Modus.darfBearbeiten()) throw _kennungsFehler('modus-nur-lesen', '', Modus.aktuell());
    data.sektoren[sektorId] = tiefKopie(daten);               // Schema-Validierung: Stub (Felddefs noch zu lesen)
    _nachSchreibenWecken(sektorId);
    return true;
  },
  liesMenschen() { return tiefKopie(data.menschen); },


  // — Modus — Module lesen ihn nur —
  aktuellerModus() { return Modus.aktuell(); },

  // — Navigation — Module melden Anlässe an, der Kern routet —
  registriereAnlass(anlassDef) {
    if (!anlassDef || !anlassDef.id) throw _kennungsFehler('anlass-ohne-kennung');
    /* Reiner Text (16.09.2026): Label und jede andere Zeichenkette eines Anlasses landen in Titel und
       Liste der Anlass-Auswahl. Ein Logik-Modul mit HTML darin wird nicht angemeldet, benannt. */
    const _html = _nichtReineTextStellen(anlassDef, '');
    if (_html.length) throw _kennungsFehler('anlass-kein-reiner-text', '', _html.join(','));
    _dynamischeAnlaesse.push(anlassDef);
    return true;
  },
  navigiereZu(ziel) {
    // { step } | { sbl } | { wizard } — Ziele sind Module; der Kern hält nur das Routing.
    if (ziel && ziel.sektor && SEKTOR_BY_ID[ziel.sektor]) { oeffneSektor(ziel.sektor); return true; }
    ui.toast(STRINGS.modulFolgt, 'info');
    return false;
  },

  // — Persistenz — Module lösen Speichern aus, fassen Krypto nie selbst an —
  async speichern(optionen) {
    // D42/D43: EINE Quelle — delegiert an den Persistenz-Dispatcher (context-aware,
    // Anker- wie Sub-Kontext korrekt). Senke nach Modus (U2-ADR-015): gehostet →
    // intern verschlüsselt in IndexedDB (kein Dialog, keine neue Datei); Desktop-
    // Datei-Modus (Erstklass) → unverändert die `.vivodepot`-Datei. Kein paralleler
    // Pfad. Alle Save-Aufrufer (Sichern-Pille, Schließen-Schutz, Moduswechsel,
    // Sub-Anlegen) laufen über speichern() → depotPersistieren().
    return depotPersistieren(optionen);
  },
  exportiere(format, optionen) {
    // Teil 3 — deklarative formatListe('export')-Registry ist der scharfe Andockpunkt.
    const def = exportFormatFuerId(format);
    if (def) return _exportFormatImProdukt(def) ? def.baue(optionen || {}) : null;
    throw _kennungsFehler('export-format-unbekannt', '', format);
  },
  // Die festen Werte eines Ausgabeformats (Teil `ausgabewerte` am Format-Modul, 17.12.2026): ein Schreiber liest Zeichensatz,
  // Ersatz, Grenzen und weitere Werte hier, nie aus dem Kern. null, wenn kein geprüftes Modul die Kennung trägt.
  ausgabeformat(kennung) { return ausgabeformat(kennung); },
  // Spiegelbild zu exportiere: Import-Welle 1. importVorschau liefert den reinen Plan
  // (was würde gesetzt/überschrieben), importiere wendet ihn an (gestempelt, Merge-Disziplin).
  importVorschau(format, text) {
    return importPlan(format, text);
  },
  importiere(format, text, optionen) {
    return importAnwenden(importPlan(format, text), optionen);
  },

  // — UI — gemeinsame Bausteine fürs durchgehaltene Design —
  ui,   // { modal, toast, leerZustand, icon }
});

/* ── Hülle / Rendering (4.7) ────────────────────────────────────────────── */
// Läuft die App bereits als installierte Web-App (Home-Bildschirm, Standalone)? Dann ist der
// „Zum Home-Bildschirm hinzufügen"-Hinweis überflüssig. Defensiv (alte Browser/Test-Stub).
function istStandaloneWebApp() {
  try {
    if (window.navigator && window.navigator.standalone === true) return true;   // iOS Safari
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) { /* ignorieren */ }
  return false;
}
// ── PWA-Installation (Android/Desktop) — aktiver Knopf via beforeinstallprompt ──
// Additiv zum passiven webAppHinweis (iOS/Fallback). Schon installiert (standalone) -> nichts.
// Nur Hülle/Rendering; JWS-Block + Block-Pins unberührt. ADR-031 bleibt (kein .vivodepot-Doppelklick).
var _deferredInstallPrompt = null;   // gehaltenes beforeinstallprompt-Event (Chrome/Edge/Android)
var _appWurdeInstalliert = false;    // appinstalled in dieser Sitzung gesehen -> Knopf/Hinweis unterdrücken
function _installBlockHTML() {
  // Schon installiert -> kein Block; Prompt gehalten -> aktiver Knopf; sonst passiver iOS-Hinweis.
  if (_appWurdeInstalliert || istStandaloneWebApp()) return '';
  if (_deferredInstallPrompt) {
    // KEINE id am Knopf (W-8, Zug 5, 09.08.2026): der Block steht seither an zwei
    // Orten gleichzeitig im DOM (Startseite hinter `.weg` verborgen, aber nicht ausgehängt —
    // `_eingangsschirmDomAufraeumen()` leert nur `#content`; Einstellungen als zweiter, fester
    // Platz). Eine feste id wäre ab dem zweiten Ort ein Duplikat, das `getElementById` nur einmal
    // träfe — die Klasse `webapp-install-knopf` trägt die Verkabelung stattdessen (s.
    // `_installKnopfVerdrahten`).
    return '<div class="webapp-install"><button type="button" class="btn btn-sek webapp-install-knopf">' +
      svgIcon(ICONS.plus, 'iconText') + ' ' + escapeHTML(STRINGS.installKnopf) + '</button></div>';
  }
  return '<p class="webapp-hinweis">' + svgIcon(ICONS.plus, 'iconNote') + ' ' + escapeHTML(STRINGS.webAppHinweis) + '</p>';
}
// P08: Die Startseite zeigt den passiven Hinweis nur an einem Handgerät (`_handgeraet()`, Fähigkeit statt UA-Muster); am
// Schreibtisch gibt es keinen Home-Bildschirm, dort bliebe er ein Rat ohne Handgriff. Der aktive Knopf und die Einstellungen
// bleiben unverändert (dort steht weiter `_installBlockHTML()`). Liest auch `_installBlockAktualisieren` für den Host der Startseite.
function _installBlockStartseiteHTML() {
  var block = _installBlockHTML();
  if (block.indexOf('webapp-hinweis') !== -1 && !_handgeraet()) return '';
  return block;
}
function _installKnopfVerdrahten() {
  // Klassen-Abfrage statt id (s. Kommentar in _installBlockHTML): verdrahtet JEDEN vorhandenen
  // Knopf, nicht nur den ersten, der bei einer id-Abfrage träfe. Idempotent (onclick ersetzt).
  try {
    var knoepfe = document.querySelectorAll('.webapp-install-knopf');
    for (var i = 0; i < knoepfe.length; i++) knoepfe[i].onclick = _installPromptAusloesen;
  } catch (_) {}
}
function _installBlockAktualisieren() {
  // Aktualisiert JEDEN vorhandenen Install-Block-Host (Startseite UND ggf. Einstellungen), nicht
  // nur den ersten per id — dieselbe Begründung wie in _installBlockHTML/_installKnopfVerdrahten.
  // Ist ein Host gerade nicht im DOM (z. B. die Einstellungen sind zu), liefert querySelectorAll
  // ihn einfach nicht mit — kein Sonderfall nötig.
  try {
    var hosts = document.querySelectorAll('.vd-install-block-host');
    for (var i = 0; i < hosts.length; i++) {
      // P08: der Host ohne umschließenden Abschnitt ist die Startseite; dort steht der passive Hinweis nur am Handgerät.
      var abschnitt = hosts[i].closest ? hosts[i].closest('.einst-abschnitt') : null;
      var blockHtml = abschnitt ? _installBlockHTML() : _installBlockStartseiteHTML();
      hosts[i].innerHTML = blockHtml;
      // Steht der Host (Einstellungen) in einem umschließenden Abschnitt mit eigener Überschrift,
      // muss bei leerem Block der GANZE Abschnitt verschwinden — sonst bliebe „Installation" als
      // leere Überschrift stehen, wenn appinstalled WÄHREND die Einstellungen offen sind feuert
      // (der naheliegendste Fall: der Knopf, der appinstalled auslöst, steht selbst dort). Die
      // Startseite hat keinen solchen Wrapper, dort genügt der leere Host (unverändert).
      if (abschnitt) abschnitt.hidden = !blockHtml;
    }
    _installKnopfVerdrahten();
  } catch (_) {}
}
function _installPromptAusloesen() {
  // Klick: gehaltenen Prompt auslösen, danach verbrauchen (das Event ist einmalig).
  var p = _deferredInstallPrompt;
  if (!p) return;
  try {
    if (typeof p.prompt === 'function') p.prompt();
    var fertig = function () { _deferredInstallPrompt = null; _installBlockAktualisieren(); };
    if (p.userChoice && typeof p.userChoice.then === 'function') p.userChoice.then(fertig, fertig);
    else fertig();
  } catch (_) { _deferredInstallPrompt = null; }
}
function _installEreignisseBinden() {
  // Einmal beim Laden: Prompt abfangen + halten; nach Installation Knopf/Hinweis ausblenden.
  try {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    window.addEventListener('beforeinstallprompt', function (e) {
      try { if (e && typeof e.preventDefault === 'function') e.preventDefault(); } catch (_) {}
      _deferredInstallPrompt = e;            // Standard-Browser-Symbol unterdrückt, eigener Knopf führt
      _installBlockAktualisieren();
    });
    window.addEventListener('appinstalled', function () {
      _appWurdeInstalliert = true;
      _deferredInstallPrompt = null;
      _installBlockAktualisieren();
    });
  } catch (_) { /* Installation ist Komfort, nie kritisch */ }
}
/* Befund DOKUMENT-NACH-SPERREN-SICHTBAR (HOCH, 20.12.2026): das Aufräumen kannte #content und den Dialog. Ein offenes Vollbild, eine
   Meldung, die Suche oder die Kopfleiste behielten ihre Angaben, das Vollbild lag lesbar über dem Sperrschirm. Darum räumt eine Regel
   und keine Liste: Vor dem ersten Depot merkt sich der Kern das Gerüst im body (Kinder, Texte, Attribute). Die Sperre stellt es wieder her.
   Was später dazukam, fällt weg, auch eine Fläche, die es heute noch nicht gibt. Die festen Elemente bleiben dieselben, ihre Verdrahtung
   auch; renderTopbar und renderSidebar füllen sie beim nächsten Eintritt. Klassen bleiben stehen, sie tragen Zustand und keine Angaben.
   Probe: tests/e2e/sperre-raeumt-jede-flaeche.spec.js. */
let _startGeruest = null;
function _startGeruestMerken() {
  const wurzel = document.body;
  if (_startGeruest || !wurzel || typeof wurzel.querySelectorAll !== 'function' || !wurzel.childNodes || !wurzel.attributes) return;
  _startGeruest = new Map();
  for (const el of [wurzel, ...wurzel.querySelectorAll('*')]) {
    // Logo und Wortmarke gehören dem Produkt: Ein Partner setzt sie nach dem Start, _depotSpeicherZuruecksetzen nimmt die Marke eines Depots zurück.
    if (el.closest('.logo-mark, .logo-wort')) continue;
    _startGeruest.set(el, {
      attribute: new Map(Array.from(el.attributes, (a) => [a.name, a.value])),
      kinder: Array.from(el.childNodes, (k) => [k, k.nodeType === 1 ? null : k.data]),
    });
  }
}
function _startGeruestHerstellen(nurVollbilder) {
  if (!_startGeruest) return;
  for (const [el, start] of _startGeruest) {
    if (nurVollbilder && el !== document.body) continue;   // Vorschau: nur, was neben der Anwendung liegt; ihre Eingaben bleiben
    try {   // ein Fehler an einem Element lässt die übrigen nicht stehen
      const bleibt = new Set(start.kinder.map((k) => k[0]));
      // Skripte bleiben: Die Seite liest beim Start noch, die Blöcke nach dem Kern (Schriften, QR, PDF) kommen erst danach dazu.
      for (const kind of Array.from(el.childNodes)) if (!bleibt.has(kind) && kind.nodeName !== 'SCRIPT') kind.remove();
      start.kinder.forEach(([kind, text], i) => {
        if (text !== null && kind.data !== text) kind.data = text;
        if (el.childNodes[i] !== kind) el.insertBefore(kind, el.childNodes[i] || null);
      });
      for (const a of Array.from(el.attributes)) if (a.name !== 'class' && !start.attribute.has(a.name)) el.removeAttribute(a.name);
      for (const [name, wert] of start.attribute) if (name !== 'class' && el.getAttribute(name) !== wert) el.setAttribute(name, wert);
      // Eingetipptes steht in der Eigenschaft, nicht im Attribut.
      if ('defaultValue' in el && el.type !== 'file') el.value = el.defaultValue;
      if ('defaultChecked' in el) el.checked = el.defaultChecked;
    } catch (_) {}
  }
  if (nurVollbilder) return;
  // Zwei Warnungen gehören zur Fassung und nicht zum Depot; sie kommen nach dem Räumen wieder.
  try { staleBandAktualisieren().catch(() => {}); } catch (_) {}
  try { _basisAblaufBannerVielleicht(); } catch (_) {}
}
// Weg 1 (Eingangsschirm, 20.07.2026 — Grundsatz: „Wer den Eingangsschirm zeigt,
// räumt vorher auf"): schließt die Lücke, die _depotSpeicherZuruecksetzen() bewusst offenlässt
// (deren eigener Kommentar: „KEIN DOM/Render"). Leert #content und ein offenes Modal, damit
// beim Verlassen keine Klartext-Reste (Namen, Werte, Attribute) im Markup stehenbleiben. Wird
// AUSSCHLIESSLICH von renderWelcome() gerufen — zentral, damit kein künftiger Weg zum
// Eingangsschirm sie vergessen kann.
function _eingangsschirmDomAufraeumen() {
  try { vorleseStoppen(); } catch (_) {}   // auch die Stimme nennt Angaben
  try { _startGeruestHerstellen(); } catch (_) {}   // was hier scheitert, hält weder das Leeren unten noch den Sperrschirm auf
  const content = document.getElementById('content');
  if (content) content.innerHTML = '';
  const modalHost = document.getElementById('modal-rueck');
  if (modalHost && modalHost.classList) modalHost.classList.remove('an');
  const modalBox = document.getElementById('modal-inhalt');
  if (modalBox) modalBox.innerHTML = '';
  _modalHintergrundSetzen(false);
}

/* ── Navigations-Suche (Suchfunktion, 01.08.2026) — Zug 1 + 2 ──────────────────────
   Sucht AUSSCHLIESSLICH in den drei vorhandenen, statischen Katalogen (BAUSTEINE, ANLAESSE +
   _dynamischeAnlaesse, SITUATIONEN) — nie in `data`, kein Zugriff auf bereits eingegebene
   Bürgerdaten. Zug-0-Befund: `waehleAnlass`/`waehleLage` sind bereits die uniformen
   Ziel-Dispatcher ihrer Kataloge; nur für SITUATIONEN fehlte ein Gegenstück, darum
   `_sucheOeffneSituation` unten (spiegelt exakt die Vorschau-Absicherung von `waehleAnlass`/
   `waehleLage`, die `oeffneSituation` selbst nicht mitbringt).

   Gleicher Interaktionsstil wie das Personen-Widget/refMehrfach-Vorschlagsmuster (Pfeiltasten,
   Enter, Escape, mousedown-vor-blur, max. 5 Treffer, getrimmt/case-insensitiv) — aber eine EIGENSTÄNDIGE
   Funktion, kein Griff in `comboVerdrahten()`: dessen Semantik (Referenz setzen oder anlegen,
   `personFindenOderAnlegen`) passt nicht auf „zu einer Zielfunktion springen".

   Jeder Treffer zeigt sichtbar seine Quelle (Baustein/Anlass/Situationsblatt) — ausdrückliche
   Vorgabe: mehrere Kataloge tragen ähnliche oder gleiche Begriffe mit
   UNTERSCHIEDLICHEM Ziel (z. B. „Umzug" als Anlass-Kachel → Wizard `umzwiz`, als Baustein →
   Lage-Blatt). Die Dopplung wird nicht aufgelöst, sondern durch die sichtbare Quelle
   selbsterklärend gemacht — dieselbe Logik, mit der SITUATIONEN/ANLAESSE bereits als
   unproblematisch überlappend eingestuft wurden (Zug 0, Punkt 1). */

// Zug 2 — Alltagsbegriffe je Katalogeintrag, höchstens drei, HANDKURATIERT (keine automatische
// Synonymerkennung, kein Fuzzy-Matching). Schlüssel = Katalog-ID (Baustein-/Anlass-/
// Situations-ID). VORSCHLAG dieser Sitzung, noch NICHT geprüft — bewusst knapp
// gehalten, damit die Prüfung überschaubar bleibt, statt 44 Einträge auf einmal vorzulegen.
// Die Alltagswörter stehen im Textsatz (suche:alltag.<id>, DE und EN, kommagetrennt), seit 18.10.2026 auch je Bereich
// und für den Abschnitt Haustiere (Kennung <bereich>#<abschnitt>) — Sprache gehört nicht ins Gerüst. Welche Katalogeinträge
// Wörter tragen, entscheidet das Sprachmodul des Produkts (_sprachBasis), nicht eine Liste im Kern.
const _SUCHE_ALLTAG = 'suche:alltag.';
function _sucheAlltag(id) {
  const t = id ? textLesen(_SUCHE_ALLTAG + id) : null;
  const w = typeof t === 'string' ? t.split(',').map((x) => x.trim()).filter(Boolean) : [];
  return w.length ? w : null;
}

const SUCHE_QUELLE_LABEL = Object.freeze({
  anlass: () => STRINGS.sucheQuelleAnlass,
  baustein: () => STRINGS.sucheQuelleBaustein,
  situation: () => STRINGS.sucheQuelleSituation,
  angehoerigenBlatt: () => STRINGS.sucheQuelleAngehoerigenBlatt,
  vorlage: () => STRINGS.sucheQuelleVorlage,
  bereich: () => STRINGS.sucheQuelleBereich,
  abschnitt: () => STRINGS.sucheQuelleAbschnitt,
  dokument: () => STRINGS.sucheGruppeDokumente,
  befehl: () => STRINGS.sucheQuelleBefehl,
});
// Die Quelle eines Treffers, wie die Liste sie zeigt. Eine eingelesene Angabe nennt ihre Quelle und ihren Bereich
// („Quelle: Praxis Beispielweg · Gesundheit“); eine selbst eingetragene nur den Bereich, sie wird nicht gekennzeichnet (17.11.2026).
function _sucheQuelleText(e) {
  if (e && e.quelle === 'angabe') return [e.herkunftZeile, e.bereich].filter(Boolean).join(' · ');
  if (e && e.quelle === 'feld') return e.bereich || '';
  const f = e && _eigenerWert(SUCHE_QUELLE_LABEL, e.quelle);
  return typeof f === 'function' ? String(f() || '') : '';
}
