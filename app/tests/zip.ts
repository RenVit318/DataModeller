// Test helper: read a ZIP without compression back, checking signatures and CRC-32 with
// Node's own implementation, so the app's ZIP writer is not checked against itself.
import { crc32 } from 'node:zlib';

function moet(ok: boolean, wat: string): void {
  if (!ok) throw new Error(`Ongeldige ZIP: ${wat}`);
}

/** Read a stored ZIP back from its central directory (APPNOTE 4.3.12). */
export function leesZip(zip: Uint8Array): Record<string, string> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const dec = new TextDecoder();
  const eind = zip.length - 22;
  moet(v.getUint32(eind, true) === 0x06054b50, 'einde van de centrale map');
  const aantal = v.getUint16(eind + 10, true);
  let c = v.getUint32(eind + 16, true);
  const uit: Record<string, string> = {};
  for (let i = 0; i < aantal; i++) {
    moet(v.getUint32(c, true) === 0x02014b50, 'kop in de centrale map');
    const crc = v.getUint32(c + 16, true);
    const grootte = v.getUint32(c + 20, true);
    const naamLengte = v.getUint16(c + 28, true);
    const lokaal = v.getUint32(c + 42, true);
    const naam = dec.decode(zip.subarray(c + 46, c + 46 + naamLengte));
    moet(v.getUint32(lokaal, true) === 0x04034b50, 'lokale kop');
    const start = lokaal + 30 + v.getUint16(lokaal + 26, true) + v.getUint16(lokaal + 28, true);
    const data = zip.subarray(start, start + grootte);
    moet(crc32(data) === crc, `CRC van ${naam}`);
    uit[naam] = dec.decode(data);
    c += 46 + naamLengte + v.getUint16(c + 30, true) + v.getUint16(c + 32, true);
  }
  return uit;
}

