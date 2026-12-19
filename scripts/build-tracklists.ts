// Snapshots tracklists into public/tracklists/<episode>.json, one file per show.
// Run by `pnpm catalogue` after the catalogue is built, then commit the result.
//
// Shows up to #655 come from the Soulection database, later ones from
// Soulection's tracklist site. Shows that already have a file are skipped:
// delete one to fetch it again.
import { access, mkdir, readFile, writeFile } from "node:fs/promises";

const SITE = "https://radio.soulection.com";
// The database stops here
const DATABASE_LAST_SHOW = 655;
type Song = {
  timestamp: string;
  artist?: string | null;
  song?: string | null;
};
type Track = [at: number, name: string];
type DatabaseShow = {
  slug: string;
  chapters: {
    markers: { timestamp: string | null; rawTrack: string | null }[];
  }[];
};

const CATALOGUE = new URL("../public/catalogue.json", import.meta.url);
const OUTPUT = new URL("../public/tracklists/", import.meta.url);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(path: string, attempt = 1): Promise<Response> {
  const response = await fetch(`${SITE}${path}`);
  if (response.ok) return response;
  if (attempt >= 4) throw new Error(`HTTP ${response.status} for ${path}`);
  await sleep(attempt * 5000);
  return get(path, attempt + 1);
}

async function search(number: number) {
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
async function findPage(slug: string) {
  const link = new RegExp(
    `"soundcloudUrl":"https://soundcloud\\.com/soulection/show-${slug}(?!\\d)`,
  );
  for (const offset of [0, 1, -1]) {
    for (const { id } of await search(Number(slug) + offset)) {
      const data = readData(await (await get(`/episodes/${id}`)).text());
      if (link.test(data)) return data;
    }
  }
}

// The page is a Next.js app, with its data in self.__next_f script chunks
function readData(html: string) {
  return [
    ...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g),
  ]
    .map(([, chunk]) => JSON.parse(`"${chunk}"`))
    .join("");
}

function readSongs(data: string): Song[] {
  const songs = data.match(
    /"songs":(\[(?:\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*\},?)*\])/,
  );
  if (!songs) throw new Error("No song list in the episode page");
  // React doubles a leading "$" to tell text apart from its own references
  return JSON.parse(songs[1], (_, value) =>
    typeof value === "string" ? value.replace(/^\$\$/, "$") : value,
  );
}

/** The database's tracklists, in the site's song shape, by show number */
async function readDatabase(): Promise<Map<string, Song[]>> {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env;
  if (!url || !key) throw new Error("Missing Supabase variables in .env.local");

  const query = new URLSearchParams({
    select: "slug,chapters(markers(timestamp,rawTrack))",
    profile: "eq.QiEFFErt688",
    state: "eq.published",
  });
  const response = await fetch(`${url}/rest/v1/shows?${query}`, {
    headers: { apikey: key },
  });
  if (!response.ok) throw new Error(`Supabase: HTTP ${response.status}`);

  const shows: DatabaseShow[] = await response.json();
  return new Map(
    shows.map((show) => [
      show.slug,
      show.chapters
        .flatMap((chapter) => chapter.markers)
        .map(({ timestamp, rawTrack }) => ({
          timestamp: timestamp ?? "",
          song: rawTrack,
        })),
    ]),
  );
}

/** [milliseconds into the show, "Artist - Song"], in order */
function toTracks(songs: Song[]): Track[] {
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

const exists = (file: URL) =>
  access(file).then(
    () => true,
    () => false,
  );

await mkdir(OUTPUT, { recursive: true });
const missing: string[] = [];
let written = 0;

let database: Map<string, Song[]> | undefined;

// One at a time: the tracklist site is someone else's small site
const catalogue: { slug: string }[] = JSON.parse(
  await readFile(CATALOGUE, "utf8"),
);
for (const { slug } of catalogue) {
  const file = new URL(`${slug}.json`, OUTPUT);
  if (await exists(file)) continue;

  try {
    let songs;
    if (Number(slug) <= DATABASE_LAST_SHOW) {
      database ??= await readDatabase();
      songs = database.get(slug);
    } else {
      const page = await findPage(slug);
      songs = page && readSongs(page);
    }
    const tracks = songs ? toTracks(songs) : [];
    // Left without a file, so that the next run tries again
    if (!tracks.length) {
      missing.push(slug);
      continue;
    }
    await writeFile(file, JSON.stringify(tracks));
    written++;
  } catch (error) {
    console.warn(`#${slug}: ${(error as Error).message}`);
    missing.push(slug);
  }
}

console.log(
  `${written} tracklists added, ${missing.length} not found: ${missing.join(", ")}`,
);
