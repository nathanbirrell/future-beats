// Checks the committed snapshots in public/
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import type { CatalogueShow } from "../src/station/schedule.ts";
import type { Track } from "../src/station/tracklist.ts";

const PUBLIC = new URL("../public/", import.meta.url);
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, PUBLIC), "utf8"));
const catalogue: CatalogueShow[] = read("catalogue.json");

const isText = (value: unknown) => typeof value === "string" && value !== "";

test("catalogue slugs are unique episode numbers", () => {
  assert.ok(catalogue.length);
  const slugs = catalogue.map((show) => show.slug);
  assert.deepEqual(
    slugs.filter((slug) => !/^\d+$/.test(slug)),
    [],
  );
  assert.deepEqual(
    slugs.filter((slug, i) => slugs.indexOf(slug) !== i),
    [],
  );
});

test("every show has the fields the app needs", () => {
  const broken = catalogue.filter(
    (show) =>
      !isText(show.title) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(show.publishedAt) ||
      !(Number.isInteger(show.duration) && show.duration > 0) ||
      !(show.artwork === null || isText(show.artwork)) ||
      !/^https:\/\/(www\.)?soundcloud\.com\//.test(show.soundcloud) ||
      !(show.appleMusic === undefined || isText(show.appleMusic)) ||
      [show.addedAt, show.removedAt].some(
        (date) => date !== undefined && Number.isNaN(Date.parse(date)),
      ),
  );
  assert.deepEqual(
    broken.map((show) => show.slug),
    [],
  );
});

test("tracklists are named after shows, sorted and not all at zero", () => {
  const files = readdirSync(new URL("tracklists/", PUBLIC)).filter(
    (file) => !file.startsWith("."),
  );
  assert.ok(files.length);
  const broken = files.filter((file) => {
    if (!/^\d+\.json$/.test(file)) return true;
    const tracks: Track[] = read(`tracklists/${file}`);
    return !(
      tracks.some(([at]) => at > 0) &&
      tracks.every(
        ([at, name], i) =>
          Number.isInteger(at) &&
          at >= (i ? tracks[i - 1][0] : 0) &&
          isText(name),
      )
    );
  });
  assert.deepEqual(broken, []);
});
