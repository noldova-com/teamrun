/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class MovableCommand {
  public readonly toolUseId: string;
  public readonly move: () => Promise<boolean>;

  public constructor(toolUseId: string, move: () => Promise<boolean>) {
    ArgumentException.throwIfNullOrWhitespace(toolUseId, Resources.toolUseIdParameterName);

    this.toolUseId = toolUseId;
    this.move = move;
  }
}
