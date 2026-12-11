/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class HandOffSender {
  public readonly name: string;
  public readonly mode: string;
  public readonly level: number;
  public readonly commandLine: boolean;

  public constructor(name: string, mode: string, level: number, commandLine: boolean = false) {
    this.name = name;
    this.mode = mode;
    this.level = level;
    this.commandLine = commandLine;
  }
}
