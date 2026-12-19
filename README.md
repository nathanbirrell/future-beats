# Future Beats

An unofficial 24/7 radio station that plays old Soulection Radio shows.

## How the station works

There is no streaming server. The schedule in [src/station/schedule.ts](src/station/schedule.ts)
is worked out from the clock, so everyone who tunes in hears the same moment of the
same show. Audio comes from SoundCloud's official player.

`public/catalogue.json` lists the shows on air. Refresh it with `pnpm catalogue`
and commit the result.

One slot in four plays one of the 6 most recently broadcast shows, so each of
those airs a few times a week. The other slots work through the rest of the
catalogue, and no show repeats until its group has all aired.

Changing the catalogue does not disturb the schedule, because new and removed
shows take effect 3 days after `pnpm catalogue` runs. **Deploy within that time**,
or listeners jump to a different show when the change reaches them. For the same
reason, don't delete shows from the file by hand. Changing how shows are dealt in
`schedule.ts` does re-deal the schedule.

The same command saves a tracklist to `public/tracklists/` for each show: from
the database up to #655, where it stops, and from
[Soulection's tracklist site](https://radio.soulection.com) after that. Commit
those too.

### Weekly refresh

The [Refresh catalogue](.github/workflows/refresh-catalogue.yml) job runs
`pnpm catalogue`'s scripts every Monday (Melbourne time) and opens a pull request
when something changed. It can also be run by hand from the Actions tab. It needs
the `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` repository secrets.

The job merges the pull request once CI passes, unless a show was removed, which
is left for you to check. `natee.biz` then picks the change up within a day.
GitHub turns the schedule off after 60 days without activity in this repository.

## Set-up your dev server

Install [mise](https://mise.jdx.dev), then install Node, pnpm and the dependencies:

```bash
mise trust && mise install
pnpm install
```

Make some certs in `.ssl/*`. The dev server uses HTTPS when they are there:

```bash

brew install nss mkcert
mkcert -install

# Now we want to generate the cert for this project
mkdir .ssl
mkcert -cert-file .ssl/cert.pem -key-file .ssl/key.pem localhost "*.localhost" localhost 127.0.0.1 ::1
```

[Read more](https://geekflare.com/local-dev-environment-ssl/)

Make a `.env.local` file. The Supabase variables are only needed by
`pnpm catalogue`:

```bash
VITE_SUPABASE_URL=https://API_URL.supabase.co
VITE_SUPABASE_ANON_KEY=API_KEY
```

Run your dev server:

```bash
pnpm dev
```

Open [https://localhost:3000](https://localhost:3000) with your browser to see the result.

`pnpm preview` serves the last build.

## Test

```bash
pnpm exec playwright install chromium   # once
pnpm test                               # unit tests, then end-to-end
```

`pnpm test:unit` runs the Vitest tests alone, and `pnpm test:e2e` the Playwright
ones. The end-to-end tests in [e2e/](e2e) build the site and drive it in
Chromium, with a silent stand-in for the SoundCloud widget and a stopped clock.

## Deploy

`pnpm build` writes a static site to `dist/`. The `VITE_*` variables in
`.env.local` are built into it. To serve it from under a path, set
`BASE_PATH`, e.g. `BASE_PATH=/futurebeats pnpm build`.

On its own Cloudflare Pages project (then add a custom domain such as `radio.natee.biz`):

```bash
pnpm build
pnpm dlx wrangler pages deploy dist --project-name future-beats
```

`natee.biz/futurebeats` is built by the `natee.biz` repo itself: its build
clones this repo's `main` branch and builds it, so nothing built is checked in.
It builds a pinned commit, so a change here
goes live only after the pin in `natee.biz`'s `scripts/build-futurebeats.ts` is
updated.
