// Reads NAAF's pollen forecast page and turns it into the app's own types.
//
// pollenvarsel.naaf.no/charts/forecast is a Next.js page. Its data is not
// served by an API but embedded as JSON in <script id="__NEXT_DATA__">.
// This module scrapes that page (or the local mock of it) and is the only
// place in the app that knows NAAF's shape.
//
// Kept free of framework and runtime imports so it runs on Workers and in
// plain `node --test`.

// ---------------------------------------------------------------------------
// NAAF's shape: what sits under props.pageProps.data in __NEXT_DATA__

export type NaafPollenKey = "hassel" | "or" | "salix" | "bjork" | "gress" | "burot";

export interface NaafForecastData {
  forecastData: {
    date: string;
    regions: {
      id: string;
      pollen: Partial<Record<NaafPollenKey, number | null>>;
    }[];
  }[];
  regionsData: { id: string; textForecast: string }[];
}

// ---------------------------------------------------------------------------
// The app's shape

export interface Pollen {
  id: NaafPollenKey;
  name: string;
  distribution: number;
  description: string;
}

export interface Day {
  /** Calendar date, YYYY-MM-DD */
  date: string;
  /** "I dag", "I morgen", "I overmorgen" … */
  label: string;
  /** Highest pollen level that day, 0–4 */
  distribution: number;
  description: string;
  pollen: Pollen[];
}

export interface Region {
  id: string;
  name: string;
  slug: string;
  textForecast: string;
  forecast: Day[];
}

export interface RegionPreview {
  id: string;
  name: string;
  slug: string;
  description: string;
}

// ---------------------------------------------------------------------------
// Static tables NAAF's data refers to but doesn't carry

export const REGIONS: { id: string; name: string }[] = [
  { id: "ostlandetMedOslo", name: "Østlandet med Oslo" },
  { id: "sorlandet", name: "Sørlandet" },
  { id: "rogaland", name: "Rogaland" },
  { id: "hordaland", name: "Hordaland" },
  { id: "sognOgFjordane", name: "Sogn og Fjordane" },
  { id: "moreOgRomsdal", name: "Møre og Romsdal" },
  { id: "indreOstlandet", name: "Indre Østlandet" },
  { id: "sentraleFjellstrokISorNorge", name: "Sentrale fjellstrøk i Sør-Norge" },
  { id: "trondelag", name: "Trøndelag" },
  { id: "nordland", name: "Nordland" },
  { id: "troms", name: "Troms" },
  { id: "finnmark", name: "Finnmark" },
];

/** In season order. */
export const POLLEN_TYPES: { id: NaafPollenKey; name: string }[] = [
  { id: "hassel", name: "Hassel" },
  { id: "or", name: "Or" },
  { id: "salix", name: "Salix" },
  { id: "bjork", name: "Bjørk" },
  { id: "gress", name: "Gress" },
  { id: "burot", name: "Burot" },
];

export const LEVELS = ["Ingen", "Beskjeden", "Moderat", "Kraftig", "Ekstrem"];

export const NOT_AVAILABLE = "Pollenvarsel er ikke tilgjengelig.";

const TIME_ZONE = "Europe/Oslo";

// ---------------------------------------------------------------------------
// Fetch + parse

export class NaafParseError extends Error {
  override name = "NaafParseError";
}

/**
 * Fetches NAAF's forecast page from `base` (NAAF or the mock) and parses it.
 * `fetcher` defaults to the global fetch; the Worker passes the in-process mock.
 */
export async function fetchForecast(
  base: string,
  { now = new Date(), fetcher = fetch }: { now?: Date; fetcher?: typeof fetch } = {}
): Promise<Region[]> {
  const url = new URL("/charts/forecast", base).toString();
  const response = await fetcher(url, {
    headers: { "User-Agent": "pollenvarsel.app" },
  });
  if (!response.ok) {
    throw new Error(`Fetching ${url} failed: ${response.status} ${response.statusText}`);
  }
  return parseForecastPage(await response.text(), now);
}

/** HTML page → the app's regions. */
export function parseForecastPage(html: string, now = new Date()): Region[] {
  return normalize(extractData(html), now);
}

/** Step 1 and 2: pull __NEXT_DATA__ out of the HTML and check its shape. */
export function extractData(html: string): NaafForecastData {
  const match = html.match(
    /<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (!match) {
    throw new NaafParseError("No <script id=\"__NEXT_DATA__\"> in the page");
  }

  let json: any;
  try {
    json = JSON.parse(match[1]);
  } catch (error) {
    throw new NaafParseError(`__NEXT_DATA__ is not valid JSON: ${(error as Error).message}`);
  }

  const data = json?.props?.pageProps?.data;
  if (!data || typeof data !== "object") {
    throw new NaafParseError("__NEXT_DATA__ has no props.pageProps.data");
  }
  if (!Array.isArray(data.forecastData)) {
    throw new NaafParseError("props.pageProps.data.forecastData is not an array");
  }
  if (!Array.isArray(data.regionsData)) {
    throw new NaafParseError("props.pageProps.data.regionsData is not an array");
  }
  return data as NaafForecastData;
}

/** Steps 3 to 8: NAAF's data → the app's regions, in the order of REGIONS. */
export function normalize(data: NaafForecastData, now = new Date()): Region[] {
  const today = osloDate(now);
  const days = [...data.forecastData].sort((a, b) =>
    toDateString(a.date).localeCompare(toDateString(b.date))
  );

  const known = new Set(REGIONS.map((r) => r.id));
  const unknown = [
    ...data.regionsData.map((r) => r.id),
    ...days.flatMap((d) => d.regions.map((r) => r.id)),
  ].filter((id) => !known.has(id));
  const regions = [
    ...REGIONS,
    ...[...new Set(unknown)].map((id) => ({ id, name: id })),
  ];

  return regions.map(({ id, name }) => {
    const text = data.regionsData.find((r) => r.id === id)?.textForecast ?? "";

    const forecast: Day[] = days.flatMap((day) => {
      const entry = day.regions.find((r) => r.id === id);
      if (!entry) return [];

      const date = toDateString(day.date);
      const pollen: Pollen[] = POLLEN_TYPES.map((type) => {
        const distribution = toLevel(entry.pollen?.[type.id]);
        return {
          id: type.id,
          name: type.name,
          distribution,
          description: LEVELS[distribution],
        };
      });

      return [
        {
          date,
          label: dayLabel(date, today),
          distribution: Math.max(0, ...pollen.map((p) => p.distribution)),
          description: describe(pollen),
          pollen,
        },
      ];
    });

    return { id, name, slug: slugify(name), textForecast: text, forecast };
  });
}

// ---------------------------------------------------------------------------
// Views the routes use

export function preview(region: Region): RegionPreview {
  return {
    id: region.id,
    name: region.name,
    slug: region.slug,
    description: region.forecast[0]?.description ?? NOT_AVAILABLE,
  };
}

/** The region's forecast for today in Oslo, if NAAF has one. */
export function todayIn(region: Region, now = new Date()): Day | undefined {
  const today = osloDate(now);
  return region.forecast.find((day) => day.date === today);
}

export function findRegion(regions: Region[], slugOrId: string): Region | undefined {
  return regions.find((r) => r.slug === slugOrId || r.id === slugOrId);
}

// ---------------------------------------------------------------------------
// Helpers

function toLevel(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(LEVELS.length - 1, Math.max(0, Math.round(n)));
}

/** Accepts "2027-04-20", "2027-04-20T00:00:00", "2027-04-20T00:00:00Z" … */
function toDateString(value: string): string {
  const plain = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (plain && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)) return plain[1];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new NaafParseError(`Unknown date format: ${JSON.stringify(value)}`);
  }
  return osloDate(date);
}

function osloDate(date: Date): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const relative = new Intl.RelativeTimeFormat("no", { numeric: "auto" });

function dayLabel(date: string, today: string): string {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  return capitalize(relative.format(days, "day"));
}

/** "Beskjeden spredning fra or og hassel, moderat spredning fra salix." */
export function describe(pollen: Pollen[]): string {
  const byLevel = new Map<number, string[]>();
  for (const p of pollen) {
    if (!p.distribution) continue;
    byLevel.set(p.distribution, [...(byLevel.get(p.distribution) ?? []), p.name.toLowerCase()]);
  }
  if (!byLevel.size) return "Ingen spredning av pollen.";

  const parts = [...byLevel.entries()]
    .sort(([a], [b]) => b - a)
    .map(([level, names]) => `${LEVELS[level].toLowerCase()} spredning fra ${listFormat(names)}`);
  return capitalize(listFormat(parts)) + ".";
}

function listFormat(items: string[]): string {
  // @ts-ignore: Intl.ListFormat is missing from TypeScript 4.3's lib
  return new Intl.ListFormat("no").format(items);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .replace(/å/g, "a")
    .replace(/\s+/g, "-");
}
