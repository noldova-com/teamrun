/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  DetailKind,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  ObservedSettings,
  Provenance,
  ReplyUsage,
  RequestedSettings
} from "@noldova/teamrun.protocol";

export class ToldReplies {
  public static readonly answer: MessageDetail = ToldReplies.step(0, DetailKind.Text, null, "All done");
  public static readonly plan: MessageDetail = ToldReplies.step(1, DetailKind.Plan, { steps: [] });
  public static readonly working: MessageDetail = ToldReplies.step(2, DetailKind.SubAgent, { status: "Running" });
  public static readonly worked: MessageDetail = ToldReplies.step(2, DetailKind.SubAgent, { status: "Completed" });
  public static readonly changed: MessageDetail = ToldReplies.step(3, DetailKind.FileChange, { changes: [{ path: "a.ts", kind: "add", diff: null }] });
  public static readonly edited: MessageDetail = ToldReplies.step(3, DetailKind.FileChange, { tool: "Edit", input: { file_path: "a.ts" } });
  public static readonly noted: MessageDetail = ToldReplies.step(3, DetailKind.FileChange, { tool: "NotebookEdit", input: { notebook_path: "a.ipynb" } });
  public static readonly listed: MessageDetail = ToldReplies.step(3, DetailKind.FileChange, ["a.ts"]);
  public static readonly asked: MessageDetail = ToldReplies.step(3, DetailKind.FileChange, { tool: "Read", input: "a.ts" });

  public static step(sequence: number, kind: DetailKind, payload: JsonValue, text: string = "step"): MessageDetail {
    return new MessageDetail(sequence, kind, text, payload, "t");
  }

  public static reply(chatId: string, sequence: number, status: MessageStatus, details: readonly MessageDetail[], usage: ReplyUsage | null = null): Message {
    const isOpen = status === MessageStatus.Running;
    return new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, null, status, details,
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false, null, null, usage),
      "t", "t", isOpen ? null : `2026-12-21T00:00:0${sequence}.000Z`, [], "tm-ada", "Ada");
  }

  public static sent(chatId: string, sequence: number): Message {
    return new Message(`s${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [ToldReplies.step(0, DetailKind.Text, null, "Look at this")], null, "t", null, "t", [new MessageAttachment("a.txt", "text/plain", 1, "/a.txt")]);
  }

  public static all(chatId: string): readonly Message[] {
    const usage = new ReplyUsage(1, 2, null, null);
    const { answer, plan, working, worked, changed, edited, noted, listed, asked } = ToldReplies;
    return [ToldReplies.sent(chatId, 0),
      ToldReplies.reply(chatId, 1, MessageStatus.Completed, [answer, plan, worked, changed], usage),
      ToldReplies.reply(chatId, 2, MessageStatus.Interrupted, [answer, ToldReplies.step(1, DetailKind.Text, null, "Then more"), edited], usage),
      ToldReplies.reply(chatId, 3, MessageStatus.Failed, [working, noted]),
      ToldReplies.reply(chatId, 4, MessageStatus.Completed, []),
      ToldReplies.reply(chatId, 5, MessageStatus.Completed, [ToldReplies.step(0, DetailKind.Command, null), listed]),
      ToldReplies.reply(chatId, 6, MessageStatus.Completed, [asked])];
  }
}
