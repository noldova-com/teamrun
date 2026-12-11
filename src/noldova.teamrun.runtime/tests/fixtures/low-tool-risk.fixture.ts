/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolRiskRange, ToolRisk } from "@noldova/desktop.runtime";

export class LowToolRisk implements IToolRiskRange {
  public readonly default: ToolRisk = ToolRisk.Low;
  public readonly maximum: ToolRisk = ToolRisk.Low;
}
