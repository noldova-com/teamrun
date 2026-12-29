/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Handover, HandoverForm, HandoverReply, HandoverStep, Resources } from "@noldova/teamrun.core";

@TestClass
export class HandoverReplyTests {
  @TestMethod
  public writesAStepsResultWholeCutOrByItsLastLineAndATextAlwaysWhole(): void {
    const result = ["x".repeat(3_000), "exit 1"].join(Resources.lineSeparator);
    const steps = [new HandoverStep(0, "Said"), new HandoverStep(1, null, "Tool: ls", result), new HandoverStep(2, null, null, result), new HandoverStep(3, null, "Tool: pwd")];

    const written = [HandoverForm.Whole, HandoverForm.Cut, HandoverForm.Line].map(form => steps.map(t => t.textOf(form, 7, Resources.noInstructionEdits)).join("|"));

    const cut = Handover.cut(result, 7);
    Assert.areEqual(["Said", `Tool: ls${Resources.lineSeparator}${result}`, result, "Tool: pwd"].join("|"), written[0]);
    Assert.areEqual(["Said", `Tool: ls${Resources.lineSeparator}${cut}`, cut, "Tool: pwd"].join("|"), written[1]);
    Assert.areEqual(["Said", `Tool: ls${Resources.lineSeparator}exit 1`, "exit 1", "Tool: pwd"].join("|"), written[2]);
  }

  @TestMethod
  public keepsEveryStepWholeWhenTheyTakeWhatTheyShould(): void {
    const stopped = HandoverReplyTests.stoppedOf([100, 100]);

    stopped.fit(HandoverReplyTests.sizeOf(100) * 2, 10_000);

    Assert.areEqual("0 0 false|100,100", `${HandoverReplyTests.stateOf(stopped)}|${HandoverReplyTests.lengthsOf(stopped, 2)}`);
  }

  @TestMethod
  public cutsTheOldestLongResultsFirstAndStopsOnceTheRestFits(): void {
    const stopped = HandoverReplyTests.stoppedOf([10_000, 100, 10_000, 10_000]);

    stopped.fit(25_000, 100_000);

    const [first, second, third, last] = HandoverReplyTests.lengthsOf(stopped, 4).split(",").map(Number);
    Assert.areEqual("1 0 true", HandoverReplyTests.stateOf(stopped));
    Assert.isTrue(Number(first) < 2_200 && second === 100 && third === 10_000 && last === 10_000);
  }

  @TestMethod
  public shortensManySmallStepsToTheirLastLineFromTheOldestOnAndKeepsTheNewestAndTheTextsWhole(): void {
    const steps = Array.from({ length: 300 }, (_, index) => index % 100 === 0 ? new HandoverStep(index, "t".repeat(1_500))
      : new HandoverStep(index, null, `Tool: run ${index}`, ["o".repeat(1_400), `exit ${index}`].join(Resources.lineSeparator)));
    const stopped = new HandoverReply(steps, 7, Resources.noInstructionEdits);

    stopped.fit(60_000, 160_000);

    const whole = steps.filter(t => stopped.textOf(t.sequence) === t.textOf(HandoverForm.Whole, 7, Resources.noInstructionEdits)).map(t => t.sequence);
    Assert.areEqual(0, stopped.leftOut);
    Assert.areEqual(["Tool: run 1", "exit 1"].join(Resources.lineSeparator), stopped.textOf(1));
    Assert.areEqual("0,100,200", whole.slice(0, 3).join(","));
    Assert.areEqual(299, whole.at(-1));
    Assert.isTrue(whole.length > 10 && whole.slice(3).every((t, index, all) => index === 0 || t === Number(all[index - 1]) + 1));
  }

  @TestMethod
  public shortensOneHugeNewestResultToItsStartAndEndAndLeavesTheOthersAsTheyFit(): void {
    const stopped = HandoverReplyTests.stoppedOf([100, 1_000_000]);

    stopped.fit(50_000, 100_000);

    Assert.areEqual("1 0 true", HandoverReplyTests.stateOf(stopped));
    Assert.areEqual(100, stopped.textOf(0).length);
    Assert.isTrue(stopped.textOf(1).includes(Resources.formatHandoverCut(998_000, 7)), stopped.textOf(1).slice(900, 1_200));
  }

  @TestMethod
  public leavesOutTheOldestStepsAndTextsOnlyWhenTheShortenedReplyOverrunsTheRoom(): void {
    const steps = [new HandoverStep(0, "a".repeat(500)), new HandoverStep(1, null, "Tool: one", ["o".repeat(900), "done"].join(Resources.lineSeparator)),
      new HandoverStep(2, "b".repeat(500)), new HandoverStep(3, "c".repeat(500))];
    const some = new HandoverReply(steps, 7, Resources.noInstructionEdits);
    const none = new HandoverReply(steps, 7, Resources.noInstructionEdits);

    some.fit(400, 1_100);
    none.fit(-5, -5);

    Assert.areEqual("1 1 true", HandoverReplyTests.stateOf(some));
    Assert.areEqual(["", ["Tool: one", "done"].join(Resources.lineSeparator), "b".repeat(500), "c".repeat(500)].join("|"), [0, 1, 2, 3].map(t => some.textOf(t)).join("|"));
    Assert.areEqual("0 4 true", HandoverReplyTests.stateOf(none));
  }

  @TestMethod
  public countsWhatItLeftOutOnlyOnceWhenItIsFittedAgainWithLessRoom(): void {
    const stopped = HandoverReplyTests.stoppedOf([100, 100, 100]);

    stopped.fit(204, 204);
    const first = HandoverReplyTests.stateOf(stopped);
    stopped.fit(203, 203);

    Assert.areEqual("0 1 true|0 2 true", `${first}|${HandoverReplyTests.stateOf(stopped)}`);
  }

  private static stoppedOf(lengths: readonly number[]): HandoverReply {
    return new HandoverReply(lengths.map((t, index) => new HandoverStep(index, null, null, "r".repeat(t))), 7, Resources.noInstructionEdits);
  }

  private static stateOf(stopped: HandoverReply): string {
    return `${stopped.shortened} ${stopped.leftOut} ${stopped.isCut}`;
  }

  private static lengthsOf(stopped: HandoverReply, count: number): string {
    return Array.from({ length: count }, (_, index) => stopped.textOf(index).length).join(",");
  }

  private static sizeOf(length: number): number {
    return length + Resources.transcriptSeparator.length;
  }
}
