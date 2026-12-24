/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class UsageResetAttempt {
  public readonly key: string = crypto.randomUUID();
  public readonly resetId: string | null;
  private readonly expiry: number | null;

  public constructor(resetId: string | null, expiry: number | null) {
    this.resetId = resetId;
    this.expiry = expiry;
  }

  public get mayHaveEnded(): boolean {
    return Object.isNull(this.expiry) || this.expiry <= Date.now();
  }
}
