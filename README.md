# pollenvarsel.app

![Screenshot of pollenvarsel](misc/screenshot.png)

Daily pollen forecast for Norway, using data from Norges Astma- og Allergiforbund (NAAF).

## Data

NAAF's forecast page, [pollenvarsel.naaf.no/charts/forecast](https://pollenvarsel.naaf.no/charts/forecast),
is a Next.js page with the forecast embedded as JSON in `<script id="__NEXT_DATA__">`.
`app/naaf.ts` fetches that page, pulls out the JSON and turns it into the app's own types.
It is the only part of the app that knows NAAF's shape.

For now the app only reads mock data. `mock/server.mjs` serves the same HTML page NAAF
does, with made-up forecasts. Using NAAF's real page is planned for later, after asking NAAF.

The user's region is hardcoded in `app/config.ts`.

## Develop

Requires Node 22.18 or newer.

```sh
npm run mock      # mock NAAF page on http://localhost:4000/charts/forecast
npm start         # the app, reading from POLLEN_BASE_URL (default http://localhost:4000)
npm test          # parser and mock server tests
```

Mock scenarios: `in-season` (default), `off-season`, `error` and `slow`. Pick one with
`MOCK_SCENARIO=off-season npm run mock`, or add `?scenario=off-season` to the URL.

To make the mock match NAAF's page exactly, save a copy of the real page as
`mock/recordings/forecast.html`; see `mock/recordings/README.md`.
