import { useEffect, useRef } from "react";
import { Background } from "@/components/Background";
import { Footer } from "@/components/Footer";
import { Loading } from "@/components/Loading";
import { Logo } from "@/components/Logo";
import { OnAir } from "@/components/OnAir";
import { UpNext } from "@/components/UpNext";
import { asset } from "@/helper";
import { isTunedIn, useLivePlayer } from "@/station/useLivePlayer";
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

  const tunedIn = isTunedIn(status);
  const toggle = tunedIn ? tuneOut : tuneIn;
  const artwork = show?.artwork || asset("/fallback-art.webp");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A focused button or link handles the space bar itself
      if (event.key !== " " || event.target !== document.body) return;
      event.preventDefault();
      if (ready) toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, toggle]);

  return (
    <div className="mx-auto flex min-h-[100svh] max-w-md flex-col justify-between px-4 text-center">
      <header className="my-2 flex justify-center sm:my-4 lg:my-8">
        {show || error ? (
          <Logo className="text-sm sm:text-xl" />
        ) : (
          <Loading className="text-sm sm:text-xl" />
        )}
      </header>

      <main className="mb-auto">
        {error && <p>Oh no, the station is off air. Try reloading.</p>}

        {show && (
          <>
            <OnAir
              show={show}
              artwork={artwork}
              position={position}
              track={track}
              status={status}
              disabled={!ready}
              onToggle={toggle}
            />
            <UpNext slots={upNext} />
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

      <Footer />

      <Background src={artwork} />
    </div>
  );
};

export default App;
