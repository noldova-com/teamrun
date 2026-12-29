/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProviderModel } from "@noldova/teamrun.protocol";

export class ModelsRead {
  public readonly source: string;
  public readonly replaced: readonly ProviderModel[] | null;
  public readonly models: Promise<readonly ProviderModel[]>;

  public constructor(source: string, replaced: readonly ProviderModel[] | null, models: Promise<readonly ProviderModel[]>) {
    this.source = source;
    this.replaced = replaced;
    this.models = models;
  }
}
