import assert from "node:assert/strict";
import { test } from "node:test";
import { getSchedule, STATION_EPOCH, type CatalogueShow } from "./schedule.ts";

const shows: CatalogueShow[] = [3, 5, 7, 11].map((duration, i) => ({
  slug: String(i),
  title: `Show ${i}`,
  publishedAt: "2020-01-01",
  duration,
  artwork: null,
  soundcloud: "",
}));
const CYCLE = 26;

test("slots are back to back and cover the requested time", () => {
  for (let now = STATION_EPOCH; now < STATION_EPOCH + 90; now++) {
    const slots = getSchedule(shows, now, 6);
    assert.equal(slots.length, 7);
    assert.ok(slots[0].startsAt <= now && now < slots[0].endsAt);
    slots.slice(1).forEach((s, i) => assert.equal(s.startsAt, slots[i].endsAt));
  }
});

test("listeners who tune in at different times agree", () => {
  const early = getSchedule(shows, STATION_EPOCH + 100, 40);
  for (const slot of early) {
    assert.deepEqual(getSchedule(shows, slot.startsAt)[0], slot);
    assert.deepEqual(getSchedule(shows, slot.endsAt - 1)[0], slot);
  }
});

test("recent shows air more often, and every show still gets a turn", () => {
  const many: CatalogueShow[] = Array.from({ length: 30 }, (_, i) => ({
    ...shows[0],
    slug: String(i),
    publishedAt: `2020-01-${String(i + 1).padStart(2, "0")}`,
    duration: 1,
  }));
  // 24 slots of the 6 newest, and 72 of the other 24
  const aired = getSchedule(many, STATION_EPOCH, 95).map((s) => s.show.slug);
  const plays = (slug: number) => aired.filter((s) => s === String(slug)).length;

  for (let i = 0; i < 24; i++) assert.equal(plays(i), 3);
  for (let i = 24; i < 30; i++) assert.equal(plays(i), 4);
  aired.forEach((slug, i) => assert.equal(Number(slug) >= 24, i % 4 === 0));
  aired.slice(1).forEach((slug, i) => assert.notEqual(slug, aired[i]));
});

test("an empty catalogue has nothing on air", () => {
  assert.deepEqual(getSchedule([], Date.now(), 3), []);
});

// Catalogue changes, see history.ts
import { keepHistory, LEAD_TIME_MS } from "./history.ts";
{
  const HOUR = 3_600_000;
  const show = (n: number): CatalogueShow => ({
    slug: String(n),
    title: `Show ${n}`,
    publishedAt: new Date(Date.UTC(2020, 0, n)).toISOString().slice(0, 10),
    duration: 2 * HOUR,
    artwork: null,
    soundcloud: "",
  });
  const shows = Array.from({ length: 20 }, (_, i) => show(i + 1));
  const NOW = STATION_EPOCH + 1000 * HOUR;

  test("adding and removing shows leaves the schedule alone until they apply", () => {
    const found = [...shows.filter((s) => s.slug !== "3"), show(21)];
    const updated = keepHistory(shows, found, NOW);
    const applies = NOW + LEAD_TIME_MS;

    for (let now = STATION_EPOCH; now < applies - 8 * HOUR; now += HOUR)
      assert.deepEqual(
        getSchedule(updated, now, 3).map((s) => [s.show.slug, s.startsAt]),
        getSchedule(shows, now, 3).map((s) => [s.show.slug, s.startsAt])
      );

    const later = getSchedule(updated, applies + 2 * HOUR, 200);
    assert.ok(later.every((s) => s.show.slug !== "3"));
    // The new show premieres at the next recent slot
    const premiere = getSchedule(updated, applies, 4);
    assert.ok(premiere.some((s) => s.show.slug === "21"));
  });

  test("what the schedule depends on does not change once listed", () => {
    const [kept] = keepHistory(
      [show(1)],
      [{ ...show(1), title: "Renamed", duration: HOUR }],
      NOW
    );
    assert.equal(kept.title, "Renamed");
    assert.equal(kept.duration, 2 * HOUR);
    assert.equal(kept.addedAt, undefined);
  });

  test("a removal stands once it has happened, and can be undone before", () => {
    const removed = keepHistory([show(1)], [], NOW);
    assert.ok(removed[0].removedAt);
    assert.equal(keepHistory(removed, [show(1)], NOW)[0].removedAt, undefined);
    assert.deepEqual(
      keepHistory(removed, [show(1)], NOW + 2 * LEAD_TIME_MS),
      removed
    );
  });
}
