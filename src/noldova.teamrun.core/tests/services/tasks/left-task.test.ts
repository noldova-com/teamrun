/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type ITaskListener, LeftTask, LeftWork, LeftWorkRunningException, type TaskEnd, type TaskStart } from "@noldova/teamrun.core";
import { BackgroundTaskStatus } from "@noldova/teamrun.protocol";

class RecordingTaskListener implements ITaskListener {
  public readonly starts: TaskStart[] = [];
  public readonly outputs: string[] = [];
  public readonly ends: TaskEnd[] = [];
  public readonly started: PromiseWithResolvers<TaskStart> = Promise.withResolvers();

  public onTaskStartedAsync(start: TaskStart): Promise<void> {
    this.starts.push(start);
    this.started.resolve(start);
    return Promise.resolve();
  }

  public onTaskOutput(taskId: string, text: string): void {
    this.outputs.push(`${taskId} ${text}`);
  }

  public onTaskEndedAsync(end: TaskEnd): Promise<void> {
    this.ends.push(end);
    return Promise.resolve();
  }
}

@TestClass
export class LeftTaskTests {
  private static readonly LAUNCHED: number = Date.parse("2026-12-24T01:00:00.000Z");
  private static readonly LOST: string = "TeamRun can no longer follow what this command left running, so something of it may still run.";

  @TestMethod
  public async listsNothingForACommandThatLeftNothing(): Promise<void> {
    const listener = new RecordingTaskListener();

    await LeftTask.followAsync(listener, "c1", "npm test", LeftTaskTests.LAUNCHED, Promise.resolve(null));

    Assert.areEqual(0, listener.starts.length + listener.ends.length);
  }

  @TestMethod
  @TestData(true, BackgroundTaskStatus.Ended, null)
  @TestData(false, BackgroundTaskStatus.Ended, LeftTaskTests.LOST)
  public async listsWhatACommandLeftWithItsOutputUntilItEndsOrIsLost(isGone: boolean, status: string, reason: string | null): Promise<void> {
    const listener = new RecordingTaskListener();
    const ended = Promise.withResolvers<boolean>();
    const left = new LeftWork(ended.promise, () => Promise.resolve([]), write => write("ready"));

    const followed = LeftTask.followAsync(listener, "c1", "npm run dev &", LeftTaskTests.LAUNCHED, Promise.resolve(left), "Serve");
    const start = await listener.started.promise;
    const early = listener.ends.length;
    ended.resolve(isGone);
    await followed;

    Assert.areEqual(JSON.stringify(["c1:left", "npm run dev &", "Serve", "2026-12-24T01:00:00.000Z", true, 0]),
      JSON.stringify([start.taskId, start.command, start.description, start.leftSince, start.isLeft, early]));
    Assert.areEqual("c1:left ready", listener.outputs.join());
    Assert.areEqual(JSON.stringify([["c1:left", status, null, reason]]), JSON.stringify(listener.ends.map(t => [t.taskId, t.status, t.exitCode, t.reason])));
  }

  @TestMethod
  @TestData("7", "a program the command left still runs (process 7).")
  @TestData("7,9", "2 programs the command left still run (processes 7, 9).")
  public async saysWhatStillRunsAfterAStopAndIsStoppedOnlyOnceNothingDoes(running: string, message: string): Promise<void> {
    const listener = new RecordingTaskListener();
    const ended = Promise.withResolvers<boolean>();
    const answers: (readonly number[])[] = [running.split(",").map(Number), []];
    const left = new LeftWork(ended.promise, () => Promise.resolve(answers.shift() ?? []), () => undefined);

    const followed = LeftTask.followAsync(listener, "c1", "npm run dev &", LeftTaskTests.LAUNCHED, Promise.resolve(left));
    const start = await listener.started.promise;
    const refused = await Assert.throwsAsync(() => start.stop(), LeftWorkRunningException);
    const early = listener.ends.length;
    await start.stop();
    ended.resolve(true);
    await followed;

    Assert.areEqual(message, refused.message);
    Assert.areEqual(running, refused.processIds.join());
    Assert.areEqual("LeftWorkRunningException", refused.name);
    Assert.areEqual(0, early);
    Assert.areEqual(BackgroundTaskStatus.Stopped, listener.ends.map(t => t.status).join());
  }
}
