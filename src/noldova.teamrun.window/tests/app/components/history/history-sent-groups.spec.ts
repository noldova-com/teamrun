/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { TestBed } from "@angular/core/testing";
import {
  BackgroundTask, BackgroundTaskStatus, DetailKind, EventName, MessageDetail, MessageSender, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { RegroupedMessageCase } from "../../../fixtures/regrouped-message-case.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with messages sent to other chats", () => {
  const groupToggle = "nol-teamrun-sent-group-line .sent-toggle";
  const sentToggle = "nol-teamrun-sent-message .sent-toggle";
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("folds the messages a reply sends in a row into one line, which opens to each, and keeps what was opened by hand", async () => {
    feed = new OtherChatsFeed().own("Tell them.", 0)
      .replyWith([...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Alice"), ...SendSteps.sent(4, "Bob"),
        SampleData.detail(6, DetailKind.Text, "Both know.")], 0);
    await feed.openAsync();
    const folded = [feed.all(groupToggle).map(t => t.textContent.trim()), feed.all(sentToggle).length];
    await feed.clickAsync(groupToggle);
    const opened = feed.all(sentToggle).map(t => t.textContent.trim());
    await feed.clickAsync(sentToggle, 1);
    await Wait.until(() => expect(feed.all(".sent-text").map(t => t.textContent.trim())).toEqual(["Please check it, Alice."]), MarkdownWait.coldImport);
    await feed.clickAsync("nol-teamrun-sent-group-line .sent-chevron");
    const closed = [feed.all(groupToggle)[0]?.getAttribute("aria-expanded"), feed.all(sentToggle).length];
    await feed.clickAsync(groupToggle);

    await Wait.until(() => expect(feed.all(".sent-text").map(t => t.textContent.trim())).toEqual(["Please check it, Alice."]));
    expect([folded, opened, closed]).toEqual([[["3 messages to Bob, Alice"], 0], ["To Bob", "To Alice", "To Bob"], ["false", 0]]);
    await feed.changeAsync(Resources.groupSentMessagesSetting, false);
    expect([feed.all(groupToggle).length, feed.all(sentToggle).length]).toEqual([0, 3]);
  });

  it.each([
    new RegroupedMessageCase("shows a message opened on its own after its group was folded", [sentToggle], "true", 1),
    new RegroupedMessageCase("stays folded when that message was closed again", [sentToggle, sentToggle], "false", 0)
  ])("$name, once the messages group again", async ({ clicks, expanded, texts }) => {
    feed = new OtherChatsFeed().own("Tell them.", 0).replyWith([...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Alice")], 0);
    await feed.openAsync();
    await feed.clickAsync(groupToggle);
    await feed.clickAsync(groupToggle);
    await feed.changeAsync(Resources.groupSentMessagesSetting, false);
    for (const click of clicks)
      await feed.clickAsync(click, 1);
    await Wait.until(() => expect(feed.all(".sent-text")).toHaveLength(texts), MarkdownWait.coldImport);
    await feed.changeAsync(Resources.groupSentMessagesSetting, true);

    await Wait.until(() => expect([feed.all(groupToggle)[0]?.getAttribute("aria-expanded"), feed.all(".sent-text").length]).toEqual([expanded, texts]));
  });

  it("stays folded when the group was folded after a message in it was opened on its own", async () => {
    feed = new OtherChatsFeed().set(Resources.groupSentMessagesSetting, false).own("Tell them.", 0)
      .replyWith([...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Alice")], 0);
    await feed.openAsync();
    await feed.clickAsync(sentToggle, 1);
    await feed.changeAsync(Resources.groupSentMessagesSetting, true);
    const joined = feed.all(groupToggle)[0]?.getAttribute("aria-expanded");
    await feed.clickAsync(groupToggle);
    await feed.changeAsync(Resources.groupSentMessagesSetting, false);
    const alone = feed.all(sentToggle).map(t => t.getAttribute("aria-expanded"));
    await feed.changeAsync(Resources.groupSentMessagesSetting, true);

    expect([joined, alone, feed.all(groupToggle)[0]?.getAttribute("aria-expanded")]).toEqual(["true", ["false", "true"], "false"]);
  });

  it("reads each message's choice once for a whole group, so a group twice as long takes no more than twice the reads", async () => {
    feed = new OtherChatsFeed();
    for (const [minute, count] of [10, 20].entries())
      feed.own("Tell them.", minute).replyWith(Array.from({ length: count }, (_, index) => SendSteps.sent(2 * index, "Bob")).flat(), minute);
    await feed.openAsync();
    const reads: number[] = [];
    for (const [index, id] of ["m1", "m3"].entries()) {
      await feed.clickAsync(groupToggle, index);
      const state = Required.of(ChatStoreService.of(feed.context).messageControlsOf("c1", id));
      const choices = new Map([...state.sentGroupChoices()].map(([sequence]): [number, boolean] => [sequence, false]));
      const read = vi.spyOn(choices, "get");
      state.sentGroupChoices.set(choices);
      TestBed.tick();
      reads.push(read.mock.calls.length);
      expect(feed.all(groupToggle)[index]?.getAttribute("aria-expanded")).toBe("false");
    }

    expect(reads).toEqual([10, 20]);
  });

  it("ends a group of sent messages at a text, and leaves one message and the returned answer on their own lines", async () => {
    feed = new OtherChatsFeed().own("Tell them.", 0).replyWith([...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Alice"),
      SampleData.detail(4, DetailKind.Text, "Both know."), ...SendSteps.sent(5, "Carol"),
      new MessageDetail(7, DetailKind.Text, "Done.", { replyTo: new MessageSender("c2", null, "Dan").toJson() }, SampleData.timestamp)], 0);
    await feed.openAsync();

    expect([feed.all(groupToggle), feed.all(sentToggle)].map(t => t.map(u => u.textContent.trim())))
      .toEqual([["2 messages to Bob, Alice"], ["To Carol", "Reply to Dan"]]);
  });

  it("names a teammate it can't name in the line of a group", async () => {
    feed = new OtherChatsFeed().own("Tell them.", 0).replyWith([0, 2].flatMap(t => [
      SendSteps.call(t, "teamrun_send_message", { chat_id: "c2", text: "Check it." }),
      SendSteps.answer(t + 1, t, JSON.stringify(SendSteps.result("c2", [], []).toJson()))]), 0);
    await feed.openAsync();

    expect(feed.all(groupToggle).map(t => t.textContent.trim())).toEqual(["2 messages to a teammate"]);
  });

  it("keeps a sent message opened by hand open when the next one joins it", async () => {
    feed = new OtherChatsFeed().own("Tell them.", 0).replyWith(SendSteps.sent(0, "Bob"), 0, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync(sentToggle);
    await Wait.until(() => expect(feed.all(".sent-text")).toHaveLength(1), MarkdownWait.coldImport);
    await feed.putAsync(1, "m0", [...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Alice")], MessageStatus.Running, 0);

    expect([feed.all(groupToggle)[0]?.getAttribute("aria-expanded"), feed.all(sentToggle).map(t => t.getAttribute("aria-expanded"))])
      .toEqual(["true", ["true", "false"]]);
  });

  it("starts a group of sent messages open with Messages from other chats on Open, and a click folds it", async () => {
    feed = new OtherChatsFeed().set(Resources.otherChatMessagesSetting, "Open").own("Tell them.", 0)
      .replyWith([...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Alice")], 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".sent-text")).toHaveLength(2), MarkdownWait.coldImport);
    await feed.clickAsync(groupToggle);

    expect([feed.all(".sent-text").length, feed.all(sentToggle).length]).toEqual([0, 0]);
  });

  it("leaves the gaps of a single To line around a group's line", async () => {
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().own("Tell him.", 0).replyWith([step, ...SendSteps.sent(1, "Bob"), SampleData.detail(3, DetailKind.Text, "Told.")], 0)
      .own("Tell them.", 1).replyWith([step, ...SendSteps.sent(1, "Bob"), ...SendSteps.sent(3, "Alice"), SampleData.detail(5, DetailKind.Text, "Told.")], 1);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().filter(t => t.endsWith("Told."))).toHaveLength(2), MarkdownWait.coldImport);
    const gaps = ["m1", "m3"].map(t => {
      const [steps, line, text] = [".run-toggle", ".sent-line", ".nol-markdown-view"]
        .map(u => Required.of(feed.all(`[data-message-id=${t}] ${u}`)[0]).getBoundingClientRect());
      return [Required.of(line).top - Required.of(steps).bottom, Required.of(text).top - Required.of(line).bottom, Required.of(line).height];
    });

    Required.of(gaps[1]).forEach((t, index) => AppearanceFixture.expectPixels(t, Required.of(Required.of(gaps[0])[index])));
  });

  it("joins replies that only send messages to the group, whose line counts, names and times what it hides, and keeps saying so once it shows all in order", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).replyWith([...SendSteps.sent(0, "Dan"), ...SendSteps.sent(2, "Eve")], 1)
      .from("Alice", "Second.", 2).replyWith(SendSteps.sent(0, "Dan"), 2).from("Carol", "Third?", 3).reply("Yes.", 3);
    await feed.openAsync();
    const folded = ["2 messages from Bob, Alice · 3 sent · 12:01 PM–12:02 PM", "From Carol | 12:03 PM", "Lead | 12:03 PM | Yes."];
    await Wait.until(() => expect(feed.outline()).toEqual(folded), MarkdownWait.coldImport);
    await feed.clickAsync(".group-line");
    const opened = [feed.outline()[0], feed.messageIds(), feed.all(groupToggle).map(t => t.textContent.trim()),
      feed.all(sentToggle).map(t => t.textContent.trim())];
    const tight = feed.tightness();
    await feed.clickAsync(".group-line");

    expect(opened).toEqual(["2 messages from Bob, Alice · 3 sent · 12:01 PM–12:02 PM", ["m1", "m3", "m5"], ["2 messages to Dan, Eve"], ["To Dan"]]);
    expect(tight).toEqual([false, false, false]);
    expect(feed.outline()).toEqual(folded);
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, false);
    expect([feed.all(".group-line").length, feed.messageIds()]).toEqual([0, ["m1", "m3", "m5"]]);
  });

  it("counts an answer that goes back to another chat as sent, and leaves a reply under a single message on its own row", async () => {
    const back = new MessageDetail(0, DetailKind.Text, "It's done.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp);
    feed = new OtherChatsFeed().from("Bob", "One?", 0).replyWith(SendSteps.sent(0, "Dan"), 0).own("Go on.", 1)
      .from("Bob", "First.", 2).from("Alice", "Second?", 2).replyWith([back], 2);
    await feed.openAsync();

    expect([feed.messageIds(), feed.all(".group-line").map(t => t.querySelector(".sent-toggle")?.textContent)])
      .toEqual([["m1", "m2"], ["2 messages from Bob, Alice · 1 sent"]]);
  });

  it.each([
    { name: "says something", details: [...SendSteps.sent(0, "Dan"), SampleData.detail(2, DetailKind.Text, "Dan knows.")], status: MessageStatus.Completed },
    { name: "still runs", details: SendSteps.sent(0, "Dan"), status: MessageStatus.Running },
    { name: "waits for the person", details: SendSteps.sent(0, "Dan"), status: MessageStatus.AwaitingApproval },
    { name: "failed", details: SendSteps.sent(0, "Dan"), status: MessageStatus.Failed },
    { name: "couldn't send one", details: [...SendSteps.sent(0, "Dan"), SendSteps.call(2, "teamrun_send_message", { chat_id: "c9", text: "Hi." }),
      new MessageDetail(3, DetailKind.Note, "No chat c9.", { toolUseId: "tu-2", isError: true }, SampleData.timestamp)], status: MessageStatus.Completed },
    { name: "shows an error", details: [...SendSteps.sent(0, "Dan"), SampleData.detail(2, DetailKind.Error, "The limit is reached.")],
      status: MessageStatus.Completed },
    { name: "ran a step but sent nothing", details: [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp)],
      status: MessageStatus.Completed }
  ])("never hides a reply that $name", async ({ details, status }) => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(details, 2, status);
    await feed.openAsync();

    expect([feed.all(".group-line").map(t => t.querySelector(".sent-toggle")?.textContent), feed.messageIds()]).toEqual([["1 message from Bob"], ["m2"]]);
    expect(feed.outline()[1]).toBe("From Alice | 12:02 PM");
  });

  it("keeps a reply in sight while its background task runs, and hides it once the task ends", async () => {
    const running = new BackgroundTask("b1", "c1", "m2", "codex", "npm test", BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "");
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
    await feed.openAsync();
    await Wait.until(() => expect(feed.messageIds()).toEqual(["m2"]));
    feed.context.emit(EventName.BackgroundTaskUpdated, running.withEnd(BackgroundTaskStatus.Completed, 0, SampleData.timestamp).toJson());

    await Wait.until(() => expect(feed.messageIds()).toEqual([]));
  });

  it("keeps a reply in sight once a finished task's reply goes on under it", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2).claudeWake("The tests pass.", 3);
    await feed.openAsync();

    await Wait.until(() => expect(feed.outline()).toEqual(["1 message from Bob · 12:01 PM", "From Alice | 12:02 PM", "Lead | 12:02 PM",
      "no name | no time | The tests pass."]), MarkdownWait.coldImport);
  });

  it("keeps that reply in sight with a TeamRun note between the two", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2)
      .noted("laterVersion", "The lake detour is marked.", 2).claudeWake("The tests pass.", 3);
    await feed.openAsync();

    expect([feed.all(".group-line").map(t => t.querySelector(".sent-toggle")?.textContent), feed.messageIds()]).toEqual([["1 message from Bob"], ["m2", "m4"]]);
  });

  it("opens the group when a reply whose steps were opened by hand joins it, and keeps them open when the group closes and opens again", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).replyWith(SendSteps.sent(0, "Dan"), 2, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync(sentToggle);
    await Wait.until(() => expect(feed.all("nol-teamrun-sent-message .sent-text")).toHaveLength(1), MarkdownWait.coldImport);
    await feed.putAsync(2, "m1", SendSteps.sent(0, "Dan"), MessageStatus.Completed, 2);
    const joined = [feed.all(".group-line")[0]?.getAttribute("aria-expanded"), feed.messageIds(), feed.all("nol-teamrun-sent-message .sent-text").length];
    await feed.clickAsync(".group-line");
    const closed = feed.messageIds();
    await feed.clickAsync(".group-line");

    expect([joined, closed]).toEqual([["true", ["m2"], 1], []]);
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
