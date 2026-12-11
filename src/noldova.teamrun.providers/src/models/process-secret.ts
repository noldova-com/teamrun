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
  private static readonly vault: WeakMap<ProcessSecret, string> = new WeakMap();

  public constructor(value: string) {
    ArgumentException.throwIfNullOrWhitespace(value, Resources.valueParameterName);
    if (Resources.processSecretBreakPattern.test(value))
      throw new ArgumentException(Resources.processSecretBreak, Resources.valueParameterName);

    ProcessSecret.vault.set(this, value);
  }

  public get isSpent(): boolean {
    return !ProcessSecret.vault.has(this);
  }

  public take(): string | null {
    const value = ProcessSecret.vault.get(this);
    ProcessSecret.vault.delete(this);
    return Object.isUndefined(value) ? null : value;
  }

  public revoke(): void {
    ProcessSecret.vault.delete(this);
  }

  public toJSON(): string {
    return Resources.hiddenProcessSecret;
  }

  public [inspect.custom](): string {
    return Resources.hiddenProcessSecret;
  }
}
