/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

export class GroupChoice {
  private readonly headId: string;
  private readonly kept: Map<string, GroupChoice>;
  private holders: number = 0;

  public readonly open: WritableSignal<boolean | null>;

  public constructor(headId: string, choice: boolean | null, kept: Map<string, GroupChoice>) {
    this.headId = headId;
    this.kept = kept;
    this.open = signal(choice);
  }

  public hold(): () => void {
    this.holders++;
    this.kept.set(this.headId, this);
    return () => {
      this.holders--;
      if (this.holders === 0 && Object.isNull(untracked(this.open)))
        this.kept.delete(this.headId);
    };
  }
}
