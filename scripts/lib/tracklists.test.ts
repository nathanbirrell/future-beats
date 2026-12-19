import assert from "node:assert/strict";
import { test } from "vitest";
import { findPage, readData, readSongs, toTracks } from "./tracklists.ts";

test("timestamps are minutes and seconds, with optional hours", () => {
  assert.deepEqual(
    toTracks([
      { timestamp: "1:02:03", song: "hours" },
      { timestamp: "04:05", song: "minutes" },
      { timestamp: "90:00", song: "long" },
      { timestamp: "", song: "none" },
      { timestamp: "12", song: "seconds only" },
      { timestamp: "1:xx", song: "not a number" },
    ]),
    [
      [245_000, "minutes"],
      [3_723_000, "hours"],
      [5_400_000, "long"],
    ],
  );
});

test("a missing artist or song is left out of the name", () => {
  assert.deepEqual(
    toTracks([
      { timestamp: "0:01", artist: " Artist ", song: " Song " },
      { timestamp: "0:02", artist: "Artist", song: null },
      { timestamp: "0:03", song: "Song" },
      { timestamp: "0:04", artist: "  ", song: "" },
    ]),
    [
      [1000, "Artist - Song"],
      [2000, "Artist"],
      [3000, "Song"],
    ],
  );
});

test("tracks are sorted by time", () => {
  const tracks = toTracks([
    { timestamp: "10:00", song: "c" },
    { timestamp: "0:00", song: "a" },
    { timestamp: "9:59", song: "b" },
  ]);
  assert.deepEqual(
    tracks.map(([, name]) => name),
    ["a", "b", "c"],
  );
});

test("a list with every timestamp at zero is dropped", () => {
  assert.deepEqual(
    toTracks([
      { timestamp: "0:00", song: "a" },
      { timestamp: "00:00:00", song: "b" },
    ]),
    [],
  );
  assert.deepEqual(toTracks([]), []);
});

// The data is split over chunks, each the body of a JavaScript string
const episode = (...chunks: string[]) =>
  chunks
    .map(
      (chunk) =>
        `<script>self.__next_f.push([1,${JSON.stringify(chunk)}])</script>`,
    )
    .join("\n");

test("page data is unescaped and joined", () => {
  assert.equal(
    readData(`<p>no</p>${episode('{"a":"b\\c",\n', '"d":1}')}`),
    '{"a":"b\\c",\n"d":1}',
  );
  assert.equal(readData("<html></html>"), "");
});

test("the song list is read, with React's doubled $ undone", () => {
  const songs = [
    { timestamp: "0:01", artist: "$$uicideboy$", song: "$$$ {braces} ]" },
    { timestamp: "0:02", artist: "A$$AP", song: 'say "hi"' },
  ];
  const data = `1:{"id":1,"songs":${JSON.stringify(songs)},"after":[]}`;
  assert.deepEqual(readSongs(data), [
    { timestamp: "0:01", artist: "$uicideboy$", song: "$$ {braces} ]" },
    { timestamp: "0:02", artist: "A$$AP", song: 'say "hi"' },
  ]);
});

test("a page without a song list is an error", () => {
  assert.throws(() => readSongs('{"title":"x"}'), /No song list/);
});

type Episode = { title: string; show: string };

/** A tracklist site with the given episodes, searchable by number */
function site(episodes: Record<string, Episode>) {
  const asked: string[] = [];
  const get = async (path: string) => {
    asked.push(path);
    if (path.startsWith("/api/search")) {
      const q = new URL(path, "https://site").searchParams.get("q")!;
      // Like the real search, this also returns longer numbers
      return Response.json({
        episodes: Object.entries(episodes)
          .filter(([, { title }]) => title.includes(q))
          .map(([id, { title }]) => ({ id, title })),
      });
    }
    const { show } = episodes[path.replace("/episodes/", "")];
    return new Response(
      episode(
        `{"soundcloudUrl":"https://soundcloud.com/soulection/show-${show}-x"}`,
      ),
    );
  };
  return { get, asked };
}

test("searching for #70 does not match #700", async () => {
  const { get, asked } = site({
    a: { title: "Show #700", show: "700" },
    b: { title: "Show #70", show: "70" },
  });
  assert.match((await findPage("70", get))!, /show-70-x/);
  assert.deepEqual(asked, ["/api/search?q=%2370", "/episodes/b"]);
});

test("the SoundCloud link must be for the same show", async () => {
  const { get } = site({ a: { title: "Show #70", show: "700" } });
  assert.equal(await findPage("70", get), undefined);
});

test("neighbouring numbers are tried when the site is one out", async () => {
  for (const title of ["Show #701", "Show #699"]) {
    const { get } = site({
      wrong: { title: "Show #700", show: "699" },
      right: { title, show: "700" },
    });
    assert.match((await findPage("700", get))!, /show-700-x/);
  }
});

test("numbers further away are not tried", async () => {
  const { get } = site({ a: { title: "Show #702", show: "700" } });
  assert.equal(await findPage("700", get), undefined);
});
