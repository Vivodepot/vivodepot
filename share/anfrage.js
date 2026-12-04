'use strict';
/* Die Abholseite für Anfragen und Vorlagen (anfrage.html), Befund QR-ABHOLSEITE-ANFRAGE-FEHLT, 16.11.2026.
   Kein Netzaufruf: der Inhalt steckt im Teil hinter dem Gatter der Adresse und verlässt diese Seite nie.
   - `#anfrage=…` (Umschlag als base64url oder kompakt mit `z1.`): Weiterleitung auf die App der Sprache, derselbe Teil hinter dem Gatter.
   - `#vorlage=…` (base64url(deflate-raw(JSON)); oder nur die Kennung als base64url(JSON)): im Browser entpackt, lesbar gezeigt,
     als Datei speicherbar.
   - `#antrag=…` und `#modul=…` (der Kopf als base64url(JSON): Nummer, Art, sha256 über die Bytes der Datei; Befund
     QR-ANTRAG-FUEHRT-INS-LEERE, 30.11.2026): Nummer, Art und Prüfsumme lesbar; eine gewählte Datei wird auf dem Gerät gegen die
     Prüfsumme verglichen (Web Crypto, kein Netz). Probe: tests/abholseite-antrag-modul.test.js.
   Fremde Werte gehen nur über textContent in die Seite, nie über innerHTML. Die reinen Funktionen sind ohne Seite prüfbar
   (tests/qr-abholseite-quelle.test.js). */

const ANFRAGE_ZIELE = Object.freeze({ de: 'https://privat-de.vivodepot.org/', en: 'https://privat-en.vivodepot.org/' });
const MAX_FRAGMENT = 200000;      // Zeichen des Inhalts im Link
const MAX_ENTPACKT = 1000000;     // Bytes nach dem Entpacken
const MAX_FELDER_ANZEIGE = 200;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

const TEXTE = Object.freeze({
  de: Object.freeze({
    'titel-leer': 'Anfrage oder Vorlage öffnen',
    'titel-anfrage': 'Anfrage öffnen',
    'titel-vorlage': 'Vorlage öffnen',
    'leer-1': 'Diese Seite öffnet, was eine Stelle Ihnen über einen Code oder Link schickt: eine Anfrage nach Ihren Angaben oder eine Vorlage für ein Formular.',
    'anfrage-1': 'Sie haben eine Anfrage bekommen.',
    'anfrage-2': 'Der Inhalt der Anfrage bleibt im Link und wird nicht an einen Server geschickt.',
    'anfrage-weiter': 'Weiter zu Vivodepot',
    'anfrage-3': 'Geht es nicht von selbst weiter, öffnen Sie diesen Link.',
    'vorlage-felder': 'Diese Angaben fragt die Vorlage ab:',
    'vorlage-speichern': 'Als Datei speichern',
    'vorlage-hinweis': 'Die Datei öffnen Sie danach im Vivodepot Studio.',
    'kennung-hinweis': 'Die Datei dieser Vorlage bekommen Sie bei der Stelle, die Ihnen den Code geschickt hat.',
    'kennung-text': 'Dieser Code verweist auf die Vorlage „{name}“{fassung}.',
    'fassung': 'Fassung {n}',
    'pflicht': 'Pflichtangabe',
    'ohne-name': 'Vorlage ohne Namen',
    'fehler-kein-entpacken': 'Dieser Browser kann den Inhalt nicht entpacken. Öffnen Sie den Link in einem aktuellen Browser.',
    'fehler-inhalt': 'Der Inhalt dieses Links ist nicht lesbar. Bitten Sie die Stelle, Ihnen den Code oder Link noch einmal zu schicken.',
    'fehler-anfrage': 'Der Inhalt dieser Anfrage ist nicht lesbar. Bitten Sie die Stelle, Ihnen den Code oder Link noch einmal zu schicken.',
    'titel-antrag': 'Antrag prüfen',
    'titel-modul': 'Modul prüfen',
    'pruefung-nummer-antrag': 'Antragsnummer',
    'pruefung-nummer-modul': 'Modul-ID',
    'pruefung-art-titel': 'Art',
    'pruefung-abdruck-titel': 'Prüfsumme (SHA-256)',
    'pruefung-datei-titel': 'Datei wählen',
    'pruefung-passt': 'Prüfsumme stimmt überein.',
    'pruefung-passt-nicht': 'Prüfsumme stimmt nicht überein.',
    'pruefung-nicht-lesbar': 'Datei nicht lesbar.',
  }),
  en: Object.freeze({
    'titel-leer': 'Open a request or template',
    'titel-anfrage': 'Open a request',
    'titel-vorlage': 'Open a template',
    'leer-1': 'This page opens what an organisation sends you as a code or link: a request for your details, or a template for a form.',
    'anfrage-1': 'You have received a request.',
    'anfrage-2': 'The content of the request stays in the link and is not sent to a server.',
    'anfrage-weiter': 'Continue to Vivodepot',
    'anfrage-3': 'If it does not continue by itself, open this link.',
    'vorlage-felder': 'This template asks for:',
    'vorlage-speichern': 'Save as file',
    'vorlage-hinweis': 'You then open the file in Vivodepot Studio.',
    'kennung-hinweis': 'You get the file of this template from the organisation that sent you the code.',
    'kennung-text': 'This code points to the template “{name}”{fassung}.',
    'fassung': 'version {n}',
    'pflicht': 'required',
    'ohne-name': 'Template without a name',
    'fehler-kein-entpacken': 'This browser cannot unpack the content. Open the link in a current browser.',
    'fehler-inhalt': 'The content of this link cannot be read. Ask the organisation to send you the code or link again.',
    'fehler-anfrage': 'The content of this request cannot be read. Ask the organisation to send you the code or link again.',
    'titel-antrag': 'Check application',
    'titel-modul': 'Check module',
    'pruefung-nummer-antrag': 'Application number',
    'pruefung-nummer-modul': 'Module ID',
    'pruefung-art-titel': 'Type',
    'pruefung-abdruck-titel': 'Checksum (SHA-256)',
    'pruefung-datei-titel': 'Choose file',
    'pruefung-passt': 'Checksum matches.',
    'pruefung-passt-nicht': 'Checksum does not match.',
    'pruefung-nicht-lesbar': 'File could not be read.',
  }),
});

function sprache(suche, navigatorSprache) {
  const m = /(?:^|[?&])lang=([a-z]{2})/i.exec(String(suche || ''));
  const w = m ? m[1].toLowerCase() : String(navigatorSprache || '').slice(0, 2).toLowerCase();
  return w === 'en' ? 'en' : 'de';
}

// Der Inhalt hinter dem Gatter: { art: 'anfrage'|'vorlage'|'antrag'|'modul'|null, wert }. Der Wert wird hier nur auf die Zeichen geprüft.
function fragmentLesen(hash) {
  const t = String(hash || '').replace(/^#/, '');
  if (!t) return { art: null, wert: '' };
  for (const teil of t.split('&')) {
    const i = teil.indexOf('=');
    if (i < 0) continue;
    const art = teil.slice(0, i);
    if (FRAGMENT_ARTEN.includes(art)) return { art, wert: teil.slice(i + 1) };
  }
  return { art: null, wert: '' };
}

const FRAGMENT_ARTEN = Object.freeze(['anfrage', 'vorlage', 'antrag', 'modul']);
/* Je Art die Felder des Kopfs, wie das Studio sie schreibt: Antrag (antragId, einreichungsArt, sha256), Modul (id, modulTyp, sha256). */
const KOPF_FELDER = Object.freeze({ antrag: Object.freeze({ nummer: 'antragId', art: 'einreichungsArt' }), modul: Object.freeze({ nummer: 'id', art: 'modulTyp' }) });
const SHA256_HEX = /^[0-9a-f]{64}$/;
const KOPF_TEXT = /^[^\u0000-\u001f\u007f]{1,120}$/;

// Ergebnis: { art: 'pruefung', quelle: 'antrag'|'modul', nummer, artName, sha256 } | { fehler: 'inhalt' }.
function kopfLesen(wert, quelle) {
  const f = KOPF_FELDER[quelle];
  if (!f || !wert || wert.length > 4000 || !BASE64URL.test(wert)) return { fehler: 'inhalt' };
  let k;
  try { k = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(base64urlZuBytes(wert))); } catch (e) { return { fehler: 'inhalt' }; }
  if (!istObjekt(k) || typeof k.sha256 !== 'string' || !SHA256_HEX.test(k.sha256)) return { fehler: 'inhalt' };
  const nummer = k[f.nummer], artName = k[f.art];
  if (typeof nummer !== 'string' || !KOPF_TEXT.test(nummer)) return { fehler: 'inhalt' };
  if (artName != null && (typeof artName !== 'string' || !KOPF_TEXT.test(artName))) return { fehler: 'inhalt' };
  return { art: 'pruefung', quelle, nummer, artName: artName || '', sha256: k.sha256 };
}

// sha256 über die Bytes, als Kleinbuchstaben-Hex; auf dem Gerät (Web Crypto).
async function abdruckHex(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  let h = '';
  for (const b of d) h += b.toString(16).padStart(2, '0');
  return h;
}

function anfrageWertGueltig(wert) {
  const w = String(wert || '');
  if (!w || w.length > MAX_FRAGMENT) return false;
  return BASE64URL.test(w.startsWith('z1.') ? w.slice(3) : w);
}

function anfrageZiel(wert, spr) {
  return ANFRAGE_ZIELE[spr === 'en' ? 'en' : 'de'] + '#anfrage=' + wert;
}

function base64urlZuBytes(text) {
  if (!BASE64URL.test(text)) return null;
  const b = String(text).replace(/-/g, '+').replace(/_/g, '/');
  const roh = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes;
}

async function entpacken(bytes) {
  if (typeof DecompressionStream !== 'function' || typeof ReadableStream !== 'function') return { fehler: 'kein-entpacken' };
  try {
    const quelle = new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } });
    const leser = quelle.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const teile = [];
    let n = 0;
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      n += value.length;
      if (n > MAX_ENTPACKT) { try { await leser.cancel(); } catch (e) { /* zu groß: abgebrochen */ } return { fehler: 'inhalt' }; }
      teile.push(value);
    }
    const aus = new Uint8Array(n);
    let o = 0;
    for (const t of teile) { aus.set(t, o); o += t.length; }
    return { bytes: aus };
  } catch (e) { return { fehler: 'inhalt' }; }
}

function istObjekt(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }

// Ein Text je Sprache: eine Zeichenkette oder ein Objekt { de, en, … }.
function sprachText(x, spr) {
  if (typeof x === 'string') return x.trim();
  if (istObjekt(x)) {
    const w = x[spr] != null ? x[spr] : (x.de != null ? x.de : x.en);
    if (typeof w === 'string') return w.trim();
    const erster = Object.values(x).find((v) => typeof v === 'string');
    return typeof erster === 'string' ? erster.trim() : '';
  }
  return '';
}

function vorlageName(v, spr) {
  const q = istObjekt(v.wortlautQuelle) ? sprachText(v.wortlautQuelle.titel, spr) : '';
  const d = istObjekt(v.dokument) ? sprachText(v.dokument.titel, spr) : '';
  return q || d || (typeof v.vorlageId === 'string' ? v.vorlageId.trim() : '');
}

// Ergebnis: { art: 'vorlage', name, version, felder: [{ name, pflicht }], text } | { art: 'kennung', name, version } | { fehler }.
async function vorlageLesen(wert, spr) {
  if (!wert || wert.length > MAX_FRAGMENT || !BASE64URL.test(wert)) return { fehler: 'inhalt' };
  let bytes;
  try { bytes = base64urlZuBytes(wert); } catch (e) { return { fehler: 'inhalt' }; }
  if (!bytes) return { fehler: 'inhalt' };
  let text = null;
  const e = await entpacken(bytes);
  if (e.bytes) {
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(e.bytes); } catch (x) { return { fehler: 'inhalt' }; }
  } else if (e.fehler === 'kein-entpacken') {
    return { fehler: 'kein-entpacken' };
  } else {
    // Kein gepackter Inhalt: nur die Kennung einer Vorlage steht unverpackt im Link.
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (x) { return { fehler: 'inhalt' }; }
  }
  let v;
  try { v = JSON.parse(text); } catch (x) { return { fehler: 'inhalt' }; }
  if (!istObjekt(v)) return { fehler: 'inhalt' };
  const version = Number.isInteger(v.version) ? v.version : null;
  if (!Array.isArray(v.felder)) {
    const name = typeof v.vorlageId === 'string' ? v.vorlageId.trim() : '';
    return name ? { art: 'kennung', name, version } : { fehler: 'inhalt' };
  }
  const felder = [];
  for (const f of v.felder.slice(0, MAX_FELDER_ANZEIGE)) {
    if (!istObjekt(f)) continue;
    const name = sprachText(f.feldname, spr);
    if (name) felder.push({ name, pflicht: f.pflicht === true });
  }
  return { art: 'vorlage', name: vorlageName(v, spr), version, felder, text: JSON.stringify(v, null, 2) };
}

function dateiname(name) {
  const slug = String(name || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return 'vivodepot-vorlage-' + (slug || 'vorlage') + '.json';
}

/* ── die Seite ─────────────────────────────────────────────────────────── */
function seiteStarten(doc, ort, nav, urlApi) {
  const $ = (id) => doc.getElementById(id);
  let spr = sprache(ort.search, nav && nav.language);
  let zustand = { art: 'leer' };
  const t = (k) => TEXTE[spr][k];

  function zeigen(id, an) { const e = $(id); if (e) e.hidden = !an; }
  function alleKaesten(sicht) { for (const id of ['leer', 'anfrage', 'vorlage', 'vorlage-kennung', 'pruefung', 'fehler']) zeigen(id, id === sicht); }
  function fassung(version) { return version == null ? '' : ' (' + t('fassung').replace('{n}', String(version)) + ')'; }

  function malen() {
    doc.documentElement.lang = spr;
    for (const el of doc.querySelectorAll('[data-t]')) { const k = el.getAttribute('data-t'); if (TEXTE[spr][k] != null) el.textContent = TEXTE[spr][k]; }
    $('sprache-de').setAttribute('aria-pressed', String(spr === 'de'));
    $('sprache-en').setAttribute('aria-pressed', String(spr === 'en'));
    // Die gewählte Sprache trägt den Hauptknopf, die andere den Nebenknopf (Formatvorlagen, wie in der Lese-App).
    $('sprache-de').className = spr === 'de' ? 'vd-knopf--haupt' : 'vd-knopf--neben';
    $('sprache-en').className = spr === 'en' ? 'vd-knopf--haupt' : 'vd-knopf--neben';
    const z = zustand;
    if (z.art === 'leer') { alleKaesten('leer'); $('titel').textContent = t('titel-leer'); }
    else if (z.art === 'anfrage') {
      alleKaesten('anfrage'); $('titel').textContent = t('titel-anfrage');
      $('anfrage-weiter').setAttribute('href', anfrageZiel(z.wert, spr));
    } else if (z.art === 'vorlage') {
      alleKaesten('vorlage'); $('titel').textContent = t('titel-vorlage');
      $('vorlage-name').textContent = z.name || t('ohne-name');
      $('vorlage-fassung').textContent = z.version == null ? '' : t('fassung').replace('{n}', String(z.version));
      const liste = $('vorlage-felder');
      while (liste.firstChild) liste.removeChild(liste.firstChild);
      for (const f of z.felder) {
        const li = doc.createElement('li');
        li.textContent = f.name + (f.pflicht ? ' (' + t('pflicht') + ')' : '');
        liste.appendChild(li);
      }
      zeigen('vorlage-felder-titel', z.felder.length > 0);
    } else if (z.art === 'kennung') {
      alleKaesten('vorlage-kennung'); $('titel').textContent = t('titel-vorlage');
      $('kennung-text').textContent = t('kennung-text').replace('{name}', () => z.name).replace('{fassung}', () => fassung(z.version));
    } else if (z.art === 'pruefung') {
      alleKaesten('pruefung'); $('titel').textContent = t(z.quelle === 'modul' ? 'titel-modul' : 'titel-antrag');
      $('pruefung-nummer-titel').textContent = t(z.quelle === 'modul' ? 'pruefung-nummer-modul' : 'pruefung-nummer-antrag');
      $('pruefung-nummer').textContent = z.nummer;
      $('pruefung-art').textContent = z.artName;
      $('pruefung-abdruck').textContent = z.sha256;
      const erg = $('pruefung-ergebnis');
      erg.setAttribute('data-ergebnis', z.ergebnis || '');
      erg.textContent = z.ergebnis ? t('pruefung-' + z.ergebnis) : '';
    } else if (z.art === 'fehler') {
      alleKaesten('fehler'); $('titel').textContent = t('titel-leer');
      $('fehler-text').textContent = t(z.grund);
    }
  }

  function speichern() {
    if (zustand.art !== 'vorlage' || !urlApi || typeof urlApi.createObjectURL !== 'function') return;
    const blob = new doc.defaultView.Blob([zustand.text], { type: 'application/json' });
    const href = urlApi.createObjectURL(blob);
    const a = doc.createElement('a');
    a.setAttribute('href', href);
    a.setAttribute('download', dateiname(zustand.name));
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    if (typeof urlApi.revokeObjectURL === 'function') setTimeout(() => urlApi.revokeObjectURL(href), 1000);
  }

  async function lesen() {
    const f = fragmentLesen(ort.hash);
    if (f.art === 'anfrage') {
      if (!anfrageWertGueltig(f.wert)) { zustand = { art: 'fehler', grund: 'fehler-anfrage' }; malen(); return; }
      zustand = { art: 'anfrage', wert: f.wert };
      malen();
      // Weiter in die App der Sprache, derselbe Inhalt hinter dem Gatter; greift das nicht, bleibt der Link stehen.
      try { ort.replace(anfrageZiel(f.wert, spr)); } catch (e) { /* der Link auf der Seite bleibt */ }
    } else if (f.art === 'vorlage') {
      const r = await vorlageLesen(f.wert, spr);
      if (r.fehler) zustand = { art: 'fehler', grund: r.fehler === 'kein-entpacken' ? 'fehler-kein-entpacken' : 'fehler-inhalt' };
      else zustand = r;
      malen();
    } else if (f.art === 'antrag' || f.art === 'modul') {
      const r = kopfLesen(f.wert, f.art);
      zustand = r.fehler ? { art: 'fehler', grund: 'fehler-inhalt' } : r;
      malen();
    } else { zustand = { art: 'leer' }; malen(); }
  }

  // Die gewählte Datei: gelesen und verglichen auf dem Gerät, nichts geht hinaus.
  async function dateiVergleichen() {
    if (zustand.art !== 'pruefung') return;
    const eingabe = $('pruefung-datei');
    const datei = eingabe && eingabe.files && eingabe.files[0];
    if (!datei) return;
    const erwartet = zustand.sha256;
    let ergebnis;
    try { ergebnis = (await abdruckHex(await datei.arrayBuffer())) === erwartet ? 'passt' : 'passt-nicht'; }
    catch (e) { ergebnis = 'nicht-lesbar'; }
    if (zustand.art === 'pruefung' && zustand.sha256 === erwartet) { zustand = Object.assign({}, zustand, { ergebnis }); malen(); }
  }

  $('sprache-de').addEventListener('click', () => { spr = 'de'; malen(); });
  $('sprache-en').addEventListener('click', () => { spr = 'en'; malen(); });
  $('vorlage-speichern').addEventListener('click', speichern);
  $('pruefung-datei').addEventListener('change', dateiVergleichen);
  malen();
  return lesen();
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  seiteStarten(document, window.location, window.navigator, window.URL);
}
if (typeof module === 'object' && module && module.exports) {
  module.exports = { sprache, fragmentLesen, kopfLesen, abdruckHex, anfrageWertGueltig, anfrageZiel, vorlageLesen, dateiname, seiteStarten, TEXTE, ANFRAGE_ZIELE };
}
