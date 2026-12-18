'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Die gehostete Anwendung nennt Fassung und Fingerabdruck der laufenden Schale (Befund SCHALE-OHNE-INTEGRITAETSNACHWEIS)
   ────────────────────────────────────────────────────────────────────────
   BEFUND. Gehostet legt der Service Worker eine neue Schale ungeprüft ab und bedient sie zuerst aus dem Speicher. Die Seite
   übernimmt eine neue Fassung ohne Hinweis (U2-ADR-190). Wer Hosting, Build-Weg oder DNS/TLS kontrolliert, kann eine veränderte
   Schale ausliefern, und die Nutzerin hat nichts, womit sie vergleichen könnte. Eine Prüfung im Worker hilft nicht gegen eine
   ersetzte sw.js; der Browser installiert sie selbst (W3C ServiceWorker, Update-Algorithmus; Issue #822).

   ENDZUSTAND (entschieden 24.11.2026). Die Aktualisierung bleibt automatisch und ohne Hinweis. An fester Stelle in den
   Einstellungen stehen die Fassung und der SHA-256 der Bytes, aus denen die laufende Anwendung bedient wird. Diesen Wert vergleicht
   man mit der Tabelle „Fingerabdruck je Fassung“ in SECURITY.md. Gebaut am 14.12.2026 (_schaleFingerabdruck im Kern).

   PROBE. Ein lokaler Server liefert zwei Fassungen derselben Anwendung, A wie gebaut und B mit einer Marke im Kopf. Der
   Fingerabdruck wird hier aus genau den ausgelieferten Bytes berechnet. Erwartet:
   (1) Unter A nennen die Einstellungen den SHA-256 von A.
   (2) Nach dem Wechsel auf B nennen sie den SHA-256 von B, nicht mehr den von A.
   (3) Beim Wechsel erscheint keine Meldung (U2-ADR-190 bleibt).
   GEGENPROBE: Die SHA-256 von A und B unterscheiden sich, und B trägt die Marke tatsächlich.

   Bis zum Bau stand die Probe als `todo` mit der Kennung des Befunds; seit dem Bau ist sie grün und der Ratschen-Eintrag geschlossen.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { GEBACKENE_PRODUKT_PFADE, gebackeneProdukteSicherstellen } = require('../e2e/global-setup.js');
const { _serviceWorkerVorhandenAufText } = require('../../tools/lib/produkt-text-erzeugen.js');

const REPO_ROOT = path.join(__dirname, '..', '..');
const MARKE = '<meta name="probe-fassung" content="B">';
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const nurHex = (s) => String(s).toLowerCase().replace(/[^0-9a-f]/g, '');

function zweiFassungen() {
  gebackeneProdukteSicherstellen();
  const a = _serviceWorkerVorhandenAufText(fs.readFileSync(GEBACKENE_PRODUKT_PFADE['privat-de'], 'utf8'), true, 'dem Proben-Produkt');
  return { A: a, B: a.replace('</head>', MARKE + '</head>') };
}

function server(fassungen) {
  const zustand = { fassung: 'A' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const pfad = new URL(req.url, 'http://127.0.0.1').pathname;
      if (pfad === '/sw.js') {
        let sw = fs.readFileSync(path.join(REPO_ROOT, 'sw.js'), 'utf8');
        if (zustand.fassung === 'B') sw = sw.replace(/const CACHE = '[^']*';/, "const CACHE = 'vivodepot-shell-probe-fingerabdruck-b';");
        res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store' });
        res.end(sw); return;
      }
      if (pfad === '/' || pfad === '/vivodepot.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(fassungen[zustand.fassung]); return;
      }
      if (pfad === '/manifest.webmanifest') {
        res.writeHead(200, { 'Content-Type': 'application/manifest+json' });
        res.end(fs.readFileSync(path.join(REPO_ROOT, 'manifest.webmanifest'))); return;
      }
      res.writeHead(404); res.end();
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, zustand, adresse: 'http://127.0.0.1:' + srv.address().port + '/' }));
  });
}

// Nach dem Wechsel lädt die App sich bei controllerchange selbst neu (vivodepot.html, _swNeueFassungUebernommen). Fällt das
// mit dem reload der Probe zusammen, bricht dieser mit ERR_ABORTED ab (Probelauf v1086, 14.12.2026). Nur dieser Abbruch gilt
// als geladen; jeder andere Fehler bleibt rot.
async function neuLaden(page) {
  try { await page.reload(); } catch (e) {
    if (!/ERR_ABORTED|frame was detached/.test(String(e && e.message))) throw e;
    await page.waitForLoadState('load');
  }
}

async function bedient(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
}

// Nach dem Wechsel ist die Seite erst fertig, wenn sie sich nicht mehr selbst neu lädt (Befund PROBE-SCHALE-WECHSEL-WETTLAUF,
// Probeläufe 49476481156 und 49486495052, 15.12.2026): Fassung B steht im Kopf, der Service Worker bedient die Seite, und seit
// RUHE_MS gab es keine Navigation des Hauptrahmens. Erst dann wählt die Probe zwischen Anlegen und Entsperren. Ein Abbruch der
// Auswertung durch eine Navigation heißt hier „die Seite wechselt noch“; jeder andere Fehler und das Überschreiten der Grenze sind rot.
const RUHE_MS = 2000;
async function ruhigNachWechsel(page, grenzeMs = 45000) {
  const beginn = Date.now();
  let letzteNavigation = Date.now();
  const merken = (rahmen) => { if (rahmen === page.mainFrame()) letzteNavigation = Date.now(); };
  page.on('framenavigated', merken);
  try {
    for (;;) {
      let bereit = false;
      try {
        bereit = await page.evaluate(() => document.readyState === 'complete'
          && !!document.querySelector('meta[name="probe-fassung"]') && !!navigator.serviceWorker.controller);
      } catch (e) {
        if (!/Execution context was destroyed/.test(String(e && e.message))) throw e;
        letzteNavigation = Date.now();
      }
      if (bereit && Date.now() - letzteNavigation >= RUHE_MS) return;
      if (Date.now() - beginn > grenzeMs) throw new Error('Die Seite ist nach dem Wechsel nicht innerhalb von ' + grenzeMs + ' ms ruhig mit Fassung B.');
      await page.waitForTimeout(200);
    }
  } finally {
    page.off('framenavigated', merken);
  }
}

// Der Text der Einstellungen, als Hex-Ziffern ohne Trenner: so zählt der Fingerabdruck auch in Vierergruppen.
async function einstellungenHex(page) {
  await page.click('#tb-einstellungen');
  await page.waitForSelector('#modal-inhalt', { state: 'visible' });
  await page.evaluate(() => { for (const d of document.querySelectorAll('#modal-inhalt details')) d.open = true; });
  // Der Kern trägt den Fingerabdruck asynchron ein (_schaleFingerabdruckEintragen: Cache lesen, SHA-256). Gelesen wird erst,
  // wenn das Feld einen vollen SHA-256 in Vierergruppen trägt; sonst liest die Probe den Platzhalter (Probelauf v1086, 14.12.2026).
  await page.waitForFunction(() => {
    const el = document.querySelector('#modal-inhalt [data-schale-fingerabdruck]');
    return !!el && /^[0-9a-f]{4}( [0-9a-f]{4}){15}$/.test(el.textContent.trim());
  }, null, { timeout: 20000 });
  const text = await page.locator('#modal-inhalt').innerText();
  await page.keyboard.press('Escape');
  return nurHex(text);
}

test('[Schale·Fingerabdruck] Fassung und SHA-256 der laufenden Schale an fester Stelle, Wechsel ohne Meldung',
  { timeout: 120000 }, async () => {
    const fassungen = zweiFassungen();
    const hashA = sha256(fassungen.A), hashB = sha256(fassungen.B);
    assert.notEqual(hashA, hashB, 'Gegenprobe: A und B müssen verschiedene Fingerabdrücke haben.');

    const { chromium } = require('playwright');
    const { fsaStandardAttrappeEinrichten, depotAnlegen } = require('../e2e/helpers');
    const { srv, zustand, adresse } = await server(fassungen);
    const browser = await chromium.launch(require('../../tools/lib/netz-sperre.js').mitSperre());
    try {
      const page = await (await browser.newContext()).newPage();
      const meldungen = [];
      await page.exposeFunction('__probeMeldung', (t) => meldungen.push(t));
      await page.addInitScript(() => {
        new MutationObserver(() => {
          const host = document.getElementById('toast-host');
          if (host && host.innerText.trim()) window.__probeMeldung(host.innerText.trim());
        }).observe(document, { childList: true, subtree: true, characterData: true });
      });
      await fsaStandardAttrappeEinrichten(page);
      await page.goto(adresse);
      await page.waitForSelector('#w-anlegen', { state: 'visible' });
      await bedient(page);
      await page.reload();
      await page.waitForSelector('#w-anlegen', { state: 'visible' });
      await bedient(page);
      await depotAnlegen(page);

      assert.ok((await einstellungenHex(page)).includes(hashA), '(1) die Einstellungen nennen den SHA-256 der laufenden Fassung A.');

      zustand.fassung = 'B';
      const vorWechsel = meldungen.length;
      await neuLaden(page);
      await ruhigNachWechsel(page);
      // Nach dem Wechsel steht der Entsperrschirm des eben angelegten Depots; das Depot wird mit dem Passwort der Anlage geöffnet.
      if (await page.locator('#w-anfangen').isVisible()) await depotAnlegen(page);
      else {
        await page.fill('#co-pw', 'e2e-passwort-123');   // Vorgabe von depotAnlegen (tests/e2e/helpers.js)
        await page.click('#w-oeffnen');
        const zweit = page.locator('#m-zweit');
        if (await zweit.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false)) await zweit.click();
        await page.waitForSelector('#app.an', { state: 'attached', timeout: 20000 });
      }

      const hex = await einstellungenHex(page);
      assert.ok(hex.includes(hashB), '(2) nach dem Wechsel nennen die Einstellungen den SHA-256 von B.');
      assert.ok(!hex.includes(hashA), '(2) und nicht mehr den von A.');
      const wechselMeldungen = meldungen.slice(vorWechsel).filter((m) => /fassung|version|aktualis|update/i.test(m));
      assert.deepEqual(wechselMeldungen, [], '(3) beim Wechsel erscheint keine Meldung (U2-ADR-190).');
    } finally {
      await browser.close();
      srv.close();
    }
  });
