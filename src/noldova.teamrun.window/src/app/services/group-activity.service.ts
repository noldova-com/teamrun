/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, type WritableSignal, signal } from "@angular/core";
import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { FooterFocus } from "../models/footer-focus";
import type { OpenStats } from "../models/open-stats";
import type { PartWork } from "../models/part-work";
import type { ReplyPart } from "../models/reply-part";
import type { ReplySection } from "../models/reply-section";

@Injectable()
export class GroupActivityService {
  private readonly blanks: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly stepDots: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly works: WeakMap<ReplyPart, PartWork> = new WeakMap();

  public readonly pointedId: WritableSignal<string | null> = signal(null);
  public readonly focusedId: WritableSignal<string | null> = signal(null);
  public readonly isFocusVisible: WritableSignal<boolean> = signal(false);

  public readonly openStats: WritableSignal<OpenStats | null> = signal(null);

  public readonly lostFocus: WritableSignal<FooterFocus | null> = signal(null);

  public workOf(part: ReplyPart, make: () => PartWork): PartWork {
    const known = this.works.get(part);
    if (!Object.isUndefined(known))
      return known;
    const work = make();
    this.works.set(part, work);
    return work;
  }

  public forget(messageId: string): void {
    if (this.openStats()?.messageId === messageId)
      this.openStats.set(null);
    if (this.lostFocus()?.messageId === messageId)
      this.lostFocus.set(null);
  }

  public isApproached(members: readonly Message[], joinedStart?: ReplySection): boolean {
    const ids = members.map(t => t === joinedStart?.reply && !Object.isNull(joinedStart.end) ? Resources.formatSteerSlot(joinedStart.end.id) : t.id);
    const pointed = this.pointedId();
    return ids.some(t => t === pointed) || (Object.isNull(pointed) || this.isFocusVisible()) && ids.some(t => t === this.focusedId());
  }

  public isBlank(id: string): boolean {
    return this.blanks().has(id);
  }

  public markBlank(id: string, isBlank: boolean): void {
    if (this.blanks().has(id) !== isBlank)
      this.blanks.update(t => new Set(isBlank ? [...t, id] : [...t].filter(u => u !== id)));
  }

  public hasStepDot(id: string): boolean {
    return this.stepDots().has(id);
  }

  public markStepDot(id: string, hasDot: boolean): void {
    this.stepDots.update(t => new Set(hasDot ? [...t, id] : [...t].filter(u => u !== id)));
  }
}
