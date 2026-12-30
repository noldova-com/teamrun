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
import { CheckCandidate } from "@noldova/teamrun.protocol";

@TestClass
export class CheckCandidateTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const json = { teammateId: "t1", name: "Ada", provider: "Codex", isSameProvider: false, providerId: "p1", model: "large" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(CheckCandidate.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new CheckCandidate("t1", "Ada", "Codex", false, "p1", "large").toJson()));
    Assert.areEqual("teammateId", Assert.throws(() => new CheckCandidate(" ", "Ada", "Codex", false, "p1", null), ArgumentException).parameterName);
    Assert.throws(() => CheckCandidate.fromJson({ ...json, isSameProvider: "no" }), JsonException);
  }

  @TestMethod
  public answersAsBeforeOnlyWithTheSameProviderAndModel(): void {
    const shown = new CheckCandidate("t1", "Ada", "Codex", false, "p1", "large");
    const others = [["Codex", "p1", "large"], ["Local", "p1", "large"], ["Codex", "p2", "large"], ["Codex", "p1", null]] as const;

    Assert.areEqual("true false false false",
      others.map(([provider, providerId, model]) => shown.answersAs(new CheckCandidate("t1", "Ada B.", provider, true, providerId, model))).join(" "));
  }
}
