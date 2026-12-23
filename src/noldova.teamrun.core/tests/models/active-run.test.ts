/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ActiveRun, ReplyEndedException, ReplyStop } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ErrorCode, QuestionAnswer } from "@noldova/teamrun.protocol";

@TestClass
export class ActiveRunTests {
  @TestMethod
  public keepsTheFirstStartOfARunThatStartsAgain(): void {
    const run = new ActiveRun("msg-1");

    Assert.areEqual("2026-12-10T10:00:00.000Z", run.startOnce("2026-12-10T10:00:00.000Z"));
    Assert.areEqual("2026-12-10T10:00:00.000Z", run.startOnce("2026-12-10T10:05:00.000Z"));
  }

  @TestMethod
  public async resolvesADecisionWithTheParametersItWasMadeWith(): Promise<void> {
    const run = new ActiveRun("msg-1");
    const params = new ApprovalDecideParams("a", "answer", [new QuestionAnswer("q", ["Yes"], null)]);

    Assert.isFalse(run.decide(params));
    const decision = run.awaitDecision("a");
    Assert.isTrue(run.isAwaitingDecision);
    Assert.isTrue(run.decide(params));

    Assert.areEqual(params, await decision);
    Assert.isFalse(run.isAwaitingDecision);
    Assert.isFalse(run.isCancelled);
    Assert.isFalse(run.signal.aborted);
  }

  @TestMethod
  public keepsWhoStoppedItOnceItIsCancelled(): void {
    const run = new ActiveRun("msg-1");
    const before = run.stop;
    const first = new ReplyStop("Ann");
    run.noteStopper(first);
    run.cancel();
    run.noteStopper(new ReplyStop());

    Assert.isNull(before);
    Assert.isTrue(run.stop === first);
    Assert.areEqual("Ann", run.stop.teammateName);
  }

  @TestMethod
  public saysOnItsSignalWhetherItEndedByItselfOrWasStopped(): void {
    const ended = new ActiveRun("msg-1");
    const stopped = new ActiveRun("msg-2");

    ended.close();
    ended.cancel();
    stopped.cancel();
    stopped.close();

    Assert.areEqual("true,true", [ended, stopped].map(t => t.signal.aborted).join(","));
    Assert.areEqual("false,true", [ended, stopped].map(t => ReplyEndedException.hasStopped(t.signal)).join(","));
  }

  @TestMethod
  public async settlesAskedOnlyOnceADecisionIsAwaited(): Promise<void> {
    const run = new ActiveRun("msg-1");
    let asked = false;
    void run.asked.then(() => {
      asked = true;
    });
    await Promise.resolve();
    Assert.isFalse(asked);

    void run.awaitDecision("a").catch(() => undefined);
    await run.asked;

    Assert.isTrue(asked);
  }

  @TestMethod
  public async rejectsAPendingDecisionWhenCancelled(): Promise<void> {
    const run = new ActiveRun("msg-1");
    const decision = run.awaitDecision("a");

    run.cancel();
    run.cancel();

    Assert.isTrue(run.isCancelled);
    Assert.isTrue(run.signal.aborted);
    Assert.isFalse(run.isAwaitingDecision);
    const failure = await ActiveRunTests.rejection(decision);
    Assert.areEqual(ErrorCode.Conflict, failure.info.name);
    Assert.areEqual("msg-1", failure.info.arguments[0]);
  }

  @TestMethod
  public abortsTheSignalAfterTheTurnOnlyOnACancelAfterIt(): void {
    const run = new ActiveRun("msg-1");
    run.cancel();
    const afterTurn = run.afterTurn();

    Assert.isTrue(run.signal.aborted);
    Assert.isFalse(afterTurn.aborted);
    run.cancel();
    Assert.isTrue(afterTurn.aborted);
    const closing = run.afterTurn();
    run.close();
    Assert.isFalse(closing.aborted);
  }

  @TestMethod
  public async cancelsAKeptRunAfterItsTurnThroughItsStopAndStaysOpenSoARefusedStopIsTriedAgain(): Promise<void> {
    const run = new ActiveRun("msg-1");
    const stops: string[] = [];
    run.keepOpen(() => {
      stops.push("stop");
      return stops.length === 1 ? Promise.reject(new Error("refused")) : Promise.resolve();
    }, () => true);
    run.close();
    const waiting = ActiveRunTests.rejection(run.awaitDecision("late"));

    const refused = await Assert.throwsAsync(() => run.cancelAfterTurn(), Error);
    await run.cancelAfterTurn();
    const later = ActiveRunTests.rejection(run.awaitDecision("later"));

    Assert.areEqual("refused", refused.message);
    Assert.areEqual("stop,stop", stops.join());
    Assert.areEqual(ErrorCode.Conflict, (await waiting).info.name);
    Assert.areEqual(ErrorCode.Conflict, (await later).info.name);
    Assert.isFalse(run.isAwaitingDecision);
    Assert.isTrue(run.isCancelled);
    Assert.isTrue(run.isOpen);
  }

  @TestMethod
  public async cancelsARunWithNothingKeptAfterItsTurnWithoutStoppingAnything(): Promise<void> {
    const run = new ActiveRun("msg-1");

    await run.cancelAfterTurn();

    Assert.isTrue(run.isCancelled);
    Assert.isTrue(run.isOpen);
  }

  @TestMethod
  public async withdrawsOneDecisionAndLeavesTheOthersWaiting(): Promise<void> {
    const run = new ActiveRun("msg-1");
    const first = run.awaitDecision("first");
    const second = run.awaitDecision("second");

    Assert.isTrue(run.withdraw("first"));
    Assert.isFalse(run.withdraw("first"));

    const failure = await ActiveRunTests.rejection(first);
    Assert.areEqual(ErrorCode.Conflict, failure.info.name);
    Assert.areEqual("first", failure.info.arguments[0]);
    Assert.isFalse(run.hasDecision("first"));
    Assert.isTrue(run.isAwaitingDecision);
    Assert.isFalse(run.signal.aborted);
    Assert.isTrue(run.decide(new ApprovalDecideParams("second", "accept")));
    Assert.areEqual("accept", (await second).optionId);
  }

  @TestMethod
  public rejectsABlankMessageId(): void {
    Assert.areEqual("messageId", Assert.throws(() => new ActiveRun(" "), ArgumentException).parameterName);
  }

  @TestMethod
  public async keepsConcurrentDecisionsSeparateAndClosesEveryWaiter(): Promise<void> {
    const run = new ActiveRun("msg-1");
    const first = run.awaitDecision("first");
    const second = run.awaitDecision("second");
    Assert.areEqual(ErrorCode.Conflict, (await ActiveRunTests.rejection(run.awaitDecision("first"))).info.name);
    Assert.isTrue(run.decide(new ApprovalDecideParams("second", "deny")));
    Assert.areEqual("deny", (await second).optionId);
    Assert.isTrue(run.hasDecision("first"));
    Assert.isFalse(run.hasDecision("second"));
    const third = run.awaitDecision("third");
    const rejected = Promise.all([ActiveRunTests.rejection(first), ActiveRunTests.rejection(third)]);
    run.close();
    Assert.areEqual(2, (await rejected).length);
    Assert.isFalse(run.isAwaitingDecision);
    Assert.isFalse(run.isCancelled);
    Assert.areEqual(ErrorCode.Conflict, (await ActiveRunTests.rejection(run.awaitDecision("late"))).info.name);
    Assert.throws(() => run.awaitDecision(" "), ArgumentException);
  }

  @TestMethod
  public async keepsItsDecisionsOpenPastTheTurnsCloseUntilReleased(): Promise<void> {
    const run = new ActiveRun("msg-1");
    Assert.isFalse(run.hasHelpers);
    const waiting = run.awaitDecision("during");
    let released = false;
    void run.released.then(() => { released = true; });

    run.keepOpen(ActiveRunTests.stopNothing, () => true);
    run.close();
    const late = run.awaitDecision("late");
    Assert.isTrue(run.signal.aborted);
    Assert.isTrue(run.isOpen);
    Assert.isTrue(run.isKept);
    Assert.isTrue(run.hasHelpers);
    Assert.isTrue(run.decide(new ApprovalDecideParams("late", "accept")));
    Assert.areEqual("accept", (await late).optionId);
    const rejected = ActiveRunTests.rejection(waiting);
    run.release();
    run.release();
    await run.released;

    Assert.areEqual(ErrorCode.Conflict, (await rejected).info.name);
    Assert.isFalse(run.isOpen);
    Assert.isFalse(run.isKept);
    Assert.isFalse(run.hasHelpers);
    Assert.isTrue(released);
    Assert.areEqual(ErrorCode.Conflict, (await ActiveRunTests.rejection(run.awaitDecision("after"))).info.name);
    Assert.isFalse(run.isCancelled);
  }

  @TestMethod
  public async closesItsDecisionsOnACancelEvenWhenKeptOpenAndKeepsNoneOpenOnceCancelled(): Promise<void> {
    const kept = new ActiveRun("msg-1");
    kept.keepOpen(ActiveRunTests.stopNothing, () => true);
    kept.close();
    const waiting = ActiveRunTests.rejection(kept.awaitDecision("late"));
    kept.cancel();
    const cancelled = new ActiveRun("msg-2");
    cancelled.cancel();
    cancelled.keepOpen(ActiveRunTests.stopNothing, () => true);
    cancelled.close();

    Assert.areEqual(ErrorCode.Conflict, (await waiting).info.name);
    Assert.areEqual("false,false", [kept.isOpen, cancelled.isOpen].join(","));
    await Promise.all([kept.released, cancelled.released]);
  }

  @TestMethod
  @TestData(false, false, "accept")
  @TestData(false, true, "refused")
  @TestData(true, false, "refused")
  public async opensAgainForLateWorkWithANewReleaseAndTakesDecisionsUnlessItWasCancelled(byCancel: boolean, afterTurn: boolean, answer: string): Promise<void> {
    const run = new ActiveRun("msg-1");
    const stops: string[] = [];
    run.keepOpen(ActiveRunTests.stopNothing, () => true);
    run.close();
    if (afterTurn)
      await run.cancelAfterTurn();
    if (byCancel)
      run.cancel();
    run.release();
    const first = run.released;

    run.reopen(() => {
      stops.push("late");
      return Promise.resolve();
    }, () => true);
    let released = false;
    void run.released.then(() => { released = true; });
    const asked = run.awaitDecision("late").then(t => t.optionId, () => "refused");
    run.decide(new ApprovalDecideParams("late", "accept"));
    const answered = await asked;
    const open = [run.isOpen, run.isKept, run.hasHelpers, released].join();
    await run.cancelAfterTurn();
    run.release();
    await run.released;

    Assert.areEqual(answer, answered);
    Assert.areEqual("true,true,true,false", open);
    Assert.areEqual("late", stops.join());
    Assert.isFalse(run.isOpen);
    Assert.isFalse(first === run.released);
  }

  private static stopNothing(): Promise<void> {
    return Promise.resolve();
  }

  private static async rejection(promise: Promise<unknown>): Promise<ServiceException> {
    try {
      await promise;
    }
    catch (error) {
      if (error instanceof ServiceException)
        return error;
      throw error;
    }
    throw new Error("The promise did not reject.");
  }
}
