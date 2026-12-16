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
import { StoredNoteCase } from "../../../fixtures/stored-note-case.fixture";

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

  it.each([true, false])("shows no word for a missing text of two replies in the closed and the opened line, with only the last text shown: %s",
    async isLastTextOnly => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).from("Bob", "The guide is merged.", 0)
        .put(1, "m0", QuietReplyCase.answering().details, MessageStatus.Completed, 1)
        .put(2, "m1", QuietReplyCase.woken().details, MessageStatus.Completed, 1);

      await feed.openAsync();
      const closed = feed.missingTexts();
      const rows = feed.all("nol-teamrun-history-message").length;
      await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");

      expect([...closed, ...feed.missingTexts()]).toEqual([]);
      expect(feed.view.element().textContent).not.toContain("No text");
      expect(feed.all("nol-teamrun-history-message").length).toBeGreaterThan(rows);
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

  it.each([...StoredNoteCase.inReplies(), ...StoredNoteCase.afterWakes()])("shows no word for a missing text in a closed or opened reply with the note of $name",
    async ({ addTo, line }) => {
      addTo(feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0)).own("Thanks.", 9);

      await feed.openAsync();
      const missing = [...feed.missingTexts()];
      await feed.clickAsync(".activity-toggle");
      missing.push(...feed.missingTexts());
      feed.set(Resources.showLastTextOnlySetting, false);
      await feed.reopenAsync();
      missing.push(...feed.missingTexts());
      await feed.clickAsync(".run-toggle");

      expect([...missing, ...feed.missingTexts()]).toEqual([]);
      expect(feed.all(line).length).toBe(1);
      expect(feed.view.element().textContent).toContain(Resources.formatWorkedFor("1s"));
    });

  it("shows no word for a missing text when an ended background command's reply joins the quiet reply before it, also after a reload", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0).replyWith([...QuietReplyCase.step(0), QuietReplyCase.thought(2)], 1)
      .taskWake(".", 2, "m1", [...QuietReplyCase.step(1), QuietReplyCase.thought(3)]);

    await feed.openAsync();
    const missing = [...feed.missingTexts()];
    await feed.clickAsync(".activity-toggle");
    missing.push(...feed.missingTexts());
    await feed.reopenAsync();

    expect([...missing, ...feed.missingTexts()]).toEqual([]);
    expect(feed.shownTexts("nol-teamrun-history-message .nol-message-author")).toEqual(["Lead"]);
    expect(feed.all(".wake-line").length).toBe(1);
    expect(feed.view.element().textContent).toContain(Resources.formatWorkedFor("2s"));
  });

  it.each(StoredNoteCase.onOwnLines())("shows no word for a missing text beside the line of a stored note from $name", async ({ addTo, line }) => {
    addTo(feed.own("Is the guide merged?", 0)).own("Thanks.", 9);

    await feed.openAsync();

    expect(feed.missingTexts()).toEqual([]);
    expect(feed.all(line).length).toBe(1);
  });
});
