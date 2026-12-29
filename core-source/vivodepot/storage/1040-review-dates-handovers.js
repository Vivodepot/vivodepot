function prueftermineUebergaben(jetzt) {
  const liste = [];
  try {
    const reg = (data && Array.isArray(data.verwalteteDepots)) ? data.verwalteteDepots : [];
    const menschen = (data && Array.isArray(data.menschen)) ? data.menschen : [];
    for (const e of reg) {
      if (!e || e.verwaltungsTyp !== 'verwaltet' || !verwaltungAktiv(e) || !e.vertreteneRegisterId) continue;
      const p = menschen.find((m) => m && m.id === e.vertreteneRegisterId);
      const faellig = p ? _volljaehrigAm(entryValue(p, 'born')) : null;
      if (!faellig) continue;
      const st = dokumentAmpel({ ablaufDatum: faellig }, jetzt);
      if (!st) continue;
      const name = e.inhaberin || e.bezeichnung || '';
      liste.push({
        id: 'uebergabe-' + e.depotUUID, name: STRINGS.uebergabeTerminName.replaceAll('{name}', name),
        hinweis: STRINGS.uebergabeTerminHinweis.replaceAll('{name}', name), istPrivat: personWithheld(p),
        sektorId: '', istUebergabe: true, ereignisAnlaesse: [],
        stufe: st.stufe, text: st.text, faelligAm: faellig, ablaufDatum: faellig, tageBis: st.tageBis, aktualisiertAm: null,
      });
    }
  } catch (e) { /* defensiv — eine Übergabe-Zeile darf das Prüfblatt nie brechen */ }
  liste.sort(_prueftermineSortierung);
  return liste;
}

/* Alle Quellen in EINER Liste, in EINER Ordnung — das, was das Prüfblatt zeigt. */
function prueftermineAlle(jetzt) {
  return prueftermineDokumente(jetzt)
    .concat(prueftermineFelder(jetzt))
    .concat(prueftermineFristen(jetzt))
    .concat(prueftermineZeilen(jetzt))
    .concat(prueftermineUebergaben(jetzt))
    .concat(prueftermineWidersprueche(jetzt))
    .concat(prueftermineVorsorgeAnweisungen(jetzt))
    .concat(prueftermineKindDateien(jetzt))
    .sort(_prueftermineSortierung);
}
/* Der Haken am Feld. Er schreibt an DIESELBE Stelle, an der die Gültigkeit steht — nicht in
   eine zweite Tabelle daneben; zwei Tabellen über dieselbe Sache laufen auseinander.
   ER VERLÄNGERT NICHTS: `von`/`bis` bleiben unangetastet, das „gültig bis" ist eine Tatsache
   über das Dokument und gehört der Bürgerin, nicht dem Haken.
   KEINE MIGRATIONSSTUFE: der Slot existiert seit Schema 64, hier kommt nur ein Schlüssel an
   einem vorhandenen Objekt hinzu — additiv an additivem. */
function feldAlsGeprueft(sektorId, feldId, jetzt) {
  try {
    if (!data || !data.feldGueltigkeit) return null;
    const proBereich = data.feldGueltigkeit[sektorId];
    const e = proBereich && proBereich[feldId];
    if (!e || typeof e !== 'object') return null;
    const g = feldGueltigkeitLesen(sektorId, feldId);
    if (!g) return null;
    e.geprueftAm = heuteLokal(jetzt instanceof Date ? jetzt : new Date());
    e.geprueftFuer = g.bis || '';
    markiereUngespeichert(1);
    return { geprueftAm: e.geprueftAm, geprueftFuer: e.geprueftFuer };
  } catch (err) { return null; }
}

/* ── Gruppe 2 „ohne Prüftermin" (U2-ADR-014, Stufe 3b) ───────────────────────
   Sammelt alle Dokument-Datensätze OHNE gueltigAb (das Gegenstück zu
   prueftermineDokumente) — die der Nutzer angelegt hat, aber noch nicht datiert.
   AUSGESCHLOSSEN bleibt quelle:'erkannt-abgelehnt' (dünne Ablehnungen, in KEINER
   Gruppe sichtbar). KEINE Ampel, KEINE Farbe, KEINE Sortier-Dringlichkeit — nur
   alphabetisch, damit der Nutzer ALLE seine Dokumente sieht und eingeladen wird,
   das fehlende Datum zu ergänzen (Sprung wie Gruppe 1 über data-dokument-id).
   Rein, testbar, defensiv — KEINE UI, KEINE Krypto. */
function prueftermineDokumenteOhneTermin() {
  const reg = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
  const liste = [];
  for (const doc of reg) {
    if (!doc || typeof doc !== 'object') continue;
    if (doc.gueltigAb) continue;                        // datierte → Gruppe 1
    if (doc.quelle === 'erkannt-abgelehnt') continue;   // dünne Ablehnungen nie sichtbar
    const sek = SEKTOR_BY_ID[doc.sektorId];
    const kat = standardDokumenteFuer(doc.sektorId).find((k) => k && k.typ === doc.typ);   // B03: wie in Gruppe 1
    const name = _pruefterminDokumentName(doc, kat) || (sek && sek.label) || STRINGS.prueftermineNamenlos;
    liste.push({ id: doc.id, name: name, sektorId: doc.sektorId || '', ereignisAnlaesse: _ereignisAnlaesseFuerZeile(doc) });
  }
  liste.sort((a, b) => compareTexts(a.name, b.name));
  return liste;
}

/* ── Standard-Dokument-Listen: reine Registry-Leser (U2-ADR-014, Stufe 2/Einheit 2) ──
   Lesen die eingefrorene SEKTOREN-Registry (s.standardDokumente), OHNE etwas ins Depot
   zu schreiben. Das tatsächliche Anlegen einer Instanz in data.dokumente[] kommt mit dem
   Eingabe-Panel (Einheit 3). Form je Katalog-Eintrag:
     { typ, name, empfRhythmusMonate, hinweis?, felder?: [{sektorId, feldId}] }.
   empfRhythmusMonate ist ein empfohlener Default (null = kein fester Rhythmus). */

// Standard-Dokumente eines Bereichs (Katalog, leeres Array bei unbekanntem Bereich / ohne Liste).
function standardDokumenteFuer(sektorId) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  const s = _sektorAusKatalog(sektorId);
  if (!s || !Array.isArray(s.standardDokumente)) return [];
  return s.standardDokumente;
}

// Alle Standard-Dokumente über alle Bereiche, je mit Heimat-sektorId angereichert (rein lesend).
function alleStandardDokumente() {
  const out = [];
  for (const s of bereicheAlle()) {
    if (!Array.isArray(s.standardDokumente)) continue;
    for (const sd of s.standardDokumente) out.push(Object.assign({ sektorId: s.id }, sd));
  }
  return out;
}

/* ── Migration: data.erinnerungen → data.dokumente[] ────────────────────────
   Idempotent, additiv, verlustfrei. Läuft direkt nach `data = obj` in depotLaden.
   KOPIERT bestehende Erinnerungs-Einträge in Dokument-Datensätze; data.erinnerungen
   bleibt UNVERÄNDERT erhalten (Produktentscheidung Nr. 5, ADR-014 Konsequenz 5 — die
   Ablösung der Alt-Struktur ist eine spätere, eigene Aufräum-Einheit / Folge-Schuld).
   Idempotenz: jeder migrierte Datensatz trägt quelle:'migration' + migriertAus:<zielId>;
   ein zielId, für den bereits ein solcher Datensatz existiert, wird übersprungen →
   mehrfaches Laden erzeugt KEINE Dubletten. Arbeitet auf dem bereits entschlüsselten
   Objekt — VdCrypto unberührt. */
// U2-ADR-036 (E): verlustfreie, idempotente Migration der Kind-Verhältnisse. Reine Funktion auf einem
// Depot-Objekt (kein globaler `data`-Zugriff → headless testbar). (1) Alter Freitext in sorgerecht_kind
// (kein Enum-Wert) zieht verlustfrei nach sorgerecht_kind_zusatz. (2) Der frühere globale Enum-Wert
// schutzbefohlene_vertretung seedet jedes MINDERJÄHRIGE Kind als Default (nur wo noch leer). (3) Das
// globale Feld entfällt danach. Idempotent: nach dem ersten Lauf ist nichts mehr zu tun.
function _kindVerhaeltnisseMigrieren(d, heute) {
  const k = _eigenerWert(_ALTBESTAND_STUFEN, 'kinder');
  if (!k || !d || typeof d !== 'object') return d;
  const sd = d.sektoren && d.sektoren[k.sektorId];
  if (!sd || typeof sd !== 'object') return d;
  const liste = Array.isArray(sd[k.liste]) ? sd[k.liste] : [];
  const global = (typeof sd[k.global] === 'string') ? sd[k.global] : '';
  const menschen = Array.isArray(d.menschen) ? d.menschen : [];
  for (const zeile of liste) {
    if (!zeile || typeof zeile !== 'object') continue;
    const sk = zeile[k.vertretung];
    // (1) Alter Freitext (kein gültiger Enum-Wert) → verlustfrei in den Zusatz, dann leeren.
    if (typeof sk === 'string' && sk !== '' && k.schluessel.indexOf(sk) === -1) {
      const before = typeof zeile[k.zusatz] === 'string' ? zeile[k.zusatz] : _upgradeText(d, zeile[k.zusatz]);
      zeile[k.zusatz] = listedGroupsAsData((before !== '' ? [before] : []).concat(sk));   // stored: the same sign in every language
      delete zeile[k.vertretung];
    }
    // (2) Leeres Enum minderjähriger Kinder aus dem globalen Wert seeden (Default-Vorbelegung).
    if (global && (zeile[k.vertretung] == null || zeile[k.vertretung] === '')) {
      const ref = zeile.person && zeile.person.ref;
      const person = ref ? menschen.find(m => m && m.id === ref) : null;
      if (minderjaehrigkeit(person, heute).minderjaehrig === true) zeile[k.vertretung] = global;
    }
  }
  // (3) Globales Feld entfällt (entdoppelt) — nach dem Seeding, idempotent.
  // No row says it, for instance because no birthday is known: then it stands in the note instead of disappearing.
  if (!liste.some((zeile) => zeile && zeile[k.vertretung] === sd[k.global])) _upgradeKeep(d, feldAusgabeBeschriftung(_listenUnterfeldDef(k.sektorId, k.liste, k.vertretung)) || k.global, sd[k.global]);
  if (k.global in sd) delete sd[k.global];
  return d;
}

/* ALTBESTAND DER MAPPE (21.10.2026, Befund GESUNDHEIT-ALTBESTAND-OHNE-SENSIBEL): ein autoritativ eingelesenes
   Gesundheitsdokument trägt seit fd3b40dc2 ab dem Import sensibel:true (DSGVO Art. 9, Entscheidung 29.09.2026; zuerst
   ausgeliefert mit v843). Ein Depot aus einer früheren Fassung trägt am selben Dokument sensibel:false. Filtert ein
   Ausgabeweg nach der Markierung, ginge genau dieses Dokument hinaus. Darum gilt sie hier für den Altbestand nach.
   Gehoben wird nur, was autoritativ als Gesundheitsdokument eingelesen wurde, erkannt an seiner geprüften IG unter den
   Typen der Module (seit dem ersten autoritativen Import am Eintrag und seither unverändert, Labor, Entlassbrief, IPS);
   autoritative Bildungsnachweise tragen eine andere. Der Import zeigt kein Kästchen, und für einen
   Mappe-Eintrag gibt es nach dem Anlegen keinen Weg, die Markierung zu ändern. Ein false an einem solchen Eintrag ist
   also nie eine Wahl der Person. Ein selbst abgelegtes Dokument behält, was die Person gewählt hat.
   Ohne eigene Schemastufe: ein älterer Kern liest die Markierung an der Mappe für keinen Ausgabeweg, und der Schritt ist
   idempotent, er wirkt bei jedem Öffnen und Betreten (auch eines Sub-Depots) gleich.
   Kennt der Kern gar keinen Typ (ein Bau ohne das Modul der Originale), gilt die strengere Seite: jedes Original mit einer Kennung, das kein
   Bildungsnachweis ist, wird sensibel (23.12.2026). Nennt kein Modul den Schlüssel der Kennung, wird jedes Original sensibel.
   Probe: tests/mappe-gesundheit-sensibel-migration.test.js. */
function _mappeGesundheitSensibelMigrieren(d) {
  if (!d || !Array.isArray(d.mappe)) return d;
  const known = _originalStore() !== '' && originalTypes().length > 0;   // the types count as known only together with the statement of their module
  const health = (kind) => (known ? originalTypeOf(kind) !== null : heldOriginalOf(kind) === null);
  for (const m of d.mappe) {
    if (m && m.autoritativ === true && (_originalLocked(m) || health(originalKind(m)))) m.sensibel = true;
  }
  return d;
}
/* Zwei Unterfelder, unter denen die Übernahme aus der Vorgänger-App bis 22.12.2026 mit der alten Kennung schrieb (Befund
   IMPORT-ALTBESTAND-VERLUST): der Text war gespeichert und nirgends sichtbar. Beim Öffnen zieht er auf das Unterfeld, das KENNUNG_MAPPING
   nennt (welche es sind, sagt `subfieldsKeptUnderFormerKey` im Modul `bereich-ablauf`): ein leeres Ziel wird gesetzt, ein gleiches bleibt, an ein anderes wird angehängt. Die alte Kennung fällt erst, wenn der Text am
   Ziel steht. Markierungen und Stempel an der alten Adresse ziehen mit, ein Schutz wird dabei nie schwächer. Ohne eigene Schemastufe:
   idempotent, und ein älterer Kern kennt die Ziel-Unterfelder. Probe: eine nicht öffentliche. */
function _b16UnterfelderHeben(d) {
  if (!d || !d.sektoren || typeof d.sektoren !== 'object') return d;
  for (const m of KENNUNG_MAPPING) {
    if (!m || !m.istUnterfeld || !(_BEREICH_ABLAUF.subfieldsKeptUnderFormerKey || []).includes(m.kennungAlt)) continue;
    const alt = m.kennungAlt.split('/')[1], [adresse, neu] = m.kennungNeu.split('/'), [sektorId, listeId] = adresse.split('.');
    const zeilen = (d.sektoren[sektorId] || {})[listeId];
    for (const z of (Array.isArray(zeilen) ? zeilen : [])) {
      if (!z || typeof z !== 'object' || typeof z[alt] !== 'string') continue;
      const da = z[neu];
      if (da != null && typeof da !== 'string') continue;   // ein Verweis am Ziel: nichts anfassen
      if (!da || !da.trim()) z[neu] = z[alt];
      else if (z[alt].trim() && !da.split(' · ').concat(da).some((t) => t.trim() === z[alt].trim())) z[neu] = da + ' · ' + z[alt];
      delete z[alt];
    }
    for (const abl of NEBENABLAGEN_BEREICH_FELD) {
      const a = d[abl] && typeof d[abl] === 'object' ? d[abl][sektorId] : null;
      if (!a || typeof a !== 'object') continue;
      for (const k of Object.keys(a)) {
        if (k.indexOf('liste:' + listeId + ':') !== 0 || !k.endsWith(':' + alt)) continue;
        const kNeu = k.slice(0, -alt.length) + neu;
        if (!Object.prototype.hasOwnProperty.call(a, kNeu)) a[kNeu] = a[k];
        else if (abl === 'sensibelFelder' && a[k] === true) a[kNeu] = true;
        else if (Array.isArray(a[kNeu]) && Array.isArray(a[k])) a[kNeu] = a[k].concat(a[kNeu]);
        delete a[k];
      }
    }
  }
  return d;
}
/* ── Schnitt Glied 3 (22.08.2026, A448, U2-ADR-161): Korb 1 wird mehrwertig ──────────────
   Additiv, idempotent, verlustfrei — läuft bei JEDEM Öffnen, KEINE eigene schemaVersion-Stufe
   (der Schema-Bump für den ganzen Schnitt kommt laut Laufzettel einmal, am Ende, für alle sechs
   Glieder). Reine Funktion auf einem Depot-Objekt (kein globaler `data`-Zugriff → headless
   testbar), wie `_kindVerhaeltnisseMigrieren` daneben.

   Jede der neun Gruppen ersetzt ein bis fünf alte Flachfelder durch EIN Listenfeld. Ein
   Bestandswert wird EIN Eintrag mit `system: ''` (kein Land bekannt — das ist ehrlich, nicht
   geraten). Die Zusicherung aus der Entscheidung vom 21.08.: „Ein Feld ohne Länderangabe
   verhält sich wie heute" — kein Bestandswert geht verloren, nichts mahnt zusätzlich.

   IDEMPOTENT: existiert das neue Listenfeld bereits (auch als leeres Array), ist nichts zu tun —
   das deckt sowohl „schon migriert" als auch „nativ mit der neuen Struktur angelegt" ab. */
/* Die Gruppen stehen im Inhalts-Modul `korb1-gruppen`: `alt` = Ziel-Unterfeld → vormals flaches Feld (läuft nach Stufe 81, also gegen
   englische Bereiche), `gueltigUnterfeld` = das Datum, an dem der Prüftermin hängt. */
const _KORB1_GRUPPEN = inhaltAusModul('korb1-gruppen', 'liste');
function _korb1MehrwertigMigrieren(d) {
  if (!d || typeof d !== 'object' || !d.sektoren || typeof d.sektoren !== 'object') return d;
  for (const g of _KORB1_GRUPPEN) {
    const sd = d.sektoren[g.sektor];
    if (!sd || typeof sd !== 'object') continue;
    if (g.neu in sd) continue;                    // schon migriert ODER nativ mit neuer Struktur angelegt
    const eintrag = { system: '' };
    let hatWert = false;
    for (const [unterfeld, altId] of Object.entries(g.alt)) {
      const roh = sd[altId];
      if (roh !== undefined && roh !== null && roh !== '') { eintrag[unterfeld] = roh; hatWert = true; }
      if (altId in sd) delete sd[altId];
    }
    if (hatWert) sd[g.neu] = [eintrag];
  }
  return d;
}

/* ── Bereichsdaten überleben ihren Bereich — Umzug, keine Löschung (U2-ADR-050) ──────────
   Läuft bei JEDEM Öffnen, nicht nur in der Migrationsstufe 63→64. Der Grund steht dort
   ausführlich: der Fall entsteht später, wenn ein Bereichsmodul wegfällt, nicht heute.

   ZWEI RICHTUNGEN, und die zweite ist die, die aus „Rettung" eine Zusicherung macht:
   HINAUS — ein Bereich, den die laufende Liste nicht kennt, wandert samt Inhalt nach
   `data.bereicheVerwaist[<id>]`. Sein Platz in `data.sektoren` wird geräumt, damit kein
   Export, kein Mapping und kein Zähler ihn für einen gültigen Bereich hält.
   ZURÜCK — ist der Bereich wieder bekannt, wandert der Inhalt zurück. **Vorhandene Werte
   gewinnen**: in der Zwischenzeit kann die Bürgerin dort etwas eingetragen haben, und ein
   zurückkehrendes Modul darf das nicht überschreiben. Nur Schlüssel, die dort nicht (mehr)
   belegt sind, werden gefüllt; der Rest bleibt im Rettungsslot liegen statt verworfen zu
   werden — auch das ist Umzug und nicht Löschung.

   LEERE BEREICHE WANDERN NICHT. Ein unbekannter Bereich ohne einen einzigen Wert erzeugt
   keinen Rettungseintrag: ein Rettungsslot voller leerer Hüllen sähe nach geretteten Daten
   aus und wäre keiner.

   Rein, defensiv, ohne UI und ohne Krypto — wirft nie. */
/* PRO-IDENTITÄT GEHT IN IDENTITY AUF (Entscheidung 17.09.2026, Variante a).
   Pro ersetzte bis v720 den eingebauten Bereich `identity` durch `pro-identitaet` mit Telefon,
   E-Mail und Notiz. Seitdem steht in Pro der eingebaute Bereich, mit Name, Anschrift und
   Geburtsdatum wie in Privat, und `pro-identitaet` gibt es nicht mehr. Ein bestehendes Pro-Depot
   übernimmt seine Werte beim Öffnen:
     tpl_telefon → identity.telephone · tpl_e_mail → identity.email · notiz → identity.furtherDetails
   NICHTS WIRD VERWORFEN: ein Wert geht nur in ein leeres Zielfeld; steht dort derselbe Wert, ist
   er schon übernommen. Steht dort ein anderer, bleibt der Pro-Wert, wo er ist — die Rettung
   darunter parkt ihn dann in `bereicheVerwaist`, sichtbar und wiederherstellbar. Gelesen wird aus
   `sektoren` und, falls ein früheres Öffnen ihn schon geparkt hat, aus `bereicheVerwaist`.
   Die Mitschrift der Datei wird angeglichen: ihr viertes Fach nennt `pro-identitaet` nicht mehr und
   ersetzt `identity` nicht mehr. Wiederholbar: ein zweites Öffnen findet nichts mehr. */
// Inhalts-Modul: `von` (früherer Bereich), `nach` (heutiger Bereich), `felder` (alte → neue Kennung).
const _PRO_IDENTITAET_FRUEHER = inhaltAusModul('pro-identitaet-frueher', 'objekt');
/* VORLAGEN-FELDER GEHEN IN DIE FELDER IHRES BEREICHS AUF (Entscheidung 17.09.2026, P1).
   Bis v720 backte Pro zusätzlich zu seinem Bereichsersatz eine Vorlage, deren Felder dieselben sind
   wie die des Bereichs. In pro-de fielen sie zusammen (gleiche Kennungen, der Bereich verdeckt sie);
   die EN-Vorlage leitete ihre Kennungen aber aus den englischen Feldnamen ab (eine englische
   statt der deutschen Feld-Kennung). Eine pro-en-Datei zeigt darum jede Sektion zweimal, und was dort
   eingetragen wurde, steht unter anderen Kennungen als in pro-de.
   ÜBER EINE EINGEFRORENE TABELLE, NICHT ÜBER DIE POSITION (Code-Review 17.09.2026, B1): Die Paarung
   über die Position vertauschte still zwei gleichartige Felder, sobald ihre Reihenfolge in der Datei
   eine andere war. Die Tabelle entsteht einmal aus den ausgelieferten Vorlagen, mit deren Prüfsumme
   (`tools/pro-vorlage-en-kennungen-erzeugen.js`), und reist in der eingebackenen Region
   `AB_WERK_BEREICHE_BEKANNT` mit — nie aus der Datei. Je nicht verdeckter Definition eines
   angedockten Bereichs:
   - Kennung nicht in der Tabelle: nichts wird geraten, die Definition bleibt stehen, Befund
     `unbekannte-kennung`.
   - Ziel fehlt im Bereich oder der Typ weicht ab: bleibt stehen, Befund `ziel-fehlt` bzw. `typ`.
   - Liste: jedes Unterfeld der Zeilen braucht seine Zuordnung und denselben Typ, sonst bleibt das
     Feld stehen, Befund `unterfelder`.
   Ein Wert geht nur in ein leeres Zielfeld; derselbe Wert gilt als übernommen; ein anderer bleibt,
   wo er ist. Eine Definition, deren Wert übernommen oder leer ist, zieht nach
   `feldDefinitionenUebernommen` — nichts wird gelöscht. NICHT nach `feldDefinitionenVerwaist`: die
   Rettung holt von dort jede Definition zurück, deren Bereich bekannt ist. Wiederholbar.
   ZIEL IN EINEM ANDEREN BEREICH (Schema 95, 01.11.2026): Steht das Ziel der Tabelle im alten Bereich nicht mehr, weil Pro das Feld in
   einen anderen Bereich gezogen hat, löst `FELD_UMZUEGE` es auf (Kennung `<alter Bereich>.<Ziel>`). Das Ziel ist dann Bereich und Feld
   nach dem Umzug, auch der Identitätsbereich; Typ und Unterfelder werden gegen dieses Zielfeld geprüft, der Wert geht in
   `sektoren[<Zielbereich>]` nach derselben Regel (nur in ein leeres Feld, gleicher Wert gilt als übernommen, anderer bleibt), und
   `uebernommenIn` trägt `<Bereich>.<Feld>`. Ohne Eintrag in `FELD_UMZUEGE` bleibt es bei `ziel-fehlt`. */
const VORLAGEN_UEBERNAHME_BEFUND = [];
function _vorlagenKennungenTabelle() {
  try {
    const q = (typeof AB_WERK_BEREICHE_BEKANNT !== 'undefined') ? AB_WERK_BEREICHE_BEKANNT : null;
    const z = q && q.vorlagenKennungen && q.vorlagenKennungen.zuordnung;
    return (z && typeof z === 'object' && !Array.isArray(z)) ? z : null;
  } catch (_) { return null; }
}
function _vorlagenFelderInBereichUebernehmen(ziel) {
  VORLAGEN_UEBERNAHME_BEFUND.length = 0;
  if (!ziel || typeof ziel !== 'object' || !Array.isArray(ziel.feldDefinitionen) || !ziel.feldDefinitionen.length) return ziel;
  const leer = (w) => w == null || w === '' || (Array.isArray(w) && !w.length);
  const tabelle = _vorlagenKennungenTabelle() || {};
  if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
  const bereiche = (typeof _bereicheImKatalog === 'function' ? _bereicheImKatalog() : bereicheAlle())
    .filter((b) => b && BEREICH_IDS_EINGEBAUT.indexOf(b.id) < 0);
  for (const b of bereiche) {
    const felder = (b.sektionen || []).flatMap((sek) => sek.felder || []).filter((f) => f && typeof f.id === 'string' && f.id.startsWith('tpl_'));
    if (!felder.length) continue;
    const felderNachId = new Map(felder.map((f) => [f.id, f]));
    const defs = ziel.feldDefinitionen.filter((d) => d && d.sektorId === b.id && typeof d.feldId === 'string' && !felderNachId.has(d.feldId));
    if (!defs.length) continue;
    const bereichTabelle = (tabelle[b.id] && typeof tabelle[b.id] === 'object') ? tabelle[b.id] : {};
    const daten = (ziel.sektoren[b.id] && typeof ziel.sektoren[b.id] === 'object') ? ziel.sektoren[b.id] : (ziel.sektoren[b.id] = {});
    const umziehen = [];
    for (const d of defs) {
      const eintrag = Object.prototype.hasOwnProperty.call(bereichTabelle, d.feldId) ? bereichTabelle[d.feldId] : null;
      if (!eintrag || typeof eintrag.nach !== 'string') { VORLAGEN_UEBERNAHME_BEFUND.push({ sektorId: b.id, grund: 'unbekannte-kennung', feldId: d.feldId }); continue; }
      let nach = felderNachId.get(eintrag.nach);
      let zielDaten = daten; let zielKennung = null;
      if (!nach) {
        const umzug = FELD_UMZUEGE.find((u) => u.von === b.id + '.' + eintrag.nach);
        const nachTeile = umzug ? umzug.nach.split('.') : null;
        const zielBereich = nachTeile ? (typeof _bereicheImKatalog === 'function' ? _bereicheImKatalog() : bereicheAlle()).find((x) => x && x.id === nachTeile[0]) : null;
        const zielFeld = zielBereich ? (zielBereich.sektionen || []).flatMap((sek) => sek.felder || []).find((f) => f && f.id === nachTeile[1]) : null;
        if (zielFeld) {
          nach = zielFeld; zielKennung = umzug.nach;
          zielDaten = (ziel.sektoren[nachTeile[0]] && typeof ziel.sektoren[nachTeile[0]] === 'object') ? ziel.sektoren[nachTeile[0]] : (ziel.sektoren[nachTeile[0]] = {});
        }
      }
      if (!nach) { VORLAGEN_UEBERNAHME_BEFUND.push({ sektorId: b.id, grund: 'ziel-fehlt', feldId: d.feldId, nach: eintrag.nach }); continue; }
      if (d.typ !== nach.typ) { VORLAGEN_UEBERNAHME_BEFUND.push({ sektorId: b.id, grund: 'typ', feldId: d.feldId, nach: nach.id }); continue; }
      let wert = daten[d.feldId];
      if (d.typ === 'liste') {
        const zuUF = (eintrag.unterFelder && typeof eintrag.unterFelder === 'object') ? eintrag.unterFelder : {};
        const vonUF = Array.isArray(d.unterFelder) ? d.unterFelder : [];
        const nachUF = new Map((Array.isArray(nach.unterFelder) ? nach.unterFelder : []).map((u) => [u && u.id, u]));
        const passt = vonUF.every((u) => {
          const z = u && zuUF[u.id];
          const zielUF = z && nachUF.get(z.nach);
          return !!(zielUF && zielUF.typ === u.typ);
        });
        if (!passt) { VORLAGEN_UEBERNAHME_BEFUND.push({ sektorId: b.id, grund: 'unterfelder', feldId: d.feldId, nach: nach.id }); continue; }
        if (Array.isArray(wert)) {
          const bekannt = new Set(vonUF.map((u) => u.id));
          wert = wert.map((zeile) => {
            if (!zeile || typeof zeile !== 'object') return zeile;
            const neu = {};
            for (const [k, v] of Object.entries(zeile)) neu[bekannt.has(k) ? zuUF[k].nach : k] = v;
            return neu;
          });
        }
      }
      if (leer(wert)) { delete daten[d.feldId]; umziehen.push([d, zielKennung || nach.id]); continue; }
      if (leer(zielDaten[nach.id])) { zielDaten[nach.id] = wert; delete daten[d.feldId]; umziehen.push([d, zielKennung || nach.id]); continue; }
      if (JSON.stringify(zielDaten[nach.id]) === JSON.stringify(wert)) { delete daten[d.feldId]; umziehen.push([d, zielKennung || nach.id]); }
    }
    if (umziehen.length) {
      const weg = new Set(umziehen.map(([d]) => d));
      ziel.feldDefinitionen = ziel.feldDefinitionen.filter((d) => !weg.has(d));
      if (!Array.isArray(ziel.feldDefinitionenUebernommen)) ziel.feldDefinitionenUebernommen = [];
      for (const [d, nachId] of umziehen) ziel.feldDefinitionenUebernommen.push(Object.assign({}, d, { uebernommenIn: nachId }));
    }
  }
  return ziel;
}
function _proIdentitaetUebernehmen(ziel) {
  try {
    if (!ziel || typeof ziel !== 'object') return ziel;
    const { von: bereichAlt, nach: bereichNeu, felder } = _PRO_IDENTITAET_FRUEHER;
    if (!bereichAlt) return ziel;                    // ohne das Modul zieht nichts um; die Rettung danach behält die Werte
    const leer = (w) => w == null || w === '' || (Array.isArray(w) && !w.length);
    if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
    const quellen = [['sektoren', ziel.sektoren], ['bereicheVerwaist', ziel.bereicheVerwaist]];
    for (const [name, ablage] of quellen) {
      const quelle = ablage && typeof ablage === 'object' ? ablage[bereichAlt] : null;
      if (!quelle || typeof quelle !== 'object') continue;
      const identity = (ziel.sektoren[bereichNeu] && typeof ziel.sektoren[bereichNeu] === 'object') ? ziel.sektoren[bereichNeu] : (ziel.sektoren[bereichNeu] = {});
      for (const [von, nach] of Object.entries(felder)) {
        if (!Object.prototype.hasOwnProperty.call(quelle, von)) continue;
        const wert = quelle[von];
        if (leer(wert)) { delete quelle[von]; continue; }
        if (leer(identity[nach])) { identity[nach] = wert; delete quelle[von]; continue; }
        if (identity[nach] === wert) delete quelle[von];
      }
      if (!Object.keys(quelle).length) {
        delete ablage[bereichAlt];
        if (name === 'bereicheVerwaist' && ziel.bereicheVerwaistIdentitaet) delete ziel.bereicheVerwaistIdentitaet[bereichAlt];
        if (ziel.bereichsIdentitaeten) delete ziel.bereichsIdentitaeten[bereichAlt];
      }
    }
    const fach = ziel.abWerkMitschrift && ziel.abWerkMitschrift.bereichsErsatz;
    if (fach && typeof fach === 'object' && fach.neu && typeof fach.neu === 'object'
        && Object.prototype.hasOwnProperty.call(fach.neu, bereichAlt)) {
      const nochWerte = ['sektoren', 'bereicheVerwaist'].some((n) => ziel[n] && ziel[n][bereichAlt]);
      if (!nochWerte) delete fach.neu[bereichAlt];
      if (Array.isArray(fach.ersetzt)) fach.ersetzt = fach.ersetzt.filter((id) => id !== bereichNeu);
    }
  } catch (_) { /* eine Übernahme darf das Öffnen nie brechen */ }
  return ziel;
}
function _bereicheVerwaisteRetten(ziel, keep) {
  try {
    if (!ziel || typeof ziel !== 'object') return ziel;
    const index = (typeof SEKTOR_BY_ID === 'object' && SEKTOR_BY_ID) ? SEKTOR_BY_ID : null;
    if (!index) return ziel;                         // Bereichsliste nicht lesbar → nichts anfassen
    /* A389: „bekannt" ist NICHT nur die Laufzeit-Registry. Ein Depot trägt seine angedockten
       Bereiche selbst (`data.bereichsModule[]`), und `depotNormalisieren` läuft auch dort, wo
       noch nichts angemeldet wurde — beim Import, in Proben, in Werkzeugen. Wer hier allein
       der Registry glaubte, räumte die Werte eines mitgereisten Bereichs in den Rettungsslot
       und meldete das als Rettung. Darum wird die Liste des DEPOTS mitgelesen. */
    const bekannt = Object.create(null);
    for (const k of Object.keys(index)) bekannt[k] = true;
    /* Umbauplan „Englisch vor v1", Plan-Commit 3: die Registry (SEKTOR_BY_ID/bereicheAlle) trägt
       bis zum Bereichs-Umbau (Plan-Commit G) weiter die ALTEN deutschen Bereichs-Ids. Ab Schema 81
       heißen die Sektoren-Schlüssel im Depot aber schon englisch (KENNUNG_MAPPING.bereichNeu) —
       ohne diese Zeile hielte diese Stufe jeden umbenannten Bereich für einen fremden/verwaisten
       und räumte ihn beim NÄCHSTEN Normalisieren komplett in bereicheVerwaist (Datenverlust am
       sichtbaren Ort, nicht im Depot selbst — aber genau das soll diese Rettungs-Stufe verhindern,
       nicht auslösen).
       DIESELBE Zeile trägt bewusst auch `bereichNeu`s Gegenstück `bereichAlt`: diese Stufe läuft
       bei JEDEM Öffnen und liegt in `depotNormalisieren` VOR der Schema-80→81-Umschreibung (s.
       dort) — ein Bestandsdepot unterhalb Schema 81 trägt an dieser Stelle in DERSELBEN
       Normalisierungs-Runde noch die deutschen Bereichs-Schlüssel (z. B. `vorsorge`). Ohne diese
       Zeile hielte diese Stufe SIE für verwaist und räumte den Altinhalt nach
       `bereicheVerwaist.vorsorge`, bevor die Umschreibung weiter unten ihn je erreicht — der
       Altinhalt würde für die laufende App unsichtbar, statt nach advanceCare.provisionInstruments
       zu wandern (gefunden 14.09.2026). Für ein bereits auf
       Schema 81 stehendes Depot sind die deutschen Schlüssel in `ziel.sektoren` nie mehr vorhanden
       (die Umschreibung entfernt sie), die Zeile schützt darum nie einen echten Fremdschlüssel. */
    if (Array.isArray(KENNUNG_MAPPING)) {
      for (const _z of KENNUNG_MAPPING) {
        if (_z && _z.bereichNeu) bekannt[_z.bereichNeu] = true;
        if (_z && _z.bereichAlt) bekannt[_z.bereichAlt] = true;
      }
    }
    if (Array.isArray(ziel.bereichsModule) && typeof bereichsModulPruefen === 'function') {
      for (const m of ziel.bereichsModule) {
        let g = null;
        try { g = bereichsModulPruefen(m); } catch (_) { g = null; }
        if (!g || !g.gueltig) continue;
        for (const b of g.bereiche) bekannt[b.id] = true;
      }
    }
    /* Befund KATALOG-BEREICH-VERWAIST (09.11.2026): ein Bereich des gebackenen Katalogs ist bekannt, auch wenn dieses Produkt ihn nicht
       einbäckt und die Umbenennungsliste oben ihn nicht nennt. Sonst läge sein Inhalt im Rettungsslot statt an seinem Platz. */
    if (typeof _BEREICHE_NATIV_DEFINITIONEN === 'object') for (const k of Object.keys(_BEREICHE_NATIV_DEFINITIONEN)) bekannt[k] = true;
    if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
    if (!ziel.bereicheVerwaist || typeof ziel.bereicheVerwaist !== 'object') ziel.bereicheVerwaist = {};
    // U2-ADR-187: die Identität reist mit, gleiches Umzugsmuster wie bei den Felddefinitionen
    // (`feldDefinitionenVerwaist`) — eigener Namensraum, kein Zusatzschlüssel in `bereicheVerwaist`
    // selbst (das ist ein FLACHER `{feldId: wert}`-Raum; ein Schlüssel wie `label` dort wäre von
    // einem echten, gleichnamigen Feld nicht zu unterscheiden).
    if (!ziel.bereicheVerwaistIdentitaet || typeof ziel.bereicheVerwaistIdentitaet !== 'object') ziel.bereicheVerwaistIdentitaet = {};

    const hatWert = (o) => o && typeof o === 'object'
      && Object.keys(o).some(k => { const v = o[k]; return v != null && v !== '' && !(Array.isArray(v) && !v.length); });

    // HINAUS
    for (const id of Object.keys(ziel.sektoren)) {
      if (Object.prototype.hasOwnProperty.call(bekannt, id)) continue;
      const inhalt = ziel.sektoren[id];
      if (!hatWert(inhalt)) { delete ziel.sektoren[id]; continue; }   // leere Hülle: nichts zu retten
      const bisher = ziel.bereicheVerwaist[id];
      /* GERETTETE-ANGABE-VERDRAENGT-NEUERE (27.12.2026, HIGH): the entry kept earlier won here, and what the person entered later was gone (U2-ADR-168: nothing
         entered is lost). The later one stands here now, a different earlier one goes to the note, with the name of its field. Test: tests/kept-entry-and-later-entry.test.js. */
      const former = (bisher && typeof bisher === 'object') ? bisher : {}, names = Object(Object((ziel.bereicheVerwaistIdentitaet || {})[id]).felder);
      const later = Object.fromEntries(Object.entries(inhalt).filter(([key]) => !(key in former) || hatWert({ [key]: inhalt[key] })));
      for (const key of Object.keys(former)) {
        if (!(key in later) || !hatWert({ [key]: former[key] }) || JSON.stringify(later[key]) === JSON.stringify(former[key])) continue;
        if (keep) keep(ziel, names[key] || id, former[key]);   // the reader passes none, it writes nothing down
      }
      ziel.bereicheVerwaist[id] = Object.assign({}, former, later);
      delete ziel.sektoren[id];
      // Letzter bekannter Name/Icon, falls vorhanden — Bestandsdepots, die diesen Bereich schon
      // vor U2-ADR-187 verloren haben, tragen hier nichts nach; das ist der ehrlich benannte,
      // rückwirkende Rest (s. Bericht/ADR), nicht stillschweigend aufgefüllt.
      if (ziel.bereichsIdentitaeten && ziel.bereichsIdentitaeten[id] && !ziel.bereicheVerwaistIdentitaet[id]) {
        ziel.bereicheVerwaistIdentitaet[id] = ziel.bereichsIdentitaeten[id];
      }
    }

    /* DER FREMDSCHLÜSSEL (Zug 4) — `data.feldDefinitionen[].sektorId` war ein FREIER WERT.
       Gemessen an drei Stellen (`vivodepot.html:16499`, `:17286`, `vivodepot-lesen.html:3582`)
       wird er ausschliesslich per Gleichheit gefiltert. Zeigt er auf einen Bereich, den es
       nicht (mehr) gibt, RENDERT das Feld einfach nicht — es verschwindet, ohne dass irgendwo
       etwas meldet. Zusammen mit dem Wert, den Teil A rettet, wäre die Definition dazu verloren
       gewesen: der Wert läge im Rettungsslot und niemand wüsste mehr, welches Feld das war.
       Darum reisen sie ab jetzt gemeinsam. Auch hier: Umzug, keine Löschung. */
    if (Array.isArray(ziel.feldDefinitionen)) {
      if (!Array.isArray(ziel.feldDefinitionenVerwaist)) ziel.feldDefinitionenVerwaist = [];
      const bleiben = [];
      for (const def of ziel.feldDefinitionen) {
        if (def && typeof def === 'object' && def.sektorId != null
            && !Object.prototype.hasOwnProperty.call(bekannt, def.sektorId)) {
          ziel.feldDefinitionenVerwaist.push(def);
        } else bleiben.push(def);
      }
      if (bleiben.length !== ziel.feldDefinitionen.length) ziel.feldDefinitionen = bleiben;
    }
    if (Array.isArray(ziel.feldDefinitionenVerwaist) && ziel.feldDefinitionenVerwaist.length) {
      if (!Array.isArray(ziel.feldDefinitionen)) ziel.feldDefinitionen = [];
      const nochVerwaist = [];
      for (const def of ziel.feldDefinitionenVerwaist) {
        if (def && typeof def === 'object' && Object.prototype.hasOwnProperty.call(bekannt, def.sektorId)) {
          // Rückkehr nur, wenn nicht inzwischen eine gleichnamige Definition da ist — sonst
          // entstünden zwei Definitionen auf EINEM Wert-Slot (der Fehler, den der Übersetzer
          // beim Import als 'id-kollision' ausdrücklich verhindert).
          const schonDa = ziel.feldDefinitionen.some(d => d && d.sektorId === def.sektorId && d.feldId === def.feldId);
          if (!schonDa) { ziel.feldDefinitionen.push(def); continue; }
        }
        nochVerwaist.push(def);
      }
      ziel.feldDefinitionenVerwaist = nochVerwaist;
    }

    // ZURÜCK
    for (const id of Object.keys(ziel.bereicheVerwaist)) {
      if (!Object.prototype.hasOwnProperty.call(bekannt, id)) continue;
      const gerettet = ziel.bereicheVerwaist[id];
      if (!gerettet || typeof gerettet !== 'object') { delete ziel.bereicheVerwaist[id]; continue; }
      if (!ziel.sektoren[id] || typeof ziel.sektoren[id] !== 'object') ziel.sektoren[id] = {};
      const ziellage = ziel.sektoren[id];
      const rest = {};
      for (const feldId of Object.keys(gerettet)) {
        const vorhanden = ziellage[feldId];
        if (vorhanden == null || vorhanden === '') ziellage[feldId] = gerettet[feldId];
        else rest[feldId] = gerettet[feldId];        // Bürgerin war schneller — nicht überschreiben
      }
      if (Object.keys(rest).length) ziel.bereicheVerwaist[id] = rest;
      else delete ziel.bereicheVerwaist[id];
      // Der Slot räumt sich mit — `_sektorIndexNeuBauen` schreibt für einen wieder bekannten,
      // angedockten Bereich ohnehin sofort einen frischen `bereichsIdentitaeten`-Eintrag.
      if (ziel.bereicheVerwaistIdentitaet && !ziel.bereicheVerwaist[id]) delete ziel.bereicheVerwaistIdentitaet[id];   // what is left keeps its names
    }
  } catch (e) { /* defensiv: eine Rettung darf das Laden nie brechen */ }
  return ziel;
}

/* ── U2-ADR-187 — verwaiste Bereiche lesbar zusammenführen, OHNE `bereicheAlle()` zu erweitern ──
   Bewusst eine EIGENE Funktion, kein Zusatz an `bereicheAlle()`: der Kommentar über
   `_bereicheVerwaisteRetten` macht „gilt nicht als gültiger Bereich" ausdrücklich zur
   Zusicherung — Zähler, Export-Mapping und Vollständigkeits-Prüfungen hängen an `bereicheAlle()`
   und dürfen einen verwaisten Bereich weiterhin nicht mitzählen. Wer ihn ANZEIGEN will (Sidebar,
   Gesamt-PDF, Herausgeben-Weg — Entscheidung je Aufrufstelle liegt noch als Produktentscheidung, s. ADR),
   liest hier.

   Fehlt die Identität (Bestandsdepot, verwaist VOR U2-ADR-187 — gemessen heute: kein einziger
   Fall, s. ADR), wird ein Anzeigename aus der ID selbst abgeleitet — Notlösung, ausdrücklich als
   solche markiert (`identitaetRekonstruiert: true`), niemals als der ursprüngliche Name
   ausgegeben. */
function _bereichAnzeigenameAusId(id) {
  return String(id || '').split(/[-_]+/).filter(Boolean)
    .map((teil) => teil.charAt(0).toUpperCase() + teil.slice(1)).join(' ') || String(id || '');
}
function bereicheVerwaisteAlle() {
  const out = [];
  const verwaist = (data && data.bereicheVerwaist && typeof data.bereicheVerwaist === 'object') ? data.bereicheVerwaist : {};
  const identitaeten = (data && data.bereicheVerwaistIdentitaet && typeof data.bereicheVerwaistIdentitaet === 'object')
    ? data.bereicheVerwaistIdentitaet : {};
  const defsVerwaist = (data && Array.isArray(data.feldDefinitionenVerwaist)) ? data.feldDefinitionenVerwaist : [];
  for (const id of Object.keys(verwaist)) {
    const werte = verwaist[id];
    if (!werte || typeof werte !== 'object') continue;
    const idNoch = identitaeten[id];
    const felder = defsVerwaist.filter((def) => def && def.sektorId === id).map((def) => ({
      feldId: def.feldId,
      // ohne Namen der neutrale Sammelname aus dem Textsatz, nie die Feld-Kennung (07.10.2026); der Wert bleibt sichtbar
      label: (typeof def.label === 'string' && def.label.trim()) || STRINGS.templateAbschnittDefault,
      wert: Object.prototype.hasOwnProperty.call(werte, def.feldId) ? werte[def.feldId] : undefined,
    }));
    // Werte ohne bekannte Felddefinition (sollte der Fremdschlüssel-Umzug nicht zulassen,
    // defensiv trotzdem behandelt — nichts an der Anzeige darf an einer Lücke scheitern):
    const bekannteFeldIds = new Set(felder.map((f) => f.feldId));
    // Stufe C (14.12.2026): ein entferntes Bereichsmodul hinterließ seine Feldnamen in der Identität (`erweiterungEntfernen`).
    const namen = Object(idNoch && idNoch.felder);
    for (const feldId of Object.keys(werte)) {
      if (!bekannteFeldIds.has(feldId)) felder.push({ feldId, label: namen[feldId] || STRINGS.templateAbschnittDefault, wert: werte[feldId] });
    }
    out.push({
      id,
      label: (idNoch && typeof idNoch.label === 'string' && idNoch.label.trim()) || _bereichAnzeigenameAusId(id),
      icon: (idNoch && typeof idNoch.icon === 'string' && idNoch.icon.trim()) || 'folder',
      identitaetRekonstruiert: !(idNoch && typeof idNoch.label === 'string' && idNoch.label.trim()),
      felder,
      herausgeberName: (idNoch && idNoch.herausgeberName) || null,
      entferntAm: (idNoch && idNoch.entferntAm) || null,
      anlass: (idNoch && idNoch.anlass) || null,
    });
  }
  return out;
}

/* ── M1 generisch: die Gültigkeit EINES Werts, unabhängig davon, wer das Feld gebaut hat ──
   `data.feldGueltigkeit[<sektorId>][<feldId>] = { von, bis }`, beide ISO-Datum oder fehlend.
   Ein Feld ohne Eintrag verhält sich exakt wie vor dem Umbau — das ist die Zusicherung aus
   Zug 3, und sie gilt auch für die 19 einzeln gebauten Datumsfelder, die hier NICHT
   überführt werden.

   ANGEDOCKTE FELDER SIND DER ZWECK, nicht ein Nebenfall: `feldId` ist derselbe Schlüssel wie
   in `data.sektoren[<sektorId>]`, und der trägt ein `tpl_`-Feld aus einer eingewanderten
   Vorlage genauso wie ein eingebautes. Es gibt hier deshalb keine Liste erlaubter Felder —
   eine solche Liste wäre genau die Nachpflege-Stelle, an der die Erkennungstabelle sieben
   Tage lang hinterherlief.

   Defensiv und rein: unbekanntes Datum, fehlender Bereich, kaputter Slot → null, wirft nie. */
/* ── Die Marke „läuft ab" (M1, 18.08.2026) ────────────────────────────────────────────
   DER VORSCHLAG BRAUCHT EINE QUELLE, UND DIE MUSS ANDOCKBAR SEIN. Die Erkennungstabelle
   (`ERKENNUNG_LEITFELDER`) taugt dafür nicht: elf Einträge, von Hand im Quelltext,
   `Object.freeze`, null Schreibzugriffe, kein Namensmuster — **ein Modul kann dort nichts
   eintragen.** Käme der Vorschlag von dort, bekäme ein angedocktes Feld nie einen, und es
   entstünde erneut die Nachpflege-Stelle, an der `krisenvorsorge` sieben Tage lang hing.

   Die Erkennungstabelle bleibt, wie sie ist. Sie arbeitet auf DOKUMENT-Typen und schlägt
   fehlende Datensätze vor — eine benachbarte Mechanik, keine Doppelung.

   WAS „LÄUFT AB" HEISST, WIRD FESTGELEGT UND NICHT ABGELEITET. Ein Prüftermin entsteht AUS
   einer Gültigkeit; eine Ableitung aus dem Bestand schlüge nie an, weil noch nichts da ist.
   Die Marke sagt: DIESE SORTE FELD läuft ab — unabhängig davon, ob heute ein Wert steht.

   Bauart wie die Bereichs-Eigenschaften (A294) und die Textsatz-Regeln (A281): geschlossene
   Werteliste, eine unbekannte Marke wird NAMENTLICH verworfen und verwirft nicht das Feld.
   Ein `tpl_`-Feld aus einer eingewanderten Vorlage trägt sie wie ein eingebautes. */
const FELD_MARKEN_ERLAUBT = Object.freeze([
  'laeuftAb',   // dieser Feldwert hat eine Gültigkeit, die endet — Ausweis, Vertrag, Karte
  /* `frist` (21.08.2026, Kreise-Laufzettel Posten 3): eine FRIST, keine Gültigkeit. Der
     Unterschied ist die FOLGE, nicht das Datum — eine abgelaufene Gültigkeit erneuert man, die
     Sache besteht weiter; eine verstrichene Frist NIMMT ETWAS WEG.

     DARUM WANDERT DER WERT NICHT nach `data.feldGueltigkeit`. Dort steht, was gilt und erneuert
     werden kann; eine Frist gehört nicht dorthin, und ein Haken „geprüft" wäre an ihr sinnlos.
     Sie steht im Bereich wie jeder andere Wert und wird nur GELESEN.

     SIE TRÄGT SEIT DEM 21.08.2026 AUCH DEN ANFANG (A419 Weg 2, entschieden). Die drei Felder, die
     nicht das Ende der Frist speichern, sondern ihren Beginn — `pflegegrad_bescheid_vom` (ein
     Monat, § 84 SGG), `erb_schulden_kenntnis` (sechs Wochen, § 1944 BGB), `kuendigungsdatum`
     (drei Wochen, § 4 Satz 1 KSchG) — tragen die Marke jetzt zusammen mit einer `fristRegel`.
     Die vier vormals hart verdrahteten Fälle sind dorthin gewandert; der Namens-`switch` in
     `_fristHinweisFuerFeld` ist fort. S. `FELD_FRIST_DAUER_FORM`. */
  'frist',
  /* `giltAb` (A445, 21.08.2026 — entschieden: „Gültigkeitsbeginn bauen").

     DER BEFUND, DER DEN BAU TRÄGT, und er ist derselbe wie bei den eigenen Codelisten:
     `data.feldGueltigkeit[sektorId][feldId]` führt seit jeher `{ von, bis }`,
     `feldGueltigkeitSetzen` KANN `von` schreiben, `feldGueltigkeitLesen` gibt es zurück, und
     das Prüfblatt liest es bereits als Basis (`gueltig.von || gueltig.bis`). **Nur schrieb es
     niemand.** `feldRohwertSetzen` trug ausdrücklich den Satz „`von` BLEIBT UNANGETASTET", und
     kein Feld und kein Modul konnte die Angabe je erzeugen. Zwei Hälften gebaut, das
     verbindende Stück fehlt.

     WAS DIE MARKE SAGT: dieser Feldwert ist ein BEGINN — ab wann etwas gilt. Sie ist der
     Zwilling von `laeuftAb` und läuft durch dieselben zwei Stellen (`feldRohwert` beim Lesen,
     `feldRohwertSetzen` beim Schreiben), nur an den anderen Schlüssel.

     WARUM NICHT `frist`: eine Frist NIMMT ETWAS WEG, wenn sie verstreicht. Ein
     Gültigkeitsbeginn nimmt nichts — vor ihm gilt die Sache noch nicht, nach ihm gilt sie.
     Das ist eine Gültigkeit, und darum steht der Wert in `feldGueltigkeit`. */
  'giltAb',
]);
/* Verworfenes wird BENANNT, nicht verschluckt — sonst sähe ein Modul mit einem Tippfehler
   in der Marke aus wie eines, das sie nicht wollte. Rein und ohne UI. */
function feldMarkenPruefen(roh) {
  const marken = [], verworfen = [];
  for (const m of (Array.isArray(roh) ? roh : [])) {
    if (typeof m === 'string' && FELD_MARKEN_ERLAUBT.includes(m)) { if (!marken.includes(m)) marken.push(m); }
    else if (m != null) verworfen.push(m);
  }
  return { marken, verworfen };
}
/* Trägt DIESES Feld die Marke? Zwei Quellen, in dieser Reihenfolge: die eingebaute Definition
   (`feldDefFuer` — sie findet auch ein Listen-Unterfeld über den Selektor, U2-ADR-096) und,
   wenn dort nichts steht, die eingewanderten Definitionen aus `data.feldDefinitionen[]`.

   DIE ZWEITE QUELLE IST NICHT OPTIONAL, und der erste Anlauf hatte sie vergessen: `feldDefFuer`
   sieht `data.feldDefinitionen` NICHT an — es liest ausschliesslich `SEKTOR_BY_ID`. Ein
   angedocktes Feld hätte seine Marke also mitgebracht und wäre stumm geblieben. Die Rot-Probe
   hat das gefangen, nicht die Aufmerksamkeit.

   Es gibt keine Liste erlaubter Felder, und das ist derselbe Grund wie bei `feldGueltigkeit`
   selbst: eine Liste wäre die Nachpflege-Stelle. */
function feldHatMarke(sektorId, feldId, marke, depot = _shownDepot()) {
  try {
    const f = (typeof feldDefFuer === 'function') ? feldDefFuer(sektorId, feldId) : null;
    if (f) return feldMarkenPruefen(f.marken).marken.includes(marke);
    const d = (depot && Array.isArray(depot.feldDefinitionen)) ? depot.feldDefinitionen : [];
    const tpl = d.find(x => x && x.sektorId === sektorId && x.feldId === feldId);
    return tpl ? feldMarkenPruefen(tpl.marken).marken.includes(marke) : false;
  } catch (e) { return false; }
}
function feldGueltigkeitLesen(sektorId, feldId, d) {
  try {
    const q = (d && typeof d === 'object') ? d : data;
    const proBereich = q && q.feldGueltigkeit && q.feldGueltigkeit[sektorId];
    const e = proBereich && proBereich[feldId];
    if (!e || typeof e !== 'object') return null;
    const iso = (w) => (typeof w === 'string' && _erParseIso(w) != null) ? w.slice(0, 10) : null;
    const von = iso(e.von), bis = iso(e.bis);
    if (von == null && bis == null) return null;
    return { von, bis };
  } catch (err) { return null; }
}
/* ── EINE Auflösung: „gib mir den geltenden Rohwert dieses Feldes" ────────────────────
   M1 Zug 5 / Zug 3 (18.08.2026).

   WARUM EINE UND NICHT DREI FLICKEN. Dieselbe Bauart (`for f of sek.felder` →
   `sektorDaten[f.id]` → `feldEingetragen`) steht an drei Stellen im Kern, und alle drei
   tragen etwas, das eine stille Auslassung nicht verträgt:
     `_bereichSektionenModell`  → speist `vollDepotModell` und damit die PDF-Ausgabe,
     `exportUebersichtModell`   → „Das wird herausgegeben", die Zusicherung vor jedem Export,
     `exportUnstimmigeFelder`   → die Ansage vor dem Herausgeben (F7 Zug 1).
   Drei Flicken behöben drei Fälle und liessen die Ursache stehen; ein vierter generischer
   Leser käme irgendwann dazu und machte den Fehler wieder. Derselbe Grund wie bei N1.

   DIE REGEL, UND SIE IST DIESELBE WIE DIE KONFLIKTREGEL DER MIGRATION: bei einem Feld mit
   Marke `laeuftAb` gewinnt der Eintrag am ZIELORT (`data.feldGueltigkeit[…].bis`); erst wenn
   dort nichts steht, gilt der Wert im Bereich. Leser und Migrationsstufe sagen damit von
   Bauart her dasselbe — ein Depot kann nicht in den Zustand geraten, in dem die Ausgabe etwas
   anderes zeigt als die Stufe später überführt.

   OHNE MARKE ÄNDERT SICH NICHTS. Der Rückfallweg gilt nur, wo die Marke sitzt; jedes andere
   Feld liest wie zuvor genau seinen Bereichswert. Keine Liste von Feld-Ids, kein Bereichsname
   — das Kriterium ist die Marke am Feld, und ein angedocktes Feld bringt sie selbst mit.

   `sektorDaten` ist optional und nur die Abkürzung für Aufrufer, die den Bereich ohnehin schon
   in der Hand halten; fehlt es, wird es hier geholt. Wirft nie. */
function feldRohwert(sektorId, feldId, sektorDaten, d) {
  try {
    const q = (d && typeof d === 'object') ? d : _shownDepot();
    const sd = (sektorDaten && typeof sektorDaten === 'object')
      ? sektorDaten
      : ((q && q.sektoren && q.sektoren[sektorId]) || {});
    const imBereich = sd[feldId];
    /* A445 (21.08.2026): DIESELBE Auflösung für den Zwilling `giltAb`, nur an den anderen
       Schlüssel. Ein Feld ohne beide Marken verhält sich unverändert — es kommt gar nicht bis
       zur Gültigkeits-Abfrage. Das ist die Zusicherung des Auftrags: „Ein Feld ohne
       Gültigkeitsangabe verhält sich wie heute." */
    const endet = feldHatMarke(sektorId, feldId, 'laeuftAb', q);
    const beginnt = feldHatMarke(sektorId, feldId, 'giltAb', q);
    if (!endet && !beginnt) return imBereich;
    const g = feldGueltigkeitLesen(sektorId, feldId, q);
    if (endet) return (g && g.bis) ? g.bis : imBereich;
    return (g && g.von) ? g.von : imBereich;
  } catch (e) {
    try { return ((_shownDepot() || {}).sektoren[sektorId] || {})[feldId]; } catch (e2) { return undefined; }
  }
}
/* ── Die Kehrseite: „schreibe den geltenden Rohwert dieses Feldes" ────────────────────
   M1 Zug 5 / Zug 1 (18.08.2026) — DER UMZUG.

   Vierzehn Ablauf-Felder liegen ab jetzt nicht mehr in `data.sektoren[<bereich>][<feld>]`,
   sondern in `data.feldGueltigkeit[<bereich>][<feld>].bis`. **Umgezogen ist der SPEICHERORT,
   nicht das Feld:** Beschriftung, Hilfetext, Sichtbarkeit, Erkennungs-Leitfeld und Feld-Id
   bleiben, wo sie waren (A321 hat gemessen, warum die Deklaration nicht entfallen darf:
   `feldGueltigkeitZeileHTML` hat genau einen Aufrufer, `feldZeileHTML` — ohne Felddefinition
   gäbe es keine Feldzeile und damit keinen Ort, an dem „gültig bis" überhaupt eingetragen wird).

   WARUM EINE SCHREIB-AUFLÖSUNG UND KEINE ZWEI PFADE: Lesen geht seit Zug 3 über `feldRohwert`.
   Ein Schreibweg, der die Marke NICHT kennt, legte den Wert wieder im Bereich ab — und die
   Auflösung läse ihn ab dann aus zwei Quellen zugleich. Die Regel ist darum spiegelbildlich
   dieselbe: bei Marke `laeuftAb` schreibt der Wert nach `feldGueltigkeit[…].bis`, und der alte
   Platz im Bereich wird geräumt, damit kein zweiter Wert-Slot zurückbleibt.

   `von` BLEIBT UNANGETASTET — dieselbe Zusicherung wie in der Konfliktregel der Migration.
   Ein leerer Wert nimmt den Eintrag zurück (`feldGueltigkeitSetzen` räumt selbst auf).

   Liefert `true`, wenn der Wert umgeleitet wurde; `false` heisst „gehört in den Bereich". */
function feldRohwertSetzen(sektorId, feldId, wert) {
  const endet = feldHatMarke(sektorId, feldId, 'laeuftAb');
  /* A445: der Zwilling. Ein Feld kann NICHT beides sein — es trägt EINEN Wert, und der ist
     entweder ein Ende oder ein Anfang. Trägt ein Modul beide Marken, gewinnt `laeuftAb`
     (das ältere, im Bestand gefahrene Verhalten), statt dass der Wert an zwei Schlüssel
     ginge und zwei Wahrheiten entstünden. */
  const beginnt = !endet && feldHatMarke(sektorId, feldId, 'giltAb');
  if (!endet && !beginnt) return false;
  const alt = feldGueltigkeitLesen(sektorId, feldId) || { von: null, bis: null };
  /* IMPORT-DATUM (27.12.2026, HIGH): what is no day of the calendar ("14.05.2031", "2031-05", a word) counted as empty here and took the
     former date with it. It stays as it came, in the area, where feldRohwert reads it, like a value from before the move.
     Test: tests/date-as-text-stays.test.js. */
  const isDay = _isCalendarDay(wert);
  const w = isDay ? wert : '', text = !isDay && _wertGiltAlsBefuellt(wert);
  if (beginnt) feldGueltigkeitSetzen(sektorId, feldId, w || null, alt.bis);
  else feldGueltigkeitSetzen(sektorId, feldId, alt.von, w || null);
  // Der alte Platz wird geräumt, nicht mitgeführt: ein Rest im Bereich wäre genau der zweite
  // Wert-Slot, gegen den U2-ADR-144 §1 den eigenen Namensraum gewählt hat.
  try { if (data && data.sektoren && data.sektoren[sektorId]) delete data.sektoren[sektorId][feldId]; } catch (e) {}
  if (text) { (data.sektoren[sektorId] = data.sektoren[sektorId] || {})[feldId] = wert; _nachSchreibenWecken(sektorId); }
  return true;
}
/* ── Die Herkunft einer Gültigkeit (M1 Zug 6, 18.08.2026) ────────────────────────────
   EINE SELBST EINGETRAGENE FRIST HAT EINE ANDERE VERLÄSSLICHKEIT als eine, die aus einem
   angedockten Modul stammt. Ohne diese Unterscheidung sagt das Prüfblatt „gilt bis 30.09."
   und verschweigt, wer das behauptet.

   ZUERST GEMESSEN, NICHT ANGENOMMEN (der Auftrag verlangt das ausdrücklich):
   `data.urheberschaft` führt denselben Schlüsselraum wie `feldGueltigkeit`
   (`[sektorId][feldId]`) — anschliessen ist also billig. **Aber nicht am selben Schlüssel.**
   Die Kette unter `[sektorId][feldId]` beschreibt, wer den FELDWERT geschrieben hat, und
   `_feldVerifiziertStaemmig` liest ihren letzten Eintrag, um zu entscheiden, ob dieser Wert
   aus einem signiert-verifizierten Credential stammt. Ein Gültigkeits-Stempel dort hinein
   würde diese Entscheidung KIPPEN: eine selbst eingetragene Frist machte den letzten Stempel
   unverifiziert, und ein verifizierter Wert fiele aus dem Wahrheits-Filter des Exports.

   Darum ein eigener, benannter Schlüssel im SELBEN Speicher. Gemessen: keine Stelle im Kern
   zählt die inneren Schlüssel auf, jeder Zugriff geht über eine explizite `feldId` — ein
   zusätzlicher Schlüssel kann darum keinen bestehenden Leser stören. */
function _gueltigkeitStempelSchluessel(feldId) { return 'gueltigkeit:' + feldId; }

/* Wer hat die Gültigkeit dieses Feldes gesetzt? `selbst: true` heisst: es gibt einen Stempel,
   also hat jemand sie in DIESEM Depot eingetragen. Kein Stempel heisst NICHT „niemand" —
   es heisst „nicht von hier": aus einem angedockten Modul, aus einem Import, aus einem
   Bestandsdepot von vor diesem Umbau. **Das ist die ehrliche Aussage, und sie ist genau die,
   die das Prüfblatt braucht** — nicht eine erfundene Quelle. */
/* Herkunft A2: die Stelle einer eingelesenen Frist, aus dem Stempel des Feldwerts (bestätigende Stelle, sonst Quelle). Eine selbst
   eingetragene Frist oder ein Wert ohne Einlese-Stempel liefert '' — es wird nichts geraten. */
function _gueltigkeitHerkunftStelle(sektorId, feldId) {
  const h = feldGueltigkeitHerkunft(sektorId, feldId);
  if (!h || h.selbst) return '';
  const st = _letzterStempel(sektorId, feldId);
  if (!st || st.eingabeArt !== 'import') return '';
  return String((st.bestaetigtVon && st.bestaetigtVon.anbieterName) || st.quelle || '').trim();
}
function feldGueltigkeitHerkunft(sektorId, feldId) {
  try {
    if (!feldGueltigkeitLesen(sektorId, feldId)) return null;
    const st = _letzterStempel(sektorId, _gueltigkeitStempelSchluessel(feldId));
    return { selbst: !!st, stempel: st || null };
  } catch (e) { return null; }
}
