/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Message, MessageAuthor, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { SourceArrangement } from "../../../src/app/models/source-arrangement";
import { SourceMember } from "../../../src/app/models/source-member";
import { SourceRow } from "../../../src/app/models/source-row";
import { WakeReceived } from "../../../src/app/models/wake-received";
import { WakeReply } from "../../../src/app/models/wake-reply";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SourceArrangement", () => {
  const from = (id: string, sequence: number): SourceRow => {
    const message = new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, [], new MessageSender("c2", "bob", "Bob"));
    return new SourceRow(message, new SourceMember(message, new WakeReceived("c2", [new WakeReply("Bob", MessageStatus.Completed, "Go.")], null, null)), false, null);
  };
  const reply = (id: string, sequence: number, answers: Message | null): SourceRow => new SourceRow(new Message(id, "c1", sequence, MessageAuthor.Provider,
    answers?.id ?? null, MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp), null, false, answers);

  it("holds no member and no empty reply for a message it doesn't hold", () => {
    const arrangement = new SourceArrangement([]);

    expect([arrangement.members, arrangement.emptyRepliesTo("m1"), arrangement.answeredBy("m1")]).toEqual([[], [], null]);
  });

  it("lists its sources' members and each source's empty replies, and changes its shape when a reply joins a source or the rows split", () => {
    const first = from("m0", 0);
    const second = from("m3", 3);
    const rows = [first, reply("m1", 1, first.message), reply("m2", 2, first.message), second];
    const arrangement = new SourceArrangement(rows);
    const split = new SourceArrangement([first, second]);
    const fewer = new SourceArrangement(rows.filter(t => t.message.id !== "m2"));

    expect([arrangement.members.map(t => t.message.id), arrangement.emptyRepliesTo("m0").map(t => t.id), arrangement.answeredBy("m2")?.id,
      arrangement.emptyRepliesTo("m3")]).toEqual([["m0", "m3"], ["m1", "m2"], "m0", []]);
    expect(new Set([arrangement.shape, split.shape, fewer.shape]).size).toBe(3);
  });
});
