/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class CodexPendingCommand {
  public readonly command: string;
  public readonly processId: JsonValue;
  private kept: string = String.empty;

  public constructor(command: string, processId: JsonValue) {
    this.command = command;
    this.processId = processId;
  }

  public get output(): string {
    return this.kept;
  }

  public append(text: string): void {
    this.kept = `${this.kept}${text}`.slice(-Resources.maximumTaskOutputBytes);
  }
}
