import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { LEVELS, POLLEN_TYPES, type Day, type NaafPollenKey, type Region } from "./naaf.ts";
import { colorProperties, hex, lightDark, type Hue } from "./colors.ts";
import { LEVEL_HUES, levelOf, mix, moodOf, titleFor, washFor, type Mood } from "./look.ts";
import { Icon } from "./icons.tsx";
import { LIST_STYLES, POLLEN_LIST_STYLE, PollenList, type ListStyle } from "./pollen-list.tsx";
import { routes } from "./routes.ts";

const STYLE = `
  :root {
    ${colorProperties()}
    --pad: 1.25rem;
    --radius: 10px;
    /* Text takes the day's hue (Radix step 12 and 11); plain pages stay sand. */
    --tint-11: var(--sand-11);
    --tint-12: var(--sand-12);
    --paper: ${lightDark("sand", 2, 1)};
    --page: ${lightDark("sand", 4, 2)};
    --accent: var(--grass-9);
    --glass: light-dark(rgb(255 255 255 / 55%), rgb(255 255 255 / 8%));
    color-scheme: light dark;
    font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif;
    font-size: 1.0625rem;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    accent-color: var(--accent);
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  a { color: inherit; }
  ${LEVEL_HUES.map(([hue], level) => `.level-${level} { --tint-11: var(--${hue}-11); --tint-12: var(--${hue}-12); }`).join("\n  ")}
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
  .js .save { display: none; }

  /* The app lives in one frame. On a phone it is the whole screen. On a
     bigger screen it is a phone-sized card in the middle, and behind it the
     same painting, blown up and blurred to fill the screen, the way a music
     player fills the screen with its cover art. */
  body { min-height: 100vh; min-height: 100dvh; background: var(--paper); color: var(--tint-12); }
  /* Set here, not on :root, so they follow the day's text color on <body>. */
  body { --muted: color-mix(in srgb, var(--tint-12) 88%, transparent); --line: color-mix(in srgb, var(--tint-12) 22%, transparent); }

  /* Safari on iPhone paints the status bar and the strip under the address
     bar flat, in the body's background color; it can't show the painting or
     a gradient there. So the paint fades into that one color at both edges,
     and the bars read as part of the picture. */
  body.painted { background: var(--edge-top); }
  .app::before, .app::after { content: ""; position: absolute; left: 0; right: 0; z-index: -1; pointer-events: none; }
  .painted .app::before { top: 0; height: calc(env(safe-area-inset-top) + 4rem); background: linear-gradient(var(--edge-top), transparent); }
  .painted .app::after { bottom: 0; height: calc(env(safe-area-inset-bottom) + 16rem); background: linear-gradient(transparent, color-mix(in srgb, var(--edge-top) 20%, transparent) 30%, color-mix(in srgb, var(--edge-top) 60%, transparent) 60%, color-mix(in srgb, var(--edge-top) 90%, transparent) 85%, var(--edge-top)); }
  .app { position: relative; isolation: isolate; container-type: inline-size; display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; padding: 0 max(var(--pad), env(safe-area-inset-right)) 0 max(var(--pad), env(safe-area-inset-left)); background: var(--paper); overflow: hidden; }
  .backdrop { display: none; }
  @media (min-width: 36rem) and (min-height: 40rem) {
    body { display: grid; place-items: center; height: 100dvh; padding: 2rem; background: var(--page); overflow: hidden; }
    .app { width: 25.5rem; height: min(55rem, 100%); min-height: 0; border-radius: 2.75rem; overflow-y: auto; scrollbar-width: none; box-shadow: 0 0 0 0.5px light-dark(rgb(0 0 0 / 8%), rgb(255 255 255 / 12%)), 0 2px 6px rgb(0 0 0 / 6%), 0 32px 64px -24px light-dark(rgb(60 40 10 / 35%), rgb(0 0 0 / 70%)); }
    /* The same blobs, stretched from the frame's shape to the window's: each
       blob is as tall, relative to the window, as it is in the frame. */
    body.painted { background: var(--paper); }
    .painted .app::before, .painted .app::after { display: none; }
    .backdrop { display: block; position: fixed; inset: 0; z-index: -1; overflow: hidden; background: var(--paper); }
    .backdrop .wash { inset: -8%; filter: blur(110px); }
    .backdrop .blob { aspect-ratio: auto; height: calc(var(--size) * 0.4636%); }
    .backdrop::after { content: ""; position: absolute; inset: 0; background: light-dark(rgb(255 255 255 / 22%), rgb(0 0 0 / 38%)); }
  }

  /* Watercolor: soft blobs in the day's level colors, multiplied onto paper. */
  .wash { position: absolute; inset: 0; z-index: -2; filter: blur(40px); pointer-events: none; }
  .blob { position: absolute; width: calc(var(--size) * 1%); aspect-ratio: 1; border-radius: 45% 55% 60% 40% / 50% 40% 60% 50%; mix-blend-mode: multiply; }
  @media (prefers-color-scheme: dark) { .wash { opacity: 0.6; } .blob { mix-blend-mode: screen; } }

  main { flex: 1; display: flex; flex-direction: column; padding-top: calc(4.5rem + env(safe-area-inset-top)); }
  main > p { margin: 1rem 0 0; }
  .title { margin: 0; max-width: 14ch; font-family: ui-serif, "New York", Georgia, "Times New Roman", serif; font-size: clamp(2.5rem, 12.5cqi, 3.5rem); font-weight: 600; letter-spacing: -0.02em; line-height: 1.02; text-wrap: balance; }

  ${POLLEN_LIST_STYLE}
  /* Draft only: switch between the pollen lists. */
  .compare { position: absolute; top: calc(0.75rem + env(safe-area-inset-top)); right: max(var(--pad), env(safe-area-inset-right)); display: flex; font-size: 0.8125rem; }
  .compare a { display: grid; place-items: center; min-width: 2.75rem; height: 2.75rem; text-decoration: none; }
  .compare a[aria-current] { font-weight: 700; text-decoration: underline; text-underline-offset: 0.3em; }

  /* Footer: where you are and the way to settings. */
  .app-footer { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.5rem 0 calc(0.75rem + env(safe-area-inset-bottom)); font-size: 0.9375rem; color: var(--tint-12); }
  .app-footer form { display: flex; align-items: center; gap: 0.5rem; margin: 0; min-width: 0; }
  .place { position: relative; display: inline-flex; align-items: center; gap: 0.25rem; min-width: 0; min-height: 2.75rem; cursor: pointer; }
  .place svg { flex: none; }
  .place select { appearance: none; field-sizing: content; min-width: 0; max-width: 16rem; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-overflow: ellipsis; cursor: pointer; }
  .place select:focus { outline: none; }
  .place:focus-within { outline: 2px solid currentColor; outline-offset: 2px; }
  .place option { color: CanvasText; background: Canvas; }
  .app-footer .save { font: inherit; }
  .round-button { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 2.75rem; height: 2.75rem; margin-right: -0.75rem; border-radius: 50%; color: inherit; }
  .round-button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

  /* A phone on its side: little height, so less air above the title and the
     pollen in one row. The paint still fills the whole screen, cut-outs too. */
  @media (orientation: landscape) and (max-height: 32rem) {
    main { padding-top: calc(1.75rem + env(safe-area-inset-top)); }
    .title { max-width: 20ch; font-size: clamp(2rem, 11vh, 3rem); }
    .app-footer { padding-top: 0.25rem; padding-bottom: max(0.25rem, env(safe-area-inset-bottom)); }
  }

  /* Settings: the same painting as home, softened, with a serif title and
     the pollen as chips you tap on and off, like the ones on the home screen. */
  .settings .wash { opacity: 0.55; }
  .settings main { padding-top: 0; }
  .nav-bar { display: flex; align-items: center; min-height: 2.75rem; padding-top: calc(0.75rem + env(safe-area-inset-top)); }
  .settings .round-button { margin: 0 0 0 -0.25rem; background: var(--glass); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
  .page-title { margin: 2rem 0 0.75rem; font-family: ui-serif, "New York", Georgia, "Times New Roman", serif; font-size: clamp(2.25rem, 11cqi, 3rem); font-weight: 600; letter-spacing: -0.02em; line-height: 1.02; }
  .choose { margin: 0; padding: 0; border: 0; min-width: 0; }
  .lede { float: left; width: 100%; margin: 0 0 1.25rem; padding: 0; color: var(--tint-12); text-wrap: pretty; }
  .chips { clear: both; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
  .chip { display: flex; align-items: center; gap: 0.625rem; padding: 0.6875rem 0.875rem; border-radius: 999px; box-shadow: inset 0 0 0 1px var(--line); cursor: pointer; transition: background-color 0.2s, box-shadow 0.2s; }
  .chip:has(:checked) { background: var(--glass); box-shadow: none; -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
  .chip:has(:focus-visible) { outline: 2px solid currentColor; outline-offset: 2px; }
  .tick { flex: none; display: grid; place-items: center; width: 1.25rem; height: 1.25rem; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--line); transition: background-color 0.2s; }
  .tick svg { opacity: 0; transition: opacity 0.2s; }
  .chip:has(:checked) .tick { background: var(--tint-12); box-shadow: none; color: var(--paper); }
  .chip:has(:checked) .tick svg { opacity: 1; }
  .pill-button { margin-top: 1rem; padding: 0.6875rem 1.25rem; border: 0; border-radius: 999px; background: var(--tint-12); color: var(--paper); font: inherit; cursor: pointer; }
  .settings-foot { margin-top: auto; padding: 2.5rem 0 calc(var(--pad) + env(safe-area-inset-bottom)); font-size: 0.8125rem; color: var(--muted); }
  .settings-foot p { margin: 0.25rem 0 0; text-wrap: pretty; }
  .settings-foot form { margin: 0 0 1.5rem; }
  .link-button { padding: 0; border: 0; background: none; color: var(--tint-12); font: inherit; font-size: 0.9375rem; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 0.2em; cursor: pointer; }
  .link-button:hover { text-decoration-color: currentColor; }
  /* Cross-fade between pages with the browser's own view transitions. */
  @view-transition { navigation: auto; }
  @media (prefers-reduced-motion: reduce) {
    @view-transition { navigation: none; }
  }
`;

// Marks the page as having JavaScript, so the region picker can save on change
// and its save button is hidden. Without JavaScript the button stays.
const ENHANCE_HEAD = `document.documentElement.classList.add("js");`;
const ENHANCE_REGION = `
  var hint = document.getElementById("region-hint");
  if (hint) hint.textContent = "Varselet oppdateres når du velger et område.";
  document.addEventListener("change", function (event) {
    var select = event.target;
    if (select instanceof HTMLSelectElement && select.name === "region" && select.form) select.form.submit();
  });
`;

function Document(
  handle: Handle<{
    title: string;
    bodyClass?: string;
    /** Custom properties for the day's mixed colors. */
    bodyStyle?: Record<string, string>;
    /** Status bar color in light and dark, for browsers that still read theme-color. */
    themeColor?: [light: string, dark: string];
    backdrop?: RemixNode;
    children?: RemixNode;
  }>
) {
  return () => (
    <html lang="nb">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{handle.props.title}</title>
        <meta name="description" content="Daglig pollenvarsel for hele Norge" />
        {handle.props.themeColor && (
          <>
            <meta name="theme-color" media="(prefers-color-scheme: light)" content={handle.props.themeColor[0]} />
            <meta name="theme-color" media="(prefers-color-scheme: dark)" content={handle.props.themeColor[1]} />
          </>
        )}
        <script innerHTML={unsafeHTML(ENHANCE_HEAD)} />
        <style innerHTML={unsafeHTML(STYLE)} />
      </head>
      <body class={handle.props.bodyClass} style={handle.props.bodyStyle}>
        {handle.props.backdrop}
        <div class="app">{handle.props.children}</div>
      </body>
    </html>
  );
}

export function ForecastPage(
  handle: Handle<{
    region: Region;
    today: Day | undefined;
    regions: { id: string; name: string }[];
    noPollenChosen: boolean;
    listStyle: ListStyle;
  }>
) {
  return () => {
    const { region, today, regions, noPollenChosen, listStyle } = handle.props;
    const pollen = today?.pollen ?? [];
    const mood = moodOf(today && !noPollenChosen ? pollen : []);
    const { level } = mood;
    const wash = <Wash mood={mood} />;

    return (
      <Document
        title="Pollenvarsel"
        bodyClass={`home painted level-${level}`}
        bodyStyle={moodStyle(mood)}
        themeColor={themeColor(mood)}
        backdrop={<div class="backdrop" aria-hidden="true">{wash}</div>}
      >
        {wash}
        <nav class="compare" aria-label="Sammenlign pollenlister">
          {LIST_STYLES.map((style, i) => (
            <a key={style} href={`/?liste=${style}`} aria-current={style === listStyle ? "page" : undefined}>
              {i + 1}
            </a>
          ))}
        </nav>
        <main>
          {!today ? (
            <>
              <h1 class="title">Varselet tar en pause</h1>
              <p>Det finnes ikke noe varsel for i dag. Utenom pollensesongen er det helt vanlig.</p>
            </>
          ) : noPollenChosen ? (
            <>
              <h1 class="title">Hva nyser du av?</h1>
              <p>
                <a href={routes.settings.href()}>Velg pollentyper</a> for å se varselet.
              </p>
            </>
          ) : (
            <>
              <h1 class="title">{titleFor(level, today.date)}</h1>
              <p class="visually-hidden">
                {LEVELS[levelOf(pollen)]} pollenspredning i {region.name}, {formatDate(today.date)}.
              </p>
              <PollenList pollen={pollen} style={listStyle} />
            </>
          )}
        </main>

        <footer class="app-footer">
          <form method="post" action={routes.saveRegion.href()}>
            <input type="hidden" name="liste" value={listStyle} />
            <label class="place">
              <Icon name="mapPin" size={17} />
              <span class="visually-hidden">Område</span>
              <select id="region" name="region" aria-describedby="region-hint">
                {regions.map((r) => (
                  <option key={r.id} value={r.id} selected={r.id === region.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            {/* Filled in by ENHANCE_REGION, since only then does a choice save itself. */}
            <span id="region-hint" class="visually-hidden" />
            <button type="submit" class="save">
              Lagre
            </button>
          </form>
          <a href={routes.settings.href()} class="round-button">
            <Icon name="gear" size={20} />
            <span class="visually-hidden">Innstillinger</span>
          </a>
        </footer>
        <script innerHTML={unsafeHTML(ENHANCE_REGION)} />
      </Document>
    );
  };
}

/** The two color steps a day sits between, and how far towards the upper. */
function between(mood: Mood): [lo: Hue, hi: Hue, share: number] {
  const lo = Math.floor(mood.color);
  const hi = Math.min(4, lo + 1);
  return [LEVEL_HUES[lo][0], LEVEL_HUES[hi][0], mood.color - lo];
}

/** The paper and edge colors for a day, mixed between its two color steps. */
function moodStyle(mood: Mood): Record<string, string> {
  const [lo, hi, share] = between(mood);
  return {
    "--paper": mix(lightDark(hi, 2, 2), lightDark(lo, 2, 2), share),
    "--edge-top": mix(lightDark(hi, 7, 6), lightDark(lo, 7, 6), share),
  };
}

/** Status bar colors for a day, for browsers that read theme-color. */
function themeColor(mood: Mood): [string, string] {
  const [lo, hi, share] = between(mood);
  return [
    mixHex(hex(hi, 7, "light"), hex(lo, 7, "light"), share),
    mixHex(hex(hi, 6, "dark"), hex(lo, 6, "dark"), share),
  ];
}

function mixHex(a: string, b: string, share: number): string {
  const channel = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(channel(a, i) * share + channel(b, i) * (1 - share)).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The watercolor painting for a day. */
function Wash(handle: Handle<{ mood: Mood }>) {
  return () => (
    <div class="wash" aria-hidden="true">
      {washFor(handle.props.mood).map((b, i) => (
        <div
          key={i}
          class="blob"
          style={{
            left: `${b.x}%`,
            top: `${b.y}%`,
            "--size": b.size.toFixed(1),
            background: b.color,
            opacity: b.opacity.toFixed(2),
            transform: `translate(-50%, -50%) rotate(${b.turn}deg)`,
          }}
        />
      ))}
    </div>
  );
}

// With JavaScript each choice saves on change, and the save
// button is hidden. Without JavaScript the button stays. After a save the page
// is fetched again for its new colors, and the old painting fades into the new.
const ENHANCE_SETTINGS = `
  var latest = 0;
  document.addEventListener("change", async function (event) {
    var input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== "pollen" || !input.form) return;
    var turn = ++latest;
    await fetch(input.form.action, { method: "POST", body: new FormData(input.form), redirect: "manual" });
    if (turn !== latest) return;
    var response = await fetch(location.href);
    if (!response.ok) return;
    var next = new DOMParser().parseFromString(await response.text(), "text/html");
    if (turn !== latest) return;
    document.body.className = next.body.className;
    document.body.style.cssText = next.body.style.cssText;
    var fresh = next.querySelectorAll(".wash");
    document.querySelectorAll(".wash:not(.leaving)").forEach(function (old, i) {
      var wash = document.importNode(fresh[i], true);
      old.classList.add("leaving");
      old.after(wash);
      wash.animate([{ opacity: 0 }, {}], 500);
      old.animate([{}, { opacity: 0 }], 500).onfinish = function () { old.remove(); };
    });
  });
`;

export function SettingsPage(handle: Handle<{ pollen: NaafPollenKey[]; mood: Mood }>) {
  return () => (
    <Document
      title="Innstillinger – Pollenvarsel"
      bodyClass={`settings painted level-${handle.props.mood.level}`}
      bodyStyle={moodStyle(handle.props.mood)}
      themeColor={themeColor(handle.props.mood)}
      backdrop={
        <div class="backdrop" aria-hidden="true">
          <Wash mood={handle.props.mood} />
        </div>
      }
    >
      <Wash mood={handle.props.mood} />
      <nav class="nav-bar">
        <a class="round-button" href={routes.home.href()}>
          <Icon name="caretLeft" size={20} />
          <span class="visually-hidden">Tilbake til Pollenvarsel</span>
        </a>
      </nav>
      <main>
        <h1 class="page-title">Innstillinger</h1>
        <form method="post" action={routes.saveSettings.href()}>
          <fieldset class="choose">
            <legend class="lede">Hva nyser du av? Varselet og fargen følger det du velger.</legend>
            <ul class="chips">
              {POLLEN_TYPES.map((type) => (
                <li key={type.id}>
                  <label class="chip">
                    <input
                      type="checkbox"
                      class="visually-hidden"
                      name="pollen"
                      value={type.id}
                      checked={handle.props.pollen.includes(type.id)}
                    />
                    <span class="tick">
                      <Icon name="check" size={12} />
                    </span>
                    {type.name}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div class="save">
            <button type="submit" class="pill-button">
              Lagre
            </button>
          </div>
        </form>
        <footer class="settings-foot">
          <form method="post" action={routes.resetSettings.href()}>
            <button type="submit" class="link-button">
              Nullstill innstillingene
            </button>
            <p>Viser alle pollentyper og finner området ditt på nytt.</p>
          </form>
          <p>
            Pollenvarsel fra <a href="https://www.naaf.no/pollenvarsel">Norges Astma- og Allergiforbund</a> på vegne av
            Helsedirektoratet. Foreløpig viser vi eksempeldata, ikke dagens varsel.
          </p>
        </footer>
      </main>
      <script innerHTML={unsafeHTML(ENHANCE_SETTINGS)} />
    </Document>
  );
}

export function ErrorPage() {
  return () => (
    <Document title="Pollenvarsel">
      <main>
        <h1 class="title">Noe kom på tverke</h1>
        <p>Vi fikk ikke hentet pollenvarselet.</p>
        <p>
          <a href={routes.home.href()}>Prøv igjen</a>
        </p>
      </main>
    </Document>
  );
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("nb-NO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
