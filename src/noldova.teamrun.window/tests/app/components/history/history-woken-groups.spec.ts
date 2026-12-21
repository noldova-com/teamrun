/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BackgroundTask, BackgroundTaskStatus, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WokenGroupCase } from "../../../fixtures/woken-group-case.fixture";

describe("HistoryComponent with replies the person didn't start", () => {
  const chipOnName = ".nol-message-header .nol-teamrun-running-tasks";
  let feed: OtherChatsFeed;
  const started = (f: OtherChatsFeed): OtherChatsFeed => f.own("Check the release.", 0).reply("Asked the team.", 0);
  const wakes: Readonly<Record<string, WokenGroupCase>> = {
    "messages from other chats": new WokenGroupCase(f => started(f).from("Bob", "Tests pass.", 1).reply("Noted.", 1).from("Carol", "Docs done.", 2).reply("Merged.", 2),
      ["m3", "m5"]),
    "a chat's replies": new WokenGroupCase(f => started(f).woken(["Bob"], 1).reply("Noted.", 1).woken(["Carol"], 2).reply("Merged.", 2), ["m3", "m5"]),
    "a command": new WokenGroupCase(f => started(f).taskWake("Noted.", 1, "m1").taskWake("Merged.", 2, "m1"), ["m3", "m5"]),
    "a sub-agent": new WokenGroupCase(f => started(f).taskEnded("subAgent", 1, "m1", [SampleData.detail(1, DetailKind.Text, "Noted.")])
      .taskEnded("subAgent", 2, "m1", [SampleData.detail(1, DetailKind.Text, "Merged.")]), ["m3", "m5"]),
    "a background task": new WokenGroupCase(f => started(f).claudeWake("Noted.", 1).claudeWake("Merged.", 2), ["m2", "m3"])
  };
  const ends: Readonly<Record<string, (f: OtherChatsFeed) => OtherChatsFeed>> = {
    "a message from the person": f => started(f).own("And the notes?", 1).reply("Writing them.", 1),
    "a message from another sender": f => started(f).fromWithNote("Bob", "Tests pass.", "Bob's message was cut.", 1).reply("Noted.", 1),
    "a new day": f => started(f).from("Bob", "Tests pass.", 24 * 60).reply("Noted.", 24 * 60),
    "a long gap": f => started(f).from("Bob", "Tests pass.", 30).reply("Noted.", 30)
  };

  afterEach(() => feed.release());

  const shownNames = (): readonly string[] => feed.all("nol-teamrun-history-message .nol-message-author").filter(t => t.checkVisibility())
    .map(t => (t.textContent ?? "").trim());
  const shownAvatars = (): number => feed.all("nol-teamrun-history-message .nol-message-avatar").filter(t => t.checkVisibility()).length;
  const shownWork = (): readonly string[] => feed.all("nol-teamrun-running-work").filter(t => t.checkVisibility())
    .map(t => (t.textContent ?? "").replaceAll(/\s+/gu, " ").trim());

  const running = (replies: readonly string[]): readonly BackgroundTask[] => replies.map((t, index) => new BackgroundTask(`b${index}`, "c1", t, "codex", "npm test",
    BackgroundTaskStatus.Running, null, SampleData.timestamp, null, ""));

  it.each(Object.keys(wakes).flatMap(kind => [false, true].map(isLastTextOnly => ({ kind, isLastTextOnly }))))(
    "shows one name and avatar for a teammate's replies woken by $kind, and one count of their running tasks, on the name row, which opens every reply's tasks, with only a reply's last text shown $isLastTextOnly",
    async ({ kind, isLastTextOnly }) => {
      const wake = wakes[kind];
      if (Object.isUndefined(wake))
        throw new TypeError(kind);
      feed = wake.build(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, isLastTextOnly);
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(running(wake.replies)));
      await feed.openAsync();
      await Wait.until(() => expect(shownWork().length).toBeGreaterThan(0), MarkdownWait.coldImport);
      await feed.view.settleAsync();

      expect([shownNames(), shownAvatars(), shownWork(), feed.shownTexts(chipOnName)]).toEqual([["Lead"], 1, ["2 tasks running"], ["2 tasks running"]]);
      await feed.clickAsync(`${chipOnName} button`);
      expect([feed.context.shownViews, BackgroundTaskStoreService.of(feed.context).asked()?.taskIds])
        .toEqual([[Resources.backgroundTasksViewName], ["b0", "b1"]]);
    });

  it.each([false, true])(
    "counts a line's running tasks on the name over it, leaves Stop on the line for that line's reply, and no row there once it ended, with only a reply's last text shown %s",
    async isLastTextOnly => {
      feed = started(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, isLastTextOnly).from("Bob", "Tests pass.", 1).reply("Noted.", 1)
        .from("Carol", "Docs done.", 2).put(5, "m4", LineSteps.timed(LineSteps.ran, 2), MessageStatus.Running, 2);
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(running(["m3", "m5"])));
      await feed.openAsync();
      await Wait.until(() => expect(shownWork()).toEqual(["2 tasks running"]), MarkdownWait.coldImport);
      const working = [feed.shownTexts(chipOnName), feed.all(".work-live .work-stop").length];
      feed.context.answer(MethodName.MessageCancel, () => new Promise(() => undefined));
      await feed.clickAsync(".work-live .work-stop");
      const stopped = feed.context.allParametersOf(MethodName.MessageCancel);
      await feed.putAsync(5, "m4", LineSteps.timed(LineSteps.ran, 2), MessageStatus.Completed, 2);
      await feed.view.settleAsync();

      expect([working, stopped]).toEqual([[["2 tasks running"], 1], [{ messageId: "m5" }]]);
      expect([shownWork(), feed.shownTexts(chipOnName), feed.all(".work-live").length]).toEqual([["2 tasks running"], ["2 tasks running"], 0]);
    });

  it.each([{ isLastTextOnly: true, labels: ["time and count", "time"] }, { isLastTextOnly: false, labels: ["time"] }])(
    "keeps the time worked whole on the name row beside its running tasks at every width, and wraps the tasks to the name's edge, with only a reply's last text shown $isLastTextOnly", async expected => {
    const ran = (minute: number, text: string): readonly MessageDetail[] => [new MessageDetail(0, DetailKind.Command, "> npm test\nPassed.",
      { tool: "Bash", toolUseId: `b${minute}` }, OtherChatsFeed.at(minute)), SampleData.detail(1, DetailKind.Text, text)];
    feed = new OtherChatsFeed().own("Check the release.", 0).put(1, "m0", ran(0, "Asked the team."), MessageStatus.Completed, 0)
      .from("Bob", "Tests pass.", 1).put(3, "m2", ran(1, "Noted."), MessageStatus.Completed, 1)
      .from("Carol", "Docs done.", 2).put(5, "m4", ran(2, "Merged."), MessageStatus.Completed, 2).set(Resources.showLastTextOnlySetting, expected.isLastTextOnly);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(running(["m3", "m5"])));
    await feed.openAsync();
    await Wait.until(() => expect(shownWork().length).toBeGreaterThan(0), MarkdownWait.coldImport);
    const header = (): HTMLElement => Required.of(feed.all("[data-message-id=m1] .nol-message-header")[0]);
    const text = (): HTMLElement => Required.of(header().querySelector<HTMLElement>(".name-text"));
    const chip = (): HTMLElement => Required.of(header().querySelector<HTMLElement>("nol-teamrun-running-work"));
    const apart = (a: DOMRect, b: DOMRect): boolean => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
    const inside = (a: DOMRect, b: DOMRect): boolean => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
    const labels = new Set<string>();
    const places = new Set<string>();
    const wrong: string[] = [];
    for (let width = 640; width >= 220; width -= 6) {
      feed.view.element().style.width = `${width}px`;
      await feed.view.settleAsync();
      const label = text().getBoundingClientRect();
      const box = chip().getBoundingClientRect();
      const worked = text().closest(".name-fit")?.getAttribute("data-worked") ?? String.empty;
      const shown = text().textContent.trim();
      labels.add(shown === worked ? "time" : shown.startsWith(`${worked}${Resources.workSeparator}`) ? "time and count" : shown);
      const isWrapped = box.top >= label.bottom - 0.5;
      const edge = Required.of(header().querySelector(".nol-message-author")).getBoundingClientRect().left;
      places.add(isWrapped ? "wrapped" : "beside");
      if (!worked.startsWith(Resources.formatWorkingFor(String.empty)) || text().scrollWidth > text().clientWidth || !apart(label, box)
        || isWrapped && Math.abs(box.left - edge) > 0.5 || !inside(box, header().getBoundingClientRect()) || feed.all("nol-teamrun-running-work").length !== 1)
        wrong.push(`${width}px: ${shown}`);
    }

    expect([[...labels], [...places].sort(), wrong]).toEqual([expected.labels, ["beside", "wrapped"], []]);
  });

  it.each(Object.keys(ends))("starts a new name and avatar after %s", async kind => {
    const build = ends[kind];
    if (Object.isUndefined(build))
      throw new TypeError(kind);
    feed = build(new OtherChatsFeed());
    await feed.openAsync();
    await Wait.until(() => expect(shownNames().length).toBeGreaterThan(0), MarkdownWait.coldImport);
    await feed.view.settleAsync();

    expect([shownNames(), shownAvatars()]).toEqual([["Lead", "Lead"], 2]);
  });
});
