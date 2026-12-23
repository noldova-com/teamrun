/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, type MessageDetail } from "@noldova/teamrun.protocol";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { QuietReplyCase } from "./quiet-reply-case.fixture";
import { SampleData } from "./sample-data.fixture";

export class StoredNoteCase {
  private constructor(
    public readonly name: string,
    public readonly line: string,
    public readonly addTo: (feed: OtherChatsFeed) => OtherChatsFeed
  ) {
  }

  public static inReplies(): readonly StoredNoteCase[] {
    return [
      StoredNoteCase.ofWake("its own background command", { source: "wake", taskId: "t1", command: "npm run docs", description: "Build the guide" }),
      StoredNoteCase.ofReply("an earlier session that couldn't be resumed", { source: "resume" }),
      StoredNoteCase.ofReply("a move to another account", { source: "sustain", handover: "Go on with the guide.", carried: ["The guide"], reads: null }),
      StoredNoteCase.ofReply("a chain of hand-offs that stopped", { source: "handOff" }),
      StoredNoteCase.ofReply("changes that can't be listed", { source: "workingTree", changesNote: true }),
      StoredNoteCase.ofReply("a command moved to the background", { source: "commandMoved", movedToolUseId: "b0", byName: "Bob" }),
      StoredNoteCase.ofReply("a shared server that failed", { source: "sharedMcpServers" }),
      StoredNoteCase.ofReply("later replies that went ahead", { source: "wentAhead" }),
      StoredNoteCase.ofReply("a note of a later version", { source: "later" })
    ];
  }

  public static afterWakes(): readonly StoredNoteCase[] {
    return [
      new StoredNoteCase("a background command that ended", ".wake-line",
        t => t.taskWake(".", 1, "m0", [...QuietReplyCase.step(1), QuietReplyCase.thought(3)])),
      new StoredNoteCase("another chat that answered", "nol-teamrun-reply-line",
        t => t.woken(["Bob"], 1, [], { wakeReplyId: "m2" }).replyWith(StoredNoteCase.received(
        { wakeChatId: "c2", wakeReplies: [{ name: "Bob", status: "Completed", text: "Bob answers." }] }), 1)),
      new StoredNoteCase("another chat whose answer was lost", ".wake-line", t => t.woken([], 1, [], { wakeReplyId: "m2", wakeEnd: "lost" })
        .replyWith(StoredNoteCase.received({ wakeChatId: "c2", wakeReplies: [], wakeEnd: "lost" }), 1))
    ];
  }

  public static onOwnLines(): readonly StoredNoteCase[] {
    const by = { teammateId: "lead", teammateName: "Lead", byTeammateId: null, byName: "Bob" };
    return [
      StoredNoteCase.ofLine("sessionReset", ".nol-teamrun-session-reset-line", by),
      StoredNoteCase.ofLine("sessionCompacted", "nol-teamrun-session-compacted-line", {
        teammateId: "lead", teammateName: "Lead", throughSequence: 0, throughAt: SampleData.timestamp, summary: "The guide is merged.", newSession: false,
        compaction: true, summaryAskedAt: null
      }),
      StoredNoteCase.ofLine("memberSettings", ".nol-teamrun-member-settings-line", { ...by, settings: null }),
      StoredNoteCase.ofLine("wentAhead", ".nol-teamrun-waiting-line", { chatId: "c2", messageId: "q1", teammateName: "Lead" }),
      new StoredNoteCase("usageHandOff", "nol-teamrun-usage-hand-off-line", t => t.replyWith(
        [...QuietReplyCase.step(0), QuietReplyCase.thought(2), QuietReplyCase.note(3, { source: "usageHandOff", handedOff: true })], 1)),
      StoredNoteCase.ofLine("later", "nol-teamrun-usage-hand-off-line", {})
    ];
  }

  private static ofReply(name: string, data: JsonObject): StoredNoteCase {
    return new StoredNoteCase(name, "[data-message-id=m1] .nol-message-author",
      t => t.replyWith([...QuietReplyCase.step(0), QuietReplyCase.thought(2), QuietReplyCase.note(3, data)], 1));
  }

  private static ofWake(name: string, data: JsonObject): StoredNoteCase {
    return new StoredNoteCase(name, "[data-message-id=m1] .nol-message-author",
      t => t.replyWith([QuietReplyCase.note(0, data), ...QuietReplyCase.step(1), QuietReplyCase.thought(3)], 1));
  }

  private static ofLine(source: string, line: string, facts: JsonObject): StoredNoteCase {
    return new StoredNoteCase(source, line, t => t.noted(source, "Noted.", 1, facts));
  }

  private static received(view: JsonObject): readonly MessageDetail[] {
    return [QuietReplyCase.note(0, { source: "wakeReceived", ...view }), ...QuietReplyCase.step(1), QuietReplyCase.thought(3),
      SampleData.detail(4, DetailKind.Text, ".")];
  }
}
