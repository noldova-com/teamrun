/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { LoadedPartCoverage } from "../loaded-part-coverage.ts";

describe("LoadedPartCoverage", () => {
  it("leaves out a part's entry for a file it never loaded when another part loaded it, and keeps every part's entry for a file each loaded", () => {
    const first = { "shared.ts": { s: { 0: 1, 1: 0 } }, "first.ts": { s: { 0: 2 } }, "second.ts": { s: { 0: 0, 1: 0, 2: 0 } } };
    const second = { "shared.ts": { s: { 0: 0, 1: 3 } }, "first.ts": { s: { 0: 0 } }, "second.ts": { s: { 0: 1, 1: 1 } } };

    const dropped = LoadedPartCoverage.keepLoaded([first, second]);

    assert.equal(dropped, 2);
    assert.deepEqual(Object.keys(first).sort(), ["first.ts", "shared.ts"]);
    assert.deepEqual(Object.keys(second).sort(), ["second.ts", "shared.ts"]);
  });

  it("keeps every part's entry for a file no part loaded, so the merge still counts it as not covered, and for one that has no statements", () => {
    const first = { "unloaded.ts": { s: { 0: 0 } }, "types.ts": { s: {} } };
    const second = { "unloaded.ts": { s: { 0: 0, 1: 0 } }, "types.ts": { s: {} } };

    assert.equal(LoadedPartCoverage.keepLoaded([first, second]), 0);
    assert.deepEqual([Object.keys(first).sort(), Object.keys(second).sort()], [["types.ts", "unloaded.ts"], ["types.ts", "unloaded.ts"]]);
  });

  it("tells the merge's log how many entries it left out, as the merge's onInit reporter", () => {
    const first = { "shared.ts": { s: { 0: 1 } } };
    const second = { "shared.ts": { s: { 0: 0 } } };
    const logged: string[] = [];

    new LoadedPartCoverage().onInit({ logger: { log: t => logged.push(t) }, state: { blobs: { coverages: [first, second, null] } } });

    assert.deepEqual(logged, ["The merged coverage leaves out 1 of the parts' entries for files that part never loaded and another part did."]);
    assert.deepEqual(second, {});
  });
});
