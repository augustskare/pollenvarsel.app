// The visitor's settings: a chosen region, the pollen types they care about,
// and light or dark. All live in one cookie, stored as a query string:
//
//   settings=region%3Dtroms%26pollen%3Dbjork%2Cgress%26theme%3Ddark
//
// Nothing is stored until the visitor changes something. No region means the
// detected one; no pollen entry means all types; no theme follows the system.

import { POLLEN_TYPES, type NaafPollenKey } from "./naaf.ts";
import { findRegionId } from "./location.ts";

export const COOKIE = "settings";
const ONE_YEAR = 60 * 60 * 24 * 365;

export type Theme = "light" | "dark";

export interface Settings {
  /** Region id, if the visitor picked one. */
  region?: string;
  /** Pollen types to show, in season order. */
  pollen: NaafPollenKey[];
  /** Light or dark, if the visitor picked one. Otherwise the system decides. */
  theme?: Theme;
}

const ALL_POLLEN = POLLEN_TYPES.map((p) => p.id);

export function defaultSettings(): Settings {
  return { pollen: [...ALL_POLLEN] };
}

/** Reads settings from a Cookie header. Unknown values are dropped. */
export function readSettings(cookieHeader: string | null): Settings {
  const raw = cookieValue(cookieHeader, COOKIE);
  if (!raw) return defaultSettings();

  const params = new URLSearchParams(raw);
  const region = findRegionId(params.get("region"));
  const pollen = params.has("pollen")
    ? parsePollen(params.get("pollen")!.split(","))
    : [...ALL_POLLEN];

  const theme = parseTheme(params.get("theme"));

  return { ...(region && { region }), pollen, ...(theme && { theme }) };
}

/** A Set-Cookie header value that stores these settings for a year. */
export function settingsCookie(settings: Settings): string {
  const params = new URLSearchParams();
  if (settings.region) params.set("region", settings.region);
  if (!sameAsAll(settings.pollen)) params.set("pollen", settings.pollen.join(","));
  if (settings.theme) params.set("theme", settings.theme);
  return `${COOKIE}=${encodeURIComponent(params.toString())}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax; HttpOnly`;
}

/** A Set-Cookie header value that deletes the settings, back to the defaults. */
export function clearSettingsCookie(): string {
  return `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly`;
}

/** Keeps known pollen types, in season order. */
export function parsePollen(values: unknown[]): NaafPollenKey[] {
  const wanted = new Set(values.map(String));
  return ALL_POLLEN.filter((id) => wanted.has(id));
}

/** Light or dark. Anything else, such as "system", means no choice. */
export function parseTheme(value: unknown): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}

function sameAsAll(pollen: NaafPollenKey[]): boolean {
  return pollen.length === ALL_POLLEN.length && ALL_POLLEN.every((id) => pollen.includes(id));
}

function cookieValue(header: string | null, name: string): string | null {
  for (const part of header?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(value.join("=")) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}
