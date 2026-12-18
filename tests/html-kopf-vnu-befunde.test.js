'use strict';
/* HTML-Validierung der ausgelieferten Seiten (vnu, Nu Html Checker), zwei Befunde vom 13.12.2026:
   - `<meta charset>` muss in den ersten 1024 Bytes stehen (HTML Living Standard, „The element containing the character
     encoding declaration must be serialized completely within the first 1024 bytes of the document“). Kern und Lese-App
     trugen davor den Lizenz-Kommentar (Byte 1165 bzw. 1553).
   - Ein HTML-Kommentar enthält kein `--` (vnu: „Consecutive hyphens did not terminate a comment“). Gesucht wird nur in
     Kommentaren außerhalb von <script> und <style>; dort gelten die Regeln der Skript- und Stilsprache.
   Gelesen werden die Seiten des öffentlichen Zuschnitts im Wurzelverzeichnis. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SEITEN = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html', 'vivodepot-vc-issuer.html',
  'vivodepot-schluessel-teilen.html'];

// HTML-Kommentare außerhalb von <script>/<style>, in Dokumentreihenfolge.
function kommentare(html) {
  const aus = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    if (html.startsWith('<!--', lt)) {
      const ende = html.indexOf('-->', lt + 4);
      if (ende < 0) { aus.push({ pos: lt, text: html.slice(lt + 4) }); break; }
      aus.push({ pos: lt, text: html.slice(lt + 4, ende) });
      i = ende + 3;
      continue;
    }
    const roh = /^<(script|style)\b/i.exec(html.slice(lt, lt + 8));
    if (roh) {
      const schluss = html.toLowerCase().indexOf('</' + roh[1].toLowerCase(), lt + 1);
      i = schluss < 0 ? html.length : schluss + 2;
      continue;
    }
    i = lt + 1;
  }
  return aus;
}

const zeile = (html, pos) => html.slice(0, pos).split('\n').length;

test('[Kopf·charset] jede ausgelieferte Seite erklärt ihre Kodierung in den ersten 1024 Bytes', () => {
  for (const name of SEITEN) {
    const roh = fs.readFileSync(path.join(REPO, name));
    const pos = roh.indexOf(Buffer.from('<meta charset', 'latin1'));
    assert.ok(pos >= 0, name + ': kein <meta charset>');
    const ende = roh.indexOf(Buffer.from('>', 'latin1'), pos);
    assert.ok(ende < 1024, name + ': <meta charset> endet bei Byte ' + ende + ', erlaubt sind die ersten 1024');
  }
});

test('[Kopf·Kommentar] kein HTML-Kommentar einer ausgelieferten Seite enthält „--“', () => {
  const funde = [];
  for (const name of SEITEN) {
    const html = fs.readFileSync(path.join(REPO, name), 'utf8');
    for (const k of kommentare(html)) {
      const j = k.text.indexOf('--');
      if (j >= 0) funde.push(name + ' Z. ' + zeile(html, k.pos + 4 + j) + ': ' + k.text.slice(Math.max(0, j - 30), j + 30).replace(/\s+/g, ' '));
    }
  }
  assert.deepEqual(funde, []);
});

test('[Kopf·Rot-Beweis] die Prüfung schlägt an der früheren Bauart an', () => {
  const lizenz = '<!--\n' + 'x'.repeat(1100) + '\n-->\n';
  const alt = Buffer.from('<!DOCTYPE html>\n<html lang="de">\n<head>\n' + lizenz + '<meta charset="UTF-8">\n');
  assert.ok(alt.indexOf(Buffer.from('<meta charset')) > 1024, 'Lizenz-Kommentar vor charset schiebt sie hinter Byte 1024');
  const k = kommentare('<!-- über `--person*` --><script>/* --x */ var a = "<!-- --";</script><style>/* -- */</style><!-- gut -->');
  assert.deepEqual(k.map((x) => x.text.includes('--')), [true, false], 'Skript- und Stilblöcke zählen nicht, der Kommentar mit -- schon');
});
