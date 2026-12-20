// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Slot } from "./schedule";

const START = Date.UTC(2026, 5, 1);
const HOUR = 60 * 60 * 1000;

const slot = (slug: string, startsAt: number): Slot => ({
  startsAt,
  endsAt: startsAt + HOUR,
  show: {
    slug,
    title: `Show ${slug}`,
    publishedAt: "2020-01-01",
    duration: HOUR,
    artwork: null,
    soundcloud: `https://soundcloud.com/soulection/${slug}`,
  },
});

const first = slot("one", START);
const second = slot("two", first.endsAt);

/** Stands in for SoundCloud's widget: records calls and lets a test emit events */
const fakeSoundCloud = () => {
  const handlers: Record<string, (event?: unknown) => void> = {};
  const widget = {
    position: 0,
    bind: (name: string, handler: (event?: unknown) => void) => {
      handlers[name] = handler;
    },
    getPosition: (callback: (position: number) => void) =>
      callback(widget.position),
    play: vi.fn(),
    pause: vi.fn(),
    seekTo: vi.fn(),
    load: vi.fn(),
  };
  const Events = {
    READY: "ready",
    PLAY: "play",
    PAUSE: "pause",
    PLAY_PROGRESS: "progress",
  };
  const SC = { Widget: Object.assign(() => widget, { Events }) };
  const emit = (name: keyof typeof Events, event?: unknown) =>
    act(() => handlers[Events[name]](event));

  return { SC, widget, emit };
};

let scripts: HTMLScriptElement[];
let soundcloud: ReturnType<typeof fakeSoundCloud>;

beforeEach(() => {
  vi.useFakeTimers();
  // Ten minutes into the first show
  vi.setSystemTime(START + 10 * 60 * 1000);
  // The hook caches the SoundCloud API at module level
  vi.resetModules();

  soundcloud = fakeSoundCloud();
  scripts = [];
  vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
    scripts.push(node as HTMLScriptElement);
    return node;
  });
});

afterEach(() => {
  cleanup();
  delete (window as any).SC;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const render = async () => {
  const { useLivePlayer } = await import("./useLivePlayer");
  const iframe = { current: document.createElement("iframe") };
  const view = renderHook(
    (onAir: Slot) => useLivePlayer(iframe, onAir, Date.now),
    { initialProps: first },
  );
  return { ...view, iframe: iframe.current };
};

const loadScript = () =>
  act(async () => {
    (window as any).SC = soundcloud.SC;
    scripts.at(-1)!.onload!(new Event("load"));
  });

/** Loaded, tuned in and playing in step with the broadcast */
const renderLive = async () => {
  const view = await render();
  await loadScript();
  await soundcloud.emit("READY");
  act(() => view.result.current.tuneIn());
  await soundcloud.emit("PLAY");
  soundcloud.widget.seekTo.mockClear();
  soundcloud.widget.play.mockClear();
  return view;
};

const livePosition = (onAir = first) => Date.now() - onAir.startsAt;

describe("tuning in", () => {
  test("starts on load where the browser allows it", async () => {
    const { result } = await render();
    await loadScript();
    await soundcloud.emit("READY");
    expect(soundcloud.widget.play).toHaveBeenCalledTimes(1);
    // Nothing to show until audio starts, in case the browser refuses
    expect(result.current.status).toBe("off");

    await soundcloud.emit("PLAY");
    expect(result.current.status).toBe("live");
    expect(soundcloud.widget.seekTo).toHaveBeenCalledWith(livePosition());
  });

  test("is not ready until the widget is", async () => {
    const { result, iframe } = await render();
    expect(iframe.src).toContain(encodeURIComponent(first.show.soundcloud));

    await loadScript();
    expect(result.current.ready).toBe(false);

    await soundcloud.emit("READY");
    expect(result.current.ready).toBe(true);
    expect(result.current.status).toBe("off");
  });

  test("plays, then seeks to the live position", async () => {
    const { result } = await render();
    await loadScript();
    await soundcloud.emit("READY");

    act(() => result.current.tuneIn());
    expect(soundcloud.widget.play).toHaveBeenCalled();
    expect(result.current.status).toBe("tuning");

    await soundcloud.emit("PLAY");
    expect(result.current.status).toBe("live");
    expect(soundcloud.widget.seekTo).toHaveBeenCalledWith(livePosition());
  });

  test("is blocked after six seconds without audio", async () => {
    const { result } = await render();
    await loadScript();
    await soundcloud.emit("READY");
    act(() => result.current.tuneIn());

    act(() => vi.advanceTimersByTime(5999));
    expect(result.current.status).toBe("tuning");
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.status).toBe("blocked");

    // The listener pressed play on the widget itself
    await soundcloud.emit("PLAY");
    expect(result.current.status).toBe("live");
  });

  test("is blocked if the SoundCloud script fails, and retries at the next show", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result, rerender } = await render();

    await act(async () => {
      scripts[0].onerror!(new Event("error"));
    });
    expect(result.current.status).toBe("blocked");

    rerender(second);
    expect(scripts).toHaveLength(2);
    await loadScript();
    await soundcloud.emit("READY");
    expect(result.current.ready).toBe(true);
  });
});

describe("staying in step", () => {
  test("leaves small drift alone and corrects large drift", async () => {
    await renderLive();
    act(() => vi.advanceTimersByTime(10_000));

    soundcloud.widget.position = livePosition() - 7999;
    await soundcloud.emit("PLAY_PROGRESS");
    expect(soundcloud.widget.seekTo).not.toHaveBeenCalled();

    soundcloud.widget.position = livePosition() - 8000;
    await soundcloud.emit("PLAY_PROGRESS");
    expect(soundcloud.widget.seekTo).toHaveBeenCalledWith(livePosition());
  });

  test("gives a seek time to buffer before seeking again", async () => {
    await renderLive();
    soundcloud.widget.position = 0;

    act(() => vi.advanceTimersByTime(9999));
    await soundcloud.emit("PLAY_PROGRESS");
    expect(soundcloud.widget.seekTo).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    await soundcloud.emit("PLAY_PROGRESS");
    expect(soundcloud.widget.seekTo).toHaveBeenCalledTimes(1);
  });
});

describe("pausing", () => {
  test("tuning out pauses the widget and stops syncing", async () => {
    const { result } = await renderLive();

    act(() => result.current.tuneOut());
    expect(soundcloud.widget.pause).toHaveBeenCalled();
    expect(result.current.status).toBe("off");

    act(() => vi.advanceTimersByTime(10_000));
    await soundcloud.emit("PLAY_PROGRESS");
    expect(soundcloud.widget.seekTo).not.toHaveBeenCalled();
  });

  test("a pause from the lock screen or headphones tunes out", async () => {
    const { result } = await renderLive();
    await soundcloud.emit("PAUSE", { currentPosition: livePosition() });
    expect(result.current.status).toBe("off");
  });

  test("the pause at the end of a show does not tune out", async () => {
    const { result } = await renderLive();
    await soundcloud.emit("PAUSE", { currentPosition: HOUR - 1000 });
    expect(result.current.status).toBe("live");
  });
});

describe("changing show", () => {
  const changeOver = () => {
    vi.setSystemTime(second.startsAt);
    const [url, options] = soundcloud.widget.load.mock.lastCall!;
    return { url, options };
  };

  test("a listener stays tuned in", async () => {
    const { result, rerender } = await renderLive();
    rerender(second);
    const { url, options } = changeOver();
    expect(url).toBe(second.show.soundcloud);
    expect(options.auto_play).toBe(true);

    // Swapping pauses the widget, which must not count as the listener pausing
    await soundcloud.emit("PAUSE", { currentPosition: 0 });
    expect(result.current.status).toBe("live");

    act(() => options.callback());
    expect(soundcloud.widget.play).toHaveBeenCalled();
    expect(result.current.status).toBe("tuning");

    await soundcloud.emit("PLAY");
    expect(result.current.status).toBe("live");
    expect(soundcloud.widget.seekTo).toHaveBeenCalledWith(livePosition(second));
  });

  test("someone not listening is not started", async () => {
    const { result, rerender } = await render();
    await loadScript();
    await soundcloud.emit("READY");
    soundcloud.widget.play.mockClear();

    rerender(second);
    const { options } = changeOver();
    expect(options.auto_play).toBe(false);

    act(() => options.callback());
    expect(soundcloud.widget.play).not.toHaveBeenCalled();
    expect(result.current.status).toBe("off");
  });

  test("waits for the widget to be ready", async () => {
    const { rerender } = await render();
    await loadScript();

    rerender(second);
    expect(soundcloud.widget.load).not.toHaveBeenCalled();

    await soundcloud.emit("READY");
    expect(soundcloud.widget.load).toHaveBeenCalledTimes(1);
  });
});
