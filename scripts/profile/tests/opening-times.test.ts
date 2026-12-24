/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OpeningTimesFixture } from "./fixtures/opening-times.fixture.ts";

describe("OpeningTimes", () => {
  it("shows the median and the slowest", () => {
    assert.equal(String(OpeningTimesFixture.of(300, 100, 200)), "0.20 s (0.30 s)");
    assert.equal(String(OpeningTimesFixture.of(400, 100, 200, 300)), "0.25 s (0.40 s)");
  });

  it("says when most starts didn't reach the message, and when the slowest didn't", () => {
    assert.equal(String(OpeningTimesFixture.of(null, null, 200)), "not reached");
    assert.equal(String(OpeningTimesFixture.of(null, 100, 200)), "0.20 s (not reached)");
  });

  it("is clearly slower only from a tenth of a second and a quarter more on", () => {
    assert.equal(OpeningTimesFixture.of(500).isClearlySlowerThan(OpeningTimesFixture.of(400)), true);
    assert.equal(OpeningTimesFixture.of(499).isClearlySlowerThan(OpeningTimesFixture.of(400)), false);
    assert.equal(OpeningTimesFixture.of(1120).isClearlySlowerThan(OpeningTimesFixture.of(1000)), false);
    assert.equal(OpeningTimesFixture.of(200).isClearlySlowerThan(OpeningTimesFixture.of(100)), true);
  });

  it("is clearly slower when only this version doesn't reach the message", () => {
    assert.equal(OpeningTimesFixture.of(null).isClearlySlowerThan(OpeningTimesFixture.of(400)), true);
    assert.equal(OpeningTimesFixture.of(null).isClearlySlowerThan(OpeningTimesFixture.of(null)), false);
    assert.equal(OpeningTimesFixture.of(400).isClearlySlowerThan(OpeningTimesFixture.of(null)), false);
  });

  it("is reached unless at least half of the starts missed the message", () => {
    assert.equal(OpeningTimesFixture.of(null, 100, 200).isReached, true);
    assert.equal(OpeningTimesFixture.of(null, 100).isReached, false);
    assert.equal(OpeningTimesFixture.of(null, null).isReached, false);
  });
});
