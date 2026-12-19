// Snapshots the station's catalogue into public/catalogue.json.
// Run with `npm run catalogue`, then commit the result.
//
// The show list up to #655 comes from the Soulection database, which stopped
// updating there. Later shows come from the RSS feed of Soulection's SoundCloud
// account. Durations and artwork come from each show's SoundCloud page, because
// the database and the feed round durations (the schedule needs them exact) and
// the database's artwork host no longer exists. Shows that have been removed
// from SoundCloud are left off air.
//
// The schedule is dealt from this file, so shows are never deleted from it, and
// changes take effect a few days ahead: see src/station/history.ts.
import { readFile, writeFile } from "node:fs/promises";
import { keepHistory } from "../src/station/history.ts";

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } =
  process.env;
if (!url || !key) throw new Error("Missing Supabase variables in .env.local");

const OUTPUT = new URL("../public/catalogue.json", import.meta.url);
const CONCURRENCY = 4;
// Older episodes are left off the station
const FIRST_EPISODE = 400;
const FEED =
  "https://feeds.soundcloud.com/users/soundcloud:users:483960/sounds.rss";
// Published after the database stopped, but too old to be in the feed. Links
// are from Soulection's tracklist site, radio.soulection.com
const NOT_IN_FEED = {
  656: "show-656-unreleased-footwork-world-sounds",
  657: "show-657-chelo-takeover-edits-blends-classics",
  658: "show-658-lovers-rock-soulful-house-and-rb",
  659: "show-659-ft-shaka-lion-joe-kay-soul-edits-forgotten-gems",
};

const query = new URLSearchParams({
  select: "slug,title,published_at,links",
  profile: "eq.QiEFFErt688",
  state: "eq.published",
  tags: "ov.{5,10,11,15}",
  order: "published_at.asc",
});

const response = await fetch(`${url}/rest/v1/shows?${query}`, {
  headers: { apikey: key },
});
if (!response.ok) throw new Error(`Supabase: HTTP ${response.status}`);
const rows = (await response.json()).filter(
  (row) => Number(row.slug) >= FIRST_EPISODE && row.links?.soundcloud,
);

const newest = Math.max(...rows.map((row) => Number(row.slug) || 0));

// Shows after the database's last one, keyed by episode number so that each is
// listed once. Ones already in the catalogue are kept, because the feed only
// goes back so far.
const newer = new Map();
const addNewer = (number, soundcloud) => {
  if (number > newest)
    newer.set(number, { slug: String(number), links: { soundcloud } });
};

const previous = JSON.parse(await readFile(OUTPUT, "utf8"));
for (const show of previous)
  addNewer(Number(show.slug), show.soundcloud);
for (const [number, path] of Object.entries(NOT_IN_FEED))
  addNewer(Number(number), `https://soundcloud.com/soulection/${path}`);

let feedShows = 0;
for (let page = FEED; page; ) {
  const feed = await fetch(page);
  if (!feed.ok) throw new Error(`SoundCloud feed: HTTP ${feed.status}`);
  const xml = await feed.text();
  for (const [item] of xml.matchAll(/<item>.*?<\/item>/gs)) {
    // Anything without an episode number is a teaser or a one-off
    const number = item.match(/<title>[^<]*?Show\s*#\s*(\d+)/)?.[1];
    const link = item.match(/<link>([^<]+)<\/link>/)?.[1];
    if (!number || !link) continue;
    addNewer(Number(number), link);
    feedShows++;
  }
  page = xml
    .match(/rel="next" href="([^"]+)"|href="([^"]+)" rel="next"/)
    ?.slice(1)
    .find(Boolean);
}
if (!feedShows) throw new Error("No shows found in the SoundCloud feed");

const latest = Math.max(newest, ...newer.keys());
const unlisted = [];
for (let number = newest + 1; number <= latest; number++)
  if (!newer.has(number)) unlisted.push(number);
if (unlisted.length) console.warn(`No link found for: ${unlisted.join(", ")}`);

rows.push(...[...newer.keys()].sort((a, b) => a - b).map((n) => newer.get(n)));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readSoundCloud(link, attempt = 1) {
  const page = await fetch(link);
  if (page.status === 404 || page.status === 410) return null;
  if (!page.ok) {
    if (attempt >= 4) throw new Error(`HTTP ${page.status} for ${link}`);
    await sleep(attempt * 5000);
    return readSoundCloud(link, attempt + 1);
  }
  const hydration = (await page.text()).match(
    /window\.__sc_hydration = (.*?);<\/script>/s,
  );
  if (!hydration) throw new Error(`Unrecognised page: ${link}`);
  const sound = JSON.parse(hydration[1]).find((h) => h.hydratable === "sound");
  return sound?.data ?? null;
}

const shows = [];
const dropped = [];
let next = 0;

async function worker() {
  while (next < rows.length) {
    const index = next++;
    const row = rows[index];
    const sound = await readSoundCloud(row.links.soundcloud);
    const playable =
      sound?.full_duration &&
      sound.embeddable_by === "all" &&
      !["BLOCK", "SNIP"].includes(sound.policy);
    if (!playable) {
      dropped.push(row.slug);
      continue;
    }
    // Newer shows have no database row, so describe them from SoundCloud
    const title =
      row.title ?? sound.title.replace(/^Show\b/, "Soulection Radio Show");
    const publishedAt =
      row.published_at ?? sound.release_date ?? sound.display_date;
    shows[index] = {
      slug: row.slug,
      title,
      publishedAt: publishedAt.slice(0, 10),
      duration: sound.full_duration,
      artwork: sound.artwork_url?.replace("-large.", "-t500x500.") ?? null,
      soundcloud: row.links.soundcloud,
      appleMusic: row.links.appleMusic,
    };
    if (index % 50 === 0) console.log(`${index}/${rows.length}`);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const onAir = shows.filter(Boolean);
// Never overwrite a good catalogue with a broken one
if (onAir.length < rows.length / 2)
  throw new Error(`Only ${onAir.length}/${rows.length} shows were playable`);

const catalogue = keepHistory(previous, onAir, Date.now());
await writeFile(OUTPUT, JSON.stringify(catalogue));
const hours = onAir.reduce((sum, show) => sum + show.duration, 0) / 3_600_000;
console.log(
  `${onAir.length} shows on air (${Math.round(hours)} hours), ` +
    `${dropped.length} dropped: ${dropped.join(", ")}`,
);
