// The catalogue script's logic, kept apart from the script so that it can be
// imported without running it
import { writeFile } from "node:fs/promises";
import { keepHistory } from "../../src/station/history.ts";
import type { CatalogueShow } from "../../src/station/schedule.ts";

export type Row = {
  slug: string;
  title?: string;
  published_at?: string;
  links: { soundcloud: string; appleMusic?: string };
};

/** The parts of a SoundCloud page's "sound" data that the catalogue uses */
export type Sound = {
  title: string;
  full_duration?: number;
  embeddable_by?: string;
  policy?: string;
  release_date?: string | null;
  display_date?: string;
  artwork_url?: string | null;
};

/** A show as found now. Its history is added when the catalogue is saved */
export type Show = Omit<CatalogueShow, "addedAt" | "removedAt">;

/** The shows on one page of the SoundCloud feed, and the next page's address */
export function parseFeed(xml: string) {
  const shows: [number: number, link: string][] = [];
  for (const [item] of xml.matchAll(/<item>.*?<\/item>/gs)) {
    // Anything without an episode number is a teaser or a one-off
    const number = item.match(/<title>[^<]*?Show\s*#\s*(\d+)/)?.[1];
    const link = item.match(/<link>([^<]+)<\/link>/)?.[1];
    if (!number || !link) continue;
    shows.push([Number(number), link]);
  }
  const next = xml
    .match(/rel="next" href="([^"]+)"|href="([^"]+)" rel="next"/)
    ?.slice(1)
    .find(Boolean);
  return { shows, next };
}

/** The shows on every page of the feed, starting from the given one */
export async function readFeed(
  first: string,
  get: (url: string) => Promise<Response>,
) {
  const shows: [number: number, link: string][] = [];
  for (let page: string | undefined = first; page;) {
    const feed = await get(page);
    if (!feed.ok) throw new Error(`SoundCloud feed: HTTP ${feed.status}`);
    const parsed = parseFeed(await feed.text());
    shows.push(...parsed.shows);
    page = parsed.next;
  }
  if (!shows.length) throw new Error("No shows found in the SoundCloud feed");
  return shows;
}

/** A SoundCloud page's data for its track, or null if it has none */
export function parseSoundPage(html: string, link: string): Sound | null {
  const hydration = html.match(/window\.__sc_hydration = (.*?);<\/script>/s);
  if (!hydration) throw new Error(`Unrecognised page: ${link}`);
  const entries: { hydratable: string; data?: Sound }[] = JSON.parse(
    hydration[1],
  );
  return entries.find((h) => h.hydratable === "sound")?.data ?? null;
}

/** The catalogue's entry for a show, or null if it can't be played */
export function toShow(row: Row, sound: Sound | null): Show | null {
  if (
    !sound?.full_duration ||
    sound.embeddable_by !== "all" ||
    ["BLOCK", "SNIP"].includes(sound.policy!)
  )
    return null;
  // Newer shows have no database row, so describe them from SoundCloud
  const title =
    row.title ?? sound.title.replace(/^Show\b/, "Soulection Radio Show");
  const publishedAt =
    row.published_at ?? sound.release_date ?? sound.display_date;
  return {
    slug: row.slug,
    title,
    publishedAt: publishedAt!.slice(0, 10),
    duration: sound.full_duration,
    artwork: sound.artwork_url?.replace("-large.", "-t500x500.") ?? null,
    soundcloud: row.links.soundcloud,
    appleMusic: row.links.appleMusic,
  };
}

/**
 * Merges the shows found into the previous catalogue and writes it, unless
 * fewer than half of the listed shows were playable: a good catalogue is never
 * overwritten with a broken one
 */
export async function saveCatalogue(
  previous: CatalogueShow[],
  found: Show[],
  listed: number,
  output: URL,
) {
  if (found.length < listed / 2)
    throw new Error(`Only ${found.length}/${listed} shows were playable`);
  const catalogue = keepHistory(previous, found, Date.now());
  await writeFile(output, JSON.stringify(catalogue));
}

/** The pull request text for a refreshed catalogue */
export function describeChanges(
  before: CatalogueShow[],
  after: CatalogueShow[],
): string {
  const old = new Map(before.map((show) => [show.slug, show]));
  const added = after.filter((show) => !old.has(show.slug));
  const removed = after.filter(
    (show) => show.removedAt && !old.get(show.slug)?.removedAt,
  );
  const dates = [
    ...added.map((show) => show.addedAt),
    ...removed.map((show) => show.removedAt),
  ]
    .filter((date) => date !== undefined)
    .sort();
  const list = (shows: CatalogueShow[]) =>
    shows.map((show) => `- ${show.title}`).join("\n");

  const parts = ["New from the weekly catalogue refresh."];
  if (dates[0])
    parts.push(
      `**Merge this and ship it from \`natee.biz\` before ${dates[0].slice(0, 16).replace("T", " ")} UTC**, or listeners jump to a different show.`,
    );
  if (added.length) parts.push(`## Added\n\n${list(added)}`);
  if (removed.length)
    parts.push(
      `## Removed\n\n${list(removed)}\n\nA removal is permanent once its date passes. Check that these are really gone from SoundCloud.`,
    );
  if (!dates.length) parts.push("No shows added or removed.");
  return `${parts.join("\n\n")}\n`;
}
