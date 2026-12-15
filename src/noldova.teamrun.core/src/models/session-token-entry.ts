/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SessionTokenEntry {
  public readonly sessions: readonly string[];
  public readonly owner: string | null;
  public readonly usedAt: number;
  public readonly kept: boolean;

  public constructor(sessions: readonly string[], owner: string | null, usedAt: number, kept: boolean) {
    this.sessions = sessions;
    this.owner = owner;
    this.usedAt = usedAt;
    this.kept = kept;
  }
}
