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
import { PullRequestEndParams } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestEndParamsTests {
  @TestMethod
  public keepsItsValuesOverTheWireAndRefusesAnEndWithoutItsPage(): void {
    const merged = { url: "https://github.com/o/r/pull/1", title: "Draw the map", mergedAt: "2026-12-30T09:00:00.000Z", sightings: null };
    const closed = { url: "https://github.com/o/r/pull/2", title: "", mergedAt: null, sightings: 4 };

    for (const json of [merged, closed]) {
      const params = new PullRequestEndParams(json.url, json.title, json.mergedAt, json.sightings);
      Assert.areEqual(JSON.stringify(json), JSON.stringify(PullRequestEndParams.fromJson(params.toJson()).toJson()));
    }
    Assert.throws(() => new PullRequestEndParams(" ", "", null), ArgumentException);
    Assert.throws(() => PullRequestEndParams.fromJson({ url: "u", title: "t" }), JsonException);
    Assert.throws(() => PullRequestEndParams.fromJson({ ...merged, sightings: "4" }), JsonException);
  }
}
