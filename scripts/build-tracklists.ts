// Snapshots tracklists into public/tracklists/<episode>.json, one file per show.
// Run by `pnpm catalogue` after the catalogue is built, then commit the result.
//
// Shows up to #655 come from the Soulection database, later ones from
// Soulection's tracklist site. Shows that already have a file are skipped:
// delete one to fetch it again.
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { findPage, readSongs, toTracks, type Song } from "./lib/tracklists.ts";

const SITE = "https://radio.soulection.com";
// The database stops here
const DATABASE_LAST_SHOW = 655;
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
      const page = await findPage(slug, get);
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
