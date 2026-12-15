/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ActivityRow } from "./activity-row";
import { SameContent } from "./same-content";

export class KeptRows {
  private last: ReadonlyMap<string, ActivityRow> = new Map();

  public of(rows: readonly ActivityRow[]): readonly ActivityRow[] {
    const kept = rows.map(t => {
      const held = this.last.get(t.key);
      return !Object.isUndefined(held) && SameContent.of(held, t) ? held : t;
    });
    this.last = new Map(kept.map(t => [t.key, t]));
    return kept;
  }
}
