/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostReference, MergeMethod, MergeRule, MergeRuleKind, PullRequestAction, PullRequestActionAnswer, PullRequestActionOutcome, PullRequestActions,
  PullRequestBlock } from "@noldova/git.hosting.protocol";

import { PullRequestActing } from "../../../src/app/services/pull-request-acting";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PullRequestActing", () => {
  const readMethod = "git-github.readPullRequestActions";
  const changeMethod = "git-github.changePullRequest";
  const seen = "a".repeat(40);
  const newer = "b".repeat(40);
  const failed = new MergeRule(MergeRuleKind.FailedCheck, "Windows x64");
  const review = new MergeRule(MergeRuleKind.MissingReview);
  let context: FakeWindowPartContext;
  let reads: JsonValue[];
  let acted: number;
  let timer: ManualPullRequestTimer;
  let acting: PullRequestActing;

  const actionsOf = (commit: string = seen, rules: readonly MergeRule[] = [], canSkip: boolean = true, ownReviewId: string | null = null): PullRequestActions =>
    new PullRequestActions(commit, "main", null, null, [MergeMethod.Squash, MergeMethod.Merge], rules, canSkip, true, ownReviewId);
  const ended = (): PullRequestActions => new PullRequestActions(seen, "main", PullRequestBlock.NotOpen, PullRequestBlock.NotOpen, [], [], false, false, null);
  const lost = (): JsonValue => {
    throw new RuntimeRequestException(FailureCode.Disconnected, "The connection ended.");
  };
  const answers = (outcome: PullRequestActionOutcome, reason: string | null = null): void => {
    context.answerModule(changeMethod, () => new PullRequestActionAnswer(outcome, reason).toJson());
  };
  const sent = (): readonly JsonValue[] => context.requests.filter(t => t.method === changeMethod).map(t => t.parameters);

  async function startAsync(...answered: readonly PullRequestActions[]): Promise<void> {
    reads = answered.map(t => t.toJson());
    context.answerModule(readMethod, () => reads.length > 1 ? reads.shift() ?? null : reads[0] ?? null);
    await acting.readAsync();
  }

  beforeEach(() => {
    context = new FakeWindowPartContext();
    acted = 0;
    timer = new ManualPullRequestTimer();
    acting = new PullRequestActing(context, new HostReference("git-github", "octocat", "hello-world", 7), timer, () => acted++);
  });

  it("asks nothing before it knows what the account may do, and nothing the host doesn't allow", async () => {
    acting.ask(PullRequestAction.Close);
    const early = acting.question();
    await startAsync(new PullRequestActions(seen, "main", PullRequestBlock.Own, null, [MergeMethod.Squash], [failed], false, false, null));
    const refused = [PullRequestAction.Approve, PullRequestAction.Close].map(t => {
      acting.ask(t);
      return acting.question();
    });
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    const ruled = acting.question();
    await startAsync(actionsOf());
    acting.ask(PullRequestAction.Merge, MergeMethod.Rebase);

    expect([early, ...refused, ruled, acting.question()]).toEqual([null, null, null, null, null]);
    await acting.confirmAsync();
    expect(sent()).toEqual([]);
  });

  it("sends an approval once for the commit seen, then ends the question, tells of it and reads again", async () => {
    await startAsync(actionsOf(), actionsOf(seen, [], true, "PRR_1"));
    const answer = new DeferredResponse();
    context.answerModule(changeMethod, () => answer.promise);
    acting.ask(PullRequestAction.Approve);

    const first = acting.confirmAsync();
    await acting.confirmAsync();
    acting.cancel();
    acting.ask(PullRequestAction.Close);
    const held = [acting.isSending(), acting.question()?.action];
    answer.resolve(new PullRequestActionAnswer(PullRequestActionOutcome.Accepted).toJson());
    await first;

    expect(held).toEqual([true, "Approve"]);
    expect(sent()).toEqual([expect.objectContaining({ commitId: seen, baseBranch: "main", action: "Approve", comment: null, mergeMethod: null, skippedRules: [] })]);
    expect([acting.isSending(), acting.question(), acting.notice(), acted, acting.actions()?.ownReviewId]).toEqual([false, null, null, 1, "PRR_1"]);
  });

  it("wants a comment for requested changes and sends it without the space around it", async () => {
    await startAsync(actionsOf());
    answers(PullRequestActionOutcome.Accepted);
    acting.ask(PullRequestAction.RequestChanges);

    acting.comment.set("  ");
    await acting.confirmAsync();
    const without = sent().length;
    acting.comment.set(" Keep the old format.\n");
    await acting.confirmAsync();

    expect(without).toBe(0);
    expect(sent()).toEqual([expect.objectContaining({ action: "RequestChanges", comment: "Keep the old format." })]);
    expect(acting.comment()).toBe("");
  });

  it("asks a second time, with each rule named, before a merge that skips rules", async () => {
    await startAsync(actionsOf(seen, [failed, review]));
    answers(PullRequestActionOutcome.Accepted);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    const first = acting.question();

    await acting.confirmAsync();
    const second = acting.question();
    const between = sent().length;
    await acting.confirmAsync();

    expect([first?.isLast, first?.skippedRules.length, second?.isLast, between]).toEqual([false, 2, true, 0]);
    expect(sent()).toEqual([expect.objectContaining({ mergeMethod: "Squash", skippedRules: [failed.toJson(), review.toJson()] })]);
  });

  it("keeps the comment and asks for the new commit when the pull request changed meanwhile", async () => {
    await startAsync(actionsOf(), actionsOf(newer));
    answers(PullRequestActionOutcome.Changed);
    acting.ask(PullRequestAction.RequestChanges);
    acting.comment.set("Keep the old format.");

    await acting.confirmAsync();

    expect([acting.question()?.commitId, acting.comment(), acting.notice(), acted, sent().length]).toEqual([newer, "Keep the old format.",
      Resources.actingChanged, 1, 1]);
  });

  it("asks both times again when the rules changed, and keeps the question while the new state can't be read", async () => {
    await startAsync(actionsOf(seen, [failed]), actionsOf(seen, [failed, review]));
    answers(PullRequestActionOutcome.RulesChanged);
    acting.ask(PullRequestAction.Merge, MergeMethod.Merge);
    await acting.confirmAsync();
    await acting.confirmAsync();
    const again = acting.question();
    const notice = acting.notice();
    context.answerModule(readMethod, lost);
    await acting.confirmAsync();
    await acting.confirmAsync();

    expect([again?.isLast, again?.skippedRules.length, notice]).toEqual([false, 2, Resources.actingRulesChanged]);
    expect([acting.question()?.skippedRules.length, acting.notice(), acting.failure()]).toEqual([2, Resources.actingRulesChanged, "The connection ended."]);
  });

  it("shows GitHub's refusal with its reason, or a sign-in that ended, and keeps the question", async () => {
    await startAsync(actionsOf());
    acting.ask(PullRequestAction.Close);
    const notices: (string | null)[] = [];
    for (const answer of [new PullRequestActionAnswer(PullRequestActionOutcome.Refused, "Closing is locked."),
      new PullRequestActionAnswer(PullRequestActionOutcome.Refused), null]) {
      context.answerModule(changeMethod, () => answer?.toJson() ?? null);
      await acting.confirmAsync();
      notices.push(acting.notice());
    }

    expect(notices).toEqual(["GitHub refused it: Closing is locked.", Resources.actingRefused, Resources.actingSignedOut]);
    expect([acting.question()?.action, acted]).toEqual(["Close", 0]);
    acting.cancel();
    expect([acting.question(), acting.notice()]).toEqual([null, null]);
  });

  it("finds out what happened after a lost answer, and never sends twice by itself", async () => {
    for (const [action, method, after] of [[PullRequestAction.Merge, MergeMethod.Squash, ended()], [PullRequestAction.Close, null, ended()],
      [PullRequestAction.Approve, null, actionsOf(seen, [], true, "PRR_2")]] as const) {
      await startAsync(actionsOf(seen, [], true, "PRR_1"), after);
      answers(PullRequestActionOutcome.Unanswered);
      acting.ask(action, method);
      await acting.confirmAsync();
      expect([acting.question(), acting.notice(), acting.isUnsure()]).toEqual([null, null, false]);
    }
    await startAsync(actionsOf());
    context.answerModule(changeMethod, lost);
    acting.ask(PullRequestAction.Approve);
    await acting.confirmAsync();

    expect([acted, sent().length]).toEqual([3, 4]);
    expect([acting.question()?.action, acting.notice(), acting.isUnsure()]).toEqual(["Approve", Resources.actingNotDone, false]);
  });

  it("allows nothing after a lost answer until the pull request could be read", async () => {
    await startAsync(actionsOf());
    context.answerModule(changeMethod, lost).answerModule(readMethod, lost);
    acting.ask(PullRequestAction.Close);
    await acting.confirmAsync();
    const unsure = [acting.isUnsure(), acting.notice()];
    await acting.confirmAsync();
    acting.cancel();
    const held = [sent().length, acting.question()?.action];
    context.answerModule(readMethod, () => ended().toJson());
    await acting.readAsync();

    expect(unsure).toEqual([true, Resources.actingUnsure]);
    expect(held).toEqual([1, "Close"]);
    expect([acting.isUnsure(), acting.question(), acted]).toEqual([false, null, 1]);
    await acting.checkAsync();
    expect(acting.isUnsure()).toBe(false);
  });

  it("shows the newest read only, no actions where the account may do none, and lets another error through", async () => {
    const first = new DeferredResponse();
    context.answerModule(readMethod, () => first.promise);
    const reading = acting.readAsync();
    await startAsync(actionsOf(newer));
    first.resolve(actionsOf().toJson());
    await reading;
    const newest = acting.actions()?.commitId;
    context.answerModule(readMethod, () => null);
    await acting.readAsync();
    const none = acting.actions();
    context.answerModule(readMethod, () => {
      throw new TypeError("Broken.");
    });

    expect([newest, none]).toEqual([newer, null]);
    await expect(acting.readAsync()).rejects.toThrow("Broken.");
    await startAsync(actionsOf());
    context.answerModule(changeMethod, () => {
      throw new TypeError("Broken too.");
    });
    acting.ask(PullRequestAction.Close);
    await expect(acting.confirmAsync()).rejects.toThrow("Broken too.");
    expect(acting.isSending()).toBe(false);
  });

  it("reads once the pointer or the focus has stayed a moment, and not again while the answer is fresh or a question is open", async () => {
    await startAsync(actionsOf());
    const count = (): number => context.requests.filter(t => t.method === readMethod).length;
    const counts = [count()];
    acting.enter();
    counts.push(timer.pending);
    timer.time += Resources.actingFreshAge;
    acting.enter();
    acting.enter();
    counts.push(timer.pending);
    acting.leave();
    counts.push(timer.pending);
    acting.enter();
    timer.fire();
    counts.push(count());
    await Wait.until(() => expect(acting.actions()).not.toBeNull());
    timer.time += Resources.actingFreshAge;
    acting.ask(PullRequestAction.Approve);
    acting.enter();

    expect(counts).toEqual([1, 0, 1, 0, 2]);
    expect([timer.pending, timer.waits]).toEqual([0, [Resources.actingEntryDelay, Resources.actingEntryDelay]]);
  });

  it("forgets the question, the comment and what the account may do, and leaves an answer that comes later alone", async () => {
    await startAsync(actionsOf());
    const answer = new DeferredResponse();
    context.answerModule(changeMethod, () => answer.promise);
    acting.ask(PullRequestAction.RequestChanges);
    acting.comment.set("Keep the old format.");
    const sending = acting.confirmAsync();
    acting.forget();
    const forgotten = [acting.question(), acting.actions(), acting.comment()];
    answer.resolve(new PullRequestActionAnswer(PullRequestActionOutcome.Unanswered).toJson());
    await sending;

    expect(forgotten).toEqual([null, null, ""]);
    expect([acting.isUnsure(), acting.isSending(), acting.notice(), acted]).toEqual([false, false, null, 1]);
  });
});
