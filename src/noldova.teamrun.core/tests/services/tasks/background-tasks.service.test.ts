/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { BackgroundTasksService, EventHub, Resources as CoreResources, TaskEnd, TaskStart } from "@noldova/teamrun.core";
import { BackgroundTask, BackgroundTaskClearParams, BackgroundTaskIdParams, BackgroundTaskListParams, BackgroundTaskOutputPayload, BackgroundTaskPage,
  BackgroundTasksClearedPayload, BackgroundTaskStatus, ChatIdParams, ErrorCode, EventName, MethodName, Request, Resources } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { RecordingEventListener } from "../../fixtures/recording-event-listener.fixture.js";
import { RecordedTasksService } from "../../fixtures/recorded-tasks-service.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class BackgroundTasksServiceTests {
  private static readonly later: string = "9999-12-31T23:59:59.999Z";

  @TestMethod
  public async startsATaskOnceAndPublishesIt(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();

    const started = await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev", () => Promise.resolve()));
    const again = await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev --again", () => Promise.resolve()));
    service.forget(["conv-2"]);
    const forgotten = await service.startAsync("conv-2", "msg-2", "codex", new TaskStart("item-2", "npm test", () => Promise.resolve()));

    const tasks = await service.listAsync(new ChatIdParams("conv-1"));
    Assert.areEqual(JSON.stringify([started?.id]), JSON.stringify(tasks.map(t => t.id)));
    Assert.isNull(again);
    Assert.isNull(forgotten);
    Assert.areEqual("npm run dev", Listed.at(tasks, 0).command);
    Assert.areEqual("msg-1", Listed.at(tasks, 0).messageId);
    Assert.areEqual("codex", Listed.at(tasks, 0).kind);
    Assert.areEqual(BackgroundTaskStatus.Running, Listed.at(tasks, 0).status);
    Assert.areEqual(1, listener.count(EventName.BackgroundTaskUpdated));
    Assert.areEqual(Listed.at(tasks, 0).id, BackgroundTask.fromJson(Listed.at(listener.events, 0).payload).id);
  }

  @TestMethod
  public async leavesARunningTaskListedAsRunningWithItsOutputOnCloseWithNoDatabase(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("running", "npm run dev", () => Promise.resolve()));
    service.write("msg-1", "running", "serving\n");

    await service.closeAsync();

    const task = await BackgroundTasksServiceTests.firstAsync(service);
    const output = (await service.readAsync(new BackgroundTaskIdParams(task.id))).output;
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Running, "serving\n"]), JSON.stringify([task.status, output]));
  }

  @TestMethod
  public async namesTheSubAgentATaskRuns(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();

    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("task-1", "Explore the code", () => Promise.resolve(), "toolu_1"));
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("task-2", "npm test", () => Promise.resolve(), " "));
    await service.endAsync("msg-1", new TaskEnd("task-1", BackgroundTaskStatus.Stopped));

    Assert.areEqual(JSON.stringify([null, "toolu_1"]), JSON.stringify((await service.listAsync(new ChatIdParams("conv-1"))).map(t => t.subAgentId)));
    Assert.areEqual("toolu_1", BackgroundTask.fromJson(listener.last().payload).subAgentId);
  }

  @TestMethod
  public async gathersOutputThenPublishesTheRestBeforeTheEnd(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create(20);
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));

    service.write("msg-1", "item-1", "one ");
    service.write("msg-1", "item-1", "two\n");
    await listener.next(EventName.BackgroundTaskOutput);
    service.write("msg-1", "item-1", "three\n");
    await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Failed, 1));

    const outputs = listener.events.filter(t => t.name === EventName.BackgroundTaskOutput).map(t => BackgroundTaskOutputPayload.fromJson(t.payload).text);
    Assert.areEqual(JSON.stringify(["one two\n", "three\n"]), JSON.stringify(outputs));
    Assert.areEqual(EventName.BackgroundTaskUpdated, listener.last().name);
    const ended = BackgroundTask.fromJson(listener.last().payload);
    Assert.areEqual(BackgroundTaskStatus.Failed, ended.status);
    Assert.areEqual(1, ended.exitCode);
    Assert.areEqual("one two\nthree\n", ended.output);
    Assert.isNotNull(ended.endedAt);
  }

  @TestMethod
  public async publishesOnlyTheLatestKeptCharactersOfOutputGatheredBetweenPublishes(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create(20);
    const flood = "x".repeat(Resources.maximumBackgroundTaskOutput);
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));

    service.write("msg-1", "item-1", "head ");
    service.write("msg-1", "item-1", flood);
    await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));

    const outputs = listener.events.filter(t => t.name === EventName.BackgroundTaskOutput).map(t => BackgroundTaskOutputPayload.fromJson(t.payload).text);
    Assert.areEqual(JSON.stringify([flood.length]), JSON.stringify(outputs.map(t => t.length)));
    Assert.areEqual(flood, outputs.join(String.empty));
  }

  @TestMethod
  public async ignoresOutputAndEndsForUnknownOrEndedTasks(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("bash-1", "sleep 5", () => Promise.resolve()));
    await service.endAsync("msg-1", new TaskEnd("bash-1", BackgroundTaskStatus.Completed));

    service.write("msg-1", "bash-1", "late");
    service.write("msg-1", "bash-2", "unknown");
    service.write("msg-2", "bash-1", "other reply");
    await service.endAsync("msg-1", new TaskEnd("bash-1", BackgroundTaskStatus.Failed, 2));
    await service.endAsync("msg-2", new TaskEnd("bash-1", BackgroundTaskStatus.Failed, 2));
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("bash-3", "npm test", () => Promise.resolve()));
    service.write("msg-1", "bash-3", "live");
    await listener.next(EventName.BackgroundTaskOutput);

    const task = (await service.listAsync(new ChatIdParams("conv-1"))).find(t => t.command === "sleep 5");
    Assert.isDefined(task);
    Assert.areEqual(BackgroundTaskStatus.Completed, task.status);
    Assert.isNull(task.exitCode);
    Assert.areEqual(String.empty, task.output);
    Assert.areEqual(1, listener.count(EventName.BackgroundTaskOutput));
    Assert.areEqual(3, listener.count(EventName.BackgroundTaskUpdated));
  }

  @TestMethod
  public async listsRunningTasksFirstThenEndedOnesByTheirEndWithinOneMillisecond(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    for (const id of ["a", "b", "c", "d"])
      await service.startAsync("conv-1", "msg-1", "codex", new TaskStart(id, `run ${id}`, () => Promise.resolve()));
    await service.startAsync("conv-2", "msg-9", "codex", new TaskStart("x", "elsewhere", () => Promise.resolve()));
    await service.endAsync("msg-1", new TaskEnd("b", BackgroundTaskStatus.Completed, 0));
    await service.endAsync("msg-1", new TaskEnd("a", BackgroundTaskStatus.Stopped));

    const commands = (await service.listAsync(new ChatIdParams("conv-1"))).map(t => t.command);

    Assert.areEqual(JSON.stringify(["run d", "run c", "run a", "run b"]), JSON.stringify(commands));
  }

  @TestMethod
  public async pagesFinishedCommandsAfterEveryRunningTaskAndLeavesFinishedSubAgentsOut(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    for (const id of ["a", "b", "c", "d", "e"])
      await service.startAsync("conv-1", "msg-1", "codex", new TaskStart(id, `run ${id}`, () => Promise.resolve()));
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("s", "Explore", () => Promise.resolve(), "toolu_1"));
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("t", "Review", () => Promise.resolve(), "toolu_2"));
    for (const id of ["b", "c", "d", "s"])
      await service.endAsync("msg-1", new TaskEnd(id, BackgroundTaskStatus.Completed, 0));
    const commandsOf = (page: BackgroundTaskPage): string => `${page.tasks.map(t => t.command).join(",")}:${page.hasLater}:${page.count}`;

    const first = await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 2));
    const second = await service.pageAsync(new BackgroundTaskListParams("conv-1", Listed.at(first.tasks, -1).id, 2));
    const all = await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 3));
    const gone = await service.pageAsync(new BackgroundTaskListParams("conv-1", "gone", 2));
    const running = await service.pageAsync(new BackgroundTaskListParams("conv-1", (await BackgroundTasksServiceTests.firstAsync(service)).id, 2));

    Assert.areEqual("Review,run e,run a,run d,run c:true:3", commandsOf(first));
    Assert.areEqual("run b:false:3", commandsOf(second));
    Assert.areEqual("Review,run e,run a,run d,run c,run b:false:3", commandsOf(all));
    Assert.areEqual(":false:3", commandsOf(gone));
    Assert.areEqual(":false:3", commandsOf(running));
    Assert.areEqual(":false:0", commandsOf(await service.pageAsync(new BackgroundTaskListParams("conv-2", null, 2))));
  }

  @TestMethod
  public async pagesOnFromItsCursorWithoutARepeatOrASkipWhenTasksEndBetweenTwoPages(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    for (const id of ["a", "b", "c", "d", "e"])
      await service.startAsync("conv-1", "msg-1", "codex", new TaskStart(id, `run ${id}`, () => Promise.resolve()));
    for (const id of ["b", "c", "d", "e"])
      await service.endAsync("msg-1", new TaskEnd(id, BackgroundTaskStatus.Completed, 0));
    const commandsOf = (page: BackgroundTaskPage): string => `${page.tasks.map(t => t.command).join(",")}:${page.hasLater}:${page.count}`;

    const first = await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 2));
    await service.endAsync("msg-1", new TaskEnd("a", BackgroundTaskStatus.Stopped));
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("f", "run f", () => Promise.resolve()));
    await service.endAsync("msg-1", new TaskEnd("f", BackgroundTaskStatus.Completed, 0));
    const second = await service.pageAsync(new BackgroundTaskListParams("conv-1", Listed.at(first.tasks, -1).id, 2));
    const fresh = await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 2));

    Assert.areEqual("run a,run e,run d:true:4", commandsOf(first));
    Assert.areEqual("run c,run b:false:6", commandsOf(second));
    Assert.areEqual("run f,run a:true:6", commandsOf(fresh));
  }

  @TestMethod
  public async pagesAndClearsAChatWhoseTasksAreMoreThanOneFrameHoldsAndReadsACutCommandWhole(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    const frame = 16 * 1024 * 1024;
    const count = 1700;
    for (let index = 0; index < count; index++) {
      await service.startAsync("conv-1", "msg-1", "codex", new TaskStart(`item-${index}`, `${index} ${"x".repeat(10_000)}`, () => Promise.resolve()));
      await service.endAsync("msg-1", new TaskEnd(`item-${index}`, BackgroundTaskStatus.Completed, 0));
    }
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("running", "npm run dev", () => Promise.resolve()));

    let page = await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 500));
    const pages = [page];
    while (page.hasLater) {
      page = await service.pageAsync(new BackgroundTaskListParams("conv-1", Listed.at(page.tasks, -1).id, 500));
      pages.push(page);
    }

    const tasks = pages.flatMap(t => t.tasks);
    const finished = tasks.filter(t => !t.isRunning);
    const earliest = Listed.at(finished, 0);
    Assert.isTrue(JSON.stringify((await service.listAsync(new ChatIdParams("conv-1"))).map(t => t.toJson())).length > frame);
    Assert.isTrue(pages.every(t => JSON.stringify(t.toJson()).length < frame / 2));
    Assert.areEqual(`4:${count + 1}:${count}:${count}`, [pages.length, new Set(tasks.map(t => t.id)).size, finished.length,
      Listed.at(pages, 0).count].join(":"));
    Assert.isTrue(finished.every(t => t.commandCut && t.command.length === Resources.maximumListedCommand && Object.isNull(t.output)));
    Assert.areEqual(`${count - 1} ${"x".repeat(10_000)}`, (await service.readAsync(new BackgroundTaskIdParams(earliest.id))).command);

    const cleared = await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", BackgroundTasksServiceTests.later));

    Assert.areEqual(count, cleared.count);
    Assert.areEqual("npm run dev:false:0", [(await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 500))).tasks.map(t => t.command).join(","),
      (await service.pageAsync(new BackgroundTaskListParams("conv-1", earliest.id, 500))).hasLater, (await service.pageAsync(new BackgroundTaskListParams("conv-1", null, 500))).count].join(":"));
  }

  @TestMethod
  public async keepsTheReplyThatStartedAClearedTaskKnownUntilItsChatIsGone(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    for (const chat of ["1", "2"]) {
      await service.startAsync(`conv-${chat}`, `msg-${chat}`, "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
      await service.endAsync(`msg-${chat}`, new TaskEnd("item-1", BackgroundTaskStatus.Completed));
      await service.clearFinishedAsync(new BackgroundTaskClearParams(`conv-${chat}`, BackgroundTasksServiceTests.later));
    }
    const owners = (): string => ["conv-1", "conv-2"].map(t => service.ownersOf(t, ["item-1"]).join()).join(" ");

    const known = owners();
    service.forget(["conv-1"]);

    Assert.areEqual("msg-1 msg-2| msg-2", `${known}|${owners()}`);
    Assert.areEqual(0, (await service.listAsync(new ChatIdParams("conv-2"))).length);
  }

  @TestMethod
  public async stopsThroughTheProviderAndAnswersWithTheReportedEnd(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    let stops = 0;
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev", () => {
      stops += 1;
      queueMicrotask(() => {
        void service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Stopped, 143));
      });
      return Promise.resolve();
    }));
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    const stopped = await service.stop(new BackgroundTaskIdParams(id));
    const again = await service.stop(new BackgroundTaskIdParams(id));

    Assert.areEqual(BackgroundTaskStatus.Stopped, stopped.status);
    Assert.areEqual(143, stopped.exitCode);
    Assert.areEqual(BackgroundTaskStatus.Stopped, again.status);
    Assert.areEqual(1, stops);
  }

  @TestMethod
  public async answersWithTheRunningTaskWhenTheProviderReportsNoEndInTime(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create(0, 20);
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev", () => Promise.resolve()));
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    const answered = await service.stop(new BackgroundTaskIdParams(id));

    Assert.areEqual(BackgroundTaskStatus.Running, answered.status);
  }

  @TestMethod
  public async failsAStopTheProviderRefusesWithItsReason(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("bash-1", "sleep 60", () => Promise.reject(new Error("No task found with ID bash-1"))));
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    const exception = await Assert.throwsAsync(() => service.stop(new BackgroundTaskIdParams(id)), ServiceException);

    Assert.areEqual(ErrorCode.ProviderError, exception.info.name);
    Assert.areEqual("The task could not be stopped: No task found with ID bash-1", exception.info.message);
    Assert.areEqual(BackgroundTaskStatus.Running, (await BackgroundTasksServiceTests.firstAsync(service)).status);
  }

  @TestMethod
  public async failsAStopRefusedWithoutAnErrorWithWhatTheProviderGave(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("bash-1", "sleep 60", () => Promise.reject("busy")));
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    const exception = await Assert.throwsAsync(() => service.stop(new BackgroundTaskIdParams(id)), ServiceException);

    Assert.areEqual("The task could not be stopped: busy", exception.info.message);
  }

  @TestMethod
  public async failsAStopWhoseTaskEndsAndIsClearedWhileItWaits(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev", async () => {
      await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
      await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", BackgroundTasksServiceTests.later));
    }));
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    const exception = await Assert.throwsAsync(() => service.stop(new BackgroundTaskIdParams(id)), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, exception.info.name);
    Assert.areEqual(0, (await service.listAsync(new ChatIdParams("conv-1"))).length);
  }

  @TestMethod
  public async answersWithTheTaskAsItWasWhenItsChatIsDeletedDuringTheStop(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev", () => {
      service.forget(["conv-1"]);
      return Promise.resolve();
    }));
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    const answered = await service.stop(new BackgroundTaskIdParams(id));

    Assert.areEqual(id, answered.id);
    Assert.areEqual(BackgroundTaskStatus.Running, answered.status);
    Assert.areEqual(0, (await service.listAsync(new ChatIdParams("conv-1"))).length);
  }

  @TestMethod
  public async failsAStopOfAnUnknownTask(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();

    const exception = await Assert.throwsAsync(() => service.stop(new BackgroundTaskIdParams("missing")), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, exception.info.name);
  }

  @TestMethod
  public async clearsAChatsFinishedTasksKeepingItsRunningOnesAndOtherChats(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-2", "npm run lint", () => Promise.resolve()));
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-3", "npm run dev", () => Promise.resolve()));
    await service.startAsync("conv-2", "msg-2", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
    await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await service.endAsync("msg-1", new TaskEnd("item-2", BackgroundTaskStatus.Failed, 1));
    await service.endAsync("msg-2", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    const finished = (await service.listAsync(new ChatIdParams("conv-1"))).filter(t => !t.isRunning).map(t => t.id).sort();

    const cleared = await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", BackgroundTasksServiceTests.later));
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
    service.write("msg-1", "item-2", "late\n");
    const again = await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", BackgroundTasksServiceTests.later));

    Assert.areEqual("conv-1", cleared.chatId);
    Assert.areEqual(finished.length, cleared.count);
    Assert.areEqual("npm run dev", (await service.listAsync(new ChatIdParams("conv-1"))).map(t => t.command).join(","));
    Assert.areEqual(1, (await service.listAsync(new ChatIdParams("conv-2"))).length);
    Assert.areEqual(0, again.count);
    const published = listener.events.filter(t => t.name === EventName.BackgroundTasksCleared).map(t => BackgroundTasksClearedPayload.fromJson(t.payload));
    Assert.areEqual(1, published.length);
    Assert.areEqual(JSON.stringify(cleared.toJson()), JSON.stringify(Listed.at(published, 0).toJson()));
  }

  @TestMethod
  public async keepsATaskThatEndsAfterTheOnesAskedAboutThoughTheClearRunsLaterAndInTheSameMillisecond(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();
    const now = Date.now;
    Date.now = () => Date.parse("2026-11-02T12:00:00.000Z");
    try {
      await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
      const late = await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-2", "npm run dev", () => Promise.resolve()));
      await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));

      const asked = (await service.listAsync(new ChatIdParams("conv-1"))).find(t => !t.isRunning);
      await service.endAsync("msg-1", new TaskEnd("item-2", BackgroundTaskStatus.Completed, 0));
      const cleared = await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", String(asked?.endedAt)));

      const updates = listener.events.filter(t => t.name === EventName.BackgroundTaskUpdated);
      const ended = BackgroundTask.fromJson(Listed.at(updates, -1).payload);
      Assert.areEqual(late?.id, ended.id);
      Assert.isNotNull(ended.endedAt);
      Assert.isTrue(ended.endedAt > cleared.clearedAt);
      Assert.areEqual(1, cleared.count);
      Assert.areEqual(JSON.stringify([[late?.id, "Completed"]]), JSON.stringify((await service.listAsync(new ChatIdParams("conv-1"))).map(t => [t.id, t.status])));
    }
    finally {
      Date.now = now;
    }
  }

  @TestMethod
  public async keepsAFinishedSubAgentsRecordWhenTheFinishedTasksAreCleared(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("item-1", "npm test", () => Promise.resolve()));
    await service.startAsync("conv-1", "msg-1", "claude", new TaskStart("item-2", "Explore", () => Promise.resolve(), "toolu_1"));
    await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await service.endAsync("msg-1", new TaskEnd("item-2", BackgroundTaskStatus.Completed, 0));

    const cleared = await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", BackgroundTasksServiceTests.later));

    Assert.areEqual("1:Explore", `${cleared.count}:${(await service.listAsync(new ChatIdParams("conv-1"))).map(t => t.command).join(",")}`);
  }

  @TestMethod
  public async keepsAClearedTaskForgottenWhenAnotherChatIsDeleted(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
    await service.startAsync("conv-2", "msg-2", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));
    await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await service.clearFinishedAsync(new BackgroundTaskClearParams("conv-1", BackgroundTasksServiceTests.later));

    service.forget(["conv-2"]);
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm test", () => Promise.resolve()));

    Assert.areEqual(0, (await service.listAsync(new ChatIdParams("conv-1"))).length);
  }

  @TestMethod
  public async forgetsTheTasksOfDeletedChats(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("item-1", "npm run dev", () => Promise.resolve()));
    await service.startAsync("conv-2", "msg-2", "codex", new TaskStart("item-1", "npm run dev", () => Promise.resolve()));

    service.forget(["conv-1"]);
    await service.endAsync("msg-1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));

    Assert.areEqual(0, (await service.listAsync(new ChatIdParams("conv-1"))).length);
    Assert.areEqual(1, (await service.listAsync(new ChatIdParams("conv-2"))).length);
    Assert.areEqual(2, listener.count(EventName.BackgroundTaskUpdated));
  }

  @TestMethod
  public async stopsADeletedChatsRunningTasksAndATaskItStartsAfterTheDelete(): Promise<void> {
    const { service, listener } = BackgroundTasksServiceTests.create();
    const stopped: string[] = [];
    const start = (messageId: string, id: string, chatId: string = "conv-1"): Promise<BackgroundTask | null> =>
      service.startAsync(chatId, messageId, "codex", new TaskStart(id, `run ${id}`, () => {
        stopped.push(id);
        return ["b", "late"].includes(id) ? Promise.reject(new Error("No such task.")) : Promise.resolve();
      }));
    await start("msg-1", "a");
    await start("msg-1", "b");
    await start("msg-1", "c");
    await start("msg-9", "x", "conv-2");
    await service.endAsync("msg-1", new TaskEnd("c", BackgroundTaskStatus.Completed, 0));

    service.forget(["conv-1"]);
    await start("msg-1", "late");
    await Promise.resolve();

    Assert.areEqual(JSON.stringify(["a", "b", "late"]), JSON.stringify(stopped));
    Assert.areEqual(0, (await service.listAsync(new ChatIdParams("conv-1"))).length);
    Assert.areEqual(1, (await service.listAsync(new ChatIdParams("conv-2"))).length);
    Assert.areEqual(5, listener.count(EventName.BackgroundTaskUpdated));
  }

  @TestMethod
  public async stopsTheRunningTasksOfRemovedRepliesOnlyAndLogsOneItCannotStop(): Promise<void> {
    const log = new RecordingLog();
    const service = new BackgroundTasksService(new EventHub(), 0, 50, log);
    const stopped: string[] = [];
    for (const id of ["kept", "gone", "refused"])
      await service.startAsync("conv-1", `msg-${id}`, "codex", new TaskStart(id, `run ${id}`, () => {
        stopped.push(id);
        return id === "refused" ? Promise.reject(new TypeError("No such task.")) : Promise.resolve();
      }));

    service.stopReplies(new Set(["msg-gone", "msg-refused", "msg-other"]));
    while (log.lines.length === 0)
      await ChangeSignal.next();

    const refused = service.listRunning().find(t => t.messageId === "msg-refused");
    Assert.areEqual("gone,refused", stopped.join(","));
    Assert.areEqual(CoreResources.formatRewoundTaskStopFailed(String(refused?.id), "TypeError"), log.lines.join("|"));
  }

  @TestMethod
  public async stopsATeammatesRunningTasksInOneChatOrEveryChatAndLeavesTheRest(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    const stopped: string[] = [];
    const start = (chatId: string, id: string, teammateId: string | null): Promise<BackgroundTask | null> =>
      service.startAsync(chatId, `msg-${id}`, "codex", new TaskStart(id, `run ${id}`, () => {
        stopped.push(id);
        return id === "refused" ? Promise.reject(new Error("No such task.")) : Promise.resolve();
      }), teammateId);
    await start("conv-1", "ada-1", "ada");
    await start("conv-1", "refused", "ada");
    await start("conv-1", "ended", "ada");
    await start("conv-1", "bob-1", "bob");
    await start("conv-1", "default", null);
    await start("conv-2", "ada-2", "ada");
    await start("conv-2", "bob-2", "bob");
    await service.endAsync("msg-ended", new TaskEnd("ended", BackgroundTaskStatus.Completed, 0));

    service.stopTeammate("ada", "conv-1");
    await Promise.resolve();
    const left = [...stopped];
    service.stopTeammate("bob", null);
    await Promise.resolve();

    Assert.areEqual(JSON.stringify(["ada-1", "refused"]), JSON.stringify(left));
    Assert.areEqual(JSON.stringify(["ada-1", "refused", "bob-1", "bob-2"]), JSON.stringify(stopped));
    Assert.areEqual(4, (await service.listAsync(new ChatIdParams("conv-1"))).filter(t => t.isRunning).length);
  }

  @TestMethod
  public async logsATeammatesTaskStopTheProviderRefusesByTheTaskAndTheFailureWithoutItsCommand(): Promise<void> {
    const log = new RecordingLog();
    const service = new BackgroundTasksService(new EventHub(), 0, 1000, log);
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("t1", "deploy --secret-flag", () => Promise.reject(new TypeError("No such task."))), "ada");
    const task = await BackgroundTasksServiceTests.firstAsync(service);

    service.stopTeammate("ada", null);
    for (let tick = 0; tick < 10 && log.lines.length === 0; tick++)
      await Promise.resolve();

    Assert.areEqual(JSON.stringify([`The background task ${task.id} of a teammate who left could not be stopped: TypeError.`]), JSON.stringify(log.lines));
    Assert.isTrue((await BackgroundTasksServiceTests.firstAsync(service)).isRunning);
  }

  @TestMethod
  public async letsAStopWhileATeammateStopRunsWaitOnItAndCallsTheProviderOnce(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    const answered = Promise.withResolvers<void>();
    let calls = 0;
    await service.startAsync("conv-1", "msg-1", "codex", new TaskStart("t1", "run t1", () => {
      calls += 1;
      return answered.promise;
    }), "ada");
    const id = (await BackgroundTasksServiceTests.firstAsync(service)).id;

    service.stopTeammate("ada", "conv-1");
    const stopping = service.stop(new BackgroundTaskIdParams(id));
    await service.endAsync("msg-1", new TaskEnd("t1", BackgroundTaskStatus.Stopped, 143));
    answered.resolve();
    const stopped = await stopping;

    Assert.areEqual(1, calls);
    Assert.areEqual(BackgroundTaskStatus.Stopped, stopped.status);
  }

  @TestMethod
  public async keepsWhatATaskIsForThroughItsStartTheDatabaseAndAReadOfItsOutput(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const start = new TaskStart("t1", "npm run dev", () => Promise.resolve(), null, true, "Start the dev server");
    const described = await host.tasks.startAsync(chat.id, "m1", "fake", start);
    Assert.isNotNull(described);
    const bare = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t2", "npm test");

    await host.tasks.closeAsync();
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const listed = await restarted.listAsync(new ChatIdParams(chat.id));
    const read = await restarted.readAsync(new BackgroundTaskIdParams(described.id));

    Assert.areEqual("Start the dev server", described.description);
    Assert.areEqual(`${bare.id}:null,${described.id}:Start the dev server`, listed.map(t => `${t.id}:${t.description}`).join());
    Assert.areEqual("Start the dev server", read.description);
  }

  @TestMethod
  public async keepsWhyATaskEndedThroughItsEventTheDatabaseAndAReadOfItsOutput(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reason = "TeamRun started Claude Code again because the model changed.";
    const started = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm run dev");

    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Ended, null, reason));
    const told = BackgroundTask.fromJson(host.listener.last().payload);
    await host.tasks.closeAsync();
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const listed = await restarted.listAsync(new ChatIdParams(chat.id));
    const read = await restarted.readAsync(new BackgroundTaskIdParams(started.id));

    Assert.areEqual(JSON.stringify([reason, [reason], reason]), JSON.stringify([told.endReason, listed.map(t => t.endReason), read.endReason]));
  }

  @TestMethod
  public async listsAChatsFinishedTasksAndOneTheCloseStoppedWithTheirStateExitCodeAndOutputAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const built = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm run build");
    host.tasks.write("m1", "t1", "built\n");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const failed = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t2", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t2", BackgroundTaskStatus.Failed, 2));
    const stopped = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t3", "npm run lint");
    await host.tasks.endAsync("m1", new TaskEnd("t3", BackgroundTaskStatus.Stopped));
    const serving = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t4", "npm run dev");
    host.tasks.write("m1", "t4", "serving\n");
    await BackgroundTasksServiceTests.startAsync(host.tasks, other.id, "t5", "npm run e2e");

    await host.tasks.closeAsync();
    await host.tasks.endAsync("m1", new TaskEnd("t4", BackgroundTaskStatus.Completed, 0));
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const listed = await restarted.listAsync(new ChatIdParams(chat.id));

    Assert.areEqual(JSON.stringify([[serving.id, "Stopped", null, "serving\n"], [stopped.id, "Stopped", null, ""], [failed.id, "Failed", 2, ""],
      [built.id, "Completed", 0, "built\n"]]), JSON.stringify(await Promise.all(listed.map(async t => [t.id, t.status, t.exitCode, (await restarted.readAsync(new BackgroundTaskIdParams(t.id))).output]))));
    Assert.areEqual("npm run dev,npm run lint,npm test,npm run build", listed.map(t => t.command).join());
    Assert.isTrue(listed.every(t => !Object.isNull(t.endedAt) && t.endedAt >= t.startedAt));
    Assert.areEqual("npm run e2e Stopped", (await restarted.listAsync(new ChatIdParams(other.id))).map(t => `${t.command} ${t.status}`).join());
  }

  @TestMethod
  public async readsATaskStillRunningWhenTeamRunEndedWithoutClosingAsStoppedWithNoDuration(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const running = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm run dev");
    host.tasks.write("m1", "t1", "serving\n");

    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const [listed] = await restarted.listAsync(new ChatIdParams(chat.id));
    const stopped = await restarted.stop(new BackgroundTaskIdParams(running.id));

    Assert.isDefined(listed);
    Assert.areEqual(JSON.stringify([running.id, "Stopped", null, "", running.startedAt]), JSON.stringify([listed.id, listed.status, listed.exitCode, listed.output,
      listed.startedAt]));
    Assert.areEqual(listed.startedAt, listed.endedAt);
    Assert.areEqual(listed.status, stopped.status);
    Assert.areEqual(BackgroundTaskStatus.Running, (await host.tasks.listAsync(new ChatIdParams(chat.id)))[0]?.status);
  }

  @TestMethod
  public async listsTheTasksAnEarlierRunSavedBehindTheOnesThisRunStartedBeforeTheChatIsListed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const earlier = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);

    const ended = await BackgroundTasksServiceTests.startAsync(restarted, chat.id, "t2", "npm run build");
    await restarted.endAsync("m1", new TaskEnd("t2", BackgroundTaskStatus.Failed, 1));
    const running = await BackgroundTasksServiceTests.startAsync(restarted, chat.id, "t3", "npm run dev");

    Assert.areEqual(JSON.stringify([`${running.id} Running`, `${ended.id} Failed`, `${earlier.id} Completed`]),
      JSON.stringify((await restarted.listAsync(new ChatIdParams(chat.id))).map(t => `${t.id} ${t.status}`)));
  }

  @TestMethod
  public async keepsATaskThatEndsAfterAClearWhenTheClockWentBackSinceTheChatsSavedTasksEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const now = Date.now;
    try {
      Date.now = () => Date.parse("2026-11-02T12:00:00.000Z");
      await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
      await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
      const earlierEnd = (await host.tasks.listAsync(new ChatIdParams(chat.id)))[0]?.endedAt;
      Date.now = () => Date.parse("2026-11-02T11:00:00.000Z");
      const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
      const late = await BackgroundTasksServiceTests.startAsync(restarted, chat.id, "t2", "npm run dev");

      await restarted.listAsync(new ChatIdParams(chat.id));
      await restarted.endAsync("m1", new TaskEnd("t2", BackgroundTaskStatus.Completed, 0));
      const cleared = await restarted.clearFinishedAsync(new BackgroundTaskClearParams(chat.id, String(earlierEnd)));

      const ended = await restarted.listAsync(new ChatIdParams(chat.id));
      Assert.areEqual(1, cleared.count);
      Assert.areEqual(earlierEnd, cleared.clearedAt);
      Assert.areEqual(late.id, ended.map(t => t.id).join());
      Assert.isTrue((ended[0]?.endedAt ?? cleared.clearedAt) > cleared.clearedAt);
    }
    finally {
      Date.now = now;
    }
  }

  @TestMethod
  public async dropsClearedTasksFromTheStoreAndADeletedChatsTasksWithTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cleared = await host.createChatAsync();
    const deleted = await host.createChatAsync();
    await BackgroundTasksServiceTests.startAsync(host.tasks, cleared.id, "t1", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const running = await BackgroundTasksServiceTests.startAsync(host.tasks, cleared.id, "t2", "npm run dev");
    await BackgroundTasksServiceTests.startAsync(host.tasks, deleted.id, "t3", "npm run build");
    await host.tasks.endAsync("m1", new TaskEnd("t3", BackgroundTaskStatus.Failed, 1));

    const payload = await host.tasks.clearFinishedAsync(new BackgroundTaskClearParams(cleared.id, BackgroundTasksServiceTests.later));
    const removed = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(deleted.id).toJson()));

    Assert.areEqual(1, payload.count);
    Assert.isFalse(removed.hasErrors);
    Assert.areEqual(running.id, (await new BackgroundTasksService(host.events, 0, 50, null, host.context).listAsync(new ChatIdParams(cleared.id))).map(t => t.id).join());
    Assert.areEqual(0, await BackgroundTasksServiceTests.rowsAsync(host, deleted.id));
  }

  @TestMethod
  public async skipsAndLogsASavedTaskItCantReadOnceAndListsTheRest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const kept = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO backgroundTasks (id, chatId, json, output) VALUES ('bad', ?, '{}', '')", [chat.id]));

    const restarted = new BackgroundTasksService(host.events, 0, 50, host.log, host.context);
    const listed = await restarted.listAsync(new ChatIdParams(chat.id));
    await restarted.listAsync(new ChatIdParams(chat.id));
    const unlogged = await new BackgroundTasksService(host.events, 0, 50, null, host.context).listAsync(new ChatIdParams(chat.id));

    Assert.areEqual(kept.id, listed.map(t => t.id).join());
    Assert.areEqual(kept.id, unlogged.map(t => t.id).join());
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("The background task bad couldn't be read, so it isn't listed: ")).length);
  }

  @TestMethod
  public async listsReadsAndClearsAChatPastOneFramesWorthOfOutput(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const frame = 16 * 1024 * 1024;
    const output = "x".repeat(Resources.maximumBackgroundTaskOutput);
    const rows = Math.ceil(frame / output.length) + 1;
    const at = new Date().toISOString();
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let index = 0; index < rows; index++) {
        const task = new BackgroundTask(`t${index}`, chat.id, "m1", "fake", "npm test", BackgroundTaskStatus.Completed, 0, at, at, output);
        await transaction.executeAsync(new SqlQuery("INSERT INTO backgroundTasks (id, chatId, json, output) VALUES (?, ?, ?, ?)",
          [task.id, chat.id, JSON.stringify(task.withoutOutput().toJson()), output]));
      }
    });
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);

    const listed = await restarted.listAsync(new ChatIdParams(chat.id));
    const read = await restarted.readAsync(new BackgroundTaskIdParams("t0"));
    const cleared = await restarted.clearFinishedAsync(new BackgroundTaskClearParams(chat.id, BackgroundTasksServiceTests.later));

    Assert.areEqual(rows, listed.length);
    Assert.isTrue(rows * output.length > frame);
    Assert.isTrue(JSON.stringify(listed.map(t => t.toJson())).length < frame / 100);
    Assert.areEqual(output, read.output);
    Assert.areEqual(rows, cleared.count);
    Assert.areEqual(0, (await restarted.listAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual(0, await BackgroundTasksServiceTests.rowsAsync(host, chat.id));
    await Assert.throwsAsync(() => restarted.readAsync(new BackgroundTaskIdParams("t0")), ServiceException);
  }

  @TestMethod
  public async clearsAChatWhoseClearedIdsAreMoreThanOneFrameHoldsInAnAnswerAndAnEventOfTheSameSmallSize(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const frame = 16 * 1024 * 1024;
    const suffix = "x".repeat(4096);
    const rows = Math.ceil(frame / suffix.length) + 1;
    const at = new Date().toISOString();
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let index = 0; index < rows; index++) {
        const task = new BackgroundTask(`t${index}-${suffix}`, chat.id, "m1", "fake", "npm test", BackgroundTaskStatus.Completed, 0, at, at, String.empty);
        await transaction.executeAsync(new SqlQuery("INSERT INTO backgroundTasks (id, chatId, json, output) VALUES (?, ?, ?, ?)",
          [task.id, chat.id, JSON.stringify(task.withoutOutput().toJson()), String.empty]));
      }
    });
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const ids = (await restarted.listAsync(new ChatIdParams(chat.id))).map(t => t.id);

    const cleared = await restarted.clearFinishedAsync(new BackgroundTaskClearParams(chat.id, BackgroundTasksServiceTests.later));

    const published = host.listener.events.filter(t => t.name === EventName.BackgroundTasksCleared).map(t => JSON.stringify(t.payload));
    Assert.isTrue(JSON.stringify(ids).length > frame);
    Assert.areEqual(`${rows}:${chat.id}:true`, [cleared.count, cleared.chatId, cleared.clearedAt >= at].join(":"));
    Assert.isTrue(JSON.stringify(cleared.toJson()).length < 200);
    Assert.areEqual(JSON.stringify([cleared.toJson()]), `[${published.join()}]`);
    Assert.areEqual(0, (await restarted.listAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual(0, await BackgroundTasksServiceTests.rowsAsync(host, chat.id));
  }

  @TestMethod
  public async keepsTheTasksInMemoryAndLogsWhenTheStoreThrowsAtStartEndCloseAndClear(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const service = new BackgroundTasksService(host.events, 0, 60000, host.log, host.context);
    await service.listAsync(new ChatIdParams(chat.id));
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE backgroundTasks"));

    const stopped = await BackgroundTasksServiceTests.startAsync(service, chat.id, "t1", "npm test");
    const running = await BackgroundTasksServiceTests.startAsync(service, chat.id, "t2", "npm run dev");
    const stopping = service.stop(new BackgroundTaskIdParams(stopped.id));
    service.write("m1", "t1", "done\n");
    await service.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Stopped));
    const ended = await stopping;
    const read = await service.readAsync(new BackgroundTaskIdParams(stopped.id));
    await Assert.throwsAsync(() => service.clearFinishedAsync(new BackgroundTaskClearParams(chat.id, BackgroundTasksServiceTests.later)), ServiceException);
    await service.closeAsync();
    const notSaved = host.log.lines.filter(t => t.includes("couldn't be saved"));

    Assert.areEqual(BackgroundTaskStatus.Stopped, ended.status);
    Assert.areEqual("done\n", read.output);
    Assert.areEqual(`${running.id} Running,${stopped.id} Stopped`, (await service.listAsync(new ChatIdParams(chat.id))).map(t => `${t.id} ${t.status}`).join());
    Assert.areEqual(JSON.stringify([stopped.id, running.id, stopped.id, running.id]), JSON.stringify(notSaved.map(t => /task (\S+) couldn't/.exec(t)?.[1])));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("A chat's finished background tasks couldn't be deleted, so they stay listed: ")).length);
  }

  @TestMethod
  public async keepsEveryTaskOfAClearThatFailsPartwayTellingNoWindowAndClearsThemOnceTheDatabaseTakesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const service = new BackgroundTasksService(host.events, 0, 50, host.log, host.context);
    await BackgroundTasksServiceTests.startAsync(service, chat.id, "t1", "npm test");
    await service.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const last = await BackgroundTasksServiceTests.startAsync(service, chat.id, "t2", "npm run build");
    await service.endAsync("m1", new TaskEnd("t2", BackgroundTaskStatus.Completed, 0));
    await host.context.database.connection.executeAsync(new SqlQuery(
      `CREATE TRIGGER keepLast BEFORE DELETE ON backgroundTasks WHEN OLD.id = '${last.id}' BEGIN SELECT RAISE(ABORT, 'kept'); END`));

    const params = new BackgroundTaskClearParams(chat.id, BackgroundTasksServiceTests.later);
    const listed = JSON.stringify((await service.listAsync(new ChatIdParams(chat.id))).map(t => t.toJson()));
    const refused = await Assert.throwsAsync(() => service.clearFinishedAsync(params), ServiceException);
    const kept = JSON.stringify((await service.listAsync(new ChatIdParams(chat.id))).map(t => t.toJson()));
    const rows = await BackgroundTasksServiceTests.rowsAsync(host, chat.id);
    const told = host.listener.count(EventName.BackgroundTasksCleared);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TRIGGER keepLast"));
    const cleared = await service.clearFinishedAsync(params);

    Assert.areEqual(ErrorCode.Internal, refused.info.name);
    Assert.isTrue(/^The finished tasks couldn't be deleted, so they're still listed: .*kept/.test(refused.message));
    Assert.areEqual(listed, kept);
    Assert.areEqual("2:0", `${rows}:${told}`);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("A chat's finished background tasks couldn't be deleted")).length);
    Assert.areEqual("2:0:1", [cleared.count, await BackgroundTasksServiceTests.rowsAsync(host, chat.id),
      host.listener.count(EventName.BackgroundTasksCleared)].join(":"));
    Assert.areEqual(0, (await service.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  public async countsAndTellsTwoClearsAtOnceOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const params = new BackgroundTaskClearParams(chat.id, BackgroundTasksServiceTests.later);

    const cleared = await Promise.all([host.tasks.clearFinishedAsync(params), host.tasks.clearFinishedAsync(params)]);

    Assert.areEqual("1,0", cleared.map(t => t.count).join());
    Assert.areEqual(1, host.listener.count(EventName.BackgroundTasksCleared));
  }

  @TestMethod
  public async readsAChatsSavedTasksAgainAfterAReadThatFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const earlier = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);

    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE backgroundTasks RENAME TO backgroundTasksAway"));
    await Assert.throwsAsync(() => restarted.listAsync(new ChatIdParams(chat.id)), Error);
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE backgroundTasksAway RENAME TO backgroundTasks"));

    Assert.areEqual(earlier.id, (await restarted.listAsync(new ChatIdParams(chat.id))).map(t => t.id).join());
  }

  @TestMethod
  public async leavesOutTheSavedTasksOfAChatForgottenWhileTheyAreRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const earlier = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const entered = Promise.withResolvers<void>();
    const held = Promise.withResolvers<void>();
    const holding = host.context.database.connection.runInTransactionAsync(async () => {
      entered.resolve();
      await held.promise;
    });
    await entered.promise;

    const listing = restarted.listAsync(new ChatIdParams(chat.id));
    restarted.forget([chat.id]);
    held.resolve();
    await holding;
    const listed = await listing;

    Assert.areEqual(0, listed.length);
    await Assert.throwsAsync(() => restarted.readAsync(new BackgroundTaskIdParams(earlier.id)), ServiceException);
  }

  @TestMethod
  public async readsAnEarlierTasksOutputFromItsColumnOnlyWhenAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const earlier = await BackgroundTasksServiceTests.startAsync(host.tasks, chat.id, "t1", "npm test");
    host.tasks.write("m1", "t1", "built\n");
    await host.tasks.endAsync("m1", new TaskEnd("t1", BackgroundTaskStatus.Completed, 0));
    const stored = (await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM backgroundTasks WHERE id = ?", [earlier.id])))[0]?.readString("json");
    const restarted = new BackgroundTasksService(host.events, 0, 50, null, host.context);
    const params = new BackgroundTaskIdParams(earlier.id);

    await restarted.listAsync(new ChatIdParams(chat.id));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE backgroundTasks SET output = 'changed' WHERE id = ?", [earlier.id]));
    const changed = (await restarted.readAsync(params)).output;
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE backgroundTasks RENAME TO backgroundTasksAway"));
    await Assert.throwsAsync(() => restarted.readAsync(params), Error);
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE backgroundTasksAway RENAME TO backgroundTasks"));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM backgroundTasks WHERE id = ?", [earlier.id]));
    const gone = (await restarted.readAsync(params)).output;
    await restarted.closeAsync();

    Assert.isFalse(stored?.includes("built") ?? true);
    Assert.areEqual("changed", changed);
    Assert.areEqual(String.empty, gone);
    Assert.isNull((await restarted.readAsync(params)).output);
  }

  @TestMethod
  public async readsATaskOfAChatByItsProvidersIdOnlyOnceItEnded(): Promise<void> {
    const { service } = BackgroundTasksServiceTests.create();
    await BackgroundTasksServiceTests.startAsync(service, "conv-1", "item-1", "npm test");
    const running = await service.endedOfAsync("conv-1", "item-1");
    service.write("m1", "item-1", "passed");
    await service.endAsync("m1", new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));

    const ended = await service.endedOfAsync("conv-1", "item-1");

    Assert.areEqual("null passed 0", `${running} ${ended?.output} ${ended?.exitCode}`);
    Assert.areEqual("null null", `${await service.endedOfAsync("conv-1", "item-2")} ${await service.endedOfAsync("conv-2", "item-1")}`);
    await service.closeAsync();
  }

  private static create(outputInterval: number = 0, stopWait: number = 1000): RecordedTasksService {
    const events = new EventHub();
    const listener = new RecordingEventListener();
    events.subscribe(listener);
    return new RecordedTasksService(new BackgroundTasksService(events, outputInterval, stopWait), listener);
  }

  private static async firstAsync(service: BackgroundTasksService): Promise<BackgroundTask> {
    return Listed.at(await service.listAsync(new ChatIdParams("conv-1")), 0);
  }

  private static async startAsync(tasks: BackgroundTasksService, chatId: string, taskId: string, command: string): Promise<BackgroundTask> {
    const task = await tasks.startAsync(chatId, "m1", "fake", new TaskStart(taskId, command, () => Promise.resolve()));
    Assert.isNotNull(task);
    return task;
  }

  private static async rowsAsync(host: CoreHost, chatId: string): Promise<number> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM backgroundTasks WHERE chatId = ?", [chatId]))).length;
  }
}
