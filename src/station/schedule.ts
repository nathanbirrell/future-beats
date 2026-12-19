/**
 * The broadcast schedule. It is a pure function of the clock and the catalogue,
 * so every listener works out the same thing without a server.
 *
 * Shows are dealt one after another from STATION_EPOCH. Each pick only looks at
 * the shows that were on the station when that slot started, so changing the
 * catalogue never changes what has already been dealt.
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
  /** When it joins the schedule. Missing for shows there from the start */
  addedAt?: string;
  /** When it leaves the schedule. Removed shows stay listed to keep history */
  removedAt?: string;
};

export type Slot = {
  show: CatalogueShow;
  /** epoch milliseconds */
  startsAt: number;
  endsAt: number;
};

/** Changing this, or how shows are dealt, re-deals the whole schedule */
export const STATION_EPOCH = Date.UTC(2026, 0, 1);

/** Small seeded PRNG (mulberry32), identical in every browser */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** The newest shows, by first broadcast, are in heavy rotation */
const RECENT_SHOWS = 6;
/** One slot in this many plays a recent show, the rest play the archive */
const RECENT_EVERY = 4;

const shuffle = <T>(items: T[], next: () => number): T[] => {
  const order = items.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};

/** A pool of shows that airs each of its members once before repeating any */
type Rotation = {
  pool: CatalogueShow[];
  deck: CatalogueShow[];
  last?: CatalogueShow;
};

const draw = (rotation: Rotation, next: () => number) => {
  if (rotation.deck.length === 0) {
    rotation.deck = shuffle(rotation.pool, next);
    // No playing the same show twice running across two deals
    if (rotation.deck[0] === rotation.last)
      rotation.deck.push(rotation.deck.shift()!);
  }
  return (rotation.last = rotation.deck.shift()!);
};

/** Deals slots in order, remembering the ones already dealt */
const createDealer = (shows: CatalogueShow[]) => {
  const newestFirst = shows
    .map((show) => ({
      show,
      from: show.addedAt ? Date.parse(show.addedAt) : -Infinity,
      until: show.removedAt ? Date.parse(show.removedAt) : Infinity,
    }))
    .sort(
      (a, b) =>
        b.show.publishedAt.localeCompare(a.show.publishedAt) ||
        b.show.slug.localeCompare(a.show.slug),
    );
  const changes = newestFirst
    .flatMap(({ from, until }) => [from, until])
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

  const next = random(1);
  const recent: Rotation = { pool: [], deck: [] };
  const archive: Rotation = { pool: [], deck: [] };
  const slots: Slot[] = [];
  let nextChange = -Infinity;

  const update = (at: number) => {
    const onStation = newestFirst
      .filter(({ from, until }) => from <= at && at < until)
      .map(({ show }) => show);
    const latest = onStation.slice(0, RECENT_SHOWS);
    // A show that is new to heavy rotation goes to the front of the queue
    const arrivals = slots.length
      ? latest.filter((show) => !recent.pool.includes(show))
      : [];
    recent.pool = latest;
    recent.deck = [
      ...arrivals,
      ...recent.deck.filter((show) => latest.includes(show)),
    ];
    archive.pool = onStation.slice(RECENT_SHOWS);
    archive.deck = archive.deck.filter((show) => archive.pool.includes(show));
    nextChange = changes.find((change) => change > at) ?? Infinity;
  };

  /** The slot at `index`, or undefined if there is nothing to play */
  return (index: number): Slot | undefined => {
    while (slots.length <= index) {
      const startsAt = slots[slots.length - 1]?.endsAt ?? STATION_EPOCH;
      if (startsAt >= nextChange) update(startsAt);
      const isRecent =
        slots.length % RECENT_EVERY === 0 || archive.pool.length === 0;
      const rotation = isRecent ? recent : archive;
      if (rotation.pool.length === 0) return undefined;
      const show = draw(rotation, next);
      slots.push({ show, startsAt, endsAt: startsAt + show.duration });
    }
    return slots[index];
  };
};

const dealers = new WeakMap<CatalogueShow[], ReturnType<typeof createDealer>>();

/** The slot on air at `now`, followed by the next `upcoming` slots */
export const getSchedule = (
  shows: CatalogueShow[],
  now: number,
  upcoming = 0,
): Slot[] => {
  let deal = dealers.get(shows);
  if (!deal) dealers.set(shows, (deal = createDealer(shows)));

  // Slots are in time order, so find the one on air by doubling then halving
  const isOver = (index: number) => (deal(index)?.endsAt ?? Infinity) <= now;
  let high = 1;
  while (isOver(high)) high *= 2;
  let low = 0;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (isOver(middle)) low = middle + 1;
    else high = middle;
  }

  const slots: Slot[] = [];
  for (let i = 0; i <= upcoming; i++) {
    const slot = deal(low + i);
    if (!slot) break;
    slots.push(slot);
  }
  return slots;
};
