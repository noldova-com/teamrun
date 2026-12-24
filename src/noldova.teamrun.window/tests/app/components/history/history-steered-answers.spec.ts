/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { DetailKind, EventName, MessageDetail, MessageStatus, PlanStep, PlanStepStatus, ReplyPlan } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SpaceAboveCase } from "../../../fixtures/space-above-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a message sent into the second reply under a name", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true);
  });

  afterEach(() => feed.release());

  it("shows the answer once, under the message, and not on the live line, which then goes on with the next step", async () => {
    const text = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
    const ran = LineSteps.timed(LineSteps.ran, 2);
    const answered = [...ran, text(3, "Yes, short.", 4)];
    feed.own("Go.", 0).reply("Done.", 1).put(2, "m0", ran, MessageStatus.Running, 2);
    await feed.openAsync();
    const shown = (): readonly string[] => feed.all(".nol-markdown-view").filter(t => t.checkVisibility()).map(t => t.textContent.trim());
    const live = (): readonly string[] => feed.shownTexts(".activity-step-title");

    feed.steer("Keep it short.", 3, "m2");
    feed.context.emit(EventName.MessageCreated, feed.messageAt(3).toJson());
    await feed.putAsync(2, "m0", answered, MessageStatus.Running, 2);
    await Wait.until(() => expect([shown(), live()]).toEqual([["Go.", "Done.", "Keep it short.", "Yes, short."], []]));

    await feed.putAsync(2, "m0", [...answered, new MessageDetail(4, DetailKind.Command, "> git status", { tool: "Bash", toolUseId: "b2" }, OtherChatsFeed.at(5))],
      MessageStatus.Running, 2);
    await Wait.until(() => expect([shown(), live()]).toEqual([["Go.", "Done.", "Keep it short.", "Yes, short."], ["Running a command"]]));
  });

  it("keeps both an early line and the answer a tool gave later, and folds the text in between", async () => {
    const text = (sequence: number, body: string, minute: number, payload: JsonObject | null = null): MessageDetail =>
      new MessageDetail(sequence, DetailKind.Text, body, payload, OtherChatsFeed.at(minute));
    feed.own("Go.", 0).reply("Done.", 1)
      .put(2, "m0", [...LineSteps.timed(LineSteps.ran, 2), text(3, "Looking.", 4), text(4, "Halfway.", 5), text(5, "Yes, short.", 6, { answersPerson: true }),
        text(6, "All done.", 7)], MessageStatus.Completed, 2)
      .steer("Keep it short.", 3, "m2");
    await feed.openAsync();

    await Wait.until(() => expect(feed.all(".nol-markdown-view").filter(t => t.checkVisibility()).map(t => t.textContent.trim()))
      .toEqual(["Go.", "Done.", "Keep it short.", "Looking.", "Yes, short.", "All done."]));
  });

  it("keeps a paragraph's space between the answer and the reply's last text once it ended", async () => {
    const text = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
    feed.own("Go.", 0).reply("Done.", 1)
      .put(2, "m0", [...LineSteps.timed(LineSteps.ran, 2), text(3, "Yes, short.", 4), text(4, "First part.\n\nSecond part.", 5)], MessageStatus.Completed, 2)
      .steer("Keep it short.", 3, "m2");
    await feed.openAsync();
    const boxOf = (selector: string, words: string): DOMRect =>
      feed.all(selector).find(t => t.checkVisibility() && t.textContent.trim() === words)?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);

    await Wait.until(() => {
      const answer = boxOf(".nol-markdown-view", "Yes, short.");
      const first = boxOf(".nol-markdown-paragraph", "First part.");
      const second = boxOf(".nol-markdown-paragraph", "Second part.");
      expect(first.top - answer.bottom).toBeCloseTo(second.bottom - first.top - 2 * answer.height, 0);
    });
  });

  const textAt = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
  const planAt = (sequence: number, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Plan, "Plan",
    new ReplyPlan([new PlanStep("One", PlanStepStatus.Completed, null)], null).toJson(), OtherChatsFeed.at(minute));

  const spaceAbove = (above: string, words: string): number => {
    const box = feed.all(".nol-message-bubble .nol-message-content").find(t => t.checkVisibility() && t.textContent.trim() === words)?.getBoundingClientRect();
    const top = box?.top ?? Number.NaN;
    return top - Math.max(...feed.all(above).filter(t => t.checkVisibility()).map(t => t.getBoundingClientRect().bottom).filter(t => t <= top));
  };

  it.each([
    new SpaceAboveCase("a text", false, ".nol-markdown-view", minute => [textAt(0, "Halfway.", minute)]),
    new SpaceAboveCase("a step row", false, ".run-toggle", minute => LineSteps.timed(LineSteps.ran, minute)),
    new SpaceAboveCase("a step row after a text", false, ".run-toggle", minute => [textAt(0, "Halfway.", minute), ...LineSteps.after(1, minute)]),
    new SpaceAboveCase("a card", false, ".reply-plan", minute => [textAt(0, "Halfway.", minute), planAt(1, minute)]),
    new SpaceAboveCase("the name row", true, ".nol-message-header", () => [])
  ])("keeps an ordinary message's space above a message sent into the reply under $name", async ({ lastTextOnly, above, detailsAt }) => {
    feed.set(Resources.showLastTextOnlySetting, lastTextOnly).own("Go.", 0).put(1, "m0", detailsAt(1), MessageStatus.Completed, 1, "Lead", 9)
      .own("Ordinary.", 12).put(3, "m2", detailsAt(13), MessageStatus.Completed, 13, "Lead", 9).steer("Steered.", 15, "m3");
    await feed.openAsync();

    await Wait.until(() => {
      expect(spaceAbove(above, "Ordinary.")).toBeGreaterThan(20);
      expect(spaceAbove(above, "Steered.")).toBeCloseTo(spaceAbove(above, "Ordinary."), 0);
    });
  });

  it.each([
    new SpaceAboveCase("a text", false, ".nol-markdown-view", minute => [textAt(0, "Halfway.", minute)]),
    new SpaceAboveCase("a step row", false, ".run-toggle", minute => [textAt(0, "Halfway.", minute), ...LineSteps.after(1, minute)]),
    new SpaceAboveCase("only a step row", false, ".run-toggle", minute => LineSteps.timed(LineSteps.ran, minute)),
    new SpaceAboveCase("a card", false, ".reply-plan", minute => [textAt(0, "Halfway.", minute), planAt(1, minute)])
  ])("keeps it when the message starts a reply without its own name row, under the earlier reply's $name", async ({ lastTextOnly, above, detailsAt }) => {
    feed.set(Resources.showLastTextOnlySetting, lastTextOnly).own("Go.", 0).put(1, "m0", detailsAt(1), MessageStatus.Completed, 1)
      .own("Ordinary.", 2).put(3, "m2", detailsAt(3), MessageStatus.Completed, 3).put(4, "m2", [], MessageStatus.Running, 4).steer("Steered.", 5, "m4");
    await feed.openAsync();

    await Wait.until(() => {
      const headers = feed.all(".nol-message-header").filter(t => t.checkVisibility() && !t.closest(".from-person"));
      const box = feed.all(".steered-message .nol-message-content").find(t => t.textContent.trim() === "Steered.")?.getBoundingClientRect();
      expect(headers.map(t => t.getBoundingClientRect().top >= (box?.bottom ?? Number.NaN))).toEqual([false, false, true]);
      expect(spaceAbove(above, "Ordinary.")).toBeGreaterThan(20);
      expect(spaceAbove(above, "Steered.")).toBeCloseTo(spaceAbove(above, "Ordinary."), 0);
    });
  });

  it.each([MessageStatus.Completed, MessageStatus.Running])("keeps the space over a %s reply's avatar under it too, before a message sent into the reply and, once it ended, before an ordinary one", async status => {
    feed.own("Go.", 0).put(1, "m0", [], MessageStatus.Completed, 1).own("Ordinary.", 12)
      .put(3, "m2", LineSteps.timed(LineSteps.ran, 13), status, 13).steer("Steered.", 15, "m3");
    await feed.openAsync();
    const boxOf = (words: string): DOMRect =>
      feed.all(".nol-message-bubble .nol-message-content").find(t => t.checkVisibility() && t.textContent.trim() === words)?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);

    await Wait.until(() => {
      const avatars = feed.all(".nol-message-avatar").filter(t => t.checkVisibility()).map(t => t.getBoundingClientRect());
      const over = (avatars[0]?.top ?? Number.NaN) - boxOf("Go.").bottom;
      const under = ["Ordinary.", "Steered."].map((t, index) => boxOf(t).top - (avatars[index]?.bottom ?? Number.NaN));
      expect(over).toBeGreaterThan(20);
      expect(under).toEqual([expect.closeTo(over, 0), expect.closeTo(over, 0)]);
    });
  });
});
