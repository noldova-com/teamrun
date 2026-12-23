/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

import { Resources } from "../../src/resources";
import { OtherChatsFeed } from "./other-chats-feed.fixture";

export class OrderedSteps {
  public static readonly worked: readonly MessageDetail[] = [...OrderedSteps.ran(0, "Check the list", 3), OrderedSteps.said(2, "The list is right.", 3),
    ...OrderedSteps.ran(3, "Open the page", 4), ...OrderedSteps.ran(5, "Try the links", 5), OrderedSteps.said(7, "One link is old.", 10)];

  public static ran(sequence: number, title: string, minute: number): readonly MessageDetail[] {
    return [...OrderedSteps.runs(sequence, title, minute),
      new MessageDetail(sequence + 1, DetailKind.Note, "Done", { toolUseId: `b${String(sequence)}`, isError: false }, OtherChatsFeed.at(minute))];
  }

  public static runs(sequence: number, title: string, minute: number): readonly MessageDetail[] {
    return [new MessageDetail(sequence, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: `b${String(sequence)}`, [Resources.titleField]: title },
      OtherChatsFeed.at(minute))];
  }

  public static said(sequence: number, text: string, minute: number): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Text, text, null, OtherChatsFeed.at(minute));
  }
}
