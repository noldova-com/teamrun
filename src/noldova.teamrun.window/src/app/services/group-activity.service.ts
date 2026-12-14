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

import type { FooterFocus } from "../models/footer-focus";
import type { OpenStats } from "../models/open-stats";

@Injectable()
export class GroupActivityService {
  private readonly open: Map<string, WritableSignal<boolean | null>> = new Map();

  private readonly blanks: WritableSignal<ReadonlySet<string>> = signal(new Set());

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

  public of(headId: string, choice: boolean | null): WritableSignal<boolean | null> {
    const known = this.open.get(headId);
    if (!Object.isUndefined(known))
      return known;
    const open = signal(choice);
    this.open.set(headId, open);
    return open;
  }
}
