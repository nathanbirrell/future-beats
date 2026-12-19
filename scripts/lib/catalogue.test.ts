import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, test } from "vitest";
import {
  describeChanges,
  parseFeed,
  parseSoundPage,
  readFeed,
  saveCatalogue,
  toShow,
  type Row,
  type Show,
  type Sound,
} from "./catalogue.ts";

const item = (title: string, link?: string) =>
  `<item>\n<title>${title}</title>\n` +
  (link ? `<link>${link}</link>\n` : "") +
  `</item>`;
const feed = (items: string[], next = "") =>
  `<rss><channel><title>Show #999 channel</title>${next}${items.join("")}</channel></rss>`;

test("feed items need an episode number and a link", () => {
  const { shows, next } = parseFeed(
    feed([
      item("Soulection Radio Show #700", "https://sc/700"),
      item("Show#701 (Guest)", "https://sc/701"),
      item("A teaser", "https://sc/teaser"),
      item("Show #702"),
    ]),
  );
  assert.deepEqual(shows, [
    [700, "https://sc/700"],
    [701, "https://sc/701"],
  ]);
  assert.equal(next, undefined);
});

test("the next page is found with either attribute order", () => {
  for (const link of [
    '<atom:link rel="next" href="https://feed/2"/>',
    '<atom:link href="https://feed/2" rel="next"/>',
  ])
    assert.equal(parseFeed(feed([], link)).next, "https://feed/2");
});

test("every page of the feed is read", async () => {
  const pages: Record<string, string> = {
    "https://feed/1": feed(
      [item("Show #702", "https://sc/702")],
      '<atom:link rel="next" href="https://feed/2"/>',
    ),
    "https://feed/2": feed([item("Show #701", "https://sc/701")]),
  };
  const asked: string[] = [];
  const shows = await readFeed("https://feed/1", async (url) => {
    asked.push(url);
    return new Response(pages[url]);
  });
  assert.deepEqual(asked, ["https://feed/1", "https://feed/2"]);
  assert.deepEqual(shows, [
    [702, "https://sc/702"],
    [701, "https://sc/701"],
  ]);
});

test("a failing or empty feed is an error", async () => {
  await assert.rejects(
    readFeed("https://feed", async () => new Response("", { status: 503 })),
    /HTTP 503/,
  );
  await assert.rejects(
    readFeed("https://feed", async () => new Response(feed([]))),
    /No shows found/,
  );
});

test("the sound data is read from a SoundCloud page", () => {
  const page = (data: unknown) =>
    `<script>window.__sc_hydration = ${JSON.stringify(data)};</script>`;
  const sound = { title: "Show #700" };
  assert.deepEqual(
    parseSoundPage(
      page([{ hydratable: "user" }, { hydratable: "sound", data: sound }]),
      "link",
    ),
    sound,
  );
  assert.equal(parseSoundPage(page([{ hydratable: "user" }]), "link"), null);
  assert.throws(
    () => parseSoundPage("<html></html>", "https://sc/1"),
    /Unrecognised page: https:\/\/sc\/1/,
  );
});

const row: Row = { slug: "700", links: { soundcloud: "https://sc/700" } };
const sound: Sound = {
  title: "Show #700",
  full_duration: 7_200_123,
  embeddable_by: "all",
  policy: "ALLOW",
  release_date: null,
  display_date: "2025-01-02T03:04:05Z",
  artwork_url: "https://i1.sndcdn.com/artworks-1-large.jpg",
};

test("a show without a database row is described from SoundCloud", () => {
  assert.deepEqual(toShow(row, sound), {
    slug: "700",
    title: "Soulection Radio Show #700",
    publishedAt: "2025-01-02",
    duration: 7_200_123,
    artwork: "https://i1.sndcdn.com/artworks-1-t500x500.jpg",
    soundcloud: "https://sc/700",
    appleMusic: undefined,
  });
});

test("the database's title and date come first", () => {
  const show = toShow(
    {
      ...row,
      title: "From the database",
      published_at: "2019-03-23T00:00:00",
      links: { ...row.links, appleMusic: "https://apple/700" },
    },
    { ...sound, artwork_url: null },
  );
  assert.equal(show?.title, "From the database");
  assert.equal(show?.publishedAt, "2019-03-23");
  assert.equal(show?.appleMusic, "https://apple/700");
  assert.equal(show?.artwork, null);
});

test("removed, blocked, snipped and unembeddable shows are dropped", () => {
  assert.equal(toShow(row, null), null);
  for (const change of [
    { policy: "BLOCK" },
    { policy: "SNIP" },
    { embeddable_by: "none" },
    { full_duration: 0 },
  ])
    assert.equal(toShow(row, { ...sound, ...change }), null);
});

let dir: string;
let output: URL;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "catalogue-"));
  output = pathToFileURL(join(dir, "catalogue.json"));
  await writeFile(output, "good");
});
afterEach(() => rm(dir, { recursive: true }));

const found: Show[] = ["700", "701"].map((slug) =>
  toShow({ ...row, slug }, sound)!,
);

test("the catalogue is kept when over half the shows fail", async () => {
  await assert.rejects(
    saveCatalogue([], found, 5, output),
    /Only 2\/5 shows were playable/,
  );
  assert.equal(await readFile(output, "utf8"), "good");
});

test("the catalogue is written when half the shows are playable", async () => {
  await saveCatalogue(found, found, 4, output);
  assert.equal(await readFile(output, "utf8"), JSON.stringify(found));
});

test("a show that is no longer found stays listed, marked as removed", async () => {
  await saveCatalogue(found, found.slice(1), 2, output);
  const saved = JSON.parse(await readFile(output, "utf8"));
  assert.equal(saved.length, 2);
  assert.ok(Date.parse(saved[0].removedAt) > Date.now());
  assert.equal(saved[1].removedAt, undefined);
});

test("the change summary lists shows and the date to ship by", () => {
  const show = (slug: string) => ({
    slug,
    title: `Show #${slug}`,
    publishedAt: "2020-01-01",
    duration: 1,
    artwork: null,
    soundcloud: "",
  });
  const body = describeChanges(
    [show("1")],
    [
      { ...show("1"), removedAt: "2030-01-05T10:00:00.000Z" },
      { ...show("2"), addedAt: "2030-01-04T09:30:00.000Z" },
    ],
  );

  assert.match(body, /before 2030-01-04 09:30 UTC/);
  assert.match(body, /## Added\n\n- Show #2/);
  assert.match(body, /## Removed\n\n- Show #1/);
  assert.match(
    describeChanges([show("1")], [show("1")]),
    /No shows added or removed/,
  );
});
