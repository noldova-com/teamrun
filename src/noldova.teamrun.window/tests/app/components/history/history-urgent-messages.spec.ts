/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, EventName, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SearchHitCase } from "../../../fixtures/search-hit-case.fixture";
import { SteeredMessage } from "../../../fixtures/steered-message.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a teammate's urgent messages in a reply", () => {
  const line = "nol-teamrun-history-message nol-teamrun-reply-line";
  const words = "Stop the build.";
  let feed: OtherChatsFeed;
  const text = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
  const texts = [text(0, "I start.", 1), text(1, "I go on.", 5), text(2, "I'm done.", 7)];
  const lines = (): readonly string[] => feed.all(line).map(t => Required.of(t.querySelector(".reply-line")).textContent.replaceAll(/\s+/gu, " ").trim());
  const timed = (label: string, minute: number): string =>
    `${label}· Urgent· ${new Date(OtherChatsFeed.at(minute)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${Resources.collapsedIcon}`;
  const shown = (): readonly string[] => feed.all(".nol-markdown-view").filter(t => t.checkVisibility()).map(t => t.textContent.trim());
  const textOf = (body: string): HTMLElement => Required.of(feed.all(".nol-markdown-view").find(t => t.checkVisibility() && t.textContent.trim() === body));
  const nameRow = (): string | undefined => feed.all(".name-work .name-text")[0]?.textContent.trim();
  const openAsync = async (last: string = "I'm done."): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toContain(last), MarkdownWait.coldImport);
  };

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  it.each([MessageStatus.Running, MessageStatus.Completed])("stands as one small line where a %s reply read it, under the reply's own name, and opens its text", async status => {
    feed.own("Go.", 0).put(1, "m0", texts, status, 1, "Lead", 8).urgent("Bob", words, 4, "m1");
    await openAsync();

    expect(lines()).toEqual([timed("1 message from Bob", 4)]);
    expect([SteeredMessage.isAbove(textOf("I start."), feed.all(line)[0]), SteeredMessage.isAbove(feed.all(line)[0], textOf("I go on."))]).toEqual([true, true]);
    expect(feed.all(".nol-message-author").map(t => t.textContent.trim()).filter(t => t !== "You")).toEqual(["Lead"]);
    expect(feed.all(".steered-message, .urgent-chip")).toEqual([]);

    await feed.clickAsync(`${line} .sent-toggle`);
    await Wait.until(() => expect(shown()).toEqual(["Go.", "I start.", words, "I go on.", "I'm done."]));
  });

  it("starts at the text column's edge and spans the column's full width", async () => {
    feed.own("Go.", 0).put(1, "m0", texts, MessageStatus.Completed, 1, "Lead", 8).urgent("Bob", words, 4, "m1");
    await openAsync();
    const [row, before] = [Required.of(feed.all(line)[0]), textOf("I start.")].map(t => t.getBoundingClientRect());

    expect(Math.abs(Required.of(row).left - Required.of(before).left)).toBeLessThan(0.5);
    expect(Math.abs(Required.of(row).right - Required.of(before).right)).toBeLessThan(0.5);
  });

  it("stands before the first text when the reply read it before it wrote", async () => {
    feed.own("Go.", 0).put(1, "m0", [text(0, "I start.", 3), text(1, "I'm done.", 5)], MessageStatus.Completed, 1, "Lead", 8).urgent("Bob", words, 2, "m1");
    await openAsync();

    expect(lines()).toEqual([timed("1 message from Bob", 2)]);
    expect(SteeredMessage.isAbove(feed.all(line)[0], textOf("I start."))).toBe(true);
    expect(SteeredMessage.isAbove(feed.all(".nol-message-author").find(t => t.textContent.trim() === "Lead"), feed.all(line)[0])).toBe(true);
  });

  it("keeps several in a row in the order they were read, each with its own line, also after the chat opens again", async () => {
    feed.own("Go.", 0).put(1, "m0", texts, MessageStatus.Completed, 1, "Lead", 8).urgent("Bob", words, 3, "m1").urgent("Ada", "Start it again.", 4, "m1");
    await openAsync();
    const expected = [timed("1 message from Bob", 3), timed("1 message from Ada", 4)];
    expect(lines()).toEqual(expected);

    await feed.reopenAsync();
    await Wait.until(() => expect(lines()).toEqual(expected));
  });

  it("moves nothing above it when it comes in while the reply works", async () => {
    feed.own("Go.", 0).put(1, "m0", texts.slice(0, 1), MessageStatus.Running, 1);
    await openAsync("I start.");
    const tops = (): readonly number[] => ["Go.", "I start."].map(t => textOf(t).getBoundingClientRect().top);
    const before = tops();

    feed.urgent("Bob", words, 4, "m1");
    feed.context.emit(EventName.MessageCreated, feed.messageAt(2).toJson());
    await feed.view.settleAsync();
    await Wait.until(() => expect(lines()).toEqual([timed("1 message from Bob", 4)]));
    expect(tops()).toEqual(before);

    await feed.putAsync(1, "m0", texts, MessageStatus.Completed, 1, 8);
    await Wait.until(() => expect(shown()).toContain("I'm done."));
    expect(tops()).toEqual(before);
  });

  it("shows the text at once when messages from other chats are set to open", async () => {
    feed.set(Resources.otherChatMessagesSetting, "Open").own("Go.", 0).put(1, "m0", texts, MessageStatus.Completed, 1, "Lead", 8).urgent("Bob", words, 4, "m1");
    await openAsync();

    await Wait.until(() => expect(shown()).toEqual(["Go.", "I start.", words, "I go on.", "I'm done."]));
    expect(feed.all(`${line} .sent-toggle`).map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
  });

  it.each([MessageStatus.Running, MessageStatus.Completed])("folds behind a %s reply's arrow with last text only, counted in the name row, and opens as a From row where it was read", async status => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Go.", 0).put(1, "m0", texts, status, 1, "Lead", 8).urgent("Bob", words, 3, "m1").urgent("Ada", "Start it again.", 4, "m1");
    await feed.openAsync();
    await Wait.until(() => expect(nameRow()).toContain("2 messages from Bob, Ada"));
    expect(lines()).toEqual([]);

    await feed.clickAsync(".name-work .activity-toggle");
    await Wait.until(() => expect(shown()).toEqual(["Go.", "I start.", "I go on.", "I'm done."]));
    expect(feed.all(`${line} .sent-toggle`).map(t => t.textContent.trim())).toEqual(["From Bob", "From Ada"]);
    expect(feed.all(`${line} .reply-urgent`)).toHaveLength(2);
    expect([SteeredMessage.isAbove(textOf("I start."), feed.all(line)[0]), SteeredMessage.isAbove(feed.all(line)[1], textOf("I go on."))]).toEqual([true, true]);

    await feed.clickAsync(`${line} .sent-toggle`);
    await Wait.until(() => expect(shown()).toEqual(["Go.", "I start.", words, "I go on.", "I'm done."]));
  });

  it("counts each one in the part of the reply that read it, around the person's own message", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Go.", 0).put(1, "m0", texts, MessageStatus.Completed, 1, "Lead", 8)
      .urgent("Bob", words, 2, "m1").steer("Keep it short.", 4, "m1").urgent("Ada", "Start it again.", 6, "m1");
    await feed.openAsync();

    await Wait.until(() => expect(feed.all(".name-work .name-text").map(t => t.textContent.trim())).toEqual([
      expect.stringContaining("1 message from Bob"), expect.stringContaining("1 message from Ada")]));
    expect(shown()).toContain("Keep it short.");
  });

  it.each([new SearchHitCase(2, words), new SearchHitCase(4, "Start it again.")])("opens the part and the line a search result at $index lands on", async ({ index, phrase }) => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Go.", 0).put(1, "m0", texts, MessageStatus.Completed, 1, "Lead", 8)
      .urgent("Bob", words, 2, "m1").steer("Keep it short.", 4, "m1").urgent("Ada", "Start it again.", 6, "m1");
    await openAsync();
    expect(lines()).toEqual([]);

    await feed.showAsync(index, phrase);
    await Wait.until(() => expect(shown()).toContain(phrase));
    expect(feed.all(line)).toHaveLength(1);
  });

  it.each([true, false])("says Urgent in the row of one that waited, with last text only: %s", async isLastTextOnly => {
    feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).set(Resources.timeFormatSetting, "HH:mm")
      .own("Go.", 0).reply("Done.", 1).urgent("Bob", words, 2, null).reply("I stopped it.", 3).change(3, { createdAt: OtherChatsFeed.at(2) });
    await openAsync("I stopped it.");
    expect(feed.all("[data-message-id=m3] .nol-message-time").map(t => t.textContent.trim())).toContain("12:03");
    await feed.clickAsync(isLastTextOnly ? ".name-work .activity-toggle" : ".work-open");
    if (isLastTextOnly)
      await feed.clickAsync(".work-open");

    await Wait.until(() => expect(feed.all(".work-entry .work-text").map(t => t.textContent.trim())).toContain(`From Bob · Urgent · ${words}`));
  });
});
