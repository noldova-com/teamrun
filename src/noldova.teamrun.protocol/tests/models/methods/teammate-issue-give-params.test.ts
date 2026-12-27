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
import { TeammateIssueGiveParams } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateIssueGiveParamsTests {
  @TestMethod
  public keepsTheIssueAndTheTeammateOrThatNobodyGetsIt(): void {
    const given = TeammateIssueGiveParams.fromJson(new TeammateIssueGiveParams("noldova-com/app#12", "t1").toJson());
    const taken = TeammateIssueGiveParams.fromJson(new TeammateIssueGiveParams("noldova-com/app#12", null).toJson());

    Assert.areEqual("noldova-com/app#12 t1", `${given.issue} ${given.teammateId}`);
    Assert.areEqual("noldova-com/app#12 null", `${taken.issue} ${taken.teammateId}`);
    Assert.throws(() => new TeammateIssueGiveParams(" ", null), ArgumentException);
    Assert.throws(() => new TeammateIssueGiveParams("noldova-com/app#12", " "), ArgumentException);
    Assert.throws(() => TeammateIssueGiveParams.fromJson({ issue: "noldova-com/app#12" }), JsonException);
    Assert.throws(() => TeammateIssueGiveParams.fromJson({ issue: "noldova-com/app#12", teammateId: " " }), JsonException);
  }

  @TestMethod
  public keepsWhoHadTheIssueWhenTheChangeWasChosenThatNobodyHadItOrThatItIsNotKnown(): void {
    const seen = ["t2", null, undefined].map(t => TeammateIssueGiveParams.fromJson(new TeammateIssueGiveParams("noldova-com/app#12", "t1", t).toJson()));

    Assert.areEqual("t2 null undefined", seen.map(t => String(t.seenTeammateId)).join(" "));
    Assert.areEqual("true true false", seen.map(t => "seenTeammateId" in t.toJson()).join(" "));
    Assert.throws(() => new TeammateIssueGiveParams("noldova-com/app#12", null, " "), ArgumentException);
    Assert.throws(() => TeammateIssueGiveParams.fromJson({ issue: "noldova-com/app#12", teammateId: null, seenTeammateId: " " }), JsonException);
  }
}
