import { mulberry32, randInt, seedFromString, shuffle, type Rng } from '../../core/rng';
import { analyze } from './solver';
import { DIRS, type Arrow, type Dir, type Level, type LevelSpec, type PresetId } from './types';

export const PRESETS: Record<PresetId, LevelSpec & { label: string }> = {
  medium: { cols: 20, rows: 20, maxLen: 10, blockBias: 1, label: 'Medium' },
  // Hard (the daily) fits a phone: 24 cells at the board's 12 px minimum fit a 360 px-wide screen.
  hard: { cols: 24, rows: 24, maxLen: 10, blockBias: 4, label: 'Hard' },
  huge: { cols: 32, rows: 32, maxLen: 12, blockBias: 4, label: 'Huge' },
};

export const DAILY_PRESET: PresetId = 'hard';

/** Palette size; colours are indices into `PALETTE` (src/ui/palette.ts). */
const COLORS = 9;
/** Sub-seeds tried by the quality gate. */
const TRIES = 8;
const MIN_FILL = 0.95;
const MAX_FREE = 0.2;
const GAP_PASSES = 6;
/** Chance a body keeps going straight when it could also turn. */
const STRAIGHT = 0.3;
/** Longest straight run of cells in a body, head and neck included. */
const MAX_RUN = 4;
/** Shortest drawn length, and the shortest body phase 1 keeps when one gets boxed in early. */
const MIN_DRAW = 5;
const MIN_KEEP = 4;
/** Chance to accept a head beside a same-facing head when no other direction is free. */
const PARALLEL_OK = 0.25;
/** Arrows this short or shorter get merged into a neighbour after gap fill, where the solver allows it. */
const SHORT = 3;
const MERGE_PASSES = 3;

export function tangleDailySeed(isoDate: string): number {
  return seedFromString('tangle-daily:' + isoDate);
}

/** Covered cells / all cells. */
export function fillRatio(level: Level): number {
  let covered = 0;
  for (const a of level.arrows) covered += a.cells.length;
  return covered / (level.cols * level.rows);
}

/**
 * Deterministic per `(spec, seed)`. Builds a solvable level by reverse construction, then
 * densifies it with solver-checked gap filling. For biased specs a quality gate retries with
 * `seed + 1 … seed + 7` until the board is dense and few arrows start free, else keeps the best.
 */
export function generateLevel(spec: LevelSpec, seed: number): Level {
  if (spec.cols < 4 || spec.rows < 4) {
    throw new RangeError(`a ${spec.cols}×${spec.rows} board is too small`);
  }
  let best: Level | null = null;
  let bestFill = -1;
  let bestFree = Infinity;
  for (let k = 0; k < TRIES; k++) {
    const level = attempt(spec, mulberry32(seed + k));
    if (spec.blockBias === 1) return level;
    const fill = fillRatio(level);
    const free = analyze(level)!.initiallyFree;
    if (fill >= MIN_FILL && free <= MAX_FREE * level.arrows.length) return level;
    if (fill > bestFill || (fill === bestFill && free < bestFree)) {
      best = level;
      bestFill = fill;
      bestFree = free;
    }
  }
  return best!;
}

/** True if `cell` lies on the exit line of an arrow with head `head` facing `dir`. */
function onLine(cols: number, head: number, dir: Dir, cell: number): boolean {
  const hc = head % cols;
  const hr = Math.floor(head / cols);
  const c = cell % cols;
  const r = Math.floor(cell / cols);
  switch (dir) {
    case 0:
      return c === hc && r < hr;
    case 1:
      return r === hr && c > hc;
    case 2:
      return c === hc && r > hr;
    default:
      return r === hr && c < hc;
  }
}

/** Longest run of cells in a straight line along a body. */
function longestRun(cells: number[]): number {
  let best = Math.min(cells.length, 2);
  let run = 2;
  for (let i = 2; i < cells.length; i++) {
    run = cells[i] - cells[i - 1] === cells[i - 1] - cells[i - 2] ? run + 1 : 2;
    best = Math.max(best, run);
  }
  return best;
}

function attempt(spec: LevelSpec, rng: Rng): Level {
  const { cols, rows, maxLen, blockBias } = spec;
  const n = cols * rows;
  const arrows: Arrow[] = [];
  const level: Level = { cols, rows, arrows };
  const occ = new Int32Array(n).fill(-1);
  /** Arrows whose exit line passes through each cell. */
  const lines: number[][] = Array.from({ length: n }, () => []);
  /** Empty cells with O(1) removal. */
  const empty: number[] = Array.from({ length: n }, (_, i) => i);
  const pos = Int32Array.from(empty);
  const stamp = new Int32Array(n + 1);
  let stampGen = 0;

  const neighbour = (cell: number, d: number): number => {
    const c = (cell % cols) + DIRS[d][0];
    const r = Math.floor(cell / cols) + DIRS[d][1];
    return c >= 0 && c < cols && r >= 0 && r < rows ? r * cols + c : -1;
  };

  const lineOf = (head: number, dir: Dir): number[] => {
    const out: number[] = [];
    for (let cell = neighbour(head, dir); cell >= 0; cell = neighbour(cell, dir)) out.push(cell);
    return out;
  };

  const take = (cell: number) => {
    const p = pos[cell];
    const last = empty.pop()!;
    if (last !== cell) {
      empty[p] = last;
      pos[last] = p;
    }
  };

  const pickColor = (cells: number[], self: number): number => {
    const clash = (color: number) =>
      cells.some((cell) =>
        DIRS.some((_, d) => {
          const nb = neighbour(cell, d);
          const j = nb >= 0 ? occ[nb] : -1;
          return j >= 0 && j !== self && arrows[j].color === color;
        }),
      );
    const color = randInt(rng, COLORS);
    return clash(color) ? randInt(rng, COLORS) : color;
  };

  /** Adds an arrow whose cells are already validated; returns its index. */
  const commit = (cells: number[], dir: Dir): number => {
    const i = arrows.length;
    for (const cell of cells) {
      occ[cell] = i;
      take(cell);
    }
    arrows.push({ cells, dir, color: pickColor(cells, i) });
    for (const cell of lineOf(cells[cells.length - 1], dir)) lines[cell].push(i);
    return i;
  };

  /** Whether a head at `head` facing `dir` would sit beside another head facing the same way. */
  const parallel = (head: number, dir: Dir): boolean =>
    [(dir + 1) % 4, (dir + 3) % 4].some((d) => {
      const nb = neighbour(head, d);
      const j = nb >= 0 ? occ[nb] : -1;
      return j >= 0 && arrows[j].dir === dir && arrows[j].cells[arrows[j].cells.length - 1] === nb;
    });

  /** A head facing a free direction, preferring one that doesn't line up with a neighbour's. */
  const pickDir = (head: number): Dir | null => {
    let fallback: Dir | null = null;
    for (const dir of shuffle(rng, [0, 1, 2, 3] as Dir[])) {
      const neck = neighbour(head, (dir + 2) % 4);
      if (neck < 0 || occ[neck] >= 0 || lineOf(head, dir).some((cell) => occ[cell] >= 0)) continue;
      if (!parallel(head, dir)) return dir;
      fallback ??= dir;
    }
    return fallback !== null && rng() < PARALLEL_OK ? fallback : null;
  };

  const drawCandidate = (): { cells: number[]; dir: Dir } | null => {
    const head = empty[randInt(rng, empty.length)];
    const dir = pickDir(head);
    if (dir === null) return null;
    const line = lineOf(head, dir);
    const len = MIN_DRAW + randInt(rng, maxLen - MIN_DRAW + 1);
    const body = [head, neighbour(head, (dir + 2) % 4)];
    let step = (dir + 2) % 4;
    let run = 2;
    while (body.length < len) {
      const tip = body[body.length - 1];
      const options: number[] = [];
      for (let d = 0; d < 4; d++) {
        const nb = neighbour(tip, d);
        if (nb < 0 || occ[nb] >= 0 || body.includes(nb) || line.includes(nb)) continue;
        options.push(d);
      }
      // A straight run stops at MAX_RUN cells: the body turns, or ends if it can't.
      const turns = options.filter((d) => d !== step);
      const straight = options.length > turns.length && run < MAX_RUN;
      if (!straight && turns.length === 0) break;
      const next = straight && (turns.length === 0 || rng() < STRAIGHT) ? step : turns[randInt(rng, turns.length)];
      run = next === step ? run + 1 : 2;
      step = next;
      body.push(neighbour(tip, step));
    }
    if (body.length < MIN_KEEP) return null;
    return { cells: body.reverse(), dir };
  };

  const crossings = (cells: number[]): number => {
    stampGen++;
    let count = 0;
    for (const cell of cells) {
      for (const j of lines[cell]) {
        if (stamp[j] !== stampGen) {
          stamp[j] = stampGen;
          count++;
        }
      }
    }
    return count;
  };

  // Phase 1: reverse construction. Each arrow's exit line is clear of earlier arrows, so
  // removing arrows in reverse placement order always works.
  let fails = 0;
  while (fails < 30 * cols && empty.length > 0) {
    let best: { cells: number[]; dir: Dir } | null = null;
    let bestCross = -1;
    for (let k = 0; k < blockBias; k++) {
      const cand = drawCandidate();
      if (!cand) continue;
      const cross = blockBias > 1 ? crossings(cand.cells) : 0;
      if (cross > bestCross) {
        best = cand;
        bestCross = cross;
      }
    }
    if (!best) {
      fails++;
      continue;
    }
    fails = 0;
    commit(best.cells, best.dir);
  }

  // Phase 2: gap fill. A change that puts no new cell on any exit line, or adds an arrow
  // with a clear exit line, cannot close a cycle, so the solver only runs otherwise.
  for (let pass = 0; pass < GAP_PASSES; pass++) {
    let changed = false;
    const cells = shuffle(rng, empty.slice());
    for (const c of cells) {
      if (occ[c] >= 0) continue;
      if (extendTail(c) || addPair(c)) changed = true;
    }
    if (!changed) break;
  }

  // Phase 3: merge short arrows into a neighbour, end to tail, so the board has fewer stubs.
  // The keeper's head and exit line don't move, but it now blocks what the absorbed arrow did,
  // so every merge is solver-checked.
  const dead = new Set<Arrow>();
  for (let pass = 0; pass < MERGE_PASSES; pass++) {
    let changed = false;
    for (const s of shuffle(rng, arrows.filter((a) => a.cells.length <= SHORT))) {
      if (!dead.has(s) && s.cells.length <= SHORT && merge(s)) changed = true;
    }
    if (!changed) break;
  }
  return level;

  /** Merges `s` with a neighbour, either way round; true when one merge passed the solver. */
  function merge(s: Arrow): boolean {
    const options: [keeper: Arrow, absorbed: Arrow, body: number[]][] = [];
    const at = (cell: number) => (cell >= 0 && occ[cell] >= 0 ? arrows[occ[cell]] : null);
    /** `b`'s cells ordered to end at `end`, or null when `end` isn't one of its ends. */
    const toward = (b: Arrow, end: number) =>
      b.cells[b.cells.length - 1] === end ? b.cells : b.cells[0] === end ? [...b.cells].reverse() : null;
    for (const end of [s.cells[0], s.cells[s.cells.length - 1]]) {
      for (let d = 0; d < 4; d++) {
        const a = at(neighbour(end, d));
        if (a && a !== s && a.cells[0] === neighbour(end, d)) options.push([a, s, toward(s, end)!]);
      }
    }
    for (let d = 0; d < 4; d++) {
      const nb = neighbour(s.cells[0], d);
      const b = at(nb);
      const body = b && b !== s ? toward(b, nb) : null;
      if (b && body) options.push([s, b, body]);
    }
    for (const [keeper, absorbed, body] of shuffle(rng, options)) {
      const cells = body.concat(keeper.cells);
      const head = cells[cells.length - 1];
      if (cells.length > maxLen || longestRun(cells) > MAX_RUN) continue;
      if (body.some((cell) => onLine(cols, head, keeper.dir, cell))) continue;
      const old = keeper.cells;
      const k = arrows.indexOf(absorbed);
      keeper.cells = cells;
      arrows.splice(k, 1);
      if (analyze(level)) {
        dead.add(absorbed);
        occ.fill(-1);
        arrows.forEach((a, i) => {
          for (const cell of a.cells) occ[cell] = i;
        });
        keeper.color = pickColor(cells, arrows.indexOf(keeper));
        return true;
      }
      keeper.cells = old;
      arrows.splice(k, 0, absorbed);
    }
    return false;
  }

  function extendTail(c: number): boolean {
    for (let d = 0; d < 4; d++) {
      const nb = neighbour(c, d);
      if (nb < 0) continue;
      const j = occ[nb];
      if (j < 0) continue;
      const a = arrows[j];
      if (a.cells[0] !== nb || onLine(cols, a.cells[a.cells.length - 1], a.dir, c)) continue;
      if (a.cells.length >= maxLen || longestRun([c, ...a.cells.slice(0, MAX_RUN)]) > MAX_RUN) continue;
      a.cells.unshift(c);
      occ[c] = j;
      if (lines[c].length === 0 || analyze(level)) {
        take(c);
        return true;
      }
      a.cells.shift();
      occ[c] = -1;
    }
    return false;
  }

  function addPair(c: number): boolean {
    for (let d = 0; d < 4; d++) {
      const nb = neighbour(c, d);
      if (nb < 0 || occ[nb] >= 0) continue;
      // (tail, head) = (c, nb) points along d; (nb, c) points the other way.
      for (const [tail, head, dir] of [
        [c, nb, d],
        [nb, c, (d + 2) % 4],
      ] as [number, number, Dir][]) {
        if (parallel(head, dir) && rng() >= PARALLEL_OK) continue;
        const i = arrows.length;
        const line = lineOf(head, dir);
        const safe =
          (lines[tail].length === 0 && lines[head].length === 0) || line.every((cell) => occ[cell] < 0);
        arrows.push({ cells: [tail, head], dir, color: 0 });
        occ[tail] = i;
        occ[head] = i;
        if (safe || analyze(level)) {
          arrows.pop();
          occ[tail] = -1;
          occ[head] = -1;
          commit([tail, head], dir);
          return true;
        }
        arrows.pop();
        occ[tail] = -1;
        occ[head] = -1;
      }
    }
    return false;
  }
}
