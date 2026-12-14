/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type Approval, DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class ReplyMoment {
  private static readonly woke: MessageDetail = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" },
    SampleData.timestamp);
  private static readonly linting: MessageDetail = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" },
    SampleData.timestamp);
  private static readonly said: MessageDetail = SampleData.detail(2, DetailKind.Text, "The code is clean.");

  public constructor(public readonly name: string, public readonly sequence: number, public readonly origin: string,
    public readonly details: readonly MessageDetail[], public readonly status: MessageStatus, public readonly approval: Approval | null = null) {
  }

  public get isRow(): boolean {
    return this.details.length > 1;
  }

  public static wakesAt(sequence: number): readonly ReplyMoment[] {
    return [
      new ReplyMoment("waiting", sequence, "m17", [ReplyMoment.woke], MessageStatus.Pending),
      new ReplyMoment("running empty", sequence, "m17", [ReplyMoment.woke], MessageStatus.Running),
      new ReplyMoment("ended empty", sequence, "m17", [ReplyMoment.woke], MessageStatus.Completed),
      new ReplyMoment("running with a step", sequence, "m17", [ReplyMoment.woke, ReplyMoment.linting], MessageStatus.Running),
      new ReplyMoment("ended with a text", sequence, "m17", [ReplyMoment.woke, ReplyMoment.linting, ReplyMoment.said], MessageStatus.Completed)
    ];
  }
}
