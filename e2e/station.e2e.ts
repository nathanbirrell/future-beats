import { readFileSync } from "node:fs";
import { expect, openStation, scheduleAt, slot, test } from "./station.ts";

const TEN_MINUTES = 10 * 60 * 1000;

const clockTime = (time: number) =>
  new Date(time).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });

test("shows what is on air and the three shows after it", async ({ page }) => {
  const now = slot.startsAt + TEN_MINUTES;
  const [onAir, ...upNext] = scheduleAt(now);
  await openStation(page, now);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    onAir.show.title,
  );
  await expect(page.getByText("On air now")).toBeVisible();
  await expect(page.getByText("10:00", { exact: true })).toBeVisible();

  const items = page.getByRole("listitem");
  await expect(items).toHaveCount(3);
  for (const [i, next] of upNext.entries()) {
    await expect(items.nth(i).locator("time")).toHaveText(
      clockTime(next.startsAt),
    );
    await expect(items.nth(i)).toContainText(next.show.title);
  }
});

test("tunes in to the broadcast, then stops", async ({ page }) => {
  await openStation(page, slot.startsAt + TEN_MINUTES);

  await page.getByRole("button", { name: "Tune in" }).click();
  const stop = page.getByRole("button", { name: "Stop listening" });
  await expect(stop).toHaveAttribute("data-status", "live");
  await expect
    .poll(() => page.evaluate(() => window.fakePlayer.position))
    .toBe(TEN_MINUTES);

  await stop.click();
  await expect(page.getByRole("button", { name: "Tune in" })).toHaveAttribute(
    "data-status",
    "off",
  );
  expect(await page.evaluate(() => window.fakePlayer.playing)).toBe(false);
});

test("plays the next show when one ends", async ({ page }) => {
  const now = slot.endsAt - 5000;
  const [ending, next] = scheduleAt(now);
  await openStation(page, now);

  await page.getByRole("button", { name: "Tune in" }).click();
  const stop = page.getByRole("button", { name: "Stop listening" });
  await expect(stop).toHaveAttribute("data-status", "live");
  expect(await page.evaluate(() => window.fakePlayer.url)).toBe(
    ending.show.soundcloud,
  );

  await page.clock.runFor(8000);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    next.show.title,
  );
  await expect(stop).toHaveAttribute("data-status", "live");
  const player = await page.evaluate(() => ({ ...window.fakePlayer }));
  expect(player.url).toBe(next.show.soundcloud);
  expect(player.playing).toBe(true);
});

test("shows the SoundCloud player when autoplay is blocked", async ({
  page,
}) => {
  await openStation(page, slot.startsAt + TEN_MINUTES, {
    blockAutoplay: true,
  });
  const frame = page.getByTitle("Soundcloud Player");

  await page.getByRole("button", { name: "Tune in" }).click();
  await expect(page.getByText("Tuning in…")).toBeVisible();
  await expect(frame).not.toBeInViewport();

  await page.clock.runFor(6000);
  await expect(page.getByText("Your browser blocked the audio")).toBeVisible();
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toBeInViewport();

  await page.evaluate(() => window.fakePlayer.pressPlay());
  await expect(
    page.getByRole("button", { name: "Stop listening" }),
  ).toHaveAttribute("data-status", "live");
  await expect(frame).not.toBeInViewport();
});

test.describe("built to be served from /futurebeats", () => {
  test("loads its catalogue, tracklists and artwork", async ({
    page,
    baseURL,
  }) => {
    const site = new URL("/futurebeats/", baseURL);
    site.port = "4174";
    const tracks: [number, string][] = JSON.parse(
      readFileSync(`public/tracklists/${slot.show.slug}.json`, "utf8"),
    );
    const [at, name] = tracks[0];

    const paths: string[] = [];
    const failed: string[] = [];
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (url.hostname !== "localhost") return;
      paths.push(url.pathname);
      if (!response.ok()) failed.push(url.pathname);
    });

    await openStation(page, slot.startsAt + at + 1000, {
      path: site.href,
      noArtwork: true,
    });

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      slot.show.title,
    );
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    const artwork = page.locator("main img");
    await expect(artwork).toHaveAttribute(
      "src",
      "/futurebeats/fallback-art.webp",
    );
    await expect
      .poll(() => artwork.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    expect(paths).toContain("/futurebeats/catalogue.json");
    expect(paths).toContain(`/futurebeats/tracklists/${slot.show.slug}.json`);
    expect(paths.filter((path) => !path.startsWith("/futurebeats/"))).toEqual(
      [],
    );
    expect(failed).toEqual([]);
  });
});
