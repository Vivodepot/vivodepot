#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════
   Vorführung „Eingang und Ausgang mit einem Kliniksystem“, als Video (29.11.2026)
   ─────────────────────────────────────────────────────────────────
   Ein durchgehender Ablauf mit einer erfundenen Testperson, ohne Texttafeln:
     1  In der App: Depot anlegen, ein medizinisches Dokument einlesen, öffnen.
     2  Ausgang: die App sendet es an die Gegenstelle (Schritt des Weg-Moduls).
     3  Die Gegenstelle zeigt das angenommene Dokument (ihre eigene Seite, frisches Profil, ohne Anmeldung).
     4  Eingang: die App holt ein Dokument von der Gegenstelle (Schritt des Weg-Moduls).
     5  Die App zeigt es.
   Wie gesendet und geholt wird, steht nicht hier, sondern im Weg-Modul (--weg <datei.js>). So bleibt die Aufnahme dieselbe,
   wenn die Gegenstelle oder der Sendeweg wechselt. Das Modul exportiert:
     async senden(app, k)   → { dokument, ansicht }   ansicht = Adresse der Seite der Gegenstelle für dieses Dokument
     async abholen(app, k)  → { dokument }            die App hat danach einen Eintrag mehr
     async ansicht?(gegen, info)                     eigene Bewegung auf der Seite der Gegenstelle (Vorgabe: lesen, scrollen)
   k = { basis, datei, ziel, H, notiz(z) }.

   Aufruf:
     node tools/demo-aufnahme/klinik-ein-und-ausgang.js --weg <modul.js> --basis <url> --datei <dokument.json>
          [--ziel <ordner>] [--produkt-repo <arbeitsbaum>] [--produkt privat-de|privat-en|pro-de|pro-en]
   Der Wiederherstellungs-Code (#whc-angebot, Schritt 2 des Anlege-Dialogs) kommt nie ins Video: von seinem Erscheinen bis zum
   Ende des Anlegens ist der Abschnitt ausgeschnitten (Marke „_aus“).
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const arg = (n, v) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : v; };
const REPO = path.resolve(__dirname, '..', '..');
const PRODUKT_REPO = path.resolve(arg('--produkt-repo', REPO));
const ZIEL = path.resolve(arg('--ziel', path.join(REPO, 'test-results', 'klinik-ein-und-ausgang')));
const BASIS = arg('--basis', null);
const DATEI = arg('--datei', null) ? path.resolve(arg('--datei')) : null;   // das Dokument ist immer ein Argument, kein fester Pfad
const WEG = arg('--weg', null);
const GROESSE = { width: 1280, height: 800 };
const PRODUKT = arg('--produkt', 'privat-de');

async function haupt() {
  if (!WEG || !BASIS || !DATEI) throw new Error('--weg, --basis und --datei sind nötig');
  const weg = require(path.resolve(WEG));
  fs.mkdirSync(ZIEL, { recursive: true });
  const setup = require(path.join(PRODUKT_REPO, 'tests', 'e2e', 'global-setup.js'));
  if (typeof setup.gebackeneProdukteSicherstellen === 'function') await setup.gebackeneProdukteSicherstellen();
  const kern = setup.GEBACKENE_PRODUKT_PFADE[PRODUKT];
  if (!fs.existsSync(kern)) throw new Error('gebackenes Produkt fehlt: ' + kern);
  const H = require(path.join(PRODUKT_REPO, 'tests', 'e2e', 'helpers.js'));
  const notizen = [];

  const browser = await chromium.launch(require('../lib/netz-sperre.js').mitSperre());
  const ctx = await browser.newContext({ viewport: GROESSE, recordVideo: { dir: path.join(ZIEL, '_roh'), size: GROESSE } });
  const app = await ctx.newPage();
  const t0 = Date.now();   // nach dem Öffnen der Seite: ihr Video beginnt hier, so liegen Marken und Bild auf derselben Uhr
  const gegen = await ctx.newPage();
  const marken = [];
  const seiten = new Map();   // Name → Seite; jede aufgezeichnete Seite einmal
  const zu = async (seite, name) => { seiten.set(name, seite); marken.push([name, (Date.now() - t0) / 1000]); await seite.bringToFront(); };
  const k = { basis: BASIS, datei: DATEI, ziel: ZIEL, H, ctx, zu, produktRepo: PRODUKT_REPO, notiz: (z) => notizen.push(z) };
  const aufraeumen = [];       // Weg-Module legen hier ab, was bei einem Abbruch zurückzunehmen ist
  k.aufraeumen = aufraeumen;
  try {
  const eintraege = () => app.locator('.mappe-eintrag').count();

  // 1  App: Testperson, Dokument einlesen, öffnen
  await zu(app, 'app');
  await H.oeffneApp(app, { url: 'file://' + kern });
  await app.waitForTimeout(2000);   // Startseite sichtbar, bevor das Anlegen beginnt
  // Wiederherstellungs-Code nie im Bild: ab seinem Erscheinen bis zum Ende des Anlegens ausschneiden
  let codeGesehen = false;
  const codeWache = app.locator('#whc-angebot').waitFor({ state: 'visible', timeout: 60000 })
    .then(() => { codeGesehen = true; seiten.set('_aus', app); marken.push(['_aus', Math.max(0.2, (Date.now() - t0) / 1000 - 0.6)]); })   // 0,6 s Vorlauf: Bild darf dem Erkennen vorauslaufen.catch(() => {});
  await H.depotAnlegen(app, { name: 'Testperson Beispiel', pw: 'Vorfuehrung-Klinik-2026' });
  if (!codeGesehen) throw new Error('Code-Angebot (#whc-angebot) nicht gesehen — Ausschnitt nicht gesichert, Abbruch');
  await codeWache;
  await H.einmalDialogeSchliessen(app).catch(() => {});
  if (await app.locator('#whc-angebot').isVisible().catch(() => false)) throw new Error('Code-Angebot noch sichtbar');
  await zu(app, 'app');
  k.notiz('Code-Angebot ausgeschnitten');
  await H.einmalDialogeSchliessen(app).catch(() => {});
  await app.locator('[data-einlesen-zentral]').first().click();
  const [wahl] = await Promise.all([app.waitForEvent('filechooser'), app.locator('#einlesen-waehlen').click()]);
  await wahl.setFiles(DATEI);
  for (let i = 0; i < 6 && !(await eintraege()); i++) {
    const ok = app.locator('#modal-rueck.an #m-ok');
    if (await ok.isVisible().catch(() => false)) await ok.click(); else await app.waitForTimeout(500);
  }
  await app.locator('.mappe-eintrag').first().waitFor({ timeout: 15000 });
  await app.waitForTimeout(1500);
  await app.locator('.mappe-eintrag').first().click();
  await app.waitForTimeout(3000);

  // 2  Ausgang aus der App
  const gesendet = await weg.senden(app, k);
  k.notiz('gesendet: Dokument ' + gesendet.dokument);
  await app.waitForTimeout(2500);

  // 3  Gegenstelle zeigt es
  await zu(gegen, 'gegen');
  await gegen.goto(gesendet.ansicht);
  if (weg.ansicht) await weg.ansicht(gegen, gesendet);
  else { await gegen.waitForTimeout(5000); await gegen.mouse.wheel(0, 400); await gegen.waitForTimeout(4000); }
  await gegen.screenshot({ path: path.join(ZIEL, 'gegenstelle.png') });

  // 4  Eingang in die App
  await zu(app, 'app');
  const vorher = await eintraege();
  const geholt = await weg.abholen(app, k);
  await app.waitForFunction((n) => document.querySelectorAll('.mappe-eintrag').length > n, vorher, { timeout: 15000 });
  k.notiz('abgeholt: Dokument ' + geholt.dokument + ', Einträge ' + vorher + ' → ' + (await eintraege()));

  // 5  App zeigt es. Der Empfangsdialog bleibt nach dem Ablegen offen (flowShlEmpfangen schließt ihn nicht); die Person schließt ihn.
  await app.waitForTimeout(1500);
  for (let i = 0; i < 8 && await app.locator('#modal-rueck.an').isVisible().catch(() => false); i++) {
    let geklickt = '';
    for (const sel of ['#modal-rueck.an #m-verwerfen:visible', '#modal-rueck.an #m-x:visible']) {
      const b = app.locator(sel).first();
      if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) { await b.click(); geklickt = sel; break; }
    }
    if (!geklickt) await app.keyboard.press('Escape');
    k.notiz('Dialog schließen: ' + (geklickt || 'Escape'));
    await app.waitForTimeout(600);
  }
  await app.locator('.mappe-eintrag').last().click();
  await app.waitForTimeout(4000);
  await app.mouse.wheel(0, 300);
  await app.waitForTimeout(3500);
  await app.screenshot({ path: path.join(ZIEL, 'app-eingang.png') });
  const ende = (Date.now() - t0) / 1000;

  const videos = {};
  for (const [n, s] of seiten) videos[n] = s.video();
  await ctx.close();
  await browser.close();

  const teile = [];
  for (let i = 0; i < marken.length; i++) {
    const [name, von] = marken[i];
    const bis = i + 1 < marken.length ? marken[i + 1][1] : ende;
    if (name.startsWith('_') || bis - von < 0.3) continue;   // _aus: nie ins Video
    const teil = path.join(ZIEL, '_roh', 'teil-' + String(i).padStart(2, '0') + '.mp4');
    execFileSync('ffmpeg', ['-y', '-ss', String(von), '-i', await videos[name].path(), '-t', String(bis - von),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '25', '-crf', '20', '-an', teil], { stdio: 'pipe' });
    teile.push(teil);
  }
  const liste = path.join(ZIEL, '_roh', 'teile.txt');
  fs.writeFileSync(liste, teile.map((t) => "file '" + t.replace(/'/g, "'\\''") + "'").join('\n') + '\n');
  const mp4 = path.join(ZIEL, 'klinik-ein-und-ausgang.mp4');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', liste, '-c', 'copy', mp4], { stdio: 'pipe' });
  k.notiz('Video ' + mp4 + ', ' + ende.toFixed(1) + ' s, Abschnitte ' + marken.map(([n, s]) => n + '@' + s.toFixed(1)).join(' '));
  fs.writeFileSync(path.join(ZIEL, 'notiz.txt'), notizen.join('\n') + '\n');
  process.stdout.write(notizen.join('\n') + '\n');
  } catch (e) {
    for (const [n, sv] of seiten) await sv.screenshot({ path: path.join(ZIEL, 'abbruch-' + n + '.png') }).catch(() => {});
    for (const f of aufraeumen) { try { await f(); } catch (_) { /* weiter */ } }
    await browser.close().catch(() => {});
    throw e;
  }
}

haupt().catch((e) => { process.stderr.write('klinik-ein-und-ausgang: ' + (e && e.stack || e) + '\n'); process.exit(1); });
