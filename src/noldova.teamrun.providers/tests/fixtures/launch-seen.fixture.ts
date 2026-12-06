/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LaunchSeen {
  public readonly args: readonly string[];
  public readonly session: string | null;

  public constructor(args: readonly string[], session: string | null) {
    this.args = args;
    this.session = session;
  }
}
