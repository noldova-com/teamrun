/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { EndedWork, Resources } from "@noldova/teamrun.core";
import {
  BackgroundTask, BackgroundTaskStatus, DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings,
  SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";

@TestClass
export class EndedWorkTests {
  private static readonly now: string = "2026-12-28T15:00:00.000Z";

  @TestMethod
  @TestData(null, 0, "")
  @TestData("  \n", 0, "")
  @TestData("one\n\ntwo\n\n", 3, "one\n\ntwo")
  public tellsOfACommandsLastLinesAndOfNoOutputWhenItWroteNone(output: string | null, lines: number, quote: string): void {
    const work = EndedWork.command("Run it", "item-1", EndedWorkTests.task(output), Resources.noInstructionEdits);

    Assert.areEqual(quote, work.quote ?? String.empty);
    Assert.areEqual(lines === 0, work.text.endsWith("exited with code 0, with no output."));
  }

  @TestMethod
  @TestData(false, false, null)
  @TestData(true, false, null)
  @TestData(true, true, "Done")
  public tellsOfASubAgentsResultOnlyOnceItsRowIsFound(hasOwner: boolean, isOwn: boolean, said: string | null): void {
    const row = new SubAgent(isOwn ? "call-1" : "call-2", null, "Review", null, SubAgentStatus.Completed, true).with({ summary: "Done" });
    const owner = new Message("m-1", "c-1", 1, MessageAuthor.Provider, "m-0", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.SubAgent, "Review", row.toJson(), EndedWorkTests.now)],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
      EndedWorkTests.now, EndedWorkTests.now, EndedWorkTests.now);

    const work = EndedWork.subAgent("Review", "item-1", EndedWorkTests.task(null, "call-1"), hasOwner ? owner : null, Resources.noInstructionEdits);

    Assert.areEqual(said, work.quote);
    Assert.areEqual(Object.isNull(said), work.text.endsWith("ended as completed, without a summary."));
  }

  private static task(output: string | null, subAgentId: string | null = null): BackgroundTask {
    return new BackgroundTask("t-1", "c-1", "m-1", "fake", "npm test", BackgroundTaskStatus.Completed, 0, EndedWorkTests.now, EndedWorkTests.now, output, subAgentId);
  }
}
