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

export class SettingRefusal {
  public readonly field: string;
  public readonly reason: string;

  public constructor(field: string, reason: string) {
    ArgumentException.throwIfNullOrWhitespace(field, Resources.fieldParameterName);
    ArgumentException.throwIfNullOrWhitespace(reason, Resources.reasonParameterName);

    this.field = field;
    this.reason = reason;
  }
}
