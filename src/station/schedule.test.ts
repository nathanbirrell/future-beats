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
  for (let now = STATION_EPOCH - 60; now < STATION_EPOCH + 90; now++) {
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

test("every show airs once per cycle, in an order that changes", () => {
  const orders = new Set<string>();
  for (let cycle = 0; cycle < 8; cycle++) {
    const slugs = getSchedule(shows, STATION_EPOCH + cycle * CYCLE, 3).map(
      (s) => s.show.slug
    );
    assert.equal(new Set(slugs).size, shows.length);
    orders.add(slugs.join());
  }
  assert.ok(orders.size > 1);
});

test("an empty catalogue has nothing on air", () => {
  assert.deepEqual(getSchedule([], Date.now(), 3), []);
});
