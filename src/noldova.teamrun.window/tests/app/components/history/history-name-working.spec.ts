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

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe.each([false, true])("HistoryComponent with a name row whose reply's background work runs, last text only: %s", isLastTextOnly => {
  const at = (details: readonly MessageDetail[], minute: number): readonly MessageDetail[] => LineSteps.timed(details, minute);
  const command = (messageId: string): BackgroundTask =>
    new BackgroundTask("b1", "c1", messageId, "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "");
  const agent = (status: SubAgentStatus): MessageDetail => new MessageDetail(3, DetailKind.SubAgent, "Read the links",
    new SubAgent("a1", "Explore", "Read the links", null, status, true).toJson(), OtherChatsFeed.at(1));
  const name = (id: string = "m1"): string | null => feed.all(`[data-message-id=${id}] .name-work .name-text`).at(0)?.textContent.trim() ?? null;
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

  it("says one reply works from its start while its background command runs, and how long it worked once the command ends", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endCommandAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 1s"]);
  });

  it("says a group works from its first start while an ended reply's background command runs, and how long all worked once it ends", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);

    expect(await namesAsync([endCommandAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 2s"]);
  });

  it("keeps a later reply whose background command runs under the group's name row, which works from the first start and says how long all worked once the command ends", async () => {
    tasks = [command("m2")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);
    await feed.openAsync();
    await feed.passAsync(2.5 * Resources.minuteMilliseconds);
    const running = [name(), name("m2")];
    await endCommandAsync();

    expect([running, [name(), name("m2")]]).toEqual([["Working for 1m 30s", null], ["Worked for 2s", null]]);
  });

  it("counts from the group's first start while a later reply runs, and goes on counting once it ends while a command still runs", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Running, 2);
    const endReplyAsync = (): Promise<void> => feed.putAsync(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);

    expect(await namesAsync([endReplyAsync, endCommandAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Working for 3m 30s", "Worked for 2s"]);
  });

  it("says a reply works while its agent alone runs, and how long it worked once the agent ends", async () => {
    feed.put(1, "m0", at([...LineSteps.ran, agent(SubAgentStatus.Running)], 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endAgentAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 1s"]);
  });

  it.each(["the command", "the agent"])("goes on counting while a command and an agent run until the last ends, %s first", async first => {
    tasks = [command("m1")];
    feed.put(1, "m0", at([...LineSteps.ran, agent(SubAgentStatus.Running)], 1), MessageStatus.Completed, 1);
    const ends = first === "the command" ? [endCommandAsync, endAgentAsync] : [endAgentAsync, endCommandAsync];

    expect(await namesAsync(ends)).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Working for 3m 30s", "Worked for 1s"]);
  });

  it.each(["a background command", "a background task", "an agent"])(
    "counts a name row from its first start while %s that only a joined wake's reply owns runs, and how long all worked once it ends", async work => {
      const owned = work === "a background task"
        ? new BackgroundTask("b1", "c1", "m3", "claude", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(2), null, "", null, false, "Run the tests")
        : command("m3");
      tasks = work === "an agent" ? [] : [owned];
      feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).taskWake("The tests pass.", 2, "m1", work === "an agent" ? [agent(SubAgentStatus.Running)] : []);
      const endAsync = work === "an agent" ? (): Promise<void> => feed.appendAsync(3, agent(SubAgentStatus.Completed)) : endCommandAsync;

      const woken = isLastTextOnly ? `${Resources.workSeparator}1 task finished` : String.empty;

      expect(await namesAsync([endAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 2s"].map(t => `${t}${woken}`));
    });

  it("says how long a reply worked while what its command left runs, and once that ends", async () => {
    tasks = [new BackgroundTask("b1", "c1", "m1", "codex", "npm start &", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "", null, false, null, null, true)];
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endCommandAsync])).toEqual(["Worked for 1s", "Worked for 1s", "Worked for 1s"]);
    expect(feed.all(".nol-teamrun-running-tasks")).toHaveLength(0);
  });

  it("gives a reply with only text a name row that says it works while its background command runs, and none once the command ends", async () => {
    tasks = [command("m1")];
    feed.put(1, "m0", at([SampleData.detail(0, DetailKind.Text, "The tests run.")], 1), MessageStatus.Completed, 1);

    expect(await namesAsync([endCommandAsync])).toEqual(["Working for 1m 30s", "Working for 2m 30s", null]);
  });
});
