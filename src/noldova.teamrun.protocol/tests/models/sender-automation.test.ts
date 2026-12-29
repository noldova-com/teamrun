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
import { MessageSender, SenderAutomation } from "@noldova/teamrun.protocol";

@TestClass
export class SenderAutomationTests {
  @TestMethod
  public staysWithTheSenderThroughJsonAndIsLeftOutWhereThereIsNone(): void {
    const automation = new SenderAutomation("a1", "claude", "acceptEdits", 2);
    const senders = [new MessageSender("c1", null, "Morning check", false, false, automation), new MessageSender("c1", "t1", "Ada", false, false, automation)]
      .map(t => MessageSender.fromJson(t.toJson()));

    Assert.areEqual("a1 claude acceptEdits 2,a1 claude acceptEdits 2", senders.map(t =>
      [t.automation?.automationId, t.automation?.kind, t.automation?.modeId, t.automation?.modeLevel].map(String).join(" ")).join());
    Assert.isNull(MessageSender.fromJson(new MessageSender("c1", "t1", "Ada").toJson()).automation);
    Assert.isFalse("automation" in new MessageSender("c1", "t1", "Ada").toJson());
  }

  @TestMethod
  public refusesABlankIdALevelThatIsNoWholeNumberFromZeroAndAnOutsideSender(): void {
    Assert.throws(() => new SenderAutomation(" ", "claude", null, 1), ArgumentException);
    Assert.throws(() => new SenderAutomation("a1", " ", null, 1), ArgumentException);
    for (const level of [-1, 1.5, Number.NaN])
      Assert.throws(() => new SenderAutomation("a1", "claude", null, level), ArgumentException);
    Assert.throws(() => new MessageSender("c1", null, "Codex", true, false, new SenderAutomation("a1", "claude", "default", 1)), ArgumentException);
    Assert.throws(() => MessageSender.fromJson({ chatId: "c1", teammateId: "t1", name: "Ada", automation: { automationId: "a1" } }), JsonException);
  }

  @TestMethod
  public allowsTheSameOnlyWithTheSameModeOnTheSameKindAndCanCountOnlyTheLevel(): void {
    const saved = new SenderAutomation("a1", "claude", "acceptEdits", 2);
    const others = [new SenderAutomation("a2", "claude", "acceptEdits", 2), new SenderAutomation("a1", "codex", "acceptEdits", 2),
      new SenderAutomation("a1", "claude", "auto", 2), new SenderAutomation("a1", "claude", "acceptEdits", 1), saved.withLevelOnly(2)];

    Assert.areEqual("true,false,false,false,false", others.map(t => saved.hasModeOf(t)).join());
    Assert.areEqual("false,true,false", [saved, saved.withLevelOnly(2), new SenderAutomation("a1", "claude", null, null)].map(t => t.isLevelOnly).join());
  }
}
