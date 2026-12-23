/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MixedRows } from "../../../src/app/models/mixed-rows";

describe("MixedRows", () => {
  const rows = new MixedRows(["ada-1", "ada-2", "bea-1", "bea-2"], t => t.slice(0, 3));

  it("keeps the rows' own order without a saved one", () => {
    expect(rows.arrange([])).toEqual(["ada-1", "ada-2", "bea-1", "bea-2"]);
  });

  it("mixes rows of different parents as saved, leaving out those that are gone", () => {
    expect(rows.arrange(["bea-1", "gone", "ada-1", "bea-2", "ada-2"])).toEqual(["bea-1", "ada-1", "bea-2", "ada-2"]);
  });

  it("keeps the rows under one parent in their own order where the saved one differs", () => {
    expect(rows.arrange(["bea-2", "ada-2", "bea-1", "ada-1"])).toEqual(["bea-1", "ada-1", "bea-2", "ada-2"]);
  });

  it("puts a row the saved order doesn't know after the one before it, and a first one at the start", () => {
    expect(rows.arrange(["bea-2", "ada-2"])).toEqual(["ada-1", "bea-1", "ada-2", "bea-2"]);
  });

  it("counts a row's place among those under its parent only", () => {
    expect(["ada-1", "ada-2", "bea-1", "bea-2"].map(t => rows.siblingIndexOf(t))).toEqual([0, 1, 0, 1]);
  });
});
