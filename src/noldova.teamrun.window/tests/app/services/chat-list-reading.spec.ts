/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Chat, ChatListMark, ChatListPart, ChatListPartParams } from "@noldova/teamrun.protocol";

import { ChatListReading } from "../../../src/app/services/chat-list-reading";
import { Listed } from "../../fixtures/listed.fixture";

describe("ChatListReading", () => {
  const chats = ["01", "02", "03"].map(t => new Chat(`c${t}`, "p1", t, `2026-01-${t}T08:00:00.000Z`, `2026-01-${t}T08:00:00.000Z`));

  function markOf(chat: Chat): ChatListMark {
    return new ChatListMark(chat.updatedAt, chat.id);
  }

  it("reads the parts one after another, then the first again, and gives the oldest chat first", async () => {
    const asked: ChatListPartParams[] = [];
    const [oldest, middle, newest] = [Listed.at(chats, 0), Listed.at(chats, 1), Listed.at(chats, 2)];
    const parts = [new ChatListPart([newest], markOf(newest)), new ChatListPart([middle], markOf(middle)), new ChatListPart([oldest], null),
      new ChatListPart([newest], markOf(newest))];
    const reading = new ChatListReading("p1", async t => Listed.at(parts, asked.push(ChatListPartParams.fromJson(t)) - 1).toJson());

    await reading.readFirstAsync();
    const first = [reading.isWhole, ...reading.chats.map(t => t.id)];
    await reading.readRestAsync();

    expect(first).toEqual([false, "c03"]);
    expect([reading.isWhole, ...reading.chats.map(t => t.id)]).toEqual([true, "c01", "c02", "c03"]);
    expect(asked.map(t => [t.projectId, t.after?.id ?? null])).toEqual([["p1", null], ["p1", "c03"], ["p1", "c02"], ["p1", null]]);
  });

  it("gives a chat that changes between two parts, and so moves out of the parts still to come, as it is after the change", async () => {
    const [oldest, newest] = [Listed.at(chats, 0), Listed.at(chats, 2)];
    const changed = oldest.withTitle("Changed", "2026-02-01T08:00:00.000Z");
    const parts = [new ChatListPart([newest], markOf(newest)), new ChatListPart([], null), new ChatListPart([changed], markOf(changed))];
    const reading = new ChatListReading("p1", async () => Listed.at(parts.splice(0, 1), 0).toJson());

    await reading.readFirstAsync();
    await reading.readRestAsync();

    expect(reading.chats.map(t => t.title)).toEqual(["Changed", "03"]);
  });

  it("asks once for a list that fits into one part, and keeps chats of the same moment in the order they came", async () => {
    let requests = 0;
    const same = ["b", "a"].map(t => new Chat(t, null, t, "2026-01-01T08:00:00.000Z", "2026-01-01T08:00:00.000Z"));
    const reading = new ChatListReading(null, async () => {
      requests++;
      return new ChatListPart(same, null).toJson();
    });

    await reading.readFirstAsync();
    await reading.readRestAsync();

    expect([requests, ...reading.chats.map(t => t.id)]).toEqual([1, "b", "a"]);
  });
});
