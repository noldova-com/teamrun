/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, type Signal, type WritableSignal, signal, untracked } from "@angular/core";
import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { FooterFocus } from "../models/footer-focus";
import { GroupChoice } from "../models/group-choice";
import type { OpenStats } from "../models/open-stats";
import type { ReplyFold } from "../models/reply-fold";
import type { ReplyTools } from "../models/reply-tools";

@Injectable()
export class GroupActivityService {
  private readonly choices: Map<string, GroupChoice> = new Map();

  private readonly blanks: WritableSignal<ReadonlySet<string>> = signal(new Set());

  private readonly folds: WritableSignal<ReadonlyMap<string, Signal<ReplyFold>>> = signal(new Map());

  private readonly tools: WritableSignal<ReadonlyMap<string, ReplyTools>> = signal(new Map());

  public readonly pointedId: WritableSignal<string | null> = signal(null);
  public readonly focusedId: WritableSignal<string | null> = signal(null);

  public readonly openStats: WritableSignal<OpenStats | null> = signal(null);

  public readonly lostFocus: WritableSignal<FooterFocus | null> = signal(null);

  public forget(messageId: string): void {
    if (this.openStats()?.messageId === messageId)
      this.openStats.set(null);
    if (this.lostFocus()?.messageId === messageId)
      this.lostFocus.set(null);
  }

  public isApproached(members: readonly Message[]): boolean {
    return members.some(t => t.id === this.pointedId() || t.id === this.focusedId());
  }

  public isBlank(id: string): boolean {
    return this.blanks().has(id);
  }

  public markBlank(id: string, isBlank: boolean): void {
    if (this.blanks().has(id) !== isBlank)
      this.blanks.update(t => new Set(isBlank ? [...t, id] : [...t].filter(u => u !== id)));
  }

  public foldOf(id: string): ReplyFold | null {
    return this.folds().get(id)?.() ?? null;
  }

  public holdFold(id: string, fold: Signal<ReplyFold>): () => void {
    this.folds.update(t => new Map([...t, [id, fold]]));
    return () => untracked(() => {
      if (this.folds().get(id) === fold)
        this.folds.update(t => new Map([...t].filter(([key]) => key !== id)));
    });
  }

  public toolsOf(id: string): ReplyTools | null {
    return this.tools().get(id) ?? null;
  }

  public holdTools(id: string, tools: ReplyTools): () => void {
    this.tools.update(t => new Map([...t, [id, tools]]));
    return () => untracked(() => {
      if (this.tools().get(id) === tools)
        this.tools.update(t => new Map([...t].filter(([key]) => key !== id)));
    });
  }

  public of(headId: string, choice: boolean | null): GroupChoice {
    const known = this.choices.get(headId);
    if (!Object.isUndefined(known))
      return known;
    const added = new GroupChoice(headId, choice, this.choices);
    this.choices.set(headId, added);
    return added;
  }

  public dissolve(headId: string): void {
    this.choices.delete(headId);
  }
}
