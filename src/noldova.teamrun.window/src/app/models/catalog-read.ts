/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ModelCatalog } from "./model-catalog";

export class CatalogRead {
  private apply: ((catalog: ModelCatalog) => void) | null;

  public constructor(apply: (catalog: ModelCatalog) => void) {
    this.apply = apply;
  }

  public follow(read: Promise<ModelCatalog>): void {
    void read.then(t => this.apply?.(t));
  }

  public release(): void {
    this.apply = null;
  }
}
