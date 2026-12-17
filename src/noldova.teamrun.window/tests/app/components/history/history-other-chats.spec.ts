/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { DatePattern } from "@noldova/desktop.protocol";
import { TimeFormats } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import {
  Approval, ApprovalKind, ApprovalStatus, ChatSearchHit, DetailKind, MessageDetail, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { FooterTimeCase } from "../../../fixtures/footer-time-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { MessageGlyphs } from "../../../fixtures/message-glyphs.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with messages from other chats", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("replaces an empty reply with a check on the From line it answers, which says who answered, when and for how long, and shows the reply under it", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, [" . "]).from("Bob", "Ready.", 2).reply(" . ", 3);
    await feed.openAsync();
    const folded = feed.outline();
    const check = Required.of(feed.all(".empty-reply")[0]);
    const before = check.getBoundingClientRect();
    const label = [check.getAttribute("aria-label"), check.getAttribute("aria-expanded")];
    await userEvent.hover(check);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Lead · 12:03 PM · 1s"));
    await feed.clickAsync(".empty-reply");
    await Wait.until(() => expect(feed.outline()).toEqual(["From Bob | 12:02 PM | check", "no name | no time | ."]), MarkdownWait.coldImport);
    const after = Required.of(feed.all(".empty-reply")[0]).getBoundingClientRect();
    await feed.clickAsync(".sent-toggle");
    const opened = Required.of(feed.all(".empty-reply")[0]).getBoundingClientRect();
    await feed.clickAsync(".empty-reply");

    expect([folded, label]).toEqual([["From Bob | 12:02 PM | check"], ["Lead reply at 12:03 PM", "false"]]);
    expect([after.left, after.top, opened.left, opened.top]).toEqual([before.left, before.top, before.left, before.top]);
    expect(feed.all("nol-teamrun-history-message")).toHaveLength(0);
  });

  it("shows a reply with other words or to the person, and hides one with steps only while its text is listed", async () => {
    feed = new OtherChatsFeed().from("Bob", "One.", 0).reply("ok then", 0).own("Two?", 1).reply("ok", 1)
      .from("Bob", "Three.", 2).replyWithStep("ok", 2).own("Four?", 3).reply("", 3)
      .from("Bob", "Five.", 4).reply("", 4).own("Six?", 5);
    feed.set(Resources.emptyRepliesSetting, ["ok"]);
    await feed.openAsync();
    const listed = [feed.messageIds(), feed.all(".empty-reply").length];
    feed.set(Resources.emptyRepliesSetting, []);
    await feed.view.settleAsync();

    expect([listed, feed.messageIds()]).toEqual([[["m1", "m2", "m3", "m6", "m7", "m10"], 1], ["m1", "m2", "m3", "m5", "m6", "m7", "m10"]]);
  });

  it.each([["no text", "", false], ["a period", ".", false], ["no text", "", true], ["a period", ".", true]])(
    "turns a reply that only thought and has %s (\"%s\") into the check, which opens it with its thought, with only the last text shown %s", async (_, text, isLastTextOnly) => {
      feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
        .from("Bob", "One.", 1).thought(text, 1);
      await feed.openAsync();
      const folded = feed.outline();
      await feed.clickAsync(".empty-reply");

      expect(folded).toEqual(["From Bob | 12:01 PM | check"]);
      await Wait.until(() => expect(feed.messageIds()).toEqual(["m1"]));
      const row = Required.of(feed.all("nol-teamrun-history-message")[0]);
      Required.of(row.querySelector<HTMLElement>(isLastTextOnly ? ".activity-toggle" : ".run-toggle")).click();
      await Wait.until(() => expect(row.textContent).toContain("Nothing to answer here."), MarkdownWait.coldImport);
    });

  it.each([false, true])("leaves out a last text that counts as empty, and its space, under steps and a sent message, with only the last text shown %s", async isLastTextOnly => {
    const endings = [".", "Done."];
    const sent = [SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "Please check it." }),
      SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c2", [], []).toJson()))];
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
      .set(Resources.groupOtherChatMessagesSetting, false).from("Bob", "Zero.", 0).thought("Done.", 0, sent).from("Bob", "One.", 1).thought("", 1, sent)
      .from("Bob", "Two.", 2).thought(".", 2, sent).from("Bob", "Three.", 3).thought("Done.", 3, sent);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Done."), MarkdownWait.coldImport);
    const rows = feed.all("nol-teamrun-history-message");
    const heights = rows.map(t => Required.of(t.querySelector(".nol-message-content")).getBoundingClientRect().height);

    expect(feed.messageIds()).toEqual(["m1", "m3", "m5", "m7"]);
    expect(feed.all(".empty-reply")).toHaveLength(0);
    expect(rows.map(t => [...t.querySelectorAll(".nol-markdown-view")]
      .map(u => u.textContent.trim()).filter(u => endings.includes(u)))).toEqual([["Done."], [], [], ["Done."]]);
    expect(rows.map(t => t.querySelectorAll(".sent-line").length)).toEqual([1, 1, 1, 1]);
    expect(Required.of(heights[2])).toBeLessThanOrEqual(Required.of(heights[1]) + 0.5);
    expect(Required.of(rows[2]).textContent).not.toContain("Nothing to answer here.");
  });

  it.each([false, true])("keeps the listed text of a reply to the person's own message, while it runs and once it ends, also after a step, with only the last text shown %s", async isLastTextOnly => {
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["Done.", "."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
      .own("Is it done?", 0).thought("Done.", 0).own("And now?", 1).thought(".", 1, [step]).own("Sure?", 2);
    await feed.openAsync();
    await feed.putAsync(5, "m4", [SampleData.detail(0, DetailKind.Text, "Done.")], MessageStatus.Running, 2);
    await Wait.until(() => expect(feed.outline().at(-1)).toBe(isLastTextOnly ? "Lead | 12:02 PM" : "Lead | 12:02 PM | Done."), MarkdownWait.coldImport);
    await feed.putAsync(5, "m4", [SampleData.detail(0, DetailKind.Text, "Done.")], MessageStatus.Completed, 2);

    await Wait.until(() => expect(feed.outline().filter(t => t.startsWith("Lead")))
      .toEqual(["Lead | 12:00 PM | Done.", "Lead | 12:01 PM | .", "Lead | 12:02 PM | Done."]), MarkdownWait.coldImport);
  });

  it("keeps the answer to the person's own message in sight beside a listed last text, with only the last text shown", async () => {
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .own("How is it?", 0).thought(".", 0, [SampleData.detail(0, DetailKind.Text, "Two tests fail."), step]);
    await feed.openAsync();

    await Wait.until(() => {
      const texts = feed.all("[data-message-id=m1] .nol-markdown-view").map(t => t.textContent.trim());
      expect(texts).toEqual(["Two tests fail.", "."]);
    }, MarkdownWait.coldImport);
  });

  it.each([["a period", ".", false, []], ["no text", "", false, ["Lead | 12:00 PM | Two tests fail."]], ["a period", ".", true, []],
    ["no text", "", true, ["Lead | 12:00 PM | Two tests fail."]]])(
    "shows the answer a reply wrote before its last step only when it ends on no text, not on %s (\"%s\"), with only the last text shown %s",
    async (_, text, isLastTextOnly, answer) => {
      const first = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
      const step = new MessageDetail(2, DetailKind.Command, "> npm run note", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp);
      feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
        .from("Bob", "How is it?", 0).thought(text, 0, [first, SampleData.detail(1, DetailKind.Text, "Two tests fail."), step])
        .own("Go.", 1).reply("Started.", 1)
        .claudeWake(text, 2, [SampleData.detail(1, DetailKind.Text, "The build fails."), step]);
      await feed.openAsync();

      await Wait.until(() => expect(feed.outline()).toEqual(["From Bob | 12:00 PM", ...answer, "no name | no time | Go.",
        "Lead | 12:01 PM | Started.", "no name | no time | The build fails."]), MarkdownWait.coldImport);
      expect(Required.of(feed.all("[data-message-id=m4] .nol-markdown-view")[0]).getBoundingClientRect().height).toBeGreaterThan(0);
    });

  it("shows a finished task's reply that ends on a step the same with a period and with no text, with only the last text shown", async () => {
    const steps = [new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp)];
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true).own("Go.", 0).reply("Started.", 0);
    await feed.openAsync();
    await feed.putAsync(2, "m1", steps, MessageStatus.Completed, 1);
    await feed.putAsync(3, "m1", [...steps, SampleData.detail(2, DetailKind.Text, ".")], MessageStatus.Completed, 1);
    const rows = ["m2", "m3"].map(t => Required.of(feed.all(`[data-message-id=${t}]`)[0]));

    const contents = rows.map(t => Required.of([...t.querySelectorAll(".nol-message-content > .nol-message-part:not(:empty)")].at(-1)));

    expect(Required.of(rows[0]).textContent.trim()).not.toBe("");
    expect(Required.of(contents[1]).textContent).toBe(Required.of(contents[0]).textContent);
    expect(rows.map(t => [...t.querySelectorAll(".nol-message-time")].length)).toEqual([1, 1]);
    AppearanceFixture.expectPixels(Required.of(contents[1]).getBoundingClientRect().height, Required.of(contents[0]).getBoundingClientRect().height);
  });

  it.each([["no text", ""], ["a period", "."]])("shows no row for a finished task's reply that only thought and has %s, only the steps of one that ran some, and both with why it woke", async (_, text) => {
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).own("Go.", 0).reply("Started.", 0).claudeWake(text, 1).claudeWake(text, 2, [step]);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()).toEqual(["no name | no time | Go.", "Lead | 12:00 PM | Started.", "no name | no time"]),
      MarkdownWait.coldImport);
    const listed = [feed.messageIds(), feed.all("[data-message-id=m3] .run-toggle").length, feed.all(".empty-reply").length];
    await feed.changeAsync(Resources.showWakeReasonSetting, true);
    const explained = [feed.messageIds(),
      feed.all("nol-teamrun-history-message").filter(t => t.textContent.includes("Started when a background task ended.")).length];
    await feed.changeAsync(Resources.showWakeReasonSetting, false);
    await feed.showAsync(2, text);

    expect(listed).toEqual([["m0", "m1", "m3"], 1, 0]);
    expect(explained).toEqual([["m0", "m1", "m2", "m3"], 2]);
    await Wait.until(() => expect(feed.messageIds()).toEqual(["m0", "m1", "m2", "m3"]));
  });

  it("gives a finished task's reply with steps and an empty text no room but its group's line with only the last text shown, and its steps once the line opens", async () => {
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .own("Go.", 0).reply("Started.", 0).claudeWake(".", 1, [step]);
    await feed.openAsync();
    const row = Required.of(feed.all("[data-message-id=m2]")[0]);
    const closed = row.querySelector(".nol-message-content")?.textContent.trim();
    await feed.clickAsync("[data-message-id=m2] .activity-toggle");

    expect(closed).toBe(`${Resources.formatWorkedFor("1s")}${Resources.collapsedIcon}`);
    await Wait.until(() => expect(row.querySelector("nol-teamrun-activity-block")).not.toBeNull());
  });

  it.each<[string, (feed: OtherChatsFeed) => OtherChatsFeed, string, string, boolean]>([
    ["a message's line", t => t.from("Bob", "Last.", 9).reply("", 9), "nol-teamrun-reply-line .sent-line", ".empty-reply, .sent-chevron", false],
    ["a closed group's line", t => t.from("Bob", "One.", 8).from("Alice", "Last.", 9).reply("", 9),
      "nol-teamrun-source-group-line .group-line", ".sent-chevron", false],
    ["an open group's line", t => t.from("Bob", "One.", 8).from("Alice", "Last.", 9).reply("", 9),
      "nol-teamrun-reply-line .sent-text", ".empty-reply, .sent-chevron", true],
    ["a task's line", t => t.taskWake("", 9), ".wake-line", ".empty-reply, .wake-chevron", false],
    ["a session reset's line", t => t.noted("sessionReset", "Reset.", 9), ".nol-teamrun-session-reset-line", ".nol-teamrun-session-reset-text", false],
    ["a compacted session's line", t => t.noted("sessionCompacted", "Compacted.", 9), "nol-teamrun-session-compacted-line summary",
      "nol-teamrun-session-compacted-line summary", false],
    ["a settings line", t => t.noted("memberSettings", "Set.", 9), ".nol-teamrun-member-settings-line", ".nol-teamrun-member-settings-line", false],
    ["a waiting line", t => t.own("And now?", 9).noted("wentAhead", "Later replies went ahead.", 9), ".nol-teamrun-waiting-line", ".nol-teamrun-waiting-chat", false],
    ["a note of a kind this version doesn't know", t => t.own("And now?", 9).noted("laterVersion", "The lake detour is marked.", 9),
      "nol-teamrun-usage-hand-off-line p", "nol-teamrun-usage-hand-off-line p", false]
  ])("shows the whole buttons of %s when it's the last row, with a last reply's space under it", async (_, end, line, buttons, opensGroup) => {
    feed = new OtherChatsFeed();
    for (let minute = 0; minute < 8; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    end(feed);
    await feed.openAsync();
    await feed.scrollToEndAsync();
    if (opensGroup) {
      await feed.clickAsync(".group-line");
      await feed.clickAsync("nol-teamrun-reply-line .sent-toggle", 1);
      await feed.scrollToEndAsync();
    }
    const shown = feed.all(buttons);
    const spaces = [feed.endSpace(line), feed.endSpace(buttons)];
    feed.own("Next.", 10).reply("Done.", 10);
    await feed.receiveAsync();
    await feed.scrollToEndAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Done."), MarkdownWait.coldImport);

    expect(shown.length).toBeGreaterThan(0);
    expect(Required.of(spaces[1])).toBeGreaterThan(2);
    const after = feed.endSpace("nol-teamrun-history-message .nol-message-content");
    expect(Math.abs(Required.of(spaces[0]) - after), `the space under the line, ${spaces.join(" and ")} px, and under the reply, ${after} px`).toBeLessThan(6);
  });

  it("folds From lines in a row with their checks into one line, keeps the answered one above its reply, and opens to every line in order, folded", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 2).reply(".", 2).from("Alice", "Second.", 2).reply(".", 2)
      .from("Bob", "Third?", 3).reply("Yes.", 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()).toEqual(["2 messages from Bob, Alice · 12:02 PM", "From Bob | 12:03 PM", "Lead | 12:03 PM | Yes."]),
      MarkdownWait.coldImport);
    const group = Required.of(feed.all(".group-line")[0]);
    const top = group.getBoundingClientRect().top;
    const folded = group.getAttribute("aria-expanded");
    await feed.clickAsync(".group-line");
    const open = feed.outline();
    const opened = [Required.of(feed.all(".group-line")[0]).getAttribute("aria-expanded"), feed.all(".group-line")[0]?.getBoundingClientRect().top];
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle", 1);
    await Wait.until(() => expect(feed.outline()[2]).toBe("From Alice | 12:02 PM | Second. | check"));
    const one = feed.outline();
    await feed.clickAsync(".group-line");
    const closed = feed.outline();
    await feed.clickAsync(".group-line");
    await Wait.until(() => expect(feed.outline()).toEqual(one));

    expect([folded, opened]).toEqual(["false", ["true", top]]);
    expect(open).toEqual(["2 messages from Bob, Alice · 12:02 PM", "From Bob | 12:02 PM | check", "From Alice | 12:02 PM | check",
      "From Bob | 12:03 PM", "Lead | 12:03 PM | Yes."]);
    expect([one[1], one[3]]).toEqual([open[1], open[3]]);
    expect(closed).toEqual(["2 messages from Bob, Alice · 12:02 PM", "From Bob | 12:03 PM", "Lead | 12:03 PM | Yes."]);
  });

  it("gives the answered From line the state it had before its group opened", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 2).from("Alice", "Second?", 2).reply("Yes.", 3);
    await feed.openAsync();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    await Wait.until(() => expect(feed.outline()[1]).toBe("From Alice | 12:02 PM | Second?"), MarkdownWait.coldImport);
    await feed.clickAsync(".group-line");
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle", 1);
    await feed.clickAsync(".group-line");

    await Wait.until(() => expect(feed.outline()).toEqual(["1 message from Bob · 12:02 PM", "From Alice | 12:02 PM | Second?",
      "Lead | 12:03 PM | Yes."]), MarkdownWait.coldImport);
  });

  it("starts groups and their messages open with Messages from other chats on Open, and a click still folds both", async () => {
    feed = new OtherChatsFeed().set(Resources.otherChatMessagesSetting, "Open").from("Bob", "First.", 2).from("Alice", "Second?", 2).reply("Yes.", 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()).toEqual(["1 message from Bob · 12:02 PM", "From Bob | 12:02 PM | First.",
      "From Alice | 12:02 PM | Second?", "Lead | 12:03 PM | Yes."]), MarkdownWait.coldImport);
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    const one = feed.outline();
    await feed.clickAsync(".group-line");

    const closed = feed.outline();
    await feed.clickAsync(".group-line");
    await Wait.until(() => expect(feed.outline()).toEqual(one));

    expect(one).toEqual(["1 message from Bob · 12:02 PM", "From Bob | 12:02 PM", "From Alice | 12:02 PM | Second?", "Lead | 12:03 PM | Yes."]);
    expect(closed).toEqual(["1 message from Bob · 12:02 PM", "From Alice | 12:02 PM", "Lead | 12:03 PM | Yes."]);
  });

  it("shows the messages of an open group as Messages from other chats changes, and keeps the one opened by hand open", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 2).from("Alice", "Second.", 2).from("Carol", "Third.", 2);
    await feed.openAsync();
    await feed.clickAsync(".group-line");
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle", 1);
    const byHand = ["3 messages from Bob, Alice, Carol · 12:02 PM", "From Bob | 12:02 PM", "From Alice | 12:02 PM | Second.", "From Carol | 12:02 PM"];
    await Wait.until(() => expect(feed.outline()).toEqual(byHand), MarkdownWait.coldImport);
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Open");
    await Wait.until(() => expect(feed.outline()).toEqual(["3 messages from Bob, Alice, Carol · 12:02 PM", "From Bob | 12:02 PM | First.",
      "From Alice | 12:02 PM | Second.", "From Carol | 12:02 PM | Third."]));
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");

    expect(feed.outline()).toEqual(byHand);
  });

  it("shows the same view when a group is closed and opened again, with a message opened before it formed and an empty reply shown", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 1);
    await feed.openAsync();
    await feed.clickAsync(".sent-toggle");
    await Wait.until(() => expect(feed.outline()).toEqual(["From Bob | 12:01 PM | First."]), MarkdownWait.coldImport);
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();
    feed.reply(".", 2);
    await feed.receiveAsync();
    await feed.clickAsync(".empty-reply");
    const open = ["2 messages from Bob, Alice · 12:01–12:02 PM", "From Bob | 12:01 PM | First.", "From Alice | 12:02 PM | check", "no name | no time | ."];
    await Wait.until(() => expect(feed.outline()).toEqual(open));
    await feed.clickAsync(".group-line");
    const closed = feed.outline();
    await feed.clickAsync(".group-line");
    await Wait.until(() => expect(feed.outline()).toEqual(open));

    expect(closed).toEqual(["2 messages from Bob, Alice · 12:01–12:02 PM"]);
  });

  it("splits groups at a reply, folds one with no answer whole, and draws every line with grouping off", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).reply("Yes.", 2).from("Bob", "Third.", 3).from("Alice", "Fourth.", 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()).toEqual(["1 message from Bob · 12:01 PM", "From Alice | 12:02 PM", "Lead | 12:02 PM | Yes.",
      "2 messages from Bob, Alice · 12:03–12:04 PM"]), MarkdownWait.coldImport);
    feed.set(Resources.groupOtherChatMessagesSetting, false);
    await feed.view.settleAsync();

    expect(feed.outline()).toEqual(["From Bob | 12:01 PM", "From Alice | 12:02 PM", "Lead | 12:02 PM | Yes.", "From Bob | 12:03 PM", "From Alice | 12:04 PM"]);
  });

  it("keeps the gap under an open message's text what it is under its folded line, and every line's height", async () => {
    feed = new OtherChatsFeed().set(Resources.groupOtherChatMessagesSetting, false).from("Bob", "First.", 2).from("Alice", "Second.", 2);
    await feed.openAsync();
    const lines = (): DOMRect[] => feed.all(".reply-line").map(t => t.getBoundingClientRect());
    const folded = lines();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    await Wait.until(() => expect(feed.all(".sent-text p")).toHaveLength(1), MarkdownWait.coldImport);
    const open = lines();
    const text = Required.of(feed.all(".sent-text")[0]).getBoundingClientRect();

    AppearanceFixture.expectPixels(Required.of(open[1]).top - text.bottom, Required.of(folded[1]).top - Required.of(folded[0]).bottom);
    AppearanceFixture.expectPixels(Required.of(open[0]).top, Required.of(folded[0]).top);
    for (const index of [0, 1])
      AppearanceFixture.expectPixels(Required.of(open[index]).height, Required.of(folded[index]).height);
  });

  it("names the answering teammate once across replies to single From lines, and again after a group, another teammate or the person", async () => {
    feed = new OtherChatsFeed().from("Bob", "a", 0).reply("A", 0).from("Alice", "b", 1).reply("B", 1).from("Bob", "c", 2).from("Alice", "d", 2).reply("D", 2)
      .from("Bob", "e", 3).reply("E", 3, "Dana").from("Bob", "f", 4).reply("F", 4, "Dana").own("g", 5).reply("G", 5, "Dana")
      .from("Bob", "h", 30).reply("H", 30, "Dana");
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("| H"), MarkdownWait.coldImport);
    const names = feed.all("nol-teamrun-history-message:not([data-message-id=m11])").map(t => t.querySelector(".nol-message-author")?.textContent ?? null);

    expect(names).toEqual(["Lead", null, "Lead", "Dana", null, "Dana", "Dana"]);
    expect(feed.all("nol-teamrun-history-message.after-source .nol-message-continuation > .nol-message-gutter").map(t => getComputedStyle(t).display))
      .toEqual(["none", "none"]);
  });

  it("sets a reply a space-1 and its sender gap under its From line, and a continuation's time on its first text's baseline, with steps above it too", async () => {
    feed = new OtherChatsFeed().own("Go.", 0).reply("First.", 0).replyWithStep("Second.", 1).from("Bob", "More?", 2).reply("Third.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Third."), MarkdownWait.coldImport);
    const after = Required.of(feed.all("nol-teamrun-history-message.after-source")[0]);
    const continued = Required.of(feed.all("nol-teamrun-history-message[data-message-id=m2]")[0]);
    const time = Required.of(continued.querySelector<HTMLElement>(".nol-message-gutter > .nol-message-time")).getBoundingClientRect();
    const run = Required.of(continued.querySelector<HTMLElement>(".nol-message-part-run"));
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0";
    Required.of(run.querySelector(".nol-markdown-paragraph")).prepend(probe);

    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(after).paddingBlockStart), AppearanceFixture.measureLook("space-1"));
    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(Required.of(after.querySelector("nol-message"))).paddingTop),
      AppearanceFixture.measureLook("message-sender-gap"));
    AppearanceFixture.expectPixels(time.bottom, probe.getBoundingClientRect().bottom);
  });

  it.each([
    new FooterTimeCase(12, "h:mm a", "12:55 PM"),
    new FooterTimeCase(13, "h:mm a", "12:55 PM"),
    new FooterTimeCase(18, "h:mm a", "12:55 PM"),
    new FooterTimeCase(12, "HH:mm:ss", "12:55:00"),
    new FooterTimeCase(13, "HH:mm:ss", "12:55:00"),
    new FooterTimeCase(18, "h:mm:ss a", "12:55:00 PM")
  ])("shows a continued row's time $shown on its footer's line after the last button, in a narrow gutter, with Message text size $size", async ({ size, format, shown }) => {
    feed = new OtherChatsFeed("600px", "Second", false, new TimeFormats(t => DatePattern.format(t, format)))
      .own("Go.", 55).reply("First.", 55).reply("Second.", 55).replyWithStep("Third.", 55);
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Third."), MarkdownWait.coldImport);
    const history = feed.view.element().getBoundingClientRect();
    const row = Required.of(feed.all("nol-teamrun-history-message[data-message-id=m3]")[0]);
    const label = Required.of(row.querySelector<HTMLElement>(".nol-message-gutter > .nol-message-time"));
    const footer = Required.of(row.querySelector<HTMLElement>(".nol-message-footer"));
    const buttons = [...footer.querySelectorAll<HTMLElement>("button")].map(t => t.getBoundingClientRect());
    const last = Required.of(buttons.at(-1));
    const work = Required.of(footer.querySelector<HTMLElement>(".activity-label")).getBoundingClientRect();
    const time = label.getBoundingClientRect();
    const footerLook = getComputedStyle(footer);
    const look = getComputedStyle(label);

    expect([label.textContent?.trim(), look.visibility, look.whiteSpace]).toEqual([shown, "visible", "nowrap"]);
    expect([look.fontSize, look.color]).toEqual([footerLook.fontSize, footerLook.color]);
    expect(time.right).toBeLessThanOrEqual(history.right);
    AppearanceFixture.expectPixels(time.left - last.right, MessageGlyphs.lookIn(feed.view.element(), "space-2"));
    expect(time.top).toBeCloseTo(work.top, 1);
    expect(time.bottom).toBeCloseTo(work.bottom, 1);
  });

  it("hides a continued row's time where neither the gutter nor a footer holds it", async () => {
    feed = new OtherChatsFeed("600px", "Second", false, new TimeFormats(t => DatePattern.format(t, "h:mm a")))
      .own("Go.", 55).reply("First.", 55).reply("Second.", 55).reply("Third.", 55);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Third."), MarkdownWait.coldImport);
    const rows = ["m2", "m3"].map(t => Required.of(feed.all(`nol-teamrun-history-message[data-message-id=${t}]`)[0]));

    expect(rows.map(t => t.querySelector(".nol-message-footer") !== null)).toEqual([false, true]);
    expect(rows.map(t => getComputedStyle(Required.of(t.querySelector(".nol-message-gutter > .nol-message-time"))).visibility)).toEqual(["hidden", "visible"]);
  });

  it("hides a continued row's time where its footer's line has too little room left for it", async () => {
    feed = new OtherChatsFeed("250px", "Second", false, new TimeFormats(t => DatePattern.format(t, "h:mm:ss a")))
      .own("Go.", 55).reply("First.", 55).replyWithStep("Second.", 55);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Second."), MarkdownWait.coldImport);
    const row = Required.of(feed.all("nol-teamrun-history-message[data-message-id=m2]")[0]);

    expect(row.querySelectorAll(".nol-message-footer button").length).toBeGreaterThan(0);
    expect(getComputedStyle(Required.of(row.querySelector(".nol-message-gutter > .nol-message-time"))).visibility).toBe("hidden");
  });

  it("puts a continued row's time a space-3 before its text where the gutter holds it, also after a narrow history grows wide again", async () => {
    feed = new OtherChatsFeed("1200px", "Second", false, new TimeFormats(t => DatePattern.format(t, "h:mm:ss a")))
      .own("Go.", 55).reply("First.", 55).reply("Second.", 55);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Second."), MarkdownWait.coldImport);
    const continued = Required.of(feed.all("nol-teamrun-history-message[data-message-id=m2]")[0]);
    const time = Required.of(continued.querySelector<HTMLElement>(".nol-message-gutter > .nol-message-time"));
    const text = Required.of(continued.querySelector<HTMLElement>(".nol-message-part-run"));
    const gap = AppearanceFixture.measureLook("space-3");

    AppearanceFixture.expectPixels(text.getBoundingClientRect().left - time.getBoundingClientRect().right, gap);
    feed.view.element().style.width = "600px";
    await Wait.until(() => expect(time.getBoundingClientRect().top).toBeGreaterThan(text.getBoundingClientRect().bottom));
    feed.view.element().style.width = "1200px";
    await Wait.until(() => AppearanceFixture.expectPixels(text.getBoundingClientRect().left - time.getBoundingClientRect().right, gap));
  });

  it("keeps one column of times and one of checks for every From line, in groups too, wherever its sender's name ends", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "a", 2).reply(".", 2).own("b", 3)
      .from("Alexandria", "c", 4).reply(".", 4).from("Al", "d", 10).reply("Yes", 10);
    await feed.openAsync();
    await feed.clickAsync(".group-line");
    const ends = feed.all(".reply-time").map(t => t.getBoundingClientRect().right);
    const checks = feed.all(".empty-reply").map(t => t.getBoundingClientRect().left);

    expect([ends.length, checks.length]).toEqual([3, 2]);
    for (const end of ends)
      AppearanceFixture.expectPixels(end, Required.of(ends[0]));
    for (const check of checks)
      AppearanceFixture.expectPixels(check - Required.of(ends[0]), AppearanceFixture.measureLook("space-1"));
  });

  it("moves the times back in once the longest place they made room for has a shorter name", async () => {
    feed = new OtherChatsFeed("900px", "Coordination of the release notes").from("Bob", "a", 2).own("b", 3).from("Alice", "c", 4);
    await feed.openAsync();
    const ends = feed.all(".reply-time").map(t => t.getBoundingClientRect().right);
    await feed.renamePlaceAsync("Notes");
    const moved = feed.all(".reply-time").map(t => t.getBoundingClientRect().right);

    expect(new Set([...ends, ...moved]).size).toBe(2);
    expect(Required.of(moved[0])).toBeLessThan(Required.of(ends[0]) - 50);
  });

  it.each(["13.75rem", "24rem", "60rem"])("wraps long sender and place names beside their times and checks, with none covered or cut, in a chat %s wide", async width => {
    feed = new OtherChatsFeed(width, "Coordination-of-the-release-notes and every page they name").from("Bartholomew-Featherstonehaugh-Cholmondeley", "a", 2)
      .reply("", 2).own("b", 3).from("Alexandria of the second platform team", "c", 658).reply("", 658)
      .from("Bartholomew-Featherstonehaugh-Cholmondeley", "d", 719).reply("Yes.", 719);
    await feed.openAsync();
    const folded = feed.crowded();
    await feed.clickAsync(".group-line");

    expect([feed.all(".reply-time").length, feed.all(".group-time").length, feed.all(".empty-reply").length]).toEqual([3, 1, 2]);
    expect([folded, feed.crowded()]).toEqual([[], []]);
    expect(new Set(feed.all(".reply-time").map(t => Math.round(t.getBoundingClientRect().right))).size).toBe(1);
  });

  it("opens the group a search hit's message is folded in, and the empty reply a hit names", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First word.", 1).reply("ok", 1)
      .from("Alice", "Second.", 2).own("Third.", 3);
    await feed.openAsync();
    const at = feed.messageAt(0).createdAt;
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "ok", at, 1), "ok");
    await Wait.until(() => expect(feed.outline().slice(0, 4)).toEqual(["2 messages from Bob, Alice · 12:01–12:02 PM", "From Bob | 12:01 PM | check",
      "no name | no time | ok", "From Alice | 12:02 PM"]), MarkdownWait.coldImport);
    await feed.clickAsync(".group-line");
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m0", "First word.", at, 0), "first word");

    await Wait.until(() => expect(feed.outline()[1]).toBe("From Bob | 12:01 PM | First word. | check"), MarkdownWait.coldImport);
  });

  it("keeps a group folded when a search hit is the answered message it shows", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).from("Alice", "Second?", 2).reply("Yes.", 2);
    await feed.openAsync();
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "Second?", feed.messageAt(1).createdAt, 1), "second");

    await Wait.until(() => expect(feed.outline()).toEqual(["1 message from Bob · 12:01 PM", "From Alice | 12:02 PM | Second?",
      "Lead | 12:02 PM | Yes."]), MarkdownWait.coldImport);
  });

  it("shows a reply with no text that answers no message, with no check on the line above it", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).unasked("", 2);
    await feed.openAsync();

    expect([feed.messageIds(), feed.all(".empty-reply").length]).toEqual([["m1"], 0]);
  });

  it("keeps the row a reader is on where it was as each setting changes how the messages above it show", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]);
    for (let minute = 0; minute < 6; minute++)
      feed.from("Bob", "First.", minute).reply(".", minute).from("Alice", "Second?", minute).reply("Yes.", minute);
    feed.own("Here.", 10).reply("A long answer. ".repeat(400), 10);
    await feed.openAsync();
    await feed.scrollToAsync("m24");
    const before = feed.topOf("m24");
    const tops: number[] = [];
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, false);
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Open");
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.emptyRepliesSetting, []);
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.groupOtherChatMessagesSetting, true);
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.emptyRepliesSetting, ["."]);
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");
    tops.push(feed.topOf("m24"));

    expect(Math.abs(before)).toBeLessThan(1);
    expect(tops.filter(t => Math.abs(t - before) >= 1)).toEqual([]);
  });

  it("keeps the words a reader is on in a long answer where they were as its name line comes and goes with the empty replies above it", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First?", 1).reply("Yes.", 1).from("Bob", "Second.", 2).reply(".", 2)
      .from("Alice", "Third?", 2).reply("A long answer. ".repeat(400), 2).own("Fourth.", 3).reply("Another long answer. ".repeat(300), 3);
    await feed.openAsync();
    await feed.scrollToAsync("m5", 300);
    const before = feed.textTopOf("m5");
    await feed.changeAsync(Resources.emptyRepliesSetting, []);
    const shown = [feed.textTopOf("m5"), feed.all("[data-message-id=m5] .nol-message-author").length];
    await feed.changeAsync(Resources.emptyRepliesSetting, ["."]);
    const folded = [feed.textTopOf("m5"), feed.all("[data-message-id=m5] .nol-message-author").length];

    expect(before).toBeLessThan(-200);
    expect([shown[1], folded[1]]).toEqual([0, 1]);
    expect(Math.abs(Required.of(shown[0]) - before)).toBeLessThan(0.5);
    expect(Math.abs(Required.of(folded[0]) - before)).toBeLessThan(0.5);
  });

  it("never groups a message with a note under it, so the note always shows", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).fromWithNote("Alice", "Second.", "Alice's message was cut.", 1).from("Bob", "Third.", 2);
    await feed.openAsync();

    expect(feed.outline()).toEqual(["From Bob | 12:01 PM", "From Alice | 12:01 PM", "From Bob | 12:02 PM"]);
    expect(feed.all("nol-teamrun-reply-line")[1]?.textContent).toContain("Alice's message was cut.");
  });

  it("never folds a message that brings two replies back with a note, so why no reply started always shows", async () => {
    feed = new OtherChatsFeed().woken(["Bob", "Alice"], 1, ["The chain stopped after 10 hand-offs."]);
    await feed.openAsync();

    expect(feed.outline()).toEqual(["From Bob | 12:01 PM", "From Alice | 12:01 PM"]);
    expect(feed.all(".reply-note").map(t => t.textContent)).toEqual(["The chain stopped after 10 hand-offs."]);
  });

  it.each([["", "no name | no time"], ["ok", "no name | no time | ok"]])("shows a check on a task's wake line for the empty reply \"%s\", which opens it, and the next reply's name", async (text, opened) => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).own("Go.", 0).replyWithStep("Started.", 0)
      .taskWake(text, 1, "m1").from("Bob", "First?", 2).reply("Yes.", 2);
    await feed.openAsync();
    const folded = [feed.all("nol-teamrun-wake-line .empty-reply").length, feed.all(".nol-teamrun-wake-line-alone").length];
    const listed = feed.outline();
    const steps = feed.all("[data-message-id=m1] .activity-label").length;
    await feed.clickAsync(".empty-reply");
    await Wait.until(() => expect(feed.outline()[2]).toBe(opened), MarkdownWait.coldImport);
    const wakes = feed.all("nol-teamrun-wake-line").length;
    await feed.clickAsync(".empty-reply");

    expect(folded).toEqual([1, 1]);
    expect(listed.slice(1)).toEqual(["Lead | 12:00 PM | Started.", "From Bob | 12:02 PM", "Lead | 12:02 PM | Yes."]);
    expect([steps, wakes]).toEqual([1, 1]);
    expect([feed.outline(), feed.unlabelled()]).toEqual([listed, []]);
  });

  it("shows an empty reply to a task a search hit names, and a task's reply with words as before", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).own("Go.", 0).taskWake("ok", 1).taskWake("Passed.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.messageIds()).toEqual(["m0", "m4"]));
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m2", "ok", feed.messageAt(2).createdAt, 2), "ok");

    await Wait.until(() => expect(feed.messageIds()).toEqual(["m0", "m2", "m4"]));
    expect(feed.all("[data-message-id=m4] nol-teamrun-wake-line")).toHaveLength(1);
    expect(feed.all(".empty-reply")).toHaveLength(1);
  });

  it("names each row of the feed by its first line shown, with a group closed and open", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).woken(["Alice", "Carol"], 2).reply("Yes.", 2);
    await feed.openAsync();
    const closed = [feed.all("nol-teamrun-reply-line").length, feed.unlabelled()];
    await feed.clickAsync(".group-line");

    expect(closed).toEqual([1, []]);
    expect([feed.all("nol-teamrun-reply-line").length, feed.unlabelled()]).toEqual([3, []]);
  });

  it("opens the empty reply a search hit names under a single message, and in a group already open", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).reply("ok", 1).own("Next.", 2)
      .from("Bob", "Second.", 3).reply("ok", 3).from("Alice", "Third.", 4);
    await feed.openAsync();
    await feed.clickAsync(".group-line");
    for (const id of [1, 4]) {
      await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", `m${id}`, "ok", feed.messageAt(id).createdAt, id), "ok");
      await Wait.until(() => expect(feed.messageIds()).toContain(`m${id}`));
    }

    expect(feed.messageIds()).toEqual(["m1", "m2", "m4"]);
    expect(feed.all(".group-line").map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
  });

  it.each([
    ["an error", [SampleData.detail(0, DetailKind.Text, "ok"), SampleData.detail(1, DetailKind.Error, "The provider stopped.")], MessageStatus.Completed,
      "The provider stopped.", true],
    ["a failure", [SampleData.detail(0, DetailKind.Text, "ok")], MessageStatus.Failed, "Failed", true]
  ])("shows a reply whose only words are an empty text when it also has %s", async (_, details, status, shown, isTextShown) => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).replyWith(details, 1, status);
    await feed.openAsync();

    await Wait.until(() => expect(feed.all("[data-message-id=m1]")[0]?.textContent).toContain(shown), MarkdownWait.coldImport);
    await Wait.until(() => expect(feed.outline().at(-1)?.split(" | ").includes("ok")).toBe(isTextShown), MarkdownWait.coldImport);
    expect(feed.all(".empty-reply")).toHaveLength(0);
  });

  it.each([
    ["a note", [SampleData.detail(0, DetailKind.Text, "ok"), SampleData.detail(1, DetailKind.Note, "The session was reset.")]],
    ["a file change", [SampleData.detail(0, DetailKind.Text, "ok"), new MessageDetail(1, DetailKind.FileChange, "Edit: a.ts",
      { tool: "Edit", title: "Edited a.ts", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, SampleData.timestamp)]]
  ])("keeps a reply whose only words are an empty text on the line when it also has %s", async (_, details) => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).replyWith(details, 1);
    await feed.openAsync();

    await Wait.until(() => expect([feed.outline(), feed.messageIds()]).toEqual([["From Bob | 12:01 PM"], []]));
  });

  it("keeps a reply that only changed files on the line, and reaches its files from the opened line", async () => {
    feed = new OtherChatsFeed().from("Bob", "First.", 1).replyWith([new MessageDetail(0, DetailKind.FileChange, "Edit: a.ts",
      { tool: "Edit", title: "Edited a.ts", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, SampleData.timestamp)], 1);
    await feed.openAsync();
    await Wait.until(() => expect([feed.outline(), feed.messageIds()]).toEqual([["From Bob | 12:01 PM"], []]));
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");

    await Wait.until(() => expect(feed.all(".nol-virtual-list-row").map(t => t.textContent).join()).toContain("a.ts"), MarkdownWait.coldImport);
  });

  it("shows a reply whose only words are an empty text when it asked for an approval", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).reply("ok", 1);
    const asked = new Approval("ap1", "m1", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    feed.context.answer(MethodName.ApprovalList, () => [asked.toJson()]);
    await feed.openAsync();

    await Wait.until(() => expect(feed.all("[data-message-id=m1]")[0]?.textContent).toContain("Approve"), MarkdownWait.coldImport);
    expect(feed.outline().at(-1)?.split(" | ")).toContain("ok");
    expect(feed.all(".empty-reply")).toHaveLength(0);
  });

  it("starts a group open when it forms while one of its messages is open, or its empty reply is", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 1);
    await feed.openAsync();
    await feed.clickAsync(".sent-toggle");
    await Wait.until(() => expect(feed.outline()).toEqual(["From Bob | 12:01 PM | First."]), MarkdownWait.coldImport);
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();
    const opened = feed.outline();
    feed.own("Third.", 3);
    await feed.receiveAsync();
    feed.from("Bob", "Fourth.", 4);
    await feed.receiveAsync();
    feed.reply(".", 4);
    await feed.receiveAsync();
    await feed.clickAsync(".empty-reply");
    feed.from("Alice", "Fifth.", 5);
    await feed.receiveAsync();

    expect(opened).toEqual(["2 messages from Bob, Alice · 12:01–12:02 PM", "From Bob | 12:01 PM | First.", "From Alice | 12:02 PM"]);
    await Wait.until(() => expect(feed.outline().slice(4)).toEqual(["2 messages from Bob, Alice · 12:04–12:05 PM", "From Bob | 12:04 PM | check",
      "no name | no time | .", "From Alice | 12:05 PM"]), MarkdownWait.coldImport);
  });

  it("sets a From line as far under each folded To line with its unsent message, and a group's first line under its own, open or closed, as steps under their From line", async () => {
    const sent = [SampleData.detail(0, DetailKind.Note, "The session was reset."), ...SendSteps.sent(1, "Dan"),
      SendSteps.call(3, "teamrun_send_message", { chat_id: "c9", text: "Hi." }),
      new MessageDetail(4, DetailKind.Note, "No chat c9.", { toolUseId: "tu-3", isError: true }, SampleData.timestamp)];
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "One.", 1).thought("", 1, sent).from("Bob", "Two.", 2).thought("", 2, sent)
      .from("Bob", "Three.", 3).reply(".", 3).from("Alice", "Four.", 4).reply("Yes.", 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Yes."), MarkdownWait.coldImport);
    const closed = feed.lineTopsOf(".sent-toggle");
    const steps = Required.of(feed.lineTopsOf(".run-toggle")[1]) - Required.of(closed[2]);
    await feed.clickAsync(".group-line");
    const opened = feed.lineTopsOf(".sent-toggle");

    expect([closed.length, opened.length, feed.all(".reply-error-text").map(t => t.textContent.trim())])
      .toEqual([6, 7, ["Couldn't send a message", "Couldn't send a message"]]);
    expect(Math.abs(Required.of(closed[4]) - Required.of(closed[3]) - Required.of(closed[2]) + Required.of(closed[1]))).toBeLessThan(0.5);
    expect(Math.abs(Required.of(closed[5]) - Required.of(closed[4]) - steps)).toBeLessThan(0.5);
    expect(Math.abs(Required.of(opened[5]) - Required.of(opened[4]) - steps)).toBeLessThan(0.5);
    closed.slice(0, 5).forEach((t, index) => AppearanceFixture.expectPixels(Required.of(opened[index]), t));
  });

  it("shows and hides an empty reply inside an open group, whose lines sit close together only under a closed line", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 1).reply(".", 1).woken(["Bob", "Alice"], 2).reply("Yes.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline()).toEqual(["2 messages from Bob · 12:01–12:02 PM", "From Alice | 12:02 PM",
      "Lead | 12:02 PM | Yes."]), MarkdownWait.coldImport);
    await feed.clickAsync(".group-line");
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    await Wait.until(() => expect(feed.outline().slice(1, 4)).toEqual(["From Bob | 12:01 PM | First. | check", "From Bob | 12:02 PM",
      "From Alice | 12:02 PM"]), MarkdownWait.coldImport);
    const underOpen = feed.tightness();
    await feed.clickAsync("nol-teamrun-reply-line .sent-toggle");
    const underClosed = feed.tightness();
    await feed.clickAsync(".empty-reply");
    const underReply = feed.tightness();
    const shown = feed.outline();
    await feed.clickAsync(".empty-reply");

    expect([underOpen, underClosed, underReply]).toEqual([[false, false, true], [false, true, true], [false, false, true]]);
    expect(shown.slice(1, 3)).toEqual(["From Bob | 12:01 PM | check", "no name | no time | ."]);
    expect(feed.outline().slice(1, 4)).toEqual(["From Bob | 12:01 PM | check", "From Bob | 12:02 PM", "From Alice | 12:02 PM"]);
  });

  it("joins messages read later to the group they belong to, and an empty reply to the message it answers", async () => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).holdEarlier();
    for (let index = 0; index < 98; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).reply(".", 2).from("Bob", "Third.", 3);
    for (let index = 0; index < 48; index++)
      feed.own("After.", 4);
    feed.view.element().style.height = "6000px";
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().slice(0, 2)).toEqual(["From Bob | 12:03 PM", "no name | no time | After."]), MarkdownWait.coldImport);
    await feed.readEarlierAsync();

    await Wait.until(() => expect(feed.outline().filter(t => !t.startsWith("no name"))).toEqual(["3 messages from Bob, Alice · 12:01–12:03 PM"]));
  });
});
