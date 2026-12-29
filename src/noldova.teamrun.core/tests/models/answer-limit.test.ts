/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AnswerLimit } from "@noldova/teamrun.core";
import { MessageSender, SenderAutomation } from "@noldova/teamrun.protocol";

@TestClass
export class AnswerLimitTests {
  @TestMethod
  public limitsWhatComesFromOutsideOrFromAnAutomationAndNothingElse(): void {
    const automation = new SenderAutomation("a1", 1);
    const limits = [null, new MessageSender("c1", "t1", "Ada"), new MessageSender("c1", null, "Codex", true), MessageSender.fromCommandLine("c1"),
      new MessageSender("c1", "t1", "Ada", false, false, automation)].map(t => AnswerLimit.of(t));

    Assert.areEqual("false,false,true,false,false", limits.map(t => t.isOutside).join());
    Assert.areEqual("null,null,null,null,a1", limits.map(t => String(t.automation?.automationId ?? null)).join());
  }

  @TestMethod
  public equalsOnlyALimitThatAllowsTheSame(): void {
    const limitOf = (id: string, level: number): AnswerLimit => new AnswerLimit(false, new SenderAutomation(id, level));
    const limits = [AnswerLimit.none, AnswerLimit.outside, limitOf("a1", 1), limitOf("a1", 2), limitOf("a2", 1)];
    const same = [new AnswerLimit(false, null), new AnswerLimit(true, null), limitOf("a1", 1), limitOf("a1", 2), limitOf("a2", 1)];

    Assert.areEqual("0,1,2,3,4", limits.map(t => same.flatMap((u, index) => t.equals(u) ? [index] : []).join("+")).join());
  }
}
