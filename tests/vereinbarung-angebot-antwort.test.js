'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Erst vereinbaren, dann der Auszug (MyTerms v1-Schnitt, Teil D, 16.09.2026)
   ────────────────────────────────────────────────────────────────────────
   Offline: Angebot als Text (Datei/QR), signierte Antwort der Stelle, Prüfung über dieselbe Kette wie eine
   Anfrage (Zertifikat gegen Anker, Signatur gegen Anbieter-Schlüssel, lesbar gegen signiert).
   Rot-Beweise (Produktentscheidung, 16.09.): ohne Annahme und ohne Ja der Person kein Auszug · fremde Prüfsumme wird
   abgewiesen · eine Ablehnung steht im Protokoll · eine ungeprüfte Annahme gibt nicht von selbst frei.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern, webcrypto } = require('./load-kern.js');

const SENTINEL_PRIVATE_JWK = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  key_ops: ['sign'], ext: true,
});
const SENTINEL_PUBLIC_JWK = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: SENTINEL_PRIVATE_JWK.x });
const OPTS = Object.freeze({ ankerJwk: SENTINEL_PUBLIC_JWK, jetzt: '2026-09-16T09:00:00Z' });
const QUELLE = 'https://myterms.info/agreements/';

async function signieren(V, payload, privJwk) {
  return V._signJWS(payload, await V._jwsImportSignKey(privJwk), {});
}
async function stelle(V) {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pubJwk = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  const privJwk = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  const zertifikat = await signieren(V, {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: '2027-01-01T00:00:00Z',
    credentialSubject: { anbieterId: 'praxis/am-markt', anbieterTyp: 'institution/test', anbieterName: 'Praxis am Markt', publicKeyJwk: pubJwk },
  }, SENTINEL_PRIVATE_JWK);
  return { privJwk, zertifikat };
}
async function antwort(V, st, antwortObj) {
  const signedOn = Math.floor(Date.parse('2026-09-16T10:00:00Z') / 1000);
  return { antwort: antwortObj, zertifikat: st && st.zertifikat,
    signature: st ? { version: 1, id: 'praxis/am-markt', signedOn, type: 'JWS/JCS', jws: await signieren(V, antwortObj, st.privJwk) } : undefined };
}
async function depotMitAngebot(V) {
  await V.depotAnlegen('vereinbarung-probe-lang-genug-2026');
  const bed = async (k) => ({ kennung: k, quelle: QUELLE, pruefsumme: await V.uebergabeBedingungPruefsumme(k, QUELLE) });
  const e = V.uebergabeProtokollEintragen({ empfaenger: 'Praxis am Markt', zweck: 'Behandlung', umfang: 'Medikation',
    vereinbarung: { angebot: { bevorzugt: await bed('SD-BASE'), ausweich: await bed('PDC-AI') }, status: 'angeboten' } });
  return e;
}
const ant = (e, entscheidung, angenommen) => ({
  art: 'vivodepot-vereinbarung-antwort', version: 1, agreementId: e.kennung, entscheidung,
  angenommen: angenommen || null, pruefsumme: angenommen ? e.vereinbarung.angebot[angenommen].pruefsumme : null,
});

test('[Angebot] Text-Hin-und-Rückweg: eigenes Präfix, nur Kennungen, Quellen, Prüfsummen — kein Depot-Inhalt', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const angebot = V.vereinbarungAngebotErzeugen(e);
  const text = V.vereinbarungAlsText(angebot);
  assert.ok(text.startsWith(V.VEREINBARUNG_PRAEFIX));
  assert.ok(!/^MT[RD]S:/.test(text), 'kein fremdes MCNP-Präfix');
  assert.deepEqual(V.vereinbarungAusText(text), angebot);
  assert.deepEqual(Object.keys(angebot).sort(), ['agreementId', 'art', 'ausweich', 'bevorzugt', 'created', 'version']);
  assert.equal(JSON.stringify(angebot).includes('Medikation'), false);
  assert.equal(V.vereinbarungAusText('VDVB1:%%%'), null);
});

test('[Sperre·Rot-Beweis] ohne Annahme und ohne Ja der Person kein Auszug', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  assert.equal(V.vereinbarungAusgabeErlaubt(e), false);
  assert.throws(() => V.vereinbarungAusgabeVermerken(e.kennung), { code: 'vereinbarung-keine-freigabe' });
  assert.equal(V.vereinbarungPersonGibtFrei(e.kennung), true);
  assert.equal(V.vereinbarungAusgabeErlaubt(e), true);
  assert.equal(e.vereinbarung.status, 'ohne-vereinbarung');
  V.vereinbarungAusgabeVermerken(e.kennung);
  assert.equal(V.vereinbarungAusgabeErlaubt(e), false, 'eine Freigabe gilt für EINE Ausgabe');
});

test('[Antwort] geprüfte Annahme der Ausweichbedingung gibt frei', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const r = await V.vereinbarungAntwortAnwenden(await antwort(V, await stelle(V), ant(e, 'angenommen', 'ausweich')), OPTS);
  assert.deepEqual(r, { ergebnis: 'angenommen', grund: null, frei: true, kennung: e.kennung });
  assert.equal(e.vereinbarung.angenommen, 'ausweich');
  assert.equal(e.vereinbarung.annahme.anbieterId, 'praxis/am-markt');
  assert.equal(e.vereinbarung.annahme.stelle, 'Praxis am Markt');
  assert.equal(V.vereinbarungAusgabeErlaubt(e), true);
});

test('[Antwort·Rot-Beweis] eine Annahme mit fremder Prüfsumme wird abgewiesen, der Eintrag bleibt offen', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const falsch = Object.assign(ant(e, 'angenommen', 'bevorzugt'), { pruefsumme: e.vereinbarung.angebot.ausweich.pruefsumme });
  const r = await V.vereinbarungAntwortAnwenden(await antwort(V, await stelle(V), falsch), OPTS);
  assert.equal(r.ergebnis, 'abgewiesen'); assert.equal(r.grund, 'fremde-pruefsumme');
  assert.equal(e.vereinbarung.status, 'angeboten');
  assert.equal(V.vereinbarungAusgabeErlaubt(e), false);
});

test('[Antwort·Rot-Beweis] ausgetauschter Klartext neben alter Signatur wird abgewiesen', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const u = await antwort(V, await stelle(V), ant(e, 'abgelehnt'));
  u.antwort = ant(e, 'angenommen', 'bevorzugt');
  const r = await V.vereinbarungAntwortAnwenden(u, OPTS);
  assert.equal(r.ergebnis, 'abgewiesen'); assert.equal(r.grund, 'antwort-abweichung');
});

test('[Antwort·Rot-Beweis] eine Ablehnung steht im Protokoll — auch nach dem Ja der Person', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const r = await V.vereinbarungAntwortAnwenden(await antwort(V, await stelle(V), ant(e, 'abgelehnt')), OPTS);
  assert.equal(r.ergebnis, 'abgelehnt'); assert.equal(r.frei, false);
  assert.equal(e.vereinbarung.status, 'abgelehnt');
  assert.equal(V.vereinbarungAusgabeErlaubt(e), false);
  V.vereinbarungPersonGibtFrei(e.kennung);
  assert.equal(e.vereinbarung.status, 'ohne-vereinbarung');
  assert.deepEqual(e.vereinbarung.ablehnung, { stelle: 'Praxis am Markt', zeitpunkt: '2026-09-16T10:00:00.000Z', geprueft: true });
});

test('[Antwort·Rot-Beweis] eine ungeprüfte Annahme (ohne Zertifikat) gibt nicht von selbst frei — nur mit Ja', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const a = Object.assign(ant(e, 'angenommen', 'bevorzugt'), { stelle: 'Praxis ohne Zertifikat' });
  const r = await V.vereinbarungAntwortAnwenden({ antwort: a }, OPTS);
  assert.deepEqual(r, { ergebnis: 'angenommen', grund: 'ungeprueft', frei: false, kennung: e.kennung });
  assert.equal(V.vereinbarungAusgabeErlaubt(e), false);
  assert.equal(V.vereinbarungPersonGibtFrei(e.kennung), true);
  assert.equal(e.vereinbarung.freigabe, 'person');
  assert.equal(e.vereinbarung.annahme.geprueft, false);
});

test('[Antwort] eine Antwort ohne offenes Angebot wird abgewiesen', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const a = Object.assign(ant(e, 'abgelehnt'), { agreementId: 'gibt-es-nicht' });
  assert.equal((await V.vereinbarungAntwortAnwenden(await antwort(V, await stelle(V), a), OPTS)).grund, 'kein-angebot');
});

test('[Festlegung] aus dem Katalog gesetzt, bereinigt, aufhebbar; gleiche Bedingungen werden abgewiesen', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('festlegung-probe-lang-genug-2026');
  V._bedingungskatalogModuleAusDepotAnmelden({ bedingungskatalogModule: [] });
  const f = await V.bedingungFestlegen('SD-BASE', 'PDC-AI');
  assert.equal(f.bevorzugt.kennung, 'SD-BASE'); assert.equal(f.ausweich.kennung, 'PDC-AI'); assert.equal(f.bevorzugt.katalog, 'vivodepot');
  await assert.rejects(() => V.bedingungFestlegen('SD-BASE', 'SD-BASE'), { code: 'bedingung-gleich' });
  await assert.rejects(() => V.bedingungFestlegen('GIBT-ES-NICHT'), { code: 'bedingung-nicht-im-katalog' });
  assert.equal(await V.bedingungFestlegen(null), null);
});

test('[Sperre·Rot-Beweis] ohne Festlegung läuft jede Weitergabe wie heute — mit Festlegung und ohne Dialog geht nichts hinaus', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('sperre-probe-lang-genug-2026');
  V._bedingungskatalogModuleAusDepotAnmelden({ bedingungskatalogModule: [] });
  let gerufen = 0;
  assert.equal(V.mitVereinbarung('probe', () => { gerufen++; return 'ergebnis'; }), 'ergebnis', 'ohne Festlegung synchron durch');
  assert.equal(await V.vereinbarungFreigabeHolen('probe'), null);
  await V.bedingungFestlegen('SD-BASE');
  // Seit EXPORT-AUSWAHL-VERFAELLT-IM-MODAL (02.11.2026) gibt der wartende Weg ein Versprechen zurück, das erst nach dem Bau auflöst.
  const wartet = V.mitVereinbarung('probe', () => { gerufen++; });
  assert.ok(wartet && typeof wartet.then === 'function', 'mit Festlegung ein Versprechen statt synchronem Durchlauf');
  // nicht abwarten: der Dialog bleibt offen, solange die Person nicht handelt
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(gerufen, 1, 'mit Festlegung kein Durchlauf ohne Freigabe');
  // Mit Festlegung: entweder sofort `false` (kein Dialog verfügbar) oder offen, bis die Person im Dialog handelt —
  // nie `null` (das hieße „frei wie heute").
  const r = await Promise.race([V.vereinbarungFreigabeHolen('probe'), new Promise((res) => setTimeout(() => res('wartet'), 50))]);
  assert.ok(r === false || r === 'wartet', 'mit Festlegung nie frei ohne Freigabe, war: ' + JSON.stringify(r));
});

test('[Antwort·Rot-Beweis C-1] eine überlange Stelle wird abgewiesen und benannt, nicht gekappt — der Eintrag bleibt offen', async () => {
  const { V } = ladeKern();
  const e = await depotMitAngebot(V);
  const lang = 'X'.repeat(V.VEREINBARUNG_GRENZEN.stelle + 1);
  const r = await V.vereinbarungAntwortAnwenden({ antwort: Object.assign(ant(e, 'angenommen', 'bevorzugt'), { stelle: lang }) }, OPTS);
  assert.equal(r.ergebnis, 'abgewiesen'); assert.equal(r.grund, 'stelle-zu-lang');
  assert.equal(e.vereinbarung.status, 'angeboten');
  const genau = 'Y'.repeat(V.VEREINBARUNG_GRENZEN.stelle);
  assert.equal((await V.vereinbarungAntwortAnwenden({ antwort: Object.assign(ant(e, 'abgelehnt'), { stelle: genau }) }, OPTS)).ergebnis, 'abgelehnt', 'an der Grenze angenommen');
  // Auch ein Bestand mit überlanger Stelle besteht die Form nicht; er bleibt stehen und das Protokoll nennt ihn nicht lesbar.
  assert.equal(V.uebergabeAnnahmeNormalisieren({ stelle: lang, zeitpunkt: '2026-09-16T10:00:00Z', pruefsumme: 'a'.repeat(64) }), null);
});

/* ── Ausgang am Eintrag, alle Wege (23.12.2026): Mit der Freigabe steht der Eintrag, bevor etwas hinausging. Brach die Person danach ab,
   sah er aus wie eine geglückte Weitergabe. Jetzt trägt er „Nicht exportiert“, auf den Wegen, die senden, „Dokument nicht gesendet“,
   und verliert es, sobald etwas hinausging oder auf dem Bildschirm steht. Gefahren wird der echte Dialog der Vereinbarung. ── */
const fs = require('node:fs');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');
const { AUSGABEWEGE_EINORDNUNG } = require('../tools/lib/ausgabewege-einordnung.js');
const warte = (ms) => new Promise((r) => setTimeout(r, ms || 0));
async function mitFestlegung({ abbrechen } = {}) {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen('ausgang-am-eintrag-probe-2026');
  V.akteurSelbstErklaeren('Testerin');
  for (const [f, w] of [['givenName', 'Maria'], ['familyName', 'Mustermann'], ['birthDate', '1950-03-14']]) V.sektorFeldSetzen('identity', f, w);
  V._bedingungskatalogModuleAusDepotAnmelden({ bedingungskatalogModule: [] });
  await V.bedingungFestlegen('SD-BASE', 'PDC-AI');
  if (abbrechen) k.window.__TAURI__ = { dialog: { save: async () => null }, fs: {} };   // der Speichern-Dialog geht ohne Ziel zu
  const echt = k.document.getElementById.bind(k.document);
  k.document.getElementById = (id) => (/^up-(empfaenger|zweck|umfang)$/.test(id) ? { value: 'Probe', focus() {}, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } } : echt(id));
  const modale = [];
  V.ui.toast = () => {};
  V.ui.modal = (o) => {
    if (o.titel === V.STRINGS.vereinbarungTitel) { o.drittAktion.handler(() => {}); return () => {}; }
    if (o.primaerLabel === V.STRINGS.vereinbarungOhneJa) { o.onPrimaer(() => {}); return () => {}; }
    modale.push(o); return () => {};
  };
  const zeichen = () => { const e = V.getData().uebergabeProtokoll; return e.length === 1 ? (e[0].bestaetigung || null) : e.length + ' Einträge'; };
  const wird = async (soll) => { for (let n = 0; n < 200 && zeichen() !== soll; n++) await warte(10); return zeichen(); };
  return { k, V, modale, zeichen, wird };
}
test('[Ausgang·Eintrag] mit der Freigabe steht das Zeichen, sichtbar in Liste und Blatt; nur sendende Wege sagen „nicht gesendet“', async () => {
  for (const [weg, soll, wort] of [['fhir-ips', 'nicht-exportiert', 'uebergabeNichtExportiertBadge'], ['eudiw', 'nicht-exportiert', 'uebergabeNichtExportiertBadge'],
    ['shl', 'nicht-gesendet', 'uebergabeNichtGesendetBadge'], ['austausch', 'nicht-gesendet', 'uebergabeNichtGesendetBadge']]) {
    const { V, zeichen } = await mitFestlegung();
    const vb = await V.vereinbarungFreigabeHolen(weg);
    assert.ok(vb && vb.kennung, weg + ': die Freigabe liegt vor');
    assert.equal(zeichen(), soll, weg);
    const e = V.getData().uebergabeProtokoll[0];
    assert.ok(V.STRINGS[wort], wort + ' hat einen Text');
    for (const html of [V.uebergabeProtokollZeileHTML(e), V.uebergabeEintragBlattHTML(e)]) assert.ok(html.includes(V.STRINGS[wort]), weg + ': ' + V.STRINGS[wort]);
    V._nachWeitergabeNachfragen(weg, 'abgebrochen', vb, {});
    assert.equal(zeichen(), soll, weg + ': ein Abbruch lässt es stehen');
    V._nachWeitergabeNachfragen(weg, 'download', vb, {});
    assert.equal(zeichen(), null, weg + ': die geglückte Ausgabe nimmt es weg');
  }
});
test('[Ausgang·Widerruf] „Widerruf an Empfänger“ steht nur, wenn etwas hinausgegangen sein kann', async () => {
  const { V } = await mitFestlegung();
  assert.ok(await V.vereinbarungFreigabeHolen('fhir-ips'));
  const e = V.getData().uebergabeProtokoll[0];
  const knopf = () => V.uebergabeEintragBlattHTML(e).includes('data-uebergabe-zuruecknehmen');
  const stand = (b) => { if (b) e.bestaetigung = b; else delete e.bestaetigung; return knopf(); };
  assert.deepEqual(['nicht-exportiert', 'nicht-gesendet', 'offen', 'abgelehnt', null].map(stand), [false, false, true, true, true]);
  assert.ok(V.uebergabeEintragBlattHTML(e).includes('data-uebergabe-loeschen'), 'Löschen bleibt immer');
  const hinweis = (b) => { if (b) e.bestaetigung = b; else delete e.bestaetigung; return V.uebergabeLoeschenWarnungText(e) === V.STRINGS.uebergabeLoeschenWarnung; };
  assert.deepEqual(['nicht-exportiert', 'nicht-gesendet', 'offen', 'abgelehnt', null].map(hinweis), [false, false, true, true, true], 'der Löschhinweis nennt den Widerruf nur dann');
});
const DATEIWEGE = {
  'erbschein-xml': (V) => V.flowExtractXml(),
  'bereich-pdf': (V) => V.flowBereichPdf('identity', {}),
  'situation-pdf': (V) => V.flowSituationPdf(V.SITUATIONEN[0].id),
};
for (const [weg, start] of Object.entries(DATEIWEGE)) {
  test('[Ausgang·Dateiweg] Abbruch beim Speichern: „Nicht exportiert“ bleibt; gespeichert: kein Zeichen: ' + weg, async () => {
    const ab = await mitFestlegung({ abbrechen: true });
    start(ab.V);
    assert.equal(await ab.wird('nicht-exportiert'), 'nicht-exportiert');
    await warte(300);
    assert.equal(ab.zeichen(), 'nicht-exportiert', 'auch nach dem Ende des Wegs');
    assert.equal(ab.k.gefangen.length, 0, 'Vorbedingung: nichts ging hinaus');
    const gut = await mitFestlegung();
    start(gut.V);
    for (let n = 0; n < 200 && !gut.k.gefangen.length; n++) await warte(10);
    assert.equal(gut.k.gefangen.length, 1, 'Vorbedingung: die Datei ging hinaus');
    assert.equal(await gut.wird(null), null);
  });
}
test('[Ausgang·Weg·eudiw] der QR-Code steht auf dem Bildschirm: kein Zeichen, auch wenn das Fenster offen bleibt', async () => {
  const { V, modale, wird } = await mitFestlegung();
  V.flowHandover('identity');
  modale[0].onPrimaer(() => {});                                   // „Herausgeben“ in der Übersicht
  const fenster = () => modale.find((m) => /eudiw-warnung/.test(m.koerperHTML));
  for (let n = 0; n < 300 && !fenster(); n++) await warte(10);
  assert.match(fenster().koerperHTML, /<img|<svg|data:image/, 'Vorbedingung: der Code steht da');
  assert.equal(await wird(null), null);
});
test('[Ausgang·Weg·Link] solange kein Link entstand, steht „nicht gesendet“', async () => {
  const { V, modale, zeichen } = await mitFestlegung();
  await V.flowLinkSenden(async (o) => V.auszugLinkTeile(new Blob(['{}']), o), 'Probe');
  assert.ok(modale.length, 'Vorbedingung: der Link-Dialog steht');
  assert.equal(zeichen(), 'nicht-gesendet');
});
test('[Ausgang·Auszug] ging die Datei hinaus und scheitert das PDF an der Schrift, steht kein Zeichen', async () => {
  const { V, zeichen } = await mitFestlegung();
  const vb = await V.vereinbarungFreigabeHolen('isik');
  await V._nachAuszugNachfragen('isik', [Promise.resolve('abgebrochen'), Promise.resolve('schrift-luecke')], vb, {});
  assert.equal(zeichen(), 'nicht-exportiert', 'nichts ging hinaus');
  await V._nachAuszugNachfragen('isik', [Promise.resolve('download'), Promise.resolve('schrift-luecke')], vb, {});
  assert.equal(zeichen(), null);
});
/* Klasse: Wer die Vereinbarung holt, meldet auch, dass etwas hinausging. Sonst sagt der Eintrag für immer „Nicht exportiert“. */
const KERN_TEXT = fs.readFileSync(require('./load-kern.js').HTML_PATH, 'utf8');
const ohneKommentar = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const TUER = /\b(?:mitVereinbarung|vereinbarungFreigabeHolen)\s*\(/;
const MELDET = /\b_(?:nachWeitergabeNachfragen|nachAuszugNachfragen|weitergabeHinausWenn)\s*\(|\baustauschSendenMitHinweis\s*\(/;
// Diese zwei geben `vb` an ihren Aufrufer zurück; der meldet (geprüft unten).
const MELDET_DER_AUFRUFER = { empfaengerDateiHerausgeben: 'flowEmpfaengerkreisDatei', empfaengerPdfHerausgeben: '_kreisPdfKnopfVerdrahten', empfaengerQrHerausgeben: 'flowEmpfaengerkreisQr' };
const RUEMPFE = new Map([...KERN_TEXT.matchAll(/\n(?:async\s+)?function\s+([\w$]+)\s*\(/g)].map((m) => [m[1], m.index + 1]));
const roh = (n) => (RUEMPFE.has(n) ? KERN_TEXT.slice(RUEMPFE.get(n), KERN_TEXT.indexOf('\n}\n', RUEMPFE.get(n))) : '');
const rumpf = (n) => ohneKommentar(roh(n));
test('[Ausgang·Klasse] jeder Weg mit Vereinbarung meldet, wenn etwas hinausging', () => {
  const namen = [...RUEMPFE.keys()].filter((n) => !['mitVereinbarung', 'vereinbarungFreigabeHolen'].includes(n) && TUER.test(roh(n)) && TUER.test(rumpf(n)));
  assert.ok(namen.length >= 15, 'Vorbedingung: die Wege sind gefunden (' + namen.length + ')');
  assert.ok(namen.includes('flowExtractXml') && AUSGABEWEGE_EINORDNUNG.flowExtractXml.klasse === 'weitergabe');
  assert.deepEqual(namen.filter((n) => !MELDET.test(rumpf(MELDET_DER_AUFRUFER[n] || n))), []);
  assert.equal(MELDET.test(rumpf('flowExtractXml').replace('_nachWeitergabeNachfragen(', 'x(')), false, 'Rot-Beweis: ohne die Meldung fällt der Weg auf');
  // Die Fenster, in denen der Inhalt schon steht oder der Link entsteht, melden sofort, nicht erst beim Schließen.
  for (const [n, muster] of [['flowEmpfaengerkreisQr', /_weitergabeHinausWenn\(ergebnis\.vb, 'gezeigt'\)/], ['flowPlanAusFormatModulAusgeben', /_weitergabeHinausWenn\(vb, 'gezeigt'\)/],
    ['flowLinkSenden', /linkGebaut: \(uri, info\) => \{ _weitergabeHinausWenn\(vb, 'gesendet'\)/], ['flowDocumentLink', /linkGebaut: \(uri, info\) => \{ _weitergabeHinausWenn\(vb, 'gesendet'\)/],
    ['flowAnlassExport', /const einmal = \(p\) => \{ _weitergabeHinausWenn\(vb, p\)/], ['_anfrageAntwortSchreiben', /gezeigt: \(\) => \{ _weitergabeHinausWenn\(vb, 'gezeigt'\)/]]) assert.match(rumpf(n), muster, n);
});
