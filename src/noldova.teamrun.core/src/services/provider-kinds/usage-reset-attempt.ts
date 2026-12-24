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

  public constructor(resetId: string | null) {
    this.resetId = resetId;
  }

  public isUnnamedFor(resetId: string | null): boolean {
    return Object.isNull(this.resetId) && !Object.isNull(resetId);
  }

  public isOtherThan(resetId: string | null): boolean {
    return !Object.isNull(this.resetId) && !Object.isNull(resetId) && this.resetId !== resetId;
  }
}
