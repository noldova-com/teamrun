/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OpeningBuildsFixture } from "./fixtures/opening-builds.fixture.ts";

describe("OpeningBuilds", () => {
  it("shows the median and the slowest of both builds' starts", () => {
    assert.equal(String(OpeningBuildsFixture.of([100, 200], [300, 400])), "0.25 s (0.40 s)");
  });

  it("tells how far the medians of the two builds are apart, and that it isn't known while one didn't reach the message", () => {
    assert.equal(OpeningBuildsFixture.of([100, 200, 300], [500, 400, 600]).difference, 300);
    assert.equal(OpeningBuildsFixture.of([100], [null]).difference, null);
    assert.equal(OpeningBuildsFixture.of([null], [null]).difference, null);
  });

  it("is clearly slower only by more than the builds of either version are apart", () => {
    const earlier = OpeningBuildsFixture.of([200], [200]);
    assert.equal(OpeningBuildsFixture.of([400], [400]).isClearlySlowerThan(earlier), true);
    assert.equal(OpeningBuildsFixture.of([200], [600]).isClearlySlowerThan(earlier), false);
    assert.equal(OpeningBuildsFixture.of([500], [500]).isClearlySlowerThan(OpeningBuildsFixture.of([200], [500])), false);
    assert.equal(OpeningBuildsFixture.of([299], [299]).isClearlySlowerThan(earlier), false);
  });

  it("stays undecided while one build of either version reached the message too seldom to compare it with the other", () => {
    const steady = OpeningBuildsFixture.of([200, 200, 200, 200], [200, 200, 200, 200]);
    const halfMissed = OpeningBuildsFixture.of([200, 200, 200, 200], [600, 600, null, null]);
    assert.deepEqual([halfMissed.isReached, halfMissed.isClearlySlowerThan(steady), halfMissed.isUndecidedAgainst(steady)], [true, false, true]);
    const slower = OpeningBuildsFixture.of([900, 900, 900, 900], [900, 900, 900, 900]);
    assert.deepEqual([slower.isClearlySlowerThan(halfMissed), slower.isUndecidedAgainst(halfMissed)], [false, true]);
    assert.deepEqual([slower.isClearlySlowerThan(steady), slower.isUndecidedAgainst(steady)], [true, false]);
    assert.equal(steady.isUndecidedAgainst(halfMissed), false);
    assert.equal(OpeningBuildsFixture.of([null], [null]).isUndecidedAgainst(halfMissed), false);
  });

  it("is clearly slower when only this version doesn't reach the message", () => {
    assert.equal(OpeningBuildsFixture.of([null], [null]).isClearlySlowerThan(OpeningBuildsFixture.of([200], [900])), true);
    assert.equal(OpeningBuildsFixture.of([null], [null]).isClearlySlowerThan(OpeningBuildsFixture.of([null], [null])), false);
    assert.equal(OpeningBuildsFixture.of([null], [null]).isReached, false);
  });
});
