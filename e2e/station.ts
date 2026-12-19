import { expect, test as base, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  getSchedule,
  type CatalogueShow,
  type Slot,
} from "../src/station/schedule.ts";
import {
  fakeSoundCloud,
  type FakeSoundCloudOptions,
} from "./fakeSoundCloud.ts";

export const catalogue: CatalogueShow[] = JSON.parse(
  readFileSync("public/catalogue.json", "utf8"),
);

/** What the schedule has on air at `time`, then the next three shows */
export const scheduleAt = (time: number) => getSchedule(catalogue, time, 3);

/** An arbitrary show on the schedule, so that tests don't depend on today */
export const slot: Slot = scheduleAt(Date.UTC(2026, 5, 1))[1];

// 1x1 PNG, in place of the cover art on SoundCloud's servers
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/**
 * Opens the station with the clock stopped at `time`. Move it on with
 * `page.clock.runFor`.
 */
export const openStation = async (
  page: Page,
  time: number,
  {
    path = "./",
    noArtwork = false,
    ...player
  }: FakeSoundCloudOptions & { path?: string; noArtwork?: boolean } = {},
) => {
  await page.clock.install({ time: time - 1000 });
  await page.clock.pauseAt(time);

  // Nothing leaves this machine. The routes added after this one take priority
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.abort(),
  );
  await page.route("https://i1.sndcdn.com/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      headers: { "access-control-allow-origin": "*" },
      body: PIXEL,
    }),
  );
  await page.route("https://w.soundcloud.com/player/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.route("https://w.soundcloud.com/player/api.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: fakeSoundCloud(catalogue, player),
    }),
  );
  // The station corrects its clock against this header, which has to agree
  // with the page's stopped clock
  await page.route("**/catalogue.json", async (route) => {
    const response = await route.fetch();
    const shows: CatalogueShow[] = await response.json();
    await route.fulfill({
      response,
      headers: { ...response.headers(), date: new Date(time).toUTCString() },
      // Shows without cover art get the fallback from the site's own files
      json: noArtwork
        ? shows.map((show) => ({ ...show, artwork: null }))
        : shows,
    });
  });

  await page.goto(path);
};

/** Fails any test in which the page throws or logs an error */
export const test = base.extend<{ noPageErrors: void }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
