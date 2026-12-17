/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { SampleData } from "./sample-data.fixture";
import { SendSteps } from "./send-steps.fixture";

export class LineSteps {
  public static readonly thought: MessageDetail = SampleData.detail(0, DetailKind.Reasoning, "I'll compare each link with the release files.");
  public static readonly command: MessageDetail = new MessageDetail(1, DetailKind.Command, "> npm test",
    { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
  public static readonly output: MessageDetail = new MessageDetail(2, DetailKind.Note, "3 passed", { toolUseId: "b1", isError: false }, SampleData.timestamp);
  public static readonly ran: readonly MessageDetail[] = [LineSteps.thought, LineSteps.command, LineSteps.output];
  public static readonly all: readonly MessageDetail[] = [...LineSteps.ran, ...SendSteps.sent(3, "Dan")];

  public static at(details: readonly MessageDetail[], at: string): readonly MessageDetail[] {
    return details.map(t => new MessageDetail(t.sequence, t.kind, t.text, t.payload, at, t.parentSequence));
  }

  public static async playAsync(feed: OtherChatsFeed, sequence: number, minute: number): Promise<void> {
    const origin = `m${sequence - 1}`;
    for (let count = 0; count <= LineSteps.all.length; count++)
      await feed.putAsync(sequence, origin, LineSteps.all.slice(0, count), MessageStatus.Running, minute);
    await feed.putAsync(sequence, origin, LineSteps.all, MessageStatus.Completed, minute);
  }
}
