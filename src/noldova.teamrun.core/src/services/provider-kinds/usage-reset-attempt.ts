/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UsageResetAttempt {
  public readonly key: string = crypto.randomUUID();
  public readonly resetId: string | null;
  public isUnanswered: boolean = false;

  public constructor(resetId: string | null) {
    this.resetId = resetId;
  }
}
