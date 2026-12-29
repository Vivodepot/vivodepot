'use strict';
/* The functions of Node through which a build reads, as they were before the first line of a test file (2026-12-27; Rules: tests/product-store.js).
   A file of its own, because the preload of every test process calls markClean(): what a preload loads decides whether the runner may judge a
   landing, and the build of the test products does not belong to that. This file loads nothing of the repository.
   Test: tests/product-store.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');

const FS_READS = ['readFileSync', 'existsSync', 'readdirSync', 'statSync', 'lstatSync', 'realpathSync', 'openSync', 'readSync', 'accessSync'];
function readingFunctions() {
  return [...FS_READS.map((n) => fs[n]), Module._load, Module._resolveFilename, Module._extensions['.js'], Module._extensions['.json'], Module._extensions['.node'],
    Module.prototype.require, Module.prototype._compile, Module.prototype.load, JSON.parse, JSON.stringify, path.join, path.resolve, crypto.createHash,
    String.prototype.replace, String.prototype.split, String.prototype.matchAll, String.prototype.includes, String.prototype.indexOf, String.prototype.slice, RegExp.prototype.exec,
    ...['trim', 'startsWith', 'endsWith', 'match'].map((n) => String.prototype[n]), ...['map', 'filter', 'join', 'sort', 'flatMap', 'concat'].map((n) => Array.prototype[n])];
}
let clean = null;
/* Called by the preload before the first line of a test file. Without this call a process never reads from the store. */
function markClean() { if (!clean) clean = readingFunctions(); }
const cleanFunctions = () => clean;

module.exports = { FS_READS, readingFunctions, markClean, cleanFunctions };
