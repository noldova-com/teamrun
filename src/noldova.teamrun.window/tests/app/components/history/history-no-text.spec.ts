/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { QuietReplyCase } from "../../../fixtures/quiet-reply-case.fixture";

describe("HistoryComponent's replies without a text", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]);
  });

  afterEach(() => feed.release());

  it.each([true, false])("shows two joined replies without a text under one name with their time, also after a reload, with only the last text shown: %s",
    async isLastTextOnly => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).from("Bob", "The guide is merged.", 0)
        .put(1, "m0", QuietReplyCase.answering().details, MessageStatus.Completed, 1)
        .put(2, "m1", QuietReplyCase.woken().details, MessageStatus.Completed, 1);

      await feed.openAsync();
      const first = feed.missingTexts();
      await feed.reopenAsync();

      expect([...first, ...feed.missingTexts()]).toEqual([]);
      expect(feed.shownTexts("nol-teamrun-history-message .nol-message-author")).toEqual(["Lead"]);
      expect(feed.view.element().textContent).toContain(Resources.formatWorkedFor("2s"));
    });

  it("keeps a single reply's gap between the name and the time when the first of two joined replies shows nothing of its own", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).from("Bob", "The guide is merged.", 0)
      .put(1, "m0", QuietReplyCase.answering().details, MessageStatus.Completed, 1).put(2, "m1", QuietReplyCase.woken().details, MessageStatus.Completed, 1)
      .own("Is the guide merged?", 3).replyWith(QuietReplyCase.answering().details, 4);

    await feed.openAsync();

    expect(feed.shownTexts(".nol-message-author")).toEqual(["Lead", "Lead"]);
    expect(feed.placeOf(".activity-toggle", 1) - feed.placeOf(".nol-message-author", 1))
      .toBeCloseTo(feed.placeOf(".activity-toggle") - feed.placeOf(".nol-message-author"), 0);
  });

  it.each(QuietReplyCase.single())("shows no word for a missing text in a single reply with $name", async ({ details, status }) => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0).replyWith(details, 1, status);

    await feed.openAsync();
    const first = feed.missingTexts();
    feed.set(Resources.showLastTextOnlySetting, false);
    await feed.reopenAsync();

    expect([...first, ...feed.missingTexts()]).toEqual([]);
    expect(feed.shownTexts("[data-message-id=m1] .nol-message-author")).toEqual(["Lead"]);
  });

  it.each(["wake", "wakeReceived", "resume", "sustain", "handOff", "workingTree", "commandMoved", "sharedMcpServers", "wentAhead", "usageHandOff", "chatWake",
    "sessionReset", "sessionCompacted", "memberSettings", "later"])("shows no word for a missing text with a stored note from %s, in a reply or on its own line",
    async source => {
      feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0).replyWith([QuietReplyCase.note(0, { source })], 1)
        .noted(source, "Noted.", 2).reply("The guide is merged.", 3);

      await feed.openAsync();
      const first = feed.missingTexts();
      feed.set(Resources.showLastTextOnlySetting, false);
      await feed.reopenAsync();

      expect([...first, ...feed.missingTexts()]).toEqual([]);
      expect(feed.view.element().textContent).toContain("The guide is merged.");
    });
});
