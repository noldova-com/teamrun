/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostingNames, HostingProtocolException, type HostReference, type MergeMethod, PullRequestAction, PullRequestActionAnswer, PullRequestActionOutcome,
  PullRequestActionRequest, PullRequestActions } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { PullRequestQuestion } from "../models/pull-request-question";

export class PullRequestActing {
  private readonly context: IWindowPartContext;
  private readonly reference: HostReference;
  private readonly timer: IPullRequestTimer;
  private readonly acted: () => void;
  private readonly actionsSignal: WritableSignal<PullRequestActions | null> = signal(null);
  private readonly failureSignal: WritableSignal<string | null> = signal(null);
  private readonly questionSignal: WritableSignal<PullRequestQuestion | null> = signal(null);
  private readonly noticeSignal: WritableSignal<string | null> = signal(null);
  private readonly sending: WritableSignal<boolean> = signal(false);
  private readonly unsure: WritableSignal<boolean> = signal(false);
  private readonly newerCommit: Signal<string | null> = computed(() => {
    const question = this.questionSignal();
    const actions = this.actionsSignal();
    return Object.isNull(question) || Object.isNull(actions) || question.commitId === actions.commitId ? null
      : Resources.formatActingNewer(question.commitId, actions.commitId);
  });
  private reading: number = 0;
  private readAt: number | null = null;
  private cancelEntry: (() => void) | null = null;
  private reviewBefore: string | null = null;
  private shownCommit: string | undefined;

  public readonly actions: Signal<PullRequestActions | null> = this.actionsSignal.asReadonly();
  public readonly failure: Signal<string | null> = this.failureSignal.asReadonly();
  public readonly question: Signal<PullRequestQuestion | null> = this.questionSignal.asReadonly();
  public readonly isOutdated: Signal<boolean> = computed(() => !Object.isNull(this.newerCommit()));
  public readonly notice: Signal<string | null> = computed(() => this.newerCommit() ?? this.noticeSignal());
  public readonly isSending: Signal<boolean> = this.sending.asReadonly();
  public readonly isUnsure: Signal<boolean> = this.unsure.asReadonly();
  public readonly comment: WritableSignal<string> = signal(String.empty);

  public constructor(context: IWindowPartContext, reference: HostReference, timer: IPullRequestTimer, acted: () => void) {
    this.context = context;
    this.reference = reference;
    this.timer = timer;
    this.acted = acted;
  }

  public enter(): void {
    if (!Object.isNull(this.cancelEntry) || this.isFresh || !Object.isNull(this.questionSignal()))
      return;
    this.cancelEntry = this.timer.after(Resources.actingEntryDelay, () => {
      this.cancelEntry = null;
      void this.readAsync();
    });
  }

  public leave(): void {
    this.cancelEntry?.();
    this.cancelEntry = null;
  }

  public forget(): void {
    this.leave();
    this.reading++;
    this.readAt = null;
    this.actionsSignal.set(null);
    this.failureSignal.set(null);
    this.unsure.set(false);
    this.end();
  }

  public follow(commit: string | undefined): void {
    const before = this.shownCommit;
    this.shownCommit = commit;
    const question = this.questionSignal();
    if (this.isHeld || Object.isNull(question) || Object.isUndefined(before) || Object.isUndefined(commit) || commit === before || commit === question.commitId)
      return;
    void this.loadAsync(true);
  }

  public async readAsync(): Promise<void> {
    if (this.unsure())
      await this.checkAsync();
    else
      await this.loadAsync();
  }

  public ask(action: PullRequestAction, mergeMethod: MergeMethod | null = null): void {
    const actions = this.actionsSignal();
    if (this.isHeld || Object.isNull(actions))
      return;
    this.noticeSignal.set(null);
    this.questionSignal.set(PullRequestQuestion.of(action, mergeMethod, actions));
  }

  public cancel(): void {
    if (this.isHeld)
      return;
    this.end();
  }

  public async confirmAsync(): Promise<void> {
    const question = this.questionSignal();
    const comment = this.comment().trim();
    const needsComment = question?.action === PullRequestAction.RequestChanges;
    if (this.isHeld || this.isOutdated() || Object.isNull(question) || (needsComment && comment.length === 0))
      return;
    if (!question.isLast) {
      this.questionSignal.set(question.named());
      return;
    }
    this.sending.set(true);
    this.noticeSignal.set(null);
    this.reviewBefore = this.actionsSignal()?.ownReviewId ?? null;
    try {
      const answer = await this.sendAsync(new PullRequestActionRequest(this.reference, question.commitId, question.baseBranch,
        question.action, needsComment ? comment : null, question.mergeMethod, question.skippedRules));
      if (this.questionSignal() === question)
        await this.settleAsync(question, answer);
      else
        this.acted();
    }
    finally {
      this.sending.set(false);
    }
  }

  public async checkAsync(): Promise<void> {
    const question = this.questionSignal();
    const seen = this.actionsSignal();
    if (Object.isNull(question))
      return;
    if (this.isOutdated() && !Object.isNull(seen) && !this.isHeld)
      this.askAgain(question, seen, null);
    if (!this.unsure())
      return;
    const actions = await this.loadAsync();
    if (Object.isNull(actions))
      return;
    this.unsure.set(false);
    if (question.isDoneIn(actions, this.reviewBefore))
      this.finish();
    else if (!this.isOutdated())
      this.askAgain(question, actions, Resources.actingNotDone);
  }

  private get isFresh(): boolean {
    return !Object.isNull(this.readAt) && this.timer.now() - this.readAt < Resources.actingFreshAge;
  }

  private get isHeld(): boolean {
    return this.sending() || this.unsure();
  }

  private async loadAsync(isQuiet: boolean = false): Promise<PullRequestActions | null> {
    const reading = ++this.reading;
    this.readAt = this.timer.now();
    let actions: PullRequestActions | null = null;
    let failure: string | null = null;
    try {
      const answer = await this.context.requestAsync(HostingNames.nameOf(GitHubNames.moduleId, HostingNames.readPullRequestActionsMethod), this.reference.toJson());
      actions = Object.isNull(answer) ? null : PullRequestActions.fromJson(answer);
    }
    catch (error) {
      if (!PullRequestActing.isRequestFailure(error))
        throw error;
      failure = error.message;
    }
    if (reading !== this.reading || (isQuiet && Object.isNull(actions)))
      return null;
    this.actionsSignal.set(actions);
    this.failureSignal.set(failure);
    return actions;
  }

  private async sendAsync(request: PullRequestActionRequest): Promise<PullRequestActionAnswer | null> {
    try {
      const answer = await this.context.requestAsync(HostingNames.nameOf(GitHubNames.moduleId, HostingNames.changePullRequestMethod), request.toJson());
      return Object.isNull(answer) ? null : PullRequestActionAnswer.fromJson(answer);
    }
    catch (error) {
      if (!PullRequestActing.isRequestFailure(error))
        throw error;
      return new PullRequestActionAnswer(PullRequestActionOutcome.Unanswered);
    }
  }

  private async settleAsync(question: PullRequestQuestion, answer: PullRequestActionAnswer | null): Promise<void> {
    if (Object.isNull(answer)) {
      this.noticeSignal.set(Resources.actingSignedOut);
      return;
    }
    switch (answer.outcome) {
      case PullRequestActionOutcome.Accepted:
        this.finish();
        await this.loadAsync();
        return;
      case PullRequestActionOutcome.Unanswered:
        this.unsure.set(true);
        this.noticeSignal.set(Resources.actingUnsure);
        await this.checkAsync();
        return;
      case PullRequestActionOutcome.Refused:
        this.noticeSignal.set(Object.isNull(answer.reason) ? Resources.actingRefused : Resources.formatActingRefused(answer.reason));
        return;
      default: {
        const notice = answer.outcome === PullRequestActionOutcome.Changed ? Resources.actingChanged : Resources.actingRulesChanged;
        this.noticeSignal.set(notice);
        const actions = await this.loadAsync();
        this.acted();
        if (!Object.isNull(actions) && !this.isOutdated())
          this.askAgain(question, actions, notice);
      }
    }
  }

  private askAgain(question: PullRequestQuestion, actions: PullRequestActions, notice: string | null): void {
    this.questionSignal.set(PullRequestQuestion.of(question.action, question.mergeMethod, actions));
    this.noticeSignal.set(notice);
  }

  private finish(): void {
    this.end();
    this.acted();
  }

  private end(): void {
    this.questionSignal.set(null);
    this.noticeSignal.set(null);
    this.comment.set(String.empty);
  }

  private static isRequestFailure(error: unknown): error is RuntimeRequestException | JsonException | HostingProtocolException {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException;
  }
}
