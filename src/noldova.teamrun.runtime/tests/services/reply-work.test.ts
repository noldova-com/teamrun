/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RunningReply } from "@noldova/teamrun.core";
import { type IReplyRuns, ReplyWork, Resources } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

class IdleRuns implements IReplyRuns {
  public activeRunCount: number = 1;
  public runningReplies: readonly RunningReply[] = [];
  public calls: number = 0;
  public readonly secondCall: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly idles: readonly Promise<void>[];
  private readonly listeners: Set<() => void> = new Set();

  public constructor(idles: readonly Promise<void>[]) {
    this.idles = idles;
  }

  public get listenerCount(): number {
    return this.listeners.size;
  }

  public onLastingWorkChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public change(): void {
    for (const listener of this.listeners)
      listener();
  }

  public waitForIdle(): Promise<void> {
    this.calls += 1;
    if (this.calls === 2)
      this.secondCall.resolve();
    return this.idles[this.calls - 1] ?? new Promise<void>(() => undefined);
  }
}

@TestClass
export class ReplyWorkTests {
  @TestMethod
  public holdsOneWorkItemWhileAReplyRunsAndEndsItWhenNoneDoes(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const engine = new IdleRuns([]);
    const work = new ReplyWork(context, engine);

    work.onEvent();
    work.onEvent();
    const whileRunning = [...context.openWork];
    engine.activeRunCount = 0;
    work.onEvent();
    const afterwards = context.openWork.size;
    engine.activeRunCount = 1;
    work.onEvent();
    work[Symbol.dispose]();

    Assert.areEqual(Resources.replyWork, whileRunning.join(","));
    Assert.areEqual(2, context.beganWork);
    Assert.areEqual(0, afterwards);
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public async endsTheWorkItemWhenTheLastReplyEndsWithNoFurtherEvent(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const idle = Promise.withResolvers<void>();
    const engine = new IdleRuns([idle.promise]);
    const work = new ReplyWork(context, engine);

    work.onEvent();
    const whileRunning = context.openWork.size;
    const ended = context.whenWorkEnds();
    engine.activeRunCount = 0;
    idle.resolve();
    await ended;
    work[Symbol.dispose]();

    Assert.areEqual(1, whileRunning);
    Assert.areEqual(1, context.beganWork);
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public async endsTheWorkItemWhenTheLastReplyFails(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const idle = Promise.withResolvers<void>();
    const engine = new IdleRuns([idle.promise]);
    const work = new ReplyWork(context, engine);

    work.onEvent();
    const ended = context.whenWorkEnds();
    engine.activeRunCount = 0;
    idle.reject(new Error("The reply failed."));
    await ended;
    work[Symbol.dispose]();

    Assert.areEqual(1, context.beganWork);
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public async keepsTheWorkItemWhileAReplyThatStartedMeanwhileRuns(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    const engine = new IdleRuns([first.promise, second.promise]);
    const work = new ReplyWork(context, engine);

    work.onEvent();
    first.resolve();
    await engine.secondCall.promise;
    const meanwhile = context.openWork.size;
    const ended = context.whenWorkEnds();
    engine.activeRunCount = 0;
    second.resolve();
    await ended;
    work[Symbol.dispose]();

    Assert.areEqual(1, meanwhile);
    Assert.areEqual(2, engine.calls);
    Assert.areEqual(1, context.beganWork);
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public stopsCountingAReplyThatEndsWhileAnotherWaitsWithNoFurtherEvent(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const engine = new IdleRuns([]);
    const work = new ReplyWork(context, engine);
    engine.runningReplies = [new RunningReply("m1", "Ada"), new RunningReply("m2", "Bo")];
    work.onEvent();
    work.setWaiting(new Set(["m1"]));
    const before = context.countedWork.join();

    engine.runningReplies = [new RunningReply("m1", "Ada")];
    engine.change();
    const after = context.countedWork.length;
    const left = [...context.openWork].join();
    work[Symbol.dispose]();

    Assert.areEqual("reply", before);
    Assert.areEqual(0, after);
    Assert.areEqual("Ada is replying.", left);
    Assert.areEqual(0, engine.listenerCount);
  }

  @TestMethod
  public countsEachRunningReplyOnceAndLeavesOutTheOnesThatWaitOrAreOnlyQueued(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const engine = new IdleRuns([]);
    const work = new ReplyWork(context, engine);
    const states: string[] = [];
    const record = (): void => {
      states.push(`${[...context.openWork].sort().join(" ")} (${context.countedWork.join()})`);
    };

    work.onEvent();
    record();
    engine.runningReplies = [new RunningReply("m1", "Ada"), new RunningReply("m2", "Bo")];
    work.onEvent();
    record();
    work.setWaiting(new Set(["m1"]));
    record();
    work.setWaiting(new Set(["m1", "m2"]));
    record();
    work.setWaiting(new Set());
    record();
    engine.runningReplies = [new RunningReply("m2", "Bo")];
    work.onEvent();
    record();
    engine.activeRunCount = 0;
    work.onEvent();
    record();
    work[Symbol.dispose]();

    Assert.areEqual(["A reply is running. ()", "Ada is replying. Bo is replying. (reply,reply)", "Ada is replying. Bo is replying. (reply)", "Ada is replying. Bo is replying. ()",
      "Ada is replying. Bo is replying. (reply,reply)", "Bo is replying. (reply)", " ()"].join("\n"), states.join("\n"));
  }
}
