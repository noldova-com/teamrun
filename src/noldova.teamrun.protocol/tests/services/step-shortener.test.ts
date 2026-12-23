/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ContentClip, DetailKind, StepShortener } from "@noldova/teamrun.protocol";

@TestClass
export class StepShortenerTests {
  private static readonly long: string = "o".repeat(1_000);

  @TestMethod
  public namesCommandsFileChangesAndToolCallsAsStepsButNotItsOwnToolsOrTheirAnswers(): void {
    const command = { kind: DetailKind.Command, text: "$ run", payload: null };
    const change = { kind: DetailKind.FileChange, text: "Changed", payload: null };
    const call = { kind: DetailKind.Note, text: "Read", payload: { tool: "Read", toolUseId: "t1" } };
    const answer = { kind: DetailKind.Note, text: "Read it", payload: { toolUseId: "t1" } };
    const own = { kind: DetailKind.Note, text: "Sent", payload: { tool: "mcp__teamrun__teamrun_send_message", toolUseId: "t2" } };
    const ownAnswer = { kind: DetailKind.Note, text: "Sent it", payload: { toolUseId: "t2" } };
    const note = { kind: DetailKind.Note, text: "A note", payload: { source: "x" } };
    const text = { kind: DetailKind.Text, text: "Done.", payload: null };

    const steps = StepShortener.stepsIn([command, change, call, answer, own, ownAnswer, note, text, null]);

    Assert.areEqual(4, steps.length);
    Assert.isTrue([command, change, call, answer].every((t, index) => t === steps[index]));
  }

  @TestMethod
  public cutsEachLongStringAndNamesItWithItsLength(): void {
    const step = { kind: DetailKind.Note, text: "Read", payload: { path: StepShortenerTests.long, parts: [{ output: StepShortenerTests.long }], count: 3 } };

    const short = StepShortener.shortened(step, 256);

    Assert.areEqual(JSON.stringify({ kind: DetailKind.Note, text: "Read",
      payload: { path: StepShortenerTests.long, parts: [{ output: "o".repeat(256) }], count: 3 },
      clips: [{ path: ContentClip.pathOf(["payload", "parts", 0, "output"]), length: 1_000 }] }), JSON.stringify(short));
  }

  @TestMethod
  public returnsTheSameStepWhenNothingIsLongerOrItHasNoText(): void {
    const step = { kind: DetailKind.Command, text: "o".repeat(256), payload: { command: StepShortenerTests.long } };

    Assert.isTrue(step === StepShortener.shortened(step, 256));
    const bare = { kind: DetailKind.Note };
    Assert.isTrue(bare === StepShortener.shortened(bare, 256));
  }

  @TestMethod
  public keepsTheFullLengthOfAStringCutBeforeAndTheOtherClips(): void {
    const text = new ContentClip(ContentClip.pathOf(["text"]), 90_000).toJson();
    const other = new ContentClip(ContentClip.pathOf(["payload", "output"]), 70_000).toJson();
    const step = { kind: DetailKind.Note, text: StepShortenerTests.long, payload: { tool: "Read", output: "short" }, clips: [text, other] };

    const short = StepShortener.shortened(step, 256);

    Assert.areEqual(JSON.stringify([other, text]), JSON.stringify(short["clips"]));
    Assert.areEqual("o".repeat(256), short["text"]);
  }

  @TestMethod
  public keepsACommandsFirstLineAndAPatchsFirstLineWhole(): void {
    const line = "$ ".padEnd(400, "c");
    const text = `${line}\n${StepShortenerTests.long}`;
    const step: JsonObject = { kind: DetailKind.Command, text, payload: { patch: text } };

    const short = StepShortener.shortened(step, 256);

    Assert.areEqual(JSON.stringify([line, { patch: line }]), JSON.stringify([short["text"], short["payload"]]));
    Assert.isTrue(StepShortener.shortened({ ...step, text: line, payload: { patch: line } }, 256)["clips"] === undefined);
  }

  @TestMethod
  public neverSplitsASurrogatePair(): void {
    Assert.areEqual("a", StepShortener.previewOf("a\u{1F600}b", 2));
    Assert.areEqual("a\u{1F600}", StepShortener.previewOf("a\u{1F600}b", 3));
  }
}
