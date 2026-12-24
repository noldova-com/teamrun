/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { zzRegister } from "../../../fixtures/zz-each.fixture";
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

zzRegister();

describe("HistoryComponent with messages from other chats", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it("replaces an empty reply with a check on the From line it answers, which says who answered, when and for how long, and opens the line", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, [" . "]).from("Bob", "Ready.", 2).reply(" . ", 3);
    await feed.openAsync();
    const folded = feed.rows();
    const check = Required.of(feed.all(".empty-reply")[0]);
    const before = check.getBoundingClientRect();
    const label = [check.getAttribute("aria-label"), check.getAttribute("aria-expanded")];
    await userEvent.hover(check);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Lead · 12:03 PM · 1s"));
    await feed.clickAsync(".empty-reply");
    await Wait.until(() => expect(feed.lines()).toEqual(["1 message from Bob · 12:02 PM", "no time | From Bob · Ready."]),
      MarkdownWait.coldImport);
    const after = Required.of(feed.all(".empty-reply")[0]).getBoundingClientRect();
    const isOpen = Required.of(feed.all(".empty-reply")[0]).getAttribute("aria-expanded");
    await feed.clickAsync(".work-open");
    const closedAgain = Required.of(feed.all(".empty-reply")[0]).getBoundingClientRect();

    expect([folded, label, isOpen]).toEqual([["1 message from Bob | 12:02 PM | check"], ["1 empty reply", "false"], "true"]);
    expect([feed.lines(), feed.rows()]).toEqual([["1 message from Bob · 12:02 PM"], folded]);
    expect([after.left, after.top, closedAgain.left, closedAgain.top]).toEqual([before.left, before.top, before.left, before.top]);
    expect(feed.all("nol-teamrun-history-message")).toHaveLength(0);
  });

  it("shows a reply with other words or to the person, and hides one with steps only while its text is listed", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).from("Bob", "One.", 0).reply("ok then", 0).own("Two?", 1).reply("ok", 1)
      .from("Bob", "Three.", 2).replyWithStep("ok", 2).own("Four?", 3).reply("", 3)
      .from("Bob", "Five.", 4).reply("", 4).own("Six?", 5);
    feed.set(Resources.emptyRepliesSetting, ["ok"]);
    await feed.openAsync();
    const listed = [feed.messageIds(), feed.all(".empty-reply").length];
    feed.set(Resources.emptyRepliesSetting, []);
    await feed.view.settleAsync();

    expect([listed, feed.messageIds()]).toEqual([[["m1", "m2", "m3", "m6", "m7", "m10"], 2], ["m1", "m2", "m3", "m5", "m6", "m7", "m10"]]);
  });

  it.each([["no text", "", false], ["a period", ".", false], ["no text", "", true], ["a period", ".", true]])(
    "turns a reply that only thought and has %s (\"%s\") into the check, which opens the line with its thought, with only the last text shown %s", async (_, text, isLastTextOnly) => {
      feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
        .from("Bob", "One.", 1).thought(text, 1);
      await feed.openAsync();
      const folded = feed.rows();
      await feed.clickAsync(".empty-reply");

      expect(folded).toEqual(["1 message from Bob | 12:01 PM | check"]);
      await Wait.until(() => expect(feed.lines()).toHaveLength(3));
      await Wait.until(() => expect(feed.lines().filter(t => t.endsWith("Nothing to answer here."))).toHaveLength(1), MarkdownWait.coldImport);
      expect(feed.messageIds()).toEqual([]);
    });

  it.each([false, true])("folds a reply whose last text counts as empty under steps and a sent message into its line, without that text, with only the last text shown %s", async isLastTextOnly => {
    const endings = [".", "Done."];
    const sent = [SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "Please check it." }),
      SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c2", [], []).toJson()))];
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
      .set(Resources.otherChatMessagesSetting, "Open").from("Bob", "Zero.", 0).thought("Done.", 0, sent).from("Bob", "One.", 1).thought("", 1, sent)
      .from("Bob", "Two.", 2).thought(".", 2, sent).from("Bob", "Three.", 3).thought("Done.", 3, sent);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Done."), MarkdownWait.coldImport);
    const rows = feed.all("nol-teamrun-history-message");
    const listed = feed.lines().map(t => t.split(" · ").at(-1));

    expect(feed.messageIds()).toEqual(["m1", "m7"]);
    expect(feed.all(".empty-reply").map(t => t.getAttribute("aria-label"))).toEqual(isLastTextOnly ? [] : ["2 empty replies"]);
    expect(rows.map(t => [...t.querySelectorAll(".nol-markdown-view")].map(u => u.textContent.trim()).filter(u => endings.includes(u))))
      .toEqual([["Done."], ["Done."]]);
    expect([feed.all(".work-open").map(t => t.getAttribute("aria-expanded")), rows.map(t => t.querySelectorAll(".run-toggle, .activity-toggle").length)])
      .toEqual([isLastTextOnly ? ["true"] : ["true", "true"], isLastTextOnly ? [1, 0] : [1, 1]]);
    expect(feed.lines().filter(t => t.endsWith("Nothing to answer here."))).toHaveLength(isLastTextOnly ? 0 : 2);
    expect(listed.filter(t => t === ".")).toEqual([]);
  });

  it.each([false, true])("keeps the listed text of a reply to the person's own message, while it runs and once it ends, also after a step, unless only the last text is shown, with only the last text shown %s", async isLastTextOnly => {
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["Done.", "."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
      .own("Is it done?", 0).thought("Done.", 0).own("And now?", 1).thought(".", 1, [step]).own("Sure?", 2);
    await feed.openAsync();
    await feed.putAsync(5, "m4", [SampleData.detail(0, DetailKind.Text, "Done.")], MessageStatus.Running, 2);
    await Wait.until(() => expect(feed.outline().at(-1)).toBe(isLastTextOnly ? "Lead | 12:02 PM" : "Lead | 12:02 PM | Done."), MarkdownWait.coldImport);
    await feed.putAsync(5, "m4", [SampleData.detail(0, DetailKind.Text, "Done.")], MessageStatus.Completed, 2);

    await Wait.until(() => expect(feed.outline().filter(t => t.startsWith("Lead")))
      .toEqual(isLastTextOnly ? ["Lead | 12:00 PM", "Lead | 12:01 PM", "Lead | 12:02 PM"] : ["Lead | 12:00 PM | Done.", "Lead | 12:01 PM | .", "Lead | 12:02 PM | Done."]),
    MarkdownWait.coldImport);
  });

  it("shows the answer to the person's own message by itself when its last text is listed, with only the last text shown", async () => {
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .own("How is it?", 0).thought(".", 0, [SampleData.detail(0, DetailKind.Text, "Two tests fail."), step]);
    await feed.openAsync();

    await Wait.until(() => {
      const texts = feed.all("[data-message-id=m1] .nol-markdown-view").map(t => t.textContent.trim());
      expect(texts).toEqual(["Two tests fail."]);
    }, MarkdownWait.coldImport);
  });

  it.each([["a period", ".", false, ["no name | no time | Go.", "Lead | 12:01 PM | Started."], 2],
    ["no text", "", false, ["Lead | 12:00 PM | Two tests fail.", "no name | no time | Go.", "Lead | 12:01 PM | Started.",
      "no name | no time | The build fails."], 0],
    ["a period", ".", true, ["Lead | 12:00 PM | Two tests fail.", "no name | no time | Go.", "Lead | 12:01 PM | Started.",
      "no name | no time | The build fails."], 0],
    ["no text", "", true, ["Lead | 12:00 PM | Two tests fail.", "no name | no time | Go.", "Lead | 12:01 PM | Started.",
      "no name | no time | The build fails."], 0]])(
    "shows the answer a reply wrote before its last step as a row when it ends on no text, or with only the last text shown on %s (\"%s\"), and lists it in the line otherwise, with only the last text shown %s",
    async (_, text, isLastTextOnly, rows, listed) => {
      const first = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
      const step = new MessageDetail(2, DetailKind.Command, "> npm run note", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp);
      feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, isLastTextOnly)
        .from("Bob", "How is it?", 0).thought(text, 0, [first, SampleData.detail(1, DetailKind.Text, "Two tests fail."), step])
        .own("Go.", 1).reply("Started.", 1)
        .claudeWake(text, 2, [SampleData.detail(1, DetailKind.Text, "The build fails."), step]);
      await feed.openAsync();
      await Wait.until(() => expect(feed.outline()).toEqual(rows), MarkdownWait.coldImport);
      if (isLastTextOnly && listed > 0)
        await feed.clickAsync(".activity-toggle");
      for (let index = 0; index < feed.all(".work-open").length; index++)
        await feed.clickAsync(".work-open", index);

      expect(feed.lines().filter(t => t.endsWith("| Two tests fail.") || t.endsWith("| The build fails."))).toHaveLength(listed);
    });

  it("folds a finished task's replies that end on a step into the line the same with a period and with no text, with only the last text shown", async () => {
    const steps = [new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp)];
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true).own("Go.", 0).reply("Started.", 0);
    await feed.openAsync();
    await feed.putAsync(2, "m1", steps, MessageStatus.Completed, 1);
    await feed.putAsync(3, "m1", [...steps, SampleData.detail(2, DetailKind.Text, ".")], MessageStatus.Completed, 1);
    await feed.clickAsync(".activity-toggle");
    await feed.clickAsync(".work-open");
    const entries = feed.lines().slice(1).map(t => t.split(" | ")[1]);

    expect(feed.messageIds()).toEqual(["m0", "m1"]);
    expect(entries).toEqual([entries[0], entries[0]]);
    expect(entries).not.toContain("Lead · Empty reply");
  });

  it.each([["no text", ""], ["a period", "."]])("folds a finished task's replies that only thought and have %s into the line, and opens the line at one a search names",
    async (_, text) => {
      const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
      feed = new OtherChatsFeed()
        .set(Resources.showLastTextOnlySetting, false)
        .set(Resources.emptyRepliesSetting, ["."]).own("Go.", 0).reply("Started.", 0).claudeWake(text, 1).claudeWake(text, 2, [step]);
      await feed.openAsync();
      const listed = [feed.messageIds(), feed.lines().map(t => t.split(" · ")[0])];
      await feed.showAsync(2, text);

      expect(listed).toEqual([["m0", "m1"], [Resources.formatWorkedFor("1s")]]);
      expect(feed.all(".nol-virtual-list-row").filter(t => t.textContent.includes("Started when a background task ended."))).toHaveLength(0);
      await Wait.until(() => expect(feed.lines().slice(1).map(t => t.split(" | ")[1])).toEqual(["Ran 1 command, thought once", "Nothing to answer here."]));
      expect(feed.all(".work-entry-flashed .work-text").map(t => t.dataset["entry"]?.split(":")[0])).toEqual(["m2"]);
    });

  it("gives a finished task's reply with steps and an empty text no row of its own but the line's work, with only the last text shown, and its steps once the line opens", async () => {
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).set(Resources.showLastTextOnlySetting, true)
      .own("Go.", 0).reply("Started.", 0).claudeWake(".", 1, [step]);
    await feed.openAsync();
    const closed = [feed.messageIds(), feed.lines().map(t => t.split(" · ")[0])];
    await feed.clickAsync(".activity-toggle");
    await feed.clickAsync(".work-open");
    const opened = feed.lines().slice(1).map(t => t.split(" | ")[1]);
    await feed.clickAsync(".work-entry .work-row");

    expect(closed).toEqual([["m0", "m1"], []]);
    expect(opened).toEqual(["Ran 1 command, thought once"]);
    await Wait.until(() => expect(feed.all("nol-teamrun-work-line nol-teamrun-activity-block")).toHaveLength(1));
  });

  it.each<[string, (feed: OtherChatsFeed) => OtherChatsFeed, string, string, boolean]>([
    ["a message's line", t => t.from("Bob", "Last.", 9).reply("", 9), "nol-teamrun-work-line .work-open", ".sent-chevron", false],
    ["a closed line of two messages", t => t.from("Bob", "One.", 8).from("Alice", "Last.", 9).reply("", 9), "nol-teamrun-work-line .work-open",
      ".sent-chevron", false],
    ["an open line of two messages", t => t.from("Bob", "One.", 8).from("Alice", "Last.", 9).reply("", 9), "nol-teamrun-work-line .work-entry",
      ".sent-chevron", true],
    ["a task's line", t => t.taskWake("", 9), "nol-teamrun-work-line .work-open", ".sent-chevron", false],
    ["a session reset's line", t => t.noted("sessionReset", "Reset.", 9), ".nol-teamrun-session-reset-line", ".nol-teamrun-session-reset-text", false],
    ["a compacted session's line", t => t.noted("sessionCompacted", "Compacted.", 9), "nol-teamrun-session-compacted-line summary",
      "nol-teamrun-session-compacted-line summary", false],
    ["a settings line", t => t.noted("memberSettings", "Set.", 9), ".nol-teamrun-member-settings-line", ".nol-teamrun-member-settings-line", false],
    ["a waiting line", t => t.own("And now?", 9).noted("wentAhead", "Later replies went ahead.", 9), ".nol-teamrun-waiting-line", ".nol-teamrun-waiting-chat", false],
    ["a note of a kind this version doesn't know", t => t.own("And now?", 9).noted("laterVersion", "The lake detour is marked.", 9),
      "nol-teamrun-usage-hand-off-line p", "nol-teamrun-usage-hand-off-line p", false]
  ])("shows the whole buttons of %s when it's the last row, with a last reply's space under it", async (_, end, line, buttons, opensGroup) => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    for (let minute = 0; minute < 8; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    end(feed);
    await feed.openAsync();
    await feed.scrollToEndAsync();
    if (opensGroup) {
      await feed.clickAsync(".work-open", feed.all(".work-open").length - 1);
      await feed.scrollToEndAsync();
    }
    const shown = feed.all(buttons);
    const last = Required.of(feed.all(".last-row").at(-1));
    const room = [Number.parseFloat(getComputedStyle(last).paddingBlockEnd), feed.messageEnd(), feed.endSpace(line), feed.endSpace(buttons)];
    feed.own("Next.", 10).reply("Done.", 10);
    await feed.receiveAsync();
    await feed.scrollToEndAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Done."), MarkdownWait.coldImport);
    const reply = Required.of(feed.all("nol-teamrun-history-message.last-row").at(-1));
    const [padding, messageEnd, underLine, underButtons] = room;

    expect([shown.length > 0, last.contains(Required.of(shown.at(-1))), Math.abs(Required.of(padding) - Required.of(messageEnd)) < 1, Required.of(underLine) >= 0,
      Required.of(underButtons) >= 0]).toEqual([true, true, true, true, true]);
    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(reply).paddingBlockEnd), AppearanceFixture.measureLook("space-3"));
  });

  it("folds From lines in a row with their empty replies and the answered one into one line above the reply, and opens to every message in order", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 2).reply(".", 2).from("Alice", "Second.", 2).reply(".", 2)
      .from("Bob", "Third?", 3).reply("Yes.", 3);
    await feed.openAsync();
    await Wait.until(() => expect([feed.lines(), feed.outline()]).toEqual([["3 messages from Bob, Alice · 12:02–12:03 PM"], ["Lead | 12:03 PM | Yes."]]),
      MarkdownWait.coldImport);
    const line = Required.of(feed.all(".work-open")[0]);
    const top = line.getBoundingClientRect().top;
    const folded = line.getAttribute("aria-expanded");
    await feed.clickAsync(".work-open");
    const open = feed.lines();
    const opened = [Required.of(feed.all(".work-open")[0]).getAttribute("aria-expanded"), feed.all(".work-open")[0]?.getBoundingClientRect().top];
    await feed.clickAsync(".work-open");

    expect([folded, opened]).toEqual(["false", ["true", top]]);
    expect(open).toEqual(["3 messages from Bob, Alice · 12:02–12:03 PM", "12:02 PM | From Bob · First.", "12:02 PM | From Alice · Second.",
      "12:03 PM | From Bob · Third?"]);
    expect([feed.lines(), feed.outline()]).toEqual([["3 messages from Bob, Alice · 12:02–12:03 PM"], ["Lead | 12:03 PM | Yes."]]);
  });

  it("starts a line open with Messages from other chats on Open, and a click still folds it", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.otherChatMessagesSetting, "Open").from("Bob", "First.", 2).from("Alice", "Second?", 2).reply("Yes.", 3);
    const open = ["2 messages from Bob, Alice · 12:02 PM", "no time | From Bob · First.", "no time | From Alice · Second?"];
    await feed.openAsync();
    await Wait.until(() => expect([feed.lines(), feed.outline()]).toEqual([open, ["Lead | 12:03 PM | Yes."]]), MarkdownWait.coldImport);
    await feed.clickAsync(".work-open");
    const closed = feed.lines();
    await feed.clickAsync(".work-open");

    expect(closed).toEqual(["2 messages from Bob, Alice · 12:02 PM"]);
    expect(feed.lines()).toEqual(open);
  });

  it("opens every line as Messages from other chats changes to Open, and keeps the one opened by hand open once it's Folded again", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .from("Bob", "First.", 2).from("Alice", "Second.", 2).own("Here.", 3).from("Carol", "Third.", 4);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const byHand = ["2 messages from Bob, Alice · 12:02 PM", "no time | From Bob · First.", "no time | From Alice · Second.",
      "1 message from Carol · 12:04 PM"];
    await Wait.until(() => expect(feed.lines()).toEqual(byHand), MarkdownWait.coldImport);
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Open");
    await Wait.until(() => expect(feed.lines()).toEqual([...byHand, "no time | From Carol · Third."]));
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");

    expect(feed.lines()).toEqual(byHand);
  });

  it("shows the same view when a line is closed and opened again, with the line opened before it grew and an empty reply in it", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 1);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.lines()).toEqual(["1 message from Bob · 12:01 PM", "no time | From Bob · First."]), MarkdownWait.coldImport);
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();
    feed.reply(".", 2);
    await feed.receiveAsync();
    const open = [["2 messages from Bob, Alice · 12:01–12:02 PM", "12:01 PM | From Bob · First.", "12:02 PM | From Alice · Second."], ["2 messages from Bob, Alice | 12:01–12:02 PM | check"]];
    const shown = (): (readonly string[])[] => [feed.lines(), feed.rows()];
    await Wait.until(() => expect(shown()).toEqual(open), MarkdownWait.coldImport);
    await feed.clickAsync(".work-open");
    const closed = shown();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(shown()).toEqual(open), MarkdownWait.coldImport);

    expect(closed).toEqual([["2 messages from Bob, Alice · 12:01–12:02 PM"], ["2 messages from Bob, Alice | 12:01–12:02 PM | check"]]);
  });

  it.each([10, 0])("keeps two messages from other chats ten minutes apart, with only quiet work between them, on one line with Group messages within at %i", async minutes => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.groupMinutesSetting, minutes).from("Bob", "First.", 1).replyWith(SendSteps.sent(0, "Dan"), 1).from("Alice", "Second.", 11);
    await feed.openAsync();
    const lines = feed.lines();

    expect([lines.length, feed.messageIds()]).toEqual([1, []]);
    expect([Required.of(lines[0]).startsWith("2 messages from Bob, Alice · 1 sent · "), Required.of(lines[0]).endsWith("–12:11 PM")]).toEqual([true, true]);
  });

  it("splits lines at a reply that leaves them, folds the answered message into the line above its reply, and keeps them under an old saved off value of the removed grouping setting", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .from("Bob", "First.", 1).from("Alice", "Second?", 2).reply("Yes.", 2).from("Bob", "Third.", 3).from("Alice", "Fourth.", 4);
    await feed.openAsync();
    await Wait.until(() => expect([feed.lines(), feed.outline()]).toEqual([["2 messages from Bob, Alice · 12:01–12:02 PM",
      "2 messages from Bob, Alice · 12:03–12:04 PM"],
      ["Lead | 12:02 PM | Yes."]]), MarkdownWait.coldImport);
    feed.set("teamrun.groupOtherChatMessages", false);
    await feed.view.settleAsync();

    expect(feed.lines()).toEqual(["2 messages from Bob, Alice · 12:01–12:02 PM", "2 messages from Bob, Alice · 12:03–12:04 PM"]);
  });

  it("keeps the gap under an opened line what it is under its folded line, and every line head's height", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).from("Bob", "First.", 2).reply("Yes.", 2).from("Alice", "Second.", 3);
    await feed.openAsync();
    const boxes = (selector: string): DOMRect[] => feed.all(selector).map(t => t.getBoundingClientRect());
    const [lines, heads] = [boxes("nol-teamrun-work-line"), boxes(".work-open")];
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-entry")).toHaveLength(1), MarkdownWait.coldImport);
    const [openLines, openHeads] = [boxes("nol-teamrun-work-line"), boxes(".work-open")];

    AppearanceFixture.expectPixels(Required.of(openHeads[1]).top - Required.of(openLines[0]).bottom, Required.of(heads[1]).top - Required.of(lines[0]).bottom);
    AppearanceFixture.expectPixels(Required.of(openHeads[0]).top, Required.of(heads[0]).top);
    for (const index of [0, 1])
      AppearanceFixture.expectPixels(Required.of(openHeads[index]).height, Required.of(heads[index]).height);
  });

  it("names the answering teammate on each of its replies between the lines, and after another teammate, the person or a long pause", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .from("Bob", "a", 0).reply("A", 0).from("Alice", "b", 1).reply("B", 1).from("Bob", "c", 2).from("Alice", "d", 2).reply("D", 2)
      .from("Bob", "e", 3).reply("E", 3, "Dana").from("Bob", "f", 4).reply("F", 4, "Dana").own("g", 5).reply("G", 5, "Dana")
      .from("Bob", "h", 30).reply("H", 30, "Dana");
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("| H"), MarkdownWait.coldImport);
    const names = feed.all("nol-teamrun-history-message:not([data-message-id=m11])").map(t => t.querySelector(".nol-message-author")?.textContent ?? null);

    expect(names).toEqual(["Lead", "Lead", "Lead", "Dana", "Dana", "Dana", "Dana"]);
  });

  it("stands the person's message as far below a line whether or not the reply above the line read a message in between", async () => {
    const steps = [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, OtherChatsFeed.at(3))];
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Go.", 0).reply("First.", 0).from("Bob", "More?", 2).replyWith(steps, 2).own("Thanks.", 3)
      .reply("Welcome.", 3).from("Bob", "And now?", 4).replyWith(steps, 4).steer("Keep it short.", 4, "m5").own("Thanks again.", 5);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("nol-teamrun-history-message[data-message-id=m9]")).toHaveLength(1), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const rows = ["m4", "m9"].map(t => Required.of(feed.all(`nol-teamrun-history-message[data-message-id=${t}]`)[0]));
    const lines = feed.all("nol-teamrun-work-line");
    const spaces = rows.map((t, index) => Required.of(t.querySelector(".nol-message-content")).getBoundingClientRect().top
      - Required.of(lines[index]).getBoundingClientRect().bottom);

    expect(lines).toHaveLength(2);
    expect(Required.of(spaces[0])).toBeGreaterThan(0);
    AppearanceFixture.expectPixels(Required.of(spaces[1]), Required.of(spaces[0]));
  });

  it("sets the first text of a reply joined to a line its message text gap under the line's words, and gives a reply to the person after a later line no row of its own",
    async () => {
    const steps = [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, OtherChatsFeed.at(3)),
      SampleData.detail(1, DetailKind.Text, "Second.")];
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Go.", 0).reply("First.", 0).from("Bob", "More?", 2).reply("Third.", 2).from("Carol", "Also?", 3)
      .put(5, "m0", steps, MessageStatus.Completed, 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Second."), MarkdownWait.coldImport);
    const after = Required.of(feed.all("nol-teamrun-history-message.after-work")[0]);
    const later = Required.of(feed.all("nol-teamrun-history-message[data-message-id=m5]")[0]);

    const words = Required.of(feed.all("nol-teamrun-work-line .sent-toggle")[0]);
    const text = Required.of(after.querySelector<HTMLElement>(".nol-markdown-view p"));
    const gap = MessageGlyphs.textGapOf(Required.of(after.querySelector(".nol-message-content")));
    const names = [...after.querySelectorAll(".nol-message-author")].filter(t => t.checkVisibility());

    expect([after.classList.contains("in-work-line"), names.length]).toEqual([true, 0]);
    expect(Math.abs(MessageGlyphs.capsTopOf(text) - MessageGlyphs.capsBottomOf(words) - gap)).toBeLessThan(1);
    expect([later.classList.contains("in-work-line"), later.querySelector(".nol-message-header")?.checkVisibility()]).toEqual([true, false]);
    expect(feed.all("nol-teamrun-work-line .work-time").at(-1)?.textContent).toContain("12:03 PM");
  });

  it.each([
    new FooterTimeCase(12, "h:mm a", "12:55 PM"),
    new FooterTimeCase(13, "h:mm a", "12:55 PM"),
    new FooterTimeCase(18, "h:mm a", "12:55 PM"),
    new FooterTimeCase(12, "HH:mm:ss", "12:55:00–12:55:01"),
    new FooterTimeCase(13, "HH:mm:ss", "12:55:00–12:55:01"),
    new FooterTimeCase(18, "h:mm:ss a", "12:55:00–12:55:01 PM")
  ])("shows the time $shown of a reply to the person after another chat's line whole at the end of the line's words, with Message text size $size",
    async ({ size, format, shown }) => {
    const steps = [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, OtherChatsFeed.at(55)),
      SampleData.detail(1, DetailKind.Text, "Third.")];
    feed = new OtherChatsFeed("600px").set(Resources.showLastTextOnlySetting, false).set(Resources.timeFormatSetting, format)
      .own("Go.", 55).reply("First.", 55).from("Bob", "More?", 55).put(3, "m0", steps, MessageStatus.Completed, 55);
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Third."), MarkdownWait.coldImport);
    const history = feed.view.element().getBoundingClientRect();
    const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
    const label = Required.of(line.querySelector<HTMLElement>(".work-time"));
    const words = Required.of(line.querySelector<HTMLElement>(".sent-toggle")).getBoundingClientRect();
    const time = label.getBoundingClientRect();
    const look = getComputedStyle(label);
    const range = document.createRange();
    range.selectNodeContents(label);

    expect([label.textContent?.trim(), look.visibility, new Set([...range.getClientRects()].map(t => Math.round(t.top))).size]).toEqual([`· ${shown}`, "visible", 1]);
    expect(label.scrollWidth).toBeLessThanOrEqual(Math.ceil(time.width));
    expect(time.right).toBeLessThanOrEqual(history.right);
    expect(time.left >= words.right - 1 || time.top >= words.bottom - 1).toBe(true);
  });

  it("keeps one column of times and one of texts for every message an opened line lists, wherever its sender's name ends, and says no time that the line says", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["."]).from("Bob", "a", 2).reply(".", 2).own("b", 3)
      .from("Alexandria", "c", 4).reply(".", 4).from("Al", "d", 10).reply("Yes", 10);
    await feed.openAsync();
    for (let index = 0; index < feed.all(".work-open").length; index++)
      await feed.clickAsync(".work-open", index);
    const lefts = (line: Element, selector: string): number[] => [...line.querySelectorAll(selector)].map(t => t.getBoundingClientRect().left);
    const lines = feed.all("nol-teamrun-work-line");

    expect(lines.map(t => [lefts(t, ".work-stamp").length, lefts(t, ".work-said").length])).toEqual([[0, 1], [2, 2]]);
    for (const line of lines) {
      for (const selector of [".work-stamp", ".work-said"])
        for (const left of lefts(line, selector))
          AppearanceFixture.expectPixels(left, Required.of(lefts(line, selector)[0]));
      AppearanceFixture.expectPixels(Required.of([...lefts(line, ".work-stamp"), ...lefts(line, ".work-said")][0]) - Required.of(lefts(line, ".work-entries")[0]), AppearanceFixture.measureLook("space-3"));
    }
  });

  it.each(["13.75rem", "24rem", "60rem"])("cuts long sender names before their line's time and wraps them beside each message's time, with none covered or cut, in a chat %s wide",
    async width => {
      feed = new OtherChatsFeed(width, "Coordination-of-the-release-notes and every page they name")
        .set(Resources.showLastTextOnlySetting, false)
        .from("Bartholomew-Featherstonehaugh-Cholmondeley", "a", 2)
        .reply("", 2).own("b", 3).from("Alexandria of the second platform team", "c", 658).reply("", 658)
        .from("Bartholomew-Featherstonehaugh-Cholmondeley", "d", 719).reply("Yes.", 719);
      await feed.openAsync();
      const folded = feed.crowded();
      for (let index = 0; index < feed.all(".work-open").length; index++)
        await feed.clickAsync(".work-open", index);

      expect([feed.all(".work-time").length, feed.all(".work-stamp").length]).toEqual([2, 2]);
      expect([folded, feed.crowded()]).toEqual([[], []]);
      expect(new Set(feed.all(".work-entry:has(.work-stamp) .work-said").map(t => Math.round(t.getBoundingClientRect().left))).size).toBe(1);
    });

  it("opens the line a search hit's message is folded in, and marks the message that an empty reply a hit names answers", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First word.", 1).reply("ok", 1)
      .from("Alice", "Second.", 2).own("Third.", 3);
    await feed.openAsync();
    const at = feed.messageAt(0).createdAt;
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "ok", at, 1), "ok");
    await Wait.until(() => expect([feed.lines(), feed.rows()]).toEqual([["2 messages from Bob, Alice · 12:01–12:02 PM", "12:01 PM | From Bob · First word.",
      "12:02 PM | From Alice · Second."],
      ["2 messages from Bob, Alice | 12:01–12:02 PM | check", "no name | no time | Third."]]),
    MarkdownWait.coldImport);
    await Wait.until(() => expect(feed.all(".work-entry-flashed .work-text").map(t => t.textContent.trim())).toEqual(["From Bob · First word."]));
    await feed.clickAsync(".work-open");
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m0", "First word.", at, 0), "first word");

    await Wait.until(() => expect(feed.lines()[1]).toBe("12:01 PM | From Bob · First word."), MarkdownWait.coldImport);
    expect(feed.all(".work-entry-flashed .work-text").map(t => t.textContent.trim())).toEqual(["From Bob · First word."]);
  });

  it("opens the line a search hit's message is folded in, and marks the message", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).from("Bob", "First.", 1).from("Alice", "Second?", 2).reply("Yes.", 2);
    await feed.openAsync();
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "Second?", feed.messageAt(1).createdAt, 1), "second");

    await Wait.until(() => expect([feed.lines(), feed.outline()]).toEqual([["2 messages from Bob, Alice · 12:01–12:02 PM", "12:01 PM | From Bob · First.",
      "12:02 PM | From Alice · Second?"], ["Lead | 12:02 PM | Yes."]]), MarkdownWait.coldImport);
    expect(feed.all(".work-entry-flashed .work-text").map(t => t.textContent.trim())).toEqual(["From Alice · Second?"]);
  });

  it("gives a finished task's wake that carries a note a wake line of its own, outside every line", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Run the tests.", 0).woken([], 1, ["The reply was stopped."],
      { wakeTask: { kind: "command", name: "Run the tests", ending: "exited with code 0", text: "3 passed" } });
    await feed.openAsync();

    await Wait.until(() => expect(feed.all("nol-teamrun-wake-line").map(t => t.textContent.includes("Run the tests"))).toEqual([true]), MarkdownWait.coldImport);
    expect(feed.all("nol-teamrun-work-line")).toHaveLength(0);
  });

  it("flashes only the reply a search hit names among the replies of a wake that carries a note", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Ask the team.", 0).woken(["Bob", "Carol"], 1, ["The reply was stopped."]);
    await feed.openAsync();
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", "Carol answers.", feed.messageAt(1).createdAt, 1), "carol answers");

    await Wait.until(() => expect(feed.all("nol-teamrun-reply-line").map(t => t.classList.contains("nol-teamrun-reply-line-flashing"))).toEqual([false, true]),
      MarkdownWait.coldImport);
  });

  it("shows a reply with no text that answers no message, with no check on the line above it", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).from("Bob", "First.", 1).unasked("", 2);
    await feed.openAsync();

    expect([feed.messageIds(), feed.all(".empty-reply").length]).toEqual([["m1"], 0]);
  });

  it("keeps the row a reader is on where it was as each setting changes how the messages above it show", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]);
    for (let minute = 0; minute < 6; minute++)
      feed.from("Bob", "First.", minute).reply(".", minute).from("Alice", "Second?", minute).reply("Yes.", minute);
    feed.own("Here.", 10).reply("A long answer. ".repeat(400), 10);
    await feed.openAsync();
    await feed.scrollToAsync("m24");
    const before = feed.topOf("m24");
    const tops: number[] = [];
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Open");
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.emptyRepliesSetting, []);
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.emptyRepliesSetting, ["."]);
    tops.push(feed.topOf("m24"));
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");
    tops.push(feed.topOf("m24"));

    expect(Math.abs(before)).toBeLessThan(1);
    expect(tops.filter(t => Math.abs(t - before) >= 1)).toEqual([]);
  });

  it("keeps the rows under an open message's text in place, not the text, when the messages from other chats fold while a reader is in the text", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.otherChatMessagesSetting, "Open").own("First?", 0).reply("Yes.", 0).own("Second?", 0).reply("Yes.", 0).own("Third?", 0).reply("Yes.", 0)
      .fromWithNote("Alice", "A long message. ".repeat(60), "Alice's message was cut.", 1)
      .own("Here.", 2).reply("Yes.", 2);
    for (let minute = 3; minute < 12; minute++)
      feed.own("More?", minute).reply("Yes.", minute);
    await feed.openAsync();
    await feed.scrollToAsync("m5");
    await feed.readAsync("nol-teamrun-reply-line .sent-text", 0, 20);
    const before = [feed.all("nol-teamrun-reply-line .sent-text").length, feed.placeOf("nol-teamrun-reply-line .sent-text"), feed.topOf("m7")];
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");

    expect([before[0], Required.of(before[1]) < 0]).toEqual([1, true]);
    expect(Math.abs(feed.topOf("m7") - Required.of(before[2]))).toBeLessThan(1);
    expect(feed.all("nol-teamrun-reply-line .sent-text")).toHaveLength(0);
  });

  it("keeps the words a reader is on in a long answer, under its name, where they were as the empty replies above it come and go", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First?", 1).reply("Yes.", 1).from("Bob", "Second.", 2).reply(".", 2)
      .from("Alice", "Third?", 2).reply("A long answer. ".repeat(400), 2).own("Fourth.", 3).reply("Another long answer. ".repeat(300), 3);
    await feed.openAsync();
    await feed.scrollToAsync("m5", 300);
    const before = feed.textTopOf("m5");
    await feed.changeAsync(Resources.emptyRepliesSetting, []);
    const shown = [feed.textTopOf("m5"), feed.all("[data-message-id=m5] .nol-message-author").length];
    await feed.changeAsync(Resources.emptyRepliesSetting, ["."]);
    const folded = [feed.textTopOf("m5"), feed.all("[data-message-id=m5] .nol-message-author").length];

    expect(before).toBeLessThan(-200);
    expect([shown[1], folded[1]]).toEqual([1, 1]);
    expect(Math.abs(Required.of(shown[0]) - before)).toBeLessThan(0.5);
    expect(Math.abs(Required.of(folded[0]) - before)).toBeLessThan(0.5);
  });

  it("never groups a message with a note under it, so the note always shows", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .from("Bob", "First.", 1).fromWithNote("Alice", "Second.", "Alice's message was cut.", 1).from("Bob", "Third.", 2);
    await feed.openAsync();

    expect([feed.lines(), feed.outline()]).toEqual([["1 message from Bob · 12:01 PM", "1 message from Bob · 12:02 PM"], ["From Alice | 12:01 PM"]]);
    expect(feed.all("nol-teamrun-work-line, nol-teamrun-reply-line").map(t => t.localName))
      .toEqual(["nol-teamrun-work-line", "nol-teamrun-reply-line", "nol-teamrun-work-line"]);
    expect(feed.all("nol-teamrun-reply-line")[0]?.textContent).toContain("Alice's message was cut.");
  });

  it("never folds a message that brings two replies back with a note, so why no reply started always shows", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).woken(["Bob", "Alice"], 1, ["The chain stopped after 10 hand-offs."]);
    await feed.openAsync();

    expect(feed.outline()).toEqual(["From Bob | 12:01 PM", "From Alice | 12:01 PM"]);
    expect(feed.all(".reply-note").map(t => t.textContent)).toEqual(["The chain stopped after 10 hand-offs."]);
  });

  it.each(["", "ok"])("shows one check on the line a task's wake joins for the empty reply \"%s\" to its own wake, and the next reply's name", async text => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).own("Go.", 0).replyWithStep("Started.", 0)
      .taskWake(text, 1, "m1").from("Bob", "First?", 2).reply("Yes.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.rows().at(-1)).toBe("Lead | 12:02 PM | Yes."), MarkdownWait.coldImport);
    const listed = feed.rows();
    const checks = feed.all(".empty-reply").length;
    await feed.clickAsync(".work-open");

    expect([listed, checks]).toEqual([["no name | no time | Go.", "Lead | 12:00 PM | Started.", "1 message from Bob | 12:01–12:02 PM | check",
      "Lead | 12:02 PM | Yes."], 1]);
    expect([feed.rows(), feed.unlabelled()]).toEqual([listed, []]);
    expect(feed.lines().slice(1).map(t => t.split(" | ")[1])).toEqual(["Run the tests", "From Bob · First?"]);
  });

  it("opens the line at the empty reply to a task a search hit names, with no row of its own, and keeps a task's reply with words as before", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).own("Go.", 0).taskWake("ok", 1).taskWake("Passed.", 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.messageIds()).toEqual(["m0", "m4"]));
    await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m2", "ok", feed.messageAt(2).createdAt, 2), "ok");

    await Wait.until(() => expect(feed.all(".work-open").map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]));
    expect([feed.messageIds(), feed.all(".work-entry-flashed .work-text").map(t => t.dataset["entry"]?.split(":")[0])]).toEqual([["m0", "m4"], ["m2"]]);
  });

  it("names each row of the feed by its first line shown, with a line closed and open", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).from("Bob", "First.", 1).woken(["Alice", "Carol"], 2).reply("Yes.", 2);
    await feed.openAsync();
    const closed = [feed.lines().length, feed.unlabelled()];
    await feed.clickAsync(".work-open");

    expect(closed).toEqual([1, []]);
    expect([feed.lines().length, feed.unlabelled()]).toEqual([4, []]);
  });

  it("opens the group of the empty reply a search hit names and marks the message it answers there, for a single message and in a group already open", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).reply("ok", 1).own("Next.", 2)
      .from("Bob", "Second.", 3).reply("ok", 3).from("Alice", "Third.", 4);
    await feed.openAsync();
    await feed.clickAsync(".work-open", 1);
    for (const [id, text] of [[1, "From Bob · First."], [4, "From Bob · Second."]] as const) {
      await feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", `m${id}`, "ok", feed.messageAt(id).createdAt, id), "ok");
      await Wait.until(() => expect(feed.all(".work-entry-flashed .work-text").map(t => t.textContent.trim())).toEqual([text]));
    }

    expect(feed.messageIds()).toEqual(["m2"]);
    expect(feed.all(".work-open").map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
  });

  it.each([
    ["an error", [SampleData.detail(0, DetailKind.Text, "ok"), SampleData.detail(1, DetailKind.Error, "The provider stopped.")], MessageStatus.Completed,
      "The provider stopped.", true],
    ["a failure", [SampleData.detail(0, DetailKind.Text, "ok")], MessageStatus.Failed, "Failed", true]
  ])("shows a reply whose only words are an empty text when it also has %s", async (_, details, status, shown, isTextShown) => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).replyWith(details, 1, status);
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
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).replyWith(details, 1);
    await feed.openAsync();

    await Wait.until(() => expect([feed.outline(), feed.messageIds(), feed.lines().map(t => t.startsWith("1 message from Bob · "))]).toEqual([[], [], [true]]));
  });

  it("keeps a reply that only changed files on the line, and reaches its files from the opened line", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .from("Bob", "First.", 1).replyWith([new MessageDetail(0, DetailKind.FileChange, "Edit: a.ts",
      { tool: "Edit", title: "Edited a.ts", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, SampleData.timestamp)], 1);
    await feed.openAsync();
    await Wait.until(() => expect([feed.outline(), feed.messageIds(), feed.lines().map(t => t.startsWith("1 message from Bob · "))]).toEqual([[], [], [true]]));
    await feed.clickAsync(".work-open");

    await Wait.until(() => expect(feed.all(".nol-virtual-list-row").map(t => t.textContent).join()).toContain("a.ts"), MarkdownWait.coldImport);
  });

  it("shows a reply whose only words are an empty text when it asked for an approval", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["ok"]).from("Bob", "First.", 1).reply("ok", 1);
    const asked = new Approval("ap1", "m1", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    feed.context.answer(MethodName.ApprovalList, () => [asked.toJson()]);
    await feed.openAsync();

    await Wait.until(() => expect(feed.all("[data-message-id=m1]")[0]?.textContent).toContain("Approve"), MarkdownWait.coldImport);
    expect(feed.outline().at(-1)?.split(" | ")).toContain("ok");
    expect(feed.all(".empty-reply")).toHaveLength(0);
  });

  it("keeps an opened line open as a message joins it, and a line its check opened as a message joins it", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 1);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.lines()).toEqual(["1 message from Bob · 12:01 PM", "no time | From Bob · First."]), MarkdownWait.coldImport);
    feed.from("Alice", "Second.", 2);
    await feed.receiveAsync();
    const opened = feed.lines();
    feed.own("Third.", 3);
    await feed.receiveAsync();
    feed.from("Bob", "Fourth.", 4);
    await feed.receiveAsync();
    feed.reply(".", 4);
    await feed.receiveAsync();
    await feed.clickAsync(".empty-reply");
    feed.from("Alice", "Fifth.", 5);
    await feed.receiveAsync();

    expect(opened).toEqual(["2 messages from Bob, Alice · 12:01–12:02 PM", "12:01 PM | From Bob · First.", "12:02 PM | From Alice · Second."]);
    await Wait.until(() => expect([feed.lines().slice(3), feed.rows().slice(1)]).toEqual([["2 messages from Bob, Alice · 12:04–12:05 PM",
      "12:04 PM | From Bob · Fourth.", "12:05 PM | From Alice · Fifth."],
      ["no name | no time | Third.", "2 messages from Bob, Alice | 12:04–12:05 PM | check"]]), MarkdownWait.coldImport);
  });

  it("keeps the lines above in place as the last line opens under replies whose sent messages and failed sends stay on their rows", async () => {
    const sent = [SampleData.detail(0, DetailKind.Note, "The session was reset."), ...SendSteps.sent(1, "Dan"),
      SendSteps.call(3, "teamrun_send_message", { chat_id: "c9", text: "Hi." }),
      new MessageDetail(4, DetailKind.Note, "No chat c9.", { toolUseId: "tu-3", isError: true }, SampleData.timestamp)];
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["."]).from("Bob", "One.", 1).thought("", 1, sent).from("Bob", "Two.", 2).thought("", 2, sent)
      .from("Bob", "Three.", 3).reply(".", 3).from("Alice", "Four.", 4).reply("Yes.", 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().at(-1)).toContain("Yes."), MarkdownWait.coldImport);
    const heads = (): number[] => feed.all(".work-open").map(t => t.getBoundingClientRect().top);
    const closed = heads();
    await feed.clickAsync(".work-open", 2);

    expect([feed.messageIds(), feed.lines(), feed.all(".reply-error-text").map(t => t.textContent.trim())]).toEqual([["m1", "m3", "m7"],
      ["1 message from Bob · 12:01 PM", "1 message from Bob · worked for 1s · 12:02 PM", "2 messages from Bob, Alice · 12:03–12:04 PM",
        "12:03 PM | From Bob · Three.",
        "12:04 PM | From Alice · Four."], ["Couldn't send a message", "Couldn't send a message"]]);
    heads().forEach((t, index) => AppearanceFixture.expectPixels(t, Required.of(closed[index])));
  });

  it("lists no row for an empty reply in an opened line, and its check closes the line again", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.emptyRepliesSetting, ["."]).from("Bob", "First.", 1).reply(".", 1).woken(["Bob", "Alice"], 2).reply("Yes.", 2);
    const rows = ["3 messages from Bob, Alice | 12:01–12:02 PM | check", "Lead | 12:02 PM | Yes."];
    await feed.openAsync();
    await Wait.until(() => expect(feed.rows()).toEqual(rows), MarkdownWait.coldImport);
    await feed.clickAsync(".work-open");
    const open = [feed.lines(), feed.rows()];
    await feed.clickAsync(".empty-reply");

    expect(open).toEqual([["3 messages from Bob, Alice · 12:01–12:02 PM", "12:01 PM | From Bob · First.",
      "12:02 PM | From Bob · Bob answers.", "12:02 PM | From Alice · Alice answers."], rows]);
    expect([feed.lines(), feed.rows()]).toEqual([["3 messages from Bob, Alice · 12:01–12:02 PM"], rows]);
  });

  it("joins messages read later, and the empty reply between them, to the line they belong to", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]).holdEarlier();
    for (let index = 0; index < 98; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).reply(".", 2).from("Bob", "Third.", 3);
    for (let index = 0; index < 48; index++)
      feed.own("After.", 4);
    feed.view.element().style.height = "6000px";
    await feed.openAsync();
    await Wait.until(() => expect([feed.lines(), feed.outline()[0]]).toEqual([["1 message from Bob · 12:03 PM"], "no name | no time | After."]),
      MarkdownWait.coldImport);
    await feed.readEarlierAsync();

    await Wait.until(() => expect(feed.lines()).toEqual(["3 messages from Bob, Alice · 12:01–12:03 PM"]));
  });

});
