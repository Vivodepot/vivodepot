
/* WER ANTWORTET (U2-ADR-437). Die Antwort sagte bisher, WORAUF sie antwortet, aber nicht, VON WEM — die Klinik las
   „Antwort auf die Anfrage von …" und wusste nicht, ob die Patientin selbst schrieb, die Tochter aus ihrem Teil oder
   jemand unter Vollmacht im Sub-Depot. Das Feld steht IM verschlüsselten Datensatz, nicht in der AAD: es ist Inhalt,
   kein Adressierungsmerkmal, und eine ältere Lese-App liest die Datei unverändert.

   Es ist eine ANGABE, keine geprüfte Identität — dieselbe Herkunft wie jede andere Angabe der Antwort. Drei Fälle:
     · eigenes Depot: die Inhaberin, rolle 'selbst';
     · Sub-Depot unter Vollmacht: die handelnde Person des Ankers, rolle 'bevollmaechtigt', fuer = die Vertretene;
     · empfangener Teil: die Person, der der Teil gehört, wenn der Kreisname GENAU EINE Person des Teils nennt (sonst
       der Kreisname selbst). Die Rolle folgt der Rechtsgrundlage, nicht dem Behälter: nennt eine Vollmacht im Teil
       diese Person als bevollmächtigt, dann 'bevollmaechtigt', sonst 'teil'. Eine Bankvollmacht zählt dafür nicht,
       eine Betreuungsverfügung auch nicht — sie schlägt eine Person vor, vertreten darf die erst nach Bestellung.
   Lässt sich kein Name finden, fehlt das Feld; die Lese-App sagt dann, dass der Absender nicht angegeben ist. */
function _absenderKreisPerson(kreisName, menschen, ausser) {
  const woerter = new Set(String(kreisName || '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean));
  const kreis = ' ' + [...woerter].join(' ') + ' ';
  const treffer = (menschen || []).filter(m => {
    if (!m || !m.id || m.id === ausser) return false;
    const teile = String(m.name || '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    if (!teile.length) return false;
    return kreis.includes(' ' + teile.join(' ') + ' ') || woerter.has(teile[0]);
  });
  return treffer.length === 1 ? treffer[0] : null;
}
function anfrageAbsender(frei) {
  if (!data) return null;
  const menschen = Array.isArray(data.menschen) ? data.menschen : [];
  const eigenerName = inhaberNameFreigegeben(data, frei);
  if (imSubKontext()) {
    const anker = ankerDaten() || {};
    const ak = _ankerAkteur;
    const p = ak && (Array.isArray(anker.menschen) ? anker.menschen : []).find(m => m && m.id === ak.personId);
    const name = personNameZurAusgabe(p && p.id, p && p.name, anker, frei) || inhaberNameFreigegeben(anker, frei);
    return name ? { name, rolle: 'bevollmaechtigt', fuer: subNameZurAusgabe(frei) || eigenerName || null } : null;
  }
  const aus = data.empfaengerAusschnitt;
  if (aus && typeof aus === 'object') {
    const person = _absenderKreisPerson(aus.kreisName, menschen, _inhaberPersonIdFinden());
    const vorsorge = bereichMitRolle('instrumenteListe');
    const eintraege = vorsorge && data.sektoren && data.sektoren[vorsorge] && data.sektoren[vorsorge][bereichRolle(vorsorge, 'instrumenteListe')];
    const instrumente = Array.isArray(eintraege) ? eintraege : [];
    const bevollmaechtigt = !!person && instrumente.some(r => _decidesOnTreatment(r)   // dasselbe Kriterium wie die IPS (NOTFALLKARTE-VOLLMACHTART)
      && _representedBy(r).some(v => v && v.ref === person.id));
    const name = (person && personNameZurAusgabe(person.id, person.name, undefined, frei)) || String(aus.kreisName || '').trim();
    // 'kreis': nur der Kreisname ist bekannt, keine Person — die Lese-App sagt dann „aus dem Teil …", nicht „von …".
    return name ? { name, rolle: person ? (bevollmaechtigt ? 'bevollmaechtigt' : 'teil') : 'kreis', fuer: eigenerName || null } : null;
  }
  const inhaber = menschen.find(m => m && m.id === _inhaberPersonIdFinden());
  const name = (inhaber && personNameZurAusgabe(inhaber.id, inhaber.name, undefined, frei)) || eigenerName;
  return name ? { name, rolle: 'selbst' } : null;
}

/* ══ ZUG 4 — GEPRÜFT ODER UNGEPRÜFT ═══════════════════════════════════════════════════════
   DER ANGRIFF, DEN MAN KENNEN MUSS: Ein QR hängt am schwarzen Brett. Jemand tauscht ihn aus.
   Zweihundert Menschen verschlüsseln für den Falschen, und der Ablauf sieht für sie identisch
   aus.

   DESHALB SAGT JEDE ANFRAGE, OB SIE GEPRÜFT IST. Die Prüfung läuft über DIESELBE zweistufige
   Kette wie eine Vorlage (U2-ADR-040): das Anbieter-Zertifikat gegen den in der Anwendung
   mitgelieferten Trust-Authority-Anker, dann die Anfrage-Signatur gegen den Anbieter-Schlüssel
   AUS DIESEM ZERTIFIKAT. Kein zweiter Kanal, kein zweiter Mechanismus — und OHNE NETZ: alles
   läuft über `crypto.subtle` gegen eingebaute Schlüssel. Die erste Abbruchklausel des Auftrags
   ist damit geprüft und trifft nicht zu.

   DER VERGLEICH AM ENDE IST DER WICHTIGSTE SCHRITT: die LESBARE Anfrage muss dieselbe sein wie
   die SIGNIERTE. Ohne ihn liesse sich der Klartext austauschen und die alte Signatur daneben
   stehen lassen — der Justiziar läse das eine, die Anwendung prüfte das andere. */
const _REQUEST_OFFICE = new WeakMap();   // the subject of the certificate that was just checked, per result and per map of its templates
async function anfrageSignaturPruefen(umschlag, opts) {
  const raus = { geprueft: false, grund: null, detail: null, anbieterId: null, anbieterName: null };
  const u = (umschlag && typeof umschlag === 'object') ? umschlag : {};
  if (!u.zertifikat || !u.anfrageJws) {
    /* EINE ANFRAGE OHNE ZERTIFIKAT WIRD ANGENOMMEN, die Tür bleibt offen — kleine Stellen ohne
       Zertifikat sind die ersten, die es ausprobieren. Sie ist nur nicht geprüft, und das wird
       gesagt (Produktentscheidung, 20.08., Variante A). */
    raus.grund = 'ohne-zertifikat';
    return raus;
  }
  let cert = null;
  try { cert = await verifiziereProviderCredential(String(u.zertifikat), opts); }
  catch (e) { raus.grund = 'zertifikat-fehler'; raus.detail = String((e && e.message) || e); return raus; }
  if (!cert || !cert.gueltig) { raus.grund = 'zertifikat-ungueltig'; raus.detail = (cert && cert.grund) || ''; return raus; }
  let tv = null;
  try { tv = await _verifiziereTemplateSignatur(cert.nutzlast, String(u.anfrageJws), opts); }
  catch (e) { raus.grund = 'signatur-fehler'; raus.detail = String((e && e.message) || e); return raus; }
  if (!tv || !tv.gueltig) { raus.grund = 'signatur-ungueltig'; raus.detail = (tv && tv.grund) || ''; return raus; }
  if (_kanonischJSON(tv.nutzlast) !== _kanonischJSON(u.anfrage)) { raus.grund = 'anfrage-abweichung'; return raus; }
  const cs = tv.anbieter || {};
  /* Der Anbieter-Bezeichner kommt aus dem SIGNIERTEN Zertifikat, nicht aus dem, was die
     Anfrage über sich selbst behauptet (F3). Ein Anzeigename ist kein Beleg. */
  raus.geprueft = true;
  raus.anbieterId = cs.anbieterId || null;
  raus.anbieterName = cs.anbieterName || null;
  _REQUEST_OFFICE.set(raus, cs);
  return raus;
}

/* DER EIGENE SCHRITT VOR DEM HERAUSGEBEN — nicht ein Warnhinweis neben dem Knopf.
   Der Unterschied ist nicht kosmetisch: ein Hinweis wird gelesen wie Kleingedrucktes, ein
   Schritt, der die Hand zum Anhalten zwingt, wird bemerkt.

   DREI AUFLAGEN, und sie stehen als DATEN im Modell, damit eine Probe sie lesen kann:
     · er sagt, WOHIN die Antwort geht — nicht nur, dass etwas ungeprüft ist,
     · er ist NICHT ÜBERSPRINGBAR und NICHT VORBELEGT (ein vorausgefülltes Häkchen wäre
       derselbe Warnhinweis in anderer Form),
     · eine GEPRÜFTE Anfrage bekommt ihn NICHT — sonst gewöhnt sich der Mensch daran und
       klickt ihn überall durch, und dann wirkt er dort nicht mehr, wo er soll. */
async function anfrageBestaetigungModell(anfrage, pruef) {
  if (pruef && pruef.geprueft === true) return null;
  const g = anfragePruefen(anfrage);
  const a = g.gueltig ? g.anfrage : null;
  let abdruck = null;
  const jwk = a && a.antwort && a.antwort.publicKeyJwk;
  if (jwk) { try { abdruck = await _jwkThumbprint(jwk); } catch (e) { abdruck = null; } }
  const wohin = [];
  if (a) {
    wohin.push({ was: 'von', wert: a.von });
    if (a.antwort.an) wohin.push({ was: 'an', wert: a.antwort.an });
    if (abdruck) wohin.push({ was: 'schluessel', wert: abdruck });
  }
  return {
    noetig: true,
    titel: STRINGS.anfrageUngeprueftTitel,
    text: STRINGS.anfrageUngeprueftText,
    wohin,
    bestaetigung: STRINGS.anfrageUngeprueftBestaetigung,
    vorbelegt: false,
    ueberspringbar: false,
  };
}

/* ══ ZUG 6 — DER ORT, AN DEM EINE ANFRAGE ANKOMMT ═════════════════════════════════════════
   Datei, Link und QR führen an DENSELBEN Ort: alle drei tragen denselben Text, und dieser
   eine Leser nimmt ihn. Drei Leser wären drei Gelegenheiten, verschieden falsch zu liegen. */
const ANFRAGE_LINK_MARKE = 'anfrage=';
function _anfrageB64uZuText(s) {
  try { return _jwsB64uToString(String(s)); } catch (e) { return null; }
}
/* Nimmt: den Dateiinhalt (JSON), einen eingefügten QR-Text (derselbe JSON) oder einen Link
   mit `#anfrage=<base64url>`. Liefert den Umschlag ODER null — NIE einen erfundenen. */
function anfrageAusText(text) {
  let t = String(text == null ? '' : text).trim();
  if (!t) return null;
  const i = t.indexOf(ANFRAGE_LINK_MARKE);
  if (i >= 0 && t.charAt(0) !== '{') {
    const roh = t.slice(i + ANFRAGE_LINK_MARKE.length).split('&')[0].trim();
    const entpackt = _anfrageB64uZuText(roh);
    if (!entpackt) return null;
    t = entpackt.trim();
  }
  let o = null;
  try { o = JSON.parse(t); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  // Zwei Formen sind zulässig: der Umschlag mit Signatur — oder die blosse Anfrage.
  const umschlag = (o.anfrage && typeof o.anfrage === 'object') ? o : { anfrage: o };
  if (!anfragePruefen(umschlag.anfrage).gueltig) return null;
  return {
    format: ANFRAGE_FORMAT_ID + '@' + ANFRAGE_FORMAT_VERSION,
    anfrage: umschlag.anfrage,
    zertifikat: (typeof umschlag.zertifikat === 'string') ? umschlag.zertifikat : null,
    anfrageJws: (typeof umschlag.anfrageJws === 'string') ? umschlag.anfrageJws : null,
  };
}
/* KOMPAKTE TRANSPORTFORM (U2-ADR-460, v851). Eine Anfrage mit zwölf bis sechzehn Feldern ist als Link zu lang für einen QR, den
   eine Handykamera vom Aushang liest; der QR trägt darum einen Kurzlink, und der leitet hierher weiter — mit der Anfrage im Fragment.
   Damit dieser Link kürzer wird, reist die Anfrage als `z1.` + base64url(deflate-raw(Transporttext)). Transporttext ist der
   Standard-JWS der Anfrage, ein Anbieter-Zertifikat folgt mit `~` angehängt; die Anfrage selbst ist die JWS-Nutzlast und steht nicht
   doppelt. Der Punkt kommt in base64url nicht vor — die alte Form (base64url des Umschlag-JSON) bleibt unverwechselbar und gültig.
   Entpackt wird mit dem eingebauten DecompressionStream des Browsers, in Stücken, mit einer festen Grenze: ein kleiner Eingang, der
   sich zu Megabytes aufbläht (Dekompressionsbombe), bricht ab, bevor er gesammelt ist. Die App lädt dabei nichts nach. */
const ANFRAGE_KOMPAKT_PRAEFIX = 'z1.';
const ANFRAGE_KOMPAKT_MAX_BYTES = 64 * 1024;
async function _anfrageInflateBegrenzt(bytes, max) {
  if (typeof DecompressionStream !== 'function' || typeof ReadableStream !== 'function') return null;
  let leser;
  try {
    const quelle = new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } });
    leser = quelle.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  } catch (e) { return null; }
  const teile = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      n += value.length;
      if (n > max) { try { await leser.cancel(); } catch (e) { /* schon zu */ } return null; }
      teile.push(value);
    }
  } catch (e) { return null; }
  const aus = new Uint8Array(n);
  let o = 0;
  for (const t of teile) { aus.set(t, o); o += t.length; }
  return aus;
}
// Der kompakte Teil aus einem Link (`…#anfrage=z1.<…>`) oder einem eingefügten Text (`z1.<…>`) — sonst null.
function _anfrageKompaktRoh(text) {
  const t = String(text == null ? '' : text).trim();
  if (!t || t.charAt(0) === '{') return null;
  if (t.startsWith(ANFRAGE_KOMPAKT_PRAEFIX)) return t.slice(ANFRAGE_KOMPAKT_PRAEFIX.length);
  const i = t.indexOf(ANFRAGE_LINK_MARKE + ANFRAGE_KOMPAKT_PRAEFIX);
  if (i < 0) return null;
  return t.slice(i + ANFRAGE_LINK_MARKE.length + ANFRAGE_KOMPAKT_PRAEFIX.length).split('&')[0].trim();
}
async function anfrageAusKompakt(roh) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(roh))) return null;
  let bytes;
  try { bytes = _jwsB64uToBytes(roh); } catch (e) { return null; }
  const entpackt = await _anfrageInflateBegrenzt(bytes, ANFRAGE_KOMPAKT_MAX_BYTES);
  if (!entpackt) return null;
  let transport;
  try { transport = new TextDecoder('utf-8', { fatal: true }).decode(entpackt); } catch (e) { return null; }
  const stuecke = transport.split('~');
  if (stuecke.length > 2) return null;
  const [jws, zertifikat] = stuecke;
  const teile = jws.split('.');
  if (teile.length !== 3 || !teile.every((x) => /^[A-Za-z0-9_-]+$/.test(x))) return null;
  let anfrage = null;
  try { anfrage = JSON.parse(_jwsB64uToString(teile[1])); } catch (e) { return null; }
  if (!anfrage || typeof anfrage !== 'object' || Array.isArray(anfrage)) return null;
  if (!anfragePruefen(anfrage).gueltig) return null;
  return {
    format: ANFRAGE_FORMAT_ID + '@' + ANFRAGE_FORMAT_VERSION,
    anfrage,
    zertifikat: (typeof zertifikat === 'string' && zertifikat) ? zertifikat : null,
    anfrageJws: jws,
  };
}
// Beide Formen: kompakt (asynchron, entpacken) oder wie bisher.
async function anfrageAusTextAsync(text) {
  const roh = _anfrageKompaktRoh(text);
  return roh !== null ? anfrageAusKompakt(roh) : anfrageAusText(text);
}
/* v929: WARUM ein eingefügter Text keine Anfrage ergab. `anfrageAusText` gibt bei jeder Ablehnung null zurück; der Grund aus
   `anfragePruefen` ging dabei verloren, und „zu neu“ sah aus wie „keine Anfrage“. Liest dieselben zwei Formen (Text, Link),
   ohne Signatur und ohne etwas zu merken. null heißt: kein lesbares JSON, also wirklich keine Anfrage. */
function anfrageAblehnungsGrund(text) {
  let t = String(text == null ? '' : text).trim();
  if (!t) return null;
  const i = t.indexOf(ANFRAGE_LINK_MARKE);
  if (i >= 0 && t.charAt(0) !== '{') {
    const entpackt = _anfrageB64uZuText(t.slice(i + ANFRAGE_LINK_MARKE.length).split('&')[0].trim());
    if (!entpackt) return null;
    t = entpackt.trim();
  }
  let o = null;
  try { o = JSON.parse(t); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const g = anfragePruefen((o.anfrage && typeof o.anfrage === 'object') ? o.anfrage : o);
  return g.gueltig ? null : g;
}
async function anfrageAusEingabeAsync(text) {
  /* Eine Serie (VDQR|) der kompakten Form, wie das Studio sie ausgibt (U2-ADR-460, Nachtrag 22.11.2026): erst zusammensetzen, dann
     wie ein eingefügtes z1.… entpacken. Ein fehlender Teil wird wie bisher benannt; Signatur und Prüfung laufen unverändert danach.
     Probe: tests/anfrage-qr-ohne-fremde-kurzadresse.test.js. */
  const zeilen = String(text == null ? '' : text).split(/[\r\n]+/).map(z => z.trim()).filter(z => z.startsWith('VDQR|'));
  if (zeilen.length) {
    const z = qrTeileZusammensetzen(zeilen);
    if (z.fertig && _anfrageKompaktRoh(z.text) !== null) {
      const umschlag = await anfrageAusTextAsync(z.text);
      return umschlag ? { ok: true, grund: null, umschlag, gesamt: z.gesamt, empfangen: z.empfangen, fehlend: [] }
                      : { ok: false, grund: 'keine-anfrage', fehlend: [], gesamt: z.gesamt, empfangen: z.empfangen };
    }
    return anfrageAusTeilen(zeilen);
  }
  if (_anfrageKompaktRoh(text) === null) return anfrageAusEingabe(text);
  const umschlag = await anfrageAusTextAsync(text);
  return umschlag ? { ok: true, grund: null, umschlag, fehlend: [] } : { ok: false, grund: 'keine-anfrage', fehlend: [] };
}
/* DIE GEGENRICHTUNG STEHT NICHT HIER. Einen Link BAUT der Erzeuger (Zug 5), nicht die
   Bürger-Anwendung — sie empfängt. Ein Bauweg im Kern hätte in ihr keinen Aufrufer und wäre
   genau die Sorte Name, die nur der Test erreicht (A253). */
/* MEHRTEILIG (Kette, Auftrag 8): Auftrag 7 las EINEN QR-Teil. Eine Anfrage mit zwölf Feldern
   und einem Schlüssel passt in keinen einzelnen QR — sie kommt als Serie „Teil i von n", und
   seit dem Produktkonzept vom 19./20.08. ist das der REGELFALL, nicht die Notlösung.
   Ein FEHLENDER Teil wird BENANNT, nicht als Teilergebnis ausgegeben: eine halbe Anfrage,
   die aussieht wie eine ganze, ist der teuerste Fehlschlag dieses Wegs. */
function anfrageAusTeilen(teile) {
  const z = qrTeileZusammensetzen(teile);
  if (!z.fertig) return { ok: false, grund: z.grund, fehlend: z.fehlend || [], gesamt: z.gesamt || 0, empfangen: z.empfangen || 0 };
  const umschlag = anfrageAusText(z.text);
  if (!umschlag) return { ok: false, grund: 'keine-anfrage', fehlend: [], gesamt: z.gesamt, empfangen: z.empfangen };
  return { ok: true, grund: null, umschlag, gesamt: z.gesamt, empfangen: z.empfangen, fehlend: [] };
}
/* Was in das Eingabefeld eingefügt wurde, kann EINES von dreien sein: eine Datei, ein Link
   oder eine Handvoll gescannter QR-Rahmen (einer je Zeile). EIN Leser für alle drei — wer
   hier drei baut, baut drei Gelegenheiten, verschieden falsch zu liegen. */
function anfrageAusEingabe(text) {
  const zeilen = String(text == null ? '' : text).split(/[\r\n]+/)
    .map(z => z.trim()).filter(z => z.startsWith('VDQR|'));
  if (zeilen.length) return anfrageAusTeilen(zeilen);
  const umschlag = anfrageAusText(text);
  return umschlag ? { ok: true, grund: null, umschlag, fehlend: [] }
                  : { ok: false, grund: 'keine-anfrage', fehlend: [] };
}

/* Der Zustand wird BERECHNET, nicht geglaubt: „abgelaufen" ist eine Aussage über die Uhr, und
   ein gespeicherter Zustand von gestern wäre morgen falsch. Ein ausdrücklich abgelegter
   Zustand bleibt der Rückfall — Einträge aus der Zeit vor dieser Stufe tragen keine Daten. */
function anfrageZustand(eintrag, jetzt) {
  if (!eintrag || typeof eintrag !== 'object') return 'offen';
  if (eintrag.beantwortetAm) return 'beantwortet';
  if (eintrag.abgelehntAm) return 'abgelehnt';   // Schema 102: die Person hat abgelehnt; vor „abgelaufen“, denn ihre Entscheidung ist die Aussage
  if (anfrageAbgelaufen(eintrag.anfrage || eintrag, jetzt)) return 'abgelaufen';
  if (ANFRAGE_ZUSTAENDE.indexOf(eintrag.zustand) >= 0) return eintrag.zustand;
  return 'offen';
}
/* Die Anfrage wird BEHALTEN (Schema 68). Sie muss es: „offen · beantwortet · abgelaufen" sind
   Aussagen über die Zeit, und eine Anfrage, die beim Schliessen der Anwendung verschwindet,
   kann nie „beantwortet" gewesen sein.
   IHRE IDENTITÄT ist `anbieterId` + `vorgang` — dieselbe Bauart wie die Vorlagen-Identität aus
   Auftrag 6, Zug 2. Über den Wortlaut zu deduplizieren hiesse: dieselbe Anfrage, zweimal
   zugestellt, stünde zweimal da. */
/* What an entry says about its request, from the request and the check of its envelope: one place for receiving and for reading. */
function _requestFields(a, pruef) {
  return {
    vorgang: a.vorgang, von: (pruef && pruef.anbieterName) || a.von, anbieterId: (pruef && pruef.anbieterId) || a.anbieterId || null,
    zweck: a.zweck, grundlage: a.grundlage, gueltigBis: a.gueltigBis, geprueft: !!(pruef && pruef.geprueft), anfrage: a,
  };
}
/* Whether a request is checked is computed, never taken from the entry (U2-ADR-152 no. 7): an entry can come from an imported file, and a certificate
   can have run out or been withdrawn since (finding ANFRAGE-GEPRUEFT-WIRD-GEGLAUBT, 27.12.2026). With a valid signature everything comes from the signed
   request, the key for the answer too; without one the entry counts as not checked. Kept beside the entry, never in the depot. */
const _REQUEST_NOW = new WeakMap();
function _requestNow(entry) { return entry ? Object.assign({}, entry, _REQUEST_NOW.get(entry) || { geprueft: false }) : entry; }
function _keepRequestCheck(entry, pruef) {
  const g = (pruef && pruef.geprueft === true) ? anfragePruefen(_anfrageUmschlagAusEintrag(entry).anfrage) : null;
  _REQUEST_NOW.set(entry, (g && g.gueltig) ? _requestFields(g.anfrage, pruef) : { geprueft: false });
  return _requestNow(entry);
}
async function _checkRequestNow(entry) {
  let p = null;
  try { p = await anfrageSignaturPruefen(_anfrageUmschlagAusEintrag(entry)); } catch (e) { p = null; }
  return _keepRequestCheck(entry, p);
}
/* The list shows the same state as the opened request. Entries that are not checked yet are checked once; then the view is drawn again. */
async function _checkRequestsOfList(redraw) {
  const open = anfragenListe().filter((e) => e && typeof e === 'object' && !_REQUEST_NOW.has(e));
  if (!open.length) return;
  const checked = await Promise.all(open.map(_checkRequestNow));
  if (checked.some((e) => e.geprueft)) redraw();
}
function anfrageMerken(umschlag, pruef) {
  if (!data) return { ok: false, grund: 'kein-depot' };
  const u = (umschlag && umschlag.anfrage) ? umschlag : { anfrage: umschlag };
  const g = anfragePruefen(u.anfrage);
  if (!g.gueltig) return { ok: false, grund: g.grund };
  const a = g.anfrage;
  if (!Array.isArray(data.anfragen)) data.anfragen = [];
  const anbieter = (pruef && pruef.anbieterId) || a.anbieterId || null;
  const i = data.anfragen.findIndex(x => x && x.vorgang === a.vorgang
    && String(x.anbieterId || '') === String(anbieter || ''));
  const eintrag = (i >= 0) ? data.anfragen[i] : { id: uuidV4(), empfangenAm: new Date().toISOString(), beantwortetAm: null };
  Object.assign(eintrag, _requestFields(a, pruef));
  // Der signierte Umschlag bleibt am Eintrag: beim Herausgeben wird FRISCH geprüft, nicht dem Flag oben geglaubt.
  /* Die ROHE signierte Anfrage mit: geprüft wird gegen sie, nicht gegen die bereinigte Fassung oben (die trägt kein modulTyp und
     ein anbieterId null und wiche darum immer ab — Befund ANFRAGE-GESPEICHERT-NIE-GEPRUEFT, 16.10.2026). */
  eintrag.umschlag = (u.zertifikat && u.anfrageJws)
    ? { zertifikat: String(u.zertifikat), anfrageJws: String(u.anfrageJws), anfrage: JSON.parse(JSON.stringify(u.anfrage)) } : null;
  if (i < 0) data.anfragen.push(eintrag);
  _keepRequestCheck(eintrag, pruef);
  markiereUngespeichert(1);
  return { ok: true, eintrag, neu: i < 0 };
}
/* Ablehnen (U-9, Schema 102): gesendet wird nichts, die Anfrage verlässt „offen“ und trägt das Datum. „Wieder öffnen“ nimmt es zurück. */
function anfrageAblehnen(id) {
  const e = anfrageEintragFuerId(id);
  if (!e) return { ok: false, grund: 'unbekannt' };
  if (e.beantwortetAm) return { ok: false, grund: 'beantwortet' };
  e.abgelehntAm = new Date().toISOString();
  markiereUngespeichert(1);
  return { ok: true, eintrag: e };
}
function anfrageWiederOeffnen(id) {
  const e = anfrageEintragFuerId(id);
  if (!e || !e.abgelehntAm) return { ok: false, grund: 'nicht-abgelehnt' };
  delete e.abgelehntAm;
  markiereUngespeichert(1);
  return { ok: true, eintrag: e };
}
function anfrageBeantwortetVermerken(vorgang, anbieterId) {
  if (!data || !Array.isArray(data.anfragen)) return { ok: false, grund: 'keine' };
  const e = data.anfragen.find(x => x && x.vorgang === vorgang
    && String(x.anbieterId || '') === String(anbieterId || ''));
  if (!e) return { ok: false, grund: 'unbekannt' };
  e.beantwortetAm = new Date().toISOString();
  markiereUngespeichert(1);
  return { ok: true, eintrag: e };
}

/* ══ ZUG 7 — DIE ANFRAGE ALS EINSTIEG ═════════════════════════════════════════════════════
   *Jemand bekommt eine Anfrage und hat noch kein Depot.* Das ist der stärkste Verbreitungsweg,
   den es gibt: die Anfrage führt in ein leeres Depot und von dort durch GENAU die Felder, die
   sie verlangt — nicht durch 178 andere.

   Rein/testbar: die Schritte entstehen hier, der Bildschirm zeigt sie nur. Pflichtfelder
   zuerst, weil die Reihenfolge der Anfrage die Reihenfolge der Institution ist und nicht die
   der Dringlichkeit. Unbekannte Kennungen führen durch NICHTS — sie werden benannt (Zug 3). */
function anfrageEinstiegSchritte(anfrage, pruef) {
  const g = anfragePruefen(anfrage);
  if (!g.gueltig) return { ok: false, grund: g.grund, schritte: [] };
  const schritte = [], unbekannt = [];
  for (const f of g.anfrage.felder) {
    // Vorlagenfelder nur über die eine Prüfung (U2-ADR-366-Nachtrag); gesperrt sieht aus wie unbekannt.
    const r = anfrageVorlagenfeldPruefen(f.kennung, pruef || null, data);
    if (r.art === 'gesperrt') { unbekannt.push({ kennung: f.kennung, grund: 'unbekannt' }); continue; }
    const k = r.art === 'vorlage' ? r.intern : f.kennung;
    const p = kennungPruefen(k);
    if (!p.ok) { unbekannt.push({ kennung: f.kennung, grund: p.grund }); continue; }
    const sel = kennungZuSelektor(k);
    const def = kennungFeldDef(k);
    schritte.push({ kennung: f.kennung, bereich: sel.sektorId, feld: sel.feldId,
      label: def && def.label, typ: (def && def.typ) || 'text',
      zweck: f.zweck, pflicht: f.pflicht });
  }
  schritte.sort((a, b) => (a.pflicht === b.pflicht) ? 0 : (a.pflicht ? -1 : 1));
  return { ok: true, anfrage: g.anfrage, schritte, unbekannt };
}

/* ══ STELLENKENNUNG-BLOCK (U2-ADR-501 Abschnitt B, Punkte 9 und 10) — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Die EINE Stelle, die aus einer rohen Kennung die Kennung der Stelle baut: `aud` der signierten Antwort und (ab V2) die Eingabe der
   Ableitung je Stelle. Kein Krypto-Aufruf. Der Kern nutzt ihn bis zum Bau der Ableitung und des Signierens nicht; die Lese-App liest
   damit `aud`. Spiegel-Probe: tests/stellenkennung-spiegel.test.js.
   FORM:  signiert:<art>:<länge>:<kennung>   (art = anbieter | dns | org)
          unsigniert:<länge>:<kennung>
   <länge> ist die Zahl der UTF-8-Bytes der normalisierten Kennung, vier Dezimalziffern mit führenden Nullen (feste Breite, ADR Punkt 9).
   Zwei Domänen trennen eine geprüfte Kennung von einer, die eine Anfrage nur über sich behauptet; eine unsignierte Anfrage mit fremder
   Kennung ergibt so nie die Kennung einer geprüften Stelle.
   GEWÄHLT, weil das ADR es offen läßt (im Bericht gelistet):
     · Längenpräfix als vier Dezimalziffern im Text (nicht als Bytes); Kennungen über 9999 Byte sind ungültig.
     · Normalisierung: NFC, Leerraum außen weg; Steuerzeichen sind ungültig.
       dns: ASCII-Kleinschreibung, ein Punkt am Ende fällt weg, nur Buchstaben/Ziffern/Bindestrich/Punkt.
       anbieter und unsigniert: Kleinschreibung (wie die Anbieter-Kennung beim Einlass, `_textsatzBelegtEintragen`).
       org (organizationIdentifier aus dem Subject, Punkt 10): unverändert bis auf Leerraum außen — die Schreibweise gehört dem Register.
     · Art `org` ist ergänzt: Punkt 9 nennt nur Anbieter und DNS, Punkt 10 nimmt für x509_hash das organizationIdentifier.
   EINGABE: { ausZertifikat: true, art, kennung } für eine Kennung aus einem geprüften Zertifikat (Domäne `signiert:`),
            { ausZertifikat: false, kennung } für eine Kennung, die nur die Anfrage nennt (Domäne `unsigniert:`).
   Ungültige Eingabe ergibt `null`, nie eine Teil-Kennung. */
const STELLENKENNUNG_ARTEN = Object.freeze(['anbieter', 'dns', 'org']);
function stellenKennung(roh) {
  const r = (roh && typeof roh === 'object') ? roh : {};
  if (typeof r.kennung !== 'string') return null;
  let k = r.kennung.normalize('NFC').trim();
  if (!k || /[\u0000-\u001f\u007f]/.test(k)) return null;
  let kopf;
  if (r.ausZertifikat === true) {
    if (!STELLENKENNUNG_ARTEN.includes(r.art)) return null;
    if (r.art === 'dns') {
      k = k.replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/\.$/, '');
      if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(k) || k.includes('..')) return null;
    } else if (r.art === 'anbieter') {
      k = k.toLowerCase();
    }
    kopf = 'signiert:' + r.art + ':';
  } else if (r.ausZertifikat === false) {
    if (r.art !== undefined) return null;
    k = k.toLowerCase();
    kopf = 'unsigniert:';
  } else {
    return null;
  }
  const laenge = new TextEncoder().encode(k).length;
  if (laenge > 9999) return null;
  return kopf + String(laenge).padStart(4, '0') + ':' + k;
}
/* Die Umkehrung, nur zum Anzeigen und Vergleichen: zerlegt eine Kennung in Herkunft der Kennung (ausZertifikat), Art und Kennung, prüft die Länge und daß die
   Kennung schon normalisiert ist (stellenKennung ergibt wieder denselben Text). Sonst `null`. */
function stellenKennungTeile(text) {
  if (typeof text !== 'string') return null;
  const m = /^(signiert):(anbieter|dns|org):(\d{4}):([\s\S]*)$/.exec(text) || /^(unsigniert):()(\d{4}):([\s\S]*)$/.exec(text);
  if (!m) return null;
  const teile = m[2] ? { ausZertifikat: true, art: m[2], kennung: m[4] } : { ausZertifikat: false, kennung: m[4] };
  return stellenKennung(teile) === text ? teile : null;
}
/* ══ ENDE STELLENKENNUNG-BLOCK ══ */
/* ══ DER VERSCHLÜSSELTE RÜCKWEG (Kette, Auftrag 8, Zug 1 — 20.08.2026) ═════════════════════
   *Danach empfängt die Institution, ohne etwas zu installieren.*

   ZWEI VERFAHREN, WEIL ES ZWEI LAGEN GIBT:

     · EINMALPASSWORT FÜR EINEN VORGANG — die Pflegeheim-Aufnahme, EIN Mensch, EIN Vorgang.
       Seit U2-ADR-449 als PBES2 im JWE, `p2c` fest 600.000 (s. ANTWORT-JWE-BLOCK), ausserhalb
       des gepinnten Krypto-Blocks.

     · SCHLÜSSELPAAR FÜR VIELE ANTWORTENDE — der Arbeitgeber, der zweihundert Menschen fragt.
       Ein Einmalpasswort je Mensch wäre unbedienbar. Der öffentliche Teil reist in der Anfrage
       (`antwort.publicKeyJwk`), die Bürgerin erzeugt einen FLÜCHTIGEN Schlüssel dazu.

   WARUM ECDH ÜBER P-256 UND NICHT X25519, und das ist gemessen statt gewählt: X25519 gibt es
   in WebCrypto erst seit Firefox 132 (11/2024) und Chrome 133 (02/2025); ECDH über P-256 seit
   der ersten WebCrypto-Fassung. Der Massstab dieses Auftrags ist der Tresen einer Behörde —
   „was am Rechner grün ist und am Tresen nicht funktioniert, ist nicht fertig". Ein Rechner
   mit Chrome 120 liest die Antwort mit P-256 und gar nicht mit X25519. Gemessen am
   20.08.2026 in Chromium 151 und Firefox: BEIDE Kurven laufen dort — die Entscheidung fällt
   für die Rechner, die NICHT im Labor stehen. Die SIGNATUR bleibt unberührt Ed25519; das hier
   ist ein anderer Schlüssel für einen anderen Zweck, und Signier- und Verschlüsselungs-
   Schlüssel zu vermischen wäre ohnehin falsch.

   DER GEPINNTE KRYPTO-BLOCK (Generation 4) IST UNBERÜHRT. Die Abbruchklausel ist geprüft und
   trifft nicht zu: hier entsteht kein Depot-Umschlag, kein Master-Schlüssel wird abgeleitet,
   keine Konstante des Blocks gelesen oder geändert.

   ⚠ AUFLAGE, dieselbe wie beim Angehörigen-Cache und beim SHL-JWE: NEUE sicherheitskritische
   Krypto geht VOR Produktivschaltung durch eine eigene externe Krypto-Review-Runde. */
/* ══ SCHLÜSSEL JE STELLE UND SIGNIERTE ANTWORT (U2-ADR-501 Abschnitt B und C, Wagen V4, 16.10.2026) ══════════════════════════
   Die Person signiert jede Antwort an eine Stelle mit einem Schlüssel NUR FÜR DIESE STELLE, bei einer ungeprüften Stelle NUR FÜR
   DIESE ANFRAGE (Nachtrag 02.11.2026), und nur, wenn der Browser Ed25519 kann (sign-then-encrypt): JWS Compact im JWE,
   der JWE-Kopf trägt `cty` `JWT`. Gelesen wird das seit der Lese-App von v930 und im Studio seit v931 (Wagen V3/V3b).
   SCHALTER: ANTWORT_SIGNIEREN ist an (Umlege-Wagen, Fassung v931). v930 hat das Lesen zum ersten Mal ausgeliefert (Punkt 13);
   eine Probe hält, dass der Schalter nur an ist, wenn v930 im Register der ausgelieferten Fassungen steht.
   ABLEITUNG (Punkt 9): crypto/answer-key.js, vom Bau eingesetzt; dort stehen die festen Texte, aus denen die Schlüssel entstehen. Der Kern gibt
   nur den Antwort-Seed des Depots hinein (_antwortSeedHolen).
   NUTZLAST (Punkt 11, Vertrag aus V3): der Datensatz wie bisher, dazu `iat`, `aud` = stellenKennung der Stelle (Domäne signiert:
   nur, wenn die Anfrage beim Herausgeben FRISCH gegen ihr Zertifikat geprüft ist; sonst unsigniert: mit der Kennung, die die
   Anfrage nennt) und `anfrageAbdruck` (SHA-256 über die kanonische Anfrage, base64url). `anfrage.vorgang` steht im Datensatz.
   OHNE ED25519 im Browser bleibt die Antwort unsigniert, aber nicht still (Punkt 30, Wort der Gegenlesung 16.10.2026): die Person
   liest es vor dem Senden in einem Satz, und der Datensatz trägt im verschlüsselten Teil `unsigniert: "browser"`. Lese-App und
   Studio zeigen sie dann als „unsigniert (Browser ohne Ed25519)“, nicht als Antwort einer älteren Fassung. */
const ANTWORT_SIGNIEREN = true;
const ANTWORT_JWS_TYP_SCHREIBEN = 'vivodepot-antwort+jwt';
/* Der Signaturschlüssel der Person für EINE Stelle: { schluessel (nicht extrahierbar), jwk (öffentlich), kid }. `ziel` wie bei
   _antwortSeedHolen (ein Depot-Objekt außerhalb der offenen Sitzung, für Proben). `zusatz`: der Abdruck der Anfrage, Pflicht für
   unsigniert:. Die einzige Stelle, die den Seed für eine Ableitung holt; crypto/answer-key.js überschreibt ihn danach. */
async function antwortSchluesselJeStelle(kennung, ziel, domaene, zusatz) {
  return ANSWER_KEY_FUNCTIONS.placeKey(() => _antwortSeedHolen(ziel), kennung, domaene, zusatz);
}
/* Die Kennung der Stelle für `aud`: signiert: nur bei frisch geprüftem Zertifikat (anbieterId aus dem Zertifikat), sonst unsigniert:
   mit der Kennung, die die Anfrage nennt (oder ihrem Absender). `null`, wenn keine Kennung entsteht. */
function antwortAudKennung(anfrage, pruef) {
  if (pruef && pruef.geprueft === true && pruef.anbieterId) return stellenKennung({ ausZertifikat: true, art: 'anbieter', kennung: String(pruef.anbieterId) });
  const a = anfrage || {};
  const k = (typeof a.anbieterId === 'string' && a.anbieterId.trim()) ? a.anbieterId : (typeof a.von === 'string' ? a.von : '');
  return stellenKennung({ ausZertifikat: false, kennung: k });
}
/* Signiert den Datensatz für die Stelle. Liefert den JWS, oder null ohne Ed25519 im Browser. */
async function antwortSignieren(datensatz, anfrage, pruef, opt) {
  if (!(await ed25519Verfuegbar())) return null;
  const aud = antwortAudKennung(anfrage, pruef);
  if (!aud) throw new Error('antwort-signatur:keine-kennung');
  const abdruckBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON(anfrage))));
  const zusatz = aud.startsWith('unsigniert:') ? abdruckBytes : undefined;
  const s = await antwortSchluesselJeStelle(aud, opt && opt.ziel, undefined, zusatz);
  const abdruck = _jwsB64uFromBytes(abdruckBytes);
  const nutzlast = Object.assign({}, datensatz, { iat: Math.floor(((opt && opt.jetzt) ? new Date(opt.jetzt) : new Date()).getTime() / 1000), aud, anfrageAbdruck: abdruck });
  return _signJWS(nutzlast, s.schluessel, { typ: ANTWORT_JWS_TYP_SCHREIBEN, kid: s.kid, jwk: s.jwk });
}
/* ══ ENDE SCHLÜSSEL JE STELLE UND SIGNIERTE ANTWORT ══ */
/* DER EINE EINSTIEG: die Anfrage sagt, welches Verfahren gilt. Ein Aufrufer, der selbst
   wählte, wäre die Stelle, an der die zwei Verfahren auseinanderlaufen.
   Seit U2-ADR-449 (v833) schreibt er die Antwort als JWE (s. ANTWORT-JWE-BLOCK). Der eigene Umschlag v1 (U2-ADR-153) ist
   seit 05.10.2026 aus dem Kern entfernt: Schreiber, Öffner, AAD, ECDH-Helfer und `_angDeriveKey`. Nur die Lese-App öffnet
   v1 noch, für Antworten aus der Zeit davor; die Rückwärts-Probe liest dafür eine eingefrorene Fixture
   (tests/fixtures/antwort-v1-umschlaege.json). Wächter: tests/kern-antwort-v1-entfernt.test.js. */
async function antwortVerschluesseln(datensatz, anfrage, opt) {
  const g = anfragePruefen(anfrage);
  if (!g.gueltig) throw new Error('anfrage-nicht-lesbar:' + g.grund);
  const a = g.anfrage;
  // Die Kennung der Antwort: zufällig, je Antwort neu; im Kopf, in apv und im Chiffrat (U2-ADR-520 Nr. 3). Das Aktenzeichen bleibt
  // im Chiffrat.
  const kennung = _jweB64u(crypto.getRandomValues(new Uint8Array(16)));
  const meta = { kennung, anbieterId: (opt && opt.anbieterId) || a.anbieterId || '' };
  datensatz = Object.assign({}, datensatz, { anfrage: Object.assign({}, datensatz && datensatz.anfrage, { kennung }) });
  /* Wagen V4: hinter dem Schalter jede Antwort signiert (sign-then-encrypt). `opt.pruef` ist die FRISCHE Prüfung der Anfrage beim
     Herausgeben (signiert: nur dann); ohne Ed25519 bleibt der Klartext wie bisher. */
  const jws = ANTWORT_SIGNIEREN ? await antwortSignieren(datensatz, anfrage, opt && opt.pruef, opt) : null;
  if (jws) meta.cty = 'JWT';
  const klartext = jws || JSON.stringify(ANTWORT_SIGNIEREN ? Object.assign({}, datensatz, { unsigniert: 'browser' }) : datensatz);
  /* TODESFALL B (20.11.2026): wer die Antwort zusätzlich als PDF an die Stelle gibt, legt genau diesen Klartext als Anhang bei,
     byte-gleich zu dem, was verschlüsselt hinausgeht. Der Rückruf sieht den Klartext nur; er ändert nichts am Verschlüsseln. */
  if (opt && typeof opt.klartextGesehen === 'function') opt.klartextGesehen(klartext);
  if (a.antwort.art === 'schluesselpaar') return antwortJweSchluessel(klartext, a.antwort.publicKeyJwk, meta);
  return antwortJwePasswort(klartext, (opt && opt.passwort) || '', meta);
}

/* ══ ANTWORT-JWE-BLOCK (U2-ADR-449) — der gemeinsame Teil, in vivodepot.html, vivodepot-lesen.html und vivodepot-studio.html zeichengleich ══════
   Die Antwort auf eine Anfrage als JWE nach RFC 7516 (Compact Serialization), statt des eigenen Umschlags aus U2-ADR-153.
   Ein fremdes System kann sie mit jeder JOSE-Bibliothek öffnen; gemessen am 29.09.2026 in beide Richtungen gegen `jose`.
   Zwei Verfahren, dieselben wie bisher:
     · Schlüsselpaar: `alg` ECDH-ES direkt (RFC 7518 §4.6) auf P-256. Die Bürgerin erzeugt ein FLÜCHTIGES Paar; nur dessen
       öffentlicher Teil reist als `epk`. Die Kennung der Antwort geht als `apv` in die Concat KDF: eine umetikettierte Kennung
       ergibt einen anderen Schlüssel und damit einen GCM-Fehlschlag. Die Kurve bleibt P-256 (U2-ADR-153: X25519 fehlt auf
       älteren Rechnern am Tresen).
     · Einmalpasswort: `alg` PBES2-HS512+A256KW (RFC 7518 §4.8) mit `p2c` fest ANTWORT_JWE_P2C. Der Empfänger nimmt NUR genau
       diesen Wert an — ein manipulierter Kopf mit riesigem `p2c` legte sonst die Empfängerseite lahm. Die Festlegung ist
       eigene Vorsicht: RFC 7518 nennt keine Obergrenze, RFC 8725 erwähnt `p2c` nicht.
   `enc` ist immer A256GCM. Der geschützte Kopf ist die AAD (RFC 7516 §5.1 Schritt 14): die Kennung darin ist gebunden. Der
   Kopf ist LESBAR und trägt darum nur Verfahrensangaben und eine zufällige Kennung, kein Aktenzeichen (U2-ADR-520 Nr. 3).
   Ältere Kerne schrieben `vorgang` (das Aktenzeichen) in Kopf und `apv`; die Lese-App öffnet beide Formen.
   AUFFÜLLEN: Die Gesamtlänge liegt auf einer Stufe (ANTWORT_JWE_STUFEN) oder ein Zeichen darunter — base64url erreicht eine
   Kopflänge ≡ 1 mod 4 nie. Gefüllt wird über den privaten Kopfparameter `pad` (RFC 7516 §4.3); der Klartext bleibt unberührt.
   KEINE KOMPRESSION in dieser Fassung: der Klartext trägt heute Text aus der Anfrage (Zweck, Grundlage), und Kompression
   neben fremdbestimmtem Text verrät Inhalt über die Länge (RFC 8725 §3.6). `zip` kommt erst, wenn die Anfrage nur noch auf
   eine Werk-Vorlage verweist (die FHIR-Abbildung der Anfrage); bis dahin lehnt der Leser `zip` ab.
   Von Hand gerollt über WebCrypto, wie U2-ADR-047. Konformität: Concat KDF gegen RFC 7518 Anhang C (Probe). Externe
   Krypto-Review vor Produktivschaltung, dieselbe Auflage wie U2-ADR-047 und -153.
   DREI TEILE: dieser gemeinsame (Konstanten, base64url, Concat KDF, PBES2-Schlüssel, Kopfprüfung) steht in beiden Dateien;
   das SCHREIBEN nur im Kern, das ÖFFNEN nur in der Lese-App. Der Kern braucht kein Öffnen — jeder Krypto-Aufruf, den er nicht
   braucht, wäre Angriffsfläche ohne Zweck (tools/krypto-aufrufer-pruefen.js zählt sie). */
const ANTWORT_JWE_TYP = 'vivodepot-antwort+jwe';
const ANTWORT_JWE_STUFEN = Object.freeze([1024, 2048, 3072, 4096, 6144, 8192, 12288, 16384]);
const ANTWORT_JWE_P2C = 600000;
/* GRÖSSE: Über ANTWORT_JWE_MAX_ZEICHEN erkennen antwortJweKopf und antwortJweOeffnen keine Antwort und rechnen nichts; eine
   präparierte Riesendatei legt die Empfangsseite sonst lahm. Vor dem Lesen der Datei prüft heute nur das Studio die Größe
   (antwortenOeffnen); wo eine Anwendung eine Datei noch ohne Grenze einliest, steht in tools/datei-lesen-ohne-grenze-grundlinie.json.
   Die Antwort selbst hat keine feste Obergrenze (über der letzten Stufe in 4096er-Schritten); eine Anfrage über alle Felder
   des Katalogs ergibt etwa 1 MB (geschätzt am 20.10.2026 aus dem Aufbau des Datensatzes). Die Grenze liegt weit darüber, damit
   sie keine echte Antwort abweist. */
const ANTWORT_JWE_MAX_ZEICHEN = 16 * 1024 * 1024;
const ANTWORT_JWE_PBES2 = 'PBES2-HS512+A256KW';
function _jweB64u(bytes) {
  let s = '';
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _jweAusB64u(text) {
  const s = String(text || '');
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('jwe-base64url');
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
function _jweVerbinden(teile) {
  const n = teile.reduce((s, t) => s + t.length, 0);
  const raus = new Uint8Array(n);
  let i = 0;
  for (const t of teile) { raus.set(t, i); i += t.length; }
  return raus;
}
function _jweLaenge32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
}
/* Concat KDF (NIST SP 800-56A, RFC 7518 §4.6.2): eine Runde SHA-256 über Zähler, Z und OtherInfo. Für 256 Bit genügt eine. */
async function _jweConcatKdf(z, algName, apu, apv, bits) {
  const alg = new TextEncoder().encode(algName);
  const other = _jweVerbinden([_jweLaenge32(alg.length), alg, _jweLaenge32(apu.length), apu,
    _jweLaenge32(apv.length), apv, _jweLaenge32(bits)]);
  // Eingabe (Zähler ‖ Z ‖ OtherInfo) und voller Hash tragen Schlüsselmaterial: beide im finally überschreiben, zurück geht
  // nur die Kopie, die der Aufrufer nullt (Befund JWE-KDF-ZWISCHENPUFFER).
  const eingabe = _jweVerbinden([_jweLaenge32(1), z, other]);
  let h = null;
  try {
    h = new Uint8Array(await crypto.subtle.digest('SHA-256', eingabe));
    return h.slice(0, bits / 8);
  } finally { eingabe.fill(0); if (h) h.fill(0); }
}
function _jweStufe(laenge) {
  return ANTWORT_JWE_STUFEN.find((s) => s >= laenge) || (Math.ceil(laenge / 4096) * 4096);
}
/* Rohe Schlüsselbytes (Passwort, Z, CEK) werden nach dem Import in `finally` überschrieben, wie beim Wiederherstellungs-Code
   (U2-ADR-430). Nicht extrahierbar ist jeder Schlüssel außer dem CEK im PBES2-Weg, den `wrapKey` verpacken muss. */
async function _jwePbes2Schluessel(passwort, p2s, p2c) {
  const alg = new TextEncoder().encode(ANTWORT_JWE_PBES2);
  const salt = _jweVerbinden([alg, new Uint8Array([0]), p2s]);
  const pw = new TextEncoder().encode(String(passwort).normalize('NFC'));   // NFC wie jedes Passwort vor einer Ableitung (tests/passwort-nfc-klasse.test.js)
  try {
    const basis = await crypto.subtle.importKey('raw', pw, { name: 'PBKDF2' }, false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: p2c, hash: 'SHA-512' },
      basis, { name: 'AES-KW', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  } finally { pw.fill(0); }
}
/* Rein/testbar: ist dieser Text eine Antwort-JWE? Nur die Form und der Kopf, ohne Entschlüsseln. */
function antwortJweKopf(text) {
  if (text != null && String(text).length > ANTWORT_JWE_MAX_ZEICHEN) return null;   // vor split und Regex über den ganzen Text
  const t = String(text == null ? '' : text).trim();
  const teile = t.split('.');
  if (teile.length !== 5 || !/^[A-Za-z0-9_.-]+$/.test(t)) return null;
  try {
    const kopf = JSON.parse(new TextDecoder().decode(_jweAusB64u(teile[0])));
    return (kopf && kopf.typ === ANTWORT_JWE_TYP && kopf.enc === 'A256GCM') ? kopf : null;
  } catch (e) { return null; }
}
/* ══ ENDE ANTWORT-JWE-BLOCK ══ */
/* ══ ANTWORT-JWE SCHREIBEN (U2-ADR-449) — nur im Kern; der gemeinsame Teil steht im ANTWORT-JWE-BLOCK ══ */
/* Verschlüsseln unter einem fertigen Kopf und Inhaltsschlüssel, aufgefüllt auf die Stufe. `ek` ist der verpackte Schlüssel
   (PBES2) oder leer (ECDH-ES direkt). Bis 14.12.2026 suchte die Funktion die Polsterlänge mit bis zu 14 Verschlüsselungen
   unter demselben IV; jetzt verschlüsselt sie genau einmal (s. u.). */
/* Genau EINE Verschlüsselung je IV (14.12.2026, Kryptogutachten v1070 K-13): Die Polsterlänge wird aus den Längen berechnet, nicht
   durch Probeverschlüsseln gesucht. Das GCM-Chiffrat ist so lang wie der Klartext, der Tag 16 Byte, base64url ohne Auffüllung hat
   ceil(4n/3) Zeichen. Gewählt wird wie bisher die längste Fassung, die die Stufe nicht überschreitet; das Format bleibt gleich.
   Probe: tests/antwort-jwe-ein-iv.test.js. */
async function _jweVersiegeln(kopf, cekKey, ek, klartext) {
  const klar = new TextEncoder().encode(klartext);
  const b64 = (n) => Math.ceil(n * 4 / 3);
  const kopfText = (pad) => _jweB64u(new TextEncoder().encode(JSON.stringify(pad == null ? kopf : Object.assign({}, kopf, { pad }))));
  const laenge = (k) => k.length + 4 + b64(ek.length) + b64(12) + b64(klar.length) + b64(16);
  const ohne = laenge(kopfText(null));
  const ziel = _jweStufe(ohne + 12);
  const n0 = Math.max(0, Math.floor((ziel - ohne - 12) * 3 / 4));
  let bestes = null, besteLaenge = -1;
  for (let n = Math.max(0, n0 - 6); n <= n0 + 6; n++) {
    const k = kopfText('.'.repeat(n));
    const l = laenge(k);
    if (l <= ziel && l > besteLaenge) { bestes = k; besteLaenge = l; }
  }
  if (bestes === null) return null;   // wie bisher: ohne passende Stufe keine Antwort
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(bestes), tagLength: 128 }, cekKey, klar));
  return [bestes, _jweB64u(ek), _jweB64u(iv), _jweB64u(ct.subarray(0, ct.length - 16)), _jweB64u(ct.subarray(ct.length - 16))].join('.');
}
function _jweKopfBasis(meta) {
  const m = meta || {};
  /* Ohne `anbieter` und ohne `vorgang` (U2-ADR-520 Nr. 3): der lesbare Kopf nennt weder die Stelle noch ihr Aktenzeichen. Die
     Stelle kennt sich selbst (`aud` im Chiffrat der signierten Antwort); das Aktenzeichen steht nur im Chiffrat
     (`anfrage.vorgang`). Im Kopf steht `kennung`: 16 Zufallsbytes je Antwort, in `apv` an die Schlüsselvereinbarung gebunden
     und als `anfrage.kennung` im Chiffrat (bei signierter Antwort auch in der Signatur). Ältere Kerne schrieben `vorgang`; die
     Lese-App liest beide Formen. */
  return { typ: ANTWORT_JWE_TYP, cty: m.cty === 'JWT' ? 'JWT' : 'json', enc: 'A256GCM', kennung: String(m.kennung || '') };
}
async function antwortJweSchluessel(klartext, empfaengerJwk, meta) {
  if (!empfaengerJwk || typeof empfaengerJwk !== 'object') throw new Error('jwe-empfaenger-schluessel');
  const empfaenger = await crypto.subtle.importKey('jwk', empfaengerJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // Das flüchtige Paar ist nicht extrahierbar: der öffentliche Teil lässt sich trotzdem exportieren (WebCrypto), der private nie.
  const fluechtig = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const epkVoll = await crypto.subtle.exportKey('jwk', fluechtig.publicKey);
  const epk = { kty: epkVoll.kty, crv: epkVoll.crv, x: epkVoll.x, y: epkVoll.y };
  const kopf = Object.assign({ alg: 'ECDH-ES' }, _jweKopfBasis(meta), { epk });
  const apv = new TextEncoder().encode(kopf.kennung);
  kopf.apv = _jweB64u(apv);
  let z = null, cek = null, cekKey;
  try {
    z = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: empfaenger }, fluechtig.privateKey, 256));
    cek = await _jweConcatKdf(z, 'A256GCM', new Uint8Array(0), apv, 256);
    cekKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  } finally { if (z) z.fill(0); if (cek) cek.fill(0); }
  return _jweVersiegeln(kopf, cekKey, new Uint8Array(0), klartext);
}
async function antwortJwePasswort(klartext, passwort, meta) {
  if (typeof passwort !== 'string' || !passwort) throw new Error('jwe-kein-passwort');
  const p2s = crypto.getRandomValues(new Uint8Array(16));
  const kw = await _jwePbes2Schluessel(passwort, p2s, ANTWORT_JWE_P2C);
  const cekKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const ek = new Uint8Array(await crypto.subtle.wrapKey('raw', cekKey, kw, { name: 'AES-KW' }));
  const kopf = Object.assign({ alg: ANTWORT_JWE_PBES2 }, _jweKopfBasis(meta), { p2s: _jweB64u(p2s), p2c: ANTWORT_JWE_P2C });
  return _jweVersiegeln(kopf, cekKey, ek, klartext);
}
/* ══ ENDE ANTWORT-JWE SCHREIBEN ══ */
/* ══ EMPFÄNGER-JWE-BLOCK (L9, 18.12.2026; Nachtrag zu U2-ADR-156) — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Die Empfängerdatei ist eine JWE in kompakter Form (RFC 7516), passwortbasiert mit PBES2-HS512+A256KW und A256GCM (RFC 7518 §4.8,
   §5.3). Dieser Block prüft den Kopf und öffnet; er nutzt nur die Bausteine des ANTWORT-JWE-BLOCKS (_jweAusB64u, _jweVerbinden,
   _jwePbes2Schluessel, ANTWORT_JWE_PBES2, ANTWORT_JWE_P2C), der selbst zeichengleich bleibt. Geschrieben wird nur im Kern.
   Spiegel-Probe: tests/empfaenger-datei-jwe.test.js [Empfänger-JWE·Spiegel].
   KRYPTO-DURCHSICHT 18.12.2026, je Punkt eine Probe mit Rot-Beweis in derselben Datei:
     (1) Der Kopf trägt genau alg, enc, p2s, p2c, typ, cty und kennung; jedes andere Feld (auch zip, crit) weist ab. alg, enc, typ, cty
         fest, p2c genau 600.000, p2s genau 16 Byte, kennung genau 16 Byte. Abgewiesen wird vor jeder Ableitung.
     (2) Die Länge wird hier geprüft, vor jedem Dekodieren und jeder Ableitung, für alle Eingänge zugleich. Die Grenze ist die des
         Pod-Prüfers für die Art `stelle` (pod/chiffrat-pruefen.js GRENZE.stelle), unter der die Datei dort als Form `antwort` läuft.
     (3) Ob JWE oder alter Umschlag, entscheidet die Form (empfaengerJweKopf); scheitert eine JWE, gibt es keinen zweiten Versuch
         über den alten Weg mit denselben Bytes.
     (4) Falsches Passwort, veränderter Kopf, verändertes Chiffrat und ein Klartext, der nicht passt, werfen denselben Fehler
         (Name OperationError, ohne Code), also dieselbe Meldung.
     (5) depotUUID gilt nur als uuid-v4 (sonst null; der Aufrufer nimmt eine neue), geprüft, bevor sie als Schlüssel dient.
     (6) Der Klartext trägt nur depotUUID, fachName, inhalt, polster; polster wird geprüft und verworfen, nie gezeigt oder gespeichert.
         Passwort-Bytes und der Inhaltsschlüssel bleiben nur im Aufruf (der Inhaltsschlüssel ist nicht extrahierbar). */
const EMPFAENGER_JWE_TYP = 'vivodepot-empfaenger+jwe';
const EMPFAENGER_JWE_KOPF_FELDER = Object.freeze(['alg', 'enc', 'p2s', 'p2c', 'typ', 'cty', 'kennung']);
const EMPFAENGER_JWE_KLARTEXT_FELDER = Object.freeze(['depotUUID', 'fachName', 'inhalt', 'polster']);
const EMPFAENGER_JWE_MAX_ZEICHEN = 450 * 1024 * 1024;   // = GRENZE.stelle in pod/chiffrat-pruefen.js; base64url ist ASCII, Zeichen = Bytes
const EMPFAENGER_JWE_STUFE = 1024;                      // Klartext auf 1-KiB-Stufen (polster), wie die Einheiten im Depot
const _EMPFAENGER_UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function _empfaengerJweFehler() { const e = new Error('empfaenger-jwe'); e.name = 'OperationError'; return e; }
/* Rein/testbar: ist dieser Text eine Empfängerdatei? Nur Länge, Form und Kopf, ohne Ableitung. Rückgabe { kopf, teile } oder null. */
function empfaengerJweKopf(text) {
  if (typeof text !== 'string' || text.length > EMPFAENGER_JWE_MAX_ZEICHEN) return null;   // (2) vor split, Regex und Dekodieren
  const t = text.trim();
  if (!/^[A-Za-z0-9_.-]+$/.test(t)) return null;
  const teile = t.split('.');
  if (teile.length !== 5 || teile.some((x) => !x)) return null;
  let kopf, p2s, kennung;
  try {
    kopf = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(_jweAusB64u(teile[0])));
    if (!kopf || typeof kopf !== 'object' || Array.isArray(kopf)) return null;
    const felder = Object.keys(kopf);
    if (felder.length !== EMPFAENGER_JWE_KOPF_FELDER.length || !felder.every((f) => EMPFAENGER_JWE_KOPF_FELDER.includes(f))) return null;
    if (kopf.alg !== ANTWORT_JWE_PBES2 || kopf.enc !== 'A256GCM' || kopf.typ !== EMPFAENGER_JWE_TYP || kopf.cty !== 'json') return null;
    if (kopf.p2c !== ANTWORT_JWE_P2C || typeof kopf.p2s !== 'string' || typeof kopf.kennung !== 'string') return null;
    p2s = _jweAusB64u(kopf.p2s);
    kennung = _jweAusB64u(kopf.kennung);
  } catch (_) { return null; }
  if (p2s.length !== 16 || kennung.length !== 16) return null;
  return { kopf, teile };
}
/* Öffnet eine Empfängerdatei. `passwoerter`: die Schreibweisen, die der Aufrufer versucht (je eine Ableitung). Rückgabe
   { depotUUID (uuid-v4 oder null), fachName (Text oder null), inhalt }. Wirft für eine fremde Form `null`-frei: Aufrufer prüfen die
   Form vorher mit empfaengerJweKopf (3); hier ist jede Abweisung nach dem Kopf dieselbe (4). */
async function empfaengerJweOeffnen(text, passwoerter) {
  const k = empfaengerJweKopf(text);
  if (!k) throw _empfaengerJweFehler();
  const liste = (Array.isArray(passwoerter) ? passwoerter : [passwoerter]).filter((p) => typeof p === 'string' && p);
  if (!liste.length) throw _empfaengerJweFehler();
  const [kB64, ekB64, ivB64, ctB64, tagB64] = k.teile;
  let cekKey = null;
  for (const pw of liste) {
    try {
      const p2s = _jweAusB64u(k.kopf.p2s);
      const kw = await _jwePbes2Schluessel(pw, p2s, ANTWORT_JWE_P2C);
      cekKey = await crypto.subtle.unwrapKey('raw', _jweAusB64u(ekB64), kw, { name: 'AES-KW' }, { name: 'AES-GCM' }, false, ['decrypt']);
      break;
    } catch (_) { cekKey = null; }
  }
  if (!cekKey) throw _empfaengerJweFehler();
  let obj;
  try {
    const klar = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: _jweAusB64u(ivB64), additionalData: new TextEncoder().encode(kB64), tagLength: 128 },
      cekKey, _jweVerbinden([_jweAusB64u(ctB64), _jweAusB64u(tagB64)]));
    obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(klar)));
  } catch (_) { throw _empfaengerJweFehler(); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw _empfaengerJweFehler();
  if (!Object.keys(obj).every((f) => EMPFAENGER_JWE_KLARTEXT_FELDER.includes(f))) throw _empfaengerJweFehler();
  if (!obj.inhalt || typeof obj.inhalt !== 'object' || Array.isArray(obj.inhalt)) throw _empfaengerJweFehler();
  if (obj.polster !== undefined && !(typeof obj.polster === 'string' && /^\.*$/.test(obj.polster))) throw _empfaengerJweFehler();
  if (obj.fachName != null && typeof obj.fachName !== 'string') throw _empfaengerJweFehler();
  const depotUUID = (typeof obj.depotUUID === 'string' && _EMPFAENGER_UUID_V4.test(obj.depotUUID)) ? obj.depotUUID : null;
  return { depotUUID, fachName: obj.fachName || null, inhalt: obj.inhalt };
}
/* ══ ENDE EMPFÄNGER-JWE-BLOCK ══ */
/* ══ EMPFÄNGER-JWE SCHREIBEN UND ANNEHMEN (L9, nur im Kern) ══
   Schreiben: der Zuschnitt (empfaengerZuschnittModell) mit depotUUID und fachName als JSON, auf 1-KiB-Stufen aufgefüllt (`polster`),
   genau eine Verschlüsselung. Kopf wie im EMPFÄNGER-JWE-BLOCK; `kennung` sind 16 frische Zufallsbytes je Datei, nie aus dem Depot
   abgeleitet (Krypto-Durchsicht 18.12.2026, Punkt 1). Der Kopf besteht pod/chiffrat-pruefen.js unter der Art `stelle`.
   Annehmen: eine Funktion am Eingang macht aus JWE und Passwort einen gewöhnlichen Umschlag; danach läuft an jedem Eingang der
   bestehende Weg (depotLaden, Konfliktfrage, Selbstbestimmung, Einhängen). Es gibt keinen Weg zurück in die JWE. */
async function empfaengerJweSchreiben(inhalt, passwort, opt) {
  const o = opt || {};
  if (!inhalt || typeof inhalt !== 'object') throw new Error('empfaenger-jwe-inhalt');
  if (typeof passwort !== 'string' || !passwort) throw new Error('jwe-kein-passwort');
  const depotUUID = (typeof o.depotUUID === 'string' && _EMPFAENGER_UUID_V4.test(o.depotUUID)) ? o.depotUUID : uuidV4();
  const roh = { depotUUID, fachName: (typeof o.fachName === 'string' && o.fachName) || null, inhalt, polster: '' };
  const ohne = new TextEncoder().encode(JSON.stringify(roh)).length;
  roh.polster = '.'.repeat(Math.ceil(ohne / EMPFAENGER_JWE_STUFE) * EMPFAENGER_JWE_STUFE - ohne);
  const klar = new TextEncoder().encode(JSON.stringify(roh));
  const p2s = crypto.getRandomValues(new Uint8Array(16));
  const kennung = crypto.getRandomValues(new Uint8Array(16));
  const kw = await _jwePbes2Schluessel(passwort, p2s, ANTWORT_JWE_P2C);
  const cekKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const ek = new Uint8Array(await crypto.subtle.wrapKey('raw', cekKey, kw, { name: 'AES-KW' }));
  const kopf = { alg: ANTWORT_JWE_PBES2, enc: 'A256GCM', p2s: _jweB64u(p2s), p2c: ANTWORT_JWE_P2C, typ: EMPFAENGER_JWE_TYP,
    cty: 'json', kennung: _jweB64u(kennung) };
  const kB64 = _jweB64u(new TextEncoder().encode(JSON.stringify(kopf)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(kB64), tagLength: 128 }, cekKey, klar));
  klar.fill(0);
  const jwe = [kB64, _jweB64u(ek), _jweB64u(iv), _jweB64u(ct.subarray(0, ct.length - 16)), _jweB64u(ct.subarray(ct.length - 16))].join('.');
  if (jwe.length > EMPFAENGER_JWE_MAX_ZEICHEN) throw new Error('empfaenger-jwe-zu-gross');
  return jwe;
}
/* Ein gewöhnlicher Umschlag (Kryptoversion 4) aus einem Zuschnitt, wie ihn die Empfängerdatei bis 18.12.2026 schrieb. Heute nur noch
   der Weg nach dem Annehmen einer JWE: aus ihrem Klartext entsteht ein Depot mit eigenen Salzen unter demselben Passwort. */
async function _empfaengerUmschlagBauen(inhalt, pw, depotUUID, fachName) {
  const pbkdf2Salt = crypto.getRandomValues(new Uint8Array(16));
  const depotSalt = crypto.getRandomValues(new Uint8Array(32));
  const hkdfKey = await depotMasterHkdfKey(normalizePassword(pw), pbkdf2Salt);   // die Aufrufer geben schon eine NFC-Form; die Senke steht trotzdem hinter NFC
  return _zerfallSchreiben(inhalt, { hkdfKey, pbkdf2Salt, depotSalt, depotUUID, fachName: fachName || null, ortHinweis: null });
}
/* Die Schreibweisen eines eingegebenen Passworts, wie depotLaden sie versucht: die Form eines neuen Passworts (Kanonform bei sechs
   Wörtern mit Trennern), NFC wie getippt und die Zerlegung ohne Trenner. Doppelte fallen weg; jede kostet eine Ableitung. */
function _empfaengerPasswortFormen(passwort) {
  const nfc = normalizePassword(passwort);
  const formen = [pwNeuForm(passwort), nfc];
  try { const k = pwWoerterKanon(nfc); if (k) formen.push(k); } catch (_) { /* ohne Wortliste nur die beiden */ }
  return formen.filter((f, i) => typeof f === 'string' && f && formen.indexOf(f) === i);
}
/* Der eine Eingang (Krypto-Durchsicht 18.12.2026, Punkte 2 bis 6): Rückgabe { umschlag, passwort } — der Umschlag öffnet unter genau
   dieser Schreibweise, der Aufrufer gibt beide an den bestehenden Weg. Eine depotUUID, die keine uuid-v4 ist, wird ersetzt. */
async function empfaengerJweAnnehmen(text, passwort) {
  _neuesPasswortPflicht(passwort, 'passwort-fehlt');
  const formen = _empfaengerPasswortFormen(passwort);
  let offen = null, form = null;
  for (const f of formen) {
    try { offen = await empfaengerJweOeffnen(text, [f]); form = f; break; } catch (e) { offen = null; }
  }
  if (!offen) throw _empfaengerJweFehler();
  const umschlag = await _empfaengerUmschlagBauen(offen.inhalt, form, offen.depotUUID || uuidV4(), offen.fachName);
  return { umschlag, passwort: form };
}
