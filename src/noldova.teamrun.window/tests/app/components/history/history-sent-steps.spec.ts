/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SentStepsCase } from "../../../fixtures/sent-steps-case.fixture";
import { TextShownCase } from "../../../fixtures/text-shown-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's steps that sent a message", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const listed = new MessageDetail(0, DetailKind.Command, "> ls\nsrc", { tool: "Bash" }, SampleData.timestamp);
  const result = JSON.stringify(SendSteps.result("c2", [], []).toJson());
  const call = SendSteps.call(2, "teamrun_send_message", { chat_id: "c2", text: "Please check it." });
  const sent = [call, SendSteps.answer(3, 2, result)];
  const refused = [call, new MessageDetail(3, DetailKind.Note, "Denied by the TeamRun user.", { toolUseId: "tu-2", isError: true, denied: true },
    SampleData.timestamp)];
  const failed = [call, new MessageDetail(3, DetailKind.Note, "No chat c2.", { toolUseId: "tu-2", isError: true },
    SampleData.timestamp)];
  const toggles = ".activity-toggle, .run-toggle";
  const summaries = ".run-toggle .run-text, .activity-toggle .name-text";
  const toTeammate = "To a teammate · Please check it.";
  const workedAndSent = `${Resources.formatWorkedFor("1s")} · 1 message to a teammate`;
  let feed: OtherChatsFeed;

  const calls = (): string[] => feed.all(".calls > li").map(t => t.querySelector(".call-title")?.getAttribute("title") ?? t.textContent.trim());

  const openStepsAsync = async (isLastTextOnly: boolean): Promise<void> => {
    if (isLastTextOnly)
      await feed.clickAsync(".activity-toggle");
    await feed.clickAsync(".run-toggle");
  };

  beforeEach(() => {
    feed = new OtherChatsFeed().own("Send it on.", 0);
  });

  afterEach(() => feed.release());

  describe.each([new TextShownCase("every step folded", false), new TextShownCase("only the last text shown", true)])("with $name", ({ isLastTextOnly }) => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, isLastTextOnly));

    it("counts a reply's send with its other steps and lists it as a step to the teammate", async () => {
      feed.put(1, "m0", [listed, ...sent, SampleData.detail(4, DetailKind.Text, "Sent.")], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(toggles)).toHaveLength(1));
      const summary = feed.shownTexts(summaries);
      await openStepsAsync(isLastTextOnly);
      await Wait.until(() => expect(calls()).toEqual(["Ran a command", toTeammate]));

      expect(summary).toEqual([isLastTextOnly ? workedAndSent : "Ran 1 command, sent 1 message to a teammate"]);
      expect(feed.all("nol-teamrun-activity-block")[0]?.textContent).not.toContain("send_message");
    });

    it("lists a reply that only sent a message as one step to the teammate", async () => {
      feed.put(1, "m0", [...sent, SampleData.detail(4, DetailKind.Text, "Sent.")], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(isLastTextOnly ? toggles : ".run-note")).toHaveLength(1));
      const summary = feed.shownTexts(isLastTextOnly ? summaries : ".run-note");
      if (isLastTextOnly)
        await feed.clickAsync(".activity-toggle");

      await Wait.until(() => expect(feed.shownTexts(".run-note")).toEqual([toTeammate]));
      expect(calls()).toEqual([]);
      expect(summary).toEqual([isLastTextOnly ? workedAndSent : toTeammate]);
    });

    it.each([new SentStepsCase("refused", refused), new SentStepsCase("failed", failed)])("keeps a send that was $name as a step", async ({ details }) => {
      feed.put(1, "m0", [...details, SampleData.detail(4, DetailKind.Text, "It didn't go.")], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(toggles)).toHaveLength(1));
      await openStepsAsync(isLastTextOnly);

      await Wait.until(() => expect(feed.all(".calls > li")).toHaveLength(1));
      expect(calls()).not.toEqual([toTeammate]);
    });

    it("counts a send above the live line once the next step runs, moves nothing above it, and keeps the line that says the teammate works", async () => {
      for (let minute = 0; minute < 8; minute++)
        feed.reply("A long answer. ".repeat(60), 0).own("Go.", 0);
      feed.put(17, "m16", [listed, call], running, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".activity-step-title")).toHaveLength(1));
      await feed.scrollToEndAsync();
      const working = ".activity-text, .activity-label";
      const before = [feed.all(working).length, feed.all(".running-dot").length];
      const parts = [new WatchedPart("message", () => feed.all("[data-message-id=m16]")[0]),
        ...isLastTextOnly ? [] : [new WatchedPart("line", () => feed.all(working).at(-1))]];
      const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(17, "m16", [listed, ...sent], running, 0));
      const after = [feed.all(working).length, feed.all(".running-dot").length];
      const summary = feed.shownTexts(summaries).at(-1);
      await feed.putAsync(17, "m16", [listed, ...sent, new MessageDetail(4, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b4" },
        SampleData.timestamp)], running, 0);

      const shown = isLastTextOnly ? 0 : 1;

      expect([before, after, summary]).toEqual([[shown, 1], [shown, 1],
        isLastTextOnly ? `${Resources.formatWorkingFor("1s")} · 1 message to a teammate` : "Ran a command"]);
      expect(shifts).toEqual(parts.map(t => `${t.name} 0 px`));
      expect(feed.all(".activity-step")).toHaveLength(1);
      if (isLastTextOnly)
        return;
      expect(feed.shownTexts(summaries).at(-1)).toBe("Ran 1 command, sent 1 message to a teammate");
      await feed.clickAsync(".run-toggle");
      await Wait.until(() => expect(calls()).toEqual(["Ran a command", toTeammate]));
    });
  });

  it("keeps the title of a thought in its open row once the send after it joins it as its step to the teammate", async () => {
    const thought = SampleData.detail(0, DetailKind.Reasoning, "First idea.\n\nSecond idea.");
    feed.set(Resources.showLastTextOnlySetting, false).put(1, "m0", [thought, call], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect([feed.shownTexts(".run-toggle .run-text"), feed.shownTexts(".activity-step-title")])
      .toEqual([["First idea."], ["Sending a message"]]));
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(1, "m0", [thought, ...sent,
      new MessageDetail(4, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b4" }, SampleData.timestamp)],
      running, 0);

    await Wait.until(() => expect([calls()[0], calls()[1]?.endsWith("Please check it."), calls().length]).toEqual(["First idea.", true, 2]));
    expect(feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
  });

  describe("with only the last text shown", () => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, true));

    it("still opens the texts written before a send, beside the send's step", async () => {
      feed.put(1, "m0", [SampleData.detail(0, DetailKind.Text, "Sending it on."), ...sent, SampleData.detail(4, DetailKind.Text, "Sent.")], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view")).toEqual(["Send it on.", "Sent."]), MarkdownWait.coldImport);
      await feed.clickAsync(".activity-toggle");

      await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view")).toEqual(["Send it on.", "Sending it on.", "Sent."]), MarkdownWait.coldImport);
      await Wait.until(() => expect(feed.shownTexts(".run-note")).toEqual([toTeammate]));
    });

    it("says no last step under a reply that ended with a sent message, and shows the failed send that ended one as an error instead", async () => {
      feed.put(1, "m0", [listed, ...sent], ended, 0).own("Again.", 1).put(3, "m2", [listed, ...failed], ended, 1);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".reply-error-text")).toHaveLength(1));
      const outcomes = feed.all("p.activity-label, .reply-error-text").map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]);

      expect([outcomes, feed.all("p.activity-label"), feed.shownTexts(summaries)]).toEqual([["m3"], [], [workedAndSent, Resources.formatWorkedFor("1s")]]);
    });

    it.each([
      new SentStepsCase("a step", [listed], [`${Resources.formatWorkedFor("2s")} · 1 message to a teammate`]),
      new SentStepsCase("a text before its send", [SampleData.detail(0, DetailKind.Text, "Sending it on."), ...sent], [`${Resources.formatWorkedFor("2s")} · 2 messages to a teammate`]),
      new SentStepsCase("only a send", sent, [`${Resources.formatWorkedFor("2s")} · 2 messages to a teammate`])
    ])("names the joined replies' work once, on the name row they share, when the earlier reply has $name", async ({ details, work }) => {
      feed.put(1, "m0", [...details, SampleData.detail(5, DetailKind.Text, "First.")], ended, 0)
        .put(2, "m1", [WorkingGroup.woke, ...sent, SampleData.detail(4, DetailKind.Text, "Second.")], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view")).toContain("Second."), MarkdownWait.coldImport);

      expect([feed.shownTexts(summaries), feed.all(".activity-toggle").length]).toEqual([work, 1]);
    });

    it.each([
      new SentStepsCase("a text", [SampleData.detail(4, DetailKind.Text, "Sending it on.")], ["Sending it on."]),
      new SentStepsCase("an answer sent back to its chat", [new MessageDetail(4, DetailKind.Text, "Sending it on.",
        { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp)], [])
    ])("joins a group's first reply that ended with $name while the reader was scrolled up with the next under one name row, which shows a last text it keeps "
      + "as it ends and its folded text once it opens", async ({ details, work: folded }) => {
      for (let minute = 0; minute < 8; minute++)
        feed.reply("A long answer. ".repeat(60), 0).own("Go.", 0);
      feed.put(17, "m16", sent, running, 0).put(18, "m17", [WorkingGroup.woke, ...sent], running, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".activity-toggle")).toHaveLength(1));
      await feed.scrollToEndAsync();
      await feed.scrollByAsync(-250);
      await feed.putAsync(17, "m16", [...sent, SampleData.detail(4, DetailKind.Text, "Sending")], running, 0);
      await feed.putAsync(17, "m16", [...sent, ...details], ended, 0);
      await feed.putAsync(18, "m17", [WorkingGroup.woke, ...sent, SampleData.detail(4, DetailKind.Text, "Second.")], ended, 0);
      await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view")).toContain("Second."), MarkdownWait.coldImport);

      const row = feed.outline().slice(-3);
      const work = feed.shownTexts(summaries).slice(-2);
      await feed.clickAsync(".activity-toggle", feed.all(".activity-toggle").length - 1);

      await Wait.until(() => expect(feed.shownTexts("[data-message-id=m17] .nol-markdown-view")).toEqual(folded),
        MarkdownWait.coldImport);
      expect([row, work]).toEqual([["no name | no time | Go.", ["Lead | 12:00 PM", ...folded].join(" | "), "no name | no time | Second."],
        [`${Resources.formatWorkedFor("2s")} · 2 messages to a teammate`]]);
    });
  });
});
