import { inflateRawSync } from 'zlib';

/**
 * Reads the entries of a zip the app wrote, so a test can look inside an
 * .xlsx without a spreadsheet library.
 */
export function readZipEntries(buffer: Buffer) {
  const entries = new Map<string, Buffer>();
  let offset = 0;

  while (
    offset + 30 <= buffer.length &&
    buffer.readUInt32LE(offset) === 0x04034b50
  ) {
    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer
      .subarray(offset + 30, offset + 30 + nameLength)
      .toString('utf8');
    const dataStart = offset + 30 + nameLength + extraLength;
    const data = buffer.subarray(dataStart, dataStart + compressedSize);

    entries.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data));
    offset = dataStart + compressedSize;
  }

  return entries;
}
