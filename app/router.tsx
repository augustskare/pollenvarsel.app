import { render } from "remix/middleware/render";
import { redirect } from "remix/response/redirect";
import { createRouter } from "remix/router";

import { describe, findRegion, REGIONS, todayIn } from "./naaf.ts";
import { findRegionId, resolveRegion } from "./location.ts";
import { ErrorPage, ForecastPage, SettingsPage } from "./page.tsx";
import { routes } from "./routes.ts";
import { buildModel, DirectionIndex, DirectionPage, DIRECTIONS, PRESETS } from "./retninger.tsx";
import { clearSettingsCookie, parsePollen, readSettings, settingsCookie } from "./settings.ts";
import { getForecast, type Env } from "./source.ts";

/** Cloudflare's request.cf, the parts we use. */
export interface RequestGeo {
  country?: string;
  latitude?: string;
  longitude?: string;
}

const NO_STORE = { "Cache-Control": "private, no-store" };

export function createApp(env: Env) {
  const router = createRouter({ middleware: [render()] });

  router.get(routes.home, async (context) => {
    const { request } = context;
    const settings = readSettings(request.headers.get("Cookie"));
    const resolved = resolveRegion({
      chosen: settings.region,
      ip: (request.cf as RequestGeo | undefined) ?? null,
    });

    try {
      const regions = await getForecast(env);
      const region = findRegion(regions, resolved.id)!;
      const today = todayIn(region);
      const pollen = today?.pollen.filter((p) => settings.pollen.includes(p.id)) ?? [];

      return context.render(
        <ForecastPage
          region={region}
          today={today && { ...today, pollen, description: describe(pollen) }}
          regions={REGIONS}
          noPollenChosen={settings.pollen.length === 0}
        />,
        { headers: NO_STORE }
      );
    } catch (error) {
      console.error(error);
      return context.render(<ErrorPage />, { status: 502, headers: NO_STORE });
    }
  });

  // The location picker posts here. The chosen region is kept in the cookie.
  router.post(routes.saveRegion, async ({ request }) => {
    const form = await readForm(request);
    if (!form) return new Response("Bad request", { status: 400 });
    const region = findRegionId(String(form.get("region") ?? ""));
    const settings = readSettings(request.headers.get("Cookie"));
    const response = redirect(routes.home.href(), 303);
    if (region) response.headers.append("Set-Cookie", settingsCookie({ ...settings, region }));
    return response;
  });

  router.get(routes.settings, (context) => {
    const settings = readSettings(context.request.headers.get("Cookie"));
    return context.render(<SettingsPage pollen={settings.pollen} />, { headers: NO_STORE });
  });

  router.post(routes.saveSettings, async ({ request }) => {
    const form = await readForm(request);
    if (!form) return new Response("Bad request", { status: 400 });
    const settings = readSettings(request.headers.get("Cookie"));
    const response = redirect(routes.home.href(), 303);
    response.headers.append(
      "Set-Cookie",
      settingsCookie({ ...settings, pollen: parsePollen(form.getAll("pollen")) })
    );
    return response;
  });

  // Forgets the chosen region and pollen types, back to the defaults.
  router.post(routes.resetSettings, () => {
    const response = redirect(routes.home.href(), 303);
    response.headers.append("Set-Cookie", clearSettingsCookie());
    return response;
  });

  router.get(routes.directions, (context) => {
    return context.render(<DirectionIndex preset={readPreset(context.url)} />, { headers: NO_STORE });
  });

  router.get(routes.direction, async (context) => {
    const { request, params, url } = context;
    const index = DIRECTIONS.findIndex((d) => d.id === params.id);
    if (index < 0) return new Response("Fant ikke retningen", { status: 404 });
    const settings = readSettings(request.headers.get("Cookie"));
    const resolved = resolveRegion({
      chosen: settings.region,
      ip: (request.cf as RequestGeo | undefined) ?? null,
    });
    const regions = await getForecast(env);
    const region = findRegion(regions, resolved.id)!;
    const preset = readPreset(url);
    const model = buildModel({
      regionId: region.id,
      region: region.name,
      forecast: region.forecast,
      chosen: settings.pollen,
      preset,
    });
    return context.render(
      <DirectionPage direction={DIRECTIONS[index]} index={index} model={model} preset={preset} clean={url.searchParams.has("ren")} />,
      { headers: NO_STORE }
    );
  });

  return router;
}

function readPreset(url: URL): string | null {
  const value = url.searchParams.get("data");
  return value && value in PRESETS ? value : null;
}

async function readForm(request: Request): Promise<FormData | undefined> {
  try {
    return await request.formData();
  } catch {
    return undefined;
  }
}
