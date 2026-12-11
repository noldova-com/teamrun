/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inspect } from "node:util";

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class ProcessSecret {
  private value: string | null;

  public constructor(value: string) {
    ArgumentException.throwIfNullOrWhitespace(value, Resources.valueParameterName);
    if (Resources.processSecretBreakPattern.test(value))
      throw new ArgumentException(Resources.processSecretBreak, Resources.valueParameterName);

    this.value = value;
  }

  public get isSpent(): boolean {
    return Object.isNull(this.value);
  }

  public take(): string | null {
    const value = this.value;
    this.value = null;
    return value;
  }

  public revoke(): void {
    this.value = null;
  }

  public toJSON(): string {
    return Resources.hiddenProcessSecret;
  }

  public [inspect.custom](): string {
    return Resources.hiddenProcessSecret;
  }
}
