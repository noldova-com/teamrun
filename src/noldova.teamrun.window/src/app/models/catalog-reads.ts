/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CatalogRead } from "./catalog-read";
import type { ModelCatalog } from "./model-catalog";

export class CatalogReads {
  private readonly latest: Map<string, CatalogRead> = new Map();

  public follow(key: string, read: Promise<ModelCatalog>, apply: (catalog: ModelCatalog) => void): void {
    this.latest.get(key)?.release();
    this.latest.set(key, new CatalogRead(read, apply));
  }

  public release(): void {
    for (const read of this.latest.values())
      read.release();
    this.latest.clear();
  }
}
