/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OpeningTimes } from "../opening-times.ts";

function timesOf(...values: readonly (number | null)[]): OpeningTimes {
  const times = new OpeningTimes();
  for (const value of values)
    times.add(value);
  return times;
}

describe("OpeningTimes", () => {
  it("shows the median and the slowest", () => {
    assert.equal(String(timesOf(300, 100, 200)), "0.20 s (0.30 s)");
    assert.equal(String(timesOf(400, 100, 200, 300)), "0.25 s (0.40 s)");
  });

  it("says when most starts didn't reach the message, and when the slowest didn't", () => {
    assert.equal(String(timesOf(null, null, 200)), "not reached");
    assert.equal(String(timesOf(null, 100, 200)), "0.20 s (not reached)");
  });

  it("is clearly slower only from a tenth of a second and a quarter more on", () => {
    assert.equal(timesOf(500).isClearlySlowerThan(timesOf(400)), true);
    assert.equal(timesOf(499).isClearlySlowerThan(timesOf(400)), false);
    assert.equal(timesOf(1120).isClearlySlowerThan(timesOf(1000)), false);
    assert.equal(timesOf(200).isClearlySlowerThan(timesOf(100)), true);
  });

  it("is clearly slower when only this version doesn't reach the message", () => {
    assert.equal(timesOf(null).isClearlySlowerThan(timesOf(400)), true);
    assert.equal(timesOf(null).isClearlySlowerThan(timesOf(null)), false);
    assert.equal(timesOf(400).isClearlySlowerThan(timesOf(null)), false);
  });
});
