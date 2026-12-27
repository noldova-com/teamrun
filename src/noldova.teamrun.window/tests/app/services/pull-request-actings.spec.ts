/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { GitHubNames } from "@noldova/git.github.protocol";
import { HostAccount, HostReference, HostSignIn, MergeMethod, PullRequestAction, PullRequestActions } from "@noldova/git.hosting.protocol";

import { PullRequestActings } from "../../../src/app/services/pull-request-actings";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";

describe("PullRequestActings", () => {
  const reference = (number: number, owner: string = "octocat"): HostReference => new HostReference("git-github", owner, "hello-world", number);
  const signedIn = (login: string): HostSignIn => HostSignIn.signedIn(new HostAccount(login, null, null, ["repo"]));
  let context: FakeWindowPartContext;

  beforeEach(() => {
    context = new FakeWindowPartContext();
    context.answerModule("git-github.readPullRequestActions",
      () => new PullRequestActions("a".repeat(40), "main", null, null, [MergeMethod.Squash], [], false, true, null).toJson());
  });

  afterEach(() => PullRequestActings.release(context));

  it("keeps one for each pull request, however its owner is written, until it is released", () => {
    const first = PullRequestActings.of(context).actingOf(reference(7));
    const same = PullRequestActings.of(context).actingOf(reference(7, "OctoCat"));
    const other = PullRequestActings.of(context).actingOf(reference(8));
    PullRequestActings.release(context);
    PullRequestActings.release(context);

    expect([same === first, other === first, PullRequestActings.of(context).actingOf(reference(7)) === first]).toEqual([true, false, false]);
  });

  it("forgets an open question when another account signs in, and keeps it for the same one", async () => {
    const acting = PullRequestActings.of(context).actingOf(reference(7));
    context.emitModule(GitHubNames.signInChangedEvent, signedIn("dev").toJson());
    await acting.readAsync();
    acting.ask(PullRequestAction.Approve);
    context.emitModule(GitHubNames.signInChangedEvent, signedIn("dev").toJson());
    const kept = acting.question()?.action;
    context.emitModule(GitHubNames.signInChangedEvent, signedIn("lead").toJson());

    expect([kept, acting.question(), acting.actions()]).toEqual(["Approve", null, null]);
  });
});
