/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DeviceCode, HostAccount, HostAccountEntry, HostAccountList, HostSignIn } from "@noldova/git.hosting.protocol";

import { GitHubAccount } from "../../../src/app/services/github-account";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";

describe("GitHubAccount", () => {
  const signedIn = (login: string): HostSignIn => HostSignIn.signedIn(new HostAccount(login, null, null, ["repo"]));
  const waiting = HostSignIn.waiting(new DeviceCode("WDJB-MJHT", "https://github.com/login/device", Date.parse("2026-11-20T10:00:00.000Z")));

  it("says whether each sign-in is the same account's, and not while signing in", () => {
    const context = new FakeWindowPartContext();
    const account = GitHubAccount.of(context);
    const heard: boolean[] = [];
    account.learn(signedIn("ada"));
    const release = account.onSignIn(t => heard.push(t));
    account.learn(signedIn("ada"));
    context.emitModule("git-github.signInChanged", signedIn("ada").toJson());
    context.emitModule("git-github.signInChanged", waiting.toJson());
    account.learn(waiting);
    account.learn(signedIn("ada"));
    expect(heard).toEqual([true]);

    context.emitModule("git-github.signInChanged", signedIn("bob").toJson());
    account.learn(HostSignIn.signedOut());
    context.emitModule("git-github.signInChanged", signedIn("bob").toJson());
    expect(heard).toEqual([true, false, false, false]);
    release();
  });

  it("waits for the kept sign-in while the keyring is silent, and takes the account it then holds for the same one", () => {
    const context = new FakeWindowPartContext();
    const account = GitHubAccount.of(context);
    const heard: boolean[] = [];
    const release = account.onSignIn(t => heard.push(t));
    account.learn(signedIn("ada"));

    account.learn(HostSignIn.restoring());
    context.emitModule("git-github.signInChanged", HostSignIn.restoring().toJson());
    expect(heard).toEqual([]);
    context.emitModule("git-github.signInChanged", signedIn("ada").toJson());

    expect(heard).toEqual([true]);
    release();
  });

  it("forgets the account once nobody listens, since it no longer hears of a change", () => {
    const context = new FakeWindowPartContext();
    const account = GitHubAccount.of(context);
    const [first, second]: boolean[][] = [[], []];
    const releases = [account.onSignIn(t => first?.push(t)), account.onSignIn(t => second?.push(t))];
    account.learn(signedIn("ada"));
    releases[0]?.();
    context.emitModule("git-github.signInChanged", signedIn("ada").toJson());
    expect([first, second]).toEqual([[], [true]]);
    releases[1]?.();
    releases[1]?.();
    context.emitModule("git-github.signInChanged", signedIn("ada").toJson());

    const release = account.onSignIn(t => first?.push(t));
    context.emitModule("git-github.signInChanged", signedIn("ada").toJson());
    expect([first, second]).toEqual([[false], [true]]);
    release();
  });

  it("tells of the accounts beside the first one: another one when it can't know or one is gone, the same when one is added", () => {
    const event = "git-github.accountsChanged";
    const context = new FakeWindowPartContext();
    const account = GitHubAccount.of(context);
    const heard: boolean[] = [];
    const release = account.onSignIn(t => heard.push(t));
    context.emitModule(event, PullRequestSamples.accounts("ada", "bob"));
    expect(heard).toEqual([false]);
    context.emitModule(event, PullRequestSamples.accounts("ada", "Bob"));
    context.emitModule(event, new HostAccountList([new HostAccountEntry(1, signedIn("ada")), new HostAccountEntry(2, signedIn("bob")),
      new HostAccountEntry(3, waiting)]).toJson());
    expect(heard).toEqual([false]);

    context.emitModule(event, PullRequestSamples.accounts("ada", "bob", "cid"));
    expect(heard).toEqual([false, true]);
    context.emitModule(event, PullRequestSamples.accounts("ada", "cid"));
    expect(heard).toEqual([false, true, false]);
    context.emitModule(event, new HostAccountList([new HostAccountEntry(1, signedIn("ada")),
      new HostAccountEntry(3, signedIn("cid"), "github.example.com")]).toJson());
    expect(heard).toEqual([false, true, false, false]);
    release();
    context.emitModule(event, PullRequestSamples.accounts("ada"));
    expect(heard).toHaveLength(4);
  });
});
