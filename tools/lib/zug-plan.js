'use strict';
/* ZUGPLAN ALS ZUGGRENZE (02.12.2026, Entscheid 02.12.): die Zuggrenze eines Zugs kommt aus seinem Plan, nicht aus einer festen Zahl
   mit einem Wort je Zug. Der Zugplaner (Fassung des Zugs) schreibt beim Planen mit --zug den Plan des Zugs in den Arbeitsbaum des Zugs
   (<git-path>/vd-zug-plan.json): Zugname, die geplanten Wagen (volle SHA ihrer Spitzen) und die Zahl ihrer Commits seit dem Kanon.
   Der Annahme-Wächter liest daraus die Grenze für genau diesen Zug: so viele Wagen und Commits, wie geplant sind, dazu der
   Reservierungs-Commit, wenn der Plan eine Fassung braucht. Ein ungeplanter Wagen darüber hinaus wird abgewiesen.
   Probe: Zuggrenze·Plan in der Probe des Annahme-Wächters. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ohneGitUmgebung } = require('./ohne-git-umgebung.js');

const DATEI = 'vd-zug-plan.json';
const git = (cwd, args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: ohneGitUmgebung() });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + (r.stderr || '').trim());
  return r.stdout.trim();
};
const planDatei = (cwd) => path.resolve(cwd, git(cwd, ['rev-parse', '--git-path', DATEI]));

/* Plan aus den Spitzen messen: Commits = Vereinigung aller Wagen-Bereiche seit dem Kanon (gestapelte und nebeneinander liegende
   Wagen zählen je Commit einmal). */
function planMessen({ wurzel, kanon, zug, wagen, fassungNoetig = false }) {
  const shas = wagen.map((w) => git(wurzel, ['rev-parse', w + '^{commit}']));
  const commits = Number(git(wurzel, ['rev-list', '--count', ...shas, '^' + kanon]));
  return { zug, kanon: git(wurzel, ['rev-parse', kanon + '^{commit}']), wagen: shas, commits, reservierung: !!fassungNoetig };
}
function planSchreiben(cwd, plan) {
  fs.writeFileSync(planDatei(cwd), JSON.stringify(plan, null, 2) + '\n');
  return planDatei(cwd);
}
function planLesen(cwd) {
  let d;
  try { d = planDatei(cwd); } catch (_) { return null; }
  if (!fs.existsSync(d)) return null;
  try { return JSON.parse(fs.readFileSync(d, 'utf8')); } catch (_) { return null; }
}
/* Grenze für den Zug `zweig` aus dem Plan, oder null (kein Plan, Plan eines anderen Zugs, unlesbar). */
function grenzeAusPlan(plan, zweig) {
  if (!plan || plan.zug !== zweig || !Array.isArray(plan.wagen) || !plan.wagen.length || !Number.isInteger(plan.commits)) return null;
  const r = plan.reservierung ? 1 : 0;
  return { wagen: plan.wagen.length + r, commits: plan.commits + r, quelle: 'Zugplan' };
}

module.exports = { DATEI, planDatei, planMessen, planSchreiben, planLesen, grenzeAusPlan };
