import assert from "node:assert/strict";
import { test } from "node:test";

import { LEVELS, POLLEN_TYPES, type Pollen } from "../app/naaf.ts";
import { levelOf, listOf, moodOf, sayPollen, splitQuiet, titleFor, washFor } from "../app/look.ts";

function day(levels: Partial<Record<string, number>>): Pollen[] {
  return POLLEN_TYPES.map((t) => {
    const distribution = levels[t.id] ?? 0;
    return { id: t.id, name: t.name, distribution, description: LEVELS[distribution] };
  });
}

test("level is the highest pollen level", () => {
  assert.equal(levelOf(day({})), 0);
  assert.equal(levelOf(day({ or: 1, bjork: 4 })), 4);
});

test("title stays the same through a day and fits the level", () => {
  assert.equal(titleFor(3, "2027-04-20"), titleFor(3, "2027-04-20"));
  assert.notEqual(titleFor(0, "2027-04-20"), titleFor(4, "2027-04-20"));
});

test("one pollen alone scores its own level", () => {
  for (let level = 0; level <= 3; level++) {
    assert.equal(moodOf(day({ bjork: level })).color, level);
  }
});

test("more pollen add up", () => {
  const one = moodOf(day({ bjork: 4 }));
  const four = moodOf(day({ or: 4, salix: 4, bjork: 4, gress: 4 }));
  assert.ok(four.score > one.score + 1, `${four.score} vs ${one.score}`);
  assert.ok(one.color < 4, "a single 4 is not yet full red");
  assert.equal(four.color, 4);
  assert.equal(moodOf(day({ or: 1, salix: 1, bjork: 1 })).color, 2);
  const mixed = moodOf(day({ or: 1, salix: 2, bjork: 3 })).color;
  assert.ok(mixed > 3 && mixed < 4, `mixed sits between steps: ${mixed}`);
});

test("a worse day gives a heavier wash", () => {
  const weight = (pollen: Pollen[]) => washFor(moodOf(pollen)).reduce((sum, b) => sum + b.size * b.opacity, 0);
  assert.ok(weight(day({})) < weight(day({ or: 1 })));
  assert.ok(weight(day({ or: 1 })) < weight(day({ bjork: 3 })));
  assert.ok(weight(day({ bjork: 4 })) < weight(day({ or: 4, salix: 4, bjork: 4, gress: 4 })));
});

test("between two steps the paint is mixed", () => {
  const whole = washFor(moodOf(day({ bjork: 2 })));
  assert.ok(whole.every((b) => !b.color.includes("color-mix")));
  const mixed = washFor(moodOf(day({ or: 2, bjork: 2 })));
  assert.ok(mixed.some((b) => b.color.includes("color-mix")));
});

test("active pollen come worst first, quiet ones apart", () => {
  const { active, quiet } = splitQuiet(day({ or: 1, salix: 2, bjork: 4 }));
  assert.deepEqual(active.map((p) => p.id), ["bjork", "salix", "or"]);
  assert.equal(listOf(quiet, "eller"), "hassel, gress eller burot");
  assert.equal(listOf(quiet.slice(0, 1), "eller"), "hassel");
});

test("the day can be said in one sentence", () => {
  assert.equal(sayPollen(day({ or: 1, salix: 2, bjork: 4 })), "Ekstremt mye bjørk, en del salix og litt or i lufta.");
  assert.equal(sayPollen(day({ or: 1, salix: 1 })), "Litt or og salix i lufta.");
  assert.equal(sayPollen(day({})), "Ingen av pollentypene dine sprer seg i dag.");
  assert.equal(sayPollen(day({}).slice(0, 2)), "Ingen spredning fra hassel eller or.");
});
