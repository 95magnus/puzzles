import { describe, expect, it } from 'vitest';
import {
  MAX_LIVES,
  encode,
  isDone,
  isLocked,
  need,
  newGame,
  remaining,
  restore,
  strike,
  toggleMark,
} from '../../../src/games/sums/game';
import { lineCells } from '../../../src/games/sums/solver';
import { puzzle } from './helpers';

// 5x5; keep mask is a diagonal plus a few extras, so every line keeps at least one digit.
const digits = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7,
];
const keep: (0 | 1)[] = [
  1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
];
const p = puzzle(5, digits, keep);
const kept = keep.indexOf(1);
const dropped = keep.indexOf(0);
const droppedCells = keep.flatMap((k, i) => (k ? [] : [i]));

describe('newGame', () => {
  it('starts open with full lives', () => {
    const s = newGame(p);
    expect(s.cells.every((c) => c === 0)).toBe(true);
    expect(s.cells).toHaveLength(25);
    expect(s.lives).toBe(MAX_LIVES);
    expect(MAX_LIVES).toBe(3);
    expect(s.status).toBe('playing');
    expect(s.left).toBe(droppedCells.length);
  });
});

describe('strike', () => {
  it('strikes a non-solution cell', () => {
    const s = newGame(p);
    const left = s.left;
    expect(strike(s, dropped)).toBe('struck');
    expect(s.cells[dropped]).toBe(1);
    expect(s.left).toBe(left - 1);
  });

  it('locks a solution cell and costs a life', () => {
    const s = newGame(p);
    expect(strike(s, kept)).toBe('mistake');
    expect(s.cells[kept]).toBe(3);
    expect(s.lives).toBe(2);
    expect(s.status).toBe('playing');
  });

  it('loses on the third mistake and then ignores input', () => {
    const s = newGame(p);
    const keptCells = keep.flatMap((k, i) => (k ? [i] : []));
    for (let i = 0; i < 3; i++) strike(s, keptCells[i]);
    expect(s.status).toBe('lost');
    expect(s.lives).toBe(0);
    expect(strike(s, dropped)).toBe('ignored');
    expect(toggleMark(s, dropped)).toBe(false);
    expect(s.cells[dropped]).toBe(0);
  });

  it('wins on the last strike and then ignores input', () => {
    const s = newGame(p);
    for (const c of droppedCells) strike(s, c);
    expect(s.status).toBe('won');
    expect(s.left).toBe(0);
    expect(strike(s, kept)).toBe('ignored');
    expect(toggleMark(s, kept)).toBe(false);
    expect(s.cells[kept]).toBe(0);
    expect(s.lives).toBe(3);
  });

  it('ignores marked, struck and locked cells', () => {
    const s = newGame(p);
    toggleMark(s, dropped);
    expect(strike(s, dropped)).toBe('ignored');
    expect(s.cells[dropped]).toBe(2);
    const other = droppedCells[1];
    strike(s, other);
    expect(strike(s, other)).toBe('ignored');
    expect(s.cells[other]).toBe(1);
    strike(s, kept);
    const lives = s.lives;
    expect(strike(s, kept)).toBe('ignored');
    expect(s.lives).toBe(lives);
    expect(s.cells[kept]).toBe(3);
  });
});

describe('toggleMark', () => {
  it('toggles open and marked', () => {
    const s = newGame(p);
    expect(toggleMark(s, dropped)).toBe(true);
    expect(s.cells[dropped]).toBe(2);
    expect(toggleMark(s, dropped)).toBe(true);
    expect(s.cells[dropped]).toBe(0);
  });

  it('refuses struck and locked cells', () => {
    const s = newGame(p);
    strike(s, dropped);
    strike(s, kept);
    expect(toggleMark(s, dropped)).toBe(false);
    expect(toggleMark(s, kept)).toBe(false);
    expect(s.cells[dropped]).toBe(1);
    expect(s.cells[kept]).toBe(3);
  });
});

describe('a finished line', () => {
  // Row 0 keeps cells 0 and 3 and loses 1, 2 and 4. Column 3 (line 8) has target 5; cell 3 holds a 4.
  const finishRow0 = () => {
    const s = newGame(p);
    toggleMark(s, 0);
    toggleMark(s, 3);
    for (const c of [1, 2, 4]) strike(s, c);
    return s;
  };

  it('needs its wrong digits struck and its right digits circled, in either order', () => {
    const s = newGame(p);
    for (const c of [1, 2, 4]) strike(s, c);
    expect(isDone(s, 0)).toBe(false);
    expect(isLocked(s, 0)).toBe(false);
    toggleMark(s, 0);
    expect(isDone(s, 0)).toBe(false);
    toggleMark(s, 3);
    expect(isDone(s, 0)).toBe(true);

    const t = newGame(p);
    toggleMark(t, 0);
    toggleMark(t, 3);
    strike(t, 1);
    strike(t, 2);
    expect(isDone(t, 0)).toBe(false);
    strike(t, 4);
    expect(isDone(t, 0)).toBe(true);
  });

  it('counts a mistake as circled', () => {
    const s = newGame(p);
    expect(strike(s, 0)).toBe('mistake');
    toggleMark(s, 3);
    for (const c of [1, 2, 4]) strike(s, c);
    expect(isDone(s, 0)).toBe(true);
  });

  it('locks the digits left in it, and nothing else', () => {
    const s = finishRow0();
    expect(isLocked(s, 0)).toBe(true);
    expect(isLocked(s, 3)).toBe(true);
    expect(isLocked(s, 1)).toBe(false); // struck
    expect(isLocked(s, 5)).toBe(false); // another row and column
  });

  it('refuses to unmark its digits', () => {
    const s = finishRow0();
    expect(toggleMark(s, 0)).toBe(false);
    expect(toggleMark(s, 3)).toBe(false);
    expect(s.cells[0]).toBe(2);
    expect(s.cells[3]).toBe(2);
  });

  it('counts as finished everywhere once the board is won, circled or not', () => {
    const s = newGame(p);
    for (const c of droppedCells) strike(s, c);
    expect(s.status).toBe('won');
    for (let l = 0; l < 10; l++) expect(isDone(s, l)).toBe(true);
    expect(need(s, 0)).toBe(0);
  });

  it('survives a save and restore without changing the save format', () => {
    const s = finishRow0();
    expect(encode(s).slice(0, 5)).toBe('21121');
    const back = restore(p, encode(s), s.lives)!;
    expect(isDone(back, 0)).toBe(true);
    expect(toggleMark(back, 3)).toBe(false);
  });
});

describe('need', () => {
  const lines = lineCells(5);
  const inRow0 = (k: 0 | 1) => lines[0].filter((i) => keep[i] === k);

  it('starts at the target', () => {
    const s = newGame(p);
    for (let l = 0; l < 10; l++) expect(need(s, l)).toBe(p.targets[l]);
  });

  it('drops when a digit is marked and returns when it is unmarked', () => {
    const s = newGame(p);
    const c = inRow0(1)[0];
    toggleMark(s, c);
    expect(need(s, 0)).toBe(p.targets[0] - digits[c]);
    toggleMark(s, c);
    expect(need(s, 0)).toBe(p.targets[0]);
  });

  it('drops when a mistake locks a digit', () => {
    const s = newGame(p);
    const c = inRow0(1)[0];
    strike(s, c);
    expect(need(s, 0)).toBe(p.targets[0] - digits[c]);
  });

  it('is unchanged by a strike', () => {
    const s = newGame(p);
    strike(s, inRow0(0)[0]);
    expect(need(s, 0)).toBe(p.targets[0]);
  });

  it('can go negative', () => {
    const s = newGame(p);
    for (const c of lines[0]) toggleMark(s, c);
    const all = lines[0].reduce((a, c) => a + digits[c], 0);
    expect(need(s, 0)).toBe(p.targets[0] - all);
    expect(need(s, 0)).toBeLessThan(0);
  });
});

describe('remaining', () => {
  const lines = lineCells(5);
  const total = (l: number) => lines[l].reduce((a, c) => a + digits[c], 0);

  it('starts at line total minus target', () => {
    const s = newGame(p);
    for (let l = 0; l < 10; l++)
      expect(remaining(s, l)).toBe(total(l) - p.targets[l]);
  });

  it('drops by the struck digit', () => {
    const s = newGame(p);
    const before = remaining(s, 0);
    const c = lines[0].find((i) => !keep[i])!;
    strike(s, c);
    expect(remaining(s, 0)).toBe(before - digits[c]);
  });

  it('is 0 once the line is fully struck, and ignores mistakes', () => {
    const s = newGame(p);
    strike(s, kept);
    expect(remaining(s, 0)).toBe(total(0) - p.targets[0]);
    for (const c of lines[0]) if (!keep[c]) strike(s, c);
    expect(remaining(s, 0)).toBe(0);
  });
});

describe('encode / restore', () => {
  it('round-trips marks, strikes and a lock', () => {
    const s = newGame(p);
    toggleMark(s, droppedCells[0]);
    strike(s, droppedCells[1]);
    strike(s, kept);
    const str = encode(s);
    expect(str).toHaveLength(25);
    const r = restore(p, str, s.lives)!;
    expect(r).not.toBeNull();
    expect(r.cells).toEqual(s.cells);
    expect(r.lives).toBe(2);
    expect(r.left).toBe(s.left);
    expect(r.status).toBe('playing');
  });

  it('restores won and lost games', () => {
    const w = newGame(p);
    for (const c of droppedCells) strike(w, c);
    expect(restore(p, encode(w), 3)!.status).toBe('won');

    const l = newGame(p);
    keep.forEach((k, i) => k && l.status === 'playing' && strike(l, i));
    expect(restore(p, encode(l), 0)!.status).toBe('lost');
  });

  it('rejects bad saves', () => {
    const ok = encode(newGame(p)).split('');
    const with_ = (i: number, ch: string) => {
      const a = ok.slice();
      a[i] = ch;
      return a.join('');
    };
    expect(restore(p, '0'.repeat(24), 3)).toBeNull();
    expect(restore(p, '0'.repeat(26), 3)).toBeNull();
    expect(restore(p, with_(0, '4'), 3)).toBeNull();
    expect(restore(p, with_(kept, '1'), 3)).toBeNull();
    expect(restore(p, with_(dropped, '3'), 2)).toBeNull();
    expect(restore(p, ok.join(''), 4)).toBeNull();
    expect(restore(p, ok.join(''), -1)).toBeNull();
    expect(restore(p, ok.join(''), 1.5)).toBeNull();
    expect(restore(p, with_(kept, '3'), 3)).toBeNull();
  });
});
