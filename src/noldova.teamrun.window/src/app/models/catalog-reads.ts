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
    const followed = new CatalogRead(apply);
    this.latest.set(key, followed);
    followed.follow(read);
  }

  public release(): void {
    for (const followed of this.latest.values())
      followed.release();
    this.latest.clear();
  }
}
