/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { RunningReply } from "@noldova/teamrun.core";
import { type IReplyRuns, ReplyAwake, Resources } from "@noldova/teamrun.runtime";

import { AwakeRecorder } from "../fixtures/awake-recorder.fixture.js";
import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

class AwakeRuns implements IReplyRuns {
  public readonly runningReplies: readonly RunningReply[] = [];
  public activeRunCount: number = 1;
  public idle: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public waits: number = 0;
  private waited: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public onLastingWorkChanged(): () => void {
    return () => undefined;
  }

  public waitForIdle(): Promise<void> {
    this.waits++;
    this.waited.resolve();
    this.waited = Promise.withResolvers<void>();
    return this.idle.promise;
  }

  public whenItWaitsAgain(): Promise<void> {
    return this.waited.promise;
  }
}

@TestClass
export class ReplyAwakeTests {
  @TestMethod
  public keepsOneAskWhileAReplyRunsAndEndsItWhenNoneDoes(): void {
    const settings = new DeclaredSettings();
    const context = new AwakeRecorder();
    const engine = new AwakeRuns();
    using awake = new ReplyAwake(context, settings, engine);

    awake.onEvent();
    awake.onEvent();
    const whileRunning = context.open.size;
    engine.activeRunCount = 0;
    awake.onEvent();
    const afterwards = context.open.size;

    Assert.areEqual(true, settings.read(Resources.preventSleepSetting));
    Assert.areEqual(1, whileRunning);
    Assert.areEqual(Resources.replyAwake, context.reasons.join(","));
    Assert.areEqual(0, afterwards);
  }

  @TestMethod
  public endsTheAskTheMomentTheSettingTurnsOffMidReplyAndAsksAgainWhenItTurnsBackOn(): void {
    const settings = new DeclaredSettings();
    const context = new AwakeRecorder();
    const engine = new AwakeRuns();
    using awake = new ReplyAwake(context, settings, engine);

    awake.onEvent();
    settings.write(Resources.preventSleepSetting, false);
    const turnedOff = context.open.size;
    awake.onEvent();
    const offOnEvent = context.open.size;
    settings.write(Resources.preventSleepSetting, true);
    const turnedOn = context.open.size;

    Assert.areEqual(0, turnedOff);
    Assert.areEqual(0, offOnEvent);
    Assert.areEqual(1, turnedOn);
    Assert.areEqual(2, context.reasons.length);
  }

  @TestMethod
  public asksNothingWhenTheSettingTurnsOnWhileNoReplyRuns(): void {
    const settings = new DeclaredSettings();
    const context = new AwakeRecorder();
    const engine = new AwakeRuns();
    engine.activeRunCount = 0;
    using awake = new ReplyAwake(context, settings, engine);

    settings.write(Resources.preventSleepSetting, false);
    awake.onEvent();
    settings.write(Resources.preventSleepSetting, true);

    Assert.areEqual(0, context.reasons.length);
  }

  @TestMethod
  public async endsTheAskWhenTheLastReplyEndsWithNoFurtherEvent(): Promise<void> {
    const settings = new DeclaredSettings();
    const context = new AwakeRecorder();
    const engine = new AwakeRuns();
    using awake = new ReplyAwake(context, settings, engine);

    awake.onEvent();
    const ended = context.whenAnAskEnds();
    engine.activeRunCount = 0;
    engine.idle.resolve();
    await ended;

    Assert.areEqual(1, context.reasons.length);
    Assert.areEqual(0, context.open.size);
  }

  @TestMethod
  public async keepsTheAskAndWaitsAgainWhenWaitingForIdleFailsWhileAReplyStillRuns(): Promise<void> {
    const settings = new DeclaredSettings();
    const context = new AwakeRecorder();
    const engine = new AwakeRuns();
    using awake = new ReplyAwake(context, settings, engine);

    awake.onEvent();
    const failed = engine.idle;
    engine.idle = Promise.withResolvers<void>();
    const waitedAgain = engine.whenItWaitsAgain();
    failed.reject(new Error("The wait was cut short."));
    await waitedAgain;
    const afterTheFailure = context.open.size;
    const ended = context.whenAnAskEnds();
    engine.activeRunCount = 0;
    engine.idle.resolve();
    await ended;

    Assert.areEqual(2, engine.waits);
    Assert.areEqual(1, afterTheFailure);
    Assert.areEqual(1, context.reasons.length);
    Assert.areEqual(0, context.open.size);
  }

  @TestMethod
  public endsTheAskWhenDisposedAndAsksNoMoreWhenTheSettingChangesAfter(): void {
    const settings = new DeclaredSettings();
    const context = new AwakeRecorder();
    const engine = new AwakeRuns();
    const awake = new ReplyAwake(context, settings, engine);

    awake.onEvent();
    awake[Symbol.dispose]();
    const disposed = context.open.size;
    settings.write(Resources.preventSleepSetting, false);
    settings.write(Resources.preventSleepSetting, true);
    awake.onEvent();

    Assert.areEqual(0, disposed);
    Assert.areEqual(1, context.reasons.length);
    Assert.areEqual(0, context.open.size);
  }
}
