/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostingProtocolException, HostSignIn, SignInState } from "@noldova/git.hosting.protocol";
import { GitNames } from "@noldova/git.protocol";

import { Resources } from "../../resources";
import { TeammateSourceState } from "../enums/teammate-source-state";
import { GitHubAccount } from "./github-account";

export class PullRequestAccess {
  private static readonly windows: WeakMap<IWindowPartContext, Set<PullRequestAccess>> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly changed: () => void;
  private readonly peers: Set<PullRequestAccess>;
  private readonly stateSignal: WritableSignal<TeammateSourceState> = signal(TeammateSourceState.Reading);
  private readonly failureSignal: WritableSignal<string | null> = signal(null);
  private readonly releases: readonly (() => void)[];
  private reading: number = 0;

  public readonly state: Signal<TeammateSourceState> = this.stateSignal.asReadonly();
  public readonly failure: Signal<string | null> = this.failureSignal.asReadonly();

  public constructor(context: IWindowPartContext, changed: () => void = () => undefined) {
    this.context = context;
    this.changed = changed;
    this.peers = PullRequestAccess.windows.get(context) ?? new Set();
    this.peers.add(this);
    PullRequestAccess.windows.set(context, this.peers);
    this.releases = [
      context.onEvent(GitHubNames.signInChangedEvent, t => this.onSignIn(HostSignIn.fromJson(t).state)),
      context.onDependencyChanged(t => this.onDependency(t))
    ];
    void this.readAsync();
  }

  public readAgain(): void {
    for (const access of this.peers)
      void access.readAsync();
  }

  public stop(): void {
    this.reading++;
    this.peers.delete(this);
    for (const release of this.releases)
      release();
  }

  private onSignIn(state: SignInState): void {
    if (state !== SignInState.Waiting)
      void this.readAsync();
  }

  private onDependency(moduleId: string): void {
    if (moduleId === GitNames.moduleId || moduleId === GitHubNames.moduleId)
      void this.readAsync();
  }

  private async readAsync(): Promise<void> {
    const reading = ++this.reading;
    let state: TeammateSourceState;
    let failure: string | null = null;
    let signIn: HostSignIn | null = null;
    const hasGit = this.context.isDependencyActive(GitNames.moduleId);
    const hasGitHub = this.context.isDependencyActive(GitHubNames.moduleId);
    if (!hasGit || !hasGitHub) {
      state = TeammateSourceState.ModuleMissing;
      failure = Resources.formatChatPullRequestsModuleMissing(hasGit, hasGitHub);
    }
    else
      try {
        signIn = HostSignIn.fromJson(await this.context.requestAsync(GitHubNames.readSignInMethod, null));
        state = signIn.state === SignInState.SignedIn ? TeammateSourceState.Shown
          : signIn.state === SignInState.Restoring ? TeammateSourceState.Reading : TeammateSourceState.SignedOut;
      }
      catch (error) {
        if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException))
          throw error;
        state = TeammateSourceState.Failed;
        failure = error.message;
      }
    if (reading !== this.reading)
      return;
    if (!Object.isNull(signIn))
      GitHubAccount.of(this.context).learn(signIn);
    this.failureSignal.set(failure);
    this.stateSignal.set(state);
    this.changed();
  }
}
