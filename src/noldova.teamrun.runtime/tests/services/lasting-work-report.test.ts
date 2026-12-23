/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkItem } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ILastingWorkSource, LastingWork, LastingWorkKind } from "@noldova/teamrun.core";
import { Event, EventName } from "@noldova/teamrun.protocol";
import { LastingWorkReport, Resources } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

@TestClass
export class LastingWorkReportTests {
  @TestMethod
  public async holdsAWorkItemForEachLastingWorkUntilItEndsAndReadsAgainWhenTheEngineOrATaskSaysItChanged(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const engine = new FakeLastingEngine([new LastingWork(LastingWorkKind.Command, "task:1", "Ada's background task npm test is running."),
      new LastingWork(LastingWorkKind.Wait, "wake:1", "Ada is waiting for the background task Test to wake it.")]);
    using report = new LastingWorkReport(context, engine);

    await report.refresh();
    const first = [...context.openWork];
    engine.work = [new LastingWork(LastingWorkKind.Wait, "wake:1", "Ada is waiting for the background task Test to wake it.")];
    engine.change();
    await report.refresh();
    const second = [...context.openWork];
    engine.work = [];
    report.onEvent(new Event(EventName.MessageCreated, null));
    const readsBeforeTaskEvent = engine.reads;
    report.onEvent(new Event(EventName.BackgroundTaskUpdated, null));
    await report.refresh();
    const third = [...context.openWork];

    Assert.areEqual("Ada's background task npm test is running.|Ada is waiting for the background task Test to wake it.", first.join("|"));
    Assert.areEqual("Ada is waiting for the background task Test to wake it.", second.join("|"));
    Assert.areEqual(0, third.length);
    Assert.areEqual(2, context.beganWork);
    Assert.areEqual(3, readsBeforeTaskEvent);
  }

  @TestMethod
  public async readsAgainForAChangeSaidJustAsTheLastReadEnds(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const engine = new FakeLastingEngine([new LastingWork(LastingWorkKind.Command, "task:1", "Ada's background task npm test is running.")]);
    using report = new LastingWorkReport(context, engine);

    const first = report.refresh();
    await engine.lastRead;
    engine.work = [new LastingWork(LastingWorkKind.Command, "task:1", "Ada's background task npm test is running."), new LastingWork(LastingWorkKind.Command, "task:2", "Ada's background task npm run dev is running.")];
    const second = report.refresh();
    await first;
    await second;

    Assert.areEqual("Ada's background task npm test is running.|Ada's background task npm run dev is running.", [...context.openWork].join("|"));
    Assert.areEqual(2, engine.reads);
  }

  @TestMethod
  public async stopsTheWorkWhoseItemDesktopCancelsAndLogsAStopThatFails(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const stopped: string[] = [];
    const engine = new FakeLastingEngine([
      new LastingWork(LastingWorkKind.Command, "task:1", "Ada's background task npm test is running.", () => {
        stopped.push("task:1");
        return Promise.resolve();
      }),
      new LastingWork(LastingWorkKind.SubAgent, "subAgent:1", "Ada's sub-agent Slow is running.", () => Promise.reject(new Error("It is gone."))),
      new LastingWork(LastingWorkKind.Wait, "wake:1", "Ada is waiting for the background task Test to wake it.")
    ]);
    const items = context.beginWork.bind(context);
    const begun: WorkItem[] = [];
    context.beginWork = (description, kind) => {
      const item = items(description, kind);
      begun.push(item);
      return item;
    };
    using report = new LastingWorkReport(context, engine);

    await report.refresh();
    const logged = context.whenLogged(Resources.formatLastingWorkNotStopped("Ada's sub-agent Slow is running.", "Error"));
    const counted = context.countedWork;
    for (const item of begun)
      item.cancel();
    await logged;

    Assert.areEqual("task,sub-agent", counted.join(","));
    Assert.areEqual("tasks", Resources.commandKind.many);
    Assert.areEqual("task:1", stopped.join(","));
    Assert.areEqual(3, begun.length);
  }

  @TestMethod
  public async logsAReadThatFailsKeepsItsItemsAndEndsThemAllWhenDisposed(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const engine = new FakeLastingEngine([new LastingWork(LastingWorkKind.Command, "task:1", "Ada's background task npm test is running.")]);
    const report = new LastingWorkReport(context, engine);

    await report.refresh();
    engine.failure = new Error("The database is closed.");
    await report.refresh();
    const kept = [...context.openWork];
    report[Symbol.dispose]();
    engine.change();
    await report.refresh();

    Assert.areEqual("Ada's background task npm test is running.", kept.join("|"));
    Assert.isTrue(context.lines.includes(Resources.formatLastingWorkUnread("Error")), context.lines.join("\n"));
    Assert.areEqual(0, context.openWork.size);
    Assert.areEqual(2, engine.reads);
    Assert.areEqual(0, engine.listeners.size);
  }
}

class FakeLastingEngine implements ILastingWorkSource {
  public work: readonly LastingWork[];
  public failure: Error | null = null;
  public reads: number = 0;
  public lastRead: Promise<readonly LastingWork[]> = Promise.resolve([]);
  public readonly listeners: Set<() => void> = new Set();

  public constructor(work: readonly LastingWork[]) {
    this.work = work;
  }

  public readLastingWorkAsync(): Promise<readonly LastingWork[]> {
    this.reads++;
    if (!Object.isNull(this.failure))
      return Promise.reject(this.failure);
    this.lastRead = Promise.resolve(this.work);
    return this.lastRead;
  }

  public onLastingWorkChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public change(): void {
    for (const listener of this.listeners)
      listener();
  }
}
