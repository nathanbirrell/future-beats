"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Slot } from "./schedule";

const API_SRC = "https://w.soundcloud.com/player/api.js";
/** How far a listener may fall behind the broadcast before being re-synced */
const MAX_DRIFT_MS = 8000;
/** Gives a seek time to buffer before drift is measured again */
const SEEK_COOLDOWN_MS = 10000;
/** After this long without audio, assume the browser blocked it */
const BLOCKED_AFTER_MS = 6000;

type PlayerEvent = { currentPosition: number };

export type Status = "off" | "tuning" | "live" | "blocked";

let api: Promise<any> | undefined;
const loadApi = () =>
  (api ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = API_SRC;
    script.onload = () => resolve((window as any).SC);
    script.onerror = () => {
      api = undefined;
      reject(new Error("Could not load the SoundCloud player"));
    };
    document.head.appendChild(script);
  }));

export const widgetSrc = (link: string) =>
  `https://w.soundcloud.com/player/?url=${encodeURIComponent(
    link
  )}&buying=false&sharing=false&show_comments=false&show_teaser=false`;

/**
 * Keeps a SoundCloud widget locked to the broadcast. There is no seeking or
 * skipping: the listener is either tuned in to what is on air, or not.
 */
export const useLivePlayer = (
  iframe: React.RefObject<HTMLIFrameElement>,
  slot: Slot | undefined,
  now: () => number
) => {
  const [status, setStatus] = useState<Status>("off");
  const [ready, setReady] = useState(false);

  const widget = useRef<any>(undefined);
  const listening = useRef(false);
  const loaded = useRef("");
  // True while one show is being replaced by the next
  const swapping = useRef(false);
  const seekedAt = useRef(0);
  // The widget's callbacks are bound once, so they read current values from here
  const current = useRef({ slot, now });
  current.current = { slot, now };

  const sync = useCallback((force = false) => {
    const { slot, now } = current.current;
    if (!slot || !listening.current) return;

    widget.current.getPosition((position: number) => {
      const live = now() - slot.startsAt;
      const recentlySeeked = Date.now() - seekedAt.current < SEEK_COOLDOWN_MS;
      if (!force && recentlySeeked) return;
      if (!force && Math.abs(live - position) < MAX_DRIFT_MS) return;
      seekedAt.current = Date.now();
      widget.current.seekTo(live);
    });
  }, []);

  const url = slot?.show.soundcloud;

  // Set up the widget with the first show, then swap shows as the schedule moves
  useEffect(() => {
    const frame = iframe.current;
    if (!url || !frame || loaded.current === url) return;

    if (widget.current) {
      if (!ready) return;
      loaded.current = url;
      seekedAt.current = 0;
      swapping.current = true;
      widget.current.load(url, {
        callback: () => {
          if (!listening.current) return;
          setStatus("tuning");
          widget.current.play();
        },
        auto_play: listening.current,
        buying: false,
        sharing: false,
        show_comments: false,
        show_teaser: false,
      });
      return;
    }

    loaded.current = url;
    frame.src = widgetSrc(url);
    loadApi()
      .then((SC) => {
        const w = SC.Widget(frame);
        widget.current = w;
        const { Events } = SC.Widget;
        w.bind(Events.READY, () => setReady(true));
        w.bind(Events.PLAY, () => {
          swapping.current = false;
          listening.current = true;
          setStatus("live");
          sync(true);
        });
        // Also fires if paused from lock screen or headphone controls
        w.bind(Events.PAUSE, ({ currentPosition }: PlayerEvent) => {
          const { slot } = current.current;
          // Ending or swapping a show also pauses; stay tuned for the next one.
          // Asking the widget for its position here is too late, it may be reset.
          if (swapping.current) return;
          if (slot && currentPosition > slot.show.duration - 2000) return;
          listening.current = false;
          setStatus("off");
        });
        w.bind(Events.PLAY_PROGRESS, () => sync());
      })
      .catch((e) => {
        console.error(e);
        setStatus("blocked");
      });
  }, [iframe, url, ready, sync]);

  useEffect(() => {
    if (status !== "tuning") return;
    const timeout = setTimeout(() => setStatus("blocked"), BLOCKED_AFTER_MS);
    return () => clearTimeout(timeout);
  }, [status]);

  const tuneIn = useCallback(() => {
    if (!widget.current) return;
    listening.current = true;
    seekedAt.current = 0;
    setStatus("tuning");
    widget.current.play();
  }, []);

  const tuneOut = useCallback(() => {
    listening.current = false;
    setStatus("off");
    widget.current?.pause();
  }, []);

  return { status, ready, tuneIn, tuneOut };
};
