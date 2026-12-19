// The tracklist script's logic, kept apart from the script so that it can be
// imported without running it

import type { Track } from "../../src/station/tracklist.ts";

export type Song = {
  timestamp: string;
  artist?: string | null;
  song?: string | null;
};
/** Fetches a path from the tracklist site */
type Get = (path: string) => Promise<Response>;

async function search(number: number, get: Get) {
  const query = encodeURIComponent(`#${number}`);
  const { episodes }: { episodes: { id: string; title: string }[] } = await (
    await get(`/api/search?q=${query}`)
  ).json();
  const title = new RegExp(`#${number}(?!\\d)`);
  return episodes.filter((episode) => title.test(episode.title));
}

/**
 * The episode page for a show. The site's numbering is sometimes one out, so
 * pages are matched on the show number in their SoundCloud link instead, and
 * neighbouring numbers are tried
 */
export async function findPage(slug: string, get: Get) {
  const link = new RegExp(
    `"soundcloudUrl":"https://soundcloud\\.com/soulection/show-${slug}(?!\\d)`,
  );
  for (const offset of [0, 1, -1]) {
    for (const { id } of await search(Number(slug) + offset, get)) {
      const data = readData(await (await get(`/episodes/${id}`)).text());
      if (link.test(data)) return data;
    }
  }
}

// The page is a Next.js app, with its data in self.__next_f script chunks
export function readData(html: string) {
  return [
    ...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g),
  ]
    .map(([, chunk]) => JSON.parse(`"${chunk}"`))
    .join("");
}

export function readSongs(data: string): Song[] {
  const songs = data.match(
    /"songs":(\[(?:\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*\},?)*\])/,
  );
  if (!songs) throw new Error("No song list in the episode page");
  // React doubles a leading "$" to tell text apart from its own references
  return JSON.parse(songs[1], (_, value) =>
    typeof value === "string" ? value.replace(/^\$\$/, "$") : value,
  );
}

/** [milliseconds into the show, "Artist - Song"], in order */
export function toTracks(songs: Song[]): Track[] {
  const tracks = songs
    .filter((song) => /^(\d+:)?\d+:\d+$/.test(song.timestamp))
    .map((song): Track => [
      song.timestamp.split(":").reduce((sum, part) => sum * 60 + +part, 0) *
        1000,
      [song.artist, song.song]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(" - "),
    ])
    .filter(([, name]) => name)
    .sort(([a], [b]) => a - b);
  // Some lists have every timestamp at zero, which says nothing about what's on
  return tracks.some(([at]) => at) ? tracks : [];
}
