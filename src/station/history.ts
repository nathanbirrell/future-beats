import type { CatalogueShow } from "./schedule.ts";

/**
 * How far ahead a change to the catalogue takes effect. It has to be deployed,
 * and picked up by open tabs, before then
 */
export const LEAD_TIME_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Merges a freshly built catalogue into the previous one without disturbing the
 * schedule that has already been dealt: additions and removals are dated in the
 * future, and what the schedule is worked out from stays as it was
 */
export const keepHistory = (
  previous: CatalogueShow[],
  found: CatalogueShow[],
  now: number,
): CatalogueShow[] => {
  const effective = new Date(now + LEAD_TIME_MS).toISOString();
  const before = new Map(previous.map((show) => [show.slug, show]));
  const after = new Map(found.map((show) => [show.slug, show]));
  const slugs = new Set([...before.keys(), ...after.keys()]);

  return [...slugs]
    .sort((a, b) => Number(a) - Number(b))
    .map((slug) => {
      const old = before.get(slug);
      const show = after.get(slug);
      if (!old) return { ...show!, addedAt: effective };
      if (!show) return { ...old, removedAt: old.removedAt ?? effective };
      // Once a removal has happened it is part of history, so it stands
      if (old.removedAt && Date.parse(old.removedAt) <= now) return old;
      return {
        ...show,
        publishedAt: old.publishedAt,
        duration: old.duration,
        addedAt: old.addedAt,
      };
    });
};
