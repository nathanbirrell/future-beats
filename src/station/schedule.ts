/**
 * The broadcast schedule. It is a pure function of the clock and the catalogue,
 * so every listener works out the same thing without a server.
 *
 * Time is split into cycles. Each cycle plays every show in the catalogue once,
 * back to back, in an order shuffled by the cycle number.
 */

export type CatalogueShow = {
  slug: string;
  title: string;
  publishedAt: string;
  /** milliseconds */
  duration: number;
  artwork: string | null;
  soundcloud: string;
  appleMusic?: string;
};

export type Slot = {
  show: CatalogueShow;
  /** epoch milliseconds */
  startsAt: number;
  endsAt: number;
};

/** Changing this re-deals the whole schedule */
export const STATION_EPOCH = Date.UTC(2026, 0, 1);

/** Small seeded PRNG (mulberry32), identical in every browser */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const runningOrder = (
  shows: CatalogueShow[],
  cycle: number
): CatalogueShow[] => {
  const order = shows.slice();
  const next = random(cycle);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};

/** The slot on air at `now`, followed by the next `upcoming` slots */
export const getSchedule = (
  shows: CatalogueShow[],
  now: number,
  upcoming = 0
): Slot[] => {
  if (shows.length === 0) return [];

  const cycleLength = shows.reduce((sum, show) => sum + show.duration, 0);
  let cycle = Math.floor((now - STATION_EPOCH) / cycleLength);
  let order = runningOrder(shows, cycle);
  let startsAt = STATION_EPOCH + cycle * cycleLength;
  let index = 0;

  while (startsAt + order[index].duration <= now) {
    startsAt += order[index].duration;
    index++;
  }

  const slots: Slot[] = [];
  while (slots.length <= upcoming) {
    if (index === order.length) {
      order = runningOrder(shows, ++cycle);
      index = 0;
    }
    const show = order[index++];
    slots.push({ show, startsAt, endsAt: (startsAt += show.duration) });
  }
  return slots;
};
