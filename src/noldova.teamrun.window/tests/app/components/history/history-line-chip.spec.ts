/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import {
  BackgroundTask, BackgroundTaskStatus, DetailKind, EventName, MessageDetail, MessageStatus, MethodName, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { Resources } from "../../../../src/resources";
import { DotGap } from "../../../fixtures/dot-gap.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with the running tasks of a line", () => {
  const chip = "nol-teamrun-work-line .nol-chip";
  const agent = (sequence: number): MessageDetail => new MessageDetail(sequence, DetailKind.SubAgent, "Search the code",
    new SubAgent(`a${String(sequence)}`, "Explore", "Search the code", null, SubAgentStatus.Running, true, null, null, null).toJson(), OtherChatsFeed.at(2));
  const task = (id: string, messageId: string = "m4"): BackgroundTask => new BackgroundTask(id, "c1", messageId, "codex", "npm test",
    BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "");
  const kinds: ReadonlyMap<string, readonly [readonly BackgroundTask[], readonly MessageDetail[], readonly string[]]> = new Map([
    ["1 task running", [[task("b1")], [], [Resources.backgroundTasksViewName]]],
    ["2 tasks running", [[task("b1"), task("b2")], [], [Resources.backgroundTasksViewName]]],
    ["1 agent running", [[], [agent(4)], [Resources.subAgentsViewName]]],
    ["1 task, 1 agent running", [[task("b1")], [agent(4)], [Resources.backgroundTasksViewName, Resources.subAgentsViewName]]]
  ]);
  const extras: ReadonlyMap<string, readonly string[]> = new Map([["nothing more", []], ["Copy and Show stats", [".work-copy", ".work-stats"]],
    ["Copy and the token counts", [".work-copy", ".work-stats"]], ["a waiting message", [".work-waiting"]]]);
  const besideChip = ["nothing more", "a waiting message"];
  let feed: OtherChatsFeed;
  const addExtra = (extra: string, sequence: number): void => {
    if (extra === "a waiting message")
      feed.from("Carol", "Third.", 3).put(sequence + 1, `m${sequence}`, [], MessageStatus.Pending, 3);
    else if (extra !== "nothing more")
      feed.from("Carol", "Third.", 3).reply("All done.", 3).measured(12_000, 3_400);
  };
  const openAsync = async (label: string, status: MessageStatus, width: string, extra: string = "nothing more"): Promise<void> => {
    const [tasks, agents] = Required.of(kinds.get(label));
    feed.view.element().style.width = width;
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
    feed.set(Resources.emptyRepliesSetting, ["."])
      .own("Go.", 0).from("Bob", "First.", 1).reply(".", 1)
      .from("Alice", "Second.", 2).put(4, "m3", [...LineSteps.timed(LineSteps.ran, 2), ...agents], status, 2);
    addExtra(extra, 5);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(chip)).toEqual([label]));
  };
  const atEachWidthAsync = async (widths: readonly string[], state: string, check: (width: string) => void): Promise<void> => {
    for (const width of widths) {
      feed.view.element().style.width = width;
      await feed.view.settleAsync();
      try {
        check(width);
      }
      catch (error: unknown) {
        throw new Error(`The line is wrong at ${width} wide, ${state}.`, { cause: error });
      }
    }
  };
  const closedThenOpenedAsync = async (widths: readonly string[], check: (width: string, isOpen: boolean) => void): Promise<void> => {
    const checkState = (width: string, isOpen: boolean): void => {
      expect(Required.of(feed.all(".work-open")[0]).getAttribute("aria-expanded")).toBe(String(isOpen));
      check(width, isOpen);
    };
    await atEachWidthAsync(widths, "closed", t => checkState(t, false));
    await feed.clickAsync(".work-open");
    await atEachWidthAsync(widths, "opened", t => checkState(t, true));
  };
  const partsOf = (extra: string, isOpen: boolean): readonly string[] => Required.of(extras.get(extra)).filter(t => !isOpen || t !== ".work-waiting");
  const isReachable = (part: HTMLElement): boolean => {
    const box = part.getBoundingClientRect();
    return [0.1, 0.5, 0.9].every(t => part.contains(document.elementFromPoint(box.left + box.width * t, box.top + box.height / 2)));
  };
  const covered = (parts: readonly HTMLElement[]): readonly string[] => {
    const boxes = parts.map(t => t.getBoundingClientRect());
    return boxes.flatMap((t, index) => boxes.slice(index + 1).flatMap((u, next) =>
      t.right > u.left + 0.5 && u.right > t.left + 0.5 && t.bottom > u.top + 0.5 && u.bottom > t.top + 0.5
        ? [`${Required.of(parts[index]).className} covers ${Required.of(parts[index + 1 + next]).className}`] : []));
  };

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => {
    feed.release();
    SizedChat.paint(TextSizeCase.default);
  });

  describe.each([...kinds.keys()])("with %s", label => {
    describe.each(besideChip)("and %s", extra => {
      it.each([MessageStatus.Running, MessageStatus.Completed])(
        "keeps the chip whole at the row's end, after Stop, with every button in reach, in a %s reply, at each width, closed and opened", async status => {
          await openAsync(label, status, "900px", extra);
          await closedThenOpenedAsync(["900px", "40rem", "32rem", "30rem", "26rem", "18rem"], (width, isOpen) => {
            const line = Required.of(feed.all("nol-teamrun-work-line")[0]).getBoundingClientRect();
            const shown = Required.of(feed.all(chip)[0]);
            const stops = feed.all(".work-stop").map(t => t.getBoundingClientRect())
              .map(t => t.right <= shown.getBoundingClientRect().left || t.bottom <= shown.getBoundingClientRect().top);
            const buttons = [...partsOf(extra, isOpen), `${chip} button`].map(t => feed.all(t));
            const words = feed.all("nol-teamrun-work-line .sent-toggle, nol-teamrun-line-work .work-words").filter(t => t.getBoundingClientRect().width > 0);

            expect(feed.shownTexts(chip)).toEqual([label]);
            AppearanceFixture.expectPixels(shown.getBoundingClientRect().right, line.right);
            expect(feed.all(".work-waiting")).toHaveLength(extra === "a waiting message" && !isOpen ? 1 : 0);
            expect(stops).toEqual(status === MessageStatus.Running || label.includes("agent") ? [true] : []);
            expect(buttons.map(t => [t.length > 0, t.every(u => isReachable(u))])).toEqual(buttons.map(() => [true, true]));
            expect(feed.all(`${chip} button`).filter(t => t.scrollWidth > t.clientWidth)).toEqual([]);
            expect(covered([...words, ...feed.all(".work-head .sent-chevron, .work-stop"), ...buttons.slice(0, -1).flat(), shown])).toEqual([]);
            expect(feed.all("nol-teamrun-line-work .work-words").filter(t => getComputedStyle(t).display === "none").length)
              .toBe(status === MessageStatus.Running && width === "18rem" && !(isOpen && label.includes("agent")) ? 1 : 0);
            expect(feed.all("nol-teamrun-line-work .work-words").map(t => t.textContent)).not.toContain(label);
          });
        });
    });

    it.each(["900px", "18rem"].flatMap(width => [MessageStatus.Running, MessageStatus.Completed].map(status => [width, status] as const)))(
      "opens the view of the work it counts, %s wide, in a %s reply", async (width, status) => {
        await openAsync(label, status, width, "a waiting message");
        for (let index = 0; index < feed.all(`${chip} button`).length; index++)
          await feed.clickAsync(`${chip} button`, index);

        const [tasks, , views] = Required.of(kinds.get(label));
        expect(feed.context.shownViews).toEqual(views);
        expect(BackgroundTaskStoreService.of(feed.context).asked()?.taskIds ?? []).toEqual(tasks.map(t => t.id));
      });
  });

  it("shows the full status when the token count has already given up its room", async () => {
    const title = "Check every link in the release notes";
    feed.view.element().style.width = "18rem";
    feed.set(Resources.showTokenCountsSetting, true).set(Resources.messageFooterSetting, Resources.messageFooterAlways)
      .own("Go.", 0).reply("I'll look.", 0).from("Alice", "Check the links.", 2)
      .put(3, "m2", OrderedSteps.runs(0, title, 2), MessageStatus.Running, 2);
    addExtra("Copy and the token counts", 4);
    await feed.openAsync();
    const status = Required.of(feed.all(".work-live .work-words")[0]);
    expect(status.scrollWidth).toBeGreaterThan(status.clientWidth);
    await userEvent.hover(status);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(Resources.formatOngoing(title)));
  });

  it.each([...extras.keys()].flatMap(extra => (extra.startsWith("Copy") ? [false, true] : [false]).map(hasTask => [extra, hasTask] as const)))(
    "keeps Stop in reach in a reply that works with %s, running task: %s, at each width, closed and opened", async (extra, hasTask) => {
      feed.view.element().style.width = "32rem";
      if (hasTask)
        feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task("b1", "m5")]));
      feed.set(Resources.emptyRepliesSetting, ["."]).set(Resources.messageFooterSetting, Resources.messageFooterAlways)
        .set(Resources.showTokenCountsSetting, extra === "Copy and the token counts").own("Go.", 0).reply("I'll look.", 0).from("Bob", "First.", 1).reply(".", 1)
        .from("Alice", "Second.", 2).put(5, "m4", LineSteps.timed(LineSteps.ran, 2), MessageStatus.Running, 2);
      addExtra(extra, 6);
      await feed.openAsync();
      const chipOnName = ".nol-message-header .nol-teamrun-running-tasks";
      if (hasTask)
        await Wait.until(() => expect(feed.shownTexts(chipOnName)).toEqual(["1 task running"]));
      await closedThenOpenedAsync(["32rem", "26rem", "22rem", "18rem"], (width, isOpen) => {
        const buttons = [".work-stop", ...partsOf(extra, isOpen), ...hasTask ? [`${chipOnName} button`] : []].map(t => feed.all(t));
        const words = feed.all("nol-teamrun-work-line .sent-toggle, nol-teamrun-line-work .work-words").filter(t => t.getBoundingClientRect().width > 0);

        expect(feed.shownTexts(chipOnName)).toEqual(hasTask ? ["1 task running"] : []);
        expect(buttons.map(t => [t.length, t.every(u => isReachable(u))])).toEqual(buttons.map(() => [1, true]));
        if (extra.startsWith("Copy")) {
          const live = Required.of(feed.all(".work-live")[0]);
          if (width === "18rem" && extra === "Copy and the token counts") {
            const status = Required.of(live.querySelector<HTMLElement>(".work-words"));
            expect(status.textContent).toBe(Resources.thinkingLabel);
            expect(status.clientWidth).toBeGreaterThanOrEqual(status.scrollWidth);
          }
          const arrow = Required.of(feed.all(".work-head .sent-chevron")[0]);
          const dot = Required.of(live.querySelector(".work-dot, .work-dot-place")).getBoundingClientRect();
          if (dot.top < arrow.getBoundingClientRect().bottom)
            expect(DotGap.ofRem(arrow, dot.left)).toBeCloseTo(DotGap.rems, 2);
          const controls = [...live.querySelectorAll<HTMLElement>(".work-copy, .work-stats, .work-stop")];
          expect(controls).toEqual([".work-copy", ".work-stats", ".work-stop"].map(t => Required.of(feed.all(t)[0])));
          const [copy, stats, stop] = controls.map(t => t.getBoundingClientRect());
          expect(Required.of(copy).right).toBeLessThanOrEqual(Required.of(stats).left);
          AppearanceFixture.expectPixels(Required.of(stats).right + parseFloat(getComputedStyle(live).columnGap), Required.of(stop).left);
          AppearanceFixture.expectPixels(Required.of(stop).right, live.getBoundingClientRect().right);
        }
        expect(covered([...words, ...feed.all(".work-head .sent-chevron, .work-live .work-dot, .work-live .work-dot-place"), ...buttons.flat()])).toEqual([]);
      });
    });

  it.each([...kinds.keys()].flatMap(label => besideChip.map(extra => [label, extra] as const)))(
    "keeps %s with %s in reach at each width with the largest message text", async (label, extra) => {
      SizedChat.paint(TextSizeCase.default.withMessage(18));
      await openAsync(label, MessageStatus.Running, "52rem", extra);
      await atEachWidthAsync(["52rem", "40rem", "25rem"], "closed", () => {
        const shown = Required.of(feed.all(chip)[0]);
        const buttons = [".work-stop", ...Required.of(extras.get(extra)), `${chip} button`].map(t => feed.all(t));

        expect(feed.shownTexts(chip)).toEqual([label]);
        expect(buttons.map(t => [t.length > 0, t.every(u => isReachable(u))])).toEqual(buttons.map(() => [true, true]));
        expect(covered([...feed.all(".work-head .sent-chevron"), ...buttons.slice(0, -1).flat(), shown])).toEqual([]);
      });
    });

  it.each([MessageStatus.Running, MessageStatus.Completed])(
    "keeps the chip under the heading of an opened line that the reader scrolls past in a narrow chat, in a %s reply", async status => {
      feed.view.element().style.height = "160px";
      await openAsync("1 task, 1 agent running", status, "18rem");
      await feed.clickAsync(".work-open");
      await feed.scrollByAsync(-10_000);
      await feed.readAsync("nol-teamrun-work-line", 0, 60);
      const head = Required.of(feed.all(".work-head")[0]).getBoundingClientRect();
      const viewport = Required.of(feed.view.viewport()).getBoundingClientRect();

      expect(head.top).toBeGreaterThanOrEqual(viewport.top - 0.5);
      expect(Required.of(feed.all(chip)[0]).getBoundingClientRect().top).toBeGreaterThanOrEqual(head.bottom);
      expect(feed.all(`${chip} button`).map(t => isReachable(t))).toEqual([true, true]);
    });

  it("gives an ended line's names the whole row while a task runs beside its agent, and cuts them again once the task ends", async () => {
    const names = (shown: string, label: string): Promise<void> => Wait.until(() => expect([feed.shownTexts(".work-names"), feed.shownTexts(chip)]).toEqual([[shown], [label]]));
    feed.view.element().style.width = "34rem";
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]));
    feed.set(Resources.emptyRepliesSetting, ["."]).own("Go.", 0).from("Bob", "First.", 1).reply(".", 1).from("Carol", "Second.", 1).reply(".", 1)
      .from("Alice", "Third.", 2).put(6, "m5", [...LineSteps.timed(LineSteps.ran, 2), agent(4)], MessageStatus.Completed, 2);
    await feed.openAsync();
    await names("Bob…", "1 agent running");
    feed.context.emit(EventName.BackgroundTaskUpdated, task("b1", "m6").toJson());
    await names("Bob, Carol, Alice", "1 task, 1 agent running");
    feed.context.emit(EventName.BackgroundTaskUpdated, task("b1", "m6").withEnd(BackgroundTaskStatus.Completed, 0, OtherChatsFeed.at(4)).toJson());
    await names("Bob…", "1 agent running");
  });

  it("stands after N waiting, which opens its messages while the chip stays in place", async () => {
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task("b1")]));
    feed.set(Resources.emptyRepliesSetting, ["."]).own("Go.", 0).from("Bob", "First.", 1).reply(".", 1).from("Alice", "Second.", 2)
      .put(4, "m3", LineSteps.timed(LineSteps.ran, 2), MessageStatus.Completed, 2).from("Carol", "Third.", 3).put(6, "m5", [], MessageStatus.Pending, 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(chip)).toEqual(["1 task running"]));
    const places = (): readonly number[] => [".work-waiting", chip].flatMap(t => feed.all(t))
      .flatMap(t => [t.getBoundingClientRect().left, t.getBoundingClientRect().top]);
    const before = places();
    await feed.clickAsync(".work-waiting");

    expect(before).toHaveLength(4);
    expect(Required.of(before[0])).toBeLessThan(Required.of(before[2]));
    expect([places(), feed.all(".work-remove").length]).toEqual([before, 1]);
  });
});
