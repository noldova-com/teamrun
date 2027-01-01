/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestsOpenParams } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestsOpenParamsTests {
  @TestMethod
  public keepsItsValuesOverTheWireAndRefusesARepositoryWithoutItsHostOrPath(): void {
    const json = { host: "github.com", path: "o/r", numbers: [3, 5], isWhole: true, lookedUp: [4] };
    const params = new PullRequestsOpenParams("github.com", "o/r", [3, 5], true, [4]);

    Assert.areEqual(JSON.stringify(json), JSON.stringify(PullRequestsOpenParams.fromJson(params.toJson()).toJson()));
    Assert.throws(() => new PullRequestsOpenParams(" ", "o/r", [], true), ArgumentException);
    Assert.throws(() => new PullRequestsOpenParams("github.com", " ", [], true), ArgumentException);
    Assert.throws(() => PullRequestsOpenParams.fromJson({ ...json, numbers: ["3"] }), JsonException);
    Assert.throws(() => PullRequestsOpenParams.fromJson({ ...json, isWhole: 1 }), JsonException);
    Assert.throws(() => PullRequestsOpenParams.fromJson({ ...json, lookedUp: ["4"] }), JsonException);
  }
}
