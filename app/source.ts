// Where the forecast comes from.
//
// POLLEN_BASE_URL unset or "mock": the mock of NAAF's page, answered inside
// the Worker (mock/page.mjs). Otherwise the page at that base URL: the Node
// mock (http://localhost:4000) or, later, https://pollenvarsel.naaf.no.
//
// Either way the app gets NAAF's HTML page and scrapes it with app/naaf.ts.

import { fetchForecast, type Region } from "./naaf.ts";
// @ts-ignore: plain JS module
import { handleMockRequest } from "../mock/page.mjs";
import template from "../mock/template.html";

export interface Env {
  POLLEN_BASE_URL?: string;
  MOCK_SCENARIO?: string;
}

const CACHE_MS = 15 * 60 * 1000;
let cache: { key: string; at: number; regions: Promise<Region[]> } | undefined;

export function getForecast(env: Env, now = new Date()): Promise<Region[]> {
  const base = env.POLLEN_BASE_URL || "mock";
  const key = `${base}|${env.MOCK_SCENARIO ?? ""}`;

  if (cache && cache.key === key && now.getTime() - cache.at < CACHE_MS) {
    return cache.regions;
  }

  const regions =
    base === "mock"
      ? fetchForecast("https://mock.invalid", {
          now,
          fetcher: (input) =>
            handleMockRequest(new Request(input), { template, scenario: env.MOCK_SCENARIO }),
        })
      : fetchForecast(base, { now });

  // Don't keep a failed fetch around.
  regions.catch(() => {
    if (cache?.regions === regions) cache = undefined;
  });
  cache = { key, at: now.getTime(), regions };
  return regions;
}
