// Picks the forecast region for a visitor.
//
// Order: a region chosen on the page (saved in a cookie), then Cloudflare's
// IP-based location, then DEFAULT_REGION.
//
// Visits through a privacy relay (iCloud Private Relay, Cloudflare WARP) carry
// the relay's location, which can be far from the visitor. They still get the
// IP guess, but marked as "relay" so the page can say it's uncertain.

import { REGIONS, slugify } from "./naaf.ts";

export const DEFAULT_REGION = "ostlandetMedOslo";

export type RegionSource = "chosen" | "ip" | "relay" | "default";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface LocationInput {
  /** Region id or slug the visitor chose, from the query or the cookie. */
  chosen?: string | null;
  /** From Cloudflare's request.cf, which gives coordinates as strings. */
  ip?: {
    latitude?: string | number;
    longitude?: string | number;
    country?: string;
    asn?: number;
    asOrganization?: string;
  } | null;
}

export interface ResolvedRegion {
  id: string;
  source: RegionSource;
}

/** Further than this from every known place counts as outside Norway. */
const MAX_DISTANCE_KM = 150;

// A few places in each NAAF forecast region. The nearest one decides.
const PLACES: [regionId: string, latitude: number, longitude: number][] = [
  ["ostlandetMedOslo", 59.91, 10.75], // Oslo
  ["ostlandetMedOslo", 59.74, 10.2], // Drammen
  ["ostlandetMedOslo", 59.22, 10.93], // Fredrikstad
  ["ostlandetMedOslo", 59.27, 10.41], // Tønsberg
  ["ostlandetMedOslo", 59.21, 9.61], // Skien
  ["ostlandetMedOslo", 59.96, 11.05], // Lillestrøm
  ["ostlandetMedOslo", 59.67, 9.65], // Kongsberg
  ["sorlandet", 58.15, 8.0], // Kristiansand
  ["sorlandet", 58.46, 8.77], // Arendal
  ["sorlandet", 58.03, 7.46], // Mandal
  ["sorlandet", 58.3, 6.66], // Flekkefjord
  ["rogaland", 58.97, 5.73], // Stavanger
  ["rogaland", 59.41, 5.27], // Haugesund
  ["rogaland", 58.45, 6.0], // Egersund
  ["hordaland", 60.39, 5.32], // Bergen
  ["hordaland", 60.63, 6.42], // Voss
  ["hordaland", 60.07, 6.55], // Odda
  ["hordaland", 59.78, 5.5], // Stord
  ["sognOgFjordane", 61.45, 5.85], // Førde
  ["sognOgFjordane", 61.23, 7.1], // Sogndal
  ["sognOgFjordane", 61.6, 5.03], // Florø
  ["sognOgFjordane", 61.91, 5.99], // Nordfjordeid
  ["moreOgRomsdal", 62.47, 6.15], // Ålesund
  ["moreOgRomsdal", 62.74, 7.16], // Molde
  ["moreOgRomsdal", 63.11, 7.73], // Kristiansund
  ["indreOstlandet", 60.79, 11.07], // Hamar
  ["indreOstlandet", 61.12, 10.47], // Lillehammer
  ["indreOstlandet", 60.8, 10.69], // Gjøvik
  ["indreOstlandet", 60.88, 11.56], // Elverum
  ["indreOstlandet", 60.19, 12.0], // Kongsvinger
  ["indreOstlandet", 60.17, 10.26], // Hønefoss
  ["sentraleFjellstrokISorNorge", 60.53, 8.21], // Geilo
  ["sentraleFjellstrokISorNorge", 62.07, 9.12], // Dombås
  ["sentraleFjellstrokISorNorge", 59.7, 8.05], // Rauland
  ["sentraleFjellstrokISorNorge", 61.25, 8.91], // Beitostølen
  ["trondelag", 63.43, 10.4], // Trondheim
  ["trondelag", 64.01, 11.5], // Steinkjer
  ["trondelag", 62.57, 11.38], // Røros
  ["trondelag", 64.47, 11.5], // Namsos
  ["nordland", 67.28, 14.4], // Bodø
  ["nordland", 66.31, 14.14], // Mo i Rana
  ["nordland", 65.84, 13.19], // Mosjøen
  ["nordland", 68.44, 17.43], // Narvik
  ["nordland", 68.23, 14.57], // Svolvær
  ["troms", 69.65, 18.96], // Tromsø
  ["troms", 68.8, 16.54], // Harstad
  ["troms", 69.23, 17.98], // Finnsnes
  ["finnmark", 69.97, 23.27], // Alta
  ["finnmark", 70.66, 23.68], // Hammerfest
  ["finnmark", 69.73, 30.05], // Kirkenes
  ["finnmark", 70.07, 29.75], // Vadsø
  ["finnmark", 69.47, 25.51], // Karasjok
];

export function resolveRegion(input: LocationInput): ResolvedRegion {
  const chosen = findRegionId(input.chosen);
  if (chosen) return { id: chosen, source: "chosen" };

  const ip = input.ip;
  if (ip && (ip.country === undefined || ip.country === "NO")) {
    const latitude = Number(ip.latitude);
    const longitude = Number(ip.longitude);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      const id = regionAt({ latitude, longitude });
      if (id) return { id, source: isRelay(ip) ? "relay" : "ip" };
    }
  }

  return { id: DEFAULT_REGION, source: "default" };
}

// Networks that iCloud Private Relay and WARP exit from.
// 13335 and 209242: Cloudflare. 20940 and 16625: Akamai. 54113: Fastly.
const RELAY_ASNS = new Set([13335, 209242, 20940, 16625, 54113]);
const RELAY_ORG = /cloudflare|akamai|fastly/i;

/** Whether the IP belongs to a privacy relay rather than the visitor's own network. */
export function isRelay(ip: { asn?: number; asOrganization?: string }): boolean {
  return (ip.asn !== undefined && RELAY_ASNS.has(ip.asn)) || RELAY_ORG.test(ip.asOrganization ?? "");
}

/** The region of the nearest known place, or undefined if outside Norway. */
export function regionAt({ latitude, longitude }: Coordinates): string | undefined {
  let best: { id: string; km: number } | undefined;
  for (const [id, lat, lon] of PLACES) {
    const km = distanceKm(latitude, longitude, lat, lon);
    if (!best || km < best.km) best = { id, km };
  }
  return best && best.km <= MAX_DISTANCE_KM ? best.id : undefined;
}

/** Accepts a region id ("ostlandetMedOslo") or slug ("ostlandet-med-oslo"). */
export function findRegionId(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const slug = value.toLowerCase();
  return REGIONS.find((r) => r.id === value || slugify(r.name) === slug)?.id;
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
