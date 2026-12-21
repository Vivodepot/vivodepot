'use strict';
/* ═════════════════════════════════════════════════════════════════
   Die Abholseite (share/empfangen.js) holt ALLE Einträge eines Manifests — ein SMART Health Link mit zwei Dateien
   (18.12.2026, Krypto-RbB SHL zweiter Manifest-Eintrag)
   ─────────────────────────────────────────────────────────────────
   Führt den Teil der Seite aus, der holt und entschlüsselt (von b64uZuBytes bis vor ergebnisZeigen), in einem eigenen
   Kontext mit einem nachgebauten fetch und echtem WebCrypto. Geprüft wird:
     [Zwei]     zwei Einträge (eingebettet und über location) kommen beide an; der zweite ist eine PDF als FHIR-Binary
     [S2]       Bedingung Krypto: der Schlüssel aus dem Link steht in keiner Anfrage (Adresse, Körper, Kopfzeilen)
     [S4]       Bedingung Krypto: die Art zählt nur aus dem entschlüsselten Inhalt; ein unverschlüsselter Eintrag bleibt
                als nicht lesbar stehen; ein ausgefallener Eintrag ist sichtbar und verwirft den anderen nicht
     [Rot]      eine Seite, die nur den ersten Eintrag holt, fällt bei [Zwei]
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const JS = fs.readFileSync(path.join(__dirname, '..', 'share', 'empfangen.js'), 'utf8');
const MANIFEST_URL = 'https://share.example.org/manifest.php?m=' + 'a'.repeat(64);
const ORT_URL = 'https://share.example.org/holen.php?l=' + 'b'.repeat(64);

const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
async function jweVon(klartext, schluessel) {
  const kopf = b64u(Buffer.from(JSON.stringify({ alg: 'dir', enc: 'A256GCM', cty: 'application/fhir+json' })));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const k = await webcrypto.subtle.importKey('raw', schluessel, 'AES-GCM', false, ['encrypt']);
  const aus = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(kopf), tagLength: 128 },
    k, new TextEncoder().encode(klartext)));
  return [kopf, '', b64u(iv), b64u(aus.slice(0, -16)), b64u(aus.slice(-16))].join('.');
}

const FHIR = JSON.stringify({ resourceType: 'Bundle', type: 'document', entry: [] });
const PDF_BYTES = Buffer.from('%PDF-1.7\n% erfundene Probe\n%%EOF\n');
const PDF_BINARY = JSON.stringify({ resourceType: 'Binary', contentType: 'application/pdf', data: PDF_BYTES.toString('base64') });

/* Der Teil der Seite, der holt und entschlüsselt, mit nachgebautem fetch. `antworten(url, opt)` liefert { status, json?, text? }. */
function seite(antworten, { js = JS } = {}) {
  const a = js.indexOf('/* ── base64url → Bytes.');
  const b = js.indexOf('function ergebnisZeigen');
  assert.ok(a > 0 && b > a, 'Hol- und Entschlüsselungsteil in empfangen.js');
  const anfragen = [];
  const k = {
    URL, TextDecoder, TextEncoder, Uint8Array, atob, console: { error() {} }, crypto: webcrypto,
    fetch: async (url, opt = {}) => {
      anfragen.push({ url: String(url), opt: JSON.stringify(opt) });
      const r = antworten(String(url), opt);
      return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.json, text: async () => r.text };
    },
  };
  vm.runInNewContext("const EMPFAENGER_VORGABE = 'Probe'; let manifest = null;\n" + js.slice(a, b)
    + '\nthis.abrufen = abrufenUndEntschluesseln; this.binaerDatei = binaerDatei; this.artErkennen = artErkennen;', k);
  return { k, anfragen };
}

async function fall({ zweiterPerOrt = false, manifestTyp, zweiterRoh, ortStatus = 200 } = {}) {
  const schluessel = webcrypto.getRandomValues(new Uint8Array(32));
  const jwe1 = await jweVon(FHIR, schluessel);
  const jwe2 = zweiterRoh != null ? zweiterRoh : await jweVon(PDF_BINARY, schluessel);
  const eintrag2 = zweiterPerOrt ? { contentType: 'application/fhir+json', location: ORT_URL } : { contentType: manifestTyp || 'application/fhir+json', embedded: jwe2 };
  const { k, anfragen } = seite((url) => {
    if (url === MANIFEST_URL) return { status: 200, json: { status: 'finalized', files: [{ contentType: 'application/fhir+json', embedded: jwe1 }, eintrag2] } };
    if (url === ORT_URL) return { status: ortStatus, text: jwe2 };
    return { status: 404 };
  });
  return { k, anfragen, key: b64u(schluessel), p: { url: MANIFEST_URL, key: b64u(schluessel), flag: '' } };
}

test('[SHL·zwei·Zwei] beide Einträge kommen an, der zweite ist eine PDF als FHIR-Binary', async () => {
  for (const zweiterPerOrt of [false, true]) {
    const { k, p, anfragen } = await fall({ zweiterPerOrt });
    const e = await k.abrufen(p);
    assert.equal(e.length, 2, 'zwei Einträge' + (zweiterPerOrt ? ' (zweiter über location)' : ''));
    assert.equal(new TextDecoder().decode(e[0].klartext), FHIR);
    const b = k.binaerDatei(e[1].klartext);
    assert.ok(b, 'der zweite ist ein Binary');
    assert.equal(b.typ, 'application/pdf');
    assert.equal(b.endung, 'pdf');
    assert.deepEqual(Buffer.from(b.inhalt), PDF_BYTES, 'die PDF kommt byte-gleich an');
    assert.equal(anfragen.some((x) => x.url === ORT_URL), zweiterPerOrt, 'location wird genau dann geholt, wenn der Eintrag sie nennt');
  }
});

test('[SHL·zwei·Rot-Beweis] eine Seite, die nur den ersten Eintrag holt, verliert die PDF', async () => {
  const nurErster = JS.replace('for (const datei of dateien) {', 'for (const datei of dateien.slice(0, 1)) {');
  assert.notEqual(nurErster, JS, 'Vorbedingung: die Schleife über die Einträge ist gefunden');
  const schluessel = webcrypto.getRandomValues(new Uint8Array(32));
  const jwe1 = await jweVon(FHIR, schluessel);
  const jwe2 = await jweVon(PDF_BINARY, schluessel);
  const { k } = seite(() => ({ status: 200, json: { files: [{ embedded: jwe1 }, { embedded: jwe2 }] } }), { js: nurErster });
  const e = await k.abrufen({ url: MANIFEST_URL, key: b64u(schluessel), flag: '' });
  assert.equal(e.length, 1, 'ohne die Schleife über alle Einträge fällt [Zwei]');
});

test('[SHL·zwei·S2] der Schlüssel steht in keiner Anfrage: weder in der Adresse noch im Körper noch in den Kopfzeilen', async () => {
  const { k, p, anfragen, key } = await fall({ zweiterPerOrt: true });
  await k.abrufen(p);
  assert.equal(anfragen.length, 2, 'Manifest und location');
  for (const a of anfragen) {
    assert.ok(!a.url.includes(key), 'Schlüssel in der Adresse: ' + a.url);
    assert.ok(!a.opt.includes(key), 'Schlüssel in Körper oder Kopfzeilen');
  }
});

test('[SHL·zwei·S4] die Art zählt nur aus dem entschlüsselten Inhalt, nie aus dem Manifest', async () => {
  // Das Manifest behauptet application/pdf; entschlüsselt ist es ein FHIR-Bundle — es bleibt ein Bundle.
  const schluessel = webcrypto.getRandomValues(new Uint8Array(32));
  const jwe = await jweVon(FHIR, schluessel);
  const { k } = seite(() => ({ status: 200, json: { files: [{ contentType: 'application/pdf', embedded: jwe }] } }));
  const e = await k.abrufen({ url: MANIFEST_URL, key: b64u(schluessel), flag: '' });
  assert.equal(k.binaerDatei(e[0].klartext), null, 'kein Binary, also keine PDF');
  assert.equal(k.artErkennen(e[0].klartext), 'Bundle');
});

test('[SHL·zwei·S4] ein unverschlüsselter Eintrag (rohe PDF im Manifest) bleibt als nicht lesbar stehen, der andere kommt an', async () => {
  const { k, p } = await fall({ manifestTyp: 'application/pdf', zweiterRoh: PDF_BYTES.toString('base64') });
  const e = await k.abrufen(p);
  assert.equal(e.length, 2);
  assert.ok(e[0].klartext, 'der verschlüsselte Eintrag kommt an');
  assert.deepEqual({ ...e[1] }, { fehler: 'entschluesseln' }, 'der rohe Eintrag wird nie als Datei angeboten');
});

test('[SHL·zwei·S4] ein ausgefallener Eintrag ist sichtbar und verwirft den anderen nicht; fällt alles aus, scheitert der Abruf', async () => {
  const { k, p } = await fall({ zweiterPerOrt: true, ortStatus: 404 });
  const e = await k.abrufen(p);
  assert.equal(e.length, 2);
  assert.ok(e[0].klartext);
  assert.deepEqual({ ...e[1] }, { fehler: 'verbraucht' });

  const leer = seite((url) => (url === ORT_URL ? { status: 404 } : { status: 200, json: { files: [{ location: ORT_URL }] } }));
  await assert.rejects(leer.k.abrufen({ url: MANIFEST_URL, key: b64u(new Uint8Array(32)), flag: '' }), /verbraucht/);
  const ohne = seite(() => ({ status: 200, json: { files: [] } }));
  await assert.rejects(ohne.k.abrufen({ url: MANIFEST_URL, key: b64u(new Uint8Array(32)), flag: '' }), /manifestform/);
});

test('[SHL·zwei·Seite] mehrere Dateien: je Datei eine Zeile und ein eigener Knopf; der Auftrag nimmt genau eine Datei', () => {
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'share', 'empfangen.html'), 'utf8'), /id="abgeholt-dateien"/);
  assert.match(JS, /k\.addEventListener\('click', \(\) => klartextSpeichern\(e\.klartext\)\)/);
  assert.match(JS, /liste\.length === 1 && liste\[0\]\.jwe \? antwortJwe\(liste\[0\]\.jwe\) : null/);
});
