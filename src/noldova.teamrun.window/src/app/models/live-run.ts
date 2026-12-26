/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ActivityEntry } from "./activity-entry";

export class LiveRun {
  private readonly id: string;
  private readonly key: number | null;
  private readonly entries: readonly ActivityEntry[];
  private readonly lineStep: number | null;
  private readonly isOpen: boolean;

  public constructor(id: string, key: number | null, entries: readonly ActivityEntry[], lineStep: number | null, isOpen: boolean) {
    this.id = id;
    this.key = key;
    this.entries = entries;
    this.lineStep = lineStep;
    this.isOpen = isOpen;
  }

  public stepsAfter(previous: LiveRun | null, listed: readonly ActivityEntry[]): readonly ActivityEntry[] {
    return Object.isNull(this.lineStep) || this.keepsOpen(previous) && listed.some(t => t.detail.sequence === this.lineStep) ? this.entries
      : this.entries.filter(t => t.detail.sequence !== this.lineStep);
  }

  private keepsOpen(previous: LiveRun | null): boolean {
    return this.isOpen && previous?.isOpen === true && previous.id === this.id && previous.key === this.key;
  }
}
