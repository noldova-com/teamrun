/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClaudeKeyGrant {
  public readonly port: number;
  public readonly token: string;
  public readonly tokenFile: string;

  public constructor(port: number, token: string, tokenFile: string) {
    this.port = port;
    this.token = token;
    this.tokenFile = tokenFile;
  }
}
