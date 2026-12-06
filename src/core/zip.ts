/** Minimal ZIP writer using the "store" method (no compression). */
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index += 1) {
    crc = CRC_TABLE[(crc ^ data[index]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function writeU16(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value & 0xffff, true);
}

function writeU32(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

/** Build an uncompressed ZIP archive as a Blob. */
export function createZip(entries: readonly ZipEntry[], date = new Date()): Blob {
  const encoder = new TextEncoder();
  const { time, date: dosDate } = dosDateTime(date);
  const parts: Uint8Array[] = [];
  const metadata: {
    name: Uint8Array;
    crc: number;
    size: number;
    offset: number;
  }[] = [];

  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name.replace(/\\/g, '/').replace(/^\/+/, ''));
    const data = entry.data;
    const checksum = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const view = new DataView(local.buffer);

    writeU32(view, 0, 0x04034b50);
    writeU16(view, 4, 20);
    writeU16(view, 6, 0x0800); // UTF-8 file names
    writeU16(view, 8, 0); // store
    writeU16(view, 10, time);
    writeU16(view, 12, dosDate);
    writeU32(view, 14, checksum);
    writeU32(view, 18, data.length);
    writeU32(view, 22, data.length);
    writeU16(view, 26, name.length);
    writeU16(view, 28, 0);
    local.set(name, 30);
    local.set(data, 30 + name.length);

    parts.push(local);
    metadata.push({ name, crc: checksum, size: data.length, offset });
    offset += local.length;
  }

  const centralParts: Uint8Array[] = [];
  let centralSize = 0;

  for (const entry of metadata) {
    const central = new Uint8Array(46 + entry.name.length);
    const view = new DataView(central.buffer);

    writeU32(view, 0, 0x02014b50);
    writeU16(view, 4, 20); // version made by
    writeU16(view, 6, 20); // version needed
    writeU16(view, 8, 0x0800);
    writeU16(view, 10, 0);
    writeU16(view, 12, time);
    writeU16(view, 14, dosDate);
    writeU32(view, 16, entry.crc);
    writeU32(view, 20, entry.size);
    writeU32(view, 24, entry.size);
    writeU16(view, 28, entry.name.length);
    writeU16(view, 30, 0);
    writeU16(view, 32, 0);
    writeU16(view, 34, 0);
    writeU16(view, 36, 0);
    writeU32(view, 38, 0);
    writeU32(view, 42, entry.offset);
    central.set(entry.name, 46);

    centralParts.push(central);
    centralSize += central.length;
  }

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  writeU32(endView, 0, 0x06054b50);
  writeU16(endView, 4, 0);
  writeU16(endView, 6, 0);
  writeU16(endView, 8, entries.length);
  writeU16(endView, 10, entries.length);
  writeU32(endView, 12, centralSize);
  writeU32(endView, 16, offset);
  writeU16(endView, 20, 0);

  return new Blob([...parts, ...centralParts, end] as unknown as BlobPart[], {
    type: 'application/zip',
  });
}
