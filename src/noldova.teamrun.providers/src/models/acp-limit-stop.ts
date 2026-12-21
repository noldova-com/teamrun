/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { UsageLimit } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class AcpLimitStop {
  public readonly message: string;
  public readonly limit: UsageLimit;

  public constructor(message: string, limit: UsageLimit) {
    ArgumentException.throwIfNullOrWhitespace(message, Resources.messageField);

    this.message = message;
    this.limit = limit;
  }
}
