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
  BackgroundTaskListParams,
  BackgroundTaskOutputPayload,
  BackgroundTaskStatus,
  BackgroundTasksClearedPayload,
  ConversationIdParams,
  EventName,
  MethodName
} from "@noldova/teamrun.protocol";

import { BackgroundTaskStoreService } from "../../../src/app/services/background-task-store.service";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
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
    context.emit(EventName.ConversationDeleted, new ConversationIdParams("c1").toJson());

    expect([updated, cleared, tasks.tasksOf("c1")]).toEqual([[["t1", null], ["t2", "ready on 3000"], ["t3", ""]], [["t2", "t3"], 0], []]);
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
    await tasks.clearFinished("c1");

    expect(worked).toEqual([[["t2", BackgroundTaskStatus.Stopped, "ready"], ["t3", BackgroundTaskStatus.Running, ""], ["t1", BackgroundTaskStatus.Completed, "passed"]],
      new Set(), new Set()]);
    expect([tasks.stopErrors().get("t3")?.includes("Not stopped"), tasks.outputFailed().has("t3"), tasks.clearErrors().get("c1")?.includes("Not cleared"),
      tasks.clearing().size]).toEqual([true, true, true, 0]);
  });
});
