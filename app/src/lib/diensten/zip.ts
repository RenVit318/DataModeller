// A ZIP file without compression ("stored"), for saving an export where the browser cannot
// write a folder (DM-009). Text files only; names in UTF-8 (general purpose flag bit 11).
// Format: PKWARE APPNOTE 6.3.x, sections 4.3.7 (local header), 4.3.12 (central directory)
// and 4.3.16 (end of central directory). No ZIP64: the files of a package are small.

const CRC_TABEL = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = (CRC_TABEL[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** DOS date and time (APPNOTE 4.4.6). */
function dosTijd(d: Date): { tijd: number; datum: number } {
  return {
    tijd: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    datum: (Math.max(d.getFullYear() - 1980, 0) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** Path -> text, to the bytes of a ZIP file. */
export function maakZip(bestanden: Record<string, string>, moment = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const { tijd, datum } = dosTijd(moment);
  const delen: Uint8Array[] = [];
  const centraal: Uint8Array[] = [];
  let positie = 0;

  for (const [pad, tekst] of Object.entries(bestanden)) {
    const naam = enc.encode(pad);
    const data = enc.encode(tekst);
    const crc = crc32(data);

    const lokaal = new DataView(new ArrayBuffer(30));
    lokaal.setUint32(0, 0x04034b50, true);
    lokaal.setUint16(4, 20, true); // version needed
    lokaal.setUint16(6, 0x0800, true); // UTF-8 names
    lokaal.setUint16(8, 0, true); // stored
    lokaal.setUint16(10, tijd, true);
    lokaal.setUint16(12, datum, true);
    lokaal.setUint32(14, crc, true);
    lokaal.setUint32(18, data.length, true);
    lokaal.setUint32(22, data.length, true);
    lokaal.setUint16(26, naam.length, true);
    lokaal.setUint16(28, 0, true);
    delen.push(new Uint8Array(lokaal.buffer), naam, data);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true); // version made by
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, tijd, true);
    c.setUint16(14, datum, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, naam.length, true);
    // extra, comment, disk, internal and external attributes stay 0
    c.setUint32(42, positie, true);
    centraal.push(new Uint8Array(c.buffer), naam);

    positie += 30 + naam.length + data.length;
  }

  const grootteCentraal = centraal.reduce((n, d) => n + d.length, 0);
  const eind = new DataView(new ArrayBuffer(22));
  eind.setUint32(0, 0x06054b50, true);
  eind.setUint16(8, Object.keys(bestanden).length, true);
  eind.setUint16(10, Object.keys(bestanden).length, true);
  eind.setUint32(12, grootteCentraal, true);
  eind.setUint32(16, positie, true);

  const alles = [...delen, ...centraal, new Uint8Array(eind.buffer)];
  const uit = new Uint8Array(alles.reduce((n, d) => n + d.length, 0));
  let i = 0;
  for (const d of alles) {
    uit.set(d, i);
    i += d.length;
  }
  return uit;
}
