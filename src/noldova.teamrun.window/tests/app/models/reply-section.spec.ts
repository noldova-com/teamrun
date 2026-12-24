/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { ReplySection } from "../../../src/app/models/reply-section";
import { SteeredMessage } from "../../fixtures/steered-message.fixture";
import { WakeChat } from "../../fixtures/wake-chat.fixture";

describe("ReplySection", () => {
  it("keeps the original reply without a steer and leaves a teammate's urgent words in its part", () => {
    const reply = SteeredMessage.ended;
    const urgent = SteeredMessage.urgent(reply.id, 10);
    expect(ReplySection.of(reply, []).map(t => t.reply)).toEqual([reply]);
    const parts = ReplySection.of(reply, [urgent]);
    expect(parts.map(t => t.reply)).toEqual([reply]);
    expect(parts.map(t => t.prompts)).toEqual([[urgent]]);
  });

  it("finds a teammate's urgent messages in the part that read them, and none of the person's own", () => {
    const first = SteeredMessage.urgent("s1", 5);
    const last = SteeredMessage.urgent("s1", 20);
    const steers = [first, SteeredMessage.steer(), last];
    const parts = ReplySection.of(SteeredMessage.ended, steers);
    expect(parts.map(t => ReplySection.receivedIn(t.reply, steers))).toEqual([[first], [last]]);
    expect(ReplySection.receivedIn(SteeredMessage.ended, [first, last])).toEqual([first, last]);
  });

  it("keeps a simultaneous step above the steer and an empty part between consecutive steers", () => {
    const reply = SteeredMessage.ended;
    const parts = ReplySection.of(reply, [SteeredMessage.steer(), SteeredMessage.said("s4", 4, "Wait.", 5)]);
    expect(parts.map(t => t.reply.details.map(d => d.sequence))).toEqual([[0, 1], [], [2]]);
    expect(parts.map(t => t.key)).toEqual(["s1", "s4", "s2"]);
  });

  it("uses the creation time until the reply starts and keeps empty parts after the last detail", () => {
    const reply = new Message("s1", "c3", 1, MessageAuthor.Provider, "s0", MessageStatus.Completed, [], SteeredMessage.ended.provenance, WakeChat.at(1), null, WakeChat.at(40));
    const parts = ReplySection.of(reply, [SteeredMessage.steer(), SteeredMessage.said("s4", 4, "Wait.", 25)]);
    expect(parts.map(t => t.reply.createdAt)).toEqual([WakeChat.at(1), WakeChat.at(12), WakeChat.at(25)]);
    expect(parts.map(t => t.reply.startedAt)).toEqual([null, WakeChat.at(12), WakeChat.at(25)]);
    expect(parts.map(t => t.reply.details)).toEqual([[], [], []]);
  });

  it("places each approval only where it was asked, including one simultaneous with the steer", () => {
    const parts = ReplySection.of(SteeredMessage.ended, [SteeredMessage.steer(), SteeredMessage.said("s4", 4, "Wait.", 25)]);
    const times = [2, 12, 18, 26];
    expect(parts.map(part => times.filter(t => part.containsTime(Date.parse(WakeChat.at(t)))))).toEqual([[2, 12], [18], [26]]);
  });

  it("keeps nested steps and a late result with their original calls at every depth", () => {
    const reply = SteeredMessage.reply(MessageStatus.Running, [
      new MessageDetail(0, DetailKind.SubAgent, "Search", null, WakeChat.at(3)),
      new MessageDetail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "first" }, WakeChat.at(4)),
      SteeredMessage.text(2, "After.", 14),
      new MessageDetail(3, DetailKind.SubAgent, "Read", null, WakeChat.at(15), 0),
      new MessageDetail(4, DetailKind.Command, "> pwd", null, WakeChat.at(16), 3),
      new MessageDetail(5, DetailKind.Note, "file.txt", { toolUseId: "first" }, WakeChat.at(17))
    ]);
    const parts = ReplySection.of(reply, [SteeredMessage.steer()]);
    expect(parts.map(t => t.reply.details.map(d => d.sequence))).toEqual([[0, 1, 3, 4, 5], [2]]);
  });
});
