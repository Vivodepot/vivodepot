
/* ── QR-Übergabe empfangen (b16-Wiedereinbau, Krisenvorsorge-Auftrag 24.08.2026, Zug 3c) ──
   Gegenstück zu `empfaengerQrPayloadBauen`/`empfaengerQrHerausgeben` im Kern. Kein neuer
   Renderer: nach dem Entschlüsseln läuft derselbe Pfad wie eine geöffnete Empfänger-Datei
   (`leseModus = 'sub'`, `renderVollExport()`) — der Zuschnitt hat exakt dieselbe Form. */
const EMPFAENGER_QR_HASH_PRAEFIX = 'eqr=';

async function _empfaengerQrSchluesselEntschluesseln(passwort, saltBytes) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(passwort)),
    { name: 'PBKDF2' }, false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    basis, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

function _empfaengerQrHashLesen() {
  const roh = (typeof location !== 'undefined' && location.hash) ? location.hash.slice(1) : '';
  if (!roh.startsWith(EMPFAENGER_QR_HASH_PRAEFIX)) return null;
  return roh.slice(EMPFAENGER_QR_HASH_PRAEFIX.length);
}

/* Format v2 (U2-ADR-156-Nachtrag QR-Übergabe, 05.10.2026): `v` wird gelesen. v2 öffnet nur mit der AAD
   `vivodepot/empfaenger-qr/v2` (zeichengleich im Kern); damit sind Version und Zweck gebunden. v1 (ohne AAD) ist zum
   Stichtag 2026-11-15 entfallen und wird wie jede unbekannte Version benannt abgelehnt (`qr-fassung-unbekannt`), nicht
   geraten. Das Passwort wird vor der Ableitung auf NFC normalisiert, wie im Kern. */
const EMPFAENGER_QR_AAD = 'vivodepot/empfaenger-qr/v2';

async function _empfaengerQrEntschluesseln(payloadB64, passwort) {
  const json = atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'));
  const umschlag = JSON.parse(json);
  if (!umschlag || umschlag.v !== 2) throw new Error('qr-fassung-unbekannt');
  const salt = base64ToBytes(umschlag.s);
  const iv = base64ToBytes(umschlag.i);
  const ct = base64ToBytes(umschlag.c);
  const key = await _empfaengerQrSchluesselEntschluesseln(String(passwort).normalize('NFC'), salt);
  const aad = new TextEncoder().encode(EMPFAENGER_QR_AAD);
  const klartext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, ct);
  return JSON.parse(new TextDecoder().decode(klartext));
}

/* The code opens with every spelling the file for recipients opens with: the six words with spaces, in capitals or with a space at the end, and the password
   as typed (finding SECHS-WOERTER-QR-NUR-WIE-GETIPPT, 27.12.2026). Only a password that does not fit goes on to the next spelling. */
async function _openRecipientQr(payloadB64, password) {
  let last = _empfaengerJweFehler();
  for (const spelling of _empfaengerPasswortFormenLesen(password)) {
    try { return await _empfaengerQrEntschluesseln(payloadB64, spelling); }
    catch (e) { if (!e || e.name !== 'OperationError') throw e; last = e; }
  }
  throw last;
}
function renderEmpfaengerQrPasswort(payloadB64) {
  geoeffneteDateiSetzen(null);   // U2-ADR-535 K4: ein Eingang ohne Datei hat keinen Datei-Weg
  const wrap = el('app');
  setModusFarbe('sub');
  wrap.className = 'sheet-screen';
  wrap.innerHTML =
    '<div class="sheet vd-karte" role="main">' +
      sprachUmschalterHTML() +
      '<h1 class="vd-h1">' + escapeHTML(STRINGS.pwTitel) + '</h1>' +
      '<p class="hint vd-hinweis">' + escapeHTML(STRINGS.kreiseQrEmpfangHint) + '</p>' +
      '<form id="pw-form" autocomplete="off">' +
        _pwFeldHTML() +
        '<div class="sheet-aktionen">' +
          '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
          '<button type="submit" class="btn vd-knopf--haupt">' + escapeHTML(STRINGS.pwOeffnen) + '</button>' +
        '</div>' +
      '</form>' +
    '</div>';
  el('btn-zurueck').addEventListener('click', () => {
    if (typeof history !== 'undefined' && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    renderWelcome();
  });
  sprachUmschalterVerdrahten(() => renderEmpfaengerQrPasswort(payloadB64));
  _pwFeldVerdrahten();
  let versuche = 0;
  const form = el('pw-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = el('pw-feld').value;       // nie loggen, nie in URL
    const f = el('pw-fehler');
    try {
      const nutzlast = await _openRecipientQr(payloadB64, pw);
      if (typeof nutzlast.ablauf === 'number' && Date.now() > nutzlast.ablauf) {
        f.textContent = STRINGS.kreiseQrAbgelaufen; f.hidden = false; el('pw-feld').value = '';
        return;
      }
      el('pw-feld').value = '';
      data = await _depotUebernehmenGeprueft(nutzlast.inhalt);
      leseModus = 'sub';
      subInfo = { inhaberin: '', bezeichnung: nutzlast.kreis || '' };
      renderVollExport();
    } catch (err) {
      const fassung = err && err.message === 'qr-fassung-unbekannt';
      versuche += 1;
      _pwFehlerZeigen(fassung ? STRINGS.kreiseQrFassung : _pwFehlerText(err, versuche), true);
    }
  });
  const pf = el('pw-feld'); if (pf && pf.focus) pf.focus();
}
