/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, PlanStep, PlanStepStatus, ReplyPlan, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { HistoryView } from "../../../fixtures/history-view.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping a found step or plan in view", () => {
  const count = 40;
  const agent = new SubAgent("ta", "Explore", "Find the cause", "Haiku 5.5", SubAgentStatus.Completed, false, 14, 38_200, 72_000, "It's in the list.");
  const plan = new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.Pending, null)], null);
  const parts = {
    step: new MessageDetail(61, DetailKind.Command, "> npm test\npassed", { tool: "Bash", toolUseId: "t61" }, SampleData.timestamp),
    plan: new MessageDetail(61, DetailKind.Plan, "Plan", plan.toJson(), SampleData.timestamp),
    agent: new MessageDetail(61, DetailKind.SubAgent, agent.description, agent.toJson(), SampleData.timestamp)
  };
  const selectors = { step: ".call[data-step='61']", plan: "nol-teamrun-plan-card", agent: "[data-step='61']" };
  const kinds = ["step", "plan", "agent"] as const;
  const belows = [1, 4, 10];
  let feed: OtherChatsFeed;

  const words = (lines: number): string => Array.from({ length: lines }, (_, line) => `Line ${line}.`).join("\n\n");
  const write = (row: number, kind: typeof kinds[number], before: number, after: number): void => {
    for (let index = 0; index < count; index++)
      if (index === row)
        feed.replyWith([new MessageDetail(0, DetailKind.Text, ["Looking.", words(before)].join("\n\n"), null, SampleData.timestamp), parts[kind],
          new MessageDetail(62, DetailKind.Text, ["Done.", words(after)].join("\n\n"), null, SampleData.timestamp)], 0);
      else
        feed.own(`Message ${index}.`, 0);
  };
  const open = (row: number, kind: typeof kinds[number]): void => {
    const focus = new MessageFocus("c1", `m${row}`, row, kind === "plan", kind === "plan" ? null : 61);
    if (kind === "step")
      feed.view.store().focusMessage(focus);
    else if (kind === "plan")
      feed.view.store().showPlan(focus);
    else
      feed.view.store().showSubAgent(focus);
  };
  const shorten = (row: number): number => {
    const viewport = Required.of(feed.view.viewport());
    const was = viewport.scrollTop;
    for (let index = row + 1; index < count; index++)
      feed.view.slotOf(index)?.querySelector<HTMLElement>("nol-teamrun-history-message")?.style.setProperty("display", "none");

    return was - viewport.scrollTop;
  };
  const scrolled = (): void => void Required.of(feed.view.viewport()).dispatchEvent(new Event("scroll"));
  const boxOf = (row: number, kind: typeof kinds[number]): DOMRect => feed.view.boxOf(feed.view.slotOf(row)?.querySelector(selectors[kind]));

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  it.each(kinds.flatMap(kind => belows.flatMap(below => [0, 40].map(before => ({ kind, below, before })))))(
    "shows the $kind under $before lines, $below messages from the end, when the rows below get shorter just before it's brought into view",
    { timeout: 2 * HistoryView.revealLimit }, async ({ kind, below, before }) => {
      const row = count - 1 - below;
      write(row, kind, before, 0);
      await feed.openAsync();
      const list = feed.view.list();
      const reveal = list.reveal.bind(list);
      const asked: number[] = [];
      vi.spyOn(list, "reveal").mockImplementation((index, align, part) => {
        if (part instanceof Element)
          asked.push(shorten(row));
        reveal(index, align, part);
        if (part instanceof Element)
          scrolled();
      });

      open(row, kind);
      await Wait.until(() => expect(asked).not.toEqual([]), { timeout: HistoryView.revealLimit });
      await feed.view.settleAsync();

      expect(asked.map(t => t > 1)).toEqual([before === 0]);
      feed.view.expectInView(boxOf(row, kind));
    });

  it.each(kinds.flatMap(kind => belows.map(below => ({ kind, below }))))(
    "shows the $kind, $below messages from the end, when the reader scrolls to the end and the rows there get shorter before it's brought into view",
    { timeout: 2 * HistoryView.revealLimit }, async ({ kind, below }) => {
      const row = count - 1 - below;
      write(row, kind, 0, 40);
      await feed.openAsync();
      const list = feed.view.list();
      const reveal = list.reveal.bind(list);
      const held: (() => void)[] = [];
      vi.spyOn(list, "reveal").mockImplementation((index, align, part) => part instanceof Element ? void held.push(() => reveal(index, align, part))
        : reveal(index, align, part));
      open(row, kind);
      await Wait.until(() => expect(held).toHaveLength(1), { timeout: HistoryView.revealLimit });
      await feed.view.settleAsync();
      await feed.scrollToEndAsync();

      const before = boxOf(row, kind).bottom - Required.of(feed.view.viewport()).getBoundingClientRect().top;
      const moved = shorten(row);
      held.forEach(t => t());
      scrolled();
      await feed.view.settleAsync();

      const place = boxOf(row, kind).top - Required.of(feed.view.viewport()).getBoundingClientRect().top;
      expect(before).toBeLessThan(0);
      expect(moved).toBeGreaterThan(1);
      expect(Math.abs(place)).toBeLessThan(1);
    });
});
