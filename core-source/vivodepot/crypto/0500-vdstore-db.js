
/* ── VdStore — schmale Speicher-Senke (ein Object Store 'depots') ───────────
   Record-Form: { id, cipherBlob, gespeichert_am }. `cipherBlob` = v3-Umschlag-JSON
   aus depotSerialisieren (byte-identisch); `gespeichert_am` ist Klartext-Metadatum
   AUSSERHALB des Krypto-Blocks und NIE in der AAD (ADR-085/106, Auflage 1). */
var VDSTORE_DB = 'vivodepot';
var VDSTORE_STORE = 'depots';
var VDSTORE_DB_VERSION = 1;

// In-Memory-Backend (RAM-Map): Rückfall ohne IndexedDB. Tiefkopie bei Ein-/Ausgang,
// damit der gehaltene Record nicht über Referenzen mutiert (wie eine echte Senke).
function _idbInMemoryBackend() {
  var m = new Map();
  var kopie = function (x) { return x == null ? x : JSON.parse(JSON.stringify(x)); };
  return {
    art: 'speicher',
    setzen: function (rec, darf) {
      if (darf && !darf(m.has(rec.id) ? kopie(m.get(rec.id)) : null)) return Promise.resolve(false);
      m.set(rec.id, kopie(rec)); return Promise.resolve(rec.id);
    },
    holen: function (id) { return Promise.resolve(m.has(id) ? kopie(m.get(id)) : null); },
    loeschen: function (id, darf) {
      if (darf && !darf(m.has(id) ? kopie(m.get(id)) : null)) return Promise.resolve(false);
      m.delete(id); return Promise.resolve();
    },
    liste: function () { return Promise.resolve(Array.from(m.values()).map(kopie)); },
  };
}

// Öffnet (und migriert via onupgradeneeded) die IndexedDB-Datenbank. Promise-gekapselt.
function _idbOeffnen() {
  return new Promise(function (resolve, reject) {
    var req;
    try { req = indexedDB.open(VDSTORE_DB, VDSTORE_DB_VERSION); }
    catch (e) { reject(e); return; }
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains(VDSTORE_STORE)) {
        db.createObjectStore(VDSTORE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('idb-oeffnen')); };
    req.onblocked = function () { reject(new Error('idb-blockiert')); };
  });
}

// IndexedDB-Backend. Schreiben/Löschen über EINE readwrite-Transaktion.
// `darf(record|null)` (22.12.2026): liest den Record in derselben Transaktion und schreibt nur bei true, sonst kommt false zurück. Zwischen
// Prüfen und Schreiben kann so kein anderes Fenster schreiben; ein Lesefehler bricht die Transaktion ab und heißt nie „nichts da“.
function _idbWennErlaubt(store, id, darf, tun, abgelehnt) {
  if (!darf) { tun(); return; }
  var rq = store.get(id);
  rq.onsuccess = function () { if (darf(rq.result || null)) tun(); else abgelehnt(); };
}
// ── Etappe 2 (Atomares Schreiben / Datenverlust-Schutz) ──
// Atomarität ist NATIV: die readwrite-Transaktion committet GANZ (tx.oncomplete)
// oder bricht GANZ ab (tx.onabort) — kein halb-geschriebener Record. Die Bau-1-
// Choreografie (tmp-Schlüssel → read-back-verify → swap → removeItem) entfällt
// ersatzlos, ebenso die verwaiste-tmp-Recovery (es gibt keinen Halb-Zustand zu
// reparieren). Quota/Disk-Full werfen über request.onerror → tx.onabort; der alte
// Stand bleibt unangetastet (Threat-Model Bedrohung 4, jetzt durch IDB-Semantik).
function _idbIndexedDbBackend() {
  return {
    art: 'indexeddb',
    setzen: function (rec, darf) {
      return _idbOeffnen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(VDSTORE_STORE, 'readwrite');
          var ergebnis = rec.id;
          tx.oncomplete = function () { db.close(); resolve(ergebnis); };
          // Zug 4a (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — Quota fiel bisher in dieselbe
          // generische Ablehnung wie jeder andere Transaktionsabbruch; die Nutzerin erfuhr nie,
          // WAS los war. `.vdGrund = 'quota'` markiert den Fall, ohne die Fehlerform selbst zu
          // ändern — markiereSpeichernFehlgeschlagen() liest es weiter oben aus.
          tx.onabort = function () {
            db.close();
            var f = tx.error || new Error('idb-schreiben-abgebrochen');
            if (tx.error && tx.error.name === 'QuotaExceededError') { try { f.vdGrund = 'quota'; } catch (_) {} }
            reject(f);
          };
          tx.onerror = function () { reject(tx.error || new Error('idb-schreiben')); };
          try { var st = tx.objectStore(VDSTORE_STORE); _idbWennErlaubt(st, rec.id, darf, function () { st.put(rec); }, function () { ergebnis = false; }); }
          catch (e) {
            try { tx.abort(); } catch (_) {}
            if (e && e.name === 'QuotaExceededError') { try { e.vdGrund = 'quota'; } catch (_) {} }
            reject(e);
          }
        });
      });
    },
    holen: function (id) {
      return _idbOeffnen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(VDSTORE_STORE, 'readonly');
          var rq = tx.objectStore(VDSTORE_STORE).get(id);
          rq.onsuccess = function () { db.close(); resolve(rq.result || null); };
          rq.onerror = function () { db.close(); reject(rq.error || new Error('idb-lesen')); };
        });
      });
    },
    loeschen: function (id, darf) {
      return _idbOeffnen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(VDSTORE_STORE, 'readwrite');
          var ergebnis;
          tx.oncomplete = function () { db.close(); resolve(ergebnis); };
          tx.onabort = function () { db.close(); reject(tx.error || new Error('idb-loeschen-abgebrochen')); };
          tx.onerror = function () { reject(tx.error || new Error('idb-loeschen')); };
          try { var st = tx.objectStore(VDSTORE_STORE); _idbWennErlaubt(st, id, darf, function () { st.delete(id); }, function () { ergebnis = false; }); }
          catch (e) { try { tx.abort(); } catch (_) {} reject(e); }
        });
      });
    },
    liste: function () {
      return _idbOeffnen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(VDSTORE_STORE, 'readonly');
          var rq = tx.objectStore(VDSTORE_STORE).getAll();
          rq.onsuccess = function () { db.close(); resolve(rq.result || []); };
          rq.onerror = function () { db.close(); reject(rq.error || new Error('idb-lesen-alle')); };
        });
      });
    },
  };
}

// Backend einmal capability-wählen. Injizierbar (auftragsgemäß „injizierbares
// Backend"): Tests speisen ein echtes IDB (fake-indexeddb) ODER einen Mock ein;
// im Browser nie aufgerufen — die Auswahl ist allein capability-getrieben.
var _vdStoreBackend = null;
function _vdStoreBackendWaehlen() {
  return hatIndexedDB() ? _idbIndexedDbBackend() : _idbInMemoryBackend();
}
var VdStore = {
  _backendSetzen: function (b) { _vdStoreBackend = b; },
  _backendZuruecksetzen: function () { _vdStoreBackend = null; },
  _backend: function () { if (!_vdStoreBackend) _vdStoreBackend = _vdStoreBackendWaehlen(); return _vdStoreBackend; },
  art: function () { return this._backend().art; },
  setzen: function (rec, darf) { return this._backend().setzen(rec, darf); },
  holen: function (id) { return this._backend().holen(id); },
  loeschen: function (id, darf) { return this._backend().loeschen(id, darf); },
  liste: function () { return this._backend().liste(); },
};

/* ── Produkt-Trennung im geteilten internen Speicher (02.09.2026) ──────────────────────────────────────────────────────────────
   Wurzel-App und jede Modul-App (module-apps/<slug>/) laufen unter DERSELBEN Origin,
   DERSELBEN VDSTORE_DB — IndexedDB kennt nur Origin, kein Produkt. GEMESSEN (Firefox,
   echter gehosteter Klon, 02.09.2026): ein in der Wurzel-App intern gesichertes Depot
   erschien nach dem Öffnen der englischen Modul-App SOFORT als deren eigener interner
   Stand — kein Datenverlust (jedes Depot behält seine eigene UUID im Store), aber der
   Wiedereinstieg zeigte auf das jeweils fremde Produkt.
   DIE FALLE, die diesen Bau bestimmt: die Datenbank umzubenennen verwaist jeden Bestand,
   der heute schon darin liegt — wer sein Depot vor diesem Fix intern gesichert hat, fände
   es nach einem Namenswechsel nicht mehr, ohne Fehler, ohne Hinweis. Darum liegt die
   Trennung am RECORD, nicht am Datenbanknamen: `_speicherProduktKennung()` liest den
   einzigen zur Laufzeit verfügbaren, nicht im (überall byte-identisch kopierten, s.
   Dateisatz der Modul-Apps) Kern selbst stehenden Unterschied — den Pfad,
   unter dem DIESE Instanz ausgeliefert wurde. Ein Record OHNE `produkt`-Feld ist
   Altbestand (vor diesem Fix geschrieben) und gehört dem Produkt, das ihn findet —
   sonst verwaist er auf demselben Weg, den dieser Fix gerade vermeiden soll. */
function _speicherProduktKennung(pfad) {
  const p = (typeof pfad === 'string') ? pfad : ((typeof location !== 'undefined' && location && location.pathname) || '');
  const m = /\/module-apps\/([a-z0-9-]+)\//.exec(p);
  return m ? m[1] : '';   // '' = Wurzel-App (kein module-apps-Segment im Pfad)
}
function _speicherEigenerRecord(record, kennung) {
  return !!record && (record.produkt === undefined || record.produkt === kennung);
}
// Gefilterte, sortierte Sicht auf `depots` — nur Records dieses Produkts (plus Altbestand
// ohne Kennung), neuester zuerst. EIN Ort statt drei unabhängig kopierter sort+pick-Stellen
// (internerStandMeta, depotAusIdbLaden, _internerUmschlagRoh) — dieselbe Logik, dieselbe Probe.
async function _eigeneInterneListe() {
  const liste = await VdStore.liste();
  const kennung = _speicherProduktKennung();
  const eigene = (liste || []).filter((r) => _speicherEigenerRecord(r, kennung));
  eigene.sort((a, b) => String(b.gespeichert_am || '').localeCompare(String(a.gespeichert_am || '')));
  return eigene;
}

/* ── D43 / U2-ADR-015 — Etappe 1: IDB-Persistenz-Schicht (v3-only) ──────────
   Schreibt/liest den laufenden Arbeitsstand intern, verschlüsselt. Der gespeicherte
   `cipherBlob` ist BYTE-IDENTISCH der v3-Umschlag aus depotSerialisieren() — die
   Hülle leitet nur das Chiffrat in die neue Senke (VdCrypto unangetastet). Die
   Zeitmarke `gespeichert_am` ist Klartext-Metadatum NEBEN dem Chiffrat, NIE in der
   AAD (Auflage 1). LEGACY-Beschluss: der IDB-Lese-Pfad akzeptiert ausschließlich
   kryptoVersion 3 — alles andere ist ein kontrollierter Fehler (kein Bestand-Fallback). */

// Schreibt den AKTUELLEN Anker-Stand intern. No-Op ohne Session (Vorschau-Invariante,
// Auflage 2). Record-Schlüssel = depotUUID (ein Blob pro Depot).
// ── Etappe 3 (Architektur-4-Gate + Vorschau-Invariante) ──
// HARTER Riegel auf der untersten Ebene: ohne existierendes Passwort/`sessionHkdfKey`
// (oder im passwortlosen Vorschau-Modus) wird NICHTS in IndexedDB geschrieben — „Es
// wird nichts gespeichert" bleibt wahr. Portiert die Bau-1-Disziplin „kein Schreiben
// vor Passwort" (saveData No-Op) auf die IDB-Senke.
// Der Umschlag, wie er in den BROWSER-Speicher darf: ohne die Felder, die neben dem Chiffrat
// bewusst im Klartext stehen. Heute ist das genau eines — `angehoerigenOrt`. Eine eigene Funktion
// und keine Zeile im Record-Literal, damit ein künftiges zweites Klartext-Feld hier landet und
// nicht übersehen wird; der Wächter prüft beide Seiten (Liste und Wirklichkeit).
//
// DER SCHMALERE WEG IST DIE ENTSCHEIDUNG, NICHT DIE NEBENWIRKUNG — bitte nicht in guter Absicht
// zurückbauen. Folge dieser Zeile: der interne Wiedereintritt zeigt den Ort-Hinweis nicht mehr
// (_angOrtHinweisAuffrischen liest dort über _internerUmschlagRoh). Eine Angehörige, die am
// Rechner der Verstorbenen sitzt und KEINE Depot-Datei zur Hand hat, sieht ihn also nicht.
// Vorgelegt und entschieden am 16.09.2026 (Produktentscheidung): so lassen. Der Weg der Angehörigen bleibt der aus
// U2-ADR-062-Nachtrag — Datei öffnen, dann steht der Hinweis passwortlos da.
// Geprüft wurde auch die naheliegende Milderung „intern zeigen, aber hinter Passwort": am
// Eintrittsschirm gibt es nur das Depot-Passwort (wer es hat, liest den Ort ohnehin im Depot)
// und das Fach-Passwort (genau das, dessen Ort der Hinweis nennt). Ein Hinweis hinter einem
// Passwort erreicht die Person nicht mehr, für die er geschrieben ist.
function _umschlagOhneKlartextHinweise(umschlag) {
  if (!umschlag || typeof umschlag !== 'object') return umschlag;
  const kopie = Object.assign({}, umschlag);
  delete kopie.angehoerigenOrt;
  return kopie;
}
/* Prüfen und Schreiben am internen Stand laufen nacheinander, nie ineinander: sonst läse eine Prüfung den eben geschriebenen Record,
   bevor die Marke dieses Fensters nachgezogen ist, und meldete einen Konflikt mit sich selbst. */
let _internZugriffKette = Promise.resolve();
function _internZugriff(fn) {
  const lauf = _internZugriffKette.then(fn);
  _internZugriffKette = lauf.catch(() => {});
  return lauf;
}
function internerStandKonflikt() {
  return _internZugriff(async () => speicherKonfliktModell(_internerStandErwartet, await zielStandIntern()));
}
/* SPEICHERWEG-UEBERSCHREIBT-ZWEITES-FENSTER (22.12.2026): die Konfliktprüfung sitzt am Schreiben selbst. Vorher prüfte nur
   depotInternSichern(); Passwortwechsel und Datei-Sicherung schrieben den internen Stand ungeprüft mit und löschten damit die Eingaben
   eines zweiten Fensters. Liefert die Zeitmarke, null (nichts zu schreiben) oder 'konflikt' (nichts geschrieben). Überschrieben wird nur
   mit ausdrücklichem `ueberschreiben`, nach einer Wahl der Person. Probe: tests/speichermeldung-nur-nach-schreiben.test.js. */
async function depotInIdbSichern(quelle, optionen) {
  if (imVorschau() || !VdCrypto.sitzungOffen() || !aktuelleDepotUUID) return null;   // kein Schlüssel/Vorschau → kein interner Stand
  const erwartetZuBeginn = _internerStandErwartet;
  const umschlag = await depotSerialisieren(_schreibQuelle(quelle));             // v3-Sechs-Felder-Umschlag (+notfallCache)
  _umschlagMerken(umschlag);   // U2-ADR-185 — s. Kommentar an depotHerunterladen()
  // Produktentscheidung 16.09.2026 (Stick-Mittelweg, Weg 1): der Ort-Hinweis geht NICHT in die
  // Browser-Kopie. In der DATEI bleibt er passwortlos lesbar, dafür ist er da (U2-ADR-062-Nachtrag:
  // Angehörige sollen ihn finden). Die interne Kopie liegt aber seit b0c99a1d auch auf FREMDEN
  // Rechnern — vom Stick geöffnet —, und dort stünde sonst ohne Passwort lesbar, wo bei dieser
  // Person ein zweites Passwort physisch liegt. Vor der Entscheidung gemessen (interner Bericht
  // browser-kopie-verschluesselt-messung-2026-09-16); Wächter: tests/browser-speicher-nur-verschluesselt.
  const umschlagFuerBrowser = _umschlagOhneKlartextHinweise(umschlag);
  const record = {
    id: aktuelleDepotUUID,
    cipherBlob: JSON.stringify(umschlagFuerBrowser),        // v3-Umschlag, ohne die Klartext-Hinweise
    gespeichert_am: new Date().toISOString(),               // Klartext-Metadatum, außerhalb der AAD
    produkt: _speicherProduktKennung(),                     // Produkt-Trennung (02.09.2026), s. Kommentar dort
  };
  const geschrieben = await _internZugriff(async () => {
    // Wurde inzwischen gesperrt oder ein anderes Depot geöffnet, gilt die Marke vom Beginn dieses Laufs, und die neue bleibt unberührt.
    const nochOffen = () => aktuelleDepotUUID === record.id;
    const erwartet = nochOffen() ? _internerStandErwartet : erwartetZuBeginn;
    const darf = (optionen && optionen.ueberschreiben) ? null : (ziel) => !speicherKonfliktModell(erwartet, ziel).konflikt;
    if ((await VdStore.setzen(record, darf)) === false) return false;
    if (nochOffen()) {
      _aktuellerStandGespeichertAm = record.gespeichert_am;   // Etappe 5: Stand trägt jetzt diese Marke
      _internerStandErwartet = record.gespeichert_am;
    }
    return true;
  });
  if (!geschrieben) return 'konflikt';
  persistAnfragen();                                        // Etappe 4: Eviction-Härtung (fire-and-forget)
  return record.gespeichert_am;
}

/* ── Die Browser-Kopie räumen, wenn die Datei auf dem Stick liegt ────────────────────────
   Produktentscheidung „Mittelweg" (16.09.2026): während der Arbeit still im Browser sichern,
   beim Schließen einmal auf den Stick, und DANN die Kopie räumen — damit auf einem fremden
   Rechner nichts bleibt. Drei Dinge, die dieses Modell trägt und die einzeln gemessen sind:

   (1) NUR die Stick-Ausgabe räumt. Eine heruntergeladene Datei auf dem EIGENEN Rechner behält
       ihre Kopie — sie ist seit dem Ort-Hinweis-Fix vollständig verschlüsselt.
   (2) Geräumt wird NUR nach einem bestätigten Schreibvorgang AUF DIE DATEI. Das ist allein `datei`
       (File System Access, `createWritable().close()` erfüllt — dieselbe Datei in place). Alles
       andere bestätigt höchstens, dass etwas die Anwendung VERLASSEN hat, nicht, dass es auf dem
       Stick liegt: ein `download` landet im Download-Ordner, und der Browser meldet dem Skript nie,
       ob und wohin (gemessen 02.09.: Firefox schreibt nicht auf den Stick); ein `geteilt` bestätigt
       nur die Übergabe an eine andere App — Mail, Notizen, Dateien —, nicht das Ziel. Safari teilt
       genau über diesen Weg. Für beide fragt die Anwendung nach, und erst ein Ja räumt.
       NACHTRAG 16.09.2026 (U2-ADR-415): `geteilt` stand zuerst unter den Bestätigungen. Korrigiert —
       eine Übergabe an „Notizen" hätte die einzige Kopie gelöscht, ohne dass je etwas auf dem Stick lag.
   (3) Scheitert das Schreiben, bleibt die Kopie. Sie ist dann der einzige Stand, den es gibt. */
const _RAEUMEN_BESTAETIGTE_WEGE = Object.freeze(['datei']);
// Wege, die etwas herausgegeben haben, ohne das Ziel zu kennen — geräumt wird nur nach Rückfrage.
const _RAEUMEN_NACH_RUECKFRAGE = Object.freeze({
  download: 'download-unbestaetigt',
  zielverlust: 'download-unbestaetigt',
  geteilt: 'teilen-unbestaetigt',
});
function browserKopieRaeumenModell(weg, optionen) {
  const o = optionen || {};
  const stick = (typeof o.stick === 'boolean') ? o.stick : stickWegGilt();
  const kopieDa = (typeof o.kopieDa === 'boolean') ? o.kopieDa : internerSpeicherModus();
  if (!stick) return { raeumen: false, rueckfrage: false, grund: 'keine-stick-ausgabe' };
  if (!kopieDa) return { raeumen: false, rueckfrage: false, grund: 'keine-browser-kopie' };
  if (_RAEUMEN_BESTAETIGTE_WEGE.includes(weg)) return { raeumen: true, rueckfrage: false, grund: 'schreiben-bestaetigt' };
  if (Object.prototype.hasOwnProperty.call(_RAEUMEN_NACH_RUECKFRAGE, weg)) {
    return o.nutzerinBestaetigt === true
      ? { raeumen: true, rueckfrage: false, grund: 'nutzerin-bestaetigt' }
      : { raeumen: false, rueckfrage: true, grund: _RAEUMEN_NACH_RUECKFRAGE[weg] };
  }
  return { raeumen: false, rueckfrage: false, grund: 'nicht-gesichert' };
}

/* Räumt GENAU den Record dieses Depots — nicht den Store. Im selben IndexedDB-Store können
   Depots liegen, die diese Nutzerin verwahrt (andere Produkte, weitere Anker); die gehen
   diesen Weg nichts an (s. _eigeneInterneListe/Produkt-Trennung). Liefert true, wenn danach
   wirklich nichts mehr von diesem Depot im Browser steht — nachgelesen, nicht angenommen. */
async function browserKopieRaeumen() {
  if (!aktuelleDepotUUID) return false;
  try {
    // Trägt der Record Eingaben eines anderen Fensters, bleibt er.
    const darf = (ziel) => !speicherKonfliktModell(_internerStandErwartet, ziel).konflikt;
    if ((await _internZugriff(() => VdStore.loeschen(aktuelleDepotUUID, darf))) === false) return false;
    const nach = await VdStore.holen(aktuelleDepotUUID);
    return nach == null;
  } catch (_) { return false; }   // best-effort: ein Fehlschlag darf das Schließen nie aufhalten
}
// ST1 (Code-Review vom 16.09.2026): benennt einen Räum-Fehlschlag, statt ihn
// stillschweigend zu verwerfen — stickSchliessenHinweis sagt der Bürgerin ausdrücklich zu, dass
// die Kopie gelöscht wird. best-effort bleibt: kein ui.toast in Testumgebungen ohne UI.
function _stickRaeumenFehlgeschlagenMelden() {
  try { if (typeof ui !== 'undefined' && ui.toast && STRINGS && STRINGS.stickRaeumenFehlgeschlagenHinweis) ui.toast(STRINGS.stickRaeumenFehlgeschlagenHinweis, 'info'); } catch (_) {}
}

// Metadaten des internen Stands (für Boot-Erkennung + Konflikt-Auflösung Etappe 5):
// { id, gespeichert_am, anzahl } des neuesten Anker-Records — oder null.
// Mit `uuid` der Stand genau dieses Depots: neben einer geöffneten Datei zählt nur er, nicht das neueste Depot auf dem Gerät.
async function internerStandMeta(uuid) {
  if (!internerSpeicherModus()) return null;
  let liste;
  try { liste = await _eigeneInterneListe(); } catch (_) { return null; }
  const record = uuid ? (liste || []).find((r) => r.id === uuid) : (liste || [])[0];
  if (!record) return null;
  return { id: record.id, gespeichert_am: record.gespeichert_am || null, anzahl: liste.length };
}
async function internerStandVorhanden() {
  const m = await internerStandMeta();
  return !!m;
}

// Lädt den internen Stand und entschlüsselt ihn mit dem Passwort. v3-only-Gate VOR
// depotLaden (LEGACY-Beschluss); depotLaden gated zusätzlich + entschlüsselt.
async function depotAusIdbLaden(password, uuid) {   // `uuid`: nur dieses Depot, sonst jedes, zu dem das Passwort passt
  const liste = (await _eigeneInterneListe()).filter((r) => !uuid || r.id === uuid);
  if (!liste || !liste.length) return null;                 // kein interner Stand
  _bereichsKatalogPflicht();                                // der Grund gilt für jeden Record, vor jedem Versuch
  /* JEDES Depot im Gerätespeicher bleibt über die Oberfläche erreichbar (19.09.2026, Befund „Doch neu anfangen versteckt
     das Depot“): auf einem geteilten Gerät kann jemand ohne Passwort neu anfangen und ein zweites Depot anlegen; früher
     öffnete der Sperrschirm nur den NEUESTEN Record, das Passwort der Inhaberin passte dort nicht, ihr Depot blieb
     verschlüsselt unerreichbar liegen. Jetzt: der Reihe nach, neuester zuerst, das erste Depot, zu dem das Passwort passt.
     Jeder Record hat sein eigenes PBKDF2-Salz — es gibt keine wiederholte Ableitung, die sich sparen ließe; der Lauf endet
     mit dem ersten Treffer. Ein falsches Passwort verrät nichts: derselbe Fehler wie zuvor, keine Kennung, kein Zähler in
     der Meldung (die Zahl der Ableitungen steckt allerdings in der Laufzeit). depotLaden setzt data/Session erst NACH
     gelungener Entschlüsselung — ein Fehlversuch hinterlässt kein halbgeladenes Depot. */
  /* IDB-FALSCHES-PASSWORT (04.11.2026): die Meldung folgt dem Grund, nicht der Reihenfolge der Records.
     (1) Passte das Passwort und scheiterte danach etwas (Migration, abgelaufenes Fach), gewinnt dieser Grund.
     (2) Scheiterte ein Record vor der Entschlüsselung und ein anderer an ihr, ist keiner der beiden Gründe sicher wahr
         (der beschädigte kann das eigene Depot sein): eigene Meldung, die beides nennt.
     (3) Sonst der eine Grund, den es gibt. */
  _idbGeoeffnetStand = null;
  let passtDanachGescheitert = null, vorEntschluesselung = null, anEntschluesselung = null;
  let neuester = true;   // der erste Durchlauf ist der neueste Record
  for (const record of liste) {
    const warNeuester = neuester;
    neuester = false;
    let umschlag;
    try { umschlag = JSON.parse(record.cipherBlob); }
    catch (e) { vorEntschluesselung = vorEntschluesselung || Object.assign(new Error('datei-defekt'), { code: 'datei-defekt' }); continue; }
    if (!umschlag || !KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) {
      vorEntschluesselung = vorEntschluesselung || Object.assign(new Error('krypto-fassung'), { code: 'krypto-fassung' });
      continue;
    }
    try { await depotLaden(umschlag, password); }           // setzt data + Session-Globals
    catch (e) {
      const c = e && e.code;
      if (c === 'fach-abgelaufen') passtDanachGescheitert = passtDanachGescheitert || e;
      else if (c === 'krypto-fassung' || c === 'datei-defekt') vorEntschluesselung = vorEntschluesselung || e;
      else anEntschluesselung = anEntschluesselung || e;
      continue;
    }
    _einstiegsmarke = 'interner-wiedereinstieg';   // Nachtrag 08.08.2026 — s. Definition bei fehlermeldungFuer()
    _aktuellerStandGespeichertAm = record.gespeichert_am || null;   // Etappe 5: interne Marke aus dem Record
    _internerStandErwartet = _aktuellerStandGespeichertAm;
    // Als eigene Datei gilt die mit diesem Stand und die zuletzt geschriebene: der Gerätestand ist oft neuer als die Datei am gemerkten Ort.
    _eigeneDateiMarken = [data && data.sicherungsStand && data.sicherungsStand.dateiMarke, await standMarkeFuer(_aktuellerStandGespeichertAm)];
    if (!warNeuester) _idbGeoeffnetStand = record.gespeichert_am || null;   // nicht das neueste: die Meldung nennt den Stand
    return umschlag;
  }
  if (passtDanachGescheitert) throw passtDanachGescheitert;
  if (vorEntschluesselung && anEntschluesselung) {
    const misch = new Error('passwort-oder-beschaedigt');
    misch.code = 'passwort-oder-beschaedigt';
    throw misch;
  }
  throw anEntschluesselung || vorEntschluesselung || new Error('kein-interner-stand');
}
// IDB-FALSCHES-PASSWORT: Stand des geöffneten Depots, wenn es nicht das neueste im Gerätespeicher war (sonst null).
var _idbGeoeffnetStand = null;
function idbGeoeffnetText() {
  const d = _idbGeoeffnetStand ? new Date(String(_idbGeoeffnetStand)) : null;
  if (!d || isNaN(d.getTime())) return STRINGS.geoeffnet;
  return STRINGS.idbGeoeffnetStand.replace('{datum}', datumKurzAnzeige(String(_idbGeoeffnetStand))).replace('{uhrzeit}', () => _uhrzeitNachRegel(d));
}

/* ── Persistenz-Dispatcher — Senke nach Modus ──────────────────────────────
   Gehosteter Modus (interner Speicher nutzbar): die bewussten Save-Punkte
   schreiben intern in IndexedDB (kein Dialog, keine neue Datei). Desktop-Datei-
   Modus (Erstklass): unverändert die `.vivodepot`-Datei (depotInDateiSichern).
   Die `.vivodepot`-Datei bleibt in beiden Modi als bewusster Export erreichbar
   („Sicherungskopie", dateiAusgeben) — Ebene 2 der Zwei-Ebenen-Persistenz.
   Sub-Kontext-Choreografie identisch zu depotInDateiSichern (Sub-Edits mit dem
   Sub-Key in den Anker-Umschlag versiegeln, dann den ANKER serialisieren). */
// Zwei überlappende Speicherläufe (Anlegen + Autosave) sahen beide "kein Stand" und schrieben 1 ms
// nacheinander; der dritte Konfliktcheck fand dann den Stempel des ZWEITEN Schreibens ungleich dem
// gemerkten des ersten und meldete "Speichern fehlgeschlagen" (Firefox unter Last, 2 von 16 Läufen).
// Läufe werden darum hintereinander gestellt, nie ineinander.
let _internSichernKette = Promise.resolve();
function depotInternSichern(optionen) {
  const lauf = _internSichernKette.then(() => _depotInternSichernLauf(optionen));
  _internSichernKette = lauf.catch(() => {});
  return lauf;
}
async function _depotInternSichernLauf(optionen) {
  const mark = _changeCount;
  if (_ankerNurLesen()) return 'nur-lesen';                             // Versionstor (neuere Fassung oder Migrationswurf)
  if (imVorschau()) { flowDepotAnlegen(); return 'vorschau'; }   // Umschau: kein Schreibrecht, Ausgabe heißt Depot anlegen (06.10.2026)
  if (!VdCrypto.sitzungOffen()) return 'kein-schluessel';            // Vorschau-Invariante / Architektur-4
  // ── Fixliste Nr. 1, Senke 2: hat ein anderes Fenster den internen Stand seit
  //    unserem Laden/Speichern überschrieben? Dann NICHT schreiben, sondern fragen.
  //    Ohne UI (Test/headless) wird ebenfalls nicht geschrieben — Schweigen ist hier
  //    die sichere Seite, nicht die bequeme.
  const konfliktFragen = (km) => {
    // U2-ADR-237: `still` (stiller Hintergrund-Save nach jeder Änderung) darf NIE den
    // interaktiven Konflikt-Dialog aufreißen — der würde bei jedem Feld aufpoppen, statt
    // einmal beim bewussten Sichern. Ein Konflikt bleibt im Hintergrund unaufgelöst und
    // sichtbar als vierter Zustand (Aufrufer markiert den Fehlschlag), statt automatisch
    // eine Seite zu wählen.
    if (!(optionen && optionen.still)) _speicherKonfliktFragen(km, false, (wahl) => (wahl === 'ueberschreiben'
      ? depotInternSichern({ ueberschreiben: true }) : depotInDateiSichern()));   // „Erst als Datei sichern" schreibt nur die Datei
    return 'konflikt';
  };
  if (!(optionen && optionen.ueberschreiben)) {
    let kmI;
    try { kmI = await internerStandKonflikt(); } catch (e) { markiereSpeichernFehlgeschlagen(e); return 'fehlgeschlagen'; }   // nicht lesbar: nicht schreiben
    if (kmI.konflikt) return konfliktFragen(kmI);
  }
  // Persistenz Stück 5 (Nachtrag 08.08.2026, Zug 2): dies ist im internen Modus der EINZIGE
  // Schreibversuch — anders als bei depotInDateiSichern() gibt es hier keine Datei als Rückfall.
  // Ein Fehlschlag markiert sich (vierter Zustand) und beendet die Funktion mit einem eigenen
  // Rückgabewert statt einer geworfenen Exception — kein Aufrufer braucht mehr ein eigenes
  // catch(_){}, um das sichtbar zu machen (Regel: kein bare catch auf einem Schreibpfad).
  //
  // Nachtrag (Auftrag „Erfolg ohne Wirkung", 08.08.2026, Zug 2) — depotInIdbSichern() hat einen
  // ZWEITEN Fehlschlagsweg neben der Exception: ein STILLER `return null` (kein Schlüssel/keine
  // Depot-UUID/Vorschau, s. dortige Vorbedingung). Der try/catch unten fängt nur den Wurf, nicht
  // dieses null — vorher lief der Rückgabewert unausgewertet ins Leere und die Funktion fiel
  // durch bis markiereGespeichert(): „Gespeichert", ohne dass irgendetwas in IndexedDB lag.
  if (imSubKontext()) {
    const anker = _ankerData;                                // vor dem Warten festgehalten
    await subDepotNeuVersiegeln(aktiverSubKontext);         // Sub-Edits (Sub-Key) → Anker-Umschlag
    // SUB-SICHERN-FENSTER (02.11.2026): der Anker wird übergeben, `data` bleibt beim Sub-Depot. Früher hing `data` für
    // die Dauer des Wartens am Anker; was in diesem Fenster geschrieben wurde, landete still im Anker
    // (tests/sub-sichern-fenster.test.js, dort auch der Wächter gegen jedes Umhängen von `data` auf den Anker).
    let _idbMarke;
    try { _idbMarke = await depotInIdbSichern(anker, optionen); }
    catch (_) { markiereSpeichernFehlgeschlagen(_); return 'fehlgeschlagen'; }
    if (_idbMarke === 'konflikt') return konfliktFragen(await internerStandKonflikt());
    if (_idbMarke === null) { markiereSpeichernFehlgeschlagen(); return 'fehlgeschlagen'; }
  } else {
    let _idbMarke;
    try { _idbMarke = await depotInIdbSichern(null, optionen); }
    catch (_) { markiereSpeichernFehlgeschlagen(_); return 'fehlgeschlagen'; }
    if (_idbMarke === 'konflikt') return konfliktFragen(await internerStandKonflikt());
    if (_idbMarke === null) { markiereSpeichernFehlgeschlagen(); return 'fehlgeschlagen'; }
  }
  markiereGespeichert(mark);
  // Nutzer-Rückmeldung v1.0-rc.501 (12.09.2026): der Toast hier lief inzwischen bei JEDER
  // Feldänderung, nicht mehr nur beim seltenen internen Save, wie es 09.08.2026 noch war — aus
  // Hinweis wurde Rauschen. Entfernt, nichts Neues dafür erfunden: die Topbar-Statuszeile
  // (saveStatusModell: „Auf diesem Gerät aktuell ✓“, ohne Sicherungskopie rot) zeigt den Zustandswechsel
  // bereits an, und exportErinnerungVielleichtZeigen() bleibt der gedrosselte Datei-Hinweis
  // (14-Tage-Schwelle, s. dort). STRINGS.saveStatusInternToast bleibt als Konstante stehen
  // (tests/s4-begriffsliste-wortlaut.test.js pinnt ihren Wortlaut), nur ohne Aufrufer mehr.
  exportErinnerungVielleichtZeigen();                       // Etappe 4: sanfter, nicht-blockierender Hinweis
  return 'intern';
}
async function depotPersistieren(optionen) {
  return internerSpeicherModus() ? depotInternSichern(optionen) : depotInDateiSichern();
}

/* ── D43 / U2-ADR-015 — Etappe 4: persist() + Eviction-Härtung ──────────────
   Interner Speicher kann unter Speicherdruck evakuiert werden. Zwei Milderungen:
   (1) navigator.storage.persist() einmal nach dem ersten Save anfragen (best-effort,
       NIE blockierend); (2) eine sanfte Erinnerung, gelegentlich eine `.vivodepot`-
       Sicherungskopie als Datei zu erstellen (Ebene 2) — so überlebt das Depot auch
       eine Eviction. Beides ist defensiv: lehnt der Browser ab, läuft die App normal weiter. */
var _persistAngefragt = false;
// Stück 4 (U2-ADR-031): Ergebnis von persist() EHRLICH auswerten und merken — true|false|null
// (null = noch nicht gefragt). false = abgelehnt ODER nicht verfügbar (z. B. iOS-Safari hat oft
// keine storage.persist-API). Wird für die Gefährdungs-Einstufung genutzt (still an die Datei gekoppelt).
var _persistGewaehrt = null;
function hatPersistApi() {
  try { return typeof navigator !== 'undefined' && !!navigator && !!navigator.storage && typeof navigator.storage.persist === 'function'; } catch (_) { return false; }
}
/* WELCHER BROWSER FRAGT (Abnahme 28.09.2026): Firefox fragt „Daten im dauerhaften Speicher speichern?“ ohne Vorwarnung;
   Chrome gewährt oder verweigert still, Safari fragt nicht. Keine Schnittstelle unterscheidet das: gemessen am 30.09.2026
   (tools/persist-frage-messen.js, Chromium 151 / Firefox 153 / WebKit 26.5) melden Chromium und Firefox beide
   permissions.query('persistent-storage') = „prompt“ und storage.persisted() = false, WebKit wirft. Darum die
   Motor-Erkennung: nur Gecko kennt -moz-appearance. Trifft sie nicht, steht der Satz trotzdem dauerhaft in den
   Einstellungen unter „Sichern & Wiederherstellen“ — das ist die Grundlage für jeden Browser, die Vorwarnung nur Zugabe. */
function _browserFragtNachDauerspeicher(css) {
  const c = (css !== undefined) ? css : (typeof CSS !== 'undefined' ? CSS : null);
  try { return !!(c && typeof c.supports === 'function' && c.supports('-moz-appearance', 'none')); } catch (_) { return false; }
}
function _persistVorwarnungZeigen(istDauerhaft, fragt) {
  return !istDauerhaft && !!fragt;
}
/* Sicherungskopie als Datei — EIN Weg für beide Knöpfe (Kopfzeilen-Menü und „Sichern & Wiederherstellen“ in den
   Einstellungen, 30.09.2026). Probe, dass beide ihn rufen: tests/speicher-vorwarnung.test.js. */
function sicherungskopieErstellen() {
  bearbeitungSpeichern();
  // Sofortiges Signal beim Klick, nicht erst nach dem Download: der Download selbst
  // meldet sich dem Skript nie zuverlässig zurück (S16, ehrlich), darum ist "wird
  // erstellt" die einzige Zusage, die dieser Klick sofort geben kann.
  try { if (typeof ui !== 'undefined' && ui.toast) ui.toast(sicherungskopieToastText(), 'info'); } catch (_) {}
  // Gibt das Versprechen zurück (12.11.2026), damit die Übersicht ihre Zeile nach der Sicherungskopie neu zeichnen kann.
  return depotInDateiSichern().catch(markiereSpeichernFehlgeschlagen);
}

function persistAnfragen() {
  if (_persistAngefragt) return Promise.resolve(_persistGewaehrt === true);
  _persistAngefragt = true;
  if (hatPersistApi()) {
    try {
      if (_browserFragtNachDauerspeicher()) {
        const schon = (typeof navigator.storage.persisted === 'function') ? navigator.storage.persisted() : false;
        return Promise.resolve(schon)
          .then(function (istDauerhaft) {
            if (_persistVorwarnungZeigen(istDauerhaft, true)) { try { ui.toast(STRINGS.speicherPersistVorwarnung, 'info'); } catch (_) {} }
            return navigator.storage.persist();
          })
          .then(function (ok) { _persistGewaehrt = !!ok; return _persistGewaehrt; })
          .catch(function () { _persistGewaehrt = false; return false; });
      }
      return Promise.resolve(navigator.storage.persist())
        .then(function (ok) { _persistGewaehrt = !!ok; return _persistGewaehrt; })
        .catch(function () { _persistGewaehrt = false; return false; });
    } catch (_) { /* best-effort, nie blockierend */ }
  }
  _persistGewaehrt = false;   // persist() nicht verfügbar → nicht gewährt (für die Risiko-Einstufung)
  return Promise.resolve(false);
}
// Höheres Verlust-Risiko: interner Cache-Modus, NICHT als App installiert, persist NICHT gewährt.
// Diese Nutzerin ist eviction-gefährdet → die Datei-Schiene wird bestimmter (kein neuer Alarm, Stück-4 1=a).
function erhoehtesVerlustRisiko() {
  return internerSpeicherModus() && !istStandaloneWebApp() && _persistGewaehrt !== true;
}
// iOS-Safari, NICHT als App installiert? (navigator.standalone ist iOS-Safari-eigen — Feature-Detektion,
// kein UA-Sniffing; === false heißt „auf iOS, aber nicht vom Home-Bildschirm geöffnet".)
function iosNichtInstalliert() {
  try { return typeof navigator !== 'undefined' && !!navigator && ('standalone' in navigator) && navigator.standalone === false && _handgeraet(); } catch (_) { return false; }
}
/* Handgerät oder Schreibtisch? (Befund SAFARI-ERKENNUNG-TRIFFT-SCHREIBTISCH-WEBKIT, 13.10.2026): navigator.standalone trägt auch
   Safari am Mac (gemessen 12.10.2026 an Safari 27.0: Feld vorhanden und false, maxTouchPoints 0) und Playwright-WebKit am Schreibtisch;
   allein reicht es nicht für „iPhone oder iPad“. Ein Handgerät hat Berührungspunkte: maxTouchPoints > 0, oder einen groben Zeiger
   (pointer: coarse). iPadOS im Desktop-Modus meldet einen Mac-Browser und trägt trotzdem Berührungspunkte, bleibt also ein iPad. Eine
   Fähigkeit, kein UA-Muster (U2-ADR-097 §12). */
function _handgeraet() {
  try {
    if (navigator.maxTouchPoints > 0) return true;
    return !!window.matchMedia('(pointer:coarse)').matches;   // ohne navigator/matchMedia wirft es, der Fang liefert false
  } catch (_) { return false; }
}
/* WebKit im Tab mit Räumungsfrist (06.10.2026, Safari-Lücke, Nachtrag U2-ADR-219): WebKit löscht allen Skript-Speicher einer
   Seite nach sieben Tagen ohne Besuch (webkit.org/tracking-prevention, „7-Day Cap on All Script-Writeable Storage“); vom
   iOS-Home-Bildschirm geöffnet gilt das nicht. Erkannt wird die Engine an einer Fähigkeit, nicht am Namen (kein UA-Muster,
   U2-ADR-097 §12): nur WebKit kennt das Systemschrift-Schlüsselwort -apple-system-body (gemessen an den Engines Chromium,
   Gecko, WebKit, 06.10.2026). Gewährter Dauerspeicher hebt die Einstufung auf. */
function _webkitEngine(css) {
  const c = (css !== undefined) ? css : (typeof CSS !== 'undefined' ? CSS : null);
  try { return !!(c && typeof c.supports === 'function' && c.supports('font', '-apple-system-body')); } catch (_) { return false; }
}
function webkitTabMitFrist() {
  return internerSpeicherModus() && !istStandaloneWebApp() && _persistGewaehrt !== true && (iosNichtInstalliert() || _webkitEngine());
}
// Stück 4 (2=b): einmal pro Sitzung, nach dem Onboarding — auf iOS-Safari (nicht installiert) bei erhöhtem
// Risiko ein dezenter, wegklickbarer Hinweis MIT konkretem Handgriff. Auslöser ist „nicht installiert"
// (nicht „erster Save"). Die installierte Home-Bildschirm-PWA ist auf iOS von der 7-Tage-Räumung
// ausgenommen → dort der einzige echte Persistenz-Hebel.
var _iosInstallHinweisGezeigt = false;
// Auftrag (12.09.2026), Folge davon dass `internerSpeicherModus()` jetzt auch unter
// `file://` gelten kann: `erhoehtesVerlustRisiko()` wird DORT erstmals wahr (richtig so — das
// Browser-Profil ist unter `file://` erst recht der einzige Ort). Der Home-Bildschirm-Hinweis
// wäre dort aber FALSCH — eine lokal geöffnete Datei lässt sich nicht "zum Home-Bildschirm
// hinzufügen" (das braucht eine gehostete, installierbare Web-App). Der zutreffende Hinweis
// unter `file://` ist die Sicherungskopie (exportErinnerungVielleichtZeigen(), gespeist aus
// demselben erhoehtesVerlustRisiko()) — dieser Hinweis hier bleibt darum dem gehosteten Fall
// vorbehalten.
function iosInstallHinweisNoetig() {
  return !_iosInstallHinweisGezeigt && !_istDateiHerkunft() && iosNichtInstalliert() && erhoehtesVerlustRisiko();
}
function iosInstallHinweisVielleichtZeigen() {
  if (!iosInstallHinweisNoetig()) return false;
  _iosInstallHinweisGezeigt = true;
  try { if (typeof ui !== 'undefined' && ui.toast && STRINGS && STRINGS.iosInstallHinweis) ui.toast(STRINGS.iosInstallHinweis, 'info'); } catch (_) {}
  return true;
}
// U2-ADR-219 (02.09.2026, Auftrag): geprüft, ob dieser Hinweis auf Android und
// Schreibtisch-Safari denselben Handgriff bekommen sollte, mit je eigener Erkennung.
// VERWORFEN — beide bräuchten UA-Sniffing (kein Feature-Flag-Äquivalent zu
// navigator.standalone existiert dort), das U2-ADR-097 §12 ausnahmslos verbietet. Die
// Wiedererkennungs-Zusicherung wiegt höher als der spezifischere Hinweis — zumal die
// Auskunft, die er trüge, ohnehin plattformunabhängig gilt (s. exportErinnerungVielleichtZeigen()
// unten, gespeist aus dem echten Sicherungsstand, U2-ADR-211). Wortlaut-Entwürfe und
// vollständige Begründung: ADR U2-ADR-219.
// Echte Sitzung etabliert (nach Onboarding/Entsperren, nicht in der Vorschau): persist() FRÜH anfragen
// (damit das Ergebnis für Einstufung/Nudge bereitsteht) + den iOS-Install-Hinweis einmal anbieten.
// Idempotent über die Guards (_persistAngefragt, _iosInstallHinweisGezeigt).
function sitzungEtablieren() {
  if (imVorschau() || !data || !VdCrypto.sitzungOffen()) return;
  try { persistAnfragen(); } catch (_) {}
  try { iosInstallHinweisVielleichtZeigen(); } catch (_) {}
}

var EXPORT_ERINNERUNG_SCHWELLE_TAGE = productInterval('backupReminderDays');
var _exportErinnerungGezeigt = false;
// GL C02 (03.11.2026): der Speicher-Hinweis lag beim Anlegen über dem offenen Dialog. Während der Anlege-Kette wartet er
// bis „Fertig“ (oder „Später einrichten“); sonst wartet er, bis kein Dialog mehr offen ist. Seit 12.11.2026 ist er keine
// Meldung mehr, sondern der Zustand im Kopf (s. exportErinnerungVielleichtZeigen).
var _exportErinnerungAufschub = false;
var _exportErinnerungAusstehend = false;
function exportErinnerungAufschieben() { _exportErinnerungAufschub = true; }
function exportErinnerungFreigeben() {
  _exportErinnerungAufschub = false;
  if (!_exportErinnerungAusstehend) return;
  _exportErinnerungAusstehend = false;
  exportErinnerungVielleichtZeigen();
}

// U2-ADR-211: Reines Modell (sync, testbar): Ist eine Sicherungskopie-Erinnerung fällig, und
// was ist der tatsächliche, PERSISTIERTE Sicherungsstand (data.sicherungsStand)? Vorher stand
// hier eine reine Arbeitsspeicher-Variable, die bei jedem Sitzungsstart neu bei null begann —
// die Erinnerung konnte darum eine Bürgerin, die gestern gesichert hatte, nicht von einer
// unterscheiden, die es nie getan hatte. `data.sicherungsStand` fehlt an jedem heute
// bestehenden Depot (Migrationsstufe, additiv) — genau dieser Fall (kein Objekt, kein Feld)
// muss sauber als "unbekannt" gelten, nicht als Fehler; das ist die Gegenprobe zu diesem ADR.
/* Der Satz am Stand, solange keine Sicherungskopie bestätigt ist: „noch keine“, nach einem unbestätigten Download sein Datum mit der
   Bitte, den Download-Ordner zu prüfen. Eine Quelle für das Blatt am Speicherstatus und die Zeile auf der Übersicht. */
function sicherungskopieStandSatz(ohneKopie) {
  if (!_letzterDownloadIso) return ohneKopie;
  return String(STRINGS.sicherungskopieHeruntergeladen).replace('{datum}', () => datumKurzAnzeige(_letzterDownloadIso));
}
/* Der Sicherungsstand des Depots, das als Datei geschrieben wird: im Sub-Kontext der des Anker-Depots, denn dorthin schreibt
   markiereAlsDateiGesichert (SUB-SICHERN-FENSTER). Aus `data` gelesen, fehlte er dort immer, und die Anzeige im Kopf stünde auch nach
   einer Sicherungskopie auf „Nicht gesichert“. Probe: tests/speicherstatus-rot-ohne-sicherungskopie.test.js. */
function _sicherungsStandDesDepots() {
  const depot = ankerDaten();
  return (depot && depot.sicherungsStand && typeof depot.sicherungsStand === 'object') ? depot.sicherungsStand : null;
}
function exportErinnerungModell(jetzt) {
  var d = (jetzt && typeof jetzt.getTime === 'function' && !isNaN(jetzt)) ? jetzt : new Date();
  var stand = _sicherungsStandDesDepots();
  var jeExportiert = !!(stand && typeof stand.letzteDateiIso === 'string' && stand.letzteDateiIso);
  var tageHer = null;
  if (jeExportiert) {
    var t = Date.parse(stand.letzteDateiIso);
    if (!isNaN(t)) tageHer = Math.floor((d.getTime() - t) / 86400000);
  }
  var aenderungenSeither = (jeExportiert && typeof stand.aenderungenDanach === 'number') ? stand.aenderungenDanach : null;
  // Safari-Lücke (06.10.2026, Nachtrag U2-ADR-211): auf WebKit im Tab räumt der Browser nach sieben Tagen ohne Besuch. Dort ist die
  // Erinnerung fällig, sobald seit der letzten Datei etwas geändert wurde — beim nächsten Besuch, nicht erst nach der Schwelle.
  var webkitFrist = webkitTabMitFrist();
  var faellig = internerSpeicherModus()
    && (!jeExportiert || (tageHer != null && tageHer >= EXPORT_ERINNERUNG_SCHWELLE_TAGE)
      || (webkitFrist && aenderungenSeither != null && aenderungenSeither > 0));
  // Nachtrag U2-ADR-211 (12.11.2026): die eine Bedingung für den Zustand „Sicherungskopie: noch keine“ — im Blatt am Speicherstatus
  // (speicherWarnBlattOeffnen) und als Zeile auf der Übersicht (renderErledigen). Nicht an zweiter Stelle neu formulieren.
  return {
    faellig: faellig, jeExportiert: jeExportiert, tageHer: tageHer,
    schwelleTage: EXPORT_ERINNERUNG_SCHWELLE_TAGE, aenderungenSeither: aenderungenSeither, webkitFrist: webkitFrist,
    ohneSicherungskopie: faellig && !jeExportiert,
  };
}

/* Der Satz zur fälligen Sicherungs-Erinnerung (Quelle für das Blatt hinter dem Info-Zeichen im Kopf, Muster 27 und 26). U2-ADR-211: liegt ein echter,
   persistierter Sicherungsstand vor (jeExportiert), sagt der Satz einen ZUSTAND statt einer Frist — „vor X Tagen, N Änderungen seither“ statt
   „bitte ab und zu sichern“. Ohne Stand (kein bisheriges Depot, oder ein Depot von vor diesem ADR) bleibt der alte, unbedingte Satz — er trifft
   dort ohnehin zu. Stück 4 (1=a): bei erhöhtem Verlust-Risiko (persist nicht gewährt, nicht installiert) derselbe Nudge mit schärferem Wortlaut. */
function exportErinnerungText(m) {
  if (m.webkitFrist && m.jeExportiert && m.aenderungenSeither > 0 && STRINGS.exportErinnerungWebkit) {
    // Safari-Lücke (06.10.2026): ruhig, mit dem Zustand und der einen Handlung — die Datei ist hier der dauerhafte Ort.
    return String(STRINGS.exportErinnerungWebkit).replace('{aenderungen}', String(m.aenderungenSeither));
  }
  if (m.jeExportiert && m.tageHer != null && m.aenderungenSeither != null && STRINGS.exportErinnerungZustand) {
    return String(STRINGS.exportErinnerungZustand).replace('{tage}', String(m.tageHer)).replace('{aenderungen}', String(m.aenderungenSeither));
  }
  return (typeof erhoehtesVerlustRisiko === 'function' && erhoehtesVerlustRisiko() && STRINGS.exportErinnerungRisiko)
    ? STRINGS.exportErinnerungRisiko : STRINGS.exportErinnerung;
}
// Der Satz, solange die Erinnerung fällig ist; sonst null. Der Kopf zeigt dann das Info-Zeichen neben dem Speicherstatus (renderSaveStatus).
function exportErinnerungHinweisText() {
  var m = exportErinnerungModell();
  return m.faellig ? (exportErinnerungText(m) || null) : null;
}
// C16 (Abnahme v998, Bedienmuster 27 und 33): der lange Satz steht nicht als Meldung über dem Inhalt. Er steht im Blatt der roten Speicheranzeige
// (speicherWarnBlattOeffnen): ein Blatt am Auslöser, kein Dialog. Ein eigenes Info-Zeichen daneben gibt es nicht; im roten Zustand steht ein Warnzeichen.
/* Was das Warnblatt unter dem Titel nennt: den Stand der Sicherungskopie und, wo sie fehlt oder fällig ist, den ganzen Satz der Erinnerung.
   Ein bekannter Zeitpunkt steht als Stand; ohne Sicherungskopie heißt er „noch keine“ (U2-ADR-211). */
function speicherWarnBlattTexte(m) {
  if (m.zustand !== 'keine-datei') return { stand: '', satz: '' };
  var zuletzt = saveStatusKeineDateiTexte().satz;
  if (!m.kopieFehlt) return { stand: '', satz: zuletzt };
  return { stand: exportErinnerungModell().ohneSicherungskopie ? sicherungskopieStandSatz(STRINGS.sicherungskopieNochKeine) : zuletzt, satz: exportErinnerungHinweisText() || '' };
}
/* Warnblatt am gekappten Speicherstatus (Befund SPEICHERSTATUS-WARNUNG-ROT, 18.11.2026): nennt den Text, den das Dreieck allein nicht trägt,
   und bietet die Aktion des Knopfs an. Ein Blatt am Auslöser, kein Dialog. Probe: tests/e2e/speicherstatus-warnung-rot.spec.js. */
var speicherWarnBlatt = null;
function speicherWarnBlattOeffnen(knopf, text, label, aktion, texte) {
  var b = speicherWarnBlatt;
  if (!b) {
    b = document.createElement('div');
    b.className = 'infoblatt tb-save-blatt';
    b.id = 'tb-save-warn-blatt';
    b.setAttribute('role', 'dialog');
    b.hidden = true;
    b._titel = document.createElement('p');
    b._titel.className = 'infoblatt-titel';
    b._stand = document.createElement('p');
    b._satz = document.createElement('p');
    b._aktion = document.createElement('button');
    b._aktion.type = 'button';
    b._aktion.className = 'btn';
    // Der zweite Knopf schließt nur; das rote Zeichen bleibt stehen. Darum leise und „Später“, nicht „Verstanden“ (Entscheidung 19.11.2026).
    b._ok = document.createElement('button');
    b._ok.type = 'button';
    b._ok.className = 'btn-text';
    var zeile = document.createElement('div');
    zeile.className = 'tb-save-blatt-aktionen';
    zeile.appendChild(b._aktion); zeile.appendChild(b._ok);
    b.appendChild(b._titel); b.appendChild(b._stand); b.appendChild(b._satz); b.appendChild(zeile);
    var leiste = (knopf.closest && knopf.closest('.topbar')) || knopf.parentNode;
    if (leiste && leiste.appendChild) leiste.appendChild(b);
    b._leiste = leiste;
    speicherWarnBlatt = b;
    b._zu = function () { b.hidden = true; if (b._knopf) { b._knopf.setAttribute('aria-expanded', 'false'); b._knopf.focus(); } };
    b._ok.addEventListener('click', function () { b._zu(); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); b._zu(); } });
  }
  b._knopf = knopf;
  knopf.setAttribute('aria-controls', b.id);
  b._titel.textContent = text;
  b._stand.textContent = texte.stand;
  b._stand.hidden = !texte.stand;
  b._satz.textContent = texte.satz;
  b._satz.hidden = !texte.satz;
  b._aktion.textContent = label;
  b._aktion.onclick = function () { b.hidden = true; knopf.setAttribute('aria-expanded', 'false'); aktion(); };
  b._ok.textContent = STRINGS.saveWarnSpaeter;
  var offen = b.hidden;
  b.hidden = !offen;
  knopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
  if (offen && b._leiste && b._leiste.getBoundingClientRect && knopf.getBoundingClientRect) {
    var r = knopf.getBoundingClientRect(), e = b._leiste.getBoundingClientRect();
    b.style.left = Math.round(Math.max(uiMeasure('bubbleEdge'), Math.min(r.right - e.left - b.offsetWidth + uiMeasure('bubbleInset'), (b._leiste.clientWidth || Infinity) - b.offsetWidth - uiMeasure('bubbleEdge')))) + 'px';
  }
  if (offen) b._ok.focus();
}

// Einmal pro Sitzung, sanft und nicht-blockierend. Die Mechanik (Fälligkeit + Einmal-Anzeige) ist das Tragende.
// 12.11.2026 (Abnahme Privatversion, „Meldungen, die beunruhigen“): keine Meldung mehr. „Ihre Datei ist nicht aktuell“ erschien
// direkt nach dem Anlegen, obwohl nichts veraltet war und nichts sofort zu tun ist. Der Zustand steht im Kopf: die rote
// Speicheranzeige öffnet das Blatt mit „Sicherungskopie: noch keine“ und dem Knopf „Sicherungskopie erstellen“ (speicherWarnBlattOeffnen).
// Probe: tests/meldungen-zustand-naechster-schritt.test.js.
/* DATEI-OHNE-CODE (27.11.2026, Bestand zu WHC-ANLEGEN-DATEI-OHNE-CODE, seit v1.0.922): im WebKit-Tab ist ein Code eingerichtet, aber
   die zuletzt abgelegte Datei entstand davor oder es ist kein Zeitpunkt bekannt. Dann öffnet der Code die Datei nicht. Die Anwendung
   sagt es einmal je Sitzung deutlich (Dialog mit Knopf) und danach im Speicherstatus, bis eine neue Datei bestätigt abgelegt ist. */
function dateiOhneCodeFaellig() {
  if (!(internerSpeicherModus() && webkitTabMitFrist() && whcHuelleVorhanden())) return false;
  const st = _sicherungsStandDesDepots();
  return !(st && st.whcInDatei === true);
}
// Der Merker aus markiereAlsDateiGesichert fällt, sobald ein neuer Code eingerichtet ist (der Code lebt nur im Dialog, nie in data).
function _dateiTraegtCodeNicht() {
  const stand = _sicherungsStandDesDepots();
  if (stand) stand.whcInDatei = false;
}
var _dateiOhneCodeGezeigt = false;
function dateiOhneCodeHinweisVielleichtZeigen() {
  if (_dateiOhneCodeGezeigt || !dateiOhneCodeFaellig()) return false;
  _dateiOhneCodeGezeigt = true;
  const zeigen = () => {
    if (typeof ui === 'undefined' || !ui.modal || !dateiOhneCodeFaellig()) return;
    ui.modal({
      titel: STRINGS.dateiOhneCodeTitel,
      koerperHTML: '<p class="modal-text" id="datei-ohne-code">' + escapeHTML(STRINGS.dateiOhneCodeText) + '</p>',
      primaerLabel: STRINGS.dateiOhneCodeKnopf,
      onPrimaer: (schliessen) => { schliessen(); try { sicherungskopieErstellen(); } catch (_) {} },
      zweitAktion: { label: STRINGS.nfbSpaeter, handler: (schliessen) => schliessen() },
      ohneAbbrechen: true, beimSchliessen: 'zweit',
    });
  };
  if (typeof _wennDialogFrei === 'function') _wennDialogFrei('datei-ohne-code-hinweis', zeigen); else zeigen();
  return true;
}
function exportErinnerungVielleichtZeigen() {
  if (dateiOhneCodeHinweisVielleichtZeigen()) return true;   // der deutlichere Hinweis geht vor; der Status bleibt danach
  if (_exportErinnerungGezeigt) return false;
  var m = exportErinnerungModell();
  if (!m.faellig) return false;
  if (_exportErinnerungAufschub) { _exportErinnerungAusstehend = true; return false; }
  _exportErinnerungGezeigt = true;
  const zeigen = () => {
    try { renderSaveStatus(); } catch (_) { /* Hinweis ist optional, nie blockierend */ }
  };
  // Nie über einem offenen Dialog: die Reihe der Einmal-Dialoge holt ihn beim nächsten Schließen nach.
  if (typeof _wennDialogFrei === 'function') _wennDialogFrei('export-erinnerung-hinweis', zeigen); else zeigen();
  return true;
}

/* ── D43 / U2-ADR-015 — Etappe 5: Konflikt-Auflösung (interner Stand vs. Datei) ──
   GRUNDREGEL: KEIN Auto-Gewinner. Das System entscheidet nie über die Daten der
   Bürgerin — es fragt nur, und nur bei ECHTEM Konflikt. Vergleich über die
   KLARTEXT-Zeitmarke `gespeichert_am` (kein Entschlüsseln nötig); Datei und IDB
   tragen sie identisch als Geschwisterfeld neben dem Chiffrat, NIE in der AAD. */

// Zeitmarke der gerade im Speicher liegenden Daten (Klartext) — speist Datei-Export
// (gleiche Marke wie der interne Stand → Boot erkennt „gleich") und die Konflikt-Erkennung.
var _aktuellerStandGespeichertAm = null;
// v860: die Marken der Datei, die dieses Fenster zuletzt geöffnet oder geschrieben hat; die erste geht als `dateiMarke` in den Sicherungsstand
var _eigeneDateiMarken = [];
const _DATEI_OHNE_MARKE = 'ohne-marke';
/* Die Marke des internen Stands, den DIESES Fenster zuletzt gelesen oder geschrieben hat. Eigene Marke, weil `_aktuellerStandGespeichertAm`
   auch beim Schreiben einer Datei wandert: danach sähe der eigene interne Stand fremd aus oder ein fremder eigen. null heißt: unbekannt.
   Liegt dann ein Stand auf dem Gerät, ist das ein Konflikt, nie ein erstes Speichern (speicherKonfliktModell). */
var _internerStandErwartet = null;
/* Beim Öffnen: Trägt das Geöffnete denselben Stand wie der Record auf dem Gerät, gilt dessen Marke. Derselbe Stand ist der Record selbst
   (Öffnen vom Gerät) oder eine Datei mit seiner Marke. `adressKey` kommt vom Öffnen mit dem Code, wo die Sitzung schon neu ist. */
async function _internMarkeNachOeffnen(umschlag, adressKey) {
  _internerStandErwartet = null;
  if (!internerSpeicherModus()) return;
  try {
    const record = await _internZugriff(() => zielStandIntern(umschlag.depotUUID));
    if (!record) return;
    const zeit = record.gespeichert_am;
    if (record.cipherBlob === JSON.stringify(_umschlagOhneKlartextHinweise(umschlag))
      || _zielGleicherStand(umschlag, zeit, adressKey ? await VdCrypto.feldAdresse(adressKey, 'stand:' + zeit) : await standMarkeFuer(zeit))) _internerStandErwartet = zeit;
  } catch (_) { /* nicht lesbar: die Marke bleibt unbekannt, das nächste Schreiben fragt */ }
}

// „DD.MM.JJJJ, HH:MM Uhr" aus ISO — deterministisch aus den ISO-Bestandteilen
// (kein Zeitzonen-Wackeln). null bei fehlender/ungültiger Marke → Dialog zeigt „unbekannt".
function _konfliktZeitLesbar(iso) {
  // `gespeichert_am` ist ein VOLLER UTC-Zeitstempel (`new Date().toISOString()`, :7234).
  // Geschnitten zeigte dieser Dialog die UTC-Uhrzeit — und er ist genau der Ort, an dem
  // die Buergerin zwei Staende NACH DER UHRZEIT vergleicht, um einen zu verwerfen.
  // Um 00:30 Ortszeit stand hier „27.07.2026, 22:30 Uhr" fuer etwas eben Gespeichertes.
  // Darum: parsen und LOKAL formatieren (Posten 21).
  // Seit 05.10.2026 über die Formatstelle: Datum nach der Regel, „Uhr" aus dem Sprachmodul.
  return zeitpunktAnzeigen(iso);
}

// Reines Modell (sync, testbar): liegt ein echter Konflikt vor?
//   internMeta    = { gespeichert_am } | null   (aus internerStandMeta)
//   dateiUmschlag = geparstes Datei-JSON (mit/ohne gespeichert_am) | null
// Gleiche Zeitmarke → derselbe Stand → KEIN Dialog. Unterschiedlich → Konflikt.
/* Die Stand-Marke der Datei (v860, U2-ADR-464, Befund HUELLEN-METADATEN). Bis v859 trug die Datei `gespeichert_am` im Klartext —
   den Zeitpunkt des Speicherns, lesbar für jeden Anbieter, bei dem sie liegt. Die Konflikterkennung braucht aber nur
   „derselbe Stand oder nicht", und das ohne zu entschlüsseln. Darum trägt die Datei jetzt `stand_marke`: ein HMAC des
   Zeitpunkts mit dem Adress-Schlüssel dieses Depots (VdCrypto.feldAdresse). Gleich bei gleichem Stand; ohne den
   Schlüssel nicht auf eine Zeit zurückzurechnen. Den Zeitpunkt selbst kennt nur der Gerätespeicher; nach dem Öffnen
   einer Datei gilt ihre Marke als erwarteter Stand (`_eigeneDateiMarken`). Eine Datei einer älteren Fassung trägt weiter
   `gespeichert_am` und wird so gelesen wie bisher. */
async function standMarkeFuer(ts) {
  if (typeof ts !== 'string' || !ts || !aktuelleDepotSalt || !aktuelleDepotUUID) return null;
  try {
    const adressKey = await VdCrypto.adressKey(aktuelleDepotSalt, aktuelleDepotUUID);
    return await VdCrypto.feldAdresse(adressKey, 'stand:' + ts);
  } catch (_) { return null; }   // keine offene Sitzung: keine Marke, der Vergleich fällt auf „unbekannt"
}
// Die Marke, an der eine Datei wiedererkannt wird: die Stand-Marke, bei einer älteren Datei ihre Zeit, sonst dass sie keine trägt.
function _dateiMarkeAus(datei) {
  if (datei && typeof datei.stand_marke === 'string') return datei.stand_marke;
  return (datei && typeof datei.gespeichert_am === 'string' && datei.gespeichert_am) || _DATEI_OHNE_MARKE;
}
// Ob ein Ziel (Datei-Umschlag oder Record) denselben Stand trägt: über die Marke, sonst (ältere Datei) über die Zeit. `marke`: eine oder mehrere.
function _zielGleicherStand(ziel, ts, marke) {
  if (!ziel) return false;
  const eigene = _dateiMarkeAus(ziel);
  if ([].concat(marke || []).includes(eigene)) return true;
  return typeof ziel.stand_marke !== 'string' && !!ts && eigene === ts;
}
function standKonfliktModell(internMeta, dateiUmschlag, internMarke) {
  var internTs = (internMeta && internMeta.gespeichert_am) || null;
  var dateiTs = (dateiUmschlag && typeof dateiUmschlag.gespeichert_am === 'string') ? dateiUmschlag.gespeichert_am : null;
  if (!internMeta) return { konflikt: false, grund: 'nur-datei' };
  if (!dateiUmschlag) return { konflikt: false, grund: 'nur-intern' };
  if (_zielGleicherStand(dateiUmschlag, internTs, internMarke)) return { konflikt: false, grund: 'gleich' };
  return {
    konflikt: true,
    internTs: internTs, dateiTs: dateiTs,
    internLesbar: _konfliktZeitLesbar(internTs),
    dateiLesbar: _konfliktZeitLesbar(dateiTs),   // null → „Datei-Datum unbekannt"
  };
}

// Der interne Stand neben einem anderen Weg (Datei, Passwortwechsel, Wahl im Stand-Konflikt). Scheitert er oder trägt der Record den Stand
// eines anderen Fensters, wird nichts überschrieben und der Fehlschlag steht im Kopf. true = geschrieben.
async function _internMitschreiben(quelle, optionen) {
  try {
    const marke = await depotInIdbSichern(quelle, optionen);
    if (marke && marke !== 'konflikt') return true;
    markiereSpeichernFehlgeschlagen();
  } catch (_) { markiereSpeichernFehlgeschlagen(_); }
  return false;
}

// Wahl „Stand auf dem Gerät": der interne Stand wird (wieder) der Wahrheit. Die Datei
// wird NICHT importiert und NICHT überschrieben — sie bleibt unangetastet Datei.
async function konfliktWaehleGeraet(password) {
  return depotAusIdbLaden(password, aktuelleDepotUUID);   // der Stand des geöffneten Depots → data; IDB unverändert; Datei unberührt
}

// Wahl „Aus der Datei": der Datei-Inhalt wird der neue interne Stand (IDB überschrieben).
// Die Datei selbst wird NUR gelesen, nie verändert (kein stilles Überschreiben der Datei).
async function konfliktWaehleDatei(dateiUmschlag, password) {
  await depotLaden(dateiUmschlag, password);   // Datei → data + Session
  _einstiegsmarke = 'anker-datei-geoeffnet';   // Nachtrag 08.08.2026 — s. Definition bei fehlermeldungFuer()
  // „Das Datei-Signal" (10.08.2026) — dieselbe Begründung wie am Nicht-Konflikt-Weg:
  // `data` ist an dieser Stelle die Datei, unabhängig vom nachfolgenden IDB-Mirror-Versuch.
  markiereAlsDateiGesichert();
  // Persistenz Stück 5 (Nachtrag 08.08.2026): scheitert der interne Schreibversuch, bleibt `data`
  // trotzdem korrekt (aus der Datei geladen) — sichtbar machen statt die Bürgerin vor einem
  // reglosen Dialog stehen zu lassen (ungefangen hätte dies den ganzen Konflikt-Flow abgebrochen).
  await _internMitschreiben(null, { ueberschreiben: true });   // die Person hat die Datei gewählt: ihr Inhalt wird neuer interner Stand
  return true;
}

// Gestylter Konflikt-Dialog (ui.modal, KEINE confirm/prompt). Zwei bewusste Knöpfe,
// KEIN voreingestellter Default — die Bürgerin tippt. Voraussetzung: das Passwort ist
// bereits gegen die Datei geprüft (data == Datei); darum lädt „Gerät" den internen
// Stand nach, „Datei" sichert den bereits geladenen Datei-Inhalt intern.
/* Der Stand auf dem Gerät kann ein anderes Passwort haben als die Datei (Passwortwechsel, neues Passwort nach dem Code; U2-ADR-015-Nachtrag).
   Zuerst gilt das Passwort der Datei. Passt es nicht, fragt ein Dialog danach; bis eines passt, wird nichts geladen und nichts geschrieben. */
async function _konfliktGeraetLaden(password, schliessen, weiter, zurueck) {
  let stand;
  try { stand = await konfliktWaehleGeraet(password); } catch (e) {
    if (e && e.code) throw e;                              // nicht das Passwort: der Grund steht im Fehler
    await _konfliktPasswortFragen(weiter, zurueck);
    return;
  }
  await weiter(stand, schliessen);
}
async function _konfliktPasswortFragen(weiter, zurueck) {
  const id = aktuelleDepotUUID;
  const umschlag = await _konfliktGeraetUmschlag(id);
  const mitCode = !!umschlag && _whcFeldGueltig(umschlag[WHC_FELD]);   // der Code öffnet nur einen Stand, der ihn trägt
  const zu = ui.modal({
    titel: STRINGS.konfliktPwTitel,
    koerperHTML: textElement('p', '', STRINGS.konfliktPwText) +
      '<label for="konflikt-pw">' + escapeHTML(STRINGS.whcPwLabel) + '</label>' +
      '<input id="konflikt-pw" type="password" autocomplete="current-password" aria-describedby="konflikt-pw-fehler">' +
      '<div id="konflikt-pw-fehler" class="modal-fehler" role="alert" hidden></div>',
    ohneAbbrechen: true, pflicht: true,
    primaerLabel: STRINGS.btnOeffnen,
    onPrimaer: async (schliessen) => {
      const pw = document.getElementById('konflikt-pw').value;
      const fehlerEl = document.getElementById('konflikt-pw-fehler');
      const melden = (text) => { fehlerEl.textContent = text; fehlerEl.hidden = !text; };
      melden('');
      if (!pw) { melden(STRINGS.oeffnenPwFehlt); return; }
      let stand;
      try { stand = await konfliktWaehleGeraet(pw); } catch (e) {
        if (e && e.code) throw e;
        melden(oeffnenAbweisungText(e));
        return;
      }
      await weiter(stand, schliessen);
    },
    zweitAktion: { label: STRINGS.btnZurueck, handler: (schliessen) => { schliessen(); zurueck(); } },
    nebenwegHTML: mitCode ? '<button type="button" class="btn-text" id="konflikt-code">' + escapeHTML(STRINGS.whcOeffnenLink) + '</button>' : undefined,
  });
  const code = mitCode && document.getElementById('konflikt-code');
  if (code) code.onclick = () => { zu(); overlayModalOeffnen(); renderCodeOeffnen(null, true, { id, weiter, zurueck: () => _konfliktPasswortFragen(weiter, zurueck) }); };
}
async function _konfliktGeraetUmschlag(id) {
  try { return JSON.parse((await VdStore.holen(id)).cipherBlob); } catch (_) { return null; }
}
// Anderes Salz heißt anderer Zugang (wie in sicherungPruefen). Nicht lesbar gilt als anders: dann wird vor dem Ersetzen gefragt.
async function _konfliktAndererZugang() {
  try {
    const r = await VdStore.holen(aktuelleDepotUUID);
    return !!r && JSON.parse(r.cipherBlob).pbkdf2.salt !== bytesToBase64(aktuelleSalt);
  } catch (_) { return true; }
}
/* Die Fragen beim Zusammenführen: Das Versprechen löst mit den Entscheidungen ein, oder mit null, wenn die Sitzung vorher endet (Sperre).
   Der Dialog steht in der Reihe: verdeckt ihn ein anderer, kommt er danach wieder. */
let _zusammenOhneAntwort = null;
function _zusammenFragen(vergleich, optionen) {
  return new Promise((antwort) => {
    const mit = (wahl) => { _zusammenOhneAntwort = null; antwort(wahl); };
    _zusammenOhneAntwort = () => mit(null);
    _wennDialogFrei('startkonflikt-zusammen', () => flowFassungenDialog(vergleich, mit, optionen));
  });
}
/* Scheitert der Vergleich, ist `data` schon der Stand vom Gerät; die Startfrage setzt die Datei voraus, also wird sie neu geladen. Ihr Passwort trägt auch
   nach dem Weg über den Code. false = keine Startfrage: gesperrt, oder die Datei lädt nicht mehr. Dann bleibt nichts offen, der Sperrschirm steht. */
async function _konfliktDateiNeuLaden(dateiUmschlag, password, schliessen) {
  const generation = _dialogGeneration;
  await _internAutoSpeichernAbschluss();   // nach dem Code sichert die Anwendung still das neue Passwort: erst zu Ende, sonst träfe es die Datei
  if (generation !== _dialogGeneration) return false;
  let geladen = false;
  try { await depotLaden(dateiUmschlag, password); geladen = true; } catch (e) { console.error(e); }
  const gesperrt = generation !== _dialogGeneration;
  if (geladen && !gesperrt) { markiereBasislinieOhneVorherigeSitzung(); return true; }
  _depotSpeicherZuruecksetzen();   // auch, was nach der Sperre noch geladen wurde
  if (!gesperrt) schliessen();
  _eingangsschirmDomAufraeumen();
  if (!gesperrt) zeigeInternenWiedereintritt();
  return false;
}
// Mit `text` und `knopf` (vorher gelesen, in der Sprache des Depots) bleibt die Meldung stehen: nach einer Sperre schaut oft niemand hin.
function _zusammenAbgebrochenMelden(text, knopf) {
  try { ui.toast(text || STRINGS.konfliktZusammenAbgebrochen, 'fehler', knopf ? { label: knopf, bleibt: true, handler: () => {} } : undefined); } catch (_) {}
}
function _zusammenAbbruchTexte() { return [STRINGS.konfliktZusammenAbgebrochen, STRINGS.btnSchliessen]; }
function flowStandKonfliktDialog(dateiUmschlag, password, km, nachWahl) {
  const zurueck = () => flowStandKonfliktDialog(dateiUmschlag, password, km, nachWahl);
  var text = STRINGS.konfliktText
    .replace('{geraet}', km.internLesbar || STRINGS.konfliktDatumUnbekannt)
    .replace('{datei}', km.dateiLesbar || STRINGS.konfliktDatumUnbekannt);
  ui.modal({
    titel: STRINGS.konfliktTitel,
    koerperHTML: '<p>' + escapeHTML(text) + '</p>',
    ohneAbbrechen: true, pflicht: true,                                  // echter Konflikt → bewusste Wahl nötig
    primaerLabel: STRINGS.konfliktKnopfGeraet,
    onPrimaer: async function (schliessen) {
      await _konfliktGeraetLaden(password, schliessen, (stand, zu) => {   // interner Stand wird Wahrheit; Datei unberührt
        zu(); if (typeof betreteApp === 'function') { betreteApp(); _startNachOeffnen(); }
        if (nachWahl) nachWahl('geraet');
      }, zurueck);
    },
    zweitAktion: {
      label: STRINGS.konfliktKnopfDatei,
      handler: async function (schliessen) {
        // Persistenz Stück 5 (Nachtrag 08.08.2026): wie oben — ein Fehlschlag hier darf den Dialog
        // nicht regungslos stehen lassen, `data` ist unabhängig davon korrekt.
        const ersetzen = async (zu) => {
          await _internMitschreiben(null, { ueberschreiben: true });   // data ist bereits die Datei → interner Stand
          zu(); if (typeof betreteApp === 'function') { betreteApp(); _startNachOeffnen(); }
          if (nachWahl) nachWahl('datei');
        };
        if (!(await _konfliktAndererZugang())) { await ersetzen(schliessen); return; }
        // Mit dem Stand geht hier auch sein Passwort: das wird vorher gesagt und bestätigt.
        const frage = STRINGS.konfliktErsetzenText
          .replace('{geraet}', km.internLesbar || STRINGS.konfliktDatumUnbekannt)
          .replace('{datei}', km.dateiLesbar || STRINGS.konfliktDatumUnbekannt);
        ui.modal({
          titel: STRINGS.konfliktErsetzenTitel,
          koerperHTML: '<p>' + escapeHTML(frage) + '</p>',
          ohneAbbrechen: true, pflicht: true,
          primaerLabel: STRINGS.konfliktErsetzenKnopf,
          onPrimaer: ersetzen,
          zweitAktion: { label: STRINGS.btnZurueck, handler: (zu) => { zu(); zurueck(); } },
        });
      },
    },
    // U2-ADR-463 (2): der dritte Weg. Was nur eine Seite geändert hat, wird übernommen; wo beide etwas geändert haben
    // oder ein Eintrag nur auf einer Seite steht, fragt der Fassungs-Dialog (A475), beide Fassungen nebeneinander.
    // Ergebnis ist der Stand auf dem Gerät mit dem Zusammengeführten; die Datei bleibt, wie jede Wahl hier, unberührt.
    drittAktion: km.ohneZusammen ? undefined : {
      label: STRINGS.konfliktKnopfZusammen,
      handler: async function (schliessen) {
        const datei = data;                                  // die Datei ist schon geladen, das Passwort gegen sie geprüft
        const dateiUUID = aktuelleDepotUUID;                 // die Kennung lebt neben `data`, nicht darin
        await _konfliktGeraetLaden(password, schliessen, async (stand, zu, neuerZugang) => {   // data = Stand auf dem Gerät; false = nicht zusammengeführt
          if (!stand || !datei || !data || !dateiUUID || dateiUUID !== aktuelleDepotUUID) {
            // Zwei verschiedene Depots lassen sich nicht zusammenführen: zurück zur Datei, der Dialog fragt ohne diesen Weg.
            await depotLaden(dateiUmschlag, password);
            zu();
            try { ui.toast(STRINGS.konfliktZusammenAnderesDepot, 'info'); } catch (_) {}
            flowStandKonfliktDialog(dateiUmschlag, password, Object.assign({}, km, { ohneZusammen: true }), nachWahl);
            return false;
          }
          const generation = _dialogGeneration;
          const abgebrochen = _zusammenAbbruchTexte();   // in der Sprache des Depots, auch nach einer Sperre
          // Opening the state of the device dropped what was known about the file. Greift dabei die Sperre, wird nichts verglichen.
          await _checkStoredProofs(datei); if (generation !== _dialogGeneration) { _zusammenAbgebrochenMelden(...abgebrochen); return false; }
          let vergleich; try { vergleich = fassungenVergleichen(datei, data); } catch (e) {   // alt = Datei, neu = Gerät
            console.error(e);
            if (await _konfliktDateiNeuLaden(dateiUmschlag, password, zu)) { zu(); zurueck(); }
            _zusammenAbgebrochenMelden(...abgebrochen);
            return false;
          }
          zu(); if (typeof betreteApp === 'function') betreteApp();
          const fertig = async (wahl) => {
            let gelungen = true;
            try { fassungenZusammenfuehren(vergleich, wahl); } catch (e) { console.error(e); gelungen = false; }   // sie nimmt Halbes selbst zurück
            const gesichert = await _internMitschreiben(null);   // auch nach einem Abbruch: was etwas zurückhält, gilt trotzdem
            if (generation !== _dialogGeneration) {   // inzwischen gesperrt
              if (!gelungen || !gesichert) _zusammenAbgebrochenMelden(...abgebrochen);
              return false;
            }
            try { renderContent(); } catch (_) {}
            if (!gelungen) _zusammenAbgebrochenMelden(...abgebrochen);
            try {
              if (gelungen && gesichert) ui.toast(STRINGS.fassungenFertig, 'ok');
              // With questions the dialog has said it already.
              const zurueckgehalten = Object.keys(wahl).length ? '' : textFolge(..._mergeNotices(vergleich));
              if (zurueckgehalten && gesichert) ui.toast(zurueckgehalten, null, _fassungenRuecknahmeKnopf(zurueckgehalten));
              if (!gesichert) ui.toast(STRINGS.saveStatusFehlgeschlagen, 'fehler');
            } catch (_) {}
            if (nachWahl) nachWahl('zusammen');
            return true;
          };
          const offen = vergleich.konflikte.length + vergleich.geloeschtVerliertGegenAendern.length
            + vergleich.eintraege.filter((z) => z.art === 'frage').length;
          if (!offen) return fertig({});
          if (neuerZugang) await _internMitschreiben(null);   // vor den Fragen: endet die Sitzung dabei, gilt das neue Passwort schon
          // Griff die Sperre beim Speichern, stehen die Fragen nicht über dem Sperrschirm.
          const wahl = generation === _dialogGeneration ? await _zusammenFragen(vergleich, {
            altLabel: STRINGS.fassungenDateiLabel, neuLabel: STRINGS.fassungenGeraetLabel, hinweis: STRINGS.konfliktZusammenHinweis, fileFirst: true,
          }) : null;
          if (wahl) return fertig(wahl);
          _zusammenAbgebrochenMelden(...abgebrochen);
          return false;
        }, zurueck);
      },
    },
  });
}

/* ── A475 — Dialog + Anwenden-Reihenfolge für zwei zusammenlaufende Fassungen ────────────
   ANDERE ACHSE als der Konflikt-Dialog oben: `standKonfliktModell` vergleicht eine Klartext-
   Zeitmarke fürs GANZE Depot (interner Stand vs. Datei, nur im internen Speicher-Modus).
   Hier geht es um zwei DATEIEN/Sitzungen mit GLEICHER depotUUID, die feldweise auseinander-
   gelaufen sind — unabhängig vom internen Speicher-Modus, und mit Zusammenführen statt
   Entweder-Oder. `fassungenVergleichen` braucht keinen Sitzungs-Akteur (reines Lesen);
   `fassungenZusammenfuehren` schon (gestempelter Schreibweg) — darum läuft sie IMMER erst
   NACH betreteApp(), nie davor, genau wie bei jedem anderen gestempelten Schreibvorgang. */
/* Eine Frage des Fassungs-Dialogs. Unterscheiden sich die Fassungen nur in etwas, das der Dialog nicht nennt, stünde zweimal derselbe Text da:
   dann steht er einmal, dazu die Beschriftung des abweichenden Felds, und gewählt wird die Fassung, ohne Vorbelegung. Probe: tests/fassungen-jeder-schluessel-zusammenfuehren.test.js. */
/* A question with an answer on both sides: both contents stand there, the person chooses the version. Nothing is chosen beforehand unless a rule decides
   (emptied loses against changed), then `chosen` shows its answer. A tick did not say which version it takes, and without one the other content was gone
   (finding FASSUNGEN-WAHL-OHNE-SEITE, 27.12.2026; U2-ADR-165). Test: tests/fassungen-wahl-nennt-die-seite.test.js. */
function _versionChoiceHTML(key, text, altLabel, neuLabel, chosen) {
  const mark = (value) => (value === chosen ? ' selected=""' : '');
  return '<li><label class="export-uebersicht-zeile">' + escapeHTML(text) + ' <select class="f-offen feld-input" data-e="' + escapeAttr(key) + '">'
    + '<option value="">' + escapeHTML(STRINGS.auswahlPlatzhalter)
    + '</option><option value="alt"' + mark('alt') + '>' + escapeHTML(altLabel)
    + '</option><option value="neu"' + mark('neu') + '>' + escapeHTML(neuLabel) + '</option></select></label></li>';
}
/* An entry that only one version has and that reads like another entry of its list (two people of the same name): what sets it apart, in words. The other one
   is among the questions or already in the depot. Test: tests/fassungen-wahl-nennt-die-seite.test.js. */
function _apartFromNamesake(z, rows) {
  const list = z.ort.register, rule = list && !(z.alt && z.neu) ? _registerRegel(list) : null, entry = z.alt || z.neu;
  if (!rule) return '';
  const text = _eintragZeileText(z, entry), key = _registerSchluessel(rule, entry);
  const others = rows.filter((r) => r.ort.register === list).flatMap((r) => [r.alt, r.neu]).concat(Array.isArray(data[list]) ? data[list] : []);
  const namesake = others.find((e) => e && _registerSchluessel(rule, e) !== key && _eintragZeileText({ ort: z.ort }, e) === text);
  return namesake ? _eintragUnterschied(entry, namesake, rule) : '';
}
function _eintragFrageHTML(z, altLabel, neuLabel, angehakt, apart, fileFirst) {
  const esc = escapeHTML, beide = z.alt && z.neu;
  const altText = _eintragZeileText(z, z.alt), neuText = _eintragZeileText(z, z.neu), gleich = beide && altText === neuText;
  if ((gleich || z.difference) && altText && z.ort.pfad && _angabeDef(z)) {   // the content of a field: the difference in words, as in a question of the catalogue
    const [altSide, neuSide] = _importSidesText(Object.assign({ altText, neuText }, { difference: z.difference, another: z.another }), fileFirst);
    return _versionChoiceHTML(z.key, withExplanation(_eintragOrtLabel(z), besideEachOther([labelled(altLabel, altSide), labelled(neuLabel, neuSide)])), altLabel, neuLabel, '');
  }
  const name = gleich ? _eintragZeileText(Object.assign({}, z, { neu: null }), z.alt) : '', worin = gleich ? _eintragAbweichendeFelder(z) : '';
  if (z.offen || gleich) {   // ohne Vorbelegung: „Bitte wählen“
    const mit = (label, t) => (gleich || !t ? label : labelled(label, t));
    const ort = name ? withExplanation(_eintragOrtLabel(z), inQuotes(name)) : _eintragOrtLabel(z);
    return _versionChoiceHTML(z.key, worin ? labelledAddition(ort, worin) : ort, mit(altLabel, altText), mit(neuLabel, neuText));
  }
  if (beide) {
    const sides = besideEachOther([labelled(altLabel, inQuotes(altText)), labelled(neuLabel, inQuotes(neuText))]);
    return _versionChoiceHTML(z.key, withExplanation(_eintragOrtLabel(z), sides), altLabel, neuLabel, z.byRule ? z.uebernehmen : '');
  }
  // Nur eine Seite: angehakt = behalten.
  const vorbelegt = z.uebernehmen !== 'entfernen' ? angehakt : '';
  const only = inQuotes(altText || neuText);
  const was = withExplanation(apart ? labelledAddition(only, apart) : only, besideEachOther([STRINGS.fassungenEintragNur.replace('{wo}', () => (z.alt ? altLabel : neuLabel)), STRINGS.fassungenEintragBehalten]));
  return '<li><label class="export-uebersicht-zeile"><input type="checkbox" class="f-eintrag" data-e="'
    + esc(z.key) + '"' + vorbelegt + '> ' + esc(withExplanation(_eintragOrtLabel(z), was)) + '</label></li>';
}
/* What the merge keeps back because one version says so, entry by entry: the person may have released it on purpose on the other device and can
   do so again. The name comes from the catalogue; without one the collective name stands there, never the identifier. */
function _fassungenRuecknahmeText(vergleich) {
  const namen = (vergleich.eintraege || []).filter((z) => z.withheld).map(({ ort: { pfad: [, bereich, feld] } }) => {
    const lage = bereich.startsWith(_sitNs('')) ? bereich.slice(_sitNs('').length) : null;
    const def = lage === null ? feldDefFuer(bereich, feld) : situationsFeldDefFuer(lage, feld);
    return def && def.label;
  });
  return namen.length ? satzMit(STRINGS.fassungenRuecknahmeHinweis, { angaben: listed([...new Set(anzeigeNamenListe(namen, STRINGS.anzeigeSammelFeld))]) }) : '';
}
// The circles whose access differed between the two versions: which one holds now is decided without a question, so it is said.
function _mergeAccessText(vergleich) {
  const names = (vergleich.eintraege || []).filter((z) => z.accessDiffers).map(({ ort, neu }) => _eintragZeileText({ ort }, neu));
  return names.length ? satzMit(STRINGS.fassungenKreisZugangHinweis, { namen: listed([...new Set(anzeigeNamenListe(names, STRINGS.anzeigeSammelKreis))]) }) : '';
}
const _mergeNotices = (vergleich) => [_fassungenRuecknahmeText(vergleich), _mergeAccessText(vergleich)];
// It stays until the person closes it: a list of names is not read in passing.
const _fassungenRuecknahmeKnopf = (text) => (text ? { label: STRINGS.btnSchliessen, bleibt: true, handler: () => {} } : undefined);
function flowFassungenDialog(vergleich, weiter, optionen) {
  const ANGEHAKT = ' checked';
  const offen = (vergleich.konflikte || []).concat(vergleich.geloeschtVerliertGegenAendern || []);
  const fragen = (vergleich.eintraege || []).filter((z) => z.art === 'frage');
  // U2-ADR-463 (2): beim Zusammenführen von Gerät und Datei heißen die Seiten anders als beim zweiten Öffnen.
  const o = optionen || {};
  const altLabel = o.altLabel || STRINGS.fassungenVorherLabel, neuLabel = o.neuLabel || STRINGS.fassungenDateiLabel;
  const esc = escapeHTML;
  let koerper = '<div class="export-uebersicht-block"><p class="einst-hint">' + esc(o.hinweis || STRINGS.fassungenHinweis) + '</p>';
  const automatisch = (vergleich.automatisch || []).length;
  for (const satz of [automatisch && nachZahl(automatisch, STRINGS.fassungenAutomatischHinweisEinzahl, STRINGS.fassungenAutomatischHinweis)
    .replace('{n}', String(automatisch)), ..._mergeNotices(vergleich)]) if (satz) koerper += '<p class="einst-hint">' + esc(satz) + '</p>';
  if (offen.length) {
    koerper += '<h4>' + esc(STRINGS.fassungenOffenTitel) + ' (' + offen.length + ')</h4>'
      + '<ul class="export-uebersicht-liste zurueck">';
    for (const z of offen) {
      const [altSeite, neuSeite] = _importSidesText(z, o.fileFirst);
      const sides = besideEachOther([labelled(altLabel, altSeite), labelled(neuLabel, neuSeite)]);
      koerper += _versionChoiceHTML(z.sektorId + '/' + z.feldId, withExplanation(z.label, sides), altLabel, neuLabel, z.uebernehmen);
    }
    koerper += '</ul>';
  }
  if (fragen.length) {
    koerper += '<h4>' + esc(STRINGS.fassungenEintraegeTitel) + ' (' + fragen.length + ')</h4>'
      + '<ul class="export-uebersicht-liste zurueck">';
    for (const z of fragen) {
      koerper += _eintragFrageHTML(z, altLabel, neuLabel, ANGEHAKT, _apartFromNamesake(z, vergleich.eintraege), o.fileFirst);
    }
    koerper += '</ul>';
  }
  koerper += '</div>';
  ui.modal({
    titel: STRINGS.fassungenTitel,
    koerperHTML: koerper,
    ohneAbbrechen: true, pflicht: true,   // eine bereits geladene, abweichende Fassung braucht eine bewusste Entscheidung
    primaerLabel: STRINGS.fassungenUebernehmen,
    onPrimaer: (schliessen) => {
      const entscheidungen = {};
      const box = document.getElementById('modal-inhalt');
      if (box && box.querySelectorAll) {
        const ungewaehlt = Array.from(box.querySelectorAll('.f-offen')).find((w) => !w.value);
        if (ungewaehlt) { ui.toast(STRINGS.feldFehlerAuswahl, 'fehler'); ungewaehlt.focus(); return; }
        box.querySelectorAll('.f-offen').forEach(w => { entscheidungen[w.getAttribute('data-e')] = w.value; });
        box.querySelectorAll('.f-eintrag').forEach(cb => { entscheidungen[cb.getAttribute('data-e')] = cb.checked ? 'behalten' : 'entfernen'; });
      }
      schliessen();
      weiter(entscheidungen);
    },
  });
}
// Der eine Ort, an dem eine soeben geladene Fassung gegen die vorher offene geprüft wird —
// nach betreteApp() (Sitzungs-Akteur steht), vor jeder weiteren Handlung. `vorherigeFassung`
// ist `data`, wie es UNMITTELBAR VOR dem depotLaden()-Aufruf war (oder null, wenn noch kein
// Depot offen war — der ganz normale Fall). Ohne Abweichung: kein Dialog, kein Hinweis.
// `uuidVorher`: die Kennung des Depots, das vor dem Öffnen offen war. Sie steht in `aktuelleDepotUUID`, nicht in `data`
// — bis 01.10.2026 suchte diese Zeile die Kennung in `data`, wo es keine gibt, und brach darum immer ab (U2-ADR-463).
function _fassungenNachOeffnenPruefen(vorherigeFassung, uuidVorher) {
  if (!vorherigeFassung || !data) return;
  if (!uuidVorher || uuidVorher !== aktuelleDepotUUID) return;
  if (vorherigeFassung === data) return;
  let vergleich;
  try { vergleich = fassungenVergleichen(vorherigeFassung, data); } catch (e) { _zusammenAbgebrochenMelden(); return; }   // Prüfung darf das Öffnen nie brechen
  if (!fassungenHabenAbweichung(vergleich)) return;
  const offen = (vergleich.konflikte || []).length + (vergleich.geloeschtVerliertGegenAendern || []).length
    + (vergleich.eintraege || []).filter((z) => z.art === 'frage').length;
  if (!offen) {
    // Nur automatische Zeilen — ohne Rückfrage zusammenführen, aber sichtbar melden (A475:
    // „gemessen, nicht geglaubt" gilt auch für die Bürgerin selbst).
    try {
      const r = fassungenZusammenfuehren(vergleich, {});
      if (r.uebernommen) {   // die Meldung kommt erst nach dem Sichern, das die Übernahme angestoßen hat
        stillGesichertMelden(nachZahl(r.uebernommen, STRINGS.fassungenAutomatischHinweisEinzahl, STRINGS.fassungenAutomatischHinweis).replace('{n}', String(r.uebernommen)), 'info');
      }
      const zurueckgehalten = textFolge(..._mergeNotices(vergleich));
      if (zurueckgehalten) stillGesichertMelden(zurueckgehalten, null, _fassungenRuecknahmeKnopf(zurueckgehalten));
      if (typeof renderContent === 'function') renderContent();
    } catch (e) { _zusammenAbgebrochenMelden(); /* eine gescheiterte Zusammenführung darf die bereits geöffnete App nie blockieren */ }
    return;
  }
  flowFassungenDialog(vergleich, (entscheidungen) => {
    try {
      fassungenZusammenfuehren(vergleich, entscheidungen);
      stillGesichertMelden(STRINGS.fassungenFertig, 'ok');
      if (typeof renderContent === 'function') renderContent();
    } catch (e) { _zusammenAbgebrochenMelden(); }
  });
}

/* ── Fixliste Nr. 1 (27.07.) — kein stilles Überschreiben beim SPEICHERN ──────
   Dasselbe Depot in zwei Fenstern: beide laden denselben Stand, beide speichern.
   Bisher gewann der zweite Schreibvorgang lautlos, und die Eingaben des ersten
   waren fort — ohne Server-Kopie endgültig.

   ZWEI Senken, nicht eine (gemessen 28.07.):
     • Datei (FSA/Chromium): `_dateiHandle.createWritable()` überschreibt in place.
     • Interner Stand (ALLE Plattformen): `VdStore.setzen({id: depotUUID})`
       überschreibt den Record per Schlüssel.
   Der Download-/Teilen-Pfad kann NICHT still überschreiben — dort vergibt das
   Betriebssystem den Namen, es entsteht eine neue Datei. Er bleibt unangetastet.

   Erkannt wird an derselben Klartext-Marke wie der Boot-Konflikt oben
   (`gespeichert_am`, Geschwisterfeld neben dem Chiffrat): KEIN Entschlüsseln,
   kein neues Datenmodell. Entschieden wird nie vom System (U2-ADR-015) — bei
   echtem Konflikt fragt die App, und die Bürgerin wählt.

   SCHICHTUNG: Die Erkennung sitzt unten (sie braucht Handle bzw. Store), der
   DIALOG oben in den bewussten Speicher-Flows. Die Transport-/Datenschicht
   blockiert weiterhin NIE auf Nutzer-Interaktion (siehe `_depotBlobSpeichern`). */

// Reines Modell (sync, testbar): darf geschrieben werden, oder liegt am Ziel ein
// fremder Stand? `erwartet` = Marke des Stands, den DIESES Fenster zuletzt
// geschrieben oder geladen hat. `ziel` = was JETZT an der Senke liegt (IDB-Record
// bzw. geparster Datei-Umschlag), oder null, wenn dort nichts liegt.
// Ist `erwartet` unbekannt und am Ziel liegt etwas, ist das ein Konflikt: bis zum 22.12.2026 hieß es „erstes Speichern“, und eine
// geöffnete ältere Datei überschrieb den neueren Stand auf dem Gerät (GERAETESTAND-UEBERSCHRIEBEN-NACH-CODE-OEFFNEN).
function speicherKonfliktModell(erwartet, ziel, erwarteteMarke) {
  if (!ziel) return { konflikt: false, grund: 'ziel-leer' };              // am Ziel liegt nichts: erstes Speichern
  var amZiel = (typeof ziel.gespeichert_am === 'string') ? ziel.gespeichert_am : null;
  if (_zielGleicherStand(ziel, erwartet, erwarteteMarke)) return { konflikt: false, grund: 'gleich' };
  // Fremde Marke ODER gar keine Marke: beides ist ein fremder Stand. Die
  // markenlose Datei am Zielort ist der gefährlichere Fall, nicht der harmlosere.
  return {
    konflikt: true, erwartet: erwartet, amZiel: amZiel,
    erwartetLesbar: _konfliktZeitLesbar(erwartet),
    zielLesbar: _konfliktZeitLesbar(amZiel),          // null → „unbekannt"
  };
}

/* What lies in the bound file NOW? null = nothing that saving could destroy: no binding, the file is gone, or it is empty. Everything else that
   cannot be read is a state nobody knows, and it comes back as {}: a foreign state, so the person is asked (finding
   EIGENE-DATEI-STILL-UEBERSCHRIEBEN, 27.12.2026). Until then every failure meant "nothing there", and a newer state another device had written was
   overwritten without a question. The access is asked for BEFORE the comparison: after a restart the browser refuses to read until the person has
   allowed it again. A refusal is remembered, so that writing does not ask a second time and then writes without the comparison.
   Tests: tests/fix-1-kein-stilles-ueberschreiben.test.js. */
let _refusedFile = null;
async function zielStandDatei() {
  _refusedFile = null;
  if (!_dateiHandle || typeof _dateiHandle.getFile !== 'function') return null;
  if (await _dateiHandleBerechtigungPruefen(_dateiHandle) !== 'granted') { _refusedFile = _dateiHandle; return null; }   // nothing is written there
  try {
    var datei = await _dateiHandle.getFile();
    if (sicherungDateiZuGross(datei)) return {};   // larger than any depot: not read, a foreign state
    var text = await datei.text();
    if (!text) return null;
    // Die Datei trägt die Magic-Kennung vor dem JSON (dateiMitMagic) — ohne
    // Strippen liefe der Vergleich in den catch und meldete „kein Ziel", also
    // stillschweigend wieder freie Fahrt zum Überschreiben.
    var roh = JSON.parse(magicStrippen(text).json);
    return (roh && typeof roh === 'object') ? roh : {};
  } catch (e) { return e && e.name === 'NotFoundError' ? null : {}; }
}

// Trägt die gebundene Datei einen anderen Stand als den, den dieses Fenster zuletzt gelesen oder geschrieben hat? Es zählt die Marke der
// Datei selbst: `_aktuellerStandGespeichertAm` wandert mit jedem stillen Sichern, und danach galt die eigene Datei als fremd.
async function _dateiStandKonflikt() {
  return speicherKonfliktModell(_aktuellerStandGespeichertAm, await zielStandDatei(),
    _eigeneDateiMarken.concat(await standMarkeFuer(_aktuellerStandGespeichertAm)).filter(Boolean));
}

// Was liegt JETZT im internen Stand? null = kein Record unter dieser UUID. Ein Lesefehler wirft: er heißt nicht „nichts da“.
async function zielStandIntern(uuid) {
  const id = uuid || aktuelleDepotUUID;
  return id ? ((await VdStore.holen(id)) || null) : null;
}

/* Der Konflikt-Dialog eines Speicherwegs. `schreiben(wahl)` führt die Wahl aus; ihr Ergebnis steht in `_konfliktAusgang`, damit der
   Prüfpunkt (speichernErgebnis) erst nach der Wahl weitergeht. Es ist höchstens eine Frage offen: Steht sie, warten weitere Aufrufer auf
   dieselbe Antwort. Hat ein anderer Dialog sie verdeckt, wird sie neu gezeigt und löst dasselbe Versprechen ein. */
let _konfliktAusgang = null;
let _konfliktFrage = null;   // { fertig, lauf }: gezeigt und noch nicht beantwortet
function _konfliktFrageFallenLassen() { _konfliktAusgang = null; _konfliktFrage = null; }   // nach einer Sperre beantwortet sie niemand mehr
function _speicherKonfliktFragen(km, aufDatei, schreiben) {
  if (typeof ui === 'undefined' || !ui.modal) { _konfliktFrageFallenLassen(); return; }
  if (_konfliktFrage && _konfliktFrage.lauf === _modalLauf && _modalBelegt()) return;
  let frage = _konfliktFrage;
  if (!frage) {
    frage = { fertig: null, lauf: 0 };
    const ausgang = new Promise((fertig) => { frage.fertig = fertig; });
    ausgang.then(() => { if (_konfliktAusgang === ausgang) _konfliktAusgang = null; });
    _konfliktAusgang = ausgang;
    _konfliktFrage = frage;
  }
  flowSpeicherKonfliktDialog(km, aufDatei, (wahl) => {
    if (_konfliktFrage === frage) _konfliktFrage = null;   // beantwortet: ein neuer Konflikt beim Schreiben ist eine neue Frage
    schreiben(wahl).then(frage.fertig, (fehler) => { markiereSpeichernFehlgeschlagen(fehler); frage.fertig('fehlgeschlagen'); });
  });
  frage.lauf = _modalLauf;
}

// Gestylter Dialog (ui.modal, kein confirm/prompt). Die VERLUSTFREIE Wahl ist der
// primäre Knopf — anders als beim Boot-Konflikt, wo zwei gleichwertige Stände
// nebeneinanderstehen und Neutralität richtig ist. Hier ist eine Wahl unumkehrbar
// und die andere nicht; wo die Folgen ungleich sind, ist die neutrale Anordnung
// nicht neutral.
function flowSpeicherKonfliktDialog(km, aufDatei, weiter) {
  var text = (aufDatei ? STRINGS.ueberschreibText : STRINGS.ueberschreibTextIntern)
    .replace('{ziel}', km.zielLesbar || STRINGS.konfliktDatumUnbekannt)
    .replace('{geoeffnet}', km.erwartetLesbar || STRINGS.konfliktDatumUnbekannt);
  ui.modal({
    titel: aufDatei ? STRINGS.ueberschreibTitel : STRINGS.ueberschreibTitelIntern,
    koerperHTML: '<p>' + escapeHTML(text) + '</p>',
    ohneAbbrechen: true, pflicht: true,                                  // echter Konflikt → bewusste Wahl nötig
    primaerLabel: aufDatei ? STRINGS.ueberschreibKnopfNeu : STRINGS.ueberschreibKnopfIntern,
    onPrimaer: function (schliessen) { schliessen(); if (weiter) weiter('ausweichen'); },
    zweitAktion: {
      label: STRINGS.ueberschreibKnopfTrotzdem,
      handler: function (schliessen) { schliessen(); if (weiter) weiter('ueberschreiben'); },
    },
  });
}

/* ── §5.4 Export-Modul — FHIR R4 / International Patient Summary (T3.4) ─────────
   Erzeugt aus den Gesundheitsdaten (Bereich 5) ein IPS-Dokument-Bundle (HL7 FHIR R4).
   Liest read-only, fasst NIE Krypto an. Die klinischen Inhalte sind im clean-rebuild
   Freitext (Code-Listen nicht angedockt) → text-only Einträge, KEINE erfundenen Codes;
   nur die Sektions-LOINC sind IPS-Standard. Die drei IPS-Pflicht-Sektionen (Allergien/
   Medikation/Probleme) sind immer vorhanden; leere tragen emptyReason. Volle codierte
   Konformität kommt mit angedockten Code-Listen (späterer Andock-Schritt). */
/* ════════════════════════════════════════════════════════════════════════
   Code-Listen-Registry (Paket 3, F-1) — text+code-Andock
   ────────────────────────────────────────────────────────────────────────
   Die Standard-Code-Systeme (medizinisch / behördlich / Bildung) sind ÖFFENTLICHE Daten —
   keine Krypto, kein Geheimnis. Sie liegen offen im Quelltext und werden in der Region
   CODE-LISTEN am Ende des Kern-Verschlusses (Marker @vd-codeliste, U2-ADR-494) über codeListeAnmelden() hier
   registriert. Der VdCrypto-Block (1.) bleibt byte-identisch — die Listen liegen außerhalb.
   Wizards, Felder und der Export-Pfad konsultieren liesCodeListe()/codeListeSuche(). */
const CODE_LISTEN = {};
/* Der angezeigte Name eines Codelisten-Eintrags (U2-ADR-480): steht im Gerüst nur der Code, liefert das Sprachmodul den Namen
   unter `codeliste:<systemId>/<Code>.anzeige`; ohne Eintrag bleibt es beim Wert aus der Liste — nie leer, nie eine Kennung. */
function codeListeAnzeigeName(systemId, code, quelle) {
  try {
    const t = textLesen(`codeliste:${systemId}/${code}.anzeige`);
    if (t) return t;
  } catch (_) { /* vor dem Textsatz (Start) gilt der Wert der Liste */ }
  return quelle;
}
function codeListeAnmelden(systemId, daten) {
  if (typeof systemId !== 'string' || !systemId) throw _kennungsFehler('codeliste-angabe-fehlt', '', 'systemId');
  if (!daten || typeof daten !== 'object') throw _kennungsFehler('codeliste-angabe-fehlt', '', 'daten');
  const roh = Array.isArray(daten) ? daten : (Array.isArray(daten.daten) ? daten.daten : []);
  /* anzeigeName (U2-ADR-480): gelesen bei jedem Zugriff über `codeListeAnzeigeName`, damit ein Sprachwechsel greift. Der Wert
     der Liste selbst steht nicht aufzählbar unter `anzeigeQuelle` — die Form eines Eintrags bleibt { code, anzeigeName, … }. */
  const eintraege = roh.map(e => {
    const quelle = String(e.anzeigeName);
    const eintrag = {
    code: String(e.code),
    get anzeigeName() { return codeListeAnzeigeName(systemId, this.code, quelle); },
    // quellBegriff (26.09.2026): der unveränderte Begriff des Code-Systems, wo die Anzeige eine eigene Bezeichnung ist.
    quellBegriff: e.quellBegriff != null ? String(e.quellBegriff) : undefined,
    synonyme: Array.isArray(e.synonyme) ? Object.freeze(e.synonyme.map(String)) : undefined,
    kategorie: e.kategorie != null ? String(e.kategorie) : undefined,
    // eigeneBeschreibung (06.10.2026, ICD-Anzeige): anzeigeName ist eigener Text, weil das amtliche Begriffswerk nichts Verständliches bietet.
    eigeneBeschreibung: e.eigeneBeschreibung === true ? true : undefined,
    };
    Object.defineProperty(eintrag, 'anzeigeQuelle', { value: quelle, enumerable: false });
    return Object.freeze(eintrag);
  });
  CODE_LISTEN[systemId] = Object.freeze({
    systemId,
    // teilliste: die Liste ist ein AUSSCHNITT eines größeren Code-Systems — ihr kuerzel/uri benennt
    // das Muttersystem und darf als Oberbegriff NICHT auf sie aufgelöst werden (Stufe-0-Regel C2).
    teilliste: !!(daten && daten.teilliste),
    // anzeigeNameEigen (26.09.2026, SNOMED GPS): anzeigeName ist eine eigene Bezeichnung, kein Begriff des Systems — sie geht nie als
    // coding.display hinaus (s. _codingAnzeige).
    anzeigeNameEigen: !!(daten && daten.anzeigeNameEigen),
    // herkunftPflicht (06.10.2026, ICD-Anzeige): jeder angezeigte Text der Liste ist amtlich oder als eigener gekennzeichnet (codeChipInhaltHTML).
    herkunftPflicht: !!(daten && daten.herkunftPflicht),
    uri: (daten && daten.uri) || '',
    version: (daten && daten.version) || '',
    // codingVersion (28.09.2026): die Fassung als Coding.version (das Basisprofil DE verlangt sie für manche Systeme); leer =
    // das System führt keine Versionspflicht. aliasUris: frühere URIs derselben Liste (s. kanonischesCodeSystem).
    codingVersion: (daten && typeof daten.codingVersion === 'string') ? daten.codingVersion : '',
    // nestedByPrefix (29.12.2026): a code that begins with another code of the list is a narrower one of it (_codesApart).
    nestedByPrefix: !!(daten && daten.nestedByPrefix),
    aliasUris: Object.freeze((daten && Array.isArray(daten.aliasUris)) ? daten.aliasUris.map(String) : []),
    kuerzel: (daten && daten.kuerzel) || systemId,
    // lizenzWortlaut (27.09.2026): die Pflicht-Quellenangabe steht byte-gleich in LIZENZ_WORTLAUT, die Liste trägt nur den Verweis.
    lizenz: (daten && daten.lizenzWortlaut && _eigenerWert(LIZENZ_WORTLAUT, daten.lizenzWortlaut)) || (daten && daten.lizenz) || '',
    // lizenzSichtbar (04.10.2026): der Hinweis gehört sichtbar in die Einstellungen (Abschnitt Anbieter) — nur mit Pflicht-Wortlaut.
    lizenzSichtbar: !!(daten && daten.lizenzSichtbar && daten.lizenzWortlaut),
    // lizenzSprache (23.12.2026): die Sprache des Wortlauts, für das lang-Attribut des Hinweises.
    lizenzSprache: (daten && typeof daten.lizenzSprache === 'string') ? daten.lizenzSprache : '',
    daten: Object.freeze(eintraege),
  });
  return _eigenerWert(CODE_LISTEN, systemId);
}
/* Terminologie-Literale des IPS-Exports (29.09.2026, v835): Begriffe fremder Code-Systeme und IPS-Sektionstitel, aus der
   Region CODE-LISTEN angemeldet (code-listen/terminologie/*.json) — kein Produkttext, nicht im Gerüst. */
const TERMINOLOGY = {};
function registerTerminology(daten) {
  if (!daten || typeof daten !== 'object') throw new TypeError('registerTerminology');
  for (const [k, v] of Object.entries(daten)) TERMINOLOGY[k] = Object.freeze(Object.assign({}, _eigenerWert(TERMINOLOGY, k) || {}, v));
}
function liesCodeListe(systemId) { return _eigenerWert(CODE_LISTEN, systemId) || null; }

/* ── Eine amtliche Codeliste selbst laden (U2-ADR-480, Weg wie OPS, 04.10.2026) ──────────────────────────────────────────
   Die herausgebende Stelle stellt die Liste frei bereit, regelt ihre Weitergabe aber nicht (gemessen 03. und 04.10.2026). Mitgeliefert sind
   darum nur die Codes, die ausgelieferte Templates verwenden. Die vollständige Liste lädt die Person selbst; der Kern prüft sie
   gegen den Pin — dieselbe Datei, Byte für Byte — und hält sie nur für die Sitzung im Arbeitsspeicher. Ins Depot geht nichts davon.
   Die Liste wirkt nicht auf Felder: sie prüft die Codes der Templates und Module gegen die amtliche Fassung (`officialListCompare`).
   Seit 24.12.2026 nennt das Modul der Codelisten alles, was die eine Liste ausmacht (`official` am Eintrag der Liste, Quelle code-listen/):
   `format` (die Datei in formats/, die sie liest), Pin (`published`, `size`, `sha256`), `texts` (Anfang der Textkennungen) und `currencies`
   (die Währung der Rechtsräume und Sprachmodule gehört dazu). Gelesen wird nur das Modul ab Werk; die Prüfung gegen den Pin und die
   Obergrenze bleiben im Kern. Ohne vollständige Angabe gibt es den Weg nicht. Probe: tests/iso4217-selbst-laden.test.js (erfundene Mini-Datei). */
const OFFICIAL_LIST_MOST_BYTES = 1024 * 1024;
let _officialListEntry;          // { id, format, published, size, sha256, texts, currencies }, null ohne amtliche Liste
let _officialListLoaded = null;  // { published, codes: Set } — nur diese Sitzung, nie gespeichert
function officialList() {
  if (_officialListEntry !== undefined) return _officialListEntry;
  const named = inhaltAusModul('code-listen', 'liste').filter((l) => l && l.official), o = named.length === 1 ? named[0].official : null;
  const whole = !!o && ['format', 'texts'].every((k) => typeof o[k] === 'string' && o[k]) && /^\d{4}-\d{2}-\d{2}$/.test(o.published)
    && Number.isInteger(o.size) && o.size > 0 && /^[0-9a-f]{64}$/.test(o.sha256) && !!_eigenerWert(FORMAT_CALLS, o.format + '.read');
  _officialListEntry = whole ? Object.freeze({ id: named[0].systemId, format: o.format, published: o.published, size: o.size, sha256: o.sha256, texts: o.texts, currencies: o.currencies === true }) : null;
  return _officialListEntry;
}
function _officialListText(name) { return _eigenerWert(STRINGS, officialList().texts + name) || ''; }

/* Den Inhalt prüfen: die Datei ist eine solche Liste, trägt das Veröffentlichungsdatum des Pins und nennt Codes. */
function officialListRead(text, pin) {
  const found = _formatTask(officialList().format, 'read')(text);
  if (!found) return { ok: false, grund: 'keine-liste' };
  if (found.published !== (pin || officialList()).published) return { ok: false, grund: 'falsche-fassung' };
  if (!found.codes.length) return { ok: false, grund: 'ohne-codes' };
  return { ok: true, published: found.published, codes: new Set(found.codes) };
}
/* Einlesen: Größe und Prüfsumme gegen den Pin, dann den Inhalt. `pin` nur für Proben mit einer erfundenen Datei. */
async function officialListLoad(bytes, pin) {
  const p = pin || officialList();
  const roh = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (!roh.length || roh.length > OFFICIAL_LIST_MOST_BYTES) return { ok: false, grund: 'zu-gross' };
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', roh))).map((b) => b.toString(16).padStart(2, '0')).join('');
  if (roh.length !== p.size || hash !== p.sha256) return { ok: false, grund: 'pruefsumme' };
  const gelesen = officialListRead(new TextDecoder('utf-8', { fatal: false }).decode(roh), p);
  if (!gelesen.ok) return gelesen;
  _officialListLoaded = { published: gelesen.published, codes: gelesen.codes };
  return { ok: true, published: gelesen.published, anzahl: gelesen.codes.size };
}
