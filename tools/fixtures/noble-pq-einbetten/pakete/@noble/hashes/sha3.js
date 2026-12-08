import { summe } from "./_u64.js";
export async function nieGebraucht() { return 0; }
export const pruefsumme = (msg, pub) => summe(msg) + summe(pub);
