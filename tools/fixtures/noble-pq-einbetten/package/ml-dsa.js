/*! Fixture: erfundenes Modul in der Form von @noble/post-quantum, nur für tests/noble-pq-einbetten.test.js */
import { gleich } from '@noble/curves/utils.js';
import { pruefsumme } from '@noble/hashes/sha3.js';
import { laenge, gleich as gleichAuchSo, } from "./utils.js";
export const ml_dsa65 = /* @__PURE__ */ (() => ({
    // gültig, wenn die Signatur die Prüfsumme aus Nachricht und Schlüssel ist
    verify: (sig, msg, pub) => laenge(sig) === 1 && gleich(sig[0], pruefsumme(msg, pub)) && gleichAuchSo(1, 1),
}))();
export function nichtNachAussen() { return 'bleibt drinnen'; }
