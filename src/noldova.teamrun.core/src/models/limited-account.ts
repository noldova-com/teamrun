/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class LimitedAccount {
  public readonly providerId: string;
  public readonly pool: string | null;

  public constructor(providerId: string, pool: string | null = null) {
    this.providerId = providerId;
    this.pool = pool;
  }

  public get key(): string {
    return Object.isNull(this.pool) ? this.providerId : `${this.providerId}${Resources.limitPoolSeparator}${this.pool}`;
  }

  public isIn(keys: ReadonlySet<string>): boolean {
    return keys.has(this.providerId) || keys.has(this.key);
  }
}
