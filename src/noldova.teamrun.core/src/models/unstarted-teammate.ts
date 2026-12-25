/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnstartedTeammate {
  public readonly name: string;
  public readonly reason: string;

  public constructor(name: string, reason: string) {
    this.name = name;
    this.reason = reason;
  }
}
