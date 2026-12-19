import type { CatalogueShow } from "../src/station/schedule.ts";

export type FakeSoundCloudOptions = {
  /** Ignore `play()`, as a browser that blocks autoplay does */
  blockAutoplay?: boolean;
};

export type FakePlayer = {
  playing: boolean;
  /** milliseconds */
  position: number;
  /** The show loaded in the widget */
  url: string;
};

declare global {
  interface Window {
    fakePlayer: FakePlayer & {
      /** The listener pressing play inside the SoundCloud iframe */
      pressPlay(): void;
    };
  }
}

/**
 * A script to serve in place of SoundCloud's widget API. It plays silently, in
 * time with the page's clock, and sends the same events in the same order.
 */
export const fakeSoundCloud = (
  catalogue: CatalogueShow[],
  options: FakeSoundCloudOptions,
) => {
  const durations = Object.fromEntries(
    catalogue.map((show) => [show.soundcloud, show.duration]),
  );
  return `(${install})(${JSON.stringify(durations)}, ${JSON.stringify(
    options,
  )})`;
};

// Runs in the page, so it can't use anything from outside its own body
function install(
  durations: Record<string, number>,
  { blockAutoplay = false }: FakeSoundCloudOptions,
) {
  const TICK_MS = 250;
  // A real upload can stop a moment short of the length in the catalogue
  const ENDS_EARLY_MS = 1000;

  const Events = {
    READY: "ready",
    PLAY: "play",
    PAUSE: "pause",
    PLAY_PROGRESS: "playProgress",
  };

  const Widget = (frame: HTMLIFrameElement) => {
    const handlers: Record<string, (event: object) => void> = {};
    let playedAt = 0;

    const player = {
      playing: false,
      position: 0,
      url: new URL(frame.src).searchParams.get("url")!,
      pressPlay: () => start(),
    };
    window.fakePlayer = player;

    const position = () =>
      player.position + (player.playing ? Date.now() - playedAt : 0);
    // Events arrive from the iframe some time after whatever caused them
    const emit = (name: string) => {
      const event = { currentPosition: position() };
      queueMicrotask(() => handlers[name]?.(event));
    };
    const start = () => {
      if (player.playing) return;
      player.playing = true;
      playedAt = Date.now();
      emit(Events.PLAY);
    };
    const stop = () => {
      if (!player.playing) return;
      player.position = position();
      player.playing = false;
      emit(Events.PAUSE);
    };

    setInterval(() => {
      if (!player.playing) return;
      if (position() >= durations[player.url] - ENDS_EARLY_MS) stop();
      else emit(Events.PLAY_PROGRESS);
    }, TICK_MS);

    return {
      bind(name: string, handler: (event: object) => void) {
        handlers[name] = handler;
        if (name === Events.READY) emit(Events.READY);
      },
      play() {
        if (!blockAutoplay) start();
      },
      pause: stop,
      seekTo(to: number) {
        player.position = to;
        playedAt = Date.now();
      },
      getPosition(callback: (position: number) => void) {
        const now = position();
        queueMicrotask(() => callback(now));
      },
      load(url: string, { callback }: { callback: () => void }) {
        // Replacing a show that is still playing pauses it first
        stop();
        player.url = url;
        player.position = 0;
        queueMicrotask(callback);
      },
    };
  };
  Widget.Events = Events;
  (window as any).SC = { Widget };
}
