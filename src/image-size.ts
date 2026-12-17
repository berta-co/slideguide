/**
 * An image's size in pixels, read from its header: PNG, JPEG, GIF, WebP and AVIF. (Bun.Image cannot read AVIF on every machine,
 * and older Buns do not have it.) Undefined for anything else, such as SVG.
 */
export function imageSize(bytes: Uint8Array): [number, number] | undefined {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const is = (at: number, text: string) => b.toString("latin1", at, at + text.length) === text;
  if (b.length >= 24 && is(1, "PNG")) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length >= 10 && is(0, "GIF8")) return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length >= 30 && is(0, "RIFF") && is(8, "WEBP")) {
    if (is(12, "VP8 ")) return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (is(12, "VP8L")) {
      const bits = b.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    if (is(12, "VP8X")) return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    // Walk the segments to the frame header (SOF0..SOF15, which skips C4, C8 and CC: not frames).
    for (let at = 2; at + 9 < b.length && b[at] === 0xff; ) {
      const marker = b[at + 1]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
      at += 2 + b.readUInt16BE(at + 2);
    }
  }
  if (is(4, "ftyp")) {
    // AVIF: the "ispe" properties give sizes; the largest is the picture (others are thumbnails).
    let size: [number, number] | undefined;
    for (let at = b.indexOf("ispe"); at >= 0 && at + 16 <= b.length; at = b.indexOf("ispe", at + 4)) {
      const [w, h] = [b.readUInt32BE(at + 8), b.readUInt32BE(at + 12)];
      if (!size || w * h > size[0] * size[1]) size = [w, h];
    }
    return size;
  }
}
