'use strict';
/* Freigabe zurücknehmen (02.11.2026, Nachtrag zu U2-ADR-183). Der Kern öffnet diese Seite als gewöhnlichen Link,
   zuruecknehmen.html#<Lösch-Code als base64url>; er selbst macht keinen Netzaufruf. Der Code steht im Fragment, das kein
   Browser an einen Server schickt, und diese Seite entfernt ihn sofort aus der Adresszeile (history.replaceState), bevor
   sie irgendetwas anderes tut. Er geht nur einmal hinaus: im Körper des POST an loeschen.php, nach dem Klick.
   Nichts wird gespeichert (kein localStorage, kein Cookie). Die Probe dazu läuft im Bau der Website. */

const CODE = /^[A-Za-z0-9_-]{43}$/;   // 32 Bytes in base64url ohne Auffüllung

function codeAusFragment() {
  const roh = String(location.hash || '').replace(/^#/, '');
  history.replaceState(null, '', location.pathname + location.search);
  return CODE.test(roh) ? roh : null;
}
// Gleich beim Laden, vor allem anderen: die Adresszeile trägt den Code danach nicht mehr.
const codeB64 = codeAusFragment();

function b64uZuHex(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '=');
  let hex = '';
  for (let i = 0; i < bin.length; i++) hex += bin.charCodeAt(i).toString(16).padStart(2, '0');
  return hex;
}

// Texte, Marke und Betrieb kommen aus Modulen (siehe sprache.js).
let texte = null;
const ERGEBNISSE = Object.freeze(['zurueckgenommen', 'schon_zurueckgenommen', 'schon_abgeholt', 'nicht_da']);

const frage = document.getElementById('frage');
const knopf = document.getElementById('zuruecknehmen-knopf');
const antwort = document.getElementById('antwort');
const antwortText = document.getElementById('antwort-text');
const antwortHinweis = document.getElementById('antwort-hinweis');
const fehlerText = document.getElementById('fehler-text');

let letzterStand = null;   // ergebnis-Schlüssel oder fehler-Schlüssel, damit der Sprachwechsel ihn neu setzt

function zeigen() {
  if (!texte) return;
  texte.anwenden();
  fehlerText.textContent = '';
  if (ERGEBNISSE.indexOf(letzterStand) >= 0) {
    const [satz, hinweis] = texte.t('ergebnis.' + letzterStand);
    antwortText.textContent = satz;
    antwortHinweis.textContent = hinweis;
  } else if (letzterStand) {
    fehlerText.textContent = texte.t('fehler.' + letzterStand);
  }
}

if (codeB64) {
  frage.hidden = false;
} else {
  letzterStand = 'code';
}

knopf.addEventListener('click', async () => {
  if (!codeB64 || !texte) return;
  knopf.disabled = true;
  try {
    const r = await fetch('loeschen.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loesch: b64uZuHex(codeB64) }),
      credentials: 'omit',
      cache: 'no-store',
    });
    const daten = await r.json().catch(() => null);
    const status = daten && daten.status;
    if ((r.status === 200 || r.status === 409) && ERGEBNISSE.indexOf(status) >= 0) letzterStand = status;
    else if (r.status === 404) letzterStand = 'nicht_da';
    else if (r.status === 429) letzterStand = 'rate';
    else letzterStand = 'unerwartet';
  } catch (e) {
    letzterStand = 'verbindung';
  }
  if (ERGEBNISSE.indexOf(letzterStand) >= 0) {
    frage.hidden = true;
    antwort.hidden = false;
  } else {
    knopf.disabled = false;
  }
  zeigen();
});

window.shareTexte.laden('zuruecknehmen').then((api) => { texte = api; api.beiWechsel = zeigen; zeigen(); }, () => { /* ohne Module bleibt die Seite leer */ });
