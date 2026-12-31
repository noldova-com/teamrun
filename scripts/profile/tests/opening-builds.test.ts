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

  it("tells how far the medians of the two builds are apart, and nothing while one didn't reach the message", () => {
    assert.equal(OpeningBuildsFixture.of([100, 200, 300], [500, 400, 600]).difference, 300);
    assert.equal(OpeningBuildsFixture.of([100], [null]).difference, 0);
    assert.equal(OpeningBuildsFixture.of([null], [null]).difference, 0);
  });

  it("is clearly slower only by more than the builds of either version are apart", () => {
    const earlier = OpeningBuildsFixture.of([200], [200]);
    assert.equal(OpeningBuildsFixture.of([400], [400]).isClearlySlowerThan(earlier), true);
    assert.equal(OpeningBuildsFixture.of([200], [600]).isClearlySlowerThan(earlier), false);
    assert.equal(OpeningBuildsFixture.of([500], [500]).isClearlySlowerThan(OpeningBuildsFixture.of([200], [500])), false);
    assert.equal(OpeningBuildsFixture.of([299], [299]).isClearlySlowerThan(earlier), false);
  });

  it("is clearly slower when only this version doesn't reach the message", () => {
    assert.equal(OpeningBuildsFixture.of([null], [null]).isClearlySlowerThan(OpeningBuildsFixture.of([200], [900])), true);
    assert.equal(OpeningBuildsFixture.of([null], [null]).isClearlySlowerThan(OpeningBuildsFixture.of([null], [null])), false);
    assert.equal(OpeningBuildsFixture.of([null], [null]).isReached, false);
  });
});
