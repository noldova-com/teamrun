/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { SourceRow } from "./source-row";

export class ArrangedRows {
  public readonly rows: readonly SourceRow[];
  public readonly lastShown: Message | null;
  public readonly answered: ReadonlyMap<string, Message>;

  public constructor(rows: readonly SourceRow[], lastShown: Message | null, answered: ReadonlyMap<string, Message>) {
    this.rows = rows;
    this.lastShown = lastShown;
    this.answered = answered;
  }
}
