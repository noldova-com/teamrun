/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class TurnRetry {
  public readonly attempt: number;
  public readonly maximum: number;
  public readonly reason: string;

  public constructor(attempt: number, maximum: number, reason: string) {
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(attempt, Resources.attemptParameterName);
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(maximum, Resources.maximumParameterName);
    ArgumentException.throwIfNullOrWhitespace(reason, Resources.reasonParameterName);

    this.attempt = attempt;
    this.maximum = maximum;
    this.reason = reason;
  }
}
