/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SharedMcpSignInToken {
  public readonly token: string;
  public readonly reason: string | null;

  public constructor(token: string, reason: string | null) {
    this.token = token;
    this.reason = reason;
  }
}
