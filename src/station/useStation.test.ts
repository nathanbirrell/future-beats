// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CatalogueShow } from "./schedule";
import { useStation } from "./useStation";

const NOW = Date.UTC(2026, 5, 1);

const shows: CatalogueShow[] = ["a", "b", "c"].map((slug) => ({
  slug,
  title: `Show ${slug}`,
  publishedAt: "2020-01-01",
  duration: 60_000,
  artwork: null,
  soundcloud: `https://soundcloud.com/soulection/${slug}`,
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Serves the catalogue from a server whose clock reads `serverTime` */
const serve = (serverTime?: number) =>
  vi.stubGlobal("fetch", async () => {
    const headers = new Headers();
    if (serverTime) headers.set("date", new Date(serverTime).toUTCString());
    return new Response(JSON.stringify(shows), { headers });
  });

const render = async () => {
  const view = renderHook(() => useStation());
  await act(() => vi.advanceTimersByTimeAsync(0));
  return view;
};

test("puts a show on air with three up next", async () => {
  serve(NOW);
  const { result } = await render();

  expect(result.current.error).toBe(false);
  expect(result.current.slots).toHaveLength(4);
  const [onAir] = result.current.slots;
  expect(onAir.startsAt).toBeLessThanOrEqual(result.current.time);
  expect(onAir.endsAt).toBeGreaterThan(result.current.time);
});

test("moves on to the next show as time passes", async () => {
  serve(NOW);
  const { result } = await render();
  const [onAir, next] = result.current.slots;

  await act(() => vi.advanceTimersByTimeAsync(onAir.endsAt - NOW));
  expect(result.current.slots[0]).toEqual(next);
});

test.each([
  ["slow", 60_000],
  ["fast", -60_000],
])("corrects a %s device clock", async (_, error) => {
  serve(NOW + error);
  const { result } = await render();

  // Half a second is added because the header only has whole seconds
  expect(result.current.now() - Date.now()).toBe(error + 500);
  expect(result.current.time - Date.now()).toBe(error + 500);
});

test.each([
  ["within two seconds of the server", NOW + 1000],
  ["with no Date header from the server", undefined],
])("trusts a device clock %s", async (_, serverTime) => {
  serve(serverTime);
  const { result } = await render();
  expect(result.current.now()).toBe(Date.now());
});

test.each([
  ["an error status", async () => new Response("", { status: 404 })],
  ["a network failure", async () => Promise.reject(new Error("offline"))],
])("reports %s when loading the catalogue", async (_, fetch) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", fetch);
  const { result } = await render();

  expect(result.current.error).toBe(true);
  expect(result.current.slots).toEqual([]);
});
