import { PALETTE } from '../ui/palette';

const NS = 'http://www.w3.org/2000/svg';
const CELL = 16;

function s(tag: string, attrs: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  return e;
}

function frame(): SVGSVGElement {
  const svg = s('svg', { class: 'puzzle-preview', viewBox: '0 0 64 64', 'aria-hidden': 'true' }) as SVGSVGElement;
  svg.append(s('rect', { x: 0.5, y: 0.5, width: 63, height: 63, rx: 10, fill: 'rgba(255,255,255,.06)', stroke: 'rgba(255,255,255,.12)' }));
  return svg;
}

const at = (n: number) => n * CELL + CELL / 2;

/** 4×4 Flow board: two finished paths with their end dots. */
export function flowPreview(): SVGSVGElement {
  const svg = frame();
  for (const i of [1, 2, 3]) {
    svg.append(s('line', { x1: i * CELL, y1: 3, x2: i * CELL, y2: 61, stroke: 'rgba(255,255,255,.08)' }));
    svg.append(s('line', { x1: 3, y1: i * CELL, x2: 61, y2: i * CELL, stroke: 'rgba(255,255,255,.08)' }));
  }
  const paths: [string, [number, number], [number, number]][] = [
    [`M${at(0)} ${at(0)} H${at(3)} V${at(1)}`, [0, 0], [3, 1]],
    [`M${at(0)} ${at(3)} V${at(1)} H${at(2)}`, [0, 3], [2, 1]],
  ];
  paths.forEach(([d, a, b], i) => {
    const color = PALETTE[i + 1];
    svg.append(s('path', { d, fill: 'none', stroke: color, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.85 }));
    for (const [c, r] of [a, b]) svg.append(s('circle', { cx: at(c), cy: at(r), r: 5, fill: color }));
  });
  return svg;
}

/** 4×4 Mines corner: revealed numbers, hidden tiles and one flag. */
export function minesPreview(): SVGSVGElement {
  const svg = frame();
  // r = revealed, h = hidden, f = flagged; digits are revealed numbers.
  const layout = ['rr1h', 'r12h', '12fh', 'hhhh'];
  const colors: Record<string, string> = { '1': '#4cb0ff', '2': '#34e3a0' };
  layout.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const hidden = ch === 'h' || ch === 'f';
      svg.append(s('rect', { x: c * CELL + 2, y: r * CELL + 2, width: CELL - 4, height: CELL - 4, rx: 3, fill: hidden ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.25)' }));
      if (colors[ch]) {
        const t = s('text', { x: at(c), y: at(r) + 3.5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: colors[ch] });
        t.textContent = ch;
        svg.append(t);
      } else if (ch === 'f') {
        svg.append(s('path', { d: `M${at(c) - 2} ${at(r) - 4}v8`, stroke: '#eef0f7', 'stroke-width': 1.2, 'stroke-linecap': 'round' }));
        svg.append(s('path', { d: `M${at(c) - 1.5} ${at(r) - 4}l5 2-5 2z`, fill: '#ffd447' }));
      }
    });
  });
  return svg;
}

/** Tangle: four bent neon strokes, each ending in an arrowhead. */
export function tanglePreview(): SVGSVGElement {
  const svg = frame();
  // [path, arrowhead tip x, tip y, direction dx, dy]
  // Deliberately lopsided: no rotational symmetry, so the strokes never read as a pinwheel.
  const strokes: [string, number, number, number, number][] = [
    ['M10 13 H38 V23 H50', 50, 23, 1, 0],
    ['M12 52 V30 H24 V22', 24, 22, 0, -1],
    ['M22 40 H42 V50', 42, 50, 0, 1],
  ];
  strokes.forEach(([d, x, y, dx, dy], i) => {
    const color = PALETTE[i + 1];
    svg.append(s('path', { d, fill: 'none', stroke: color, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    // Arrowhead: triangle pointing along (dx, dy), tip at (x, y) pushed 3 further.
    const tx = x + dx * 3, ty = y + dy * 3;
    const bx = x - dx * 2, by = y - dy * 2;
    const px = -dy * 4, py = dx * 4;
    svg.append(s('path', { d: `M${tx} ${ty} L${bx + px} ${by + py} L${bx - px} ${by - py} Z`, fill: color }));
  });
  return svg;
}

/** Region id per cell (= PALETTE index); every region is orthogonally connected and the queens below are its only solution. */
export const QUEENS_PREVIEW_REGIONS: number[][] = [
  [0, 0, 1, 1, 1],
  [0, 2, 2, 3, 3],
  [0, 2, 3, 3, 4],
  [4, 2, 3, 4, 4],
  [4, 4, 4, 4, 4],
];

/** Queens: 5×5 board of tinted regions with thick region borders and five queens. */
export function queensPreview(): SVGSVGElement {
  const svg = frame();
  const N = 5, size = 12, o = 2; // 5 cells of 12 centred in the 64 frame
  const regions = QUEENS_PREVIEW_REGIONS;
  const queens = [[0, 2], [1, 0], [2, 3], [3, 1], [4, 4]];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      svg.append(s('rect', { x: o + 1 + c * size, y: o + 1 + r * size, width: size, height: size, fill: PALETTE[regions[r][c]], opacity: 0.4 }));
    }
  }
  // Thick borders only where neighbouring cells belong to different regions.
  const edge = (x1: number, y1: number, x2: number, y2: number) =>
    svg.append(s('line', { x1, y1, x2, y2, stroke: 'rgba(238,240,247,.85)', 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = o + 1 + c * size, y = o + 1 + r * size;
      if (c < N - 1 && regions[r][c] !== regions[r][c + 1]) edge(x + size, y, x + size, y + size);
      if (r < N - 1 && regions[r][c] !== regions[r + 1][c]) edge(x, y + size, x + size, y + size);
    }
  }
  svg.append(s('rect', { x: o + 1, y: o + 1, width: N * size, height: N * size, fill: 'none', stroke: 'rgba(238,240,247,.85)', 'stroke-width': 1.6 }));
  for (const [r, c] of queens) {
    const t = s('text', { x: o + 1 + c * size + size / 2, y: o + 1 + r * size + size / 2 + 4, 'text-anchor': 'middle', 'font-size': 11, fill: '#eef0f7' });
    t.textContent = '♛';
    svg.append(t);
  }
  return svg;
}

/** Patches: 5×5 board cut into six rounded rectangles, each with its area as the clue. */
export function patchesPreview(): SVGSVGElement {
  const svg = frame();
  const size = 12, o = 3; // 5 cells of 12 centred in the 64 frame
  // [row, col, height, width]: the six rectangles tile the board exactly.
  const rects: [number, number, number, number][] = [
    [0, 0, 2, 2], [0, 2, 1, 3], [1, 2, 2, 2], [1, 4, 2, 1], [2, 0, 3, 2], [3, 2, 2, 3],
  ];
  rects.forEach(([r, c, h, w], i) => {
    const x = o + c * size, y = o + r * size;
    svg.append(s('rect', { x: x + 0.75, y: y + 0.75, width: w * size - 1.5, height: h * size - 1.5, rx: 3, fill: PALETTE[i], opacity: 0.5 }));
    svg.append(s('rect', { x: x + 0.75, y: y + 0.75, width: w * size - 1.5, height: h * size - 1.5, rx: 3, fill: 'none', stroke: PALETTE[i], 'stroke-width': 1.2 }));
    const t = s('text', { x: x + size / 2, y: y + size / 2 + 3.5, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: '#eef0f7' });
    t.textContent = String(h * w);
    svg.append(t);
  });
  return svg;
}

/** 4×4 Balanced board part-way through: dots, rings and two edge clues. */
export function balancedPreview(): SVGSVGElement {
  const svg = frame();
  for (const i of [1, 2, 3]) {
    svg.append(s('line', { x1: i * CELL, y1: 3, x2: i * CELL, y2: 61, stroke: 'rgba(255,255,255,.08)' }));
    svg.append(s('line', { x1: 3, y1: i * CELL, x2: 61, y2: i * CELL, stroke: 'rgba(255,255,255,.08)' }));
  }
  // '.' cells are still empty.
  const rows = ['S.M.', 'MS..', '..SM', '.MS.'];
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const cx = at(c), cy = at(r);
    if (ch === 'S') svg.append(s('circle', { cx, cy, r: 4.6, fill: '#a99bff' }));
    if (ch === 'M') svg.append(s('circle', { cx, cy, r: 3.8, fill: 'none', stroke: '#4fd6c3', 'stroke-width': 1.8 }));
  }));
  // A '×' on the border between cells (0,0)–(1,0) and an '=' between (1,1)–(2,1).
  const badges: [number, number, string][] = [[at(0), CELL, '×'], [at(1), 2 * CELL, '=']];
  for (const [cx, cy, text] of badges) {
    svg.append(s('circle', { cx, cy, r: 4.2, fill: '#3a3650', stroke: 'rgba(255,255,255,.3)', 'stroke-width': 0.8 }));
    const t = s('text', { x: cx, y: cy + 2.6, 'text-anchor': 'middle', 'font-size': 7, 'font-weight': 700, fill: '#fff' });
    t.textContent = text;
    svg.append(t);
  }
  return svg;
}

/** Bridges: four numbered islands joined by two single bridges and one double, all satisfied. */
export function bridgesPreview(): SVGSVGElement {
  const svg = frame();
  // [x, y, number]: a square of islands; numbers match the bridges.
  const islands: [number, number, number][] = [[16, 16, 3], [48, 16, 1], [16, 48, 3], [48, 48, 1]];
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    svg.append(s('line', { x1, y1, x2, y2, stroke: 'rgba(238,240,247,.85)', 'stroke-width': 1.8, 'stroke-linecap': 'round' }));
  line(16, 16, 48, 16); // single, top
  line(14, 16, 14, 48); // double, left
  line(18, 16, 18, 48);
  line(16, 48, 48, 48); // single, bottom
  for (const [cx, cy, n] of islands) {
    svg.append(s('circle', { cx, cy, r: 8, fill: '#4fd6c3' }));
    const t = s('text', { x: cx, y: cy + 3.5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#10202a' });
    t.textContent = String(n);
    svg.append(t);
  }
  return svg;
}

/** Loop: a 4×4 board with a few clues and the finished loop round its middle four cells. */
export function loopPreview(): SVGSVGElement {
  const svg = frame();
  const o = 8, step = 12; // 5×5 dots, centred in the 64 frame
  const d = (n: number) => o + n * step;
  for (let r = 0; r <= 4; r++) {
    for (let c = 0; c <= 4; c++) svg.append(s('circle', { cx: d(c), cy: d(r), r: 1.1, fill: 'rgba(238,240,247,.5)' }));
  }
  // Dot-to-dot edges of the loop: [r1, c1, r2, c2].
  const edges: [number, number, number, number][] = [
    [1, 1, 1, 2], [1, 2, 1, 3], [3, 1, 3, 2], [3, 2, 3, 3],
    [1, 1, 2, 1], [2, 1, 3, 1], [1, 3, 2, 3], [2, 3, 3, 3],
  ];
  for (const [r1, c1, r2, c2] of edges) {
    svg.append(s('line', { x1: d(c1), y1: d(r1), x2: d(c2), y2: d(r2), stroke: '#4fd6c3', 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
  }
  // [row, col, number]
  const clues: [number, number, number][] = [[0, 0, 0], [0, 1, 1], [1, 1, 2], [2, 2, 2], [3, 2, 1]];
  for (const [r, c, n] of clues) {
    const t = s('text', { x: d(c) + step / 2, y: d(r) + step / 2 + 3.2, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: '#fff' });
    t.textContent = String(n);
    svg.append(t);
  }
  return svg;
}

/** Sums preview board: digits, the digits that stay (1), the struck digits (never kept ones) and the kept digits the player marked. */
export const SUMS_PREVIEW = {
  digits: ['3925', '7146', '5382', '2693'],
  keep: ['1010', '0110', '1001', '0110'],
  struck: ['0,1', '0,3', '1,0', '3,0', '3,3'], // "row,col"
  marked: ['0,0', '0,2', '1,2', '2,0'], // "row,col"; kept digits
};

/** What each target shows, rows first then columns: a check once every wrong digit in the line is struck and every right one marked, else its goal minus the marked digits. */
export function sumsPreviewTargets(): string[] {
  const { digits, keep, struck, marked } = SUMS_PREVIEW;
  const n = digits.length;
  const idx = Array.from({ length: n }, (_, i) => i);
  const line = (cells: [number, number][]) => {
    if (cells.every(([r, c]) => (keep[r][c] === '1' ? marked : struck).includes(`${r},${c}`))) return '✓';
    const goal = cells.reduce((t, [r, c]) => t + (keep[r][c] === '1' ? Number(digits[r][c]) : 0), 0);
    const need = goal - cells.reduce((t, [r, c]) => t + (marked.includes(`${r},${c}`) ? Number(digits[r][c]) : 0), 0);
    return need < 0 ? `−${-need}` : String(need);
  };
  return [
    ...idx.map(r => line(idx.map(c => [r, c] as [number, number]))),
    ...idx.map(c => line(idx.map(r => [r, c] as [number, number]))),
  ];
}

/** Sums: a 4x4 grid of digits whose row and column targets show the goal minus the marked digits, or a check; five digits are struck and four are marked, three of them locked in finished lines. */
export function sumsPreview(): SVGSVGElement {
  const svg = frame();
  const o = 4, step = 11.5; // target column/row at index 0, digits at 1..4
  const cx = (n: number) => o + n * step + step / 2;
  const cy = (n: number) => o + n * step + step / 2 + 3;
  const { digits } = SUMS_PREVIEW;
  const struck = new Set(SUMS_PREVIEW.struck);
  const targets = sumsPreviewTargets();
  const marked = new Set(SUMS_PREVIEW.marked);
  const label = (x: number, y: number, text: string, fill: string, size: number) => {
    const t = s('text', { x, y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill });
    t.textContent = text;
    svg.append(t);
  };
  const target = (x: number, y: number, t: string) => label(x, y, t, t === '✓' ? '#5dcaa5' : t.startsWith('−') ? '#ff5c7a' : '#eef0f7', 8);
  targets.slice(0, 4).forEach((t, r) => target(cx(0), cy(r + 1), t));
  targets.slice(4).forEach((t, c) => target(cx(c + 1), cy(0), t));
  digits.forEach((row, r) => [...row].forEach((ch, c) => {
    const x = cx(c + 1), y = cy(r + 1);
    if (struck.has(`${r},${c}`)) {
      svg.append(s('rect', { x: x - step / 2 + 1, y: y - step / 2 - 2, width: step - 2, height: step - 2, rx: 2.5, fill: 'rgba(255,255,255,.06)' }));
      label(x, y, ch, 'rgba(238,240,247,.3)', 8);
      svg.append(s('line', { x1: x - 3.5, y1: y - 1.5, x2: x + 3.5, y2: y - 1.5, stroke: '#ef9f27', 'stroke-width': 1.3, 'stroke-linecap': 'round' }));
    } else {
      const locked = targets[r] === '✓' || targets[4 + c] === '✓';
      if (marked.has(`${r},${c}`)) svg.append(s('circle', locked
        ? { cx: x, cy: y - 3, r: step / 2 - 1, fill: 'none', stroke: '#5dcaa5', 'stroke-width': 1 }
        : { cx: x, cy: y - 3, r: step / 2 - 1, fill: 'none', stroke: 'rgba(238,240,247,.6)', 'stroke-width': 1, 'stroke-dasharray': '1.6 1.2' }));
      label(x, y, ch, '#eef0f7', 8);
    }
  }));
  return svg;
}
