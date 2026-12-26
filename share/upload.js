'use strict';
// U2-ADR-183 — Upload-Logik dieser eigenständigen Seite. Läuft NIE im Kontext von
// vivodepot.html — das ist der ganze Punkt (connect-src 'none' bleibt dort unangetastet).

/* Typ und Endung der verschlüsselten Datei. Ohne die Quelldatei (ungefertigte Seite) bleibt der Knopf aus. */
/* SOURCE-FILE:BEGIN transfers/sealed-file.js — filled by the build. */
const SEALED_FILE = null;
/* SOURCE-FILE:END */

const dateiEingabe = document.getElementById('datei-eingabe');
if (SEALED_FILE) dateiEingabe.accept = '.' + SEALED_FILE.ending() + ',' + SEALED_FILE.mediaType();
const knopf = document.getElementById('hochladen-knopf');
const fehlerText = document.getElementById('fehler-text');
const ergebnis = document.getElementById('ergebnis');
const urlFeld = document.getElementById('url-feld');
const einwilligung = document.getElementById('einwilligung-art9');
const zuruecknehmenFeld = document.getElementById('zuruecknehmen-feld');
const abrufZeile = document.getElementById('abruf-zeile');
const abrufFeld = document.getElementById('abruf-feld');
const ergebnisText = document.getElementById('ergebnis-zeile');
const zuruecknehmenText = document.getElementById('zuruecknehmen-zeile');

// Texte, Marke und Betrieb kommen aus Modulen (sprache.js: sprachen/, marke.json, betrieb.json). Bis sie geladen sind, bleibt
// der Knopf aus; ohne Module zeigt die Seite keinen Text und lädt nichts hoch.
let texte = null;
const t = (schluessel) => (texte ? texte.t(schluessel) : '');

/* Rückgabe-Text mit Lösch-Code (02.11.2026, Freigabe zurücknehmen): `vdablage1.<URL als base64url>.<Lösch-Code als base64url>`,
   EIN Kopierfeld statt der bloßen URL. Der Lösch-Code steht nur in diesem Feld: nie in localStorage, nie in der Adresszeile.
   Bleibt AUS, bis der Kern den Rückgabe-Text lesen kann (Kern-Wagen nach dem Host); bis dahin zeigt das Feld die URL wie
   bisher, und der Code verfällt ungenutzt. Die Probe dazu läuft im Bau der Website. */
const RUECKGABE_MIT_LOESCH_CODE = true;

function b64uAusBytes(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/* SHARE-ZURUECKNEHMEN-OHNE-WEG (07.11.2026): unabhängig vom Schalter oben bekommt die Person den Link zum Zurücknehmen
   (zuruecknehmen.html#<Lösch-Code base64url>), in einem eigenen Feld, nur in diesem Feld. Die Probe dazu läuft im Bau der Website. */
/* Die Adresse der Seite zum Zurücknehmen, nach ihrer Rolle aus marke.json. Fehlt sie, bleibt der Knopf zum Hochladen aus: eine Freigabe ohne
   Weg zum Zurücknehmen entsteht nicht. */
const ruecknahmeAdresse = (marke) => {
  const a = marke && marke.adressenNachRolle && marke.adressenNachRolle.takeBack;
  return typeof a === 'string' && /^https:\/\/[^\s"<>#]+$/.test(a) ? a : null;
};
function zuruecknehmenLink(loeschHex) {
  if (!/^[0-9a-f]{64}$/.test(String(loeschHex || ''))) return '';
  const code = new Uint8Array(32);
  for (let i = 0; i < 32; i++) code[i] = parseInt(loeschHex.slice(2 * i, 2 * i + 2), 16);
  if (!texte) return '';
  return ruecknahmeAdresse(texte.marke) + '#' + b64uAusBytes(code);
}
function rueckgabeText(url, loeschHex) {
  if (!RUECKGABE_MIT_LOESCH_CODE || !/^[0-9a-f]{64}$/.test(String(loeschHex || ''))) return url;
  const code = new Uint8Array(32);
  for (let i = 0; i < 32; i++) code[i] = parseInt(loeschHex.slice(2 * i, 2 * i + 2), 16);
  return 'vdablage1.' + b64uAusBytes(new TextEncoder().encode(url)) + '.' + b64uAusBytes(code);
}

function sprachTextenAnwenden() {
  if (texte) texte.anwenden();
}

// SHARE-ART9 (07.11.2026): der Knopf geht nur mit Datei UND Häkchen an; das Häkchen ist nie vorbelegt.
function knopfStellen() {
  knopf.disabled = !(texte && dateiEingabe.files.length && einwilligung.checked);
  const hinweis = document.getElementById('knopf-hinweis');
  if (hinweis) hinweis.hidden = !knopf.disabled;
}
// Kopieren-Knöpfe (Fremde-Durchgang 28.11.2026): kopiert den ganzen Feldinhalt, auch wenn das Feld ihn abgeschnitten zeigt.
// Nur auf Klick der Person; nichts wird gespeichert.
document.querySelectorAll('[data-kopiert-aus]').forEach((k) => {
  k.addEventListener('click', async () => {
    const feld = document.getElementById(k.getAttribute('data-kopiert-aus'));
    if (!feld || !feld.value) return;
    try { await navigator.clipboard.writeText(feld.value); } catch (e) { feld.select(); document.execCommand('copy'); }
    k.textContent = t('kopiert');
    setTimeout(() => { k.textContent = t('kopieren'); }, 2000);
  });
});
dateiEingabe.addEventListener('change', () => {
  knopfStellen();
  fehlerText.textContent = '';
  ergebnis.classList.remove('zeigen');
});
einwilligung.addEventListener('change', knopfStellen);

knopf.addEventListener('click', async () => {
  const datei = dateiEingabe.files[0];
  if (!datei) return;
  if (!einwilligung.checked) { fehlerText.textContent = t('fehler.einwilligung'); return; }

  knopf.disabled = true;
  fehlerText.textContent = '';

  /* ZWEI DATEIEN JE LINK (18.12.2026, Krypto-RbB SHL zweiter Manifest-Eintrag): die Anwendung legt die verschlüsselten Dateien eines
     Links in EINE .jose-Datei, je Zeile eine JWE. Zwei Zeilen gehen als `datei` und `datei2` in EINEM Aufruf hinaus; hochladen.php
     nimmt beide in einer Transaktion oder keine. Mehr als zwei nimmt diese Seite nicht an. Die Probe dazu läuft im Bau der Website. */
  let zeilen = [];
  try { zeilen = (await datei.text()).split(/\r?\n/).map((z) => z.trim()).filter(Boolean); } catch (e) { zeilen = []; }
  if (zeilen.length > 2) {
    fehlerText.textContent = t('fehler.format') || t('fehler.unerwartet');
    knopf.disabled = false;
    return;
  }
  const formular = new FormData();
  if (zeilen.length === 2) {
    formular.append('datei', new Blob([zeilen[0]], { type: SEALED_FILE.mediaType() }), 'teil-1.' + SEALED_FILE.ending());
    formular.append('datei2', new Blob([zeilen[1]], { type: SEALED_FILE.mediaType() }), 'teil-2.' + SEALED_FILE.ending());
  } else {
    formular.append('datei', datei);
  }
  formular.append('einwilligung', 'art9-ja');

  try {
    const antwort = await fetch('hochladen.php', { method: 'POST', body: formular });
    const daten = await antwort.json().catch(() => null);

    if (!antwort.ok || !daten || !daten.url) {
      const grund = (daten && daten.fehler) || '';
      fehlerText.textContent = (/^[a-z-]+$/.test(grund) && t('fehler.' + grund)) || t('fehler.unerwartet');
      knopf.disabled = false;
      return;
    }

    urlFeld.value = rueckgabeText(daten.url, daten.loesch);
    // Zeigt das Feld den Rückgabe-Text, steht die Abruf-URL lesbar im eigenen Feld (Widerruf per E-Mail, Satz E1).
    const mitRueckgabe = urlFeld.value !== daten.url;
    if (ergebnisText) ergebnisText.setAttribute('data-t', mitRueckgabe ? 'ergebnis-text-rueckgabe' : 'ergebnis-text');
    if (zuruecknehmenText) zuruecknehmenText.setAttribute('data-t', mitRueckgabe ? 'zuruecknehmen-text-rueckgabe' : 'zuruecknehmen-text');
    abrufFeld.value = mitRueckgabe ? daten.url : '';
    abrufFeld.hidden = !mitRueckgabe;
    abrufZeile.hidden = !mitRueckgabe;
    const abrufKopieren = document.getElementById('abruf-kopieren');
    if (abrufKopieren) abrufKopieren.hidden = !mitRueckgabe;
    sprachTextenAnwenden();
    zuruecknehmenFeld.value = zuruecknehmenLink(daten.loesch);
    ergebnis.classList.add('zeigen');
    dateiEingabe.value = '';
    knopf.disabled = true;
  } catch (e) {
    fehlerText.textContent = t('fehler.verbindung');
    knopf.disabled = false;
  }
});

window.shareTexte.laden('ablegen').then((api) => { if (SEALED_FILE && ruecknahmeAdresse(api.marke)) texte = api; knopfStellen(); }, () => { /* ohne Module bleibt der Knopf aus */ });
