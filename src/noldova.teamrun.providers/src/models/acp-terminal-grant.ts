/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AcpTerminalGrant {
  public readonly command: string;
  public readonly directory: string | null;

  public constructor(command: string, directory: string | null) {
    this.command = command;
    this.directory = directory;
  }
}
