// The parts of SoundCloud's player widget that the station uses
// https://developers.soundcloud.com/docs/api/html5-widget

const API_SRC = "https://w.soundcloud.com/player/api.js";

/** Hides the parts of the player that lead away from the station */
export const PLAYER_OPTIONS = {
  buying: false,
  sharing: false,
  show_comments: false,
  show_teaser: false,
};

export type PlayerEvent = { currentPosition: number };

export type Widget = {
  bind: (event: string, handler: (event: PlayerEvent) => void) => void;
  getPosition: (callback: (position: number) => void) => void;
  load: (
    url: string,
    options: typeof PLAYER_OPTIONS & {
      auto_play: boolean;
      callback: () => void;
    },
  ) => void;
  play: () => void;
  pause: () => void;
  seekTo: (milliseconds: number) => void;
};

export type SoundCloud = {
  Widget: {
    (frame: HTMLIFrameElement): Widget;
    Events: Record<"READY" | "PLAY" | "PAUSE" | "PLAY_PROGRESS", string>;
  };
};

/** The address of the player's iframe for a show */
export const widgetSrc = (link: string) => {
  const options = Object.entries(PLAYER_OPTIONS)
    .map(([name, value]) => `&${name}=${value}`)
    .join("");
  return `https://w.soundcloud.com/player/?url=${encodeURIComponent(link)}${options}`;
};

let api: Promise<SoundCloud> | undefined;

export const loadApi = () =>
  (api ??= new Promise<SoundCloud>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = API_SRC;
    script.onload = () => resolve((window as unknown as { SC: SoundCloud }).SC);
    script.onerror = () => {
      api = undefined;
      reject(new Error("Could not load the SoundCloud player"));
    };
    document.head.appendChild(script);
  }));
