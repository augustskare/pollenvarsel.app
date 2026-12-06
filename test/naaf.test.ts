import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import {
  extractData,
  fetchForecast,
  findRegion,
  NaafParseError,
  normalize,
  parseForecastPage,
  preview,
  REGIONS,
  todayIn,
} from "../app/naaf.ts";
// @ts-ignore: plain JS module
import { createMockServer, loadData, loadTemplate, renderPage, shiftDates } from "../mock/server.mjs";

let server: Server;
let base: string;

before(async () => {
  server = createMockServer({ scenario: "in-season" });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(() => server.close());

describe("mock server", () => {
  test("serves a Next.js page with __NEXT_DATA__", async () => {
    const response = await fetch(`${base}/charts/forecast`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");

    const html = await response.text();
    assert.match(html, /^<!DOCTYPE html>/);
    assert.match(html, /<div id="__next">/);

    const json = JSON.parse(html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)![1]);
    assert.equal(json.page, "/charts/forecast");
    assert.equal(json.gssp, true);
    assert.equal(json.props.__N_SSP, true);
    assert.equal(json.props.pageProps.data.forecastData.length, 3);
    assert.equal(json.props.pageProps.data.regionsData.length, 12);
  });

  test("moves the forecast to today, tomorrow and the day after", async () => {
    const now = new Date("2026-12-05T23:30:00Z"); // 00:30 on 6 Dec in Oslo
    const data = shiftDates(loadData("in-season"), now);
    assert.deepEqual(
      data.forecastData.map((d: { date: string }) => d.date),
      ["2026-12-06", "2026-12-07", "2026-12-08"]
    );
  });

  test("serves the Next.js data route too", async () => {
    const response = await fetch(`${base}/_next/data/mock/charts/forecast.json`);
    const json = (await response.json()) as any;
    assert.equal(json.pageProps.data.regionsData.length, 12);
  });

  test("off-season has no days", async () => {
    const html = await (await fetch(`${base}/charts/forecast?scenario=off-season`)).text();
    assert.deepEqual(extractData(html).forecastData, []);
    assert.match(html, /Pollenvarsel er ikke tilgjengelig\./);
  });

  test("error scenario returns 500", async () => {
    const response = await fetch(`${base}/charts/forecast?scenario=error`);
    assert.equal(response.status, 500);
  });

  test("escapes data so it can't break out of the script tag", () => {
    const data = loadData("in-season");
    data.regionsData[0].textForecast = "</script><b>& $1 \u2028";
    const html = renderPage(loadTemplate(), data);
    assert.equal(html.match(/<\/script>/g)!.length, loadTemplate().match(/<\/script>/g)!.length);
    assert.equal(extractData(html).regionsData[0].textForecast, "</script><b>& $1 \u2028");
  });
});

describe("parsing the page", () => {
  test("in season: all regions, three days, labelled from today", async () => {
    const regions = await fetchForecast(base);

    assert.equal(regions.length, 12);
    assert.deepEqual(
      regions.map((r) => r.id),
      REGIONS.map((r) => r.id)
    );

    const oslo = findRegion(regions, "ostlandetMedOslo")!;
    assert.equal(oslo.name, "Østlandet med Oslo");
    assert.equal(oslo.slug, "ostlandet-med-oslo");
    assert.match(oslo.textForecast, /bjørkepollen/);
    assert.deepEqual(
      oslo.forecast.map((d) => d.label),
      ["I dag", "I morgen", "I overmorgen"]
    );

    const today = oslo.forecast[0];
    assert.equal(today.distribution, 4);
    assert.deepEqual(
      today.pollen.map((p) => [p.name, p.distribution, p.description]),
      [
        ["Hassel", 0, "Ingen"],
        ["Or", 1, "Beskjeden"],
        ["Salix", 2, "Moderat"],
        ["Bjørk", 4, "Ekstrem"],
        ["Gress", 0, "Ingen"],
        ["Burot", 0, "Ingen"],
      ]
    );
    assert.equal(
      today.description,
      "Ekstrem spredning fra bjørk, moderat spredning fra salix og beskjeden spredning fra or."
    );

    assert.equal(findRegion(regions, "finnmark")!.forecast[0].description, "Ingen spredning av pollen.");
    assert.equal(findRegion(regions, "sentrale-fjellstrok-i-sor-norge")!.id, "sentraleFjellstrokISorNorge");
  });

  test("today's forecast is the day dated today in Oslo", async () => {
    const oslo = findRegion(await fetchForecast(base), "ostlandetMedOslo")!;
    assert.equal(todayIn(oslo)?.label, "I dag");
    const nextWeek = new Date(Date.now() + 7 * 86_400_000);
    assert.equal(todayIn(oslo, nextWeek), undefined);
  });

  test("off season: regions without days", async () => {
    const html = await (await fetch(`${base}/charts/forecast?scenario=off-season`)).text();
    const regions = parseForecastPage(html);
    assert.equal(regions.length, 12);
    assert.ok(regions.every((r) => r.forecast.length === 0));
    assert.equal(preview(regions[0]).description, "Pollenvarsel er ikke tilgjengelig.");
  });

  test("an error page fails loudly", async () => {
    const failing = createMockServer({ scenario: "error" });
    await new Promise<void>((resolve) => failing.listen(0, resolve));
    try {
      const port = (failing.address() as AddressInfo).port;
      await assert.rejects(fetchForecast(`http://localhost:${port}`), /500/);
    } finally {
      failing.close();
    }
  });

  test("a page without __NEXT_DATA__ names what is missing", () => {
    assert.throws(() => parseForecastPage("<html></html>"), NaafParseError);
    assert.throws(
      () => parseForecastPage('<script id="__NEXT_DATA__">{"props":{"pageProps":{}}}</script>'),
      /props\.pageProps\.data/
    );
  });

  test("tolerates other date formats, missing values and unknown regions", () => {
    const regions = normalize(
      {
        forecastData: [
          { date: "2027-04-21T00:00:00", regions: [{ id: "nyRegion", pollen: { bjork: 2 } }] },
          { date: "2027-04-20T22:00:00Z", regions: [{ id: "troms", pollen: { bjork: null, or: 7 } }] },
        ],
        regionsData: [],
      },
      new Date("2027-04-21T08:00:00Z")
    );
    const troms = findRegion(regions, "troms")!;
    assert.equal(troms.forecast[0].date, "2027-04-21");
    assert.equal(troms.forecast[0].label, "I dag");
    assert.equal(troms.forecast[0].pollen.find((p) => p.id === "or")!.distribution, 4);
    assert.equal(troms.forecast[0].pollen.find((p) => p.id === "bjork")!.distribution, 0);
    assert.equal(findRegion(regions, "nyRegion")!.forecast[0].pollen.find((p) => p.id === "bjork")!.distribution, 2);
  });
});

// Real copies of NAAF's page, if any have been recorded.
const recordings = path.join(import.meta.dirname, "..", "mock", "recordings");
for (const file of fs.readdirSync(recordings).filter((f) => f.endsWith(".html"))) {
  test(`parses the recording ${file}`, () => {
    const regions = parseForecastPage(fs.readFileSync(path.join(recordings, file), "utf8"));
    assert.ok(regions.length >= 12);
  });
}
