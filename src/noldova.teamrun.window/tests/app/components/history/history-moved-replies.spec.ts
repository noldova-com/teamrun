/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with a reply that went on with another account", () => {
  const text = "Monday is full, Lead goes on with Tuesday";
  const session = "A new session started there, with a handover of the chat.";
  const times = new TimeFormatService();
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  const step = (sequence: number, minute: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `b${minute}` }, OtherChatsFeed.at(minute));
  const said = (sequence: number, words: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, words, null, OtherChatsFeed.at(minute));
  const note = (minute: number, payload: JsonObject = {}): MessageDetail =>
    new MessageDetail(0, DetailKind.Note, text, { source: "sustain", session, ...payload }, OtherChatsFeed.at(minute));
  const movedAsync = async (lastOnly: boolean, before: readonly MessageDetail[], after: MessageStatus = MessageStatus.Completed): Promise<void> => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, lastOnly).own("Check the release.", 0).replyWith(before, 1, MessageStatus.Moved)
      .replyWith([note(47, { full: "Monday", resetsAt: OtherChatsFeed.at(120) }), step(1, 48), said(2, "The release is ready.", 49)], 47, after);
    await feed.openAsync();
    await feed.view.settleAsync();
  };

  it.each([true, false])("shows one reply with one time and one quiet line where it moved, however long it had worked, with only the last text shown: %s", async lastOnly => {
    await movedAsync(lastOnly, [step(0, 1), said(1, "I look at the notes first.", 2)]);

    expect(feed.all(".nol-message-author").map(t => t.textContent?.trim())).toEqual(["Lead"]);
    expect(feed.all(".sustain-note-text").map(t => t.textContent?.trim())).toEqual([`${times.time(OtherChatsFeed.at(47))} \u00b7 ${text} ${Resources.sustainShowMove}`]);
    expect(feed.all(".header-chip, .reply-error").map(t => t.textContent)).toEqual([]);
  });

  it.each([true, false])("keeps the line under the name while the next account works, when the first had written nothing, with only the last text shown: %s", async lastOnly => {
    await movedAsync(lastOnly, [], MessageStatus.Running);

    const name = Required.of(feed.all(".nol-message-author")[0]).getBoundingClientRect();
    const line = Required.of(feed.all(".sustain-note")[0]).getBoundingClientRect();
    expect(feed.all(".nol-message-author")).toHaveLength(1);
    expect(line.top).toBeGreaterThanOrEqual(name.bottom);
    expect(line.top - name.bottom).toBeLessThan(AppearanceFixture.measureLook("space-4") * 2);
  });

  it("leaves the limit's message out while the reply goes on by itself, and shows it when no account could take over", async () => {
    const limit = new MessageDetail(0, DetailKind.Error, "You've hit your usage limit.", null, OtherChatsFeed.at(1));
    await movedAsync(false, [limit]);
    const alone = [feed.shownTexts(".nol-message-author").length, feed.view.element().textContent?.includes(limit.text)];
    feed.release();
    TestBed.resetTestingModule();
    await movedAsync(false, [step(0, 1), new MessageDetail(1, DetailKind.Error, limit.text, null, OtherChatsFeed.at(2))]);
    const after = [feed.shownTexts(".nol-message-author").length, feed.view.element().textContent?.includes(limit.text)];
    feed.release();
    TestBed.resetTestingModule();
    feed = new OtherChatsFeed().own("Check the release.", 0).replyWith([limit], 1, MessageStatus.Failed);
    await feed.openAsync();
    await feed.view.settleAsync();

    expect([alone, after, feed.view.element().textContent?.includes(limit.text)]).toEqual([[1, false], [1, false], true]);
  });

  it.each([["keeps back the last error of a running reply", false, MessageStatus.Running, false], ["shows an error that a running reply worked on after", true, MessageStatus.Running, true],
    ["shows an error that a reply worked on after before it moved", true, MessageStatus.Moved, true],
    ["shows the last error of a failed reply", false, MessageStatus.Failed, true]])("%s", async (_name, worksOn, status, isShown) => {
    const error = new MessageDetail(0, DetailKind.Error, "You've hit your usage limit.", null, OtherChatsFeed.at(1));
    feed = new OtherChatsFeed().own("Check the release.", 0).replyWith(worksOn ? [error, step(1, 2)] : [error], 1, status);
    await feed.openAsync();
    await feed.view.settleAsync();

    expect(feed.view.element().textContent?.includes(error.text)).toBe(isShown);
  });

  it("leaves out only the errors that ended a moved reply, not one it worked on after", async () => {
    const lost = new MessageDetail(0, DetailKind.Error, "The connection was lost.", null, OtherChatsFeed.at(1));
    const ends = ["You've hit your usage limit.", "The turn failed."].map((t, index) => new MessageDetail(index + 2, DetailKind.Error, t, null, OtherChatsFeed.at(3)));
    await movedAsync(false, [lost, step(1, 2), ...ends]);

    expect([lost, ...ends].map(t => feed.view.element().textContent?.includes(t.text))).toEqual([true, false, false]);
  });

  it("opens the line to when the full account resets and how the session went on, one under the other", async () => {
    await movedAsync(false, [step(0, 1)]);
    await feed.clickAsync(".sustain-handover-toggle");

    const lines = feed.all(".sustain-about");
    expect(lines.map(t => t.textContent)).toEqual([Resources.formatSustainReset("Monday", `at ${times.time(OtherChatsFeed.at(120))}`), session]);
    const [reset, how] = lines.map(t => t.getBoundingClientRect());
    AppearanceFixture.expectPixels(Required.of(how).left, Required.of(reset).left);
    AppearanceFixture.expectPixels(Required.of(how).top - Required.of(reset).bottom, AppearanceFixture.measureLook("space-1"));
    expect(feed.all(".sustain-handover").map(t => t.getAttribute("aria-label"))).toEqual([Resources.sustainMoveLabel]);
    expect(feed.all(".sustain-handover-heading")).toEqual([]);

    await feed.clickAsync(".sustain-handover-toggle");
    expect(feed.all(".sustain-about")).toEqual([]);
  });

  it("starts a new name for a reply that fails after the move, so its error stands out", async () => {
    await movedAsync(false, [step(0, 1)], MessageStatus.Failed);

    expect(feed.all(".nol-message-author")).toHaveLength(2);
  });
});
