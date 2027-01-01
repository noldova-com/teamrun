/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SharedSteps, StepPace } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { CoreHost } from "../fixtures/core-host.fixture.js";

@TestClass
export class SharedStepsTests {
  private readonly clock: ManualTimer = new ManualTimer();
  private readonly order: string[] = [];

  @TestMethod
  public async letsAnotherChatsStepGoFirstOnceAStepLastedTooLong(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const steps = await SharedSteps.startAsync(host.messages, this.clock);

    await this.passBesideAnotherAsync(host, steps, Resources.sharedStepMilliseconds);
    await this.passBesideAnotherAsync(host, steps, Resources.sharedStepMilliseconds - 1);

    Assert.areEqual("other,own,own,other", this.order.join());
  }

  @TestMethod
  public async goesOnWithoutAWaitUntilTheStepsPartsTogetherLastedTooLong(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const steps = await SharedSteps.startAsync(host.messages, this.clock);

    await this.passBesideAnotherAsync(host, steps, Resources.sharedStepMilliseconds - 1);
    await this.passBesideAnotherAsync(host, steps, 1);

    Assert.areEqual("own,other,other,own", this.order.join());
  }

  @TestMethod
  public async givesEachWaitingChatOneStepInTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await Promise.all(["a", "b"].map(t => this.takeAsync(host, t)));

    Assert.areEqual("a,b,a,b,a,b", this.order.join());
  }

  @TestMethod
  public async joinsAtOnceWhenNoOtherStepWasTakenInTheSameTurnAndWaitsInLineOtherwise(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await this.endTurnAsync();
    const joined = ["a", "b", "c"].map(async t => {
      await SharedSteps.joinAsync(host.messages);
      this.order.push(t);
    });
    await Promise.resolve();
    await Promise.resolve();
    const atOnce = this.order.join();
    await Promise.all(joined);

    Assert.areEqual("a", atOnce);
    Assert.areEqual("a,b,c", this.order.join());
  }

  @TestMethod
  public async letsNoLaterStepGoBeforeOneThatWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const waiting = SharedSteps.startAsync(host.messages, this.clock).then(() => this.order.push("waiting"));
    await SharedSteps.joinAsync(host.messages);
    this.order.push("later");
    await waiting;

    Assert.areEqual("waiting,later", this.order.join());
  }

  @TestMethod
  public async beginsAQueuedStepInATurnOnceTheDatabaseIsFreeAgainWhenAllJoinedTogether(): Promise<void> {
    await this.joinWhileHeldAsync(0);
  }

  @TestMethod
  public async beginsAQueuedStepInATurnOnceTheDatabaseIsFreeAgainWhenTheyJoinedTurnsApart(): Promise<void> {
    await this.joinWhileHeldAsync(3);
  }

  @TestMethod
  public async goesOnWhenTheDatabaseIsClosed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.context.database.connection.closeAsync();

    await this.takeAsync(host, "a");

    Assert.areEqual("a,a,a", this.order.join());
  }

  private async joinWhileHeldAsync(turnsApart: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    await this.endTurnAsync();
    const gate = Promise.withResolvers<void>();
    const held = host.context.database.connection.runInTransactionAsync(() => gate.promise);
    const joined: string[] = [];
    const steps: Promise<void>[] = [];
    for (const name of ["a", "b", "c", "d"]) {
      steps.push(SharedSteps.joinAsync(host.messages).then(async () => {
        joined.push(name);
        await host.messages.whenFreeAsync();
        this.order.push(name);
      }));
      await this.passTurnsAsync(turnsApart);
    }
    await this.passTurnsAsync(10);
    const joinedWhileHeld = joined.join();
    const beganWhileHeld = this.order.length;

    gate.resolve();
    await held;
    const began: number[] = [];
    for (let turn = 0; turn < 20; turn++) {
      const before = this.order.length;
      await StepPace.yieldAsync();
      began.push(this.order.length - before);
    }
    await Promise.all(steps);

    Assert.areEqual("a", joinedWhileHeld);
    Assert.areEqual(0, beganWhileHeld);
    Assert.areEqual("a,b,c,d", this.order.join());
    Assert.isTrue(Math.max(...began) <= 2, began.join());

    let isJoined = false;
    const later = SharedSteps.joinAsync(host.messages).then(() => isJoined = true);
    await Promise.resolve();
    await Promise.resolve();
    Assert.isTrue(isJoined);
    await later;
  }

  private async passTurnsAsync(turns: number): Promise<void> {
    for (let turn = 0; turn < turns; turn++)
      await StepPace.yieldAsync();
  }

  private async endTurnAsync(): Promise<void> {
    await StepPace.yieldAsync();
    await StepPace.yieldAsync();
  }

  private async passBesideAnotherAsync(host: CoreHost, steps: SharedSteps, milliseconds: number): Promise<void> {
    const other = SharedSteps.startAsync(host.messages, this.clock).then(() => this.order.push("other"));
    this.clock.advance(milliseconds);
    await steps.nextWhenLongAsync();
    this.order.push("own");
    await other;
  }

  private async takeAsync(host: CoreHost, name: string): Promise<void> {
    const steps = await SharedSteps.startAsync(host.messages, this.clock);
    this.order.push(name);
    await steps.nextAsync();
    this.order.push(name);
    await steps.nextAsync();
    this.order.push(name);
  }
}
