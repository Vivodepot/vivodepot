'use strict';
/* Der Rundweg über jede PDF-Ausgabe (30.11.2026, U2-ADR-476, Einbettung im Standard):
   Der Aufklapper der Einbetten-Frage sagt „Sie können die Datei später wieder einlesen“. Belegt wird das je Erzeuger, nicht für einen:
   jeder PDF-Erzeuger des Kerns (Liste aus tests/pdf-einbetten-frage.test.js) gibt mit „Ja“ ein PDF aus; ein frisches Depot liest dieses
   PDF über den Einleseweg aus PDF („Automatisch erkennen“, _pdfEingangAufloesen an der einen Einlesestelle) und übernimmt es; danach
   steht ein Wert aus der Quelle im Depot.
   Verlangt wird jeder Erzeuger, ohne Ausnahme im Test (30.11.2026): Kommt ein Erzeuger dazu, steht er hier, bevor die Probe grün ist.
   ROT-BEWEIS: dasselbe PDF mit „Nein“ (ohne Einbettung) kommt nicht durch; die Probe sähe also ein PDF, das nichts zurückbringt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { planProbeModul, dataMatrixLaden } = require('./helfer/plan-probe-modul.js');

const PW = 'pdf-rundweg-pw-2026';
// Werte, die es nur in der Quelle gibt; das lesende Depot trägt keinen davon.
const VORNAME = 'Rundwegilse';
const NACHNAME = 'Rundwegmann';
const ALLERGIE = 'Rundweg-Allergie-3K';
const EMPFAENGER = 'Dr. Rundwegarzt';
const MITTEL = 'Rundwegmittel 100 mg';
// Die Patientenverfügung bettet nur ihre eigenen Felder ein (PV_BMJ.steps, Befund PV-PDF-EINBETTUNG-GANZER-SEKTOR); Sub-Depot 30.11.2026.
const PV_WERT = 'Rundweg-Situation-9P';
// Das Situationsblatt „arzt“ bettet die gezeigten Felder der Situation ein; die Quelle trägt darum eine Begleitung (ungeschützt, ohne Freigabe gezeigt).
const ARZT_BEGLEITUNG = 'Rundweg-Begleitung-7Q';

async function quelle(opts) {
  const k = ladeMitAusgabe(opts);
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren(VORNAME);
  V.sektorFeldSetzen('identity', 'givenName', VORNAME);
  V.sektorFeldSetzen('identity', 'familyName', NACHNAME);
  V.sektorFeldSetzen('identity', 'birthDate', '1958-03-14');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: ALLERGIE, code: '' }]);
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: MITTEL, code: '' }]);
  V.sektorFeldSetzen('advanceCare', 'ownAdditionalSituation', PV_WERT);   // ein Feld aus PV_BMJ.steps
  V.situationFeldSetzen('arzt', 'arzt_begleitung', ARZT_BEGLEITUNG);   // ungeschützt: das Blatt zeigt es ohne Freigabe
  return k;
}
function antwortLage(V) {
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Meldebehörde Beispielstadt', zweck: 'Anmeldung einer Wohnung',
    grundlage: '§ 17 BMG', vorgang: 'WA-RUNDWEG-1', gestelltAm: '2026-11-30', gueltigBis: '2099-12-31',
    felder: [{ kennung: 'identity.givenName', zweck: 'Name', pflicht: true }, { kennung: 'identity.familyName', zweck: 'Name', pflicht: true }],
    antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' } };
  return { eintrag: { von: anfrage.von, anfrage }, ds: V.anfrageAntwortDatensatz(anfrage, { sensibel: true }) };
}

/* Je Erzeuger (Schlüssel wie ERZEUGER in tests/pdf-einbetten-frage.test.js): wie er mit der Antwort `zweck` aufgerufen wird. */
const WEGE = Object.freeze({
  flowNotfallkartePdf: (V, zweck) => V.flowNotfallkartePdf({ trotzdem: true, zweck }),
  uebergabeWiderrufPdfErzeugen: (V, zweck) => V.uebergabeWiderrufPdfErzeugen(
    V.uebergabeProtokollEintragen({ empfaenger: EMPFAENGER, zweck: 'Behandlung', umfang: 'Kopie Patientenverfügung' }), undefined, undefined, { zweck }),
  gespraechsblattPdfAusgeben: (V, zweck) => {
    const apo = V.institutionHinzufuegen({ name: 'Rundweg-Apotheke', art: 'apotheke' });
    const m = V.gespraechsblattModell({ ref: apo }, null, { sensibel: true });
    return V.gespraechsblattPdfAusgeben(m, 'Rundweg_Gespraechsblatt', V.gespraechsblattQuestionnaire(m), { zweck });
  },
  _dokumentPdfMitPruefung: (V, zweck) => V.flowDokumentDateiSichern('patientenverfuegung', undefined, zweck),
  flowSituationPdf: (V, zweck) => V.flowSituationPdf('arzt', { zweck }),
  anlassPdfAusgeben: (V, zweck) => V.flowAnlassExport('geburt', { zweck }),
  ipsPdfBlob: (V, zweck) => V.ipsPdfAusgeben(   // Erzeuger ipsPdfBlob (18.12.2026), ausgegeben über ipsPdfAusgeben
    V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' }), 'Rundweg_IPS', { zweck }),
  flowVollDepotPdf: (V, zweck) => V.flowVollDepotPdf({ zweck, sensibel: true }),
  flowBereichPdf: (V, zweck) => V.flowBereichPdf('identity', { zweck }),
  antwortPdfAusgeben: (V, zweck) => { const a = antwortLage(V); return V.antwortPdfAusgeben(a.eintrag, a.ds, JSON.stringify(a.ds), 'Rundweg_Antwort', undefined, { zweck }); },
  antwortKopiePdfAusgeben: (V, zweck) => { const a = antwortLage(V); return V.antwortKopiePdfAusgeben(a.eintrag, a.ds, undefined, { zweck }); },
  // vCard der Menschen als PDF: die .vcf hängt byte-gleich daran; der Mensch trägt einen Quellwert als Namen.
  _formatPdfAusgeben: async (V, zweck) => {
    const d = V.getData();
    d.menschen = (d.menschen || []).concat([{ id: 'p-rundweg', name: EMPFAENGER, tel: '030 999999' }]);
    const def = V.EXPORT_FORMAT_BY_ID['vcard-menschen'];
    const aus = await V.formatAusgabeErzeugen(def, def.baue({}));
    return def.pdf({ zweck }, aus, V.exportDateiname(def, aus.endung));
  },
  // Das PDF des Antragsinhalts (Anlage der Datei im Standard): die Zeilen tragen Quellwerte; das PDF geht über den Download-Weg hinaus.
  _formatInhaltPdfBytes: async (V, zweck) => {
    const r = await V._formatInhaltPdfBytes({ titel: 'Rundweg-Antrag', zeilen: [{ name: 'Vorname', art: 'depot', quelle: 'identity.givenName', wert: VORNAME },
      { name: 'Familienname', art: 'depot', quelle: 'identity.familyName', wert: NACHNAME }] }, zweck);
    return V.dateiAusgeben(new Blob([V.base64ToBytes(r.b64)], { type: 'application/pdf' }), r.dateiname, 'application/pdf');
  },
  // Plan aus einem Format-Modul (18.12.2026): je Seite das XML des Codes, dazu der Datensatz des Bereichs, der zurückkommt. Das Modul ist
  // erfunden (tests/helfer/plan-probe-modul.js); die Grenze des Namens hier weit genug für den Quellwert.
  planAusgabePdf: async (V, zweck) => {
    dataMatrixLaden();
    const m = planProbeModul((x) => { x.ausgabewerte.grenzen.a = 60; });
    const r = await V.planAusgabePdf(V.formatModulPruefen(m).kanal, { zweck, sensibel: true });
    if (r.ok) await V.dateiAusgeben(r.blob, r.name, 'application/pdf');
  },
  // L9 (18.12.2026): der Zuschnitt eines Empfängerkreises als PDF; der Kreis trägt Identität und Gesundheit.
  empfaengerPdfHerausgeben: async (V, zweck) => {
    await V.empfaengerkreisSetzen({ name: 'Rundweg-Kreis', bausteine: ['notfall'] });
    return V.empfaengerPdfHerausgeben(V.empfaengerkreiseListe()[0], { zweck });
  },
});
const QUELLWERTE = [VORNAME, NACHNAME, ALLERGIE, EMPFAENGER, MITTEL, PV_WERT, ARZT_BEGLEITUNG];


async function pdfVon(name, zweck) {
  const k = await quelle();
  await WEGE[name](k.V, zweck);
  const ende = Date.now() + 8000;
  let i = -1;
  while (Date.now() < ende) {
    i = k.gefangen.findIndex((g) => /\.pdf$/i.test(g.name));
    if (i >= 0) break;
    await warteAufDateien(k, k.gefangen.length + 1, 100);
  }
  assert.ok(i >= 0, name + ': kein PDF ausgegeben');
  return new Uint8Array(await k.bytes(i));
}
function datei(name, u8) {
  return { name, type: 'application/pdf', size: u8.length, arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length) };
}
/* Das PDF in ein frisches Depot über „Automatisch erkennen“; → null, wenn ein Quellwert danach im Depot steht, sonst der Grund. */
async function rundweg(name, zweck) {
  const pdf = await pdfVon(name, zweck || 'aufbewahren');
  const k = ladeMitAusgabe();
  const { V, document } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Leserin');
  V.betreteApp();
  const ohneMappe = () => { const d = Object.assign({}, V.getData()); delete d.mappe; return JSON.stringify(d); };
  assert.ok(!QUELLWERTE.some((w) => ohneMappe().includes(w)), 'Vorbedingung: das lesende Depot trägt keinen Quellwert');
  V.flowImportAuto();
  document.getElementById('i-datei-auto').files = [datei('rundweg.pdf', pdf)];
  await document.getElementById('m-ok').onclick();
  const vorschau = document.getElementById('modal-inhalt').innerHTML;
  if (vorschau.includes(V.escapeHTML(V.STRINGS.importPdfAblegenKnopf))) return 'der Einleseweg erkennt keine eingebettete Datei';
  const ok = document.getElementById('m-ok');
  if (ok && typeof ok.onclick === 'function') await ok.onclick();
  // Ein autoritatives Dokument (etwa das IPS) geht als Original in die Mappe, die PDF daneben: gezählt wird dann das Original.
  const originale = (V.getData().mappe || []).filter((e) => e && e.mime !== 'application/pdf').map((e) => {
    const t = String(e.inhalt || '');
    return t.startsWith('data:') && t.includes(';base64,') ? Buffer.from(t.split(',')[1], 'base64').toString('utf8') : t;
  }).join('\n');
  return QUELLWERTE.some((w) => ohneMappe().includes(w) || originale.includes(w)) ? null : 'erkannt, aber kein Quellwert kommt im Depot an';
}

const ERGEBNIS = new Map();
async function ergebnis(name) {
  if (!ERGEBNIS.has(name)) ERGEBNIS.set(name, await rundweg(name));
  return ERGEBNIS.get(name);
}

test('[PDF·Rundweg] die Liste der Wege ist die Liste der Erzeuger', () => {
  const frage = require('node:fs').readFileSync(require('node:path').join(__dirname, 'pdf-einbetten-frage.test.js'), 'utf8');
  const block = frage.slice(frage.indexOf('const ERZEUGER = Object.freeze({'), frage.indexOf('});', frage.indexOf('const ERZEUGER = Object.freeze({')));
  const namen = [...block.matchAll(/^\s+([A-Za-z_$][\w$]*): '/gm)].map((m) => m[1]).sort();
  assert.equal(namen.length, 15);   // 13 → 14: Antragsinhalt (K9) und Plan aus dem Format-Modul; 14 → 15: Empfänger-PDF (L9)
  assert.deepEqual(Object.keys(WEGE).sort(), namen);
});

for (const name of Object.keys(WEGE)) {
  test('[PDF·Rundweg·' + name + '] mit „Ja“ ausgegeben, über den Einleseweg aus PDF gelesen: die Werte kommen an', async () => {
    assert.equal(await ergebnis(name), null, name + ': ' + await ergebnis(name));
  });
}

/* Das Blatt „arzt“ in drei Fällen (30.11.2026). Fall 1, ein ungeschützter blatt-eigener Wert (arzt_begleitung), steht oben unter
   flowSituationPdf. Fall 2: Medikation und Diagnose, die Zweckfelder des Arzttermins, gehen nach der Regel der Herausgabe mit
   (Entscheidung 17.11.2026) und kommen wieder herein; die geschützte Frage an die Ärztin (arzt_fragen) ist kein Zweckfeld und bleibt
   draußen. Fall 3: hat die Person Medikation und Diagnose selbst geschützt, zeigt das Blatt nur Geschütztes, das PDF trägt eine leere
   Datei statt keiner, und das Einlesen meldet den Satz importOhneAngaben. */
const ARZT_FRAGE = 'Rundweg-Arztfrage-7Q';
async function arztBlattPdf(personSchuetzt) {
  const q = ladeMitAusgabe();
  await q.V.depotAnlegen(PW);
  q.V.akteurSelbstErklaeren(VORNAME);
  q.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: GESCHUETZT[0], code: '' }]);
  q.V.sektorFeldSetzen('health', 'chronicConditionsDiagnoses', [{ text: GESCHUETZT[1], code: '' }]);
  q.V.situationFeldSetzen('arzt', 'arzt_fragen', ARZT_FRAGE);
  if (personSchuetzt) for (const f of ['medicationOngoing', 'chronicConditionsDiagnoses']) q.V.sensibelFeldSetzen('health', f, true);
  await q.V.flowSituationPdf('arzt', { zweck: 'aufbewahren' });
  const ende = Date.now() + 8000;
  let i = -1;
  while (Date.now() < ende && (i = q.gefangen.findIndex((g) => /\.pdf$/i.test(g.name))) < 0) await warteAufDateien(q, q.gefangen.length + 1, 100);
  assert.ok(i >= 0, 'das Blatt gibt ein PDF aus');
  return new Uint8Array(await q.bytes(i));
}
/* Das PDF über „Automatisch erkennen“ in ein frisches Depot; → { meldungen, daten } (daten ohne Mappe, als Text). */
async function einlesen(pdf) {
  const k = ladeMitAusgabe();
  const { V, document } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Leserin');
  V.betreteApp();
  const meldungen = [];
  const toast = V.ui.toast;
  V.ui.toast = function (t) { meldungen.push(String(t)); return toast.apply(this, arguments); };
  V.flowImportAuto();
  document.getElementById('i-datei-auto').files = [datei('arzt.pdf', pdf)];
  await document.getElementById('m-ok').onclick();
  const ok = document.getElementById('m-ok');
  if (!meldungen.length && ok && typeof ok.onclick === 'function') await ok.onclick();
  const d = Object.assign({}, V.getData()); delete d.mappe;
  return { meldungen, daten: JSON.stringify(d), V };
}
const GESCHUETZT = ['Rundweg-Geschuetzt-Mittel-4M', 'Rundweg-Geschuetzt-Diagnose-5D'];
test('[PDF·Rundweg·arzt·Fall 2] Zweckfelder: Medikation und Diagnose kommen über den Einleseweg wieder herein, die geschützte Frage nicht', async () => {
  const { daten } = await einlesen(await arztBlattPdf(false));
  // Welche Felder Zweckfelder sind, sagt das Blatt selbst (in jeder Fassung); die Medikation ist es immer.
  const zweck = ladeMitAusgabe({ zusatzBindungen: ['anlassZweckFelder'] }).V.__zusatz.anlassZweckFelder('arzt');
  assert.ok(zweck.includes('health/medicationOngoing'), 'Vorbedingung: die Medikation ist Zweckfeld des Arzttermins');
  for (const [feld, wert] of [['health/medicationOngoing', GESCHUETZT[0]], ['health/chronicConditionsDiagnoses', GESCHUETZT[1]]]) {
    assert.equal(daten.includes(wert), zweck.includes(feld), feld + (zweck.includes(feld) ? ' geht mit und kommt herein' : ' ist kein Zweckfeld und bleibt draußen'));
  }
  assert.ok(!daten.includes(ARZT_FRAGE), 'die geschützte Frage, kein Zweckfeld, bleibt draußen');
});
test('[PDF·Rundweg·arzt·Fall 3] von der Person geschützt: die leere Datei hängt am PDF, das Einlesen meldet importOhneAngaben', async () => {
  const pdf = await arztBlattPdf(true);
  assert.match(Buffer.from(pdf).toString('latin1'), /\/EmbeddedFile/, 'das PDF trägt eine Datei, auch wenn sie leer ist');
  const { meldungen, daten, V } = await einlesen(pdf);
  const satz = V.STRINGS.importOhneAngaben.split('{quelle}')[0];
  assert.ok(meldungen.some((m) => m.startsWith(satz)), 'das Einlesen meldet importOhneAngaben: ' + meldungen.join(' | '));
  assert.ok(![ARZT_FRAGE, ...GESCHUETZT].some((w) => daten.includes(w)), 'kein geschützter Wert kommt an');
});

/* Der dritte Weg am Blatt (Maschine, PDF, QR; Regel 14.11.2026): der QR auf den Seiten trägt die eingebettete Datei byte-genau. Der
   Rundweg über den QR: die Module des QR werden aus den Rechtecken des PDF gelesen und mit dem QR der eingebetteten Datei verglichen;
   gleich, so liefert ein Scan genau diese Datei. Ihr Text geht als Datei über „Automatisch erkennen“ in ein frisches Depot, und der
   gezeigte Wert kommt an. Rot-Beweis: ein QR aus einem anderen Text hat andere Module. */
function qrModuleAusPdf(bytes) {
  const t = Buffer.from(bytes).toString('latin1');
  const r = [...t.matchAll(/(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) re\s*\n?f/g)].map((m) => m.slice(1, 5).map(Number));
  const breiten = new Map();
  for (const z of r) { const w = z[2].toFixed(3); breiten.set(w, (breiten.get(w) || 0) + 1); }
  const [w, anzahl] = [...breiten.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  if (!w || anzahl < 50) return null;
  const k = Number(w);
  const zellen = r.filter((z) => z[2].toFixed(3) === w);
  const x0 = Math.min(...zellen.map((z) => z[0])), yOben = Math.max(...zellen.map((z) => z[1]));
  return [...new Set(zellen.map((z) => Math.round((yOben - z[1]) / k) + ':' + Math.round((z[0] - x0) / k)))].sort();
}
function qrModuleVon(V, text) {
  const bild = V.__zusatz._antwortQrBild(V.__zusatz._pdfUtf8AlsBinaerstring(text));
  assert.ok(bild, 'der Text passt in einen QR');
  const soll = [];
  bild.module.forEach((zeile, r) => zeile.forEach((d, c) => { if (d) soll.push(r + ':' + c); }));
  return soll.sort();
}
/* Alle eingebetteten Dateien des PDF als Text (das Gesprächsblatt trägt neben dem Fragebogen die Vereinbarung). */
function alleAnhaenge(bytes) {
  const t = Buffer.from(bytes).toString('latin1');
  const aus = [];
  for (let i = t.indexOf('/Type /EmbeddedFile'); i >= 0; i = t.indexOf('/Type /EmbeddedFile', i + 1)) {
    const laenge = parseInt(/\/Length\s+(\d+)/.exec(t.slice(i, i + 300))[1], 10);
    let s = t.indexOf('stream', i) + 'stream'.length;
    if (t[s] === '\r') s++;
    if (t[s] === '\n') s++;
    aus.push(Buffer.from(bytes).slice(s, s + laenge).toString('utf8'));
  }
  return aus;
}
async function blattMitAntwort(name, zweck) {
  const q = ladeMitAusgabe({ zusatzBindungen: ['_antwortQrBild', '_pdfUtf8AlsBinaerstring'], pdfZweck: zweck });
  if (name === 'flowSituationPdf') {
    await q.V.depotAnlegen(PW);
    q.V.akteurSelbstErklaeren(VORNAME);
    q.V.situationFeldSetzen('arzt', 'arzt_begleitung', ARZT_BEGLEITUNG);
    await q.V.flowSituationPdf('arzt', { zweck });
  } else {
    const k = await quelle({ zusatzBindungen: ['_antwortQrBild', '_pdfUtf8AlsBinaerstring'], pdfZweck: zweck });
    Object.assign(q, { V: k.V, gefangen: k.gefangen, bytes: k.bytes });
    await WEGE[name](q.V, zweck);
  }
  const ende = Date.now() + 8000;
  let i = -1;
  while (Date.now() < ende && (i = q.gefangen.findIndex((g) => /\.pdf$/i.test(g.name))) < 0) await warteAufDateien(q, q.gefangen.length + 1, 100);
  assert.ok(i >= 0, name + ': das Blatt gibt ein PDF aus');
  return { V: q.V, pdf: new Uint8Array(await q.bytes(i)) };
}
for (const name of ['flowSituationPdf', 'gespraechsblattPdfAusgeben']) {
  test('[PDF·Rundweg·QR·' + name + '] der QR trägt eine eingebettete Datei byte-genau; über sie eingelesen, kommt ein Quellwert an', async () => {
    const { V: Vq, pdf } = await blattMitAntwort(name, 'aufbewahren');
    const gezeichnet = qrModuleAusPdf(pdf);
    assert.ok(gezeichnet, 'das Blatt trägt einen QR');
    assert.equal(typeof (Vq.__zusatz && Vq.__zusatz._antwortQrBild), 'function', 'Vorbedingung: die QR-Bindung ist geladen');
    const anhang = alleAnhaenge(pdf).find((t) => { const b = Vq.__zusatz._antwortQrBild(Vq.__zusatz._pdfUtf8AlsBinaerstring(t)); return !!b && JSON.stringify(qrModuleVon(Vq, t)) === JSON.stringify(gezeichnet); });
    assert.ok(anhang, 'der QR trägt genau eine der eingebetteten Dateien');
    assert.notDeepEqual(gezeichnet, qrModuleVon(Vq, anhang + ' '), 'Rot-Beweis: ein anderer Text, andere Module');
    const gescannt = new TextEncoder().encode(anhang);   // was ein Scan des QR liefert
    const k = ladeMitAusgabe();
    const { V, document } = k;
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Leserin');
    V.betreteApp();
    V.flowImportAuto();
    document.getElementById('i-datei-auto').files = [{ name: 'qr.json', type: 'application/json', size: gescannt.length,
      arrayBuffer: async () => gescannt.buffer.slice(gescannt.byteOffset, gescannt.byteOffset + gescannt.length) }];
    await document.getElementById('m-ok').onclick();
    const ok = document.getElementById('m-ok');
    if (ok && typeof ok.onclick === 'function') await ok.onclick();
    const d = Object.assign({}, V.getData());
    const mappe = (d.mappe || []).map((e) => String(e.inhalt || '')).map((t) => (t.startsWith('data:') && t.includes(';base64,') ? Buffer.from(t.split(',')[1], 'base64').toString('utf8') : t)).join('\n');
    delete d.mappe;
    assert.ok([...QUELLWERTE, ARZT_BEGLEITUNG].some((w) => JSON.stringify(d).includes(w) || mappe.includes(w)), 'ein Wert aus dem QR steht im lesenden Depot');
  });
  test('[PDF·Rundweg·QR·' + name + '·Nein] mit „Nein“ zur Einbett-Frage trägt das Blatt keinen QR', async () => {
    const { pdf } = await blattMitAntwort(name, 'hochladen');
    assert.equal(alleAnhaenge(pdf).length, 0, 'Vorbedingung: keine Datei am PDF');
    assert.equal(qrModuleAusPdf(pdf), null, 'kein QR ohne Datei');
  });
}

test('[PDF·Rundweg·Rot-Beweis] dasselbe PDF mit „Nein“ (ohne Einbettung) bringt nichts zurück', async () => {
  assert.equal(await rundweg('ipsPdfBlob', 'hochladen'), 'der Einleseweg erkennt keine eingebettete Datei');
});
