/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  BackgroundTask,
  BackgroundTaskStatus,
  DetailKind,
  EventName,
  MessageDetail,
  MessageStatus,
  MethodName,
  SubAgent,
  SubAgentStatus
} from "@noldova/teamrun.protocol";
import { onTestFinished, vi } from "vitest";

import { CutNamesDirective } from "../../../../src/app/components/cut-names.directive";
import { Resources } from "../../../../src/resources";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe.each([false, true])("HistoryComponent with a name row whose reply's background work runs, last text only: %s", isLastTextOnly => {
  const at = (details: readonly MessageDetail[], minute: number): readonly MessageDetail[] => LineSteps.timed(details, minute);
  const command = (messageId: string): BackgroundTask =>
    new BackgroundTask("b1", "c1", messageId, "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "");
  const agent = (status: SubAgentStatus): MessageDetail => new MessageDetail(3, DetailKind.SubAgent, "Read the links",
    new SubAgent("a1", "Explore", "Read the links", null, status, true).toJson(), OtherChatsFeed.at(1));
  const name = (id: string = "m1"): string | null => feed.all(`[data-message-id=${id}] .name-work .name-text`).at(0)?.textContent.trim() ?? null;
  const chips = (): readonly string[] => feed.shownTexts(".nol-teamrun-running-tasks");
  let feed: OtherChatsFeed;
  let tasks: readonly BackgroundTask[];

  beforeEach(() => {
    tasks = [];
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 0);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
  });

  afterEach(() => feed.release());

  const endCommandAsync = async (): Promise<void> => {
    tasks = tasks.map(t => t.withEnd(BackgroundTaskStatus.Completed, 0, OtherChatsFeed.at(4)));
    for (const task of tasks)
      feed.context.emit(EventName.BackgroundTaskUpdated, task.toJson());
    await feed.passAsync(0);
  };
  const endAgentAsync = (): Promise<void> => feed.appendAsync(1, agent(SubAgentStatus.Completed));

  const namesAsync = async (ends: readonly (() => Promise<void>)[]): Promise<readonly (string | null)[]> => {
    await feed.openAsync();
    await feed.passAsync(2.5 * Resources.minuteMilliseconds);
    const seen = [name()];
    for (const end of ends) {
      await feed.passAsync(Resources.minuteMilliseconds);
      seen.push(name());
      await end();
    }
    return [...seen, name()];
  };

  it("says how long one ended reply worked while its background command runs, and the same once the command ends", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endCommandAsync])).toEqual(["Worked for 1s", "Worked for 1s", "Worked for 1s"]);
  });

  it("keeps the count of an ended reply's running tasks until the last one ends, and nothing in the row or under it moves then", async () => {
    tasks = [command("m1"), new BackgroundTask("b2", "c1", "m1", "codex", "npm run lint", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "")];
    feed.put(1, "m0", at([...LineSteps.ran, SampleData.detail(5, DetailKind.Text, "The tests run.")], 1), MessageStatus.Completed, 1);
    await feed.openAsync();
    const placed = (): readonly (readonly number[])[] => feed.all("[data-message-id=m1] .name-work .name-text, [data-message-id=m1] p").map(t => {
      const { left, top, height } = t.getBoundingClientRect();
      return [left, top, height];
    });
    const running = [chips(), placed()];
    await endCommandAsync();

    expect(running[0]).toEqual(["2 tasks running"]);
    expect([chips(), placed()]).toEqual([[], running[1]]);
  });

  it.each([MessageStatus.Running, MessageStatus.AwaitingApproval])("says a reply works from its start while it is %s, and how long it worked once it ends", async status => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), status, 1);
    const endReplyAsync = (): Promise<void> => feed.putAsync(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endReplyAsync, endCommandAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 1s", "Worked for 1s"]);
  });

  it("goes on saying how long an ended reply worked, with its command still running, once the person writes again and gets an answer", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).own("And the images?", 2).put(3, "m2", at(LineSteps.ran, 2), MessageStatus.Running, 2);
    await feed.openAsync();
    await feed.passAsync(2.5 * Resources.minuteMilliseconds);

    expect([name(), name("m3"), chips()]).toEqual(["Worked for 1s", "Working for 30s", ["1 task running"]]);
  });

  it("says how long an ended reply worked, with no count, after a restart that stopped its background command", async () => {
    tasks = [command("m1").withEnd(BackgroundTaskStatus.Stopped, null, OtherChatsFeed.at(2))];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);
    await feed.openAsync();

    expect([name(), chips()]).toEqual(["Worked for 1s", []]);
  });

  it("says how long a group's ended replies worked while a background command of one runs, and the same once it ends", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);

    expect(await namesAsync([endCommandAsync])).toEqual(["Worked for 2s", "Worked for 2s", "Worked for 2s"]);
  });

  it("keeps a later reply whose background command runs under the group's name row, which says how long both worked, also once the command ends", async () => {
    tasks = [command("m2")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);
    await feed.openAsync();
    await feed.passAsync(2.5 * Resources.minuteMilliseconds);
    const running = [name(), name("m2")];
    await endCommandAsync();

    expect([running, [name(), name("m2")]]).toEqual([["Worked for 2s", null], ["Worked for 2s", null]]);
  });

  it("counts from the group's first start while a later reply runs, and says how long both worked once it ends while a command still runs", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Running, 2);
    const endReplyAsync = (): Promise<void> => feed.putAsync(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);

    expect(await namesAsync([endReplyAsync, endCommandAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 2s", "Worked for 2s"]);
  });

  it("says how long an ended reply worked while its agent alone runs, and the same once the agent ends", async () => {
    feed.put(1, "m0", at([...LineSteps.ran, agent(SubAgentStatus.Running)], 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endAgentAsync])).toEqual(["Worked for 1s", "Worked for 1s", "Worked for 1s"]);
  });

  it.each(["the command", "the agent"])("says how long an ended reply worked while a command and an agent run and after each ends, %s first", async first => {
    tasks = [command("m1")];
    feed.put(1, "m0", at([...LineSteps.ran, agent(SubAgentStatus.Running)], 1), MessageStatus.Completed, 1);
    const ends = first === "the command" ? [endCommandAsync, endAgentAsync] : [endAgentAsync, endCommandAsync];

    expect(await namesAsync(ends)).toEqual(["Worked for 1s", "Worked for 1s", "Worked for 1s", "Worked for 1s"]);
  });

  it.each(["a background command", "a background task", "an agent"])(
    "says how long all replies of a name row worked while %s that only a joined wake's reply owns runs, and the same once it ends", async work => {
      const owned = work === "a background task"
        ? new BackgroundTask("b1", "c1", "m3", "claude", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(2), null, "", null, false, "Run the tests")
        : command("m3");
      tasks = work === "an agent" ? [] : [owned];
      feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).taskWake("The tests pass.", 2, "m1", work === "an agent" ? [agent(SubAgentStatus.Running)] : []);
      const endAsync = work === "an agent" ? (): Promise<void> => feed.appendAsync(3, agent(SubAgentStatus.Completed)) : endCommandAsync;

      const woken = isLastTextOnly ? `${Resources.workSeparator}1 task finished` : String.empty;

      expect(await namesAsync([endAsync])).toEqual(["Worked for 2s", "Worked for 2s", "Worked for 2s"].map(t => `${t}${woken}`));
    });

  it("says how long a reply worked while what its command left runs, and once that ends", async () => {
    tasks = [new BackgroundTask("b1", "c1", "m1", "codex", "npm start &", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "", null, false, null, null, true)];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endCommandAsync])).toEqual(["Worked for 1s", "Worked for 1s", "Worked for 1s"]);
    expect(feed.all(".nol-teamrun-running-tasks")).toHaveLength(0);
  });

  it("gives an ended reply with only text no time worked while its background command runs, only the command's count, and none once it ends", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at([SampleData.detail(0, DetailKind.Text, "The tests run.")], 1), MessageStatus.Completed, 1);

    const running = await namesAsync([(): Promise<void> => feed.passAsync(0)]);

    expect([running, chips()]).toEqual([[null, null, null], ["1 task running"]]);
    await endCommandAsync();
    expect([name(), chips()]).toEqual([null, []]);
  });
});

describe("HistoryComponent with a running reply under its name row", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]));
  });

  afterEach(() => feed.release());

  it("doesn't measure the name row again while the running reply under it grows", async () => {
    const text = (paragraphs: number): MessageDetail => new MessageDetail(3, DetailKind.Text, Array.from({ length: paragraphs }, () => "The links work.").join("\n\n"), null, OtherChatsFeed.at(1));
    const height = (): number => feed.all("[data-message-id=m1]").reduce((sum, t) => sum + t.getBoundingClientRect().height, 0);
    feed.own("Check the links.", 0).put(1, "m0", [...LineSteps.timed(LineSteps.ran, 1), text(1)], MessageStatus.Running, 1);
    await feed.openAsync();
    const checks = vi.spyOn(CutNamesDirective.prototype, "isCutFor");
    onTestFinished(() => checks.mockRestore());
    for (const paragraphs of [10, 20, 30]) {
      const before = height();
      await feed.appendAsync(1, text(paragraphs));
      await Wait.until(() => expect(height()).toBeGreaterThan(before + 100));
      await HistoryView.renderedFrameAsync();
    }

    const name = Required.of(feed.all("[data-message-id=m1] .name-work .name-text")[0]).textContent.trim();
    expect([name.startsWith("Working for"), checks.mock.results.length > 0, checks.mock.results.every(t => t.value === true)]).toEqual([true, true, true]);
  });
});

describe("HistoryComponent with an agent and then a task running under an ended reply's name row", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it.each([
    ["on a row of their own, 30.75rem", "30.75rem", "Worked for 1s", "Worked for 1s · 2 messages to Dan…"],
    ["beside a shorter line, 41.5rem", "41.5rem", "Worked for 1s · 2 messages to Dan, Carol", "Worked for 1s"]
  ])("fits the row's words again as a task starts and ends beside the agent, with both %s wide", async (_, width, withAgent, withBoth) => {
    const agent = new MessageDetail(9, DetailKind.SubAgent, "Read the links",
      new SubAgent("a1", "Explore", "Read the links", null, SubAgentStatus.Running, true).toJson(), OtherChatsFeed.at(1));
    const task = new BackgroundTask("b1", "c1", "m1", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "");
    feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, true);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]));
    feed.own("Check the links.", 0).put(1, "m0", [...LineSteps.timed([...LineSteps.ran, ...SendSteps.sent(3, "Dan"), ...SendSteps.sent(5, "Carol")], 1),
      agent, SampleData.detail(20, DetailKind.Text, "The links work.")], MessageStatus.Completed, 1);
    const shows = (words: string, chip: string): Promise<void> => Wait.until(() =>
      expect([feed.shownTexts("[data-message-id=m1] .name-work .name-text"), feed.shownTexts(".nol-teamrun-running-tasks")]).toEqual([[words], [chip]]));
    await feed.openAsync();
    await shows(withAgent, "1 agent running");
    feed.context.emit(EventName.BackgroundTaskUpdated, task.toJson());
    await shows(withBoth, "1 task, 1 agent running");
    feed.context.emit(EventName.BackgroundTaskUpdated, task.withEnd(BackgroundTaskStatus.Completed, 0, OtherChatsFeed.at(4)).toJson());
    await shows(withAgent, "1 agent running");
  });
});
