# Recordings of NAAF's real forecast page

Drop a saved copy of NAAF's page here as `forecast.html` and the mock server
uses it as its template instead of `../template.html`. The server keeps the
recorded HTML as is and only swaps the JSON inside
`<script id="__NEXT_DATA__">` for the mock data.

Record it from any machine that can reach naaf.no:

```sh
curl -A "pollenvarsel.app" https://pollenvarsel.naaf.no/charts/forecast \
  > mock/recordings/forecast.html
```

Keep the original too, named by date (for example `forecast-2027-04.html`),
so the tests can parse NAAF's real data as well as the mock's. Out of season
the page has no forecast, so record again once the season starts.
