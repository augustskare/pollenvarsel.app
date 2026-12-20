import assert from "node:assert/strict";
import { test } from "node:test";

import { LEVELS, POLLEN_TYPES, type Pollen } from "../app/naaf.ts";
import { levelOf, ringSegments, titleFor, washFor } from "../app/look.ts";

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

test("a worse day gives a heavier wash", () => {
  const weight = (level: number) => washFor(level).reduce((sum, b) => sum + b.size * b.opacity, 0);
  for (let level = 1; level <= 4; level++) {
    assert.ok(weight(level - 1) < weight(level), `level ${level - 1} < level ${level}`);
  }
});

test("color follows the level, not the pollen type", () => {
  for (let level = 0; level < 4; level++) {
    assert.notEqual(washFor(level)[0].color, washFor(level + 1)[0].color);
  }
  assert.deepEqual(washFor(9), washFor(4));
});

test("a ring has four segments", () => {
  assert.equal(ringSegments().length, 4);
});
