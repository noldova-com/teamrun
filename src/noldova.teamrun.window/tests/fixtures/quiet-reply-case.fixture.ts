/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class QuietReplyCase {
  private static readonly file: string = "/scratch/guide.md";

  private constructor(
    public readonly name: string,
    public readonly details: readonly MessageDetail[],
    public readonly status: MessageStatus = MessageStatus.Completed,
    public readonly isOnLine: boolean = false
  ) {
  }

  public static answering(): QuietReplyCase {
    return new QuietReplyCase("steps that end with a thought and a dot", [QuietReplyCase.thought(0), ...QuietReplyCase.step(1), QuietReplyCase.thought(3),
      ...QuietReplyCase.step(4), QuietReplyCase.thought(6), SampleData.detail(7, DetailKind.Text, "."), QuietReplyCase.outsideChange(8)]);
  }

  public static woken(): QuietReplyCase {
    return new QuietReplyCase("a wake note, steps and a dot", [
      QuietReplyCase.note(0, { source: "wake", taskId: "t1", command: "npm run docs", description: "Build the guide" }), QuietReplyCase.thought(1),
      ...QuietReplyCase.step(2), QuietReplyCase.thought(4), SampleData.detail(5, DetailKind.Text, "."),
      QuietReplyCase.note(6, { source: "workingTree", changesNote: true, partialEvidence: true }), QuietReplyCase.outsideChange(7)], MessageStatus.Completed, true);
  }

  public static single(): readonly QuietReplyCase[] {
    return [
      QuietReplyCase.answering(),
      QuietReplyCase.woken(),
      new QuietReplyCase("steps that end with a thought", [...QuietReplyCase.step(0), QuietReplyCase.thought(2)]),
      new QuietReplyCase("a thought", [QuietReplyCase.thought(0)]),
      new QuietReplyCase("a blank text", [SampleData.detail(0, DetailKind.Text, " ")]),
      new QuietReplyCase("nothing", []),
      new QuietReplyCase("nothing, stopped", [], MessageStatus.Cancelled),
      new QuietReplyCase("nothing, failed", [], MessageStatus.Failed)
    ];
  }

  public static note(sequence: number, data: JsonValue): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Note, "Noted.", data, SampleData.timestamp);
  }

  public static thought(sequence: number): MessageDetail {
    return SampleData.detail(sequence, DetailKind.Reasoning, "The guide is in order.");
  }

  public static step(sequence: number): readonly MessageDetail[] {
    const toolUseId = `b${sequence}`;
    return [
      new MessageDetail(sequence, DetailKind.Command, "> npm run docs",
        { tool: "Bash", input: { command: "npm run docs", description: "Build the guide" }, toolUseId, title: "Build the guide" }, SampleData.timestamp),
      QuietReplyCase.note(sequence + 1, { toolUseId, isError: false })
    ];
  }

  private static outsideChange(sequence: number): MessageDetail {
    return new MessageDetail(sequence, DetailKind.FileChange, "Edited 1 file.", {
      files: [QuietReplyCase.file], status: "completed", source: "workingTree", scratchRoot: "/scratch",
      changes: [{ path: QuietReplyCase.file, kind: "update", diff: "@@ -1 +1 @@\n-Old\n+New\n" }]
    }, SampleData.timestamp);
  }
}
