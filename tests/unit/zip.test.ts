import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createZip, crc32 } from '../../src/core/zip.ts';

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('createZip writes a valid store-only ZIP with UTF-8 names', async () => {
  const encoder = new TextEncoder();
  const first = encoder.encode('hello');
  const second = new Uint8Array([1, 2, 3, 4]);
  const blob = createZip(
    [
      { name: 'hello.txt', data: first },
      { name: 'folder/图片.png', data: second },
    ],
    new Date(2026, 10, 29, 12, 34, 56),
  );

  assert.ok(blob.size > 0);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint16(6, true), 0x0800);
  assert.equal(view.getUint16(8, true), 0);
  const firstNameLength = view.getUint16(26, true);
  assert.equal(
    new TextDecoder().decode(bytes.slice(30, 30 + firstNameLength)),
    'hello.txt',
  );
  assert.deepEqual(
    [...bytes.slice(30 + firstNameLength, 30 + firstNameLength + 5)],
    [...first],
  );

  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2);

  let cursor = view.getUint32(end + 16, true);
  const names: string[] = [];
  for (let index = 0; index < 2; index += 1) {
    assert.equal(view.getUint32(cursor, true), 0x02014b50);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    names.push(
      new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength)),
    );
    assert.equal(view.getUint32(cursor + 20, true), view.getUint32(cursor + 24, true));
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  assert.deepEqual(names, ['hello.txt', 'folder/图片.png']);
});
