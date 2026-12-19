// Snapshots tracklists into public/tracklists/<episode>.json, one file per show,
// for the shows the Soulection database doesn't have. Run by `npm run catalogue`
// after the catalogue is built, then commit the result.
//
// They come from Soulection's tracklist site. Shows that already have a file are
// skipped: delete one to fetch it again.
import { access, mkdir, readFile, writeFile } from "node:fs/promises";

const SITE = "https://radio.soulection.com";
// Later shows have no database row. Matches src/station/useNowPlaying.ts
const DATABASE_LAST_SHOW = 655;
const CATALOGUE = new URL("../public/catalogue.json", import.meta.url);
const OUTPUT = new URL("../public/tracklists/", import.meta.url);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(path, attempt = 1) {
  const response = await fetch(`${SITE}${path}`);
  if (response.ok) return response;
  if (attempt >= 4) throw new Error(`HTTP ${response.status} for ${path}`);
  await sleep(attempt * 5000);
  return get(path, attempt + 1);
}

async function search(number) {
  const query = encodeURIComponent(`#${number}`);
  const { episodes } = await (await get(`/api/search?q=${query}`)).json();
  const title = new RegExp(`#${number}(?!\\d)`);
  return episodes.filter((episode) => title.test(episode.title));
}

/**
 * The episode page for a show. The site's numbering is sometimes one out, so
 * pages are matched on the show number in their SoundCloud link instead, and
 * neighbouring numbers are tried
 */
async function findPage(slug) {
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
function readData(html) {
  return [
    ...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g),
  ]
    .map(([, chunk]) => JSON.parse(`"${chunk}"`))
    .join("");
}

function readSongs(data) {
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
function toTracks(songs) {
  const tracks = songs
    .filter((song) => /^(\d+:)?\d+:\d+$/.test(song.timestamp))
    .map((song) => [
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

const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  );

await mkdir(OUTPUT, { recursive: true });
const missing = [];
let written = 0;

// One at a time: it is someone else's small site
for (const { slug } of JSON.parse(await readFile(CATALOGUE, "utf8"))) {
  if (!(Number(slug) > DATABASE_LAST_SHOW)) continue;
  const file = new URL(`${slug}.json`, OUTPUT);
  if (await exists(file)) continue;

  try {
    const page = await findPage(slug);
    const tracks = page ? toTracks(readSongs(page)) : [];
    // Left without a file, so that the next run tries again
    if (!tracks.length) {
      missing.push(slug);
      continue;
    }
    await writeFile(file, JSON.stringify(tracks));
    written++;
  } catch (error) {
    console.warn(`#${slug}: ${error.message}`);
    missing.push(slug);
  }
}

console.log(
  `${written} tracklists added, ${missing.length} not found: ${missing.join(", ")}`,
);
