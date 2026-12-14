/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Message, MessageAuthor, type MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class WakeChat {
  private static readonly CHAT_ID: string = "c3";

  public static at(seconds: number): string {
    return new Date(Date.parse(SampleData.timestamp) + seconds * 1000).toISOString();
  }

  public static reply(id: string, sequence: number, inReplyTo: string, text: string, start: number, seconds: number | null, details: readonly MessageDetail[]): Message {
    return new Message(id, WakeChat.CHAT_ID, sequence, MessageAuthor.Provider, inReplyTo, Object.isNull(seconds) ? MessageStatus.Running : MessageStatus.Completed,
      [...details, SampleData.detail(1, DetailKind.Text, text)], SampleData.provenance, WakeChat.at(start), WakeChat.at(start), Object.isNull(seconds) ? null : WakeChat.at(start + seconds));
  }

  public static woken(details: readonly MessageDetail[]): Message {
    return new Message("w2", WakeChat.CHAT_ID, 2, MessageAuthor.Provider, "r1", MessageStatus.Running, [...details],
      SampleData.provenance, WakeChat.at(100), WakeChat.at(100), null);
  }

  public static asked(id: string, sequence: number, text: string, seconds: number): Message {
    return new Message(id, WakeChat.CHAT_ID, sequence, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)], null,
      WakeChat.at(seconds), null, WakeChat.at(seconds));
  }

  public static stopped(id: string, sequence: number, inReplyTo: string, text: string, start: number): Message {
    return new Message(id, WakeChat.CHAT_ID, sequence, MessageAuthor.Provider, inReplyTo, MessageStatus.Cancelled, [SampleData.detail(1, DetailKind.Text, text)],
      SampleData.provenance, WakeChat.at(start), WakeChat.at(start), WakeChat.at(start + 5));
  }

  public static sent(id: string, sequence: number, text: string, seconds: number, sender: MessageSender): Message {
    return new Message(id, WakeChat.CHAT_ID, sequence, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)], null,
      WakeChat.at(seconds), null, WakeChat.at(seconds), [], null, null, [], sender);
  }

  public static fromChat(chatId: string, teammateId: string, name: string): MessageSender {
    return new MessageSender(chatId, teammateId, name);
  }

  public static fromOutside(chatId: string, name: string): MessageSender {
    return new MessageSender(chatId, null, name, true);
  }
}
