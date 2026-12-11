/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DiffTotals } from "@noldova/git.protocol";

export class RepositoryLines {
  public readonly folder: string;
  public readonly totals: DiffTotals | null;

  public constructor(folder: string, totals: DiffTotals | null) {
    this.folder = folder;
    this.totals = totals;
  }
}
