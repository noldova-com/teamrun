/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

describe("A test's limit in the report", () => {
  it("is the usual one", ({ task }) => {
    expect(task.meta.limit).toBe(15_000);
  });

  it("is the test's own one", { timeout: 40_000 }, ({ task }) => {
    expect(task.meta.limit).toBe(40_000);
  });
});
