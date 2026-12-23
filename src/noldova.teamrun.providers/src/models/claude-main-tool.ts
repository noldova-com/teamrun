/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class ClaudeMainTool {
  public readonly movesUnreported: boolean;
  public readonly isCommand: boolean;
  public isReported: boolean = false;

  public constructor(name: string) {
    this.movesUnreported = name.startsWith(Resources.claudeMcpToolPrefix) || Resources.claudeWebTools.includes(name);
    this.isCommand = !this.movesUnreported;
  }
}
