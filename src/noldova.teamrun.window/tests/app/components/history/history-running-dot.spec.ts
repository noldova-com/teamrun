/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Approval, ApprovalKind, ApprovalStatus, BackgroundTask, BackgroundTaskStatus, EventName, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { ToolCallStatus } from "@noldova/ui.components.angular";

import { Resources } from "../../../../src/resources";
import { DotGap } from "../../../fixtures/dot-gap.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with the dot of running work", () => {
  const steps = [...OrderedSteps.ran(0, "Check the list", 3), ...OrderedSteps.runs(2, "Open the page", 3)];
  const heading = (): readonly unknown[] => [feed.shownTexts("nol-teamrun-line-work .work-words"), feed.all(".work-dot").length];
  const marked = (): readonly string[] => feed.shownTexts(".work-entry:has(.work-mark .running-dot) .work-text > span:first-child");
  const written = [...steps.slice(0, 2), OrderedSteps.said(4, "They are right.", 4)];
  let feed: OtherChatsFeed;

  afterEach(() => {
    feed.release();
    SizedChat.paint(TextSizeCase.default);
    document.documentElement.style.zoom = "";
  });

  it.each([[13, "900px"], [18, "900px"], [13, "24rem"], [18, "30rem"]] as const)(
    "is one mark at one distance from its words on a closed line, its rows, its steps and a name row, at a text size of %i in %s", async (size, width) => {
      feed = new OtherChatsFeed(width).own("Check the links.", 1).replyWith(steps, 1, MessageStatus.Running).from("Bob", "Are the links right?", 3)
        .replyWith(steps, 3, MessageStatus.Running);
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await feed.openAsync();
      const dots = (): readonly HTMLElement[] => feed.all(".running-dot");
      const one = (selector: string): HTMLElement => Required.of(feed.all(selector)[0]);
      const read = (dot: string, words: string): readonly unknown[] => [DotGap.ofRem(one(dot), DotGap.textLeftOf(one(words))), DotGap.lookOf(one(dot))];
      await Wait.until(() => expect(dots()).toHaveLength(2), MarkdownWait.coldImport);
      const line = read(".work-dot", "nol-teamrun-line-work .work-words");
      const name = read(".name-work .activity-dot", ".name-work .name-text");
      const mark = one(".name-work .activity-dot");
      const time = PartReads.one(Required.of(mark.closest(".nol-message-header")), ".nol-message-time");
      const before = DotGap.ofRem(time, mark.getBoundingClientRect().left);
      await feed.clickAsync(".work-open");
      const row = read(".work-mark .running-dot", ".work-entry:has(.running-dot) .work-text");
      await feed.clickAsync("button.work-row", feed.all("button.work-row").length - 1);
      const step = [DotGap.ofRem(one(".call-mark"), one(".call-row:has(.call-mark)").getBoundingClientRect().left), DotGap.lookOf(one(".call-mark"))];

      expect(before).toBeCloseTo(DotGap.rems * size / 13, 2);
      expect(name[0]).toBeCloseTo(before, 2);
      expect(line[0]).toBeCloseTo(DotGap.rems * size / 13, 1);
      for (const shown of [name, row, step]) {
        expect(shown[0]).toBeCloseTo(DotGap.rems * size / 13, 1);
        expect(shown[1]).toEqual(line[1]);
      }
    });

  it.each([true, false])("takes the place of the dot before the work on a name row, which is back once the work ends, with only the last text shown %s",
    async isLastTextOnly => {
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 1)
        .replyWith(isLastTextOnly ? steps : written, 1, MessageStatus.Running);
      await feed.openAsync();
      const row = (): HTMLElement => Required.of(feed.all(".name-work")[0]);
      const read = (): readonly unknown[] => [row().querySelectorAll(".running-dot").length, PartReads.texts(row(), ".name-dot"),
        PartReads.one(row(), ".name-text").textContent.split(" for ")[0]];
      const left = (): number => DotGap.textLeftOf(PartReads.one(row(), ".name-text"));
      await Wait.until(() => expect(read()).toEqual([1, [], "Working"]), MarkdownWait.coldImport);
      const started = left();
      await feed.putAsync(1, "m0", [...steps.slice(0, 2), OrderedSteps.said(4, "They are right.", 3)], MessageStatus.Completed, 1);
      await Wait.until(() => expect(read()).toEqual([0, ["\u00B7"], "Worked"]));

      expect(left()).toBeCloseTo(started, 1);
    });

  it.each([true, false].flatMap(isLastTextOnly => ([[13, 1], [13, 1.1], [13, 1.25], [13, 1.5], [14, 1], [16, 1], [18, 1], [18, 1.1]] as const)
    .map(([size, zoom]) => [isLastTextOnly, size, zoom] as const)))(
    "keeps the words after it on the baseline of the name and the time, running and ended, with only the last text shown %s, at size %i and zoom %f",
    async (isLastTextOnly, size, zoom) => {
      document.documentElement.style.zoom = `${zoom}`;
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 1)
        .replyWith(isLastTextOnly ? steps : written, 1, MessageStatus.Running);
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await feed.openAsync();
      const header = (): HTMLElement => Required.of(feed.all("[data-message-id=m1] .nol-message-header")[0]);
      const baselines = (): readonly number[] => [".nol-message-author", ".nol-message-time", ".name-text"]
        .map(t => VisibleText.edgesOf(PartReads.one(header(), t)).baseline - header().getBoundingClientRect().top);
      await Wait.until(() => expect(header().querySelectorAll(".running-dot")).toHaveLength(1), MarkdownWait.coldImport);
      const running = baselines();
      await feed.putAsync(1, "m0", [...steps.slice(0, 2), OrderedSteps.said(4, "They are right.", 3)], MessageStatus.Completed, 1);
      await Wait.until(() => expect(header().querySelectorAll(".running-dot")).toHaveLength(0));
      const all = [...running, ...baselines()];

      expect(Math.max(...all) - Math.min(...all)).toBeLessThan(0.05);
    });

  describe("on a line of another chat's message", () => {
    beforeEach(() => {
      feed = new OtherChatsFeed().from("Bob", "Are the links right?", 3);
    });

    it.each([["a step", steps, "Open the page", "Open the page…"], ["a text", written, "They are right.", "They are right."]] as const)(
      "is in the heading with the words of %s while the line is closed, and only in its row while it's open", async (_, details, row, words) => {
        await feed.put(1, "m0", details, MessageStatus.Running, 3).openAsync();
        const shown = [[heading(), marked()]];
        for (let click = 0; click < 2; click++) {
          await feed.clickAsync(".work-open");
          shown.push([heading(), marked()]);
        }

        expect(shown).toEqual([[[[words], 1], []], [[[], 0], [row]], [[[words], 1], []]]);
      });

    it("stays in the heading of an open line for what has no row: a thought and a retry", async () => {
      await feed.put(1, "m0", steps.slice(0, 2), MessageStatus.Running, 3).openAsync();
      await feed.clickAsync(".work-open");
      const shown = [[heading(), marked()]];
      await feed.putAsync(1, "m0", written, MessageStatus.Running, 3);
      feed.context.emit(EventName.ReplyRetrying, { messageId: "m1", attempt: 2, maximum: 5, reason: "Overloaded" });
      await feed.view.settleAsync();
      shown.push([heading(), marked()]);

      expect(shown).toEqual([[[[Resources.thinkingLabel], 1], []], [[[Resources.formatRetrying(2, 5, "Overloaded")], 1], []]]);
    });

    it("stays in the heading of an open line while the reply thinks beside a background command that has its own row", async () => {
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([new BackgroundTask("b1", "c1", "m1", "claude", "npm run build",
        BackgroundTaskStatus.Running, null, OtherChatsFeed.at(3), null, "")]));
      await feed.put(1, "m0", steps.slice(0, 2), MessageStatus.Running, 3).openAsync();
      await feed.clickAsync(".work-open");

      await Wait.until(() => expect([heading(), marked()]).toEqual([[[Resources.thinkingLabel], 1], ["npm run build"]]));
    });
  });

  it("stays on an open line, or on its closed name, while one of its replies waits for a permission and a later one thinks", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the list first.", 1).reply("It's checked.", 1)
      .from("Bob", "Are the links right?", 3);
    feed.context.answer(MethodName.ApprovalList, () => [new Approval("ap1", "m3", ApprovalKind.Command, "exec", "npm publish", null,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null).toJson()]);
    await feed.put(3, "m2", steps, MessageStatus.AwaitingApproval, 3).put(4, "m0", steps.slice(0, 2), MessageStatus.Running, 4).openAsync();
    await feed.clickAsync(".work-open");

    expect([heading(), marked(), feed.all(".work-dot.waiting").length])
      .toEqual([[[Resources.workStepEndings[ToolCallStatus.AwaitingPermission]], 1], [], 1]);
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);
    expect([feed.all(".work-open").length, feed.all(".running-dot").length, feed.all(".name-work .running-dot.waiting").length]).toEqual([0, 1, 1]);
  });

  it("is amber while the work waits for a permission, on a name row and on a line", async () => {
    feed = new OtherChatsFeed().own("Check the links.", 1).replyWith(steps, 1, MessageStatus.AwaitingApproval).from("Bob", "Are the links right?", 3)
      .replyWith(steps, 3, MessageStatus.AwaitingApproval);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".running-dot.waiting")).toHaveLength(2), MarkdownWait.coldImport);
    const [first, second] = feed.all(".running-dot.waiting").map(t => getComputedStyle(t).color);

    expect(first).toBe(second);
    expect(feed.all(".name-dot")).toEqual([]);
  });
});
