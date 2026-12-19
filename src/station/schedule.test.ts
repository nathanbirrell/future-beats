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

test("every show airs once per deal, in an order that changes", () => {
  const aired = getSchedule(shows, STATION_EPOCH, 31).map((s) => s.show.slug);
  const orders = new Set<string>();
  for (let i = 0; i < aired.length; i += shows.length) {
    const deal = aired.slice(i, i + shows.length);
    assert.equal(new Set(deal).size, shows.length);
    orders.add(deal.join());
  }
  assert.ok(orders.size > 1);
});

test("an empty catalogue has nothing on air", () => {
  assert.deepEqual(getSchedule([], Date.now(), 3), []);
});
