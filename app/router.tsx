import { render } from "remix/middleware/render";
import { createRouter } from "remix/router";

import { findRegion, REGIONS } from "./naaf.ts";
import { findRegionId, parseCoordinates, resolveRegion } from "./location.ts";
import { ForecastPage, ErrorPage } from "./page.tsx";
import { routes } from "./routes.ts";
import { getForecast, type Env } from "./source.ts";

const COOKIE = "region";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Cloudflare's request.cf, the parts we use. */
export interface RequestGeo {
  country?: string;
  latitude?: string;
  longitude?: string;
}

export function createApp(env: Env) {
  const router = createRouter({ middleware: [render()] });

  router.get(routes.home, async (context) => {
    const { url, request } = context;
    const headers = new Headers({ "Cache-Control": "private, no-store" });

    // ?region=<slug> chooses a region and remembers it; ?region=auto forgets it.
    const param = url.searchParams.get("region");
    let chosen = cookieValue(request.headers.get("Cookie"), COOKIE);
    if (param === "auto") {
      chosen = null;
      headers.append("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
    } else if (param && findRegionId(param)) {
      chosen = param;
      headers.append(
        "Set-Cookie",
        `${COOKIE}=${encodeURIComponent(param)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`
      );
    }

    const resolved = resolveRegion({
      chosen,
      browser: parseCoordinates(url.searchParams.get("lat"), url.searchParams.get("lon")),
      ip: (request.cf as RequestGeo | undefined) ?? null,
    });

    try {
      const regions = await getForecast(env);
      const region = findRegion(regions, resolved.id)!;
      return context.render(
        <ForecastPage region={region} source={resolved.source} regions={REGIONS} />,
        { headers }
      );
    } catch (error) {
      console.error(error);
      return context.render(<ErrorPage />, { status: 502, headers });
    }
  });

  return router;
}

function cookieValue(header: string | null, name: string): string | null {
  for (const part of header?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("=")) || null;
  }
  return null;
}
