// Mock of NAAF's pollen forecast page, pollenvarsel.naaf.no/charts/forecast.
//
// Returns the same HTML page NAAF serves: a Next.js page with the forecast
// embedded as JSON in <script id="__NEXT_DATA__">. Only the data is made up.
//
//   npm run mock                       # http://localhost:4000/charts/forecast
//   MOCK_SCENARIO=off-season npm run mock
//   curl 'http://localhost:4000/charts/forecast?scenario=error'
//
// Scenarios: in-season (default), off-season, error, slow.
// If mock/recordings/forecast.html exists it is used as the page template
// instead of mock/template.html. See mock/recordings/README.md.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));

export const SCENARIOS = ["in-season", "off-season", "error", "slow"];
const SLOW_MS = 3000;

const NEXT_DATA = /(<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>)([\s\S]*?)(<\/script>)/i;
const MARKUP = /<!--mock:markup-->[\s\S]*?<!--\/mock:markup-->/;

export function loadTemplate() {
  const recording = path.join(dir, "recordings", "forecast.html");
  const file = fs.existsSync(recording) ? recording : path.join(dir, "template.html");
  return fs.readFileSync(file, "utf8");
}

export function loadData(scenario) {
  const name = scenario === "off-season" ? "off-season" : "in-season";
  return JSON.parse(fs.readFileSync(path.join(dir, "data", `${name}.json`), "utf8"));
}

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

export function createMockServer({ scenario: defaultScenario = process.env.MOCK_SCENARIO || "in-season" } = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const scenario = url.searchParams.get("scenario") || defaultScenario;

    if (!SCENARIOS.includes(scenario)) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end(`Unknown scenario "${scenario}". Use one of: ${SCENARIOS.join(", ")}\n`);
    }

    const isPage = url.pathname === "/charts/forecast";
    const isDataRoute = /^\/_next\/data\/[^/]+\/charts\/forecast\.json$/.test(url.pathname);
    if (!isPage && !isDataRoute) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found. Try /charts/forecast\n");
    }

    if (scenario === "error") {
      res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
      return res.end("<!DOCTYPE html><html><body><h1>500 - Internal Server Error</h1></body></html>");
    }
    if (scenario === "slow") {
      await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    }

    const data = shiftDates(loadData(scenario));

    if (isDataRoute) {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ pageProps: { data }, __N_SSP: true }));
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(renderPage(loadTemplate(), data));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4000;
  createMockServer().listen(port, () => {
    console.log(`Mock NAAF server on http://localhost:${port}/charts/forecast`);
  });
}
