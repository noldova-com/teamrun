/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostAccountList, HostSignIn, SignInState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";

export class GitHubAccount {
  private static readonly accounts: WeakMap<IWindowPartContext, GitHubAccount> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly listeners: Set<(isSame: boolean) => void> = new Set();
  private releases: readonly (() => void)[] = [];
  private login: string | null = null;
  private isKnown: boolean = false;
  private others: ReadonlySet<string> | null = null;

  private constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public static of(context: IWindowPartContext): GitHubAccount {
    const known = GitHubAccount.accounts.get(context);
    if (!Object.isUndefined(known))
      return known;
    const account = new GitHubAccount(context);
    GitHubAccount.accounts.set(context, account);
    return account;
  }

  public onSignIn(listener: (isSame: boolean) => void): () => void {
    if (this.listeners.size === 0)
      this.releases = [
        this.context.onEvent(GitHubNames.signInChangedEvent, t => this.onChanged(HostSignIn.fromJson(t))),
        this.context.onEvent(GitHubNames.accountsChangedEvent, t => this.onAccounts(HostAccountList.fromJson(t)))
      ];
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0)
        return;
      for (const release of this.releases)
        release();
      this.releases = [];
      this.isKnown = false;
      this.others = null;
    };
  }

  public learn(signIn: HostSignIn): void {
    if (GitHubAccount.isOpen(signIn) || this.listeners.size === 0)
      return;
    const isChanged = this.isKnown && !this.isSame(signIn);
    this.keep(signIn);
    if (isChanged)
      this.tell(false);
  }

  private onChanged(signIn: HostSignIn): void {
    if (GitHubAccount.isOpen(signIn))
      return;
    const isSame = this.isKnown && this.isSame(signIn);
    this.keep(signIn);
    this.tell(isSame);
  }

  private onAccounts(list: HostAccountList): void {
    const known = this.others;
    const others = new Set(list.accounts.slice(1).flatMap(t => Object.isNull(t.signIn.account) ? []
      : [Resources.formatGitHubSignInKey(t.place, t.signIn.account.login)]));
    this.others = others;
    const isSame = !Object.isNull(known) && [...known].every(t => others.has(t));
    if (!isSame || others.size > known.size)
      this.tell(isSame);
  }

  private keep(signIn: HostSignIn): void {
    this.login = GitHubAccount.loginOf(signIn);
    this.isKnown = true;
  }

  private tell(isSame: boolean): void {
    for (const listener of [...this.listeners])
      listener(isSame);
  }

  private isSame(signIn: HostSignIn): boolean {
    return GitHubAccount.loginOf(signIn) === this.login;
  }

  private static isOpen(signIn: HostSignIn): boolean {
    return signIn.state === SignInState.Waiting || signIn.state === SignInState.Restoring;
  }

  private static loginOf(signIn: HostSignIn): string | null {
    return Object.isNull(signIn.account) ? null : signIn.account.login;
  }
}
