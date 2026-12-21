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
const btnDe = document.getElementById('sprache-de');
const btnEn = document.getElementById('sprache-en');

/* Was wir dem fremden Host als `recipient` nennen. Die Spec verlangt das Feld (1..1), und der
   Host darf es der Absenderin anzeigen. Bewusst NEUTRAL: der Name der Bürgerin hat hier
   nichts zu suchen — der fremde Server bekäme sonst eine Angabe über sie, die er ohne diesen
   Abruf nicht hätte. Wer sie nennen will, kann es; die Vorgabe tut es nicht. */
const EMPFAENGER_VORGABE = 'Vivodepot (citizen device)';

const TEXTE = {
  de: {
    titel: 'Freigabe abholen',
    einleitung: 'Hat Ihnen jemand einen Freigabe-Link geschickt — eine Praxis, ein Labor, ein Krankenhaus —, dann holt diese Seite das Dokument ab und entschlüsselt es auf Ihrem Gerät. Danach speichern Sie es und lesen es in Vivodepot ein. Diese Seite ist NICHT Teil der Vivodepot-App; die App selbst macht zu keinem Zeitpunkt einen Netzaufruf.',
    'schluessel-hinweis': 'Der Schlüssel steckt im Link und bleibt auf Ihrem Gerät. Weder der Server, der die Datei ausliefert, noch Vivodepot bekommt ihn zu sehen.',
    'nicht-klicken': 'Kommt der Link als anklickbare Adresse: bitte nicht anklicken, sondern kopieren und hier einfügen. Ein Klick öffnet unter Umständen den Betrachter des Absenders, und der ruft die Freigabe sofort ab — dann ist sie verbraucht, bevor Sie sie hier haben.',
    'passcode-label': 'Passcode (dieser Link verlangt einen — die Absenderin hat ihn separat mitgeteilt):',
    'link-label': 'Freigabe-Link (beginnt mit shlink:/):',
    'pruefen-knopf': 'Link prüfen',
    'auftrag-text': 'Abholauftrag: Den Schlüssel behält die Anwendung, die diese Seite geöffnet hat. Diese Seite holt nur die verschlüsselte Datei und gibt sie zurück.',
    'auftrag-knopf': 'Abholen und zurückgeben',
    'auftrag-weg-direkt': 'Direkt-Abruf einer Datei',
    'auftrag-datei-knopf': 'Verschlüsselte Datei speichern (.jwe)',
    'auftrag-fertig': 'Die verschlüsselte Datei ist zurückgegeben. Kommt sie nicht an, speichern Sie sie hier und wählen Sie sie dort.',
    'befund-text': 'Der Link ist lesbar. Das steht darin:',
    'warnung-einmal': 'Bitte einmal lesen, bevor Sie abrufen. Eine Freigabe gilt für genau einen Abruf. Danach ist der Link tot — auch für Sie. Speichern Sie das Dokument also, sobald es da ist.',
    'warnung-cors': 'Es kann sein, dass der fremde Server den Abruf aus einem Browser nicht erlaubt. Dann erscheint hier ein Fehler, obwohl der Server die Datei möglicherweise schon herausgegeben hat — die Freigabe wäre dann verbraucht. Das liegt an der Gegenstelle und lässt sich von hier aus nicht verhindern. Fragen Sie in dem Fall dort nach einem neuen Link.',
    'abrufen-knopf': 'Jetzt abrufen und entschlüsseln',
    'abgeholt-text': 'Abgeholt und entschlüsselt. Das Dokument liegt jetzt in diesem Browser-Fenster — sonst nirgends.',
    'manifest-text-hinweis': 'Was die Gegenstelle auf Ihren Abruf geantwortet hat — das Verzeichnis der freigegebenen Datei:',
    'manifest-knopf': 'Manifest speichern',
    'speichern-knopf': 'Dokument speichern',
    'datei-speichern': 'Datei speichern',
    'import-hinweis': 'Danach in Vivodepot öffnen: Daten einlesen → die gespeicherte Datei wählen. Der Befund wird als Original in Ihrer Mappe abgelegt, unverändert.',
    'formate-hinweis': 'Als Original in Ihre Mappe übernimmt Vivodepot drei Dokumentarten: Laborbefund (HL7 Europe Laboratory Report), Entlassbrief (HL7 Europe Hospital Discharge Report) und Patientenkurzakte (International Patient Summary). Alles andere können Sie hier trotzdem abholen und speichern — die Datei gehört dann Ihnen, unabhängig davon, ob Vivodepot sie ablegt.',
    feld: { adresse: 'Abruf bei', weg: 'Weg', bezeichnung: 'Bezeichnung', ablauf: 'Gültig bis', groesse: 'Größe', art: 'Art', datei: 'Datei', fehlt: 'nicht lesbar' },
    weg: { direkt: 'Direkt-Abruf (U-Flag, eine Datei)', manifest: 'Manifest (der Regelweg)' },
    fehler: {
      leer: 'Bitte den Link einfügen.',
      praefix: 'Das sieht nicht wie ein Freigabe-Link aus — er muss mit shlink:/ beginnen.',
      unlesbar: 'Der Link lässt sich nicht lesen. Bitte prüfen, ob er vollständig kopiert wurde.',
      unvollstaendig: 'Im Link fehlt die Adresse oder der Schlüssel.',
      abgelaufen: 'Diese Freigabe ist abgelaufen. Bitte bei der Absenderin einen neuen Link erbitten.',
      nichthttps: 'Der Link zeigt nicht auf eine gesicherte Adresse (https). Abruf abgelehnt.',
      adresse: 'Die Adresse im Link enthält Zugangsdaten, Leer- oder Steuerzeichen. Abruf abgelehnt.',
      verbraucht: 'Die Freigabe ist nicht mehr abrufbar — sie wurde bereits geholt oder ist abgelaufen.',
      passcode: 'Der Passcode wurde nicht angenommen. ACHTUNG: die Gegenstelle zählt Fehlversuche und sperrt die Freigabe danach. Bitte den Passcode genau prüfen, bevor Sie es noch einmal versuchen.',
      verbindung: 'Der Abruf hat nicht geklappt. Möglicherweise erlaubt der fremde Server keinen Zugriff aus dem Browser. Bitte bei der Absenderin nachfragen — und beachten Sie den Hinweis oben.',
      manifestform: 'Die Antwort der Gegenstelle ist kein gültiges Manifest.',
      entschluesseln: 'Die Datei ließ sich mit dem Schlüssel aus dem Link nicht entschlüsseln.',
      unerwartet: 'Unerwarteter Fehler beim Abholen.',
    },
  },
  en: {
    titel: 'Retrieve a shared document',
    einleitung: 'If someone sent you a sharing link — a practice, a laboratory, a hospital — this page retrieves the document and decrypts it on your device. You then save it and read it into Vivodepot. This page is NOT part of the Vivodepot app; the app itself never makes a network call.',
    'schluessel-hinweis': 'The key travels inside the link and stays on your device. Neither the server delivering the file nor Vivodepot ever sees it.',
    'nicht-klicken': 'If the link arrives as a clickable address: please do not click it — copy it and paste it here. A click may open the sender\'s own viewer, which retrieves the share immediately — it would then be used up before you get here.',
    'passcode-label': 'Passcode (this link requires one — the sender provided it separately):',
    'link-label': 'Sharing link (starts with shlink:/):',
    'pruefen-knopf': 'Check link',
    'auftrag-text': 'Collection request: the application that opened this page keeps the key. This page only collects the encrypted file and hands it back.',
    'auftrag-knopf': 'Collect and hand back',
    'auftrag-weg-direkt': 'Direct retrieval of one file',
    'auftrag-datei-knopf': 'Save encrypted file (.jwe)',
    'auftrag-fertig': 'The encrypted file has been handed back. If it does not arrive, save it here and choose it there.',
    'befund-text': 'The link is readable. Here is what it says:',
    'warnung-einmal': 'Please read this before retrieving. A share is valid for exactly one retrieval. After that the link is dead — for you as well. So save the document as soon as it arrives.',
    'warnung-cors': 'The other server may not allow browser retrieval. You would then see an error here even though the server may already have handed out the file — the share would be used up. That is up to the sender’s server and cannot be prevented from here. In that case, ask them for a new link.',
    'abrufen-knopf': 'Retrieve and decrypt now',
    'abgeholt-text': 'Retrieved and decrypted. The document is now in this browser window — nowhere else.',
    'manifest-text-hinweis': 'What the other side returned in response to your request — the listing of the shared file:',
    'manifest-knopf': 'Save manifest',
    'speichern-knopf': 'Save document',
    'datei-speichern': 'Save file',
    'import-hinweis': 'Then open Vivodepot: Import data → choose the saved file. The report is stored in your folder as the original, unchanged.',
    'formate-hinweis': 'Vivodepot files three document types as originals in your folder: laboratory report (HL7 Europe Laboratory Report), hospital discharge report (HL7 Europe Hospital Discharge Report) and patient summary (International Patient Summary). Anything else you can still retrieve and save here — the file is then yours, whether or not Vivodepot files it.',
    feld: { adresse: 'Retrieved from', weg: 'Path', bezeichnung: 'Label', ablauf: 'Valid until', groesse: 'Size', art: 'Type', datei: 'File', fehlt: 'not readable' },
    weg: { direkt: 'Direct retrieval (U flag, single file)', manifest: 'Manifest (the standard path)' },
    fehler: {
      leer: 'Please paste the link.',
      praefix: 'That does not look like a sharing link — it must start with shlink:/.',
      unlesbar: 'The link cannot be read. Please check that it was copied in full.',
      unvollstaendig: 'The link is missing the address or the key.',
      abgelaufen: 'This share has expired. Please ask the sender for a new link.',
      nichthttps: 'The link does not point to a secure (https) address. Retrieval refused.',
      adresse: 'The address in the link contains credentials, spaces or control characters. Retrieval refused.',
      verbraucht: 'The share is no longer available — it has already been retrieved, or it expired.',
      passcode: 'The passcode was not accepted. NOTE: the other side counts failed attempts and disables the share after a limit. Please check the passcode carefully before trying again.',
      verbindung: 'Retrieval failed. The other server may not allow browser access. Please ask the sender — and see the note above.',
      manifestform: 'The response from the other side is not a valid manifest.',
      entschluesseln: 'The file could not be decrypted with the key from the link.',
      unerwartet: 'Unexpected error while retrieving.',
    },
  },
};

let sprache = 'de';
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

function t() { return TEXTE[sprache]; }

function spracheSetzen(neu) {
  sprache = neu;
  document.documentElement.lang = neu;
  const txt = t();
  document.querySelectorAll('[data-t]').forEach((el) => {
    const k = el.getAttribute('data-t');
    if (txt[k]) el.textContent = txt[k];
  });
  btnDe.setAttribute('aria-pressed', String(neu === 'de'));
  btnEn.setAttribute('aria-pressed', String(neu === 'en'));
  // Die gewählte Sprache trägt den Hauptknopf, die andere den Nebenknopf (Formatvorlagen, wie in der Lese-App).
  btnDe.className = neu === 'de' ? 'vd-knopf--haupt' : 'vd-knopf--neben';
  btnEn.className = neu === 'en' ? 'vd-knopf--haupt' : 'vd-knopf--neben';
  if (teile) befundZeigen();
  if (klartext) ergebnisZeigen();
  if (auftrag) auftragZeigen();
}

function fehler(schluessel) {
  fehlerText.textContent = t().fehler[schluessel] || t().fehler.unerwartet;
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

/* ══ SHL-ABLAGE-URL-BLOCK (Befund SHL-ABLAGE-URL-UNGEPRUEFT, 07.10.2026) — im Kern und in der Abholseite unter share/ zeichengleich ══
   Die Ablage-Adresse eines SHL: beim Erzeugen (Kern) und beim Lesen (Abholseite) dieselbe Entscheidung. Nur https, ohne
   Zugangsdaten, ohne Leer-, Steuer- und Unicode-Leerzeichen, ohne Backslash, auch nicht prozentkodiert. Geprüft mit new URL()
   und gegen die Originaleingabe: was der Parser still entfernt oder umdeutet, gilt als falsch. Keine Regex-Literale mit
   Anführungszeichen (Zerleger der HTML-Senken-Wächter). Spiegel- und Entscheidungsprobe: tests/shl-ablage-url-pruefen.test.js. */
function shlAblageUrlPruefen(roh, opt) {
  if (typeof roh !== 'string' || !roh) return { ok: false, grund: 'leer' };
  // 128 Zeichen gelten für die url im shlink:/ (Spec); die location im Manifest hat keine solche Grenze.
  if (!(opt && opt.ohneLaenge) && roh.length > 128) return { ok: false, grund: 'laenge' };
  for (let i = 0; i < roh.length; i++) {
    const c = roh.charCodeAt(i);
    if (c <= 0x20 || (c >= 0x7f && c <= 0xa0) || c === 0x5c || c === 0x1680 || (c >= 0x2000 && c <= 0x200b) ||
        c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff) {
      return { ok: false, grund: 'zeichen' };
    }
  }
  if (/%(?:[01][0-9a-f]|20|7f)/i.test(roh)) return { ok: false, grund: 'zeichen' };
  let u;
  try { u = new URL(roh); } catch (e) { return { ok: false, grund: 'form' }; }
  if (u.protocol !== 'https:') return { ok: false, grund: 'kein-https' };
  if (u.username || u.password) return { ok: false, grund: 'zugangsdaten' };
  if (!u.hostname) return { ok: false, grund: 'form' };
  const kopf = 'https://' + u.host;
  const original = roh.slice(0, kopf.length).toLowerCase() === kopf ? kopf + roh.slice(kopf.length) : null;
  if (original === null || (u.href !== original && u.href !== original + '/')) return { ok: false, grund: 'form' };
  return { ok: true, host: u.host };
}
/* ══ ENDE SHL-ABLAGE-URL-BLOCK ══ */

/* ── Schritt 1: den Link lesen. Rein lokal, kein Netzaufruf. ───────────────────────────── */
function linkLesen(roh) {
  const text = String(roh || '').trim();
  if (!text) return { fehler: 'leer' };
  // Der Link darf als nackter shlink:/ kommen ODER hinter einer Betrachter-Adresse mit `#`.
  const i = text.indexOf('shlink:/');
  if (i === -1) return { fehler: 'praefix' };
  let nutzlast;
  try { nutzlast = JSON.parse(b64uZuText(text.slice(i + 'shlink:/'.length).trim())); }
  catch (e) { return { fehler: 'unlesbar' }; }
  if (!nutzlast || typeof nutzlast.url !== 'string' || typeof nutzlast.key !== 'string') {
    return { fehler: 'unvollstaendig' };
  }
  // Nur https. Ein Klartext-Abruf wäre hier besonders falsch: die Chiffre ginge zwar
  // verschlüsselt über die Leitung, die Adresse aber offen — und sie ist das Geheimnis.
  // Dieselbe Prüfung wie beim Erzeugen (SHL-ABLAGE-URL-BLOCK): nur https, ohne Zugangsdaten, ohne Leer- und Steuerzeichen.
  const adresse = shlAblageUrlPruefen(nutzlast.url);
  if (!adresse.ok) return { fehler: adresse.grund === 'kein-https' ? 'nichthttps' : 'adresse' };
  if (Number.isFinite(nutzlast.exp) && nutzlast.exp * 1000 < Date.now()) {
    return { fehler: 'abgelaufen' };
  }
  return { teile: nutzlast };
}

function istDirektweg(p) { return typeof p.flag === 'string' && p.flag.includes('U'); }
function brauchtPasscode(p) { return typeof p.flag === 'string' && p.flag.includes('P'); }

function befundZeigen() {
  befundListe.textContent = '';
  const f = t().feld;
  let host = teile.url;
  try { host = new URL(teile.url).host; } catch (e) { /* zur Anzeige reicht der rohe Wert */ }
  zeile(befundListe, f.adresse, host);
  zeile(befundListe, f.weg, istDirektweg(teile) ? t().weg.direkt : t().weg.manifest);
  if (teile.label) zeile(befundListe, f.bezeichnung, String(teile.label));
  if (Number.isFinite(teile.exp)) {
    zeile(befundListe, f.ablauf, new Date(teile.exp * 1000).toLocaleString(sprache === 'de' ? 'de-DE' : 'en-GB'));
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
    // Einzeldatei-Ausnahme: GET, `recipient` als Abfrage-Parameter (Spec, Abschnitt
    // „SMART Health Link Direct File Request (with U Flag)").
    const adresse = new URL(p.url);
    adresse.searchParams.set('recipient', EMPFAENGER_VORGABE);
    const antwort = await fetch(adresse.toString(), { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (antwort.status === 404 || antwort.status === 410) throw new Error('verbraucht');
    if (!antwort.ok) throw new Error('verbindung');
    return [{ jwe: (await antwort.text()).trim() }];
  }
  // Der Regelweg: POST, `recipient` im JSON-Körper — plus `passcode`, wenn der Link ihn verlangt.
  const koerper = { recipient: EMPFAENGER_VORGABE };
  if (brauchtPasscode(p)) koerper.passcode = document.getElementById('passcode-eingabe').value.trim();
  const antwort = await fetch(p.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(koerper),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (antwort.status === 404 || antwort.status === 410) throw new Error('verbraucht');
  if (antwort.status === 401) {
    /* Falscher oder fehlender Passcode. Die Spec verlangt, dass der Server die verbleibenden
       Versuche mitteilt — die gehören der Bürgerin gesagt, denn danach ist die Freigabe hin. */
    let rest = null;
    try { rest = (await antwort.json()).remainingAttempts; } catch (e) { /* ohne Zahl eben ohne */ }
    const f = new Error('passcode');
    f.rest = rest;
    throw f;
  }
  if (!antwort.ok) throw new Error('verbindung');
  try { manifest = await antwort.json(); } catch (e) { throw new Error('manifestform'); }
  const dateien = manifest && Array.isArray(manifest.files) ? manifest.files : [];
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

/* Ein Eintrag des Manifests → seine JWE. `embedded` ODER `location` — die Spec erlaubt beides und verlangt mindestens eines.
   Sind beide da, sind sie laut Spec identisch; dann kostet `embedded` einen Abruf weniger. Der `contentType` des Eintrags
   zählt hier nicht: welche Art die Datei hat, sagt erst der entschlüsselte Inhalt (Bedingung Krypto S4). */
async function eintragHolen(datei) {
  if (!datei || typeof datei !== 'object') throw new Error('manifestform');
  if (typeof datei.embedded === 'string' && datei.embedded) return datei.embedded.trim();
  if (typeof datei.location === 'string' && datei.location) {
    const ort = shlAblageUrlPruefen(datei.location, { ohneLaenge: true });
    if (!ort.ok) throw new Error(ort.grund === 'kein-https' ? 'nichthttps' : 'adresse');
    const zweite = await fetch(datei.location, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (zweite.status === 404 || zweite.status === 410) throw new Error('verbraucht');
    if (!zweite.ok) throw new Error('verbindung');
    return (await zweite.text()).trim();
  }
  throw new Error('manifestform');
}

/* ── Schritt 3: entschlüsseln. JWE compact, alg: dir, enc: A256GCM. ────────────────────────
   Zwei Stellen, an denen man das erfahrungsgemäß falsch macht, beide hier bewusst benannt:
     · WebCrypto will Chiffre UND Prüfsumme aneinandergehängt, nicht getrennt.
     · Die Zusatzdaten (AAD) sind der KODIERTE Kopf als ASCII — nicht der dekodierte. */
async function entschluesseln(jwe, keyB64u) {
  const abschnitte = String(jwe).split('.');
  if (abschnitte.length !== 5) throw new Error('entschluesseln');
  const [kopfB64u, , ivB64u, chiffreB64u, pruefB64u] = abschnitte;
  const chiffre = b64uZuBytes(chiffreB64u);
  const pruef = b64uZuBytes(pruefB64u);
  const zusammen = new Uint8Array(chiffre.length + pruef.length);
  zusammen.set(chiffre, 0);
  zusammen.set(pruef, chiffre.length);
  const schluessel = await crypto.subtle.importKey('raw', b64uZuBytes(keyB64u), 'AES-GCM', false, ['decrypt']);
  const klar = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64uZuBytes(ivB64u), additionalData: new TextEncoder().encode(kopfB64u), tagLength: 128 },
    schluessel, zusammen);
  return new Uint8Array(klar);
}

/* Nur zur Anzeige: was für ein Dokument ist das? Keine Auslegung, keine Umformung —
   es wird gelesen, was dasteht, und sonst nichts. */
function artErkennen(bytes) {
  const binaer = binaerDatei(bytes);
  if (binaer) return 'Binary · ' + binaer.typ;
  try {
    const o = JSON.parse(new TextDecoder().decode(bytes));
    const profil = o && o.meta && Array.isArray(o.meta.profile) ? o.meta.profile[0] : '';
    if (o && o.resourceType) return profil ? o.resourceType + ' · ' + profil : o.resourceType;
  } catch (e) { /* kein JSON — dann eben nicht */ }
  return '—';
}

/* Ein Auszug, der kein FHIR ist, reist im Link als FHIR-Ressource Binary (Kern: auszugLinkTeile). Gespeichert wird dann die Datei
   selbst, nicht die Hülle: eine PDF als .pdf, die Antwort an eine Stelle als .jwe (L1b, 19.10.2026). Der Typ kommt nur aus dieser
   geschlossenen Liste, nie frei aus der Datei; ein unbekannter bleibt die Hülle. Die Antwort an eine Stelle ist für die Stelle
   verschlüsselt: diese Seite öffnet sie NIE (sie hat den Schlüssel nicht), sie gibt sie unverändert weiter. */
const BINAER_ENDUNGEN = Object.freeze({
  'application/jose': 'jwe', 'application/pdf': 'pdf', 'application/json': 'json', 'text/vcard': 'vcf',
  'text/calendar': 'ics', 'application/xml': 'xml', 'text/xml': 'xml', 'text/plain': 'txt',
});
function binaerDatei(bytes) {
  let o;
  try { o = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { return null; }
  if (!o || o.resourceType !== 'Binary' || typeof o.data !== 'string' || typeof o.contentType !== 'string') return null;
  const typ = o.contentType.split(';')[0].trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(BINAER_ENDUNGEN, typ)) return null;
  let roh;
  try { roh = atob(o.data); } catch (e) { return null; }
  const inhalt = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) inhalt[i] = roh.charCodeAt(i);
  return { inhalt, typ, endung: BINAER_ENDUNGEN[typ] };
}

/* Der Name der gespeicherten Datei (30.11.2026). Ein signiertes Modul-Bündel aus dem Studio (application/json mit
   modulSignaturJws und providerCredentialJws, U2-ADR-499) heißt nach Modultyp und Herkunft aus der Nutzlast der Modulsignatur,
   damit es als Modul erkennbar ist. Der Name ist nur Anzeige, geprüft wird erst beim Einlass in der Anwendung; er trägt nur
   [a-z0-9-]. Alles andere bleibt bei freigabe-<Datum>. Probe: „[SHL·Abholseite·Modul]“. */
function freigabeDateiname(binaer, datum) {
  const rest = 'freigabe-' + datum + '.' + binaer.endung;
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
  return 'vivodepot-modul-' + (teile.length ? teile.join('-') : datum) + '.json';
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
      console.error('[empfangen] Entschlüsselung einer Datei gescheitert:', x);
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
  const f = t().feld;
  const zahl = (n) => n.toLocaleString(sprache === 'de' ? 'de-DE' : 'en-GB') + ' Bytes';
  const knoepfe = document.getElementById('abgeholt-dateien');
  knoepfe.textContent = '';
  if (ergebnisse.length <= 1) {
    zeile(ergebnisListe, f.art, artErkennen(klartext));
    zeile(ergebnisListe, f.groesse, zahl(klartext.length));
    speichernKnopf.hidden = false;
  } else {
    // Mehrere Dateien: je Datei eine Zeile und ein eigener Knopf; eine nicht lesbare steht mit ihrem Grund da.
    ergebnisse.forEach((e, i) => {
      const name = f.datei + ' ' + (i + 1);
      if (!e.klartext) { zeile(ergebnisListe, name, f.fehlt + ' — ' + (t().fehler[e.fehler] || t().fehler.unerwartet)); return; }
      zeile(ergebnisListe, name, artErkennen(e.klartext) + ', ' + zahl(e.klartext.length));
      const k = document.createElement('button');
      k.className = 'vd-knopf--haupt';
      k.textContent = t()['datei-speichern'] + ' ' + (i + 1);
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
    console.error('[empfangen] Abruf/Entschlüsselung gescheitert:', e);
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
   andere als FHIR-JSON. Der Typ kommt nur aus dem entschlüsselten Inhalt (binaerDatei), nie aus dem Manifest. */
function klartextSpeichern(bytes) {
  const binaer = binaerDatei(bytes);
  if (binaer) {
    dateiGeben(binaer.inhalt, freigabeDateiname(binaer, new Date().toISOString().slice(0, 10)), binaer.typ);
    return;
  }
  dateiGeben(bytes, 'freigabe-' + new Date().toISOString().slice(0, 10) + '.json',
    'application/fhir+json');
}

speichernKnopf.addEventListener('click', () => {
  if (klartext) klartextSpeichern(klartext);
});

document.getElementById('manifest-knopf').addEventListener('click', () => {
  if (!manifest) return;
  dateiGeben(JSON.stringify(manifest, null, 2) + '\n',
    'manifest-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json');
});

/* ── Auftragsmodus (L6, 02.11.2026, Nachtrag zu U2-ADR-183) ───────────────────────────────────────────────────────────────
   Öffnet Vivodepot diese Seite, schickt sie „bereit“ an ihren Öffner. Der Kern antwortet mit einem Auftrag: url und flag aus
   dem Link, NIE den Schlüssel. Diese Seite holt nur die verschlüsselte Datei und gibt sie zurück; entschlüsselt wird im Kern.
   - Angenommen wird nur ein Auftrag von genau dem Öffner, mit genau diesen Feldern, vor Fristende, mit einer Adresse, die
     der SHL-ABLAGE-URL-BLOCK durchlässt, ohne Passcode-Flag.
   - Abgeholt wird erst nach einem Klick der Person; der Host steht vorher da.
   - fetch ohne Anmeldedaten (credentials: 'omit') und ohne Referrer; nur https (Block).
   - Zurück geht nur eine Antwort in JWE-Form (fünf Abschnitte, base64url, Größe begrenzt), mit der id des Auftrags.
   - Ein Kern vom Stick hat die Herkunft null; dann geht die Antwort an '*'. Sie ist Chiffrat; der Schlüssel liegt im Kern.
   Probe: tests/shl-abholseite.test.js [Auftrag]. */
const AUFTRAG_FELDER = Object.freeze(['typ', 'fassung', 'id', 'url', 'flag', 'bis']);
const AUFTRAG_HOECHSTENS = 12 * 1024 * 1024;
const JWE_FORM = /^[A-Za-z0-9_-]+\.\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
let auftrag = null;      // { id, url, flag, bis, host, quelle, herkunft }
let auftragJwe = null;

function auftragPruefen(e, oeffner, jetzt) {
  if (!oeffner || !e || e.source !== oeffner) return null;
  const d = e.data;
  if (!d || typeof d !== 'object' || d.typ !== 'vd-shl-holen' || d.fassung !== 1) return null;
  if (Object.keys(d).some((k) => AUFTRAG_FELDER.indexOf(k) < 0)) return null;
  if (typeof d.id !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(d.id)) return null;
  if (typeof d.flag !== 'string' || !/^[LU]*$/.test(d.flag)) return null;
  if (!Number.isFinite(d.bis) || d.bis < (jetzt || Date.now)()) return null;
  const adresse = shlAblageUrlPruefen(d.url);
  if (!adresse.ok) return null;
  return { id: d.id, url: d.url, flag: d.flag, bis: d.bis, host: adresse.host, quelle: e.source, herkunft: e.origin };
}

function antwortJwe(jwe) {
  const s = typeof jwe === 'string' ? jwe.trim() : '';
  return s && s.length <= AUFTRAG_HOECHSTENS && JWE_FORM.test(s) ? s : null;
}

function auftragZeigen() {
  const liste = document.getElementById('auftrag-liste');
  liste.textContent = '';
  zeile(liste, t().feld.adresse, auftrag.host);
  zeile(liste, t().feld.weg, istDirektweg(auftrag) ? t()['auftrag-weg-direkt'] : t().weg.manifest);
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
    auftrag.quelle.postMessage({ typ: 'vd-shl-geholt', fassung: 1, id: auftrag.id, jwe },
      auftrag.herkunft && auftrag.herkunft !== 'null' ? auftrag.herkunft : '*');
    meldung.textContent = t()['auftrag-fertig'];
    meldung.className = 'vd-hinweis';
    knopf.hidden = true;
    document.getElementById('auftrag-datei-knopf').hidden = false;
  } catch (e) {
    console.error('[empfangen] Auftrag gescheitert:', e);
    const bekannt = ['verbraucht', 'verbindung', 'manifestform', 'nichthttps', 'adresse'];
    meldung.textContent = t().fehler[bekannt.includes(e && e.message) ? e.message : 'verbindung'];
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
    if (auftragJwe) dateiGeben(auftragJwe + '\n', 'freigabe-' + new Date().toISOString().slice(0, 10) + '.jwe', 'application/jose');
  });
  try { oeffner.postMessage({ typ: 'vd-shl-bereit', fassung: 1 }, '*'); } catch (e) { /* ohne Öffner bleibt die Seite, wie sie ist */ }
}

btnDe.addEventListener('click', () => spracheSetzen('de'));
btnEn.addEventListener('click', () => spracheSetzen('en'));

/* Kommt der Link als Betrachter-Adresse (…/empfangen.html#shlink:/…), steht er im Fragment.
   Das Fragment geht NIE an den Server — genau dafür sieht die Spec diese Form vor. Wir
   übernehmen ihn ins Feld und prüfen ihn, rufen aber NICHTS ab: der Abruf bleibt ein
   ausdrücklicher Klick, weil er die Freigabe verbraucht. */
if (location.hash && location.hash.length > 1) {
  linkEingabe.value = decodeURIComponent(location.hash.slice(1));
  pruefenKnopf.click();
}
