/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessagePage } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { ConversationWindow } from "../../../src/app/models/conversation-window";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ConversationWindow", () => {
  it("starts with its chat's id, nothing loaded and no holders", () => {
    const opened = new ConversationWindow("c1");

    expect([opened.conversationId, opened.history(), opened.index(), opened.pendingPosition(), opened.isLoaded(), opened.holders, opened.generation,
      opened.loading]).toEqual(["c1", null, [], null, false, 0, 0, null]);
  });

  it("holds the messages of its history, and none before that is read", () => {
    const opened = new ConversationWindow("c1");
    const before = opened.holds(SampleData.reply.id);
    opened.history.set(new ConversationHistorySource(new MessagePage([SampleData.userMessage, SampleData.reply], false, false, 2), () => Promise.resolve([])));

    expect([before, opened.holds(SampleData.reply.id), opened.holds("gone")]).toEqual([false, true, false]);
  });

  it("remembers which replies asked, and keeps the same set while it learns nothing new", () => {
    const opened = new ConversationWindow("c1");
    opened.rememberAsked(["m1", "m2"]);
    const known = opened.askedReplyIds();
    opened.rememberAsked(["m2"]);
    const same = opened.askedReplyIds() === known;
    opened.rememberAsked(["m2", "m3"]);

    expect([same, [...opened.askedReplyIds()]]).toEqual([true, ["m1", "m2", "m3"]]);
  });
});
