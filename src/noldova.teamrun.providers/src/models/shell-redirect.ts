/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ShellToken } from "./shell-token.js";

export class ShellRedirect {
  public readonly operator: string;
  public readonly target: ShellToken;

  public constructor(operator: string, target: ShellToken) {
    this.operator = operator;
    this.target = target;
  }
}
