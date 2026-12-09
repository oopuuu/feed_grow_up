import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Zero-dependency PNG generator using Node built-in zlib
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createIconPng(size, outPath) {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const cx = width / 2;
  const cy = height / 2;
  const outerR = width * 0.42;
  const innerR = width * 0.25;
  const cornerR = width * 0.22;

  function insideRoundedRect(x, y) {
    const dx = Math.max(0, Math.abs(x - cx) - (width / 2 - cornerR));
    const dy = Math.max(0, Math.abs(y - cy) - (height / 2 - cornerR));
    return dx * dx + dy * dy <= cornerR * cornerR;
  }

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      let r = 250, g = 249, b = 246, a = 255; // #FAF9F6 warm cream

      if (!insideRoundedRect(x, y)) {
        // Keep opaque warm cream for maskable compatibility while rounding soft tone
        r = 246; g = 236; b = 229;
      }

      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= outerR) {
        // Soft peach halo #FCECE6
        r = 252; g = 236; b = 230;
      }
      if (dist <= innerR) {
        // Warm terracotta badge #E07A5F
        r = 224; g = 122; b = 95;
      }

      // Cute sprout leaf on top
      const lx = x - (cx + width * 0.04);
      const ly = y - (cy - innerR - width * 0.05);
      if ((lx * lx) / ((width * 0.07) ** 2) + (ly * ly) / ((width * 0.035) ** 2) <= 1) {
        r = 129; g = 178; b = 154; // #81B29A sage green
      }

      // Cute smiling eyes & mouth
      const eyeY = cy - width * 0.03;
      const eyeOffset = width * 0.08;
      const eyeR = width * 0.025;
      const dLeftEye = Math.hypot(x - (cx - eyeOffset), y - eyeY);
      const dRightEye = Math.hypot(x - (cx + eyeOffset), y - eyeY);
      if (dLeftEye <= eyeR || dRightEye <= eyeR) {
        r = 255; g = 255; b = 255;
      }

      // Smile arc
      const sx = x - cx;
      const sy = y - (cy + width * 0.03);
      const sDist = Math.hypot(sx, sy);
      if (sy > 0 && Math.abs(sDist - width * 0.075) <= width * 0.015 && Math.abs(sx) <= width * 0.075) {
        r = 255; g = 255; b = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

createIconPng(180, path.resolve('public/icons/apple-touch-icon.png'));
createIconPng(192, path.resolve('public/icons/icon-192.png'));
createIconPng(512, path.resolve('public/icons/icon-512.png'));
console.log('Generated PWA icons successfully.');
