/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CreatedPullRequest, MissingPullRequests } from "@noldova/teamrun.protocol";

@TestClass
export class MissingPullRequestsTests {
  @TestMethod
  public keepsItsValuesOverTheWireAndRefusesMalformedOnes(): void {
    const pullRequest = new CreatedPullRequest("c1", "github.com", "o/r", 3, "b3", "https://github.com/o/r/pull/3", "2026-12-31T08:00:00.000Z");
    const json = { pullRequests: [pullRequest.toJson()], nextAt: "2026-12-31T08:30:00.000Z", sightings: 4 };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(MissingPullRequests.fromJson(json).toJson()));
    Assert.isNull(MissingPullRequests.fromJson({ pullRequests: [], nextAt: null, sightings: 0 }).nextAt);
    Assert.throws(() => MissingPullRequests.fromJson({ ...json, pullRequests: [3] }), JsonException);
    Assert.throws(() => MissingPullRequests.fromJson({ ...json, nextAt: 3 }), JsonException);
    Assert.throws(() => MissingPullRequests.fromJson({ ...json, sightings: null }), JsonException);
  }
}
