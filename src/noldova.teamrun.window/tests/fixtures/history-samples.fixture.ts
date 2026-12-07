/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class HistorySamples {
  public static readonly wakeView: JsonObject = { wakeChatId: "c2", wakeReplies: [{ name: "Bob", status: MessageStatus.Completed, text: "Done." }] };
  private static readonly agent: string = "The work you sent to chat \"Second\" (c2) has ended.\n\n@Bob replied (message n9):\nDone.\n\nRead a message whole with `teamrun_list_messages`.";

  public static at(seconds: number): string {
    return new Date(Date.parse(SampleData.timestamp) + seconds * 1000).toISOString();
  }

  public static usageReply(id: string, sequence: number, text: string, handsOff: boolean): Message {
    const at = SampleData.timestamp;

    return new Message(id, "c3", sequence, MessageAuthor.Provider, "q0", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, text, { source: "usageHandOff", handedOff: handsOff }, at)], SampleData.provenance, at, at, at);
  }

  public static workedReply(id: string, sequence: number, inReplyTo: string, text: string, start: number, seconds: number | null, details: readonly MessageDetail[]): Message {
    return new Message(id, "c3", sequence, MessageAuthor.Provider, inReplyTo, Object.isNull(seconds) ? MessageStatus.Running : MessageStatus.Completed,
      [...details, SampleData.detail(1, DetailKind.Text, text)], SampleData.provenance, HistorySamples.at(start), HistorySamples.at(start),
      Object.isNull(seconds) ? null : HistorySamples.at(start + seconds));
  }

  public static asked(id: string, sequence: number, text: string, seconds: number): Message {
    return new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)], null, HistorySamples.at(seconds),
      null, HistorySamples.at(seconds));
  }

  public static chatWake(id: string, sequence: number, reply: string | null): Message {
    const at = SampleData.timestamp;

    return new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, HistorySamples.agent, { source: "chatWake", wakeId: `${id}-wake`, wakeSourceMessageId: "q0", ...HistorySamples.wakeView,
        ...Object.isNull(reply) ? {} : { wakeReplyId: reply } }, at)],
      null, at, null, at, [], null, null, [], new MessageSender("c2", "bob", "Bob"));
  }

  public static wakeEnded(end: string, chatId: string): JsonObject {
    return { wakeChatId: chatId, wakeReplies: [], wakeEnd: end };
  }

  public static sentWake(id: string, sequence: number, text: string, payload: JsonObject, notes: readonly string[], senderChat: string = "c2"): Message {
    const at = SampleData.timestamp;

    return new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { source: "chatWake", wakeId: `${id}-wake`, wakeSourceMessageId: "q0", ...payload }, at),
        ...notes.map((t, i) => new MessageDetail(i + 1, DetailKind.Note, t, null, at))], null, at, null, at, [], null, null, [], new MessageSender(senderChat, "bob", "Bob"));
  }

  public static wakeTask(kind: string, name: string, ending: string | null, text: string | null): JsonObject {
    return { kind, name, ending, text };
  }

  public static taskWake(id: string, sequence: number, text: string, wakeTask: JsonObject, end: string | null = null): Message {
    const at = SampleData.timestamp;

    return new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { source: "chatWake", wakeId: `${id}-wake`, wakeTask, ...Object.isNull(end) ? {} : { wakeEnd: end } }, at)],
      null, at, null, at, [], null, null, [], new MessageSender("c3", null, "TeamRun"));
  }

  public static oldWake(id: string, sequence: number, text: string): Message {
    const at = SampleData.timestamp;

    return new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { source: "chatWake", wakeId: `${id}-wake` }, at)], null, at, null, at, [], null, null, [],
      new MessageSender("c3", null, "TeamRun"));
  }
}
