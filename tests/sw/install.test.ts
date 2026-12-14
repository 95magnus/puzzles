import { expect, test } from 'vitest';
import { fillCache } from '../../src/sw/install';

const scope = 'https://puzzles.solhaug.dev/';

function fakeCache() {
  const stored = new Map<string, Response>();
  return { stored, cache: { put: async (url: RequestInfo | URL, res: Response) => void stored.set(url instanceof Request ? url.url : url.toString(), res) } };
}

test('fetches with a version query that skips the HTTP cache, and stores under the clean URL', async () => {
  const { stored, cache } = fakeCache();
  const fetched: Request[] = [];
  await fillCache(cache, { 'index.html': 2, 'assets/a.js': 2 }, scope, 'abc123', async (req) => {
    fetched.push(req);
    return new Response('ok');
  });
  expect(fetched.map((r) => r.url)).toEqual([`${scope}index.html?v=abc123`, `${scope}assets/a.js?v=abc123`]);
  expect(fetched.every((r) => r.cache === 'reload')).toBe(true);
  expect([...stored.keys()]).toEqual([`${scope}index.html`, `${scope}assets/a.js`]);
});

test('stores nothing when any file fails', async () => {
  const { stored, cache } = fakeCache();
  const run = fillCache(cache, { 'index.html': 2, 'flow.html': 2 }, scope, 'v', async (req) =>
    req.url.includes('flow') ? new Response('missing', { status: 404 }) : new Response('ok'),
  );
  await expect(run).rejects.toThrow('flow.html');
  expect(stored.size).toBe(0);
});

test('refuses redirected responses', async () => {
  const { stored, cache } = fakeCache();
  const redirected = new Response('ok');
  Object.defineProperty(redirected, 'redirected', { value: true });
  await expect(fillCache(cache, { 'index.html': 2 }, scope, 'v', async () => redirected)).rejects.toThrow('index.html');
  expect(stored.size).toBe(0);
});

// A broken GitHub Pages deploy once served files as 200 OK with an empty body; caching those
// would keep the site broken for every visitor until the next service worker.
test('refuses an empty body and stores nothing', async () => {
  const { stored, cache } = fakeCache();
  const run = fillCache(cache, { 'index.html': 2, 'assets/a.js': 15 }, scope, 'v', async (req) =>
    new Response(req.url.includes('a.js') ? '' : 'ok'),
  );
  await expect(run).rejects.toThrow('assets/a.js');
  expect(stored.size).toBe(0);
});

test('refuses a truncated body', async () => {
  const { stored, cache } = fakeCache();
  await expect(fillCache(cache, { 'index.html': 17 }, scope, 'v', async () => new Response('<html>'))).rejects.toThrow('index.html');
  expect(stored.size).toBe(0);
});

test('counts bytes, not characters, and stores a readable body', async () => {
  const { stored, cache } = fakeCache();
  await fillCache(cache, { 'index.html': 3 }, scope, 'v', async () => new Response('×x'));
  expect(await stored.get(`${scope}index.html`)!.text()).toBe('×x');
});
