import type { Handle } from "remix/component";

import { splitQuiet, sayPollen, listOf } from "./look.ts";
import type { Pollen } from "./naaf.ts";

// Three ways to show how much there is of each pollen type, to choose
// between on a real phone (/?liste=setning, rader or soyler). Only one stays.

export const LIST_STYLES = ["setning", "rader", "soyler"] as const;
export type ListStyle = (typeof LIST_STYLES)[number];

export function parseListStyle(value: unknown): ListStyle {
  return LIST_STYLES.find((style) => style === value) ?? "setning";
}

const STEPS = [1, 2, 3, 4];

export const POLLEN_LIST_STYLE = `
  .pollen { margin: auto 0 0; padding: 2rem 0 0.5rem; }
  .pollen ul { margin: 0; padding: 0; list-style: none; }
  .pollen p { margin: 0; text-wrap: pretty; }

  /* Rows: worst first, the level in words and as four steps. */
  .pl-rows { display: grid; row-gap: 0.75rem; }
  .pl-row { display: grid; grid-template-columns: 1fr auto 5.5rem; align-items: center; column-gap: 0.875rem; line-height: 1.25; }
  .pl-row b { font-size: 1.1875rem; font-weight: 600; }
  .pl-steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; }
  .pl-steps i { height: 0.5rem; border-radius: 2px; background: color-mix(in srgb, var(--tint-12) 16%, transparent); }
  .pl-steps i:first-child { border-radius: 0.25rem 2px 2px 0.25rem; }
  .pl-steps i:last-child { border-radius: 2px 0.25rem 0.25rem 2px; }
  .pl-steps .on { background: var(--tint-12); }
  .pl-quiet { color: var(--muted); font-size: 0.9375rem; }
  .pl-rows + .pl-quiet { margin-top: 1.125rem; }

  /* Sentence: the forecast said out loud. */
  .pl-say { max-width: 22ch; font-size: 1.5rem; font-weight: 500; line-height: 1.25; letter-spacing: -0.01em; }

  /* Tubes: every type in its fixed place, filled to its level. */
  .pl-tubes { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.5rem; }
  .pl-tube { display: grid; gap: 0.5rem; justify-items: center; font-size: 0.875rem; line-height: 1.2; }
  .pl-tube.none { color: var(--muted); }
  .pl-glass { position: relative; width: 100%; height: 7.5rem; border-radius: 0.75rem; background: var(--glass); overflow: hidden; }
  .pl-glass i { position: absolute; inset: auto 0 0; height: calc(var(--level) * 25%); background: var(--tint-12); }

  @media (orientation: landscape) and (max-height: 32rem) {
    .pollen { padding-top: 1rem; }
    .pl-rows { grid-template-columns: 1fr 1fr; column-gap: 2.5rem; row-gap: 0.5rem; }
    .pl-rows + .pl-quiet { margin-top: 0.625rem; }
    .pl-say { max-width: none; font-size: 1.25rem; }
    .pl-glass { height: 4.5rem; }
  }
`;

export function PollenList(handle: Handle<{ pollen: Pollen[]; style: ListStyle }>) {
  return () => {
    const { pollen, style } = handle.props;
    const { active, quiet } = splitQuiet(pollen);

    if (style === "setning") {
      return (
        <div class="pollen">
          <p class="pl-say">{sayPollen(pollen)}</p>
        </div>
      );
    }

    if (style === "soyler") {
      return (
        <div class="pollen">
          <ul class="pl-tubes" aria-label="Pollentyper">
            {pollen.map((p) => (
              <li key={p.id} class={p.distribution ? "pl-tube" : "pl-tube none"}>
                <span class="pl-glass" style={{ "--level": p.distribution }} aria-hidden="true">
                  <i />
                </span>
                <span>
                  {p.name}
                  <span class="visually-hidden">: {p.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    return (
      <div class="pollen">
        {active.length > 0 && (
          <ul class="pl-rows" aria-label="Pollentyper">
            {active.map((p) => (
              <li key={p.id} class="pl-row">
                <b>{p.name}</b>
                <span>{p.description}</span>
                <span class="pl-steps" aria-hidden="true">
                  {STEPS.map((step) => (
                    <i key={step} class={step <= p.distribution ? "on" : undefined} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        {quiet.length > 0 && (
          <p class="pl-quiet">
            {active.length > 0 ? `Ingen spredning fra ${listOf(quiet, "eller")}.` : sayPollen(pollen)}
          </p>
        )}
      </div>
    );
  };
}
