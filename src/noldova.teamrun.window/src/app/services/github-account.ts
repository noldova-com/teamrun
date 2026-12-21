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
import { HostSignIn, SignInState } from "@noldova/git.hosting.protocol";

export class GitHubAccount {
  private static readonly accounts: WeakMap<IWindowPartContext, GitHubAccount> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly listeners: Set<(isSame: boolean) => void> = new Set();
  private release: (() => void) | null = null;
  private login: string | null = null;
  private isKnown: boolean = false;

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
    this.release ??= this.context.onEvent(GitHubNames.signInChangedEvent, t => this.onChanged(HostSignIn.fromJson(t)));
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0)
        return;
      this.release?.();
      this.release = null;
      this.isKnown = false;
    };
  }

  public learn(signIn: HostSignIn): void {
    if (signIn.state === SignInState.Waiting || Object.isNull(this.release))
      return;
    const isChanged = this.isKnown && !this.isSame(signIn);
    this.keep(signIn);
    if (isChanged)
      this.tell(false);
  }

  private onChanged(signIn: HostSignIn): void {
    if (signIn.state === SignInState.Waiting)
      return;
    const isSame = this.isKnown && this.isSame(signIn);
    this.keep(signIn);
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

  private static loginOf(signIn: HostSignIn): string | null {
    return Object.isNull(signIn.account) ? null : signIn.account.login;
  }
}
