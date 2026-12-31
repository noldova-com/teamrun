/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type LoggedSave, Resources, SaveLog, SaveStep } from "@noldova/teamrun.runtime";

import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { SettableClock } from "../fixtures/settable-clock.fixture.js";
import { SettableHeldTime } from "../fixtures/settable-held-time.fixture.js";

@TestClass
export class SaveLogTests {
  private readonly timer: ManualTimer = new ManualTimer();
  private readonly clock: SettableClock = new SettableClock();
  private readonly log: RecordingLog = new RecordingLog();
  private readonly saves: SaveLog = new SaveLog(this.log, this.timer, this.clock);

  @TestMethod
  public async namesALongSaveOnceWithItsStepAndTheTurnsHolderAndAgainWhenItIsDone(): Promise<void> {
    const [reading, written] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const held = this.saves.holdAsync(null, () => {
      this.saves.noteStatement("SELECT json FROM messages");
      return reading.promise;
    });
    let first: LoggedSave | null = null;
    const saving = this.saves.followAsync("UPDATE chats SET title = ?", save => {
      first = save;
      return written.promise;
    });
    const others = [this.saves.followAsync(null, () => written.promise), this.saves.followAsync(null, () => written.promise)];
    this.saves.noteFailure(new Error("The disk is full."));

    await this.passAsync(Resources.longSaveDelay - 1);
    const early = this.log.lines.length;
    await this.passAsync(1);
    await this.passAsync(500);
    reading.resolve();
    await held;
    this.saves.enter(SaveStep.Flush, first);
    this.saves.noteFlushed();
    await this.passAsync(3500);
    written.resolve();
    await Promise.all([saving, ...others]);

    Assert.areEqual(0, early);
    Assert.areEqual([
      "A save takes long: UPDATE chats, waiting for its turn for 1000 ms, 1000 ms in all; the turn is with SELECT messages, writing for 1000 ms; "
        + "last error: Error; other saves waiting: 2.",
      "The long save is done: UPDATE chats, 5000 ms in all; its longest step was waiting for the disk to flush it, 3500 ms."
    ].join("\n"), this.log.lines.join("\n"));
    Assert.areEqual(0, this.timer.pending);
  }

  @TestMethod
  public async countsNoTimeTheRuntimeWasHeldAsWaitingForTheDisk(): Promise<void> {
    const held = new SettableHeldTime();
    const saves = new SaveLog(this.log, this.timer, this.clock, held);
    const written = Promise.withResolvers<void>();
    held.heldTime = 700;
    const saving = saves.followAsync("INSERT INTO drafts (id) VALUES (?)", async save => {
      saves.enter(SaveStep.Flush, save);
      await written.promise;
    });

    held.heldTime += 950;
    await this.passAsync(1_000);
    held.heldTime += 400;
    this.clock.time += 420;
    written.resolve();
    await saving;

    Assert.areEqual([
      "A save takes long: INSERT drafts, waiting for the disk to flush it for 50 ms, 1000 ms in all, 950 ms of them while the runtime was held; "
        + "the turn is with no other; last error: none; other saves waiting: 0.",
      "The long save is done: INSERT drafts, 1420 ms in all, 1350 ms of them while the runtime was held; "
        + "its longest step was waiting for the disk to flush it, 70 ms."
    ].join("\n"), this.log.lines.join("\n"));
  }

  @TestMethod
  public async takesNoMoreHeldTimeOffASaveThatBeginsInsideAHoldThanItLasted(): Promise<void> {
    const held = new SettableHeldTime();
    const saves = new SaveLog(this.log, this.timer, this.clock, held);
    const written = Promise.withResolvers<void>();
    this.clock.time += 150;
    const saving = saves.followAsync("INSERT INTO drafts (id) VALUES (?)", async save => {
      saves.enter(SaveStep.Flush, save);
      await written.promise;
    });

    held.heldTime = 1_200;
    await this.passAsync(1_150);
    written.resolve();
    await saving;

    Assert.areEqual([
      "A save takes long: INSERT drafts, waiting for the disk to flush it for 0 ms, 1150 ms in all, 1150 ms of them while the runtime was held; "
        + "the turn is with no other; last error: none; other saves waiting: 0.",
      "The long save is done: INSERT drafts, 1150 ms in all, 1150 ms of them while the runtime was held; "
        + "its longest step was waiting for its turn, 0 ms."
    ].join("\n"), this.log.lines.join("\n"));
  }

  @TestMethod
  public async namesASaveThatStillWaitsAfterTheNamedOneIsDone(): Promise<void> {
    const [first, second] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const one = this.saves.followAsync("UPDATE chats SET title = ?", () => first.promise);
    const two = this.saves.followAsync("DELETE FROM drafts", save => this.saves.holdAsync(save, () => second.promise));

    await this.passAsync(Resources.longSaveDelay);
    first.resolve();
    await one;
    await this.passAsync(Resources.longSaveDelay);
    second.resolve();
    await two;

    Assert.areEqual([
      "A save takes long: UPDATE chats, waiting for its turn for 1000 ms, 1000 ms in all; the turn is with DELETE drafts, writing for 1000 ms; "
        + "last error: none; other saves waiting: 1.",
      "The long save is done: UPDATE chats, 1000 ms in all; its longest step was waiting for its turn, 1000 ms.",
      "A save takes long: DELETE drafts, writing for 2000 ms, 2000 ms in all; the turn is with no other; last error: none; other saves waiting: 0.",
      "The long save is done: DELETE drafts, 2000 ms in all; its longest step was writing, 2000 ms."
    ].join("\n"), this.log.lines.join("\n"));
  }

  @TestMethod
  public async writesOneLineAfterwardsForSavesThatHeldTheRuntimeItself(): Promise<void> {
    const block = async (save: LoggedSave): Promise<void> => {
      this.saves.enter(SaveStep.Write, save);
      this.clock.time += Resources.longSaveDelay;
    };

    await Promise.all([this.saves.followAsync("UPDATE chats SET title = ?", block), this.saves.followAsync(null, () => SaveLogTests.turnAsync())]);
    await this.saves.followAsync("DELETE FROM drafts", () => Promise.resolve());
    await SaveLogTests.turnAsync();

    Assert.areEqual("The long save is done: UPDATE chats, 1000 ms in all; its longest step was writing, 1000 ms.", this.log.lines.join("\n"));
  }

  @TestMethod
  public async followsWithoutALogAndTakesNotesWhileNothingHasTheTurn(): Promise<void> {
    const saves = new SaveLog();

    saves.enter(SaveStep.Write);
    saves.noteStatement("COMMIT");
    const idle = saves.statement;
    const failure = await Assert.throwsAsync(() => saves.followAsync(null, () => Promise.reject(new Error("Refused."))), Error);

    Assert.isNull(idle);
    Assert.areEqual("Refused.", failure.message);
  }

  private async passAsync(milliseconds: number): Promise<void> {
    this.clock.time += milliseconds;
    this.timer.advance(milliseconds);
    await SaveLogTests.turnAsync();
  }

  private static turnAsync(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
  }
}
