"use client";

import React, { useEffect, useRef } from "react";
import { Background } from "@/components/Background";
import { Loading } from "@/components/Loading";
import { Logo } from "@/components/Logo";
import {
  asset,
  formatClock,
  formatDate,
  millisecondsToDuration,
} from "@/helper";
import { useLivePlayer } from "@/station/useLivePlayer";
import { useNowPlaying } from "@/station/useNowPlaying";
import { useStation } from "@/station/useStation";

const App = () => {
  const { slots, time, now, error } = useStation();
  const [onAir, ...upNext] = slots;
  const show = onAir?.show;
  const position = onAir ? time - onAir.startsAt : 0;

  const iframe = useRef<HTMLIFrameElement>(null);
  const { status, ready, tuneIn, tuneOut } = useLivePlayer(iframe, onAir, now);
  const track = useNowPlaying(show?.slug, position);

  const tunedIn = status === "live" || status === "tuning";
  const artwork = show?.artwork || asset("/fallback-art.webp");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A focused button or link handles the space bar itself
      if (event.key !== " " || event.target !== document.body) return;
      event.preventDefault();
      if (ready) (tunedIn ? tuneOut : tuneIn)();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, tunedIn, tuneIn, tuneOut]);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-between px-4 text-center">
      <header className="my-4 flex justify-center lg:my-8">
        {show || error ? (
          <Logo className="text-xl" />
        ) : (
          <Loading className="text-xl" />
        )}
      </header>

      <main className="mb-auto">
        {error && <p>Oh no, the station is off air. Try reloading.</p>}

        {show && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="mx-auto aspect-square w-full max-w-[min(24rem,42vh)] rounded-md object-cover drop-shadow-md"
              src={artwork}
              alt=""
            />

            <p className="mt-4 text-xs uppercase tracking-wider">
              <span
                className={`mr-2 inline-block h-2 w-2 rounded-full bg-red-500 ${
                  status === "live" ? "animate-pulse" : ""
                }`}
              />
              On air now
            </p>
            <h1 className="mt-1 text-lg leading-snug">{show.title}</h1>
            <p className="text-xs opacity-70">
              First broadcast {formatDate(show.publishedAt)}
            </p>

            <button
              className="my-4 inline-flex h-16 w-16 items-center justify-center rounded-full transition hover:scale-105 disabled:opacity-40"
              onClick={tunedIn ? tuneOut : tuneIn}
              disabled={!ready}
              title={tunedIn ? "Stop listening" : "Tune in"}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={asset(`/icons/${tunedIn ? "pause" : "play"}.svg`)}
                alt={tunedIn ? "Stop listening" : "Tune in"}
                width={50}
                height={50}
              />
            </button>

            <p className="h-5 text-xs opacity-80" aria-live="polite">
              {status === "tuning" && "Tuning in…"}
              {status === "blocked" &&
                "Your browser blocked the audio. Press play in the player below."}
            </p>

            <div className="mt-2 h-1 overflow-hidden rounded bg-white/20">
              <div
                className="h-full bg-white/80"
                style={{ width: `${(100 * position) / show.duration}%` }}
              />
            </div>
            <p className="mt-1 flex justify-between text-xs tabular-nums opacity-70">
              <span>{millisecondsToDuration(position)}</span>
              <span>{millisecondsToDuration(show.duration)}</span>
            </p>

            {track && (
              <div className="mt-4 text-sm">
                <p className="text-xs uppercase tracking-wider opacity-70">
                  Now playing
                </p>
                <p>{track}</p>
              </div>
            )}

            <p className="mt-4 text-sm">
              <a href={show.soundcloud} target="_blank" rel="noreferrer">
                Soundcloud
              </a>
              {show.appleMusic && (
                <>
                  <span className="mx-1">|</span>
                  <a href={show.appleMusic} target="_blank" rel="noreferrer">
                    Apple Music
                  </a>
                </>
              )}
            </p>

            <section className="mt-6 text-left text-sm">
              <h2 className="text-xs uppercase tracking-wider opacity-70">
                Up next
              </h2>
              <ol>
                {upNext.map((slot) => (
                  <li key={slot.startsAt} className="mt-1 flex gap-3">
                    <time className="w-16 shrink-0 tabular-nums opacity-70">
                      {formatClock(slot.startsAt)}
                    </time>
                    <span className="truncate">{slot.show.title}</span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}

        {/* Out of sight unless the browser needs a tap on the player itself */}
        <iframe
          ref={iframe}
          title="Soundcloud Player"
          allow="autoplay"
          tabIndex={status === "blocked" ? 0 : -1}
          className={
            status === "blocked"
              ? "mt-4 h-40 w-full rounded-md"
              : "pointer-events-none fixed -left-[9999px] h-40 w-80"
          }
        />
      </main>

      <footer className="pb-4 pt-8">
        <p className="text-xs opacity-90">
          Made with ☕️ in Melbourne, Australia.{" "}
          <a
            href={process.env.NEXT_PUBLIC_SUPPORT_LINK}
            target="_blank"
            rel="noreferrer"
          >
            Support this app
          </a>
          .{" "}
          <a
            href={process.env.NEXT_PUBLIC_GITHUB_PROJECT}
            target="_blank"
            rel="noreferrer"
          >
            Contribute on Github
          </a>
          .<br />
          This app is unofficial. All rights to Soulection LLC.
        </p>
      </footer>

      <Background src={artwork} />
    </div>
  );
};

export default App;
