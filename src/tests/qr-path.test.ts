import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { qrPath } from '../lib/qr-path';

const EIGHTH = 8;

/** Paints the straight rectangles of the path, and the corner squares as the plain ones they stand for. */
function paint(text: string) {
  const { path, size } = qrPath(text);
  const side = (size + 8) * EIGHTH;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  const fill = (x: number, y: number, width: number, height: number, shade: number) => {
    for (let row = (y + 4) * EIGHTH; row < (y + 4 + height) * EIGHTH; row += 1) {
      for (let column = (x + 4) * EIGHTH; column < (x + 4 + width) * EIGHTH; column += 1) pixels.fill(shade, (row * side + column) * 4, (row * side + column) * 4 + 3);
    }
  };
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) fill(+x, +y, +width, 1, 0);
  for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) { fill(x, y, 7, 7, 0); fill(x + 1, y + 1, 5, 5, 255); fill(x + 2, y + 2, 3, 3, 0); }
  return jsQR(pixels, side, side)?.data;
}

describe('setup QR code', () => {
  it('reads back exactly what it was given', () => {
    const uri = 'otpauth://totp/Garabandal%20Admin:admin%40example.test?algorithm=SHA1&digits=6&issuer=Garabandal%20Admin&period=30&secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    expect(paint(uri)).toBe(uri);
  });
});
