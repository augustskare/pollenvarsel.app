import assert from "node:assert/strict";
import { test } from "node:test";

import { POLLEN_TYPES } from "../app/naaf.ts";
import { clearSettingsCookie, parsePollen, readSettings, settingsCookie } from "../app/settings.ts";

const ALL = POLLEN_TYPES.map((p) => p.id);

/** The Cookie header a browser would send back for a Set-Cookie value. */
function sentBack(setCookie: string): string {
  return setCookie.split(";")[0];
}

test("no cookie: no region and every pollen type", () => {
  assert.deepEqual(readSettings(null), { pollen: ALL });
  assert.deepEqual(readSettings("other=1"), { pollen: ALL });
});

test("region and pollen types survive a round trip in one cookie", () => {
  const cookie = settingsCookie({ region: "troms", pollen: ["bjork", "gress"] });
  assert.match(cookie, /^settings=/);
  assert.match(cookie, /Max-Age=31536000/);
  assert.deepEqual(readSettings(sentBack(cookie)), { region: "troms", pollen: ["bjork", "gress"] });
});

test("a region alone keeps every pollen type", () => {
  const cookie = settingsCookie({ region: "nordland", pollen: ALL });
  assert.deepEqual(readSettings(sentBack(cookie)), { region: "nordland", pollen: ALL });
});

test("turning every type off is remembered", () => {
  const cookie = settingsCookie({ pollen: [] });
  assert.deepEqual(readSettings(sentBack(cookie)), { pollen: [] });
});

test("unknown values are dropped and pollen keeps season order", () => {
  assert.deepEqual(parsePollen(["gress", "nope", "hassel"]), ["hassel", "gress"]);
  const raw = encodeURIComponent("region=atlantis&pollen=gress,nope");
  assert.deepEqual(readSettings(`settings=${raw}`), { pollen: ["gress"] });
  assert.deepEqual(readSettings("settings=%E0%A4%A"), { pollen: ALL });
});

test("clearing the cookie deletes it and reads back as defaults", () => {
  const cookie = clearSettingsCookie();
  assert.match(cookie, /^settings=;/);
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /Path=\//);
  assert.deepEqual(readSettings(sentBack(cookie)), { pollen: ALL });
});
