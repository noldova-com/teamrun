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
import { HostChanges, HostItem, HostReference, MergeMethod, MergeRule, MergeRuleKind, PullRequestAction, PullRequestActionAnswer, PullRequestActionOutcome,
  PullRequestActions, PullRequestBlock, ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";

import { ChatPullRequest } from "../../../src/app/models/chat-pull-request";
import { PullRequestActing } from "../../../src/app/services/pull-request-acting";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PullRequestActing", () => {
  const readMethod = "git-github.readPullRequestActions";
  const changeMethod = "git-github.changePullRequest";
  const stateMethod = "git-github.readReference";
  const reference = new HostReference("git-github", "octocat", "hello-world", 7);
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
  const checkFailed = "It can't merge yet: the check “Windows x64” failed.";
  const lost = (): JsonValue => {
    throw new RuntimeRequestException(FailureCode.Disconnected, "The connection ended.");
  };
  const answers = (outcome: PullRequestActionOutcome, reason: string | null = null): void => {
    context.answerModule(changeMethod, () => new PullRequestActionAnswer(outcome, reason).toJson());
  };
  const itemOf = (state: ReferenceState, commit: string): ChatPullRequest => ChatPullRequest.ofItem(new HostItem(reference,
    ReferenceKind.PullRequest, state, "Fix the greeting", "https://github.com/octocat/hello-world/pull/7", null, 1,
    state === ReferenceState.Open ? null : 2, 0, new HostChanges(1, 0, 1, "fix-greeting", "main", commit)));
  const follow = (commit: string): void => acting.follow(itemOf(ReferenceState.Open, commit), false, null);
  const shows = (state: ReferenceState, commit: string = seen): void => {
    const changes = new HostChanges(1, 0, 1, "fix-greeting", "main", commit);
    context.answerModule(stateMethod, () => new HostItem(reference, ReferenceKind.PullRequest, state, "Fix the greeting",
      "https://github.com/octocat/hello-world/pull/7", null, 1, 2, 0, changes).toJson());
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
    acting = new PullRequestActing(context, reference, timer, () => acted++);
  });

  it("asks nothing before it knows what the account may do, and nothing the host doesn't allow", async () => {
    acting.ask(PullRequestAction.Close);
    const early = acting.question();
    const notices: (string | null)[] = [];
    const tryAsync = async (action: PullRequestAction, method: MergeMethod | null = null): Promise<void> => {
      acting.ask(action, method);
      notices.push(acting.notice());
      await acting.confirmAsync();
    };
    await startAsync(new PullRequestActions(seen, "main", PullRequestBlock.Own, null, [MergeMethod.Squash], [failed], false, false, null));
    await tryAsync(PullRequestAction.Approve);
    await tryAsync(PullRequestAction.Close);
    await tryAsync(PullRequestAction.Merge, MergeMethod.Squash);
    await startAsync(actionsOf());
    await tryAsync(PullRequestAction.Merge, MergeMethod.Rebase);

    expect([early, acting.needsLook()]).toEqual([null, true]);
    expect(notices).toEqual([Resources.actingNotAllowed, Resources.actingNotAllowed, checkFailed, Resources.actingMethodGone]);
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

  it("asks again with the comment kept when only the base branch changed meanwhile", async () => {
    await startAsync(actionsOf(), new PullRequestActions(seen, "release", null, null, [MergeMethod.Squash], [], true, true, null));
    answers(PullRequestActionOutcome.Changed);
    acting.ask(PullRequestAction.RequestChanges);
    acting.comment.set("Keep the old format.");

    await acting.confirmAsync();

    expect([acting.question()?.baseBranch, acting.comment(), acting.notice(), acted, sent().length]).toEqual(["release", "Keep the old format.",
      Resources.actingChanged, 1, 1]);
  });

  it("keeps the question on its commit after a newer one refused it, and takes the newer one only once the person looks again", async () => {
    await startAsync(actionsOf(), actionsOf(newer));
    answers(PullRequestActionOutcome.Changed);
    acting.ask(PullRequestAction.RequestChanges);
    acting.comment.set("Keep the old format.");
    await acting.confirmAsync();
    await acting.confirmAsync();
    const told = [acting.question()?.commitId, acting.isOutdated(), acting.notice(), acted, sent().length];
    await acting.checkAsync();

    expect(told).toEqual([seen, true, "There's a newer commit now, bbbbbbb. Nothing was done.", 1, 1]);
    expect([acting.question()?.commitId, acting.isOutdated(), acting.notice(), acting.comment()]).toEqual([newer, false, null, "Keep the old format."]);
  });

  it("tells of a newer commit as soon as the row shows one, and never merges it before the person has looked again", async () => {
    await startAsync(actionsOf(), actionsOf(newer));
    answers(PullRequestActionOutcome.Accepted);
    follow(seen);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    follow(newer);
    await Wait.until(() => expect(acting.isOutdated()).toBe(true));
    await acting.confirmAsync();
    const before = [acting.question()?.commitId, acting.notice(), sent().length];
    await acting.checkAsync();
    await acting.confirmAsync();

    expect(before).toEqual([seen, "There's a newer commit now, bbbbbbb. Nothing was done.", 0]);
    expect(sent()).toEqual([expect.objectContaining({ commitId: newer })]);
  });

  it("reads nothing for a commit without a question or for the question's own, and keeps what it knew when that read fails", async () => {
    await startAsync(actionsOf());
    follow(newer);
    follow(seen);
    acting.ask(PullRequestAction.Approve);
    follow(seen);
    follow(newer);
    follow(seen);
    const quiet = context.requestCount(readMethod);
    context.answerModule(readMethod, lost);
    follow(newer);
    await Wait.until(() => expect(context.requestCount(readMethod)).toBe(quiet + 1));
    await Promise.resolve();

    expect(quiet).toBe(1);
    expect([acting.actions()?.commitId, acting.notice(), acting.isOutdated(), acting.question()?.commitId]).toEqual([seen, null, false, seen]);
  });

  it("tells of a newer commit when an answer was lost, and not that nothing was done, until the person looks again", async () => {
    await startAsync(actionsOf(), actionsOf(newer));
    answers(PullRequestActionOutcome.Unanswered);
    acting.ask(PullRequestAction.Approve);
    await acting.confirmAsync();

    expect([acting.isUnsure(), acting.isOutdated(), acting.question()?.commitId, sent().length]).toEqual([false, true, seen, 1]);
    expect(acting.notice()).toBe(`There's a newer commit now, bbbbbbb. ${Resources.actingUntold}`);
    await acting.checkAsync();
    expect([acting.question()?.commitId, acting.needsLook(), acting.notice()]).toEqual([newer, false, null]);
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
    expect([acting.question()?.skippedRules.length, acting.notice()]).toEqual([2, Resources.actingRulesChanged]);
  });

  it("keeps the question and says why when the newer commit can't be merged, until another look finds that it can", async () => {
    await startAsync(actionsOf(), actionsOf(newer), actionsOf(newer, [failed], false), actionsOf(newer));
    answers(PullRequestActionOutcome.Accepted);
    follow(seen);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    await acting.checkAsync();
    const unasked = context.requestCount(readMethod);
    follow(newer);
    await Wait.until(() => expect(acting.isOutdated()).toBe(true));
    await acting.checkAsync();
    await acting.confirmAsync();
    const blocked = [acting.question()?.commitId, acting.needsLook(), acting.notice(), sent().length];
    await acting.checkAsync();
    const open = [acting.question()?.commitId, acting.needsLook(), acting.notice()];
    await acting.confirmAsync();

    expect(unasked).toBe(1);
    expect(blocked).toEqual([newer, true, checkFailed, 0]);
    expect(open).toEqual([newer, false, null]);
    expect(sent()).toEqual([expect.objectContaining({ commitId: newer, skippedRules: [] })]);
  });

  it("keeps the question and says what changed and why when a rule newly stands in the way of the merge", async () => {
    await startAsync(actionsOf(), actionsOf(seen, [failed], false));
    answers(PullRequestActionOutcome.RulesChanged);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    await acting.confirmAsync();
    await acting.confirmAsync();

    expect([acting.question()?.action, acting.needsLook(), acting.notice(), acted, sent().length]).toEqual(["Merge", true,
      `${Resources.actingRulesChanged} ${checkFailed}`, 1, 1]);
    acting.cancel();
    expect([acting.question(), acting.notice()]).toEqual([null, null]);
  });

  it("says when another look couldn't read GitHub, looks once at a time, and leaves a question canceled meanwhile closed", async () => {
    await startAsync(actionsOf(), actionsOf(seen, [failed], false));
    answers(PullRequestActionOutcome.RulesChanged);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    await acting.confirmAsync();
    context.answerModule(readMethod, lost);
    await acting.checkAsync();
    const failure = [acting.notice(), acting.needsLook()];
    context.answerModule(readMethod, () => null);
    await acting.checkAsync();
    const signedOut = acting.notice();
    const answer = new DeferredResponse();
    context.answerModule(readMethod, () => answer.promise);
    const before = context.requestCount(readMethod);
    const looking = acting.checkAsync();
    await acting.checkAsync();
    const during = [acting.isLooking(), context.requestCount(readMethod) - before];
    acting.cancel();
    answer.resolve(actionsOf().toJson());
    await looking;

    expect(failure).toEqual(["GitHub couldn't be read: The connection ended.", true]);
    expect(signedOut).toBe(Resources.actingSignedOut);
    expect(during).toEqual([true, 1]);
    expect([acting.isLooking(), acting.question(), acting.notice()]).toEqual([false, null, null]);
  });

  it("leaves a failed look's reason with its question when the person asks anew from the menu", async () => {
    await startAsync(actionsOf(), actionsOf(newer));
    answers(PullRequestActionOutcome.Refused, "Merging is locked.");
    follow(seen);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    follow(newer);
    await Wait.until(() => expect(acting.isOutdated()).toBe(true));
    context.answerModule(readMethod, lost);
    await acting.checkAsync();
    const failure = acting.notice();
    acting.ask(PullRequestAction.Merge, MergeMethod.Merge);
    const anew = [acting.question()?.commitId, acting.needsLook(), acting.notice()];
    await acting.confirmAsync();

    expect(failure).toBe("GitHub couldn't be read: The connection ended.");
    expect(anew).toEqual([newer, false, null]);
    expect(acting.notice()).toBe("GitHub refused it: Merging is locked.");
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

  it("takes a lost merge or close as done only when the pull request shows just that, and never sends twice by itself", async () => {
    answers(PullRequestActionOutcome.Unanswered);
    const found: (readonly [string | undefined, string | null, boolean, boolean])[] = [];
    for (const [action, method, state, commit] of [[PullRequestAction.Merge, MergeMethod.Squash, ReferenceState.Merged, seen],
      [PullRequestAction.Close, null, ReferenceState.Closed, seen], [PullRequestAction.Merge, MergeMethod.Squash, ReferenceState.Closed, seen],
      [PullRequestAction.Merge, MergeMethod.Squash, ReferenceState.Merged, newer], [PullRequestAction.Close, null, ReferenceState.Merged, seen]] as const) {
      await startAsync(actionsOf(), ended());
      shows(state, commit);
      acting.ask(action, method);
      await acting.confirmAsync();
      found.push([acting.question()?.action, acting.notice(), acting.isUnsure(), acting.needsLook()]);
      acting.cancel();
    }

    const untold = `${Resources.actingUntold} ${Resources.actingEnded}`;
    expect(found).toEqual([[undefined, null, false, false], [undefined, null, false, false], ["Merge", untold, false, true], ["Merge", untold, false, true],
      ["Close", untold, false, true]]);
    expect([acted, sent().length]).toEqual([2, 5]);
  });

  it("keeps a review and its text after a lost answer, whatever review the account has by then", async () => {
    answers(PullRequestActionOutcome.Unanswered);
    for (const [action, latest] of [[PullRequestAction.RequestChanges, "PRR_2"], [PullRequestAction.RequestChanges, "PRR_1"],
      [PullRequestAction.Approve, "PRR_2"]] as const) {
      await startAsync(actionsOf(seen, [], true, "PRR_1"), actionsOf(seen, [], true, latest));
      acting.ask(action);
      acting.comment.set("Name the port.");
      await acting.confirmAsync();

      expect([acting.question()?.action, acting.comment(), acting.notice(), acting.isUnsure()])
        .toEqual([action, "Name the port.", Resources.actingUntold, false]);
      acting.cancel();
    }

    expect([acted, sent().length]).toEqual([0, 3]);
  });

  it("never says that nothing was done from the moment an answer is lost, while the pull request is looked at and when that fails", async () => {
    answers(PullRequestActionOutcome.Unanswered);
    const endedNewer = new PullRequestActions(newer, "main", PullRequestBlock.NotOpen, PullRequestBlock.NotOpen, [], [], false, false, null);
    const told = `There's a newer commit now, bbbbbbb. ${Resources.actingUntold}`;
    for (const [action, method] of [[PullRequestAction.Merge, MergeMethod.Squash], [PullRequestAction.Close, null]] as const) {
      await startAsync(actionsOf(), endedNewer);
      const state = new DeferredResponse();
      const count = context.requestCount(stateMethod);
      context.answerModule(stateMethod, () => state.promise);
      acting.ask(action, method);
      const sending = acting.confirmAsync();
      await Wait.until(() => expect(context.requestCount(stateMethod)).toBe(count + 1));
      const during = [acting.isUnsure(), acting.notice()];
      state.reject(new RuntimeRequestException(FailureCode.Disconnected, "The connection ended."));
      await sending;

      expect([during, [acting.isUnsure(), acting.notice()]]).toEqual([[true, told], [true, told]]);
      shows(ReferenceState.Open);
      await acting.checkAsync();
      acting.cancel();
    }
  });

  it("asks nothing more about a lost review of a pull request that has ended, which can be canceled at once", async () => {
    answers(PullRequestActionOutcome.Unanswered);
    for (const action of [PullRequestAction.Approve, PullRequestAction.RequestChanges]) {
      await startAsync(actionsOf(), ended());
      acting.ask(action);
      acting.comment.set("Name the port.");
      await acting.confirmAsync();

      expect([acting.question()?.action, acting.comment(), acting.isUnsure(), acting.notice()])
        .toEqual([action, "Name the port.", false, `${Resources.actingUntold} ${Resources.actingEnded}`]);
      acting.cancel();
      expect(acting.question()).toBeNull();
    }

    expect(context.requestCount(stateMethod)).toBe(0);
  });

  it("sends nothing once the pull request has left the open ones, until a look that began after that allows it", async () => {
    await startAsync(actionsOf(), actionsOf());
    answers(PullRequestActionOutcome.Accepted);
    follow(seen);
    acting.ask(PullRequestAction.RequestChanges);
    acting.comment.set("Name the port.");
    const held: (readonly [string | null, boolean, number])[] = [];
    const tryAsync = async (): Promise<void> => {
      await acting.confirmAsync();
      held.push([acting.notice(), acting.needsLook(), sent().length]);
    };
    acting.follow(itemOf(ReferenceState.Open, seen), true, null);
    await tryAsync();
    const look = new DeferredResponse();
    context.answerModule(readMethod, () => look.promise);
    const looking = acting.checkAsync();
    acting.follow(itemOf(ReferenceState.Closed, seen), true, null);
    look.resolve(actionsOf().toJson());
    await looking;
    await tryAsync();
    context.answerModule(readMethod, () => ended().toJson());
    await acting.checkAsync();
    await tryAsync();
    const kept = [acting.question()?.action, acting.comment()];
    context.answerModule(readMethod, () => actionsOf().toJson());
    await acting.checkAsync();
    acting.follow(itemOf(ReferenceState.Closed, seen), true, null);
    await acting.confirmAsync();

    expect(held).toEqual([[Resources.actingUnlisted, true, 0], [Resources.actingEnded, true, 0], [Resources.actingEnded, true, 0]]);
    expect([kept, sent().length]).toEqual([["RequestChanges", "Name the port."], 1]);
  });

  it("allows nothing after a lost merge while what became of the pull request can't be read", async () => {
    await startAsync(actionsOf(), ended());
    answers(PullRequestActionOutcome.Unanswered);
    context.answerModule(stateMethod, lost);
    acting.ask(PullRequestAction.Merge, MergeMethod.Squash);
    await acting.confirmAsync();
    const failed = [acting.question()?.action, acting.isUnsure(), acting.notice()];
    context.answerModule(stateMethod, () => null);
    await acting.checkAsync();
    const hidden = [acting.question()?.action, acting.isUnsure(), acting.notice()];
    context.answerModule(stateMethod, () => {
      throw new TypeError("A fault of its own.");
    });
    await expect(acting.checkAsync()).rejects.toThrow("A fault of its own.");
    shows(ReferenceState.Merged);
    await acting.checkAsync();

    expect([failed, hidden]).toEqual([["Merge", true, Resources.actingUnsure], ["Merge", true, Resources.actingUnsure]]);
    expect([acting.question(), acting.isUnsure(), acted, sent().length]).toEqual([null, false, 1, 1]);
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
    shows(ReferenceState.Closed);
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
