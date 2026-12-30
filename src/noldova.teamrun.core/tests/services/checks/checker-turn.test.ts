/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, ApprovalNotDeniableException, CheckerTurn, TurnDetail } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, DetailKind, PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";

@TestClass
export class CheckerTurnTests {
  @TestMethod
  public async keepsTheLastTextAndTellsThePlansUse(): Promise<void> {
    const recorded: string[] = [];
    const turn = new CheckerTurn((windows, readAt) => recorded.push(`${windows.length} ${readAt}`));
    const before = turn.answer;

    await turn.onStartedAsync();
    await turn.onDetailAsync(new TurnDetail(DetailKind.Text, "First", null, null));
    await turn.onDetailAsync(new TurnDetail(DetailKind.Text, "Last", null, null));
    await turn.onDetailAsync(new TurnDetail(DetailKind.Note, "A note", null, null));
    await turn.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 40, null)], "now");

    Assert.areEqual("|Last|1 now", [before, turn.answer, ...recorded].join("|"));
  }

  @TestMethod
  public async refusesWhateverTheCheckerAsksFor(): Promise<void> {
    const turn = new CheckerTurn(() => undefined);
    const deny = new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);
    const allow = new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);

    const answer = await turn.onApprovalRequested(CheckerTurnTests.askOf([allow, deny]));
    await Assert.throwsAsync(() => turn.onApprovalRequested(CheckerTurnTests.askOf([allow])), ApprovalNotDeniableException);

    Assert.areEqual("no", answer);
    Assert.isNull(await turn.onQuestionsAsked());
    Assert.isNull(await turn.onWakeAsync());
  }

  @TestMethod
  public async leavesEverythingElseAlone(): Promise<void> {
    const turn = new CheckerTurn(() => undefined);

    turn.onThinking();
    turn.onCompacting();
    turn.onTaskOutput();
    await Promise.all([turn.onQuestionsPostedAsync(), turn.onObservedAsync(), turn.onUsageAsync(), turn.onPlanLeftAsync(), turn.onTaskStartedAsync(),
      turn.onTaskEndedAsync(), turn.onSharedServerFailedAsync()]);

    Assert.areEqual("", turn.answer);
  }

  private static askOf(options: readonly ApprovalOption[]): ApprovalAsk {
    return new ApprovalAsk("1", ApprovalKind.Command, "command", "Runs a command", {}, options);
  }
}
