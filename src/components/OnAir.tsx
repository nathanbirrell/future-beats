import { PlayButton } from "@/components/PlayButton";
import { formatDate, millisecondsToDuration } from "@/helper";
import type { CatalogueShow } from "@/station/schedule";
import type { Status } from "@/station/useLivePlayer";

type Props = {
  show: CatalogueShow;
  artwork: string;
  /** milliseconds into the show */
  position: number;
  track: string | undefined;
  status: Status;
  disabled: boolean;
  onToggle: () => void;
};

/** The show on air: what it is, how far in it is, and the button to hear it */
export const OnAir = ({
  show,
  artwork,
  position,
  track,
  status,
  disabled,
  onToggle,
}: Props) => {
  return (
    <>
      <img
        className="mx-auto aspect-square w-full max-w-[min(24rem,36svh)] sm:max-w-[min(24rem,42vh)] rounded-md object-cover drop-shadow-md"
        src={artwork}
        alt=""
      />

      <p className="mt-3 text-xs uppercase tracking-wider sm:mt-4">
        <span
          className={`mr-2 inline-block h-2 w-2 rounded-full bg-red-500 ${
            status === "live" ? "animate-pulse" : ""
          }`}
        />
        On air now
      </p>
      <h1 className="mt-1 text-lg leading-snug [text-wrap:balance]">
        {show.title}
      </h1>
      <p className="text-xs opacity-70">
        First broadcast {formatDate(show.publishedAt)}
      </p>

      <PlayButton status={status} disabled={disabled} onClick={onToggle} />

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
        <div className="mt-3 text-sm sm:mt-4">
          <p className="text-xs uppercase tracking-wider opacity-70">
            Now playing
          </p>
          <p>{track}</p>
        </div>
      )}

      <p className="mt-1 text-sm sm:mt-2">
        <a
          className="inline-block p-2"
          href={show.soundcloud}
          target="_blank"
          rel="noreferrer"
        >
          Soundcloud
        </a>
        {show.appleMusic && (
          <>
            <span className="mx-1">|</span>
            <a
              className="inline-block p-2"
              href={show.appleMusic}
              target="_blank"
              rel="noreferrer"
            >
              Apple Music
            </a>
          </>
        )}
      </p>
    </>
  );
};
