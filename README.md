# pollenvarsel.app

![Screenshot of pollenvarsel](misc/screenshot.png)

Daily pollen forecast for Norway, using data from Norges Astma- og Allergiforbund (NAAF). One page that shows today's forecast for where you are, with a region picker at the bottom and a settings page for which pollen types to show and light or dark mode.

Built with [Remix 3](https://remix.run) and runs on Cloudflare Workers.

## How it works

- **Location**: the region is picked in this order: one you chose on the page, Cloudflare's IP-based location (`request.cf`), then Østlandet med Oslo. See `app/location.ts`.
- **Settings**: a chosen region, the pollen types to show (all by default) and light or dark mode (the system's by default), the last two set on `/innstillinger`, are kept together in one `settings` cookie. Nothing is stored until you change something. See `app/settings.ts`.
- **Data**: NAAF's forecast page, [pollenvarsel.naaf.no/charts/forecast](https://pollenvarsel.naaf.no/charts/forecast), is a Next.js page with the forecast embedded as JSON in `<script id="__NEXT_DATA__">`. `app/naaf.ts` scrapes that page and is the only code that knows NAAF's shape.
- **Mock**: for now the app only reads mock data. `mock/page.mjs` returns the same HTML page NAAF serves, with made-up forecasts. The Worker answers it in-process, so a deployed Worker needs nothing else. Using NAAF's real page is planned for later, after asking NAAF.

## Develop

Requires Node 24.3 or newer (Remix 3 asks for it).

```sh
npm install
npm run dev        # the Worker on http://localhost:8787
npm test           # parser, mock and location tests
npm run typecheck
npm run deploy     # to Cloudflare (wrangler login first)
```

Settings live in `wrangler.jsonc` under `vars`:

- `POLLEN_BASE_URL`: `mock` (default) uses the in-Worker mock. A base URL fetches the page from there instead, for example `http://localhost:4000` for the Node mock (`npm run mock`), or later `https://pollenvarsel.naaf.no`.
- `MOCK_SCENARIO`: `in-season` (default) or `off-season`. The Node mock also has `error` and `slow`, and takes `?scenario=` in the URL.

Local dev has no IP location, so it falls back to Østlandet med Oslo.

To make the mock match NAAF's page exactly, save a copy of the real page as `mock/recordings/forecast.html`; see `mock/recordings/README.md`.
