/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { HeldRuntime, Resources } from "@noldova/teamrun.runtime";

import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { SettableClock } from "../fixtures/settable-clock.fixture.js";

@TestClass
export class HeldRuntimeTests {
  private readonly timer: ManualTimer = new ManualTimer();
  private readonly clock: SettableClock = new SettableClock();
  private readonly log: RecordingLog = new RecordingLog();
  private processor: number = 0;
  private readonly held: HeldRuntime = new HeldRuntime(this.log, this.timer, this.clock, () => this.processor);

  @TestMethod
  public async namesWhatHeldTheRuntimeAndTheRequestsThatWaited(): Promise<void> {
    const waiting = Promise.withResolvers<string>();
    this.held.start();
    const answered = this.held.answerAsync("ApprovalList", () => waiting.promise);

    await this.held.answerAsync("MessagePage", async () => {
      this.held.measure("SELECT json FROM messages WHERE chatId = ?", () => this.clock.time += 300);
      this.held.measure("SELECT id FROM messages WHERE id = ?", () => this.clock.time += 100);
      this.held.measure("SELECT id FROM chats", () => 0);
    });
    this.held.measure("MessagePage", () => this.clock.time += 150);
    this.held.measure("DELETE FROM drafts", () => this.clock.time += 15);
    this.held.measure("DELETE FROM drafts", () => this.clock.time += 5);
    this.clock.time += 50;
    this.processor += 540;
    await this.lookAsync();
    waiting.resolve("answer");
    const answer = await answered;
    await this.lookAsync();
    this.held[Symbol.dispose]();
    await HeldRuntimeTests.turnAsync();

    Assert.areEqual("answer", answer);
    Assert.areEqual("The runtime was held for 520 to 620 ms, 540 ms of them on the processor: MessagePage SELECT messages 400 ms, MessagePage 150 ms, "
      + "DELETE drafts 20 ms, other work 0 to 50 ms; requests meanwhile: ApprovalList, MessagePage.", this.log.lines.join("\n"));
    Assert.areEqual(0, this.timer.pending);
  }

  @TestMethod
  public async writesALineForAHoldWhereverItBeginsBetweenTwoLooks(): Promise<void> {
    this.held.start();
    this.held.measure("StateChanged", () => this.clock.time += Resources.heldRuntimeLimit);
    await this.lookAsync();
    this.clock.time += Resources.heldCheckPause - 1;
    this.held.measure("StateChanged", () => this.clock.time += Resources.heldRuntimeLimit);
    await this.lookAsync();
    this.held[Symbol.dispose]();

    Assert.areEqual("The runtime was held for 100 to 200 ms, 0 ms of them on the processor: "
      + "StateChanged 200 ms, other work 0 to 0 ms; requests meanwhile: none.\n"
      + "The runtime was held for 199 to 299 ms, 0 ms of them on the processor: StateChanged 200 ms, other work 0 to 99 ms; requests meanwhile: none.",
      this.log.lines.join("\n"));
  }

  @TestMethod
  public async tellsHowLongTheRuntimeWasHeldAlsoWhileAHoldGoesOn(): Promise<void> {
    const times = [this.held.heldTime];
    this.held.start();
    this.clock.time += Resources.heldRuntimeLimit - 1;
    times.push(this.held.heldTime);
    this.clock.time += 401;
    times.push(this.held.heldTime);
    await this.lookAsync();
    times.push(this.held.heldTime);
    this.clock.time += Resources.heldCheckPause;
    await this.lookAsync();
    this.clock.time += Resources.heldRuntimeLimit;
    times.push(this.held.heldTime);
    this.held[Symbol.dispose]();
    await HeldRuntimeTests.turnAsync();
    this.clock.time += 5_000;
    times.push(this.held.heldTime);

    Assert.areEqual("0,0,500,500,600,600", times.join());
  }

  @TestMethod
  public async namesNoRequestForWorkThatRunsOnAfterItsAnswer(): Promise<void> {
    const reply = Promise.withResolvers<undefined>();
    this.held.start();
    let running: Promise<number> = Promise.resolve(0);
    await this.held.answerAsync("MessageSend", () => {
      running = reply.promise.then(() => this.held.measure("UPDATE messages SET json = ?", () => this.clock.time += 400));
      return Promise.resolve();
    });
    await this.lookAsync();
    reply.resolve(undefined);
    await running;
    await this.lookAsync();
    this.held[Symbol.dispose]();

    Assert.areEqual("The runtime was held for 300 to 400 ms, 0 ms of them on the processor: "
      + "UPDATE messages 400 ms, other work 0 to 0 ms; requests meanwhile: none.",
      this.log.lines.join("\n"));
  }

  @TestMethod
  public async writesNothingUnderTheLimitAndForgetsEarlierWork(): Promise<void> {
    this.held.start();
    this.held.measure("StateChanged", () => this.clock.time += Resources.heldRuntimeLimit - 1);
    await this.lookAsync();
    const early = this.log.lines.length;
    this.clock.time += Resources.heldRuntimeLimit;
    await this.lookAsync();
    this.held[Symbol.dispose]();

    Assert.areEqual(0, early);
    Assert.areEqual("The runtime was held for 100 to 200 ms, 0 ms of them on the processor: other work 100 to 200 ms; requests meanwhile: none.",
      this.log.lines.join("\n"));
  }

  @TestMethod
  public async takesALongHoldWithoutMeasuredWorkForTheComputersSleep(): Promise<void> {
    this.held.start();
    this.clock.time += Resources.sleepLimit;
    await this.lookAsync();
    const slept = this.log.lines.length;
    this.held.measure("VACUUM", () => this.clock.time += Resources.sleepLimit);
    await this.lookAsync();
    this.held[Symbol.dispose]();

    Assert.areEqual(0, slept);
    Assert.areEqual("The runtime was held for 59900 to 60000 ms, 0 ms of them on the processor: "
      + "VACUUM 60000 ms, other work 0 to 0 ms; requests meanwhile: none.",
      this.log.lines.join("\n"));
  }

  @TestMethod
  public async namesTheLongestPiecesOnly(): Promise<void> {
    this.held.start();
    for (const [index, name] of ["One", "Two", "Three", "Four", "Five", "Six"].entries())
      this.held.measure(name, () => this.clock.time += 100 + index);
    await this.lookAsync();
    this.held[Symbol.dispose]();

    Assert.areEqual("The runtime was held for 515 to 615 ms, 0 ms of them on the processor: Six 105 ms, Five 104 ms, Four 103 ms, Three 102 ms, Two 101 ms, "
      + "other work 0 to 100 ms; requests meanwhile: none.", this.log.lines.join("\n"));
  }

  @TestMethod
  public async watchesOnceAndNotWithoutALog(): Promise<void> {
    const silent = new HeldRuntime(null, this.timer);
    silent.start();
    const unwatched = this.timer.begun;
    this.held.start();
    this.held.start();
    const watched = this.timer.begun;
    this.held[Symbol.dispose]();
    this.held[Symbol.dispose]();
    silent[Symbol.dispose]();
    await HeldRuntimeTests.turnAsync();

    Assert.areEqual(7, silent.measure("StateChanged", () => 7));
    Assert.areEqual(0, unwatched);
    Assert.areEqual(1, watched);
    Assert.areEqual(0, this.timer.pending);
  }

  @TestMethod
  public async readsTheThreadsOwnTimeByDefault(): Promise<void> {
    const held = new HeldRuntime(this.log, this.timer, this.clock);
    held.start();
    this.clock.time += Resources.heldRuntimeLimit;
    await this.lookAsync();
    held[Symbol.dispose]();

    Assert.isTrue(/^The runtime was held for 100 to 200 ms, \d+ ms of them on the processor: other work 100 to 200 ms; requests meanwhile: none\.$/u
      .test(this.log.lines.join("\n")), this.log.lines.join("\n"));
  }

  private async lookAsync(): Promise<void> {
    this.timer.advance(Resources.heldCheckPause);
    await HeldRuntimeTests.turnAsync();
  }

  private static turnAsync(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
  }
}
