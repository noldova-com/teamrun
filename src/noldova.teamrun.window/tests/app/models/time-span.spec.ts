/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TimeSpan } from "../../../src/app/models/time-span";

describe("TimeSpan", () => {
  it("covers nothing without a span, and nothing with a span that ends where or before it starts", () => {
    expect(TimeSpan.coveredBy([])).toBe(0);
    expect(TimeSpan.coveredBy([new TimeSpan(10, 10), new TimeSpan(20, 15)])).toBe(0);
  });

  it("adds up spans apart from each other, in any order", () => {
    expect(TimeSpan.coveredBy([new TimeSpan(0, 10), new TimeSpan(20, 25)])).toBe(15);
    expect(TimeSpan.coveredBy([new TimeSpan(20, 25), new TimeSpan(0, 10)])).toBe(15);
  });

  it("counts the time that spans share once, also for a span inside another", () => {
    expect(TimeSpan.coveredBy([new TimeSpan(5, 15), new TimeSpan(0, 10)])).toBe(15);
    expect(TimeSpan.coveredBy([new TimeSpan(0, 30), new TimeSpan(5, 10), new TimeSpan(20, 35)])).toBe(35);
  });

  it("keeps an earlier span whole when a later one is empty", () => {
    expect(TimeSpan.coveredBy([new TimeSpan(200, 200), new TimeSpan(100, 150)])).toBe(50);
  });
});
