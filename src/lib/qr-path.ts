import { create } from 'qrcode';

const EYE = 7;

/**
 * A QR code as one SVG path in module units, with soft corners.
 * The dots stay square and touching: round ones look nicer but some readers miss them.
 * Drawn here, so the secret it carries never leaves the page.
 */
export function qrPath(text: string): { path: string; size: number } {
  const { modules } = create(text, { errorCorrectionLevel: 'L' });
  const { size } = modules;
  const inEye = (row: number, column: number) =>
    (row < EYE && (column < EYE || column >= size - EYE)) || (row >= size - EYE && column < EYE);

  let path = '';
  for (let row = 0; row < size; row += 1) {
    // Neighbours in a row are one rectangle, so no hairline shows between them.
    for (let column = 0; column < size; column += 1) {
      const start = column;
      while (column < size && modules.get(row, column) && !inEye(row, column)) column += 1;
      if (column > start) path += `M${start} ${row}h${column - start}v1h${start - column}z`;
    }
  }
  // The even-odd rule turns the second rectangle into the white ring.
  const square = (x: number, y: number, side: number, radius: number) => {
    const edge = side - 2 * radius;
    const corner = (dx: number, dy: number) => `a${radius} ${radius} 0 0 1 ${dx} ${dy}`;
    return `M${x + radius} ${y}h${edge}${corner(radius, radius)}v${edge}${corner(-radius, radius)}h${-edge}${corner(-radius, -radius)}v${-edge}${corner(radius, -radius)}z`;
  };
  for (const [x, y] of [[0, 0], [size - EYE, 0], [0, size - EYE]]) {
    path += square(x, y, 7, 1.6) + square(x + 1, y + 1, 5, 0.9) + square(x + 2, y + 2, 3, 0.7);
  }
  return { path, size };
}
