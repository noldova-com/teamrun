/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { BackgroundTask, BackgroundTaskStatus, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the time a line's work covers", () => {
  let feed: OtherChatsFeed;
  const clock = (): FakeClock => {
    const service = TestBed.inject(ClockService);
    if (!(service instanceof FakeClock))
      throw new Error("The test has no clock of its own.");
    return service;
  };
  const time = (): string | undefined => feed.shownTexts(".work-time")[0];
  const setClock = (minute: number): void => clock().advance(Date.parse(OtherChatsFeed.at(minute)) - clock().now());
  const task = (status: BackgroundTaskStatus, startMinute: number, endMinute: number | null): BackgroundTask => new BackgroundTask("b1", "c1", "m1", "claude",
    "npm run build", status, null, OtherChatsFeed.at(startMinute), Object.isNull(endMinute) ? null : OtherChatsFeed.at(endMinute), "");

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]).from("Bob", "Build it.", 20);
  });

  afterEach(() => feed.release());

  it("shows the first minute once and adds the next minute as work arrives in an open line", async () => {
    const steps = OrderedSteps.ran(0, "Build the site", 20);
    feed.put(1, "m0", steps, MessageStatus.Running, 20);
    setClock(20);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const stamps = (): readonly string[] => feed.shownTexts(".work-stamp");
    expect(stamps()).toEqual(["12:20 PM"]);
    setClock(21);
    await feed.putAsync(1, "m0", [...steps, OrderedSteps.said(2, "The build passed.", 21), ...OrderedSteps.runs(3, "Check links", 21)], MessageStatus.Running, 20);
    expect(stamps()).toEqual(["12:20 PM", "12:21 PM"]);
  });

  it.each([[43, "· 12:20–12:43 PM"], [20, "· 12:20 PM"], [11 * 60 + 50, "· 12:20–11:50 PM"], [12 * 60 + 10, "· 12:20 PM–12:10 AM"]])(
    "ends at the current minute while a reply works, at minute %s", async (minute, shown) => {
      feed.put(1, "m0", OrderedSteps.runs(0, "Build the site", 20), MessageStatus.Running, 20);
      setClock(minute);
      await feed.openAsync();

      expect(time()).toBe(shown);
    });

  it("moves on with the clock while the reply works, with the line's other parts in place and nothing announced, then stays at the work's end", async () => {
    feed.put(1, "m0", OrderedSteps.runs(0, "Build the site", 20), MessageStatus.Running, 20);
    setClock(42);
    await feed.openAsync();
    const shown = [time()];
    const shifts = await PartShifts.inWindowAsync([".work-names", ".sent-chevron", ".work-live .work-words", ".work-stop"]
      .map(t => new WatchedPart(t, () => feed.all(`nol-teamrun-work-line ${t}`)[0])), async () => {
      clock().advance(60_000);
      await feed.view.settleAsync();
    });
    shown.push(time());
    const running = clock().running;
    await feed.putAsync(1, "m0", [...OrderedSteps.ran(0, "Build the site", 20), OrderedSteps.said(2, ".", 43)], MessageStatus.Completed, 20);
    const stopped = running - clock().running;
    clock().advance(600_000);
    await feed.view.settleAsync();

    expect([...shown, time()]).toEqual(["· 12:20–12:42 PM", "· 12:20–12:43 PM", "· 12:20 PM"]);
    expect(shifts.filter(t => !t.endsWith(" 0 px"))).toEqual([]);
    expect([stopped > 0, feed.all("nol-teamrun-work-line [aria-live], nol-teamrun-work-line [role=status]").length]).toEqual([true, 0]);
  });

  it.each([MessageStatus.Completed, MessageStatus.Cancelled])(
    "ends when a reply that is %s ended, long after its last row started, and doesn't follow the clock", async status => {
      feed.reply("I'll build it when Alice is ready.", 20).from("Alice", "I'm ready.", 20)
        .put(3, "m2", [...OrderedSteps.ran(0, "Build the site", 21), OrderedSteps.said(2, ".", 21)], status, 20, "Lead", 43);
      setClock(58);
      await feed.openAsync();
      const last = (): string | undefined => feed.shownTexts(".work-time").at(-1);
      const shown = last();
      clock().advance(120_000);
      await feed.view.settleAsync();

      expect([shown, last()]).toEqual(["· 12:20–12:43 PM", "· 12:20–12:43 PM"]);
    });

  it.each([MessageStatus.Failed, MessageStatus.Interrupted])(
    "keeps the messages' own range when the reply is %s, which stands under the line with a name row and time of its own", async status => {
      feed.put(1, "m0", OrderedSteps.ran(0, "Build the site", 20), status, 20, "Lead", 43);
      setClock(58);
      await feed.openAsync();

      expect([time(), feed.messageIds(), feed.all("[data-message-id=m1] .nol-message-header").length]).toEqual(["· 12:20 PM", ["m1"], 1]);
    });

  it.each([[MessageStatus.Completed, "· 12:20 PM"], [MessageStatus.Running, "· 12:20–12:43 PM"]])(
    "ends with the reply, not with its background command that still runs, with the reply %s: %s", async (status, shown) => {
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task(BackgroundTaskStatus.Running, 21, null)]));
      feed.put(1, "m0", OrderedSteps.ran(0, "Build the site", 20), status, 20);
      setClock(43);
      await feed.openAsync();
      await Wait.until(() => expect(feed.shownTexts("nol-teamrun-work-line .nol-chip")).toEqual(["1 task running"]));

      expect(time()).toBe(shown);
    });

  it.each([BackgroundTaskStatus.Completed, BackgroundTaskStatus.Failed, BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Ended])(
    "ends when the reply ended, not when its last background command did, as %s", async status => {
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task(status, 21, 37)]));
    feed.put(1, "m0", [...OrderedSteps.ran(0, "Build the site", 20), OrderedSteps.said(2, ".", 20)], MessageStatus.Completed, 20);
    setClock(58);
    await feed.openAsync();
    await Wait.until(() => expect(BackgroundTaskStoreService.of(feed.context).finishedOf("c1")).toHaveLength(1));
    await feed.view.settleAsync();

    expect(time()).toBe("· 12:20 PM");
  });

  it.each([[BackgroundTaskStatus.Running, null], [BackgroundTaskStatus.Ended, 37]])(
    "ends when the reply ended while what its command left is %s", async (status, end) => {
      const { id, chatId, messageId, kind, startedAt, endedAt } = task(status, 21, end);
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([
        new BackgroundTask(id, chatId, messageId, kind, "npm start &", status, null, startedAt, endedAt, "", null, false, null, null, true)]));
      feed.put(1, "m0", [...OrderedSteps.ran(0, "Build the site", 20), OrderedSteps.said(2, ".", 20)], MessageStatus.Completed, 20);
      setClock(58);
      await feed.openAsync();
      await Wait.until(() => expect(BackgroundTaskStoreService.of(feed.context).tasksOf("c1")).toHaveLength(1));
      await feed.view.settleAsync();

      expect(time()).toBe("· 12:20 PM");
    });

  it("keeps the messages' own range in a line whose replies ran nothing, with no clock", async () => {
    feed.put(1, "m0", [OrderedSteps.said(0, ".", 20)], MessageStatus.Completed, 20, "Lead", 43).from("Alice", "Thanks.", 25);
    setClock(58);
    await feed.openAsync();

    expect([time(), clock().intervals.filter(t => t === Resources.clockIntervalMilliseconds)]).toEqual(["· 12:20–12:25 PM", []]);
  });

  describe.each([["no last text", []], ["a listed empty text", [OrderedSteps.said(1, ".", 43)]]] as const)(
    "with a reply that only thought and has %s", (_, said) => {
    const thought = [new MessageDetail(0, DetailKind.Reasoning, "Let me see what the build needs.", null, OtherChatsFeed.at(20)), ...said];

    it.each([MessageStatus.Completed, MessageStatus.Cancelled])("ends when the reply is %s, as it read while the reply worked", async status => {
      feed.put(1, "m0", thought, MessageStatus.Running, 20);
      setClock(43);
      await feed.openAsync();
      const working = time();
      await feed.putAsync(1, "m0", thought, status, 20, 43);
      setClock(58);
      await feed.view.settleAsync();

      expect([working, time()]).toEqual(["· 12:20–12:43 PM", "· 12:20–12:43 PM"]);
    });
  });

  it.each([[43, 30], [30, 43]])(
    "takes the end of each reply that worked or thought, and of none that only wrote, with ends at %s and %s", async (thoughtEnd, ranEnd) => {
    feed.put(1, "m0", [new MessageDetail(0, DetailKind.Reasoning, "Let me see.", null, OtherChatsFeed.at(20))], MessageStatus.Completed, 20, "Lead", thoughtEnd)
      .from("Alice", "Build it too.", 21)
      .put(3, "m2", [...OrderedSteps.ran(0, "Build the site", 21), OrderedSteps.said(2, ".", 21)], MessageStatus.Completed, 21, "Lead", ranEnd)
      .from("Carol", "Thanks.", 22).put(5, "m4", [OrderedSteps.said(0, ".", 22)], MessageStatus.Completed, 22, "Lead", 55);
    setClock(58);
    await feed.openAsync();

    expect(time()).toBe("· 12:20–12:43 PM");
  });
});
