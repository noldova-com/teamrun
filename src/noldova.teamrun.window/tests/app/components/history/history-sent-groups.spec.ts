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
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with messages sent to other chats", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("joins replies that only send messages to the line, which counts, names and times what it hides, and lists every message and send once open", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).replyWith([...SendSteps.sent(0, "Dan"), ...SendSteps.sent(2, "Eve")], 1)
      .from("Alice", "Second.", 2).replyWith(SendSteps.sent(0, "Dan"), 2).from("Carol", "Third?", 3).reply("Yes.", 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()).toEqual(["Lead | 12:03 PM | Yes."]), MarkdownWait.coldImport);
    const folded = feed.lines();
    await feed.clickAsync(".work-open");
    const opened = [feed.messageIds(), feed.lines().slice(1).map(t => t.split(" | ")[1]).sort()];
    await feed.clickAsync(".work-open");

    expect([folded.length, Required.of(folded[0]).startsWith("3 messages from Bob, Alice, Carol · 3 sent · ")]).toEqual([1, true]);
    expect(opened).toEqual([["m5"], ["From Alice · Second.", "From Bob · First.", "From Carol · Third?", "To Dan · Please check it, Dan.",
      "To Dan · Please check it, Dan.", "To Eve · Please check it, Eve."]]);
    expect(feed.lines()).toEqual(folded);
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, false);
    expect([feed.lines().map(t => t.split(" · ").slice(0, 2).join(" · ")), feed.messageIds()])
      .toEqual([["1 message from Bob · 2 sent", "1 message from Alice · 1 sent", "1 message from Carol · 12:03 PM"], ["m5"]]);
  });

  it("hides an answer that went back to another chat and counts it as sent, and hides a reply that only sent a message under a single message", async () => {
    const back = new MessageDetail(0, DetailKind.Text, "It's done.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp);
    feed = new OtherChatsFeed().from("Bob", "One?", 0).replyWith(SendSteps.sent(0, "Dan"), 0).own("Go on.", 1)
      .from("Bob", "First.", 2).from("Alice", "Second?", 2).replyWith([back], 2);
    await feed.openAsync();

    expect([feed.messageIds(), feed.lines().map(t => t.split(" · ").slice(0, 2).join(" · "))])
      .toEqual([["m2"], ["1 message from Bob · 1 sent", "2 messages from Bob, Alice · 1 sent"]]);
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

    expect([feed.lines().map(t => t.split(" · ")[0]), feed.messageIds()]).toEqual([["2 messages from Bob, Alice"], ["m2"]]);
  });

  it("shows only the reply a finished task started once it has something to say, under its own name, also with a TeamRun note before it", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2).claudeWake("The tests pass.", 3);
    await feed.openAsync();

    const group = "2 messages from Bob, Alice · 1 sent";
    await Wait.until(() => expect([feed.lines().map(t => t.split(" · ").slice(0, 2).join(" · ")), feed.outline()])
      .toEqual([[group], ["Lead | 12:03 PM | The tests pass."]]), MarkdownWait.coldImport);
    feed.release();
    TestBed.resetTestingModule();
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2)
      .noted("laterVersion", "The lake detour is marked.", 2).claudeWake("The tests pass.", 3);
    await feed.openAsync();
    expect([feed.lines().map(t => t.split(" · ").slice(0, 2).join(" · "))[0], feed.messageIds()]).toEqual([group, ["m4"]]);
  });

  it("keeps a running reply's sent message listed in its open line once it ends, and when the line closes and opens again", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const listed = ["To Dan · Please check it, Dan.", "From Bob · First.", "From Alice · Second?"];
    const running = feed.lines().slice(1).map(t => t.split(" | ")[1]);
    await feed.putAsync(2, "m1", SendSteps.sent(0, "Dan"), MessageStatus.Completed, 2);
    const ended = [feed.all(".work-open")[0]?.getAttribute("aria-expanded"), feed.messageIds(), feed.lines().slice(1).map(t => t.split(" | ")[1])];
    await feed.clickAsync(".work-open");
    const closed = feed.lines().length;
    await feed.clickAsync(".work-open");

    expect([running, ended, closed]).toEqual([listed, ["true", [], listed], 1]);
    expect(feed.lines().slice(1).map(t => t.split(" | ")[1])).toEqual(listed);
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

  it("opens the line at a hidden reply that a search finds, and marks its send", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).replyWith(SendSteps.sent(0, "Dan"), 1).from("Alice", "Second.", 2);
    await feed.openAsync();
    const hidden = [feed.messageIds(), feed.lines().length];
    await feed.showAsync(1, "Dan");

    await Wait.until(() => expect(feed.all(".work-entry-flashed .work-text").map(t => t.textContent.trim())).toEqual(["To Dan · Please check it, Dan."]));
    expect([hidden, feed.all(".work-open")[0]?.getAttribute("aria-expanded")]).toEqual([[[], 1], "true"]);
  });

});
