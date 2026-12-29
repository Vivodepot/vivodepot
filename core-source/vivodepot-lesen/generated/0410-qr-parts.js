/* QR-TEILE:BEGIN — generierter Bereich (tools/build-qr-teile.js); Quelle: vivodepot.html qrTeilePacken */
/* WÖRTLICH aus vivodepot.html erzeugt — nicht von Hand bearbeiten. Der Kern setzt die Serie zusammen; dies ist sein Zerleger,
   damit beide Seiten denselben Rahmen sprechen. Erreichbar allein über `KERN_QR_TEILE`. */
const KERN_QR_TEILE = (function () {
  const ANLASS_QR_TEILE_MAX = 12;   // mehr als zwölf Bilder scannt am Tresen niemand ab
  const QR_TEIL_MAX = 600;   // Zeichen Nutzlast je QR-Teil (konservativ unter der QR-Kapazität)
  /* Ruhezone um jedes QR-Symbol: vier helle Module (ISO/IEC 18004). Jede QR-Ausgabe rechnet ihren Rand daraus, im Kern über
     qrRandPx, im Studio und in der Lese-App über KERN_QR_TEILE.RUHEZONE_MODULE (tools/build-qr-teile.js). Probe: tests/qr-ruhezone.test.js */
  const QR_RUHEZONE_MODULE = 4;

  // Kurze, deterministische Gruppen-Kennung (FNV-1a, KEIN Krypto — nur zum Zusammengehören der
  // Teile EINER Ausgabe). Liegt bewusst außerhalb des VdCrypto-Blocks.
  function _qrGruppenId(s) {
    let h = 0x811c9dc5;
    const str = String(s == null ? '' : s);
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return ('000000' + h.toString(36)).slice(-6);
  }
  // Zerlegt einen Text in mehrteilige „verbundene QR"-Teile. Jeder Teil trägt Gruppen-Kennung,
  // Index und Gesamtzahl — sowohl strukturiert als auch im Rahmen-String „VDQR|gid|i/n|nutzlast".
  function qrTeilePacken(text, maxNutzlast) {
    const max = (typeof maxNutzlast === 'number' && maxNutzlast > 0) ? maxNutzlast : QR_TEIL_MAX;
    const s = String(text == null ? '' : text);
    if (!s) return [];
    const gid = _qrGruppenId(s);
    const stuecke = [];
    for (let i = 0; i < s.length; i += max) stuecke.push(s.slice(i, i + max));
    const gesamt = stuecke.length;
    return stuecke.map((teil, idx) => ({
      gruppe: gid, index: idx + 1, gesamt,
      nutzlast: teil,
      rahmen: 'VDQR|' + gid + '|' + (idx + 1) + '/' + gesamt + '|' + teil,
    }));
  }
  return Object.freeze({ qrTeilePacken, TEIL_MAX: QR_TEIL_MAX, TEILE_MAX: ANLASS_QR_TEILE_MAX, RUHEZONE_MODULE: QR_RUHEZONE_MODULE });
})();
/* QR-TEILE:END */
