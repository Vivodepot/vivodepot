'use strict';
/* U2-ADR-183-Geschwister — Abhol-Logik dieser eigenständigen Seite (23.09.2026).

   Läuft NIE im Kontext von vivodepot.html oder vivodepot-lesen.html; beide behalten
   connect-src 'none'. Das ist derselbe Grund wie bei upload.js nebenan, nur umgekehrt:
   die Netz-Arbeit liegt außerhalb der App, damit die App offline bleiben kann.

   WAS HIER PASSIERT, in der Reihenfolge, in der die Spezifikation es vorsieht
   (SMART Health Cards and Links IG v1.0.0, STU 1, „Health Links Specification"):
     1. shlink:/-Nutzlast base64url-dekodieren → { url, key, flag?, label?, exp? }
     2. OHNE Flag  → POST auf url, Körper {"recipient": …}  (der Regelweg)
        MIT `P`    → derselbe POST, zusätzlich {"passcode": …} (Spec: „SHALL be populated
                     with a user-supplied Passcode if the `P` flag was present")
        MIT `U`    → GET auf url?recipient=…                 (Einzeldatei-Ausnahme;
                     `U` SHALL NOT be used in combination with `P`)
     3. JWE compact entschlüsseln (alg: dir, enc: A256GCM) mit dem Schlüssel AUS DEM LINK
     4. Klartext als Datei herausgeben — von hier geht nichts weiter ins Netz

   DER SCHLÜSSEL ERREICHT KEINEN SERVER. Er steht im Link; wird der Link als Adresse
   übergeben, steht er hinter dem `#`, und was hinter dem `#` steht, schickt ein Browser
   nicht mit. Die Spec sieht diese Form ausdrücklich vor („optionally prefixed with a
   viewer URL that ends with #").

   ZWEISTUFIG MIT ABSICHT: Prüfen ist rein lokal, Abrufen ist der Schritt, der die Freigabe
   VERBRAUCHT. Gemessen am 18.09.2026: ein Abruf, der im Browser als Fehler erscheint, kann
   die Freigabe trotzdem verbraucht haben — der Server liefert und löscht, und erst danach
   verweigert der Browser dem Skript die Antwort. Deshalb steht die Warnung VOR dem Knopf
   und nicht daneben. */

/* SEITEN-MODULE:BEGIN — leer in der Quelle; tools/lib/seiten-fertigen.js setzt Texte, Marke und Betrieb vor der Auslieferung ein */
const SEITEN_MODULE = null;
/* SEITEN-MODULE:END */
if (!SEITEN_MODULE) throw new Error('seiten-module-fehlen');

const linkEingabe = document.getElementById('link-eingabe');
const pruefenKnopf = document.getElementById('pruefen-knopf');
const abrufenKnopf = document.getElementById('abrufen-knopf');
const speichernKnopf = document.getElementById('speichern-knopf');
const fehlerText = document.getElementById('fehler-text');
const befund = document.getElementById('befund');
const befundListe = document.getElementById('befund-liste');
/* NICHT `ergebnis` nennen: style.css der Ablage-Seite hat eine Regel `#ergebnis { display: none }`,
   die nur deren Klasse `zeigen` aufhebt. Ein `hidden`-Attribut allein hätte diese Kiste nie sichtbar
   gemacht, gemessen beim Bau, als diese Seite style.css noch mitlud (bis 04.10.2026). Der eigene Name
   bleibt, damit ein erneutes Mitladen nichts verbirgt. */
const ergebnis = document.getElementById('abgeholt');
const ergebnisListe = document.getElementById('abgeholt-liste');

/* Was wir dem fremden Host als `recipient` nennen. Die Spec verlangt das Feld (1..1), und der
   Host darf es der Absenderin anzeigen. Bewusst NEUTRAL: der Name der Bürgerin hat hier
   nichts zu suchen — der fremde Server bekäme sonst eine Angabe über sie, die er ohne diesen
   Abruf nicht hätte. Wer sie nennen will, kann es; die Vorgabe tut es nicht. */
const EMPFAENGER_VORGABE = SEITEN_MODULE.empfaengerAngabe;

/* Die Namen der drei Nachrichten zwischen Anwendung und dieser Seite: dieselbe Zeile des Format-Moduls wie in der Anwendung
   (link-share.messages). Der Fertigungsschritt bricht ab, wenn einer fehlt. */
const NACHRICHTEN = SEITEN_MODULE.nachrichten;

/* Die Texte, die nur dieses Skript setzt; die übrigen nennt das Markup (data-t). Der Fertigungsschritt verlangt jeden in jeder Sprache. */
const TEXT_KENNUNGEN = Object.freeze(['auftrag-weg-direkt', 'auftrag-fertig', 'datei-speichern', 'feld.adresse', 'feld.weg',
  'feld.bezeichnung', 'feld.ablauf', 'feld.groesse', 'feld.art', 'feld.datei', 'feld.fehlt', 'weg.direkt', 'weg.manifest',
  'fehler.leer', 'fehler.praefix', 'fehler.unlesbar', 'fehler.unvollstaendig', 'fehler.abgelaufen', 'fehler.nichthttps',
  'fehler.adresse', 'fehler.verbraucht', 'fehler.passcode', 'fehler.verbindung', 'fehler.manifestform',
  'fehler.entschluesseln', 'fehler.unerwartet', 'groesse-text', 'aufzaehlung-weiter']);
const TEXTE = SEITEN_MODULE.texte;

let sprache = SEITEN_MODULE.standard;
let teile = null;        // { url, key, flag, label, exp } aus dem Link
let klartext = null;     // Uint8Array, erst nach erfolgreichem Abruf (die erste lesbare Datei)
/* ZWEI DATEIEN JE LINK (18.12.2026, Krypto-RbB SHL zweiter Manifest-Eintrag): je Eintrag des Manifests { klartext } oder
   { fehler }. Ein Eintrag, der nicht ankommt oder sich nicht entschlüsseln lässt, verwirft die anderen nicht und bleibt
   sichtbar (Bedingung Krypto S4). Probe: tests/shl-empfangen-zwei-dateien.test.js */
let ergebnisse = [];
/* Das Manifest wird AUFGEHOBEN, nicht nur benutzt. Der Grund ist die Bürgerin: sie soll sehen
   und behalten können, was der fremde Server auf ihren Abruf geantwortet hat — woher ihre Datei
   kam, unter welcher Adresse, mit welcher Angabe zum Inhalt. Ein zweiter Abruf ist unmöglich,
   die Freigabe gilt einmal; was hier nicht aufgehoben wird, ist für immer fort.
   (Dass eine Konformitätsprüfung dieselbe Ansicht verlangt, ist eine Folge davon, nicht der
   Anlass. Ein Produkt, das seine Fähigkeiten mit Testschritten begründet, hat keine.) */
let manifest = null;     // das Manifest-Objekt, wenn der Regelweg gegangen wurde

// Nicht `t`: so heißt eine Variable der eingesetzten Quelldateien, und der Bau lehnt gleiche Namen ab.
function saetze() { return TEXTE[sprache]; }
/* A text with a place for one detail; a language module that forgets the place loses no detail, it then follows the text. */
function eingesetzt(form, stelle, angabe) {
  const platz = '{' + stelle + '}';
  return form.includes(platz) ? form.split(platz).join(String(angabe)) : form + ' ' + angabe;
}
/* Two parts, joined by the text of the language. A language module that forgets {a} or {b} loses no part: then the built-in „{a} · {b}“ holds (as in the core). */
function verbunden(a, b) {
  const form = saetze()['aufzaehlung-weiter'], regel = form.includes('{a}') && form.includes('{b}') ? form : '{a} · {b}';
  return regel.replace(/\{([ab])\}/g, (_, k) => (k === 'a' ? a : b));
}

function spracheSetzen(neu) {
  sprache = neu;
  document.documentElement.lang = neu;
  document.documentElement.dir = SEITEN_MODULE.schreibrichtung[neu];
  const txt = saetze();
  document.querySelectorAll('[data-t]').forEach((el) => {
    const k = el.getAttribute('data-t');
    if (txt[k]) el.textContent = txt[k];
  });
  // Die gewählte Sprache trägt den Hauptknopf, jede andere den Nebenknopf (Formatvorlagen, wie in der Lese-App).
  for (const s of SEITEN_MODULE.sprachen) {
    const knopf = document.getElementById('sprache-' + s);
    knopf.setAttribute('aria-pressed', String(s === neu));
    knopf.className = s === neu ? 'vd-knopf--haupt' : 'vd-knopf--neben';
  }
  if (teile) befundZeigen();
  if (klartext) ergebnisZeigen();
  if (auftrag) auftragZeigen();
}

function fehler(schluessel) {
  fehlerText.textContent = saetze().fehler[schluessel] || saetze().fehler.unerwartet;
}

function zeile(dl, bezeichnung, wert) {
  const dt = document.createElement('dt'); dt.textContent = bezeichnung;
  const dd = document.createElement('dd'); dd.textContent = wert;   // textContent, nie innerHTML
  dl.append(dt, dd);
}

/* ── base64url → Bytes. Ohne Padding, wie die Spec es schreibt. ────────────────────────── */
function b64uZuBytes(s) {
  const roh = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')
    .padEnd(Math.ceil(String(s).length / 4) * 4, '='));
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes;
}
function b64uZuText(s) { return new TextDecoder().decode(b64uZuBytes(s)); }

/* The address of the file in a link: the same decision as when the link is written, from the same file (U2-ADR-183, U2-ADR-146, addendum 2026-12-23).
   tools/lib/seiten-fertigen.js puts it in. Without the file every address counts as not valid. Probe: tests/shl-ablage-url-pruefen.test.js. */
/* SOURCE-FILE:BEGIN transfers/link-address.js — filled by the build. */
const LINK_ADDRESS = null;
/* SOURCE-FILE:END */
const LINK_ADDRESS_FUNCTIONS = LINK_ADDRESS
  ? LINK_ADDRESS.connect(Object.freeze({ Url: URL, textFromBase64url: b64uZuText, depositAddress: () => '' })) : null;
function linkAddressCheck(address, options) {
  return LINK_ADDRESS_FUNCTIONS ? LINK_ADDRESS_FUNCTIONS.check(address, options) : { ok: false, grund: 'form' };
}

/* Wie ein Link gelesen wird und was seine Buchstaben sagen, weiß die Quelldatei des Formats, dieselbe wie im Kern (U2-ADR-146, Nachtrag 23.12.2026);
   welches Format das ist, setzt der Bau ein (linkFormat, Zeile called-formats.keyedLink). Verbunden wird nur das Lesen, ohne Schlüsselfunktionen;
   entschlüsselt wird allein in entschluesseln(). */
/* SOURCE-FILE:BEGIN crypto/health-link-open.js — filled by the build. */
const HEALTH_LINK_OPEN = null;
/* SOURCE-FILE:END */
function base64ZuBytes(text) {
  let roh;
  try { roh = atob(text); } catch (e) { return null; }
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes;
}
const LINK_READING = HEALTH_LINK_OPEN ? HEALTH_LINK_OPEN.connect(Object.freeze({
  Utf8Decoder: TextDecoder, Json: JSON, bytesFromBase64: base64ZuBytes, textFromBase64url: b64uZuText, checkAddress: linkAddressCheck })) : null;
/* Was die Seite den fremden Host fragt und was seine Antworten bedeuten, ebenso; die Abrufe selbst macht nur diese Seite. */
/* SOURCE-FILE:BEGIN transfers/health-link-receive.js — filled by the build. */
const HEALTH_LINK_RECEIVE = null;
/* SOURCE-FILE:END */
const LINK_FETCHING = HEALTH_LINK_RECEIVE ? HEALTH_LINK_RECEIVE.connect(Object.freeze({ Url: URL, Json: JSON })) : null;
function linkFunction(task) {
  const name = SEITEN_MODULE.linkFormat + '.' + task;
  return (LINK_READING && LINK_READING[name]) || (LINK_FETCHING && LINK_FETCHING[name]) || null;
}
/* Die äußere Form der verschlüsselten Datei: Abschnitte, Typ und Endung. */
/* SOURCE-FILE:BEGIN transfers/sealed-file.js — filled by the build. */
const SEALED_FILE = null;
/* SOURCE-FILE:END */

/* ── Schritt 1: den Link lesen. Rein lokal, kein Netzaufruf. Nackt oder hinter einer Betrachter-Adresse mit `#`; die Adresse
   geht durch dieselbe Prüfung wie beim Erzeugen (transfers/link-address.js): nur https, ohne Zugangsdaten. ─────────────── */
function linkLesen(roh) { return linkFunction('read-on-page')(roh); }

function istDirektweg(p) { return linkFunction('is-direct')(p); }
function brauchtPasscode(p) { return linkFunction('asks-passcode')(p); }

function befundZeigen() {
  befundListe.textContent = '';
  const f = saetze().feld;
  let host = teile.url;
  try { host = new URL(teile.url).host; } catch (e) { /* zur Anzeige reicht der rohe Wert */ }
  zeile(befundListe, f.adresse, host);
  zeile(befundListe, f.weg, istDirektweg(teile) ? saetze().weg.direkt : saetze().weg.manifest);
  if (teile.label) zeile(befundListe, f.bezeichnung, String(teile.label));
  if (Number.isFinite(teile.exp)) {
    zeile(befundListe, f.ablauf, new Date(teile.exp * 1000).toLocaleString(SEITEN_MODULE.gebietsschema[sprache]));
  }
  /* Das Passcode-Feld nur zeigen, wenn der Link es verlangt. Und es MUSS gezeigt werden:
     ohne Passcode antwortet die Gegenstelle mit 401, und die Spezifikation verlangt, dass sie
     Fehlversuche über die Lebenszeit der Freigabe zählt und sie danach sperrt. Ein blinder
     Versuch ist also nicht folgenlos. */
  document.getElementById('passcode-feld').hidden = !brauchtPasscode(teile);
  befund.hidden = false;
}

/* ── Schritt 2: abholen. AB HIER wird die Freigabe verbraucht. ─────────────────────────── */
async function jweHolen(p) {
  if (istDirektweg(p)) {
    // Einzeldatei-Ausnahme: ein GET liefert die Datei selbst.
    const antwort = await fetch(linkFunction('direct-address')(p.url, EMPFAENGER_VORGABE), { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const abgelehnt = linkFunction('refusal')(antwort.status, false);
    if (abgelehnt) throw new Error(abgelehnt);
    return [{ jwe: (await antwort.text()).trim() }];
  }
  // Der Regelweg: ein POST liefert das Manifest; der Passcode geht nur mit, wenn der Link ihn verlangt.
  const passcode = brauchtPasscode(p) ? document.getElementById('passcode-eingabe').value.trim() : null;
  const antwort = await fetch(p.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: linkFunction('manifest-request')(EMPFAENGER_VORGABE, passcode),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  const abgelehnt = linkFunction('refusal')(antwort.status, true);
  if (abgelehnt === 'passcode') {
    /* Falscher oder fehlender Passcode. Die Spec verlangt, dass der Server die verbleibenden
       Versuche mitteilt — die gehören der Bürgerin gesagt, denn danach ist die Freigabe hin. */
    let rest = null;
    try { rest = linkFunction('attempts-left')(await antwort.json()); } catch (e) { /* ohne Zahl eben ohne */ }
    const f = new Error('passcode');
    f.rest = rest;
    throw f;
  }
  if (abgelehnt) throw new Error(abgelehnt);
  try { manifest = await antwort.json(); } catch (e) { throw new Error('manifestform'); }
  const dateien = linkFunction('files')(manifest);
  if (!dateien.length) throw new Error('manifestform');
  /* Jeder Eintrag für sich: einer, der nicht ankommt, verwirft die anderen nicht. Erst wenn KEINER ankommt, ist der Abruf
     gescheitert, mit dem Grund des ersten. */
  const liste = [];
  for (const datei of dateien) {
    try { liste.push({ jwe: await eintragHolen(datei) }); } catch (e) { liste.push({ fehler: e && e.message }); }
  }
  if (!liste.some((x) => x.jwe)) throw new Error(liste[0].fehler || 'manifestform');
  return liste;
}

/* Ein Eintrag des Manifests → seine JWE, mitgeschickt oder unter einer eigenen Adresse. Der `contentType` des Eintrags
   zählt hier nicht: welche Art die Datei hat, sagt erst der entschlüsselte Inhalt (Bedingung Krypto S4). */
async function eintragHolen(datei) {
  const eintrag = linkFunction('entry')(datei);
  if (!eintrag) throw new Error('manifestform');
  if (typeof eintrag.sealed === 'string') return eintrag.sealed;
  const ort = linkAddressCheck(eintrag.address, { ohneLaenge: true });
  if (!ort.ok) throw new Error(ort.grund === 'kein-https' ? 'nichthttps' : 'adresse');
  const zweite = await fetch(eintrag.address, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
  const abgelehnt = linkFunction('refusal')(zweite.status, false);
  if (abgelehnt) throw new Error(abgelehnt);
  return (await zweite.text()).trim();
}

/* ── Schritt 3: entschlüsseln. JWE compact, alg: dir, enc: A256GCM. ────────────────────────
   Zwei Stellen, an denen man das erfahrungsgemäß falsch macht, beide hier bewusst benannt:
     · WebCrypto will Chiffre UND Prüfsumme aneinandergehängt, nicht getrennt.
     · Die Zusatzdaten (AAD) sind der KODIERTE Kopf als ASCII — nicht der dekodierte. */
async function entschluesseln(jwe, keyB64u) {
  const abschnitte = SEALED_FILE.sections(String(jwe));
  if (!abschnitte) throw new Error('entschluesseln');
  const chiffre = b64uZuBytes(abschnitte.content);
  const pruef = b64uZuBytes(abschnitte.tag);
  const zusammen = new Uint8Array(chiffre.length + pruef.length);
  zusammen.set(chiffre, 0);
  zusammen.set(pruef, chiffre.length);
  const schluessel = await crypto.subtle.importKey('raw', b64uZuBytes(keyB64u), 'AES-GCM', false, ['decrypt']);
  const klar = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64uZuBytes(abschnitte.vector), additionalData: new TextEncoder().encode(abschnitte.header), tagLength: 128 },
    schluessel, zusammen);
  return new Uint8Array(klar);
}

/* Nur zur Anzeige: was für ein Dokument ist das? Keine Auslegung, keine Umformung —
   es wird gelesen, was dasteht, und sonst nichts. */
function artErkennen(bytes) {
  const binaer = binaerDatei(bytes);
  if (binaer) return linkFunction('wrapper')() + ' · ' + binaer.typ;
  return linkFunction('kind')(new TextDecoder().decode(bytes)) || '—';
}

/* Ein Auszug, der kein FHIR ist, reist im Link als FHIR-Ressource Binary (crypto/health-link.js). Gespeichert wird dann die Datei
   selbst, nicht die Hülle: eine PDF als .pdf, die Antwort an eine Stelle als .jwe (L1b, 19.10.2026). Hülle und Typen liest dieselbe
   Quelldatei wie im Kern (oben): der Typ kommt nur aus ihrer geschlossenen Liste, nie frei aus der Datei; ein unbekannter bleibt
   die Hülle, ohne die Quelldatei jeder. Die Antwort an eine Stelle ist für die Stelle verschlüsselt: diese Seite öffnet sie NIE
   (sie hat den Schlüssel nicht), sie gibt sie unverändert weiter. */
function binaerDatei(bytes) {
  const lesen = linkFunction('content'), datei = lesen ? lesen(bytes) : null;
  // Dieselben Bytes zurück heißt: keine Hülle, oder eine mit unbekanntem Typ.
  return datei && datei.bytes !== bytes ? { inhalt: datei.bytes, typ: datei.mime, endung: datei.ending } : null;
}

/* Der Name der gespeicherten Datei (30.11.2026). Ein signiertes Modul-Bündel aus dem Studio (application/json mit
   modulSignaturJws und providerCredentialJws, U2-ADR-499) heißt nach Modultyp und Herkunft aus der Nutzlast der Modulsignatur,
   damit es als Modul erkennbar ist. Der Name ist nur Anzeige, geprüft wird erst beim Einlass in der Anwendung; er trägt nur
   [a-z0-9-]. Alles andere bleibt bei freigabe-<Datum>. Probe: „[SHL·Abholseite·Modul]“. */
function freigabeDateiname(binaer, datum) {
  const rest = SEITEN_MODULE.dateinamen[sprache].freigabe + '-' + datum + '.' + binaer.endung;
  if (binaer.typ !== 'application/json') return rest;
  let b, n;
  try { b = JSON.parse(new TextDecoder().decode(binaer.inhalt)); } catch (e) { return rest; }
  if (!b || typeof b !== 'object' || typeof b.modulSignaturJws !== 'string' || typeof b.providerCredentialJws !== 'string') return rest;
  try {
    const teil = b.modulSignaturJws.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    n = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(teil + '='.repeat((4 - (teil.length % 4)) % 4)), (c) => c.charCodeAt(0))));
  } catch (e) { n = null; }
  const sicher = (x) => String(typeof x === 'string' ? x : '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const teile = n && typeof n === 'object' ? [sicher(n.modulTyp), sicher(n.herkunft)].filter(Boolean) : [];
  return SEITEN_MODULE.dateinamen[sprache].modul + '-' + (teile.length ? teile.join('-') : datum) + '.json';
}

/* Abholen und jede Datei mit dem Schlüssel AUS DEM LINK entschlüsseln. Je Eintrag { klartext } oder { fehler }; ein Eintrag, der
   nicht ankommt oder sich nicht entschlüsseln lässt (auch ein unverschlüsselter), verwirft die anderen nicht. Lässt sich keiner
   lesen, ist der Abruf gescheitert, mit dem Grund des ersten. Probe: tests/shl-empfangen-zwei-dateien.test.js */
async function abrufenUndEntschluesseln(p) {
  const liste = await jweHolen(p);
  const aus = [];
  for (const e of liste) {
    if (!e.jwe) { aus.push({ fehler: e.fehler || 'unerwartet' }); continue; }
    try { aus.push({ klartext: await entschluesseln(e.jwe, p.key) }); } catch (x) {
      console.error('[empfangen] datei-entschluesseln:', x);
      aus.push({ fehler: 'entschluesseln' });
    }
  }
  if (!aus.some((e) => e.klartext)) throw new Error(aus[0].fehler);
  return aus;
}

function ergebnisZeigen() {
  /* Das Manifest sichtbar hinschreiben, nicht nur zum Speichern anbieten. Für die Bürgerin
     ist es Transparenz: sie sieht, was der fremde Server geantwortet hat. In einem
     Konformitätstest ist dieselbe Ansicht zugleich der Beleg für den Manifest-Schritt —
     aber DAS gehört in den Bericht, nicht in den Text der Seite. Ein Produkt, das von
     Testschritten spricht, liest sich wie eine Attrappe. */
  const kasten = document.getElementById('manifest-kasten');
  if (manifest) {
    document.getElementById('manifest-text').textContent = JSON.stringify(manifest, null, 2);
    kasten.hidden = false;
  } else {
    kasten.hidden = true;   // Direkt-Weg (U-Flag): es gibt kein Manifest, und das ist richtig so
  }
  ergebnisListe.textContent = '';
  const f = saetze().feld;
  const zahl = (n) => saetze()['groesse-text'].replace('{zahl}', () => n.toLocaleString(SEITEN_MODULE.gebietsschema[sprache]));
  const knoepfe = document.getElementById('abgeholt-dateien');
  knoepfe.textContent = '';
  if (ergebnisse.length <= 1) {
    zeile(ergebnisListe, f.art, artErkennen(klartext));
    zeile(ergebnisListe, f.groesse, zahl(klartext.length));
    speichernKnopf.hidden = false;
  } else {
    // Mehrere Dateien: je Datei eine Zeile und ein eigener Knopf; eine nicht lesbare steht mit ihrem Grund da.
    ergebnisse.forEach((e, i) => {
      const name = eingesetzt(f.datei, 'nummer', i + 1);
      if (!e.klartext) { zeile(ergebnisListe, name, eingesetzt(f.fehlt, 'grund', saetze().fehler[e.fehler] || saetze().fehler.unerwartet)); return; }
      zeile(ergebnisListe, name, verbunden(artErkennen(e.klartext), zahl(e.klartext.length)));
      const k = document.createElement('button');
      k.className = 'vd-knopf--haupt';
      k.textContent = eingesetzt(saetze()['datei-speichern'], 'nummer', i + 1);
      k.addEventListener('click', () => klartextSpeichern(e.klartext));
      knoepfe.append(k);
    });
    speichernKnopf.hidden = true;
  }
  ergebnis.hidden = false;
}

/* ── Bedienung ────────────────────────────────────────────────────────────────────────── */
pruefenKnopf.addEventListener('click', () => {
  fehlerText.textContent = '';
  befund.hidden = true; ergebnis.hidden = true; klartext = null; ergebnisse = []; manifest = null; teile = null;
  const gelesen = linkLesen(linkEingabe.value);
  if (gelesen.fehler) { fehler(gelesen.fehler); return; }
  teile = gelesen.teile;
  befundZeigen();
});

abrufenKnopf.addEventListener('click', async () => {
  if (!teile) return;
  fehlerText.textContent = '';
  abrufenKnopf.disabled = true;
  try {
    ergebnisse = await abrufenUndEntschluesseln(teile);
    klartext = ergebnisse.find((e) => e.klartext).klartext;
    ergebnisZeigen();
  } catch (e) {
    /* Die echte Ursache gehört in die Konsole, nicht nur in den freundlichen Text. Ohne das
       sieht ein Entschlüsselungsfehler exakt aus wie ein Verbindungsfehler — beim Bau dieser
       Seite hat genau das eine Viertelstunde gekostet. Der Bürgerin nützt der Rohtext nichts,
       wer nachsieht, braucht ihn. */
    console.error('[empfangen] abrufen:', e);
    const bekannt = ['verbraucht', 'verbindung', 'manifestform', 'entschluesseln', 'nichthttps', 'passcode'];
    fehler(bekannt.includes(e && e.message) ? e.message : 'verbindung');
    if (e && e.message === 'passcode' && Number.isFinite(e.rest)) {
      fehlerText.textContent += ' (' + e.rest + ')';
    }
  } finally {
    abrufenKnopf.disabled = false;
  }
});

/* Anker in die Seite hängen, klicken, entfernen — genau wie dateiAusgeben() im Kern.
   Ein Klick auf einen NICHT eingehängten Anker wird von Browsern nicht zuverlässig
   ausgeführt; gemessen beim Bau dieser Seite. */
function dateiGeben(inhalt, name, typ) {
  const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/* Eine entschlüsselte Datei speichern: ein Binary aus der geschlossenen Liste als die Datei selbst (eine PDF als .pdf), alles
   andere mit dem Typ des Dokuments aus dem Format-Modul. Der Typ kommt nur aus dem entschlüsselten Inhalt (binaerDatei), nie aus dem Manifest. */
function klartextSpeichern(bytes) {
  const binaer = binaerDatei(bytes);
  if (binaer) {
    dateiGeben(binaer.inhalt, freigabeDateiname(binaer, new Date().toISOString().slice(0, 10)), binaer.typ);
    return;
  }
  dateiGeben(bytes, SEITEN_MODULE.dateinamen[sprache].freigabe + '-' + new Date().toISOString().slice(0, 10) + '.json',
    SEITEN_MODULE.dokumentTyp);
}

speichernKnopf.addEventListener('click', () => {
  if (klartext) klartextSpeichern(klartext);
});

document.getElementById('manifest-knopf').addEventListener('click', () => {
  if (!manifest) return;
  dateiGeben(JSON.stringify(manifest, null, 2) + '\n',
    SEITEN_MODULE.dateinamen[sprache].manifest + '-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json');
});

/* ── Auftragsmodus (L6, 02.11.2026, Nachtrag zu U2-ADR-183) ───────────────────────────────────────────────────────────────
   Öffnet Vivodepot diese Seite, schickt sie „bereit“ an ihren Öffner. Der Kern antwortet mit einem Auftrag: url und flag aus
   dem Link, NIE den Schlüssel. Diese Seite holt nur die verschlüsselte Datei und gibt sie zurück; entschlüsselt wird im Kern.
   - Angenommen wird nur ein Auftrag von genau dem Öffner, mit genau diesen Feldern, vor Fristende, mit einer Adresse, die
     transfers/link-address.js durchlässt, ohne Passcode-Flag.
   - Abgeholt wird erst nach einem Klick der Person; der Host steht vorher da.
   - fetch ohne Anmeldedaten (credentials: 'omit') und ohne Referrer; nur https (Block).
   - Zurück geht nur eine Antwort in JWE-Form (fünf Abschnitte, base64url, Größe begrenzt), mit der id des Auftrags.
   - Ein Kern vom Stick hat die Herkunft null; dann geht die Antwort an '*'. Sie ist Chiffrat; der Schlüssel liegt im Kern.
   Probe: tests/shl-abholseite.test.js [Auftrag]. */
const AUFTRAG_FELDER = Object.freeze(['typ', 'fassung', 'id', 'url', 'flag', 'bis']);
const AUFTRAG_HOECHSTENS = 12 * 1024 * 1024;
let auftrag = null;      // { id, url, flag, bis, host, quelle, herkunft }
let auftragJwe = null;

function auftragPruefen(e, oeffner, jetzt) {
  if (!oeffner || !e || e.source !== oeffner) return null;
  const d = e.data;
  if (!d || typeof d !== 'object' || typeof d.typ !== 'string' || d.typ !== NACHRICHTEN.fetch || d.fassung !== 1) return null;
  if (Object.keys(d).some((k) => AUFTRAG_FELDER.indexOf(k) < 0)) return null;
  if (typeof d.id !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(d.id)) return null;
  if (!linkFunction('is-order-flag')(d.flag)) return null;
  if (!Number.isFinite(d.bis) || d.bis < (jetzt || Date.now)()) return null;
  const adresse = linkAddressCheck(d.url);
  if (!adresse.ok) return null;
  return { id: d.id, url: d.url, flag: d.flag, bis: d.bis, host: adresse.host, quelle: e.source, herkunft: e.origin };
}

function antwortJwe(jwe) {
  const s = typeof jwe === 'string' ? jwe.trim() : '';
  return s && s.length <= AUFTRAG_HOECHSTENS && SEALED_FILE.isCompact(s) ? s : null;
}

function auftragZeigen() {
  const liste = document.getElementById('auftrag-liste');
  liste.textContent = '';
  zeile(liste, saetze().feld.adresse, auftrag.host);
  zeile(liste, saetze().feld.weg, istDirektweg(auftrag) ? saetze()['auftrag-weg-direkt'] : saetze().weg.manifest);
  document.getElementById('auftrag').hidden = false;
  // Im Auftragsmodus gibt es kein Einfügefeld und keinen Hinweis dazu: kein zweiter Weg daneben.
  linkEingabe.closest('.vd-karte').hidden = true;
  document.querySelector('[data-t="nicht-klicken"]').hidden = true;
}

async function auftragAusfuehren() {
  if (!auftrag) return;
  const knopf = document.getElementById('auftrag-knopf');
  const meldung = document.getElementById('auftrag-fehler');
  meldung.textContent = '';
  knopf.disabled = true;
  try {
    if (auftrag.bis < Date.now()) throw new Error('verbraucht');
    // Ein Auftrag holt genau eine Datei (die Antwort an eine Stelle); mehr ist kein gültiger Auftrag.
    const liste = await jweHolen({ url: auftrag.url, flag: auftrag.flag });
    const jwe = liste.length === 1 && liste[0].jwe ? antwortJwe(liste[0].jwe) : null;
    if (!jwe) throw new Error('manifestform');
    auftragJwe = jwe;
    auftrag.quelle.postMessage({ typ: NACHRICHTEN.fetched, fassung: 1, id: auftrag.id, jwe },
      auftrag.herkunft && auftrag.herkunft !== 'null' ? auftrag.herkunft : '*');
    meldung.textContent = saetze()['auftrag-fertig'];
    meldung.className = 'vd-hinweis';
    knopf.hidden = true;
    document.getElementById('auftrag-datei-knopf').hidden = false;
  } catch (e) {
    console.error('[empfangen] auftrag:', e);
    const bekannt = ['verbraucht', 'verbindung', 'manifestform', 'nichthttps', 'adresse'];
    meldung.textContent = saetze().fehler[bekannt.includes(e && e.message) ? e.message : 'verbindung'];
    knopf.disabled = false;
    if (e && e.message === 'verbraucht') knopf.hidden = true;   // nichts mehr abrufbar: nur die Meldung bleibt
  }
}

if (window.opener) {
  const oeffner = window.opener;
  window.addEventListener('message', (e) => {
    if (auftrag) return;   // ein Auftrag je geöffneter Seite
    const a = auftragPruefen(e, oeffner);
    if (!a) return;
    auftrag = a;
    auftragZeigen();
  });
  document.getElementById('auftrag-knopf').addEventListener('click', auftragAusfuehren);
  document.getElementById('auftrag-datei-knopf').addEventListener('click', () => {
    if (auftragJwe) dateiGeben(auftragJwe + '\n', SEITEN_MODULE.dateinamen[sprache].freigabe + '-' + new Date().toISOString().slice(0, 10) + '.' + SEALED_FILE.ending(), SEALED_FILE.mediaType());
  });
  try { oeffner.postMessage({ typ: NACHRICHTEN.ready, fassung: 1 }, '*'); } catch (e) { /* ohne Öffner bleibt die Seite, wie sie ist */ }
}

for (const s of SEITEN_MODULE.sprachen) document.getElementById('sprache-' + s).addEventListener('click', () => spracheSetzen(s));

/* Kommt der Link als Betrachter-Adresse (…/empfangen.html#shlink:/…), steht er im Fragment.
   Das Fragment geht NIE an den Server — genau dafür sieht die Spec diese Form vor. Wir
   übernehmen ihn ins Feld und prüfen ihn, rufen aber NICHTS ab: der Abruf bleibt ein
   ausdrücklicher Klick, weil er die Freigabe verbraucht. */
if (location.hash && location.hash.length > 1) {
  linkEingabe.value = decodeURIComponent(location.hash.slice(1));
  pruefenKnopf.click();
}
