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
