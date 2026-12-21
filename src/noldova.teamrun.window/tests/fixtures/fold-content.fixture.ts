/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class FoldContent {
  public readonly name: string;
  public readonly details: readonly MessageDetail[];
  public readonly folded: readonly string[];
  public readonly lined: readonly string[];

  public constructor(name: string, details: readonly MessageDetail[], folded: readonly string[], lined: readonly string[] = folded) {
    this.name = name;
    this.details = details;
    this.folded = folded;
    this.lined = lined;
  }
}
