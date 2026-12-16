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

export class PullRequestAccess {
  private readonly context: IWindowPartContext;
  private readonly stateSignal: WritableSignal<TeammateSourceState> = signal(TeammateSourceState.Reading);
  private readonly failureSignal: WritableSignal<string | null> = signal(null);
  private readonly releases: readonly (() => void)[];
  private reading: number = 0;

  public readonly state: Signal<TeammateSourceState> = this.stateSignal.asReadonly();
  public readonly failure: Signal<string | null> = this.failureSignal.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.releases = [
      context.onEvent(GitHubNames.signInChangedEvent, t => this.onSignIn(HostSignIn.fromJson(t).state)),
      context.onDependencyChanged(t => this.onDependency(t))
    ];
    void this.readAsync();
  }

  public readAgain(): void {
    void this.readAsync();
  }

  public stop(): void {
    this.reading++;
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
    const hasGit = this.context.isDependencyActive(GitNames.moduleId);
    const hasGitHub = this.context.isDependencyActive(GitHubNames.moduleId);
    if (!hasGit || !hasGitHub) {
      state = TeammateSourceState.ModuleMissing;
      failure = Resources.formatChatPullRequestsModuleMissing(hasGit, hasGitHub);
    }
    else
      try {
        const signIn = HostSignIn.fromJson(await this.context.requestAsync(GitHubNames.readSignInMethod, null));
        state = signIn.state === SignInState.SignedIn ? TeammateSourceState.Shown : TeammateSourceState.SignedOut;
      }
      catch (error) {
        if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException))
          throw error;
        state = TeammateSourceState.Failed;
        failure = error.message;
      }
    if (reading !== this.reading)
      return;
    this.failureSignal.set(failure);
    this.stateSignal.set(state);
  }
}
