/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, type WritableSignal, signal } from "@angular/core";
import "@noldova/context.core";

@Injectable()
export class GroupActivityService {
  private readonly open: Map<string, WritableSignal<boolean>> = new Map();

  public of(headId: string): WritableSignal<boolean> {
    const known = this.open.get(headId);
    if (!Object.isUndefined(known))
      return known;
    const open = signal(false);
    this.open.set(headId, open);
    return open;
  }
}
