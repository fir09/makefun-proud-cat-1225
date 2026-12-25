import * as fs from 'node:fs';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import * as url from 'node:url';

const SCRIPT_ROOT = path.dirname(url.fileURLToPath(import.meta.url));
const DEST_FOLDER = process.env['MAKEFUN_OUTPUT_DIR'] || '/output';
const SOURCE_JPEG = path.resolve(SCRIPT_ROOT, 'proud-cat.jpg');
const EXPECTED_SHA256 = 'fd1741cbc35f5eb38ff9ef7e730417368f6af7fa856ff86c9a82cd382d0b251b';
const EXPECTED_BYTES = 240237;

function assertJpeg1024(data: Buffer): void {
  if (data.byteLength < 64 || data.byteLength > 1048576) {
    throw new Error(`Image size outside 1 MiB gate: ${data.byteLength} bytes`);
  }
  if (
    data[0] !== 0xff ||
    data[1] !== 0xd8 ||
    data[data.byteLength - 2] !== 0xff ||
    data[data.byteLength - 1] !== 0xd9
  ) {
    throw new Error('Asset is not a complete SOI..EOI JPEG stream');
  }
  let pos = 2;
  while (pos + 9 < data.length) {
    if (data[pos] !== 0xff) throw new Error(`Invalid JPEG segment at ${pos}`);
    const tag = data[pos + 1]!;
    if (tag === 0xc0 || tag === 0xc2) {
      const height = data.readUInt16BE(pos + 5);
      const width = data.readUInt16BE(pos + 7);
      if (width !== 1024 || height !== 1024) {
        throw new Error(`Expected 1024x1024 image, found ${width}x${height}`);
      }
      return;
    }
    pos += 2 + data.readUInt16BE(pos + 2);
  }
  throw new Error('No JPEG SOF0/SOF2 frame header found');
}

function verifyProudCatDigest(payload: Buffer): void {
  if (payload.byteLength !== EXPECTED_BYTES) {
    throw new Error(`Unexpected proud-cat byte count: ${payload.byteLength}`);
  }
  const digest = crypto.createHash('sha256').update(payload).digest('hex');
  if (digest !== EXPECTED_SHA256) {
    throw new Error(`Proud-cat SHA-256 mismatch: ${digest}`);
  }
  let hasQuantTable = false;
  let hasScanStart = false;
  let idx = 2;
  while (idx + 4 < payload.byteLength) {
    if (payload[idx] !== 0xff) break;
    const code = payload[idx + 1]!;
    if (code === 0xdb) hasQuantTable = true;
    if (code === 0xda) {
      hasScanStart = true;
      break;
    }
    idx += 2 + payload.readUInt16BE(idx + 2);
  }
  if (!hasQuantTable || !hasScanStart) {
    throw new Error('Incomplete proud-cat JPEG tables or scan stream');
  }
}

function publishProudCatEntry(): void {
  const payload = fs.readFileSync(SOURCE_JPEG);
  assertJpeg1024(payload);
  verifyProudCatDigest(payload);
  fs.mkdirSync(DEST_FOLDER, { recursive: true });
  const targetFile = path.resolve(DEST_FOLDER, 'entry.png');
  fs.writeFileSync(targetFile, payload);
}

publishProudCatEntry();
