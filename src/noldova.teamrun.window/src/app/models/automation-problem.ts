/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationField } from "../enums/automation-field";

export class AutomationProblem {
  public readonly field: AutomationField;
  public readonly message: string;
  public readonly isMissing: boolean;

  public constructor(field: AutomationField, message: string, isMissing: boolean) {
    this.field = field;
    this.message = message;
    this.isMissing = isMissing;
  }
}
