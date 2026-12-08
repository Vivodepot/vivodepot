'use strict';
/* FIM-Dokumentsteckbriefe als Quelle der Zuordnungen (06.12.2026). Das FIM-Portal gibt die Dokumentsteckbriefe als CSV aus:
   Semikolon, Felder in Anführungszeichen mit Zeilenumbrüchen, je Kennung mehrere Fassungen. tools/bezuege-erheben.js liest sie
   als Datensatz fim-dokumentsteckbrief; je Kennung zählt die höchste Fassung. Das Fixture ist erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const B = require('../tools/bezuege-erheben.js');

const FIXTURE = path.join(__dirname, 'fixtures', 'bezuege', 'fim-dokumentsteckbriefe', 'xdf3_dokumentsteckbriefe.csv');

test('[Dokumentsteckbriefe·CSV·Rot-Beweis] ein Feld mit Zeilenumbruch und Semikolon in Anführungszeichen bleibt ein Feld', () => {
  const text = fs.readFileSync(FIXTURE, 'utf8');
  const zeilen = B.csvZeilen(text);
  assert.equal(zeilen.length, 4, 'Kopf und drei Datensätze');
  assert.ok(zeilen.every((z) => z.length === zeilen[0].length), 'jede Zeile hat so viele Felder wie der Kopf');
  assert.equal(zeilen[1][5].replace(/\r\n/g, '\n'), 'Erste Zeile.\nZweite Zeile; mit Semikolon und "Anführung"');
  // Rot-Beweis: ein Leser, der an jedem Zeilenumbruch und Semikolon trennt, zerlegt denselben Datensatz.
  const naiv = text.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map((z) => z.split(';'));
  assert.notEqual(naiv.length, zeilen.length, 'der naive Leser zählt anders');
  assert.notEqual(naiv[1].length, zeilen[0].length, 'der naive Leser zerlegt den Datensatz');
});

test('[Dokumentsteckbriefe·Fassung] je Kennung zählt die höchste Fassung, mit Name, Status und Dokumentart', () => {
  const { elemente } = B.dokumentsteckbriefe(fs.readFileSync(FIXTURE, 'utf8'));
  assert.deepEqual(Object.keys(elemente).sort(), ['D99000000901', 'D99000000902']);
  assert.deepEqual(elemente.D99000000901, { name: 'Beispielurkunde', fassung: '1.2.0', freigabestatus: 'methodisch freigegeben', dokumentart: 'Urkunde' });
  assert.equal(elemente.D99000000902.fassung, '1.0.0');
  assert.equal(B.quelleLesen(FIXTURE).format, 'fim-dokumentsteckbriefe', 'die Endung dokumentsteckbriefe.csv wählt den Leser');
});

test('[Dokumentsteckbriefe·Erhebung] eine Zeile auf die gepinnte Fassung ist ohne Befund; eine alte Fassung, ein fremder Name und exakt bei Entwurf sind Befunde', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dokumentsteckbriefe-'));
  try {
    fs.mkdirSync(path.join(dir, 'fim'));
    fs.copyFileSync(FIXTURE, path.join(dir, 'fim', 'xdf3_dokumentsteckbriefe.csv'));
    const lock = { quellen: [{ datensatz: 'fim-dokumentsteckbrief', fassung: '2026-12-06',
      dateien: [{ pfad: 'fim/xdf3_dokumentsteckbriefe.csv', sha256: B.sha256(FIXTURE) }] }] };
    const register = { felder: [{ kennung: 'identity.idDocuments', bereich: 'identity' }, { kennung: 'housing.registrationCertificate', bereich: 'housing' }] };
    const zeile = (z) => ({ datensatz: 'fim-dokumentsteckbrief', stufe: 'zu-pruefen', ...z });
    const gut = { zeilen: [
      zeile({ kennung: 'identity.idDocuments', ziel: 'D99000000901', fassung: '1.2.0', status: 'methodisch freigegeben', grad: 'eng', name: 'Beispielurkunde' }),
    ], fimNamenFreigabe: { beleg: 'Fixture' } };
    assert.deepEqual(B.erheben({ register, tabelle: gut, lock, quellOrdner: dir }).befunde, []);
    const schlecht = { zeilen: [
      zeile({ kennung: 'identity.idDocuments', ziel: 'D99000000901', fassung: '1.0.0', status: 'methodisch freigegeben', grad: 'eng', name: 'Beispielurkunde' }),
      zeile({ kennung: 'housing.registrationCertificate', ziel: 'D99000000902', fassung: '1.0.0', status: 'Entwurf', grad: 'naeherung', name: 'Anderer Name' }),
      zeile({ kennung: 'housing.registrationCertificate', ziel: 'D99000000902', fassung: '1.0.0', status: 'Entwurf', grad: 'exakt', name: 'Beispielbescheid' }),
    ], fimNamenFreigabe: { beleg: 'Fixture' } };
    const arten = B.erheben({ register, tabelle: schlecht, lock, quellOrdner: dir }).befunde.map((b) => b.art).sort();
    assert.deepEqual(arten, ['fassung-weicht-ab', 'name-weicht-ab', 'nicht-fest-exakt']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Dokumentsteckbriefe·Bestand] die Zeilen des Datensatzes zielen auf D-Kennungen und tragen Fassung, Status und Namen', () => {
  const tabelle = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'bereiche', 'bezuege.json'), 'utf8'));
  const zeilen = tabelle.zeilen.filter((z) => z.datensatz === 'fim-dokumentsteckbrief');
  assert.ok(zeilen.length >= 1);
  for (const z of zeilen) {
    assert.match(z.ziel, /^D\d{11}$/, z.ziel);
    assert.match(z.fassung, /^\d+\.\d+\.\d+$/, z.ziel);
    assert.notEqual(B.freigabestatusCode(z.status), null, z.ziel + ': Status mit Code');
    assert.ok(z.name, z.ziel + ': Name');
    assert.ok(!(B.nichtFest(z.status) && z.grad === 'exakt'), z.ziel + ': ein Entwurf ist höchstens Näherung');
  }
  const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'bereiche', 'bezuege-quellen.json'), 'utf8'));
  assert.ok(lock.quellen.some((q) => q.datensatz === 'fim-dokumentsteckbrief'), 'die Quelle ist gepinnt');
  const std = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'feldregister-standards.json'), 'utf8')).standards
    .find((s) => s.datensatz === 'fim-dokumentsteckbrief');
  assert.equal(std.ansichtVorlage.D, 'https://fimportal.de/document-profiles/{kennung}/{fassung}');
  assert.equal(std.zielVorlage.D.iri, 'https://fimportal.de/api/v1/document-profiles/{kennung}/{fassung}');
});
