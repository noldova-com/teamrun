/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageAuthor, MessageStatus, Provenance } from "@noldova/teamrun.protocol";

import { ReplySession } from "../../../src/app/models/reply-session";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ReplySession", () => {
  const reply = (sequence: number, status: MessageStatus, session: string | null = "s1", chatId: string = "c1", teammateId: string | null = "ada",
    providerId: string | null = `a${sequence}`): Message => new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, null, status, [],
      new Provenance(providerId, SampleData.provenance.requested, SampleData.provenance.observed, session, false), SampleData.timestamp, SampleData.timestamp,
      status === MessageStatus.Running ? null : SampleData.timestamp, [], teammateId, teammateId);
  const merged = (...messages: readonly Message[]): readonly string[] =>
    messages.reduce<readonly ReplySession[]>((all, t) => ReplySession.merge(all, t), []).map(t => `${t.chatId} ${t.providerId}`);

  it("keeps a teammate's last session in a chat, also when an older reply is read later", () => {
    const [older, newer] = [reply(3, MessageStatus.Completed), reply(4, MessageStatus.Completed)];

    expect([merged(older, newer), merged(newer, older)]).toEqual([["c1 a4"], ["c1 a4"]]);
    expect(merged(older, reply(5, MessageStatus.Completed, "s1", "c2"), reply(6, MessageStatus.Completed, "s1", "c1", "bob"))).toEqual(["c1 a3", "c2 a5", "c1 a6"]);
  });

  it("goes back to the session before when a reply ends without one", () => {
    const [before, running] = [reply(3, MessageStatus.Completed), reply(4, MessageStatus.Running)];

    expect(merged(before, running)).toEqual(["c1 a3", "c1 a4"]);
    expect(merged(before, running, reply(4, MessageStatus.Cancelled, null))).toEqual(["c1 a3"]);
    expect(merged(before, running, reply(4, MessageStatus.Completed))).toEqual(["c1 a4"]);
  });

  it("reads nothing from a message with no session, account or teammate", () => {
    const asked = new Message("m1", "c1", 3, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp);

    expect(merged(asked, reply(3, MessageStatus.Completed, null), reply(4, MessageStatus.Completed, "s1", "c1", null),
      reply(5, MessageStatus.Completed, "s1", "c1", "ada", null))).toEqual([]);
  });
});
