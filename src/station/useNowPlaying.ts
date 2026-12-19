"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/supabaseClient";
import { asset, durationStringToMilliseconds } from "@/helper";

type Track = { at: number; name: string };

// The database stops here. Later shows have a file from `npm run catalogue`
const DATABASE_LAST_SHOW = 655;

const readSnapshot = async (slug: string): Promise<Track[]> => {
  const response = await fetch(asset(`/tracklists/${slug}.json`));
  if (!response.ok) return [];
  const rows: [number, string][] = await response.json();
  return rows.map(([at, name]) => ({ at, name }));
};

const readDatabase = async (slug: string): Promise<Track[]> => {
  if (!supabase) return [];
  const { data } = await supabase
    .from("shows")
    .select("chapters(markers(timestamp,rawTrack))")
    .eq("profile", "QiEFFErt688")
    .eq("state", "published")
    .eq("slug", slug)
    .limit(1);
  const chapters: any[] = (data as any)?.[0]?.chapters ?? [];
  return chapters
    .flatMap((chapter) => chapter.markers)
    .map((marker) => ({
      at: durationStringToMilliseconds(marker.timestamp),
      name: marker.rawTrack,
    }))
    .filter((track): track is Track => track.at !== undefined)
    .sort((a, b) => a.at - b.at);
};

/** The track on air, from the show's tracklist. Undefined if it isn't known */
export const useNowPlaying = (slug: string | undefined, position: number) => {
  const [tracks, setTracks] = useState<Track[]>([]);

  useEffect(() => {
    if (!slug) return;
    let stale = false;
    setTracks([]);

    const read = Number(slug) > DATABASE_LAST_SHOW ? readSnapshot : readDatabase;
    read(slug)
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
