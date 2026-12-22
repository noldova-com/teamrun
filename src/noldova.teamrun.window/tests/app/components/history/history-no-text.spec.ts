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

  it.each([true, false])("shows no word for a missing text of two joined replies in the closed and the opened line, which counts their work, also after a reload, with only the last text shown: %s",
    async isLastTextOnly => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).from("Bob", "The guide is merged.", 0)
        .put(1, "m0", QuietReplyCase.answering().details, MessageStatus.Completed, 1)
        .put(2, "m1", QuietReplyCase.woken().details, MessageStatus.Completed, 1);

      await feed.openAsync();
      const closed = feed.missingTexts();
      const entries = feed.lines().length;
      await feed.clickAsync("nol-teamrun-work-line .work-open");

      const opened = feed.missingTexts();
      expect(feed.view.element().textContent).not.toContain("No text");
      expect([entries, feed.lines().length > entries, feed.all("nol-teamrun-history-message").length]).toEqual([1, true, 0]);
      expect(feed.lines()[0]).toContain("1 message from Bob · worked for 2s · ");
      await feed.reopenAsync();

      expect([...closed, ...opened, ...feed.missingTexts()]).toEqual([]);
    });

  it.each(QuietReplyCase.single())("shows no word for a missing text in a single reply with $name, which shows once, on a line only when a wake started it and else under its name",
    async ({ details, status, isOnLine }) => {
      feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0).replyWith(details, 1, status);

      await feed.openAsync();
      const first = feed.missingTexts();
      feed.set(Resources.showLastTextOnlySetting, false);
      await feed.reopenAsync();

      expect([...first, ...feed.missingTexts()]).toEqual([]);
      expect([feed.shownTexts("[data-message-id=m1] .nol-message-author"), feed.lines().length]).toEqual(isOnLine ? [[], 1] : [["Lead"], 0]);
    });

  it.each([...StoredNoteCase.inReplies(), ...StoredNoteCase.afterWakes()])("shows no word for a missing text in a closed or opened reply with the note of $name",
    async ({ addTo, line }) => {
      addTo(feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0)).own("Thanks.", 9);
      const opens = ".activity-toggle, nol-teamrun-work-line .work-open";

      await feed.openAsync();
      const missing = [...feed.missingTexts()];
      await feed.clickAsync(opens);
      missing.push(...feed.missingTexts());
      feed.set(Resources.showLastTextOnlySetting, false);
      await feed.reopenAsync();
      missing.push(...feed.missingTexts());
      await feed.clickAsync(".run-toggle, nol-teamrun-work-line .work-open");

      expect([...missing, ...feed.missingTexts()]).toEqual([]);
      expect(feed.all(`${line}, nol-teamrun-work-line .work-open`).length).toBe(1);
      expect(`${feed.view.element().textContent}`.toLowerCase()).toContain(Resources.formatWorkedFor("1s").toLowerCase());
    });

  it("shows no word for a missing text when an ended background command's reply stands on a line under the quiet reply before it, also after a reload", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Is the guide merged?", 0).replyWith([...QuietReplyCase.step(0), QuietReplyCase.thought(2)], 1)
      .taskWake(".", 2, "m1", [...QuietReplyCase.step(1), QuietReplyCase.thought(3)]);

    await feed.openAsync();
    const missing = [...feed.missingTexts()];
    await feed.clickAsync(".activity-toggle, nol-teamrun-work-line .work-open");
    missing.push(...feed.missingTexts());
    await feed.reopenAsync();

    expect([...missing, ...feed.missingTexts()]).toEqual([]);
    expect(feed.shownTexts("nol-teamrun-history-message .nol-message-author")).toEqual(["Lead"]);
    expect(feed.all(".wake-line, nol-teamrun-work-line .work-open").length).toBe(1);
    expect(`${feed.view.element().textContent}`.toLowerCase()).toContain(Resources.formatWorkedFor("1s").toLowerCase());
  });

  it.each(StoredNoteCase.onOwnLines())("shows no word for a missing text beside the line of a stored note from $name", async ({ addTo, line }) => {
    addTo(feed.own("Is the guide merged?", 0)).own("Thanks.", 9);

    await feed.openAsync();

    expect(feed.missingTexts()).toEqual([]);
    expect(feed.all(line).length).toBe(1);
  });
});
