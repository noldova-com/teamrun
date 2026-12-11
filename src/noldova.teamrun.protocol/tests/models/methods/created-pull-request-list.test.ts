/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CreatedPullRequest, CreatedPullRequestList } from "@noldova/teamrun.protocol";

@TestClass
export class CreatedPullRequestListTests {
  @TestMethod
  public roundTripsThroughJsonAndNamesABadItemsPath(): void {
    const list = new CreatedPullRequestList([new CreatedPullRequest("c1", "github.com", "noldova-com/app", 7, "feature",
      "https://github.com/noldova-com/app/pull/7", "2026-12-11T08:00:00.000Z")]);

    const read = CreatedPullRequestList.fromJson(list.toJson());
    const bad = Assert.throws(() => CreatedPullRequestList.fromJson({ pullRequests: [{ chatId: "c1" }] }), JsonException);

    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(read.toJson()));
    Assert.areEqual(7, read.pullRequests[0]?.number);
    Assert.areEqual("$.pullRequests.0.host", bad.path);
  }
}
