/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ModelCatalog } from "./model-catalog";

export class CatalogRead {
  private apply: ((catalog: ModelCatalog) => void) | null;

  public constructor(read: Promise<ModelCatalog>, apply: (catalog: ModelCatalog) => void) {
    this.apply = apply;
    void read.then(t => this.finish(t));
  }

  public release(): void {
    this.apply = null;
  }

  private finish(catalog: ModelCatalog): void {
    const apply = this.apply;
    this.apply = null;
    if (!Object.isNull(apply))
      apply(catalog);
  }
}
