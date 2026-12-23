/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderUseGate } from "@noldova/teamrun.core";

const live = new AbortController().signal;

@TestClass
export class ProviderUseGateTests {
  @TestMethod
  public async keepsANewUseWaitingWhileAnUpdateHoldsTheProgramAndLeavesOtherProvidersAlone(): Promise<void> {
    const gate = new ProviderUseGate();
    const order: string[] = [];
    const running = gate.use("codex");
    const hold = gate.hold("codex");

    const entering = gate.enterAsync("codex", live).then(t => {
      order.push("entered");
      return t;
    });
    const other = await gate.enterAsync("claude", live);
    order.push("other entered");
    const held = `${gate.isHeld("codex")} ${gate.isHeld("claude")}`;
    order.push("released");
    hold[Symbol.dispose]();
    const entered = await entering;
    running[Symbol.dispose]();
    const used = gate.isUsed("codex");
    entered[Symbol.dispose]();
    other[Symbol.dispose]();

    Assert.areEqual("true false", held);
    Assert.areEqual("other entered,released,entered", order.join(","));
    Assert.isTrue(used);
    Assert.isFalse(gate.isUsed("codex") || gate.isUsed("claude") || gate.isHeld("codex"));
  }

  @TestMethod
  public async holdsAProgramOnlyOnceItsLastUseEndedAndCountsAUseEndedTwiceOnce(): Promise<void> {
    const gate = new ProviderUseGate();
    const order: string[] = [];
    const first = gate.use("codex");
    const second = gate.use("codex");
    const holding = Promise.all([gate.holdWhenIdleAsync("codex", live)]).then(([t]) => {
      order.push("held");
      return t;
    });

    first[Symbol.dispose]();
    first[Symbol.dispose]();
    const third = await gate.enterAsync("codex", live);
    order.push("a new use didn't wait");
    second[Symbol.dispose]();
    order.push("one use left");
    third[Symbol.dispose]();
    const hold = await holding;
    const isHeld = gate.isHeld("codex");
    hold[Symbol.dispose]();
    const again = await gate.holdWhenIdleAsync("codex", live);
    again[Symbol.dispose]();

    Assert.areEqual("a new use didn't wait,one use left,held", order.join(","));
    Assert.isTrue(isHeld);
    Assert.isFalse(gate.isHeld("codex"));
  }

  @TestMethod
  public async waitsAgainWhenAUseStartsBeforeTheUpdateTakesTheIdleProgram(): Promise<void> {
    const gate = new ProviderUseGate();
    const first = gate.use("codex");
    const holding = gate.holdWhenIdleAsync("codex", live);

    first[Symbol.dispose]();
    const second = gate.use("codex");
    await Promise.resolve();
    const early = gate.isHeld("codex");
    second[Symbol.dispose]();
    const hold = await holding;

    Assert.isFalse(early);
    Assert.isTrue(gate.isHeld("codex"));
    hold[Symbol.dispose]();
  }

  @TestMethod
  public async endsBothWaitsWithTheirSignalAndLeavesNothingHeldOrUsed(): Promise<void> {
    const gate = new ProviderUseGate();
    const stopped = new AbortController();
    const use = gate.use("codex");
    const holding = gate.holdWhenIdleAsync("codex", stopped.signal);
    const hold = gate.hold("claude");
    const entering = gate.enterAsync("claude", stopped.signal);

    stopped.abort(new Error("stopped"));

    await Assert.throwsAsync(() => holding, Error);
    await Assert.throwsAsync(() => entering, Error);
    use[Symbol.dispose]();
    hold[Symbol.dispose]();
    Assert.isFalse(gate.isHeld("codex") || gate.isUsed("codex") || gate.isHeld("claude") || gate.isUsed("claude"));
  }

  @TestMethod
  public endsOnlyItsOwnHoldWhenANewerOneTookItsPlace(): void {
    const gate = new ProviderUseGate();
    const older = gate.hold("codex");
    const newer = gate.hold("codex");

    older[Symbol.dispose]();
    const isHeld = gate.isHeld("codex");
    newer[Symbol.dispose]();

    Assert.isTrue(isHeld);
    Assert.isFalse(gate.isHeld("codex"));
  }
}
