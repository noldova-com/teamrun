/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, type Message, MessageDetail, MessagePage, MessagePageParams, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

import { WireItems } from "../fixtures/wire-items.fixture.js";

@TestClass
export class StepStringTests {
  @TestMethod
  public savesNothingOnAStringOfTheLengthThatStaysWholeAndCutsOneThatIsLonger(): void {
    const whole = ProtocolResources.contentShortPreviewLength;
    const steps = Array.from({ length: 2_000 }, (_, index) => new MessageDetail(index, DetailKind.Command, "npm test",
      { output: "o".repeat(index === 0 ? whole : index === 1 ? whole + 1 : 1_000) }, "t"));

    const shortened = StepStringTests.shortened(steps);

    Assert.areEqual(`${String(whole)}: ${String(whole)}:${String(whole + 1)} ${String(whole)}:1000`,
      shortened.details.slice(0, 3).map(t => `${String(StepStringTests.outputOf(t).length)}:${t.clips.map(u => String(u.length)).join(",")}`).join(" "));
  }

  @TestMethod
  public keepsACommandsFirstLineThatIsLongerThanThePreview(): void {
    const steps = Array.from({ length: 1_000 }, (_, index) =>
      new MessageDetail(index, DetailKind.Command, `${"c".repeat(600)}\n${"o".repeat(2_000)}`, null, "t"));

    const shortened = StepStringTests.shortened(steps);

    Assert.isTrue(shortened.details.length === 1_000 && shortened.details.every(t => t.text === "c".repeat(600) && t.clips.length === 1));
  }

  @TestMethod
  public countsWhatAnEscapedStringSavesOnTheWireSoItIsCutNoFurtherThanThePageNeeds(): void {
    const steps = Array.from({ length: 600 }, (_, index) => new MessageDetail(index, DetailKind.Command, "npm test", { output: "\n".repeat(1_500) }, "t"));

    const shortened = StepStringTests.shortened(steps);

    Assert.isTrue(shortened.details.length === 600
      && shortened.details.every(t => StepStringTests.outputOf(t) === "\n".repeat(ProtocolResources.contentShortPreviewLength)));
  }

  private static shortened(steps: readonly MessageDetail[]): Message {
    const page = new MessagePage([WireItems.message(0, steps)], false, false, 1);
    Assert.isTrue(WireContent.lengthOf(page.toJson()) > ProtocolResources.messagePageLength);
    const [message] = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, new MessagePageParams("c1", null, null, 50, true).toJson(),
      page.toJson())).messages;
    Assert.isDefined(message);
    return message;
  }

  private static outputOf(step: MessageDetail): string {
    return String(WireItems.fieldOf(step.payload, "output"));
  }
}
