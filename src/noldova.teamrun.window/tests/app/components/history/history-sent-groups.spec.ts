/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { TestBed } from "@angular/core/testing";
import { DetailKind, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with messages sent to other chats", () => {
  const groupToggle = "nol-teamrun-sent-group-line .sent-toggle";
  const sentToggle = "nol-teamrun-sent-message .sent-toggle";
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("joins replies that only send messages to the group, whose line counts, names and times what it hides, and keeps saying so once it shows all in order", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).replyWith([...SendSteps.sent(0, "Dan"), ...SendSteps.sent(2, "Eve")], 1)
      .from("Alice", "Second.", 2).replyWith(SendSteps.sent(0, "Dan"), 2).from("Carol", "Third?", 3).reply("Yes.", 3);
    await feed.openAsync();
    const folded = ["2 messages from Bob, Alice · 3 sent · 12:01–12:02 PM", "From Carol | 12:03 PM", "Lead | 12:03 PM | Yes."];
    await Wait.until(() => expect(feed.outline()).toEqual(folded), MarkdownWait.coldImport);
    await feed.clickAsync(".group-line");
    const opened = [feed.outline()[0], feed.messageIds(), feed.all(groupToggle).map(t => t.textContent.trim()),
      feed.all(sentToggle).map(t => t.textContent.trim())];
    const tight = feed.tightness();
    await feed.clickAsync(".group-line");

    expect(opened).toEqual(["2 messages from Bob, Alice · 3 sent · 12:01–12:02 PM", ["m1", "m3", "m5"], ["2 messages to Dan, Eve"], ["To Dan"]]);
    expect(tight).toEqual([false, false, false]);
    expect(feed.outline()).toEqual(folded);
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, false);
    expect([feed.all(".group-line").length, feed.messageIds()]).toEqual([0, ["m1", "m3", "m5"]]);
  });

  it("hides an answer that went back to another chat and counts it as sent, and hides a reply that only sent a message under a single message", async () => {
    const back = new MessageDetail(0, DetailKind.Text, "It's done.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp);
    feed = new OtherChatsFeed().from("Bob", "One?", 0).replyWith(SendSteps.sent(0, "Dan"), 0).own("Go on.", 1)
      .from("Bob", "First.", 2).from("Alice", "Second?", 2).replyWith([back], 2);
    await feed.openAsync();

    expect([feed.messageIds(), feed.all(".group-line").map(t => t.querySelector(".sent-toggle")?.textContent)])
      .toEqual([["m2"], ["2 messages from Bob, Alice · 1 sent"]]);
  });

  it.each([
    { name: "says something", details: [...SendSteps.sent(0, "Dan"), SampleData.detail(2, DetailKind.Text, "Dan knows.")], status: MessageStatus.Completed },
    { name: "waits for the person", details: SendSteps.sent(0, "Dan"), status: MessageStatus.AwaitingApproval },
    { name: "failed", details: SendSteps.sent(0, "Dan"), status: MessageStatus.Failed },
    { name: "shows an error", details: [...SendSteps.sent(0, "Dan"), SampleData.detail(2, DetailKind.Error, "The limit is reached.")],
      status: MessageStatus.Completed }
  ])("never hides a reply that $name", async ({ details, status }) => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(details, 2, status);
    await feed.openAsync();

    expect([feed.all(".group-line").map(t => t.querySelector(".sent-toggle")?.textContent), feed.messageIds()]).toEqual([["1 message from Bob"], ["m2"]]);
    expect(feed.outline()[1]).toBe("From Alice | 12:02 PM");
  });

  it("shows only the reply a finished task started once it has something to say, under its own name, also with a TeamRun note before it", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2).claudeWake("The tests pass.", 3);
    await feed.openAsync();

    const group = "2 messages from Bob, Alice · 1 sent · 12:01–12:02 PM";
    await Wait.until(() => expect(feed.outline()).toEqual([group, "Lead | 12:03 PM | The tests pass."]), MarkdownWait.coldImport);
    feed.release();
    TestBed.resetTestingModule();
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2)
      .noted("laterVersion", "The lake detour is marked.", 2).claudeWake("The tests pass.", 3);
    await feed.openAsync();
    expect([feed.outline()[0], feed.messageIds()]).toEqual([group, ["m4"]]);
  });

  it("keeps a message a running reply sent open once it ends, and when its group closes and opens again", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync(".group-line");
    await feed.clickAsync(sentToggle);
    await Wait.until(() => expect(feed.all("nol-teamrun-sent-message .sent-text")).toHaveLength(1), MarkdownWait.coldImport);
    await feed.putAsync(2, "m1", SendSteps.sent(0, "Dan"), MessageStatus.Completed, 2);
    const ended = [feed.all(".group-line")[0]?.getAttribute("aria-expanded"), feed.messageIds(), feed.all("nol-teamrun-sent-message .sent-text").length];
    await feed.clickAsync(".group-line");
    const closed = feed.messageIds();
    await feed.clickAsync(".group-line");

    expect([ended, closed]).toEqual([["true", ["m2"], 1], []]);
    await Wait.until(() => expect(feed.all("nol-teamrun-sent-message .sent-text")).toHaveLength(1));
  });

  it("moves nothing above the reader when a reply ends and joins the group", async () => {
    feed = new OtherChatsFeed();
    for (let minute = 0; minute < 10; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    feed.from("Bob", "First.", 11).from("Alice", "Second?", 12).replyWith(SendSteps.sent(0, "Dan"), 12, MessageStatus.Running);
    feed.own("And this?", 13).reply("Another long answer. ".repeat(120), 13).own("And that?", 14).reply("The last long answer. ".repeat(120), 14);
    await feed.openAsync();
    await feed.scrollToAsync("m24", 20);
    const before = feed.topOf("m24");
    await feed.putAsync(22, "m21", SendSteps.sent(0, "Dan"), MessageStatus.Completed, 12);

    expect(Math.abs(feed.topOf("m24") - before)).toBeLessThan(1);
    await feed.scrollToAsync("m19");
    await Wait.until(() => expect(feed.messageIds()).not.toContain("m22"));
  });

  it("opens the group at a hidden reply that a search finds", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).replyWith(SendSteps.sent(0, "Dan"), 1).from("Alice", "Second.", 2);
    await feed.openAsync();
    const hidden = feed.messageIds();
    await feed.showAsync(1, "Dan");

    await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
    expect(hidden).toEqual([]);
  });
});
