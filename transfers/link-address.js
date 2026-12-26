/* link-address.js: the address where the encrypted file of a link lies (U2-ADR-146, addendum 2026-12-23; U2-ADR-183).

   One decision for the app, the studio and the page that fetches a link: only https, without user name or password, without spaces, control
   characters or backslashes, also not percent encoded. It is checked with the URL parser and against the original text: whatever the parser silently
   drops or reads differently counts as wrong. The file knows no key. Moved from the kernel token by token, only names differ.

   connect(host)   host: Url, textFromBase64url (only for readReturn), depositAddress() (only for oneTime), returns:
     check(address, options)   { ok, host } or { ok: false, grund }; `ohneLaenge`: an address in a manifest has no limit of 128 characters
     oneTime(address)          'ja' only when the deposit itself deletes the file after the first fetch, otherwise 'nein'
     isEraseCode(text)         true for a code that takes a link back
     readReturn(text)          the text that the deposit gives back: the bare address, or address and code to take the link back

   Eigenes Format: address of a link */
function source_link_address() {
  'use strict';

  const RETURN_PREFIX = 'vdablage1.';
  const ERASE_CODE_LENGTH = 43;

  /* The names of the addresses in the brand module: where the file is deposited, picked up and taken back. */
  const ADDRESS_NAMES = Object.freeze({ deposit: 'shlAblage', pickup: 'shlAbholen', takeBack: 'shlZuruecknehmen' });
  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);
  const addressName = (role) => own(ADDRESS_NAMES, role) || null;
  const addressNames = () => Object.values(ADDRESS_NAMES);

  function connect(host) {
    const { Url, textFromBase64url, depositAddress } = host;

    function check(roh, opt) {
      if (typeof roh !== 'string' || !roh) return { ok: false, grund: 'leer' };
      if (!(opt && opt.ohneLaenge) && roh.length > 128) return { ok: false, grund: 'laenge' };
      for (let i = 0; i < roh.length; i++) {
        const c = roh.charCodeAt(i);
        if (c <= 0x20 || (c >= 0x7f && c <= 0xa0) || c === 0x5c || c === 0x1680 || (c >= 0x2000 && c <= 0x200b) ||
            c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff) {
          return { ok: false, grund: 'zeichen' };
        }
      }
      if (/%(?:[01][0-9a-f]|20|7f)/i.test(roh)) return { ok: false, grund: 'zeichen' };
      let u;
      try { u = new Url(roh); } catch (e) { return { ok: false, grund: 'form' }; }
      if (u.protocol !== 'https:') return { ok: false, grund: 'kein-https' };
      if (u.username || u.password) return { ok: false, grund: 'zugangsdaten' };
      if (!u.hostname) return { ok: false, grund: 'form' };
      const kopf = 'https://' + u.host;
      const original = roh.slice(0, kopf.length).toLowerCase() === kopf ? kopf + roh.slice(kopf.length) : null;
      if (original === null || (u.href !== original && u.href !== original + '/')) return { ok: false, grund: 'form' };
      return { ok: true, host: u.host };
    }

    /* Fetching once is a promise of the deposit, not of the app: whoever has file and link can decrypt as often as they like. Only these two forms of
       address at the deposit of the brand are deleted after the first fetch. */
    function oneTime(url) {
      if (typeof url !== 'string' || url.includes('#') || !check(url).ok) return 'nein';
      let u, ablage;
      try { u = new Url(url); ablage = new Url(depositAddress()); } catch (e) { return 'nein'; }
      if (u.protocol !== 'https:' || ablage.protocol !== 'https:' || u.host !== ablage.host || u.username || u.password) return 'nein';
      const basis = ablage.pathname.endsWith('/') ? ablage.pathname : ablage.pathname + '/';
      if (u.pathname === basis + 'holen.php' && /^\?t=[a-f0-9]{48}$/.test(u.search)) return 'ja';
      if (u.pathname === basis + 'manifest.php' && /^\?m=[a-f0-9]{64}$/.test(u.search)) return 'ja';
      return 'nein';
    }

    /* 32 bytes as base64url: the last character carries four bits and two empty ones, only then is the code unambiguous. */
    function isEraseCode(l) {
      if (typeof l !== 'string' || l.length !== ERASE_CODE_LENGTH || !/^[A-Za-z0-9_-]+$/.test(l)) return false;
      return /[AEIMQUYcgkosw048]$/.test(l);
    }

    function readReturn(roh) {
      const text = String(roh == null ? '' : roh).trim();
      if (!text.startsWith(RETURN_PREFIX)) {
        const found = check(text);
        return found.ok ? { ok: true, url: text, host: found.host, loesch: null } : { ok: false, grund: found.grund };
      }
      const pieces = text.slice(RETURN_PREFIX.length).split('.');
      if (pieces.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(pieces[0])) return { ok: false, grund: 'form' };
      if (!isEraseCode(pieces[1])) return { ok: false, grund: 'loesch-code' };
      let url;
      try { url = textFromBase64url(pieces[0]); } catch (e) { return { ok: false, grund: 'form' }; }
      const found = check(url);
      if (!found.ok) return { ok: false, grund: found.grund };
      return { ok: true, url, host: found.host, loesch: pieces[1] };
    }

    return Object.freeze({ check, oneTime, isEraseCode, readReturn });
  }

  return Object.freeze({ connect, addressName, addressNames });
}
