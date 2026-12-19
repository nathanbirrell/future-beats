import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { fetchWithRetry, readShows } from "./fetch.ts";

const answer = (...statuses: number[]) => {
  const fetch = vi.fn();
  for (const status of statuses)
    fetch.mockResolvedValueOnce(new Response("[]", { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("a failed request is retried, waiting longer each time", async () => {
  answer(500, 503, 200);
  const waits: number[] = [];
  const response = await fetchWithRetry("https://a", undefined, async (ms) => {
    waits.push(ms);
  });
  assert.equal(response.status, 200);
  assert.deepEqual(waits, [5000, 10000]);
});

test("it gives up after four attempts", async () => {
  const fetch = answer(500, 500, 500, 500);
  await assert.rejects(
    fetchWithRetry("https://a", undefined, async () => {}),
    /HTTP 500 for https:\/\/a/,
  );
  assert.equal(fetch.mock.calls.length, 4);
});

test("a caller can accept a response that isn't ok", async () => {
  answer(404);
  const response = await fetchWithRetry("https://a", (r) => r.status === 404);
  assert.equal(response.status, 404);
});

test("shows are read with the key, and only published ones", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://db");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-key");
  const fetch = answer(200);
  assert.deepEqual(await readShows({ select: "slug" }), []);
  const [url, init] = fetch.mock.calls[0];
  assert.equal(new URL(url).searchParams.get("state"), "eq.published");
  assert.equal(new URL(url).searchParams.get("select"), "slug");
  assert.deepEqual(init, { headers: { apikey: "test-key" } });
});
