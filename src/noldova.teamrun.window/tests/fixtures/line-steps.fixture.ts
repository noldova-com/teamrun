/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { SampleData } from "./sample-data.fixture";
import { SendSteps } from "./send-steps.fixture";

export class LineSteps {
  public static readonly thought: MessageDetail = SampleData.detail(0, DetailKind.Reasoning, "I'll compare each link with the release files.");
  public static readonly command: MessageDetail = new MessageDetail(1, DetailKind.Command, "> npm test",
    { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
  public static readonly output: MessageDetail = new MessageDetail(2, DetailKind.Note, "3 passed", { toolUseId: "b1", isError: false }, SampleData.timestamp);
  public static readonly ran: readonly MessageDetail[] = [LineSteps.thought, LineSteps.command, LineSteps.output];
  public static readonly all: readonly MessageDetail[] = [...LineSteps.ran, ...SendSteps.sent(3, "Dan")];

  public static readonly long: string = "I'll compare each link with the release files. ".repeat(20).trim();
  public static readonly longRan: readonly MessageDetail[] = [SampleData.detail(0, DetailKind.Reasoning, LineSteps.long), LineSteps.command, LineSteps.output];
  public static readonly longSent: readonly MessageDetail[] = [SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: LineSteps.long }),
    SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c2", [], ["Dan"]).toJson()))];

  public static at(details: readonly MessageDetail[], at: string): readonly MessageDetail[] {
    return details.map(t => new MessageDetail(t.sequence, t.kind, t.text, t.payload, at, t.parentSequence));
  }

  public static timed(details: readonly MessageDetail[], minute: number): readonly MessageDetail[] {
    return LineSteps.at(details, OtherChatsFeed.at(minute));
  }

  public static after(count: number, minute: number): readonly MessageDetail[] {
    return LineSteps.timed(LineSteps.ran, minute).map(t => new MessageDetail(t.sequence + count, t.kind, t.text, t.payload, t.createdAt));
  }

  public static async playAsync(feed: OtherChatsFeed, sequence: number, minute: number): Promise<void> {
    const origin = `m${sequence - 1}`;
    const steps = LineSteps.timed(LineSteps.all, minute);
    for (let count = 0; count <= steps.length; count++)
      await feed.putAsync(sequence, origin, steps.slice(0, count), MessageStatus.Running, minute);
    await feed.putAsync(sequence, origin, steps, MessageStatus.Completed, minute);
  }
}
