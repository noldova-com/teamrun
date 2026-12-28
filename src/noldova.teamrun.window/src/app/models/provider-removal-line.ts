/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProviderUse } from "@noldova/teamrun.protocol";

export class ProviderRemovalLine {
  public readonly use: ProviderUse;
  public readonly names: readonly string[];
  public readonly goesOnWith: string | null;

  public constructor(use: ProviderUse, names: readonly string[], goesOnWith: string | null) {
    this.use = use;
    this.names = names;
    this.goesOnWith = goesOnWith;
  }
}
