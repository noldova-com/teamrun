/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatSearchHit, DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping a reader's place among messages from other chats", () => {
  const long = "A long message. ".repeat(800);
  const text = ".sent-text .nol-markdown-view";
  const line = "nol-teamrun-reply-line";
  const time = ".reply-time";
  const toggle = "nol-teamrun-reply-line .sent-toggle";
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it.each([["", long], [" whose only bold word is above the view", `**Note.** ${long}`]])("keeps the words of an open message%s where they were when the next message joins it in a group", async (_, words) => {
    feed = new OtherChatsFeed().own("Before. ".repeat(400), 0).reply("Yes.", 0).from("Bob", words, 1);
    await feed.openAsync();
    await feed.clickAsync(toggle);
    await Wait.until(() => expect(feed.all(text)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.readAsync(text, 0, 300);
    const before = feed.placeOf(text);
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();

    expect(before).toBeLessThan(-200);
    expect(feed.all(".group-line")).toHaveLength(1);
    expect(Math.abs(feed.placeOf(text) - before)).toBeLessThan(1);
  });

  it.each([["before", 0], ["after", 1]])("keeps the words of the open message %s a running reply where they were when it finishes empty and joins the two", async (_, index) => {
    feed = new OtherChatsFeed().own("Before. ".repeat(400), 0).reply("Yes.", 0).from("Bob", long, 1)
      .replyWith([], 1, MessageStatus.Running).from("Alice", long, 2);
    await feed.openAsync();
    await feed.clickAsync(toggle, index);
    await Wait.until(() => expect(feed.all(text)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.readAsync(text, 0, 300);
    const before = feed.placeOf(text);
    await feed.finishAsync("m3", "");

    expect(before).toBeLessThan(-200);
    expect([feed.all(".group-line").length, feed.all(".empty-reply").length]).toEqual([1, 1]);
    expect(Math.abs(feed.placeOf(text) - before)).toBeLessThan(1);
  });

  it("keeps the words of an open message where they were when an earlier page joins its messages to a group", async () => {
    feed = new OtherChatsFeed().holdEarlier();
    for (let index = 0; index < 49; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).from("Alice", long, 2);
    for (let index = 0; index < 49; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(50, "a long message");
    await Wait.until(() => expect(feed.all(text)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.readAsync(text, 0, 300);
    const before = feed.placeOf(text);
    const alone = feed.all(".group-line").length;
    await feed.readEarlierAsync();
    await Wait.until(() => expect(feed.all(".group-line")).toHaveLength(1));

    expect(before).toBeLessThan(-200);
    expect(alone).toBe(0);
    expect(Math.abs(feed.placeOf(text) - before)).toBeLessThan(1);
  });

  it("keeps the words of a long answer where they were when an earlier page takes away its name line, also while a search hit's flash still runs", async () => {
    feed = new OtherChatsFeed().holdEarlier();
    for (let index = 0; index < 48; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First?", 1).reply("Yes.", 1).from("Alice", "Second?", 2).reply(long, 2);
    for (let index = 0; index < 48; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(51, "a long message");
    await Wait.until(() => expect(feed.all("[data-message-id=m51] .nol-message-author")).toHaveLength(1), MarkdownWait.coldImport);
    await Wait.until(() => expect(feed.view.flashing()).toHaveLength(1));
    await feed.scrollToAsync("m51", 300);
    const before = feed.textTopOf("m51");
    const flashed = feed.view.flashing().length;
    await feed.readEarlierAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m51] .nol-message-author")).toHaveLength(0));

    expect(before).toBeLessThan(-200);
    expect(flashed).toBe(1);
    expect(Math.abs(feed.textTopOf("m51") - before)).toBeLessThan(1);
  });

  it("keeps the words of a long message where they were when an earlier page takes the listed text out of the reply above it", async () => {
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).holdEarlier();
    for (let index = 0; index < 49; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "Is it done?", 1).thought(".", 2, [step]).own(long, 3);
    for (let index = 0; index < 48; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(51, "a long message");
    await feed.scrollToAsync("m51", 200);
    await Wait.until(() => expect(feed.all("[data-message-id=m50] .nol-markdown-view")).toHaveLength(1), MarkdownWait.coldImport);
    await Wait.until(() => expect(feed.all("[data-message-id=m51] .nol-markdown-view")).toHaveLength(1));
    const before = feed.topOf("m51");
    await feed.readEarlierAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m50] .nol-markdown-view")).toHaveLength(0));

    expect(before).toBeLessThan(-100);
    expect(Math.abs(feed.topOf("m51") - before)).toBeLessThan(1);
  });

  it("keeps the first drawn message where it was when a setting changes while the page above it still loads", async () => {
    feed = new OtherChatsFeed().holdEarlier();
    for (let index = 0; index < 50; index++)
      feed.own("Before.", 0);
    feed.own("First.", 1).from("Bob", "Second.", 2).from("Alice", "Third.", 2);
    for (let index = 0; index < 47; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(50, "first");
    await feed.scrollToAsync("m50", -100);
    const before = feed.topOf("m50");
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, false);

    expect(before).toBeGreaterThan(50);
    expect(feed.all(".group-line")).toHaveLength(0);
    expect(Math.abs(feed.topOf("m50") - before)).toBeLessThan(1);
  });

  it("keeps the next line a reader sees where it was when a setting takes away the line at the top", async () => {
    feed = new OtherChatsFeed().own("Before. ".repeat(400), 0).reply("Yes.", 0).woken(["Bob", "Alice"], 1).from("Carol", "Third?", 2).reply(long, 2);
    await feed.openAsync();
    await feed.scrollToAsync("m4", -200);
    await feed.readAsync(".group-line", 0, 2);
    const grouped = feed.placeOf(time);
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, false);
    const ungrouped = feed.placeOf(time, 2);
    await feed.readAsync(".reply-line", 0, 2);
    const listed = feed.placeOf(time, 2);
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, true);

    expect(Math.abs(ungrouped - grouped)).toBeLessThan(1);
    expect(Math.abs(feed.placeOf(time) - listed)).toBeLessThan(1);
  });

  it("shows the answer under a message whose text a setting folds while it fills the view", async () => {
    feed = new OtherChatsFeed().set(Resources.otherChatMessagesSetting, "Open").own("Before. ".repeat(400), 0).reply("Yes.", 0)
      .from("Bob", long, 1).reply(long, 1);
    await feed.openAsync();
    await feed.showAsync(2, "a long message");
    await feed.readAsync(text, 0, 300);
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");

    expect(feed.all(text)).toHaveLength(0);
    expect(feed.topOf("m3")).toBeLessThan(600);
  });

  it("brings a search hit in a page still loading to the top, and keeps it there when a message joins a group", async () => {
    feed = new OtherChatsFeed().holdEarlier();
    for (let index = 0; index < 48; index++)
      feed.own(`Before ${index}.`, 0);
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 1);
    for (let index = 0; index < 50; index++)
      feed.own("After.", 4);
    feed.from("Bob", "Third.", 5);
    await feed.openAsync();
    const showing = feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m20", "Before 20.", feed.messageAt(20).createdAt, 20), "before 20");
    await feed.readEarlierAsync();
    await showing;
    await Wait.until(() => expect(Math.abs(feed.topOf("m20"))).toBeLessThan(1));
    feed.from("Alice", "Fourth.", 6);
    await feed.receiveAsync();

    expect(Math.abs(feed.topOf("m20"))).toBeLessThan(1);
  });

  it.each([["opened by a click", "Folded"], ["open by the setting", "Open"]])("keeps a message %s in view when an empty reply joins it to a group closed by hand, whose messages stay folded", async (_, setting) => {
    feed = new OtherChatsFeed().set(Resources.otherChatMessagesSetting, setting).from("Bob", "First.", 1).from("Alice", "Second.", 1);
    await feed.openAsync();
    const clicks = setting === "Open" ? 1 : 2;
    for (let click = 0; click < clicks; click++)
      await feed.clickAsync(".group-line");
    feed.replyWith([], 1, MessageStatus.Running);
    await feed.receiveAsync();
    feed.from("Carol", "Third.", 2);
    await feed.receiveAsync();
    if (setting === "Folded")
      await feed.clickAsync(toggle, 1);
    await Wait.until(() => expect(feed.all(text)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.finishAsync("m2", "");

    expect(feed.outline()).toEqual(["3 messages from Bob, Alice, Carol · 12:01 PM–12:02 PM", "From Bob | 12:01 PM", "From Alice | 12:01 PM | check",
      "From Carol | 12:02 PM | Third."]);
    await feed.clickAsync(toggle);
    await Wait.until(() => expect(feed.outline().slice(1, 3)).toEqual(["From Bob | 12:01 PM | First.", "From Alice | 12:01 PM | check"]));
  });

  it("keeps the answered message of a group closed by hand in view when its reply finishes empty, and folds it when the group closes", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second.", 1);
    await feed.openAsync();
    await feed.clickAsync(".group-line");
    await feed.clickAsync(".group-line");
    feed.from("Carol", "Third.", 2);
    await feed.receiveAsync();
    feed.replyWith([], 2, MessageStatus.Running);
    await feed.receiveAsync();
    const running = feed.outline().slice(0, 2);
    await feed.clickAsync(toggle);
    await Wait.until(() => expect(feed.all(text)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.finishAsync("m3", "");
    const finished = feed.outline();
    await feed.clickAsync(".empty-reply");
    await feed.clickAsync(".group-line");

    expect(running).toEqual(["2 messages from Bob, Alice · 12:01 PM", "From Carol | 12:02 PM"]);
    expect(finished).toEqual(["3 messages from Bob, Alice, Carol · 12:01 PM–12:02 PM", "From Bob | 12:01 PM", "From Alice | 12:01 PM",
      "From Carol | 12:02 PM | Third. | check"]);
    expect(feed.outline()).toEqual(["3 messages from Bob, Alice, Carol · 12:01 PM–12:02 PM"]);
  });

  it("keeps a message in view when its reply finishes empty, after it was folded in its group and opened again from the closed one", async () => {
    feed = new OtherChatsFeed().set(Resources.otherChatMessagesSetting, "Open").from("Bob", "First.", 1).from("Alice", "Second.", 1)
      .replyWith([], 1, MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(text)).toHaveLength(2), MarkdownWait.coldImport);
    await feed.clickAsync(toggle, 1);
    await feed.clickAsync(".group-line");
    const closed = feed.outline().slice(0, 2);
    await feed.clickAsync(toggle);
    await Wait.until(() => expect(feed.all(text)).toHaveLength(1));
    await feed.finishAsync("m2", "");

    expect(closed).toEqual(["1 message from Bob · 12:01 PM", "From Alice | 12:01 PM"]);
    expect(feed.outline()).toEqual(["2 messages from Bob, Alice · 12:01 PM", "From Bob | 12:01 PM", "From Alice | 12:01 PM | Second. | check"]);
  });

  it("keeps the times and checks outside a group where they are when it opens to longer names", async () => {
    feed = new OtherChatsFeed().from("Bartholomew of the second platform team", "First.", 1).from("Alice", "Second?", 1).reply("Yes.", 1)
      .from("Bob", "Third.", 2).reply("", 2);
    await feed.openAsync();
    const before = [feed.lastLeftOf(".reply-time"), feed.lastLeftOf(".empty-reply")];
    await feed.clickAsync(".group-line");

    expect(feed.all(line)).toHaveLength(3);
    expect([feed.lastLeftOf(".reply-time"), feed.lastLeftOf(".empty-reply")]).toEqual(before);
  });
});
