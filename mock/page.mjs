// The mock of NAAF's forecast page, without any Node APIs, so it runs in
// both the Node mock server (mock/server.mjs) and the Cloudflare Worker.
//
// It returns the same HTML page NAAF serves: a Next.js page with the forecast
// embedded as JSON in <script id="__NEXT_DATA__">. Only the data is made up.

import inSeason from "./data/in-season.json" with { type: "json" };
import offSeason from "./data/off-season.json" with { type: "json" };

export const SCENARIOS = ["in-season", "off-season", "error", "slow"];
const SLOW_MS = 3000;

const NEXT_DATA = /(<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>)([\s\S]*?)(<\/script>)/i;
const MARKUP = /<!--mock:markup-->[\s\S]*?<!--\/mock:markup-->/;

/** Moves the forecast's days to today, tomorrow, … in Norwegian time. */
export function shiftDates(data, now = new Date()) {
  const dates = [...new Set(data.forecastData.map((d) => d.date.slice(0, 10)))].sort();
  const today = Date.parse(osloDate(now));
  const map = new Map(
    dates.map((date, i) => [date, new Date(today + i * 86_400_000).toISOString().slice(0, 10)])
  );
  return {
    ...data,
    forecastData: data.forecastData.map((day) => ({
      ...day,
      date: map.get(day.date.slice(0, 10)) + day.date.slice(10),
    })),
  };
}

/** Puts data into the page the way Next.js does. */
export function renderPage(template, data) {
  const match = NEXT_DATA.exec(template);
  if (!match) throw new Error("Template has no <script id=\"__NEXT_DATA__\">");

  const nextData = JSON.parse(match[2]);
  nextData.props.pageProps.data = data;

  // Use a function so `$` in the data isn't read as a replacement pattern.
  let html = template.replace(NEXT_DATA, (_, open, _old, close) => open + htmlEscapeJson(JSON.stringify(nextData)) + close);
  html = html.replace(MARKUP, () => `<!--mock:markup-->${renderMarkup(data)}<!--/mock:markup-->`);
  return html;
}

// Next.js escapes these so the JSON can't break out of the <script> tag.
function htmlEscapeJson(json) {
  return json.replace(/[&><\u2028\u2029]/g, (c) => {
    return { "&": "\\u0026", ">": "\\u003e", "<": "\\u003c", "\u2028": "\\u2028", "\u2029": "\\u2029" }[c];
  });
}

// Rough stand-in for the visible page. NAAF's real markup is unknown until a
// recording exists; the app never reads it.
const REGION_NAMES = {
  ostlandetMedOslo: "Østlandet med Oslo",
  sorlandet: "Sørlandet",
  rogaland: "Rogaland",
  hordaland: "Hordaland",
  sognOgFjordane: "Sogn og Fjordane",
  moreOgRomsdal: "Møre og Romsdal",
  indreOstlandet: "Indre Østlandet",
  sentraleFjellstrokISorNorge: "Sentrale fjellstrøk i Sør-Norge",
  trondelag: "Trøndelag",
  nordland: "Nordland",
  troms: "Troms",
  finnmark: "Finnmark",
};
const DAY_NAMES = ["I dag", "I morgen", "I overmorgen"];
const LEVELS = ["Ingen", "Beskjeden", "Moderat", "Kraftig", "Ekstrem"];

function renderMarkup(data) {
  return data.regionsData
    .map(({ id, textForecast }) => {
      const days = DAY_NAMES.map((label, i) => {
        const region = data.forecastData[i]?.regions.find((r) => r.id === id);
        const body = region
          ? `<ul>${Object.entries(region.pollen)
              .map(([type, level]) => `<li>${escapeHtml(type)}: ${LEVELS[level] ?? level}</li>`)
              .join("")}</ul>`
          : "<p>Pollenvarsel er ikke tilgjengelig.</p>";
        return `<h4>${label}</h4>${body}`;
      }).join("");
      const text = textForecast ? `<p>${escapeHtml(textForecast)}</p>` : "";
      return `<section><h3>${escapeHtml(REGION_NAMES[id] ?? id)}</h3>${text}${days}</section>`;
    })
    .join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function osloDate(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function loadData(scenario) {
  return structuredClone(scenario === "off-season" ? offSeason : inSeason);
}

/**
 * Answers a request the way pollenvarsel.naaf.no would.
 * `template` is the page to fill: mock/template.html or a real recording.
 */
export async function handleMockRequest(request, { template, scenario: defaultScenario = "in-season" }) {
  const url = new URL(request.url);
  const scenario = url.searchParams.get("scenario") || defaultScenario;

  if (!SCENARIOS.includes(scenario)) {
    return new Response(`Unknown scenario "${scenario}". Use one of: ${SCENARIOS.join(", ")}\n`, {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const isPage = url.pathname === "/charts/forecast";
  const isDataRoute = /^\/_next\/data\/[^/]+\/charts\/forecast\.json$/.test(url.pathname);
  if (!isPage && !isDataRoute) {
    return new Response("Not found. Try /charts/forecast\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  if (scenario === "error") {
    return new Response("<!DOCTYPE html><html><body><h1>500 - Internal Server Error</h1></body></html>", {
      status: 500,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (scenario === "slow") {
    await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
  }

  const data = shiftDates(loadData(scenario));

  if (isDataRoute) {
    return Response.json({ pageProps: { data }, __N_SSP: true });
  }
  return new Response(renderPage(template, data), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
