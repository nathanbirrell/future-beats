import { useEffect, useState } from "react";
import { asset } from "@/helper";

type Track = { at: number; name: string };

// Each show's file comes from `pnpm catalogue`
const readTracklist = async (slug: string): Promise<Track[]> => {
  const response = await fetch(asset(`/tracklists/${slug}.json`));
  if (!response.ok) return [];
  const rows: [number, string][] = await response.json();
  return rows.map(([at, name]) => ({ at, name }));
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

  return tracks.filter((track) => track.at <= position).pop()?.name;
};
