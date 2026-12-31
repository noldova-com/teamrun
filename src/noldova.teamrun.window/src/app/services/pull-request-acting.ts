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
import { HostingNames, HostingProtocolException, HostItem, type HostReference, type MergeMethod, PullRequestAction, PullRequestActionAnswer,
  PullRequestActionOutcome, PullRequestActionRequest, PullRequestActions, PullRequestBlock } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { MergeRead } from "../models/merge-read";
import { PullRequestQuestion } from "../models/pull-request-question";

export class PullRequestActing {
  private readonly context: IWindowPartContext;
  private readonly reference: HostReference;
  private readonly timer: IPullRequestTimer;
  private readonly acted: () => void;
  private readonly limited: (error: Error) => void;
  private readonly actionsSignal: WritableSignal<PullRequestActions | null> = signal(null);
  private readonly questionSignal: WritableSignal<PullRequestQuestion | null> = signal(null);
  private readonly noticeSignal: WritableSignal<string | null> = signal(null);
  private readonly sending: WritableSignal<boolean> = signal(false);
  private readonly unsure: WritableSignal<boolean> = signal(false);
  private readonly untold: WritableSignal<boolean> = signal(false);
  private readonly looking: WritableSignal<boolean> = signal(false);
  private readonly away: WritableSignal<string | null> = signal(null);
  private readonly lookFailure: WritableSignal<string | null> = signal(null);
  private readonly newerCommit: Signal<string | null> = computed(() => {
    const question = this.questionSignal();
    const actions = this.actionsSignal();
    return Object.isNull(question) || Object.isNull(actions) || question.commitId === actions.commitId ? null
      : Resources.formatActingNewer(actions.commitId, this.unsure() || this.untold());
  });
  private reading: number = 0;
  private unread: string | null = null;
  private readAt: number | null = null;
  private cancelEntry: (() => void) | null = null;
  private shownItem: ChatPullRequest | null = null;
  private shownAway: string | null = null;
  private departures: number = 0;
  private mergeRead: MergeRead | null = null;
  private readonly chats: Set<string> = new Set();

  public readonly actions: Signal<PullRequestActions | null> = this.actionsSignal.asReadonly();
  public readonly question: Signal<PullRequestQuestion | null> = this.questionSignal.asReadonly();
  public readonly isOutdated: Signal<boolean> = computed(() => !Object.isNull(this.newerCommit()));
  public readonly notice: Signal<string | null> = computed(() => this.lookFailure() ?? this.newerCommit() ?? this.reasonText());
  public readonly isSending: Signal<boolean> = this.sending.asReadonly();
  public readonly isUnsure: Signal<boolean> = this.unsure.asReadonly();
  public readonly isLooking: Signal<boolean> = this.looking.asReadonly();
  public readonly needsLook: Signal<boolean> = computed(() => this.unsure() || this.isOutdated() || !Object.isNull(this.away())
    || !Object.isNull(this.questionSignal()?.refusal ?? null));
  public readonly comment: WritableSignal<string> = signal(String.empty);

  public constructor(context: IWindowPartContext, reference: HostReference, timer: IPullRequestTimer, acted: () => void,
    limited: (error: Error) => void) {
    this.context = context;
    this.reference = reference;
    this.timer = timer;
    this.acted = acted;
    this.limited = limited;
  }

  public get shown(): ChatPullRequest | null {
    return this.shownItem;
  }

  public isShownIn(chatId: string): boolean {
    return this.chats.has(chatId);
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
    this.mergeRead = null;
    this.actionsSignal.set(null);
    this.unsure.set(false);
    this.end();
  }

  public follow(item: ChatPullRequest, isUnlisted: boolean, chatId: string | null): void {
    const before = this.shownItem?.item.changes?.headCommit;
    const commit = item.item.changes?.headCommit;
    this.shownItem = item;
    if (!Object.isNull(chatId))
      this.chats.add(chatId);
    this.noteAway(PullRequestActing.awayOf(item, isUnlisted));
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

  public owesMergeRead(item: ChatPullRequest): boolean {
    return item.canBeReady && Object.isNull(this.questionSignal()) && this.mergeRead?.answers(item) !== true;
  }

  public async readMergeAsync(item: ChatPullRequest): Promise<void> {
    const read = new MergeRead(item);
    this.mergeRead = read;
    await this.loadAsync();
    const actions = this.actionsSignal();
    read.isUnknown = Object.isNull(actions) || actions.mergeBlock === PullRequestBlock.NotKnown;
  }

  public ask(action: PullRequestAction, mergeMethod: MergeMethod | null = null): void {
    const actions = this.actionsSignal();
    if (this.isHeld || Object.isNull(actions))
      return;
    this.noticeSignal.set(null);
    this.lookFailure.set(null);
    this.untold.set(false);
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
    if (this.isHeld || this.needsLook() || Object.isNull(question) || (needsComment && comment.length === 0))
      return;
    if (!question.isLast) {
      this.questionSignal.set(question.named());
      return;
    }
    this.sending.set(true);
    this.noticeSignal.set(null);
    this.untold.set(false);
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
    const wasUnsure = this.unsure();
    if (Object.isNull(question) || !this.needsLook() || this.looking() || (this.sending() && !wasUnsure))
      return;
    const departures = this.departures;
    this.looking.set(true);
    this.lookFailure.set(null);
    try {
      const actions = await this.loadAsync(!wasUnsure);
      const isDone = wasUnsure && !Object.isNull(actions) ? await this.isDoneAsync(question, actions) : false;
      if (this.questionSignal() !== question)
        return;
      if (Object.isNull(actions))
        this.lookFailure.set(wasUnsure ? null : this.unread);
      else if (!Object.isNull(isDone)) {
        if (departures === this.departures)
          this.away.set(null);
        this.lookedAt(question, actions, wasUnsure, isDone);
      }
    }
    finally {
      this.looking.set(false);
    }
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
    this.unread = null;
    let actions: PullRequestActions | null = null;
    let unread: string | null = null;
    try {
      const answer = await this.context.requestAsync(HostingNames.nameOf(GitHubNames.moduleId, HostingNames.readPullRequestActionsMethod), this.reference.toJson());
      actions = Object.isNull(answer) ? null : PullRequestActions.fromJson(answer);
      unread = Object.isNull(answer) ? Resources.actingSignedOut : null;
    }
    catch (error) {
      if (!PullRequestActing.isRequestFailure(error))
        throw error;
      this.limited(error);
      unread = Resources.formatActingUnread(error.message);
    }
    if (reading !== this.reading)
      return null;
    this.unread = unread;
    if (!isQuiet || !Object.isNull(actions))
      this.actionsSignal.set(actions);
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

  private async isDoneAsync(question: PullRequestQuestion, actions: PullRequestActions): Promise<boolean | null> {
    if (question.isReview || actions.mergeBlock !== PullRequestBlock.NotOpen)
      return false;
    try {
      const item = await this.context.requestAsync(GitHubNames.readReferenceMethod, this.reference.toJson());
      return Object.isNull(item) ? null : question.isDoneIn(HostItem.fromJson(item));
    }
    catch (error) {
      if (!PullRequestActing.isRequestFailure(error))
        throw error;
      return null;
    }
  }

  private lookedAt(question: PullRequestQuestion, actions: PullRequestActions, wasUnsure: boolean, isDone: boolean): void {
    this.unsure.set(false);
    this.untold.set(wasUnsure);
    if (isDone)
      this.finish();
    else if (!wasUnsure || !this.isOutdated())
      this.askAgain(question, actions, wasUnsure ? Resources.actingUntold : null);
  }

  private noteAway(away: string | null): void {
    if (away === this.shownAway)
      return;
    this.shownAway = away;
    this.departures++;
    this.away.set(away);
  }

  private reasonText(): string | null {
    const reasons = [this.noticeSignal(), this.questionSignal()?.refusal ?? this.away()].filter(t => !Object.isNull(t));
    return reasons.length === 0 ? null : reasons.join(Resources.hintSeparator);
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
    this.untold.set(false);
    this.questionSignal.set(null);
    this.noticeSignal.set(null);
    this.lookFailure.set(null);
    this.comment.set(String.empty);
  }

  private static awayOf(item: ChatPullRequest, isUnlisted: boolean): string | null {
    if (!item.isOpen)
      return Resources.actingEnded;
    return isUnlisted ? Resources.actingUnlisted : null;
  }

  private static isRequestFailure(error: unknown): error is RuntimeRequestException | JsonException | HostingProtocolException {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException;
  }
}
