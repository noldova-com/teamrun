/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  BackgroundTask,
  BackgroundTaskClearParams,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskOutputPayload,
  BackgroundTaskStatus,
  BackgroundTasksClearedPayload,
  ChatIdParams,
  EventName,
  MethodName
} from "@noldova/teamrun.protocol";

import { BackgroundTaskStoreService } from "../../../src/app/services/background-task-store.service";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { Resources } from "../../../src/resources";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { HeldAnswers } from "../../fixtures/held-answers.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("BackgroundTaskStoreService", () => {
  const at = SampleData.timestamp;
  const running = new BackgroundTask("t2", "c1", "r1", "codex", "npm run dev", BackgroundTaskStatus.Running, null, at, null, "ready");
  const agent = new BackgroundTask("t3", "c1", "r1", "codex", "Explore", BackgroundTaskStatus.Running, null, at, null, "", "s1");
  const done = new BackgroundTask("t1", "c1", "r1", "codex", "npm test", BackgroundTaskStatus.Completed, 0, at, at, null);
  const later = new BackgroundTask("t4", "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, null);
  let context: FakeWindowPartContext;
  let tasks: BackgroundTaskStoreService;
  const answerFrom = (lists: HeldAnswers): FakeWindowPartContext => context.answer(MethodName.BackgroundTaskList, t =>
    BackgroundTaskListParams.fromJson(t).chatId === "c1" ? lists.next() : SampleData.tasks([running]));
  const passEarlierAnswersAsync = async (): Promise<void> => {
    const chatId = `after-${context.requests.length}`;
    tasks.watch(chatId);
    await Wait.until(() => expect(tasks.tasksOf(chatId)).toHaveLength(1));
  };

  beforeEach(() => {
    context = SampleData.createContext().answer(MethodName.BackgroundTaskList, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId)
      ? SampleData.tasks([running, agent, done], true, 3) : SampleData.tasks([done, later], false, 3));
    tasks = BackgroundTaskStoreService.of(context);
  });

  afterEach(() => BackgroundTaskStoreService.release(context));

  it("lists a chat's tasks once when watched, telling commands from a sub-agent's running task and counting the finished ones not listed yet", async () => {
    tasks.watch("c1");
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    expect([context.count(MethodName.BackgroundTaskList), tasks.commandsOf("c1").map(t => t.id), tasks.subAgentTaskOf("c1", "r1", "s1")?.id,
      tasks.subAgentTaskOf("c1", "r2", "s1"), tasks.runningCountOf("c1", "r1"), tasks.unlistedOf("c1"), tasks.tasksOf("c9")])
      .toEqual([1, ["t2", "t1"], "t3", null, 1, 2, []]);
  });

  it("lists what a command left running among the chat's commands only, never as its reply's work", async () => {
    const left = (id: string, status: BackgroundTaskStatus): BackgroundTask => new BackgroundTask(id, "c1", "r1", "codex", "npm start &", status, null, at,
      status === BackgroundTaskStatus.Running ? null : at, "", null, false, null, null, true);
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([done, left("t5", BackgroundTaskStatus.Running), left("t6", BackgroundTaskStatus.Ended)]));
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    tasks.askFor("c1", ["r1"]);

    expect([tasks.commandsOf("c1").map(t => t.id), tasks.replyTasksOf("c1").map(t => t.id), tasks.runningOf("c1"), tasks.runningCountOf("c1", "r1"),
      tasks.asked()?.taskIds]).toEqual([["t1", "t5", "t6"], ["t1"], [], 0, ["t1"]]);
  });

  it("adds the next page after the last task without repeating one, and asks for no page past the last", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    await tasks.loadMore("c1");
    await tasks.loadMore("c1");

    expect([tasks.tasksOf("c1").map(t => t.id), tasks.unlistedOf("c1"), context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.BackgroundTaskList))
      .map(t => BackgroundTaskListParams.fromJson(t.parameters).afterTaskId)]).toEqual([["t2", "t3", "t1", "t4"], 1, [null, "t1"]]);
  });

  it("keeps a list's or a page's failure for the chat, and retries the one that failed", async () => {
    context.fail(MethodName.BackgroundTaskList, "Not listed");
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.loadErrorOf("c1")).toContain("Not listed"));
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, done], true, 2));
    tasks.retry("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(2));
    context.fail(MethodName.BackgroundTaskList, "No page");
    await tasks.loadMore("c1");
    const failedPage = tasks.loadErrorOf("c1");
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([later], false, 2));

    tasks.retry("c1");

    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t2", "t1", "t4"]));
    expect([failedPage?.includes("No page"), tasks.loadErrorOf("c1"), context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.BackgroundTaskList))
      .map(t => BackgroundTaskListParams.fromJson(t.parameters).afterTaskId)]).toEqual([true, null, [null, null, "t1", "t1"]]);
  });

  it("puts an updated task first, appends output to a read task only, drops finished tasks when cleared, and forgets a deleted chat", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    context.emit(EventName.BackgroundTaskUpdated, done.toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t2", " on 3000").toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t1", "ignored").toJson());
    const updated = tasks.tasksOf("c1").map(t => [t.id, t.output]);
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", at, 1).toJson());
    const cleared = [tasks.tasksOf("c1").map(t => t.id), tasks.unlistedOf("c1")];
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());

    expect([updated, cleared, tasks.tasksOf("c1")]).toEqual([[["t1", null], ["t2", "ready on 3000"], ["t3", ""]], [["t2", "t3"], 0], []]);
  });

  it("marks a moved reply's next new running command for its chat once per move, even in a chat not listed, and no other task", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    const arrivals = [
      new BackgroundTask("t5", "c1", "r1", "codex", "make", BackgroundTaskStatus.Completed, 0, at, at, "", null),
      new BackgroundTask("t6", "c1", "r1", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", "s2"),
      new BackgroundTask("t2", "c1", "r1", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", null),
      new BackgroundTask("t7", "c1", "r9", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", null),
      new BackgroundTask("t8", "c1", "r1", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", null),
      new BackgroundTask("t9", "c1", "r1", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", null),
      new BackgroundTask("t10", "c1", "r1", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", null),
      new BackgroundTask("t11", "c2", "r3", "codex", "make", BackgroundTaskStatus.Running, null, at, null, "", null)
    ];
    const taken: (string | null)[] = [];

    tasks.expectMove("r1");
    tasks.expectMove("r1");
    tasks.expectMove("r3");
    for (const task of arrivals) {
      context.emit(EventName.BackgroundTaskUpdated, task.toJson());
      taken.push(tasks.takeMoved(task.chatId));
    }
    tasks.expectMove("r4");

    expect([taken, tasks.takeMoved("c1"), tasks.tasksOf("c2"), tasks.forgetMove("r4"), tasks.forgetMove("r4"), tasks.forgetMove("r1")])
      .toEqual([[null, null, null, null, "t8", "t9", null, "t11"], null, [], true, false, false]);
  });

  it("replaces a stopped task, reads a task's output into it, and keeps a stop's, a read's and a clear's failure", async () => {
    const stopped = new BackgroundTask("t2", "c1", "r1", "codex", "npm run dev", BackgroundTaskStatus.Stopped, null, at, at, "ready");
    const read = new BackgroundTask("t1", "c1", "r1", "codex", "npm test", BackgroundTaskStatus.Completed, 0, at, at, "passed");
    context.answer(MethodName.BackgroundTaskStop, () => stopped.toJson()).answer(MethodName.BackgroundTaskRead, () => read.toJson());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    await tasks.stop(running);
    await tasks.readOutput(done);
    const worked = [tasks.tasksOf("c1").map(t => [t.id, t.status, t.output]), tasks.stopping(), tasks.outputLoading()];
    context.fail(MethodName.BackgroundTaskStop, "Not stopped").fail(MethodName.BackgroundTaskRead, "Not read")
      .fail(MethodName.BackgroundTaskClearFinished, "Not cleared");
    await tasks.stop(agent);
    await tasks.readOutput(agent);
    await tasks.clearFinished("c1", at);

    expect(worked)
      .toEqual([[["t2", BackgroundTaskStatus.Stopped, "ready"], ["t3", BackgroundTaskStatus.Running, ""], ["t1", BackgroundTaskStatus.Completed, "passed"]],
      new Set(), new Set()]);
    expect([tasks.stopErrors().get("t3")?.includes("Not stopped"), tasks.outputFailed().has("t3"), tasks.clearErrors().get("c1")?.includes("Not cleared"),
      tasks.clearing().size]).toEqual([true, true, true, 0]);
  });

  it("gives a window one store, and a released store hears none of the window's events and drops the list it was waiting for", async () => {
    const lists = new HeldAnswers();
    const reads = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => lists.next()).answer(MethodName.BackgroundTaskRead, () => reads.next());
    tasks.watch("c1");
    const same = BackgroundTaskStoreService.of(context);

    BackgroundTaskStoreService.release(context);
    const events = context.events;
    const reading = tasks.readOutput(done);
    lists.resolve(0, SampleData.tasks([running, done]));
    reads.resolve(0, done.toJson());
    await reading;

    expect([same === tasks, BackgroundTaskStoreService.of(context) === tasks, events, tasks.tasksOf("c1")]).toEqual([true, false, [], []]);
  });

  it("lists its chats again on a state change and on an engine resync, keeping the newer list when an older one answers late", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    const lists = new HeldAnswers();
    const reads = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => lists.next()).answer(MethodName.BackgroundTaskRead, () => reads.next());

    context.emit(EventName.StateInvalidated, null);
    EngineResync.request(context);
    lists.resolve(1, SampleData.tasks([running]));
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t2"]));
    const reading = tasks.readOutput(running);
    lists.resolve(0, SampleData.tasks([running, agent, done], true, 3));
    reads.resolve(0, running.toJson());
    await reading;

    expect([lists.count, tasks.tasksOf("c1").map(t => t.id), tasks.unlistedOf("c1")]).toEqual([2, ["t2"], 0]);
  });

  it("drops a list or its failure that answers after the chat was deleted, and lists the chat afresh when watched again", async () => {
    const lists = new HeldAnswers();
    const reads = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => lists.next()).answer(MethodName.BackgroundTaskRead, () => reads.next());
    tasks.watch("c1");
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    tasks.watch("c1");
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    const reading = tasks.readOutput(done);
    lists.resolve(0, SampleData.tasks([running, agent, done], true, 3));
    lists.reject(1, new Error("Not listed"));
    reads.resolve(0, done.toJson());
    await reading;
    const dropped = [tasks.tasksOf("c1"), tasks.unlistedOf("c1"), tasks.loadErrorOf("c1")];

    tasks.watch("c1");
    lists.resolve(2, SampleData.tasks([running, agent, done], true, 3));

    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    expect(dropped).toEqual([[], 0, null]);
  });

  it("asks for one page at a time, drops a page or its failure that answers after the chat was deleted, and asks no page once the chat is gone", async () => {
    const pages = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId)
      ? SampleData.tasks([running, agent, done], true, 3) : pages.next());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    const paging = tasks.loadMore("c1");
    const again = tasks.loadMore("c1");
    const asked = [pages.count, tasks.loadingMore().has("c1")];
    await again;
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    pages.resolve(0, SampleData.tasks([later], false, 3));
    await paging;
    const dropped = [tasks.tasksOf("c1"), tasks.loadingMore().size];
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    const failing = tasks.loadMore("c1");
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    pages.reject(1, new Error("No page"));
    await failing;
    const failed = tasks.loadErrorOf("c1");
    await tasks.loadMore("c1");
    tasks.retry("c1");

    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    expect([asked, dropped, failed, pages.count, context.count(MethodName.BackgroundTaskList)]).toEqual([[1, true], [[], 0], null, 2, 5]);
  });

  it("keeps a finished task's read output when its chat is listed again, rereads a running task's, and reads no list as an empty one", async () => {
    const read = new BackgroundTask("t1", "c1", "r1", "codex", "npm test", BackgroundTaskStatus.Completed, 0, at, at, "passed");
    const reread = new BackgroundTask("t2", "c1", "r1", "codex", "npm run dev", BackgroundTaskStatus.Running, null, at, null, "ready again");
    context.answer(MethodName.BackgroundTaskRead, t => BackgroundTaskIdParams.fromJson(t).taskId === "t1" ? read.toJson() : reread.toJson());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    await tasks.readOutput(done);
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running.withoutOutput(), agent, done], true, 3));

    context.emit(EventName.StateInvalidated, null);

    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => [t.id, t.output])).toEqual([["t2", "ready again"], ["t3", ""], ["t1", "passed"]]));
    const reads = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.BackgroundTaskRead))
      .map(t => BackgroundTaskIdParams.fromJson(t.parameters).taskId);
    context.answer(MethodName.BackgroundTaskList, () => null);
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(tasks.tasksOf("c1")).toEqual([]));
    expect([reads, tasks.unlistedOf("c1"), tasks.loadErrorOf("c1")]).toEqual([["t1", "t2"], 0, null]);
  });

  it("reads a task's output again when more arrives during the read only, keeps output it already has, and clears a read's failure when read again", async () => {
    const reads = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskRead, () => reads.next());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    await tasks.loadMore("c1");

    const failing = tasks.readOutput(done);
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t1", "more").toJson());
    reads.reject(0, new Error("Not read"));
    await failing;
    const failed = tasks.outputFailed().has("t1");
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t1", "early").toJson());
    const retrying = tasks.readOutput(done);
    const cleared = tasks.outputFailed().has("t1");
    reads.resolve(1, new BackgroundTask("t1", "c1", "r1", "codex", "npm test", BackgroundTaskStatus.Completed, 0, at, at, "passed").toJson());
    await Wait.until(() => expect(tasks.outputLoading().has("t1")).toBe(false));
    await retrying;
    const growing = tasks.readOutput(later);
    const loading = tasks.outputLoading().has("t4");
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t4", "more").toJson());
    reads.resolve(2, new BackgroundTask("t4", "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, "li").toJson());
    await Wait.until(() => expect(reads.count).toBe(4));
    reads.resolve(3, new BackgroundTask("t4", "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, "list").toJson());
    await growing;
    const kept = tasks.readOutput(running);
    reads.resolve(4, new BackgroundTask("t2", "c1", "r1", "codex", "npm run dev", BackgroundTaskStatus.Running, null, at, null, "old").toJson());
    await kept;

    expect([failed, cleared, loading, reads.count, tasks.tasksOf("c1").map(t => [t.id, t.output]), tasks.outputLoading().size])
      .toEqual([true, false, true, 5, [["t2", "ready"], ["t3", ""], ["t1", "passed"], ["t4", "list"]], 0]);
  });

  it("keeps a stop or a read that answers after its task was cleared from bringing it back or reporting a failure, even once the chat is deleted", async () => {
    const stops = new HeldAnswers();
    const reads = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskStop, () => stops.next()).answer(MethodName.BackgroundTaskRead, () => reads.next());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    const stopped = tasks.stop(done);
    const unstopped = tasks.stop(done);
    const reading = tasks.readOutput(done);
    const unread = tasks.readOutput(done);
    const pending = [tasks.stopping().has("t1"), tasks.outputLoading().has("t1")];
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", at, 1).toJson());
    stops.resolve(0, done.toJson());
    stops.reject(1, new Error("Not stopped"));
    reads.resolve(0, new BackgroundTask("t1", "c1", "r1", "codex", "npm test", BackgroundTaskStatus.Completed, 0, at, at, "passed").toJson());
    reads.reject(1, new Error("Not read"));
    await Promise.all([stopped, unstopped, reading, unread]);
    const cleared = [tasks.tasksOf("c1").map(t => t.id), tasks.stopErrors().size, tasks.outputFailed().size, tasks.stopping().size, tasks.outputLoading().size];
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    const gone = tasks.stop(running);
    stops.reject(2, new Error("Not stopped"));
    await gone;

    expect([pending, cleared, tasks.stopErrors().size]).toEqual([[true, true], [["t2", "t3"], 0, 0, 0, 0], 0]);
  });

  it("clears a chat's finished tasks, dropping their stop errors, read failures and the page after them, and shows the clear until it answers", async () => {
    const finishing = new BackgroundTask("t5", "c1", "r1", "codex", "npm run build", BackgroundTaskStatus.Completed, 0, at, SampleData.touchedAt, null);
    const clears = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, done, finishing], true, 3))
      .fail(MethodName.BackgroundTaskStop, "Not stopped").fail(MethodName.BackgroundTaskRead, "Not read").fail(MethodName.BackgroundTaskClearFinished, "Not cleared");
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    await tasks.stop(running);
    await tasks.stop(done);
    await tasks.readOutput(done);
    await tasks.readOutput(finishing);
    await tasks.clearFinished("c1", at);
    context.answer(MethodName.BackgroundTaskClearFinished, () => clears.next());

    const clearing = tasks.clearFinished("c1", at);
    const pending = [tasks.clearing().has("c1"), tasks.clearErrors().has("c1")];
    clears.resolve(0, new BackgroundTasksClearedPayload("c1", at, 1).toJson());
    await clearing;
    await tasks.loadMore("c1");
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c9", at, 0).toJson());

    expect([pending, tasks.tasksOf("c1").map(t => t.id), [...tasks.stopErrors().keys()], [...tasks.outputFailed()], tasks.clearing().size,
      tasks.unlistedOf("c1"), context.count(MethodName.BackgroundTaskList), tasks.tasksOf("c9")])
      .toEqual([[true, false], ["t2", "t5"], ["t2"], ["t5"], 0, 0, 1, []]);
  });

  it("asks the runtime to clear up to the end it's given, and lists the chat again after a clear that reached only tasks past the page", async () => {
    const newer = new BackgroundTask("t5", "c1", "r1", "codex", "npm run build", BackgroundTaskStatus.Completed, 0, at, SampleData.touchedAt, null);
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, newer], true, 3))
      .answer(MethodName.BackgroundTaskClearFinished, () => new BackgroundTasksClearedPayload("c1", at, 2).toJson());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.unlistedOf("c1")).toBe(2));
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, newer]));

    await tasks.clearFinished("c1", at);

    await Wait.until(() => expect(tasks.unlistedOf("c1")).toBe(0));
    expect([tasks.tasksOf("c1").map(t => t.id), context.count(MethodName.BackgroundTaskList),
      BackgroundTaskClearParams.fromJson(context.parametersOf(MethodName.BackgroundTaskClearFinished)).toJson()])
      .toEqual([["t2", "t5"], 2, new BackgroundTaskClearParams("c1", at).toJson()]);
  });

  it("drops a refused clear's error once another window cleared its tasks, and keeps it while only older ones are gone", async () => {
    const newer = new BackgroundTask("t5", "c1", "r1", "codex", "npm run build", BackgroundTaskStatus.Completed, 0, at, SampleData.touchedAt, null);
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, newer, done])).fail(MethodName.BackgroundTaskClearFinished, "Not cleared");
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    await tasks.clearFinished("c1", SampleData.touchedAt);

    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", at, 1).toJson());
    const older = [tasks.clearErrors().has("c1"), tasks.tasksOf("c1").map(t => t.id)];
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", SampleData.touchedAt, 1).toJson());

    expect([older, tasks.clearErrors().has("c1"), tasks.tasksOf("c1").map(t => t.id)]).toEqual([[true, ["t2", "t5"]], false, ["t2"]]);
  });

  it("shows no error for a clear refused after another window cleared its tasks", async () => {
    const clears = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, done])).answer(MethodName.BackgroundTaskClearFinished, () => clears.next());
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(2));

    const clearing = tasks.clearFinished("c1", at);
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", at, 1).toJson());
    clears.reject(0, "Not cleared");
    await clearing;

    expect([tasks.clearErrors().has("c1"), tasks.clearing().has("c1"), tasks.tasksOf("c1").map(t => t.id)]).toEqual([false, false, ["t2"]]);
  });

  it("drops a refused clear's error once a new reading of the chat lists its tasks no more, and keeps it while it does", async () => {
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, done])).fail(MethodName.BackgroundTaskClearFinished, "Not cleared");
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(2));
    await tasks.clearFinished("c1", at);

    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, agent, done]));
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    const still = tasks.clearErrors().has("c1");
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running]));
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(1));

    expect([still, tasks.clearErrors().has("c1")]).toEqual([true, false]);
  });

  it("keeps the older tasks it held when it reads a chat again, as many as the chat still has, and goes on after the last of them", async () => {
    const held = Array.from({ length: 5 }, (_, i) => new BackgroundTask(`h${i}`, "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, null));
    context.answer(MethodName.BackgroundTaskList, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId)
      ? SampleData.tasks(held.slice(0, 2), true, 6) : SampleData.tasks(held.slice(2), true, 6));
    const read = async (listed: readonly BackgroundTask[], count: number): Promise<readonly [readonly string[], number]> => {
      const asked = context.count(MethodName.BackgroundTaskList);
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(listed, true, count));
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect([context.count(MethodName.BackgroundTaskList), tasks.tasksOf("c1")[0]?.id]).toEqual([asked + 1, listed[0]?.id]));
      return [tasks.tasksOf("c1").map(t => t.id), tasks.unlistedOf("c1")];
    };
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(2));
    await tasks.loadMore("c1");

    const whole = await read([later, ...held.slice(0, 1)], 7);
    await tasks.loadMore("c1");
    const fewer = await read([done, later], 4);

    expect([whole, fewer]).toEqual([[["t4", "h0", "h1", "h2", "h3", "h4"], 1], [["t1", "t4", "h0", "h1"], 0]]);
    expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.BackgroundTaskList))
      .map(t => BackgroundTaskListParams.fromJson(t.parameters).afterTaskId)).toEqual([null, "h1", null, "h4", null]);
  });

  it("reads on to the tasks it held when more ended meanwhile than a page lists, and drops those the chat no longer has", async () => {
    const ended = (id: string): BackgroundTask => new BackgroundTask(id, "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, null);
    const lists = new HeldAnswers();
    const asked = (count: number): Promise<void> => Wait.until(() => expect(context.count(MethodName.BackgroundTaskList)).toBe(count));
    context.answer(MethodName.BackgroundTaskList, () => lists.next());
    tasks.watch("c1");
    lists.resolve(0, SampleData.tasks([ended("h0"), ended("h1"), ended("h2")], false, 3));
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(1, SampleData.tasks([running, ended("n0"), ended("n1")], true, 6));
    await asked(3);
    context.emit(EventName.BackgroundTaskUpdated, ended("t2").toJson());
    lists.resolve(2, SampleData.tasks([ended("n2"), ended("h0")], true, 6));
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t2", "n0", "n1", "n2", "h0", "h1"]));
    const joined = tasks.unlistedOf("c1");

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(3, SampleData.tasks([ended("m0")], true, 2));
    await asked(5);
    lists.resolve(4, SampleData.tasks([ended("m1")], false, 2));
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["m0", "m1"]));

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(5, SampleData.tasks([ended("o0")], true, 9));
    await asked(7);
    context.emit(EventName.StateInvalidated, null);
    lists.resolve(7, SampleData.tasks([ended("p0")], true, 2));
    await asked(9);
    lists.resolve(6, SampleData.tasks([ended("o1")], false, 9));
    lists.resolve(8, SampleData.tasks([ended("p1")], false, 2));
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["p0", "p1"]));

    expect([joined, tasks.unlistedOf("c1")]).toEqual([0, 0]);
  });

  it("shows none of a refresh that breaks off between its pages, and finds every task it missed at the next one", async () => {
    const ended = (id: string): BackgroundTask => new BackgroundTask(id, "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, null);
    const missed = Array.from({ length: Resources.backgroundTaskPageSize + 1 }, (_, i) => ended(`n${i}`));
    const first = SampleData.tasks(missed.slice(0, -1), true, missed.length + 1);
    const second = SampleData.tasks([...missed.slice(-1), ended("h0")], false, missed.length + 1);
    const lists = new HeldAnswers();
    const asked = (count: number): Promise<void> => Wait.until(() => expect(lists.count).toBe(count));
    const ids = (): readonly string[] => tasks.tasksOf("c1").map(t => t.id);
    answerFrom(lists);
    tasks.watch("c1");
    lists.resolve(0, SampleData.tasks([ended("h0")], false, 1));
    await Wait.until(() => expect(ids()).toEqual(["h0"]));

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(1, first);
    await asked(3);
    const between = ids();
    lists.reject(2, new Error("No page"));
    await Wait.until(() => expect(tasks.loadErrorOf("c1")).toBe("No page"));
    const failed = [ids(), tasks.isPageFailed("c1")];
    context.emit(EventName.BackgroundTaskUpdated, missed[0]!.toJson());
    tasks.retry("c1");
    lists.resolve(3, first);
    await asked(5);
    context.emit(EventName.StateInvalidated, null);
    lists.resolve(5, first);
    await asked(7);
    lists.resolve(4, second);
    await passEarlierAnswersAsync();
    const superseded = ids();
    lists.resolve(6, second);
    await Wait.until(() => expect(ids()).toHaveLength(missed.length + 1));

    expect([between, failed, superseded, ids(), tasks.unlistedOf("c1"), tasks.loadErrorOf("c1")])
      .toEqual([["h0"], [["h0"], false], ["n0", "h0"], [...missed.map(t => t.id), "h0"], 0, null]);
  });

  it("reads a chat again when a clear comes while a list or its next page is read, and takes neither its answer nor its failure, before the new list and after it", async () => {
    const lists = new HeldAnswers();
    const cleared = new BackgroundTasksClearedPayload("c1", at, 3).toJson();
    const asked = (count: number): Promise<void> => Wait.until(() => expect(lists.count).toBe(count));
    const shown = (): readonly [readonly string[], number, string | null] => [tasks.tasksOf("c1").map(t => t.id), tasks.unlistedOf("c1"), tasks.loadErrorOf("c1")];
    answerFrom(lists);
    tasks.watch("c1");
    context.emit(EventName.BackgroundTasksCleared, cleared);
    await asked(2);
    lists.resolve(0, SampleData.tasks([later], false, 1));
    lists.resolve(1, SampleData.tasks([running, done], false, 1));
    await Wait.until(() => expect(shown()).toEqual([["t2", "t1"], 0, null]));

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(2, SampleData.tasks([running, later], true, 3));
    await asked(4);
    context.emit(EventName.BackgroundTasksCleared, cleared);
    await asked(5);
    lists.resolve(3, SampleData.tasks([done], false, 3));
    await passEarlierAnswersAsync();
    const answered = shown();
    lists.resolve(4, SampleData.tasks([running, agent], false, 0));
    await Wait.until(() => expect(shown()).toEqual([["t2", "t3"], 0, null]));

    context.emit(EventName.BackgroundTaskUpdated, done.toJson());
    context.emit(EventName.StateInvalidated, null);
    lists.resolve(5, SampleData.tasks([running, later], true, 3));
    await asked(7);
    context.emit(EventName.BackgroundTasksCleared, cleared);
    await asked(8);
    lists.reject(6, new Error("No page"));
    await passEarlierAnswersAsync();
    const refused = shown();
    lists.resolve(7, SampleData.tasks([running], false, 0));
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t2"]));

    context.emit(EventName.StateInvalidated, null);
    context.emit(EventName.StateInvalidated, null);
    lists.resolve(9, SampleData.tasks([agent], false, 0));
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t3"]));
    lists.reject(8, new Error("No list"));
    await passEarlierAnswersAsync();

    expect([answered, refused, shown()]).toEqual([[["t2"], 0, null], [["t2", "t3"], 0, null], [["t3"], 0, null]]);
  });

  it("carries output and an older page that came between a refresh's pages into its list, and drops a failed page once it's there", async () => {
    const ended = (id: string): BackgroundTask => new BackgroundTask(id, "c1", "r1", "codex", "ls", BackgroundTaskStatus.Completed, 0, at, at, null);
    const restarted = new BackgroundTask("t2", "c1", "r1", "codex", "npm run dev", BackgroundTaskStatus.Running, null, at, null, "ready again");
    const lists = new HeldAnswers();
    const asked = (count: number): Promise<void> => Wait.until(() => expect(context.count(MethodName.BackgroundTaskList)).toBe(count));
    const ids = (): readonly string[] => tasks.tasksOf("c1").map(t => t.id);
    context.answer(MethodName.BackgroundTaskList, () => lists.next());
    tasks.watch("c1");
    lists.resolve(0, SampleData.tasks([running, ended("h0")], true, 2));
    await Wait.until(() => expect(ids()).toEqual(["t2", "h0"]));

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(1, SampleData.tasks([restarted, ended("n0")], true, 4));
    await asked(3);
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t2", " on 3000").toJson());
    const paging = tasks.loadMore("c1");
    lists.resolve(3, SampleData.tasks([ended("h1")], true, 5));
    await paging;
    const failing = tasks.loadMore("c1");
    lists.reject(4, new Error("No page"));
    await failing;
    const failed = [tasks.loadErrorOf("c1"), tasks.isPageFailed("c1")];
    lists.resolve(2, SampleData.tasks([ended("n1"), ended("h0")], true, 5));
    await Wait.until(() => expect(ids()).toEqual(["t2", "n0", "n1", "h0", "h1"]));

    expect([failed, tasks.tasksOf("c1")[0]!.output, tasks.unlistedOf("c1"), tasks.loadErrorOf("c1"), tasks.isPageFailed("c1")])
      .toEqual([["No page", true], "ready again on 3000", 1, null, false]);
  });

  it("reads the whole list again for the next page after a refresh that failed", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    context.fail(MethodName.BackgroundTaskList, "No list");
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(tasks.loadErrorOf("c1")).toContain("No list"));
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, later, done], false, 2));

    await tasks.loadMore("c1");

    expect([tasks.tasksOf("c1").map(t => t.id), tasks.loadErrorOf("c1"),
      BackgroundTaskListParams.fromJson(context.allParametersOf(MethodName.BackgroundTaskList).at(-1)!).afterTaskId]).toEqual([["t2", "t4", "t1"], null, null]);
  });

  it("drops a page's failure, or a page still on its way, with the tasks a clear removed", async () => {
    const lists = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => lists.next());
    tasks.watch("c1");
    lists.resolve(0, SampleData.tasks([done], true, 3));
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(1));
    const failing = tasks.loadMore("c1");
    lists.reject(1, new Error("No page"));
    await failing;
    const before = [tasks.loadErrorOf("c1"), tasks.isPageFailed("c1")];
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", at, 3).toJson());
    const after = [tasks.loadErrorOf("c1"), tasks.isPageFailed("c1")];

    context.emit(EventName.StateInvalidated, null);
    lists.resolve(2, SampleData.tasks([done], true, 3));
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(1));
    const pending = tasks.loadMore("c1");
    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c1", at, 3).toJson());
    lists.reject(3, new Error("No page"));
    await pending;

    expect([before, after, tasks.loadErrorOf("c1"), tasks.isPageFailed("c1"), tasks.loadingMore().has("c1"), tasks.tasksOf("c1")])
      .toEqual([["No page", true], [null, false], null, false, false, []]);
  });

  it("words a failure that isn't an error by its own text, and clears a stop's failure when stopped again", async () => {
    const lists = new HeldAnswers();
    const stops = new HeldAnswers();
    const clears = new HeldAnswers();
    context.answer(MethodName.BackgroundTaskList, () => lists.next()).answer(MethodName.BackgroundTaskStop, () => stops.next())
      .answer(MethodName.BackgroundTaskClearFinished, () => clears.next());
    tasks.watch("c1");
    lists.reject(0, "Not listed");
    await Wait.until(() => expect(tasks.loadErrorOf("c1")).toBe("Not listed"));
    tasks.retry("c1");
    lists.resolve(1, SampleData.tasks([running, agent, done], true, 3));
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    const paging = tasks.loadMore("c1");
    lists.reject(2, "No page");
    await paging;
    const page = tasks.loadErrorOf("c1");
    const stopping = tasks.stop(running);
    stops.reject(0, "Not stopped");
    await stopping;
    const stopError = tasks.stopErrors().get("t2");
    const restopping = tasks.stop(running);
    const cleared = tasks.stopErrors().has("t2");
    stops.resolve(1, running.toJson());
    await restopping;
    const clearing = tasks.clearFinished("c1", at);
    clears.reject(0, "Not cleared");
    await clearing;

    expect([page, stopError, cleared, tasks.clearErrors().get("c1")]).toEqual(["No page", "Not stopped", false, "Not cleared"]);
  });

  it("leaves out a task or output of a chat it doesn't list, and output for a task it doesn't list", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));

    context
      .emit(EventName.BackgroundTaskUpdated, new BackgroundTask("t9", "c9", "r1", "codex", "ls", BackgroundTaskStatus.Running, null, at, null, "").toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c9", "t9", "more").toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c1", "t9", "more").toJson());

    expect([tasks.tasksOf("c9"), tasks.tasksOf("c1").map(t => [t.id, t.output])]).toEqual([[], [["t2", "ready"], ["t3", ""], ["t1", null]]]);
  });

  it("finds a sub-agent's task only while it runs for its own message, never a command, and counts a message's own running commands", async () => {
    const finishedAgent = new BackgroundTask("t5", "c1", "r1", "codex", "Review", BackgroundTaskStatus.Completed, 0, at, at, "", "s2");
    const elsewhere = new BackgroundTask("t6", "c1", "r2", "codex", "npm run watch", BackgroundTaskStatus.Running, null, at, null, "");
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, agent, finishedAgent, elsewhere]));
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(4));

    expect([tasks.subAgentTaskOf("c1", "r1", null), tasks.subAgentTaskOf("c1", "r1", "s2"), tasks.subAgentTaskOf("c1", "r1", "s1")?.id,
      tasks.runningCountOf("c1", "r1"), tasks.runningCountOf("c1", "r2")]).toEqual([null, null, "t3", 1, 1]);
  });

  it("retries the whole list once a page or a fresh list has answered after a page's failure", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    context.fail(MethodName.BackgroundTaskList, "No page");
    await tasks.loadMore("c1");
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([later], false, 3));
    tasks.retry("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(4));
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, done], true, 3));
    tasks.retry("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t2", "t1", "t4"]));

    context.fail(MethodName.BackgroundTaskList, "No page");
    await tasks.loadMore("c1");
    const failed = tasks.loadErrorOf("c1");
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, agent, done], true, 3));
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(4));
    const reloaded = tasks.loadErrorOf("c1");
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running], false, 0));
    tasks.retry("c1");

    await Wait.until(() => expect(tasks.tasksOf("c1").map(t => t.id)).toEqual(["t2"]));
    expect([failed?.includes("No page"), reloaded, context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.BackgroundTaskList))
      .map(t => BackgroundTaskListParams.fromJson(t.parameters).afterTaskId)]).toEqual([true, null, [null, "t1", "t1", null, "t4", null, null]]);
  });

  it("forgets a deleted chat's failures and count, and lists it afresh when retried", async () => {
    tasks.watch("c1");
    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    context.fail(MethodName.BackgroundTaskList, "No page").fail(MethodName.BackgroundTaskClearFinished, "Not cleared");
    await tasks.loadMore("c1");
    await tasks.clearFinished("c1", at);
    const before = [tasks.loadErrorOf("c1")?.includes("No page"), tasks.clearErrors().has("c1"), tasks.unlistedOf("c1")];

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    const after = [tasks.loadErrorOf("c1"), tasks.clearErrors().has("c1"), tasks.unlistedOf("c1")];
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, agent, done], true, 3));
    tasks.retry("c1");

    await Wait.until(() => expect(tasks.tasksOf("c1").length).toBe(3));
    expect([before, after]).toEqual([[true, true, 2], [null, false, 0]]);
  });
});
