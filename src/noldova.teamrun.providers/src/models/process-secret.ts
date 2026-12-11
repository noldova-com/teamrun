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
  private readonly read: () => string;

  public constructor(value: string) {
    ArgumentException.throwIfNullOrWhitespace(value, Resources.valueParameterName);
    if (Resources.processSecretBreakPattern.test(value))
      throw new ArgumentException(Resources.processSecretBreak, Resources.valueParameterName);

    this.read = (): string => value;
  }

  public reveal(): string {
    return this.read();
  }

  public toJSON(): string {
    return Resources.hiddenProcessSecret;
  }

  public [inspect.custom](): string {
    return Resources.hiddenProcessSecret;
  }
}
