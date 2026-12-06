// Node server for the mock of NAAF's forecast page.
//
//   npm run mock                       # http://localhost:4000/charts/forecast
//   MOCK_SCENARIO=off-season npm run mock
//   curl 'http://localhost:4000/charts/forecast?scenario=error'
//
// Scenarios: in-season (default), off-season, error, slow.
// If mock/recordings/forecast.html exists it is used as the page template
// instead of mock/template.html. See mock/recordings/README.md.
// The Worker serves the same mock in-process; see app/source.ts.
// (The Worker always uses mock/template.html, not recordings.)

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { handleMockRequest } from "./page.mjs";

export { SCENARIOS, loadData, renderPage, shiftDates } from "./page.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));

export function loadTemplate() {
  const recording = path.join(dir, "recordings", "forecast.html");
  const file = fs.existsSync(recording) ? recording : path.join(dir, "template.html");
  return fs.readFileSync(file, "utf8");
}

export function createMockServer({ scenario = process.env.MOCK_SCENARIO || "in-season" } = {}) {
  return http.createServer(async (req, res) => {
    const request = new Request(new URL(req.url, "http://localhost"));
    const response = await handleMockRequest(request, { template: loadTemplate(), scenario });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    Readable.fromWeb(response.body).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4000;
  createMockServer().listen(port, () => {
    console.log(`Mock NAAF server on http://localhost:${port}/charts/forecast`);
  });
}
