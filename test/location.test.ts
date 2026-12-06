import assert from "node:assert/strict";
import { test } from "node:test";

import { findRegionId, regionAt, resolveRegion } from "../app/location.ts";

test("places map to their NAAF region", () => {
  const cases: [string, number, number, string][] = [
    ["Oslo", 59.91, 10.75, "ostlandetMedOslo"],
    ["Sandvika", 59.89, 10.52, "ostlandetMedOslo"],
    ["Kristiansand", 58.15, 8.0, "sorlandet"],
    ["Sandnes", 58.85, 5.74, "rogaland"],
    ["Bergen", 60.39, 5.32, "hordaland"],
    ["Førde", 61.45, 5.85, "sognOgFjordane"],
    ["Ålesund", 62.47, 6.15, "moreOgRomsdal"],
    ["Hamar", 60.79, 11.07, "indreOstlandet"],
    ["Geilo", 60.53, 8.21, "sentraleFjellstrokISorNorge"],
    ["Trondheim", 63.43, 10.4, "trondelag"],
    ["Bodø", 67.28, 14.4, "nordland"],
    ["Tromsø", 69.65, 18.96, "troms"],
    ["Alta", 69.97, 23.27, "finnmark"],
  ];
  for (const [place, latitude, longitude, region] of cases) {
    assert.equal(regionAt({ latitude, longitude }), region, place);
  }
});

test("far from Norway gives no region", () => {
  assert.equal(regionAt({ latitude: 52.52, longitude: 13.4 }), undefined); // Berlin
});

test("a chosen region wins, then the IP, then the default", () => {
  const ip = { latitude: "63.43", longitude: "10.40", country: "NO" }; // Trondheim

  assert.deepEqual(resolveRegion({ chosen: "troms", ip }), { id: "troms", source: "chosen" });
  assert.deepEqual(resolveRegion({ ip }), { id: "trondelag", source: "ip" });
  assert.deepEqual(resolveRegion({}), { id: "ostlandetMedOslo", source: "default" });
});

test("an IP outside Norway falls back to the default", () => {
  const stockholm = { latitude: "59.33", longitude: "18.07", country: "SE" };
  assert.deepEqual(resolveRegion({ ip: stockholm }), { id: "ostlandetMedOslo", source: "default" });
});

test("an unknown chosen region is ignored", () => {
  assert.deepEqual(resolveRegion({ chosen: "atlantis" }).source, "default");
});

test("regions are found by id or slug", () => {
  assert.equal(findRegionId("more-og-romsdal"), "moreOgRomsdal");
  assert.equal(findRegionId("moreOgRomsdal"), "moreOgRomsdal");
  assert.equal(findRegionId("sentrale-fjellstrok-i-sor-norge"), "sentraleFjellstrokISorNorge");
  assert.equal(findRegionId(""), undefined);
});

test("a visit through a privacy relay is marked as a guess", () => {
  // Logged from an iPhone with iCloud Private Relay, Dec 2026.
  const relay = {
    latitude: "60.14151",
    longitude: "11.17515",
    country: "NO",
    asn: 209242,
    asOrganization: "Cloudflare London, LLC",
  };
  assert.deepEqual(resolveRegion({ ip: relay }), { id: "ostlandetMedOslo", source: "relay" });
  assert.deepEqual(resolveRegion({ ip: { ...relay, asn: undefined } }), {
    id: "ostlandetMedOslo",
    source: "relay",
  });
  assert.deepEqual(resolveRegion({ ip: { ...relay, asn: 2119, asOrganization: "Telenor Norge AS" } }), {
    id: "ostlandetMedOslo",
    source: "ip",
  });
});
