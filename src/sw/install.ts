type Fetch = (request: Request) => Promise<Response>;

/**
 * Downloads every precached path and stores it under its clean URL. `sizes` maps each path to its
 * size in bytes in the build. The `?v=` query skips both the HTTP cache and the GitHub Pages CDN,
 * which can still serve the previous deploy's pages for a few minutes after a deploy. Every file
 * must arrive, unredirected (a redirected response can't answer a navigation) and at its built size
 * (a broken deploy once served files as 200 OK with an empty body), before anything is stored, so a
 * failed install leaves no half-filled cache and the previous worker keeps serving.
 */
export async function fillCache(cache: Pick<Cache, 'put'>, sizes: Readonly<Record<string, number>>, scope: string, version: string, fetchFn: Fetch): Promise<void> {
  const responses = await Promise.all(
    Object.entries(sizes).map(async ([path, size]) => {
      const url = new URL(path, scope);
      const bust = new URL(url);
      bust.searchParams.set('v', version);
      const res = await fetchFn(new Request(bust, { cache: 'reload' }));
      if (!res.ok || res.redirected) throw new Error(`precache failed for ${path}: ${res.status}${res.redirected ? ' (redirected)' : ''}`);
      const got = (await res.clone().arrayBuffer()).byteLength;
      if (got !== size) throw new Error(`precache failed for ${path}: ${got} bytes, expected ${size}`);
      return [url.href, res] as const;
    }),
  );
  await Promise.all(responses.map(([url, res]) => cache.put(url, res)));
}
