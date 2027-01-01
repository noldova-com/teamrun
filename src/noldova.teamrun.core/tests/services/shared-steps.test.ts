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

@TestClass
export class SharedStepsTests {
  private readonly clock: ManualTimer = new ManualTimer();
  private readonly order: string[] = [];

  @TestMethod
  public async letsAnotherChatsStepGoFirstOnceAStepLastedTooLong(): Promise<void> {
    const steps = await SharedSteps.startAsync(this.clock);

    await this.passBesideAnotherAsync(steps, Resources.sharedStepMilliseconds);
    await this.passBesideAnotherAsync(steps, Resources.sharedStepMilliseconds - 1);

    Assert.areEqual("other,own,own,other", this.order.join());
  }

  @TestMethod
  public async goesOnWithoutAWaitUntilTheStepsPartsTogetherLastedTooLong(): Promise<void> {
    const steps = await SharedSteps.startAsync(this.clock);

    await this.passBesideAnotherAsync(steps, Resources.sharedStepMilliseconds - 1);
    await this.passBesideAnotherAsync(steps, 1);

    Assert.areEqual("own,other,other,own", this.order.join());
  }

  @TestMethod
  public async givesEachWaitingChatOneStepInTurn(): Promise<void> {
    await Promise.all(["a", "b"].map(t => this.takeAsync(t)));

    Assert.areEqual("a,b,a,b,a,b", this.order.join());
  }

  @TestMethod
  public async joinsAtOnceWhenNoOtherStepWasTakenInTheSameTurnAndWaitsInLineOtherwise(): Promise<void> {
    await this.endTurnAsync();
    const joined = ["a", "b", "c"].map(async t => {
      await SharedSteps.joinAsync();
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
    const waiting = SharedSteps.startAsync(this.clock).then(() => this.order.push("waiting"));
    await SharedSteps.joinAsync();
    this.order.push("later");
    await waiting;

    Assert.areEqual("waiting,later", this.order.join());
  }

  private async endTurnAsync(): Promise<void> {
    await StepPace.yieldAsync();
    await StepPace.yieldAsync();
  }

  private async passBesideAnotherAsync(steps: SharedSteps, milliseconds: number): Promise<void> {
    const other = SharedSteps.startAsync(this.clock).then(() => this.order.push("other"));
    this.clock.advance(milliseconds);
    await steps.nextWhenLongAsync();
    this.order.push("own");
    await other;
  }

  private async takeAsync(name: string): Promise<void> {
    const steps = await SharedSteps.startAsync(this.clock);
    this.order.push(name);
    await steps.nextAsync();
    this.order.push(name);
    await steps.nextAsync();
    this.order.push(name);
  }
}
