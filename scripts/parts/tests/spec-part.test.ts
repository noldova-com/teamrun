/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SpecPart } from "../spec-part.ts";
import { SizedSpec } from "../sized-spec.ts";

describe("SpecPart", () => {
  const specs = [new SizedSpec("e.spec.ts", 10), new SizedSpec("a.spec.ts", 90), new SizedSpec("d.spec.ts", 30), new SizedSpec("b.spec.ts", 60),
    new SizedSpec("c.spec.ts", 30), new SizedSpec("f.spec.ts", 10)];

  it("reads a part and its parts, such as 2/3, from 2 to 8 parts", () => {
    const part = SpecPart.parse("2/3");
    const first = SpecPart.parse("1/8");
    const refused = ["", "2", "0/2", "3/2", "1/1", "1/9", "1/2/3", "a/2", "01/2", "1/02", " 1/2"];

    assert.ok(!Object.isNull(part) && !Object.isNull(first));
    assert.deepEqual([part.part, part.parts, part.label, part.isFirst, first.isFirst, part.isLast, SpecPart.parse("3/3")?.isLast], [2, 3, "2/3", false, true, false, true]);
    assert.deepEqual(refused.map(t => SpecPart.parse(t)), refused.map(() => null));
  });

  it("gives each spec file, largest first, to the part with the least so far, the first such part on a tie, and lists each part's files by name", () => {
    const parts = [1, 2, 3].map(t => SpecPart.parse(`${t}/3`));

    assert.deepEqual(parts.map(t => Object.isNull(t) ? null : t.select(specs)),
      [["a.spec.ts"], ["b.spec.ts", "e.spec.ts"], ["c.spec.ts", "d.spec.ts", "f.spec.ts"]]);
  });

  it("gives the first part less when it has work of its own", () => {
    const parts = [1, 2].map(t => SpecPart.parse(`${t}/2`));

    assert.deepEqual(parts.map(t => Object.isNull(t) ? null : t.select(specs, 100)),
      [["c.spec.ts", "d.spec.ts", "f.spec.ts"], ["a.spec.ts", "b.spec.ts", "e.spec.ts"]]);
  });

  it("gives every spec file to exactly one part, whatever order they come in", () => {
    const reversed = [...specs].reverse();
    const parts = [1, 2].map(t => SpecPart.parse(`${t}/2`));
    const chosen = parts.map(t => Object.isNull(t) ? [] : t.select(reversed));

    assert.deepEqual(chosen.flat().sort(), specs.map(t => t.name).sort());
    assert.deepEqual(chosen, parts.map(t => Object.isNull(t) ? [] : t.select(specs)));
  });
});
