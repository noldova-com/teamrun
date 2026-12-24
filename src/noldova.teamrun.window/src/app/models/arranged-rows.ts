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
  public constructor(public readonly rows: readonly SourceRow[], public readonly lastShown: Message | null) {
  }
}
