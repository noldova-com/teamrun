/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { HistorySamples } from "./history-samples.fixture";
import { SampleData } from "./sample-data.fixture";
import { WakeChat } from "./wake-chat.fixture";

export class FooterFollowerCase {
  public static readonly every: readonly FooterFollowerCase[] = [true, false].flatMap(always => [
    new FooterFollowerCase("the note that its reply went to the message that was waiting", FooterFollowerCase.note(), always, true),
    new FooterFollowerCase("its text", WakeChat.reply("r2", 2, "q0", "And the list is tidy.", 12, 1, []), always, true),
    new FooterFollowerCase("the wake that started it", FooterFollowerCase.wake(), always, true),
    new FooterFollowerCase("a background command's wake row", FooterFollowerCase.wakeRow(), always, false)
  ]);

  public readonly first: string;
  public readonly next: Message;
  public readonly footerAlways: boolean;
  public readonly isJoined: boolean;
  public readonly shown: string;
  public readonly place: string;

  public constructor(first: string, next: Message, footerAlways: boolean, isJoined: boolean) {
    this.first = first;
    this.next = next;
    this.footerAlways = footerAlways;
    this.isJoined = isJoined;
    this.shown = footerAlways ? "Always" : "On hover";
    this.place = isJoined ? "joined under that reply's name row, which keeps the buttons for both" : "the block gap below that reply's footer row and clear of its buttons";
  }

  private static note(): Message {
    return new Message("r2", "c3", 2, MessageAuthor.Provider, "q0", MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Note, "Claude Code didn't answer this: its reply went to the message that was waiting.")],
      SampleData.provenance, WakeChat.at(12), WakeChat.at(12), WakeChat.at(13));
  }

  private static wakeRow(): Message {
    return HistorySamples.taskWake("w2", 2, "Your background command \"Run the tests\" (bg-7) exited with code 0.",
      HistorySamples.wakeTask("command", "Run the tests", "exited with code 0", "2 passed"));
  }

  private static wake(): Message {
    const woke = new MessageDetail(0, DetailKind.Note, "Started when the background task Run the tests ended.",
      { source: "wake", description: "Run the tests" }, WakeChat.at(12));
    return new Message("w2", "c3", 2, MessageAuthor.Provider, "r1", MessageStatus.Completed,
      [woke, SampleData.detail(1, DetailKind.Text, "The tests passed.")], SampleData.provenance, WakeChat.at(12), WakeChat.at(12), WakeChat.at(13));
  }
}
