import { useEffect, useState } from "react";
import { asset } from "@/helper";
import type { Track } from "./tracklist";

const readTracklist = async (slug: string): Promise<Track[]> => {
  const response = await fetch(asset(`/tracklists/${slug}.json`));
  return response.ok ? response.json() : [];
};

/** The track on air, from the show's tracklist. Undefined if it isn't known */
export const useNowPlaying = (slug: string | undefined, position: number) => {
  const [tracks, setTracks] = useState<Track[]>([]);

  useEffect(() => {
    if (!slug) return;
    let stale = false;
    setTracks([]);

    readTracklist(slug)
      .then((found) => {
        if (!stale) setTracks(found);
      })
      .catch(console.error);

    return () => {
      stale = true;
    };
  }, [slug]);

  return tracks.filter(([at]) => at <= position).pop()?.[1];
};
