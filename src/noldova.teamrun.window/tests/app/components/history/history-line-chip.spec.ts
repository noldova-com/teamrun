/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import {
  BackgroundTask, BackgroundTaskStatus, DetailKind, MessageDetail, MessageStatus, MethodName, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with the running tasks of a line", () => {
  const chip = "nol-teamrun-work-line .nol-chip";
  const agent = (sequence: number): MessageDetail => new MessageDetail(sequence, DetailKind.SubAgent, "Search the code",
    new SubAgent(`a${String(sequence)}`, "Explore", "Search the code", null, SubAgentStatus.Running, true, null, null, null).toJson(), OtherChatsFeed.at(2));
  const task = (id: string): BackgroundTask => new BackgroundTask(id, "c1", "m3", "codex", "npm test",
    BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "");
  const kinds: ReadonlyMap<string, readonly [readonly BackgroundTask[], readonly MessageDetail[], readonly string[]]> = new Map([
    ["1 task running", [[task("b1")], [], [Resources.backgroundTasksViewName]]],
    ["2 tasks running", [[task("b1"), task("b2")], [], [Resources.backgroundTasksViewName]]],
    ["1 agent running", [[], [agent(4)], [Resources.subAgentsViewName]]],
    ["1 task, 1 agent running", [[task("b1")], [agent(4)], [Resources.backgroundTasksViewName, Resources.subAgentsViewName]]]
  ]);
  let feed: OtherChatsFeed;
  const openAsync = async (label: string, status: MessageStatus, width: string): Promise<void> => {
    const [tasks, agents] = Required.of(kinds.get(label));
    feed.view.element().style.width = width;
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
    feed.set(Resources.emptyRepliesSetting, ["."]).set(Resources.messageFooterSetting, Resources.messageFooterAlways)
      .from("Bob", "First.", 1).reply(".", 1).from("Alice", "Second.", 2).put(3, "m2", [...LineSteps.timed(LineSteps.ran, 2), ...agents], status, 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(chip)).toEqual([label]));
  };

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  describe.each([...kinds.keys()])("with %s", label => {
    it.each([MessageStatus.Running, MessageStatus.Completed].flatMap(status => ["900px", "26rem", "18rem"]
      .flatMap(width => [false, true].map(isOpen => [status, width, isOpen] as const))))(
      "keeps the chip at the row's end after Stop, beside a check and the buttons, in a %s reply, %s wide, opened: %s", async (status, width, isOpen) => {
        await openAsync(label, status, width);
        if (isOpen)
          await feed.clickAsync(".work-open");
        const line = Required.of(feed.all("nol-teamrun-work-line")[0]).getBoundingClientRect();
        const shown = Required.of(feed.all(chip)[0]).getBoundingClientRect();
        const stops = feed.all(".work-stop").map(t => t.getBoundingClientRect().right <= shown.left);
        const others = feed.all(".work-sent, .work-words, .sent-chevron, .work-stop, .empty-reply").map(t => t.getBoundingClientRect())
          .filter(t => t.top < shown.bottom && t.bottom > shown.top && t.width > 0);

        AppearanceFixture.expectPixels(shown.right, line.right);
        expect(stops).toEqual(status === MessageStatus.Running || label.includes("agent") ? [true] : []);
        expect(feed.all("nol-teamrun-line-work .work-words").filter(t => getComputedStyle(t).display === "none").length)
          .toBe(status === MessageStatus.Running && width === "18rem" && !isOpen ? 1 : 0);
        expect(others.filter(t => t.right > shown.left)).toEqual([]);
        expect(feed.all("nol-teamrun-line-work .work-words").map(t => t.textContent)).not.toContain(label);
      });

    it("opens the view of the work it counts", async () => {
      await openAsync(label, MessageStatus.Completed, "900px");
      for (let index = 0; index < feed.all(`${chip} button`).length; index++)
        await feed.clickAsync(`${chip} button`, index);

      const [tasks, , views] = Required.of(kinds.get(label));
      expect(feed.context.shownViews).toEqual(views);
      expect(BackgroundTaskStoreService.of(feed.context).asked()?.taskIds ?? []).toEqual(tasks.map(t => t.id));
    });
  });

  it("stands after N waiting, which opens its messages while the chip stays in place", async () => {
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task("b1")]));
    feed.from("Bob", "First.", 1).reply("Done.", 1).from("Alice", "Second.", 2).put(3, "m2", LineSteps.timed(LineSteps.ran, 2), MessageStatus.Completed, 2)
      .from("Carol", "Third.", 3).put(5, "m4", [], MessageStatus.Pending, 3);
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
