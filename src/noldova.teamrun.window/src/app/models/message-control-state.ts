/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import { RunChoice } from "../enums/run-choice";
import { QuestionDraft } from "./question-draft";
import { ReplyExpansion } from "./reply-expansion";

export class MessageControlState {
  private readonly wrapping: Map<number, Set<number>>;
  private readonly drafts: WritableSignal<ReadonlyMap<string, QuestionDraft>>;
  private readonly details: WritableSignal<ReadonlySet<string>>;

  public readonly activityChoice: WritableSignal<boolean | null>;
  public readonly runs: WritableSignal<ReadonlyMap<number, RunChoice>>;
  public readonly liveStep: WritableSignal<number | null>;
  public readonly wakeChoice: WritableSignal<boolean | null>;
  public readonly wakeTasks: WritableSignal<ReadonlySet<number>>;
  public readonly sentChoices: WritableSignal<ReadonlyMap<number, boolean>>;
  public readonly messageChoice: WritableSignal<boolean | null>;
  public readonly summaryOpen: WritableSignal<boolean>;
  public readonly expansion: ReplyExpansion;

  public constructor() {
    this.wrapping = new Map();
    this.drafts = signal(new Map());
    this.details = signal(new Set());
    this.activityChoice = signal(null);
    this.runs = signal(new Map());
    this.liveStep = signal(null);
    this.wakeChoice = signal(null);
    this.wakeTasks = signal(new Set());
    this.sentChoices = signal(new Map());
    this.messageChoice = signal(null);
    this.summaryOpen = signal(false);
    this.expansion = new ReplyExpansion();
  }

  public get hasChanges(): boolean {
    return !Object.isNull(this.activityChoice()) ||
      this.runs().size > 0 ||
      !Object.isNull(this.wakeChoice()) ||
      this.wakeTasks().size > 0 ||
      this.sentChoices().size > 0 ||
      !Object.isNull(this.messageChoice()) ||
      this.summaryOpen() ||
      this.expansion.hasChanges ||
      this.details().size > 0 ||
      [...this.wrapping.values()].some(t => t.size > 0) ||
      [...this.drafts().values()].some(t => t.hasChanges);
  }

  public get isOpened(): boolean {
    return this.activityChoice() === true || [...this.runs().values()].includes(RunChoice.Opened) || this.expansion.hasChanges
      || [...this.sentChoices().values()].includes(true);
  }

  public opensSteps(opensFailed: boolean): boolean {
    return !Object.isNull(this.liveStep()) || [...this.runs().keys()].some(t => this.isRunOpen(t, opensFailed))
      || this.expansion.handovers().size > 0 || [...this.sentChoices().values()].includes(true);
  }

  public isRunOpen(key: number, opensFailed: boolean): boolean {
    const choice = this.runs().get(key);
    return choice === RunChoice.Opened || choice === RunChoice.OpenedItself && opensFailed;
  }

  public chooseRun(key: number, choice: RunChoice): void {
    this.runs.update(t => t.get(key) === choice ? t : new Map(t).set(key, choice));
  }

  public chooseStep(step: number, isOpen: boolean): void {
    this.expansion.activity.update(t => MessageControlState.withChoice(t, step, isOpen));
    this.expansion.activityClosed.update(t => MessageControlState.withChoice(t, step, !isOpen));
  }

  public toggleWakeTask(index: number): void {
    this.wakeTasks.update(t => MessageControlState.withChoice(t, index, !t.has(index)));
  }

  public areDetailsShown(approvalId: string): boolean {
    return this.details().has(approvalId);
  }

  public showDetails(approvalId: string, areShown: boolean): void {
    this.details.update(t => new Set(areShown ? [...t, approvalId] : [...t].filter(u => u !== approvalId)));
  }

  public draftOf(approvalId: string): QuestionDraft | null {
    return this.drafts().get(approvalId) ?? null;
  }

  public draftFor(approvalId: string): QuestionDraft {
    const kept = untracked(() => this.drafts().get(approvalId));
    if (!Object.isUndefined(kept))
      return kept;
    const draft = new QuestionDraft();
    this.drafts.update(t => new Map(t).set(approvalId, draft));
    return draft;
  }

  public dropDraft(approvalId: string): void {
    if (untracked(() => this.drafts().has(approvalId)))
      this.drafts.update(t => {
        const kept = new Map(t);
        kept.delete(approvalId);
        return kept;
      });
  }

  public wrappingFor(sequence: number): Set<number> {
    let wrapped = this.wrapping.get(sequence);
    if (Object.isUndefined(wrapped)) {
      wrapped = new Set();
      this.wrapping.set(sequence, wrapped);
    }
    return wrapped;
  }

  private static withChoice(chosen: ReadonlySet<number>, step: number, isChosen: boolean): ReadonlySet<number> {
    if (chosen.has(step) === isChosen)
      return chosen;
    return new Set(isChosen ? [...chosen, step] : [...chosen].filter(t => t !== step));
  }
}
