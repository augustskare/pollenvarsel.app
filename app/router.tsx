import { render } from "remix/middleware/render";
import { redirect } from "remix/response/redirect";
import { createRouter } from "remix/router";

import { describe, findRegion, REGIONS, todayIn } from "./naaf.ts";
import { findRegionId, resolveRegion } from "./location.ts";
import { ErrorPage, ForecastPage, SettingsPage } from "./page.tsx";
import { routes } from "./routes.ts";
import { buildView, VARIANTS, VariantsIndex } from "./variants.tsx";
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
    // The design variants send their own URL along, to land back on them.
    const back = String(form.get("back") ?? "");
    const response = redirect(back.startsWith("/varianter") ? back : routes.home.href(), 303);
    if (region) response.headers.append("Set-Cookie", settingsCookie({ ...settings, region }));
    return response;
  });

  // Design exploration: ten takes on a severity-colored home screen.
  router.get(routes.variants, (context) => {
    const demo = context.url.searchParams.get("demo") ?? undefined;
    return context.render(<VariantsIndex demo={demo} />, { headers: NO_STORE });
  });

  router.get(routes.variant, async (context) => {
    const { request, url } = context;
    const n = Number(context.params.n);
    const variant = VARIANTS[n - 1];
    if (!Number.isInteger(n) || !variant) return new Response("Not found", { status: 404 });

    const settings = readSettings(request.headers.get("Cookie"));
    const resolved = resolveRegion({
      chosen: settings.region,
      ip: (request.cf as RequestGeo | undefined) ?? null,
    });
    const regions = await getForecast(env);
    const region = findRegion(regions, resolved.id)!;
    const view = buildView({
      n,
      region,
      today: todayIn(region),
      selected: settings.pollen,
      regions: REGIONS,
      demo: url.searchParams.get("demo") ?? undefined,
      embed: url.searchParams.has("embed"),
    });
    return context.render(variant.render(view), { headers: NO_STORE });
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

  return router;
}

async function readForm(request: Request): Promise<FormData | undefined> {
  try {
    return await request.formData();
  } catch {
    return undefined;
  }
}
