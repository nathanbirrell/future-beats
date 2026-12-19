# Future Beats

An unofficial 24/7 radio station that plays old Soulection Radio shows.

## How the station works

There is no streaming server. The schedule in [src/station/schedule.ts](src/station/schedule.ts)
is worked out from the clock, so everyone who tunes in hears the same moment of the
same show. Audio comes from SoundCloud's official player.

`public/catalogue.json` lists the shows on air. Refresh it with `pnpm catalogue`
and commit the result. Changing the catalogue re-deals the schedule, so listeners
jump to a different show at the next reload.

The same command saves a tracklist to `public/tracklists/` for each show after
#655, where the database stops, from
[Soulection's tracklist site](https://radio.soulection.com). Commit those too.

## Set-up your dev server

Install [mise](https://mise.jdx.dev), then install Node, pnpm and the dependencies:

```bash
mise trust && mise install
pnpm install
```

Make some certs in `.ssl/*`:

```bash

brew install nss mkcert
mkcert -install

# Now we want to generate the cert for this project
mkdir .ssl
mkcert -cert-file .ssl/cert.pem -key-file .ssl/key.pem localhost "*.localhost" localhost 127.0.0.1 ::1
```

[Read more](https://geekflare.com/local-dev-environment-ssl/)

Make a `.env.local` file:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://API_URL.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=API_KEY
NEXT_PUBLIC_GITHUB_PROJECT=https://github.com/nathanbirrell/future-beats
NEXT_PUBLIC_SUPPORT_LINK=SUPPORT_URL
```

Run your dev server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Test

```bash
pnpm test
```

## Deploy

`pnpm build` writes a static site to `out/`. The `NEXT_PUBLIC_*` variables in
`.env.local` are built into it.

On its own Cloudflare Pages project (then add a custom domain such as `radio.natee.biz`):

```bash
pnpm build
pnpm dlx wrangler pages deploy out --project-name future-beats
```

`natee.biz/futurebeats` is built by the `natee.biz` repo itself: its build
clones this repo's `main` branch and builds it, so nothing built is checked in.
A push here goes live at the next `natee.biz` deploy.
